// Client-safe constants: imported by the agent (server) and by the knowledge panel (client).
// TODO(lot C, Paul): replace this constant with the real harness rules store.

export const ACTIVE_RULE = {
  key: "min_gross_margin",
  label: "Minimum gross margin",
  value: 35,
  version: 2,
  approvedBy: "Marc Dubois, head of accounting",
  approvedAt: "2026-09-14",
  previous: { value: 30, version: 1 },
}

export const HARNESS_VERSION = `v${ACTIVE_RULE.version}`

export type QuoteVerdict = "admissible" | "needs_exceptional_approval"

export interface QuoteEvaluation {
  amountExclTax: number
  directCost: number
  /** Gross margin in %, rounded to 1 decimal. */
  margin: number
  threshold: number
  verdict: QuoteVerdict
  ruleVersion: number
}

/** RM8: the margin is always computed in code, never by the model. */
export function evaluateQuote(amountExclTax: number, directCost: number): QuoteEvaluation | { error: string } {
  if (!Number.isFinite(amountExclTax) || !Number.isFinite(directCost) || amountExclTax <= 0 || directCost < 0) {
    return { error: "The amount must be above 0 and the direct cost 0 or more." }
  }
  const ratio = ((amountExclTax - directCost) / amountExclTax) * 100
  return {
    amountExclTax,
    directCost,
    margin: Math.round(ratio * 10) / 10,
    threshold: ACTIVE_RULE.value,
    verdict: ratio >= ACTIVE_RULE.value ? "admissible" : "needs_exceptional_approval",
    ruleVersion: ACTIVE_RULE.version,
  }
}
