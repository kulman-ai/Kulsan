import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/server"
import { saveStorageAccount } from "./document-library"
import type { DocumentProvider } from "./document-library-types"
import { getStorageConfig, storageOrigin, storageProviders } from "./document-sources"

export async function beginDocumentConnection(request: NextRequest, provider: DocumentProvider) {
  const user = await getCurrentUser()
  if (!user) return new NextResponse(null, { status: 401 })

  const origin = storageOrigin(request)
  const config = await getStorageConfig(provider, origin)
  if (!config) {
    return NextResponse.redirect(new URL("/dashboard/documents?error=not_configured", origin))
  }
  const nonce = crypto.randomUUID()
  const authorizationUrl = storageProviders[provider].getAuthorizationUrl(config, `${user.userId}.${nonce}`)
  const response = NextResponse.redirect(authorizationUrl)
  response.headers.set("Referrer-Policy", "no-referrer")
  response.cookies.set(`storage_connect_nonce_${provider}`, nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || request.nextUrl.protocol === "https:",
    sameSite: "lax", maxAge: 600, path: "/",
  })
  return response
}

export async function finishDocumentConnection(request: NextRequest, provider: DocumentProvider) {
  const cookie = `storage_connect_nonce_${provider}`
  const origin = storageOrigin(request)
  const query = request.nextUrl.searchParams
  const [userId, nonce, extra] = (query.get("state") ?? "").split(".")
  const validNonce = !!nonce && nonce === request.cookies.get(cookie)?.value && extra === undefined
  function redirect(key: "linked" | "error", value: string) {
    const destination = new URL("/dashboard/documents", origin)
    destination.searchParams.set(key, value)
    const response = NextResponse.redirect(destination)
    response.headers.set("Referrer-Policy", "no-referrer")
    if (validNonce) response.cookies.delete(cookie)
    return response
  }

  const user = await getCurrentUser()
  if (!user || !validNonce || user.userId !== userId) return redirect("error", "invalid_state")
  const code = query.get("code")
  if (query.has("error") || !code) return redirect("error", "cancelled")

  try {
    const config = await getStorageConfig(provider, origin)
    if (!config) return redirect("error", "not_configured")
    const implementation = storageProviders[provider]
    const tokens = await implementation.exchangeCodeForToken(code, config)
    if (!tokens) return redirect("error", "connection_failed")
    const identity = await implementation.getUserInfo(tokens.accessToken)
    if (!identity?.id) return redirect("error", "connection_failed")

    const id = await saveStorageAccount(user.userId, provider, identity, tokens)
    return redirect("linked", id)
  } catch {
    return redirect("error", "connection_failed")
  }
}
