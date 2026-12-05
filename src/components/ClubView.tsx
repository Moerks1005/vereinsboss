import { useRef, useState } from 'react';
import {
  Building2,
  Coins,
  Download,
  HeartHandshake,
  History,
  Info,
  MapPin,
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

type ClubSubTab = 'facilities' | 'events' | 'career';

const TEAM_EVENT_COOLDOWN_WEEKS = 4;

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
  const [activeTab, setActiveTab] = useState<ClubSubTab>('facilities');

  const facilityScore = getFacilityScore(userClub.facilities);
  const leagueAvgFacility = getLeagueAverageFacilityScore(state, userLeague.id);
  const moodInfo = getMoodLabel(userClub.teamMood);

  const isWeekly = typeof state.currentWeek === 'number' && state.currentWeek > 0;
  const currentTick = isWeekly ? state.currentWeek : state.matchday;
  const eventCooldownRemaining =
    typeof state.lastTeamEventMatchday === 'number' &&
    currentTick >= state.lastTeamEventMatchday &&
    currentTick - state.lastTeamEventMatchday < TEAM_EVENT_COOLDOWN_WEEKS
      ? TEAM_EVENT_COOLDOWN_WEEKS - (currentTick - state.lastTeamEventMatchday)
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
      {/* Compact Top Header Row */}
      <div
        className="section-header"
        style={{
          marginBottom: 0,
          alignItems: 'center',
          gap: '8px 14px',
        }}
      >
        <h1 className="section-title" style={{ margin: 0 }}>
          Verein &amp; Sportplatz
        </h1>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 6,
          }}
        >
          <span className="pill pill--green tnum" title="Vereinskasse">
            <Coins size={13} aria-hidden="true" />
            {formatEuro(userClub.cash)}
          </span>
          <span className="pill pill--neutral tnum" title="Heimstätte">
            <MapPin size={13} aria-hidden="true" />
            {userClub.stadiumName} ({userClub.stadiumCapacity.toLocaleString('de-DE')})
          </span>
          <span
            className={`pill tnum ${
              facilityScore >= leagueAvgFacility ? 'pill--green' : 'pill--gold'
            }`}
            title={`Liga-Durchschnitt: ${leagueAvgFacility.toFixed(1)} / 10`}
          >
            <Wrench size={13} aria-hidden="true" />
            Anlage {facilityScore.toFixed(1)}/10
          </span>
        </div>
      </div>

      {/* Compact Sub-Tabs */}
      <nav
        className="segmented"
        role="tablist"
        aria-label="Vereinsbereiche"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          width: '100%',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'facilities'}
          className={`segmented__btn ${activeTab === 'facilities' ? 'is-active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: '8px 10px',
          }}
          onClick={() => setActiveTab('facilities')}
        >
          <Wrench size={14} aria-hidden="true" />
          <span>Sportanlage</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'events'}
          className={`segmented__btn ${activeTab === 'events' ? 'is-active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: '8px 10px',
          }}
          onClick={() => setActiveTab('events')}
        >
          <HeartHandshake size={14} aria-hidden="true" />
          <span>Team-Events</span>
          <span
            className={`pill tnum ${
              moodInfo.tone === 'good'
                ? 'pill--green'
                : moodInfo.tone === 'mid'
                  ? 'pill--gold'
                  : 'pill--crimson'
            }`}
            style={{ fontSize: 10.5, padding: '1px 6px' }}
          >
            {userClub.teamMood}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'career'}
          className={`segmented__btn ${activeTab === 'career' ? 'is-active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: '8px 10px',
          }}
          onClick={() => setActiveTab('career')}
        >
          <History size={14} aria-hidden="true" />
          <span>Karriere &amp; Daten</span>
        </button>
      </nav>

      {/* TAB 1: SPORTANLAGE */}
      {activeTab === 'facilities' && (
        <section className="card">
          <div className="card__header" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="card__title">
                <Wrench size={17} />
                Sportplatz-Ausstattung
              </h2>
              <p className="card__subtitle">
                Gesamtnote: <strong className="tnum">{facilityScore.toFixed(1)} / 10</strong> ·
                Liga-Durchschnitt:{' '}
                <strong className="tnum">{leagueAvgFacility.toFixed(1)} / 10</strong>
              </p>
            </div>
            <span
              className={`pill ${
                facilityScore >= leagueAvgFacility ? 'pill--green' : 'pill--gold'
              }`}
            >
              {facilityScore >= leagueAvgFacility ? 'Über Ligaschnitt' : 'Unter Ligaschnitt'}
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
      )}

      {/* TAB 2: TEAM-EVENTS */}
      {activeTab === 'events' && (
        <section className="card">
          <div className="card__header" style={{ marginBottom: 12 }}>
            <div>
              <h2 className="card__title">
                <HeartHandshake size={17} />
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

          <div className="meter" style={{ marginBottom: 14 }}>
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
            <div
              className="info-banner info-banner--gold"
              style={{ marginBottom: 14, padding: '10px 12px' }}
            >
              <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Aktion in Pause:</strong> Letzte Mannschaftsaktion in{' '}
                {isWeekly ? `Woche ${state.lastTeamEventMatchday}` : `Spieltag ${state.lastTeamEventMatchday}`}
                . Nächste Aktion möglich in{' '}
                <strong className="tnum">
                  {eventCooldownRemaining}{' '}
                  {isWeekly
                    ? eventCooldownRemaining === 1
                      ? 'Woche'
                      : 'Wochen'
                    : eventCooldownRemaining === 1
                      ? 'Spieltag'
                      : 'Spieltagen'}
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
                      ? `Pause (${eventCooldownRemaining} ${isWeekly ? 'Wo.' : 'SpT'})`
                      : `Durchführen (${formatEuro(ev.cost)})`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: KARRIERE & DATEN */}
      {activeTab === 'career' && (
        <>
          {/* Amateur vs Pro Mode Info */}
          {userLeague.isAmateur ? (
            <div className="info-banner" style={{ padding: '10px 14px' }}>
              <Info size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Amateur-Modus ({userLeague.name}):</strong> Kein Gehalts- oder
                Transferbudget in den Amateurligen – überzeuge Spieler mit Stimmung &amp;
                Ausstattung! Deine Vereinskasse fließt direkt in Sportplatz und
                Mannschaftsaktionen.
              </div>
            </div>
          ) : (
            <div className="info-banner info-banner--gold" style={{ padding: '10px 14px' }}>
              <Building2 size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Profi-Modus ({userLeague.name}):</strong> Gehaltsbudget:{' '}
                <strong className="tnum">{formatEuro(userClub.wageBudget)}</strong> ·
                Transferbudget:{' '}
                <strong className="tnum">{formatEuro(userClub.transferBudget)}</strong>
              </div>
            </div>
          )}

          {/* Season History */}
          <section className="card card--flush">
            <div
              className="card__header"
              style={{
                padding: '12px 16px',
                marginBottom: 0,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <h2 className="card__title">
                <History size={17} />
                Vereinschronik
              </h2>
              <span className="pill pill--neutral tnum">{state.history.length} Saisons</span>
            </div>

            {state.history.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 16px' }}>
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
            <div className="card__header" style={{ marginBottom: 12 }}>
              <div>
                <h2 className="card__title">Datenpaket &amp; Spielstand</h2>
                <p className="card__subtitle">
                  Automatisch lokal gespeichert. Exportiere oder importiere eigene Vereins- und
                  Liganamen als JSON-Datenpaket.
                </p>
              </div>
            </div>

            <div className="action-row">
              <button type="button" className="btn btn--secondary btn--sm" onClick={handleExportPack}>
                <Download size={15} />
                Datenpaket exportieren (JSON)
              </button>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} />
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
                className="btn btn--danger-soft btn--sm"
                style={{ marginLeft: 'auto' }}
                onClick={handleConfirmReset}
              >
                <RotateCcw size={15} />
                Neue Karriere
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}
