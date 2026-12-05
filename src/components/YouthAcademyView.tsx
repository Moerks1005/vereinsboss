import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  GraduationCap,
  Lock,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  GameState,
  Position,
  YouthAgeGroup,
  YouthPlayer,
  YouthPlayerOrigin,
  YouthScoutFocus,
} from '../engine/types';
import {
  MAX_TRIAL_DAYS_PER_SEASON,
  TRIAL_DAY_COOLDOWN_MATCHDAYS,
  YOUTH_AGE_GROUPS,
  YOUTH_SCOUTING_DURATION_MATCHDAYS,
  canOrganizeTrialDay,
  canYouthPlayerDebut,
  getLeagueDebutRule,
  getTrialDayCost,
  getYouthScoutingCost,
  getYouthTeamAverageRating,
  isYouthPlayerOutgrowingLeague,
} from '../engine/youthAcademy';
import { getWeekInfo } from '../engine/calendar';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { formatEuro, getPositionClass } from './formatters';
import '../styles/youth-academy.css';

export interface YouthAcademyViewProps {
  state: GameState;
  onPromoteYouthPlayer: (youthPlayerId: string) => void;
  onStartYouthScouting: (focus: YouthScoutFocus, targetGroup: YouthAgeGroup | 'ALL') => void;
  onSignYouthProspect: (prospectId: string) => void;
  onDismissYouthProspect: (prospectId: string) => void;
  onOrganizeTrialDay: () => void;
  onAcceptTrialDayPlayer: (candidateId: string) => void;
  onDeclineTrialDayPlayer: (candidateId: string) => void;
}

type YouthSubTab = 'teams' | 'scouting' | 'trials';

const POS_ORDER: Record<Position, number> = {
  TW: 0,
  ABW: 1,
  MIT: 2,
  STU: 3,
};

const SCOUT_FOCUS_OPTIONS: readonly { value: YouthScoutFocus; label: string }[] = [
  { value: 'ALL', label: 'Alle Pos.' },
  { value: 'TW', label: 'TW' },
  { value: 'ABW', label: 'ABW' },
  { value: 'MIT', label: 'MIT' },
  { value: 'STU', label: 'STU' },
];

const SCOUT_GROUP_OPTIONS: readonly { value: YouthAgeGroup | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'Alle Altersklassen' },
  { value: 'U15', label: 'U15' },
  { value: 'U16', label: 'U16' },
  { value: 'U17', label: 'U17' },
  { value: 'U18', label: 'U18' },
  { value: 'U19', label: 'U19' },
];

function getOriginLabel(origin: YouthPlayerOrigin): string {
  switch (origin) {
    case 'akademie':
      return 'Akademie';
    case 'scouting':
      return 'Scouting';
    case 'sichtungstag':
      return 'Sichtung';
  }
}

function getRatingChipClass(rating: number, avgRating: number): string {
  if (rating >= avgRating + 3) return 'rating-chip rating-chip--high';
  if (rating >= avgRating - 2) return 'rating-chip rating-chip--mid';
  return 'rating-chip';
}

function getShortLockLabel(tier: number): string {
  return tier <= 3 ? 'Ab 16 J. (DFB § 11a)' : 'Ab 17 J. (BFV)';
}

function sortYouthPlayers(players: YouthPlayer[]): YouthPlayer[] {
  return players.slice().sort((a, b) => {
    if (POS_ORDER[a.position] !== POS_ORDER[b.position]) {
      return POS_ORDER[a.position] - POS_ORDER[b.position];
    }
    return b.rating - a.rating;
  });
}

