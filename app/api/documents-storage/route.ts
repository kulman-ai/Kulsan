import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/server"
import { disconnectStorageAccount, getDocumentLibrary, syncStorageAccount } from "@/lib/storage/document-library"
import { LibraryError, storageOrigin } from "@/lib/storage/document-sources"

export const runtime = "nodejs"
export const maxDuration = 60

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return respond({ error: "unauthorized" }, 401)
  try {
    return respond(await getDocumentLibrary(user.userId, storageOrigin(request)))
  } catch {
    return respond({ error: "unavailable" }, 503)
  }
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser()
  if (!user) return respond({ error: "unauthorized" }, 401)
  const origin = storageOrigin(request)
  if (request.headers.get("origin") !== origin ||
      request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return respond({ error: "invalid_request" }, 403)
  }
  const body: unknown = await request.json().catch(() => null)
  if (!body || typeof body !== "object" || !("id" in body) || !("action" in body) ||
      typeof body.id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id)) {
    return respond({ error: "invalid_request" }, 400)
  }

  try {
    if (body.action === "disconnect") {
      await disconnectStorageAccount(user.userId, body.id)
    } else if (body.action === "sync") {
      if (!await syncStorageAccount(user.userId, body.id, origin)) return respond({ error: "busy" }, 409)
    } else {
      return respond({ error: "invalid_request" }, 400)
    }
    return respond({ ok: true })
  } catch (error) {
    const code = error instanceof LibraryError ? error.code : "unavailable"
    return respond({ error: code }, code === "reconnect" ? 409 : code === "too_large" ? 422 : 503)
  }
}
