import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/query'
import { getCurrentUser } from '@/lib/getCurrentUser'

export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req)
  if (!user) {
    return NextResponse.json({ error: 'Not logged in' }, { status: 401 })
  }

  // Total requests + breakdown by status, last 1 hour, for this user's keys
  const summary = await query<{
    total: string
    success: string
    rate_limited: string
    errors: string
    avg_response_ms: string
  }>(
    `SELECT
       COUNT(*) AS total,
       COUNT(*) FILTER (WHERE rl.status_code < 300) AS success,
       COUNT(*) FILTER (WHERE rl.status_code = 429) AS rate_limited,
       COUNT(*) FILTER (WHERE rl.status_code >= 500) AS errors,
       ROUND(AVG(rl.response_time_ms)) AS avg_response_ms
     FROM request_logs rl
     JOIN api_keys ak ON ak.id = rl.key_id
     WHERE ak.user_id = $1
       AND rl.created_at > NOW() - INTERVAL '1 hour'`,
    [user.userId]
  )

  // Per-key breakdown
  const perKey = await query<{
    name: string
    key_prefix: string
    request_count: string
    avg_response_ms: string
  }>(
    `SELECT
       ak.name,
       ak.key_prefix,
       COUNT(rl.id) AS request_count,
       ROUND(AVG(rl.response_time_ms)) AS avg_response_ms
     FROM api_keys ak
     LEFT JOIN request_logs rl
       ON rl.key_id = ak.id AND rl.created_at > NOW() - INTERVAL '1 hour'
     WHERE ak.user_id = $1
     GROUP BY ak.id, ak.name, ak.key_prefix
     ORDER BY request_count DESC`,
    [user.userId]
  )

  // Recent requests — last 20
  const recent = await query<{
    path: string
    method: string
    status_code: number
    response_time_ms: number
    created_at: string
    key_prefix: string
  }>(
    `SELECT rl.path, rl.method, rl.status_code, rl.response_time_ms,
            rl.created_at, ak.key_prefix
     FROM request_logs rl
     JOIN api_keys ak ON ak.id = rl.key_id
     WHERE ak.user_id = $1
     ORDER BY rl.created_at DESC
     LIMIT 20`,
    [user.userId]
  )

  return NextResponse.json({
    summary: summary.rows[0],
    perKey: perKey.rows,
    recent: recent.rows
  })
}