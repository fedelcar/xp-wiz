"use client";

import { useState } from "react";
import { format } from "date-fns";
import { X, Repeat } from "lucide-react";
import type { XpEntry } from "@/lib/db/schema";

interface Props {
  candidates: XpEntry[];
  onRemove: (ids: number[]) => Promise<void>;
  onKeep: () => Promise<void>;
  onClose: () => void;
}

// One-time question once Splitpal provides card XP (spec B4): the manual card
// entries for this year and later would count the same XP twice.
export function CardMigrationModal({ candidates, onRemove, onKeep, onClose }: Props) {
  const [selected, setSelected] = useState<Set<number>>(new Set(candidates.map((e) => e.id)));
  const [busy, setBusy] = useState(false);

  function toggle(id: number) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  const n = candidates.length;
  return (
    <div className="sheet-backdrop">
      <div className="sheet-wrap">
        <div role="dialog" aria-modal="true" aria-labelledby="migration-title" className="sheet sm:max-w-lg max-h-[92dvh] flex flex-col">
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-line">
            <div>
              <h2 id="migration-title" className="font-black text-2xl leading-tight">Splitpal now provides card XP</h2>
              <p className="hint mt-2">
                Remove {n === 1 ? "this manual card entry" : `these ${n} manual card entries`} for this year and later? Splitpal&rsquo;s
                entries replace {n === 1 ? "it" : "them"}; keeping both counts the same XP twice. Past completed card entries
                aren&rsquo;t touched.
              </p>
            </div>
            <button type="button" onClick={onClose} className="icon-btn" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="overflow-y-auto flex-1 divide-y divide-line px-5">
            {candidates.map((e) => (
              <label key={e.id} className="flex items-center gap-3 py-3 cursor-pointer">
                <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="w-5 h-5 rounded accent-[rgb(var(--primary))]" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold flex flex-wrap items-center gap-1.5">
                    {e.entryName ?? e.destination}
                    {e.isRecurring && (
                      <span className="badge badge-neutral" title="Removing it removes every year">
                        <Repeat className="w-3 h-3" /> Recurring
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-muted">
                    {format(new Date(`${e.date}T00:00:00`), "d MMM yyyy")} · {e.status}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{e.xp} XP</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-t border-line">
            <button type="button" onClick={() => run(onKeep)} disabled={busy} className="btn-soft flex-1 h-12">
              Keep them
            </button>
            <button
              type="button"
              onClick={() => run(() => onRemove([...selected]))}
              disabled={busy || selected.size === 0}
              className="btn-primary flex-1"
            >
              {busy ? "Working…" : `Remove ${selected.size} entr${selected.size === 1 ? "y" : "ies"}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
