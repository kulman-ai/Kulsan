"use client"

import { useEffect, useState } from "react"
import type { KulsanRole, Permission } from "@/lib/kulsan/permissions"

export type KulsanAccess =
  | { status: "loading" }
  | { status: "ready"; role: KulsanRole; isPlatformAdmin: boolean; permissions: ReadonlySet<Permission> }
  | { status: "unavailable" }

/** Display only: hides what the member cannot use. Every API route checks the permission again. */
export function useKulsanAccess(): KulsanAccess {
  const [access, setAccess] = useState<KulsanAccess>({ status: "loading" })
  useEffect(() => {
    let cancelled = false
    fetch("/api/kulsan/access", { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .catch(() => null)
      .then((data: { role: KulsanRole; isPlatformAdmin: boolean; permissions: Permission[] } | null) => {
        if (cancelled) return
        setAccess(data ? { status: "ready", role: data.role, isPlatformAdmin: data.isPlatformAdmin, permissions: new Set(data.permissions) } : { status: "unavailable" })
      })
    return () => {
      cancelled = true
    }
  }, [])
  return access
}
