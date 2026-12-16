// Local Supabase-compatible shim — SQLite backing store.
// Mirrors the cloud schema in supabase/schema.sql (same tables, same columns).
import { DatabaseSync } from 'node:sqlite';
import { randomUUID, scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export const TABLES = [
  'users', 'merchants', 'merchant_users', 'menu_items',
  'transactions', 'transaction_items', 'fleet_drones', 'super_admins',
];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS auth_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  app_metadata TEXT NOT NULL DEFAULT '{}',
  user_metadata TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  refresh_token TEXT NOT NULL UNIQUE,
  access_expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT,
  phone TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS super_admins (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS merchants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  address TEXT,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  emoji TEXT DEFAULT '🍽️',
  is_active BOOLEAN NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS merchant_users (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  created_at TEXT NOT NULL,
  UNIQUE (merchant_id, user_id)
);
CREATE TABLE IF NOT EXISTS menu_items (
  id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  price INTEGER NOT NULL,
  category TEXT,
  emoji TEXT DEFAULT '🍛',
  is_available BOOLEAN NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  user_id TEXT NOT NULL,
  merchant_id TEXT NOT NULL,
  drone_id TEXT,
  status TEXT NOT NULL DEFAULT 'placed',
  subtotal INTEGER NOT NULL DEFAULT 0,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'simulated',
  payment_status TEXT NOT NULL DEFAULT 'paid',
  destination_lat REAL NOT NULL,
  destination_lng REAL NOT NULL,
  address TEXT,
  note TEXT,
  placed_at TEXT,
  preparing_at TEXT,
  ready_at TEXT,
  pickup_at TEXT,
  delivering_at TEXT,
  delivered_at TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transaction_items (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL,
  menu_item_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  subtotal INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS fleet_drones (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'idle',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  battery INTEGER NOT NULL DEFAULT 100,
  home_lat REAL NOT NULL,
  home_lng REAL NOT NULL,
  task_transaction_id TEXT,
  updated_at TEXT,
  created_at TEXT NOT NULL
);
`;

export function createStore(dbPath) {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  return {
    db,
    tableInfo: memoTableInfo(db),
  };
}

function memoTableInfo(db) {
  const cache = new Map();
  return (table) => {
    if (cache.has(table)) return cache.get(table);
    if (!TABLES.includes(table)) return null;
    const rows = db.prepare(`PRAGMA table_info(${table})`).all();
    const info = {
      columns: rows.map((r) => r.name),
      colTypes: Object.fromEntries(rows.map((r) => [r.name, (r.type || 'TEXT').toUpperCase()])),
      pk: rows.filter((r) => r.pk > 0).map((r) => r.name),
    };
    cache.set(table, info);
    return info;
  };
}

// ---- auth helpers ----
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export const nowIso = () => new Date().toISOString();
export const uuid = () => randomUUID();

export function createAuthUser(db, { email, password, role, fullName }) {
  const id = uuid();
  db.prepare(
    'INSERT INTO auth_users (id, email, password_hash, app_metadata, user_metadata, created_at) VALUES (?,?,?,?,?,?)'
  ).run(id, email.toLowerCase(), hashPassword(password), JSON.stringify({ role, provider: 'email' }), JSON.stringify({ full_name: fullName || '' }), nowIso());
  return id;
}
