import { z } from "zod"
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

export const odooCredentialsSchema = z.object({
  url: z.string().min(1).max(300),
  db: z.string().max(120).default(""),
  username: z.string().max(200).default(""),
  apiKey: z.string().min(1).max(500),
})

export const ODOO_CONNECT_LIMIT = { max: 10, windowMs: 15 * 60 * 1000 }

export interface OdooSession extends OdooCredentials {
  uid: number
  api: "json2" | "jsonrpc"
}

export type OdooErrorCode = "credentials" | "access_denied" | "instance_unavailable" | "module_missing" | "customer_rank_missing"

export class OdooError extends Error {
  constructor(message: string, public status = 400, public code?: OdooErrorCode) {
    super(message)
  }
}

function instanceUnavailable() {
  return new OdooError("The configured Odoo instance no longer exposes its API. Check whether the demo or database is still available, then reconnect Odoo if the address has changed.", 503, "instance_unavailable")
}

function credentialsRefused() {
  return new OdooError("Odoo no longer accepts this API key. Reconnect with a valid Odoo key.", 401, "credentials")
}

function accessDenied() {
  return new OdooError("This Odoo account cannot read the requested data. Check its permissions in Odoo.", 403, "access_denied")
}

function isMissingCustomerRank(message: string) {
  return /(?:invalid|unknown|undefined|unrecognized|missing|does not exist|not found)[\s\S]{0,180}\bcustomer_rank\b|\bcustomer_rank\b[\s\S]{0,180}(?:does not exist|not found|unknown|undefined)/i.test(message)
}

