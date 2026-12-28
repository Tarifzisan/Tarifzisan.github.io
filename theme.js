(function () {
  "use strict";
  var KEY = "theme";
  var root = document.documentElement;
  var META = { green: "#070b0a", indigo: "#0b1424" };

  function saved() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function save(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { /* storage blocked: ignore */ }
  }
  // "light" is what earlier visits stored for the old white theme: show them indigo instead
  function normalize(v) { return v === "indigo" || v === "light" ? "indigo" : "green"; }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", META[theme]);
    var btn = document.getElementById("theme-toggle");
    if (btn) btn.setAttribute("aria-label", theme === "indigo" ? "Switch to green theme" : "Switch to indigo theme");
  }

  apply(normalize(saved()));

  document.addEventListener("DOMContentLoaded", function () {
    apply(root.getAttribute("data-theme") || "green");
    var btn = document.getElementById("theme-toggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "indigo" ? "green" : "indigo";
      apply(next);
      save(next);
    });
  });
})();