export function YouthAcademyView({
  state,
  onPromoteYouthPlayer,
  onStartYouthScouting,
  onSignYouthProspect,
  onDismissYouthProspect,
  onOrganizeTrialDay,
  onAcceptTrialDayPlayer,
  onDeclineTrialDayPlayer,
}: YouthAcademyViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const academy = state.youthAcademy;

  const [activeTab, setActiveTab] = useState<YouthSubTab>('teams');
  const [selectedGroup, setSelectedGroup] = useState<YouthAgeGroup>('U19');
  const [showStandings, setShowStandings] = useState(false);
  const [showRuleInfo, setShowRuleInfo] = useState(false);

  const [scoutFocus, setScoutFocus] = useState<YouthScoutFocus>('ALL');
  const [scoutTargetGroup, setScoutTargetGroup] = useState<YouthAgeGroup | 'ALL'>('ALL');

  const debutRule = useMemo(() => getLeagueDebutRule(userLeague.tier), [userLeague.tier]);
  const scoutingCost = useMemo(() => getYouthScoutingCost(userLeague.tier), [userLeague.tier]);
  const trialDayCost = useMemo(() => getTrialDayCost(userLeague.tier), [userLeague.tier]);
  const trialCheck = useMemo(() => canOrganizeTrialDay(state), [state]);

  const academyTotals = useMemo(() => {
    let totalPlayers = 0;
    let eligiblePlayers = 0;

    for (const group of YOUTH_AGE_GROUPS) {
      const team = academy.teams[group];
      totalPlayers += team.players.length;
      for (const player of team.players) {
        if (canYouthPlayerDebut(player, userLeague.tier).eligible) {
          eligiblePlayers += 1;
        }
      }
    }

    return { totalPlayers, eligiblePlayers };
  }, [academy.teams, userLeague.tier]);

  const groupSummaries = useMemo(() => {
    return YOUTH_AGE_GROUPS.map((group) => {
      const team = academy.teams[group];
      const rankIdx = team.league.teams.findIndex((row) => row.isUserTeam);
      return {
        group,
        playerCount: team.players.length,
        rank: rankIdx >= 0 ? rankIdx + 1 : 1,
      };
    });
  }, [academy.teams]);

  const selectedTeam = academy.teams[selectedGroup];
  const selectedAvgRating = useMemo(
    () => getYouthTeamAverageRating(selectedTeam),
    [selectedTeam],
  );
  const sortedPlayers = useMemo(
    () => sortYouthPlayers(selectedTeam.players),
    [selectedTeam.players],
  );

  const userLeagueRowIdx = selectedTeam.league.teams.findIndex((row) => row.isUserTeam);
  const userLeagueRank = userLeagueRowIdx >= 0 ? userLeagueRowIdx + 1 : 1;
  const userLeagueRow =
    userLeagueRowIdx >= 0 ? selectedTeam.league.teams[userLeagueRowIdx] : null;

  const lastResult = selectedTeam.league.lastResult;
  const lastResultOutcome = lastResult
    ? lastResult.userGoals > lastResult.opponentGoals
      ? 'win'
      : lastResult.userGoals === lastResult.opponentGoals
        ? 'draw'
        : 'loss'
    : null;

  const canStartScouting =
    state.phase !== 'season_end' &&
    !academy.activeScouting &&
    userClub.cash >= scoutingCost;

  const scoutingRemainingMatchdays = academy.activeScouting
    ? Math.max(0, academy.activeScouting.completesAtMatchday - state.matchday)
    : 0;

  const scoutingTargetWeek = academy.activeScouting
    ? state.matchdayWeeks?.[academy.activeScouting.completesAtMatchday]
    : undefined;
  const scoutingTargetWeekLabel =
    scoutingTargetWeek !== undefined
      ? `KW ${String(getWeekInfo(state.season, scoutingTargetWeek).kw).padStart(2, '0')}`
      : null;

  const trialNextMatchday =
    academy.lastTrialDayMatchday !== null
      ? academy.lastTrialDayMatchday + TRIAL_DAY_COOLDOWN_MATCHDAYS
      : null;
  const trialNextWeek =
    trialNextMatchday !== null ? state.matchdayWeeks?.[trialNextMatchday] : undefined;
  const trialNextWeekLabel =
    trialNextWeek !== undefined
      ? `KW ${String(getWeekInfo(state.season, trialNextWeek).kw).padStart(2, '0')}`
      : null;

  const scoutingProgressPct = academy.activeScouting
    ? Math.min(
        100,
        Math.max(
          12,
          Math.round(
            ((state.matchday - academy.activeScouting.startedMatchday) /
              Math.max(
                1,
                academy.activeScouting.completesAtMatchday -
                  academy.activeScouting.startedMatchday,
              )) *
              100,
          ),
        ),
      )
    : 0;

  const isAmateurRule = userLeague.tier >= 4;

  return (
    <div className="ya-root" style={{ gap: 12 }}>
      {/* Compact Header & Inline Summary Strip */}
      <div
        className="section-header"
        style={{
          marginBottom: 0,
          alignItems: 'center',
          gap: '8px 12px',
        }}
      >
        <h1 className="section-title" style={{ margin: 0 }}>
          Jugendakademie
        </h1>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          <span className="pill pill--neutral tnum" title="Ausbaustufe Jugendplatz">
            <GraduationCap size={12} aria-hidden="true" />
            Jugendplatz {userClub.facilities.youthPitch}/10
          </span>
          <span
            className="pill pill--neutral tnum"
            title={`U15–U19 · ${academy.promotedCount} hochgezogen`}
          >
            <Users size={12} aria-hidden="true" />
            {academyTotals.totalPlayers} Talente
          </span>
          <span
            className={`pill tnum ${
              academyTotals.eligiblePlayers > 0 ? 'pill--green' : 'pill--neutral'
            }`}
            title="Bereit für 1. Mannschaft"
          >
            <ShieldCheck size={12} aria-hidden="true" />
            {academyTotals.eligiblePlayers} Debütbereit
          </span>
          <span className="pill pill--neutral tnum" title={`Scouting ab ${formatEuro(scoutingCost)}`}>
            <Coins size={12} aria-hidden="true" />
            {formatEuro(userClub.cash)}
          </span>
          <button
            type="button"
            className={`pill ${isAmateurRule ? 'pill--gold' : 'pill--green'}`}
            style={{ cursor: 'pointer' }}
            aria-expanded={showRuleInfo}
            onClick={() => setShowRuleInfo((prev) => !prev)}
            title="Liga-Debütregel anzeigen"
          >
            <Scale size={12} aria-hidden="true" />
            <span>{debutRule.regulationName}</span>
            {showRuleInfo ? (
              <ChevronUp size={12} aria-hidden="true" />
            ) : (
              <ChevronDown size={12} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Debut Rule Info Box */}
      {showRuleInfo && (
        <section
          className={`ya-rule-box ${isAmateurRule ? 'ya-rule-box--amateur' : ''}`}
          style={{ padding: '10px 12px' }}
          aria-label="Liga-Debütregel"
        >
          <div className="ya-rule-box__body">
            <div className="ya-rule-box__head">
              <span className="ya-rule-box__title">
                Debütregel · {userLeague.name}
              </span>
              <span className={`pill ${isAmateurRule ? 'pill--gold' : 'pill--green'}`}>
                {debutRule.regulationName}
              </span>
            </div>
            <p className="ya-rule-box__summary">{debutRule.summary}</p>
            {debutRule.specialNote && (
              <p className="ya-rule-box__note">{debutRule.specialNote}</p>
            )}
          </div>
        </section>
      )}

      {/* 3 Main Sub-Tabs */}
      <nav className="ya-subtabs" role="tablist" aria-label="Jugendakademie Bereiche">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'teams'}
          className={`ya-subtab ${activeTab === 'teams' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('teams')}
        >
          <Users size={15} className="ya-subtab__icon" aria-hidden="true" />
          <span className="ya-subtab__label">Jugendteams</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'scouting'}
          className={`ya-subtab ${activeTab === 'scouting' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('scouting')}
        >
          <Search size={15} className="ya-subtab__icon" aria-hidden="true" />
          <span className="ya-subtab__label">Scouting</span>
          {academy.scoutedProspects.length > 0 && (
            <span className="ya-subtab__badge" title="Entdeckte Talente">
              {academy.scoutedProspects.length}
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trials'}
          className={`ya-subtab ${activeTab === 'trials' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('trials')}
        >
          <CalendarCheck size={15} className="ya-subtab__icon" aria-hidden="true" />
          <span className="ya-subtab__label">Sichtungstage</span>
          {academy.trialDayCandidates.length > 0 && (
            <span className="ya-subtab__badge" title="Sichtungstag-Kandidaten">
              {academy.trialDayCandidates.length}
            </span>
          )}
        </button>
      </nav>

      {/* TAB 1: JUGENDTEAMS (U15–U19) */}
      {activeTab === 'teams' && (
        <>
          {/* Age Group Pill Selector */}
          <div className="ya-age-grid" role="group" aria-label="Altersklasse wählen">
            {groupSummaries.map((item) => {
              const isSelected = selectedGroup === item.group;
              return (
                <button
                  key={item.group}
                  type="button"
                  className={`ya-age-pill ${isSelected ? 'is-active' : ''}`}
                  aria-pressed={isSelected}
                  aria-label={`${item.group}: ${item.playerCount} Spieler, Platz ${item.rank}`}
                  onClick={() => setSelectedGroup(item.group)}
                >
                  <span className="ya-age-pill__group">{item.group}</span>
                  <span className="ya-age-pill__meta">
                    <span className="ya-age-pill__meta-item">#{item.rank}</span>
                    <span className="ya-age-pill__meta-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="ya-age-pill__meta-item">{item.playerCount} Tal.</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Compact Youth League Summary Bar */}
          <section className="card ya-league-card" style={{ padding: '12px 14px', gap: 8 }}>
            <div className="ya-league-card__head" style={{ alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 10px' }}>
                <h2 className="card__title" style={{ fontSize: 15 }}>
                  <Trophy size={15} aria-hidden="true" />
                  {selectedTeam.league.name}
                </h2>
                {userLeagueRow && (
                  <span
                    className="mono"
                    style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}
                  >
                    #{userLeagueRank}/{selectedTeam.league.teams.length} · {userLeagueRow.points}{' '}
                    Pkt · {userLeagueRow.won}-{userLeagueRow.drawn}-{userLeagueRow.lost} ·{' '}
                    {userLeagueRow.goalsFor}:{userLeagueRow.goalsAgainst}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                aria-expanded={showStandings}
                onClick={() => setShowStandings((prev) => !prev)}
              >
                <span>{showStandings ? 'Tabelle zu' : 'Tabelle'}</span>
                {showStandings ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>

            {/* Compact Last Match Inline Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 6,
                fontSize: 12.5,
                color: 'var(--text-secondary)',
                paddingTop: 6,
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              {lastResult ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>
                      SpT {lastResult.matchday}:
                    </span>
                    <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                      {lastResult.isHome ? (
                        <>
                          {userClub.shortName} {selectedGroup}{' '}
                          <span className="mono">
                            {lastResult.userGoals}:{lastResult.opponentGoals}
                          </span>{' '}
                          {lastResult.opponentName}
                        </>
                      ) : (
                        <>
                          {lastResult.opponentName}{' '}
                          <span className="mono">
                            {lastResult.opponentGoals}:{lastResult.userGoals}
                          </span>{' '}
                          {userClub.shortName} {selectedGroup}
                        </>
                      )}
                    </span>
                    {lastResult.scorers.length > 0 && (
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                        (Tore: {lastResult.scorers.join(', ')})
                      </span>
                    )}
                  </div>
                  {lastResultOutcome && (
                    <span
                      className={`pill ${
                        lastResultOutcome === 'win'
                          ? 'pill--green'
                          : lastResultOutcome === 'draw'
                            ? 'pill--gold'
                            : 'pill--crimson'
                      }`}
                      style={{ fontSize: 11, padding: '1px 7px' }}
                    >
                      {lastResultOutcome === 'win'
                        ? 'Sieg'
                        : lastResultOutcome === 'draw'
                          ? 'Remis'
                          : 'Niederlage'}
                    </span>
                  )}
                </>
              ) : (
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Noch kein Jugendspiel absolviert – startet am nächsten Ligaspieltag.
                </span>
              )}
            </div>

            {/* Expandable Compact Youth League Table */}
            {showStandings && (
              <div className="ya-standings-wrap" style={{ margin: '4px -14px -12px' }}>
                <table className="ya-standings-table">
                  <thead>
                    <tr>
                      <th className="col-rank">#</th>
                      <th className="col-team">Mannschaft</th>
                      <th className="col-num">Sp</th>
                      <th className="col-wide hide-mobile">S/U/N</th>
                      <th className="col-wide hide-mobile">Tore</th>
                      <th className="col-num">TD</th>
                      <th className="col-num">Pkt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTeam.league.teams.map((row, idx) => {
                      const gd = row.goalsFor - row.goalsAgainst;
                      const gdText = gd > 0 ? `+${gd}` : `${gd}`;
                      return (
                        <tr
                          key={row.teamId}
                          className={row.isUserTeam ? 'is-user-team' : undefined}
                        >
                          <td className="col-rank">{idx + 1}</td>
                          <td className="col-team" title={row.name}>
                            {row.name}
                          </td>
                          <td className="col-num">{row.played}</td>
                          <td className="col-wide hide-mobile">
                            {row.won}/{row.drawn}/{row.lost}
                          </td>
                          <td className="col-wide hide-mobile">
                            {row.goalsFor}:{row.goalsAgainst}
                          </td>
                          <td className="col-num">{gdText}</td>
                          <td className="col-num">{row.points}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Youth Squad List */}
          <section className="card card--flush">
            <div className="ya-list-header">
              <div className="card__title">
                <Users size={17} aria-hidden="true" />
                {selectedGroup}-Kader ({sortedPlayers.length} Spieler)
              </div>
              <span className="pill pill--neutral">
                Ø Stärke {selectedAvgRating.toFixed(1)}
              </span>
            </div>

            {/* Desktop Table (>= 768px) */}
            <div className="ya-table-desktop">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Pos</th>
                    <th>Spieler</th>
                    <th className="num">Alter</th>
                    <th className="num">Stärke</th>
                    <th className="num">Potenzial</th>
                    <th className="num">Sp. / T.</th>
                    <th className="num">Debüt / Aktion</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedPlayers.map((player) => {
                    const personalityMeta = PERSONALITY_META[player.personality];
                    const debut = canYouthPlayerDebut(player, userLeague.tier);
                    const isOutgrowing = isYouthPlayerOutgrowingLeague(
                      player,
                      userLeague.tier,
                      selectedAvgRating,
                    );
                    const outgrowingTooltip = debut.eligible
                      ? 'Entwickelt sich in der Jugendmannschaft nur noch sehr langsam, weil das Niveau zu niedrig ist. Ziehe ihn in die 1. Mannschaft hoch, damit er sein Potenzial weiter ausschöpft!'
                      : 'Ist dem Niveau seiner Jugendliga bereits entwachsen und entwickelt sich dort nur noch sehr langsam. Sobald er das Mindestalter erreicht, solltest du ihn in die 1. Mannschaft hochziehen.';
                    return (
                      <tr key={player.id}>
                        <td>
                          <span className={getPositionClass(player.position)}>
                            {player.position}
                          </span>
                        </td>
                        <td>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span style={{ fontWeight: 600 }}>{player.name}</span>
                            <span
                              className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                              title={personalityMeta.shortDesc}
                            >
                              {personalityMeta.label}
                            </span>
                            <span
                              className={`ya-origin-badge ya-origin-badge--${player.origin}`}
                            >
                              {getOriginLabel(player.origin)}
                            </span>
                            {isOutgrowing && (
                              <span
                                className="pill pill--gold"
                                style={{
                                  fontSize: 11,
                                  padding: '1px 7px',
                                  lineHeight: 1.35,
                                }}
                                title={outgrowingTooltip}
                              >
                                <TrendingUp size={11} aria-hidden="true" />
                                {debut.eligible
                                  ? 'Unterfordert · Hochziehen!'
                                  : 'Zu stark für Jugend'}
                              </span>
                            )}
                          </div>
                          {debut.eligible ? (
                            <div className="ya-debut-reason" style={{ marginTop: 2 }}>
                              Debütberechtigt · {debut.reason}
                            </div>
                          ) : (
                            <div className="ya-debut-reason" style={{ marginTop: 2 }}>
                              {debut.reason}
                            </div>
                          )}
                        </td>
                        <td className="num tnum">{player.age} J.</td>
                        <td className="num">
                          <span
                            className={getRatingChipClass(player.rating, selectedAvgRating)}
                          >
                            {player.rating}
                          </span>
                        </td>
                        <td
                          className="num mono"
                          style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}
                        >
                          {player.potentialMin}–{player.potentialMax}
                        </td>
                        <td className="num mono" style={{ fontSize: 12.5 }}>
                          {player.appearances} / {player.goals}
                        </td>
                        <td className="num">
                          {debut.eligible ? (
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              title={debut.reason}
                              onClick={() => onPromoteYouthPlayer(player.id)}
                            >
                              <ArrowUpRight size={14} aria-hidden="true" />
                              <span>In 1. Mannschaft</span>
                            </button>
                          ) : (
                            <span className="ya-debut-lock" title={debut.reason}>
                              <Lock size={12} aria-hidden="true" />
                              <span>{getShortLockLabel(userLeague.tier)}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {sortedPlayers.length === 0 && (
                    <tr>
                      <td colSpan={7}>
                        <div className="ya-empty-state">
                          Keine Spieler in der {selectedGroup}. Nutze Jugendscouting oder
                          Sichtungstage für neue Talente.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Portrait Cards (< 768px, zero horizontal scroll) */}
            <div className="ya-cards-mobile">
              {sortedPlayers.map((player) => {
                const personalityMeta = PERSONALITY_META[player.personality];
                const debut = canYouthPlayerDebut(player, userLeague.tier);
                const isOutgrowing = isYouthPlayerOutgrowingLeague(
                  player,
                  userLeague.tier,
                  selectedAvgRating,
                );
                const outgrowingTooltip = debut.eligible
                  ? 'Entwickelt sich in der Jugendmannschaft nur noch sehr langsam, weil das Niveau zu niedrig ist. Ziehe ihn in die 1. Mannschaft hoch, damit er sein Potenzial weiter ausschöpft!'
                  : 'Ist dem Niveau seiner Jugendliga bereits entwachsen und entwickelt sich dort nur noch sehr langsam. Sobald er das Mindestalter erreicht, solltest du ihn in die 1. Mannschaft hochziehen.';
                return (
                  <article key={player.id} className="ya-player-card">
                    <div className="ya-player-card__top">
                      <div className="ya-player-card__identity">
                        <span className={getPositionClass(player.position)}>
                          {player.position}
                        </span>
                        <div className="ya-player-card__name-wrap">
                          <span className="ya-player-card__name">{player.name}</span>
                          <div className="ya-player-card__badges">
                            <span
                              className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                              title={personalityMeta.shortDesc}
                            >
                              {personalityMeta.label}
                            </span>
                            <span
                              className={`ya-origin-badge ya-origin-badge--${player.origin}`}
                            >
                              {getOriginLabel(player.origin)}
                            </span>
                            {isOutgrowing && (
                              <span
                                className="pill pill--gold"
                                style={{
                                  fontSize: 11,
                                  padding: '1px 7px',
                                  lineHeight: 1.35,
                                }}
                                title={outgrowingTooltip}
                              >
                                <TrendingUp size={11} aria-hidden="true" />
                                {debut.eligible
                                  ? 'Unterfordert · Hochziehen!'
                                  : 'Zu stark für Jugend'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`${getRatingChipClass(player.rating, selectedAvgRating)} ya-player-card__rating`}
                        title="Aktuelle Stärke"
                      >
                        {player.rating}
                      </span>
                    </div>

                    <div className="ya-player-card__stats">
                      <span className="ya-stat-chip">
                        Alter <strong>{player.age} J.</strong>
                      </span>
                      <span className="ya-stat-chip">
                        Pot. <strong>{player.potentialMin}–{player.potentialMax}</strong>
                      </span>
                      <span className="ya-stat-chip">
                        Spiele <strong>{player.appearances}</strong>
                      </span>
                      <span className="ya-stat-chip">
                        Tore <strong>{player.goals}</strong>
                      </span>
                    </div>

                    <div className="ya-player-card__footer">
                      {debut.eligible ? (
                        <>
                          <div className="ya-player-card__footer-row">
                            <span className="pill pill--green">
                              <ShieldCheck size={12} aria-hidden="true" />
                              Debütberechtigt
                            </span>
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => onPromoteYouthPlayer(player.id)}
                            >
                              <ArrowUpRight size={14} aria-hidden="true" />
                              <span>In 1. Mannschaft</span>
                            </button>
                          </div>
                          <span className="ya-debut-reason">{debut.reason}</span>
                        </>
                      ) : (
                        <>
                          <div className="ya-player-card__footer-row">
                            <span className="ya-debut-lock">
                              <Lock size={12} aria-hidden="true" />
                              <span>{getShortLockLabel(userLeague.tier)}</span>
                            </span>
                          </div>
                          <span className="ya-debut-reason">{debut.reason}</span>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
              {sortedPlayers.length === 0 && (
                <div className="ya-empty-state">
                  Keine Spieler in der {selectedGroup}. Nutze Jugendscouting oder
                  Sichtungstage für neue Talente.
                </div>
              )}
            </div>
          </section>
        </>
      )}

      {/* TAB 2: JUGENDSCOUTING */}
      {activeTab === 'scouting' && (
        <>
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h2 className="card__title">
                <Search size={17} aria-hidden="true" />
                Regionales Jugendscouting
              </h2>
              <p className="card__subtitle">
                Schicke deinen Jugendscout auf die umliegenden Sportplätze. Nach{' '}
                {YOUTH_SCOUTING_DURATION_MATCHDAYS} Spieltagen legt er dir entdeckte Talente vor.
              </p>
            </div>

            {academy.activeScouting ? (
              <div className="ya-active-mission">
                <div className="ya-active-mission__top">
                  <div>
                    <div className="ya-active-mission__title">
                      Scouting-Auftrag läuft
                    </div>
                    <p className="ya-rule-box__note">
                      Bericht trifft ab Spieltag{' '}
                      <strong className="mono">
                        {academy.activeScouting.completesAtMatchday}
                      </strong>
                      {scoutingTargetWeekLabel ? ` (${scoutingTargetWeekLabel})` : ''} ein.
                    </p>
                  </div>
                  <span className="pill pill--green">
                    {scoutingRemainingMatchdays <= 0
                      ? 'Trifft bald ein'
                      : `Noch ${scoutingRemainingMatchdays} ${
                          scoutingRemainingMatchdays === 1 ? 'Spieltag' : 'Spieltage'
                        }`}
                  </span>
                </div>

                <div className="ya-active-mission__meta">
                  <span className="pill pill--neutral">
                    Fokus:{' '}
                    {academy.activeScouting.focus === 'ALL'
                      ? 'Alle Positionen'
                      : academy.activeScouting.focus}
                  </span>
                  <span className="pill pill--neutral">
                    Ziel:{' '}
                    {academy.activeScouting.targetGroup === 'ALL'
                      ? 'Alle Altersklassen'
                      : academy.activeScouting.targetGroup}
                  </span>
                  <span className="pill pill--neutral">
                    Kosten: {formatEuro(academy.activeScouting.cost)}
                  </span>
                </div>

                <div className="meter" aria-hidden="true">
                  <div
                    className="meter__fill"
                    style={{ width: `${scoutingProgressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="ya-form-group">
                  <span className="ya-form-label">Positionsfokus</span>
                  <div className="ya-choice-row" role="group" aria-label="Positionsfokus">
                    {SCOUT_FOCUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`ya-choice-btn ${scoutFocus === opt.value ? 'is-active' : ''}`}
                        aria-pressed={scoutFocus === opt.value}
                        onClick={() => setScoutFocus(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ya-form-group">
                  <span className="ya-form-label">Ziel-Altersklasse</span>
                  <div className="ya-choice-row" role="group" aria-label="Ziel-Altersklasse">
                    {SCOUT_GROUP_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`ya-choice-btn ${
                          scoutTargetGroup === opt.value ? 'is-active' : ''
                        }`}
                        aria-pressed={scoutTargetGroup === opt.value}
                        onClick={() => setScoutTargetGroup(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ya-action-bar">
                  <div className="ya-cost-summary">
                    <span className="ya-cost-summary__amount tnum">
                      {formatEuro(scoutingCost)}
                    </span>
                    <span className="ya-cost-summary__meta">
                      Dauer: {YOUTH_SCOUTING_DURATION_MATCHDAYS} Spieltage · Kasse:{' '}
                      {formatEuro(userClub.cash)}
                    </span>
                    {state.phase === 'season_end' && (
                      <span className="ya-warning-text">
                        Am Saisonende kann kein neues Scouting gestartet werden.
                      </span>
                    )}
                    {state.phase !== 'season_end' && userClub.cash < scoutingCost && (
                      <span className="ya-warning-text">
                        Nicht genug Geld in der Vereinskasse.
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!canStartScouting}
                    onClick={() => onStartYouthScouting(scoutFocus, scoutTargetGroup)}
                  >
                    <Search size={15} aria-hidden="true" />
                    <span>Scouting starten</span>
                  </button>
                </div>
              </>
            )}
          </section>

          {/* Scouted Prospects List */}
          <section className="card card--flush">
            <div className="ya-list-header">
              <div className="card__title">
                <Sparkles size={17} aria-hidden="true" />
                Entdeckte Talente ({academy.scoutedProspects.length})
              </div>
            </div>

            {academy.scoutedProspects.length === 0 ? (
              <div className="ya-empty-state">
                <Search size={24} aria-hidden="true" />
                <p>
                  Derzeit liegen keine gescouteten Talente vor. Starte einen Scouting-Auftrag, um
                  Nachwuchsspieler in deiner Region zu entdecken.
                </p>
              </div>
            ) : (
              <div className="ya-prospect-list">
                {academy.scoutedProspects.map((prospect) => {
                  const personalityMeta = PERSONALITY_META[prospect.personality];
                  return (
                    <article key={prospect.id} className="ya-prospect-card">
                      <div className="ya-prospect-card__main">
                        <span className={getPositionClass(prospect.position)}>
                          {prospect.position}
                        </span>
                        <div className="ya-prospect-card__info">
                          <div className="ya-player-card__badges">
                            <span className="ya-player-card__name">{prospect.name}</span>
                            <span className="pill pill--neutral">{prospect.ageGroup}</span>
                            <span
                              className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                              title={personalityMeta.shortDesc}
                            >
                              {personalityMeta.label}
                            </span>
                          </div>
                          <div className="ya-player-card__stats">
                            <span className="ya-stat-chip">
                              Alter <strong>{prospect.age} J.</strong>
                            </span>
                            <span className="ya-stat-chip">
                              Stärke <strong>{prospect.rating}</strong>
                            </span>
                            <span className="ya-stat-chip">
                              Potenzial{' '}
                              <strong>
                                {prospect.potentialMin}–{prospect.potentialMax}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="ya-prospect-card__actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => onSignYouthProspect(prospect.id)}
                        >
                          <Check size={14} aria-hidden="true" />
                          <span>Aufnehmen</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger-soft btn--sm"
                          onClick={() => onDismissYouthProspect(prospect.id)}
                        >
                          <X size={14} aria-hidden="true" />
                          <span>Ablehnen</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      {/* TAB 3: SICHTUNGSTAGE */}
      {activeTab === 'trials' && (
        <>
          <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <h2 className="card__title">
                <CalendarCheck size={17} aria-hidden="true" />
                Offener Sichtungstag
              </h2>
              <p className="card__subtitle">
                Lade Jugendspieler aus der Region zum Probetraining ein. Die Qualität der
                Kandidaten hängt direkt vom Ausbau deines Jugendplatzes (Stufe{' '}
                {userClub.facilities.youthPitch}/10) und deiner Vereinsreputation (
                {userClub.reputation}/100) ab.
              </p>
            </div>

            <div className="ya-trial-metrics">
              <div className="ya-mini-stat">
                <div className="ya-mini-stat__label">Verbleibend (Saison)</div>
                <div className="ya-mini-stat__value tnum">
                  {trialCheck.remainingThisSeason} / {MAX_TRIAL_DAYS_PER_SEASON}
                </div>
              </div>
              <div className="ya-mini-stat">
                <div className="ya-mini-stat__label">Kosten</div>
                <div className="ya-mini-stat__value tnum">{formatEuro(trialDayCost)}</div>
              </div>
              <div className="ya-mini-stat">
                <div className="ya-mini-stat__label">Status / Cooldown</div>
                <div className="ya-mini-stat__value" style={{ fontSize: 14 }}>
                  {trialCheck.allowed
                    ? 'Sofort möglich'
                    : trialCheck.cooldownRemaining > 0
                      ? `Noch ${trialCheck.cooldownRemaining} SpT${
                          trialNextWeekLabel ? ` (${trialNextWeekLabel})` : ''
                        }`
                      : 'Nicht verfügbar'}
                </div>
              </div>
            </div>

            <div className="ya-action-bar">
              <div className="ya-cost-summary">
                <span className="ya-cost-summary__meta">
                  Jugendplatz Stufe {userClub.facilities.youthPitch}/10 · Reputation{' '}
                  {userClub.reputation}
                </span>
                {!trialCheck.allowed && trialCheck.reason && (
                  <span className="ya-warning-text">{trialCheck.reason}</span>
                )}
              </div>

              <button
                type="button"
                className="btn btn--gold"
                disabled={!trialCheck.allowed}
                onClick={onOrganizeTrialDay}
              >
                <CalendarCheck size={15} aria-hidden="true" />
                <span>Sichtungstag veranstalten</span>
              </button>
            </div>
          </section>

          {/* Trial Day Candidates List */}
          <section className="card card--flush">
            <div className="ya-list-header">
              <div className="card__title">
                <UserPlus size={17} aria-hidden="true" />
                Sichtungstag-Kandidaten ({academy.trialDayCandidates.length})
              </div>
            </div>

            {academy.trialDayCandidates.length === 0 ? (
              <div className="ya-empty-state">
                <CalendarCheck size={24} aria-hidden="true" />
                <p>
                  Aktuell gibt es keine offenen Sichtungstag-Kandidaten. Veranstalte einen
                  Sichtungstag, um direkt mehrere Jugendtalente zu testen.
                </p>
              </div>
            ) : (
              <div className="ya-prospect-list">
                {academy.trialDayCandidates.map((candidate) => {
                  const personalityMeta = PERSONALITY_META[candidate.personality];
                  return (
                    <article key={candidate.id} className="ya-prospect-card">
                      <div className="ya-prospect-card__main">
                        <span className={getPositionClass(candidate.position)}>
                          {candidate.position}
                        </span>
                        <div className="ya-prospect-card__info">
                          <div className="ya-player-card__badges">
                            <span className="ya-player-card__name">{candidate.name}</span>
                            <span className="pill pill--gold">{candidate.ageGroup}</span>
                            <span
                              className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                              title={personalityMeta.shortDesc}
                            >
                              {personalityMeta.label}
                            </span>
                          </div>
                          <div className="ya-player-card__stats">
                            <span className="ya-stat-chip">
                              Alter <strong>{candidate.age} J.</strong>
                            </span>
                            <span className="ya-stat-chip">
                              Stärke <strong>{candidate.rating}</strong>
                            </span>
                            <span className="ya-stat-chip">
                              Potenzial{' '}
                              <strong>
                                {candidate.potentialMin}–{candidate.potentialMax}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="ya-prospect-card__actions">
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => onAcceptTrialDayPlayer(candidate.id)}
                        >
                          <Check size={14} aria-hidden="true" />
                          <span>In Akademie aufnehmen</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger-soft btn--sm"
                          onClick={() => onDeclineTrialDayPlayer(candidate.id)}
                        >
                          <X size={14} aria-hidden="true" />
                          <span>Absagen</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
