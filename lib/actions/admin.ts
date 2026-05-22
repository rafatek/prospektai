"use server"

import { createClient } from "@/lib/supabase-server"
import { createClient as createSupabaseClient } from '@supabase/supabase-js'

export async function checkIsAdmin() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .single()

  return !!profile?.is_admin
}

export type AdminUser = {
  id: string
  full_name: string | null
  email: string | null
  whatsapp: string | null
  subscription_status: string | null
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

  const supabaseAdmin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  // 1. Fetch all profiles using Admin Client to bypass RLS
  const { data: profiles, error: profilesError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .order('updated_at', { ascending: false })

  if (profilesError) {
    return { data: null, error: profilesError.message }
  }

  // 2. Fetch whatsapp connections and agents to map statuses
  const { data: wcs } = await supabaseAdmin
    .from('whatsapp_connections')
    .select('user_id, status')
    .eq('status', 'connected')

  const { data: agents } = await supabaseAdmin
    .from('agents_configs')
    .select('user_id, is_active')
    .eq('is_active', true)

  const wcsSet = new Set(wcs?.map(w => w.user_id))
  const agentsSet = new Set(agents?.map(a => a.user_id))

  const adminUsers: AdminUser[] = (profiles || []).map((p: any) => ({
    id: p.id,
    full_name: p.full_name,
    email: p.email,
    whatsapp: p.whatsapp,
    subscription_status: p.subscription_status,
    updated_at: p.updated_at,
    server_id: p.server_id,
    has_whatsapp: wcsSet.has(p.id),
    has_agent: agentsSet.has(p.id)
  }))

  return { data: adminUsers, error: null }
}

export async function updateUserProfile(userId: string, data: Partial<AdminUser>) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const updatePayload: any = {}
  if (data.full_name !== undefined) updatePayload.full_name = data.full_name
  if (data.email !== undefined) updatePayload.email = data.email
  if (data.whatsapp !== undefined) updatePayload.whatsapp = data.whatsapp
  if (data.subscription_status !== undefined) updatePayload.subscription_status = data.subscription_status
  if (data.server_id !== undefined) updatePayload.server_id = data.server_id

  const { error } = await supabaseAdmin
    .from('profiles')
    .update(updatePayload)
    .eq('id', userId)

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true }
}

export async function getUserStats(userId: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    // 1. Contar Leads
    const { count: leadsCount } = await supabaseAdmin
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)

    // 2. Contar Campanhas
    const { count: campaignsCount } = await supabaseAdmin
      .from('campaigns')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)

    // 3. Contar Disparos (Mensagens enviadas)
    let messagesSentCount = 0
    const { data: userCampaigns } = await supabaseAdmin
      .from('campaigns')
      .select('id')
      .eq('user_id', userId)

    const campaignIds = userCampaigns?.map((c: any) => c.id) || []

    if (campaignIds.length > 0) {
      const { count: sentCount } = await supabaseAdmin
        .from('campaign_leads')
        .select('id', { count: 'exact', head: true })
        .in('campaign_id', campaignIds)
        .eq('status', 'sent')
      
      messagesSentCount = sentCount || 0
    }

    return {
      success: true,
      stats: {
        leads: leadsCount || 0,
        campaigns: campaignsCount || 0,
        messagesSent: messagesSentCount
      }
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

  const supabaseAdmin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    // Total Users
    const { count: totalUsers } = await supabaseAdmin
      .from('profiles')
      .select('id', { count: 'exact', head: true })

    // Active Users
    const { count: activeUsers } = await supabaseAdmin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('subscription_status', 'active')

    // Total Leads
    const { count: totalLeads } = await supabaseAdmin
      .from('leads')
      .select('id', { count: 'exact', head: true })

    // Total Campaigns
    const { count: totalCampaigns } = await supabaseAdmin
      .from('campaigns')
      .select('id', { count: 'exact', head: true })

    // Total Messages Sent
    const { count: totalMessagesSent } = await supabaseAdmin
      .from('campaign_leads')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')

    // Últimos 7 dias de leads para o gráfico
    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    const { data: recentLeads } = await supabaseAdmin
      .from('leads')
      .select('created_at')
      .gte('created_at', sevenDaysAgo.toISOString())

    // Agrupar leads por dia
    const leadsByDate = recentLeads?.reduce((acc: any, lead) => {
      const date = new Date(lead.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      acc[date] = (acc[date] || 0) + 1
      return acc
    }, {})

    // Garantir que os 7 dias existam no array, mesmo com 0
    const leadsChartData = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const dateStr = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      leadsChartData.push({
        date: dateStr,
        leads: leadsByDate?.[dateStr] || 0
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
        leadsChartData
      }
    }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao buscar estatísticas globais" }
  }
}
