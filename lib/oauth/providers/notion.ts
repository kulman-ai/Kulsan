// Notion public integration: links a user to their own workspace, never creates a session.

import { BaseOAuthProvider } from "../base-provider";
import type { OAuthConfig, OAuthUserInfo, OAuthTokenResponse } from "../types";

const NOTION_VERSION = "2022-06-28";

export interface NotionWorkspaceInfo {
  botId: string;
  workspaceId: string | null;
  workspaceName: string | null;
  workspaceIcon: string | null;
  ownerEmail: string | null;
  ownerName: string | null;
}

export class NotionOAuthProvider extends BaseOAuthProvider {
  constructor() {
    super('notion');
  }

  async getConfiguration(environment: string = "production", requestUrl?: string): Promise<OAuthConfig | null> {
    return this.getConfig(environment, requestUrl);
  }

  getScopes(): string[] {
    return [];
  }

  getAuthorizationUrl(config: OAuthConfig, state: string): string {
    const url = new URL("https://api.notion.com/v1/oauth/authorize");
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("owner", "user");
    url.searchParams.set("redirect_uri", config.callbackUrl);
    url.searchParams.set("state", state);
    return url.toString();
  }

  async exchangeCodeForToken(code: string, config: OAuthConfig): Promise<OAuthTokenResponse | null> {
    try {
      const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
      const response = await fetch("https://api.notion.com/v1/oauth/token", {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/json",
          "Notion-Version": NOTION_VERSION,
        },
        body: JSON.stringify({
          grant_type: "authorization_code",
          code,
          redirect_uri: config.callbackUrl,
        }),
      });
      if (!response.ok) {
        // Status only: the error body could echo request data.
        console.error(`❌ [Notion OAuth] Token exchange failed: ${response.status}`);
        return null;
      }
      const data = await response.json();
      if (!data.access_token) return null;
      return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? undefined,
        tokenType: data.token_type,
        expiresIn: data.expires_in ?? undefined,
        raw: {
          bot_id: data.bot_id,
          workspace_id: data.workspace_id,
          workspace_name: data.workspace_name,
          workspace_icon: data.workspace_icon,
          owner: data.owner,
        },
      };
    } catch (error) {
      console.error("❌ [Notion OAuth] Error exchanging code:", error instanceof Error ? error.message : "unknown");
      return null;
    }
  }

  // Notion returns the workspace identity in the token response, so no userinfo call is needed.
  workspaceFromToken(tokens: OAuthTokenResponse): NotionWorkspaceInfo {
    const raw = (tokens.raw ?? {}) as Record<string, any>;
    const ownerUser = raw.owner?.user;
    return {
      botId: raw.bot_id ?? raw.workspace_id ?? "unknown",
      workspaceId: raw.workspace_id ?? null,
      workspaceName: raw.workspace_name ?? null,
      workspaceIcon: raw.workspace_icon ?? null,
      ownerEmail: ownerUser?.person?.email ?? null,
      ownerName: ownerUser?.name ?? null,
    };
  }

  userInfoFromToken(tokens: OAuthTokenResponse): OAuthUserInfo {
    const ws = this.workspaceFromToken(tokens);
    return {
      id: ws.botId,
      email: ws.ownerEmail ?? "unknown",
      name: ws.ownerName,
      avatar: null,
      provider: 'notion',
    };
  }

  async getUserInfo(accessToken: string): Promise<OAuthUserInfo | null> {
    try {
      const res = await fetch("https://api.notion.com/v1/users/me", {
        headers: { Authorization: `Bearer ${accessToken}`, "Notion-Version": NOTION_VERSION },
      });
      if (!res.ok) return null;
      const data = await res.json();
      const ownerUser = data.bot?.owner?.user;
      return {
        id: data.id,
        email: ownerUser?.person?.email ?? "unknown",
        name: ownerUser?.name ?? data.bot?.workspace_name ?? null,
        avatar: data.avatar_url ?? null,
        provider: 'notion',
      };
    } catch {
      return null;
    }
  }
}

export const notionOAuthProvider = new NotionOAuthProvider();

// A fake code still authenticates the client: Notion answers invalid_client (401) only when the ID/secret pair is wrong.
export async function verifyNotionClient(clientId?: string, clientSecret?: string): Promise<{ success: boolean; message: string }> {
  if (!clientId || !clientSecret) {
    return { success: false, message: "Missing Notion Client ID or Client Secret" };
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://api.notion.com/v1/oauth/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/json",
      "Notion-Version": NOTION_VERSION,
    },
    body: JSON.stringify({ grant_type: "authorization_code", code: "kulsan-credentials-check" }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 401 || data.error === "invalid_client" || data.error === "unauthorized") {
    return { success: false, message: "Notion rejected this Client ID / Client Secret" };
  }
  return { success: true, message: "Notion credentials are valid" };
}
