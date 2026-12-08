(function (win, doc) {
  "use strict";

  if (win.__yambirnoSeasonsBooted) return;
  win.__yambirnoSeasonsBooted = true;

  var VALID_SEASONS = ["winter", "newyear", "spring", "summer", "autumn"];
  var SEASON_LABELS = {
    auto: "Авто",
    winter: "Зима",
    newyear: "Новый год",
    spring: "Весна",
    summer: "Лето",
    autumn: "Осень"
  };

  var GARLAND_TONES = ["gold", "ice", "pearl", "ruby", "emerald"];
  var GARLAND_COUNT = 19;

  var activeSeason = "winter";
  var activeTime = "day";
  var overrideSeason = null;
  var overrideTime = null;
  var previewBarEl = null;
  var garlandCtrl = null;
  var heroSeasonCtrl = null;
  var boardSeasonCtrl = null;

  function getGfxTier() {
    if (win.YambirnoGfx && typeof win.YambirnoGfx.getTier === "function") {
      return win.YambirnoGfx.getTier();
    }
    return doc.documentElement.getAttribute("data-gfx-tier") || "balanced";
  }

  function isDesktopHover() {
    try {
      return Boolean(win.matchMedia && win.matchMedia("(hover: hover) and (pointer: fine)").matches);
    } catch (_) {
      return false;
    }
  }

  function isReducedOrLite() {
    var reduced = false;
    try {
      reduced = Boolean(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (_) {}
    var isA11y = Boolean(doc.body && doc.body.classList.contains("visually-impaired"));
    return getGfxTier() === "lite" || reduced || isA11y;
  }

  function isHighActive() {
    return getGfxTier() === "high" && !isReducedOrLite();
  }

  function getMoscowParts() {
    var now = new Date();
    try {
      if (typeof Intl !== "undefined" && Intl.DateTimeFormat) {
        var fmt = new Intl.DateTimeFormat("en-US", {
          timeZone: "Europe/Moscow",
          month: "numeric",
          day: "numeric",
          hour: "numeric",
          hour12: false
        });
        var parts = fmt.formatToParts(now);
        var map = {};
        for (var i = 0; i < parts.length; i++) {
          map[parts[i].type] = parseInt(parts[i].value, 10);
        }
        if (!isNaN(map.month) && !isNaN(map.day) && !isNaN(map.hour)) {
          return { month: map.month, day: map.day, hour: map.hour % 24 };
        }
      }
    } catch (_) {}

    var msk = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + 10800000);
    return { month: msk.getMonth() + 1, day: msk.getDate(), hour: msk.getHours() };
  }

  function detectCalendarSeason() {
    var msk = getMoscowParts();
    var m = msk.month;
    var d = msk.day;
    if ((m === 12 && d >= 20) || (m === 1 && d <= 10)) return "newyear";
    if (m === 12 || m === 1 || m === 2) return "winter";
    if (m >= 3 && m <= 5) return "spring";
    if (m >= 6 && m <= 8) return "summer";
    return "autumn";
  }

  function detectDayTime() {
    var hero = doc.getElementById("hero-ambient");
    if (hero && hero.classList.contains("ambient-evening")) return "evening";
    var h = getMoscowParts().hour;
    return h >= 19 || h < 6 ? "evening" : "day";
  }

  function readQueryOverride() {
    try {
      var params = new URLSearchParams(win.location.search || "");
      var rawSeason = (params.get("season") || "").trim().toLowerCase();
      var rawTime = (params.get("time") || "").trim().toLowerCase();
      if (rawTime === "day" || rawTime === "evening") overrideTime = rawTime;
      if (rawSeason === "auto") return { hasParam: true, season: null };
      if (VALID_SEASONS.indexOf(rawSeason) !== -1) return { hasParam: true, season: rawSeason };
    } catch (_) {}
    return { hasParam: false, season: null };
  }

  function notifyToast(message) {
    if (!message) return;
    if (typeof win.showDynamicIslandToast === "function") {
      win.showDynamicIslandToast(message);
      return;
    }
    var toast = doc.getElementById("dynamic-island-toast");
    var textEl = doc.getElementById("dynamic-island-text");
    if (!toast || !textEl) return;
    textEl.textContent = message;
    toast.setAttribute("aria-hidden", "false");
    toast.classList.add("show");
    win.setTimeout(function () {
      toast.classList.remove("show");
      toast.setAttribute("aria-hidden", "true");
    }, 2600);
  }

  function injectFocalSurfaceOrnaments() {
    var targets = doc.querySelectorAll(".chalkboard-card, .stats-banner, .cta-card");
    var corners = ["tl", "tr", "bl", "br"];

    for (var i = 0; i < targets.length; i++) {
      var host = targets[i];
      if (!host.querySelector(":scope > .season-top-edge")) {
        var topEdge = doc.createElement("span");
        topEdge.className = "season-top-edge";
        topEdge.setAttribute("aria-hidden", "true");
        host.appendChild(topEdge);
      }
      for (var c = 0; c < corners.length; c++) {
        var cls = "season-corner--" + corners[c];
        if (!host.querySelector(":scope > ." + cls)) {
          var corner = doc.createElement("span");
          corner.className = "season-corner " + cls;
          corner.setAttribute("aria-hidden", "true");
          host.appendChild(corner);
        }
      }
    }
  }

  function computeGarlandArchY(t) {
    var local = (t * 4) % 1;
    return 2 + 4 * local * (1 - local) * 12;
  }

  function buildGarlandController() {
    var header = doc.querySelector(".site-header");
    if (!header) return null;

    var container = null;
    var bulbs = [];
    var rafId = 0;
    var lastTs = 0;
    var lastPointerX = 0;
    var lastPointerTs = 0;

    var resetBulbs = function () {
      if (rafId) {
        win.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      for (var i = 0; i < bulbs.length; i++) {
        bulbs[i].angle = 0;
        bulbs[i].vel = 0;
        bulbs[i].boost = 0;
        bulbs[i].dirty = false;
        bulbs[i].el.style.setProperty("--bulb-angle", "0deg");
        bulbs[i].el.style.setProperty("--bulb-boost", "0");
      }
    };

    var stepPhysics = function (now) {
      rafId = 0;
      if (!container || activeSeason !== "newyear" || !isHighActive() || doc.hidden) {
        resetBulbs();
        return;
      }

      var dt = Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      var moving = false;

      for (var i = 0; i < bulbs.length; i++) {
        var b = bulbs[i];
        b.vel += (-96 * b.angle - 4.4 * b.vel) * dt;
        b.angle += b.vel * dt;
        b.boost = Math.max(0, b.boost - dt * 1.45);

        if (Math.abs(b.angle) > 0.08 || Math.abs(b.vel) > 0.15 || b.boost > 0.01) {
          moving = true;
          b.el.style.setProperty("--bulb-angle", b.angle.toFixed(2) + "deg");
          b.el.style.setProperty("--bulb-boost", b.boost.toFixed(3));
        } else if (b.dirty) {
          b.angle = 0;
          b.vel = 0;
          b.boost = 0;
          b.dirty = false;
          b.el.style.setProperty("--bulb-angle", "0deg");
          b.el.style.setProperty("--bulb-boost", "0");
        }
      }

      if (moving) rafId = win.requestAnimationFrame(stepPhysics);
    };

    var impulseBulb = function (index, velocity, boostVal) {
      if (index < 0 || index >= bulbs.length) return;
      var b = bulbs[index];
      b.vel = Math.max(-290, Math.min(290, b.vel + velocity));
      b.boost = Math.max(b.boost, boostVal);
      b.dirty = true;
      if (!rafId) {
        lastTs = performance.now();
        rafId = win.requestAnimationFrame(stepPhysics);
      }
    };

    var mount = function () {
      if (container) return;

      container = doc.createElement("div");
      container.id = "season-garland";
      container.className = "season-garland";
      container.setAttribute("aria-hidden", "true");

      var ns = "http://www.w3.org/2000/svg";
      var svg = doc.createElementNS(ns, "svg");
      svg.setAttribute("class", "garland-cord-svg");
      svg.setAttribute("viewBox", "0 0 1200 22");
      svg.setAttribute("preserveAspectRatio", "none");

      var path = doc.createElementNS(ns, "path");
      path.setAttribute("class", "garland-cord-path");
      path.setAttribute("d", "M0,2 Q150,26 300,2 Q450,26 600,2 Q750,26 900,2 Q1050,26 1200,2");
      svg.appendChild(path);
      container.appendChild(svg);

      var row = doc.createElement("div");
      row.className = "garland-bulbs-row";
      bulbs = [];

      for (var i = 0; i < GARLAND_COUNT; i++) {
        var t = (i + 0.5) / GARLAND_COUNT;
        var wrap = doc.createElement("span");
        wrap.className = "garland-bulb-wrap";
        wrap.setAttribute("data-tone", GARLAND_TONES[i % GARLAND_TONES.length]);
        wrap.style.setProperty("--bulb-x", (t * 100).toFixed(2) + "%");
        wrap.style.setProperty("--bulb-y", computeGarlandArchY(t).toFixed(1) + "px");
        wrap.style.setProperty("--bulb-delay", (-((i * 0.43) % 3.6)).toFixed(2) + "s");

        var socket = doc.createElement("span");
        socket.className = "garland-socket";
        var glass = doc.createElement("span");
        glass.className = "garland-glass";
        wrap.appendChild(socket);
        wrap.appendChild(glass);
        row.appendChild(wrap);

        bulbs.push({ el: wrap, angle: 0, vel: 0, boost: 0, dirty: false });

        if (isDesktopHover()) {
          (function (idx) {
            wrap.addEventListener("pointerenter", function (e) {
              if (!isHighActive()) return;
              var now = performance.now();
              var dx = now - lastPointerTs < 180 ? e.clientX - lastPointerX : 12;
              lastPointerX = e.clientX;
              lastPointerTs = now;
              var dir = dx === 0 ? (idx % 2 === 0 ? 1 : -1) : dx > 0 ? 1 : -1;
              var mag = Math.min(210, Math.max(95, Math.abs(dx) * 8));
              impulseBulb(idx, -dir * mag, 1);
              impulseBulb(idx - 1, -dir * mag * 0.28, 0.42);
              impulseBulb(idx + 1, -dir * mag * 0.28, 0.42);
            });
          })(i);
        }
      }

      container.appendChild(row);
      header.appendChild(container);
    };

    var unmount = function () {
      resetBulbs();
      if (container && container.parentNode) container.parentNode.removeChild(container);
      container = null;
      bulbs = [];
    };

    return {
      sync: function () {
        if (activeSeason === "newyear" && !isReducedOrLite()) mount();
        else unmount();
      },
      reset: resetBulbs
    };
  }

  function buildHeroSeasonCanvas() {
    var hero = doc.getElementById("hero-ambient");
    if (!hero) return null;

    var canvas = doc.getElementById("season-hero-canvas");
    if (!canvas) {
      canvas = doc.createElement("canvas");
      canvas.id = "season-hero-canvas";
      canvas.className = "season-hero-canvas";
      canvas.setAttribute("aria-hidden", "true");
      var backdrop = doc.getElementById("hero-backdrop");
      if (backdrop && backdrop.parentNode === hero) hero.insertBefore(canvas, backdrop.nextSibling);
      else hero.prepend(canvas);
    }

    var ctx = null;
    try { ctx = canvas.getContext("2d"); } catch (_) { return null; }
    if (!ctx) return null;

    var w = 0, h = 0, dpr = 1, rafId = 0, isVisible = true;
    var windX = 0, windY = 0, targetWindX = 0, targetWindY = 0;
    var cursorX = -999, cursorY = -999;
    var particles = [], seededKey = "";

    var AUTUMN_RGB = ["245,158,11", "234,88,12", "217,119,6", "251,191,36", "185,28,28"];
    var SPRING_RGB = ["255,241,242", "254,205,211", "251,207,232", "255,255,255"];

    var resize = function () {
      var rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      w = Math.floor(rect.width);
      h = Math.floor(rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    var seedParticles = function () {
      particles = [];
      seededKey = activeSeason + ":" + activeTime;
      var bw = w || 1200, bh = h || 640;

      if (activeSeason === "winter" || activeSeason === "newyear") {
        var count = activeSeason === "newyear" ? 56 : 52;
        for (var i = 0; i < count; i++) {
          var depth = i < 20 ? 0 : i < 40 ? 1 : 2;
          particles.push({
            kind: "snow",
            x: Math.random() * bw,
            y: Math.random() * bh,
            r: depth === 0 ? 1.1 + Math.random() * 1.1 : depth === 1 ? 2 + Math.random() * 1.4 : 3.2 + Math.random() * 1.8,
            vy: depth === 0 ? 0.3 + Math.random() * 0.25 : depth === 1 ? 0.55 + Math.random() * 0.35 : 0.8 + Math.random() * 0.45,
            vx: -0.15 + Math.random() * 0.35,
            phase: Math.random() * 6.28,
            sway: 0.25 + Math.random() * 0.45,
            alpha: depth === 0 ? 0.36 + Math.random() * 0.22 : depth === 1 ? 0.54 + Math.random() * 0.26 : 0.62 + Math.random() * 0.28,
            bokeh: depth === 2
          });
        }
        if (activeSeason === "newyear") {
          for (var s = 0; s < 18; s++) {
            particles.push({
              kind: "spark",
              x: Math.random() * bw,
              y: Math.random() * bh,
              r: 1.3 + Math.random() * 1.8,
              vy: -0.18 - Math.random() * 0.28,
              vx: -0.12 + Math.random() * 0.24,
              phase: Math.random() * 6.28,
              alpha: 0.35 + Math.random() * 0.45,
              star: s % 3 === 0
            });
          }
        }
      } else if (activeSeason === "spring") {
        for (var p = 0; p < 34; p++) {
          particles.push({
            kind: "petal",
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: 4 + Math.random() * 4.5,
            vx: 0.38 + Math.random() * 0.55,
            vy: 0.28 + Math.random() * 0.42,
            rot: Math.random() * 6.28,
            vrot: -0.025 + Math.random() * 0.05,
            flip: Math.random() * 6.28,
            vflip: 0.02 + Math.random() * 0.035,
            phase: Math.random() * 6.28,
            alpha: 0.55 + Math.random() * 0.35,
            rgb: SPRING_RGB[p % SPRING_RGB.length]
          });
        }
      } else if (activeSeason === "summer") {
        if (activeTime === "evening") {
          for (var f = 0; f < 26; f++) {
            particles.push({
              kind: "firefly",
              x: Math.random() * bw,
              y: Math.random() * bh,
              r: 2 + Math.random() * 2.2,
              angle: Math.random() * 6.28,
              speed: 0.22 + Math.random() * 0.32,
              turn: -0.02 + Math.random() * 0.04,
              phase: Math.random() * 6.28,
              pulseSpeed: 1.4 + Math.random() * 1.8
            });
          }
        } else {
          for (var m = 0; m < 30; m++) {
            particles.push({
              kind: "fluff",
              x: Math.random() * bw,
              y: Math.random() * bh,
              r: 1.8 + Math.random() * 2.8,
              vx: 0.22 + Math.random() * 0.38,
              vy: -0.06 - Math.random() * 0.14,
              phase: Math.random() * 6.28,
              alpha: 0.28 + Math.random() * 0.34,
              warm: m % 2 === 0
            });
          }
        }
      } else {
        for (var a = 0; a < 30; a++) {
          particles.push({
            kind: "leaf",
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: 6 + Math.random() * 6,
            vx: 0.28 + Math.random() * 0.55,
            vy: 0.45 + Math.random() * 0.6,
            rot: Math.random() * 6.28,
            vrot: -0.02 + Math.random() * 0.04,
            flip: Math.random() * 6.28,
            vflip: 0.025 + Math.random() * 0.03,
            phase: Math.random() * 6.28,
            alpha: 0.62 + Math.random() * 0.3,
            rgb: AUTUMN_RGB[a % AUTUMN_RGB.length],
            maple: a % 2 === 0
          });
        }
      }
    };

    var drawAtmosphericLight = function (t) {
      var lx = w * 0.78 + Math.sin(t * 0.8) * 26 + windX * 16;
      var ly = h * 0.14 + Math.cos(t * 0.65) * 16 + windY * 10;
      var g = ctx.createRadialGradient(lx, ly, 10, lx, ly, Math.max(w, h) * 0.72);

      if (activeSeason === "winter") {
        g.addColorStop(0, "rgba(224,242,254,0.32)");
        g.addColorStop(0.38, "rgba(147,197,253,0.12)");
      } else if (activeSeason === "newyear") {
        g.addColorStop(0, "rgba(254,240,138,0.3)");
        g.addColorStop(0.36, "rgba(251,191,36,0.12)");
        g.addColorStop(0.7, "rgba(96,165,250,0.07)");
      } else if (activeSeason === "spring") {
        g.addColorStop(0, "rgba(254,240,138,0.24)");
        g.addColorStop(0.38, "rgba(251,207,232,0.14)");
      } else if (activeSeason === "summer") {
        g.addColorStop(0, activeTime === "evening" ? "rgba(251,191,36,0.24)" : "rgba(254,249,195,0.36)");
        g.addColorStop(0.4, activeTime === "evening" ? "rgba(99,102,241,0.1)" : "rgba(251,191,36,0.13)");
      } else {
        g.addColorStop(0, "rgba(253,186,116,0.3)");
        g.addColorStop(0.4, "rgba(245,158,11,0.12)");
      }
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };

    var drawFrame = function (ts) {
      rafId = 0;
      if (!isHighActive() || !isVisible || doc.hidden) return;
      if (!w || !h) resize();
      if (seededKey !== activeSeason + ":" + activeTime || particles.length === 0) seedParticles();

      ctx.clearRect(0, 0, w, h);
      windX += (targetWindX - windX) * 0.045;
      windY += (targetWindY - windY) * 0.045;
      targetWindX *= 0.95;
      targetWindY *= 0.95;

      var t = ts * 0.001;
      drawAtmosphericLight(t);

      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];

        if (p.kind === "snow") {
          p.x += p.vx + Math.sin(t * 1.1 + p.phase) * p.sway + windX * 1.4;
          p.y += p.vy + windY * 0.25;
          if (p.y > h + 14) { p.y = -12; p.x = Math.random() * w; }
          if (p.x > w + 16) p.x = -14;
          if (p.x < -16) p.x = w + 14;

          if (p.bokeh) {
            var sg = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, p.r * 1.9);
            sg.addColorStop(0, "rgba(255,255,255," + p.alpha.toFixed(3) + ")");
            sg.addColorStop(0.55, "rgba(224,242,254," + (p.alpha * 0.45).toFixed(3) + ")");
            sg.addColorStop(1, "rgba(224,242,254,0)");
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 1.9, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = "rgba(255,255,255," + p.alpha.toFixed(3) + ")";
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (p.kind === "spark") {
          p.x += p.vx + windX * 0.7;
          p.y += p.vy + Math.sin(t * 2 + p.phase) * 0.15;
          if (p.y < -12) { p.y = h + 10; p.x = Math.random() * w; }
          if (p.x > w + 12) p.x = -10;
          if (p.x < -12) p.x = w + 10;

          var twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.4 + p.phase), 2);
          ctx.fillStyle = "rgba(254,240,138," + (p.alpha * twinkle).toFixed(3) + ")";
          if (p.star) {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.beginPath();
            var sr = p.r * 2.2;
            ctx.moveTo(0, -sr);
            ctx.quadraticCurveTo(0, 0, sr, 0);
            ctx.quadraticCurveTo(0, 0, 0, sr);
            ctx.quadraticCurveTo(0, 0, -sr, 0);
            ctx.quadraticCurveTo(0, 0, 0, -sr);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (p.kind === "petal") {
          p.x += p.vx + Math.sin(t * 1.4 + p.phase) * 0.45 + windX * 1.5;
          p.y += p.vy + Math.cos(t * 1.1 + p.phase) * 0.15;
          p.rot += p.vrot;
          p.flip += p.vflip;

          if (cursorX > 0) {
            var pdx = p.x - cursorX, pdy = p.y - cursorY, pd2 = pdx * pdx + pdy * pdy;
            if (pd2 < 9000 && pd2 > 1) {
              var push = (1 - pd2 / 9000) * 1.1;
              p.x += (pdx / Math.sqrt(pd2)) * push;
              p.y += (pdy / Math.sqrt(pd2)) * push;
            }
          }
          if (p.y > h + 18 || p.x > w + 24) { p.y = -12 - Math.random() * 30; p.x = Math.random() * w * 0.9; }

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.max(0.28, Math.abs(Math.cos(p.flip))));
          ctx.fillStyle = "rgba(" + p.rgb + "," + p.alpha.toFixed(3) + ")";
          ctx.beginPath();
          ctx.moveTo(0, -p.size);
          ctx.bezierCurveTo(p.size * 0.85, -p.size * 0.5, p.size * 0.7, p.size * 0.7, 0, p.size * 0.9);
          ctx.bezierCurveTo(-p.size * 0.7, p.size * 0.7, -p.size * 0.85, -p.size * 0.5, 0, -p.size);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === "fluff") {
          p.x += p.vx + Math.sin(t * 1.2 + p.phase) * 0.25 + windX * 1.1;
          p.y += p.vy + Math.cos(t * 0.9 + p.phase) * 0.2 + windY * 0.35;
          if (p.x > w + 14) p.x = -12;
          if (p.x < -14) p.x = w + 12;
          if (p.y < -14) p.y = h + 12;
          if (p.y > h + 14) p.y = -12;

          var fa = p.alpha * (0.6 + 0.4 * Math.sin(t * 2.2 + p.phase));
          var fg = ctx.createRadialGradient(p.x, p.y, 0.3, p.x, p.y, p.r * 2.2);
          fg.addColorStop(0, "rgba(" + (p.warm ? "254,249,195," : "255,255,255,") + fa.toFixed(3) + ")");
          fg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "firefly") {
          p.angle += p.turn + Math.sin(t * 0.9 + p.phase) * 0.025;
          p.x += Math.cos(p.angle) * p.speed + windX * 0.4;
          p.y += Math.sin(p.angle) * p.speed + windY * 0.3;
          if (p.x > w + 16) p.x = -14;
          if (p.x < -16) p.x = w + 14;
          if (p.y > h + 16) p.y = -14;
          if (p.y < -16) p.y = h + 14;

          var glow = Math.pow(0.5 + 0.5 * Math.sin(t * p.pulseSpeed + p.phase), 2);
          var fAlpha = 0.16 + glow * 0.72;
          var radF = p.r * (2.2 + glow * 2.4);
          var ff = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, radF);
          ff.addColorStop(0, "rgba(254,249,195," + fAlpha.toFixed(3) + ")");
          ff.addColorStop(0.45, "rgba(250,204,21," + (fAlpha * 0.45).toFixed(3) + ")");
          ff.addColorStop(1, "rgba(250,204,21,0)");
          ctx.fillStyle = ff;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radF, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "leaf") {
          p.x += p.vx + Math.sin(t * 1.5 + p.phase) * 0.8 + windX * 1.8;
          p.y += p.vy + Math.abs(Math.sin(t * 1.5 + p.phase)) * 0.2;
          p.rot += p.vrot;
          p.flip += p.vflip;

          if (cursorX > 0) {
            var ldx = p.x - cursorX, ldy = p.y - cursorY, ld2 = ldx * ldx + ldy * ldy;
            if (ld2 < 11000 && ld2 > 1) {
              var lpush = (1 - ld2 / 11000) * 1.45;
              p.x += (ldx / Math.sqrt(ld2)) * lpush;
              p.y += (ldy / Math.sqrt(ld2)) * lpush;
              p.rot += 0.04;
            }
          }
          if (p.y > h + 22 || p.x > w + 26) { p.y = -18 - Math.random() * 40; p.x = Math.random() * w * 0.95; }

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.max(0.32, Math.abs(Math.cos(p.flip))));
          ctx.fillStyle = "rgba(" + p.rgb + "," + p.alpha.toFixed(3) + ")";
          var sz = p.size;
          ctx.beginPath();
          if (p.maple) {
            ctx.moveTo(0, -sz);
            ctx.lineTo(sz * 0.35, -sz * 0.3);
            ctx.lineTo(sz * 0.95, -sz * 0.35);
            ctx.lineTo(sz * 0.45, sz * 0.15);
            ctx.lineTo(sz * 0.7, sz * 0.8);
            ctx.lineTo(0, sz * 0.45);
            ctx.lineTo(-sz * 0.7, sz * 0.8);
            ctx.lineTo(-sz * 0.45, sz * 0.15);
            ctx.lineTo(-sz * 0.95, -sz * 0.35);
            ctx.lineTo(-sz * 0.35, -sz * 0.3);
            ctx.closePath();
          } else {
            ctx.moveTo(0, -sz);
            ctx.bezierCurveTo(sz * 0.85, -sz * 0.35, sz * 0.75, sz * 0.55, 0, sz);
            ctx.bezierCurveTo(-sz * 0.75, sz * 0.55, -sz * 0.85, -sz * 0.35, 0, -sz);
          }
          ctx.fill();
          ctx.restore();
        }
      }

      rafId = win.requestAnimationFrame(drawFrame);
    };

    var sync = function () {
      if (isHighActive() && isVisible && !doc.hidden) {
        doc.documentElement.setAttribute("data-season-canvas", "active");
        resize();
        if (seededKey !== activeSeason + ":" + activeTime) seedParticles();
        if (!rafId) rafId = win.requestAnimationFrame(drawFrame);
      } else {
        doc.documentElement.removeAttribute("data-season-canvas");
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
        if (w && h) ctx.clearRect(0, 0, w, h);
      }
    };

    if (isDesktopHover()) {
      hero.addEventListener("pointermove", function (e) {
        if (!isHighActive()) return;
        var rect = hero.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        cursorX = e.clientX - rect.left;
        cursorY = e.clientY - rect.top;
        targetWindX = (cursorX / rect.width - 0.5) * 1.9;
        targetWindY = (cursorY / rect.height - 0.5) * 1.1;
      });
      hero.addEventListener("pointerleave", function () {
        cursorX = -999;
        cursorY = -999;
      });
    }

    if ("IntersectionObserver" in win) {
      new win.IntersectionObserver(function (entries) {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        sync();
      }, { threshold: 0.01 }).observe(hero);
    }

    doc.addEventListener("visibilitychange", sync);
    win.addEventListener("resize", function () { if (isHighActive()) resize(); }, { passive: true });
    return { sync: sync };
  }

  function buildChalkboardSeasonInteraction() {
    var board = doc.querySelector(".chalkboard-card");
    if (!board || !isDesktopHover()) return null;

    var canvas = board.querySelector(":scope > .season-board-canvas");
    if (!canvas) {
      canvas = doc.createElement("canvas");
      canvas.className = "season-board-canvas";
      canvas.setAttribute("aria-hidden", "true");
      board.appendChild(canvas);
    }

    var ctx = null;
    try { ctx = canvas.getContext("2d"); } catch (_) { return null; }
    if (!ctx) return null;

    var drops = [], rafId = 0, w = 0, h = 0, lastSpawn = 0;

    var resize = function () {
      var rect = board.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      w = Math.floor(rect.width);
      h = Math.floor(rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    var tick = function () {
      rafId = 0;
      if (!isHighActive() || doc.hidden || drops.length === 0) {
        drops = [];
        if (w && h) ctx.clearRect(0, 0, w, h);
        return;
      }

      ctx.clearRect(0, 0, w, h);
      var alive = [];
      for (var i = 0; i < drops.length; i++) {
        var d = drops[i];
        d.x += d.vx + Math.sin(d.phase + d.life * 8) * d.sway;
        d.y += d.vy;
        d.vy += d.grav;
        d.rot += d.vrot;
        d.life -= d.decay;

        if (d.life > 0.02 && d.y < h + 14) {
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.rotate(d.rot);
          ctx.fillStyle = "rgba(" + d.rgb + "," + Math.min(1, d.life).toFixed(3) + ")";
          ctx.beginPath();
          if (d.shape === "petal") ctx.ellipse(0, 0, d.r * 1.4, d.r * 0.85, 0, 0, Math.PI * 2);
          else ctx.arc(0, 0, d.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          alive.push(d);
        }
      }

      drops = alive;
      if (drops.length > 0) rafId = win.requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, w, h);
    };

    var spawnAt = function (x, y) {
      if (!isHighActive() || doc.hidden) return;
      resize();
      if (!w || !h) return;

      var isCold = activeSeason === "winter" || activeSeason === "newyear";
      var count = isCold ? 6 : 3;
      for (var i = 0; i < count; i++) {
        if (isCold) {
          drops.push({
            x: x + (-16 + Math.random() * 32), y: Math.max(4, y + Math.random() * 6),
            vx: -0.45 + Math.random() * 0.9, vy: 0.35 + Math.random() * 0.7,
            grav: 0.022, sway: 0.25, r: 1.2 + Math.random() * 1.9,
            rot: 0, vrot: 0, phase: Math.random() * 6.28,
            life: 0.78 + Math.random() * 0.28, decay: 0.012 + Math.random() * 0.008,
            shape: "dot", rgb: activeSeason === "newyear" && i === 0 ? "254,240,138" : "239,246,255"
          });
        } else if (activeSeason === "spring" || activeSeason === "autumn") {
          var isSpring = activeSeason === "spring";
          drops.push({
            x: x + (-14 + Math.random() * 28), y: Math.max(8, y + Math.random() * 10),
            vx: -0.35 + Math.random() * 0.9, vy: 0.35 + Math.random() * 0.5,
            grav: isSpring ? 0.009 : 0.012, sway: 0.55, r: (isSpring ? 2.6 : 3) + Math.random() * 1.7,
            rot: Math.random() * 6.28, vrot: -0.05 + Math.random() * 0.1, phase: Math.random() * 6.28,
            life: 0.85 + Math.random() * 0.25, decay: 0.011 + Math.random() * 0.007,
            shape: "petal",
            rgb: isSpring ? (i % 2 === 0 ? "255,228,230" : "251,207,232") : (i % 2 === 0 ? "251,191,36" : "234,88,12")
          });
        } else {
          drops.push({
            x: x + (-12 + Math.random() * 24), y: Math.max(4, y + Math.random() * 6),
            vx: -0.2 + Math.random() * 0.4, vy: 0.25 + Math.random() * 0.45,
            grav: 0.018, sway: 0.1, r: 1.3 + Math.random() * 1.4,
            rot: 0, vrot: 0, phase: Math.random() * 6.28,
            life: 0.72 + Math.random() * 0.25, decay: 0.018 + Math.random() * 0.01,
            shape: "dot", rgb: "224,242,254"
          });
        }
      }

      if (drops.length > 60) drops = drops.slice(drops.length - 60);
      if (!rafId) rafId = win.requestAnimationFrame(tick);
    };

    board.addEventListener("pointermove", function (e) {
      if (!isHighActive()) return;
      var now = performance.now();
      if (now - lastSpawn < 115) return;
      var rect = board.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var y = e.clientY - rect.top;
      if (y <= 28 || (y <= 68 && (x <= 108 || x >= rect.width - 108))) {
        lastSpawn = now;
        spawnAt(x, y);
      }
    });

    board.addEventListener("pointerenter", function (e) {
      if (!isHighActive()) return;
      var rect = board.getBoundingClientRect();
      spawnAt(Math.max(24, Math.min(rect.width - 24, e.clientX - rect.left)), 10);
    });

    return {
      clear: function () {
        drops = [];
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
        if (w && h) ctx.clearRect(0, 0, w, h);
      }
    };
  }

  function mountPreviewBar() {
    if (previewBarEl) return;

    var bar = doc.createElement("div");
    bar.id = "season-preview-bar";
    bar.className = "season-preview-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Предпросмотр сезонов");

    var keys = ["auto", "winter", "newyear", "spring", "summer", "autumn"];
    for (var i = 0; i < keys.length; i++) {
      (function (key) {
        var btn = doc.createElement("button");
        btn.type = "button";
        btn.className = "season-preview-btn";
        btn.setAttribute("data-season-pick", key);
        btn.textContent = SEASON_LABELS[key];
        btn.addEventListener("click", function () {
          if (key === "auto") {
            overrideSeason = null;
            overrideTime = null;
          } else if (key === "summer" && overrideSeason === "summer") {
            overrideTime = activeTime === "evening" ? "day" : "evening";
          } else {
            overrideSeason = key;
            overrideTime = null;
          }
          applySeasonState(true);
        });
        bar.appendChild(btn);
      })(keys[i]);
    }

    doc.body.appendChild(bar);
    previewBarEl = bar;
    syncPreviewBarButtons();
  }

  function syncPreviewBarButtons() {
    if (!previewBarEl) return;
    var btns = previewBarEl.querySelectorAll(".season-preview-btn");
    var currentKey = overrideSeason || "auto";
    for (var i = 0; i < btns.length; i++) {
      var k = btns[i].getAttribute("data-season-pick");
      btns[i].classList.toggle("active", k === currentKey);
      if (k === "summer") {
        btns[i].textContent =
          overrideSeason === "summer" && activeTime === "evening" ? "Лето (вечер)" : "Лето";
      }
    }
  }

  function applySeasonState(userTriggered) {
    activeSeason = overrideSeason || detectCalendarSeason();
    activeTime = overrideTime || detectDayTime();

    doc.documentElement.setAttribute("data-season", activeSeason);
    doc.documentElement.setAttribute("data-season-time", activeTime);

    if (garlandCtrl) garlandCtrl.sync();
    if (heroSeasonCtrl) heroSeasonCtrl.sync();
    if (boardSeasonCtrl && !isHighActive()) boardSeasonCtrl.clear();
    syncPreviewBarButtons();

    if (userTriggered) {
      var label = SEASON_LABELS[activeSeason] || activeSeason;
      if (activeSeason === "summer" && activeTime === "evening") {
        label = "Лето (вечерние светлячки)";
      }
      notifyToast(
        overrideSeason ? "Сезон (предпросмотр): " + label : "Сезон: Авто (" + label + ")"
      );
    }
  }

  function bootSeasons() {
    var query = readQueryOverride();
    if (query.season) overrideSeason = query.season;

    injectFocalSurfaceOrnaments();
    garlandCtrl = buildGarlandController();
    heroSeasonCtrl = buildHeroSeasonCanvas();
    boardSeasonCtrl = buildChalkboardSeasonInteraction();

    if (query.hasParam) mountPreviewBar();
    applySeasonState(false);

    win.addEventListener("yambirno:gfxchange", function () { applySeasonState(false); });

    if (doc.body && typeof win.MutationObserver === "function") {
      new win.MutationObserver(function () { applySeasonState(false); }).observe(doc.body, {
        attributes: true,
        attributeFilter: ["class"]
      });
    }
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", bootSeasons);
  } else {
    bootSeasons();
  }

  win.YambirnoSeasons = {
    getSeason: function () { return activeSeason; },
    setSeason: function (name, timeMode) {
      if (name === "auto" || !name) {
        overrideSeason = null;
        overrideTime = null;
      } else if (VALID_SEASONS.indexOf(name) !== -1) {
        overrideSeason = name;
        overrideTime = timeMode === "day" || timeMode === "evening" ? timeMode : null;
      }
      applySeasonState(true);
    },
    showPreviewBar: mountPreviewBar
  };
})(window, document);
