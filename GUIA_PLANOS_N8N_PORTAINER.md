# Guia Completo — Planos Dinâmicos, Experiência do Usuário, n8n + Kiwify e Deploy no Portainer (VPS 50 GB)

Este documento explica em detalhes:
1. **O que mudou na experiência do usuário final** (planos, bloqueios, ferramentas, agentes IA, tutoriais e conta).
2. **Como integrar o n8n + Kiwify** para liberar, trocar (upgrade/downgrade) e bloquear planos automaticamente no Supabase.
3. **Como configurar o Portainer e o armazenamento de 50 GB na VPS** passo a passo para subir o sistema sem perder arquivos nos deploys.

---

## 1. O que foi feito na parte do Usuário

Anteriormente, o sistema tratava todos os assinantes de forma fixa (como `"Membro Start"` e `"R$ 97,00/mês"`). Agora tudo passa a ser dinâmico com base no plano vinculado ao usuário.

### 1.1. Fluxo de verificação quando o usuário entra no painel
1. **Guarda de Assinatura (`components/subscription-guard.tsx`)**:
   - Verifica se o usuário está autenticado e consulta `public.profiles` (`subscription_status`, `full_name`, `server_id`).
   - Libera o acesso completo ao painel quando `subscription_status` é `"active"`.
   - Se a assinatura não estiver ativa, o usuário só consegue acessar `/conta`, `/suporte` e `/login`.
   - Mantém a trava de servidor (`server_id` vs `NEXT_PUBLIC_SERVER_ID`) e o bypass de suporte (`turbodigital.suporte@gmail.com`).
2. **Contexto Dinâmico de Plano (`components/plan-provider.tsx`)**:
   - Carregado em todo o dashboard através de `app/(dashboard)/layout.tsx`.
   - Lê `plan_slug`, `subscription_status` e `is_admin` de `public.profiles`.
   - Busca os planos ativos em `public.plans`, os tutoriais por rota em `public.app_tutorials` e as ferramentas cadastradas em `public.app_tools`.
   - Caso o usuário seja Admin (`is_admin = true`), todas as funcionalidades ficam liberadas automaticamente para administração e testes.

### 1.2. Como cada tela se comporta para o cliente

| Área do Sistema | Comportamento para o Usuário |
| :--- | :--- |
| **Menu Lateral (`components/app-sidebar.tsx`)** | Exibe no rodapé `Membro <Nome do Plano>` (ex.: `Membro Start`, `Membro Pro`, `Membro Pro 2`) ou `Administrador`. Itens restritos ao plano (como **Instagram** e **CRM** caso desativados no plano) exibem um ícone de cadeado (`Lock`). |
| **Tutorial do Cabeçalho (`components/app-header.tsx`)** | O botão de tutorial em vídeo no topo de cada tela busca automaticamente o link do YouTube cadastrado na tabela `app_tutorials` para a rota atual (editável pelo Admin em `/admin` -> aba **Tutoriais**, sem precisar reiniciar ou redeployar a VPS). |
| **Minha Conta (`app/(dashboard)/conta/page.tsx`)** | Mostra dinamicamente: nome do plano atual, valor mensal formatado em BRL, status da assinatura, lista visual de todos os 8 recursos do sistema (check verde para liberados e cadeado riscado para bloqueados), botão **Fazer Upgrade para &lt;Plano Superior&gt;** apontando para o `checkout_url` da Kiwify configurado no plano superior, e botão **Gerenciar Assinatura**. |
| **Ferramentas (`app/(dashboard)/ferramentas/page.tsx`)** | Lista as ferramentas ativas de `app_tools`. Se a permissão `required_feature` da ferramenta estiver liberada no plano do usuário, o botão **OBTER** inicia o download direto do arquivo hospedado na VPS (`/api/tools/download/<arquivo>`) ou abre o link externo. Se estiver bloqueada para o plano atual, o card exibe o selo **Exclusivo &lt;Plano&gt;** e o botão direciona para o link da Kiwify do plano que libera a ferramenta. |
| **Central de Agentes IA (`app/(dashboard)/agente/page.tsx`)** | Controla separadamente os 3 agentes: **Atendimento** (`agent_atendimento`), **Prospecção Ativa** (`agent_prospeccao`) e **SDR de Agendamento** (`agent_agendamento`). Se o plano do cliente não incluir determinado agente, o botão **Configurar Agente** é substituído por **Liberar no Upgrade** com link direto para o checkout Kiwify correspondente. |
| **Módulo Instagram (`/instagram/*` e abas em `/conexoes`, `/leads`, `/campanhas`)** | Protegido pelo componente `<PlanGate feature="extractor_instagram">`. Se o plano não incluir Instagram, o usuário vê um card explicativo com botão **Fazer Upgrade Agora**. Além disso, o backend das rotas da extensão (`lib/instagram-extension-auth.ts`) também bloqueia com **HTTP 403** caso o `plan_slug` do usuário não tenha `extractor_instagram: true`. |
| **Download de Arquivos da VPS (`/api/tools/download/[filename]`)** | A rota de download valida sessão autenticada, `subscription_status` (`active` ou `trialing`) e se o `plan_slug` do usuário tem acesso à `required_feature` vinculada ao arquivo em `app_tools`. Ou seja, mesmo que alguém copie a URL direta de download, não consegue baixar sem ter o plano compatível. |

