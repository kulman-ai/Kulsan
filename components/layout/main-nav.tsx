"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { useLocale } from "@/lib/i18n/use-locale"
import { getSiteDictionary } from "@/lib/i18n/site-dictionary"
import { activeNavUnderline, getPublicNavState, navFocus } from "./public-nav-state"
import type { NavLink } from "@/types/site-nav"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"

const linkClass = cn(
  "inline-flex h-9 w-max items-center justify-center bg-transparent p-0 text-sm font-medium hover:bg-transparent hover:text-foreground hover:underline hover:decoration-primary hover:decoration-2 focus:bg-transparent focus:text-foreground underline-offset-[6px]",
  navFocus,
)

export function MainNav({ items }: { items?: NavLink[] }) {
  const pathname = usePathname()
  const locale = useLocale()
  const { navigation: t } = getSiteDictionary(locale)
  const navItems: NavLink[] = items?.length ? items : [
    { href: "", label: t.home },
    { href: "/pricing", label: t.pricing },
    { href: "/documentation", label: t.documentation },
    { href: "/legal/privacy", label: t.privacy },
    { href: "/legal/terms", label: t.terms },
  ]

  return (
    <NavigationMenu viewport={false} className="hidden flex-none lg:flex" aria-label={t.main}>
      <NavigationMenuList className="gap-5">
        {navItems.map((link) => {
          const href = link.href ? `/${locale}${link.href}` : `/${locale}`
          const { current, active } = getPublicNavState(pathname, href, locale)
          const childActive = link.children?.some((child) =>
            getPublicNavState(pathname, `/${locale}${child.href || ""}`, locale).active,
          )

          // Charles (2026-07-15): nav items with sub-links ("Sub-link
          // (dropdown menu)" in the admin editor) synced fine but were
          // silently dropped here — only top-level label/href were ever
          // rendered, `children` never read at all.
          if (link.children && link.children.length > 0) {
            return (
              <NavigationMenuItem key={link.label}>
                <NavigationMenuTrigger className={cn(
                    linkClass,
                    "data-[state=open]:bg-transparent data-[state=open]:hover:bg-transparent data-[state=open]:focus:bg-transparent data-[state=open]:text-foreground",
                    (active || childActive) && activeNavUnderline,
                  )}>
                  {link.label}
                </NavigationMenuTrigger>
                <NavigationMenuContent>
                  <ul className="grid w-56 gap-1 p-1">
                    {link.children.map((child) => {
                      const childHref = child.href ? `/${locale}${child.href}` : `/${locale}`
                      const childState = getPublicNavState(pathname, childHref, locale)
                      return (
                        <li key={child.label}>
                          <NavigationMenuLink asChild>
                            <Link
                              href={childHref}
                              aria-current={childState.current ? "page" : undefined}
                              className={cn("block rounded-md px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground", navFocus, childState.active && activeNavUnderline)}
                            >
                              {child.label}
                            </Link>
                          </NavigationMenuLink>
                        </li>
                      )
                    })}
                  </ul>
                </NavigationMenuContent>
              </NavigationMenuItem>
            )
          }

          return (
            <NavigationMenuItem key={link.label}>
              <NavigationMenuLink asChild className={cn(linkClass, active && activeNavUnderline)}>
                <Link href={href} aria-current={current ? "page" : undefined}>{link.label}</Link>
              </NavigationMenuLink>
            </NavigationMenuItem>
          )
        })}
      </NavigationMenuList>
    </NavigationMenu>
  )
}

