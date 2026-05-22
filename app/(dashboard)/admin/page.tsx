import { checkIsAdmin, getAdminUsers } from "@/lib/actions/admin"
import { redirect } from "next/navigation"
import { UsersTable } from "./users-table"
import { GlobalDashboard } from "./global-dashboard"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export default async function AdminPage() {
  const isAdmin = await checkIsAdmin()

  if (!isAdmin) {
    redirect("/dashboard")
  }

  const { data: users, error } = await getAdminUsers()

  return (
    <div className="flex-1 space-y-4 p-4 md:p-8 pt-6">
      <div className="flex items-center justify-between space-y-2">
        <h2 className="text-3xl font-bold tracking-tight">Administração</h2>
      </div>
      <div className="h-full flex-1 flex-col space-y-8 flex">
        {error ? (
          <div className="text-red-500">Erro ao carregar usuários: {error}</div>
        ) : (
          <Tabs defaultValue="users" className="space-y-4">
            <TabsList>
              <TabsTrigger value="users">Usuários</TabsTrigger>
              <TabsTrigger value="dashboard">Dashboard Geral</TabsTrigger>
            </TabsList>
            <TabsContent value="users" className="space-y-4">
              <UsersTable initialUsers={users || []} />
            </TabsContent>
            <TabsContent value="dashboard" className="space-y-4">
              <GlobalDashboard />
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  )
}
