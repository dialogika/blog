#!/usr/bin/env node
/**
 * Jembatan Markdown → artikel blog Dialogika
 * ==========================================
 * Mengubah artikel Markdown (hasil /dialogika-blog-engine atau /blog write dari
 * claude-blog) menjadi <slug>.html dengan template Dialogika, lalu memperbarui
 * assets/data/articles.json dan sitemap.xml — sama seperti scripts/generate-article.js.
 *
 * Pemakaian (dari root repo):
 *   node scripts/import-markdown.js "<path/ke/artikel.md>" --dry-run
 *   node scripts/import-markdown.js "<path/ke/artikel.md>" --gambar="<path/hero.jpg>"
 *
 * Opsi:
 *   --kategori="Public Speaking"   paksa kategori blog (Communication, Public Speaking,
 *                                  Self Development, Mental Health)
 *   --gambar=<file>                gambar utama (thumbnail + og:image); disalin ke
 *                                  assets/pictures/<slug>/
 *   --slug=<slug>  --tanggal=YYYY-MM-DD  --penulis="Nama"
 *   --upgrade=<slug-lama>          tulis ulang artikel lama di URL yang sama (mis. ada
 *                                  penelitian baru); tanggal terbit tetap, + "Diperbarui"
 *   --download=<file.pdf>          cheatsheet/workbook PDF → assets/files/<slug>/ + form download
 *                                  (atau frontmatter download: {file, title, description})
 *   --izinkan-klaim                lewati cek klaim (harga/promo/alumni) bila klaimnya benar
 *   --dry-run                      cek saja, tidak menulis file
 *   --force                        timpa <slug>.html yang sudah ada
 *
 * Aturan otomatis (sama dengan aturan di skill /dialogika-blog-engine):
 *   - placeholder [CERITA ...], [IMAGE], [CHART], [INTERNAL-LINK], dll. → dihapus
 *   - baris "Baca Juga ... (link menyusul)" → dihapus
 *   - judul tanpa titik dua: "A: B" → "A - B"
 *   - selalu ada gambar utama: --gambar / frontmatter image / hero.* di folder .md,
 *     kalau tidak ada → cover Dialogika dibuat otomatis (scripts/make-cover.js)
 *
 * Yang dilakukan:
 *   - frontmatter → judul, slug, meta description, keyword, tanggal, penulis, kategori
 *   - "Key Takeaways" (blockquote atau bagian ##) → kotak Key Takeaways template
 *   - bagian "## FAQ" (### pertanyaan) → accordion FAQ + schema FAQPage
 *   - bagian "## Referensi/Sumber" (daftar "Judul: URL") → kotak Sumber & Referensi
 *   - gambar lokal di Markdown → assets/pictures/<slug>/*.webp (dikompres ≤1200px, < 300 KB)
 *   - alt text dipastikan memuat judul artikel; ![alt](foto.jpg "Foto: X / Unsplash") → caption kredit
 *   - gambar dari situs luar (hotlink) → ditolak
 *   - peringatan kanibalisasi bila judul/keyword mirip artikel yang sudah tayang
 *   - internal link ke artikel yang tidak ada → ditolak; < 3 internal link → peringatan
 *   - kategori Mental Health tanpa kalimat rujukan ke psikolog → peringatan
 *   - slug artikel baru: 3–7 kata, tanpa kata pengisi/"teori"/tanggal → ditolak
 *   - link WhatsApp → nomor resmi + pesan berisi judul; harga/promo/alumni/janji hasil → ditolak
 *   - baris "Baca Juga ... (link menyusul)" dibuang, kandidat artikel ditampilkan
 */
"use strict";

const fs = require("fs");
const path = require("path");
const yaml = require("js-yaml");
const { marked } = require("marked");
const { generateArticle, RESERVED_SLUGS } = require("./generate-article.js");
const { makeCover } = require("./make-cover.js");

