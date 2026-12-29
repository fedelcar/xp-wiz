"use client";

import { format } from "date-fns";
import type { XpEntry } from "@/lib/db/schema";
import { getVisibleTiers, type TierName } from "@/lib/xp-utils";
import { XPProgressBar } from "./XPProgressBar";

interface Props {
  entries: XpEntry[];
  completed: number;
  withScheduled: number;
  withPlanned: number;
  hiddenTiers: TierName[];
  carryoverXp: number;
  window: { start: Date; end: Date };
}

// The navy status card at the top of the dashboard.
export function StatusHero({ entries, completed, withScheduled, withPlanned, hiddenTiers, carryoverXp, window }: Props) {
  const tiers = getVisibleTiers(hiddenTiers);
  const highest = (xp: number) => [...tiers].reverse().find((t) => xp >= t.xp) ?? null;
  const next = (xp: number) => tiers.find((t) => xp < t.xp) ?? null;

  const reachedNow = highest(completed);
  const nextNow = next(completed);
  const nowText = reachedNow
    ? `${reachedNow.name} reached`
    : nextNow
      ? `${nextNow.xp - completed} XP to ${nextNow.name}`
      : null;

  let plannedText: string | null = null;
  if (withPlanned > completed) {
    const top = highest(withPlanned);
    const after = next(withPlanned);
    const tail = top
      ? withPlanned > top.xp ? `${withPlanned - top.xp} over ${top.name}` : `${top.name} reached`
      : after ? `${after.xp - withPlanned} short of ${after.name}` : null;
    plannedText = `With planned: ${withPlanned} XP${tail ? `, ${tail}` : ""}`;
  }

  return (
    <section aria-label="Status this year" className="card bg-hero text-white p-6 flex flex-col gap-4">
      <div className="flex items-center gap-2.5">
        <span className="w-7 h-1 rounded-full bg-af-red flex-shrink-0" aria-hidden="true" />
        <span className="text-sm text-hero-muted">
          {format(window.start, "d MMM yyyy")} – {format(window.end, "d MMM yyyy")}
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <p className="flex items-baseline gap-2 leading-none">
          <span className="font-black tracking-[-0.03em] text-[clamp(72px,24vw,112px)] leading-[0.85] tabular-nums">{completed}</span>
          <span className="font-black text-4xl leading-none">XP</span>
        </p>
        <p className="text-base font-semibold">
          Completed so far{nowText ? ` · ${nowText}` : ""}
        </p>
        {carryoverXp > 0 && (
          <p className="text-sm text-hero-muted">
            {completed - carryoverXp} earned this year + <span className="text-plan font-semibold">{carryoverXp} rollover</span>
          </p>
        )}
      </div>

      <XPProgressBar
        entries={entries}
        completed={completed}
        withScheduled={withScheduled}
        withPlanned={withPlanned}
        hiddenTiers={hiddenTiers}
        carryoverXp={carryoverXp}
      />

      {plannedText && <p className="text-sm text-hero-muted">{plannedText}</p>}
    </section>
  );
}
