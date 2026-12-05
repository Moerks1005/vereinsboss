import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  GraduationCap,
  LayoutDashboard,
  Moon,
  Sun,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import './App.css';
import type {
  DataPackExport,
  FacilityKey,
  GameState,
  NewGameConfig,
  RecruitTalkResult,
  TrainingFocus,
  YouthAgeGroup,
  YouthScoutFocus,
} from './engine/types';
import { getWeekInfo } from './engine/calendar';
import { createInitialGameState } from './engine/generator';
import {
  advanceMultipleWeeks,
  advanceWeek,
  scheduleFriendly,
  setTrainingFocus,
  startNextSeason,
} from './engine/simulation';
import {
  declineTrialist,
  organizeTeamEvent,
  releasePlayer,
  signTrialist,
  talkToPlayer,
  upgradeFacility,
} from './engine/amateurSystem';
import {
  acceptTrialDayPlayer,
  declineTrialDayPlayer,
  dismissYouthProspect,
  organizeTrialDay,
  promoteYouthPlayerToFirstTeam,
  signYouthProspect,
  startYouthScouting,
} from './engine/youthAcademy';
import {
  applyDataPack,
  clearSavedGame,
  loadGameState,
  saveGameState,
} from './engine/storage';
import { ClubCrestFromClub } from './components/ClubCrest';
import { NewGameWizard } from './components/NewGameWizard';
import { DashboardView } from './components/DashboardView';
import { WeeklyReportModal } from './components/WeeklyReportModal';
import { LeaguesView } from './components/LeaguesView';
import { SquadView } from './components/SquadView';
import { YouthAcademyView } from './components/YouthAcademyView';
import { RecruitingView } from './components/RecruitingView';
import { ClubView } from './components/ClubView';
import { APP_VERSION } from './version';

type TabId = 'dashboard' | 'leagues' | 'squad' | 'youth' | 'recruiting' | 'club';
type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'vereinsboss_theme';

function getInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

interface ToastState {
  id: number;
  message: string;
  isError?: boolean;
  durationMs: number;
}

const NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Übersicht', icon: LayoutDashboard },
  { id: 'leagues', label: 'Ligen', icon: Trophy },
  { id: 'squad', label: 'Kader', icon: Users },
  { id: 'youth', label: 'Jugend', icon: GraduationCap },
  { id: 'recruiting', label: 'Scouting', icon: UserPlus },
  { id: 'club', label: 'Verein', icon: Building2 },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [initialSavedState] = useState<GameState | null>(() => loadGameState());
  const [gameState, setGameState] = useState<GameState | null>(initialSavedState);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [recruitTargetClubId, setRecruitTargetClubId] = useState<string | null>(null);
  const [showWeeklyReport, setShowWeeklyReport] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(() =>
    initialSavedState
      ? {
          id: 0,
          message: `Vereinsboss ${APP_VERSION} gestartet`,
          durationMs: 3600,
        }
      : null,
  );
  const toastIdRef = useRef(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#0d1311' : '#0f3d2e');
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const showToast = useCallback(
    (message: string, isError = false, durationMs = 3600) => {
      toastIdRef.current += 1;
      setToast({
        id: toastIdRef.current,
        message,
        isError,
        durationMs,
      });
    },
    [],
  );

  useEffect(() => {
    if (gameState) {
      saveGameState(gameState);
    }
  }, [gameState]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, toast.durationMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [toast]);

  const handleStartCareer = useCallback(
    (config: NewGameConfig) => {
      const next = createInitialGameState(config);
      setGameState(next);
      setShowWeeklyReport(false);
      setActiveTab('dashboard');
      const club = next.clubs[next.userClubId];
      const league = next.leagues[club.leagueId];
      showToast(
        `Willkommen beim ${club.name}! Viel Erfolg in der ${league?.name ?? 'Liga'}.`,
      );
    },
    [showToast],
  );

  const handleAdvanceWeek = useCallback(() => {
    if (!gameState) return;
    const next = advanceWeek(gameState);
    setGameState(next);
    if (next.lastWeekSummaries.length > 0) {
      setShowWeeklyReport(true);
    }
  }, [gameState]);

  const handleAdvanceMultipleWeeks = useCallback(
    (count: number) => {
      if (!gameState) return;
      const next = advanceMultipleWeeks(gameState, count);
      setGameState(next);
      if (next.lastWeekSummaries.length > 0) {
        setShowWeeklyReport(true);
      } else {
        showToast(`${count} Wochen simuliert.`);
      }
    },
    [gameState, showToast],
  );

  const handleChangeTrainingFocus = useCallback(
    (focus: TrainingFocus) => {
      if (!gameState) return;
      const next = setTrainingFocus(gameState, focus);
      setGameState(next);
    },
    [gameState],
  );

  const handleScheduleFriendly = useCallback(
    (week: number, opponentClubId?: string) => {
      if (!gameState) return;
      const res = scheduleFriendly(gameState, week, opponentClubId);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message ?? 'Testspiel für diese Woche angesetzt!');
    },
    [gameState, showToast],
  );

  const handleStartNextSeason = useCallback(() => {
    if (!gameState) return;
    const next = startNextSeason(gameState);
    setGameState(next);
    setShowWeeklyReport(false);
    showToast(`Saison ${next.season} gestartet!`);
  }, [gameState, showToast]);

  const handleReleasePlayer = useCallback(
    (playerId: string) => {
      if (!gameState) return;
      const club = gameState.clubs[gameState.userClubId];
      const player = club.players.find((p) => p.id === playerId);
      const next = releasePlayer(gameState, playerId);
      setGameState(next);
      if (player) {
        showToast(`${player.name} wurde freigestellt.`);
      }
    },
    [gameState, showToast],
  );

  const handleSignTrialist = useCallback(
    (trialistId: string) => {
      if (!gameState) return;
      const offer = gameState.trialists.find((t) => t.id === trialistId);
      const next = signTrialist(gameState, trialistId);
      setGameState(next);
      if (offer) {
        showToast(`${offer.player.name} wurde in den Kader aufgenommen!`);
      }
    },
    [gameState, showToast],
  );

  const handleDeclineTrialist = useCallback(
    (trialistId: string) => {
      if (!gameState) return;
      const offer = gameState.trialists.find((t) => t.id === trialistId);
      const next = declineTrialist(gameState, trialistId);
      setGameState(next);
      if (offer) {
        showToast(`${offer.player.name} wurde abgesagt.`);
      }
    },
    [gameState, showToast],
  );

  const handleTalkToPlayer = useCallback(
    (targetClubId: string, playerId: string): RecruitTalkResult => {
      if (!gameState) {
        return {
          accepted: false,
          chancePercent: 0,
          playerName: '',
          fromClubName: '',
          dialogue: '',
          factors: [],
        };
      }
      const { state: next, result } = talkToPlayer(gameState, targetClubId, playerId);
      setGameState(next);
      if (result.accepted) {
        showToast(`${result.playerName} wechselt zu deinem Verein!`);
      }
      return result;
    },
    [gameState, showToast],
  );

  const handleUpgradeFacility = useCallback(
    (key: FacilityKey) => {
      if (!gameState) return;
      const res = upgradeFacility(gameState, key);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast('Sportplatz-Ausstattung erfolgreich ausgebaut!');
    },
    [gameState, showToast],
  );

  const handleOrganizeEvent = useCallback(
    (eventType: 'stammtisch' | 'trainingslager' | 'vereinsfest') => {
      if (!gameState) return;
      const res = organizeTeamEvent(gameState, eventType);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message);
    },
    [gameState, showToast],
  );

  // Youth Academy Handlers
  const handlePromoteYouthPlayer = useCallback(
    (youthPlayerId: string) => {
      if (!gameState) return;
      const res = promoteYouthPlayerToFirstTeam(gameState, youthPlayerId);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(
        `${res.playerName ?? 'Jugendspieler'} wurde in die 1. Mannschaft hochgezogen!`,
      );
    },
    [gameState, showToast],
  );

  const handleStartYouthScouting = useCallback(
    (focus: YouthScoutFocus, targetGroup: YouthAgeGroup | 'ALL') => {
      if (!gameState) return;
      const res = startYouthScouting(gameState, focus, targetGroup);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message ?? 'Jugendscouting erfolgreich gestartet!');
    },
    [gameState, showToast],
  );

  const handleSignYouthProspect = useCallback(
    (prospectId: string) => {
      if (!gameState) return;
      const res = signYouthProspect(gameState, prospectId);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(
        `${res.playerName ?? 'Jugendtalent'} wurde in die Jugendakademie aufgenommen!`,
      );
    },
    [gameState, showToast],
  );

  const handleDismissYouthProspect = useCallback(
    (prospectId: string) => {
      if (!gameState) return;
      const prospect = gameState.youthAcademy.scoutedProspects.find(
        (p) => p.id === prospectId,
      );
      const next = dismissYouthProspect(gameState, prospectId);
      setGameState(next);
      showToast(
        prospect
          ? `${prospect.name} wurde abgelehnt.`
          : 'Scout-Talent wurde abgelehnt.',
      );
    },
    [gameState, showToast],
  );

  const handleOrganizeTrialDay = useCallback(() => {
    if (!gameState) return;
    const res = organizeTrialDay(gameState);
    if (res.error) {
      showToast(res.error, true);
      return;
    }
    setGameState(res.state);
    showToast(res.message ?? 'Sichtungstag erfolgreich durchgeführt!');
  }, [gameState, showToast]);

  const handleAcceptTrialDayPlayer = useCallback(
    (candidateId: string) => {
      if (!gameState) return;
      const res = acceptTrialDayPlayer(gameState, candidateId);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(
        `${res.playerName ?? 'Talent'} wurde vom Sichtungstag in die Akademie aufgenommen!`,
      );
    },
    [gameState, showToast],
  );

  const handleDeclineTrialDayPlayer = useCallback(
    (candidateId: string) => {
      if (!gameState) return;
      const candidate = gameState.youthAcademy.trialDayCandidates.find(
        (c) => c.id === candidateId,
      );
      const next = declineTrialDayPlayer(gameState, candidateId);
      setGameState(next);
      showToast(
        candidate
          ? `${candidate.name} wurde abgesagt.`
          : 'Sichtungstag-Kandidat wurde abgesagt.',
      );
    },
    [gameState, showToast],
  );

  const handleImportDataPack = useCallback(
    (pack: DataPackExport) => {
      if (!gameState) return;
      const res = applyDataPack(gameState, pack);
      setGameState(res.state);
      showToast(
        `Datenpaket übernommen: ${res.appliedClubs} Vereine, ${res.appliedLeagues} Ligen aktualisiert.`,
      );
    },
    [gameState, showToast],
  );

  const handleResetCareer = useCallback(() => {
    clearSavedGame();
    setGameState(null);
    setActiveTab('dashboard');
    setRecruitTargetClubId(null);
  }, []);

  const handleJumpToRecruit = useCallback((clubId: string) => {
    setRecruitTargetClubId(clubId);
    setActiveTab('recruiting');
  }, []);

  if (!gameState) {
    return (
      <NewGameWizard
        onStartCareer={handleStartCareer}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />
    );
  }

  const userClub = gameState.clubs[gameState.userClubId];
  const userLeague = gameState.leagues[userClub.leagueId];
  const weekInfo = getWeekInfo(gameState.season, gameState.currentWeek);
  const trialistCount = gameState.trialists.length;
  const youthBadgeCount =
    (gameState.youthAcademy?.scoutedProspects.length ?? 0) +
    (gameState.youthAcademy?.trialDayCandidates.length ?? 0);

  return (
    <>
      <div className="app-shell">
        {/* Desktop Sidebar */}
        <aside className="sidebar" aria-label="Hauptnavigation">
          <div className="sidebar__brand">
            <div className="sidebar__logo-mark">VB</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="sidebar__brand-title">Vereinsboss</div>
              <span className="sidebar__brand-sub">
                {gameState.regionFocus} · {APP_VERSION}
              </span>
            </div>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={handleToggleTheme}
              aria-label={
                theme === 'dark' ? 'Zum Tagmodus wechseln' : 'Zum Nachtmodus wechseln'
              }
              title={theme === 'dark' ? 'Tagmodus' : 'Nachtmodus'}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>

          <div className="sidebar__club-card">
            <ClubCrestFromClub club={userClub} size="sm" />
            <div style={{ minWidth: 0 }}>
              <div className="sidebar__club-name">{userClub.name}</div>
              <div className="sidebar__club-meta">{userLeague.shortName}</div>
            </div>
          </div>

          <nav className="sidebar__nav">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar__nav-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                  {item.id === 'recruiting' && trialistCount > 0 && (
                    <span className="sidebar__badge">{trialistCount}</span>
                  )}
                  {item.id === 'youth' && youthBadgeCount > 0 && (
                    <span className="sidebar__badge">{youthBadgeCount}</span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="sidebar__footer tnum">
            <span>{weekInfo.seasonLabel}</span>
            <span>
              {gameState.phase === 'season_end'
                ? 'Saisonende'
                : weekInfo.weekLabel}
            </span>
          </div>
        </aside>

        {/* Mobile Top Bar & Content */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <header className="mobile-topbar">
            <div className="mobile-topbar__club">
              <ClubCrestFromClub club={userClub} size="sm" />
              <div className="mobile-topbar__info">
                <div className="mobile-topbar__name">{userClub.name}</div>
                <div className="mobile-topbar__sub">
                  {userLeague.name} · {weekInfo.seasonLabel}
                </div>
              </div>
            </div>
            <div className="mobile-topbar__right">
              <span className="mobile-topbar__pill tnum">
                {gameState.phase === 'season_end'
                  ? 'Saisonende'
                  : `KW ${String(weekInfo.kw).padStart(2, '0')} · ${weekInfo.shortDateRange}`}
              </span>
              <button
                type="button"
                className="theme-toggle-btn"
                onClick={handleToggleTheme}
                aria-label={
                  theme === 'dark' ? 'Zum Tagmodus wechseln' : 'Zum Nachtmodus wechseln'
                }
                title={theme === 'dark' ? 'Tagmodus' : 'Nachtmodus'}
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>
            </div>
          </header>

          {/* Main Content */}
          <main className="main-content">
            <div className="main-container">
              {activeTab === 'dashboard' && (
                <DashboardView
                  state={gameState}
                  onAdvanceWeek={handleAdvanceWeek}
                  onAdvanceMultipleWeeks={handleAdvanceMultipleWeeks}
                  onChangeTrainingFocus={handleChangeTrainingFocus}
                  onScheduleFriendly={handleScheduleFriendly}
                  onOpenWeeklyReport={() => setShowWeeklyReport(true)}
                  onStartNextSeason={handleStartNextSeason}
                  onNavigate={setActiveTab}
                  onJumpToRecruit={handleJumpToRecruit}
                />
              )}

              {activeTab === 'leagues' && (
                <LeaguesView
                  state={gameState}
                  onJumpToRecruit={handleJumpToRecruit}
                />
              )}

              {activeTab === 'squad' && (
                <SquadView
                  state={gameState}
                  onReleasePlayer={handleReleasePlayer}
                />
              )}

              {activeTab === 'youth' && (
                <YouthAcademyView
                  state={gameState}
                  onPromoteYouthPlayer={handlePromoteYouthPlayer}
                  onStartYouthScouting={handleStartYouthScouting}
                  onSignYouthProspect={handleSignYouthProspect}
                  onDismissYouthProspect={handleDismissYouthProspect}
                  onOrganizeTrialDay={handleOrganizeTrialDay}
                  onAcceptTrialDayPlayer={handleAcceptTrialDayPlayer}
                  onDeclineTrialDayPlayer={handleDeclineTrialDayPlayer}
                />
              )}

              {activeTab === 'recruiting' && (
                <RecruitingView
                  key={recruitTargetClubId ?? 'default'}
                  state={gameState}
                  initialTargetClubId={recruitTargetClubId}
                  onSignTrialist={handleSignTrialist}
                  onDeclineTrialist={handleDeclineTrialist}
                  onTalkToPlayer={handleTalkToPlayer}
                />
              )}

              {activeTab === 'club' && (
                <ClubView
                  state={gameState}
                  onUpgradeFacility={handleUpgradeFacility}
                  onOrganizeEvent={handleOrganizeEvent}
                  onImportDataPack={handleImportDataPack}
                  onResetCareer={handleResetCareer}
                  onNotify={showToast}
                />
              )}
            </div>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation (top-level sibling for reliable fixed positioning) */}
      <nav className="bottom-nav" aria-label="Mobile Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-nav__btn ${isActive ? 'is-active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={19} />
              <span>{item.label}</span>
              {item.id === 'recruiting' && trialistCount > 0 && (
                <span className="bottom-nav__dot">{trialistCount}</span>
              )}
              {item.id === 'youth' && youthBadgeCount > 0 && (
                <span className="bottom-nav__dot">{youthBadgeCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Step-by-Step Weekly Report Modal */}
      {showWeeklyReport && (gameState.lastWeekSummaries?.length ?? 0) > 0 && (
        <WeeklyReportModal
          key={`${gameState.season}-${gameState.currentWeek}-${gameState.lastWeekSummaries.length}`}
          state={gameState}
          summaries={gameState.lastWeekSummaries}
          isOpen={showWeeklyReport}
          onClose={() => setShowWeeklyReport(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`toast ${toast.isError ? 'toast--error' : ''}`}
          role="status"
          aria-live="polite"
        >
          {toast.message}
        </div>
      )}
    </>
  );
}