---

## 2. Como Integrar n8n + Kiwify com o Sistema

### 2.1. O que precisa existir no banco (Pré-requisito)
Antes de conectar o n8n, execute a migration no **SQL Editor** do Supabase:
- Arquivo: `supabase/migrations/20261127_plans_tutorials_tools.sql`

Essa migration cria:
- `public.plans`: catálogo dos seus planos (`slug`, `name`, `price_cents`, `checkout_url`, `features`, etc.).
- `public.profiles.plan_slug`: coluna de texto (padrão `'start'`) que define qual plano aquele usuário possui. Há uma trigger (`trg_profiles_normalize_plan`) que sempre converte para minúsculas e remove espaços extras.
- `public.app_tutorials`: links do YouTube por rota.
- `public.app_tools`: extensões/ferramentas disponíveis para download.

### 2.2. Quais colunas o n8n precisa atualizar em `public.profiles`

Quando a Kiwify enviar um webhook para o seu n8n, você só precisa atualizar **duas colunas** na linha do cliente em `public.profiles`:

1. **`subscription_status`**
   - `"active"` -> quando a compra for aprovada ou a assinatura for renovada (**recomendado usar `"active"` porque o `SubscriptionGuard` do painel libera o acesso quando `subscription_status === "active"`**).
   - `"inactive"` (ou `"canceled"` / `"past_due"`) -> quando houver reembolso, chargeback, atraso ou cancelamento.

2. **`plan_slug`**
   - Deve ser **exatamente o mesmo `slug`** cadastrado no painel `/admin` -> aba **Planos**.
   - Exemplos:
     - `"start"`
     - `"pro"`
     - `"pro2"` (ou qualquer outro plano novo que você criar no `/admin`)

Exemplo do JSON que o n8n grava em `public.profiles`:
```json
{
  "subscription_status": "active",
  "plan_slug": "pro"
}
```

### 2.3. Mapa das Permissões (`features`) dos Planos
Quando você cria ou edita um plano no `/admin`, essas são as chaves booleanas salvas no campo `features` (JSONB) de `public.plans`:

| Chave (`PlanFeatureKey`) | O que libera no sistema |
| :--- | :--- |
| `extractor_maps` | Ferramenta / Extensão Google Maps Extractor |
| `extractor_instagram` | Módulo Instagram completo (Conexão, Leads, Campanhas Direct, Extensão e API) |
| `extractor_cnpj` | Ferramenta / Extensão CNPJ Finder |
| `agent_atendimento` | Agente IA — Atendimento WhatsApp |
| `agent_prospeccao` | Agente IA — Prospecção Ativa (Outbound) |
| `agent_agendamento` | Agente IA — SDR de Agendamento |
| `campaigns_whatsapp` | Permissão lógica de Campanhas WhatsApp |
| `crm_kanban` | Permissão lógica de Leads & CRM Kanban |

> Sempre que você alterar qualquer switch no `/admin` ou criar um plano novo (ex.: `pro2`) e clicar em salvar, os usuários vinculados àquele `plan_slug` passam a obedecer às novas regras imediatamente ao atualizar a página.

