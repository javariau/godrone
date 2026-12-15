# FoodDrone Console (Super Admin)

Pusat kendali FoodDrone: pesanan, penugasan drone, live monitoring, dan insiden.
Website statis (HTML + CSS + JS), tanpa build, tanpa install.

## Isi folder
- `index.html`  halaman login + dashboard
- `style.css`   tampilan
- `script.js`   login, data contoh, simulasi drone
- `assets/logo-mark.svg`  logo drone
- `assets/favicon.svg`    ikon tab browser

## Login demo
- ID: `superadmin`
- Password: `superadmin123`

Login hanya contoh (dicek di browser, belum aman untuk produksi). Data masih contoh dan hilang saat halaman di-refresh.

## Deploy
Vercel: import repo ini, Framework Preset **Other**, Build Command kosong, Output Directory `.`
Netlify: drag & drop folder ini ke https://app.netlify.com/drop
