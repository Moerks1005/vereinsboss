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
      <div className="section-header" style={{ marginBottom: 12 }}>
        <div>
          <h1 className="section-title">Scouting &amp; Spielergespräche</h1>
          <p className="section-lead" style={{ fontSize: 13 }}>
            Probetrainings (vereinslos, jederzeit) &amp; Vereinswechsel nach BFV/DFB-Wechselperioden.
          </p>
        </div>

        <div className="segmented">
          <button
            type="button"
            className={`segmented__btn ${activeTab === 'trialists' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('trialists')}
          >
            Probetraining ({state.trialists.length})
          </button>
          <button
            type="button"
            className={`segmented__btn ${activeTab === 'talks' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('talks')}
          >
            Spielergespräche
            {pendingTransfers.length > 0 ? ` · ${pendingTransfers.length} fix` : ''}
          </button>
        </div>
      </div>

      {/* Compact Transfer Window Status Strip */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px 14px',
          padding: '9px 14px',
          marginBottom: 12,
          borderRadius: 'var(--radius-md)',
          background: transferWindow.isOpen
            ? 'var(--brand-accent-soft)'
            : 'var(--accent-gold-soft)',
          border: `1px solid ${
            transferWindow.isOpen
              ? 'var(--brand-accent-border)'
              : 'var(--accent-gold-border)'
          }`,
          fontSize: 12.5,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span
            className={`pill ${transferWindow.isOpen ? 'pill--green' : 'pill--gold'} tnum`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            {transferWindow.isOpen ? (
              <>
                <CalendarCheck size={13} />
                {transferWindow.windowName} offen · noch {transferWindow.weeksRemaining} Wo.
              </>
            ) : (
              <>
                <Clock size={13} />
                Wechselfenster zu · {transferWindow.nextWindowName} in{' '}
                {transferWindow.weeksUntilNext} Wo.
              </>
            )}
          </span>
          <span style={{ color: 'var(--text-secondary)' }}>
            {transferWindow.isOpen
              ? 'Vereinswechsel sofort möglich · Probetraining jederzeit offen'
              : 'Probetraining jederzeit offen · Spielergespräche sichern Vorverträge'}
          </span>
        </div>

        <div
          className="tnum"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}
        >
          <span>
            Stimmung <strong style={{ color: 'var(--text-primary)' }}>{userClub.teamMood}</strong>{' '}
            (Ø {leagueAvgMood.toFixed(0)})
          </span>
          <span>·</span>
          <span>
            Anlage{' '}
            <strong style={{ color: 'var(--text-primary)' }}>
              {userFacilityScore.toFixed(1)}
            </strong>{' '}
            (Ø {leagueAvgFacility.toFixed(1)})
          </span>
        </div>
      </div>

      {/* Compact Pending Pre-Contracts (Vorverträge) */}
      {pendingTransfers.length > 0 && (
        <section className="card card--flush" style={{ marginBottom: 12 }}>
          <div
            className="card__header"
            style={{
              padding: '10px 14px',
              marginBottom: 0,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <h2 className="card__title" style={{ fontSize: 14.5 }}>
              <FileCheck2 size={16} />
              Vereinbarte Vorverträge
            </h2>
            <span className="pill pill--green tnum">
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
                  gap: '6px 12px',
                  padding: '8px 14px',
                  borderBottom: '1px solid var(--border-subtle)',
                  fontSize: 13,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className={getPositionClass(pt.position)}>{pt.position}</span>
                  <span style={{ fontWeight: 600 }}>{pt.playerName}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    ({pt.age} J.)
                  </span>
                  <span className="rating-chip">{pt.rating}</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    von {pt.fromClubName}
                  </span>
                </div>
                <span className="pill pill--green tnum" style={{ fontSize: 11.5 }}>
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
              padding: '12px 14px',
              marginBottom: 0,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <h2 className="card__title">
              <UserPlus size={18} />
              Gäste im Probetraining
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="pill pill--green" style={{ fontSize: 11.5 }}>
                Jederzeit verpflichtbar
              </span>
              <span className="pill pill--gold tnum">
                {state.trialists.length} offen
              </span>
            </div>
          </div>

          {state.trialists.length === 0 ? (
            <div className="empty-state">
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
          {/* Compact Filter Bar */}
          <section className="card card--compact" style={{ marginBottom: 12 }}>
            <div className="filter-bar">
              <label className="field">
                <span className="field__label">Liga wählen</span>
                <select
                  className="select"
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
              </label>

              <label className="field">
                <span className="field__label">Verein wählen</span>
                <select
                  className="select"
                  value={effectiveClubId}
                  onChange={(e) => setSelectedClubId(e.target.value)}
                >
                  {leagueClubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.town})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field__label">Position</span>
                <select
                  className="select"
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value as 'ALL' | Position)}
                >
                  <option value="ALL">Alle Positionen</option>
                  <option value="TW">Torwart (TW)</option>
                  <option value="ABW">Abwehr (ABW)</option>
                  <option value="MIT">Mittelfeld (MIT)</option>
                  <option value="STU">Sturm (STU)</option>
                </select>
              </label>

              <label className="field">
                <span className="field__label">Spielzeit-Rolle</span>
                <select
                  className="select"
                  value={roleFilter}
                  onChange={(e) =>
                    setRoleFilter(e.target.value as 'ALL' | PlayingTimeRole)
                  }
                >
                  <option value="ALL">Alle Rollen</option>
                  <option value="Bankdrücker">Bankdrücker</option>
                  <option value="Rotation">Rotation</option>
                  <option value="Stammspieler">Stammspieler</option>
                </select>
              </label>
            </div>
          </section>

          {/* Target Club Player List */}
          {targetClub && (
            <section className="card card--flush">
              <div
                className="card__header"
                style={{
                  padding: '12px 14px',
                  marginBottom: 0,
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <ClubCrestFromClub club={targetClub} size="sm" />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{targetClub.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      Stimmung {targetClub.teamMood}/100 · Sportplatz{' '}
                      {getFacilityScore(targetClub.facilities).toFixed(1)}/10
                    </div>
                  </div>
                </div>
                <span className="pill pill--neutral tnum">
                  {filteredPlayers.length} Spieler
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
