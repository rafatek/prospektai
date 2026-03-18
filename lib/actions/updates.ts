"use server"

import { createClient } from "@/lib/supabase-server"

export interface SystemUpdate {
  id: string
  title: string
  description: string | null
  update_type: 'feature' | 'bugfix' | 'improvement' | 'planned'
  status: 'completed' | 'in_progress' | 'planned'
  version: string | null
  created_at: string
}

export async function getSystemUpdates(): Promise<SystemUpdate[]> {
  const supabase = await createClient()

  try {
    const { data: updates, error } = await supabase
      .from('system_updates')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error("❌ [Server Action] getSystemUpdates Error:", error)
      return []
    }

    return updates as SystemUpdate[]
  } catch (error) {
    console.error("🔥 [Server Action] Exception:", error)
    return []
  }
}
