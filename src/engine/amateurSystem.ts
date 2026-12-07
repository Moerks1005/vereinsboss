import type {
  Club,
  Facilities,
  FacilityKey,
  GameState,
  NewsItem,
  PendingTransfer,
  Player,
  PlayerPersonality,
  RecruitFactor,
  RecruitTalkResult,
} from './types';
import { getTransferWindowStatus } from './calendar.ts';
import {
  evaluateWageOfferBonus,
  getExpectedMonthlyWage,
  hasContractsForTier,
} from './contracts.ts';
import {
  applySigningEvaluationPhase,
  getPerceivedPlayerRating,
} from './scouting.ts';

export const PERSONALITY_META: Record<
  PlayerPersonality,
  { label: string; shortDesc: string; moodTone: 'positive' | 'mixed' | 'risk' }
> = {
  Teamplayer: {
    label: 'Teamplayer',
    shortDesc: 'Stärkt den Zusammenhalt und hält die Kabine ruhig.',
    moodTone: 'positive',
  },
  Anführer: {
    label: 'Anführer',
    shortDesc: 'Geht voran und fängt die Truppe in Krisen auf.',
    moodTone: 'positive',
  },
  Lokalpatriot: {
    label: 'Lokalpatriot',
    shortDesc: 'Identifiziert sich mit dem Ort – gut fürs Klima, hohe Treue.',
    moodTone: 'positive',
  },
  Trainingsweltmeister: {
    label: 'Trainingsweltmeister',
    shortDesc: 'Immer voll da, reißt andere im Training mit.',
    moodTone: 'positive',
  },
  Spaßvogel: {
    label: 'Spaßvogel',
    shortDesc: 'Hebt die Stimmung, kann aber mit Scherzen zu weit gehen.',
    moodTone: 'mixed',
  },
  Egoist: {
    label: 'Egoist',
    shortDesc: 'Stark am Ball, aber unbeliebt – Risiko für schlechte Stimmung.',
    moodTone: 'risk',
  },
  Systemsprenger: {
    label: 'Systemsprenger',
    shortDesc: 'Unberechenbar – hohes Risiko für Kabinen-Eklats.',
    moodTone: 'risk',
  },
};

export const FACILITY_META: Record<
  FacilityKey,
  { label: string; description: string; baseCost: number; effectText: string }
> = {
  pitch: {
    label: 'Rasenplatz',
    description:
      'Gepflegter Rasen statt holprigem Ascheplatz – verbessert die Platzqualität, senkt das Verletzungsrisiko und zieht Fußballer an.',
    baseCost: 1400,
    effectText: 'Platzqualität, weniger Verletzungsrisiko, zieht Fußballer an',
  },
  floodlights: {
    label: 'Flutlichtanlage',
    description:
      'Helle Masten für Abendtraining in der dunklen Jahreszeit und stimmungsvolle Freitagabend-Flutlichtspiele.',
    baseCost: 1900,
    effectText: 'Abendtraining & Freitagabend-Flutlichtspiele',
  },
  dressingRooms: {
    label: 'Kabinen & Duschen',
    description:
      'Warmes Wasser, saubere Duschen und moderne Umkleiden – ein wichtiges Argument für neue Spieler.',
    baseCost: 1200,
    effectText: 'Warmes Wasser & moderne Umkleiden – wichtig für neue Spieler',
  },
  clubhouse: {
    label: 'Vereinsheim & Ausschank',
    description:
      'Vom Bratwurststand bis zur gemütlichen Gaststube – sorgt für höhere Spieltagseinnahmen und bessere Teamstimmung.',
    baseCost: 1500,
    effectText: 'Höhere Spieltagseinnahmen & bessere Teamstimmung',
  },
  trainingGear: {
    label: 'Trainingsmaterial',
    description:
      'Hochwertige Spielbälle, Hütchen, Leibchen und mobile Tore – fördert die gezielte Spielerentwicklung.',
    baseCost: 850,
    effectText: 'Bälle, Hütchen, Tore – fördert Spielerentwicklung',
  },
  youthPitch: {
    label: 'Jugend- & Nebenplatz',
    description:
      'Entlastet den Hauptplatz im Trainingsbetrieb und lockt junge Talente aus dem Umland auf die Anlage.',
    baseCost: 1600,
    effectText: 'Entlastet den Hauptplatz & lockt junge Talente an',
  },
};

const FACILITY_KEYS: FacilityKey[] = [
  'pitch',
  'floodlights',
  'dressingRooms',
  'clubhouse',
  'trainingGear',
  'youthPitch',
];

const MAX_FACILITY_LEVEL = 10;
const MIN_SQUAD_SIZE = 13;
export const TALK_COOLDOWN_WEEKS = 4;
export const TEAM_EVENT_COOLDOWN_WEEKS = 4;

function usesWeeklyTime(state: GameState): boolean {
  return typeof state.currentWeek === 'number' && state.currentWeek > 0;
}

function getCurrentTimeUnit(state: GameState): number {
  return usesWeeklyTime(state) ? state.currentWeek : state.matchday;
}

