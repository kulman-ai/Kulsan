// Pure module: activity journal types shared by server and client.

export const ACTIVITY_TYPES = ["kulsan.access", "kulsan.agent", "kulsan.knowledge", "kulsan.rule"] as const
export type ActivityType = (typeof ACTIVITY_TYPES)[number]

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  "kulsan.access": "People & permissions",
  "kulsan.agent": "Agents",
  "kulsan.knowledge": "Company memory",
  "kulsan.rule": "Company rules",
}

export const ACTIVITY_PAGE_SIZE = 20

export interface ActivityEntry {
  id: string
  type: string
  message: string
  actor: string
  createdAt: string
}

export interface ActivityPage {
  entries: ActivityEntry[]
  total: number
  page: number
  pageSize: number
  members: { id: string; name: string }[]
}
