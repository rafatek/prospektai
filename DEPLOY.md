# Guia de Deploy - ProspektIA

## Pré-requisitos
- Servidor com Docker e Docker Compose instalados.
- Arquivos do projeto no servidor.

## Passos para Deploy

1. **Configurar Ambiente**
   - Copie `.env.production.example` para `.env`.
   - Preencha as variáveis, especialmente `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`.

2. **Build da Imagem**
   No diretório raiz do projeto:
   ```bash
   docker build -t prospektia-app .
   ```

3. **Executar o Container com Volume Persistente (50 GB para Ferramentas)**
   ```bash
   mkdir -p /opt/prospektia/storage/tools
   chown -R 1001:1001 /opt/prospektia/storage

   docker run -d \
     -p 3000:3000 \
     --name prospektia-app \
     --env-file .env \
     -e TOOLS_UPLOAD_DIR=/app/storage/tools \
     -e TOOLS_MAX_STORAGE_GB=50 \
     -v /opt/prospektia/storage:/app/storage \
     --restart unless-stopped \
     prospektia-app
   ```

   > **Portainer / Docker Compose:** Mapeie o volume `/opt/prospektia/storage:/app/storage` e garanta permissão de escrita para o UID `1001` (`chown -R 1001:1001 /opt/prospektia/storage`) para que o painel Admin possa enviar arquivos de extensões sem perder os arquivos após novos deploys. A cota configurada por padrão é de **50 GB** (`TOOLS_MAX_STORAGE_GB=50`).

4. **Banco de Dados (Supabase)**
   - Execute a migration `supabase/migrations/20261127_plans_tutorials_tools.sql` no **SQL Editor** do Supabase para habilitar planos dinâmicos (`plans`), coluna `plan_slug` em `profiles`, tutoriais por aba (`app_tutorials`) e gerenciamento de ferramentas (`app_tools`).

5. **Verificação**
   - Acesse `http://SEU_IP:3000` ou configure seu proxy reverso (Nginx/Traefik) para apontar para a porta 3000.
   - Verifique os logs se necessário: `docker logs prospektia-app`.

## Webhook
O webhook para inserção de leads pela Evolution API está disponível em:
`https://app.prospektia.com/api/webhook/<SEU_TOKEN>`
(Substitua `<SEU_TOKEN>` pelo token configurado no perfil do usuário no banco de dados).
