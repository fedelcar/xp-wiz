import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { xpEntries } from "@/lib/db/schema";
import { postCardEventPosted } from "@/lib/splitpal/client";
import { connection, getSettings, runSplitpalSync } from "@/lib/splitpal/sync";

export const maxDuration = 30;

// "Mark as posted" (spec B5): POST { entryId, xp, postedDate }.
// Tells Splitpal, then re-syncs so Splitpal's view is what's shown. If
// Splitpal can't be told, the entry is saved here anyway, locked so the sync
// doesn't undo it, and flagged "not confirmed in Splitpal".
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;
  const body = await req.json().catch(() => ({}));

  const entryId = Number(body?.entryId);
  const xp = Number(body?.xp);
  const postedDate = String(body?.postedDate ?? "");
  if (!Number.isInteger(entryId)) return NextResponse.json({ error: "Missing entryId" }, { status: 400 });
  if (!Number.isInteger(xp) || xp < 0) return NextResponse.json({ error: "XP must be a whole number ≥ 0" }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(postedDate)) return NextResponse.json({ error: "Invalid posted date" }, { status: 400 });

  const [entry] = await db
    .select()
    .from(xpEntries)
    .where(and(eq(xpEntries.id, entryId), eq(xpEntries.userId, userId), eq(xpEntries.source, "splitpal")));
  if (!entry?.externalId) return NextResponse.json({ error: "Not a Splitpal entry" }, { status: 404 });

  const posted = { status: "completed" as const, xp, date: postedDate, atRisk: false };
  try {
    const settings = await getSettings(userId);
    if (!settings) throw new Error("Splitpal isn't connected");
    await postCardEventPosted({ ...connection(settings), eventId: entry.externalId, xp, postedDate });
  } catch (err) {
    const error = (err as Error).message;
    const [saved] = await db
      .update(xpEntries)
      .set({ ...posted, locked: true, details: { ...entry.details, post_unconfirmed: { xp, posted_date: postedDate, error } } })
      .where(eq(xpEntries.id, entryId))
      .returning();
    return NextResponse.json({ ok: false, savedLocally: true, error, entry: saved });
  }

  // Confirmed: hand the row back to the sync, which now returns it as posted.
  const [saved] = await db
    .update(xpEntries)
    .set({ ...posted, locked: false, details: { ...entry.details, post_unconfirmed: null } })
    .where(eq(xpEntries.id, entryId))
    .returning();
  const sync = await runSplitpalSync(userId, { force: true });
  return NextResponse.json({ ok: true, entry: saved, sync });
}
