-- ============================================================================
-- PROSPEKTIA — MÓDULO DE PROSPECÇÃO E EXTRAÇÃO NO INSTAGRAM
-- Migration: Tabelas, Índices, RPC e Políticas RLS (Multi-Tenant)
-- ============================================================================

-- Função genérica para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION public.prospektia_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. API KEYS DA EXTENSÃO CHROME
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.api_keys (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL DEFAULT 'Extensão Chrome Instagram',
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  is_active BOOLEAN DEFAULT true,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON public.api_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON public.api_keys(user_id);

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own api keys" ON public.api_keys;
CREATE POLICY "Users can manage own api keys"
  ON public.api_keys FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_api_keys_updated_at ON public.api_keys;
CREATE TRIGGER trg_api_keys_updated_at
  BEFORE UPDATE ON public.api_keys
  FOR EACH ROW EXECUTE FUNCTION public.prospektia_set_updated_at();

-- ============================================================================
-- 2. CONTAS DO INSTAGRAM SINCRONIZADAS PELA EXTENSÃO
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.instagram_accounts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  ig_username TEXT NOT NULL,
  ig_user_pk BIGINT,
  ds_user_id TEXT,
  user_agent TEXT,
  is_valid BOOLEAN DEFAULT true,
  last_synced_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, ig_username)
);

CREATE INDEX IF NOT EXISTS idx_ig_accounts_user ON public.instagram_accounts(user_id);

ALTER TABLE public.instagram_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own instagram accounts" ON public.instagram_accounts;
CREATE POLICY "Users can manage own instagram accounts"
  ON public.instagram_accounts FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_ig_accounts_updated_at ON public.instagram_accounts;
CREATE TRIGGER trg_ig_accounts_updated_at
  BEFORE UPDATE ON public.instagram_accounts
  FOR EACH ROW EXECUTE FUNCTION public.prospektia_set_updated_at();

-- ============================================================================
-- 3. HISTÓRICO DE EXTRAÇÕES DE SEGUIDORES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.instagram_extractions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  target_username TEXT NOT NULL,
  target_pk BIGINT,
  target_full_name TEXT,
  target_is_private BOOLEAN DEFAULT false,
  target_followers_count INTEGER DEFAULT 0,
  captured_count INTEGER DEFAULT 0,
  last_max_id TEXT,
  status TEXT DEFAULT 'running', -- running | paused | finished | cancelled | error
  error_message TEXT,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ig_extractions_user ON public.instagram_extractions(user_id);

ALTER TABLE public.instagram_extractions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own extractions" ON public.instagram_extractions;
CREATE POLICY "Users can manage own extractions"
  ON public.instagram_extractions FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_ig_extractions_updated_at ON public.instagram_extractions;
CREATE TRIGGER trg_ig_extractions_updated_at
  BEFORE UPDATE ON public.instagram_extractions
  FOR EACH ROW EXECUTE FUNCTION public.prospektia_set_updated_at();

-- ============================================================================
-- 4. LEADS CAPTURADOS DO INSTAGRAM
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.instagram_leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  extraction_id UUID REFERENCES public.instagram_extractions(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  pk BIGINT,
  full_name TEXT,
  is_private BOOLEAN DEFAULT false,
  is_verified BOOLEAN DEFAULT false,
  is_business BOOLEAN DEFAULT false,
  enrichment_status TEXT DEFAULT 'pending', -- pending | enriched | failed
  phone TEXT,
  email TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, username)
);

CREATE INDEX IF NOT EXISTS idx_ig_leads_user_username ON public.instagram_leads(user_id, username);
CREATE INDEX IF NOT EXISTS idx_ig_leads_extraction ON public.instagram_leads(extraction_id);

ALTER TABLE public.instagram_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own instagram leads" ON public.instagram_leads;
CREATE POLICY "Users can manage own instagram leads"
  ON public.instagram_leads FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 5. CAMPANHAS DE PROSPECÇÃO NO INSTAGRAM
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.instagram_campaigns (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'active', -- draft | active | paused | completed

  -- Templates de mensagens (suporta variáveis ex: {{nome}}, {{primeiro_nome}}, {{username}} e Spintax)
  message_template TEXT NOT NULL,
  story_reply_template TEXT,
  comment_template TEXT,
  message_variations JSONB DEFAULT '[]'::jsonb,
  comment_variations JSONB DEFAULT '[]'::jsonb,
  story_reply_variations JSONB DEFAULT '[]'::jsonb,

  -- Etapas opcionais de engajamento humanizado
  action_follow BOOLEAN DEFAULT false,
  action_like_post BOOLEAN DEFAULT false,
  action_comment_post BOOLEAN DEFAULT false,
  action_reply_story BOOLEAN DEFAULT false,

  -- Intervalo randômico entre disparos (em minutos)
  min_delay_min INTEGER DEFAULT 3,
  max_delay_min INTEGER DEFAULT 8,

  -- Janela de horário permitida (America/Sao_Paulo)
  start_hour TIME DEFAULT '08:00:00',
  end_hour TIME DEFAULT '21:00:00',
  allowed_days INTEGER[] DEFAULT '{1,2,3,4,5,6}', -- 0=Dom .. 6=Sab

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ig_campaigns_user_status ON public.instagram_campaigns(user_id, status);

ALTER TABLE public.instagram_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own instagram campaigns" ON public.instagram_campaigns;
CREATE POLICY "Users can manage own instagram campaigns"
  ON public.instagram_campaigns FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_ig_campaigns_updated_at ON public.instagram_campaigns;
CREATE TRIGGER trg_ig_campaigns_updated_at
  BEFORE UPDATE ON public.instagram_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.prospektia_set_updated_at();

-- ============================================================================
-- 6. FILA DE DISPAROS POR LEAD
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.instagram_dispatches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  campaign_id UUID REFERENCES public.instagram_campaigns(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  lead_id UUID REFERENCES public.instagram_leads(id) ON DELETE SET NULL,
  lead_username TEXT NOT NULL,

  message_rendered TEXT NOT NULL,
  story_reply_rendered TEXT,
  comment_rendered TEXT,

  status TEXT DEFAULT 'pending', -- pending | sending | sent | error | skipped
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,

  dm_status TEXT DEFAULT 'pending',
  follow_status TEXT,
  story_status TEXT,
  like_status TEXT,
  comment_status TEXT,

  dm_sent_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ig_dispatches_queue ON public.instagram_dispatches(campaign_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_ig_dispatches_user ON public.instagram_dispatches(user_id);

ALTER TABLE public.instagram_dispatches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage own instagram dispatches" ON public.instagram_dispatches;
CREATE POLICY "Users can manage own instagram dispatches"
  ON public.instagram_dispatches FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_ig_dispatches_updated_at ON public.instagram_dispatches;
CREATE TRIGGER trg_ig_dispatches_updated_at
  BEFORE UPDATE ON public.instagram_dispatches
  FOR EACH ROW EXECUTE FUNCTION public.prospektia_set_updated_at();

-- ============================================================================
-- 7. RPC ATÔMICA PARA INCREMENTO DE EXTRAÇÃO
-- ============================================================================
CREATE OR REPLACE FUNCTION public.increment_extraction_count(
  ext_id UUID,
  added_count INTEGER,
  new_cursor TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.instagram_extractions
  SET
    captured_count = COALESCE(captured_count, 0) + GREATEST(added_count, 0),
    last_max_id = new_cursor,
    updated_at = NOW()
  WHERE id = ext_id;
END;
$$;
