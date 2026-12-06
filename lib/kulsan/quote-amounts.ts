import type { OdooQuoteAmounts } from "@/lib/connectors/odoo"

export type QuoteAmounts = OdooQuoteAmounts & { locale: "fr" | "en" }

const NUMBER = /-?\d+(?:[ ,.'’]\d+)*/.source
const MONEY = /(?:EUR|USD|GBP|€|\$|£)/.source
const AMOUNT = /(?:excl\.?(?:uding)?\s+tax|ex\s+tax|before\s+tax|hors\s+taxes?|h\.?\s*t\.?|untaxed)/.source
const COST = /(?:direct\s+costs?|couts?\s+directs?)/.source
const afterNumber = (label: string) => new RegExp("(?:" + MONEY + "\\s*)?(" + NUMBER + ")\\s*(?:" + MONEY + ")?\\s*(?:de\\s+|of\\s+)?" + label + "\\b", "di")
const beforeNumber = (label: string) => new RegExp("\\b" + label + "\\b\\s*(?::|=|of|de)?\\s*(?:" + MONEY + "\\s*)?(" + NUMBER + ")(?:\\s*" + MONEY + ")?", "di")
const currencyCodes: Record<string, string> = { "€": "EUR", "$": "USD", "£": "GBP" }

function parseAmount(value: string) {
  const clean = value.replace(/[ '’]/g, "")
  const decimal = /[.,](\d{1,2})$/.exec(clean)
  return decimal
    ? Number(clean.slice(0, decimal.index).replace(/[.,]/g, "") + "." + decimal[1])
    : Number(clean.replace(/[.,]/g, ""))
}

/** Only an unambiguous pair of explicitly labelled amounts starts a direct lookup. */
export function parseQuoteAmounts(message: string): QuoteAmounts | null {
  const text = message.normalize("NFD").replace(/\p{M}/gu, "").replace(/[\u00A0\u202F]/g, " ")
  if (!/\b(?:quote|quotation|devis|order|commande|margin|marge)\b/i.test(text)) return null
  if (text.match(new RegExp(NUMBER, "g"))?.length !== 2 || /\b(?:compare|comparer|forecast|projection|portfolio|portefeuille)\b/i.test(text)) return null
  const candidates = (label: string) => [afterNumber(label), beforeNumber(label)].flatMap((pattern) => {
    const match = pattern.exec(text)
    const position = match?.indices?.[1]?.[0]
    return match && position !== undefined ? [{ position, value: parseAmount(match[1]) }] : []
  })
  const pairs = new Map<string, { amountExclTax: number; directCost: number }>()
  for (const amount of candidates(AMOUNT)) {
    for (const cost of candidates(COST)) {
      if (amount.position === cost.position || !Number.isFinite(amount.value) || amount.value <= 0 || !Number.isFinite(cost.value) || cost.value < 0) continue
      pairs.set(amount.value + ":" + cost.value, { amountExclTax: amount.value, directCost: cost.value })
    }
  }
  if (pairs.size !== 1) return null
  const [pair] = pairs.values()
  const currencies = new Set((text.match(/€|\$|£|\b(?:eur|usd|gbp)\b/gi) ?? []).map((currency) => currencyCodes[currency] ?? currency.toUpperCase()))
  if (currencies.size > 1) return null
  const locale = /\b(?:devis|couts?|marge|commande|hors\s+taxes?)\b/i.test(text) ? "fr" : "en"
  return { ...pair, currency: [...currencies][0], locale }
}
