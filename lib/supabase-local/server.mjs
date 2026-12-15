// Supabase-local shim: HTTP server exposing GoTrue + PostgREST-compatible endpoints.
// Mounted behind the app's port-3000 front server at /supabase/* (rewritten to /*).
import { createServer } from 'node:http';
import { createStore } from './store.mjs';
import { handleAuth } from './auth.mjs';
import { handleRest } from './rest.mjs';
import { attachRealtime } from './realtime.mjs';
import { bearerFromHeaders, verifyToken } from './jwt.mjs';

export function startShim({ port, dbPath }) {
  const store = createStore(dbPath);
  const { db, tableInfo } = store;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const query = Object.fromEntries(url.searchParams.entries());
    let body = null;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString('utf8');
      try { body = raw ? JSON.parse(raw) : null; } catch { body = null; }
    }
    const headers = {
      authorization: req.headers.authorization,
      prefer: req.headers.prefer,
      accept: req.headers.accept,
    };

    const token = bearerFromHeaders(req.headers);
    const payload = token ? verifyToken(token) : null;
    const userId = payload?.sub || null;

    let result;
    const ctx = { method: req.method, path, db, query, body, headers, userId, tableInfo };
    try {
      if (/^\/(v1\/)?auth\/v1\//.test(path)) {
        result = handleAuth(ctx);
      } else if (/^\/(v1\/)?rest\/v1\//.test(path)) {
        result = handleRest(ctx);
      } else {
        result = { status: 404, body: { msg: `shim: no route ${path}` } };
      }
    } catch (err) {
      result = { status: 500, body: { msg: `shim error: ${err.message}` } };
    }
    const bodyStr = result.body === null || result.body === undefined ? 'null' : JSON.stringify(result.body);
    res.writeHead(result.status, {
      'content-type': result.object ? 'application/vnd.pgrst.object+json' : 'application/json',
      'access-control-allow-origin': '*',
    });
    res.end(bodyStr);
  });

  const realtime = attachRealtime(server, { db });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({ server, store, realtime }));
  });
}
