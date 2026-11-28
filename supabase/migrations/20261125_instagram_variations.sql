-- ============================================================================
-- PROSPEKTIA — SUPORTE A MÚLTIPLAS VARIAÇÕES DE MENSAGEM NAS CAMPANHAS IG
-- ============================================================================
ALTER TABLE public.instagram_campaigns
  ADD COLUMN IF NOT EXISTS message_variations JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS comment_variations JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS story_reply_variations JSONB DEFAULT '[]'::jsonb;
