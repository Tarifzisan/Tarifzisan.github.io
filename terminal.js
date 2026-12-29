/* "Talk to my terminal": an interactive shell for the portfolio.
   Every answer is read from the page itself (projects, skills, CTF results, certificates, profiles ...),
   so editing the page automatically updates what the terminal says. All output is built with
   textContent / DOM nodes, never innerHTML. */
(function () {
  "use strict";

  var host = document.querySelector("[data-shell]");
  if (!host) return;

  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var coarse = window.matchMedia("(pointer: coarse)").matches;
  var USER = "zisan", MACHINE = "mist";
  var history = [];                       // shared by the inline shell and the Ctrl K overlay

  // ------------------------------------------------------------------ reading the page
  function all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function clean(s) { return (s || "").replace(/\s+/g, " ").trim(); }
  function txt(el) { return el ? clean(el.textContent) : ""; }
  function slug(s) {
    return s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }
  function linksIn(el) {
    return all("a[href]", el).map(function (a) {
      return { text: clean(a.textContent).replace(/\s*[↗→↓]\s*$/, ""), href: a.getAttribute("href") };
    });
  }
  function withSlugs(items) {
    var seen = {};
    items.forEach(function (it) {
      var s = slug(it.title) || "item";
      seen[s] = (seen[s] || 0) + 1;
      it.slug = seen[s] > 1 ? s + "-" + seen[s] : s;
    });
    return items;
  }

  var DIRS = {
    projects: function () {
      return withSlugs(all("#projects .project-card").map(function (el) {
        var label = txt(el.querySelector(".project-label"));
        var desc = txt(el.querySelector(".project-body > p"));
        var tags = all(".project-tags span", el).map(txt);
        var lines = [(label ? "[" + label + "] " : "") + desc].concat(
          all("li", el).map(function (li) { return "  • " + txt(li); }));
        if (tags.length) lines.push("Stack: " + tags.join(", "));
        return { title: txt(el.querySelector("h3")), summary: label || "project", lines: lines, links: linksIn(el) };
      }));
    },
    ctf: function () {
      var featured = all("#ctf .featured-achievement").map(function (el) {
        var result = txt(el.querySelector("h3"));
        return { title: txt(el.querySelector("h4")), summary: result,
                 lines: [result, txt(el.querySelector("p"))], links: linksIn(el) };
      });
      var rows = all("#ctf .timeline-achievement").map(function (el) {
        var place = el.querySelector(".timeline-place");
        var rank = place && place.classList.contains("status-done") ? "Completed"
          : place ? clean(txt(place.querySelector(".rank-num")) + " " + txt(place.querySelector(".rank-label")).toLowerCase()) : "";
        var sub = txt(place && place.querySelector(".rank-sub"));
        return { title: txt(el.querySelector("h3")), summary: rank,
                 lines: [rank + (sub ? " (" + sub.toLowerCase() + ")" : ""), txt(el.querySelector(".timeline-info p"))],
                 links: linksIn(el.querySelector(".timeline-action") || el) };
      });
      return withSlugs(featured.concat(rows));
    },
    certificates: function () {
      return withSlugs(all("#certificates .certificate-card").map(function (el) {
        var ps = all("p", el).map(txt);
        return { title: txt(el.querySelector("h3")), summary: ps[0] || "", lines: ps, links: [] };
      }));
    },
    profiles: function () {
      return withSlugs(all("#profiles .profile-card").map(function (el) {
        var stat = txt(el.querySelector(".profile-stat")), user = txt(el.querySelector(".profile-user"));
        return { title: txt(el.querySelector("h3")), summary: stat,
                 lines: [stat].concat(user ? [user] : []), links: linksIn(el) };
      }));
    },
    writeups: function () {
      return withSlugs(all("#writeups .card").map(function (el) {
        var p = txt(el.querySelector("p"));
        return { title: txt(el.querySelector("h3")), summary: p.length > 70 ? p.slice(0, 67) + "..." : p,
                 lines: [p], links: linksIn(el) };
      }));
    }
  };
  var DIR_NAMES = Object.keys(DIRS);
  var ROOT_FILES = ["about.md", "skills.txt", "contact.txt", "cv.pdf"];

  function email() {
    var a = document.getElementById("email-link");
    return a && a.dataset.u ? a.dataset.u + "@" + a.dataset.d : "";
  }
  function cvHref() {
    var a = document.querySelector(".hero .btn[download]");
    return a ? a.getAttribute("href") : "";
  }
  function socials() {
    return all(".hero-socials a").filter(function (a) { return /^https?:/.test(a.getAttribute("href") || ""); })
      .map(function (a) { return { text: clean(a.textContent).replace(/\s*[↗→]\s*$/, ""), href: a.getAttribute("href") }; });
  }
  function heroFact(label) {
    var found = "";
    all(".hero .terminal-body p").forEach(function (p) {
      var m = clean(p.textContent).match(new RegExp("^" + label + ":\\s*(.*)$"));
      if (m) found = m[1];
    });
    return found;
  }

  // ------------------------------------------------------------------ line building
  function ok(t) { return { t: t, c: "sh-ok" }; }
  function dim(t) { return { t: t, c: "sh-dim" }; }
  function key(t) { return { t: t, c: "sh-key" }; }
  function bold(t) { return { t: t, c: "sh-bold" }; }
  function link(text, href) { return { a: { text: text, href: href } }; }
  function pad(s, n) { s = String(s); while (s.length < n) s += " "; return s; }

  // ------------------------------------------------------------------ one terminal (inline or overlay)
  function createTerminal(el, opts) {
    opts = opts || {};
    var out = el.querySelector(".shell-out");
    var input = el.querySelector(".shell-input");
    var promptEl = el.querySelector(".shell-prompt");
    var cwd = "";                          // "" = home, otherwise a directory name from DIRS
    var cursor = -1, draft = "";           // history navigation
    var timers = [];

    var term = { el: el, out: out, input: input };

    function promptText() { return USER + "@" + MACHINE + ":" + (cwd ? "~/" + cwd : "~") + "$"; }
    function refreshPrompt() { promptEl.textContent = promptText(); }

    function anchor(a) {
      var node = document.createElement("a");
      node.textContent = a.text;
      node.setAttribute("href", a.href);
      if (/^https?:/.test(a.href) || /^assets\//.test(a.href)) { node.target = "_blank"; node.rel = "noopener noreferrer"; }
      if (a.href.charAt(0) === "#") node.addEventListener("click", function () { if (opts.onNavigate) opts.onNavigate(); });
      return node;
    }

    term.line = function (segs, cls) {
      var d = document.createElement("div");
      d.className = "shell-line" + (cls ? " " + cls : "");
      (Array.isArray(segs) ? segs : [segs]).forEach(function (s) {
        if (typeof s === "string") d.appendChild(document.createTextNode(s));
        else if (s.a) d.appendChild(anchor(s.a));
        else { var sp = document.createElement("span"); if (s.c) sp.className = s.c; sp.textContent = s.t; d.appendChild(sp); }
      });
      out.appendChild(d);
      while (out.childNodes.length > 500) out.removeChild(out.firstChild);
      out.scrollTop = out.scrollHeight;
      return d;
    };
    term.gap = function () { term.line("", "is-gap"); };
    term.later = function (fn, ms) {
      if (reduce || !ms) { fn(); return; }
      timers.push(setTimeout(fn, ms));
    };
    term.clear = function () { out.textContent = ""; };
    term.cancelTimers = function () { timers.forEach(clearTimeout); timers = []; };

    term.intro = function () {
      term.line([ok("TZ-OS v1.0 \u2014 secure shell established.")]);
      term.line([dim("Type 'help' to see available commands. Tab completes, \u2191/\u2193 browse history.")]);
      term.gap();
    };

    // --------------------------------------------------------------- paths
    function resolve(arg) {
      var p = arg || "";
      var parts = (p.charAt(0) === "~" || p.charAt(0) === "/") ? [] : (cwd ? [cwd] : []);
      p = p.replace(/^~\/?|^\//, "");
      p.split("/").forEach(function (seg) {
        if (!seg || seg === ".") return;
        if (seg === "..") parts.pop(); else parts.push(seg);
      });
      return parts;
    }
    function findEntry(dir, name) {
      var n = slug(name.replace(/\.(md|txt)$/i, ""));
      var list = DIRS[dir]();
      for (var i = 0; i < list.length; i++) if (list[i].slug === n) return list[i];
      return null;
    }
    function listing(parts) {
      if (!parts.length) return { dirs: DIR_NAMES.slice(), files: ROOT_FILES.slice() };
      if (parts.length === 1 && DIRS[parts[0]]) return { dirs: [], files: DIRS[parts[0]]().map(function (e) { return e.slug + ".md"; }) };
      return null;
    }

    // --------------------------------------------------------------- commands
    function showEntry(e) {
      term.line([bold("# " + e.title)]);
      e.lines.filter(Boolean).forEach(function (l) { term.line(l); });
      e.links.forEach(function (l) { term.line(["  \u2192 ", link(l.text, l.href)]); });
    }

    function showAbout() {
      all("#about .about-content p").slice(0, 4).forEach(function (p, i) { if (i) term.gap(); term.line(txt(p)); });
    }
    function showSkills() {
      all("#skills .skill-category").forEach(function (c) {
        var chips = all(".skill-list span", c).map(txt);
        term.line([ok(pad("[" + txt(c.querySelector("h3")) + "]", 0)), " " + chips.join(", ")]);
      });
    }
    function showContact() {
      var e = email();
      if (e) term.line([key(pad("email", 10)), link(e, "mailto:" + e)]);
      var cv = cvHref();
      if (cv) term.line([key(pad("cv", 10)), link("Download CV", cv)]);
      socials().forEach(function (s) { term.line([key(pad(s.text.toLowerCase(), 10)), link(s.href.replace(/^https?:\/\//, ""), s.href)]); });
    }
    function listDir(dir, heading) {
      var items = DIRS[dir]();
      if (heading) term.line([dim(heading)]);
      var width = Math.min(34, items.reduce(function (m, i) { return Math.max(m, i.title.length); }, 0));
      items.forEach(function (it) {
        var sum = it.summary.length > 58 ? it.summary.slice(0, 55) + "..." : it.summary;
        term.line([ok(pad(it.title.length > width ? it.title.slice(0, width - 1) + "\u2026" : it.title, width + 2)), dim(sum)]);
      });
    }

    var COMMANDS = {
      help: { d: "show this list", run: function () {
        var rows = [
          ["help", "show this list"], ["whoami", "who is this?"], ["about", "a short bio"], ["skills", "skills and tools"],
          ["projects", "things I have built (also: ls projects)"], ["ctf", "CTF results and rankings"],
          ["certs", "certificates"], ["profiles", "platform profiles"], ["writeups", "write-ups and blog"],
          ["contact", "ways to reach me"], ["cv", "download my CV"],
          ["ls, cd, cat", "browse like a file system:  ls projects,  cat projects/phishguard"],
          ["theme [name]", "green | indigo"], ["neofetch", "system info"],
          ["history, clear", "command history, clear the screen"], ["sudo hire-me", "try it :)"]
        ];
        rows.forEach(function (r) { term.line([ok(pad(r[0], 16)), dim(r[1])]); });
      } },
      whoami: { run: function () {
        term.line([bold(txt(document.querySelector(".hero h1")) || "Tarif Bin Belal")]);
        term.line(txt(document.querySelector(".hero h2")));
        var school = txt(document.querySelector("#about .education-item h3"));
        if (school) term.line([dim("Studying at "), school]);
        term.gap(); term.line(txt(document.querySelector(".hero .intro")));
      } },
      about: { run: showAbout },
      skills: { run: showSkills },
      projects: { run: function () { listDir("projects"); term.gap(); term.line([dim("cat projects/<name> for details, e.g. "), key("cat projects/" + ((DIRS.projects()[0] || {}).slug || "name"))]); } },
      ctf: { run: function () {
        var items = DIRS.ctf();
        items.forEach(function (it) { term.line([ok(pad(it.summary, 20)), it.title]); });
        term.gap(); term.line([dim("cat ctf/<name> for details and links")]);
      } },
      certs: { run: function () { listDir("certificates"); term.gap(); term.line([dim("CV: "), link("Download CV", cvHref())]); } },
      certificates: { alias: "certs" },
      profiles: { run: function () { listDir("profiles"); } },
      writeups: { run: function () { listDir("writeups"); term.gap(); term.line([dim("cat writeups/<name> for the link")]); } },
      contact: { run: showContact },
      cv: { run: function () { var h = cvHref(); if (h) term.line([ok("CV: "), link("Download CV", h)]); else term.line([{ t: "cv: no CV on this page", c: "sh-err" }]); } },
      ls: { run: function (args) {
        var target = args.filter(function (a) { return a.charAt(0) !== "-"; })[0];
        var parts = resolve(target);
        var l = listing(parts);
        if (!l) { term.line([{ t: "ls: cannot access '" + (target || "") + "': No such file or directory", c: "sh-err" }]); return; }
        var segs = [];
        l.dirs.forEach(function (d) { segs.push(key(d + "/"), "  "); });
        l.files.forEach(function (f) { segs.push(f, "  "); });
        term.line(segs);
      } },
      cd: { run: function (args) {
        if (!args[0]) { cwd = ""; refreshPrompt(); return; }
        var parts = resolve(args[0]);
        if (!parts.length) cwd = "";
        else if (parts.length === 1 && DIRS[parts[0]]) cwd = parts[0];
        else { term.line([{ t: "cd: no such directory: " + args[0], c: "sh-err" }]); return; }
        refreshPrompt();
      } },
      pwd: { run: function () { term.line("/home/" + USER + (cwd ? "/" + cwd : "")); } },
      cat: { run: function (args) {
        if (!args[0]) { term.line([{ t: "cat: missing file. Try 'ls' first.", c: "sh-err" }]); return; }
        var parts = resolve(args[0]);
        if (parts.length === 1 && DIRS[parts[0]]) { term.line([{ t: "cat: " + args[0] + ": Is a directory", c: "sh-err" }]); return; }
        if (parts.length === 1) {
          var f = parts[0].toLowerCase();
          if (f === "about.md" || f === "about") return showAbout();
          if (f === "skills.txt" || f === "skills") return showSkills();
          if (f === "contact.txt" || f === "contact") return showContact();
          if (f === "cv.pdf" || f === "cv") { term.line([dim("cv.pdf is a binary file. Use "), key("cv"), dim(" to download it.")]); return; }
        }
        if (parts.length === 2 && DIRS[parts[0]]) {
          var e = findEntry(parts[0], parts[1]);
          if (e) { showEntry(e); return; }
        }
        term.line([{ t: "cat: " + args[0] + ": No such file or directory", c: "sh-err" }]);
      } },
      theme: { run: function (args) {
        var current = root.getAttribute("data-theme") === "indigo" ? "indigo" : "green";
        var want = (args[0] || "").toLowerCase();
        if (want !== "green" && want !== "indigo") { term.line(["theme: " + current + "  ", dim("(usage: theme green | indigo)")]); return; }
        if (want !== current) { var b = document.getElementById("theme-toggle"); if (b) b.click(); }
        term.line(["theme: ", ok(want)]);
      } },
      neofetch: { run: function () {
        var rows = [
          ["Role", heroFact("Role")], ["School", txt(document.querySelector("#about .education-item h3"))],
          ["Focus", heroFact("Focus")], ["Team", heroFact("Team")],
          ["Projects", String(DIRS.projects().length)], ["CTFs", String(DIRS.ctf().length)],
          ["Theme", root.getAttribute("data-theme") === "indigo" ? "indigo" : "green"], ["Shell", "TZ-OS v1.0"]
        ];
        term.line([ok(USER + "@" + MACHINE)]);
        term.line([dim("-----------")]);
        rows.forEach(function (r) { if (r[1]) term.line([key(pad(r[0], 9)), ": " + r[1]]); });
      } },
      history: { run: function () { history.forEach(function (h, i) { term.line([dim(pad(i + 1, 4)), h]); }); } },
      clear: { run: function () { term.clear(); } },
      echo: { run: function (args) { term.line(args.join(" ")); } },
      date: { run: function () { term.line(new Date().toString()); } },
      exit: { run: function () {
        if (opts.onExit) opts.onExit();
        else term.line([dim("This shell is pinned to the page. Press "), key("Ctrl K"), dim(" for the overlay, "), key("clear"), dim(" to reset.")]);
      } },
      sudo: { run: function (args) {
        if (args[0] !== "hire-me") {
          term.line([{ t: "sudo: " + (args[0] || "") + ": command not found", c: "sh-err" }]);
          return;
        }
        term.line("[sudo] password for recruiter: ********");
        term.later(function () {
          term.line([ok("Access granted."), " Opening a line to " + (txt(document.querySelector(".hero h1")) || "Tarif Bin Belal") + "..."]);
          term.gap();
          showContact();
          term.gap();
          term.line([dim("Prefer a form? "), link("Jump to the contact form", "#contact")]);
        }, 450);
      } }
    };
    Object.keys(COMMANDS).forEach(function (k) { if (COMMANDS[k].alias) COMMANDS[k] = COMMANDS[COMMANDS[k].alias]; });
    term.commands = COMMANDS;

    term.exec = function (raw) {
      term.line([ok(promptText()), " " + raw]);
      var cmd = raw.trim();
      if (!cmd) return;
      if (history[history.length - 1] !== cmd) history.push(cmd);
      if (history.length > 100) history.shift();
      cursor = -1; draft = "";
      var args = cmd.split(/\s+/), name = args.shift().toLowerCase();
      var c = COMMANDS[name];
      if (!c) { term.line([{ t: "command not found: " + name, c: "sh-err" }, dim("   (type 'help')")]); return; }
      c.run(args);
    };

    // --------------------------------------------------------------- Tab completion
    function pathCandidates(cur) {
      var slash = cur.lastIndexOf("/");
      var base = slash >= 0 ? cur.slice(0, slash + 1) : "";
      var leaf = slash >= 0 ? cur.slice(slash + 1) : cur;
      var l = listing(resolve(base || ""));
      if (!l) return [];
      return l.dirs.map(function (d) { return d + "/"; }).concat(l.files)
        .filter(function (n) { return n.toLowerCase().indexOf(leaf.toLowerCase()) === 0; })
        .map(function (n) { return base + n; });
    }
    function commonPrefix(list) {
      var p = list[0];
      list.forEach(function (s) { while (s.toLowerCase().indexOf(p.toLowerCase()) !== 0) p = p.slice(0, -1); });
      return p;
    }
    function complete() {                  // returns true when Tab was used for completion
      var v = input.value, trailing = /\s$/.test(v), parts = v.split(/\s+/);
      if (!v.trim()) return false;
      var first = parts.length === 1 && !trailing;
      var cur = first ? parts[0] : (trailing ? "" : parts[parts.length - 1]);
      var cands;
      if (first) cands = Object.keys(COMMANDS).filter(function (n) { return n.indexOf(cur.toLowerCase()) === 0; });
      else if (parts[0] === "theme") cands = ["green", "indigo"].filter(function (n) { return n.indexOf(cur) === 0; });
      else if (parts[0] === "sudo") cands = ["hire-me"].filter(function (n) { return n.indexOf(cur) === 0; });
      else if (/^(ls|cat|cd)$/.test(parts[0])) cands = pathCandidates(cur);
      else cands = [];
      if (!cands.length) return false;
      var head = v.slice(0, v.length - cur.length);
      if (cands.length === 1) {
        var only = cands[0];
        input.value = head + only + (/\/$/.test(only) ? "" : " ");
        return true;
      }
      var cp = commonPrefix(cands);
      if (cp.length > cur.length) { input.value = head + cp; return true; }
      term.line([ok(promptText()), " " + v]);
      term.line(cands.map(function (c) { return /\/$/.test(c) ? [key(c), "  "] : [c + "  "]; }).reduce(function (a, b) { return a.concat(b); }, []));
      return true;
    }

    // --------------------------------------------------------------- keyboard
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        var raw = input.value; input.value = "";
        term.exec(raw);
      } else if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (complete()) e.preventDefault();        // nothing to complete: Tab moves focus as usual
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        if (!history.length) return;
        if (cursor === -1) { draft = input.value; cursor = history.length; }
        cursor = Math.max(0, cursor - 1);
        input.value = history[cursor];
        input.setSelectionRange(input.value.length, input.value.length);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        if (cursor === -1) return;
        cursor++;
        if (cursor >= history.length) { cursor = -1; input.value = draft; } else input.value = history[cursor];
      } else if (e.ctrlKey && (e.key === "l" || e.key === "L")) {
        e.preventDefault(); term.clear();
      } else if (e.ctrlKey && (e.key === "c" || e.key === "C") && !window.getSelection().toString()) {
        e.preventDefault(); term.line([ok(promptText()), " " + input.value + "^C"]); input.value = ""; cursor = -1;
      } else if (e.ctrlKey && (e.key === "u" || e.key === "U")) {
        e.preventDefault(); input.value = "";
      }
    });

    // clicking the screen focuses the prompt (unless the visitor is selecting text)
    el.addEventListener("click", function (e) {
      if (e.target.closest("a, button")) return;
      if (window.getSelection && window.getSelection().toString()) return;
      input.focus({ preventScroll: true });
    });

    term.focus = function () { input.focus({ preventScroll: true }); };
    refreshPrompt();
    term.intro();
    return term;
  }

  // ------------------------------------------------------------------ inline shell + chips
  var inline = createTerminal(host, {});

  all(".cmd-chip").forEach(function (chip) {
    chip.addEventListener("click", function () {
      inline.exec(chip.getAttribute("data-cmd"));
      if (!coarse) inline.focus();
    });
  });

  // ------------------------------------------------------------------ Ctrl K overlay
  var overlay = null, overlayTerm = null, opener = null;

  function buildOverlay() {
    overlay = document.createElement("div");
    overlay.className = "shell-overlay";
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Terminal");

    var shell = host.cloneNode(true);                // same markup as the inline shell
    shell.removeAttribute("data-shell");
    shell.querySelector(".shell-out").textContent = "";
    shell.querySelector(".shell-input").value = "";
    var close = document.createElement("button");
    close.type = "button";
    close.className = "shell-close";
    close.setAttribute("aria-label", "Close terminal");
    close.textContent = "\u00d7";
    shell.querySelector(".terminal-header").appendChild(close);
    overlay.appendChild(shell);
    document.body.appendChild(overlay);

    overlayTerm = createTerminal(shell, { onExit: closeOverlay, onNavigate: closeOverlay });
    close.addEventListener("click", closeOverlay);
    overlay.addEventListener("mousedown", function (e) { if (e.target === overlay) closeOverlay(); });
    overlay.closeBtn = close;
  }

  function overlayOpen() { return overlay && !overlay.hidden; }

  function openOverlay() {
    var lb = document.querySelector(".lightbox");
    if (lb && !lb.hidden) return;                    // do not stack on the photo viewer
    if (!overlay) buildOverlay();
    opener = document.activeElement;
    overlay.hidden = false;
    root.classList.add("shell-open");
    overlayTerm.focus();
  }

  function closeOverlay() {
    if (!overlayOpen()) return;
    overlay.hidden = true;
    root.classList.remove("shell-open");
    overlayTerm.cancelTimers();
    if (opener && typeof opener.focus === "function") opener.focus({ preventScroll: true });
  }

  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      if (overlayOpen()) closeOverlay(); else openOverlay();
      return;
    }
    if (!overlayOpen()) return;
    if (e.key === "Escape") { e.preventDefault(); closeOverlay(); return; }
    if (e.key === "Tab" && !e.defaultPrevented) {
      // keep keyboard focus inside the dialog: close button -> output -> prompt
      var stops = [overlay.closeBtn, overlayTerm.out, overlayTerm.input];
      var i = stops.indexOf(document.activeElement);
      e.preventDefault();
      if (i === -1) { overlayTerm.focus(); return; }
      stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    }
  });
})();
