(function () {
  "use strict";

  // Email: assembled at runtime so simple scrapers cannot read it from the HTML
  var mail = document.getElementById("email-link");
  if (mail) {
    var addr = mail.dataset.u + "@" + mail.dataset.d;
    mail.href = "mailto:" + addr;
    mail.textContent = addr;
  }

  // Contact form: send via fetch so the visitor stays on the page
  var form = document.getElementById("contact-form");
  var status = document.getElementById("form-status");
  if (!form || !status) return;

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = form.querySelector("button[type=submit]");
    var label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Sending...";
    status.className = "form-status";
    status.textContent = "";

    fetch(form.action, {
      method: "POST",
      body: new FormData(form),
      headers: { Accept: "application/json" }
    })
      .then(function (res) {
        if (!res.ok) throw new Error("bad response");
        form.reset();
        status.classList.add("ok");
        status.textContent = "> message sent. Thanks, I will reply soon.";
      })
      .catch(function () {
        status.classList.add("err");
        status.textContent = "> failed to send. Please email me directly instead.";
      })
      .finally(function () {
        btn.disabled = false;
        btn.textContent = label;
      });
  });
})();

// CTF filter + writeup search
(function () {
  "use strict";

  // ---- CTF achievements filter ----
  var buttons = document.querySelectorAll(".filter-btn");
  var items = document.querySelectorAll(".timeline-achievement");

  function matches(item, filter) {
    var rank = parseInt(item.dataset.rank, 10) || 0;
    if (filter === "all") return true;
    if (filter === "top100") return rank > 0 && rank <= 100;
    return item.dataset.kind === filter;
  }

  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var filter = btn.dataset.filter;
      buttons.forEach(function (b) {
        var on = b === btn;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      items.forEach(function (item) {
        item.hidden = !matches(item, filter);
      });
    });
  });

  // ---- Writeups search ----
  var input = document.getElementById("writeup-search");
  var count = document.getElementById("writeup-count");
  var empty = document.getElementById("writeup-empty");
  var section = document.getElementById("writeups");
  if (!input || !section) return;
  var cards = section.querySelectorAll(".card");

  function update() {
    var q = input.value.trim().toLowerCase();
    var shown = 0;
    cards.forEach(function (card) {
      var hit = !q || card.textContent.toLowerCase().indexOf(q) !== -1;
      card.hidden = !hit;
      if (hit) shown++;
    });
    if (empty) empty.hidden = shown !== 0;
    if (count) count.textContent = q ? shown + " / " + cards.length : "";
  }
  input.addEventListener("input", update);
})();

