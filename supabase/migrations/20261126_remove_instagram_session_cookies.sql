-- ============================================================================
-- PROSPEKTIA — HARDENING: REMOVER COOKIES SENSÍVEIS DE instagram_accounts
-- A autenticação do Instagram permanece exclusivamente local no navegador.
-- ============================================================================
ALTER TABLE public.instagram_accounts
  DROP COLUMN IF EXISTS session_id,
  DROP COLUMN IF EXISTS csrf_token,
  DROP COLUMN IF EXISTS mid,
  DROP COLUMN IF EXISTS ig_did,
  DROP COLUMN IF EXISTS rur;
