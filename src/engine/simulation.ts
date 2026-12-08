import type {
  Club,
  ClubAlert,
  FriendlyFixture,
  GameState,
  League,
  MatchEventNote,
  MatchFixture,
  MoodEvent,
  NewsItem,
  Player,
  PlayerDeparture,
  Position,
  SeasonSummary,
  StandingRow,
  TrainingFocus,
  UpcomingWeekEvent,
  UserMatchReport,
  WeeklySummary,
  WeeklyTrainingReport,
} from './types.ts';
import {
  CUP_ROUND_NAMES,
  clamp,
  createCupCompetition,
  createInitialStandings,
  generateRoundRobinFixtures,
  generateSeasonalFriendlies,
  generateSinglePlayer,
  generateTrialistOffer,
  getClubAverageRating,
  getFacilityScore,
  getTierBudgets,
  makeId,
  randInt,
  recalculatePlayingTimeRoles,
} from './generator.ts';
import {
  CUP_ROUND_DEFAULT_WEEKS,
  SUMMER_WINDOW_END_WEEK,
  SUMMER_WINDOW_START_WEEK,
  TOTAL_SEASON_WEEKS,
  WINTER_WINDOW_END_WEEK,
  WINTER_WINDOW_START_WEEK,
  getSeasonScheduleMap,
  getTransferWindowStatus,
  getWeekInfo,
} from './calendar.ts';
import {
  advanceYouthAcademyForNewSeason,
  evaluateYouthDepartures,
  simulateYouthMatchday,
} from './youthAcademy.ts';
import {
  advanceFinancesForNewSeason,
  getOverdraftLimit,
  runMonthlyFinanceSettlement,
} from './finances.ts';
import {
  getExpectedMonthlyWage,
  hasContractsForTier,
  isPlayerUnderpaid,
} from './contracts.ts';
import {
  applySigningEvaluationPhase,
  generateScoutCandidates,
  processWeeklySeniorScouting,
} from './scouting.ts';
import { processWeeklyTeamCouncil } from './teamCouncil.ts';
import {
  recordOfficialUserMatch,
  recordSeasonEndMilestones,
} from './history.ts';

const INJURY_CATALOG: readonly { name: string; minWeeks: number; maxWeeks: number }[] = [
  { name: 'Oberschenkelprellung', minWeeks: 1, maxWeeks: 1 },
  { name: 'Knieprellung', minWeeks: 1, maxWeeks: 2 },
  { name: 'Muskelzerrung', minWeeks: 1, maxWeeks: 2 },
  { name: 'Adduktorenprobleme', minWeeks: 2, maxWeeks: 3 },
  { name: 'Bänderdehnung', minWeeks: 2, maxWeeks: 3 },
  { name: 'Sprunggelenksverletzung', minWeeks: 2, maxWeeks: 4 },
  { name: 'Muskelfaserriss', minWeeks: 3, maxWeeks: 5 },
];

function rollInjury(): { injuryName: string; weeks: number } {
  const entry = INJURY_CATALOG[Math.floor(Math.random() * INJURY_CATALOG.length)];
  return {
    injuryName: entry.name,
    weeks: randInt(entry.minWeeks, entry.maxWeeks),
  };
}

const CUP_ROUND_PRIZE_MONEY: Record<number, number> = {
  1: 1_500,
  2: 3_000,
  3: 6_000,
  4: 12_000,
  5: 25_000,
};

const KREISLIGA_IDS = [
  'kl_wue_1',
  'kl_wue_2',
  'kl_sw_1',
  'kl_msp',
  'kl_rhoen',
  'kl_ab',
];

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

function addNews(
  state: GameState,
  title: string,
  body: string,
  category: NewsItem['category'],
): void {
  state.news.unshift({
    id: makeId('news'),
    season: state.season,
    matchday: state.matchday,
    title,
    body,
    category,
  });
  if (state.news.length > 30) {
    state.news = state.news.slice(0, 30);
  }
}

export function getPlayerStamina(player: Player): number {
  return clamp(typeof player.stamina === 'number' ? player.stamina : 88, 0, 100);
}

export function getPlayerMorale(player: Player): number {
  return clamp(typeof player.morale === 'number' ? player.morale : 72, 0, 100);
}

export function getClubAverageStamina(club: Club): number {
  const fitPlayers = club.players.filter((p) => (p.injuredWeeks ?? 0) <= 0);
  const pool = fitPlayers.length > 0 ? fitPlayers : club.players;
  if (pool.length === 0) return 100;
  const total = pool.reduce((sum, p) => sum + getPlayerStamina(p), 0);
  return Math.round(total / pool.length);
}

/**
 * Computes a player's effective matchday rating by combining base rating with
 * current Form, Stamina (Frische), and individual Morale.
 */
export function getPlayerMatchRating(player: Player): number {
  const stamina = getPlayerStamina(player);
  const morale = getPlayerMorale(player);
  const baseRating = player.trueRating ?? player.rating;
  const formMod = (player.form - 65) * 0.08;
  const staminaMod =
    stamina >= 75 ? (stamina - 75) * 0.04 : (stamina - 75) * 0.16;
  const moraleMod = (morale - 65) * 0.05;
  return clamp(baseRating + formMod + staminaMod + moraleMod, 5, 99);
}

/**
 * Coach's selection priority score: considers rating, form, stamina/fatigue, and morale.
 * Tired players (< 60 stamina, especially < 45) receive a rotation penalty so the coach
 * rests exhausted starters automatically.
 */
function getPlayerSelectionScore(player: Player): number {
  const stamina = getPlayerStamina(player);
  const morale = getPlayerMorale(player);
  const fatiguePenalty = stamina < 45 ? -10 : stamina < 60 ? -4 : 0;
  return (
    player.rating +
    (player.form - 65) * 0.12 +
    (stamina - 75) * 0.22 +
    (morale - 65) * 0.06 +
    fatiguePenalty
  );
}

function selectMatchSquad(club: Club): { starters: Player[]; subs: Player[] } {
  const fitPlayers = club.players.filter((p) => (p.injuredWeeks ?? 0) <= 0);
  const pool = fitPlayers.length > 0 ? fitPlayers : club.players;

  const byPos = (pos: Position) =>
    pool
      .filter((p) => p.position === pos)
      .sort((a, b) => getPlayerSelectionScore(b) - getPlayerSelectionScore(a));

  const picked = new Set<string>();
  const starters: Player[] = [];

  const take = (list: Player[], count: number) => {
    for (const p of list) {
      if (starters.length >= 11 || count <= 0) break;
      if (!picked.has(p.id)) {
        picked.add(p.id);
        starters.push(p);
        count -= 1;
      }
    }
  };

  take(byPos('TW'), 1);
  take(byPos('ABW'), 4);
  take(byPos('MIT'), 4);
  take(byPos('STU'), 2);

  // Fill any remaining starter spots with best available fit players
  if (starters.length < 11) {
    const rest = pool
      .filter((p) => !picked.has(p.id))
      .sort((a, b) => getPlayerSelectionScore(b) - getPlayerSelectionScore(a));
    take(rest, 11 - starters.length);
  }

  const remaining = pool
    .filter((p) => !picked.has(p.id))
    .sort((a, b) => getPlayerSelectionScore(b) - getPlayerSelectionScore(a));
  const subs = remaining.slice(0, Math.min(3, remaining.length));

  return { starters, subs };
}

/**
 * Returns the club's effective matchday starting-XI strength (accounting for
 * injuries, form, stamina/freshness, and individual morale).
 */
export function getClubEffectiveMatchStrength(
  club: Club,
  preselectedStarters?: Player[],
): number {
  const starters = preselectedStarters ?? selectMatchSquad(club).starters;
  if (starters.length === 0) return getClubAverageRating(club);
  const sum = starters.reduce((acc, p) => acc + getPlayerMatchRating(p), 0);
  return Math.round((sum / starters.length) * 10) / 10;
}

function pickGoalScorer(participants: Player[]): Player | null {
  const outfield = participants.filter((p) => p.position !== 'TW');
  const pool = outfield.length > 0 ? outfield : participants;
  if (pool.length === 0) return null;

  const weights = pool.map((p) => {
    const posWeight =
      p.position === 'STU' ? 5.0 : p.position === 'MIT' ? 2.5 : p.position === 'ABW' ? 0.8 : 0.05;
    return posWeight * (0.6 + p.rating / 100);
  });

  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

function pickAssister(participants: Player[], scorerId: string): Player | null {
  const candidates = participants.filter((p) => p.id !== scorerId && p.position !== 'TW');
  if (candidates.length === 0) return null;

  const weights = candidates.map((p) => {
    const posWeight =
      p.position === 'MIT' ? 4.2 : p.position === 'STU' ? 2.6 : p.position === 'ABW' ? 1.4 : 0.1;
    return posWeight * (0.6 + p.rating / 100);
  });

  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

function pickCardReceiver(participants: Player[]): Player | null {
  if (participants.length === 0) return null;
  const weights = participants.map((p) =>
    p.position === 'ABW' ? 3.2 : p.position === 'MIT' ? 2.6 : p.position === 'STU' ? 1.5 : 0.4,
  );
  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < participants.length; i++) {
    r -= weights[i];
    if (r <= 0) return participants[i];
  }
  return participants[participants.length - 1];
}

function samplePoisson(lambda: number, maxVal = 9): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= Math.random();
  } while (p > L && k < maxVal);
  return k - 1;
}

const TIER_ATTENDANCE_RANGES: Record<number, [number, number]> = {
  1: [30_000, 52_000],
  2: [18_000, 34_000],
  3: [4_000, 11_000],
  4: [450, 1_400],
  5: [260, 460],
  6: [180, 310],
  7: [115, 210],
  8: [60, 145],
};

function computeAttendance(
  homeClub: Club,
  tier: number,
  isCup: boolean,
  homeLeaguePos?: number,
  totalClubsInLeague?: number,
  isTopOrDerby = false,
): number {
  const clampedTier = clamp(tier, 1, 8);
  const [minA, maxA] = TIER_ATTENDANCE_RANGES[clampedTier] ?? [60, 145];
  const mid = (minA + maxA) / 2;

  const moodMod = ((homeClub.teamMood - 65) / 35) * 0.14;
  const clubhouseMod = ((homeClub.facilities.clubhouse - 2) / 8) * 0.14;
  let posMod = 0;
  if (homeLeaguePos !== undefined && totalClubsInLeague && totalClubsInLeague > 1) {
    const half = totalClubsInLeague / 2;
    posMod = ((half - homeLeaguePos) / half) * 0.12;
  }

  const variance = (Math.random() - 0.5) * 0.52;
  let factor = 1 + moodMod + clubhouseMod + posMod + variance;
  if (isCup) {
    factor *= 1.32;
  } else if (isTopOrDerby) {
    factor *= 1.24;
  }

  const raw = Math.round(mid * factor);
  const maxCap = Math.min(
    homeClub.stadiumCapacity,
    Math.round(maxA * (isCup || isTopOrDerby ? 1.32 : 1.04)),
  );
  const minCap = Math.min(maxCap, Math.round(minA * 0.88));
  return clamp(raw, Math.max(25, minCap), Math.max(25, maxCap));
}

interface MatchSimulationResult {
  homeGoals: number;
  awayGoals: number;
  attendance: number;
  homeMoodDelta: number;
  awayMoodDelta: number;
  events: MatchEventNote[];
  homeSquad: { starters: Player[]; subs: Player[] };
  awaySquad: { starters: Player[]; subs: Player[] };
}

