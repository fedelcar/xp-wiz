import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { userSettings, xpEntries } from "@/lib/db/schema";
import { manualCardMigrationCandidates, membershipWindow, membershipYearOf } from "@/lib/splitpal/plan";
import { getSettings, todayIso } from "@/lib/splitpal/sync";

// The one-time question about manual card entries (spec B4).
// POST { action: "remove", ids } deletes those of `ids` that are still
// candidates (manual card entries in the current or a future year, other than
// past completed ones). POST { action: "keep" } keeps them all.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;
  const body = await req.json().catch(() => ({}));
  const action = body?.action;
  if (action !== "remove" && action !== "keep") return NextResponse.json({ error: "Unknown action" }, { status: 400 });

  let removed = 0;
  if (action === "remove") {
    const ids = new Set<number>((Array.isArray(body?.ids) ? body.ids : []).map(Number));
    const settings = await getSettings(userId);
    const today = todayIso();
    const m = settings?.cutoffMonth ?? 1;
    const d = settings?.cutoffDay ?? 1;
    const yearStart = membershipWindow(membershipYearOf(today, m, d), m, d).start;
    const cards = await db
      .select()
      .from(xpEntries)
      .where(and(eq(xpEntries.userId, userId), eq(xpEntries.entryType, "card"), eq(xpEntries.source, "manual")));
    const toDelete = manualCardMigrationCandidates(cards, today, yearStart)
      .filter((e) => ids.has(e.id))
      .map((e) => e.id);
    if (toDelete.length) {
      const deleted = await db
        .delete(xpEntries)
        .where(and(eq(xpEntries.userId, userId), eq(xpEntries.source, "manual"), inArray(xpEntries.id, toDelete)))
        .returning({ id: xpEntries.id });
      removed = deleted.length;
    }
  }

  await db
    .update(userSettings)
    .set({ splitpalCardMigration: action === "remove" ? "removed" : "kept" })
    .where(eq(userSettings.userId, userId));
  return NextResponse.json({ ok: true, removed });
}
