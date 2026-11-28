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

    // Só devolve para pending se a DM ainda não tiver sido enviada
    const { error } = await supabaseAdmin
      .from('instagram_dispatches')
      .update({ status: 'pending' })
      .eq('id', dispatch_id)
      .eq('user_id', auth.userId)
      .eq('status', 'sending')
      .is('dm_sent_at', null)

    if (error) {
      return jsonError(error.message, 500, req)
    }

    return jsonSuccess({ released: true }, 200, req)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno'
    return jsonError(msg, 500, req)
  }
}
