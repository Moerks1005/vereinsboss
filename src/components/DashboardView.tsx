import { Fragment, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Award,
  Calendar,
  Dumbbell,
  FastForward,
  FileText,
  HeartPulse,
  Newspaper,
  Play,
  PlusCircle,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  Club,
  GameState,
  NewsItem,
  StandingRow,
  TrainingFocus,
} from '../engine/types';
import {
  getTransferWindowStatus,
  getWeekInfo,
  isBreakWeek,
} from '../engine/calendar';
import { getClubAverageRating, getFacilityScore } from '../engine/generator';
import { getAvailableFriendlyOpponents } from '../engine/simulation';
import { ClubCrestFromClub } from './ClubCrest';
import { ClubSquadModal } from './ClubSquadModal';
import { MultiWeekPreviewModal } from './MultiWeekPreviewModal';
import { SeasonSummaryView } from './SeasonSummaryView';
import { formatEuro, getMoodLabel } from './formatters';

export interface DashboardViewProps {
  state: GameState;
  onAdvanceWeek: () => void;
  onAdvanceMultipleWeeks: (count: number) => void;
  onChangeTrainingFocus: (focus: TrainingFocus) => void;
  onScheduleFriendly: (week: number, opponentClubId?: string) => void;
  onOpenWeeklyReport: () => void;
  onStartNextSeason: () => void;
  onNavigate: (
    tab: 'dashboard' | 'leagues' | 'squad' | 'youth' | 'recruiting' | 'club',
  ) => void;
  onJumpToRecruit?: (clubId: string) => void;
}

type DashSubTab = 'week' | 'table' | 'news';

const TRAINING_OPTIONS: {
  id: TrainingFocus;
  label: string;
  hint: string;
}[] = [
  { id: 'balanced', label: 'Ausgewogen', hint: 'Gleichmäßige Entwicklung & Belastung' },
  { id: 'technique', label: 'Technik', hint: 'Schnellere Spielerentwicklung (+Talent)' },
  { id: 'fitness', label: 'Kondition', hint: 'Bessere Form & Ausdauer (etwas mehr Risiko)' },
  { id: 'teamspirit', label: 'Teamgeist', hint: 'Stärkt Kabinenstimmung & Zusammenhalt' },
];

const NEWS_CATEGORY_META: Record<
  NewsItem['category'] | 'youth',
  { label: string; pillClass: string }
> = {
  match: { label: 'Spieltag', pillClass: 'pill--green' },
  recruiting: { label: 'Scouting', pillClass: 'pill--gold' },
  club: { label: 'Verein', pillClass: 'pill--neutral' },
  league: { label: 'Liga', pillClass: 'pill--green' },
  cup: { label: 'Pokal', pillClass: 'pill--gold' },
  youth: { label: 'Jugend', pillClass: 'pill--green' },
};

function formatGoalDiff(gd: number): string {
  return gd > 0 ? `+${gd}` : `${gd}`;
}

interface ClickableTeamButtonProps {
  club: Club;
  badgeText: string;
  onSelect: (clubId: string) => void;
}

function ClickableTeamButton({
  club,
  badgeText,
  onSelect,
}: ClickableTeamButtonProps) {
  return (
    <button
      type="button"
      className="match-preview__team match-preview__team--clickable"
      onClick={() => onSelect(club.id)}
      aria-label={`Kader von ${club.name} ansehen`}
    >
      <ClubCrestFromClub club={club} size="md" />
      <div className="match-preview__team-name">{club.name}</div>
      <span className="pill pill--neutral tnum">{badgeText}</span>
      <span className="match-preview__team-hint">
        <Users size={12} />
        <span>Kader</span>
      </span>
    </button>
  );
}

interface MiniStandingEntry {
  rank: number;
  row: StandingRow;
  gapBefore: boolean;
}

