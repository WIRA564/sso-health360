// =====================================================================
// PENGATURAN SSO Health360
// Isi supabaseUrl dan supabaseAnonKey dari Supabase:
//   Project Settings → API → "Project URL" dan "anon public" key.
// Kalau dibiarkan kosong, website berjalan dalam MODE DEMO
// (data contoh, tidak tersimpan ke database).
//
// Catatan: "anon key" memang aman ditaruh di sini. Data tetap terkunci
// oleh aturan keamanan di database. JANGAN pernah menaruh
// "service_role key" di file ini.
// =====================================================================
window.SSO_CONFIG = {
  supabaseUrl: "https://ykdmzgtcktfyvdqpcefm.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlrZG16Z3Rja3RmeXZkcXBjZWZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1MTE2ODcsImV4cCI6MjExMjA4NzY4N30.ZHsBNyyhKVFOYCooBOMmPGop2cFU7FOfawYLW2CiL1c",

  // Pedoman IMT: "asia" (normal 18,5–22,9) atau "kemenkes" (normal 18,5–25,0)
  pedomanIMT: "asia",

  // Keluar otomatis setelah sekian menit tidak ada aktivitas
  menitIdleLogout: 15
};
