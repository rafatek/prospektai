import {
  authenticateExtension,
  jsonError,
  jsonSuccess,
  optionsResponse,
} from '@/lib/instagram-extension-auth'

export async function OPTIONS(req: Request) {
  return optionsResponse(req)
}

export async function GET(req: Request) {
  const auth = await authenticateExtension(req)
  if (auth.error || !auth.userId) {
    return jsonError(auth.error || 'Não autorizado', auth.status, req)
  }

  return jsonSuccess(
    {
      user_id: auth.userId,
      name: auth.profile?.full_name || 'Usuário ProspektIA',
      email: auth.profile?.email || '',
    },
    200,
    req
  )
}
