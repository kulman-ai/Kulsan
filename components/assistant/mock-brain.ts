import { BookOpen, Search, Wrench } from "lucide-react"
import { isFinanceQuestion } from "@/lib/kulsan/finance-intent"
import type { ChartSpec, ReaderDoc, TraceStep } from "@/lib/kulsan/types"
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
    id: "ask-memory",
    name: "Ask the company memory",
    description: "Get an answer built only on validated cards",
    icon: Search,
    placeholder: "Ask a question about how the company works",
  },
]

const ACCOUNTING_METHOD: Source = { id: 1, docId: COMPANY_CARDS.directCost.id, title: "Direct cost calculation method", author: "Accounting", kind: "knowledge" }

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
  charts?: ChartSpec[]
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

/** Picks the documents a message calls for, on top of the answer itself. */
function surface(prompt: string, reply: Reply): Pick<Reply, "docs" | "handover"> {
  const q = normalize(prompt)
  const docs: ReaderDoc[] = [...(reply.docs ?? [])]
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
  if (isFinanceQuestion(input.prompt)) {
    return { text: "Connect Odoo to retrieve company financial data and margin limits. For a specific quote, provide its Odoo reference." }
  }
  const reply = answer(input)
  return { ...reply, ...surface(input.prompt, reply) }
}

function answer({ prompt, skill, attachments, drafting }: Input): Reply {
  const q = prompt.toLowerCase()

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

  const kind = skill === "document-tool" ? "tool" : skill === "share-method" ? "method" : skill ? null : detectKind(prompt)
  if (kind) return { text: ANSWER[kind], newCard: draftCard(prompt, kind, []) }

  if (/direct cost|co[uû]ts? direct|transport/.test(q)) {
    const transport = q.includes("transport")
    return {
      text: `Accounting already validated a method: list every direct cost line by line before adding any margin [1].${transport ? "\n\nOn transport, 2 validated cards disagree: Accounting counts it in the direct cost, Sales bills it apart. I do not choose between them, so I put both side by side in the panel." : ""}`,
      sources: [ACCOUNTING_METHOD],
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