export const ODOO_RESOURCES = {
  customers: {
    label: "Customers",
    app: "Contacts",
    model: "res.partner",
    domain: [["customer_rank", ">", 0]],
    fields: ["name", "email", "phone", "city", "country_id"],
    order: "name asc",
  },
  quotes: {
    label: "Quotes & orders",
    app: "Sales",
    model: "sale.order",
    domain: [],
    fields: ["name", "client_order_ref", "partner_id", "date_order", "amount_untaxed", "amount_total", "currency_id", "state"],
    order: "date_order desc",
  },
  invoices: {
    label: "Invoices",
    app: "Invoicing",
    model: "account.move",
    domain: [["move_type", "in", ["out_invoice", "out_refund"]]],
    fields: ["name", "partner_id", "invoice_date", "state", "move_type", "currency_id", "amount_untaxed", "amount_total", "amount_residual", "payment_state"],
    order: "invoice_date desc",
  },
  products: {
    label: "Products",
    app: "Sales or Inventory",
    model: "product.product",
    domain: [],
    fields: ["name", "default_code", "list_price", "standard_price"],
    order: "name asc",
  },
  // Dashboard cash forecast only (not offered to the agent's search): posted customer and vendor
  // invoices that are not fully paid, with their due date.
  open_items: {
    label: "Open invoices",
    app: "Invoicing",
    model: "account.move",
    domain: [
      ["state", "=", "posted"],
      ["payment_state", "in", ["not_paid", "partial"]],
      ["move_type", "in", ["out_invoice", "out_refund", "in_invoice", "in_refund"]],
    ],
    fields: ["name", "partner_id", "move_type", "invoice_date_due", "amount_residual_signed"],
    order: "invoice_date_due asc",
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
  if (addresses.length === 0) throw new OdooError("The Odoo address cannot be resolved. Check that the instance is still available.", 503, "instance_unavailable")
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
      reject(new OdooError("Odoo did not answer. Check the address and that your Odoo is online.", 502, "instance_unavailable"))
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
  if (status === 404 || status === 410 || (status >= 300 && status < 400)) throw instanceUnavailable()
  if (status === 401) throw credentialsRefused()
  if (status === 403) throw accessDenied()
  if (data?.error) {
    const message = String(data.error.data?.message || data.error.message || "")
    const name = String(data.error.data?.name ?? "")
    if (name.endsWith(".AccessDenied") || /^(?:Access Denied|Invalid login or password)[.!]?$/i.test(message.trim())) throw credentialsRefused()
    if (name.endsWith(".AccessError")) throw accessDenied()
    if (isMissingCustomerRank(message)) throw new OdooError("Odoo does not expose the customer rank field.", 400, "customer_rank_missing")
    throw new OdooError("Odoo returned an error. Check your access rights in Odoo.", 502)
  }
  if (status !== 200 || !data || !Object.hasOwn(data, "result")) throw instanceUnavailable()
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
  if (ctx.status === 401) throw credentialsRefused()
  if (ctx.status === 403) throw accessDenied()
  if (ctx.status === 410 || (ctx.status >= 300 && ctx.status < 400)) throw instanceUnavailable()
  if (ctx.status !== 404) {
    const message = ctx.data?.message || `HTTP ${ctx.status}`
    if (/database/i.test(String(message))) throw new OdooError("Odoo could not find this database. Check its name.", 400)
    throw new OdooError(`Odoo answered with an error (HTTP ${ctx.status}).`, 502)
  }

  // Odoo <= 18: no JSON-2, the API key is passed where the password goes.
  if (!creds.db || !creds.username) {
    throw new OdooError("This address does not expose Odoo’s JSON-2 API. Check that the instance is active. For Odoo 18 or older, enter the database and login email.", 400, "instance_unavailable")
  }
  const uid = await jsonrpc(url, "common", "login", [creds.db, creds.username, creds.apiKey])
  if (!uid) throw credentialsRefused()
  const users = await jsonrpc(url, "object", "execute_kw", [creds.db, uid, creds.apiKey, "res.users", "read", [[uid]], { fields: ["name", "company_id"] }])
  return { ...creds, uid, api: "jsonrpc", name: users?.[0]?.name ?? creds.username, company: users?.[0]?.company_id?.[1] ?? null }
}

type Domain = unknown[]

/** search_read / search_count on a whitelisted resource, through JSON-2 or the jsonrpc fallback. */
// customer_rank only exists once Sales or Invoicing is installed; without it, top-level contacts are the customers.
const CUSTOMERS_WITHOUT_RANK: Domain = [["parent_id", "=", false], ["user_ids", "=", false]]

function withoutCustomerRank(domain: Domain): Domain | null {
  const rest = domain.filter((c) => !(Array.isArray(c) && c[0] === "customer_rank"))
  return rest.length === domain.length ? null : [...CUSTOMERS_WITHOUT_RANK, ...rest]
}

async function callResource(session: OdooSession, resource: OdooResource, method: "search_read" | "search_count", domain: Domain, kwargs: Record<string, unknown> = {}) {
  try {
    return await callResourceOnce(session, resource, method, domain, kwargs)
  } catch (error) {
    const fallback = resource === "customers" ? withoutCustomerRank(domain) : null
    if (!fallback || !(error instanceof OdooError) || error.code !== "customer_rank_missing") throw error
    return callResourceOnce(session, resource, method, fallback, kwargs)
  }
}

async function callResourceOnce(session: OdooSession, resource: OdooResource, method: "search_read" | "search_count", domain: Domain, kwargs: Record<string, unknown> = {}) {
  const spec = ODOO_RESOURCES[resource]
  const url = await normalizeOdooUrl(session.url)

  if (session.api === "json2") {
    const { status, data } = await json2({ ...session, url }, spec.model, method, { domain, ...kwargs })
    if (status === 401) throw credentialsRefused()
    if (status === 403) throw accessDenied()
    if (status === 410 || (status >= 300 && status < 400)) throw instanceUnavailable()
    const message = String(data?.message ?? "")
    if (status >= 400 && resource === "customers" && isMissingCustomerRank(message)) {
      throw new OdooError("Odoo does not expose the customer rank field.", 400, "customer_rank_missing")
    }
    if (status === 404) {
      // An expired or moved instance can return 404 on every model. Check the connection
      // itself before suggesting the installation of a resource-specific module.
      const context = await json2({ ...session, url }, "res.users", "context_get", {})
      if (context.status === 401) throw credentialsRefused()
      if (context.status === 403) throw accessDenied()
      if (context.status !== 200 || typeof context.data?.uid !== "number") throw instanceUnavailable()
      if (message.includes(spec.model) && /\bmodel\b/i.test(message) && /not found|(?:does not|doesn't) exist|unknown/i.test(message)) {
        throw new OdooError(`${spec.label} are unavailable because this model is missing. Check the ${spec.app} app in Odoo.`, 404, "module_missing")
      }
      throw new OdooError(`The Odoo connection works, but ${spec.label.toLowerCase()} could not be read. Check the app and its access settings in Odoo.`, 502)
    }
    if (status !== 200) throw new OdooError(`Odoo answered with an error (HTTP ${status}).`, 502)
    return data as unknown
  }

  return (await jsonrpc(url, "object", "execute_kw", [session.db, session.uid, session.apiKey, spec.model, method, [domain], kwargs])) as unknown
}

async function searchRead(session: OdooSession, resource: OdooResource, domain: Domain, fields: readonly string[], limit: number) {
  const data = await callResource(session, resource, "search_read", domain, { fields: [...fields], limit, order: ODOO_RESOURCES[resource].order })
  if (session.api === "json2" && !Array.isArray(data)) throw new OdooError("Odoo answered with an error.", 502)
  return (Array.isArray(data) ? data : []) as Record<string, unknown>[]
}

export async function readOdoo(session: OdooSession, resource: OdooResource, limit = 50) {
  const spec = ODOO_RESOURCES[resource]
  return searchRead(session, resource, [...spec.domain], spec.fields, limit)
}

// ─── Filtered search for the My Kulsan agent ─────────────────────────────────
// The model never writes an Odoo domain: it fills this whitelisted structure, validated below,
// and the domain is built here.

export const ODOO_STATUSES = {
  customers: [],
  quotes: ["draft", "sent", "sale", "cancel"],
  invoices: ["posted", "draft", "unpaid", "not_paid", "partial", "paid", "in_payment"],
  products: [],
  open_items: [],
} as const satisfies Record<OdooResource, readonly string[]>

const SEARCH_SPEC: Record<OdooResource, { textFields: string[]; statusField?: string; dateField?: string; dateIsDatetime?: boolean; amountFields: string[] }> = {
  customers: { textFields: ["name"], amountFields: [] },
  quotes: { textFields: ["name", "client_order_ref", "partner_id"], statusField: "state", dateField: "date_order", dateIsDatetime: true, amountFields: ["amount_untaxed", "amount_total"] },
  invoices: { textFields: ["name", "partner_id"], statusField: "payment_state", dateField: "invoice_date", amountFields: ["amount_untaxed", "amount_total", "amount_residual"] },
  products: { textFields: ["name", "default_code"], amountFields: [] },
  open_items: { textFields: ["name", "partner_id"], dateField: "invoice_date_due", amountFields: ["amount_residual_signed"] },
}

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must be YYYY-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "Invalid date")

export const odooSearchSchema = z
  .object({
    resource: z.enum(["customers", "quotes", "invoices", "products"]),
    text: z.string().trim().min(1).max(100).optional(),
    status: z.string().trim().optional(),
    dateFrom: isoDate.optional(),
    dateTo: isoDate.optional(),
    limit: z.coerce.number().int().min(1).max(20).default(10),
  })
  .strict()
  .superRefine((f, ctx) => {
    const allowed: readonly string[] = ODOO_STATUSES[f.resource]
    if (f.status !== undefined && !allowed.includes(f.status)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["status"], message: allowed.length ? `status must be one of ${allowed.join(", ")} for ${f.resource}` : `${f.resource} have no status filter` })
    }
    if ((f.dateFrom || f.dateTo) && !SEARCH_SPEC[f.resource].dateField) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["dateFrom"], message: `${f.resource} have no date filter` })
    }
    if (f.dateFrom && f.dateTo && f.dateFrom > f.dateTo) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["dateTo"], message: "dateFrom must be before dateTo" })
    }
  })

