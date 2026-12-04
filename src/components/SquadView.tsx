import { useMemo, useState } from 'react';
import { UserMinus, Users } from 'lucide-react';
import type { GameState, Player, Position } from '../engine/types';
import { getClubAverageRating } from '../engine/generator';
import { PERSONALITY_META } from '../engine/amateurSystem';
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

export function SquadView({ state, onReleasePlayer }: SquadViewProps) {
  const userClub = state.clubs[state.userClubId];
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');

  const avgRating = getClubAverageRating(userClub);
  const avgAge =
    userClub.players.length > 0
      ? userClub.players.reduce((sum, p) => sum + p.age, 0) / userClub.players.length
      : 0;

  const counts = useMemo(() => {
    const c: Record<Position, number> = { TW: 0, ABW: 0, MIT: 0, STU: 0 };
    for (const p of userClub.players) {
      c[p.position] += 1;
    }
    return c;
  }, [userClub.players]);

  const sortedPlayers = useMemo(() => {
    return userClub.players
      .filter((p) => posFilter === 'ALL' || p.position === posFilter)
      .slice()
      .sort((a, b) => {
        if (POS_ORDER[a.position] !== POS_ORDER[b.position]) {
          return POS_ORDER[a.position] - POS_ORDER[b.position];
        }
        return b.rating - a.rating;
      });
  }, [userClub.players, posFilter]);

  const canRelease = userClub.players.length > 13;

  return (
    <>
      <div className="section-header">
        <div>
          <h1 className="section-title">Kader · {userClub.name}</h1>
          <p className="section-lead">
            Übersicht über Stärke, Potenzialspanne, Spielzeit-Rolle und Saisoneinsätze.
          </p>
        </div>
      </div>

      {/* Squad Summary (4-col on desktop, 2x2 on mobile portrait) */}
      <section className="squad-kpi-grid">
        <div className="card card--compact">
          <div className="stat-tile__label">Ø Stärke</div>
          <div className="stat-tile__value tnum">{avgRating.toFixed(1)}</div>
        </div>
        <div className="card card--compact">
          <div className="stat-tile__label">Kadergröße</div>
          <div className="stat-tile__value tnum">{userClub.players.length} Spieler</div>
        </div>
        <div className="card card--compact">
          <div className="stat-tile__label">Ø Alter</div>
          <div className="stat-tile__value tnum">{avgAge.toFixed(1)} J.</div>
        </div>
        <div className="card card--compact">
          <div className="stat-tile__label">Verteilung</div>
          <div className="squad-kpi-dist">
            <span className="squad-kpi-dist__item">
              <span className="squad-kpi-dist__pos">TW</span> {counts.TW}
            </span>
            <span className="squad-kpi-dist__item">
              <span className="squad-kpi-dist__pos">ABW</span> {counts.ABW}
            </span>
            <span className="squad-kpi-dist__item">
              <span className="squad-kpi-dist__pos">MIT</span> {counts.MIT}
            </span>
            <span className="squad-kpi-dist__item">
              <span className="squad-kpi-dist__pos">STU</span> {counts.STU}
            </span>
          </div>
        </div>
      </section>

      {/* Position Filter + Responsive Squad List */}
      <section className="card card--flush">
        <div className="squad-list-header">
          <div className="card__title">
            <Users size={17} />
            Mannschaftsliste
          </div>

          <div className="squad-filter-bar" role="group" aria-label="Positionsfilter">
            {(['ALL', 'TW', 'ABW', 'MIT', 'STU'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                className={`squad-filter-btn ${posFilter === pos ? 'is-active' : ''}`}
                aria-pressed={posFilter === pos}
                onClick={() => setPosFilter(pos)}
              >
                {pos === 'ALL' ? `Alle (${userClub.players.length})` : `${pos} (${counts[pos]})`}
              </button>
            ))}
          </div>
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
                return (
                  <tr key={player.id}>
                    <td>
                      <span className={getPositionClass(player.position)}>{player.position}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600 }}>{player.name}</span>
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
                        <span>
                          Form {player.form} · Treue {player.loyalty}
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
                    Keine Spieler auf dieser Position im Kader.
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
            return (
              <article key={player.id} className="squad-player-card">
                {/* Row 1: Position + Name + Personality + Prominent Strength */}
                <div className="squad-player-card__top">
                  <div className="squad-player-card__identity">
                    <span className={getPositionClass(player.position)}>{player.position}</span>
                    <div className="squad-player-card__name-wrap">
                      <div className="squad-player-card__name-line">
                        <span className="squad-player-card__name">{player.name}</span>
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
                    <span className="squad-stat-chip">
                      Form <strong>{player.form}</strong>
                    </span>
                    <span className="squad-stat-chip">
                      Treue <strong>{player.loyalty}</strong>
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
            <div className="squad-empty-state">Keine Spieler auf dieser Position im Kader.</div>
          )}
        </div>
      </section>
    </>
  );
}

