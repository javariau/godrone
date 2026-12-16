// Seed data demo lokal FoodDrone — reset manual.
// Jalankan: node scripts/seed-local.mjs
// (server.mjs juga auto-seed saat DB shim kosong, pakai modul yang sama)
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../lib/supabase-local/store.mjs';
import { seed } from '../lib/supabase-local/seed.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = process.env.SEED_DB || path.join(root, 'data', 'fooddrone-local.db');
mkdirSync(path.dirname(dbPath), { recursive: true });

const { db } = createStore(dbPath); // pastikan skema ada
const { accounts } = seed(db);

console.log('Seed selesai:');
for (const [role, email, pass] of accounts) {
  console.log(`  ${role.padEnd(9)}: ${email} / ${pass}`);
}
console.log(`  DB: ${dbPath}`);
