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
 *   - gambar lokal di Markdown → assets/pictures/<slug>/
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
  console.log(fs.readFileSync(__filename, "utf8").split("\n").slice(2, 36).map((l) => l.replace(/^ \* ?/, "")).join("\n"));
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
const slug = slugify(opt("slug") || fm.slug || path.basename(mdPath, ".md"));
if (RESERVED_SLUGS.has(slug)) fail(`slug "${slug}" bentrok dengan halaman lain.`);

let category = opt("kategori") || fm.site_category || fm.kategori_blog || "";
if (!category) {
  const c = String(fm.category || (Array.isArray(fm.categories) ? fm.categories[0] : fm.categories) || "").trim();
  category = SITE_CATEGORIES.find((s) => s.toLowerCase() === c.toLowerCase()) ||
    TOPIC_MAP[String(fm.topic || "").toLowerCase()] || CATEGORY_MAP[c.toLowerCase()] || "";
  if (category && c && category.toLowerCase() !== c.toLowerCase()) warnings.push(`Kategori "${c}"${fm.topic ? " / topik \"" + fm.topic + "\"" : ""} dipetakan ke "${category}". Ganti dengan --kategori bila kurang pas.`);
}
if (!SITE_CATEGORIES.includes(category)) fail(`kategori tidak dikenal: "${category}". Pakai --kategori= salah satu: ${SITE_CATEGORIES.join(", ")}`);

const date = toDate(opt("tanggal") || fm.date || fm.published || fm.publishedAt || fm.engine_run) || new Date().toISOString().slice(0, 10);
const author = opt("penulis") || (typeof fm.author === "string" ? fm.author : fm.author && fm.author.name) || "Dialogika";
const metaDescription = String(fm.meta_description || fm.description || fm.excerpt || "").trim();
if (!metaDescription) warnings.push("meta description kosong — diambil otomatis dari paragraf pertama.");
const keywordList = [fm.primary_keyword, ...list(fm.secondary_keywords), ...list(fm.keywords)].filter(Boolean);
const OBSIDIAN_TAGS = new Set(["review", "plan", "draft", "idea", "done"]);
const tags = list(fm.blog_tags).length ? list(fm.blog_tags)
  : (keywordList.length ? keywordList : list(fm.tags).filter((t) => !OBSIDIAN_TAGS.has(t.toLowerCase()))).slice(0, 6);
if (String(fm.status || "").toLowerCase() === "draft") warnings.push('Status di Markdown masih "draft" — artikel akan tayang begitu file HTML-nya di-push.');

// ---------- gambar ----------
const picturesDir = `assets/pictures/${slug}/`;
const dry = flag("dry-run");
function placeImage(src, preferName) {
  const abs = path.resolve(mdDir, decodeURIComponent(src));
  if (!fs.existsSync(abs)) { warnings.push("Gambar tidak ditemukan: " + src); return null; }
  const ext = path.extname(abs).toLowerCase();
  const name = (preferName || slugify(path.basename(abs, ext)) || "gambar") + ext;
  const size = fs.statSync(abs).size;
  if (size > 500 * 1024) warnings.push(`Gambar ${name} ${(size / 1024).toFixed(0)} KB — sebaiknya dikompres (< 300 KB).`);
  if (!dry) { fs.mkdirSync(path.join(ROOT, picturesDir), { recursive: true }); fs.copyFileSync(abs, path.join(ROOT, picturesDir, name)); }
  return picturesDir + name;
}
body = body.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (m, alt, src) => {
  if (/^https?:\/\//i.test(src)) { warnings.push("Gambar dari situs luar (hotlink): " + src); return m; }
  const p = placeImage(src); return p ? `![${alt}](${p})` : "";
});

let heroSrc = opt("gambar") || fm.image || fm.hero || fm.cover_image || fm.coverImage || fm.thumbnail || fm.og_image || "";
if (!heroSrc) {
  const h = fs.readdirSync(mdDir).find((f) => /^hero\.(jpe?g|png|webp)$/i.test(f));
  if (h) heroSrc = h;
}
let featuredImage = "";
if (/^https?:\/\//i.test(heroSrc)) { featuredImage = heroSrc; warnings.push("Gambar utama dari situs luar (hotlink): " + heroSrc); }
else if (heroSrc) { const p = placeImage(heroSrc, "cover"); if (p) featuredImage = SITE + p; }
const needCover = !featuredImage;
if (needCover) featuredImage = SITE + picturesDir + "cover.webp";

// ---------- HTML ----------
const contentHtml = marked.parse(body.trim(), { gfm: true, breaks: false })
  .replace(/<a href="(https?:\/\/(?!(www\.)?dialogika\.co)[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"')
  .replace(/<img /g, '<img loading="lazy" ');

const input = {
  slug, title, metaDescription, keywords: keywordList.join(", "), category, date, author,
  featuredImage, ogTitle: noColon(fm.seo_title), contentHtml, tags, takeaways, faqs, sources,
};

(async () => {
  console.log(`Sumber    : ${mdPath}`);
  console.log(`Isi       : ${takeaways.length} key takeaways, ${faqs.length} FAQ, ${sources.length} referensi`);
  if (needCover) {
    if (!dry) await makeCover({ title, category, out: path.join(ROOT, picturesDir, "cover.webp") });
    warnings.push(`Tidak ada gambar utama — cover Dialogika dibuat otomatis: ${picturesDir}cover.webp (ganti dengan --gambar=<file> kalau punya foto).`);
  }
  const res = generateArticle(input, { force: flag("force"), dryRun: dry });
  if (warnings.length) console.log("\nCatatan:\n  - " + warnings.join("\n  - "));
  if (res && res.written) console.log(`\nURL setelah di-push: ${SITE}${res.slug}`);
})().catch((e) => fail(e.message));
