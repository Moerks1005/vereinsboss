export type Position = 'TW' | 'ABW' | 'MIT' | 'STU';

export type PlayingTimeRole = 'Stammspieler' | 'Rotation' | 'Bankdrücker';

export type PlayerPersonality =
  | 'Teamplayer'
  | 'Anführer'
  | 'Spaßvogel'
  | 'Egoist'
  | 'Systemsprenger'
  | 'Lokalpatriot'
  | 'Trainingsweltmeister';

export type TrainingFocus = 'balanced' | 'technique' | 'fitness' | 'teamspirit';

export type SeasonPhase =
  | 'summer_prep'
  | 'hinrunde'
  | 'winter_break'
  | 'rueckrunde'
  | 'season_end';

export interface Player {
  id: string;
  name: string;
  age: number;
  position: Position;
  rating: number; // 1-99
  potentialMin: number;
  potentialMax: number;
  truePotential: number;
  loyalty: number; // 1-100 (Beständigkeitswunsch / Vereinstreue)
  personality: PlayerPersonality;
  form: number; // 1-100
  appearances: number;
  starts: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  playingTimeRole: PlayingTimeRole;
  joinedSeason: number;
  isTrialist?: boolean;
  injuredWeeks?: number;
  injuryName?: string;
  trainingProgress?: number;
  stamina?: number; // 0-100 (Frische / Ausdauer)
  morale?: number; // 0-100 (individuelle Zufriedenheit / Moral)
  unhappyWeeks?: number;
  wantsToLeave?: boolean;
  leaveReason?: string;
  // Verträge & Aufwandsentschädigung (ab Landesliga / Tier <= 6)
  monthlyWage?: number; // EUR pro Monat (0 im reinen Amateurfußball Tier 7-8)
  contractSeasonsLeft?: number; // Restlaufzeit in Saisons
  // Kennenlernphase / Bewertungs-Unsicherheit (erste 4 Wochen nach Verpflichtung)
  trueRating?: number; // Tatsächliche Stärke (wird über 4 Wochen aufgedeckt)
  initialEstimatedRating?: number; // Ursprüngliche Einschätzung bei Verpflichtung
  evaluationWeeksLeft?: number; // 4..0 Wochen bis finale Stärke feststeht
}

export interface Facilities {
  pitch: number; // Rasenplatz (1-10)
  floodlights: number; // Flutlicht (1-10)
  dressingRooms: number; // Kabinen & Duschen (1-10)
  clubhouse: number; // Vereinsheim (1-10)
  trainingGear: number; // Trainingsmaterial (1-10)
  youthPitch: number; // Jugendplatz (1-10)
}

export type FacilityKey = keyof Facilities;

export type MemberFeeTier = 'low' | 'standard' | 'ambitious';

export type SponsorSlotId = 'main' | 'local' | 'regional';

export type SponsorProfile = 'safe' | 'performance' | 'longterm';

export type MemberCampaignType = 'family_day' | 'local_ads' | 'school_youth';

export interface SponsorDeal {
  id: string;
  slot: SponsorSlotId;
  name: string;
  profile: SponsorProfile;
  monthlyIncome: number;
  seasonBonus: number;
  bonusTargetRank: number; // e.g. top 3 or top 5
  bonusLabel: string;
  seasonsRemaining: number;
}

export interface MonthlyFinanceBreakdown {
  week: number;
  memberIncome: number;
  sponsorIncome: number;
  facilityMaintenance: number;
  utilities: number;
  youthCosts: number;
  associationFees: number;
  playerWages?: number;
  scoutCosts?: number;
  totalIncome: number;
  totalExpenses: number;
  netMonthly: number;
  memberDelta: number;
  memberCount: number;
}

export interface ClubFinances {
  members: number;
  feeTier: MemberFeeTier;
  sponsors: Partial<Record<SponsorSlotId, SponsorDeal>>;
  sponsorOffers: SponsorDeal[];
  lastCampaignWeek?: number;
  schoolYouthBonus?: boolean;
  lastMonthlyBreakdown?: MonthlyFinanceBreakdown;
  seasonMonthlyNet: number;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  town: string;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string;
  stadiumCapacity: number;
  leagueId: string;
  isUserClub?: boolean;
  teamMood: number; // 0-100
  facilities: Facilities;
  cash: number; // Vereinskasse in EUR (kann im Dispo negativ sein)
  wageBudget: number; // 0 in Amateurligen (Tier 7-8)
  transferBudget: number; // 0 in Amateurligen (Tier 7-8)
  reputation: number; // 1-100
  players: Player[];
  finances?: ClubFinances;
}

