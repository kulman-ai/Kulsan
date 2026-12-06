import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { validateDatabaseUrl } from "@/db"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import { KULSAN_ROLES, type KulsanRole } from "@/lib/kulsan/permissions"
import { inviteMember, TeamError } from "@/lib/kulsan/team"

// reader/writer are still sent by the NeoSaaS company management page.
const LEGACY_ROLES: Record<string, KulsanRole> = { reader: "employee", writer: "company_admin" }

const optionalText = (max: number) => z.string().trim().max(max).optional().nullable()

const bodySchema = z.object({
  email: z.string().trim().email().max(254),
  role: z.enum([...KULSAN_ROLES, "reader", "writer"]),
  firstName: optionalText(80),
  lastName: optionalText(80),
  jobTitle: optionalText(120),
  department: optionalText(120),
})

/** The target company always comes from the session, never from the body. */
export async function POST(request: NextRequest) {
  try {
    validateDatabaseUrl()
    const context = await getKulsanContext()
    if (!context.ok) return NextResponse.json({ code: context.code, error: context.error }, { status: context.status })

    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: "A valid email and a role are required." }, { status: 400 })
    const { role, ...rest } = parsed.data
    const kulsanRole = LEGACY_ROLES[role] ?? (role as KulsanRole)

    const { invitation, emailSent } = await inviteMember(context.ctx, { ...rest, role: kulsanRole }, request.nextUrl.origin)
    return NextResponse.json({
      invitation,
      emailSent,
      message: emailSent ? "Invitation sent successfully" : "Invitation created, but the email could not be sent. Resend it later.",
    })
  } catch (error) {
    if (error instanceof TeamError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error("[users] invite failed:", error instanceof Error ? error.message : "unknown")
    return NextResponse.json({ error: "An error occurred while inviting the user" }, { status: 500 })
  }
}
