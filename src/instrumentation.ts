// Instrumentation Next.js: start drone engine saat server node siap.
// Hanya untuk runtime nodejs (bukan edge) — cek runtime lebih dulu supaya
// bundler tidak mencoba mengemas node:sqlite untuk edge.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startEngine } = await import('@/lib/sim-engine');
  // mode shim: buka DB lokal yang sama dengan front-server (WAL, multi-process aman untuk demo)
  const url = process.env.SUPABASE_URL || '';
  if (!url || url.includes('127.0.0.1')) {
    try {
      const path = await import('node:path');
      const { DatabaseSync } = await import('node:sqlite');
      const dbPath = path.join(process.cwd(), 'data', 'fooddrone-local.db');
      const db = new DatabaseSync(dbPath);
      (globalThis as any).__FOODDRONE_SHIM_DB__ = db;
    } catch (e) {
      console.warn('[sim] tidak bisa membuka DB shim lokal:', (e as Error).message);
    }
  }
  startEngine();
}
