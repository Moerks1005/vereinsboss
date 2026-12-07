import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  FlaskConical,
  GraduationCap,
  LayoutDashboard,
  Moon,
  Sun,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import './App.css';
import type {
  ClubAlert,
  CouncilResponseChoice,
  DataPackExport,
  FacilityKey,
  GameState,
  MemberCampaignType,
  MemberFeeTier,
  NewGameConfig,
  Position,
  RecruitTalkResult,
  ScoutAgeFocus,
  ScoutScope,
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
  acceptSponsorOffer,
  runMemberCampaign,
  setMemberFeeTier,
} from './engine/finances';
import { offerPlayerContract } from './engine/contracts';
import { fireScout, hireScout, startScoutAssignment } from './engine/scouting';
import { resolveTeamCouncilRequest } from './engine/teamCouncil';
import {
  setTestModeEnabled,
  testModeSkipSeasons,
  testModeSkipToSeasonEnd,
  testModeSwitchLeague,
} from './engine/testMode';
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
import { UrgentAlertModal } from './components/UrgentAlertModal';
import { TeamCouncilModal } from './components/TeamCouncilModal';
import { TestModeModal } from './components/TestModeModal';
import { LeaguesView } from './components/LeaguesView';
import { SquadView } from './components/SquadView';
import { YouthAcademyView } from './components/YouthAcademyView';
import { RecruitingView } from './components/RecruitingView';
import { ClubView, type ClubSubTab } from './components/ClubView';
import { APP_VERSION } from './version';

type TabId = 'dashboard' | 'leagues' | 'squad' | 'youth' | 'recruiting' | 'club';
type ThemeMode = 'light' | 'dark';
export type AutoReportMode = 'smart' | 'always' | 'off';

const THEME_STORAGE_KEY = 'vereinsboss_theme';
const AUTO_REPORT_STORAGE_KEY = 'vereinsboss_auto_report';

