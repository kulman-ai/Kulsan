import { and, asc, eq } from "drizzle-orm"
import { db } from "@/db"
import { oauthConnections, users } from "@/db/schema"
import { decrypt, encrypt } from "@/lib/email/utils/encryption"
import { loadAccess } from "@/lib/kulsan/access"
import type { OdooSession } from "./odoo"

type NamedOdooSession = OdooSession & { name: string; company: string | null }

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

async function connectionValues(userId: string, session: NamedOdooSession) {
  const metadata: OdooMetadata = { url: session.url, db: session.db, uid: session.uid, api: session.api, name: session.name, company: session.company }
  return {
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
}

function forUser(userId: string) {
  return and(eq(oauthConnections.userId, userId), eq(oauthConnections.provider, PROVIDER))
}

export async function saveOdooConnection(userId: string, session: NamedOdooSession) {
  const values = await connectionValues(userId, session)
  const existing = await db.query.oauthConnections.findFirst({
    where: forUser(userId),
  })
  if (existing) await db.update(oauthConnections).set(values).where(eq(oauthConnections.id, existing.id))
  else await db.insert(oauthConnections).values(values)
}

export async function replaceOdooConnection(userId: string, expectedHost: string, connect: () => Promise<NamedOdooSession>) {
  const owner = forUser(userId)
  const existing = await db.query.oauthConnections.findFirst({
    where: owner,
    columns: { id: true, updatedAt: true, metadata: true },
  })
  const metadata = existing?.metadata as OdooMetadata | undefined
  if (!existing || typeof metadata?.url !== "string" || URL.parse(metadata.url)?.hostname !== expectedHost) {
    throw new Error("The current Odoo connection does not match the expected host. Check its status and try again.")
  }
  const values = await connectionValues(userId, await connect())
  const [updated] = await db.update(oauthConnections).set(values)
    .where(and(owner, eq(oauthConnections.id, existing.id), eq(oauthConnections.updatedAt, existing.updatedAt)))
    .returning({ id: oauthConnections.id })
  if (!updated) throw new Error("The Odoo connection changed during the check. Check its status and try again.")
  return new URL(values.metadata.url).hostname
}

// The Odoo instance belongs to the company: a member without their own connection uses the one
// a colleague connected, if their role grants integrations.view. The client only exposes search_read/search_count on whitelisted models.
async function companyOdooRow(userId: string) {
  const me = await db.query.users.findFirst({ where: eq(users.id, userId), columns: { companyId: true, isActive: true } })
  if (!me?.companyId || !me.isActive) return undefined
  if (!(await loadAccess(userId, me.companyId)).permissions.has("integrations.view")) return undefined
  const [row] = await db
    .select({ connection: oauthConnections })
    .from(oauthConnections)
    .innerJoin(users, eq(oauthConnections.userId, users.id))
    .where(and(eq(users.companyId, me.companyId), eq(users.isActive, true), eq(oauthConnections.isActive, true), eq(oauthConnections.provider, PROVIDER)))
    .orderBy(asc(oauthConnections.createdAt))
    .limit(1)
  return row?.connection
}

export async function loadOdooSession(userId: string): Promise<OdooSession | null> {
  const row = (await db.query.oauthConnections.findFirst({ where: forUser(userId) })) ?? (await companyOdooRow(userId))
  if (!row?.accessToken || !row.metadata) return null
  const meta = row.metadata as OdooMetadata
  return { url: meta.url, db: meta.db, uid: meta.uid, api: meta.api, username: row.email, apiKey: await decrypt(row.accessToken) }
}

export async function deleteOdooConnection(userId: string) {
  const deleted = await db
    .delete(oauthConnections)
    .where(forUser(userId))
    .returning({ id: oauthConnections.id })
  return deleted.length > 0
}
