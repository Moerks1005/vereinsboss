import { useMemo, useState } from 'react';
import { AlertTriangle, HeartPulse, UserMinus } from 'lucide-react';
import type { GameState, Player, Position } from '../engine/types';
import { getClubAverageRating } from '../engine/generator';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { getPlayerMorale, getPlayerStamina } from '../engine/simulation';
import { getPositionClass, getRoleClass } from './formatters';
import '../styles/squad-modal.css';

interface SquadViewProps {
  state: GameState;
  onReleasePlayer: (playerId: string) => void;
}

const POS_ORDER: Record<Position, number> = {
  TW: 0,
  ABW: 1,
  MIT: 2,
  STU: 3,
};

function getRatingChipClass(rating: number, avgRating: number): string {
  if (rating >= avgRating + 3) return 'rating-chip rating-chip--high';
  if (rating >= avgRating - 2) return 'rating-chip rating-chip--mid';
  return 'rating-chip';
}

function getStaminaColor(stamina: number): string {
  if (stamina >= 75) return 'var(--brand-accent)';
  if (stamina >= 55) return 'var(--accent-gold)';
  return 'var(--accent-crimson)';
}

function renderLeaveWarningBadge(player: Player) {
  if (!player.wantsToLeave) return null;
  return (
    <span
      className="pill pill--gold"
      title={player.leaveReason ?? 'Spieler erwägt einen Vereinswechsel'}
      style={{
        fontSize: 11,
        padding: '1px 7px',
        gap: 4,
        lineHeight: 1.35,
      }}
    >
      <AlertTriangle size={11} aria-hidden="true" />
      <span>Wechselwunsch</span>
    </span>
  );
}

function renderCardChips(player: Player) {
  if (player.yellowCards <= 0 && player.redCards <= 0) return null;
  return (
    <>
      {player.yellowCards > 0 && (
        <span className="squad-stat-chip squad-stat-chip--card" title="Gelbe Karten">
          <span className="squad-card-icon squad-card-icon--yellow" aria-hidden="true" />
          <strong>{player.yellowCards}</strong>
        </span>
      )}
      {player.redCards > 0 && (
        <span className="squad-stat-chip squad-stat-chip--card" title="Rote Karten">
          <span className="squad-card-icon squad-card-icon--red" aria-hidden="true" />
          <strong>{player.redCards}</strong>
        </span>
      )}
    </>
  );
}

