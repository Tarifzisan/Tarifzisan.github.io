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
