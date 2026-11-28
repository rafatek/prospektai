"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
  Search,
  RefreshCw,
  Loader2,
  ExternalLink,
  Download,
  Megaphone,
  Send,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Lock,
  BadgeCheck,
  Briefcase,
  Users,
  Instagram,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { formatDateTimeBR } from "@/lib/instagram-utils"

export interface InstagramExtraction {
  id: string
  user_id: string
  name: string
  target_username: string
  target_full_name: string | null
  target_is_private: boolean
  target_followers_count: number
  captured_count: number
  last_max_id: string | null
  status: "running" | "paused" | "finished" | "cancelled" | "error"
  error_message: string | null
  started_at: string | null
  finished_at: string | null
  created_at: string
}

export interface InstagramLead {
  id: string
  user_id: string
  extraction_id: string | null
  username: string
  pk: number | null
  full_name: string | null
  is_private: boolean
  is_verified: boolean
  is_business: boolean
  phone: string | null
  email: string | null
  created_at: string
}

interface InstagramLeadsPanelProps {
  /** Rota destino ao clicar em "Criar Campanha com esta Lista" */
  campaignTargetUrl?: string
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  running: {
    label: "Extraindo",
    className: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30 animate-pulse",
  },
  paused: {
    label: "Pausada",
    className: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  },
  finished: {
    label: "Concluída",
    className: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  },
  cancelled: {
    label: "Cancelada",
    className: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
  },
  error: {
    label: "Erro",
    className: "bg-red-500/15 text-red-400 border-red-500/30",
  },
}

