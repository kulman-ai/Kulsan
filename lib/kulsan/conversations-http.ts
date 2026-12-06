// Server only: shared plumbing of the conversation and project routes.
import { NextResponse } from "next/server"
import { z } from "zod"
import { ConversationError } from "./conversations"
import { getKulsanContext, type KulsanContext } from "./knowledge"
import { can, type Permission } from "./permissions"

export const uuid = z.string().uuid()

/** Runs a handler with the session's context; the user and company never come from the request. */
export async function withKulsan(handler: (ctx: KulsanContext) => Promise<Response>, permission: Permission = "conversations.create"): Promise<Response> {
  try {
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })
    if (!can(context.ctx, permission)) return NextResponse.json({ code: "forbidden", error: "Your role cannot do this in My Kulsan." }, { status: 403 })
    return await handler(context.ctx)
  } catch (error) {
    if (error instanceof ConversationError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[kulsan] conversations failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "Your conversations are not available right now. Try again in a moment." }, { status: 500 })
  }
}
