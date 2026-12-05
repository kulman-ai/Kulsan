// Client-safe: pure margin maths (RM8) and rule labels. The real rules live in harness_rules (lib/kulsan/harness.ts).

export const RULE_KEYS = ["min_gross_margin"] as const
export type RuleKey = (typeof RULE_KEYS)[number]

export const RULE_LABELS: Record<RuleKey, string> = {
  min_gross_margin: "Minimum gross margin",
}

/**
 * OFFLINE DEMO ONLY: read by the local mock chat when there is no database (NEOSAAS offline mode).
 * The server agent and the quote check never use it: they read the active rule from harness_rules.
 */
export const OFFLINE_DEMO_RULE = {
  key: "min_gross_margin",
  label: "Minimum gross margin",
  value: 35,
  version: 2,
  approvedBy: "Marc Dubois, head of accounting (offline demo)",
  approvedAt: "2026-09-14",
  previous: { value: 30, version: 1 } as { value: number; version: number } | null,
}

export type QuoteVerdict = "admissible" | "needs_exceptional_approval" | "no_rule"

export interface ActiveThreshold {
  value: number
  version: number
}

export interface MarginEvaluation {
  amountExclTax: number
  directCost: number
  /** Gross margin in %, rounded to 1 decimal. */
  margin: number
  /** Active threshold in %, null when no rule is active. */
  threshold: number | null
  ruleVersion: number | null
  verdict: QuoteVerdict
}

/** RM8: the margin is always computed in code, never by the model. A null rule gives "no_rule", never a guessed threshold. */
export function evaluateMargin(amountExclTax: number, directCost: number, rule: ActiveThreshold | null): MarginEvaluation | { error: string } {
  if (!Number.isFinite(amountExclTax) || !Number.isFinite(directCost) || amountExclTax <= 0 || directCost < 0) {
    return { error: "The amount must be above 0 and the direct cost 0 or more." }
  }
  const ratio = ((amountExclTax - directCost) / amountExclTax) * 100
  // Rounded to 6 decimals so float noise never flips a margin sitting exactly on the threshold.
  const exact = Math.round(ratio * 1e6) / 1e6
  return {
    amountExclTax,
    directCost,
    margin: Math.round(ratio * 10) / 10,
    threshold: rule?.value ?? null,
    ruleVersion: rule?.version ?? null,
    verdict: !rule ? "no_rule" : exact >= rule.value ? "admissible" : "needs_exceptional_approval",
  }
}

export const VERDICT_LABELS: Record<QuoteVerdict, string> = {
  admissible: "Admissible",
  needs_exceptional_approval: "Needs exceptional approval",
  no_rule: "No active rule yet",
}
