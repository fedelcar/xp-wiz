"use client";

import { useState } from "react";
import { X, AlertTriangle } from "lucide-react";
import type { XpEntry } from "@/lib/db/schema";

interface Props {
  entry: XpEntry;
  onClose: () => void;
  onDone: () => Promise<void>;
}

// "Mark as posted" for a synced card entry (spec B5).
export function MarkPostedModal({ entry, onClose, onDone }: Props) {
  const unconfirmed = entry.details?.post_unconfirmed;
  const [xp, setXp] = useState(String(unconfirmed?.xp ?? entry.xp));
  const [date, setDate] = useState(unconfirmed?.posted_date ?? entry.date);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localOnly, setLocalOnly] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/splitpal/posted", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId: entry.id, xp: parseInt(xp, 10), postedDate: date }),
      });
      const r = await res.json();
      if (!res.ok) {
        setError(r.error ?? "Couldn't save");
        return;
      }
      await onDone();
      if (r.ok) onClose();
      else setLocalOnly(r.error ?? "Splitpal didn't respond");
    } catch {
      setError("Couldn't reach XP Wiz's server");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-wrap">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="posted-title"
          onClick={(e) => e.stopPropagation()}
          className="sheet sm:max-w-sm p-5 sm:p-6 flex flex-col gap-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="posted-title" className="font-black text-2xl leading-tight">Mark as posted</h2>
              <p className="hint mt-1">{entry.entryName ?? entry.destination}</p>
            </div>
            <button type="button" onClick={onClose} className="icon-btn" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>

          {localOnly ? (
            <div className="flex flex-col gap-4">
              <p className="card bg-warn-bg text-warn-fg p-4 text-sm flex gap-2">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>
                  Saved in XP Wiz, but not confirmed in Splitpal: {localOnly}. The entry stays as you entered it; use
                  &ldquo;Mark as posted&rdquo; again to retry.
                </span>
              </p>
              <button type="button" onClick={onClose} className="btn-primary w-full">OK</button>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-4">
              <p className="hint">
                Enter the XP that actually appeared on your Flying Blue account. XP Wiz tells Splitpal, then re-syncs.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="posted-xp" className="label">XP posted</label>
                  <input id="posted-xp" type="number" inputMode="numeric" min={0} required className="input" value={xp} onChange={(e) => setXp(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="posted-date" className="label">Posted on</label>
                  <input id="posted-date" type="date" required className="input" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
              </div>
              {error && <p className="text-sm text-bad-fg">{error}</p>}
              <div className="flex gap-3">
                <button type="button" onClick={onClose} className="btn-soft flex-1 h-12">Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? "Saving…" : "Mark as posted"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
