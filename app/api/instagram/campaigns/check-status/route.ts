import {
  authenticateExtension,
  jsonError,
  jsonSuccess,
  optionsResponse,
  supabaseAdmin,
} from '@/lib/instagram-extension-auth'

export async function OPTIONS(req: Request) {
  return optionsResponse(req)
}

function getBrazilClockParts() {
  const now = new Date()
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now)

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00'
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  }

  const dayOfWeek = weekdayMap[get('weekday')] ?? now.getDay()
  const hour = get('hour') === '24' ? '00' : get('hour')
  const currentTime = `${hour}:${get('minute')}:${get('second')}`

  return { dayOfWeek, currentTime }
}

export async function GET(req: Request) {
  const auth = await authenticateExtension(req)
  if (auth.error || !auth.userId) {
    return jsonError(auth.error || 'Não autorizado', auth.status, req)
  }

  const { searchParams } = new URL(req.url)
  const campaignId = searchParams.get('campaign_id')
  if (!campaignId) {
    return jsonError('campaign_id é obrigatório.', 400, req)
  }

  const { data: campaign, error } = await supabaseAdmin
    .from('instagram_campaigns')
    .select('id, status, start_hour, end_hour, allowed_days')
    .eq('id', campaignId)
    .eq('user_id', auth.userId)
    .single()

  if (error || !campaign) {
    return jsonError('Campanha não encontrada.', 404, req)
  }

  if (campaign.status !== 'active') {
    const reason = campaign.status === 'completed' ? 'COMPLETED' : 'PAUSED_BY_USER'
    return jsonSuccess({ is_executable: false, reason }, 200, req)
  }

  const { dayOfWeek, currentTime } = getBrazilClockParts()

  if (Array.isArray(campaign.allowed_days) && !campaign.allowed_days.includes(dayOfWeek)) {
    return jsonSuccess({ is_executable: false, reason: 'OUTSIDE_ALLOWED_DAY' }, 200, req)
  }

  const startHour = String(campaign.start_hour || '08:00:00')
  const endHour = String(campaign.end_hour || '21:00:00')

  const isInsideWindow =
    startHour <= endHour
      ? currentTime >= startHour && currentTime <= endHour
      : currentTime >= startHour || currentTime <= endHour

  if (!isInsideWindow) {
    return jsonSuccess(
      {
        is_executable: false,
        reason: `OUTSIDE_TIME_WINDOW (${startHour.slice(0, 5)} - ${endHour.slice(0, 5)})`,
      },
      200,
      req
    )
  }

  return jsonSuccess({ is_executable: true, reason: null }, 200, req)
}
