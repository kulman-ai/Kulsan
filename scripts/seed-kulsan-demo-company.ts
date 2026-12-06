// Usage: DATABASE_URL=... KULSAN_DEMO_PASSWORD=... npx tsx scripts/seed-kulsan-demo-company.ts [--stage=start|full]
// Creates the fictive company Atelier Morel, its 4 demo users and their data; start = rule v1 30 % active only, full = v1 archived + v2 35 % active.
import { execFileSync } from "child_process"
import path from "path"
import { and, eq, inArray } from "drizzle-orm"
import { db } from "../db"
import { companies, harnessRules, quotes, roles, userRoles, users } from "../db/schema"
import { hashPassword } from "../lib/auth"
import { legacyRoleFor, type KulsanRole } from "../lib/kulsan/permissions"

const COMPANY = { name: "Atelier Morel", email: "contact@atelier-morel.demo", city: "Lille" }

const PEOPLE: { key: "leo" | "sophie" | "claire" | "marc" | "nadia"; firstName: string; lastName: string; email: string; position: string; department: string; role: KulsanRole }[] = [
  { key: "leo", firstName: "Léo", lastName: "Martin", email: "leo@atelier-morel.demo", position: "Intern", department: "Sales", role: "intern" },
  { key: "sophie", firstName: "Sophie", lastName: "Durand", email: "sophie@atelier-morel.demo", position: "Accountant", department: "Accounting", role: "employee" },
  { key: "claire", firstName: "Claire", lastName: "Petit", email: "claire@atelier-morel.demo", position: "Head of accounting", department: "Accounting", role: "manager" },
  { key: "nadia", firstName: "Nadia", lastName: "Lefèvre", email: "nadia@atelier-morel.demo", position: "Operations and IT lead", department: "Management", role: "company_admin" },
  { key: "marc", firstName: "Marc", lastName: "Morel", email: "marc@atelier-morel.demo", position: "Director", department: "Management", role: "executive" },
]

const QUOTE = { reference: "Q-2026-014", customerName: "Acme", amountExclTax: 1000, directCost: 670 }

function runSeed(script: string, args: string[]) {
  const cli = path.join(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs")
  execFileSync(process.execPath, [cli, path.join("scripts", script), ...args], { stdio: "inherit", env: process.env })
}

async function main() {
  const password = process.env.KULSAN_DEMO_PASSWORD
  if (!password || password.length < 12) {
    console.error("Set KULSAN_DEMO_PASSWORD (12 characters or more) before running this script.")
    process.exit(1)
  }
  const stageArg = process.argv.find((a) => a.startsWith("--stage="))?.split("=")[1] ?? "start"
  if (stageArg !== "start" && stageArg !== "full") {
    console.error("--stage must be start or full.")
    process.exit(1)
  }

  let company = await db.query.companies.findFirst({ where: eq(companies.email, COMPANY.email), columns: { id: true } })
  if (!company) [company] = await db.insert(companies).values(COMPANY).returning({ id: companies.id })
  const companyId = company.id

  const roleRows = await db.select({ id: roles.id, name: roles.name }).from(roles).where(inArray(roles.name, ["intern", "employee", "manager", "executive", "company_admin", "reader", "writer"]))
  const roleId = new Map(roleRows.map((r) => [r.name, r.id]))
  if (!roleId.has("intern")) {
    console.error("The KULSAN roles are missing: apply migration 0031 first.")
    process.exit(1)
  }

  const hashed = await hashPassword(password)
  const ids = {} as Record<(typeof PEOPLE)[number]["key"], string>
  for (const person of PEOPLE) {
    const existing = await db.query.users.findFirst({ where: eq(users.email, person.email), columns: { id: true, companyId: true } })
    if (existing && existing.companyId !== companyId) {
      console.error(`${person.email} already exists in another company: stopping.`)
      process.exit(1)
    }
    const { key, role, ...fields } = person
    const id = existing?.id ?? (await db.insert(users).values({ ...fields, password: hashed, companyId, isActive: true, emailVerified: new Date() }).returning({ id: users.id }))[0].id
    ids[key] = id
    const wanted = [roleId.get(role), roleId.get(legacyRoleFor(role))].filter((r): r is string => Boolean(r))
    await db.insert(userRoles).values(wanted.map((r) => ({ userId: id, roleId: r }))).onConflictDoNothing()
  }

  runSeed("seed-kulsan-demo.ts", [companyId, ids.sophie, ids.claire, ids.marc])

  if (stageArg === "full") {
    runSeed("seed-kulsan-harness.ts", [companyId, ids.claire, ids.claire])
  } else {
    const anyRule = await db.select({ id: harnessRules.id }).from(harnessRules).where(and(eq(harnessRules.companyId, companyId), eq(harnessRules.key, "min_gross_margin"))).limit(1)
    if (anyRule.length === 0) {
      await db.insert(harnessRules).values({
        companyId,
        key: "min_gross_margin",
        label: "Minimum gross margin",
        value: 30,
        version: 1,
        status: "active",
        justification: "Starting rule: 30 % gross margin before exceptional approval.",
        sourceRef: "Demo seed",
        proposedBy: ids.claire,
        approvedBy: ids.marc,
        approvedAt: new Date(),
      })
    }
    const quote = await db.select({ id: quotes.id }).from(quotes).where(and(eq(quotes.companyId, companyId), eq(quotes.reference, QUOTE.reference))).limit(1)
    if (quote.length === 0) await db.insert(quotes).values({ companyId, createdBy: ids.sophie, ...QUOTE })
  }

  console.log(`Atelier Morel ready (stage ${stageArg}), company ${companyId}. Users: ${PEOPLE.map((p) => p.email).join(", ")}.`)
  process.exit(0)
}

main().catch((error) => {
  console.error("Atelier Morel seed failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
