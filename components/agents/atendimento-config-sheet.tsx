"use client"

import { useEffect, useState, useRef, useCallback } from "react"
import { useForm } from "react-hook-form" // Assuming react-hook-form is available, or use controlled inputs
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
    SheetFooter,
    SheetClose
} from "@/components/ui/sheet"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select"
import { Loader2, Save, Image as ImageIcon, Music, Video, UploadCloud, Trash2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { toast } from "sonner"
import type { AgentConfig } from "@/types/agent"
import { uploadAgentMedia, getUserMedia, renameAgentMedia, deleteAgentMedia } from "@/lib/actions/agents"
import { PromptEditor, PromptEditorRef } from "./prompt-editor"

interface AtendimentoConfigSheetProps {
    open: boolean
    onOpenChange: (open: boolean) => void
}

export function AtendimentoConfigSheet({ open, onOpenChange }: AtendimentoConfigSheetProps) {
    const [loading, setLoading] = useState(false)
    const [fetching, setFetching] = useState(true)

    const [uploadingMedia, setUploadingMedia] = useState<'imagem' | 'audio' | 'video' | null>(null)
    const [pendingMedia, setPendingMedia] = useState<{file: File, type: 'imagem' | 'audio' | 'video'} | null>(null)
    const [mediaTitle, setMediaTitle] = useState("")
    const [mediaLibrary, setMediaLibrary] = useState<any[]>([])
    const [viewingMediaData, setViewingMediaData] = useState<any>(null)
    const [editMediaTitle, setEditMediaTitle] = useState("")
    const [isDeletingMedia, setIsDeletingMedia] = useState(false)
    const [isRenamingMedia, setIsRenamingMedia] = useState(false)
    const promptEditorRef = useRef<PromptEditorRef>(null)

    // Local state for form - simple controlled inputs
    const [config, setConfig] = useState<AgentConfig>({
        agent_type: 'atendimento',
        is_active: false,
        agent_name: '',
        personality: '',
        response_interval: 5,
        target_audience: 'all',
        pauser_permanente: false
    })

    // Load data when sheet opens
    useEffect(() => {
        if (open) {
            fetchConfig()
            fetchMediaLibrary()
        }
    }, [open])

    const fetchMediaLibrary = async () => {
        const res = await getUserMedia()
        if (res.success && res.media) {
            setMediaLibrary(res.media)
        }
    }

    const fetchConfig = async () => {
        setFetching(true)
        try {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) return

            const { data, error } = await supabase
                .from('agents_configs')
                .select('*')
                .eq('user_id', user.id)
                .eq('agent_type', 'atendimento')
                .single()

            if (error && error.code !== 'PGRST116') { // PGRST116 is "no rows found", which is fine, we use default
                console.error(error)
                toast.error("Erro ao carregar configurações")
            }

            if (data) {
                setConfig(data)
            } else {
                // Reset to defaults if no config exists yet (or keep initial state)
                setConfig({
                    agent_type: 'atendimento',
                    is_active: false,
                    agent_name: '',
                    personality: '',
                    response_interval: 5,
                    target_audience: 'all',
                    pauser_permanente: false
                })
            }
        } catch (err) {
            console.error(err)
        } finally {
            setFetching(false)
        }
    }

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'imagem' | 'audio' | 'video') => {
        const file = e.target.files?.[0]
        if (!file) return

        setPendingMedia({ file, type })
        setMediaTitle("") // reset title
        e.target.value = '' // reset input
    }

    const confirmMediaUpload = async () => {
        if (!pendingMedia) return

        const titleToUse = mediaTitle.trim() || undefined
        const { file, type } = pendingMedia

        setPendingMedia(null)
        setUploadingMedia(type)
        try {
            const formData = new FormData()
            formData.append('file', file)
            if (titleToUse) {
                formData.append('title', titleToUse)
            }

            const { success, publicUrl, error } = await uploadAgentMedia(formData)

            if (!success || !publicUrl) throw new Error(error || "Erro ao fazer upload")

            // Insert into prompt
            promptEditorRef.current?.insertMedia(type, publicUrl, titleToUse)
            
            // Refresh library
            fetchMediaLibrary()

            toast.success(`Mídia adicionada com sucesso!`)
        } catch (err) {
            console.error(err)
            toast.error("Erro ao fazer upload da mídia")
        } finally {
            setUploadingMedia(null)
        }
    }

    const handleDeleteMedia = async () => {
        if (!viewingMediaData) return
        if (!confirm("Tem certeza que deseja excluir esta mídia? Ela não poderá mais ser usada em novos prompts.")) return

        setIsDeletingMedia(true)
        try {
            const { success, error } = await deleteAgentMedia(viewingMediaData.name)
            if (!success) throw new Error(error || "Erro ao deletar")
            toast.success("Mídia excluída com sucesso")
            setViewingMediaData(null)
            fetchMediaLibrary()
        } catch (err) {
            console.error(err)
            toast.error("Falha ao excluir a mídia")
        } finally {
            setIsDeletingMedia(false)
        }
    }

    const handleRenameMedia = async () => {
        if (!viewingMediaData || !editMediaTitle.trim()) return
        if (editMediaTitle.trim() === viewingMediaData.title) return

        setIsRenamingMedia(true)
        try {
            const { success, error } = await renameAgentMedia(viewingMediaData.name, editMediaTitle.trim())
            if (!success) throw new Error(error || "Erro ao renomear")
            toast.success("Nome atualizado com sucesso")
            
            // Note: renaming changes the file path and URL, so we must reload the library to get the new URL
            fetchMediaLibrary()
            setViewingMediaData(null)
        } catch (err) {
            console.error(err)
            toast.error("Falha ao atualizar o nome")
        } finally {
            setIsRenamingMedia(false)
        }
    }

    const handleSave = async () => {
        setLoading(true)
        try {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) {
                toast.error("Usuário não autenticado")
                return
            }

            const payload = {
                user_id: user.id,
                agent_type: 'atendimento',
                is_active: config.is_active,
                agent_name: config.agent_name,
                personality: config.personality,
                response_interval: config.response_interval,
                target_audience: config.target_audience,
                pauser_permanente: config.pauser_permanente,
                updated_at: new Date().toISOString()
            }

            const { error } = await supabase
                .from('agents_configs')
                .upsert(payload, { onConflict: 'user_id, agent_type' })

            if (error) throw error

            toast.success("Configurações salvas com sucesso!")
            onOpenChange(false) // Optional: close on save
        } catch (error) {
            console.error(error)
            toast.error("Erro ao salvar configurações")
        } finally {
            setLoading(false)
        }
    }

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent
                side="right"
                className="w-[calc(100%-16rem)] max-w-none sm:max-w-none border-l border-white/10 bg-[#0A0A0C]/90 backdrop-blur-xl p-0 shadow-2xl transition-all duration-500 ease-in-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right"
                style={{ marginLeft: '16rem' }} // Ensure it doesn't overlap sidebar visually if position isn't perfect, though fixed right 0 usually covers. Wait, right-0 covers right side. To stop at sidebar (left side 16rem), we need width calc.
            >
                <div className="h-full overflow-y-auto p-6">
                    <SheetHeader className="mb-8">
                        <SheetTitle className="text-3xl font-bold bg-gradient-to-r from-white to-gray-400 bg-clip-text text-transparent">Agente de Atendimento</SheetTitle>
                        <SheetDescription className="text-lg">
                            Configure como sua IA interage com os clientes no WhatsApp.
                        </SheetDescription>
                    </SheetHeader>

                    {fetching ? (
                        <div className="flex justify-center py-20">
                            <Loader2 className="h-12 w-12 animate-spin text-primary" />
                        </div>
                    ) : (
                        <div className="grid gap-8 py-4 max-w-5xl mx-auto">

                            {/* Status Switch - Hero Section */}
                            <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/5 p-6 shadow-inner backdrop-blur-sm">
                                <div className="space-y-1">
                                    <Label className="text-xl font-semibold">Agente Ativo</Label>
                                    <p className="text-muted-foreground">
                                        Habilita a resposta automática para novos atendimentos.
                                    </p>
                                </div>
                                <Switch
                                    checked={config.is_active}
                                    onCheckedChange={(checked) => setConfig({ ...config, is_active: checked })}
                                    className="scale-125"
                                />
                            </div>

                            {/* Media Uploads */}
                            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl border border-white/5 bg-black/20">
                                <div className="text-sm font-medium text-white/80">Adicionar Mídia ao Prompt:</div>
                                <div className="flex flex-wrap items-center gap-3">
                                    <div className="relative">
                                        <input type="file" id="upload-imagem" className="hidden" accept="image/*" onChange={(e) => handleFileSelect(e, 'imagem')} disabled={!!uploadingMedia} />
                                        <Button variant="outline" className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10" onClick={() => document.getElementById('upload-imagem')?.click()} disabled={!!uploadingMedia}>
                                            {uploadingMedia === 'imagem' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ImageIcon className="h-4 w-4 mr-2" />}
                                            Imagem
                                        </Button>
                                    </div>
                                    <div className="relative">
                                        <input type="file" id="upload-audio" className="hidden" accept="audio/*" onChange={(e) => handleFileSelect(e, 'audio')} disabled={!!uploadingMedia} />
                                        <Button variant="outline" className="border-green-500/30 text-green-400 hover:bg-green-500/10" onClick={() => document.getElementById('upload-audio')?.click()} disabled={!!uploadingMedia}>
                                            {uploadingMedia === 'audio' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Music className="h-4 w-4 mr-2" />}
                                            Áudio
                                        </Button>
                                    </div>
                                    <div className="relative">
                                        <input type="file" id="upload-video" className="hidden" accept="video/*" onChange={(e) => handleFileSelect(e, 'video')} disabled={!!uploadingMedia} />
                                        <Button variant="outline" className="border-red-500/30 text-red-400 hover:bg-red-500/10" onClick={() => document.getElementById('upload-video')?.click()} disabled={!!uploadingMedia}>
                                            {uploadingMedia === 'video' ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Video className="h-4 w-4 mr-2" />}
                                            Vídeo
                                        </Button>
                                    </div>
                                </div>
                            </div>

                            <div className="grid gap-8 md:grid-cols-2">
                                {/* Left Column: Identity */}
                                <div className="space-y-6">
                                    <h3 className="text-lg font-semibold text-white/80 border-b border-white/5 pb-2">Identidade</h3>

                                    <div className="space-y-3">
                                        <Label className="text-base">Nome do Agente</Label>
                                        <Input
                                            placeholder="Ex: Assistente Virtual"
                                            value={config.agent_name}
                                            onChange={(e) => setConfig({ ...config, agent_name: e.target.value })}
                                            className="h-12 bg-black/20 border-white/10 focus:border-indigo-500/50"
                                        />
                                    </div>

                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-base">Personalidade & Instruções (Prompt)</Label>
                                        </div>
                                        <div className="rounded-xl border border-indigo-500/20 bg-black/40 overflow-hidden focus-within:ring-1 focus-within:ring-indigo-500 transition-all">
                                            <PromptEditor
                                                ref={promptEditorRef}
                                                value={config.personality}
                                                onChange={(html) => setConfig({ ...config, personality: html })}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Right Column: Rules */}
                                <div className="space-y-6">
                                    <h3 className="text-lg font-semibold text-white/80 border-b border-white/5 pb-2">Regras de Negócio</h3>

                                    <div className="rounded-xl border border-white/5 bg-black/20 p-6 space-y-6">
                                        <div className="flex items-center justify-between p-3 rounded-lg border border-indigo-500/20 bg-indigo-500/5 hover:bg-indigo-500/10 transition-colors">
                                            <div className="space-y-0.5">
                                                <Label className="text-base font-medium text-indigo-300">Pausar Permanente</Label>
                                                <p className="text-xs text-indigo-200/60 leading-tight">
                                                    Ignora o intervalo de minutos e mantém a pausa até liberação manual.
                                                </p>
                                            </div>
                                            <Switch
                                                checked={config.pauser_permanente}
                                                onCheckedChange={(checked) => setConfig({ ...config, pauser_permanente: checked })}
                                                className="data-[state=checked]:bg-indigo-500"
                                            />
                                        </div>

                                        <div className={`space-y-3 transition-all duration-300 ${config.pauser_permanente ? 'opacity-40 grayscale pointer-events-none' : 'opacity-100'}`}>
                                            <Label className="text-base">Intervalo de Resposta (Minutos)</Label>
                                            <Input
                                                type="number"
                                                min={0}
                                                value={config.response_interval}
                                                onChange={(e) => setConfig({ ...config, response_interval: parseInt(e.target.value) || 0 })}
                                                className="h-12 bg-black/40 border-white/10"
                                                disabled={config.pauser_permanente}
                                            />
                                            <p className="text-xs text-muted-foreground">
                                                Tempo de espera após intervenção humana.
                                            </p>
                                        </div>

                                        <div className="space-y-3">
                                            <Label className="text-base">Público Alvo</Label>
                                            <Select
                                                value={config.target_audience}
                                                onValueChange={(val: any) => setConfig({ ...config, target_audience: val })}
                                            >
                                                <SelectTrigger className="h-12 bg-black/40 border-white/10">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">Atender todos os leads</SelectItem>
                                                    <SelectItem value="clients_only">Apenas leads da base de clientes</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>

                                    <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-6">
                                        <div className="flex items-start gap-4">
                                            <div className="p-2 bg-indigo-500/10 rounded-lg text-indigo-400">
                                                <Save className="h-6 w-6" />
                                            </div>
                                            <div>
                                                <h4 className="font-medium text-indigo-300">Dica Pro</h4>
                                                <p className="text-sm text-indigo-200/70 mt-1">
                                                    Quanto mais detalhado o prompt de personalidade, mais natural será a conversa. Use exemplos de conversas ideais.
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Media Library */}
                                    <div className="space-y-3 pt-6 border-t border-white/5">
                                        <div className="flex items-center justify-between">
                                            <h3 className="text-lg font-semibold text-white/80">Biblioteca de Mídias</h3>
                                            <span className="text-xs text-white/40">Arraste para o texto</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                                            {mediaLibrary.map((item) => (
                                                <div 
                                                    key={item.id}
                                                    draggable
                                                    onDragStart={(e) => {
                                                        e.dataTransfer.setData('application/vnd.media-badge', JSON.stringify({
                                                            type: item.type,
                                                            url: item.url,
                                                            title: item.title || item.name
                                                        }))
                                                        e.dataTransfer.effectAllowed = 'copy'
                                                    }}
                                                    onClick={() => {
                                                        setViewingMediaData(item)
                                                        setEditMediaTitle(item.title || "")
                                                    }}
                                                    className="flex flex-col gap-1.5 p-3 rounded-lg border border-white/10 bg-black/20 hover:bg-white/5 hover:border-indigo-500/50 cursor-pointer transition-all group select-none"
                                                >
                                                    <div className="flex items-center gap-2 text-white/80">
                                                        {item.type === 'imagem' ? <ImageIcon className="h-4 w-4 text-blue-400" /> : 
                                                         item.type === 'audio' ? <Music className="h-4 w-4 text-green-400" /> : 
                                                         <Video className="h-4 w-4 text-red-400" />}
                                                        <span className="text-sm font-medium truncate">{item.title || "Mídia sem título"}</span>
                                                    </div>
                                                    <span className="text-[10px] text-white/40 uppercase font-mono">{item.type}</span>
                                                </div>
                                            ))}
                                            {mediaLibrary.length === 0 && (
                                                <div className="col-span-2 text-center p-6 text-sm text-white/40 border border-dashed border-white/10 rounded-lg">
                                                    Nenhuma mídia enviada ainda.
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                        </div>
                    )}

                    <SheetFooter className="mt-8 gap-4 border-t border-white/5 pt-6">
                        <SheetClose asChild>
                            <Button variant="ghost" size="lg" disabled={loading} className="text-muted-foreground hover:text-white">Cancelar</Button>
                        </SheetClose>
                        <Button onClick={handleSave} disabled={loading || fetching} size="lg" className="bg-indigo-600 hover:bg-indigo-700 text-white min-w-[200px] shadow-lg shadow-indigo-500/20">
                            {loading && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}
                            Salvar Configurações
                        </Button>
                    </SheetFooter>
                </div>
            </SheetContent>

            <Dialog open={!!pendingMedia} onOpenChange={(open) => !open && setPendingMedia(null)}>
                <DialogContent className="bg-[#0A0A0C] border-white/10 sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-semibold text-white">Nome da Mídia</DialogTitle>
                        <DialogDescription className="text-white/60">
                            Qual o título para este arquivo? Isso ajuda você e a IA a identificar a mídia.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Label htmlFor="media-title" className="text-white/80 mb-2 block">Título (ex: Prova Social 1)</Label>
                        <Input
                            id="media-title"
                            value={mediaTitle}
                            onChange={(e) => setMediaTitle(e.target.value)}
                            placeholder="Deixe em branco para usar o nome padrão"
                            className="bg-black/40 border-white/10 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white placeholder:text-white/30"
                            onKeyDown={(e) => e.key === 'Enter' && confirmMediaUpload()}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setPendingMedia(null)} className="text-white/60 hover:text-white hover:bg-white/5">
                            Cancelar
                        </Button>
                        <Button onClick={confirmMediaUpload} className="bg-indigo-600 hover:bg-indigo-700 text-white">
                            Fazer Upload
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Media Manager Dialog */}
            <Dialog open={!!viewingMediaData} onOpenChange={(open) => !open && setViewingMediaData(null)}>
                <DialogContent className="bg-[#0A0A0C] border-white/10 sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle className="text-xl font-semibold text-white">Gerenciar Mídia</DialogTitle>
                        <DialogDescription className="text-white/60">
                            Visualize, renomeie ou exclua sua mídia.
                        </DialogDescription>
                    </DialogHeader>

                    {viewingMediaData && (
                        <div className="py-4 space-y-6">
                            {/* Preview Area */}
                            <div className="w-full bg-black/40 rounded-lg border border-white/10 flex items-center justify-center p-2 min-h-[200px]">
                                {viewingMediaData.type === 'imagem' ? (
                                    <img src={viewingMediaData.url} alt="Preview" className="max-h-[300px] rounded object-contain" />
                                ) : viewingMediaData.type === 'video' ? (
                                    <video src={viewingMediaData.url} controls className="max-h-[300px] rounded w-full" />
                                ) : (
                                    <audio src={viewingMediaData.url} controls className="w-full" />
                                )}
                            </div>

                            {/* Rename Area */}
                            <div className="space-y-2">
                                <Label htmlFor="edit-title" className="text-white/80">Nome da Mídia</Label>
                                <div className="flex items-center gap-2">
                                    <Input
                                        id="edit-title"
                                        value={editMediaTitle}
                                        onChange={(e) => setEditMediaTitle(e.target.value)}
                                        className="bg-black/40 border-white/10 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-white"
                                        disabled={isRenamingMedia}
                                    />
                                    <Button 
                                        onClick={handleRenameMedia} 
                                        disabled={isRenamingMedia || editMediaTitle.trim() === viewingMediaData.title}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-3"
                                    >
                                        {isRenamingMedia ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    <DialogFooter className="flex items-center justify-between sm:justify-between">
                        <Button 
                            variant="outline" 
                            onClick={handleDeleteMedia} 
                            disabled={isDeletingMedia}
                            className="text-red-400 border-red-500/20 bg-red-500/10 hover:bg-red-500/20 hover:text-red-300"
                        >
                            {isDeletingMedia ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                            Excluir
                        </Button>
                        <Button onClick={() => setViewingMediaData(null)} variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10">
                            Fechar
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

        </Sheet>
    )
}
