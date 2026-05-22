"use client"

import { useState } from "react"
import { AdminUser, updateUserProfile, getUserStats } from "@/lib/actions/admin"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Edit2, Loader2, Link2, Zap, BarChart2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ScrollArea } from "@/components/ui/scroll-area"

export function UsersTable({ initialUsers }: { initialUsers: AdminUser[] }) {
  const [users, setUsers] = useState<AdminUser[]>(initialUsers)
  const [search, setSearch] = useState("")
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null)
  const [isUpdating, setIsUpdating] = useState(false)
  const [statsUser, setStatsUser] = useState<AdminUser | null>(null)
  const [stats, setStats] = useState<{ leads: number, campaigns: number, messagesSent: number } | null>(null)
  const [isLoadingStats, setIsLoadingStats] = useState(false)

  const handleViewStats = async (user: AdminUser) => {
    setStatsUser(user)
    setStats(null)
    setIsLoadingStats(true)
    const { success, stats: newStats, error } = await getUserStats(user.id)
    if (success && newStats) {
      setStats(newStats)
    } else {
      toast.error("Erro ao carregar estatísticas: " + error)
    }
    setIsLoadingStats(false)
  }

  const filteredUsers = users.filter((user) => {
    const searchLower = search.toLowerCase()
    return (
      (user.full_name?.toLowerCase() || "").includes(searchLower) ||
      (user.email?.toLowerCase() || "").includes(searchLower) ||
      (user.whatsapp?.toLowerCase() || "").includes(searchLower)
    )
  })

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingUser) return

    setIsUpdating(true)
    try {
      const { success, error } = await updateUserProfile(editingUser.id, {
        full_name: editingUser.full_name,
        email: editingUser.email,
        whatsapp: editingUser.whatsapp,
        subscription_status: editingUser.subscription_status,
        server_id: editingUser.server_id,
      })

      if (success) {
        setUsers(users.map(u => u.id === editingUser.id ? editingUser : u))
        toast.success("Usuário atualizado com sucesso")
        setEditingUser(null) // Close modal
      } else {
        toast.error("Erro ao atualizar: " + error)
      }
    } catch (err) {
      toast.error("Erro inesperado.")
    } finally {
      setIsUpdating(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Input
          placeholder="Buscar por nome, email ou whatsapp..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <div className="text-sm text-muted-foreground">
          {filteredUsers.length} usuários
        </div>
      </div>

      <div className="rounded-md border bg-card">
        <ScrollArea className="h-[600px] rounded-md">
          <Table>
            <TableHeader className="sticky top-0 bg-secondary z-10 shadow-sm">
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>WhatsApp</TableHead>
                <TableHead>Plano</TableHead>
                <TableHead>Servidor</TableHead>
                <TableHead>Integrações</TableHead>
                <TableHead>Atualizado Em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.full_name || "—"}</TableCell>
                  <TableCell>{user.email || "—"}</TableCell>
                  <TableCell>{user.whatsapp || "—"}</TableCell>
                  <TableCell>
                    <Badge variant={user.subscription_status === 'active' ? 'default' : 'secondary'}>
                      {user.subscription_status || "inativo"}
                    </Badge>
                  </TableCell>
                  <TableCell>{user.server_id || "—"}</TableCell>
                  <TableCell>
                    <div className="flex gap-2 flex-wrap">
                      <Badge variant="outline" className={user.has_whatsapp ? "border-green-500 text-green-500 bg-green-500/10" : "opacity-40"}>
                        <Link2 className="mr-1 h-3 w-3" /> WP
                      </Badge>
                      <Badge variant="outline" className={user.has_agent ? "border-blue-500 text-blue-500 bg-blue-500/10" : "opacity-40"}>
                        <Zap className="mr-1 h-3 w-3" /> IA
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    {user.updated_at ? new Date(user.updated_at).toLocaleDateString('pt-BR') : "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => handleViewStats(user)} title="Ver Estatísticas">
                        <BarChart2 className="h-4 w-4" />
                      </Button>
                      <Dialog open={editingUser?.id === user.id} onOpenChange={(open) => !open && setEditingUser(null)}>
                        <DialogTrigger asChild>
                          <Button variant="ghost" size="sm" onClick={() => setEditingUser(user)} title="Editar Usuário">
                            <Edit2 className="h-4 w-4" />
                          </Button>
                        </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Editar Usuário</DialogTitle>
                        </DialogHeader>
                        {editingUser && editingUser.id === user.id && (
                          <form onSubmit={handleUpdate} className="space-y-4 pt-4">
                            <div className="space-y-2">
                              <Label>Nome Completo</Label>
                              <Input
                                value={editingUser.full_name || ""}
                                onChange={(e) => setEditingUser({ ...editingUser, full_name: e.target.value })}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Email</Label>
                              <Input
                                value={editingUser.email || ""}
                                onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>WhatsApp</Label>
                              <Input
                                value={editingUser.whatsapp || ""}
                                onChange={(e) => setEditingUser({ ...editingUser, whatsapp: e.target.value })}
                              />
                            </div>
                            <div className="space-y-2">
                              <Label>Status do Plano</Label>
                              <Select
                                value={editingUser.subscription_status || "inactive"}
                                onValueChange={(val) => setEditingUser({ ...editingUser, subscription_status: val })}
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="active">Ativo (active)</SelectItem>
                                  <SelectItem value="inactive">Inativo (inactive)</SelectItem>
                                  <SelectItem value="trial">Trial (trial)</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-2">
                              <Label>Servidor (ID)</Label>
                              <Input
                                value={editingUser.server_id || ""}
                                onChange={(e) => setEditingUser({ ...editingUser, server_id: e.target.value })}
                              />
                            </div>
                            <Button type="submit" className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white" disabled={isUpdating}>
                              {isUpdating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Salvar Alterações"}
                            </Button>
                          </form>
                        )}
                      </DialogContent>
                    </Dialog>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filteredUsers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    Nenhum usuário encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </ScrollArea>
      </div>

      <Dialog open={!!statsUser} onOpenChange={(open) => !open && setStatsUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Estatísticas de {statsUser?.full_name || "Usuário"}</DialogTitle>
          </DialogHeader>
          {isLoadingStats ? (
            <div className="flex justify-center items-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : stats ? (
            <div className="grid grid-cols-3 gap-4 pt-4">
              <div className="flex flex-col items-center justify-center p-4 bg-secondary/50 rounded-lg border border-border/50">
                <span className="text-sm text-muted-foreground mb-1">Leads</span>
                <span className="text-3xl font-bold text-primary">{stats.leads}</span>
              </div>
              <div className="flex flex-col items-center justify-center p-4 bg-secondary/50 rounded-lg border border-border/50">
                <span className="text-sm text-muted-foreground mb-1">Campanhas</span>
                <span className="text-3xl font-bold text-primary">{stats.campaigns}</span>
              </div>
              <div className="flex flex-col items-center justify-center p-4 bg-secondary/50 rounded-lg border border-border/50">
                <span className="text-sm text-muted-foreground mb-1">Disparos</span>
                <span className="text-3xl font-bold text-primary">{stats.messagesSent}</span>
              </div>
            </div>
          ) : (
            <div className="py-4 text-center text-muted-foreground">Nenhuma informação disponível.</div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
