import { BookOpen, Calculator, Search, Wrench } from "lucide-react"
import type { Attachment, DraftCard, Skill, Source } from "./types"

// Front-only stand-in for askKulsan(message): same output shape (text, sources, harness version).

export const ACTIVE_RULE = { label: "Minimum gross margin", value: 35, version: 2 }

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

const ACCOUNTING_METHOD: Source = { id: 1, title: "Direct cost calculation method", author: "Accounting", kind: "knowledge" }
const MARGIN_RULE: Source = { id: 2, title: `Minimum gross margin ${ACTIVE_RULE.value} %`, author: `Harness v${ACTIVE_RULE.version}`, kind: "rule" }

export interface Reply {
  text: string
  sources?: Source[]
  followUp?: boolean
  /** Creates a new card. */
  newCard?: Omit<DraftCard, "id">
  /** Completes the card currently being drafted. */
  completeCard?: (card: DraftCard) => DraftCard
}

interface Input {
  prompt: string
  skill?: Skill["id"]
  attachments: Attachment[]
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

function checkQuote(prompt: string): Reply {
  const numbers = (prompt.replace(/(\d)[\s,.](?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(",", ".")))
  if (numbers.length < 2) {
    return {
      text: "I need 2 numbers to check a quote: the amount excluding tax and the direct cost. Example: 1000 € excl. tax, 670 € direct cost.",
      followUp: true,
    }
  }
  const [amount, cost] = numbers
  if (amount <= 0 || cost > amount) {
    return { text: "The direct cost is higher than the quote amount, so the margin is negative. Check the 2 numbers and send them again." }
  }
  const margin = Math.round(((amount - cost) / amount) * 1000) / 10
  const ok = margin >= ACTIVE_RULE.value
  return {
    text: ok
      ? `Gross margin: ${margin} %. That is above the ${ACTIVE_RULE.value} % minimum [2], so the quote can go out as is.`
      : `Gross margin: ${margin} %. That is under the ${ACTIVE_RULE.value} % minimum [2], so this quote needs exceptional approval before it goes out.\n\nTo reach ${ACTIVE_RULE.value} %, the direct cost would have to drop to ${Math.floor(amount * (1 - ACTIVE_RULE.value / 100))} €, or the price rise to ${Math.ceil(cost / (1 - ACTIVE_RULE.value / 100))} € excl. tax.`,
    sources: [MARGIN_RULE],
  }
}

export function think({ prompt, skill, attachments, drafting }: Input): Reply {
  const q = prompt.toLowerCase()

  // The previous turn asked a question about the card being drafted: this answer fills it.
  if (drafting?.awaiting && !skill) {
    const label = drafting.awaiting
    return {
      text: "Noted. The card is complete. Read it: it stays private until you share it, and you can still dismiss it.",
      completeCard: (card) => ({
        ...card,
        fields: [...card.fields, { label, value: prompt || "See attached files" }],
        status: "ready",
        awaiting: undefined,
      }),
    }
  }

  if (skill === "check-quote" || /\d.*€|€.*\d/.test(q)) return checkQuote(prompt)

  if (attachments.length > 0 && skill !== "document-tool") {
    const sources = fileSources(attachments, 3)
    const names = attachments.map((a) => a.name).join(", ")
    return {
      text: `I received ${attachments.length === 1 ? "1 file" : `${attachments.length} files`}: ${names}. I drafted a card that points to ${attachments.length === 1 ? "it" : "them"} as the source [3].\n\nWhat should a colleague know before using ${attachments.length === 1 ? "this file" : "these files"}?`,
      sources,
      followUp: true,
      newCard: {
        title: prompt ? prompt.slice(0, 60) : attachments[0].name,
        fields: prompt ? [{ label: "Context", value: prompt }] : [],
        sources,
        status: "drafting",
        awaiting: "Before using it",
      },
    }
  }

  if (skill === "share-method") {
    return {
      text: "Thanks. I put your method in a card.\n\nOne thing makes it reusable: which data does someone need before applying it?",
      followUp: true,
      newCard: { title: "Method", fields: [{ label: "Steps", value: prompt }], sources: [], status: "drafting", awaiting: "Data needed" },
    }
  }

  if (q.includes("improve")) {
    return {
      text:
        "Two colleagues already solved part of this. Accounting computes direct costs line by line [1], and the active rule blocks any quote under a 35 % gross margin [2].\n\nSo your tool could:\n- add a direct cost column per line\n- show the gross margin live and flag it under 35 %\n- send flagged quotes to exceptional approval\n\nExample: a 1,000 € quote with 670 € of direct costs has a 33 % margin. It would now go to approval. I drafted the improvement as a card: nothing changes in your Notion until you decide.",
      sources: [ACCOUNTING_METHOD, MARGIN_RULE],
      newCard: {
        title: "Quote tool: margin control",
        fields: [
          { label: "Change", value: "Direct cost per line, live gross margin, approval below the threshold." },
          { label: "Why", value: "Applies the active margin rule and the accounting cost method." },
          { label: "Owner", value: "You, until someone takes it over." },
        ],
        sources: [ACCOUNTING_METHOD, MARGIN_RULE],
        status: "ready",
      },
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

  const sources = fileSources(attachments, 3)
  return {
    text: "That tool sounds useful well beyond you. I started a card with what you told me.\n\nOne thing the team will need: who can keep this tool running once your internship ends?",
    followUp: true,
    sources: sources.length ? sources : undefined,
    newCard: {
      title: "Notion quote tool",
      fields: [{ label: "What it does", value: prompt || "See attached files" }],
      sources,
      status: "drafting",
      awaiting: "Who maintains it",
    },
  }
}
