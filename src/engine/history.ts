import type {
  AllTimePlayerRecord,
  Club,
  ClubRecords,
  GameState,
  League,
  MatchEventNote,
  Player,
} from './types';

export function createInitialClubRecords(
  club: Club,
  league: League,
  season: number,
): ClubRecords {
  const playerStats: Record<string, AllTimePlayerRecord> = {};
  for (const p of club.players) {
    playerStats[p.id] = {
      playerId: p.id,
      name: p.name,
      position: p.position,
      joinedSeason: p.joinedSeason ?? season,
      lastSeason: season,
      seasonsAtClub: Math.max(1, season - (p.joinedSeason ?? season) + 1),
      appearances: p.appearances ?? 0,
      starts: p.starts ?? 0,
      goals: p.goals ?? 0,
      assists: p.assists ?? 0,
      yellowCards: p.yellowCards ?? 0,
      redCards: p.redCards ?? 0,
      peakRating: p.trueRating ?? p.rating,
      isActive: true,
    };
  }

  return {
    totalMatches: 0,
    totalWins: 0,
    totalDraws: 0,
    totalLosses: 0,
    totalGoalsFor: 0,
    totalGoalsAgainst: 0,
    highestWin: null,
    highestLoss: null,
    highestAttendance: null,
    bestLeagueTier: league.tier,
    bestLeagueName: league.name,
    promotions: 0,
    relegations: 0,
    championships: 0,
    cupTitles: 0,
    longestWinStreak: 0,
    currentWinStreak: 0,
    longestUnbeatenStreak: 0,
    currentUnbeatenStreak: 0,
    mostGoalsInSeason: null,
    mostAssistsInSeason: null,
    playerStats,
  };
}

export function ensureClubRecords(state: GameState): ClubRecords {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;

  if (state.clubRecords && state.clubRecords.playerStats) {
    return state.clubRecords;
  }

  const fallbackLeague: League = userLeague ?? {
    id: 'kl_wue_1',
    name: 'Kreisliga',
    shortName: 'KL',
    tier: 8,
    region: '',
    isAmateur: true,
    promotionSpots: 1,
    promotionPlayoffSpots: 1,
    relegationPlayoffSpots: 0,
    relegationSpots: 2,
    clubIds: [],
    fixtures: [],
    standings: [],
  };

  const records = createInitialClubRecords(
    userClub ?? Object.values(state.clubs)[0],
    fallbackLeague,
    state.season,
  );

  // Backfill from existing season history if migrating an older save
  for (const h of state.history ?? []) {
    if (h.tier < records.bestLeagueTier) {
      records.bestLeagueTier = h.tier;
      records.bestLeagueName = h.leagueName;
    }
    if (h.promoted) records.promotions += 1;
    if (h.relegated) records.relegations += 1;
    if (h.finalPosition === 1) records.championships += 1;
    if (h.cupResult === 'Pokalsieger!') records.cupTitles += 1;
  }

  state.clubRecords = records;
  return records;
}

/**
 * Records an official user match (league or cup) and updates club & player all-time stats.
 * Mutates state.clubRecords in place.
 */
