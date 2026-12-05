/**
 * Turns what people actually paste into an Odoo origin: "mycompany" or
 * "mycompany.odoo.com" (no scheme), "http://…", or a full link copied from
 * the Odoo address bar. Pure function: safe to use in the browser.
 */
export function expandOdooAddress(raw: string): string {
  let value = raw.trim().replace(/^http:\/\//i, "https://")
  const typedScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value)
  if (!typedScheme) value = `https://${value}`
  const url = new URL(value)
  // A bare name such as "mycompany" means an Odoo Online database.
  if (!typedScheme && /^[a-z0-9-]+$/i.test(url.hostname) && url.hostname !== "localhost") {
    url.hostname = `${url.hostname}.odoo.com`
  }
  return url.origin
}
