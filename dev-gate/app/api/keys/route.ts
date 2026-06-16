import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/query'
import { getCurrentUser } from '@/lib/getCurrentUser'
import { generateApiKey, hashApiKey } from '@/lib/apiKeys'

// ─── POST /api/keys — create a new API key ────────────────────

export async function POST(req: NextRequest) {
  try {
    // 1. Who is making this request?
    const user = await getCurrentUser(req)

    if (!user) {
      return NextResponse.json(
        { error: 'Not logged in' },
        { status: 401 }
      )
    }

    // 2. Read optional name from body
    const body = await req.json().catch(() => ({}))
    const name = body.name || 'My Key'

    // 3. Generate the key
    const { raw, prefix } = generateApiKey()

    // 4. Hash before storing — never store raw
    const keyHash = await hashApiKey(raw)

    // 5. Store in database
    const result = await query<{ id: string; created_at: string }>(
      `INSERT INTO api_keys (user_id, key_hash, key_prefix, name, rate_limit)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, created_at`,
      [user.userId, keyHash, prefix, name, 60]
    )

    // 6. Return the RAW key ONCE — never stored, never retrievable again
    return NextResponse.json({
      message:   'API key created — copy this now, it will not be shown again',
      key:       raw,           // ← shown once
      prefix:    prefix,        // ← shown in dashboard forever
      name:      name,
      id:        result.rows[0].id,
      createdAt: result.rows[0].created_at,
      rateLimit: 60
    }, { status: 201 })

  } catch (error) {
    console.error('Create key error:', error)
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    )
  }
}

// ─── GET /api/keys — list all keys for logged in user ─────────

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser(req)

    if (!user) {
      return NextResponse.json(
        { error: 'Not logged in' },
        { status: 401 }
      )
    }

    // Notice: we select key_prefix NOT key_hash
    // User can identify their keys, but can never retrieve the raw key
    const result = await query<{
      id: string
      key_prefix: string
      name: string
      is_active: boolean
      rate_limit: number
      created_at: string
    }>(
      `SELECT id, key_prefix, name, is_active, rate_limit, created_at
       FROM api_keys
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [user.userId]
    )

    return NextResponse.json({ keys: result.rows })

  } catch (error) {
    console.error('List keys error:', error)
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    )
  }
}