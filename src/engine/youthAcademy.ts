import {
  GERMAN_FIRST_NAMES,
  GERMAN_LAST_NAMES,
} from './bavariaData.ts';
import type {
  Club,
  GameState,
  LeagueDebutRule,
  NewsItem,
  Player,
  PlayerDeparture,
  PlayerPersonality,
  Position,
  YouthAcademyState,
  YouthAgeGroup,
  YouthLeague,
  YouthLeagueTeamRow,
  YouthPlayer,
  YouthPlayerOrigin,
  YouthScoutFocus,
  YouthTeam,
} from './types.ts';

export const YOUTH_AGE_GROUPS: readonly YouthAgeGroup[] = [
  'U15',
  'U16',
  'U17',
  'U18',
  'U19',
];

export const MAX_TRIAL_DAYS_PER_SEASON = 2;
export const TRIAL_DAY_COOLDOWN_MATCHDAYS = 8;
export const YOUTH_SCOUTING_DURATION_MATCHDAYS = 2;

let youthUidCounter = 1;

function makeYouthId(prefix: string): string {
  youthUidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${youthUidCounter.toString(36)}_${Math.floor(Math.random() * 10000).toString(36)}`;
}

function randInt(min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function samplePoisson(lambda: number, maxVal = 7): number {
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= Math.random();
  } while (p > L && k < maxVal);
  return k - 1;
}

const YOUTH_PERSONALITY_WEIGHTS: readonly {
  personality: PlayerPersonality;
  weight: number;
}[] = [
  { personality: 'Teamplayer', weight: 30 },
  { personality: 'Trainingsweltmeister', weight: 18 },
  { personality: 'Lokalpatriot', weight: 18 },
  { personality: 'Spaßvogel', weight: 14 },
  { personality: 'Anführer', weight: 9 },
  { personality: 'Egoist', weight: 7 },
  { personality: 'Systemsprenger', weight: 4 },
];

function rollYouthPersonality(): PlayerPersonality {
  const total = YOUTH_PERSONALITY_WEIGHTS.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  for (const item of YOUTH_PERSONALITY_WEIGHTS) {
    r -= item.weight;
    if (r <= 0) return item.personality;
  }
  return 'Teamplayer';
}

const TIER_SENIOR_BASE: Record<number, [number, number]> = {
  1: [77, 90],
  2: [70, 80],
  3: [62, 73],
  4: [54, 66],
  5: [46, 58],
  6: [36, 50],
  7: [26, 40],
  8: [16, 30],
};

export type YouthTalentTier = 'starter_ready' | 'high_potential' | 'depth';

const AGE_GROUP_RATING_OFFSET: Record<YouthAgeGroup, [number, number]> = {
  U15: [-14, -10],
  U16: [-11, -7],
  U17: [-8, -4],
  U18: [-4, -2],
  U19: [0, 0],
};

function getTierStarterAverage(tier: number): number {
  const clampedTier = clamp(tier, 1, 8);
  const [minSenior, maxSenior] = TIER_SENIOR_BASE[clampedTier] ?? [16, 30];
  // Senior squads are triangularly distributed around seniorMid;
  // first-team starting XI averages roughly seniorMid + 1.
  return Math.round((minSenior + maxSenior) / 2) + 1;
}

/**
 * Returns true when a youth player has outgrown their youth team/league level
 * (already near first-team starter quality for the club's tier, or clearly
 * dominating their U17+ youth squad) and therefore develops only very slowly
 * until promoted to the first team.
 */
export function isYouthPlayerOutgrowingLeague(
  player: YouthPlayer,
  tier: number,
  ageGroupAvgRating?: number,
): boolean {
  const starterAvg = getTierStarterAverage(tier);
  if (player.rating >= starterAvg - 3) {
    return true;
  }
  if (
    ageGroupAvgRating !== undefined &&
    player.age >= 16 &&
    player.rating >= ageGroupAvgRating + 6 &&
    player.rating >= starterAvg - 6
  ) {
    return true;
  }
  return false;
}

function rollYouthTalentTier(
  tier: number,
  youthPitch: number,
  highPotentialBonus = 0,
): YouthTalentTier {
  const clampedTier = clamp(tier, 1, 8);
  const pitchNorm = clamp(youthPitch, 1, 10);
  // Modest youthPitch nudge (-0.03 at pitch 1 .. +0.03 at pitch 10)
  const pitchShift = (pitchNorm - 5.5) * 0.0067;

  // Amateur/lower leagues (tiers 5-8): ~2-3 of 9-10 (~22-28%)
  // Higher leagues (tiers 1-4): ~1-2 of 9-10 (~13-19%)
  const starterChance =
    clampedTier >= 5
      ? clamp(0.25 + pitchShift, 0.21, 0.29)
      : clamp(0.16 + pitchShift, 0.12, 0.20);

  const r = Math.random();
  if (r < starterChance) {
    return 'starter_ready';
  }

  // Remaining players: ~30% high_potential, ~70% bench/depth
  const highPotShareOfRemaining = clamp(
    0.30 + pitchShift * 0.8 + highPotentialBonus,
    0.25,
    0.38,
  );
  const remRoll = (r - starterChance) / Math.max(0.001, 1 - starterChance);
  return remRoll < highPotShareOfRemaining ? 'high_potential' : 'depth';
}

function buildCohortTalentTiers(
  count: number,
  tier: number,
  youthPitch: number,
): YouthTalentTier[] {
  if (count <= 0) return [];
  const clampedTier = clamp(tier, 1, 8);
  const pitchNorm = clamp(youthPitch, 1, 10);
  // Modest youthPitch chance to hit the upper bound of starter_ready count
  const upperChance = clamp(0.25 + (pitchNorm - 1) * 0.055, 0.25, 0.75);

  let starterCount: number;
  if (clampedTier >= 5) {
    // Amateur/lower leagues (tiers 5-8): 2-3 per ~9-10 cohort
    starterCount = Math.random() < upperChance ? 3 : 2;
  } else {
    // Higher leagues (tiers 1-4): 1-2 per ~9-10 cohort
    starterCount = Math.random() < upperChance ? 2 : 1;
  }
  starterCount = Math.min(starterCount, count);

  const remaining = count - starterCount;
  // ~30% of remaining players are high_potential, ~70% are bench/depth
  const highPotShare = clamp(0.28 + (pitchNorm - 1) * 0.006, 0.28, 0.34);
  const expectedHighPot = remaining * highPotShare;
  const floorHp = Math.floor(expectedHighPot);
  const highPotCount = Math.min(
    remaining,
    floorHp + (Math.random() < expectedHighPot - floorHp ? 1 : 0),
  );
  const depthCount = Math.max(0, remaining - highPotCount);

  const tiers: YouthTalentTier[] = [
    ...Array<YouthTalentTier>(starterCount).fill('starter_ready'),
    ...Array<YouthTalentTier>(highPotCount).fill('high_potential'),
    ...Array<YouthTalentTier>(depthCount).fill('depth'),
  ];

  // Shuffle so talent tiers are distributed randomly across positions
  for (let i = tiers.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiers[i], tiers[j]] = [tiers[j], tiers[i]];
  }
  return tiers;
}

function getInitialAgeForGroup(ageGroup: YouthAgeGroup): number {
  switch (ageGroup) {
    case 'U15':
      return 14;
    case 'U16':
      return 15;
    case 'U17':
      return 16;
    case 'U18':
      return 17;
    case 'U19':
      return Math.random() < 0.55 ? 18 : 19;
  }
}

function getAgeGroupForAge(age: number): YouthAgeGroup | null {
  if (age <= 14) return 'U15';
  if (age === 15) return 'U16';
  if (age === 16) return 'U17';
  if (age === 17) return 'U18';
  if (age === 18 || age === 19) return 'U19';
  return null;
}

function getYouthLeagueName(ageGroup: YouthAgeGroup, tier: number): string {
  if (tier <= 2) {
    return `${ageGroup} DFB-Nachwuchsliga`;
  }
  if (tier <= 4) {
    return `${ageGroup} Bayernliga`;
  }
  if (tier <= 6) {
    return `${ageGroup} Bezirksoberliga Unterfranken`;
  }
  return `${ageGroup} Kreisliga Würzburg`;
}

const YOUTH_OPPONENT_POOL_PRO = [
  'FC Bayern',
  '1. FC Nürnberg',
  'SpVgg Greuther Fürth',
  'FC Augsburg',
  'TSV 1860 München',
  'SSV Jahn Regensburg',
  'FC Ingolstadt 04',
  'SpVgg Unterhaching',
  'Eintracht Frankfurt',
  'VfB Stuttgart',
  '1. FSV Mainz 05',
  'TSG Hoffenheim',
];

const YOUTH_OPPONENT_POOL_REGIONAL = [
  'Würzburger Kickers',
  'Würzburger FV',
  '1. FC Schweinfurt 05',
  'Viktoria Aschaffenburg',
  'TSV Aubstadt',
  'TSV Karlburg',
  'TSV Großbardorf',
  'FT Schweinfurt',
  'TSV Abtswind',
  'FC Geesdorf',
  'JFG Main-Spessart',
  'SG Randersacker',
];

const YOUTH_OPPONENT_POOL_LOCAL = [
  'JFG Würzburg Nord',
  'JFG Kreis Würzburg Süd',
  'SV Veitshöchheim',
  'TSV Lengfeld',
  'TG Höchberg',
  'SV Heidingsfeld',
  'ASV Rimpar',
  'FV Karlstadt',
  'TSV Rottendorf',
  'SB Versbach',
  'TSV Güntersleben',
  'SG Eisingen/Kist',
];

function getYouthOpponentPool(tier: number): string[] {
  if (tier <= 3) return YOUTH_OPPONENT_POOL_PRO;
  if (tier <= 6) return YOUTH_OPPONENT_POOL_REGIONAL;
  return YOUTH_OPPONENT_POOL_LOCAL;
}

function addAcademyNews(
  state: GameState,
  title: string,
  body: string,
  category: NewsItem['category'] = 'club',
): void {
  state.news.unshift({
    id: makeYouthId('news'),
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

function recalculateSeniorRoles(club: Club): void {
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

export function generateYouthPlayer(
  ageGroup: YouthAgeGroup,
  tier: number,
  youthPitch: number,
  matchday: number,
  origin: YouthPlayerOrigin,
  position?: Position,
  qualityBonus = 0,
  forcedTalentTier?: YouthTalentTier,
): YouthPlayer {
  const clampedTier = clamp(tier, 1, 8);
  const starterAvg = getTierStarterAverage(clampedTier);
  const [minOff, maxOff] = AGE_GROUP_RATING_OFFSET[ageGroup];
  const ageOffset = randInt(minOff, maxOff);
  const ageIdx = YOUTH_AGE_GROUPS.indexOf(ageGroup); // 0 (U15) .. 4 (U19)

  const pitchNorm = clamp(youthPitch, 1, 10);
  // Modest youthPitch bonus: 0 for pitch 1-3, +1 for pitch 4-7, +2 for pitch 8-10
  const pitchMod = pitchNorm >= 8 ? 2 : pitchNorm >= 4 ? 1 : 0;
  // Cap external qualityBonus so scouting/trial bonuses stay modest and never break tier caps
  const cappedQuality = clamp(qualityBonus, -2, 2);
  const talentTier =
    forcedTalentTier ?? rollYouthTalentTier(clampedTier, pitchNorm);

  let rating: number;
  let truePotential: number;

  if (talentTier === 'starter_ready') {
    // Ready for the first-team starting XI by U19 / debut age
    const smallBoost = Math.min(1, Math.floor((pitchMod + Math.max(0, cappedQuality)) / 2));
    const u19Rating = starterAvg + randInt(-1, 2) + smallBoost;
    rating = clamp(u19Rating + ageOffset, 8, Math.min(89, starterAvg + 3));

    const potentialCeil = Math.min(94, starterAvg + 6);
    const rawPotential =
      starterAvg +
      randInt(1, 4) +
      Math.min(2, pitchMod + Math.max(0, cappedQuality));
    truePotential = clamp(
      rawPotential,
      Math.min(potentialCeil, Math.max(rating + 2, starterAvg + 1)),
      potentialCeil,
    );
  } else if (talentTier === 'high_potential') {
    // Current rating noticeably below first-team starter level,
    // but high enough ceiling to become a very good or even the best player of the first team
    const u19Rating =
      starterAvg - randInt(5, 9) + Math.min(1, Math.floor(pitchMod / 2));
    rating = clamp(u19Rating + ageOffset, 8, Math.max(8, starterAvg - 4));

    const starRoll =
      Math.random() < 0.22 + pitchNorm * 0.015 ? randInt(2, 4) : 0;
    const rawPotential =
      starterAvg +
      randInt(2, 6) +
      starRoll +
      Math.min(1, Math.floor((pitchMod + Math.max(0, cappedQuality)) / 2));
    const potentialCeil = Math.min(96, starterAvg + 10);
    truePotential = clamp(
      rawPotential,
      Math.min(potentialCeil, Math.max(rating + 5, starterAvg + 2)),
      potentialCeil,
    );
  } else {
    // Bench / depth tier: both current rating and potential stay clearly below starter average
    const maxDepthPotential = Math.max(11, starterAvg - 2);
    const minDepthPotential = Math.max(10, starterAvg - 8);
    const rawPotential =
      starterAvg - randInt(3, 8) + (pitchMod >= 2 ? 1 : 0);
    truePotential = clamp(rawPotential, minDepthPotential, maxDepthPotential);

    const u19Rating = Math.min(
      truePotential - randInt(1, 3),
      starterAvg - randInt(6, 12),
    );
    rating = clamp(u19Rating + ageOffset, 8, Math.max(8, truePotential - 1));
  }

  const uncertainty = ageIdx <= 1 ? randInt(5, 8) : ageIdx <= 3 ? randInt(3, 6) : randInt(2, 4);
  const potentialMin = clamp(
    truePotential - randInt(1, uncertainty),
    rating,
    truePotential,
  );
  const potentialMax = clamp(
    truePotential + randInt(1, uncertainty),
    truePotential,
    99,
  );

  const pos: Position =
    position ?? pickRandom(['TW', 'ABW', 'MIT', 'STU'] as const);
  const name = `${pickRandom(GERMAN_FIRST_NAMES)} ${pickRandom(GERMAN_LAST_NAMES)}`;

  return {
    id: makeYouthId('yp'),
    name,
    age: getInitialAgeForGroup(ageGroup),
    ageGroup,
    position: pos,
    rating,
    potentialMin,
    potentialMax,
    truePotential,
    personality: rollYouthPersonality(),
    form: randInt(58, 82),
    goals: 0,
    appearances: 0,
    scoutedAtMatchday: matchday,
    origin,
    impatience: 0,
    wantsPromotion: false,
  };
}

export function getYouthTeamAverageRating(team: YouthTeam): number {
  if (team.players.length === 0) return 10;
  const sorted = [...team.players].sort((a, b) => b.rating - a.rating);
  const top = sorted.slice(0, Math.min(11, sorted.length));
  const avg = top.reduce((sum, p) => sum + p.rating, 0) / top.length;
  return Math.round(avg * 10) / 10;
}

function buildYouthLeague(
  ageGroup: YouthAgeGroup,
  userClub: Club,
  tier: number,
  userTeamStrength: number,
): YouthLeague {
  const pool = getYouthOpponentPool(tier).filter(
    (name) => !name.toLowerCase().includes(userClub.shortName.toLowerCase()),
  );
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const opponents = shuffled.slice(0, 9);

  const teams: YouthLeagueTeamRow[] = [
    {
      teamId: `user_${ageGroup}`,
      name: `${userClub.shortName} ${ageGroup}`,
      isUserTeam: true,
      strength: userTeamStrength,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
    },
    ...opponents.map((oppName, idx) => ({
      teamId: `opp_${ageGroup}_${idx + 1}`,
      name: `${oppName} ${ageGroup}`,
      isUserTeam: false,
      strength: clamp(Math.round(userTeamStrength + randInt(-6, 6)), 8, 85),
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
    })),
  ];

  return {
    ageGroup,
    name: getYouthLeagueName(ageGroup, tier),
    teams,
    lastResult: null,
  };
}

function sortYouthStandings(teams: YouthLeagueTeamRow[]): void {
  teams.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.name.localeCompare(b.name, 'de');
  });
}

function generateInitialYouthSquad(
  ageGroup: YouthAgeGroup,
  tier: number,
  youthPitch: number,
): YouthPlayer[] {
  const template: Position[] = [
    'TW',
    'ABW',
    'ABW',
    'ABW',
    'MIT',
    'MIT',
    'MIT',
    'STU',
    'STU',
  ];
  const cohortTiers = buildCohortTalentTiers(template.length, tier, youthPitch);
  return template.map((pos, idx) =>
    generateYouthPlayer(
      ageGroup,
      tier,
      youthPitch,
      1,
      'akademie',
      pos,
      0,
      cohortTiers[idx],
    ),
  );
}

export function createInitialYouthAcademy(
  userClub: Club,
  leagueTier: number,
): YouthAcademyState {
  const teams = {} as Record<YouthAgeGroup, YouthTeam>;

  for (const ageGroup of YOUTH_AGE_GROUPS) {
    const players = generateInitialYouthSquad(
      ageGroup,
      leagueTier,
      userClub.facilities.youthPitch,
    );
    const avgStrength =
      players.reduce((sum, p) => sum + p.rating, 0) / Math.max(1, players.length);
    teams[ageGroup] = {
      ageGroup,
      players,
      league: buildYouthLeague(ageGroup, userClub, leagueTier, Math.round(avgStrength)),
    };
  }

  return {
    teams,
    activeScouting: null,
    scoutedProspects: [],
    trialDayCandidates: [],
    trialDaysUsedThisSeason: 0,
    lastTrialDayMatchday: null,
    promotedCount: 0,
    graduatedLastSeason: [],
  };
}

/**
 * Returns the authentic German DFB / BFV debut age rules for a given league tier (1–8).
 */
export function getLeagueDebutRule(tier: number): LeagueDebutRule {
  const clampedTier = clamp(tier, 1, 8);
  if (clampedTier <= 3) {
    return {
      tier: clampedTier,
      minAgeDirect: 16,
      minAgeSpecial: null,
      regulationName: 'DFB-Spielordnung (§ 11a)',
      summary: 'Debüt ab 16 Jahren erlaubt (DFB § 11a)',
      specialNote: 'Unter 16 Jahren (U15/U16) kein Einsatz im Profibereich zulässig.',
    };
  }
  if (clampedTier <= 5) {
    return {
      tier: clampedTier,
      minAgeDirect: 18,
      minAgeSpecial: 17,
      regulationName: 'BFV-/DFB-Spielordnung',
      summary: 'Regulär ab 18 Jahren · ab 17 Jahren mit A-Junioren-Freigabe (U19-Status)',
      specialNote: 'Unter 17 Jahren (U15/U16) ist ein Einsatz im Herrenbereich nicht zulässig.',
    };
  }
  return {
    tier: clampedTier,
    minAgeDirect: 18,
    minAgeSpecial: 17,
    regulationName: 'BFV-Spielordnung (Herrenbereich)',
    summary: 'Regulär ab 18 Jahren · ab 17 Jahren mit BFV-Herren-Spielberechtigung',
    specialNote: 'Unter 17 Jahren (U15/U16) ist ein Einsatz im Herrenbereich nicht zulässig.',
  };
}

/**
 * Checks whether a youth player is allowed to debut in the first team according to the league's rules.
 */
export function canYouthPlayerDebut(
  player: YouthPlayer,
  tier: number,
): { eligible: boolean; reason: string; ruleSummary: string } {
  const rule = getLeagueDebutRule(tier);

  if (player.age >= rule.minAgeDirect) {
    if (tier <= 3) {
      return {
        eligible: true,
        reason: `Spielberechtigt nach ${rule.regulationName} (${player.age} Jahre, Mindestalter 16 Jahre erfüllt).`,
        ruleSummary: rule.summary,
      };
    }
    return {
      eligible: true,
      reason: `Volljährig (${player.age} Jahre) – regulär für die 1. Mannschaft spielberechtigt.`,
      ruleSummary: rule.summary,
    };
  }

  if (rule.minAgeSpecial !== null && player.age >= rule.minAgeSpecial) {
    if (tier <= 5) {
      return {
        eligible: true,
        reason: `Spielberechtigt mit A-Junioren-Freigabe (${player.age} Jahre / älterer A-Junioren-Jahrgang).`,
        ruleSummary: rule.summary,
      };
    }
    return {
      eligible: true,
      reason: `Spielberechtigt mit BFV-Herren-Spielberechtigung (${player.age} Jahre, A-Junioren-Ausnahmeregelung).`,
      ruleSummary: rule.summary,
    };
  }

  if (tier <= 3) {
    return {
      eligible: false,
      reason: `Noch zu jung (${player.age} Jahre): In der 1.–3. Liga ist ein Debüt erst ab 16 Jahren zulässig (DFB § 11a).`,
      ruleSummary: rule.summary,
    };
  }

  return {
    eligible: false,
    reason: `Noch zu jung (${player.age} Jahre): Unter 17 Jahren (${player.ageGroup}) ist ein Einsatz im Herrenbereich laut BFV-Spielordnung nicht zulässig.`,
    ruleSummary: rule.summary,
  };
}

export function promoteYouthPlayerToFirstTeam(
  state: GameState,
  youthPlayerId: string,
): { state: GameState; error?: string; playerName?: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  if (!userClub || !userLeague) {
    return { state, error: 'Verein oder Liga nicht gefunden.' };
  }

  let foundGroup: YouthAgeGroup | null = null;
  let foundPlayer: YouthPlayer | null = null;

  for (const ageGroup of YOUTH_AGE_GROUPS) {
    const team = state.youthAcademy.teams[ageGroup];
    const match = team.players.find((p) => p.id === youthPlayerId);
    if (match) {
      foundGroup = ageGroup;
      foundPlayer = match;
      break;
    }
  }

  if (!foundPlayer || !foundGroup) {
    return { state, error: 'Jugendspieler wurde nicht gefunden.' };
  }

  const eligibility = canYouthPlayerDebut(foundPlayer, userLeague.tier);
  if (!eligibility.eligible) {
    return { state, error: eligibility.reason };
  }

  const next = structuredClone(state);
  const nextClub = next.clubs[next.userClubId];
  const nextTeam = next.youthAcademy.teams[foundGroup];

  nextTeam.players = nextTeam.players.filter((p) => p.id !== youthPlayerId);

  const promotedPlayer: Player = {
    id: makeYouthId('pl'),
    name: foundPlayer.name,
    age: foundPlayer.age,
    position: foundPlayer.position,
    rating: foundPlayer.rating,
    potentialMin: foundPlayer.potentialMin,
    potentialMax: foundPlayer.potentialMax,
    truePotential: foundPlayer.truePotential,
    loyalty: randInt(58, 76),
    personality: foundPlayer.personality,
    form: clamp(foundPlayer.form + 4, 40, 99),
    appearances: 0,
    starts: 0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    playingTimeRole: 'Rotation',
    joinedSeason: next.season,
    stamina: 92,
    morale: 85,
    unhappyWeeks: 0,
    wantsToLeave: false,
  };

  nextClub.players.push(promotedPlayer);
  recalculateSeniorRoles(nextClub);
  nextClub.teamMood = clamp(nextClub.teamMood + 1, 15, 98);
  next.youthAcademy.promotedCount += 1;

  addAcademyNews(
    next,
    `Eigengewächs hochgezogen: ${promotedPlayer.name} (${foundGroup})`,
    `${promotedPlayer.name} (${promotedPlayer.position}, ${promotedPlayer.age} J., Stärke ${promotedPlayer.rating}) rückt aus der ${foundGroup} in die 1. Mannschaft von ${nextClub.name} auf! ${eligibility.reason}`,
    'club',
  );

  return { state: next, playerName: promotedPlayer.name };
}

export function getYouthScoutingCost(tier: number): number {
  const costs: Record<number, number> = {
    1: 75_000,
    2: 35_000,
    3: 12_000,
    4: 3_500,
    5: 1_000,
    6: 600,
    7: 350,
    8: 200,
  };
  return costs[clamp(tier, 1, 8)] ?? 200;
}

export function startYouthScouting(
  state: GameState,
  focus: YouthScoutFocus,
  targetGroup: YouthAgeGroup | 'ALL',
): { state: GameState; error?: string; message?: string } {
  if (state.phase === 'season_end') {
    return {
      state,
      error: 'Am Saisonende kann kein neuer Scouting-Auftrag gestartet werden.',
    };
  }

  if (state.youthAcademy.activeScouting) {
    return {
      state,
      error: `Es läuft bereits ein Scouting-Auftrag (fertig ab Spieltag ${state.youthAcademy.activeScouting.completesAtMatchday}).`,
    };
  }

  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const cost = getYouthScoutingCost(userLeague.tier);

  if (userClub.cash < cost) {
    return {
      state,
      error: `Nicht genug Geld in der Vereinskasse (benötigt: ${cost.toLocaleString('de-DE')} €).`,
    };
  }

  const next = structuredClone(state);
  const nextClub = next.clubs[next.userClubId];
  nextClub.cash = Math.max(0, nextClub.cash - cost);

  const completesAt = next.matchday + YOUTH_SCOUTING_DURATION_MATCHDAYS;
  next.youthAcademy.activeScouting = {
    id: makeYouthId('scout'),
    focus,
    targetGroup,
    startedMatchday: next.matchday,
    completesAtMatchday: completesAt,
    cost,
  };

  const focusLabel = focus === 'ALL' ? 'alle Positionen' : `Position ${focus}`;
  const groupLabel = targetGroup === 'ALL' ? 'alle Altersklassen' : targetGroup;

  addAcademyNews(
    next,
    `Jugendscouting gestartet (${groupLabel})`,
    `Dein Jugendscout sucht in der Region nach Talenten (${focusLabel}, ${groupLabel}). Ergebnisse treffen in ${YOUTH_SCOUTING_DURATION_MATCHDAYS} Spieltagen ein (Kosten: ${cost.toLocaleString('de-DE')} €).`,
    'recruiting',
  );

  return {
    state: next,
    message: `Scouting gestartet (${groupLabel}, ${focusLabel}). Bericht folgt ab Spieltag ${completesAt}.`,
  };
}

export function signYouthProspect(
  state: GameState,
  prospectId: string,
): { state: GameState; error?: string; playerName?: string } {
  const prospect = state.youthAcademy.scoutedProspects.find(
    (p) => p.id === prospectId,
  );
  if (!prospect) {
    return { state, error: 'Talent nicht mehr in der Scouting-Liste.' };
  }

  const next = structuredClone(state);
  next.youthAcademy.scoutedProspects = next.youthAcademy.scoutedProspects.filter(
    (p) => p.id !== prospectId,
  );
  next.youthAcademy.teams[prospect.ageGroup].players.push(prospect);

  addAcademyNews(
    next,
    `Jugendtalent verpflichtet: ${prospect.name} (${prospect.ageGroup})`,
    `${prospect.name} (${prospect.position}, ${prospect.age} J., Stärke ${prospect.rating}) verstärkt ab sofort die ${prospect.ageGroup}-Mannschaft.`,
    'recruiting',
  );

  return { state: next, playerName: prospect.name };
}

export function dismissYouthProspect(
  state: GameState,
  prospectId: string,
): GameState {
  const next = structuredClone(state);
  next.youthAcademy.scoutedProspects = next.youthAcademy.scoutedProspects.filter(
    (p) => p.id !== prospectId,
  );
  return next;
}

export function getTrialDayCost(tier: number): number {
  const costs: Record<number, number> = {
    1: 95_000,
    2: 45_000,
    3: 18_000,
    4: 5_000,
    5: 1_500,
    6: 800,
    7: 450,
    8: 250,
  };
  return costs[clamp(tier, 1, 8)] ?? 250;
}

export function canOrganizeTrialDay(state: GameState): {
  allowed: boolean;
  reason?: string;
  cost: number;
  remainingThisSeason: number;
  cooldownRemaining: number;
} {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const cost = getTrialDayCost(userLeague.tier);
  const used = state.youthAcademy.trialDaysUsedThisSeason;
  const remainingThisSeason = Math.max(0, MAX_TRIAL_DAYS_PER_SEASON - used);

  const lastMd = state.youthAcademy.lastTrialDayMatchday;
  const cooldownRemaining =
    lastMd !== null
      ? Math.max(0, lastMd + TRIAL_DAY_COOLDOWN_MATCHDAYS - state.matchday)
      : 0;

  if (state.phase === 'season_end') {
    return {
      allowed: false,
      reason: 'Am Saisonende kann kein Sichtungstag veranstaltet werden.',
      cost,
      remainingThisSeason,
      cooldownRemaining,
    };
  }

  if (remainingThisSeason <= 0) {
    return {
      allowed: false,
      reason: `Maximal ${MAX_TRIAL_DAYS_PER_SEASON} Sichtungstage pro Saison möglich.`,
      cost,
      remainingThisSeason,
      cooldownRemaining,
    };
  }

  if (cooldownRemaining > 0) {
    return {
      allowed: false,
      reason: `Nächster Sichtungstag erst wieder in ${cooldownRemaining} Spieltagen möglich.`,
      cost,
      remainingThisSeason,
      cooldownRemaining,
    };
  }

  if (userClub.cash < cost) {
    return {
      allowed: false,
      reason: `Nicht genug Geld in der Vereinskasse (benötigt: ${cost.toLocaleString('de-DE')} €).`,
      cost,
      remainingThisSeason,
      cooldownRemaining,
    };
  }

  return {
    allowed: true,
    cost,
    remainingThisSeason,
    cooldownRemaining: 0,
  };
}

export function organizeTrialDay(
  state: GameState,
): { state: GameState; error?: string; message?: string } {
  const check = canOrganizeTrialDay(state);
  if (!check.allowed) {
    return { state, error: check.reason };
  }

  const next = structuredClone(state);
  const userClub = next.clubs[next.userClubId];
  const userLeague = next.leagues[userClub.leagueId];

  userClub.cash = Math.max(0, userClub.cash - check.cost);
  next.youthAcademy.trialDaysUsedThisSeason += 1;
  next.youthAcademy.lastTrialDayMatchday = next.matchday;

  const count = randInt(4, 6);
  const eligibleGroups: YouthAgeGroup[] = ['U15', 'U16', 'U17', 'U18'];
  const highPotEdge =
    userClub.reputation >= 60 ? 0.03 : userClub.reputation >= 30 ? 0.015 : 0;
  const maxQualityBonus =
    userClub.reputation >= 60 || userClub.facilities.youthPitch >= 7 ? 1 : 0;

  const candidates: YouthPlayer[] = [];
  let starterReadyInBatch = 0;
  for (let i = 0; i < count; i++) {
    const group = pickRandom(eligibleGroups);
    let talentTier = rollYouthTalentTier(
      userLeague.tier,
      userClub.facilities.youthPitch,
      highPotEdge,
    );
    if (talentTier === 'starter_ready') {
      if (starterReadyInBatch >= 1) {
        talentTier = Math.random() < 0.3 ? 'high_potential' : 'depth';
      } else {
        starterReadyInBatch += 1;
      }
    }
    const qualityBonus = randInt(0, maxQualityBonus);
    candidates.push(
      generateYouthPlayer(
        group,
        userLeague.tier,
        userClub.facilities.youthPitch,
        next.matchday,
        'sichtungstag',
        undefined,
        qualityBonus,
        talentTier,
      ),
    );
  }

  next.youthAcademy.trialDayCandidates = candidates;

  addAcademyNews(
    next,
    `Sichtungstag am ${userClub.stadiumName}: ${count} Talente entdeckt!`,
    `${count} Nachwuchsspieler (U15–U18) haben sich beim Sichtungstag empfohlen (Kosten: ${check.cost.toLocaleString('de-DE')} €). Du kannst sie jetzt in der Jugendakademie aufnehmen.`,
    'recruiting',
  );

  return {
    state: next,
    message: `Sichtungstag erfolgreich! ${count} Talente stehen zur Aufnahme bereit.`,
  };
}

export function acceptTrialDayPlayer(
  state: GameState,
  candidateId: string,
): { state: GameState; error?: string; playerName?: string } {
  const candidate = state.youthAcademy.trialDayCandidates.find(
    (c) => c.id === candidateId,
  );
  if (!candidate) {
    return { state, error: 'Spieler ist nicht mehr auf der Sichtungstag-Liste.' };
  }

  const next = structuredClone(state);
  next.youthAcademy.trialDayCandidates =
    next.youthAcademy.trialDayCandidates.filter((c) => c.id !== candidateId);
  next.youthAcademy.teams[candidate.ageGroup].players.push(candidate);

  addAcademyNews(
    next,
    `Sichtungstag-Talent aufgenommen: ${candidate.name} (${candidate.ageGroup})`,
    `${candidate.name} (${candidate.position}, ${candidate.age} J., Stärke ${candidate.rating}) wechselt nach starkem Vorspielen in deine ${candidate.ageGroup}.`,
    'recruiting',
  );

  return { state: next, playerName: candidate.name };
}

export function declineTrialDayPlayer(
  state: GameState,
  candidateId: string,
): GameState {
  const next = structuredClone(state);
  next.youthAcademy.trialDayCandidates =
    next.youthAcademy.trialDayCandidates.filter((c) => c.id !== candidateId);
  return next;
}

function pickYouthScorer(players: YouthPlayer[]): YouthPlayer | null {
  const outfield = players.filter((p) => p.position !== 'TW');
  const pool = outfield.length > 0 ? outfield : players;
  if (pool.length === 0) return null;

  const weights = pool.map((p) => {
    const posWeight =
      p.position === 'STU' ? 5.0 : p.position === 'MIT' ? 2.5 : p.position === 'ABW' ? 0.8 : 0.1;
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

function simulateYouthLeagueRound(
  team: YouthTeam,
  matchday: number,
  youthPitch: number,
  tier: number,
): void {
  const league = team.league;
  const rows = league.teams;
  if (rows.length < 2) return;

  // Refresh user team strength dynamically from current youth squad
  const userRow = rows.find((r) => r.isUserTeam);
  if (userRow) {
    userRow.strength = Math.round(getYouthTeamAverageRating(team));
  }

  // Pair all 10 teams randomly for this matchday
  const indices = rows.map((_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  for (let i = 0; i + 1 < indices.length; i += 2) {
    const home = rows[indices[i]];
    const away = rows[indices[i + 1]];

    const diff = home.strength + 2 - away.strength + (Math.random() - 0.5) * 10;
    const homeLambda = clamp(1.5 + diff * 0.055, 0.3, 4.5);
    const awayLambda = clamp(1.25 - diff * 0.05, 0.25, 4.2);

    const homeGoals = samplePoisson(homeLambda, 7);
    const awayGoals = samplePoisson(awayLambda, 7);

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
    } else if (awayGoals > homeGoals) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }

    if (home.isUserTeam || away.isUserTeam) {
      const isHome = home.isUserTeam;
      const userGoals = isHome ? homeGoals : awayGoals;
      const opponentGoals = isHome ? awayGoals : homeGoals;
      const opponentName = isHome ? away.name : home.name;

      // Select match participants (up to 11 + 3 subs)
      const sortedSquad = [...team.players].sort((a, b) => b.rating - a.rating);
      const participants = sortedSquad.slice(0, Math.min(14, sortedSquad.length));
      const won = userGoals > opponentGoals;
      const drawn = userGoals === opponentGoals;

      for (const p of participants) {
        p.appearances += 1;
        const formDelta = won ? randInt(1, 3) : drawn ? randInt(-1, 2) : randInt(-3, 0);
        p.form = clamp(p.form + formDelta, 35, 99);
      }

      const scorers: string[] = [];
      for (let g = 0; g < userGoals; g++) {
        const scorer = pickYouthScorer(participants);
        if (scorer) {
          scorer.goals += 1;
          scorer.form = clamp(scorer.form + randInt(2, 4), 35, 99);
          scorers.push(scorer.name);
        }
      }

      league.lastResult = {
        matchday,
        opponentName,
        isHome,
        userGoals,
        opponentGoals,
        scorers,
      };
    }
  }

  sortYouthStandings(rows);

  // In-season player development based on youthPitch, appearances, and potential headroom
  const teamAvgRating = getYouthTeamAverageRating(team);
  const devBaseChance = 0.025 + youthPitch * 0.006;
  for (const p of team.players) {
    if (p.rating >= p.truePotential) continue;
    const playFactor = p.appearances > 0 ? 1.1 : 0.4;
    const headroomFactor = p.truePotential - p.rating >= 10 ? 1.15 : 0.8;
    const challengeFactor = isYouthPlayerOutgrowingLeague(p, tier, teamAvgRating)
      ? 0.18
      : 1.0;
    if (Math.random() < devBaseChance * playFactor * headroomFactor * challengeFactor) {
      p.rating = clamp(p.rating + 1, 8, p.truePotential);
      p.potentialMin = Math.max(p.potentialMin, p.rating);
    }
  }
}

/**
 * Simulates one matchday for all 5 youth teams and resolves completed youth scouting assignments.
 * Mutates the already-cloned state inside advanceMatchday.
 */
export function simulateYouthMatchday(state: GameState, matchday: number): void {
  const academy = state.youthAcademy;
  if (!academy) return;

  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  if (!userClub || !userLeague) return;

  for (const ageGroup of YOUTH_AGE_GROUPS) {
    const team = academy.teams[ageGroup];
    if (team) {
      simulateYouthLeagueRound(
        team,
        matchday,
        userClub.facilities.youthPitch,
        userLeague.tier,
      );
    }
  }

  // Check if active youth scouting completes as we advance to the next matchday
  const scouting = academy.activeScouting;
  if (scouting && matchday + 1 >= scouting.completesAtMatchday) {
    const count = randInt(2, 3);
    const prospects: YouthPlayer[] = [];
    const maxQualityBonus = userClub.facilities.youthPitch >= 7 ? 1 : 0;
    let starterReadyInBatch = 0;

    for (let i = 0; i < count; i++) {
      const group: YouthAgeGroup =
        scouting.targetGroup === 'ALL'
          ? pickRandom(YOUTH_AGE_GROUPS)
          : scouting.targetGroup;
      const pos: Position | undefined =
        scouting.focus === 'ALL' ? undefined : scouting.focus;

      let talentTier = rollYouthTalentTier(
        userLeague.tier,
        userClub.facilities.youthPitch,
        0.04,
      );
      if (talentTier === 'starter_ready') {
        if (starterReadyInBatch >= 1) {
          talentTier = Math.random() < 0.35 ? 'high_potential' : 'depth';
        } else {
          starterReadyInBatch += 1;
        }
      }

      prospects.push(
        generateYouthPlayer(
          group,
          userLeague.tier,
          userClub.facilities.youthPitch,
          matchday,
          'scouting',
          pos,
          randInt(0, maxQualityBonus),
          talentTier,
        ),
      );
    }

    academy.scoutedProspects = [...prospects, ...academy.scoutedProspects].slice(0, 8);
    academy.activeScouting = null;

    const names = prospects.map((p) => `${p.name} (${p.ageGroup}, ${p.position})`).join(', ');
    addAcademyNews(
      state,
      `Jugendscout meldet ${count} neue Talente!`,
      `Dein Scouting-Auftrag ist abgeschlossen. Entdeckt wurden: ${names}. Schau in der Jugendakademie vorbei!`,
      'recruiting',
    );
  }

  // Warn 2 matchdays before season end if 19-year-old U19 players are about to age out
  if (matchday === state.maxMatchdays - 2) {
    const agingOut = academy.teams.U19.players.filter((p) => p.age >= 19);
    if (agingOut.length > 0) {
      const names = agingOut.map((p) => p.name).join(', ');
      addAcademyNews(
        state,
        `Hinweis: ${agingOut.length} U19-Spieler vor Altersgrenze`,
        `Am Saisonende verlassen ${names} altersbedingt die U19. Ziehe sie jetzt in die 1. Mannschaft hoch, wenn du sie behalten möchtest!`,
        'club',
      );
    }
  }
}

/**
 * Transitions the entire youth academy into the new season:
 * - Ages players by +1 year and moves them up U15 -> U16 -> U17 -> U18 -> U19
 * - Players over 19 leave the academy (recorded in graduatedLastSeason + news)
 * - Refills U15 with new 14-year-olds and tops up thin squads
 * - Resets youth leagues, scouting, and trial day counters
 */
export function advanceYouthAcademyForNewSeason(
  state: GameState,
): void {
  const academy = state.youthAcademy;
  if (!academy) return;

  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  if (!userClub || !userLeague) return;

  const tier = userLeague.tier;
  const youthPitch = userClub.facilities.youthPitch;

  const nextRosters: Record<YouthAgeGroup, YouthPlayer[]> = {
    U15: [],
    U16: [],
    U17: [],
    U18: [],
    U19: [],
  };

  const graduatedNames: string[] = [];

  for (const ageGroup of YOUTH_AGE_GROUPS) {
    const team = academy.teams[ageGroup];
    if (!team) continue;

    const teamAvgRating = getYouthTeamAverageRating(team);

    for (const p of team.players) {
      const outgrowing = isYouthPlayerOutgrowingLeague(p, tier, teamAvgRating);
      p.age += 1;

      if (p.age > 19) {
        graduatedNames.push(`${p.name} (${p.position}, St. ${p.rating})`);
        continue;
      }

      // End-of-season development bump
      if (p.rating < p.truePotential) {
        let gain: number;
        if (outgrowing) {
          // Stagnates in the youth league: usually 0, at most a rare +1 if playing regularly
          const rareChance = p.appearances >= 12 ? 0.18 : 0.06;
          gain = Math.random() < rareChance ? 1 : 0;
        } else {
          const playFactor = p.appearances >= 12 ? 1.0 : p.appearances >= 5 ? 0.7 : 0.4;
          gain = Math.round(
            (randInt(1, 2) + youthPitch * 0.12) * playFactor,
          );
        }
        p.rating = clamp(p.rating + Math.max(0, gain), 8, p.truePotential);
        p.potentialMin = Math.max(p.potentialMin, p.rating);
      }

      const nextGroup = getAgeGroupForAge(p.age);
      if (!nextGroup) {
        graduatedNames.push(`${p.name} (${p.position}, St. ${p.rating})`);
        continue;
      }

      p.ageGroup = nextGroup;
      p.appearances = 0;
      p.goals = 0;
      p.form = randInt(58, 80);

      nextRosters[nextGroup].push(p);
    }
  }

  // Fresh U15 intake (at least 9 players) using balanced cohort talent distribution
  const u15Template: Position[] = [
    'TW',
    'ABW',
    'ABW',
    'ABW',
    'MIT',
    'MIT',
    'MIT',
    'STU',
    'STU',
  ];
  const neededU15 = Math.min(
    u15Template.length,
    Math.max(0, 10 - nextRosters.U15.length),
  );
  const effectiveU15Pitch = Math.min(
    10,
    youthPitch + (userClub.finances?.schoolYouthBonus ? 1 : 0),
  );
  const u15CohortTiers = buildCohortTalentTiers(neededU15, tier, effectiveU15Pitch);
  for (let i = 0; i < neededU15; i++) {
    nextRosters.U15.push(
      generateYouthPlayer(
        'U15',
        tier,
        effectiveU15Pitch,
        1,
        'akademie',
        u15Template[i],
        0,
        u15CohortTiers[i],
      ),
    );
  }

  // Ensure every age group has a playable squad (at least 7 players and 1 TW)
  // Emergency fill-ins are generated as bench/depth players so thinning a squad cannot farm stars
  for (const ageGroup of YOUTH_AGE_GROUPS) {
    const roster = nextRosters[ageGroup];
    if (!roster.some((p) => p.position === 'TW')) {
      roster.push(
        generateYouthPlayer(
          ageGroup,
          tier,
          youthPitch,
          1,
          'akademie',
          'TW',
          0,
          'depth',
        ),
      );
    }
    while (roster.length < 7) {
      roster.push(
        generateYouthPlayer(
          ageGroup,
          tier,
          youthPitch,
          1,
          'akademie',
          undefined,
          0,
          'depth',
        ),
      );
    }
  }

  // Rebuild all 5 teams with fresh leagues
  for (const ageGroup of YOUTH_AGE_GROUPS) {
    const players = nextRosters[ageGroup];
    const avgStrength =
      players.reduce((sum, p) => sum + p.rating, 0) / Math.max(1, players.length);
    academy.teams[ageGroup] = {
      ageGroup,
      players,
      league: buildYouthLeague(ageGroup, userClub, tier, Math.round(avgStrength)),
    };
  }

  academy.graduatedLastSeason = graduatedNames;
  academy.activeScouting = null;
  academy.scoutedProspects = [];
  academy.trialDayCandidates = [];
  academy.trialDaysUsedThisSeason = 0;
  academy.lastTrialDayMatchday = null;

  if (graduatedNames.length > 0) {
    addAcademyNews(
      state,
      `Jugend-Jahrgangswechsel: ${graduatedNames.length} Abgänge aus der U19`,
      `Die neuen Jahrgänge sind aufgerückt und eine frische U15 startet in die Saison. Altersbedingt verlassen die Jugend: ${graduatedNames.join(', ')}.`,
      'club',
    );
  }
}

/**
 * Evaluates youth players who feel ready for first-team football.
 * If kept in the youth academy for too long without promotion, they become impatient
 * and can be poached by rival clubs.
 * Mutates the already-cloned state inside advanceWeek.
 */
export interface YouthDepartureCheckResult {
  departures: PlayerDeparture[];
  newlyImpatient: {
    playerName: string;
    ageGroup: YouthAgeGroup;
    rating: number;
  }[];
}

export function evaluateYouthDepartures(
  state: GameState,
  isTransferWindowOpen: boolean,
): YouthDepartureCheckResult {
  const academy = state.youthAcademy;
  if (!academy) return { departures: [], newlyImpatient: [] };

  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) return { departures: [], newlyImpatient: [] };

  const tier = userLeague.tier;
  const starterAvg = getTierStarterAverage(tier);

  // Determine the 11th-strongest senior player's rating as a realistic benchmark
  const sortedSeniorRatings = userClub.players
    .map((p) => p.rating)
    .sort((a, b) => b - a);
  const senior11thRating =
    sortedSeniorRatings[Math.min(10, Math.max(0, sortedSeniorRatings.length - 1))] ??
    starterAvg;

  // Potential rival destination clubs (same tier or 1 tier higher)
  const rivalClubs = Object.values(state.clubs).filter((c) => {
    if (c.id === userClub.id) return false;
    const cTier = state.leagues[c.leagueId]?.tier ?? 8;
    return cTier <= tier && cTier >= Math.max(1, tier - 1) && c.players.length < 24;
  });

  const departures: PlayerDeparture[] = [];
  const newlyImpatient: YouthDepartureCheckResult['newlyImpatient'] = [];

  for (const ageGroup of YOUTH_AGE_GROUPS) {
    const team = academy.teams[ageGroup];
    if (!team || team.players.length === 0) continue;

    const teamAvgRating = getYouthTeamAverageRating(team);
    const remaining: YouthPlayer[] = [];
    let currentTeamSize = team.players.length;

    for (const p of team.players) {
      const eligibility = canYouthPlayerDebut(p, tier);
      const outgrowing = isYouthPlayerOutgrowingLeague(p, tier, teamAvgRating);
      const feelsReady =
        eligibility.eligible &&
        (outgrowing ||
          p.rating >= senior11thRating - 2 ||
          (p.age >= 19 && p.rating >= senior11thRating - 4));

      let impatience = p.impatience ?? 0;

      if (feelsReady) {
        let gain = randInt(3, 6);
        if (p.rating >= starterAvg) gain += 2;
        if (p.age >= 19) gain += 1;
        if (p.personality === 'Egoist' || p.personality === 'Systemsprenger') {
          gain += 2;
        } else if (p.personality === 'Lokalpatriot' || p.personality === 'Teamplayer') {
          gain -= 1;
        }
        impatience = clamp(impatience + Math.max(2, gain), 0, 100);
      } else {
        impatience = Math.max(0, impatience - 3);
      }

      const wasWantsPromotion = Boolean(p.wantsPromotion);
      p.impatience = impatience;
      p.wantsPromotion = feelsReady && impatience >= 50;

      if (!wasWantsPromotion && p.wantsPromotion) {
        newlyImpatient.push({
          playerName: p.name,
          ageGroup,
          rating: p.rating,
        });
      }

      // Keep at least 6 players in a youth team
      const canLeave =
        feelsReady &&
        impatience >= 80 &&
        currentTeamSize > 6 &&
        departures.length < 1;

      if (canLeave) {
        const baseChance = isTransferWindowOpen ? 0.16 : 0.05;
        const extraChance = ((impatience - 80) / 20) * 0.12;
        const leaveChance = clamp(baseChance + extraChance, 0.05, 0.28);

        if (Math.random() < leaveChance) {
          currentTeamSize -= 1;
          const destClub =
            rivalClubs.length > 0
              ? rivalClubs[Math.floor(Math.random() * rivalClubs.length)]
              : null;
          const destName = destClub ? destClub.name : 'ein regionaler Konkurrent';

          if (destClub) {
            const transferredPlayer: Player = {
              id: makeYouthId('pl'),
              name: p.name,
              age: p.age,
              position: p.position,
              rating: p.rating,
              potentialMin: p.potentialMin,
              potentialMax: p.potentialMax,
              truePotential: p.truePotential,
              loyalty: randInt(40, 70),
              personality: p.personality,
              form: clamp(p.form, 45, 90),
              stamina: 90,
              morale: 78,
              unhappyWeeks: 0,
              wantsToLeave: false,
              appearances: 0,
              starts: 0,
              minutesPlayed: 0,
              goals: 0,
              assists: 0,
              yellowCards: 0,
              redCards: 0,
              playingTimeRole: 'Rotation',
              joinedSeason: state.season,
            };
            destClub.players.push(transferredPlayer);
            recalculateSeniorRoles(destClub);
          }

          const reason = `Wartete zu lange auf Beförderung aus der ${ageGroup}`;
          departures.push({
            playerId: p.id,
            playerName: p.name,
            position: p.position,
            rating: p.rating,
            isYouth: true,
            ageGroup,
            destinationClubName: destName,
            reason,
          });

          addAcademyNews(
            state,
            `Jugendtalent abgeworben: ${p.name} (${ageGroup}) geht!`,
            `${p.name} (${p.position}, ${p.age} J., Stärke ${p.rating}) sah sich bereit für die 1. Mannschaft, wurde aber nicht hochgezogen und wechselt nun zu ${destName}.`,
            'club',
          );
          continue;
        }
      }

      remaining.push(p);
    }

    team.players = remaining;
  }

  return { departures, newlyImpatient };
}
