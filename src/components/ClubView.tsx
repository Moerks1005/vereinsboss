import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Coins,
  Download,
  Handshake,
  HeartHandshake,
  History,
  Info,
  MapPin,
  Megaphone,
  RotateCcw,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import type {
  DataPackExport,
  FacilityKey,
  GameState,
  MemberCampaignType,
  MemberFeeTier,
} from '../engine/types';
import { getFacilityScore } from '../engine/generator';
import {
  FACILITY_META,
  getFacilityUpgradeCost,
  getLeagueAverageFacilityScore,
} from '../engine/amateurSystem';
import {
  MEMBER_CAMPAIGNS,
  MEMBER_FEE_META,
  SPONSOR_PROFILE_META,
  SPONSOR_SLOT_META,
  calculateMonthlyProjection,
  ensureClubFinances,
  getAvailableSponsorSlots,
  getCampaignCooldownRemaining,
  getCampaignCost,
  getOverdraftLimit,
} from '../engine/finances';
import { exportDataPack } from '../engine/storage';
import { getClubMonthlyWages, getTierContractStageLabel, hasContractsForTier } from '../engine/contracts';
import { getClubMonthlyScoutCosts } from '../engine/scouting';
import { getTeamCouncilMembers } from '../engine/teamCouncil';
import { ClubHistoryView } from './ClubHistoryView';
import { formatEuro, getMoodLabel } from './formatters';

export type ClubSubTab = 'facilities' | 'finances' | 'events' | 'history' | 'career';