### 2.4. Passo a passo do fluxo recomendado no n8n

#### Passo 1 — Nó Webhook (Gatilho da Kiwify)
- Crie um Webhook no n8n (`POST`) e cadastre a URL na **Kiwify -> Apps -> Webhooks** marcando os eventos:
  - Compra aprovada (`paid` / `order_approved`)
  - Assinatura renovada (`subscription_renewed`)
  - Assinatura cancelada (`subscription_canceled`)
  - Compra reembolsada / Chargeback (`order_refunded`, `chargedback`)
  - Assinatura atrasada (`subscription_late`)

#### Passo 2 — Identificar Evento e Produto (Switch / Set)
No payload enviado pela Kiwify, capture:
- **E-mail do comprador**: normalmente `Customer.email` (padronize com `.trim().toLowerCase()`).
- **Nome / Telefone**: `Customer.full_name` e `Customer.mobile`.
- **Evento**: `webhook_event_type` (ou `order_status`).
- **Produto / Plano comprado**: `Product.product_id` (ou `Product.product_name` / `Subscription.plan.id`).

Crie uma regra (nó `Switch` ou `Code`) mapeando o ID do produto/oferta na Kiwify para o `plan_slug`:
- Produto Start na Kiwify -> `plan_slug = "start"`
- Produto Pro na Kiwify -> `plan_slug = "pro"`
- Produto Pro 2 na Kiwify -> `plan_slug = "pro2"`

E defina o status:
- Se evento for compra aprovada / renovada -> `subscription_status = "active"`
- Se evento for cancelamento / reembolso / chargeback / atraso -> `subscription_status = "inactive"`

#### Passo 3 — Garantir que o Usuário Existe no Supabase Auth (para clientes novos)
Se o cliente ainda não tiver conta cadastrada no Supabase:
- Faça uma requisição **HTTP Request** (`POST`) para criar o usuário no Supabase Auth usando sua **Service Role Key**:
  - **URL**: `https://<SEU-PROJETO>.supabase.co/auth/v1/admin/users`
  - **Headers**:
    - `apikey`: `<SUPABASE_SERVICE_ROLE_KEY>`
    - `Authorization`: `Bearer <SUPABASE_SERVICE_ROLE_KEY>`
    - `Content-Type`: `application/json`
  - **Body**:
    ```json
    {
      "email": "cliente@email.com",
      "password": "<SENHA_GERADA_OU_PADRAO>",
      "email_confirm": true,
      "user_metadata": {
        "full_name": "Nome do Cliente",
        "whatsapp": "5511999999999"
      }
    }
    ```
- Caso o usuário já exista (ex.: ele já tinha o plano `start` e comprou o upgrade para `pro`), essa chamada retornará erro de usuário já existente — configure o nó HTTP Request com **Continue On Fail** ativado para seguir direto para o passo de atualização do `profiles`.

#### Passo 4 — Atualizar `public.profiles` no Supabase
Use o nó **Supabase -> Update Row** (ou HTTP Request `PATCH` na REST API com a Service Role Key):
- **Tabela**: `profiles`
- **Filtro**: `email` = `{{ $json.customer_email }}`
- **Campos para atualizar**:
  ```json
  {
    "subscription_status": "{{ $json.subscription_status }}",
    "plan_slug": "{{ $json.plan_slug }}"
  }
  ```
- Se quiser garantir também `full_name` e `whatsapp` no primeiro acesso, envie junto caso ainda não estejam preenchidos.

#### Passo 5 — Fluxo de Upgrade pelo Painel
1. No painel `/admin` -> aba **Planos**, edite o plano `pro` (ou `pro2`) e cole o **Link de Checkout da Kiwify** daquele plano no campo `checkout_url`.
2. Quando um usuário do plano `start` tentar acessar o **Instagram**, um **Agente IA** bloqueado ou uma **Ferramenta** exclusiva, ou clicar em **Fazer Upgrade** em **Minha Conta**, ele será enviado diretamente para esse link da Kiwify.
3. Assim que pagar com o mesmo e-mail da conta, a Kiwify dispara o webhook -> o n8n atualiza `plan_slug = "pro"` e `subscription_status = "active"` em `public.profiles` -> o usuário já entra com tudo liberado.