// Gallery lightbox
(function () {
  "use strict";

  var links = Array.prototype.slice.call(document.querySelectorAll(".gallery-link"));
  if (!links.length) return;

  var current = -1;
  var opener = null;

  // Build the dialog once; it stays hidden until a photo is opened
  var box = document.createElement("div");
  box.className = "lightbox";
  box.hidden = true;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Photo viewer");
  box.innerHTML =
    '<button type="button" class="lb-btn lb-close" aria-label="Close">&times;</button>' +
    '<button type="button" class="lb-btn lb-prev" aria-label="Previous photo">&#8249;</button>' +
    '<figure class="lb-figure"><img class="lb-img" alt="">' +
    '<figcaption class="lb-caption"><span class="lb-text"></span> <span class="lb-count"></span></figcaption></figure>' +
    '<button type="button" class="lb-btn lb-next" aria-label="Next photo">&#8250;</button>';
  document.body.appendChild(box);

  var img = box.querySelector(".lb-img");
  var text = box.querySelector(".lb-text");
  var count = box.querySelector(".lb-count");
  var closeBtn = box.querySelector(".lb-close");
  var prevBtn = box.querySelector(".lb-prev");
  var nextBtn = box.querySelector(".lb-next");

  function altOf(i) {
    var im = links[i].querySelector("img");
    return im ? im.getAttribute("alt") || "" : "";
  }

  function captionOf(i) {
    return links[i].getAttribute("data-caption") || altOf(i);
  }

  function show(i) {
    current = (i + links.length) % links.length;
    img.src = links[current].getAttribute("href");
    img.alt = altOf(current);
    text.textContent = captionOf(current);
    count.textContent = (current + 1) + " / " + links.length;
    // warm the cache for the neighbours so next/prev feel instant
    [current - 1, current + 1].forEach(function (n) {
      var pre = new Image();
      pre.src = links[(n + links.length) % links.length].getAttribute("href");
    });
  }

  function open(i, trigger) {
    opener = trigger || null;
    show(i);
    box.hidden = false;
    document.documentElement.classList.add("lb-open");
    closeBtn.focus();
  }

  function close() {
    box.hidden = true;
    document.documentElement.classList.remove("lb-open");
    img.removeAttribute("src");
    if (opener) opener.focus();
  }

  links.forEach(function (a, i) {
    a.addEventListener("click", function (e) {
      // let ctrl/cmd/middle-click open the file normally in a new tab
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;
      e.preventDefault();
      open(i, a);
    });
  });

  closeBtn.addEventListener("click", close);
  prevBtn.addEventListener("click", function () { show(current - 1); });
  nextBtn.addEventListener("click", function () { show(current + 1); });

  // click on the dark backdrop (not on the photo or buttons) closes
  box.addEventListener("click", function (e) {
    if (e.target === box || e.target.classList.contains("lb-figure")) close();
  });

  document.addEventListener("keydown", function (e) {
    if (box.hidden) return;
    if (e.key === "Escape") { close(); }
    else if (e.key === "ArrowLeft") { show(current - 1); }
    else if (e.key === "ArrowRight") { show(current + 1); }
    else if (e.key === "Tab") {
      // keep keyboard focus inside the dialog
      var f = [closeBtn, prevBtn, nextBtn];
      var idx = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(idx + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });

  // swipe on touch screens
  var startX = null;
  box.addEventListener("touchstart", function (e) {
    startX = e.changedTouches[0].clientX;
  }, { passive: true });
  box.addEventListener("touchend", function (e) {
    if (startX === null) return;
    var dx = e.changedTouches[0].clientX - startX;
    startX = null;
    if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
  }, { passive: true });
})();

// Mobile navigation menu
(function () {
  "use strict";

  var nav = document.querySelector("nav");
  var btn = document.getElementById("nav-menu");
  var list = document.getElementById("nav-links");
  if (!nav || !btn || !list) return;

  var wide = window.matchMedia("(min-width: 1161px)");

  function setOpen(open, returnFocus) {
    nav.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (!open && returnFocus) btn.focus();
  }

  btn.addEventListener("click", function () {
    setOpen(!nav.classList.contains("open"));
  });

  // picking a link, pressing Esc, tapping outside, or growing the window closes the menu
  list.addEventListener("click", function (e) {
    if (e.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && nav.classList.contains("open")) setOpen(false, true);
  });
  document.addEventListener("click", function (e) {
    if (nav.classList.contains("open") && !nav.contains(e.target)) setOpen(false);
  });
  var onResize = function () { if (wide.matches) setOpen(false); };
  if (wide.addEventListener) wide.addEventListener("change", onResize);
  else wide.addListener(onResize);
})();

// Hero portrait: Photo <-> Particles
(function () {
  "use strict";

  var wrap = document.querySelector(".hero-photo-wrap");
  if (!wrap) return;
  var canvas = wrap.querySelector(".hero-particles");
  var buttons = wrap.querySelectorAll(".view-toggle button");
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var COLORS = ["#2f2dd8", "#615fff", "#9a99ff", "#e8e8ff"];   // dark -> light

  var map = null, P = null;
  var W = 0, H = 0, dpr = 1;
  var mode = "photo", running = false, raf = 0, onscreen = true;
  var pointer = { x: -9999, y: -9999 };

  // small seeded generator: the portrait is the same every visit
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function loadMap(done, fail) {
    if (map) { done(); return; }
    var im = new Image();
    im.onload = function () {
      var c = document.createElement("canvas");
      c.width = im.naturalWidth; c.height = im.naturalHeight;
      var cx = c.getContext("2d", { willReadFrequently: true });
      cx.drawImage(im, 0, 0);
      map = { data: cx.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
      done();
    };
    im.onerror = fail;
    im.src = canvas.getAttribute("data-map");
  }

  function size() {
    var r = wrap.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function build(settled) {
    var rand = rng(20260101);
    var target = (coarse || W < 300) ? 4800 : 10000;
    var sx = W / map.w, sy = H / map.h, d = map.data, n = map.w * map.h;
    var weights = new Float32Array(n), sum = 0, i, w;

    // bright areas (face, shirt, highlights) get more dots than the dark suit
    for (i = 0; i < n; i++) {
      if (d[i * 4 + 3] > 128) {
        w = 0.10 + 0.90 * Math.pow(d[i * 4] / 255, 1.15);
        // spend extra dots on the head so the face reads clearly
        var y = Math.floor(i / map.w) / map.h;
        w *= y < 0.28 ? 2.8 : (y < 0.42 ? 1 + 1.8 * (0.42 - y) / 0.14 : 1);
        weights[i] = w; sum += w;
      }
    }
    var k = target / sum, xs = [], ys = [], ls = [];
    for (i = 0; i < n; i++) {
      w = weights[i];
      if (w && rand() < Math.min(1, w * k)) {
        xs.push(((i % map.w) + rand()) * sx);
        ys.push((Math.floor(i / map.w) + rand()) * sy);
        ls.push(d[i * 4] / 255);
      }
    }

    var m = xs.length, counts = [0, 0, 0, 0], bucket = new Uint8Array(m), order = new Uint32Array(m);
    for (i = 0; i < m; i++) {
      bucket[i] = ls[i] < 0.3 ? 0 : ls[i] < 0.55 ? 1 : ls[i] < 0.8 ? 2 : 3;
      counts[bucket[i]]++;
    }
    var starts = [0, counts[0], counts[0] + counts[1], counts[0] + counts[1] + counts[2], m], fill = starts.slice();
    for (i = 0; i < m; i++) order[fill[bucket[i]]++] = i;      // draw order grouped by colour

    P = {
      n: m, order: order, starts: starts,
      hx: new Float32Array(xs), hy: new Float32Array(ys),
      x: new Float32Array(m), y: new Float32Array(m),
      vx: new Float32Array(m), vy: new Float32Array(m),
      ph: new Float32Array(m), size: new Float32Array(m)
    };
    for (i = 0; i < m; i++) {
      P.ph[i] = rand() * 6.283;
      P.size[i] = (0.75 + ls[i] * 0.85) * (W / 380);
    }
    if (settled) { P.x.set(P.hx); P.y.set(P.hy); } else { scatter(); }
    canvas.setAttribute("data-count", String(m));
  }

  // start away from home so the portrait assembles when switching on
  function scatter() {
    var rand = rng(7), far = Math.max(W, H) * 0.6;
    for (var i = 0; i < P.n; i++) {
      var a = rand() * 6.283, dist = (0.25 + rand()) * far;
      P.x[i] = P.hx[i] + Math.cos(a) * dist;
      P.y[i] = P.hy[i] + Math.sin(a) * dist;
      P.vx[i] = 0; P.vy[i] = 0;
    }
  }

  function step(t) {
    var R = 62, R2 = R * R;
    for (var i = 0; i < P.n; i++) {
      var tx = P.hx[i] + Math.sin(t * 0.0012 + P.ph[i]) * 0.7;
      var ty = P.hy[i] + Math.cos(t * 0.0010 + P.ph[i] * 1.3) * 0.7;
      var dx = P.x[i] - pointer.x, dy = P.y[i] - pointer.y, d2 = dx * dx + dy * dy;
      if (d2 < R2 && d2 > 0.01) {                       // push away from the cursor
        var dd = Math.sqrt(d2), f = (1 - dd / R) * 2.6;
        P.vx[i] += (dx / dd) * f; P.vy[i] += (dy / dd) * f;
      }
      P.vx[i] += (tx - P.x[i]) * 0.045;                 // spring back to home
      P.vy[i] += (ty - P.y[i]) * 0.045;
      P.vx[i] *= 0.84; P.vy[i] *= 0.84;
      P.x[i] += P.vx[i]; P.y[i] += P.vy[i];
    }
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    for (var b = 0; b < 4; b++) {
      ctx.fillStyle = COLORS[b];
      for (var j = P.starts[b]; j < P.starts[b + 1]; j++) {
        var i = P.order[j];
        ctx.fillRect(P.x[i], P.y[i], P.size[i], P.size[i]);
      }
    }
  }

  function frame(t) {
    raf = 0;
    if (!running) return;
    step(t); draw();
    raf = requestAnimationFrame(frame);
  }

  function update() {
    var should = mode === "particles" && onscreen && !document.hidden && !reduce && P;
    if (should && !running) { running = true; raf = requestAnimationFrame(frame); }
    if (!should && running) { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
  }

  function setMode(next) {
    mode = next;
    buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.view === next ? "true" : "false"); });
    if (next === "photo") {
      wrap.classList.remove("is-particles");
      update();
      return;
    }
    wrap.classList.add("is-particles");
    loadMap(function () {
      if (mode !== "particles") return;
      size();
      build(reduce);
      if (reduce) draw();          // no motion: show the finished portrait once
      update();
    }, function () { setMode("photo"); });
  }

  buttons.forEach(function (b) {
    b.addEventListener("click", function () { setMode(b.dataset.view); });
  });

  wrap.addEventListener("pointermove", function (e) {
    var r = wrap.getBoundingClientRect();
    pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top;
  });
  ["pointerleave", "pointercancel"].forEach(function (ev) {
    wrap.addEventListener(ev, function () { pointer.x = pointer.y = -9999; });
  });

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) { onscreen = entries[0].isIntersecting; update(); }).observe(wrap);
  }
  document.addEventListener("visibilitychange", update);

  if ("ResizeObserver" in window) {
    var lastW = 0;
    new ResizeObserver(function () {
      var w = Math.round(wrap.getBoundingClientRect().width);
      if (mode !== "particles" || !map || Math.abs(w - lastW) < 2) { lastW = w; return; }
      lastW = w; size(); build(true); if (reduce || !running) draw();
    }).observe(wrap);
  }
})();
