-- ============================================================================
-- PROSPEKTIA — PLANOS DINÂMICOS, TUTORIAIS POR ABA E FERRAMENTAS NA VPS
-- ============================================================================

-- 1. CATÁLOGO DE PLANOS CONFIGURÁVEIS PELO ADMIN
CREATE TABLE IF NOT EXISTS public.plans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  price_cents INTEGER NOT NULL DEFAULT 0,
  checkout_url TEXT DEFAULT '',
  features JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.prospektia_normalize_plan_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.slug = LOWER(REGEXP_REPLACE(TRIM(COALESCE(NEW.slug, '')), '[^a-z0-9_-]+', '-', 'g'));
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_plans_normalize ON public.plans;
CREATE TRIGGER trg_plans_normalize
  BEFORE INSERT OR UPDATE ON public.plans
  FOR EACH ROW EXECUTE FUNCTION public.prospektia_normalize_plan_slug();

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read plans" ON public.plans;
CREATE POLICY "Authenticated users can read plans"
  ON public.plans FOR SELECT
  TO authenticated
  USING (true);

-- Seeds iniciais (Start e Pro)
INSERT INTO public.plans (slug, name, description, price_cents, checkout_url, features, is_active, sort_order)
VALUES
  (
    'start',
    'Start',
    'Plano inicial com Extrator Google Maps, CRM e Agente IA de Atendimento no WhatsApp.',
    9700,
    '',
    '{
      "extractor_maps": true,
      "extractor_instagram": false,
      "campaigns_instagram": false,
      "extractor_cnpj": false,
      "agent_atendimento": true,
      "agent_prospeccao": false,
      "agent_agendamento": false,
      "connections_whatsapp": true,
      "campaigns_whatsapp": true,
      "crm_kanban": true
    }'::jsonb,
    true,
    1
  ),
  (
    'pro',
    'Pro',
    'Plano completo com todos os extratores (Maps, Instagram, CNPJ) e todos os agentes de IA.',
    19700,
    '',
    '{
      "extractor_maps": true,
      "extractor_instagram": true,
      "campaigns_instagram": true,
      "extractor_cnpj": true,
      "agent_atendimento": true,
      "agent_prospeccao": true,
      "agent_agendamento": true,
      "connections_whatsapp": true,
      "campaigns_whatsapp": true,
      "crm_kanban": true
    }'::jsonb,
    true,
    2
  )
ON CONFLICT (slug) DO NOTHING;

-- 2. COLUNA plan_slug NA TABELA public.profiles (PARA ADMIN E N8N/KIWIFY)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_slug TEXT NOT NULL DEFAULT 'start';

CREATE INDEX IF NOT EXISTS idx_profiles_plan_slug ON public.profiles(plan_slug);

CREATE OR REPLACE FUNCTION public.prospektia_normalize_profile_plan()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.plan_slug IS NULL OR TRIM(NEW.plan_slug) = '' THEN
    NEW.plan_slug = 'start';
  ELSE
    NEW.plan_slug = LOWER(TRIM(NEW.plan_slug));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_normalize_plan ON public.profiles;
CREATE TRIGGER trg_profiles_normalize_plan
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prospektia_normalize_profile_plan();

