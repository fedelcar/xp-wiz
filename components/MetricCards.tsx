"use client";

import { getVisibleTiers, type TierName } from "@/lib/xp-utils";
import type { XpEntry } from "@/lib/db/schema";
import { format } from "date-fns";
import { Check } from "lucide-react";
import { entryLabel, totalXp } from "@/lib/entry-display";

// Walks entries of the given statuses in date order from `startXp` and returns
// the one whose cumulative XP first reaches `threshold`.
function crossingEntry(
  entries: XpEntry[],
  startXp: number,
  threshold: number,
  statuses: XpEntry["status"][],
): XpEntry | null {
  const list = entries
    .filter((e) => statuses.includes(e.status))
    .sort((a, b) => a.date.localeCompare(b.date));
  let cum = startXp;
  for (const e of list) {
    cum += totalXp(e);
    if (cum >= threshold) return e;
  }
  return null;
}

const shortDate = (d: string) => format(new Date(d + "T00:00:00"), "d MMM");

// ── "With scheduled" / "With planned" ──
export function StatCards({ completed, withScheduled, withPlanned }: { completed: number; withScheduled: number; withPlanned: number }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="card p-5 flex flex-col gap-1">
        <span className="text-sm text-muted">With scheduled</span>
        <span className="font-black text-[44px] leading-none tracking-[-0.02em] tabular-nums">{withScheduled}</span>
        <span className="text-[13px] text-muted">+{withScheduled - completed} booked</span>
      </div>
      <div className="card p-5 flex flex-col gap-1">
        <span className="text-sm text-muted">With planned</span>
        <span className="font-black text-[44px] leading-none tracking-[-0.02em] tabular-nums">{withPlanned}</span>
        <span className="text-[13px] text-muted">+{withPlanned - withScheduled} planned</span>
      </div>
    </div>
  );
}

// ── Next tier, by completed XP ──
export function NextTierCard({ completed, hiddenTiers = [] }: { completed: number; hiddenTiers?: TierName[] }) {
  const tiers = getVisibleTiers(hiddenTiers);
  if (tiers.length === 0) return null;
  const next = tiers.find((t) => completed < t.xp);

  if (!next) {
    const top = tiers[tiers.length - 1];
    return (
      <div className="card bg-tint p-5 flex items-center gap-4">
        <span className="w-11 h-11 rounded-full bg-primary text-white flex items-center justify-center flex-shrink-0">
          <Check className="w-5 h-5" />
        </span>
        <div>
          <p className="text-sm text-accent">Every tier reached</p>
          <p className="font-black text-2xl leading-tight text-accent">{top.name} this year</p>
        </div>
      </div>
    );
  }

  const progress = Math.min(100, (completed / next.xp) * 100);
  return (
    <div className="card bg-tint p-5 flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-3 text-sm text-accent">
        <span>Next tier: {next.name}</span>
        <span className="tabular-nums">{completed} / {next.xp}</span>
      </div>
      <p className="font-black text-4xl leading-none tracking-[-0.02em] text-accent">{next.xp - completed} XP to go</p>
      <div
        className="h-2 rounded-full bg-raised dark:bg-white/15"
        role="progressbar"
        aria-label={`Progress to ${next.name}`}
        aria-valuemin={0}
        aria-valuemax={next.xp}
        aria-valuenow={completed}
      >
        <div className="h-2 rounded-full bg-primary" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

// ── Each tier: reached (and with what), reachable (with which entry), or how far off ──
export function TierList({
  entries,
  completed,
  withPlanned,
  carryoverXp = 0,
  hiddenTiers = [],
}: {
  entries: XpEntry[];
  completed: number;
  withPlanned: number;
  carryoverXp?: number;
  hiddenTiers?: TierName[];
}) {
  const tiers = getVisibleTiers(hiddenTiers);
  if (tiers.length === 0) return null;

  return (
    <section aria-labelledby="tiers-title" className="flex flex-col gap-1">
      <h2 id="tiers-title" className="section-title mb-1">Tiers this year</h2>
      <ul className="flex flex-col">
        {tiers.map((tier) => {
          const reached = completed >= tier.xp;
          const willReach = !reached && withPlanned >= tier.xp;
          let sub: string;
          let badge: { cls: string; text: string } | null = null;

          if (reached) {
            const via = carryoverXp >= tier.xp ? null : crossingEntry(entries, carryoverXp, tier.xp, ["completed"]);
            sub = via ? `${shortDate(via.date)} · ${entryLabel(via)}` : "From last year's rollover";
            badge = { cls: "badge-ok", text: "Reached" };
          } else if (willReach) {
            const via = crossingEntry(entries, completed, tier.xp, ["scheduled", "planned"]);
            sub = via ? `${shortDate(via.date)} · ${entryLabel(via)}` : "Projected";
            badge = via?.status === "scheduled"
              ? { cls: "badge-sched", text: "Scheduled" }
              : { cls: "badge-plan", text: "Planned" };
          } else {
            sub = `${tier.xp - withPlanned} XP short, even with planned`;
          }

          return (
            <li key={tier.name} className="flex items-center gap-3 py-2.5">
              <span className="w-10 h-10 rounded-full bg-surface flex items-center justify-center flex-shrink-0" aria-hidden="true">
                <span className={`w-4 h-4 rounded-full ${tier.bg}`} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold leading-snug">{tier.name} · {tier.xp}</p>
                <p className="text-sm text-muted truncate">{sub}</p>
              </div>
              {badge && <span className={`badge ${badge.cls} text-[13px] px-3 py-1`}>{badge.text}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
