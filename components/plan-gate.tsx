"use client"

import React from "react"
import Link from "next/link"
import { Lock, Sparkles, ArrowUpRight, Loader2 } from "lucide-react"
import { usePlan } from "@/components/plan-provider"
import { PLAN_FEATURES, PlanFeatureKey, formatPriceBRL } from "@/lib/plans"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

interface PlanGateProps {
  feature: PlanFeatureKey
  children: React.ReactNode
  title?: string
  description?: string
}

export function PlanGate({ feature, children, title, description }: PlanGateProps) {
  const { loading, hasFeature, currentPlan, upgradePlan, allPlans } = usePlan()

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    )
  }

  if (hasFeature(feature)) {
    return <>{children}</>
  }

  const featureMeta = PLAN_FEATURES.find((f) => f.key === feature)
  const targetPlan =
    allPlans.find((p) => Boolean(p.features?.[feature]) && Boolean(p.checkout_url)) ||
    allPlans.find((p) => Boolean(p.features?.[feature])) ||
    upgradePlan

  const checkoutUrl =
    targetPlan?.checkout_url ||
    upgradePlan?.checkout_url ||
    process.env.NEXT_PUBLIC_KIWIFY_CHECKOUT_URL ||
    "/conta"

  const isExternalCheckout = checkoutUrl.startsWith("http")

  return (
    <div className="flex items-center justify-center py-10 px-4">
      <Card className="max-w-lg w-full border-primary/30 bg-gradient-to-b from-card to-primary/5 shadow-2xl">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 border border-primary/30 text-primary">
            <Lock className="h-7 w-7" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <Badge variant="outline" className="border-primary/30 text-primary bg-primary/10">
              Plano Atual: {currentPlan?.name || "Start"}
            </Badge>
            {targetPlan && (
              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                Disponível no {targetPlan.name}
              </Badge>
            )}
          </div>
          <CardTitle className="text-2xl">
            {title || featureMeta?.label || "Recurso exclusivo de planos superiores"}
          </CardTitle>
          <CardDescription className="text-base">
            {description ||
              featureMeta?.description ||
              "Este módulo não está incluso no seu plano atual. Faça o upgrade para liberar o acesso imediatamente."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {targetPlan && (
            <div className="rounded-lg border border-border/60 bg-background/60 p-4 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Plano {targetPlan.name}
                </p>
                {targetPlan.description && (
                  <p className="text-xs text-muted-foreground mt-0.5">{targetPlan.description}</p>
                )}
              </div>
              <div className="text-right shrink-0 ml-3">
                <span className="text-lg font-bold text-foreground">
                  {formatPriceBRL(targetPlan.price_cents)}
                </span>
                <span className="text-xs text-muted-foreground block">/mês</span>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link
              href={checkoutUrl}
              target={isExternalCheckout ? "_blank" : undefined}
              rel={isExternalCheckout ? "noopener noreferrer" : undefined}
              className="flex-1"
            >
              <Button className="w-full gap-2 font-semibold">
                Fazer Upgrade Agora
                <ArrowUpRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/conta">
              <Button variant="outline" className="w-full sm:w-auto">
                Ver Meu Plano
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
