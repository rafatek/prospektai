"use server"

import { createClient } from "@supabase/supabase-js"
import { createClient as createServerClient } from "@/lib/supabase-server"

export async function uploadAgentMedia(formData: FormData) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { success: false, error: "Unauthorized" }
  }

  // Create admin client to bypass RLS for uploads
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const file = formData.get("file") as File
  const title = formData.get("title") as string || ""
  if (!file) {
    return { success: false, error: "No file provided" }
  }

  const fileExt = file.name.split('.').pop()
  const encodedTitle = encodeURIComponent(title)
  const fileName = `${user.id}_${Date.now()}_${encodedTitle}.${fileExt}`
  
  // Use admin client to upload to bypass RLS policies
  const { error } = await supabaseAdmin.storage
    .from('MIDIAS_PROSPEKTIA')
    .upload(fileName, file)

  if (error) {
    return { success: false, error: error.message }
  }

  const { data: { publicUrl } } = supabaseAdmin.storage
    .from('MIDIAS_PROSPEKTIA')
    .getPublicUrl(fileName)

  return { success: true, publicUrl }
}

export async function getUserMedia() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { success: false, error: "Unauthorized", media: [] }
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const { data, error } = await supabaseAdmin.storage
    .from('MIDIAS_PROSPEKTIA')
    .list('', {
      limit: 100,
      offset: 0,
      sortBy: { column: 'created_at', order: 'desc' },
      search: user.id
    })

  if (error) {
    return { success: false, error: error.message, media: [] }
  }

  const mediaList = data
    .filter(file => file.name.startsWith(user.id + '_'))
    .map(file => {
      // name format: user.id_timestamp_encodedTitle.ext
      const parts = file.name.split('_')
      let title = ""
      let type: 'imagem' | 'audio' | 'video' = 'imagem'
      
      const ext = file.name.split('.').pop()?.toLowerCase() || ''
      if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) type = 'imagem'
      else if (['mp3', 'wav', 'ogg'].includes(ext)) type = 'audio'
      else if (['mp4', 'webm', 'mov'].includes(ext)) type = 'video'

      if (parts.length >= 3) {
        // Handle case where title itself has underscores
        const titlePart = parts.slice(2).join('_').split('.')[0]
        try {
          title = decodeURIComponent(titlePart)
        } catch {
          title = titlePart
        }
      }

      const { data: { publicUrl } } = supabaseAdmin.storage
        .from('MIDIAS_PROSPEKTIA')
        .getPublicUrl(file.name)

      return {
        id: file.id,
        name: file.name,
        url: publicUrl,
        title,
        type,
        created_at: file.created_at
      }
    })

  return { success: true, media: mediaList }
}

export async function deleteAgentMedia(fileName: string) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !fileName.startsWith(user.id)) {
    return { success: false, error: "Unauthorized" }
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const { error } = await supabaseAdmin.storage
    .from('MIDIAS_PROSPEKTIA')
    .remove([fileName])

  if (error) return { success: false, error: error.message }
  return { success: true }
}

export async function renameAgentMedia(oldFileName: string, newTitle: string) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !oldFileName.startsWith(user.id)) {
    return { success: false, error: "Unauthorized" }
  }

  const parts = oldFileName.split('_')
  if (parts.length < 3) return { success: false, error: "Formato de arquivo inválido" }

  const timestamp = parts[1]
  const ext = oldFileName.split('.').pop()
  const encodedTitle = encodeURIComponent(newTitle.trim() || 'Mídia')
  const newFileName = `${user.id}_${timestamp}_${encodedTitle}.${ext}`

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  const { error } = await supabaseAdmin.storage
    .from('MIDIAS_PROSPEKTIA')
    .move(oldFileName, newFileName)

  if (error) return { success: false, error: error.message }
  return { success: true }
}
