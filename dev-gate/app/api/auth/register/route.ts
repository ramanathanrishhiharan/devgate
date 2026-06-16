import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/query'
import { hashPassword, signToken } from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    // 1. Read what the user sent
    const { email, password } = await req.json()

    // 2. Basic validation — never trust input
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      )
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters' },
        { status: 400 }
      )
    }

    // 3. Check if email already exists
    const existing = await query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      [email]
    )

    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: 'Email already registered' },
        { status: 409 } // 409 = Conflict
      )
    }

    // 4. Hash the password — NEVER store plain text
    const passwordHash = await hashPassword(password)

    // 5. Insert user into database
    const result = await query<{ id: string; email: string }>(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       RETURNING id, email`,
      [email, passwordHash]
    )

    const user = result.rows[0]

    // 6. Sign a JWT so they're immediately logged in after register
    const token = await signToken({ userId: user.id, email: user.email })

    // 7. Send token in httpOnly cookie — safer than localStorage
    const response = NextResponse.json(
      { message: 'Account created', email: user.email },
      { status: 201 } // 201 = Created
    )

    response.cookies.set('token', token, {
      httpOnly: true,  // JS cannot read this cookie — prevents XSS theft
      secure:   process.env.NODE_ENV === 'production', // HTTPS only in prod
      sameSite: 'lax', // CSRF protection
      maxAge:   60 * 60 * 24 * 7 // 7 days in seconds
    })

    return response

  } catch (error) {
    console.error('Register error:', error)
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    )
  }
}