const ROOT = path.resolve(__dirname, "..");
const SITE = "https://www.dialogika.co/blog/";
const SITE_CATEGORIES = ["Communication", "Public Speaking", "Self Development", "Mental Health"];

// Kategori Topic Bank (dialogika-blog-engine) → kategori blog.
const CATEGORY_MAP = {
  "public speaking": "Public Speaking",
  career: "Self Development",
  problem: "Self Development",
  relasi: "Communication",
  psychology: "Mental Health",
  komunikasi: "Communication",
};
// Topik "Problem" yang sebenarnya soal tampil bicara → Public Speaking.
const TOPIC_MAP = {
  "deg-degan": "Public Speaking", "demam panggung": "Public Speaking", ngeblank: "Public Speaking",
  gagap: "Public Speaking", takut: "Public Speaking", latah: "Public Speaking",
  "miss komunikasi": "Communication", introvert: "Self Development",
};

const PLACEHOLDER_RE = /\[(CERITA|IMAGE|GAMBAR|FOTO|CHART|INTERNAL-LINK|TODO|TBD)\b[^\]]*\]/gi;

// ---------- argumen ----------
const argv = process.argv.slice(2);
const flag = (n) => argv.includes("--" + n);
const opt = (n) => { const a = argv.find((x) => x.startsWith("--" + n + "=")); return a ? a.slice(n.length + 3).replace(/^"|"$/g, "") : ""; };
const mdArg = argv.find((a) => !a.startsWith("--"));
const warnings = [];
const fail = (m) => { console.error("GAGAL: " + m); process.exit(1); };

if (!mdArg || flag("help")) {
  console.log(fs.readFileSync(__filename, "utf8").split("\n").slice(2, 48).map((l) => l.replace(/^ \* ?/, "")).join("\n"));
  process.exit(mdArg ? 0 : 1);
}
const mdPath = path.resolve(mdArg);
if (!fs.existsSync(mdPath)) fail("file Markdown tidak ditemukan: " + mdPath);
const mdDir = path.dirname(mdPath);

// ---------- helper ----------
const slugify = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
function plain(md) { // markdown inline → teks polos
  return String(md || "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2").replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/`([^`]*)`/g, "$1").replace(/\s+/g, " ").trim();
}
function toDate(v) {
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
  const s = String(v || "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/); // "3 Sep 2024" (format articles.json)
  if (m && MON[m[2].toLowerCase()]) return `${m[3]}-${String(MON[m[2].toLowerCase()]).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return "";
}
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => String(x).trim()).filter(Boolean);

// ---------- baca file ----------
const raw = fs.readFileSync(mdPath, "utf8").replace(/\r\n/g, "\n");
const fmMatch = raw.match(/^---\n([\s\S]*?)\n---\n?/);
const fm = fmMatch ? yaml.load(fmMatch[1]) || {} : {};
let body = fmMatch ? raw.slice(fmMatch[0].length) : raw;

