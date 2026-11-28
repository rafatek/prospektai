import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import crypto from 'crypto'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

export const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

const DEFAULT_APP_ORIGIN = (process.env.NEXT_PUBLIC_APP_URL || 'https://app.prospektia.com').replace(/\/+$/, '')

const ALLOWED_EXTENSION_SCHEMES = [
  'chrome-extension://',
  'extension://',
  'moz-extension://',
  'safari-web-extension://',
]

/**
 * Gera headers CORS restritos para origens de extensões de navegador (Chrome, Brave, Opera,
 * Opera GX, Edge, Vivaldi, Firefox/Safari) e para o domínio oficial do painel (`NEXT_PUBLIC_APP_URL`).
 */
export function getExtensionCorsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers.get('origin')?.trim() || ''

  const allowedOrigins = new Set<string>([
    DEFAULT_APP_ORIGIN,
    'https://app.prospektia.com',
  ])

  if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.add('http://localhost:3000')
    allowedOrigins.add('http://127.0.0.1:3000')
  }

  const isExtensionOrigin = ALLOWED_EXTENSION_SCHEMES.some((scheme) =>
    origin.toLowerCase().startsWith(scheme)
  )

  const isAllowedOrigin =
    isExtensionOrigin || allowedOrigins.has(origin.replace(/\/+$/, ''))

  return {
    'Access-Control-Allow-Origin': isAllowedOrigin ? origin : DEFAULT_APP_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Agent',
    Vary: 'Origin',
  }
}

export function optionsResponse(req?: Request) {
  return NextResponse.json({}, { headers: getExtensionCorsHeaders(req) })
}

export function jsonSuccess(data: unknown, status = 200, req?: Request) {
  return NextResponse.json(
    { success: true, data },
    { status, headers: getExtensionCorsHeaders(req) }
  )
}

export function jsonError(error: string, status = 400, req?: Request) {
  return NextResponse.json(
    { success: false, error },
    { status, headers: getExtensionCorsHeaders(req) }
  )
}

export function hashApiKey(rawKey: string) {
  return crypto.createHash('sha256').update(rawKey).digest('hex')
}

export interface ExtensionAuthResult {
  error: string | null
  status: number
  userId: string | null
  profile: {
    id: string
    full_name?: string | null
    email?: string | null
    subscription_status?: string | null
    plan_slug?: string | null
    is_admin?: boolean | null
  } | null
}

/**
 * Autentica requisições vindas da extensão Chrome usando Bearer API Key (pk_live_...)
 * e valida que a assinatura do usuário está ativa e possui acesso ao módulo Instagram.
 */
export async function authenticateExtension(request: Request): Promise<ExtensionAuthResult> {
  if (!supabaseServiceKey) {
    return {
      error: 'SUPABASE_SERVICE_ROLE_KEY não configurada no servidor.',
      status: 500,
      userId: null,
      profile: null,
    }
  }

  const authHeader = request.headers.get('authorization') || ''
  const match = authHeader.match(/^Bearer\s+(pk_live_[a-zA-Z0-9_-]+)$/)

  if (!match) {
    return {
      error: 'Token de autorização ausente ou inválido.',
      status: 401,
      userId: null,
      profile: null,
    }
  }

  const rawKey = match[1]
  const keyHash = hashApiKey(rawKey)

  const { data: keyRecord, error } = await supabaseAdmin
    .from('api_keys')
    .select('user_id, is_active, profiles:user_id(id, full_name, email, subscription_status, plan_slug, is_admin)')
    .eq('key_hash', keyHash)
    .single()

  if (error || !keyRecord || !keyRecord.is_active) {
    return {
      error: 'API Key inválida ou revogada.',
      status: 401,
      userId: null,
      profile: null,
    }
  }

  const profileData = Array.isArray(keyRecord.profiles)
    ? keyRecord.profiles[0]
    : keyRecord.profiles

  const isSupport = profileData?.email === 'turbodigital.suporte@gmail.com'
  const isAdmin = Boolean(profileData?.is_admin)
  const subStatus = String(profileData?.subscription_status || '').toLowerCase()
  const hasActiveSubscription = subStatus === 'active' || subStatus === 'trialing'

  if (!isSupport && !isAdmin && !hasActiveSubscription) {
    return {
      error: 'Assinatura inativa ou expirada. Regularize sua assinatura no painel ProspektIA.',
      status: 403,
      userId: null,
      profile: null,
    }
  }

  if (!isSupport && !isAdmin && profileData?.plan_slug) {
    const { data: planRow, error: planErr } = await supabaseAdmin
      .from('plans')
      .select('features')
      .eq('slug', String(profileData.plan_slug).toLowerCase())
      .maybeSingle()

    if (!planErr && planRow?.features && planRow.features.extractor_instagram === false) {
      return {
        error: 'Seu plano atual não inclui a extensão de prospecção do Instagram. Faça upgrade no painel ProspektIA.',
        status: 403,
        userId: null,
        profile: null,
      }
    }
  }

  // Atualiza last_used_at sem bloquear a resposta
  void supabaseAdmin
    .from('api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('key_hash', keyHash)
    .then(() => undefined, () => undefined)

  return {
    error: null,
    status: 200,
    userId: keyRecord.user_id,
    profile: profileData || { id: keyRecord.user_id },
  }
}
