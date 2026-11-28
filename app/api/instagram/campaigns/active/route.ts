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

  try {
    const { data: campaigns, error } = await supabaseAdmin
      .from('instagram_campaigns')
      .select('id, name, status, min_delay_min, max_delay_min')
      .eq('user_id', auth.userId)
      .eq('status', 'active')
      .order('created_at', { ascending: false })

    if (error) {
      return jsonError(error.message, 500, req)
    }

    const formatted = await Promise.all(
      (campaigns || []).map(async (c) => {
        const [{ count: total }, { count: sent }, { count: errors }] = await Promise.all([
          supabaseAdmin
            .from('instagram_dispatches')
            .select('*', { count: 'exact', head: true })
            .eq('campaign_id', c.id),
          supabaseAdmin
            .from('instagram_dispatches')
            .select('*', { count: 'exact', head: true })
            .eq('campaign_id', c.id)
            .eq('status', 'sent'),
          supabaseAdmin
            .from('instagram_dispatches')
            .select('*', { count: 'exact', head: true })
            .eq('campaign_id', c.id)
            .eq('status', 'error'),
        ])

        const totalNum = total || 0
        const sentNum = sent || 0
        const errorsNum = errors || 0

        return {
          id: c.id,
          name: c.name,
          total: totalNum,
          sent: sentNum,
          errors: errorsNum,
          remaining: Math.max(0, totalNum - sentNum - errorsNum),
          min_delay_min: c.min_delay_min,
          max_delay_min: c.max_delay_min,
        }
      })
    )

    return jsonSuccess({ campaigns: formatted }, 200, req)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    return jsonError(msg, 500, req)
  }
}
