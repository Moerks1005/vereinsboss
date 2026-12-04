import type {
  Club,
  GameState,
  League,
  MatchEventNote,
  MatchFixture,
  MoodEvent,
  NewsItem,
  Player,
  Position,
  SeasonSummary,
  StandingRow,
  UserMatchReport,
} from './types.ts';
import {
  CUP_ROUND_NAMES,
  clamp,
  createCupCompetition,
  createInitialStandings,
  generateRoundRobinFixtures,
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
  advanceYouthAcademyForNewSeason,
  simulateYouthMatchday,
} from './youthAcademy.ts';

const CUP_ROUND_MATCHDAYS: Record<number, number> = {
  1: 4,
  2: 9,
  3: 14,
  4: 19,
  5: 24,
};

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

function selectMatchSquad(club: Club): { starters: Player[]; subs: Player[] } {
  const byPos = (pos: Position) =>
    club.players
      .filter((p) => p.position === pos)
      .sort((a, b) => b.rating + b.form * 0.08 - (a.rating + a.form * 0.08));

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

  // Fill any remaining starter spots with best available players
  if (starters.length < 11) {
    const rest = club.players
      .filter((p) => !picked.has(p.id))
      .sort((a, b) => b.rating - a.rating);
    take(rest, 11 - starters.length);
  }

  const remaining = club.players
    .filter((p) => !picked.has(p.id))
    .sort((a, b) => b.rating - a.rating);
  const subs = remaining.slice(0, Math.min(3, remaining.length));

  return { starters, subs };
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
  const homeAvg = getClubAverageRating(homeClub);
  const awayAvg = getClubAverageRating(awayClub);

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

  // Update squad appearances, starts, minutes, goals, assists, cards, form, mood, and playingTimeRoles
  const applyClubStats = (
    club: Club,
    goalsFor: number,
    goalsAgainst: number,
    isHome: boolean,
    hasExtraTimeGoal: boolean,
  ): number => {
    const { starters, subs } = selectMatchSquad(club);
    const participants = [...starters, ...subs];

    for (const p of starters) {
      p.appearances += 1;
      p.starts += 1;
      p.minutesPlayed += 90;
    }
    for (const p of subs) {
      p.appearances += 1;
      p.minutesPlayed += randInt(18, 32);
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
      const delta = won ? randInt(1, 4) : drawn ? randInt(-1, 2) : randInt(-4, -1);
      p.form = clamp(p.form + delta, 30, 99);
    }

    // Harder Teamstimmung + passive personality effects
    let rawMoodDelta = won ? (isHome ? 2 : 3) : drawn ? 0 : -3;

    // Anführer dampens loss drops
    if (!won && !drawn && club.players.some((p) => p.personality === 'Anführer')) {
      rawMoodDelta += 1;
    }

    // Subtle natural pressure drift when mood is very high
    if (club.teamMood > 78) {
      rawMoodDelta -= 1;
    }

    // Passive drag from Egoist / Systemsprenger in squad
    for (const p of club.players) {
      if (p.personality === 'Egoist' && Math.random() < 0.14) {
        rawMoodDelta -= 1;
      } else if (p.personality === 'Systemsprenger' && Math.random() < 0.24) {
        rawMoodDelta -= 1;
      }
    }

    const prevMood = club.teamMood;
    club.teamMood = clamp(club.teamMood + rawMoodDelta, 15, 98);
    const actualMoodDelta = club.teamMood - prevMood;

    recalculatePlayingTimeRoles(club);
    return actualMoodDelta;
  };

  const homeMoodDelta = applyClubStats(
    homeClub,
    homeGoals,
    awayGoals,
    true,
    extraTimeGoalTeam === 'home',
  );
  const awayMoodDelta = applyClubStats(
    awayClub,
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
      userClub.cash = Math.max(0, userClub.cash + netIncome);
      return { grossRevenue, matchCosts, netIncome };
    } else {
      const grossRevenue = 0;
      const matchCosts = 30;
      const netIncome = -30;
      userClub.cash = Math.max(0, userClub.cash + netIncome);
      return { grossRevenue, matchCosts, netIncome };
    }
  } else {
    // Semi-pro / Pro leagues (Tier 1-4)
    const sponsorMap: Record<number, number> = {
      1: 900_000,
      2: 260_000,
      3: 65_000,
      4: 14_000,
    };
    const ticketPriceMap: Record<number, number> = {
      1: 32,
      2: 22,
      3: 15,
      4: 9,
    };
    const sponsorShare = sponsorMap[tier] ?? 14_000;
    const matchdayWages = Math.round(userClub.wageBudget / 38);
    const gateIncome = isHome
      ? Math.round(attendance * (ticketPriceMap[tier] ?? 10) * (1 + userClub.facilities.clubhouse * 0.03))
      : 0;
    const grossRevenue = gateIncome + sponsorShare;
    const matchCosts = matchdayWages;
    const netIncome = grossRevenue - matchCosts;
    userClub.cash = Math.max(0, userClub.cash + netIncome);
    return { grossRevenue, matchCosts, netIncome };
  }
}

