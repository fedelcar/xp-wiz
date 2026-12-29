"use client";

import { useEffect, useState, useCallback } from "react";
import type { XpEntry } from "@/lib/db/schema";
import { computeXpSummary, filterEntriesByYear, getYearWindow, type TierName } from "@/lib/xp-utils";
import { Header } from "./Header";
import { StatCards, NextTierCard, TierList } from "./MetricCards";
import { StatusHero } from "./StatusHero";
import { EntriesTable } from "./EntriesTable";
import { EntryForm } from "./EntryForm";
import { SettingsPanel } from "./SettingsPanel";
import { Plus, RefreshCw, X, Leaf } from "lucide-react";
import type { CalendarFlight } from "@/app/api/calendar-sync/route";
import { SplitpalSettings } from "./splitpal/SplitpalSettings";
import { SplitpalNotices } from "./splitpal/SplitpalNotices";
import { MarkPostedModal } from "./splitpal/MarkPostedModal";
import { CardMigrationModal } from "./splitpal/CardMigrationModal";
import type { ClientSettings, SyncResponse } from "./splitpal/shared";
import { manualCardMigrationCandidates, membershipWindow, membershipYearOf } from "@/lib/splitpal/plan";
import { qualificationYearStart } from "@/lib/splitpal/format";

const CURRENT_YEAR = new Date().getFullYear();
const AVAILABLE_YEARS = [CURRENT_YEAR, CURRENT_YEAR + 1, CURRENT_YEAR + 2];

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function Dashboard({ preview = false }: { preview?: boolean } = {}) {
  const [entries, setEntries] = useState<XpEntry[]>([]);
  const [settings, setSettings] = useState<ClientSettings>({
    cutoffMonth: 1,
    cutoffDay: 1,
    activeYear: CURRENT_YEAR,
  });
  const [activeYear, setActiveYear] = useState(CURRENT_YEAR);
  const [loading, setLoading] = useState(true);
  const [hiddenTiers, setHiddenTiers] = useState<TierName[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editEntry, setEditEntry] = useState<XpEntry | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncPreview, setSyncPreview] = useState<CalendarFlight[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [splitpalSyncing, setSplitpalSyncing] = useState(false);
  const [postingEntry, setPostingEntry] = useState<XpEntry | null>(null);
  const [showMigration, setShowMigration] = useState(false);
  const [migrationSnoozed, setMigrationSnoozed] = useState(false);

  useEffect(() => {
    async function init() {
      await loadEntries();
      const s = await loadSettings();
      setLoading(false);
      // Card XP from Splitpal: sync on load when the last sync is over 6h old.
      if (s?.splitpalConnected) await runSplitpalSync({ ifStale: true });
    }
    init();
  }, []);

  const loadEntries = useCallback(async () => {
    const res = await fetch("/api/entries", { cache: "no-store" });
    if (res.ok) setEntries(await res.json());
  }, []);

  const loadSettings = useCallback(async (): Promise<ClientSettings | null> => {
    const res = await fetch("/api/settings", { cache: "no-store" });
    if (res.ok) {
      const s: ClientSettings = await res.json();
      setSettings(s);
      // Clamp to available years so a stale stored value never shows an empty page
      if (s.activeYear) {
        setActiveYear(AVAILABLE_YEARS.includes(s.activeYear) ? s.activeYear : AVAILABLE_YEARS[0]);
      }
      if (s.hiddenTiers) {
        setHiddenTiers(s.hiddenTiers.split(",").filter(Boolean) as TierName[]);
      }
      // calendarIcsUrl is stored in settings but accessed via the settings panel directly
      return s;
    }
    return null;
  }, []);

  // Runs a Splitpal sync; reloads what it may have changed. `ifStale` is the
  // on-load sync (skipped when recent, uses the ETag); otherwise a full sync.
  async function runSplitpalSync(opts: { ifStale?: boolean } = {}): Promise<SyncResponse | null> {
    setSplitpalSyncing(true);
    try {
      const res = await fetch("/api/splitpal/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opts),
      });
      const r: SyncResponse = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!r.skipped) {
        await loadSettings();
        if (r.ok && !r.notModified) await loadEntries();
      }
      return r;
    } catch {
      return { ok: false, error: "Couldn't reach XP Wiz's server" };
    } finally {
      setSplitpalSyncing(false);
    }
  }

  async function handleRevert(entry: XpEntry) {
    const res = await fetch("/api/splitpal/revert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId: entry.id }),
    });
    const r = await res.json().catch(() => ({}));
    await Promise.all([loadEntries(), loadSettings()]);
    if (!r.ok) alert(`Reverted, but the sync failed: ${r.error ?? "unknown error"}. Splitpal's values come back on the next successful sync.`);
  }

  async function handleMigration(action: "remove" | "keep", ids: number[] = []) {
    await fetch("/api/splitpal/migration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ids }),
    });
    await Promise.all([loadEntries(), loadSettings()]);
  }

  // Expand recurring card entries across visible years, starting from the entry's own year
  const expandedEntries = entries.flatMap((entry): XpEntry[] => {
    if (!entry.isRecurring || entry.entryType !== "card") return [entry];
    const entryYear = parseInt(entry.date.slice(0, 4)); // timezone-safe string parse
    return AVAILABLE_YEARS.filter((y) => y >= entryYear).map((y) => ({
      ...entry,
      date: `${y}-${entry.date.slice(5)}`,
    }));
  });

  const yearEntries = filterEntriesByYear(
    expandedEntries,
    activeYear,
    settings.cutoffMonth ?? 1,
    settings.cutoffDay ?? 1
  );

  // XP surplus over 300 (Platinum) from previous year carries over
  const prevYearEntries = filterEntriesByYear(
    expandedEntries,
    activeYear - 1,
    settings.cutoffMonth ?? 1,
    settings.cutoffDay ?? 1
  );
  const carryoverXp = Math.max(0, computeXpSummary(prevYearEntries).completed - 300);

  // ── Splitpal card XP ──
  const cutoffMonth = settings.cutoffMonth ?? 1;
  const cutoffDay = settings.cutoffDay ?? 1;
  const today = localToday();
  const syncedEntries = entries.filter((e) => e.source === "splitpal");
  const currentYearStart = membershipWindow(membershipYearOf(today, cutoffMonth, cutoffDay), cutoffMonth, cutoffDay).start;
  // Manual card entries that double-count once Splitpal provides card XP.
  const migrationCandidates = settings.splitpalConnected && settings.splitpalLastSyncAt
    ? manualCardMigrationCandidates(entries, today, currentYearStart)
    : [];
  const atRiskEntries = yearEntries.filter((e) => e.source === "splitpal" && e.atRisk && e.status !== "completed");
  const nextYearCardXp = filterEntriesByYear(syncedEntries, activeYear + 1, cutoffMonth, cutoffDay)
    .reduce((s, e) => s + e.xp, 0);
  const splitpalQyStart = qualificationYearStart(syncedEntries.find((e) => e.details?.qualification_year)?.details?.qualification_year);
  const cutoffMismatch = splitpalQyStart && (splitpalQyStart.month !== cutoffMonth || splitpalQyStart.day !== cutoffDay)
    ? splitpalQyStart
    : null;

  // The one-time prompt (spec B4): after the first successful sync, while unanswered.
  useEffect(() => {
    if (!migrationSnoozed && settings.splitpalCardMigration == null && migrationCandidates.length > 0) {
      setShowMigration(true);
    }
  }, [migrationSnoozed, settings.splitpalCardMigration, migrationCandidates.length]);

  const rawSummary = computeXpSummary(yearEntries);
  const summary = {
    completed: rawSummary.completed + carryoverXp,
    withScheduled: rawSummary.withScheduled + carryoverXp,
    withPlanned: rawSummary.withPlanned + carryoverXp,
  };

  async function handleSaveEntry(data: Partial<XpEntry>) {
    if (editEntry) {
      await fetch(`/api/entries/${editEntry.id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      });
    } else {
      await fetch("/api/entries", {
        method: "POST",
        body: JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      });
    }
    setShowForm(false);
    setEditEntry(null);
    await loadEntries();
  }

  async function handleDelete(id: number) {
    const res = await fetch(`/api/entries/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.text();
      alert(`Delete failed (${res.status}): ${body}`);
    }
    await loadEntries();
  }

  async function handleStatusChange(id: number, status: "completed" | "scheduled") {
    await fetch(`/api/entries/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
      headers: { "Content-Type": "application/json" },
    });
    await loadEntries();
  }

  async function handleFieldChange(id: number, updates: { cabinClass?: string; xp?: number }) {
    await fetch(`/api/entries/${id}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
      headers: { "Content-Type": "application/json" },
    });
    await loadEntries();
  }

  async function handleSaveSettings(month: number, day: number, newHiddenTiers: TierName[], calendarIcsUrl: string | null) {
    await fetch("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ cutoffMonth: month, cutoffDay: day, activeYear, hiddenTiers: newHiddenTiers.join(","), calendarIcsUrl }),
      headers: { "Content-Type": "application/json" },
    });
    setSettings((s) => ({ ...s, cutoffMonth: month, cutoffDay: day, calendarIcsUrl }));
    setHiddenTiers(newHiddenTiers);
  }

  async function handleCalendarSync() {
    setSyncing(true);
    setSyncPreview(null);
    try {
      const res = await fetch("/api/calendar-sync");
      if (!res.ok) {
        const { error } = await res.json();
        alert(error ?? "Sync failed");
        return;
      }
      const flights: CalendarFlight[] = await res.json();
      setSyncPreview(flights);
    } finally {
      setSyncing(false);
    }
  }

  async function handleImportFlights(flights: Array<CalendarFlight & { cabinClass: string }>) {
    setImporting(true);
    const now = new Date();
    for (const f of flights) {
      const status = new Date(f.date) < now ? "completed" : "scheduled";
      await fetch("/api/entries", {
        method: "POST",
        body: JSON.stringify({
          date: f.date,
          origin: f.origin,
          destination: f.destination,
          isReturn: false,
          status,
          entryType: "flight",
          cabinClass: f.cabinClass,
          xp: f.suggestedXp ?? 0,
        }),
        headers: { "Content-Type": "application/json" },
      });
    }
    setSyncPreview(null);
    setImporting(false);
    await loadEntries();
  }

  function handleYearChange(y: number) {
    setActiveYear(y);
    fetch("/api/settings", {
      method: "PUT",
      body: JSON.stringify({ ...settings, activeYear: y }),
      headers: { "Content-Type": "application/json" },
    });
  }

  function handleEdit(entry: XpEntry) {
    setEditEntry(entry);
    setShowForm(true);
    setShowSettings(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-muted animate-pulse">Loading your XP data…</div>
      </div>
    );
  }

  const yearWindow = getYearWindow(activeYear, cutoffMonth, cutoffDay);
  const closeForm = () => { setShowForm(false); setEditEntry(null); };
  const openAddForm = () => { setEditEntry(null); setShowForm(true); setShowSettings(false); };

  return (
    <div className="min-h-screen pb-16">
      <Header
        activeYear={activeYear}
        availableYears={AVAILABLE_YEARS}
        onYearChange={handleYearChange}
        onOpenSettings={() => { setShowSettings((s) => !s); setShowForm(false); setEditEntry(null); }}
        settingsOpen={showSettings}
        showSignOut={!preview}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6 flex flex-col gap-6">
        {/* Settings: opened from the sliders button in the header */}
        {showSettings && (
          <div className="grid gap-4 lg:grid-cols-2 items-start">
            <SettingsPanel
              cutoffMonth={settings.cutoffMonth ?? 1}
              cutoffDay={settings.cutoffDay ?? 1}
              hiddenTiers={hiddenTiers}
              calendarIcsUrl={settings.calendarIcsUrl ?? ""}
              onSave={handleSaveSettings}
              onClose={() => setShowSettings(false)}
            />
            <SplitpalSettings
              settings={settings}
              syncing={splitpalSyncing}
              onSyncNow={() => runSplitpalSync()}
              onChanged={async () => { await Promise.all([loadSettings(), loadEntries()]); }}
              onClose={() => setShowSettings(false)}
            />
          </div>
        )}

        {postingEntry && (
          <MarkPostedModal
            entry={postingEntry}
            onClose={() => setPostingEntry(null)}
            onDone={async () => { await Promise.all([loadEntries(), loadSettings()]); }}
          />
        )}

        {showMigration && migrationCandidates.length > 0 && (
          <CardMigrationModal
            candidates={migrationCandidates}
            onRemove={(ids) => handleMigration("remove", ids)}
            onKeep={() => handleMigration("keep")}
            onClose={() => { setShowMigration(false); setMigrationSnoozed(true); }}
          />
        )}

        {/* Add / edit entry: full screen on phones, a dialog on bigger screens */}
        {showForm && (
          <div className="sheet-backdrop" onClick={closeForm}>
            <div className="sheet-wrap">
              <div
                role="dialog"
                aria-modal="true"
                aria-label={editEntry ? "Edit entry" : "Add entry"}
                onClick={(e) => e.stopPropagation()}
                className="sheet sm:max-w-lg min-h-[100dvh] sm:min-h-0 rounded-none sm:rounded-3xl"
              >
                <EntryForm
                  entry={editEntry}
                  defaultYear={activeYear}
                  cutoffMonth={cutoffMonth}
                  cutoffDay={cutoffDay}
                  onSave={handleSaveEntry}
                  onCancel={closeForm}
                />
              </div>
            </div>
          </div>
        )}

        {/* Calendar sync preview */}
        {syncPreview !== null && (
          <CalendarSyncModal
            flights={syncPreview}
            importing={importing}
            onImport={handleImportFlights}
            onClose={() => setSyncPreview(null)}
          />
        )}

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 flex flex-col gap-4">
            <StatusHero
              entries={yearEntries}
              completed={summary.completed}
              withScheduled={summary.withScheduled}
              withPlanned={summary.withPlanned}
              hiddenTiers={hiddenTiers}
              carryoverXp={carryoverXp}
              window={yearWindow}
            />

            <button type="button" onClick={openAddForm} className="btn-primary w-full">
              <Plus className="w-5 h-5" />
              Add entry
            </button>

            {/* Splitpal card XP notices */}
            {(settings.splitpalConnected || syncedEntries.length > 0) && (
              <SplitpalNotices
                lastSyncAt={settings.splitpalConnected ? settings.splitpalLastSyncAt ?? null : null}
                lastSyncStatus={settings.splitpalConnected ? settings.splitpalLastSyncStatus ?? null : null}
                syncing={splitpalSyncing}
                onRetry={() => runSplitpalSync()}
                duplicates={settings.splitpalCardMigration != null ? migrationCandidates : []}
                onReviewDuplicates={() => { setMigrationSnoozed(false); setShowMigration(true); }}
                atRisk={atRiskEntries}
                nextYear={{
                  year: activeYear + 1,
                  xp: nextYearCardXp,
                  onShow: AVAILABLE_YEARS.includes(activeYear + 1) ? () => handleYearChange(activeYear + 1) : null,
                }}
                cutoffMismatch={cutoffMismatch ? {
                  splitpal: cutoffMismatch,
                  mine: { month: cutoffMonth, day: cutoffDay },
                  onApply: () => handleSaveSettings(cutoffMismatch.month, cutoffMismatch.day, hiddenTiers, settings.calendarIcsUrl ?? null),
                } : null}
              />
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <StatCards completed={summary.completed} withScheduled={summary.withScheduled} withPlanned={summary.withPlanned} />
            <NextTierCard completed={summary.completed} hiddenTiers={hiddenTiers} />
            <TierList
              entries={yearEntries}
              completed={summary.completed}
              withPlanned={summary.withPlanned}
              carryoverXp={carryoverXp}
              hiddenTiers={hiddenTiers}
            />
          </div>
        </div>

        <section aria-labelledby="entries-title" className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 id="entries-title" className="section-title">Entries</h2>
              <p className="hint">{yearEntries.length} in {activeYear}</p>
            </div>
            {settings.calendarIcsUrl && (
              <button type="button" onClick={handleCalendarSync} disabled={syncing} className="btn-secondary btn-sm">
                <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "Syncing…" : "Sync calendar"}
              </button>
            )}
          </div>

          <EntriesTable
            entries={yearEntries}
            onEdit={handleEdit}
            onDelete={handleDelete}
            onStatusChange={handleStatusChange}
            onFieldChange={handleFieldChange}
            onMarkPosted={setPostingEntry}
            onRevert={handleRevert}
          />
        </section>

        {yearEntries.some((e) => e.hasSaf) && <SafSummary entries={yearEntries} />}
      </main>
    </div>
  );
}

