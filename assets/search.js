(function () {
  var BOOKS = [["art","艺术概论"],["lit","中国文学史"],["civ","世界文明史"],["media","媒介与社会"]];
  var R = (window.KB_ROOT === undefined || window.KB_ROOT === null) ? "../" : window.KB_ROOT;
  var idx = window.KBIDX = window.KBIDX || {};
  var loading = {}, queue = [];
  var panel, input, sel = 0, items = [], nav = [], heroMode = false, nText = 0;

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

  function esc(t) { return (t || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function mark(t, q) {
    if (!q) return esc(t);
    var i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(t);
    return esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + q.length)) + "</mark>" + esc(t.slice(i + q.length));
  }

  /* 返回 { list: 排序后的结果（词条在前、原文在后）, nTerms: 词条命中数, nTexts: 原文命中总数 } */
  function search(q) {
    var out = [], ql = q.toLowerCase(), nTerms = 0, nTexts = 0;
    /* 1. 词条：名称 完全 > 前缀 > 包含 > 别名 */
    (idx.names || []).forEach(function (e) {
      var nm = e[1], al = e[2] || "", l = nm.toLowerCase(), la = al.toLowerCase();
      if (l === ql) out.push({ s: 0, n: nm, u: e[0], sub: "完全匹配 · " + e[3], p: "", t: nm });
      else if (l.indexOf(ql) === 0) out.push({ s: 1, n: nm, u: e[0], sub: "前缀匹配 · " + e[3], p: "", t: nm });
      else if (l.indexOf(ql) > 0) out.push({ s: 2, n: nm, u: e[0], sub: "名字包含 · " + e[3], p: "", t: nm });
      else if (la.indexOf(ql) >= 0) out.push({ s: 2, n: nm, u: e[0], sub: "别名命中 · " + e[3], p: "", t: al });
    });
    nTerms = out.length;
    /* 2. 原文：全量计数，只把前若干条塞进列表 */
    BOOKS.forEach(function (b) {
      var arr = idx[b[0]] || [];
      for (var i = 0; i < arr.length; i++) {
        var t = arr[i][1], j = t.toLowerCase().indexOf(ql);
        if (j < 0) continue;
        nTexts++;
        if (out.length >= 200) continue;
        out.push({ s: 3, n: "", u: "原文/" + b[0] + "/p" + arr[i][0] + ".html#r" + arr[i][2],
                   sub: "在《" + b[1] + "》p" + arr[i][0] + " 提到",
                   p: b[1] + " p" + arr[i][0],
                   t: t.slice(Math.max(0, j - 10), j + q.length + 10) });
      }
    });
    out.sort(function (a, b) { return a.s - b.s; });
    return { list: out.slice(0, 30), nTerms: nTerms, nTexts: nTexts };
  }

  function place() {
    if (!heroMode) return;
    var r = input.getBoundingClientRect();
    panel.style.left = r.left + "px";
    panel.style.top = (r.bottom + 8) + "px";
    panel.style.width = r.width + "px";
    panel.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 24) + "px";
  }

  var GRP = "padding:7px 14px;font-size:12px;font-weight:600;color:var(--dim);background:var(--bg2);" +
            "border-bottom:1px solid var(--line);letter-spacing:.02em";

  function rowHTML(r, i, q, cls) {
    var body;
    if (r.n) {
      var extra = (r.t && r.t !== r.n) ? " · " + mark(r.t, q) : "";   /* 别名命中才补别名，名字命中不重复一遍 */
      body = "<b>" + mark(r.n, q) + "</b><div class=\"sub\">" + esc(r.sub) + extra + "</div>";
    }
    else body = "<b>" + mark(r.t, q) + "</b><div class=\"sub\">" + esc(r.sub) + "</div>";
    return '<div class="r' + (cls || "") + '" data-i="' + i + '"><span class="pg">' + esc(r.p) + '</span>' + body + "</div>";
  }

  function collect() {
    nav = []; sel = 0;
    var rows = panel.querySelectorAll(".r");
    for (var i = 0; i < rows.length; i++) if (rows[i].offsetParent !== null) nav.push(+rows[i].getAttribute("data-i"));
    paint();
  }
  function paint() {
    var rows = panel.querySelectorAll(".r");
    for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("sel", +rows[i].getAttribute("data-i") === nav[sel]);
  }

  function render(q) {
    if (!q) { panel.className = "panel" + (heroMode ? " hero" : ""); items = []; nav = []; return; }
    place();
    var res = search(q);
    items = res.list; nav = []; sel = 0; nText = res.nTexts;
    var terms = [], texts = [];
    items.forEach(function (r) { (r.s < 3 ? terms : texts).push(r); });
    /* 只有一个词条完全匹配：直接落到词条页，不显示列表 */
    if (res.nTerms === 1 && terms.length === 1 && terms[0].s === 0) { location.href = R + terms[0].u; return; }
    if (!items.length) {
      panel.innerHTML = '<div class="none">没有命中</div>';
      panel.className = "panel" + (heroMode ? " hero" : "") + " on";
      return;
    }
    var html = "";
    if (terms.length) {
      html += '<div style="' + GRP + '">词条 · ' + terms.length + "</div>";
      terms.forEach(function (r) { html += rowHTML(r, items.indexOf(r), q); });
    }
    if (texts.length) {
      if (terms.length) {
        html += '<div class="fold" id="kbq-fold" style="padding:11px 14px;font-size:13px;color:var(--acc);' +
                'cursor:pointer;border-bottom:1px solid var(--line2)">在原文里还有 ' + res.nTexts +
                ' 处提到<span style="float:right;color:var(--dim)">展开</span></div>' +
                '<div id="kbq-th" style="display:none"><div style="' + GRP + '">原文</div>' +
                texts.map(function (r) { return rowHTML(r, items.indexOf(r), q); }).join("") + "</div>";
      } else {
        html += '<div style="' + GRP + '">原文 · 共 ' + res.nTexts + " 处</div>";
        texts.forEach(function (r) { html += rowHTML(r, items.indexOf(r), q); });
      }
    }
    panel.innerHTML = html;
    panel.className = "panel" + (heroMode ? " hero" : "") + " on";
    collect();
  }

  function toggleFold() {
    var box = document.getElementById("kbq-th");
    var fold = document.getElementById("kbq-fold");
    if (!box) return;
    var open = box.style.display !== "none";
    box.style.display = open ? "none" : "block";
    if (fold) {
      var sp = fold.querySelector("span");
      if (sp) sp.textContent = open ? "展开" : "收起";
    }
    collect();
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
      timer = setTimeout(function () { all(function () { render(q); }); }, 400);
    });
    input.addEventListener("focus", function () { if (input.value.trim()) render(input.value.trim()); });
    input.addEventListener("keydown", function (ev) {
      if (!items.length) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        if (nav.length < 2) return;
        ev.preventDefault();
        sel = (sel + (ev.key === "ArrowDown" ? 1 : nav.length - 1)) % nav.length;
        paint();
        var el = panel.querySelector('[data-i="' + nav[sel] + '"]');
        if (el) el.scrollIntoView({ block: "nearest" });
      } else if (ev.key === "Enter") {
        /* 有任何词条命中就跳第一条词条（排序已把词条放在最前），否则跳第一条原文 */
        ev.preventDefault();
        go(nav.length ? nav[sel] : 0);
      }
      else if (ev.key === "Escape") { input.value = ""; panel.className = "panel" + (heroMode ? " hero" : ""); items = []; nav = []; input.blur(); }
    });
    panel.addEventListener("click", function (ev) {
      if (ev.target.closest(".fold")) { toggleFold(); return; }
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
