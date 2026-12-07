import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Binoculars,
  GraduationCap,
  TrendingDown,
  Users,
  UserX,
  X,
} from 'lucide-react';
import type { ClubAlert } from '../engine/types';

export interface UrgentAlertModalProps {
  alerts: ClubAlert[];
  onClose: () => void;
  onNavigateAlert: (alert: ClubAlert) => void;
}

function getAlertIcon(type: ClubAlert['type']) {
  switch (type) {
    case 'finance_negative':
      return <TrendingDown size={18} />;
    case 'youth_impatient':
      return <GraduationCap size={18} />;
    case 'council_request':
      return <Users size={18} />;
    case 'scout_report':
      return <Binoculars size={18} />;
    case 'player_unhappy':
    default:
      return <UserX size={18} />;
  }
}

export function UrgentAlertModal({
  alerts,
  onClose,
  onNavigateAlert,
}: UrgentAlertModalProps) {
  useEffect(() => {
    if (alerts.length === 0) return;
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
  }, [alerts.length, onClose]);

  if (alerts.length === 0) return null;

  const hasDanger = alerts.some((a) => a.severity === 'danger');

  return (
    <div
      className="modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="urgent-alert-title"
      style={{ zIndex: 1100 }}
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{
          maxWidth: 480,
          borderTop: `4px solid ${
            hasDanger ? 'var(--accent-crimson)' : 'var(--accent-gold)'
          }`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-panel__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              className={`pill ${hasDanger ? 'pill--crimson' : 'pill--gold'}`}
              style={{ padding: '4px 8px' }}
            >
              <AlertTriangle size={15} />
              <span>Wichtiger Hinweis</span>
            </span>
            <h2
              id="urgent-alert-title"
              className="card__title"
              style={{ fontSize: 16, margin: 0 }}
            >
              {alerts.length === 1 ? 'Handlungsbedarf' : `${alerts.length} Meldungen`}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onClose}
            aria-label="Hinweis schließen"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {alerts.map((alert) => {
            const isDanger = alert.severity === 'danger';
            return (
              <article
                key={alert.id}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: `1px solid ${
                    isDanger
                      ? 'var(--accent-crimson-border, rgba(220, 38, 38, 0.35))'
                      : 'var(--border-subtle)'
                  }`,
                  background: isDanger
                    ? 'var(--accent-crimson-soft, rgba(220, 38, 38, 0.08))'
                    : 'var(--bg-subtle, rgba(245, 158, 11, 0.08))',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    fontWeight: 700,
                    fontSize: 14,
                    color: isDanger
                      ? 'var(--accent-crimson)'
                      : 'var(--text-primary)',
                  }}
                >
                  {getAlertIcon(alert.type)}
                  <span>{alert.title}</span>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    lineHeight: 1.45,
                    color: 'var(--text-secondary)',
                  }}
                >
                  {alert.message}
                </p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2 }}>
                  <button
                    type="button"
                    className={`btn btn--sm ${isDanger ? 'btn--primary' : 'btn--secondary'}`}
                    onClick={() => onNavigateAlert(alert)}
                  >
                    <span>{alert.actionLabel}</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <div className="modal-panel__footer" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onClose}
          >
            Verstanden
          </button>
        </div>
      </div>
    </div>
  );
}
