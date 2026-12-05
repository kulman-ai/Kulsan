/**
 * GET /api/documents-storage/connect/[provider] (2026-08-30)
 *
 * Starts the OAuth flow for a storage connector on behalf of the currently logged-in user. Distinct from
 * the login callback routes -- this never creates a session, it links an existing
 * user to their own cloud storage. `state` carries the user id + a CSRF nonce so the callback
 * can verify both without a server-side session store for the flow itself.
 */

import { NextRequest, NextResponse } from "next/server";
import { storageOrigin } from "@/lib/storage/document-sources";
import { getCurrentUser } from "@/lib/auth/server";
import { dropboxOAuthProvider } from "@/lib/oauth/providers/dropbox";
import { notionOAuthProvider } from "@/lib/oauth/providers/notion";
import { isDocumentProvider } from "@/lib/storage/document-library-types";
import { beginDocumentConnection } from "@/lib/storage/document-oauth";

const PROVIDERS = {
  "dropbox": dropboxOAuthProvider,
  "notion": notionOAuthProvider,
} as const;

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (isDocumentProvider(provider)) return beginDocumentConnection(request, provider);
  const impl = Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider as keyof typeof PROVIDERS] : undefined;
  if (!impl) {
    return NextResponse.json({ error: `Unknown storage provider: ${provider}` }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = await impl.getConfiguration("production", storageOrigin(request));
  if (!config) {
    return NextResponse.json({ error: `${provider} is not configured (admin/api)` }, { status: 503 });
  }

  // state = userId.nonce -- the callback checks the nonce against a short-lived cookie (below)
  // and trusts userId only after that check passes, never from the state alone.
  const nonce = crypto.randomUUID();
  const state = `${user.userId}.${nonce}`;
  const authUrl = impl.getAuthorizationUrl(config, state);

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(`storage_connect_nonce_${provider}`, nonce, {
    httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/",
  });
  return response;
}
