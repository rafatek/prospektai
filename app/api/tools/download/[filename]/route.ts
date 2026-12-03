import { NextResponse } from "next/server"
import fs from "fs"
import fsp from "fs/promises"
import path from "path"
import { Readable } from "stream"
import { createClient } from "@/lib/supabase-server"
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js"
import { TOOLS_UPLOAD_DIR } from "@/lib/vps-storage"
import { hasPlanFeature, type PlanFeaturesMap } from "@/lib/plans"

export const runtime = "nodejs"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
  }

  const { filename } = await params
  const safeName = path.basename(decodeURIComponent(filename || ""))
  if (!safeName) {
    return NextResponse.json({ error: "Arquivo inválido" }, { status: 400 })
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  const supabaseAdmin = createSupabaseAdmin(supabaseUrl, serviceKey)

  // Valida assinatura e permissão do plano caso o arquivo esteja vinculado a alguma ferramenta
  const [{ data: profile }, { data: tool }] = await Promise.all([
    supabaseAdmin
      .from("profiles")
      .select("subscription_status, plan_slug, is_admin, email")
      .eq("id", user.id)
      .maybeSingle(),
    supabaseAdmin
      .from("app_tools")
      .select("required_feature")
      .eq("file_name", safeName)
      .maybeSingle(),
  ])

  const isAdmin = Boolean(profile?.is_admin) || profile?.email === "turbodigital.suporte@gmail.com"
  const subStatus = String(profile?.subscription_status || "").toLowerCase()
  const isSubActive = subStatus === "active" || subStatus === "trialing"

  if (!isAdmin && !isSubActive) {
    return NextResponse.json({ error: "Assinatura inativa" }, { status: 403 })
  }

  if (!isAdmin && tool?.required_feature) {
    const planSlug = (profile?.plan_slug || "start").toLowerCase()
    const { data: plan } = await supabaseAdmin
      .from("plans")
      .select("features")
      .eq("slug", planSlug)
      .maybeSingle()

    if (plan && !hasPlanFeature(plan.features as PlanFeaturesMap, tool.required_feature, false)) {
      return NextResponse.json(
        { error: "Seu plano atual não inclui esta ferramenta." },
        { status: 403 }
      )
    }
  }

  const fullPath = path.join(TOOLS_UPLOAD_DIR, safeName)
  try {
    const stat = await fsp.stat(fullPath)
    if (!stat.isFile()) {
      return NextResponse.json({ error: "Arquivo não encontrado" }, { status: 404 })
    }

    const nodeStream = fs.createReadStream(fullPath)
    const webStream = Readable.toWeb(nodeStream) as ReadableStream
    const isCrx = safeName.toLowerCase().endsWith(".crx")

    const headers: Record<string, string> = {
      "Content-Type": isCrx ? "application/x-chrome-extension" : "application/octet-stream",
      "Content-Length": String(stat.size),
      "Cache-Control": "private, no-store",
    }

    if (!isCrx) {
      headers["Content-Disposition"] = `attachment; filename="${safeName.replace(/"/g, "")}"`
    }

    return new NextResponse(webStream, {
      status: 200,
      headers,
    })
  } catch {
    return NextResponse.json({ error: "Arquivo não encontrado na VPS" }, { status: 404 })
  }
}
