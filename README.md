# FoodDrone 🛸

Sistem pesan-antar makanan dengan **drone simulasi** — demo untuk kuliah.
Dibangun dengan **Next.js + Supabase + Leaflet (OSM)**, UI Bahasa Indonesia, mobile-first untuk pelanggan.

> **DEMO — pembayaran simulasi**: semua pembayaran otomatis dianggap sukses saat pesanan dibuat.

## Peran & alur

| Role | Akses | Kemampuan |
| --- | --- | --- |
| `user` (pelanggan) | `/` | lihat katalog, pesan, pin lokasi di peta, lacak drone realtime, batalkan (sebelum diproses) |
| `merchant` (mitra) | `/mitra` | pesanan masuk (realtime), set status *preparing/ready*, kelola menu (tambah/ubah/hapus/habis) |
| `admin` | `/admin` | tabel armada drone (posisi realtime + aksi maintenance/recall), tabel pesanan, tabel mitra |

**State machine pesanan** (semua transisi divalidasi & dieksekusi **server-side**; client hanya mengirim intent):

```
placed → preparing → ready → pickup → delivering → delivered
                                              ↘ cancelled (hanya sebelum drone terbang)
```

- Mitra **hanya** boleh `placed→preparing` dan `preparing→ready`.
- Saat pesanan `ready`, server **auto-assign drone idle** (battery ≥ 25%).
- Drone terbang: base → resto (`to_pickup`) → tujuan (`to_destination`) → kembali (`returning`).
- Pelanggan bisa membatalkan hanya saat `placed`/`preparing`.

## Stack (fixed)

- **Next.js 16** (App Router, API routes) + TypeScript + Tailwind CSS v4
- **Supabase**: PostgreSQL + Auth (GoTrue, role dari `app_metadata.role`) + Realtime (subscribe `UPDATE fleet_drones` & `transactions`)
- **Leaflet + tile OpenStreetMap**
- Env: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (service key **hanya** server, tidak pernah dikirim ke browser)

### Skema database (8 tabel)

`users`, `merchants`, `merchant_users`, `menu_items`, `transactions`, `transaction_items`, `fleet_drones`, `super_admins` — DDL lengkap + RLS + policy + trigger sync `auth.users → public.users` ada di [`supabase/schema.sql`](supabase/schema.sql).

## Menjalankan

### Mode 1 — Demo lokal instan (tanpa Supabase cloud)

Repository ini menyertakan **shim lokal kompatibel Supabase** (`lib/supabase-local/`) — subset GoTrue (auth), PostgREST (REST), dan Realtime WebSocket (protokol Phoenix) di atas SQLite. Shim aktif otomatis saat `SUPABASE_URL` **tidak** di-set.

```bash
npm install
node scripts/seed-local.mjs   # 1 resto, 5 menu, 3 drone + 3 akun demo
npm run dev                   # server di 0.0.0.0:3000
```

Buka http://localhost:3000. Akun demo:

| Role | Email | Password |
| --- | --- | --- |
| Pelanggan | `budi@mail.com` | `user123` |
| Mitra | `resto@mail.com` | `resto123` |
| Admin | `admin@fooddrone.id` | `admin123` |

Data shim tersimpan di `data/fooddrone-local.db` (SQLite WAL). Reset kapan saja: `node scripts/seed-local.mjs`.

> Shim adalah **fallback demo**. Kode aplikasi tetap satu codepath `@supabase/supabase-js` — begitu env Supabase cloud diisi, shim dimatikan otomatis tanpa perubahan kode.

### Mode 2 — Supabase cloud (production)

1. Buat project di [supabase.com](https://supabase.com).
2. Buka **SQL Editor** → jalankan seluruh isi `supabase/schema.sql`.
   - Membuat 8 tabel, index, RLS + policy, trigger `on_auth_user_created`, dan menambahkan `fleet_drones` & `transactions` ke publication `supabase_realtime`.
3. Buat akun lewat **Dashboard → Authentication → Users → Add user** (email+password). Setelah user dibuat, set **role** di `app_metadata` (klik user → edit `app_metadata`):
   ```json
   { "role": "user" }       // atau "merchant" / "admin"
   ```
   > `public.users` terisi otomatis oleh trigger.
4. Untuk role `admin`: tambahkan baris di tabel `super_admins` (`user_id` = id user).
5. Untuk role `merchant`: buat baris di `merchants` (nama, koordinat resto) lalu hubungkan dengan `merchant_users` (`merchant_id`, `user_id`).
6. Seed menu & drone (SQL Editor), contoh:
   ```sql
   -- 3 drone base area kampus UI Depok
   insert into fleet_drones (code, lat, lng, home_lat, home_lng) values
     ('DR-01', -6.3600, 106.8270, -6.3600, 106.8270),
     ('DR-02', -6.3680, 106.8380, -6.3680, 106.8380),
     ('DR-03', -6.3570, 106.8420, -6.3570, 106.8420);
   ```
   Ganti koordinat sesuai area kampus Anda (dan sesuaikan `MAP_CENTER`/`MAP_BOUNDS` di `src/lib/types.ts`).
7. Set environment variable:
   ```bash
   SUPABASE_URL=https://<project>.supabase.co
   SUPABASE_ANON_KEY=<anon key>
   SUPABASE_SERVICE_ROLE_KEY=<service role key>   # HANYA server
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   ```
8. `npm run dev` — engine simulasi otomatis beralih ke backend Supabase (mutasi via service key).

### Keamanan

- Browser hanya memegang **anon key** dan hanya untuk SELECT + realtime (dibatasi RLS).
- Semua mutasi (pesan, ubah status, kelola menu, aksi admin) lewat **API routes** yang memvalidasi session + role + transisi state, lalu menulis via **service role key**.
- Cookie session `httpOnly` (`fd_session`).

## Engine simulasi drone

`src/lib/sim-engine.ts` — tick tiap 2 detik (jalan di server Next via `instrumentation.ts`):

- assign drone idle → pesanan `ready`
- gerakkan drone (kecepatan ~0.00045°/tick), turunkan baterai
- sampai resto → angkat pesanan → `delivering`; sampai tujuan → `delivered`, drone pulang
- drone idle mengisi baterai di base

Posisi & status drone dapat di-subscribe client via Supabase Realtime (tabel `fleet_drones`) — peta tracking dan dashboard admin update otomatis.

## Testing

```bash
node scripts/e2e-test.mjs       # alur penuh: login→pesan→preparing→ready→drone→delivered + guard transisi ilegal
node scripts/realtime-test.mjs  # protokol realtime WebSocket (join + postgres_changes)
```

## Struktur

```
src/
  app/
    page.tsx               # katalog pelanggan (guard role)
    login/                 # satu pintu semua role
    track/[id]/            # tracking realtime + peta
    mitra/                 # dashboard mitra
    admin/                 # dashboard admin
    api/                   # auth, orders, menu, merchant, admin, catalog, sim
  components/              # LeafletMap, ActiveOrders
  lib/                     # session, supabase clients, sim-engine, types, format
lib/supabase-local/        # shim Supabase lokal (demo tanpa cloud)
supabase/schema.sql        # DDL + RLS + trigger untuk Supabase cloud
scripts/                   # seed + tes
```

## Yang TIDAK ada di MVP (sesuai batasan)

Registrasi mandiri, voucher, insiden, koridor udara, Webots, ML, push notification.
