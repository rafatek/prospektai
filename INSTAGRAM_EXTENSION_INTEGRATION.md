# Integração Extensão Chrome — ProspektIA Instagram

Este documento descreve **tudo o que já foi implementado** no backend do `prospektai` e na extensão `ProspektIA-Insta`, e o **roteiro completo do que falta criar nas telas e abas do painel web** para o cliente operar extração de leads e campanhas do Instagram dentro do seu SaaS.

---

## 1. O que já foi feito e está pronto

### 1.1. Extensão Chrome (`ProspektIA-Insta`)
Localizada em `../ProspektIA-Insta` (e sincronizada na pasta da extensão):
- **Arquitetura modular Manifest V3:** separada em `core/config.js`, `core/api-client.js`, `core/instagram-session.js`, `core/extractor-engine.js`, `core/dispatch-engine.js` e `background/service-worker.js`.
- **Extração de seguidores:** 4 níveis de contingência para inspecionar perfis e paginação por cursor `max_id` com pausa automática em rate limit (HTTP 429) e envio em lotes de 25 leads.
- **Disparo humanizado em 5 etapas:**
  1. Direct Message (DM) com digitação caractere por caractere e verificação de bloqueios/captcha/login;
  2. Checkpoint imediato anti-loop (`mark-dm-sent`);
  3. Seguir perfil (`action_follow`) com confirmação de mudança de botão;
  4. Responder Story ativo (`story_reply_text`) via Chrome DevTools Protocol (`chrome.debugger`);
  5. Curtir (`action_like_post`) e comentar (`comment_text`) no último post/reel via `chrome.debugger` (compatível com React 18 / Lexical).
- **UI da Extensão:** popup com abas *Extrair Seguidores* e *Disparo & Campanhas*, resumo de erros traduzidos e tela de opções para configurar URL do painel (`https://app.prospektia.com`) e `API Key`.

### 1.2. Banco de Dados (`supabase/migrations/20261124_instagram_extension.sql`)
Criadas **6 tabelas multi-tenant** (com RLS por `auth.uid() = user_id` e vínculo com `public.profiles(id)`) + **1 função RPC**:
1. `public.api_keys`: chaves `pk_live_...` (armazenadas com hash SHA-256) para autenticar a extensão de cada cliente.
2. `public.instagram_accounts`: contas do Instagram sincronizadas por usuário (`ig_username`, `session_id`, `csrf_token`, `is_valid`, `last_synced_at`).
3. `public.instagram_extractions`: histórico e progresso de extrações de perfis concorrentes.
4. `public.instagram_leads`: seguidores capturados (`username`, `pk`, `full_name`, `is_private`, `is_verified`, `is_business`, `phone`, `email`).
5. `public.instagram_campaigns`: campanhas de prospecção (templates, flags das 5 ações, delays min/max, janela de horário e dias permitidos).
6. `public.instagram_dispatches`: fila de envio por lead, com status geral e status individual por etapa (`dm_status`, `follow_status`, `story_status`, `like_status`, `comment_status`).
7. `public.increment_extraction_count(ext_id, added_count, new_cursor)`: RPC atômica para atualizar contagem e cursor sem conflito de concorrência.

