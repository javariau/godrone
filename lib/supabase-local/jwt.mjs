// HS256 JWT for the local shim only. The real Supabase issues its own tokens;
// this exists purely so the shim can carry `sub` + `app_metadata.role`.
import { createHmac, timingSafeEqual } from 'node:crypto';

const SECRET = process.env.SHIM_JWT_SECRET || 'fooddrone-local-shim-secret';

export const AUTH_SESSION_SECONDS = 60 * 60 * 24; // 24h, long enough for a demo

const b64u = (buf) => Buffer.from(buf).toString('base64url');

export function signToken(payload) {
  const header = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = b64u(JSON.stringify({ ...payload, iat: now, exp: now + AUTH_SESSION_SECONDS + 3600 }));
  const sig = createHmac('sha256', SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token) {
  try {
    const [h, b, s] = String(token).split('.');
    if (!h || !b || !s) return null;
    const expected = createHmac('sha256', SECRET).update(`${h}.${b}`).digest('base64url');
    const a = Buffer.from(s);
    const e = Buffer.from(expected);
    if (a.length !== e.length || !timingSafeEqual(a, e)) return null;
    const payload = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function bearerFromHeaders(headers) {
  const auth = headers.authorization || headers.Authorization || '';
  const m = String(auth).match(/^Bearer\s+(.+)$/i);
  return m ? m[1] : null;
}
