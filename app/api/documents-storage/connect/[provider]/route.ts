import { NextRequest, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/server"
import { getStorageConfig, isStorageProvider, storageOrigin, storageProviders } from "@/lib/storage/document-sources"

export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  if (!isStorageProvider(provider)) return new NextResponse(null, { status: 404 })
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
