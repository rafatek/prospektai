import { NextResponse } from "next/server"
import fs from "fs"
import path from "path"
import { Readable } from "stream"
import { pipeline } from "stream/promises"
import { checkIsAdmin } from "@/lib/actions/admin"
import {
  ensureToolsStorageDir,
  getVpsStorageStats,
  sanitizeStorageFilename,
} from "@/lib/vps-storage"

export const runtime = "nodejs"

export async function POST(req: Request) {
  const isAdmin = await checkIsAdmin()
  if (!isAdmin) {
    return NextResponse.json({ success: false, error: "Acesso restrito a administradores." }, { status: 403 })
  }

  try {
    const formData = await req.formData()
    const file = formData.get("file")

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ success: false, error: "Nenhum arquivo enviado." }, { status: 400 })
    }

    const stats = await getVpsStorageStats()
    if (stats.usedBytes + file.size > stats.maxBytes) {
      const maxGb = Math.round(stats.maxBytes / (1024 * 1024 * 1024))
      return NextResponse.json(
        {
          success: false,
          error: `Limite do volume da VPS (${maxGb} GB) atingido. Exclua arquivos antigos antes de enviar novos.`,
        },
        { status: 413 }
      )
    }

    const dir = await ensureToolsStorageDir()
    const safeBase = sanitizeStorageFilename(file.name)
    const slugPrefix = typeof formData.get("slug") === "string"
      ? sanitizeStorageFilename(String(formData.get("slug"))).replace(/\.[^.]+$/, "")
      : ""
    const finalName = `${slugPrefix ? `${slugPrefix}-` : ""}${Date.now()}-${safeBase}`
    const targetPath = path.join(dir, finalName)

    const webStream = file.stream()
    const nodeStream = Readable.fromWeb(webStream as any)
    await pipeline(nodeStream, fs.createWriteStream(targetPath))

    return NextResponse.json({
      success: true,
      data: {
        file_name: finalName,
        file_size_bytes: file.size,
        download_url: `/api/tools/download/${encodeURIComponent(finalName)}`,
      },
    })
  } catch (err: any) {
    console.error("Erro no upload de ferramenta para VPS:", err)
    return NextResponse.json(
      { success: false, error: err?.message || "Falha ao gravar arquivo na VPS." },
      { status: 500 }
    )
  }
}
