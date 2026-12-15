'use client';
// Browser-side Supabase client (anon key). Hanya untuk SELECT (katalog, tracking)
// dan realtime subscribe — semua mutasi lewat API routes app (server).
import { createClient } from '@supabase/supabase-js';

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://127.0.0.1:3000/supabase/').replace(/\/?$/, '/');
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'local-anon-key';

export function getSupabaseBrowser() {
  return createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true },
    realtime: { params: { eventsPerSecond: 20 } },
  });
}
