import {
  authenticateExtension,
  jsonError,
  jsonSuccess,
  optionsResponse,
  supabaseAdmin,
} from '@/lib/instagram-extension-auth'

export async function OPTIONS(req: Request) {
  return optionsResponse(req)
}

export async function GET(req: Request) {
  const auth = await authenticateExtension(req)
  if (auth.error || !auth.userId) {
    return jsonError(auth.error || 'Não autorizado', auth.status, req)
  }

  const { searchParams } = new URL(req.url)
  const campaignId = searchParams.get('campaign_id')
  if (!campaignId) {
    return jsonError('campaign_id é obrigatório.', 400, req)
  }

  const { data: campaign, error: campErr } = await supabaseAdmin
    .from('instagram_campaigns')
    .select('id, action_follow, action_like_post, min_delay_min, max_delay_min')
    .eq('id', campaignId)
    .eq('user_id', auth.userId)
    .single()

  if (campErr || !campaign) {
    return jsonError('Campanha não encontrada.', 404, req)
  }

  // Libera leads presos em 'sending' há mais de 15 minutos (ex: queda de navegador)
  const staleThreshold = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  await supabaseAdmin
    .from('instagram_dispatches')
    .update({ status: 'pending' })
    .eq('campaign_id', campaignId)
    .eq('status', 'sending')
    .is('dm_sent_at', null)
    .lt('updated_at', staleThreshold)

  const { data: lead, error: leadErr } = await supabaseAdmin
    .from('instagram_dispatches')
    .select('id, lead_username, message_rendered, story_reply_rendered, comment_rendered')
    .eq('campaign_id', campaignId)
    .eq('user_id', auth.userId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (leadErr) {
    return jsonError(leadErr.message, 500, req)
  }

  if (!lead) {
    // Verifica se ainda existe algum lead em 'sending' antes de concluir a campanha
    const { count: sendingCount } = await supabaseAdmin
      .from('instagram_dispatches')
      .select('id', { count: 'exact', head: true })
      .eq('campaign_id', campaignId)
      .eq('status', 'sending')

    if (!sendingCount || sendingCount === 0) {
      await supabaseAdmin
        .from('instagram_campaigns')
        .update({ status: 'completed' })
        .eq('id', campaignId)
        .eq('user_id', auth.userId)
    }

    return jsonSuccess(
      {
        is_queue_empty: true,
        min_delay_min: campaign.min_delay_min,
        max_delay_min: campaign.max_delay_min,
        leads: [],
      },
      200,
      req
    )
  }

  // Marca como 'sending' antes de entregar à extensão
  await supabaseAdmin
    .from('instagram_dispatches')
    .update({ status: 'sending' })
    .eq('id', lead.id)
    .eq('user_id', auth.userId)

  return jsonSuccess(
    {
      is_queue_empty: false,
      min_delay_min: campaign.min_delay_min,
      max_delay_min: campaign.max_delay_min,
      leads: [
        {
          id: lead.id,
          lead_username: lead.lead_username,
          message_text: lead.message_rendered,
          story_reply_text: lead.story_reply_rendered,
          comment_text: lead.comment_rendered,
          action_follow: Boolean(campaign.action_follow),
          action_like_post: Boolean(campaign.action_like_post),
        },
      ],
    },
    200,
    req
  )
}
