# SSO Health360

Website skrining kesehatan **Sukacita Olahraga (SSO) · Bidang Minat & Bakat PMKP UNDIP**.
Peserta masuk dengan kode + PIN untuk melihat hasil cek kesehatan, ayat harian, saran pribadi, dan perjalanan sehatnya. Petugas mendaftarkan peserta dan mencatat hasil skrining.

- **Website:** dibangun otomatis ke GitHub Pages setiap ada perubahan di branch `main`.
- **Database:** Supabase (PostgreSQL) dengan Row Level Security — proyek `sso-health360`.
- **Halaman petugas:** `alamat-website/#petugas`

## Struktur

| Path | Isi |
|---|---|
| `index.html` | Tampilan & gaya |
| `app.js` | Logika aplikasi (peserta & petugas) |
| `config.js` | Alamat Supabase + pengaturan (pedoman IMT, menit logout otomatis) |
| `supabase/migrations/` | Riwayat perubahan database, berurutan menurut tanggal |
| `.github/workflows/deploy.yml` | Deploy otomatis ke GitHub Pages |

## Cara mengubah website

1. Buka file di GitHub → ikon pensil (**Edit**) → ubah → **Commit changes**.
2. Tunggu ±1 menit. Tab **Actions** menampilkan centang hijau = website sudah diperbarui.
3. Kalau ada yang rusak: buka **Commits**, pilih versi sebelumnya, lalu **Revert**.

Contoh perubahan mudah:
- Ganti pedoman IMT → `config.js`, baris `pedomanIMT`.
- Ubah materi edukasi → `app.js`, cari `const EDU`.
- Ubah teks renungan/doa → `app.js`, cari `Renungan`.
- Ayat harian **tidak perlu diubah di kode**; kelola di halaman petugas → tab *Ayat harian*.

## Cara mengubah database

Buat file baru di `supabase/migrations/` dengan nama `TAHUNBULANTANGGALJAMMENIT00_keterangan.sql`, lalu jalankan isinya di Supabase → **SQL Editor**. Jangan mengedit file migrasi lama, supaya riwayat perubahan tetap rapi.

## Profil, foto & PDF hasil

- Peserta membuka menu **Profil** untuk memasang foto (dipotong & dikecilkan otomatis) dan mengisi email + persetujuan.
- Tombol **Unduh PDF** di Beranda/Profil membuat ringkasan hasil (hasil, interpretasi singkat, saran, edukasi, ayat).
- Setiap petugas menyimpan skrining, PDF **otomatis dikirim** ke email peserta yang sudah mengisi email.
- Pembuat PDF & pengirim email: Edge Function `supabase/functions/kirim-hasil` (lewat Brevo).
- Mengaktifkan email: Supabase → Edge Functions → **Secrets**, isi `BREVO_API_KEY` dan `EMAIL_PENGIRIM` (email pengirim yang sudah diverifikasi di Brevo). Tanpa itu, unduh PDF tetap berjalan.
- Riwayat kiriman: Table Editor → `log_email`.

## Absensi & PIN

- Tab **Absensi** (petugas): buat kegiatan per tanggal, tandai **H** hadir / **S** sakit / **I** izin / **A** alpa, isi keterangan. Tanpa catatan = **Alpa otomatis**. Peserta yang diskrining pada tanggal kegiatan otomatis **Hadir**.
- **Rekap anggota**: jumlah hadir/sakit/izin/alpa per orang, diurutkan dari yang paling sering alpa, plus tombol salin pesan pengingat.
- Peserta melihat menu **Kehadiran**: rekap pribadi, daftar per SSO (SSO 1, 2, … sampai terbaru) dengan foto profil anggota yang hadir berjalan, keterangan lengkap tiap anggota, dan **Rekap semua SSO** berupa tabel H/S/I/A per anggota (transparan; hasil kesehatan tetap privat). Foto profil terlihat oleh semua anggota.
- **Tanggal lahir** diisi peserta di Profil: interpretasi menyesuaikan usia (IMT < 18 th dibaca dengan IMT/U, lingkar pinggang < 16 th dengan persentil), zona denyut latihan pribadi, dan usia tercantum di PDF.
- **Tampilkan PIN** di tab Peserta: salinan PIN disimpan terenkripsi (kunci di Supabase Vault), tersembunyi lagi otomatis setelah 2 menit, dan setiap pembukaan tercatat di `log_audit`. Peserta lama yang dibuat sebelum fitur ini perlu **Atur ulang PIN** sekali agar PIN-nya bisa ditampilkan.
- **Ganti PIN mandiri**: peserta mengganti PIN di menu Profil (wajib PIN lama; tolak PIN lemah; perangkat lain otomatis keluar). Beranda menampilkan pengingat selama peserta masih memakai PIN dari petugas. Dashboard petugas memeriksa perubahan tiap 30 detik, memperbarui PIN yang tampil, dan memberi label "diganti peserta".
- **Tambah banyak sekaligus**: tempel daftar `Nama ; L/P ; Bidang` (atau 3 kolom dari Excel).

