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

## Catatan
- Tanpa environment variables, photobooth tetap jalan dengan frame bawaan.
- Bucket foto bersifat publik: foto yang disembunyikan hilang dari beranda, tetapi masih bisa dibuka oleh yang menyimpan link langsungnya. Pakai Hapus untuk menghilangkan filenya.
- Salinan ke Google Drive belum dibuat.
