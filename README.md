# UK3 Christmas Moments

## Pasang di komputer
1. Hapus folder `app` dan `lib` versi lama, lalu salin semua isi paket ini.
2. `npm install`
3. Salin `.env.example` menjadi `.env.local`, isi, lalu `npm run dev`.

## Supabase
1. SQL Editor > New query > tempel isi `supabase/schema.sql` > Run (cukup di project baru khusus acara ini).
2. Ambil Project URL dan secret key / service_role key dari pengaturan API project.

## Environment Variables (.env.local dan Vercel)
| Nama | Isi |
|---|---|
| SUPABASE_URL | Project URL, contoh https://xxxx.supabase.co |
| SUPABASE_SECRET_KEY | secret key `sb_secret_...` (RAHASIA). Nama lama SUPABASE_SERVICE_ROLE_KEY juga masih dibaca |
| ADMIN_PASSWORD | kata sandi admin, minimal 10 karakter (pakai yang panjang) |
| SESSION_SECRET | teks acak minimal 32 karakter: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| EVENT_CODE | kode cadangan lokasi, buat panjang dan sulit ditebak |

Setelah mengisi di Vercel, lakukan Redeploy. Halaman admin: `/admin`.

## Update dari v6
1. `npm install leaflet` (peta di halaman admin).
2. Supabase > SQL Editor: jalankan `migrasi-v7.sql` SEBELUM deploy kode baru.

## Peta di admin (OpenStreetMap, tanpa API key)
- Wajib mematuhi https://operations.osmfoundation.org/policies/nominatim/ dan https://operations.osmfoundation.org/policies/tiles/
- Pencarian hanya berjalan saat tombol Cari ditekan (tanpa saran otomatis), maksimal 1 permintaan per detik, dan bisa dimatikan di Pengaturan > Lanjutan.
- Atribusi OpenStreetMap di peta tidak boleh dihapus.

## Frame bawaan
Gloria, Scrapbook Fun, Signal Noel, Reel Noel, Salam dari UK3, Bintang Timur. Masing-masing 1, 2, 3, 4, dan 6 foto (public/frames, daftar di lib/builtin.js). Hiasan masuk ke area foto paling dalam 20 px.

## Aturan file frame
- PNG 9:16 (1080x1920). Lubang foto benar-benar transparan (bukan putih atau pola kotak-kotak).
- Lubang tidak menyentuh tepi gambar, minimal sekitar 2% luas gambar, dan tidak terbelah hiasan.
- Tidak boleh ada area transparan lain yang besar. Kotak miring atau terlalu berdekatan ditolak.
- Urutan foto: atas ke bawah, lalu kiri ke kanan.
- Nama desain yang sama = satu kelompok di photobooth.

## Catatan
- Laporan foto tidak menyembunyikan apa pun secara otomatis. Cek tab Foto > Dilaporkan.
- Nama peserta diisi sendiri, tidak diverifikasi.
- Tanpa environment variables, photobooth tetap jalan dengan frame bawaan.
- Bucket foto bersifat publik: foto yang disembunyikan hilang dari beranda, tetapi masih bisa dibuka oleh yang menyimpan link langsungnya. Pakai Hapus untuk menghilangkan filenya.
- Salinan ke Google Drive belum dibuat.