export type OdooSearchInput = z.input<typeof odooSearchSchema>
export type OdooSearchFilters = Omit<OdooSearchInput, "resource" | "limit">

export interface OdooTotal {
  currency: string | null
  /** Sums per amount field, rounded to 2 decimals. */
  sums: Record<string, number>
}

export interface OdooSearchResult {
  resource: OdooResource
  label: string
  filters: OdooSearchFilters
  /** Compact rows: only the resource's fixed fields, many2one as its name. */
  rows: Record<string, string | number | boolean | null>[]
  /** Odoo record id of each row, same order; never sent to the model. */
  recordIds: (number | null)[]
  /** Number of records matching in Odoo (may exceed rows.length). */
  count: number
  /** Computed in code over every matching record (up to TOTALS_CAP), grouped by currency. */
  totals: OdooTotal[]
  /** False when more records matched than TOTALS_CAP: totals cover only the first ones. */
  totalsComplete: boolean
  /** Only with groupBy: sums per customer or month and currency, computed in code over the same records as totals. */
  groups?: OdooGroup[]
}

export type OdooGroupBy = "customer" | "month"

export interface OdooGroup {
  label: string
  currency: string | null
  count: number
  sums: Record<string, number>
}

const MAX_GROUPS = 24
const TOTALS_CAP = 1000

