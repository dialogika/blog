#!/usr/bin/env node
/**
 * Cheatsheet / Workbook PDF bergaya Dialogika
 * ===========================================
 * Mengubah file Markdown menjadi PDF A4 dengan logo & palet warna Dialogika
 * (dirender oleh Google Chrome headless, jadi hasilnya sama dengan yang terlihat di browser).
 *
 *   node scripts/make-cheatsheet.js <isi.md> --out=<file.pdf> [--png=<halaman1.png>]
 *
 * Format Markdown:
 *   ---
 *   type: Cheatsheet            # Cheatsheet (1–2 halaman, 2 kolom) | Workbook (latihan, 1 kolom)
 *   title: "Cheatsheet 3 Lapis Kalimat Penyelamat"
 *   subtitle: "Pegangan cepat saat ngeblank di tengah presentasi"
 *   article_title: "Cara Mengatasi Ngeblank Saat Presentasi - 3 Lapis Kalimat Penyelamat"
 *   article_url: "https://www.dialogika.co/blog/cara-mengatasi-ngeblank-saat-presentasi"
 *   ---
 *   ## Judul bagian                 → kartu bagian
 *   - poin biasa / 1. langkah
 *   - [ ] tugas                     → kotak centang
 *   > Tips singkat                  → kotak tips kuning
 *   ___ 3                           → 3 baris kosong untuk diisi (workbook)
 *   | tabel | markdown |            → tabel
 *
 * Kotak CTA (USP resmi + link WhatsApp berisi judul artikel) dan footer ditambahkan otomatis.
 * Logo: assets/images/logo/logo-outlined.png.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const yaml = require("js-yaml");
const { marked } = require("marked");

const ROOT = path.resolve(__dirname, "..");
const LOGO = path.join(ROOT, "assets/images/logo/logo-outlined.png");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

// Palet Dialogika (logo + design token website)
const C = {
  navy: "#0b2a6c",      // biru tua logo
  brand: "#0037b0",     // primary website
  blue: "#1e88e5",      // gradasi logo
  yellow: "#ffc107",    // accent-yellow website
  ink: "#3d3a38",       // abu tua tulisan "LOGIKA"
  text: "#1e293b",
  muted: "#64748b",
  soft: "#eff6ff",
  line: "#dbe3f0",
};
const WA_NUMBER = "6285162992597";
const USP = ["Hanya 7 orang per kelas", "10x pertemuan offline / 7x online", "Grup WhatsApp untuk latihan", "Garansi mengulang kelas"];

const esc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function findChrome() {
  const c = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!c) throw new Error("Google Chrome tidak ditemukan. Pasang Chrome atau set CHROME_PATH.");
  return c;
}

async function logoDataUri() {
  const sharp = require("sharp");
  const buf = await sharp(LOGO).trim({ threshold: 20 }).resize({ width: 900, withoutEnlargement: true }).png().toBuffer();
  return "data:image/png;base64," + buf.toString("base64");
}

function bodyHtml(md) {
  // ___ N → baris isian
  md = md.replace(/^_{3,}[ \t]*(\d+)?[ \t]*$/gm, (m, n) => `<div class="lines">${'<span></span>'.repeat(Math.min(+n || 2, 12))}</div>`);
  let html = marked.parse(md, { gfm: true });
  html = html
    .replace(/<li><input (?:checked="" )?disabled="" type="checkbox">\s*/g, '<li class="task"><span class="box"></span>')
    .replace(/<blockquote>/g, '<blockquote class="tip">');
  // Bungkus tiap bagian H2 jadi kartu supaya tidak terpotong di tengah halaman.
  const parts = html.split(/(?=<h2)/);
  return parts.map((p) => (p.startsWith("<h2") ? `<section class="card">${p}</section>` : p.trim() ? `<section class="intro">${p}</section>` : "")).join("\n");
}

