import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, UserPlus, Users, X } from 'lucide-react';
import type { Club, GameState, Player, Position } from '../engine/types';
import { getClubAverageRating } from '../engine/generator';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { getPerceivedPlayerRating } from '../engine/scouting';
import { ClubCrestFromClub } from './ClubCrest';
import { getMoodLabel, getPositionClass, getRoleClass } from './formatters';
import { useBodyScrollLock } from './useBodyScrollLock';
import '../styles/squad-modal.css';

export interface ClubSquadModalProps {
  state: GameState;
  clubId: string | null;
  onClose: () => void;
  onJumpToRecruit?: (clubId: string) => void;
  onJumpToOwnSquad?: () => void;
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

interface ClubSquadModalContentProps {
  state: GameState;
  club: Club;
  onClose: () => void;
  onJumpToRecruit?: (clubId: string) => void;
  onJumpToOwnSquad?: () => void;
}

function ClubSquadModalContent({
  state,
  club,
  onClose,
  onJumpToRecruit,
  onJumpToOwnSquad,
}: ClubSquadModalContentProps) {
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');

  const isOwnClub = club.id === state.userClubId;
  const league = state.leagues[club.leagueId];
  const standingIndex = league ? league.standings.findIndex((row) => row.clubId === club.id) : -1;
  const standingRow = league && standingIndex >= 0 ? league.standings[standingIndex] : null;
  const tableRank = standingIndex >= 0 ? standingIndex + 1 : null;

  const avgRating = getClubAverageRating(club);
  const avgAge =
    club.players.length > 0
      ? club.players.reduce((sum, p) => sum + p.age, 0) / club.players.length
      : 0;
  const moodInfo = getMoodLabel(club.teamMood);

  const counts = useMemo(() => {
    const c: Record<Position, number> = { TW: 0, ABW: 0, MIT: 0, STU: 0 };
    for (const p of club.players) {
      c[p.position] += 1;
    }
    return c;
  }, [club.players]);

  const sortedPlayers = useMemo(() => {
    return club.players
      .filter((p) => posFilter === 'ALL' || p.position === posFilter)
      .slice()
      .sort((a, b) => {
        if (POS_ORDER[a.position] !== POS_ORDER[b.position]) {
          return POS_ORDER[a.position] - POS_ORDER[b.position];
        }
        return b.rating - a.rating;
      });
  }, [club.players, posFilter]);

  useBodyScrollLock(true);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="club-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="club-squad-modal-title"
      onClick={onClose}
    >
      <div className="club-modal-panel" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="club-modal-header">
          <div className="club-modal-header__top">
            <div className="club-modal-club">
              <ClubCrestFromClub club={club} size="md" />
              <div className="club-modal-club__info">
                <div className="club-modal-club__title-row">
                  <h2 id="club-squad-modal-title" className="club-modal-club__name">
                    {club.name}
                  </h2>
                  {isOwnClub && <span className="pill pill--green">Dein Verein</span>}
                </div>
                <div className="club-modal-club__meta">
                  <span>{league ? league.name : 'Unbekannte Liga'}</span>
                  {tableRank !== null && standingRow && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tnum">
                        <strong>Platz {tableRank}</strong> ({standingRow.points} Pkt.)
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn--ghost btn--sm club-modal-close"
              onClick={onClose}
              aria-label="Kader-Ansicht schließen"
            >
              <X size={18} />
            </button>
          </div>

          {/* Club KPIs (4-col desktop, 2x2 mobile portrait) */}
          <div className="club-modal-kpis">
            <div className="club-modal-kpi">
              <div className="club-modal-kpi__label">Ø Stärke</div>
              <div className="club-modal-kpi__value tnum">{avgRating.toFixed(1)}</div>
            </div>
            <div className="club-modal-kpi">
              <div className="club-modal-kpi__label">Kadergröße</div>
              <div className="club-modal-kpi__value tnum">{club.players.length} Spieler</div>
            </div>
            <div className="club-modal-kpi">
              <div className="club-modal-kpi__label">Ø Alter</div>
              <div className="club-modal-kpi__value tnum">{avgAge.toFixed(1)} J.</div>
            </div>
            <div className="club-modal-kpi">
              <div className="club-modal-kpi__label">Teamstimmung</div>
              <div className="club-modal-kpi__value tnum">
                <span>{club.teamMood}</span>
                <span className={`club-modal-kpi__sub club-modal-kpi__sub--${moodInfo.tone}`}>
                  {moodInfo.text}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Position Filters */}
        <div className="club-modal-filters">
          <div className="squad-filter-bar" role="group" aria-label="Positionsfilter">
            {(['ALL', 'TW', 'ABW', 'MIT', 'STU'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                className={`squad-filter-btn ${posFilter === pos ? 'is-active' : ''}`}
                aria-pressed={posFilter === pos}
                onClick={() => setPosFilter(pos)}
              >
                {pos === 'ALL' ? `Alle (${club.players.length})` : `${pos} (${counts[pos]})`}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Squad Content */}
        <div className="club-modal-body">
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
                  <th>Rolle</th>
                  <th className="num">Sp.</th>
                  <th className="num">T / V</th>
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
                        {(() => {
                          const disp = isOwnClub
                            ? player.rating
                            : getPerceivedPlayerRating(player, state).estimatedRating;
                          const isEst = !isOwnClub || (player.evaluationWeeksLeft ?? 0) > 0;
                          return (
                            <span
                              className={getRatingChipClass(disp, avgRating)}
                              title={isEst ? 'Einschätzung (tatsächliche Stärke erst nach 4 Wochen Training)' : undefined}
                            >
                              {isEst ? `~${disp}` : disp}
                            </span>
                          );
                        })()}
                      </td>
                      <td
                        className="num mono"
                        style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}
                        title={
                          !isOwnClub || (player.evaluationWeeksLeft ?? 0) > 0
                            ? 'Potenzial wird erst nach der Kennenlernphase im Verein offengelegt'
                            : undefined
                        }
                      >
                        {!isOwnClub || (player.evaluationWeeksLeft ?? 0) > 0
                          ? '?'
                          : `${player.potentialMin}–${player.potentialMax}`}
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
                    </tr>
                  );
                })}
                {sortedPlayers.length === 0 && (
                  <tr>
                    <td colSpan={8} className="squad-empty-state">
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
              const disp = isOwnClub
                ? player.rating
                : getPerceivedPlayerRating(player, state).estimatedRating;
              const isEst = !isOwnClub || (player.evaluationWeeksLeft ?? 0) > 0;
              return (
                <article key={player.id} className="squad-player-card">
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
                      className={`${getRatingChipClass(disp, avgRating)} squad-player-card__rating`}
                      title={isEst ? 'Einschätzung' : `Stärke ${disp}`}
                    >
                      {isEst ? `~${disp}` : disp}
                    </span>
                  </div>

                  <div className="squad-player-card__meta">
                    <div className="squad-player-card__meta-left">
                      <span>
                        Alter <span className="squad-meta-val">{player.age}</span>
                      </span>
                      <span className="squad-meta-sep" aria-hidden="true">
                        ·
                      </span>
                      <span
                        title={
                          isEst
                            ? 'Potenzial wird erst nach der Kennenlernphase im Verein offengelegt'
                            : undefined
                        }
                      >
                        Pot.{' '}
                        <span className="squad-meta-val">
                          {isEst ? '?' : `${player.potentialMin}–${player.potentialMax}`}
                        </span>
                      </span>
                    </div>
                    <span className={getRoleClass(player.playingTimeRole)}>
                      {player.playingTimeRole}
                    </span>
                  </div>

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
                  </div>
                </article>
              );
            })}

            {sortedPlayers.length === 0 && (
              <div className="squad-empty-state">Keine Spieler auf dieser Position im Kader.</div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="club-modal-footer">
          <span className="club-modal-footer__meta">
            {sortedPlayers.length} von {club.players.length} Spielern · {club.stadiumName}
          </span>

          <div className="club-modal-footer__actions">
            {!isOwnClub && onJumpToRecruit && (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => {
                  onJumpToRecruit(club.id);
                  onClose();
                }}
              >
                <UserPlus size={15} />
                <span>Spieler abwerben / Scouting</span>
              </button>
            )}
            {isOwnClub && onJumpToOwnSquad && (
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => {
                  onJumpToOwnSquad();
                  onClose();
                }}
              >
                <Users size={15} />
                <span>Zur Kaderverwaltung</span>
                <ArrowRight size={14} />
              </button>
            )}
            <button type="button" className="btn btn--secondary btn--sm" onClick={onClose}>
              Schließen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ClubSquadModal({
  state,
  clubId,
  onClose,
  onJumpToRecruit,
  onJumpToOwnSquad,
}: ClubSquadModalProps) {
  if (clubId === null) return null;
  const club = state.clubs[clubId];
  if (!club) return null;

  return (
    <ClubSquadModalContent
      key={club.id}
      state={state}
      club={club}
      onClose={onClose}
      onJumpToRecruit={onJumpToRecruit}
      onJumpToOwnSquad={onJumpToOwnSquad}
    />
  );
}
