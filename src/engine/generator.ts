import type {
  Club,
  CupCompetition,
  Facilities,
  FriendlyFixture,
  GameState,
  League,
  MatchFixture,
  NewGameConfig,
  NewsItem,
  Player,
  PlayerPersonality,
  Position,
  StandingRow,
  TrialistOffer,
} from './types.ts';
import {
  CLUB_BLUEPRINTS,
  GERMAN_FIRST_NAMES,
  GERMAN_LAST_NAMES,
  LEAGUE_BLUEPRINTS,
} from './bavariaData.ts';
import {
  CUP_ROUND_DEFAULT_WEEKS,
  getSeasonScheduleMap,
} from './calendar.ts';
import { createInitialYouthAcademy } from './youthAcademy.ts';
import { createInitialClubFinances } from './finances.ts';
import { initializeSquadContractsForTier } from './contracts.ts';
import { createInitialScoutingState } from './scouting.ts';
import { createInitialClubRecords } from './history.ts';

let uidCounter = 1;

export function makeId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.floor(Math.random() * 10000).toString(36)}`;
}

export function randInt(min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getClubAverageRating(club: Club): number {
  if (club.players.length === 0) return 10;
  const sorted = [...club.players].sort((a, b) => b.rating - a.rating);
  const top11 = sorted.slice(0, Math.min(11, sorted.length));
  const avg = top11.reduce((sum, p) => sum + p.rating, 0) / top11.length;
  return Math.round(avg * 10) / 10;
}

export function getFacilityScore(facilities: Facilities): number {
  const total =
    facilities.pitch +
    facilities.floodlights +
    facilities.dressingRooms +
    facilities.clubhouse +
    facilities.trainingGear +
    facilities.youthPitch;
  return Math.round((total / 6) * 10) / 10;
}

export function recalculatePlayingTimeRoles(club: Club): void {
  const maxStarts = club.players.reduce((m, p) => Math.max(m, p.starts), 0);
  const useStarts = maxStarts > 2;

  const sorted = [...club.players].sort((a, b) => {
    if (useStarts && b.starts !== a.starts) {
      return b.starts - a.starts;
    }
    if (b.rating !== a.rating) {
      return b.rating - a.rating;
    }
    return b.appearances - a.appearances;
  });

  sorted.forEach((player, idx) => {
    if (idx < 11) {
      player.playingTimeRole = 'Stammspieler';
    } else if (idx < 15) {
      player.playingTimeRole = 'Rotation';
    } else {
      player.playingTimeRole = 'Bankdrücker';
    }
  });
}

const TIER_RATING_RANGES: Record<number, [number, number]> = {
  1: [77, 90],
  2: [70, 80],
  3: [62, 73],
  4: [54, 66],
  5: [46, 58],
  6: [36, 50],
  7: [26, 40],
  8: [16, 30],
};

const NORMAL_PERSONALITY_WEIGHTS: readonly { personality: PlayerPersonality; weight: number }[] = [
  { personality: 'Teamplayer', weight: 28 },
  { personality: 'Trainingsweltmeister', weight: 16 },
  { personality: 'Lokalpatriot', weight: 14 },
  { personality: 'Spaßvogel', weight: 14 },
  { personality: 'Anführer', weight: 10 },
  { personality: 'Egoist', weight: 11 },
  { personality: 'Systemsprenger', weight: 7 },
];

const HIGH_RISK_TRIALIST_WEIGHTS: readonly { personality: PlayerPersonality; weight: number }[] = [
  { personality: 'Teamplayer', weight: 18 },
  { personality: 'Trainingsweltmeister', weight: 12 },
  { personality: 'Lokalpatriot', weight: 8 },
  { personality: 'Spaßvogel', weight: 12 },
  { personality: 'Anführer', weight: 8 },
  { personality: 'Egoist', weight: 24 },
  { personality: 'Systemsprenger', weight: 18 },
];

export function rollPersonality(higherRiskTrialist = false): PlayerPersonality {
  const table = higherRiskTrialist ? HIGH_RISK_TRIALIST_WEIGHTS : NORMAL_PERSONALITY_WEIGHTS;
  const total = table.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  for (const item of table) {
    r -= item.weight;
    if (r <= 0) return item.personality;
  }
  return table[0].personality;
}

export function generateSinglePlayer(
  tier: number,
  season: number,
  position?: Position,
  isTrialist?: boolean,
): Player {
  const clampedTier = clamp(tier, 1, 8);
  const [minR, maxR] = TIER_RATING_RANGES[clampedTier] ?? [16, 30];
  const pos: Position = position ?? pickRandom(['TW', 'ABW', 'MIT', 'STU'] as const);
  const age = isTrialist ? randInt(18, 30) : randInt(17, 35);

  // Slight curve so most players sit around the middle of the tier range
  const rawRating = Math.round((randInt(minR, maxR) + randInt(minR, maxR)) / 2);
  const rating = clamp(rawRating, 10, 95);

  let growthRoom = 0;
  if (age <= 20) {
    growthRoom = randInt(7, 18);
  } else if (age <= 24) {
    growthRoom = randInt(3, 12);
  } else if (age <= 28) {
    growthRoom = randInt(0, 5);
  } else {
    growthRoom = randInt(0, 1);
  }

  const truePotential = clamp(rating + growthRoom, rating, 98);
  const uncertainty = age <= 22 ? randInt(3, 6) : randInt(1, 3);
  const potentialMin = clamp(truePotential - randInt(1, uncertainty), rating, truePotential);
  const potentialMax = clamp(truePotential + randInt(1, uncertainty), truePotential, 99);

  const tierMid = (minR + maxR) / 2;
  const personality = rollPersonality(Boolean(isTrialist && rating > tierMid));
  let loyaltyBase = randInt(25, 62);
  if (personality === 'Lokalpatriot') loyaltyBase += 8;
  else if (personality === 'Teamplayer' || personality === 'Anführer') loyaltyBase += 4;
  else if (personality === 'Egoist' || personality === 'Systemsprenger') loyaltyBase -= 10;
  const loyalty = clamp(loyaltyBase, 15, 68);
  const form = randInt(55, 82);
  const name = `${pickRandom(GERMAN_FIRST_NAMES)} ${pickRandom(GERMAN_LAST_NAMES)}`;

  return {
    id: makeId('pl'),
    name,
    age,
    position: pos,
    rating,
    potentialMin,
    potentialMax,
    truePotential,
    loyalty,
    personality,
    form,
    appearances: 0,
    starts: 0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    playingTimeRole: 'Rotation',
    joinedSeason: season,
    isTrialist: isTrialist ? true : undefined,
    stamina: randInt(82, 96),
    morale: randInt(66, 82),
    unhappyWeeks: 0,
    wantsToLeave: false,
  };
}

export function getPresetClubsForLeague(
  leagueId: string,
): {
  id: string;
  name: string;
  shortName: string;
  town: string;
  stadiumName: string;
  primaryColor: string;
  secondaryColor: string;
}[] {
  return CLUB_BLUEPRINTS.filter((c) => c.leagueId === leagueId).map((c) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    town: c.town,
    stadiumName: c.stadiumName,
    primaryColor: c.primaryColor,
    secondaryColor: c.secondaryColor,
  }));
}

export function generateFacilitiesForTier(tier: number): Facilities {
  const ranges: Record<number, [number, number]> = {
    1: [8, 10],
    2: [7, 9],
    3: [5, 8],
    4: [4, 7],
    5: [3, 5],
    6: [2, 5],
    7: [2, 4],
    8: [1, 3],
  };
  const [minF, maxF] = ranges[clamp(tier, 1, 8)] ?? [1, 3];
  return {
    pitch: randInt(minF, maxF),
    floodlights: randInt(minF, maxF),
    dressingRooms: randInt(minF, maxF),
    clubhouse: randInt(minF, maxF),
    trainingGear: randInt(minF, maxF),
    youthPitch: randInt(minF, maxF),
  };
}

export function getTierBudgets(tier: number): {
  cash: number;
  wageBudget: number;
  transferBudget: number;
} {
  switch (tier) {
    case 1:
      return {
        cash: randInt(12_000_000, 40_000_000),
        wageBudget: randInt(35_000_000, 95_000_000),
        transferBudget: randInt(8_000_000, 30_000_000),
      };
    case 2:
      return {
        cash: randInt(3_000_000, 10_000_000),
        wageBudget: randInt(9_000_000, 22_000_000),
        transferBudget: randInt(1_500_000, 6_000_000),
      };
    case 3:
      return {
        cash: randInt(600_000, 2_200_000),
        wageBudget: randInt(2_500_000, 6_500_000),
        transferBudget: randInt(200_000, 900_000),
      };
    case 4:
      return {
        cash: randInt(120_000, 450_000),
        wageBudget: randInt(400_000, 1_200_000),
        transferBudget: randInt(30_000, 180_000),
      };
    case 5:
      return { cash: randInt(22_000, 55_000), wageBudget: 0, transferBudget: 0 };
    case 6:
      return { cash: randInt(12_000, 28_000), wageBudget: 0, transferBudget: 0 };
    case 7:
      return { cash: randInt(6_000, 15_000), wageBudget: 0, transferBudget: 0 };
    default:
      return { cash: randInt(2_500, 8_000), wageBudget: 0, transferBudget: 0 };
  }
}

export function getTierStadiumCapacity(tier: number): number {
  switch (tier) {
    case 1:
      return randInt(28_000, 72_000);
    case 2:
      return randInt(15_000, 45_000);
    case 3:
      return randInt(8_000, 24_000);
    case 4:
      return randInt(2_500, 10_000);
    case 5:
      return randInt(1_200, 3_500);
    case 6:
      return randInt(700, 2_000);
    case 7:
      return randInt(400, 1_200);
    default:
      return randInt(250, 800);
  }
}

export function getTierReputation(tier: number): number {
  const ranges: Record<number, [number, number]> = {
    1: [80, 96],
    2: [65, 80],
    3: [50, 66],
    4: [36, 52],
    5: [26, 40],
    6: [18, 30],
    7: [12, 22],
    8: [5, 16],
  };
  const [lo, hi] = ranges[clamp(tier, 1, 8)] ?? [5, 16];
  return randInt(lo, hi);
}

export function generateSquad(tier: number, season: number): Player[] {
  const template: Position[] = [
    'TW', 'TW',
    'ABW', 'ABW', 'ABW', 'ABW', 'ABW', 'ABW',
    'MIT', 'MIT', 'MIT', 'MIT', 'MIT', 'MIT',
    'STU', 'STU', 'STU', 'STU',
  ];
  return template.map((pos) => generateSinglePlayer(tier, season, pos, false));
}

/**
 * Generates an adapted squad calibrated for a relegation battle in the given tier
 * (used in Testmodus when freely choosing a starting league).
 */
export function generateRelegationBattleSquad(tier: number, season: number): Player[] {
  const clampedTier = clamp(tier, 1, 8);
  const [minR, maxR] = TIER_RATING_RANGES[clampedTier] ?? [16, 30];
  const targetLow = Math.max(12, minR - 2);
  const targetHigh = Math.max(targetLow + 4, Math.round(minR + (maxR - minR) * 0.42));

  const squad = generateSquad(clampedTier, season);
  for (const p of squad) {
    const raw = Math.round((randInt(targetLow, targetHigh) + randInt(targetLow, targetHigh)) / 2);
    p.rating = clamp(raw, 12, 92);
    p.truePotential = Math.max(p.rating, Math.min(96, p.rating + randInt(2, p.age <= 22 ? 12 : 4)));
    p.potentialMin = clamp(p.truePotential - randInt(1, 3), p.rating, p.truePotential);
    p.potentialMax = clamp(p.truePotential + randInt(1, 3), p.truePotential, 99);
  }
  return squad;
}

export function createInitialStandings(clubIds: string[]): StandingRow[] {
  return clubIds.map((clubId) => ({
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
  }));
}

/**
 * Circle-method round-robin generator producing full Hin- und Rückrunde.
 * Guarantees every team plays every other team twice (once home, once away).
 */
export function generateRoundRobinFixtures(
  leagueId: string,
  clubIds: string[],
  season: number,
): MatchFixture[] {
  const teams = [...clubIds];
  // Shuffle order slightly so fixture lists differ across seasons
  for (let i = teams.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [teams[i], teams[j]] = [teams[j], teams[i]];
  }

  if (teams.length % 2 !== 0) {
    teams.push('__BYE__');
  }

  const n = teams.length;
  const half = n / 2;
  const roundsFirstHalf = n - 1;
  const fixtures: MatchFixture[] = [];

  const rotating = teams.slice(1);
  const fixed = teams[0];

  for (let round = 0; round < roundsFirstHalf; round++) {
    const roundTeams = [fixed, ...rotating];
    for (let i = 0; i < half; i++) {
      const t1 = roundTeams[i];
      const t2 = roundTeams[n - 1 - i];
      if (t1 === '__BYE__' || t2 === '__BYE__') continue;

      const swapHome = (round + i) % 2 === 1;
      const home = swapHome ? t2 : t1;
      const away = swapHome ? t1 : t2;

      const md1 = round + 1;
      const md2 = round + 1 + roundsFirstHalf;

      fixtures.push({
        id: `${leagueId}_s${season}_m${md1}_${home}_${away}`,
        leagueId,
        matchday: md1,
        homeClubId: home,
        awayClubId: away,
        homeGoals: null,
        awayGoals: null,
        played: false,
      });

      fixtures.push({
        id: `${leagueId}_s${season}_m${md2}_${away}_${home}`,
        leagueId,
        matchday: md2,
        homeClubId: away,
        awayClubId: home,
        homeGoals: null,
        awayGoals: null,
        played: false,
      });
    }

    const last = rotating.pop();
    if (last !== undefined) {
      rotating.unshift(last);
    }
  }

  fixtures.sort((a, b) => a.matchday - b.matchday);
  return fixtures;
}

export const CUP_ROUND_NAMES: Record<number, string> = {
  1: '1. Hauptrunde (32 Teams)',
  2: 'Achtelfinale',
  3: 'Viertelfinale',
  4: 'Halbfinale',
  5: 'Finale',
};

export function createCupCompetition(
  clubs: Record<string, Club>,
  leagues: Record<string, League>,
  userClubId: string,
  season: number,
): CupCompetition {
  // Gather 32 Bavarian/regional clubs including the user's club
  const selected = new Set<string>([userClubId]);

  const bavarianLeagueOrder = [
    'bay_rl',
    'bay_bln',
    'bay_llnw',
    'ufr_bzlw',
    'kl_wue_1',
    'kl_wue_2',
    'kl_sw_1',
    'kl_msp',
    'kl_rhoen',
    'kl_ab',
    'ger_3',
  ];

  // Pick a balanced mix across Bavarian tiers
  const quotas: Record<string, number> = {
    bay_rl: 6,
    bay_bln: 6,
    bay_llnw: 6,
    ufr_bzlw: 5,
    kl_wue_1: 2,
    kl_wue_2: 2,
    kl_sw_1: 1,
    kl_msp: 1,
    kl_rhoen: 1,
    kl_ab: 1,
    ger_3: 2,
  };

  for (const lid of bavarianLeagueOrder) {
    const league = leagues[lid];
    if (!league) continue;
    const pool = league.clubIds.filter((id) => !selected.has(id));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const need = quotas[lid] ?? 1;
    for (let i = 0; i < Math.min(need, pool.length) && selected.size < 32; i++) {
      selected.add(pool[i]);
    }
  }

  // Fallback fill if fewer than 32
  if (selected.size < 32) {
    for (const cid of Object.keys(clubs)) {
      if (selected.size >= 32) break;
      selected.add(cid);
    }
  }

  const participants = Array.from(selected).slice(0, 32);
  for (let i = participants.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [participants[i], participants[j]] = [participants[j], participants[i]];
  }

  const fixtures: MatchFixture[] = [];
  for (let i = 0; i < participants.length; i += 2) {
    const c1 = clubs[participants[i]];
    const c2 = clubs[participants[i + 1]];
    if (!c1 || !c2) continue;

    const t1 = leagues[c1.leagueId]?.tier ?? 8;
    const t2 = leagues[c2.leagueId]?.tier ?? 8;

    // Authentic German cup rule: lower-tier club (higher tier number) gets home advantage!
    let homeId = c1.id;
    let awayId = c2.id;
    if (t2 > t1) {
      homeId = c2.id;
      awayId = c1.id;
    }

    fixtures.push({
      id: `cup_s${season}_r1_${i / 2 + 1}`,
      leagueId: 'cup_bayern',
      matchday: CUP_ROUND_DEFAULT_WEEKS[1] ?? 5,
      homeClubId: homeId,
      awayClubId: awayId,
      homeGoals: null,
      awayGoals: null,
      played: false,
      isCup: true,
      cupRoundName: CUP_ROUND_NAMES[1],
    });
  }

  return {
    name: 'Bayerischer Verbandspokal',
    currentRound: 1,
    roundName: CUP_ROUND_NAMES[1],
    fixtures,
    winnerClubId: null,
  };
}

export function generateSeasonalFriendlies(
  clubs: Record<string, Club>,
  leagues: Record<string, League>,
  userClubId: string,
  season: number,
): FriendlyFixture[] {
  const userClub = clubs[userClubId];
  if (!userClub) return [];
  const userTier = leagues[userClub.leagueId]?.tier ?? 8;

  // Prefer regional clubs from nearby tiers (not the user's own club, prefer other leagues)
  const allOthers = Object.values(clubs).filter((c) => c.id !== userClubId);
  const regionalPool = allOthers.filter((c) => {
    const t = leagues[c.leagueId]?.tier ?? 8;
    return Math.abs(t - userTier) <= 2 && c.leagueId !== userClub.leagueId;
  });
  const pool = regionalPool.length >= 4 ? regionalPool : allOthers;

  // Shuffle copy
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // 2 summer friendlies (weeks 2 & 4) + 2 winter friendlies (weeks 29 & 31)
  // Leaving weeks 1, 3, 28, 30, 32 open for optional manual friendly scheduling
  const targetWeeks = [2, 4, 29, 31];
  const friendlies: FriendlyFixture[] = [];

  for (let i = 0; i < targetWeeks.length; i++) {
    const opponent = shuffled[i];
    if (!opponent) break;
    const isHome = i % 2 === 0;
    friendlies.push({
      id: `fr_s${season}_w${targetWeeks[i]}_${opponent.id}`,
      week: targetWeeks[i],
      homeClubId: isHome ? userClubId : opponent.id,
      awayClubId: isHome ? opponent.id : userClubId,
      homeGoals: null,
      awayGoals: null,
      played: false,
    });
  }

  return friendlies;
}

const TRIALIST_REASONS = [
  'Hat über Bekannte vom starken Zusammenhalt im Verein gehört.',
  'Sucht nach dem Umzug in die Region einen neuen Heimatverein.',
  'Möchte nach einer kurzen Fußballpause wieder regelmäßig kicken.',
  'Wurde von einem Stammspieler zum Probetraining mitgebracht.',
  'Ist begeistert von der Stimmung am Sportplatz und will vorspielen.',
  'Kommt aus der Jugend eines Nachbarorts und sucht Spielpraxis.',
];

export function generateTrialistOffer(
  userClub: Club,
  league: League,
  season: number,
  matchday: number,
  avgLeagueFacility: number,
): TrialistOffer {
  const player = generateSinglePlayer(league.tier, season, undefined, true);
  const myFacility = getFacilityScore(userClub.facilities);

  // Good facilities and strong team mood attract slightly better trialists
  const moodBonus = userClub.teamMood >= 75 ? 2 : userClub.teamMood >= 60 ? 1 : 0;
  const facBonus = myFacility > avgLeagueFacility + 0.4 ? 2 : myFacility >= avgLeagueFacility ? 1 : 0;
  const boost = moodBonus + facBonus;

  if (boost > 0) {
    player.rating = clamp(player.rating + randInt(0, boost), 12, 95);
    player.truePotential = Math.max(player.truePotential, player.rating);
    player.potentialMin = clamp(Math.max(player.potentialMin, player.rating), player.rating, player.truePotential);
    player.potentialMax = Math.max(player.potentialMax, player.truePotential);
  }

  // Higher-rated trialists (above league average) carry a slightly higher risk of Egoist / Systemsprenger
  const [minR, maxR] = TIER_RATING_RANGES[clamp(league.tier, 1, 8)] ?? [16, 30];
  const tierMid = (minR + maxR) / 2;
  if (player.rating > tierMid + 1 && player.personality !== 'Egoist' && player.personality !== 'Systemsprenger') {
    if (Math.random() < 0.3) {
      player.personality = rollPersonality(true);
    }
  }

  let reason = pickRandom(TRIALIST_REASONS);
  if (myFacility > avgLeagueFacility + 0.5 && Math.random() < 0.45) {
    reason = 'Die top gepflegte Sportanlage hat sich im ganzen Landkreis herumgesprochen.';
  } else if (userClub.teamMood >= 78 && Math.random() < 0.45) {
    reason = 'Die überragende Kameradschaft in der Kabine lockt ihn zum Probetraining.';
  }

  return {
    id: makeId('trial'),
    player,
    reason,
    expiresMatchday: matchday + 3,
  };
}

export function createInitialGameState(config: NewGameConfig): GameState {
  const season = 1;
  const leagues: Record<string, League> = {};
  const clubs: Record<string, Club> = {};
  const leagueOrder: string[] = [];

  for (const bp of LEAGUE_BLUEPRINTS) {
    leagueOrder.push(bp.id);
    const presetClubs = CLUB_BLUEPRINTS.filter((c) => c.leagueId === bp.id);
    const leagueClubIds: string[] = [];

    for (const cb of presetClubs) {
      const budgets = getTierBudgets(bp.tier);
      const squad = generateSquad(bp.tier, season);
      const club: Club = {
        id: cb.id,
        name: cb.name,
        shortName: cb.shortName,
        town: cb.town,
        primaryColor: cb.primaryColor,
        secondaryColor: cb.secondaryColor,
        stadiumName: cb.stadiumName,
        stadiumCapacity: getTierStadiumCapacity(bp.tier),
        leagueId: bp.id,
        isUserClub: false,
        teamMood: randInt(58, 76),
        facilities: generateFacilitiesForTier(bp.tier),
        cash: budgets.cash,
        wageBudget: budgets.wageBudget,
        transferBudget: budgets.transferBudget,
        reputation: getTierReputation(bp.tier),
        players: squad,
      };
      recalculatePlayingTimeRoles(club);
      initializeSquadContractsForTier(club, bp.tier);
      clubs[club.id] = club;
      leagueClubIds.push(club.id);
    }

    leagues[bp.id] = {
      id: bp.id,
      name: bp.name,
      shortName: bp.shortName,
      tier: bp.tier,
      region: bp.region,
      isLocalCluster: bp.isLocalCluster,
      isAmateur: bp.isAmateur,
      promotionSpots: bp.promotionSpots,
      promotionPlayoffSpots: bp.promotionPlayoffSpots,
      relegationPlayoffSpots: bp.relegationPlayoffSpots,
      relegationSpots: bp.relegationSpots,
      clubIds: leagueClubIds,
      fixtures: [],
      standings: [],
    };
  }

  const startLeague = leagues[config.startingLeagueId] ?? leagues['kl_wue_1'];
  const useRelegationSquad = Boolean(config.relegationBattleSquad || config.testMode);
  let userClubId: string;

  if (config.mode === 'custom') {
    // Replace the last club in the starting league with the user's custom Heimatverein
    const replacedClubId = startLeague.clubIds[startLeague.clubIds.length - 1];
    delete clubs[replacedClubId];

    const customId = 'user_club_custom';
    const customName = config.customClubName.trim() || 'SV Heimatdorf';
    const customShort =
      config.customShortName.trim().toUpperCase().slice(0, 4) ||
      customName.replace(/[^A-Za-zÄÖÜäöü]/g, '').slice(0, 3).toUpperCase() ||
      'SVH';
    const customTown = config.customTown.trim() || 'Heimatdorf';
    const customStadium = config.customStadiumName.trim() || `Sportplatz ${customTown}`;

    const budgets = getTierBudgets(startLeague.tier);
    const squad = useRelegationSquad
      ? generateRelegationBattleSquad(startLeague.tier, season)
      : generateSquad(startLeague.tier, season);
    const customClub: Club = {
      id: customId,
      name: customName,
      shortName: customShort,
      town: customTown,
      primaryColor: config.primaryColor || '#0055a4',
      secondaryColor: config.secondaryColor || '#ffffff',
      stadiumName: customStadium,
      stadiumCapacity: getTierStadiumCapacity(startLeague.tier),
      leagueId: startLeague.id,
      isUserClub: true,
      teamMood: 68,
      facilities: generateFacilitiesForTier(startLeague.tier),
      cash: startLeague.tier >= 8 ? 5_000 : budgets.cash,
      wageBudget: budgets.wageBudget,
      transferBudget: budgets.transferBudget,
      reputation: getTierReputation(startLeague.tier),
      players: squad,
    };
    recalculatePlayingTimeRoles(customClub);
    initializeSquadContractsForTier(customClub, startLeague.tier);

    clubs[customId] = customClub;
    startLeague.clubIds[startLeague.clubIds.length - 1] = customId;
    userClubId = customId;
  } else {
    const candidateId =
      config.existingClubId && clubs[config.existingClubId]
        ? config.existingClubId
        : startLeague.clubIds[0];
    clubs[candidateId].isUserClub = true;
    clubs[candidateId].teamMood = Math.max(clubs[candidateId].teamMood, 66);
    if (useRelegationSquad) {
      clubs[candidateId].players = generateRelegationBattleSquad(startLeague.tier, season);
      recalculatePlayingTimeRoles(clubs[candidateId]);
      initializeSquadContractsForTier(clubs[candidateId], startLeague.tier);
    }
    userClubId = candidateId;
  }

  // Generate round-robin fixtures and initial standings for every league
  for (const lid of leagueOrder) {
    const lg = leagues[lid];
    lg.fixtures = generateRoundRobinFixtures(lid, lg.clubIds, season);
    lg.standings = createInitialStandings(lg.clubIds);
  }

  const userClub = clubs[userClubId];
  const userLeague = leagues[userClub.leagueId];
  const maxMatchdays = (userLeague.clubIds.length - 1) * 2;

  const cup = createCupCompetition(clubs, leagues, userClubId, season);

  // Seed 2 initial trialist offers so Probetraining is immediately engaging
  const avgFac =
    userLeague.clubIds.reduce((sum, cid) => sum + getFacilityScore(clubs[cid].facilities), 0) /
    Math.max(1, userLeague.clubIds.length);

  const trialists: TrialistOffer[] = [
    generateTrialistOffer(userClub, userLeague, season, 1, avgFac),
    generateTrialistOffer(userClub, userLeague, season, 1, avgFac),
  ];

  const initialNews: NewsItem[] = [
    {
      id: makeId('news'),
      season,
      matchday: 1,
      title: `Neuer Vereinsboss bei ${userClub.name}!`,
      body: `Die Mitgliederversammlung hat dich zum 1. Vorstand gewählt. In der ${userLeague.name} warten ${maxMatchdays} spannende Spieltage auf dich – und im ${cup.name} geht es direkt um den großen Traum!`,
      category: 'club',
    },
    {
      id: makeId('news'),
      season,
      matchday: 1,
      title: 'Zwei Gastspieler beim Probetraining',
      body: `${trialists[0].player.name} (${trialists[0].player.position}) und ${trialists[1].player.name} (${trialists[1].player.position}) stellen sich diese Woche am ${userClub.stadiumName} vor.`,
      category: 'recruiting',
    },
  ];

  userClub.finances = createInitialClubFinances(userClub, userLeague.tier);
  const youthAcademy = createInitialYouthAcademy(userClub, userLeague.tier);
  const scouting = createInitialScoutingState(userLeague.tier);
  const clubRecords = createInitialClubRecords(userClub, userLeague, season);
  const schedule = getSeasonScheduleMap(maxMatchdays);
  const scheduledFriendlies = generateSeasonalFriendlies(
    clubs,
    leagues,
    userClubId,
    season,
  );

  return {
    version: 3,
    season,
    currentWeek: 1,
    matchday: 1,
    maxMatchdays,
    phase: 'in_season',
    userClubId,
    regionFocus: 'Raum Würzburg & Unterfranken',
    leagues,
    leagueOrder,
    clubs,
    trialists,
    talkedPlayerIds: {},
    trainingFocus: 'balanced',
    pendingTransfers: [],
    scheduledFriendlies,
    lastWeekSummaries: [],
    matchdayWeeks: schedule.matchdayWeeks,
    cupRoundWeeks: schedule.cupRoundWeeks,
    cup,
    news: initialNews,
    history: [],
    lastUserMatchReport: null,
    lastMoodEvent: null,
    recentMoodEvents: [],
    moodEventDryStreak: 0,
    youthAcademy,
    seasonAttendanceTotal: 0,
    seasonHomeMatches: 0,
    seasonNetIncome: 0,
    activeCouncilRequest: null,
    lastCouncilRequestWeek: undefined,
    councilMajorCountThisSeason: 0,
    councilMinorCountThisSeason: 0,
    scouting,
    clubRecords,
    testModeEnabled: Boolean(config.testMode),
  };
}
