import { NextRequest, NextResponse } from "next/server";
import { storageOrigin } from "@/lib/storage/document-sources";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth/server";
import { db } from "@/db";
import { oauthConnections } from "@/db/schema";
import { googleDriveOAuthProvider } from "@/lib/oauth/providers/google-drive";
import { dropboxOAuthProvider } from "@/lib/oauth/providers/dropbox";
import { microsoftSharepointOAuthProvider } from "@/lib/oauth/providers/microsoft-sharepoint";
import { notionOAuthProvider } from "@/lib/oauth/providers/notion";

const STORAGE_PROVIDERS = {
  "notion": notionOAuthProvider,
  "google-drive": googleDriveOAuthProvider,
  "dropbox": dropboxOAuthProvider,
  "microsoft-sharepoint": microsoftSharepointOAuthProvider,
} as const;

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Explicit column list so tokens never leave the database layer.
  const rows = await db
    .select({
      provider: oauthConnections.provider,
      createdAt: oauthConnections.createdAt,
      updatedAt: oauthConnections.updatedAt,
      metadata: oauthConnections.metadata,
      email: oauthConnections.email,
    })
    .from(oauthConnections)
    .where(eq(oauthConnections.userId, user.userId));

  // The same table also holds social-login rows (github, google...): keep connectors only.
  const connections = rows.filter((row) => row.provider in STORAGE_PROVIDERS || row.provider === "odoo").map((row) => {
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const workspaceName = typeof meta.workspace_name === "string" ? meta.workspace_name : null;
    const odooLabel = typeof meta.company === "string" ? meta.company : typeof meta.url === "string" ? new URL(meta.url).host : null;
    const label = row.provider === "notion"
      ? workspaceName
      : row.provider === "odoo"
        ? odooLabel
        : row.email && row.email !== "unknown" ? row.email : null;
    return { provider: row.provider, connectedAt: row.updatedAt ?? row.createdAt, label };
  });

  const entries = await Promise.all(
    Object.entries(STORAGE_PROVIDERS).map(async ([name, impl]) => {
      const config = await impl.getConfiguration("production", storageOrigin(request));
      return [name, Boolean(config?.isActive)] as const;
    }),
  );

  // Odoo needs no admin setup: each user brings their own Odoo address and API key.
  return NextResponse.json({ connections, configured: { ...Object.fromEntries(entries), odoo: true } });
}