---

## 3. Passo a Passo Detalhado no Portainer para Subir na VPS

Como os arquivos pesados de ferramentas/extensões ficam salvos **em disco na própria VPS** (e não no Supabase Free de 1 GB), é essencial configurar um **Volume Persistente (Bind Mount)** no Docker/Portainer. Sem esse volume, ao recriar ou atualizar o container no Portainer, os arquivos enviados pelo `/admin` seriam apagados.

### 3.1. Como funciona o limite de 50 GB e a memória da VPS
- No `Dockerfile` e em `lib/vps-storage.ts`, o diretório padrão dentro do container é `/app/storage/tools` (`TOOLS_UPLOAD_DIR=/app/storage/tools`) e a cota máxima é **50 GB** (`TOOLS_MAX_STORAGE_GB=50`).
- **Não consome memória RAM**: tanto o upload (`/api/admin/tools/upload`) quanto o download (`/api/tools/download/[filename]`) funcionam via **Node.js Streams** (`Readable.fromWeb` + `pipeline` e `fs.createReadStream`). O arquivo vai direto da rede para o disco sem ficar carregado na RAM.
- **Proteção de disco**: antes de gravar qualquer arquivo, o backend soma o espaço ocupado em `/app/storage/tools` + tamanho do arquivo enviado. Se passar de 50 GB, retorna HTTP `413` e impede que o sistema lote os 100 GB da VPS.

---

### 3.2. Passo 1 — Criar a pasta na VPS e ajustar permissões (via SSH)

Acesse sua VPS via SSH (terminal) e execute exatamente estes comandos:

```bash
mkdir -p /opt/prospektia/storage/tools
chown -R 1001:1001 /opt/prospektia/storage
chmod -R 755 /opt/prospektia/storage
```

> **Por que `chown -R 1001:1001` é obrigatório?**
> No `Dockerfile`, a aplicação Next.js roda com o usuário sem privilégios `nextjs` (`UID 1001`, `GID 1001`). Se a pasta `/opt/prospektia/storage` ficar pertencendo ao usuário `root`, o painel `/admin` vai falhar com erro de permissão (`EACCES: permission denied`) na hora de salvar extensões na VPS.

---

### 3.3. Passo 2 — Atualizar o código na VPS e gerar a nova imagem

1. Envie as alterações atualizadas do projeto para a sua VPS (via `git pull`, SFTP ou repositório conectado ao Portainer).
2. Se você faz o build manualmente via SSH antes de atualizar no Portainer:
   ```bash
   cd /caminho/do/prospektai
   docker build -t prospektia-app:latest .
   ```
   *(Se o seu Portainer faz o build direto de um repositório Git pela opção **Stack -> Repository**, o próprio Portainer executará esse `Dockerfile` automaticamente ao clicar em **Pull and redeploy** / **Update the stack**.)*

---

### 3.4. Passo 3 — Configurar no Portainer

Escolha a opção equivalente à forma como você gerencia o ProspektIA no Portainer:

#### Opção A: Usando **Stacks** (Docker Compose no Portainer) — *Recomendado*
1. No Portainer, entre em **Stacks** e selecione a sua stack do ProspektIA (ou clique em **+ Add stack**).
2. No editor **Web editor** (ou no `docker-compose.yml` do seu repositório), configure o serviço garantindo as variáveis de ambiente e o volume `/opt/prospektia/storage:/app/storage`:

```yaml
services:
  prospektia-app:
    build: .
    # ou image: prospektia-app:latest (se você já buildou manualmente)
    container_name: prospektia-app
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - TOOLS_UPLOAD_DIR=/app/storage/tools
      - TOOLS_MAX_STORAGE_GB=50
      - NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
      - NEXT_PUBLIC_SUPABASE_ANON_KEY=SUA_ANON_KEY
      - SUPABASE_SERVICE_ROLE_KEY=SUA_SERVICE_ROLE_KEY
      - NEXT_PUBLIC_APP_URL=https://app.prospektia.com
      - NEXT_PUBLIC_KIWIFY_CHECKOUT_URL=https://pay.kiwify.com.br/SEU_LINK_PADRAO
    volumes:
      - /opt/prospektia/storage:/app/storage
```

