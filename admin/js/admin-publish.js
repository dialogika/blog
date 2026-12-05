/**
 * Dialogika Admin — Login + Publish ke Firebase
 * =============================================
 * Alur terhubung dengan Firebase Auth & Firestore:
 *   1. Wajib login memakai akun Firebase Authentication (email/password) saat
 *      Firebase terkonfigurasi.
 *   2. Setelah login, daftar penulis dimuat dari koleksi `authors` (fallback
 *      `author_profiles`) + profil akun `users/{uid}` agar nama penulis yang
 *      login selalu muncul dan otomatis terpilih.
 *   3. Upload thumbnail ke Firebase Storage (opsional, bisa pakai URL).
 *   4. Klik "Publish ke Firebase" → artikel tersimpan di `articles` & `article_index`.
 *
 * Jika Firebase belum dikonfigurasi, halaman tetap terbuka dalam mode lokal
 * (Generate + Download HTML / articles.json).
 */
(function () {
  "use strict";

  var configured = window.BlogDB && window.BlogDB.isConfigured();
  var currentUser = null;
  var currentProfile = null;
  var hasUserSelectedAuthor = false;
  var generated = null;

  function $(id) {
    return document.getElementById(id);
  }

  function rawValue(id) {
    var el = $(id);
    return el ? String(el.value || "").trim() : "";
  }

  function escHtml(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      }[c];
    });
  }

  function showStatus(type, message, extraHtml) {
    var box = $("status-alert");
    if (!box) return;
    box.className = "alert alert-" + type + " mt-0 mb-0 flex-grow-1";
    box.innerHTML = message + (extraHtml || "");
    box.style.display = "block";
  }

  function showAuthMessage(type, html) {
    var box = $("auth-message");
    if (!box) return;
    box.className = "alert alert-" + type;
    box.innerHTML = html;
    box.classList.remove("d-none");
  }

  function clearAuthMessage() {
    var box = $("auth-message");
    if (!box) return;
    box.classList.add("d-none");
    box.innerHTML = "";
  }

  function setAuthorStatus(typeClass, text) {
    var box = $("author-status");
    if (!box) return;
    if (!text) {
      box.className = "small mt-1";
      box.textContent = "";
      return;
    }
    box.className = "small mt-1 " + (typeClass || "text-muted");
    box.textContent = text;
  }

  function resolveLoginAuthorName(user, profile) {
    var fromProfile = profile && String(profile.displayName || "").trim();
    if (fromProfile) return fromProfile;
    var fromAuth = user && String(user.displayName || "").trim();
    if (fromAuth) return fromAuth;
    var email = user && String(user.email || "").trim();
    if (email && email.indexOf("@") !== -1) return email.split("@")[0];
    return "";
  }

  function resetAuthorSelect() {
    var select = $("field-author");
    if (select) {
      select.innerHTML = '<option value="Dialogika" data-id="">Dialogika</option>';
      select.value = "Dialogika";
    }
    hasUserSelectedAuthor = false;
    setAuthorStatus("", "");
  }

  function appendFallbackAuthorOption(select, fallbackName, profile) {
    if (!select || !fallbackName || fallbackName.toLowerCase() === "dialogika") {
      return false;
    }
    var existing = Array.prototype.slice
      .call(select.options)
      .filter(function (o) {
        return o.value.toLowerCase() === fallbackName.toLowerCase();
      })[0];
    if (existing) return existing.value;

    var opt = document.createElement("option");
    opt.value = fallbackName;
    opt.textContent =
      fallbackName +
      (profile && profile.role ? " — " + profile.role : " (Akun Login)");
    opt.setAttribute("data-id", "");
    select.appendChild(opt);
    return fallbackName;
  }

  function setAuthUi(user, profile) {
    currentUser = user || null;
    currentProfile = profile || null;

    var loadingEl = $("auth-loading");
    var loginView = $("login-view");
    var appView = $("app-view");
    var label = $("auth-user");
    var logoutBtn = $("btn-logout");
    var publishBtn = $("btn-publish");

    if (loadingEl) loadingEl.classList.add("d-none");

    if (configured) {
      if (loginView) loginView.classList.toggle("d-none", Boolean(user));
      if (appView) appView.classList.toggle("d-none", !user);
    } else {
      if (loginView) loginView.classList.add("d-none");
      if (appView) appView.classList.remove("d-none");
    }

    if (logoutBtn) logoutBtn.classList.toggle("d-none", !user);

    if (label) {
      if (user) {
        var displayName = resolveLoginAuthorName(user, profile);
        var fullLabel =
          displayName && displayName !== user.email
            ? displayName + " (" + user.email + ")"
            : user.email || "";
        label.textContent = fullLabel;
        label.title = fullLabel;
      } else {
        label.textContent = "";
        label.title = "";
      }
    }

    if (publishBtn) {
      var canPublish = configured && Boolean(user);
      publishBtn.disabled = !canPublish;
      publishBtn.title = !configured
        ? "Firebase belum dikonfigurasi"
        : !user
          ? "Login dulu untuk publish"
          : "Generate dan upload artikel langsung ke Firebase";
    }

    if (!user) {
      resetAuthorSelect();
    }
  }

  function isStaffProfile(profile) {
    return Boolean(
      profile &&
        profile.status === "active" &&
        (profile.role === "admin" || profile.role === "editor")
    );
  }

  function loadAuthorsIntoSelect(selectName) {
    var select = $("field-author");
    if (!select || !currentUser) return Promise.resolve();

    var previous = select.value;
    var profilePromise = currentProfile
      ? Promise.resolve(currentProfile)
      : window.BlogDB.loadUserProfile(currentUser.uid);

    return Promise.all([window.BlogDB.loadAuthors(), profilePromise])
      .then(function (results) {
        var authors = results[0] || [];
        var profile = results[1] || null;
        if (profile && !currentProfile) {
          setAuthUi(currentUser, profile);
        }

        var activeAuthors = authors.filter(function (a) {
          return a.active && a.name;
        });
        var email = (currentUser.email || "").toLowerCase();
        var uid = currentUser.uid || "";
        var fallbackName = resolveLoginAuthorName(currentUser, profile);

        var ownAuthor = activeAuthors.filter(function (a) {
          return (
            (a.uid && a.uid === uid) ||
            (a.email && a.email.toLowerCase() === email)
          );
        })[0];

        if (!ownAuthor && fallbackName) {
          ownAuthor = activeAuthors.filter(function (a) {
            return a.name.toLowerCase() === fallbackName.toLowerCase();
          })[0];
        }

        select.innerHTML = '<option value="Dialogika" data-id="">Dialogika</option>';
        activeAuthors.forEach(function (author) {
          var opt = document.createElement("option");
          opt.value = author.name;
          opt.textContent = author.name + (author.role ? " — " + author.role : "");
          opt.setAttribute("data-id", author.id);
          select.appendChild(opt);
        });

        var addedFallback = "";
        if (!ownAuthor && fallbackName) {
          addedFallback = appendFallbackAuthorOption(select, fallbackName, profile);
        }

        var hasOption = function (val) {
          return (
            val &&
            Array.prototype.slice
              .call(select.options)
              .some(function (o) {
                return o.value === val;
              })
          );
        };

        if (selectName && hasOption(selectName)) {
          select.value = selectName;
          hasUserSelectedAuthor = true;
        } else if (hasUserSelectedAuthor && hasOption(previous)) {
          select.value = previous;
        } else if (ownAuthor && hasOption(ownAuthor.name)) {
          select.value = ownAuthor.name;
        } else if (addedFallback && hasOption(addedFallback)) {
          select.value = addedFallback;
        } else {
          select.value = "Dialogika";
        }

        if (addedFallback) {
          setAuthorStatus(
            "text-warning",
            'Nama "' +
              addedFallback +
              '" diambil dari profil akun login (belum terdaftar di daftar penulis).'
          );
        } else if (!isStaffProfile(profile)) {
          setAuthorStatus(
            "text-warning",
            "Akun belum berstatus staff (admin/editor) di koleksi users; hanya profil penulis publik yang dapat diakses."
          );
        } else {
          setAuthorStatus("", "");
        }
      })
      .catch(function (error) {
        var fallbackName = resolveLoginAuthorName(currentUser, currentProfile);
        select.innerHTML = '<option value="Dialogika" data-id="">Dialogika</option>';
        var addedFallback = appendFallbackAuthorOption(
          select,
          fallbackName,
          currentProfile
        );
        if (addedFallback) {
          select.value = addedFallback;
        }
        setAuthorStatus(
          "text-danger",
          "Gagal memuat daftar penulis dari database: " +
            ((error && error.message) || "unknown error")
        );
      });
  }

  function bindQuickAuthor() {
    var select = $("field-author");
    var addBtn = $("btn-add-author");
    var refreshBtn = $("btn-refresh-authors");
    var form = $("quick-author-form");

    if (select) {
      select.addEventListener("change", function () {
        hasUserSelectedAuthor = true;
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener("click", function () {
        if (!currentUser) return;
        refreshBtn.disabled = true;
        loadAuthorsIntoSelect().finally(function () {
          refreshBtn.disabled = false;
        });
      });
    }

    if (addBtn) {
      addBtn.addEventListener("click", function () {
        if (!configured) {
          showStatus(
            "warning",
            "Firebase belum dikonfigurasi. Isi <code>assets/js/firebase-config.js</code>."
          );
          return;
        }
        if (!currentUser) return;
        var modalEl = $("addAuthorModal");
        if (modalEl && window.bootstrap) {
          var errBox = $("quick-author-error");
          if (errBox) errBox.textContent = "";
          bootstrap.Modal.getOrCreateInstance(modalEl).show();
        }
      });
    }

    if (form) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var errorBox = $("quick-author-error");
        var submitBtn = $("quick-author-submit");
        if (errorBox) errorBox.textContent = "";

        var name = rawValue("quick-author-name");
        if (!name) {
          if (errorBox) errorBox.textContent = "Nama author wajib diisi.";
          return;
        }

        var payload = {
          name: name,
          email: rawValue("quick-author-email"),
          role: rawValue("quick-author-role") || "Penulis",
          photoURL: rawValue("quick-author-photo"),
          bio: rawValue("quick-author-bio"),
          active: true,
        };

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML =
            '<span class="spinner-border spinner-border-sm me-1"></span>Menyimpan...';
        }

        window.BlogDB.saveAuthor(payload)
          .then(function () {
            return loadAuthorsIntoSelect(payload.name);
          })
          .then(function () {
            var modalEl = $("addAuthorModal");
            if (modalEl && window.bootstrap) {
              bootstrap.Modal.getOrCreateInstance(modalEl).hide();
            }
            form.reset();
            showStatus(
              "success",
              "<i class='bi bi-person-check me-2'></i>Author <strong>" +
                escHtml(payload.name) +
                "</strong> ditambahkan ke database dan dipilih."
            );
          })
          .catch(function (error) {
            if (errorBox) {
              errorBox.textContent =
                (error && error.message) || "Gagal menyimpan author.";
            }
          })
          .finally(function () {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.innerHTML =
                '<i class="bi bi-check-lg me-1"></i>Simpan Author';
            }
          });
      });
    }

    window.addEventListener("focus", function () {
      if (currentUser) loadAuthorsIntoSelect();
    });
  }

  function bindLogin() {
    var form = $("login-form");
    if (!form) return;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var email = rawValue("login-email");
      var password = $("login-password") ? $("login-password").value : "";
      var errorBox = $("login-error");
      var submitBtn = $("login-submit");
      if (errorBox) errorBox.textContent = "";

      if (!email || !password) {
        if (errorBox) errorBox.textContent = "Email dan password wajib diisi.";
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML =
          '<span class="spinner-border spinner-border-sm me-2"></span>Login...';
      }

      window.BlogDB.signIn(email, password)
        .then(function () {
          form.reset();
          clearAuthMessage();
        })
        .catch(function (error) {
          if (errorBox) {
            errorBox.textContent =
              error && error.code === "auth/invalid-credential"
                ? "Email atau password salah."
                : (error && error.message) || "Login gagal.";
          }
        })
        .finally(function () {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML =
              '<i class="bi bi-box-arrow-in-right me-1"></i>Login';
          }
        });
    });

    var logoutBtn = $("btn-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        window.BlogDB.signOut()
          .then(function () {
            showAuthMessage("secondary", "Anda sudah logout.");
          })
          .catch(function (error) {
            showAuthMessage(
              "danger",
              "Gagal logout: " + escHtml((error && error.message) || "unknown error")
            );
          });
      });
    }
  }

  /**
   * Upload thumbnail langsung ke Firebase Storage lalu isi field URL otomatis.
   */
  function bindImageUpload() {
    var input = $("field-featured-image-file");
    if (!input) return;

    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      var status = $("image-upload-status");
      if (!file) return;

      if (!configured) {
        if (status) status.innerHTML = '<span class="text-danger">Firebase belum dikonfigurasi.</span>';
        return;
      }
      if (!currentUser) {
        if (status) status.innerHTML = '<span class="text-danger">Login dulu untuk upload gambar.</span>';
        return;
      }

      if (status) {
        status.innerHTML =
          '<span class="text-primary"><span class="spinner-border spinner-border-sm me-1"></span>Mengupload…</span>';
      }

      var slug = (window.BlogGenerator.Utils.slugify(rawValue("field-title")) || "artikel") + "-" + Date.now();
      var safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      var path = "articles/images/" + slug + "/" + safeName;

      window.BlogDB.uploadFile(file, path)
        .then(function (url) {
          var urlInput = $("field-featured-image");
          if (urlInput) urlInput.value = url;
          if (status) {
            status.innerHTML = '<span class="text-success">Gambar berhasil diupload ke Firebase Storage.</span>';
          }
        })
        .catch(function (error) {
          if (status) {
            status.innerHTML =
              '<span class="text-danger">Upload gagal: ' +
              escHtml((error && error.message) || "unknown error") +
              "</span>";
          }
        });
    });
  }

  function bindPublish() {
    var publishBtn = $("btn-publish");
    if (!publishBtn) return;

    document.addEventListener("blog:generated", function (event) {
      generated = event.detail && event.detail.data;
      setAuthUi(currentUser, currentProfile);
    });

    publishBtn.addEventListener("click", function () {
      var App = window.BlogGenerator.App;

      if (!configured) {
        showStatus("warning", "Firebase belum dikonfigurasi. Isi <code>assets/js/firebase-config.js</code>.");
        return;
      }
      if (!currentUser) {
        showStatus("warning", "Login dulu untuk publish artikel.");
        return;
      }

      var category = rawValue("field-category");
      if (!category) {
        showStatus("danger", "Kategori artikel wajib dipilih.");
        return;
      }

      publishBtn.disabled = true;
      publishBtn.innerHTML =
        '<span class="spinner-border spinner-border-sm me-2"></span>Menyimpan...';

      var prepPromise = App && App.generateFromForm
        ? App.generateFromForm()
        : Promise.reject(new Error("Generator form belum siap."));

      prepPromise
        .then(function (result) {
          var data = result.data;
          var html = result.html;
          var authorSelect = $("field-author");
          var selectedOption =
            authorSelect && authorSelect.options[authorSelect.selectedIndex];
          var status = rawValue("field-status") || "published";
          var tags =
            window.BlogGenerator && window.BlogGenerator.TagManager
              ? window.BlogGenerator.TagManager.getTags()
              : [];

          var payload = {
            slug: data.SLUG,
            title: rawValue("field-title"),
            metaDescription: rawValue("field-meta-desc"),
            metaKeywords: rawValue("field-meta-keywords"),
            keywords: rawValue("field-meta-keywords"),
            excerpt: rawValue("field-meta-desc") || data.ARTICLE_CONTENT.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 220),
            date: data.PUBLISHED_DATE_ISO || rawValue("field-date"),
            image: rawValue("field-featured-image"),
            category: category,
            author: authorSelect ? authorSelect.value : "Dialogika",
            authorId: selectedOption ? selectedOption.getAttribute("data-id") || "" : "",
            authorUid: currentUser.uid,
            tags: tags,
            cheatsheetUrl: rawValue("field-cheatsheet-pdf"),
            status: status,
            html: html,
          };

          return window.BlogDB.publishArticle(payload).then(function (slug) {
            return { slug: slug, status: status };
          });
        })
        .then(function (res) {
          var link =
            res.status === "published"
              ? ' <a href="../article.html?slug=' + encodeURIComponent(res.slug) + '" target="_blank" class="alert-link">Lihat artikel →</a>'
              : "";
          showStatus(
            "success",
            "<i class='bi bi-check-circle me-2'></i>Artikel <strong>" +
              escHtml(res.slug) +
              "</strong> tersimpan di Firebase sebagai <strong>" +
              escHtml(res.status) +
              "</strong>." +
              link
          );
        })
        .catch(function (error) {
          if (error && error.message && error.message.indexOf("Validasi form gagal") === 0) return;
          showStatus(
            "danger",
            "<i class='bi bi-exclamation-triangle me-2'></i>Gagal publish: " +
              escHtml((error && error.message) || "unknown error")
          );
        })
        .finally(function () {
          publishBtn.disabled = !currentUser;
          publishBtn.innerHTML =
            '<i class="bi bi-cloud-arrow-up me-2"></i>Publish ke Firebase';
        });
    });
  }

  function init() {
    if (!configured) {
      setAuthUi(null, null);
      showStatus(
        "warning",
        "<i class='bi bi-info-circle me-2'></i><strong>Mode lokal:</strong> Firebase belum dikonfigurasi. " +
          "Isi <code>assets/js/firebase-config.js</code> untuk mengaktifkan publish langsung. " +
          "Sementara ini gunakan Generate + Download HTML."
      );
      return;
    }

    bindLogin();
    bindQuickAuthor();
    bindImageUpload();
    bindPublish();

    window.BlogDB.onAuth(function (user) {
      if (!user) {
        setAuthUi(null, null);
        return;
      }
      clearAuthMessage();
      window.BlogDB.loadUserProfile(user.uid)
        .then(function (profile) {
          setAuthUi(user, profile);
          return loadAuthorsIntoSelect();
        })
        .catch(function (error) {
          setAuthUi(user, null);
          showAuthMessage(
            "warning",
            "Login berhasil, tetapi gagal memuat profil akun: " +
              escHtml((error && error.message) || "unknown error")
          );
          return loadAuthorsIntoSelect();
        });
    }).catch(function (error) {
      setAuthUi(null, null);
      showAuthMessage(
        "danger",
        "Firebase error: " + escHtml((error && error.message) || "gagal memuat Firebase.")
      );
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