body = body.replace(/<!--[\s\S]*?-->/g, "");               // penanda information-gain, komentar
const h1 = body.match(/^#\s+(.+)$/m);
body = body.replace(/^#\s+.+\n?/m, "");                     // H1 sudah dibuat template

// ---------- bagian khusus ----------
function takeSection(re) { // ambil bagian "## <judul>" sampai "## " berikutnya
  const lines = body.split("\n"); let start = -1, end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (start < 0 && /^##\s+/.test(lines[i]) && re.test(lines[i].replace(/^##\s+/, "").trim())) { start = i; continue; }
    if (start >= 0 && /^##\s+/.test(lines[i])) { end = i; break; }
  }
  if (start < 0) return null;
  const content = lines.slice(start + 1, end).join("\n");
  body = lines.slice(0, start).concat(lines.slice(end)).join("\n");
  return content;
}

// Key Takeaways: blockquote "> **Key Takeaways**" atau bagian "## Key Takeaways"
let takeaways = [];
body = body.replace(/^>\s*\*\*(Key Takeaways|Poin Penting|Ringkasan)\*\*\s*\n((?:>.*\n?)+)/im, (m, t, rest) => {
  takeaways = rest.split("\n").map((l) => l.replace(/^>\s?/, "")).filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => plain(l.replace(/^\s*[-*]\s+/, "")));
  return "";
});
if (!takeaways.length) {
  const kt = takeSection(/^(key takeaways|poin penting|ringkasan)$/i);
  if (kt) takeaways = kt.split("\n").filter((l) => /^\s*[-*]\s+/.test(l)).map((l) => plain(l.replace(/^\s*[-*]\s+/, "")));
}

// FAQ
const faqs = [];
const faqMd = takeSection(/^(faq|pertanyaan yang sering diajukan|frequently asked questions|tanya jawab)/i);
if (faqMd) {
  faqMd.split(/^###\s+/m).slice(1).forEach((block) => {
    const [q, ...rest] = block.split("\n");
    const answer = plain(rest.join(" "));
    if (q.trim() && answer) faqs.push({ question: plain(q), answer });
  });
}

// Referensi
const sources = [];
const refMd = takeSection(/^(referensi|sumber|sumber & referensi|references|sources|daftar pustaka)/i);
if (refMd) {
  refMd.split("\n").filter((l) => /^\s*[-*\d.]+\s+/.test(l)).forEach((l) => {
    const text = l.replace(/^\s*(?:[-*]|\d+\.)\s+/, "");
    const md = text.match(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/);
    const url = md ? md[2] : (text.match(/https?:\/\/[^\s)]+/) || [])[0];
    if (!url) return;
    const title = plain(md ? md[1] : text.replace(/\(?ringkasan[^)]*\)?/gi, "").replace(/https?:\/\/[^\s)]+/g, "").replace(/[:\s–-]+$/, ""));
    sources.push({ url: url.replace(/[.,;]+$/, ""), title: title || url });
  });
}

// ---------- placeholder & "Baca Juga" ----------
const articles = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/data/articles.json"), "utf8"));
function candidates(title) {
  const words = new Set(slugify(title).split("-").filter((w) => w.length > 3));
  return articles.map((a) => [a, slugify(a.title).split("-").filter((w) => words.has(w)).length])
    .filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([a]) => `${a.title} → ${SITE}${a.slug}`);
}
body = body.replace(/^.*\(link menyusul\).*\n?/gim, (line) => {
  const t = plain(line).replace(/^Baca Juga:?\s*/i, "").replace(/\(link menyusul\)/i, "").trim();
  const c = candidates(t);
  warnings.push(`"Baca Juga: ${t}" dibuang (link belum ada).` + (c.length ? " Kandidat: " + c.join(" | ") : ""));
  return "";
});
let removedPlaceholders = 0;
body = body.split(/\n{2,}/).map((para) => {
  if (!PLACEHOLDER_RE.test(para)) return para;
  PLACEHOLDER_RE.lastIndex = 0;
  const rest = para.replace(PLACEHOLDER_RE, "").trim();
  removedPlaceholders += (para.match(PLACEHOLDER_RE) || []).length;
  return rest.replace(/^[-*>\s]*$/, "");
}).filter((p) => p.trim()).join("\n\n");
if (removedPlaceholders) warnings.push(`${removedPlaceholders} placeholder ([CERITA ...], [IMAGE], dll.) dihapus.`);

