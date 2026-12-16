// POST /api/auth/logout — hapus cookie session.
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';

export async function POST() {
  const resp = NextResponse.json({ ok: true });
  resp.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return resp;
}
