import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { xpEntries } from "@/lib/db/schema";
import { runSplitpalSync } from "@/lib/splitpal/sync";

export const maxDuration = 30;

// "Revert to Splitpal" (spec B6): POST { entryId }. Unlocks the row and runs a
// full sync, which overwrites it with Splitpal's values (or removes it if
// Splitpal no longer has the event).
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const entryId = Number(body?.entryId);
  if (!Number.isInteger(entryId)) return NextResponse.json({ error: "Missing entryId" }, { status: 400 });

  const [entry] = await db
    .select()
    .from(xpEntries)
    .where(and(eq(xpEntries.id, entryId), eq(xpEntries.userId, session.user.id), eq(xpEntries.source, "splitpal")));
  if (!entry) return NextResponse.json({ error: "Not a Splitpal entry" }, { status: 404 });

  await db
    .update(xpEntries)
    .set({ locked: false, hidden: false, details: { ...entry.details, post_unconfirmed: null } })
    .where(eq(xpEntries.id, entryId));
  const sync = await runSplitpalSync(session.user.id, { force: true });
  return NextResponse.json({ ok: sync.ok, sync, error: sync.error });
}
