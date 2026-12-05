export const activeNavUnderline = "underline decoration-2 decoration-primary underline-offset-[6px]"
export const navFocus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"

export function getPublicNavState(pathname: string, href: string, locale: string) {
  const path = pathname.replace(/\/$/, "")
  const target = href.split(/[?#]/, 1)[0].replace(/\/$/, "")
  const current = path === target
  return { current, active: current || (target !== `/${locale}` && path.startsWith(`${target}/`)) }
}
