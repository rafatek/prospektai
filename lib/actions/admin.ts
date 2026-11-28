"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase-server"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import { deleteStoredToolFile, getVpsStorageStats } from "@/lib/vps-storage"
import type {
  AppToolRecord,
  AppTutorialRecord,
  PlanFeaturesMap,
  PlanRecord,
} from "@/lib/plans"

function getSupabaseAdmin() {
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

export async function checkIsAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return false

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("id", user.id)
    .single()

  return !!profile?.is_admin
}

export type AdminUser = {
  id: string
  full_name: string | null
  email: string | null
  whatsapp: string | null
  subscription_status: string | null
  plan_slug: string | null
  updated_at: string | null
  server_id: string | null
  has_whatsapp: boolean
  has_agent: boolean
}

export async function getAdminUsers(): Promise<{ data: AdminUser[] | null; error: string | null }> {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { data: null, error: "Unauthorized" }
  }

  const supabaseAdmin = getSupabaseAdmin()

  const { data: profiles, error: profilesError } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .order("updated_at", { ascending: false })

  if (profilesError) {
    return { data: null, error: profilesError.message }
  }

  const [{ data: wcs }, { data: agents }] = await Promise.all([
    supabaseAdmin.from("whatsapp_connections").select("user_id, status").eq("status", "connected"),
    supabaseAdmin.from("agents_configs").select("user_id, is_active").eq("is_active", true),
  ])

  const wcsSet = new Set(wcs?.map((w) => w.user_id))
  const agentsSet = new Set(agents?.map((a) => a.user_id))

  const adminUsers: AdminUser[] = (profiles || []).map((p: any) => ({
    id: p.id,
    full_name: p.full_name,
    email: p.email,
    whatsapp: p.whatsapp,
    subscription_status: p.subscription_status,
    plan_slug: p.plan_slug || "start",
    updated_at: p.updated_at,
    server_id: p.server_id,
    has_whatsapp: wcsSet.has(p.id),
    has_agent: agentsSet.has(p.id),
  }))

  return { data: adminUsers, error: null }
}

export async function updateUserProfile(userId: string, data: Partial<AdminUser>) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = getSupabaseAdmin()

  const updatePayload: any = {}
  if (data.full_name !== undefined) updatePayload.full_name = data.full_name
  if (data.email !== undefined) updatePayload.email = data.email
  if (data.whatsapp !== undefined) updatePayload.whatsapp = data.whatsapp
  if (data.subscription_status !== undefined) updatePayload.subscription_status = data.subscription_status
  if (data.plan_slug !== undefined) {
    updatePayload.plan_slug = (data.plan_slug || "start").trim().toLowerCase()
  }
  if (data.server_id !== undefined) updatePayload.server_id = data.server_id

  const { error } = await supabaseAdmin.from("profiles").update(updatePayload).eq("id", userId)

  if (error) {
    return { success: false, error: error.message }
  }

  revalidatePath("/admin")
  return { success: true }
}

export async function deleteAdminUser(userId: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = getSupabaseAdmin()

  try {
    const { data: campaigns } = await supabaseAdmin.from("campaigns").select("id").eq("user_id", userId)
    const campaignIds = campaigns?.map((c: any) => c.id) || []

    if (campaignIds.length > 0) {
      await supabaseAdmin.from("campaign_leads").delete().in("campaign_id", campaignIds)
    }

    await supabaseAdmin.from("campaigns").delete().eq("user_id", userId)
    await supabaseAdmin.from("leads").delete().eq("user_id", userId)
    await supabaseAdmin.from("kanban_columns").delete().eq("user_id", userId)
    await supabaseAdmin.from("folders").delete().eq("user_id", userId)
    await supabaseAdmin.from("whatsapp_connections").delete().eq("user_id", userId)
    await supabaseAdmin.from("agents_configs").delete().eq("user_id", userId)
    await supabaseAdmin.from("profiles").delete().eq("id", userId)

    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(userId)

    if (authError) {
      return { success: false, error: authError.message }
    }

    return { success: true }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro inesperado ao deletar dados do usuário" }
  }
}

