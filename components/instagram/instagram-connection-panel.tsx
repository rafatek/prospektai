"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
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
  KeyRound,
  Plus,
  Trash2,
  Copy,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Loader2,
  Download,
  Instagram,
  AlertTriangle,
  ShieldCheck,
  Chrome,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import { copyTextWithToast, formatDateTimeBR } from "@/lib/instagram-utils"
import { usePlan } from "@/components/plan-provider"

interface ApiKeyItem {
  id: string
  name: string
  key_prefix: string
  is_active: boolean
  last_used_at: string | null
  created_at: string
}

interface InstagramAccount {
  id: string
  ig_username: string
  ig_user_pk: number | null
  is_valid: boolean
  last_synced_at: string | null
}

const EXTENSION_DOWNLOAD_URL =
  process.env.NEXT_PUBLIC_INSTAGRAM_EXTENSION_URL || "/downloads/ProspektIA-Insta.crx"

export function InstagramConnectionPanel() {
  const { tools } = usePlan()
  // Prioriza a ferramenta "prospektia-insta" (sincronizada com /ferramentas e /admin); fallback para "instagram"
  const instagramTool =
    tools.find((t) => t.slug === "prospektia-insta") ||
    tools.find((t) => t.slug === "instagram")
  const rawExtensionDownloadUrl =
    instagramTool?.download_type === "vps" && instagramTool.file_name
      ? `/api/tools/download/${encodeURIComponent(instagramTool.file_name)}`
      : instagramTool?.external_url || EXTENSION_DOWNLOAD_URL
  const extensionDownloadUrl =
    rawExtensionDownloadUrl === "/downloads/prospektia-insta.zip"
      ? "/downloads/ProspektIA-Insta.crx"
      : rawExtensionDownloadUrl
  const isVpsExtensionDownload =
    instagramTool?.download_type === "vps" && Boolean(instagramTool.file_name)
  const isCrxExtension = extensionDownloadUrl.toLowerCase().split("?")[0].endsWith(".crx")

  const [keys, setKeys] = useState<ApiKeyItem[]>([])
  const [accounts, setAccounts] = useState<InstagramAccount[]>([])
  const [loadingKeys, setLoadingKeys] = useState(true)
  const [loadingAccounts, setLoadingAccounts] = useState(true)

  const [newKeyName, setNewKeyName] = useState("")
  const [creatingKey, setCreatingKey] = useState(false)
  const [deletingKeyId, setDeletingKeyId] = useState<string | null>(null)
  const [removingAccountId, setRemovingAccountId] = useState<string | null>(null)

  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null)
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false)

  const [panelUrl, setPanelUrl] = useState(
    process.env.NEXT_PUBLIC_APP_URL || "https://app.prospektia.com"
  )

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPanelUrl(window.location.origin)
    }
  }, [])

  const fetchKeys = useCallback(async () => {
    setLoadingKeys(true)
    try {
      const res = await fetch("/api/instagram/keys", { cache: "no-store" })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Falha ao carregar API Keys")
      }
      setKeys(json.data?.keys || [])
    } catch (err: any) {
      console.error("Erro ao buscar API Keys:", err)
      toast.error(err.message || "Erro ao carregar API Keys")
    } finally {
      setLoadingKeys(false)
    }
  }, [])

  const fetchAccounts = useCallback(async () => {
    setLoadingAccounts(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      const { data, error } = await supabase
        .from("instagram_accounts")
        .select("id, ig_username, ig_user_pk, is_valid, last_synced_at")
        .eq("user_id", user.id)
        .order("last_synced_at", { ascending: false })

      if (error) throw error
      setAccounts(data || [])
    } catch (err: any) {
      console.error("Erro ao buscar contas Instagram:", err)
      toast.error("Erro ao verificar contas do Instagram sincronizadas")
    } finally {
      setLoadingAccounts(false)
    }
  }, [])

  useEffect(() => {
    fetchKeys()
    fetchAccounts()
  }, [fetchKeys, fetchAccounts])

  const handleCreateKey = async () => {
    setCreatingKey(true)
    try {
      const res = await fetch("/api/instagram/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newKeyName.trim() || "Extensão Chrome Instagram",
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Erro ao gerar API Key")
      }

      const rawKey = json.data?.raw_key
      if (rawKey) {
        setCreatedRawKey(rawKey)
        setIsKeyModalOpen(true)
      }
      setNewKeyName("")
      await fetchKeys()
      toast.success("Nova API Key gerada com sucesso!")
    } catch (err: any) {
      toast.error(err.message || "Falha ao gerar API Key")
    } finally {
      setCreatingKey(false)
    }
  }

  const handleRevokeKey = async (id: string) => {
    setDeletingKeyId(id)
    try {
      const res = await fetch(`/api/instagram/keys?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Erro ao revogar chave")
      }
      setKeys((prev) => prev.filter((k) => k.id !== id))
      toast.success("API Key revogada e removida.")
    } catch (err: any) {
      toast.error(err.message || "Falha ao revogar API Key")
    } finally {
      setDeletingKeyId(null)
    }
  }

  const handleRemoveAccount = async (id: string) => {
    setRemovingAccountId(id)
    try {
      const { error } = await supabase.from("instagram_accounts").delete().eq("id", id)
      if (error) throw error
      setAccounts((prev) => prev.filter((a) => a.id !== id))
      toast.success("Conta removida da lista de sincronização.")
    } catch (err: any) {
      toast.error(err.message || "Erro ao remover conta do Instagram")
    } finally {
      setRemovingAccountId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Card 1: Status da Conta Instagram Sincronizada */}
        <Card className="border-pink-500/20 bg-card/60 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Instagram className="h-5 w-5 text-pink-500" />
                Conta Instagram Sincronizada
              </CardTitle>
              <CardDescription>
                Sessão capturada diretamente do navegador pela extensão ProspektIA-Insta.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAccounts}
              disabled={loadingAccounts}
              className="gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingAccounts ? "animate-spin" : ""}`} />
              Atualizar
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingAccounts ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-pink-500" />
              </div>
            ) : accounts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center space-y-2 bg-muted/20">
                <XCircle className="h-8 w-8 text-muted-foreground/60 mx-auto" />
                <p className="text-sm font-medium">Nenhuma conta sincronizada ainda</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Abra o Instagram no Chrome, clique na extensão ProspektIA-Insta e pressione{" "}
                  <strong>Sincronizar Conta</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {accounts.map((acc) => {
                  const isNumericFallback = acc.ig_username.startsWith("id_")
                  const displayName = isNumericFallback
                    ? `Conta ID #${acc.ig_username.slice(3)}`
                    : `@${acc.ig_username}`

                  return (
                    <div
                      key={acc.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-base truncate">{displayName}</span>
                          {acc.is_valid ? (
                            <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20 gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Conectada: {displayName}
                            </Badge>
                          ) : (
                            <Badge className="bg-red-500/15 text-red-400 border-red-500/30 hover:bg-red-500/20 gap-1">
                              <XCircle className="h-3.5 w-3.5" />
                              Sessão expirada — sincronize novamente pela extensão
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Última sincronização: {formatDateTimeBR(acc.last_synced_at)}
                        </p>
                        {isNumericFallback && (
                          <p className="text-[11px] text-amber-400/90">
                            Dica: mantenha uma aba do instagram.com aberta e clique em Sincronizar na extensão para exibir o @usuário.
                          </p>
                        )}
                      </div>

                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={removingAccountId === acc.id}
                            className="text-muted-foreground hover:text-red-400 hover:bg-red-500/10 gap-1.5 self-start sm:self-center shrink-0"
                          >
                            {removingAccountId === acc.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                            Desconectar
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Remover conta {displayName}?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Isso remove apenas o registro de status no painel. Para voltar a exibir aqui, basta clicar em Sincronizar Conta na extensão.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => handleRemoveAccount(acc.id)}
                              className="bg-red-600 hover:bg-red-700 text-white"
                            >
                              Remover
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="rounded-lg border border-border bg-muted/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground block">URL do Painel para a Extensão:</span>
                <span className="font-mono">{panelUrl}</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => copyTextWithToast(panelUrl, "URL do painel copiada!")}
                className="gap-1.5 shrink-0"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar URL
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Download e Guia em 3 Passos */}
        <Card className="border-indigo-500/20 bg-card/60 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Chrome className="h-5 w-5 text-indigo-400" />
              Extensão ProspektIA-Insta
            </CardTitle>
            <CardDescription>
              Instale no Google Chrome para extrair seguidores e disparar DMs humanizadas.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  1
                </div>
                <div className="text-sm">
                  <p className="font-medium">Baixe e instale a extensão (.crx) no navegador</p>
                  <p className="text-xs text-muted-foreground">
                    Clique no botão abaixo para baixar/instalar o arquivo{" "}
                    <code className="text-foreground">.crx</code>. Caso o navegador salve o arquivo em vez de instalar direto, abra{" "}
                    <code className="text-foreground">chrome://extensions</code>, ative o{" "}
                    <strong>Modo do desenvolvedor</strong> e arraste o{" "}
                    <code className="text-foreground">ProspektIA-Insta.crx</code> para dentro da página.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  2
                </div>
                <div className="text-sm">
                  <p className="font-medium">Configure a URL e sua API Key</p>
                  <p className="text-xs text-muted-foreground">
                    Clique em <strong>Configurações (⚙)</strong> dentro da extensão, cole a URL{" "}
                    <span className="font-mono text-foreground">{panelUrl}</span> e a chave{" "}
                    <span className="font-mono text-foreground">pk_live_...</span> gerada abaixo.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  3
                </div>
                <div className="text-sm">
                  <p className="font-medium">Sincronize sua conta do Instagram</p>
                  <p className="text-xs text-muted-foreground">
                    Com o Instagram aberto e logado no navegador, abra a extensão e clique em{" "}
                    <strong>Sincronizar Conta com o ProspektIA</strong>.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <a
                href={extensionDownloadUrl}
                download={
                  isCrxExtension
                    ? undefined
                    : isVpsExtensionDownload
                    ? instagramTool?.file_name || true
                    : true
                }
                target={isCrxExtension || (!isVpsExtensionDownload && extensionDownloadUrl.startsWith("http")) ? "_blank" : undefined}
                rel={isCrxExtension || (!isVpsExtensionDownload && extensionDownloadUrl.startsWith("http")) ? "noopener noreferrer" : undefined}
                className="block"
              >
                <Button className="w-full gap-2 bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-700 hover:to-purple-700 text-white">
                  <Download className="h-4 w-4" />
                  {isCrxExtension
                    ? `Baixar / Instalar ${instagramTool?.name || "ProspektIA-Insta"}${instagramTool?.version ? ` v${instagramTool.version}` : ""} (.crx)`
                    : `Baixar ${instagramTool?.name || "Extensão ProspektIA-Insta"}${instagramTool?.version ? ` v${instagramTool.version}` : ""}`}
                </Button>
              </a>

              {isCrxExtension && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <a
                    href={extensionDownloadUrl}
                    download={instagramTool?.file_name || "ProspektIA-Insta.crx"}
                    className="text-muted-foreground hover:text-foreground underline underline-offset-4"
                  >
                    Salvar arquivo .crx manualmente
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      copyTextWithToast(
                        "chrome://extensions",
                        "Endereço chrome://extensions copiado! Cole na barra do navegador."
                      )
                    }
                    className="text-primary hover:underline underline-offset-4 flex items-center gap-1"
                  >
                    <Copy className="h-3 w-3" />
                    Copiar chrome://extensions
                  </button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Card 3: Gerenciador de API Keys */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-amber-400" />
            Gerenciador de API Keys
          </CardTitle>
          <CardDescription>
            Chaves de acesso usadas pela extensão Chrome para sincronizar leads e campanhas com sua conta.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <Input
              placeholder="Nome da chave (ex: Chrome Notebook Principal)"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  handleCreateKey()
                }
              }}
              className="sm:max-w-sm"
            />
            <Button onClick={handleCreateKey} disabled={creatingKey} className="gap-2">
              {creatingKey ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Gerar nova API Key
            </Button>
          </div>

          {loadingKeys ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : keys.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Nenhuma API Key gerada ainda. Clique em <strong>Gerar nova API Key</strong> para começar.
            </div>
          ) : (
            <div className="space-y-3">
              {keys.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-border bg-muted/15 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      <span className="font-medium">{item.name}</span>
                      <Badge variant="outline" className="font-mono text-xs">
                        {item.key_prefix}••••••••••••
                      </Badge>
                      <Badge
                        variant="secondary"
                        className={
                          item.is_active
                            ? "bg-emerald-500/10 text-emerald-400"
                            : "bg-red-500/10 text-red-400"
                        }
                      >
                        {item.is_active ? "Ativa" : "Inativa"}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground flex flex-wrap gap-3">
                      <span>Criada em: {formatDateTimeBR(item.created_at)}</span>
                      <span>Último uso: {formatDateTimeBR(item.last_used_at)}</span>
                    </div>
                  </div>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={deletingKeyId === item.id}
                        className="text-red-400 hover:text-red-300 hover:bg-red-500/10 gap-1.5 self-start sm:self-center"
                      >
                        {deletingKeyId === item.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                        Revogar
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Revogar API Key "{item.name}"?</AlertDialogTitle>
                        <AlertDialogDescription>
                          A extensão configurada com esta chave perderá acesso imediatamente e precisará de uma nova chave.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleRevokeKey(item.id)}
                          className="bg-red-600 hover:bg-red-700 text-white"
                        >
                          Confirmar Revogação
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de exibição única da API Key */}
      <Dialog open={isKeyModalOpen} onOpenChange={setIsKeyModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-amber-400" />
              Sua nova API Key foi gerada
            </DialogTitle>
            <DialogDescription>
              Copie e guarde esta chave agora. Por segurança, ela é exibida{" "}
              <strong>uma única vez</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Abra as <strong>Configurações (⚙)</strong> da extensão ProspektIA-Insta e cole a
                URL <span className="font-mono underline">{panelUrl}</span> junto com a API Key
                abaixo.
              </span>
            </div>

            <div className="flex gap-2">
              <Input readOnly value={createdRawKey || ""} className="font-mono text-xs" />
              <Button
                onClick={() =>
                  createdRawKey && copyTextWithToast(createdRawKey, "API Key copiada!")
                }
                className="gap-1.5 shrink-0"
              >
                <Copy className="h-4 w-4" />
                Copiar
              </Button>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsKeyModalOpen(false)
                setCreatedRawKey(null)
              }}
            >
              Já copiei, fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
