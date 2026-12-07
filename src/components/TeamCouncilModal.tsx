import { useEffect } from 'react';
import {
  Building2,
  CheckCircle2,
  Coins,
  Handshake,
  ShieldAlert,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { FACILITY_META } from '../engine/amateurSystem';
import type { CouncilResponseChoice, GameState } from '../engine/types';
import { formatEuro } from './formatters';
import { useBodyScrollLock } from './useBodyScrollLock';

export interface TeamCouncilModalProps {
  state: GameState;
  isOpen: boolean;
  onClose: () => void;
  onResolve: (choice: CouncilResponseChoice) => void;
}

export function TeamCouncilModal({
  state,
  isOpen,
  onClose,
  onResolve,
}: TeamCouncilModalProps) {
  const request = state.activeCouncilRequest;
  const userClub = state.clubs[state.userClubId];

  useBodyScrollLock(isOpen && Boolean(request));

  useEffect(() => {
    if (!isOpen || !request) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, request, onClose]);

  if (!isOpen || !request || !userClub) return null;

  const isOverdrawn = userClub.cash < 0;
  const isMajor =
    request.scope === 'major' || Boolean(request.options.full.facilityBoost);
  const choices: CouncilResponseChoice[] = ['full', 'partial', 'none'];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="council-modal-title"
      style={{ zIndex: 1120 }}
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 520, borderTop: '4px solid var(--accent-gold)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-panel__header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              <span className="pill pill--gold">
                <Users size={13} />
                <span>Mannschaftsrat</span>
              </span>
              <span className={`pill ${isMajor ? 'pill--green' : 'pill--neutral'}`} style={{ fontSize: 11 }}>
                {isMajor ? 'Große Anfrage · Vereinsgelände' : 'Kleine Anfrage'}
              </span>
            </div>
            <h2 id="council-modal-title" style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>
              {request.title}
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Sprecher: <strong>{request.spokespersonName}</strong> · Vereinskasse:{' '}
              <strong className="tnum">{formatEuro(userClub.cash)}</strong>
            </div>
          </div>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onClose}
            aria-label="Später entscheiden"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="dialogue-box" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
            {request.message}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {choices.map((choiceKey) => {
              const opt = request.options[choiceKey];
              const canAfford = opt.cost === 0 || (!isOverdrawn && userClub.cash >= opt.cost);
              const moodSign = opt.moodDelta >= 0 ? `+${opt.moodDelta}` : `${opt.moodDelta}`;
              const moraleSign = opt.moraleDelta >= 0 ? `+${opt.moraleDelta}` : `${opt.moraleDelta}`;
              const toneBadge =
                choiceKey === 'full'
                  ? 'pill--green'
                  : choiceKey === 'partial'
                    ? 'pill--gold'
                    : 'pill--crimson';
              const icon =
                choiceKey === 'full' ? (
                  <CheckCircle2 size={15} />
                ) : choiceKey === 'partial' ? (
                  <Handshake size={15} />
                ) : (
                  <XCircle size={15} />
                );
              const tierTag =
                choiceKey === 'full'
                  ? 'Vollständig'
                  : choiceKey === 'partial'
                    ? 'Teilweise'
                    : 'Gar nicht';

              return (
                <div
                  key={choiceKey}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-canvas)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    opacity: canAfford ? 1 : 0.65,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`pill ${toneBadge}`} style={{ fontSize: 10.5, padding: '1px 7px' }}>
                        {tierTag}
                      </span>
                      <strong style={{ fontSize: 13.5 }}>{opt.label}</strong>
                    </div>
                    <span className="pill pill--neutral tnum" style={{ fontSize: 11.5 }}>
                      <Coins size={12} />
                      {opt.cost > 0 ? formatEuro(opt.cost) : 'Kostenlos'}
                    </span>
                  </div>

                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {opt.description}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      marginTop: 2,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11.5 }}>
                      <span className={`pill ${opt.moodDelta >= 0 ? 'pill--green' : 'pill--crimson'} tnum`}>
                        Stimmung {moodSign}
                      </span>
                      <span className={`pill ${opt.moraleDelta >= 0 ? 'pill--green' : 'pill--crimson'} tnum`}>
                        Moral {moraleSign}
                      </span>
                      {opt.facilityBoost && (
                        <span className="pill pill--green tnum">
                          <Building2 size={12} />
                          {userClub.facilities[opt.facilityBoost] < 10
                            ? `${FACILITY_META[opt.facilityBoost].label} Stufe ${userClub.facilities[opt.facilityBoost]} → ${userClub.facilities[opt.facilityBoost] + 1}`
                            : `${FACILITY_META[opt.facilityBoost].label} (Max)`}
                        </span>
                      )}
                      {opt.staminaDelta && (
                        <span className="pill pill--green tnum">Frische +{opt.staminaDelta}%</span>
                      )}
                      {opt.formDelta && (
                        <span className="pill pill--green tnum">Form +{opt.formDelta}</span>
                      )}
                    </div>

                    <button
                      type="button"
                      className={`btn btn--sm ${
                        choiceKey === 'full'
                          ? 'btn--primary'
                          : choiceKey === 'partial'
                            ? 'btn--secondary'
                            : 'btn--danger-soft'
                      }`}
                      disabled={!canAfford}
                      onClick={() => {
                        onResolve(choiceKey);
                        onClose();
                      }}
                    >
                      {icon}
                      <span>Wählen</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {isOverdrawn && (
            <div className="info-banner info-banner--gold" style={{ fontSize: 12, padding: '7px 10px' }}>
              <ShieldAlert size={14} style={{ flexShrink: 0 }} />
              <span>Konto im Dispo – aktuell kannst du den Wunsch nur ablehnen oder später entscheiden.</span>
            </div>
          )}
        </div>

        <div className="modal-panel__footer" style={{ justifyContent: 'space-between' }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
            Antwortfrist: bis Woche {request.expiresWeek}
          </span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
            Später entscheiden
          </button>
        </div>
      </div>
    </div>
  );
}