export function getTalkCooldownRemaining(
  state: GameState,
  playerId: string,
): number {
  const lastTalk = state.talkedPlayerIds[playerId];
  if (typeof lastTalk !== 'number') {
    return 0;
  }
  const now = getCurrentTimeUnit(state);
  if (now >= lastTalk && now - lastTalk < TALK_COOLDOWN_WEEKS) {
    return TALK_COOLDOWN_WEEKS - (now - lastTalk);
  }
  return 0;
}

export function getTeamEventCooldownRemaining(state: GameState): number {
  const lastEvent = state.lastTeamEventMatchday;
  if (typeof lastEvent !== 'number') {
    return 0;
  }
  const now = getCurrentTimeUnit(state);
  if (now >= lastEvent && now - lastEvent < TEAM_EVENT_COOLDOWN_WEEKS) {
    return TEAM_EVENT_COOLDOWN_WEEKS - (now - lastEvent);
  }
  return 0;
}

type TeamEventType = 'stammtisch' | 'trainingslager' | 'vereinsfest';

interface TeamEventConfig {
  title: string;
  cost: number;
  moodBoost: number;
  formBoost: number;
  message: string;
  newsBody: string;
}

const TEAM_EVENTS: Record<TeamEventType, TeamEventConfig> = {
  stammtisch: {
    title: 'Mannschaftsabend im Vereinsheim',
    cost: 180,
    moodBoost: 3,
    formBoost: 0,
    message:
      'Gelungener Mannschaftsabend im Vereinsheim! Bei kühlen Getränken und guten Gesprächen wächst die Truppe weiter zusammen (+3 Teamstimmung).',
    newsBody:
      'Die Mannschaft traf sich zum gemeinsamen Mannschaftsabend im Vereinsheim. Der Zusammenhalt im Kader ist spürbar gestiegen (+3 Teamstimmung).',
  },
  vereinsfest: {
    title: 'Dorffest & Saison-Grillabend',
    cost: 480,
    moodBoost: 5,
    formBoost: 0,
    message:
      'Voller Erfolg beim Dorffest & Saison-Grillabend! Spieler, Familien und Anhänger feierten bis spät in den Abend (+5 Teamstimmung).',
    newsBody:
      'Beim Dorffest & Saison-Grillabend rückten Mannschaft und Vereinsumfeld noch enger zusammen. Die Stimmung rund um den Sportplatz ist hervorragend (+5 Teamstimmung).',
  },
  trainingslager: {
    title: 'Wochenend-Trainingslager',
    cost: 1200,
    moodBoost: 8,
    formBoost: 2,
    message:
      'Intensives Wochenend-Trainingslager abgeschlossen! Die Mannschaft wirkt topfit und hochmotiviert (+8 Teamstimmung, +2 Form für alle Spieler).',
    newsBody:
      'Ein dreitägiges Wochenend-Trainingslager hat sich bezahlt gemacht: Neben taktischem Feinschliff gab es reichlich Teamgeist (+8 Teamstimmung, +2 Form für den gesamten Kader).',
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatEur(amount: number): string {
  return `${amount.toLocaleString('de-DE')} €`;
}

function createNewsItem(
  state: GameState,
  category: NewsItem['category'],
  title: string,
  body: string,
): NewsItem {
  const uniqueSuffix = Math.random().toString(36).slice(2, 8);
  return {
    id: `news_${state.season}_${state.matchday}_${Date.now()}_${uniqueSuffix}`,
    season: state.season,
    matchday: state.matchday,
    title,
    body,
    category,
  };
}

export function getFacilityScore(facilities: Facilities): number {
  const sum = FACILITY_KEYS.reduce((acc, key) => acc + facilities[key], 0);
  return Math.round((sum / FACILITY_KEYS.length) * 10) / 10;
}

export function getFacilityUpgradeCost(
  key: FacilityKey,
  currentLevel: number,
): number {
  const meta = FACILITY_META[key];
  const level = clamp(Math.floor(currentLevel), 1, MAX_FACILITY_LEVEL - 1);
  const raw = meta.baseCost * Math.pow(1.85, level - 1);
  return Math.round(raw / 50) * 50;
}

export function getLeagueAverageFacilityScore(
  state: GameState,
  leagueId: string,
): number {
  const league = state.leagues[leagueId];
  if (!league || league.clubIds.length === 0) {
    return 0;
  }

  let total = 0;
  let count = 0;
  for (const clubId of league.clubIds) {
    const club = state.clubs[clubId];
    if (club) {
      total += getFacilityScore(club.facilities);
      count += 1;
    }
  }

  if (count === 0) {
    return 0;
  }
  return Math.round((total / count) * 10) / 10;
}

export function getLeagueAverageMood(
  state: GameState,
  leagueId: string,
): number {
  const league = state.leagues[leagueId];
  if (!league || league.clubIds.length === 0) {
    return 0;
  }

  let total = 0;
  let count = 0;
  for (const clubId of league.clubIds) {
    const club = state.clubs[clubId];
    if (club) {
      total += club.teamMood;
      count += 1;
    }
  }

  if (count === 0) {
    return 0;
  }
  return Math.round((total / count) * 10) / 10;
}

export function upgradeFacility(
  state: GameState,
  key: FacilityKey,
): { state: GameState; error?: string } {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) {
    return { state, error: 'Verein wurde nicht gefunden.' };
  }

  const meta = FACILITY_META[key];
  const currentLevel = userClub.facilities[key];
  if (currentLevel >= MAX_FACILITY_LEVEL) {
    return {
      state,
      error: `${meta.label} ist bereits auf der höchsten Stufe (${MAX_FACILITY_LEVEL}).`,
    };
  }

  if (userClub.cash < 0) {
    return {
      state,
      error: `Konto im Dispo (${formatEur(userClub.cash)}): Ausbauten sind gesperrt, bis die Vereinskasse wieder im Plus ist.`,
    };
  }

  const cost = getFacilityUpgradeCost(key, currentLevel);
  if (userClub.cash < cost) {
    return {
      state,
      error: `Nicht genug Geld in der Vereinskasse (${formatEur(cost)} benötigt, aktuell ${formatEur(userClub.cash)}).`,
    };
  }

  const nextLevel = currentLevel + 1;
  const updatedClub: Club = {
    ...userClub,
    cash: userClub.cash - cost,
    teamMood: clamp(userClub.teamMood + 1, 0, 100),
    facilities: {
      ...userClub.facilities,
      [key]: nextLevel,
    },
  };

  const newsItem = createNewsItem(
    state,
    'club',
    `${meta.label} ausgebaut (Stufe ${nextLevel})`,
    `${userClub.name} investiert ${formatEur(cost)} in die Sportanlage: ${meta.label} erreicht nun Stufe ${nextLevel}. Die Mannschaft freut sich über die verbesserten Bedingungen (+1 Teamstimmung).`,
  );

  return {
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [userClub.id]: updatedClub,
      },
      news: [newsItem, ...state.news],
    },
  };
}

