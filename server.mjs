// FoodDrone front server (port 3000).
// - Memuat .env/.env.development[.local]/.env.local (urutan prioritas sama seperti
//   Next.js) SEBELUM memutuskan mode, supaya env Supabase cloud yang sudah di-set
//   di .env terbaca. Node murni tidak auto-load .env — hanya Next yang melakukannya.
// - MODE CLOUD (SUPABASE_URL ter-set): semua request diteruskan ke next dev,
//   app bicara langsung ke Supabase cloud. FOODDRONE_FORCE_SHIM=1 memaksa shim.
// - MODE SHIM (SUPABASE_URL kosong): start backend lokal kompatibel Supabase di
//   127.0.0.1:54321, diekspos di /supabase/* (same-origin), auto-seed data demo.
import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startShim } from './lib/supabase-local/server.mjs';
import { seed as seedShim } from './lib/supabase-local/seed.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const PORT = Number(process.env.PORT || 3000);
const NEXT_PORT = 3001;
const SHIM_PORT = 54321;
const DB_PATH = path.join(root, 'data', 'fooddrone-local.db');

// ---- .env loader (tidak menimpa env yang sudah ada di shell) ----
function loadEnvFiles() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  // urutan naik prioritas — file belakangan menang (sama seperti Next.js)
  const files =
    nodeEnv === 'production'
      ? ['.env', '.env.production', '.env.local', '.env.production.local']
      : ['.env', '.env.development', '.env.local', '.env.development.local'];
  for (const f of files) {
    const p = path.join(root, f);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!m) continue;
      let val = m[2].trim();
      const quoted = val.match(/^(['"])([\s\S]*)\1$/);
      if (quoted) {
        val = quoted[2];
      } else {
        const hash = val.indexOf(' #');
        if (hash >= 0) val = val.slice(0, hash).trim();
      }
      if (!(m[1] in process.env)) process.env[m[1]] = val;
    }
  }
}
loadEnvFiles();

// ---- mode decision ----
const FORCE_SHIM = process.env.FOODDRONE_FORCE_SHIM === '1';
const hasSupabaseUrl = !!process.env.SUPABASE_URL;
const useShim = !hasSupabaseUrl || FORCE_SHIM;

let shim = null;
if (useShim) {
  if (FORCE_SHIM && hasSupabaseUrl) {
    console.log('[fooddrone] FOODDRONE_FORCE_SHIM=1 → shim lokal dipakai walau SUPABASE_URL ter-set');
  }
  shim = await startShim({ port: SHIM_PORT, dbPath: DB_PATH });
  globalThis.__FOODDRONE_SHIM_DB__ = shim.store.db;
  // auto-seed kalau DB kosong (fresh clone tanpa seed manual)
  const { c } = shim.store.db.prepare('SELECT COUNT(*) AS c FROM auth_users').get();
  if (!c) {
    const { accounts } = seedShim(shim.store.db);
    console.log(`[shim] DB kosong → auto-seed: ${accounts.map((a) => `${a[0]} ${a[1]}/${a[2]}`).join(' · ')}`);
  }
  console.log(`[shim] backend lokal kompatibel Supabase: http://127.0.0.1:${SHIM_PORT}`);
  console.log('[fooddrone] MODE: DEMO LOKAL (shim SQLite) — set SUPABASE_URL di .env untuk mode cloud');
} else {
  console.log(`[fooddrone] MODE: SUPABASE CLOUD (${process.env.SUPABASE_URL})`);
  if (!process.env.SUPABASE_ANON_KEY && !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    console.warn('[fooddrone] ⚠ SUPABASE_ANON_KEY belum di-set — login akan gagal');
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn('[fooddrone] ⚠ SUPABASE_SERVICE_ROLE_KEY belum di-set — mutasi server (order/status/menu) akan tertahan RLS');
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    console.warn('[fooddrone] ⚠ NEXT_PUBLIC_SUPABASE_URL belum di-set — realtime di browser tidak akan nyambung');
  }
}

