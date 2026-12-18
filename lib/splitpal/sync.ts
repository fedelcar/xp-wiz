// Splitpal → XP Wiz card XP sync (spec B3). Server-only.

import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings, xpEntries, type UserSettings } from "@/lib/db/schema";
import { fetchCardEvents } from "./client";
import { decryptToken } from "./crypto";
import { eventToEntryValues, planSync, syncRange } from "./plan";

export const STALE_AFTER_MS = 6 * 60 * 60 * 1000;

export interface SyncResult {
  ok: boolean;
  notModified?: boolean;
  created: number;
  updated: number;
  deleted: number;
  skippedLocked: number;
  error?: string;
  lastSyncAt: string | null;
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isConnected(s: Pick<UserSettings, "splitpalBaseUrl" | "splitpalToken"> | undefined | null): boolean {
  return !!(s?.splitpalBaseUrl && s?.splitpalToken);
}

export async function getSettings(userId: string): Promise<UserSettings | undefined> {
  const [s] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return s;
}

export function connection(s: UserSettings): { baseUrl: string; token: string } {
  if (!s.splitpalBaseUrl || !s.splitpalToken) throw new Error("Splitpal isn't connected");
  return { baseUrl: s.splitpalBaseUrl, token: decryptToken(s.splitpalToken) };
}

function errorMessage(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).slice(0, 500);
}

// Runs one sync for a user. `force` skips the ETag so the full response is
// applied again (used by "Sync now", "Revert to Splitpal" and the migration).
// On failure nothing is changed except the stored status: entries stay as
// they were.
export async function runSplitpalSync(userId: string, opts: { force?: boolean } = {}): Promise<SyncResult> {
  const settings = await getSettings(userId);
  const empty = { created: 0, updated: 0, deleted: 0, skippedLocked: 0 };
  const lastSyncAt = settings?.splitpalLastSyncAt?.toISOString() ?? null;
  if (!settings || !isConnected(settings)) {
    return { ok: false, ...empty, error: "Splitpal isn't connected", lastSyncAt };
  }

  try {
    const { baseUrl, token } = connection(settings);
    const { from, to } = syncRange(todayIso(), settings.cutoffMonth ?? 1, settings.cutoffDay ?? 1);
    const res = await fetchCardEvents({ baseUrl, token, from, to, etag: opts.force ? null : settings.splitpalEtag });
    const now = new Date();

    if (res.notModified) {
      await db
        .update(userSettings)
        .set({ splitpalLastSyncAt: now, splitpalLastSyncStatus: "ok" })
        .where(eq(userSettings.userId, userId));
      return { ok: true, notModified: true, ...empty, lastSyncAt: now.toISOString() };
    }

    const existing = await db
      .select({ id: xpEntries.id, externalId: xpEntries.externalId, locked: xpEntries.locked, date: xpEntries.date })
      .from(xpEntries)
      .where(and(eq(xpEntries.userId, userId), eq(xpEntries.source, "splitpal")));
    const plan = planSync(existing, res.data.events, from);
    const existingIds = new Set(existing.map((r) => r.externalId));
    const planName = res.data.assumptions?.plan ?? null;

    const upserts = plan.upserts.map((event) => {
      const values = { ...eventToEntryValues(event, planName), lastSyncedAt: now };
      const { externalId: _id, source: _src, ...update } = values;
      return db
        .insert(xpEntries)
        .values({ userId, ...values })
        .onConflictDoUpdate({
          target: [xpEntries.userId, xpEntries.externalId],
          set: update,
          // A row the user edited (or deleted) since keeps their version.
          setWhere: eq(xpEntries.locked, false),
        });
    });
    const deletes = plan.deleteIds.length
      ? [
          db
            .delete(xpEntries)
            .where(
              and(
                eq(xpEntries.userId, userId),
                eq(xpEntries.source, "splitpal"),
                eq(xpEntries.locked, false),
                inArray(xpEntries.id, plan.deleteIds)
              )
            ),
        ]
      : [];
    const saveState = db
      .update(userSettings)
      .set({ splitpalLastSyncAt: now, splitpalLastSyncStatus: "ok", splitpalEtag: res.etag })
      .where(eq(userSettings.userId, userId));

    // One transaction: either the whole response is applied or nothing is.
    await db.batch([saveState, ...upserts, ...deletes]);

    const created = plan.upserts.filter((e) => !existingIds.has(e.id)).length;
    return {
      ok: true,
      created,
      updated: plan.upserts.length - created,
      deleted: plan.deleteIds.length,
      skippedLocked: plan.skippedLocked.length,
      lastSyncAt: now.toISOString(),
    };
  } catch (err) {
    const error = errorMessage(err);
    console.error(`Splitpal sync failed for user ${userId}: ${error}`);
    try {
      await db.update(userSettings).set({ splitpalLastSyncStatus: error }).where(eq(userSettings.userId, userId));
    } catch (saveErr) {
      console.error("Couldn't save Splitpal sync status", saveErr);
    }
    return { ok: false, ...empty, error, lastSyncAt };
  }
}

// Settings as sent to the browser: the token and ETag never leave the server.
export function toPublicSettings(s: UserSettings) {
  const { splitpalToken: _token, splitpalEtag: _etag, ...rest } = s;
  return { ...rest, splitpalConnected: isConnected(s) };
}
