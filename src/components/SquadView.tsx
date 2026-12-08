import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Coins,
  FileSignature,
  HeartPulse,
  HelpCircle,
  UserMinus,
  X,
} from 'lucide-react';
import type { GameState, Player, Position } from '../engine/types';
import { getClubAverageRating } from '../engine/generator';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { getPlayerMorale, getPlayerStamina } from '../engine/simulation';
import {
  getClubMonthlyWages,
  getExpectedMonthlyWage,
  getWageStepForTier,
  hasContractsForTier,
  isPlayerUnderpaid,
} from '../engine/contracts';
import { formatEuro, getPositionClass, getRoleClass } from './formatters';
import '../styles/squad-modal.css';

interface SquadViewProps {
  state: GameState;
  onReleasePlayer: (playerId: string) => void;
  onOfferContract: (
    playerId: string,
    monthlyWage: number,
    contractSeasons: number,
  ) => { accepted: boolean; message: string };
}

type SquadSortKey =
  | 'position'
  | 'rating'
  | 'age'
  | 'morale'
  | 'stamina'
  | 'form'
  | 'goals'
  | 'appearances'
  | 'wage';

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

function renderEvaluationBadge(player: Player) {
  const weeks = player.evaluationWeeksLeft ?? 0;
  if (weeks <= 0) return null;
  return (
    <span
      className="pill pill--neutral tnum"
      title={`Kennenlernphase: Stärke kann sich in den nächsten ${weeks} ${weeks === 1 ? 'Woche' : 'Wochen'} noch deutlich verändern`}
      style={{
        fontSize: 10.5,
        padding: '1px 6px',
        gap: 3,
        lineHeight: 1.35,
      }}
    >
      <HelpCircle size={10} aria-hidden="true" />
      <span>Kennenlernen ({weeks} Wo.)</span>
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

export function SquadView({
  state,
  onReleasePlayer,
  onOfferContract,
}: SquadViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const tier = userLeague?.tier ?? 8;
  const contractsUnlocked = hasContractsForTier(tier);
  const totalMonthlyWages = getClubMonthlyWages(userClub, tier);

  const [posFilter, setPosFilter] = useState<'ALL' | 'INJURED' | Position>('ALL');
  const [sortBy, setSortBy] = useState<SquadSortKey>('position');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  // Contract negotiation modal state
  const [contractPlayerId, setContractPlayerId] = useState<string | null>(null);
  const [offerWage, setOfferWage] = useState<number>(0);
  const [offerSeasons, setOfferSeasons] = useState<number>(2);
  const [contractFeedback, setContractFeedback] = useState<string | null>(null);

  const contractPlayer = contractPlayerId
    ? userClub.players.find((p) => p.id === contractPlayerId) ?? null
    : null;

  const openContractModal = (player: Player) => {
    const expected = getExpectedMonthlyWage(player, tier);
    setContractPlayerId(player.id);
    setOfferWage(Math.max(player.monthlyWage ?? 0, expected));
    setOfferSeasons(2);
    setContractFeedback(null);
  };

  const handleSortSelect = (nextKey: SquadSortKey) => {
    if (nextKey === sortBy) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(nextKey);
      // Age & position default ascending; numeric stats default descending
      setSortAsc(nextKey === 'age' || nextKey === 'position');
    }
  };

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
    const dir = sortAsc ? 1 : -1;
    return userClub.players
      .filter((p) => {
        if (effectiveFilter === 'ALL') return true;
        if (effectiveFilter === 'INJURED') return (p.injuredWeeks ?? 0) > 0;
        return p.position === effectiveFilter;
      })
      .slice()
      .sort((a, b) => {
        switch (sortBy) {
          case 'rating':
            return (a.rating - b.rating) * dir;
          case 'age':
            return (a.age - b.age) * dir;
          case 'morale':
            return (getPlayerMorale(a) - getPlayerMorale(b)) * dir;
          case 'stamina':
            return (getPlayerStamina(a) - getPlayerStamina(b)) * dir;
          case 'form':
            return (a.form - b.form) * dir;
          case 'goals':
            return (a.goals - b.goals) * dir;
          case 'appearances':
            return (a.appearances - b.appearances) * dir;
          case 'wage':
            return ((a.monthlyWage ?? 0) - (b.monthlyWage ?? 0)) * dir;
          case 'position':
          default: {
            const posDiff = POS_ORDER[a.position] - POS_ORDER[b.position];
            if (posDiff !== 0) return sortAsc ? -posDiff : posDiff;
            return b.rating - a.rating;
          }
        }
      });
  }, [userClub.players, effectiveFilter, sortBy, sortAsc]);

  const canRelease = userClub.players.length > 13;
  const wageStep = getWageStepForTier(tier);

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
          {contractsUnlocked && (
            <span
              className="pill pill--gold tnum"
              style={{ fontSize: 11, padding: '2px 7px' }}
              title="Monatliche Spielergehälter / Aufwandsentschädigungen"
            >
              <Coins size={11} aria-hidden="true" />
              {formatEuro(totalMonthlyWages)}/Mo
            </span>
          )}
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

      {/* Filter & Sort Row + Responsive Squad List */}
      <section className="card card--flush">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 6,
            padding: '7px 10px',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className="squad-filter-bar"
            role="group"
            aria-label="Positionsfilter"
            style={{
              padding: 0,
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

          {/* Multi-criteria Sort Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginLeft: 'auto' }}>
            <select
              className="select"
              aria-label="Kader sortieren nach"
              style={{ padding: '4px 8px', fontSize: 11.5, minWidth: 120 }}
              value={sortBy}
              onChange={(e) => handleSortSelect(e.target.value as SquadSortKey)}
            >
              <option value="position">Sort: Position</option>
              <option value="rating">Sort: Stärke</option>
              <option value="age">Sort: Alter</option>
              <option value="morale">Sort: Zufriedenheit</option>
              <option value="stamina">Sort: Frische</option>
              <option value="form">Sort: Form</option>
              <option value="goals">Sort: Tore</option>
              <option value="appearances">Sort: Einsätze</option>
              {contractsUnlocked && <option value="wage">Sort: Gehalt</option>}
            </select>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              style={{ padding: '4px 7px', fontSize: 11.5 }}
              title={sortAsc ? 'Aufsteigend (klicken zum Umkehren)' : 'Absteigend (klicken zum Umkehren)'}
              onClick={() => setSortAsc((prev) => !prev)}
            >
              <ArrowDownUp size={13} />
              <span>{sortAsc ? '↑' : '↓'}</span>
            </button>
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
                {contractsUnlocked && <th className="num">Gehalt</th>}
                <th className="num">Sp.</th>
                <th className="num">T / V</th>
                <th className="num">Aktion</th>
              </tr>
            </thead>
            <tbody>
              {sortedPlayers.map((player) => {
                const personalityMeta = PERSONALITY_META[player.personality];
                const isInjured = (player.injuredWeeks ?? 0) > 0;
                const isEvaluating = (player.evaluationWeeksLeft ?? 0) > 0;
                const stamina = getPlayerStamina(player);
                const morale = getPlayerMorale(player);
                const underpaid = contractsUnlocked && isPlayerUnderpaid(player, tier);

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
                        {renderEvaluationBadge(player)}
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
                      <span
                        className={getRatingChipClass(player.rating, avgRating)}
                        title={
                          isEvaluating
                            ? `Aktuelle Einschätzung (~${player.rating}) – endgültige Stärke zeigt sich in ${player.evaluationWeeksLeft} Wo.`
                            : `Stärke ${player.rating}`
                        }
                      >
                        {isEvaluating ? `~${player.rating}` : player.rating}
                      </span>
                    </td>
                    <td
                      className="num mono"
                      style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}
                      title={
                        isEvaluating
                          ? `Potenzial wird nach der Kennenlernphase (${player.evaluationWeeksLeft} Wo.) offengelegt`
                          : undefined
                      }
                    >
                      {isEvaluating ? '?' : `${player.potentialMin}–${player.potentialMax}`}
                    </td>
                    <td>
                      <span className={getRoleClass(player.playingTimeRole)}>
                        {player.playingTimeRole}
                      </span>
                    </td>
                    {contractsUnlocked && (
                      <td className="num tnum" style={{ fontSize: 12 }}>
                        <div style={{ fontWeight: 600, color: underpaid ? 'var(--accent-crimson)' : 'var(--text-primary)' }}>
                          {(player.monthlyWage ?? 0) > 0
                            ? `${(player.monthlyWage ?? 0).toLocaleString('de-DE')} €`
                            : '0 €'}
                        </div>
                        <div style={{ fontSize: 10.5, color: underpaid ? 'var(--accent-crimson)' : 'var(--text-muted)' }}>
                          {underpaid
                            ? 'Unterbezahlt'
                            : player.contractSeasonsLeft
                              ? `${player.contractSeasonsLeft} J.`
                              : 'Ohne Vertr.'}
                        </div>
                      </td>
                    )}
                    <td className="num tnum">{player.appearances}</td>
                    <td className="num tnum" title="Tore / Vorlagen">
                      {player.goals} / {player.assists}
                    </td>
                    <td className="num">
                      <div style={{ display: 'inline-flex', gap: 4 }}>
                        {contractsUnlocked && (
                          <button
                            type="button"
                            className={`btn btn--sm ${underpaid ? 'btn--primary' : 'btn--secondary'}`}
                            title="Vertrag / Aufwandsentschädigung verhandeln"
                            onClick={() => openContractModal(player)}
                          >
                            <FileSignature size={13} />
                            <span>Vertrag</span>
                          </button>
                        )}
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
                          {!contractsUnlocked && <span>Abgeben</span>}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sortedPlayers.length === 0 && (
                <tr>
                  <td colSpan={contractsUnlocked ? 10 : 9} className="squad-empty-state">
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
            const isEvaluating = (player.evaluationWeeksLeft ?? 0) > 0;
            const stamina = getPlayerStamina(player);
            const morale = getPlayerMorale(player);
            const underpaid = contractsUnlocked && isPlayerUnderpaid(player, tier);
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
                {/* Row 1: Position + Name + Badges + Strength */}
                <div className="squad-player-card__top">
                  <div className="squad-player-card__identity">
                    <span className={getPositionClass(player.position)}>{player.position}</span>
                    <div className="squad-player-card__name-wrap">
                      <div className="squad-player-card__name-line">
                        <span className="squad-player-card__name">{player.name}</span>
                        {renderInjuryBadge(player)}
                        {renderEvaluationBadge(player)}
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
                    title={isEvaluating ? 'Einschätzung (Kennenlernphase)' : `Stärke ${player.rating}`}
                  >
                    {isEvaluating ? `~${player.rating}` : player.rating}
                  </span>
                </div>

                {/* Row 2: Compact Meta Bar (Age, Potential, Wage, Playing Time Role) */}
                <div className="squad-player-card__meta">
                  <div className="squad-player-card__meta-left">
                    <span>
                      Alter <span className="squad-meta-val">{player.age}</span>
                    </span>
                    <span className="squad-meta-sep" aria-hidden="true">·</span>
                    <span
                      title={
                        isEvaluating
                          ? `Potenzial wird nach der Kennenlernphase (${player.evaluationWeeksLeft} Wo.) offengelegt`
                          : undefined
                      }
                    >
                      Pot.{' '}
                      <span className="squad-meta-val">
                        {isEvaluating ? '?' : `${player.potentialMin}–${player.potentialMax}`}
                      </span>
                    </span>
                    {contractsUnlocked && (
                      <>
                        <span className="squad-meta-sep" aria-hidden="true">·</span>
                        <span style={{ color: underpaid ? 'var(--accent-crimson)' : undefined }}>
                          <strong>{(player.monthlyWage ?? 0).toLocaleString('de-DE')} €/Mo</strong>
                        </span>
                      </>
                    )}
                  </div>
                  <span className={getRoleClass(player.playingTimeRole)}>
                    {player.playingTimeRole}
                  </span>
                </div>

                {/* Row 3: Stat Chips + Actions */}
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

                  <div style={{ display: 'inline-flex', gap: 5 }}>
                    {contractsUnlocked && (
                      <button
                        type="button"
                        className={`btn btn--sm ${underpaid ? 'btn--primary' : 'btn--secondary'}`}
                        onClick={() => openContractModal(player)}
                      >
                        <FileSignature size={13} />
                        <span>Vertrag</span>
                      </button>
                    )}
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
                </div>
              </article>
            );
          })}

          {sortedPlayers.length === 0 && (
            <div className="squad-empty-state">Keine Spieler für diesen Filter im Kader.</div>
          )}
        </div>
      </section>

      {/* Contract Negotiation Modal (ab Landesliga) */}
      {contractPlayer && contractsUnlocked && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setContractPlayerId(null)}
        >
          <div className="modal-panel" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-panel__header">
              <div>
                <span className="pill pill--gold" style={{ marginBottom: 4 }}>
                  <FileSignature size={12} />
                  <span>{tier >= 5 ? 'Aufwandsentschädigung' : 'Vertragsverhandlung'}</span>
                </span>
                <h3 style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>
                  {contractPlayer.name} ({contractPlayer.position}, {contractPlayer.age} J.)
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Aktuell: <strong className="tnum">{formatEuro(contractPlayer.monthlyWage ?? 0)}/Mo</strong> ·
                  Erwartet: <strong className="tnum">ca. {formatEuro(getExpectedMonthlyWage(contractPlayer, tier))}/Mo</strong>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setContractPlayerId(null)}
                aria-label="Schließen"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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

                {/* Quick presets */}
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  {[
                    { label: 'Fair (100%)', mult: 1.0 },
                    { label: 'Stark (+15%)', mult: 1.15 },
                    { label: 'Top (+30%)', mult: 1.3 },
                  ].map((preset) => {
                    const expected = getExpectedMonthlyWage(contractPlayer, tier);
                    const val = Math.max(
                      wageStep,
                      Math.round((expected * preset.mult) / Math.max(1, wageStep)) * Math.max(1, wageStep),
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

              {contractFeedback && (
                <div className="info-banner info-banner--gold" style={{ fontSize: 12 }}>
                  {contractFeedback}
                </div>
              )}
            </div>

            <div className="modal-panel__footer" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setContractPlayerId(null)}
              >
                Abbrechen
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => {
                  const res = onOfferContract(contractPlayer.id, offerWage, offerSeasons);
                  if (res.accepted) {
                    setContractPlayerId(null);
                  } else {
                    setContractFeedback(res.message);
                  }
                }}
              >
                <FileSignature size={14} />
                <span>Angebot unterbreiten</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
