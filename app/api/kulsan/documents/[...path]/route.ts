import { readFile } from "node:fs/promises"
import path from "node:path"
import { NextResponse, type NextRequest } from "next/server"
import { canReadDocument, getKulsanContext } from "@/lib/kulsan/knowledge"

// Department-only demo documents live in private-docs/ (never in public/) and are served only to people who may see a card citing them.
const FILE_NAME = /^[a-z0-9][a-z0-9-]*\.(pdf|xlsx)$/
const CONTENT_TYPES = { pdf: "application/pdf", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" } as const
const notFound = () => NextResponse.json({ error: "This document does not exist or you cannot see it." }, { status: 404 })

export async function GET(request: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params
  const name = segments.length === 1 ? segments[0] : ""
  const match = FILE_NAME.exec(name)
  if (!match) return notFound()
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!(await canReadDocument(context.ctx, `/api/kulsan/documents/${name}`))) return notFound()
    const type = match[1] as keyof typeof CONTENT_TYPES
    const file = await readFile(path.join(process.cwd(), "private-docs", name))
    const asAttachment = type === "xlsx" || request.nextUrl.searchParams.get("download") === "1"
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": CONTENT_TYPES[type],
        "Content-Disposition": `${asAttachment ? "attachment" : "inline"}; filename="${name}"`,
        "Cache-Control": "private, no-store",
      },
    })
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return notFound()
    console.error("[kulsan] document download failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "The document could not be loaded. Try again in a moment." }, { status: 500 })
  }
}
