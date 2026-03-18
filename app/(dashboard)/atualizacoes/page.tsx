import { getSystemUpdates } from "@/lib/actions/updates"
import { format } from "date-fns"
import { ptBR } from "date-fns/locale"
import { 
  Rocket, 
  Bug, 
  Sparkles, 
  CalendarClock,
  CheckCircle2,
  Clock,
  CircleDashed,
  Activity
} from "lucide-react"

export default async function UpdatesPage() {
  const updates = await getSystemUpdates()

  const getTypeConfig = (type: string) => {
    switch (type) {
      case 'feature':
        return { icon: Rocket, label: 'Nova Função', color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20' }
      case 'bugfix':
        return { icon: Bug, label: 'Correção', color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20' }
      case 'improvement':
        return { icon: Sparkles, label: 'Melhoria', color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20' }
      case 'planned':
        return { icon: CalendarClock, label: 'Planejado', color: 'text-zinc-400', bg: 'bg-zinc-500/10', border: 'border-zinc-500/20' }
      default:
        return { icon: Activity, label: 'Atualização', color: 'text-gray-400', bg: 'bg-gray-500/10', border: 'border-gray-500/20' }
    }
  }

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'completed':
        return { icon: CheckCircle2, label: 'Concluído', color: 'text-green-400' }
      case 'in_progress':
        return { icon: Clock, label: 'Em Desenvolvimento', color: 'text-yellow-400' }
      case 'planned':
        return { icon: CircleDashed, label: 'Na Fila', color: 'text-zinc-400' }
      default:
        return { icon: CircleDashed, label: status, color: 'text-gray-400' }
    }
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-8 p-8 overflow-y-auto w-full max-w-5xl mx-auto">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold tracking-tight text-white flex items-center gap-3">
          <Rocket className="h-8 w-8 text-purple-500" />
          Atualizações do Sistema
        </h1>
        <p className="text-muted-foreground text-lg">
          Acompanhe as últimas melhorias, novas funcionalidades e correções na plataforma.
        </p>
      </div>

      <div className="relative border-l border-white/10 ml-4 space-y-8 pb-12">
        {updates.length === 0 ? (
           <div className="pl-8 py-8 text-center text-muted-foreground border border-dashed border-white/10 rounded-xl bg-white/5 ml-4">
              <Rocket className="h-8 w-8 mx-auto mb-3 opacity-50" />
              Nenhuma atualização registrada ainda.
           </div>
        ) : (
          updates.map((update) => {
            const typeConfig = getTypeConfig(update.update_type)
            const statusConfig = getStatusConfig(update.status)
            const TypeIcon = typeConfig.icon
            const StatusIcon = statusConfig.icon

            return (
              <div key={update.id} className="relative pl-8 sm:pl-12 group transition-all">
                {/* Timeline Dot */}
                <div className={`absolute -left-[21px] top-6 flex h-10 w-10 items-center justify-center rounded-full border-4 border-[#0A0A0C] ${typeConfig.bg} ${typeConfig.color} shadow-lg transition-transform group-hover:scale-110`}>
                  <TypeIcon className="h-5 w-5" />
                </div>

                {/* Card Content */}
                <div className={`rounded-xl border ${typeConfig.border} bg-white/5 p-6 backdrop-blur-sm transition-all hover:bg-white/10 hover:shadow-lg hover:shadow-${typeConfig.color.split('-')[1]}-500/5`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${typeConfig.bg} ${typeConfig.color}`}>
                        {typeConfig.label}
                      </span>
                      {update.version && (
                        <span className="inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium bg-white/10 text-white">
                          {update.version}
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusConfig.color}`}>
                        <StatusIcon className="h-3.5 w-3.5" />
                        {statusConfig.label}
                      </span>
                    </div>
                    <time className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                        <CalendarClock className="h-4 w-4" />
                        {format(new Date(update.created_at), "d 'de' MMMM 'de' yyyy", { locale: ptBR })}
                    </time>
                  </div>

                  <h3 className="text-xl font-bold text-white mb-3">
                    {update.title}
                  </h3>
                  
                  {update.description && (
                    <div className="prose prose-invert prose-sm max-w-none text-muted-foreground">
                      {/* Simple line break to P tag renderer for basic markdown feel without full parser */}
                      {update.description.split('\n\n').map((paragraph, i) => (
                        <p key={i} className="mb-2 leading-relaxed whitespace-pre-wrap">{paragraph}</p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
