import type { GameState } from './types';
import {
  createCupCompetition,
  createInitialStandings,
  generateFacilitiesForTier,
  generateRelegationBattleSquad,
  generateRoundRobinFixtures,
  generateSeasonalFriendlies,
  generateTrialistOffer,
  getFacilityScore,
  getTierBudgets,
  getTierReputation,
  getTierStadiumCapacity,
  makeId,
  recalculatePlayingTimeRoles,
} from './generator.ts';
import { TOTAL_SEASON_WEEKS, getSeasonScheduleMap } from './calendar.ts';
import { advanceWeek, startNextSeason } from './simulation.ts';
import { initializeSquadContractsForTier } from './contracts.ts';
import { createInitialClubFinances } from './finances.ts';
import { createInitialScoutingState } from './scouting.ts';
import { createInitialYouthAcademy } from './youthAcademy.ts';
import { ensureClubRecords } from './history.ts';

export function setTestModeEnabled(state: GameState, enabled: boolean): GameState {
  return {
    ...state,
    testModeEnabled: enabled,
  };
}

/**
 * Moves the user's club directly into any target league with an adapted relegation-battle squad,
 * matching tier finances, facilities, contracts, and a fresh season schedule.
 */
export function testModeSwitchLeague(
  state: GameState,
  targetLeagueId: string,
): { state: GameState; message: string; error?: string } {
  const targetLeague = state.leagues[targetLeagueId];
  const userClub = state.clubs[state.userClubId];
  if (!targetLeague || !userClub) {
    return { state, message: '', error: 'Zielliga oder Verein nicht gefunden.' };
  }

  const next = structuredClone(state);
  const nextUserClub = next.clubs[next.userClubId];
  const oldLeague = next.leagues[nextUserClub.leagueId];
  const nextTargetLeague = next.leagues[targetLeagueId];

  if (!oldLeague || !nextTargetLeague) {
    return { state, message: '', error: 'Liga-Daten unvollständig.' };
  }

  // Swap club between leagues if moving to a different league
  if (oldLeague.id !== nextTargetLeague.id) {
    const swapOutId =
      nextTargetLeague.clubIds.find((cid) => cid !== nextUserClub.id) ??
      nextTargetLeague.clubIds[nextTargetLeague.clubIds.length - 1];
    if (swapOutId) {
      oldLeague.clubIds = oldLeague.clubIds.filter((cid) => cid !== nextUserClub.id);
      nextTargetLeague.clubIds = nextTargetLeague.clubIds.filter((cid) => cid !== swapOutId);
      oldLeague.clubIds.push(swapOutId);
      nextTargetLeague.clubIds.push(nextUserClub.id);

      if (next.clubs[swapOutId]) {
        next.clubs[swapOutId].leagueId = oldLeague.id;
      }
      nextUserClub.leagueId = nextTargetLeague.id;
    }
  }

  const tier = nextTargetLeague.tier;
  const budgets = getTierBudgets(tier);

  // Build adapted relegation-battle squad & tier-appropriate club setup
  nextUserClub.players = generateRelegationBattleSquad(tier, next.season);
  recalculatePlayingTimeRoles(nextUserClub);
  initializeSquadContractsForTier(nextUserClub, tier);
  nextUserClub.facilities = generateFacilitiesForTier(tier);
  nextUserClub.stadiumCapacity = getTierStadiumCapacity(tier);
  nextUserClub.reputation = getTierReputation(tier);
  nextUserClub.cash = tier >= 8 ? 5_000 : budgets.cash;
  nextUserClub.wageBudget = budgets.wageBudget;
  nextUserClub.transferBudget = budgets.transferBudget;
  nextUserClub.teamMood = 66;
  nextUserClub.finances = createInitialClubFinances(nextUserClub, tier);

  // Regenerate fixtures & standings for all leagues so the season starts cleanly
  for (const lid of next.leagueOrder) {
    const lg = next.leagues[lid];
    lg.fixtures = generateRoundRobinFixtures(lid, lg.clubIds, next.season);
    lg.standings = createInitialStandings(lg.clubIds);
  }

  next.currentWeek = 1;
  next.matchday = 1;
  next.maxMatchdays = (nextTargetLeague.clubIds.length - 1) * 2;
  const schedule = getSeasonScheduleMap(next.maxMatchdays);
  next.matchdayWeeks = schedule.matchdayWeeks;
  next.cupRoundWeeks = schedule.cupRoundWeeks;
  next.phase = 'in_season';
  next.pendingTransfers = [];
  next.talkedPlayerIds = {};
  next.lastWeekSummaries = [];
  next.lastUserMatchReport = null;
  next.lastMoodEvent = null;
  next.recentMoodEvents = [];
  next.activeCouncilRequest = null;
  next.lastCouncilRequestWeek = undefined;
  next.councilMajorCountThisSeason = 0;
  next.councilMinorCountThisSeason = 0;
  next.seasonAttendanceTotal = 0;
  next.seasonHomeMatches = 0;
  next.seasonNetIncome = 0;

  next.scheduledFriendlies = generateSeasonalFriendlies(
    next.clubs,
    next.leagues,
    next.userClubId,
    next.season,
  );
  next.cup = createCupCompetition(next.clubs, next.leagues, next.userClubId, next.season);
  next.youthAcademy = createInitialYouthAcademy(nextUserClub, tier);
  next.scouting = createInitialScoutingState(tier);

  const avgFac =
    nextTargetLeague.clubIds.reduce(
      (sum, cid) => sum + getFacilityScore(next.clubs[cid].facilities),
      0,
    ) / Math.max(1, nextTargetLeague.clubIds.length);
  next.trialists = [
    generateTrialistOffer(nextUserClub, nextTargetLeague, next.season, 1, avgFac),
    generateTrialistOffer(nextUserClub, nextTargetLeague, next.season, 1, avgFac),
  ];

  // Update best league record if higher
  const records = ensureClubRecords(next);
  if (tier < records.bestLeagueTier) {
    records.bestLeagueTier = tier;
    records.bestLeagueName = nextTargetLeague.name;
  }

  next.news.unshift({
    id: makeId('news'),
    season: next.season,
    matchday: 1,
    title: `Testmodus: Wechsel in die ${nextTargetLeague.name}`,
    body: `${nextUserClub.name} startet ab sofort mit einem angepassten Abstiegskampf-Kader in der ${nextTargetLeague.name} (Tier ${tier}).`,
    category: 'league',
  });
  if (next.news.length > 30) next.news = next.news.slice(0, 30);

  return {
    state: next,
    message: `Testmodus: ${nextUserClub.name} spielt jetzt in der ${nextTargetLeague.name} (Abstiegskampf-Kader)!`,
  };
}

/**
 * Fast-forwards all remaining weeks of the current season until season_end.
 */
export function testModeSkipToSeasonEnd(state: GameState): GameState {
  let current = state;
  let guard = 0;
  while (current.phase !== 'season_end' && guard <= TOTAL_SEASON_WEEKS + 2) {
    current = advanceWeek(current);
    guard += 1;
  }
  return current;
}

/**
 * Simulates N complete seasons (finishing current season + transitioning to next season N times).
 */
export function testModeSkipSeasons(state: GameState, seasonCount: number): GameState {
  const count = Math.max(1, Math.min(10, Math.floor(seasonCount)));
  let current = state;

  for (let i = 0; i < count; i++) {
    current = testModeSkipToSeasonEnd(current);
    current = startNextSeason(current);
  }

  return current;
}
