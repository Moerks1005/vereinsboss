import { useEffect, useState } from 'react';
import { FastForward, FlaskConical, SkipForward, Trophy, X } from 'lucide-react';
import type { GameState } from '../engine/types';

export interface TestModeModalProps {
  state: GameState;
  isOpen: boolean;
  onClose: () => void;
  onToggleTestMode: (enabled: boolean) => void;
  onSwitchLeague: (leagueId: string) => void;
  onSkipToSeasonEnd: () => void;
  onSkipSeasons: (count: number) => void;
}

export function TestModeModal({
  state,
  isOpen,
  onClose,
  onToggleTestMode,
  onSwitchLeague,
  onSkipToSeasonEnd,
  onSkipSeasons,
}: TestModeModalProps) {
  const userClub = state.clubs[state.userClubId];
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>(userClub.leagueId);
  const isEnabled = Boolean(state.testModeEnabled);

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

  if (!isOpen) return null;

  const orderedLeagues = state.leagueOrder
    .map((id) => state.leagues[id])
    .filter(Boolean);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="testmode-modal-title"
      style={{ zIndex: 1130 }}
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 500, borderTop: '4px solid var(--brand-accent)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-panel__header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="pill pill--green" style={{ padding: '3px 8px' }}>
              <FlaskConical size={14} />
              <span>Testmodus</span>
            </span>
            <h2 id="testmode-modal-title" style={{ fontSize: 17, fontWeight: 700, margin: 0 }}>
              Test- &amp; Sandbox-Menü
            </h2>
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

        <div className="modal-panel__body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Enable/Disable Toggle */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>Testmodus aktivieren</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Schaltet freie Ligawahl und Saison-Zeitsprünge zum Testen höherer Ligen frei.
              </div>
            </div>
            <button
              type="button"
              className={`btn btn--sm ${isEnabled ? 'btn--primary' : 'btn--secondary'}`}
              onClick={() => onToggleTestMode(!isEnabled)}
            >
              {isEnabled ? 'Aktiv' : 'Aktivieren'}
            </button>
          </div>

          {isEnabled && (
            <>
              {/* League Switcher */}
              <div
                style={{
                  padding: '12px',
                  borderRadius: 10,
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                  <Trophy size={15} />
                  <span>In beliebige Liga starten (Abstiegskampf-Kader)</span>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Versetzt <strong>{userClub.name}</strong> sofort in die gewählte Liga mit einem
                  angepassten Kader, der auf diesem Niveau gegen den Abstieg spielt, sowie passenden
                  Finanzen, Verträgen &amp; Anlagen.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    className="select"
                    aria-label="Zielliga wählen"
                    value={selectedLeagueId}
                    onChange={(e) => setSelectedLeagueId(e.target.value)}
                    style={{ flex: 1, minWidth: 200 }}
                  >
                    {orderedLeagues.map((lg) => (
                      <option key={lg.id} value={lg.id}>
                        Tier {lg.tier} · {lg.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      onSwitchLeague(selectedLeagueId);
                      onClose();
                    }}
                  >
                    Liga wechseln
                  </button>
                </div>
              </div>

              {/* Season / Year Skipping */}
              <div
                style={{
                  padding: '12px',
                  borderRadius: 10,
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                  <FastForward size={15} />
                  <span>Saisons / Jahre überspringen</span>
                </div>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Simuliert alle Spiele, Entwicklungen, Auf-/Abstiege und Rekorde im Schnelldurchlauf.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    disabled={state.phase === 'season_end'}
                    onClick={() => {
                      onSkipToSeasonEnd();
                      onClose();
                    }}
                  >
                    <SkipForward size={14} />
                    <span>Bis Saisonende</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      onSkipSeasons(1);
                      onClose();
                    }}
                  >
                    <FastForward size={14} />
                    <span>+1 Saison</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    onClick={() => {
                      onSkipSeasons(3);
                      onClose();
                    }}
                  >
                    <FastForward size={14} />
                    <span>+3 Saisons</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="modal-panel__footer" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onClose}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
}
