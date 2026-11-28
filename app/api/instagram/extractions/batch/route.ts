import {
  authenticateExtension,
  jsonError,
  jsonSuccess,
  optionsResponse,
  supabaseAdmin,
} from '@/lib/instagram-extension-auth'

const MAX_LEADS_PER_BATCH = 200
const IG_USERNAME_REGEX = /^[a-z0-9._]{1,30}$/

export async function OPTIONS(req: Request) {
  return optionsResponse(req)
}

export async function POST(req: Request) {
  const auth = await authenticateExtension(req)
  if (auth.error || !auth.userId) {
    return jsonError(auth.error || 'Não autorizado', auth.status, req)
  }

  try {
    const { extraction_id, leads, next_max_id } = await req.json()
    if (!extraction_id || !Array.isArray(leads)) {
      return jsonError('extraction_id e leads[] são obrigatórios.', 400, req)
    }

    if (leads.length > MAX_LEADS_PER_BATCH) {
      return jsonError(
        `Limite máximo de ${MAX_LEADS_PER_BATCH} leads por requisição excedido.`,
        400,
        req
      )
    }

    // Garante que a extração pertence ao usuário autenticado
    const { data: ext, error: extErr } = await supabaseAdmin
      .from('instagram_extractions')
      .select('id')
      .eq('id', extraction_id)
      .eq('user_id', auth.userId)
      .single()

    if (extErr || !ext) {
      return jsonError('Extração não encontrada.', 404, req)
    }

    // Sanitiza, valida e deduplica usernames dentro do mesmo lote
    const uniqueByUsername = new Map<string, {
      user_id: string
      extraction_id: string
      username: string
      pk: number | null
      full_name: string
      is_private: boolean
      is_verified: boolean
      is_business: boolean
    }>()

    for (const raw of leads) {
      if (!raw || typeof raw !== 'object') continue
      const l = raw as Record<string, unknown>
      const username = String(l.username || '')
        .replace(/^@+/, '')
        .trim()
        .toLowerCase()

      if (!IG_USERNAME_REGEX.test(username)) continue

      uniqueByUsername.set(username, {
        user_id: auth.userId,
        extraction_id,
        username,
        pk: l.pk ? Number(l.pk) : null,
        full_name: String(l.fullName || l.full_name || '').slice(0, 120),
        is_private: Boolean(l.isPrivate ?? l.is_private),
        is_verified: Boolean(l.isVerified ?? l.is_verified),
        is_business: Boolean(l.isBusiness ?? l.is_business),
      })
    }

    const validLeads = Array.from(uniqueByUsername.values())

    if (validLeads.length > 0) {
      const { error: upsertErr } = await supabaseAdmin
        .from('instagram_leads')
        .upsert(validLeads, { onConflict: 'user_id, username' })

      if (upsertErr) {
        return jsonError(upsertErr.message, 500, req)
      }
    }

    const { error: rpcErr } = await supabaseAdmin.rpc('increment_extraction_count', {
      ext_id: extraction_id,
      added_count: validLeads.length,
      new_cursor: next_max_id || null,
    })

    if (rpcErr) {
      await supabaseAdmin
        .from('instagram_extractions')
        .update({ last_max_id: next_max_id || null })
        .eq('id', extraction_id)
        .eq('user_id', auth.userId)
    }

    return jsonSuccess({ received: validLeads.length }, 200, req)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    return jsonError(msg, 500, req)
  }
}
