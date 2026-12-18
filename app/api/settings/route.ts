import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { toPublicSettings } from "@/lib/splitpal/sync";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [settings] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, session.user.id));

  return NextResponse.json(
    settings
      ? toPublicSettings(settings)
      : { cutoffMonth: 1, cutoffDay: 1, activeYear: new Date().getFullYear(), hiddenTiers: "", splitpalConnected: false }
  );
}

export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { cutoffMonth, cutoffDay, activeYear, hiddenTiers, calendarIcsUrl } = await req.json();

  const [updated] = await db
    .insert(userSettings)
    .values({ userId: session.user.id, cutoffMonth, cutoffDay, activeYear, hiddenTiers: hiddenTiers ?? "", calendarIcsUrl: calendarIcsUrl ?? null })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { cutoffMonth, cutoffDay, activeYear, hiddenTiers: hiddenTiers ?? "", calendarIcsUrl: calendarIcsUrl ?? null },
    })
    .returning();

  return NextResponse.json(toPublicSettings(updated));
}