export async function getUserStats(userId: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = getSupabaseAdmin()

  try {
    const { count: leadsCount } = await supabaseAdmin
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)

    const { count: campaignsCount } = await supabaseAdmin
      .from("campaigns")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)

    let messagesSentCount = 0
    const { data: userCampaigns } = await supabaseAdmin
      .from("campaigns")
      .select("id")
      .eq("user_id", userId)

    const campaignIds = userCampaigns?.map((c: any) => c.id) || []

    if (campaignIds.length > 0) {
      const { count: sentCount } = await supabaseAdmin
        .from("campaign_leads")
        .select("id", { count: "exact", head: true })
        .in("campaign_id", campaignIds)
        .eq("status", "sent")

      messagesSentCount = sentCount || 0
    }

    return {
      success: true,
      stats: {
        leads: leadsCount || 0,
        campaigns: campaignsCount || 0,
        messagesSent: messagesSentCount,
      },
    }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao buscar estatísticas" }
  }
}

export async function getGlobalStats() {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = getSupabaseAdmin()

  try {
    const [
      { count: totalUsers },
      { count: activeUsers },
      { count: totalLeads },
      { count: totalCampaigns },
      { count: totalMessagesSent },
    ] = await Promise.all([
      supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
      supabaseAdmin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("subscription_status", "active"),
      supabaseAdmin.from("leads").select("id", { count: "exact", head: true }),
      supabaseAdmin.from("campaigns").select("id", { count: "exact", head: true }),
      supabaseAdmin
        .from("campaign_leads")
        .select("id", { count: "exact", head: true })
        .eq("status", "sent"),
    ])

    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)

    const { data: recentLeads } = await supabaseAdmin
      .from("leads")
      .select("created_at")
      .gte("created_at", sevenDaysAgo.toISOString())

    const leadsByDate = recentLeads?.reduce((acc: any, lead) => {
      const date = new Date(lead.created_at).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
      })
      acc[date] = (acc[date] || 0) + 1
      return acc
    }, {})

    const leadsChartData = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const dateStr = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
      leadsChartData.push({
        date: dateStr,
        leads: leadsByDate?.[dateStr] || 0,
      })
    }

    return {
      success: true,
      stats: {
        totalUsers: totalUsers || 0,
        activeUsers: activeUsers || 0,
        totalLeads: totalLeads || 0,
        totalCampaigns: totalCampaigns || 0,
        totalMessagesSent: totalMessagesSent || 0,
        leadsChartData,
      },
    }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao buscar estatísticas globais" }
  }
}

export async function syncWhatsAppConnections() {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = getSupabaseAdmin()

  const evoUrl = process.env.NEXT_PUBLIC_EVO_URL
  const evoApiKey = process.env.NEXT_PUBLIC_EVO_API_KEY

  if (!evoUrl || !evoApiKey) {
    return { success: false, error: "Evolution API config is missing" }
  }

  try {
    const { data: connections, error: connError } = await supabaseAdmin
      .from("whatsapp_connections")
      .select("id, instance_name, status")

    if (connError) throw connError

    let disconnectedCount = 0

    for (const conn of connections || []) {
      if (!conn.instance_name) continue

      try {
        const res = await fetch(`${evoUrl}/instance/connectionState/${conn.instance_name}`, {
          headers: {
            apikey: evoApiKey,
          },
          cache: "no-store",
        })

        if (!res.ok) {
          if (conn.status === "connected") {
            await supabaseAdmin
              .from("whatsapp_connections")
              .update({ status: "disconnected" })
              .eq("id", conn.id)
            disconnectedCount++
          }
          continue
        }

        const data = await res.json()
        const state = data?.instance?.state || "close"

        if (state !== "open" && conn.status === "connected") {
          await supabaseAdmin
            .from("whatsapp_connections")
            .update({ status: "disconnected" })
            .eq("id", conn.id)
          disconnectedCount++
        } else if (state === "open" && conn.status !== "connected") {
          await supabaseAdmin
            .from("whatsapp_connections")
            .update({ status: "connected" })
            .eq("id", conn.id)
        }
      } catch (err) {
        console.error(`Error checking instance ${conn.instance_name}:`, err)
      }
    }

    return { success: true, disconnectedCount }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao sincronizar integrações." }
  }
}

