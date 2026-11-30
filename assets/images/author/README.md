# assets/images/author

Foto penulis. Yang tampil di website adalah **avatar** 160×160 WebP di `avatar/`, dipetakan dari
nama penulis di `assets/data/authors.json`, dan dipasang di lingkaran inisial penulis
(meta atas artikel & kotak penulis) oleh `assets/js/blog-firebase.js`.

Menambah / memperbaiki foto penulis:

```bash
node scripts/make-avatar.js "assets/images/author/<foto>.jpg" --nama="Nama Lengkap Persis Seperti di Artikel"
```

- Bisa beberapa `--nama=` untuk variasi ejaan nama yang sama.
- Foto salah orang → hapus/ubah barisnya di `assets/data/authors.json`.
- Penulis tanpa padanan di `authors.json` tetap tampil dengan inisial (atau foto dari Firestore `author_profiles`, bila ada).
- Foto asli tidak perlu di-commit; cukup `avatar/*.webp` dan `assets/data/authors.json`.
