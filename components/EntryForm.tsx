"use client";

import { useState, useEffect } from "react";
import { format } from "date-fns";
import type { XpEntry, EntryStatus, EntryType, CabinClass } from "@/lib/db/schema";
import { getYearWindow, suggestXp } from "@/lib/xp-utils";
import { CLASS_NAME, STATUS_DOT, STATUS_LABEL } from "@/lib/entry-display";
import { X, Wand2, AlertTriangle } from "lucide-react";
import { XpLogo } from "./XpLogo";

interface EntryFormProps {
  entry?: XpEntry | null;
  defaultYear?: number;
  cutoffMonth?: number;
  cutoffDay?: number;
  onSave: (data: Partial<XpEntry>) => Promise<void>;
  onCancel: () => void;
}

const STATUSES: EntryStatus[] = ["completed", "scheduled", "planned"];
const TYPES: { value: EntryType; label: string }[] = [
  { value: "flight", label: "Flight" },
  { value: "card", label: "Card" },
  { value: "bonus", label: "Bonus" },
];
const CLASSES: CabinClass[] = ["economy", "comfort", "business", "first"];

const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Today if it falls in the status year being viewed; otherwise today's day and
// month moved into that year's window, so a new entry lands in the year on screen.
function defaultDate(defaultYear: number | undefined, cutoffMonth: number, cutoffDay: number): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (defaultYear == null) return toIso(today);
  const { start, end } = getYearWindow(defaultYear, cutoffMonth, cutoffDay);
  if (today >= start && today <= end) return toIso(today);
  const d = new Date(start.getFullYear(), today.getMonth(), today.getDate());
  if (d < start) d.setFullYear(d.getFullYear() + 1);
  return toIso(d > end ? start : d);
}

// The status year a date counts toward (same rule as getYearWindow).
function membershipYear(date: string, cutoffMonth: number, cutoffDay: number): number | null {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return null;
  if (cutoffMonth === 1 && cutoffDay === 1) return y;
  return m > cutoffMonth || (m === cutoffMonth && d >= cutoffDay) ? y + 1 : y;
}

