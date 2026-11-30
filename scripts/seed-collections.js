/**
 * Isi data awal collection pendukung (kategori, pengaturan situs, program, statistik).
 * Nilai diambil dari yang saat ini tertulis di kode (sidebar-promo.js, headerfooter.js,
 * dialogika-header.js, halaman kategori, articles.json).
 *
 *   node scripts/seed-collections.js            ← tulis (merge, tidak menimpa field lain)
 *   node scripts/seed-collections.js --dry-run
 *
 * Kredensial: scripts/serviceAccountKey.json atau GOOGLE_APPLICATION_CREDENTIALS.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const DRY = process.argv.includes("--dry-run");
const SERVICE_ACCOUNT = path.join(__dirname, "serviceAccountKey.json");
const ARTICLES = require(path.join(__dirname, "..", "assets", "data", "articles.json"));

function init() {
  const admin = require("firebase-admin");
  if (!admin.apps.length) {
    const p = fs.existsSync(SERVICE_ACCOUNT) ? SERVICE_ACCOUNT : "";
    admin.initializeApp(p
      ? { credential: admin.credential.cert(require(p)), projectId: "dialogika-blog" }
      : { credential: admin.credential.applicationDefault(), projectId: "dialogika-blog" });
  }
  return admin;
}

const CATEGORIES = [
  { slug: "communication", name: "Communication", order: 1 },
  { slug: "public-speaking", name: "Public Speaking", order: 2 },
  { slug: "self-development", name: "Self Development", order: 3 },
  { slug: "mental-health", name: "Mental Health", order: 4 },
];

async function main() {
  const admin = init();
  const db = admin.firestore();
  const now = admin.firestore.FieldValue.serverTimestamp();
  const writes = [];
  const set = (p, data) => writes.push([p, data]);

  for (const c of CATEGORIES) {
    set(`categories/${c.slug}`, {
      name: c.name, slug: c.slug, order: c.order, active: true,
      url: `/${c.slug}/`, description: "", seoTitle: `${c.name} - Blog Dialogika`,
      seoDescription: "", image: "",
      articleCount: ARTICLES.filter((a) => a.category === c.name).length,
      updatedAt: now,
    });
  }

  set("site_settings/general", {
    siteName: "Blog Dialogika",
    whatsappNumber: "+6285162992597",
    whatsappUrl: "https://wa.me/6285162992597",
    social: {
      instagram: "https://www.instagram.com/dialogika.co",
      linkedin: "https://www.linkedin.com/company/dialogika",
      facebook: "https://link.dialogika.co/facebook",
      twitter: "https://link.dialogika.co/twitter",
    },
    updatedAt: now,
  });

  set("site_settings/sidebar_promo", {
    active: true,
    badge: "Kelas Offline",
    location: "Yogyakarta & Bintaro",
    title: "Kuasai Panggung Nyata di First Class Public Speaking",
    description: "Latihan langsung bersama mentor Dialogika untuk melatih cara bicara, intonasi, jeda, dan kepercayaan diri saat tampil.",
    primaryBtn: { label: "Daftar / Konsultasi", href: "https://wa.me/6285162992597" },
    secondaryBtn: { label: "Lihat Detail Program", href: "https://www.dialogika.co/program/first-class.html" },
    programId: "first-class",
    updatedAt: now,
  });

  set("programs/first-class", {
    title: "First Class Public Speaking",
    type: "offline",
    location: "Yogyakarta & Bintaro",
    description: "Latihan langsung bersama mentor Dialogika untuk melatih cara bicara, intonasi, jeda, dan kepercayaan diri saat tampil.",
    url: "https://www.dialogika.co/program/first-class.html",
    image: "",
    categorySlugs: ["public-speaking"],
    articleSlugs: [],
    active: true,
    updatedAt: now,
  });

  for (const a of ARTICLES) {
    set(`article_stats/${a.slug}`, { views: 0, downloads: 0, comments: 0, updatedAt: now });
  }

  console.log(`${writes.length} dokumen akan ditulis${DRY ? " (dry run)" : ""}:`);
  const groups = {};
  writes.forEach(([p]) => (groups[p.split("/")[0]] = (groups[p.split("/")[0]] || 0) + 1));
  console.log(groups);
  if (DRY) return;

  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch();
    for (const [p, data] of writes.slice(i, i + 400)) {
      // article_stats: jangan reset angka yang sudah berjalan.
      if (p.startsWith("article_stats/")) {
        const zero = admin.firestore.FieldValue.increment(0);
        batch.set(db.doc(p), { views: zero, downloads: zero, comments: zero, updatedAt: data.updatedAt }, { merge: true });
      } else {
        batch.set(db.doc(p), data, { merge: true });
      }
    }
    await batch.commit();
  }
  console.log("Selesai.");
}

main().catch((e) => { console.error("Gagal:", e.message); process.exit(1); });