export function organizeTeamEvent(
  state: GameState,
  eventType: TeamEventType,
): { state: GameState; message: string; error?: string } {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) {
    return {
      state,
      message: '',
      error: 'Verein wurde nicht gefunden.',
    };
  }

  const remainingCooldown = getTeamEventCooldownRemaining(state);
  if (remainingCooldown > 0) {
    const unitLabel = usesWeeklyTime(state)
      ? remainingCooldown === 1
        ? 'Woche'
        : 'Wochen'
      : remainingCooldown === 1
        ? 'Spieltag'
        : 'Spieltage';
    return {
      state,
      message: '',
      error: `Das letzte Team-Event ist noch zu frisch (noch ${remainingCooldown} ${unitLabel} Pause).`,
    };
  }

  if (userClub.cash < 0) {
    return {
      state,
      message: '',
      error: `Konto im Dispo (${formatEur(userClub.cash)}): Team-Events sind gesperrt, bis die Kasse wieder im Plus ist.`,
    };
  }

  const config = TEAM_EVENTS[eventType];
  if (userClub.cash < config.cost) {
    return {
      state,
      message: '',
      error: `Nicht genug Geld in der Vereinskasse für „${config.title}“ (${formatEur(config.cost)} benötigt).`,
    };
  }

  const updatedPlayers: Player[] =
    config.formBoost > 0
      ? userClub.players.map((player) => ({
          ...player,
          form: clamp(player.form + config.formBoost, 1, 100),
        }))
      : userClub.players;

  const updatedClub: Club = {
    ...userClub,
    cash: userClub.cash - config.cost,
    teamMood: clamp(userClub.teamMood + config.moodBoost, 0, 100),
    players: updatedPlayers,
  };

  const newsItem = createNewsItem(
    state,
    'club',
    config.title,
    `${config.newsBody} (Kosten: ${formatEur(config.cost)})`,
  );

  return {
    state: {
      ...state,
      clubs: {
        ...state.clubs,
        [userClub.id]: updatedClub,
      },
      news: [newsItem, ...state.news],
      lastTeamEventMatchday: getCurrentTimeUnit(state),
    },
    message: config.message,
  };
}

