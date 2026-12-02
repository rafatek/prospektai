"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Progress } from "@/components/ui/progress"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Plus,
  Edit2,
  Trash2,
  Loader2,
  Upload,
  HardDrive,
  Download,
  ExternalLink,
  ImagePlus,
} from "lucide-react"
import { toast } from "sonner"
import {
  getAdminTools,
  getAdminStorageStats,
  upsertTool,
  deleteTool,
} from "@/lib/actions/admin"
import {
  PLAN_FEATURES,
  formatBytes,
  type AppToolRecord,
  type PlanFeatureKey,
} from "@/lib/plans"
import type { VpsStorageStats } from "@/lib/vps-storage"

export function ToolsManager() {
  const [tools, setTools] = useState<AppToolRecord[]>([])
  const [storageStats, setStorageStats] = useState<VpsStorageStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)

  const [editingId, setEditingId] = useState<string | undefined>(undefined)
  const [slug, setSlug] = useState("")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [imageUrl, setImageUrl] = useState("/placeholder.jpg")
  const [tag, setTag] = useState("NOVO")
  const [version, setVersion] = useState("1.0.0")
  const [downloadType, setDownloadType] = useState<"vps" | "external">("vps")
  const [fileName, setFileName] = useState<string | null>(null)
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0)
  const [externalUrl, setExternalUrl] = useState("")
  const [tutorialUrl, setTutorialUrl] = useState("")
  const [requiredFeature, setRequiredFeature] = useState<string>("none")
  const [sortOrder, setSortOrder] = useState(1)
  const [isActive, setIsActive] = useState(true)

  const loadData = useCallback(async () => {
    setLoading(true)
    const [toolsRes, storageRes] = await Promise.all([
      getAdminTools(),
      getAdminStorageStats(),
    ])
    if (toolsRes.error) {
      toast.error("Erro ao carregar ferramentas: " + toolsRes.error)
    } else {
      setTools(toolsRes.data)
    }
    if (storageRes.stats) {
      setStorageStats(storageRes.stats)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openNewTool = () => {
    setEditingId(undefined)
    setSlug("")
    setName("")
    setDescription("")
    setImageUrl("/placeholder.jpg")
    setTag("NOVO")
    setVersion("1.0.0")
    setDownloadType("vps")
    setFileName(null)
    setFileSizeBytes(0)
    setExternalUrl("")
    setTutorialUrl("")
    setRequiredFeature("none")
    setSortOrder(tools.length + 1)
    setIsActive(true)
    setIsModalOpen(true)
  }

  const openEditTool = (tool: AppToolRecord) => {
    setEditingId(tool.id)
    setSlug(tool.slug)
    setName(tool.name)
    setDescription(tool.description || "")
    setImageUrl(tool.image_url || "/placeholder.jpg")
    setTag(tool.tag || "NOVO")
    setVersion(tool.version || "1.0.0")
    setDownloadType(tool.download_type || "external")
    setFileName(tool.file_name || null)
    setFileSizeBytes(tool.file_size_bytes || 0)
    setExternalUrl(tool.external_url || "")
    setTutorialUrl(tool.tutorial_youtube_url || "")
    setRequiredFeature(tool.required_feature || "none")
    setSortOrder(tool.sort_order || 0)
    setIsActive(Boolean(tool.is_active))
    setIsModalOpen(true)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append("file", file)
      if (slug.trim()) formData.append("slug", slug.trim())

      const res = await fetch("/api/admin/tools/upload", {
        method: "POST",
        body: formData,
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Falha no upload")
      }

      setDownloadType("vps")
      setFileName(json.data.file_name)
      setFileSizeBytes(json.data.file_size_bytes)
      toast.success(`Arquivo "${file.name}" salvo na VPS!`)
    } catch (err: any) {
      toast.error(err?.message || "Erro ao enviar arquivo para a VPS")
    } finally {
      setUploading(false)
      e.target.value = ""
    }
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingImage(true)
    try {
      const formData = new FormData()
      formData.append("file", file)
      if (slug.trim()) formData.append("slug", slug.trim())

      const res = await fetch("/api/admin/tools/upload-image", {
        method: "POST",
        body: formData,
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Falha ao enviar imagem")
      }

      setImageUrl(json.data.image_url)
      toast.success(`Imagem "${file.name}" enviada para a VPS!`)
    } catch (err: any) {
      toast.error(err?.message || "Erro ao enviar imagem de capa")
    } finally {
      setUploadingImage(false)
      e.target.value = ""
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (downloadType === "vps" && !fileName) {
      toast.error("Envie um arquivo para a VPS ou mude para Link Externo.")
      return
    }
    if (downloadType === "external" && !externalUrl.trim()) {
      toast.error("Informe a URL externa de download.")
      return
    }

    setSaving(true)
    try {
      const res = await upsertTool({
        id: editingId,
        slug,
        name,
        description,
        image_url: imageUrl,
        tag,
        version,
        download_type: downloadType,
        file_name: fileName,
        file_size_bytes: fileSizeBytes,
        external_url: externalUrl,
        tutorial_youtube_url: tutorialUrl,
        required_feature: requiredFeature === "none" ? null : (requiredFeature as PlanFeatureKey),
        is_active: isActive,
        sort_order: sortOrder,
      })

      if (!res.success) {
        toast.error("Erro ao salvar ferramenta: " + res.error)
        return
      }

      toast.success("Ferramenta salva com sucesso!")
      setIsModalOpen(false)
      await loadData()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    const res = await deleteTool(id)
    if (!res.success) {
      toast.error("Erro ao excluir: " + res.error)
      return
    }
    toast.success("Ferramenta removida.")
    await loadData()
  }

  return (
    <div className="space-y-6">
      {/* Status do Volume da VPS (50 GB) */}
      <Card className="border-emerald-500/20 bg-emerald-500/5">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-emerald-400" />
                Volume Local da VPS (Cota de 50 GB)
              </CardTitle>
              <CardDescription>
                Arquivos pesados (.zip, .crx, instaladores) são gravados direto no disco da VPS, sem consumir a cota do Supabase Free.
              </CardDescription>
            </div>
            {storageStats && (
              <Badge variant="outline" className="font-mono text-xs w-fit">
                {formatBytes(storageStats.usedBytes)} / {formatBytes(storageStats.maxBytes)} ({storageStats.fileCount} arquivos)
              </Badge>
            )}
          </div>
        </CardHeader>
        {storageStats && (
          <CardContent className="space-y-2">
            <Progress value={storageStats.usedPercent} className="h-2" />
            <p className="text-[11px] text-muted-foreground font-mono">
              Diretório na VPS: {storageStats.directory}
            </p>
          </CardContent>
        )}
      </Card>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold">Ferramentas & Extensões</h3>
          <p className="text-sm text-muted-foreground">
            Gerencie os cards da aba Ferramentas, faça upload de novas versões e vincule à permissão do plano.
          </p>
        </div>
        <Button onClick={openNewTool} className="gap-2">
          <Plus className="h-4 w-4" />
          Nova Ferramenta
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tools.map((tool) => {
            const downloadHref =
              tool.download_type === "vps" && tool.file_name
                ? `/api/tools/download/${encodeURIComponent(tool.file_name)}`
                : tool.external_url

            return (
              <Card key={tool.id} className="flex flex-col justify-between overflow-hidden">
                <div className="relative aspect-video w-full bg-muted/30 border-b border-border/50 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tool.image_url || "/placeholder.jpg"}
                    alt={tool.name}
                    className="h-full w-full object-cover"
                  />
                  {tool.tag && (
                    <Badge className="absolute top-2 right-2 bg-black/70 text-white border-white/10 text-[10px]">
                      {tool.tag}
                    </Badge>
                  )}
                </div>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        {tool.name}
                        <Badge variant={tool.is_active ? "default" : "secondary"}>
                          {tool.is_active ? "Ativa" : "Oculta"}
                        </Badge>
                      </CardTitle>
                      <CardDescription className="text-xs mt-1">
                        slug: <code>{tool.slug}</code> • v{tool.version} • {tool.tag}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {tool.description || "Sem descrição"}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {tool.download_type === "vps"
                        ? `VPS (${formatBytes(tool.file_size_bytes)})`
                        : "Link Externo"}
                    </Badge>
                    {tool.required_feature && (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-blue-500/10 text-blue-400 border-blue-500/30"
                      >
                        Permissão: {tool.required_feature}
                      </Badge>
                    )}
                  </div>

                  {downloadHref && (
                    <a
                      href={downloadHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline inline-flex items-center gap-1 truncate max-w-full"
                    >
                      {tool.download_type === "vps" ? (
                        <Download className="h-3 w-3 shrink-0" />
                      ) : (
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      )}
                      <span className="truncate">{tool.file_name || downloadHref}</span>
                    </a>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditTool(tool)}
                      className="gap-1.5"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      Editar / Subir Arquivo
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(tool.id)}
                      className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal Criar / Editar Ferramenta */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? `Editar Ferramenta — ${name}` : "Nova Ferramenta / Extensão"}
            </DialogTitle>
            <DialogDescription>
              Suba um arquivo direto para os 50 GB da VPS ou informe um link externo.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 py-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Nome *</Label>
                <Input
                  required
                  placeholder="Ex: Instagram Hunter"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Slug *</Label>
                <Input
                  required
                  placeholder="Ex: instagram"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Descrição</Label>
              <Textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Tag</Label>
                <Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="POPULAR" />
              </div>
              <div className="space-y-1.5">
                <Label>Versão</Label>
                <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" />
              </div>
              <div className="space-y-1.5">
                <Label>Ordem</Label>
                <Input
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                />
              </div>
            </div>

            {/* Imagem de Capa (Upload na VPS ou URL) */}
            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Label className="text-sm font-semibold">Imagem de Capa do Card</Label>
                  <p className="text-[11px] text-amber-300/90 mt-0.5 font-medium">
                    Padrão recomendado: <strong>1280 × 720 px</strong> (16:9 sem cortes) ou{" "}
                    <strong>600 × 400 px</strong> (mesmo tamanho das capas atuais) • PNG, JPG ou WEBP (máx. 10 MB)
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-2 rounded-md bg-secondary px-3 py-2 text-xs font-medium text-secondary-foreground hover:bg-secondary/80 shrink-0">
                  {uploadingImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  {uploadingImage ? "Enviando..." : "Subir Imagem (VPS)"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleImageUpload}
                    disabled={uploadingImage}
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-[180px_1fr] items-center">
                <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-border bg-background/60">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl || "/placeholder.jpg"}
                    alt="Prévia da capa"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">
                    Ou informe manualmente uma URL / arquivo em /public
                  </Label>
                  <Input
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="/maps.png ou https://..."
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Permissão do Plano Necessária</Label>
              <Select value={requiredFeature} onValueChange={setRequiredFeature}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Livre (todos planos ativos)</SelectItem>
                  {PLAN_FEATURES.map((f) => (
                    <SelectItem key={f.key} value={f.key}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Link do Tutorial (YouTube)</Label>
              <Input
                value={tutorialUrl}
                onChange={(e) => setTutorialUrl(e.target.value)}
                placeholder="https://youtu.be/..."
              />
            </div>

            {/* Origem do Download */}
            <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-sm font-semibold">Arquivo de Download</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={downloadType === "vps" ? "default" : "outline"}
                    onClick={() => setDownloadType("vps")}
                  >
                    Subir na VPS
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={downloadType === "external" ? "default" : "outline"}
                    onClick={() => setDownloadType("external")}
                  >
                    Link Externo
                  </Button>
                </div>
              </div>

              {downloadType === "vps" ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <label className="cursor-pointer inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                      {uploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      {uploading ? "Enviando para VPS..." : "Selecionar arquivo (.zip, .crx, etc.)"}
                      <input
                        type="file"
                        className="hidden"
                        onChange={handleFileUpload}
                        disabled={uploading}
                      />
                    </label>
                  </div>

                  {fileName ? (
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300">
                      Arquivo salvo na VPS: <strong className="font-mono">{fileName}</strong> (
                      {formatBytes(fileSizeBytes)})
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Nenhum arquivo enviado ainda para esta ferramenta.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-xs">URL Externa (ou /downloads/...)</Label>
                  <Input
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://... ou /downloads/ProspektIA-Insta.crx"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <Label className="text-sm">Ferramenta Visível para Clientes</Label>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving || uploading || uploadingImage} className="gap-2">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar Ferramenta
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
