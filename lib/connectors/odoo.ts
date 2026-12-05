import { lookup } from "node:dns/promises"
import { isIP } from "node:net"

/**
 * Read-only Odoo client for the Connectors page.
 * Odoo 19+ exposes the JSON-2 API (/json/2/<model>/<method>, API key as bearer); Odoo 20 removed
 * /xmlrpc and /jsonrpc. Older servers (<= 18) only have /jsonrpc, used as a fallback.
 */

export interface OdooCredentials {
  url: string
  db: string
  username: string
  apiKey: string
}

export interface OdooSession extends OdooCredentials {
  uid: number
  api: "json2" | "jsonrpc"
}

export class OdooError extends Error {
  constructor(message: string, public status = 400) {
    super(message)
  }
}

export const ODOO_RESOURCES = {
  customers: {
    label: "Customers",
    model: "res.partner",
    domain: [["customer_rank", ">", 0]],
    fields: ["name", "email", "phone", "city", "country_id"],
    order: "name asc",
  },
  quotes: {
    label: "Quotes & orders",
    model: "sale.order",
    domain: [],
    fields: ["name", "partner_id", "date_order", "amount_untaxed", "amount_total", "state"],
    order: "date_order desc",
  },
  invoices: {
    label: "Invoices",
    model: "account.move",
    domain: [["move_type", "in", ["out_invoice", "out_refund"]]],
    fields: ["name", "partner_id", "invoice_date", "amount_total", "amount_residual", "payment_state"],
    order: "invoice_date desc",
  },
  products: {
    label: "Products",
    model: "product.product",
    domain: [],
    fields: ["name", "default_code", "list_price", "standard_price"],
    order: "name asc",
  },
} as const

export type OdooResource = keyof typeof ODOO_RESOURCES

const TIMEOUT_MS = 15_000

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase()
    if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7))
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")
  }
  const [a, b] = ip.split(".").map(Number)
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  )
}

/** Blocks server-side requests to internal hosts: the URL comes from the user. */
export async function normalizeOdooUrl(raw: string): Promise<string> {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new OdooError("Enter the full address of your Odoo, for example https://mycompany.odoo.com")
  }
  if (url.protocol !== "https:") throw new OdooError("The Odoo address must start with https://")
  if (url.username || url.password) throw new OdooError("Remove the login from the Odoo address")
  const host = url.hostname.replace(/^\[|\]$/g, "")
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new OdooError("This Odoo address points to a private network")
  }
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address)
  if (addresses.length === 0) throw new OdooError("This Odoo address does not exist. Check the spelling.")
  if (addresses.some(isPrivateAddress)) throw new OdooError("This Odoo address points to a private network")
  return url.origin
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  let res: Response
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    })
  } catch {
    throw new OdooError("Odoo did not answer. Check the address and that your Odoo is online.", 502)
  }
  const data = await res.json().catch(() => null)
  return { status: res.status, data }
}

async function json2(session: Pick<OdooSession, "url" | "db" | "apiKey">, model: string, method: string, body: unknown) {
  const headers: Record<string, string> = { Authorization: `bearer ${session.apiKey}` }
  if (session.db) headers["X-Odoo-Database"] = session.db
  return post(`${session.url}/json/2/${model}/${method}`, body, headers)
}

async function jsonrpc(url: string, service: string, method: string, args: unknown[]) {
  const { status, data } = await post(`${url}/jsonrpc`, { jsonrpc: "2.0", method: "call", params: { service, method, args } })
  if (status === 404) throw new OdooError("This server does not expose the Odoo API.", 400)
  if (data?.error) {
    const message: string = data.error.data?.message || data.error.message || "Odoo error"
    if (/access|denied|password|login/i.test(message)) throw new OdooError("Odoo refused these credentials.", 401)
    throw new OdooError(`Odoo error: ${message}`, 502)
  }
  return data?.result
}

/** Checks the credentials and returns a session usable for reads. */
export async function connectOdoo(input: OdooCredentials): Promise<OdooSession & { name: string; company: string | null }> {
  const url = await normalizeOdooUrl(input.url)
  const creds = { ...input, url, db: input.db.trim(), username: input.username.trim(), apiKey: input.apiKey.trim() }
  if (!creds.apiKey) throw new OdooError("Enter your Odoo API key")

  const ctx = await json2(creds, "res.users", "context_get", {})
  if (ctx.status === 200 && typeof ctx.data?.uid === "number") {
    const uid = ctx.data.uid as number
    const me = await json2(creds, "res.users", "read", { ids: [uid], fields: ["name", "company_id"] })
    const user = Array.isArray(me.data) ? me.data[0] : null
    return { ...creds, uid, api: "json2", name: user?.name ?? creds.username, company: user?.company_id?.[1] ?? null }
  }
  if (ctx.status === 401 || ctx.status === 403) throw new OdooError("Odoo refused this API key. Create a new one and try again.", 401)
  if (ctx.status !== 404) {
    const message = ctx.data?.message || `HTTP ${ctx.status}`
    if (/database/i.test(String(message))) throw new OdooError("Odoo could not find this database. Check its name.", 400)
    throw new OdooError(`Odoo answered with an error: ${message}`, 502)
  }

  // Odoo <= 18: no JSON-2, the API key is passed where the password goes.
  if (!creds.db || !creds.username) throw new OdooError("This Odoo version also needs the database name and your login email.")
  const uid = await jsonrpc(url, "common", "login", [creds.db, creds.username, creds.apiKey])
  if (!uid) throw new OdooError("Odoo refused these credentials.", 401)
  const users = await jsonrpc(url, "object", "execute_kw", [creds.db, uid, creds.apiKey, "res.users", "read", [[uid]], { fields: ["name", "company_id"] }])
  return { ...creds, uid, api: "jsonrpc", name: users?.[0]?.name ?? creds.username, company: users?.[0]?.company_id?.[1] ?? null }
}

export async function readOdoo(session: OdooSession, resource: OdooResource, limit = 50) {
  const spec = ODOO_RESOURCES[resource]
  const kwargs = { fields: [...spec.fields], limit, order: spec.order }
  const url = await normalizeOdooUrl(session.url)

  if (session.api === "json2") {
    const { status, data } = await json2({ ...session, url }, spec.model, "search_read", { domain: spec.domain, ...kwargs })
    if (status === 401 || status === 403) throw new OdooError("Odoo no longer accepts this API key. Reconnect Odoo.", 401)
    if (status === 404 || (status >= 400 && /model|module/i.test(String(data?.message)))) {
      throw new OdooError(`${spec.label} are not available: the matching Odoo app is not installed.`, 404)
    }
    if (status !== 200 || !Array.isArray(data)) throw new OdooError(`Odoo answered with an error: ${data?.message ?? status}`, 502)
    return data as Record<string, unknown>[]
  }

  const rows = await jsonrpc(url, "object", "execute_kw", [session.db, session.uid, session.apiKey, spec.model, "search_read", [spec.domain], kwargs])
  return (rows ?? []) as Record<string, unknown>[]
}