// ---------- metadata ----------
const noColon = (t) => String(t || "").replace(/\s*:\s*/g, " - ").replace(/\s+-\s+-\s+/g, " - ").trim();
const rawTitle = String(fm.title || (h1 && h1[1]) || "").trim();
if (!rawTitle) fail("judul tidak ditemukan (frontmatter title atau # Judul).");
const title = noColon(rawTitle);
if (title !== rawTitle) warnings.push(`Judul diubah tanpa titik dua: "${title}"`);
// Mode upgrade: artikel lama ditulis ulang (mis. ada penelitian baru) di URL yang sama.
// Slug lama dicocokkan apa adanya dulu (slug lama bisa berisi "---" yang akan hilang bila di-slugify).
const upgradeRaw = String(opt("upgrade") || fm.upgrade_of || "").trim().toLowerCase();
const oldEntry = upgradeRaw ? (articles.find((a) => a.slug === upgradeRaw) || articles.find((a) => a.slug === slugify(upgradeRaw))) : null;
const upgradeOf = oldEntry ? oldEntry.slug : slugify(upgradeRaw);
if (upgradeOf && !oldEntry) fail(`--upgrade: artikel "${upgradeOf}" tidak ada di articles.json.`);
const slug = upgradeOf || slugify(opt("slug") || fm.slug || fm.primary_keyword || rawTitle);
// Aturan slug (artikel baru saja; slug lama tidak pernah diubah supaya link tidak putus)
const SLUG_FILLER = new Set("yuk simak ini dia nih loh lho dong sih kok ayo banget berikut guys wajib kepo".split(" "));
if (!upgradeOf) {
  const parts = slug.split("-").filter(Boolean);
  const bad = parts.filter((w) => SLUG_FILLER.has(w));
  const problems = [];
  if (parts.length < 3 || parts.length > 7) problems.push(`${parts.length} kata (harus 3–7)`);
  if (bad.length) problems.push(`kata pengisi: ${bad.join(", ")}`);
  if (parts.includes("teori")) problems.push('ada "teori" (nama teori jangan di slug)');
  if (/^\d{4}-\d{2}-\d{2}$|\d{4}-\d{2}-\d{2}/.test(slug)) problems.push("ada tanggal");
  if (problems.length) fail(`slug "${slug}" tidak sesuai aturan — ${problems.join("; ")}.\n  Tulis slug: di frontmatter, mis. "cara-mengatasi-ngeblank-saat-presentasi" (biasanya = primary keyword).`);
  if (fs.existsSync(path.join(ROOT, slug + ".html")) && !flag("force"))
    fail(`slug "${slug}" sudah dipakai artikel lain. Pakai --upgrade=${slug} kalau memang mau memperbarui artikel itu.`);
}
if (RESERVED_SLUGS.has(slug)) fail(`slug "${slug}" bentrok dengan halaman lain.`);

let category = opt("kategori") || fm.site_category || fm.kategori_blog || "";
if (!category) {
  const c = String(fm.category || (Array.isArray(fm.categories) ? fm.categories[0] : fm.categories) || "").trim();
  category = SITE_CATEGORIES.find((s) => s.toLowerCase() === c.toLowerCase()) ||
    TOPIC_MAP[String(fm.topic || "").toLowerCase()] || CATEGORY_MAP[c.toLowerCase()] || "";
  if (category && c && category.toLowerCase() !== c.toLowerCase()) warnings.push(`Kategori "${c}"${fm.topic ? " / topik \"" + fm.topic + "\"" : ""} dipetakan ke "${category}". Ganti dengan --kategori bila kurang pas.`);
}
if (!SITE_CATEGORIES.includes(category)) fail(`kategori tidak dikenal: "${category}". Pakai --kategori= salah satu: ${SITE_CATEGORIES.join(", ")}`);

const today = new Date().toISOString().slice(0, 10);
const date = oldEntry ? toDate(oldEntry.date) || fail(`tanggal artikel lama tidak terbaca: ${oldEntry.date}`) // tanggal terbit asli tetap
  : toDate(opt("tanggal") || fm.date || fm.published || fm.publishedAt || fm.engine_run) || today;
const modifiedDate = oldEntry ? today : "";
if (oldEntry) warnings.push(`Mode upgrade: menimpa ${SITE}${slug} (terbit ${oldEntry.date}, diperbarui ${today}). URL lama tetap.`);

