"use client"

import { useEffect, useState } from "react"
import { Scale } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeader, requestJson, StateCard, type Loaded } from "@/components/harness/shared"
import { usePageTitle } from "@/hooks/use-page-title"

interface FinancePolicy {
  company: string
  minimum: number
  target: number
  maximum: number
  version: number
}

export default function CompanyRulesPage() {
  usePageTitle("Company rules")
  const [state, setState] = useState<Loaded<FinancePolicy>>({ status: "loading" })

  useEffect(() => {
    const controller = new AbortController()
    void requestJson<FinancePolicy>("/api/kulsan/rules", { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setState(result.ok ? { status: "ready", data: result.data } : { status: "error", message: result.message })
    })
    return () => controller.abort()
  }, [])

  const policy = state.status === "ready" ? state.data : null

  return (
    <div className="space-y-6">
      <PageHeader title="Company rules" description="Gross margin policy from Odoo" />
      {state.status === "loading" && <StateCard icon={Scale} message="Reading the margin policy from Odoo…" />}
      {state.status === "error" && <StateCard icon={Scale} message={state.message} />}
      {policy && (
        <Card>
          <CardHeader>
            <CardTitle>{policy.company}</CardTitle>
            <p className="text-sm text-muted-foreground">Odoo · Policy version {policy.version}</p>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-3">
              {[
                ["Minimum", policy.minimum],
                ["Target (default)", policy.target],
                ["Maximum", policy.maximum],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-semibold">{value} %</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
