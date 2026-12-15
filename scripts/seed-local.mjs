// Seed data demo FoodDrone (shim lokal).
// 1 resto, 5 menu, 3 drone + 3 akun auth (user/mitra/admin) + relasi.
// Jalankan: node scripts/seed-local.mjs
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, scryptSync, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../lib/supabase-local/store.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = process.env.SEED_DB || path.join(root, 'data', 'fooddrone-local.db');
mkdirSync(path.dirname(dbPath), { recursive: true });
const { db } = createStore(dbPath); // memastikan skema ada

const now = () => new Date().toISOString();
const uuid = () => randomUUID();
function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(pw, salt, 32).toString('hex')}`;
}

// ---- reset data transaksional (idempoten) ----
db.exec(`
DELETE FROM transaction_items;
DELETE FROM transactions;
DELETE FROM fleet_drones;
DELETE FROM menu_items;
DELETE FROM merchant_users;
DELETE FROM merchants;
DELETE FROM super_admins;
DELETE FROM users;
DELETE FROM sessions;
DELETE FROM auth_users;
`);

// ---- akun auth (role di app_metadata.role) ----
function authUser(email, password, role, fullName) {
  const id = uuid();
  db.prepare(
    'INSERT INTO auth_users (id, email, password_hash, app_metadata, user_metadata, created_at) VALUES (?,?,?,?,?,?)'
  ).run(id, email, hashPassword(password), JSON.stringify({ role, provider: 'email' }), JSON.stringify({ full_name: fullName }), now());
  db.prepare('INSERT INTO users (id, full_name, phone, created_at) VALUES (?,?,?,?)').run(id, fullName, null, now());
  return id;
}

const userA = authUser('budi@mail.com', 'user123', 'user', 'Budi Pelanggan');
const mitraA = authUser('resto@mail.com', 'resto123', 'merchant', 'Kantin Sehat UI');
const adminA = authUser('admin@fooddrone.id', 'admin123', 'admin', 'Admin FoodDrone');
db.prepare('INSERT INTO super_admins (id, user_id, created_at) VALUES (?,?,?)').run(uuid(), adminA, now());

// ---- merchant (area kampus UI Depok) ----
const merchantId = uuid();
db.prepare(
  'INSERT INTO merchants (id, name, description, address, lat, lng, emoji, is_active, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
).run(
  merchantId, 'Kantin Sehat UI', 'Masakan rumahan sehat, ramah drone 🛸', 'Jl. Prof. Sudarto, Kampus UI Depok',
  -6.3645, 106.8314, '🍲', 1, now()
);
db.prepare(
  'INSERT INTO merchant_users (id, merchant_id, user_id, role, created_at) VALUES (?,?,?,?,?)'
).run(uuid(), merchantId, mitraA, 'owner', now());

// ---- 5 menu ----
const menus = [
  ['Nasi Ayam Bakar', 'Ayam bakar bumbu rujak + nasi + lalapan', 18000, 'Makanan', '🍗'],
  ['Nasi Goreng Spesial', 'Nasi goreng telur, ayam, dan kerupuk', 15000, 'Makanan', '🍛'],
  ['Mie Godhog Jawa', 'Mie rebus kuah kental khas Jogja', 14000, 'Makanan', '🍜'],
  ['Es Teh Manis Jumbo', 'Es teh manis gelas jumbo 500ml', 5000, 'Minuman', '🥤'],
  ['Pisang Goreng Keju', '5 potong pisang goreng topping keju', 12000, 'Camilan', '🍌'],
];
for (const [name, desc, price, cat, emoji] of menus) {
  db.prepare(
    'INSERT INTO menu_items (id, merchant_id, name, description, price, category, emoji, is_available, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  ).run(uuid(), merchantId, name, desc, price, cat, emoji, 1, now());
}

// ---- 3 drone base area kampus ----
const drones = [
  ['DR-01', -6.3600, 106.8270],
  ['DR-02', -6.3680, 106.8380],
  ['DR-03', -6.3570, 106.8420],
];
for (const [code, lat, lng] of drones) {
  db.prepare(
    `INSERT INTO fleet_drones (id, code, status, lat, lng, battery, home_lat, home_lng, task_transaction_id, updated_at, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`
  ).run(uuid(), code, 'idle', lat, lng, 100, lat, lng, null, now(), now());
}

console.log('Seed selesai:');
console.log('  Pelanggan : budi@mail.com / user123');
console.log('  Mitra     : resto@mail.com / resto123');
console.log('  Admin     : admin@fooddrone.id / admin123');
console.log(`  DB: ${dbPath}`);
