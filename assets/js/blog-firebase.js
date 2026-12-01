/**
 * Dialogika — Integrasi Firebase untuk Halaman Detail Artikel
 * ===========================================================
 * Dipakai bersama oleh article-new.js dan article-v2.js untuk:
 *   1. Foto profil penulis dari koleksi `author_profiles`
 *   2. Tepuk tangan (clap) tersimpan di `article_claps/{slug}` — maks. 10x per pengunjung
 *   3. Newsletter tersimpan di `newsletter_subscribers`
 *   4. Kolom komentar tanpa login (teks saja, maks. 250 karakter) → koleksi `comments`
 *   5. Form download cheatsheet/workbook (nama, email, WhatsApp) → koleksi `leads`;
 *      penawaran per artikel diatur di assets/data/downloads.json
 */
(function () {
  "use strict";

  var scriptEl = document.currentScript;
  var BASE_JS = scriptEl && scriptEl.src ? scriptEl.src.replace(/[^/]+$/, "") : "../assets/js/";
  var ROOT = BASE_JS.replace(/assets\/js\/$/, "");
  var MAX_CLAPS = 10;
  var COMMENT_MAX = 250;
  var loadPromise = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        if (existing.getAttribute("data-loaded") === "1") return resolve();
        existing.addEventListener("load", function () { resolve(); });
        existing.addEventListener("error", function () { reject(new Error("Gagal memuat " + src)); });
        return;
      }
      var el = document.createElement("script");
      el.src = src;
      el.async = false;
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

  function ensureBlogDB() {
    if (window.BlogDB) return Promise.resolve(window.BlogDB);
    if (loadPromise) return loadPromise;

    var chain = Promise.resolve();
    if (!window.DIALOGIKA_FIREBASE_CONFIG) {
      chain = chain.then(function () {
        return loadScript(BASE_JS + "firebase-config.js");
      });
    }
    chain = chain.then(function () {
      if (window.BlogDB) return window.BlogDB;
      return loadScript(BASE_JS + "firebase-client.js").then(function () {
        return window.BlogDB;
      });
    });

    loadPromise = chain;
    return loadPromise;
  }

  /* Foto penulis di lingkaran inisial (kotak meta atas & kotak penulis bawah).
     Sumber utama: assets/data/authors.json (nama lengkap → assets/images/author/avatar/*.webp);
     cadangan: Firestore author_profiles/authors. Tanpa foto → inisial tetap tampil. */
  function slugName(s) {
    return String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function applyAuthorPhoto(avatars, src, alt) {
    avatars.forEach(function (el) {
      if (el.querySelector("img")) return;
      var fallbackText = el.textContent;
      var img = document.createElement("img");
      img.src = src;
      img.alt = "Foto " + alt;
      img.width = 160;
      img.height = 160;
      img.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:9999px;display:block";
      img.decoding = "async";
      img.onerror = function () {
        img.remove();
        el.textContent = fallbackText;
      };
      el.style.overflow = "hidden";
      el.style.padding = "0";
      el.textContent = "";
      el.appendChild(img);
    });
  }

  function initAuthorPhoto(dbPromise, authorName, avatarSelector) {
    if (!authorName) return;
    var avatars = document.querySelectorAll(avatarSelector);
    if (!avatars.length) return;

    function fromFirestore() {
      dbPromise
        .then(function (db) {
          if (!db || !db.isConfigured()) return null;
          return db.getAuthorByName(authorName);
        })
        .then(function (author) {
          if (author && author.photoURL) applyAuthorPhoto(avatars, author.photoURL, author.name || authorName);
        })
        .catch(function () {});
    }

    fetch(ROOT + "assets/data/authors.json")
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (data) {
        var src = data && data.photos && data.photos[slugName(authorName)];
        if (src) applyAuthorPhoto(avatars, /^https?:/.test(src) ? src : ROOT + src, authorName);
        else fromFirestore();
      })
      .catch(fromFirestore);
  }

  function initClap(dbPromise, opts) {
    var slug = opts.slug;
    var maxClaps = MAX_CLAPS; // keputusan Ron 2026-11-30: tiap pengunjung maks. 10x per artikel
    var toggleMode = false;
    var btns = document.querySelectorAll(opts.clapBtnSelector);
    if (!btns.length) return;

    var key = "dialogika-clap-" + slug;
    var userClaps = 0;
    try {
      var saved = parseInt(localStorage.getItem(key) || "0", 10);
      if (!isNaN(saved) && saved > 0) userClaps = Math.min(saved, maxClaps);
    } catch (e) {}

    var serverBaseCount = null;
    var pendingDelta = 0;
    var flushTimer = null;

    function render(displayCount) {
      var active = userClaps > 0;
      btns.forEach(function (btn) {
        var countEl = opts.clapCountSelector
          ? btn.querySelector(opts.clapCountSelector) || document.querySelector(opts.clapCountSelector)
          : null;
        if (countEl) {
          countEl.textContent = String(displayCount);
        }
        // Tombol berwarna penuh (bg-brand) cukup diberi cincin kuning supaya angkanya tetap terbaca.
        if (/\bbg-brand\b/.test(btn.className)) {
          btn.style.boxShadow = active ? "0 0 0 2px #f0a500" : "";
        } else {
          btn.classList.toggle("bg-royal-blue-subtle", active);
          if (opts.activeClass) btn.classList.toggle(opts.activeClass, active);
        }
        btn.setAttribute("aria-pressed", String(active));
      });
      if (opts.clapCountSelector) {
        document.querySelectorAll(opts.clapCountSelector).forEach(function (el) {
          el.textContent = String(displayCount);
        });
      }
    }

    function currentDisplay() {
      if (serverBaseCount !== null) return Math.max(0, serverBaseCount);
      return userClaps;
    }

    render(currentDisplay());

    dbPromise
      .then(function (db) {
        if (!db || !db.isConfigured()) return;
        return db.getClaps(slug).then(function (count) {
          serverBaseCount = Math.max(count, userClaps);
          render(currentDisplay());
        });
      })
      .catch(function () {});

    function flushToFirebase() {
      var delta = pendingDelta;
      if (!delta) return;
      pendingDelta = 0;
      dbPromise
        .then(function (db) {
          if (!db || !db.isConfigured()) return;
          return db.incrementClap(slug, delta).then(function (newCount) {
            serverBaseCount = newCount;
            render(currentDisplay());
          });
        })
        .catch(function () {});
    }

    function handleClick() {
      var delta = 0;
      if (toggleMode) {
        if (userClaps > 0) {
          userClaps = 0;
          delta = -1;
        } else {
          userClaps = 1;
          delta = 1;
        }
      } else {
        if (userClaps >= maxClaps) { bubble(this, "Maks. " + maxClaps + "x"); return; }
        userClaps += 1;
        delta = 1;
      }
      bubble(this, userClaps >= maxClaps ? "+" + userClaps + " · maks" : "+" + userClaps);

      try {
        localStorage.setItem(key, String(userClaps));
      } catch (e) {}

      if (serverBaseCount !== null) {
        serverBaseCount = Math.max(0, serverBaseCount + delta);
      }
      pendingDelta += delta;
      render(currentDisplay());

      btns.forEach(function (btn) {
        var icon = btn.querySelector(".clap-icon, .material-symbols-outlined");
        if (icon) {
          icon.style.transform = "scale(1.3)";
          setTimeout(function () {
            icon.style.transform = "";
          }, 160);
        }
      });

      clearTimeout(flushTimer);
      flushTimer = setTimeout(flushToFirebase, 350);
    }

    btns.forEach(function (btn) {
      btn.addEventListener("click", handleClick);
      btn.title = "Tepuk tangan — maksimal " + maxClaps + " kali";
    });
  }

  function bubble(btn, text) {
    if (!btn || !btn.appendChild) return;
    var old = btn.querySelector(".dlg-clap-bubble");
    if (old) old.remove();
    var b = document.createElement("span");
    b.className = "dlg-clap-bubble";
    b.textContent = text;
    btn.appendChild(b);
    setTimeout(function () { b.remove(); }, 900);
  }

  /* ---------- Gaya bersama (komentar, download, gelembung clap) ----------
     Ditulis sebagai CSS biasa supaya tampil sama di template baru maupun lama. */
  function injectStyles() {
    if (document.getElementById("dlg-engage-css")) return;
    var css = [
      "[data-clap],.clap-btn{position:relative}",
      ".dlg-clap-bubble{position:absolute;left:50%;top:-6px;transform:translate(-50%,-100%);background:#0b2b6a;color:#fff;font:700 12px/1 system-ui,sans-serif;padding:6px 9px;border-radius:999px;white-space:nowrap;pointer-events:none;animation:dlgPop .9s ease forwards;z-index:5}",
      "@keyframes dlgPop{0%{opacity:0;transform:translate(-50%,-60%)}20%{opacity:1;transform:translate(-50%,-110%)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-150%)}}",
      ".dlg-card{background:#fff;border-radius:16px;box-shadow:0 1px 3px rgba(11,43,106,.08);padding:24px;color:#1a1a2e;font-family:inherit}",
      ".dlg-card h2{font-size:20px;line-height:1.3;font-weight:800;color:#0b2b6a;margin:0 0 4px}",
      ".dlg-muted{color:#5b6275;font-size:14px;line-height:1.5;margin:0}",
      ".dlg-field{display:flex;flex-direction:column;gap:6px}",
      ".dlg-field label{font-size:13px;font-weight:700;color:#334155}",
      ".dlg-input{width:100%;border:1px solid #d6dbe6;border-radius:12px;padding:11px 14px;font:inherit;font-size:15px;color:#1a1a2e;background:#f8fafc;outline:none;transition:border-color .15s,box-shadow .15s}",
      ".dlg-input:focus{border-color:#0b2b6a;box-shadow:0 0 0 3px rgba(11,43,106,.12);background:#fff}",
      "textarea.dlg-input{resize:vertical;min-height:96px;line-height:1.55}",
      ".dlg-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:12px;padding:11px 20px;font:inherit;font-weight:700;font-size:15px;cursor:pointer;background:#0b2b6a;color:#fff;text-decoration:none;transition:filter .15s,transform .15s}",
      ".dlg-btn:hover{filter:brightness(1.12)}.dlg-btn:active{transform:scale(.98)}.dlg-btn[disabled]{opacity:.6;cursor:wait}",
      ".dlg-btn--yellow{background:#f0a500;color:#071d49}",
      ".dlg-status{font-size:14px;min-height:20px;margin:0}.dlg-status.err{color:#b42318}.dlg-status.ok{color:#067647}",
      ".dlg-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;opacity:0}",
      ".dlg-cmt form{display:flex;flex-direction:column;gap:12px;margin:18px 0 8px}",
      ".dlg-cmt__foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}",
      ".dlg-count{font-size:13px;color:#5b6275;font-variant-numeric:tabular-nums}.dlg-count.near{color:#b54708}.dlg-count.full{color:#b42318;font-weight:700}",
      ".dlg-cmt__list{list-style:none;margin:16px 0 0;padding:0;display:flex;flex-direction:column}",
      ".dlg-cmt__item{display:flex;gap:12px;padding:16px 0;border-top:1px solid #eef1f6}",
      ".dlg-avatar{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px;color:#fff;flex-shrink:0}",
      ".dlg-cmt__meta{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}",
      ".dlg-cmt__name{font-weight:700;color:#1a1a2e;font-size:15px}.dlg-cmt__time{font-size:12px;color:#8a93a6}",
      ".dlg-cmt__body{margin:4px 0 0;font-size:15px;line-height:1.6;color:#334155;white-space:pre-line;overflow-wrap:anywhere}",
      ".dlg-cmt__empty{padding:16px 0;border-top:1px solid #eef1f6;color:#5b6275;font-size:14px}",
      ".dlg-dl{background:linear-gradient(135deg,#0b2b6a,#071d49);color:#fff;position:relative;overflow:hidden}",
      ".dlg-dl:after{content:'';position:absolute;right:-60px;top:-60px;width:200px;height:200px;border-radius:50%;background:rgba(240,165,0,.14)}",
      ".dlg-dl h2{color:#fff}.dlg-dl .dlg-muted{color:#c9d4ee}",
      ".dlg-dl__head{display:flex;gap:14px;align-items:flex-start;position:relative;z-index:1}",
      ".dlg-dl__icon{width:48px;height:48px;border-radius:14px;background:#f0a500;color:#071d49;display:flex;align-items:center;justify-content:center;flex-shrink:0}",
      ".dlg-badge{display:inline-block;background:rgba(240,165,0,.18);color:#f0a500;font-size:11px;font-weight:800;letter-spacing:.08em;padding:4px 10px;border-radius:999px;margin-bottom:6px}",
      ".dlg-dl form{display:grid;grid-template-columns:1fr;gap:12px;margin-top:18px;position:relative;z-index:1}",
      "@media(min-width:640px){.dlg-dl form{grid-template-columns:1fr 1fr}.dlg-dl .dlg-wide{grid-column:1/-1}}",
      ".dlg-dl label{color:#dbe4f7}.dlg-dl .dlg-input{background:#fff;border-color:transparent}",
      ".dlg-check{display:flex;gap:10px;align-items:flex-start;font-size:13px;line-height:1.5;color:#c9d4ee}.dlg-check input{margin-top:3px;width:16px;height:16px;flex-shrink:0;accent-color:#f0a500}",
      ".dlg-dl .dlg-status.err{color:#fecdca}.dlg-dl .dlg-status.ok{color:#a6f4c5}",
      ".dlg-dl__done{margin-top:18px;display:flex;flex-direction:column;gap:12px;align-items:flex-start;position:relative;z-index:1}",
    ].join("");
    var st = document.createElement("style");
    st.id = "dlg-engage-css";
    st.textContent = css;
    document.head.appendChild(st);
  }

  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") e.className = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    if (text != null) e.textContent = text;
    return e;
  }

  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key) || "null");
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
    return null;
  }

  /* Bagian kolom kiri tempat artikel berada (#article-body ada di semua halaman artikel). */
  function articleColumn() {
    var body = document.getElementById("article-body");
    if (!body) return null;
    var col = body.closest("article") || body.parentElement;
    var block = body;
    while (block.parentElement && block.parentElement !== col) block = block.parentElement;
    return { col: col, block: block };
  }

  var HAS_LINK = /(https?:\/\/|www\.|<|>)/i;

  /* ---------- Komentar ---------- */
  function initComments(dbPromise, slug) {
    var place = articleColumn();
    if (!place || !slug || document.getElementById("komentar")) return;

    var sec = el("section", { class: "dlg-card dlg-cmt", id: "komentar", "aria-labelledby": "komentar-judul" });
    var h = el("h2", { id: "komentar-judul" }, "Komentar");
    var countLabel = el("span", { class: "dlg-count", style: "margin-left:6px;font-size:15px" }, "");
    h.appendChild(countLabel);
    sec.appendChild(h);
    sec.appendChild(el("p", { class: "dlg-muted" }, "Punya pendapat atau pertanyaan soal artikel ini? Tulis di sini. Teks saja, tanpa link, maksimal " + COMMENT_MAX + " karakter."));

    var form = el("form", { novalidate: "" });
    var fName = el("div", { class: "dlg-field" });
    fName.appendChild(el("label", { for: "cmt-name" }, "Nama"));
    var name = el("input", { id: "cmt-name", class: "dlg-input", type: "text", maxlength: "50", autocomplete: "name", placeholder: "Nama kamu", required: "" });
    fName.appendChild(name);
    var fBody = el("div", { class: "dlg-field" });
    fBody.appendChild(el("label", { for: "cmt-body" }, "Komentar"));
    var body = el("textarea", { id: "cmt-body", class: "dlg-input", maxlength: String(COMMENT_MAX), rows: "3", placeholder: "Tulis komentarmu…", required: "" });
    fBody.appendChild(body);
    var hp = el("input", { class: "dlg-hp", type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
    var foot = el("div", { class: "dlg-cmt__foot" });
    var counter = el("span", { class: "dlg-count", "aria-live": "polite" }, "0/" + COMMENT_MAX);
    var submit = el("button", { class: "dlg-btn", type: "submit" }, "Kirim Komentar");
    foot.appendChild(counter);
    foot.appendChild(submit);
    var status = el("p", { class: "dlg-status", role: "status" });
    [fName, fBody, hp, foot, status].forEach(function (n) { form.appendChild(n); });
    sec.appendChild(form);

    var list = el("ul", { class: "dlg-cmt__list" });
    sec.appendChild(list);
    place.col.appendChild(sec);

    var saved = store("dialogika-comment-name");
    if (saved) name.value = saved;

    body.addEventListener("input", function () {
      var n = body.value.length;
      counter.textContent = n + "/" + COMMENT_MAX;
      counter.className = "dlg-count" + (n >= COMMENT_MAX ? " full" : n >= COMMENT_MAX - 30 ? " near" : "");
    });

    var comments = [];
    function render() {
      list.innerHTML = "";
      countLabel.textContent = comments.length ? "(" + comments.length + ")" : "";
      if (!comments.length) {
        list.appendChild(el("li", { class: "dlg-cmt__empty" }, "Belum ada komentar. Jadilah yang pertama!"));
        return;
      }
      comments.forEach(function (c) {
        var li = el("li", { class: "dlg-cmt__item" });
        var av = el("div", { class: "dlg-avatar", "aria-hidden": "true", style: "background:" + colorFor(c.name) }, initials(c.name));
        var main = el("div", { style: "min-width:0;flex:1" });
        var meta = el("div", { class: "dlg-cmt__meta" });
        meta.appendChild(el("span", { class: "dlg-cmt__name" }, c.name));
        meta.appendChild(el("time", { class: "dlg-cmt__time", datetime: new Date(c.createdAt).toISOString() }, timeAgo(c.createdAt)));
        main.appendChild(meta);
        main.appendChild(el("p", { class: "dlg-cmt__body" }, c.body)); // textContent → aman, teks saja
        li.appendChild(av);
        li.appendChild(main);
        list.appendChild(li);
      });
    }
    render();

    dbPromise
      .then(function (db) {
        if (!db || !db.isConfigured()) throw new Error("off");
        return db.listComments(slug, 50);
      })
      .then(function (rows) { comments = rows || []; render(); })
      .catch(function () {});

    function say(msg, kind) {
      status.textContent = msg;
      status.className = "dlg-status" + (kind ? " " + kind : "");
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (hp.value) return; // bot
      var n = name.value.replace(/\s+/g, " ").trim();
      var b = body.value.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
      if (n.length < 2) return say("Isi nama minimal 2 huruf.", "err"), name.focus();
      if (!b) return say("Komentarnya masih kosong.", "err"), body.focus();
      if (b.length > COMMENT_MAX) return say("Komentar maksimal " + COMMENT_MAX + " karakter.", "err");
      if (HAS_LINK.test(n) || HAS_LINK.test(b)) return say("Komentar hanya boleh teks — tanpa link atau tanda < >.", "err");
      var last = store("dialogika-comment-last") || 0;
      var wait = Math.ceil((last + 60000 - Date.now()) / 1000);
      if (wait > 0) return say("Tunggu " + wait + " detik sebelum mengirim komentar lagi.", "err");

      submit.disabled = true;
      say("Mengirim…");
      dbPromise
        .then(function (db) {
          if (!db || !db.isConfigured()) throw new Error("Komentar sedang tidak tersedia.");
          return db.addComment(slug, n, b);
        })
        .then(function (ref) {
          store("dialogika-comment-name", n);
          store("dialogika-comment-last", Date.now());
          comments.unshift({ id: ref && ref.id, name: n, body: b, createdAt: Date.now() });
          render();
          body.value = "";
          body.dispatchEvent(new Event("input"));
          say("Terima kasih, komentarmu sudah tampil.", "ok");
        })
        .catch(function (err) {
          say(/permission/i.test(String(err && err.message)) ? "Komentar ditolak. Pastikan hanya teks, tanpa link, maksimal " + COMMENT_MAX + " karakter." : "Gagal mengirim komentar. Coba lagi sebentar lagi.", "err");
        })
        .finally(function () { submit.disabled = false; });
    });
  }

  function initials(name) {
    var p = String(name || "?").trim().split(/\s+/);
    return ((p[0] || "?")[0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
  }
  function colorFor(name) {
    var palette = ["#0b2b6a", "#1d4ed8", "#0e7490", "#047857", "#b45309", "#7c3aed", "#be185d", "#334155"];
    var h = 0;
    String(name || "").split("").forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return palette[h % palette.length];
  }
  function timeAgo(ms) {
    var s = Math.max(0, (Date.now() - ms) / 1000);
    if (s < 60) return "baru saja";
    if (s < 3600) return Math.floor(s / 60) + " menit lalu";
    if (s < 86400) return Math.floor(s / 3600) + " jam lalu";
    if (s < 86400 * 7) return Math.floor(s / 86400) + " hari lalu";
    return new Date(ms).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  }

  /* ---------- Form download cheatsheet/workbook ---------- */
  var DL_ICON = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

  function normalizeWa(v) {
    var d = String(v || "").replace(/[^0-9+]/g, "").replace(/(?!^)\+/g, "");
    d = d.replace(/^\+/, "");
    if (/^0/.test(d)) d = "62" + d.slice(1);
    else if (/^8/.test(d)) d = "62" + d;
    return /^62[0-9]{8,13}$/.test(d) ? "+" + d : "";
  }

  function initDownload(dbPromise, slug) {
    var place = articleColumn();
    if (!place || !slug) return;
    fetch(ROOT + "assets/data/downloads.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (all) {
        var offer = all && all[slug];
        if (!offer || offer.active === false || !offer.file || !offer.id) return;
        renderDownload(dbPromise, slug, offer, place);
      })
      .catch(function () {});
  }

  function renderDownload(dbPromise, slug, offer, place) {
    var fileUrl = /^https?:/.test(offer.file) ? offer.file : ROOT + offer.file.replace(/^\//, "");
    var type = offer.type || (offer.file.split(".").pop() || "file").toUpperCase();
    var sec = el("section", { class: "dlg-card dlg-dl", id: "download", "aria-labelledby": "download-judul" });
    var head = el("div", { class: "dlg-dl__head" });
    var icon = el("div", { class: "dlg-dl__icon" });
    icon.innerHTML = DL_ICON;
    var txt = el("div", { style: "min-width:0" });
    txt.appendChild(el("span", { class: "dlg-badge" }, "GRATIS · " + type));
    txt.appendChild(el("h2", { id: "download-judul" }, offer.title || "Download materi artikel ini"));
    if (offer.description) txt.appendChild(el("p", { class: "dlg-muted" }, offer.description));
    head.appendChild(icon);
    head.appendChild(txt);
    sec.appendChild(head);

    function showDone(who) {
      var old = sec.querySelector("form");
      if (old) old.remove();
      var done = el("div", { class: "dlg-dl__done" });
      done.appendChild(el("p", { class: "dlg-muted", style: "color:#fff;font-size:15px" }, (who ? "Terima kasih, " + who + "! " : "") + "File kamu siap diunduh."));
      var a = el("a", { class: "dlg-btn dlg-btn--yellow", href: fileUrl, download: "", target: "_blank", rel: "noopener" });
      a.innerHTML = DL_ICON.replace('width="26" height="26"', 'width="18" height="18"');
      a.appendChild(document.createTextNode("Download " + type));
      done.appendChild(a);
      sec.appendChild(done);
      return a;
    }

    var unlocked = store("dialogika-dl-" + offer.id);
    if (unlocked) {
      showDone("");
    } else {
      var lead = store("dialogika-lead") || {};
      var form = el("form", { novalidate: "" });
      function field(id, label, attrs, wide) {
        var f = el("div", { class: "dlg-field" + (wide ? " dlg-wide" : "") });
        f.appendChild(el("label", { for: id }, label));
        var i = el("input", Object.assign({ id: id, class: "dlg-input", required: "" }, attrs));
        f.appendChild(i);
        form.appendChild(f);
        return i;
      }
      var nm = field("dl-name", "Nama", { type: "text", maxlength: "100", autocomplete: "name", placeholder: "Nama lengkap" }, true);
      var em = field("dl-email", "Email", { type: "email", maxlength: "254", autocomplete: "email", placeholder: "nama@email.com" });
      var wa = field("dl-wa", "Nomor WhatsApp", { type: "tel", maxlength: "20", autocomplete: "tel", inputmode: "tel", placeholder: "0812xxxxxxx" });
      if (lead.name) nm.value = lead.name;
      if (lead.email) em.value = lead.email;
      if (lead.wa) wa.value = lead.wa;
      var chk = el("label", { class: "dlg-check dlg-wide" });
      var cb = el("input", { type: "checkbox", required: "" });
      chk.appendChild(cb);
      chk.appendChild(el("span", null, "Saya setuju data ini disimpan Dialogika dan bersedia dihubungi lewat WhatsApp/email seputar materi dan kelas Dialogika."));
      form.appendChild(chk);
      var hp = el("input", { class: "dlg-hp", type: "text", name: "website", tabindex: "-1", autocomplete: "off", "aria-hidden": "true" });
      form.appendChild(hp);
      var btn = el("button", { class: "dlg-btn dlg-btn--yellow dlg-wide", type: "submit" }, "Kirim & Download Gratis");
      form.appendChild(btn);
      var status = el("p", { class: "dlg-status dlg-wide", role: "status" });
      form.appendChild(status);
      sec.appendChild(form);

      var say = function (m, k) { status.textContent = m; status.className = "dlg-status dlg-wide" + (k ? " " + k : ""); };
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        if (hp.value) return;
        var n = nm.value.replace(/\s+/g, " ").trim();
        var m = em.value.trim().toLowerCase();
        var w = normalizeWa(wa.value);
        if (n.length < 2) return say("Isi nama minimal 2 huruf.", "err"), nm.focus();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return say("Format email belum benar.", "err"), em.focus();
        if (!w) return say("Nomor WhatsApp belum benar. Contoh: 081234567890.", "err"), wa.focus();
        if (!cb.checked) return say("Centang persetujuan dulu ya.", "err");
        btn.disabled = true;
        say("Menyimpan…");
        dbPromise
          .then(function (db) {
            if (!db || !db.isConfigured()) throw new Error("off");
            return db.saveLead({ name: n, email: m, whatsapp: w, downloadId: offer.id, articleSlug: slug });
          })
          .then(function () {
            store("dialogika-lead", { name: n, email: m, wa: wa.value.trim() });
            store("dialogika-dl-" + offer.id, Date.now());
            var a = showDone(n.split(" ")[0]);
            try { a.click(); } catch (err) {}
          })
          .catch(function () {
            btn.disabled = false;
            say("Gagal menyimpan data. Periksa koneksi lalu coba lagi.", "err");
          });
      });
    }

    place.block.parentNode.insertBefore(sec, place.block.nextSibling);
  }

  function initNewsletter(dbPromise, opts) {
    var form = document.querySelector(opts.newsletterFormSelector);
    if (!form) return;

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var input = form.querySelector('input[type="email"]');
      var submitBtn = form.querySelector('button[type="submit"]');
      var statusEl = form.querySelector('[role="status"]');
      var email = input ? input.value.trim() : "";
      if (!email) return;

      var originalBtnText = submitBtn ? submitBtn.textContent : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Menyimpan...";
      }
      if (statusEl) statusEl.textContent = "";

      dbPromise
        .then(function (db) {
          if (!db || !db.isConfigured()) {
            throw new Error("Firebase belum dikonfigurasi.");
          }
          return db.subscribeNewsletter(email, opts.slug);
        })
        .then(function () {
          form.reset();
          var msg = "Terima kasih! Email kamu berhasil terdaftar di newsletter.";
          if (statusEl) statusEl.textContent = msg;
          if (opts.onToast) opts.onToast(msg);
        })
        .catch(function (err) {
          var msg = (err && err.message) || "Gagal mendaftar newsletter. Coba lagi nanti.";
          if (statusEl) statusEl.textContent = msg;
          if (opts.onToast) opts.onToast(msg);
        })
        .finally(function () {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalBtnText;
          }
        });
    });
  }

  /* Hitung kunjungan → article_stats + article_period_stats (dipakai beranda untuk
     "Weekly Trending", "Most Popular", dan "Give this Article a Shot!").
     Sekali per sesi tab per artikel; bot otomatis & preview lokal tidak dihitung. */
  function initViewTracking(dbPromise, slug) {
    if (!slug || navigator.webdriver) return;
    if (/^(localhost|127\.|0\.0\.0\.0)/.test(location.hostname) || location.protocol === "file:") return;
    var key = "dialogika-viewed-" + slug;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch (e) { /* storage diblokir → tetap hitung */ }
    dbPromise
      .then(function (db) {
        if (!db || !db.isConfigured() || typeof db.trackView !== "function") return;
        return db.trackView(slug);
      })
      .catch(function () {});
  }

  window.DialogikaBlogFirebase = {
    init: function (opts) {
      opts = opts || {};
      var dbPromise = ensureBlogDB();
      injectStyles();
      initViewTracking(dbPromise, opts.slug);
      initClap(dbPromise, opts);
      initNewsletter(dbPromise, opts);
      initDownload(dbPromise, opts.slug);
      initComments(dbPromise, opts.slug);
      initAuthorPhoto(dbPromise, opts.authorName, opts.avatarSelector);
    },
  };
})();
