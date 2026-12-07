import type {
  Club,
  ClubFinances,
  GameState,
  MemberCampaignType,
  MemberFeeTier,
  MonthlyFinanceBreakdown,
  NewsItem,
  SponsorDeal,
  SponsorProfile,
  SponsorSlotId,
} from './types.ts';
import { getClubMonthlyWages } from './contracts.ts';
import { getClubMonthlyScoutCosts } from './scouting.ts';

export const MEMBER_CAMPAIGN_COOLDOWN_WEEKS = 12;

export const MEMBER_FEE_META: Record<
  MemberFeeTier,
  {
    label: string;
    monthlyPerMember: number;
    growthMod: number;
    hint: string;
  }
> = {
  low: {
    label: 'Familienfreundlich',
    monthlyPerMember: 4.5,
    growthMod: 1.5,
    hint: '4,50 €/Mo · Mehr Zulauf & Sympathie',
  },
  standard: {
    label: 'Standard',
    monthlyPerMember: 6.0,
    growthMod: 0,
    hint: '6,00 €/Mo · Ausgewogenes Verhältnis',
  },
  ambitious: {
    label: 'Ambitioniert',
    monthlyPerMember: 8.0,
    growthMod: -1.5,
    hint: '8,00 €/Mo · Höhere Einnahmen, weniger Zulauf',
  },
};

export interface MemberCampaignConfig {
  id: MemberCampaignType;
  title: string;
  baseCost: number;
  minGain: number;
  maxGain: number;
  moodBoost: number;
  youthBoost?: boolean;
  description: string;
  effectText: string;
}

export const MEMBER_CAMPAIGNS: Record<MemberCampaignType, MemberCampaignConfig> = {
  family_day: {
    id: 'family_day',
    title: 'Schnupper- & Familientag',
    baseCost: 240,
    minGain: 8,
    maxGain: 15,
    moodBoost: 2,
    description: 'Tag der offenen Tür am Sportplatz mit Grillstand und Kinderprogramm.',
    effectText: '+8 bis +15 Mitglieder · +2 Stimmung',
  },
  local_ads: {
    id: 'local_ads',
    title: 'Orts- & Social-Media-Kampagne',
    baseCost: 520,
    minGain: 18,
    maxGain: 30,
    moodBoost: 0,
    description: 'Plakate im Ort, lokale Presse und gezielte Social-Media-Aktion.',
    effectText: '+18 bis +30 Mitglieder',
  },
  school_youth: {
    id: 'school_youth',
    title: 'Schul- & Jugendoffensive',
    baseCost: 720,
    minGain: 20,
    maxGain: 34,
    moodBoost: 1,
    youthBoost: true,
    description: 'Kooperation mit Schulen & Kindergärten – gewinnt Familien und Talente.',
    effectText: '+20 bis +34 Mitglieder · Jugend-Bonus',
  },
};

export const SPONSOR_SLOT_META: Record<
  SponsorSlotId,
  { label: string; shortLabel: string; weight: number }
> = {
  main: { label: 'Hauptsponsor (Trikot)', shortLabel: 'Hauptsponsor', weight: 1.0 },
  local: { label: 'Banden- & Lokalsponsor', shortLabel: 'Lokalsponsor', weight: 0.58 },
  regional: { label: 'Regionalpartner', shortLabel: 'Regionalpartner', weight: 0.72 },
};

export const SPONSOR_PROFILE_META: Record<
  SponsorProfile,
  { label: string; badgeClass: string; desc: string }
> = {
  safe: {
    label: 'Sicher',
    badgeClass: 'pill--green',
    desc: 'Hoher fester Monatsbetrag',
  },
  performance: {
    label: 'Erfolgsprämie',
    badgeClass: 'pill--gold',
    desc: 'Starke Saisonprämie bei Top-Platzierung',
  },
  longterm: {
    label: '2 Saisons',
    badgeClass: 'pill--neutral',
    desc: 'Langfristige Planungssicherheit',
  },
};

const LOCAL_SPONSOR_NAMES = [
  'Metzgerei Hofmann',
  'Bäckerei Mainblick',
  'Gasthof Zum Adler',
  'Elektro Bauer',
  'Schreinerei Keller',
  'Autohaus Franken',
  'Gartenbau Seifert',
  'Heizung & Sanitär Vogt',
  'Getränke-Markt Main',
  'Zimmerei Schmitt',
  'Landgasthof Krone',
  'KFZ-Meisterbetrieb Krug',
];