function compactValue(value: unknown): string | number | boolean | null {
  if (Array.isArray(value)) return typeof value[1] === "string" ? value[1] : null
  if (value === false || value === undefined) return null
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value
  return null
}

const round2 = (n: number) => Math.round(n * 100) / 100

function searchDomain(f: z.output<typeof odooSearchSchema>): Domain {
  const { resource } = f
  const search = SEARCH_SPEC[resource]

  // Prefix notation: the top-level terms are ANDed, "|" applies to the 2 terms after it.
  const domain: Domain = [...ODOO_RESOURCES[resource].domain]
  if (f.text) {
    const terms = search.textFields.map((field) => [field, "ilike", f.text])
    domain.push(...Array(terms.length - 1).fill("|"), ...terms)
  }
  if (f.status && search.statusField) {
    // "unpaid" = not paid at all or partially paid, so the total owed is summed in code in one query.
    if (resource === "invoices" && (f.status === "posted" || f.status === "draft")) {
      domain.push(["state", "=", f.status])
    } else {
      if (f.status === "unpaid") domain.push([search.statusField, "in", ["not_paid", "partial"]])
      else domain.push([search.statusField, "=", f.status])
      if (resource === "invoices") domain.push(["state", "=", "posted"])
    }
  }
  if (search.dateField) {
    if (f.dateFrom) domain.push([search.dateField, ">=", search.dateIsDatetime ? `${f.dateFrom} 00:00:00` : f.dateFrom])
    if (f.dateTo) domain.push([search.dateField, "<=", search.dateIsDatetime ? `${f.dateTo} 23:59:59` : f.dateTo])
  }

  return domain
}

/** Filtered read-only search. Throws OdooError(400) when the filters are not allowed. */
export async function searchOdoo(session: OdooSession, resource: OdooResource, filters: OdooSearchFilters = {}, limit = 10, groupBy?: OdooGroupBy): Promise<OdooSearchResult> {
  const parsed = odooSearchSchema.safeParse({ ...filters, resource, limit })
  if (!parsed.success) throw new OdooError(parsed.error.issues.map((i) => i.message).join("; "), 400)
  const f = parsed.data
  const spec = ODOO_RESOURCES[resource]
  const search = SEARCH_SPEC[resource]
  const domain = searchDomain(f)

  const raw = await searchRead(session, resource, domain, spec.fields, f.limit)
  const rows = raw.map((r) => Object.fromEntries(spec.fields.map((field) => [field, compactValue(r[field])])))
  const counted = await callResource(session, resource, "search_count", domain)
  const count = typeof counted === "number" ? counted : rows.length

  let totals: OdooTotal[] = []
  let totalsComplete = true
  const byGroup = new Map<string, OdooGroup>()
  if (search.amountFields.length > 0 && count > 0) {
    const grouped = groupBy && (resource === "quotes" || resource === "invoices") ? groupBy : undefined
    const groupField = grouped === "customer" ? "partner_id" : grouped === "month" ? search.dateField : undefined
    const amountFields = [...search.amountFields, "currency_id", ...(resource === "invoices" ? ["move_type"] : []), ...(groupField ? [groupField] : [])]
    const amountRows = await searchRead(session, resource, domain, amountFields, TOTALS_CAP)
    totalsComplete = count <= amountRows.length
    const byCurrency = new Map<string, OdooTotal>()
    for (const r of amountRows) {
      if (groupField) {
        const raw = compactValue(r[groupField])
        const label = grouped === "month" ? (typeof raw === "string" ? raw.slice(0, 7) : "") : typeof raw === "string" ? raw : ""
        const cur = compactValue(r.currency_id)
        const currency = typeof cur === "string" ? cur : null
        const key = `${label}|${currency ?? ""}`
        const group = byGroup.get(key) ?? { label: label || "Unknown", currency, count: 0, sums: Object.fromEntries(search.amountFields.map((a) => [a, 0])) }
        const sign = resource === "invoices" && r.move_type === "out_refund" ? -1 : 1
        group.count += 1
        for (const a of search.amountFields) if (typeof r[a] === "number") group.sums[a] += sign * r[a]
        byGroup.set(key, group)
      }
      const currency = compactValue(r.currency_id)
      const key = typeof currency === "string" ? currency : ""
      const total = byCurrency.get(key) ?? { currency: key || null, sums: Object.fromEntries(search.amountFields.map((a) => [a, 0])) }
      const sign = resource === "invoices" && r.move_type === "out_refund" ? -1 : 1
      for (const a of search.amountFields) {
        if (typeof r[a] === "number") total.sums[a] += sign * r[a]
      }
      byCurrency.set(key, total)
    }
    totals = [...byCurrency.values()].map((t) => ({ currency: t.currency, sums: Object.fromEntries(Object.entries(t.sums).map(([k, v]) => [k, round2(v)])) }))
  }

  const applied: OdooSearchFilters = { text: f.text, status: f.status, dateFrom: f.dateFrom, dateTo: f.dateTo }
  const recordIds = raw.map((r) => (typeof r.id === "number" ? r.id : null))
  let groups: OdooGroup[] | undefined
  if (byGroup.size > 0) {
    const all = [...byGroup.values()].map((g) => ({ ...g, sums: Object.fromEntries(Object.entries(g.sums).map(([k, v]) => [k, round2(v)])) }))
    groups = groupBy === "month"
      ? all.sort((a, b) => a.label.localeCompare(b.label)).slice(-MAX_GROUPS)
      : all.sort((a, b) => (b.sums.amount_untaxed ?? 0) - (a.sums.amount_untaxed ?? 0)).slice(0, MAX_GROUPS)
  }
  return { resource, label: spec.label, filters: applied, rows, recordIds, count, totals, totalsComplete, ...(groups && { groups }) }
}

