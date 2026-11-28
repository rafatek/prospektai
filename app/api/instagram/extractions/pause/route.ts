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
    const { extraction_id, next_max_id } = await req.json()
    if (!extraction_id) {
      return jsonError('extraction_id é obrigatório.', 400, req)
    }

    const { error } = await supabaseAdmin
      .from('instagram_extractions')
      .update({
        status: 'paused',
        last_max_id: next_max_id || null,
      })
      .eq('id', extraction_id)
      .eq('user_id', auth.userId)

    if (error) {
      return jsonError(error.message, 500, req)
    }

    return jsonSuccess({ paused: true }, 200, req)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    return jsonError(msg, 500, req)
  }
}
