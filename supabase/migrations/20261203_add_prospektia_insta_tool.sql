-- Adiciona a ferramenta ProspektIA-Insta na tabela app_tools (sincronizada entre /ferramentas, /admin e /instagram/conexoes)
INSERT INTO public.app_tools (
  slug,
  name,
  description,
  image_url,
  tag,
  version,
  download_type,
  external_url,
  tutorial_youtube_url,
  required_feature,
  is_active,
  sort_order
)
VALUES (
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
  true,
  4
)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  image_url = EXCLUDED.image_url,
  external_url = EXCLUDED.external_url,
  required_feature = EXCLUDED.required_feature,
  updated_at = NOW();
