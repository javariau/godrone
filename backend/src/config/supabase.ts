import { createClient } from '@supabase/supabase-js'
import { env } from './env.js'

export const supabaseAdmin = env.supabaseUrl && env.supabaseSecretKey
  ? createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null
