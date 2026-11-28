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
    const rawUsername = typeof body.ig_username === 'string'
      ? body.ig_username.replace(/^@+/, '').trim().toLowerCase()
      : ''
    const dsUserId = body.ds_user_id ? String(body.ds_user_id).trim() : null
    const igUsername = rawUsername || (dsUserId ? `id_${dsUserId}` : null)

    if (!igUsername) {
      return jsonError('Identificação da conta (ig_username ou ds_user_id) é obrigatória.', 400, req)
    }

    const isValid = body.has_active_session === false ? false : true

    // Se já conhecemos o @username real e havia um placeholder id_<ds_user_id>, remove o placeholder
    if (dsUserId && rawUsername && rawUsername !== `id_${dsUserId}`) {
      await supabaseAdmin
        .from('instagram_accounts')
        .delete()
        .eq('user_id', auth.userId)
        .eq('ig_username', `id_${dsUserId}`)
    }

    const { error } = await supabaseAdmin.from('instagram_accounts').upsert(
      {
        user_id: auth.userId,
        ig_username: igUsername,
        ig_user_pk: body.ig_user_pk ? Number(body.ig_user_pk) : null,
        ds_user_id: dsUserId,
        user_agent: typeof body.user_agent === 'string' ? body.user_agent.slice(0, 500) : null,
        is_valid: isValid,
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: 'user_id, ig_username' }
    )

    if (error) {
      return jsonError(error.message, 500, req)
    }

    return jsonSuccess(
      {
        synced: true,
        ig_username: igUsername,
        ig_user_pk: body.ig_user_pk ? Number(body.ig_user_pk) : null,
        is_valid: isValid,
      },
      200,
      req
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao sincronizar sessão'
    return jsonError(msg, 500, req)
  }
}