function simulateSingleMatch(
  fixture: MatchFixture,
  homeClub: Club,
  awayClub: Club,
  homeTier: number,
  isCup: boolean,
  league?: League,
  collectEvents = false,
): MatchSimulationResult {
  const homeSquad = selectMatchSquad(homeClub);
  const awaySquad = selectMatchSquad(awayClub);

  const homeAvg = getClubEffectiveMatchStrength(homeClub, homeSquad.starters);
  const awayAvg = getClubEffectiveMatchStrength(awayClub, awaySquad.starters);

  const homeMoodMod = (homeClub.teamMood - 60) * 0.08;
  const awayMoodMod = (awayClub.teamMood - 60) * 0.08;
  const homeAdv = 2.5;

  const diff = homeAvg + homeAdv + homeMoodMod - (awayAvg + awayMoodMod);
  // Random matchday variance
  const luck = (Math.random() - 0.5) * 10 + (Math.random() - 0.5) * 6;
  const effectiveDiff = diff + luck;

  // Expected goals model
  const homeLambda = clamp(1.38 + effectiveDiff * 0.048, 0.25, 4.4);
  const awayLambda = clamp(1.12 - effectiveDiff * 0.045, 0.2, 4.0);

  let homeGoals = samplePoisson(homeLambda, 9);
  let awayGoals = samplePoisson(awayLambda, 9);
  let extraTimeGoalTeam: 'home' | 'away' | null = null;

  // Cup matches cannot end in a draw (Verlängerung / Elfmeterschießen)
  if (isCup && homeGoals === awayGoals) {
    const homeWinProb = clamp(0.5 + (homeAvg + 1.5 - awayAvg) * 0.015, 0.25, 0.75);
    if (Math.random() < homeWinProb) {
      homeGoals += 1;
      extraTimeGoalTeam = 'home';
    } else {
      awayGoals += 1;
      extraTimeGoalTeam = 'away';
    }
  }

  let homePos: number | undefined;
  let totalClubs: number | undefined;
  let isTopOrDerby = false;
  if (league && league.standings.length > 0) {
    totalClubs = league.standings.length;
    const hIdx = league.standings.findIndex((s) => s.clubId === homeClub.id);
    const aIdx = league.standings.findIndex((s) => s.clubId === awayClub.id);
    if (hIdx >= 0) homePos = hIdx + 1;
    const bothTop = hIdx >= 0 && aIdx >= 0 && hIdx < 4 && aIdx < 4 && fixture.matchday >= 4;
    const sameTown = homeClub.town.toLowerCase() === awayClub.town.toLowerCase();
    isTopOrDerby = bothTop || sameTown;
  }

  const attendance = computeAttendance(
    homeClub,
    homeTier,
    isCup,
    homePos,
    totalClubs,
    isTopOrDerby,
  );

  fixture.homeGoals = homeGoals;
  fixture.awayGoals = awayGoals;
  fixture.played = true;
  fixture.attendance = attendance;

  const events: MatchEventNote[] = [];

  // Update squad appearances, starts, minutes, stamina, morale, goals, assists, cards, form, mood, and playingTimeRoles
  const applyClubStats = (
    club: Club,
    squad: { starters: Player[]; subs: Player[] },
    goalsFor: number,
    goalsAgainst: number,
    isHome: boolean,
    hasExtraTimeGoal: boolean,
  ): number => {
    const { starters, subs } = squad;
    const participants = [...starters, ...subs];
    const participantIds = new Set(participants.map((p) => p.id));

    for (const p of starters) {
      p.appearances += 1;
      p.starts += 1;
      p.minutesPlayed += 90;
      const ageDrain = p.age >= 32 ? 3 : p.age <= 24 ? -2 : 0;
      const drain = randInt(14, 19) + ageDrain;
      p.stamina = clamp(getPlayerStamina(p) - drain, 15, 100);
    }
    for (const p of subs) {
      p.appearances += 1;
      p.minutesPlayed += randInt(18, 32);
      const drain = randInt(5, 8);
      p.stamina = clamp(getPlayerStamina(p) - drain, 15, 100);
    }
    // Rested squad players recover stamina during matchday
    for (const p of club.players) {
      if (!participantIds.has(p.id) && (p.injuredWeeks ?? 0) <= 0) {
        p.stamina = clamp(getPlayerStamina(p) + randInt(8, 12), 15, 100);
      }
    }

    for (let g = 0; g < goalsFor; g++) {
      const scorer = pickGoalScorer(participants);
      if (scorer) {
        scorer.goals += 1;
        scorer.form = clamp(scorer.form + randInt(3, 6), 30, 99);

        let assistPlayerName: string | undefined;
        if (Math.random() < 0.75) {
          const assister = pickAssister(participants, scorer.id);
          if (assister) {
            assister.assists += 1;
            assistPlayerName = assister.name;
          }
        }

        if (collectEvents) {
          const isEtGoal = hasExtraTimeGoal && g === goalsFor - 1;
          events.push({
            minute: isEtGoal ? randInt(94, 119) : randInt(2, 90),
            type: 'goal',
            playerName: scorer.name,
            clubId: club.id,
            assistPlayerName,
          });
        }
      }
    }

    // Yellow cards (~1.6 per team/match)
    const yellowCount = samplePoisson(1.6, 5);
    for (let y = 0; y < yellowCount; y++) {
      const booked = pickCardReceiver(participants);
      if (booked) {
        booked.yellowCards += 1;
        if (collectEvents) {
          events.push({
            minute: randInt(8, 89),
            type: 'yellow',
            playerName: booked.name,
            clubId: club.id,
          });
        }
      }
    }

    // Occasional red card (~0.07 per team/match)
    if (Math.random() < 0.07) {
      const sentOff = pickCardReceiver(participants);
      if (sentOff) {
        sentOff.redCards += 1;
        if (collectEvents) {
          events.push({
            minute: randInt(22, 88),
            type: 'red',
            playerName: sentOff.name,
            clubId: club.id,
          });
        }
      }
    }

    const won = goalsFor > goalsAgainst;
    const drawn = goalsFor === goalsAgainst;

    for (const p of participants) {
      const fatigueFormDrag = getPlayerStamina(p) < 40 ? -1 : 0;
      const delta =
        (won ? randInt(1, 4) : drawn ? randInt(-1, 2) : randInt(-4, -1)) +
        fatigueFormDrag;
      p.form = clamp(p.form + delta, 30, 99);
      const moraleShift = won ? 2 : drawn ? 0 : -2;
      p.morale = clamp(getPlayerMorale(p) + moraleShift, 10, 100);
    }

    // Harder Teamstimmung + passive personality effects
    let rawMoodDelta = won ? (isHome ? 1 : 2) : drawn ? 0 : -3;

    // Anführer dampens loss drops
    if (!won && !drawn && club.players.some((p) => p.personality === 'Anführer')) {
      rawMoodDelta += 1;
    }

    // Natural pressure drift when mood is high (staying >80 requires active management)
    if (club.teamMood > 82) {
      rawMoodDelta -= 2;
    } else if (club.teamMood > 72) {
      rawMoodDelta -= 1;
    }

    // Passive drag from Egoist / Systemsprenger in squad
    for (const p of club.players) {
      if (p.personality === 'Egoist' && Math.random() < 0.16) {
        rawMoodDelta -= 1;
      } else if (p.personality === 'Systemsprenger' && Math.random() < 0.28) {
        rawMoodDelta -= 1;
      }
    }

    const prevMood = club.teamMood;
    club.teamMood = clamp(club.teamMood + rawMoodDelta, 15, 98);
    const actualMoodDelta = club.teamMood - prevMood;

    // Small chance of a match injury, reduced by pitch quality and increased by fatigue
    const avgPartStamina =
      participants.length > 0
        ? participants.reduce((s, p) => s + getPlayerStamina(p), 0) / participants.length
        : 80;
    const fatigueInjuryMult =
      avgPartStamina < 55 ? 1 + (55 - avgPartStamina) * 0.03 : 1.0;
    const matchInjuryChance = Math.min(
      0.14,
      Math.max(0.012, 0.045 - club.facilities.pitch * 0.003) * fatigueInjuryMult,
    );
    if (participants.length > 0 && Math.random() < matchInjuryChance) {
      // Fatigued players are more likely to be the victim
      const weights = participants.map((p) => {
        const st = getPlayerStamina(p);
        return st < 40 ? 3.2 : st < 60 ? 1.9 : 1.0;
      });
      const totalW = weights.reduce((s, w) => s + w, 0);
      let r = Math.random() * totalW;
      let victim = participants[participants.length - 1];
      for (let i = 0; i < participants.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          victim = participants[i];
          break;
        }
      }
      if (victim && (victim.injuredWeeks ?? 0) <= 0) {
        const { injuryName, weeks } = rollInjury();
        victim.injuredWeeks = weeks;
        victim.injuryName = injuryName;
      }
    }

    recalculatePlayingTimeRoles(club);
    return actualMoodDelta;
  };

  const homeMoodDelta = applyClubStats(
    homeClub,
    homeSquad,
    homeGoals,
    awayGoals,
    true,
    extraTimeGoalTeam === 'home',
  );
  const awayMoodDelta = applyClubStats(
    awayClub,
    awaySquad,
    awayGoals,
    homeGoals,
    false,
    extraTimeGoalTeam === 'away',
  );

  if (collectEvents) {
    events.sort((a, b) => a.minute - b.minute);
  }

  return {
    homeGoals,
    awayGoals,
    attendance,
    homeMoodDelta,
    awayMoodDelta,
    events,
    homeSquad,
    awaySquad,
  };
}

function updateLeagueStandings(
  league: League,
  clubs: Record<string, Club>,
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): void {
  const rowMap = new Map<string, StandingRow>();
  for (const row of league.standings) {
    rowMap.set(row.clubId, row);
  }

  const home = rowMap.get(homeClubId);
  const away = rowMap.get(awayClubId);
  if (!home || !away) return;

  home.played += 1;
  away.played += 1;
  home.goalsFor += homeGoals;
  home.goalsAgainst += awayGoals;
  away.goalsFor += awayGoals;
  away.goalsAgainst += homeGoals;

  if (homeGoals > awayGoals) {
    home.won += 1;
    home.points += 3;
    away.lost += 1;
  } else if (homeGoals < awayGoals) {
    away.won += 1;
    away.points += 3;
    home.lost += 1;
  } else {
    home.drawn += 1;
    away.drawn += 1;
    home.points += 1;
    away.points += 1;
  }

  sortStandings(league, clubs);
}

function sortStandings(league: League, clubs: Record<string, Club>): void {
  league.standings.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    const nameA = clubs[a.clubId]?.name ?? a.clubId;
    const nameB = clubs[b.clubId]?.name ?? b.clubId;
    return nameA.localeCompare(nameB, 'de');
  });
}

interface MatchFinanceBreakdown {
  grossRevenue: number;
  matchCosts: number;
  netIncome: number;
}

function applyUserMatchdayFinances(
  userClub: Club,
  league: League,
  isHome: boolean,
  attendance: number,
): MatchFinanceBreakdown {
  const tier = league.tier;

  if (league.isAmateur) {
    // Authentic amateur football finances (Tiers 5-8): no player wages!
    if (isHome) {
      const grossRevenue = Math.round(attendance * (3.8 + userClub.facilities.clubhouse * 0.25));
      const matchCosts = Math.round(grossRevenue * 0.32 + 55 + (8 - tier) * 18);
      const netIncome = grossRevenue - matchCosts;
      userClub.cash += netIncome;
      return { grossRevenue, matchCosts, netIncome };
    } else {
      const grossRevenue = 0;
      const matchCosts = 30;
      const netIncome = -30;
      userClub.cash += netIncome;
      return { grossRevenue, matchCosts, netIncome };
    }
  } else {
    // Semi-pro / Pro leagues (Tier 1-4): player wages are settled monthly in finances.ts
    const tvShareMap: Record<number, number> = {
      1: 420_000,
      2: 120_000,
      3: 32_000,
      4: 6_500,
    };
    const ticketPriceMap: Record<number, number> = {
      1: 32,
      2: 22,
      3: 15,
      4: 9,
    };
    const tvShare = tvShareMap[tier] ?? 6_500;
    const gateIncome = isHome
      ? Math.round(attendance * (ticketPriceMap[tier] ?? 10) * (1 + userClub.facilities.clubhouse * 0.03))
      : 0;
    const grossRevenue = gateIncome + tvShare;
    const matchCosts = isHome
      ? Math.round(gateIncome * 0.28 + (5 - tier) * 1_800)
      : Math.round((5 - tier) * 900);
    const netIncome = grossRevenue - matchCosts;
    userClub.cash += netIncome;
    return { grossRevenue, matchCosts, netIncome };
  }
}

function simulateCupRoundIfScheduled(
  state: GameState,
  week: number,
  forceRun = false,
): UserMatchReport | null {
  const cup = state.cup;
  if (cup.winnerClubId !== null) return null;

  const cupWeeks = state.cupRoundWeeks ?? CUP_ROUND_DEFAULT_WEEKS;
  const scheduledWeek = cupWeeks[cup.currentRound] ?? CUP_ROUND_DEFAULT_WEEKS[cup.currentRound];
  if (!forceRun && scheduledWeek !== week) return null;

  const roundFixtures = cup.fixtures.filter(
    (f) => !f.played && (f.cupRoundName === cup.roundName || f.matchday === week),
  );
  if (roundFixtures.length === 0) return null;

  const winners: string[] = [];
  const prize = CUP_ROUND_PRIZE_MONEY[cup.currentRound] ?? 1_500;
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  let userCupReport: UserMatchReport | null = null;

  for (const fx of roundFixtures) {
    const home = state.clubs[fx.homeClubId];
    const away = state.clubs[fx.awayClubId];
    if (!home || !away) continue;

    const involvesUser = home.id === userClub.id || away.id === userClub.id;
    const homeTier = state.leagues[home.leagueId]?.tier ?? 8;
    const result = simulateSingleMatch(
      fx,
      home,
      away,
      homeTier,
      true,
      undefined,
      involvesUser,
    );
    const {
      homeGoals,
      awayGoals,
      attendance,
      homeMoodDelta,
      awayMoodDelta,
      events,
      homeSquad,
      awaySquad,
    } = result;

    const winnerId = homeGoals > awayGoals ? home.id : away.id;
    const winner = state.clubs[winnerId];
    winners.push(winnerId);

    // Award prize money to winner
    winner.cash += prize;

    if (involvesUser) {
      const isHome = home.id === userClub.id;
      const userWon = winnerId === userClub.id;
      const opponent = isHome ? away : home;
      const userSquad = isHome ? homeSquad : awaySquad;

      recordOfficialUserMatch(state, {
        userGoals: isHome ? homeGoals : awayGoals,
        opponentGoals: isHome ? awayGoals : homeGoals,
        opponentName: opponent.name,
        attendance,
        isHome,
        competitionName: `${cup.name} (${cup.roundName})`,
        matchday: week,
        starters: userSquad.starters,
        subs: userSquad.subs,
        events,
      });

      const finances = applyUserMatchdayFinances(userClub, userLeague, isHome, attendance);
      const totalGross = finances.grossRevenue + (userWon ? prize : 0);
      const totalNet = finances.netIncome + (userWon ? prize : 0);

      if (isHome) {
        state.seasonAttendanceTotal += attendance;
        state.seasonHomeMatches += 1;
      }
      state.seasonNetIncome += totalNet;

      const report: UserMatchReport = {
        fixtureId: fx.id,
        matchday: week,
        competitionName: `${cup.name} – ${cup.roundName}`,
        isCup: true,
        homeClubId: home.id,
        awayClubId: away.id,
        homeGoals,
        awayGoals,
        attendance,
        grossRevenue: totalGross,
        matchCosts: finances.matchCosts,
        netIncome: totalNet,
        moodDelta: isHome ? homeMoodDelta : awayMoodDelta,
        events,
      };
      state.lastUserMatchReport = report;
      userCupReport = report;

      if (userWon) {
        addNews(
          state,
          `Pokalsensation! ${userClub.shortName} schlägt ${opponent.name} (${homeGoals}:${awayGoals})`,
          `Vor ${attendance.toLocaleString('de-DE')} Zuschauern zieht ${userClub.name} im ${cup.name} (${cup.roundName}) in die nächste Runde ein und kassiert ${prize.toLocaleString('de-DE')} € Prämie!`,
          'cup',
        );
      } else {
        addNews(
          state,
          `Pokal-Aus im ${cup.roundName}: ${home.shortName} – ${away.shortName} ${homeGoals}:${awayGoals}`,
          `Trotz großem Kampf scheidet ${userClub.name} gegen ${opponent.name} aus dem ${cup.name} aus.`,
          'cup',
        );
      }
    }
  }

  if (winners.length <= 1) {
    cup.winnerClubId = winners[0] ?? null;
    if (cup.winnerClubId) {
      const champ = state.clubs[cup.winnerClubId];
      addNews(
        state,
        `${champ.name} gewinnt den ${cup.name}!`,
        `Im Finale triumphierte ${champ.name} und sichert sich den Pokaltitel sowie die Siegprämie von ${prize.toLocaleString('de-DE')} €.`,
        'cup',
      );
    }
    return userCupReport;
  }

  // Pair winners for next cup round
  const nextRound = cup.currentRound + 1;
  const nextRoundName = CUP_ROUND_NAMES[nextRound] ?? `Runde ${nextRound}`;
  const nextWeek =
    cupWeeks[nextRound] ?? CUP_ROUND_DEFAULT_WEEKS[nextRound] ?? Math.min(51, week + 6);

  for (let i = winners.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [winners[i], winners[j]] = [winners[j], winners[i]];
  }

  for (let i = 0; i < winners.length; i += 2) {
    const c1 = state.clubs[winners[i]];
    const c2 = state.clubs[winners[i + 1]];
    if (!c1 || !c2) continue;

    const t1 = state.leagues[c1.leagueId]?.tier ?? 8;
    const t2 = state.leagues[c2.leagueId]?.tier ?? 8;

    let homeId = c1.id;
    let awayId = c2.id;
    if (t2 > t1) {
      homeId = c2.id;
      awayId = c1.id;
    }

    cup.fixtures.push({
      id: `cup_s${state.season}_r${nextRound}_${i / 2 + 1}`,
      leagueId: 'cup_bayern',
      matchday: nextWeek,
      homeClubId: homeId,
      awayClubId: awayId,
      homeGoals: null,
      awayGoals: null,
      played: false,
      isCup: true,
      cupRoundName: nextRoundName,
    });
  }

  cup.currentRound = nextRound;
  cup.roundName = nextRoundName;
  return userCupReport;
}

