// FoodDrone — drone simulation engine (server-side).
// Invariant: SEMUA transisi state transaction/drone dimiliki server (engine ini);
// client hanya mengirim intent (place order, set preparing/ready).
//
// State machine transactions: placed → preparing → ready → pickup → delivering → delivered (+ cancelled)
//   - mitra hanya boleh set preparing/ready (divalidasi di API route)
//   - transisi lain (assign drone, pickup, delivering, delivered, return-to-base) di sini.
// Drone: idle → to_pickup → to_destination → returning → idle
//
// Dual backend:
//  - SHIM (demo lokal): akses node:sqlite langsung (file yang sama dengan shim) — cepat.
//  - SUPABASE (cloud): mutasi via supabase-js SERVICE_ROLE — sama dengan skema cloud.
import { getServiceClient } from '@/lib/supabase-server';

const TICK_MS = 2000;          // engine tick
const DRONE_SPEED = 0.00045;   // derajat/tick (~50m/menit — cukup untuk demo kampus)
const RHO_ARRIVE = 0.0002;     // radius "sampai" (derajat, ~22 m)
const BATTERY_DRAIN_PER_TICK = 0.06;
const BATTERY_RECHARGE_PER_TICK = 0.5;

type Row = Record<string, any>;
type Db = {
  select(table: string, where?: string, params?: unknown[]): Promise<Row[]>;
  selectOne(table: string, id: string): Promise<Row | null>;
  update(table: string, id: string, sets: Record<string, unknown>): Promise<void>;
};

// ---- backend shim: sqlite langsung (process Next membuka file DB yang sama) ----
type ShimDb = {
  prepare: (sql: string) => { get: (...a: unknown[]) => any; all: (...a: unknown[]) => any[]; run: (...a: unknown[]) => unknown };
};
function shimDb(): ShimDb | null {
  return (globalThis as any).__FOODDRONE_SHIM_DB__ || null;
}

// dipanggil instrumentation.ts (mode shim) dengan process.getBuiltinModule —
// menghindari import node:sqlite yang ditolak bundler Edge Runtime.
export function bindShimDb(db: unknown) {
  (globalThis as any).__FOODDRONE_SHIM_DB__ = db;
}

const shimBackend: Db = {
  async select(table, where = '', params = []) {
    const db = shimDb();
    if (!db) return [];
    return db.prepare(`SELECT * FROM ${table} ${where}`).all(...params);
  },
  async selectOne(table, id) {
    const db = shimDb();
    if (!db) return null;
    return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id) ?? null;
  },
  async update(table, id, sets) {
    const db = shimDb();
    if (!db) return;
    const cols = Object.keys(sets);
    if (!cols.length) return;
    const vals = cols.map((c) => sets[c]);
    db.prepare(`UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(',')} WHERE id = ?`).run(...vals, id);
  },
};

// ---- backend supabase: REST via service key ----
const supabaseBackend: Db = {
  async select(table, where = '', params = []) {
    const sb = getServiceClient();
    // where dibangun terbatas oleh pemanggil; untuk kebutuhan engine cukup bentuk sederhana
    let q = sb.from(table).select('*');
    const cond = where.replace(/^WHERE\s+/i, '').match(/^([a-z_]+)\s*=\s*(\?|'[^']*')$/i);
    if (cond) {
      if (cond[2] === '?') {
        q = q.eq(cond[1], params[0]);
      } else {
        q = q.eq(cond[1], cond[2].slice(1, -1));
      }
    } else if (where) {
      const inMatch = where.match(/WHERE\s+([a-z_]+)\s+IN\s*\((\?[^\)]*)\)/i);
      if (inMatch) {
        const n = (inMatch[2].match(/\?/g) || []).length;
        q = q.in(inMatch[1], params.slice(0, n));
      }
    }
    const { data, error } = await q;
    if (error) throw new Error(`sim select ${table}: ${error.message}`);
    return (data || []) as Row[];
  },
  async selectOne(table, id) {
    const sb = getServiceClient();
    const { data, error } = await sb.from(table).select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(`sim selectOne ${table}: ${error.message}`);
    return (data as Row) ?? null;
  },
  async update(table, id, sets) {
    const sb = getServiceClient();
    const { error } = await sb.from(table).update(sets).eq('id', id);
    if (error) throw new Error(`sim update ${table}: ${error.message}`);
  },
};

function db(): Db {
  return shimDb() ? shimBackend : supabaseBackend;
}

// ---- geometri ----
function dist(aLat: number, aLng: number, bLat: number, bLng: number) {
  return Math.hypot(aLat - bLat, aLng - bLng);
}
function moveToward(lat: number, lng: number, tLat: number, tLng: number) {
  const d = dist(lat, lng, tLat, tLng);
  if (d <= Math.min(DRONE_SPEED, RHO_ARRIVE)) return { lat: tLat, lng: tLng, arrived: true };
  return { lat: lat + ((tLat - lat) / d) * DRONE_SPEED, lng: lng + ((tLng - lng) / d) * DRONE_SPEED, arrived: false };
}
const nowIso = () => new Date().toISOString();

// ---- engine ----
let lastTickAt = 0;
let ticking = false;

