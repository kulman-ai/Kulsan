import { expandOdooAddress } from "./odoo-address"
import { lookup as dnsLookup } from "node:dns"
import { lookup } from "node:dns/promises"
import { request as httpsRequest } from "node:https"
import type { LookupFunction } from "node:net"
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
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024

function isPublicIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
  const [a, b, c] = parts
  return !(
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  )
}

/** Expands any IPv6 notation (::, embedded dotted IPv4, zone id) into 8 numbers. */
function ipv6Hextets(ip: string): number[] | null {
  let v = ip.toLowerCase().split("%")[0]
  const dotted = v.match(/(\d+\.\d+\.\d+\.\d+)$/)
  if (dotted) {
    const p = dotted[1].split(".").map(Number)
    if (p.some((n) => n > 255)) return null
    v = v.slice(0, -dotted[1].length) + ((p[0] << 8) | p[1]).toString(16) + ":" + ((p[2] << 8) | p[3]).toString(16)
  }
  const halves = v.split("::")
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(":") : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : []
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0
  if (fill < 0) return null
  const all = [...head, ...Array(fill).fill("0"), ...tail]
  if (all.length !== 8 || all.some((h) => !/^[0-9a-f]{1,4}$/.test(h))) return null
  return all.map((h) => parseInt(h, 16))
}

/** Allow-list: only global unicast addresses pass, whatever their notation. */
export function isPublicAddress(ip: string): boolean {
  if (isIP(ip) === 4) return isPublicIPv4(ip)
  if (isIP(ip) !== 6) return false
  const h = ipv6Hextets(ip)
  if (!h) return false
  const embedded = `${h[6] >> 8}.${h[6] & 255}.${h[7] >> 8}.${h[7] & 255}`
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) return isPublicIPv4(embedded) // ::ffff:a.b.c.d
  if ((h[0] & 0xe000) !== 0x2000) return false // outside 2000::/3: loopback, ::/96, ULA, link-local, multicast...
  if (h[0] === 0x2001 && h[1] === 0x0db8) return false // documentation
  if (h[0] === 0x2001 && h[1] < 0x0200) return false // 2001::/23 IETF special purpose (Teredo, benchmarking...)
  if (h[0] === 0x2002) return false // 6to4 embeds an arbitrary IPv4
  if (h[0] === 0x0064 && h[1] === 0xff9b) return false // NAT64 (outside 2000::/3 anyway)
  return true
}

/** Runs at connection time, so the address that was checked is the one used (no DNS rebinding window). */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4)
    const list = addresses as unknown as { address: string; family: number }[]
    const safe = list.find((a) => isPublicAddress(a.address))
    if (!safe || list.some((a) => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error("Blocked private address"), { code: "EPRIVATE" }), "", 4)
    }
    if ((options as { all?: boolean }).all) {
      return (callback as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [safe])
    }
    callback(null, safe.address, safe.family)
  })
}

/** Blocks server-side requests to internal hosts: the URL comes from the user. */
export async function normalizeOdooUrl(raw: string): Promise<string> {
  let url: URL
  try {
    url = new URL(expandOdooAddress(raw))
  } catch {
    throw new OdooError("Enter the address of your Odoo, for example mycompany.odoo.com")
  }
  if (url.protocol !== "https:") throw new OdooError("The Odoo address must start with https://")
  if (url.username || url.password) throw new OdooError("Remove the login from the Odoo address")
  const host = url.hostname.replace(/^\[|\]$/g, "")
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new OdooError("This Odoo address points to a private network")
  }
  const addresses = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address)
  if (addresses.length === 0) throw new OdooError("This Odoo address does not exist. Check the spelling.")
  if (!addresses.every(isPublicAddress)) throw new OdooError("This Odoo address points to a private network")
  return url.origin
}

function post(url: string, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: any }> {
  const payload = JSON.stringify(body)
  return new Promise((resolve, reject) => {
    let settled = false
    const fail = (err: NodeJS.ErrnoException) => {
      if (settled) return
      settled = true
      clearTimeout(deadline)
      if (err instanceof OdooError) return reject(err)
      if (err.code === "EPRIVATE") return reject(new OdooError("This Odoo address points to a private network"))
      reject(new OdooError("Odoo did not answer. Check the address and that your Odoo is online.", 502))
    }
    const req = httpsRequest(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload), ...headers },
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = []
        let size = 0
        res.on("data", (chunk: Buffer) => {
          size += chunk.length
          if (size > MAX_RESPONSE_BYTES) req.destroy(new OdooError("Odoo sent too much data at once.", 502))
          else chunks.push(chunk)
        })
        res.on("error", fail)
        res.on("aborted", () => fail(new Error("aborted")))
        res.on("end", () => {
          if (settled) return
          settled = true
          clearTimeout(deadline)
          let data: any = null
          try { data = JSON.parse(Buffer.concat(chunks).toString("utf8")) } catch { data = null }
          resolve({ status: res.statusCode ?? 0, data })
        })
      },
    )
    // Overall deadline: the socket idle timeout alone can be kept alive by a slow drip of bytes.
    const deadline = setTimeout(() => req.destroy(new OdooError("Odoo did not answer in time. Try again.", 504)), TIMEOUT_MS)
    req.on("timeout", () => req.destroy(new OdooError("Odoo did not answer in time. Try again.", 504)))
    req.on("error", fail)
    req.on("close", () => fail(new Error("closed")))
    req.end(payload)
  })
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
    console.warn("[odoo] jsonrpc error", message.slice(0, 200))
    throw new OdooError("Odoo returned an error. Check your access rights in Odoo.", 502)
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
    console.warn("[odoo] json2 error", ctx.status, String(message).slice(0, 200))
    throw new OdooError(`Odoo answered with an error (HTTP ${ctx.status}).`, 502)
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
    if (status !== 200 || !Array.isArray(data)) throw new OdooError(`Odoo answered with an error (HTTP ${status}).`, 502)
    return data as Record<string, unknown>[]
  }

  const rows = await jsonrpc(url, "object", "execute_kw", [session.db, session.uid, session.apiKey, spec.model, "search_read", [spec.domain], kwargs])
  return (rows ?? []) as Record<string, unknown>[]
}
