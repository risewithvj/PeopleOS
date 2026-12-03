/*!
 * PeopleOS website loader (CIEL HR)
 * Puts the PeopleOS landing page straight into a website page: no iframe, one scrollbar.
 * Always loads the latest index.html from GitHub, so a GitHub update shows on the website automatically.
 *
 * Use on the website (Elementor HTML widget):
 *   <div id="peopleos-app"></div>
 *   <script src="https://risewithvj.github.io/PeopleOS/embed.js" defer></script>
 */
(function () {
  "use strict";
  if (window.__peopleosLoaded) return;
  var mount = document.getElementById("peopleos-app");
  if (!mount) return;
  window.__peopleosLoaded = true;

  var me = document.currentScript || document.querySelector('script[src*="embed.js"]');
  var HOME = "https://risewithvj.github.io/PeopleOS/";
  /* speed plugins can move this script to the website's own cache, so only trust its address if it is still on GitHub */
  var BASE = mount.getAttribute("data-src") || (me && /github\.io\//.test(me.src) ? me.src.replace(/[^\/]*$/, "") : HOME);
  var PAGE = mount.getAttribute("data-page") || "index.html";
  var SCOPE = ":is(#peopleos-app,#peopleos-portal):not(#_pos)";          /* 2-id weight: beats theme styles */
  var RESET = ":where(#peopleos-app,#peopleos-portal) :not(svg,svg *):not(#_pr):not(._a):not(._b):not(._c)";

  /* ── 1. placeholder while loading (keeps the page height steady) ── */
  mount.style.cssText += ";display:block;position:relative;min-height:100vh;background:#070C24;";
  mount.innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center">' +
    '<div style="width:34px;height:34px;border-radius:50%;border:3px solid rgba(255,255,255,.18);border-top-color:#5DA6DE;animation:posload .8s linear infinite"></div></div>' +
    '<style>@keyframes posload{to{transform:rotate(360deg)}}</style>';

  /* fonts: start early */
  function addHead(tag, attrs) { var el = document.createElement(tag); for (var k in attrs) el.setAttribute(k, attrs[k]); document.head.appendChild(el); return el; }
  addHead("link", { rel: "preconnect", href: "https://fonts.googleapis.com" });
  addHead("link", { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" });

  fetch(BASE + PAGE, { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
    .then(build)
    .catch(function (e) {
      console.error("PeopleOS: could not load", e);
      mount.innerHTML = '<div style="min-height:60vh;display:flex;align-items:center;justify-content:center;padding:40px;text-align:center;font:500 16px/1.6 Arial,sans-serif;color:#fff">' +
        '<div>PeopleOS could not load right now.<br><a href="' + HOME + 'index-with-header.html" style="color:#5DA6DE">Open PeopleOS</a>' +
        '<div style="margin-top:10px;font-size:12px;opacity:.55">' + String(e && e.message || e).replace(/</g, "&lt;") + ' · ' + BASE + PAGE + '</div></div></div>';
    });

  /* ── CSS helpers ── */
  function splitTop(sel) { /* split a selector list on top-level commas */
    var out = [], depth = 0, cur = "", q = null;
    for (var i = 0; i < sel.length; i++) {
      var c = sel[i];
      if (q) { cur += c; if (c === q && sel[i - 1] !== "\\") q = null; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; continue; }
      if (c === "(" || c === "[") depth++;
      if (c === ")" || c === "]") depth--;
      if (c === "," && depth === 0) { out.push(cur.trim()); cur = ""; continue; }
      cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function scopeOne(sel) {
    var rest = sel, keep = "", qualified = false, m;
    var rx = /^\s*(?:>\s*)?(:root|html|body)((?:(?:\.|#|\[|:(?!:))[^\s>+~]*)?)((?:::[^\s>+~]*)?)/;
    while ((m = rest.match(rx))) {
      if (m[3]) { /* html::-webkit-scrollbar etc. → our box only */ return SCOPE + m[3]; }
      if (m[2]) qualified = true;
      keep += (keep ? " " : "") + m[1] + m[2];
      rest = rest.slice(m[0].length);
    }
    rest = rest.trim();
    if (!keep) return SCOPE + " " + sel;
    if (!rest) return qualified ? sel : SCOPE;          /* html.lf-lock body stays global (scroll lock) */
    return (qualified ? keep + " " : "") + SCOPE + " " + rest;
  }
  function scopeRules(rules) {
    var out = "";
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.type === 1) { /* style */
        out += splitTop(r.selectorText).map(scopeOne).join(",") + "{" + r.style.cssText + "}";
      } else if (r.type === 4) { /* media */
        out += "@media " + (r.conditionText || r.media.mediaText) + "{" + scopeRules(r.cssRules) + "}";
      } else if (r.type === 12) { /* supports */
        out += "@supports " + r.conditionText + "{" + scopeRules(r.cssRules) + "}";
      } else if (r.type === 3) { /* @import: skip */
      } else {
        out += r.cssText;          /* keyframes, font-face, … */
      }
    }
    return out;
  }
  function parseCss(text) {
    try { var sh = new CSSStyleSheet(); sh.replaceSync(text); return sh.cssRules; } catch (e) { }
    var d = document.implementation.createHTMLDocument(""), st = d.createElement("style");
    st.textContent = text; d.head.appendChild(st); return st.sheet.cssRules;
  }

  function build(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");

    /* fonts the page asks for */
    doc.querySelectorAll('link[rel="stylesheet"], link[rel="preload"][as="style"], noscript link').forEach(function (l) {
      var href = l.getAttribute("href"); if (!href || !/fonts\.googleapis/.test(href)) return;
      if (!document.querySelector('link[rel="stylesheet"][href="' + href + '"]')) addHead("link", { rel: "stylesheet", href: href });
    });

    /* CSS: rename animations (no clash with the website), then scope every rule to our box */
    var css = "";
    doc.querySelectorAll("style").forEach(function (st) { css += st.textContent + "\n"; st.remove(); });
    var names = {}, m, krx = /@(?:-webkit-)?keyframes\s+([\w-]+)/g;
    while ((m = krx.exec(css))) names[m[1]] = 1;
    var list = Object.keys(names).sort(function (a, b) { return b.length - a.length; });
    if (list.length) {
      var nrx = new RegExp("(^|[^\\w-])(" + list.join("|") + ")(?![\\w-])", "g");
      css = css.replace(/@((?:-webkit-)?keyframes)\s+([\w-]+)/g, function (_, k, n) { return "@" + k + " pos-" + n; })
        .replace(/(animation(?:-name)?\s*:)([^;{}]*)/g, function (_, p, v) { return p + v.replace(nrx, "$1pos-$2"); });
    }
    var base =
      SCOPE + "{display:block;font-size:16px;line-height:normal;font-weight:400;font-style:normal;letter-spacing:normal;word-spacing:normal;text-align:start;text-transform:none;text-indent:0;text-shadow:none;white-space:normal}" +
      RESET + "{all:revert}" +                                   /* undo the website's theme styles inside PeopleOS */
      ":where(#peopleos-app,#peopleos-portal) svg:not(svg svg):not(#_pr):not(._a):not(._b):not(._c){width:var(--pos-w);height:var(--pos-h);max-width:none;max-height:none;letter-spacing:inherit;word-spacing:inherit}" +
      ":where(#peopleos-app,#peopleos-portal) svg *:not(#_pr):not(._a):not(._b):not(._c){letter-spacing:inherit;word-spacing:inherit}" +
      "#peopleos-app{position:relative;width:100%;max-width:none;margin-left:0;margin-right:0;padding:0;overflow-x:clip;min-height:0}" +
      "#peopleos-portal{position:relative;z-index:2147483000}";
    var scoped = base + scopeRules(parseCss(css)).replace(/(#peopleos-app,#peopleos-portal\):not\(#_pos\)\{[^}]*?)overflow-x:\s*hidden/g, "$1overflow-x:clip");
    if (list.length) { /* scripts that look up an animation by name */
      var arx = new RegExp("(animationName\\s*[!=]==?\\s*)([\"'])(" + list.join("|") + ")\\2", "g");
      window.__posAnimFix = function (t) { return t.replace(arx, "$1$2pos-$3$2"); };
    }
    var styleEl = document.createElement("style");
    styleEl.id = "peopleos-css";
    styleEl.textContent = scoped;
    document.head.appendChild(styleEl);

    /* markup */
    var scripts = [];
    doc.body.querySelectorAll("script").forEach(function (sc) { scripts.push(sc.textContent); sc.remove(); });
    doc.body.querySelectorAll("noscript").forEach(function (n) { n.remove(); });
    if (window.__posAnimFix) scripts = scripts.map(window.__posAnimFix);
    var bodyHtml = doc.body.innerHTML;

    /* global-name clash guard: if the website already uses a name, rename ours */
    var decl = {}, drx = /^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;
    scripts.forEach(function (t) { var d; while ((d = drx.exec(t))) decl[d[1]] = 1; });
    var clash = Object.keys(decl).filter(function (n) {
      try { return (0, eval)("typeof " + n) !== "undefined"; } catch (e) { return true; }
    });
    if (clash.length) {
      console.warn("PeopleOS: renamed names already used by the website:", clash);
      var crx = new RegExp("(^|[^\\w$.])(" + clash.join("|").replace(/\$/g, "\\$") + ")(?![\\w$])", "g");
      scripts = scripts.map(function (t) { return t.replace(crx, "$1$2__pos"); });
      bodyHtml = bodyHtml.replace(/(\son[a-z]+=")([^"]*)"/g, function (_, a, v) { return a + v.replace(crx, "$1$2__pos") + '"'; });
    }

    mount.style.minHeight = ""; mount.style.background = "";
    mount.innerHTML = bodyHtml;

    /* full-screen popups go to the end of the page, above the website header */
    var portal = document.createElement("div");
    portal.id = "peopleos-portal";
    document.body.appendChild(portal);
    ["vm"].forEach(function (id) { var el = document.getElementById(id); if (el) portal.appendChild(el); });

    function svgSizes(root) {
      (root.querySelectorAll ? root.querySelectorAll("svg") : []).forEach(function (sv) {
        if (sv.__posSz) return; sv.__posSz = 1;
        var w = sv.getAttribute("width"), h = sv.getAttribute("height");
        if (w) sv.style.setProperty("--pos-w", /^[\d.]+$/.test(w) ? w + "px" : w);
        if (h) sv.style.setProperty("--pos-h", /^[\d.]+$/.test(h) ? h + "px" : h);
      });
    }
    svgSizes(mount); svgSizes(portal);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function (list) { list.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.tagName && n.tagName.toLowerCase() === "svg") svgSizes(n.parentNode); else svgSizes(n); } }); }); });
      mo.observe(mount, { childList: true, subtree: true }); mo.observe(portal, { childList: true, subtree: true });
    }
    document.documentElement.classList.add("peopleos-host");
    hostFixes();
    if (/^(1|true|yes)$/i.test(mount.getAttribute("data-hide-floating") || "")) hideFloating();

    /* run the page scripts in order; "load" handlers run straight away (the page has already loaded) */
    var add = window.addEventListener, done = document.readyState === "complete";
    window.addEventListener = function (type, fn, opt) {
      if (done && type === "load") { setTimeout(function () { try { fn.call(window, new Event("load")); } catch (e) { console.error(e); } }, 0); return; }
      return add.call(window, type, fn, opt);
    };
    try {
      scripts.forEach(function (t) { var s = document.createElement("script"); s.textContent = t; mount.appendChild(s); });
    } finally { window.addEventListener = add; }

    /* finish: redraw once fonts are in, pass the CookieGate age flag, honour #links */
    function redraw() { try { window.dispatchEvent(new Event("resize")); if (typeof window.drawCords === "function") window.drawCords(); } catch (e) { } }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { requestAnimationFrame(redraw); });
    setTimeout(redraw, 600);
    function minor() {
      var v = false; try { v = !!(window.CookieGate && typeof window.CookieGate.isMinor === "function" && window.CookieGate.isMinor()); } catch (e) { }
      window.postMessage({ peopleos: "minor", minor: v }, "*");
    }
    minor(); document.addEventListener("cookiegate:consent", minor);
    if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t && mount.contains(t) && typeof window.posScrollToEl === "function") setTimeout(function () { window.posScrollToEl(t, 0); }, 300); }
    document.dispatchEvent(new CustomEvent("peopleos:ready"));
  }


  /* ── optional: hide the website's floating corner buttons (WhatsApp, chat) on this page only ── */
  function hideFloating() {
    var KEEP = /cookie|consent|gdpr|dpdp|cmplz|cookiegate|privacy|fraud|wpadminbar|peopleos/i;
    var KNOWN = 'a[href*="wa.me/"],a[href*="api.whatsapp.com"],a[href*="web.whatsapp.com"],.joinchat,#ht-ctc-chat,.ht-ctc,.wa__btn_popup,.wa__popup_chat_box,.qlwapp,' +
      '.wh-widget-send-button-wrapper,[class*="whatsapp" i],[id*="whatsapp" i],#tawk-bubble-container,#tidio-chat,#hubspot-messages-iframe-container,#fc_frame,' +
      '#zsiq_float,.zsiq_floatmain,.zsiq_flt_rel,#crisp-chatbox,#chat-widget-container,.intercom-lightweight-app,#intercom-container,#botpress-webchat,.bpFab,' +
      '#chatway_widget_app,iframe[title*="chat" i],iframe[src*="chat"],[class*="chatbot" i],[id*="chatbot" i]';
    function label(el) { return (el.id || "") + " " + (typeof el.className === "string" ? el.className : "") + " " + (el.getAttribute("aria-label") || ""); }
    function fixedRoot(el) { /* climb to the fixed container that holds this element */
      var best = null;
      while (el && el !== document.body && el !== document.documentElement) {
        if (el.id === "peopleos-app" || el.id === "peopleos-portal") return null;
        var p = getComputedStyle(el).position;
        if (p === "fixed" || p === "sticky") best = el;
        el = el.parentElement;
      }
      return best;
    }
    function okToHide(el) {
      if (!el || el.__posHidden || KEEP.test(label(el))) return false;
      var r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
      if (r.width > Math.min(520, W * 0.9) || r.height > H * 0.9) return false;      /* full-width bars (cookie, fraud alert) stay */
      if (r.bottom < H - 260) return false;                                          /* only the bottom area */
      var txt = (el.textContent || "").slice(0, 400);
      if (KEEP.test(txt)) return false;
      return true;
    }
    function hide(el) { el.__posHidden = true; el.style.setProperty("display", "none", "important"); }
    function sweep() {
      try {
        document.querySelectorAll(KNOWN).forEach(function (n) { var f = fixedRoot(n); if (f && okToHide(f)) hide(f); });
        var W = window.innerWidth, H = window.innerHeight;
        for (var round = 0; round < 6; round++) {
          var found = false;
          [[24, 24], [60, 40], [W - 24, 24], [W - 60, 40], [W - 160, 90], [W - 100, 140]].forEach(function (pt) {
            var el = document.elementFromPoint(pt[0], H - pt[1]); var f = fixedRoot(el);
            if (f && okToHide(f)) { hide(f); found = true; }
          });
          if (!found) break;
        }
      } catch (e) { }
    }
    var st = document.createElement("style");
    st.textContent = "html.peopleos-host .joinchat,html.peopleos-host #ht-ctc-chat,html.peopleos-host .qlwapp,html.peopleos-host .wa__btn_popup{display:none!important}";
    document.head.appendChild(st);
    sweep(); [500, 1500, 3000, 6000, 10000, 20000, 40000].forEach(function (t) { setTimeout(sweep, t); });
    window.addEventListener("resize", sweep, { passive: true });
  }

  /* ── website header on this page: solid background, never covering PeopleOS ── */
  function hostFixes() {
    var st = document.createElement("style");
    st.textContent = "html.peopleos-host .elementor-sticky--active{background-color:#fff!important;box-shadow:0 2px 14px rgba(10,25,49,.08)}";
    document.head.appendChild(st);

    function topBar() { /* the website's fixed/sticky element at the top of the screen */
      var found = null;
      [0.5, 0.12, 0.88].forEach(function (f) {
        var el = document.elementFromPoint(window.innerWidth * f, 3);
        while (el && el !== document.body && el !== document.documentElement) {
          if (el.id === "peopleos-app" || el.id === "peopleos-portal" || el.id === "wpadminbar") break;
          var cs = getComputedStyle(el);
          if (cs.position === "fixed" || cs.position === "sticky" || cs.position === "absolute") {
            var r = el.getBoundingClientRect();
            if (r.top <= 4 && r.height > 20 && r.height < 240 && r.width > window.innerWidth * 0.6) { found = el; }
            break;
          }
          el = el.parentElement;
        }
      });
      return found;
    }
    function solid(el) { /* a see-through header over PeopleOS gets a white background */
      if (!el || el.__posSolid) return;
      var bg = getComputedStyle(el).backgroundColor;
      if (bg === "transparent" || /rgba\(.*,\s*0\)$/.test(bg)) { el.style.setProperty("background-color", "#fff", "important"); }
      el.__posSolid = true;
    }
    function overlap() { /* header laid over the page: push PeopleOS below it */
      if (window.pageYOffset > 5) return;
      mount.style.marginTop = "";
      var h = topBar(); if (!h) return;
      solid(h);
      var cs = getComputedStyle(h); if (cs.position === "sticky") return;
      var ov = Math.round(h.getBoundingClientRect().bottom - mount.getBoundingClientRect().top);
      if (ov > 0 && ov < 240) mount.style.marginTop = ov + "px";
    }
    overlap();
    var w = window.innerWidth, ticking = false;
    window.addEventListener("resize", function () { if (window.innerWidth !== w) { w = window.innerWidth; overlap(); } }, { passive: true });
    window.addEventListener("scroll", function () {
      if (ticking) return; ticking = true;
      requestAnimationFrame(function () { ticking = false; solid(topBar()); if (window.pageYOffset <= 5) overlap(); });
    }, { passive: true });
  }
})();
