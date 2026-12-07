import { useMemo, useState } from 'react';
import { FlaskConical, MapPin, Moon, Shield, Sparkles, Sun, Users } from 'lucide-react';
import type { NewGameConfig } from '../engine/types';
import { KREISLIGA_OPTIONS, LEAGUE_BLUEPRINTS } from '../engine/bavariaData';
import { getPresetClubsForLeague } from '../engine/generator';
import { ClubCrest } from './ClubCrest';
import { APP_VERSION } from '../version';

interface NewGameWizardProps {
  onStartCareer: (config: NewGameConfig) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const PRIMARY_SWATCHES = [
  '#0f3d2e',
  '#1b6b4a',
  '#b91c1c',
  '#1d4ed8',
  '#c98212',
  '#1f2937',
  '#7c2d12',
  '#0f766e',
];

const SECONDARY_SWATCHES = [
  '#ffffff',
  '#f5c451',
  '#e5e7eb',
  '#18221e',
  '#dc2626',
  '#2563eb',
  '#16a34a',
  '#f97316',
];

export function NewGameWizard({
  onStartCareer,
  theme,
  onToggleTheme,
}: NewGameWizardProps) {
  const defaultLeagueId = KREISLIGA_OPTIONS[0]?.id ?? 'kl_wue_1';
  const [testMode, setTestMode] = useState<boolean>(false);
  const [startingLeagueId, setStartingLeagueId] = useState<string>(defaultLeagueId);
  const [mode, setMode] = useState<'custom' | 'existing'>('custom');

  // Custom club fields
  const [customClubName, setCustomClubName] = useState('SV Mainblick Heidingsfeld');
  const [customShortName, setCustomShortName] = useState('SVM');
  const [customTown, setCustomTown] = useState('Würzburg-Heidingsfeld');
  const [customStadiumName, setCustomStadiumName] = useState('Sportplatz am Mainbogen');
  const [primaryColor, setPrimaryColor] = useState('#0f3d2e');
  const [secondaryColor, setSecondaryColor] = useState('#f5c451');

  const leagueOptions = useMemo(() => {
    if (testMode) {
      return LEAGUE_BLUEPRINTS.map((bp) => ({
        id: bp.id,
        name: bp.name,
        region: `Tier ${bp.tier} · ${bp.region}`,
      }));
    }
    return KREISLIGA_OPTIONS;
  }, [testMode]);

  // Existing club selection
  const presetClubs = useMemo(
    () => getPresetClubsForLeague(startingLeagueId),
    [startingLeagueId],
  );
  const [selectedExistingId, setSelectedExistingId] = useState<string>(
    () => presetClubs[0]?.id ?? '',
  );

  const effectiveExistingId = presetClubs.some((c) => c.id === selectedExistingId)
    ? selectedExistingId
    : (presetClubs[0]?.id ?? '');

  const handleLeagueChange = (leagueId: string) => {
    setStartingLeagueId(leagueId);
    const nextPresets = getPresetClubsForLeague(leagueId);
    setSelectedExistingId(nextPresets[0]?.id ?? '');
  };

  const handleToggleTestMode = () => {
    setTestMode((prev) => {
      const next = !prev;
      if (!next && !KREISLIGA_OPTIONS.some((o) => o.id === startingLeagueId)) {
        handleLeagueChange(defaultLeagueId);
      }
      return next;
    });
  };

  const canStart =
    mode === 'custom'
      ? customClubName.trim().length >= 3 &&
        customShortName.trim().length >= 2 &&
        customTown.trim().length >= 2 &&
        customStadiumName.trim().length >= 3
      : Boolean(effectiveExistingId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canStart) return;
    onStartCareer({
      mode,
      startingLeagueId,
      existingClubId: mode === 'existing' ? effectiveExistingId : undefined,
      customClubName: customClubName.trim(),
      customShortName: customShortName.trim().toUpperCase().slice(0, 3),
      customTown: customTown.trim(),
      customStadiumName: customStadiumName.trim(),
      primaryColor,
      secondaryColor,
      testMode,
      relegationBattleSquad: testMode,
    });
  };

