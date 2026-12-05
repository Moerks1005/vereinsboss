import type { SeasonPhase } from './types.ts';

export const TOTAL_SEASON_WEEKS = 52;
export const SUMMER_WINDOW_START_WEEK = 1;
export const SUMMER_WINDOW_END_WEEK = 9;
export const WINTER_WINDOW_START_WEEK = 27;
export const WINTER_WINDOW_END_WEEK = 31;

export interface WeekInfo {
  season: number;
  week: number; // 1..52
  kw: number; // ISO calendar week (KW 27..52, then KW 1..26)
  year: number;
  seasonLabel: string; // e.g. "2025/26"
  monthIndex: number; // 0..11
  monthName: string; // e.g. "Juli"
  shortDateRange: string; // e.g. "01.–07. Jul"
  weekLabel: string; // e.g. "KW 27 · 01.–07. Jul"
  phase: SeasonPhase;
  phaseLabel: string;
  isSummerBreak: boolean;
  isWinterBreak: boolean;
}

export interface TransferWindowStatus {
  isOpen: boolean;
  windowId: 'summer' | 'winter' | null;
  windowName: string | null;
  weeksRemaining: number;
  weeksUntilNext: number;
  nextWindowId: 'summer' | 'winter';
  nextWindowName: string;
  nextWindowStartWeek: number;
}

export interface SeasonScheduleMap {
  matchdayWeeks: Record<number, number>; // matchday -> week (1..51)
  weekToMatchday: Record<number, number>; // week -> matchday
  cupRoundWeeks: Record<number, number>; // cupRound (1..5) -> week
  weekToCupRound: Record<number, number>; // week -> cupRound
  breakWeeks: number[];
}

const MONTH_NAMES_DE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

const MONTH_SHORT_DE = [
  'Jan',
  'Feb',
  'Mär',
  'Apr',
  'Mai',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Okt',
  'Nov',
  'Dez',
] as const;

export const PHASE_LABELS: Record<SeasonPhase, string> = {
  summer_prep: 'Sommervorbereitung',
  hinrunde: 'Hinrunde',
  winter_break: 'Winterpause',
  rueckrunde: 'Rückrunde',
  season_end: 'Saisonabschluss',
};

export const CUP_ROUND_DEFAULT_WEEKS: Record<number, number> = {
  1: 5, // 1. Hauptrunde – Anfang August (Pokalauftakt)
  2: 14, // Achtelfinale – Anfang Oktober
  3: 21, // Viertelfinale – Ende November
  4: 39, // Halbfinale – Ende März / Ostern
  5: 48, // Finale – Ende Mai (Tag der Amateure)
};

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function clampWeek(week: number): number {
  return Math.max(1, Math.min(TOTAL_SEASON_WEEKS, Math.floor(week)));
}

export function getSeasonPhaseForWeek(week: number): SeasonPhase {
  const w = clampWeek(week);
  if (w <= 5) return 'summer_prep';
  if (w <= 24) return 'hinrunde';
  if (w <= 32) return 'winter_break';
  if (w <= 51) return 'rueckrunde';
  return 'season_end';
}

export function getWeekInfo(season: number, week: number): WeekInfo {
  const w = clampWeek(week);
  const startYear = 2024 + Math.max(1, Math.floor(season));
  const endYearShort = String(startYear + 1).slice(-2);
  const seasonLabel = `${startYear}/${endYearShort}`;

  // Week 1 = July 1..7 of startYear; each week advances by 7 days
  const startDate = new Date(Date.UTC(startYear, 6, 1 + (w - 1) * 7));
  const endDate = new Date(Date.UTC(startYear, 6, 1 + (w - 1) * 7 + 6));

  const startDay = startDate.getUTCDate();
  const startMonth = startDate.getUTCMonth();
  const endDay = endDate.getUTCDate();
  const endMonth = endDate.getUTCMonth();

  const kw = w <= 26 ? w + 26 : w - 26;
  const shortDateRange =
    startMonth === endMonth
      ? `${pad2(startDay)}.–${pad2(endDay)}. ${MONTH_SHORT_DE[startMonth]}`
      : `${pad2(startDay)}. ${MONTH_SHORT_DE[startMonth]}–${pad2(endDay)}. ${MONTH_SHORT_DE[endMonth]}`;

  const weekLabel = `KW ${pad2(kw)} · ${shortDateRange}`;
  const phase = getSeasonPhaseForWeek(w);

  return {
    season,
    week: w,
    kw,
    year: startDate.getUTCFullYear(),
    seasonLabel,
    monthIndex: startMonth,
    monthName: MONTH_NAMES_DE[startMonth],
    shortDateRange,
    weekLabel,
    phase,
    phaseLabel: PHASE_LABELS[phase],
    isSummerBreak: w >= 1 && w <= 5,
    isWinterBreak: w >= 25 && w <= 32,
  };
}

