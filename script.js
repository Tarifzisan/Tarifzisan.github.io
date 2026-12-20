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
