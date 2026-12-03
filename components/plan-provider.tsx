"use client"

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { supabase } from "@/lib/supabase"
import {
  AppToolRecord,
  AppTutorialRecord,
  DEFAULT_FALLBACK_FEATURES,
  PlanFeatureKey,
  PlanRecord,
  hasPlanFeature,
} from "@/lib/plans"

interface PlanContextValue {
  loading: boolean
  isAdmin: boolean
  realIsAdmin: boolean
  previewPlanSlug: string | null
  setPreviewPlanSlug: (slug: string | null) => void
  planSlug: string
  subscriptionStatus: string | null
  currentPlan: PlanRecord | null
  allPlans: PlanRecord[]
  upgradePlan: PlanRecord | null
  tutorials: Record<string, string>
  tutorialList: AppTutorialRecord[]
  tools: AppToolRecord[]
  hasFeature: (feature: PlanFeatureKey | null | undefined) => boolean
  refresh: () => Promise<void>
}

const DEFAULT_TUTORIALS: Record<string, string> = {
  "/dashboard": "https://youtu.be/MPCgdYWaanY",
  "/leads": "https://youtu.be/8gtc47BCyjo",
  "/crm": "https://youtu.be/MfCrCOlJuPA",
  "/campanhas": "https://youtu.be/AmQAzkE10vs",
  "/conexoes": "https://youtu.be/sJFOEWAbiEY",
  "/agente": "https://youtu.be/UEUf6qbG_p0",
  "/ferramentas": "https://youtu.be/wkH6ubS3cxk",
  "/conta": "https://youtu.be/1AvdUmQET_w",
  "/suporte": "https://youtu.be/lEqpDwwN9i0",
}

const DEFAULT_TOOLS: AppToolRecord[] = [
  {
    id: "default-maps",
    slug: "maps",
    name: "Google Maps Extractor",
    description: "Extração ilimitada de empresas direto do Google Maps.",
    image_url: "/maps.png",
    tag: "BESTSELLER",
    version: "2.0.0",
    download_type: "external",
    file_name: null,
    file_size_bytes: 0,
    external_url: "/downloads/extensao-google-maps-2.0.crx",
    tutorial_youtube_url: "https://youtu.be/geZAy3I2jZs",
    required_feature: "extractor_maps",
    is_active: true,
    sort_order: 1,
  },
  {
    id: "default-instagram",
    slug: "instagram",
    name: "Instagram Hunter",
    description: "Encontre leads qualificados no Instagram automaticamente.",
    image_url: "/instagram.png",
    tag: "POPULAR",
    version: "1.0.0",
    download_type: "external",
    file_name: null,
    file_size_bytes: 0,
    external_url: "/downloads/ProspektIA-Insta.crx",
    tutorial_youtube_url: "https://youtu.be/4f56NtAHLko",
    required_feature: "extractor_instagram",
    is_active: true,
    sort_order: 2,
  },
  {
    id: "default-cnpj",
    slug: "cnpj",
    name: "CNPJ Finder",
    description: "Busca completa de dados corporativos via CNPJ.",
    image_url: "/cnpj.png",
    tag: "NOVO",
    version: "1.0.0",
    download_type: "external",
    file_name: null,
    file_size_bytes: 0,
    external_url: "/downloads/Prospektia-CNPJ-Extrator-Leads.crx",
    tutorial_youtube_url: "https://youtu.be/HxExnT3ooSU",
    required_feature: "extractor_cnpj",
    is_active: true,
    sort_order: 3,
  },
  {
    id: "default-prospektia-insta",
    slug: "prospektia-insta",
    name: "ProspektIA-Insta",
    description:
      "Extração de leads, disparo de mensagens na DM e Stories e comentários automáticos no Instagram.",
    image_url: "/prospektia-insta.jpg",
    tag: "NOVO",
    version: "1.0.0",
    download_type: "external",
    file_name: null,
    file_size_bytes: 0,
    external_url: "/downloads/ProspektIA-Insta.crx",
    tutorial_youtube_url: "https://youtu.be/4f56NtAHLko",
    required_feature: "extractor_instagram",
    is_active: true,
    sort_order: 4,
  },
]

const PREVIEW_STORAGE_KEY = "prospektia_admin_preview_plan"

const PlanContext = createContext<PlanContextValue>({
  loading: true,
  isAdmin: false,
  realIsAdmin: false,
  previewPlanSlug: null,
  setPreviewPlanSlug: () => {},
  planSlug: "start",
  subscriptionStatus: null,
  currentPlan: null,
  allPlans: [],
  upgradePlan: null,
  tutorials: DEFAULT_TUTORIALS,
  tutorialList: [],
  tools: DEFAULT_TOOLS,
  hasFeature: () => true,
  refresh: async () => {},
})