// Vereinslose / Probetraining-Spieler dürfen nach BFV/DFB-Regeln jederzeit verpflichtet werden (unabhängig von Wechselfenstern).
export function signTrialist(
  state: GameState,
  trialistId: string,
  offeredWage?: number,
): GameState {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return state;
  }

  const offer = state.trialists.find(
    (entry) => entry.id === trialistId || entry.player.id === trialistId,
  );
  if (!offer) {
    return state;
  }

  const hasContracts = hasContractsForTier(userLeague.tier);
  const expectedWage = hasContracts
    ? getExpectedMonthlyWage(offer.player, userLeague.tier)
    : 0;
  const finalWage = hasContracts
    ? Math.max(0, Math.round(offeredWage ?? expectedWage))
    : 0;

  const evaluatedPlayer = applySigningEvaluationPhase(offer.player, state);
  const signedPlayer: Player = {
    ...evaluatedPlayer,
    isTrialist: false,
    joinedSeason: state.season,
    monthlyWage: finalWage,
    contractSeasonsLeft: hasContracts ? 2 : undefined,
  };

  const updatedClub: Club = {
    ...userClub,
    players: [...userClub.players, signedPlayer],
  };

  const wageNote = hasContracts
    ? ` Vertrag: ${finalWage.toLocaleString('de-DE')} €/Monat.`
    : '';

  const newsItem = createNewsItem(
    state,
    'recruiting',
    `Neuzugang: ${signedPlayer.name} bleibt!`,
    `Probespieler ${signedPlayer.name} (${signedPlayer.position}, ${signedPlayer.age} Jahre) hat im Probetraining überzeugt und schließt sich ab sofort ${userClub.name} an.${wageNote} In den ersten 4 Wochen lernst du seine wahre Stärke kennen.`,
  );

  return {
    ...state,
    clubs: {
      ...state.clubs,
      [userClub.id]: updatedClub,
    },
    trialists: state.trialists.filter((entry) => entry.id !== offer.id),
    news: [newsItem, ...state.news],
  };
}

export function declineTrialist(
  state: GameState,
  trialistId: string,
): GameState {
  return {
    ...state,
    trialists: state.trialists.filter(
      (entry) => entry.id !== trialistId && entry.player.id !== trialistId,
    ),
  };
}

export function releasePlayer(state: GameState, playerId: string): GameState {
  const userClub = state.clubs[state.userClubId];
  if (!userClub || userClub.players.length <= MIN_SQUAD_SIZE) {
    return state;
  }

  const targetPlayer = userClub.players.find((p) => p.id === playerId);
  if (!targetPlayer) {
    return state;
  }

  const updatedClub: Club = {
    ...userClub,
    players: userClub.players.filter((p) => p.id !== playerId),
  };

  const newsItem = createNewsItem(
    state,
    'club',
    `Abgang: ${targetPlayer.name} verlässt den Verein`,
    `${targetPlayer.name} (${targetPlayer.position}) und ${userClub.name} gehen ab sofort getrennte Wege. Wir wünschen viel Erfolg für die Zukunft.`,
  );

  return {
    ...state,
    clubs: {
      ...state.clubs,
      [userClub.id]: updatedClub,
    },
    news: [newsItem, ...state.news],
  };
}

interface InternalRecruitEvaluation {
  chancePercent: number;
  factors: RecruitFactor[];
  deltas: {
    playingTime: number;
    mood: number;
    facilities: number;
    league: number;
    loyalty: number;
    wage: number;
  };
}