function formatSigned(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

function maybeTriggerMoodEvent(state: GameState, matchday: number): MoodEvent | null {
  state.lastMoodEvent = null;
  state.recentMoodEvents = [];
  const userClub = state.clubs[state.userClubId];
  if (!userClub || userClub.players.length === 0) return null;

  const dryStreak = state.moodEventDryStreak ?? 0;
  const guaranteed = dryStreak >= 2;

  // ~45% base chance per matchday, guaranteed after 2 dry matchdays
  if (!guaranteed && Math.random() >= 0.45) {
    state.moodEventDryStreak = dryStreak + 1;
    return null;
  }

  state.moodEventDryStreak = 0;

  const player = userClub.players[Math.floor(Math.random() * userClub.players.length)];
  let title = '';
  let description = '';
  let moodDelta = 0;
  let formDelta: number | undefined;
  let formScope: 'player' | 'team' = 'player';

  switch (player.personality) {
    case 'Spaßvogel': {
      const roll = Math.random();
      if (roll < 0.4) {
        moodDelta = randInt(3, 5);
        formDelta = randInt(2, 4);
        formScope = 'player';
        title = `${player.name} bringt die Kabine zum Lachen`;
        description = `Mit trockenen Sprüchen und guter Laune sorgt Spaßvogel ${player.name} für beste Stimmung nach dem Training.`;
      } else if (roll < 0.72) {
        moodDelta = randInt(2, 4);
        title = `Legendäre Kabinen-Playlist von ${player.name}`;
        description = `${player.name} legt vor dem Abschlusstraining seine neue Kabinen-Playlist auf – die ganze Truppe ist locker und fokussiert.`;
      } else {
        moodDelta = -randInt(4, 6);
        formDelta = -randInt(2, 4);
        formScope = 'player';
        title = `${player.name} geht mit einem Scherz zu weit`;
        description = `Ein überzogener Kabinenstreich von ${player.name} kommt bei Teilen der Mannschaft gar nicht gut an.`;
      }
      break;
    }
    case 'Egoist': {
      if (Math.random() < 0.6) {
        moodDelta = -randInt(4, 7);
        title = `Unruhe durch ${player.name}`;
        description = `${player.name} meckert offen über seine Mitspieler und sorgt für gereizte Stimmung in der Kabine.`;
      } else {
        moodDelta = -randInt(3, 5);
        formDelta = randInt(3, 6);
        formScope = 'player';
        title = `${player.name} zieht sein eigenes Ding durch`;
        description = `Im Trainingsspiel ignoriert Egoist ${player.name} freie Mitspieler, schließt aber selbst eiskalt ab – gut für sein Ego, schlecht fürs Klima.`;
      }
      break;
    }
    case 'Systemsprenger': {
      if (Math.random() < 0.65) {
        moodDelta = -randInt(6, 9);
        formDelta = -randInt(2, 3);
        formScope = 'team';
        title = `Eklat im Training um ${player.name}!`;
        description = `Systemsprenger ${player.name} gerät im Training heftig mit Mitspielern aneinander – die Kabine ist spürbar geladen.`;
      } else {
        moodDelta = -randInt(4, 7);
        formDelta = -randInt(4, 6);
        formScope = 'player';
        title = `${player.name} verweigert taktische Anweisungen`;
        description = `Nach einer Diskussion über die Aufstellung verlässt ${player.name} wütend vorzeitig den Platz.`;
      }
      break;
    }
    case 'Anführer': {
      if (Math.random() < 0.55) {
        moodDelta = randInt(3, 6);
        formDelta = randInt(2, 3);
        formScope = 'team';
        title = `Starke Ansprache von ${player.name}`;
        description = `Anführer ${player.name} schwört das Team in der Kabine ein und stärkt den Glauben an die eigene Stärke.`;
      } else {
        moodDelta = randInt(3, 5);
        formDelta = randInt(3, 5);
        formScope = 'player';
        title = `${player.name} geht im Training voran`;
        description = `Mit klarer Kommunikation und vollem Einsatz übernimmt ${player.name} Verantwortung und reißt die Mannschaft mit.`;
      }
      break;
    }
    case 'Teamplayer': {
      if (Math.random() < 0.55) {
        moodDelta = randInt(3, 5);
        title = `${player.name} stärkt den Zusammenhalt`;
        description = `Teamplayer ${player.name} organisiert einen gemeinsamen Mannschaftsabend im Vereinsheim – alle ziehen wieder an einem Strang.`;
      } else {
        moodDelta = randInt(2, 4);
        formDelta = randInt(2, 3);
        formScope = 'team';
        title = `Vorbildlicher Teamgeist von ${player.name}`;
        description = `${player.name} hilft den jüngeren Spielern nach dem Training bei den Standards und schweißt die Truppe noch enger zusammen.`;
      }
      break;
    }
    case 'Lokalpatriot': {
      if (Math.random() < 0.55) {
        moodDelta = randInt(3, 5);
        formDelta = randInt(3, 6);
        formScope = 'player';
        title = `${player.name} lebt den Verein`;
        description = `Lokalpatriot ${player.name} packt nach dem Training beim Platzaufbau mit an und erinnert alle daran, wofür das Wappen auf der Brust steht.`;
      } else {
        moodDelta = randInt(2, 5);
        title = `Heimatstolz rund um ${player.name}`;
        description = `${player.name} trommelt Freunde und Nachbarn aus dem Ort für das nächste Spiel zusammen – die Vorfreude am Sportplatz steigt.`;
      }
      break;
    }
    case 'Trainingsweltmeister': {
      if (Math.random() < 0.55) {
        moodDelta = randInt(2, 4);
        formDelta = randInt(4, 7);
        formScope = 'player';
        title = `${player.name} überragt in jeder Einheit`;
        description = `Trainingsweltmeister ${player.name} spult Extraschichten ab und präsentiert sich in bestechender Frühform.`;
      } else {
        moodDelta = randInt(2, 3);
        formDelta = randInt(2, 3);
        formScope = 'team';
        title = `${player.name} reißt die Truppe im Training mit`;
        description = `Mit vorbildlichem Einsatz und hohem Tempo pusht ${player.name} das gesamte Team zu mehr Leidenschaft.`;
      }
      break;
    }
  }

  userClub.teamMood = clamp(userClub.teamMood + moodDelta, 15, 98);

  if (formDelta !== undefined && formDelta !== 0) {
    if (formScope === 'team') {
      for (const p of userClub.players) {
        p.form = clamp(p.form + formDelta, 30, 99);
      }
    } else {
      player.form = clamp(player.form + formDelta, 30, 99);
    }
  }

  const parts: string[] = [`Teamstimmung ${formatSigned(moodDelta)}`];
  if (formDelta !== undefined && formDelta !== 0) {
    const scopeLabel = formScope === 'team' ? 'Team' : player.name;
    parts.push(`Form ${formatSigned(formDelta)} (${scopeLabel})`);
  }
  const effectSummary = parts.join(' · ');

  const event: MoodEvent = {
    id: makeId('mood'),
    matchday,
    playerName: player.name,
    personality: player.personality,
    title,
    description,
    moodDelta,
    formDelta,
    effectSummary,
  };

  state.lastMoodEvent = event;
  state.recentMoodEvents = [event];

  addNews(
    state,
    title,
    `${description} (${effectSummary})`,
    'club',
  );

  return event;
}

function processPendingTransfersForWindow(
  state: GameState,
  targetWindow: 'summer' | 'winter',
): string[] {
  const userClub = state.clubs[state.userClubId];
  if (!userClub || !Array.isArray(state.pendingTransfers) || state.pendingTransfers.length === 0) {
    return [];
  }

  const remaining = [];
  const arrivals: string[] = [];

  for (const pt of state.pendingTransfers) {
    if (pt.targetWindow !== targetWindow) {
      remaining.push(pt);
      continue;
    }

    const fromClub = state.clubs[pt.fromClubId];
    if (!fromClub) continue;

    const idx = fromClub.players.findIndex((p) => p.id === pt.playerId);
    if (idx === -1) continue;

    const [rawPlayer] = fromClub.players.splice(idx, 1);
    const evaluatedPlayer = applySigningEvaluationPhase(
      rawPlayer,
      state,
      pt.estimatedRating,
    );
    evaluatedPlayer.joinedSeason = state.season;
    evaluatedPlayer.isTrialist = undefined;
    if (typeof pt.offeredWage === 'number') {
      evaluatedPlayer.monthlyWage = pt.offeredWage;
    }
    if (typeof pt.contractSeasons === 'number') {
      evaluatedPlayer.contractSeasonsLeft = pt.contractSeasons;
    }
    userClub.players.push(evaluatedPlayer);

    recalculatePlayingTimeRoles(fromClub);
    recalculatePlayingTimeRoles(userClub);

    const arrivalLabel = `${evaluatedPlayer.name} (${evaluatedPlayer.position}, ~${evaluatedPlayer.rating}, von ${pt.fromClubName})`;
    arrivals.push(arrivalLabel);

    const windowLabel =
      targetWindow === 'summer'
        ? 'Wechselperiode I (Sommer)'
        : 'Wechselperiode II (Winter)';
    addNews(
      state,
      `Neuzugang eingetroffen: ${evaluatedPlayer.name}`,
      `${evaluatedPlayer.name} (${evaluatedPlayer.position}, ${evaluatedPlayer.age} J.) wechselt mit Öffnung der ${windowLabel} von ${pt.fromClubName} zu ${userClub.name}! In den ersten 4 Wochen zeigt sich im Training seine wahre Stärke.`,
      'recruiting',
    );
  }

  state.pendingTransfers = remaining;
  return arrivals;
}

export interface TrainingFocusConfig {
  label: string;
  shortEffect: string;
  growthMult: number;
  staminaMin: number;
  staminaMax: number;
  formMin: number;
  formMax: number;
  moodMin: number;
  moodMax: number;
  moraleDelta: number;
  injuryMult: number;
}

export const TRAINING_FOCUS_CONFIG: Record<TrainingFocus, TrainingFocusConfig> = {
  balanced: {
    label: 'Ausgewogen',
    shortEffect: 'Wachstum 1,0× · Frische +12 · Risiko normal',
    growthMult: 1.0,
    staminaMin: 11,
    staminaMax: 14,
    formMin: 0,
    formMax: 1,
    moodMin: 0,
    moodMax: 0,
    moraleDelta: 0,
    injuryMult: 1.0,
  },
  technique: {
    label: 'Entwicklung',
    shortEffect: 'Wachstum 1,4× · Frische nur +4 (ermüdet!) · Risiko +25%',
    growthMult: 1.42,
    staminaMin: 3,
    staminaMax: 6,
    formMin: 0,
    formMax: 1,
    moodMin: -1,
    moodMax: 0,
    moraleDelta: -1,
    injuryMult: 1.25,
  },
  fitness: {
    label: 'Regeneration',
    shortEffect: 'Frische +21 · Form +2 · Wachstum 0,7× · Risiko -28%',
    growthMult: 0.72,
    staminaMin: 19,
    staminaMax: 24,
    formMin: 1,
    formMax: 3,
    moodMin: 0,
    moodMax: 0,
    moraleDelta: 1,
    injuryMult: 0.72,
  },
  teamspirit: {
    label: 'Teamgeist',
    shortEffect: 'Stimmung +2 · Moral +2 · Frische +15 · Wachstum 0,75×',
    growthMult: 0.75,
    staminaMin: 14,
    staminaMax: 17,
    formMin: 0,
    formMax: 1,
    moodMin: 1,
    moodMax: 2,
    moraleDelta: 2,
    injuryMult: 0.7,
  },
};

const TIER_EXPECTED_STARTER_RATING: Record<number, number> = {
  1: 84,
  2: 76,
  3: 68,
  4: 61,
  5: 53,
  6: 44,
  7: 34,
  8: 24,
};

function getClubMatchesPlayed(state: GameState, club: Club): number {
  let leaguePlayed =
    state.leagues[club.leagueId]?.standings.find((s) => s.clubId === club.id)?.played ?? -1;

  // After promotion/relegation swaps (before standings reset), the club's completed
  // standing row still lives in its previous league.
  if (leaguePlayed < 0) {
    leaguePlayed = 0;
    for (const lg of Object.values(state.leagues)) {
      const row = lg.standings.find((s) => s.clubId === club.id);
      if (row) {
        leaguePlayed = row.played;
        break;
      }
    }
  }

  let cupPlayed = 0;
  for (const f of state.cup.fixtures) {
    if (f.played && (f.homeClubId === club.id || f.awayClubId === club.id)) {
      cupPlayed += 1;
    }
  }

  const totalMatches = leaguePlayed + cupPlayed;
  if (totalMatches > 0) {
    return totalMatches;
  }

  return club.players.reduce((m, p) => Math.max(m, p.appearances), 0);
}

/**
 * Computes a development speed multiplier based on a player's competitive playing time.
 * - Pre-season / < 2 club matches: 1.0x (neutral)
 * - Regular starter (minutesRatio >= 0.70): ~1.22x–1.34x
 * - Solid rotation (minutesRatio >= 0.35): ~0.95x–1.12x
 * - Low playing time / occasional sub (minutesRatio >= 0.12): ~0.55x–0.87x
 * - Benchwarmer (minutesRatio < 0.12): ~0.25x–0.40x
 */
export function getPlayingTimeDevelopmentFactor(
  player: Player,
  clubMatchesPlayed: number,
): number {
  if (clubMatchesPlayed < 2) {
    return 1.0;
  }

  const maxPossibleMinutes = clubMatchesPlayed * 90;
  const minutesRatio = clamp(player.minutesPlayed / maxPossibleMinutes, 0, 1);

  let baseFactor: number;
  if (minutesRatio >= 0.7) {
    const t = (minutesRatio - 0.7) / 0.3;
    baseFactor = 1.22 + t * 0.08;
  } else if (minutesRatio >= 0.35) {
    const t = (minutesRatio - 0.35) / 0.35;
    baseFactor = 0.95 + t * 0.15;
  } else if (minutesRatio >= 0.12) {
    const t = (minutesRatio - 0.12) / 0.23;
    baseFactor = 0.55 + t * 0.3;
  } else {
    const t = minutesRatio / 0.12;
    baseFactor = 0.25 + t * 0.15;
  }

  const startRatio = clamp(player.starts / clubMatchesPlayed, 0, 1);
  let roleBonus = 0;
  if (player.playingTimeRole === 'Stammspieler' && startRatio >= 0.5) {
    roleBonus = 0.04;
  } else if (player.playingTimeRole === 'Rotation' && player.appearances >= 2) {
    roleBonus = 0.02;
  } else if (player.playingTimeRole === 'Bankdrücker' && minutesRatio < 0.12) {
    roleBonus = -0.02;
  }

  return clamp(Math.round((baseFactor + roleBonus) * 100) / 100, 0.25, 1.35);
}

function runWeeklyTraining(state: GameState, week: number): WeeklyTrainingReport {
  const userClub = state.clubs[state.userClubId];
  const focus: TrainingFocus = state.trainingFocus ?? 'balanced';
  const cfg = TRAINING_FOCUS_CONFIG[focus];

  const developedPlayers: WeeklyTrainingReport['developedPlayers'] = [];
  const evaluatedPlayers: NonNullable<WeeklyTrainingReport['evaluatedPlayers']> = [];
  const injuries: WeeklyTrainingReport['injuries'] = [];
  const recoveredPlayers: string[] = [];

  let moodDelta = 0;
  let formAvgDelta = 0;
  let avgStamina = 100;
  let staminaAvgDelta = 0;

  if (userClub && userClub.players.length > 0) {
    const prevAvgForm =
      userClub.players.reduce((sum, p) => sum + p.form, 0) / userClub.players.length;
    const prevAvgStamina = getClubAverageStamina(userClub);
    const prevMood = userClub.teamMood;

    // 1. Heal existing injuries & progress 4-week Kennenlernphase for new signings
    for (const p of userClub.players) {
      if ((p.injuredWeeks ?? 0) > 0) {
        p.injuredWeeks = Math.max(0, (p.injuredWeeks ?? 0) - 1);
        p.stamina = clamp(getPlayerStamina(p) + 12, 20, 100);
        if (p.injuredWeeks === 0) {
          p.injuryName = undefined;
          recoveredPlayers.push(p.name);
        }
      }

      if ((p.evaluationWeeksLeft ?? 0) > 0 && typeof p.trueRating === 'number') {
        const weeksLeft = p.evaluationWeeksLeft ?? 1;
        const diff = p.trueRating - p.rating;
        if (weeksLeft <= 1) {
          const initialEst = p.initialEstimatedRating ?? p.rating;
          p.rating = p.trueRating;
          p.truePotential = Math.max(p.truePotential, p.rating);
          p.potentialMin = clamp(Math.min(p.potentialMin, p.truePotential), p.rating, p.truePotential);
          p.potentialMax = Math.max(p.potentialMax, p.truePotential);
          p.evaluationWeeksLeft = 0;
          evaluatedPlayers.push({
            playerId: p.id,
            playerName: p.name,
            estimatedRating: initialEst,
            finalRating: p.rating,
          });
          const delta = p.rating - initialEst;
          const deltaLabel = delta > 0 ? `+${delta}` : `${delta}`;
          addNews(
            state,
            `Einschätzung abgeschlossen: ${p.name} (Stärke ${p.rating})`,
            `Nach 4 Wochen im Training stehen echte Stärke (${p.rating}, Einschätzung: ${initialEst}, ${deltaLabel}) und Potenzial (${p.potentialMin}–${p.potentialMax}) von ${p.name} fest.`,
            'club',
          );
        } else {
          // Reveal a portion of the gap each week
          const step = Math.round(diff / weeksLeft);
          p.rating = clamp(p.rating + step, 10, 95);
          p.evaluationWeeksLeft = weeksLeft - 1;
        }
      }
    }

    // 2. Apply training focus + realistic mood pressure (staying >80 requires active management)
    const userLeague = state.leagues[userClub.leagueId];
    const avgLeagueFac =
      userLeague && userLeague.clubIds.length > 0
        ? userLeague.clubIds.reduce(
            (sum, cid) => sum + getFacilityScore(state.clubs[cid]?.facilities ?? userClub.facilities),
            0,
          ) / userLeague.clubIds.length
        : 2;
    const myFac = getFacilityScore(userClub.facilities);
    const unhappyCount = userClub.players.filter((p) => p.wantsToLeave).length;

    let rawMoodGain = randInt(cfg.moodMin, cfg.moodMax);
    if (userClub.teamMood > 84) {
      rawMoodGain -= 2;
    } else if (userClub.teamMood > 72) {
      rawMoodGain -= 1;
    }
    if (myFac < avgLeagueFac - 0.6 && Math.random() < 0.4) {
      rawMoodGain -= 1;
    }
    if (unhappyCount >= 2) {
      rawMoodGain -= 1;
    }
    userClub.teamMood = clamp(userClub.teamMood + rawMoodGain, 15, 98);
    moodDelta = userClub.teamMood - prevMood;

    const facilityGrowthBonus =
      1 + (userClub.facilities.trainingGear + userClub.facilities.youthPitch) * 0.035;
    const userMatchesPlayed = getClubMatchesPlayed(state, userClub);

    for (const p of userClub.players) {
      if ((p.injuredWeeks ?? 0) > 0) {
        // Injured players lose a tiny bit of match sharpness and gain no training progress
        p.form = clamp(p.form - 1, 30, 99);
        continue;
      }

      // Stamina recovery depends strongly on training focus
      const ageRecMod = p.age >= 32 ? -2 : p.age <= 22 ? 1 : 0;
      const staminaGain = randInt(cfg.staminaMin, cfg.staminaMax) + ageRecMod;
      p.stamina = clamp(getPlayerStamina(p) + staminaGain, 15, 100);

      // Morale nudge from training focus
      if (cfg.moraleDelta !== 0) {
        p.morale = clamp(getPlayerMorale(p) + cfg.moraleDelta, 10, 100);
      }

      // Form adjustment (slight pull toward 68, fatigued players struggle to keep form)
      const drift = p.form > 82 ? -1 : p.form < 55 ? 1 : 0;
      const fatigueFormPenalty = getPlayerStamina(p) < 45 ? -2 : getPlayerStamina(p) < 60 ? -1 : 0;
      const formGain = randInt(cfg.formMin, cfg.formMax) + drift + fatigueFormPenalty;
      p.form = clamp(p.form + formGain, 30, 99);

      // Realistic slow rating development via trainingProgress (0..100 -> +1 rating)
      // Severely exhausted players (< 45 stamina) absorb less training
      if (p.rating < p.truePotential && p.age <= 27) {
        const potentialGap = p.truePotential - p.rating;
        const isWonderkid = potentialGap >= 12 && p.age <= 21;

        let baseProgress: number;
        if (isWonderkid) {
          baseProgress = 5.5 + Math.random() * 4.5; // ~3-5 rating/season
        } else if (p.age <= 21) {
          baseProgress = 0.9 + Math.random() * 1.1; // ~0-1 rating/season
        } else if (p.age <= 25) {
          baseProgress = 0.45 + Math.random() * 0.75; // rare +1/season
        } else {
          baseProgress = 0.15 + Math.random() * 0.35; // very rare +1
        }

        const personalityMult = p.personality === 'Trainingsweltmeister' ? 1.25 : 1.0;
        const playingTimeFactor = getPlayingTimeDevelopmentFactor(p, userMatchesPlayed);
        const staminaLearnFactor = getPlayerStamina(p) < 45 ? 0.65 : 1.0;
        const gained =
          baseProgress *
          cfg.growthMult *
          facilityGrowthBonus *
          personalityMult *
          playingTimeFactor *
          staminaLearnFactor;
        p.trainingProgress = (p.trainingProgress ?? 0) + gained;

        if (p.trainingProgress >= 100) {
          const oldRating = p.rating;
          p.rating = clamp(p.rating + 1, 10, p.truePotential);
          p.potentialMin = Math.max(p.potentialMin, p.rating);
          p.trainingProgress = Math.max(0, p.trainingProgress - 100);
          if (p.rating > oldRating) {
            developedPlayers.push({
              playerId: p.id,
              playerName: p.name,
              oldRating,
              newRating: p.rating,
              isWonderkid,
            });
          }
        }
      }
    }

    // 3. Roll realistic training injury (reduced by pitch quality, increased by fatigue)
    const fitPlayers = userClub.players.filter((p) => (p.injuredWeeks ?? 0) <= 0);
    avgStamina = getClubAverageStamina(userClub);
    const fatigueRiskMult = avgStamina < 60 ? 1 + (60 - avgStamina) * 0.025 : 1.0;
    const trainingInjuryChance = Math.min(
      0.22,
      Math.max(0.018, (0.095 - userClub.facilities.pitch * 0.0065) * cfg.injuryMult) *
        fatigueRiskMult,
    );
    if (fitPlayers.length > 11 && Math.random() < trainingInjuryChance) {
      // Fatigued players are more likely to pull a muscle in training
      const weights = fitPlayers.map((p) => {
        const st = getPlayerStamina(p);
        return st < 45 ? 3.0 : st < 65 ? 1.8 : 1.0;
      });
      const totalW = weights.reduce((s, w) => s + w, 0);
      let r = Math.random() * totalW;
      let victim = fitPlayers[fitPlayers.length - 1];
      for (let i = 0; i < fitPlayers.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          victim = fitPlayers[i];
          break;
        }
      }
      const { injuryName, weeks } = rollInjury();
      victim.injuredWeeks = weeks;
      victim.injuryName = injuryName;
      injuries.push({
        playerId: victim.id,
        playerName: victim.name,
        injuryName,
        weeks,
      });
      addNews(
        state,
        `Trainingsverletzung: ${victim.name} fällt aus`,
        `${victim.name} zog sich im Training eine ${injuryName} zu und fehlt voraussichtlich ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'}.`,
        'club',
      );
    }

    const nextAvgForm =
      userClub.players.reduce((sum, p) => sum + p.form, 0) / userClub.players.length;
    formAvgDelta = Math.round((nextAvgForm - prevAvgForm) * 10) / 10;
    staminaAvgDelta = avgStamina - prevAvgStamina;
  }

  // Light maintenance for AI clubs (injury healing, balanced stamina recovery & gentle form/morale drift)
  for (const club of Object.values(state.clubs)) {
    if (club.id === state.userClubId) continue;
    for (const p of club.players) {
      if ((p.injuredWeeks ?? 0) > 0) {
        p.injuredWeeks = Math.max(0, (p.injuredWeeks ?? 0) - 1);
        p.stamina = clamp(getPlayerStamina(p) + 14, 20, 100);
        if (p.injuredWeeks === 0) {
          p.injuryName = undefined;
        }
      } else {
        p.stamina = clamp(getPlayerStamina(p) + randInt(12, 16), 20, 100);
        if (p.form > 75) {
          p.form -= 1;
        } else if (p.form < 58) {
          p.form += 1;
        }
        const curMorale = getPlayerMorale(p);
        if (curMorale < 65) p.morale = curMorale + 1;
        else if (curMorale > 80) p.morale = curMorale - 1;
      }
    }
  }

  return {
    week,
    focus,
    moodDelta,
    formAvgDelta,
    avgStamina,
    staminaAvgDelta,
    developedPlayers,
    evaluatedPlayers,
    injuries,
    recoveredPlayers,
  };
}

