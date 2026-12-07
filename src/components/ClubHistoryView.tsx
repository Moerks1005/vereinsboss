import { useMemo, useState } from 'react';
import { Award, Calendar, Flame, History, Medal, Star, Trophy, Users } from 'lucide-react';
import type { AllTimePlayerRecord, GameState } from '../engine/types';
import { ensureClubRecords } from '../engine/history';
import { getPositionClass } from './formatters';

interface ClubHistoryViewProps {
  state: GameState;
}

type LeaderboardMetric = 'appearances' | 'goals' | 'assists' | 'seasonsAtClub';

export function ClubHistoryView({ state }: ClubHistoryViewProps) {
  const [metric, setMetric] = useState<LeaderboardMetric>('appearances');
  const records = useMemo(() => ensureClubRecords(structuredClone(state)), [state]);

  const allPlayerRecords = useMemo(
    () => Object.values(records.playerStats ?? {}),
    [records.playerStats],
  );

  const topPlayers = useMemo(() => {
    const filtered = allPlayerRecords.filter((r) => {
      if (metric === 'goals') return r.goals > 0;
      if (metric === 'assists') return r.assists > 0;
      if (metric === 'appearances') return r.appearances > 0;
      return true;
    });
    return filtered
      .slice()
      .sort((a, b) => {
        if (b[metric] !== a[metric]) return b[metric] - a[metric];
        if (b.appearances !== a.appearances) return b.appearances - a.appearances;
        return b.goals - a.goals;
      })
      .slice(0, 8);
  }, [allPlayerRecords, metric]);

  const winRate =
    records.totalMatches > 0
      ? Math.round((records.totalWins / records.totalMatches) * 100)
      : 0;

  const metricLabel: Record<LeaderboardMetric, string> = {
    appearances: 'Einsätze',
    goals: 'Tore',
    assists: 'Vorlagen',
    seasonsAtClub: 'Saisons im Verein',
  };

  const renderMetricValue = (rec: AllTimePlayerRecord) => {
    if (metric === 'appearances') return `${rec.appearances} Sp.`;
    if (metric === 'goals') return `${rec.goals} Tore`;
    if (metric === 'assists') return `${rec.assists} Vorl.`;
    return `${rec.seasonsAtClub} ${rec.seasonsAtClub === 1 ? 'Saison' : 'Saisons'}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* 1. Vereins-Meilensteine & Rekorde */}
      <section className="card" style={{ padding: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <h2 className="card__title" style={{ fontSize: 15, margin: 0 }}>
            <Trophy size={15} />
            Vereinsrekorde &amp; Meilensteine
          </h2>
          <span className="pill pill--green tnum" style={{ fontSize: 11 }}>
            Saison {state.season}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Höchste Spielklasse</div>
            <div style={{ fontWeight: 700, fontSize: 13, marginTop: 2 }}>{records.bestLeagueName}</div>
            <div style={{ fontSize: 11, color: 'var(--brand-accent)' }}>Tier {records.bestLeagueTier}</div>
          </div>

          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Titel &amp; Aufstiege</div>
            <div className="tnum" style={{ fontWeight: 700, fontSize: 13, marginTop: 2 }}>
              {records.promotions} Aufstiege · {records.championships} Meister
            </div>
            <div className="tnum" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {records.cupTitles} Pokalsiege · {records.relegations} Abstiege
            </div>
          </div>

          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ewige Bilanz ({records.totalMatches} Sp.)</div>
            <div className="tnum" style={{ fontWeight: 700, fontSize: 13, marginTop: 2 }}>
              {records.totalWins}S · {records.totalDraws}U · {records.totalLosses}N
            </div>
            <div className="tnum" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {records.totalGoalsFor}:{records.totalGoalsAgainst} Tore ({winRate}% Siege)
            </div>
          </div>

          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-canvas)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Längste Serien</div>
            <div className="tnum" style={{ fontWeight: 700, fontSize: 13, marginTop: 2 }}>
              <Flame size={12} style={{ verticalAlign: -1, marginRight: 3, color: 'var(--accent-gold)' }} />
              {records.longestWinStreak} Siege in Folge
            </div>
            <div className="tnum" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {records.longestUnbeatenStreak} Spiele ungeschlagen
            </div>
          </div>
        </div>

        {/* Special Match & Season Records */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 8,
            fontSize: 12,
          }}
        >
          <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Höchster Pflichtspielsieg</div>
            {records.highestWin ? (
              <div style={{ fontWeight: 600, marginTop: 2 }}>
                <span className="tnum" style={{ color: 'var(--brand-accent)' }}>{records.highestWin.score}</span>{' '}
                vs. {records.highestWin.opponent}{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                  (S{records.highestWin.season})
                </span>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>Noch kein Sieg</div>
            )}
          </div>

          <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Zuschauerrekord (Heim)</div>
            {records.highestAttendance ? (
              <div style={{ fontWeight: 600, marginTop: 2 }}>
                <span className="tnum" style={{ color: 'var(--brand-accent)' }}>
                  {records.highestAttendance.attendance.toLocaleString('de-DE')}
                </span>{' '}
                vs. {records.highestAttendance.opponent}{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                  (S{records.highestAttendance.season})
                </span>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>Noch kein Heimspiel</div>
            )}
          </div>

          <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Torjäger-Rekord (1 Saison)</div>
            {records.mostGoalsInSeason ? (
              <div style={{ fontWeight: 600, marginTop: 2 }}>
                {records.mostGoalsInSeason.playerName}:{' '}
                <span className="tnum" style={{ color: 'var(--brand-accent)' }}>
                  {records.mostGoalsInSeason.goals} Tore
                </span>{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                  (S{records.mostGoalsInSeason.season}, {records.mostGoalsInSeason.leagueName})
                </span>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>Nach erster Saison</div>
            )}
          </div>

          <div style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
            <div style={{ color: 'var(--text-muted)', fontSize: 11 }}>Vorlagen-Rekord (1 Saison)</div>
            {records.mostAssistsInSeason ? (
              <div style={{ fontWeight: 600, marginTop: 2 }}>
                {records.mostAssistsInSeason.playerName}:{' '}
                <span className="tnum" style={{ color: 'var(--brand-accent)' }}>
                  {records.mostAssistsInSeason.assists} Vorl.
                </span>{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                  (S{records.mostAssistsInSeason.season}, {records.mostAssistsInSeason.leagueName})
                </span>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>Nach erster Saison</div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Ewige Spieler-Bestenlisten */}
      <section className="card card--flush">
        <div
          className="card__header"
          style={{
            padding: '10px 12px',
            marginBottom: 0,
            borderBottom: '1px solid var(--border-subtle)',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <h2 className="card__title" style={{ fontSize: 14.5, margin: 0 }}>
            <Medal size={15} />
            Ewige Spieler-Rekorde
          </h2>

          <div className="segmented" role="tablist" aria-label="Rekord-Kategorie">
            {(
              [
                { id: 'appearances', label: 'Einsätze', icon: Users },
                { id: 'goals', label: 'Tore', icon: Award },
                { id: 'assists', label: 'Vorlagen', icon: Star },
                { id: 'seasonsAtClub', label: 'Treue', icon: Calendar },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={metric === tab.id}
                className={`segmented__btn ${metric === tab.id ? 'is-active' : ''}`}
                style={{ padding: '4px 8px', fontSize: 11.5 }}
                onClick={() => setMetric(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {topPlayers.length === 0 ? (
          <div className="empty-state" style={{ padding: '14px', fontSize: 12.5 }}>
            Noch keine Daten für {metricLabel[metric]} vorhanden – spiele die ersten Pflichtspiele!
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}>#</th>
                  <th>Spieler</th>
                  <th className="num">{metricLabel[metric]}</th>
                  <th className="num hide-sm">Sp. / T / V</th>
                  <th className="num hide-sm">Zeitraum</th>
                </tr>
              </thead>
              <tbody>
                {topPlayers.map((rec, idx) => (
                  <tr key={rec.playerId}>
                    <td className="tnum" style={{ fontWeight: 700, color: idx === 0 ? 'var(--accent-gold)' : 'var(--text-muted)' }}>
                      {idx + 1}.
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className={getPositionClass(rec.position)}>{rec.position}</span>
                        <span style={{ fontWeight: 600 }}>{rec.name}</span>
                        {rec.isActive ? (
                          <span className="pill pill--green" style={{ fontSize: 10, padding: '0px 5px' }}>
                            Aktiv
                          </span>
                        ) : (
                          <span className="pill pill--neutral" style={{ fontSize: 10, padding: '0px 5px' }}>
                            Ehem.
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="num tnum" style={{ fontWeight: 700, color: 'var(--brand-accent)' }}>
                      {renderMetricValue(rec)}
                    </td>
                    <td className="num tnum hide-sm" style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                      {rec.appearances} / {rec.goals} / {rec.assists}
                    </td>
                    <td className="num tnum hide-sm" style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                      S{rec.joinedSeason}–S{rec.lastSeason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 3. Saison-Chronik */}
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
            <History size={15} />
            Saison-Chronik
          </h2>
          <span className="pill pill--neutral tnum" style={{ fontSize: 11 }}>
            {state.history.length} {state.history.length === 1 ? 'Saison' : 'Saisons'}
          </span>
        </div>

        {state.history.length === 0 ? (
          <div className="empty-state" style={{ padding: '14px', fontSize: 12.5 }}>
            Noch keine abgeschlossene Saison – deine erste Saisonbilanz erscheint nach Saisonende.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Saison</th>
                  <th>Liga</th>
                  <th className="num">Pl.</th>
                  <th className="num">Pkt</th>
                  <th>Ergebnis</th>
                  <th className="hide-sm">Pokal</th>
                </tr>
              </thead>
              <tbody>
                {state.history
                  .slice()
                  .reverse()
                  .map((h) => (
                    <tr key={h.season}>
                      <td className="tnum" style={{ fontWeight: 600 }}>
                        S{h.season}
                      </td>
                      <td>{h.leagueName}</td>
                      <td className="num tnum">{h.finalPosition}.</td>
                      <td className="num tnum">{h.points}</td>
                      <td>
                        {h.promoted ? (
                          <span className="pill pill--green">Aufstieg</span>
                        ) : h.relegated ? (
                          <span className="pill pill--crimson">Abstieg</span>
                        ) : (
                          <span className="pill pill--neutral">Klassenerhalt</span>
                        )}
                      </td>
                      <td className="hide-sm">{h.cupResult}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
