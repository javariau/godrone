# Food Drone

Food Drone adalah aplikasi pemesanan makanan berbasis drone dan portal administrasi merchant. Frontend dibangun dengan React, Vite, dan Tailwind CSS; backend menggunakan Node.js, Express, dan TypeScript; penyimpanan serta autentikasi menggunakan Supabase.

## Fitur

- Autentikasi pengguna Supabase
- Portal merchant dan pengelolaan profil restoran
- Pengelolaan menu makanan
- Pemantauan pesanan dan pengiriman
- Riwayat transaksi dan laporan penjualan
- Pengaturan staf dan akun

## Struktur Proyek

```text
foodrone/
├── frontend/    # Aplikasi React merchant portal
├── backend/     # API Express TypeScript
└── README.md
```

## Persyaratan

- Node.js 20 atau lebih baru
- npm
- Akun dan project Supabase
- Git

## Instalasi

```bash
git clone https://github.com/javariau/godrone.git
cd godrone
git switch admin

cd frontend
npm install
cp .env.example .env

cd ../backend
npm install
cp .env.example .env
```

## Konfigurasi Supabase

Isi `frontend/.env`:

```env
VITE_SUPABASE_URL=https://project-id.supabase.co
VITE_SUPABASE_ANON_KEY=publishable-or-anon-key
VITE_API_URL=http://localhost:3001/api
```

Isi `backend/.env`:

```env
SUPABASE_URL=https://project-id.supabase.co
SUPABASE_SECRET_KEY=server-secret-key
PORT=3001
CORS_ORIGIN=http://localhost:5173
```

Gunakan **publishable/anon key** pada frontend. Jangan pernah menaruh secret key Supabase pada frontend atau variabel `VITE_*`.

## Menjalankan Aplikasi

Backend:

```bash
cd backend
npm run dev
```

Frontend pada terminal terpisah:

```bash
cd frontend
npm run dev
```

Buka alamat yang ditampilkan Vite, biasanya:

```text
http://localhost:5173
```

API backend berjalan secara default di:

```text
http://localhost:3001
```

## Penggunaan

1. Buat atau gunakan akun melalui Supabase Authentication.
2. Buka aplikasi frontend dan masuk menggunakan email dan password akun tersebut.
3. Setelah login, portal merchant akan memuat merchant pertama yang tersedia di tabel `merchants`.
4. Gunakan menu samping untuk mengelola profil restoran, menu, pesanan, pengiriman, transaksi, laporan, staf, dan pengaturan.

## Perintah Build

Frontend:

```bash
cd frontend
npm run build
npm run preview
```

Backend:

```bash
cd backend
npm run build
npm start
```

## Keamanan

- `*.env` dan seluruh credential rahasia tidak boleh dikomit ke Git.
- Gunakan secret key hanya pada backend.
- Aktifkan dan sesuaikan Row Level Security Supabase sebelum aplikasi dipublikasikan.
