// Server-side Supabase clients.
// - getServiceClient(): SERVICE_ROLE key (server only!) — untuk semua MUTASI via
//   API routes (bypass RLS; state machine server-side). Tidak pernah dikirim ke browser.
// - getAnonClient(): anon key + Authorization Bearer dari cookie session — untuk
//   READ di route server (SSR) yang dipanggil browser, mengikuti policy RLS
//   `authenticated`. (Di mode shim kedua key sama-sama 'local-anon-key'.)
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/session';

const url = (process.env.SUPABASE_URL || 'http://127.0.0.1:3000/supabase/').replace(/\/?$/, '/');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'local-anon-key';
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-anon-key';

export function getServiceClient() {
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Anon client yang membawa JWT user (dari cookie) → RLS authenticated berlaku.
export async function getAnonClient() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value || anonKey;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