export function recordOfficialUserMatch(
  state: GameState,
  params: {
    userGoals: number;
    opponentGoals: number;
    opponentName: string;
    attendance: number;
    isHome: boolean;
    competitionName: string;
    matchday: number;
    starters: Player[];
    subs: Player[];
    events: MatchEventNote[];
  },
): void {
  const records = ensureClubRecords(state);
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return;

  const {
    userGoals,
    opponentGoals,
    opponentName,
    attendance,
    isHome,
    competitionName,
    matchday,
    starters,
    subs,
    events,
  } = params;

  records.totalMatches += 1;
  records.totalGoalsFor += userGoals;
  records.totalGoalsAgainst += opponentGoals;

  const diff = userGoals - opponentGoals;
  const scoreStr = `${userGoals}:${opponentGoals}`;

  if (diff > 0) {
    records.totalWins += 1;
    records.currentWinStreak += 1;
    records.currentUnbeatenStreak += 1;
    records.longestWinStreak = Math.max(records.longestWinStreak, records.currentWinStreak);
    records.longestUnbeatenStreak = Math.max(
      records.longestUnbeatenStreak,
      records.currentUnbeatenStreak,
    );

    if (
      !records.highestWin ||
      diff > records.highestWin.goalDiff ||
      (diff === records.highestWin.goalDiff && userGoals > Number(records.highestWin.score.split(':')[0] ?? 0))
    ) {
      records.highestWin = {
        score: scoreStr,
        opponent: opponentName,
        season: state.season,
        matchday,
        competition: competitionName,
        goalDiff: diff,
      };
    }
  } else if (diff === 0) {
    records.totalDraws += 1;
    records.currentWinStreak = 0;
    records.currentUnbeatenStreak += 1;
    records.longestUnbeatenStreak = Math.max(
      records.longestUnbeatenStreak,
      records.currentUnbeatenStreak,
    );
  } else {
    records.totalLosses += 1;
    records.currentWinStreak = 0;
    records.currentUnbeatenStreak = 0;

    const absDiff = Math.abs(diff);
    if (!records.highestLoss || absDiff > records.highestLoss.goalDiff) {
      records.highestLoss = {
        score: scoreStr,
        opponent: opponentName,
        season: state.season,
        matchday,
        competition: competitionName,
        goalDiff: absDiff,
      };
    }
  }

  if (
    isHome &&
    (!records.highestAttendance || attendance > records.highestAttendance.attendance)
  ) {
    records.highestAttendance = {
      attendance,
      opponent: opponentName,
      season: state.season,
      competition: competitionName,
    };
  }

  // Ensure every active user player is tracked and update appearances/starts
  const upsertPlayer = (p: Player): AllTimePlayerRecord => {
    let rec = records.playerStats[p.id];
    if (!rec) {
      rec = {
        playerId: p.id,
        name: p.name,
        position: p.position,
        joinedSeason: p.joinedSeason ?? state.season,
        lastSeason: state.season,
        seasonsAtClub: Math.max(1, state.season - (p.joinedSeason ?? state.season) + 1),
        appearances: 0,
        starts: 0,
        goals: 0,
        assists: 0,
        yellowCards: 0,
        redCards: 0,
        peakRating: p.trueRating ?? p.rating,
        isActive: true,
      };
      records.playerStats[p.id] = rec;
    }
    rec.lastSeason = state.season;
    rec.seasonsAtClub = Math.max(rec.seasonsAtClub, state.season - rec.joinedSeason + 1);
    rec.peakRating = Math.max(rec.peakRating, p.trueRating ?? p.rating);
    rec.isActive = true;
    return rec;
  };

  for (const p of starters) {
    const rec = upsertPlayer(p);
    rec.appearances += 1;
    rec.starts += 1;
  }
  for (const p of subs) {
    const rec = upsertPlayer(p);
    rec.appearances += 1;
  }

  // Map event goals/assists/cards to user players
  const userPlayerByName = new Map<string, Player>();
  for (const p of userClub.players) {
    userPlayerByName.set(p.name, p);
  }

  for (const ev of events) {
    if (ev.clubId !== userClub.id) continue;
    const pl = userPlayerByName.get(ev.playerName);
    if (pl) {
      const rec = upsertPlayer(pl);
      if (ev.type === 'goal') rec.goals += 1;
      else if (ev.type === 'yellow') rec.yellowCards += 1;
      else if (ev.type === 'red') rec.redCards += 1;
    }
    if (ev.type === 'goal' && ev.assistPlayerName) {
      const assister = userPlayerByName.get(ev.assistPlayerName);
      if (assister) {
        const aRec = upsertPlayer(assister);
        aRec.assists += 1;
      }
    }
  }
}

/**
 * Updates season-end milestones & single-season player records before season stats reset.
 */
export function recordSeasonEndMilestones(
  state: GameState,
  params: {
    oldLeague: League;
    newLeague: League;
    finalPosition: number;
    promoted: boolean;
    relegated: boolean;
    cupWinner: boolean;
  },
): void {
  const records = ensureClubRecords(state);
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return;

  const { oldLeague, newLeague, finalPosition, promoted, relegated, cupWinner } = params;

  if (newLeague.tier < records.bestLeagueTier) {
    records.bestLeagueTier = newLeague.tier;
    records.bestLeagueName = newLeague.name;
  }
  if (oldLeague.tier < records.bestLeagueTier) {
    records.bestLeagueTier = oldLeague.tier;
    records.bestLeagueName = oldLeague.name;
  }

  if (promoted) records.promotions += 1;
  if (relegated) records.relegations += 1;
  if (finalPosition === 1) records.championships += 1;
  if (cupWinner) records.cupTitles += 1;

  // Check single-season player records (goals & assists) before stats reset
  const activeIds = new Set<string>();
  for (const p of userClub.players) {
    activeIds.add(p.id);
    if (
      p.goals > 0 &&
      (!records.mostGoalsInSeason || p.goals > records.mostGoalsInSeason.goals)
    ) {
      records.mostGoalsInSeason = {
        playerName: p.name,
        goals: p.goals,
        season: state.season,
        leagueName: oldLeague.shortName,
      };
    }
    if (
      p.assists > 0 &&
      (!records.mostAssistsInSeason || p.assists > records.mostAssistsInSeason.assists)
    ) {
      records.mostAssistsInSeason = {
        playerName: p.name,
        assists: p.assists,
        season: state.season,
        leagueName: oldLeague.shortName,
      };
    }

    // Update tenure for players still at club
    const existing = records.playerStats[p.id];
    if (existing) {
      existing.lastSeason = state.season;
      existing.seasonsAtClub = Math.max(
        existing.seasonsAtClub,
        state.season - existing.joinedSeason + 1,
      );
      existing.peakRating = Math.max(existing.peakRating, p.trueRating ?? p.rating);
      existing.isActive = true;
    } else {
      records.playerStats[p.id] = {
        playerId: p.id,
        name: p.name,
        position: p.position,
        joinedSeason: p.joinedSeason ?? state.season,
        lastSeason: state.season,
        seasonsAtClub: Math.max(1, state.season - (p.joinedSeason ?? state.season) + 1),
        appearances: p.appearances,
        starts: p.starts,
        goals: p.goals,
        assists: p.assists,
        yellowCards: p.yellowCards,
        redCards: p.redCards,
        peakRating: p.trueRating ?? p.rating,
        isActive: true,
      };
    }
  }

  // Mark departed/retired players as inactive
  for (const rec of Object.values(records.playerStats)) {
    if (!activeIds.has(rec.playerId)) {
      rec.isActive = false;
    }
  }
}