/** Re-reads records by id with the same whitelisted fields and resource domain as a search. */
export async function readOdooRecords(session: OdooSession, resource: OdooResource, ids: number[]): Promise<Map<number, Record<string, string | number | boolean | null>>> {
  const out = new Map<number, Record<string, string | number | boolean | null>>()
  const unique = [...new Set(ids.filter((id) => Number.isInteger(id) && id > 0))].slice(0, 20)
  if (unique.length === 0) return out
  const spec = ODOO_RESOURCES[resource]
  const raw = await searchRead(session, resource, [...spec.domain, ["id", "in", unique]], [...spec.fields], unique.length)
  for (const r of raw) {
    if (typeof r.id === "number") out.set(r.id, Object.fromEntries(spec.fields.map((field) => [field, compactValue(r[field])])))
  }
  return out
}

const FINANCE_POLICY_FIELDS = [
  "x_margin_min",
  "x_margin_target",
  "x_margin_max",
  "x_policy_version",
] as const

const financePolicySchema = z.object({
  x_margin_min: z.number().min(0).max(100),
  x_margin_target: z.number().min(0).max(100),
  x_margin_max: z.number().min(0).max(100),
  x_policy_version: z.number().int().positive(),
}).refine((p) => p.x_margin_min <= p.x_margin_target && p.x_margin_target <= p.x_margin_max)

/** Reads the policy of the Odoo account’s company, without access to the company settings model. */
export async function readOdooFinancePolicy(session: OdooSession) {
  const url = await normalizeOdooUrl(session.url)
  const active = { ...session, url }
  const model = "x_kulsan_finance_policy"
  const fields = [...FINANCE_POLICY_FIELDS]
  const read = async (target: "res.users" | typeof model, method: "read" | "search_read", args: unknown[], kwargs: Record<string, unknown>, body: Record<string, unknown>) => {
    if (session.api === "jsonrpc") {
      return await jsonrpc(url, "object", "execute_kw", [session.db, session.uid, session.apiKey, target, method, args, kwargs]) as unknown
    }
    const { status, data } = await json2(active, target, method, body)
    if (status === 401) throw credentialsRefused()
    if (status === 403) throw accessDenied()
    if (status !== 200 || !Array.isArray(data)) throw new OdooError("The company finance settings could not be read in Odoo.", 502)
    return data as unknown
  }
  const userFields = ["company_id"]
  const users = await read("res.users", "read", [[session.uid]], { fields: userFields }, { ids: [session.uid], fields: userFields })
  const userSchema = z.array(z.object({ company_id: z.tuple([z.number().int().positive(), z.string()]) })).length(1)
  const user = userSchema.safeParse(users)
  if (!user.success) throw accessDenied()
  const [companyId, company] = user.data[0].company_id
  const domain = [["x_company_id", "=", companyId]]
  const records = await read(model, "search_read", [domain], { fields, limit: 2 }, { domain, fields, limit: 2 })
  const policy = z.array(financePolicySchema).length(1).safeParse(records)
  if (!policy.success) throw new OdooError("The margin settings are missing, ambiguous or invalid in Odoo.", 422)
  const [current] = policy.data
  return { companyId, company, minimum: current.x_margin_min, target: current.x_margin_target, maximum: current.x_margin_max, version: current.x_policy_version }
}