### 1.3. Backend Next.js (`lib/instagram-extension-auth.ts` + `app/api/instagram/...`)
- **Autenticação & CORS (`lib/instagram-extension-auth.ts`):** valida `Authorization: Bearer pk_live_...` contra `public.api_keys` usando `SUPABASE_SERVICE_ROLE_KEY`, e injeta headers CORS em todas as rotas (`OPTIONS`, `GET`, `POST`, `DELETE`).
- **14 Rotas de API já criadas:**
  - `GET /api/instagram/ping` — Valida chave e retorna usuário/workspace;
  - `GET / POST / DELETE /api/instagram/keys` — Gerencia API Keys do usuário logado no painel web;
  - `POST /api/instagram/session/sync` — Salva/atualiza a conta do Instagram sincronizada;
  - `POST /api/instagram/extractions/start` — Inicia registro de extração;
  - `POST /api/instagram/extractions/batch` — Salva lotes de leads em `instagram_leads` e atualiza contagem;
  - `POST /api/instagram/extractions/pause` — Salva pausa e cursor `last_max_id`;
  - `POST /api/instagram/extractions/finish` — Finaliza/cancela extração;
  - `GET /api/instagram/campaigns/active` — Lista campanhas ativas com métricas (`total`, `sent`, `errors`, `remaining`);
  - `GET /api/instagram/campaigns/check-status` — Valida se a campanha está ativa e dentro do horário (`America/Sao_Paulo`) e dias permitidos;
  - `GET /api/instagram/campaigns/next-lead` — Retorna próximo lead `pending` e trava como `sending` (com recuperação automática de `sending` travados há >15 min);
  - `POST /api/instagram/campaigns/mark-dm-sent` — Checkpoint imediato anti-loop após envio da DM;
  - `POST /api/instagram/campaigns/mark-sent` — Conclui lead com o status das 5 etapas;
  - `POST /api/instagram/campaigns/mark-error` — Registra erro e invalida a sessão em `instagram_accounts` se `session_invalid = true`;
  - `GET /api/instagram/campaigns/stats` — Retorna contagem agrupada de erros (`breakdown`).

---

## 2. O que você precisa fazer agora (Checklist Passo a Passo)

### Passo 1 — Aplicar a Migration no Supabase
1. Acesse o **SQL Editor** do seu projeto Supabase.
2. Copie e execute o conteúdo completo de `supabase/migrations/20261124_instagram_extension.sql`.
3. Confirme nas variáveis de ambiente de produção (`.env` / Portainer) que `SUPABASE_SERVICE_ROLE_KEY` está preenchida corretamente.

---

### Passo 2 — Atualizar o Menu Lateral (`components/app-sidebar.tsx`)
Hoje a barra lateral possui itens como `Dashboard`, `Leads`, `CRM`, `Campanhas`, `Conexões`, `Agente IA`, `Ferramentas`, etc.
Para o cliente acessar os novos recursos do Instagram, adicione novas rotas ou sub-abas:

- **Opção A (Seção dedicada no menu):**
  - `Instagram — Conexão` → `/instagram/conexoes` (ou aba dentro de `/conexoes`)
  - `Instagram — Extrações & Leads` → `/instagram/leads` (ou aba dentro de `/leads`)
  - `Instagram — Campanhas` → `/instagram/campanhas` (ou aba dentro de `/campanhas`)
- **Observação:** A extensão possui o botão **"Abrir Campanhas no Painel"** apontando para `${panelUrl}/campanhas`. Se você mantiver a aba de Instagram dentro de `/campanhas` (ou redirecionar), o atalho da extensão já cai no lugar certo.

---

### Passo 3 — Criar as 3 Telas / Abas para o Cliente no Painel

#### Tela 1: Conexão da Extensão & Conta Instagram (em `/conexoes` ou `/instagram/conexoes`)
O que essa tela deve exibir e fazer:
1. **Gerenciador de API Key:**
   - Lista as chaves via `GET /api/instagram/keys`.
   - Botão **"Gerar nova API Key"** chamando `POST /api/instagram/keys`.
   - Modal/alerta exibindo a chave `pk_live_...` gerada **uma única vez** com botão de copiar, explicando que ela deve ser colada nas Configurações (⚙) da extensão junto com a URL `https://app.prospektia.com`.
   - Botão de revogar/excluir chave (`DELETE /api/instagram/keys?id=...`).
2. **Status da Conta Instagram Sincronizada:**
   - Consulta `supabase.from('instagram_accounts').select('ig_username, is_valid, last_synced_at')`.
   - Mostra badge verde (`Conectada: @usuario`) ou vermelha (`Sessão expirada — sincronize novamente pela extensão`).
3. **Download / Guia da Extensão:**
   - Link para baixar o pacote `.zip` da extensão `ProspektIA-Insta` e instruções em 3 passos (semelhante ao que você já usa com `NEXT_PUBLIC_MAPS_EXTENSION_URL`).

#### Tela 2: Extrações e Leads Capturados (em `/leads` ou `/instagram/leads`)
O que essa tela deve exibir e fazer:
1. **Painel de Extrações (`instagram_extractions`):**
   - Lista todas as extrações do cliente com nome da lista, `@perfil_alvo`, barra de progresso (`captured_count` / `target_followers_count`), status (`running`, `paused`, `finished`, `cancelled`, `error`) e data.
   - Atualização automática (polling a cada 5s enquanto houver extração `running` ou botão "Atualizar").
