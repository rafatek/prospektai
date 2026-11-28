"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { PlayCircle, Save, Loader2, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { getAdminTutorials, upsertTutorial, deleteTutorial } from "@/lib/actions/admin"
import type { AppTutorialRecord } from "@/lib/plans"

function extractYoutubeId(url: string): string | null {
  const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/
  const match = url.match(regExp)
  return match && match[2].length === 11 ? match[2] : null
}

export function TutorialsManager() {
  const [tutorials, setTutorials] = useState<AppTutorialRecord[]>([])
  const [draftUrls, setDraftUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  const [isAddOpen, setIsAddOpen] = useState(false)
  const [newRoute, setNewRoute] = useState("")
  const [newLabel, setNewLabel] = useState("")
  const [newUrl, setNewUrl] = useState("")
  const [adding, setAdding] = useState(false)

  const loadTutorials = useCallback(async () => {
    setLoading(true)
    const { data, error } = await getAdminTutorials()
    if (error) {
      toast.error("Erro ao carregar tutoriais: " + error)
    } else {
      setTutorials(data)
      const map: Record<string, string> = {}
      data.forEach((t) => {
        map[t.id] = t.youtube_url
      })
      setDraftUrls(map)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadTutorials()
  }, [loadTutorials])

  const handleSaveRow = async (item: AppTutorialRecord) => {
    setSavingId(item.id)
    try {
      const nextUrl = (draftUrls[item.id] ?? item.youtube_url).trim()
      const res = await upsertTutorial({
        id: item.id,
        route_key: item.route_key,
        label: item.label,
        youtube_url: nextUrl,
        is_active: true,
      })

      if (!res.success) {
        toast.error("Erro ao salvar tutorial: " + res.error)
        return
      }
      toast.success(`Tutorial de "${item.label}" atualizado!`)
      await loadTutorials()
    } finally {
      setSavingId(null)
    }
  }

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault()
    setAdding(true)
    try {
      const res = await upsertTutorial({
        route_key: newRoute,
        label: newLabel,
        youtube_url: newUrl,
        is_active: true,
      })
      if (!res.success) {
        toast.error("Erro ao adicionar tutorial: " + res.error)
        return
      }
      toast.success("Rota de tutorial salva!")
      setIsAddOpen(false)
      setNewRoute("")
      setNewLabel("")
      setNewUrl("")
      await loadTutorials()
    } finally {
      setAdding(false)
    }
  }

  const handleDelete = async (item: AppTutorialRecord) => {
    const res = await deleteTutorial(item.id)
    if (!res.success) {
      toast.error("Erro ao remover: " + res.error)
      return
    }
    toast.success("Tutorial removido.")
    await loadTutorials()
  }

  const previewId = previewUrl ? extractYoutubeId(previewUrl) : null

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-semibold">Tutoriais das Abas (YouTube)</h3>
          <p className="text-sm text-muted-foreground">
            Atualize o vídeo exibido no botão <strong>Ver Tutorial</strong> de cada página sem precisar atualizar a VPS.
          </p>
        </div>
        <Button onClick={() => setIsAddOpen(true)} variant="outline" className="gap-2">
          <Plus className="h-4 w-4" />
          Nova Rota
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
        </div>
      ) : (
        <div className="grid gap-3">
          {tutorials.map((item) => {
            const currentUrl = draftUrls[item.id] ?? item.youtube_url
            const validId = extractYoutubeId(currentUrl)
            const isDirty = currentUrl.trim() !== item.youtube_url.trim()

            return (
              <Card key={item.id}>
                <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
                  <div className="min-w-[230px] space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{item.label}</span>
                      {validId ? (
                        <Badge
                          variant="outline"
                          className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                        >
                          YouTube OK
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-[10px] bg-amber-500/10 text-amber-400 border-amber-500/30"
                        >
                          Link inválido
                        </Badge>
                      )}
                    </div>
                    <code className="text-xs text-muted-foreground font-mono">
                      {item.route_key}
                    </code>
                  </div>

                  <div className="flex flex-1 items-center gap-2">
                    <Input
                      value={currentUrl}
                      onChange={(e) =>
                        setDraftUrls((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="https://youtu.be/..."
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!validId}
                      onClick={() => setPreviewUrl(currentUrl)}
                      className="gap-1.5 shrink-0"
                    >
                      <PlayCircle className="h-4 w-4" />
                      Testar
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={savingId === item.id}
                      variant={isDirty ? "default" : "secondary"}
                      onClick={() => handleSaveRow(item)}
                      className="gap-1.5 shrink-0"
                    >
                      {savingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      Salvar
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => handleDelete(item)}
                      className="text-muted-foreground hover:text-red-400 shrink-0"
                      title="Remover"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal Preview */}
      <Dialog open={!!previewUrl} onOpenChange={(o) => !o && setPreviewUrl(null)}>
        <DialogContent className="sm:max-w-2xl p-0 overflow-hidden bg-black">
          <DialogHeader className="p-4 pb-2">
            <DialogTitle>Pré-visualização do Tutorial</DialogTitle>
          </DialogHeader>
          <div className="aspect-video w-full">
            {previewId && (
              <iframe
                width="100%"
                height="100%"
                src={`https://www.youtube.com/embed/${previewId}`}
                title="Preview Tutorial"
                allowFullScreen
                className="w-full h-full"
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Adicionar Rota */}
      <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adicionar Rota de Tutorial</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddRoute} className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Rota *</Label>
              <Input
                required
                placeholder="/minha-nova-aba"
                value={newRoute}
                onChange={(e) => setNewRoute(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nome da Aba *</Label>
              <Input
                required
                placeholder="Ex: Nova Aba"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Link do YouTube *</Label>
              <Input
                required
                placeholder="https://youtu.be/..."
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={adding}>
                {adding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