function getInitialAutoReportMode(): AutoReportMode {
  try {
    const stored = window.localStorage.getItem(AUTO_REPORT_STORAGE_KEY);
    if (stored === 'smart' || stored === 'always' || stored === 'off') {
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return 'smart';
}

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
  const [autoReportMode, setAutoReportMode] = useState<AutoReportMode>(
    getInitialAutoReportMode,
  );
  const [initialSavedState] = useState<GameState | null>(() => loadGameState());
  const [gameState, setGameState] = useState<GameState | null>(initialSavedState);
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [recruitTargetClubId, setRecruitTargetClubId] = useState<string | null>(null);
  const [showWeeklyReport, setShowWeeklyReport] = useState(false);
  const [showCouncilModal, setShowCouncilModal] = useState(false);
  const [showTestModeModal, setShowTestModeModal] = useState(false);
  const [urgentAlerts, setUrgentAlerts] = useState<ClubAlert[]>([]);
  const [clubInitialSubTab, setClubInitialSubTab] = useState<ClubSubTab>('finances');
  const [clubViewKey, setClubViewKey] = useState(0);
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

  const handleCycleAutoReportMode = useCallback(() => {
    setAutoReportMode((prev) => {
      const nextMode: AutoReportMode =
        prev === 'smart' ? 'always' : prev === 'always' ? 'off' : 'smart';
      try {
        window.localStorage.setItem(AUTO_REPORT_STORAGE_KEY, nextMode);
      } catch {
        // ignore storage errors
      }
      return nextMode;
    });
  }, []);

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

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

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

  const shouldOpenReport = useCallback(
    (next: GameState, isMultiWeek: boolean): boolean => {
      const summaries = next.lastWeekSummaries ?? [];
      if (summaries.length === 0) return false;
      if (autoReportMode === 'off') return false;
      if (autoReportMode === 'always' || isMultiWeek) return true;
      return summaries.some(
        (s) =>
          s.matchReports.length > 0 ||
          (s.departures?.length ?? 0) > 0 ||
          s.training.developedPlayers.length > 0 ||
          s.training.injuries.length > 0 ||
          s.transferArrivals.length > 0 ||
          s.moodEvents.length > 0 ||
          s.notes.length > 0,
      );
    },
    [autoReportMode],
  );

  const collectAlertsFromState = useCallback((next: GameState): ClubAlert[] => {
    const all: ClubAlert[] = [];
    for (const s of next.lastWeekSummaries ?? []) {
      if (s.alerts && s.alerts.length > 0) {
        all.push(...s.alerts);
      }
    }
    return all;
  }, []);

  const handleAdvanceWeek = useCallback(() => {
    if (!gameState) return;
    const next = advanceWeek(gameState);
    setGameState(next);
    const alerts = collectAlertsFromState(next);
    if (alerts.length > 0) {
      setUrgentAlerts(alerts);
    }
    if (shouldOpenReport(next, false)) {
      setShowWeeklyReport(true);
    } else {
      setShowWeeklyReport(false);
      const s = next.lastWeekSummaries[0];
      if (s) {
        const staminaStr =
          typeof s.training.avgStamina === 'number'
            ? ` · Frische ${s.training.avgStamina}%`
            : '';
        showToast(`${s.weekLabel} simuliert${staminaStr}`, false, 2400);
      }
    }
  }, [gameState, collectAlertsFromState, shouldOpenReport, showToast]);

  const handleAdvanceMultipleWeeks = useCallback(
    (count: number) => {
      if (!gameState) return;
      const next = advanceMultipleWeeks(gameState, count);
      setGameState(next);
      const alerts = collectAlertsFromState(next);
      if (alerts.length > 0) {
        setUrgentAlerts(alerts);
      }
      if (shouldOpenReport(next, true)) {
        setShowWeeklyReport(true);
      } else {
        setShowWeeklyReport(false);
        showToast(`${next.lastWeekSummaries.length || count} Wochen simuliert.`, false, 2600);
      }
    },
    [gameState, collectAlertsFromState, shouldOpenReport, showToast],
  );

  const handleChangeMemberFeeTier = useCallback(
    (feeTier: MemberFeeTier) => {
      if (!gameState) return;
      const next = setMemberFeeTier(gameState, feeTier);
      setGameState(next);
      showToast('Mitgliedsbeitrag aktualisiert.', false, 2200);
    },
    [gameState, showToast],
  );

  const handleRunMemberCampaign = useCallback(
    (campaign: MemberCampaignType) => {
      if (!gameState) return;
      const res = runMemberCampaign(gameState, campaign);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message ?? 'Mitglieder-Kampagne erfolgreich!');
    },
    [gameState, showToast],
  );

  const handleAcceptSponsorOffer = useCallback(
    (offerId: string) => {
      if (!gameState) return;
      const res = acceptSponsorOffer(gameState, offerId);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message ?? 'Sponsorenvertrag unterschrieben!');
    },
    [gameState, showToast],
  );

  const handleNavigateAlert = useCallback((alert: ClubAlert) => {
    setUrgentAlerts([]);
    setShowWeeklyReport(false);
    if (alert.type === 'council_request') {
      setShowCouncilModal(true);
      return;
    }
    if (alert.targetClubSubTab) {
      setClubInitialSubTab(alert.targetClubSubTab);
      setClubViewKey((k) => k + 1);
    }
    setActiveTab(alert.targetTab);
  }, []);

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
        showToast(`${player.name} wurde freigestellt.`, false, 2400);
      }
    },
    [gameState, showToast],
  );

  const handleOfferPlayerContract = useCallback(
    (
      playerId: string,
      monthlyWage: number,
      contractSeasons: number,
    ): { accepted: boolean; message: string } => {
      if (!gameState) return { accepted: false, message: 'Kein Spielstand aktiv.' };
      const res = offerPlayerContract(gameState, playerId, monthlyWage, contractSeasons);
      if (res.error) {
        showToast(res.error, true);
        return { accepted: false, message: res.error };
      }
      if (res.accepted) {
        setGameState(res.state);
        showToast(res.message);
      }
      return { accepted: res.accepted, message: res.message };
    },
    [gameState, showToast],
  );

  const handleSignTrialist = useCallback(
    (trialistId: string, offeredWage?: number) => {
      if (!gameState) return;
      const offer = gameState.trialists.find((t) => t.id === trialistId);
      const next = signTrialist(gameState, trialistId, offeredWage);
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
    (
      targetClubId: string,
      playerId: string,
      offeredWage?: number,
      contractSeasons?: number,
    ): RecruitTalkResult => {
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
      const { state: next, result } = talkToPlayer(
        gameState,
        targetClubId,
        playerId,
        offeredWage,
        contractSeasons,
      );
      setGameState(next);
      if (result.accepted) {
        showToast(`${result.playerName} wechselt zu deinem Verein!`);
      }
      return result;
    },
    [gameState, showToast],
  );

  const handleHireScout = useCallback(
    (candidateId: string) => {
      if (!gameState) return;
      const res = hireScout(gameState, candidateId);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message ?? 'Scout eingestellt!');
    },
    [gameState, showToast],
  );

  const handleFireScout = useCallback(
    (scoutId: string) => {
      if (!gameState) return;
      const res = fireScout(gameState, scoutId);
      setGameState(res.state);
      if (res.message) showToast(res.message);
    },
    [gameState, showToast],
  );

  const handleStartScoutAssignment = useCallback(
    (
      scoutId: string,
      position: 'ALL' | Position,
      ageFocus: ScoutAgeFocus,
      scope: ScoutScope,
    ) => {
      if (!gameState) return;
      const res = startScoutAssignment(gameState, scoutId, position, ageFocus, scope);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message ?? 'Scout wurde beauftragt!');
    },
    [gameState, showToast],
  );

  const handleResolveCouncil = useCallback(
    (choice: CouncilResponseChoice) => {
      if (!gameState) return;
      const res = resolveTeamCouncilRequest(gameState, choice);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      showToast(res.message);
    },
    [gameState, showToast],
  );

  const handleToggleTestMode = useCallback(
    (enabled: boolean) => {
      if (!gameState) return;
      setGameState(setTestModeEnabled(gameState, enabled));
      showToast(enabled ? 'Testmodus aktiviert!' : 'Testmodus deaktiviert.');
    },
    [gameState, showToast],
  );

  const handleTestSwitchLeague = useCallback(
    (leagueId: string) => {
      if (!gameState) return;
      const res = testModeSwitchLeague(gameState, leagueId);
      if (res.error) {
        showToast(res.error, true);
        return;
      }
      setGameState(res.state);
      setShowWeeklyReport(false);
      setUrgentAlerts([]);
      showToast(res.message);
    },
    [gameState, showToast],
  );

  const handleTestSkipToSeasonEnd = useCallback(() => {
    if (!gameState) return;
    const next = testModeSkipToSeasonEnd(gameState);
    setGameState(next);
    setShowWeeklyReport(false);
    setUrgentAlerts([]);
    showToast(`Saison ${next.season} bis zum Saisonende simuliert!`);
  }, [gameState, showToast]);

  const handleTestSkipSeasons = useCallback(
    (count: number) => {
      if (!gameState) return;
      const next = testModeSkipSeasons(gameState, count);
      setGameState(next);
      setShowWeeklyReport(false);
      setUrgentAlerts([]);
      const club = next.clubs[next.userClubId];
      const lg = next.leagues[club.leagueId];
      showToast(
        `${count} ${count === 1 ? 'Saison' : 'Saisons'} übersprungen → Saison ${next.season} (${lg?.name ?? ''})`,
      );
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

          <div style={{ padding: '0 10px 8px' }}>
            <button
              type="button"
              className={`btn btn--sm btn--block ${gameState.testModeEnabled ? 'btn--primary' : 'btn--ghost'}`}
              style={{ justifyContent: 'center', fontSize: 11.5 }}
              onClick={() => setShowTestModeModal(true)}
            >
              <FlaskConical size={14} />
              <span>{gameState.testModeEnabled ? 'Testmodus (AN)' : 'Testmodus'}</span>
            </button>
          </div>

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
                style={
                  gameState.testModeEnabled
                    ? { background: 'var(--brand-accent)', color: '#ffffff' }
                    : undefined
                }
                onClick={() => setShowTestModeModal(true)}
                aria-label="Testmodus öffnen"
                title="Testmodus"
              >
                <FlaskConical size={15} />
              </button>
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
                  autoReportMode={autoReportMode}
                  onCycleAutoReportMode={handleCycleAutoReportMode}
                  onAdvanceWeek={handleAdvanceWeek}
                  onAdvanceMultipleWeeks={handleAdvanceMultipleWeeks}
                  onChangeTrainingFocus={handleChangeTrainingFocus}
                  onScheduleFriendly={handleScheduleFriendly}
                  onOpenWeeklyReport={() => setShowWeeklyReport(true)}
                  onStartNextSeason={handleStartNextSeason}
                  onNavigate={setActiveTab}
                  onJumpToRecruit={handleJumpToRecruit}
                  onOpenCouncilModal={() => setShowCouncilModal(true)}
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
                  onOfferContract={handleOfferPlayerContract}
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
                  onHireScout={handleHireScout}
                  onFireScout={handleFireScout}
                  onStartScoutAssignment={handleStartScoutAssignment}
                />
              )}

              {activeTab === 'club' && (
                <ClubView
                  key={`club-${clubViewKey}`}
                  state={gameState}
                  initialSubTab={clubInitialSubTab}
                  onUpgradeFacility={handleUpgradeFacility}
                  onOrganizeEvent={handleOrganizeEvent}
                  onChangeMemberFeeTier={handleChangeMemberFeeTier}
                  onRunMemberCampaign={handleRunMemberCampaign}
                  onAcceptSponsorOffer={handleAcceptSponsorOffer}
                  onImportDataPack={handleImportDataPack}
                  onResetCareer={handleResetCareer}
                  onOpenCouncilModal={() => setShowCouncilModal(true)}
                  onOpenTestMode={() => setShowTestModeModal(true)}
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

      {/* Single-Page Weekly Report Modal */}
      {showWeeklyReport && (gameState.lastWeekSummaries?.length ?? 0) > 0 && (
        <WeeklyReportModal
          key={`${gameState.season}-${gameState.currentWeek}-${gameState.lastWeekSummaries.length}`}
          state={gameState}
          summaries={gameState.lastWeekSummaries}
          isOpen={showWeeklyReport}
          onClose={() => setShowWeeklyReport(false)}
          onAdvanceNextWeek={handleAdvanceWeek}
        />
      )}

      {/* Urgent Pop-up Alerts */}
      {urgentAlerts.length > 0 && (
        <UrgentAlertModal
          alerts={urgentAlerts}
          onClose={() => setUrgentAlerts([])}
          onNavigateAlert={handleNavigateAlert}
        />
      )}

      {/* Team Council (Mannschaftsrat) Request Modal */}
      <TeamCouncilModal
        state={gameState}
        isOpen={showCouncilModal}
        onClose={() => setShowCouncilModal(false)}
        onResolve={handleResolveCouncil}
      />

      {/* Testmodus Menu Modal */}
      <TestModeModal
        state={gameState}
        isOpen={showTestModeModal}
        onClose={() => setShowTestModeModal(false)}
        onToggleTestMode={handleToggleTestMode}
        onSwitchLeague={handleTestSwitchLeague}
        onSkipToSeasonEnd={handleTestSkipToSeasonEnd}
        onSkipSeasons={handleTestSkipSeasons}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`toast ${toast.isError ? 'toast--error' : ''}`}
          role="status"
          aria-live="polite"
          title="Tippen zum Schließen"
          onClick={() => setToast(null)}
        >
          <span>{toast.message}</span>
          <span className="toast__close" aria-hidden="true">
            <X size={15} />
          </span>
        </div>
      )}
    </>
  );
}