// ---------- kanibalisasi ----------
const STOP = new Set("cara saat untuk yang dengan agar tips panduan lengkap teori dari dalam pada atau adalah bagaimana kenapa mengapa simak yuk kamu kita bisa tidak jadi lebih biar supaya ini itu".split(" "));
// Kata dasar kasar: "ngeblank"/"nge-blank" → "blank", "mengatasinya" → "atasi", "berbicara" → "bicara".
const stem = (w) => {
  let x = w.replace(/(nya|kan|lah)$/, "");
  const p = x.match(/^(nge|meng|mem|men|ber|ter|pe|me|di)(.+)$/);
  if (p && p[2].length >= 5) x = p[2];
  return x;
};
const words = (t) => [...new Set(slugify(t).split("-").filter((w) => w.length > 3 && !STOP.has(w)).map(stem))];
const overlap = (A, B) => (A.length && B.size ? A.filter((w) => B.has(w)).length / Math.min(A.length, B.size) : 0);
const titleWords = words(title), pkWords = words(fm.primary_keyword || "");
const similar = upgradeOf ? [] : articles.filter((a) => a.slug !== slug).map((a) => {
  const B = new Set(words(a.title + " " + a.slug));
  const kw = pkWords.length ? pkWords.filter((w) => B.has(w)).length / pkWords.length : 0;
  return { a, score: Math.max(overlap(titleWords, B) * 0.9, kw) };
}).filter((x) => x.score >= 0.6).sort((x, y) => y.score - x.score).slice(0, 5);
if (similar.length) warnings.push("KANIBALISASI? Artikel mirip yang sudah tayang:\n      " +
  similar.map((x) => `${Math.round(x.score * 100)}% ${x.a.title} → ${SITE}${x.a.slug}`).join("\n      ") +
  "\n    Maksud pencarian sama → pakai --upgrade=<slug-lama>. Sudut berbeda → wajib tautkan ke artikel di atas.");
const author = opt("penulis") || (typeof fm.author === "string" ? fm.author : fm.author && fm.author.name) || "Dialogika";
const metaDescription = String(fm.meta_description || fm.description || fm.excerpt || "").trim();
if (!metaDescription) warnings.push("meta description kosong — diambil otomatis dari paragraf pertama.");
const keywordList = [fm.primary_keyword, ...list(fm.secondary_keywords), ...list(fm.keywords)].filter(Boolean);
const OBSIDIAN_TAGS = new Set(["review", "plan", "draft", "idea", "done"]);
const tags = list(fm.blog_tags).length ? list(fm.blog_tags)
  : (keywordList.length ? keywordList : list(fm.tags).filter((t) => !OBSIDIAN_TAGS.has(t.toLowerCase()))).slice(0, 6);
if (String(fm.status || "").toLowerCase() === "draft") warnings.push('Status di Markdown masih "draft" — artikel akan tayang begitu file HTML-nya di-push.');

