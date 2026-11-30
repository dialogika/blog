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