2. **Tabela de Leads do Instagram (`instagram_leads`):**
   - Filtro por extração (`extraction_id`) e busca por `@username` / `full_name`.
   - Colunas: `@username` (com link externo para `https://instagram.com/{username}`), Nome Completo, Tipo (`Privado`, `Verificado`, `Business`), Data de captura.
   - Ações em lote:
     - **Exportar CSV**;
     - **Criar Campanha com esta Lista** (leva para o criador de campanha já selecionando esses leads);
     - **Enviar para o CRM principal** (caso queira copiar leads selecionados para a tabela de CRM existente).

#### Tela 3: Campanhas & Fila de Disparo (em `/campanhas` ou `/instagram/campanhas`)
O que essa tela deve exibir e fazer:
1. **Modal / Formulário "Nova Campanha Instagram":**
   - **Nome da Campanha** (`name`);
   - **Seleção da Fonte de Leads:** escolher uma extração (`instagram_extractions`) ou leads específicos de `instagram_leads` (opcionalmente filtrando perfis públicos/privados/business);
   - **Mensagem Principal de Direct (`message_template`):** textarea com suporte a variáveis como `{{nome}}`, `{{primeiro_nome}}`, `{{username}}`;
   - **Ações de Engajamento Humanizado (switches):**
     - `action_follow` — Seguir o perfil após enviar DM;
     - `action_like_post` — Curtir a última publicação/reel;
     - `action_comment_post` + campo `comment_template` — Comentar na última publicação;
     - `action_reply_story` + campo `story_reply_template` — Responder caso o lead tenha Story ativo;
   - **Cadência e Segurança:**
     - Delay mínimo e máximo entre leads em minutos (`min_delay_min` padrão 3, `max_delay_min` padrão 8);
     - Horário permitido (`start_hour` e `end_hour`, ex: 08:00 às 21:00) e dias da semana (`allowed_days`).
   - **Ao salvar a campanha:**
     1. Insere o registro em `public.instagram_campaigns` com `status = 'active'` (ou `'draft'`);
     2. Renderiza as variáveis de cada lead selecionado e faz `insert` em lote na tabela `public.instagram_dispatches` (`campaign_id`, `user_id`, `lead_id`, `lead_username`, `message_rendered`, `story_reply_rendered`, `comment_rendered`, `status: 'pending'`).
2. **Lista e Monitoramento de Campanhas:**
   - Cards mostrando `Enviados`, `Erros`, `Pendentes` e barra de progresso.
   - Botão **Pausar / Ativar** (atualiza `instagram_campaigns.status` entre `'paused'` e `'active'` — a extensão respeita na hora via `/check-status`).
   - Visão detalhada de logs (`instagram_dispatches`): mostra cada `@lead_username`, status geral, horário de envio (`sent_at`), motivo do erro (`error_message`) e badges das 5 ações (`DM`, `Follow`, `Story`, `Like`, `Comentário`).

---

## 3. Fluxo Operacional Completo (Ponta a Ponta)

1. Cliente entra no painel `app.prospektia.com` → vai em **Conexões** → gera uma **API Key**.
2. Cliente instala a extensão `ProspektIA-Insta` no Chrome → abre **Configurações (⚙)** → cola URL + API Key → clica em **Validar e Salvar**.
3. Cliente abre o Instagram logado na conta de prospecção → clica na extensão → clica em **Sincronizar Conta**.
4. Cliente navega até o perfil de um concorrente → abre a extensão → define limite/delay → clica em **Iniciar Extração** (os leads aparecem na hora na tela de **Leads do Instagram** no SaaS).
5. No painel SaaS, cliente cria uma **Campanha Instagram** escolhendo a lista extraída, escreve as mensagens e ativa.
6. Cliente volta na extensão, vai na aba **Disparo & Campanhas**, vê a campanha ativa e clica em **Iniciar Disparo**. O progresso e os resultados de cada lead atualizam em tempo real tanto na extensão quanto no painel web.