function pageHtml(fm, content, logo) {
  const type = /work/i.test(fm.type || "") ? "Workbook" : "Cheatsheet";
  const articleTitle = fm.article_title || fm.title;
  const wa = `https://wa.me/${WA_NUMBER}?text=` + encodeURIComponent(`haloo kak aku penasaran dengan program kelas di Dialogika\n- dari halaman blog dialogika ${articleTitle}`);
  const url = fm.article_url || "https://www.dialogika.co/blog/";
  return `<!doctype html><html lang="id"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
<style>
@page { size: A4; margin: 12mm 13mm 15mm;
  @bottom-left { content: "Dialogika · ${esc(url.replace(/^https?:\/\//, ""))}"; font: 7.5pt Inter, sans-serif; color: ${C.muted}; }
  @bottom-right { content: "WhatsApp 0851-6299-2597 · " counter(page) "/" counter(pages); font: 7.5pt Inter, sans-serif; color: ${C.muted}; } }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 9.8pt/1.45 Inter, "Helvetica Neue", Arial, sans-serif; color: ${C.text}; }
h1, h2, h3, .badge, .cta b { font-family: "Plus Jakarta Sans", Inter, sans-serif; }
.top { display: flex; align-items: center; justify-content: space-between; padding-bottom: 10px; border-bottom: 3px solid ${C.navy}; }
.top img { height: 30px; }
.badge { background: ${C.yellow}; color: ${C.navy}; font-weight: 800; font-size: 9pt; letter-spacing: .12em; text-transform: uppercase; padding: 5px 12px; border-radius: 999px; }
.hero { margin: 12px 0 12px; padding: 15px 18px; border-radius: 14px; color: #fff;
  background: linear-gradient(120deg, ${C.navy} 0%, ${C.brand} 70%, ${C.blue} 100%); position: relative; overflow: hidden; }
.hero:after { content: ""; position: absolute; right: -40px; top: -50px; width: 170px; height: 170px; border-radius: 50%; background: rgba(255,193,7,.22); z-index: 0; }
.hero h1 { margin: 0; font-size: 19pt; line-height: 1.2; font-weight: 800; position: relative; z-index: 1; }
.hero p { margin: 6px 0 0; color: #dbe7ff; font-size: 10.5pt; position: relative; z-index: 1; }
.content { ${type === "Cheatsheet" ? "column-count: 2; column-gap: 14px;" : ""} }
.card, .intro { break-inside: avoid; margin: 0 0 10px; }
.card { border: 1px solid ${C.line}; border-top: 4px solid ${C.brand}; border-radius: 12px; padding: 8px 12px 4px; background: #fff; }
.intro { color: ${C.muted}; }
.card h2 { margin: 0 0 5px; font-size: 11.5pt; line-height: 1.3; color: ${C.navy}; font-weight: 800; }
.card h3 { margin: 8px 0 4px; font-size: 10.5pt; color: ${C.brand}; }
p { margin: 0 0 7px; }
ul, ol { margin: 0 0 7px; padding-left: 18px; }
li { margin: 0 0 3px; }
li::marker { color: ${C.brand}; font-weight: 700; }
li.task { list-style: none; margin-left: -18px; display: flex; gap: 8px; align-items: flex-start; }
.box { width: 12px; height: 12px; border: 1.6px solid ${C.brand}; border-radius: 3px; flex-shrink: 0; margin-top: 3px; }
strong { color: ${C.navy}; }
blockquote.tip { margin: 6px 0 8px; padding: 8px 11px; background: #fff8e1; border-left: 4px solid ${C.yellow}; border-radius: 0 10px 10px 0; color: ${C.ink}; }
blockquote.tip p { margin: 0; }
table { width: 100%; border-collapse: collapse; margin: 4px 0 8px; font-size: 9.5pt; table-layout: fixed; overflow-wrap: anywhere; }
.content table { font-size: ${type === "Cheatsheet" ? "8.4pt" : "9.5pt"}; }
th { background: ${C.soft}; color: ${C.navy}; text-align: left; }
th, td { border: 1px solid ${C.line}; padding: ${type === "Cheatsheet" ? "4px 5px" : "5px 7px"}; vertical-align: top; }
.lines { margin: 4px 0 10px; }
.lines span { display: block; height: 22px; border-bottom: 1px dashed #a9b6cc; }
.cta { break-inside: avoid; margin-top: 4px; border-radius: 14px; padding: 11px 16px; background: ${C.soft}; border: 1px solid #c9dafc;
  display: flex; gap: 16px; align-items: center; justify-content: space-between; }
.cta b { display: block; color: ${C.navy}; font-size: 12pt; margin-bottom: 4px; }
.cta ul { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 9pt; color: ${C.ink}; }
.cta li:before { content: "✓ "; color: ${C.brand}; font-weight: 700; }
.cta a { flex-shrink: 0; background: ${C.yellow}; color: ${C.navy}; font-weight: 800; text-decoration: none; padding: 9px 14px; border-radius: 10px; font-size: 9.5pt; font-family: "Plus Jakarta Sans", sans-serif; }
</style></head><body>
<header class="top"><img src="${logo}" alt="Dialogika"><span class="badge">${esc(type)} Gratis</span></header>
<div class="hero"><h1>${esc(fm.title)}</h1>${fm.subtitle ? `<p>${esc(fm.subtitle)}</p>` : ""}</div>
<main class="content">${content}</main>
<div class="cta"><div><b>Mau latihan langsung bersama mentor Dialogika?</b><ul>${USP.map((u) => `<li>${esc(u)}</li>`).join("")}</ul></div>
<a href="${esc(wa)}">Konsultasi via WhatsApp</a></div>
</body></html>`;
}