  return (
    <div className="wizard-page">
      <form className="wizard-shell" onSubmit={handleSubmit}>
        <header className="wizard-hero">
          <div className="wizard-hero__top">
            <div className="wizard-hero__eyebrow">
              <Sparkles size={14} />
              Vereinsboss {APP_VERSION} · Bayern / Raum Würzburg
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="theme-toggle-btn theme-toggle-btn--pill"
                style={
                  testMode
                    ? {
                        background: 'var(--brand-accent)',
                        color: '#ffffff',
                        borderColor: 'var(--brand-accent)',
                      }
                    : undefined
                }
                onClick={handleToggleTestMode}
              >
                <FlaskConical size={14} />
                <span>{testMode ? 'Testmodus: AN' : 'Testmodus'}</span>
              </button>
              <button
                type="button"
                className="theme-toggle-btn theme-toggle-btn--pill"
                onClick={onToggleTheme}
                aria-label={
                  theme === 'dark' ? 'Zum Tagmodus wechseln' : 'Zum Nachtmodus wechseln'
                }
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                <span>{theme === 'dark' ? 'Tag' : 'Nacht'}</span>
              </button>
            </div>
          </div>
          <h1 className="wizard-hero__title">
            Vom Kreisliga-Sportplatz in die Bundesliga
          </h1>
          <p className="wizard-hero__desc">
            Starte als Vorsitzender ganz unten in der 8. Liga. In Kreisliga &amp; Bezirksliga
            zählen Teamstimmung und Sportplatz — ab der Landesliga schaltest du Verträge,
            Aufwandsentschädigungen und eigene Scouts frei!
          </p>
        </header>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">
                <MapPin size={18} />
                {testMode
                  ? '1. Startliga frei wählen (Testmodus · Abstiegskampf-Kader)'
                  : '1. Kreisliga im Raum Würzburg wählen'}
              </h2>
              <p className="card__subtitle">
                {testMode
                  ? 'Im Testmodus kannst du in jeder Liga (1. Liga bis Kreisliga) mit einem angepassten Abstiegskampf-Kader starten und Saisons überspringen.'
                  : 'Alle 6 regionalen Kreisligen werden parallel simuliert — inklusive direkter Nachbarvereine für Spielergespräche.'}
              </p>
            </div>
          </div>

          <div className="league-choice-grid">
            {leagueOptions.map((opt) => {
              const selected = opt.id === startingLeagueId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`choice-card ${selected ? 'is-selected' : ''}`}
                  onClick={() => handleLeagueChange(opt.id)}
                >
                  <span className="choice-card__title">{opt.name}</span>
                  <span className="choice-card__sub">{opt.region}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card__header">
            <div>
              <h2 className="card__title">
                <Shield size={18} />
                2. Deinen Verein festlegen
              </h2>
              <p className="card__subtitle">
                Gründe deinen eigenen Heimatverein oder übernimm einen bestehenden Klub.
              </p>
            </div>

            <div className="segmented" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'custom'}
                className={`segmented__btn ${mode === 'custom' ? 'is-active' : ''}`}
                onClick={() => setMode('custom')}
              >
                Eigenen Heimatverein gründen
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'existing'}
                className={`segmented__btn ${mode === 'existing' ? 'is-active' : ''}`}
                onClick={() => setMode('existing')}
              >
                Bestehenden Verein übernehmen
              </button>
            </div>
          </div>

          {mode === 'custom' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'var(--bg-canvas)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <ClubCrest
                  name={customClubName || 'SV'}
                  shortName={customShortName || 'SV'}
                  primaryColor={primaryColor}
                  secondaryColor={secondaryColor}
                  size="lg"
                />
                <div>
                  <div
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 700,
                      fontSize: 18,
                    }}
                  >
                    {customClubName || 'Dein Vereinsname'}
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                    {customTown || 'Ort'} · {customStadiumName || 'Sportplatz'}
                  </div>
                </div>
              </div>

              <div className="grid-2">
                <label className="field">
                  <span className="field__label">Vereinsname</span>
                  <input
                    className="input"
                    type="text"
                    value={customClubName}
                    onChange={(e) => setCustomClubName(e.target.value)}
                    placeholder="z. B. SV Mainblick Heidingsfeld"
                    maxLength={40}
                    required
                  />
                </label>

                <label className="field">
                  <span className="field__label">Kürzel (2–3 Zeichen)</span>
                  <input
                    className="input mono"
                    type="text"
                    value={customShortName}
                    onChange={(e) => setCustomShortName(e.target.value.toUpperCase().slice(0, 3))}
                    placeholder="SVM"
                    maxLength={3}
                    required
                  />
                </label>

                <label className="field">
                  <span className="field__label">Ort / Gemeinde</span>
                  <input
                    className="input"
                    type="text"
                    value={customTown}
                    onChange={(e) => setCustomTown(e.target.value)}
                    placeholder="z. B. Höchberg"
                    maxLength={32}
                    required
                  />
                </label>

                <label className="field">
                  <span className="field__label">Name des Sportplatzes</span>
                  <input
                    className="input"
                    type="text"
                    value={customStadiumName}
                    onChange={(e) => setCustomStadiumName(e.target.value)}
                    placeholder="z. B. Sportplatz am Waldrand"
                    maxLength={40}
                    required
                  />
                </label>
              </div>

              <div className="grid-2">
                <div className="field">
                  <span className="field__label">Hauptfarbe</span>
                  <div className="swatch-row">
                    {PRIMARY_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`swatch-btn ${primaryColor === hex ? 'is-selected' : ''}`}
                        style={{ backgroundColor: hex }}
                        onClick={() => setPrimaryColor(hex)}
                        aria-label={`Hauptfarbe ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="field">
                  <span className="field__label">Zweitfarbe</span>
                  <div className="swatch-row">
                    {SECONDARY_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`swatch-btn ${secondaryColor === hex ? 'is-selected' : ''}`}
                        style={{ backgroundColor: hex }}
                        onClick={() => setSecondaryColor(hex)}
                        aria-label={`Zweitfarbe ${hex}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="preset-club-grid">
              {presetClubs.map((club) => {
                const selected = club.id === effectiveExistingId;
                return (
                  <button
                    key={club.id}
                    type="button"
                    className={`preset-club-card ${selected ? 'is-selected' : ''}`}
                    onClick={() => setSelectedExistingId(club.id)}
                  >
                    <ClubCrest
                      name={club.name}
                      shortName={club.shortName}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      size="sm"
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 14,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {club.name}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {club.town} · {club.stadiumName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <button
          type="submit"
          className="btn btn--primary btn--lg btn--block"
          disabled={!canStart}
        >
          <Users size={18} />
          Karriere in der Kreisliga starten
        </button>
      </form>
    </div>
  );
}