export async function createLoginWebhook(data: {
  name: string
  email: string
  whatsapp: string
  plan_slug?: string
}) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const webhookUrl = process.env.N8N_WEBHOOK_CRIAR_LOGIN
  if (!webhookUrl) {
    return { success: false, error: "Webhook URL não configurada no servidor." }
  }

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: data.name,
        email: data.email,
        whatsapp: data.whatsapp,
        plan_slug: (data.plan_slug || "start").trim().toLowerCase(),
        server_id: process.env.NEXT_PUBLIC_SERVER_ID || "app",
      }),
    })

    if (!response.ok) {
      throw new Error(`Erro na requisição: ${response.status}`)
    }

    return { success: true }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao enviar dados para o webhook." }
  }
}

// ============================================================================
// PLANOS & PERMISSÕES
// ============================================================================

export async function getAdminPlans(): Promise<{ data: PlanRecord[]; error: string | null }> {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { data: [], error: "Unauthorized" }

  const supabaseAdmin = getSupabaseAdmin()
  const { data, error } = await supabaseAdmin
    .from("plans")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) return { data: [], error: error.message }
  return { data: (data || []) as PlanRecord[], error: null }
}

export async function upsertPlan(input: {
  id?: string
  slug: string
  name: string
  description: string
  price_cents: number
  checkout_url: string
  features: PlanFeaturesMap
  is_active: boolean
  sort_order: number
}) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized" }

  const cleanSlug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")

  if (!cleanSlug || !input.name.trim()) {
    return { success: false, error: "Slug e Nome do plano são obrigatórios." }
  }

  const supabaseAdmin = getSupabaseAdmin()
  const payload = {
    slug: cleanSlug,
    name: input.name.trim(),
    description: input.description.trim(),
    price_cents: Math.max(0, Math.round(Number(input.price_cents) || 0)),
    checkout_url: input.checkout_url.trim(),
    features: input.features || {},
    is_active: Boolean(input.is_active),
    sort_order: Number(input.sort_order) || 0,
  }

  const query = input.id
    ? supabaseAdmin.from("plans").update(payload).eq("id", input.id).select().single()
    : supabaseAdmin.from("plans").insert(payload).select().single()

  const { data, error } = await query
  if (error) return { success: false, error: error.message }

  revalidatePath("/admin")
  revalidatePath("/conta")
  return { success: true, data: data as PlanRecord }
}

export async function deletePlan(id: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized" }

  const supabaseAdmin = getSupabaseAdmin()
  const { error } = await supabaseAdmin.from("plans").delete().eq("id", id)
  if (error) return { success: false, error: error.message }

  revalidatePath("/admin")
  return { success: true }
}

// ============================================================================
// TUTORIAIS DAS ABAS
// ============================================================================

export async function getAdminTutorials(): Promise<{
  data: AppTutorialRecord[]
  error: string | null
}> {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { data: [], error: "Unauthorized" }

  const supabaseAdmin = getSupabaseAdmin()
  const { data, error } = await supabaseAdmin
    .from("app_tutorials")
    .select("*")
    .order("route_key", { ascending: true })

  if (error) return { data: [], error: error.message }
  return { data: (data || []) as AppTutorialRecord[], error: null }
}

export async function upsertTutorial(input: {
  id?: string
  route_key: string
  label: string
  youtube_url: string
  is_active: boolean
}) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized" }

  const routeKey = input.route_key.trim()
  if (!routeKey || !input.label.trim()) {
    return { success: false, error: "Rota e título são obrigatórios." }
  }

  const supabaseAdmin = getSupabaseAdmin()
  const payload = {
    route_key: routeKey.startsWith("/") ? routeKey : `/${routeKey}`,
    label: input.label.trim(),
    youtube_url: input.youtube_url.trim(),
    is_active: Boolean(input.is_active),
    updated_at: new Date().toISOString(),
  }

  const query = input.id
    ? supabaseAdmin.from("app_tutorials").update(payload).eq("id", input.id).select().single()
    : supabaseAdmin
        .from("app_tutorials")
        .upsert(payload, { onConflict: "route_key" })
        .select()
        .single()

  const { data, error } = await query
  if (error) return { success: false, error: error.message }

  revalidatePath("/admin")
  return { success: true, data: data as AppTutorialRecord }
}

