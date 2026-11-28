"use client"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  LayoutDashboard,
  Link2,
  BrainCircuit,
  User,
  HelpCircle,
  Zap,
  Wrench,
  Users,
  FolderKanban,
  ChevronDown,
  LogOut,
  Megaphone,
  Brain,
  Rocket,
  ShieldAlert,
  Instagram,
  Lock,
} from "lucide-react"
import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { usePlan } from "@/components/plan-provider"
import type { PlanFeatureKey } from "@/lib/plans"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface NavigationItem {
  name: string
  href?: string
  icon: any
  feature?: PlanFeatureKey
  anyOfFeatures?: PlanFeatureKey[]
  submenu?: { name: string; href: string; feature?: PlanFeatureKey }[]
}

const navigation: NavigationItem[] = [
  {
    name: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    name: "Leads",
    href: "/leads",
    icon: Users,
    anyOfFeatures: ["crm_kanban", "extractor_instagram"],
  },
  {
    name: "CRM",
    href: "/crm",
    icon: FolderKanban,
    feature: "crm_kanban",
  },
  {
    name: "Campanhas",
    href: "/campanhas",
    icon: Megaphone,
    anyOfFeatures: ["campaigns_whatsapp", "campaigns_instagram"],
  },
  {
    name: "Conexões",
    href: "/conexoes",
    icon: Link2,
    anyOfFeatures: ["connections_whatsapp", "extractor_instagram"],
  },
  {
    name: "Instagram",
    icon: Instagram,
    anyOfFeatures: ["extractor_instagram", "campaigns_instagram"],
    submenu: [
      {
        name: "Conexão & API Key",
        href: "/instagram/conexoes",
        feature: "extractor_instagram",
      },
      {
        name: "Extrações & Leads",
        href: "/instagram/leads",
        feature: "extractor_instagram",
      },
      {
        name: "Campanhas Direct",
        href: "/instagram/campanhas",
        feature: "campaigns_instagram",
      },
    ],
  },
  {
    name: "Agente IA",
    href: "/agente",
    icon: BrainCircuit,
  },
  {
    name: "Ferramentas",
    href: "/ferramentas",
    icon: Wrench,
  },
  {
    name: "Atualizações",
    href: "/atualizacoes",
    icon: Rocket,
  },
  {
    name: "Minha Conta",
    href: "/conta",
    icon: User,
  },
  {
    name: "Suporte",
    href: "/suporte",
    icon: HelpCircle,
  },
]

export function AppSidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const {
    currentPlan,
    allPlans,
    hasFeature,
    realIsAdmin,
    previewPlanSlug,
    setPreviewPlanSlug,
  } = usePlan()
  const [openMenus, setOpenMenus] = useState<string[]>(["Instagram", "Agente IA", "Ferramentas"])
  const [userName, setUserName] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          // Tenta buscar o nome do perfil na tabela profiles
          const { data: profile, error } = await supabase
            .from('profiles')
            .select('full_name, is_admin')
            .eq('id', user.id)
            .single()

          if (error) {
            console.error("Erro ao buscar perfil na Sidebar:", error)
          }

          // Lógica de fallback estrita: profiles.full_name -> user.email
          const nameToDisplay = profile?.full_name || user.email || "Usuário"

          console.log("Status Sidebar - Profile:", profile, "Display:", nameToDisplay)
          setUserName(nameToDisplay)
          setIsAdmin(!!profile?.is_admin)
        }
      } catch (error) {
        console.error("Error fetching user details", error)
      } finally {
        setLoading(false)
      }
    }
    fetchUser()
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.replace("/login")
  }

  const toggleMenu = (name: string) => {
    setOpenMenus((prev) => (prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]))
  }

  return (
    <div className="flex h-screen w-64 flex-col border-r border-border bg-sidebar">
      {/* Logo */}
      <div className="flex h-16 items-center gap-2 border-b border-border px-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 shadow-md shadow-purple-500/20">
          <Brain className="h-5 w-5 text-white" />
        </div>
        <span className="text-xl font-bold text-sidebar-foreground">
          Prospekt<span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500">IA</span>
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto p-4">
        {(isAdmin || realIsAdmin ? [...navigation, { name: "Admin", href: "/admin", icon: ShieldAlert }] : navigation).map((item) => {
          const isLocked = item.anyOfFeatures
            ? item.anyOfFeatures.every((f) => !hasFeature(f))
            : item.feature
            ? !hasFeature(item.feature)
            : false

          if (item.submenu) {
            const isOpen = openMenus.includes(item.name)
            const hasActiveChild = item.submenu.some((sub) => pathname === sub.href)

            return (
              <div key={item.name}>
                <button
                  onClick={() => toggleMenu(item.name)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    hasActiveChild
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <item.icon className="h-5 w-5" />
                    <span>{item.name}</span>
                    {isLocked && (
                      <Lock className="h-3.5 w-3.5 text-amber-400" aria-label="Recurso bloqueado no plano atual" />
                    )}
                  </div>
                  <ChevronDown className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <div className="ml-8 mt-1 space-y-1">
                    {item.submenu.map((subItem) => {
                      const isActive = pathname === subItem.href
                      const isSubLocked = subItem.feature ? !hasFeature(subItem.feature) : false
                      return (
                        <Link
                          key={subItem.href}
                          href={subItem.href}
                          className={cn(
                            "flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors",
                            isActive
                              ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium"
                              : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                          )}
                        >
                          <span>{subItem.name}</span>
                          {isSubLocked && <Lock className="h-3 w-3 text-amber-400 shrink-0" />}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          }

          const isActive = pathname === item.href
          return (
            <Link
              key={item.name}
              href={item.href!}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              )}
            >
              <span className="flex items-center gap-3">
                <item.icon className="h-5 w-5" />
                {item.name}
              </span>
              {isLocked && <Lock className="h-3.5 w-3.5 text-amber-400" />}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-border p-4 space-y-3">
        {/* User Info Section */}
        <div className="flex items-center gap-3 px-2 py-1">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20">
            <User className="h-4 w-4 text-primary" />
          </div>
          <div className="flex-1 overflow-hidden">
            {loading ? (
              <div className="h-4 w-24 bg-muted rounded animate-pulse" />
            ) : (
              <p className="text-sm font-medium truncate text-sidebar-foreground">
                {userName || "Usuário"}
              </p>
            )}
            <p className="text-xs text-muted-foreground truncate">
              {previewPlanSlug
                ? `Simulando: ${currentPlan?.name || previewPlanSlug}`
                : isAdmin || realIsAdmin
                ? "Administrador"
                : `Membro ${currentPlan?.name || "Start"}`}
            </p>
          </div>
        </div>

        {(isAdmin || realIsAdmin) && allPlans.length > 0 && (
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2 space-y-1">
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              Simular Visão de Plano
            </label>
            <select
              value={previewPlanSlug || "__admin__"}
              onChange={(e) =>
                setPreviewPlanSlug(e.target.value === "__admin__" ? null : e.target.value)
              }
              className="w-full rounded bg-background/80 border border-border px-2 py-1 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="__admin__">Modo Admin (Tudo liberado)</option>
              {allPlans.map((plan) => (
                <option key={plan.slug} value={plan.slug}>
                  Testar plano: {plan.name} ({plan.slug})
                </option>
              ))}
            </select>
          </div>
        )}

        <Button
          variant="ghost"
          onClick={handleLogout}
          className="w-full justify-start gap-3 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </Button>
      </div>
    </div>
  )
}
