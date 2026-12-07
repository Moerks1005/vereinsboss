import type { Club, GameState, Player } from './types';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Contracts & Aufwandsentschädigungen unlock from Landesliga (Tier 6) upwards.
 * Tier 8 (Kreisliga) & Tier 7 (Bezirksliga) remain pure amateur football without wages.
 */
export function hasContractsForTier(tier: number): boolean {
  return clamp(tier, 1, 8) <= 6;
}

export function getTierContractStageLabel(tier: number): string {
  const t = clamp(tier, 1, 8);
  if (t >= 7) return 'Amateurfußball (ohne Gehalt)';
  if (t === 6) return 'Aufwandsentschädigung (Landesliga)';
  if (t === 5) return 'Aufwandsentschädigung / Halbprofi (Bayernliga)';
  if (t === 4) return 'Semi-Profi (Regionalliga)';
  return 'Profifußball';
}

const TIER_BASE_MONTHLY_WAGE: Record<number, number> = {
  8: 0,
  7: 0,
  6: 180, // Landesliga: Aufwandsentschädigung (~100 - 380 €/Mo)
  5: 420, // Bayernliga: gehobene Aufwandsentschädigung (~220 - 850 €/Mo)
  4: 1_500, // Regionalliga: Semi-Profi (~800 - 3.200 €/Mo)
  3: 6_500, // 3. Liga: Profi (~3.500 - 14.000 €/Mo)
  2: 24_000, // 2. Liga: Profi (~12.000 - 50.000 €/Mo)
  1: 75_000, // 1. Liga: Top-Profi (~40.000 - 170.000 €/Mo)
};

const TIER_MID_RATING: Record<number, number> = {
  1: 83,
  2: 75,
  3: 67,
  4: 60,
  5: 52,
  6: 43,
  7: 33,
  8: 23,
};

function roundWageForTier(raw: number, tier: number): number {
  if (raw <= 0) return 0;
  const step =
    tier >= 6 ? 25 : tier === 5 ? 50 : tier === 4 ? 100 : tier === 3 ? 250 : 1000;
  return Math.max(step, Math.round(raw / step) * step);
}

export function getWageStepForTier(tier: number): number {
  const t = clamp(tier, 1, 8);
  if (t >= 7) return 0;
  if (t === 6) return 25;
  if (t === 5) return 50;
  if (t === 4) return 100;
  if (t === 3) return 250;
  return 1_000;
}

/**
 * Computes a realistic expected monthly wage (Aufwandsentschädigung / Gehalt)
 * for a player based on league tier, rating, role and age.
 */
export function getExpectedMonthlyWage(
  player: Pick<Player, 'rating' | 'age' | 'playingTimeRole' | 'trueRating'>,
  tier: number,
  useDisplayRating = false,
): number {
  const t = clamp(tier, 1, 8);
  if (!hasContractsForTier(t)) return 0;

  const base = TIER_BASE_MONTHLY_WAGE[t] ?? 180;
  const midRating = TIER_MID_RATING[t] ?? 43;
  const effectiveRating = useDisplayRating
    ? player.rating
    : (player.trueRating ?? player.rating);

  const ratingDiff = effectiveRating - midRating;
  // Each rating point above/below tier mid shifts wage ~6.5%
  const ratingMult = clamp(1 + ratingDiff * 0.068, 0.45, 2.35);

  const ageMult =
    player.age <= 19 ? 0.78 : player.age <= 22 ? 0.92 : player.age >= 33 ? 0.85 : 1.0;

  const roleMult =
    player.playingTimeRole === 'Stammspieler'
      ? 1.12
      : player.playingTimeRole === 'Bankdrücker'
        ? 0.84
        : 1.0;

  return roundWageForTier(base * ratingMult * ageMult * roleMult, t);
}

/**
 * Calculates total monthly player wages for a club.
 */
export function getClubMonthlyWages(club: Club, tier: number): number {
  if (!hasContractsForTier(tier)) return 0;
  return club.players.reduce((sum, p) => sum + Math.max(0, p.monthlyWage ?? 0), 0);
}

/**
 * Initializes realistic contracts for a club's squad when starting in Tier <= 6.
 */
export function initializeSquadContractsForTier(club: Club, tier: number): void {
  if (!hasContractsForTier(tier)) {
    for (const p of club.players) {
      p.monthlyWage = 0;
      p.contractSeasonsLeft = undefined;
    }
    return;
  }

  for (const p of club.players) {
    const expected = getExpectedMonthlyWage(p, tier);
    const variance = 0.88 + Math.random() * 0.22;
    p.monthlyWage = roundWageForTier(expected * variance, tier);
    p.contractSeasonsLeft = Math.floor(Math.random() * 3) + 1; // 1..3 seasons
  }
}

/**
 * Evaluates how a wage offer impacts recruiting chance (in percentage points).
 */
