import { useMemo, useState } from 'react';
import { Award, ChevronLeft, ChevronRight, MessageSquare, Trophy, X } from 'lucide-react';
import type { Club, GameState, League } from '../engine/types';
import { getClubAverageRating, getFacilityScore } from '../engine/generator';
import { ClubCrestFromClub } from './ClubCrest';
import { getMoodLabel, getPositionClass, getRoleClass } from './formatters';

interface LeaguesViewProps {
  state: GameState;
  onJumpToRecruit: (clubId: string) => void;
}

const TIER_LABELS: Record<number, string> = {
  1: '1. Liga',
  2: '2. Liga',
  3: '3. Liga',
  4: '4. Regionalliga',
  5: '5. Bayernliga',
  6: '6. Landesliga',
  7: '7. Bezirksliga',
  8: '8. Kreisliga',
};

export function LeaguesView({ state, onJumpToRecruit }: LeaguesViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];

  const [viewScope, setViewScope] = useState<'league' | 'cup'>('league');
  const [selectedTier, setSelectedTier] = useState<number>(userLeague.tier);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(userLeague.id);
  const [subTab, setSubTab] = useState<'standings' | 'fixtures'>('standings');
  const [fixtureMatchday, setFixtureMatchday] = useState<number>(
    Math.max(1, Math.min(state.matchday, state.maxMatchdays)),
  );
  const [inspectedClubId, setInspectedClubId] = useState<string | null>(null);

  const leaguesByTier = useMemo(() => {
    const map: Record<number, League[]> = {};
    for (const id of state.leagueOrder) {
      const l = state.leagues[id];
      if (!l) continue;
      if (!map[l.tier]) map[l.tier] = [];
      map[l.tier].push(l);
    }
    return map;
  }, [state.leagueOrder, state.leagues]);

  const tiers = useMemo(
    () =>
      Object.keys(leaguesByTier)
        .map(Number)
        .sort((a, b) => a - b),
    [leaguesByTier],
  );

  const tierLeagues = leaguesByTier[selectedTier] ?? [];
  const activeLeague: League =
    tierLeagues.find((l) => l.id === selectedLeagueId) ?? tierLeagues[0] ?? userLeague;

  const handleSelectTier = (tier: number) => {
    setViewScope('league');
    setSelectedTier(tier);
    const list = leaguesByTier[tier] ?? [];
    if (list.some((l) => l.id === userLeague.id)) {
      setSelectedLeagueId(userLeague.id);
    } else if (list[0]) {
      setSelectedLeagueId(list[0].id);
    }
  };

  const maxLeagueMatchday = useMemo(() => {
    return activeLeague.fixtures.reduce((m, f) => Math.max(m, f.matchday), 1);
  }, [activeLeague.fixtures]);

  const clampedMatchday = Math.max(1, Math.min(fixtureMatchday, maxLeagueMatchday));
  const matchdayFixtures = useMemo(
    () => activeLeague.fixtures.filter((f) => f.matchday === clampedMatchday),
    [activeLeague.fixtures, clampedMatchday],
  );

  const totalTeams = activeLeague.standings.length;

  const getZoneClass = (index: number): string => {
    const pos = index + 1;
    if (pos <= activeLeague.promotionSpots) return 'zone-promo';
    if (pos <= activeLeague.promotionSpots + activeLeague.promotionPlayoffSpots) {
      return 'zone-playoff';
    }
    if (pos > totalTeams - activeLeague.relegationSpots) return 'zone-relegation';
    if (
      pos >
      totalTeams - activeLeague.relegationSpots - activeLeague.relegationPlayoffSpots
    ) {
      return 'zone-playoff';
    }
    return '';
  };

  const inspectedClub: Club | null = inspectedClubId
    ? (state.clubs[inspectedClubId] ?? null)
    : null;
  const inspectedLeague = inspectedClub ? state.leagues[inspectedClub.leagueId] : null;

  return (
    <>
      {/* Single-Row Compact Header + Unified Tabelle / Spielplan / Pokal Tabs */}
      <div
        className="section-header"
        style={{
          marginBottom: 0,
          alignItems: 'center',
          gap: '6px 10px',
        }}
      >
        <h1 className="section-title" style={{ margin: 0, fontSize: 18, lineHeight: 1.15 }}>
          Ligen
        </h1>

        <div className="segmented" role="tablist" aria-label="Ligen und Pokal">
          <button
            type="button"
            role="tab"
            aria-selected={viewScope === 'league' && subTab === 'standings'}
            className={`segmented__btn ${
              viewScope === 'league' && subTab === 'standings' ? 'is-active' : ''
            }`}
            style={{ padding: '5px 9px', fontSize: 12 }}
            onClick={() => {
              setViewScope('league');
              setSubTab('standings');
            }}
          >
            Tabelle
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewScope === 'league' && subTab === 'fixtures'}
            className={`segmented__btn ${
              viewScope === 'league' && subTab === 'fixtures' ? 'is-active' : ''
            }`}
            style={{ padding: '5px 9px', fontSize: 12 }}
            onClick={() => {
              setViewScope('league');
              setSubTab('fixtures');
            }}
          >
            Spielplan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewScope === 'cup'}
            className={`segmented__btn ${viewScope === 'cup' ? 'is-active' : ''}`}
            style={{ padding: '5px 9px', fontSize: 12 }}
            onClick={() => setViewScope('cup')}
          >
            Pokal
          </button>
        </div>
      </div>

      {viewScope === 'league' ? (
        <>
          {/* Compact Tier Switcher + Optional Regional Cluster Sub-Tabs */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div
              className="tabs-bar"
              role="tablist"
              aria-label="Ligastufen"
              style={{ paddingBottom: 0, gap: 4 }}
            >
              {tiers.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  role="tab"
                  aria-selected={selectedTier === tier}
                  className={`tab-btn ${selectedTier === tier ? 'is-active' : ''}`}
                  style={{ padding: '4px 9px', fontSize: 11.5 }}
                  onClick={() => handleSelectTier(tier)}
                >
                  {TIER_LABELS[tier] ?? `${tier}. Liga`}
                  {tier === userLeague.tier ? ' ★' : ''}
                </button>
              ))}
            </div>

            {tierLeagues.length > 1 && (
              <div
                className="tabs-bar"
                role="tablist"
                aria-label={`Regional-Cluster ${state.regionFocus}`}
                style={{ paddingBottom: 0, gap: 4 }}
              >
                {tierLeagues.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    role="tab"
                    aria-selected={activeLeague.id === l.id}
                    className={`tab-btn tab-btn--sub ${activeLeague.id === l.id ? 'is-active' : ''}`}
                    style={{ padding: '3px 9px', fontSize: 11.5 }}
                    onClick={() => setSelectedLeagueId(l.id)}
                  >
                    {l.name}
                    {l.id === userLeague.id ? ' ★' : ''}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Active League Card */}
          <section className="card card--flush">
            <div
              className="card__header"
              style={{
                padding: '7px 12px',
                marginBottom: 0,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <h2 className="card__title" style={{ fontSize: 14 }}>
                <Trophy size={14} />
                {activeLeague.name}
              </h2>
              <span
                className="pill pill--neutral"
                style={{ fontSize: 10.5, padding: '1px 7px' }}
                title={`${activeLeague.region} · ${
                  activeLeague.isAmateur ? 'Amateurliga (ohne Gehaltsbudget)' : 'Profiliga'
                }`}
              >
                {activeLeague.isAmateur ? 'Amateur' : 'Profi'}
              </span>
            </div>

            {subTab === 'standings' ? (
              <>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th style={{ width: 42 }}>Pos</th>
                        <th>Verein</th>
                        <th className="num">Sp</th>
                        <th className="num">S</th>
                        <th className="num">U</th>
                        <th className="num">N</th>
                        <th className="num">Tore</th>
                        <th className="num hide-sm">Diff</th>
                        <th className="num">Pkt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeLeague.standings.map((row, idx) => {
                        const club = state.clubs[row.clubId];
                        if (!club) return null;
                        const isUser = club.id === userClub.id;
                        const diff = row.goalsFor - row.goalsAgainst;
                        return (
                          <tr
                            key={row.clubId}
                            className={`is-clickable ${getZoneClass(idx)} ${
                              isUser ? 'is-user-club' : ''
                            }`}
                            onClick={() => setInspectedClubId(club.id)}
                          >
                            <td className="tnum" style={{ fontWeight: 700 }}>
                              {idx + 1}
                            </td>
                            <td>
                              <div className="club-cell">
                                <ClubCrestFromClub club={club} size="xs" />
                                <div>
                                  <div className="club-cell__name">{club.name}</div>
                                  <div className="club-cell__town">{club.town}</div>
                                </div>
                              </div>
                            </td>
                            <td className="num tnum">{row.played}</td>
                            <td className="num tnum">{row.won}</td>
                            <td className="num tnum">{row.drawn}</td>
                            <td className="num tnum">{row.lost}</td>
                            <td className="num tnum">
                              {row.goalsFor}:{row.goalsAgainst}
                            </td>
                            <td className="num tnum hide-sm">
                              {diff > 0 ? `+${diff}` : diff}
                            </td>
                            <td className="num tnum" style={{ fontWeight: 800 }}>
                              {row.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="table-legend">
                  {activeLeague.promotionSpots > 0 && (
                    <span className="legend-item">
                      <span
                        className="legend-swatch"
                        style={{ background: 'var(--brand-accent)' }}
                      />
                      Aufstieg ({activeLeague.promotionSpots})
                    </span>
                  )}
                  {(activeLeague.promotionPlayoffSpots > 0 ||
                    activeLeague.relegationPlayoffSpots > 0) && (
                    <span className="legend-item">
                      <span
                        className="legend-swatch"
                        style={{ background: 'var(--accent-gold)' }}
                      />
                      Relegation
                    </span>
                  )}
                  {activeLeague.relegationSpots > 0 && (
                    <span className="legend-item">
                      <span
                        className="legend-swatch"
                        style={{ background: 'var(--accent-crimson)' }}
                      />
                      Abstieg ({activeLeague.relegationSpots})
                    </span>
                  )}
                  <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
                    Tipp: Verein anklicken für Kader &amp; Spielergespräche
                  </span>
                </div>
              </>
            ) : (
              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '6px 10px',
                    background: 'var(--bg-subtle)',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    disabled={clampedMatchday <= 1}
                    onClick={() => setFixtureMatchday(clampedMatchday - 1)}
                  >
                    <ChevronLeft size={14} />
                    Zurück
                  </button>
                  <span className="tnum" style={{ fontWeight: 700, fontSize: 13 }}>
                    {clampedMatchday}. Spieltag
                  </span>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    disabled={clampedMatchday >= maxLeagueMatchday}
                    onClick={() => setFixtureMatchday(clampedMatchday + 1)}
                  >
                    Weiter
                    <ChevronRight size={14} />
                  </button>
                </div>

                {matchdayFixtures.length === 0 ? (
                  <div className="empty-state">Keine Partien für diesen Spieltag.</div>
                ) : (
                  matchdayFixtures.map((f) => {
                    const home = state.clubs[f.homeClubId];
                    const away = state.clubs[f.awayClubId];
                    if (!home || !away) return null;
                    const involvesUser =
                      home.id === userClub.id || away.id === userClub.id;
                    return (
                      <div
                        key={f.id}
                        className={`fixture-row ${involvesUser ? 'is-user' : ''}`}
                      >
                        <div className="fixture-team fixture-team--home">
                          <span className="fixture-team__name">{home.name}</span>
                          <ClubCrestFromClub club={home} size="xs" />
                        </div>
                        <div className="fixture-score">
                          {f.played ? `${f.homeGoals} : ${f.awayGoals}` : '– : –'}
                        </div>
                        <div className="fixture-team">
                          <ClubCrestFromClub club={away} size="xs" />
                          <span className="fixture-team__name">{away.name}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </section>
        </>
      ) : (
        /* Cup View */
        <section className="card card--flush">
          <div
            className="card__header"
            style={{
              padding: '8px 12px',
              marginBottom: 0,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <h2 className="card__title" style={{ fontSize: 14 }}>
              <Award size={15} />
              {state.cup.name}
            </h2>
            <span className="pill pill--gold" style={{ fontSize: 11, padding: '1px 7px' }}>
              {state.cup.winnerClubId && state.clubs[state.cup.winnerClubId]
                ? `Sieger: ${state.clubs[state.cup.winnerClubId].shortName}`
                : state.cup.roundName}
            </span>
          </div>

          {state.cup.fixtures.length === 0 ? (
            <div className="empty-state">Noch keine Pokalpartien ausgelost.</div>
          ) : (
            state.cup.fixtures
              .slice()
              .reverse()
              .map((f) => {
                const home = state.clubs[f.homeClubId];
                const away = state.clubs[f.awayClubId];
                if (!home || !away) return null;
                const involvesUser = home.id === userClub.id || away.id === userClub.id;
                return (
                  <div
                    key={f.id}
                    className={`fixture-row ${involvesUser ? 'is-user' : ''}`}
                  >
                    <div className="fixture-team fixture-team--home">
                      <span className="fixture-team__name">{home.name}</span>
                      <ClubCrestFromClub club={home} size="xs" />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <div className="fixture-score">
                        {f.played ? `${f.homeGoals} : ${f.awayGoals}` : '– : –'}
                      </div>
                      {f.cupRoundName && (
                        <span style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                          {f.cupRoundName}
                        </span>
                      )}
                    </div>
                    <div className="fixture-team">
                      <ClubCrestFromClub club={away} size="xs" />
                      <span className="fixture-team__name">{away.name}</span>
                    </div>
                  </div>
                );
              })
          )}
        </section>
      )}

      {/* Club Detail Modal */}
      {inspectedClub && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setInspectedClubId(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-panel__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <ClubCrestFromClub club={inspectedClub} size="md" />
                <div>
                  <h3 style={{ fontSize: 18, fontWeight: 700 }}>{inspectedClub.name}</h3>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {inspectedClub.town} · {inspectedClub.stadiumName}
                    {inspectedLeague ? ` · ${inspectedLeague.name}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setInspectedClubId(null)}
                aria-label="Schließen"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-panel__body">
              <div className="grid-3">
                <div className="card card--compact" style={{ background: 'var(--bg-canvas)' }}>
                  <div className="stat-tile__label">Ø Stärke</div>
                  <div className="stat-tile__value tnum" style={{ fontSize: 17 }}>
                    {getClubAverageRating(inspectedClub).toFixed(1)}
                  </div>
                </div>
                <div className="card card--compact" style={{ background: 'var(--bg-canvas)' }}>
                  <div className="stat-tile__label">Teamstimmung</div>
                  <div className="stat-tile__value tnum" style={{ fontSize: 17 }}>
                    {inspectedClub.teamMood}/100 ({getMoodLabel(inspectedClub.teamMood).text})
                  </div>
                </div>
                <div className="card card--compact" style={{ background: 'var(--bg-canvas)' }}>
                  <div className="stat-tile__label">Sportplatz-Note</div>
                  <div className="stat-tile__value tnum" style={{ fontSize: 17 }}>
                    {getFacilityScore(inspectedClub.facilities).toFixed(1)} / 10
                  </div>
                </div>
              </div>

              <div className="table-wrap" style={{ border: '1px solid var(--border-subtle)', borderRadius: 10 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Pos</th>
                      <th>Spieler</th>
                      <th className="num">Alter</th>
                      <th className="num">Stärke</th>
                      <th>Rolle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspectedClub.players
                      .slice()
                      .sort((a, b) => b.rating - a.rating)
                      .map((p) => (
                        <tr key={p.id}>
                          <td>
                            <span className={getPositionClass(p.position)}>{p.position}</span>
                          </td>
                          <td style={{ fontWeight: 500 }}>{p.name}</td>
                          <td className="num tnum">{p.age}</td>
                          <td className="num">
                            <span className="rating-chip">{p.rating}</span>
                          </td>
                          <td>
                            <span className={getRoleClass(p.playingTimeRole)}>
                              {p.playingTimeRole}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="modal-panel__footer">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setInspectedClubId(null)}
              >
                Schließen
              </button>
              {inspectedClub.id !== userClub.id && (
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    const id = inspectedClub.id;
                    setInspectedClubId(null);
                    onJumpToRecruit(id);
                  }}
                >
                  <MessageSquare size={16} />
                  Mit Spielern sprechen
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