/**
 * Evaluates senior player satisfaction (morale), sets early "wantsToLeave" warnings,
 * and handles realistic departures of unhappy, underpaid, or overqualified players.
 * Respects a minimum squad size of 13 players.
 */
interface SeniorDepartureCheckResult {
  departures: PlayerDeparture[];
  newlyUnhappy: {
    playerName: string;
    position: Position;
    rating: number;
    reason: string;
  }[];
}

/**
 * Gradually evolves player loyalty (Treue) over time at their current club.
 * Called every 4 weeks (~13 ticks per 52-week season) so players starting at
 * 25–65 reach max loyalty (100 = Urgestein) after roughly 3–5 seasons.
 */
function evolveClubPlayersLoyalty(state: GameState, currentWeek: number): void {
  if (currentWeek % 5 !== 0) return;
  const isBonusTick = currentWeek % 15 === 0;
  const isSlowTick = currentWeek % 10 === 0;

  for (const club of Object.values(state.clubs)) {
    for (const p of club.players) {
      const morale = getPlayerMorale(p);
      if (p.wantsToLeave || morale < 38) {
        if (morale < 30 && isSlowTick) {
          p.loyalty = clamp(p.loyalty - 1, 15, 100);
        }
        continue;
      }

      let gain = 0;
      if (p.personality === 'Egoist' || p.personality === 'Systemsprenger') {
        gain = isSlowTick ? 1 : 0; // ~5/season
      } else if (
        p.personality === 'Lokalpatriot' ||
        p.personality === 'Teamplayer' ||
        p.personality === 'Anführer'
      ) {
        gain = 1 + (isBonusTick ? 1 : 0); // ~13/season -> max in ~3 seasons
      } else {
        gain = 1; // ~10/season -> max in ~4-5 seasons
      }

      if (gain > 0 && p.loyalty < 100) {
        p.loyalty = clamp(p.loyalty + gain, 15, 100);
      }
    }
  }
}

