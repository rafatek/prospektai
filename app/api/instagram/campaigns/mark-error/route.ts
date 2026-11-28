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
    const { dispatch_id, error_message, session_invalid } = await req.json()
    if (!dispatch_id) {
      return jsonError('dispatch_id é obrigatório.', 400, req)
    }

    const { error } = await supabaseAdmin
      .from('instagram_dispatches')
      .update({
        status: 'error',
        error_message: error_message || 'erro_desconhecido',
      })
      .eq('id', dispatch_id)
      .eq('user_id', auth.userId)

    if (error) {
      return jsonError(error.message, 500, req)
    }

    if (session_invalid) {
      await supabaseAdmin
        .from('instagram_accounts')
        .update({ is_valid: false })
        .eq('user_id', auth.userId)
    }

    return jsonSuccess({ ok: true }, 200, req)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    return jsonError(msg, 500, req)
  }
}
