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

export async function POST(req: Request) {
  const auth = await authenticateExtension(req)
  if (auth.error || !auth.userId) {
    return jsonError(auth.error || 'Não autorizado', auth.status, req)
  }

  try {
    const body = await req.json()
    if (!body.dispatch_id) {
      return jsonError('dispatch_id é obrigatório.', 400, req)
    }

    const now = new Date().toISOString()

    const { error } = await supabaseAdmin
      .from('instagram_dispatches')
      .update({
        status: 'sent',
        dm_status: body.dm_status || 'sent',
        follow_status: body.follow_status ?? null,
        story_status: body.story_status ?? null,
        like_status: body.like_status ?? null,
        comment_status: body.comment_status ?? null,
        sent_at: now,
      })
      .eq('id', body.dispatch_id)
      .eq('user_id', auth.userId)

    if (error) {
      return jsonError(error.message, 500, req)
    }

    return jsonSuccess({ ok: true }, 200, req)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    return jsonError(msg, 500, req)
  }
}
