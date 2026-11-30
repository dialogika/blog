# Skema Firestore — Blog Dialogika

Project: `dialogika-blog`. Aturan akses ada di `firestore.rules`, index di `firestore.indexes.json`,
aturan file di `storage.rules`.

> Di Firestore, collection baru **muncul di Console setelah dokumen pertama ditulis**.
> Collection di bawah sudah disiapkan aturannya, jadi tinggal dipakai dari kode.

## Ringkasan

| Collection | Isi | Siapa bisa baca | Siapa bisa tulis |
|---|---|---|---|
| `users` | Profil akun + role | Publik | Pemilik (profil), admin (role/status) |
| `usernames` | Penanda username unik | Publik | Pemilik saat daftar |
| `articles` | Artikel | Publik (published), pemilik (draft), staff | Contributor (draft/review), staff |
| `authors` | Data penulis internal (ada email) | Staff | Staff |
| `author_profiles` | Profil publik penulis | Publik | Staff |
| `downloads` | Metadata cheatsheet/workbook | Publik (yang aktif) | Staff |
| `leads` | Nama, email, WhatsApp pengunduh | Staff | Publik (hanya tambah) |
| `comments` | Komentar artikel | Publik (published) | User login |
| `article_claps` | Jumlah tepuk tangan | Publik | Publik (terkontrol) |
| `newsletter_subscribers` | Email newsletter | Staff | Publik (hanya daftar) |
| `article_stats` | Jumlah view, download, komentar per artikel | Publik | Publik (+1), staff |
| `articles/{slug}/revisions` | Riwayat revisi & catatan editor | Staff, pemilik artikel | Staff, pemilik (edit/submit) |
| `site_settings` | Nomor WA, sosmed, promo sidebar | Publik | Staff |
| `categories` | Kategori + SEO | Publik (aktif) | Staff |
| `series` | Seri / learning path | Publik (aktif) | Staff |
| `programs` | Kelas/program Dialogika | Publik (aktif) | Staff |
| `program_interests` | Pendaftar minat program | Staff | Publik (hanya tambah) |
| `redirects` | URL lama → baru | Publik | Staff |
| `comment_reports` | Laporan komentar | Staff | User login |
| `users/{uid}/bookmarks` | Artikel yang disimpan | Pemilik | Pemilik |
| `users/{uid}/notifications` | Notifikasi | Pemilik | Staff, pembalas komentar |
| `audit_logs` | Catatan aksi staff | Admin | Staff (tidak bisa diubah) |

Data awal (kategori, pengaturan situs, program First Class, statistik 0 untuk semua artikel)
diisi dengan `node scripts/seed-collections.js`. Script ini aman dijalankan ulang: memakai merge
dan tidak mereset angka statistik.

**Staff** = user dengan `users/{uid}.role` `editor` atau `admin`, status `active`.

## Login & role

Username/password **tidak disimpan di Firestore**. Login memakai Firebase Authentication
(Email/Password). Firestore hanya menyimpan profil dan role.

| Role | Hak |
|---|---|
| `contributor` | Default saat daftar sendiri. Tulis artikel sendiri (draft → ajukan `review`), upload gambar artikel, komentar |
| `editor` | Publish/ubah/hapus semua artikel, moderasi komentar, lihat leads, kelola downloads |
| `admin` | Semua hak editor + ubah role/status user |

Akun staff dibuat dengan:

```bash
node scripts/create-author-account.js --email=... --password=... --name="..." --role="Content Writer" --access=admin
```

`--role` = jabatan yang tampil di artikel; `--access` = hak akses (`admin`/`editor`/`contributor`).

### `users/{uid}`

| Field | Tipe | Keterangan |
|---|---|---|
| `username` | string | `^[a-z0-9_]{3,30}$`, tidak bisa diubah sendiri |
| `displayName` | string | 1–80 karakter |
| `photoURL` | string | Kosong saat daftar. Diisi staff: `https://www.dialogika.co/blog/assets/images/author/<username>.jpg` |
| `bio` | string | maks 500 karakter |
| `role` | string | `contributor` \| `editor` \| `admin` |
| `status` | string | `active` \| `suspended` |
| `createdAt`, `updatedAt` | timestamp | `serverTimestamp()` |

### `usernames/{username}`

`{ uid }`. Wajib ditulis dalam **satu batch** bersama `users/{uid}` saat daftar:

```js
const batch = db.batch();
batch.set(db.doc(`usernames/${username}`), { uid });
batch.set(db.doc(`users/${uid}`), {
  username, displayName, photoURL: "", bio: "",
  role: "contributor", status: "active",
  createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
});
await batch.commit(); // gagal kalau username sudah dipakai
```

## Artikel — `articles/{slug}`

Field lama tetap (`title`, `html`, `category`, `status`, dst.). Tambahan untuk tulisan contributor:

| Field | Keterangan |
|---|---|
| `authorUid` | UID penulis. Wajib untuk artikel dari contributor |
| `status` | `draft` → `review` → `published` (oleh staff) atau `rejected` |
| `reviewNote` | (opsional) catatan editor saat menolak |

Contributor hanya bisa mengubah artikelnya sendiri selama statusnya `draft`, `review`, atau `rejected`,
dan hanya bisa menyetel status `draft`/`review`.

## Cheatsheet / workbook

### Penawaran per artikel — `assets/data/downloads.json` (file di repo, bukan Firestore)

```json
{
  "<slug-artikel>": {
    "id": "<slug-artikel>-cheatsheet-xxx",
    "title": "Cheatsheet 3 Lapis Kalimat Penyelamat",
    "description": "Satu halaman, siap dicetak.",
    "file": "assets/files/<slug-artikel>/cheatsheet-xxx.pdf",
    "type": "PDF",
    "active": true
  }
}
```

Diisi otomatis oleh `scripts/import-markdown.js --download=<file>` (atau frontmatter `download:`).
Kalau artikel punya entri di sini, `assets/js/blog-firebase.js` menampilkan form download
(nama, email, WhatsApp, centang persetujuan) tepat di bawah isi artikel.
Koleksi Firestore `downloads` belum dipakai (disiapkan untuk admin di masa depan).

### `leads/{auto-id}`

| Field | Tipe | Keterangan |
|---|---|---|
| `name` | string | 2–100 karakter |
| `email` | string | format email |
| `whatsapp` | string | angka saja, boleh diawali `+`, 9–15 digit (normalisasi ke `+62…` di frontend) |
| `downloadId` | string | `id` dari `assets/data/downloads.json` (huruf kecil, angka, `-`) |
| `articleSlug` | string | artikel asal |
| `consent` | bool | wajib `true` (centang persetujuan dihubungi) |
| `source` | map | (opsional) `{ page, referrer }` |
| `uid` | string | (opsional) kalau pengunduh sedang login |
| `createdAt` | timestamp | wajib `serverTimestamp()` |

Publik **tidak bisa membaca** leads (termasuk miliknya sendiri), jadi data kontak aman.
Satu orang yang mengunduh 3 file = 3 dokumen lead.

> Catatan: karena `downloads` publik, `fileUrl` tetap bisa ditemukan tanpa mengisi form
> ("soft gate"). File di `assets/files/` juga publik di GitHub. Kalau suatu saat perlu benar-benar
> terkunci, file harus dipindah ke penyimpanan privat (mis. Firebase Storage + Cloud Function, paket Blaze).

## Komentar — `comments/{auto-id}`

| Field | Tipe | Keterangan |
|---|---|---|
**Tanpa login (yang dipakai sekarang):** hanya field `articleSlug`, `authorName` (2–50 karakter),
`body`, `status` (`published`), `createdAt` (`serverTimestamp()`). Rules menolak link (`http://`, `https://`,
`www.`) dan tanda `<` `>` di nama maupun isi. Pembatasan 1 komentar/60 detik dilakukan di browser.

| Field | Tipe | Keterangan |
|---|---|---|
| `articleSlug` | string | |
| `uid` | string | (hanya komentar user login) harus = user yang login |
| `authorName`, `authorPhoto` | string | nama penulis komentar |
| `body` | string | 1–**250** karakter, teks saja, tampilkan dengan `textContent` (jangan `innerHTML`) |
| `parentId` | string \| null | `null` = komentar utama; isi ID komentar untuk balasan |
| `status` | string | dibuat `published`; staff bisa ubah ke `hidden` |
| `createdAt`, `updatedAt` | timestamp | |

Query: `where("articleSlug", "==", slug).where("status", "==", "published").orderBy("createdAt", "desc")`.
**Moderasi:** Firebase Console → Firestore → `comments` → ubah `status` jadi `hidden` (atau hapus dokumennya).
Pemilik bisa mengedit `body` dan menghapus komentarnya; staff bisa menyembunyikan/menghapus.

## Statistik — `article_stats/{slug}`

`{ views, downloads, comments, updatedAt }` (int). Tulis dengan `FieldValue.increment(1)` +
`updatedAt: serverTimestamp()`. Publik hanya bisa menambah `views`/`downloads` **tepat +1** per tulis;
`comments` ±1 hanya oleh user login. Angka bisa digelembungkan oleh orang iseng (tetap +1 per request),
jadi pakai untuk "artikel populer", bukan laporan resmi.

Query populer: `orderBy("views", "desc").limit(5)`.

## Revisi — `articles/{slug}/revisions/{auto-id}`

