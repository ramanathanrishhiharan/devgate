import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/query'
import { getCurrentUser } from '@/lib/getCurrentUser'

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> } // ← Promise now
) {
  try {
    const user = await getCurrentUser(req)

    if (!user) {
      return NextResponse.json(
        { error: 'Not logged in' },
        { status: 401 }
      )
    }

    const { id } = await params // ← await before using

    const result = await query<{ id: string }>(
      `UPDATE api_keys
       SET is_active = false
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, user.userId]
    )

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Key not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ message: 'Key revoked' })

  } catch (error) {
    console.error('Revoke key error:', error)
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    )
  }
}