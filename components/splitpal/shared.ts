import type { UserSettings, XpEntry } from "@/lib/db/schema";

// Settings as /api/settings returns them: no token or ETag, dates as strings.
export type ClientSettings = Partial<
  Omit<UserSettings, "splitpalToken" | "splitpalEtag" | "splitpalLastSyncAt"> & {
    splitpalLastSyncAt: string | null;
    splitpalConnected: boolean;
  }
>;

export interface SyncResponse {
  ok: boolean;
  skipped?: boolean;
  notModified?: boolean;
  created?: number;
  updated?: number;
  deleted?: number;
  skippedLocked?: number;
  error?: string;
}

export function syncSummary(r: SyncResponse): string {
  if (!r.ok) return `Sync failed: ${r.error ?? "unknown error"}`;
  if (r.skipped) return "Already up to date.";
  if (r.notModified) return "Synced — nothing changed.";
  const parts = [
    r.created ? `${r.created} added` : null,
    r.updated ? `${r.updated} updated` : null,
    r.deleted ? `${r.deleted} removed` : null,
    r.skippedLocked ? `${r.skippedLocked} kept as you edited them` : null,
  ].filter(Boolean);
  return `Synced${parts.length ? ` — ${parts.join(", ")}` : ""}.`;
}

export const isSynced = (e: Pick<XpEntry, "source">) => e.source === "splitpal";
