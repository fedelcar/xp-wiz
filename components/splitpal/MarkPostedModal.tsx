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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="card w-full max-w-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-semibold text-[rgb(var(--text))]">Mark as posted</h3>
            <p className="text-xs text-[rgb(var(--muted))] mt-0.5">{entry.entryName ?? entry.destination}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="w-4 h-4 text-[rgb(var(--muted))]" />
          </button>
        </div>

        {localOnly ? (
          <div className="space-y-4">
            <p className="text-sm text-amber-600 dark:text-amber-400 flex gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>
                Saved in XP Wiz, but not confirmed in Splitpal: {localOnly}. The entry stays as you entered it; use
                &ldquo;Mark as posted&rdquo; again to retry.
              </span>
            </p>
            <button onClick={onClose} className="btn-primary w-full">OK</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-xs text-[rgb(var(--muted))]">
              Enter the XP that actually appeared on your Flying Blue account. XP Wiz tells Splitpal, then re-syncs.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">XP posted</label>
                <input type="number" min={0} required className="input" value={xp} onChange={(e) => setXp(e.target.value)} />
              </div>
              <div>
                <label className="label">Posted on</label>
                <input type="date" required className="input" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            {error && <p className="text-xs text-red-500">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
                {saving ? "Saving…" : "Mark as posted"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