function simulateCupRoundIfScheduled(state: GameState, matchday: number): void {
  const cup = state.cup;
  if (cup.winnerClubId !== null) return;

  const scheduledMd = CUP_ROUND_MATCHDAYS[cup.currentRound];
  if (scheduledMd !== matchday) return;

  const roundFixtures = cup.fixtures.filter(
    (f) => !f.played && f.matchday === matchday,
  );
  if (roundFixtures.length === 0) return;

  const winners: string[] = [];
  const prize = CUP_ROUND_PRIZE_MONEY[cup.currentRound] ?? 1_500;
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];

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
    const { homeGoals, awayGoals, attendance, homeMoodDelta, awayMoodDelta, events } = result;

    const winnerId = homeGoals > awayGoals ? home.id : away.id;
    const winner = state.clubs[winnerId];
    winners.push(winnerId);

    // Award prize money to winner
    winner.cash += prize;

    if (involvesUser) {
      const isHome = home.id === userClub.id;
      const userWon = winnerId === userClub.id;
      const opponent = isHome ? away : home;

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
        matchday,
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
    return;
  }

  // Pair winners for next cup round
  const nextRound = cup.currentRound + 1;
  const nextRoundName = CUP_ROUND_NAMES[nextRound] ?? `Runde ${nextRound}`;
  const nextMd = CUP_ROUND_MATCHDAYS[nextRound] ?? matchday + 5;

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
      matchday: nextMd,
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

