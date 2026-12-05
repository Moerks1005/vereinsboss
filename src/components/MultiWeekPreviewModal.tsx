import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  FastForward,
  Shield,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { GameState, UpcomingWeekEvent } from '../engine/types';
import {
  TOTAL_SEASON_WEEKS,
  getTransferWindowStatus,
  getWeekInfo,
} from '../engine/calendar';
import { getUpcomingWeekEvents } from '../engine/simulation';

export interface MultiWeekPreviewModalProps {
  state: GameState;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (weeks: number) => void;
}

const EVENT_TYPE_META: Record<
  UpcomingWeekEvent['type'],
  { label: string; pillClass: string }
> = {
  league: { label: 'Liga', pillClass: 'pill--green' },
  cup: { label: 'Pokal', pillClass: 'pill--gold' },
  friendly: { label: 'Testspiel', pillClass: 'pill--neutral' },
  transfer_open: { label: 'Wechselperiode', pillClass: 'pill--green' },
  transfer_close: { label: 'Fristende', pillClass: 'pill--crimson' },
  break: { label: 'Training', pillClass: 'pill--neutral' },
};

export function MultiWeekPreviewModal({
  state,
  isOpen,
  onClose,
  onConfirm,
}: MultiWeekPreviewModalProps) {
  const remainingWeeks = Math.max(1, TOTAL_SEASON_WEEKS - state.currentWeek + 1);
  const [selectedWeeks, setSelectedWeeks] = useState<number>(() =>
    Math.min(4, remainingWeeks),
  );
  const [showBreakWeeks, setShowBreakWeeks] = useState(false);

  // Keep selectedWeeks within bounds if currentWeek changes
  const effectiveWeeks = Math.max(1, Math.min(selectedWeeks, remainingWeeks));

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

  // All events until end of season (for computing smart presets)
  const seasonEvents = useMemo(() => {
    if (!isOpen) return [];
    return getUpcomingWeekEvents(state, remainingWeeks);
  }, [isOpen, state, remainingWeeks]);

  // Weeks until next competitive match (league or cup)
  const weeksUntilNextMatch = useMemo(() => {
    const nextMatch = seasonEvents.find(
      (ev) => ev.type === 'league' || ev.type === 'cup',
    );
    if (!nextMatch) return null;
    const diff = nextMatch.week - state.currentWeek + 1;
    return diff >= 1 && diff <= remainingWeeks ? diff : null;
  }, [seasonEvents, state.currentWeek, remainingWeeks]);

  // Weeks until next transfer window open (or end of current if open)
  const transferPreset = useMemo(() => {
    const tw = getTransferWindowStatus(state.currentWeek);
    if (!tw.isOpen && tw.weeksUntilNext > 0 && tw.weeksUntilNext < remainingWeeks) {
      return {
        label: `Bis ${tw.nextWindowId === 'winter' ? 'Winterfenster' : 'Sommerfenster'}`,
        weeks: tw.weeksUntilNext,
      };
    }
    return null;
  }, [state.currentWeek, remainingWeeks]);

  const previewEvents = useMemo(() => {
    if (!isOpen) return [];
    return getUpcomingWeekEvents(state, effectiveWeeks);
  }, [isOpen, state, effectiveWeeks]);

  const importantEvents = useMemo(
    () => previewEvents.filter((ev) => ev.type !== 'break'),
    [previewEvents],
  );

  const visibleEvents = showBreakWeeks ? previewEvents : importantEvents;

  const summaryCounts = useMemo(() => {
    let league = 0;
    let cup = 0;
    let friendly = 0;
    let transferChanges = 0;
    for (const ev of previewEvents) {
      if (ev.type === 'league') league += 1;
      else if (ev.type === 'cup') cup += 1;
      else if (ev.type === 'friendly') friendly += 1;
      else if (ev.type === 'transfer_open' || ev.type === 'transfer_close') {
        transferChanges += 1;
      }
    }
    return { league, cup, friendly, transferChanges };
  }, [previewEvents]);

  if (!isOpen) return null;

  const startInfo = getWeekInfo(state.season, state.currentWeek);
  const endWeek = Math.min(TOTAL_SEASON_WEEKS, state.currentWeek + effectiveWeeks - 1);
  const endInfo = getWeekInfo(state.season, endWeek);

  const presets: { label: string; weeks: number }[] = [
    { label: '2 Wochen', weeks: Math.min(2, remainingWeeks) },
    { label: '4 Wochen', weeks: Math.min(4, remainingWeeks) },
    { label: '8 Wochen', weeks: Math.min(8, remainingWeeks) },
  ];

  // Deduplicate numeric presets if near season end
  const uniqueNumericPresets = presets.filter(
    (p, idx, arr) => p.weeks >= 1 && arr.findIndex((x) => x.weeks === p.weeks) === idx,
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="multi-week-preview-title"
      onClick={onClose}
    >
      <div
        className="modal-panel preview-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-panel__header">
          <div>
            <h2 id="multi-week-preview-title" className="card__title">
              <FastForward size={18} />
              Mehrere Wochen simulieren
            </h2>
            <p className="card__subtitle tnum">
              {startInfo.weekLabel} → {endInfo.weekLabel} ({effectiveWeeks}{' '}
              {effectiveWeeks === 1 ? 'Woche' : 'Wochen'})
            </p>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onClose}
            aria-label="Schließen"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-panel__body">
          {/* Duration Presets */}
          <div className="preview-modal__presets">
            {uniqueNumericPresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`preview-preset-btn ${
                  effectiveWeeks === preset.weeks ? 'is-active' : ''
                }`}
                onClick={() => setSelectedWeeks(preset.weeks)}
              >
                {preset.label}
              </button>
            ))}

            {weeksUntilNextMatch !== null && (
              <button
                type="button"
                className={`preview-preset-btn ${
                  effectiveWeeks === weeksUntilNextMatch ? 'is-active' : ''
                }`}
                onClick={() => setSelectedWeeks(weeksUntilNextMatch)}
              >
                Bis nächstes Pflichtspiel ({weeksUntilNextMatch} Wo.)
              </button>
            )}

            {transferPreset && (
              <button
                type="button"
                className={`preview-preset-btn ${
                  effectiveWeeks === transferPreset.weeks ? 'is-active' : ''
                }`}
                onClick={() => setSelectedWeeks(transferPreset.weeks)}
              >
                {transferPreset.label} ({transferPreset.weeks} Wo.)
              </button>
            )}
          </div>

          {/* Summary Chips */}
          <div className="preview-modal__summary">
            <span className="preview-summary-chip tnum">
              <Shield size={13} />
              <strong>{summaryCounts.league}</strong> Liga
            </span>
            <span className="preview-summary-chip tnum">
              <Trophy size={13} />
              <strong>{summaryCounts.cup}</strong> Pokal
            </span>
            <span className="preview-summary-chip tnum">
              <Calendar size={13} />
              <strong>{summaryCounts.friendly}</strong> Testspiele
            </span>
            {summaryCounts.transferChanges > 0 && (
              <span className="preview-summary-chip preview-summary-chip--highlight tnum">
                <ArrowLeftRight size={13} />
                <strong>{summaryCounts.transferChanges}</strong> Wechselfenster
              </span>
            )}
          </div>

          {/* Event Timeline */}
          <div className="preview-modal__list-head">
            <span className="preview-modal__list-title">
              Anstehende Termine im Zeitraum
            </span>
            {previewEvents.length > importantEvents.length && (
              <button
                type="button"
                className="preview-toggle-link"
                onClick={() => setShowBreakWeeks((v) => !v)}
              >
                {showBreakWeeks
                  ? 'Trainingswochen ausblenden'
                  : `Alle ${previewEvents.length} Wochen zeigen`}
              </button>
            )}
          </div>

          {visibleEvents.length === 0 ? (
            <div className="preview-empty-box">
              <Sparkles size={16} />
              <div>
                <strong>Reine Trainings- &amp; Pausenzeit</strong>
                <p>
                  In den nächsten {effectiveWeeks}{' '}
                  {effectiveWeeks === 1 ? 'Woche stehen' : 'Wochen stehen'} keine
                  Pflichtspiele, Testspiele oder Wechselfristen an.
                </p>
              </div>
            </div>
          ) : (
            <div className="preview-events-list">
              {visibleEvents.map((ev, idx) => {
                const meta = EVENT_TYPE_META[ev.type] ?? EVENT_TYPE_META.break;
                return (
                  <div
                    key={`${ev.week}-${ev.type}-${idx}`}
                    className={`preview-event-row preview-event-row--${ev.type}`}
                  >
                    <div className="preview-event-row__week tnum">
                      <span className="preview-event-row__kw">{ev.weekLabel}</span>
                      <span className="preview-event-row__phase">{ev.phaseLabel}</span>
                    </div>
                    <div className="preview-event-row__content">
                      <div className="preview-event-row__title">{ev.title}</div>
                      {ev.detail && (
                        <div className="preview-event-row__detail">{ev.detail}</div>
                      )}
                    </div>
                    <span className={`pill ${meta.pillClass} preview-event-row__pill`}>
                      {meta.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="modal-panel__footer">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Abbrechen
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              onConfirm(effectiveWeeks);
              onClose();
            }}
          >
            <FastForward size={16} />
            {effectiveWeeks} {effectiveWeeks === 1 ? 'Woche' : 'Wochen'} simulieren
          </button>
        </div>
      </div>
    </div>
  );
}