## Absen cepat & dokumentasi

- **Absen cepat** (tab Absensi → ⚡): centang semua / kosongkan / cari, lalu simpan. Dicentang = Hadir; Hadir yang dilepas → Alpa otomatis; Sakit/Izin tetap.
- **Dokumentasi** (tab Dokumentasi): unggah foto/video **asli** (maks 50 MB per file; JPG, PNG, WebP, MP4, MOV, WebM) per SSO + keterangan. Disimpan di bucket privat `dokumentasi`; pratinjau kecil dibuat otomatis untuk slide.
- Peserta: **slide otomatis** di Beranda, halaman **Galeri** per SSO, tampilan besar dengan **unduh file asli** dan **unduh semua (ZIP)**. Link file berlaku 1 jam (Edge Function `galeri`).
- Kuota paket gratis Supabase: penyimpanan 1 GB total. Pantau di Supabase → Storage.

## Aplikasi Android "SSO WA Agen" (folder `android/`)

Satu aplikasi (tanpa laptop): web SSO peserta & petugas di dalam aplikasi, **kirim massal** dari WhatsApp di HP (layanan Aksesibilitas menekan tombol Kirim, jeda acak 10–25 detik, maks 250/hari, deteksi nomor tidak terdaftar), dan **bot balas otomatis 24 jam** (membaca notifikasi WhatsApp dan membalas lewat tombol Balas, memakai server `bot-wa`). APK dibangun otomatis oleh GitHub Actions (`.github/workflows/android.yml`) dan dirilis di Releases › `agen-latest` › `sso-wa-agen.apk`. Kunci tanda tangan disimpan di cache build; untuk kunci permanen isi secret `SSO_KEYSTORE_B64` + `SSO_KEY_PASS`.

## Pemberitahuan & pengingat WhatsApp

- **Pemberitahuan (peserta)**: pengumuman dari panitia muncul sebagai **pop-up setelah login**, lalu tetap tersimpan di menu Pemberitahuan (ikon lonceng di Beranda, ada angka belum dibaca). Isinya: tanggal & jam, hitung mundur (H-3, Besok, Hari ini), lokasi + tombol Google Maps, simpan ke kalender (.ics dengan pengingat H-1 & 2 jam), daftar barang bawaan yang bisa dicentang, peringatan, info lain, narahubung, dan foto tempat.
- **Petugas → tab "Pengumuman & WA"**: buat/ubah pengumuman (bisa ambil dari jadwal kegiatan, foto otomatis dikecilkan, HEIC didukung), lihat jumlah yang sudah membaca, nonaktifkan, hapus, atau "umumkan ulang".
- **Nomor WA**: peserta mengisi sendiri di Profil (dengan persetujuan), atau petugas menempel daftar `Nama/Kode ; Nomor` sekaligus.
- **Ekstensi Chrome "SSO WA Pengirim"** (`ekstensi-wa/`, diunduh dari web petugas sebagai `unduh/sso-wa-pengirim.zip`): kirim otomatis gratis dari WhatsApp Web sendiri, satu per satu dengan nama masing-masing, jeda acak 10–25 detik, batas 250 pesan/hari, deteksi nomor tidak terdaftar, tombol hentikan & kirim ulang yang gagal.
- **Bot balas otomatis WhatsApp** (ekstensi v1.1 + fungsi `bot-wa`, panel 🤖 di tab Pengumuman & WA): menjawab pertanyaan anggota di chat pribadi dari pengumuman aktif, jadwal kegiatan, dan **basis pengetahuan** (topik bebas yang diisi petugas). Pertanyaan di luar data diteruskan ke panitia (riwayat + tombol "Balas di WA"). Pengaman: hanya anggota terdaftar, chat yang pratinjaunya tidak terkait SSO tidak dibuka, berhenti saat petugas memakai WA Web / baru membalas (≤30 menit), jam aktif, maks 30 balasan/nomor/hari. Tanpa kunci AI bot memakai pencocokan kata kunci; dengan `GEMINI_API_KEY` bot memahami pertanyaan secara alami.
- **Kirim WA** (penerima: semua / belum membaca / per bidang / pilih manual; pesan bisa ditulis Asisten AI atau template pintar, placeholder `{nama} {judul} {tanggal} {jam} {lokasi} {maps} {link}`):
  - **Kirim satu-satu (gratis)**: WhatsApp-mu terbuka dengan pesan siap kirim; tekan Kirim, kembali, orang berikutnya otomatis disiapkan.
  - **Kirim otomatis**: lewat gateway **Fonnte** dari nomor WA-mu sendiri (scan QR di fonnte.com), jeda acak 8–20 detik per orang. Isi Secret `FONNTE_TOKEN`. Ini layanan tidak resmi WhatsApp: kirim seperlunya ke anggota sendiri agar nomor tidak diblokir.