export function advanceMatchday(state: GameState): GameState {
  if (state.phase === 'season_end') {
    return state;
  }

  const next = cloneState(state);
  const currentMd = next.matchday;
  const userClub = next.clubs[next.userClubId];
  const userLeague = next.leagues[userClub.leagueId];

  // Clear previous matchday's mood event
  next.lastMoodEvent = null;
  next.recentMoodEvents = [];

  // Simulate all unplayed league fixtures for current matchday
  for (const leagueId of next.leagueOrder) {
    const league = next.leagues[leagueId];
    const mdFixtures = league.fixtures.filter(
      (f) => !f.played && f.matchday === currentMd,
    );

    for (const fx of mdFixtures) {
      const home = next.clubs[fx.homeClubId];
      const away = next.clubs[fx.awayClubId];
      if (!home || !away) continue;

      const involvesUser = home.id === userClub.id || away.id === userClub.id;
      const { homeGoals, awayGoals, attendance, homeMoodDelta, awayMoodDelta, events } =
        simulateSingleMatch(fx, home, away, league.tier, false, league, involvesUser);
      updateLeagueStandings(league, next.clubs, home.id, away.id, homeGoals, awayGoals);

      if (involvesUser) {
        const isHome = home.id === userClub.id;
        const finances = applyUserMatchdayFinances(userClub, league, isHome, attendance);
        const { grossRevenue, matchCosts, netIncome } = finances;

        if (isHome) {
          next.seasonAttendanceTotal += attendance;
          next.seasonHomeMatches += 1;
        }
        next.seasonNetIncome += netIncome;

        next.lastUserMatchReport = {
          fixtureId: fx.id,
          matchday: currentMd,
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

        const userGoals = isHome ? homeGoals : awayGoals;
        const oppGoals = isHome ? awayGoals : homeGoals;
        const opp = isHome ? away : home;

        const outcomeLabel =
          userGoals > oppGoals
            ? 'Heimsieg'
            : userGoals < oppGoals
              ? 'Niederlage'
              : 'Remis';
        const prefix =
          userGoals > oppGoals && !isHome
            ? 'Auswärtssieg'
            : outcomeLabel;

        const cashNote =
          netIncome >= 0
            ? `+${netIncome.toLocaleString('de-DE')} € in der Vereinskasse`
            : `${netIncome.toLocaleString('de-DE')} € Saldo`;

        addNews(
          next,
          `${prefix}: ${home.shortName} ${homeGoals}:${awayGoals} ${away.shortName}`,
          `${currentMd}. Spieltag der ${league.name} gegen ${opp.name} (${attendance.toLocaleString('de-DE')} Zuschauer, ${cashNote}).`,
          'match',
        );
      }
    }
  }

  // Simulate scheduled Bavarian Cup round
  simulateCupRoundIfScheduled(next, currentMd);

  // Simulate youth academy leagues (U15–U19) and resolve scouting
  simulateYouthMatchday(next, currentMd);

  // Trigger personality-driven mood event (~45% chance, guaranteed after 2 dry matchdays)
  maybeTriggerMoodEvent(next, currentMd);

  // Expire old trialists and generate fresh ones every 3 matchdays
  next.trialists = next.trialists.filter((t) => t.expiresMatchday >= currentMd);

  if (currentMd % 3 === 0) {
    const avgFac =
      userLeague.clubIds.reduce(
        (sum, cid) => sum + getFacilityScore(next.clubs[cid].facilities),
        0,
      ) / Math.max(1, userLeague.clubIds.length);

    const myFac = getFacilityScore(userClub.facilities);
    const count =
      userClub.teamMood >= 70 || myFac >= avgFac + 0.3 ? 2 : 1;

    const addedNames: string[] = [];
    for (let i = 0; i < count; i++) {
      if (next.trialists.length >= 4) break;
      const offer = generateTrialistOffer(
        userClub,
        userLeague,
        next.season,
        currentMd,
        avgFac,
      );
      next.trialists.push(offer);
      addedNames.push(`${offer.player.name} (${offer.player.position})`);
    }

    if (addedNames.length > 0) {
      addNews(
        next,
        'Neue Gastspieler beim Probetraining',
        `${addedNames.join(' und ')} möchten sich diese Woche am ${userClub.stadiumName} empfehlen.`,
        'recruiting',
      );
    }
  }

  next.matchday = currentMd + 1;

  const userHasRemaining = userLeague.fixtures.some((f) => !f.played);
  if (!userHasRemaining || next.matchday > next.maxMatchdays) {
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
  }

  return next;
}

export function advanceMultipleMatchdays(state: GameState, count: number): GameState {
  let current = state;
  const steps = Math.max(1, Math.floor(count));
  const collectedMoodEvents: MoodEvent[] = [];

  for (let i = 0; i < steps; i++) {
    if (current.phase === 'season_end') break;
    current = advanceMatchday(current);
    if (current.lastMoodEvent) {
      collectedMoodEvents.push(current.lastMoodEvent);
    }
  }

  if (collectedMoodEvents.length > 0) {
    const newestFirst = [...collectedMoodEvents].reverse();
    current = {
      ...current,
      recentMoodEvents: newestFirst,
      lastMoodEvent: newestFirst[0],
    };
  }

  return current;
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
    const md = CUP_ROUND_MATCHDAYS[state.cup.currentRound];
    if (md === undefined) break;
    simulateCupRoundIfScheduled(state, md);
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

      // Develop young players toward truePotential
      if (p.age <= 25 && p.rating < p.truePotential) {
        const playedFactor = p.appearances >= 12 ? 1.0 : p.appearances >= 5 ? 0.65 : 0.35;
        const maxGain = p.age <= 21 ? 4 : 2;
        const rawGain = Math.round((Math.random() * maxGain + trainingBonus * 1.6) * playedFactor);
        p.rating = clamp(p.rating + Math.max(0, rawGain), 10, p.truePotential);
        p.potentialMin = Math.max(p.potentialMin, p.rating);
      } else if (p.age >= 33) {
        // Gentle veteran decline
        const drop = Math.random() < 0.65 ? randInt(1, 2) : 0;
        p.rating = clamp(p.rating - drop, 10, 99);
      }

      // Reset season stats
      p.appearances = 0;
      p.starts = 0;
      p.minutesPlayed = 0;
      p.goals = 0;
      p.assists = 0;
      p.yellowCards = 0;
      p.redCards = 0;
      p.form = randInt(58, 78);
      p.isTrialist = undefined;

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

  // Resolve promotion and relegation between all tiers
  resolveAllPromotionsAndRelegations(next);

  const newLeague = next.leagues[userClub.leagueId];
  const newTier = newLeague.tier;
  const promoted = newTier < oldTier;
  const relegated = newTier > oldTier;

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

  // Generate fresh round-robin fixtures and initial standings for all leagues
  for (const lid of next.leagueOrder) {
    const lg = next.leagues[lid];
    lg.fixtures = generateRoundRobinFixtures(lid, lg.clubIds, newSeason);
    lg.standings = createInitialStandings(lg.clubIds);
  }

  next.matchday = 1;
  next.maxMatchdays = (newLeague.clubIds.length - 1) * 2;
  next.phase = 'in_season';
  next.talkedPlayerIds = {};
  next.lastUserMatchReport = null;
  next.lastMoodEvent = null;
  next.recentMoodEvents = [];
  next.moodEventDryStreak = 0;
  next.seasonAttendanceTotal = 0;
  next.seasonHomeMatches = 0;
  next.seasonNetIncome = 0;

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

  if (promoted) {
    addNews(
      next,
      `AUFSTIEG! ${userClub.name} spielt jetzt in der ${newLeague.name}!`,
      `Nach einer starken Saison (Platz ${finalPosition}) steigt dein Verein in Tier ${newTier} auf. Viel Erfolg in Saison ${newSeason}!`,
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
