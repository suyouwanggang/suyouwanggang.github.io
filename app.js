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

  // 每日灵犀：按北京时间从 daily.json 轮换能力条目
  var dailyCard = document.getElementById("dailyCard");
  if (dailyCard) {
    var dailyEls = {
      date: document.getElementById("dailyDate"),
      day: document.getElementById("dailyDay"),
      cat: document.getElementById("dailyCat"),
      tag: document.getElementById("dailyTag"),
      title: document.getElementById("dailyTitle"),
      summary: document.getElementById("dailySummary"),
      detail: document.getElementById("dailyDetail"),
      code: document.getElementById("dailyCode"),
      codeText: document.getElementById("dailyCodeText"),
      codeLang: document.getElementById("dailyCodeLang"),
      link: document.getElementById("dailyLink"),
      pos: document.getElementById("dailyPos"),
      prev: document.getElementById("dailyPrev"),
      next: document.getElementById("dailyNext"),
      today: document.getElementById("dailyToday"),
      changelog: document.getElementById("dailyChangelog")
    };

    var pad2 = function (n) {
      return n < 10 ? "0" + n : String(n);
    };

    var timeZone = "Asia/Shanghai";
    var getDateParts = function (date) {
      var parts = new Intl.DateTimeFormat("en-US", {
        timeZone: timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }).formatToParts(date);
      var out = {};
      parts.forEach(function (part) {
        if (part.type !== "literal") {
          out[part.type] = parseInt(part.value, 10);
        }
      });
      return out;
    };

    var dayNumberFromParts = function (p) {
      return Math.floor(Date.UTC(p.year, p.month - 1, p.day) / 86400000);
    };

    var partsFromDayNumber = function (num) {
      var d = new Date(num * 86400000);
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    };

    var formatCNDate = function (p) {
      return p.year + "年" + p.month + "月" + p.day + "日";
    };

    fetch("daily.json", { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) {
          throw new Error("HTTP " + res.status);
        }
        return res.json();
      })
      .then(function (data) {
        var items = Array.isArray(data.items) ? data.items : [];
        if (!items.length) {
          throw new Error("empty daily items");
        }
        if (data.timezone) {
          timeZone = data.timezone;
        }
        var startParts = data.startDate ? data.startDate.split("-").map(Number) : null;
        var startNum = startParts && startParts.length === 3
          ? Math.floor(Date.UTC(startParts[0], startParts[1] - 1, startParts[2]) / 86400000)
          : dayNumberFromParts(getDateParts(new Date()));

        var todayNum = dayNumberFromParts(getDateParts(new Date()));
        var offset = 0;

        var renderDaily = function () {
          var targetNum = todayNum + offset;
          var dayIndex = Math.max(0, targetNum - startNum);
          var item = items[dayIndex % items.length];
          var dateParts = partsFromDayNumber(targetNum);
          var prefix = offset === 0 ? "今日" : (offset === -1 ? "昨天" : (offset === 1 ? "明天" : (offset < 0 ? "回顾" : "预告")));

          dailyEls.date.textContent = prefix + " · " + formatCNDate(dateParts);
          dailyEls.day.textContent = "Day " + (dayIndex + 1);
          dailyEls.cat.textContent = item.category || "";
          dailyEls.tag.textContent = item.tag || "";
          dailyEls.tag.hidden = !item.tag;
          dailyEls.title.textContent = item.title || "";
          dailyEls.summary.textContent = item.summary || "";
          dailyEls.detail.textContent = item.detail || "";

          if (item.code) {
            dailyEls.code.hidden = false;
            dailyEls.codeText.textContent = item.code;
            dailyEls.codeLang.hidden = !item.codeLang;
            dailyEls.codeLang.textContent = item.codeLang || "";
          } else {
            dailyEls.code.hidden = true;
            dailyEls.codeLang.hidden = true;
          }

          dailyEls.link.setAttribute("href", item.link || "#engine");
          dailyEls.link.textContent = (item.linkText || "查看详情") + " ↗";
          dailyEls.pos.textContent = pad2((dayIndex % items.length) + 1) + " / " + pad2(items.length);
          dailyEls.today.hidden = offset === 0;

          if (!reduceMotion) {
            dailyCard.classList.remove("swap");
            void dailyCard.offsetWidth;
            dailyCard.classList.add("swap");
          }
        };

        var syncToday = function () {
          var nowNum = dayNumberFromParts(getDateParts(new Date()));
          if (nowNum !== todayNum) {
            todayNum = nowNum;
            offset = 0;
            renderDaily();
          }
        };

        dailyEls.prev.addEventListener("click", function () {
          offset -= 1;
          renderDaily();
        });
        dailyEls.next.addEventListener("click", function () {
          offset += 1;
          renderDaily();
        });
        dailyEls.today.addEventListener("click", function () {
          offset = 0;
          renderDaily();
        });

        // 产品动态
        if (dailyEls.changelog && Array.isArray(data.changelog) && data.changelog.length) {
          dailyEls.changelog.textContent = "";
          data.changelog.forEach(function (entry) {
            var li = document.createElement("li");
            li.className = "feed-item";
            var date = document.createElement("span");
            date.className = "feed-date";
            date.textContent = entry.date || "";
            var ver = document.createElement("b");
            ver.textContent = entry.version ? entry.version + " · " + (entry.title || "") : (entry.title || "");
            li.appendChild(date);
            li.appendChild(ver);
            if (Array.isArray(entry.notes) && entry.notes.length) {
              var ul = document.createElement("ul");
              ul.className = "feed-notes";
              entry.notes.forEach(function (note) {
                var noteLi = document.createElement("li");
                noteLi.textContent = note;
                ul.appendChild(noteLi);
              });
              li.appendChild(ul);
            } else if (entry.title) {
              var p = document.createElement("p");
              p.textContent = entry.title;
              li.appendChild(p);
            }
            dailyEls.changelog.appendChild(li);
          });
        }

        renderDaily();
        window.setInterval(syncToday, 60000);
        document.addEventListener("visibilitychange", function () {
          if (!document.hidden) {
            syncToday();
          }
        });
      })
      .catch(function () {
        dailyEls.title.textContent = "今日内容暂时没有加载出来";
        dailyEls.summary.textContent = "请刷新页面重试，或直接查看引擎架构与产品特性。";
      });
  }

  // 年份
  var year = document.getElementById("year");
  if (year) {
    year.textContent = String(new Date().getFullYear());
  }
})();
