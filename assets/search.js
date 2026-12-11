
(function () {
  var BOOKS = [["art","艺术概论"],["lit","中国文学史"],["civ","世界文明史"],["media","媒介与社会"]];
  var R = (window.KB_ROOT === undefined || window.KB_ROOT === null) ? "../" : window.KB_ROOT;
  var idx = window.KBIDX = window.KBIDX || {};
  var loading = {}, queue = [];
  var panel, input, sel = 0, items = [], heroMode = false;

  function load(tag, cb) {
    if (idx[tag]) { if (cb) cb(); return; }
    if (loading[tag]) { if (cb) queue.push(cb); return; }
    loading[tag] = 1;
    var sc = document.createElement("script");
    sc.src = R + "assets/s-" + tag + ".js" + (tag === "names" ? "?v=2" : "");
    sc.onload = sc.onerror = function () {
      loading[tag] = 0;
      if (!idx[tag]) idx[tag] = [];   /* 加载失败也标记为空表，避免每次搜索都卡在队列里 */
      if (cb) cb();
      flush();
    };
    document.head.appendChild(sc);
  }
  function flush() { var q = queue; queue = []; q.forEach(function (f) { try { f(); } catch (e) {} }); }
  function all(cb) {
    var list = ["names"].concat(BOOKS.map(function (b) { return b[0]; }));
    var n = 0; list.forEach(function (t) { load(t, function () { if (++n >= list.length) cb(); }); });
  }

  function esc(t) { return (t || "").replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); }
  function mark(t, q) {
    if (!q) return esc(t);
    var i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(t);
    return esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + q.length)) + "</mark>" + esc(t.slice(i + q.length));
  }

  function search(q) {
    var out = [], ql = q.toLowerCase();
    /* 1. 名称：完全 > 前缀 > 包含 */
    (idx.names || []).forEach(function (e) {
      var nm = e[1], al = e[2] || "", l = nm.toLowerCase(), la = al.toLowerCase();
      if (l === ql) out.push({ s: 0, n: nm, u: e[0], sub: "完全匹配 · " + e[3], p: "", t: nm });
      else if (l.indexOf(ql) === 0) out.push({ s: 1, n: nm, u: e[0], sub: "前缀匹配 · " + e[3], p: "", t: nm });
      else if (l.indexOf(ql) > 0) out.push({ s: 2, n: nm, u: e[0], sub: "名字包含 · " + e[3], p: "", t: nm });
      else if (la.indexOf(ql) >= 0) out.push({ s: 2, n: nm, u: e[0], sub: "别名命中 · " + e[3], p: "", t: al });
    });
    /* 2. 正文 */
    BOOKS.forEach(function (b) {
      var arr = idx[b[0]] || [];
      for (var i = 0; i < arr.length && out.length < 200; i++) {
        var t = arr[i][1], j = t.toLowerCase().indexOf(ql);
        if (j >= 0) out.push({ s: 3, n: "", u: "原文/" + b[0] + "/p" + arr[i][0] + ".html#r" + arr[i][2],
                               sub: "在《" + b[1] + "》p" + arr[i][0] + " 提到", p: b[1] + " p" + arr[i][0],
                               t: t.slice(Math.max(0, j - 10), j + q.length + 10) });
      }
    });
    out.sort(function (a, b) { return a.s - b.s; });
    return out.slice(0, 30);
  }

  function place() {
    if (!heroMode) return;
    var r = input.getBoundingClientRect();
    panel.style.left = r.left + "px";
    panel.style.top = (r.bottom + 8) + "px";
    panel.style.width = r.width + "px";
    panel.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 24) + "px";
  }

  function render(q) {
    if (!q) { panel.className = "panel" + (heroMode ? " hero" : ""); return; }
    place();
    items = search(q); sel = 0;
    if (!items.length) { panel.innerHTML = '<div class="none">没有命中</div>'; panel.className = "panel" + (heroMode ? " hero" : "") + " on"; return; }
    panel.innerHTML = items.map(function (r, i) {
      var name = r.n ? mark(r.n, q) : mark(r.t, q);
      var sub = r.n ? esc(r.sub) + " · " + mark(r.t, q) : mark(r.t, q);
      return '<div class="r' + (i === 0 ? " sel" : "") + '" data-i="' + i + '">' +
             '<span class="pg">' + esc(r.p) + '</span><b>' + name + '</b><div class="sub">' + sub + '</div></div>';
    }).join("");
    panel.className = "panel" + (heroMode ? " hero" : "") + " on";
  }

  function go(i) {
    var r = items[i]; if (!r) return;
    location.href = R + r.u;
  }

  function boot() {
    var side = document.querySelector(".side");
    var hero = document.querySelector("#kbq-hero");
    if (!side && !hero) return;
    panel = document.createElement("div"); panel.className = "panel";
    document.body.appendChild(panel);
    var box = null;
    if (hero) {
      heroMode = true;
      input = hero;
      window.addEventListener("resize", place);
    } else {
      if (!side) return;
      box = document.createElement("div");
      box.className = "sbox";
      box.innerHTML = '<input id="kbq" type="search" placeholder="搜索：词条 / 原文  ⌘K" autocomplete="off">' +
        '<button class="sideclose" type="button" aria-label="收起目录">&#10005;</button>';
      side.insertBefore(box, side.firstChild);
      input = box.querySelector("input");
    }
    var composing = false;
    input.addEventListener("compositionstart", function () { composing = true; });
    input.addEventListener("compositionend", function () { composing = false; });
    var closeBtn = box ? box.querySelector(".sideclose") : null;
    if (closeBtn) closeBtn.addEventListener("click", function () {
      document.body.classList.remove("navopen");
    });
    var timer = null;
    input.addEventListener("input", function () {
      if (composing) return;   /* 拼音还在拼写时先别拿字母去搜 */
      clearTimeout(timer);
      var q = input.value.trim();
      timer = setTimeout(function () { all(function () { render(q); }); }, 150);
    });
    input.addEventListener("focus", function () { if (input.value.trim()) render(input.value.trim()); });
    input.addEventListener("keydown", function (ev) {
      if (!items.length) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        sel = (sel + (ev.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
        [].forEach.call(panel.querySelectorAll(".r"), function (el, i) {
          el.className = "r" + (i === sel ? " sel" : "");
        });
        var el = panel.querySelectorAll(".r")[sel];
        if (el) el.scrollIntoView({ block: "nearest" });
      } else if (ev.key === "Enter") { ev.preventDefault(); go(sel); }
      else if (ev.key === "Escape") { input.value = ""; panel.className = "panel" + (heroMode ? " hero" : ""); items = []; input.blur(); }
    });
    panel.addEventListener("click", function (ev) {
      var r = ev.target.closest(".r"); if (r) go(+r.getAttribute("data-i"));
    });
    document.addEventListener("keydown", function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && (ev.key === "k" || ev.key === "K")) { ev.preventDefault(); input.focus(); input.select(); }
      if (ev.key === "Escape") { panel.className = "panel" + (heroMode ? " hero" : ""); }
    });
    /* 深链接：#p85 / #r123 */
    var h = location.hash.slice(1);
    if (/^p\d+$/.test(h)) {
      var el = document.querySelector('[data-pg="' + h.slice(1) + '"]');
      if (el) el.scrollIntoView({ block: "start" });
    } else if (/^r\d+$/.test(h)) {
      var el2 = document.getElementById(h);
      if (el2) el2.scrollIntoView({ block: "center" });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
