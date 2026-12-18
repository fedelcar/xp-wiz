import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getSettings, isConnected, runSplitpalSync, STALE_AFTER_MS } from "@/lib/splitpal/sync";

export const maxDuration = 30;

// POST {} → "Sync now" (full sync, ignores the ETag).
// POST { ifStale: true } → the sync on app load: only if the last successful
// sync is more than 6 hours old, and with the ETag.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));

  if (body?.ifStale) {
    const s = await getSettings(session.user.id);
    if (!isConnected(s)) return NextResponse.json({ ok: false, skipped: true });
    const last = s?.splitpalLastSyncAt?.getTime() ?? 0;
    if (Date.now() - last < STALE_AFTER_MS) return NextResponse.json({ ok: true, skipped: true });
    return NextResponse.json(await runSplitpalSync(session.user.id));
  }
  return NextResponse.json(await runSplitpalSync(session.user.id, { force: true }));
}
