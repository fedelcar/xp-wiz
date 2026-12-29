"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { TIERS, type TierName } from "@/lib/xp-utils";

interface SettingsPanelProps {
  cutoffMonth: number;
  cutoffDay: number;
  hiddenTiers: TierName[];
  calendarIcsUrl?: string;
  onSave: (month: number, day: number, hiddenTiers: TierName[], calendarIcsUrl: string) => Promise<void>;
  onClose: () => void;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function SettingsPanel({ cutoffMonth, cutoffDay, hiddenTiers, calendarIcsUrl = "", onSave, onClose }: SettingsPanelProps) {
  const [month, setMonth] = useState(cutoffMonth);
  const [day, setDay] = useState(cutoffDay);
  const [hidden, setHidden] = useState<TierName[]>(hiddenTiers);
  const [icsUrl, setIcsUrl] = useState(calendarIcsUrl);
  const [saving, setSaving] = useState(false);

  function toggleTier(name: TierName) {
    setHidden((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
    );
  }

  async function handleSave() {
    setSaving(true);
    await onSave(month, day, hidden, icsUrl);
    setSaving(false);
    onClose();
  }

  return (
    <section aria-labelledby="settings-title" className="card p-5 sm:p-6 flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="settings-title" className="font-black text-3xl leading-tight">Settings</h2>
        <button type="button" onClick={onClose} className="icon-btn bg-raised" aria-label="Close settings">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-semibold">Status year starts on</h3>
        <p className="hint">
          Your Flying Blue status year resets on this date. Entries are grouped in the 12 months from this day each year.
        </p>
        <div className="flex gap-3 mt-1">
          <div className="flex-1">
            <label htmlFor="cutoff-month" className="label">Month</label>
            <select
              id="cutoff-month"
              className="input"
              value={month}
              onChange={(e) => setMonth(parseInt(e.target.value))}
            >
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
          <div className="w-24">
            <label htmlFor="cutoff-day" className="label">Day</label>
            <input
              id="cutoff-day"
              type="number"
              inputMode="numeric"
              className="input"
              value={day}
              onChange={(e) => setDay(Math.max(1, Math.min(31, parseInt(e.target.value) || 1)))}
              min={1}
              max={31}
            />
          </div>
        </div>
        <p className="hint">
          Currently: <span className="font-semibold text-ink">{day} {MONTHS[month - 1]}</span>
        </p>
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-5">
        <h3 className="font-semibold">Visible tiers</h3>
        <p className="hint">Hide tiers you don&rsquo;t care about from the status card and tier list.</p>
        <div className="flex flex-col gap-2 mt-1">
          {TIERS.map((tier) => {
            const isVisible = !hidden.includes(tier.name);
            return (
              <label
                key={tier.name}
                className="flex items-center justify-between gap-3 min-h-[52px] px-4 rounded-2xl bg-raised cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={isVisible}
                    onChange={() => toggleTier(tier.name)}
                    className="w-5 h-5 rounded accent-[rgb(var(--primary))]"
                  />
                  <span className={`w-3 h-3 rounded-full ${tier.bg}`} aria-hidden="true" />
                  <span className="font-semibold">{tier.name}</span>
                </span>
                <span className="text-sm text-muted tabular-nums">{tier.xp} XP</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2 border-t border-line pt-5">
        <label htmlFor="ics-url" className="font-semibold">Flighty / Google Calendar sync</label>
        <p className="hint">
          Paste your Google Calendar private iCal URL (Calendar settings → your calendar → &ldquo;Secret address in iCal format&rdquo;).
          Flighty adds your flights there automatically.
        </p>
        <input
          id="ics-url"
          type="url"
          className="input text-sm font-mono mt-1"
          placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
          value={icsUrl}
          onChange={(e) => setIcsUrl(e.target.value)}
        />
      </div>

      <button type="button" onClick={handleSave} disabled={saving} className="btn-primary w-full sm:w-auto sm:self-start">
        {saving ? "Saving…" : "Save settings"}
      </button>
    </section>
  );
}
