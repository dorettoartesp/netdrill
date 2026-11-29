import { NextRequest, NextResponse } from 'next/server';
import { verifyPassword, generateSessionToken } from '@/lib/auth';

/**
 * Handles user login requests by verifying the submitted password and issuing a secure session cookie.
 *
 * @param req - Incoming NextRequest containing JSON payload with `password`.
 * @returns NextResponse with status confirmation or 401 unauthorized.
 */
export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();

    if (typeof password !== 'string' || (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET?.trim()) || !verifyPassword(password)) {
      return NextResponse.json(
        { error: 'Incorrect password. Please try again.' },
        { status: 401 }
      );
    }

    const token = generateSessionToken();
    const response = NextResponse.json({
      message: 'Signed in.',
    });

    response.cookies.set('netdrill_session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60, // 30 days
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: 'Sign-in could not be completed. Please try again.' },
      { status: 500 }
    );
  }
}
