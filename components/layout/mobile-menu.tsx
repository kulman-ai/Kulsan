"use client"
import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { activeNavUnderline, getPublicNavState, navFocus } from "./public-nav-state"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { Menu } from "lucide-react"
import { type JWTPayload } from "@/lib/auth"
import { usePlatformConfig } from "@/contexts/platform-config-context"
import { SiteNameText } from "@/components/common/site-name-text"
import { useLocale } from "@/lib/i18n/use-locale"
import { getSiteDictionary } from "@/lib/i18n/site-dictionary"
import { AuthNavButtons } from "@/components/layout/auth-nav-buttons"
import type { NavLink } from "@/types/site-nav"

interface MobileMenuProps {
  user?: JWTPayload | null
  showAuthButtons?: boolean
  // Charles (2026-07-15): this menu never received the Payload-driven nav at
  // all — it always rendered the same 4 hardcoded links regardless of what
  // was configured (Header's own desktop nav had the opposite, smaller bug:
  // it received items but silently dropped any `children`/sub-links).
  items?: NavLink[]
}

export function MobileMenu({ user, showAuthButtons = true, items }: MobileMenuProps) {
  const { siteName, siteNameStyle, siteNameHtml } = usePlatformConfig()
  const locale = useLocale()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const { navigation: t } = getSiteDictionary(locale)
  const navItems: NavLink[] = items?.length ? items : [
    { href: "", label: t.home },
    { href: "/pricing", label: t.pricing },
    { href: "/documentation", label: t.documentation },
    { href: "/legal/privacy", label: t.privacy },
    { href: "/legal/terms", label: t.terms },
  ]

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden">
          <Menu className="h-6 w-6" />
          <span className="sr-only">{t.openMenu}</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[75vw] sm:max-w-sm">
        <div className="flex items-center mb-8 mt-2">
          <SiteNameText siteName={siteName} siteNameStyle={siteNameStyle} siteNameHtml={siteNameHtml} className="font-bold text-2xl tracking-tight" />
        </div>
        <div className="flex flex-col gap-6 px-2 py-6">
          <nav aria-label={t.main} className="flex flex-col space-y-4">
            {navItems.map((link) => {
              const href = link.href ? `/${locale}${link.href}` : `/${locale}`
              const { current, active } = getPublicNavState(pathname, href, locale)
              return (
                <div key={link.label} className="flex flex-col">
                  <Link href={href} aria-current={current ? "page" : undefined} className={cn("w-fit text-lg font-medium hover:text-foreground hover:underline hover:decoration-primary hover:decoration-2 underline-offset-[6px]", navFocus, active && activeNavUnderline)} onClick={() => setOpen(false)}>
                    {link.label}
                  </Link>
                  {link.children && link.children.length > 0 && (
                    <div className="mt-2 flex flex-col space-y-2 border-l pl-4">
                      {link.children.map((child) => {
                        const childHref = child.href ? `/${locale}${child.href}` : `/${locale}`
                        const childState = getPublicNavState(pathname, childHref, locale)
                        return (
                          <Link
                            key={child.label}
                            href={childHref}
                            aria-current={childState.current ? "page" : undefined}
                            className={cn("w-fit text-sm text-muted-foreground hover:text-foreground hover:underline hover:decoration-primary hover:decoration-2 underline-offset-[6px]", navFocus, childState.active && activeNavUnderline)}
                            onClick={() => setOpen(false)}
                          >
                            {child.label}
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </nav>

          {showAuthButtons && (
            <div className="flex flex-col gap-2 mt-4">
              <AuthNavButtons user={user} variant="mobile" onNavigate={() => setOpen(false)} />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
