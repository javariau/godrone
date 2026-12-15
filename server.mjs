// FoodDrone front server (port 3000).
// - Proxies everything to `next dev` on 127.0.0.1:3001 (same-origin, single port).
// - When SUPABASE_URL is NOT set, starts the local Supabase-compatible shim on
//   127.0.0.1:54321 and exposes it under /supabase/* so the app has a working
//   backend (auth + REST + realtime) for the demo. With real Supabase env vars,
//   the shim stays off and the app talks to the cloud directly.
import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { startShim } from './lib/supabase-local/server.mjs';

const PORT = Number(process.env.PORT || 3000);
const NEXT_PORT = 3001;
const SHIM_PORT = 54321;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname));

// WebSocket upgrade handling (realtime shim + Next HMR websocket)
const useShim = !process.env.SUPABASE_URL || process.env.FOODDRONE_FORCE_SHIM === '1';
let shim = null;
if (useShim) {
  shim = await startShim({
    port: SHIM_PORT,
    dbPath: path.join(root, 'data', 'fooddrone-local.db'),
  });
  globalThis.__FOODDRONE_SHIM_DB__ = shim.store.db; // sim-engine Next.js membaca DB yang sama
  console.log(`[shim] local Supabase-compatible backend on 127.0.0.1:${SHIM_PORT}`);
}

// start next dev
const nextBin = path.join(root, 'node_modules', '.bin', 'next');
const next = spawn(nextBin, ['dev', '-p', String(NEXT_PORT), '-H', '127.0.0.1'], {
  cwd: root,
  env: {
    ...process.env,
    // App-side Supabase config pointing at the shim via same-origin path
    ...(useShim
      ? {
          SUPABASE_URL: `http://127.0.0.1:${PORT}/supabase`,
          SUPABASE_ANON_KEY: 'local-anon-key',
          NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PORT}/supabase`,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'local-anon-key',
        }
      : {}),
  },
  stdio: ['ignore', 'inherit', 'inherit'],
});

function proxy(req, res) {
  const target = new URL(req.url, `http://127.0.0.1:${NEXT_PORT}`);
  const headers = { ...req.headers };
  delete headers.host;
  headers.host = `127.0.0.1:${NEXT_PORT}`;
  const preq = httpRequest(
    { hostname: '127.0.0.1', port: NEXT_PORT, path: req.url, method: req.method, headers },
    (pres) => {
      res.writeHead(pres.statusCode, pres.headers);
      pres.pipe(res);
    }
  );
  preq.on('error', (err) => {
    res.writeHead(502, { 'content-type': 'text/plain' });
    res.end(`Bad gateway to next dev: ${err.message}`);
  });
  req.pipe(preq);
}

const server = createServer((req, res) => {
  if (useShim && req.url.startsWith('/supabase/')) {
    req.url = req.url.replace(/^\/supabase/, '');
    shimProxy(req, res);
    return;
  }
  proxy(req, res);
});

// route websocket upgrades: /supabase/realtime/* to shim, rest to Next (HMR)
server.on('upgrade', (req, socket, head) => {
  if (useShim && req.url && req.url.split('?')[0].replace(/^\/supabase/, '').startsWith('/realtime')) {
    req.url = req.url.replace(/^\/supabase/, '');
    shim.realtime.handleUpgrade(req, socket, head);
  } else {
    proxyUpgrade(socket, `ws://127.0.0.1:${NEXT_PORT}${req.url}`, req, head);
  }
});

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
      `HTTP/1.1 101 Switching Protocols\r\n` +
      Object.entries(pres.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'
    );
    if (phead?.length) socket.write(phead);
    if (head?.length) psock.write(head);
    psock.pipe(socket);
    socket.pipe(psock);
    const kill = () => { try { socket.destroy(); psock.destroy(); } catch {} };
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

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[fooddrone] front server on http://0.0.0.0:${PORT}`);
});

// graceful shutdown: kill next dev with the process group
process.on('SIGTERM', () => { try { next.kill(); } catch {} process.exit(0); });
process.on('SIGINT', () => { try { next.kill(); } catch {} process.exit(0); });
