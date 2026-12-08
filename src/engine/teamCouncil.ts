import { FACILITY_META, getFacilityUpgradeCost } from './amateurSystem.ts';
import type {
  Club,
  CouncilResponseChoice,
  FacilityKey,
  GameState,
  Player,
  TeamCouncilRequest,
} from './types';

const MAX_FACILITY_LEVEL = 10;
const MAX_MAJOR_REQUESTS_PER_SEASON = 2;
const MAX_MINOR_REQUESTS_PER_SEASON = 6;
const MIN_REQUEST_COOLDOWN_WEEKS = 5;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function makeCouncilId(): string {
  return `council_${Date.now().toString(36)}_${Math.floor(Math.random() * 100000).toString(36)}`;
}

/**
 * Selects the 3-player Team Council (Mannschaftsrat) from the user's squad.
 * Prioritizes Anführer, Lokalpatriot, Teamplayer, longest tenure and highest rating.
 */
export function getTeamCouncilMembers(club: Club): Player[] {
  if (!club || club.players.length === 0) return [];
  const scored = club.players.map((p) => {
    let score = p.rating * 0.5 + (p.age >= 24 ? 10 : 0) + (100 - p.joinedSeason) * 2;
    if (p.personality === 'Anführer') score += 35;
    else if (p.personality === 'Lokalpatriot') score += 20;
    else if (p.personality === 'Teamplayer') score += 15;
    else if (p.personality === 'Systemsprenger') score -= 25;
    else if (p.personality === 'Egoist') score -= 12;
    if (p.playingTimeRole === 'Stammspieler') score += 10;
    return { player: p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((s) => s.player);
}

/**
 * Gentle league-tier multiplier for small everyday team wishes
 * (cabin party, training bibs, tape/ice, music box, etc.).
 */
function getMinorTierCostScale(tier: number): number {
  const map: Record<number, number> = {
    8: 1.0,
    7: 1.25,
    6: 1.6,
    5: 2.2,
    4: 4.0,
    3: 8.0,
    2: 18.0,
    1: 35.0,
  };
  return map[clamp(tier, 1, 8)] ?? 1.0;
}

function roundCost(raw: number): number {
  if (raw <= 0) return 0;
  if (raw < 250) return Math.max(25, Math.round(raw / 10) * 10);
  if (raw < 1000) return Math.round(raw / 25) * 25;
  if (raw < 10000) return Math.round(raw / 50) * 50;
  return Math.round(raw / 250) * 250;
}

interface MinorWishTemplate {
  category: TeamCouncilRequest['category'];
  title: string;
  buildMessage: (spokesperson: string, clubName: string) => string;
  baseFullCost: number;
  fullLabel: string;
  fullDesc: string;
  partialLabel: string;
  partialDesc: string;
  noneLabel: string;
  noneDesc: string;
  fullMood: number;
  fullMorale: number;
  partialMood: number;
  partialMorale: number;
  noneMood: number;
  noneMorale: number;
  fullStamina?: number;
  partialStamina?: number;
  fullForm?: number;
}

const MINOR_WISH_TEMPLATES: MinorWishTemplate[] = [
  {
    category: 'team_trip',
    title: 'Kabinenparty & Mannschaftsabend',
    buildMessage: (sp) =>
      `${sp} meldet sich für die Truppe: „Nach den letzten Wochen würden wir am Wochenende gern eine kleine Kabinenparty mit Grillen schmeißen – gibt der Verein was für Getränke und Essen dazu?“`,
    baseFullCost: 180,
    fullLabel: 'Komplette Verpflegung übernehmen',
    fullDesc: 'Essen & Getränke gehen auf den Verein – beste Stimmung in der Kabine.',
    partialLabel: 'Getränke beisteuern',
    partialDesc: 'Ein paar Kästen Getränke zahlt der Verein, den Rest organisiert das Team.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Aktuell kein Budget für Kabinenfeiern.',
    fullMood: 5,
    fullMorale: 4,
    partialMood: 2,
    partialMorale: 2,
    noneMood: -4,
    noneMorale: -3,
  },
  {
    category: 'training_gear',
    title: 'Neue Leibchen & Hütchen',
    buildMessage: (sp) =>
      `${sp} spricht nach dem Training vorbei: „Die Hälfte unserer Leibchen ist ausgeleiert oder zerrissen und es fehlen Hütchen. Ein frischer Satz wäre im Training echt Gold wert!“`,
    baseFullCost: 140,
    fullLabel: 'Kompletten Satz besorgen',
    fullDesc: 'Neue Trainingsleibchen in drei Farben, Hütchen-Set & Ersatzbälle (+1 Form).',
    partialLabel: 'Nur neue Leibchen',
    partialDesc: 'Zumindest die kaputten Leibchen werden ersetzt.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Die alten Leibchen müssen noch eine Weile reichen.',
    fullMood: 4,
    fullMorale: 3,
    fullForm: 1,
    partialMood: 2,
    partialMorale: 1,
    noneMood: -3,
    noneMorale: -2,
  },
  {
    category: 'kits',
    title: 'Neue Aufwärmshirts & Stutzen',
    buildMessage: (sp, club) =>
      `${sp} vertritt den Mannschaftsrat: „Ein paar Jungs laufen beim Warmmachen in völlig unterschiedlichen Shirts auf. Einheitliche Aufwärmshirts für ${club} würden richtig was hermachen!“`,
    baseFullCost: 220,
    fullLabel: 'Aufwärmshirts & Stutzen kaufen',
    fullDesc: 'Einheitlicher Auftritt für den gesamten Kader am Spieltag.',
    partialLabel: 'Nur neue Stutzen',
    partialDesc: 'Neue Stutzen für alle, Aufwärmshirts müssen noch warten.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Dafür ist im Moment kein Geld übrig.',
    fullMood: 5,
    fullMorale: 4,
    partialMood: 2,
    partialMorale: 2,
    noneMood: -4,
    noneMorale: -3,
  },
  {
    category: 'bonus',
    title: 'Kleiner Zuschuss für die Mannschaftskasse',
    buildMessage: (sp) =>
      `${sp} fragt stellvertretend für die Kabine: „Die Jungs ziehen im Training voll mit – wäre ein kleiner Zuschuss für unsere Mannschaftskasse drin?“`,
    baseFullCost: 150,
    fullLabel: 'Zuschuss bewilligen',
    fullDesc: 'Schöner Motivationsschub für die Mannschaftskasse.',
    partialLabel: 'Kleiner Obolus',
    partialDesc: 'Ein bescheidener Beitrag für die Kabinenkasse.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Keine Sonderzahlungen – Einsatz ist selbstverständlich.',
    fullMood: 5,
    fullMorale: 4,
    partialMood: 2,
    partialMorale: 2,
    noneMood: -4,
    noneMorale: -3,
  },
  {
    category: 'physio',
    title: 'Tape-Vorrat & Eisboxen',
    buildMessage: (sp) =>
      `${sp} spricht die kleinen Wehwehchen an: „Uns gehen langsam Tape, Eisspray und Kühlpacks aus. Wenn wir da ordentlich nachlegen, sind die Jungs am Wochenende wieder frischer!“`,
    baseFullCost: 170,
    fullLabel: 'Regenerations-Set auffüllen',
    fullDesc: 'Tape, Eisspray, Kühlboxen & Massageöl (+6% Frische für den Kader).',
    partialLabel: 'Basis-Vorrat kaufen',
    partialDesc: 'Das Nötigste an Tape und Kühlpacks (+2% Frische).',
    noneLabel: 'Ablehnen',
    noneDesc: 'Jeder muss sich selbst ums Tape kümmern.',
    fullMood: 4,
    fullMorale: 3,
    fullStamina: 6,
    partialMood: 2,
    partialMorale: 1,
    partialStamina: 2,
    noneMood: -3,
    noneMorale: -2,
  },
  {
    category: 'dressing_rooms',
    title: 'Neue Musikbox für die Kabine',
    buildMessage: (sp) =>
      `${sp} grinst etwas verlegen: „Unsere alte Kabinenbox hat gestern endgültig den Geist aufgegeben. Ohne Musik vorm Spiel fehlt einfach was – übernimmt der Verein eine neue?“`,
    baseFullCost: 160,
    fullLabel: 'Ordentliche Kabinenbox kaufen',
    fullDesc: 'Satter Sound für die Spieltagsvorbereitung in der Kabine.',
    partialLabel: 'Einfache Bluetooth-Box',
    partialDesc: 'Kein High-End, aber es läuft wieder Musik in der Kabine.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Musik ist Privatsache der Mannschaft.',
    fullMood: 5,
    fullMorale: 4,
    partialMood: 2,
    partialMorale: 1,
    noneMood: -3,
    noneMorale: -2,
  },
];

interface MajorFacilityTemplate {
  facilityKey: FacilityKey;
  category: TeamCouncilRequest['category'];
  title: string;
  buildMessage: (spokesperson: string, clubName: string, currentLevel: number) => string;
  partialLabel: string;
  partialDesc: string;
  noneDesc: string;
}

const MAJOR_FACILITY_TEMPLATES: MajorFacilityTemplate[] = [
  {
    facilityKey: 'pitch',
    category: 'pitch',
    title: 'Rasenplatz grundlegend verbessern',
    buildMessage: (sp, club, lvl) =>
      `${sp} spricht für den Mannschaftsrat: „Unser Rasenplatz (Stufe ${lvl}) ist an einigen Stellen echt schwer bespielbar. Wenn ${club} jetzt in ein richtiges Platz-Upgrade investiert, packen die Jungs sogar beim Herrichten mit an!“`,
    partialLabel: 'Nur Rasen flicken',
    partialDesc: 'Die schlimmsten Löcher werden ausgebessert (kein Stufen-Upgrade).',
    noneDesc: 'Der Platz muss diese Saison noch so bleiben.',
  },
  {
    facilityKey: 'dressingRooms',
    category: 'dressing_rooms',
    title: 'Kabinen & Duschen modernisieren',
    buildMessage: (sp, _club, lvl) =>
      `${sp} kommt nach dem Training vorbei: „Die Kabinen und Duschen (Stufe ${lvl}) sind in die Jahre gekommen. Ein richtiger Ausbau würde nicht nur uns freuen, sondern auch neue Spieler überzeugen – wir helfen beim Streichen mit!“`,
    partialLabel: 'Kleinere Reparaturen',
    partialDesc: 'Nur die nötigsten Ausbesserungen an Duschen & Bänken (kein Stufen-Upgrade).',
    noneDesc: 'Für einen Kabinenausbau ist aktuell kein Budget da.',
  },
  {
    facilityKey: 'trainingGear',
    category: 'training_gear',
    title: 'Trainingsausstattung groß ausbauen',
    buildMessage: (sp, _club, lvl) =>
      `${sp} meldet sich im Namen des Teams: „Mit unserer aktuellen Trainingsausstattung (Stufe ${lvl}) stoßen wir langsam an Grenzen. Mobile Tore, Koordinationsleitern und Profi-Bälle würden unser Training auf das nächste Level heben!“`,
    partialLabel: 'Nur ein paar neue Bälle',
    partialDesc: 'Kleine Ergänzung fürs Training (kein Stufen-Upgrade).',
    noneDesc: 'Wir trainieren vorerst mit dem vorhandenen Material weiter.',
  },
  {
    facilityKey: 'floodlights',
    category: 'floodlights',
    title: 'Flutlichtanlage ausbauen',
    buildMessage: (sp, _club, lvl) =>
      `${sp} spricht das Abendtraining an: „In den dunklen Monaten sieht man auf den Außenbahnen kaum noch den Ball. Ein Upgrade unserer Flutlichtanlage (Stufe ${lvl}) wäre ein Riesenschritt für Training und Freitagsspiele!“`,
    partialLabel: 'Einzelne Strahler warten',
    partialDesc: 'Alte Leuchtmittel tauschen, aber kein vollwertiger Ausbau (kein Stufen-Upgrade).',
    noneDesc: 'Die Flutlichtanlage bleibt erstmal unverändert.',
  },
  {
    facilityKey: 'clubhouse',
    category: 'clubhouse',
    title: 'Vereinsheim & Treffpunkt aufwerten',
    buildMessage: (sp, club, lvl) =>
      `${sp} vertritt die Mannschaft: „Nach dem Spiel sitzen Team und Fans so gern zusammen, aber unser Vereinsheim (Stufe ${lvl}) bräuchte dringend eine Auffrischung. Bei einem Ausbau für ${club} packt die Mannschaft mit an!“`,
    partialLabel: 'Kleine Verschönerung',
    partialDesc: 'Ein neuer Anstrich und Kleinigkeiten (kein Stufen-Upgrade).',
    noneDesc: 'Das Vereinsheim muss vorerst warten.',
  },
  {
    facilityKey: 'youthPitch',
    category: 'youth_pitch',
    title: 'Neben- & Trainingsplatz ausbauen',
    buildMessage: (sp, _club, lvl) =>
      `${sp} meldet sich aus dem Mannschaftsrat: „Wenn Jugend und Erste gleichzeitig trainieren, wird es eng. Ein Ausbau unseres Nebenplatzes (Stufe ${lvl}) würde den Hauptplatz enorm entlasten!“`,
    partialLabel: 'Nebenplatz provisorisch pflegen',
    partialDesc: 'Kleine Pflegeaktion ohne echten Ausbau (kein Stufen-Upgrade).',
    noneDesc: 'Wir müssen uns den Platz weiter wie bisher teilen.',
  },
];

function buildMinorRequest(
  userClub: Club,
  tier: number,
  spokesperson: string,
  currentWeek: number,
): TeamCouncilRequest {
  const tpl = MINOR_WISH_TEMPLATES[Math.floor(Math.random() * MINOR_WISH_TEMPLATES.length)];
  const scale = getMinorTierCostScale(tier);
  const fullCost = roundCost(tpl.baseFullCost * scale);
  const partialCost = roundCost(fullCost * 0.42);

  return {
    id: makeCouncilId(),
    scope: 'minor',
    category: tpl.category,
    title: tpl.title,
    spokespersonName: spokesperson,
    message: tpl.buildMessage(spokesperson, userClub.name),
    createdWeek: currentWeek,
    expiresWeek: Math.min(52, currentWeek + 3),
    options: {
      full: {
        choice: 'full',
        label: tpl.fullLabel,
        description: tpl.fullDesc,
        cost: fullCost,
        moodDelta: tpl.fullMood,
        moraleDelta: tpl.fullMorale,
        staminaDelta: tpl.fullStamina,
        formDelta: tpl.fullForm,
      },
      partial: {
        choice: 'partial',
        label: tpl.partialLabel,
        description: tpl.partialDesc,
        cost: partialCost,
        moodDelta: tpl.partialMood,
        moraleDelta: tpl.partialMorale,
        staminaDelta: tpl.partialStamina,
      },
      none: {
        choice: 'none',
        label: tpl.noneLabel,
        description: tpl.noneDesc,
        cost: 0,
        moodDelta: tpl.noneMood,
        moraleDelta: tpl.noneMorale,
      },
    },
  };
}

function pickUpgradeableFacilityTemplate(userClub: Club): MajorFacilityTemplate | null {
  const candidates = MAJOR_FACILITY_TEMPLATES.filter(
    (tpl) => userClub.facilities[tpl.facilityKey] < MAX_FACILITY_LEVEL,
  );
  if (candidates.length === 0) return null;

  // Weight lower-level facilities higher so the council naturally asks for what lags behind
  const weights = candidates.map((tpl) =>
    Math.max(1, MAX_FACILITY_LEVEL - userClub.facilities[tpl.facilityKey]),
  );
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let roll = Math.random() * totalWeight;
  for (let i = 0; i < candidates.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

function buildMajorFacilityRequest(
  userClub: Club,
  tier: number,
  spokesperson: string,
  currentWeek: number,
): TeamCouncilRequest | null {
  const tpl = pickUpgradeableFacilityTemplate(userClub);
  if (!tpl) return null;

  const currentLevel = userClub.facilities[tpl.facilityKey];
  const nextLevel = currentLevel + 1;
  const meta = FACILITY_META[tpl.facilityKey];
  const standardUpgradeCost = getFacilityUpgradeCost(tpl.facilityKey, currentLevel);
  // 10% discount because the squad pitches in (Eigenleistung)
  const fullCost = Math.max(100, Math.round((standardUpgradeCost * 0.9) / 50) * 50);
  const maxPartialForTier = roundCost(360 * getMinorTierCostScale(tier));
  const partialCost = Math.max(50, Math.min(roundCost(fullCost * 0.22), maxPartialForTier));

  return {
    id: makeCouncilId(),
    scope: 'major',
    category: tpl.category,
    title: tpl.title,
    spokespersonName: spokesperson,
    message: tpl.buildMessage(spokesperson, userClub.name, currentLevel),
    createdWeek: currentWeek,
    expiresWeek: Math.min(52, currentWeek + 4),
    options: {
      full: {
        choice: 'full',
        label: `${meta.label} auf Stufe ${nextLevel} ausbauen`,
        description: `Echtes Gelände-Upgrade im Vereinstab (${meta.label}: Stufe ${currentLevel} → ${nextLevel}, inkl. 10 % Eigenleistungs-Rabatt).`,
        cost: fullCost,
        moodDelta: 6,
        moraleDelta: 5,
        facilityBoost: tpl.facilityKey,
      },
      partial: {
        choice: 'partial',
        label: tpl.partialLabel,
        description: tpl.partialDesc,
        cost: partialCost,
        moodDelta: 2,
        moraleDelta: 2,
      },
      none: {
        choice: 'none',
        label: 'Ablehnen',
        description: tpl.noneDesc,
        cost: 0,
        moodDelta: -5,
        moraleDelta: -4,
      },
    },
  };
}

/**
 * Checks whether the Team Council should approach the manager this week,
 * or whether an ignored request expired.
 * Realistic seasonal pacing:
 * - 1-2 major facility upgrade requests per season (directly upgrading Vereinstab facilities)
 * - 2-6 small everyday requests per season (cabin party, training bibs, tape, etc.)
 * Mutates the cloned GameState inside advanceWeek.
 */
export function processWeeklyTeamCouncil(
  state: GameState,
  currentWeek: number,
): { newRequest: TeamCouncilRequest | null; expiredNote: string | null; expiredMoodDelta: number } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return { newRequest: null, expiredNote: null, expiredMoodDelta: 0 };
  }

  let expiredNote: string | null = null;

  // Check if an existing unanswered request expired
  if (state.activeCouncilRequest && currentWeek > state.activeCouncilRequest.expiresWeek) {
    const expiredTitle = state.activeCouncilRequest.title;
    const isMajor = state.activeCouncilRequest.scope === 'major';
    const moodPenalty = isMajor ? 5 : 4;
    const moralePenalty = isMajor ? 4 : 3;
    const prevMood = userClub.teamMood;
    userClub.teamMood = clamp(userClub.teamMood - moodPenalty, 15, 98);
    const actualMoodDelta = userClub.teamMood - prevMood;
    for (const p of userClub.players) {
      p.morale = clamp((p.morale ?? 72) - moralePenalty, 10, 100);
    }
    state.activeCouncilRequest = null;
    expiredNote = `Mannschaftsrat enttäuscht: Wunsch „${expiredTitle}“ blieb unbeantwortet (${actualMoodDelta} Teamstimmung).`;
    state.news.unshift({
      id: makeCouncilId(),
      season: state.season,
      matchday: state.matchday,
      title: `Mannschaftsrat enttäuscht (${expiredTitle})`,
      body: `Der Wunsch des Mannschaftsrats blieb zu lange unbeantwortet. Die Mannschaft fühlt sich nicht gehört (${actualMoodDelta} Teamstimmung).`,
      category: 'club',
    });
    if (state.news.length > 30) state.news = state.news.slice(0, 30);
    return { newRequest: null, expiredNote, expiredMoodDelta: actualMoodDelta };
  }

  // If a request is already active, don't spawn a second one
  if (state.activeCouncilRequest) {
    return { newRequest: null, expiredNote: null, expiredMoodDelta: 0 };
  }

  // Only trigger during active season window (weeks 5..48) with at least 5 weeks cooldown
  const lastWeek = state.lastCouncilRequestWeek ?? 0;
  if (currentWeek < 5 || currentWeek > 48 || currentWeek - lastWeek < MIN_REQUEST_COOLDOWN_WEEKS) {
    return { newRequest: null, expiredNote: null, expiredMoodDelta: 0 };
  }

  const majorCount = state.councilMajorCountThisSeason ?? 0;
  const minorCount = state.councilMinorCountThisSeason ?? 0;

  const council = getTeamCouncilMembers(userClub);
  const spokesperson = council[0]?.name ?? 'Der Mannschaftskapitän';

  // 1) Check for Major Facility Request (1-2x per season)
  const canSpawnFirstMajor = majorCount === 0 && currentWeek >= 9 && currentWeek <= 36;
  const canSpawnSecondMajor =
    majorCount === 1 && majorCount < MAX_MAJOR_REQUESTS_PER_SEASON && currentWeek >= 29 && currentWeek <= 46;

  if (canSpawnFirstMajor || canSpawnSecondMajor) {
    const guaranteedFirstMajor = canSpawnFirstMajor && currentWeek >= 22;
    const majorChance = canSpawnFirstMajor ? 0.24 : 0.14;
    if (guaranteedFirstMajor || Math.random() < majorChance) {
      const majorReq = buildMajorFacilityRequest(
        userClub,
        userLeague.tier,
        spokesperson,
        currentWeek,
      );
      if (majorReq) {
        state.activeCouncilRequest = majorReq;
        state.lastCouncilRequestWeek = currentWeek;
        state.councilMajorCountThisSeason = majorCount + 1;
        return { newRequest: majorReq, expiredNote: null, expiredMoodDelta: 0 };
      }
    }
  }

  // 2) Check for Minor Request (2-6x per season)
  if (minorCount >= MAX_MINOR_REQUESTS_PER_SEASON) {
    return { newRequest: null, expiredNote: null, expiredMoodDelta: 0 };
  }

  const guaranteedMinor =
    (minorCount === 0 && currentWeek >= 15) || (minorCount < 2 && currentWeek >= 32);
  if (!guaranteedMinor && Math.random() >= 0.2) {
    return { newRequest: null, expiredNote: null, expiredMoodDelta: 0 };
  }

  const minorReq = buildMinorRequest(userClub, userLeague.tier, spokesperson, currentWeek);
  state.activeCouncilRequest = minorReq;
  state.lastCouncilRequestWeek = currentWeek;
  state.councilMinorCountThisSeason = minorCount + 1;

  return { newRequest: minorReq, expiredNote: null, expiredMoodDelta: 0 };
}

/**
 * Resolves the active Team Council request with full, partial, or no fulfillment.
 * Major facility requests with `facilityBoost` actually upgrade the corresponding
 * club facility in the Vereinstab.
 */
export function resolveTeamCouncilRequest(
  state: GameState,
  choice: CouncilResponseChoice,
): { state: GameState; message: string; error?: string } {
  const request = state.activeCouncilRequest;
  const userClub = state.clubs[state.userClubId];
  if (!request || !userClub) {
    return { state, message: '', error: 'Aktuell liegt kein Wunsch des Mannschaftsrats vor.' };
  }

  const option = request.options[choice];
  if (!option) {
    return { state, message: '', error: 'Ungültige Auswahl.' };
  }

  if (option.cost > 0) {
    if (userClub.cash < 0) {
      return {
        state,
        message: '',
        error:
          'Konto im Dispo! Solange die Vereinskasse im Minus ist, kannst du keine kostenpflichtigen Wünsche erfüllen.',
      };
    }
    if (userClub.cash < option.cost) {
      return {
        state,
        message: '',
        error: `Nicht genug Geld in der Vereinskasse (${option.cost.toLocaleString('de-DE')} € benötigt).`,
      };
    }
  }

  const next = structuredClone(state);
  const nextClub = next.clubs[next.userClubId];

  nextClub.cash -= option.cost;
  next.seasonNetIncome -= option.cost;
  nextClub.teamMood = clamp(nextClub.teamMood + option.moodDelta, 15, 98);

  for (const p of nextClub.players) {
    p.morale = clamp((p.morale ?? 72) + option.moraleDelta, 10, 100);
    if (option.staminaDelta) {
      p.stamina = clamp((p.stamina ?? 85) + option.staminaDelta, 15, 100);
    }
    if (option.formDelta) {
      p.form = clamp(p.form + option.formDelta, 30, 99);
    }
  }

  // Apply real club facility upgrade if this option boosts a facility
  let upgradedFacilityNote = '';
  if (option.facilityBoost) {
    const key = option.facilityBoost;
    const currentLevel = nextClub.facilities[key];
    if (currentLevel < MAX_FACILITY_LEVEL) {
      const nextLevel = currentLevel + 1;
      nextClub.facilities[key] = nextLevel;
      upgradedFacilityNote = `${FACILITY_META[key].label} auf Stufe ${nextLevel} ausgebaut`;
    }
  }

  next.activeCouncilRequest = null;

  const moodSign = option.moodDelta >= 0 ? `+${option.moodDelta}` : `${option.moodDelta}`;
  const outcomeTitle =
    choice === 'full'
      ? upgradedFacilityNote
        ? `Ausbau umgesetzt: ${upgradedFacilityNote}`
        : `Wunsch erfüllt: ${request.title}`
      : choice === 'partial'
        ? `Kompromiss beim Mannschaftsrat: ${request.title}`
        : `Wunsch abgelehnt: ${request.title}`;

  const outcomeBody =
    choice === 'full'
      ? upgradedFacilityNote
        ? `${nextClub.name} setzt den Vorschlag des Mannschaftsrats um (${option.cost.toLocaleString('de-DE')} €): ${upgradedFacilityNote}! Die Kabine ist begeistert (Teamstimmung ${moodSign}).`
        : `${nextClub.name} erfüllt den Wunsch des Mannschaftsrats vollständig (${option.cost.toLocaleString('de-DE')} €). Die Kabine ist begeistert (Teamstimmung ${moodSign})!`
      : choice === 'partial'
        ? `${nextClub.name} geht auf den Mannschaftsrat zu und setzt eine Teillösung um (${option.cost.toLocaleString('de-DE')} €). Die Truppe zeigt Verständnis (Teamstimmung ${moodSign}).`
        : `${nextClub.name} lehnt den Wunsch des Mannschaftsrats („${request.title}“) ab. In der Kabine herrscht spürbare Enttäuschung (Teamstimmung ${moodSign}).`;

  next.news.unshift({
    id: makeCouncilId(),
    season: next.season,
    matchday: next.matchday,
    title: outcomeTitle,
    body: outcomeBody,
    category: 'club',
  });
  if (next.news.length > 30) next.news = next.news.slice(0, 30);

  return {
    state: next,
    message: `${outcomeTitle} (Teamstimmung ${moodSign})`,
  };
}
