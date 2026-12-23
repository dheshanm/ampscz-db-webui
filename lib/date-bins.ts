/** Histogram bins for date variables: calendar periods, or days since consent. */

import { isMissingCode } from "./choices";
import { addDays, cleanMedDate, daysBetween, formatDay, fromUtcMs, toUtcMs } from "./medications";

export type DateAxis = "calendar" | "day";

/** Smallest first: "automatic" takes the first one that gives few enough bars. */
export const CALENDAR_UNITS = ["week", "month", "quarter", "year"] as const;
export const DAY_UNITS = ["7", "30", "91", "365"] as const;
export type CalendarUnit = (typeof CALENDAR_UNITS)[number];
export type DayUnit = (typeof DAY_UNITS)[number];
export type BinUnit = CalendarUnit | DayUnit;

export const unitsFor = (axis: DateAxis): readonly BinUnit[] => (axis === "day" ? DAY_UNITS : CALENDAR_UNITS);

export const UNIT_LABELS: Record<BinUnit, string> = {
  week: "Week",
  month: "Month",
  quarter: "Quarter",
  year: "Year",
  "7": "7 days",
  "30": "30 days",
  "91": "91 days",
  "365": "365 days",
};

const AUTO_BINS = 60;
const MAX_BINS = 240;
/** Later years are typing errors (2205), which would stretch the axis over centuries. */
const MAX_YEAR = 2100;

export type DateValue =
  | { kind: "date"; date: string }
  /** `code` as stored, without the time: "1903-03-03", "-9". */
  | { kind: "missing"; code: string }
  | { kind: "unreadable" };

/** Read a stored value of a date variable. Placeholder years before 1910 are missing-data codes. */
export function readDate(value: unknown): DateValue {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?!\d)/.test(value)) {
    const { date, raw } = cleanMedDate(value);
    if (!date) return { kind: "missing", code: raw! };
    // Also rejects dates that don't exist, such as 2024-02-31.
    if (Number(date.slice(0, 4)) > MAX_YEAR || fromUtcMs(toUtcMs(date)) !== date) return { kind: "unreadable" };
    return { kind: "date", date };
  }
  if (isMissingCode(value)) return { kind: "missing", code: String(value) };
  return { kind: "unreadable" };
}

export interface DateBin {
  /** First day of the period, or days from consent to the start of the bin. Stable, as it goes in the URL. */
  key: string;
  label: string;
  /** Short form for the axis. */
  tick: string;
}

const pad = (n: number) => String(n).padStart(2, "0");
const monthFormat = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", year: "numeric" });

/** First day of the calendar period that a date falls in. Weeks start on Monday. */
export function periodStart(date: string, unit: CalendarUnit): string {
  const year = date.slice(0, 4);
  const month = Number(date.slice(5, 7));
  switch (unit) {
    case "week":
      return addDays(date, -((new Date(toUtcMs(date)).getUTCDay() + 6) % 7));
    case "month":
      return `${date.slice(0, 7)}-01`;
    case "quarter":
      return `${year}-${pad(Math.floor((month - 1) / 3) * 3 + 1)}-01`;
    case "year":
      return `${year}-01-01`;
  }
}

function nextPeriod(start: string, unit: CalendarUnit): string {
  if (unit === "week") return addDays(start, 7);
  const months = Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1 + { month: 1, quarter: 3, year: 12 }[unit];
  return `${Math.floor(months / 12)}-${pad((months % 12) + 1)}-01`;
}

function calendarBin(key: string, unit: CalendarUnit): DateBin {
  const year = key.slice(0, 4);
  switch (unit) {
    case "week":
      return { key, label: `Week of ${formatDay(key)}`, tick: formatDay(key) };
    case "month": {
      const label = monthFormat.format(toUtcMs(key));
      return { key, label, tick: label };
    }
    case "quarter": {
      const label = `Q${Math.floor(Number(key.slice(5, 7)) / 3) + 1} ${year}`;
      return { key, label, tick: label };
    }
    case "year":
      return { key, label: year, tick: year };
  }
}

/** Study day from days since consent: same rule as `studyDay` (consent = day 1, no day 0). */
export const dayFromOffset = (offset: number) => (offset >= 0 ? offset + 1 : offset - 1);
const signed = (n: number) => (n < 0 ? `−${-n}` : String(n));

function dayBin(start: number, width: number): DateBin {
  const from = signed(dayFromOffset(start));
  return { key: String(start), label: `Day ${from} to ${signed(dayFromOffset(start + width - 1))}`, tick: from };
}

const dayStart = (offset: number, width: number) => Math.floor(offset / width) * width;

/** Key of the bin a date falls in. `consent` is only needed for study days. */
export function binKey(date: string, unit: BinUnit, consent?: string): string {
  if ((DAY_UNITS as readonly string[]).includes(unit)) {
    return String(dayStart(daysBetween(consent!, date), Number(unit)));
  }
  return periodStart(date, unit as CalendarUnit);
}

function countBins(min: string, max: string, unit: BinUnit): number {
  const days = { week: 7, month: 30.4375, quarter: 91.3125, year: 365.25 }[unit as CalendarUnit];
  if (days) return daysBetween(min, max) / days + 1;
  return (Number(max) - Number(min)) / Number(unit) + 1;
}

/**
 * Consecutive bins that cover all values, empty ones included. `values` are
 * dates, or days since consent. A unit that would give more than MAX_BINS bars
 * is replaced by a larger one.
 */
export function makeDateBins(
  values: string[] | number[],
  axis: DateAxis,
  requested?: string,
): { unit: BinUnit; bins: DateBin[] } {
  const units = unitsFor(axis);
  if (values.length === 0) return { unit: units[1], bins: [] };

  let min = values[0];
  let max = values[0];
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const wanted = units.findIndex((u) => u === requested);
  const limit = wanted === -1 ? AUTO_BINS : MAX_BINS;
  const unit =
    units.slice(Math.max(wanted, 0)).find((u) => countBins(String(min), String(max), u) <= limit) ??
    units[units.length - 1];

  const bins: DateBin[] = [];
  if (axis === "day") {
    const width = Number(unit);
    for (let s = dayStart(Number(min), width); s <= Number(max); s += width) bins.push(dayBin(s, width));
  } else {
    const u = unit as CalendarUnit;
    for (let s = periodStart(String(min), u); s <= String(max); s = nextPeriod(s, u)) bins.push(calendarBin(s, u));
  }
  return { unit, bins };
}