export async function deleteTutorial(id: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized" }

  const supabaseAdmin = getSupabaseAdmin()
  const { error } = await supabaseAdmin.from("app_tutorials").delete().eq("id", id)
  if (error) return { success: false, error: error.message }

  revalidatePath("/admin")
  return { success: true }
}

// ============================================================================
// FERRAMENTAS & ARQUIVOS NA VPS
// ============================================================================

export async function getAdminTools(): Promise<{ data: AppToolRecord[]; error: string | null }> {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { data: [], error: "Unauthorized" }

  const supabaseAdmin = getSupabaseAdmin()
  const { data, error } = await supabaseAdmin
    .from("app_tools")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })

  if (error) return { data: [], error: error.message }
  return { data: (data || []) as AppToolRecord[], error: null }
}

export async function upsertTool(input: {
  id?: string
  slug: string
  name: string
  description: string
  image_url: string
  tag: string
  version: string
  download_type: "vps" | "external"
  file_name: string | null
  file_size_bytes: number
  external_url: string
  tutorial_youtube_url: string
  required_feature: string | null
  is_active: boolean
  sort_order: number
}) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized" }

  const cleanSlug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")

  if (!cleanSlug || !input.name.trim()) {
    return { success: false, error: "Identificador (slug) e Nome da ferramenta são obrigatórios." }
  }

  const supabaseAdmin = getSupabaseAdmin()

  // Se trocou o arquivo VPS da ferramenta, remove o arquivo anterior do disco para não desperdiçar espaço
  if (input.id) {
    const { data: existing } = await supabaseAdmin
      .from("app_tools")
      .select("file_name, download_type")
      .eq("id", input.id)
      .maybeSingle()

    if (
      existing?.file_name &&
      (input.download_type === "external" || existing.file_name !== input.file_name)
    ) {
      await deleteStoredToolFile(existing.file_name)
    }
  }

  const payload = {
    slug: cleanSlug,
    name: input.name.trim(),
    description: input.description.trim(),
    image_url: input.image_url.trim() || "/placeholder.jpg",
    tag: input.tag.trim() || "NOVO",
    version: input.version.trim() || "1.0.0",
    download_type: input.download_type,
    file_name: input.download_type === "vps" ? input.file_name : null,
    file_size_bytes: input.download_type === "vps" ? Number(input.file_size_bytes) || 0 : 0,
    external_url: input.download_type === "external" ? input.external_url.trim() : "",
    tutorial_youtube_url: input.tutorial_youtube_url.trim(),
    required_feature: input.required_feature || null,
    is_active: Boolean(input.is_active),
    sort_order: Number(input.sort_order) || 0,
    updated_at: new Date().toISOString(),
  }

  const query = input.id
    ? supabaseAdmin.from("app_tools").update(payload).eq("id", input.id).select().single()
    : supabaseAdmin.from("app_tools").insert(payload).select().single()

  const { data, error } = await query
  if (error) return { success: false, error: error.message }

  revalidatePath("/admin")
  revalidatePath("/ferramentas")
  return { success: true, data: data as AppToolRecord }
}

export async function deleteTool(id: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized" }

  const supabaseAdmin = getSupabaseAdmin()
  const { data: existing } = await supabaseAdmin
    .from("app_tools")
    .select("file_name")
    .eq("id", id)
    .maybeSingle()

  if (existing?.file_name) {
    await deleteStoredToolFile(existing.file_name)
  }

  const { error } = await supabaseAdmin.from("app_tools").delete().eq("id", id)
  if (error) return { success: false, error: error.message }

  revalidatePath("/admin")
  revalidatePath("/ferramentas")
  return { success: true }
}

export async function getAdminStorageStats() {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized", stats: null }

  const stats = await getVpsStorageStats()
  return { success: true, error: null, stats }
}

export async function deleteVpsOrphanFile(fileName: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) return { success: false, error: "Unauthorized" }

  await deleteStoredToolFile(fileName)
  revalidatePath("/admin")
  return { success: true }
}
