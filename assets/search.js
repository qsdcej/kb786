(function () {
  var BOOKS = [["art","艺术概论"],["lit","中国文学史"],["civ","世界文明史"],["media","媒介与社会"],["mod","文学史·现代文学"]];
  var R = (window.KB_ROOT === undefined || window.KB_ROOT === null) ? "../" : window.KB_ROOT;
  var idx = window.KBIDX = window.KBIDX || {};
  var loading = {}, queue = [];
  var panel, input, sel = 0, items = [], nav = [], heroMode = false;
  var qCur = "", foldOpen = false, seq = 0, nText = 0, nTerm = 0, pending = 0, hintOn = false;

  function load(tag, cb) {
    if (idx[tag]) { if (cb) cb(); return; }
    if (loading[tag]) { if (cb) queue.push(cb); return; }
    loading[tag] = 1;
    var sc = document.createElement("script");
    sc.src = R + "assets/s-" + tag + ".js" + (tag === "names" ? "?v=6" : "?v=6");
    sc.onload = sc.onerror = function () {
      loading[tag] = 0;
      if (!idx[tag]) idx[tag] = [];   /* 加载失败也标记为空表，避免每次搜索都卡在队列里 */
      if (cb) cb();
      flush();
    };
    document.head.appendChild(sc);
  }
  function flush() { var q = queue; queue = []; q.forEach(function (f) { try { f(); } catch (e) {} }); }

  function esc(t) { return (t || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function mark(t, q) {
    if (!q) return esc(t);
    var i = t.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(t);
    return esc(t.slice(0, i)) + "<mark>" + esc(t.slice(i, i + q.length)) + "</mark>" + esc(t.slice(i + q.length));
  }

  /* 书名带《》的按裸名比，用户输入「儒林外史」也能算完全匹配 */
  function bare(t) {
    return (t.charAt(0) === "《" && t.charAt(t.length - 1) === "》") ? t.slice(1, -1) : t;
  }

  /* 第一段：只查词条索引（s-names），一到就能画、能跳 */
  function termsFor(q) {
    var out = [], ql = q.toLowerCase();
    (idx.names || []).forEach(function (e) {
      var nm = e[1], al = e[2] || "", l = nm.toLowerCase(), bn = bare(nm).toLowerCase(), la = al.toLowerCase();
      var k = bn.indexOf(ql);
      if (bn === ql || l === ql) out.push({ s: 0, n: nm, u: e[0], sub: "完全匹配 · " + e[3], p: "", t: nm });
      else if (k === 0) out.push({ s: 1, n: nm, u: e[0], sub: "前缀匹配 · " + e[3], p: "", t: nm });
      else if (k > 0) out.push({ s: 2, n: nm, u: e[0], sub: "名字包含 · " + e[3], p: "", t: nm });
      else if (la.indexOf(ql) >= 0) out.push({ s: 2, n: nm, u: e[0], sub: "别名命中 · " + e[3], p: "", t: al });
    });
    out.sort(function (a, b) { return a.s - b.s; });
    return out;
  }

  /* 第二段：正文索引（五本），到一份画一份 */
  function textsFor(q) {
    var out = [], ql = q.toLowerCase(), total = 0;
    BOOKS.forEach(function (b) {
      var arr = idx[b[0]] || [];
      for (var i = 0; i < arr.length; i++) {
        var t = arr[i][1], j = t.toLowerCase().indexOf(ql);
        if (j < 0) continue;
        total++;
        if (out.length >= 200) continue;
        out.push({ s: 3, n: "", u: "原文/" + b[0] + "/p" + arr[i][0] + ".html#r" + arr[i][2],
                   sub: "在《" + b[1] + "》p" + arr[i][0] + " 提到",
                   p: b[1] + " p" + arr[i][0],
                   t: t.slice(Math.max(0, j - 10), j + q.length + 10) });
      }
    });
    return { rows: out, total: total };
  }
  function missing() {
    var n = 0;
    BOOKS.forEach(function (b) { if (!idx[b[0]]) n++; });
    return n;
  }

  function place() {
    if (!heroMode) return;
    var r = input.getBoundingClientRect();
    panel.style.left = r.left + "px";
    panel.style.top = (r.bottom + 8) + "px";
    panel.style.width = r.width + "px";
    panel.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 24) + "px";
  }

  function hidePanel() {
    panel.className = "panel" + (heroMode ? " hero" : "");
  }

  var GRP = "padding:7px 14px;font-size:12px;font-weight:600;color:var(--dim);background:var(--bg2);" +
            "border-bottom:1px solid var(--line);letter-spacing:.02em";
  var FOLD = "padding:11px 14px;font-size:13px;color:var(--acc);cursor:pointer;border-bottom:1px solid var(--line2)";

  function hdr(t) { return '<div style="' + GRP + '">' + t + "</div>"; }

  function rowHTML(r, i, q, cls) {
    var body;
    if (r.n) {
      var extra = (r.t && r.t !== r.n) ? " · " + mark(r.t, q) : "";   /* 别名命中才补别名，名字命中不重复一遍 */
      body = "<b>" + mark(r.n, q) + "</b><div class=\"sub\">" + esc(r.sub) + extra + "</div>";
    }
    else body = "<b>" + mark(r.t, q) + "</b><div class=\"sub\">" + esc(r.sub) + "</div>";
    var badge = r.p ? '<span class="pg">' + esc(r.p) + '</span>' : "";
    return '<div class="r' + (cls || "") + '" data-i="' + i + '">' + badge + body + "</div>";
  }

  function syncNav(keep) {
    var prev = keep ? nav[sel] : undefined;
    nav = [];
    var rows = panel.querySelectorAll(".r");
    for (var i = 0; i < rows.length; i++) if (rows[i].offsetParent !== null) nav.push(+rows[i].getAttribute("data-i"));
    if (!nav.length) { sel = 0; return; }
    var pos = (prev === undefined) ? 0 : nav.indexOf(prev);
    sel = pos < 0 ? 0 : pos;
    for (var j = 0; j < rows.length; j++) rows[j].classList.toggle("sel", +rows[j].getAttribute("data-i") === nav[sel]);
  }

  function build() {
    if (!idx.names) {
      panel.innerHTML = hintOn ? '<div class="none" style="color:var(--acc)">词条还在载入，稍等一下再按回车</div>'
                               : '<div class="none">正在载入词条…</div>';
      panel.className = "panel" + (heroMode ? " hero" : "") + " on";
      return;
    }
    var q = qCur, terms = [], texts = [];
    items.forEach(function (r) { (r.s < 3 ? terms : texts).push(r); });
    var html = "";
    if (terms.length) {
      html += hdr("词条 · " + (nTerm > terms.length ? nTerm + "（前 " + terms.length + "）" : terms.length));
      terms.forEach(function (r) { html += rowHTML(r, items.indexOf(r), q); });
      /* 原文那一段：有命中或仍在载入时才显示折叠条 */
      if (nText || pending) {
        html += '<div class="fold" id="kbq-fold" style="' + FOLD + '">' +
                (nText ? "在原文里还有 " + nText + " 处提到" : "正在载入原文") +
                (pending ? '<span style="float:right;color:var(--dim)">载入中</span>'
                         : '<span style="float:right;color:var(--dim)">' + (foldOpen ? "收起" : "展开") + "</span>") +
                "</div>";
        if (foldOpen) {
          html += '<div id="kbq-th">' + hdr("原文") +
                  (texts.length ? texts.map(function (r) { return rowHTML(r, items.indexOf(r), q); }).join("")
                                : (pending ? '<div class="none">原文还在载入…</div>'
                                           : (terms.length >= 30
                                               ? '<div class="none">词条已占满 30 条，原文从略；输入更具体的关键词再看原文</div>'
                                               : '<div class="none">原文中没有额外匹配</div>'))) + "</div>";
        }
      }
    } else if (texts.length) {
      html += hdr("原文 · 共 " + nText + " 处");
      texts.forEach(function (r) { html += rowHTML(r, items.indexOf(r), q); });
    } else if (pending) {
      html += hintOn ? '<div class="none" style="color:var(--acc)">原文还在载入，稍等一下再按回车</div>'
                     : '<div class="none">词条里没有，原文还在载入…</div>';
    } else {
      html += '<div class="none">没有命中</div>';
    }
    panel.innerHTML = html;
    panel.className = "panel" + (heroMode ? " hero" : "") + " on";
  }

  /* 用当前已加载的索引拼一次；正文索引进一份就调一次，不打断已显示的列表 */
  function fillTexts(my, q, keep) {
    if (my !== seq) return;
    var terms = termsFor(q), t = textsFor(q);
    nText = t.total; nTerm = terms.length;
    pending = missing();
    items = terms.concat(t.rows).slice(0, 30);
    build();
    syncNav(!!keep);
  }

  function render(q) {
    if (!q) { hidePanel(); items = []; nav = []; qCur = ""; hintOn = false; return; }
    place();
    var my = ++seq;
    qCur = q; foldOpen = false; hintOn = false; sel = 0;

    /* 词条索引还没到：先挂着，到了再重来一遍（此时还没有任何正文请求） */
    if (!idx.names) {
      items = []; nav = []; nText = 0; pending = missing();
      build();
      load("names", function () { if (qCur) render(qCur); });   /* 用当前词重来一遍，中途换词也算数 */
      return;
    }

    var terms = termsFor(q);
    items = terms.slice(0, 30);
    fillTexts(my, q, false);
    if (pending) {
      BOOKS.forEach(function (b) {
        if (idx[b[0]]) return;
        load(b[0], function () { if (qCur) fillTexts(seq, qCur, true); });   /* 到一份就按当前词重画一份 */
      });
    }
  }

  function toggleFold() {
    foldOpen = !foldOpen;
    build();
    syncNav(true);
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
      window.addEventListener("scroll", function () { if (panel.classList.contains("on")) place(); }, { passive: true });
      if (side) {
        box = document.createElement("div");
        box.className = "sbox hero-sideclose";
        box.innerHTML = '<span class="meta">章节目录</span><button class="sideclose" type="button" aria-label="收起目录">&#10005;</button>';
        side.insertBefore(box, side.firstChild);
      }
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
    var timer = null;
    function schedule(delay) {
      clearTimeout(timer);
      var q = input.value.trim();
      timer = setTimeout(function () { render(q); }, delay);
    }
    input.addEventListener("compositionstart", function () { composing = true; });
    input.addEventListener("compositionend", function () { composing = false; schedule(200); });
    var closeBtn = box ? box.querySelector(".sideclose") : null;
    if (closeBtn) closeBtn.addEventListener("click", function () {
      document.body.classList.remove("navopen");
    });
    input.addEventListener("input", function () {
      if (composing) return;   /* 拼音还在拼写时先别拿字母去搜 */
      schedule(350);
    });
    input.addEventListener("focus", function () { if (input.value.trim()) render(input.value.trim()); });
    input.addEventListener("keydown", function (ev) {
      if (!items.length) {
        /* 没有可跳的结果；正文还在载入时用一行提示代替静默，焦点留在输入框 */
        if (ev.key === "Enter" && pending) {
          ev.preventDefault();
          if (!hintOn) { hintOn = true; build(); syncNav(false); }
        }
        return;
      }
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        if (nav.length < 2) return;
        ev.preventDefault();
        sel = (sel + (ev.key === "ArrowDown" ? 1 : nav.length - 1)) % nav.length;
        var rows = panel.querySelectorAll(".r");
        for (var i = 0; i < rows.length; i++) rows[i].classList.toggle("sel", +rows[i].getAttribute("data-i") === nav[sel]);
        var el = panel.querySelector('[data-i="' + nav[sel] + '"]');
        if (el) el.scrollIntoView({ block: "nearest" });
      } else if (ev.key === "Enter") {
        /* 有任何词条命中就跳第一条词条（排序已把词条放在最前），否则跳第一条原文 */
        ev.preventDefault();
        go(nav.length ? nav[sel] : 0);
      }
      else if (ev.key === "Escape") { input.value = ""; hidePanel(); items = []; nav = []; input.blur(); }
    });
    panel.addEventListener("click", function (ev) {
      if (ev.target.closest(".fold")) { toggleFold(); return; }
      var r = ev.target.closest(".r"); if (r) go(+r.getAttribute("data-i"));
    });
    document.addEventListener("click", function (ev) {
      if (!panel.classList.contains("on")) return;
      if (panel.contains(ev.target) || ev.target === input) return;
      hidePanel();
    });
    document.addEventListener("keydown", function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && (ev.key === "k" || ev.key === "K")) {
        ev.preventDefault();
        if (!heroMode && window.innerWidth < 900) document.body.classList.add("navopen");
        input.focus();
        input.select();
      }
      if (ev.key === "Escape") { hidePanel(); }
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