const CABIN_CLASSES = ["economy", "comfort", "business", "first"] as const;

// Airlines that earn Flying Blue XP — everything else defaults to unselected
const FB_XP_AIRLINES = new Set([
  "AF", "KL",           // Air France, KLM
  "TO", "HV",           // Transavia France, Transavia Netherlands
  "KQ", "UX", "RO",     // Kenya Airways, Air Europa, TAROM
  "G3", "CZ", "MF",     // GOL, China Southern, Xiamen Air
  "VN", "MU", "KE",     // Vietnam Airlines, China Eastern, Korean Air
  "AZ", "SV", "GA",     // ITA Airways, Saudia, Garuda Indonesia
  "CI", "AM", "AR",     // China Airlines, Aeromexico, Aerolíneas Argentinas
  "OK", "ME",           // Czech Airlines, MEA
]);

function CalendarSyncModal({
  flights,
  importing,
  onImport,
  onClose,
}: {
  flights: CalendarFlight[];
  importing: boolean;
  onImport: (flights: Array<CalendarFlight & { cabinClass: string }>) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState(
    flights.map((f) => ({
      ...f,
      selected: !f.exists && FB_XP_AIRLINES.has(f.airline),
      cabinClass: "economy" as string,
    }))
  );

  function toggle(i: number) {
    setRows((prev) => prev.map((r, idx) => idx === i ? { ...r, selected: !r.selected } : r));
  }

  function setCabin(i: number, cabin: string) {
    setRows((prev) => prev.map((r, idx) => idx === i ? { ...r, cabinClass: cabin } : r));
  }

  const selected = rows.filter((r) => r.selected);

  return (
    <div className="sheet-backdrop">
      <div className="sheet-wrap">
        <div role="dialog" aria-modal="true" aria-labelledby="cal-sync-title" className="sheet sm:max-w-xl max-h-[92dvh] flex flex-col">
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-line">
            <div>
              <h2 id="cal-sync-title" className="font-black text-2xl leading-tight">Calendar sync</h2>
              <p className="hint mt-1">
                Flighty · {flights.length} flight{flights.length !== 1 ? "s" : ""} found · {selected.length} selected
              </p>
            </div>
            <button type="button" onClick={onClose} className="icon-btn" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-line px-5">
            {rows.length === 0 && (
              <p className="py-10 text-center text-muted">No flights found in the next 12 months.</p>
            )}
            {rows.map((row, i) => (
              <label key={`${row.date}-${row.destination}-${i}`} className="flex items-center gap-3 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={() => toggle(i)}
                  className="w-5 h-5 rounded accent-[rgb(var(--primary))] flex-shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold leading-snug">{row.origin} → {row.destination}</p>
                  <p className="text-sm text-muted flex flex-wrap items-center gap-x-2">
                    <span className="tabular-nums">{row.date}</span>
                    <span>{row.airline} {row.flightNum}</span>
                    {row.exists && <span className="badge badge-plan">Already tracked</span>}
                  </p>
                </div>
                <select
                  value={row.cabinClass}
                  aria-label="Cabin class"
                  onChange={(e) => { e.stopPropagation(); setCabin(i, e.target.value); }}
                  onClick={(e) => e.stopPropagation()}
                  className="input h-10 w-auto px-3 text-sm flex-shrink-0"
                >
                  {CABIN_CLASSES.map((c) => (
                    <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                  ))}
                </select>
                <span className="text-sm font-semibold tabular-nums w-14 text-right flex-shrink-0">
                  {row.suggestedXp != null ? `+${row.suggestedXp}` : "—"}
                </span>
              </label>
            ))}
          </div>

          <div className="flex items-center gap-3 px-5 py-4 border-t border-line">
            <button type="button" onClick={onClose} className="btn-soft flex-1">Cancel</button>
            <button
              type="button"
              onClick={() => onImport(selected)}
              disabled={importing || selected.length === 0}
              className="btn-primary flex-1"
            >
              {importing ? "Importing…" : `Import ${selected.length} flight${selected.length !== 1 ? "s" : ""}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SafSummary({ entries }: { entries: XpEntry[] }) {
  const safEntries = entries.filter((e) => e.hasSaf);
  const totalSafXp = safEntries.reduce((s, e) => s + (e.safXp ?? 0), 0);
  const totalSafCost = safEntries.reduce((s, e) => s + parseFloat(e.safCostEur ?? "0"), 0);

  return (
    <section aria-label="SAF this year" className="card p-5 flex items-center gap-4">
      <span className="w-11 h-11 rounded-full bg-raised flex items-center justify-center flex-shrink-0" aria-hidden="true">
        <Leaf className="w-5 h-5 text-ok" />
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold">SAF this year</p>
        <p className="text-sm text-muted">
          {safEntries.length} flight{safEntries.length !== 1 ? "s" : ""} with SAF
          {totalSafCost > 0 ? ` · €${totalSafCost.toFixed(2)} spent` : ""}
        </p>
      </div>
      <span className="font-black text-2xl tabular-nums text-ok-fg">+{totalSafXp} XP</span>
    </section>
  );
}
