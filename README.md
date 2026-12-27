# TaskFlow

Aplikasi pengelola tugas kuliah (full-stack todo list) untuk Praktikum Pemrograman Web Pertemuan 14.

**Nama:** I Wayan Yoga Karang Saputra
**NIM:** 42530013

## Teknologi
Node.js, Express, MySQL (mysql2), dan JavaScript murni (Fetch API).

## Cara Instalasi
1. `npm install`
2. Jalankan `database.sql` di phpMyAdmin.
3. Salin `.env.example` menjadi `.env`, lalu sesuaikan akun MySQL.
4. `npm run dev`
5. Buka http://localhost:3000

## Kontrak API

| Method | Endpoint | Status | Keterangan |
|---|---|---|---|
| GET | `/api/tasks?q=&status=all\|active\|done` | 200, 500 | Daftar tugas dan ringkasan |
| GET | `/api/tasks/:id` | 200, 400, 404, 500 | Detail satu tugas |
| POST | `/api/tasks` | 201, 400, 500 | Tambah tugas |
| PUT | `/api/tasks/:id` | 200, 400, 404, 500 | Ubah isi atau status tugas |
| DELETE | `/api/tasks/:id` | 200, 400, 404, 500 | Hapus tugas |

Contoh body `POST`:

```json
{ "title": "Menyusun laporan", "category": "Praktikum", "priority": "Tinggi", "due_date": "2026-12-30" }
```

Format respons: `{ "sukses": true, "pesan": "...", "data": {} }`

## Fitur
- CRUD tanpa reload halaman
- Pencarian dengan debounce dan filter status
- State loading, empty, dan error dengan tombol retry
- Modal konfirmasi hapus dan notifikasi toast
- Lab Challenge: penanda tugas **Terlambat**
