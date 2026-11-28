export type PlanFeatureKey =
  | "extractor_maps"
  | "extractor_instagram"
  | "campaigns_instagram"
  | "extractor_cnpj"
  | "agent_atendimento"
  | "agent_prospeccao"
  | "agent_agendamento"
  | "connections_whatsapp"
  | "campaigns_whatsapp"
  | "crm_kanban"

export interface PlanFeatureMeta {
  key: PlanFeatureKey
  label: string
  description: string
  category: "Extratores" | "Instagram" | "Agentes IA" | "Sistema"
}

export const PLAN_FEATURES: PlanFeatureMeta[] = [
  {
    key: "extractor_maps",
    label: "Extrator Google Maps",
    description: "Permite baixar e usar a extensão de extração do Google Maps.",
    category: "Extratores",
  },
  {
    key: "extractor_cnpj",
    label: "Extrator CNPJ Finder",
    description: "Permite baixar e usar a extensão de busca corporativa por CNPJ.",
    category: "Extratores",
  },
  {
    key: "extractor_instagram",
    label: "Instagram — Conexão, Extensão & Leads",
    description: "Libera o download da extensão Instagram, API Keys, conexão de conta e extrações de seguidores.",
    category: "Instagram",
  },
  {
    key: "campaigns_instagram",
    label: "Instagram — Campanhas Direct",
    description: "Libera a criação e disparo automático de campanhas de Direct, curtidas e stories no Instagram.",
    category: "Instagram",
  },
  {
    key: "agent_atendimento",
    label: "Agente IA — Atendimento WhatsApp",
    description: "Configuração e uso do SDR de Atendimento no WhatsApp.",
    category: "Agentes IA",
  },
  {
    key: "agent_prospeccao",
    label: "Agente IA — Prospecção Ativa",
    description: "Configuração e uso do agente de Outbound / Prospecção Ativa.",
    category: "Agentes IA",
  },
  {
    key: "agent_agendamento",
    label: "Agente IA — SDR Agendamento",
    description: "Agente integrado ao Google Agenda para agendamento automático.",
    category: "Agentes IA",
  },
  {
    key: "connections_whatsapp",
    label: "Conexões WhatsApp (QR & Webhook)",
    description: "Libera a aba de conexão WhatsApp via QR Code e configuração de Webhooks.",
    category: "Sistema",
  },
  {
    key: "campaigns_whatsapp",
    label: "Campanhas WhatsApp",
    description: "Disparos em lote agendados pelo painel no WhatsApp.",
    category: "Sistema",
  },
  {
    key: "crm_kanban",
    label: "Leads & CRM Kanban",
    description: "Gestão de leads, pastas e funil Kanban.",
    category: "Sistema",
  },
]

export type PlanFeaturesMap = Partial<Record<PlanFeatureKey, boolean>>

export interface PlanRecord {
  id: string
  slug: string
  name: string
  description: string
  price_cents: number
  checkout_url: string
  features: PlanFeaturesMap
  is_active: boolean
  sort_order: number
}

export interface AppTutorialRecord {
  id: string
  route_key: string
  label: string
  youtube_url: string
  is_active: boolean
}

export interface AppToolRecord {
  id: string
  slug: string
  name: string
  description: string
  image_url: string
  tag: string
  version: string
  download_type: "vps" | "external"
  file_name: string | null
  file_size_bytes: number
  external_url: string
  tutorial_youtube_url: string
  required_feature: PlanFeatureKey | null
  is_active: boolean
  sort_order: number
}

export const DEFAULT_FALLBACK_FEATURES: Record<PlanFeatureKey, boolean> = {
  extractor_maps: true,
  extractor_instagram: true,
  campaigns_instagram: true,
  extractor_cnpj: true,
  agent_atendimento: true,
  agent_prospeccao: true,
  agent_agendamento: true,
  connections_whatsapp: true,
  campaigns_whatsapp: true,
  crm_kanban: true,
}

export function hasPlanFeature(
  features: PlanFeaturesMap | null | undefined,
  feature: PlanFeatureKey | null | undefined,
  isAdmin = false
): boolean {
  if (isAdmin || !feature) return true
  if (!features) return true
  if (feature === "campaigns_instagram" && features.campaigns_instagram === undefined) {
    return Boolean(features.extractor_instagram)
  }
  if (feature === "connections_whatsapp" && features.connections_whatsapp === undefined) {
    return true
  }
  return Boolean(features[feature])
}

export function formatPriceBRL(priceCents: number): string {
  const value = (Number(priceCents) || 0) / 100
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB", "TB"]
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / Math.pow(1024, idx)
  return `${value.toFixed(idx === 0 ? 0 : 2)} ${units[idx]}`
}
