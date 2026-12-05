import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { oauthConnections } from "@/db/schema";
import { decrypt, encrypt } from "@/lib/email/utils/encryption";
import { microsoftSharepointOAuthProvider } from "@/lib/oauth/providers/microsoft-sharepoint";
import type { OAuthConfig } from "@/lib/oauth/types";

const provider = "microsoft-sharepoint";
const encryptedPrefix = "enc:v1:";

export async function storeMicrosoftToken(token: string): Promise<string> {
  return encryptedPrefix + await encrypt(token);
}

function readMicrosoftToken(stored: string): Promise<string> {
  // Existing connections stored raw tokens before encryption was added.
  return stored.startsWith(encryptedPrefix)
    ? decrypt(stored.slice(encryptedPrefix.length))
    : Promise.resolve(stored);
}

function findMicrosoftConnection(userId: string) {
  return db.query.oauthConnections.findFirst({
    columns: { id: true, accessToken: true, refreshToken: true, expiresAt: true },
    where: and(
      eq(oauthConnections.userId, userId),
      eq(oauthConnections.provider, provider),
      eq(oauthConnections.isActive, true),
    ),
    orderBy: [desc(oauthConnections.updatedAt)],
  });
}

type MicrosoftConnection = NonNullable<Awaited<ReturnType<typeof findMicrosoftConnection>>>;

async function renewMicrosoftToken(connection: MicrosoftConnection, userId: string, config: OAuthConfig) {
  const { accessToken, refreshToken } = connection;
  if (!accessToken || !refreshToken) return null;

  const previousRefreshToken = await readMicrosoftToken(refreshToken);
  const refreshed = await microsoftSharepointOAuthProvider.refreshAccessToken(previousRefreshToken, config);
  if (refreshed) {
    const [updated] = await db.update(oauthConnections).set({
      accessToken: await storeMicrosoftToken(refreshed.accessToken),
      refreshToken: await storeMicrosoftToken(refreshed.refreshToken ?? previousRefreshToken),
      expiresAt: refreshed.expiresIn ? new Date(Date.now() + refreshed.expiresIn * 1000) : null,
      updatedAt: new Date(),
    }).where(and(
      eq(oauthConnections.id, connection.id),
      eq(oauthConnections.userId, userId),
      eq(oauthConnections.isActive, true),
      eq(oauthConnections.accessToken, accessToken),
      eq(oauthConnections.refreshToken, refreshToken),
    )).returning({ id: oauthConnections.id });
    if (updated) return refreshed.accessToken;
  }

  // A concurrent request or a fresh consent may have already replaced the token.
  const latest = await findMicrosoftConnection(userId);
  if (!latest?.accessToken || latest.accessToken === accessToken) return null;
  return readMicrosoftToken(latest.accessToken);
}

export async function getMicrosoftAccess(
  userId: string,
  config: OAuthConfig,
): Promise<{ status: "connected"; token: string; refresh: () => Promise<string | null> } |
  { status: "not_connected" | "reconnect" }> {
  const connection = await findMicrosoftConnection(userId);
  if (!connection) return { status: "not_connected" };
  if (!connection.accessToken) return { status: "reconnect" };

  const refresh = () => renewMicrosoftToken(connection, userId, config);
  if (connection.expiresAt && connection.expiresAt.getTime() <= Date.now() + 60_000) {
    const token = await refresh();
    if (!token) return { status: "reconnect" };
    return { status: "connected", token, refresh: async () => null };
  }

  return { status: "connected", token: await readMicrosoftToken(connection.accessToken), refresh };
}
