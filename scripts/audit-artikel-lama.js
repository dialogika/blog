#!/usr/bin/env node
/**
 * Audit artikel lama → daftar kandidat upgrade
 * ============================================
 * Dipakai tiap 3 bulan (aturan /dialogika-blog-engine). Menghasilkan laporan Markdown:
 *   1. Trafik turun   — klik turun ≥ 20% dibanding periode sebelumnya (butuh 2 export GSC)
 *   2. Hampir halaman 1 — tayangan banyak, posisi rata-rata 8–20 (butuh export GSC terbaru)
 *   3. Data mungkin usang — terbit/diperbarui ≥ 24 bulan lalu (dari articles.json)
 *
 * Pemakaian (dari root repo):
 *   node scripts/audit-artikel-lama.js
 *   node scripts/audit-artikel-lama.js --gsc-sekarang=Halaman-3bln.csv --gsc-sebelum=Halaman-3bln-sebelumnya.csv
 *   node scripts/audit-artikel-lama.js ... --out="<vault>/Audit Artikel Lama 2027-03-01.md"
 *
 * Export GSC: Search Console → Performa → Hasil penelusuran → tab "Halaman" → Ekspor → CSV.
 * Lakukan 2 kali: "3 bulan terakhir" dan 3 bulan sebelumnya (filter tanggal → Khusus).
 * Dari file zip yang diunduh, pakai file "Halaman.csv" / "Pages.csv".
 *
 * Opsi: --bulan=24 (batas umur), --turun=0.2 (batas penurunan), --min-klik=10, --limit=20
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SITE = "https://www.dialogika.co/blog/";
const argv = process.argv.slice(2);
const opt = (n, d) => { const a = argv.find((x) => x.startsWith("--" + n + "=")); return a ? a.slice(n.length + 3).replace(/^"|"$/g, "") : d; };
const MONTHS = Number(opt("bulan", 24));
const DROP = Number(opt("turun", 0.2));
const MIN_CLICKS = Number(opt("min-klik", 10));
const LIMIT = Number(opt("limit", 20));

const articles = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/articles.json"), "utf8"))
  .filter((a) => a && a.slug && fs.existsSync(path.join(ROOT, a.slug + ".html")));
const bySlug = new Map(articles.map((a) => [a.slug, a]));

// URL GSC → slug artikel. Ikut memetakan URL lama (/blog/blog/<slug>.html, /blog/read/<slug>/).
function slugOf(url) {
  let p;
  try { p = decodeURIComponent(new URL(String(url).trim()).pathname); } catch (e) { return ""; }
  p = p.replace(/^\/blog\//, "").replace(/^(blog\/(blog_backup\/)?|read\/)/, "").replace(/\/+$/, "").replace(/\.html?$/i, "");
  return bySlug.has(p) ? p : "";
}

function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const num = (v) => Number(String(v || "0").replace(/%/g, "").replace(/\s/g, "").replace(/,(?=\d{3}\b)/g, "").replace(",", ".")) || 0;

// Baca export "Halaman" GSC (header Inggris atau Indonesia), gabungkan per slug.
function loadGsc(file) {
  if (!file) return null;
  if (!fs.existsSync(file)) { console.error("File GSC tidak ditemukan: " + file); process.exit(1); }
  const [head, ...rows] = parseCsv(fs.readFileSync(file, "utf8"));
  const col = (re) => head.findIndex((h) => re.test(h));
  const iUrl = col(/page|halaman|url/i), iClk = col(/^(clicks|klik)$/i), iImp = col(/impressions|tayangan/i), iPos = col(/position|posisi/i);
  if (iUrl < 0 || iClk < 0) { console.error(`Header tidak dikenali di ${file}: ${head.join(", ")}. Pakai export tab "Halaman".`); process.exit(1); }
  const map = new Map();
  for (const r of rows) {
    const slug = slugOf(r[iUrl]); if (!slug) continue;
    const m = map.get(slug) || { clicks: 0, impressions: 0, posSum: 0 };
    const imp = iImp >= 0 ? num(r[iImp]) : 0;
    m.clicks += num(r[iClk]); m.impressions += imp; m.posSum += (iPos >= 0 ? num(r[iPos]) : 0) * imp;
    map.set(slug, m);
  }
  map.forEach((m) => { m.position = m.impressions ? m.posSum / m.impressions : 0; });
  return map;
}

function parseDate(v) {
  const d = new Date(v);
  return isNaN(d) ? null : d;
}

const now = new Date();
const cur = loadGsc(opt("gsc-sekarang", ""));
const prev = loadGsc(opt("gsc-sebelum", ""));
const link = (s) => `[${bySlug.get(s).title}](${SITE}${s})`;
const out = [];
out.push(`# Audit Artikel Lama ${now.toISOString().slice(0, 10)}`, "");
out.push(`Total artikel: ${articles.length}. Sumber trafik: ${cur ? "export GSC" + (prev ? " (2 periode)" : " (1 periode)") : "tidak ada — hanya cek umur artikel"}.`, "");

if (cur && prev) {
  const rows = [...prev.entries()].filter(([, p]) => p.clicks >= MIN_CLICKS).map(([s, p]) => {
    const c = cur.get(s) || { clicks: 0, impressions: 0, position: 0 };
    return { s, p, c, drop: (p.clicks - c.clicks) / p.clicks };
  }).filter((x) => x.drop >= DROP).sort((a, b) => (b.p.clicks - b.c.clicks) - (a.p.clicks - a.c.clicks));
  out.push(`## 1. Trafik turun ≥ ${Math.round(DROP * 100)}% (${rows.length} artikel)`, "");
  out.push("Cek dulu sebabnya: musiman, update Google, atau memang isinya kalah dari pesaing. Klik kecil (< " + MIN_CLICKS + ") diabaikan.", "");
  if (rows.length) {
    out.push("| Artikel | Klik sebelum → sekarang | Turun | Posisi sekarang |", "|---|---|---|---|");
    rows.slice(0, LIMIT).forEach((x) => out.push(`| ${link(x.s)} | ${x.p.clicks} → ${x.c.clicks} | ${Math.round(x.drop * 100)}% | ${x.c.position ? x.c.position.toFixed(1) : "-"} |`));
  } else out.push("Tidak ada.");
  out.push("");
}

if (cur) {
  const rows = [...cur.entries()].filter(([, m]) => m.position >= 8 && m.position <= 20 && m.impressions >= 100)
    .sort((a, b) => b[1].impressions - a[1].impressions);
  out.push(`## ${prev ? 2 : 1}. Hampir halaman 1 — posisi 8–20, tayangan ≥ 100 (${rows.length} artikel)`, "");
  out.push("Upgrade di sini paling cepat terasa: Google sudah menganggap artikelnya relevan, tinggal kalah sedikit.", "");
  if (rows.length) {
    out.push("| Artikel | Tayangan | Klik | Posisi |", "|---|---|---|---|");
    rows.slice(0, LIMIT).forEach(([s, m]) => out.push(`| ${link(s)} | ${m.impressions} | ${m.clicks} | ${m.position.toFixed(1)} |`));
  } else out.push("Tidak ada.");
  out.push("");
}

const old = articles.map((a) => ({ a, d: parseDate(a.updated || a.date) })).filter((x) => x.d)
  .map((x) => ({ ...x, months: (now - x.d) / (30.44 * 864e5) })).filter((x) => x.months >= MONTHS);
// Kalau ada data GSC, utamakan artikel tua yang masih punya tayangan (paling layak di-upgrade).
old.sort((x, y) => ((cur && (cur.get(y.a.slug) || {}).impressions) || 0) - ((cur && (cur.get(x.a.slug) || {}).impressions) || 0) || x.d - y.d);
out.push(`## ${(cur ? 1 : 0) + (prev ? 1 : 0) + 1}. Terbit/diperbarui ≥ ${MONTHS} bulan lalu (${old.length} artikel)`, "");
out.push("Cek apakah ada penelitian/data baru. Kalau ada → upgrade (aturan 7 skill: URL tetap, tanggal \"Diperbarui\").", "");
if (old.length) {
  out.push("| Artikel | Kategori | Tanggal | Umur |" + (cur ? " Tayangan |" : ""), "|---|---|---|---|" + (cur ? "---|" : ""));
  old.slice(0, LIMIT).forEach((x) => out.push(`| ${link(x.a.slug)} | ${x.a.category} | ${x.a.updated || x.a.date} | ${Math.floor(x.months)} bln |` + (cur ? ` ${(cur.get(x.a.slug) || {}).impressions || 0} |` : "")));
  if (old.length > LIMIT) out.push("", `…dan ${old.length - LIMIT} artikel lain (pakai --limit=N untuk melihat lebih banyak).`);
}
out.push("", "## Langkah berikutnya", "",
  "Pilih 1–3 kandidat → jalankan `/dialogika-blog-engine` dengan topik artikel itu; skill memutuskan **upgrade** dan menulis ulang di URL yang sama.");

const md = out.join("\n") + "\n";
const outFile = opt("out", "");
if (outFile) { fs.writeFileSync(path.resolve(outFile), md); console.log("Laporan disimpan: " + path.resolve(outFile)); }
else process.stdout.write(md);
