import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  Dumbbell,
  HeartPulse,
  MessageCircle,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  GameState,
  MoodEvent,
  TrainingFocus,
  UserMatchReport,
  WeeklySummary,
} from '../engine/types';
import { PERSONALITY_META } from '../engine/amateurSystem';
import { ClubCrestFromClub } from './ClubCrest';
import { formatEuro } from './formatters';

export interface WeeklyReportModalProps {
  state: GameState;
  summaries: WeeklySummary[];
  isOpen: boolean;
  onClose: () => void;
}

type StepId = 'training' | 'matches' | 'events';

interface StepDef {
  id: StepId;
  label: string;
  count?: number;
}

const TRAINING_FOCUS_LABELS: Record<TrainingFocus, string> = {
  balanced: 'Ausgewogen',
  technique: 'Technik',
  fitness: 'Kondition',
  teamspirit: 'Teamgeist',
};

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
}: WeeklyReportModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  const userClub = state.clubs[state.userClubId];

  // Aggregate data across simulated weeks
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
    const newTrialists: { weekLabel: string; text: string }[] = [];
    const notes: { weekLabel: string; text: string }[] = [];

    for (const s of summaries) {
      totalMoodDelta += s.training.moodDelta;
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
      for (const tr of s.newTrialists) {
        newTrialists.push({ weekLabel: s.weekLabel, text: tr });
      }
      for (const note of s.notes) {
        notes.push({ weekLabel: s.weekLabel, text: note });
      }
    }

    const avgFormDelta =
      summaries.length > 0 ? Math.round(totalFormDelta / summaries.length) : 0;

    return {
      totalMoodDelta,
      avgFormDelta,
      developed,
      injuries,
      recovered,
      matches,
      moodEvents,
      transferArrivals,
      newTrialists,
      notes,
    };
  }, [summaries]);

  // Build steps dynamically — skip Matches if none played, skip Events if empty
  const steps = useMemo<StepDef[]>(() => {
    const list: StepDef[] = [{ id: 'training', label: 'Training & Kader' }];
    if (aggregated.matches.length > 0) {
      list.push({
        id: 'matches',
        label: 'Spiele',
        count: aggregated.matches.length,
      });
    }
    const eventsTotal =
      aggregated.moodEvents.length +
      aggregated.transferArrivals.length +
      aggregated.newTrialists.length +
      aggregated.notes.length;
    if (eventsTotal > 0) {
      list.push({
        id: 'events',
        label: 'Ereignisse & Transfers',
        count: eventsTotal,
      });
    }
    return list;
  }, [aggregated]);

  const safeStepIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeStepIndex];
  const isLastStep = safeStepIndex >= steps.length - 1;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || summaries.length === 0 || !currentStep) return null;

  const firstSummary = summaries[0];
  const lastSummary = summaries[summaries.length - 1];
  const headerRange =
    summaries.length === 1
      ? `${firstSummary.weekLabel} · ${firstSummary.phaseLabel}`
      : `${firstSummary.weekLabel} – ${lastSummary.weekLabel} (${summaries.length} Wochen)`;

  const activeFocus = lastSummary.training.focus;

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

        {/* Stepper Indicator */}
        {steps.length > 1 && (
          <div className="stepper-bar" role="tablist" aria-label="Bericht-Schritte">
            {steps.map((step, idx) => {
              const isActive = idx === safeStepIndex;
              const isDone = idx < safeStepIndex;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`stepper-pill ${isActive ? 'is-active' : ''} ${
                    isDone ? 'is-done' : ''
                  }`}
                  onClick={() => setStepIndex(idx)}
                >
                  <span className="stepper-pill__num tnum">{idx + 1}</span>
                  <span>{step.label}</span>
                  {step.count !== undefined && (
                    <span className="stepper-pill__count tnum">{step.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Step Body */}
        <div className="modal-panel__body stepper-modal__body">
          {/* STEP 1: TRAINING & KADER */}
          {currentStep.id === 'training' && (
            <div className="report-section">
              <div className="report-kpi-row">
                <div className="report-kpi">
                  <span className="report-kpi__label">
                    <Dumbbell size={13} /> Trainingsfokus
                  </span>
                  <strong className="report-kpi__value">
                    {TRAINING_FOCUS_LABELS[activeFocus]}
                  </strong>
                </div>

                <div className="report-kpi">
                  <span className="report-kpi__label">Stimmung Δ</span>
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
                    {formatSigned(aggregated.totalMoodDelta)}
                  </strong>
                  <span className="report-kpi__sub tnum">
                    Aktuell {userClub.teamMood}/100
                  </span>
                </div>

                <div className="report-kpi">
                  <span className="report-kpi__label">
                    <Activity size={13} /> Form Ø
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

              {/* Player Developments */}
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

              {/* New Injuries */}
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
                          {inj.weeks} {inj.weeks === 1 ? 'Wo.' : 'Wo.'} Ausfall
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recovered Players */}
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

              {aggregated.developed.length === 0 &&
                aggregated.injuries.length === 0 &&
                aggregated.recovered.length === 0 && (
                  <div className="report-quiet-note">
                    <CheckCircle2 size={16} />
                    <span>
                      Ruhige Trainingsphase — alle Spieler im Plan, keine neuen
                      Verletzungen.
                    </span>
                  </div>
                )}
            </div>
          )}

          {/* STEP 2: SPIELE */}
          {currentStep.id === 'matches' && (
            <div className="report-section">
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

          {/* STEP 3: EREIGNISSE & TRANSFERS */}
          {currentStep.id === 'events' && (
            <div className="report-section">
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
                        <span className="pill pill--green">Neu im Kader</span>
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

              {aggregated.moodEvents.length > 0 && (
                <div className="report-block">
                  <div className="report-block__title">
                    <MessageCircle size={15} />
                    <span>Kabinen- &amp; Spielertyp-Ereignisse</span>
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

              {aggregated.notes.length > 0 && (
                <div className="report-block">
                  <div className="report-block__title">
                    <Sparkles size={15} />
                    <span>Weitere Meldungen</span>
                  </div>
                  <div className="report-list">
                    {aggregated.notes.map((note, idx) => (
                      <div key={idx} className="report-list-item">
                        <span>{note.text}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer with Stepper Controls */}
        <div className="modal-panel__footer stepper-modal__footer">
          <div className="stepper-modal__footer-left">
            {safeStepIndex > 0 ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={16} />
                Zurück
              </button>
            ) : !isLastStep ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={onClose}
              >
                Überspringen
              </button>
            ) : (
              <span />
            )}
          </div>

          <div className="stepper-modal__footer-right">
            {isLastStep ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={onClose}
              >
                Zur nächsten Woche
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
              >
                Weiter
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
