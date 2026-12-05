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
    desc: 'Geselliger Abend im Vereinsheim nach dem Training.',
    effect: '+3 Stimmung',
  },
  {
    id: 'vereinsfest',
    title: 'Vereinsfest',
    cost: 480,
    desc: 'Dorffest & Grillabend für Team, Familien & Fans.',
    effect: '+5 Stimmung',
  },
  {
    id: 'trainingslager',
    title: 'Trainingslager',
    cost: 1200,
    desc: 'Wochenende für Taktik-Feinschliff & Teamgeist.',
    effect: '+8 Stimmung, +2 Form',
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

const FACILITY_SHORT_LABEL: Record<FacilityKey, string> = {
  pitch: 'Rasenplatz',
  floodlights: 'Flutlicht',
  dressingRooms: 'Kabinen',
  clubhouse: 'Vereinsheim',
  trainingGear: 'Training',
  youthPitch: 'Jugendplatz',
};

const FACILITY_SHORT_EFFECT: Record<FacilityKey, string> = {
  pitch: 'Platz & weniger Verletz.',
  floodlights: 'Abendtraining & Spiele',
  dressingRooms: 'Attraktivität für Neue',
  clubhouse: 'Einnahmen & Stimmung',
  trainingGear: 'Spielerentwicklung',
  youthPitch: 'Jugend-Talente & -Niveau',
};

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
      {/* Ultra-Compact Top Header Row */}
      <div
        className="section-header"
        style={{
          marginBottom: 0,
          alignItems: 'center',
          gap: '4px 10px',
        }}
      >
        <h1 className="section-title" style={{ margin: 0, fontSize: 18, lineHeight: 1.15 }}>
          Verein
        </h1>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 5,
          }}
        >
          <span
            className="pill pill--green tnum"
            style={{ fontSize: 11.5, padding: '2px 8px' }}
            title="Vereinskasse"
          >
            <Coins size={12} aria-hidden="true" />
            {formatEuro(userClub.cash)}
          </span>
          <span
            className={`pill tnum ${
              facilityScore >= leagueAvgFacility ? 'pill--green' : 'pill--gold'
            }`}
            style={{ fontSize: 11.5, padding: '2px 8px' }}
            title={`Heimstätte: ${userClub.stadiumName} (${userClub.stadiumCapacity.toLocaleString('de-DE')}) · Liga-Ø ${leagueAvgFacility.toFixed(1)}/10`}
          >
            <Wrench size={12} aria-hidden="true" />
            Anlage {facilityScore.toFixed(1)}/10
          </span>
        </div>
      </div>

      {/* Compact 3 Sub-Tabs */}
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
            gap: 5,
            padding: '6px 6px',
            fontSize: 12.5,
          }}
          onClick={() => setActiveTab('facilities')}
        >
          <Wrench size={13} aria-hidden="true" />
          <span>Anlage</span>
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
            gap: 5,
            padding: '6px 6px',
            fontSize: 12.5,
          }}
          onClick={() => setActiveTab('events')}
        >
          <HeartHandshake size={13} aria-hidden="true" />
          <span>Events</span>
          <span
            className={`pill tnum ${
              moodInfo.tone === 'good'
                ? 'pill--green'
                : moodInfo.tone === 'mid'
                  ? 'pill--gold'
                  : 'pill--crimson'
            }`}
            style={{ fontSize: 10, padding: '0px 5px', lineHeight: 1.4 }}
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
            gap: 5,
            padding: '6px 6px',
            fontSize: 12.5,
          }}
          onClick={() => setActiveTab('career')}
        >
          <History size={13} aria-hidden="true" />
          <span>Daten</span>
        </button>
      </nav>

      {/* TAB 1: SPORTANLAGE (Compact 2-Column Grid) */}
      {activeTab === 'facilities' && (
        <section className="card" style={{ padding: '10px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              marginBottom: 8,
              fontSize: 11.5,
              color: 'var(--text-secondary)',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                minWidth: 0,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={`${userClub.stadiumName} (${userClub.stadiumCapacity.toLocaleString('de-DE')} Plätze)`}
            >
              <MapPin size={12} aria-hidden="true" style={{ flexShrink: 0 }} />
              <strong style={{ color: 'var(--text-primary)' }}>{userClub.stadiumName}</strong>
              <span className="tnum">({userClub.stadiumCapacity.toLocaleString('de-DE')})</span>
            </span>
            <span
              className={`pill tnum ${
                facilityScore >= leagueAvgFacility ? 'pill--green' : 'pill--gold'
              }`}
              style={{ fontSize: 10.5, padding: '1px 7px', flexShrink: 0 }}
            >
              Ø Liga {leagueAvgFacility.toFixed(1)}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: 7,
            }}
          >
            {FACILITY_KEYS.map((key) => {
              const meta = FACILITY_META[key];
              const level = userClub.facilities[key];
              const isMax = level >= 10;
              const cost = isMax ? 0 : getFacilityUpgradeCost(key, level);
              const canAfford = !isMax && userClub.cash >= cost;

              return (
                <div
                  key={key}
                  style={{
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '8px 9px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                    minWidth: 0,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 4,
                      minWidth: 0,
                    }}
                  >
                    <span
                      style={{
                        fontWeight: 700,
                        fontSize: 12.5,
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                      title={`${meta.label}: ${meta.description}`}
                    >
                      {FACILITY_SHORT_LABEL[key]}
                    </span>
                    <span
                      className="mono"
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: 'var(--text-secondary)',
                        flexShrink: 0,
                      }}
                    >
                      {level}/10
                    </span>
                  </div>

                  <div className="meter" style={{ height: 4 }}>
                    <div className="meter__fill" style={{ width: `${level * 10}%` }} />
                  </div>

                  <div
                    style={{
                      fontSize: 10.5,
                      color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      lineHeight: 1.25,
                    }}
                    title={meta.effectText}
                  >
                    {FACILITY_SHORT_EFFECT[key]}
                  </div>

                  <button
                    type="button"
                    className="btn btn--primary btn--sm btn--block tnum"
                    style={{ padding: '4px 6px', fontSize: 11.5, minHeight: 28 }}
                    disabled={!canAfford}
                    onClick={() => onUpgradeFacility(key)}
                  >
                    {isMax ? 'Max. Stufe' : formatEuro(cost)}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 2: TEAM-EVENTS (Compact Mood Strip + 3 Horizontal Event Rows) */}
      {activeTab === 'events' && (
        <section
          className="card"
          style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          {/* Compact Mood Strip */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 700,
                  fontSize: 13.5,
                }}
              >
                <HeartHandshake size={15} aria-hidden="true" />
                Teamstimmung <span className="tnum">{userClub.teamMood}/100</span>
              </span>
              <span
                className={`pill ${
                  moodInfo.tone === 'good'
                    ? 'pill--green'
                    : moodInfo.tone === 'mid'
                      ? 'pill--gold'
                      : 'pill--crimson'
                }`}
                style={{ fontSize: 11, padding: '1px 8px' }}
              >
                {moodInfo.text}
              </span>
            </div>
            <div className="meter" style={{ height: 5 }}>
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
          </div>

          {isEventOnCooldown && (
            <div
              className="info-banner info-banner--gold"
              style={{ padding: '6px 10px', fontSize: 11.5, gap: 6 }}
            >
              <Info size={14} style={{ flexShrink: 0 }} />
              <span>
                <strong>Pause:</strong> Nächste Aktion in{' '}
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
              </span>
            </div>
          )}

          {/* 3 Tight Horizontal Event Rows */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {TEAM_EVENTS.map((ev) => {
              const canAfford = userClub.cash >= ev.cost;
              return (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '9px 10px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-canvas)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '2px 7px',
                      }}
                    >
                      <span style={{ fontWeight: 700, fontSize: 13 }}>{ev.title}</span>
                      <span
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: 'var(--brand-accent)',
                        }}
                      >
                        {ev.effect}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        marginTop: 2,
                      }}
                      title={ev.desc}
                    >
                      {ev.desc}
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn--secondary btn--sm tnum"
                    style={{ flexShrink: 0, padding: '6px 10px', fontSize: 12 }}
                    disabled={!canAfford || isEventOnCooldown}
                    onClick={() => onOrganizeEvent(ev.id)}
                  >
                    {isEventOnCooldown
                      ? `Pause (${eventCooldownRemaining})`
                      : formatEuro(ev.cost)}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: KARRIERE & DATEN */}
      {activeTab === 'career' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Amateur vs Pro Mode Info */}
          {userLeague.isAmateur ? (
            <div className="info-banner" style={{ padding: '8px 11px', fontSize: 12, gap: 8 }}>
              <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Amateur-Modus ({userLeague.name}):</strong> Kein Gehalts-/Transferbudget –
                Stimmung &amp; Sportplatz überzeugen Spieler.
              </div>
            </div>
          ) : (
            <div
              className="info-banner info-banner--gold"
              style={{ padding: '8px 11px', fontSize: 12, gap: 8 }}
            >
              <Building2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Profi-Modus ({userLeague.name}):</strong> Gehalt{' '}
                <strong className="tnum">{formatEuro(userClub.wageBudget)}</strong> · Transfer{' '}
                <strong className="tnum">{formatEuro(userClub.transferBudget)}</strong>
              </div>
            </div>
          )}

          {/* Season History */}
          <section className="card card--flush">
            <div
              className="card__header"
              style={{
                padding: '9px 12px',
                marginBottom: 0,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <h2 className="card__title" style={{ fontSize: 14 }}>
                <History size={15} />
                Vereinschronik
              </h2>
              <span className="pill pill--neutral tnum" style={{ fontSize: 11 }}>
                {state.history.length} Saisons
              </span>
            </div>

            {state.history.length === 0 ? (
              <div className="empty-state" style={{ padding: '12px', fontSize: 12 }}>
                Noch keine abgeschlossene Saison – Bilanz folgt nach dem Saisonende.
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

          {/* Data Pack & Save Management */}
          <section className="card" style={{ padding: '10px 12px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 8,
              }}
            >
              <h2 className="card__title" style={{ fontSize: 14 }}>
                Datenpaket &amp; Spielstand
              </h2>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Auto-Save aktiv</span>
            </div>

            <div className="action-row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                style={{ fontSize: 12, padding: '6px 10px' }}
                onClick={handleExportPack}
              >
                <Download size={14} />
                Export JSON
              </button>

              <button
                type="button"
                className="btn btn--secondary btn--sm"
                style={{ fontSize: 12, padding: '6px 10px' }}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                Import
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
                style={{ marginLeft: 'auto', fontSize: 12, padding: '6px 10px' }}
                onClick={handleConfirmReset}
              >
                <RotateCcw size={14} />
                Reset
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
