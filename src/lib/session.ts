// Session server-side: baca access_token dari cookie, verifikasi ke /auth/v1/user,
// kembalikan {user, role}. Dipakai oleh layout server & API routes.
import { cookies } from 'next/headers';

const SUPABASE_URL = (process.env.SUPABASE_URL || 'http://127.0.0.1:3000/supabase').replace(/\/?$/, '/');
const ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-anon-key';
export const SESSION_COOKIE = 'fd_session';

export interface SessionUser {
  id: string;
  email: string;
  role: 'user' | 'merchant' | 'admin';
  full_name: string;
}

export async function getSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: ANON_KEY },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const u = await res.json();
    const role = u?.app_metadata?.role;
    if (!['user', 'merchant', 'admin'].includes(role)) return null;
    return {
      id: u.id,
      email: u.email,
      role,
      full_name: u?.user_metadata?.full_name || '',
    };
  } catch {
    return null;
  }
}

// untuk API routes: butuh sesi dengan role tertentu
export async function requireRole(roles: string[]): Promise<SessionUser | null> {
  const s = await getSession();
  if (!s || !roles.includes(s.role)) return null;
  return s;
}
