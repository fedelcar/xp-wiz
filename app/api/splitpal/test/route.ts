import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchCardEvents, normalizeBaseUrl } from "@/lib/splitpal/client";
import { syncRange } from "@/lib/splitpal/plan";
import { connection, getSettings, todayIso } from "@/lib/splitpal/sync";

// Checks a Splitpal connection without saving or syncing anything. Uses the
// URL/token in the body, or the saved ones for whatever is left out.
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const s = await getSettings(session.user.id);

  try {
    const saved = s?.splitpalBaseUrl && s?.splitpalToken ? connection(s) : null;
    const baseUrl = body?.baseUrl ? normalizeBaseUrl(String(body.baseUrl)) : saved?.baseUrl;
    const token = body?.token ? String(body.token).trim() : saved?.token;
    if (!baseUrl || !token) return NextResponse.json({ ok: false, error: "Enter the Splitpal URL and token" });

    const { from, to } = syncRange(todayIso(), s?.cutoffMonth ?? 1, s?.cutoffDay ?? 1);
    const res = await fetchCardEvents({ baseUrl, token, from, to });
    if (res.notModified) return NextResponse.json({ ok: true, events: null });
    const counts: Record<string, number> = {};
    for (const e of res.data.events) counts[e.status] = (counts[e.status] ?? 0) + 1;
    return NextResponse.json({
      ok: true,
      events: res.data.events.length,
      counts,
      plan: res.data.assumptions?.plan ?? null,
      engineVersion: res.data.engine_version ?? null,
    });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message });
  }
}
