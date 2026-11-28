import { NextResponse } from "next/server"
import fs from "fs"
import fsp from "fs/promises"
import path from "path"
import { Readable } from "stream"
import { createClient } from "@/lib/supabase-server"
import { TOOLS_IMAGES_DIR } from "@/lib/vps-storage"

export const runtime = "nodejs"

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
}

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
  const ext = path.extname(safeName).toLowerCase()
  const contentType = MIME_BY_EXT[ext]

  if (!safeName || !contentType) {
    return NextResponse.json({ error: "Imagem inválida" }, { status: 400 })
  }

  const fullPath = path.join(/*turbopackIgnore: true*/ TOOLS_IMAGES_DIR, safeName)
  try {
    const stat = await fsp.stat(/*turbopackIgnore: true*/ fullPath)
    if (!stat.isFile()) {
      return NextResponse.json({ error: "Imagem não encontrada" }, { status: 404 })
    }

    const nodeStream = fs.createReadStream(/*turbopackIgnore: true*/ fullPath)
    const webStream = Readable.toWeb(nodeStream) as ReadableStream

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(stat.size),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=86400",
      },
    })
  } catch {
    return NextResponse.json({ error: "Imagem não encontrada" }, { status: 404 })
  }
}
