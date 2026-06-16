import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/query'
import { verifyPassword, signToken } from '@/lib/auth'

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json()

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      )
    }

    // 1. Find user by email
    const result = await query<{ id: string; email: string; password_hash: string }>(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      [email]
    )

    // 2. User not found — but give same error as wrong password
    //    Never say "email not found" — that leaks which emails are registered
    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 } // 401 = Unauthorized
      )
    }

    const user = result.rows[0]

    // 3. Verify password against stored hash
    const isValid = await verifyPassword(password, user.password_hash)

    if (!isValid) {
      return NextResponse.json(
        { error: 'Invalid email or password' },
        { status: 401 }
      )
    }

    // 4. Sign JWT
    const token = await signToken({ userId: user.id, email: user.email })

    // 5. Set cookie
    const response = NextResponse.json({
      message: 'Logged in',
      email:   user.email
    })

    response.cookies.set('token', token, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge:   60 * 60 * 24 * 7
    })

    return response

  } catch (error) {
    console.error('Login error:', error)
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    )
  }
}