-- 3. TUTORIAIS DINÂMICOS POR ROTA/ABA
CREATE TABLE IF NOT EXISTS public.app_tutorials (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  route_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  youtube_url TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.app_tutorials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read tutorials" ON public.app_tutorials;
CREATE POLICY "Authenticated users can read tutorials"
  ON public.app_tutorials FOR SELECT
  TO authenticated
  USING (true);

INSERT INTO public.app_tutorials (route_key, label, youtube_url)
VALUES
  ('/dashboard', 'Dashboard', 'https://youtu.be/MPCgdYWaanY'),
  ('/leads', 'Leads', 'https://youtu.be/8gtc47BCyjo'),
  ('/crm', 'CRM (Funil)', 'https://youtu.be/MfCrCOlJuPA'),
  ('/campanhas', 'Campanhas', 'https://youtu.be/AmQAzkE10vs'),
  ('/conexoes', 'Conexões (WhatsApp & Webhook)', 'https://youtu.be/sJFOEWAbiEY'),
  ('/instagram/conexoes', 'Instagram — Conexão & API Key', 'https://youtu.be/4f56NtAHLko'),
  ('/instagram/leads', 'Instagram — Extrações & Leads', 'https://youtu.be/4f56NtAHLko'),
  ('/instagram/campanhas', 'Instagram — Campanhas Direct', 'https://youtu.be/4f56NtAHLko'),
  ('/agente', 'Central de Agentes IA', 'https://youtu.be/UEUf6qbG_p0'),
  ('/ferramentas', 'Ferramentas & Extensões', 'https://youtu.be/wkH6ubS3cxk'),
  ('/atualizacoes', 'Atualizações do Sistema', 'https://youtu.be/MPCgdYWaanY'),
  ('/conta', 'Minha Conta', 'https://youtu.be/1AvdUmQET_w'),
  ('/suporte', 'Suporte', 'https://youtu.be/lEqpDwwN9i0')
ON CONFLICT (route_key) DO NOTHING;

-- 4. FERRAMENTAS E EXTENSÕES (ARMAZENAMENTO NA VPS OU LINK EXTERNO)
CREATE TABLE IF NOT EXISTS public.app_tools (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '/placeholder.jpg',
  tag TEXT DEFAULT 'NOVO',
  version TEXT DEFAULT '1.0.0',
  download_type TEXT NOT NULL DEFAULT 'external' CHECK (download_type IN ('vps', 'external')),
  file_name TEXT,
  file_size_bytes BIGINT DEFAULT 0,
  external_url TEXT DEFAULT '',
  tutorial_youtube_url TEXT DEFAULT '',
  required_feature TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.app_tools ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read tools" ON public.app_tools;
CREATE POLICY "Authenticated users can read tools"
  ON public.app_tools FOR SELECT
  TO authenticated
  USING (true);

INSERT INTO public.app_tools (slug, name, description, image_url, tag, version, download_type, external_url, tutorial_youtube_url, required_feature, sort_order)
VALUES
  (
    'maps',
    'Google Maps Extractor',
    'Extração ilimitada de empresas direto do Google Maps.',
    '/maps.png',
    'BESTSELLER',
    '2.0.0',
    'external',
    '/downloads/extensao-google-maps-2.0.crx',
    'https://youtu.be/geZAy3I2jZs',
    'extractor_maps',
    1
  ),
  (
    'instagram',
    'Instagram Hunter',
    'Encontre leads qualificados no Instagram e automatize disparos via extensão.',
    '/instagram.png',
    'POPULAR',
    '1.0.0',
    'external',
    '/downloads/ProspektIA-Insta.crx',
    'https://youtu.be/4f56NtAHLko',
    'extractor_instagram',
    2
  ),
  (
    'cnpj',
    'CNPJ Finder',
    'Busca completa de dados corporativos via CNPJ.',
    '/cnpj.png',
    'NOVO',
    '1.0.0',
    'external',
    '/downloads/Prospektia-CNPJ-Extrator-Leads.crx',
    'https://youtu.be/HxExnT3ooSU',
    'extractor_cnpj',
    3
  ),
  (
    'prospektia-insta',
    'ProspektIA-Insta',
    'Extração de leads, disparo de mensagens na DM e Stories e comentários automáticos no Instagram.',
    '/prospektia-insta.jpg',
    'NOVO',
    '1.0.0',
    'external',
    '/downloads/ProspektIA-Insta.crx',
    'https://youtu.be/4f56NtAHLko',
    'extractor_instagram',
    4
  )
ON CONFLICT (slug) DO NOTHING;
