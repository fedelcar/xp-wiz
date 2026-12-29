"use client";

// Dev-only preview (/preview): renders the real Dashboard against an in-memory
// fake API, so every screen can be checked without signing in or a database.
import type { XpEntry } from "@/lib/db/schema";
import { Dashboard } from "./Dashboard";

const CY = new Date().getFullYear();
const iso = (y: number, md: string) => `${y}-${md}`;

const BASE: XpEntry = {
  id: 0,
  userId: "preview",
  date: iso(CY, "01-01"),
  origin: null,
  destination: "",
  isReturn: false,
  status: "planned",
  entryType: "flight",
  cabinClass: null,
  returnCabinClass: null,
  xp: 0,
  hasSaf: false,
  safXp: 0,
  safCostEur: null,
  entryName: null,
  isRecurring: false,
  createdAt: new Date(),
  source: "manual",
  externalId: null,
  postWindowStart: null,
  postWindowEnd: null,
  atRisk: false,
  details: null,
  locked: false,
  hidden: false,
  lastSyncedAt: null,
};

// Status year CY+1 runs 31 Oct CY → 30 Oct CY+1. Totals: 160 / 230 / 332.
const SAMPLE: XpEntry[] = [
  { ...BASE, id: 1, date: iso(CY, "11-08"), origin: "CDG", destination: "JFK", isReturn: true, status: "completed", cabinClass: "business", xp: 60, hasSaf: true, safXp: 20, safCostEur: "84.00" },
  { ...BASE, id: 2, date: iso(CY, "12-01"), destination: "Amex AF card", entryName: "Amex AF card", status: "completed", entryType: "card", xp: 40, source: "splitpal", externalId: "e1", details: { card_label: "Amex Air France", qualification_year: `${CY}-10-31/${CY + 1}-10-30` } as XpEntry["details"], lastSyncedAt: new Date() },
  { ...BASE, id: 3, date: iso(CY, "12-12"), origin: "CDG", destination: "LIS", isReturn: true, status: "completed", cabinClass: "economy", xp: 10 },
  { ...BASE, id: 4, date: iso(CY, "12-19"), origin: "CDG", destination: "DUB", isReturn: true, status: "completed", cabinClass: "business", xp: 30 },
  { ...BASE, id: 5, date: iso(CY + 1, "02-06"), origin: "CDG", destination: "MIA", isReturn: true, status: "scheduled", cabinClass: "comfort", xp: 40 },
  { ...BASE, id: 6, date: iso(CY + 1, "03-01"), destination: "Amex AF bonus", entryName: "Amex AF bonus", status: "scheduled", entryType: "card", xp: 30, source: "splitpal", externalId: "e2", atRisk: true, postWindowStart: iso(CY + 1, "02-15"), postWindowEnd: iso(CY + 1, "03-01"), details: { card_label: "Amex Air France", risk_reason: "The bonus hasn't posted yet; it should post by 1 Mar.", qualification_year: `${CY}-10-31/${CY + 1}-10-30` } as XpEntry["details"], lastSyncedAt: new Date() },
  { ...BASE, id: 7, date: iso(CY + 1, "06-12"), destination: "HND", isReturn: true, status: "planned", cabinClass: "business", xp: 72 },
  { ...BASE, id: 8, date: iso(CY + 1, "09-04"), origin: "CDG", destination: "ATH", isReturn: true, status: "planned", cabinClass: "business", xp: 30 },
];

function installFakeApi() {
  if (typeof window === "undefined") return;
  const w = window as unknown as { __xpFakeApi?: boolean };
  if (w.__xpFakeApi) return;
  w.__xpFakeApi = true;

  const realFetch = window.fetch.bind(window);
  let entries = [...SAMPLE];
  let settings: Record<string, unknown> = {
    cutoffMonth: 10,
    cutoffDay: 31,
    activeYear: CY + 1,
    hiddenTiers: "",
    calendarIcsUrl: "https://calendar.example.com/basic.ics",
    splitpalConnected: true,
    splitpalBaseUrl: "https://splitpal.example.com",
    splitpalLastSyncAt: new Date().toISOString(),
    splitpalLastSyncStatus: "ok",
    splitpalCardMigration: "kept",
  };
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = new URL(url, window.location.origin).pathname;
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body && typeof init.body === "string" ? JSON.parse(init.body) : {};

    if (path === "/api/entries") {
      if (method === "POST") {
        const e = { ...BASE, ...body, id: Date.now() } as XpEntry;
        entries = [...entries, e];
        return json(e);
      }
      return json(entries);
    }
    const m = path.match(/^\/api\/entries\/(\d+)$/);
    if (m) {
      const id = Number(m[1]);
      if (method === "DELETE") entries = entries.filter((e) => e.id !== id);
      if (method === "PATCH") entries = entries.map((e) => (e.id === id ? { ...e, ...body, locked: e.source === "splitpal" ? true : e.locked } : e));
      return json({ ok: true });
    }
    if (path === "/api/settings") {
      if (method === "PUT") settings = { ...settings, ...body };
      return json(settings);
    }
    if (path === "/api/calendar-sync") {
      return json([
        { date: iso(CY + 1, "04-10"), origin: "CDG", destination: "BCN", airline: "AF", flightNum: "1148", suggestedXp: 5, exists: false },
        { date: iso(CY + 1, "05-02"), origin: "AMS", destination: "CDG", airline: "KL", flightNum: "1229", suggestedXp: null, exists: false },
        { date: iso(CY + 1, "06-12"), origin: "CDG", destination: "HND", airline: "AF", flightNum: "274", suggestedXp: 12, exists: true },
      ]);
    }
    if (path.startsWith("/api/splitpal/")) return json({ ok: true, skipped: true });
    return realFetch(input, init);
  };
}

export function DashboardPreview() {
  // Installed during render, before Dashboard's effects make their first requests.
  installFakeApi();
  return <Dashboard preview />;
}
