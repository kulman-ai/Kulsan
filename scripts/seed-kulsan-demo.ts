// Usage: DATABASE_URL=... npx tsx scripts/seed-kulsan-demo.ts <companyId> [authorUserId ...]
// Inserts fictive validated knowledge items for one company (authors: given users, else the company's first users).
// Idempotent: skips any title that already exists for that company. Never updates or deletes anything.
import { and, asc, eq, inArray } from "drizzle-orm"
import { db } from "../db"
import { knowledgeItems, users } from "../db/schema"

const ITEMS = [
  {
    title: "Direct cost calculation method",
    kind: "method",
    content: "List every direct cost line by line before adding any margin: materials, subcontracting, and labour as hours × hourly rate. Add the lines up to get the direct cost of the job.",
    sourceRef: "Accounting handbook",
    validatedAt: "2026-10-02",
    author: 0,
  },
  {
    title: "Quote approval circuit",
    kind: "rule",
    content: "A quote under the minimum gross margin goes to the head of accounting, who approves or rejects it within 48 h. Send the quote with its direct cost breakdown.",
    sourceRef: "Accounting handbook",
    validatedAt: "2026-09-14",
    author: 1,
  },
  {
    title: "Transport is a direct cost",
    kind: "rule",
    content: "Delivery and travel for a job are counted in its direct cost.",
    sourceRef: "Accounting handbook",
    validatedAt: "2026-10-02",
    author: 0,
  },
  {
    title: "Transport is billed apart",
    kind: "rule",
    content: "Transport is left out of the direct cost and billed to the client as a separate quote line.",
    sourceRef: "Sales playbook",
    validatedAt: "2026-08-21",
    author: 2,
  },
] as const

async function main() {
  const [companyId, ...authorArgs] = process.argv.slice(2)
  if (!companyId) {
    console.error("Usage: npx tsx scripts/seed-kulsan-demo.ts <companyId> [authorUserId ...]")
    process.exit(1)
  }

  const authors = authorArgs.length
    ? await db.select({ id: users.id, companyId: users.companyId }).from(users).where(inArray(users.id, authorArgs))
    : await db.select({ id: users.id, companyId: users.companyId }).from(users).where(eq(users.companyId, companyId)).orderBy(asc(users.createdAt)).limit(3)

  const valid = authors.filter((a) => a.companyId === companyId)
  if (valid.length === 0 || valid.length < authorArgs.length) {
    console.error("No usable author: every author must be an existing user of this company.")
    process.exit(1)
  }

  let inserted = 0
  for (const item of ITEMS) {
    const existing = await db
      .select({ id: knowledgeItems.id })
      .from(knowledgeItems)
      .where(and(eq(knowledgeItems.companyId, companyId), eq(knowledgeItems.title, item.title)))
      .limit(1)
    if (existing.length > 0) continue
    const validatedAt = new Date(item.validatedAt)
    await db.insert(knowledgeItems).values({
      companyId,
      authorId: valid[item.author % valid.length].id,
      title: item.title,
      content: item.content,
      kind: item.kind,
      sourceRef: item.sourceRef,
      reason: "Demo seed",
      status: "validated",
      createdAt: validatedAt,
      updatedAt: validatedAt,
      validatedAt,
    })
    inserted += 1
  }

  console.log(`Kulsan demo seed: ${inserted} item(s) inserted, ${ITEMS.length - inserted} already present.`)
  process.exit(0)
}

main().catch((error) => {
  console.error("Kulsan demo seed failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