function evaluateRecruitDetailed(
  state: GameState,
  targetClubId: string,
  playerId: string,
  offeredWage?: number,
): InternalRecruitEvaluation {
  const userClub = state.clubs[state.userClubId];
  const targetClub = state.clubs[targetClubId];
  const player = targetClub?.players.find((p) => p.id === playerId);
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  const targetLeague = targetClub
    ? state.leagues[targetClub.leagueId]
    : undefined;

  if (!userClub || !targetClub || !player || !userLeague || !targetLeague) {
    return {
      chancePercent: 5,
      factors: [
        {
          label: 'Verfügbarkeit',
          impact: 'negative',
          detail: 'Spieler- oder Vereinsdaten konnten nicht ermittelt werden.',
        },
      ],
      deltas: {
        playingTime: 0,
        mood: 0,
        facilities: 0,
        league: 0,
        loyalty: 0,
        wage: 0,
      },
    };
  }

  const factors: RecruitFactor[] = [];

  // 1. Spielzeit-Status
  let playingTimeDelta = 0;
  if (player.playingTimeRole === 'Bankdrücker') {
    playingTimeDelta = 24;
    factors.push({
      label: 'Spielzeit-Status',
      impact: 'positive',
      detail: 'Spielt aktuell kaum – sucht dringend Spielzeit (+24%)',
    });
  } else if (player.playingTimeRole === 'Rotation') {
    playingTimeDelta = 8;
    factors.push({
      label: 'Spielzeit-Status',
      impact: 'positive',
      detail: 'Kommt nur sporadisch von der Bank (+8%)',
    });
  } else {
    playingTimeDelta = -18;
    factors.push({
      label: 'Spielzeit-Status',
      impact: 'negative',
      detail: 'Ist fester Stammspieler bei seinem Verein (-18%)',
    });
  }

  // 2. Teamstimmung-Vergleich
  const moodDiff = userClub.teamMood - targetClub.teamMood;
  const moodDelta = Math.round(clamp(moodDiff * 0.6, -20, 25));
  const moodImpact: RecruitFactor['impact'] =
    moodDelta >= 3 ? 'positive' : moodDelta <= -3 ? 'negative' : 'neutral';
  const moodDetail =
    moodImpact === 'positive'
      ? `Eure Teamstimmung (${userClub.teamMood}) überzeugt gegenüber ${targetClub.shortName} (${targetClub.teamMood}) (+${moodDelta}%)`
      : moodImpact === 'negative'
        ? `Bei ${targetClub.shortName} herrscht bessere Stimmung (${targetClub.teamMood} vs. ${userClub.teamMood}) (${moodDelta}%)`
        : `Ähnliche Stimmung in beiden Mannschaften (${userClub.teamMood} vs. ${targetClub.teamMood})`;
  factors.push({
    label: 'Teamstimmung',
    impact: moodImpact,
    detail: moodDetail,
  });

  // 3. Sportplatz-Ausstattung-Vergleich
  const userFacilityScore = getFacilityScore(userClub.facilities);
  const targetFacilityScore = getFacilityScore(targetClub.facilities);
  const facilityDiff = userFacilityScore - targetFacilityScore;
  const facilityDelta = Math.round(clamp(facilityDiff * 9, -20, 28));
  const facilityImpact: RecruitFactor['impact'] =
    facilityDelta >= 3
      ? 'positive'
      : facilityDelta <= -3
        ? 'negative'
        : 'neutral';
  const userScoreStr = userFacilityScore.toFixed(1).replace('.', ',');
  const targetScoreStr = targetFacilityScore.toFixed(1).replace('.', ',');
  const facilityDetail =
    facilityImpact === 'positive'
      ? `Eure Anlage (${userScoreStr}) ist moderner als bei ${targetClub.shortName} (${targetScoreStr}) (+${facilityDelta}%)`
      : facilityImpact === 'negative'
        ? `Der Sportplatz von ${targetClub.shortName} (${targetScoreStr}) ist besser ausgestattet als eurer (${userScoreStr}) (${facilityDelta}%)`
        : `Vergleichbare Sportplatz-Ausstattung (${userScoreStr} vs. ${targetScoreStr})`;
  factors.push({
    label: 'Sportplatz & Anlage',
    impact: facilityImpact,
    detail: facilityDetail,
  });

  // 4. Ligahöhe
  const tierDiff = targetLeague.tier - userLeague.tier;
  const leagueDelta = tierDiff * 14;
  const leagueImpact: RecruitFactor['impact'] =
    leagueDelta > 0 ? 'positive' : leagueDelta < 0 ? 'negative' : 'neutral';
  const leagueDetail =
    leagueDelta > 0
      ? `Sportlicher Aufstieg in die ${userLeague.name} (+${leagueDelta}%)`
      : leagueDelta < 0
        ? `Müsste tiefer in die ${userLeague.name} wechseln (${leagueDelta}%)`
        : `Gleiche Spielklasse (${userLeague.name})`;
  factors.push({
    label: 'Ligahöhe',
    impact: leagueImpact,
    detail: leagueDetail,
  });

  // 5. Vereinstreue / Beständigkeitswunsch
  let loyaltyDelta = 0;
  let loyaltyImpact: RecruitFactor['impact'] = 'neutral';
  let loyaltyDetail = `Ausgeglichene Vereinsbindung (${player.loyalty}/100)`;

  if (player.loyalty > 70) {
    loyaltyDelta = Math.min(
      -2,
      -Math.round(((player.loyalty - 70) / 30) * 22),
    );
    loyaltyImpact = 'negative';
    loyaltyDetail = `Hohe Vereinstreue (${player.loyalty}/100) – hängt stark an seiner Truppe (${loyaltyDelta}%)`;
  } else if (player.loyalty < 35) {
    loyaltyDelta = Math.max(
      3,
      Math.round(((35 - player.loyalty) / 35) * 10),
    );
    loyaltyImpact = 'positive';
    loyaltyDetail = `Wechselbereit (Vereinstreue ${player.loyalty}/100) – offen für Neues (+${loyaltyDelta}%)`;
  }

  factors.push({
    label: 'Vereinstreue',
    impact: loyaltyImpact,
    detail: loyaltyDetail,
  });

  // 6. Gehalt / Aufwandsentschädigung (ab Landesliga / Tier <= 6)
  let wageDelta = 0;
  if (hasContractsForTier(userLeague.tier)) {
    const expectedWage = getExpectedMonthlyWage(player, userLeague.tier);
    const effectiveOffer =
      typeof offeredWage === 'number' ? offeredWage : expectedWage;
    const wageEval = evaluateWageOfferBonus(effectiveOffer, expectedWage);
    wageDelta = wageEval.delta;
    factors.push({
      label: userLeague.tier >= 5 ? 'Aufwandsentschädigung' : 'Gehaltsangebot',
      impact: wageEval.impact,
      detail: wageEval.detail,
    });
  }

  const rawChance =
    35 +
    playingTimeDelta +
    moodDelta +
    facilityDelta +
    leagueDelta +
    loyaltyDelta +
    wageDelta;
  const chancePercent = Math.round(clamp(rawChance, 5, 94));

  return {
    chancePercent,
    factors,
    deltas: {
      playingTime: playingTimeDelta,
      mood: moodDelta,
      facilities: facilityDelta,
      league: leagueDelta,
      loyalty: loyaltyDelta,
      wage: wageDelta,
    },
  };
}

