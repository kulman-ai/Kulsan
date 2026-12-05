import { redirect } from "next/navigation"

export default function LeaderPage() {
  redirect("/dashboard/assistant?mode=leader")
}