export interface MatchFixture {
  id: string;
  leagueId: string;
  matchday: number;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number | null;
  awayGoals: number | null;
  played: boolean;
  isPlayoff?: boolean;
  isCup?: boolean;
  cupRoundName?: string;
  attendance?: number;
}

export interface MatchEventNote {
  minute: number;
  type: 'goal' | 'yellow' | 'red';
  playerName: string;
  clubId: string;
  assistPlayerName?: string;
}

export interface UserMatchReport {
  fixtureId: string;
  matchday: number;
  competitionName: string;
  isCup: boolean;
  isFriendly?: boolean;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number;
  awayGoals: number;
  attendance: number;
  grossRevenue: number;
  matchCosts: number;
  netIncome: number;
  moodDelta: number;
  events: MatchEventNote[];
}

export interface MoodEvent {
  id: string;
  matchday: number;
  playerName: string;
  personality: PlayerPersonality;
  title: string;
  description: string;
  moodDelta: number;
  formDelta?: number;
  effectSummary: string;
}

export type YouthAgeGroup = 'U15' | 'U16' | 'U17' | 'U18' | 'U19';

export type YouthPlayerOrigin = 'akademie' | 'scouting' | 'sichtungstag';

export type YouthScoutFocus = 'ALL' | Position;

export interface YouthPlayer {
  id: string;
  name: string;
  age: number;
  ageGroup: YouthAgeGroup;
  position: Position;
  rating: number;
  potentialMin: number;
  potentialMax: number;
  truePotential: number;
  personality: PlayerPersonality;
  form: number;
  goals: number;
  appearances: number;
  scoutedAtMatchday: number;
  origin: YouthPlayerOrigin;
  impatience?: number; // 0-100 (Ungeduld bei fehlender Beförderung)
  wantsPromotion?: boolean;
}

