import { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  Clock,
  FileCheck2,
  MessageSquare,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  GameState,
  PendingTransfer,
  PlayingTimeRole,
  Position,
  RecruitTalkResult,
} from '../engine/types';
import { getFacilityScore } from '../engine/generator';
import {
  PERSONALITY_META,
  evaluateRecruitChance,
  getLeagueAverageFacilityScore,
  getLeagueAverageMood,
  getTalkCooldownRemaining,
} from '../engine/amateurSystem';
import { getTransferWindowStatus, getWeekInfo } from '../engine/calendar';
import { ClubCrestFromClub } from './ClubCrest';
import { getLoyaltyLabel, getPositionClass, getRoleClass } from './formatters';

interface RecruitingViewProps {
  state: GameState;
  initialTargetClubId: string | null;
  onSignTrialist: (trialistId: string) => void;
  onDeclineTrialist: (trialistId: string) => void;
  onTalkToPlayer: (targetClubId: string, playerId: string) => RecruitTalkResult;
}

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
}: RecruitingViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const currentWeek = state.currentWeek ?? 1;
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

  const [activeTab, setActiveTab] = useState<'trialists' | 'talks'>(
    initialTargetClubId ? 'talks' : 'trialists',
  );

  // Neighboring / browsable leagues: user's league + all local cluster leagues + adjacent tiers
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
  const [selectedClubId, setSelectedClubId] = useState<string>(initialClub?.id ?? '');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayingTimeRole>('ALL');
  const [talkResult, setTalkResult] = useState<RecruitTalkResult | null>(null);

  const leagueClubs = useMemo(() => {
    const league = state.leagues[selectedLeagueId];
    if (!league) return [];
    return league.clubIds
      .filter((id) => id !== userClub.id)
      .map((id) => state.clubs[id])
      .filter(Boolean);
  }, [state.leagues, state.clubs, selectedLeagueId, userClub.id]);

  const effectiveClubId = leagueClubs.some((c) => c.id === selectedClubId)
    ? selectedClubId
    : (leagueClubs[0]?.id ?? '');
  const targetClub = effectiveClubId ? state.clubs[effectiveClubId] : null;

  const filteredPlayers = useMemo(() => {
    if (!targetClub) return [];
    return targetClub.players
      .filter((p) => posFilter === 'ALL' || p.position === posFilter)
      .filter((p) => roleFilter === 'ALL' || p.playingTimeRole === roleFilter)
      .slice()
      .sort((a, b) => b.rating - a.rating);
  }, [targetClub, posFilter, roleFilter]);

  const userFacilityScore = getFacilityScore(userClub.facilities);
  const leagueAvgFacility = getLeagueAverageFacilityScore(state, userLeague.id);
  const leagueAvgMood = getLeagueAverageMood(state, userLeague.id);

  const handleStartTalk = (clubId: string, playerId: string) => {
    const res = onTalkToPlayer(clubId, playerId);
    setTalkResult(res);
  };

  return (
    <>
      {/* Single-row Tight Header + Segmented Tabs */}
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
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={() => setActiveTab('trialists')}
          >
            Probetraining ({state.trialists.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'talks'}
            className={`segmented__btn ${activeTab === 'talks' ? 'is-active' : ''}`}
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={() => setActiveTab('talks')}
          >
            Gespräche{pendingTransfers.length > 0 ? ` (${pendingTransfers.length})` : ''}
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
          title={
            transferWindow.isOpen
              ? 'Vereinswechsel sofort möglich · Probetraining jederzeit offen'
              : 'Probetraining jederzeit offen · Spielergespräche sichern Vorverträge'
          }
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
                  <span className="rating-chip">{pt.rating}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>
                    von {pt.fromClubName}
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

      {activeTab === 'trialists' ? (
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
                        <span className="rating-chip rating-chip--mid">{p.rating}</span>
                        <span className="mono">
                          Pot. {p.potentialMin}–{p.potentialMax}
                        </span>
                        <span
                          className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                        >
                          {personalityMeta.label}
                        </span>
                        <span>· {getLoyaltyLabel(p.loyalty)}</span>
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
                      onClick={() => onSignTrialist(offer.id)}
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
      ) : (
        <>
          {/* Compact 2-Row Selector & Pill Filter Bar */}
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
            {/* Row 1: League & Club Side-by-Side */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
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
                  setSelectedClubId('');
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
                onChange={(e) => setSelectedClubId(e.target.value)}
              >
                {leagueClubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.town})
                  </option>
                ))}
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

          {/* Target Club Player List */}
          {targetClub && (
            <section className="card card--flush">
              <div
                className="card__header"
                style={{
                  padding: '8px 12px',
                  marginBottom: 0,
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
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
                <span className="pill pill--neutral tnum" style={{ fontSize: 11, flexShrink: 0 }}>
                  {filteredPlayers.length} Sp.
                </span>
              </div>

              {filteredPlayers.length === 0 ? (
                <div className="empty-state">
                  Keine Spieler entsprechen den gewählten Filtern.
                </div>
              ) : (
                filteredPlayers.map((player) => {
                  const evalRes = evaluateRecruitChance(state, targetClub.id, player.id);
                  const pendingTransfer = pendingByPlayerId.get(player.id);
                  const cooldownRemaining = getTalkCooldownRemaining(state, player.id);
                  const alreadyTalkedRecently = cooldownRemaining > 0;

                  const chanceClass =
                    evalRes.chancePercent >= 55
                      ? 'chance-high'
                      : evalRes.chancePercent >= 30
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
                            {pendingTransfer && (
                              <span className="pill pill--green" style={{ fontSize: 11 }}>
                                Vorvertrag fix
                              </span>
                            )}
                          </div>
                          <div className="player-row-card__meta">
                            <span className="rating-chip">{player.rating}</span>
                            <span className="mono">
                              Pot. {player.potentialMin}–{player.potentialMax}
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
                          <div className="personality-hint">
                            {personalityMeta.shortDesc}
                          </div>
                        </div>
                      </div>

                      <div className="player-row-card__right">
                        <div className="chance-pill">
                          <span className={`chance-pill__num ${chanceClass}`}>
                            {evalRes.chancePercent}%
                          </span>
                          <span className="chance-pill__label">Wechselchance</span>
                        </div>

                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={Boolean(pendingTransfer) || alreadyTalkedRecently}
                          onClick={() => handleStartTalk(targetClub.id, player.id)}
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
                          ) : (
                            <>
                              <MessageSquare size={14} />
                              {transferWindow.isOpen ? 'Gespräch führen' : 'Vorvertrag anfragen'}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          )}
        </>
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