export function evaluateRecruitChance(
  state: GameState,
  targetClubId: string,
  playerId: string,
  offeredWage?: number,
): { chancePercent: number; factors: RecruitFactor[] } {
  const { chancePercent, factors } = evaluateRecruitDetailed(
    state,
    targetClubId,
    playerId,
    offeredWage,
  );
  return { chancePercent, factors };
}

function buildAcceptanceDialogue(
  userClub: Club,
  targetClub: Club,
  deltas: InternalRecruitEvaluation['deltas'],
): string {
  const entries: { key: keyof typeof deltas; value: number }[] = [
    { key: 'playingTime', value: deltas.playingTime },
    { key: 'league', value: deltas.league },
    { key: 'facilities', value: deltas.facilities },
    { key: 'mood', value: deltas.mood },
    { key: 'loyalty', value: deltas.loyalty },
  ];
  entries.sort((a, b) => b.value - a.value);
  const top = entries[0];

  if (top.value > 0) {
    switch (top.key) {
      case 'playingTime':
        return `Ganz ehrlich: Bei ${targetClub.shortName} sitze ich zu oft draußen. Ich will am Sonntag wieder auf dem Platz stehen – ich bin dabei!`;
      case 'league':
        return `Die Chance, eine Liga höher bei ${userClub.name} zu spielen, lasse ich mir nicht entgehen. Wann ist das erste Training?`;
      case 'facilities':
        return `Eure Anlage hat mich echt beeindruckt – gepflegter Platz, vernünftige Kabinen. Da macht Fußball Spaß, ich schlage ein!`;
      case 'mood':
        return `Man hört im ganzen Kreis, was bei ${userClub.name} für eine geile Truppe zusammenwächst. Da will ich unbedingt ein Teil davon sein!`;
      case 'loyalty':
        return `Ich brauche einfach mal einen Tapetenwechsel und frischen Wind. Bei euch habe ich ein richtig gutes Bauchgefühl – ich komme!`;
    }
  }

  return `Das Gespräch hat mich überzeugt! Ich schnüre meine Schuhe ab sofort für ${userClub.name} – wir sehen uns beim Training!`;
}

function buildRejectionDialogue(
  targetClub: Club,
  deltas: InternalRecruitEvaluation['deltas'],
): string {
  const entries: { key: keyof typeof deltas; value: number }[] = [
    { key: 'playingTime', value: deltas.playingTime },
    { key: 'loyalty', value: deltas.loyalty },
    { key: 'facilities', value: deltas.facilities },
    { key: 'mood', value: deltas.mood },
    { key: 'league', value: deltas.league },
  ];
  entries.sort((a, b) => a.value - b.value);
  const worst = entries[0];

  if (worst.value < 0) {
    switch (worst.key) {
      case 'playingTime':
        return `Ich bin hier bei ${targetClub.shortName} fester Stammspieler und hänge an der Truppe – ein Wechsel kommt für mich gerade nicht infrage.`;
      case 'loyalty':
        return `Danke für das Interesse, aber ich spiele hier schon lange mit meinen Kumpels zusammen. Die lasse ich nicht einfach hängen.`;
      case 'facilities':
        return `Nichts für ungut, aber euer Sportplatz und die Kabinen überzeugen mich noch nicht ganz. Wenn ihr da nachbessert, können wir gern nochmal sprechen.`;
      case 'mood':
        return `Man hört, dass es bei euch in der Kabine gerade etwas unruhig ist. Da bleibe ich lieber in meinem gewohnten Umfeld.`;
      case 'league':
        return `Sportlich eine Klasse tiefer zu gehen reizt mich aktuell leider nicht. Ich möchte mich weiter auf diesem Niveau messen.`;
    }
  }

  return `Danke für das faire Gespräch, aber ich habe mich entschieden, erstmal bei ${targetClub.name} zu bleiben.`;
}

function buildPreContractAcceptanceDialogue(
  userClub: Club,
  targetClub: Club,
  deltas: InternalRecruitEvaluation['deltas'],
  targetWindow: 'summer' | 'winter',
): string {
  const joinPhrase =
    targetWindow === 'winter'
      ? 'zum 1. Januar (Start der Wechselperiode II)'
      : 'zum 1. Juli (Start der Wechselperiode I)';

  const entries: { key: keyof typeof deltas; value: number }[] = [
    { key: 'playingTime', value: deltas.playingTime },
    { key: 'league', value: deltas.league },
    { key: 'facilities', value: deltas.facilities },
    { key: 'mood', value: deltas.mood },
    { key: 'loyalty', value: deltas.loyalty },
  ];
  entries.sort((a, b) => b.value - a.value);
  const top = entries[0];

  if (top.value > 0) {
    switch (top.key) {
      case 'playingTime':
        return `Ganz ehrlich: Bei ${targetClub.shortName} sitze ich zu oft draußen. Da das Wechselfenster gerade zu ist, machen wir den Vorvertrag fix – ${joinPhrase} bin ich bei euch!`;
      case 'league':
        return `Die Chance, eine Liga höher bei ${userClub.name} zu spielen, lasse ich mir nicht entgehen. Ich unterschreibe den Vorvertrag und wechsle ${joinPhrase} zu euch!`;
      case 'facilities':
        return `Eure Anlage hat mich echt beeindruckt – gepflegter Platz, vernünftige Kabinen. Ich gebe euch meine feste Zusage per Vorvertrag und komme ${joinPhrase} zu ${userClub.name}!`;
      case 'mood':
        return `Man hört im ganzen Kreis, was bei ${userClub.name} für eine geile Truppe zusammenwächst. Der Vorvertrag steht – ${joinPhrase} schnüre ich die Schuhe für euch!`;
      case 'loyalty':
        return `Ich brauche einfach mal einen Tapetenwechsel und frischen Wind. Lass uns den Vorvertrag festmachen – ${joinPhrase} stehe ich bei euch auf dem Platz!`;
    }
  }

  return `Das Gespräch hat mich überzeugt! Da die Wechselperiode aktuell geschlossen ist, halten wir den Vorvertrag fest – ${joinPhrase} schließe ich mich ${userClub.name} an!`;
}