export function DashboardView({
  state,
  onAdvanceWeek,
  onAdvanceMultipleWeeks,
  onChangeTrainingFocus,
  onScheduleFriendly,
  onOpenWeeklyReport,
  onStartNextSeason,
  onNavigate,
  onJumpToRecruit,
}: DashboardViewProps) {
  const [subTab, setSubTab] = useState<DashSubTab>('week');
  const [inspectClubId, setInspectClubId] = useState<string | null>(null);
  const [showMultiWeekModal, setShowMultiWeekModal] = useState(false);
  const [showFriendlyPicker, setShowFriendlyPicker] = useState(false);
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>('');

  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];

  const weekInfo = useMemo(
    () => getWeekInfo(state.season, state.currentWeek),
    [state.season, state.currentWeek],
  );
  const transferStatus = useMemo(
    () => getTransferWindowStatus(state.currentWeek),
    [state.currentWeek],
  );

  const standingIndex = userLeague.standings.findIndex((r) => r.clubId === userClub.id);
  const rank = standingIndex >= 0 ? standingIndex + 1 : 1;
  const userRow = standingIndex >= 0 ? userLeague.standings[standingIndex] : null;

  const moodInfo = getMoodLabel(userClub.teamMood);
  const facilityScore = getFacilityScore(userClub.facilities);
  const clubRating = getClubAverageRating(userClub);

  const injuredPlayers = useMemo(
    () => userClub.players.filter((p) => (p.injuredWeeks ?? 0) > 0),
    [userClub.players],
  );

  // Determine what is scheduled in the current week
  const userClubId = userClub.id;
  const userLeagueFixtures = userLeague.fixtures;
  const currentWeekSchedule = useMemo(() => {
    const w = state.currentWeek;

    // 1. Check league matchday scheduled for this week
    let leagueMd: number | null = null;
    for (const [mdStr, mdWeek] of Object.entries(state.matchdayWeeks ?? {})) {
      if (mdWeek === w) {
        leagueMd = Number(mdStr);
        break;
      }
    }
    const leagueFixture =
      leagueMd !== null
        ? userLeagueFixtures.find(
            (f) =>
              !f.played &&
              f.matchday === leagueMd &&
              (f.homeClubId === userClubId || f.awayClubId === userClubId),
          )
        : undefined;

    // 2. Check cup round scheduled for this week
    let cupRoundForWeek: number | null = null;
    for (const [roundStr, cWeek] of Object.entries(state.cupRoundWeeks ?? {})) {
      if (cWeek === w) {
        cupRoundForWeek = Number(roundStr);
        break;
      }
    }
    const cupFixture =
      cupRoundForWeek !== null && state.cup.currentRound === cupRoundForWeek
        ? state.cup.fixtures.find(
            (f) =>
              !f.played &&
              (f.homeClubId === userClubId || f.awayClubId === userClubId),
          )
        : undefined;

    // 3. Check scheduled friendly for this week
    const friendlyFixture = (state.scheduledFriendlies ?? []).find(
      (f) =>
        !f.played &&
        f.week === w &&
        (f.homeClubId === userClubId || f.awayClubId === userClubId),
    );

    const breakWeek = isBreakWeek(w, state.matchdayWeeks, state.cupRoundWeeks);

    return {
      leagueFixture,
      cupFixture,
      friendlyFixture,
      isBreak: breakWeek,
    };
  }, [
    state.currentWeek,
    state.matchdayWeeks,
    state.cupRoundWeeks,
    state.cup,
    state.scheduledFriendlies,
    userLeagueFixtures,
    userClubId,
  ]);

  const friendlyOpponents = useMemo(() => {
    if (!currentWeekSchedule.isBreak || currentWeekSchedule.friendlyFixture) {
      return [];
    }
    return getAvailableFriendlyOpponents(state);
  }, [state, currentWeekSchedule.isBreak, currentWeekSchedule.friendlyFixture]);

  // Next cup fixture for Cup status in Table tab
  const nextCupFixture = state.cup.fixtures.find(
    (f) => !f.played && (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
  );
  const cupOpponent = nextCupFixture
    ? state.clubs[
        nextCupFixture.homeClubId === userClub.id
          ? nextCupFixture.awayClubId
          : nextCupFixture.homeClubId
      ]
    : null;

  // Mini-Standings: Top 3 + own club with ±1 neighbor
  const miniStandings = useMemo<MiniStandingEntry[]>(() => {
    const rows = userLeague.standings;
    if (rows.length === 0) return [];
    const indexSet = new Set<number>();
    for (let i = 0; i < Math.min(3, rows.length); i++) {
      indexSet.add(i);
    }
    if (standingIndex >= 0) {
      for (let d = -1; d <= 1; d++) {
        const idx = standingIndex + d;
        if (idx >= 0 && idx < rows.length) {
          indexSet.add(idx);
        }
      }
    }
    const sortedIndices = Array.from(indexSet).sort((a, b) => a - b);
    return sortedIndices.map((idx, pos) => ({
      rank: idx + 1,
      row: rows[idx],
      gapBefore: pos > 0 && idx - sortedIndices[pos - 1] > 1,
    }));
  }, [userLeague.standings, standingIndex]);

  const getZoneClass = (tableRank: number): string => {
    const total = userLeague.standings.length;
    if (tableRank <= userLeague.promotionSpots) return 'zone-promo';
    if (tableRank <= userLeague.promotionSpots + userLeague.promotionPlayoffSpots) {
      return 'zone-playoff';
    }
    if (tableRank > total - userLeague.relegationSpots) return 'zone-relegation';
    if (
      tableRank >
      total - userLeague.relegationSpots - userLeague.relegationPlayoffSpots
    ) {
      return 'zone-playoff';
    }
    return '';
  };

  const latestNews = state.news.slice(0, 10);
  const activeFocusMeta =
    TRAINING_OPTIONS.find((opt) => opt.id === state.trainingFocus) ??
    TRAINING_OPTIONS[0];

  // Resolve primary match to show in "Diese Woche"
  const activeMatch = useMemo(() => {
    if (currentWeekSchedule.cupFixture) {
      const f = currentWeekSchedule.cupFixture;
      return {
        kind: 'cup' as const,
        badgeLabel: state.cup.roundName || 'Pokal',
        badgeClass: 'pill--gold',
        title: `${state.cup.name} · ${state.cup.roundName}`,
        homeClub: state.clubs[f.homeClubId],
        awayClub: state.clubs[f.awayClubId],
        subLabel: 'Pokalspiel',
      };
    }
    if (currentWeekSchedule.leagueFixture) {
      const f = currentWeekSchedule.leagueFixture;
      return {
        kind: 'league' as const,
        badgeLabel: `${f.matchday}. Spieltag`,
        badgeClass: 'pill--green',
        title: `${userLeague.name} · ${f.matchday}. Spieltag`,
        homeClub: state.clubs[f.homeClubId],
        awayClub: state.clubs[f.awayClubId],
        subLabel: `${f.matchday}. SpT`,
      };
    }
    if (currentWeekSchedule.friendlyFixture) {
      const f = currentWeekSchedule.friendlyFixture;
      return {
        kind: 'friendly' as const,
        badgeLabel: 'Testspiel',
        badgeClass: 'pill--neutral',
        title: `Testspiel · ${weekInfo.weekLabel}`,
        homeClub: state.clubs[f.homeClubId],
        awayClub: state.clubs[f.awayClubId],
        subLabel: 'Testspiel',
      };
    }
    return null;
  }, [currentWeekSchedule, state.clubs, state.cup, userLeague.name, weekInfo.weekLabel]);

  const handleConfirmFriendly = () => {
    const oppId = selectedOpponentId || friendlyOpponents[0]?.id;
    onScheduleFriendly(state.currentWeek, oppId);
    setShowFriendlyPicker(false);
    setSelectedOpponentId('');
  };

  return (
    <>
      {/* Slimmer Club Hero Banner */}
      <section className="hero-banner hero-banner--compact">
        <div className="hero-banner__top">
          <div className="hero-banner__club">
            <ClubCrestFromClub club={userClub} size="md" />
            <div style={{ minWidth: 0 }}>
              <h1 className="hero-banner__name">{userClub.name}</h1>
              <div className="hero-banner__meta">
                <span className="pill pill--dark">{userLeague.name}</span>
                <span className="pill pill--dark">
                  {userLeague.isAmateur ? 'Amateur' : 'Profi'}
                </span>
                <span
                  className={`pill ${
                    transferStatus.isOpen
                      ? 'hero-transfer-pill--open'
                      : 'hero-transfer-pill--closed'
                  }`}
                >
                  <ArrowLeftRight size={11} />
                  {transferStatus.isOpen
                    ? `${transferStatus.windowId === 'summer' ? 'WP I' : 'WP II'} offen · ${transferStatus.weeksRemaining} Wo.`
                    : `Wechselfenster zu · in ${transferStatus.weeksUntilNext} Wo.`}
                </span>
              </div>
            </div>
          </div>

          <div className="hero-banner__right">
            <div className="hero-banner__season">
              <div className="hero-banner__phase">
                Saison {weekInfo.seasonLabel} · {weekInfo.phaseLabel}
              </div>
              <div className="hero-banner__week tnum">
                {state.phase === 'season_end' ? 'Saisonende' : weekInfo.weekLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Tight 4-Stat Single Row */}
        <div className="hero-banner__stats hero-banner__stats--tight">
          <div className="hero-stat hero-stat--compact">
            <div className="hero-stat__label">Stimmung</div>
            <div className="hero-stat__value tnum">
              {userClub.teamMood}
              <span className="hero-stat__unit">/100</span>
            </div>
            <div className="hero-stat__sub">{moodInfo.text}</div>
          </div>

          <div className="hero-stat hero-stat--compact">
            <div className="hero-stat__label">Sportanlage</div>
            <div className="hero-stat__value tnum">
              {facilityScore.toFixed(1)}
              <span className="hero-stat__unit">/10</span>
            </div>
            <div className="hero-stat__sub">Anlage &amp; Platz</div>
          </div>

          <div className="hero-stat hero-stat--compact">
            <div className="hero-stat__label">Vereinskasse</div>
            <div className="hero-stat__value tnum">{formatEuro(userClub.cash)}</div>
            <div className="hero-stat__sub">
              {userLeague.isAmateur ? 'Amateurkasse' : 'Laufender Etat'}
            </div>
          </div>

          <div className="hero-stat hero-stat--compact">
            <div className="hero-stat__label">Kaderstärke</div>
            <div className="hero-stat__value tnum">Ø {clubRating.toFixed(1)}</div>
            <div className="hero-stat__sub tnum">
              {userClub.players.length} Spieler · #{rank}
            </div>
          </div>
        </div>
      </section>

      {/* Season End Summary OR Compact Sub-Tabbed In-Season Dashboard */}
      {state.phase === 'season_end' ? (
        <SeasonSummaryView state={state} onStartNextSeason={onStartNextSeason} />
      ) : (
        <>
          {/* Compact Sub-Tabs */}
          <div className="dash-subtabs-bar">
            <div className="tabs-bar" role="tablist" aria-label="Dashboard-Ansicht">
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'week'}
                className={`tab-btn ${subTab === 'week' ? 'is-active' : ''}`}
                onClick={() => setSubTab('week')}
              >
                <Calendar size={14} />
                <span>Diese Woche</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'table'}
                className={`tab-btn ${subTab === 'table' ? 'is-active' : ''}`}
                onClick={() => setSubTab('table')}
              >
                <Trophy size={14} />
                <span>Tabelle</span>
                <span className="dash-tab-badge tnum">#{rank}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === 'news'}
                className={`tab-btn ${subTab === 'news' ? 'is-active' : ''}`}
                onClick={() => setSubTab('news')}
              >
                <Newspaper size={14} />
                <span>News</span>
                {latestNews.length > 0 && (
                  <span className="dash-tab-badge tnum">{latestNews.length}</span>
                )}
              </button>
            </div>

            {state.lastWeekSummaries.length > 0 && (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={onOpenWeeklyReport}
                title="Letzten Wochenbericht öffnen"
              >
                <FileText size={14} />
                <span>Letzter Bericht</span>
              </button>
            )}
          </div>

          {/* TAB 1: DIESE WOCHE */}
          {subTab === 'week' && (
            <div className="dash-week-stack">
              {/* Current Week Match / Break Card */}
              <section className="card card--compact">
                {activeMatch && activeMatch.homeClub && activeMatch.awayClub ? (
                  <>
                    <div className="card__header dash-card-header">
                      <div>
                        <h2 className="card__title">
                          <Calendar size={17} />
                          {activeMatch.title}
                        </h2>
                        <p className="card__subtitle">
                          {activeMatch.homeClub.stadiumName} ·{' '}
                          {activeMatch.homeClub.id === userClub.id
                            ? 'Heimspiel'
                            : 'Auswärtsspiel'}
                        </p>
                      </div>
                      <span className={`pill ${activeMatch.badgeClass}`}>
                        {activeMatch.badgeLabel}
                      </span>
                    </div>

                    <div className="match-preview match-preview--compact">
                      <ClickableTeamButton
                        club={activeMatch.homeClub}
                        badgeText={`Ø ${getClubAverageRating(activeMatch.homeClub).toFixed(1)} · Heim`}
                        onSelect={setInspectClubId}
                      />

                      <div className="match-preview__vs">
                        <span className="match-preview__vs-label">VS</span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {activeMatch.subLabel}
                        </span>
                      </div>

                      <ClickableTeamButton
                        club={activeMatch.awayClub}
                        badgeText={`Ø ${getClubAverageRating(activeMatch.awayClub).toFixed(1)} · Auswärts`}
                        onSelect={setInspectClubId}
                      />
                    </div>
                  </>
                ) : (
                  <div className="break-week-box">
                    <div className="break-week-box__top">
                      <div>
                        <div className="break-week-box__title">
                          <Dumbbell size={17} />
                          <span>
                            {weekInfo.isSummerBreak
                              ? 'Sommervorbereitung · Trainingswoche'
                              : weekInfo.isWinterBreak
                                ? 'Winterpause · Trainingswoche'
                                : 'Spielfreie Trainingswoche'}
                          </span>
                        </div>
                        <p className="card__subtitle">
                          Kein Pflichtspiel in {weekInfo.weekLabel}. Nutze die Woche für
                          gezieltes Training oder ein Testspiel.
                        </p>
                      </div>

                      {currentWeekSchedule.isBreak &&
                        friendlyOpponents.length > 0 && (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => setShowFriendlyPicker((v) => !v)}
                          >
                            <PlusCircle size={15} />
                            <span>
                              {showFriendlyPicker ? 'Abbrechen' : 'Testspiel abmachen'}
                            </span>
                          </button>
                        )}
                    </div>

                    {showFriendlyPicker && friendlyOpponents.length > 0 && (
                      <div className="friendly-picker">
                        <label
                          htmlFor="friendly-opponent-select"
                          className="friendly-picker__label"
                        >
                          Gegner wählen:
                        </label>
                        <div className="friendly-picker__controls">
                          <select
                            id="friendly-opponent-select"
                            className="friendly-picker__select"
                            value={selectedOpponentId || friendlyOpponents[0].id}
                            onChange={(e) => setSelectedOpponentId(e.target.value)}
                          >
                            {friendlyOpponents.map((opp) => {
                              const oppLeague = state.leagues[opp.leagueId];
                              return (
                                <option key={opp.id} value={opp.id}>
                                  {opp.name} ({oppLeague?.shortName ?? 'Region'} · Ø{' '}
                                  {getClubAverageRating(opp).toFixed(1)})
                                </option>
                              );
                            })}
                          </select>
                          <button
                            type="button"
                            className="btn btn--accent btn--sm"
                            onClick={handleConfirmFriendly}
                          >
                            Ansetzen
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Compact Training Focus Selector */}
                <div className="training-bar">
                  <div className="training-bar__head">
                    <span className="training-bar__label">
                      <Dumbbell size={14} />
                      Trainingsfokus
                    </span>
                    <span className="training-bar__hint">{activeFocusMeta.hint}</span>
                  </div>
                  <div
                    className="segmented training-bar__segmented"
                    role="radiogroup"
                    aria-label="Trainingsfokus wählen"
                  >
                    {TRAINING_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={state.trainingFocus === opt.id}
                        className={`segmented__btn ${
                          state.trainingFocus === opt.id ? 'is-active' : ''
                        }`}
                        onClick={() => onChangeTrainingFocus(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary Simulation Actions */}
                <div className="action-row dash-action-row">
                  <button
                    type="button"
                    className="btn btn--primary btn--lg"
                    onClick={onAdvanceWeek}
                  >
                    <Play size={17} />
                    Woche simulieren
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--lg"
                    onClick={() => setShowMultiWeekModal(true)}
                  >
                    <FastForward size={17} />
                    Mehrere Wochen...
                  </button>
                </div>
              </section>

              {/* Compact Mini-Summary Bar */}
              <section className="mini-summary-bar" aria-label="Schnellübersicht">
                <button
                  type="button"
                  className={`mini-summary-chip ${
                    injuredPlayers.length > 0 ? 'mini-summary-chip--danger' : ''
                  }`}
                  onClick={() => onNavigate('squad')}
                >
                  <HeartPulse size={15} />
                  <span className="mini-summary-chip__label">Verletzt</span>
                  <strong className="tnum">{injuredPlayers.length}</strong>
                </button>

                <button
                  type="button"
                  className={`mini-summary-chip ${
                    state.trialists.length > 0 ? 'mini-summary-chip--gold' : ''
                  }`}
                  onClick={() => onNavigate('recruiting')}
                >
                  <UserPlus size={15} />
                  <span className="mini-summary-chip__label">Probetrainings</span>
                  <strong className="tnum">{state.trialists.length}</strong>
                </button>

                <button
                  type="button"
                  className={`mini-summary-chip ${
                    state.pendingTransfers.length > 0 ? 'mini-summary-chip--green' : ''
                  }`}
                  onClick={() => onNavigate('recruiting')}
                >
                  <UserCheck size={15} />
                  <span className="mini-summary-chip__label">Vorverträge</span>
                  <strong className="tnum">{state.pendingTransfers.length}</strong>
                </button>

                <button
                  type="button"
                  className="mini-summary-chip"
                  onClick={() => onNavigate('leagues')}
                >
                  <Trophy size={15} />
                  <span className="mini-summary-chip__label">Liga</span>
                  <strong className="tnum">
                    #{rank} · {userRow ? userRow.points : 0} Pkt.
                  </strong>
                </button>
              </section>
            </div>
          )}

          {/* TAB 2: TABELLE & POKAL */}
          {subTab === 'table' && (
            <div className="dash-week-stack">
              {miniStandings.length > 0 && (
                <section className="card card--flush">
                  <div className="card__header mini-standings__header">
                    <div>
                      <h2 className="card__title">
                        <Trophy size={17} />
                        Tabelle · {userLeague.shortName}
                      </h2>
                      <p className="card__subtitle">
                        Tippe auf einen Verein für den Kader
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => onNavigate('leagues')}
                    >
                      <span>Vollständig</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>

                  <table className="data-table mini-standings__table">
                    <thead>
                      <tr>
                        <th className="num" style={{ width: 34 }}>
                          #
                        </th>
                        <th>Verein</th>
                        <th className="num">Sp.</th>
                        <th className="num">TD</th>
                        <th className="num">Pkt.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {miniStandings.map((entry) => {
                        const club = state.clubs[entry.row.clubId];
                        if (!club) return null;
                        const isUser = club.id === userClub.id;
                        const gd = entry.row.goalsFor - entry.row.goalsAgainst;
                        const zoneClass = getZoneClass(entry.rank);
                        return (
                          <Fragment key={club.id}>
                            {entry.gapBefore && (
                              <tr className="mini-standings__gap">
                                <td colSpan={5}>···</td>
                              </tr>
                            )}
                            <tr
                              className={`is-clickable ${zoneClass} ${
                                isUser ? 'is-user-club' : ''
                              }`}
                              onClick={() => setInspectClubId(club.id)}
                            >
                              <td className="num tnum" style={{ fontWeight: 700 }}>
                                {entry.rank}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="mini-standings__club-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInspectClubId(club.id);
                                  }}
                                >
                                  <ClubCrestFromClub club={club} size="xs" />
                                  <span className="mini-standings__club-name">
                                    {club.name}
                                  </span>
                                </button>
                              </td>
                              <td className="num tnum">{entry.row.played}</td>
                              <td className="num tnum">{formatGoalDiff(gd)}</td>
                              <td className="num tnum" style={{ fontWeight: 700 }}>
                                {entry.row.points}
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </section>
              )}

              {/* Compact Cup Status Card */}
              <button
                type="button"
                className="stat-tile cup-status-tile"
                onClick={() => onNavigate('leagues')}
              >
                <div>
                  <div className="stat-tile__label">{state.cup.name}</div>
                  <div className="stat-tile__value" style={{ fontSize: 15 }}>
                    {cupOpponent
                      ? `Nächste Runde (${state.cup.roundName}): vs. ${cupOpponent.name}`
                      : state.cup.winnerClubId === userClub.id
                        ? 'Pokalsieger!'
                        : 'Ausgeschieden'}
                  </div>
                </div>
                <span className="stat-tile__icon">
                  <Award size={18} />
                </span>
              </button>
            </div>
          )}

          {/* TAB 3: NEWS */}
          {subTab === 'news' && (
            <section className="card card--compact">
              <div className="card__header dash-card-header">
                <h2 className="card__title">
                  <Newspaper size={17} />
                  Aktuelles rund um den Verein
                </h2>
                <span className="pill pill--neutral tnum">
                  {latestNews.length} Meldungen
                </span>
              </div>

              {latestNews.length === 0 ? (
                <div className="empty-state">
                  Noch keine Meldungen — simuliere die erste Woche!
                </div>
              ) : (
                <div className="news-list">
                  {latestNews.map((item) => {
                    const cat = NEWS_CATEGORY_META[item.category] ?? NEWS_CATEGORY_META.club;
                    return (
                      <article key={item.id} className="news-item">
                        <div className="news-item__meta">
                          <span
                            className={`pill ${cat.pillClass}`}
                            style={{ padding: '1px 8px' }}
                          >
                            {cat.label}
                          </span>
                          <span className="tnum">
                            Saison {item.season} · SpT {item.matchday}
                          </span>
                        </div>
                        <div className="news-item__title">{item.title}</div>
                        <p className="news-item__body">{item.body}</p>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Multi-Week Preview Modal */}
      <MultiWeekPreviewModal
        state={state}
        isOpen={showMultiWeekModal}
        onClose={() => setShowMultiWeekModal(false)}
        onConfirm={onAdvanceMultipleWeeks}
      />

      {/* Club Squad Modal for inspecting any team from the dashboard */}
      <ClubSquadModal
        state={state}
        clubId={inspectClubId}
        onClose={() => setInspectClubId(null)}
        onJumpToRecruit={onJumpToRecruit}
        onJumpToOwnSquad={() => onNavigate('squad')}
      />
    </>
  );
}
