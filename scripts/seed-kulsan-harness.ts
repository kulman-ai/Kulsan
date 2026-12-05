// Usage: DATABASE_URL=... npx tsx scripts/seed-kulsan-harness.ts <companyId> <authorUserId> <approverUserId>
// Inserts fictive harness data for one company: min_gross_margin v1 30 % (archived), v2 35 % (active), and the test quote Q-2026-014.
// Idempotent and insert-only: skips rows that already exist, never updates or deletes anything.
import { and, eq, inArray } from "drizzle-orm"
import { db } from "../db"
import { harnessRules, quotes, users } from "../db/schema"

const KEY = "min_gross_margin"
const LABEL = "Minimum gross margin"

const RULES = [
  {
    version: 1,
    value: 30,
    status: "archived" as const,
    justification: "Starting rule: 30 % gross margin before exceptional approval.",
    createdAt: "2026-09-01T09:00:00Z",
    approvedAt: "2026-09-01T14:00:00Z",
    archivedAt: "2026-09-14T10:00:00Z",
  },
  {
    version: 2,
    value: 35,
    status: "active" as const,
    justification: "Raw material prices went up: the minimum margin moves to 35 %.",
    createdAt: "2026-09-12T09:00:00Z",
    approvedAt: "2026-09-14T10:00:00Z",
    archivedAt: null,
  },
]

const QUOTE = { reference: "Q-2026-014", customerName: "Acme", amountExclTax: 1000, directCost: 670 }

async function main() {
  const [companyId, authorId, approverId] = process.argv.slice(2)
  if (!companyId || !authorId || !approverId) {
    console.error("Usage: npx tsx scripts/seed-kulsan-harness.ts <companyId> <authorUserId> <approverUserId>")
    process.exit(1)
  }

  const people = await db.select({ id: users.id, companyId: users.companyId }).from(users).where(inArray(users.id, [authorId, approverId]))
  const ids = new Set(people.filter((p) => p.companyId === companyId).map((p) => p.id))
  if (!ids.has(authorId) || !ids.has(approverId)) {
    console.error("The author and the approver must be existing users of this company.")
    process.exit(1)
  }

  let inserted = 0
  for (const rule of RULES) {
    const existing = await db
      .select({ id: harnessRules.id })
      .from(harnessRules)
      .where(and(eq(harnessRules.companyId, companyId), eq(harnessRules.key, KEY), eq(harnessRules.version, rule.version)))
      .limit(1)
    if (existing.length > 0) continue
    if (rule.status === "active") {
      const active = await db
        .select({ id: harnessRules.id })
        .from(harnessRules)
        .where(and(eq(harnessRules.companyId, companyId), eq(harnessRules.key, KEY), eq(harnessRules.status, "active")))
        .limit(1)
      if (active.length > 0) {
        console.log(`Skipped v${rule.version}: another ${KEY} rule is already active.`)
        continue
      }
    }
    await db.insert(harnessRules).values({
      companyId,
      key: KEY,
      label: LABEL,
      value: rule.value,
      version: rule.version,
      status: rule.status,
      justification: rule.justification,
      sourceRef: "Demo seed",
      proposedBy: authorId,
      approvedBy: approverId,
      createdAt: new Date(rule.createdAt),
      approvedAt: new Date(rule.approvedAt),
      archivedAt: rule.archivedAt ? new Date(rule.archivedAt) : null,
    })
    inserted += 1
  }

  const quote = await db
    .select({ id: quotes.id })
    .from(quotes)
    .where(and(eq(quotes.companyId, companyId), eq(quotes.reference, QUOTE.reference)))
    .limit(1)
  if (quote.length === 0) {
    await db.insert(quotes).values({ companyId, createdBy: authorId, ...QUOTE })
    inserted += 1
  }

  console.log(`Kulsan harness seed: ${inserted} row(s) inserted out of ${RULES.length + 1}.`)
  process.exit(0)
}

main().catch((error) => {
  console.error("Kulsan harness seed failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
