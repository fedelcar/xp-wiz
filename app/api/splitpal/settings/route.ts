import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { normalizeBaseUrl, SplitpalError } from "@/lib/splitpal/client";
import { encryptToken } from "@/lib/splitpal/crypto";
import { getSettings } from "@/lib/splitpal/sync";

// PUT { baseUrl, token? } saves the connection. The token is write-only: it is
// never returned, and leaving it out keeps the saved one.
export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));

  let baseUrl: string;
  try {
    baseUrl = normalizeBaseUrl(String(body?.baseUrl ?? ""));
  } catch (err) {
    return NextResponse.json({ error: (err as SplitpalError).message }, { status: 400 });
  }
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const existing = await getSettings(session.user.id);
  if (!token && !existing?.splitpalToken) {
    return NextResponse.json({ error: "Enter the Splitpal API token" }, { status: 400 });
  }

  const changed = baseUrl !== existing?.splitpalBaseUrl || !!token;
  const set = {
    splitpalBaseUrl: baseUrl,
    ...(token ? { splitpalToken: encryptToken(token) } : {}),
    // A new URL or token: the next sync must fetch everything.
    ...(changed ? { splitpalEtag: null } : {}),
  };
  await db
    .insert(userSettings)
    .values({ userId: session.user.id, ...set })
    .onConflictDoUpdate({ target: userSettings.userId, set });

  return NextResponse.json({ ok: true });
}

// Disconnects Splitpal. Synced entries stay until they're deleted by hand.
export async function DELETE() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  await db
    .update(userSettings)
    .set({ splitpalBaseUrl: null, splitpalToken: null, splitpalEtag: null, splitpalLastSyncStatus: null })
    .where(eq(userSettings.userId, session.user.id));
  return NextResponse.json({ ok: true });
}