function evaluateSeniorMoraleAndDepartures(
  state: GameState,
  isTransferWindowOpen: boolean,
): SeniorDepartureCheckResult {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague || userClub.players.length === 0) {
    return { departures: [], newlyUnhappy: [] };
  }

  const tier = clamp(userLeague.tier, 1, 8);
  const hasContracts = hasContractsForTier(tier);
  const tierStarterAvg = TIER_EXPECTED_STARTER_RATING[tier] ?? 24;
  const clubMatches = getClubMatchesPlayed(state, userClub);
  const departures: PlayerDeparture[] = [];
  const newlyUnhappy: SeniorDepartureCheckResult['newlyUnhappy'] = [];

  const remainingPlayers: Player[] = [];
  let currentSquadSize = userClub.players.length;

  for (const p of userClub.players) {
    let morale = getPlayerMorale(p);
    const stamina = getPlayerStamina(p);
    const isUrgestein = p.loyalty >= 100;
    const isVolatile = p.personality === 'Egoist' || p.personality === 'Systemsprenger';
    const isLoyalType = p.personality === 'Teamplayer' || p.personality === 'Lokalpatriot';

    // 1. Playing time impact (only after at least 4 matches played)
    // Personality has a major impact on whether a player accepts sitting on the bench.
    const isBenchwarmer = clubMatches >= 4 && p.playingTimeRole === 'Bankdrücker';
    if (clubMatches >= 4) {
      if (p.playingTimeRole === 'Stammspieler') {
        morale += 1;
      } else if (p.playingTimeRole === 'Bankdrücker') {
        let benchDrop = 2;
        if (p.personality === 'Systemsprenger') {
          benchDrop = 6;
        } else if (p.personality === 'Egoist') {
          benchDrop = 5;
        } else if (p.personality === 'Teamplayer') {
          // Teamplayer ordnet sich für die Mannschaft unter
          benchDrop = userClub.teamMood < 55 ? 1 : 0;
        } else if (p.personality === 'Lokalpatriot') {
          benchDrop = p.loyalty >= 75 ? 0 : 1;
        } else {
          // Anführer, Trainingsweltmeister, Spaßvogel
          if (p.loyalty >= 90) benchDrop = 0;
          else if (p.loyalty >= 70) benchDrop = 1;
        }

        if (isVolatile && p.loyalty >= 80) {
          benchDrop = Math.max(2, benchDrop - 1);
        }
        if (isUrgestein) {
          benchDrop = 0;
        }
        morale -= benchDrop;
      }
    }

    // 2. Team mood / chemistry influence
    if (userClub.teamMood < 48) {
      morale -= isUrgestein ? 1 : 2;
    } else if (userClub.teamMood >= 78) {
      morale += 1;
    }

    // 3. Overqualification (player is clearly too good for this league tier)
    const trueRating = p.trueRating ?? p.rating;
    const isOverqualified = tier > 1 && trueRating >= tierStarterAvg + 7;
    if (isOverqualified && !isUrgestein) {
      const loyaltyShield =
        p.loyalty >= 82 || p.personality === 'Lokalpatriot' ? 2 : p.loyalty >= 65 ? 1 : 0;
      const ambDrop = Math.max(0, 2 - loyaltyShield);
      if (ambDrop > 0) {
        morale -= ambDrop;
      }
    }

    // 4. Wage / Aufwandsentschädigung dissatisfaction (ab Landesliga / Tier <= 6)
    const underpaid = hasContracts && isPlayerUnderpaid(p, tier);
    const expectedWage = hasContracts ? getExpectedMonthlyWage(p, tier) : 0;
    if (underpaid) {
      const isKey = p.playingTimeRole === 'Stammspieler' || trueRating >= tierStarterAvg;
      let wageDrop = isKey ? 3 : 2;
      if (isUrgestein) wageDrop = 1;
      else if (p.personality === 'Egoist') wageDrop += 1;
      morale -= wageDrop;
    }

    // 5. Severe exhaustion drags morale slightly
    if (stamina < 35) {
      morale -= 1;
    }

    morale = clamp(morale, 10, 100);
    p.morale = morale;

    // 6. Determine whether player wants to leave and why
    // Higher loyalty delays or completely prevents transfer requests; Urgesteine stay loyal.
    const wasWantsToLeave = Boolean(p.wantsToLeave);
    let leaveReason: string | undefined;

    const benchMoraleThreshold = isVolatile
      ? 56
      : p.personality === 'Teamplayer'
        ? 26
        : p.personality === 'Lokalpatriot'
          ? 30
          : p.loyalty >= 80
            ? 30
            : p.loyalty >= 60
              ? 38
              : 45;

    const benchImmune =
      isUrgestein ||
      (p.personality === 'Teamplayer' && p.loyalty >= 75) ||
      (p.personality === 'Lokalpatriot' && p.loyalty >= 80);

    const overqualImmune =
      isUrgestein || p.loyalty >= 82 || p.personality === 'Lokalpatriot';

    if (underpaid && morale < (isUrgestein ? 22 : isVolatile ? 60 : 52)) {
      leaveReason = `Unzufrieden mit dem Gehalt (erwartet ca. ${expectedWage.toLocaleString('de-DE')} €/Mo.) – Konkurrenten klopfen an`;
    } else if (isOverqualified && !overqualImmune && morale < (isVolatile ? 66 : 58)) {
      leaveReason = 'Zu stark für diese Liga – sucht höhere Herausforderung';
    } else if (isBenchwarmer && !benchImmune && morale < benchMoraleThreshold) {
      leaveReason = isVolatile
        ? 'Will unbedingt spielen – droht wegen Bankrolle mit sofortigem Abschied'
        : 'Unzufrieden mit zu wenig Spielzeit';
    } else if (!isUrgestein && morale < (p.loyalty >= 80 ? 28 : 40) && userClub.teamMood < 50) {
      leaveReason = 'Unzufrieden mit der Teamchemie – erwägt Wechsel zur Konkurrenz';
    } else if (!isUrgestein && morale < (p.loyalty >= 85 ? 22 : isVolatile ? 44 : 36)) {
      leaveReason = 'Unzufrieden mit der eigenen Situation im Verein';
    }

    if (leaveReason) {
      p.unhappyWeeks = (p.unhappyWeeks ?? 0) + 1;
      p.wantsToLeave = true;
      p.leaveReason = leaveReason;
      if (!wasWantsToLeave) {
        newlyUnhappy.push({
          playerName: p.name,
          position: p.position,
          rating: p.rating,
          reason: leaveReason,
        });
      }
    } else {
      p.unhappyWeeks = Math.max(0, (p.unhappyWeeks ?? 0) - 1);
      if (p.unhappyWeeks === 0) {
        p.wantsToLeave = false;
        p.leaveReason = undefined;
      }
    }

    // 7. Roll actual departure (max 1 senior departure per week, min squad size 13)
    // Patience (unhappy weeks before leaving) scales strongly with loyalty & personality.
    let requiredUnhappyWeeks =
      p.loyalty >= 90 ? 10 : p.loyalty >= 75 ? 7 : p.loyalty >= 55 ? 5 : 3;
    if (isVolatile) requiredUnhappyWeeks = Math.max(2, requiredUnhappyWeeks - 1);
    else if (isLoyalType) requiredUnhappyWeeks += 3;

    const canLeave =
      departures.length === 0 &&
      currentSquadSize > 13 &&
      p.wantsToLeave &&
      (p.unhappyWeeks ?? 0) >= requiredUnhappyWeeks;

    if (canLeave) {
      let leaveChance = 0;
      if (isTransferWindowOpen) {
        const moraleFactor = clamp((55 - morale) / 45, 0, 1) * 0.2;
        const overqualBonus = isOverqualified && !overqualImmune ? 0.1 : 0;
        const loyaltyBrake =
          p.loyalty >= 90
            ? -0.14
            : p.loyalty >= 75
              ? -0.09
              : p.loyalty <= 35
                ? 0.06
                : 0;
        const personalityMod = isVolatile ? 0.08 : isLoyalType ? -0.05 : 0;
        leaveChance = clamp(
          0.12 + moraleFactor + overqualBonus + loyaltyBrake + personalityMod,
          0.03,
          0.42,
        );
      } else if (morale <= (isVolatile ? 28 : 18) && (p.unhappyWeeks ?? 0) >= requiredUnhappyWeeks + 3) {
        // Rare immediate amateur exit if deeply unhappy for a long time
        leaveChance = isVolatile ? 0.16 : 0.08;
      }

      if (leaveChance > 0 && Math.random() < leaveChance) {
        // Pick a realistic destination club
        const destCandidates = Object.values(state.clubs).filter((c) => {
          if (c.id === userClub.id || c.players.length >= 24) return false;
          const cTier = state.leagues[c.leagueId]?.tier ?? 8;
          if (isOverqualified) {
            return cTier < tier && cTier >= Math.max(1, tier - 2);
          }
          return cTier >= tier && cTier <= Math.min(8, tier + 1);
        });

        const destClub =
          destCandidates.length > 0
            ? destCandidates[Math.floor(Math.random() * destCandidates.length)]
            : null;
        const destName = destClub ? destClub.name : 'ein anderer Verein';

        if (destClub) {
          p.joinedSeason = state.season;
          p.loyalty = clamp(Math.round(p.loyalty * 0.4 + randInt(18, 34)), 18, 62);
          p.morale = 78;
          p.stamina = clamp(getPlayerStamina(p), 65, 100);
          p.unhappyWeeks = 0;
          p.wantsToLeave = false;
          p.leaveReason = undefined;
          destClub.players.push(p);
          recalculatePlayingTimeRoles(destClub);
        }

        currentSquadSize -= 1;
        const finalReason = leaveReason ?? 'Suchte eine neue Herausforderung';
        departures.push({
          playerId: p.id,
          playerName: p.name,
          position: p.position,
          rating: p.rating,
          isYouth: false,
          destinationClubName: destName,
          reason: finalReason,
        });

        addNews(
          state,
          `Abgang: ${p.name} verlässt ${userClub.shortName}`,
          `${p.name} (${p.position}, Stärke ${p.rating}) wechselt zu ${destName}. Grund: ${finalReason}.`,
          'club',
        );
        continue;
      }
    }

    remainingPlayers.push(p);
  }

  if (departures.length > 0) {
    userClub.players = remainingPlayers;
    recalculatePlayingTimeRoles(userClub);
  }

  return { departures, newlyUnhappy };
}

function simulateFriendlyMatch(
  state: GameState,
  friendly: FriendlyFixture,
): UserMatchReport | null {
  const home = state.clubs[friendly.homeClubId];
  const away = state.clubs[friendly.awayClubId];
  if (!home || !away) return null;

  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const homeTier = state.leagues[home.leagueId]?.tier ?? 8;

  const homeSquad = selectMatchSquad(home);
  const awaySquad = selectMatchSquad(away);
  const homeAvg = getClubEffectiveMatchStrength(home, homeSquad.starters);
  const awayAvg = getClubEffectiveMatchStrength(away, awaySquad.starters);
  const diff = homeAvg + 1.5 - awayAvg + (Math.random() - 0.5) * 10;

  const homeLambda = clamp(1.45 + diff * 0.045, 0.3, 4.2);
  const awayLambda = clamp(1.2 - diff * 0.045, 0.25, 3.8);

  const homeGoals = samplePoisson(homeLambda, 8);
  const awayGoals = samplePoisson(awayLambda, 8);

  const leagueAtt = computeAttendance(home, homeTier, false);
  const attendance = Math.max(20, Math.round(leagueAtt * 0.45));

  friendly.homeGoals = homeGoals;
  friendly.awayGoals = awayGoals;
  friendly.played = true;
  friendly.attendance = attendance;

  const events: MatchEventNote[] = [];
  const applyFriendlyPractice = (
    club: Club,
    squad: { starters: Player[]; subs: Player[] },
    goalsFor: number,
    goalsAgainst: number,
  ): number => {
    const { starters, subs } = squad;
    const participants = [...starters, ...subs];

    for (const p of starters) {
      p.stamina = clamp(getPlayerStamina(p) - randInt(9, 13), 20, 100);
    }
    for (const p of subs) {
      p.stamina = clamp(getPlayerStamina(p) - randInt(4, 6), 20, 100);
    }

    for (let g = 0; g < goalsFor; g++) {
      const scorer = pickGoalScorer(participants);
      if (scorer) {
        const assister = Math.random() < 0.7 ? pickAssister(participants, scorer.id) : null;
        events.push({
          minute: randInt(4, 89),
          type: 'goal',
          playerName: scorer.name,
          clubId: club.id,
          assistPlayerName: assister?.name,
        });
      }
    }

    // Match practice boosts form without polluting official league/cup stats
    const won = goalsFor > goalsAgainst;
    for (const p of participants) {
      p.form = clamp(p.form + (won ? randInt(2, 4) : randInt(1, 3)), 30, 99);
    }

    const prevMood = club.teamMood;
    const moodGain = won ? 1 : 0;
    club.teamMood = clamp(club.teamMood + moodGain, 15, 98);
    return club.teamMood - prevMood;
  };

  const homeMoodDelta = applyFriendlyPractice(home, homeSquad, homeGoals, awayGoals);
  const awayMoodDelta = applyFriendlyPractice(away, awaySquad, awayGoals, homeGoals);
  events.sort((a, b) => a.minute - b.minute);

  const isHome = home.id === userClub.id;
  const opp = isHome ? away : home;

  // Small gate income for home friendlies
  const grossRevenue = isHome
    ? Math.round(attendance * (userLeague.isAmateur ? 3.0 : 8.0))
    : 0;
  const matchCosts = isHome ? Math.round(grossRevenue * 0.25 + 35) : 25;
  const netIncome = grossRevenue - matchCosts;
  userClub.cash += netIncome;
  state.seasonNetIncome += netIncome;

  const report: UserMatchReport = {
    fixtureId: friendly.id,
    matchday: friendly.week,
    competitionName: 'Testspiel',
    isCup: false,
    isFriendly: true,
    homeClubId: home.id,
    awayClubId: away.id,
    homeGoals,
    awayGoals,
    attendance,
    grossRevenue,
    matchCosts,
    netIncome,
    moodDelta: isHome ? homeMoodDelta : awayMoodDelta,
    events,
  };

  addNews(
    state,
    `Testspiel: ${home.shortName} ${homeGoals}:${awayGoals} ${away.shortName}`,
    `Vor ${attendance.toLocaleString('de-DE')} Zuschauern sammelt ${userClub.name} gegen ${opp.name} wertvolle Spielpraxis.`,
    'match',
  );

  return report;
}