const REGIONAL_SPONSOR_NAMES = [
  'Brauerei Mainfranken',
  'Sparkasse Unterfranken',
  'VR-Bank Main-Rhön',
  'Franken-Energie GmbH',
  'Weingut Würzburger Stein',
  'Bauunternehmung Spessart',
  'Sport-Haus Unterfranken',
  'Versicherungskontor Bayern',
  'Logistik Franken-Nord',
  'Medizintechnik Main',
];

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function randInt(min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

function makeFinanceId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.floor(Math.random() * 100000).toString(36)}`;
}

function addFinanceNews(
  state: GameState,
  title: string,
  body: string,
  category: NewsItem['category'] = 'club',
): void {
  state.news.unshift({
    id: makeFinanceId('news'),
    season: state.season,
    matchday: state.matchday,
    title,
    body,
    category,
  });
  if (state.news.length > 30) {
    state.news = state.news.slice(0, 30);
  }
}

export function getOverdraftLimit(tier: number): number {
  const limits: Record<number, number> = {
    1: -400_000,
    2: -150_000,
    3: -50_000,
    4: -15_000,
    5: -6_000,
    6: -4_000,
    7: -2_500,
    8: -1_500,
  };
  return limits[clamp(tier, 1, 8)] ?? -1_500;
}

export function getAvailableSponsorSlots(tier: number): SponsorSlotId[] {
  return clamp(tier, 1, 8) >= 7 ? ['main', 'local'] : ['main', 'local', 'regional'];
}

export function getCampaignCost(campaign: MemberCampaignType, tier: number): number {
  const base = MEMBER_CAMPAIGNS[campaign].baseCost;
  const multMap: Record<number, number> = {
    8: 1.0,
    7: 1.35,
    6: 1.85,
    5: 2.6,
    4: 5.0,
    3: 10.0,
    2: 20.0,
    1: 35.0,
  };
  const mult = multMap[clamp(tier, 1, 8)] ?? 1.0;
  return Math.round((base * mult) / 10) * 10;
}

export function getCampaignCooldownRemaining(state: GameState, club: Club): number {
  const last = club.finances?.lastCampaignWeek;
  if (typeof last !== 'number') return 0;
  const now = state.currentWeek ?? 1;
  if (now >= last && now - last < MEMBER_CAMPAIGN_COOLDOWN_WEEKS) {
    return MEMBER_CAMPAIGN_COOLDOWN_WEEKS - (now - last);
  }
  return 0;
}

function getTierSponsorBaseMonthly(tier: number): number {
  const map: Record<number, number> = {
    8: 220,
    7: 380,
    6: 1_150,
    5: 2_600,
    4: 9_500,
    3: 42_000,
    2: 165_000,
    1: 520_000,
  };
  return map[clamp(tier, 1, 8)] ?? 220;
}

function getInitialMembersForTier(tier: number): number {
  const ranges: Record<number, [number, number]> = {
    8: [125, 165],
    7: [190, 260],
    6: [280, 390],
    5: [420, 580],
    4: [750, 1_150],
    3: [2_200, 3_600],
    2: [7_500, 14_000],
    1: [18_000, 38_000],
  };
  const [lo, hi] = ranges[clamp(tier, 1, 8)] ?? [125, 165];
  return randInt(lo, hi);
}

function pickSponsorName(slot: SponsorSlotId, usedNames: Set<string>): string {
  const pool = slot === 'local' ? LOCAL_SPONSOR_NAMES : REGIONAL_SPONSOR_NAMES;
  const unused = pool.filter((n) => !usedNames.has(n));
  const candidates = unused.length > 0 ? unused : pool;
  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  usedNames.add(picked);
  return picked;
}

function buildSponsorDeal(
  slot: SponsorSlotId,
  profile: SponsorProfile,
  tier: number,
  reputation: number,
  usedNames: Set<string>,
): SponsorDeal {
  const baseMonthly = getTierSponsorBaseMonthly(tier) * SPONSOR_SLOT_META[slot].weight;
  const repMod = 0.88 + clamp(reputation, 10, 100) / 360; // ~0.91 .. 1.16
  const variance = 0.94 + Math.random() * 0.14;
  const scaled = baseMonthly * repMod * variance;

  let monthlyIncome: number;
  let seasonBonus: number;
  let bonusTargetRank: number;
  let bonusLabel: string;
  let seasonsRemaining: number;

  if (profile === 'safe') {
    monthlyIncome = Math.max(40, Math.round((scaled * 1.12) / 10) * 10);
    seasonBonus = Math.round((scaled * 1.5) / 50) * 50;
    bonusTargetRank = 5;
    bonusLabel = 'Top-5-Prämie';
    seasonsRemaining = 1;
  } else if (profile === 'performance') {
    monthlyIncome = Math.max(30, Math.round((scaled * 0.82) / 10) * 10);
    seasonBonus = Math.max(150, Math.round((scaled * 5.2) / 50) * 50);
    bonusTargetRank = 3;
    bonusLabel = 'Top-3-Prämie';
    seasonsRemaining = 1;
  } else {
    monthlyIncome = Math.max(40, Math.round((scaled * 1.0) / 10) * 10);
    seasonBonus = Math.round((scaled * 2.2) / 50) * 50;
    bonusTargetRank = 4;
    bonusLabel = 'Top-4-Prämie';
    seasonsRemaining = 2;
  }

  return {
    id: makeFinanceId('sp'),
    slot,
    name: pickSponsorName(slot, usedNames),
    profile,
    monthlyIncome,
    seasonBonus,
    bonusTargetRank,
    bonusLabel,
    seasonsRemaining,
  };
}

export function generateSponsorOffersForClub(
  club: Club,
  tier: number,
  existingSponsors: Partial<Record<SponsorSlotId, SponsorDeal>>,
): SponsorDeal[] {
  const slots = getAvailableSponsorSlots(tier);
  const usedNames = new Set<string>(
    Object.values(existingSponsors)
      .filter((d): d is SponsorDeal => Boolean(d))
      .map((d) => d.name),
  );

  const offers: SponsorDeal[] = [];
  const profiles: SponsorProfile[] = ['safe', 'performance', 'longterm'];

  for (const slot of slots) {
    // Provide 3 fresh offers for any free slot, or 1 upgrade/alternative offer for an occupied slot
    if (!existingSponsors[slot]) {
      for (const profile of profiles) {
        offers.push(buildSponsorDeal(slot, profile, tier, club.reputation, usedNames));
      }
    }
  }

  // If all slots are occupied, still offer 2 alternative deals for the main/local slot next cycle
  if (offers.length === 0) {
    offers.push(buildSponsorDeal('main', 'performance', tier, club.reputation, usedNames));
    offers.push(buildSponsorDeal('local', 'safe', tier, club.reputation, usedNames));
  }

  return offers;
}

export function createInitialClubFinances(club: Club, tier: number): ClubFinances {
  const clampedTier = clamp(tier, 1, 8);
  const usedNames = new Set<string>();
  const mainSponsor = buildSponsorDeal('main', 'safe', clampedTier, club.reputation, usedNames);
  const sponsors: Partial<Record<SponsorSlotId, SponsorDeal>> = {
    main: mainSponsor,
  };
  const sponsorOffers = generateSponsorOffersForClub(club, clampedTier, sponsors);

  return {
    members: getInitialMembersForTier(clampedTier),
    feeTier: 'standard',
    sponsors,
    sponsorOffers,
    lastCampaignWeek: undefined,
    schoolYouthBonus: false,
    lastMonthlyBreakdown: undefined,
    seasonMonthlyNet: 0,
  };
}

export function ensureClubFinances(club: Club, tier: number): ClubFinances {
  if (
    club.finances &&
    typeof club.finances.members === 'number' &&
    club.finances.sponsors &&
    Array.isArray(club.finances.sponsorOffers)
  ) {
    return club.finances;
  }
  const created = createInitialClubFinances(club, tier);
  club.finances = created;
  return created;
}

/**
 * Calculates the monthly recurring income and running costs for a club.
 * Used both for the live Finanzen UI preview and for the 4-week settlement.
 */
export function calculateMonthlyProjection(
  club: Club,
  tier: number,
  week: number,
  scoutCosts = 0,
): MonthlyFinanceBreakdown {
  const clampedTier = clamp(tier, 1, 8);
  const finances = ensureClubFinances(club, clampedTier);
  const feeMeta = MEMBER_FEE_META[finances.feeTier] ?? MEMBER_FEE_META.standard;

  // Slightly higher member fee in higher semi-pro/pro tiers
  const tierFeeScale =
    clampedTier >= 6 ? 1.0 : clampedTier === 5 ? 1.15 : clampedTier === 4 ? 1.3 : 1.5;
  const memberIncome = Math.round(
    finances.members * feeMeta.monthlyPerMember * tierFeeScale,
  );

  const sponsorIncome = Object.values(finances.sponsors).reduce(
    (sum, deal) => sum + (deal ? deal.monthlyIncome : 0),
    0,
  );

  // Cost scaling by tier (amateur tiers stay grounded and realistic)
  const costScaleMap: Record<number, number> = {
    8: 1.0,
    7: 1.3,
    6: 1.75,
    5: 2.4,
    4: 4.5,
    3: 11.0,
    2: 26.0,
    1: 65.0,
  };
  const tierCostScale = costScaleMap[clampedTier] ?? 1.0;

  const fac = club.facilities;
  const facilitySum =
    fac.pitch +
    fac.floodlights +
    fac.dressingRooms +
    fac.clubhouse +
    fac.trainingGear +
    fac.youthPitch;

  // 1. Anlagen-Unterhalt & Pflege (Rasenpflege, Platzwart, Instandhaltung)
  const facilityMaintenance = Math.round((180 + facilitySum * 36) * tierCostScale);

  // 2. Versorgung & Energie (Flutlicht, Duschen, Vereinsheim; im Winter +18%)
  const isWinterMonth = week >= 18 && week <= 36;
  const winterFactor = isWinterMonth ? 1.18 : 1.0;
  const utilities = Math.round(
    (120 + fac.floodlights * 28 + fac.dressingRooms * 18 + fac.clubhouse * 22) *
      tierCostScale *
      winterFactor,
  );

  // 3. Jugendarbeit (U15–U19 Betrieb, Bälle, Trikots, Meldegebühren)
  const youthCosts = Math.round((140 + fac.youthPitch * 32) * tierCostScale);

  // 4. Verbandsabgaben, Versicherungen & Verwaltung
  const associationFees = Math.round(95 * tierCostScale);

  // 5. Spielergehälter / Aufwandsentschädigungen (ab Landesliga / Tier <= 6)
  const playerWages = getClubMonthlyWages(club, clampedTier);

  // 6. Scouting-Kosten (ab Landesliga / Tier <= 6)
  const cleanScoutCosts = Math.max(0, Math.round(scoutCosts));

  const totalIncome = memberIncome + sponsorIncome;
  const totalExpenses =
    facilityMaintenance +
    utilities +
    youthCosts +
    associationFees +
    playerWages +
    cleanScoutCosts;
  const netMonthly = totalIncome - totalExpenses;

  return {
    week,
    memberIncome,
    sponsorIncome,
    facilityMaintenance,
    utilities,
    youthCosts,
    associationFees,
    playerWages,
    scoutCosts: cleanScoutCosts,
    totalIncome,
    totalExpenses,
    netMonthly,
    memberDelta: 0,
    memberCount: finances.members,
  };
}

/**
 * Executes the automatic monthly (every 4 weeks) financial settlement for the user club.
 * Mutates the already-cloned GameState inside advanceWeek.
 */
export function runMonthlyFinanceSettlement(
  state: GameState,
  week: number,
): MonthlyFinanceBreakdown | null {
  if (week % 4 !== 0) return null;

  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) return null;

  const tier = userLeague.tier;
  const finances = ensureClubFinances(userClub, tier);
  const scoutCosts = getClubMonthlyScoutCosts(state);
  const projection = calculateMonthlyProjection(userClub, tier, week, scoutCosts);

  // Organic member growth / churn based on rank, mood, clubhouse, youthPitch & feeTier
  const totalClubs = Math.max(2, userLeague.standings.length);
  const rankIdx = userLeague.standings.findIndex((s) => s.clubId === userClub.id);
  const rank = rankIdx >= 0 ? rankIdx + 1 : Math.ceil(totalClubs / 2);

  let rawMemberDelta = MEMBER_FEE_META[finances.feeTier].growthMod;
  if (rank <= 3) rawMemberDelta += 2.2;
  else if (rank <= Math.ceil(totalClubs / 2)) rawMemberDelta += 0.6;
  else if (rank >= totalClubs - 2) rawMemberDelta -= 1.5;

  if (userClub.teamMood >= 75) rawMemberDelta += 1.0;
  else if (userClub.teamMood < 45) rawMemberDelta -= 1.4;

  rawMemberDelta += (userClub.facilities.clubhouse - 2) * 0.35;
  rawMemberDelta += (userClub.facilities.youthPitch - 2) * 0.25;

  // Scale slightly with club size for higher tiers
  const sizeScale = finances.members >= 1000 ? Math.min(8, finances.members / 350) : 1;
  const memberDelta = Math.round((rawMemberDelta + (Math.random() - 0.45) * 2) * sizeScale);

  const minMembers = tier >= 7 ? 50 : 120;
  finances.members = Math.max(minMembers, finances.members + memberDelta);

  // Apply cash delta (can go negative into overdraft!)
  userClub.cash += projection.netMonthly;
  state.seasonNetIncome += projection.netMonthly;
  finances.seasonMonthlyNet = (finances.seasonMonthlyNet ?? 0) + projection.netMonthly;

  const finalBreakdown: MonthlyFinanceBreakdown = {
    ...projection,
    memberDelta,
    memberCount: finances.members,
  };
  finances.lastMonthlyBreakdown = finalBreakdown;

  const sign = finalBreakdown.netMonthly >= 0 ? '+' : '';
  const memberSign = memberDelta >= 0 ? `+${memberDelta}` : `${memberDelta}`;
  addFinanceNews(
    state,
    `Monatsabrechnung: ${sign}${finalBreakdown.netMonthly.toLocaleString('de-DE')} €`,
    `Einnahmen ${finalBreakdown.totalIncome.toLocaleString('de-DE')} € (Mitglieder & Sponsoren) minus laufende Kosten ${finalBreakdown.totalExpenses.toLocaleString('de-DE')} €. Mitgliederstand: ${finances.members.toLocaleString('de-DE')} (${memberSign}).`,
    'club',
  );

  return finalBreakdown;
}

export function setMemberFeeTier(state: GameState, feeTier: MemberFeeTier): GameState {
  const next = structuredClone(state);
  const userClub = next.clubs[next.userClubId];
  if (!userClub) return state;
  const tier = next.leagues[userClub.leagueId]?.tier ?? 8;
  const finances = ensureClubFinances(userClub, tier);
  finances.feeTier = feeTier;
  return next;
}

export function runMemberCampaign(
  state: GameState,
  campaignType: MemberCampaignType,
): { state: GameState; message?: string; error?: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return { state, error: 'Verein nicht gefunden.' };
  }

  if (userClub.cash < 0) {
    return {
      state,
      error:
        'Konto im Dispo! Solange die Vereinskasse im Minus steht, können keine neuen Kampagnen finanziert werden.',
    };
  }

  const cooldown = getCampaignCooldownRemaining(state, userClub);
  if (cooldown > 0) {
    return {
      state,
      error: `Die letzte Mitglieder-Kampagne läuft noch nach (noch ${cooldown} ${cooldown === 1 ? 'Woche' : 'Wochen'} Pause).`,
    };
  }

  const cost = getCampaignCost(campaignType, userLeague.tier);
  if (userClub.cash < cost) {
    return {
      state,
      error: `Nicht genug Geld in der Vereinskasse (${cost.toLocaleString('de-DE')} € benötigt).`,
    };
  }

  const next = structuredClone(state);
  const nextClub = next.clubs[next.userClubId];
  const finances = ensureClubFinances(nextClub, userLeague.tier);
  const cfg = MEMBER_CAMPAIGNS[campaignType];

  const tierScale =
    userLeague.tier >= 7 ? 1 : userLeague.tier >= 5 ? 1.8 : userLeague.tier >= 3 ? 4 : 10;
  const gainedMembers = Math.round(randInt(cfg.minGain, cfg.maxGain) * tierScale);

  nextClub.cash -= cost;
  next.seasonNetIncome -= cost;
  finances.members += gainedMembers;
  finances.lastCampaignWeek = next.currentWeek;
  if (cfg.youthBoost) {
    finances.schoolYouthBonus = true;
  }
  if (cfg.moodBoost > 0) {
    nextClub.teamMood = clamp(nextClub.teamMood + cfg.moodBoost, 15, 98);
  }

  addFinanceNews(
    next,
    `Mitglieder-Kampagne: +${gainedMembers} neue Mitglieder!`,
    `Die Aktion „${cfg.title}“ (${cost.toLocaleString('de-DE')} €) war ein voller Erfolg – ${nextClub.name} zählt jetzt ${finances.members.toLocaleString('de-DE')} Mitglieder.`,
    'club',
  );

  return {
    state: next,
    message: `${cfg.title} erfolgreich! +${gainedMembers} neue Mitglieder gewonnen.`,
  };
}

export function acceptSponsorOffer(
  state: GameState,
  offerId: string,
): { state: GameState; message?: string; error?: string } {
  const userClub = state.clubs[state.userClubId];
  const userLeague = userClub ? state.leagues[userClub.leagueId] : undefined;
  if (!userClub || !userLeague) {
    return { state, error: 'Verein nicht gefunden.' };
  }

  const finances = ensureClubFinances(userClub, userLeague.tier);
  const offer = finances.sponsorOffers.find((o) => o.id === offerId);
  if (!offer) {
    return { state, error: 'Sponsoren-Angebot wurde nicht mehr gefunden.' };
  }

  const next = structuredClone(state);
  const nextClub = next.clubs[next.userClubId];
  const nextFinances = ensureClubFinances(nextClub, userLeague.tier);

  nextFinances.sponsors[offer.slot] = { ...offer };
  // Remove offers for the now-filled slot
  nextFinances.sponsorOffers = nextFinances.sponsorOffers.filter(
    (o) => o.slot !== offer.slot,
  );

  addFinanceNews(
    next,
    `Neuer ${SPONSOR_SLOT_META[offer.slot].shortLabel}: ${offer.name}`,
    `${offer.name} unterstützt ${nextClub.name} ab sofort mit ${offer.monthlyIncome.toLocaleString('de-DE')} €/Monat${offer.seasonBonus > 0 ? ` (+ ${offer.seasonBonus.toLocaleString('de-DE')} € ${offer.bonusLabel})` : ''}.`,
    'club',
  );

  return {
    state: next,
    message: `${offer.name} als ${SPONSOR_SLOT_META[offer.slot].shortLabel} unterschrieben!`,
  };
}

/**
 * Transitions club finances into the new season:
 * - Pays out season sponsor bonuses if target rank was achieved
 * - Decrements contract duration; auto-renews expired deals with a solid baseline partner
 *   so fast-forward players are never left without sponsor income
 * - Generates fresh alternative offers for open/new slots
 */
export function advanceFinancesForNewSeason(
  state: GameState,
  finalPosition: number,
  newTier: number,
): void {
  const userClub = state.clubs[state.userClubId];
  if (!userClub) return;

  const finances = ensureClubFinances(userClub, newTier);
  const slots = getAvailableSponsorSlots(newTier);
  const usedNames = new Set<string>();

  let totalBonus = 0;
  const bonusNames: string[] = [];

  for (const slot of Object.keys(finances.sponsors) as SponsorSlotId[]) {
    const deal = finances.sponsors[slot];
    if (!deal) continue;

    if (deal.seasonBonus > 0 && finalPosition <= deal.bonusTargetRank) {
      totalBonus += deal.seasonBonus;
      bonusNames.push(`${deal.name} (+${deal.seasonBonus.toLocaleString('de-DE')} €)`);
    }

    deal.seasonsRemaining -= 1;
    if (deal.seasonsRemaining <= 0) {
      delete finances.sponsors[slot];
    } else {
      usedNames.add(deal.name);
    }
  }

  if (totalBonus > 0) {
    userClub.cash += totalBonus;
    addFinanceNews(
      state,
      `Sponsoren-Prämien ausgezahlt: +${totalBonus.toLocaleString('de-DE')} €`,
      `Starke Saison auf Platz ${finalPosition}! Prämien von: ${bonusNames.join(', ')}.`,
      'club',
    );
  }

  // Auto-keep main sponsor slot filled with a baseline deal so quick-play never breaks
  if (!finances.sponsors.main) {
    finances.sponsors.main = buildSponsorDeal(
      'main',
      'safe',
      newTier,
      userClub.reputation,
      usedNames,
    );
  }

  // Drop regional slot if relegated back to Tier 7-8
  if (!slots.includes('regional') && finances.sponsors.regional) {
    delete finances.sponsors.regional;
  }

  finances.sponsorOffers = generateSponsorOffersForClub(
    userClub,
    newTier,
    finances.sponsors,
  );
  finances.lastCampaignWeek = undefined;
  finances.schoolYouthBonus = false;
  finances.seasonMonthlyNet = 0;
}
