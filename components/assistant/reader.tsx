"use client"

import { useId, useState } from "react"
import { Check, Download, ExternalLink, Pencil, Sparkles, Users, X } from "lucide-react"
import { formatDate } from "@/components/harness/shared"
import { Button } from "@/components/ui/button"
import { CATEGORY_LABELS, VISIBILITY_LABELS, parseLocalDocument, type KnowledgeCategory, type KnowledgeVisibility } from "@/lib/kulsan/knowledge-meta"
import type { KnownItem, ReaderDoc, RuleDoc } from "@/lib/kulsan/types"
import { cn } from "@/lib/utils"
import { KIND_LABELS } from "./api"
import type { CardField, DraftCard } from "./types"

const PDF_URL = /^https:\/\/\S+\.pdf(?:[?#]\S*)?$/i
const MAX_DIFF_WORDS = 400

/** Card text of a spreadsheet: free lines, then rows written "a | b | c" (first row = header). */
function SheetTable({ text, sheet }: { text: string; sheet: string | null }) {
  const intro: string[] = []
  const rows: string[][] = []
  for (const line of text.split("\n")) {
    if (line.includes(" | ")) rows.push(line.split(" | "))
    else if (rows.length === 0 && line.trim()) intro.push(line)
  }
  const [head, ...body] = rows
  return (
    <div className="space-y-2">
      {sheet && <p className="text-xs font-medium text-muted-foreground">Sheet: {sheet}</p>}
      {intro.length > 0 && <p className="whitespace-pre-wrap text-sm leading-6">{intro.join("\n")}</p>}
      {head && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-max text-left text-xs">
            <thead className="bg-muted/60">
              <tr>{head.map((h, i) => <th key={i} scope="col" className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-border">
              {body.map((row, r) => (
                <tr key={r}>{row.map((cell, c) => <td key={c} className="px-2 py-1.5 align-top">{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function sheetName(fragment: string) {
  const raw = /(?:^|&)sheet=([^&]+)/.exec(fragment)?.[1]
  if (!raw) return null
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm leading-6">{children}</dd>
    </div>
  )
}

/** Indexes of the words of `a` that have no counterpart in `b` (longest common subsequence). */
function changedWords(a: string[], b: string[]): Set<number> {
  const changed = new Set<number>()
  if (a.length > MAX_DIFF_WORDS || b.length > MAX_DIFF_WORDS) return changed
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1])
    }
  }
  let i = 0
  let j = 0
  while (i < a.length) {
    if (j < b.length && a[i] === b[j]) {
      i++
      j++
    } else if (j < b.length && table[i][j + 1] >= table[i + 1][j]) j++
    else changed.add(i++)
  }
  return changed
}

const words = (text: string) => text.split(/\s+/).filter(Boolean)

function KnowledgeView({ item, diffAgainst }: { item: KnownItem; diffAgainst?: KnownItem }) {
  const content = item.content ?? item.excerpt
  const meta = [
    item.category && (CATEGORY_LABELS[item.category as KnowledgeCategory] ?? item.category),
    item.visibility && (VISIBILITY_LABELS[item.visibility as KnowledgeVisibility] ?? item.visibility),
    item.version !== undefined && `Version ${item.version}`,
    KIND_LABELS[item.kind],
  ].filter(Boolean)
  const changed = diffAgainst ? changedWords(words(content), words(diffAgainst.content ?? diffAgainst.excerpt)) : null
  const local = parseLocalDocument(item.sourceRef)
  const asSheet = local?.type === "xlsx" && !diffAgainst
  return (
    <div className="space-y-3">
      <h3 className="text-base font-semibold leading-snug">{item.title}</h3>
      {meta.length > 0 && (
        <p className="flex flex-wrap gap-1.5">
          {meta.map((m) => (
            <span key={String(m)} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{m}</span>
          ))}
        </p>
      )}
      <p className="text-xs leading-5 text-muted-foreground">
        {[item.author, item.team].filter(Boolean).join(" · ")}
        {item.validatedAt && <> · <time dateTime={item.validatedAt}>{formatDate(item.validatedAt)}</time></>}
      </p>
      {asSheet && local ? (
        <SheetTable text={content} sheet={sheetName(local.fragment)} />
      ) : (
        <p className="whitespace-pre-wrap text-sm leading-6">
          {changed
            ? words(content).map((w, i) => (
                <span key={i}>
                  {changed.has(i) ? <mark className="rounded bg-orange-200/70 px-0.5 text-inherit dark:bg-orange-500/30">{w}</mark> : w}{" "}
                </span>
              ))
            : content}
        </p>
      )}
      {item.sourceRef &&
        (asSheet && local ? (
          <a href={local.url} download className="inline-flex items-center gap-1 text-xs font-medium text-foreground/80 hover:text-foreground">
            Download Excel file <Download className="h-3 w-3" aria-hidden />
          </a>
        ) : PDF_URL.test(item.sourceRef) || local?.type === "pdf" ? (
          <div className="space-y-1.5">
            <iframe src={item.sourceRef} title={`${item.title}, PDF`} className="h-96 w-full rounded-lg border border-border" />
            <a href={local?.url ?? item.sourceRef} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-foreground/80 hover:text-foreground">
              Open the PDF <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </div>
        ) : /^https:\/\/\S+$/.test(item.sourceRef) ? (
          <a href={item.sourceRef} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 break-all text-xs font-medium text-foreground/80 hover:text-foreground">
            Source: {item.sourceRef} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
          </a>
        ) : (
          <p className="text-xs text-muted-foreground">Source: {item.sourceRef}</p>
        ))}
    </div>
  )
}

function RuleView({ rule }: { rule: RuleDoc }) {
  return (
    <div className="space-y-3">
      <h3 className="text-base font-semibold leading-snug">
        {rule.label} {rule.value} {rule.unit} <span className="font-mono text-xs font-medium text-muted-foreground">· v{rule.version}</span>
      </h3>
      <dl className="space-y-3">
        {rule.approvedBy && <Field label="Approved by">{rule.approvedBy}{rule.approvedAt && <> on <time dateTime={rule.approvedAt}>{formatDate(rule.approvedAt)}</time></>}</Field>}
        {rule.proposedBy && <Field label="Proposed by">{rule.proposedBy}</Field>}
        {rule.justification && <Field label="Justification"><span className="whitespace-pre-wrap">{rule.justification}</span></Field>}
        {rule.previous && <Field label="Previous version">{rule.previous.value} {rule.unit} (v{rule.previous.version})</Field>}
      </dl>
    </div>
  )
}

function DocView({ doc }: { doc: ReaderDoc }) {
  switch (doc.type) {
    case "knowledge":
      return <KnowledgeView item={doc.item} />
    case "rule":
      return <RuleView rule={doc.rule} />
    case "sheet":
      return (
        <div className="space-y-3">
          <h3 className="text-base font-semibold leading-snug">{doc.title}</h3>
          {doc.subtitle && <p className="text-xs text-muted-foreground">{doc.subtitle}</p>}
          <dl className="divide-y divide-border rounded-xl border border-border">
            {doc.fields.map((f) => (
              <div key={f.label} className="flex items-baseline justify-between gap-3 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className="min-w-0 break-words text-right text-sm font-medium">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )
    case "contradiction":
      return (
        <div className="space-y-3">
          <h3 className="text-base font-semibold leading-snug">{doc.topic}</h3>
          <p className="text-xs leading-5 text-muted-foreground">The two cards disagree. Differences are highlighted. My Kulsan does not choose: ask the owners to agree.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {doc.sides.map((side, i) => (
              <div key={side.id} className="rounded-xl border border-border bg-muted/30 p-3">
                <KnowledgeView item={side} diffAgainst={doc.sides[1 - i]} />
              </div>
            ))}
          </div>
        </div>
      )
  }
}

const inputClass =
  "w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"

function CardEditor({ card, onSave, onCancel }: {
  card: DraftCard
  onSave: (patch: { title: string; fields: CardField[] }) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(card.title)
  const [fields, setFields] = useState(card.fields)
  const id = useId()
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        onSave({ title: title.trim() || card.title, fields: fields.filter((f) => f.value.trim()) })
      }}
    >
      <div>
        <label htmlFor={`${id}-title`} className="text-xs font-medium text-muted-foreground">Title</label>
        <input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} className={cn(inputClass, "mt-1 font-semibold")} autoFocus />
      </div>
      {fields.map((f, i) => (
        <div key={i}>
          <label htmlFor={`${id}-${i}`} className="text-xs font-medium text-muted-foreground">{f.label}</label>
          <textarea
            id={`${id}-${i}`}
            value={f.value}
            rows={Math.min(Math.max(Math.ceil(f.value.length / 40), 2), 8)}
            onChange={(e) => setFields((prev) => prev.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
            className={cn(inputClass, "mt-1 resize-y leading-6")}
          />
        </div>
      ))}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" variant="outline">Save changes</Button>
      </div>
    </form>
  )
}

export function StatusPill({ shared }: { shared: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
        shared ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300" : "bg-primary/10 text-primary",
      )}
    >
      {shared ? <Users className="h-3 w-3 shrink-0" /> : <Sparkles className="h-3 w-3 shrink-0" />}
      <span className="truncate">{shared ? "Shared with your company" : "My Kulsan suggests sharing this"}</span>
    </span>
  )
}

function ProposalView({ card, startEditing, onValidate, onIgnore, onEdit }: {
  card: DraftCard
  startEditing: boolean
  onValidate: () => void
  onIgnore: () => void
  onEdit: (patch: { title: string; fields: CardField[] }) => void
}) {
  const [editing, setEditing] = useState(startEditing)
  const proposed = card.status === "proposed"
  return (
    <div>
      <StatusPill shared={!proposed} />
      {editing ? (
        <CardEditor
          card={card}
          onCancel={() => setEditing(false)}
          onSave={(patch) => {
            onEdit(patch)
            setEditing(false)
          }}
        />
      ) : (
        <>
          <h3 className="mt-3 text-base font-semibold leading-snug">{card.title}</h3>
          {proposed && card.reason && (
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              <span className="font-medium text-foreground/80">Why: </span>
              {card.reason}
            </p>
          )}
          <dl className="mt-3 space-y-3">
            {card.fields.map((f, i) => (
              <Field key={i} label={f.label}><span className="whitespace-pre-wrap">{f.value}</span></Field>
            ))}
          </dl>
        </>
      )}
      {!proposed ? (
        <p className="mt-4 flex items-start gap-2 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
          Your colleagues can now find this card in the company memory, with your name as the author.
        </p>
      ) : (
        !editing && (
          <div className="mt-4 flex gap-2 border-t border-border pt-3">
            <Button size="sm" className="flex-1" onClick={onValidate}>
              <Check className="h-4 w-4" />
              Validate
            </Button>
            <Button size="sm" variant="outline" onClick={() => setEditing(true)} aria-label={`Edit the card ${card.title}`} title="Edit before validating">
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
            <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-foreground" onClick={onIgnore} aria-label={`Ignore the card ${card.title}`} title="Ignore: nothing is shared">
              <X className="h-4 w-4" />
              Ignore
            </Button>
          </div>
        )
      )}
    </div>
  )
}

/** Right panel: one document at a time, or one memory proposal to edit. Nothing else lives here. */
export function ReaderPanel({ doc, card, startEditing, onClose, onValidate, onIgnore, onEdit }: {
  doc: ReaderDoc | null
  card: DraftCard | null
  startEditing: boolean
  onClose: () => void
  onValidate: (id: string) => void
  onIgnore: (id: string) => void
  onEdit: (id: string, patch: { title: string; fields: CardField[] }) => void
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
        <h2 className="text-sm font-medium text-muted-foreground">{card ? "Memory proposal" : "Document"}</h2>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" onClick={onClose} aria-label="Close the document">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {card ? (
          <ProposalView
            key={card.id}
            card={card}
            startEditing={startEditing}
            onValidate={() => onValidate(card.id)}
            onIgnore={() => onIgnore(card.id)}
            onEdit={(patch) => onEdit(card.id, patch)}
          />
        ) : (
          doc && <DocView key={doc.id} doc={doc} />
        )}
      </div>
    </div>
  )
}