async function makeCheatsheet({ md, out, png }) {
  const raw = fs.readFileSync(md, "utf8").replace(/\r\n/g, "\n");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  const fm = m ? yaml.load(m[1]) || {} : {};
  if (!fm.title) throw new Error("frontmatter title wajib diisi.");
  if (/:/.test(fm.title)) throw new Error('judul cheatsheet tidak boleh memakai titik dua — pakai " - ".');
  if (!fs.existsSync(LOGO)) throw new Error("logo tidak ditemukan: " + LOGO);
  const body = m ? raw.slice(m[0].length) : raw;
  const html = pageHtml(fm, bodyHtml(body), await logoDataUri());

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dlg-cheatsheet-"));
  const htmlFile = path.join(tmp, "cheatsheet.html");
  fs.writeFileSync(htmlFile, html);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const chrome = findChrome();
  const common = ["--headless=new", "--disable-gpu", "--no-first-run", "--user-data-dir=" + path.join(tmp, "profile"), "--virtual-time-budget=8000"];
  execFileSync(chrome, [...common, "--no-pdf-header-footer", "--print-to-pdf=" + path.resolve(out), "file://" + htmlFile], { stdio: "ignore", timeout: 90000 });
  if (png) execFileSync(chrome, [...common, "--hide-scrollbars", "--window-size=794,1123", "--screenshot=" + path.resolve(png), "file://" + htmlFile], { stdio: "ignore", timeout: 90000 });
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!fs.existsSync(out) || fs.statSync(out).size < 1000) throw new Error("PDF gagal dibuat.");
  const pdf = fs.readFileSync(out, "latin1");
  const pages = (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
  return { out: path.resolve(out), pages, type: /work/i.test(fm.type || "") ? "Workbook" : "Cheatsheet", title: fm.title };
}

module.exports = { makeCheatsheet };

if (require.main === module) {
  const argv = process.argv.slice(2);
  const opt = (n) => { const a = argv.find((x) => x.startsWith("--" + n + "=")); return a ? a.slice(n.length + 3).replace(/^"|"$/g, "") : ""; };
  const md = argv.find((a) => !a.startsWith("--"));
  const out = opt("out");
  if (!md || !out) { console.error("Pemakaian: node scripts/make-cheatsheet.js <isi.md> --out=<file.pdf> [--png=<halaman1.png>]"); process.exit(1); }
  if (!/\.pdf$/i.test(out)) { console.error("Output wajib .pdf"); process.exit(1); }
  makeCheatsheet({ md: path.resolve(md), out, png: opt("png") })
    .then((r) => {
      console.log(`${r.type} dibuat: ${r.out} (${r.pages} halaman)`);
      if (r.type === "Cheatsheet" && r.pages > 2) console.warn("⚠ Cheatsheet lebih dari 2 halaman — ringkas isinya.");
    })
    .catch((e) => { console.error("Gagal membuat PDF: " + e.message); process.exit(1); });
}
