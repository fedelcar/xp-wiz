// Unit tests for the Splitpal sync logic (spec tests 1–7).
// Run with: npm test   (node --test, using Node's built-in TypeScript support)

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  eventToEntryValues,
  manualCardMigrationCandidates,
  membershipWindow,
  membershipYearOf,
  parseCardEventsResponse,
  planSync,
  syncRange,
  type ExistingSyncedRow,
} from "../lib/splitpal/plan.ts";
import { postWindowLabel, qualificationYearStart, timeAgo, triggerProgressText } from "../lib/splitpal/format.ts";
import type { CardEvent } from "../lib/splitpal/types.ts";

const QY = "2026-11-01/2027-10-31";
const FROM = "2026-10-31"; // start of the requested range (Oct 31 cutoff, today Dec 18 2026)

function ev(over: Partial<CardEvent> & Pick<CardEvent, "id" | "status">): CardEvent {
  return {
    card: "bofa",
    card_label: "BofA Premium Rewards",
    kind: "spend_tier",
    label: "BofA tier 1",
    xp: 40,
    expected_post_date: "2027-03-31",
    post_window: ["2027-03-01", "2027-03-31"],
    qualification_year: QY,
    at_risk: false,
    risk_reason: null,
    trigger: { type: "spend_threshold", currency: "EUR", threshold: 25000, spent_so_far: 14200, projected_date: "2027-08-31", deadline: null },
    ...over,
  };
}

const sample = {
  generated_at: "2026-12-18T05:17:00Z",
  engine_version: "1",
  assumptions: { monthly_spend_eur: 2500, plan: "Amex for groceries, BofA for the rest" },
  events: [
    ev({ id: "amex:annual_fee:2026-11-01:0", card: "amex", label: "Amex annual fee bonus", xp: 30, status: "posted", posted_date: "2026-11-20", expected_post_date: "2026-11-30" }),
    ev({ id: "bofa:spend_tier:2026-11-01:1", status: "earned_pending", label: "BofA tier 1", xp: 40 }),
    ev({ id: "bofa:spend_tier:2026-11-01:2", status: "projected", label: "BofA tier 2", xp: 60, expected_post_date: "2027-10-30", post_window: ["2027-09-30", "2027-10-30"], at_risk: true, risk_reason: "Posts up to 30 days after the threshold; may land after Oct 31" }),
    ev({ id: "bofa:spend_tier:2026-11-01:3", status: "unreachable", label: "BofA tier 3", xp: 60 }),
  ],
};

// ── Test 1: first sync ──────────────────────────────────────────────────────

test("1. first sync creates one entry per reachable event, with mapped statuses", () => {
  const res = parseCardEventsResponse(structuredClone(sample));
  const plan = planSync([], res.events, FROM);
  assert.deepEqual(plan.upserts.map((e) => e.id), [
    "amex:annual_fee:2026-11-01:0",
    "bofa:spend_tier:2026-11-01:1",
    "bofa:spend_tier:2026-11-01:2",
  ]);
  assert.deepEqual(plan.deleteIds, []);

  const rows = plan.upserts.map((e) => eventToEntryValues(e, res.assumptions?.plan));
  assert.deepEqual(rows.map((r) => r.status), ["completed", "scheduled", "planned"]);
  for (const r of rows) {
    assert.equal(r.entryType, "card");
    assert.equal(r.source, "splitpal");
    assert.equal(r.isRecurring, false);
    assert.equal(r.entryName, r.destination);
    assert.equal(r.details.plan, "Amex for groceries, BofA for the rest");
  }
  // posted → date is the posted date; otherwise the expected post date
  assert.equal(rows[0].date, "2026-11-20");
  assert.equal(rows[2].date, "2027-10-30");
  assert.equal(rows[2].postWindowStart, "2027-09-30");
  assert.equal(rows[2].atRisk, true);
  assert.equal(rows[2].details.risk_reason, sample.events[2].risk_reason);
  assert.equal(rows[2].details.qualification_year, QY);
});

test("1. first sync: migration prompt lists future manual card entries, not past completed ones", () => {
  // The account's real manual card entries at the time of the spec.
  const manual = [
    { id: 60, source: "manual", entryType: "card", status: "completed", date: "2026-01-26", isRecurring: false }, // Amex AF
    { id: 73, source: "manual", entryType: "card", status: "completed", date: "2026-09-21", isRecurring: false }, // Amex
    { id: 21, source: "manual", entryType: "card", status: "planned", date: "2027-06-25", isRecurring: true }, // BofA
    { id: 89, source: "manual", entryType: "card", status: "planned", date: "2027-08-16", isRecurring: false }, // AMEX AF
    { id: 5, source: "manual", entryType: "flight", status: "planned", date: "2027-02-01", isRecurring: false },
  ];
  const ids = manualCardMigrationCandidates(manual, "2026-12-18", FROM).map((e) => e.id);
  assert.deepEqual(ids, [21, 89]);
});

