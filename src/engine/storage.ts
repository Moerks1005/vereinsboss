import type {
  Club,
  DataPackExport,
  GameState,
  League,
  MoodEvent,
  Player,
  TrialistOffer,
  YouthAcademyState,
} from './types';
import {
  createInitialYouthAcademy,
  YOUTH_AGE_GROUPS,
} from './youthAcademy';

const SAVE_STORAGE_KEY = 'vereinsboss_save_v1';

function migratePlayer(player: Player): Player {
  return {
    ...player,
    personality: player.personality ?? 'Teamplayer',
    assists: typeof player.assists === 'number' ? player.assists : 0,
    minutesPlayed:
      typeof player.minutesPlayed === 'number' ? player.minutesPlayed : 0,
    yellowCards:
      typeof player.yellowCards === 'number' ? player.yellowCards : 0,
    redCards: typeof player.redCards === 'number' ? player.redCards : 0,
  };
}

function migrateMoodEvent(event: MoodEvent | null | undefined): MoodEvent | null {
  if (!event || typeof event !== 'object') {
    return null;
  }
  const sign = event.moodDelta >= 0 ? `+${event.moodDelta}` : `${event.moodDelta}`;
  return {
    ...event,
    effectSummary:
      typeof event.effectSummary === 'string' && event.effectSummary.trim().length > 0
        ? event.effectSummary
        : `Teamstimmung ${sign}`,
  };
}

function isValidYouthAcademy(raw: unknown): raw is YouthAcademyState {
  if (!raw || typeof raw !== 'object') return false;
  const academy = raw as YouthAcademyState;
  if (!academy.teams || typeof academy.teams !== 'object') return false;
  for (const group of YOUTH_AGE_GROUPS) {
    const team = academy.teams[group];
    if (
      !team ||
      !Array.isArray(team.players) ||
      !team.league ||
      !Array.isArray(team.league.teams)
    ) {
      return false;
    }
  }
  return true;
}

function migrateGameState(rawState: GameState): GameState {
  const migratedClubs: Record<string, Club> = {};
  for (const [clubId, club] of Object.entries(rawState.clubs)) {
    if (!club || typeof club !== 'object') {
      continue;
    }
    migratedClubs[clubId] = {
      ...club,
      players: Array.isArray(club.players)
        ? club.players.map((player) => migratePlayer(player))
        : [],
    };
  }

  const migratedTrialists: TrialistOffer[] = Array.isArray(rawState.trialists)
    ? rawState.trialists.map((offer) => ({
        ...offer,
        player: migratePlayer(offer.player),
      }))
    : [];

  const migratedLastMoodEvent = migrateMoodEvent(rawState.lastMoodEvent);
  const migratedRecentMoodEvents: MoodEvent[] = Array.isArray(rawState.recentMoodEvents)
    ? rawState.recentMoodEvents
        .map((ev) => migrateMoodEvent(ev))
        .filter((ev): ev is MoodEvent => ev !== null)
    : migratedLastMoodEvent
      ? [migratedLastMoodEvent]
      : [];

  const userClub = migratedClubs[rawState.userClubId];
  const userLeague = userClub ? rawState.leagues[userClub.leagueId] : undefined;
  const userTier = userLeague?.tier ?? 8;

  let migratedYouthAcademy: YouthAcademyState;
  if (isValidYouthAcademy(rawState.youthAcademy)) {
    migratedYouthAcademy = {
      ...rawState.youthAcademy,
      activeScouting: rawState.youthAcademy.activeScouting ?? null,
      scoutedProspects: Array.isArray(rawState.youthAcademy.scoutedProspects)
        ? rawState.youthAcademy.scoutedProspects
        : [],
      trialDayCandidates: Array.isArray(rawState.youthAcademy.trialDayCandidates)
        ? rawState.youthAcademy.trialDayCandidates
        : [],
      trialDaysUsedThisSeason:
        typeof rawState.youthAcademy.trialDaysUsedThisSeason === 'number'
          ? rawState.youthAcademy.trialDaysUsedThisSeason
          : 0,
      lastTrialDayMatchday:
        typeof rawState.youthAcademy.lastTrialDayMatchday === 'number'
          ? rawState.youthAcademy.lastTrialDayMatchday
          : null,
      promotedCount:
        typeof rawState.youthAcademy.promotedCount === 'number'
          ? rawState.youthAcademy.promotedCount
          : 0,
      graduatedLastSeason: Array.isArray(rawState.youthAcademy.graduatedLastSeason)
        ? rawState.youthAcademy.graduatedLastSeason
        : [],
    };
  } else {
    migratedYouthAcademy = createInitialYouthAcademy(
      userClub ?? Object.values(migratedClubs)[0],
      userTier,
    );
  }

  return {
    ...rawState,
    clubs: migratedClubs,
    trialists: migratedTrialists,
    lastUserMatchReport: rawState.lastUserMatchReport ?? null,
    lastMoodEvent: migratedLastMoodEvent,
    recentMoodEvents: migratedRecentMoodEvents,
    moodEventDryStreak:
      typeof rawState.moodEventDryStreak === 'number'
        ? rawState.moodEventDryStreak
        : 0,
    youthAcademy: migratedYouthAcademy,
    seasonAttendanceTotal:
      typeof rawState.seasonAttendanceTotal === 'number'
        ? rawState.seasonAttendanceTotal
        : 0,
    seasonHomeMatches:
      typeof rawState.seasonHomeMatches === 'number'
        ? rawState.seasonHomeMatches
        : 0,
    seasonNetIncome:
      typeof rawState.seasonNetIncome === 'number'
        ? rawState.seasonNetIncome
        : 0,
  };
}

