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
- Setelah file di-push, daftarkan di Firestore collection `downloads`
  (`fileUrl` = URL publik di atas, `articleSlugs` = `["<slug>"]`).
