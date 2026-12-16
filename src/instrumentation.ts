// Instrumentation Next.js: start drone engine saat server Node siap.
// PENTING: jangan import 'node:path' / 'node:sqlite' di file ini (bahkan dinamis) —
// instrumentation.ts juga di-bundle untuk Edge Runtime dan bundler akan menolak
// module Node. Gunakan process.getBuiltinModule() yang tidak terdeteksi bundler.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;

  const { startEngine, bindShimDb } = await import('@/lib/sim-engine');
  const getBuiltin = (process as any).getBuiltinModule?.bind(process);

  // mode shim: buka DB lokal yang sama dengan front-server (WAL, multi-process).
  // Path DB di-inject server.mjs via FOODDRONE_DB_PATH (bukan cwd, agar aman
  // dari perbedaan working directory).
  const url = process.env.SUPABASE_URL || '';
  const dbPath = process.env.FOODDRONE_DB_PATH || '';
  if ((!url || url.includes('127.0.0.1')) && dbPath && getBuiltin) {
    try {
      const sqlite = getBuiltin('node:sqlite');
      const db = new sqlite.DatabaseSync(dbPath);
      bindShimDb(db);
    } catch (e) {
      console.warn('[sim] tidak bisa membuka DB shim lokal:', (e as Error).message);
    }
  }
  startEngine();
}
