/**
 * Dialogika — Sumber Data Artikel
 * ================================
 * Satu pintu untuk semua halaman listing (beranda, arsip, kategori, artikel terkait):
 *   - Utama    : articles.json statis (instan, ringan, tidak menunggu SDK Firebase).
 *   - Tambahan : koleksi ringan `article_index` di Firestore (tanpa HTML) dimuat
 *                di background lewat options.onUpdate agar artikel baru dari form writer
 *                muncul tanpa memperlambat halaman atau menimpa data statis terbaru.
 *   - Cadangan : `articles` di Firestore, hanya kalau articles.json gagal dimuat / kosong.
 *
 * Pemakaian:
 *   ArticlesSource.load("assets/data/articles.json", { onUpdate: fn }).then(function (articles) { ... });
 */
(function () {
  "use strict";

  var script = document.currentScript;
  var ROOT = script && script.src ? new URL("../../", script.src).href : "/";
  var MONTHS = {
    januari: 0, jan: 0, februari: 1, feb: 1, maret: 2, mar: 2,
    april: 3, apr: 3, mei: 4, may: 4, juni: 5, jun: 5,
    juli: 6, jul: 6, agustus: 7, aug: 7, agu: 7, agt: 7,
    september: 8, sep: 8, oktober: 9, okt: 9, oct: 9,
    november: 10, nov: 10, desember: 11, des: 11, dec: 11
  };

  function fetchJson(url) {
    return fetch(url, { cache: "no-cache" }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  function parseDateMs(value) {
    if (!value) return 0;
    var s = String(value).trim();
    var m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\.?\s+(\d{4})$/);
    if (m) {
      var mi = MONTHS[m[2].toLowerCase()];
      if (mi != null) return new Date(Number(m[3]), mi, Number(m[1])).getTime();
    }
    var t = new Date(s).getTime();
    return isNaN(t) ? 0 : t;
  }

  /**
   * Seragamkan URL artikel:
   *   - Artikel statis (`articles.json`) → <ROOT><slug>
   *   - Artikel dinamis Firestore → <ROOT>article.html?slug=<slug>
   */
  function normalizeUrls(list) {
    return (Array.isArray(list) ? list : []).map(function (article) {
      if (!article) return article;
      if (article.fromFirestore && article.slug) {
        article.url = ROOT + "article.html?slug=" + encodeURIComponent(article.slug);
      } else if (article.slug) {
        article.url = ROOT + encodeURIComponent(article.slug);
      } else if (typeof article.url === "string" && !/^https?:\/\//i.test(article.url)) {
        article.url = ROOT + article.url.replace(/^\/+/, "");
      }
      return article;
    });
  }

  function primaryTimestamp(article) {
    if (!article) return 0;
    return article.createdAt || parseDateMs(article.date) || article.updatedAt || 0;
  }

  function freshnessMs(article) {
    if (!article) return 0;
    return Math.max(
      parseDateMs(article.updated),
      parseDateMs(article.date),
      Number(article.createdAt) || 0
    );
  }

  function mergeAndSort(staticList, remoteList) {
    var bySlug = Object.create(null);
    var merged = [];
    (staticList || []).forEach(function (item) {
      if (!item) return;
      if (item.slug) bySlug[item.slug] = item;
      merged.push(item);
    });
    (remoteList || []).forEach(function (item) {
      if (!item || !item.slug) return;
      var existing = bySlug[item.slug];
      if (!existing) {
        bySlug[item.slug] = item;
        merged.push(item);
        return;
      }
      /* Hanya timpa entri statis jika data Firestore memang lebih baru. */
      if (freshnessMs(item) > freshnessMs(existing)) {
        var idx = merged.indexOf(existing);
        if (idx !== -1) merged[idx] = item;
        bySlug[item.slug] = item;
      }
    });
    return merged.sort(function (a, b) {
      var pa = primaryTimestamp(a);
      var pb = primaryTimestamp(b);
      if (pb !== pa) return pb - pa;
      var ca = a.createdAt || 0;
      var cb = b.createdAt || 0;
      if (cb !== ca) return cb - ca;
      var da = parseDateMs(a.date);
      var db = parseDateMs(b.date);
      if (db !== da) return db - da;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  function loadStatic(fallbackUrl) {
    return fetchJson(fallbackUrl)
      .then(normalizeUrls)
      .catch(function () { return []; });
  }

  function loadFirestoreIndex(options) {
    var hasIndex = window.BlogDB && typeof window.BlogDB.loadArticleIndex === "function";
    if (!hasIndex || !window.BlogDB.isConfigured()) return Promise.resolve([]);
    return window.BlogDB.loadArticleIndex(options).then(normalizeUrls).catch(function () { return []; });
  }

  function loadFirestoreFallback(options) {
    var hasFirebase = window.BlogDB && typeof window.BlogDB.loadArticles === "function";
    if (!hasFirebase || !window.BlogDB.isConfigured()) return Promise.resolve([]);
    return window.BlogDB.loadArticles(options).then(normalizeUrls).catch(function () { return []; });
  }

  var ArticlesSource = {
    load: function (fallbackUrl, options) {
      options = options || {};
      return loadStatic(fallbackUrl).then(function (staticArticles) {
        if (staticArticles.length) {
          if (typeof options.onUpdate === "function") {
            loadFirestoreIndex(options).then(function (indexArticles) {
              if (!indexArticles || !indexArticles.length) return;
              options.onUpdate(mergeAndSort(staticArticles, indexArticles));
            });
          }
          return staticArticles;
        }
        return loadFirestoreIndex(options).then(function (indexArticles) {
          if (indexArticles && indexArticles.length) return indexArticles;
          return loadFirestoreFallback(options);
        });
      });
    },
  };

  window.ArticlesSource = ArticlesSource;
})();
