import { useEffect, useMemo } from 'react';
import { useBodyScrollLock } from './useBodyScrollLock';
import {
  Activity,
  BatteryCharging,
  CheckCircle2,
  Dumbbell,
  HeartPulse,
  MessageCircle,
  Play,
  Sparkles,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  GameState,
  MoodEvent,
  PlayerDeparture,
  UserMatchReport,
  WeeklySummary,
} from '../engine/types';
import { PERSONALITY_META } from '../engine/amateurSystem';
import {
  TRAINING_FOCUS_CONFIG,
  getClubAverageStamina,
} from '../engine/simulation';
import { ClubCrestFromClub } from './ClubCrest';
import { formatEuro } from './formatters';

export interface WeeklyReportModalProps {
  state: GameState;
  summaries: WeeklySummary[];
  isOpen: boolean;
  onClose: () => void;
  onAdvanceNextWeek?: () => void;
}

function formatSigned(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

function formatSignedEuro(amount: number): string {
  const prefix = amount > 0 ? '+' : '';
  return `${prefix}${formatEuro(amount)}`;
}

export function WeeklyReportModal({
  state,
  summaries,
  isOpen,
  onClose,
  onAdvanceNextWeek,
}: WeeklyReportModalProps) {
  const userClub = state.clubs[state.userClubId];

  // Aggregate data across simulated weeks into a single scannable view
  const aggregated = useMemo(() => {
    let totalMoodDelta = 0;
    let totalFormDelta = 0;
    const developed: {
      weekLabel: string;
      playerId: string;
      playerName: string;
      oldRating: number;
      newRating: number;
      isWonderkid: boolean;
    }[] = [];
    const injuries: {
      weekLabel: string;
      playerId: string;
      playerName: string;
      injuryName: string;
      weeks: number;
    }[] = [];
    const recovered: { weekLabel: string; playerName: string }[] = [];
    const matches: { weekLabel: string; report: UserMatchReport }[] = [];
    const moodEvents: { weekLabel: string; event: MoodEvent }[] = [];
    const transferArrivals: { weekLabel: string; text: string }[] = [];
    const departures: { weekLabel: string; departure: PlayerDeparture }[] = [];
    const monthlyFinances: NonNullable<WeeklySummary['monthlyFinance']>[] = [];
    const newTrialists: { weekLabel: string; text: string }[] = [];
    const notes: { weekLabel: string; text: string }[] = [];

    const moodBreakdownMap = new Map<string, number>();

    for (const s of summaries) {
      const weekNetMood =
        typeof s.totalMoodDelta === 'number'
          ? s.totalMoodDelta
          : s.training.moodDelta +
            s.matchReports.reduce((acc, rep) => acc + rep.moodDelta, 0) +
            s.moodEvents.reduce((acc, ev) => acc + ev.moodDelta, 0);
      totalMoodDelta += weekNetMood;

      if (s.moodBreakdown && s.moodBreakdown.length > 0) {
        for (const item of s.moodBreakdown) {
          moodBreakdownMap.set(
            item.label,
            (moodBreakdownMap.get(item.label) ?? 0) + item.delta,
          );
        }
      } else {
        if (s.training.moodDelta !== 0) {
          moodBreakdownMap.set(
            'Training & Alltag',
            (moodBreakdownMap.get('Training & Alltag') ?? 0) + s.training.moodDelta,
          );
        }
        for (const rep of s.matchReports) {
          if (rep.moodDelta !== 0) {
            const label = rep.isCup ? 'Pokalspiel' : rep.isFriendly ? 'Testspiel' : 'Ligaspiel';
            moodBreakdownMap.set(label, (moodBreakdownMap.get(label) ?? 0) + rep.moodDelta);
          }
        }
        for (const ev of s.moodEvents) {
          if (ev.moodDelta !== 0) {
            moodBreakdownMap.set(
              'Kabinen-Ereignis',
              (moodBreakdownMap.get('Kabinen-Ereignis') ?? 0) + ev.moodDelta,
            );
          }
        }
      }

      totalFormDelta += s.training.formAvgDelta;
      for (const dev of s.training.developedPlayers) {
        developed.push({ weekLabel: s.weekLabel, ...dev });
      }
      for (const inj of s.training.injuries) {
        injuries.push({ weekLabel: s.weekLabel, ...inj });
      }
      for (const rec of s.training.recoveredPlayers) {
        recovered.push({ weekLabel: s.weekLabel, playerName: rec });
      }
      for (const rep of s.matchReports) {
        matches.push({ weekLabel: s.weekLabel, report: rep });
      }
      for (const ev of s.moodEvents) {
        moodEvents.push({ weekLabel: s.weekLabel, event: ev });
      }
      for (const arr of s.transferArrivals) {
        transferArrivals.push({ weekLabel: s.weekLabel, text: arr });
      }
      for (const dep of s.departures ?? []) {
        departures.push({ weekLabel: s.weekLabel, departure: dep });
      }
      if (s.monthlyFinance) {
        monthlyFinances.push(s.monthlyFinance);
      }
      for (const tr of s.newTrialists) {
        newTrialists.push({ weekLabel: s.weekLabel, text: tr });
      }
      for (const note of s.notes) {
        notes.push({ weekLabel: s.weekLabel, text: note });
      }
    }

    const moodBreakdown = Array.from(moodBreakdownMap.entries())
      .filter(([, delta]) => delta !== 0)
      .map(([label, delta]) => ({ label, delta }));

    const avgFormDelta =
      summaries.length > 0 ? Math.round(totalFormDelta / summaries.length) : 0;

    return {
      totalMoodDelta,
      moodBreakdown,
      avgFormDelta,
      developed,
      injuries,
      recovered,
      matches,
      moodEvents,
      transferArrivals,
      departures,
      monthlyFinances,
      newTrialists,
      notes,
    };
  }, [summaries]);

  useBodyScrollLock(isOpen && summaries.length > 0);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || summaries.length === 0) return null;

  const firstSummary = summaries[0];
  const lastSummary = summaries[summaries.length - 1];
  const headerRange =
    summaries.length === 1
      ? `${firstSummary.weekLabel} · ${firstSummary.phaseLabel}`
      : `${firstSummary.weekLabel} – ${lastSummary.weekLabel} (${summaries.length} Wochen)`;

  const activeFocus = lastSummary.training.focus;
  const focusLabel = TRAINING_FOCUS_CONFIG[activeFocus]?.label ?? activeFocus;
  const currentAvgStamina = getClubAverageStamina(userClub);
  const staminaColor =
    currentAvgStamina >= 75
      ? 'var(--brand-accent)'
      : currentAvgStamina >= 55
        ? 'var(--accent-gold)'
        : 'var(--accent-crimson)';

  const hasAnyHighlights =
    aggregated.matches.length > 0 ||
    aggregated.departures.length > 0 ||
    aggregated.developed.length > 0 ||
    aggregated.injuries.length > 0 ||
    aggregated.recovered.length > 0 ||
    aggregated.transferArrivals.length > 0 ||
    aggregated.newTrialists.length > 0 ||
    aggregated.moodEvents.length > 0 ||
    aggregated.notes.length > 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="weekly-report-title"
      onClick={onClose}
    >
      <div
        className="modal-panel stepper-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-panel__header">
          <div>
            <h2 id="weekly-report-title" className="card__title">
              Wochenbericht
            </h2>
            <p className="card__subtitle tnum">{headerRange}</p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onClose}
            aria-label="Bericht schließen"
          >
            <X size={18} />
          </button>
        </div>

        {/* Single-Page Scannable Body */}
        <div className="modal-panel__body stepper-modal__body">
          <div className="report-section">
            {/* 1. Matches (shown first when played) */}
            {aggregated.matches.length > 0 && (
              <div className="report-block">
                {aggregated.matches.map(({ weekLabel, report }, idx) => {
                  const home = state.clubs[report.homeClubId];
                  const away = state.clubs[report.awayClubId];
                  if (!home || !away) return null;
                  const isUserHome = report.homeClubId === userClub.id;
                  const userGoals = isUserHome ? report.homeGoals : report.awayGoals;
                  const oppGoals = isUserHome ? report.awayGoals : report.homeGoals;
                  const outcome =
                    userGoals > oppGoals
                      ? { label: 'Sieg', cls: 'pill--green' }
                      : userGoals < oppGoals
                        ? { label: 'Niederlage', cls: 'pill--crimson' }
                        : { label: 'Remis', cls: 'pill--gold' };

                  return (
                    <article
                      key={`${report.fixtureId}-${idx}`}
                      className="report-match-card"
                    >
                      <div className="report-match-card__head">
                        <div className="report-match-card__comp">
                          <Trophy size={14} />
                          <span>{report.competitionName}</span>
                          {summaries.length > 1 && (
                            <span className="report-match-card__week tnum">
                              · {weekLabel}
                            </span>
                          )}
                        </div>
                        <span className={`pill ${outcome.cls}`}>{outcome.label}</span>
                      </div>

                      <div className="report-match-scoreline">
                        <div className="report-match-team report-match-team--home">
                          <span
                            className={
                              home.id === userClub.id ? 'report-match-team__user' : ''
                            }
                          >
                            {home.name}
                          </span>
                          <ClubCrestFromClub club={home} size="xs" />
                        </div>
                        <div className="report-match-digits tnum">
                          {report.homeGoals} : {report.awayGoals}
                        </div>
                        <div className="report-match-team report-match-team--away">
                          <ClubCrestFromClub club={away} size="xs" />
                          <span
                            className={
                              away.id === userClub.id ? 'report-match-team__user' : ''
                            }
                          >
                            {away.name}
                          </span>
                        </div>
                      </div>

                      {report.events.length > 0 && (
                        <div className="match-events-list report-match-events">
                          {report.events.map((ev, evIdx) => {
                            const clubShort = state.clubs[ev.clubId]?.shortName ?? '';
                            return (
                              <span
                                key={`${ev.minute}-${ev.playerName}-${evIdx}`}
                                className="match-event-chip"
                              >
                                <span className="match-event-chip__min">
                                  {ev.minute}&apos;
                                </span>
                                {ev.type === 'goal' ? (
                                  <span aria-label="Tor">⚽</span>
                                ) : ev.type === 'yellow' ? (
                                  <span
                                    className="match-event-chip__card match-event-chip__card--yellow"
                                    aria-label="Gelbe Karte"
                                  />
                                ) : (
                                  <span
                                    className="match-event-chip__card match-event-chip__card--red"
                                    aria-label="Rote Karte"
                                  />
                                )}
                                <strong>{ev.playerName}</strong>
                                {clubShort && (
                                  <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                                    [{clubShort}]
                                  </span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      <div className="report-match-meta tnum">
                        <span>Zuschauer: {report.attendance.toLocaleString('de-DE')}</span>
                        <span>·</span>
                        <span
                          style={{
                            color:
                              report.netIncome > 0
                                ? 'var(--brand-accent)'
                                : report.netIncome < 0
                                  ? 'var(--accent-crimson)'
                                  : 'var(--text-secondary)',
                          }}
                        >
                          Kasse: {formatSignedEuro(report.netIncome)}
                        </span>
                        <span>·</span>
                        <span>Stimmung: {formatSigned(report.moodDelta)}</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* 2. Compact Training & Fitness KPIs */}
            <div className="report-kpi-row" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
              <div className="report-kpi">
                <span className="report-kpi__label">
                  <Dumbbell size={12} /> Fokus
                </span>
                <strong className="report-kpi__value" style={{ fontSize: 14 }}>
                  {focusLabel}
                </strong>
              </div>

              <div className="report-kpi">
                <span className="report-kpi__label">
                  <BatteryCharging size={12} /> Frische Ø
                </span>
                <strong
                  className="report-kpi__value tnum"
                  style={{ color: staminaColor }}
                >
                  {currentAvgStamina}%
                </strong>
              </div>

              <div className="report-kpi">
                <span className="report-kpi__label">Stimmung</span>
                <strong
                  className="report-kpi__value tnum"
                  style={{
                    color:
                      aggregated.totalMoodDelta > 0
                        ? 'var(--brand-accent)'
                        : aggregated.totalMoodDelta < 0
                          ? 'var(--accent-crimson)'
                          : 'var(--text-primary)',
                  }}
                >
                  {userClub.teamMood}
                  <span style={{ fontSize: 11, fontWeight: 500, marginLeft: 3 }}>
                    ({formatSigned(aggregated.totalMoodDelta)})
                  </span>
                </strong>
              </div>

              <div className="report-kpi">
                <span className="report-kpi__label">
                  <Activity size={12} /> Form Δ
                </span>
                <strong
                  className="report-kpi__value tnum"
                  style={{
                    color:
                      aggregated.avgFormDelta > 0
                        ? 'var(--brand-accent)'
                        : aggregated.avgFormDelta < 0
                          ? 'var(--accent-crimson)'
                          : 'var(--text-primary)',
                  }}
                >
                  {formatSigned(aggregated.avgFormDelta)}
                </strong>
              </div>
            </div>

            {aggregated.moodBreakdown.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '4px 8px',
                  fontSize: 11.5,
                  color: 'var(--text-secondary)',
                  padding: '6px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                }}
                className="tnum"
              >
                <strong style={{ color: 'var(--text-primary)' }}>Stimmungs-Bilanz:</strong>
                {aggregated.moodBreakdown.map((item, idx) => (
                  <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {idx > 0 && <span style={{ opacity: 0.45 }}>·</span>}
                    <span>{item.label}</span>
                    <strong
                      style={{
                        color:
                          item.delta > 0
                            ? 'var(--brand-accent)'
                            : item.delta < 0
                              ? 'var(--accent-crimson)'
                              : 'var(--text-primary)',
                      }}
                    >
                      {formatSigned(item.delta)}
                    </strong>
                  </span>
                ))}
                <span style={{ opacity: 0.45 }}>=</span>
                <strong
                  style={{
                    color:
                      aggregated.totalMoodDelta > 0
                        ? 'var(--brand-accent)'
                        : aggregated.totalMoodDelta < 0
                          ? 'var(--accent-crimson)'
                          : 'var(--text-primary)',
                  }}
                >
                  Gesamt {formatSigned(aggregated.totalMoodDelta)}
                </strong>
              </div>
            )}

            {/* 2b. Compact Monthly Finance Settlement (every 4 weeks) */}
            {aggregated.monthlyFinances.length > 0 && (
              <div className="report-list">
                {aggregated.monthlyFinances.map((mf, idx) => (
                  <div key={`mf-${mf.week}-${idx}`} className="report-list-item">
                    <div className="report-list-item__main">
                      <strong>Monatsabrechnung</strong>
                      <span className="report-list-item__sub tnum">
                        Mitglieder: {mf.memberCount.toLocaleString('de-DE')} (
                        {formatSigned(mf.memberDelta)}) · Einnahmen{' '}
                        {formatEuro(mf.totalIncome)} − Kosten{' '}
                        {formatEuro(mf.totalExpenses)}
                      </span>
                    </div>
                    <span
                      className={`pill tnum ${
                        mf.netMonthly >= 0 ? 'pill--green' : 'pill--crimson'
                      }`}
                    >
                      {formatSignedEuro(mf.netMonthly)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* 3. Departures (Senior & Youth) */}
            {aggregated.departures.length > 0 && (
              <div className="report-block">
                <div className="report-block__title report-block__title--danger">
                  <UserMinus size={15} />
                  <span>Abgänge ({aggregated.departures.length})</span>
                </div>
                <div className="report-list">
                  {aggregated.departures.map(({ departure: dep }, idx) => (
                    <div
                      key={`${dep.playerId}-${idx}`}
                      className="report-list-item report-list-item--danger"
                    >
                      <div className="report-list-item__main">
                        <strong>
                          {dep.playerName}
                          {dep.isYouth && dep.ageGroup ? ` (${dep.ageGroup})` : ''}
                        </strong>
                        <span className="report-list-item__sub">
                          → {dep.destinationClubName} · {dep.reason}
                        </span>
                      </div>
                      <span className="pill pill--crimson tnum">
                        {dep.position} · {dep.rating}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 4. Player Developments */}
            {aggregated.developed.length > 0 && (
              <div className="report-block">
                <div className="report-block__title">
                  <Sparkles size={15} />
                  <span>Spielerentwicklung ({aggregated.developed.length})</span>
                </div>
                <div className="report-list">
                  {aggregated.developed.map((dev, idx) => (
                    <div
                      key={`${dev.playerId}-${idx}`}
                      className={`report-list-item ${
                        dev.isWonderkid ? 'report-list-item--wonderkid' : ''
                      }`}
                    >
                      <div className="report-list-item__main">
                        <strong>{dev.playerName}</strong>
                        {dev.isWonderkid && (
                          <span className="wonderkid-badge">
                            <Sparkles size={11} />
                            Wunderkind
                          </span>
                        )}
                      </div>
                      <div className="report-list-item__right tnum">
                        <span className="pill pill--green">
                          {dev.oldRating} → {dev.newRating} (+
                          {dev.newRating - dev.oldRating})
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 5. Injuries & Recoveries */}
            {aggregated.injuries.length > 0 && (
              <div className="report-block">
                <div className="report-block__title report-block__title--danger">
                  <HeartPulse size={15} />
                  <span>Neue Verletzungen ({aggregated.injuries.length})</span>
                </div>
                <div className="report-list">
                  {aggregated.injuries.map((inj, idx) => (
                    <div
                      key={`${inj.playerId}-${idx}`}
                      className="report-list-item report-list-item--danger"
                    >
                      <div className="report-list-item__main">
                        <strong>{inj.playerName}</strong>
                        <span className="report-list-item__sub">
                          {inj.injuryName}
                        </span>
                      </div>
                      <span className="injury-badge tnum">
                        {inj.weeks} Wo. Ausfall
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {aggregated.recovered.length > 0 && (
              <div className="report-block">
                <div className="report-block__title report-block__title--success">
                  <CheckCircle2 size={15} />
                  <span>Wieder fit ({aggregated.recovered.length})</span>
                </div>
                <div className="report-chips-wrap">
                  {aggregated.recovered.map((rec, idx) => (
                    <span key={`${rec.playerName}-${idx}`} className="pill pill--green">
                      ✓ {rec.playerName}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 6. Transfers & Trialists */}
            {aggregated.transferArrivals.length > 0 && (
              <div className="report-block">
                <div className="report-block__title report-block__title--success">
                  <UserCheck size={15} />
                  <span>Neuzugänge (Vorverträge)</span>
                </div>
                <div className="report-list">
                  {aggregated.transferArrivals.map((item, idx) => (
                    <div key={idx} className="report-list-item">
                      <span>{item.text}</span>
                      <span className="pill pill--green">Neu</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {aggregated.newTrialists.length > 0 && (
              <div className="report-block">
                <div className="report-block__title">
                  <UserPlus size={15} />
                  <span>Neue Probespieler</span>
                </div>
                <div className="report-list">
                  {aggregated.newTrialists.map((item, idx) => (
                    <div key={idx} className="report-list-item">
                      <span>{item.text}</span>
                      <span className="pill pill--gold">Probetraining</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 7. Mood Events */}
            {aggregated.moodEvents.length > 0 && (
              <div className="report-block">
                <div className="report-block__title">
                  <MessageCircle size={15} />
                  <span>Kabinen-Ereignisse</span>
                </div>
                <div className="report-events-stack">
                  {aggregated.moodEvents.map(({ event: ev }) => {
                    const evMeta = PERSONALITY_META[ev.personality];
                    return (
                      <article
                        key={ev.id}
                        className={`mood-event-card mood-event-card--compact ${
                          ev.moodDelta < 0
                            ? 'mood-event-card--negative'
                            : ev.moodDelta === 0
                              ? 'mood-event-card--neutral'
                              : ''
                        }`}
                      >
                        <div className="mood-event-card__top">
                          <div className="mood-event-card__who">
                            <strong>{ev.playerName}</strong>
                            {evMeta && (
                              <span
                                className={`personality-badge personality-badge--${evMeta.moodTone}`}
                              >
                                {evMeta.label}
                              </span>
                            )}
                          </div>
                          <span
                            className={`pill tnum ${
                              ev.moodDelta > 0
                                ? 'pill--green'
                                : ev.moodDelta < 0
                                  ? 'pill--crimson'
                                  : 'pill--gold'
                            }`}
                          >
                            Stimmung {formatSigned(ev.moodDelta)}
                          </span>
                        </div>
                        <div className="mood-event-card__title">{ev.title}</div>
                        <p className="mood-event-card__body">{ev.description}</p>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 8. Notes */}
            {aggregated.notes.length > 0 && (
              <div className="report-block">
                <div className="report-list">
                  {aggregated.notes.map((note, idx) => (
                    <div key={idx} className="report-list-item">
                      <span>{note.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!hasAnyHighlights && (
              <div className="report-quiet-note">
                <CheckCircle2 size={16} />
                <span>
                  Ruhige Trainingsphase — alle Spieler im Plan, keine besonderen
                  Vorkommnisse.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Fast 1-Click Footer */}
        <div className="modal-panel__footer stepper-modal__footer">
          <div className="stepper-modal__footer-left">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onClose}
            >
              Schließen
            </button>
          </div>

          <div className="stepper-modal__footer-right">
            {onAdvanceNextWeek && state.phase !== 'season_end' ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={onAdvanceNextWeek}
              >
                <Play size={15} />
                Nächste Woche
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                onClick={onClose}
              >
                Verstanden
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
