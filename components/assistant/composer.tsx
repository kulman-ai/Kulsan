"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowUp, FileText, Plus, Square, Wand2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { SKILLS, formatSize } from "./mock-brain"
import type { Attachment, Skill } from "./types"

export const ACCEPTED_FILES = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,.pptx"

export function Composer({ value, onChange, onSend, onStop, pending, streaming, attachments, onAddFiles, onRemoveAttachment, skill, onSkill, autoFocus, focusToken, placeholder, textOnly = false }: {
  value: string
  onChange: (v: string) => void
  onSend: () => void
  onStop: () => void
  pending: boolean
  streaming: boolean
  attachments: Attachment[]
  onAddFiles: (files: File[]) => void
  onRemoveAttachment: (id: string) => void
  skill: Skill | null
  onSkill: (skill: Skill | null) => void
  autoFocus?: boolean
  /** Changing this number moves focus to the textarea (used by the suggestion chips). */
  focusToken?: number
  placeholder?: string
  textOnly?: boolean
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuIndex, setMenuIndex] = useState(0)

  const slashQuery = !textOnly && value.startsWith("/") && !value.includes(" ") ? value.slice(1).toLowerCase() : null
  const showMenu = !textOnly && (menuOpen || slashQuery !== null)
  const options = slashQuery ? SKILLS.filter((s) => s.name.toLowerCase().includes(slashQuery)) : SKILLS
  const canSend = (value.trim().length > 0 || attachments.length > 0) && !pending && slashQuery === null

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [value])

  useEffect(() => {
    if (!focusToken) return
    const el = inputRef.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [focusToken])

  const pick = (s: Skill) => {
    onSkill(s)
    if (slashQuery !== null) onChange("")
    setMenuOpen(false)
    setMenuIndex(0)
    inputRef.current?.focus()
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (showMenu && options.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMenuIndex((i) => (i + 1) % options.length); return }
      if (e.key === "ArrowUp") { e.preventDefault(); setMenuIndex((i) => (i - 1 + options.length) % options.length); return }
      if (e.key === "Enter") { e.preventDefault(); pick(options[Math.min(menuIndex, options.length - 1)]); return }
    }
    if (e.key === "Escape") {
      if (showMenu) { setMenuOpen(false); if (slashQuery !== null) onChange("") }
      return
    }
    if (e.key === "Backspace" && value === "" && skill) { onSkill(null); return }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      if (canSend) onSend()
    }
  }

  const onPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (textOnly) return
    const files = Array.from(e.clipboardData.files)
    if (files.length > 0) {
      e.preventDefault()
      onAddFiles(files)
    }
  }

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      {showMenu && options.length > 0 && (
        <div
          role="listbox"
          aria-label="Skills"
          className="absolute bottom-full left-0 z-30 mb-2 w-full max-w-sm overflow-hidden rounded-2xl border border-border bg-popover p-1.5 shadow-lg animate-in fade-in slide-in-from-bottom-1 duration-150 motion-reduce:animate-none"
        >
          <p className="px-3 pb-1 pt-1.5 text-xs font-medium text-muted-foreground">Skills</p>
          {options.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="option"
              aria-selected={i === menuIndex}
              onMouseEnter={() => setMenuIndex(i)}
              onClick={() => pick(s)}
              className={cn(
                "flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary",
                i === menuIndex && "bg-muted",
              )}
            >
              <s.icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>
                <span className="block text-sm font-medium">{s.name}</span>
                <span className="block text-xs text-muted-foreground">{s.description}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      <form
        className="rounded-2xl border border-border bg-background shadow-[0_2px_12px_-4px_rgb(0_0_0/0.08)] transition-[border-color,box-shadow] focus-within:border-primary/50 focus-within:shadow-[0_4px_20px_-6px_rgb(0_0_0/0.14)]"
        onSubmit={(e) => {
          e.preventDefault()
          if (canSend) onSend()
        }}
      >
        {(attachments.length > 0 || skill) && (
          <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
            {skill && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary/10 py-1 pl-2 pr-1 text-xs font-medium text-primary">
                <skill.icon className="h-3.5 w-3.5" />
                {skill.name}
                <button type="button" onClick={() => onSkill(null)} className="cursor-pointer rounded p-0.5 hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-primary" aria-label={`Remove skill ${skill.name}`}>
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {attachments.map((a) => (
              <span key={a.id} className="group relative inline-flex items-center gap-2 rounded-xl border border-border bg-muted/40 p-1 pr-2 text-xs animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none">
                {a.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.previewUrl} alt="" className="h-9 w-9 rounded-md object-cover" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-background">
                    <FileText className="h-4 w-4 text-primary" />
                  </span>
                )}
                <span className="flex max-w-40 flex-col">
                  <span className="truncate font-medium">{a.name}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{formatSize(a.size)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(a.id)}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={`Remove ${a.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          ref={inputRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          rows={1}
          maxLength={textOnly ? 2000 : undefined}
          autoFocus={autoFocus}
          placeholder={skill?.placeholder ?? placeholder ?? "Explain how you work, ask a question, or type / for skills"}
          aria-label={textOnly ? "Message Leader assistant" : "Message My Kulsan"}
          className="block max-h-[200px] min-h-14 w-full resize-none overflow-y-auto bg-transparent px-4 pt-3.5 text-[15px] leading-6 outline-none placeholder:text-muted-foreground"
        />

        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          {!textOnly ? <div className="flex items-center gap-1">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ACCEPTED_FILES}
              className="hidden"
              onChange={(e) => {
                onAddFiles(Array.from(e.target.files ?? []))
                e.target.value = ""
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach files (up to 10 files of 10 MB)"
              title="Attach files"
            >
              <Plus className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={cn("h-8 rounded-lg text-muted-foreground hover:text-foreground", showMenu && "bg-muted text-foreground")}
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={showMenu}
              aria-label="Skills"
              title="Skills (type /)"
            >
              <Wand2 className="h-4 w-4" />
              <span className="hidden sm:inline">Skills</span>
            </Button>
          </div> : <div />}
          {streaming ? (
            <Button type="button" size="icon" className="h-8 w-8 rounded-lg" onClick={onStop} aria-label="Stop the answer" title="Stop">
              <Square className="h-3 w-3 fill-current" />
            </Button>
          ) : (
            <Button type="submit" size="icon" className="h-8 w-8 rounded-lg disabled:opacity-40" disabled={!canSend} aria-label="Send" title="Send (Enter)">
              <ArrowUp className="h-4 w-4" strokeWidth={2.5} />
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
