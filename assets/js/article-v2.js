/*
 * Interaksi halaman detail artikel (UI v2) — dipakai semua artikel.
 * Template: admin/template/blog-template.html
 *
 * - Progress bar baca & estimasi waktu baca
 * - Tombol Apresiasi (clap) & Salin Link (+ toast)
 * - Proteksi gambar featured (klik kanan dimatikan)
 * - Daftar isi otomatis dari H2 di #article-body
 * - Kotak Key Takeaways / FAQ / Sumber disembunyikan jika kosong
 * - Artikel terkait (sidebar + grid "Lanjutkan Membaca") dari assets/data/articles.json
 * - Form newsletter
 */
(function () {
  "use strict";

  var body = document.body;
  var SLUG = body.getAttribute("data-article-slug") || "";
  var DATA_URL = "../assets/data/articles.json";

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------- Rapikan jarak di bawah header ----------
   * Beberapa versi header (mis. <dialogika-header> dengan posisi fixed) menambahkan
   * ruang pengganjal sendiri. Jika ruang itu ikut terhitung dua kali, muncul celah
   * kosong besar di atas breadcrumb. Fungsi ini mengukur celah antara bagian bawah
   * header dan awal konten, lalu menghapus kelebihannya.
   */
  /* Posisi bawah header: bagian bawah "bar" header (elemen di atas <main>) yang benar-benar
     berisi konten terlihat (teks/logo/ikon). Elemen pengganjal kosong, panel menu mobile,
     dropdown, dan overlay setinggi layar diabaikan. */
  function isShown(el) {
    if (el.checkVisibility) return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    var cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity) !== 0;
  }
  function contentBottom(el, vw) {
    var max = 0;
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    var range = document.createRange();
    for (var node = walker.currentNode; node; node = walker.nextNode()) {
      var r = null;
      if (node.nodeType === 3) {
        if (!node.nodeValue.trim() || !node.parentElement || !isShown(node.parentElement)) continue;
        range.selectNodeContents(node);
        r = range.getBoundingClientRect();
      } else if (/^(IMG|SVG|svg|INPUT|BUTTON|PICTURE|VIDEO)$/.test(node.tagName) && isShown(node)) {
        r = node.getBoundingClientRect();
      }
      if (r && r.height > 0 && r.right > 0 && r.left < vw) max = Math.max(max, r.bottom);
    }
    return max;
  }
  function headerBottom(main) {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var bottom = 0;
    var nodes = [];
    for (var sib = main.previousElementSibling; sib; sib = sib.previousElementSibling) {
      if (/^(SCRIPT|STYLE|LINK|NOSCRIPT|TEMPLATE)$/.test(sib.tagName)) continue;
      nodes.push(sib);
      Array.prototype.push.apply(nodes, sib.querySelectorAll("*"));
    }
    nodes.forEach(function (n) {
      if (!isShown(n)) return;
      var r = n.getBoundingClientRect();
      if (r.height < 30 || r.width < vw * 0.5) return; // bukan bar selebar halaman
      if (r.height > vh * 0.6) return; // panel/overlay setinggi layar
      if (r.right <= 0 || r.left >= vw || r.top > 400) return;
      var cb = contentBottom(n, vw);
      if (!cb) return; // pengganjal kosong
      if (r.bottom - cb > 90) return; // sebagian besar ruang kosong (mengandung pengganjal)
      bottom = Math.max(bottom, r.bottom);
    });
    return bottom;
  }
  function fixHeaderGap() {
    var main = document.querySelector("main");
    if (!main) return;
    // ukur hanya saat halaman di paling atas (posisi header fixed/sticky = posisi awalnya)
    if ((window.pageYOffset || document.documentElement.scrollTop) > 2) {
      window.addEventListener("scroll", function once() {
        if ((window.pageYOffset || document.documentElement.scrollTop) <= 2) {
          window.removeEventListener("scroll", once);
          fixHeaderGap();
        }
      }, { passive: true });
      return;
    }
    main.style.marginTop = "";
    var hb = headerBottom(main);
    if (!hb) return;
    var first = main.firstElementChild || main;
    var gap = Math.round(first.getBoundingClientRect().top - hb);
    if (gap > 4) {
      var current = parseFloat(getComputedStyle(main).marginTop) || 0;
      main.style.marginTop = current - gap + "px";
    }
  }
  function scheduleHeaderGapFix() {
    requestAnimationFrame(function () { requestAnimationFrame(fixHeaderGap); });
  }
  if (window.customElements && customElements.whenDefined) {
    customElements.whenDefined("dialogika-header").then(scheduleHeaderGapFix);
  }
  window.addEventListener("load", function () {
    scheduleHeaderGapFix();
    setTimeout(scheduleHeaderGapFix, 400); // header yang dirender belakangan
  });
  window.addEventListener("resize", scheduleHeaderGapFix);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleHeaderGapFix);
  scheduleHeaderGapFix();

  /* ---------- Progress bar baca ---------- */
  var progress = $("dialogika-reading-progress");
  if (progress) {
    var updateProgress = function () {
      var scrollY = window.pageYOffset || document.documentElement.scrollTop;
      var total = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = total > 0 ? Math.min(Math.max((scrollY / total) * 100, 0), 100) + "%" : "0%";
    };
    window.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    updateProgress();
  }

  /* ---------- Waktu baca (250 kata/menit) ---------- */
  var articleBody = $("article-body");
  var readTime = $("read-time-text");
  if (articleBody && readTime) {
    var words = articleBody.innerText.trim().split(/\s+/).filter(Boolean).length;
    readTime.textContent = Math.max(1, Math.ceil(words / 250)) + " menit baca";
  }

  /* ---------- Inisial penulis ---------- */
  document.querySelectorAll("[data-author-initials]").forEach(function (el) {
    var name = (el.getAttribute("data-author-initials") || "Dialogika")
      .replace(/^(coach|kak|mentor)\s+/i, "")
      .trim();
    var parts = name.split(/\s+/).filter(Boolean);
    el.textContent = ((parts[0] || "D")[0] + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0] || "G")[1] || "")).toUpperCase();
  });

  /* ---------- Clap ----------
     Ditangani oleh DialogikaBlogFirebase di bagian bawah file. */
  function handleClap() {
    var btn = document.querySelector("[data-clap]");
    if (btn) btn.click();
  }

  /* ---------- Salin link + toast ---------- */
  function showCopyToast() {
    var t = $("copy-toast");
    if (!t) return;
    t.classList.add("show");
    clearTimeout(showCopyToast.timer);
    showCopyToast.timer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }
  function handleShare() {
    var url = window.location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(showCopyToast, fallbackCopy);
    } else {
      fallbackCopy();
    }
    function fallbackCopy() {
      var e = document.createElement("textarea");
      e.value = url;
      e.style.position = "fixed";
      e.style.opacity = "0";
      document.body.appendChild(e);
      e.select();
      try { document.execCommand("copy"); } catch (err) { }
      document.body.removeChild(e);
      showCopyToast();
    }
  }

  document.addEventListener("click", function (event) {
    var t = event.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-copy-link]")) handleShare();
  });

  /* Kompatibilitas: fungsi lama yang mungkin dipanggil lewat atribut onclick */
  window.handleClap = handleClap;
  window.handleShare = handleShare;
  window.toggleFaq = function (btn) {
    var item = btn && btn.closest ? btn.closest("details, .faq-item") : null;
    if (item && item.tagName === "DETAILS") item.open = !item.open;
  };

  /* ---------- Proteksi gambar featured ---------- */
  document.querySelectorAll(".watermark-container").forEach(function (el) {
    el.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  });

  /* ---------- Sembunyikan kotak yang kosong ---------- */
  document.querySelectorAll("[data-hide-if-empty]").forEach(function (box) {
    var sel = box.getAttribute("data-hide-if-empty");
    var target = sel ? box.querySelector(sel) : box;
    if (!target || !target.textContent.trim()) box.hidden = true;
  });

  /* ---------- Daftar isi dari H2 ---------- */
  var tocBox = $("toc-box");
  var tocList = $("toc-list");
  if (articleBody && tocBox && tocList) {
    var headings = Array.prototype.slice.call(articleBody.querySelectorAll("h2"));
    // Artikel tanpa H2 yang cukup: pakai H3 sebagai bagian
    if (headings.length < 2) headings = Array.prototype.slice.call(articleBody.querySelectorAll("h3"));
    var used = {};
    var items = headings
      .map(function (h, i) {
        var text = h.textContent.replace(/\s+/g, " ").trim();
        if (!text) return null;
        if (!h.id) {
          var id = "bagian-" + (text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || i + 1);
          while (used[id]) id += "-" + (i + 1);
          h.id = id;
        }
        used[h.id] = true;
        return { id: h.id, text: text, el: h };
      })
      .filter(Boolean);

    if (items.length >= 2) {
      tocList.innerHTML = items
        .map(function (it, i) {
          return (
            '<a href="#' + escapeHtml(it.id) + '" data-toc-id="' + escapeHtml(it.id) + '" class="p-2 rounded-lg hover:bg-royal-blue-subtle text-on-surface-variant hover:text-brand transition-colors flex items-start gap-2">' +
            '<span class="text-outline-variant font-mono shrink-0">' + (i + 1 < 10 ? "0" : "") + (i + 1) + ".</span>" +
            '<span class="line-clamp-2">' + escapeHtml(it.text) + "</span></a>"
          );
        })
        .join("");
      tocBox.hidden = false;

      if ("IntersectionObserver" in window) {
        var links = tocList.querySelectorAll("a");
        var observer = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              if (!entry.isIntersecting) return;
              links.forEach(function (a) {
                a.classList.toggle("active", a.getAttribute("data-toc-id") === entry.target.id);
              });
            });
          },
          { rootMargin: "-160px 0px -65% 0px" }
        );
        items.forEach(function (it) { observer.observe(it.el); });
      }
    }
  }

  /* ---------- Artikel terkait dari articles.json ---------- */
  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, may: 4, jun: 5, jul: 6, agu: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11 };
  function parseDate(value) {
    if (!value) return null;
    var d = new Date(value);
    if (!isNaN(d.getTime())) return d;
    var m = String(value).trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (!m) return null;
    var month = MONTHS[m[2].toLowerCase().slice(0, 3)];
    return month === undefined ? null : new Date(+m[3], month, +m[1]);
  }
  function formatDate(value) {
    var d = parseDate(value);
    return d ? d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "";
  }
  function categoryUrl(category) {
    return "../" + String(category || "").toLowerCase().trim().replace(/\s+/g, "-") + "/index.html";
  }
  function image(article) {
    var src = String(article.image || "").trim();
    return !src || src === "https://pleased-emerald-qh2dbzzgll.edgeone.app/" ? "../assets/images/blog/01.jpg" : src;
  }
  function readTimeOf(article) {
    var n = [article.title, article.excerpt, article.keywords].join(" ").split(/\s+/).filter(Boolean).length;
    return Math.max(3, Math.round(n / 4)) + " min baca";
  }

  var sideRoot = $("related-sidebar");
  var gridRoot = $("related-grid");
  var currentCategory = body.getAttribute("data-article-category") || "";

  if (sideRoot || gridRoot) {
    fetch(DATA_URL)
      .then(function (r) { return r.json(); })
      .then(function (articles) {
        if (!articles || !articles.length) return;
        var others = articles
          .filter(function (a) { return a.slug !== SLUG; })
          .sort(function (a, b) {
            var da = parseDate(a.date), db = parseDate(b.date);
            return (db ? db.getTime() : 0) - (da ? da.getTime() : 0);
          });
        var sameCat = others.filter(function (a) { return currentCategory && a.category === currentCategory; });
        var rest = others.filter(function (a) { return sameCat.indexOf(a) === -1; });
        var picks = sameCat.concat(rest);

        if (sideRoot) {
          sideRoot.innerHTML = picks
            .slice(0, 3)
            .map(function (a, i) {
              return (
                (i ? '<div class="h-px bg-border-subtle/60"></div>' : "") +
                '<a class="flex gap-3 group items-start" href="' + escapeHtml(a.url) + '">' +
                '<img alt="' + escapeHtml(a.title) + '" src="' + escapeHtml(image(a)) + '" loading="lazy" class="w-20 h-16 rounded-xl object-cover shrink-0 bg-surface-container group-hover:opacity-90 transition-opacity" />' +
                '<span class="flex flex-col min-w-0">' +
                '<span class="text-[10px] text-brand uppercase font-bold tracking-wide">' + escapeHtml(a.category || "Artikel") + "</span>" +
                '<span class="font-heading text-[13px] leading-snug font-bold text-on-surface group-hover:text-brand transition-colors line-clamp-2">' + escapeHtml(a.title) + "</span>" +
                '<span class="text-[11px] text-navy-muted mt-1">' + escapeHtml(readTimeOf(a)) + "</span>" +
                "</span></a>"
              );
            })
            .join("");
          var sideBox = $("related-sidebar-box");
          if (sideBox) sideBox.hidden = false;
        }

        if (gridRoot) {
          gridRoot.innerHTML = picks
            .slice(0, 3)
            .map(function (a) {
              var meta = [formatDate(a.date), readTimeOf(a)].filter(Boolean).join(" • ");
              return (
                '<article class="bg-surface rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:-translate-y-1 transition-all flex flex-col group">' +
                '<a href="' + escapeHtml(a.url) + '" class="relative block aspect-video overflow-hidden bg-surface-container" tabindex="-1" aria-hidden="true">' +
                '<img alt="' + escapeHtml(a.title) + '" src="' + escapeHtml(image(a)) + '" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />' +
                '<span class="absolute top-3 left-3 bg-navy-light/90 text-accent-yellow text-[10px] px-2.5 py-1 rounded-full font-bold uppercase tracking-wide">' + escapeHtml(a.category || "Artikel") + "</span></a>" +
                '<div class="p-space-md flex flex-col flex-1 justify-between gap-space-sm"><div>' +
                '<span class="text-label-meta text-navy-muted">' + escapeHtml(meta) + "</span>" +
                '<h3 class="font-heading text-headline-md font-bold text-on-surface group-hover:text-brand transition-colors mt-1 line-clamp-2"><a href="' + escapeHtml(a.url) + '">' + escapeHtml(a.title) + "</a></h3>" +
                '<p class="text-body-small text-on-surface-variant line-clamp-2 mt-2">' + escapeHtml(a.excerpt || "") + "</p></div>" +
                '<a href="' + escapeHtml(a.url) + '" class="pt-space-sm flex items-center justify-between text-label-meta font-semibold text-brand">' +
                '<span>Baca Selengkapnya</span><span class="material-symbols-outlined text-[18px]">arrow_forward</span></a>' +
                "</div></article>"
              );
            })
            .join("");
        }
      })
      .catch(function () { });
  }

  var moreLink = $("related-more-link");
  if (moreLink && currentCategory) {
    moreLink.href = categoryUrl(currentCategory);
    var label = moreLink.querySelector("[data-label]");
    if (label) label.textContent = "Lihat Semua Artikel " + currentCategory;
  }

  /* ---------- Clap, Newsletter, & Foto Penulis (Firebase) ---------- */
  var authorAvatarEl = document.querySelector("[data-author-initials]");
  var authorNameV2 = authorAvatarEl ? (authorAvatarEl.getAttribute("data-author-initials") || "").trim() : "";
  var baseJsV2 = document.currentScript && document.currentScript.src
    ? document.currentScript.src.replace(/[^/]+$/, "")
    : "../assets/js/";
  var fbBridgeV2 = document.createElement("script");
  fbBridgeV2.src = baseJsV2 + "blog-firebase.js";
  fbBridgeV2.onload = function () {
    if (!window.DialogikaBlogFirebase) return;
    window.DialogikaBlogFirebase.init({
      slug: SLUG,
      authorName: authorNameV2,
      avatarSelector: "[data-author-initials]",
      clapBtnSelector: "[data-clap]",
      clapCountSelector: "[data-clap-count]",
      activeClass: "text-brand",
      maxClaps: 10,
      toggleMode: false,
      newsletterFormSelector: "[data-newsletter-form]",
    });
  };
  document.head.appendChild(fbBridgeV2);

  /* ---------- Tampilan Mobile App (< 768px) — Desktop tidak tersentuh ---------- */
  function initMobileAppShell() {
    if (document.getElementById("mobile-bottom-nav")) return;

    var rootPrefix = baseJsV2.replace(/assets\/js\/?$/, "");
    var archiveUrl = rootPrefix + "artikel/";
    var SITE = "https://www.dialogika.co/";

    // 1. Dialogika Mobile Header (di atas <main>)
    var mainEl = document.getElementById("main-content") || document.querySelector("main");
    if (mainEl && !document.getElementById("mobile-compact-header")) {
      var headerHtml =
        '<header id="mobile-compact-header" class="md:hidden">' +
          '<a href="' + SITE + '" class="flex items-center" aria-label="Dialogika">' +
            '<img src="' + escapeHtml(rootPrefix + "assets/images/logo/logo.png") + '" alt="Dialogika" class="h-6 w-auto object-contain" />' +
          '</a>' +
          '<div class="flex items-center gap-1">' +
            '<button id="open-search-btn" type="button" aria-label="Cari artikel" class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors">' +
              '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">search</span>' +
            '</button>' +
            '<button id="open-notif-btn" type="button" aria-label="Notifikasi" aria-expanded="false" aria-controls="mobile-notif-popover" class="relative inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors">' +
              '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">notifications</span>' +
              '<span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent-yellow" aria-hidden="true"></span>' +
            '</button>' +
            '<a href="https://wa.me/6285162992597" target="_blank" rel="noopener noreferrer" aria-label="Konsultasi" class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-container-low text-on-surface hover:bg-surface-container transition-colors">' +
              '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">person</span>' +
            '</a>' +
            '<button id="open-drawer-btn" type="button" aria-label="Buka menu navigasi" aria-expanded="false" aria-controls="mobile-drawer" class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-brand text-on-primary hover:bg-royal-blue-hover transition-colors">' +
              '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">menu</span>' +
            '</button>' +
          '</div>' +
        '</header>';
      mainEl.insertAdjacentHTML("beforebegin", headerHtml);
    }

    // 2. Kumpulkan heading untuk Bottom Sheet Daftar Isi
    var headings = articleBody ? Array.prototype.slice.call(articleBody.querySelectorAll("h2")) : [];
    if (articleBody && headings.length < 2) {
      headings = Array.prototype.slice.call(articleBody.querySelectorAll("h3"));
    }
    var tocLinksHtml = headings
      .map(function (h, i) {
        var text = h.textContent.replace(/\s+/g, " ").trim();
        if (!text) return "";
        if (!h.id) h.id = "bagian-mobile-" + (i + 1);
        var num = (i + 1 < 10 ? "0" : "") + (i + 1) + ". ";
        return (
          '<a href="#' + escapeHtml(h.id) + '" class="mobile-toc-link px-3 py-2 rounded-lg text-body-small font-medium text-on-surface hover:bg-royal-blue-subtle transition-colors">' +
          escapeHtml(num + text) +
          "</a>"
        );
      })
      .filter(Boolean)
      .join("");

    if (!tocLinksHtml) {
      tocLinksHtml = '<p class="text-body-small text-on-surface-variant px-2 py-2">Daftar isi tidak tersedia untuk artikel ini.</p>';
    }

    // 3. Bottom Sheet, Bottom Nav, Notification Popover, Search Modal & Mobile Drawer
    var overlayHtml =
      '<div id="mobile-toc-backdrop" class="md:hidden hidden" aria-hidden="true"></div>' +
      '<section id="mobile-toc-sheet" aria-label="Daftar Isi Artikel" class="md:hidden hidden flex-col gap-3">' +
        '<div class="flex items-center justify-between pb-2 border-b border-border-subtle">' +
          '<div class="flex items-center gap-2">' +
            '<span class="material-symbols-outlined text-brand text-[20px]" aria-hidden="true">format_list_bulleted</span>' +
            '<h2 class="font-heading text-headline-sm font-bold text-on-surface">Daftar Isi Artikel</h2>' +
          '</div>' +
          '<button id="close-mobile-toc" type="button" aria-label="Tutup daftar isi" class="w-8 h-8 rounded-full bg-surface-container-low text-on-surface flex items-center justify-center">' +
            '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>' +
          '</button>' +
        '</div>' +
        '<nav class="flex flex-col gap-1">' + tocLinksHtml + "</nav>" +
      "</section>" +
      '<nav id="mobile-bottom-nav" aria-label="Navigasi utama mobile" class="md:hidden">' +
        '<ul class="grid grid-cols-5 items-center text-center">' +
          '<li><a href="' + SITE + '" class="flex flex-col items-center justify-center py-1 gap-0.5 text-[11px] font-semibold text-on-surface-variant hover:text-brand"><span class="material-symbols-outlined text-[22px]" aria-hidden="true">home</span><span>Beranda</span></a></li>' +
          '<li><a href="#main-content" aria-current="page" class="flex flex-col items-center justify-center py-1 gap-0.5 text-[11px] font-bold text-brand"><span class="material-symbols-outlined text-[22px]" style="font-variation-settings:\'FILL\' 1;" aria-hidden="true">article</span><span>Artikel</span></a></li>' +
          '<li><button id="toggle-mobile-toc" type="button" aria-expanded="false" aria-controls="mobile-toc-sheet" class="w-full flex flex-col items-center justify-center py-1 gap-0.5 text-[11px] font-semibold text-on-surface-variant hover:text-brand"><span class="material-symbols-outlined text-[22px]" aria-hidden="true">format_list_bulleted</span><span>Daftar Isi</span></button></li>' +
          '<li><button id="mobile-bottom-search" type="button" class="w-full flex flex-col items-center justify-center py-1 gap-0.5 text-[11px] font-semibold text-on-surface-variant hover:text-brand"><span class="material-symbols-outlined text-[22px]" aria-hidden="true">search</span><span>Search</span></button></li>' +
          '<li><a href="https://wa.me/6285162992597" target="_blank" rel="noopener noreferrer" class="flex flex-col items-center justify-center py-1 gap-0.5 text-[11px] font-bold text-whatsapp"><span class="material-symbols-outlined text-[22px]" style="font-variation-settings:\'FILL\' 1;" aria-hidden="true">chat</span><span>Konsultasi</span></a></li>' +
        "</ul>" +
      "</nav>" +
      // Notification Popover
      '<section id="mobile-notif-popover" aria-label="Notifikasi Terbaru" class="md:hidden hidden flex-col gap-2">' +
        '<div class="flex items-center justify-between pb-1 border-b border-border-subtle">' +
          '<span class="font-heading text-headline-sm font-bold text-on-surface">Pembaruan Terbaru</span>' +
          '<button id="close-notif-btn" type="button" aria-label="Tutup notifikasi" class="text-on-surface-variant hover:text-on-surface">' +
            '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>' +
          '</button>' +
        '</div>' +
        '<a href="' + escapeHtml(archiveUrl) + '" class="p-2.5 rounded-lg bg-surface-container-low flex flex-col gap-0.5 hover:bg-royal-blue-subtle">' +
          '<span class="text-label-meta font-bold text-brand">Artikel Terbaru</span>' +
          '<span class="text-body-small text-on-surface">Jelajahi panduan Public Speaking &amp; Komunikasi Dialogika</span>' +
        '</a>' +
        '<a href="' + SITE + 'program/" class="p-2.5 rounded-lg bg-surface-container-low flex flex-col gap-0.5 hover:bg-royal-blue-subtle">' +
          '<span class="text-label-meta font-bold text-whatsapp">Batch Terbuka</span>' +
          '<span class="text-body-small text-on-surface">Kelas Public Speaking Yogyakarta &amp; Bintaro</span>' +
        '</a>' +
      '</section>' +
      // Search Overlay Modal
      '<div id="mobile-search-backdrop" class="md:hidden hidden" aria-hidden="true"></div>' +
      '<section id="mobile-search-modal" aria-label="Cari di Blog Dialogika" class="md:hidden hidden flex-col gap-3">' +
        '<div class="flex items-start justify-between gap-2">' +
          '<div>' +
            '<h2 class="font-heading text-headline-md font-bold text-on-surface">Cari di Blog Dialogika</h2>' +
            '<p class="text-body-small text-on-surface-variant">Apa yang ingin kamu pelajari?</p>' +
          '</div>' +
          '<button id="close-search-btn" type="button" aria-label="Tutup pencarian" class="w-8 h-8 rounded-full bg-surface-container-low text-on-surface flex items-center justify-center shrink-0">' +
            '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>' +
          '</button>' +
        '</div>' +
        '<form action="' + escapeHtml(archiveUrl) + '" method="get" class="relative">' +
          '<label for="header-search-input" class="sr-only">Kata kunci artikel</label>' +
          '<input id="header-search-input" name="q" type="search" placeholder="Kata kunci artikel..." class="w-full pl-3 pr-10 py-2.5 rounded-lg bg-surface-container-low border border-outline-variant text-body-small text-on-surface focus:outline-none focus:ring-2 focus:ring-brand" />' +
          '<button type="submit" aria-label="Cari" class="absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-brand">' +
            '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">search</span>' +
          '</button>' +
        '</form>' +
        '<p class="text-label-meta text-on-surface-variant">Tekan Enter atau pilih topik populer:</p>' +
        '<div class="flex flex-wrap gap-1.5">' +
          '<a href="' + escapeHtml(archiveUrl) + '?q=Public+Speaking" class="mobile-search-chip px-3 py-1 rounded-full bg-royal-blue-subtle text-brand text-label-meta font-semibold">Public Speaking</a>' +
          '<a href="' + escapeHtml(archiveUrl) + '?q=Communication" class="mobile-search-chip px-3 py-1 rounded-full bg-royal-blue-subtle text-brand text-label-meta font-semibold">Communication</a>' +
          '<a href="' + escapeHtml(archiveUrl) + '?q=Interview" class="mobile-search-chip px-3 py-1 rounded-full bg-royal-blue-subtle text-brand text-label-meta font-semibold">Interview HRD</a>' +
          '<a href="' + escapeHtml(archiveUrl) + '?q=Storytelling" class="mobile-search-chip px-3 py-1 rounded-full bg-royal-blue-subtle text-brand text-label-meta font-semibold">Storytelling</a>' +
        '</div>' +
      '</section>' +
      // Mobile Navigation Drawer
      '<div id="mobile-drawer-backdrop" class="md:hidden hidden" aria-hidden="true"></div>' +
      '<aside id="mobile-drawer" aria-label="Menu navigasi Dialogika" class="md:hidden hidden flex-col">' +
        '<div class="px-4 py-3 border-b border-border-subtle flex items-center justify-between">' +
          '<div class="flex items-center">' +
            '<img src="' + escapeHtml(rootPrefix + "assets/images/logo/logo.png") + '" alt="Dialogika" class="h-6 w-auto object-contain" />' +
          '</div>' +
          '<button id="close-drawer-btn" type="button" aria-label="Tutup menu" class="w-9 h-9 rounded-full bg-surface-container-low text-on-surface flex items-center justify-center">' +
            '<span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>' +
          '</button>' +
        '</div>' +
        '<div class="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">' +
          '<button id="drawer-search-trigger" type="button" class="w-full px-3 py-2 rounded-lg bg-surface-container-low text-on-surface-variant text-body-small flex items-center gap-2 text-left">' +
            '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">search</span>' +
            '<span>Cari artikel</span>' +
          '</button>' +
          '<nav class="flex flex-col gap-1">' +
            '<a href="' + SITE + '" class="mobile-drawer-link px-3 py-2 rounded-lg font-heading text-headline-sm font-semibold text-on-surface hover:bg-surface-container-low">Home</a>' +
            '<div class="flex flex-col">' +
              '<button type="button" data-mobile-accordion aria-expanded="false" class="w-full px-3 py-2 rounded-lg font-heading text-headline-sm font-semibold text-on-surface hover:bg-surface-container-low flex items-center justify-between">' +
                '<span>Program</span><span class="material-symbols-outlined text-[20px]" aria-hidden="true">expand_more</span>' +
              '</button>' +
              '<div class="hidden pl-4 pr-2 py-1 flex-col gap-1 text-body-small text-on-surface-variant">' +
                '<span class="font-heading text-label-meta font-bold text-brand pt-1">Online</span>' +
                '<a href="' + SITE + 'program/basic-play.html" class="mobile-drawer-link py-1 hover:text-brand">Basic Play &amp; Basic Class</a>' +
                '<a href="' + SITE + 'program/kids-play.html" class="mobile-drawer-link py-1 hover:text-brand">Kids Play &amp; Kids Class</a>' +
                '<span class="font-heading text-label-meta font-bold text-brand pt-1">Offline</span>' +
                '<a href="' + SITE + 'program/first-class.html" class="mobile-drawer-link py-1 hover:text-brand">First Class &amp; First Private</a>' +
                '<span class="font-heading text-label-meta font-bold text-brand pt-1">Area</span>' +
                '<a href="' + SITE + 'program/index-jogja.html" class="mobile-drawer-link py-1 hover:text-brand">Yogyakarta, Bintaro, Solo, Banjarbaru, Surabaya</a>' +
              '</div>' +
            '</div>' +
            '<div class="flex flex-col">' +
              '<button type="button" data-mobile-accordion aria-expanded="false" class="w-full px-3 py-2 rounded-lg font-heading text-headline-sm font-semibold text-on-surface hover:bg-surface-container-low flex items-center justify-between">' +
                '<span>Position</span><span class="material-symbols-outlined text-[20px]" aria-hidden="true">expand_more</span>' +
              '</button>' +
              '<div class="hidden pl-4 pr-2 py-1 flex-col gap-1 text-body-small text-on-surface-variant">' +
                '<a href="' + SITE + 'intern/client-manager.html" class="mobile-drawer-link py-1 hover:text-brand">Client Manager &amp; Telemarketing</a>' +
                '<a href="' + SITE + 'intern/digital-marketing.html" class="mobile-drawer-link py-1 hover:text-brand">Digital Marketing &amp; Content Writing</a>' +
                '<a href="' + SITE + 'intern/hr-generalist.html" class="mobile-drawer-link py-1 hover:text-brand">HR Generalist &amp; Recruiter Specialist</a>' +
              '</div>' +
            '</div>' +
            '<a href="' + SITE + 'intern/resume/" class="mobile-drawer-link px-3 py-2 rounded-lg font-heading text-headline-sm font-semibold text-on-surface hover:bg-surface-container-low">Resume</a>' +
            '<div class="flex flex-col">' +
              '<button type="button" data-mobile-accordion aria-expanded="false" class="w-full px-3 py-2 rounded-lg font-heading text-headline-sm font-semibold text-on-surface hover:bg-surface-container-low flex items-center justify-between">' +
                '<span>More</span><span class="material-symbols-outlined text-[20px]" aria-hidden="true">expand_more</span>' +
              '</button>' +
              '<div class="hidden pl-4 pr-2 py-1 flex-col gap-1 text-body-small text-on-surface-variant">' +
                '<a href="' + SITE + 'about/" class="mobile-drawer-link py-1 hover:text-brand">Tentang Kami &amp; Mentor</a>' +
                '<a href="' + SITE + 'event/" class="mobile-drawer-link py-1 hover:text-brand">Acara &amp; Webinar</a>' +
                '<a href="' + SITE + 'shop/" class="mobile-drawer-link py-1 hover:text-brand">Merchandise &amp; Buku</a>' +
                '<a href="' + SITE + 'service/" class="mobile-drawer-link py-1 hover:text-brand">Layanan Corporate</a>' +
                '<a href="' + SITE + 'help/" class="mobile-drawer-link py-1 hover:text-brand">FAQ &amp; Bantuan</a>' +
              '</div>' +
            '</div>' +
            '<a href="' + escapeHtml(archiveUrl) + '" class="mobile-drawer-link px-3 py-2 rounded-lg bg-royal-blue-subtle font-heading text-headline-sm font-bold text-brand">Artikel</a>' +
          '</nav>' +
        '</div>' +
        '<div class="p-4 border-t border-border-subtle">' +
          '<a href="https://wa.me/6285162992597" target="_blank" rel="noopener noreferrer" class="mobile-drawer-link w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-whatsapp text-white font-headline text-headline-sm font-bold">' +
            '<span class="material-symbols-outlined text-[18px]" aria-hidden="true">chat</span>' +
            '<span>Konsultasi Gratis</span>' +
          '</a>' +
        '</div>' +
      '</aside>';

    document.body.insertAdjacentHTML("beforeend", overlayHtml);

    // 4. Event listeners untuk Daftar Isi Bottom Sheet
    var toggleTocBtn = $("toggle-mobile-toc");
    var closeTocBtn = $("close-mobile-toc");
    var tocSheet = $("mobile-toc-sheet");
    var tocBackdrop = $("mobile-toc-backdrop");

    function setTocOpen(open) {
      if (!tocSheet || !tocBackdrop || !toggleTocBtn) return;
      tocSheet.classList.toggle("hidden", !open);
      tocSheet.classList.toggle("flex", open);
      tocBackdrop.classList.toggle("hidden", !open);
      toggleTocBtn.setAttribute("aria-expanded", String(open));
    }

    if (toggleTocBtn) {
      toggleTocBtn.addEventListener("click", function () {
        setTocOpen(toggleTocBtn.getAttribute("aria-expanded") !== "true");
      });
    }
    if (closeTocBtn) closeTocBtn.addEventListener("click", function () { setTocOpen(false); });
    if (tocBackdrop) tocBackdrop.addEventListener("click", function () { setTocOpen(false); });
    document.querySelectorAll(".mobile-toc-link").forEach(function (link) {
      link.addEventListener("click", function () { setTocOpen(false); });
    });

    // 5. Notification Popover
    var openNotif = $("open-notif-btn");
    var closeNotif = $("close-notif-btn");
    var notifPopover = $("mobile-notif-popover");
    function setNotifOpen(open) {
      if (!notifPopover || !openNotif) return;
      notifPopover.classList.toggle("hidden", !open);
      notifPopover.classList.toggle("flex", open);
      openNotif.setAttribute("aria-expanded", String(open));
    }
    if (openNotif) openNotif.addEventListener("click", function () { setNotifOpen(notifPopover.classList.contains("hidden")); });
    if (closeNotif) closeNotif.addEventListener("click", function () { setNotifOpen(false); });

    // 6. Search Overlay Modal
    var openSearch = $("open-search-btn");
    var bottomSearch = $("mobile-bottom-search");
    var closeSearch = $("close-search-btn");
    var searchModal = $("mobile-search-modal");
    var searchBackdrop = $("mobile-search-backdrop");
    var searchInput = $("header-search-input");
    function setSearchOpen(open) {
      if (!searchModal || !searchBackdrop) return;
      searchModal.classList.toggle("hidden", !open);
      searchModal.classList.toggle("flex", open);
      searchBackdrop.classList.toggle("hidden", !open);
      if (open && searchInput) searchInput.focus();
    }
    if (openSearch) openSearch.addEventListener("click", function () { setNotifOpen(false); setSearchOpen(true); });
    if (bottomSearch) bottomSearch.addEventListener("click", function () { setNotifOpen(false); setSearchOpen(true); });
    if (closeSearch) closeSearch.addEventListener("click", function () { setSearchOpen(false); });
    if (searchBackdrop) searchBackdrop.addEventListener("click", function () { setSearchOpen(false); });
    document.querySelectorAll(".mobile-search-chip").forEach(function (chip) {
      chip.addEventListener("click", function () { setSearchOpen(false); });
    });

    // 7. Mobile Navigation Drawer + Accordions
    var openDrawer = $("open-drawer-btn");
    var closeDrawer = $("close-drawer-btn");
    var drawer = $("mobile-drawer");
    var drawerBackdrop = $("mobile-drawer-backdrop");
    var drawerSearchTrigger = $("drawer-search-trigger");
    function setDrawerOpen(open) {
      if (!drawer || !drawerBackdrop || !openDrawer) return;
      drawer.classList.toggle("hidden", !open);
      drawer.classList.toggle("flex", open);
      drawerBackdrop.classList.toggle("hidden", !open);
      openDrawer.setAttribute("aria-expanded", String(open));
    }
    if (openDrawer) openDrawer.addEventListener("click", function () { setNotifOpen(false); setDrawerOpen(true); });
    if (closeDrawer) closeDrawer.addEventListener("click", function () { setDrawerOpen(false); });
    if (drawerBackdrop) drawerBackdrop.addEventListener("click", function () { setDrawerOpen(false); });
    if (drawerSearchTrigger) drawerSearchTrigger.addEventListener("click", function () { setDrawerOpen(false); setSearchOpen(true); });
    document.querySelectorAll(".mobile-drawer-link").forEach(function (link) {
      link.addEventListener("click", function () { setDrawerOpen(false); });
    });
    document.querySelectorAll("[data-mobile-accordion]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var panel = btn.nextElementSibling;
        var expanded = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!expanded));
        if (panel) {
          panel.classList.toggle("hidden", expanded);
          panel.classList.toggle("flex", !expanded);
        }
      });
    });
  }

  initMobileAppShell();
})();