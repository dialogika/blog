# assets/pictures

Gambar artikel blog. Satu folder per artikel, nama folder = slug artikel (nama file HTML tanpa `.html`).

```
assets/pictures/
└── cara-mengatur-intonasi-saat-presentasi/
    ├── cover.jpg        ← gambar utama (thumbnail + og:image)
    ├── 1.jpg            ← gambar di dalam isi artikel
    └── 2.jpg
```

- Nama file: huruf kecil, angka, dan `-` saja (tanpa spasi).
- Format: `.jpg` / `.webp`, lebar ±1200px, usahakan < 300 KB.
- URL publik: `https://www.dialogika.co/blog/assets/pictures/<slug>/<file>`
- Gambar baru tampil setelah di-commit & push dan GitHub Pages selesai deploy.

## Aturan gambar di isi artikel (keputusan 2026-11-30)

1. Semua gambar disimpan di `assets/pictures/<slug>/` — tidak ada hotlink ke situs lain.
2. Dikompres ke WebP, lebar maks 1200px, < 300 KB (`scripts/import-markdown.js` melakukannya otomatis).
3. Alt text memuat judul artikel: `<Judul artikel> - <keterangan gambar>`.
4. Hanya foto berlisensi bebas (Openverse/Wikimedia/Unsplash/Pexels/Pixabay), foto sendiri, atau foto Dialogika.
   Kredit ditulis sebagai caption bila lisensinya meminta atribusi: `![alt](foto.jpg "Foto: Nama / Sumber, CC BY")`.
5. Foto orang dari situs foto bebas boleh; tokoh publik, foto berita, dan anak-anak tidak.
6. Maks 1 gambar per bagian H2 (tepat setelah judulnya), total ±3–6 gambar per artikel.
