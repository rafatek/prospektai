"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useSearchParams } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Progress } from "@/components/ui/progress"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Plus,
  Play,
  Pause,
  Trash2,
  Loader2,
  RefreshCw,
  Instagram,
  ListChecks,
  ExternalLink,
  Search,
  RotateCcw,
  UserPlus,
  Heart,
  MessageSquare,
  Sparkles,
  Clock,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Eye,
  Pencil,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import {
  formatDateTimeBR,
  pickBalancedVariation,
  renderInstagramTemplate,
  translateInstagramError,
} from "@/lib/instagram-utils"
import type { InstagramExtraction, InstagramLead } from "./instagram-leads-panel"

interface InstagramCampaign {
  id: string
  user_id: string
  name: string
  status: "draft" | "active" | "paused" | "completed"
  message_template: string
  story_reply_template: string | null
  comment_template: string | null
  message_variations?: string[] | null
  comment_variations?: string[] | null
  story_reply_variations?: string[] | null
  action_follow: boolean
  action_like_post: boolean
  action_comment_post: boolean
  action_reply_story: boolean
  min_delay_min: number
  max_delay_min: number
  start_hour: string
  end_hour: string
  allowed_days: number[]
  created_at: string
  stats: {
    total: number
    sent: number
    errors: number
    pending: number
    sending: number
  }
}

interface DispatchLogRow {
  id: string
  campaign_id: string
  lead_username: string
  message_rendered?: string | null
  story_reply_rendered?: string | null
  comment_rendered?: string | null
  status: "pending" | "sending" | "sent" | "error" | "skipped"
  error_message: string | null
  dm_status: string | null
  follow_status: string | null
  story_status: string | null
  like_status: string | null
  comment_status: string | null
  sent_at: string | null
  created_at: string
}

const WEEK_DAYS = [
  { value: 0, label: "Dom" },
  { value: 1, label: "Seg" },
  { value: 2, label: "Ter" },
  { value: 3, label: "Qua" },
  { value: 4, label: "Qui" },
  { value: 5, label: "Sex" },
  { value: 6, label: "Sáb" },
]

const VARIABLES = [
  { token: "{{primeiro_nome}}", label: "Primeiro Nome" },
  { token: "{{nome}}", label: "Nome Completo" },
  { token: "{{username}}", label: "@username" },
]

function ActionMiniBadge({ label, status }: { label: string; status: string | null }) {
  if (!status) {
    return (
      <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground/60 border-border/50">
        {label}: —
      </Badge>
    )
  }

  const normalized = status.toLowerCase()
  const isOk = normalized === "sent" || normalized === "ok" || normalized === "done" || normalized === "success"
  const isSkipped = normalized.startsWith("skipped")
  const isPending = normalized === "pending"

  return (
    <Badge
      variant="outline"
      title={`${label}: ${translateInstagramError(status)}`}
      className={cn(
        "text-[10px] px-1.5 py-0",
        isOk && "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
        isSkipped && "bg-amber-500/10 text-amber-400 border-amber-500/30",
        isPending && "bg-zinc-500/10 text-zinc-400 border-zinc-500/30",
        !isOk && !isSkipped && !isPending && "bg-red-500/10 text-red-400 border-red-500/30"
      )}
    >
      {label}: {isOk ? "OK" : isSkipped ? "Pulado" : isPending ? "Pend." : "Erro"}
    </Badge>
  )
}

interface VariationEditorListProps {
  title: string
  subtitle?: string
  variations: string[]
  activeIdx: number
  setActiveIdx: React.Dispatch<React.SetStateAction<number>>
  onAdd: () => void
  onRemove: (idx: number) => void
  onUpdate: (idx: number, val: string) => void
  onInsertVar: (idx: number, token: string) => void
  placeholderPrefix: string
  rows?: number
  requiredFirst?: boolean
  previewSample?: string
}

