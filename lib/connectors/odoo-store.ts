import { and, eq } from "drizzle-orm"
import { db } from "@/db"
import { oauthConnections } from "@/db/schema"
import { decrypt, encrypt } from "@/lib/email/utils/encryption"
import type { OdooSession } from "./odoo"

// Odoo has no OAuth for third parties: the user's API key is stored encrypted in the same table
// as the OAuth connectors, under provider "odoo".

interface OdooMetadata {
  url: string
  db: string
  uid: number
  api: OdooSession["api"]
  name: string
  company: string | null
}

const PROVIDER = "odoo"

export async function saveOdooConnection(userId: string, session: OdooSession & { name: string; company: string | null }) {
  const metadata: OdooMetadata = { url: session.url, db: session.db, uid: session.uid, api: session.api, name: session.name, company: session.company }
  const values = {
    userId,
    provider: PROVIDER,
    providerUserId: `${new URL(session.url).host}|${session.db}|${session.uid}`,
    email: session.username || session.name,
    accessToken: await encrypt(session.apiKey),
    refreshToken: null,
    scope: "read",
    metadata,
    isActive: true,
    updatedAt: new Date(),
  }
  const existing = await db.query.oauthConnections.findFirst({
    where: and(eq(oauthConnections.userId, userId), eq(oauthConnections.provider, PROVIDER)),
  })
  if (existing) await db.update(oauthConnections).set(values).where(eq(oauthConnections.id, existing.id))
  else await db.insert(oauthConnections).values(values)
}

export async function loadOdooSession(userId: string): Promise<OdooSession | null> {
  const row = await db.query.oauthConnections.findFirst({
    where: and(eq(oauthConnections.userId, userId), eq(oauthConnections.provider, PROVIDER)),
  })
  if (!row?.accessToken || !row.metadata) return null
  const meta = row.metadata as OdooMetadata
  return { url: meta.url, db: meta.db, uid: meta.uid, api: meta.api, username: row.email, apiKey: await decrypt(row.accessToken) }
}

export async function deleteOdooConnection(userId: string) {
  const deleted = await db
    .delete(oauthConnections)
    .where(and(eq(oauthConnections.userId, userId), eq(oauthConnections.provider, PROVIDER)))
    .returning({ id: oauthConnections.id })
  return deleted.length > 0
}
