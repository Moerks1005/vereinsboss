import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  LayoutDashboard,
  Moon,
  Sun,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  DataPackExport,
  FacilityKey,
  GameState,
  NewGameConfig,
  RecruitTalkResult,
} from './engine/types';
import { createInitialGameState } from './engine/generator';
import {
  advanceMatchday,
  advanceMultipleMatchdays,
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
  applyDataPack,
  clearSavedGame,
  loadGameState,
  saveGameState,
} from './engine/storage';
import { ClubCrestFromClub } from './components/ClubCrest';
import { NewGameWizard } from './components/NewGameWizard';
import { DashboardView } from './components/DashboardView';
import { LeaguesView } from './components/LeaguesView';
import { SquadView } from './components/SquadView';
import { RecruitingView } from './components/RecruitingView';
import { ClubView } from './components/ClubView';
import { APP_VERSION } from './version';

type TabId = 'dashboard' | 'leagues' | 'squad' | 'recruiting' | 'club';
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
  message: string;
  isError?: boolean;
}

const NAV_ITEMS: { id: TabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Übersicht', icon: LayoutDashboard },
  { id: 'leagues', label: 'Ligen', icon: Trophy },
  { id: 'squad', label: 'Kader', icon: Users },
  { id: 'recruiting', label: 'Scouting', icon: UserPlus },
  { id: 'club', label: 'Verein', icon: Building2 },
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [gameState, setGameState] = useState<GameState | null>(() => loadGameState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [recruitTargetClubId, setRecruitTargetClubId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(() =>
    loadGameState() ? { message: `Vereinsboss ${APP_VERSION} gestartet` } : null,
  );
  const toastTimerRef = useRef<number | null>(null);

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

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  useEffect(() => {
    if (gameState) {
      saveGameState(gameState);
    }
  }, [gameState]);

  useEffect(() => {
    if (toast && toastTimerRef.current === null) {
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 3400);
    }
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [toast]);

  const handleStartCareer = useCallback(
    (config: NewGameConfig) => {
      const next = createInitialGameState(config);
      setGameState(next);
      setActiveTab('dashboard');
      const club = next.clubs[next.userClubId];
      showToast(`Willkommen beim ${club.name}! Viel Erfolg in der Kreisliga.`);
    },
    [showToast],
  );

  const handlePlayMatchday = useCallback(() => {
    setGameState((prev) => {
      if (!prev) return prev;
      return advanceMatchday(prev);
    });
  }, []);

  const handlePlayMultiple = useCallback(
    (count: number) => {
      setGameState((prev) => {
        if (!prev) return prev;
        return advanceMultipleMatchdays(prev, count);
      });
      showToast(`${count} Spieltage simuliert.`);
    },
    [showToast],
  );

  const handleStartNextSeason = useCallback(() => {
    setGameState((prev) => {
      if (!prev) return prev;
      const next = startNextSeason(prev);
      showToast(`Saison ${next.season} gestartet!`);
      return next;
    });
  }, [showToast]);

  const handleReleasePlayer = useCallback(
    (playerId: string) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const club = prev.clubs[prev.userClubId];
        const player = club.players.find((p) => p.id === playerId);
        const next = releasePlayer(prev, playerId);
        if (player) {
          showToast(`${player.name} wurde freigestellt.`);
        }
        return next;
      });
    },
    [showToast],
  );

  const handleSignTrialist = useCallback(
    (trialistId: string) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const offer = prev.trialists.find((t) => t.id === trialistId);
        const next = signTrialist(prev, trialistId);
        if (offer) {
          showToast(`${offer.player.name} wurde in den Kader aufgenommen!`);
        }
        return next;
      });
    },
    [showToast],
  );

  const handleDeclineTrialist = useCallback(
    (trialistId: string) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const offer = prev.trialists.find((t) => t.id === trialistId);
        const next = declineTrialist(prev, trialistId);
        if (offer) {
          showToast(`${offer.player.name} wurde abgesagt.`);
        }
        return next;
      });
    },
    [showToast],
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
      setGameState((prev) => {
        if (!prev) return prev;
        const res = upgradeFacility(prev, key);
        if (res.error) {
          showToast(res.error, true);
          return prev;
        }
        showToast('Sportplatz-Ausstattung erfolgreich ausgebaut!');
        return res.state;
      });
    },
    [showToast],
  );

  const handleOrganizeEvent = useCallback(
    (eventType: 'stammtisch' | 'trainingslager' | 'vereinsfest') => {
      setGameState((prev) => {
        if (!prev) return prev;
        const res = organizeTeamEvent(prev, eventType);
        if (res.error) {
          showToast(res.error, true);
          return prev;
        }
        showToast(res.message);
        return res.state;
      });
    },
    [showToast],
  );

  const handleImportDataPack = useCallback(
    (pack: DataPackExport) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const res = applyDataPack(prev, pack);
        showToast(
          `Datenpaket übernommen: ${res.appliedClubs} Vereine, ${res.appliedLeagues} Ligen aktualisiert.`,
        );
        return res.state;
      });
    },
    [showToast],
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
  const trialistCount = gameState.trialists.length;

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
                </button>
              );
            })}
          </nav>

          <div className="sidebar__footer tnum">
            <span>Saison {gameState.season}</span>
            <span>
              {gameState.phase === 'season_end'
                ? 'Saisonende'
                : `SpT ${gameState.matchday}/${gameState.maxMatchdays}`}
            </span>
          </div>
        </aside>

        {/* Mobile Top Bar & Content */}
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <header className="mobile-topbar">
            <div className="mobile-topbar__club">
              <ClubCrestFromClub club={userClub} size="sm" />
              <div style={{ minWidth: 0 }}>
                <div className="mobile-topbar__name">{userClub.name}</div>
                <div className="mobile-topbar__sub">
                  {userLeague.name} · {APP_VERSION}
                </div>
              </div>
            </div>
            <div className="mobile-topbar__right">
              <span className="mobile-topbar__pill">
                S{gameState.season} ·{' '}
                {gameState.phase === 'season_end'
                  ? 'Ende'
                  : `SpT ${gameState.matchday}/${gameState.maxMatchdays}`}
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
                onPlayMatchday={handlePlayMatchday}
                onPlayMultiple={handlePlayMultiple}
                onStartNextSeason={handleStartNextSeason}
                onNavigate={setActiveTab}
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
              <Icon size={20} />
              <span>{item.label}</span>
              {item.id === 'recruiting' && trialistCount > 0 && (
                <span className="bottom-nav__dot">{trialistCount}</span>
              )}
            </button>
          );
        })}
      </nav>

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