interface ClubViewProps {
  state: GameState;
  initialSubTab?: ClubSubTab;
  onUpgradeFacility: (key: FacilityKey) => void;
  onOrganizeEvent: (eventType: 'stammtisch' | 'trainingslager' | 'vereinsfest') => void;
  onChangeMemberFeeTier: (feeTier: MemberFeeTier) => void;
  onRunMemberCampaign: (campaign: MemberCampaignType) => void;
  onAcceptSponsorOffer: (offerId: string) => void;
  onImportDataPack: (pack: DataPackExport) => void;
  onResetCareer: () => void;
  onOpenCouncilModal: () => void;
  onOpenTestMode: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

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
  initialSubTab,
  onUpgradeFacility,
  onOrganizeEvent,
  onChangeMemberFeeTier,
  onRunMemberCampaign,
  onAcceptSponsorOffer,
  onImportDataPack,
  onResetCareer,
  onOpenCouncilModal,
  onOpenTestMode,
  onNotify,
}: ClubViewProps) {
  const userClub = state.clubs[state.userClubId];
  const userLeague = state.leagues[userClub.leagueId];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<ClubSubTab>(
    initialSubTab ?? 'finances',
  );

  const facilityScore = getFacilityScore(userClub.facilities);
  const leagueAvgFacility = getLeagueAverageFacilityScore(state, userLeague.id);
  const moodInfo = getMoodLabel(userClub.teamMood);

  const finances = ensureClubFinances(userClub, userLeague.tier);
  const scoutCosts = getClubMonthlyScoutCosts(state);
  const monthlyProj = calculateMonthlyProjection(
    userClub,
    userLeague.tier,
    state.currentWeek ?? 1,
    scoutCosts,
  );
  const councilMembers = getTeamCouncilMembers(userClub);
  const activeCouncil = state.activeCouncilRequest;
  const overdraftLimit = getOverdraftLimit(userLeague.tier);
  const isOverdrawn = userClub.cash < 0;
  const campaignCooldown = getCampaignCooldownRemaining(state, userClub);
  const sponsorSlots = getAvailableSponsorSlots(userLeague.tier);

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
        'Aktuelle Karriere wirklich löschen und eine neue Karriere starten?',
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
            className={`pill tnum ${isOverdrawn ? 'pill--crimson' : 'pill--green'}`}
            style={{ fontSize: 11.5, padding: '2px 8px' }}
            title={
              isOverdrawn
                ? `Vereinskasse im Dispo (Limit ${formatEuro(overdraftLimit)})`
                : 'Vereinskasse'
            }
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

      {/* Compact 5 Sub-Tabs */}
      <nav
        className="segmented"
        role="tablist"
        aria-label="Vereinsbereiche"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          width: '100%',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'finances'}
          className={`segmented__btn ${activeTab === 'finances' ? 'is-active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            padding: '6px 3px',
            fontSize: 11.5,
          }}
          onClick={() => setActiveTab('finances')}
        >
          <Coins size={12} aria-hidden="true" />
          <span>Finanzen</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'facilities'}
          className={`segmented__btn ${activeTab === 'facilities' ? 'is-active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            padding: '6px 3px',
            fontSize: 11.5,
          }}
          onClick={() => setActiveTab('facilities')}
        >
          <Wrench size={12} aria-hidden="true" />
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
            gap: 3,
            padding: '6px 3px',
            fontSize: 11.5,
          }}
          onClick={() => setActiveTab('events')}
        >
          <HeartHandshake size={12} aria-hidden="true" />
          <span>Team</span>
          {activeCouncil && (
            <span className="pill pill--gold" style={{ fontSize: 9.5, padding: '0px 4px' }}>
              !
            </span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'history'}
          className={`segmented__btn ${activeTab === 'history' ? 'is-active' : ''}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            padding: '6px 3px',
            fontSize: 11.5,
          }}
          onClick={() => setActiveTab('history')}
        >
          <History size={12} aria-hidden="true" />
          <span>Historie</span>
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
            gap: 3,
            padding: '6px 3px',
            fontSize: 11.5,
          }}
          onClick={() => setActiveTab('career')}
        >
          <Building2 size={12} aria-hidden="true" />
          <span>Daten</span>
        </button>
      </nav>

      {/* TAB 0: FINANZEN (Monatsbilanz, Mitglieder & Kampagnen, Sponsoren) */}
      {activeTab === 'finances' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {isOverdrawn && (
            <div
              className="card"
              style={{
                padding: '10px 12px',
                borderColor: 'var(--accent-crimson)',
                background: 'var(--accent-crimson-soft)',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <AlertTriangle size={18} style={{ color: 'var(--accent-crimson)', flexShrink: 0 }} />
              <div style={{ fontSize: 12.5, lineHeight: 1.4 }}>
                <strong style={{ color: 'var(--accent-crimson)' }}>
                  Konto im Dispo ({formatEuro(userClub.cash)} / Limit {formatEuro(overdraftLimit)})
                </strong>
                <div style={{ color: 'var(--text-secondary)' }}>
                  Ausbauten, Events und Kampagnen sind gesperrt, bis die Vereinskasse wieder im Plus ist.
                </div>
              </div>
            </div>
          )}

          {/* 1. Monatsbilanz */}
          <section className="card" style={{ padding: '12px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 10,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 className="card__title" style={{ fontSize: 15, margin: 0 }}>
                  <Coins size={15} />
                  Monatsbilanz (alle 4 Wochen)
                </h2>
                <p className="card__subtitle" style={{ margin: '2px 0 0', fontSize: 11.5 }}>
                  Heimspiele, Ausschank &amp; Pokalprämien kommen zusätzlich am Spieltag dazu.
                </p>
              </div>
              <span
                className={`pill tnum ${
                  monthlyProj.netMonthly >= 0 ? 'pill--green' : 'pill--crimson'
                }`}
                style={{ fontSize: 12, padding: '3px 9px' }}
              >
                Monatssaldo:{' '}
                {monthlyProj.netMonthly >= 0 ? '+' : ''}
                {formatEuro(monthlyProj.netMonthly)}
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 10,
              }}
            >
              <div
                style={{
                  padding: '9px 11px',
                  borderRadius: 8,
                  background: 'var(--bg-subtle, rgba(16, 185, 129, 0.06))',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 12.5,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--brand-accent)' }}>
                  Laufende Einnahmen (+{formatEuro(monthlyProj.totalIncome)})
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Mitglieder ({finances.members.toLocaleString('de-DE')})
                  </span>
                  <strong className="tnum">+{formatEuro(monthlyProj.memberIncome)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Sponsoren (fix)</span>
                  <strong className="tnum">+{formatEuro(monthlyProj.sponsorIncome)}</strong>
                </div>
              </div>

              <div
                style={{
                  padding: '9px 11px',
                  borderRadius: 8,
                  background: 'var(--bg-subtle, rgba(220, 38, 38, 0.04))',
                  border: '1px solid var(--border-subtle)',
                  fontSize: 12.5,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--accent-crimson)' }}>
                  Laufende Kosten (−{formatEuro(monthlyProj.totalExpenses)})
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Anlagen-Unterhalt</span>
                  <strong className="tnum">−{formatEuro(monthlyProj.facilityMaintenance)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Versorgung &amp; Energie</span>
                  <strong className="tnum">−{formatEuro(monthlyProj.utilities)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Jugendarbeit (U15–U19)</span>
                  <strong className="tnum">−{formatEuro(monthlyProj.youthCosts)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Verband &amp; Spielbetrieb</span>
                  <strong className="tnum">−{formatEuro(monthlyProj.associationFees)}</strong>
                </div>
                {(monthlyProj.playerWages ?? 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {userLeague.tier >= 5 ? 'Aufwandsentschädigungen' : 'Spielergehälter'}
                    </span>
                    <strong className="tnum">−{formatEuro(monthlyProj.playerWages ?? 0)}</strong>
                  </div>
                )}
                {(monthlyProj.scoutCosts ?? 0) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Scouting-Abteilung</span>
                    <strong className="tnum">−{formatEuro(monthlyProj.scoutCosts ?? 0)}</strong>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 2. Vereinsmitglieder & Kampagnen */}
          <section className="card" style={{ padding: '12px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 8,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h2 className="card__title" style={{ fontSize: 15, margin: 0 }}>
                  <Users size={15} />
                  Vereinsmitglieder ({finances.members.toLocaleString('de-DE')})
                </h2>
                <p className="card__subtitle" style={{ margin: '2px 0 0', fontSize: 11.5 }}>
                  {MEMBER_FEE_META[finances.feeTier].hint}
                  {finances.lastMonthlyBreakdown && (
                    <>
                      {' · '}Letzter Monat:{' '}
                      {finances.lastMonthlyBreakdown.memberDelta >= 0 ? '+' : ''}
                      {finances.lastMonthlyBreakdown.memberDelta}
                    </>
                  )}
                </p>
              </div>
              {campaignCooldown > 0 && (
                <span className="pill pill--neutral tnum" style={{ fontSize: 11 }}>
                  Kampagnen-Pause: {campaignCooldown} Wo.
                </span>
              )}
            </div>

            {/* 3-Tier Member Fee Selector */}
            <div
              className="segmented"
              role="radiogroup"
              aria-label="Mitgliedsbeitrag wählen"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                width: '100%',
                marginBottom: 10,
              }}
            >
              {(['low', 'standard', 'ambitious'] as MemberFeeTier[]).map((tierKey) => {
                const meta = MEMBER_FEE_META[tierKey];
                return (
                  <button
                    key={tierKey}
                    type="button"
                    role="radio"
                    aria-checked={finances.feeTier === tierKey}
                    className={`segmented__btn ${finances.feeTier === tierKey ? 'is-active' : ''}`}
                    style={{ fontSize: 11.5, padding: '5px 4px' }}
                    onClick={() => onChangeMemberFeeTier(tierKey)}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>

            {/* 3 Member Campaigns */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                gap: 8,
              }}
            >
              {(['family_day', 'local_ads', 'school_youth'] as MemberCampaignType[]).map(
                (campId) => {
                  const cfg = MEMBER_CAMPAIGNS[campId];
                  const cost = getCampaignCost(campId, userLeague.tier);
                  const disabled =
                    isOverdrawn || campaignCooldown > 0 || userClub.cash < cost;
                  return (
                    <div
                      key={campId}
                      style={{
                        padding: '9px 10px',
                        borderRadius: 8,
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 6,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 12.5 }}>{cfg.title}</div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--brand-accent)',
                            fontWeight: 600,
                            marginTop: 2,
                          }}
                        >
                          {cfg.effectText}
                        </div>
                        <div
                          style={{
                            fontSize: 11,
                            color: 'var(--text-muted)',
                            marginTop: 3,
                            lineHeight: 1.35,
                          }}
                        >
                          {cfg.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={disabled}
                        onClick={() => onRunMemberCampaign(campId)}
                        style={{ width: '100%', justifyContent: 'center' }}
                      >
                        <Megaphone size={13} />
                        <span className="tnum">Starten ({formatEuro(cost)})</span>
                      </button>
                    </div>
                  );
                },
              )}
            </div>
          </section>

          {/* 3. Lokale & Regionale Sponsoren */}
          <section className="card" style={{ padding: '12px' }}>
            <div style={{ marginBottom: 8 }}>
              <h2 className="card__title" style={{ fontSize: 15, margin: 0 }}>
                <Handshake size={15} />
                Lokale &amp; regionale Sponsoren
              </h2>
              <p className="card__subtitle" style={{ margin: '2px 0 0', fontSize: 11.5 }}>
                Sponsoren zahlen monatlich fix plus Saison-Prämie bei guter Platzierung.
              </p>
            </div>

            {/* Active Sponsor Slots */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: 8,
                marginBottom: finances.sponsorOffers.length > 0 ? 12 : 0,
              }}
            >
              {sponsorSlots.map((slot) => {
                const deal = finances.sponsors[slot];
                const slotMeta = SPONSOR_SLOT_META[slot];
                return (
                  <div
                    key={slot}
                    style={{
                      padding: '9px 10px',
                      borderRadius: 8,
                      border: '1px solid var(--border-subtle)',
                      background: deal ? 'var(--bg-subtle)' : 'transparent',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                        marginBottom: 4,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: 'var(--text-muted)',
                          textTransform: 'uppercase',
                          letterSpacing: '0.03em',
                        }}
                      >
                        {slotMeta.shortLabel}
                      </span>
                      {deal ? (
                        <span className="pill pill--green tnum" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                          {deal.seasonsRemaining} {deal.seasonsRemaining === 1 ? 'Saison' : 'Saisons'}
                        </span>
                      ) : (
                        <span className="pill pill--gold" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                          Frei
                        </span>
                      )}
                    </div>
                    {deal ? (
                      <>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{deal.name}</div>
                        <div className="tnum" style={{ fontSize: 12, color: 'var(--brand-accent)', fontWeight: 600, marginTop: 2 }}>
                          +{formatEuro(deal.monthlyIncome)} / Monat
                        </div>
                        {deal.seasonBonus > 0 && (
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                            {deal.bonusLabel}: +{formatEuro(deal.seasonBonus)} (Platz 1–{deal.bonusTargetRank})
                          </div>
                        )}
                      </>
                    ) : (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Kein Partner aktiv – wähle unten ein Angebot aus.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Available Sponsor Offers */}
            {finances.sponsorOffers.length > 0 && (
              <div>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    marginBottom: 6,
                    color: 'var(--text-secondary)',
                  }}
                >
                  Verfügbare Sponsoren-Angebote ({finances.sponsorOffers.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {finances.sponsorOffers.map((offer) => {
                    const profMeta = SPONSOR_PROFILE_META[offer.profile];
                    const slotMeta = SPONSOR_SLOT_META[offer.slot];
                    const replacing = Boolean(finances.sponsors[offer.slot]);
                    return (
                      <div
                        key={offer.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13 }}>{offer.name}</strong>
                            <span className="pill pill--neutral" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                              {slotMeta.shortLabel}
                            </span>
                            <span className={`pill ${profMeta.badgeClass}`} style={{ fontSize: 10.5, padding: '1px 6px' }}>
                              {profMeta.label}
                            </span>
                          </div>
                          <div className="tnum" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                            <strong>+{formatEuro(offer.monthlyIncome)}/Mo.</strong>
                            {offer.seasonBonus > 0 && (
                              <>
                                {' · '}
                                {offer.bonusLabel}: +{formatEuro(offer.seasonBonus)} (Top {offer.bonusTargetRank})
                              </>
                            )}
                            {' · '}
                            Laufzeit: {offer.seasonsRemaining}{' '}
                            {offer.seasonsRemaining === 1 ? 'Saison' : 'Saisons'}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => onAcceptSponsorOffer(offer.id)}
                        >
                          {replacing ? 'Wechseln' : 'Unterschreiben'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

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

      {/* TAB 2: TEAM, MANNSCHAFTSRAT & EVENTS */}
      {activeTab === 'events' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Mannschaftsrat Card */}
          <section className="card" style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <h2 className="card__title" style={{ fontSize: 14, margin: 0 }}>
                <Users size={15} />
                Mannschaftsrat
              </h2>
              <span className={`pill ${activeCouncil ? 'pill--gold' : 'pill--neutral'}`} style={{ fontSize: 11 }}>
                {activeCouncil ? 'Offener Wunsch!' : 'Ruhig'}
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {councilMembers.map((m, idx) => (
                <span key={m.id} className="pill pill--neutral" style={{ fontSize: 11.5 }}>
                  {idx === 0 ? '© ' : ''}
                  {m.name} ({m.position})
                </span>
              ))}
            </div>

            {activeCouncil ? (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--accent-gold-soft)',
                  border: '1px solid var(--accent-gold-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{activeCouncil.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {activeCouncil.message}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={onOpenCouncilModal}
                >
                  Wunsch beantworten
                </button>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Der Mannschaftsrat meldet sich gelegentlich mit kleineren Wünschen (Kabinenparty,
                Leibchen, Tape) sowie 1–2× pro Saison mit größeren Vorschlägen, die direkt
                Bereiche deiner Sportanlage ausbauen.
              </div>
            )}
          </section>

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
        </div>
      )}

      {/* TAB 3: VEREINSHISTORIE & REKORDE */}
      {activeTab === 'history' && <ClubHistoryView state={state} />}

      {/* TAB 4: DATEN, STATUS & TESTMODUS */}
      {activeTab === 'career' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {/* Contract & League Tier Stage Info */}
          <div
            className={`info-banner ${hasContractsForTier(userLeague.tier) ? 'info-banner--gold' : ''}`}
            style={{ padding: '8px 11px', fontSize: 12, gap: 8 }}
          >
            {hasContractsForTier(userLeague.tier) ? (
              <Building2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            ) : (
              <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            )}
            <div>
              <strong>
                {getTierContractStageLabel(userLeague.tier)} ({userLeague.name}):
              </strong>{' '}
              {hasContractsForTier(userLeague.tier) ? (
                <>
                  Verträge &amp; Scouts freigeschaltet · Aktuelle Gehaltskosten:{' '}
                  <strong className="tnum">
                    {formatEuro(getClubMonthlyWages(userClub, userLeague.tier))}/Monat
                  </strong>
                  .
                </>
              ) : (
                <>
                  Kein Gehalt – Stimmung &amp; Sportplatz überzeugen Spieler. Ab der Landesliga
                  werden Verträge &amp; Scouts freigeschaltet.
                </>
              )}
            </div>
          </div>

          {/* Data Pack, Testmodus & Save Management */}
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
                Datenpaket, Testmodus &amp; Spielstand
              </h2>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Auto-Save aktiv</span>
            </div>

            <div className="action-row" style={{ gap: 6, flexWrap: 'wrap' }}>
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
                className={`btn btn--sm ${state.testModeEnabled ? 'btn--primary' : 'btn--secondary'}`}
                style={{ fontSize: 12, padding: '6px 10px' }}
                onClick={onOpenTestMode}
              >
                Testmodus {state.testModeEnabled ? '(Aktiv)' : ''}
              </button>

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
