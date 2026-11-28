import { InstagramConnectionPanel } from "@/components/instagram/instagram-connection-panel"
import { PlanGate } from "@/components/plan-gate"

export default function InstagramConexoesPage() {
  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Instagram — Conexão</h1>
        <p className="text-muted-foreground">
          Gere sua API Key, baixe a extensão Chrome e acompanhe o status da conta sincronizada.
        </p>
      </div>
      <PlanGate feature="extractor_instagram">
        <InstagramConnectionPanel />
      </PlanGate>
    </div>
  )
}
