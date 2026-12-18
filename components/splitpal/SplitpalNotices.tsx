"use client";

import { AlertTriangle, CalendarRange, CloudOff, Copy, RefreshCw } from "lucide-react";
import type { XpEntry } from "@/lib/db/schema";
import { monthDay, timeAgo } from "@/lib/splitpal/format";

interface Props {
  // Sync health
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  syncing: boolean;
  onRetry: () => void;
  // Manual card entries that double-count with synced ones
  duplicates: XpEntry[];
  onReviewDuplicates: () => void;
  // Synced XP that may miss this year's cutoff
  atRisk: XpEntry[];
  // Synced card XP that lands in the next membership year
  nextYear: { year: number; xp: number; onShow: (() => void) | null } | null;
  // Splitpal's qualification year doesn't start on the user's cutoff
  cutoffMismatch: { splitpal: { month: number; day: number }; mine: { month: number; day: number }; onApply: () => void } | null;
}

const STALE_MS = 2 * 24 * 60 * 60 * 1000;

function Notice({ tone, icon, children }: { tone: "warn" | "info" | "error"; icon: React.ReactNode; children: React.ReactNode }) {
  const tones = {
    warn: "border-l-amber-500 bg-amber-50/60 dark:bg-amber-900/10",
    info: "border-l-af-sky bg-sky-50/60 dark:bg-sky-900/10",
    error: "border-l-red-500 bg-red-50/60 dark:bg-red-900/10",
  };
  return (
    <div className={`card border-l-4 ${tones[tone]} px-4 py-3 flex items-start gap-3 text-sm text-[rgb(var(--text))]`}>
      <span className="mt-0.5 flex-shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

export function SplitpalNotices(p: Props) {
  const failed = !!p.lastSyncStatus && p.lastSyncStatus !== "ok";
  const stale = p.lastSyncAt ? Date.now() - new Date(p.lastSyncAt).getTime() > STALE_MS : false;
  const atRiskXp = p.atRisk.reduce((s, e) => s + e.xp, 0);
  const duplicateXp = p.duplicates.reduce((s, e) => s + e.xp, 0);

  const notices: React.ReactNode[] = [];

  if (failed || stale) {
    notices.push(
      <Notice key="sync" tone="error" icon={<CloudOff className="w-4 h-4 text-red-500" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-medium">
              {p.lastSyncAt ? `Card XP last synced ${timeAgo(p.lastSyncAt)}` : "Card XP hasn't synced from Splitpal yet"}
            </p>
            {failed && <p className="text-xs text-[rgb(var(--muted))] mt-0.5">Splitpal: {p.lastSyncStatus}</p>}
          </div>
          <button onClick={p.onRetry} disabled={p.syncing} className="btn-secondary text-xs py-1 px-3 flex items-center gap-1.5 disabled:opacity-50">
            <RefreshCw className={`w-3.5 h-3.5 ${p.syncing ? "animate-spin" : ""}`} />
            {p.syncing ? "Syncing…" : "Retry"}
          </button>
        </div>
      </Notice>
    );
  }

  if (p.duplicates.length > 0) {
    notices.push(
      <Notice key="dup" tone="warn" icon={<Copy className="w-4 h-4 text-amber-500" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            <span className="font-medium">
              {p.duplicates.length} manual card entr{p.duplicates.length === 1 ? "y" : "ies"} ({duplicateXp} XP)
            </span>{" "}
            may double-count with Splitpal&rsquo;s card XP.
          </p>
          <button onClick={p.onReviewDuplicates} className="btn-secondary text-xs py-1 px-3">Review</button>
        </div>
      </Notice>
    );
  }

  if (atRiskXp > 0) {
    const reasons = [...new Set(p.atRisk.map((e) => e.details?.risk_reason).filter(Boolean))];
    notices.push(
      <Notice key="risk" tone="warn" icon={<AlertTriangle className="w-4 h-4 text-amber-500" />}>
        <p className="font-medium">{atRiskXp} XP at risk of landing next year</p>
        {reasons.length > 0 && (
          <ul className="text-xs text-[rgb(var(--muted))] mt-0.5 space-y-0.5">
            {reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
        )}
      </Notice>
    );
  }

  if (p.nextYear && p.nextYear.xp > 0) {
    const ny = p.nextYear;
    notices.push(
      <Notice key="next" tone="info" icon={<CalendarRange className="w-4 h-4 text-af-sky" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            <span className="font-medium">+{ny.xp} card XP</span> from Splitpal lands in {ny.year}.
          </p>
          {ny.onShow && (
            <button onClick={ny.onShow} className="btn-secondary text-xs py-1 px-3">Show {ny.year}</button>
          )}
        </div>
      </Notice>
    );
  }

  if (p.cutoffMismatch) {
    const m = p.cutoffMismatch;
    notices.push(
      <Notice key="cutoff" tone="warn" icon={<CalendarRange className="w-4 h-4 text-amber-500" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            Splitpal&rsquo;s qualification year starts on <span className="font-medium">{monthDay(m.splitpal.month, m.splitpal.day)}</span>,
            your year window on <span className="font-medium">{monthDay(m.mine.month, m.mine.day)}</span>. Card XP posting between
            the two would count in different years.
          </p>
          <button onClick={m.onApply} className="btn-secondary text-xs py-1 px-3">
            Use {monthDay(m.splitpal.month, m.splitpal.day)}
          </button>
        </div>
      </Notice>
    );
  }

  if (notices.length === 0) return null;
  return <div className="space-y-2">{notices}</div>;
}