export function setTrainingFocus(state: GameState, focus: TrainingFocus): GameState {
  const next = cloneState(state);
  next.trainingFocus = focus;
  return next;
}

export function getAvailableFriendlyOpponents(state: GameState): Club[] {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return [];
  const userTier = state.leagues[userClub.leagueId]?.tier ?? 8;

  const candidates = Object.values(state.clubs).filter((c) => {
    if (c.id === userClub.id) return false;
    const t = state.leagues[c.leagueId]?.tier ?? 8;
    return Math.abs(t - userTier) <= 2;
  });

  return candidates.sort((a, b) => {
    const aDiffLeague = a.leagueId !== userClub.leagueId ? 0 : 1;
    const bDiffLeague = b.leagueId !== userClub.leagueId ? 0 : 1;
    if (aDiffLeague !== bDiffLeague) return aDiffLeague - bDiffLeague;
    return a.name.localeCompare(b.name, 'de');
  });
}

export function scheduleFriendly(
  state: GameState,
  week: number,
  opponentClubId?: string,
): { state: GameState; error?: string; message?: string } {
  if (state.phase === 'season_end') {
    return { state, error: 'Die Saison ist bereits beendet.' };
  }
  const targetWeek = Math.floor(week);
  if (targetWeek < state.currentWeek || targetWeek > 51) {
    return {
      state,
      error: `Testspiele können nur zwischen Woche ${state.currentWeek} und Woche 51 angesetzt werden.`,
    };
  }

  const hasLeagueMd = Object.values(state.matchdayWeeks ?? {}).includes(targetWeek);
  const hasCupRound = Object.values(state.cupRoundWeeks ?? {}).includes(targetWeek);
  const hasFriendly = (state.scheduledFriendlies ?? []).some(
    (f) => f.week === targetWeek && !f.played,
  );

  if (hasLeagueMd || hasCupRound || hasFriendly) {
    return {
      state,
      error: 'In dieser Woche ist bereits ein Spiel angesetzt.',
    };
  }

  const opponents = getAvailableFriendlyOpponents(state);
  const opponent = opponentClubId
    ? state.clubs[opponentClubId]
    : opponents[Math.floor(Math.random() * Math.min(12, opponents.length))];

  if (!opponent || opponent.id === state.userClubId) {
    return { state, error: 'Kein passender Testspielgegner gefunden.' };
  }

  const next = cloneState(state);
  const weekInfo = getWeekInfo(next.season, targetWeek);
  const friendly: FriendlyFixture = {
    id: `fr_s${next.season}_w${targetWeek}_${opponent.id}`,
    week: targetWeek,
    homeClubId: next.userClubId,
    awayClubId: opponent.id,
    homeGoals: null,
    awayGoals: null,
    played: false,
  };

  next.scheduledFriendlies = [...(next.scheduledFriendlies ?? []), friendly].sort(
    (a, b) => a.week - b.week,
  );

  addNews(
    next,
    `Testspiel vereinbart: vs. ${opponent.name}`,
    `Für ${weekInfo.weekLabel} wurde ein Heim-Testspiel gegen ${opponent.name} angesetzt.`,
    'club',
  );

  return {
    state: next,
    message: `Testspiel gegen ${opponent.name} für ${weekInfo.weekLabel} angesetzt.`,
  };
}