function sanitizeText(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)
    ? trimmed
    : fallback;
}

export function saveGameState(state: GameState): void {
  try {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Speicherfehler (z. B. privater Modus oder volles Kontingent) still abfangen
  }
}

export function loadGameState(): GameState | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof (parsed as GameState).version !== 'number' ||
      typeof (parsed as GameState).userClubId !== 'string' ||
      typeof (parsed as GameState).clubs !== 'object' ||
      (parsed as GameState).clubs === null ||
      typeof (parsed as GameState).leagues !== 'object' ||
      (parsed as GameState).leagues === null
    ) {
      return null;
    }
    return migrateGameState(parsed as GameState);
  } catch {
    return null;
  }
}

export function clearSavedGame(): void {
  try {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Fehler beim Löschen still abfangen
  }
}

export function exportDataPack(state: GameState): DataPackExport {
  const orderedLeagues: League[] =
    state.leagueOrder.length > 0
      ? state.leagueOrder
          .map((id) => state.leagues[id])
          .filter((league): league is League => Boolean(league))
      : Object.values(state.leagues);

  const leagues = orderedLeagues.map((league) => ({
    id: league.id,
    name: league.name,
    shortName: league.shortName,
    tier: league.tier,
    region: league.region,
  }));

  const clubs = Object.values(state.clubs).map((club) => ({
    id: club.id,
    name: club.name,
    shortName: club.shortName,
    town: club.town,
    stadiumName: club.stadiumName,
    primaryColor: club.primaryColor,
    secondaryColor: club.secondaryColor,
    leagueId: club.leagueId,
  }));

  return {
    version: state.version,
    name: `Vereinsboss Datenpaket – ${state.regionFocus}`,
    regionFocus: state.regionFocus,
    leagues,
    clubs,
  };
}

export function applyDataPack(
  state: GameState,
  pack: DataPackExport,
): { state: GameState; appliedClubs: number; appliedLeagues: number } {
  if (!pack || typeof pack !== 'object') {
    return { state, appliedClubs: 0, appliedLeagues: 0 };
  }

  let appliedLeagues = 0;
  const updatedLeagues: Record<string, League> = { ...state.leagues };

  if (Array.isArray(pack.leagues)) {
    for (const leagueEntry of pack.leagues) {
      if (!leagueEntry || typeof leagueEntry.id !== 'string') {
        continue;
      }
      const existing = updatedLeagues[leagueEntry.id];
      if (!existing) {
        continue;
      }

      updatedLeagues[leagueEntry.id] = {
        ...existing,
        name: sanitizeText(leagueEntry.name, existing.name),
        shortName: sanitizeText(leagueEntry.shortName, existing.shortName),
        region: sanitizeText(leagueEntry.region, existing.region),
      };
      appliedLeagues += 1;
    }
  }

  let appliedClubs = 0;
  const updatedClubs: Record<string, Club> = { ...state.clubs };

  if (Array.isArray(pack.clubs)) {
    for (const clubEntry of pack.clubs) {
      if (!clubEntry || typeof clubEntry.id !== 'string') {
        continue;
      }
      const existing = updatedClubs[clubEntry.id];
      if (!existing) {
        continue;
      }

      updatedClubs[clubEntry.id] = {
        ...existing,
        name: sanitizeText(clubEntry.name, existing.name),
        shortName: sanitizeText(clubEntry.shortName, existing.shortName),
        town: sanitizeText(clubEntry.town, existing.town),
        stadiumName: sanitizeText(clubEntry.stadiumName, existing.stadiumName),
        primaryColor: sanitizeColor(
          clubEntry.primaryColor,
          existing.primaryColor,
        ),
        secondaryColor: sanitizeColor(
          clubEntry.secondaryColor,
          existing.secondaryColor,
        ),
      };
      appliedClubs += 1;
    }
  }

  const nextRegionFocus = sanitizeText(pack.regionFocus, state.regionFocus);

  return {
    state: {
      ...state,
      regionFocus: nextRegionFocus,
      leagues: updatedLeagues,
      clubs: updatedClubs,
    },
    appliedClubs,
    appliedLeagues,
  };
}
