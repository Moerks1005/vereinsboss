import type {
  Club,
  CouncilResponseChoice,
  GameState,
  Player,
  TeamCouncilRequest,
} from './types';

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

function getTierCostScale(tier: number): number {
  const map: Record<number, number> = {
    8: 1.0,
    7: 1.35,
    6: 2.0,
    5: 3.2,
    4: 7.5,
    3: 20.0,
    2: 50.0,
    1: 120.0,
  };
  return map[clamp(tier, 1, 8)] ?? 1.0;
}

function roundCost(raw: number): number {
  if (raw <= 0) return 0;
  if (raw < 1000) return Math.round(raw / 25) * 25;
  if (raw < 10000) return Math.round(raw / 100) * 100;
  return Math.round(raw / 500) * 500;
}

interface WishTemplate {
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
  facilityBoost?: 'pitch' | 'trainingGear' | 'dressingRooms' | 'floodlights';
}

const WISH_TEMPLATES: WishTemplate[] = [
  {
    category: 'kits',
    title: 'Neue Trikots & Trainingsanzüge',
    buildMessage: (sp, club) =>
      `${sp} spricht für den Mannschaftsrat: „Die alten Trikots sind langsam durch und wir würden uns für ${club} endlich einen frischen Satz inklusive Trainingsanzügen wünschen!“`,
    baseFullCost: 650,
    fullLabel: 'Komplettpaket finanzieren',
    fullDesc: 'Neue Spieltrikots + einheitliche Trainingsanzüge für den gesamten Kader.',
    partialLabel: 'Nur neuer Trikotsatz',
    partialDesc: 'Neue Trikots fürs Spiel, Trainingsanzüge müssen noch warten.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Die alten Trikots müssen noch eine Saison halten.',
    fullMood: 7,
    fullMorale: 6,
    partialMood: 3,
    partialMorale: 2,
    noneMood: -7,
    noneMorale: -5,
  },
  {
    category: 'training_gear',
    title: 'Neue Trainingsmaterialien',
    buildMessage: (sp) =>
      `${sp} meldet sich im Namen der Truppe: „Die Hälfte unserer Bälle eiert und es fehlen mobile Tore und Hütchen. Mit neuem Material könnten wir viel besser trainieren!“`,
    baseFullCost: 750,
    fullLabel: 'Profi-Ausstattung kaufen',
    fullDesc: 'Neue Spielbälle, mobile Tore & Koordinations-Set (+1 Form für alle).',
    partialLabel: 'Satz neue Spielbälle',
    partialDesc: 'Zumindest die abgenutzten Spielbälle werden ersetzt.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Kein Budget für neues Trainingsmaterial.',
    fullMood: 6,
    fullMorale: 5,
    fullForm: 2,
    partialMood: 2,
    partialMorale: 2,
    noneMood: -6,
    noneMorale: -4,
  },
  {
    category: 'pitch',
    title: 'Rasenpflege & Platz-Ausbesserung',
    buildMessage: (sp) =>
      `${sp} kommt nach dem Training vorbei: „Im Strafraum steht nur noch Acker – die Jungs haben Angst vor Verletzungen. Können wir den Rasen mal richtig herrichten lassen?“`,
    baseFullCost: 900,
    fullLabel: 'Professionelle Rasenpflege',
    fullDesc: 'Gründliche Platzsanierung inkl. Nachsaat und Düngung.',
    partialLabel: 'Kleine Ausbesserung',
    partialDesc: 'Die schlimmsten Löcher im Strafraum werden geflickt.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Der Platz muss vorerst so bleiben.',
    fullMood: 7,
    fullMorale: 5,
    partialMood: 2,
    partialMorale: 1,
    noneMood: -8,
    noneMorale: -5,
  },
  {
    category: 'dressing_rooms',
    title: 'Kabinen-Auffrischung & Musikbox',
    buildMessage: (sp) =>
      `${sp} vertritt den Mannschaftsrat: „Die Duschen tröpfeln nur noch lauwarm und unsere alte Kabinenbox hat den Geist aufgegeben. Ein kleines Upgrade würde der Stimmung enorm helfen!“`,
    baseFullCost: 600,
    fullLabel: 'Kabine & Anlage aufwerten',
    fullDesc: 'Duschen instand setzen, neue Bänke und ordentliche Kabinenbox.',
    partialLabel: 'Nur neue Musikbox & Kleinigkeiten',
    partialDesc: 'Für Stimmung in der Kabine ist gesorgt, Duschen bleiben erstmal.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Dafür ist aktuell kein Geld da.',
    fullMood: 8,
    fullMorale: 6,
    partialMood: 3,
    partialMorale: 2,
    noneMood: -7,
    noneMorale: -5,
  },
  {
    category: 'bonus',
    title: 'Zuschuss für die Mannschaftskasse',
    buildMessage: (sp) =>
      `${sp} fragt stellvertretend für das Team: „Die Jungs hängen sich voll rein – könnten wir für die Mannschaftskasse einen kleinen Zuschuss oder eine Siegprämie bekommen?“`,
    baseFullCost: 550,
    fullLabel: 'Großzügige Prämie zusagen',
    fullDesc: 'Kräftiger Zuschuss in die Mannschaftskasse – riesiger Motivationsschub!',
    partialLabel: 'Kleiner Zuschuss',
    partialDesc: 'Ein bescheidener Beitrag für Getränke nach dem Spiel.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Keine Sonderzahlungen – Leistung ist selbstverständlich.',
    fullMood: 8,
    fullMorale: 7,
    partialMood: 3,
    partialMorale: 2,
    noneMood: -8,
    noneMorale: -6,
  },
  {
    category: 'physio',
    title: 'Physio-Betreuung & Regeneration',
    buildMessage: (sp) =>
      `${sp} spricht die Belastung an: „Einige Jungs schleppen müde Beine mit sich herum. Wenn wir einen Physio für die Spieltage und Eisbäder hätten, wären alle deutlich frischer!“`,
    baseFullCost: 700,
    fullLabel: 'Physio & Regenerationspaket',
    fullDesc: 'Physio-Betreuung + Eisbäder (+8% Frische für den gesamten Kader).',
    partialLabel: 'Tape & Eisboxen besorgen',
    partialDesc: 'Basis-Ausstattung für Regeneration (+3% Frische).',
    noneLabel: 'Ablehnen',
    noneDesc: 'Auslaufen nach dem Training muss reichen.',
    fullMood: 6,
    fullMorale: 5,
    fullStamina: 8,
    partialMood: 2,
    partialMorale: 2,
    partialStamina: 3,
    noneMood: -6,
    noneMorale: -5,
  },
  {
    category: 'team_trip',
    title: 'Gemeinsamer Mannschaftsausflug',
    buildMessage: (sp) =>
      `${sp} hat eine Idee aus der Kabine mitgebracht: „Wir wollen den Zusammenhalt stärken und am freien Wochenende zusammen wegfahren – unterstützt uns der Verein dabei?“`,
    baseFullCost: 850,
    fullLabel: 'Ausflug komplett bezuschussen',
    fullDesc: 'Unvergessliches Wochenende für die ganze Mannschaft!',
    partialLabel: 'Gemeinsamer Grillabend am Platz',
    partialDesc: 'Kein großer Ausflug, aber ein schöner Abend im Vereinsheim.',
    noneLabel: 'Ablehnen',
    noneDesc: 'Fokus liegt rein auf dem Sportlichen.',
    fullMood: 9,
    fullMorale: 7,
    partialMood: 3,
    partialMorale: 2,
    noneMood: -7,
    noneMorale: -5,
  },
];