export function EntryForm({ entry, defaultYear, cutoffMonth = 1, cutoffDay = 1, onSave, onCancel }: EntryFormProps) {
  const [form, setForm] = useState({
    date: entry?.date ?? defaultDate(defaultYear, cutoffMonth, cutoffDay),
    destination: entry?.destination ?? "",
    isReturn: entry?.isReturn ?? false,
    status: (entry?.status ?? "planned") as EntryStatus,
    entryType: (entry?.entryType ?? "flight") as EntryType,
    cabinClass: (entry?.cabinClass ?? "economy") as CabinClass,
    returnCabinClass: (entry?.returnCabinClass ?? null) as CabinClass | null,
    xp: entry?.xp ?? 0,
    hasSaf: entry?.hasSaf ?? false,
    safXp: entry?.safXp ?? 0,
    safCostEur: entry?.safCostEur ?? "",
    entryName: entry?.entryName ?? "",
    isRecurring: entry?.isRecurring ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [suggestedXp, setSuggestedXp] = useState<number | null>(null);

  // Re-compute XP suggestion whenever destination / class / return changes
  useEffect(() => {
    if (form.entryType !== "flight") { setSuggestedXp(null); return; }
    const s = suggestXp(form.destination, form.cabinClass, form.isReturn, form.returnCabinClass ?? undefined);
    setSuggestedXp(s);
  }, [form.destination, form.cabinClass, form.returnCabinClass, form.isReturn, form.entryType]);

  function set<K extends keyof typeof form>(key: K, val: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: val }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    await onSave({
      date: form.date,
      destination: form.entryType === "flight" ? form.destination.toUpperCase() : form.destination,
      isReturn: form.entryType === "flight" ? form.isReturn : false,
      status: form.status,
      entryType: form.entryType,
      cabinClass: form.entryType === "flight" ? form.cabinClass : undefined,
      returnCabinClass: (form.entryType === "flight" && form.isReturn && form.returnCabinClass)
        ? form.returnCabinClass : undefined,
      xp: form.xp,
      hasSaf: form.entryType === "flight" ? form.hasSaf : false,
      safXp: form.hasSaf ? form.safXp : 0,
      safCostEur: form.hasSaf && form.safCostEur ? form.safCostEur.toString() : null,
      entryName: form.entryType !== "flight" ? (form.entryName || form.destination) : null,
      isRecurring: form.entryType === "card" ? form.isRecurring : false,
    });
    setSaving(false);
  }

  const isFlight = form.entryType === "flight";
  const isCard = form.entryType === "card";
  const returnClass = form.returnCabinClass ?? form.cabinClass;

  const year = membershipYear(form.date, cutoffMonth, cutoffDay);
  const win = year ? getYearWindow(year, cutoffMonth, cutoffDay) : null;

  // Per-leg breakdown of the suggestion
  const outXp = isFlight ? suggestXp(form.destination, form.cabinClass, false) : null;
  const retXp = isFlight && form.isReturn ? suggestXp(form.destination, returnClass, false) : null;

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6 screen-top px-5 pb-8 sm:p-6">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onCancel} className="icon-btn" aria-label="Close">
          <X className="w-5 h-5" />
        </button>
        <XpLogo size={32} />
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-black text-[44px] leading-none tracking-[-0.02em]">{entry ? "Edit entry" : "Add entry"}</h2>
        <span className="w-7 h-1 rounded-full bg-af-red mt-1" aria-hidden="true" />
        {year && win && (
          <p className="hint">
            Counts toward {year} · {format(win.start, "d MMM yyyy")} – {format(win.end, "d MMM yyyy")}
          </p>
        )}
      </div>

      {entry?.source === "splitpal" && (
        <p className="card bg-warn-bg text-warn-fg p-4 text-sm flex gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>
            This card XP comes from Splitpal. Saving your changes overrides it: syncs stop updating this entry until you
            use &ldquo;Revert to Splitpal&rdquo;.
          </span>
        </p>
      )}

      {/* Type */}
      <div role="group" aria-label="Type" className="seg">
        {TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-pressed={form.entryType === t.value}
            onClick={() => set("entryType", t.value)}
            className="seg-item"
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Flight: destination + return */}
      {isFlight && (
        <div className="rounded-3xl border border-ink p-5 flex flex-col gap-1">
          <label htmlFor="destination" className="text-sm text-muted">To</label>
          <input
            id="destination"
            className="w-full bg-transparent font-black text-4xl uppercase tracking-tight placeholder:text-muted/50 focus:outline-none"
            placeholder="DUB"
            value={form.destination}
            onChange={(e) => set("destination", e.target.value.toUpperCase())}
            maxLength={4}
            autoCapitalize="characters"
            autoComplete="off"
            required
          />
          <p className="text-[13px] text-muted mb-2">Airport code, e.g. JFK</p>
          <div className="border-t border-line pt-2">
            <SwitchRow
              label="Return flight"
              checked={form.isReturn}
              onChange={(v) => {
                set("isReturn", v);
                if (!v) set("returnCabinClass", null);
              }}
            />
          </div>
        </div>
      )}

      {/* Card / bonus name */}
      {!isFlight && (
        <div>
          <label htmlFor="entry-name" className="label">{isCard ? "Card name" : "Source"}</label>
          <input
            id="entry-name"
            className="input"
            placeholder={isCard ? "e.g. Amex Platinum" : "e.g. Promotional bonus"}
            value={form.destination}
            onChange={(e) => set("destination", e.target.value)}
            required
          />
        </div>
      )}

      {/* Date */}
      <div>
        <label htmlFor="entry-date" className="label">Date</label>
        <input
          id="entry-date"
          type="date"
          className="input"
          value={form.date}
          onChange={(e) => set("date", e.target.value)}
          required
        />
      </div>

      {/* Status */}
      <fieldset>
        <legend className="label">Status</legend>
        <div className="grid grid-cols-3 gap-2">
          {STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={form.status === s}
              onClick={() => set("status", s)}
              className="chip px-2"
            >
              <span className={`w-2.5 h-2.5 rounded-full ${STATUS_DOT[s]}`} aria-hidden="true" />
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Cabin classes */}
      {isFlight && (
        <fieldset>
          <legend className="label">{form.isReturn ? "Outbound class" : "Cabin class"}</legend>
          <div className="grid grid-cols-4 gap-2">
            {CLASSES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={form.cabinClass === c}
                onClick={() => set("cabinClass", c)}
                className="chip px-1 text-[13px]"
              >
                {CLASS_NAME[c]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {isFlight && form.isReturn && (
        <fieldset>
          <legend className="label">Return class</legend>
          <div className="grid grid-cols-4 gap-2">
            {CLASSES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={returnClass === c}
                onClick={() => set("returnCabinClass", c === form.cabinClass ? null : c)}
                className="chip px-1 text-[13px]"
              >
                {CLASS_NAME[c]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {/* XP */}
      <div className="card p-5 flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col min-w-0 flex-1">
            <label htmlFor="entry-xp" className="text-sm font-semibold">XP</label>
            <input
              id="entry-xp"
              type="number"
              inputMode="numeric"
              className="w-full bg-transparent font-black text-5xl leading-tight tabular-nums focus:outline-none"
              value={form.xp}
              onChange={(e) => set("xp", parseInt(e.target.value) || 0)}
              onFocus={(e) => e.target.select()}
              min={0}
              required
            />
          </div>
          {suggestedXp !== null && form.xp !== suggestedXp && (
            <button
              type="button"
              onClick={() => set("xp", suggestedXp)}
              className="btn-secondary btn-sm mb-2"
              title={`Use suggested: ${suggestedXp} XP`}
            >
              <Wand2 className="w-4 h-4" />
              Use {suggestedXp}
            </button>
          )}
        </div>

        {isFlight && form.destination.length >= 3 && (
          outXp !== null ? (
            <div className="border-t border-line pt-3 flex flex-col gap-1.5 text-sm">
              <div className="flex justify-between text-muted">
                <span>Outbound · {CLASS_NAME[form.cabinClass]}</span>
                <span className="tabular-nums">{outXp}</span>
              </div>
              {retXp !== null && (
                <div className="flex justify-between text-muted">
                  <span>Return · {CLASS_NAME[returnClass]}</span>
                  <span className="tabular-nums">{retXp}</span>
                </div>
              )}
              <div className="flex justify-between font-semibold">
                <span>Suggested XP</span>
                <span className="tabular-nums">{suggestedXp}</span>
              </div>
            </div>
          ) : (
            <p className="border-t border-line pt-3 text-sm text-muted">
              No suggestion for {form.destination} yet. Enter the XP from your booking.
            </p>
          )
        )}
      </div>

      {/* Recurring card */}
      {isCard && (
        <div className="rounded-3xl border border-line px-5 py-2">
          <SwitchRow
            label="Recurring yearly"
            hint="Repeats every year from this date on"
            checked={form.isRecurring}
            onChange={(v) => set("isRecurring", v)}
          />
        </div>
      )}

      {/* SAF */}
      {isFlight && (
        <div className="rounded-3xl border border-line px-5 py-2 flex flex-col">
          <SwitchRow
            label="SAF purchase"
            hint="Add SAF XP and what it cost (€)"
            checked={form.hasSaf}
            onChange={(v) => set("hasSaf", v)}
          />
          {form.hasSaf && (
            <div className="grid grid-cols-2 gap-3 pt-2 pb-3">
              <div>
                <label htmlFor="saf-xp" className="label">SAF XP</label>
                <input
                  id="saf-xp"
                  type="number"
                  inputMode="numeric"
                  className="input"
                  value={form.safXp}
                  onChange={(e) => set("safXp", parseInt(e.target.value) || 0)}
                  min={0}
                />
              </div>
              <div>
                <label htmlFor="saf-cost" className="label">Cost (€)</label>
                <input
                  id="saf-cost"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  className="input"
                  placeholder="0.00"
                  value={form.safCostEur}
                  onChange={(e) => set("safCostEur", e.target.value)}
                  min={0}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col gap-3 pt-1">
        <button type="submit" disabled={saving} className="btn-primary w-full">
          {saving ? "Saving…" : entry ? "Save changes" : "Save entry"}
        </button>
        <button type="button" onClick={onCancel} className="btn-soft w-full h-12">
          Cancel
        </button>
      </div>
    </form>
  );
}

function SwitchRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full min-h-[48px] flex items-center justify-between gap-3 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span className="flex flex-col">
        <span className="font-semibold">{label}</span>
        {hint && <span className="text-[13px] text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden="true"
        className={`relative w-[52px] h-8 rounded-full p-[3px] transition-colors flex-shrink-0 ${checked ? "bg-primary" : "bg-line"}`}
      >
        <span className={`block w-[26px] h-[26px] rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}
