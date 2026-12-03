import { useMemo, useState } from 'react';
import { UserMinus, Users } from 'lucide-react';
import type { GameState, Position } from '../engine/types';
import { getClubAverageRating } from '../engine/generator';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { getPositionClass, getRoleClass } from './formatters';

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

      {/* Squad Summary */}
      <section className="grid-4">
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
          <div
            className="mono"
            style={{ fontSize: 13, fontWeight: 600, marginTop: 6, color: 'var(--text-primary)' }}
          >
            TW {counts.TW} · ABW {counts.ABW} · MIT {counts.MIT} · STU {counts.STU}
          </div>
        </div>
      </section>

      {/* Position Filter + Table */}
      <section className="card card--flush">
        <div
          className="card__header"
          style={{ padding: '14px 16px', marginBottom: 0, borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="card__title">
            <Users size={17} />
            Mannschaftsliste
          </div>

          <div className="tabs-bar" style={{ paddingBottom: 0 }}>
            {(['ALL', 'TW', 'ABW', 'MIT', 'STU'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                className={`tab-btn ${posFilter === pos ? 'is-active' : ''}`}
                style={{ padding: '5px 12px', fontSize: 12 }}
                onClick={() => setPosFilter(pos)}
              >
                {pos === 'ALL' ? `Alle (${userClub.players.length})` : `${pos} (${counts[pos]})`}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Pos</th>
                <th>Spieler</th>
                <th className="num">Alter</th>
                <th className="num">Stärke</th>
                <th className="num">Potenzial</th>
                <th>Spielzeit</th>
                <th className="num hide-sm">Sp.</th>
                <th className="num hide-sm">Tore</th>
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
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      Form {player.form} · Treue {player.loyalty}
                    </div>
                  </td>
                  <td className="num tnum">{player.age}</td>
                  <td className="num">
                    <span
                      className={`rating-chip ${
                        player.rating >= avgRating + 3
                          ? 'rating-chip--high'
                          : player.rating >= avgRating - 2
                            ? 'rating-chip--mid'
                            : ''
                      }`}
                    >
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
                  <td className="num tnum hide-sm">{player.appearances}</td>
                  <td className="num tnum hide-sm">{player.goals}</td>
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
                      <span className="hide-sm">Abgeben</span>
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
