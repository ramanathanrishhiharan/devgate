import { NextResponse } from 'next/server'
import { query } from '@/lib/query'

export async function GET() {
  try {
    // pg returns current time from your database
    const result = await query<{ now: string }>('SELECT NOW() as now')

    return NextResponse.json({
      status:   'connected',
      database: 'devgate',
      time:     result.rows[0].now
    })

  } catch (error) {
    console.error('Database connection failed:', error)
    return NextResponse.json(
      { status: 'error', message: 'Cannot connect to database' },
      { status: 500 }
    )
  }
}