import fs from "fs"
import fsp from "fs/promises"
import path from "path"

export const TOOLS_UPLOAD_DIR =
  process.env.TOOLS_UPLOAD_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "storage", "tools")

export const TOOLS_IMAGES_DIR =
  process.env.TOOLS_IMAGES_DIR ||
  path.join(/*turbopackIgnore: true*/ path.dirname(TOOLS_UPLOAD_DIR), "images")

const DEFAULT_MAX_GB = 50

export function getMaxStorageBytes(): number {
  const gb = Number(process.env.TOOLS_MAX_STORAGE_GB || DEFAULT_MAX_GB)
  const validGb = Number.isFinite(gb) && gb > 0 ? gb : DEFAULT_MAX_GB
  return Math.floor(validGb * 1024 * 1024 * 1024)
}

export async function ensureToolsStorageDir(): Promise<string> {
  await fsp.mkdir(/*turbopackIgnore: true*/ TOOLS_UPLOAD_DIR, { recursive: true })
  return TOOLS_UPLOAD_DIR
}

export async function ensureToolsImagesDir(): Promise<string> {
  await fsp.mkdir(/*turbopackIgnore: true*/ TOOLS_IMAGES_DIR, { recursive: true })
  return TOOLS_IMAGES_DIR
}

export function sanitizeStorageFilename(rawName: string): string {
  const base = path.basename(rawName || "arquivo.bin")
  const cleaned = base
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return cleaned || `arquivo-${Date.now()}.bin`
}

export interface VpsStorageStats {
  directory: string
  usedBytes: number
  maxBytes: number
  usedPercent: number
  fileCount: number
  files: { name: string; sizeBytes: number; updatedAt: string }[]
}

export async function getVpsStorageStats(): Promise<VpsStorageStats> {
  const dir = await ensureToolsStorageDir()
  const imagesDir = await ensureToolsImagesDir()
  const maxBytes = getMaxStorageBytes()

  let entries: fs.Dirent[] = []
  try {
    entries = await fsp.readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true })
  } catch {
    entries = []
  }

  const files: { name: string; sizeBytes: number; updatedAt: string }[] = []
  let usedBytes = 0

  for (const entry of entries) {
    if (!entry.isFile()) continue
    try {
      const fullPath = path.join(/*turbopackIgnore: true*/ dir, entry.name)
      const stat = await fsp.stat(/*turbopackIgnore: true*/ fullPath)
      usedBytes += stat.size
      files.push({
        name: entry.name,
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      })
    } catch {
      // ignora arquivos removidos concorrentemente
    }
  }

  try {
    const imgEntries = await fsp.readdir(/*turbopackIgnore: true*/ imagesDir, { withFileTypes: true })
    for (const entry of imgEntries) {
      if (!entry.isFile()) continue
      try {
        const fullPath = path.join(/*turbopackIgnore: true*/ imagesDir, entry.name)
        const stat = await fsp.stat(/*turbopackIgnore: true*/ fullPath)
        usedBytes += stat.size
      } catch {
        // ignora
      }
    }
  } catch {
    // pasta de imagens pode ainda estar vazia
  }

  files.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  return {
    directory: dir,
    usedBytes,
    maxBytes,
    usedPercent: maxBytes > 0 ? Math.min(100, Number(((usedBytes / maxBytes) * 100).toFixed(2))) : 0,
    fileCount: files.length,
    files,
  }
}

export async function deleteStoredToolFile(fileName: string | null | undefined): Promise<void> {
  if (!fileName) return
  const safeName = path.basename(fileName)
  const fullPath = path.join(/*turbopackIgnore: true*/ TOOLS_UPLOAD_DIR, safeName)
  try {
    await fsp.unlink(/*turbopackIgnore: true*/ fullPath)
  } catch {
    // arquivo pode não existir mais no disco
  }
}