// ---------- gambar ----------
// Aturan gambar (keputusan Ron 2026-11-30):
//   1. semua gambar di assets/pictures/<slug>/
//   2. dikompres otomatis → WebP, lebar maks 1200px, target < 300 KB
//   3. alt text wajib memuat judul artikel ("<Judul> - <keterangan>")
//   4. tanpa hotlink — gambar dari situs luar ditolak, harus diunduh dulu
//   5. lisensi jelas; kredit ditulis sebagai caption: ![alt](foto.jpg "Foto: Nama / Unsplash")
//   7. maks 1 gambar per bagian H2, total ±3–6 gambar
const picturesDir = `assets/pictures/${slug}/`;
const dry = flag("dry-run");
const imageJobs = []; // { abs, out, name }
const usedNames = new Set();
function placeImage(src, preferName) {
  const abs = path.resolve(mdDir, decodeURIComponent(src));
  if (!fs.existsSync(abs)) { warnings.push("Gambar tidak ditemukan (dibuang): " + src); return null; }
  let base = preferName || slugify(path.basename(abs, path.extname(abs))) || "gambar";
  for (let i = 2; usedNames.has(base); i++) base = (preferName || "gambar") + "-" + i;
  usedNames.add(base);
  const name = base + ".webp";
  imageJobs.push({ abs, out: path.join(ROOT, picturesDir, name), name });
  return picturesDir + name;
}
async function compressImage({ abs, out, name }) {
  const sharp = require("sharp");
  const src = sharp(abs, { animated: false }).rotate().resize({ width: 1200, withoutEnlargement: true });
  let buf;
  for (const quality of [82, 74, 66, 58, 50]) {
    buf = await src.clone().webp({ quality }).toBuffer();
    if (buf.length <= 300 * 1024) break;
  }
  if (buf.length > 300 * 1024) warnings.push(`Gambar ${name} tetap ${(buf.length / 1024).toFixed(0)} KB setelah dikompres.`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buf);
  return buf.length;
}
const altWithTitle = (alt, section) => {
  const a = plain(alt || "").replace(/\s+/g, " ").trim();
  if (a.toLowerCase().includes(title.toLowerCase())) return a;
  const extra = a || section;
  return extra && extra.toLowerCase() !== title.toLowerCase() ? `${title} - ${extra}` : title;
};
let section = "", perSection = {}, inlineCount = 0;
body = body.split("\n").map((line) => {
  const h2 = line.match(/^##\s+(.+)/);
  if (h2) { section = plain(h2[1]); return line; }
  return line.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (m, alt, src, credit) => {
    if (/^(https?:)?\/\//i.test(src)) fail(`gambar dari situs luar tidak boleh (hotlink): ${src}\n  Unduh dulu gambarnya (lisensi bebas), simpan di folder draft, lalu tulis ![alt](nama-file.jpg "Foto: Nama / Sumber").`);
    const p = placeImage(src); if (!p) return "";
    inlineCount++;
    perSection[section] = (perSection[section] || 0) + 1;
    const fixedAlt = altWithTitle(alt, section);
    if (fixedAlt !== plain(alt)) warnings.push(`Alt text ${path.basename(p)} → "${fixedAlt}"`);
    return `![${fixedAlt.replace(/[[\]]/g, "")}](${p}${credit ? ` "${credit.replace(/"/g, "'")}"` : ""})`;
  });
}).join("\n");
Object.entries(perSection).filter(([, n]) => n > 1).forEach(([s, n]) =>
  warnings.push(`Bagian "${s || "(pembuka)"}" punya ${n} gambar — aturannya maks 1 per bagian H2.`));
if (inlineCount > 6) warnings.push(`${inlineCount} gambar di isi artikel — aturannya sekitar 3–6.`);