export function evaluateWageOfferBonus(
  offeredWage: number,
  expectedWage: number,
): { delta: number; impact: 'positive' | 'neutral' | 'negative'; detail: string } {
  if (expectedWage <= 0) {
    return {
      delta: 0,
      impact: 'neutral',
      detail: 'Reiner Amateurfußball – kein Gehalt erforderlich',
    };
  }

  const ratio = offeredWage / expectedWage;
  const formattedOffer = `${offeredWage.toLocaleString('de-DE')} €/Mo`;
  const formattedExpected = `${expectedWage.toLocaleString('de-DE')} €/Mo`;

  if (offeredWage <= 0) {
    return {
      delta: -26,
      impact: 'negative',
      detail: `Kein Gehalt geboten (erwartet ca. ${formattedExpected}) (-26%)`,
    };
  }

  if (ratio >= 1.35) {
    const delta = Math.round(clamp((ratio - 1) * 42, 16, 32));
    return {
      delta,
      impact: 'positive',
      detail: `Top-Gehaltsangebot: ${formattedOffer} (erwartet ca. ${formattedExpected}) (+${delta}%)`,
    };
  }

  if (ratio >= 1.08) {
    const delta = Math.round(clamp((ratio - 1) * 45, 5, 18));
    return {
      delta,
      impact: 'positive',
      detail: `Attraktives Gehalt: ${formattedOffer} (erwartet ca. ${formattedExpected}) (+${delta}%)`,
    };
  }

  if (ratio >= 0.9) {
    return {
      delta: 2,
      impact: 'neutral',
      detail: `Faires Gehalt: ${formattedOffer} (erwartet ca. ${formattedExpected}) (+2%)`,
    };
  }

  if (ratio >= 0.72) {
    const delta = -Math.round((0.92 - ratio) * 70);
    return {
      delta,
      impact: 'negative',
      detail: `Gehalt unter Erwartung: ${formattedOffer} statt ca. ${formattedExpected} (${delta}%)`,
    };
  }

  return {
    delta: -22,
    impact: 'negative',
    detail: `Deutlich zu niedriges Gehalt: ${formattedOffer} statt ca. ${formattedExpected} (-22%)`,
  };
}

/**
 * Checks whether an existing squad player is underpaid relative to their tier expectations.
 */
export function isPlayerUnderpaid(player: Player, tier: number): boolean {
  if (!hasContractsForTier(tier)) return false;
  const expected = getExpectedMonthlyWage(player, tier);
  if (expected <= 0) return false;
  const current = player.monthlyWage ?? 0;
  return current < expected * 0.76;
}

/**
 * Allows the user to offer a new contract / wage raise to one of their own players.
 */
export function offerPlayerContract(
  state: GameState,
  playerId: string,
  newMonthlyWage: number,
  contractSeasons = 2,
): { state: GameState; accepted: boolean; message: string; error?: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return { state, accepted: false, message: '', error: 'Verein nicht gefunden.' };
  }

  if (!hasContractsForTier(userLeague.tier)) {
    return {
      state,
      accepted: false,
      message: '',
      error: 'Verträge & Aufwandsentschädigungen sind erst ab der Landesliga möglich.',
    };
  }

  const player = userClub.players.find((p) => p.id === playerId);
  if (!player) {
    return { state, accepted: false, message: '', error: 'Spieler nicht gefunden.' };
  }

  const cleanWage = Math.max(0, Math.round(newMonthlyWage));
  const cleanSeasons = clamp(Math.round(contractSeasons), 1, 4);
  const expected = getExpectedMonthlyWage(player, userLeague.tier);
  const currentWage = player.monthlyWage ?? 0;

  // Player accepts if offer is >= 85% of expected (or >= 80% with high loyalty / good mood)
  const moodAdjust = userClub.teamMood >= 75 ? -0.05 : userClub.teamMood < 50 ? 0.08 : 0;
  const loyaltyAdjust = player.loyalty >= 75 ? -0.05 : 0;
  const minAcceptRatio = clamp(0.86 + moodAdjust + loyaltyAdjust, 0.75, 0.96);
  const minAcceptWage = Math.max(currentWage, Math.round(expected * minAcceptRatio));

  if (cleanWage < minAcceptWage) {
    return {
      state,
      accepted: false,
      message: `${player.name} lehnt das Angebot (${cleanWage.toLocaleString('de-DE')} €/Mo) ab – er stellt sich mindestens ca. ${minAcceptWage.toLocaleString('de-DE')} €/Mo vor.`,
    };
  }

  const next = structuredClone(state);
  const nextClub = next.clubs[next.userClubId];
  const nextPlayer = nextClub.players.find((p) => p.id === playerId);
  if (!nextPlayer) {
    return { state, accepted: false, message: '', error: 'Spieler nicht gefunden.' };
  }

  const moraleBoost = cleanWage >= expected * 1.15 ? 16 : cleanWage >= expected ? 11 : 7;
  nextPlayer.monthlyWage = cleanWage;
  nextPlayer.contractSeasonsLeft = cleanSeasons;
  nextPlayer.morale = clamp((nextPlayer.morale ?? 72) + moraleBoost, 10, 100);
  nextPlayer.unhappyWeeks = 0;
  if (nextPlayer.leaveReason?.toLowerCase().includes('gehalt') || nextPlayer.morale >= 60) {
    nextPlayer.wantsToLeave = false;
    nextPlayer.leaveReason = undefined;
  }

  next.news.unshift({
    id: `news_ctr_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999).toString(36)}`,
    season: next.season,
    matchday: next.matchday,
    title: `Vertrag verlängert: ${nextPlayer.name}`,
    body: `${nextPlayer.name} unterschreibt für ${cleanSeasons} ${cleanSeasons === 1 ? 'Saison' : 'Saisons'} bei ${nextClub.name} (${cleanWage.toLocaleString('de-DE')} €/Monat). Seine Zufriedenheit steigt spürbar!`,
    category: 'club',
  });
  if (next.news.length > 30) {
    next.news = next.news.slice(0, 30);
  }

  return {
    state: next,
    accepted: true,
    message: `${nextPlayer.name} hat den Vertrag über ${cleanWage.toLocaleString('de-DE')} €/Mo (${cleanSeasons} ${cleanSeasons === 1 ? 'Saison' : 'Saisons'}) unterschrieben!`,
  };
}