## Foto HEIC, video bersuara, Asisten SSO

- **HEIC iPhone**: petugas bisa langsung mengunggah `.HEIC`. Browser membuat salinan **JPG resolusi penuh** (kualitas 92%) agar bisa dibuka di semua HP; file HEIC asli tetap disimpan. Peserta bisa mengunduh JPG atau file aslinya, dan ZIP berisi keduanya. Pengubah memakai `vendor/heic-to-1.6.7-csp.js` (libheif, LGPL-3.0, lisensi di `vendor/`).
- **Video di slide** berputar otomatis **dengan suara**; slide berikutnya menunggu video selesai (maks 90 detik). Jika browser memblokir suara otomatis, video tetap jalan tanpa suara dan muncul tombol "🔊 Ketuk untuk suara".
- **Asisten SSO**: kartu agen di Beranda (cek kelengkapan akun + tombol langsung ke fiturnya) dan obrolan (tombol ✨). Tanpa kunci AI, asisten memakai **mode dasar** (jawaban siap pakai). Untuk AI penuh (seperti ChatGPT): isi salah satu Secret di Supabase → Edge Functions → Secrets: `GEMINI_API_KEY` (gratis, aistudio.google.com), `OPENAI_API_KEY` (GPT, berbayar), atau `ANTHROPIC_API_KEY`. Opsional `AI_PROVIDER` dan `AI_MODEL`. Kuota 40 pesan/peserta/hari, isi obrolan tidak disimpan, hasil skrining hanya dikirim ke AI bila peserta mencentang izin.

## Vote jadwal & ulasan

- Tab **Vote & Ulasan** (petugas): buka vote untuk bulan tertentu → peserta memilih **minggu ke-1..4** + komentar lewat **tombol melayang** di Beranda. Jumlah suara terlihat peserta; komentar hanya petugas. Dari minggu pemenang, tekan **Buat kegiatan** (tanggal otomatis disarankan hari Sabtu di minggu itu).
- Setelah kegiatan berlangsung (s.d. 60 hari), tombol melayang menampilkan **bintang 1–5 + kritik & saran** (bisa tanpa nama). Rekap rata-rata, sebaran bintang, dan masukan tampil per SSO.

## Mendaftarkan admin pertama

1. Supabase → **Authentication → Users → Add user** (isi email & kata sandi sendiri, centang *Auto Confirm*).
2. Supabase → **SQL Editor**, jalankan (ganti email):

```sql
insert into public.petugas(user_id, nama, peran)
select id, 'Wira Perdana Sibarani', 'admin' from auth.users
where email = 'email-anda@contoh.com';
```

Peran lain: `petugas` (input skrining) dan `pengurus` (hanya statistik).

## Memantau

- **Data & aktivitas:** halaman petugas → tab *Statistik*, atau Supabase → **Table Editor**.
- **Jejak audit:** Supabase → Table Editor → `log_audit` (siapa menambah/mengubah/menghapus apa).
- **Status deploy:** tab **Actions** di GitHub.

## Keamanan (ringkas)

- RLS aktif di semua tabel; browser hanya bisa memanggil fungsi yang memeriksa peran.
- PIN di-hash bcrypt; login terkunci 15 menit setelah 5 kali salah; sesi peserta 2 jam.
- Kunci di `config.js` adalah **anon key** yang memang publik. **Jangan pernah** menaruh `service_role` key di repo ini.
- Sign-up publik Supabase harus **dimatikan**; akun petugas dibuat oleh admin.
- Hasil skrining bukan diagnosis; status olahraga diputuskan petugas sesuai SOP.

Ayat: Alkitab Terjemahan Baru © LAI.
