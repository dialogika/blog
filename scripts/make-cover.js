#!/usr/bin/env node
/**
 * Cover otomatis bergaya Dialogika (1200×630, WebP)
 * =================================================
 * Dipakai scripts/import-markdown.js kalau artikel tidak punya gambar utama,
 * supaya setiap artikel selalu punya thumbnail & og:image.
 *
 *   node scripts/make-cover.js --judul="Judul Artikel" --kategori="Public Speaking" --out=assets/pictures/<slug>/cover.webp
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const LOGO = path.join(ROOT, "assets/img/white-logo.webp");
const W = 1200, H = 630;
const NAVY = "#0b2b6a", NAVY_DARK = "#071d49", YELLOW = "#f0a500";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Bungkus judul per baris berdasarkan perkiraan lebar karakter.
function wrap(text, maxChars) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = []; let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars && line) { lines.push(line); line = w; }
    else line = (line + " " + w).trim();
  }
  if (line) lines.push(line);
  return lines;
}

function layout(title) {
  // Pilih ukuran huruf terbesar yang muat maksimal 4 baris.
  for (const size of [68, 62, 56, 50, 46]) {
    const maxChars = Math.floor(980 / (size * 0.56));
    const lines = wrap(title, maxChars);
    if (lines.length <= 4) return { size, lines };
  }
  const lines = wrap(title, 38);
  return { size: 44, lines: lines.slice(0, 4).map((l, i, a) => (i === 3 && lines.length > 4 ? l + "…" : l)) };
}

async function makeCover({ title, category, out }) {
  const sharp = require("sharp");
  const { size, lines } = layout(title);
  const lineH = Math.round(size * 1.18);
  const blockH = lines.length * lineH;
  const startY = Math.round(330 - blockH / 2 + size * 0.85);
  const titleSvg = lines.map((l, i) =>
    `<text x="96" y="${startY + i * lineH}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="800" font-size="${size}" fill="#ffffff">${esc(l)}</text>`).join("");
  const cat = esc(String(category || "Blog Dialogika").toUpperCase());
  const catW = Math.round(cat.length * 13.5 + 48);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${NAVY}"/><stop offset="1" stop-color="${NAVY_DARK}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="1090" cy="80" r="230" fill="#ffffff" fill-opacity="0.04"/>
  <circle cx="1150" cy="600" r="160" fill="${YELLOW}" fill-opacity="0.10"/>
  <rect x="0" y="0" width="14" height="${H}" fill="${YELLOW}"/>
  <rect x="96" y="70" rx="20" ry="20" width="${catW}" height="40" fill="${YELLOW}"/>
  <text x="${96 + catW / 2}" y="97" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="20" letter-spacing="2" fill="${NAVY_DARK}">${cat}</text>
  ${titleSvg}
  <text x="${W - 96}" y="572" text-anchor="end" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="600" font-size="22" fill="#ffffff" fill-opacity="0.85">www.dialogika.co/blog</text>
</svg>`;

  const layers = [];
  if (fs.existsSync(LOGO)) layers.push({ input: await sharp(LOGO).resize({ width: 230 }).toBuffer(), top: 528, left: 96 });
  const buf = await sharp(Buffer.from(svg)).composite(layers).png().toBuffer();
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(buf).webp({ quality: 85 }).toFile(out);
  return out;
}

module.exports = { makeCover };

if (require.main === module) {
  const opt = (n) => { const a = process.argv.find((x) => x.startsWith("--" + n + "=")); return a ? a.slice(n.length + 3) : ""; };
  const title = opt("judul"), out = opt("out");
  if (!title || !out) { console.error('Pemakaian: node scripts/make-cover.js --judul="..." --kategori="..." --out=path.webp'); process.exit(1); }
  makeCover({ title, category: opt("kategori"), out: path.resolve(out) })
    .then((f) => console.log("Cover dibuat: " + f))
    .catch((e) => { console.error("Gagal membuat cover: " + e.message); process.exit(1); });
}
