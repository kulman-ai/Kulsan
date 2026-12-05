"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Lock } from "lucide-react"
import { type JWTPayload } from "@/lib/auth"
import { useLocale } from "@/lib/i18n/use-locale"
import { getSiteDictionary } from "@/lib/i18n/site-dictionary"

/**
 * The auth-aware Login/Sign Up (logged out) or Dashboard (logged in) button
 * pair — previously inlined separately in site-header.tsx and
 * mobile-menu.tsx, always shown unconditionally with no way to turn it off
 * from the admin. Extracted so it can be gated by the Header doc's
 * `showAuthButtons` toggle (same on/off pattern as showThemeSwitch/
 * showLocaleSwitcher/showSocialLinks) instead of being permanently hardcoded.
 */
export function AuthNavButtons({
  user,
  variant = "desktop",
  onNavigate,
}: {
  user?: JWTPayload | null
  variant?: "desktop" | "mobile"
  onNavigate?: () => void
}) {
  const { navigation: t } = getSiteDictionary(useLocale())

  if (variant === "mobile") {
    return user ? (
      <Button asChild size="default" className="w-full rounded-md">
        <Link href="/dashboard" onClick={onNavigate}>
          <Lock className="size-4" aria-hidden="true" />
          {t.dashboard}
        </Link>
      </Button>
    ) : (
      <>
        <Link href="/auth/login" onClick={onNavigate}>
          <Button variant="outline" className="w-full">
            {t.login}
          </Button>
        </Link>
        <Link href="/auth/register" onClick={onNavigate}>
          <Button className="w-full bg-brand hover:bg-[#B26B27] text-white border-none">{t.signUp}</Button>
        </Link>
      </>
    )
  }

  return user ? (
    <Button asChild size="default" className="rounded-md">
      <Link href="/dashboard">
        <Lock className="size-4" aria-hidden="true" />
        {t.dashboard}
      </Link>
    </Button>
  ) : (
    <>
      <Link href="/auth/login">
        <Button variant="outline" size="sm">
          {t.login}
        </Button>
      </Link>
      <Link href="/auth/register">
        <Button size="sm" className="bg-brand hover:bg-[#B26B27] text-white border-none">
          {t.signUp}
        </Button>
      </Link>
    </>
  )
}
