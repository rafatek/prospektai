import { Suspense } from "react"
import { Loader2 } from "lucide-react"
import { InstagramCampaignsPanel } from "@/components/instagram/instagram-campaigns-panel"
import { PlanGate } from "@/components/plan-gate"

export default function InstagramCampanhasPage() {
  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Instagram — Campanhas</h1>
        <p className="text-muted-foreground">
          Gerencie suas campanhas de prospecção no Direct com engajamento humanizado.
        </p>
      </div>
      <PlanGate feature="campaigns_instagram">
        <Suspense
          fallback={
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
          }
        >
          <InstagramCampaignsPanel />
        </Suspense>
      </PlanGate>
    </div>
  )
}