export function getTransferWindowStatus(week: number): TransferWindowStatus {
  const w = clampWeek(week);

  if (w >= SUMMER_WINDOW_START_WEEK && w <= SUMMER_WINDOW_END_WEEK) {
    return {
      isOpen: true,
      windowId: 'summer',
      windowName: 'Wechselperiode I (Sommer)',
      weeksRemaining: SUMMER_WINDOW_END_WEEK - w + 1,
      weeksUntilNext: 0,
      nextWindowId: 'winter',
      nextWindowName: 'Wechselperiode II (Winter)',
      nextWindowStartWeek: WINTER_WINDOW_START_WEEK,
    };
  }

  if (w >= WINTER_WINDOW_START_WEEK && w <= WINTER_WINDOW_END_WEEK) {
    return {
      isOpen: true,
      windowId: 'winter',
      windowName: 'Wechselperiode II (Winter)',
      weeksRemaining: WINTER_WINDOW_END_WEEK - w + 1,
      weeksUntilNext: 0,
      nextWindowId: 'summer',
      nextWindowName: 'Wechselperiode I (Sommer)',
      nextWindowStartWeek: SUMMER_WINDOW_START_WEEK,
    };
  }

  if (w < WINTER_WINDOW_START_WEEK) {
    return {
      isOpen: false,
      windowId: null,
      windowName: null,
      weeksRemaining: 0,
      weeksUntilNext: WINTER_WINDOW_START_WEEK - w,
      nextWindowId: 'winter',
      nextWindowName: 'Wechselperiode II (Winter)',
      nextWindowStartWeek: WINTER_WINDOW_START_WEEK,
    };
  }

  return {
    isOpen: false,
    windowId: null,
    windowName: null,
    weeksRemaining: 0,
    weeksUntilNext: TOTAL_SEASON_WEEKS - w + 1,
    nextWindowId: 'summer',
    nextWindowName: 'Wechselperiode I (Sommer)',
    nextWindowStartWeek: SUMMER_WINDOW_START_WEEK,
  };
}

export function isBreakWeek(
  week: number,
  matchdayWeeks?: Record<number, number>,
  cupRoundWeeks?: Record<number, number>,
): boolean {
  const w = clampWeek(week);
  if (matchdayWeeks) {
    const hasMatchday = Object.values(matchdayWeeks).includes(w);
    const hasCup = cupRoundWeeks ? Object.values(cupRoundWeeks).includes(w) : false;
    return !hasMatchday && !hasCup;
  }
  return w <= 4 || (w >= 25 && w <= 32) || w >= 51;
}

function distributeAcrossRange(
  count: number,
  startWeek: number,
  endWeek: number,
): number[] {
  if (count <= 0) return [];
  const available = endWeek - startWeek + 1;
  if (count >= available) {
    const weeks: number[] = [];
    for (let i = 0; i < count; i++) {
      weeks.push(Math.min(51, startWeek + i));
    }
    return weeks;
  }
  if (count === 1) {
    return [startWeek];
  }
  const weeks: number[] = [];
  for (let i = 0; i < count; i++) {
    const raw = startWeek + Math.round((i * (available - 1)) / (count - 1));
    const prev = weeks[weeks.length - 1];
    weeks.push(prev !== undefined && raw <= prev ? prev + 1 : raw);
  }
  return weeks;
}

export function getSeasonScheduleMap(maxMatchdays: number): SeasonScheduleMap {
  const totalMd = Math.max(2, Math.min(38, Math.floor(maxMatchdays)));
  const firstHalf = Math.ceil(totalMd / 2);
  const secondHalf = totalMd - firstHalf;

  // Hinrunde: Weeks 6..24 (19 slots)
  const hinWeeks = distributeAcrossRange(firstHalf, 6, 24);
  // Rückrunde: Weeks 33..50 (18 slots) or 33..51 for 38-matchday leagues
  const rueckEnd = secondHalf > 18 ? 51 : 50;
  const rueckWeeks = distributeAcrossRange(secondHalf, 33, rueckEnd);

  const allWeeks = [...hinWeeks, ...rueckWeeks];
  const matchdayWeeks: Record<number, number> = {};
  const weekToMatchday: Record<number, number> = {};

  allWeeks.forEach((week, idx) => {
    const md = idx + 1;
    matchdayWeeks[md] = week;
    weekToMatchday[week] = md;
  });

  const cupRoundWeeks: Record<number, number> = { ...CUP_ROUND_DEFAULT_WEEKS };
  const weekToCupRound: Record<number, number> = {};
  for (const [roundStr, week] of Object.entries(cupRoundWeeks)) {
    weekToCupRound[week] = Number(roundStr);
  }

  const breakWeeks: number[] = [];
  for (let w = 1; w <= TOTAL_SEASON_WEEKS; w++) {
    if (weekToMatchday[w] === undefined && weekToCupRound[w] === undefined) {
      breakWeeks.push(w);
    }
  }

  return {
    matchdayWeeks,
    weekToMatchday,
    cupRoundWeeks,
    weekToCupRound,
    breakWeeks,
  };
}
