import { query } from './query'

interface RateLimitResult {
  allowed:    boolean  // can this request proceed?
  count:      number   // how many requests made this window
  limit:      number   // what is the max
  remaining:  number   // how many left
  resetAt:    Date     // when does window reset
}

export async function checkRateLimit(
  keyId:    string,
  limit:    number  // comes from api_keys.rate_limit column
): Promise<RateLimitResult> {

  // Calculate the start of the current 1-minute window
  // e.g. if now is 12:34:47 → window starts at 12:34:00
  const now         = new Date()
  const windowStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    0, // seconds = 0
    0  // milliseconds = 0
  )

  // When does this window end = reset time
  const resetAt = new Date(windowStart.getTime() + 60 * 1000)

  // The atomic upsert — insert or increment
  const result = await query<{ request_count: number }>(
    `INSERT INTO rate_limit_counters (key_id, window_start, request_count)
     VALUES ($1, $2, 1)
     ON CONFLICT (key_id, window_start)
     DO UPDATE SET request_count = rate_limit_counters.request_count + 1
     RETURNING request_count`,
    [keyId, windowStart.toISOString()]
  )

  const count = result.rows[0].request_count

  return {
    allowed:   count <= limit,
    count,
    limit,
    remaining: Math.max(0, limit - count),
    resetAt
  }
}