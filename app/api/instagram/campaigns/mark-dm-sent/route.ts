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
    const { dispatch_id } = await req.json()
    if (!dispatch_id) {
      return jsonError('dispatch_id é obrigatório.', 400, req)
    }

    const { error } = await supabaseAdmin
      .from('instagram_dispatches')
      .update({
        dm_status: 'sent',
        dm_sent_at: new Date().toISOString(),
      })
      .eq('id', dispatch_id)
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
