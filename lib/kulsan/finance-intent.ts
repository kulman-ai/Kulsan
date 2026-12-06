/** Detects explicit finance requests even when model-based routing is unavailable. */
export function isFinanceQuestion(raw: string): boolean {
  const text = raw.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  return /[€$£]|\b(?:devis|quotes?|marges?|margins?|factur\w*|invoic\w*|encours|impaye\w*|overdue|unpaid|receivables?|bilan|finance\w*|financie\w*|tre[sz]orerie|cash ?flow|revenues?|turnover|chiffre d[\x27’]affaires|rentabilite|profit\w*|couts?|costs?|pricing|prix|budgets?|seuils?|remises?|discounts?|amounts? owed|montants? dus|bon de commande)\b/.test(text)
}
