/**
 * Dialogika — Firebase Client (compat SDK)
 * ========================================
 * Dipakai bersama oleh halaman publik dan admin.
 *
 * - Halaman publik cukup memuat file ini + firebase-config.js.
 *   SDK Firebase akan dimuat otomatis saat pertama kali dibutuhkan.
 * - Admin memuat SDK secara eksplisit di HTML, tapi tetap aman kalau tidak.
 *
 * Semua method mengembalikan Promise. Jika Firebase belum dikonfigurasi,
 * promise ditolak dengan error yang jelas supaya halaman bisa fallback
 * ke assets/data/articles.json.
 */
(function () {
  "use strict";

  var CONFIG = window.DIALOGIKA_FIREBASE_CONFIG || {};
  var SDK_VERSION = "10.12.5";
  var SDK_FILES = [
    "firebase-app-compat.js",
    "firebase-auth-compat.js",
    "firebase-firestore-compat.js",
    "firebase-storage-compat.js",
  ];

  var loadPromise = null;
  var services = {};

  /* ---------- Periode statistik (WIB, UTC+7) ---------- */
  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function periodKeys(date) {
    // Geser ke WIB lalu pakai method UTC supaya hasil sama di zona waktu mana pun.
    var d = new Date((date ? date.getTime() : Date.now()) + 7 * 3600 * 1000);
    var month = d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1);
    // Minggu ISO-8601: minggu yang memuat hari Kamis.
    var t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    var day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    var yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    var week = Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
    return { week: t.getUTCFullYear() + "-W" + pad2(week), month: month };
  }

  function periodDocId(period, slug) {
    return period + "_" + String(slug);
  }

  /** Payload `article_period_stats` — `fields` berisi delta, mis. { views: 1 } atau { claps: -1 }. */
  function periodPayload(slug, period, fields) {
    var data = {
      slug: String(slug),
      period: period,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    Object.keys(fields).forEach(function (key) {
      data[key] = firebase.firestore.FieldValue.increment(fields[key]);
    });
    return data;
  }

  function isConfigured() {
    var key = String(CONFIG.apiKey || "");
    return Boolean(
      CONFIG.projectId &&
        key &&
        key.indexOf("PASTE") === -1 &&
        key.indexOf("YOUR_") === -1
    );
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[data-fb-sdk="' + src + '"]');
      if (existing) {
        if (existing.getAttribute("data-loaded") === "1") return resolve();
        existing.addEventListener("load", function () { resolve(); });
        existing.addEventListener("error", function () { reject(new Error("Gagal memuat " + src)); });
        return;
      }
      var el = document.createElement("script");
      el.src = src;
      el.async = false;
      el.setAttribute("data-fb-sdk", src);
      el.onload = function () {
        el.setAttribute("data-loaded", "1");
        resolve();
      };
      el.onerror = function () {
        reject(new Error("Gagal memuat " + src));
      };
      document.head.appendChild(el);
    });
  }

  function ready() {
    if (!isConfigured()) {
      return Promise.reject(
        new Error(
          "Firebase belum dikonfigurasi. Isi assets/js/firebase-config.js terlebih dahulu."
        )
      );
    }
    if (loadPromise) return loadPromise;

    var base = "https://www.gstatic.com/firebasejs/" + SDK_VERSION + "/";
    var sdkReady =
      window.firebase &&
      window.firebase.auth &&
      window.firebase.firestore;

    /* Muat berurutan supaya firebase-app tersedia sebelum modul lain. */
    var loading = Promise.resolve();
    if (!sdkReady) {
      SDK_FILES.forEach(function (file) {
        loading = loading.then(function () {
          return loadScript(base + file);
        });
      });
    }

    loadPromise = loading.then(function () {
      if (!window.firebase) throw new Error("SDK Firebase gagal dimuat.");
      if (!firebase.apps || !firebase.apps.length) {
        firebase.initializeApp(CONFIG);
      }
      services.app = firebase.app();
      services.auth = firebase.auth();
      services.db = firebase.firestore();
      services.storage =
        typeof firebase.storage === "function" ? firebase.storage() : null;
      return services;
    });

    return loadPromise;
  }

  function toMillis(value) {
    if (!value) return 0;
    if (typeof value.toMillis === "function") return value.toMillis();
    if (value.seconds) return value.seconds * 1000;
    var d = new Date(value);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function docToArticle(id, data) {
    data = data || {};
    var slug = data.slug || id;
    return {
      id: id,
      slug: slug,
      title: data.title || "",
      date: data.date || data.publishedAtIso || "",
      updated: data.updated || data.modifiedDate || "",
      keywords: data.keywords || "",
      excerpt: data.excerpt || data.metaDescription || "",
      image: data.image || data.featuredImage || "",
      category: data.category || "",
      author: data.author || "Dialogika",
      authorId: data.authorId || "",
      authorUid: data.authorUid || "",
      status: data.status || "published",
      html: data.html || "",
      url: "https://www.dialogika.co/blog/" + slug,
      fromFirestore: true,
      createdAt: toMillis(data.createdAt),
      updatedAt: toMillis(data.updatedAt),
    };
  }

  function sortByDateDesc(list) {
    return list.sort(function (a, b) {
      var ca = a.createdAt || 0;
      var cb = b.createdAt || 0;
      var da = new Date(a.date).getTime() || 0;
      var db = new Date(b.date).getTime() || 0;
      var primaryA = ca || da || a.updatedAt || 0;
      var primaryB = cb || db || b.updatedAt || 0;
      if (primaryB !== primaryA) return primaryB - primaryA;
      if (cb !== ca) return cb - ca;
      if (db !== da) return db - da;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  }

  var BlogDB = {
    isConfigured: isConfigured,
    ready: ready,

    onAuth: function (callback) {
      return ready().then(function (s) {
        return s.auth.onAuthStateChanged(callback);
      });
    },

    signIn: function (email, password) {
      return ready().then(function (s) {
        return s.auth.signInWithEmailAndPassword(email, password);
      });
    },

    signOut: function () {
      return ready().then(function (s) {
        return s.auth.signOut();
      });
    },

    getCurrentUser: function () {
      return services.auth ? services.auth.currentUser : null;
    },

    /** Ambil profil akses & displayName user dari `users/{uid}` (mengembalikan null jika tidak ada). */
    loadUserProfile: function (uid) {
      var targetUid =
        uid ||
        (services.auth && services.auth.currentUser
          ? services.auth.currentUser.uid
          : "");
      if (!targetUid) return Promise.resolve(null);
      return ready()
        .then(function (s) {
          return s.db.collection("users").doc(String(targetUid)).get();
        })
        .then(function (doc) {
          if (!doc.exists) return null;
          var d = doc.data() || {};
          return {
            uid: doc.id,
            username: d.username || "",
            displayName: d.displayName || "",
            photoURL: d.photoURL || "",
            bio: d.bio || "",
            role: d.role || "",
            status: d.status || "",
          };
        })
        .catch(function () {
          return null;
        });
    },

    /** Ambil semua artikel. Default hanya yang published. */
    loadArticles: function (options) {
      options = options || {};
      return ready()
        .then(function (s) {
          var query = s.db.collection("articles");
          if (!options.includeDrafts) {
            query = query.where("status", "==", "published");
          }
          return query.get();
        })
        .then(function (snapshot) {
          var list = [];
          snapshot.forEach(function (doc) {
            var article = docToArticle(doc.id, doc.data());
            if (article.status === "published" || options.includeDrafts) {
              list.push(article);
            }
          });
          return sortByDateDesc(list);
        });
    },

    /** Ambil indeks artikel ringan (tanpa HTML) dari koleksi `article_index`. */
    loadArticleIndex: function (options) {
      options = options || {};
      return ready()
        .then(function (s) {
          var query = s.db.collection("article_index");
          if (!options.includeDrafts) {
            query = query.where("status", "==", "published");
          }
          return query.get();
        })
        .then(function (snapshot) {
          var list = [];
          snapshot.forEach(function (doc) {
            var article = docToArticle(doc.id, doc.data());
            if (article.status === "published" || options.includeDrafts) {
              list.push(article);
            }
          });
          return sortByDateDesc(list);
        });
    },

    /**
     * Ambil artikel terbaru yang dibuat dari koleksi `articles` (cadangan jika
     * `article_index` masih kosong atau rules baru belum di-deploy).
     */
    loadLatestFromArticles: function (limitCount) {
      var max = limitCount || 12;
      return ready().then(function (s) {
        var base = s.db.collection("articles").where("status", "==", "published");
        return base
          .orderBy("createdAt", "desc")
          .limit(max)
          .get()
          .catch(function () {
            return base.get();
          })
          .then(function (snapshot) {
            var list = [];
            snapshot.forEach(function (doc) {
              var article = docToArticle(doc.id, doc.data());
              article.html = "";
              if (article.status === "published") {
                list.push(article);
              }
            });
            return sortByDateDesc(list).slice(0, max);
          });
      });
    },

    /** Ambil satu artikel berdasarkan slug (id dokumen = slug). */
    loadArticle: function (slug) {
      if (!slug) return Promise.reject(new Error("Slug artikel kosong."));
      return ready()
        .then(function (s) {
          return s.db.collection("articles").doc(String(slug)).get();
        })
        .then(function (doc) {
          if (!doc.exists) return null;
          return docToArticle(doc.id, doc.data());
        });
    },

    /** Simpan / update artikel (plus indeks ringan di `article_index`). Mengembalikan slug. */
    publishArticle: function (article) {
      if (!article || !article.slug) {
        return Promise.reject(new Error("Artikel harus punya slug."));
      }
      return ready().then(function (s) {
        var uid = article.authorUid || (s.auth.currentUser ? s.auth.currentUser.uid : "");
        var validStatus = ["draft", "review", "published"].indexOf(article.status) !== -1
          ? article.status
          : "published";
        var indexPayload = {
          slug: article.slug,
          title: article.title || "",
          date: article.date || "",
          keywords: article.keywords || "",
          excerpt: article.excerpt || "",
          image: article.image || "",
          category: article.category || "",
          author: article.author || "Dialogika",
          authorId: article.authorId || "",
          authorUid: uid,
          status: validStatus,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        };
        if (article.updated) {
          indexPayload.updated = article.updated;
        }
        if (Array.isArray(article.tags)) {
          indexPayload.tags = article.tags;
        }
        if (!article.createdAt) {
          indexPayload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        }
        var payload = Object.assign({}, indexPayload, {
          metaDescription: article.metaDescription || "",
          metaKeywords: article.metaKeywords || "",
          cheatsheetUrl: article.cheatsheetUrl || "",
          html: article.html || "",
        });
        return s.db
          .collection("articles")
          .doc(article.slug)
          .set(payload, { merge: true })
          .then(function () {
            return s.db
              .collection("article_index")
              .doc(article.slug)
              .set(indexPayload, { merge: true })
              .catch(function () {});
          })
          .then(function () {
            return article.slug;
          });
      });
    },

    updateArticleStatus: function (slug, status) {
      var nextStatus = ["draft", "review", "published"].indexOf(status) !== -1
        ? status
        : "published";
      return ready().then(function (s) {
        var update = {
          status: nextStatus,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        };
        return s.db.collection("articles").doc(String(slug)).set(update, { merge: true })
          .then(function () {
            return s.db.collection("article_index").doc(String(slug)).set(update, { merge: true })
              .catch(function () {});
          });
      });
    },

    deleteArticle: function (slug) {
      return ready().then(function (s) {
        return s.db.collection("articles").doc(String(slug)).delete()
          .then(function () {
            return s.db.collection("article_index").doc(String(slug)).delete()
              .catch(function () {});
          });
      });
    },

    /** Daftar penulis dari koleksi `authors` (fallback ke `author_profiles` untuk contributor). */
    loadAuthors: function () {
      function mapSnap(snapshot) {
        var list = [];
        snapshot.forEach(function (doc) {
          var data = doc.data() || {};
          var name = String(data.name || data.displayName || "").trim();
          if (!name) return;
          list.push({
            id: doc.id,
            name: name,
            email: data.email || "",
            uid: data.uid || "",
            role: data.role || "Penulis",
            bio: data.bio || "",
            photoURL: data.photoURL || "",
            active: data.active !== false,
          });
        });
        return list.sort(function (a, b) {
          return a.name.localeCompare(b.name);
        });
      }
      return ready()
        .then(function (s) {
          return s.db.collection("authors").get()
            .catch(function () {
              return s.db.collection("author_profiles").get();
            });
        })
        .then(mapSnap);
    },

    saveAuthor: function (author) {
      var name = String((author && author.name) || "").trim();
      if (!name) return Promise.reject(new Error("Nama penulis wajib diisi."));
      var id =
        (author && author.id) ||
        name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") ||
        "penulis-" + Date.now();
      return ready().then(function (s) {
        var publicProfile = {
          name: name,
          role: (author.role || "Penulis").trim(),
          bio: (author.bio || "").trim(),
          photoURL: (author.photoURL || "").trim(),
          active: author.active !== false,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        };
        return Promise.all([
          s.db
            .collection("authors")
            .doc(id)
            .set(
              Object.assign({ email: (author.email || "").trim() }, publicProfile),
              { merge: true }
            ),
          s.db
            .collection("author_profiles")
            .doc(id)
            .set(publicProfile, { merge: true }),
        ]).then(function () {
          return id;
        });
      });
    },

    deleteAuthor: function (id) {
      return ready().then(function (s) {
        return Promise.all([
          s.db.collection("authors").doc(String(id)).delete(),
          s.db.collection("author_profiles").doc(String(id)).delete(),
        ]);
      });
    },

    /** Cari profil publik penulis berdasarkan nama (untuk foto profil di artikel). */
    getAuthorByName: function (name) {
      var clean = String(name || "").trim();
      if (!clean) return Promise.resolve(null);
      var slugId = clean
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

      function findInCollection(db, colName) {
        return db
          .collection(colName)
          .doc(slugId || "_")
          .get()
          .then(function (doc) {
            if (doc.exists) return doc.data() || null;
            return db
              .collection(colName)
              .where("name", "==", clean)
              .limit(1)
              .get()
              .then(function (snap) {
                if (snap.empty) return null;
                return snap.docs[0].data() || null;
              });
          });
      }

      return ready().then(function (s) {
        return findInCollection(s.db, "author_profiles")
          .catch(function () { return null; })
          .then(function (profile) {
            if (profile && profile.photoURL) return profile;
            return findInCollection(s.db, "authors").catch(function () {
              return profile;
            });
          });
      });
    },

    /** Ambil total clap artikel dari `article_claps/{slug}`. */
    getClaps: function (slug) {
      if (!slug) return Promise.resolve(0);
      return ready()
        .then(function (s) {
          return s.db.collection("article_claps").doc(String(slug)).get();
        })
        .then(function (doc) {
          if (!doc.exists) return 0;
          var count = Number((doc.data() || {}).count || 0);
          return isNaN(count) || count < 0 ? 0 : count;
        });
    },

    /** Tambah/kurangi clap artikel secara atomik di `article_claps/{slug}`. */
    incrementClap: function (slug, delta) {
      if (!slug) return Promise.reject(new Error("Slug artikel kosong."));
      var step = Number(delta || 0);
      if (!step) return BlogDB.getClaps(slug);
      return ready().then(function (s) {
        var ref = s.db.collection("article_claps").doc(String(slug));
        return ref
          .set(
            {
              count: firebase.firestore.FieldValue.increment(step),
              updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true }
          )
          .then(function () {
            // Clap bulan ini (untuk "Most Popular" beranda). Gagal → abaikan, total tetap tercatat.
            s.db
              .collection("article_period_stats")
              .doc(periodDocId(periodKeys().month, slug))
              .set(periodPayload(slug, periodKeys().month, { claps: step }), { merge: true })
              .catch(function () {});
            return ref.get();
          })
          .then(function (doc) {
            var count = Number(((doc.exists && doc.data()) || {}).count || 0);
            return isNaN(count) || count < 0 ? 0 : count;
          });
      });
    },

    /** Kunci periode statistik (zona WIB): { week: "2026-W49", month: "2026-12" }. */
    periodKeys: function (date) {
      return periodKeys(date);
    },

    /**
     * Catat 1 kunjungan artikel: total di `article_stats/{slug}.views`,
     * per minggu & per bulan di `article_period_stats/{periode}_{slug}.views`.
     */
    trackView: function (slug) {
      if (!slug) return Promise.resolve();
      var keys = periodKeys();
      return ready().then(function (s) {
        var inc = firebase.firestore.FieldValue.increment(1);
        var now = firebase.firestore.FieldValue.serverTimestamp();
        var col = s.db.collection("article_period_stats");
        return Promise.all([
          s.db.collection("article_stats").doc(String(slug)).set({ views: inc, updatedAt: now }, { merge: true }),
          col.doc(periodDocId(keys.week, slug)).set(periodPayload(slug, keys.week, { views: 1 }), { merge: true }),
          col.doc(periodDocId(keys.month, slug)).set(periodPayload(slug, keys.month, { views: 1 }), { merge: true }),
        ]);
      });
    },

    /** Artikel dengan clap terbanyak sepanjang waktu → [{ slug, count }]. */
    getTopClaps: function (limit) {
      return ready()
        .then(function (s) {
          return s.db.collection("article_claps").orderBy("count", "desc").limit(limit || 20).get();
        })
        .then(function (snap) {
          return snap.docs.map(function (doc) {
            return { slug: doc.id, count: Number((doc.data() || {}).count || 0) };
          });
        });
    },

    /** Artikel dengan kunjungan terbanyak sepanjang waktu → [{ slug, views }]. */
    getTopViews: function (limit) {
      return ready()
        .then(function (s) {
          return s.db.collection("article_stats").orderBy("views", "desc").limit(limit || 20).get();
        })
        .then(function (snap) {
          return snap.docs.map(function (doc) {
            return { slug: doc.id, views: Number((doc.data() || {}).views || 0) };
          });
        });
    },

    /** Artikel terbanyak dikunjungi dalam satu periode → [{ slug, views, claps }]. */
    getTopPeriod: function (period, limit) {
      return ready()
        .then(function (s) {
          return s.db
            .collection("article_period_stats")
            .where("period", "==", String(period))
            .orderBy("views", "desc")
            .limit(limit || 20)
            .get();
        })
        .then(function (snap) {
          return snap.docs.map(function (doc) {
            var d = doc.data() || {};
            return { slug: d.slug, views: Number(d.views || 0), claps: Number(d.claps || 0) };
          });
        });
    },

    /** Simpan email subscriber newsletter ke `newsletter_subscribers`. */
    subscribeNewsletter: function (email, sourceSlug) {
      var clean = String(email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
        return Promise.reject(new Error("Format alamat email tidak valid."));
      }
      var docId = clean.replace(/[^a-z0-9._-]/g, "_");
      return ready().then(function (s) {
        return s.db
          .collection("newsletter_subscribers")
          .doc(docId)
          .set(
            {
              email: clean,
              sourceSlug: String(sourceSlug || ""),
              subscribedAt: firebase.firestore.FieldValue.serverTimestamp(),
            },
            { merge: true }
          )
          .then(function () {
            return clean;
          });
      });
    },

    /**
     * Upload file ke Firebase Storage lalu kembalikan download URL.
     * path contoh: "articles/images/cara-menulis/123-gambar.jpg"
     */
    /** Komentar publik (status published) untuk satu artikel, terbaru dulu. */
    listComments: function (slug, limit) {
      return ready().then(function (s) {
        return s.db
          .collection("comments")
          .where("articleSlug", "==", String(slug))
          .where("status", "==", "published")
          .orderBy("createdAt", "desc")
          .limit(limit || 50)
          .get()
          .then(function (snap) {
            return snap.docs.map(function (d) {
              var c = d.data() || {};
              return { id: d.id, name: c.authorName || "Pembaca", body: c.body || "", createdAt: toMillis(c.createdAt) || Date.now() };
            });
          });
      });
    },

    /** Komentar tanpa login: teks saja, maks. 250 karakter (divalidasi juga oleh Firestore Rules). */
    addComment: function (slug, name, body) {
      return ready().then(function (s) {
        return s.db.collection("comments").add({
          articleSlug: String(slug),
          authorName: String(name),
          body: String(body),
          status: "published",
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        });
      });
    },

    /** Data pengunduh cheatsheet/workbook ke koleksi `leads` (publik hanya bisa menambah). */
    saveLead: function (lead) {
      return ready().then(function (s) {
        return s.db.collection("leads").add({
          name: String(lead.name),
          email: String(lead.email),
          whatsapp: String(lead.whatsapp),
          downloadId: String(lead.downloadId),
          articleSlug: String(lead.articleSlug),
          consent: true,
          source: { page: String(location.pathname).slice(0, 300), referrer: String(document.referrer || "").slice(0, 300) },
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        });
      });
    },

    uploadFile: function (file, path) {
      if (!file) return Promise.reject(new Error("File kosong."));
      return ready().then(function (s) {
        var ensureStorage = s.storage
          ? Promise.resolve(s.storage)
          : loadScript(
              "https://www.gstatic.com/firebasejs/" +
                SDK_VERSION +
                "/firebase-storage-compat.js"
            ).then(function () {
              if (typeof firebase.storage !== "function") {
                throw new Error("Firebase Storage SDK gagal dimuat.");
              }
              s.storage = firebase.storage();
              return s.storage;
            });
        return ensureStorage.then(function (storage) {
          var ref = storage.ref(path || "uploads/" + Date.now() + "-" + file.name);
          return ref.put(file).then(function () {
            return ref.getDownloadURL();
          });
        });
      });
    },
  };

  window.BlogDB = BlogDB;
})();
