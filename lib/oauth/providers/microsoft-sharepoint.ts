/**
 * Microsoft SharePoint/OneDrive OAuth Provider (2026-08-30)
 *
 * Distinct from MicrosoftOAuthProvider (login): grants read-only access to a user's own
 * SharePoint/OneDrive files via Microsoft Graph. Can reuse the same Azure AD app registration
 * as the login provider (same clientId/clientSecret/tenant) -- just add the
 * Files.Read.All/Sites.Read.All/offline_access delegated permissions to it.
 */

import { BaseOAuthProvider } from "../base-provider";
import type { OAuthConfig, OAuthUserInfo, OAuthTokenResponse } from "../types";

export class MicrosoftSharepointOAuthProvider extends BaseOAuthProvider {
  constructor() {
    super('microsoft-sharepoint');
  }

  async getConfiguration(environment: string = "production", requestUrl?: string): Promise<OAuthConfig | null> {
    return this.getConfig(environment, requestUrl);
  }

  getScopes(): string[] {
    // offline_access is required to get a refresh_token back -- Microsoft Graph tokens
    // otherwise expire in ~1h with no way to renew without a fresh interactive consent.
    return ['Files.Read.All', 'Sites.Read.All', 'offline_access'];
  }

  getAuthorizationUrl(config: OAuthConfig, state: string): string {
    const tenant = encodeURIComponent(config.tenant || "organizations");
    const url = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", config.callbackUrl);
    url.searchParams.set("scope", this.getScopes().join(' '));
    url.searchParams.set("state", state);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("response_mode", "query");
    return url.toString();
  }

  async exchangeCodeForToken(code: string, config: OAuthConfig): Promise<OAuthTokenResponse | null> {
    try {
      return await this.requestToken(config, {
        grant_type: "authorization_code",
        code,
        redirect_uri: config.callbackUrl,
      });
    } catch {
      console.error("[SharePoint OAuth] Code exchange failed");
      return null;
    }
  }

  async refreshAccessToken(refreshToken: string, config: OAuthConfig): Promise<OAuthTokenResponse | null> {
    return this.requestToken(config, { grant_type: "refresh_token", refresh_token: refreshToken });
  }

  private async requestToken(config: OAuthConfig, grant: Record<string, string>): Promise<OAuthTokenResponse | null> {
    const tenant = encodeURIComponent(config.tenant || "organizations");
    const response = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        ...grant,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        scope: this.getScopes().join(" "),
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      if (response.status === 400) {
        const error: { error?: string } = await response.json();
        if (error.error === "invalid_grant" || error.error === "interaction_required") return null;
      }
      throw new Error(`Microsoft token request failed (${response.status})`);
    }

    const data = await response.json();
    if (typeof data.access_token !== "string" || !data.access_token) {
      throw new Error("Microsoft returned an invalid token response");
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      tokenType: data.token_type,
      expiresIn: data.expires_in,
      scope: data.scope,
    };
  }

  async getUserInfo(accessToken: string): Promise<OAuthUserInfo | null> {
    try {
      const res = await fetch("https://graph.microsoft.com/v1.0/me", {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      return {
        id: data.id, email: data.mail || data.userPrincipalName, name: data.displayName ?? null,
        firstName: data.givenName ?? null, lastName: data.surname ?? null,
        avatar: null, provider: 'microsoft-sharepoint',
      };
    } catch {
      return null;
    }
  }
}

export const microsoftSharepointOAuthProvider = new MicrosoftSharepointOAuthProvider();
