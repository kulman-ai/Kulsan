// Usage: DATABASE_URL=... npx tsx scripts/seed-kulsan-documents.ts
// Adds to "Atelier Morel" one knowledge card per section of each demo document (scripts/demo-docs/manifest.json, written by
// scripts/demo-docs/generate.py) plus 4 cards quoting verified public sources. Idempotent: a card whose title exists is skipped.
import { readFileSync } from "fs"
import path from "path"
import { and, eq, like } from "drizzle-orm"
import { db } from "../db"
import { companies, knowledgeItems, users } from "../db/schema"

type PersonKey = "leo" | "sophie" | "claire" | "marc" | "nadia"
interface ManifestDoc {
  file: string
  title: string
  type: "pdf" | "xlsx"
  location: "public" | "private"
  visibility: "company" | "department"
  author: PersonKey
  department: string | null
  sections?: { heading: string; page: number; text: string; category: string; kind: string }[]
  sheets?: { name: string; text: string; category: string; kind: string }[]
}

interface CardInput {
  title: string
  content: string
  kind: string
  category: string
  visibility: string
  author: PersonKey
  sourceRef: string
  department: string | null
}

// Public files are served by Next.js; department-only files go through the authenticated route that checks the card.
const documentUrl = (doc: ManifestDoc) => (doc.location === "public" ? `/demo-docs/${doc.file}` : `/api/kulsan/documents/${doc.file}`)

function documentCards(): CardInput[] {
  const manifest: ManifestDoc[] = JSON.parse(readFileSync(path.join(process.cwd(), "scripts", "demo-docs", "manifest.json"), "utf-8"))
  return manifest.flatMap((doc) => {
    const base = { visibility: doc.visibility, author: doc.author, department: doc.department }
    const url = documentUrl(doc)
    return [
      ...(doc.sections ?? []).map((s) => ({ ...base, title: `${doc.title} – ${s.heading}`, content: s.text, kind: s.kind, category: s.category, sourceRef: `${url}#page=${s.page}` })),
      ...(doc.sheets ?? []).map((s) => ({ ...base, title: `${doc.title} – ${s.name}`, content: s.text, kind: s.kind, category: s.category, sourceRef: `${url}#sheet=${encodeURIComponent(s.name)}` })),
    ]
  })
}

// Only facts verified on the official page; quotes are copied from it.
const PUBLIC_SOURCES: { title: string; category: string; url: string; checked: string; facts: string[] }[] = [
  {
    title: "Payment deadlines and late penalties (Service-Public)",
    category: "finance",
    url: "https://entreprendre.service-public.gouv.fr/vosdroits/F23211",
    checked: "07 Aug 2026",
    facts: [
      "« En principe, le délai de paiement est de 30 jours à partir de la réception de la marchandise ».",
      "Dérogation : « de 60 jours à compter de la date d'émission de la facture ».",
      "« Les pénalités de retard ne peuvent pas être inférieures à 3 fois le taux de l'intérêt légal ».",
      "Indemnité forfaitaire de recouvrement de 40 € : due « une seule fois et non à chaque jour de retard ».",
    ],
  },
  {
    title: "VAT on home renovation work (Service-Public)",
    category: "finance",
    url: "https://entreprendre.service-public.gouv.fr/vosdroits/F23568",
    checked: "21 Feb 2026",
    facts: [
      "Logement « achevé depuis plus de 2 ans » : TVA à 10 % pour les travaux d'amélioration, de transformation, d'aménagement et d'entretien, en France métropolitaine.",
      "TVA à 5,5 % pour la rénovation énergétique.",
      "Séjours non résidentiels : TVA à 20 %.",
      "Le client doit « certifier sur le devis ou la facture » ; 2 exemplaires sont conservés « jusqu'au 31 décembre de la 5e année ».",
    ],
  },
  {
    title: "Mandatory invoice mentions (Service-Public)",
    category: "finance",
    url: "https://entreprendre.service-public.gouv.fr/vosdroits/F31808",
    checked: "11 Aug 2026",
    facts: [
      "Mentions obligatoires : date d'émission, numéro unique séquentiel, date de la vente ou de la prestation, identité du vendeur et de l'acheteur, SIREN, description, « taux de TVA applicable », totaux hors taxes et TTC, date de paiement, taux des pénalités de retard, indemnité de 40 €.",
      "Le numéro de TVA n'est pas exigé sur les factures d'un montant inférieur ou égal à 150 € HT.",
      "Nouvelles mentions à partir du 1er septembre 2026 pour les grandes entreprises ; pour les PME, « à partir du 1er septembre 2027 ».",
    ],
  },
  {
    title: "Paid leave: statutory rules (Service-Public)",
    category: "hr",
    url: "https://www.service-public.gouv.fr/particuliers/vosdroits/F2258",
    checked: "30 Apr 2026",
    facts: [
      "« 2,5 jours ouvrables » de congés par mois de travail.",
      "« 30 jours ouvrables (5 semaines) » de congés par an.",
      "Maximum « 24 jours ouvrables de congés consécutifs ».",
      "Congé principal « du 1er mai au 31 octobre ».",
    ],
  },
]

const publicSourceCards = (): CardInput[] =>
  PUBLIC_SOURCES.map((s) => ({
    title: s.title,
    content: [...s.facts, `Source: ${s.url}. Checked on ${s.checked}.`].join("\n"),
    kind: "rule",
    category: s.category,
    visibility: "company",
    author: "nadia",
    sourceRef: s.url,
    department: null,
  }))

async function main() {
  const [company] = await db.select({ id: companies.id }).from(companies).where(eq(companies.name, "Atelier Morel")).limit(1)
  if (!company) throw new Error("Run scripts/seed-kulsan-demo-company.ts first.")
  const people = {} as Record<PersonKey, { id: string; department: string | null }>
  for (const key of ["leo", "sophie", "claire", "marc", "nadia"] as const) {
    const [row] = await db.select({ id: users.id, department: users.department }).from(users).where(and(eq(users.companyId, company.id), like(users.email, `${key}@%`))).limit(1)
    if (!row) throw new Error(`Demo person missing: ${key}.`)
    people[key] = row
  }

  const existing = new Set((await db.select({ title: knowledgeItems.title }).from(knowledgeItems).where(eq(knowledgeItems.companyId, company.id))).map((r) => r.title))
  let added = 0
  let skipped = 0
  for (const card of [...documentCards(), ...publicSourceCards()]) {
    if (existing.has(card.title)) {
      skipped++
      continue
    }
    const author = people[card.author]
    if (card.visibility === "department" && author.department !== card.department) {
      throw new Error(`"${card.title}" is meant for ${card.department} but ${card.author} is in ${author.department ?? "no department"}.`)
    }
    await db.insert(knowledgeItems).values({
      companyId: company.id,
      authorId: author.id,
      title: card.title,
      content: card.content,
      kind: card.kind,
      category: card.category,
      visibility: card.visibility,
      sourceRef: card.sourceRef,
      status: "validated",
      validatedAt: new Date(),
    })
    existing.add(card.title)
    added++
  }
  console.log(`Atelier Morel documents: ${added} card(s) added, ${skipped} already there.`)
  process.exit(0)
}

main().catch((e) => {
  console.error("Documents seed failed:", e instanceof Error ? e.message : e)
  process.exit(1)
})