// ---- start next dev (mewarisi process.env yang sudah termasuk isi .env) ----
const nextBin = path.join(root, 'node_modules', '.bin', 'next');
const next = spawn(nextBin, ['dev', '-p', String(NEXT_PORT), '-H', '127.0.0.1'], {
  cwd: root,
  env: {
    ...process.env,
    ...(useShim
      ? {
          // env untuk app: shim diakses same-origin lewat front server
          SUPABASE_URL: `http://127.0.0.1:${PORT}/supabase/`,
          SUPABASE_ANON_KEY: 'local-anon-key',
          SUPABASE_SERVICE_ROLE_KEY: 'local-anon-key',
          NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PORT}/supabase/`,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-anon-key',
          // path absolut DB untuk sim-engine
          FOODDRONE_DB_PATH: DB_PATH,
        }
      : {}),
  },
  stdio: ['ignore', 'inherit', 'inherit'],
});

// ---- proxy helpers ----
function proxy(req, res) {
  const headers = { ...req.headers, host: `127.0.0.1:${NEXT_PORT}` };
  const preq = httpRequest(
    { hostname: '127.0.0.1', port: NEXT_PORT, path: req.url, method: req.method, headers },
    (pres) => {
      res.writeHead(pres.statusCode, pres.headers);
      pres.pipe(res);
    }
  );
  preq.on('error', (err) => {
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(`Bad gateway ke next dev: ${err.message}`);
  });
  req.pipe(preq);
}

function shimProxy(req, res) {
  const headers = { ...req.headers };
  delete headers.host;
  const preq = httpRequest(
    { hostname: '127.0.0.1', port: SHIM_PORT, path: req.url, method: req.method, headers },
    (pres) => {
      res.writeHead(pres.statusCode, pres.headers);
      pres.pipe(res);
    }
  );
  preq.on('error', (err) => {
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(`Shim gateway error: ${err.message}`);
  });
  req.pipe(preq);
}

function proxyUpgrade(socket, target, req, head) {
  const u = new URL(target);
  const preq = httpRequest({
    hostname: u.hostname,
    port: u.port,
    path: u.pathname + u.search,
    method: 'GET',
    headers: { ...req.headers, host: `${u.hostname}:${u.port}` },
  });
  preq.on('upgrade', (pres, psock, phead) => {
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        Object.entries(pres.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') +
        '\r\n\r\n'
    );
    if (phead?.length) socket.write(phead);
    if (head?.length) psock.write(head);
    psock.pipe(socket);
    socket.pipe(psock);
    const kill = () => {
      try { socket.destroy(); psock.destroy(); } catch {}
    };
    psock.on('error', kill);
    socket.on('error', kill);
    psock.on('close', kill);
    socket.on('close', kill);
  });
  preq.on('response', (pres) => {
    socket.write(`HTTP/1.1 ${pres.statusCode} refused\r\n\r\n`);
    socket.destroy();
  });
  preq.on('error', () => socket.destroy());
  preq.end();
}

const server = createServer((req, res) => {
  if (useShim && req.url.startsWith('/supabase/')) {
    req.url = req.url.replace(/^\/supabase/, '');
    shimProxy(req, res);
    return;
  }
  proxy(req, res);
});

// websocket: /supabase/realtime/* → shim, sisanya → Next (HMR)
server.on('upgrade', (req, socket, head) => {
  if (useShim && req.url && req.url.split('?')[0].replace(/^\/supabase/, '').startsWith('/realtime')) {
    req.url = req.url.replace(/^\/supabase/, '');
    shim.realtime.handleUpgrade(req, socket, head);
  } else {
    proxyUpgrade(socket, `ws://127.0.0.1:${NEXT_PORT}${req.url}`, req, head);
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[fooddrone] front server on http://0.0.0.0:${PORT}`);
});

process.on('SIGTERM', () => { try { next.kill(); } catch {} process.exit(0); });
process.on('SIGINT', () => { try { next.kill(); } catch {} process.exit(0); });
