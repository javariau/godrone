// E2E test FoodDrone (shim lokal) — jalankan saat server sudah jalan di :3000.
// Alur: login user → katalog → order → mitra preparing → ready → tunggu drone
// → delivering → delivered + verifikasi state machine menolak transisi ilegal.
const BASE = 'http://127.0.0.1:3000';

async function api(path, opts = {}) {
  const res = await fetch(BASE + path, opts);
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data, cookies: res.headers.getSetCookie ? res.headers.getSetCookie() : [] };
}

function cookieOf(jar) {
  return jar.map((c) => c.split(';')[0]).join('; ');
}

function assert(cond, msg) {
  if (!cond) {
    console.error('FAIL:', msg);
    process.exit(1);
  }
  console.log('ok  -', msg);
}

async function login(email, password) {
  const r = await api('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert(r.status === 200 && r.data.ok, `login ${email} (role ${r.data.role})`);
  return cookieOf(r.cookies);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // 1. login semua role
  const user = await login('budi@mail.com', 'user123');
  const mitra = await login('resto@mail.com', 'resto123');
  const admin = await login('admin@fooddrone.id', 'admin123');

  // 2. katalog
  const cat = await api('/api/catalog', { headers: { cookie: user } });
  assert(cat.status === 200 && cat.data.menu?.length === 5, 'katalog: 5 menu dimuat');
  const menu = cat.data.menu;

  // 3. order dengan pin peta
  const order = await api('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: user },
    body: JSON.stringify({
      merchant_id: cat.data.merchant.id,
      items: [
        { menu_item_id: menu[0].id, qty: 2 },
        { menu_item_id: menu[3].id, qty: 1 },
      ],
      destination_lat: -6.3606,
      destination_lng: 106.8283,
      address: 'Depan Gedung Balai Sidang UI',
    }),
  });
  assert(order.status === 200 && order.data.transaction?.status === 'placed', 'order dibuat, status placed');
  const txnId = order.data.transaction.id;
  const expectTotal = menu[0].price * 2 + menu[3].price + 5000;
  assert(order.data.transaction.total === expectTotal, `total benar (${expectTotal})`);

  // 3b. validasi: order di luar bounds ditolak
  const badOrder = await api('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: user },
    body: JSON.stringify({
      merchant_id: cat.data.merchant.id,
      items: [{ menu_item_id: menu[0].id, qty: 1 }],
      destination_lat: -6.2, destination_lng: 106.85,
    }),
  });
  assert(badOrder.status === 400, 'order di luar area kampus ditolak');

  // 3c. state machine: mitra tidak bisa langsung set ready
  const skipPrep = await api(`/api/orders/${txnId}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: mitra },
    body: JSON.stringify({ status: 'ready' }),
  });
  assert(skipPrep.status === 409, 'transisi ilegal placed→ready ditolak (409)');

  // 3d. pelanggan tidak boleh set status
  const userSet = await api(`/api/orders/${txnId}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: user },
    body: JSON.stringify({ status: 'preparing' }),
  });
  assert(userSet.status === 403, 'pelanggan tidak boleh set status (403)');

  // 4. mitra set preparing
  const prep = await api(`/api/orders/${txnId}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: mitra },
    body: JSON.stringify({ status: 'preparing' }),
  });
  assert(prep.status === 200 && prep.data.status === 'preparing', 'mitra set preparing');

  // 5. mitra set ready → auto-assign drone
  const ready = await api(`/api/orders/${txnId}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: mitra },
    body: JSON.stringify({ status: 'ready' }),
  });
  assert(ready.status === 200 && ready.data.status === 'ready', 'mitra set ready');

  // 6. tunggu engine assign drone & terbang sampai delivered
  let final = null;
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    await sleep(3000);
    const r = await api(`/api/admin/data`, { headers: { cookie: admin } });
    const txn = r.data.orders.find((o) => o.id === txnId);
    const drone = r.data.drones.find((d) => d.task_transaction_id === txnId);
    if (!final && drone) {
      assert(['to_pickup', 'to_destination', 'returning'].includes(drone.status) || txn.drone_id, `drone ${drone.code} ditugaskan (${drone.status})`);
      final = drone;
    }
    if (txn.status === 'delivering') {
      if (!globalThis.__seenDelivering) {
        globalThis.__seenDelivering = true;
        console.log('ok  - status delivering tercapai, drone terbang ke tujuan');
      }
    }
    if (txn.status === 'delivered' || txn.status === 'cancelled') {
      assert(txn.status === 'delivered', 'pesanan delivered');
      console.log('     drone posisi akhir:', final ? final.code : '-', '| txn delivered_at:', txn.delivered_at);
      break;
    }
    if (Date.now() > deadline - 1000) {
      console.error('FAIL: timeout menunggu delivered. status terakhir:', txn.status, 'drone:', final?.status);
      process.exit(1);
    }
  }

  // 7. mitra kelola menu: tambah + toggle + hapus
  const addMenu = await api('/api/menu', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie: mitra },
    body: JSON.stringify({ name: 'Test Kopi Susu', price: 10000, category: 'Minuman', emoji: '☕' }),
  });
  assert(addMenu.status === 200, 'mitra tambah menu');
  const toggle = await api('/api/menu', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', cookie: mitra },
    body: JSON.stringify({ id: addMenu.data.item.id, is_available: false }),
  });
  assert(toggle.status === 200, 'mitra toggle menu habis');
  const del = await api(`/api/menu?id=${addMenu.data.item.id}`, { method: 'DELETE', headers: { cookie: mitra } });
  assert(del.status === 200, 'mitra hapus menu');

  // 8. admin: maintenance drone
  const adminData = await api('/api/admin/data', { headers: { cookie: admin } });
  const idleDrone = adminData.data.drones.find((d) => d.status === 'idle');
  if (idleDrone) {
    const maint = await api('/api/admin/drones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: admin },
      body: JSON.stringify({ drone_id: idleDrone.id, action: 'maintenance' }),
    });
    assert(maint.status === 200, 'admin set drone maintenance');
  }

  // 9. user tidak boleh akses admin data
  const forbidden = await api('/api/admin/data', { headers: { cookie: user } });
  assert(forbidden.status === 403, 'pelanggan ditolak akses admin (403)');

  console.log('\nSEMUA TES LULUS ✅');
}

main().catch((e) => {
  console.error('FAIL:', e);
  process.exit(1);
});
