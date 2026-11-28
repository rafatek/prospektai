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

  const { data: rows, error } = await supabaseAdmin
    .from('instagram_dispatches')
    .select('error_message')
    .eq('campaign_id', campaignId)
    .eq('user_id', auth.userId)
    .eq('status', 'error')

  if (error) {
    return jsonError(error.message, 500, req)
  }

  const counts = new Map<string, number>()
  for (const row of rows || []) {
    const reason = row.error_message || 'erro_desconhecido'
    counts.set(reason, (counts.get(reason) || 0) + 1)
  }

  const breakdown = Array.from(counts.entries())
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)

  return jsonSuccess({ breakdown }, 200, req)
}
