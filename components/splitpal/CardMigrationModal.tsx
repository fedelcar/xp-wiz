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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="card w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[rgb(var(--border))]">
          <div>
            <h3 className="font-semibold text-[rgb(var(--text))]">Splitpal now provides card XP</h3>
            <p className="text-xs text-[rgb(var(--muted))] mt-1">
              Remove {n === 1 ? "this manual card entry" : `these ${n} manual card entries`} for this year and later? Splitpal&rsquo;s
              entries replace {n === 1 ? "it" : "them"}; keeping both counts the same XP twice. Past completed card entries
              aren&rsquo;t touched.
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 flex-shrink-0">
            <X className="w-4 h-4 text-[rgb(var(--muted))]" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 divide-y divide-[rgb(var(--border))]">
          {candidates.map((e) => (
            <label key={e.id} className="flex items-center gap-3 px-5 py-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="w-4 h-4 rounded accent-af-sky" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[rgb(var(--text))] flex items-center gap-1.5">
                  {e.entryName ?? e.destination}
                  {e.isRecurring && (
                    <span className="badge bg-slate-100 dark:bg-slate-800 text-[rgb(var(--muted))]" title="Removing it removes every year">
                      <Repeat className="w-3 h-3" /> recurring
                    </span>
                  )}
                </p>
                <p className="text-xs text-[rgb(var(--muted))]">
                  {format(new Date(`${e.date}T00:00:00`), "dd MMM yyyy")} · {e.status}
                </p>
              </div>
              <span className="text-sm font-bold tabular-nums text-[rgb(var(--text))]">{e.xp} XP</span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-t border-[rgb(var(--border))]">
          <button onClick={() => run(onKeep)} disabled={busy} className="btn-secondary disabled:opacity-50">
            Keep them
          </button>
          <button
            onClick={() => run(() => onRemove([...selected]))}
            disabled={busy || selected.size === 0}
            className="btn-primary disabled:opacity-50"
          >
            {busy ? "Working…" : `Remove ${selected.size} entr${selected.size === 1 ? "y" : "ies"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
