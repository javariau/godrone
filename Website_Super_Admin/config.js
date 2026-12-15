// Isi 2 baris ini dari Supabase: Project Settings > API
// PAKAI anon/publishable key saja. JANGAN PERNAH pakai service_role key di sini.
window.FD_CONFIG = {
  SUPABASE_URL: 'https://XXXX.supabase.co',
  SUPABASE_ANON_KEY: 'ISI_ANON_KEY_DI_SINI',

  // true = browser admin ini ikut menggerakkan drone & menulis posisinya ke DB (mode demo)
  // false = console hanya membaca/menulis aksi admin, gerak drone dari sistem lain
  SIMULATE: true,
  SIM_SPEED: 6, // pengali kecepatan simulasi

  // Nilai status di database lo. Samakan dengan isi kolom `status` di tabel asli.
  STATUS: {
    order: { placed:'placed', preparing:'preparing', ready:'ready', pickup:'pickup', delivering:'delivering', delivered:'delivered', cancelled:'cancelled' },
    drone: { standby:'standby', flying:'flying', charging:'charging', maintenance:'maintenance' }
  }
};