let heroSrc = opt("gambar") || fm.image || fm.hero || fm.cover_image || fm.coverImage || fm.thumbnail || fm.og_image || "";
if (!heroSrc) {
  const h = fs.readdirSync(mdDir).find((f) => /^hero\.(jpe?g|png|webp)$/i.test(f));
  if (h) heroSrc = h;
}
if (/^(https?:)?\/\//i.test(heroSrc)) fail(`gambar utama dari situs luar tidak boleh (hotlink): ${heroSrc}\n  Unduh dulu, lalu pakai --gambar=<file>.`);
let featuredImage = "";
if (heroSrc) { const p = placeImage(heroSrc, "cover"); if (p) featuredImage = SITE + p; }
const needCover = !featuredImage;
if (needCover) featuredImage = SITE + picturesDir + "cover.webp";

// ---------- file download (cheatsheet/workbook) ----------
// frontmatter:  download: { file: "/path/cheatsheet.pdf", title: "...", description: "..." }
// atau --download=<file>. File disalin ke assets/files/<slug>/, penawaran dicatat di
// assets/data/downloads.json → form download (nama, email, WhatsApp) muncul di artikel.
const dlFm = fm.download && typeof fm.download === "object" ? fm.download : (fm.download ? { file: fm.download } : {});
const dlSrc = opt("download") || dlFm.file || "";
let download = null;
if (dlSrc) {
  if (/^(https?:)?\/\//i.test(dlSrc)) fail("file download harus file lokal (disimpan di repo), bukan link: " + dlSrc);
  const abs = path.resolve(mdDir, dlSrc);
  if (!fs.existsSync(abs)) fail("file download tidak ditemukan: " + abs);
  const ext = path.extname(abs).toLowerCase();
  if (ext !== ".pdf") fail(`file download wajib PDF (aturan cheatsheet/workbook), bukan ${ext}. Buat dengan scripts/make-cheatsheet.js.`);
  const size = fs.statSync(abs).size;
  if (size > 20 * 1024 * 1024) fail(`file download ${(size / 1048576).toFixed(1)} MB — maksimal 20 MB.`);
  if (size > 5 * 1024 * 1024) warnings.push(`File download ${(size / 1048576).toFixed(1)} MB — sebaiknya < 5 MB supaya cepat diunduh.`);
  const base = slugify(path.basename(abs, ext)) || "materi";
  const fileRel = `assets/files/${slug}/${base}${ext}`;
  download = {
    abs, fileRel,
    entry: {
      id: (slug.slice(0, 80) + "-" + base.slice(0, 39)).replace(/-+$/, ""),
      title: noColon(dlFm.title || `Download ${base.replace(/-/g, " ")}`),
      description: String(dlFm.description || "").trim(),
      file: fileRel,
      type: ext.slice(1).toUpperCase(),
      active: true,
    },
  };
}

// ---------- HTML ----------
const contentHtml = marked.parse(body.trim(), { gfm: true, breaks: false })
  .replace(/<a href="(https?:\/\/(?!(www\.)?dialogika\.co)[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"')
  // ![alt](src "kredit") → <figure> dengan caption kredit foto
  .replace(/<p><img src="([^"]+)" alt="([^"]*)" title="([^"]*)"\s*\/?><\/p>/g,
    '<figure class="article-figure"><img src="$1" alt="$2" loading="lazy" decoding="async"><figcaption>$3</figcaption></figure>')
  .replace(/<img (?![^>]*loading=)/g, '<img loading="lazy" decoding="async" ');

// ---------- CTA WhatsApp & klaim ----------
const WA_URL = "https://wa.me/6285162992597?text=" + encodeURIComponent(
  "haloo kak aku penasaran dengan program kelas di Dialogika\n- dari halaman blog dialogika " + title);
let waLinks = 0;
body = body.replace(/\]\((https?:\/\/(?:wa\.me\/\+?62\d+|api\.whatsapp\.com\/send\?phone=\+?62\d+)[^)\s]*)\)/gi, (m, u) => {
  if (!/6285162992597/.test(u)) fail(`link WhatsApp bukan nomor resmi Dialogika: ${u}`);
  waLinks++; return `](${WA_URL})`;
});
if (!waLinks) warnings.push("Penutup belum punya link konsultasi WhatsApp di isi artikel (kotak CTA di bawah artikel tetap ada).");
// Klaim yang tidak boleh dikarang: harga, diskon, promo, jumlah alumni/peserta, janji hasil.
const CLAIMS = [
  [/\bRp\.?\s?\d/i, "harga (Rp…)"],
  [/\b(diskon|potongan harga|cashback|gratis biaya|harga spesial)\b/i, "diskon/harga spesial"],
  [/\bpromo\b/i, "promo"],
  [/\b\d[\d.,]*\s*\+?\s*(ribu\s+|juta\s+)?(alumni|peserta|siswa|murid|member)\b/i, "jumlah alumni/peserta"],
  [/\b(dijamin|pasti berhasil|100\s?%\s*(berhasil|percaya diri|lancar))\b/i, "janji hasil"],
  [/\bgaransi\b(?!\s+(mengulang|ulang))/i, "garansi selain garansi mengulang"],
];
const plainBody = [body, ...takeaways, ...faqs.map((f) => f.question + " " + f.answer)].join("\n").replace(/\]\([^)]*\)/g, "]");
const claimHits = CLAIMS.filter(([re]) => re.test(plainBody)).map(([re, label]) => `${label}: "…${(plainBody.match(re) || [""])[0]}…"`);
if (claimHits.length && !flag("izinkan-klaim"))
  fail("ada klaim yang tidak boleh dikarang — " + claimHits.join("; ") +
    "\n  USP yang boleh: garansi mengulang, 10x pertemuan offline, 7x pertemuan online, 7 orang per kelas, grup WhatsApp." +
    "\n  Kalau klaimnya memang benar & dari Ron, jalankan ulang dengan --izinkan-klaim.");

