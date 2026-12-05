import { canApproveRules } from "@/lib/kulsan/harness"
import { getKulsanContext } from "@/lib/kulsan/knowledge"
import AssistantChat from "./chat"

export default async function AssistantPage({ searchParams }: {
  searchParams: Promise<{ mode?: string | string[] }>
}) {
  const { mode } = await searchParams
  let canUseLeader = false
  try {
    const context = await getKulsanContext()
    if (context.ok) canUseLeader = await canApproveRules(context.ctx)
  } catch {
    // The standard chat can still show its own error or offline fallback.
  }
  return <AssistantChat canUseLeader={canUseLeader} requestedLeader={mode === "leader"} />
}