function VariationEditorList({
  title,
  subtitle,
  variations,
  activeIdx,
  setActiveIdx,
  onAdd,
  onRemove,
  onUpdate,
  onInsertVar,
  placeholderPrefix,
  rows = 2,
  requiredFirst = false,
  previewSample,
}: VariationEditorListProps) {
  const safeIdx = Math.min(activeIdx, Math.max(0, variations.length - 1))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label className="text-sm font-semibold">
            {title} — {variations.length} {variations.length === 1 ? "modelo" : "variações"}
          </Label>
          {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 text-xs border-pink-500/40 text-pink-400 hover:bg-pink-500/10"
          onClick={onAdd}
        >
          <Plus className="h-3.5 w-3.5" />
          Adicionar exemplo / variação
        </Button>
      </div>

      <div className="flex flex-wrap gap-1">
        {VARIABLES.map((v) => (
          <Button
            key={v.token}
            type="button"
            variant="outline"
            size="sm"
            className="h-6 px-2 text-[11px]"
            onClick={() => onInsertVar(safeIdx, v.token)}
          >
            + {v.label} (no Exemplo #{safeIdx + 1})
          </Button>
        ))}
      </div>

      <div className="space-y-2">
        {variations.map((val, idx) => (
          <div
            key={idx}
            className={cn(
              "rounded-lg border p-2.5 space-y-1.5 bg-background/70 transition-colors",
              safeIdx === idx ? "border-pink-500/50" : "border-border"
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-muted-foreground">
                Exemplo / Variação #{idx + 1} {requiredFirst && idx === 0 && "*"}
              </span>
              {variations.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-red-400"
                  onClick={() => onRemove(idx)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
            <Textarea
              rows={rows}
              placeholder={`${placeholderPrefix} #${idx + 1}...`}
              value={val}
              onFocus={() => setActiveIdx(idx)}
              onChange={(e) => onUpdate(idx, e.target.value)}
              required={requiredFirst && idx === 0}
            />
          </div>
        ))}
      </div>

      {previewSample !== undefined && (
        <div className="rounded-lg bg-background/80 border border-border/60 p-2.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            Pré-visualização do Exemplo #{safeIdx + 1} (@joaosilva):{" "}
          </span>
          {previewSample || "—"}
        </div>
      )}
    </div>
  )
}

export function InstagramCampaignsPanel() {
  const searchParams = useSearchParams()

  const [campaigns, setCampaigns] = useState<InstagramCampaign[]>([])
  const [loading, setLoading] = useState(true)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  // Form / Sheet Nova ou Editar Campanha
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingCampaign, setEditingCampaign] = useState<InstagramCampaign | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [extractions, setExtractions] = useState<InstagramExtraction[]>([])

  const [name, setName] = useState("")
  const [sourceMode, setSourceMode] = useState<"extraction" | "manual">("extraction")
  const [selectedExtractionId, setSelectedExtractionId] = useState<string>("all")
  const [excludePrivate, setExcludePrivate] = useState(false)
  const [onlyBusiness, setOnlyBusiness] = useState(false)
  const [onlyVerified, setOnlyVerified] = useState(false)
  const [matchingCount, setMatchingCount] = useState<number>(0)
  const [countingLeads, setCountingLeads] = useState(false)

  // Manual lead picker state
  const [manualLeads, setManualLeads] = useState<InstagramLead[]>([])
  const [manualSearch, setManualSearch] = useState("")
  const [loadingManualLeads, setLoadingManualLeads] = useState(false)
  const [selectedManualIds, setSelectedManualIds] = useState<string[]>([])

  // Templates (múltiplas variações) & Actions
  const [dmVariations, setDmVariations] = useState<string[]>([
    "{Olá|Oi|Tudo bem} {{primeiro_nome}}! Vi seu perfil @{{username}} e queria compartilhar uma ideia rápida com você.",
  ])
  const [activeDmIdx, setActiveDmIdx] = useState(0)
  const [actionFollow, setActionFollow] = useState(false)
  const [actionLikePost, setActionLikePost] = useState(false)
  const [actionCommentPost, setActionCommentPost] = useState(false)
  const [commentVariations, setCommentVariations] = useState<string[]>([""])
  const [activeCommentIdx, setActiveCommentIdx] = useState(0)
  const [actionReplyStory, setActionReplyStory] = useState(false)
  const [storyVariations, setStoryVariations] = useState<string[]>([""])
  const [activeStoryIdx, setActiveStoryIdx] = useState(0)

  // Cadence & Schedule
  const [minDelayMin, setMinDelayMin] = useState(3)
  const [maxDelayMin, setMaxDelayMin] = useState(8)
  const [startHour, setStartHour] = useState("08:00")
  const [endHour, setEndHour] = useState("21:00")
  const [allowedDays, setAllowedDays] = useState<number[]>([1, 2, 3, 4, 5, 6])
  const [activateOnCreate, setActivateOnCreate] = useState(true)

  // Modal de Detalhes / Logs (`instagram_dispatches` + variações configuradas)
  const [logsCampaign, setLogsCampaign] = useState<InstagramCampaign | null>(null)
  const [detailsTab, setDetailsTab] = useState<"logs" | "variations">("logs")
  const [logsRows, setLogsRows] = useState<DispatchLogRow[]>([])
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsPage, setLogsPage] = useState(1)
  const [logsStatusFilter, setLogsStatusFilter] = useState<string>("all")
  const [logsSearch, setLogsSearch] = useState("")
  const [errorBreakdown, setErrorBreakdown] = useState<{ reason: string; count: number }[]>([])
  const [retryingErrors, setRetryingErrors] = useState(false)

  const fetchCampaigns = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data: rows, error } = await supabase
        .from("instagram_campaigns")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })

      if (error) throw error

      const enriched = await Promise.all(
        (rows || []).map(async (c: any) => {
          const [
            { count: total },
            { count: sent },
            { count: errors },
            { count: pending },
            { count: sending },
          ] = await Promise.all([
            supabase
              .from("instagram_dispatches")
              .select("id", { count: "exact", head: true })
              .eq("campaign_id", c.id),
            supabase
              .from("instagram_dispatches")
              .select("id", { count: "exact", head: true })
              .eq("campaign_id", c.id)
              .eq("status", "sent"),
            supabase
              .from("instagram_dispatches")
              .select("id", { count: "exact", head: true })
              .eq("campaign_id", c.id)
              .eq("status", "error"),
            supabase
              .from("instagram_dispatches")
              .select("id", { count: "exact", head: true })
              .eq("campaign_id", c.id)
              .eq("status", "pending"),
            supabase
              .from("instagram_dispatches")
              .select("id", { count: "exact", head: true })
              .eq("campaign_id", c.id)
              .eq("status", "sending"),
          ])

          return {
            ...c,
            stats: {
              total: total || 0,
              sent: sent || 0,
              errors: errors || 0,
              pending: pending || 0,
              sending: sending || 0,
            },
          } as InstagramCampaign
        })
      )

      setCampaigns(enriched)
    } catch (err) {
      console.error("Erro ao carregar campanhas Instagram:", err)
      if (!silent) toast.error("Erro ao carregar campanhas do Instagram")
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  const fetchExtractionsList = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data, error } = await supabase
        .from("instagram_extractions")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })

      if (!error && data) {
        setExtractions(data as InstagramExtraction[])
      }
    } catch (err) {
      console.error("Erro ao listar extrações:", err)
    }
  }, [])

  useEffect(() => {
    fetchCampaigns()
    fetchExtractionsList()
  }, [fetchCampaigns, fetchExtractionsList])

  // Abre modal automaticamente se veio de "Criar Campanha com esta Lista"
  useEffect(() => {
    const createFlag = searchParams.get("create")
    const extIdParam = searchParams.get("extraction_id")
    const fromSelection = searchParams.get("from_selection")

    if (createFlag === "1" || extIdParam) {
      if (extIdParam) {
        setSelectedExtractionId(extIdParam)
      }
      if (fromSelection === "1" && typeof window !== "undefined") {
        try {
          const raw = sessionStorage.getItem("prospektia_ig_campaign_seed")
          if (raw) {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed?.leadIds) && parsed.leadIds.length > 0) {
              setSourceMode("manual")
              setSelectedManualIds(parsed.leadIds)
            }
          }
        } catch {
          // ignore
        }
      }
      setIsCreateOpen(true)
    }
  }, [searchParams])

  // Auto-refresh a cada 10s enquanto houver campanha ativa
  const hasActiveCampaign = campaigns.some((c) => c.status === "active")
  useEffect(() => {
    if (!hasActiveCampaign) return
    const timer = setInterval(() => {
      fetchCampaigns(true)
    }, 10000)
    return () => clearInterval(timer)
  }, [hasActiveCampaign, fetchCampaigns])

  // Atualiza contagem de leads que correspondem aos filtros da extração
  useEffect(() => {
    if (!isCreateOpen || sourceMode !== "extraction") return
    let cancelled = false

    const countLeads = async () => {
      setCountingLeads(true)
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) return

        let query = supabase
          .from("instagram_leads")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)

        if (selectedExtractionId !== "all") {
          query = query.eq("extraction_id", selectedExtractionId)
        }
        if (excludePrivate) query = query.eq("is_private", false)
        if (onlyBusiness) query = query.eq("is_business", true)
        if (onlyVerified) query = query.eq("is_verified", true)

        const { count } = await query
        if (!cancelled) setMatchingCount(count || 0)
      } finally {
        if (!cancelled) setCountingLeads(false)
      }
    }

    countLeads()
    return () => {
      cancelled = true
    }
  }, [isCreateOpen, sourceMode, selectedExtractionId, excludePrivate, onlyBusiness, onlyVerified])

  // Carrega leads para seleção manual
  useEffect(() => {
    if (!isCreateOpen || sourceMode !== "manual") return
    let cancelled = false

    const loadManual = async () => {
      setLoadingManualLeads(true)
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) return

        let query = supabase
          .from("instagram_leads")
          .select("*")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(200)

        if (selectedExtractionId !== "all") {
          query = query.eq("extraction_id", selectedExtractionId)
        }
        if (manualSearch.trim()) {
          const term = manualSearch.trim().replace(/^@/, "")
          query = query.or(`username.ilike.%${term}%,full_name.ilike.%${term}%`)
        }
        if (excludePrivate) query = query.eq("is_private", false)
        if (onlyBusiness) query = query.eq("is_business", true)
        if (onlyVerified) query = query.eq("is_verified", true)

        const { data } = await query
        if (!cancelled) setManualLeads((data || []) as InstagramLead[])
      } finally {
        if (!cancelled) setLoadingManualLeads(false)
      }
    }

    const timer = setTimeout(loadManual, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [
    isCreateOpen,
    sourceMode,
    selectedExtractionId,
    manualSearch,
    excludePrivate,
    onlyBusiness,
    onlyVerified,
  ])

  const resetForm = () => {
    setEditingCampaign(null)
    setName("")
    setSourceMode("extraction")
    setSelectedExtractionId("all")
    setExcludePrivate(false)
    setOnlyBusiness(false)
    setOnlyVerified(false)
    setSelectedManualIds([])
    setDmVariations([
      "{Olá|Oi|Tudo bem} {{primeiro_nome}}! Vi seu perfil @{{username}} e queria compartilhar uma ideia rápida com você.",
    ])
    setActiveDmIdx(0)
    setActionFollow(false)
    setActionLikePost(false)
    setActionCommentPost(false)
    setCommentVariations([""])
    setActiveCommentIdx(0)
    setActionReplyStory(false)
    setStoryVariations([""])
    setActiveStoryIdx(0)
    setMinDelayMin(3)
    setMaxDelayMin(8)
    setStartHour("08:00")
    setEndHour("21:00")
    setAllowedDays([1, 2, 3, 4, 5, 6])
    setActivateOnCreate(true)
  }

  const openCreateSheet = () => {
    resetForm()
    fetchExtractionsList()
    setIsCreateOpen(true)
  }

  const openEditSheet = (camp: InstagramCampaign) => {
    setEditingCampaign(camp)
    setName(camp.name)
    const dmList =
      Array.isArray(camp.message_variations) && camp.message_variations.length > 0
        ? camp.message_variations
        : camp.message_template
          ? [camp.message_template]
          : [""]
    const storyList =
      Array.isArray(camp.story_reply_variations) && camp.story_reply_variations.length > 0
        ? camp.story_reply_variations
        : camp.story_reply_template
          ? [camp.story_reply_template]
          : [""]
    const commentList =
      Array.isArray(camp.comment_variations) && camp.comment_variations.length > 0
        ? camp.comment_variations
        : camp.comment_template
          ? [camp.comment_template]
          : [""]

    setDmVariations(dmList)
    setActiveDmIdx(0)
    setActionFollow(Boolean(camp.action_follow))
    setActionLikePost(Boolean(camp.action_like_post))
    setActionReplyStory(Boolean(camp.action_reply_story))
    setStoryVariations(storyList)
    setActiveStoryIdx(0)
    setActionCommentPost(Boolean(camp.action_comment_post))
    setCommentVariations(commentList)
    setActiveCommentIdx(0)
    setMinDelayMin(camp.min_delay_min || 3)
    setMaxDelayMin(camp.max_delay_min || 8)
    setStartHour(String(camp.start_hour || "08:00").slice(0, 5))
    setEndHour(String(camp.end_hour || "21:00").slice(0, 5))
    setAllowedDays(
      Array.isArray(camp.allowed_days) && camp.allowed_days.length > 0
        ? camp.allowed_days
        : [1, 2, 3, 4, 5, 6]
    )
    setActivateOnCreate(camp.status === "active")
    setIsCreateOpen(true)
  }

  const toggleAllowedDay = (day: number) => {
    setAllowedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b)
    )
  }

  const appendVariableToList = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    index: number,
    token: string
  ) => {
    setter((prev) =>
      prev.map((val, idx) =>
        idx === index ? (val ? `${val}${val.endsWith(" ") ? "" : " "}${token}` : token) : val
      )
    )
  }

  const updateVariationItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    index: number,
    value: string
  ) => {
    setter((prev) => prev.map((item, idx) => (idx === index ? value : item)))
  }

  const addVariationItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    setFocusIdx: React.Dispatch<React.SetStateAction<number>>,
    currentLength: number
  ) => {
    setter((prev) => [...prev, ""])
    setFocusIdx(currentLength)
  }

  const removeVariationItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    index: number,
    setFocusIdx: React.Dispatch<React.SetStateAction<number>>,
    currentLength: number
  ) => {
    if (currentLength <= 1) return
    const nextMaxIdx = Math.max(0, currentLength - 2)
    setter((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)))
    setFocusIdx((prevIdx) =>
      Math.min(nextMaxIdx, Math.max(0, prevIdx > index ? prevIdx - 1 : prevIdx))
    )
  }

  const previewText = useMemo(() => {
    const activeTemplate = dmVariations[activeDmIdx] || dmVariations[0] || ""
    return renderInstagramTemplate(activeTemplate, {
      username: "joaosilva",
      full_name: "João Silva",
    })
  }, [dmVariations, activeDmIdx])

  const previewStoryText = useMemo(() => {
    const activeTemplate = storyVariations[activeStoryIdx] || storyVariations[0] || ""
    return renderInstagramTemplate(activeTemplate, {
      username: "joaosilva",
      full_name: "João Silva",
    })
  }, [storyVariations, activeStoryIdx])

  const previewCommentText = useMemo(() => {
    const activeTemplate = commentVariations[activeCommentIdx] || commentVariations[0] || ""
    return renderInstagramTemplate(activeTemplate, {
      username: "joaosilva",
      full_name: "João Silva",
    })
  }, [commentVariations, activeCommentIdx])

  const fetchAllLeadsForCampaign = async (userId: string): Promise<InstagramLead[]> => {
    if (sourceMode === "manual") {
      if (selectedManualIds.length === 0) return []
      const results: InstagramLead[] = []
      const chunkSize = 500
      for (let i = 0; i < selectedManualIds.length; i += chunkSize) {
        const idsChunk = selectedManualIds.slice(i, i + chunkSize)
        const { data, error } = await supabase
          .from("instagram_leads")
          .select("*")
          .eq("user_id", userId)
          .in("id", idsChunk)
        if (error) throw error
        if (data) results.push(...(data as InstagramLead[]))
      }
      return results
    }

    // Modo Extração / Filtro paginando em blocos de 1000 para não truncar listas grandes
    const all: InstagramLead[] = []
    const pageLimit = 1000
    let from = 0

    while (true) {
      let query = supabase
        .from("instagram_leads")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true })
        .range(from, from + pageLimit - 1)

      if (selectedExtractionId !== "all") {
        query = query.eq("extraction_id", selectedExtractionId)
      }
      if (excludePrivate) query = query.eq("is_private", false)
      if (onlyBusiness) query = query.eq("is_business", true)
      if (onlyVerified) query = query.eq("is_verified", true)

      const { data, error } = await query
      if (error) throw error
      if (!data || data.length === 0) break

      all.push(...(data as InstagramLead[]))
      if (data.length < pageLimit) break
      from += pageLimit
    }

    return all
  }

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault()

    const cleanDmList = dmVariations.map((v) => v.trim()).filter(Boolean)
    const cleanCommentList = commentVariations.map((v) => v.trim()).filter(Boolean)
    const cleanStoryList = storyVariations.map((v) => v.trim()).filter(Boolean)

    if (name.trim().length < 2) {
      toast.error("Informe um nome para a campanha.")
      return
    }
    if (cleanDmList.length === 0) {
      toast.error("Adicione pelo menos uma mensagem principal de Direct.")
      return
    }
    if (actionCommentPost && cleanCommentList.length === 0) {
      toast.error("Informe ao menos um texto de comentário ou desative essa etapa.")
      return
    }
    if (actionReplyStory && cleanStoryList.length === 0) {
      toast.error("Informe ao menos um texto de resposta ao Story ou desative essa etapa.")
      return
    }
    if (minDelayMin < 1 || maxDelayMin < minDelayMin) {
      toast.error("O delay máximo deve ser maior ou igual ao delay mínimo (mínimo 1 min).")
      return
    }
    if (allowedDays.length === 0) {
      toast.error("Selecione ao menos um dia da semana.")
      return
    }

    setSubmitting(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("Usuário não autenticado")

      const dmOffset = Math.floor(Math.random() * cleanDmList.length)
      const storyOffset =
        cleanStoryList.length > 0 ? Math.floor(Math.random() * cleanStoryList.length) : 0
      const commentOffset =
        cleanCommentList.length > 0 ? Math.floor(Math.random() * cleanCommentList.length) : 0

      if (editingCampaign) {
        const updatePayload = {
          name: name.trim(),
          status:
            editingCampaign.status === "completed"
              ? "completed"
              : activateOnCreate
                ? "active"
                : "paused",
          message_template: cleanDmList[0],
          message_variations: cleanDmList,
          story_reply_template: actionReplyStory ? cleanStoryList[0] : null,
          story_reply_variations: actionReplyStory ? cleanStoryList : [],
          comment_template: actionCommentPost ? cleanCommentList[0] : null,
          comment_variations: actionCommentPost ? cleanCommentList : [],
          action_follow: actionFollow,
          action_like_post: actionLikePost,
          action_comment_post: actionCommentPost,
          action_reply_story: actionReplyStory,
          min_delay_min: Number(minDelayMin),
          max_delay_min: Number(maxDelayMin),
          start_hour: startHour.length === 5 ? `${startHour}:00` : startHour,
          end_hour: endHour.length === 5 ? `${endHour}:00` : endHour,
          allowed_days: allowedDays,
        }

        const { error: updErr } = await supabase
          .from("instagram_campaigns")
          .update(updatePayload)
          .eq("id", editingCampaign.id)
          .eq("user_id", user.id)

        if (updErr) throw new Error(updErr.message)

        // Re-renderiza todos os leads ainda pendentes na fila com as novas variações
        const pendingRows: { id: string; lead_username: string; lead_id: string | null }[] = []
        let pFrom = 0
        const pPage = 1000
        while (true) {
          const { data: pBatch, error: pErr } = await supabase
            .from("instagram_dispatches")
            .select("id, lead_username, lead_id")
            .eq("campaign_id", editingCampaign.id)
            .eq("user_id", user.id)
            .eq("status", "pending")
            .is("dm_sent_at", null)
            .order("created_at", { ascending: true })
            .range(pFrom, pFrom + pPage - 1)

          if (pErr) throw new Error(pErr.message)
          if (!pBatch || pBatch.length === 0) break
          pendingRows.push(...pBatch)
          if (pBatch.length < pPage) break
          pFrom += pPage
        }

        if (pendingRows.length > 0) {
          const leadIds = pendingRows.map((r) => r.lead_id).filter((id): id is string => !!id)
          const leadNameMap = new Map<string, string | null>()
          for (let i = 0; i < leadIds.length; i += 500) {
            const { data: lData } = await supabase
              .from("instagram_leads")
              .select("id, full_name")
              .in("id", leadIds.slice(i, i + 500))
            for (const l of lData || []) {
              leadNameMap.set(l.id, l.full_name)
            }
          }

          const batchSize = 50
          for (let i = 0; i < pendingRows.length; i += batchSize) {
            const slice = pendingRows.slice(i, i + batchSize)
            await Promise.all(
              slice.map((row, idxInSlice) => {
                const globalIdx = i + idxInSlice
                const leadObj = {
                  username: row.lead_username,
                  full_name: row.lead_id ? leadNameMap.get(row.lead_id) ?? null : null,
                }
                const chosenDm = pickBalancedVariation(cleanDmList, globalIdx + dmOffset)
                const chosenStory = actionReplyStory
                  ? pickBalancedVariation(cleanStoryList, globalIdx + storyOffset)
                  : ""
                const chosenComment = actionCommentPost
                  ? pickBalancedVariation(cleanCommentList, globalIdx + commentOffset)
                  : ""

                return supabase
                  .from("instagram_dispatches")
                  .update({
                    message_rendered: renderInstagramTemplate(chosenDm, leadObj),
                    story_reply_rendered: actionReplyStory
                      ? renderInstagramTemplate(chosenStory, leadObj)
                      : null,
                    comment_rendered: actionCommentPost
                      ? renderInstagramTemplate(chosenComment, leadObj)
                      : null,
                  })
                  .eq("id", row.id)
                  .eq("user_id", user.id)
              })
            )
          }
        }

        toast.success(
          `Campanha "${name.trim()}" atualizada! ${
            pendingRows.length > 0
              ? `${pendingRows.length.toLocaleString("pt-BR")} leads pendentes receberam as novas variações.`
              : ""
          }`
        )
        setIsCreateOpen(false)
        resetForm()
        fetchCampaigns()
        return
      }

      const targetLeads = await fetchAllLeadsForCampaign(user.id)
      if (targetLeads.length === 0) {
        toast.error("Nenhum lead selecionado ou compatível com os filtros.")
        setSubmitting(false)
        return
      }

      const basePayload = {
        user_id: user.id,
        name: name.trim(),
        status: activateOnCreate ? "active" : "paused",
        message_template: cleanDmList[0],
        story_reply_template: actionReplyStory ? cleanStoryList[0] : null,
        comment_template: actionCommentPost ? cleanCommentList[0] : null,
        action_follow: actionFollow,
        action_like_post: actionLikePost,
        action_comment_post: actionCommentPost,
        action_reply_story: actionReplyStory,
        min_delay_min: Number(minDelayMin),
        max_delay_min: Number(maxDelayMin),
        start_hour: startHour.length === 5 ? `${startHour}:00` : startHour,
        end_hour: endHour.length === 5 ? `${endHour}:00` : endHour,
        allowed_days: allowedDays,
      }

      // Tenta salvar com colunas *_variations; se ainda não migrado, faz fallback transparente
      let { data: campaign, error: campErr } = await supabase
        .from("instagram_campaigns")
        .insert({
          ...basePayload,
          message_variations: cleanDmList,
          comment_variations: actionCommentPost ? cleanCommentList : [],
          story_reply_variations: actionReplyStory ? cleanStoryList : [],
        })
        .select()
        .single()

      if (campErr && /column .* does not exist/i.test(campErr.message)) {
        const retryRes = await supabase
          .from("instagram_campaigns")
          .insert(basePayload)
          .select()
          .single()
        campaign = retryRes.data
        campErr = retryRes.error
      }

      if (campErr || !campaign) {
        throw new Error(campErr?.message || "Erro ao salvar campanha")
      }

      // 2. Distribui variações diferentes + Spintax para cada lead na fila
      const chunkSize = 500
      for (let i = 0; i < targetLeads.length; i += chunkSize) {
        const chunk = targetLeads.slice(i, i + chunkSize).map((lead, idxInChunk) => {
          const globalIdx = i + idxInChunk
          const chosenDm = pickBalancedVariation(cleanDmList, globalIdx + dmOffset)
          const chosenStory = actionReplyStory
            ? pickBalancedVariation(cleanStoryList, globalIdx + storyOffset)
            : ""
          const chosenComment = actionCommentPost
            ? pickBalancedVariation(cleanCommentList, globalIdx + commentOffset)
            : ""

          return {
            campaign_id: campaign.id,
            user_id: user.id,
            lead_id: lead.id,
            lead_username: lead.username,
            message_rendered: renderInstagramTemplate(chosenDm, lead),
            story_reply_rendered: actionReplyStory ? renderInstagramTemplate(chosenStory, lead) : null,
            comment_rendered: actionCommentPost ? renderInstagramTemplate(chosenComment, lead) : null,
            status: "pending",
            dm_status: "pending",
          }
        })

        const { error: dispErr } = await supabase.from("instagram_dispatches").insert(chunk)
        if (dispErr) {
          throw new Error(`Campanha criada, mas houve erro ao enfileirar leads: ${dispErr.message}`)
        }
      }

      if (typeof window !== "undefined") {
        sessionStorage.removeItem("prospektia_ig_campaign_seed")
      }

      toast.success(
        `Campanha "${campaign.name}" criada com ${targetLeads.length.toLocaleString("pt-BR")} leads (${cleanDmList.length} ${cleanDmList.length === 1 ? "modelo de DM" : "variações de DM"})!`
      )
      setIsCreateOpen(false)
      resetForm()
      fetchCampaigns()
    } catch (err: any) {
      toast.error(err.message || "Falha ao criar campanha")
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleStatus = async (campaign: InstagramCampaign) => {
    const nextStatus = campaign.status === "active" ? "paused" : "active"
    setTogglingId(campaign.id)
    try {
      const { error } = await supabase
        .from("instagram_campaigns")
        .update({ status: nextStatus })
        .eq("id", campaign.id)

      if (error) throw error
      setCampaigns((prev) =>
        prev.map((c) => (c.id === campaign.id ? { ...c, status: nextStatus } : c))
      )
      toast.success(
        nextStatus === "active"
          ? "Campanha ativada! Já está disponível na extensão."
          : "Campanha pausada."
      )
    } catch (err: any) {
      toast.error(err.message || "Erro ao atualizar status da campanha")
    } finally {
      setTogglingId(null)
    }
  }

  const handleDeleteCampaign = async (id: string) => {
    try {
      const { error } = await supabase.from("instagram_campaigns").delete().eq("id", id)
      if (error) throw error
      setCampaigns((prev) => prev.filter((c) => c.id !== id))
      toast.success("Campanha excluída.")
    } catch (err: any) {
      toast.error(err.message || "Erro ao excluir campanha")
    }
  }

  // --- LOGS (`instagram_dispatches`) ---
  const fetchDispatchLogs = useCallback(
    async (campaignId: string, page: number, statusFilter: string, search: string) => {
      setLoadingLogs(true)
      try {
        const pageSize = 25
        let query = supabase
          .from("instagram_dispatches")
          .select("*", { count: "exact" })
          .eq("campaign_id", campaignId)

        if (statusFilter !== "all") {
          query = query.eq("status", statusFilter)
        }
        if (search.trim()) {
          query = query.ilike("lead_username", `%${search.trim().replace(/^@/, "")}%`)
        }

        const from = (page - 1) * pageSize
        const to = from + pageSize - 1

        const { data, error, count } = await query
          .order("created_at", { ascending: true })
          .range(from, to)

        if (error) throw error
        setLogsRows((data || []) as DispatchLogRow[])
        setLogsTotal(count || 0)

        // Busca breakdown de erros
        const { data: errRows } = await supabase
          .from("instagram_dispatches")
          .select("error_message")
          .eq("campaign_id", campaignId)
          .eq("status", "error")

        const counts = new Map<string, number>()
        for (const r of errRows || []) {
          const reason = r.error_message || "erro_desconhecido"
          counts.set(reason, (counts.get(reason) || 0) + 1)
        }
        setErrorBreakdown(
          Array.from(counts.entries())
            .map(([reason, cnt]) => ({ reason, count: cnt }))
            .sort((a, b) => b.count - a.count)
        )
      } catch (err) {
        console.error("Erro ao carregar logs:", err)
        toast.error("Erro ao carregar logs de disparo")
      } finally {
        setLoadingLogs(false)
      }
    },
    []
  )

  const openLogsModal = (
    campaign: InstagramCampaign,
    initialTab: "logs" | "variations" = "logs"
  ) => {
    setLogsCampaign(campaign)
    setDetailsTab(initialTab)
    setLogsPage(1)
    setLogsStatusFilter("all")
    setLogsSearch("")
    fetchDispatchLogs(campaign.id, 1, "all", "")
  }

  useEffect(() => {
    if (!logsCampaign) return
    const timer = setTimeout(() => {
      fetchDispatchLogs(logsCampaign.id, logsPage, logsStatusFilter, logsSearch)
    }, 250)
    return () => clearTimeout(timer)
  }, [logsCampaign, logsPage, logsStatusFilter, logsSearch, fetchDispatchLogs])

  const handleRetryErrors = async () => {
    if (!logsCampaign) return
    setRetryingErrors(true)
    try {
      const { error } = await supabase
        .from("instagram_dispatches")
        .update({ status: "pending", error_message: null, dm_status: "pending" })
        .eq("campaign_id", logsCampaign.id)
        .eq("status", "error")
        .is("dm_sent_at", null)

      if (error) throw error
      if (logsCampaign.status === "completed") {
        await supabase
          .from("instagram_campaigns")
          .update({ status: "active" })
          .eq("id", logsCampaign.id)
      }
      toast.success("Leads com erro antes da DM foram reenfileirados!")
      fetchDispatchLogs(logsCampaign.id, 1, logsStatusFilter, logsSearch)
      fetchCampaigns(true)
    } catch (err: any) {
      toast.error(err.message || "Erro ao reenfileirar leads")
    } finally {
      setRetryingErrors(false)
    }
  }

  const logsTotalPages = Math.max(1, Math.ceil(logsTotal / 25))

  return (
    <div className="space-y-6">
      {/* Cabeçalho de ações */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Instagram className="h-5 w-5 text-pink-500" />
            Campanhas de Prospecção Instagram
          </h2>
          <p className="text-sm text-muted-foreground">
            Crie campanhas com DM + engajamento humanizado. A extensão executa as campanhas ativas automaticamente.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchCampaigns()}
            disabled={loading}
            className="gap-1.5"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button
            onClick={openCreateSheet}
            className="gap-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-700 hover:to-purple-700 text-white"
          >
            <Plus className="h-4 w-4" />
            Nova Campanha Instagram
          </Button>
        </div>
      </div>

      {/* Lista de Campanhas */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-pink-500" />
        </div>
      ) : campaigns.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-16 text-center space-y-3">
            <Instagram className="h-10 w-10 text-pink-500/60 mx-auto" />
            <h3 className="font-semibold text-lg">Nenhuma campanha do Instagram criada</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Extraia seguidores usando a extensão ProspektIA-Insta e crie sua primeira campanha de Direct humanizado.
            </p>
            <Button
              onClick={openCreateSheet}
              className="gap-2 bg-gradient-to-r from-pink-600 to-purple-600 text-white"
            >
              <Plus className="h-4 w-4" />
              Criar Primeira Campanha
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {campaigns.map((camp) => {
            const done = camp.stats.sent + camp.stats.errors
            const pct = camp.stats.total > 0 ? Math.round((done / camp.stats.total) * 100) : 0

            return (
              <Card key={camp.id} className="border-border/80 bg-card/60 backdrop-blur-sm flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <CardTitle className="text-lg truncate">{camp.name}</CardTitle>
                      <CardDescription className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {String(camp.start_hour).slice(0, 5)}–{String(camp.end_hour).slice(0, 5)}
                        </span>
                        <span>•</span>
                        <span>
                          Delay {camp.min_delay_min}–{camp.max_delay_min} min
                        </span>
                      </CardDescription>
                    </div>

                    <Badge
                      variant="outline"
                      className={cn(
                        "uppercase text-[10px] tracking-wider font-bold shrink-0",
                        camp.status === "active" &&
                          "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
                        camp.status === "paused" &&
                          "bg-amber-500/15 text-amber-400 border-amber-500/30",
                        camp.status === "completed" &&
                          "bg-blue-500/15 text-blue-400 border-blue-500/30",
                        camp.status === "draft" &&
                          "bg-zinc-500/15 text-zinc-400 border-zinc-500/30"
                      )}
                    >
                      {camp.status === "active"
                        ? "Ativa"
                        : camp.status === "paused"
                          ? "Pausada"
                          : camp.status === "completed"
                            ? "Concluída"
                            : "Rascunho"}
                    </Badge>
                  </div>

                  {/* Badges de etapas de engajamento */}
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    <Badge variant="secondary" className="text-[10px]">
                      {Array.isArray(camp.message_variations) && camp.message_variations.length > 1
                        ? `DM (${camp.message_variations.length} variações)`
                        : "DM Principal"}
                    </Badge>
                    {camp.action_follow && (
                      <Badge variant="secondary" className="text-[10px] bg-blue-500/10 text-blue-400 gap-1">
                        <UserPlus className="h-3 w-3" /> Follow
                      </Badge>
                    )}
                    {camp.action_reply_story && (
                      <Badge variant="secondary" className="text-[10px] bg-pink-500/10 text-pink-400 gap-1">
                        <Sparkles className="h-3 w-3" />{" "}
                        {Array.isArray(camp.story_reply_variations) && camp.story_reply_variations.length > 1
                          ? `Story (${camp.story_reply_variations.length})`
                          : "Story"}
                      </Badge>
                    )}
                    {camp.action_like_post && (
                      <Badge variant="secondary" className="text-[10px] bg-rose-500/10 text-rose-400 gap-1">
                        <Heart className="h-3 w-3" /> Curtir Post
                      </Badge>
                    )}
                    {camp.action_comment_post && (
                      <Badge variant="secondary" className="text-[10px] bg-purple-500/10 text-purple-400 gap-1">
                        <MessageSquare className="h-3 w-3" />{" "}
                        {Array.isArray(camp.comment_variations) && camp.comment_variations.length > 1
                          ? `Comentar (${camp.comment_variations.length})`
                          : "Comentar"}
                      </Badge>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 flex-1 flex flex-col justify-between">
                  {/* Métricas */}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-2">
                        <div className="text-lg font-bold font-mono text-emerald-400">
                          {camp.stats.sent}
                        </div>
                        <div className="text-[11px] text-muted-foreground">Enviados</div>
                      </div>
                      <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-2">
                        <div className="text-lg font-bold font-mono text-red-400">
                          {camp.stats.errors}
                        </div>
                        <div className="text-[11px] text-muted-foreground">Erros</div>
                      </div>
                      <div className="rounded-lg bg-muted/40 border border-border p-2">
                        <div className="text-lg font-bold font-mono text-foreground">
                          {camp.stats.pending + camp.stats.sending}
                        </div>
                        <div className="text-[11px] text-muted-foreground">Pendentes</div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>Progresso total</span>
                        <span className="font-mono">
                          {pct}% ({done}/{camp.stats.total})
                        </span>
                      </div>
                      <Progress value={pct} className="h-2" />
                    </div>
                  </div>

                  {/* Ações */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/60">
                    <div className="flex items-center gap-2">
                      {camp.status !== "completed" && (
                        <Button
                          size="sm"
                          variant={camp.status === "active" ? "outline" : "default"}
                          disabled={togglingId === camp.id}
                          onClick={() => handleToggleStatus(camp)}
                          className={cn(
                            "gap-1.5",
                            camp.status === "active"
                              ? "text-amber-400 border-amber-500/30 hover:bg-amber-500/10"
                              : "bg-emerald-600 hover:bg-emerald-700 text-white"
                          )}
                        >
                          {togglingId === camp.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : camp.status === "active" ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          {camp.status === "active" ? "Pausar" : "Ativar"}
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => openLogsModal(camp, "logs")}
                        className="gap-1.5"
                      >
                        <ListChecks className="h-3.5 w-3.5" />
                        Logs ({camp.stats.total})
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openLogsModal(camp, "variations")}
                        className="gap-1.5"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Variações
                      </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditSheet(camp)}
                        className="gap-1.5"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </Button>
                    </div>

                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-muted-foreground hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir campanha "{camp.name}"?</AlertDialogTitle>
                          <AlertDialogDescription>
                            A campanha e toda a fila de disparos vinculada serão removidas permanentemente.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDeleteCampaign(camp.id)}
                            className="bg-red-600 hover:bg-red-700 text-white"
                          >
                            Confirmar Exclusão
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Sheet: Nova ou Editar Campanha Instagram */}
      <Sheet
        open={isCreateOpen}
        onOpenChange={(open) => {
          setIsCreateOpen(open)
          if (!open) setEditingCampaign(null)
        }}
      >
        <SheetContent
          side="right"
          className="w-full sm:!max-w-3xl overflow-y-auto p-6"
        >
          <SheetHeader className="pb-4 border-b border-border">
            <SheetTitle className="text-2xl flex items-center gap-2">
              <Instagram className="h-6 w-6 text-pink-500" />
              {editingCampaign ? `Editar Campanha — ${editingCampaign.name}` : "Nova Campanha Instagram"}
            </SheetTitle>
            <SheetDescription>
              {editingCampaign
                ? "Atualize as variações de DM, Story, Comentário, ações e horários. Leads pendentes na fila serão atualizados automaticamente."
                : "Configure público-alvo, múltiplas variações de Direct, Story e Comentários, e horários seguros."}
            </SheetDescription>
          </SheetHeader>

          <form onSubmit={handleCreateCampaign} className="space-y-6 py-6">
            {/* Nome */}
            <div className="space-y-2">
              <Label htmlFor="igCampName">Nome da Campanha *</Label>
              <Input
                id="igCampName"
                placeholder="Ex: Prospecção Seguidores Concorrente X"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            {/* Fonte de Leads (somente criação) */}
            {editingCampaign ? (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                Editando campanha existente ({editingCampaign.stats.pending} leads pendentes serão atualizados com as novas variações ao salvar).
              </div>
            ) : (
            <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <Label className="text-base font-semibold">Fonte de Leads</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={sourceMode === "extraction" ? "default" : "outline"}
                    onClick={() => setSourceMode("extraction")}
                  >
                    Por Extração
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={sourceMode === "manual" ? "default" : "outline"}
                    onClick={() => setSourceMode("manual")}
                  >
                    Seleção Manual ({selectedManualIds.length})
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Filtrar por extração</Label>
                <Select value={selectedExtractionId} onValueChange={setSelectedExtractionId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Escolha uma extração" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas as extrações capturadas</SelectItem>
                    {extractions.map((ext) => (
                      <SelectItem key={ext.id} value={ext.id}>
                        {ext.name} (@{ext.target_username} • {ext.captured_count} leads)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={excludePrivate}
                    onCheckedChange={(c) => setExcludePrivate(!!c)}
                  />
                  Excluir perfis privados
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={onlyBusiness}
                    onCheckedChange={(c) => setOnlyBusiness(!!c)}
                  />
                  Apenas contas Business
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={onlyVerified}
                    onCheckedChange={(c) => setOnlyVerified(!!c)}
                  />
                  Apenas verificados
                </label>
              </div>

              {sourceMode === "extraction" ? (
                <div className="rounded-lg bg-background/70 border border-border px-3 py-2 text-xs flex items-center justify-between">
                  <span className="text-muted-foreground">Leads compatíveis para enfileirar:</span>
                  {countingLeads ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span className="font-bold text-pink-400">
                      {matchingCount.toLocaleString("pt-BR")} leads
                    </span>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Buscar @username ou nome..."
                      value={manualSearch}
                      onChange={(e) => setManualSearch(e.target.value)}
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background divide-y divide-border/50">
                    {loadingManualLeads ? (
                      <div className="p-4 text-center">
                        <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                      </div>
                    ) : manualLeads.length === 0 ? (
                      <div className="p-4 text-center text-xs text-muted-foreground">
                        Nenhum lead encontrado.
                      </div>
                    ) : (
                      manualLeads.map((l) => {
                        const checked = selectedManualIds.includes(l.id)
                        return (
                          <label
                            key={l.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-muted/40 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(c) =>
                                  setSelectedManualIds((prev) =>
                                    c
                                      ? prev.includes(l.id)
                                        ? prev
                                        : [...prev, l.id]
                                      : prev.filter((id) => id !== l.id)
                                  )
                                }
                              />
                              <span className="font-medium text-pink-400 truncate">
                                @{l.username}
                              </span>
                              <span className="text-muted-foreground truncate">
                                {l.full_name || ""}
                              </span>
                            </div>
                          </label>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Múltiplas Variações de Mensagem Principal de DM */}
            <div className="rounded-xl border border-border bg-muted/20 p-4">
              <VariationEditorList
                title="Mensagens de Direct (DM)"
                subtitle="Cadastre quantos exemplos quiser e/ou use Spintax {Oi|Olá|Tudo bem}. Cada lead recebe uma variação distinta."
                variations={dmVariations}
                activeIdx={activeDmIdx}
                setActiveIdx={setActiveDmIdx}
                onAdd={() => addVariationItem(setDmVariations, setActiveDmIdx, dmVariations.length)}
                onRemove={(idx) =>
                  removeVariationItem(setDmVariations, idx, setActiveDmIdx, dmVariations.length)
                }
                onUpdate={(idx, val) => updateVariationItem(setDmVariations, idx, val)}
                onInsertVar={(idx, token) => appendVariableToList(setDmVariations, idx, token)}
                placeholderPrefix="{Oi|Olá} {{primeiro_nome}}, vi seu perfil @{{username}}... (Exemplo"
                rows={3}
                requiredFirst
                previewSample={previewText}
              />
            </div>

            {/* Ações de Engajamento Humanizado */}
            <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
              <div>
                <Label className="text-base font-semibold">Engajamento Humanizado (Opcional)</Label>
                <p className="text-xs text-muted-foreground">
                  Executado automaticamente após a DM no perfil do lead. Ative Story ou Comentário para cadastrar múltiplos exemplos.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 p-3">
                  <div className="space-y-0.5 pr-2">
                    <Label className="text-sm">Seguir perfil</Label>
                    <p className="text-[11px] text-muted-foreground">action_follow</p>
                  </div>
                  <Switch checked={actionFollow} onCheckedChange={setActionFollow} />
                </div>

                <div className="flex items-center justify-between rounded-lg border border-border bg-background/60 p-3">
                  <div className="space-y-0.5 pr-2">
                    <Label className="text-sm">Curtir último post</Label>
                    <p className="text-[11px] text-muted-foreground">action_like_post</p>
                  </div>
                  <Switch checked={actionLikePost} onCheckedChange={setActionLikePost} />
                </div>
              </div>

              {/* Responder Story (múltiplas variações) */}
              <div className="space-y-3 rounded-lg border border-border bg-background/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Label className="text-sm">Responder Story ativo</Label>
                      <Badge variant="outline" className="text-[10px] border-pink-500/30 text-pink-400">
                        Múltiplas variações
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Ative para adicionar vários exemplos de resposta caso o lead tenha Story ativo nas últimas 24h.
                    </p>
                  </div>
                  <Switch checked={actionReplyStory} onCheckedChange={setActionReplyStory} />
                </div>
                {actionReplyStory && (
                  <div className="pt-2 border-t border-border/50">
                    <VariationEditorList
                      title="Respostas de Story"
                      variations={storyVariations}
                      activeIdx={activeStoryIdx}
                      setActiveIdx={setActiveStoryIdx}
                      onAdd={() =>
                        addVariationItem(setStoryVariations, setActiveStoryIdx, storyVariations.length)
                      }
                      onRemove={(idx) =>
                        removeVariationItem(
                          setStoryVariations,
                          idx,
                          setActiveStoryIdx,
                          storyVariations.length
                        )
                      }
                      onUpdate={(idx, val) => updateVariationItem(setStoryVariations, idx, val)}
                      onInsertVar={(idx, token) =>
                        appendVariableToList(setStoryVariations, idx, token)
                      }
                      placeholderPrefix="{Muito bom|Top demais} esse conteúdo, {{primeiro_nome}}! (Exemplo"
                      rows={2}
                      previewSample={previewStoryText}
                    />
                  </div>
                )}
              </div>

              {/* Comentar último post (múltiplas variações) */}
              <div className="space-y-3 rounded-lg border border-border bg-background/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Label className="text-sm">Comentar último post/reel</Label>
                      <Badge variant="outline" className="text-[10px] border-purple-500/30 text-purple-400">
                        Múltiplas variações
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Ative para adicionar vários exemplos de comentário na publicação mais recente.
                    </p>
                  </div>
                  <Switch checked={actionCommentPost} onCheckedChange={setActionCommentPost} />
                </div>
                {actionCommentPost && (
                  <div className="pt-2 border-t border-border/50">
                    <VariationEditorList
                      title="Comentários em Post"
                      variations={commentVariations}
                      activeIdx={activeCommentIdx}
                      setActiveIdx={setActiveCommentIdx}
                      onAdd={() =>
                        addVariationItem(
                          setCommentVariations,
                          setActiveCommentIdx,
                          commentVariations.length
                        )
                      }
                      onRemove={(idx) =>
                        removeVariationItem(
                          setCommentVariations,
                          idx,
                          setActiveCommentIdx,
                          commentVariations.length
                        )
                      }
                      onUpdate={(idx, val) => updateVariationItem(setCommentVariations, idx, val)}
                      onInsertVar={(idx, token) =>
                        appendVariableToList(setCommentVariations, idx, token)
                      }
                      placeholderPrefix="{Excelente|Ótimo|Sensacional} post, @{{username}}! (Exemplo"
                      rows={2}
                      previewSample={previewCommentText}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Cadência e Horários */}
            <div className="space-y-4 rounded-xl border border-border bg-muted/20 p-4">
              <Label className="text-base font-semibold">Cadência e Janela de Segurança</Label>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Delay Mínimo (min)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={120}
                    value={minDelayMin}
                    onChange={(e) => setMinDelayMin(Number(e.target.value) || 1)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Delay Máximo (min)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={180}
                    value={maxDelayMin}
                    onChange={(e) => setMaxDelayMin(Number(e.target.value) || 1)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Horário Início (Brasília)</Label>
                  <Input
                    type="time"
                    value={startHour}
                    onChange={(e) => setStartHour(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Horário Fim (Brasília)</Label>
                  <Input
                    type="time"
                    value={endHour}
                    onChange={(e) => setEndHour(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Dias permitidos</Label>
                <div className="flex flex-wrap gap-2">
                  {WEEK_DAYS.map((day) => {
                    const selected = allowedDays.includes(day.value)
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleAllowedDay(day.value)}
                        className={cn(
                          "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
                          selected
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-background text-muted-foreground border-border hover:bg-muted"
                        )}
                      >
                        {day.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/50">
                <div className="space-y-0.5">
                  <Label className="text-sm">Ativar imediatamente</Label>
                  <p className="text-[11px] text-muted-foreground">
                    Se ativo, a campanha já aparece pronta para disparo na extensão Chrome.
                  </p>
                </div>
                <Switch checked={activateOnCreate} onCheckedChange={setActivateOnCreate} />
              </div>
            </div>

            <SheetFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                disabled={submitting}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="gap-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-700 hover:to-purple-700 text-white"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingCampaign ? "Salvar Alterações e Atualizar Fila" : "Criar e Enfileirar Leads"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* Dialog: Detalhes da Campanha (Logs + Variações configuradas) */}
      <Dialog open={!!logsCampaign} onOpenChange={(open) => !open && setLogsCampaign(null)}>
        <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ListChecks className="h-5 w-5 text-pink-500" />
              Detalhes da Campanha — {logsCampaign?.name}
            </DialogTitle>
            <DialogDescription>
              Acompanhe cada lead da fila e visualize todas as variações de mensagens configuradas.
            </DialogDescription>
          </DialogHeader>

          <Tabs
            value={detailsTab}
            onValueChange={(v) => setDetailsTab(v as "logs" | "variations")}
            className="flex-1 flex flex-col min-h-0"
          >
            <TabsList className="w-fit">
              <TabsTrigger value="logs" className="gap-1.5">
                <ListChecks className="h-4 w-4" />
                Fila & Logs ({logsCampaign?.stats.total ?? 0})
              </TabsTrigger>
              <TabsTrigger value="variations" className="gap-1.5">
                <Eye className="h-4 w-4" />
                Mensagens & Variações
              </TabsTrigger>
            </TabsList>

            <TabsContent
              value="logs"
              className="flex-1 flex flex-col gap-3 min-h-0 mt-3 overflow-hidden"
            >
              {errorBreakdown.length > 0 && (
                <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 space-y-2 shrink-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-red-400 flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4" />
                      Resumo de Erros
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleRetryErrors}
                      disabled={retryingErrors}
                      className="h-7 text-xs gap-1.5"
                    >
                      {retryingErrors ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3 w-3" />
                      )}
                      Reenfileirar Erros (sem DM)
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {errorBreakdown.map((item) => (
                      <Badge
                        key={item.reason}
                        variant="outline"
                        className="bg-red-500/10 text-red-300 border-red-500/20 text-[11px]"
                      >
                        {item.count}× {translateInstagramError(item.reason)}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {/* Filtros do log */}
              <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por @username..."
                    value={logsSearch}
                    onChange={(e) => {
                      setLogsSearch(e.target.value)
                      setLogsPage(1)
                    }}
                    className="pl-9 h-9"
                  />
                </div>
                <Select
                  value={logsStatusFilter}
                  onValueChange={(v) => {
                    setLogsStatusFilter(v)
                    setLogsPage(1)
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[170px] h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos os status</SelectItem>
                    <SelectItem value="pending">Pendentes</SelectItem>
                    <SelectItem value="sending">Enviando</SelectItem>
                    <SelectItem value="sent">Enviados</SelectItem>
                    <SelectItem value="error">Com Erro</SelectItem>
                    <SelectItem value="skipped">Ignorados</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex-1 overflow-y-auto border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lead & Mensagem</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Etapas (5 Ações)</TableHead>
                      <TableHead>Enviado em</TableHead>
                      <TableHead>Detalhe / Erro</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingLogs ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-32 text-center">
                          <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                        </TableCell>
                      </TableRow>
                    ) : logsRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-28 text-center text-muted-foreground">
                          Nenhum registro encontrado.
                        </TableCell>
                      </TableRow>
                    ) : (
                      logsRows.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="font-medium max-w-[230px]">
                            <a
                              href={`https://instagram.com/${encodeURIComponent(row.lead_username)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-pink-400 hover:underline whitespace-nowrap"
                            >
                              @{row.lead_username}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                            {row.message_rendered && (
                              <p
                                className="text-[11px] font-normal text-muted-foreground truncate mt-0.5"
                                title={row.message_rendered}
                              >
                                {row.message_rendered}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] uppercase",
                                row.status === "sent" &&
                                  "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
                                row.status === "error" &&
                                  "bg-red-500/10 text-red-400 border-red-500/30",
                                row.status === "sending" &&
                                  "bg-blue-500/10 text-blue-400 border-blue-500/30",
                                row.status === "pending" &&
                                  "bg-zinc-500/10 text-zinc-400 border-zinc-500/30",
                                row.status === "skipped" &&
                                  "bg-amber-500/10 text-amber-400 border-amber-500/30"
                              )}
                            >
                              {row.status === "sent"
                                ? "Enviado"
                                : row.status === "error"
                                  ? "Erro"
                                  : row.status === "sending"
                                    ? "Enviando"
                                    : row.status === "skipped"
                                      ? "Ignorado"
                                      : "Pendente"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <ActionMiniBadge label="DM" status={row.dm_status} />
                              <ActionMiniBadge label="Follow" status={row.follow_status} />
                              <ActionMiniBadge label="Story" status={row.story_status} />
                              <ActionMiniBadge label="Like" status={row.like_status} />
                              <ActionMiniBadge label="Coment." status={row.comment_status} />
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                            {formatDateTimeBR(row.sent_at)}
                          </TableCell>
                          <TableCell className="text-xs text-red-400 max-w-[220px]">
                            {row.error_message ? (
                              <span title={row.error_message}>
                                {translateInstagramError(row.error_message)}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            <TabsContent
              value="variations"
              className="flex-1 overflow-y-auto space-y-4 mt-3 pr-1"
            >
              {logsCampaign && (() => {
                const dmList =
                  Array.isArray(logsCampaign.message_variations) &&
                  logsCampaign.message_variations.length > 0
                    ? logsCampaign.message_variations
                    : logsCampaign.message_template
                      ? [logsCampaign.message_template]
                      : []

                const storyList =
                  Array.isArray(logsCampaign.story_reply_variations) &&
                  logsCampaign.story_reply_variations.length > 0
                    ? logsCampaign.story_reply_variations
                    : logsCampaign.story_reply_template
                      ? [logsCampaign.story_reply_template]
                      : []

                const commentList =
                  Array.isArray(logsCampaign.comment_variations) &&
                  logsCampaign.comment_variations.length > 0
                    ? logsCampaign.comment_variations
                    : logsCampaign.comment_template
                      ? [logsCampaign.comment_template]
                      : []

                const activeDayLabels = WEEK_DAYS.filter((d) =>
                  Array.isArray(logsCampaign.allowed_days)
                    ? logsCampaign.allowed_days.includes(d.value)
                    : false
                ).map((d) => d.label)

                return (
                  <div className="space-y-4">
                    {/* Resumo de cadência e ações */}
                    <div className="rounded-lg border border-border bg-muted/20 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-3">
                        <span>
                          <strong>Janela:</strong> {String(logsCampaign.start_hour).slice(0, 5)}–
                          {String(logsCampaign.end_hour).slice(0, 5)}
                        </span>
                        <span>
                          <strong>Delay:</strong> {logsCampaign.min_delay_min}–
                          {logsCampaign.max_delay_min} min
                        </span>
                        <span>
                          <strong>Dias:</strong>{" "}
                          {activeDayLabels.length > 0 ? activeDayLabels.join(", ") : "—"}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {logsCampaign.action_follow && (
                          <Badge variant="secondary" className="text-[10px]">
                            Follow
                          </Badge>
                        )}
                        {logsCampaign.action_like_post && (
                          <Badge variant="secondary" className="text-[10px]">
                            Curtir Post
                          </Badge>
                        )}
                        {logsCampaign.action_reply_story && (
                          <Badge variant="secondary" className="text-[10px]">
                            Responder Story
                          </Badge>
                        )}
                        {logsCampaign.action_comment_post && (
                          <Badge variant="secondary" className="text-[10px]">
                            Comentar Post
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* Variações de DM */}
                    <div className="space-y-2">
                      <h4 className="text-sm font-semibold flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-pink-400" />
                        Mensagens de Direct ({dmList.length}{" "}
                        {dmList.length === 1 ? "modelo" : "variações"})
                      </h4>
                      <div className="space-y-2">
                        {dmList.map((tpl, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-border bg-muted/15 p-3 space-y-1"
                          >
                            <Badge variant="outline" className="text-[10px]">
                              Variação #{idx + 1}
                            </Badge>
                            <p className="text-sm whitespace-pre-wrap text-foreground/90">{tpl}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Variações de Story */}
                    {(logsCampaign.action_reply_story || storyList.length > 0) && (
                      <div className="space-y-2">
                        <h4 className="text-sm font-semibold flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-pink-400" />
                          Respostas de Story ({storyList.length}{" "}
                          {storyList.length === 1 ? "modelo" : "variações"})
                        </h4>
                        <div className="space-y-2">
                          {storyList.map((tpl, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg border border-border bg-muted/15 p-3 space-y-1"
                            >
                              <Badge variant="outline" className="text-[10px]">
                                Variação #{idx + 1}
                              </Badge>
                              <p className="text-sm whitespace-pre-wrap text-foreground/90">{tpl}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Variações de Comentário */}
                    {(logsCampaign.action_comment_post || commentList.length > 0) && (
                      <div className="space-y-2">
                        <h4 className="text-sm font-semibold flex items-center gap-2">
                          <MessageSquare className="h-4 w-4 text-purple-400" />
                          Comentários em Post ({commentList.length}{" "}
                          {commentList.length === 1 ? "modelo" : "variações"})
                        </h4>
                        <div className="space-y-2">
                          {commentList.map((tpl, idx) => (
                            <div
                              key={idx}
                              className="rounded-lg border border-border bg-muted/15 p-3 space-y-1"
                            >
                              <Badge variant="outline" className="text-[10px]">
                                Variação #{idx + 1}
                              </Badge>
                              <p className="text-sm whitespace-pre-wrap text-foreground/90">{tpl}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })()}
            </TabsContent>
          </Tabs>

          <DialogFooter className="flex flex-row items-center justify-between sm:justify-between gap-2 pt-2">
            {detailsTab === "logs" ? (
              <>
                <div className="text-xs text-muted-foreground">
                  {logsTotal.toLocaleString("pt-BR")} registros • Página {logsPage} de{" "}
                  {logsTotalPages}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                    disabled={logsPage <= 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLogsPage((p) => Math.min(logsTotalPages, p + 1))}
                    disabled={logsPage >= logsTotalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setLogsCampaign(null)}>
                    Fechar
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="text-xs text-muted-foreground">
                  As mensagens acima usam distribuição balanceada e Spintax por lead.
                </div>
                <div className="flex items-center gap-2">
                  {logsCampaign && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        const target = logsCampaign
                        setLogsCampaign(null)
                        openEditSheet(target)
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar Variações
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => setLogsCampaign(null)}>
                    Fechar
                  </Button>
                </div>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
