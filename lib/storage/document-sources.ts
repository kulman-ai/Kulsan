import { dropboxOAuthProvider } from "@/lib/oauth/providers/dropbox"
import { googleDriveOAuthProvider } from "@/lib/oauth/providers/google-drive"
import { microsoftSharepointOAuthProvider } from "@/lib/oauth/providers/microsoft-sharepoint"
import type { OAuthConfig } from "@/lib/oauth/types"
import type { NextRequest } from "next/server"
import type { DocumentProvider, LinkedDocument } from "./document-library-types"

export const storageProviders = {
  "google-drive": googleDriveOAuthProvider,
  dropbox: dropboxOAuthProvider,
  "microsoft-sharepoint": microsoftSharepointOAuthProvider,
} as const

export type StorageProvider = keyof typeof storageProviders

export function isStorageProvider(value: string): value is StorageProvider {
  return Object.hasOwn(storageProviders, value)
}

export function storageOrigin(request: NextRequest): string {
  // Next standalone can build its request URL with Docker's hostname and port.
  const host = request.headers.get("host")
  if (host && /^(?:[\w.-]+|\[[0-9a-f:]+\])(?::\d+)?$/i.test(host)) {
    try {
      return new URL(`${request.nextUrl.protocol}//${host}`).origin
    } catch {
      return request.nextUrl.origin
    }
  }
  return request.nextUrl.origin
}

export async function getStorageConfig(provider: StorageProvider, requestUrl: string) {
  const config = await storageProviders[provider].getConfiguration("production", requestUrl)
  if (!config?.isActive) return null
  try {
    const callback = new URL(config.callbackUrl)
    if (callback.origin !== new URL(requestUrl).origin ||
        callback.pathname !== `/api/auth/oauth/${provider}/callback` ||
        callback.search || callback.hash || callback.username || callback.password) return null
    return config
  } catch {
    return null
  }
}

export class LibraryError extends Error {
  constructor(readonly code: "reconnect" | "too_large" | "unavailable") {
    super(code)
  }
}

export async function refreshStorageToken(provider: DocumentProvider, token: string, config: OAuthConfig, signal: AbortSignal) {
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: "refresh_token",
    refresh_token: token,
  })
  const endpoint = provider === "google-drive"
    ? "https://oauth2.googleapis.com/token"
    : microsoftSharepointOAuthProvider.getTokenEndpoint(config)
  const response = await fetch(endpoint, { method: "POST", body, signal, redirect: "error", cache: "no-store" })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new LibraryError(error?.error === "invalid_grant" ? "reconnect" : "unavailable")
  }
  const data = await response.json() as { access_token?: string; refresh_token?: string; expires_in?: number }
  if (typeof data.access_token !== "string") throw new LibraryError("unavailable")
  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === "string" ? data.refresh_token : token,
    expiresAt: typeof data.expires_in === "number" ? new Date(Date.now() + data.expires_in * 1000) : null,
  }
}

type CloudFile = {
  id: string
  name: string
  webUrl?: string
  webViewLink?: string
  lastModifiedDateTime?: string
  modifiedTime?: string
  file?: object
  deleted?: object
}

const graphDelta = "https://graph.microsoft.com/v1.0/me/drive/root/delta"
const driveFiles = "https://www.googleapis.com/drive/v3/files"
const maxDocuments = 20_000

function documentUrl(value: string, provider: DocumentProvider): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null
    const host = url.hostname
    const approved = provider === "google-drive"
      ? ["drive.google.com", "docs.google.com"].includes(host)
      : host.endsWith(".sharepoint.com") || ["onedrive.live.com", "1drv.ms", "d.docs.live.net"].includes(host)
    return approved ? url.href : null
  } catch {
    return null
  }
}

export async function listStorageDocuments(provider: DocumentProvider, token: string, signal: AbortSignal) {
  const microsoft = provider === "microsoft-sharepoint"
  const endpoint = microsoft ? graphDelta : driveFiles
  const parameters = new URLSearchParams(microsoft
    ? { "$select": "id,name,file,deleted,webUrl,lastModifiedDateTime" }
    : {
        q: "trashed = false and mimeType != 'application/vnd.google-apps.folder'",
        fields: "nextPageToken,incompleteSearch,files(id,name,webViewLink,modifiedTime)",
        pageSize: "1000",
        includeItemsFromAllDrives: "true",
        supportsAllDrives: "true",
      })
  const seen = new Set<string>()
  const documents = new Map<string, LinkedDocument>()
  let url: string | null = `${endpoint}?${parameters}`
  while (url) {
    const requestUrl = new URL(url)
    const base = new URL(endpoint)
    const validPath = microsoft
      ? requestUrl.pathname.startsWith("/v1.0/") && /\/delta(?:\(\))?\/?$/i.test(requestUrl.pathname)
      : requestUrl.pathname === base.pathname
    if (requestUrl.origin !== base.origin || !validPath || seen.has(url)) throw new LibraryError("unavailable")
    seen.add(url)
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
      redirect: "error",
      cache: "no-store",
    })
    if (!response.ok) throw new LibraryError(response.status === 401 ? "reconnect" : "unavailable")
    const page = await response.json() as {
      value?: CloudFile[]
      files?: CloudFile[]
      "@odata.nextLink"?: string
      nextPageToken?: string
      incompleteSearch?: boolean
    }
    if (page.incompleteSearch) throw new LibraryError("unavailable")
    for (const file of (microsoft ? page.value : page.files) ?? []) {
      if (file.deleted) {
        documents.delete(file.id)
        continue
      }
      if (!file.id || !file.name || (microsoft && !file.file)) continue
      const link = documentUrl(
        (microsoft ? file.webUrl : file.webViewLink || `https://drive.google.com/open?id=${encodeURIComponent(file.id)}`) ?? "",
        provider,
      )
      if (!link) continue
      documents.set(file.id, {
        id: file.id,
        name: file.name,
        url: link,
        modifiedAt: (microsoft ? file.lastModifiedDateTime : file.modifiedTime) ?? null,
      })
      if (documents.size > maxDocuments) throw new LibraryError("too_large")
    }
    if (microsoft) {
      url = page["@odata.nextLink"] ?? null
    } else if (page.nextPageToken) {
      parameters.set("pageToken", page.nextPageToken)
      url = `${endpoint}?${parameters}`
    } else {
      url = null
    }
  }
  return [...documents.values()]
}
