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
  cash: number; // Vereinskasse in EUR
  wageBudget: number; // 0 in Amateurligen (Tier 5-8)
  transferBudget: number; // 0 in Amateurligen (Tier 5-8)
  reputation: number; // 1-100
  players: Player[];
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

export interface WeeklyTrainingReport {
  week: number;
  focus: TrainingFocus;
  moodDelta: number;
  formAvgDelta: number;
  developedPlayers: {
    playerId: string;
    playerName: string;
    oldRating: number;
    newRating: number;
    isWonderkid: boolean;
  }[];
  injuries: {
    playerId: string;
    playerName: string;
    injuryName: string;
    weeks: number;
  }[];
  recoveredPlayers: string[];
}

export interface WeeklySummary {
  week: number;
  weekLabel: string;
  phaseLabel: string;
  training: WeeklyTrainingReport;
  matchReports: UserMatchReport[];
  moodEvents: MoodEvent[];
  transferArrivals: string[];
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
}
