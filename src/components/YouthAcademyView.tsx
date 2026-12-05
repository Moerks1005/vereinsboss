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
  { value: 'ALL', label: 'Alle' },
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
    <div className="ya-root" style={{ gap: 7 }}>
      {/* Ultra-Compact Header & Inline Metric Pills */}
      <div
        className="section-header"
        style={{
          marginBottom: 0,
          alignItems: 'center',
          gap: '4px 8px',
        }}
      >
        <h1 className="section-title" style={{ margin: 0, fontSize: 18, lineHeight: 1.15 }}>
          Jugend
        </h1>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 4,
          }}
        >
          <span
            className="pill pill--neutral tnum"
            style={{ fontSize: 11, padding: '2px 6px' }}
            title={`Jugendplatz Stufe ${userClub.facilities.youthPitch}/10`}
          >
            <GraduationCap size={11} aria-hidden="true" />
            {userClub.facilities.youthPitch}/10
          </span>
          <span
            className={`pill tnum ${
              academyTotals.eligiblePlayers > 0 ? 'pill--green' : 'pill--neutral'
            }`}
            style={{ fontSize: 11, padding: '2px 6px' }}
            title={`${academyTotals.totalPlayers} Talente (U15–U19) · ${academyTotals.eligiblePlayers} debütbereit · ${academy.promotedCount} hochgezogen`}
          >
            <ShieldCheck size={11} aria-hidden="true" />
            {academyTotals.eligiblePlayers}/{academyTotals.totalPlayers}
          </span>
          <span
            className="pill pill--neutral tnum"
            style={{ fontSize: 11, padding: '2px 6px' }}
            title={`Vereinskasse · Scouting ab ${formatEuro(scoutingCost)}`}
          >
            <Coins size={11} aria-hidden="true" />
            {formatEuro(userClub.cash)}
          </span>
          <button
            type="button"
            className={`pill ${isAmateurRule ? 'pill--gold' : 'pill--green'}`}
            style={{ cursor: 'pointer', fontSize: 11, padding: '2px 6px' }}
            aria-expanded={showRuleInfo}
            onClick={() => setShowRuleInfo((prev) => !prev)}
            title={`Liga-Debütregel: ${debutRule.regulationName}`}
          >
            <Scale size={11} aria-hidden="true" />
            <span>{isAmateurRule ? 'BFV' : 'DFB'}</span>
            {showRuleInfo ? (
              <ChevronUp size={11} aria-hidden="true" />
            ) : (
              <ChevronDown size={11} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Debut Rule Info Box */}
      {showRuleInfo && (
        <section
          className={`ya-rule-box ${isAmateurRule ? 'ya-rule-box--amateur' : ''}`}
          style={{ padding: '8px 10px' }}
          aria-label="Liga-Debütregel"
        >
          <div className="ya-rule-box__body">
            <div className="ya-rule-box__head">
              <span className="ya-rule-box__title" style={{ fontSize: 13 }}>
                Debütregel · {userLeague.name}
              </span>
              <span
                className={`pill ${isAmateurRule ? 'pill--gold' : 'pill--green'}`}
                style={{ fontSize: 10.5, padding: '1px 6px' }}
              >
                {debutRule.regulationName}
              </span>
            </div>
            <p className="ya-rule-box__summary" style={{ fontSize: 12 }}>
              {debutRule.summary}
            </p>
            {debutRule.specialNote && (
              <p className="ya-rule-box__note" style={{ fontSize: 11.5 }}>
                {debutRule.specialNote}
              </p>
            )}
          </div>
        </section>
      )}

      {/* 3 Compact Sub-Tabs */}
      <nav
        className="ya-subtabs"
        role="tablist"
        aria-label="Jugendakademie Bereiche"
        style={{ padding: 3, gap: 4 }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'teams'}
          className={`ya-subtab ${activeTab === 'teams' ? 'is-active' : ''}`}
          style={{ padding: '6px 6px', fontSize: 12.5, gap: 5 }}
          onClick={() => setActiveTab('teams')}
        >
          <Users size={13} className="ya-subtab__icon" aria-hidden="true" />
          <span className="ya-subtab__label">Teams</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'scouting'}
          className={`ya-subtab ${activeTab === 'scouting' ? 'is-active' : ''}`}
          style={{ padding: '6px 6px', fontSize: 12.5, gap: 5 }}
          onClick={() => setActiveTab('scouting')}
        >
          <Search size={13} className="ya-subtab__icon" aria-hidden="true" />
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
          style={{ padding: '6px 6px', fontSize: 12.5, gap: 5 }}
          onClick={() => setActiveTab('trials')}
        >
          <CalendarCheck size={13} className="ya-subtab__icon" aria-hidden="true" />
          <span className="ya-subtab__label">Sichtung</span>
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
          {/* Compact U15–U19 Selector Pills */}
          <div className="ya-age-grid" role="group" aria-label="Altersklasse wählen" style={{ gap: 5 }}>
            {groupSummaries.map((item) => {
              const isSelected = selectedGroup === item.group;
              return (
                <button
                  key={item.group}
                  type="button"
                  className={`ya-age-pill ${isSelected ? 'is-active' : ''}`}
                  style={{ padding: '5px 3px', gap: 1 }}
                  aria-pressed={isSelected}
                  aria-label={`${item.group}: ${item.playerCount} Spieler, Platz ${item.rank}`}
                  onClick={() => setSelectedGroup(item.group)}
                >
                  <span className="ya-age-pill__group" style={{ fontSize: 13 }}>
                    {item.group}
                  </span>
                  <span className="ya-age-pill__meta" style={{ fontSize: 10 }}>
                    <span className="ya-age-pill__meta-item">#{item.rank}</span>
                    <span className="ya-age-pill__meta-sep" aria-hidden="true">
                      ·
                    </span>
                    <span className="ya-age-pill__meta-item">{item.playerCount}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Single-Line Compact Youth League Summary Bar */}
          <section className="card ya-league-card" style={{ padding: '7px 10px', gap: 6 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 6,
                minWidth: 0,
              }}
            >
              <div
                className="tnum"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  minWidth: 0,
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  fontSize: 12.5,
                }}
                title={selectedTeam.league.name}
              >
                <Trophy size={13} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--brand-accent)' }} />
                <strong style={{ color: 'var(--text-primary)' }}>{selectedGroup}</strong>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Platz {userLeagueRank}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>·</span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Ø <strong style={{ color: 'var(--text-primary)' }}>{selectedAvgRating.toFixed(1)}</strong>
                </span>
                {lastResult && lastResultOutcome && (
                  <span
                    className={`pill mono ${
                      lastResultOutcome === 'win'
                        ? 'pill--green'
                        : lastResultOutcome === 'draw'
                          ? 'pill--gold'
                          : 'pill--crimson'
                    }`}
                    style={{ fontSize: 10, padding: '0px 5px', lineHeight: 1.45 }}
                    title={`SpT ${lastResult.matchday}: ${
                      lastResult.isHome
                        ? `${userClub.shortName} ${selectedGroup} ${lastResult.userGoals}:${lastResult.opponentGoals} ${lastResult.opponentName}`
                        : `${lastResult.opponentName} ${lastResult.opponentGoals}:${lastResult.userGoals} ${userClub.shortName} ${selectedGroup}`
                    }`}
                  >
                    {lastResult.isHome
                      ? `${lastResult.userGoals}:${lastResult.opponentGoals}`
                      : `${lastResult.opponentGoals}:${lastResult.userGoals}`}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                style={{ padding: '3px 8px', fontSize: 11.5, flexShrink: 0 }}
                aria-expanded={showStandings}
                onClick={() => setShowStandings((prev) => !prev)}
              >
                <span>Tabelle</span>
                {showStandings ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>

            {/* Expandable Compact Youth League Table & Last Match Detail */}
            {showStandings && (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 4,
                    fontSize: 11.5,
                    color: 'var(--text-secondary)',
                    paddingTop: 5,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {selectedTeam.league.name}
                    {userLeagueRow && (
                      <span className="mono" style={{ fontWeight: 500, color: 'var(--text-secondary)' }}>
                        {' '}· {userLeagueRow.points} Pkt ({userLeagueRow.won}-{userLeagueRow.drawn}-{userLeagueRow.lost})
                      </span>
                    )}
                  </span>
                  {lastResult && (
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      SpT {lastResult.matchday}:{' '}
                      {lastResult.isHome
                        ? `${userClub.shortName} ${lastResult.userGoals}:${lastResult.opponentGoals} ${lastResult.opponentName}`
                        : `${lastResult.opponentName} ${lastResult.opponentGoals}:${lastResult.userGoals} ${userClub.shortName}`}
                      {lastResult.scorers.length > 0 ? ` (${lastResult.scorers.join(', ')})` : ''}
                    </span>
                  )}
                </div>

                <div className="ya-standings-wrap" style={{ margin: '2px -10px -7px' }}>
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
              </>
            )}
          </section>

          {/* Youth Squad List */}
          <section className="card card--flush">
            <div className="ya-list-header" style={{ padding: '7px 12px' }}>
              <div className="card__title" style={{ fontSize: 13.5 }}>
                <Users size={15} aria-hidden="true" />
                {selectedGroup}-Kader ({sortedPlayers.length})
              </div>
              <span className="pill pill--neutral tnum" style={{ fontSize: 11, padding: '1px 7px' }}>
                Ø {selectedAvgRating.toFixed(1)}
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
                            {player.wantsPromotion && (
                              <span
                                className="pill pill--crimson"
                                style={{
                                  fontSize: 11,
                                  padding: '1px 7px',
                                  lineHeight: 1.35,
                                }}
                                title="Fühlt sich bereit für die 1. Mannschaft und wird ungeduldig – droht zur Konkurrenz zu wechseln!"
                              >
                                Wechselgefahr!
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
                            {player.wantsPromotion && (
                              <span
                                className="pill pill--crimson"
                                style={{
                                  fontSize: 11,
                                  padding: '1px 7px',
                                  lineHeight: 1.35,
                                }}
                                title="Fühlt sich bereit für die 1. Mannschaft und wird ungeduldig – droht zur Konkurrenz zu wechseln!"
                              >
                                Wechselgefahr!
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
          <section
            className="card"
            style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 9 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h2 className="card__title" style={{ fontSize: 14.5 }}>
                <Search size={15} aria-hidden="true" />
                Jugendscouting
              </h2>
              <span className="pill pill--neutral tnum" style={{ fontSize: 11, padding: '1px 7px' }}>
                {YOUTH_SCOUTING_DURATION_MATCHDAYS} SpT · {formatEuro(scoutingCost)}
              </span>
            </div>

            {academy.activeScouting ? (
              <div className="ya-active-mission" style={{ padding: '9px 10px', gap: 6 }}>
                <div className="ya-active-mission__top">
                  <div>
                    <div className="ya-active-mission__title" style={{ fontSize: 13.5 }}>
                      Scouting-Auftrag läuft
                    </div>
                    <p className="ya-rule-box__note" style={{ fontSize: 11.5 }}>
                      Bericht ab SpT{' '}
                      <strong className="mono">
                        {academy.activeScouting.completesAtMatchday}
                      </strong>
                      {scoutingTargetWeekLabel ? ` (${scoutingTargetWeekLabel})` : ''}
                    </p>
                  </div>
                  <span className="pill pill--green" style={{ fontSize: 11, padding: '1px 7px' }}>
                    {scoutingRemainingMatchdays <= 0
                      ? 'Trifft bald ein'
                      : `Noch ${scoutingRemainingMatchdays} SpT`}
                  </span>
                </div>

                <div className="ya-active-mission__meta">
                  <span className="pill pill--neutral" style={{ fontSize: 11, padding: '1px 7px' }}>
                    Fokus:{' '}
                    {academy.activeScouting.focus === 'ALL'
                      ? 'Alle Pos.'
                      : academy.activeScouting.focus}
                  </span>
                  <span className="pill pill--neutral" style={{ fontSize: 11, padding: '1px 7px' }}>
                    Ziel:{' '}
                    {academy.activeScouting.targetGroup === 'ALL'
                      ? 'Alle'
                      : academy.activeScouting.targetGroup}
                  </span>
                  <span className="pill pill--neutral tnum" style={{ fontSize: 11, padding: '1px 7px' }}>
                    {formatEuro(academy.activeScouting.cost)}
                  </span>
                </div>

                <div className="meter" style={{ height: 5 }} aria-hidden="true">
                  <div
                    className="meter__fill"
                    style={{ width: `${scoutingProgressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="ya-form-group" style={{ gap: 4 }}>
                  <span className="ya-form-label" style={{ fontSize: 11 }}>
                    Positionsfokus
                  </span>
                  <div className="ya-choice-row" style={{ gap: 4 }} role="group" aria-label="Positionsfokus">
                    {SCOUT_FOCUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`ya-choice-btn ${scoutFocus === opt.value ? 'is-active' : ''}`}
                        style={{ padding: '5px 8px', fontSize: 11.5 }}
                        aria-pressed={scoutFocus === opt.value}
                        onClick={() => setScoutFocus(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ya-form-group" style={{ gap: 4 }}>
                  <span className="ya-form-label" style={{ fontSize: 11 }}>
                    Altersklasse
                  </span>
                  <div className="ya-choice-row" style={{ gap: 4 }} role="group" aria-label="Ziel-Altersklasse">
                    {SCOUT_GROUP_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        className={`ya-choice-btn ${
                          scoutTargetGroup === opt.value ? 'is-active' : ''
                        }`}
                        style={{ padding: '5px 8px', fontSize: 11.5 }}
                        aria-pressed={scoutTargetGroup === opt.value}
                        onClick={() => setScoutTargetGroup(opt.value)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="ya-action-bar"
                  style={{
                    paddingTop: 6,
                    gap: 8,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                  }}
                >
                  <div className="ya-cost-summary" style={{ gap: 1 }}>
                    <span className="ya-cost-summary__meta" style={{ fontSize: 11.5 }}>
                      Kosten <strong className="tnum">{formatEuro(scoutingCost)}</strong> · Kasse{' '}
                      <span className="tnum">{formatEuro(userClub.cash)}</span>
                    </span>
                    {state.phase === 'season_end' && (
                      <span className="ya-warning-text" style={{ fontSize: 11 }}>
                        Am Saisonende nicht möglich.
                      </span>
                    )}
                    {state.phase !== 'season_end' && userClub.cash < scoutingCost && (
                      <span className="ya-warning-text" style={{ fontSize: 11 }}>
                        Nicht genug Geld in der Kasse.
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={!canStartScouting}
                    onClick={() => onStartYouthScouting(scoutFocus, scoutTargetGroup)}
                  >
                    <Search size={14} aria-hidden="true" />
                    <span>Scouting starten</span>
                  </button>
                </div>
              </>
            )}
          </section>

          {/* Scouted Prospects List */}
          <section className="card card--flush">
            <div className="ya-list-header" style={{ padding: '8px 12px' }}>
              <div className="card__title" style={{ fontSize: 13.5 }}>
                <Sparkles size={15} aria-hidden="true" />
                Entdeckte Talente ({academy.scoutedProspects.length})
              </div>
            </div>

            {academy.scoutedProspects.length === 0 ? (
              <div className="ya-empty-state" style={{ padding: '14px 12px', gap: 6, fontSize: 12 }}>
                <Search size={18} aria-hidden="true" />
                <p style={{ margin: 0 }}>
                  Noch keine Talente entdeckt. Starte einen Scouting-Auftrag für deine Region.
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
          <section
            className="card"
            style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 9 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h2 className="card__title" style={{ fontSize: 14.5 }}>
                <CalendarCheck size={15} aria-hidden="true" />
                Sichtungstag
              </h2>
              <span className="pill pill--neutral tnum" style={{ fontSize: 11, padding: '1px 7px' }}>
                Platz {userClub.facilities.youthPitch}/10 · Ruf {userClub.reputation}
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 6,
              }}
            >
              <div className="ya-mini-stat" style={{ padding: '6px 8px' }}>
                <div className="ya-mini-stat__label" style={{ fontSize: 10 }}>
                  Saison
                </div>
                <div className="ya-mini-stat__value tnum" style={{ fontSize: 14 }}>
                  {trialCheck.remainingThisSeason} / {MAX_TRIAL_DAYS_PER_SEASON}
                </div>
              </div>
              <div className="ya-mini-stat" style={{ padding: '6px 8px' }}>
                <div className="ya-mini-stat__label" style={{ fontSize: 10 }}>
                  Kosten
                </div>
                <div className="ya-mini-stat__value tnum" style={{ fontSize: 14 }}>
                  {formatEuro(trialDayCost)}
                </div>
              </div>
              <div className="ya-mini-stat" style={{ padding: '6px 8px' }}>
                <div className="ya-mini-stat__label" style={{ fontSize: 10 }}>
                  Status
                </div>
                <div className="ya-mini-stat__value" style={{ fontSize: 12.5 }}>
                  {trialCheck.allowed
                    ? 'Bereit'
                    : trialCheck.cooldownRemaining > 0
                      ? `${trialCheck.cooldownRemaining} SpT${
                          trialNextWeekLabel ? ` (${trialNextWeekLabel})` : ''
                        }`
                      : 'Gesperrt'}
                </div>
              </div>
            </div>

            <div
              className="ya-action-bar"
              style={{
                paddingTop: 4,
                gap: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
              }}
            >
              <div className="ya-cost-summary">
                {!trialCheck.allowed && trialCheck.reason ? (
                  <span className="ya-warning-text" style={{ fontSize: 11.5 }}>
                    {trialCheck.reason}
                  </span>
                ) : (
                  <span className="ya-cost-summary__meta" style={{ fontSize: 11.5 }}>
                    Testet mehrere regionale Talente direkt.
                  </span>
                )}
              </div>

              <button
                type="button"
                className="btn btn--gold btn--sm"
                disabled={!trialCheck.allowed}
                onClick={onOrganizeTrialDay}
              >
                <CalendarCheck size={14} aria-hidden="true" />
                <span>Veranstalten</span>
              </button>
            </div>
          </section>

          {/* Trial Day Candidates List */}
          <section className="card card--flush">
            <div className="ya-list-header" style={{ padding: '8px 12px' }}>
              <div className="card__title" style={{ fontSize: 13.5 }}>
                <UserPlus size={15} aria-hidden="true" />
                Kandidaten ({academy.trialDayCandidates.length})
              </div>
            </div>

            {academy.trialDayCandidates.length === 0 ? (
              <div className="ya-empty-state" style={{ padding: '14px 12px', gap: 6, fontSize: 12 }}>
                <CalendarCheck size={18} aria-hidden="true" />
                <p style={{ margin: 0 }}>
                  Keine offenen Kandidaten. Veranstalte einen Sichtungstag für neue Talente.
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
