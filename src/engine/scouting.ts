import type {
  GameState,
  Player,
  Position,
  ScoutAgeFocus,
  ScoutReport,
  ScoutReportEntry,
  ScoutScope,
  SeniorScout,
  SeniorScoutingState,
} from './types';
import { GERMAN_FIRST_NAMES, GERMAN_LAST_NAMES } from './bavariaData.ts';
import { getExpectedMonthlyWage } from './contracts.ts';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function makeScoutId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.floor(Math.random() * 100000).toString(36)}`;
}

/**
 * Senior scouting unlocks from Landesliga (Tier 6) upwards.
 */
export function isSeniorScoutingUnlocked(tier: number): boolean {
  return clamp(tier, 1, 8) <= 6;
}

export function getMaxScoutsForTier(tier: number): number {
  const t = clamp(tier, 1, 8);
  if (t >= 7) return 0;
  if (t >= 5) return 1; // Landesliga & Bayernliga: 1 Scout
  if (t >= 3) return 2; // Regionalliga & 3. Liga: 2 Scouts
  return 3; // 1. & 2. Liga: 3 Scouts
}

export function getClubMonthlyScoutCosts(state: GameState): number {
  const scouts = state.scouting?.hiredScouts ?? [];
  return scouts.reduce((sum, s) => sum + Math.max(0, s.monthlyCost), 0);
}

/**
 * Deterministic hash in [-1, 1] for a given string key so unscouted perceived ratings
 * remain stable across renders without mutating state.
 */
function deterministicUnitNoise(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Map uint32 -> [-1, 1]
  const normalized = (hash >>> 0) / 4294967295;
  return normalized * 2 - 1;
}

/**
 * Returns the perceived/estimated rating for an external player (not yet in the user's squad)
 * or a trialist.
 * - Unscouted: up to ±25% uncertainty around the true rating.
 * - Scouted by a hired scout: narrowed to ±15% / ±10% / ±5% depending on scout level.
 */
export function getPerceivedPlayerRating(
  player: Pick<Player, 'id' | 'rating' | 'trueRating'>,
  state: GameState,
): { estimatedRating: number; accuracyPercent: number; isScouted: boolean } {
  const intel = state.scouting?.scoutedPlayers?.[player.id];
  if (intel) {
    return {
      estimatedRating: intel.estimatedRating,
      accuracyPercent: intel.accuracyPercent,
      isScouted: true,
    };
  }

  const trueVal = player.trueRating ?? player.rating;
  // Up to ±25% uncertainty when unscouted
  const noise = deterministicUnitNoise(`${player.id}_${state.userClubId}_est`);
  const raw = Math.round(trueVal * (1 + noise * 0.25));
  return {
    estimatedRating: clamp(raw, 10, 95),
    accuracyPercent: 25,
    isScouted: false,
  };
}

/**
 * Prepares a newly signed player for the 4-week Kennenlernphase (evaluation phase).
 * Their displayed rating starts at the manager/scout's initial estimate and converges
 * to their true rating over 4 weeks (up to ±25% difference).
 */
export function applySigningEvaluationPhase(
  player: Player,
  state: GameState,
  precomputedEstimate?: number,
): Player {
  const trueVal = player.trueRating ?? player.rating;
  const estimated =
    typeof precomputedEstimate === 'number'
      ? clamp(Math.round(precomputedEstimate), 10, 95)
      : getPerceivedPlayerRating(player, state).estimatedRating;

  // New signings start with a fresh club-entry loyalty (preserving individual/personality tendency)
  // so loyalty builds up over 3-5 seasons at the new club before reaching Urgestein (100).
  let entryLoyalty = Math.round(player.loyalty * 0.4 + 22 + Math.floor(Math.random() * 14));
  if (player.personality === 'Lokalpatriot') entryLoyalty += 8;
  else if (player.personality === 'Teamplayer' || player.personality === 'Anführer') entryLoyalty += 4;
  else if (player.personality === 'Egoist' || player.personality === 'Systemsprenger') entryLoyalty -= 8;

  return {
    ...player,
    trueRating: trueVal,
    initialEstimatedRating: estimated,
    rating: estimated,
    loyalty: clamp(entryLoyalty, 18, 65),
    evaluationWeeksLeft: 4,
  };
}

function getScoutMonthlyCostForTier(level: 1 | 2 | 3, tier: number): number {
  const t = clamp(tier, 1, 6);
  const baseMap: Record<number, [number, number, number]> = {
    6: [220, 420, 720],
    5: [380, 680, 1_150],
    4: [950, 1_750, 2_900],
    3: [2_800, 5_200, 8_800],
    2: [8_000, 15_000, 25_000],
    1: [20_000, 38_000, 62_000],
  };
  return (baseMap[t] ?? baseMap[6])[level - 1];
}

function buildScoutCandidate(
  level: 1 | 2 | 3,
  tier: number,
): Omit<SeniorScout, 'activeAssignment'> {
  const first =
    GERMAN_FIRST_NAMES[Math.floor(Math.random() * GERMAN_FIRST_NAMES.length)];
  const last =
    GERMAN_LAST_NAMES[Math.floor(Math.random() * GERMAN_LAST_NAMES.length)];
  const titles: Record<1 | 2 | 3, string> = {
    1: 'Regional-Scout',
    2: 'Verbands-Scout',
    3: 'Chef-Scout',
  };
  const accuracy: Record<1 | 2 | 3, number> = {
    1: 15,
    2: 10,
    3: 5,
  };

  return {
    id: makeScoutId('scout'),
    name: `${first} ${last}`,
    level,
    title: titles[level],
    monthlyCost: getScoutMonthlyCostForTier(level, tier),
    accuracyPercent: accuracy[level],
  };
}

export function generateScoutCandidates(tier: number): Omit<SeniorScout, 'activeAssignment'>[] {
  const t = clamp(tier, 1, 8);
  return [
    buildScoutCandidate(1, t),
    buildScoutCandidate(2, t),
    buildScoutCandidate(3, t),
  ];
}

export function createInitialScoutingState(tier: number): SeniorScoutingState {
  return {
    hiredScouts: [],
    availableCandidates: generateScoutCandidates(tier),
    reports: [],
    scoutedPlayers: {},
  };
}

export function ensureScoutingState(state: GameState): SeniorScoutingState {
  if (
    state.scouting &&
    Array.isArray(state.scouting.hiredScouts) &&
    Array.isArray(state.scouting.availableCandidates) &&
    Array.isArray(state.scouting.reports) &&
    state.scouting.scoutedPlayers
  ) {
    return state.scouting;
  }
  const userClub = state.clubs[state.userClubId];
  const tier = userClub ? (state.leagues[userClub.leagueId]?.tier ?? 8) : 8;
  const created = createInitialScoutingState(tier);
  state.scouting = created;
  return created;
}

export function hireScout(
  state: GameState,
  candidateId: string,
): { state: GameState; message?: string; error?: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return { state, error: 'Verein nicht gefunden.' };
  }

  if (!isSeniorScoutingUnlocked(userLeague.tier)) {
    return {
      state,
      error: 'Scouts können erst ab der Landesliga eingestellt werden.',
    };
  }

  const maxScouts = getMaxScoutsForTier(userLeague.tier);
  const currentScouting = ensureScoutingState(structuredClone(state));
  if (currentScouting.hiredScouts.length >= maxScouts) {
    return {
      state,
      error: `Maximale Anzahl Scouts (${maxScouts}) für die ${userLeague.name} erreicht.`,
    };
  }

  const candidate = currentScouting.availableCandidates.find((c) => c.id === candidateId);
  if (!candidate) {
    return { state, error: 'Scout-Kandidat nicht mehr verfügbar.' };
  }

  if (userClub.cash < 0) {
    return {
      state,
      error: 'Konto im Dispo: Neue Scouts können erst wieder im Plus eingestellt werden.',
    };
  }

  const next = structuredClone(state);
  const scouting = ensureScoutingState(next);
  const picked = scouting.availableCandidates.find((c) => c.id === candidateId);
  if (!picked) return { state, error: 'Scout-Kandidat nicht mehr verfügbar.' };

  scouting.hiredScouts.push({
    ...picked,
    activeAssignment: null,
  });
  scouting.availableCandidates = scouting.availableCandidates.filter(
    (c) => c.id !== candidateId,
  );
  // Replenish candidate pool
  scouting.availableCandidates.push(buildScoutCandidate(picked.level, userLeague.tier));

  next.news.unshift({
    id: makeScoutId('news'),
    season: next.season,
    matchday: next.matchday,
    title: `Neuer Scout verpflichtet: ${picked.name}`,
    body: `${picked.title} ${picked.name} unterstützt ab sofort die Spielersuche (${picked.monthlyCost.toLocaleString('de-DE')} €/Mo., Genauigkeit ±${picked.accuracyPercent}%).`,
    category: 'recruiting',
  });
  if (next.news.length > 30) next.news = next.news.slice(0, 30);

  return {
    state: next,
    message: `${picked.title} ${picked.name} wurde eingestellt!`,
  };
}

export function fireScout(
  state: GameState,
  scoutId: string,
): { state: GameState; message?: string } {
  const next = structuredClone(state);
  const scouting = ensureScoutingState(next);
  const target = scouting.hiredScouts.find((s) => s.id === scoutId);
  if (!target) return { state };

  scouting.hiredScouts = scouting.hiredScouts.filter((s) => s.id !== scoutId);
  return {
    state: next,
    message: `Vertrag mit Scout ${target.name} wurde beendet.`,
  };
}

export function startScoutAssignment(
  state: GameState,
  scoutId: string,
  position: 'ALL' | Position,
  ageFocus: ScoutAgeFocus,
  scope: ScoutScope,
): { state: GameState; message?: string; error?: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return { state, error: 'Verein nicht gefunden.' };
  }

  if (!isSeniorScoutingUnlocked(userLeague.tier)) {
    return { state, error: 'Scouting ist erst ab der Landesliga verfügbar.' };
  }

  const next = structuredClone(state);
  const scouting = ensureScoutingState(next);
  const scout = scouting.hiredScouts.find((s) => s.id === scoutId);
  if (!scout) {
    return { state, error: 'Scout nicht gefunden.' };
  }
  if (scout.activeAssignment) {
    return { state, error: `${scout.name} ist bereits auf einem Auftrag unterwegs.` };
  }

  const duration = scout.level >= 3 ? 2 : 3;
  const currentWeek = next.currentWeek ?? 1;
  scout.activeAssignment = {
    id: makeScoutId('assign'),
    position,
    ageFocus,
    scope,
    startedWeek: currentWeek,
    completesAtWeek: Math.min(52, currentWeek + duration),
  };

  return {
    state: next,
    message: `${scout.name} ist jetzt auf Spielersuche (Bericht in ${duration} Wochen).`,
  };
}

const AGE_FOCUS_LABELS: Record<ScoutAgeFocus, string> = {
  any: 'Alle Altersklassen',
  young: 'Talente (≤ 22 J.)',
  prime: 'Bestes Alter (23–28 J.)',
  experienced: 'Erfahren (29+ J.)',
};

const SCOPE_LABELS: Record<ScoutScope, string> = {
  same_league: 'Eigene Liga',
  neighboring: 'Nachbarligen',
  higher_league: 'Höhere Liga',
};

/**
 * Completes any senior scout assignments due this week.
 * Mutates the cloned GameState inside advanceWeek.
 */
export function processWeeklySeniorScouting(
  state: GameState,
  currentWeek: number,
): ScoutReport[] {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague || !isSeniorScoutingUnlocked(userLeague.tier)) {
    return [];
  }

  const scouting = ensureScoutingState(state);
  const completedReports: ScoutReport[] = [];

  for (const scout of scouting.hiredScouts) {
    const assign = scout.activeAssignment;
    if (!assign || currentWeek < assign.completesAtWeek) continue;

    // Collect candidate leagues based on scope
    const targetLeagues = Object.values(state.leagues).filter((lg) => {
      if (assign.scope === 'same_league') return lg.id === userLeague.id;
      if (assign.scope === 'higher_league') {
        return lg.tier === Math.max(1, userLeague.tier - 1);
      }
      // neighboring
      return Math.abs(lg.tier - userLeague.tier) <= 1;
    });

    const pool: { player: Player; clubId: string; clubName: string; leagueName: string }[] =
      [];

    for (const lg of targetLeagues) {
      for (const cid of lg.clubIds) {
        if (cid === userClub.id) continue;
        const c = state.clubs[cid];
        if (!c) continue;
        for (const p of c.players) {
          if (assign.position !== 'ALL' && p.position !== assign.position) continue;
          if (assign.ageFocus === 'young' && p.age > 22) continue;
          if (assign.ageFocus === 'prime' && (p.age < 23 || p.age > 28)) continue;
          if (assign.ageFocus === 'experienced' && p.age < 29) continue;
          pool.push({
            player: p,
            clubId: c.id,
            clubName: c.name,
            leagueName: lg.shortName,
          });
        }
      }
    }

    // Score candidates: higher scouts spot stronger & better-fitting players
    const scored = pool.map((item) => {
      const roleBonus =
        item.player.playingTimeRole === 'Bankdrücker'
          ? 5
          : item.player.playingTimeRole === 'Rotation'
            ? 2
            : 0;
      const noise = (Math.random() - 0.5) * (12 - scout.level * 2.5);
      return {
        ...item,
        score: item.player.rating + roleBonus + noise,
      };
    });
    scored.sort((a, b) => b.score - a.score);

    const reportCount = scout.level >= 3 ? 5 : scout.level === 2 ? 4 : 3;
    const picked = scored.slice(0, reportCount);

    const entries: ScoutReportEntry[] = picked.map((item) => {
      const trueVal = item.player.trueRating ?? item.player.rating;
      const errFrac = scout.accuracyPercent / 100;
      const noise = (Math.random() * 2 - 1) * errFrac;
      const estRating = clamp(Math.round(trueVal * (1 + noise)), 10, 95);

      // Save scouted intel so RecruitingView shows the refined estimate!
      scouting.scoutedPlayers[item.player.id] = {
        estimatedRating: estRating,
        accuracyPercent: scout.accuracyPercent,
        scoutedWeek: currentWeek,
        scoutedSeason: state.season,
      };

      let recommendation = 'Solide Verstärkung für euren Kader.';
      if (item.player.playingTimeRole === 'Bankdrücker') {
        recommendation = 'Kaum Spielzeit beim aktuellen Verein – sehr gute Wechselchance!';
      } else if (item.player.age <= 21 && item.player.truePotential >= trueVal + 8) {
        recommendation = 'Hochinteressantes Entwicklungspotenzial für die Zukunft.';
      } else if (estRating >= (userClub.players[0]?.rating ?? 40) + 2) {
        recommendation = 'Sofortiger Leistungsträger auf dieser Position.';
      } else if (item.player.loyalty <= 40) {
        recommendation = 'Offen für einen Tapetenwechsel – gesprächsbereit.';
      }

      return {
        playerId: item.player.id,
        clubId: item.clubId,
        clubName: item.clubName,
        leagueName: item.leagueName,
        playerName: item.player.name,
        position: item.player.position,
        age: item.player.age,
        estimatedRating: estRating,
        accuracyPercent: scout.accuracyPercent,
        playingTimeRole: item.player.playingTimeRole,
        expectedWage: getExpectedMonthlyWage(item.player, userLeague.tier),
        recommendation,
      };
    });

    const posLabel = assign.position === 'ALL' ? 'Alle Pos.' : assign.position;
    const focusLabel = `${posLabel} · ${AGE_FOCUS_LABELS[assign.ageFocus]} · ${SCOPE_LABELS[assign.scope]}`;

    const report: ScoutReport = {
      id: makeScoutId('rep'),
      scoutName: scout.name,
      scoutLevel: scout.level,
      completedWeek: currentWeek,
      season: state.season,
      focusLabel,
      entries,
    };

    scouting.reports.unshift(report);
    if (scouting.reports.length > 6) {
      scouting.reports = scouting.reports.slice(0, 6);
    }

    scout.activeAssignment = null;
    completedReports.push(report);

    state.news.unshift({
      id: makeScoutId('news'),
      season: state.season,
      matchday: state.matchday,
      title: `Scout-Bericht eingetroffen (${scout.name})`,
      body: `${scout.name} hat ${entries.length} passende Spieler gefunden (${focusLabel}). Schaue im Scouting-Bereich vorbei!`,
      category: 'recruiting',
    });
    if (state.news.length > 30) state.news = state.news.slice(0, 30);
  }

  return completedReports;
}
