import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth/server";
import { db } from "@/db";
import { oauthConnections } from "@/db/schema";

// Only Notion is wired end to end; the other connectors are still front-only.
const DISCONNECTABLE = new Set(["notion"]);

export async function DELETE(_request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!DISCONNECTABLE.has(provider)) {
    return NextResponse.json({ error: `Disconnecting ${provider} is not supported` }, { status: 400 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const deleted = await db
    .delete(oauthConnections)
    .where(and(eq(oauthConnections.userId, user.userId), eq(oauthConnections.provider, provider)))
    .returning({ id: oauthConnections.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Connection not found" }, { status: 404 });
  }
  return NextResponse.json({ success: true });
}