export function PlanProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [previewPlanSlug, setPreviewPlanSlugState] = useState<string | null>(null)
  const [planSlug, setPlanSlug] = useState("start")
  const [subscriptionStatus, setSubscriptionStatus] = useState<string | null>(null)
  const [allPlans, setAllPlans] = useState<PlanRecord[]>([])
  const [tutorialList, setTutorialList] = useState<AppTutorialRecord[]>([])
  const [tools, setTools] = useState<AppToolRecord[]>(DEFAULT_TOOLS)
  const [plansLoadedFromDb, setPlansLoadedFromDb] = useState(false)

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(PREVIEW_STORAGE_KEY)
      if (saved) setPreviewPlanSlugState(saved)
    } catch {
      // ignora em ambiente sem sessionStorage
    }
  }, [])

  const setPreviewPlanSlug = useCallback((slug: string | null) => {
    const normalized = slug ? slug.trim().toLowerCase() : null
    setPreviewPlanSlugState(normalized)
    try {
      if (normalized) {
        sessionStorage.setItem(PREVIEW_STORAGE_KEY, normalized)
      } else {
        sessionStorage.removeItem(PREVIEW_STORAGE_KEY)
      }
    } catch {
      // ignora em ambiente sem sessionStorage
    }
  }, [])

  const refresh = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      let nextIsAdmin = false
      let nextPlanSlug = "start"
      let nextSubStatus: string | null = null

      if (user) {
        // Check emergency support email or profile flags
        if (user.email === "turbodigital.suporte@gmail.com") {
          nextIsAdmin = true
        }

        // First try selecting with plan_slug; fallback cleanly if SQL migration hasn't run yet
        const { data: profileData, error: profileError } = await supabase
          .from("profiles")
          .select("plan_slug, subscription_status, is_admin")
          .eq("id", user.id)
          .single()

        if (!profileError && profileData) {
          nextIsAdmin = nextIsAdmin || Boolean(profileData.is_admin)
          nextPlanSlug = (profileData.plan_slug || "start").trim().toLowerCase()
          nextSubStatus = profileData.subscription_status || null
        } else {
          const { data: legacyProfile } = await supabase
            .from("profiles")
            .select("subscription_status, is_admin")
            .eq("id", user.id)
            .single()

          if (legacyProfile) {
            nextIsAdmin = nextIsAdmin || Boolean(legacyProfile.is_admin)
            nextSubStatus = legacyProfile.subscription_status || null
          }
        }
      }

      setIsAdmin(nextIsAdmin)
      setPlanSlug(nextPlanSlug)
      setSubscriptionStatus(nextSubStatus)

      // Fetch dynamic plans, tutorials, and tools in parallel
      const [plansRes, tutorialsRes, toolsRes] = await Promise.all([
        supabase
          .from("plans")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("app_tutorials")
          .select("*")
          .eq("is_active", true)
          .order("route_key", { ascending: true }),
        supabase
          .from("app_tools")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
      ])

      if (!plansRes.error && Array.isArray(plansRes.data) && plansRes.data.length > 0) {
        setAllPlans(plansRes.data as PlanRecord[])
        setPlansLoadedFromDb(true)
      } else {
        setPlansLoadedFromDb(false)
      }

      if (!tutorialsRes.error && Array.isArray(tutorialsRes.data)) {
        setTutorialList(tutorialsRes.data as AppTutorialRecord[])
      }

      if (!toolsRes.error && Array.isArray(toolsRes.data) && toolsRes.data.length > 0) {
        setTools(toolsRes.data as AppToolRecord[])
      }
    } catch (err) {
      console.error("PlanProvider refresh error:", err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const activePreviewSlug = isAdmin ? previewPlanSlug : null
  const effectiveIsAdmin = isAdmin && !activePreviewSlug
  const effectivePlanSlug = activePreviewSlug || planSlug

  const currentPlan = useMemo(() => {
    if (allPlans.length === 0) return null
    return (
      allPlans.find((p) => p.slug === effectivePlanSlug) ||
      allPlans.find((p) => p.slug === "start") ||
      allPlans[0] ||
      null
    )
  }, [allPlans, effectivePlanSlug])

  const upgradePlan = useMemo(() => {
    if (allPlans.length === 0) return null
    const currentPrice = currentPlan?.price_cents ?? 0
    const higher = allPlans
      .filter((p) => p.slug !== currentPlan?.slug && p.price_cents > currentPrice && p.checkout_url)
      .sort((a, b) => a.price_cents - b.price_cents)

    if (higher.length > 0) return higher[0]

    const fallbackWithUrl = allPlans
      .filter((p) => p.slug !== currentPlan?.slug && p.checkout_url)
      .sort((a, b) => b.sort_order - a.sort_order)

    return fallbackWithUrl[0] || currentPlan || null
  }, [allPlans, currentPlan])

  const tutorials = useMemo(() => {
    const map: Record<string, string> = { ...DEFAULT_TUTORIALS }
    for (const item of tutorialList) {
      if (item.route_key && item.youtube_url) {
        map[item.route_key] = item.youtube_url
      }
    }
    return map
  }, [tutorialList])

  const hasFeature = useCallback(
    (feature: PlanFeatureKey | null | undefined) => {
      if (!feature) return true
      if (effectiveIsAdmin) return true
      // If plans table doesn't exist yet (before migration), allow defaults gracefully
      if (!plansLoadedFromDb || !currentPlan) {
        return DEFAULT_FALLBACK_FEATURES[feature] ?? true
      }
      return hasPlanFeature(currentPlan.features, feature, effectiveIsAdmin)
    },
    [effectiveIsAdmin, plansLoadedFromDb, currentPlan]
  )

  return (
    <PlanContext.Provider
      value={{
        loading,
        isAdmin: effectiveIsAdmin,
        realIsAdmin: isAdmin,
        previewPlanSlug: activePreviewSlug,
        setPreviewPlanSlug,
        planSlug: effectivePlanSlug,
        subscriptionStatus,
        currentPlan,
        allPlans,
        upgradePlan,
        tutorials,
        tutorialList,
        tools,
        hasFeature,
        refresh,
      }}
    >
      {children}
    </PlanContext.Provider>
  )
}

export function usePlan() {
  return useContext(PlanContext)
}
