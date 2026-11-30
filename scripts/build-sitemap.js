/**
 * Buat sitemap.xml untuk www.dialogika.co/blog/
 * ==============================================
 *   node scripts/build-sitemap.js
 *
 * Sumber: assets/data/articles.json (hanya artikel yang file <slug>.html-nya ada di root repo).
 * Halaman kategori tanpa artikel tidak dimasukkan.
 * Otomatis dijalankan oleh scripts/generate-article.js.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SITE = "https://www.dialogika.co/blog/";
const CATEGORIES = {
  "Communication": "communication/",
  "Public Speaking": "public-speaking/",
  "Self Development": "self-development/",
  "Mental Health": "mental-health/",
};

function xmlEscape(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function isoDate(value) {
  const d = new Date(value); // "3 Sep 2024" → tengah malam waktu lokal; pakai tanggal lokal, bukan UTC
  if (isNaN(d)) return "";
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function buildSitemap() {
  const articles = JSON.parse(fs.readFileSync(path.join(ROOT, "assets", "data", "articles.json"), "utf8"))
    .filter((a) => a && a.slug && fs.existsSync(path.join(ROOT, a.slug + ".html")));

  const latest = articles.map((a) => isoDate(a.updated || a.date)).filter(Boolean).sort().pop() || "";
  const urls = [
    { loc: SITE, lastmod: latest },
    { loc: SITE + "artikel/", lastmod: latest },
  ];

  for (const [name, dir] of Object.entries(CATEGORIES)) {
    const list = articles.filter((a) => a.category === name);
    if (!list.length) continue;
    urls.push({ loc: SITE + dir, lastmod: list.map((a) => isoDate(a.date)).filter(Boolean).sort().pop() || "" });
  }

  articles
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .forEach((a) => urls.push({ loc: SITE + encodeURIComponent(a.slug), lastmod: isoDate(a.updated || a.date) }));

  const body = urls
    .map((u) => "  <url>\n    <loc>" + xmlEscape(u.loc) + "</loc>" + (u.lastmod ? "\n    <lastmod>" + u.lastmod + "</lastmod>" : "") + "\n  </url>")
    .join("\n");
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + "\n</urlset>\n";
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), xml, "utf8");
  return urls.length;
}

module.exports = { buildSitemap };

if (require.main === module) {
  console.log("sitemap.xml: " + buildSitemap() + " URL");
}
