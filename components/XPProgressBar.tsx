"use client";

import { useState } from "react";
import { format } from "date-fns";
import { getVisibleTiers, MAX_DISPLAY_XP, type TierName } from "@/lib/xp-utils";
import type { XpEntry } from "@/lib/db/schema";
import { entryLabel, totalXp } from "@/lib/entry-display";

interface XPProgressBarProps {
  entries: XpEntry[];
  completed: number;
  withScheduled: number;
  withPlanned: number;
  hiddenTiers?: TierName[];
  /** XP carried over from last year; drawn first as part of "completed". */
  carryoverXp?: number;
}

interface Seg {
  id: string;
  label: string;
  xp: number;
  date: string | null;
  left: number;
  width: number;
  kind: "completed" | "scheduled" | "planned";
}

const SEG_COLOR: Record<Seg["kind"], string> = {
  completed: "bg-ok",
  scheduled: "bg-sched",
  planned: "bg-plan",
};

// Drawn on the navy status card: per-entry segments you can hover or tap,
// tier markers, tier labels and a legend.
export function XPProgressBar({ entries, completed, withScheduled, withPlanned, hiddenTiers = [], carryoverXp = 0 }: XPProgressBarProps) {
  const [active, setActive] = useState<Seg | null>(null);

  const visibleTiers = getVisibleTiers(hiddenTiers);
  const lastTierXp = visibleTiers.length > 0 ? visibleTiers[visibleTiers.length - 1].xp : MAX_DISPLAY_XP;
  // Extend the scale ~15% past the total so any overage is visible
  const cap = Math.max(lastTierXp, Math.ceil((withPlanned * 1.15) / 10) * 10);
  const scheduledOnly = withScheduled - completed;
  const plannedOnly = withPlanned - withScheduled;

  const pct = (xp: number) => Math.min(100, (xp / cap) * 100);
  const pctRaw = (xp: number) => (xp / cap) * 100;

  const byDate = (a: XpEntry, b: XpEntry) => a.date.localeCompare(b.date);
  let cum = 0;
  const segs: Seg[] = [];
  if (carryoverXp > 0) {
    segs.push({ id: "carryover", label: "Rollover from last year", xp: carryoverXp, date: null, left: 0, width: pctRaw(carryoverXp), kind: "completed" });
    cum = carryoverXp;
  }
  for (const kind of ["completed", "scheduled", "planned"] as const) {
    for (const e of entries.filter((x) => x.status === kind && totalXp(x) > 0).sort(byDate)) {
      const xp = totalXp(e);
      segs.push({ id: `${e.id}-${e.date}`, label: entryLabel(e), xp, date: e.date, left: pctRaw(cum), width: pctRaw(xp), kind });
      cum += xp;
    }
  }

  const tipLeft = active ? Math.min(Math.max(active.left + active.width / 2, 12), 88) : 50;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative pt-1" onPointerLeave={(e) => { if (e.pointerType === "mouse") setActive(null); }}>
        {active && (
          <div
            role="status"
            className="absolute z-10 bottom-full mb-2 bg-white text-[#0b1a3a] text-xs rounded-xl px-3 py-2 pointer-events-none whitespace-nowrap shadow-lg"
            style={{ left: `${tipLeft}%`, transform: "translateX(-50%)" }}
          >
            <div className="font-semibold">{active.label}</div>
            <div className="text-[#4a5878]">
              {active.xp} XP{active.date ? ` · ${format(new Date(active.date + "T00:00:00"), "d MMM yyyy")}` : ""}
            </div>
          </div>
        )}

        {/* Track and segments */}
        <div className="relative h-4 rounded-full bg-white/15 overflow-hidden">
          {segs.map((s, i) => (
            <div
              key={s.id}
              className={`absolute inset-y-0 ${SEG_COLOR[s.kind]} transition-[filter] ${active?.id === s.id ? "brightness-125" : ""} ${i > 0 ? "border-l-2 border-hero" : ""}`}
              style={{ left: `${s.left}%`, width: `${Math.max(s.width, 0.4)}%` }}
            />
          ))}
        </div>

        {/* Tier markers */}
        {visibleTiers.map((tier) => (
          <div
            key={tier.name}
            aria-hidden="true"
            className="absolute top-0 h-6 w-0.5 -ml-px rounded-full bg-white pointer-events-none"
            style={{ left: `${pct(tier.xp)}%` }}
          />
        ))}

        {/* Larger invisible hit areas so segments are easy to tap */}
        <div className="absolute inset-x-0 -top-2 h-10">
          {segs.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-label={`${s.label}: ${s.xp} XP`}
              className="absolute inset-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded"
              style={{ left: `${s.left}%`, width: `${Math.max(s.width, 1.5)}%` }}
              // Mouse: hover shows the details. Touch: tap toggles them (taps also
              // fire emulated hover/focus events, which must not pre-open it).
              onPointerEnter={(e) => { if (e.pointerType === "mouse") setActive(s); }}
              onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) setActive(s); }}
              onBlur={() => setActive(null)}
              onClick={() => setActive((prev) => (prev?.id === s.id ? null : s))}
            />
          ))}
        </div>
      </div>

      {/* Tier labels */}
      {visibleTiers.length > 0 && (
        <div className="relative h-8 text-xs" aria-hidden="true">
          {visibleTiers.map((tier) => {
            const pos = pct(tier.xp);
            const reached = completed >= tier.xp;
            const align = pos > 90 ? "right-0 items-end text-right" : pos < 10 ? "items-start" : "-translate-x-1/2 items-center text-center";
            return (
              <div
                key={tier.name}
                className={`absolute top-0 flex flex-col leading-tight ${align}`}
                style={pos > 90 ? undefined : { left: `${pos}%` }}
              >
                <span className={reached ? "font-semibold text-white" : "text-hero-muted"}>{tier.name}</span>
                <span className="text-hero-muted">{tier.xp}</span>
              </div>
            );
          })}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-white">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-ok" />Completed {completed}</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-sched" />Scheduled +{scheduledOnly}</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-plan" />Planned +{plannedOnly}</span>
      </div>
    </div>
  );
}
