/**
 * GET /api/auth/oauth/[provider]/callback (2026-08-30)
 *
 * Callback for storage connectors, separate from the login providers, which each keep their own static route
 * (app/api/auth/oauth/google/callback, etc.) and their own session-creating logic. This route
 * only ever links an ALREADY authenticated user to their cloud storage; it never creates a
 * session or an account. Coexists with the static login folders -- Next.js matches the static
 * segment first.
 *
 * Tokens are stored in `oauth_connections` (existing table, already shaped for
 * provider/providerUserId/accessToken/refreshToken/scope/metadata) -- reused as-is rather than
 * adding a new table, `provider` already being a plain text column with no enum constraint.
 * The Document library handles Microsoft and Google accounts separately.
 */

import { NextRequest, NextResponse } from "next/server";
import { storageOrigin } from "@/lib/storage/document-sources";
import { getCurrentUser } from "@/lib/auth/server";
import { db } from "@/db";
import { oauthConnections } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { dropboxOAuthProvider } from "@/lib/oauth/providers/dropbox";
import { notionOAuthProvider } from "@/lib/oauth/providers/notion";
import { encrypt } from "@/lib/email/utils/encryption";
import { isDocumentProvider } from "@/lib/storage/document-library-types";
import { finishDocumentConnection } from "@/lib/storage/document-oauth";

const PROVIDERS = {
  "dropbox": dropboxOAuthProvider,
  "notion": notionOAuthProvider,
} as const;

const REDIRECT_AFTER = "/dashboard/connectors";

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (isDocumentProvider(provider)) return finishDocumentConnection(request, provider);
  const impl = Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider as keyof typeof PROVIDERS] : undefined;
  if (!impl) {
    return NextResponse.json({ error: `Unknown storage provider: ${provider}` }, { status: 404 });
  }

  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const providerError = searchParams.get("error");
  const base = new URL(REDIRECT_AFTER, storageOrigin(request));
  base.searchParams.set("provider", provider);

  if (providerError || !code || !state) {
    base.searchParams.set("error", providerError || "missing_code_or_state");
    return NextResponse.redirect(base);
  }

  const [userId, nonce] = state.split(".");
  const cookieNonce = request.cookies.get(`storage_connect_nonce_${provider}`)?.value;
  if (!userId || !nonce || nonce !== cookieNonce) {
    base.searchParams.set("error", "invalid_state");
    return NextResponse.redirect(base);
  }

  const user = await getCurrentUser();
  if (!user || user.userId !== userId) {
    // The nonce matched but the logged-in user differs from who started the flow (session
    // changed mid-flow, or a stale cookie replayed) -- refuse rather than link to the wrong
    // account.
    base.searchParams.set("error", "session_mismatch");
    return NextResponse.redirect(base);
  }

  const config = await impl.getConfiguration("production", storageOrigin(request));
  if (!config) {
    base.searchParams.set("error", "not_configured");
    return NextResponse.redirect(base);
  }

  const tokens = await impl.exchangeCodeForToken(code, config);
  if (!tokens) {
    base.searchParams.set("error", "token_exchange_failed");
    return NextResponse.redirect(base);
  }

  const isNotion = provider === "notion";
  const info = isNotion
    ? notionOAuthProvider.userInfoFromToken(tokens)
    : await impl.getUserInfo(tokens.accessToken);

  const existing = await db.query.oauthConnections.findFirst({
    where: and(eq(oauthConnections.userId, userId), eq(oauthConnections.provider, provider)),
  });

  let metadata: Record<string, unknown> | null = info ? { name: info.name, avatar: info.avatar } : null;
  if (isNotion) {
    const ws = notionOAuthProvider.workspaceFromToken(tokens);
    metadata = {
      name: info?.name ?? null,
      workspace_id: ws.workspaceId,
      workspace_name: ws.workspaceName,
      workspace_icon: ws.workspaceIcon,
    };
  }

  // Only Notion tokens are encrypted: other providers' rows are still read in plaintext elsewhere.
  const accessToken = isNotion ? await encrypt(tokens.accessToken) : tokens.accessToken;
  const newRefresh = tokens.refreshToken
    ? (isNotion ? await encrypt(tokens.refreshToken) : tokens.refreshToken)
    : null;

  const expiresAt = tokens.expiresIn ? new Date(Date.now() + tokens.expiresIn * 1000) : null;
  const values = {
    userId,
    provider,
    providerUserId: info?.id ?? "unknown",
    email: info?.email ?? "unknown",
    accessToken,
    refreshToken: newRefresh ?? existing?.refreshToken ?? null, // some providers only send it on first consent
    expiresAt,
    scope: tokens.scope ?? impl.getScopes().join(' '),
    metadata,
    isActive: true,
    updatedAt: new Date(),
  };

  if (existing) {
    await db.update(oauthConnections).set(values).where(eq(oauthConnections.id, existing.id));
  } else {
    await db.insert(oauthConnections).values(values);
  }

  const success = new URL(REDIRECT_AFTER, storageOrigin(request));
  success.searchParams.set("connected", provider);
  const response = NextResponse.redirect(success);
  response.cookies.delete(`storage_connect_nonce_${provider}`);
  return response;
}
