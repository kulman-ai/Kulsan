"use client"

import { FolderOpen } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { usePageTitle } from "@/hooks/use-page-title"

export default function DocumentPage() {
  usePageTitle("Document")

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold tracking-tight">Document</h1>
      <Card>
        <CardContent className="flex flex-col items-center gap-3 px-6 py-16 text-center">
          <div className="rounded-full bg-muted p-3 text-muted-foreground">
            <FolderOpen className="size-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="font-semibold">No documents yet</h2>
            <p className="text-sm text-muted-foreground">Linked documents will appear here.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
