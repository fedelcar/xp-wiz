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
    warn: { card: "bg-warn-bg text-warn-fg", dot: "bg-plan text-[#2b1d00]" },
    info: { card: "bg-tint text-accent", dot: "bg-primary text-white" },
    error: { card: "bg-bad-bg text-bad-fg", dot: "bg-bad text-white" },
  }[tone];
  return (
    <div className={`card ${tones.card} p-4 flex items-start gap-3 text-[15px]`}>
      <span className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${tones.dot}`} aria-hidden="true">{icon}</span>
      <div className="flex-1 min-w-0 pt-1">{children}</div>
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
      <Notice key="sync" tone="error" icon={<CloudOff className="w-4 h-4" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">
              {p.lastSyncAt ? `Card XP last synced ${timeAgo(p.lastSyncAt)}` : "Card XP hasn't synced from Splitpal yet"}
            </p>
            {failed && <p className="text-sm opacity-90 mt-0.5">Splitpal: {p.lastSyncStatus}</p>}
          </div>
          <button onClick={p.onRetry} disabled={p.syncing} className="btn-secondary btn-sm">
            <RefreshCw className={`w-3.5 h-3.5 ${p.syncing ? "animate-spin" : ""}`} />
            {p.syncing ? "Syncing…" : "Retry"}
          </button>
        </div>
      </Notice>
    );
  }

  if (p.duplicates.length > 0) {
    notices.push(
      <Notice key="dup" tone="warn" icon={<Copy className="w-4 h-4" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            <span className="font-semibold">
              {p.duplicates.length} manual card entr{p.duplicates.length === 1 ? "y" : "ies"} ({duplicateXp} XP)
            </span>{" "}
            may double-count with Splitpal&rsquo;s card XP.
          </p>
          <button onClick={p.onReviewDuplicates} className="btn-secondary btn-sm">Review</button>
        </div>
      </Notice>
    );
  }

  if (atRiskXp > 0) {
    const reasons = [...new Set(p.atRisk.map((e) => e.details?.risk_reason).filter(Boolean))];
    notices.push(
      <Notice key="risk" tone="warn" icon={<AlertTriangle className="w-4 h-4" />}>
        <p className="font-semibold">{atRiskXp} XP at risk of landing next year</p>
        {reasons.length > 0 && (
          <ul className="text-sm opacity-90 mt-0.5 space-y-0.5">
            {reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
        )}
      </Notice>
    );
  }

  if (p.nextYear && p.nextYear.xp > 0) {
    const ny = p.nextYear;
    notices.push(
      <Notice key="next" tone="info" icon={<CalendarRange className="w-4 h-4" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            <span className="font-semibold">+{ny.xp} card XP</span> from Splitpal lands in {ny.year}.
          </p>
          {ny.onShow && (
            <button onClick={ny.onShow} className="btn-secondary btn-sm">Show {ny.year}</button>
          )}
        </div>
      </Notice>
    );
  }

  if (p.cutoffMismatch) {
    const m = p.cutoffMismatch;
    notices.push(
      <Notice key="cutoff" tone="warn" icon={<CalendarRange className="w-4 h-4" />}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            Splitpal&rsquo;s qualification year starts on <span className="font-semibold">{monthDay(m.splitpal.month, m.splitpal.day)}</span>,
            your year window on <span className="font-semibold">{monthDay(m.mine.month, m.mine.day)}</span>. Card XP posting between
            the two would count in different years.
          </p>
          <button onClick={m.onApply} className="btn-secondary btn-sm">
            Use {monthDay(m.splitpal.month, m.splitpal.day)}
          </button>
        </div>
      </Notice>
    );
  }

  if (notices.length === 0) return null;
  return <div className="flex flex-col gap-3">{notices}</div>;
}
