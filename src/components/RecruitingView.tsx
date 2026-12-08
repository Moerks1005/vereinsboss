import { useMemo, useState } from 'react';
import {
  Binoculars,
  CalendarCheck,
  Check,
  Clock,
  Compass,
  FileCheck2,
  FileSignature,
  Lock,
  MessageSquare,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Club,
  GameState,
  PendingTransfer,
  Player,
  PlayingTimeRole,
  Position,
  RecruitTalkResult,
  ScoutAgeFocus,
  ScoutScope,
} from '../engine/types';
import { getFacilityScore } from '../engine/generator';
import {
  PERSONALITY_META,
  evaluateRecruitChance,
  getLeagueAverageFacilityScore,
  getLeagueAverageMood,
  getTalkCooldownRemaining,
} from '../engine/amateurSystem';
import {
  getExpectedMonthlyWage,
  getWageStepForTier,
  hasContractsForTier,
} from '../engine/contracts';
import {
  getMaxScoutsForTier,
  getPerceivedPlayerRating,
  isSeniorScoutingUnlocked,
} from '../engine/scouting';
import { getTransferWindowStatus, getWeekInfo } from '../engine/calendar';
import { ClubCrestFromClub } from './ClubCrest';
import { formatEuro, getLoyaltyLabel, getPositionClass, getRoleClass } from './formatters';

interface RecruitingViewProps {
  state: GameState;
  initialTargetClubId: string | null;
  onSignTrialist: (trialistId: string, offeredWage?: number) => void;
  onDeclineTrialist: (trialistId: string) => void;
  onTalkToPlayer: (
    targetClubId: string,
    playerId: string,
    offeredWage?: number,
    contractSeasons?: number,
  ) => RecruitTalkResult;
  onHireScout: (candidateId: string) => void;
  onFireScout: (scoutId: string) => void;
  onStartScoutAssignment: (
    scoutId: string,
    position: 'ALL' | Position,
    ageFocus: ScoutAgeFocus,
    scope: ScoutScope,
  ) => void;
}

type RecruitSortKey = 'rating_desc' | 'rating_asc' | 'chance_desc' | 'age_asc';

function formatTrialistExpiry(season: number, expiresWeek: number): string {
  if (expiresWeek >= 1 && expiresWeek <= 52) {
    const info = getWeekInfo(season, expiresWeek);
    const kwStr = String(info.kw).padStart(2, '0');
    return `Bis KW ${kwStr} (Wo. ${expiresWeek})`;
  }
  return `Bis Woche ${expiresWeek}`;
}

function formatTargetWindowBadge(targetWindow: PendingTransfer['targetWindow']): string {
  return targetWindow === 'winter'
    ? 'Ab 1. Jan · WP II (Winter)'
    : 'Ab 1. Jul · WP I (Sommer)';
}

