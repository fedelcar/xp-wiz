import { NextRequest, NextResponse } from "next/server";
import { and, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { bearerToken, tokensEqual } from "@/lib/splitpal/crypto";
import { runSplitpalSync } from "@/lib/splitpal/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Daily Vercel cron (vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET isn't set" }, { status: 500 });
  const token = bearerToken(req.headers.get("authorization"));
  if (!token || !tokensEqual(token, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const users = await db
    .select({ userId: userSettings.userId })
    .from(userSettings)
    .where(and(isNotNull(userSettings.splitpalBaseUrl), isNotNull(userSettings.splitpalToken)));

  const results = [];
  for (const { userId } of users) {
    const r = await runSplitpalSync(userId);
    results.push({ ok: r.ok, notModified: !!r.notModified, created: r.created, updated: r.updated, deleted: r.deleted, error: r.error });
  }
  return NextResponse.json({ users: results.length, results });
}
