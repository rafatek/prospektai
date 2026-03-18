-- Criar tabela de Atualizações do Sistema
CREATE TABLE IF NOT EXISTS public.system_updates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    update_type TEXT CHECK (update_type IN ('feature', 'bugfix', 'improvement', 'planned')),
    status TEXT DEFAULT 'completed' CHECK (status IN ('completed', 'in_progress', 'planned')),
    version TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE
);

-- Habilitar RLS (Row Level Security)
ALTER TABLE public.system_updates ENABLE ROW LEVEL SECURITY;

-- Política de leitura: Qualquer pessoa autenticada pode ler as atualizações
CREATE POLICY "Qualquer usuario autenticado pode ver atualizações"
ON public.system_updates
FOR SELECT
TO authenticated
USING (true);

-- Trigger para updated_at automático
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = EXCLUDED.updated_at;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- O Trigger em si
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at' AND tgrelid = 'public.system_updates'::regclass) THEN
        CREATE TRIGGER set_updated_at
        BEFORE UPDATE ON public.system_updates
        FOR EACH ROW
        EXECUTE FUNCTION public.handle_updated_at();
    END IF;
END
$$;

-- Criar primeira atualização de Boas Vindas/Recente
INSERT INTO public.system_updates (title, description, update_type, status, version) 
VALUES (
    'Lançamento da Fila de Campanhas em Lote 🚀', 
    'Agora o disparo de campanhas está muito mais rápido e eficiente. Adicionamos a opção de "Selecionar Toda a Pasta", novos filtros de status ("Apenas Enviados" e "Apenas Não Enviados") e corrigimos a paginação na visualização dos leads.',
    'feature',
    'completed',
    'v1.1.0'
);