export async function tick(force = false) {
  if (ticking) return;
  if (!force && Date.now() - lastTickAt < TICK_MS - 50) return; // throttle
  ticking = true;
  lastTickAt = Date.now();
  try {
    await assignDronesForReady();
    const flying = await db().select('fleet_drones', `WHERE status IN ('to_pickup','to_destination','returning')`);
    for (const drone of flying) await moveDrone(drone);
    const idle = await db().select('fleet_drones', `WHERE status = 'idle' AND battery < 100`);
    for (const drone of idle) {
      const nextBat = Math.min(100, Number(drone.battery) + BATTERY_RECHARGE_PER_TICK);
      if (nextBat !== Number(drone.battery)) {
        await db().update('fleet_drones', drone.id, { battery: nextBat, updated_at: nowIso() });
      }
    }
  } catch (err: any) {
    console.error('[sim] tick error:', err?.message || err);
  } finally {
    ticking = false;
  }
}

async function assignDronesForReady() {
  const readyTxns = await db().select('transactions', `WHERE status = 'ready'`);
  for (const txn of readyTxns) {
    if (txn.drone_id) continue;
    const drones = await db().select('fleet_drones', `WHERE status = 'idle'`);
    const candidates = drones.filter((d) => Number(d.battery) >= 25).sort((a, b) => b.battery - a.battery);
    const drone = candidates[0];
    if (!drone) continue; // armada sibuk → coba lagi tick berikutnya
    const now = nowIso();
    await db().update('fleet_drones', drone.id, { status: 'to_pickup', task_transaction_id: txn.id, updated_at: now });
    await db().update('transactions', txn.id, { drone_id: drone.id, status: 'pickup', pickup_at: now });
  }
}

async function moveDrone(drone: Row) {
  const now = nowIso();
  const txn = drone.task_transaction_id ? await db().selectOne('transactions', drone.task_transaction_id) : null;

  if (drone.status === 'to_pickup') {
    if (!txn || txn.status === 'cancelled') return abortTask(drone, txn);
    const merchant = await db().selectOne('merchants', txn.merchant_id);
    if (!merchant) return;
    const step = moveToward(Number(drone.lat), Number(drone.lng), Number(merchant.lat), Number(merchant.lng));
    const nextBat = Math.max(0, Number(drone.battery) - BATTERY_DRAIN_PER_TICK);
    if (!step.arrived) {
      await db().update('fleet_drones', drone.id, { lat: step.lat, lng: step.lng, battery: nextBat, updated_at: now });
      return;
    }
    // sampai di resto: angkat pesanan bila sudah ready, kalau belum standby di resto
    if (txn.status === 'ready' || txn.status === 'pickup') {
      await db().update('fleet_drones', drone.id, { status: 'to_destination', updated_at: now });
      await db().update('transactions', txn.id, { status: 'delivering', delivering_at: now });
      return;
    }
    // masakan belum siap: standby (tidak menulis posisi ulang)
    if (nextBat !== Number(drone.battery)) {
      await db().update('fleet_drones', drone.id, { battery: nextBat, updated_at: now });
    }
    return;
  }

  if (drone.status === 'to_destination') {
    if (!txn || txn.status === 'cancelled') return abortTask(drone, txn);
    if (txn.status !== 'delivering') {
      // pesanan belum diangkat (drone recall / kasus aneh) — kembali ke to_pickup flow
      if (txn.status === 'ready' || txn.status === 'pickup') {
        await db().update('fleet_drones', drone.id, { status: 'to_pickup', updated_at: now });
      }
      return;
    }
    const step = moveToward(Number(drone.lat), Number(drone.lng), Number(txn.destination_lat), Number(txn.destination_lng));
    const nextBat = Math.max(0, Number(drone.battery) - BATTERY_DRAIN_PER_TICK);
    if (!step.arrived) {
      await db().update('fleet_drones', drone.id, { lat: step.lat, lng: step.lng, battery: nextBat, updated_at: now });
      return;
    }
    await db().update('transactions', txn.id, { status: 'delivered', delivered_at: now });
    await db().update('fleet_drones', drone.id, { status: 'returning', task_transaction_id: null, updated_at: now });
    return;
  }

  if (drone.status === 'returning') {
    const step = moveToward(Number(drone.lat), Number(drone.lng), Number(drone.home_lat), Number(drone.home_lng));
    const nextBat = Math.max(0, Number(drone.battery) - BATTERY_DRAIN_PER_TICK);
    if (!step.arrived) {
      await db().update('fleet_drones', drone.id, { lat: step.lat, lng: step.lng, battery: nextBat, updated_at: now });
      return;
    }
    await db().update('fleet_drones', drone.id, { status: 'idle', updated_at: now });
    return;
  }
}

async function abortTask(drone: Row, txn: Row | null) {
  const now = nowIso();
  await db().update('fleet_drones', drone.id, { status: 'returning', task_transaction_id: null, updated_at: now });
  if (txn && txn.status !== 'delivered' && txn.drone_id === drone.id) {
    await db().update('transactions', txn.id, { drone_id: null });
  }
}

// ---- lifecycle ----
export function startEngine() {
  const g = globalThis as any;
  if (g.__FOODDRONE_ENGINE__) return;
  g.__FOODDRONE_ENGINE__ = true;
  const timer = setInterval(() => {
    tick().catch(() => {});
  }, TICK_MS);
  // jangan menahan proses keluar
  if (typeof timer === 'object' && 'unref' in timer) timer.unref();
  console.log(`[sim] drone engine started (tick ${TICK_MS}ms, backend: ${shimDb() ? 'shim-sqlite' : 'supabase'})`);
  tick().catch(() => {});
}
