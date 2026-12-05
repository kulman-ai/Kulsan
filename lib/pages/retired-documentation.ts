import type { NavLink } from "@/types/site-nav"

export function isRetiredDocumentationPath(path: string) {
  return /^\/(?:fr\/|en\/)?documentation(?:\/|$)/.test(path)
}

export function isRetiredDocumentationLink(href: string, siteUrl?: string) {
  if (href.startsWith("/") && !href.startsWith("//")) {
    return isRetiredDocumentationPath(href.split(/[?#]/, 1)[0])
  }

  if (!siteUrl || !/^(?:https?:)?\/\//i.test(href)) return false
  try {
    const site = new URL(siteUrl)
    const link = new URL(href, site)
    return link.origin === site.origin && isRetiredDocumentationPath(link.pathname)
  } catch {
    return false
  }
}

export function withoutDocumentationLinks(items: NavLink[], siteUrl?: string): NavLink[] {
  return items.flatMap((item) => {
    const children = item.children && withoutDocumentationLinks(item.children, siteUrl)
    if (isRetiredDocumentationLink(item.href, siteUrl)) return children ?? []
    return [{ ...item, children }]
  })
}
