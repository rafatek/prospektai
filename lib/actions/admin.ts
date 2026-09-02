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

  const { data: profiles, error: profilesError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .order('updated_at', { ascending: false })

  if (profilesError) {
    return { data: null, error: profilesError.message }
  }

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

export async function deleteAdminUser(userId: string) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    const { data: campaigns } = await supabaseAdmin.from('campaigns').select('id').eq('user_id', userId)
    const campaignIds = campaigns?.map((c: any) => c.id) || []
    
    if (campaignIds.length > 0) {
      await supabaseAdmin.from('campaign_leads').delete().in('campaign_id', campaignIds)
    }

    await supabaseAdmin.from('campaigns').delete().eq('user_id', userId)
    await supabaseAdmin.from('leads').delete().eq('user_id', userId)
    await supabaseAdmin.from('kanban_columns').delete().eq('user_id', userId)
    await supabaseAdmin.from('folders').delete().eq('user_id', userId)
    await supabaseAdmin.from('whatsapp_connections').delete().eq('user_id', userId)
    await supabaseAdmin.from('agents_configs').delete().eq('user_id', userId)
    
    await supabaseAdmin.from('profiles').delete().eq('id', userId)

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

  const supabaseAdmin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    const { count: leadsCount } = await supabaseAdmin
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)

    const { count: campaignsCount } = await supabaseAdmin
      .from('campaigns')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)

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
    const { count: totalUsers } = await supabaseAdmin
      .from('profiles')
      .select('id', { count: 'exact', head: true })

    const { count: activeUsers } = await supabaseAdmin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('subscription_status', 'active')

    const { count: totalLeads } = await supabaseAdmin
      .from('leads')
      .select('id', { count: 'exact', head: true })

    const { count: totalCampaigns } = await supabaseAdmin
      .from('campaigns')
      .select('id', { count: 'exact', head: true })

    const { count: totalMessagesSent } = await supabaseAdmin
      .from('campaign_leads')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'sent')

    const sevenDaysAgo = new Date()
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    const { data: recentLeads } = await supabaseAdmin
      .from('leads')
      .select('created_at')
      .gte('created_at', sevenDaysAgo.toISOString())

    const leadsByDate = recentLeads?.reduce((acc: any, lead) => {
      const date = new Date(lead.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      acc[date] = (acc[date] || 0) + 1
      return acc
    }, {})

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

export async function syncWhatsAppConnections() {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const evoUrl = process.env.NEXT_PUBLIC_EVO_URL
  const evoApiKey = process.env.NEXT_PUBLIC_EVO_API_KEY

  if (!evoUrl || !evoApiKey) {
    return { success: false, error: "Evolution API config is missing" }
  }

  try {
    const { data: connections, error: connError } = await supabaseAdmin
      .from('whatsapp_connections')
      .select('id, instance_name, status')

    if (connError) throw connError

    let disconnectedCount = 0

    for (const conn of connections || []) {
      if (!conn.instance_name) continue;

      try {
        const res = await fetch(`${evoUrl}/instance/connectionState/${conn.instance_name}`, {
          headers: {
            "apikey": evoApiKey
          },
          cache: "no-store"
        })

        if (!res.ok) {
          if (conn.status === 'connected') {
            await supabaseAdmin.from('whatsapp_connections').update({ status: 'disconnected' }).eq('id', conn.id)
            disconnectedCount++
          }
          continue;
        }

        const data = await res.json()
        const state = data?.instance?.state || "close"

        if (state !== "open" && conn.status === 'connected') {
          await supabaseAdmin.from('whatsapp_connections').update({ status: 'disconnected' }).eq('id', conn.id)
          disconnectedCount++
        } else if (state === "open" && conn.status !== 'connected') {
          await supabaseAdmin.from('whatsapp_connections').update({ status: 'connected' }).eq('id', conn.id)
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

export async function createLoginWebhook(data: { name: string, email: string, whatsapp: string }) {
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
        server_id: process.env.NEXT_PUBLIC_SERVER_ID || "app"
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
