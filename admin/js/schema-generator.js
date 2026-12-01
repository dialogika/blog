/**
 * BlogGenerator.Schema — JSON-LD Structured Data Generator
 * =========================================================
 */
(function () {
  "use strict";

  var esc = BlogGenerator.Utils.escapeJson;

  var ORG_AUTHOR = { "@type": "Organization", "name": "Dialogika", "url": "https://dialogika.co" };

  /* Profil penulis yang dikenal (foto & jabatan untuk JSON-LD Person). */
  var AUTHOR_PROFILES = {
    "ron ashrovy": {
      "jobTitle": "Founder & CEO Dialogika",
      "image": "https://www.dialogika.co/blog/assets/images/author/ron.jpg"
    }
  };

  /** Penulis "Dialogika"/kosong → Organization; nama orang → Person (bekerja di Dialogika). */
  function authorSchema(name) {
    var n = String(name || "").trim();
    if (!n || n.toLowerCase() === "dialogika") return ORG_AUTHOR;
    var person = { "@type": "Person", "name": n };
    var profile = AUTHOR_PROFILES[n.toLowerCase()];
    if (profile) {
      person.jobTitle = profile.jobTitle;
      person.image = profile.image;
    }
    person.worksFor = ORG_AUTHOR;
    return person;
  }

  BlogGenerator.Schema = {
    /**
     * Generate Article JSON-LD.
     * @param {Object} data — { title, description, image, author, publishedDate, modifiedDate, canonicalUrl }
     * @returns {string} — JSON-LD string ready for <script> tag
     */
    generateArticleSchema: function (data) {
      var obj = {
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": data.title,
        "description": data.description,
        "image": data.image,
        "author": authorSchema(data.author),
        "publisher": {
          "@type": "Organization",
          "name": "Dialogika",
          "logo": {
            "@type": "ImageObject",
            "url": "https://dialogika.co/assets/images/dialogikalogo.png"
          }
        },
        "datePublished": data.publishedDateIso,
        "dateModified": data.modifiedDateIso || data.publishedDateIso,
        "mainEntityOfPage": {
          "@type": "WebPage",
          "@id": data.canonicalUrl
        }
      };
      return JSON.stringify(obj, null, 2);
    },

    /**
     * Generate FAQPage JSON-LD.
     * @param {Array} faqs — [{ question, answer }]
     * @returns {string} — JSON-LD string
     */
    generateFaqSchema: function (faqs) {
      if (!faqs || faqs.length === 0) return "";

      var obj = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": faqs.map(function (faq) {
          return {
            "@type": "Question",
            "name": faq.question,
            "acceptedAnswer": {
              "@type": "Answer",
              "text": faq.answer
            }
          };
        })
      };
      return JSON.stringify(obj, null, 2);
    },

    /**
     * Generate BreadcrumbList JSON-LD.
     * @param {string} category — e.g. "Public Speaking"
     * @param {string} title — article title
     * @returns {string} — JSON-LD string
     */
    generateBreadcrumbSchema: function (category, title) {
      var catSlug = BlogGenerator.Utils.slugify(category);
      var obj = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
          {
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": "https://dialogika.co"
          },
          {
            "@type": "ListItem",
            "position": 2,
            "name": category,
            "item": "https://dialogika.co/kategori/" + catSlug
          },
          {
            "@type": "ListItem",
            "position": 3,
            "name": title
          }
        ]
      };
      return JSON.stringify(obj, null, 2);
    },
  };
})();