// ── Test 2: spend crossing a threshold ──────────────────────────────────────

test("2. a projected event that becomes earned_pending moves planned → scheduled", () => {
  const existing: ExistingSyncedRow[] = [{ id: 1, externalId: "bofa:spend_tier:2026-11-01:2", locked: false, date: "2027-10-30" }];
  const crossed = ev({ id: "bofa:spend_tier:2026-11-01:2", status: "earned_pending", xp: 60, expected_post_date: "2027-04-30" });
  const plan = planSync(existing, [crossed], FROM);
  assert.equal(plan.upserts.length, 1);
  assert.deepEqual(plan.deleteIds, []);
  const row = eventToEntryValues(plan.upserts[0], null);
  assert.equal(row.status, "scheduled");
  assert.equal(row.date, "2027-04-30");
});

// ── Test 3: unreachable ─────────────────────────────────────────────────────

test("3. an event that becomes unreachable is deleted, not upserted", () => {
  const existing: ExistingSyncedRow[] = [
    { id: 1, externalId: "bofa:spend_tier:2026-11-01:3", locked: false, date: "2027-10-30" },
    { id: 2, externalId: "bofa:spend_tier:2026-11-01:1", locked: false, date: "2027-03-31" },
  ];
  const plan = planSync(existing, parseCardEventsResponse(structuredClone(sample)).events, FROM);
  assert.deepEqual(plan.deleteIds, [1]);
  assert.ok(!plan.upserts.some((e) => e.status === "unreachable"));
});

test("3. a row whose event is no longer returned is deleted, unless it predates the range", () => {
  const existing: ExistingSyncedRow[] = [
    { id: 1, externalId: "gone:in:range:0", locked: false, date: "2027-02-01" },
    { id: 2, externalId: "old:history:2025-11-01:0", locked: false, date: "2026-03-01" },
  ];
  const plan = planSync(existing, [], FROM);
  assert.deepEqual(plan.deleteIds, [1]);
});

// ── Test 4: mark as posted ──────────────────────────────────────────────────

test("4. once Splitpal returns the event as posted, it stays completed on the posted date", () => {
  const existing: ExistingSyncedRow[] = [{ id: 7, externalId: "bofa:spend_tier:2026-11-01:1", locked: false, date: "2026-12-15" }];
  const posted = ev({ id: "bofa:spend_tier:2026-11-01:1", status: "posted", xp: 42, posted_date: "2026-12-15", at_risk: true });
  const plan = planSync(existing, [posted], FROM);
  assert.deepEqual(plan.deleteIds, []);
  const row = eventToEntryValues(plan.upserts[0], null);
  assert.equal(row.status, "completed");
  assert.equal(row.xp, 42);
  assert.equal(row.date, "2026-12-15");
  assert.equal(row.atRisk, false, "posted XP is no longer at risk");
});

// ── Test 5: manual edit locks; revert restores ──────────────────────────────

test("5. a locked row is neither overwritten nor deleted; unlocking hands it back", () => {
  const id = "bofa:spend_tier:2026-11-01:1";
  const locked: ExistingSyncedRow[] = [{ id: 3, externalId: id, locked: true, date: "2027-03-31" }];
  const events = [ev({ id, status: "earned_pending", xp: 40 })];

  let plan = planSync(locked, events, FROM);
  assert.deepEqual(plan.upserts, []);
  assert.deepEqual(plan.skippedLocked, [id]);
  assert.deepEqual(plan.deleteIds, []);

  // Not returned or unreachable: still kept while locked (also covers tombstones).
  assert.deepEqual(planSync(locked, [], FROM).deleteIds, []);
  assert.deepEqual(planSync(locked, [ev({ id, status: "unreachable" })], FROM).deleteIds, []);

  // "Revert to Splitpal" clears the lock: the next sync overwrites it again.
  plan = planSync([{ ...locked[0], locked: false }], events, FROM);
  assert.deepEqual(plan.upserts.map((e) => e.id), [id]);
});

// ── Test 6: Splitpal down / bad payload ─────────────────────────────────────