export function RecruitingView({
  state,
  initialTargetClubId,
  onSignTrialist,
  onDeclineTrialist,
  onTalkToPlayer,
  onHireScout,
  onFireScout,
  onStartScoutAssignment,
}: RecruitingViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const tier = userLeague.tier;
  const currentWeek = state.currentWeek ?? 1;
  const contractsUnlocked = hasContractsForTier(tier);
  const scoutsUnlocked = isSeniorScoutingUnlocked(tier);
  const maxScouts = getMaxScoutsForTier(tier);
  const wageStep = getWageStepForTier(tier);

  const transferWindow = useMemo(
    () => getTransferWindowStatus(currentWeek),
    [currentWeek],
  );
  const pendingTransfers = useMemo(
    () => state.pendingTransfers ?? [],
    [state.pendingTransfers],
  );

  const pendingByPlayerId = useMemo(() => {
    const map = new Map<string, PendingTransfer>();
    for (const pt of pendingTransfers) {
      map.set(pt.playerId, pt);
    }
    return map;
  }, [pendingTransfers]);

  const [activeTab, setActiveTab] = useState<'trialists' | 'talks' | 'scouts'>(
    initialTargetClubId ? 'talks' : 'trialists',
  );

  // Browsable leagues: user's league + local cluster + adjacent tiers
  const browsableLeagues = useMemo(() => {
    return state.leagueOrder
      .map((id) => state.leagues[id])
      .filter((l) => {
        if (!l) return false;
        if (l.id === userLeague.id) return true;
        if (userLeague.tier === 8 && l.tier === 8) return true;
        if (Math.abs(l.tier - userLeague.tier) <= 1) return true;
        return false;
      });
  }, [state.leagueOrder, state.leagues, userLeague.id, userLeague.tier]);

  const initialClub =
    initialTargetClubId && initialTargetClubId !== userClub.id
      ? state.clubs[initialTargetClubId]
      : undefined;

  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(
    initialClub?.leagueId ?? userLeague.id,
  );
  const [selectedClubId, setSelectedClubId] = useState<string>(initialClub?.id ?? 'ALL');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayingTimeRole>('ALL');
  const [sortBy, setSortBy] = useState<RecruitSortKey>('rating_desc');
  const [visibleLimit, setVisibleLimit] = useState<number>(40);

  // Contract Offer Modal (when tier <= 6)
  const [offerTarget, setOfferTarget] = useState<{ club: Club; player: Player } | null>(null);
  const [offerWage, setOfferWage] = useState<number>(0);
  const [offerSeasons, setOfferSeasons] = useState<number>(2);
  const [talkResult, setTalkResult] = useState<RecruitTalkResult | null>(null);

  // Scout assignment form state
  const [assignPos, setAssignPos] = useState<'ALL' | Position>('ALL');
  const [assignAge, setAssignAge] = useState<ScoutAgeFocus>('any');
  const [assignScope, setAssignScope] = useState<ScoutScope>('same_league');

  const leagueClubs = useMemo(() => {
    const league = state.leagues[selectedLeagueId];
    if (!league) return [];
    return league.clubIds
      .filter((id) => id !== userClub.id)
      .map((id) => state.clubs[id])
      .filter(Boolean);
  }, [state.leagues, state.clubs, selectedLeagueId, userClub.id]);

  const effectiveClubId =
    selectedClubId === 'ALL'
      ? 'ALL'
      : leagueClubs.some((c) => c.id === selectedClubId)
        ? selectedClubId
        : 'ALL';

  const targetClub =
    effectiveClubId !== 'ALL' ? (state.clubs[effectiveClubId] ?? null) : null;

  interface EnrichedPlayerRow {
    player: Player;
    club: Club;
    estimatedRating: number;
    accuracyPercent: number;
    isScouted: boolean;
    chancePercent: number;
  }

  const filteredPlayers: EnrichedPlayerRow[] = useMemo(() => {
    const clubsToScan = targetClub ? [targetClub] : leagueClubs;
    const rows: EnrichedPlayerRow[] = [];

    for (const club of clubsToScan) {
      for (const player of club.players) {
        if (posFilter !== 'ALL' && player.position !== posFilter) continue;
        if (roleFilter !== 'ALL' && player.playingTimeRole !== roleFilter) continue;
        const perceived = getPerceivedPlayerRating(player, state);
        const evalRes = evaluateRecruitChance(state, club.id, player.id);
        rows.push({
          player,
          club,
          estimatedRating: perceived.estimatedRating,
          accuracyPercent: perceived.accuracyPercent,
          isScouted: perceived.isScouted,
          chancePercent: evalRes.chancePercent,
        });
      }
    }

    rows.sort((a, b) => {
      switch (sortBy) {
        case 'rating_asc':
          return a.estimatedRating - b.estimatedRating;
        case 'chance_desc':
          return b.chancePercent - a.chancePercent || b.estimatedRating - a.estimatedRating;
        case 'age_asc':
          return a.player.age - b.player.age || b.estimatedRating - a.estimatedRating;
        case 'rating_desc':
        default:
          return b.estimatedRating - a.estimatedRating;
      }
    });

    return rows;
  }, [targetClub, leagueClubs, posFilter, roleFilter, sortBy, state]);

  const userFacilityScore = getFacilityScore(userClub.facilities);
  const leagueAvgFacility = getLeagueAverageFacilityScore(state, userLeague.id);
  const leagueAvgMood = getLeagueAverageMood(state, userLeague.id);

  const handleRequestTalk = (club: Club, player: Player) => {
    if (contractsUnlocked) {
      const expected = getExpectedMonthlyWage(player, tier);
      setOfferTarget({ club, player });
      setOfferWage(expected);
      setOfferSeasons(2);
    } else {
      const res = onTalkToPlayer(club.id, player.id);
      setTalkResult(res);
    }
  };

  const handleConfirmContractOffer = () => {
    if (!offerTarget) return;
    const res = onTalkToPlayer(
      offerTarget.club.id,
      offerTarget.player.id,
      offerWage,
      offerSeasons,
    );
    setOfferTarget(null);
    setTalkResult(res);
  };

  const liveOfferEval = useMemo(() => {
    if (!offerTarget) return null;
    return evaluateRecruitChance(state, offerTarget.club.id, offerTarget.player.id, offerWage);
  }, [offerTarget, offerWage, state]);

  const scoutingState = state.scouting;
  const scoutReportsCount = scoutingState?.reports.length ?? 0;

  return (
    <>
      {/* Single-row Tight Header + 3 Segmented Tabs */}
      <div
        className="section-header"
        style={{
          marginBottom: 8,
          alignItems: 'center',
          gap: '6px 10px',
        }}
      >
        <h1 className="section-title" style={{ margin: 0, fontSize: 18, lineHeight: 1.15 }}>
          Scouting
        </h1>

        <div className="segmented" role="tablist" aria-label="Scouting-Bereiche">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'trialists'}
            className={`segmented__btn ${activeTab === 'trialists' ? 'is-active' : ''}`}
            style={{ padding: '5px 9px', fontSize: 12 }}
            onClick={() => setActiveTab('trialists')}
          >
            Probe ({state.trialists.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'talks'}
            className={`segmented__btn ${activeTab === 'talks' ? 'is-active' : ''}`}
            style={{ padding: '5px 9px', fontSize: 12 }}
            onClick={() => setActiveTab('talks')}
          >
            Suche{pendingTransfers.length > 0 ? ` (${pendingTransfers.length})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'scouts'}
            className={`segmented__btn ${activeTab === 'scouts' ? 'is-active' : ''}`}
            style={{ padding: '5px 9px', fontSize: 12 }}
            onClick={() => setActiveTab('scouts')}
          >
            Scouts{scoutReportsCount > 0 ? ` (${scoutReportsCount})` : ''}
          </button>
        </div>
      </div>

      {/* Single Compact Transfer Window Status Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '4px 8px',
          padding: '6px 10px',
          marginBottom: 8,
          borderRadius: 'var(--radius-sm)',
          background: transferWindow.isOpen
            ? 'var(--brand-accent-soft)'
            : 'var(--accent-gold-soft)',
          border: `1px solid ${
            transferWindow.isOpen
              ? 'var(--brand-accent-border)'
              : 'var(--accent-gold-border)'
          }`,
          fontSize: 11.5,
        }}
      >
        <span
          className={`pill ${transferWindow.isOpen ? 'pill--green' : 'pill--gold'} tnum`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 11,
            padding: '1px 7px',
          }}
        >
          {transferWindow.isOpen ? (
            <>
              <CalendarCheck size={12} />
              {transferWindow.windowName} offen · {transferWindow.weeksRemaining} Wo.
            </>
          ) : (
            <>
              <Clock size={12} />
              Fenster zu · {transferWindow.nextWindowName} in {transferWindow.weeksUntilNext} Wo.
            </>
          )}
        </span>

        <div
          className="tnum"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 11,
            color: 'var(--text-secondary)',
          }}
        >
          <span title={`Liga-Ø Stimmung: ${leagueAvgMood.toFixed(0)}`}>
            Stimm. <strong style={{ color: 'var(--text-primary)' }}>{userClub.teamMood}</strong>
          </span>
          <span>·</span>
          <span title={`Liga-Ø Anlage: ${leagueAvgFacility.toFixed(1)}`}>
            Anlage{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {userFacilityScore.toFixed(1)}
            </strong>
          </span>
          {contractsUnlocked && (
            <>
              <span>·</span>
              <span className="pill pill--gold" style={{ fontSize: 10, padding: '0px 5px' }}>
                Verträge aktiv
              </span>
            </>
          )}
        </div>
      </div>

      {/* Compact Pending Pre-Contracts (Vorverträge) */}
      {pendingTransfers.length > 0 && (
        <section className="card card--flush" style={{ marginBottom: 8 }}>
          <div
            className="card__header"
            style={{
              padding: '7px 12px',
              marginBottom: 0,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <h2 className="card__title" style={{ fontSize: 13.5 }}>
              <FileCheck2 size={14} />
              Vorverträge
            </h2>
            <span className="pill pill--green tnum" style={{ fontSize: 11, padding: '1px 7px' }}>
              {pendingTransfers.length} fix
            </span>
          </div>

          <div>
            {pendingTransfers.map((pt) => (
              <div
                key={pt.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '4px 8px',
                  padding: '6px 12px',
                  borderBottom: '1px solid var(--border-subtle)',
                  fontSize: 12.5,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className={getPositionClass(pt.position)}>{pt.position}</span>
                  <span style={{ fontWeight: 600 }}>{pt.playerName}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>
                    ({pt.age})
                  </span>
                  <span className="rating-chip">~{pt.estimatedRating ?? pt.rating}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>
                    von {pt.fromClubName}
                    {pt.offeredWage ? ` · ${formatEuro(pt.offeredWage)}/Mo` : ''}
                  </span>
                </div>
                <span className="pill pill--green tnum" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                  {formatTargetWindowBadge(pt.targetWindow)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 1: PROBETRAINING */}
      {activeTab === 'trialists' && (
        <section className="card card--flush">
          <div
            className="card__header"
            style={{
              padding: '9px 12px',
              marginBottom: 0,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <h2 className="card__title" style={{ fontSize: 14 }}>
              <UserPlus size={15} />
              Probetraining
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="pill pill--green" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                Jederzeit
              </span>
              <span className="pill pill--gold tnum" style={{ fontSize: 10.5, padding: '1px 7px' }}>
                {state.trialists.length} offen
              </span>
            </div>
          </div>

          {state.trialists.length === 0 ? (
            <div className="empty-state" style={{ padding: '18px 14px', fontSize: 12.5 }}>
              Aktuell keine Spieler im Probetraining. Halte Teamstimmung &amp; Sportplatz
              über dem Ligaschnitt und simuliere weitere Wochen, damit neue vereinslose Kicker
              vorbeischauen!
            </div>
          ) : (
            state.trialists.map((offer) => {
              const p = offer.player;
              const personalityMeta = PERSONALITY_META[p.personality];
              const perceived = getPerceivedPlayerRating(p, state);
              const expectedWage = contractsUnlocked
                ? getExpectedMonthlyWage(p, tier)
                : 0;
              return (
                <div key={offer.id} className="player-row-card">
                  <div className="player-row-card__left">
                    <span className={getPositionClass(p.position)}>{p.position}</span>
                    <div>
                      <div className="player-row-card__name">
                        {p.name}{' '}
                        <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>
                          ({p.age} J.)
                        </span>
                      </div>
                      <div className="player-row-card__meta">
                        <span
                          className="rating-chip rating-chip--mid"
                          title={`Einschätzung (±${perceived.accuracyPercent}%) – echte Stärke zeigt sich in 4 Wochen Training`}
                        >
                          ~{perceived.estimatedRating}
                        </span>
                        <span
                          className="mono"
                          title="Potenzial wird erst nach der Kennenlernphase im Verein offengelegt"
                        >
                          Pot. ?
                        </span>
                        <span
                          className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                        >
                          {personalityMeta.label}
                        </span>
                        <span>· {getLoyaltyLabel(p.loyalty)}</span>
                        {contractsUnlocked && (
                          <span className="tnum">· ca. {formatEuro(expectedWage)}/Mo</span>
                        )}
                        <span className="tnum">
                          · {formatTrialistExpiry(state.season, offer.expiresMatchday)}
                        </span>
                      </div>
                      <div className="personality-hint">
                        {personalityMeta.shortDesc}
                      </div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: 'var(--brand-accent)',
                          marginTop: 3,
                          fontWeight: 500,
                        }}
                      >
                        „{offer.reason}“
                      </div>
                    </div>
                  </div>

                  <div className="player-row-card__right">
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => onSignTrialist(offer.id, expectedWage)}
                    >
                      <Check size={15} />
                      Aufnehmen
                    </button>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => onDeclineTrialist(offer.id)}
                    >
                      <X size={15} />
                      Absagen
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: LIGASUCHE & GESPRÄCHE */}
      {activeTab === 'talks' && (
        <>
          <section
            className="card"
            style={{
              padding: '8px 10px',
              marginBottom: 8,
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
            }}
          >
            {/* Row 1: League, Club (with ALL option!), and Sort */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 6,
              }}
            >
              <select
                className="select"
                aria-label="Liga wählen"
                style={{ padding: '6px 8px', fontSize: 12.5, minWidth: 0, width: '100%' }}
                value={selectedLeagueId}
                onChange={(e) => {
                  setSelectedLeagueId(e.target.value);
                  setSelectedClubId('ALL');
                  setVisibleLimit(40);
                }}
              >
                {browsableLeagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>

              <select
                className="select"
                aria-label="Verein wählen"
                style={{ padding: '6px 8px', fontSize: 12.5, minWidth: 0, width: '100%' }}
                value={effectiveClubId}
                onChange={(e) => {
                  setSelectedClubId(e.target.value);
                  setVisibleLimit(40);
                }}
              >
                <option value="ALL">Alle Vereine der Liga ({leagueClubs.length})</option>
                {leagueClubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.town})
                  </option>
                ))}
              </select>

              <select
                className="select"
                aria-label="Sortierung wählen"
                style={{ padding: '6px 8px', fontSize: 12.5, minWidth: 0, width: '100%' }}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as RecruitSortKey)}
              >
                <option value="rating_desc">Stärke: hoch → niedrig</option>
                <option value="rating_asc">Stärke: niedrig → hoch</option>
                <option value="chance_desc">Wechselchance: hoch → niedrig</option>
                <option value="age_asc">Alter: jung → alt</option>
              </select>
            </div>

            {/* Row 2: Compact Scrollable Pos & Role Pill Filters */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                overflowX: 'auto',
                WebkitOverflowScrolling: 'touch',
                paddingBottom: 1,
              }}
              role="group"
              aria-label="Position und Rolle filtern"
            >
              {(['ALL', 'TW', 'ABW', 'MIT', 'STU'] as const).map((pos) => {
                const isActive = posFilter === pos;
                return (
                  <button
                    key={pos}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setPosFilter(pos)}
                    style={{
                      flexShrink: 0,
                      border: `1px solid ${isActive ? 'var(--brand-primary)' : 'var(--border-subtle)'}`,
                      background: isActive ? 'var(--brand-primary)' : 'var(--bg-canvas)',
                      color: isActive ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '3px 8px',
                      borderRadius: 'var(--radius-pill)',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                    }}
                  >
                    {pos === 'ALL' ? 'Alle' : pos}
                  </button>
                );
              })}

              <span
                aria-hidden="true"
                style={{
                  width: 1,
                  height: 14,
                  background: 'var(--border-subtle)',
                  flexShrink: 0,
                  margin: '0 2px',
                }}
              />

              {(
                [
                  { value: 'ALL', label: 'Alle Rollen' },
                  { value: 'Bankdrücker', label: 'Bank' },
                  { value: 'Rotation', label: 'Rotation' },
                  { value: 'Stammspieler', label: 'Stamm' },
                ] as const
              ).map((role) => {
                const isActive = roleFilter === role.value;
                return (
                  <button
                    key={role.value}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setRoleFilter(role.value)}
                    style={{
                      flexShrink: 0,
                      border: `1px solid ${isActive ? 'var(--brand-accent)' : 'var(--border-subtle)'}`,
                      background: isActive ? 'var(--brand-accent)' : 'var(--bg-canvas)',
                      color: isActive ? '#ffffff' : 'var(--text-secondary)',
                      fontSize: 11,
                      fontWeight: 600,
                      padding: '3px 8px',
                      borderRadius: 'var(--radius-pill)',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                    }}
                  >
                    {role.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Player List (Single Club OR All Clubs of League) */}
          <section className="card card--flush">
            <div
              className="card__header"
              style={{
                padding: '8px 12px',
                marginBottom: 0,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              {targetClub ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <ClubCrestFromClub club={targetClub} size="xs" />
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 13.5,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {targetClub.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      Stimmung {targetClub.teamMood} · Anlage{' '}
                      {getFacilityScore(targetClub.facilities).toFixed(1)}/10
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Search size={15} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                      Alle Spieler · {state.leagues[selectedLeagueId]?.name}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      Werte mit ~ sind Einschätzungen (±25%, genauer mit Scouts)
                    </div>
                  </div>
                </div>
              )}
              <span className="pill pill--neutral tnum" style={{ fontSize: 11, flexShrink: 0 }}>
                {filteredPlayers.length} Sp.
              </span>
            </div>

            {filteredPlayers.length === 0 ? (
              <div className="empty-state">
                Keine Spieler entsprechen den gewählten Filtern.
              </div>
            ) : (
              <>
                {filteredPlayers.slice(0, visibleLimit).map((row) => {
                  const { player, club, estimatedRating, accuracyPercent, isScouted, chancePercent } =
                    row;
                  const pendingTransfer = pendingByPlayerId.get(player.id);
                  const cooldownRemaining = getTalkCooldownRemaining(state, player.id);
                  const alreadyTalkedRecently = cooldownRemaining > 0;

                  const chanceClass =
                    chancePercent >= 55
                      ? 'chance-high'
                      : chancePercent >= 30
                        ? 'chance-mid'
                        : 'chance-low';

                  const personalityMeta = PERSONALITY_META[player.personality];
                  return (
                    <div key={player.id} className="player-row-card">
                      <div className="player-row-card__left">
                        <span className={getPositionClass(player.position)}>
                          {player.position}
                        </span>
                        <div>
                          <div
                            className="player-row-card__name"
                            style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
                          >
                            <span>
                              {player.name}{' '}
                              <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>
                                ({player.age} J.)
                              </span>
                            </span>
                            {!targetClub && (
                              <span className="pill pill--neutral" style={{ fontSize: 10.5, padding: '0px 6px' }}>
                                {club.shortName} · {club.name}
                              </span>
                            )}
                            {isScouted && (
                              <span className="pill pill--green" style={{ fontSize: 10, padding: '0px 5px' }}>
                                Gescoutet (±{accuracyPercent}%)
                              </span>
                            )}
                            {pendingTransfer && (
                              <span className="pill pill--green" style={{ fontSize: 11 }}>
                                Vorvertrag fix
                              </span>
                            )}
                          </div>
                          <div className="player-row-card__meta">
                            <span
                              className="rating-chip"
                              title={`Einschätzung (±${accuracyPercent}%) – endgültige Stärke zeigt sich nach 4 Wochen Training`}
                            >
                              ~{estimatedRating}
                            </span>
                            <span
                              className="mono"
                              title="Potenzial wird erst nach der Kennenlernphase im Verein offengelegt"
                            >
                              Pot. ?
                            </span>
                            <span className={getRoleClass(player.playingTimeRole)}>
                              {player.playingTimeRole}
                            </span>
                            <span
                              className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                            >
                              {personalityMeta.label}
                            </span>
                            <span>
                              Treue: {getLoyaltyLabel(player.loyalty)} ({player.loyalty})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="player-row-card__right">
                        <div className="chance-pill">
                          <span className={`chance-pill__num ${chanceClass}`}>
                            {chancePercent}%
                          </span>
                          <span className="chance-pill__label">Wechselchance</span>
                        </div>

                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={Boolean(pendingTransfer) || alreadyTalkedRecently}
                          onClick={() => handleRequestTalk(club, player)}
                        >
                          {pendingTransfer ? (
                            <>
                              <CalendarCheck size={14} />
                              Vorvertrag fix
                            </>
                          ) : alreadyTalkedRecently ? (
                            <>
                              <Clock size={14} />
                              Noch {cooldownRemaining} Wo.
                            </>
                          ) : contractsUnlocked ? (
                            <>
                              <FileSignature size={14} />
                              {transferWindow.isOpen ? 'Vertrag anbieten' : 'Vorvertrag'}
                            </>
                          ) : (
                            <>
                              <MessageSquare size={14} />
                              {transferWindow.isOpen ? 'Gespräch führen' : 'Vorvertrag'}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}

                {filteredPlayers.length > visibleLimit && (
                  <div style={{ padding: '10px', textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      onClick={() => setVisibleLimit((v) => v + 50)}
                    >
                      Mehr Spieler anzeigen ({filteredPlayers.length - visibleLimit} weitere)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {/* TAB 3: SCOUTS (ab Landesliga / Tier <= 6) */}
      {activeTab === 'scouts' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!scoutsUnlocked ? (
            <section className="card" style={{ padding: '18px 14px', textAlign: 'center' }}>
              <Lock size={28} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
              <h2 style={{ fontSize: 16, margin: '0 0 6px' }}>
                Scouting-Abteilung ab der Landesliga
              </h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0, maxWidth: 420, marginInline: 'auto' }}>
                Aktuell spielst du in der <strong>{userLeague.name}</strong> (Tier {tier}).
                Sobald du in die <strong>Landesliga (Tier 6)</strong> aufsteigst, kannst du eigene
                Scouts einstellen, um gezielt nach Verstärkungen zu suchen und Spielerstärken
                präziser einzuschätzen!
              </p>
            </section>
          ) : (
            <>
              {/* Hired Scouts & Assignment Controls */}
              <section className="card" style={{ padding: '12px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 10,
                  }}
                >
                  <h2 className="card__title" style={{ fontSize: 15, margin: 0 }}>
                    <Binoculars size={15} />
                    Deine Scouts ({scoutingState?.hiredScouts.length ?? 0}/{maxScouts})
                  </h2>
                  <span className="pill pill--neutral" style={{ fontSize: 11 }}>
                    Bessere Scouts = geringere Unsicherheit
                  </span>
                </div>

                {/* Assignment criteria selector */}
                {(scoutingState?.hiredScouts.some((s) => !s.activeAssignment) ?? false) && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: 6,
                      padding: '8px 10px',
                      marginBottom: 10,
                      borderRadius: 8,
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <select
                      className="select"
                      aria-label="Scout-Position"
                      value={assignPos}
                      onChange={(e) => setAssignPos(e.target.value as 'ALL' | Position)}
                      style={{ fontSize: 12, padding: '5px 8px' }}
                    >
                      <option value="ALL">Alle Positionen</option>
                      <option value="TW">Torwart (TW)</option>
                      <option value="ABW">Abwehr (ABW)</option>
                      <option value="MIT">Mittelfeld (MIT)</option>
                      <option value="STU">Sturm (STU)</option>
                    </select>
                    <select
                      className="select"
                      aria-label="Scout-Alter"
                      value={assignAge}
                      onChange={(e) => setAssignAge(e.target.value as ScoutAgeFocus)}
                      style={{ fontSize: 12, padding: '5px 8px' }}
                    >
                      <option value="any">Alle Altersklassen</option>
                      <option value="young">Talente (≤ 22 J.)</option>
                      <option value="prime">Bestes Alter (23–28 J.)</option>
                      <option value="experienced">Erfahren (29+ J.)</option>
                    </select>
                    <select
                      className="select"
                      aria-label="Scout-Gebiet"
                      value={assignScope}
                      onChange={(e) => setAssignScope(e.target.value as ScoutScope)}
                      style={{ fontSize: 12, padding: '5px 8px' }}
                    >
                      <option value="same_league">Eigene Liga</option>
                      <option value="neighboring">Nachbarligen (±1 Tier)</option>
                      <option value="higher_league">Höhere Liga</option>
                    </select>
                  </div>
                )}

                {(scoutingState?.hiredScouts.length ?? 0) === 0 ? (
                  <div className="empty-state" style={{ padding: '12px', fontSize: 12.5 }}>
                    Noch kein Scout angestellt. Wähle unten einen Kandidaten aus, um passende
                    Spieler für deinen Kader zu finden.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {scoutingState?.hiredScouts.map((scout) => {
                      const weeksLeft = scout.activeAssignment
                        ? Math.max(1, scout.activeAssignment.completesAtWeek - currentWeek)
                        : 0;
                      return (
                        <div
                          key={scout.id}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 8,
                            border: '1px solid var(--border-subtle)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 13.5 }}>{scout.name}</strong>
                              <span className="pill pill--gold" style={{ fontSize: 10.5 }}>
                                {scout.title}
                              </span>
                              <span className="pill pill--green tnum" style={{ fontSize: 10.5 }}>
                                Genauigkeit ±{scout.accuracyPercent}%
                              </span>
                            </div>
                            <div className="tnum" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                              Gehalt: {formatEuro(scout.monthlyCost)} / Monat
                              {scout.activeAssignment && (
                                <>
                                  {' · '}
                                  <strong style={{ color: 'var(--brand-accent)' }}>
                                    Unterwegs ({scout.activeAssignment.position}) – Bericht in {weeksLeft} Wo.
                                  </strong>
                                </>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              disabled={Boolean(scout.activeAssignment)}
                              onClick={() =>
                                onStartScoutAssignment(
                                  scout.id,
                                  assignPos,
                                  assignAge,
                                  assignScope,
                                )
                              }
                            >
                              <Compass size={14} />
                              <span>{scout.activeAssignment ? 'Sucht...' : 'Beauftragen'}</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn--danger-soft btn--sm"
                              title="Scout entlassen"
                              onClick={() => onFireScout(scout.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Available Scout Candidates */}
              {(scoutingState?.hiredScouts.length ?? 0) < maxScouts && (
                <section className="card" style={{ padding: '12px' }}>
                  <h2 className="card__title" style={{ fontSize: 14.5, margin: '0 0 8px' }}>
                    Verfügbare Scout-Kandidaten
                  </h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {(scoutingState?.availableCandidates ?? []).map((cand) => (
                      <div
                        key={cand.id}
                        style={{
                          padding: '9px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <strong style={{ fontSize: 13 }}>{cand.name}</strong>
                            <span className="pill pill--neutral" style={{ fontSize: 10.5 }}>
                              {cand.title}
                            </span>
                            <span className="pill pill--green tnum" style={{ fontSize: 10.5 }}>
                              ±{cand.accuracyPercent}%
                            </span>
                          </div>
                          <div className="tnum" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                            Kosten: {formatEuro(cand.monthlyCost)} / Monat
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn--secondary btn--sm"
                          disabled={userClub.cash < 0}
                          onClick={() => onHireScout(cand.id)}
                        >
                          Einstellen
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Scout Reports */}
              <section className="card card--flush">
                <div
                  className="card__header"
                  style={{
                    padding: '9px 12px',
                    marginBottom: 0,
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <h2 className="card__title" style={{ fontSize: 14.5, margin: 0 }}>
                    Scout-Berichte
                  </h2>
                  <span className="pill pill--neutral tnum" style={{ fontSize: 11 }}>
                    {scoutReportsCount} Berichte
                  </span>
                </div>

                {scoutReportsCount === 0 ? (
                  <div className="empty-state" style={{ padding: '14px', fontSize: 12.5 }}>
                    Noch keine Scout-Berichte vorhanden. Beauftrage einen Scout, um passende
                    Spieler mit präziserer Stärkeeinschätzung zu finden!
                  </div>
                ) : (
                  (scoutingState?.reports ?? []).map((rep) => (
                    <div
                      key={rep.id}
                      style={{
                        borderBottom: '1px solid var(--border-subtle)',
                        padding: '10px 12px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          marginBottom: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 13 }}>{rep.scoutName}</strong>{' '}
                          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            · {rep.focusLabel}
                          </span>
                        </div>
                        <span className="pill pill--neutral tnum" style={{ fontSize: 10.5 }}>
                          S{rep.season} · Wo. {rep.completedWeek}
                        </span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {rep.entries.map((entry) => {
                          const targetC = state.clubs[entry.clubId];
                          const livePlayer = targetC?.players.find(
                            (p) => p.id === entry.playerId,
                          );
                          const alreadyPending = pendingByPlayerId.has(entry.playerId);
                          const cooldown = getTalkCooldownRemaining(state, entry.playerId);
                          return (
                            <div
                              key={entry.playerId}
                              style={{
                                padding: '7px 9px',
                                borderRadius: 8,
                                background: 'var(--bg-canvas)',
                                border: '1px solid var(--border-subtle)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span className={getPositionClass(entry.position)}>
                                    {entry.position}
                                  </span>
                                  <strong style={{ fontSize: 13 }}>{entry.playerName}</strong>
                                  <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                    ({entry.age} J.) · {entry.clubName} ({entry.leagueName})
                                  </span>
                                  <span
                                    className="rating-chip rating-chip--mid"
                                    title={`Scout-Einschätzung (±${entry.accuracyPercent}%)`}
                                  >
                                    ~{entry.estimatedRating}
                                  </span>
                                </div>
                                <div style={{ fontSize: 11.5, color: 'var(--brand-accent)', marginTop: 2 }}>
                                  {entry.recommendation} · ca. {formatEuro(entry.expectedWage)}/Mo
                                </div>
                              </div>

                              {livePlayer && targetC ? (
                                <button
                                  type="button"
                                  className="btn btn--primary btn--sm"
                                  disabled={alreadyPending || cooldown > 0}
                                  onClick={() => handleRequestTalk(targetC, livePlayer)}
                                >
                                  <FileSignature size={13} />
                                  <span>
                                    {alreadyPending
                                      ? 'Vorvertrag fix'
                                      : cooldown > 0
                                        ? `Noch ${cooldown} Wo.`
                                        : 'Verhandeln'}
                                  </span>
                                </button>
                              ) : (
                                <span className="pill pill--neutral" style={{ fontSize: 10.5 }}>
                                  Bereits gewechselt
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* Contract Offer Modal before Talk (ab Landesliga / Tier <= 6) */}
      {offerTarget && contractsUnlocked && liveOfferEval && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setOfferTarget(null)}
        >
          <div className="modal-panel" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-panel__header">
              <div>
                <span className="pill pill--gold" style={{ marginBottom: 4 }}>
                  <FileSignature size={12} />
                  <span>{tier >= 5 ? 'Aufwandsentschädigung anbieten' : 'Vertragsangebot'}</span>
                </span>
                <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>
                  {offerTarget.player.name} ({offerTarget.player.position}, {offerTarget.player.age} J.)
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Von {offerTarget.club.name} · Erwartet ca.{' '}
                  <strong className="tnum">
                    {formatEuro(getExpectedMonthlyWage(offerTarget.player, tier))}/Mo
                  </strong>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setOfferTarget(null)}
                aria-label="Schließen"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>Berechnete Wechselchance</span>
                <strong
                  className="tnum"
                  style={{
                    fontSize: 18,
                    color:
                      liveOfferEval.chancePercent >= 55
                        ? 'var(--brand-accent)'
                        : liveOfferEval.chancePercent >= 30
                          ? 'var(--accent-gold)'
                          : 'var(--accent-crimson)',
                  }}
                >
                  {liveOfferEval.chancePercent}%
                </strong>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                  Monatliches Gehalt / Aufwandsentschädigung
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => setOfferWage((w) => Math.max(0, w - wageStep))}
                  >
                    −{wageStep} €
                  </button>
                  <div
                    className="tnum"
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      fontWeight: 700,
                      fontSize: 16,
                      padding: '6px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {formatEuro(offerWage)} / Monat
                  </div>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    onClick={() => setOfferWage((w) => w + wageStep)}
                  >
                    +{wageStep} €
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  {[
                    { label: 'Sparsam (85%)', mult: 0.85 },
                    { label: 'Fair (100%)', mult: 1.0 },
                    { label: 'Top (+30%)', mult: 1.3 },
                  ].map((preset) => {
                    const exp = getExpectedMonthlyWage(offerTarget.player, tier);
                    const val = Math.max(
                      wageStep,
                      Math.round((exp * preset.mult) / Math.max(1, wageStep)) * Math.max(1, wageStep),
                    );
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className="btn btn--ghost btn--sm"
                        style={{ flex: 1, fontSize: 11 }}
                        onClick={() => setOfferWage(val)}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5 }}>
                  Vertragslaufzeit
                </label>
                <div className="segmented" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
                  {[1, 2, 3].map((yrs) => (
                    <button
                      key={yrs}
                      type="button"
                      className={`segmented__btn ${offerSeasons === yrs ? 'is-active' : ''}`}
                      onClick={() => setOfferSeasons(yrs)}
                    >
                      {yrs} {yrs === 1 ? 'Saison' : 'Saisons'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="modal-panel__footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setOfferTarget(null)}
              >
                Abbrechen
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={handleConfirmContractOffer}
              >
                <MessageSquare size={14} />
                <span>Angebot abgeben</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialogue Result Modal */}
      {talkResult && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setTalkResult(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-panel__header">
              <div>
                <span
                  className={`pill ${talkResult.accepted ? 'pill--green' : 'pill--crimson'}`}
                  style={{ marginBottom: 6 }}
                >
                  {talkResult.accepted
                    ? transferWindow.isOpen
                      ? 'Wechsel zugesagt!'
                      : 'Vorvertrag vereinbart!'
                    : 'Absage erhalten'}
                </span>
                <h3 style={{ fontSize: 18, fontWeight: 700 }}>
                  Gespräch mit {talkResult.playerName}
                </h3>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Bisheriger Verein: {talkResult.fromClubName} · Berechnete Chance:{' '}
                  <strong className="tnum">{talkResult.chancePercent}%</strong>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setTalkResult(null)}
                aria-label="Schließen"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-panel__body">
              <div className="dialogue-box">„{talkResult.dialogue}“</div>

              <div>
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: 'var(--text-secondary)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}
                >
                  Entscheidungsfaktoren
                </div>
                <div className="factor-list">
                  {talkResult.factors.map((f, idx) => (
                    <div
                      key={`${f.label}-${idx}`}
                      className={`factor-item factor-item--${f.impact}`}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{f.label}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {f.detail}
                        </div>
                      </div>
                      <span
                        className={`pill ${
                          f.impact === 'positive'
                            ? 'pill--green'
                            : f.impact === 'negative'
                              ? 'pill--crimson'
                              : 'pill--neutral'
                        }`}
                      >
                        {f.impact === 'positive'
                          ? 'Pro'
                          : f.impact === 'negative'
                            ? 'Kontra'
                            : 'Neutral'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="modal-panel__footer">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setTalkResult(null)}
              >
                Verstanden
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