export function getUpcomingWeekEvents(
  state: GameState,
  weeksCount: number,
): UpcomingWeekEvent[] {
  const count = Math.max(1, Math.min(TOTAL_SEASON_WEEKS, Math.floor(weeksCount)));
  const startWeek = Math.max(1, state.currentWeek ?? 1);
  const endWeek = Math.min(TOTAL_SEASON_WEEKS, startWeek + count - 1);

  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;

  const weekToMd = new Map<number, number>();
  for (const [mdStr, w] of Object.entries(state.matchdayWeeks ?? {})) {
    weekToMd.set(w, Number(mdStr));
  }
  const weekToCup = new Map<number, number>();
  for (const [rStr, w] of Object.entries(state.cupRoundWeeks ?? {})) {
    weekToCup.set(w, Number(rStr));
  }

  const events: UpcomingWeekEvent[] = [];

  for (let w = startWeek; w <= endWeek; w++) {
    const info = getWeekInfo(state.season, w);
    let addedForWeek = false;

    const md = weekToMd.get(w);
    if (md !== undefined && userLeague && userClub) {
      const fx = userLeague.fixtures.find(
        (f) =>
          f.matchday === md &&
          (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
      );
      if (fx) {
        const isHome = fx.homeClubId === userClub.id;
        const oppId = isHome ? fx.awayClubId : fx.homeClubId;
        const opp = state.clubs[oppId];
        events.push({
          week: w,
          weekLabel: info.weekLabel,
          phaseLabel: info.phaseLabel,
          type: 'league',
          title: `${md}. Spieltag · ${userLeague.shortName}`,
          detail: `${isHome ? 'Heim' : 'Auswärts'} vs. ${opp?.name ?? oppId}`,
          opponentClubId: oppId,
          opponentName: opp?.name ?? oppId,
          isHome,
          matchday: md,
        });
        addedForWeek = true;
      }
    }

    const cupRound = weekToCup.get(w);
    if (cupRound !== undefined && state.cup.winnerClubId === null && userClub) {
      const roundName = CUP_ROUND_NAMES[cupRound] ?? `Runde ${cupRound}`;
      const userCupFx = state.cup.fixtures.find(
        (f) =>
          !f.played &&
          f.cupRoundName === roundName &&
          (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
      );
      if (userCupFx) {
        const isHome = userCupFx.homeClubId === userClub.id;
        const oppId = isHome ? userCupFx.awayClubId : userCupFx.homeClubId;
        const opp = state.clubs[oppId];
        events.push({
          week: w,
          weekLabel: info.weekLabel,
          phaseLabel: info.phaseLabel,
          type: 'cup',
          title: `${state.cup.name} · ${roundName}`,
          detail: `${isHome ? 'Heim' : 'Auswärts'} vs. ${opp?.name ?? oppId}`,
          opponentClubId: oppId,
          opponentName: opp?.name ?? oppId,
          isHome,
          cupRound,
        });
        addedForWeek = true;
      } else if (cupRound > state.cup.currentRound) {
        const userStillInCup = state.cup.fixtures.some(
          (f) =>
            !f.played &&
            (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
        );
        if (userStillInCup) {
          events.push({
            week: w,
            weekLabel: info.weekLabel,
            phaseLabel: info.phaseLabel,
            type: 'cup',
            title: `${state.cup.name} · ${roundName}`,
            detail: 'Möglicher Pokaltermin bei Weiterkommen',
            cupRound,
          });
          addedForWeek = true;
        }
      }
    }

    const friendlies = (state.scheduledFriendlies ?? []).filter(
      (f) => !f.played && f.week === w,
    );
    for (const fr of friendlies) {
      const isHome = fr.homeClubId === userClub?.id;
      const oppId = isHome ? fr.awayClubId : fr.homeClubId;
      const opp = state.clubs[oppId];
      events.push({
        week: w,
        weekLabel: info.weekLabel,
        phaseLabel: info.phaseLabel,
        type: 'friendly',
        title: 'Testspiel',
        detail: `${isHome ? 'Heim' : 'Auswärts'} vs. ${opp?.name ?? oppId}`,
        opponentClubId: oppId,
        opponentName: opp?.name ?? oppId,
        isHome,
      });
      addedForWeek = true;
    }

    if (w === SUMMER_WINDOW_START_WEEK) {
      events.push({
        week: w,
        weekLabel: info.weekLabel,
        phaseLabel: info.phaseLabel,
        type: 'transfer_open',
        title: 'Wechselperiode I öffnet',
        detail: 'Sommer-Transferfenster (01. Jul – 31. Aug)',
      });
      addedForWeek = true;
    } else if (w === SUMMER_WINDOW_END_WEEK) {
      events.push({
        week: w,
        weekLabel: info.weekLabel,
        phaseLabel: info.phaseLabel,
        type: 'transfer_close',
        title: 'Wechselperiode I schließt',
        detail: 'Letzte Woche für sofortige Sommer-Transfers',
      });
      addedForWeek = true;
    } else if (w === WINTER_WINDOW_START_WEEK) {
      events.push({
        week: w,
        weekLabel: info.weekLabel,
        phaseLabel: info.phaseLabel,
        type: 'transfer_open',
        title: 'Wechselperiode II öffnet',
        detail: 'Winter-Transferfenster (01. Jan – 31. Jan)',
      });
      addedForWeek = true;
    } else if (w === WINTER_WINDOW_END_WEEK) {
      events.push({
        week: w,
        weekLabel: info.weekLabel,
        phaseLabel: info.phaseLabel,
        type: 'transfer_close',
        title: 'Wechselperiode II schließt',
        detail: 'Letzte Woche für sofortige Winter-Transfers',
      });
      addedForWeek = true;
    }

    if (!addedForWeek) {
      events.push({
        week: w,
        weekLabel: info.weekLabel,
        phaseLabel: info.phaseLabel,
        type: 'break',
        title: 'Trainingswoche',
        detail: info.phaseLabel,
      });
    }
  }

  return events;
}

export function advanceWeek(state: GameState): GameState {
  if (state.phase === 'season_end') {
    return state;
  }

  const next = cloneState(state);
  const currentWeek = next.currentWeek ?? 1;
  const weekInfo = getWeekInfo(next.season, currentWeek);
  const userClub = next.clubs[next.userClubId];
  const userLeague = next.leagues[userClub.leagueId];
  const prevCash = userClub.cash;
  const moodBeforeWeek = userClub.teamMood;

  // Clear single-week mood event holders
  next.lastMoodEvent = null;
  next.recentMoodEvents = [];

  const matchReports: UserMatchReport[] = [];
  const moodEvents: MoodEvent[] = [];
  const transferArrivals: string[] = [];
  const newTrialists: string[] = [];
  const notes: string[] = [];

  // a) Execute pending transfers when a transfer window opens
  if (currentWeek === SUMMER_WINDOW_START_WEEK) {
    const arrived = processPendingTransfersForWindow(next, 'summer');
    transferArrivals.push(...arrived);
  } else if (currentWeek === WINTER_WINDOW_START_WEEK) {
    notes.push('Wechselperiode II (Winter) ist jetzt geöffnet!');
    const arrived = processPendingTransfersForWindow(next, 'winter');
    transferArrivals.push(...arrived);
  } else if (currentWeek === SUMMER_WINDOW_END_WEEK) {
    notes.push('Letzte Woche der Wechselperiode I (Sommer).');
  } else if (currentWeek === WINTER_WINDOW_END_WEEK) {
    notes.push('Letzte Woche der Wechselperiode II (Winter).');
  }

  // b) Run weekly training, injury healing & training injury roll
  const trainingReport = runWeeklyTraining(next, currentWeek);
  for (const ev of trainingReport.evaluatedPlayers ?? []) {
    const diff = ev.finalRating - ev.estimatedRating;
    const sign = diff > 0 ? `+${diff}` : `${diff}`;
    notes.push(
      `Kennenlernphase beendet: ${ev.playerName} hat echte Stärke ${ev.finalRating} (Einschätzung: ${ev.estimatedRating}, ${sign}).`,
    );
  }

  // c & d) Simulate any scheduled league matchday for this week
  const scheduledMdEntry = Object.entries(next.matchdayWeeks ?? {}).find(
    ([, w]) => w === currentWeek,
  );
  if (scheduledMdEntry) {
    const md = Number(scheduledMdEntry[0]);
    for (const leagueId of next.leagueOrder) {
      const league = next.leagues[leagueId];
      const mdFixtures = league.fixtures.filter(
        (f) => !f.played && f.matchday === md,
      );

      for (const fx of mdFixtures) {
        const home = next.clubs[fx.homeClubId];
        const away = next.clubs[fx.awayClubId];
        if (!home || !away) continue;

        const involvesUser = home.id === userClub.id || away.id === userClub.id;
        const {
          homeGoals,
          awayGoals,
          attendance,
          homeMoodDelta,
          awayMoodDelta,
          events,
          homeSquad,
          awaySquad,
        } = simulateSingleMatch(fx, home, away, league.tier, false, league, involvesUser);
        updateLeagueStandings(league, next.clubs, home.id, away.id, homeGoals, awayGoals);

        if (involvesUser) {
          const isHome = home.id === userClub.id;
          const opp = isHome ? away : home;
          const userSquad = isHome ? homeSquad : awaySquad;

          recordOfficialUserMatch(next, {
            userGoals: isHome ? homeGoals : awayGoals,
            opponentGoals: isHome ? awayGoals : homeGoals,
            opponentName: opp.name,
            attendance,
            isHome,
            competitionName: league.name,
            matchday: md,
            starters: userSquad.starters,
            subs: userSquad.subs,
            events,
          });

          const finances = applyUserMatchdayFinances(userClub, league, isHome, attendance);
          const { grossRevenue, matchCosts, netIncome } = finances;

          if (isHome) {
            next.seasonAttendanceTotal += attendance;
            next.seasonHomeMatches += 1;
          }
          next.seasonNetIncome += netIncome;

          const report: UserMatchReport = {
            fixtureId: fx.id,
            matchday: md,
            competitionName: league.name,
            isCup: false,
            homeClubId: home.id,
            awayClubId: away.id,
            homeGoals,
            awayGoals,
            attendance,
            grossRevenue,
            matchCosts,
            netIncome,
            moodDelta: isHome ? homeMoodDelta : awayMoodDelta,
            events,
          };
          next.lastUserMatchReport = report;
          matchReports.push(report);

          const userGoals = isHome ? homeGoals : awayGoals;
          const oppGoals = isHome ? awayGoals : homeGoals;

          const outcomeLabel =
            userGoals > oppGoals
              ? 'Heimsieg'
              : userGoals < oppGoals
                ? 'Niederlage'
                : 'Remis';
          const prefix =
            userGoals > oppGoals && !isHome ? 'Auswärtssieg' : outcomeLabel;

          const cashNote =
            netIncome >= 0
              ? `+${netIncome.toLocaleString('de-DE')} € in der Vereinskasse`
              : `${netIncome.toLocaleString('de-DE')} € Saldo`;

          addNews(
            next,
            `${prefix}: ${home.shortName} ${homeGoals}:${awayGoals} ${away.shortName}`,
            `${md}. Spieltag der ${league.name} gegen ${opp.name} (${attendance.toLocaleString('de-DE')} Zuschauer, ${cashNote}).`,
            'match',
          );
        }
      }
    }

    // Advance matchday counter & youth academy on league matchdays
    next.matchday = Math.min(next.maxMatchdays + 1, md + 1);
    simulateYouthMatchday(next, md);
  }

  // Simulate scheduled Bavarian Cup round for this week
  const cupReport = simulateCupRoundIfScheduled(next, currentWeek);
  if (cupReport) {
    matchReports.push(cupReport);
  }

  // Simulate any scheduled friendlies for this week
  const weekFriendlies = (next.scheduledFriendlies ?? []).filter(
    (f) => !f.played && f.week === currentWeek,
  );
  for (const fr of weekFriendlies) {
    const frReport = simulateFriendlyMatch(next, fr);
    if (frReport) {
      matchReports.push(frReport);
      if (matchReports.length === 1) {
        next.lastUserMatchReport = frReport;
      }
    }
  }

  // e) Trigger personality-driven mood event
  const moodEv = maybeTriggerMoodEvent(next, next.matchday);
  if (moodEv) {
    moodEvents.push(moodEv);
  }

  // Process weekly senior scouting assignments (ab Landesliga)
  const completedScoutReports = processWeeklySeniorScouting(next, currentWeek);
  for (const rep of completedScoutReports) {
    notes.push(`Scout-Bericht von ${rep.scoutName} eingetroffen (${rep.entries.length} Spieler).`);
  }

  // Process weekly Team Council (Mannschaftsrat) wishes
  const councilRes = processWeeklyTeamCouncil(next, currentWeek);
  if (councilRes.expiredNote) {
    notes.push(councilRes.expiredNote);
  }

  // Evaluate senior morale/departures and impatient youth academy departures
  const transferWindowOpen = getTransferWindowStatus(currentWeek).isOpen;
  const seniorCheck = evaluateSeniorMoraleAndDepartures(next, transferWindowOpen);
  const youthCheck = evaluateYouthDepartures(next, transferWindowOpen);
  const departures: PlayerDeparture[] = [
    ...seniorCheck.departures,
    ...youthCheck.departures,
  ];

  // Monthly (every 4 weeks) recurring finance settlement (members, sponsors, wages, scouts, running costs)
  const monthlyFinance = runMonthlyFinanceSettlement(next, currentWeek) ?? undefined;

  // Build urgent pop-up alerts (council request, scout report, unhappy players, impatient youth, finances in the red)
  const alerts: ClubAlert[] = [];

  if (councilRes.newRequest) {
    alerts.push({
      id: makeId('alert_council'),
      type: 'council_request',
      severity: 'warning',
      title: `Mannschaftsrat: ${councilRes.newRequest.title}`,
      message: councilRes.newRequest.message,
      actionLabel: 'Wunsch beantworten',
      targetTab: 'club',
      targetClubSubTab: 'events',
    });
  }

  if (completedScoutReports.length > 0) {
    const rep = completedScoutReports[0];
    alerts.push({
      id: makeId('alert_scout'),
      type: 'scout_report',
      severity: 'warning',
      title: `Scout-Bericht: ${rep.entries.length} Spieler gefunden`,
      message: `${rep.scoutName} hat die Suche (${rep.focusLabel}) abgeschlossen und passende Kandidaten zusammengestellt.`,
      actionLabel: 'Zum Scouting',
      targetTab: 'recruiting',
    });
  }

  if (seniorCheck.newlyUnhappy.length > 0) {
    const names = seniorCheck.newlyUnhappy
      .map((u) => `${u.playerName} (${u.position}, St. ${u.rating}): ${u.reason}`)
      .join(' · ');
    alerts.push({
      id: makeId('alert_pl'),
      type: 'player_unhappy',
      severity: 'warning',
      title:
        seniorCheck.newlyUnhappy.length === 1
          ? `Wechselgefahr: ${seniorCheck.newlyUnhappy[0].playerName} ist unzufrieden!`
          : `Wechselgefahr bei ${seniorCheck.newlyUnhappy.length} Spielern!`,
      message: `${names}. Bleibt die Lage unverändert, könnte bald ein Abgang drohen.`,
      actionLabel: 'Zum Kader',
      targetTab: 'squad',
    });
  }

  if (youthCheck.newlyImpatient.length > 0) {
    const names = youthCheck.newlyImpatient
      .map((y) => `${y.playerName} (${y.ageGroup}, St. ${y.rating})`)
      .join(', ');
    alerts.push({
      id: makeId('alert_yp'),
      type: 'youth_impatient',
      severity: 'warning',
      title:
        youthCheck.newlyImpatient.length === 1
          ? `Jugendtalent ungeduldig: ${youthCheck.newlyImpatient[0].playerName}`
          : `${youthCheck.newlyImpatient.length} Jugendtalente werden ungeduldig!`,
      message: `${names} sieht sich bereit für die 1. Mannschaft und droht bald zur Konkurrenz zu wechseln, wenn keine Beförderung erfolgt.`,
      actionLabel: 'Zur Jugend',
      targetTab: 'youth',
    });
  }

  const overdraftLimit = getOverdraftLimit(userLeague.tier);
  const slippedIntoRed = prevCash >= 0 && userClub.cash < 0;
  const criticalOverdraft =
    monthlyFinance !== undefined &&
    userClub.cash < 0 &&
    userClub.cash <= overdraftLimit * 0.7;

  if (slippedIntoRed || criticalOverdraft) {
    alerts.push({
      id: makeId('alert_fin'),
      type: 'finance_negative',
      severity: 'danger',
      title: slippedIntoRed
        ? 'Finanz-Warnung: Vereinskasse im Minus!'
        : 'Kritischer Dispo: Vereinskasse stark im Minus!',
      message: `Die Vereinskasse steht bei ${userClub.cash.toLocaleString('de-DE')} € (Dispo-Rahmen bis ${overdraftLimit.toLocaleString('de-DE')} €). Ausbauten, Events und Kampagnen sind gesperrt, bis das Konto wieder ausgeglichen ist.`,
      actionLabel: 'Zu den Finanzen',
      targetTab: 'club',
      targetClubSubTab: 'finances',
    });
  }

  // Expire old trialists and spawn fresh ones every 4 weeks
  next.trialists = next.trialists.filter((t) => t.expiresMatchday >= currentWeek);

  if (currentWeek % 4 === 0) {
    const avgFac =
      userLeague.clubIds.reduce(
        (sum, cid) => sum + getFacilityScore(next.clubs[cid].facilities),
        0,
      ) / Math.max(1, userLeague.clubIds.length);

    const myFac = getFacilityScore(userClub.facilities);
    const count = userClub.teamMood >= 70 || myFac >= avgFac + 0.3 ? 2 : 1;

    for (let i = 0; i < count; i++) {
      if (next.trialists.length >= 4) break;
      const offer = generateTrialistOffer(
        userClub,
        userLeague,
        next.season,
        currentWeek,
        avgFac,
      );
      offer.expiresMatchday = currentWeek + 4;
      next.trialists.push(offer);
      newTrialists.push(`${offer.player.name} (${offer.player.position})`);
    }

    if (newTrialists.length > 0) {
      addNews(
        next,
        'Neue Gastspieler beim Probetraining',
        `${newTrialists.join(' und ')} möchten sich diese Woche am ${userClub.stadiumName} empfehlen.`,
        'recruiting',
      );
    }
  }

  // Evolve player loyalty smoothly over time at their club
  evolveClubPlayersLoyalty(next, currentWeek);

  // f) Build transparent mood breakdown & WeeklySummary
  const moodAfterWeek = userClub.teamMood;
  const totalMoodDelta = moodAfterWeek - moodBeforeWeek;
  const moodBreakdown: { label: string; delta: number }[] = [];
  if (trainingReport.moodDelta !== 0) {
    moodBreakdown.push({ label: 'Training & Alltag', delta: trainingReport.moodDelta });
  }
  for (const rep of matchReports) {
    if (rep.moodDelta !== 0) {
      const label = rep.isCup ? 'Pokalspiel' : rep.isFriendly ? 'Testspiel' : 'Ligaspiel';
      moodBreakdown.push({ label, delta: rep.moodDelta });
    }
  }
  for (const ev of moodEvents) {
    if (ev.moodDelta !== 0) {
      moodBreakdown.push({ label: 'Kabinen-Ereignis', delta: ev.moodDelta });
    }
  }
  if (councilRes.expiredMoodDelta !== 0) {
    moodBreakdown.push({ label: 'Mannschaftsrat', delta: councilRes.expiredMoodDelta });
  }

  const summary: WeeklySummary = {
    week: currentWeek,
    weekLabel: weekInfo.weekLabel,
    phaseLabel: weekInfo.phaseLabel,
    training: trainingReport,
    totalMoodDelta,
    moodBreakdown,
    matchReports,
    moodEvents,
    transferArrivals,
    departures,
    monthlyFinance,
    alerts,
    newTrialists,
    notes,
  };
  next.lastWeekSummaries = [summary];

  if (currentWeek >= TOTAL_SEASON_WEEKS) {
    next.currentWeek = TOTAL_SEASON_WEEKS;
    next.phase = 'season_end';
    const pos =
      userLeague.standings.findIndex((s) => s.clubId === userClub.id) + 1;
    const pts = userLeague.standings[pos - 1]?.points ?? 0;
    addNews(
      next,
      `Saisonende in der ${userLeague.name}!`,
      `${userClub.name} schließt Saison ${next.season} auf Platz ${pos} mit ${pts} Punkten ab. Zeit für den Saisonabschluss!`,
      'league',
    );
  } else {
    next.currentWeek = currentWeek + 1;
  }

  return next;
}

export function advanceMultipleWeeks(state: GameState, count: number): GameState {
  let current = state;
  const steps = Math.max(1, Math.floor(count));
  const collectedSummaries: WeeklySummary[] = [];
  const collectedMoodEvents: MoodEvent[] = [];

  for (let i = 0; i < steps; i++) {
    if (current.phase === 'season_end') break;
    current = advanceWeek(current);
    if (current.lastWeekSummaries.length > 0) {
      collectedSummaries.push(...current.lastWeekSummaries);
    }
    if (current.lastMoodEvent) {
      collectedMoodEvents.push(current.lastMoodEvent);
    }
  }

  const nextMoodEvents =
    collectedMoodEvents.length > 0
      ? [...collectedMoodEvents].reverse()
      : current.recentMoodEvents;

  return {
    ...current,
    lastWeekSummaries: collectedSummaries,
    recentMoodEvents: nextMoodEvents,
    lastMoodEvent: nextMoodEvents[0] ?? current.lastMoodEvent,
  };
}

/** @deprecated Use advanceWeek instead. */
export function advanceMatchday(state: GameState): GameState {
  return advanceWeek(state);
}

/** @deprecated Use advanceMultipleWeeks instead. */
export function advanceMultipleMatchdays(state: GameState, count: number): GameState {
  return advanceMultipleWeeks(state, count);
}

function finishRemainingFixturesAndCup(state: GameState): void {
  // Complete any unplayed league fixtures in longer leagues (e.g. 18/20-team leagues)
  for (const leagueId of state.leagueOrder) {
    const league = state.leagues[leagueId];
    for (const fx of league.fixtures) {
      if (fx.played) continue;
      const home = state.clubs[fx.homeClubId];
      const away = state.clubs[fx.awayClubId];
      if (!home || !away) continue;
      const { homeGoals, awayGoals } = simulateSingleMatch(
        fx,
        home,
        away,
        league.tier,
        false,
      );
      updateLeagueStandings(league, state.clubs, home.id, away.id, homeGoals, awayGoals);
    }
    sortStandings(league, state.clubs);
  }

  // Finish any remaining cup rounds if the cup hasn't ended yet
  let guard = 0;
  while (state.cup.winnerClubId === null && guard < 6) {
    const cupWeek =
      state.cupRoundWeeks?.[state.cup.currentRound] ??
      CUP_ROUND_DEFAULT_WEEKS[state.cup.currentRound] ??
      50;
    simulateCupRoundIfScheduled(state, cupWeek, true);
    guard += 1;
  }
}

function getUserCupResultLabel(state: GameState): string {
  const userId = state.userClubId;
  if (state.cup.winnerClubId === userId) {
    return 'Pokalsieger!';
  }
  const userCupFixtures = state.cup.fixtures.filter(
    (f) => f.homeClubId === userId || f.awayClubId === userId,
  );
  if (userCupFixtures.length === 0) {
    return 'Nicht qualifiziert';
  }
  const lastFx = userCupFixtures[userCupFixtures.length - 1];
  return lastFx.cupRoundName ?? '1. Hauptrunde';
}

function playSinglePlayoff(clubA: Club, clubB: Club): string {
  const ratingA = getClubAverageRating(clubA) + (clubA.teamMood - 60) * 0.05;
  const ratingB = getClubAverageRating(clubB) + (clubB.teamMood - 60) * 0.05;
  const probA = clamp(0.5 + (ratingA - ratingB) * 0.03, 0.2, 0.8);
  return Math.random() < probA ? clubA.id : clubB.id;
}

function swapClubBetweenLeagues(
  state: GameState,
  clubUpId: string,
  fromLeagueId: string,
  clubDownId: string,
  toLeagueId: string,
): void {
  const lower = state.leagues[fromLeagueId];
  const upper = state.leagues[toLeagueId];
  if (!lower || !upper) return;

  lower.clubIds = lower.clubIds.filter((id) => id !== clubUpId);
  upper.clubIds = upper.clubIds.filter((id) => id !== clubDownId);

  upper.clubIds.push(clubUpId);
  lower.clubIds.push(clubDownId);

  const clubUp = state.clubs[clubUpId];
  const clubDown = state.clubs[clubDownId];
  if (clubUp) {
    clubUp.leagueId = upper.id;
    clubUp.reputation = clamp(clubUp.reputation + 4, 1, 100);
    // Promotion bonus
    clubUp.cash += upper.isAmateur ? 3_500 : 120_000;
  }
  if (clubDown) {
    clubDown.leagueId = lower.id;
    clubDown.reputation = clamp(clubDown.reputation - 3, 1, 100);
  }
}

function resolveAllPromotionsAndRelegations(state: GameState): void {
  const topIds = (lid: string, count: number): string[] =>
    state.leagues[lid].standings.slice(0, count).map((s) => s.clubId);

  const bottomIds = (lid: string, count: number): string[] =>
    state.leagues[lid].standings.slice(-count).map((s) => s.clubId);

  // Pairwise exchanges from top down, snapshot standings first
  const pairs: {
    upperId: string;
    lowerId: string;
    directSwaps: number;
    hasPlayoff: boolean;
  }[] = [
    { upperId: 'ger_1', lowerId: 'ger_2', directSwaps: 2, hasPlayoff: true },
    { upperId: 'ger_2', lowerId: 'ger_3', directSwaps: 2, hasPlayoff: true },
    { upperId: 'ger_3', lowerId: 'bay_rl', directSwaps: 1, hasPlayoff: false },
    { upperId: 'bay_rl', lowerId: 'bay_bln', directSwaps: 1, hasPlayoff: true },
    { upperId: 'bay_bln', lowerId: 'bay_llnw', directSwaps: 1, hasPlayoff: true },
    { upperId: 'bay_llnw', lowerId: 'ufr_bzlw', directSwaps: 1, hasPlayoff: true },
  ];

  // Determine swaps based on finalized standings before mutating clubIds
  const plannedSwaps: {
    clubUpId: string;
    fromLeagueId: string;
    clubDownId: string;
    toLeagueId: string;
  }[] = [];

  for (const { upperId, lowerId, directSwaps, hasPlayoff } of pairs) {
    const upCandidates = topIds(lowerId, directSwaps + (hasPlayoff ? 1 : 0));
    const downCandidates = bottomIds(upperId, directSwaps + (hasPlayoff ? 1 : 0));

    // Direct swaps
    for (let i = 0; i < directSwaps; i++) {
      const clubUp = upCandidates[i];
      const clubDown = downCandidates[downCandidates.length - 1 - i];
      if (clubUp && clubDown) {
        plannedSwaps.push({
          clubUpId: clubUp,
          fromLeagueId: lowerId,
          clubDownId: clubDown,
          toLeagueId: upperId,
        });
      }
    }

    // Playoff swap
    if (hasPlayoff && upCandidates[directSwaps] && downCandidates[0]) {
      const challenger = state.clubs[upCandidates[directSwaps]];
      const defender = state.clubs[downCandidates[0]];
      if (challenger && defender) {
        const winnerId = playSinglePlayoff(challenger, defender);
        if (winnerId === challenger.id) {
          plannedSwaps.push({
            clubUpId: challenger.id,
            fromLeagueId: lowerId,
            clubDownId: defender.id,
            toLeagueId: upperId,
          });
        }
      }
    }
  }

  // Tier 7 (ufr_bzlw) <-> Tier 8 (6 Kreisligen): 3 relegated from ufr_bzlw swap with 3 promoted Kreisliga clubs
  const bzlRelegated = bottomIds('ufr_bzlw', 3);

  interface KlPromoCandidate {
    leagueId: string;
    clubId: string;
    points: number;
    gd: number;
    isUser: boolean;
  }

  const klChampions: KlPromoCandidate[] = [];
  for (const klId of KREISLIGA_IDS) {
    const kl = state.leagues[klId];
    if (!kl || kl.standings.length < 2) continue;
    const first = kl.standings[0];
    const second = kl.standings[1];

    // If user finished 1st, champion is user; if user finished 2nd, give them a Relegation playoff chance!
    if (second.clubId === state.userClubId) {
      const bzl14 = state.clubs[bzlRelegated[0]];
      const userC = state.clubs[second.clubId];
      if (bzl14 && userC && playSinglePlayoff(userC, bzl14) === userC.id) {
        klChampions.push({
          leagueId: klId,
          clubId: second.clubId,
          points: second.points,
          gd: second.goalsFor - second.goalsAgainst,
          isUser: true,
        });
        continue;
      }
    }

    klChampions.push({
      leagueId: klId,
      clubId: first.clubId,
      points: first.points,
      gd: first.goalsFor - first.goalsAgainst,
      isUser: first.clubId === state.userClubId,
    });
  }

  // Prioritize user club if it earned promotion, then highest points/GD among the 6 Kreisligen
  klChampions.sort((a, b) => {
    if (a.isUser !== b.isUser) return a.isUser ? -1 : 1;
    if (b.points !== a.points) return b.points - a.points;
    return b.gd - a.gd;
  });

  const promotedFromKl = klChampions.slice(0, bzlRelegated.length);
  for (let i = 0; i < promotedFromKl.length; i++) {
    const promo = promotedFromKl[i];
    const relegClubId = bzlRelegated[i];
    if (promo && relegClubId) {
      plannedSwaps.push({
        clubUpId: promo.clubId,
        fromLeagueId: promo.leagueId,
        clubDownId: relegClubId,
        toLeagueId: 'ufr_bzlw',
      });
    }
  }

  // Execute all planned swaps cleanly
  for (const swap of plannedSwaps) {
    swapClubBetweenLeagues(
      state,
      swap.clubUpId,
      swap.fromLeagueId,
      swap.clubDownId,
      swap.toLeagueId,
    );
  }
}

function updateClubBudgetsForTier(club: Club, newTier: number): void {
  if (newTier >= 5) {
    club.wageBudget = 0;
    club.transferBudget = 0;
  } else {
    const budgets = getTierBudgets(newTier);
    if (club.wageBudget === 0) {
      club.wageBudget = budgets.wageBudget;
      club.transferBudget = budgets.transferBudget;
    } else {
      club.wageBudget = Math.round((club.wageBudget + budgets.wageBudget) / 2);
      club.transferBudget = Math.round((club.transferBudget + budgets.transferBudget) / 2);
    }
  }
}

function progressSquadsForNewSeason(state: GameState, newSeason: number): void {
  for (const club of Object.values(state.clubs)) {
    const tier = state.leagues[club.leagueId]?.tier ?? 8;
    const trainingBonus =
      (club.facilities.trainingGear + club.facilities.youthPitch) / 20; // 0.1 .. 1.0
    const clubMatchesPlayed = getClubMatchesPlayed(state, club);

    const nextPlayers: Player[] = [];

    for (const p of club.players) {
      p.age += 1;

      // Retire players older than 37
      if (p.age > 37) {
        const regen = generateSinglePlayer(tier, newSeason, p.position, false);
        regen.age = randInt(17, 20);
        regen.truePotential = clamp(regen.rating + randInt(8, 18), regen.rating, 97);
        regen.potentialMin = clamp(regen.truePotential - randInt(2, 4), regen.rating, regen.truePotential);
        regen.potentialMax = clamp(regen.truePotential + randInt(2, 4), regen.truePotential, 99);
        nextPlayers.push(regen);
        continue;
      }

      // Develop young players toward truePotential scaled by actual playing time
      if (p.age <= 25 && p.rating < p.truePotential) {
        const playedFactor = getPlayingTimeDevelopmentFactor(p, clubMatchesPlayed);
        const maxGain = p.age <= 21 ? 4 : 2;
        const rawGain = Math.round((Math.random() * maxGain + trainingBonus * 1.6) * playedFactor);
        p.rating = clamp(p.rating + Math.max(0, rawGain), 10, p.truePotential);
        p.potentialMin = Math.max(p.potentialMin, p.rating);
      } else if (p.age >= 33) {
        // Gentle veteran decline
        const drop = Math.random() < 0.65 ? randInt(1, 2) : 0;
        p.rating = clamp(p.rating - drop, 10, 99);
      }

      // Reset season stats & heal injuries over the summer break
      p.appearances = 0;
      p.starts = 0;
      p.minutesPlayed = 0;
      p.goals = 0;
      p.assists = 0;
      p.yellowCards = 0;
      p.redCards = 0;
      p.form = randInt(58, 78);
      p.stamina = randInt(86, 96);
      p.morale = clamp(Math.round((getPlayerMorale(p) + 72) / 2), 55, 85);
      p.unhappyWeeks = 0;
      p.wantsToLeave = false;
      p.leaveReason = undefined;
      p.isTrialist = undefined;
      p.injuredWeeks = 0;
      p.injuryName = undefined;
      if (typeof p.contractSeasonsLeft === 'number' && p.contractSeasonsLeft > 0) {
        p.contractSeasonsLeft = Math.max(0, p.contractSeasonsLeft - 1);
      }

      nextPlayers.push(p);
    }

    club.players = nextPlayers;
    recalculatePlayingTimeRoles(club);
  }
}

export function startNextSeason(state: GameState): GameState {
  const next = cloneState(state);

  // Ensure every league and the cup are completely finished before transitioning
  finishRemainingFixturesAndCup(next);

  const userClub = next.clubs[next.userClubId];
  const oldLeague = next.leagues[userClub.leagueId];
  const oldTier = oldLeague.tier;
  const finalPosition =
    oldLeague.standings.findIndex((s) => s.clubId === userClub.id) + 1;
  const finalPoints = oldLeague.standings[finalPosition - 1]?.points ?? 0;
  const cupResult = getUserCupResultLabel(next);
  const cupWinner = next.cup.winnerClubId === userClub.id;

  // Resolve promotion and relegation between all tiers
  resolveAllPromotionsAndRelegations(next);

  const newLeague = next.leagues[userClub.leagueId];
  const newTier = newLeague.tier;
  const promoted = newTier < oldTier;
  const relegated = newTier > oldTier;

  // Record season-end milestones & single-season player records before stats reset
  recordSeasonEndMilestones(next, {
    oldLeague,
    newLeague,
    finalPosition,
    promoted,
    relegated,
    cupWinner,
  });

  const summary: SeasonSummary = {
    season: next.season,
    leagueName: oldLeague.name,
    tier: oldTier,
    finalPosition,
    points: finalPoints,
    promoted,
    relegated,
    cupResult,
  };
  next.history.push(summary);

  const newSeason = next.season + 1;
  next.season = newSeason;

  // Update budgets for any club that switched tier (especially Amateur <-> Pro)
  for (const club of Object.values(next.clubs)) {
    const tier = next.leagues[club.leagueId]?.tier ?? 8;
    updateClubBudgetsForTier(club, tier);
  }

  // Age, retire, develop players and reset stats
  progressSquadsForNewSeason(next, newSeason);

  // Advance youth academy teams (U15->U16->U17->U18->U19, fresh U15 intake, new youth leagues)
  advanceYouthAcademyForNewSeason(next);

  // Settle season sponsor bonuses, auto-renew baseline deals, and refresh sponsor offers
  advanceFinancesForNewSeason(next, finalPosition, newTier);

  // Refresh senior scouting candidate pool for the new tier
  if (next.scouting) {
    next.scouting.availableCandidates = generateScoutCandidates(newTier);
    for (const s of next.scouting.hiredScouts) {
      s.activeAssignment = null;
    }
  }
  next.activeCouncilRequest = null;
  next.lastCouncilRequestWeek = undefined;
  next.councilMajorCountThisSeason = 0;
  next.councilMinorCountThisSeason = 0;

  // Generate fresh round-robin fixtures and initial standings for all leagues
  for (const lid of next.leagueOrder) {
    const lg = next.leagues[lid];
    lg.fixtures = generateRoundRobinFixtures(lid, lg.clubIds, newSeason);
    lg.standings = createInitialStandings(lg.clubIds);
  }

  next.currentWeek = 1;
  next.matchday = 1;
  next.maxMatchdays = (newLeague.clubIds.length - 1) * 2;
  const schedule = getSeasonScheduleMap(next.maxMatchdays);
  next.matchdayWeeks = schedule.matchdayWeeks;
  next.cupRoundWeeks = schedule.cupRoundWeeks;
  next.scheduledFriendlies = generateSeasonalFriendlies(
    next.clubs,
    next.leagues,
    next.userClubId,
    newSeason,
  );
  next.lastWeekSummaries = [];
  next.phase = 'in_season';
  next.talkedPlayerIds = {};
  next.lastTeamEventMatchday = undefined;
  next.lastUserMatchReport = null;
  next.lastMoodEvent = null;
  next.recentMoodEvents = [];
  next.moodEventDryStreak = 0;
  next.seasonAttendanceTotal = 0;
  next.seasonHomeMatches = 0;
  next.seasonNetIncome = 0;

  // Process any pending summer transfers right as Wechselperiode I opens on July 1
  processPendingTransfersForWindow(next, 'summer');

  // Fresh Bavarian Cup
  next.cup = createCupCompetition(next.clubs, next.leagues, next.userClubId, newSeason);

  // Fresh trialists for the new season
  const avgFac =
    newLeague.clubIds.reduce(
      (sum, cid) => sum + getFacilityScore(next.clubs[cid].facilities),
      0,
    ) / Math.max(1, newLeague.clubIds.length);

  next.trialists = [
    generateTrialistOffer(userClub, newLeague, newSeason, 1, avgFac),
    generateTrialistOffer(userClub, newLeague, newSeason, 1, avgFac),
  ];
  for (const t of next.trialists) {
    t.expiresMatchday = 5;
  }

  if (promoted) {
    const unlockNote =
      oldTier >= 7 && newTier <= 6
        ? ' Neu freigeschaltet: Verträge mit Aufwandsentschädigung & eigene Scouts!'
        : '';
    addNews(
      next,
      `AUFSTIEG! ${userClub.name} spielt jetzt in der ${newLeague.name}!`,
      `Nach einer starken Saison (Platz ${finalPosition}) steigt dein Verein in Tier ${newTier} auf.${unlockNote} Viel Erfolg in Saison ${newSeason}!`,
      'league',
    );
  } else if (relegated) {
    addNews(
      next,
      `Neuanfang in der ${newLeague.name}`,
      `Nach dem Abstieg gilt es in Saison ${newSeason} wieder anzugreifen und die Fans am ${userClub.stadiumName} zu begeistern.`,
      'league',
    );
  } else {
    addNews(
      next,
      `Start in Saison ${newSeason} (${newLeague.name})`,
      `Die neue Spielzeit beginnt! Alle Kader wurden verjüngt und der neue Spielplan der ${newLeague.name} steht.`,
      'league',
    );
  }

  return next;
}
