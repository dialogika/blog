/**
 * BlogGenerator — Global Namespace & Configuration
 * =================================================
 * Single source of truth for constants used across all generator modules.
 */
(function () {
  "use strict";

  window.BlogGenerator = window.BlogGenerator || {};

  BlogGenerator.Config = {
    /* Base URL used for canonical links and JSON-LD */
    baseUrl: "https://www.dialogika.co/blog/",

    /* Badge types available in the editor toolbar */
    badges: ["Kritis", "Waspada"],

    /* Default categories shown in the category dropdown (Dialogika's 4 categories) */
    categories: [
      "Public Speaking",
      "Self Development",
      "Mental Health",
      "Communication",
    ],

    /* Category → category page URL (relatif dari halaman artikel di root repo) */
    categoryUrls: {
      "Public Speaking": "public-speaking/",
      "Self Development": "self-development/",
      "Mental Health": "mental-health/",
      "Communication": "communication/",
    },

    /* Social media links used in the generated template (static) */
    social: {
      instagram: "https://www.instagram.com/dialogika.co",
      tiktok: "https://www.tiktok.com/@dialogika_co",
      youtube: "https://youtube.com/@dialogika_co",
      linkedin: "https://www.linkedin.com/company/dialogika",
      facebook: "https://www.facebook.com/dialogika.co",
      whatsapp: "https://wa.me/+6285162992597",
    },

    /* URL artikel di assets/data/articles.json → https://www.dialogika.co/blog/<slug> */
    articleUrlPrefix: "https://www.dialogika.co/blog/",

    /* Lokasi articles.json (relatif dari admin/index.html) */
    articlesJsonPath: "../assets/data/articles.json",

    /* Lokasi file di repo GitHub (gambar, cheatsheet, foto profil).
       URL publik = assetsBaseUrl + path. Dipakai URL lengkap supaya sama
       di semua halaman (beranda, kategori, artikel) dan valid untuk og:image. */
    assetsBaseUrl: "https://www.dialogika.co/blog/",
    picturesDir: "assets/pictures/",
    filesDir: "assets/files/",
    authorPhotosDir: "assets/images/author/",

    /* Template path (relative to admin/index.html) */
    templatePath: "template/blog-template.html",

    /* Default author */
    defaultAuthor: "Dialogika",
  };
})();
