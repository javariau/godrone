// Supabase-local shim: GoTrue-compatible auth endpoints.
// Implements the subset the app uses:
//   POST /auth/v1/token?grant_type=password      → session (access+refresh required by auth-js)
//   POST /auth/v1/token?grant_type=refresh_token → session
//   GET  /auth/v1/user                           → current user (Bearer)
//   POST /auth/v1/logout                         → {} (client clears storage)
// auth-js `hasSession()` requires access_token + refresh_token + expires_in,
// and `_callRefreshToken` hits grant_type=refresh_token, so the shim issues
// refresh tokens equal to the access token (stateless demo).
import { verifyPassword, hashPassword, nowIso, uuid, createAuthUser } from './store.mjs';
import { signToken, verifyToken, AUTH_SESSION_SECONDS } from './jwt.mjs';

export function handleAuth(ctx) {
  const { method, path, db, body, query } = ctx;
  const route = path.replace(/^\/(v1\/)?auth\/v1/, '') || '/';

  if (method === 'POST' && route === '/token') {
    const grant = String(query.grant_type || body?.grant_type || '');
    if (grant === 'password') return passwordGrant(ctx);
    if (grant === 'refresh_token') return refreshGrant(ctx);
    return { status: 400, body: { msg: `unsupported grant_type: ${grant || '(empty)'}` } };
  }
  if (method === 'GET' && route === '/user') return getUser(ctx);
  if (method === 'POST' && route === '/logout') return { status: 200, body: {} };
  return { status: 404, body: { msg: `auth route ${method} ${route} not implemented` } };
}

function sessionResponse(row) {
  const user = {
    id: row.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: row.email,
    app_metadata: JSON.parse(row.app_metadata || '{}'),
    user_metadata: JSON.parse(row.user_metadata || '{}'),
    created_at: row.created_at,
  };
  const access_token = signToken({ sub: row.id, role: user.app_metadata?.role, email: row.email });
  // refresh token must be truthy for auth-js hasSession(); reuse the JWT.
  return {
    status: 200,
    body: {
      access_token,
      token_type: 'bearer',
      expires_in: AUTH_SESSION_SECONDS,
      expires_at: Math.floor(Date.now() / 1000) + AUTH_SESSION_SECONDS,
      refresh_token: access_token,
      user,
    },
  };
}

function passwordGrant({ db, body }) {
  const { email, password } = body || {};
  if (!email || !password) return { status: 400, body: { msg: 'email dan password wajib diisi' } };
  const row = db.prepare('SELECT * FROM auth_users WHERE email = ?').get(String(email).toLowerCase());
  if (!row || !verifyPassword(password, row.password_hash)) {
    return { status: 400, body: { error_description: 'Invalid login credentials', code: 400, msg: 'Email atau password salah' } };
  }
  return sessionResponse(row);
}

function refreshGrant({ body }) {
  const token = String(body?.refresh_token || '');
  const payload = verifyToken(token);
  if (!payload) return { status: 400, body: { msg: 'Invalid Refresh Token' } };
  // stateless: re-issue identical session data
  const fake = {
    id: payload.sub,
    email: payload.email,
    app_metadata: JSON.stringify({ role: payload.role }),
    user_metadata: '{}',
    created_at: new Date().toISOString(),
  };
  return sessionResponse(fake);
}

function getUser({ db, userId }) {
  if (!userId) return { status: 401, body: { msg: 'not authenticated' } };
  const row = db.prepare('SELECT * FROM auth_users WHERE id = ?').get(userId);
  if (!row) return { status: 404, body: { msg: 'user not found' } };
  return {
    status: 200,
    body: {
      id: row.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: row.email,
      app_metadata: JSON.parse(row.app_metadata || '{}'),
      user_metadata: JSON.parse(row.user_metadata || '{}'),
      created_at: row.created_at,
    },
  };
}

// internal: create user (used by seed script)
export { createAuthUser, hashPassword };
