"use client"

import { useState } from "react"
import { Folder, FolderPlus, MessageSquare, MoreHorizontal, Search, SquarePen } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import type { ConversationSummary, ProjectSummary } from "@/lib/kulsan/types"

const inputClass =
  "w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-sm outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"

type Editing = { kind: "conversation" | "project" | "new-project"; id: string; value: string } | null

export function ConversationList({ conversations, projects, activeId, search, onSearch, loading, onNew, onOpen, onRename, onDelete, onMove, onCreateProject, onRenameProject, onDeleteProject }: {
  conversations: ConversationSummary[]
  projects: ProjectSummary[]
  activeId: string | null
  search: string
  onSearch: (q: string) => void
  loading: boolean
  onNew: () => void
  onOpen: (id: string) => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  onMove: (id: string, projectId: string | null) => void
  onCreateProject: (name: string) => void
  onRenameProject: (id: string, name: string) => void
  onDeleteProject: (id: string) => void
}) {
  const [editing, setEditing] = useState<Editing>(null)
  const searching = search.trim().length > 0

  const commit = () => {
    if (!editing) return
    const value = editing.value.trim()
    if (value) {
      if (editing.kind === "conversation") onRename(editing.id, value)
      else if (editing.kind === "project") onRenameProject(editing.id, value)
      else onCreateProject(value)
    }
    setEditing(null)
  }

  const editor = (placeholder: string) => (
    <input
      value={editing?.value ?? ""}
      onChange={(e) => setEditing((prev) => (prev ? { ...prev, value: e.target.value } : prev))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit()
        if (e.key === "Escape") setEditing(null)
      }}
      placeholder={placeholder}
      maxLength={120}
      className={inputClass}
      autoFocus
    />
  )

  const row = (c: ConversationSummary) =>
    editing?.kind === "conversation" && editing.id === c.id ? (
      <li key={c.id} className="px-1 py-0.5">{editor("Conversation title")}</li>
    ) : (
      <li key={c.id} className={cn("group flex items-center rounded-lg", c.id === activeId ? "bg-primary/10" : "hover:bg-muted")}>
        <button
          type="button"
          onClick={() => onOpen(c.id)}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-primary"
          aria-current={c.id === activeId ? "true" : undefined}
        >
          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{c.title}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="mr-1 h-7 w-7 shrink-0 text-muted-foreground" aria-label={`Actions for ${c.title}`}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setEditing({ kind: "conversation", id: c.id, value: c.title })}>Rename</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Move to project</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {projects.map((p) => (
                  <DropdownMenuItem key={p.id} disabled={p.id === c.projectId} onSelect={() => onMove(c.id, p.id)}>{p.name}</DropdownMenuItem>
                ))}
                {projects.length > 0 && c.projectId && <DropdownMenuSeparator />}
                {c.projectId && <DropdownMenuItem onSelect={() => onMove(c.id, null)}>Remove from project</DropdownMenuItem>}
                {projects.length === 0 && <DropdownMenuItem disabled>No project yet</DropdownMenuItem>}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => window.confirm(`Delete "${c.title}"? This cannot be undone.`) && onDelete(c.id)}>Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </li>
    )

  const loose = conversations.filter((c) => !c.projectId || !projects.some((p) => p.id === c.projectId))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 p-3">
        <Button onClick={onNew} variant="outline" className="w-full justify-start gap-2">
          <SquarePen className="h-4 w-4" />
          New conversation
        </Button>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Search conversations" aria-label="Search conversations" className={cn(inputClass, "pl-8")} />
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-2 pb-4">
        {!searching && (
          <section aria-label="Projects">
            <div className="flex items-center justify-between px-2.5 pb-1">
              <h2 className="text-xs font-medium text-muted-foreground">Projects</h2>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground" onClick={() => setEditing({ kind: "new-project", id: "", value: "" })} aria-label="New project">
                <FolderPlus className="h-3.5 w-3.5" />
              </Button>
            </div>
            {editing?.kind === "new-project" && <div className="px-1 pb-1">{editor("Project name")}</div>}
            {projects.length === 0 && editing?.kind !== "new-project" && <p className="px-2.5 text-xs text-muted-foreground">Group related conversations in a project.</p>}
            <ul className="space-y-1">
              {projects.map((p) => (
                <li key={p.id}>
                  {editing?.kind === "project" && editing.id === p.id ? (
                    <div className="px-1 py-0.5">{editor("Project name")}</div>
                  ) : (
                    <div className="group flex items-center">
                      <span className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-sm font-medium">
                        <Folder className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="truncate">{p.name}</span>
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="mr-1 h-7 w-7 shrink-0 text-muted-foreground" aria-label={`Actions for project ${p.name}`}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => setEditing({ kind: "project", id: p.id, value: p.name })}>Rename</DropdownMenuItem>
                          <DropdownMenuItem variant="destructive" onSelect={() => window.confirm(`Delete the project "${p.name}"? Its conversations are kept.`) && onDeleteProject(p.id)}>Delete project</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                  <ul className="ml-3 space-y-0.5 border-l border-border pl-1.5">
                    {conversations.filter((c) => c.projectId === p.id).map(row)}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-label="Conversations">
          <h2 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{searching ? "Results" : "Conversations"}</h2>
          {loading && conversations.length === 0 ? (
            <p className="px-2.5 text-xs text-muted-foreground">Loading...</p>
          ) : (searching ? conversations : loose).length === 0 ? (
            <p className="px-2.5 text-xs text-muted-foreground">{searching ? "No conversation matches your search." : "Your conversations will appear here."}</p>
          ) : (
            <ul className="space-y-0.5">{(searching ? conversations : loose).map(row)}</ul>
          )}
        </section>
      </div>
    </div>
  )
}

