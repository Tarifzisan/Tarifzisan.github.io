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
