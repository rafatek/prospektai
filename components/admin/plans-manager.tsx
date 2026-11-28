"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Plus,
  Edit2,
  Trash2,
  Loader2,
  Copy,
  CheckCircle2,
  Lock,
  CreditCard,
  Webhook,
  ExternalLink,
} from "lucide-react"
import { toast } from "sonner"
import { getAdminPlans, upsertPlan, deletePlan } from "@/lib/actions/admin"
import {
  PLAN_FEATURES,
  formatPriceBRL,
  type PlanFeatureKey,
  type PlanFeaturesMap,
  type PlanRecord,
} from "@/lib/plans"
import { copyTextWithToast } from "@/lib/instagram-utils"

const EMPTY_FEATURES: PlanFeaturesMap = {
  extractor_maps: true,
  extractor_instagram: false,
  campaigns_instagram: false,
  extractor_cnpj: false,
  agent_atendimento: true,
  agent_prospeccao: false,
  agent_agendamento: false,
  connections_whatsapp: true,
  campaigns_whatsapp: true,
  crm_kanban: true,
}

export function PlansManager({
  onPlansChanged,
}: {
  onPlansChanged?: (plans: PlanRecord[]) => void
}) {
  const [plans, setPlans] = useState<PlanRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const [editingId, setEditingId] = useState<string | undefined>(undefined)
  const [slug, setSlug] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [priceReais, setPriceReais] = useState("97.00")
  const [checkoutUrl, setCheckoutUrl] = useState("")
  const [sortOrder, setSortOrder] = useState(1)
  const [isActive, setIsActive] = useState(true)
  const [features, setFeatures] = useState<PlanFeaturesMap>(EMPTY_FEATURES)

  const loadPlans = useCallback(async () => {
    setLoading(true)
    const { data, error } = await getAdminPlans()
    if (error) {
      toast.error("Erro ao carregar planos: " + error)
    } else {
      setPlans(data)
      onPlansChanged?.(data)
    }
    setLoading(false)
  }, [onPlansChanged])

  useEffect(() => {
    loadPlans()
  }, [loadPlans])

  const openNewPlan = () => {
    setEditingId(undefined)
    setSlug("")
    setName("")
    setDescription("")
    setPriceReais("97.00")
    setCheckoutUrl("")
    setSortOrder(plans.length + 1)
    setIsActive(true)
    setFeatures({ ...EMPTY_FEATURES })
    setIsModalOpen(true)
  }

  const openEditPlan = (plan: PlanRecord) => {
    setEditingId(plan.id)
    setSlug(plan.slug)
    setName(plan.name)
    setDescription(plan.description || "")
    setPriceReais(((plan.price_cents || 0) / 100).toFixed(2))
    setCheckoutUrl(plan.checkout_url || "")
    setSortOrder(plan.sort_order || 0)
    setIsActive(Boolean(plan.is_active))
    const rawFeatures = plan.features || {}
    setFeatures({
      ...EMPTY_FEATURES,
      ...rawFeatures,
      campaigns_instagram:
        rawFeatures.campaigns_instagram !== undefined
          ? Boolean(rawFeatures.campaigns_instagram)
          : Boolean(rawFeatures.extractor_instagram),
      connections_whatsapp:
        rawFeatures.connections_whatsapp !== undefined
          ? Boolean(rawFeatures.connections_whatsapp)
          : true,
    })
    setIsModalOpen(true)
  }

  const toggleFeature = (key: PlanFeatureKey, checked: boolean) => {
    setFeatures((prev) => ({ ...prev, [key]: checked }))
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const normalizedPrice = Math.round(
        (parseFloat(priceReais.replace(",", ".")) || 0) * 100
      )
      const res = await upsertPlan({
        id: editingId,
        slug,
        name,
        description,
        price_cents: normalizedPrice,
        checkout_url: checkoutUrl,
        features,
        is_active: isActive,
        sort_order: sortOrder,
      })

      if (!res.success) {
        toast.error("Erro ao salvar plano: " + res.error)
        return
      }

      toast.success(editingId ? "Plano atualizado!" : "Novo plano criado e pronto para uso!")
      setIsModalOpen(false)
      await loadPlans()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    const res = await deletePlan(id)
    if (!res.success) {
      toast.error("Erro ao excluir plano: " + res.error)
      return
    }
    toast.success("Plano removido.")
    await loadPlans()
  }

  const categories: ("Extratores" | "Instagram" | "Agentes IA" | "Sistema")[] = [
    "Extratores",
    "Instagram",
    "Agentes IA",
    "Sistema",
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold">Planos, Permissões e Links Kiwify</h3>
          <p className="text-sm text-muted-foreground">
            Crie ou edite planos livremente. As permissões e links de upgrade passam a valer imediatamente.
          </p>
        </div>
        <Button onClick={openNewPlan} className="gap-2">
          <Plus className="h-4 w-4" />
          Novo Plano
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      ) : plans.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            Nenhum plano encontrado. Rode a migration SQL e clique em <strong>Novo Plano</strong>.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <Card key={plan.id} className="flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg flex items-center gap-2">
                      {plan.name}
                      <Badge variant={plan.is_active ? "default" : "secondary"}>
                        {plan.is_active ? "Ativo" : "Oculto"}
                      </Badge>
                    </CardTitle>
                    <CardDescription className="mt-1 flex items-center gap-2">
                      <span>Slug n8n:</span>
                      <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-xs text-foreground">
                        {plan.slug}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyTextWithToast(plan.slug, `Slug "${plan.slug}" copiado!`)}
                        className="text-muted-foreground hover:text-foreground"
                        title="Copiar slug"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </CardDescription>
                  </div>
                  <div className="text-right">
                    <span className="text-lg font-bold text-primary">
                      {formatPriceBRL(plan.price_cents)}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">/mês</span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {plan.description && (
                  <p className="text-xs text-muted-foreground">{plan.description}</p>
                )}

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Recursos liberados:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PLAN_FEATURES.map((f) => {
                      const rawValue = plan.features?.[f.key]
                      const enabled =
                        f.key === "campaigns_instagram" && rawValue === undefined
                          ? Boolean(plan.features?.extractor_instagram)
                          : f.key === "connections_whatsapp" && rawValue === undefined
                          ? true
                          : Boolean(rawValue)
                      return (
                        <Badge
                          key={f.key}
                          variant="outline"
                          className={
                            enabled
                              ? "text-[11px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                              : "text-[11px] opacity-55 text-muted-foreground"
                          }
                        >
                          {enabled ? (
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                          ) : (
                            <Lock className="mr-1 h-3 w-3 opacity-70" />
                          )}
                          {f.label}
                        </Badge>
                      )
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/20 p-2.5 text-xs flex items-center justify-between gap-2">
                  <span className="truncate text-muted-foreground flex items-center gap-1.5">
                    <CreditCard className="h-3.5 w-3.5 shrink-0" />
                    {plan.checkout_url || "Link Kiwify não configurado"}
                  </span>
                  {plan.checkout_url && (
                    <a
                      href={plan.checkout_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:underline shrink-0"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openEditPlan(plan)}
                    className="gap-1.5"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                    Editar
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir plano "{plan.name}"?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Usuários vinculados a este slug passarão a usar fallback até você atribuir outro plano.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(plan.id)}
                          className="bg-red-600 hover:bg-red-700 text-white"
                        >
                          Excluir
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Guia rápido para n8n & Kiwify */}
      <Card className="border-indigo-500/20 bg-indigo-500/5">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Webhook className="h-4 w-4 text-indigo-400" />
            Referência para n8n + Kiwify (tabela <code className="font-mono">public.profiles</code>)
          </CardTitle>
          <CardDescription>
            Quando um pagamento for aprovado ou atualizado na Kiwify, configure o nó do Supabase no n8n para atualizar estas colunas em{" "}
            <code className="font-mono">public.profiles</code>:
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-border bg-background/70 p-3 space-y-1">
              <p className="font-semibold text-foreground">Coluna 1: <code className="text-primary">subscription_status</code></p>
              <p className="text-muted-foreground">
                Use <code>"active"</code> quando pagar/renovar, <code>"trialing"</code> para teste, ou <code>"inactive"</code> quando cancelar/estornar.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-background/70 p-3 space-y-1">
              <p className="font-semibold text-foreground">Coluna 2: <code className="text-primary">plan_slug</code></p>
              <p className="text-muted-foreground">
                Slugs cadastrados hoje:{" "}
                {plans.length > 0
                  ? plans.map((p) => `"${p.slug}"`).join(", ")
                  : '"start", "pro"'}
              </p>
            </div>
          </div>
          <pre className="rounded-lg border border-border bg-background p-3 font-mono text-[11px] overflow-x-auto">
{`{
  "subscription_status": "active",
  "plan_slug": "${plans[0]?.slug || "start"}"
}`}
          </pre>
        </CardContent>
      </Card>

      {/* Dialog Criar / Editar Plano */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Plano" : "Criar Novo Plano"}</DialogTitle>
            <DialogDescription>
              Defina o identificador (slug) para o n8n/Kiwify, valor, link de checkout e os módulos liberados.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-5 py-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nome do Plano *</Label>
                <Input
                  required
                  placeholder="Ex: Pro 2"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (!editingId && !slug) {
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9_-]+/g, "-")
                          .replace(/^-+|-+$/g, "")
                      )
                    }
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Slug (para n8n / Kiwify) *</Label>
                <Input
                  required
                  placeholder="Ex: pro2"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Valor Mensal (R$)</Label>
                <Input
                  type="text"
                  placeholder="197.00"
                  value={priceReais}
                  onChange={(e) => setPriceReais(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Ordem de Exibição</Label>
                <Input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                />
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 mt-5">
                <Label className="text-sm">Plano Ativo</Label>
                <Switch checked={isActive} onCheckedChange={setIsActive} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Link de Checkout / Upgrade Kiwify</Label>
              <Input
                placeholder="https://pay.kiwify.com.br/..."
                value={checkoutUrl}
                onChange={(e) => setCheckoutUrl(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Textarea
                rows={2}
                placeholder="Resumo do que o cliente recebe neste plano..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
              <Label className="text-base font-semibold">Módulos e Ferramentas Liberadas</Label>
              {categories.map((cat) => (
                <div key={cat} className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {cat}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {PLAN_FEATURES.filter((f) => f.category === cat).map((f) => (
                      <div
                        key={f.key}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/70 p-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium">{f.label}</p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            {f.description}
                          </p>
                        </div>
                        <Switch
                          checked={Boolean(features[f.key])}
                          onCheckedChange={(checked) => toggleFeature(f.key, checked)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} className="gap-2">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar Plano
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
