// Supabase-local shim: Realtime WebSocket (Phoenix protocol, subset).
// Compatible with @supabase/realtime-js v2:
// - WS path: /realtime/v1/websocket (client appends /websocket + ?apikey=..&vsn=1.0.0)
// - join reply: phx_reply with {status:'ok', response:{postgres_changes:[{id,event,schema,table}]}}
// - postgres_changes push: {topic, event:'postgres_changes', payload:{ids, data:{schema,table,commit_timestamp,type,columns,record,old_record}}}
// The transform in RealtimeChannel._updateFilterTransform requires 'ids' in payload
// and reads payload.data.{columns,record,old_record,type}. Column types must be
// postgres type names; unknown types pass through unchanged (noop).
import { WebSocketServer } from 'ws';
import { TABLES } from './store.mjs';

const HEARTBEAT_MS = 15000;
// postgres column types per table column for realtime payload conversion.
// int8/float8 get converted to numbers by the client; text/jsonb pass through.
const NUMERIC_TYPES = new Set(['int2', 'int4', 'int8', 'float4', 'float8', 'numeric']);

const COLUMN_TYPES = {
  fleet_drones: {
    id: 'text', code: 'text', status: 'text', lat: 'float8', lng: 'float8',
    battery: 'int4', home_lat: 'float8', home_lng: 'float8',
    task_transaction_id: 'text', updated_at: 'text', created_at: 'text',
  },
  transactions: {
    id: 'text', code: 'text', user_id: 'text', merchant_id: 'text', drone_id: 'text',
    status: 'text', subtotal: 'int8', delivery_fee: 'int8', total: 'int8',
    payment_method: 'text', payment_status: 'text',
    destination_lat: 'float8', destination_lng: 'float8', address: 'text', note: 'text',
    placed_at: 'text', preparing_at: 'text', ready_at: 'text', pickup_at: 'text',
    delivering_at: 'text', delivered_at: 'text', cancelled_at: 'text', cancel_reason: 'text',
    created_at: 'text',
  },
};

export function attachRealtime(httpServer, deps) {
  const { db } = deps;
  const wss = new WebSocketServer({ noServer: true });

  // table -> Set of subscriptions
  const subs = new Map(); // table -> Set<{ws, topic, bindId, event}>

  let bindIdCounter = 0;

  wss.on('connection', (ws) => {
    let alive = true;
    ws.on('pong', () => { alive = true; });
    const hb = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      try { ws.ping(); } catch {}
    }, HEARTBEAT_MS);
    ws.on('close', () => {
      clearInterval(hb);
      for (const set of subs.values()) {
        for (const s of [...set]) if (s.ws === ws) set.delete(s);
      }
    });

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      // pesan masup bisa object (vsn 1.0) atau array [join_ref, ref, topic, event, payload] (vsn 2.0)
      let joinRef = null;
      if (Array.isArray(msg)) {
        [joinRef, msg,] = [msg[0], { ref: msg[1], topic: msg[2], event: msg[3], payload: msg[4] }];
      }
      const { topic, event, payload, ref } = msg;

      if (event === 'heartbeat') {
        send(ws, joinRef, { topic, event: 'phx_reply', ref, payload: { status: 'ok', response: { type: 'heartbeat' } } });
        return;
      }
      if (event === 'phx_join') {
        const changes = payload?.config?.postgres_changes || [];
        const bindInfos = [];
        for (const c of changes) {
          if (!TABLES.includes(c.table)) continue;
          const bindId = ++bindIdCounter;
          const entry = { ws, topic, joinRef, bindId, event: c.event || 'UPDATE', table: c.table };
          if (!subs.has(c.table)) subs.set(c.table, new Set());
          subs.get(c.table).add(entry);
          bindInfos.push({ id: bindId, event: entry.event, schema: c.schema || 'public', table: c.table });
        }
        send(ws, joinRef, {
          topic, event: 'phx_reply', ref,
          payload: { status: 'ok', response: bindInfos.length ? { postgres_changes: bindInfos } : {} },
        });
        return;
      }
      if (event === 'phx_leave') {
        send(ws, joinRef, { topic, event: 'phx_reply', ref, payload: { status: 'ok', response: {} } });
        for (const set of subs.values()) {
          for (const s of [...set]) if (s.ws === ws && s.topic === topic) set.delete(s);
        }
        return;
      }
      // access_token push dan lainnya: ack
      send(ws, joinRef, { topic, event: 'phx_reply', ref, payload: { status: 'ok', response: {} } });
    });
  });

  // Convert a sqlite row into the realtime payload format.
  function rowToPayload(table, row, eventType) {
    const types = COLUMN_TYPES[table] || {};
    const columns = [];
    const record = {};
    for (const [k, v] of Object.entries(row)) {
      const type = types[k] || (typeof v === 'number' ? 'float8' : 'text');
      columns.push({ name: k, type });
      // numeric strings must arrive as strings; client converts per type
      record[k] = NUMERIC_TYPES.has(type) ? (v === null ? null : Number(v)) : v === null ? null : String(v);
    }
    return {
      schema: 'public',
      table,
      commit_timestamp: new Date().toISOString(),
      eventType, // kept for debugging; client reads `type` below
      type: eventType,
      columns,
      record,
      old_record: {},
    };
  }

  const notify = (table, eventType, row) => {
    if (!TABLES.includes(table)) return;
    const data = rowToPayload(table, row, eventType);
    const ids = [...(subs.get(table) || [])].filter((s) => s.event === eventType || s.event === '*').map((s) => s.bindId);
    if (!ids.length) return;
    for (const s of subs.get(table) || []) {
      if (s.event !== eventType && s.event !== '*') continue;
      send(s.ws, s.joinRef, {
        topic: s.topic,
        event: 'postgres_changes',
        payload: { ids: [s.bindId], data },
      });
    }
  };

  // Poll tracked tables for changes made outside the REST layer (sim engine writes
  // directly to sqlite). Diff by row and push UPDATE events.
  const POLL_MS = 1200;
  const TRACKED = ['fleet_drones', 'transactions'];
  const snapshot = new Map();
  setInterval(() => {
    for (const table of TRACKED) {
      let rows;
      try {
        rows = db.prepare(`SELECT * FROM ${table} ORDER BY id`).all();
      } catch { continue; }
      const prev = snapshot.get(table);
      const prevMap = prev ? new Map(prev.map((r) => [r.id, r])) : null;
      if (prevMap) {
        for (const row of rows) {
          const old = prevMap.get(row.id);
          if (!old || JSON.stringify(old) !== JSON.stringify(row)) notify(table, 'UPDATE', row);
        }
      }
      snapshot.set(table, rows.map((r) => ({ ...r })));
    }
  }, POLL_MS);

  return {
    wss,
    notify,
    handleUpgrade(req, socket, head) {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    },
  };
}

function send(ws, joinRef, msg) {
  try {
    if (ws.readyState !== 1) return;
    // vsn 2.0 (browser supabase-js) expects array [join_ref, ref, topic, event, payload]
    ws.send(JSON.stringify([joinRef ?? null, msg.ref ?? null, msg.topic, msg.event, msg.payload]));
  } catch {}
}