// ---------- internal link & Mental Health ----------
const slugSet = new Set(articles.map((a) => a.slug));
const NON_ARTICLE = new Set(["artikel", "assets", "admin", "public-speaking", "communication", "mental-health", "self-development"]);
let internalLinks = 0;
for (const m of body.matchAll(/\]\((https?:\/\/(?:www\.)?dialogika\.co)?\/blog\/([^)\s#?"]*)/g)) {
  const target = decodeURIComponent(m[2]).replace(/\.html$/, "").replace(/\/+$/, "");
  if (!target || NON_ARTICLE.has(target.split("/")[0])) continue;
  if (!slugSet.has(target) && target !== slug) fail(`internal link ke artikel yang tidak ada: /blog/${target}`);
  internalLinks++;
}
if (internalLinks < 3) warnings.push(`Baru ${internalLinks} internal link ke artikel Dialogika — aturannya 3–5.`);
if (category === "Mental Health" && !/psikolog|psikiater|tenaga profesional|profesional kesehatan mental/i.test(body))
  warnings.push('Kategori Mental Health WAJIB ada kalimat rujukan, mis. "kalau berlanjut dan mengganggu keseharian, konsultasikan ke psikolog".');

const input = {
  modifiedDate,
  slug, title, metaDescription, keywords: keywordList.join(", "), category, date, author,
  featuredImage, ogTitle: noColon(fm.seo_title), contentHtml, tags, takeaways, faqs, sources,
};

(async () => {
  console.log(`Sumber    : ${mdPath}`);
  console.log(`Isi       : ${takeaways.length} key takeaways, ${faqs.length} FAQ, ${sources.length} referensi`);
  for (const job of imageJobs) {
    if (dry) { console.log(`Gambar    : ${job.name} (akan dikompres ke WebP ≤1200px)`); continue; }
    const bytes = await compressImage(job);
    console.log(`Gambar    : ${picturesDir}${job.name} (${(bytes / 1024).toFixed(0)} KB)`);
  }
  if (needCover) {
    if (!dry) await makeCover({ title, category, out: path.join(ROOT, picturesDir, "cover.webp") });
    warnings.push(`Tidak ada gambar utama — cover Dialogika dibuat otomatis: ${picturesDir}cover.webp (ganti dengan --gambar=<file> kalau punya foto).`);
  }
  const res = generateArticle(input, { force: flag("force") || !!oldEntry, dryRun: dry });
  if (download) {
    console.log(`Download  : ${download.fileRel} — "${download.entry.title}"`);
    if (!dry) {
      fs.mkdirSync(path.join(ROOT, path.dirname(download.fileRel)), { recursive: true });
      fs.copyFileSync(download.abs, path.join(ROOT, download.fileRel));
      const dlPath = path.join(ROOT, "assets/data/downloads.json");
      const all = fs.existsSync(dlPath) ? JSON.parse(fs.readFileSync(dlPath, "utf8")) : {};
      all[slug] = download.entry;
      fs.writeFileSync(dlPath, JSON.stringify(all, null, 2) + "\n");
    }
  }
  if (warnings.length) console.log("\nCatatan:\n  - " + warnings.join("\n  - "));
  if (res && res.written) console.log(`\nURL setelah di-push: ${SITE}${res.slug}`);
})().catch((e) => fail(e.message));
