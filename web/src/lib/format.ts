import type { Category, DateKind, Level, Location } from "@shared/api";

const gbp = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });

/** Pence to £x.xx, with thousands separators. */
export function pounds(pence: number): string {
  return gbp.format(pence / 100);
}

/** "3.5" or "£3.50" typed by hand to pence; null when it is not a price. */
export function parsePence(input: string): number | null {
  const cleaned = input.replace(/[£\s,]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

export const LEVEL_LABEL: Record<Level, string> = { plenty: "Plenty", low: "Low", gone: "Gone" };
export const LOCATION_LABEL: Record<Location, string> = { fridge: "Fridge", freezer: "Freezer", cupboard: "Cupboard" };

export function categoryLabel(category: Category): string {
  return category.charAt(0).toUpperCase() + category.slice(1);
}

const DAY = 86_400_000;

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / DAY;
}

/** The dinner a day is for, next to today: "Tonight", "Tomorrow", "Last night", else "Fri 5 Dec". */
export function dinnerLabel(day: string, today: string): string {
  const days = dayNumber(day) - dayNumber(today);
  if (days === 0) return "Tonight";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Last night";
  return dateFormat.format(new Date(dayNumber(day) * DAY));
}

/** The days a meal can be planned for: today and the six after, plus `current` if it's another day. */
export function planDays(today: string, current?: string): { value: string; label: string }[] {
  const start = dayNumber(today);
  const days = Array.from({ length: 7 }, (_, offset) => new Date((start + offset) * DAY).toISOString().slice(0, 10));
  if (current && !days.includes(current)) days.push(current);
  return days.sort().map((value) => ({ value, label: dinnerLabel(value, today) }));
}

/** Whole days from a timestamp's day to `today` (both read as calendar days). */
export function daysSince(timestamp: string, today: string): number {
  return dayNumber(today) - dayNumber(timestamp.slice(0, 10));
}

/** A number of days, loosely: "4 days ago", "3 weeks ago", "2 months ago". */
export function agoLabel(days: number): string {
  if (days < 14) return days === 1 ? "yesterday" : `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}

/**
 * Past a best-before is "past" (use it first, shown as calmly as "soon"); past a use-by is "over"
 * (a safety date, shown as an alert).
 */
export type UseByState = "over" | "past" | "soon" | "later";

export const DATE_KIND_LABEL: Record<DateKind, string> = { "use-by": "Use by", "best-before": "Best before" };

export interface UseByInfo {
  /** "Fri 4 Dec" */
  date: string;
  /** "today", "tomorrow", "in 3 days", "2 days past", "2 days over" */
  relative: string;
  state: UseByState;
  days: number;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function useByInfo(useBy: string, today: string, soonDays: number, kind: DateKind = "best-before"): UseByInfo {
  const days = dayNumber(useBy) - dayNumber(today);
  const strict = kind === "use-by";
  let relative: string;
  if (days === 0) relative = "today";
  else if (days === 1) relative = "tomorrow";
  else if (days > 1) relative = `in ${days} days`;
  else relative = `${-days} ${days === -1 ? "day" : "days"} ${strict ? "over" : "past"}`;
  const state: UseByState = days < 0 ? (strict ? "over" : "past") : days <= soonDays ? "soon" : "later";
  return { date: dateFormat.format(new Date(dayNumber(useBy) * DAY)), relative, state, days };
}
