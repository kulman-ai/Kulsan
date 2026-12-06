import { BookOpen, Calculator, Search, Wrench } from "lucide-react"
import { OFFLINE_DEMO_RULE as ACTIVE_RULE } from "@/lib/kulsan/rules"
import type { ReaderDoc, TraceStep } from "@/lib/kulsan/types"
import type { Attachment, DraftCard, DiagnosticDetails, Skill, Source } from "./types"

// Offline fallback for POST /api/kulsan/ask, used only when no AI is wired (RM10: shown as Demo mode).

// RM10: everything below is demo data, flagged as such in the UI.
const known = (id: string, title: string, author: string, team: string, date: string, summary: string): Extract<ReaderDoc, { type: "knowledge" }> => ({
  type: "knowledge",
  id,
  item: { id, title, author, team, validatedAt: date, excerpt: summary, content: summary, kind: "method", sourceRef: null },
})

export const COMPANY_CARDS = {
  directCost: known("kc-direct-cost", "Direct cost calculation method", "Claire Martin", "Accounting", "2026-10-02", "List every direct cost line by line (materials, subcontracting, labour hours × rate) before adding any margin."),
  approval: known("kc-approval", "Quote approval circuit", "Marc Dubois", "Accounting", "2026-09-14", "A quote under the minimum margin goes to the head of accounting, who approves or rejects it within 48 h."),
  transportIn: known("kc-transport-in", "Transport is a direct cost", "Claire Martin", "Accounting", "2026-10-02", "Delivery and travel for a job are counted in its direct cost."),
  transportOut: known("kc-transport-out", "Transport is billed apart", "Julie Bernard", "Sales", "2026-08-21", "Transport is left out of the direct cost and billed as a separate line."),
}

const RULE_DOC_ID = `rule:${ACTIVE_RULE.key}:v${ACTIVE_RULE.version}`
const RULE_DOC: ReaderDoc = {
  type: "rule",
  id: RULE_DOC_ID,
  rule: { label: ACTIVE_RULE.label, value: ACTIVE_RULE.value, unit: "%", version: ACTIVE_RULE.version, approvedBy: ACTIVE_RULE.approvedBy, approvedAt: ACTIVE_RULE.approvedAt, proposedBy: null, justification: "", previous: ACTIVE_RULE.previous },
}

export const SKILLS: Skill[] = [
  {
    id: "document-tool",
    name: "Document a tool",
    description: "Explain a tool you built so someone else can run it",
    icon: Wrench,
    placeholder: "Describe the tool: what it does, where it lives, who uses it",
  },
  {
    id: "share-method",
    name: "Share a method",
    description: "Turn the way you calculate or decide into a card",
    icon: BookOpen,
    placeholder: "Paste or describe your method, step by step",
  },
  {
    id: "check-quote",
    name: "Check a quote",
    description: "Test a quote against the active margin rule",
    icon: Calculator,
    placeholder: "Example: 1000 € excl. tax, 670 € direct cost",
  },
  {
    id: "ask-memory",
    name: "Ask the company memory",
    description: "Get an answer built only on validated cards",
    icon: Search,
    placeholder: "Ask a question about how the company works",
  },
]

const ACCOUNTING_METHOD: Source = { id: 1, docId: COMPANY_CARDS.directCost.id, title: "Direct cost calculation method", author: "Accounting", kind: "knowledge" }
const MARGIN_RULE: Source = { id: 2, docId: RULE_DOC_ID, title: `Minimum gross margin ${ACTIVE_RULE.value} %`, author: `Harness v${ACTIVE_RULE.version}`, kind: "rule" }

export interface Reply {
  text: string
  sources?: Source[]
  followUp?: boolean
  diagnostic?: DiagnosticDetails
  /** Proposes a new card in the panel; only the author's Validate click shares it (RM1). */
  newCard?: Omit<DraftCard, "id">
  /** Id of newCard when it already exists in the company memory. */
  newCardId?: string
  /** Adds details to the most recent card still to review (`drafting`). */
  completeCard?: (card: DraftCard) => DraftCard
  /** What the agents did, from the server; the local demo has none. */
  trace?: TraceStep[]
  /** Documents the reader can open for this answer. */
  docs?: ReaderDoc[]
  /** Tool of the answer that only its author knows how to run. */
  handover?: string
}

