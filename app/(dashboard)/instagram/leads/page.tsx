import { InstagramLeadsPanel } from "@/components/instagram/instagram-leads-panel"
import { PlanGate } from "@/components/plan-gate"

export default function InstagramLeadsPage() {
  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Instagram — Extrações & Leads</h1>
        <p className="text-muted-foreground">
          Monitore suas extrações em tempo real, exporte em CSV ou envie leads para campanhas e CRM.
        </p>
      </div>
      <PlanGate feature="extractor_instagram">
        <InstagramLeadsPanel campaignTargetUrl="/instagram/campanhas" />
      </PlanGate>
    </div>
  )
}
