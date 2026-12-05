import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/server"
import { saveStorageAccount } from "@/lib/storage/document-library"
import { getStorageConfig, isStorageProvider, storageOrigin, storageProviders } from "@/lib/storage/document-sources"

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  if (!isStorageProvider(provider)) return new NextResponse(null, { status: 404 })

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
