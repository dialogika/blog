(function () {
  "use strict";

  var body = document.body;
  var panel = document.querySelector(".mobile-panel");
  var scrim = document.querySelector(".page-scrim");
  var mobileToggles = Array.prototype.slice.call(
    document.querySelectorAll(
      ".mobile-toggle, #mobile-menu-trigger, .mobile-navigation-icon",
    ),
  );
  var searchOverlay = document.querySelector(".search-overlay");
  var searchInput = document.getElementById("site-search");
  var cards = [];

  function safeText(value, fallback) {
    return value && String(value).trim() ? String(value).trim() : fallback;
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getCategory(article) {
    var explicit = safeText(article.category, "");
    if (explicit) return explicit;
    var keywords = safeText(article.keywords, "General");
    return keywords.split(",")[0].trim() || "General";
  }

  var MONTHS = {
    januari: 0, jan: 0,
    februari: 1, feb: 1,
    maret: 2, mar: 2,
    april: 3, apr: 3,
    mei: 4, may: 4,
    juni: 5, jun: 5,
    juli: 6, jul: 6,
    agustus: 7, aug: 7,
    september: 8, sep: 8,
    oktober: 9, okt: 9, oct: 9,
    november: 10, nov: 10,
    desember: 11, des: 11, dec: 11
  };

  function parseDate(value) {
    var raw = safeText(value, "");
    if (!raw) return null;
    var direct = new Date(raw);
    if (!isNaN(direct.getTime())) return direct;
    var m = raw.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (!m) return null;
    var month = MONTHS[m[2].toLowerCase()];
    if (month === undefined) return null;
    return new Date(+m[3], month, +m[1]);
  }

  function formatDate(value) {
    if (!value) return "Tanggal belum tersedia";
    var date = parseDate(value);
    if (!date) return "Tanggal belum tersedia";
    return date.toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }

  function estimateReadTime(article) {
    var source = [article.title, article.excerpt, article.keywords]
      .join(" ")
      .trim();
    var words = source ? source.split(/\s+/).length : 0;
    return Math.max(3, Math.round(words / 4)) + " min baca";
  }

  function getImage(article, fallback) {
    var image = safeText(article.image, "");
    if (!image || image === "https://pleased-emerald-qh2dbzzgll.edgeone.app/")
      return fallback;
    return image;
  }

  function getSearch(article) {
    return [
      article.title,
      article.excerpt,
      article.keywords,
      getCategory(article),
    ]
      .join(" ")
      .toLowerCase();
  }

  function setCards() {
    cards = Array.prototype.slice.call(
      document.querySelectorAll(".searchable-card"),
    );
  }

  function setMobileMenu(open) {
    if (!panel || !scrim) return;
    panel.classList.toggle("open", open);
    scrim.classList.toggle("show", open);
    panel.setAttribute("aria-hidden", String(!open));
    if (mobileToggles.length) {
      mobileToggles.forEach(function (toggle) {
        toggle.setAttribute("aria-expanded", String(open));
      });
    }
    body.classList.toggle("no-scroll", open);
  }

  function setSearch(open) {
    if (!searchOverlay) return;
    searchOverlay.classList.toggle("open", open);
    searchOverlay.setAttribute("aria-hidden", String(!open));
    body.classList.toggle("no-scroll", open);
    if (open && searchInput)
      setTimeout(function () {
        searchInput.focus();
      }, 150);
  }

  function filterArticles(term) {
    var query = (term || "").trim().toLowerCase();
    var visible = 0;
    cards.forEach(function (card) {
      var searchable =
        (card.getAttribute("data-search") || "") + " " + card.textContent;
      var content = searchable.toLowerCase();
      var show = !query || content.indexOf(query) !== -1;
      card.classList.toggle("search-hidden", !show);
      if (show) visible += 1;
    });
    var emptyState = document.querySelector(".search-empty");
    if (emptyState) emptyState.style.display = visible ? "none" : "block";
    var latest = document.getElementById("latest");
    if (latest) latest.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function badgeClass(category) {
    var c = String(category || "").toLowerCase();
    if (/mental|health|psych|stres|emosi/.test(c))
      return "bg-badge-mind text-badge-mind-text";
    if (/self|diri|develop|confiden|percaya/.test(c))
      return "bg-badge-mind text-badge-mind-text";
    if (/komunikasi|communication|interview|hrd|karier|career|kerja/.test(c))
      return "bg-badge-comm text-badge-comm-text";
    return "bg-badge-speaking text-badge-speaking-text";
  }

  function categoryPill(category, href, extra) {
    return (
      '<a class="post-category inline-block ' +
      badgeClass(category) +
      " text-label-pill px-2.5 py-1 rounded-full uppercase tracking-wider " +
      (extra || "") +
      '" href="' +
      href +
      '">' +
      escapeHtml(category) +
      "</a>"
    );
  }

  function renderHeroPosts(list) {
    var root = document.getElementById("hero-post-list");
    if (!root) return;
    root.innerHTML = list
      .map(function (article, index) {
        var category = getCategory(article);
        var accent = index === 1 ? " accent-card" : "";
        return (
          '<article class="single-hero-blog-post searchable-card' +
          accent +
          ' bg-surface-card rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 p-space-md flex flex-col sm:flex-row gap-space-md group" data-search="' +
          escapeHtml(getSearch(article)) +
          '"><a href="' +
          escapeHtml(article.url) +
          '" class="block w-full sm:w-40 h-36 shrink-0 rounded-xl overflow-hidden bg-surface-container relative"><img src="' +
          escapeHtml(
            getImage(article, "assets/images/latest-post/0" + (index + 1) + ".jpg"),
          ) +
          '" alt="' +
          escapeHtml(article.title) +
          '" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /></a>' +
          '<div class="flex-1 min-w-0 flex flex-col justify-between"><div><div class="hero-blog-post-top flex flex-wrap items-center gap-2 text-label-meta text-on-surface-variant mb-1.5">' +
          categoryPill(category, "#latest", "!py-0.5 !px-2 max-w-[160px] truncate") +
          "<span>Oleh Dialogika</span></div>" +
          '<h3 class="hero-blog-post-title font-heading text-headline-sm md:text-[17px] font-bold text-on-surface group-hover:text-primary transition-colors leading-snug line-clamp-2"><a href="' +
          escapeHtml(article.url) +
          '">' +
          escapeHtml(article.title) +
          '</a></h3><p class="text-body-small text-on-surface-variant mt-1 line-clamp-2">' +
          escapeHtml(
            safeText(article.excerpt, "Baca insight terbaru dari Dialogika."),
          ) +
          '</p></div><div class="post-meta flex items-center justify-between pt-2 text-label-meta text-on-surface-variant"><span class="flex items-center gap-1"><span class="material-symbols-outlined text-[14px]">calendar_today</span> ' +
          escapeHtml(formatDate(article.date)) +
          "</span><span>" +
          escapeHtml(estimateReadTime(article)) +
          "</span></div></div></article>"
        );
      })
      .join("");
  }

  function renderTrending(leftItems, article) {
    var list = document.getElementById("trending-list");
    var feature = document.getElementById("trending-feature");
    if (!list || !feature) return;

    list.innerHTML = leftItems
      .map(function (article) {
        var category = getCategory(article);
        return (
          '<article class="trending-single-item searchable-card bg-surface-card rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 flex flex-col group" data-search="' +
          escapeHtml(getSearch(article)) +
          '"><a class="trending-post-thum relative block w-full aspect-[16/9] overflow-hidden bg-surface-container" href="' +
          escapeHtml(article.url) +
          '"><img src="' +
          escapeHtml(getImage(article, "assets/images/latest-post/01.jpg")) +
          '" alt="' +
          escapeHtml(article.title) +
          '" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /><span class="absolute bottom-2 right-2 bg-navy-light/80 text-on-primary text-[11px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1"><span class="material-symbols-outlined text-[13px]">schedule</span>' +
          escapeHtml(estimateReadTime(article)) +
          '</span></a><div class="trending-post-content p-space-lg flex-1 flex flex-col justify-between"><div>' +
          '<div class="mb-2">' +
          categoryPill(category, "#latest", "max-w-full truncate") +
          '</div><h3 class="font-heading text-headline-md font-bold text-on-surface group-hover:text-primary transition-colors leading-snug line-clamp-3"><a href="' +
          escapeHtml(article.url) +
          '">' +
          escapeHtml(article.title) +
          '</a></h3></div><div class="post-meta pt-space-md mt-space-md border-t border-border-subtle/50 flex items-center justify-between text-label-meta text-on-surface-variant"><span class="flex items-center gap-2"><span class="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center font-bold text-[11px] text-primary">DG</span><span class="font-medium text-on-surface">Dialogika</span></span><span>' +
          escapeHtml(formatDate(article.date)) +
          "</span></div></div></article>"
        );
      })
      .join("");

    if (!article) {
      feature.innerHTML = "";
      return;
    }
    feature.innerHTML =
      '<article class="trending-feature searchable-card relative bg-surface-card rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col md:flex-row group" data-search="' +
      escapeHtml(getSearch(article)) +
      '"><a href="' +
      escapeHtml(article.url) +
      '" class="block md:w-1/2 aspect-[16/9] md:aspect-auto md:min-h-[260px] overflow-hidden bg-surface-container"><img src="' +
      escapeHtml(
        getImage(article, "assets/images/blog/blog-details-video.jpg"),
      ) +
      '" alt="' +
      escapeHtml(article.title) +
      '" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" /></a><div class="feature-content md:w-1/2 p-space-lg md:p-space-xl flex flex-col justify-center gap-space-sm"><span class="post-category inline-flex items-center gap-1 w-fit bg-primary text-on-primary text-label-pill px-3 py-1 rounded-full uppercase tracking-wider"><span class="material-symbols-outlined text-[14px]">local_fire_department</span>Most Popular</span><h3 class="font-heading text-headline-md md:text-headline-lg font-extrabold text-on-surface group-hover:text-primary transition-colors leading-tight"><a href="' +
      escapeHtml(article.url) +
      '">' +
      escapeHtml(article.title) +
      '</a></h3><p class="text-body-default text-on-surface-variant line-clamp-3">' +
      escapeHtml(
        safeText(
          article.excerpt,
          "Artikel pilihan untuk meningkatkan komunikasi dan rasa percaya diri.",
        ),
      ) +
      '</p><div class="post-meta flex flex-wrap items-center gap-2 text-label-meta text-on-surface-variant"><span>' +
      escapeHtml(estimateReadTime(article)) +
      "</span><span>•</span><span>" +
      escapeHtml(getCategory(article)) +
      '</span></div><a href="' +
      escapeHtml(article.url) +
      '" class="inline-flex items-center gap-1 font-heading text-headline-sm font-bold text-primary hover:text-royal-blue-hover mt-1">Baca artikel <span class="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">arrow_forward</span></a></div></article>';
  }

  function renderFollowing(list) {
    var root = document.getElementById("following-list");
    if (!root) return;
    root.innerHTML = list
      .map(function (article, index) {
        var category = getCategory(article);
        return (
          '<article class="following-card searchable-card bg-surface-card rounded-2xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 flex flex-col group" data-search="' +
          escapeHtml(getSearch(article)) +
          '"><a class="following-image relative block w-full aspect-[16/10] overflow-hidden bg-surface-container" href="' +
          escapeHtml(article.url) +
          '"><img src="' +
          escapeHtml(getImage(article, "assets/images/blog/01.jpg")) +
          '" alt="' +
          escapeHtml(article.title) +
          '" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /><span class="card-number absolute top-3 left-3 w-10 h-10 rounded-xl bg-accent-yellow text-navy-light font-heading font-extrabold flex items-center justify-center shadow-md">' +
          String(index + 1).padStart(2, "0") +
          '</span></a><div class="following-content p-space-lg flex-1 flex flex-col"><div class="mb-2">' +
          categoryPill(category, "#latest", "max-w-full truncate") +
          '</div><h3 class="font-heading text-headline-md font-bold text-on-surface group-hover:text-primary transition-colors leading-snug line-clamp-2 mb-2"><a href="' +
          escapeHtml(article.url) +
          '">' +
          escapeHtml(article.title) +
          '</a></h3><p class="text-body-small text-on-surface-variant line-clamp-3">' +
          escapeHtml(
            safeText(
              article.excerpt,
              "Insight terbaru dari Dialogika untuk bantu kamu berkembang.",
            ),
          ) +
          '</p><div class="post-meta mt-auto pt-space-md flex items-center justify-between text-label-meta text-on-surface-variant"><span>' +
          escapeHtml(formatDate(article.date)) +
          "</span><span>" +
          escapeHtml(estimateReadTime(article)) +
          "</span></div></div></article>"
        );
      })
      .join("");
  }

  function articleDateMs(article, field) {
    var d = article && article[field] ? parseDate(article[field]) : null;
    return d ? d.getTime() : 0;
  }

  function sortNewestCreated(articles) {
    return (articles || []).slice().sort(function (a, b) {
      var ca = Number(a && a.createdAt) || 0;
      var cb = Number(b && b.createdAt) || 0;
      var da = articleDateMs(a, "date");
      var db = articleDateMs(b, "date");
      var pa = ca || da || Number(a && a.updatedAt) || 0;
      var pb = cb || db || Number(b && b.updatedAt) || 0;
      if (pb !== pa) return pb - pa;
      if (cb !== ca) return cb - ca;
      if (db !== da) return db - da;
      return (Number(b && b.updatedAt) || 0) - (Number(a && a.updatedAt) || 0);
    });
  }

  function latestUpdateMs(article) {
    if (!article) return 0;
    var updatedFieldMs = articleDateMs(article, "updated");
    var dateMs = articleDateMs(article, "date");
    /* Abaikan updatedAt hasil import massal (artikel import tidak punya createdAt). */
    var editorialMs = article.createdAt
      ? Math.max(Number(article.updatedAt) || 0, Number(article.createdAt) || 0)
      : 0;
    return Math.max(updatedFieldMs, editorialMs, dateMs);
  }

  function sortLatestUpdated(articles) {
    return (articles || []).slice().sort(function (a, b) {
      var ua = latestUpdateMs(a);
      var ub = latestUpdateMs(b);
      if (ub !== ua) return ub - ua;
      var fa = articleDateMs(a, "updated");
      var fb = articleDateMs(b, "updated");
      if (fb !== fa) return fb - fa;
      return articleDateMs(b, "date") - articleDateMs(a, "date");
    });
  }

  /* "Diperbarui <tgl>" untuk artikel remake/upgrade, selain itu tanggal terbit. */
  function articleDateLabel(article) {
    if (article.updated) return "Diperbarui " + formatDate(article.updated);
    if (article.createdAt && article.updatedAt && article.updatedAt > article.createdAt + 60000)
      return "Diperbarui " + formatDate(new Date(article.updatedAt).toISOString());
    return formatDate(article.date);
  }

  function renderSidebar(list) {
    var root = document.getElementById("latest-sidebar-list");
    if (!root) return;
    root.innerHTML = list
      .map(function (article, index) {
        var dateText = articleDateLabel(article);
        return (
          '<a class="latest-item searchable-card flex items-center gap-3 py-2.5 border-b border-border-subtle/50 last:border-0 group" data-search="' +
          escapeHtml(getSearch(article)) +
          '" href="' +
          escapeHtml(article.url) +
          '"><img src="' +
          escapeHtml(
            getImage(
              article,
              "assets/images/latest-post/0" + (index + 1) + ".jpg",
            ),
          ) +
          '" alt="' +
          escapeHtml(article.title) +
          '" loading="lazy" class="w-16 h-16 rounded-xl object-cover shrink-0 bg-surface-container" /><span class="min-w-0 flex flex-col gap-0.5"><small class="text-label-meta text-primary font-semibold truncate">' +
          escapeHtml(getCategory(article)) +
          '</small><b class="font-heading text-[14px] leading-snug font-bold text-on-surface group-hover:text-primary transition-colors line-clamp-2">' +
          escapeHtml(article.title) +
          '</b><span class="text-[11px] text-on-surface-variant truncate">' +
          escapeHtml(dateText) +
          "</span></span></a>"
        );
      })
      .join("");
  }

  function renderRecent(list) {
    var root = document.getElementById("recent-list");
    if (!root) return;
    root.innerHTML = list
      .map(function (article) {
        var author = safeText(article.author, "Dialogika");
        var dateLabel = formatDate(article.date);
        return (
          '<article class="recent-card searchable-card bg-surface-card rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 p-3 flex gap-3 group" data-search="' +
          escapeHtml(getSearch(article)) +
          '"><a href="' +
          escapeHtml(article.url) +
          '" class="block w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-xl overflow-hidden bg-surface-container"><img src="' +
          escapeHtml(getImage(article, "assets/images/blog/01.jpg")) +
          '" alt="' +
          escapeHtml(article.title) +
          '" loading="lazy" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /></a><div class="min-w-0 flex flex-col"><a class="post-category text-label-meta text-primary font-semibold truncate" href="#recent">' +
          escapeHtml(getCategory(article)) +
          '</a><h3 class="font-heading text-[15px] leading-snug font-bold text-on-surface group-hover:text-primary transition-colors line-clamp-2 mt-0.5"><a href="' +
          escapeHtml(article.url) +
          '">' +
          escapeHtml(article.title) +
          '</a></h3><p class="text-body-small text-on-surface-variant line-clamp-1 mt-0.5">' +
          escapeHtml(
            safeText(
              article.excerpt,
              "Temukan artikel terbaru dari Dialogika.",
            ),
          ) +
          '</p><div class="post-meta mt-auto pt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label-meta text-on-surface-variant"><span>' +
          escapeHtml(author) +
          "</span><span>•</span><span>" +
          escapeHtml(dateLabel) +
          "</span><span>•</span><span>" +
          escapeHtml(estimateReadTime(article)) +
          "</span></div></div></article>"
        );
      })
      .join("");
  }

  function updateTopicCounts(articles) {
    document.querySelectorAll("[data-topic-filter]").forEach(function (button) {
      var topic = (
        button.getAttribute("data-topic-filter") || ""
      ).toLowerCase();
      var count = articles.filter(function (article) {
        return getSearch(article).indexOf(topic) !== -1;
      }).length;
      var label = button.querySelector("small");
      if (label) label.textContent = count + " artikel";
    });
    document.querySelectorAll("[data-category-count]").forEach(function (el) {
      var topic = (el.getAttribute("data-category-count") || "").toLowerCase();
      var count = articles.filter(function (article) {
        return getSearch(article).indexOf(topic) !== -1;
      }).length;
      if (count) el.textContent = count + " artikel terbit";
    });
  }

  function bindStaticUi() {
    mobileToggles.forEach(function (toggle) {
      toggle.addEventListener("click", function () {
        setMobileMenu(true);
      });
    });
    var mobileClose = document.querySelector(".mobile-close");
    if (mobileClose)
      mobileClose.addEventListener("click", function () {
        setMobileMenu(false);
      });
    if (scrim)
      scrim.addEventListener("click", function () {
        setMobileMenu(false);
      });
    document.querySelectorAll(".mobile-panel a").forEach(function (link) {
      link.addEventListener("click", function () {
        setMobileMenu(false);
      });
    });

    document.querySelectorAll(".js-search-open").forEach(function (button) {
      button.addEventListener("click", function () {
        setSearch(true);
      });
    });
    var searchClose = document.querySelector(".search-close");
    if (searchClose)
      searchClose.addEventListener("click", function () {
        setSearch(false);
      });
    if (searchOverlay)
      searchOverlay.addEventListener("click", function (event) {
        if (event.target === searchOverlay) setSearch(false);
      });
    var searchForm = document.querySelector("[data-search-form]");
    if (searchForm) {
      searchForm.addEventListener("submit", function (event) {
        event.preventDefault();
        filterArticles(searchInput ? searchInput.value : "");
        setSearch(false);
      });
    }

    document.querySelectorAll("[data-topic-filter]").forEach(function (button) {
      button.addEventListener("click", function () {
        filterArticles(button.getAttribute("data-topic-filter"));
      });
    });
    document.querySelectorAll("[data-topic-link]").forEach(function (link) {
      link.addEventListener("click", function () {
        filterArticles(link.getAttribute("data-topic-link"));
      });
    });

    var newsletterForm = document.querySelector("[data-newsletter-form]");
    if (newsletterForm) {
      newsletterForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var status = event.currentTarget.querySelector("small");
        if (status)
          status.textContent =
            "Terima kasih! Pendaftaran newsletter akan segera tersedia.";
        event.currentTarget.reset();
      });
    }

    document.querySelectorAll("[data-video-tab]").forEach(function (button) {
      button.addEventListener("click", function () {
        document.querySelectorAll("[data-video-tab]").forEach(function (item) {
          item.classList.remove("active");
        });
        button.classList.add("active");
      });
    });

    var scrollTop = document.querySelector(".scroll-top");
    if (scrollTop) {
      window.addEventListener(
        "scroll",
        function () {
          scrollTop.classList.toggle("visible", window.scrollY > 500);
        },
        { passive: true },
      );
      scrollTop.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        setMobileMenu(false);
        setSearch(false);
      }
    });
  }

  var trendingBound = false;
  function bindTrendingControls() {
    if (trendingBound) return;
    trendingBound = true;
    var offset = 0;
    function rotateTrending(direction) {
      var trendingItems = Array.prototype.slice.call(
        document.querySelectorAll(".trending-single-item"),
      );
      if (!trendingItems.length) return;
      offset =
        (offset + direction + trendingItems.length) % trendingItems.length;
      trendingItems.forEach(function (item, index) {
        item.style.order =
          (index - offset + trendingItems.length) % trendingItems.length;
      });
    }
    var next = document.querySelector("[data-slider-next]");
    var prev = document.querySelector("[data-slider-prev]");
    if (next)
      next.addEventListener("click", function () {
        rotateTrending(1);
      });
    if (prev)
      prev.addEventListener("click", function () {
        rotateTrending(-1);
      });
  }

  /* ---------------- New Article (kartu besar kiri) ---------------- */
  function renderFeatured(article) {
    if (!article) return;
    var card = document.getElementById("featured-card");
    var img = document.getElementById("featured-image");
    var category = document.getElementById("featured-category");
    var date = document.getElementById("featured-date");
    var title = document.getElementById("featured-title");
    var excerpt = document.getElementById("featured-excerpt");
    var link = document.getElementById("featured-link");
    if (card) card.setAttribute("data-search", getSearch(article));
    if (img) {
      img.src = getImage(article, "assets/images/blog/blog-details-1.jpg");
      img.alt = article.title || "";
    }
    if (category) category.textContent = getCategory(article);
    if (date) date.textContent = articleDateLabel(article);
    if (title) {
      title.innerHTML =
        '<a href="' + escapeHtml(article.url) + '">' + escapeHtml(article.title) + "</a>";
    }
    if (excerpt)
      excerpt.textContent = safeText(article.excerpt, "Baca artikel terbaru dari Dialogika.");
    if (link) link.href = article.url;
  }

  /* ---------------- Statistik pembaca (Firestore) ----------------
     claps   : article_claps   → Popular Article
     monthly : article_period_stats bulan ini (views + claps) → Most Popular
     weekly  : article_period_stats minggu ini (views)        → Weekly Trending
     views   : article_stats (total views)                    → Give this Article a Shot! (paling jarang dibaca)
     + assets/data/home-seed.json: data dummy weekly/monthly yang dijumlahkan dengan data asli
       sampai tanggal `until` (selama data kunjungan asli belum terkumpul).
     Hasil disimpan 30 menit di localStorage supaya tidak membaca Firestore tiap reload. */
  var STATS_CACHE_KEY = "dialogika-home-stats-v1";
  var STATS_TTL = 30 * 60 * 1000;
  var STATS_WAIT = 2500;
  var VIEW_SAMPLE = 150;

  function readStatsCache() {
    try {
      var cached = JSON.parse(localStorage.getItem(STATS_CACHE_KEY) || "null");
      if (!cached || !cached.stats || Date.now() - cached.at > STATS_TTL) return null;
      return cached.stats;
    } catch (e) {
      return null;
    }
  }

  function writeStatsCache(stats) {
    try {
      localStorage.setItem(STATS_CACHE_KEY, JSON.stringify({ at: Date.now(), stats: stats }));
    } catch (e) { /* abaikan */ }
  }

  function fetchStats() {
    var db = window.BlogDB;
    if (!db || typeof db.getTopClaps !== "function" || !db.isConfigured())
      return Promise.resolve(null);
    var keys = db.periodKeys();
    function safe(promise) {
      return promise.catch(function () { return null; });
    }
    return Promise.all([
      safe(db.getTopClaps(30)),
      safe(db.getTopViews(VIEW_SAMPLE)),
      safe(db.getTopPeriod(keys.week, 15)),
      safe(db.getTopPeriod(keys.month, 30)),
    ]).then(function (r) {
      if (r[0] === null && r[1] === null && r[2] === null && r[3] === null) return null;
      var stats = {
        claps: r[0] || [],
        views: r[1] || [],
        weekly: r[2] || [],
        monthly: r[3] || [],
        viewsOk: r[1] !== null,
      };
      writeStatsCache(stats);
      return stats;
    });
  }

  function loadDownloads() {
    return fetch("assets/data/downloads.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; });
  }

  function loadSeed() {
    return fetch("assets/data/home-seed.json", { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  /* Gabungkan data dummy ke statistik asli (dijumlahkan per slug). Angka mingguan
     diberi variasi per minggu supaya Weekly Trending tidak sama terus. */
  function mergeSeed(stats, seed) {
    stats = stats || { claps: [], views: [], weekly: [], monthly: [], viewsOk: false };
    if (!seed || !Array.isArray(seed.articles)) return stats;
    if (seed.until && new Date(seed.until + "T23:59:59+07:00").getTime() < Date.now()) return stats;
    var week = String(Math.floor((Date.now() + 3 * 86400000 + 7 * 3600000) / 604800000));
    function sum(rows, add) {
      var map = {};
      (rows || []).forEach(function (r) { map[r.slug] = { slug: r.slug, views: r.views || 0, claps: r.claps || 0 }; });
      add.forEach(function (r) {
        var m = map[r.slug] || (map[r.slug] = { slug: r.slug, views: 0, claps: 0 });
        m.views += r.views;
        m.claps += r.claps;
      });
      return Object.keys(map).map(function (k) { return map[k]; });
    }
    var weeklyAdd = seed.articles.map(function (r) {
      var factor = 0.35 + (dailyRank(week + r.slug) % 1000) / 1000; // 0.35 – 1.35
      return { slug: r.slug, views: Math.round((r.weekly || 0) * factor), claps: 0 };
    });
    var monthlyAdd = seed.articles.map(function (r) {
      return { slug: r.slug, views: r.monthly || 0, claps: r.claps || 0 };
    });
    return {
      claps: stats.claps,
      views: stats.views,
      viewsOk: stats.viewsOk,
      weekly: sum(stats.weekly, weeklyAdd),
      monthly: sum(stats.monthly, monthlyAdd),
    };
  }

  /* Urutan acak yang tetap sepanjang hari (tidak berubah tiap reload). */
  function dailyRank(slug) {
    var seed = new Date().toISOString().slice(0, 10) + String(slug);
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function buildSections(articles, downloads, stats) {
    stats = stats || { claps: [], views: [], weekly: [], monthly: [], viewsOk: false };
    var newest = sortNewestCreated(articles);
    var bySlug = {};
    newest.forEach(function (a) {
      if (a && a.slug) bySlug[a.slug] = a;
    });

    // Satu artikel hanya tampil di satu section (kecuali sidebar Latest Post).
    var used = {};
    function pick(n, sources) {
      var out = [];
      for (var s = 0; s < sources.length && out.length < n; s++) {
        var list = sources[s];
        for (var i = 0; i < list.length && out.length < n; i++) {
          var a = list[i];
          if (!a || !a.slug || used[a.slug]) continue;
          used[a.slug] = true;
          out.push(a);
        }
      }
      return out;
    }
    function ranked(rows, score) {
      return (rows || [])
        .filter(function (r) { return r && bySlug[r.slug] && score(r) > 0; })
        .sort(function (x, y) { return score(y) - score(x); })
        .map(function (r) { return bySlug[r.slug]; });
    }

    var byClaps = ranked(stats.claps, function (r) { return r.count; });
    var byViews = ranked(stats.views, function (r) { return r.views; });
    var byMonth = ranked(stats.monthly, function (r) { return r.views + r.claps; });
    var byWeek = ranked(stats.weekly, function (r) { return r.views; });
    var withCheatsheet = newest.filter(function (a) {
      var d = downloads && downloads[a.slug];
      return d && d.active !== false;
    });

    // New Article = artikel yang paling baru terbit ATAU paling baru di-remake (field `updated`).
    var byLatestUpdate = sortLatestUpdated(articles);
    var featured = pick(1, [byLatestUpdate])[0];
    var popular = pick(3, [byClaps, newest]);
    var mostPopular = pick(1, [byMonth, byViews, byClaps, newest])[0];
    var weekly = pick(3, [byWeek, byMonth, byViews, byClaps, newest]);
    var recommend = pick(3, [withCheatsheet, newest]);

    // Paling jarang dibaca: views terkecil dulu. Artikel di luar sampel top-N
    // dianggap ≤ views terkecil di sampel (0 kalau seluruh data sudah terbaca).
    var viewMap = {};
    stats.views.forEach(function (r) { viewMap[r.slug] = r.views; });
    var floor = stats.views.length >= VIEW_SAMPLE ? stats.views[stats.views.length - 1].views : 0;
    function viewsOf(a) {
      return Object.prototype.hasOwnProperty.call(viewMap, a.slug) ? viewMap[a.slug] : floor;
    }
    var leastRead = newest.slice().sort(function (a, b) {
      return viewsOf(a) - viewsOf(b) || dailyRank(a.slug) - dailyRank(b.slug);
    });
    var rarely = pick(6, [leastRead]);

    return {
      featured: featured,
      popular: popular,
      mostPopular: mostPopular,
      weekly: weekly,
      recommend: recommend,
      rarely: rarely,
      // Sidebar: terbaru/terakhir diperbarui, tanpa mengulang kartu New Article.
      latest: byLatestUpdate.filter(function (a) { return a !== featured; }).slice(0, 3),
    };
  }

  function renderAll(articles, downloads, stats, seed) {
    var s = buildSections(articles, downloads, mergeSeed(stats, seed));
    renderFeatured(s.featured);
    renderHeroPosts(s.popular);
    renderTrending(s.weekly, s.mostPopular);
    renderFollowing(s.recommend);
    renderSidebar(s.latest);
    renderRecent(s.rarely);
    setCards();
    bindTrendingControls();
  }

  /* Konteks render terakhir — dipakai ulang saat ArticlesSource mengirim artikel baru (onUpdate). */
  var ctx = { articles: null, downloads: {}, stats: null, seed: null, rendered: false };

  function loadArticleData() {
    if (window.ArticlesSource) {
      return window.ArticlesSource.load("assets/data/articles.json", {
        onUpdate: function (articles) {
          if (!articles || !articles.length) return;
          ctx.articles = articles;
          updateTopicCounts(articles);
          if (ctx.rendered) renderAll(ctx.articles, ctx.downloads, ctx.stats, ctx.seed);
        },
      });
    }
    return fetch("assets/data/articles.json").then(function (response) {
      return response.json();
    });
  }

  function initDynamicContent() {
    var cached = readStatsCache();
    var statsPromise = cached
      ? Promise.resolve(cached)
      : fetchStats().catch(function () { return null; });

    Promise.all([loadArticleData(), loadDownloads(), loadSeed()])
      .then(function (r) {
        ctx.articles = ctx.articles || r[0];
        ctx.downloads = r[1] || {};
        ctx.seed = r[2];
        if (!ctx.articles || !ctx.articles.length) return;
        updateTopicCounts(ctx.articles);

        // Tunggu statistik maks. 2,5 detik; kalau lebih lama, tampilkan urutan cadangan
        // dulu lalu perbarui begitu statistik datang.
        var rendered = false;
        var settled = false;
        var timer = setTimeout(function () {
          if (settled) return;
          rendered = true;
          ctx.rendered = true;
          renderAll(ctx.articles, ctx.downloads, null, ctx.seed);
        }, STATS_WAIT);
        statsPromise.then(function (stats) {
          settled = true;
          clearTimeout(timer);
          ctx.stats = stats;
          if (rendered && !stats) return;
          ctx.rendered = true;
          renderAll(ctx.articles, ctx.downloads, stats, ctx.seed);
        });
      })
      .catch(function () {});
  }

  function initHomepageMobileBottomNav() {
    if (document.getElementById("mobile-home-bottom-nav")) return;

    var sections = [
      { href: "#featured-card", label: "Artikel Pilihan" },
      { href: "#categories", label: "Kategori Topik" },
      { href: "#hero-post-list", label: "Artikel Terbaru" },
      { href: "#trending", label: "Sedang Trending" },
      { href: "#latest", label: "Rekomendasi" },
    ];

    var tocLinksHtml = sections
      .map(function (sec, idx) {
        return (
          '<a href="' +
          sec.href +
          '" class="mobile-home-toc-link flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-slate-700 hover:bg-blue-50 hover:text-[#0037b0] transition-colors">' +
          '<span class="text-xs font-semibold text-[#0037b0]">' +
          (idx + 1) +
          ".</span>" +
          "<span>" +
          sec.label +
          "</span>" +
          "</a>"
        );
      })
      .join("");

    var backdrop = document.createElement("div");
    backdrop.id = "mobile-home-toc-backdrop";
    backdrop.className = "md:hidden";
    backdrop.setAttribute("aria-hidden", "true");

    var sheet = document.createElement("div");
    sheet.id = "mobile-home-toc-sheet";
    sheet.className = "md:hidden";
    sheet.setAttribute("role", "dialog");
    sheet.setAttribute("aria-label", "Navigasi Bagian Beranda");
    sheet.innerHTML =
      '<div class="flex items-center justify-between px-4 py-3 border-b border-slate-200">' +
      '<div class="flex items-center gap-2">' +
      '<span class="w-1.5 h-4 rounded-full bg-[#0037b0]"></span>' +
      '<h3 class="text-sm font-bold text-slate-900">Daftar Isi Beranda</h3>' +
      "</div>" +
      '<button type="button" id="mobile-home-toc-close" class="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Tutup daftar isi">' +
      '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>' +
      "</button>" +
      "</div>" +
      '<nav class="p-2 overflow-y-auto space-y-0.5">' +
      tocLinksHtml +
      "</nav>";

    var nav = document.createElement("nav");
    nav.id = "mobile-home-bottom-nav";
    nav.className = "md:hidden";
    nav.setAttribute("aria-label", "Navigasi Mobile");
    nav.innerHTML =
      '<a href="#main-content" class="mobile-nav-item active" aria-current="page">' +
      '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z"/></svg>' +
      "<span>Beranda</span>" +
      "</a>" +
      '<a href="#hero-post-list" class="mobile-nav-item">' +
      '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2"/></svg>' +
      "<span>Artikel</span>" +
      "</a>" +
      '<button type="button" id="mobile-home-toc-toggle" class="mobile-nav-item" aria-expanded="false" aria-controls="mobile-home-toc-sheet">' +
      '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h10"/></svg>' +
      "<span>Daftar Isi</span>" +
      "</button>" +
      '<button type="button" id="mobile-home-search-btn" class="mobile-nav-item">' +
      '<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>' +
      "<span>Search</span>" +
      "</button>" +
      '<a href="https://wa.me/6285162992597" target="_blank" rel="noopener noreferrer" class="mobile-nav-item consult">' +
      '<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.391c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.328-1.766-.656-3.094-1.344-5.109-4.469-5.266-4.672-.156-.203-1.266-1.688-1.266-3.219s.797-2.281 1.078-2.594c.281-.313.609-.391.813-.391.203 0 .406.016.578.016.188 0 .438-.078.688.531.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.141.328-.297.5-.156.172-.328.391-.469.516-.156.156-.313.328-.141.625.172.297.766 1.266 1.656 2.047 1.141 1.016 2.094 1.328 2.391 1.484.297.156.469.125.641-.078.172-.203.75-.875.953-1.172.203-.297.406-.25.672-.156.266.094 1.719.813 2.016.953.297.141.484.219.563.344.078.125.078.734-.172 1.438z"/></svg>' +
      "<span>Konsultasi</span>" +
      "</a>";

    document.body.appendChild(backdrop);
    document.body.appendChild(sheet);
    document.body.appendChild(nav);

    var toggleBtn = document.getElementById("mobile-home-toc-toggle");
    var closeBtn = document.getElementById("mobile-home-toc-close");
    var searchBtn = document.getElementById("mobile-home-search-btn");

    function setSheetOpen(isOpen) {
      sheet.classList.toggle("open", isOpen);
      backdrop.classList.toggle("open", isOpen);
      if (toggleBtn) {
        toggleBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
        toggleBtn.classList.toggle("active", isOpen);
      }
    }

    if (toggleBtn) {
      toggleBtn.addEventListener("click", function () {
        setSheetOpen(!sheet.classList.contains("open"));
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        setSheetOpen(false);
      });
    }
    backdrop.addEventListener("click", function () {
      setSheetOpen(false);
    });
    sheet.addEventListener("click", function (e) {
      var link = e.target.closest("a.mobile-home-toc-link");
      if (link) {
        setSheetOpen(false);
      }
    });

    if (searchBtn) {
      searchBtn.addEventListener("click", function () {
        setSheetOpen(false);
        if (searchOverlay) {
          setSearch(true);
        } else {
          window.location.href = "artikel/";
        }
      });
    }
  }

  bindStaticUi();
  initDynamicContent();
  initHomepageMobileBottomNav();
})();