interface Input {
  prompt: string
  skill?: Skill["id"]
  attachments: Attachment[]
  /** Most recent card still to review. */
  drafting?: DraftCard
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export { formatSize }

function fileSources(attachments: Attachment[], startId: number): Source[] {
  return attachments.map((a, i) => ({ id: startId + i, title: a.name, author: formatSize(a.size), kind: "file" as const }))
}

// ─── Detection heuristics (replaced by the LLM once it is wired) ───────────────

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9'%€\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()

type Kind = "rule" | "tool" | "method" | "workaround" | "figure"

const TOOL_WORDS = "tool|template|sheet|spreadsheet|script|workflow|checklist|dashboard|automation|macro|form|database|outil|tableur|modele"
const METHOD_WORDS = "method|process|procedure|routine|methode|processus"
const APPS = ["Notion", "Excel", "Google Sheets", "Airtable", "Odoo", "Zapier", "Trello", "HubSpot"]

const REASONS: Record<Kind | "file", string> = {
  rule: "You described a rule your colleagues follow.",
  tool: "You described a tool your colleagues could reuse.",
  method: "You explained how you do something, step by step.",
  workaround: "You described a workaround others will run into too.",
  figure: "You shared a figure the team relies on.",
  file: "You shared a file your colleagues could use.",
}

/** Detects, from a natural message, know-how worth proposing as a card. */
function detectKind(raw: string): Kind | null {
  const q = normalize(raw)
  if (raw.trim().endsWith("?")) return null
  if (/\b(workaround|trick|hack|work around|bypass|astuce|contournement)\b/.test(q)) return "workaround"
  if (/\b(our|the|a|notre|la) (rule|policy|regle|politique)\b|\b(must|have to|has to|needs? (approval|to be|sign)|is not allowed|never|always need|requires?|doit|il faut|jamais)\b/.test(q)) return "rule"
  const tellsHow = /\b(i|we) (built|made|created|wrote|set up|designed|developed|automated|use|always|usually|start|list|compute|calculate|check)\b|\bj'ai (cree|fait|construit|monte|automatise)\b|\b(je|on) (calcule|utilise|liste|fais)\b/.test(q)
  if (tellsHow && new RegExp(`\\b(${TOOL_WORDS})s?\\b`).test(q)) return "tool"
  if (new RegExp(`\\b(my|our|mon|ma|notre) [\\w\\s-]{0,30}?\\b(${METHOD_WORDS})\\b|\\bthe way (i|we)\\b|\\bstep by step\\b|\\bto price\\b|\\bline by line\\b`).test(q)) return "method"
  if (new RegExp(`\\b(my|our|mon|ma|notre) [\\w\\s-]{0,30}?\\b(${TOOL_WORDS})s?\\b`).test(q)) return "tool"
  if (/\d+(?:[.,]\d+)?\s?(%|€|k€|days?|hours?|weeks?|jours?|heures?)(\s|$)/.test(q)) return "figure"
  if (tellsHow) return "method"
  return null
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

function draftTitle(prompt: string, kind: Kind): string {
  const sentence = prompt.trim().replace(/[.!]+$/, "")
  if (kind === "rule") return clip(capitalize(sentence.replace(/^(our|the) (rule|policy) (is )?(that )?/i, "")))
  if (kind === "figure" || kind === "workaround") return clip(capitalize(sentence))
  const app = APPS.find((a) => new RegExp(`\\b${a}\\b`, "i").test(prompt))
  const noun = prompt.match(new RegExp(`\\b(?:a|an|my|our|the)\\s+((?:[\\w-]+\\s+){0,2}?)(${TOOL_WORDS}|${METHOD_WORDS})s?\\b`, "i"))
  const base = noun ? capitalize(`${noun[1]}${noun[2]}`.trim()) : kind === "tool" ? "Tool" : "Method"
  return app && !base.toLowerCase().includes(app.toLowerCase()) ? `${base} in ${app}` : base
}

function draftCard(prompt: string, kind: Kind, sources: Source[]): Omit<DraftCard, "id"> {
  const app = APPS.find((a) => new RegExp(`\\b${a}\\b`, "i").test(prompt))
  const value = prompt || "See attached files"
  const fields = {
    tool: [{ label: "What it does", value }, ...(app ? [{ label: "Where it lives", value: app }] : []), { label: "Owner", value: "You, until someone takes it over." }],
    method: [{ label: "Steps", value }],
    workaround: [{ label: "Problem and workaround", value }],
    rule: [{ label: "Rule", value }, { label: "Applies to", value: "Everyone in the company, once validated." }],
    figure: [{ label: "Figure", value }],
  }[kind]
  return { title: draftTitle(prompt, kind), fields, sources, status: "proposed", reason: REASONS[kind] }
}

const ANSWER: Record<Kind, string> = {
  tool: "That tool sounds useful well beyond you. A colleague who takes it over will need to know what it does, where it lives and who maintains it.",
  method: "That is a method your colleagues could reuse as is, instead of rebuilding it from scratch.",
  workaround: "Workarounds like this get lost fast, and the next person hits the same problem.",
  rule: "Noted. Rules like this are exactly what new colleagues miss in their first weeks.",
  figure: "Noted. Figures like this are what people look for when they prepare a quote or a plan.",
}

// ─── Answers ───────────────────────────────────────────────────────────────────

function parseQuote(prompt: string): { amount: number; cost: number } | null {
  const numbers = (prompt.replace(/(\d)[\s,.](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")))
  return numbers.length < 2 ? null : { amount: numbers[0], cost: numbers[1] }
}

/** Margin is always computed here, never written by the model. */
function quoteCheck(amount: number, cost: number) {
  const ratio = (amount - cost) / amount
  const margin = Math.round(ratio * 1000) / 10
  const admissible = ratio * 100 >= ACTIVE_RULE.value
  const sheet: ReaderDoc = {
    type: "sheet",
    id: `quote:${amount}-${cost}`,
    title: "Quote check",
    subtitle: "Margin computed here, not by the model",
    fields: [
      { label: "Amount excl. tax", value: `${amount} €` },
      { label: "Direct cost", value: `${cost} €` },
      { label: "Gross margin", value: `${margin} %` },
      { label: "Threshold", value: `${ACTIVE_RULE.value} %` },
      { label: "Verdict", value: admissible ? "Admissible" : "Needs exceptional approval" },
    ],
  }
  return { margin, admissible, sheet }
}

function checkQuote(prompt: string): Reply {
  const parsed = parseQuote(prompt)
  if (!parsed) {
    return {
      text: "I need 2 numbers to check a quote: the amount excluding tax and the direct cost. Example: 1000 € excl. tax, 670 € direct cost.",
      followUp: true,
    }
  }
  const { amount, cost } = parsed
  if (amount <= 0 || cost > amount) {
    return { text: "The direct cost is higher than the quote amount, so the margin is negative. Check the 2 numbers and send them again." }
  }
  const check = quoteCheck(amount, cost)
  const { margin } = check
  return {
    text: check.admissible
      ? `Gross margin: ${margin} %. That is above the ${ACTIVE_RULE.value} % minimum [2], so the quote can go out as is.`
      : `Gross margin: ${margin} %. That is under the ${ACTIVE_RULE.value} % minimum [2], so this quote needs exceptional approval before it goes out.\n\nTo reach ${ACTIVE_RULE.value} %, the direct cost would have to drop to ${Math.floor(amount * (1 - ACTIVE_RULE.value / 100))} €, or the price rise to ${Math.ceil(cost / (1 - ACTIVE_RULE.value / 100))} € excl. tax.`,
    sources: [MARGIN_RULE],
    docs: [check.sheet],
  }
}

/** Picks the documents a message calls for, on top of the answer itself. */
function surface(prompt: string, reply: Reply): Pick<Reply, "docs" | "handover"> {
  const q = normalize(prompt)
  const docs: ReaderDoc[] = [...(reply.docs ?? [])]
  if (/\b(margin|marge|approval|approve|approbation|validation|rule|regle)s?\b/.test(q) || docs.some((d) => d.type === "sheet")) docs.push(RULE_DOC)
  if (/\b(direct cost|cout direct|couts directs|cost calculation|price a job)s?\b/.test(q)) docs.push(COMPANY_CARDS.directCost)
  if (/\b(approval|approve|approbation|exceptional|exceptionnelle|director|directeur)\b/.test(q)) docs.push(COMPANY_CARDS.approval)
  if (/\b(transport|delivery|livraison|travel|deplacement)s?\b/.test(q)) {
    docs.push({ type: "contradiction", id: "contra-transport", topic: "Is transport part of the direct cost?", sides: [COMPANY_CARDS.transportIn.item, COMPANY_CARDS.transportOut.item] })
  }
  const soleOwner = /\bonly (i|me)\b|\bnobody else\b|\bje suis (le|la) seul|\bseul a (savoir|connaitre)/.test(q)
  const builtTool = new RegExp(`\\b(i|we) (built|made|created|set up|maintain)\\b|\\bj'ai (cree|fait|construit|monte)\\b|\\bmy [\\w\\s-]{0,30}?\\b(${TOOL_WORDS})s?\\b`).test(q)
  const handover = soleOwner || (builtTool && new RegExp(`\\b(${TOOL_WORDS})s?\\b`).test(q)) ? (reply.newCard?.title ?? draftTitle(prompt, "tool")) : undefined
  return { docs: [...new Map(docs.map((d) => [d.id, d])).values()], handover }
}

export function think(input: Input): Reply {
  const reply = answer(input)
  return { ...reply, ...surface(input.prompt, reply) }
}

function answer({ prompt, skill, attachments, drafting }: Input): Reply {
  const q = prompt.toLowerCase()

  if (skill === "check-quote" || /\d.*€|€.*\d/.test(q)) return checkQuote(prompt)

  if (attachments.length > 0) {
    const sources = fileSources(attachments, 3)
    const names = attachments.map((a) => a.name).join(", ")
    const kind = skill === "share-method" ? "method" : skill === "document-tool" ? "tool" : (detectKind(prompt) ?? "tool")
    const card = draftCard(prompt, kind, sources)
    return {
      text: `I received ${attachments.length === 1 ? "1 file" : `${attachments.length} files`}: ${names} [3]. What should a colleague know before using ${attachments.length === 1 ? "it" : "them"}?`,
      sources,
      followUp: true,
      newCard: { ...card, title: prompt ? card.title : attachments[0].name, reason: REASONS.file },
    }
  }

  if (q.includes("improve")) {
    return {
      text: "Two colleagues already solved part of this. Accounting computes direct costs line by line [1], and the active rule blocks any quote under a 35 % gross margin [2].\n\nSo your tool could:\n- add a direct cost column per line\n- show the gross margin live and flag it under 35 %\n- send flagged quotes to exceptional approval\n\nExample: a 1,000 € quote with 670 € of direct costs has a 33 % margin. It would now go to approval. Nothing changes in your Notion until you decide.",
      sources: [ACCOUNTING_METHOD, MARGIN_RULE],
      docs: [COMPANY_CARDS.directCost],
      newCard: {
        title: "Quote tool: margin control",
        fields: [
          { label: "Change", value: "Direct cost per line, live gross margin, approval below the threshold." },
          { label: "Why", value: "Applies the active margin rule and the accounting cost method." },
          { label: "Owner", value: "You, until someone takes it over." },
        ],
        sources: [ACCOUNTING_METHOD, MARGIN_RULE],
        status: "proposed",
        reason: "This improvement builds on a rule and a method already in the company memory.",
      },
    }
  }

  const kind = skill === "document-tool" ? "tool" : skill === "share-method" ? "method" : skill ? null : detectKind(prompt)
  if (kind) {
    const aboutMargin = /margin|marge/i.test(prompt)
    const sources = aboutMargin ? [MARGIN_RULE] : []
    const note = aboutMargin ? `\n\nFor reference, the active rule asks for a gross margin of at least ${ACTIVE_RULE.value} % on every quote [2].` : ""
    return { text: ANSWER[kind] + note, sources: aboutMargin ? sources : undefined, newCard: draftCard(prompt, kind, sources) }
  }

  if (/direct cost|co[uû]ts? direct|transport/.test(q)) {
    const transport = q.includes("transport")
    return {
      text: `Accounting already validated a method: list every direct cost line by line before adding any margin [1].${transport ? "\n\nOn transport, 2 validated cards disagree: Accounting counts it in the direct cost, Sales bills it apart. I do not choose between them, so I put both side by side in the panel." : ""}`,
      sources: [ACCOUNTING_METHOD],
    }
  }

  if (q.includes("margin") || q.includes("rule")) {
    return {
      text: "Quotes need a gross margin of at least 35 % [2]. Below that, they go to exceptional approval.\n\nThis is version 2 of the rule: it replaced 30 % once the head of accounting approved it.",
      sources: [MARGIN_RULE],
    }
  }

  if (skill === "ask-memory") {
    return {
      text: "The company memory has no validated card on this yet, so I would be guessing. Who on your team would know? I can ask them to share it.",
      followUp: true,
    }
  }

  // Extra details right after a proposal belong to that card, still unvalidated.
  if (drafting && prompt && !prompt.trim().endsWith("?")) {
    return {
      text: "Noted. I added this to the card, it is still waiting for your review.",
      completeCard: (card) => ({ ...card, fields: [...card.fields, { label: "Details", value: prompt }] }),
    }
  }

  return {
    text: "I do not have a validated card on this yet. Tell me about a tool you built, a method you follow, a rule or a workaround, and I will propose it as a card your team can reuse.",
    followUp: true,
  }
}
