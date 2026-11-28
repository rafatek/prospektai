import { toast } from "sonner"

/**
 * Copia texto para a área de transferência com fallback para contextos HTTP locais.
 */
export function copyTextWithToast(text: string, successMessage = "Copiado para a área de transferência!") {
  if (!text) return

  if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(successMessage))
      .catch(() => fallbackCopy(text, successMessage))
  } else {
    fallbackCopy(text, successMessage)
  }
}

function fallbackCopy(text: string, successMessage: string) {
  try {
    const textArea = document.createElement("textarea")
    textArea.value = text
    textArea.style.position = "fixed"
    textArea.style.left = "-9999px"
    document.body.appendChild(textArea)
    textArea.focus()
    textArea.select()
    document.execCommand("copy")
    document.body.removeChild(textArea)
    toast.success(successMessage)
  } catch {
    toast.error("Não foi possível copiar automaticamente. Copie manualmente.")
  }
}

/**
 * Resolve blocos de Spintax como `{Oi|Olá|Tudo bem}` escolhendo uma opção aleatória.
 * Ignora chaves duplas de variáveis (`{{nome}}`).
 */
export function resolveSpintax(input: string): string {
  if (!input) return ""
  let result = input
  let safety = 0

  // Substitui apenas chaves simples `{a|b|c}` sem pegar `{{variavel}}`
  const spintaxRegex = /(?<!\{)\{([^{}]+)\}(?!\})/g
  while (spintaxRegex.test(result) && safety < 10) {
    result = result.replace(spintaxRegex, (_match, group: string) => {
      const options = group.split("|")
      if (options.length <= 1) return group
      return options[Math.floor(Math.random() * options.length)]
    })
    safety++
  }

  return result
}

/**
 * Escolhe uma variação de forma balanceada para distribuir entre todos os leads da fila.
 */
export function pickBalancedVariation(variations: string[], leadIndex: number): string {
  const valid = variations.map((v) => v.trim()).filter(Boolean)
  if (valid.length === 0) return ""
  if (valid.length === 1) return valid[0]
  return valid[leadIndex % valid.length]
}

/**
 * Renderiza Spintax e variáveis dinâmicas de templates do Instagram.
 * Suporta {{nome}}, {{primeiro_nome}} e {{username}}, além de {opção A|opção B}.
 */
export function renderInstagramTemplate(
  template: string,
  lead: { username: string; full_name?: string | null }
): string {
  const cleanUsername = (lead.username || "").replace(/^@/, "").trim()
  const fullName = (lead.full_name || "").trim() || cleanUsername
  const firstName = fullName.split(/\s+/)[0] || cleanUsername

  const spun = resolveSpintax(template)

  return spun
    .replace(/\{\{\s*nome\s*\}\}/gi, fullName)
    .replace(/\{\{\s*primeiro_nome\s*\}\}/gi, firstName)
    .replace(/\{\{\s*username\s*\}\}/gi, cleanUsername)
}

export const INSTAGRAM_ERROR_LABELS: Record<string, string> = {
  perfil_nao_encontrado: "Perfil não encontrado ou removido",
  sem_botao_mensagem_nem_menu: 'Sem botão de mensagem nem menu "..."',
  menu_sem_enviar_mensagem: 'Perfil restrito (sem "Enviar mensagem")',
  campo_texto_nao_encontrado: "Campo de texto do Direct não abriu",
  botao_enviar_nao_encontrado: "Botão Enviar não apareceu",
  campo_nao_esvaziou: "Mensagem pode não ter sido enviada",
  sessao_deslogada: "Instagram deslogado — sincronize novamente",
  sessao_deslogada_url: "Redirecionado para tela de login do Instagram",
  sessao_deslogada_redirect: "Sessão inválida (redirect para login)",
  captcha_detectado: "Instagram exigiu Captcha",
  verificacao_seguranca: "Instagram exigiu verificação de segurança",
  acao_bloqueada: "Ação temporariamente bloqueada pelo Instagram",
  conta_suspensa: "Conta do Instagram suspensa ou restringida",
  aba_nao_carregou: "Página do Instagram não carregou a tempo",
  skipped_no_story: "Sem Story ativo no momento",
  skipped_no_posts: "Perfil sem publicações disponíveis",
  perfil_nao_recarregou: "Perfil não recarregou entre etapas",
  post_nao_carregou: "Publicação não carregou a tempo",
  follow_nao_confirmou: "Clique em Seguir não foi confirmado",
  like_nao_confirmou: "Curtida não foi confirmada",
  comentarios_desativados: "Comentários desativados neste post",
  comentario_nao_publicou: "Comentário não foi publicado",
}

export function translateInstagramError(code?: string | null): string {
  if (!code) return "Erro desconhecido"
  return INSTAGRAM_ERROR_LABELS[code] || code
}

export function formatDateTimeBR(iso?: string | null): string {
  if (!iso) return "—"
  try {
    return new Date(iso).toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return iso
  }
}