export function InstagramLeadsPanel({
  campaignTargetUrl = "/instagram/campanhas",
}: InstagramLeadsPanelProps) {
  const router = useRouter()

  const [extractions, setExtractions] = useState<InstagramExtraction[]>([])
  const [loadingExtractions, setLoadingExtractions] = useState(true)
  const [selectedExtractionId, setSelectedExtractionId] = useState<string>("all")
  const [extractionSearch, setExtractionSearch] = useState("")

  const [leads, setLeads] = useState<InstagramLead[]>([])
  const [loadingLeads, setLoadingLeads] = useState(true)
  const [totalLeads, setTotalLeads] = useState(0)
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<"all" | "public" | "private" | "verified" | "business">("all")
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(25)

  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([])
  const [exportingCsv, setExportingCsv] = useState(false)

  // Modal Enviar para CRM
  const [isCrmModalOpen, setIsCrmModalOpen] = useState(false)
  const [crmFolders, setCrmFolders] = useState<{ id: string; name: string }[]>([])
  const [targetCrmFolder, setTargetCrmFolder] = useState("Sem pasta")
  const [sendingToCrm, setSendingToCrm] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim())
      setCurrentPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const fetchExtractions = useCallback(async (silent = false) => {
    if (!silent) setLoadingExtractions(true)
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

      if (error) throw error
      setExtractions((data || []) as InstagramExtraction[])
    } catch (err) {
      console.error("Erro ao carregar extrações:", err)
      if (!silent) toast.error("Erro ao carregar extrações do Instagram")
    } finally {
      if (!silent) setLoadingExtractions(false)
    }
  }, [])

  const fetchLeads = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingLeads(true)
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        if (!user) return

        let query = supabase
          .from("instagram_leads")
          .select("*", { count: "exact" })
          .eq("user_id", user.id)

        if (selectedExtractionId !== "all") {
          query = query.eq("extraction_id", selectedExtractionId)
        }

        if (debouncedSearch) {
          const term = debouncedSearch.replace(/^@/, "")
          query = query.or(`username.ilike.%${term}%,full_name.ilike.%${term}%`)
        }

        if (typeFilter === "public") query = query.eq("is_private", false)
        if (typeFilter === "private") query = query.eq("is_private", true)
        if (typeFilter === "verified") query = query.eq("is_verified", true)
        if (typeFilter === "business") query = query.eq("is_business", true)

        const from = (currentPage - 1) * pageSize
        const to = from + pageSize - 1

        const { data, error, count } = await query
          .order("created_at", { ascending: false })
          .range(from, to)

        if (error) throw error
        setLeads((data || []) as InstagramLead[])
        setTotalLeads(count || 0)
      } catch (err) {
        console.error("Erro ao carregar leads do Instagram:", err)
        if (!silent) toast.error("Erro ao carregar leads do Instagram")
      } finally {
        if (!silent) setLoadingLeads(false)
      }
    },
    [selectedExtractionId, debouncedSearch, typeFilter, currentPage, pageSize]
  )

  useEffect(() => {
    fetchExtractions()
  }, [fetchExtractions])

  useEffect(() => {
    fetchLeads()
  }, [fetchLeads])

  // Polling automático a cada 5s enquanto houver extração em andamento
  const hasRunningExtraction = extractions.some((ext) => ext.status === "running")
  useEffect(() => {
    if (!hasRunningExtraction) return
    const interval = setInterval(() => {
      fetchExtractions(true)
      fetchLeads(true)
    }, 5000)
    return () => clearInterval(interval)
  }, [hasRunningExtraction, fetchExtractions, fetchLeads])

  const handleSelectExtraction = (extId: string) => {
    setSelectedExtractionId(extId)
    setCurrentPage(1)
    setSelectedLeadIds([])
  }

  const handleDeleteExtraction = async (extId: string) => {
    try {
      const { error } = await supabase
        .from("instagram_extractions")
        .delete()
        .eq("id", extId)

      if (error) throw error
      if (selectedExtractionId === extId) {
        setSelectedExtractionId("all")
      }
      setSelectedLeadIds([])
      toast.success("Extração e leads vinculados removidos.")
      fetchExtractions()
      fetchLeads()
    } catch (err: any) {
      toast.error(err.message || "Erro ao excluir extração")
    }
  }

  const handleToggleAllPage = (checked: boolean) => {
    if (checked) {
      setSelectedLeadIds(leads.map((l) => l.id))
    } else {
      setSelectedLeadIds([])
    }
  }

  const handleToggleLead = (id: string, checked: boolean) => {
    setSelectedLeadIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id)
    )
  }

  const fetchMatchingLeadsForAction = async (): Promise<InstagramLead[]> => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return []

    if (selectedLeadIds.length > 0) {
      const { data, error } = await supabase
        .from("instagram_leads")
        .select("*")
        .eq("user_id", user.id)
        .in("id", selectedLeadIds)
      if (error) throw error
      return (data || []) as InstagramLead[]
    }

    let query = supabase
      .from("instagram_leads")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5000)

    if (selectedExtractionId !== "all") {
      query = query.eq("extraction_id", selectedExtractionId)
    }
    if (debouncedSearch) {
      const term = debouncedSearch.replace(/^@/, "")
      query = query.or(`username.ilike.%${term}%,full_name.ilike.%${term}%`)
    }
    if (typeFilter === "public") query = query.eq("is_private", false)
    if (typeFilter === "private") query = query.eq("is_private", true)
    if (typeFilter === "verified") query = query.eq("is_verified", true)
    if (typeFilter === "business") query = query.eq("is_business", true)

    const { data, error } = await query
    if (error) throw error
    return (data || []) as InstagramLead[]
  }

  const handleExportCsv = async () => {
    setExportingCsv(true)
    try {
      const rows = await fetchMatchingLeadsForAction()
      if (rows.length === 0) {
        toast.info("Nenhum lead para exportar.")
        return
      }

      const escapeCsv = (val: unknown) => {
        const s = String(val ?? "").replace(/"/g, '""')
        return `"${s}"`
      }

      const headers = [
        "username",
        "nome_completo",
        "link_perfil",
        "privado",
        "verificado",
        "business",
        "telefone",
        "email",
        "capturado_em",
      ]

      const lines = [
        headers.join(","),
        ...rows.map((r) =>
          [
            escapeCsv(r.username),
            escapeCsv(r.full_name || ""),
            escapeCsv(`https://instagram.com/${r.username}`),
            escapeCsv(r.is_private ? "Sim" : "Não"),
            escapeCsv(r.is_verified ? "Sim" : "Não"),
            escapeCsv(r.is_business ? "Sim" : "Não"),
            escapeCsv(r.phone || ""),
            escapeCsv(r.email || ""),
            escapeCsv(r.created_at),
          ].join(",")
        ),
      ]

      const blob = new Blob(["\uFEFF" + lines.join("\n")], {
        type: "text/csv;charset=utf-8;",
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `leads-instagram-${new Date().toISOString().slice(0, 10)}.csv`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)

      toast.success(`${rows.length} leads exportados em CSV!`)
    } catch (err: any) {
      toast.error(err.message || "Erro ao exportar CSV")
    } finally {
      setExportingCsv(false)
    }
  }

  const handleCreateCampaignFromList = (overrideExtractionId?: string) => {
    const extId = overrideExtractionId ?? (selectedExtractionId !== "all" ? selectedExtractionId : null)

    if (typeof window !== "undefined") {
      if (selectedLeadIds.length > 0 && !overrideExtractionId) {
        sessionStorage.setItem(
          "prospektia_ig_campaign_seed",
          JSON.stringify({ leadIds: selectedLeadIds, extractionId: extId })
        )
      } else {
        sessionStorage.removeItem("prospektia_ig_campaign_seed")
      }
    }

    const sep = campaignTargetUrl.includes("?") ? "&" : "?"
    const params = new URLSearchParams({ create: "1" })
    if (extId) params.set("extraction_id", extId)
    if (selectedLeadIds.length > 0 && !overrideExtractionId) params.set("from_selection", "1")

    router.push(`${campaignTargetUrl}${sep}${params.toString()}`)
  }

  const openSendToCrmModal = async () => {
    if (selectedLeadIds.length === 0 && totalLeads === 0) {
      toast.info("Selecione ao menos um lead para enviar ao CRM.")
      return
    }
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data: folders } = await supabase
        .from("folders")
        .select("id, name")
        .eq("user_id", user.id)
        .order("name")

      setCrmFolders(folders || [])
      setIsCrmModalOpen(true)
    } catch {
      toast.error("Erro ao carregar pastas do CRM")
    }
  }

  const handleConfirmSendToCrm = async () => {
    setSendingToCrm(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) throw new Error("Usuário não autenticado")

      const leadsToSend = await fetchMatchingLeadsForAction()
      if (leadsToSend.length === 0) {
        toast.info("Nenhum lead encontrado para enviar.")
        return
      }

      const { data: cols } = await supabase
        .from("kanban_columns")
        .select("id, title")
        .eq("user_id", user.id)
        .order("position", { ascending: true })

      const defaultCol =
        cols?.find((c: { id: string; title: string }) => c.title === "Novos Leads")?.id ||
        cols?.[0]?.id ||
        null

      const chunkSize = 500
      let inserted = 0

      for (let i = 0; i < leadsToSend.length; i += chunkSize) {
        const chunk = leadsToSend.slice(i, i + chunkSize).map((l) => ({
          user_id: user.id,
          full_name: l.full_name?.trim() || `@${l.username}`,
          whatsapp: l.phone ? l.phone.replace(/\D/g, "") : null,
          company_name: `@${l.username}`,
          origin: "Instagram",
          folder: targetCrmFolder || "Sem pasta",
          column_id: defaultCol,
        }))

        const { error } = await supabase.from("leads").insert(chunk)
        if (error) throw error
        inserted += chunk.length
      }

      toast.success(`${inserted} leads enviados para o CRM principal!`)
      setIsCrmModalOpen(false)
      setSelectedLeadIds([])
    } catch (err: any) {
      toast.error(err.message || "Erro ao enviar leads para o CRM")
    } finally {
      setSendingToCrm(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalLeads / pageSize))

  return (
    <div className="space-y-6">
      {/* Seção 1: Painel de Extrações */}
      <Card className="border-pink-500/20 bg-card/60 backdrop-blur-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Instagram className="h-5 w-5 text-pink-500" />
              Extrações de Seguidores
              {hasRunningExtraction && (
                <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px]">
                  Atualização ao vivo (5s)
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              Clique em uma extração para filtrar os leads capturados pela extensão.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              fetchExtractions()
              fetchLeads()
            }}
            disabled={loadingExtractions}
            className="gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingExtractions ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </CardHeader>
        <CardContent>
          {loadingExtractions ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-pink-500" />
            </div>
          ) : extractions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Nenhuma extração realizada ainda. Abra um perfil no Instagram, clique na extensão{" "}
              <strong>ProspektIA-Insta</strong> e inicie uma extração.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant={selectedExtractionId === "all" ? "default" : "outline"}
                    onClick={() => handleSelectExtraction("all")}
                  >
                    Todas as extrações ({extractions.length})
                  </Button>
                  <span className="text-[11px] text-muted-foreground">
                    Leads repetidos entre perfis são deduplicados por @username sem duplicar na base.
                  </span>
                </div>

                {extractions.length > 3 && (
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Filtrar extração por @perfil..."
                      value={extractionSearch}
                      onChange={(e) => setExtractionSearch(e.target.value)}
                      className="pl-8 h-8 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 max-h-[420px] overflow-y-auto pr-1">
                {extractions
                  .filter((ext) => {
                    const q = extractionSearch.trim().replace(/^@/, "").toLowerCase()
                    if (!q) return true
                    return (
                      ext.name.toLowerCase().includes(q) ||
                      ext.target_username.toLowerCase().includes(q)
                    )
                  })
                  .map((ext) => {
                  const target = ext.target_followers_count || 0
                  const pct =
                    target > 0
                      ? Math.min(100, Math.round((ext.captured_count / target) * 100))
                      : ext.status === "finished"
                        ? 100
                        : 0
                  const badge = STATUS_BADGE[ext.status] || STATUS_BADGE.paused
                  const isSelected = selectedExtractionId === ext.id

                  return (
                    <div
                      key={ext.id}
                      onClick={() => handleSelectExtraction(ext.id)}
                      className={cn(
                        "cursor-pointer rounded-xl border p-4 transition-all space-y-3",
                        isSelected
                          ? "border-pink-500 bg-pink-500/5 shadow-sm"
                          : "border-border bg-muted/15 hover:bg-muted/30"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-semibold text-sm truncate">{ext.name}</h4>
                          <p className="text-xs text-muted-foreground truncate">
                            Alvo: @{ext.target_username}
                          </p>
                        </div>
                        <Badge variant="outline" className={cn("text-[10px] shrink-0", badge.className)}>
                          {badge.label}
                        </Badge>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-muted-foreground">Progresso</span>
                          <span className="font-mono font-medium">
                            {ext.captured_count.toLocaleString("pt-BR")}
                            {target > 0 ? ` / ${target.toLocaleString("pt-BR")}` : " capturados"}
                          </span>
                        </div>
                        <Progress value={pct} className="h-1.5" />
                      </div>

                      {ext.error_message && (
                        <p className="text-[11px] text-red-400 truncate" title={ext.error_message}>
                          {ext.error_message}
                        </p>
                      )}

                      <div
                        className="flex items-center justify-between pt-1 border-t border-border/50 gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTimeBR(ext.created_at)}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-pink-400 hover:text-pink-300 hover:bg-pink-500/10 gap-1"
                            onClick={() => handleCreateCampaignFromList(ext.id)}
                          >
                            <Megaphone className="h-3.5 w-3.5" />
                            Campanha
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Excluir extração "{ext.name}"?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  Todos os leads vinculados exclusivamente a esta extração também serão removidos.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDeleteExtraction(ext.id)}
                                  className="bg-red-600 hover:bg-red-700 text-white"
                                >
                                  Excluir
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Seção 2: Tabela de Leads Capturados */}
      <Card>
        <CardHeader>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                Leads Capturados do Instagram
              </CardTitle>
              <CardDescription>
                {totalLeads.toLocaleString("pt-BR")} leads encontrados
                {selectedLeadIds.length > 0 && ` • ${selectedLeadIds.length} selecionados`}
              </CardDescription>
            </div>

            {/* Ações em lote */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                disabled={exportingCsv || totalLeads === 0}
                className="gap-1.5"
              >
                {exportingCsv ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Exportar CSV {selectedLeadIds.length > 0 ? `(${selectedLeadIds.length})` : ""}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={openSendToCrmModal}
                disabled={totalLeads === 0}
                className="gap-1.5"
              >
                <Send className="h-4 w-4" />
                Enviar para o CRM
              </Button>

              <Button
                size="sm"
                onClick={() => handleCreateCampaignFromList()}
                disabled={totalLeads === 0}
                className="gap-1.5 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-700 hover:to-purple-700 text-white"
              >
                <Megaphone className="h-4 w-4" />
                Criar Campanha com esta Lista
              </Button>
            </div>
          </div>

          {/* Filtros */}
          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por @username ou nome completo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            <Select
              value={typeFilter}
              onValueChange={(v: any) => {
                setTypeFilter(v)
                setCurrentPage(1)
              }}
            >
              <SelectTrigger className="w-full sm:w-[190px]">
                <SelectValue placeholder="Filtrar por tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os perfis</SelectItem>
                <SelectItem value="public">Somente públicos</SelectItem>
                <SelectItem value="private">Somente privados</SelectItem>
                <SelectItem value="verified">Verificados</SelectItem>
                <SelectItem value="business">Business</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12 pl-4">
                  <Checkbox
                    checked={leads.length > 0 && selectedLeadIds.length === leads.length}
                    onCheckedChange={(checked) => handleToggleAllPage(!!checked)}
                    aria-label="Selecionar todos da página"
                  />
                </TableHead>
                <TableHead>@Username</TableHead>
                <TableHead>Nome Completo</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Capturado em</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingLeads ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                  </TableCell>
                </TableRow>
              ) : leads.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                    Nenhum lead encontrado para os filtros aplicados.
                  </TableCell>
                </TableRow>
              ) : (
                leads.map((lead) => (
                  <TableRow key={lead.id}>
                    <TableCell className="pl-4">
                      <Checkbox
                        checked={selectedLeadIds.includes(lead.id)}
                        onCheckedChange={(checked) => handleToggleLead(lead.id, !!checked)}
                        aria-label={`Selecionar @${lead.username}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">
                      <a
                        href={`https://instagram.com/${encodeURIComponent(lead.username)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-pink-400 hover:text-pink-300 hover:underline"
                      >
                        @{lead.username}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate">
                      {lead.full_name || "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {lead.is_private ? (
                          <Badge
                            variant="outline"
                            className="bg-amber-500/10 text-amber-400 border-amber-500/20 gap-1 text-[11px]"
                          >
                            <Lock className="h-3 w-3" />
                            Privado
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20 text-[11px]"
                          >
                            Público
                          </Badge>
                        )}
                        {lead.is_verified && (
                          <Badge
                            variant="outline"
                            className="bg-blue-500/10 text-blue-400 border-blue-500/20 gap-1 text-[11px]"
                          >
                            <BadgeCheck className="h-3 w-3" />
                            Verificado
                          </Badge>
                        )}
                        {lead.is_business && (
                          <Badge
                            variant="outline"
                            className="bg-purple-500/10 text-purple-400 border-purple-500/20 gap-1 text-[11px]"
                          >
                            <Briefcase className="h-3 w-3" />
                            Business
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTimeBR(lead.created_at)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {/* Paginação */}
          <div className="border-t p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">Itens por página:</span>
              <Select
                value={String(pageSize)}
                onValueChange={(v) => {
                  setPageSize(Number(v))
                  setCurrentPage(1)
                }}
              >
                <SelectTrigger className="h-8 w-[74px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="text-xs text-muted-foreground">
              {totalLeads > 0
                ? `Exibindo ${(currentPage - 1) * pageSize + 1}–${Math.min(
                    currentPage * pageSize,
                    totalLeads
                  )} de ${totalLeads.toLocaleString("pt-BR")}`
                : "0 registros"}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs font-medium">
                Página {currentPage} de {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Modal: Enviar para o CRM principal */}
      <Dialog open={isCrmModalOpen} onOpenChange={setIsCrmModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar Leads para o CRM Principal</DialogTitle>
            <DialogDescription>
              {selectedLeadIds.length > 0
                ? `${selectedLeadIds.length} leads selecionados serão copiados para a sua base principal de Leads/CRM.`
                : `Todos os ${totalLeads.toLocaleString("pt-BR")} leads do filtro atual serão copiados para o CRM (até 5.000 por lote).`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label className="text-sm font-medium">Pasta de destino no CRM</label>
            <Select value={targetCrmFolder} onValueChange={setTargetCrmFolder}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Sem pasta">Sem pasta</SelectItem>
                {crmFolders.map((f) => (
                  <SelectItem key={f.id} value={f.name}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCrmModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleConfirmSendToCrm} disabled={sendingToCrm} className="gap-2">
              {sendingToCrm && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar Envio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
