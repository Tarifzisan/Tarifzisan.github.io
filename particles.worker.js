/* Hero portrait particle simulation. Runs in a Web Worker and paints into an OffscreenCanvas,
   so the animation never blocks the page's main thread. */
"use strict";

var canvas = null, ctx = null;
var map = null, P = null;
var W = 0, H = 0, dpr = 1;
var coarse = false, reduce = false;
var pal = ["#0a7d4a", "#00c46a", "#00ff88", "#e2fff1"];     // dark -> light, replaced by the page
var modeOn = true, active = true, running = false, raf = 0;
var inside = false, activeUntil = 0;
var pointer = { x: -9999, y: -9999 };

var nextFrame = typeof self.requestAnimationFrame === "function"
  ? function (cb) { return self.requestAnimationFrame(cb); }
  : function (cb) { return setTimeout(function () { cb(performance.now()); }, 16); };
var cancelFrame = typeof self.cancelAnimationFrame === "function"
  ? function (id) { self.cancelAnimationFrame(id); }
  : function (id) { clearTimeout(id); };

// small seeded generator: the portrait is the same every visit
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadMap(url) {
  return fetch(url)
    .then(function (r) { if (!r.ok) throw new Error("map " + r.status); return r.blob(); })
    .then(function (b) { return createImageBitmap(b); })
    .then(function (bmp) {
      var c = new OffscreenCanvas(bmp.width, bmp.height);
      var cx = c.getContext("2d", { willReadFrequently: true });
      cx.drawImage(bmp, 0, 0);
      map = { data: cx.getImageData(0, 0, bmp.width, bmp.height).data, w: bmp.width, h: bmp.height };
    });
}

function size(w, h, ratio) {
  W = Math.max(1, w); H = Math.max(1, h); dpr = ratio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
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
      var y = Math.floor(i / map.w) / map.h;                       // extra dots on the head so the face reads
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
  for (i = 0; i < m; i++) order[fill[bucket[i]]++] = i;            // draw order grouped by colour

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
}

// start away from home so the portrait assembles when it appears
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
    if (d2 < R2 && d2 > 0.01) {                                    // push away from the cursor
      var dd = Math.sqrt(d2), f = (1 - dd / R) * 2.6;
      P.vx[i] += (dx / dd) * f; P.vy[i] += (dy / dd) * f;
    }
    P.vx[i] += (tx - P.x[i]) * 0.045;                              // spring back to home
    P.vy[i] += (ty - P.y[i]) * 0.045;
    P.vx[i] *= 0.84; P.vy[i] *= 0.84;
    P.x[i] += P.vx[i]; P.y[i] += P.vy[i];
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  for (var b = 0; b < 4; b++) {
    ctx.fillStyle = pal[b];
    for (var j = P.starts[b]; j < P.starts[b + 1]; j++) {
      var i = P.order[j];
      ctx.fillRect(P.x[i], P.y[i], P.size[i], P.size[i]);
    }
  }
}

function report() { postMessage({ type: "state", running: running }); }

function frame(t) {
  raf = 0;
  if (!running) return;
  step(t); draw();
  // settled and nobody is interacting: keep the last frame on screen and stop working
  if (t > activeUntil && !inside) { running = false; report(); return; }
  raf = nextFrame(frame);
}

function update() {
  var should = modeOn && active && !reduce && P && (inside || performance.now() < activeUntil);
  if (should && !running) { running = true; report(); raf = nextFrame(frame); }
  if (!should && running) { running = false; if (raf) cancelFrame(raf); raf = 0; report(); }
}

function wake(ms) {
  activeUntil = Math.max(activeUntil, performance.now() + ms);
  update();
}

onmessage = function (e) {
  var m = e.data;
  switch (m.type) {
    case "init":
      canvas = m.canvas; ctx = canvas.getContext("2d");
      coarse = m.coarse; reduce = m.reduce; pal = m.palette; active = m.active; modeOn = true;
      size(m.w, m.h, m.dpr);
      loadMap(m.mapUrl).then(function () {
        build(reduce);
        postMessage({ type: "ready", count: P.n });
        if (reduce) draw(); else if (modeOn) wake(3800);          // long enough for the dots to fly in and settle
        else draw();
      }).catch(function () { postMessage({ type: "error" }); });
      break;
    case "resize":
      if (!ctx) break;
      size(m.w, m.h, m.dpr);
      if (map) { build(true); if (!running) draw(); }
      break;
    case "pointer": pointer.x = m.x; pointer.y = m.y; break;
    case "inside":
      inside = m.on;
      if (!inside) { pointer.x = pointer.y = -9999; wake(1800); } else update();   // let the dots drift back before stopping
      break;
    case "palette": pal = m.colors; if (P && !running) draw(); break;
    case "active": active = m.on; if (active) wake(2500); else update(); break;
    case "mode": modeOn = m.on; if (modeOn) wake(1500); else update(); break;
  }
};
