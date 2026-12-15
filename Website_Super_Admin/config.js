// Isi 2 baris ini dari Supabase: Project Settings > API
// PAKAI anon/publishable key saja. JANGAN PERNAH pakai service_role key di sini.
window.FD_CONFIG = {
  SUPABASE_URL: 'https://supabase.com/dashboard/project/yizdnoilruqyhpvjepsv',
  SUPABASE_ANON_KEY: 'sb_publishable_3Bm7uRjrJOUuxG9PF1mhZw_sGwfqDQ_',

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
