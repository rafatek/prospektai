-- Atualiza os apontamentos das extensões padrão em public.app_tools para os arquivos .crx em /public/downloads
UPDATE public.app_tools
SET
  external_url = '/downloads/extensao-google-maps-2.0.crx',
  version = '2.0.0',
  updated_at = NOW()
WHERE slug = 'maps'
  AND download_type = 'external';

UPDATE public.app_tools
SET
  external_url = '/downloads/ProspektIA-Insta.crx',
  updated_at = NOW()
WHERE slug = 'instagram'
  AND download_type = 'external';

UPDATE public.app_tools
SET
  external_url = '/downloads/Prospektia-CNPJ-Extrator-Leads.crx',
  updated_at = NOW()
WHERE slug = 'cnpj'
  AND download_type = 'external';
