# assets/images/author

Foto profil penulis & user. Nama file = `username` di Firestore `users/{uid}`.

```
assets/images/author/
└── budi_santoso.jpg
```

- Format: `.jpg` / `.webp`, persegi, 400×400px, < 100 KB.
- URL publik: `https://www.dialogika.co/blog/assets/images/author/<username>.jpg`
- Setelah di-push, staff mengisi `users/{uid}.photoURL` (dan `author_profiles/{id}.photoURL` untuk penulis) dengan URL tersebut.