export interface YouthLeagueTeamRow {
  teamId: string;
  name: string;
  isUserTeam: boolean;
  strength: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface YouthMatchResult {
  matchday: number;
  opponentName: string;
  isHome: boolean;
  userGoals: number;
  opponentGoals: number;
  scorers: string[];
}

export interface YouthLeague {
  ageGroup: YouthAgeGroup;
  name: string;
  teams: YouthLeagueTeamRow[];
  lastResult: YouthMatchResult | null;
}

export interface YouthTeam {
  ageGroup: YouthAgeGroup;
  players: YouthPlayer[];
  league: YouthLeague;
}

export interface YouthScoutingAssignment {
  id: string;
  focus: YouthScoutFocus;
  targetGroup: YouthAgeGroup | 'ALL';
  startedMatchday: number;
  completesAtMatchday: number;
  cost: number;
}

export interface YouthAcademyState {
  teams: Record<YouthAgeGroup, YouthTeam>;
  activeScouting: YouthScoutingAssignment | null;
  scoutedProspects: YouthPlayer[];
  trialDayCandidates: YouthPlayer[];
  trialDaysUsedThisSeason: number;
  lastTrialDayMatchday: number | null;
  promotedCount: number;
  graduatedLastSeason: string[];
}

export interface LeagueDebutRule {
  tier: number;
  minAgeDirect: number;
  minAgeSpecial: number | null;
  regulationName: string;
  summary: string;
  specialNote: string | null;
}

export interface StandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

export interface League {
  id: string;
  name: string;
  shortName: string;
  tier: number; // 1 = 1. Liga ... 8 = Kreisliga
  region: string;
  isLocalCluster?: boolean;
  isAmateur: boolean; // true for Tiers 5-8 (kein Gehalts-/Transferbudget)
  promotionSpots: number;
  promotionPlayoffSpots: number;
  relegationPlayoffSpots: number;
  relegationSpots: number;
  clubIds: string[];
  fixtures: MatchFixture[];
  standings: StandingRow[];
}

export interface TrialistOffer {
  id: string;
  player: Player;
  reason: string;
  expiresMatchday: number;
}

export interface RecruitFactor {
  label: string;
  impact: 'positive' | 'neutral' | 'negative';
  detail: string;
}

export interface RecruitTalkResult {
  accepted: boolean;
  chancePercent: number;
  playerName: string;
  fromClubName: string;
  dialogue: string;
  factors: RecruitFactor[];
}

export interface NewsItem {
  id: string;
  season: number;
  matchday: number;
  title: string;
  body: string;
  category: 'match' | 'recruiting' | 'club' | 'league' | 'cup';
}

export interface CupCompetition {
  name: string;
  currentRound: number;
  roundName: string;
  fixtures: MatchFixture[];
  winnerClubId: string | null;
}

export interface SeasonSummary {
  season: number;
  leagueName: string;
  tier: number;
  finalPosition: number;
  points: number;
  promoted: boolean;
  relegated: boolean;
  cupResult: string;
}

export interface PendingTransfer {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  rating: number;
  age: number;
  fromClubId: string;
  fromClubName: string;
  targetWindow: 'summer' | 'winter';
  agreedWeek: number;
  offeredWage?: number;
  contractSeasons?: number;
  estimatedRating?: number;
}

export interface FriendlyFixture {
  id: string;
  week: number;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number | null;
  awayGoals: number | null;
  played: boolean;
  attendance?: number;
}

export interface PlayerDeparture {
  playerId: string;
  playerName: string;
  position: Position;
  rating: number;
  isYouth: boolean;
  ageGroup?: YouthAgeGroup;
  destinationClubName: string;
  reason: string;
}

export interface WeeklyTrainingReport {
  week: number;
  focus: TrainingFocus;
  moodDelta: number;
  formAvgDelta: number;
  avgStamina?: number;
  staminaAvgDelta?: number;
  developedPlayers: {
    playerId: string;
    playerName: string;
    oldRating: number;
    newRating: number;
    isWonderkid: boolean;
  }[];
  evaluatedPlayers?: {
    playerId: string;
    playerName: string;
    estimatedRating: number;
    finalRating: number;
  }[];
  injuries: {
    playerId: string;
    playerName: string;
    injuryName: string;
    weeks: number;
  }[];
  recoveredPlayers: string[];
}

export interface ClubAlert {
  id: string;
  type:
    | 'player_unhappy'
    | 'youth_impatient'
    | 'finance_negative'
    | 'council_request'
    | 'scout_report';
  severity: 'warning' | 'danger';
  title: string;
  message: string;
  actionLabel: string;
  targetTab: 'squad' | 'youth' | 'club' | 'recruiting';
  targetClubSubTab?: 'finances' | 'events' | 'history';
}

// --- Mannschaftsrat (Team Council) ---
export type CouncilResponseChoice = 'full' | 'partial' | 'none';

export interface TeamCouncilOption {
  choice: CouncilResponseChoice;
  label: string;
  description: string;
  cost: number;
  moodDelta: number;
  moraleDelta: number;
  staminaDelta?: number;
  formDelta?: number;
  facilityBoost?: FacilityKey;
}

export interface TeamCouncilRequest {
  id: string;
  scope?: 'minor' | 'major';
  category:
    | 'kits'
    | 'training_gear'
    | 'pitch'
    | 'dressing_rooms'
    | 'clubhouse'
    | 'youth_pitch'
    | 'bonus'
    | 'physio'
    | 'team_trip'
    | 'floodlights';
  title: string;
  spokespersonName: string;
  message: string;
  createdWeek: number;
  expiresWeek: number;
  options: Record<CouncilResponseChoice, TeamCouncilOption>;
}

// --- Senior Scouting (ab Landesliga / Tier <= 6) ---
export type ScoutAgeFocus = 'any' | 'young' | 'prime' | 'experienced';
export type ScoutScope = 'same_league' | 'neighboring' | 'higher_league';

export interface ScoutAssignment {
  id: string;
  position: 'ALL' | Position;
  ageFocus: ScoutAgeFocus;
  scope: ScoutScope;
  startedWeek: number;
  completesAtWeek: number;
}

export interface SeniorScout {
  id: string;
  name: string;
  level: 1 | 2 | 3; // 1 = Regional-Scout (±15%), 2 = Verbands-Scout (±10%), 3 = Chef-Scout (±5%)
  title: string;
  monthlyCost: number;
  accuracyPercent: number; // max error % (15, 10, 5)
  activeAssignment: ScoutAssignment | null;
}

export interface ScoutReportEntry {
  playerId: string;
  clubId: string;
  clubName: string;
  leagueName: string;
  playerName: string;
  position: Position;
  age: number;
  estimatedRating: number;
  accuracyPercent: number;
  playingTimeRole: PlayingTimeRole;
  expectedWage: number;
  recommendation: string;
}

export interface ScoutReport {
  id: string;
  scoutName: string;
  scoutLevel: 1 | 2 | 3;
  completedWeek: number;
  season: number;
  focusLabel: string;
  entries: ScoutReportEntry[];
}

export interface ScoutedPlayerIntel {
  estimatedRating: number;
  accuracyPercent: number;
  scoutedWeek: number;
  scoutedSeason: number;
}

export interface SeniorScoutingState {
  hiredScouts: SeniorScout[];
  availableCandidates: Omit<SeniorScout, 'activeAssignment'>[];
  reports: ScoutReport[];
  scoutedPlayers: Record<string, ScoutedPlayerIntel>;
}

// --- Vereinshistorie & Rekorde ---
export interface AllTimePlayerRecord {
  playerId: string;
  name: string;
  position: Position;
  joinedSeason: number;
  lastSeason: number;
  seasonsAtClub: number;
  appearances: number;
  starts: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
  peakRating: number;
  isActive: boolean;
}

export interface MatchRecordEntry {
  score: string;
  opponent: string;
  season: number;
  matchday: number;
  competition: string;
  goalDiff: number;
}

export interface ClubRecords {
  totalMatches: number;
  totalWins: number;
  totalDraws: number;
  totalLosses: number;
  totalGoalsFor: number;
  totalGoalsAgainst: number;
  highestWin: MatchRecordEntry | null;
  highestLoss: MatchRecordEntry | null;
  highestAttendance: {
    attendance: number;
    opponent: string;
    season: number;
    competition: string;
  } | null;
  bestLeagueTier: number;
  bestLeagueName: string;
  promotions: number;
  relegations: number;
  championships: number;
  cupTitles: number;
  longestWinStreak: number;
  currentWinStreak: number;
  longestUnbeatenStreak: number;
  currentUnbeatenStreak: number;
  mostGoalsInSeason: {
    playerName: string;
    goals: number;
    season: number;
    leagueName: string;
  } | null;
  mostAssistsInSeason: {
    playerName: string;
    assists: number;
    season: number;
    leagueName: string;
  } | null;
  playerStats: Record<string, AllTimePlayerRecord>;
}

export interface WeeklySummary {
  week: number;
  weekLabel: string;
  phaseLabel: string;
  training: WeeklyTrainingReport;
  totalMoodDelta?: number;
  moodBreakdown?: { label: string; delta: number }[];
  matchReports: UserMatchReport[];
  moodEvents: MoodEvent[];
  transferArrivals: string[];
  departures?: PlayerDeparture[];
  monthlyFinance?: MonthlyFinanceBreakdown;
  alerts?: ClubAlert[];
  newTrialists: string[];
  notes: string[];
}

export interface UpcomingWeekEvent {
  week: number;
  weekLabel: string;
  phaseLabel: string;
  type: 'league' | 'cup' | 'friendly' | 'transfer_open' | 'transfer_close' | 'break';
  title: string;
  detail: string;
  opponentClubId?: string;
  opponentName?: string;
  isHome?: boolean;
  matchday?: number;
  cupRound?: number;
}

export interface GameState {
  version: number;
  season: number;
  currentWeek: number; // 1..52
  matchday: number;
  maxMatchdays: number;
  phase: 'in_season' | 'season_end';
  userClubId: string;
  regionFocus: string;
  leagues: Record<string, League>;
  leagueOrder: string[];
  clubs: Record<string, Club>;
  trialists: TrialistOffer[];
  talkedPlayerIds: Record<string, number>; // playerId -> matchday of last talk
  trainingFocus: TrainingFocus;
  pendingTransfers: PendingTransfer[];
  scheduledFriendlies: FriendlyFixture[];
  lastWeekSummaries: WeeklySummary[];
  matchdayWeeks: Record<number, number>; // matchday -> week
  cupRoundWeeks: Record<number, number>; // cupRound -> week
  cup: CupCompetition;
  news: NewsItem[];
  history: SeasonSummary[];
  lastUserMatchReport: UserMatchReport | null;
  lastMoodEvent: MoodEvent | null;
  recentMoodEvents: MoodEvent[];
  moodEventDryStreak: number;
  lastTeamEventMatchday?: number;
  youthAcademy: YouthAcademyState;
  seasonAttendanceTotal: number;
  seasonHomeMatches: number;
  seasonNetIncome: number;
  // Neue Systeme (v0.5.0)
  activeCouncilRequest?: TeamCouncilRequest | null;
  lastCouncilRequestWeek?: number;
  councilMajorCountThisSeason?: number;
  councilMinorCountThisSeason?: number;
  scouting?: SeniorScoutingState;
  clubRecords?: ClubRecords;
  testModeEnabled?: boolean;
}

export interface DataPackExport {
  version: number;
  name: string;
  regionFocus: string;
  leagues: {
    id: string;
    name: string;
    shortName: string;
    tier: number;
    region: string;
  }[];
  clubs: {
    id: string;
    name: string;
    shortName: string;
    town: string;
    stadiumName: string;
    primaryColor: string;
    secondaryColor: string;
    leagueId: string;
  }[];
}

export interface NewGameConfig {
  mode: 'custom' | 'existing';
  startingLeagueId: string;
  existingClubId?: string;
  customClubName: string;
  customShortName: string;
  customTown: string;
  customStadiumName: string;
  primaryColor: string;
  secondaryColor: string;
  testMode?: boolean;
  relegationBattleSquad?: boolean;
}