| Field | Keterangan |
|---|---|
| `action` | `edit` \| `submit` (contributor) · `approve` \| `reject` \| `publish` \| `unpublish` (staff) |
| `actorUid`, `actorName` | yang melakukan aksi (harus = user login) |
| `status` | status artikel setelah aksi |
| `title`, `html` | (opsional) snapshot isi |
| `note` | catatan editor, maks 2000 karakter |
| `createdAt` | `serverTimestamp()` |

Tidak bisa diubah setelah dibuat. Query: `orderBy("createdAt", "desc")`.

## Konten dikelola staff

### `site_settings/{docId}`
- `general`: `siteName`, `whatsappNumber`, `whatsappUrl`, `social { instagram, linkedin, facebook, twitter }`
- `sidebar_promo`: `active`, `badge`, `location`, `title`, `description`, `primaryBtn {label, href}`,
  `secondaryBtn {label, href}`, `programId`. Isinya sama dengan `PROMO_CONFIG` di `assets/js/sidebar-promo.js`
  (yang tetap jadi cadangan kalau Firestore gagal).

### `categories/{slug}`
`name`, `slug`, `order`, `active`, `url`, `description`, `seoTitle`, `seoDescription`, `image`, `articleCount`.
Query: `where("active", "==", true).orderBy("order")`.

### `series/{slug}`
`title`, `description`, `image`, `articleSlugs` (array, **urutan = urutan baca**), `active`, `updatedAt`.
Query di artikel: `where("articleSlugs", "array-contains", slug).where("active", "==", true)`.

### `programs/{programId}`
`title`, `type` (`offline`/`online`/`privat`), `location`, `description`, `url`, `image`,
`categorySlugs`, `articleSlugs`, `active`, `updatedAt`. Bisa ditampilkan per kategori atau per artikel.

### `redirects/{auto-id}`
`from` (mis. `/blog/judul-lama.html`), `to`, `type` (301/302), `active`. GitHub Pages tidak bisa redirect
di server, jadi halaman 404 membaca `where("from", "==", location.pathname)` lalu redirect di browser.

## Minat program — `program_interests/{auto-id}`

Seperti `leads`: `name`, `email`, `whatsapp`, `programId` (harus ada di `programs`), `articleSlug`,
`message` (≤ 1000), `consent` (wajib true), `source`, `uid`, `createdAt`.
Staff bisa mengisi `followUpStatus` dan `followUpNote` untuk tindak lanjut.

## Laporan komentar — `comment_reports/{commentId}_{uid}`

ID dokumen **wajib** `{commentId}_{uid}`, jadi satu user hanya bisa melapor sekali per komentar.
Field: `commentId`, `articleSlug`, `reason` (`spam`/`kasar`/`sara`/`promosi`/`lainnya`), `note`,
`reporterUid`, `status` (`open` → `resolved`/`dismissed` oleh staff), `createdAt`.

## Data pribadi user

### `users/{uid}/bookmarks/{slug}`
`articleSlug` (= ID dokumen), `title`, `image`, `createdAt`. Hanya pemilik yang bisa baca/tulis.

### `users/{uid}/notifications/{auto-id}`
`type`, `title`, `body`, `link`, `actorUid`, `actorName`, `read` (dibuat `false`), `createdAt`.
Dibuat oleh staff, atau oleh user lain dengan `type: "comment_reply"` saat membalas komentar.
Pemilik hanya bisa mengubah `read` atau menghapus.

## Audit log — `audit_logs/{auto-id}`

`action` (mis. `article.publish`, `user.role_change`, `comment.hide`), `targetType`, `targetId`,
`actorUid` (harus = user login), `actorName`, `details` (map), `createdAt`.
Hanya staff yang bisa menulis, hanya admin yang bisa membaca, tidak bisa diubah/dihapus.

## File (gambar, cheatsheet, foto profil) — disimpan di repo GitHub

Firebase Storage **tidak dipakai**. Semua file di-commit ke repo dan dilayani GitHub Pages.
Di Firestore yang disimpan hanya **URL lengkap**-nya (sama di semua halaman & valid untuk `og:image`).

| Jenis | Folder di repo | URL di Firestore |
|---|---|---|
| Gambar artikel | `assets/pictures/<slug-artikel>/<file>` | `articles.image`, isi `html` |
| Cheatsheet / workbook | `assets/files/<slug-artikel>/<file>.pdf` | `downloads.fileUrl` |
| Foto profil | `assets/images/author/<username>.jpg` | `users.photoURL`, `author_profiles.photoURL` |

Awalan URL: `https://www.dialogika.co/blog/` (lihat `assetsBaseUrl` di `admin/js/config.js`).
Aturan penamaan ada di `README.md` masing-masing folder.

Konsekuensi:
- File baru tampil setelah commit + push dan GitHub Pages selesai deploy (±1–2 menit).
- User & contributor **tidak bisa upload sendiri** dari website (butuh akses repo). Foto profil hanya
  bisa diisi staff — rules menolak `photoURL` selain dari folder `assets/images/author/`.