> **Atenção se você usa Traefik no Portainer (Swarm ou Standalone):**
> Se você já tem `labels` do Traefik e `networks` configuradas na sua stack atual, **mantenha suas `labels` e `networks` intactas** e apenas adicione:
> - As variáveis `TOOLS_UPLOAD_DIR=/app/storage/tools` e `TOOLS_MAX_STORAGE_GB=50` em `environment`
> - A linha `- /opt/prospektia/storage:/app/storage` em `volumes`

3. Clique em **Update the stack** (marque **Re-pull image and redeploy** se aplicável, ou recrie com a nova imagem).

---

#### Opção B: Editando um **Container** avulso no Portainer
Se você subiu o ProspektIA direto em **Containers** (sem Stack):
1. No Portainer, vá em **Containers** -> clique no container `prospektia-app`.
2. Clique no botão **Duplicate/Edit** no topo.
3. Desça até **Advanced container settings**:
   - **Aba Env**:
     - Confirme `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` (obrigatória para rotas admin e download/extensão!).
     - Adicione:
       - `TOOLS_UPLOAD_DIR` = `/app/storage/tools`
       - `TOOLS_MAX_STORAGE_GB` = `50`
   - **Aba Volumes**:
     - Clique em **+ map additional volume**.
     - Em **container**: digite `/app/storage`
     - Selecione **Bind** (em vez de Volume).
     - Em **host**: digite `/opt/prospektia/storage`
     - Deixe marcado **Writable**.
4. Clique em **Deploy the container** e confirme a substituição do container antigo (**Replace**).

---

### 3.5. Passo 4 — Liberar arquivos grandes no Proxy Reverso (Nginx / Traefik)

Se você pretende subir arquivos maiores que **1 MB** (ex.: arquivos `.zip` de 20 MB, 100 MB, 500 MB) pelo painel `/admin`, verifique o proxy reverso na frente do Portainer:

- **Se usar Nginx / Nginx Proxy Manager**:
  O Nginx bloqueia uploads acima de `1 MB` por padrão (`413 Request Entity Too Large`). Adicione na configuração do domínio (ou aba **Custom Nginx Configuration / Advanced** do NPM):
  ```nginx
  client_max_body_size 500M;
  proxy_read_timeout 300s;
  proxy_send_timeout 300s;
  ```
- **Se usar Traefik**:
  Por padrão o Traefik não impõe limite de 1 MB, a menos que você tenha um middleware `buffering` com `maxRequestBodyBytes`. Se tiver, aumente ou remova para a rota da aplicação.

---

### 3.6. Checklist Rápido de Validação Pós-Deploy

1. **Banco de dados**:
   - [ ] Migration `supabase/migrations/20261127_plans_tutorials_tools.sql` executada no SQL Editor do Supabase.
   - [ ] Tabelas `plans`, `app_tutorials`, `app_tools` e coluna `profiles.plan_slug` visíveis no Table Editor do Supabase.
2. **Permissões no Admin (`/admin`)**:
   - [ ] Aba **Planos**: conferir planos `start` e `pro`, cadastrar os `checkout_url` da Kiwify e testar criação/edição se desejar (ex.: `pro2`).
   - [ ] Aba **Tutoriais**: conferir/atualizar os links de YouTube das abas.
   - [ ] Aba **Ferramentas**: verificar se a barra mostra `0 B / 50 GB` e fazer o upload de uma extensão `.zip`/`.crx` para confirmar que grava em `/opt/prospektia/storage/tools` na VPS (você pode rodar `ls -la /opt/prospektia/storage/tools` no SSH para ver o arquivo lá fora do container).
3. **Teste como Usuário**:
   - [ ] Alterar um usuário de teste para `plan_slug = 'start'` no `/admin -> Usuários` e confirmar que Instagram e agentes exclusivos do `pro` aparecem bloqueados com o botão de upgrade da Kiwify.
   - [ ] Trocar para `plan_slug = 'pro'` e confirmar que todas as abas, agentes e downloads da VPS funcionam imediatamente.