export function cancelPendingTransfer(
  state: GameState,
  transferId: string,
): GameState {
  const pendingList = state.pendingTransfers ?? [];
  const target = pendingList.find(
    (entry) => entry.id === transferId || entry.playerId === transferId,
  );
  if (!target) {
    return state;
  }

  const newsItem = createNewsItem(
    state,
    'recruiting',
    `Vorvertrag aufgelöst: ${target.playerName}`,
    `Der vereinbarte Vorvertrag mit ${target.playerName} (${target.fromClubName}) wurde einvernehmlich aufgelöst.`,
  );

  return {
    ...state,
    pendingTransfers: pendingList.filter((entry) => entry.id !== target.id),
    news: [newsItem, ...state.news],
  };
}

export function talkToPlayer(
  state: GameState,
  targetClubId: string,
  playerId: string,
  offeredWage?: number,
  contractSeasons = 2,
): { state: GameState; result: RecruitTalkResult } {
  const userClub = state.clubs[state.userClubId];
  const targetClub = state.clubs[targetClubId];
  const player = targetClub?.players.find((p) => p.id === playerId);
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;

  if (!userClub || !targetClub || !player || !userLeague) {
    return {
      state,
      result: {
        accepted: false,
        chancePercent: 0,
        playerName: player?.name ?? 'Unbekannter Spieler',
        fromClubName: targetClub?.name ?? 'Unbekannter Verein',
        dialogue: 'Das Gespräch konnte leider nicht stattfinden.',
        factors: [],
      },
    };
  }

  const pendingList = state.pendingTransfers ?? [];
  const existingPending = pendingList.find((pt) => pt.playerId === playerId);
  if (existingPending) {
    const evaluation = evaluateRecruitDetailed(state, targetClubId, playerId, offeredWage);
    const windowLabel =
      existingPending.targetWindow === 'winter'
        ? 'Wechselperiode II (Winter, ab 1. Januar)'
        : 'Wechselperiode I (Sommer, ab 1. Juli)';
    return {
      state,
      result: {
        accepted: false,
        chancePercent: evaluation.chancePercent,
        playerName: player.name,
        fromClubName: targetClub.name,
        dialogue: `Unser Vorvertrag steht doch bereits! Ich wechsle zur ${windowLabel} fest zu ${userClub.name}.`,
        factors: evaluation.factors,
      },
    };
  }

  const remainingCooldown = getTalkCooldownRemaining(state, playerId);
  if (remainingCooldown > 0) {
    const unitLabel = usesWeeklyTime(state)
      ? remainingCooldown === 1
        ? 'Woche'
        : 'Wochen'
      : remainingCooldown === 1
        ? 'Spieltag'
        : 'Spieltage';
    const evaluation = evaluateRecruitDetailed(state, targetClubId, playerId, offeredWage);
    return {
      state,
      result: {
        accepted: false,
        chancePercent: evaluation.chancePercent,
        playerName: player.name,
        fromClubName: targetClub.name,
        dialogue: `Wir haben doch erst kürzlich miteinander gesprochen. Lass mir noch ${remainingCooldown} ${unitLabel} Bedenkzeit.`,
        factors: evaluation.factors,
      },
    };
  }

  const hasContracts = hasContractsForTier(userLeague.tier);
  const expectedWage = hasContracts
    ? getExpectedMonthlyWage(player, userLeague.tier)
    : 0;
  const finalWage = hasContracts
    ? Math.max(0, Math.round(offeredWage ?? expectedWage))
    : 0;
  const finalSeasons = hasContracts ? clamp(Math.round(contractSeasons), 1, 4) : undefined;

  const evaluation = evaluateRecruitDetailed(state, targetClubId, playerId, finalWage);
  const accepted = Math.random() * 100 < evaluation.chancePercent;
  const currentTime = getCurrentTimeUnit(state);
  const updatedTalkedPlayerIds: Record<string, number> = {
    ...state.talkedPlayerIds,
    [playerId]: currentTime,
  };

  if (accepted) {
    const currentWeek = usesWeeklyTime(state) ? state.currentWeek : 1;
    const windowStatus = getTransferWindowStatus(currentWeek);
    const perceived = getPerceivedPlayerRating(player, state);

    if (windowStatus.isOpen) {
      const evaluatedPlayer = applySigningEvaluationPhase(
        player,
        state,
        perceived.estimatedRating,
      );
      const movedPlayer: Player = {
        ...evaluatedPlayer,
        joinedSeason: state.season,
        isTrialist: false,
        monthlyWage: finalWage,
        contractSeasonsLeft: finalSeasons,
      };

      const updatedTargetClub: Club = {
        ...targetClub,
        players: targetClub.players.filter((p) => p.id !== playerId),
      };

      const updatedUserClub: Club = {
        ...userClub,
        teamMood: clamp(userClub.teamMood + 1, 0, 100),
        players: [...userClub.players, movedPlayer],
      };

      const dialogue =
        hasContracts && evaluation.deltas.wage >= 12
          ? `Euer Vertragsangebot (${finalWage.toLocaleString('de-DE')} €/Monat) zeigt mir echte Wertschätzung! Ich unterschreibe bei ${userClub.name} – wir sehen uns beim Training!`
          : buildAcceptanceDialogue(userClub, targetClub, evaluation.deltas);

      const wageInfo = hasContracts
        ? ` (${finalWage.toLocaleString('de-DE')} €/Mo., ${finalSeasons} J.)`
        : '';

      const newsItem = createNewsItem(
        state,
        'recruiting',
        `Neuzugang: ${player.name} kommt!`,
        `${userClub.name} hat ${player.name} (${player.position}, ${player.age} Jahre) von ${targetClub.name} verpflichtet${wageInfo}. In den ersten 4 Wochen zeigt sich im Training seine wahre Stärke.`,
      );

      return {
        state: {
          ...state,
          clubs: {
            ...state.clubs,
            [targetClub.id]: updatedTargetClub,
            [userClub.id]: updatedUserClub,
          },
          talkedPlayerIds: updatedTalkedPlayerIds,
          news: [newsItem, ...state.news],
        },
        result: {
          accepted: true,
          chancePercent: evaluation.chancePercent,
          playerName: player.name,
          fromClubName: targetClub.name,
          dialogue,
          factors: evaluation.factors,
        },
      };
    }

    // Transfer window is CLOSED -> create a Vorvertrag (PendingTransfer) for the next window
    const targetWindow = windowStatus.nextWindowId;
    const pendingTransfer: PendingTransfer = {
      id: `pt_${state.season}_${currentWeek}_${player.id}_${Date.now()}`,
      playerId: player.id,
      playerName: player.name,
      position: player.position,
      rating: perceived.estimatedRating,
      age: player.age,
      fromClubId: targetClub.id,
      fromClubName: targetClub.name,
      targetWindow,
      agreedWeek: currentWeek,
      offeredWage: hasContracts ? finalWage : undefined,
      contractSeasons: finalSeasons,
      estimatedRating: perceived.estimatedRating,
    };

    const dialogue = buildPreContractAcceptanceDialogue(
      userClub,
      targetClub,
      evaluation.deltas,
      targetWindow,
    );

    const windowSeasonLabel = targetWindow === 'winter' ? 'Winter' : 'Sommer';
    const windowDateLabel =
      targetWindow === 'winter' ? 'ab 1. Januar' : 'ab 1. Juli';

    const newsItem = createNewsItem(
      state,
      'recruiting',
      `Vorvertrag fix: ${player.name} kommt im ${windowSeasonLabel}!`,
      `${userClub.name} hat sich mit ${player.name} (${player.position}, ${player.age} Jahre) von ${targetClub.name} geeinigt. Da das Wechselfenster aktuell geschlossen ist, stößt er zum Start der ${windowStatus.nextWindowName} (${windowDateLabel}) zum Kader.`,
    );

    return {
      state: {
        ...state,
        pendingTransfers: [...pendingList, pendingTransfer],
        talkedPlayerIds: updatedTalkedPlayerIds,
        news: [newsItem, ...state.news],
      },
      result: {
        accepted: true,
        chancePercent: evaluation.chancePercent,
        playerName: player.name,
        fromClubName: targetClub.name,
        dialogue,
        factors: evaluation.factors,
      },
    };
  }

  const dialogue =
    hasContracts && evaluation.deltas.wage <= -12
      ? `Bei eurem Gehaltsangebot (${finalWage.toLocaleString('de-DE')} €/Monat) kommen wir leider nicht zusammen. Da bleibe ich lieber bei ${targetClub.shortName}.`
      : buildRejectionDialogue(targetClub, evaluation.deltas);

  return {
    state: {
      ...state,
      talkedPlayerIds: updatedTalkedPlayerIds,
    },
    result: {
      accepted: false,
      chancePercent: evaluation.chancePercent,
      playerName: player.name,
      fromClubName: targetClub.name,
      dialogue,
      factors: evaluation.factors,
    },
  };
}
