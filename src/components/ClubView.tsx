import { useRef } from 'react';
import {
  Building2,
  Download,
  HeartHandshake,
  History,
  Info,
  RotateCcw,
  Upload,
  Wrench,
} from 'lucide-react';
import type { DataPackExport, FacilityKey, GameState } from '../engine/types';
import { getFacilityScore } from '../engine/generator';
import {
  FACILITY_META,
  getFacilityUpgradeCost,
  getLeagueAverageFacilityScore,
} from '../engine/amateurSystem';
import { exportDataPack } from '../engine/storage';
import { formatEuro, getMoodLabel } from './formatters';

interface ClubViewProps {
  state: GameState;
  onUpgradeFacility: (key: FacilityKey) => void;
  onOrganizeEvent: (eventType: 'stammtisch' | 'trainingslager' | 'vereinsfest') => void;
  onImportDataPack: (pack: DataPackExport) => void;
  onResetCareer: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const TEAM_EVENT_COOLDOWN_MATCHDAYS = 4;

const TEAM_EVENTS: {
  id: 'stammtisch' | 'vereinsfest' | 'trainingslager';
  title: string;
  cost: number;
  desc: string;
  effect: string;
}[] = [
  {
    id: 'stammtisch',
    title: 'Mannschaftsabend',
    cost: 180,
    desc: 'Geselliger Abend im Vereinsheim nach dem Donnerstagstraining.',
    effect: '+3 Teamstimmung',
  },
  {
    id: 'vereinsfest',
    title: 'Vereinsfest',
    cost: 480,
    desc: 'Dorffest & Saison-Grillabend für Spieler, Familien und Anhänger.',
    effect: '+5 Teamstimmung',
  },
  {
    id: 'trainingslager',
    title: 'Trainingslager',
    cost: 1200,
    desc: 'Dreitägiges Wochenende für taktischen Feinschliff & Teamgeist.',
    effect: '+8 Teamstimmung, +2 Form',
  },
];

const FACILITY_KEYS: FacilityKey[] = [
  'pitch',
  'floodlights',
  'dressingRooms',
  'clubhouse',
  'trainingGear',
  'youthPitch',
];

export function ClubView({
  state,
  onUpgradeFacility,
  onOrganizeEvent,
  onImportDataPack,
  onResetCareer,
  onNotify,
}: ClubViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const facilityScore = getFacilityScore(userClub.facilities);
  const leagueAvgFacility = getLeagueAverageFacilityScore(state, userLeague.id);
  const moodInfo = getMoodLabel(userClub.teamMood);

  const eventCooldownRemaining =
    typeof state.lastTeamEventMatchday === 'number' &&
    state.matchday >= state.lastTeamEventMatchday &&
    state.matchday - state.lastTeamEventMatchday < TEAM_EVENT_COOLDOWN_MATCHDAYS
      ? TEAM_EVENT_COOLDOWN_MATCHDAYS - (state.matchday - state.lastTeamEventMatchday)
      : 0;
  const isEventOnCooldown = eventCooldownRemaining > 0;

  const handleExportPack = () => {
    const pack = exportDataPack(state);
    const blob = new Blob([JSON.stringify(pack, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vereinsboss-datenpaket-saison-${state.season}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Datenpaket als JSON exportiert.');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as DataPackExport;
        if (!parsed || !Array.isArray(parsed.clubs) || !Array.isArray(parsed.leagues)) {
          onNotify('Ungültiges Datenpaket-Format.', true);
          return;
        }
        onImportDataPack(parsed);
      } catch {
        onNotify('JSON-Datei konnte nicht gelesen werden.', true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmReset = () => {
    if (
      window.confirm(
        'Aktuelle Karriere wirklich löschen und eine neue Karriere in der Kreisliga starten?',
      )
    ) {
      onResetCareer();
    }
  };

  return (
    <>
      <div className="section-header">
        <div>
          <h1 className="section-title">Verein &amp; Sportplatz</h1>
          <p className="section-lead">
            Vereinskasse: <strong className="tnum">{formatEuro(userClub.cash)}</strong> ·{' '}
            {userClub.stadiumName} ({userClub.stadiumCapacity.toLocaleString('de-DE')} Plätze)
          </p>
        </div>
      </div>

      {/* Amateur vs Pro Mode Info Banner */}
      {userLeague.isAmateur ? (
        <div className="info-banner">
          <Info size={19} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Amateur-Modus ({userLeague.name}):</strong> Kein Gehalts- oder
            Transferbudget in den Amateurligen – überzeuge Spieler mit Stimmung &amp;
            Ausstattung! Deine Vereinskasse fließt direkt in den Sportplatz und
            Mannschaftsaktionen.
          </div>
        </div>
      ) : (
        <div className="info-banner info-banner--gold">
          <Building2 size={19} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Profi-Modus ({userLeague.name}):</strong> Gehaltsbudget:{' '}
            <strong className="tnum">{formatEuro(userClub.wageBudget)}</strong> ·
            Transferbudget:{' '}
            <strong className="tnum">{formatEuro(userClub.transferBudget)}</strong>
          </div>
        </div>
      )}

      {/* Team Mood & Events */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">
              <HeartHandshake size={18} />
              Teamstimmung fördern
            </h2>
            <p className="card__subtitle">
              Aktuelle Stimmung: <strong className="tnum">{userClub.teamMood}/100</strong> (
              {moodInfo.text})
            </p>
          </div>
          <span
            className={`pill ${
              moodInfo.tone === 'good'
                ? 'pill--green'
                : moodInfo.tone === 'mid'
                  ? 'pill--gold'
                  : 'pill--crimson'
            }`}
          >
            {moodInfo.text}
          </span>
        </div>

        <div className="meter" style={{ marginBottom: 16 }}>
          <div
            className={`meter__fill ${
              moodInfo.tone === 'low'
                ? 'meter__fill--crimson'
                : moodInfo.tone === 'mid'
                  ? 'meter__fill--gold'
                  : ''
            }`}
            style={{ width: `${Math.min(100, Math.max(0, userClub.teamMood))}%` }}
          />
        </div>

        {isEventOnCooldown && (
          <div className="info-banner info-banner--gold" style={{ marginBottom: 14 }}>
            <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Aktion in Pause:</strong> Ihr hattet erst kürzlich eine
              Mannschaftsaktion (Spieltag {state.lastTeamEventMatchday}). Nächste Aktion
              möglich in{' '}
              <strong className="tnum">
                {eventCooldownRemaining}{' '}
                {eventCooldownRemaining === 1 ? 'Spieltag' : 'Spieltagen'}
              </strong>
              .
            </div>
          </div>
        )}

        <div className="grid-3">
          {TEAM_EVENTS.map((ev) => {
            const canAfford = userClub.cash >= ev.cost;
            return (
              <div key={ev.id} className="facility-card">
                <div>
                  <div className="facility-card__title">{ev.title}</div>
                  <p className="facility-card__desc">{ev.desc}</p>
                </div>
                <div className="facility-card__effect">{ev.effect}</div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm btn--block"
                  disabled={!canAfford || isEventOnCooldown}
                  onClick={() => onOrganizeEvent(ev.id)}
                >
                  {isEventOnCooldown
                    ? `Pause (${eventCooldownRemaining} SpT)`
                    : `Durchführen (${formatEuro(ev.cost)})`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Facilities */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">
              <Wrench size={18} />
              Sportplatz-Ausstattung
            </h2>
            <p className="card__subtitle">
              Gesamtnote: <strong className="tnum">{facilityScore.toFixed(1)} / 10</strong> ·
              Liga-Durchschnitt: <strong className="tnum">{leagueAvgFacility.toFixed(1)} / 10</strong>
            </p>
          </div>
          <span
            className={`pill ${
              facilityScore >= leagueAvgFacility ? 'pill--green' : 'pill--gold'
            }`}
          >
            {facilityScore >= leagueAvgFacility
              ? 'Über Ligaschnitt'
              : 'Unter Ligaschnitt'}
          </span>
        </div>

        <div className="grid-2">
          {FACILITY_KEYS.map((key) => {
            const meta = FACILITY_META[key];
            const level = userClub.facilities[key];
            const isMax = level >= 10;
            const cost = isMax ? 0 : getFacilityUpgradeCost(key, level);
            const canAfford = !isMax && userClub.cash >= cost;

            return (
              <div key={key} className="facility-card">
                <div className="facility-card__top">
                  <div>
                    <div className="facility-card__title">{meta.label}</div>
                    <div className="facility-card__desc">{meta.description}</div>
                  </div>
                  <span className="pill pill--neutral mono">Stufe {level}/10</span>
                </div>

                <div className="meter">
                  <div className="meter__fill" style={{ width: `${level * 10}%` }} />
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    marginTop: 2,
                  }}
                >
                  <span className="facility-card__effect">{meta.effectText}</span>
                  <button
                    type="button"
                    className="btn btn--primary btn--sm"
                    disabled={!canAfford}
                    onClick={() => onUpgradeFacility(key)}
                  >
                    {isMax ? 'Max. Stufe' : `Ausbauen (${formatEuro(cost)})`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Season History */}
      <section className="card card--flush">
        <div
          className="card__header"
          style={{
            padding: '15px 16px',
            marginBottom: 0,
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <h2 className="card__title">
            <History size={18} />
            Vereinschronik
          </h2>
          <span className="pill pill--neutral tnum">{state.history.length} Saisons</span>
        </div>

        {state.history.length === 0 ? (
          <div className="empty-state">
            Noch keine abgeschlossene Saison. Nach dem letzten Spieltag erscheint hier deine
            Bilanz.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Saison</th>
                  <th>Liga</th>
                  <th className="num">Platz</th>
                  <th className="num">Punkte</th>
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
                        Saison {h.season}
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

      {/* Data Pack & Save Management */}
      <section className="card">
        <div className="card__header">
          <div>
            <h2 className="card__title">Datenpaket &amp; Spielstand</h2>
            <p className="card__subtitle">
              Dein Spielstand wird automatisch lokal gespeichert. Exportiere oder importiere
              eigene Vereins- und Liganamen als JSON-Datenpaket.
            </p>
          </div>
        </div>

        <div className="action-row">
          <button type="button" className="btn btn--secondary" onClick={handleExportPack}>
            <Download size={16} />
            Datenpaket exportieren (JSON)
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={16} />
            Datenpaket importieren
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />

          <button
            type="button"
            className="btn btn--danger-soft"
            style={{ marginLeft: 'auto' }}
            onClick={handleConfirmReset}
          >
            <RotateCcw size={16} />
            Neue Karriere
          </button>
        </div>
      </section>
    </>
  );
}
