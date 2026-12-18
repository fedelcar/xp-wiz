// Display helpers for synced card rows (spec B7). Pure, like plan.ts.

import type { CardEventTrigger } from "./types";

const CURRENCY: Record<string, string> = { EUR: "€", USD: "$", GBP: "£" };

function money(amount: number, currency?: string): string {
  const n = Math.round(amount).toLocaleString("en-US");
  const sym = currency ? CURRENCY[currency.toUpperCase()] : undefined;
  return sym ? `${sym}${n}` : currency ? `${n} ${currency}` : n;
}

// "Aug 31", or "Aug 31, 2027" when not in `currentYear`.
export function shortDate(iso: string, currentYear?: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const withYear = currentYear === undefined || d.getUTCFullYear() !== currentYear;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
}

// "posts Sep 30 – Oct 30". Years are left out when the window is within one
// calendar year (the row's date already shows it).
export function postWindowLabel(start: string | null, end: string | null): string | null {
  if (!end) return null;
  if (!start || start === end) return `posts ${shortDate(end, Number(end.slice(0, 4)))}`;
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return sameYear
    ? `posts ${shortDate(start, Number(start.slice(0, 4)))} – ${shortDate(end, Number(end.slice(0, 4)))}`
    : `posts ${shortDate(start)} – ${shortDate(end)}`;
}

// "€14,200 / €25,000 · on pace for Aug 31 · deadline Apr 14, 2028"
export function triggerProgressText(trigger: CardEventTrigger | null | undefined, currentYear?: number): string | null {
  if (!trigger || trigger.threshold == null) return null;
  const parts = [`${money(trigger.spent_so_far ?? 0, trigger.currency)} / ${money(trigger.threshold, trigger.currency)}`];
  if ((trigger.spent_so_far ?? 0) >= trigger.threshold) parts.push("threshold reached");
  else if (trigger.projected_date) parts.push(`on pace for ${shortDate(trigger.projected_date, currentYear)}`);
  if (trigger.deadline && (trigger.spent_so_far ?? 0) < trigger.threshold) {
    parts.push(`deadline ${shortDate(trigger.deadline, currentYear)}`);
  }
  return parts.join(" · ");
}

// Start month/day of a "2026-11-01/2027-10-31" qualification year.
export function qualificationYearStart(qy: string | null | undefined): { month: number; day: number } | null {
  const m = qy?.match(/^\d{4}-(\d{2})-(\d{2})\//);
  return m ? { month: parseInt(m[1], 10), day: parseInt(m[2], 10) } : null;
}

// "3 days ago", "5 hours ago", "just now"
export function timeAgo(then: Date | string, now: Date = new Date()): string {
  const ms = now.getTime() - new Date(then).getTime();
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} minute${min === 1 ? "" : "s"} ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function monthDay(month: number, day: number): string {
  return `${MONTHS[month - 1]} ${day}`;
}
