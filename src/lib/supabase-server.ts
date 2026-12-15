// Server-side Supabase clients.
// - serviceClient: SERVICE_ROLE key (server only!) — used by API routes for all
//   writes; it bypasses RLS, which is why state-machine transitions live there.
// - The app never exposes the service key to the browser.
import { createClient } from '@supabase/supabase-js';

const url = (process.env.SUPABASE_URL || 'http://127.0.0.1:3000/supabase/').replace(/\/?$/, '/');
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'local-anon-key';

export function getServiceClient() {
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
