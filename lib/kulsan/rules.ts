// Identifiers for historical rules, retained for previously saved conversations.

export const RULE_KEYS = ["min_gross_margin"] as const
export type RuleKey = (typeof RULE_KEYS)[number]

export const RULE_LABELS: Record<RuleKey, string> = {
  min_gross_margin: "Minimum gross margin",
}
