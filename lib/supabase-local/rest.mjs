// Supabase-local shim: PostgREST-compatible REST endpoints.
// Supports: GET /rest/v1/:table?select=&col=eq.X&order=&limit= (&single via Accept)
//           POST /rest/v1/:table (insert, Prefer: return=representation)
//           PATCH /rest/v1/:table?id=eq.X
// NOTE: no row-level security here. The browser only uses the anon key for reads;
// all writes go through the app's API routes (which hold the service role).
import { TABLES } from './store.mjs';
import { nowIso, uuid } from './store.mjs';

export function handleRest(ctx) {
  const { method, path } = ctx;
  const rest = path.match(/^\/(v1\/)?rest\/v1\/([a-z_]+)$/);
  if (!rest) return json({ msg: `rest route not found: ${path}` }, 404);
  const table = rest[2];
  const info = ctx.tableInfo(table);
  if (!info) return json({ message: `relation "${table}" does not exist`, code: '42P01' }, 404);

  try {
    if (method === 'GET') return handleGet(ctx, table, info);
    if (method === 'POST') return handleInsert(ctx, table, info);
    if (method === 'PATCH') return handlePatch(ctx, table, info);
    if (method === 'DELETE') return handleDelete(ctx, table, info);
    return json({ msg: `method ${method} not supported` }, 405);
  } catch (err) {
    return json({ msg: `rest error: ${err.message}` }, 500);
  }
}

function handleGet({ db, query, headers }, table, info) {
  const { whereSql, params } = buildWhere(query, info);
  let sql = `SELECT * FROM ${table} ${whereSql}`;
  const order = orderClause(query, info);
  if (order) sql += ` ORDER BY ${order}`;
  if (query.limit) {
    const lim = parseInt(String(query.limit).replace(/[^0-9]/g, ''), 10);
    if (Number.isFinite(lim) && lim >= 0) sql += ` LIMIT ${lim}`;
  }
  const rows = db.prepare(sql).all(...params);
  const wantsSingle =
    'single' in query ||
    String(headers.accept || '').includes('vnd.pgrst.object+json') ||
    String(headers.accept || '').includes('application/json+object');
  if (wantsSingle) {
    if (rows.length === 0) {
      return json({ code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null }, 406);
    }
    return { status: 200, body: rows[0], object: true };
  }
  return json(rows, 200);
}

function handleInsert({ db, body, headers }, table, info) {
  const rows = Array.isArray(body) ? body : [body];
  const out = [];
  const insertOne = (row) => {
    const cols = [];
    const vals = [];
    for (const [k, v] of Object.entries(row || {})) {
      if (!info.columns.includes(k)) continue;
      cols.push(k);
      vals.push(coerce(v, info.colTypes[k]));
    }
    let newId = row?.id || null;
    if (!newId && info.columns.includes('id')) {
      newId = uuid();
      cols.unshift('id');
      vals.unshift(newId);
    }
    if (info.columns.includes('created_at') && !cols.includes('created_at')) {
      cols.push('created_at');
      vals.push(nowIso());
    }
    const ph = cols.map(() => '?').join(',');
    db.prepare(`INSERT INTO ${table} (${cols.join(',')}) VALUES (${ph})`).run(...vals);
    return newId ? db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(newId) : null;
  };
  for (const r of rows) out.push(insertOne(r));
  if (String(headers.prefer || '').includes('return=representation')) {
    const wantsSingle = String(headers.accept || '').includes('vnd.pgrst.object+json');
    if (wantsSingle) {
      if (out.length === 0) return json({ code: 'PGRST116', message: 'No rows found' }, 406);
      return { status: 201, body: out[0], object: true };
    }
    return json(out, 201);
  }
  return json(null, 201);
}

function handlePatch({ db, body, query }, table, info) {
  const { whereSql, params } = buildWhere(query, info);
  if (!whereSql) return json({ msg: 'PATCH requires at least one filter' }, 400);
  const sets = [];
  const vals = [];
  for (const [k, v] of Object.entries(body || {})) {
    if (!info.columns.includes(k)) continue;
    sets.push(`${k} = ?`);
    vals.push(coerce(v, info.colTypes[k]));
  }
  if (!sets.length) return json({ msg: 'PATCH with no valid columns' }, 400);
  if (info.columns.includes('updated_at') && !sets.some((s) => s.startsWith('updated_at ='))) {
    sets.push('updated_at = ?');
    vals.push(nowIso());
  }
  const affected = db.prepare(`SELECT id FROM ${table} ${whereSql}`).all(...params).map((r) => r.id);
  if (affected.length) {
    const ph = affected.map(() => '?').join(',');
    db.prepare(`UPDATE ${table} SET ${sets.join(',')} WHERE id IN (${ph})`).run(...vals, ...affected);
  }
  return json(null, 204);
}

// ---- helpers ----
function handleDelete({ db, query }, table, info) {
  const { whereSql, params } = buildWhere(query, info);
  if (!whereSql) return json({ msg: 'DELETE requires at least one filter' }, 400);
  db.prepare(`DELETE FROM ${table} ${whereSql}`).run(...params);
  return json(null, 204);
}

function coerce(v, type) {
  if (v === null || v === undefined) return null;
  if (type === 'BOOLEAN') return v === true || v === 1 || v === 'true' ? 1 : 0;
  if (type === 'REAL' || type === 'INTEGER') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return String(v);
}

function orderClause(query, info) {
  const raw = query.order;
  if (!raw) return '';
  return String(raw)
    .split(',')
    .map((part) => {
      const [col, dir] = part.trim().split('.');
      if (!info.columns.includes(col)) return null;
      const d = (dir || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
      return `${col} ${d}`;
    })
    .filter(Boolean)
    .join(', ');
}

function buildWhere(query, info) {
  const params = [];
  const clauses = [];
  for (const [col, rawValue] of Object.entries(query)) {
    if (!info.columns.includes(col)) continue;
    // PostgREST: ?col=eq.value | neq.value | gt.value | gte.value | lt.value |
    // lte.value | in.(v1,v2) | is.null
    const m = String(rawValue).match(/^(eq|neq|gt|gte|lt|lte|in|is)\.(.*)$/s);
    if (!m) continue;
    const [, op, rest] = m;
    if (op === 'in') {
      const list = rest.replace(/^\(/, '').replace(/\)$/, '')
        .split(',').map((v) => coerce(v, info.colTypes[col]));
      clauses.push(`${col} IN (${list.map(() => '?').join(',')})`);
      params.push(...list);
    } else if (op === 'is') {
      clauses.push(`${col} IS ${String(rest).toUpperCase() === 'NULL' ? 'NULL' : 'NOT NULL'}`);
    } else {
      const sqlOp = { eq: '=', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=' }[op];
      clauses.push(`${col} ${sqlOp} ?`);
      params.push(coerce(rest, info.colTypes[col]));
    }
  }
  return { whereSql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

function json(data, status = 200) {
  return { status, body: data };
}
