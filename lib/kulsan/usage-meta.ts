// Pure module: usage chart types shared by server and client.
export interface UsageDay {
  date: string // YYYY-MM-DD
  tokens: number
  costUsd: number
  calls: number
}
