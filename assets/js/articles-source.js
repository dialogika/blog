/**
 * Dialogika — Sumber Data Artikel
 * ================================
 * Satu pintu untuk semua halaman listing (beranda, arsip, kategori, artikel terkait):
 *   - Utama  : articles.json statis (ringan, di-cache, tidak memakai kuota Firestore).
 *   - Cadangan: Firestore, hanya kalau articles.json gagal dimuat / kosong.
 * Jangan balik urutannya: koleksi `articles` menyimpan HTML lengkap tiap artikel,
 * jadi memuat semuanya di setiap kunjungan = puluhan MB + ratusan read Firestore.
 *
 * Pemakaian:
 *   ArticlesSource.load("assets/data/articles.json").then(function (articles) { ... });
 */
(function () {
  "use strict";

  var script = document.currentScript;
  var ROOT = script && script.src ? new URL("../../", script.src).href : "/";

  function fetchJson(url) {
    return fetch(url, { cache: "no-cache" }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  /**
   * Seragamkan URL artikel agar selalu mengarah ke <ROOT><slug> (www.dialogika.co/blog/<slug>),
   * sehingga berfungsi baik di root domain (/), subfolder (/blog-dialogika/),
   * maupun preview lokal.
   */
  function normalizeUrls(list) {
    return (Array.isArray(list) ? list : []).map(function (article) {
      if (!article) return article;
      if (article.slug) {
        article.url = ROOT + encodeURIComponent(article.slug);
      } else if (typeof article.url === "string" && !/^https?:\/\//i.test(article.url)) {
        article.url = ROOT + article.url.replace(/^\/+/, "");
      }
      return article;
    });
  }

  function loadStatic(fallbackUrl) {
    return fetchJson(fallbackUrl).then(normalizeUrls);
  }

  function loadFirestore(options) {
    var hasFirebase = window.BlogDB && typeof window.BlogDB.loadArticles === "function";
    if (!hasFirebase || !window.BlogDB.isConfigured()) return Promise.resolve([]);
    return window.BlogDB.loadArticles(options).then(normalizeUrls).catch(function () { return []; });
  }

  var ArticlesSource = {
    load: function (fallbackUrl, options) {
      options = options || {};
      return loadStatic(fallbackUrl)
        .then(function (articles) {
          return articles && articles.length ? articles : loadFirestore(options);
        })
        .catch(function () {
          return loadFirestore(options);
        });
    },
  };

  window.ArticlesSource = ArticlesSource;
})();
