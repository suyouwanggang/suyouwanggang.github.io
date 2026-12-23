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

  // 文档中心关键词筛选
  var filter = document.getElementById("docsFilter");
  if (filter) {
    var cards = Array.prototype.slice.call(document.querySelectorAll(".doc-card"));
    var cats = Array.prototype.slice.call(document.querySelectorAll(".docs-cat"));
    var empty = document.getElementById("docsEmpty");
    var apply = function () {
      var q = filter.value.trim().toLowerCase();
      var total = 0;
      cards.forEach(function (card) {
        var text = card.getAttribute("data-search") || "";
        var hit = !q || text.indexOf(q) !== -1;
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