function renderInjuryBadge(player: Player) {
  const weeks = player.injuredWeeks ?? 0;
  if (weeks <= 0) return null;
  const label = player.injuryName
    ? `${player.injuryName} · ${weeks} Wo.`
    : `Verletzt · ${weeks} Wo.`;
  const tooltip = player.injuryName
    ? `Verletzt: ${player.injuryName} (noch ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'})`
    : `Verletzt (noch ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'})`;

  return (
    <span
      className="pill pill--crimson tnum"
      title={tooltip}
      style={{
        fontSize: 11,
        padding: '1px 7px',
        gap: 4,
        lineHeight: 1.35,
      }}
    >
      <HeartPulse size={11} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function SquadView({ state, onReleasePlayer }: SquadViewProps) {
  const userClub = state.clubs[state.userClubId];
  const [posFilter, setPosFilter] = useState<'ALL' | 'INJURED' | Position>('ALL');

  const avgRating = getClubAverageRating(userClub);
  const avgAge =
    userClub.players.length > 0
      ? userClub.players.reduce((sum, p) => sum + p.age, 0) / userClub.players.length
      : 0;

  const { counts, injuredCount } = useMemo(() => {
    const c: Record<Position, number> = { TW: 0, ABW: 0, MIT: 0, STU: 0 };
    let injured = 0;
    for (const p of userClub.players) {
      c[p.position] += 1;
      if ((p.injuredWeeks ?? 0) > 0) {
        injured += 1;
      }
    }
    return { counts: c, injuredCount: injured };
  }, [userClub.players]);

  const effectiveFilter = posFilter === 'INJURED' && injuredCount === 0 ? 'ALL' : posFilter;

  const sortedPlayers = useMemo(() => {
    return userClub.players
      .filter((p) => {
        if (effectiveFilter === 'ALL') return true;
        if (effectiveFilter === 'INJURED') return (p.injuredWeeks ?? 0) > 0;
        return p.position === effectiveFilter;
      })
      .slice()
      .sort((a, b) => {
        if (POS_ORDER[a.position] !== POS_ORDER[b.position]) {
          return POS_ORDER[a.position] - POS_ORDER[b.position];
        }
        return b.rating - a.rating;
      });
  }, [userClub.players, effectiveFilter]);

  const canRelease = userClub.players.length > 13;

  return (
    <>
      {/* Ultra-Compact Header & Inline Summary Pills */}
      <div
        className="section-header"
        style={{
          marginBottom: 0,
          alignItems: 'center',
          gap: '4px 8px',
        }}
      >
        <h1
          className="section-title"
          style={{ margin: 0, fontSize: 18, lineHeight: 1.15 }}
          title={userClub.name}
        >
          Kader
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
            className="pill pill--green tnum"
            style={{ fontSize: 11, padding: '2px 7px' }}
            title="Durchschnittliche Kaderstärke"
          >
            Ø {avgRating.toFixed(1)}
          </span>
          <span
            className="pill pill--neutral tnum"
            style={{ fontSize: 11, padding: '2px 7px' }}
            title={`${userClub.players.length} Spieler · Durchschnittsalter ${avgAge.toFixed(1)} Jahre`}
          >
            {userClub.players.length} Sp. · Ø {avgAge.toFixed(1)} J.
          </span>
          {injuredCount > 0 ? (
            <button
              type="button"
              className="pill pill--crimson tnum"
              style={{ cursor: 'pointer', fontSize: 11, padding: '2px 7px' }}
              title="Verletzte Spieler filtern"
              onClick={() =>
                setPosFilter((prev) => (prev === 'INJURED' ? 'ALL' : 'INJURED'))
              }
            >
              <HeartPulse size={11} aria-hidden="true" />
              {injuredCount} Verl.
            </button>
          ) : (
            <span
              className="pill pill--green"
              style={{ fontSize: 11, padding: '2px 7px' }}
              title="Keine verletzten Spieler"
            >
              Alle fit
            </span>
          )}
        </div>
      </div>

      {/* Single Tight Filter Row + Responsive Squad List */}
      <section className="card card--flush">
        <div
          className="squad-filter-bar"
          role="group"
          aria-label="Positionsfilter"
          style={{
            padding: '7px 10px',
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'nowrap',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            gap: 5,
          }}
        >
          {(['ALL', 'TW', 'ABW', 'MIT', 'STU'] as const).map((pos) => (
            <button
              key={pos}
              type="button"
              className={`squad-filter-btn ${effectiveFilter === pos ? 'is-active' : ''}`}
              style={{ padding: '4px 9px', fontSize: 11.5, flexShrink: 0 }}
              aria-pressed={effectiveFilter === pos}
              onClick={() => setPosFilter(pos)}
            >
              {pos === 'ALL' ? `Alle (${userClub.players.length})` : `${pos} (${counts[pos]})`}
            </button>
          ))}
          {injuredCount > 0 && (
            <button
              type="button"
              className={`squad-filter-btn ${effectiveFilter === 'INJURED' ? 'is-active' : ''}`}
              aria-pressed={effectiveFilter === 'INJURED'}
              onClick={() => setPosFilter('INJURED')}
              style={
                effectiveFilter === 'INJURED'
                  ? {
                      padding: '4px 9px',
                      fontSize: 11.5,
                      flexShrink: 0,
                      background: 'var(--accent-crimson)',
                      borderColor: 'var(--accent-crimson)',
                      color: '#ffffff',
                    }
                  : {
                      padding: '4px 9px',
                      fontSize: 11.5,
                      flexShrink: 0,
                      color: 'var(--accent-crimson)',
                      borderColor: 'var(--accent-crimson-border)',
                    }
              }
            >
              Verletzt ({injuredCount})
            </button>
          )}
        </div>

        {/* Desktop Table (>= 768px) */}
        <div className="squad-table-desktop">
          <table className="data-table">
            <thead>
              <tr>
                <th>Pos</th>
                <th>Spieler</th>
                <th className="num">Alter</th>
                <th className="num">Stärke</th>
                <th className="num">Potenzial</th>
                <th>Spielzeit</th>
                <th className="num">Sp.</th>
                <th className="num">T / V</th>
                <th className="num">Aktion</th>
              </tr>
            </thead>
            <tbody>
              {sortedPlayers.map((player) => {
                const personalityMeta = PERSONALITY_META[player.personality];
                const isInjured = (player.injuredWeeks ?? 0) > 0;
                const stamina = getPlayerStamina(player);
                const morale = getPlayerMorale(player);
                return (
                  <tr
                    key={player.id}
                    style={
                      isInjured
                        ? { background: 'var(--accent-crimson-soft)' }
                        : undefined
                    }
                  >
                    <td>
                      <span className={getPositionClass(player.position)}>{player.position}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600 }}>{player.name}</span>
                        {renderInjuryBadge(player)}
                        {renderLeaveWarningBadge(player)}
                        <span
                          className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                          title={personalityMeta.shortDesc}
                        >
                          {personalityMeta.label}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                          fontSize: 11.5,
                          color: 'var(--text-muted)',
                          marginTop: 2,
                        }}
                      >
                        <span className="tnum">
                          Frische{' '}
                          <strong style={{ color: getStaminaColor(stamina) }}>
                            {stamina}%
                          </strong>{' '}
                          · Form {player.form} · Moral {morale} · Treue {player.loyalty}
                        </span>
                        {(player.yellowCards > 0 || player.redCards > 0) && (
                          <span className="squad-table-cards">{renderCardChips(player)}</span>
                        )}
                      </div>
                    </td>
                    <td className="num tnum">{player.age}</td>
                    <td className="num">
                      <span className={getRatingChipClass(player.rating, avgRating)}>
                        {player.rating}
                      </span>
                    </td>
                    <td className="num mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {player.potentialMin}–{player.potentialMax}
                    </td>
                    <td>
                      <span className={getRoleClass(player.playingTimeRole)}>
                        {player.playingTimeRole}
                      </span>
                    </td>
                    <td className="num tnum">{player.appearances}</td>
                    <td className="num tnum" title="Tore / Vorlagen">
                      {player.goals} / {player.assists}
                    </td>
                    <td className="num">
                      <button
                        type="button"
                        className="btn btn--danger-soft btn--sm"
                        disabled={!canRelease}
                        title={
                          canRelease
                            ? 'Spieler freistellen'
                            : 'Mindestkadergröße (13 Spieler) erreicht'
                        }
                        onClick={() => onReleasePlayer(player.id)}
                      >
                        <UserMinus size={14} />
                        <span>Abgeben</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
              {sortedPlayers.length === 0 && (
                <tr>
                  <td colSpan={9} className="squad-empty-state">
                    Keine Spieler für diesen Filter im Kader.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Portrait Player Cards (< 768px, zero horizontal scroll) */}
        <div className="squad-cards-mobile">
          {sortedPlayers.map((player) => {
            const personalityMeta = PERSONALITY_META[player.personality];
            const isInjured = (player.injuredWeeks ?? 0) > 0;
            const stamina = getPlayerStamina(player);
            const morale = getPlayerMorale(player);
            return (
              <article
                key={player.id}
                className="squad-player-card"
                style={
                  isInjured
                    ? {
                        borderLeft: '3px solid var(--accent-crimson)',
                        background: 'var(--accent-crimson-soft)',
                      }
                    : undefined
                }
              >
                {/* Row 1: Position + Name + Injury + Personality + Prominent Strength */}
                <div className="squad-player-card__top">
                  <div className="squad-player-card__identity">
                    <span className={getPositionClass(player.position)}>{player.position}</span>
                    <div className="squad-player-card__name-wrap">
                      <div className="squad-player-card__name-line">
                        <span className="squad-player-card__name">{player.name}</span>
                        {renderInjuryBadge(player)}
                        {renderLeaveWarningBadge(player)}
                        <span
                          className={`personality-badge personality-badge--${personalityMeta.moodTone}`}
                          title={personalityMeta.shortDesc}
                        >
                          {personalityMeta.label}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span
                    className={`${getRatingChipClass(player.rating, avgRating)} squad-player-card__rating`}
                    title={`Stärke ${player.rating}`}
                  >
                    {player.rating}
                  </span>
                </div>

                {/* Row 2: Compact Meta Bar (Age, Potential, Playing Time Role) */}
                <div className="squad-player-card__meta">
                  <div className="squad-player-card__meta-left">
                    <span>
                      Alter <span className="squad-meta-val">{player.age}</span>
                    </span>
                    <span className="squad-meta-sep" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      Pot.{' '}
                      <span className="squad-meta-val">
                        {player.potentialMin}–{player.potentialMax}
                      </span>
                    </span>
                  </div>
                  <span className={getRoleClass(player.playingTimeRole)}>
                    {player.playingTimeRole}
                  </span>
                </div>

                {/* Row 3: Stat Chips + Release Action */}
                <div className="squad-player-card__bottom">
                  <div className="squad-player-card__stats">
                    <span className="squad-stat-chip tnum">
                      Frische{' '}
                      <strong style={{ color: getStaminaColor(stamina) }}>
                        {stamina}%
                      </strong>
                    </span>
                    <span className="squad-stat-chip">
                      Form <strong>{player.form}</strong>
                    </span>
                    <span className="squad-stat-chip">
                      Moral <strong>{morale}</strong>
                    </span>
                    <span className="squad-stat-chip">
                      <strong>{player.appearances}</strong> Sp.
                    </span>
                    <span className="squad-stat-chip">
                      <strong>{player.goals}</strong> T
                    </span>
                    <span className="squad-stat-chip">
                      <strong>{player.assists}</strong> V
                    </span>
                    {renderCardChips(player)}
                  </div>

                  <button
                    type="button"
                    className="btn btn--danger-soft btn--sm squad-release-btn"
                    disabled={!canRelease}
                    title={
                      canRelease
                        ? 'Spieler freistellen'
                        : 'Mindestkadergröße (13 Spieler) erreicht'
                    }
                    onClick={() => onReleasePlayer(player.id)}
                  >
                    <UserMinus size={13} />
                    <span>Abgeben</span>
                  </button>
                </div>
              </article>
            );
          })}

          {sortedPlayers.length === 0 && (
            <div className="squad-empty-state">Keine Spieler für diesen Filter im Kader.</div>
          )}
        </div>
      </section>
    </>
  );
}