export type OdooFinancePolicy = Awaited<ReturnType<typeof readOdooFinancePolicy>>

export interface OdooQuoteAmounts {
  amountExclTax: number
  directCost: number
  currency?: string
}

export async function readOdooQuoteMargins(
  session: OdooSession,
  policy: OdooFinancePolicy,
  filters: OdooSearchFilters,
  selection: { reference?: string; ids?: number[]; amounts?: OdooQuoteAmounts } = {},
) {
  const { reference, ids, amounts } = selection
  const parsed = odooSearchSchema.safeParse({ ...filters, resource: "quotes" })
  if (!parsed.success) throw new OdooError(parsed.error.issues[0]?.message ?? "Invalid quote filters.", 400)
  const domain = [...searchDomain(parsed.data), ["company_id", "=", policy.companyId]]
  if (ids) domain.push(["id", "in", ids])
  else if (reference) domain.push("|", ["name", "=", reference], ["client_order_ref", "=", reference])
  else if (!filters.status) domain.push(["state", "!=", "cancel"])
  if (amounts) {
    domain.push(["amount_untaxed", ">=", amounts.amountExclTax - 0.005], ["amount_untaxed", "<", amounts.amountExclTax + 0.005])
    if (amounts.currency) domain.push(["currency_id.name", "=", amounts.currency])
  }
  const fields = ["name", "client_order_ref", "partner_id", "date_order", "state", "currency_id", "amount_untaxed", "margin"]
  const raw = await searchRead(session, "quotes", domain, fields, reference ? 2 : TOTALS_CAP + 1)
  if (reference && raw.length > 1) throw new OdooError("Several Odoo quotes share this reference. Ask for the exact Odoo document number.", 409)
  const complete = raw.length <= TOTALS_CAP
  const rows = raw.slice(0, TOTALS_CAP).flatMap((record) => {
    const { id, amount_untaxed: untaxed, margin } = record
    const currency = compactValue(record.currency_id)
    if (typeof id !== "number" || typeof untaxed !== "number" || untaxed <= 0 ||
        typeof margin !== "number" || !Number.isFinite(untaxed) || !Number.isFinite(margin) || typeof currency !== "string") return []
    if (amounts && round2(untaxed - margin) !== amounts.directCost) return []
    const pct = Math.round((margin / untaxed) * 1e8) / 1e6
    const verdict: "below_minimum" | "above_maximum" | "within_limits" = pct < policy.minimum ? "below_minimum" : pct > policy.maximum ? "above_maximum" : "within_limits"
    return [{
      id,
      name: compactValue(record.name),
      reference: compactValue(record.client_order_ref),
      customer: compactValue(record.partner_id),
      date: compactValue(record.date_order),
      state: compactValue(record.state),
      currency,
      amount_untaxed: untaxed,
      direct_cost: round2(untaxed - margin),
      gross_margin: margin,
      gross_margin_percent: round2(pct),
      verdict,
    }]
  })
  const groups = new Map<string, { amount: number; margin: number; quotes: number; belowMinimum: number; aboveMaximum: number }>()
  for (const row of rows) {
    const group = groups.get(row.currency) ?? { amount: 0, margin: 0, quotes: 0, belowMinimum: 0, aboveMaximum: 0 }
    group.amount += row.amount_untaxed
    group.margin += row.gross_margin
    group.quotes++
    group.belowMinimum += Number(row.verdict === "below_minimum")
    group.aboveMaximum += Number(row.verdict === "above_maximum")
    groups.set(row.currency, group)
  }
  return {
    rows: rows.slice(0, 20),
    totals: [...groups].map(([currency, group]) => ({
      currency, quotes: group.quotes, amountUntaxed: round2(group.amount),
      grossMargin: round2(group.margin), grossMarginPercent: round2(group.margin / group.amount * 100),
      belowMinimum: group.belowMinimum, aboveMaximum: group.aboveMaximum,
    })),
    evaluated: rows.length,
    excluded: Math.min(raw.length, TOTALS_CAP) - rows.length,
    complete,
  }
}