test("6. a malformed response is rejected as a whole, so nothing is applied", () => {
  assert.throws(() => parseCardEventsResponse(null), /no events array/);
  assert.throws(() => parseCardEventsResponse({ error: "down" }), /no events array/);
  const dup = structuredClone(sample);
  dup.events.push(structuredClone(dup.events[0]));
  assert.throws(() => parseCardEventsResponse(dup), /duplicate id/);
  const badStatus = structuredClone(sample) as { events: { status: string }[] };
  badStatus.events[1].status = "maybe";
  assert.throws(() => parseCardEventsResponse(badStatus), /unknown status/);
  const badXp = structuredClone(sample) as { events: { xp: unknown }[] };
  badXp.events[1].xp = "40";
  assert.throws(() => parseCardEventsResponse(badXp), /invalid xp/);
  const badDate = structuredClone(sample) as { events: { expected_post_date: string }[] };
  badDate.events[1].expected_post_date = "31/03/2027";
  assert.throws(() => parseCardEventsResponse(badDate), /expected_post_date/);
  // An unreachable event only needs an id and a status.
  assert.doesNotThrow(() => parseCardEventsResponse({ events: [{ id: "x", status: "unreachable" }] }));
});

// ── Test 7: no double counting ──────────────────────────────────────────────

test("7. manual card entries alongside synced ones are flagged; synced, hidden and flight rows never are", () => {
  const rows = [
    { id: 1, source: "manual", entryType: "card", status: "planned", date: "2027-03-31", isRecurring: false },
    { id: 2, source: "splitpal", entryType: "card", status: "planned", date: "2027-03-31", isRecurring: false },
    { id: 3, source: "splitpal", entryType: "card", status: "planned", date: "2027-05-01", isRecurring: false, hidden: true },
    { id: 4, source: null, entryType: "card", status: "scheduled", date: "2027-01-10", isRecurring: false }, // pre-migration row
    { id: 5, source: "manual", entryType: "bonus", status: "planned", date: "2027-01-10", isRecurring: false },
    { id: 6, source: "manual", entryType: "card", status: "completed", date: "2026-11-05", isRecurring: false },
    { id: 7, source: "manual", entryType: "card", status: "planned", date: "2026-11-05", isRecurring: false },
  ];
  const ids = manualCardMigrationCandidates(rows, "2026-12-18", FROM).map((e) => e.id);
  assert.deepEqual(ids, [1, 4, 7]);
});

// ── Membership years and the sync range ─────────────────────────────────────

test("membership year and sync range follow the year-window rule", () => {
  // Oct 31 cutoff: "2027" is Oct 31 2026 → Oct 30 2027
  assert.equal(membershipYearOf("2026-12-18", 10, 31), 2027);
  assert.equal(membershipYearOf("2026-10-30", 10, 31), 2026);
  assert.equal(membershipYearOf("2026-10-31", 10, 31), 2027);
  assert.deepEqual(membershipWindow(2027, 10, 31), { start: "2026-10-31", end: "2027-10-30" });
  assert.deepEqual(syncRange("2026-12-18", 10, 31), { from: "2026-10-31", to: "2028-10-30" });
  // Nov 1 cutoff matches Splitpal's qualification year
  assert.deepEqual(membershipWindow(2027, 11, 1), { start: "2026-11-01", end: "2027-10-31" });
  // Jan 1 cutoff: calendar years
  assert.equal(membershipYearOf("2027-01-01", 1, 1), 2027);
  assert.deepEqual(syncRange("2026-12-18", 1, 1), { from: "2026-01-01", to: "2027-12-31" });
  // Mar 1 cutoff in a leap year ends on Feb 29
  assert.deepEqual(membershipWindow(2028, 3, 1), { start: "2027-03-01", end: "2028-02-29" });
});

// ── Display ─────────────────────────────────────────────────────────────────

test("display helpers", () => {
  assert.equal(postWindowLabel("2027-09-30", "2027-10-30"), "posts Sep 30 – Oct 30");
  assert.equal(postWindowLabel(null, "2027-10-30"), "posts Oct 30");
  assert.equal(postWindowLabel("2026-12-15", "2027-01-14"), "posts Dec 15, 2026 – Jan 14, 2027");
  assert.equal(
    triggerProgressText({ type: "spend_threshold", currency: "EUR", threshold: 25000, spent_so_far: 14200, projected_date: "2027-08-31" }, 2027),
    "€14,200 / €25,000 · on pace for Aug 31"
  );
  assert.equal(
    triggerProgressText({ type: "spend_threshold", currency: "USD", threshold: 4000, spent_so_far: 4100 }, 2027),
    "$4,100 / $4,000 · threshold reached"
  );
  assert.equal(triggerProgressText(null), null);
  assert.deepEqual(qualificationYearStart(QY), { month: 11, day: 1 });
  assert.equal(qualificationYearStart(null), null);
  const now = new Date("2026-12-18T12:00:00Z");
  assert.equal(timeAgo(new Date("2026-12-15T11:00:00Z"), now), "3 days ago");
  assert.equal(timeAgo(new Date("2026-12-18T07:00:00Z"), now), "5 hours ago");
});
