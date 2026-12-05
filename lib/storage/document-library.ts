import { createHash, randomUUID } from "node:crypto"
import { and, eq, inArray, sql } from "drizzle-orm"
import { db } from "@/db"
import { oauthConnections } from "@/db/schema"
import { decrypt, encrypt } from "@/lib/email/utils/encryption"
import type { OAuthTokenResponse, OAuthUserInfo } from "@/lib/oauth/types"
import { documentProviders, isDocumentProvider } from "./document-library-types"
import type { DocumentLibrary, DocumentProvider, LinkedDocument } from "./document-library-types"
import { getStorageConfig, LibraryError, listStorageDocuments, refreshStorageToken } from "./document-sources"
import type { StorageProvider } from "./document-sources"

const providers = Object.keys(documentProviders) as DocumentProvider[]

interface AccountMetadata {
  encrypted?: boolean
  name?: string | null
  catalogue?: string
  syncedAt?: string
  needsConnection?: boolean
  syncId?: string
  leaseUntil?: string
}

function ownedConnection(userId: string, id: string) {
  return and(
    eq(oauthConnections.id, id),
    eq(oauthConnections.userId, userId),
    eq(oauthConnections.isActive, true),
    inArray(oauthConnections.provider, providers),
  )
}

export async function saveStorageAccount(userId: string, provider: StorageProvider, info: OAuthUserInfo, tokens: OAuthTokenResponse) {
  const identity = and(
    eq(oauthConnections.userId, userId),
    eq(oauthConnections.provider, provider),
    eq(oauthConnections.providerUserId, info.id),
  )
  const existing = await db.query.oauthConnections.findFirst({ where: identity })
  const metadata = (existing?.metadata ?? {}) as AccountMetadata
  // Keep the same primary key on simultaneous callbacks for this exact user and source account.
  const hash = createHash("sha256").update(JSON.stringify([userId, provider, info.id])).digest("hex")
  const id = existing?.id ?? `${hash.slice(0, 8)}-${hash.slice(8, 12)}-8${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`
  const values = {
    email: info.email || info.name || "Account",
    accessToken: await encrypt(tokens.accessToken),
    refreshToken: tokens.refreshToken ? await encrypt(tokens.refreshToken) : metadata.encrypted ? existing?.refreshToken : null,
    expiresAt: tokens.expiresIn ? new Date(Date.now() + tokens.expiresIn * 1000) : null,
    scope: tokens.scope,
    metadata: {
      encrypted: true,
      name: info.name,
      catalogue: metadata.catalogue,
      syncedAt: metadata.syncedAt,
    } satisfies AccountMetadata,
    isActive: true,
    updatedAt: new Date(),
  }
  await db.insert(oauthConnections).values({ id, userId, provider, providerUserId: info.id, ...values })
    .onConflictDoUpdate({ target: oauthConnections.id, set: values, setWhere: identity })
  return id
}

export async function getDocumentLibrary(userId: string, requestUrl: string): Promise<DocumentLibrary> {
  const [accounts, available] = await Promise.all([
    db.query.oauthConnections.findMany({
      columns: { id: true, provider: true, email: true, metadata: true },
      where: and(eq(oauthConnections.userId, userId), eq(oauthConnections.isActive, true), inArray(oauthConnections.provider, providers)),
      orderBy: (connections, { asc }) => [asc(connections.createdAt)],
    }),
    Promise.all(providers.map(async (provider) => await getStorageConfig(provider, requestUrl) ? provider : null)),
  ])
  return {
    available: available.filter((provider): provider is DocumentProvider => provider !== null),
    accounts: await Promise.all(accounts.map(async ({ id, provider, email, metadata: stored }) => {
      const metadata = (stored ?? {}) as AccountMetadata
      let documents: LinkedDocument[] = []
      let needsConnection = !metadata.encrypted || !!metadata.needsConnection
      if (metadata.catalogue && !needsConnection) {
        try {
          documents = JSON.parse(await decrypt(metadata.catalogue)) as LinkedDocument[]
        } catch {
          needsConnection = true
        }
      }
      return { id, provider: provider as DocumentProvider, email, syncedAt: metadata.syncedAt ?? null, needsConnection, documents }
    })),
  }
}

export async function disconnectStorageAccount(userId: string, id: string) {
  await db.delete(oauthConnections).where(ownedConnection(userId, id))
}

export async function syncStorageAccount(userId: string, id: string, requestUrl: string) {
  const now = new Date()
  const syncId = randomUUID()
  const lease = JSON.stringify({ syncId, leaseUntil: new Date(now.getTime() + 60_000).toISOString() })
  const owner = ownedConnection(userId, id)
  const [account] = await db.update(oauthConnections)
    .set({ metadata: sql`coalesce(${oauthConnections.metadata}, '{}'::jsonb) || ${lease}::jsonb` })
    .where(and(owner, sql`coalesce(${oauthConnections.metadata}->>'leaseUntil', '') < ${now.toISOString()}`))
    .returning()
  if (!account || !isDocumentProvider(account.provider)) return false

  const metadata = (account.metadata ?? {}) as AccountMetadata
  const settledMetadata: AccountMetadata = {
    name: metadata.name,
    encrypted: metadata.encrypted,
    catalogue: metadata.catalogue,
    syncedAt: metadata.syncedAt,
  }
  const lock = and(owner, sql`${oauthConnections.metadata}->>'syncId' = ${syncId}`)
  const signal = AbortSignal.timeout(38_000)
  try {
    if (!metadata.encrypted || !account.accessToken) throw new LibraryError("reconnect")
    const config = await getStorageConfig(account.provider, requestUrl)
    if (!config) throw new LibraryError("unavailable")
    const provider = account.provider

    let token: string
    try {
      token = await decrypt(account.accessToken)
    } catch {
      throw new LibraryError("reconnect")
    }
    const refresh = async () => {
      if (!account.refreshToken) throw new LibraryError("reconnect")
      const refreshed = await refreshStorageToken(provider, await decrypt(account.refreshToken), config, signal)
      const [saved] = await db.update(oauthConnections).set({
        accessToken: await encrypt(refreshed.accessToken),
        refreshToken: await encrypt(refreshed.refreshToken),
        expiresAt: refreshed.expiresAt,
      }).where(lock).returning({ id: oauthConnections.id })
      if (!saved) throw new LibraryError("unavailable")
      return refreshed.accessToken
    }

    const refreshBeforeListing = !!account.expiresAt && account.expiresAt.getTime() < now.getTime() + 60_000
    if (refreshBeforeListing) token = await refresh()
    let documents: LinkedDocument[]
    try {
      documents = await listStorageDocuments(account.provider, token, signal)
    } catch (error) {
      if (!(error instanceof LibraryError) || error.code !== "reconnect" || refreshBeforeListing) throw error
      documents = await listStorageDocuments(account.provider, await refresh(), signal)
    }
    const [saved] = await db.update(oauthConnections).set({
      metadata: { ...settledMetadata, catalogue: await encrypt(JSON.stringify(documents)), syncedAt: new Date().toISOString() },
      updatedAt: new Date(),
    }).where(lock).returning({ id: oauthConnections.id })
    return !!saved
  } catch (error) {
    const reconnect = error instanceof LibraryError && error.code === "reconnect"
    await db.update(oauthConnections).set(reconnect ? {
      metadata: { name: metadata.name, encrypted: true, needsConnection: true },
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
    } : { metadata: { ...settledMetadata, needsConnection: metadata.needsConnection } }).where(lock)
    throw error
  }
}
