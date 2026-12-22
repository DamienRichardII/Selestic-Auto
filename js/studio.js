/* Simulateur Studio Selestic — rendu photo plein cadre, multi-zones.
   Les zones, options et images viennent de media/simulateur/studio/manifest.json (v2).
   Seules les options qui ont une vraie image sont proposées.
   Les coutures (sièges) sont recolorées en direct sur l'image (fils rouges du rendu). */
(function () {
  "use strict";
  var st = document.getElementById("st");
  if (!st) return;
  var cv = document.getElementById("st-cv"), ctx = cv.getContext("2d");
  var cardsEl = document.getElementById("st-cards"), tabsEl = document.getElementById("st-tabs");
  var sumEl = document.getElementById("st-sum"), devisEl = document.getElementById("st-devis"), loadEl = document.getElementById("st-load");
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var small = window.matchMedia && matchMedia("(max-width: 900px)").matches;

  var THREADS = [
    { id: "rouge", label: "Rouge", hex: "#c8202c" }, { id: "orange", label: "Orange", hex: "#e0701c" },
    { id: "jaune", label: "Jaune", hex: "#e8c21a" }, { id: "dore", label: "Doré", hex: "#c9a24b" },
    { id: "blanc", label: "Blanc", hex: "#ecebe6" }, { id: "argent", label: "Argent", hex: "#b9bcc0" },
    { id: "noir", label: "Noir", hex: "#202021" }, { id: "bleu", label: "Bleu", hex: "#2a63c8" },
    { id: "turquoise", label: "Turquoise", hex: "#20b0c4" }, { id: "vert", label: "Vert Selestic", hex: "#15805a" },
    { id: "violet", label: "Violet", hex: "#7a3fb5" }, { id: "rose", label: "Rose", hex: "#e0508c" }
  ];
  var M = null, Z = {}, zs = {}, zone = null;
  var thread = "rouge";
  var imgCache = {}, layers = {}, shown = null, token = 0;

  function $e(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function by(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function loadImg(url) {
    return imgCache[url] || (imgCache[url] = new Promise(function (res, rej) { var i = new Image(); i.decoding = "async"; i.onload = function () { res(i); }; i.onerror = rej; i.src = url; }));
  }

  /* ---------- calque : image + masque des coutures rouges ---------- */
  function buildLayer(img, wantThread, exclude) {
    var c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
    var L = { cv: c, orig: null, idx: null, w: null, sc: null, thread: !!wantThread };
    if (!wantThread) return L;
    var W = c.width, H = c.height, d = x.getImageData(0, 0, W, H);
    L.orig = d;
    var data = d.data, idx = [], ww = [], sc = [], ex = exclude || [];
    for (var p = 0, n = W * H; p < n; p++) {
      var r = data[p * 4], g = data[p * 4 + 1], b = data[p * 4 + 2];
      var mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      if (mx < 56) continue;
      var s = (mx - mn) / mx; if (s < 0.4) continue;
      if (mx !== r) continue;
      var h = ((g - b) / (mx - mn)) * 60; if (h < 0) h += 360;
      var hd = h > 180 ? 360 - h : h; if (hd > 32) continue;
      var hw = hd <= 18 ? 1 : 1 - (hd - 18) / 14;
      var v = mx / 255;
      var w = Math.min(1, (s - 0.4) / 0.25) * Math.min(1, (v - 0.22) / 0.18) * hw;
      if (w < 0.02) continue;
      var px = p % W, py = (p / W) | 0, skip = false;
      for (var e = 0; e < ex.length; e++) { var R = ex[e]; if (px > R[0] * W && px < R[2] * W && py > R[1] * H && py < R[3] * H) { skip = true; break; } }
      if (skip) continue;
      idx.push(p); ww.push(w); sc.push(Math.min(1.35, v / 0.78));
    }
    L.idx = new Uint32Array(idx); L.w = new Float32Array(ww); L.sc = new Float32Array(sc);
    return L;
  }
  var work = document.createElement("canvas");
  function paint(L, threadHex) {
    work.width = L.cv.width; work.height = L.cv.height;
    var wx = work.getContext("2d");
    if (!L.orig || !L.thread || threadHex == null) { wx.drawImage(L.cv, 0, 0); return work; }
    var out = new ImageData(new Uint8ClampedArray(L.orig.data), L.orig.width, L.orig.height), o = out.data, t = hexRgb(threadHex);
    for (var i = 0; i < L.idx.length; i++) {
      var q = L.idx[i] * 4, w = L.w[i], k = L.sc[i];
      o[q] = o[q] + (Math.min(255, t[0] * k) - o[q]) * w;
      o[q + 1] = o[q + 1] + (Math.min(255, t[1] * k) - o[q + 1]) * w;
      o[q + 2] = o[q + 2] + (Math.min(255, t[2] * k) - o[q + 2]) * w;
    }
    wx.putImageData(out, 0, 0);
    return work;
  }

  /* ---------- affichage ---------- */
  function fit() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  }
  function focusX() { return zone && zone.focus != null ? zone.focus : 0.6; }
  function draw(src, alpha) {
    fit();
    var cw = cv.width, ch = cv.height, iw = src.width, ih = src.height;
    var s = Math.max(cw / iw, ch / ih), dw = iw * s, dh = ih * s;
    var dx = (cw - dw) * (small ? 0.5 : focusX()), dy = (ch - dh) * 0.5;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.drawImage(src, dx, dy, dw, dh);
    ctx.globalAlpha = 1;
  }
  function snapshot(src) { var c = document.createElement("canvas"); c.width = src.width; c.height = src.height; c.getContext("2d").drawImage(src, 0, 0); return c; }
  function show(src, fade) {
    var next = snapshot(src);
    if (!fade || reduce || !shown) { shown = next; token++; ctx.clearRect(0, 0, cv.width, cv.height); draw(shown); return; }
    var prev = shown, t0 = performance.now(), my = ++token;
    (function step(now) {
      if (my !== token) return;
      var t = Math.min(1, (now - t0) / 360);
      draw(prev); draw(next, t);
      if (t < 1) requestAnimationFrame(step); else shown = next;
    })(t0);
  }
  var rz; window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { small = matchMedia("(max-width: 900px)").matches; if (shown) draw(shown); }, 80); });

  /* ---------- rendu courant ---------- */
  function entry() { var s = zs[zone.id]; return zone.variants[s.key]; }
  function layerFor(e) {
    var url = small && e.small ? e.small : e.image;
    return loadImg(url).then(function (img) {
      return layers[url] || (layers[url] = buildLayer(img, e.thread, zone.thread && zone.thread.exclude));
    });
  }
  function render(fade) {
    var z = zone, e = entry(), my = ++renderTok;
    return layerFor(e).then(function (L) {
      if (my !== renderTok || z !== zone) return;
      show(paint(L, e.thread ? by(THREADS, thread).hex : null), fade);
      cv.setAttribute("aria-label", z.label + " : " + labelOf(z));
    });
  }
  var renderTok = 0;

  /* ---------- libellés ---------- */
  function optLabel(z, dimIdx, id) { var o = by(z.dims[dimIdx].options, id); return o ? o.label : id; }
  function labelOf(z) {
    var parts = zs[z.id].key.split("|");
    if (z.dims.length === 1) return optLabel(z, 0, parts[0]);
    return optLabel(z, 0, parts[0]) + " " + optLabel(z, 1, parts[1]).toLowerCase() + ", " + optLabel(z, 2, parts[2]).toLowerCase();
  }

  /* ---------- interface ---------- */
  function renderZones() {
    tabsEl.innerHTML = "";
    M.zones.forEach(function (z) {
      var b = $e("button", "", esc(z.label)); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", z === zone ? "true" : "false");
      b.addEventListener("click", function () { if (z !== zone) setZone(z); });
      b.addEventListener("mouseenter", function () { prefetch(z); });
      tabsEl.appendChild(b);
    });
  }
  function prefetch(z) { var e = z.variants[zs[z.id].key]; loadImg(small && e.small ? e.small : e.image).catch(function () {}); }
  function hasThread() { return !!(zone.thread && entry().thread); }
  function subTabs() {
    var t = zone.dims.length > 1 ? zone.dims.map(function (d) { return [d.id, d.label]; }) : [];
    if (zone.thread) t.push(["stitch", "Coutures"]);
    return t;
  }
  function card(label, sub, thumb, pressed, onClick) {
    var css = thumb && /^#/.test(thumb) ? "background:" + thumb : thumb ? "background-image:url(" + thumb + ")" : "background:#2a2624";
    var b = $e("button", "st-card", '<i style="' + css + '"></i><div><b>' + esc(label) + "</b>" + (sub ? "<span>" + esc(sub) + "</span>" : "") + "</div>");
    b.type = "button"; b.setAttribute("aria-pressed", pressed ? "true" : "false"); b.addEventListener("click", onClick); return b;
  }
  function swatches(list, activeId, onPick, disabled) {
    var g = $e("div", "st-sws");
    list.forEach(function (c) {
      var b = $e("button", "st-sw"); b.type = "button"; b.style.background = c.hex; b.title = c.label; b.setAttribute("aria-label", c.label);
      b.setAttribute("aria-pressed", c.id === activeId ? "true" : "false");
      if (disabled) { b.disabled = true; b.style.opacity = ".35"; b.style.cursor = "not-allowed"; }
      b.addEventListener("click", function () { onPick(c.id); }); g.appendChild(b);
    });
    return g;
  }
  function renderCards() {
    var s = zs[zone.id], parts = s.key.split("|");
    cardsEl.innerHTML = "";
    var subs = subTabs();
    var head = zone.dims.length === 1 ? zone.dims[0].label : (s.sub === "stitch" ? "Finition" : by(zone.dims, s.sub).label);
    cardsEl.appendChild($e("h2", "st-h", "<small>" + esc(head) + "</small>" + esc(zone.label)));
    if (subs.length) {
      var row = $e("div", "st-sub"); row.setAttribute("role", "tablist");
      subs.forEach(function (d) {
        var b = $e("button", "", esc(d[1])); b.type = "button"; b.setAttribute("aria-selected", s.sub === d[0] ? "true" : "false");
        b.addEventListener("click", function () { s.sub = d[0]; renderCards(); });
        row.appendChild(b);
      });
      cardsEl.appendChild(row);
    }
    if (s.sub === "stitch") {
      var ok = hasThread();
      cardsEl.appendChild($e("p", "st-p", "La couleur du fil de surpiqûre."));
      cardsEl.appendChild($e("p", "st-cur", ok ? "Fil " + by(THREADS, thread).label.toLowerCase() : "Couleur de fil intégrée à cette variante"));
      cardsEl.appendChild(swatches(THREADS, thread, function (id) { thread = id; update(false); }, !ok));
      return;
    }
    var di = 0; zone.dims.forEach(function (d, i) { if (d.id === s.sub) di = i; });
    var dim = zone.dims[di];
    if (zone.intro && zone.dims.length === 1) cardsEl.appendChild($e("p", "st-p", esc(zone.intro)));
    else if (dim.intro) cardsEl.appendChild($e("p", "st-p", esc(dim.intro)));
    if (dim.kind === "swatches") {
      var cur = by(dim.options, parts[di]);
      cardsEl.appendChild($e("p", "st-cur", cur ? esc(cur.label) : ""));
      cardsEl.appendChild(swatches(dim.options, parts[di], function (id) { pick(di, id); }));
    } else {
      dim.options.forEach(function (o) {
        cardsEl.appendChild(card(o.label, o.short || "", o.thumb, o.id === parts[di], function () { pick(di, o.id); }));
      });
    }
  }
  function modified(z) { return zs[z.id].key !== z.base; }
  // détail complet d’une zone pour le devis : chaque réglage nommé, base ou modifié
  function detailOf(z) {
    var parts = zs[z.id].key.split("|"), e = z.variants[zs[z.id].key], out = [];
    z.dims.forEach(function (d, i) { out.push(d.label + " : " + optLabel(z, i, parts[i])); });
    if (z.thread && e.thread && thread !== "rouge") out.push("Fil de coutures : " + by(THREADS, thread).label.toLowerCase());
    return z.label + " — " + out.join(" · ") + (modified(z) ? " (modifié)" : " (configuration de base)");
  }
  function renderSummary() {
    var items = [], lines = [];
    M.zones.forEach(function (z) {
      var mod = modified(z) || (z.thread && z.variants[zs[z.id].key].thread && thread !== "rouge");
      if (mod) items.push(z.label + " : " + labelOf(z));
      lines.push(detailOf(z));
    });
    if (!items.length) items.push("Configuration de base");
    sumEl.innerHTML = items.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    var id = "STU-" + Date.now().toString(36).toUpperCase().slice(-6);
    devisEl.href = "devis.html?sim=" + encodeURIComponent(JSON.stringify({ v: 3, id: id, lines: lines }));
  }
  function update(fade) { renderSummary(); if (zs[zone.id].sub === "stitch") renderCards(); render(fade !== false); }

  /* choisit la variante disponible la plus proche quand on change une dimension */
  function pick(di, val) {
    var s = zs[zone.id], keys = Object.keys(zone.variants), cur = s.key.split("|");
    var cands = keys.filter(function (k) { return k.split("|")[di] === val; });
    if (!cands.length) return;
    var best = cands[0], bs = -1;
    cands.forEach(function (k) { var pr = k.split("|"), sc = 0; for (var i = 0; i < pr.length; i++) if (pr[i] === cur[i]) sc++; if (sc > bs) { bs = sc; best = k; } });
    s.key = best; renderCards(); update(true);
  }
  function setZone(z) {
    zone = z; renderZones(); renderCards(); renderSummary(); render(true);
  }

  /* ---------- démarrage ---------- */
  fetch("media/simulateur/studio/manifest.json", { cache: "no-cache" }).then(function (r) { return r.json(); }).then(function (m) {
    M = m;
    M.zones.forEach(function (z) { Z[z.id] = z; zs[z.id] = { key: z.base, sub: z.dims.length > 1 ? z.dims[0].id : z.dims[0].id }; });
    zone = by(M.zones, (location.hash || "").slice(1)) || M.zones[0];
    renderZones(); renderCards(); renderSummary();
    return render(false);
  }).then(function () {
    st.classList.add("ready"); setTimeout(function () { if (loadEl) loadEl.hidden = true; }, 900);
    (window.requestIdleCallback || function (f) { setTimeout(f, 1500); })(function () { M.zones.forEach(prefetch); });
  }).catch(function () {
    loadEl.textContent = "Le rendu n’a pas pu être chargé. Rechargez la page.";
  });
})();
