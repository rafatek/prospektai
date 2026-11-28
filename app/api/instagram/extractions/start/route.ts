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
    const targetUsername = typeof body.target_username === 'string'
      ? body.target_username.replace(/^@+/, '').trim().toLowerCase()
      : ''

    if (!targetUsername) {
      return jsonError('target_username é obrigatório.', 400, req)
    }

    const { data, error } = await supabaseAdmin
      .from('instagram_extractions')
      .insert({
        user_id: auth.userId,
        name: body.extraction_name || `@${targetUsername}`,
        target_username: targetUsername,
        target_pk: body.target_pk || null,
        target_full_name: body.target_full_name || null,
        target_is_private: Boolean(body.target_is_private),
        target_followers_count: Number(body.target_followers_count || 0),
        status: 'running',
      })
      .select('id')
      .single()

    if (error || !data) {
      return jsonError(error?.message || 'Falha ao iniciar extração.', 500, req)
    }

    return jsonSuccess({ extraction_id: data.id, id: data.id }, 200, req)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    return jsonError(msg, 500, req)
  }
}
