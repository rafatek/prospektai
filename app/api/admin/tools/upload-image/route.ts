import { NextResponse } from "next/server"
import fs from "fs"
import path from "path"
import { Readable } from "stream"
import { pipeline } from "stream/promises"
import { checkIsAdmin } from "@/lib/actions/admin"
import {
  ensureToolsImagesDir,
  getVpsStorageStats,
  sanitizeStorageFilename,
} from "@/lib/vps-storage"

export const runtime = "nodejs"

const MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10 MB por imagem de capa
const ALLOWED_IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"])

export async function POST(req: Request) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return NextResponse.json(
      { success: false, error: "Acesso restrito a administradores." },
      { status: 403 }
    )
  }

  try {
    const formData = await req.formData()
    const file = formData.get("file")

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "Nenhuma imagem enviada." },
        { status: 400 }
      )
    }

    const ext = path.extname(file.name || "").toLowerCase()
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        {
          success: false,
          error: "Formato não permitido. Envie apenas PNG, JPG, JPEG, WEBP ou GIF.",
        },
        { status: 400 }
      )
    }

    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: "A imagem de capa deve ter no máximo 10 MB.",
        },
        { status: 413 }
      )
    }

    const stats = await getVpsStorageStats()
    if (stats.usedBytes + file.size > stats.maxBytes) {
      return NextResponse.json(
        {
          success: false,
          error: "Limite de armazenamento da VPS atingido.",
        },
        { status: 413 }
      )
    }

    const dir = await ensureToolsImagesDir()
    const safeBase = sanitizeStorageFilename(file.name)
    const slugPrefix =
      typeof formData.get("slug") === "string"
        ? sanitizeStorageFilename(String(formData.get("slug"))).replace(/\.[^.]+$/, "")
        : ""

    const finalName = `cover-${slugPrefix ? `${slugPrefix}-` : ""}${Date.now()}-${safeBase}`
    const targetPath = path.join(/*turbopackIgnore: true*/ dir, finalName)

    const webStream = file.stream()
    const nodeStream = Readable.fromWeb(webStream as any)
    await pipeline(nodeStream, fs.createWriteStream(/*turbopackIgnore: true*/ targetPath))

    return NextResponse.json({
      success: true,
      data: {
        file_name: finalName,
        size_bytes: file.size,
        image_url: `/api/tools/image/${encodeURIComponent(finalName)}`,
      },
    })
  } catch (err: any) {
    console.error("Erro no upload da imagem de capa:", err)
    return NextResponse.json(
      { success: false, error: err?.message || "Falha ao salvar imagem na VPS." },
      { status: 500 }
    )
  }
}
