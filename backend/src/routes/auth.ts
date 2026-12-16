import { Router } from 'express'
import { env } from '../config/env.js'
import { createSupabaseAuthClient, supabaseAdmin } from '../config/supabase.js'

export const authRouter = Router()

const usernamePattern = /^[a-z0-9_]{3,24}$/
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const invalidCredentials = 'Username/email atau password tidak valid.'

function missingAuthConfig(requireAdmin: boolean) {
  const missing = [
    !env.supabaseUrl && 'SUPABASE_URL',
    !env.supabaseAnonKey && 'SUPABASE_ANON_KEY',
    requireAdmin && !env.supabaseSecretKey && 'SUPABASE_SECRET_KEY',
  ].filter(Boolean)
  return missing.length ? `Konfigurasi backend belum lengkap: ${missing.join(', ')} di backend/.env.` : null
}

function readString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

authRouter.post('/register', async (req, res) => {
  const username = readString(req.body?.username).toLowerCase()
  const email = readString(req.body?.email).toLowerCase()
  const phone = readString(req.body?.phone).replace(/[\s()-]/g, '')
  const password = typeof req.body?.password === 'string' ? req.body.password : ''

  if (!usernamePattern.test(username)) {
    res.status(400).json({ error: 'Username harus 3-24 karakter: huruf kecil, angka, atau garis bawah.' })
    return
  }
  if (!emailPattern.test(email) || email.length > 254) {
    res.status(400).json({ error: 'Format email tidak valid.' })
    return
  }
  if (!/^\+?[0-9]{8,15}$/.test(phone)) {
    res.status(400).json({ error: 'Nomor HP harus berisi 8-15 digit.' })
    return
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Password harus terdiri dari 8-128 karakter.' })
    return
  }

  const authClient = createSupabaseAuthClient()
  if (!authClient) {
    res.status(503).json({ error: missingAuthConfig(false) ?? 'Layanan autentikasi belum tersedia.' })
    return
  }

  try {
    const emailRedirectTo = new URL('/login?verified=1', env.corsOrigin).toString()
    const { error } = await authClient.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo,
        data: { username, phone, full_name: username },
      },
    })
    if (error) {
      res.status(400).json({ error: 'Pendaftaran gagal. Periksa email dan pastikan username belum digunakan.' })
      return
    }
    res.status(201).json({ message: 'Akun dibuat. Periksa email untuk melakukan verifikasi.' })
  } catch {
    res.status(503).json({ error: 'Pendaftaran belum dapat diproses. Coba lagi beberapa saat.' })
  }
})

authRouter.post('/login', async (req, res) => {
  const identifier = readString(req.body?.identifier).toLowerCase()
  const password = typeof req.body?.password === 'string' ? req.body.password : ''
  if (!identifier || !password || password.length > 128) {
    res.status(400).json({ error: invalidCredentials })
    return
  }

  const authClient = createSupabaseAuthClient()
  if (!authClient || !supabaseAdmin) {
    res.status(503).json({ error: missingAuthConfig(true) ?? 'Layanan autentikasi belum tersedia.' })
    return
  }

  try {
    let email = identifier
    if (!identifier.includes('@')) {
      if (!usernamePattern.test(identifier)) {
        res.status(401).json({ error: invalidCredentials })
        return
      }
      const { data: user, error: lookupError } = await supabaseAdmin
        .from('users')
        .select('email')
        .eq('username', identifier)
        .maybeSingle()
      if (lookupError) {
        res.status(503).json({ error: 'Layanan autentikasi belum dapat diakses.' })
        return
      }
      if (!user?.email) {
        res.status(401).json({ error: invalidCredentials })
        return
      }
      email = user.email
    } else if (!emailPattern.test(identifier)) {
      res.status(401).json({ error: invalidCredentials })
      return
    }

    const { data, error } = await authClient.auth.signInWithPassword({ email, password })
    if (error || !data.session) {
      res.status(401).json({ error: invalidCredentials })
      return
    }
    res.json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token })
  } catch {
    res.status(503).json({ error: 'Login belum dapat diproses. Coba lagi beberapa saat.' })
  }
})