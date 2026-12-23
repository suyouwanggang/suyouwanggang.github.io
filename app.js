(function () {
  "use strict";

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 移动端导航
  var toggle = document.getElementById("navToggle");
  var nav = document.getElementById("siteNav");
  if (toggle && nav) {
    var closeNav = function () {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "打开导航菜单");
    };
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
    });
    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) {
        closeNav();
      }
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("open")) {
        closeNav();
        toggle.focus();
      }
    });
  }

  // 顶部滚动进度
  var progress = document.getElementById("scrollProgress");
  if (progress) {
    var ticking = false;
    var updateProgress = function () {
      ticking = false;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progress.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
    };
    var requestProgress = function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateProgress);
      }
    };
    window.addEventListener("scroll", requestProgress, { passive: true });
    window.addEventListener("resize", requestProgress);
    updateProgress();
  }

  // 导航当前区块高亮
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.site-nav a[href^="#"]:not(.nav-cta)'));
  if (navLinks.length && "IntersectionObserver" in window) {
    var linkMap = {};
    var sections = [];
    navLinks.forEach(function (link) {
      var id = link.getAttribute("href").slice(1);
      var section = document.getElementById(id);
      if (section) {
        linkMap[id] = link;
        sections.push(section);
      }
    });
    var navObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          navLinks.forEach(function (link) {
            link.classList.remove("active");
          });
          var active = linkMap[entry.target.id];
          if (active) {
            active.classList.add("active");
          }
        }
      });
    }, { rootMargin: "-35% 0px -55% 0px", threshold: 0 });
    sections.forEach(function (section) {
      navObserver.observe(section);
    });
  }

  // 复制按钮
  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    document.body.appendChild(area);
    area.select();
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (err) {
      ok = false;
    }
    document.body.removeChild(area);
    return ok;
  }

  function markCopied(btn) {
    var original = btn.getAttribute("data-label") || btn.textContent;
    btn.setAttribute("data-label", original);
    btn.textContent = "已复制";
    btn.classList.add("copied");
    window.setTimeout(function () {
      btn.textContent = original;
      btn.classList.remove("copied");
    }, 1800);
  }

  var copyButtons = document.querySelectorAll("[data-copy]");
  Array.prototype.forEach.call(copyButtons, function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy") || "";
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () {
          markCopied(btn);
        }, function () {
          if (fallbackCopy(text)) {
            markCopied(btn);
          }
        });
      } else if (fallbackCopy(text)) {
        markCopied(btn);
      }
    });
  });

  // 数字滚动
  var counters = document.querySelectorAll(".counter");
  function animateCounter(el) {
    if (el.dataset.done === "1") {
      return;
    }
    el.dataset.done = "1";
    var target = parseInt(el.getAttribute("data-count"), 10);
    if (isNaN(target)) {
      return;
    }
    if (reduceMotion || target === 0) {
      el.textContent = String(target);
      return;
    }
    var duration = 1100;
    var start = null;
    function step(ts) {
      if (start === null) {
        start = ts;
      }
      var p = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) {
        window.requestAnimationFrame(step);
      } else {
        el.textContent = String(target);
      }
    }
    window.requestAnimationFrame(step);
  }
  if (counters.length && "IntersectionObserver" in window) {
    var counterObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          counterObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.4 });
    Array.prototype.forEach.call(counters, function (el) {
      counterObserver.observe(el);
    });
  } else {
    Array.prototype.forEach.call(counters, function (el) {
      el.textContent = el.getAttribute("data-count") || el.textContent;
    });
  }

  // 滚动进入动画
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && reveals.length) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    Array.prototype.forEach.call(reveals, function (el) {
      observer.observe(el);
    });
  } else {
    Array.prototype.forEach.call(reveals, function (el) {
      el.classList.add("visible");
    });
  }

  // 截图切换与自动轮播
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".shot-tab"));
  var shotImgs = Array.prototype.slice.call(document.querySelectorAll(".shot-img"));
  var shotCaps = Array.prototype.slice.call(document.querySelectorAll(".shot-cap"));
  var shotStage = document.querySelector(".shot-stage");
  if (tabs.length && shotImgs.length) {
    var current = 0;
    var timer = null;
    var paused = false;
    var switchingTimer = null;

    var renderShot = function (index) {
      current = index;
      var key = tabs[index].getAttribute("data-shot");
      tabs.forEach(function (tab, i) {
        var active = i === index;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
      });
      shotImgs.forEach(function (img) {
        img.classList.toggle("active", img.getAttribute("data-shot") === key);
      });
      shotCaps.forEach(function (cap) {
        cap.classList.toggle("active", cap.getAttribute("data-shot") === key);
      });
      if (shotStage && !reduceMotion) {
        shotStage.classList.remove("is-switching");
        // 强制重排以重启动画
        void shotStage.offsetWidth;
        shotStage.classList.add("is-switching");
        window.clearTimeout(switchingTimer);
        switchingTimer = window.setTimeout(function () {
          shotStage.classList.remove("is-switching");
        }, 750);
      }
    };

    var stopAuto = function () {
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    var startAuto = function () {
      stopAuto();
      if (reduceMotion || paused) {
        return;
      }
      timer = window.setInterval(function () {
        if (document.hidden) {
          return;
        }
        renderShot((current + 1) % tabs.length);
      }, 4200);
    };

    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () {
        renderShot(i);
        startAuto();
      });
      tab.addEventListener("keydown", function (event) {
        var next = null;
        if (event.key === "ArrowRight") {
          next = (i + 1) % tabs.length;
        } else if (event.key === "ArrowLeft") {
          next = (i - 1 + tabs.length) % tabs.length;
        }
        if (next !== null) {
          event.preventDefault();
          tabs[next].focus();
          renderShot(next);
          startAuto();
        }
      });
    });

    if (shotStage) {
      shotStage.addEventListener("mouseenter", function () {
        paused = true;
        stopAuto();
      });
      shotStage.addEventListener("mouseleave", function () {
        paused = false;
        startAuto();
      });
      shotStage.addEventListener("focusin", function () {
        paused = true;
        stopAuto();
      });
      shotStage.addEventListener("focusout", function () {
        paused = false;
        startAuto();
      });
    }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        stopAuto();
      } else {
        startAuto();
      }
    });

    if ("IntersectionObserver" in window) {
      var shotObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            startAuto();
          } else {
            stopAuto();
          }
        });
      }, { threshold: 0.25 });
      shotObserver.observe(shotStage || tabs[0]);
    } else {
      startAuto();
    }
  }

  // 卡片聚光跟随
  var spotlightCards = document.querySelectorAll(".about-card");
  Array.prototype.forEach.call(spotlightCards, function (card) {
    card.addEventListener("pointermove", function (event) {
      var rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", (event.clientX - rect.left) + "px");
      card.style.setProperty("--my", (event.clientY - rect.top) + "px");
    });
  });

  // 年份
  var year = document.getElementById("year");
  if (year) {
    year.textContent = String(new Date().getFullYear());
  }
})();
