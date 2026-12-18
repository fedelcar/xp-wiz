// Pure sync logic (spec B2–B4): no I/O and no runtime imports, so it can be
// unit-tested with `node --test`. Dates are "YYYY-MM-DD" strings, which
// compare correctly as strings.

import type { CardEvent, CardEventStatus, CardEventsResponse, SplitpalEntryDetails } from "./types";

const STATUSES: CardEventStatus[] = ["posted", "earned_pending", "projected", "unreachable"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const ENTRY_STATUS: Record<Exclude<CardEventStatus, "unreachable">, "completed" | "scheduled" | "planned"> = {
  posted: "completed",
  earned_pending: "scheduled",
  projected: "planned",
};

function isDate(v: unknown): v is string {
  return typeof v === "string" && ISO_DATE.test(v);
}

// Validates a card-events payload. Throws on anything malformed: applying a
// partial response would delete the rows of whichever events were dropped.
export function parseCardEventsResponse(json: unknown): CardEventsResponse {
  if (!json || typeof json !== "object" || !Array.isArray((json as CardEventsResponse).events)) {
    throw new Error("Splitpal response has no events array");
  }
  const res = json as CardEventsResponse;
  const seen = new Set<string>();
  for (const [i, e] of res.events.entries()) {
    const where = `event ${i}${e && typeof e.id === "string" ? ` (${e.id})` : ""}`;
    if (!e || typeof e !== "object") throw new Error(`${where}: not an object`);
    if (typeof e.id !== "string" || !e.id) throw new Error(`${where}: missing id`);
    if (seen.has(e.id)) throw new Error(`${where}: duplicate id`);
    seen.add(e.id);
    if (!STATUSES.includes(e.status)) throw new Error(`${where}: unknown status ${JSON.stringify(e.status)}`);
    // An unreachable event only needs its id: it is only used to delete.
    if (e.status === "unreachable") continue;
    if (typeof e.label !== "string" || !e.label) throw new Error(`${where}: missing label`);
    if (typeof e.xp !== "number" || !Number.isFinite(e.xp) || e.xp < 0) throw new Error(`${where}: invalid xp`);
    if (!isDate(e.expected_post_date)) throw new Error(`${where}: invalid expected_post_date`);
    if (e.posted_date != null && !isDate(e.posted_date)) throw new Error(`${where}: invalid posted_date`);
    if (e.post_window != null && !(Array.isArray(e.post_window) && e.post_window.length === 2 && e.post_window.every(isDate))) {
      throw new Error(`${where}: invalid post_window`);
    }
  }
  return res;
}

// Column values for the xp_entries row of a (reachable) event (spec B2).
export function eventToEntryValues(event: CardEvent, plan: string | null | undefined) {
  const posted = event.status === "posted";
  const details: SplitpalEntryDetails = {
    label: event.label,
    card: event.card,
    card_label: event.card_label,
    kind: event.kind,
    trigger: event.trigger ?? null,
    risk_reason: event.risk_reason ?? null,
    plan: plan ?? null,
    qualification_year: event.qualification_year ?? null,
  };
  return {
    entryType: "card" as const,
    source: "splitpal" as const,
    externalId: event.id,
    entryName: event.label,
    destination: event.label,
    date: posted ? event.posted_date ?? event.expected_post_date : event.expected_post_date,
    xp: Math.round(event.xp),
    status: ENTRY_STATUS[event.status as Exclude<CardEventStatus, "unreachable">],
    isRecurring: false,
    isReturn: false,
    postWindowStart: event.post_window?.[0] ?? null,
    postWindowEnd: event.post_window?.[1] ?? event.expected_post_date,
    // Once XP has posted, the cutoff can no longer move it.
    atRisk: posted ? false : !!event.at_risk,
    details,
  };
}

export interface ExistingSyncedRow {
  id: number;
  externalId: string | null;
  locked: boolean;
  date: string;
}

export interface SyncPlan {
  upserts: CardEvent[];
  deleteIds: number[];
  skippedLocked: string[];
}

// Reconciles the user's synced rows with a card-events response (spec B3).
// `from` is the start of the range that was requested: a row dated before it
// wasn't returned because it's out of range, not because it's gone, so it is
// kept as history.
export function planSync(existing: ExistingSyncedRow[], events: CardEvent[], from: string): SyncPlan {
  const lockedIds = new Set(existing.filter((r) => r.locked && r.externalId).map((r) => r.externalId!));
  const reachable = events.filter((e) => e.status !== "unreachable");
  const reachableIds = new Set(reachable.map((e) => e.id));
  const unreachableIds = new Set(events.filter((e) => e.status === "unreachable").map((e) => e.id));

  const upserts = reachable.filter((e) => !lockedIds.has(e.id));
  const skippedLocked = reachable.filter((e) => lockedIds.has(e.id)).map((e) => e.id);

  const deleteIds = existing
    .filter((r) => !r.locked && r.externalId)
    .filter((r) => unreachableIds.has(r.externalId!) || (!reachableIds.has(r.externalId!) && r.date >= from))
    .map((r) => r.id);

  return { upserts, deleteIds, skippedLocked };
}

export interface MigrationCandidateInput {
  id: number;
  source: string | null;
  entryType: string;
  status: string;
  date: string;
  isRecurring: boolean | null;
  hidden?: boolean | null;
}

// Manual card entries that would double-count once Splitpal provides card XP
// (spec B4): those in the current or a future qualification year, except past
// completed ones, which are history. A recurring entry projects into future
// years, so it counts whatever its own date, unless it's past and completed.
export function manualCardMigrationCandidates<T extends MigrationCandidateInput>(
  entries: T[],
  today: string,
  qualificationYearStart: string
): T[] {
  return entries.filter((e) => {
    if ((e.source ?? "manual") !== "manual" || e.entryType !== "card" || e.hidden) return false;
    if (e.status === "completed" && e.date < today) return false;
    return e.date >= qualificationYearStart || !!e.isRecurring;
  });
}

// ── Membership years, on ISO date strings ────────────────────────────────────
// Same rule as getYearWindow in lib/xp-utils.ts ("Year N" is the period that
// ends in calendar year N), but on strings, so a server in UTC and a browser
// elsewhere agree on which day a period starts.

function isoUTC(y: number, m: number, d: number): string {
  return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
}

export function membershipYearOf(dateIso: string, cutoffMonth: number, cutoffDay: number): number {
  const [y, m, d] = dateIso.split("-").map(Number);
  const startYear = m > cutoffMonth || (m === cutoffMonth && d >= cutoffDay) ? y : y - 1;
  return cutoffMonth === 1 && cutoffDay === 1 ? startYear : startYear + 1;
}

export function membershipWindow(year: number, cutoffMonth: number, cutoffDay: number): { start: string; end: string } {
  const startYear = cutoffMonth === 1 && cutoffDay === 1 ? year : year - 1;
  return {
    start: isoUTC(startYear, cutoffMonth, cutoffDay),
    end: isoUTC(startYear + 1, cutoffMonth, cutoffDay - 1),
  };
}

// The range the sync asks Splitpal for: the current membership year and the
// next one (where card XP that misses this year's cutoff lands).
export function syncRange(today: string, cutoffMonth: number, cutoffDay: number): { from: string; to: string } {
  const year = membershipYearOf(today, cutoffMonth, cutoffDay);
  return {
    from: membershipWindow(year, cutoffMonth, cutoffDay).start,
    to: membershipWindow(year + 1, cutoffMonth, cutoffDay).end,
  };
}
