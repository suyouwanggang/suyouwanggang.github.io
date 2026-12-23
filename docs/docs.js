(function () {
  "use strict";

  // 移动端文档目录抽屉
  var menuBtn = document.getElementById("docsMenuToggle");
  var sidebar = document.getElementById("docsSidebar");
  var backdrop = document.getElementById("docsBackdrop");
  var closeBtn = document.getElementById("docsSidebarClose");
  var setNav = function (open) {
    document.body.classList.toggle("docs-nav-open", open);
    if (menuBtn) {
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }
  };
  if (menuBtn && sidebar) {
    menuBtn.addEventListener("click", function () {
      setNav(!document.body.classList.contains("docs-nav-open"));
    });
    if (backdrop) {
      backdrop.addEventListener("click", function () {
        setNav(false);
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        setNav(false);
      });
    }
    sidebar.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        setNav(false);
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && document.body.classList.contains("docs-nav-open")) {
        setNav(false);
      }
    });
  }

  // 文档中心全文搜索（按需加载 search-index.json）
  var filter = document.getElementById("docsFilter");
  if (filter) {
    var cards = Array.prototype.slice.call(document.querySelectorAll(".doc-card"));
    var cats = Array.prototype.slice.call(document.querySelectorAll(".docs-cat"));
    var empty = document.getElementById("docsEmpty");
    var resultsBox = document.getElementById("docsResults");
    var resultsMeta = document.getElementById("docsResultsMeta");
    var indexUrl = filter.getAttribute("data-index") || "search-index.json";
    var docsIndex = null;
    var indexState = 0; // 0 未加载 / 1 加载中 / 2 就绪 / -1 失败

    var norm = function (s) {
      return String(s || "").toLowerCase();
    };

    var countHits = function (hay, term) {
      var n = 0;
      var i = 0;
      while ((i = hay.indexOf(term, i)) !== -1) {
        n++;
        i += term.length;
      }
      return n;
    };

    var appendHighlighted = function (parent, text, terms) {
      var lower = text.toLowerCase();
      var ranges = [];
      terms.forEach(function (t) {
        if (!t) {
          return;
        }
        var i = 0;
        while ((i = lower.indexOf(t, i)) !== -1) {
          ranges.push([i, i + t.length]);
          i += t.length;
        }
      });
      if (!ranges.length) {
        parent.appendChild(document.createTextNode(text));
        return;
      }
      ranges.sort(function (a, b) {
        return a[0] - b[0] || b[1] - a[1];
      });
      var merged = [];
      ranges.forEach(function (r) {
        var last = merged[merged.length - 1];
        if (last && r[0] <= last[1]) {
          last[1] = Math.max(last[1], r[1]);
        } else {
          merged.push([r[0], r[1]]);
        }
      });
      var pos = 0;
      merged.forEach(function (r) {
        if (r[0] > pos) {
          parent.appendChild(document.createTextNode(text.slice(pos, r[0])));
        }
        var mark = document.createElement("mark");
        mark.textContent = text.slice(r[0], r[1]);
        parent.appendChild(mark);
        pos = r[1];
      });
      if (pos < text.length) {
        parent.appendChild(document.createTextNode(text.slice(pos)));
      }
    };

    var searchDocs = function (terms) {
      var out = [];
      (docsIndex || []).forEach(function (doc, order) {
        var title = norm(doc.title);
        var desc = norm(doc.desc);
        var kw = norm(doc.keywords);
        var cat = norm(doc.catTitle);
        var intro = norm(doc.intro);
        var sections = (doc.sections || []).map(function (s) {
          return {
            id: s.id,
            title: s.title,
            text: s.text,
            lt: norm(s.title),
            lx: norm(s.text),
          };
        });
        var hayAll = [title, desc, kw, cat, intro]
          .concat(
            sections.map(function (s) {
              return s.lt + " " + s.lx;
            })
          )
          .join(" ");
        var ok = terms.every(function (t) {
          return hayAll.indexOf(t) !== -1;
        });
        if (!ok) {
          return;
        }
        var score = 0;
        terms.forEach(function (t) {
          if (title === t) {
            score += 400;
          }
          if (title.indexOf(t) !== -1) {
            score += 150 + countHits(title, t) * 20;
          }
          if (kw.indexOf(t) !== -1) {
            score += 60;
          }
          if (desc.indexOf(t) !== -1) {
            score += 45;
          }
          if (cat.indexOf(t) !== -1) {
            score += 15;
          }
          if (intro.indexOf(t) !== -1) {
            score += 12 + Math.min(countHits(intro, t), 5) * 6;
          }
        });
        var best = null;
        var bestScore = 0;
        sections.forEach(function (s) {
          var sc = 0;
          var matched = 0;
          terms.forEach(function (t) {
            if (s.lt.indexOf(t) !== -1) {
              sc += 40 + countHits(s.lt, t) * 10;
              matched++;
            }
            var c = countHits(s.lx, t);
            if (c) {
              sc += 8 + Math.min(c, 6) * 6;
              matched++;
            }
          });
          if (sc > 0) {
            sc += matched * 15;
          }
          if (sc > bestScore) {
            bestScore = sc;
            best = s;
          }
        });
        if (best) {
          score += bestScore;
        }
        var source = best && best.text ? best.text : doc.intro || doc.desc || "";
        var lowerSource = norm(source);
        var pos = -1;
        terms.forEach(function (t) {
          var idx = lowerSource.indexOf(t);
          if (idx !== -1 && (pos === -1 || idx < pos)) {
            pos = idx;
          }
        });
        var snippet = "";
        if (source) {
          if (pos === -1) {
            pos = 0;
          }
          var start = Math.max(0, pos - 36);
          var end = Math.min(source.length, pos + 96);
          snippet = (start > 0 ? "…" : "") + source.slice(start, end) + (end < source.length ? "…" : "");
        }
        out.push({
          doc: doc,
          score: score,
          order: order,
          sectionId: best ? best.id : "",
          snippet: snippet,
        });
      });
      out.sort(function (a, b) {
        return b.score - a.score || a.order - b.order;
      });
      return out;
    };

    var showOriginal = function () {
      if (resultsBox) {
        resultsBox.hidden = true;
        resultsBox.textContent = "";
      }
      if (resultsMeta) {
        resultsMeta.hidden = true;
      }
      if (empty) {
        empty.hidden = true;
      }
      cards.forEach(function (card) {
        card.hidden = false;
      });
      cats.forEach(function (section) {
        section.hidden = false;
      });
    };

    var fallbackFilter = function (q) {
      showOriginal();
      if (!q) {
        return;
      }
      var total = 0;
      cards.forEach(function (card) {
        var text = card.getAttribute("data-search") || "";
        var hit = text.indexOf(q) !== -1;
        card.hidden = !hit;
        if (hit) {
          total++;
        }
      });
      cats.forEach(function (section) {
        section.hidden = !section.querySelector(".doc-card:not([hidden])");
      });
      if (empty) {
        empty.hidden = total > 0;
      }
    };

    var renderResults = function (items, terms) {
      cards.forEach(function (card) {
        card.hidden = true;
      });
      cats.forEach(function (section) {
        section.hidden = true;
      });
      if (!resultsBox) {
        return;
      }
      resultsBox.textContent = "";
      if (!items.length) {
        resultsBox.hidden = true;
        if (resultsMeta) {
          resultsMeta.hidden = true;
        }
        if (empty) {
          empty.hidden = false;
        }
        return;
      }
      if (empty) {
        empty.hidden = true;
      }
      if (resultsMeta) {
        resultsMeta.hidden = false;
        resultsMeta.textContent = "找到 " + items.length + " 篇相关文档";
      }
      items.forEach(function (item) {
        var d = item.doc;
        var a = document.createElement("a");
        a.className = "doc-result";
        a.href = d.slug + ".html" + (item.sectionId ? "#" + encodeURIComponent(item.sectionId) : "");

        var head = document.createElement("div");
        head.className = "doc-result-head";
        var ed = document.createElement("span");
        ed.className = "doc-result-edition";
        ed.textContent = d.edition || "";
        head.appendChild(ed);
        var h3 = document.createElement("h3");
        appendHighlighted(h3, d.title, terms);
        head.appendChild(h3);
        var cat = document.createElement("span");
        cat.className = "doc-result-cat";
        cat.textContent = d.catTitle || "";
        head.appendChild(cat);
        a.appendChild(head);

        if (item.snippet) {
          var p = document.createElement("p");
          p.className = "doc-result-snippet";
          appendHighlighted(p, item.snippet, terms);
          a.appendChild(p);
        }
        resultsBox.appendChild(a);
      });
      resultsBox.hidden = false;
    };

    var apply = function () {
      var raw = filter.value.trim();
      if (!raw) {
        showOriginal();
        return;
      }
      var terms = raw.toLowerCase().split(/\s+/).filter(function (t) {
        return t;
      });
      if (indexState === 0) {
        loadIndex();
      }
      if (indexState === 1) {
        return;
      }
      if (indexState === -1) {
        fallbackFilter(raw.toLowerCase());
        return;
      }
      renderResults(searchDocs(terms), terms);
    };

    var loadIndex = function () {
      if (indexState !== 0) {
        return;
      }
      indexState = 1;
      fetch(indexUrl)
        .then(function (r) {
          if (!r.ok) {
            throw new Error("HTTP " + r.status);
          }
          return r.json();
        })
        .then(function (data) {
          docsIndex = data.docs || [];
          indexState = 2;
          apply();
        })
        .catch(function () {
          indexState = -1;
          apply();
        });
    };

    filter.addEventListener("focus", loadIndex);
    filter.addEventListener("input", apply);

    // 支持 ?q= 直接带关键词打开
    var params = new URLSearchParams(window.location.search);
    if (params.get("q")) {
      filter.value = params.get("q");
      apply();
    }
  }

  // 代码块复制
  var copyFallback = function (text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      done();
    } catch (e) {
      /* ignore */
    }
    document.body.removeChild(ta);
  };

  Array.prototype.forEach.call(document.querySelectorAll(".docs-content pre"), function (pre) {
    var box = pre.parentElement && pre.parentElement.classList.contains("codehilite") ? pre.parentElement : pre;
    if (box === pre) {
      var wrap = document.createElement("div");
      wrap.className = "codehilite";
      pre.parentNode.insertBefore(wrap, pre);
      wrap.appendChild(pre);
      box = wrap;
    }
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "code-copy";
    btn.textContent = "复制";
    btn.setAttribute("aria-label", "复制代码");
    btn.addEventListener("click", function () {
      var text = pre.innerText;
      var done = function () {
        btn.textContent = "已复制";
        window.setTimeout(function () {
          btn.textContent = "复制";
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () {
          copyFallback(text, done);
        });
      } else {
        copyFallback(text, done);
      }
    });
    box.appendChild(btn);
  });

  // 本页目录高亮
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".docs-toc a[href^='#']"));
  if (tocLinks.length) {
    var headings = tocLinks.map(function (a) {
      return document.getElementById(a.getAttribute("href").slice(1));
    });
    var ticking = false;
    var update = function () {
      ticking = false;
      var current = -1;
      for (var i = 0; i < headings.length; i++) {
        if (headings[i] && headings[i].getBoundingClientRect().top <= 130) {
          current = i;
        }
      }
      tocLinks.forEach(function (a, i) {
        a.classList.toggle("is-active", i === current);
      });
    };
    var request = function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    update();
  }
})();
