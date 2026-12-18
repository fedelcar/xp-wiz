import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte, lte, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings, users, xpEntries } from "@/lib/db/schema";
import { bearerToken, tokensEqual } from "@/lib/splitpal/crypto";
import { syncRange } from "@/lib/splitpal/plan";
import { todayIso } from "@/lib/splitpal/sync";

export const dynamic = "force-dynamic";

const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Flight / SAF / bonus XP for Splitpal (spec B8), so it can show the whole
// picture without ever computing those itself. Card entries are left out:
// card XP is Splitpal's own. Authenticated with XPWIZ_API_TOKEN, for the
// account in XPWIZ_API_USER_EMAIL.
//
// GET /api/xp/non-card-entries?from=YYYY-MM-DD&to=YYYY-MM-DD
// (default: the current and next membership year)
export async function GET(req: NextRequest) {
  const expected = process.env.XPWIZ_API_TOKEN;
  const email = process.env.XPWIZ_API_USER_EMAIL;
  if (!expected || !email) return NextResponse.json({ error: "API isn't configured" }, { status: 503 });
  const token = bearerToken(req.headers.get("authorization"));
  if (!token || !tokensEqual(token, expected)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!user) return NextResponse.json({ error: "Configured user not found" }, { status: 404 });
  const [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, user.id));
  const cutoffMonth = settings?.cutoffMonth ?? 1;
  const cutoffDay = settings?.cutoffDay ?? 1;

  const range = syncRange(todayIso(), cutoffMonth, cutoffDay);
  const from = req.nextUrl.searchParams.get("from") ?? range.from;
  const to = req.nextUrl.searchParams.get("to") ?? range.to;
  if (!ISO.test(from) || !ISO.test(to)) return NextResponse.json({ error: "from/to must be YYYY-MM-DD" }, { status: 400 });

  const rows = await db
    .select()
    .from(xpEntries)
    .where(
      and(
        eq(xpEntries.userId, user.id),
        ne(xpEntries.entryType, "card"),
        eq(xpEntries.hidden, false),
        gte(xpEntries.date, from),
        lte(xpEntries.date, to)
      )
    )
    .orderBy(xpEntries.date);

  return NextResponse.json({
    generated_at: new Date().toISOString(),
    from,
    to,
    cutoff: { month: cutoffMonth, day: cutoffDay },
    entries: rows.map((e) => {
      const route = e.origin ? `${e.origin} → ${e.destination}` : e.destination;
      return {
        id: e.id,
        date: e.date,
        xp: e.xp,
        saf_xp: e.hasSaf ? e.safXp ?? 0 : 0,
        total_xp: e.xp + (e.hasSaf ? e.safXp ?? 0 : 0),
        status: e.status,
        entry_type: e.entryType,
        label: e.entryType === "flight" ? `${route}${e.isReturn ? " (return)" : ""}` : e.entryName || e.destination,
      };
    }),
  });
}
