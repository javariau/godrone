// POST /api/auth/login — satu pintu. Terima email+password, minta session dari
// Supabase (GoTrue), set cookie httpOnly, balikan role untuk redirect client.
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/session';

const SUPABASE_URL = (process.env.SUPABASE_URL || 'http://127.0.0.1:3000/supabase').replace(/\/?$/, '/');
const ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-anon-key';

const ROLE_HOME: Record<string, string> = {
  user: '/',
  merchant: '/mitra',
  admin: '/admin',
};

export async function POST(req: Request) {
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body tidak valid' }, { status: 400 });
  }
  const { email, password } = body;
  if (!email || !password) {
    return NextResponse.json({ error: 'Email dan password wajib diisi' }, { status: 400 });
  }

  const res = await fetch(`${SUPABASE_URL}auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.access_token) {
    return NextResponse.json({ error: data?.msg || data?.error_description || 'Email atau password salah' }, { status: 401 });
  }

  const role = data?.user?.app_metadata?.role;
  if (!['user', 'merchant', 'admin'].includes(role)) {
    return NextResponse.json({ error: 'Akun tidak memiliki role yang valid. Hubungi admin.' }, { status: 403 });
  }

  const oneDay = 60 * 60 * 24;
  const resp = NextResponse.json({
    ok: true,
    role,
    redirect: ROLE_HOME[role],
    user: { id: data.user.id, email: data.user.email, full_name: data.user.user_metadata?.full_name || '' },
  });
  resp.cookies.set(SESSION_COOKIE, data.access_token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && !process.env.SUPABASE_URL?.includes('127.0.0.1'),
    path: '/',
    maxAge: oneDay,
  });
  return resp;
}
