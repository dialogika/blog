# assets/files

File unduhan (cheatsheet, workbook, template, checklist) yang ditawarkan di artikel.
Satu folder per artikel, nama folder = slug artikel (nama file HTML tanpa `.html`) —
sama seperti `assets/pictures/`.

```
assets/files/
└── cara-mengatur-intonasi-saat-presentasi/
    ├── cheatsheet-intonasi-presentasi.pdf
    └── workbook-latihan-intonasi.pdf
```

- Nama file: huruf kecil, angka, dan `-` saja; awali dengan jenisnya (`cheatsheet-`, `workbook-`, `template-`, `checklist-`).
- Format: PDF, usahakan < 10 MB (batas GitHub per file 100 MB, tapi file besar memperlambat repo).
- URL publik: `https://www.dialogika.co/blog/assets/files/<slug>/<nama-file>`
- **Wajib PDF**, dibuat dengan `node scripts/make-cheatsheet.js isi.md --out=cheatsheet-xxx.pdf`
  (logo `assets/images/logo/logo-outlined.png`, palet & font Dialogika, kotak CTA, footer otomatis).
  Format isi Markdown dijelaskan di komentar atas script itu.
- Cara termudah: `node scripts/import-markdown.js artikel.md --download=cheatsheet.pdf` (atau frontmatter
  `download: { file, title, description }`) — file disalin ke sini dan penawaran dicatat di
  `assets/data/downloads.json`, lalu form download (nama, email, WhatsApp) otomatis muncul di artikel.
- Manual: taruh file di sini, lalu tambahkan entri `"<slug>": { id, title, description, file, type, active }`
  di `assets/data/downloads.json`. Data pengunduh masuk ke Firestore `leads`.
- File di repo tetap publik (siapa pun yang tahu URL-nya bisa mengunduh) — form ini "soft gate".
