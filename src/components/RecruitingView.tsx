import { useMemo, useState } from 'react';
import {
  Check,
  Info,
  MessageSquare,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  GameState,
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
} from '../engine/amateurSystem';
import { ClubCrestFromClub } from './ClubCrest';
import { getLoyaltyLabel, getPositionClass, getRoleClass } from './formatters';

interface RecruitingViewProps {
  state: GameState;
  initialTargetClubId: string | null;
  onSignTrialist: (trialistId: string) => void;
  onDeclineTrialist: (trialistId: string) => void;
  onTalkToPlayer: (targetClubId: string, playerId: string) => RecruitTalkResult;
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
      <div className="section-header">
        <div>
          <h1 className="section-title">Scouting &amp; Spielergespräche</h1>
          <p className="section-lead">
            Gewinne neue Kicker über Probetrainings und persönliche Gespräche in der Region.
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
          </button>
        </div>
      </div>

      {activeTab === 'trialists' ? (
        <>
          <div className="info-banner">
            <Sparkles size={19} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>So ziehst du Probetraining-Spieler an:</strong> Liegen deine{' '}
              <strong>Teamstimmung ({userClub.teamMood} vs. Liga-Ø {leagueAvgMood.toFixed(0)})</strong>{' '}
              und deine{' '}
              <strong>
                Sportplatz-Ausstattung ({userFacilityScore.toFixed(1)} vs. Liga-Ø{' '}
                {leagueAvgFacility.toFixed(1)})
              </strong>{' '}
              über dem Ligaschnitt, melden sich regelmäßig interessierte Kicker aus dem Umfeld
              zum Probetraining.
            </div>
          </div>

          <section className="card card--flush">
            <div
              className="card__header"
              style={{
                padding: '15px 16px',
                marginBottom: 0,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <h2 className="card__title">
                <UserPlus size={18} />
                Aktuelle Gäste im Probetraining
              </h2>
              <span className="pill pill--gold tnum">
                {state.trialists.length} offen
              </span>
            </div>

            {state.trialists.length === 0 ? (
              <div className="empty-state">
                Aktuell keine Spieler im Probetraining. Pflege Teamstimmung &amp; Sportplatz
                und spiele weitere Spieltage, damit neue Kicker vorbeischauen!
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
                          <span>· Bis SpT {offer.expiresMatchday}</span>
                        </div>
                        <div className="personality-hint">
                          {personalityMeta.shortDesc}
                        </div>
                        <div
                          style={{
                            fontSize: 12.5,
                            color: 'var(--brand-accent)',
                            marginTop: 4,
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
        </>
      ) : (
        <>
          <div className="info-banner info-banner--gold">
            <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Amateur-Recruiting ohne Ablöse:</strong> Sprich gezielt unzufriedene{' '}
              <strong>Bankdrücker</strong> oder Rotationsspieler bei Nachbarvereinen im Raum
              Würzburg an. Vereinstreue Urgesteine lassen sich nur mit Top-Stimmung und
              starkem Sportplatz überzeugen.
            </div>
          </div>

          {/* Filter Bar */}
          <section className="card card--compact">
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
                  padding: '14px 16px',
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
                  const lastTalk = state.talkedPlayerIds[player.id];
                  const alreadyTalkedRecently =
                    typeof lastTalk === 'number' && state.matchday - lastTalk < 4;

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
                          <div className="player-row-card__name">
                            {player.name}{' '}
                            <span style={{ fontWeight: 400, color: 'var(--text-secondary)' }}>
                              ({player.age} J.)
                            </span>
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
                          disabled={alreadyTalkedRecently}
                          onClick={() => handleStartTalk(targetClub.id, player.id)}
                        >
                          <MessageSquare size={14} />
                          {alreadyTalkedRecently ? 'Kürzlich gesprochen' : 'Gespräch führen'}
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
                  {talkResult.accepted ? 'Wechsel zugesagt!' : 'Absage erhalten'}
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
