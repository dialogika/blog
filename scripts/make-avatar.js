#!/usr/bin/env node
/**
 * Avatar penulis (160×160 WebP) + daftar di assets/data/authors.json
 * ==================================================================
 *   node scripts/make-avatar.js assets/images/author/<foto>.jpg --nama="Nama Lengkap Penulis" [--nama="Variasi Nama"]
 *
 * - Di macOS, wajah dideteksi otomatis (scripts/face-box.swift, framework Vision) supaya
 *   avatar terpusat di wajah; di sistem lain dipakai potongan otomatis sharp ("attention").
 * - Hasil: assets/images/author/avatar/<nama-file>.webp, lalu nama penulis (persis seperti di
 *   artikel; boleh beberapa --nama untuk variasi ejaan) dipetakan ke avatar itu.
 * - Foto tampil di lingkaran inisial penulis (atas artikel & kotak penulis) lewat assets/js/blog-firebase.js.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const MAP = path.join(ROOT, "assets/data/authors.json");
const slug = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function faceBox(file) {
  if (process.platform !== "darwin") return null;
  try {
    const out = execFileSync("swift", [path.join(__dirname, "face-box.swift"), file], { encoding: "utf8", timeout: 120000, stdio: ["ignore", "pipe", "ignore"] }).trim();
    const [, W, H, x, y, w, h] = out.split("\t");
    return h ? { W: +W, H: +H, x: +x, y: +y, w: +w, h: +h } : null;
  } catch (e) { return null; }
}

async function makeAvatar(file) {
  const sharp = require("sharp");
  const out = path.join(ROOT, "assets/images/author/avatar", slug(path.basename(file).replace(/\.[^.]+$/, "")) + ".webp");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const f = faceBox(file);
  let img = sharp(file).rotate();
  if (f) {
    const side = Math.min(f.W, f.H, Math.round(Math.max(f.w, f.h) * 2.4));
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2 + f.h * 0.12;
    const left = Math.round(Math.min(Math.max(cx - side / 2, 0), f.W - side));
    const top = Math.round(Math.min(Math.max(cy - side / 2, 0), f.H - side));
    img = img.extract({ left, top, width: side, height: side }).resize(160, 160);
  } else {
    img = img.resize(160, 160, { fit: "cover", position: sharp.strategy.attention });
  }
  await img.webp({ quality: 82 }).toFile(out);
  return { out, face: !!f };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const file = argv.find((a) => !a.startsWith("--"));
  const names = argv.filter((a) => a.startsWith("--nama=")).map((a) => a.slice(7).replace(/^"|"$/g, "")).filter(Boolean);
  if (!file || !names.length) { console.error('Pemakaian: node scripts/make-avatar.js <foto> --nama="Nama Lengkap"'); process.exit(1); }
  makeAvatar(path.resolve(file)).then(({ out, face }) => {
    const data = fs.existsSync(MAP) ? JSON.parse(fs.readFileSync(MAP, "utf8")) : { photos: {} };
    data.photos = data.photos || {};
    const rel = path.relative(ROOT, out).split(path.sep).join("/");
    names.forEach((n) => { data.photos[slug(n)] = rel; });
    data.photos = Object.fromEntries(Object.entries(data.photos).sort());
    fs.writeFileSync(MAP, JSON.stringify(data, null, 2) + "\n");
    console.log(`Avatar: ${rel} (${face ? "terpusat di wajah" : "potongan otomatis"}) → ${names.join(", ")}`);
  }).catch((e) => { console.error("Gagal: " + e.message); process.exit(1); });
}
module.exports = { makeAvatar };