/**
 * Checks whether the Team Council should approach the manager this week,
 * or whether an ignored request expired.
 * Mutates the cloned GameState inside advanceWeek.
 */
export function processWeeklyTeamCouncil(
  state: GameState,
  currentWeek: number,
): { newRequest: TeamCouncilRequest | null; expiredNote: string | null } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return { newRequest: null, expiredNote: null };
  }

  let expiredNote: string | null = null;

  // Check if an existing unanswered request expired
  if (state.activeCouncilRequest && currentWeek > state.activeCouncilRequest.expiresWeek) {
    const expiredTitle = state.activeCouncilRequest.title;
    userClub.teamMood = clamp(userClub.teamMood - 6, 15, 98);
    for (const p of userClub.players) {
      p.morale = clamp((p.morale ?? 72) - 4, 10, 100);
    }
    state.activeCouncilRequest = null;
    expiredNote = `Mannschaftsrat enttäuscht: Wunsch „${expiredTitle}“ blieb unbeantwortet (-6 Teamstimmung).`;
    state.news.unshift({
      id: makeCouncilId(),
      season: state.season,
      matchday: state.matchday,
      title: `Mannschaftsrat enttäuscht (${expiredTitle})`,
      body: `Der Wunsch des Mannschaftsrats blieb zu lange unbeantwortet. Die Mannschaft fühlt sich nicht gehört (-6 Teamstimmung).`,
      category: 'club',
    });
    if (state.news.length > 30) state.news = state.news.slice(0, 30);
    return { newRequest: null, expiredNote };
  }

  // If a request is already active, don't spawn a second one
  if (state.activeCouncilRequest) {
    return { newRequest: null, expiredNote: null };
  }

  // Cooldown: at least 5 weeks between requests (first one can appear from week 4)
  const lastWeek = state.lastCouncilRequestWeek ?? -2;
  if (currentWeek < 4 || currentWeek - lastWeek < 5) {
    return { newRequest: null, expiredNote: null };
  }

  // ~35% chance per eligible week (guaranteed after 9 weeks without one)
  const weeksSince = currentWeek - lastWeek;
  if (weeksSince < 9 && Math.random() >= 0.35) {
    return { newRequest: null, expiredNote: null };
  }

  const council = getTeamCouncilMembers(userClub);
  const spokesperson = council[0]?.name ?? 'Der Mannschaftskapitän';
  const tpl = WISH_TEMPLATES[Math.floor(Math.random() * WISH_TEMPLATES.length)];
  const scale = getTierCostScale(userLeague.tier);
  const fullCost = roundCost(tpl.baseFullCost * scale);
  const partialCost = roundCost(fullCost * 0.4);

  const request: TeamCouncilRequest = {
    id: makeCouncilId(),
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

  state.activeCouncilRequest = request;
  state.lastCouncilRequestWeek = currentWeek;

  return { newRequest: request, expiredNote: null };
}

/**
 * Resolves the active Team Council request with full, partial, or no fulfillment.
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

  next.activeCouncilRequest = null;

  const moodSign = option.moodDelta >= 0 ? `+${option.moodDelta}` : `${option.moodDelta}`;
  const outcomeTitle =
    choice === 'full'
      ? `Wunsch erfüllt: ${request.title}`
      : choice === 'partial'
        ? `Kompromiss beim Mannschaftsrat: ${request.title}`
        : `Wunsch abgelehnt: ${request.title}`;

  const outcomeBody =
    choice === 'full'
      ? `${nextClub.name} erfüllt den Wunsch des Mannschaftsrats vollständig (${option.cost.toLocaleString('de-DE')} €). Die Kabine ist begeistert (Teamstimmung ${moodSign})!`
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
