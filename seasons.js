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
  var BULB_RGB = {
    gold: "253,224,71",
    ice: "125,211,252",
    pearl: "255,247,237",
    ruby: "251,113,133",
    emerald: "52,211,153"
  };
  var GARLAND_COUNT = 19;

  var activeSeason = "winter";
  var activeTime = "day";
  var overrideSeason = null;
  var overrideTime = null;
  var previewBarEl = null;
  var garlandCtrl = null;
  var heroCtrl = null;
  var surfaceCtrls = [];
  var resizeTimer = 0;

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

  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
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

  function drawFourPointSparkle(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.quadraticCurveTo(0, 0, 0, r);
    ctx.quadraticCurveTo(0, 0, -r, 0);
    ctx.quadraticCurveTo(0, 0, 0, -r);
    ctx.fill();
    ctx.restore();
  }

  /* ========================================================================
     1. Pre-rendered 6-Point Crystalline Snowflake Sprites (60 fps Hero)
     ======================================================================== */

  function createSnowflakeSprites() {
    var sprites = [];
    for (var type = 0; type < 3; type++) {
      var size = type === 2 ? 44 : 36;
      var c = doc.createElement("canvas");
      c.width = size;
      c.height = size;
      var ctx = c.getContext("2d");
      if (!ctx) continue;
      var cx = size / 2;
      var cy = size / 2;

      if (type === 2) {
        var bg = ctx.createRadialGradient(cx, cy, 1, cx, cy, cx - 2);
        bg.addColorStop(0, "rgba(255,255,255,0.95)");
        bg.addColorStop(0.45, "rgba(224,242,254,0.62)");
        bg.addColorStop(0.8, "rgba(147,197,253,0.18)");
        bg.addColorStop(1, "rgba(147,197,253,0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var r = cx - 4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = "rgba(30, 64, 175, 0.34)";
        ctx.shadowBlur = 3.5;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
        ctx.lineCap = "round";

        for (var arm = 0; arm < 6; arm++) {
          ctx.save();
          ctx.rotate((arm * Math.PI) / 3);
          ctx.lineWidth = type === 0 ? 1.55 : 1.25;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -r);
          ctx.stroke();

          ctx.lineWidth = 1.05;
          var b1 = r * 0.45;
          var b2 = r * 0.72;
          var l1 = type === 0 ? r * 0.32 : r * 0.25;
          var l2 = type === 0 ? r * 0.22 : r * 0.18;

          ctx.beginPath();
          ctx.moveTo(0, -b1);
          ctx.lineTo(-l1 * 0.85, -b1 - l1 * 0.55);
          ctx.moveTo(0, -b1);
          ctx.lineTo(l1 * 0.85, -b1 - l1 * 0.55);
          ctx.moveTo(0, -b2);
          ctx.lineTo(-l2 * 0.85, -b2 - l2 * 0.55);
          ctx.moveTo(0, -b2);
          ctx.lineTo(l2 * 0.85, -b2 - l2 * 0.55);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(0, 0, type === 0 ? 2.2 : 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      sprites.push(c);
    }
    return sprites;
  }

  /* ========================================================================
     2. Procedural Snow-Covered Decorated Christmas Tree (Cached + Live Lights)
     ======================================================================== */

  function createTreeModel(width, height, decorated, seed) {
    var c = doc.createElement("canvas");
    var dpr = Math.min(win.devicePixelRatio || 1, 1.5);
    c.width = Math.max(1, Math.floor(width * dpr));
    c.height = Math.max(1, Math.floor(height * dpr));
    var ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var rng = makeRng(seed);
    var cx = width * 0.5;
    var topY = height * 0.09;
    var baseY = height * 0.94;
    var treeH = baseY - topY;
    var maxHalfW = width * 0.44;
    var lights = [];

    var aura = ctx.createRadialGradient(cx, topY + treeH * 0.48, 8, cx, topY + treeH * 0.52, maxHalfW * 1.25);
    if (decorated) {
      aura.addColorStop(0, "rgba(251, 191, 36, 0.24)");
      aura.addColorStop(0.5, "rgba(56, 189, 248, 0.12)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    } else {
      aura.addColorStop(0, "rgba(186, 230, 253, 0.22)");
      aura.addColorStop(0.55, "rgba(96, 165, 250, 0.08)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    }
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    var moundGrad = ctx.createRadialGradient(cx, baseY + 6, 4, cx, baseY + 8, maxHalfW * 0.95);
    moundGrad.addColorStop(0, "rgba(240, 249, 255, 0.85)");
    moundGrad.addColorStop(0.55, "rgba(186, 230, 253, 0.42)");
    moundGrad.addColorStop(1, "rgba(147, 197, 253, 0)");
    ctx.fillStyle = moundGrad;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 4, maxHalfW * 0.92, height * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#2b1c12";
    ctx.fillRect(cx - width * 0.045, baseY - height * 0.08, width * 0.09, height * 0.1);

    var tiers = 7;
    var baubles = [];

    for (var t = tiers - 1; t >= 0; t--) {
      var frac = t / (tiers - 1);
      var yBottom = topY + treeH * (0.18 + frac * 0.78);
      var tierH = treeH * (0.21 + frac * 0.06);
      var yTop = yBottom - tierH;
      var halfW = maxHalfW * (0.24 + frac * 0.78);
      var tufts = 5 + Math.floor(frac * 5);

      var pineGrad = ctx.createLinearGradient(cx, yTop, cx, yBottom);
      pineGrad.addColorStop(0, "#14533c");
      pineGrad.addColorStop(0.55, "#0a3326");
      pineGrad.addColorStop(1, "#041c15");
      ctx.fillStyle = pineGrad;

      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.lineTo(cx + halfW, yBottom - 4);
      for (var k = tufts; k >= 0; k--) {
        var u = k / tufts;
        var px = cx - halfW + u * halfW * 2;
        var droop = Math.sin(u * Math.PI) * 9 + (rng() - 0.5) * 4;
        var tipY = yBottom + droop;
        var notchX = px - (halfW / tufts);
        ctx.quadraticCurveTo(px, tipY + 4, notchX, tipY - 5);
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(52, 211, 153, 0.24)";
      ctx.lineWidth = 1.2;
      for (var n = 0; n < tufts + 3; n++) {
        var nu = n / (tufts + 2);
        var bx = cx - halfW * 0.92 + nu * halfW * 1.84;
        var by = yTop + tierH * (0.35 + Math.abs(nu - 0.5) * 1.05);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + (nu - 0.5) * 14, by + 7);
        ctx.stroke();
      }

      var snowPads = 3 + Math.floor(frac * 4);
      for (var sp = 0; sp < snowPads; sp++) {
        var su = (sp + 0.5) / snowPads;
        var sx = cx - halfW * 0.88 + su * halfW * 1.76;
        var sy = yBottom - 5 + Math.sin(su * Math.PI) * 5 - (1 - Math.abs(su - 0.5) * 2) * 3;
        var srX = (halfW / snowPads) * (0.78 + rng() * 0.28);
        var srY = 4.5 + frac * 3.5 + rng() * 2;

        ctx.fillStyle = "rgba(6, 20, 38, 0.34)";
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2.4, srX * 0.96, srY * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();

        var sg = ctx.createLinearGradient(sx, sy - srY, sx, sy + srY);
        sg.addColorStop(0, "rgba(255, 255, 255, 0.96)");
        sg.addColorStop(0.6, "rgba(224, 242, 254, 0.92)");
        sg.addColorStop(1, "rgba(147, 197, 253, 0.78)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.ellipse(sx, sy, srX, srY, (su - 0.5) * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }

      if (decorated && t >= 1) {
        var gx1 = cx - halfW * 0.78;
        var gy1 = yBottom - tierH * 0.36;
        var gx2 = cx + halfW * 0.82;
        var gy2 = yBottom - tierH * 0.14;
        var gcx = (gx1 + gx2) * 0.5;
        var gcy = Math.max(gy1, gy2) + 12 + frac * 10;

        ctx.strokeStyle = "rgba(253, 224, 71, 0.45)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(gx1, gy1);
        ctx.quadraticCurveTo(gcx, gcy, gx2, gy2);
        ctx.stroke();

        var bulbsOnSwag = 4 + Math.floor(frac * 4);
        for (var b = 0; b < bulbsOnSwag; b++) {
          var bt = (b + 0.5) / bulbsOnSwag;
          var omt = 1 - bt;
          var lx = omt * omt * gx1 + 2 * omt * bt * gcx + bt * bt * gx2;
          var ly = omt * omt * gy1 + 2 * omt * bt * gcy + bt * bt * gy2;
          lights.push({
            x: lx,
            y: ly,
            tone: GARLAND_TONES[(t * 3 + b) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.6 + rng() * 2.1,
            r: 2.3 + rng() * 1.4
          });
        }

        var baubleCount = 2 + Math.floor(frac * 3);
        for (var bb = 0; bb < baubleCount; bb++) {
          var bu = (bb + 0.5 + (rng() - 0.5) * 0.3) / baubleCount;
          baubles.push({
            x: cx - halfW * 0.66 + bu * halfW * 1.32,
            y: yBottom - tierH * (0.22 + rng() * 0.36),
            r: 4 + frac * 2.4 + rng() * 1.5,
            tone: bb % 3 === 0 ? "ruby" : bb % 3 === 1 ? "gold" : "ice"
          });
        }
      }
    }

    for (var bi = 0; bi < baubles.length; bi++) {
      var bo = baubles[bi];
      ctx.save();
      ctx.fillStyle = "rgba(4, 12, 24, 0.38)";
      ctx.beginPath();
      ctx.arc(bo.x + 1, bo.y + 1.8, bo.r, 0, Math.PI * 2);
      ctx.fill();

      var bg2 = ctx.createRadialGradient(bo.x - bo.r * 0.32, bo.y - bo.r * 0.32, bo.r * 0.12, bo.x, bo.y, bo.r);
      if (bo.tone === "ruby") {
        bg2.addColorStop(0, "#fff1f2");
        bg2.addColorStop(0.35, "#fb7185");
        bg2.addColorStop(0.8, "#be123c");
        bg2.addColorStop(1, "#4c0519");
      } else if (bo.tone === "gold") {
        bg2.addColorStop(0, "#ffffff");
        bg2.addColorStop(0.35, "#fde047");
        bg2.addColorStop(0.8, "#d97706");
        bg2.addColorStop(1, "#78350f");
      } else {
        bg2.addColorStop(0, "#f0f9ff");
        bg2.addColorStop(0.35, "#7dd3fc");
        bg2.addColorStop(0.8, "#1d4ed8");
        bg2.addColorStop(1, "#1e1b4b");
      }
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.arc(bo.x, bo.y, bo.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fde047";
      ctx.fillRect(bo.x - bo.r * 0.28, bo.y - bo.r - 1.5, bo.r * 0.56, 2.2);
      ctx.restore();
    }

    var starPos = { x: cx, y: topY - 2 };
    if (decorated) {
      var stg = ctx.createRadialGradient(cx, topY, 2, cx, topY, width * 0.14);
      stg.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      stg.addColorStop(0.35, "rgba(254, 240, 138, 0.65)");
      stg.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = stg;
      ctx.beginPath();
      ctx.arc(cx, topY, width * 0.14, 0, Math.PI * 2);
      ctx.fill();
      drawFourPointSparkle(ctx, cx, topY, width * 0.095, "#fef08a");
      drawFourPointSparkle(ctx, cx, topY, width * 0.055, "#ffffff");
    }

    return {
      canvas: c,
      w: width,
      h: height,
      lights: lights,
      star: decorated ? starPos : null
    };
  }

  function paintTreeLiveLights(ctx, tree, offsetX, offsetY, t, alphaMul) {
    if (!tree) return;
    ctx.save();
    ctx.globalAlpha = alphaMul;
    ctx.drawImage(tree.canvas, offsetX, offsetY, tree.w, tree.h);

    for (var i = 0; i < tree.lights.length; i++) {
      var l = tree.lights[i];
      var pulse = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * l.speed + l.phase), 2);
      var lx = offsetX + l.x;
      var ly = offsetY + l.y;
      var rgb = BULB_RGB[l.tone] || BULB_RGB.gold;
      var haloR = l.r * (3.2 + pulse * 3.4);

      var g = ctx.createRadialGradient(lx, ly, 0.4, lx, ly, haloR);
      g.addColorStop(0, "rgba(255,255,255," + (0.75 + pulse * 0.25).toFixed(3) + ")");
      g.addColorStop(0.3, "rgba(" + rgb + "," + (0.52 + pulse * 0.36).toFixed(3) + ")");
      g.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tree.star) {
      var sp = 0.65 + 0.35 * Math.sin(t * 2.8);
      drawFourPointSparkle(
        ctx,
        offsetX + tree.star.x,
        offsetY + tree.star.y,
        tree.w * (0.075 + sp * 0.03),
        "rgba(255, 251, 235, " + (0.65 + sp * 0.35).toFixed(3) + ")"
      );
    }
    ctx.restore();
  }
  /* ========================================================================
     3. Procedural Surface Art: 3D Snowcap & Icicles, Fractal Frost & Cracks,
        Badge Micro-Garlands, Blossoms, Macro Dew & Veined Autumn Leaves
     ======================================================================== */

  function drawSnowcapAndIcicles(ctx, w, h, seed, compact, sparklesOut) {
    var rng = makeRng(seed);
    var baseThick = compact ? 7 : 13;
    var step = 10;
    var pts = [];

    for (var x = 0; x <= w + step; x += step) {
      var u = Math.min(1, x / Math.max(1, w));
      var edgeBoost = Math.pow(Math.abs(u - 0.5) * 2, 2.2) * (compact ? 4.5 : 8.5);
      var wave =
        Math.sin(x * 0.032 + seed) * (compact ? 2.1 : 3.2) +
        Math.sin(x * 0.078 + seed * 1.7) * (compact ? 1.3 : 2.1) +
        Math.cos(x * 0.145) * 0.9;
      pts.push({ x: Math.min(w, x), y: Math.max(4, baseThick + edgeBoost + wave) });
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (var i = 0; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 5.5);
    ctx.lineTo(w, 0);
    ctx.closePath();
    var sh = ctx.createLinearGradient(0, 0, 0, baseThick + 16);
    sh.addColorStop(0, "rgba(2, 8, 23, 0.42)");
    sh.addColorStop(1, "rgba(2, 8, 23, 0)");
    ctx.fillStyle = sh;
    ctx.fill();

    var icicleCount = compact ? 5 : Math.max(6, Math.min(12, Math.floor(w / 85)));
    for (var ic = 0; ic < icicleCount; ic++) {
      var ix = ((ic + 0.35 + rng() * 0.45) / icicleCount) * w;
      var pIdx = Math.min(pts.length - 1, Math.floor(ix / step));
      var topY = pts[pIdx].y - 3;
      var icLen = (compact ? 10 : 14) + rng() * (compact ? 11 : 18);
      var halfBase = 2.4 + rng() * 2.2;

      var ig = ctx.createLinearGradient(ix, topY, ix, topY + icLen);
      ig.addColorStop(0, "rgba(240, 249, 255, 0.88)");
      ig.addColorStop(0.5, "rgba(186, 230, 253, 0.56)");
      ig.addColorStop(1, "rgba(255, 255, 255, 0.78)");
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.moveTo(ix - halfBase, topY);
      ctx.quadraticCurveTo(ix - halfBase * 0.35, topY + icLen * 0.62, ix, topY + icLen);
      ctx.quadraticCurveTo(ix + halfBase * 0.35, topY + icLen * 0.58, ix + halfBase, topY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(ix - halfBase * 0.4, topY + 2);
      ctx.lineTo(ix - 0.3, topY + icLen * 0.86);
      ctx.stroke();
      sparklesOut.push({ x: ix, y: topY + icLen - 1, r: 3.2 });
    }

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (var j = pts.length - 1; j >= 0; j--) ctx.lineTo(pts[j].x, pts[j].y);
    ctx.closePath();
    var bodyGrad = ctx.createLinearGradient(0, 0, 0, baseThick + 12);
    bodyGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    bodyGrad.addColorStop(0.55, "rgba(235, 245, 255, 0.94)");
    bodyGrad.addColorStop(0.88, "rgba(186, 230, 253, 0.86)");
    bodyGrad.addColorStop(1, "rgba(147, 197, 253, 0.72)");
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, 1.2);
    ctx.lineTo(w - 2, 1.2);
    ctx.stroke();

    for (var sp = 0; sp < Math.floor(w / 22); sp++) {
      var sx = rng() * w;
      var sy = 1.5 + rng() * (baseThick * 0.75);
      ctx.fillStyle = "rgba(255, 255, 255, " + (0.5 + rng() * 0.5).toFixed(2) + ")";
      ctx.fillRect(sx, sy, 1.4, 1.4);
      if (sp % 4 === 0) sparklesOut.push({ x: sx, y: sy, r: 2.8 });
    }
    ctx.restore();
  }

  function drawFractalFrostAndCracks(ctx, w, h, seed, intensity, sparklesOut) {
    var rng = makeRng(seed + 77);
    var curCorner = null;
    var corners = [
      { ox: 0, oy: 0, sx: 1, sy: 1 },
      { ox: w, oy: 0, sx: -1, sy: 1 },
      { ox: 0, oy: h, sx: 1, sy: -1 },
      { ox: w, oy: h, sx: -1, sy: -1 }
    ];

    var drawFern = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 4.5) return;
      var ex = x + Math.cos(ang) * len;
      var ey = y + Math.sin(ang) * len;
      ctx.strokeStyle = "rgba(224, 242, 254, " + (0.14 + depth * 0.14).toFixed(3) + ")";
      ctx.lineWidth = Math.max(0.45, depth * 0.45);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      var subLen = len * (0.52 + rng() * 0.14);
      var midX = x + (ex - x) * 0.56;
      var midY = y + (ey - y) * 0.56;
      drawFern(midX, midY, ang + 0.92, subLen * 0.72, depth - 1);
      drawFern(midX, midY, ang - 0.92, subLen * 0.72, depth - 1);
      drawFern(ex, ey, ang + (rng() - 0.5) * 0.25, subLen * 0.85, depth - 1);
    };

    var drawCrack = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 7) return;
      var curX = x, curY = y, curAng = ang;
      var pathPts = [{ x: curX, y: curY }];

      for (var s = 0; s < 3; s++) {
        var sl = (len / 3) * (0.75 + rng() * 0.5);
        curAng += (rng() - 0.5) * 0.52;
        curX += Math.cos(curAng) * sl;
        curY += Math.sin(curAng) * sl;
        pathPts.push({ x: curX, y: curY });
      }

      var passes = [
        { col: "rgba(125,211,252," + (0.12 + depth * 0.08).toFixed(3) + ")", lw: depth * 1.4 + 1.2, dx: 0, dy: 0 },
        { col: "rgba(4,12,30," + (0.28 + depth * 0.12).toFixed(3) + ")", lw: Math.max(0.7, depth * 0.65), dx: 1, dy: 1.3 },
        { col: "rgba(255,255,255," + (0.38 + depth * 0.2).toFixed(3) + ")", lw: Math.max(0.55, depth * 0.45), dx: 0, dy: 0 }
      ];
      for (var k = 0; k < passes.length; k++) {
        ctx.strokeStyle = passes[k].col;
        ctx.lineWidth = passes[k].lw;
        ctx.beginPath();
        ctx.moveTo(pathPts[0].x + passes[k].dx, pathPts[0].y + passes[k].dy);
        for (var p = 1; p < pathPts.length; p++) {
          ctx.lineTo(pathPts[p].x + passes[k].dx, pathPts[p].y + passes[k].dy);
        }
        ctx.stroke();
      }

      if (pathPts.length > 2) {
        var fork = pathPts[1];
        sparklesOut.push({
          x: curCorner.ox + curCorner.sx * fork.x,
          y: curCorner.oy + curCorner.sy * fork.y,
          r: 4.2
        });
        drawCrack(fork.x, fork.y, curAng + (rng() > 0.5 ? 0.65 : -0.65), len * 0.62, depth - 1);
      }
      drawCrack(curX, curY, curAng + (rng() - 0.5) * 0.4, len * 0.68, depth - 1);
    };

    var reach = Math.max(76, Math.min(180, Math.min(w, h) * (intensity > 0.8 ? 0.36 : 0.28)));
    var fernAngles = [0.16, 0.48, 0.82, 1.18, 1.42];

    for (var ci = 0; ci < corners.length; ci++) {
      var co = corners[ci];
      curCorner = co;
      var isBottom = ci >= 2;
      var localReach = isBottom ? reach * 0.82 : reach;

      ctx.save();
      ctx.translate(co.ox, co.oy);
      ctx.scale(co.sx, co.sy);

      var fog = ctx.createRadialGradient(0, 0, 4, 0, 0, localReach * 1.15);
      fog.addColorStop(0, "rgba(224,242,254," + (isBottom ? 0.34 : 0.46) + ")");
      fog.addColorStop(0.4, "rgba(186,230,253," + (isBottom ? 0.14 : 0.2) + ")");
      fog.addColorStop(0.75, "rgba(147,197,253,0.05)");
      fog.addColorStop(1, "rgba(147,197,253,0)");
      ctx.fillStyle = fog;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, localReach * 1.15, 0, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();

      var grainCount = Math.floor(localReach * 1.35);
      for (var g = 0; g < grainCount; g++) {
        var dist = Math.pow(rng(), 1.85) * localReach;
        var a = rng() * Math.PI * 0.5;
        var ga = (1 - dist / localReach) * (0.25 + rng() * 0.5);
        ctx.fillStyle = "rgba(240,249,255," + ga.toFixed(3) + ")";
        ctx.fillRect(Math.cos(a) * dist, Math.sin(a) * dist, 1.3, 1.3);
      }

      for (var f = 0; f < fernAngles.length; f++) {
        drawFern(2, 2, fernAngles[f] + (rng() - 0.5) * 0.08, localReach * (0.34 + rng() * 0.22), 3);
      }
      drawCrack(0, 12 + rng() * 14, 0.38 + rng() * 0.28, localReach * 0.64, 3);
      drawCrack(14 + rng() * 18, 0, 1.02 + rng() * 0.26, localReach * 0.58, 2);
      ctx.restore();
    }
  }

  function buildBadgeGarlandBulbs(ctx, w, seed, compact) {
    var swags = Math.max(2, Math.min(5, Math.round(w / 240)));
    var bulbs = [];
    var sag = compact ? 10 : 19;
    var topOff = compact ? 4 : 8;

    ctx.save();
    ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (var s = 0; s < swags; s++) {
      var x1 = (s / swags) * w;
      var x2 = ((s + 1) / swags) * w;
      var mx = (x1 + x2) * 0.5;
      if (s === 0) ctx.moveTo(x1, topOff);
      ctx.quadraticCurveTo(mx, topOff + sag * 1.45, x2, topOff);

      var perSwag = compact ? 4 : 5;
      for (var b = 0; b < perSwag; b++) {
        var bt = (b + 0.5) / perSwag;
        var omt = 1 - bt;
        var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
        var by = omt * omt * topOff + 2 * omt * bt * (topOff + sag * 1.45) + bt * bt * topOff;
        bulbs.push({
          x: bx, y: by + 3.5,
          tone: GARLAND_TONES[(s * 3 + b + seed) % GARLAND_TONES.length],
          phase: (s * 5 + b * 1.7) % 6.28,
          speed: 1.8 + ((b + s) % 3) * 0.65,
          r: compact ? 2.6 : 3.2
        });
      }
    }
    ctx.stroke();

    for (var i = 0; i < bulbs.length; i++) {
      var bl = bulbs[i];
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bl.x - 1.6, bl.y - 4.2, 3.2, 2.5);
      ctx.fillStyle = "rgba(" + BULB_RGB[bl.tone] + ",0.92)";
      ctx.beginPath();
      ctx.ellipse(bl.x, bl.y, bl.r * 0.85, bl.r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return bulbs;
  }

  function drawSpringBlossomCorners(ctx, w, h, seed) {
    var rng = makeRng(seed + 19);
    var drawFlower = function (fx, fy, sc) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(sc, sc);
      for (var p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI * 2) / 5);
        var pg = ctx.createRadialGradient(0, -6, 1, 0, -6, 8);
        pg.addColorStop(0, "#ffffff");
        pg.addColorStop(0.55, "#ffe4e6");
        pg.addColorStop(1, "#f9a8d4");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(0, -1);
        ctx.bezierCurveTo(-5.5, -5, -4, -12, 0, -11.5);
        ctx.bezierCurveTo(4, -12, 5.5, -5, 0, -1);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    var leaves = [{ x: 30, y: 14, a: -0.4 }, { x: 88, y: 34, a: 0.35 }, { x: 52, y: 50, a: 1.1 }];
    for (var side = 0; side < 2; side++) {
      ctx.save();
      if (side === 1) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      var bg = ctx.createRadialGradient(0, 0, 4, 0, 0, 140);
      bg.addColorStop(0, "rgba(251,207,232,0.22)");
      bg.addColorStop(1, "rgba(251,207,232,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 160, 120);

      ctx.strokeStyle = "rgba(180,160,150,0.72)";
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, 12); ctx.quadraticCurveTo(48, 16, 118, 36);
      ctx.moveTo(38, 18); ctx.quadraticCurveTo(56, 40, 62, 68);
      ctx.moveTo(74, 26); ctx.quadraticCurveTo(96, 14, 118, 10);
      ctx.stroke();

      for (var l = 0; l < leaves.length; l++) {
        ctx.save();
        ctx.translate(leaves[l].x, leaves[l].y);
        ctx.rotate(leaves[l].a);
        ctx.fillStyle = "rgba(134,239,172,0.72)";
        ctx.beginPath();
        ctx.ellipse(6, 0, 9, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawFlower(52, 22, 1.08);
      drawFlower(98, 16, 0.86);
      drawFlower(60, 62, 0.8);
      drawFlower(22, 34, 0.72 + rng() * 0.12);
      ctx.restore();
    }
  }

  function drawSummerDewAndFoliage(ctx, w, h, seed, sparklesOut) {
    var rng = makeRng(seed + 31);
    var dropCount = Math.max(5, Math.min(12, Math.floor(w / 72)));
    for (var i = 0; i < dropCount; i++) {
      var dx = ((i + 0.35 + rng() * 0.35) / dropCount) * w;
      var dy = 6 + rng() * 7;
      var rx = 3.2 + rng() * 3.4;
      var ry = rx * (0.72 + rng() * 0.15);

      ctx.fillStyle = "rgba(4,12,24,0.36)";
      ctx.beginPath();
      ctx.ellipse(dx + 1, dy + 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      var dg = ctx.createRadialGradient(dx - rx * 0.25, dy - ry * 0.3, 0.4, dx, dy, rx * 1.1);
      dg.addColorStop(0, "rgba(255,255,255,0.25)");
      dg.addColorStop(0.65, "rgba(186,230,253,0.45)");
      dg.addColorStop(1, "rgba(224,242,254,0.78)");
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(224,242,254,0.75)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(dx, dy, rx * 0.68, 0.2, Math.PI - 0.2);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(dx - rx * 0.34, dy - ry * 0.34, Math.max(1, rx * 0.26), 0, Math.PI * 2);
      ctx.fill();
      sparklesOut.push({ x: dx - rx * 0.34, y: dy - ry * 0.34, r: 2.5 });
    }

    var pts = [
      { x: 24, y: 14, a: -0.3, s: 1.1 }, { x: 64, y: 22, a: -0.2, s: 1 },
      { x: 98, y: 26, a: 0.15, s: 0.85 }, { x: 38, y: 46, a: 1.15, s: 0.95 }
    ];
    for (var side = 0; side < 2; side++) {
      ctx.save();
      if (side === 1) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      ctx.strokeStyle = "rgba(134,239,172,0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, 10); ctx.quadraticCurveTo(46, 18, 108, 28);
      ctx.moveTo(30, 16); ctx.quadraticCurveTo(44, 42, 46, 68);
      ctx.stroke();

      for (var k = 0; k < pts.length; k++) {
        var pt = pts[k];
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.a);
        ctx.scale(pt.s, pt.s);
        var lg = ctx.createLinearGradient(0, -5, 18, 5);
        lg.addColorStop(0, "rgba(74,222,128,0.62)");
        lg.addColorStop(1, "rgba(187,247,208,0.45)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.quadraticCurveTo(9, -8, 20, 0); ctx.quadraticCurveTo(9, 8, 0, 0);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.28)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(2, 0); ctx.lineTo(17, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawAutumnLeafCorners(ctx, w, h) {
    var drawMaple = function (lx, ly, sz, rot, c1, c2) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      var lg = ctx.createLinearGradient(-sz, -sz, sz, sz);
      lg.addColorStop(0, c1);
      lg.addColorStop(1, c2);
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.32, -sz * 0.3); ctx.lineTo(sz * 0.96, -sz * 0.36);
      ctx.lineTo(sz * 0.46, sz * 0.12); ctx.lineTo(sz * 0.72, sz * 0.82); ctx.lineTo(0, sz * 0.46);
      ctx.lineTo(-sz * 0.72, sz * 0.82); ctx.lineTo(-sz * 0.46, sz * 0.12); ctx.lineTo(-sz * 0.96, -sz * 0.36);
      ctx.lineTo(-sz * 0.32, -sz * 0.3); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255,247,237,0.32)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(0, sz * 0.45); ctx.lineTo(0, -sz * 0.75);
      ctx.moveTo(0, 0); ctx.lineTo(sz * 0.55, -sz * 0.2);
      ctx.moveTo(0, 0); ctx.lineTo(-sz * 0.55, -sz * 0.2);
      ctx.stroke();
      ctx.restore();
    };

    for (var side = 0; side < 2; side++) {
      ctx.save();
      if (side === 1) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      var ag = ctx.createRadialGradient(0, 0, 4, 0, 0, 145);
      ag.addColorStop(0, "rgba(251,191,36,0.24)");
      ag.addColorStop(1, "rgba(251,191,36,0)");
      ctx.fillStyle = ag;
      ctx.fillRect(0, 0, 160, 120);
      drawMaple(32, 24, 18, 0.25, "rgba(251,191,36,0.86)", "rgba(234,88,12,0.78)");
      drawMaple(78, 18, 14, -0.35, "rgba(245,158,11,0.8)", "rgba(185,28,28,0.72)");
      drawMaple(22, 56, 13, 0.7, "rgba(253,224,71,0.76)", "rgba(217,119,6,0.74)");
      drawMaple(56, 44, 11, -0.15, "rgba(234,88,12,0.7)", "rgba(153,27,27,0.68)");
      ctx.restore();
    }
  }

  /* ========================================================================
     4. Surface Controller (Frost, Cracks, Snow, Badge Garlands, Bg Trees)
     ======================================================================== */

  function createSurfaceController(host, config) {
    if (!host) return null;

    var artCanvas = host.querySelector(":scope > .season-surface-canvas:not([data-role='tree'])");
    if (!artCanvas) {
      artCanvas = doc.createElement("canvas");
      artCanvas.className = "season-surface-canvas";
      artCanvas.setAttribute("aria-hidden", "true");
      host.appendChild(artCanvas);
    }

    var glintCanvas = host.querySelector(":scope > .season-glint-canvas");
    if (!glintCanvas) {
      glintCanvas = doc.createElement("canvas");
      glintCanvas.className = "season-glint-canvas";
      glintCanvas.setAttribute("aria-hidden", "true");
      host.appendChild(glintCanvas);
    }

    var treeCanvas = null, treeCtx = null;
    if (config.withBgTrees) {
      treeCanvas = host.querySelector(":scope > .season-surface-canvas[data-role='tree']");
      if (!treeCanvas) {
        treeCanvas = doc.createElement("canvas");
        treeCanvas.className = "season-surface-canvas is-ready";
        treeCanvas.setAttribute("data-role", "tree");
        treeCanvas.setAttribute("aria-hidden", "true");
        treeCanvas.style.zIndex = "1";
        host.prepend(treeCanvas);
      }
      try { treeCtx = treeCanvas.getContext("2d"); } catch (_) {}
    }

    var artCtx = null, glintCtx = null;
    try {
      artCtx = artCanvas.getContext("2d");
      glintCtx = glintCanvas.getContext("2d");
    } catch (_) { return null; }
    if (!artCtx || !glintCtx) return null;

    var w = 0, h = 0, dpr = 1, rafId = 0, lastSpawn = 0;
    var sparkles = [], badgeBulbs = [], bgTrees = [], drops = [];
    var cursorX = -999, cursorY = -999, isHovered = false, isVisible = true;

    var renderStaticArt = function () {
      if (isReducedOrLite()) {
        artCanvas.classList.remove("is-ready");
        if (treeCtx && w && h) treeCtx.clearRect(0, 0, w, h);
        return;
      }

      var rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      w = Math.floor(rect.width);
      h = Math.floor(rect.height);

      artCanvas.width = Math.floor(w * dpr);
      artCanvas.height = Math.floor(h * dpr);
      artCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      artCtx.clearRect(0, 0, w, h);

      glintCanvas.width = Math.floor(w * dpr);
      glintCanvas.height = Math.floor(h * dpr);
      glintCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      glintCtx.clearRect(0, 0, w, h);

      sparkles = [];
      badgeBulbs = [];
      bgTrees = [];

      if (activeSeason === "winter" || activeSeason === "newyear") {
        if (!config.lightTopOnly) {
          drawFractalFrostAndCracks(artCtx, w, h, config.seed, config.compact ? 0.75 : 1, sparkles);
        }
        drawSnowcapAndIcicles(artCtx, w, h, config.seed, config.compact || config.lightTopOnly, sparkles);
        if (activeSeason === "newyear" && config.garland) {
          badgeBulbs = buildBadgeGarlandBulbs(artCtx, w, config.seed, config.compact || config.lightTopOnly);
        }
      } else if (!config.lightTopOnly) {
        if (activeSeason === "spring") drawSpringBlossomCorners(artCtx, w, h, config.seed);
        else if (activeSeason === "summer") drawSummerDewAndFoliage(artCtx, w, h, config.seed, sparkles);
        else if (activeSeason === "autumn") drawAutumnLeafCorners(artCtx, w, h);
      }

      if (treeCanvas && treeCtx) {
        treeCanvas.width = Math.floor(w * dpr);
        treeCanvas.height = Math.floor(h * dpr);
        treeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        treeCtx.clearRect(0, 0, w, h);

        if ((activeSeason === "newyear" || activeSeason === "winter") && w >= 520) {
          var th = Math.min(h * 0.92, 310);
          var tw = th * 0.72;
          var deco = activeSeason === "newyear";
          var leftTree = createTreeModel(tw, th, deco, config.seed + 501);
          var rightTree = createTreeModel(tw * 0.92, th * 0.92, deco, config.seed + 709);
          if (leftTree) bgTrees.push({ tree: leftTree, x: -tw * 0.16, y: h - th + 8, alpha: deco ? 0.82 : 0.48 });
          if (rightTree) bgTrees.push({ tree: rightTree, x: w - tw * 0.76, y: h - th * 0.92 + 8, alpha: deco ? 0.78 : 0.45 });
          for (var bt = 0; bt < bgTrees.length; bt++) {
            paintTreeLiveLights(treeCtx, bgTrees[bt].tree, bgTrees[bt].x, bgTrees[bt].y, 0, bgTrees[bt].alpha);
          }
        }
      }
      artCanvas.classList.add("is-ready");
    };

    var needsLiveLoop = function () {
      if (!isHighActive() || !isVisible || doc.hidden) return false;
      return drops.length > 0 || isHovered || badgeBulbs.length > 0 || (bgTrees.length > 0 && activeSeason === "newyear");
    };

    var tickLive = function (ts) {
      rafId = 0;
      if (!needsLiveLoop()) {
        if (w && h) glintCtx.clearRect(0, 0, w, h);
        return;
      }

      var t = ts * 0.001;
      glintCtx.clearRect(0, 0, w, h);

      for (var b = 0; b < badgeBulbs.length; b++) {
        var bl = badgeBulbs[b];
        var pulse = 0.5 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * bl.speed + bl.phase), 2);
        var distBoost = 0;
        if (isHovered) {
          var bdx = bl.x - cursorX, bdy = bl.y - cursorY;
          var bd = Math.sqrt(bdx * bdx + bdy * bdy);
          if (bd < 95) distBoost = (1 - bd / 95) * 0.55;
        }
        var hr = bl.r * (3.6 + (pulse + distBoost) * 3.8);
        var rgb = BULB_RGB[bl.tone] || BULB_RGB.gold;
        var gg = glintCtx.createRadialGradient(bl.x, bl.y, 0.5, bl.x, bl.y, hr);
        gg.addColorStop(0, "rgba(255,255,255," + Math.min(1, 0.72 + pulse * 0.28).toFixed(3) + ")");
        gg.addColorStop(0.32, "rgba(" + rgb + "," + Math.min(0.95, 0.46 + (pulse + distBoost) * 0.42).toFixed(3) + ")");
        gg.addColorStop(1, "rgba(" + rgb + ",0)");
        glintCtx.fillStyle = gg;
        glintCtx.beginPath();
        glintCtx.arc(bl.x, bl.y, hr, 0, Math.PI * 2);
        glintCtx.fill();
      }

      if (treeCtx && bgTrees.length > 0 && activeSeason === "newyear") {
        treeCtx.clearRect(0, 0, w, h);
        for (var bt = 0; bt < bgTrees.length; bt++) {
          paintTreeLiveLights(treeCtx, bgTrees[bt].tree, bgTrees[bt].x, bgTrees[bt].y, t, bgTrees[bt].alpha);
        }
      }

      if (isHovered && sparkles.length > 0) {
        for (var s = 0; s < sparkles.length; s++) {
          var sp = sparkles[s];
          var sdx = sp.x - cursorX, sdy = sp.y - cursorY, d2 = sdx * sdx + sdy * sdy;
          if (d2 < 24000) {
            var prox = 1 - Math.sqrt(d2) / 155;
            var tw = 0.5 + 0.5 * Math.sin(t * 7 + s * 2.1);
            drawFourPointSparkle(
              glintCtx, sp.x, sp.y,
              sp.r * (0.9 + prox * 1.45) * (0.65 + tw * 0.5),
              "rgba(255,255,255," + (prox * 0.92).toFixed(3) + ")"
            );
          }
        }
      }

      if (drops.length > 0) {
        var alive = [];
        for (var i = 0; i < drops.length; i++) {
          var d = drops[i];
          d.x += d.vx + Math.sin(d.phase + d.life * 7) * d.sway;
          d.y += d.vy;
          d.vy += d.grav;
          d.rot += d.vrot;
          d.life -= d.decay;
          if (d.life > 0.02 && d.y < h + 14) {
            glintCtx.save();
            glintCtx.translate(d.x, d.y);
            glintCtx.rotate(d.rot);
            glintCtx.fillStyle = "rgba(" + d.rgb + "," + Math.min(1, d.life).toFixed(3) + ")";
            glintCtx.beginPath();
            if (d.shape === "petal") glintCtx.ellipse(0, 0, d.r * 1.45, d.r * 0.82, 0, 0, Math.PI * 2);
            else glintCtx.arc(0, 0, d.r, 0, Math.PI * 2);
            glintCtx.fill();
            glintCtx.restore();
            alive.push(d);
          }
        }
        drops = alive;
      }

      if (needsLiveLoop()) rafId = win.requestAnimationFrame(tickLive);
    };

    var wake = function () {
      if (!rafId && needsLiveLoop()) rafId = win.requestAnimationFrame(tickLive);
    };

    var spawnShake = function (x, y) {
      if (!isHighActive() || doc.hidden) return;
      var isCold = activeSeason === "winter" || activeSeason === "newyear";
      var count = isCold ? 7 : 3;
      for (var i = 0; i < count; i++) {
        if (isCold) {
          drops.push({
            x: x + (-18 + Math.random() * 36), y: Math.max(6, y + Math.random() * 8),
            vx: -0.5 + Math.random(), vy: 0.4 + Math.random() * 0.75,
            grav: 0.024, sway: 0.28, r: 1.2 + Math.random() * 2, rot: 0, vrot: 0,
            phase: Math.random() * 6.28, life: 0.82 + Math.random() * 0.25, decay: 0.013 + Math.random() * 0.008,
            shape: "dot", rgb: activeSeason === "newyear" && i % 3 === 0 ? "254,240,138" : "240,249,255"
          });
        } else if (activeSeason === "spring" || activeSeason === "autumn") {
          var isSp = activeSeason === "spring";
          drops.push({
            x: x + (-14 + Math.random() * 28), y: Math.max(8, y + Math.random() * 10),
            vx: -0.35 + Math.random() * 0.9, vy: 0.35 + Math.random() * 0.5,
            grav: isSp ? 0.009 : 0.012, sway: 0.58, r: (isSp ? 2.8 : 3.2) + Math.random() * 1.6,
            rot: Math.random() * 6.28, vrot: -0.05 + Math.random() * 0.1, phase: Math.random() * 6.28,
            life: 0.86 + Math.random() * 0.24, decay: 0.011 + Math.random() * 0.007, shape: "petal",
            rgb: isSp ? (i % 2 === 0 ? "255,228,230" : "251,207,232") : (i % 2 === 0 ? "251,191,36" : "234,88,12")
          });
        } else {
          drops.push({
            x: x + (-12 + Math.random() * 24), y: Math.max(5, y + Math.random() * 6),
            vx: -0.2 + Math.random() * 0.4, vy: 0.3 + Math.random() * 0.45,
            grav: 0.02, sway: 0.1, r: 1.4 + Math.random() * 1.4, rot: 0, vrot: 0,
            phase: Math.random() * 6.28, life: 0.72 + Math.random() * 0.24, decay: 0.018 + Math.random() * 0.01,
            shape: "dot", rgb: "224,242,254"
          });
        }
      }
      if (drops.length > 64) drops = drops.slice(drops.length - 64);
      wake();
    };

    if (isDesktopHover()) {
      host.addEventListener("pointermove", function (e) {
        if (!isHighActive()) return;
        var rect = host.getBoundingClientRect();
        cursorX = e.clientX - rect.left;
        cursorY = e.clientY - rect.top;
        isHovered = true;
        wake();
        var now = performance.now();
        if (now - lastSpawn > 110 && (cursorY <= 28 || (cursorY <= 74 && (cursorX <= 115 || cursorX >= rect.width - 115)))) {
          lastSpawn = now;
          spawnShake(cursorX, cursorY);
        }
      });
      host.addEventListener("pointerleave", function () {
        isHovered = false;
        cursorX = -999;
        cursorY = -999;
      });
    }

    if ("IntersectionObserver" in win) {
      new win.IntersectionObserver(function (entries) {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        if (isVisible) wake();
        else if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
      }, { threshold: 0.01 }).observe(host);
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden && rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
      else wake();
    });

    return {
      sync: function () {
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
        drops = [];
        renderStaticArt();
        wake();
      }
    };
  }
  /* ========================================================================
     5. New Year Interactive Pendulum Garland + Falling Sparks on Hover
     ======================================================================== */

  function computeGarlandArchY(t) {
    var local = (t * 4) % 1;
    return 3 + 4 * local * (1 - local) * 14;
  }

  function buildGarlandController() {
    var header = doc.querySelector(".site-header");
    if (!header) return null;

    var container = null, sparkCanvas = null, sparkCtx = null;
    var bulbs = [], sparks = [];
    var rafId = 0, lastTs = 0, lastPointerX = 0, lastPointerTs = 0, sw = 0, sh = 110;

    var resizeSpark = function () {
      if (!sparkCanvas || !container) return;
      var rect = container.getBoundingClientRect();
      if (!rect.width) return;
      var dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      sw = Math.floor(rect.width);
      sparkCanvas.width = Math.floor(sw * dpr);
      sparkCanvas.height = Math.floor(sh * dpr);
      sparkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    var resetBulbs = function () {
      if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
      sparks = [];
      if (sparkCtx && sw) sparkCtx.clearRect(0, 0, sw, sh);
      for (var i = 0; i < bulbs.length; i++) {
        bulbs[i].angle = bulbs[i].vel = bulbs[i].boost = 0;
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
        b.vel += (-94 * b.angle - 4.2 * b.vel) * dt;
        b.angle += b.vel * dt;
        b.boost = Math.max(0, b.boost - dt * 1.35);

        if (Math.abs(b.angle) > 0.08 || Math.abs(b.vel) > 0.15 || b.boost > 0.01) {
          moving = true;
          b.el.style.setProperty("--bulb-angle", b.angle.toFixed(2) + "deg");
          b.el.style.setProperty("--bulb-boost", b.boost.toFixed(3));
        } else if (b.dirty) {
          b.angle = b.vel = b.boost = 0;
          b.dirty = false;
          b.el.style.setProperty("--bulb-angle", "0deg");
          b.el.style.setProperty("--bulb-boost", "0");
        }
      }

      if (sparkCtx && sparks.length > 0) {
        sparkCtx.clearRect(0, 0, sw, sh);
        var alive = [];
        for (var s = 0; s < sparks.length; s++) {
          var sp = sparks[s];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vy += 0.045;
          sp.life -= sp.decay;
          if (sp.life > 0.02 && sp.y < sh) {
            drawFourPointSparkle(sparkCtx, sp.x, sp.y, sp.r * sp.life, "rgba(" + sp.rgb + "," + sp.life.toFixed(3) + ")");
            alive.push(sp);
          }
        }
        sparks = alive;
        if (sparks.length > 0) moving = true;
        else sparkCtx.clearRect(0, 0, sw, sh);
      }

      if (moving) rafId = win.requestAnimationFrame(stepPhysics);
    };

    var impulseBulb = function (index, velocity, boostVal, emitSparks) {
      if (index < 0 || index >= bulbs.length) return;
      var b = bulbs[index];
      b.vel = Math.max(-290, Math.min(290, b.vel + velocity));
      b.boost = Math.max(b.boost, boostVal);
      b.dirty = true;

      if (emitSparks && sparkCtx) {
        resizeSpark();
        var bx = ((index + 0.5) / GARLAND_COUNT) * sw;
        var by = computeGarlandArchY((index + 0.5) / GARLAND_COUNT) + 18;
        var rgb = BULB_RGB[b.tone] || BULB_RGB.gold;
        for (var k = 0; k < 6; k++) {
          sparks.push({
            x: bx + (-6 + Math.random() * 12), y: by,
            vx: -0.9 + Math.random() * 1.8, vy: -0.4 + Math.random() * 1.4,
            r: 2.8 + Math.random() * 2.4, life: 0.95, decay: 0.022 + Math.random() * 0.015,
            rgb: k % 2 === 0 ? "255,251,235" : rgb
          });
        }
      }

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
      svg.setAttribute("viewBox", "0 0 1200 26");
      svg.setAttribute("preserveAspectRatio", "none");

      var dStr = "M0,3 Q150,31 300,3 Q450,31 600,3 Q750,31 900,3 Q1050,31 1200,3";
      var cordClasses = ["garland-cord-pine", "garland-cord-path", "garland-cord-frost"];
      for (var c = 0; c < cordClasses.length; c++) {
        var pEl = doc.createElementNS(ns, "path");
        pEl.setAttribute("class", cordClasses[c]);
        pEl.setAttribute("d", dStr);
        svg.appendChild(pEl);
      }
      container.appendChild(svg);

      var row = doc.createElement("div");
      row.className = "garland-bulbs-row";
      bulbs = [];

      for (var i = 0; i < GARLAND_COUNT; i++) {
        var t = (i + 0.5) / GARLAND_COUNT;
        var tone = GARLAND_TONES[i % GARLAND_TONES.length];
        var wrap = doc.createElement("span");
        wrap.className = "garland-bulb-wrap";
        wrap.setAttribute("data-tone", tone);
        wrap.style.setProperty("--bulb-x", (t * 100).toFixed(2) + "%");
        wrap.style.setProperty("--bulb-y", computeGarlandArchY(t).toFixed(1) + "px");
        wrap.style.setProperty("--bulb-delay", (-((i * 0.43) % 3.4)).toFixed(2) + "s");

        var socket = doc.createElement("span");
        socket.className = "garland-socket";
        var glass = doc.createElement("span");
        glass.className = "garland-glass";
        wrap.appendChild(socket);
        wrap.appendChild(glass);
        row.appendChild(wrap);
        bulbs.push({ el: wrap, tone: tone, angle: 0, vel: 0, boost: 0, dirty: false });

        if (isDesktopHover()) {
          (function (idx) {
            wrap.addEventListener("pointerenter", function (e) {
              if (!isHighActive()) return;
              var now = performance.now();
              var dx = now - lastPointerTs < 180 ? e.clientX - lastPointerX : 12;
              lastPointerX = e.clientX;
              lastPointerTs = now;
              var dir = dx === 0 ? (idx % 2 === 0 ? 1 : -1) : dx > 0 ? 1 : -1;
              var mag = Math.min(220, Math.max(105, Math.abs(dx) * 8));
              impulseBulb(idx, -dir * mag, 1, true);
              impulseBulb(idx - 1, -dir * mag * 0.3, 0.48, false);
              impulseBulb(idx + 1, -dir * mag * 0.3, 0.48, false);
            });
          })(i);
        }
      }

      container.appendChild(row);
      sparkCanvas = doc.createElement("canvas");
      sparkCanvas.className = "garland-spark-canvas";
      sparkCanvas.setAttribute("aria-hidden", "true");
      container.appendChild(sparkCanvas);
      try { sparkCtx = sparkCanvas.getContext("2d"); } catch (_) { sparkCtx = null; }

      header.appendChild(container);
      resizeSpark();
    };

    var unmount = function () {
      resetBulbs();
      if (container && container.parentNode) container.parentNode.removeChild(container);
      container = sparkCanvas = sparkCtx = null;
      bulbs = [];
    };

    return {
      sync: function () {
        if (activeSeason === "newyear" && !isReducedOrLite()) mount();
        else unmount();
      },
      resize: resizeSpark
    };
  }

  /* ========================================================================
     6. Cinema Two-Plane Hero Atmosphere + Background Decorated Christmas Tree
     ======================================================================== */

  function buildHeroSeasonController() {
    var hero = doc.getElementById("hero-ambient");
    if (!hero) return null;

    var backCanvas = doc.getElementById("season-hero-back");
    if (!backCanvas) {
      backCanvas = doc.createElement("canvas");
      backCanvas.id = "season-hero-back";
      backCanvas.className = "season-hero-canvas season-hero-canvas--back";
      backCanvas.setAttribute("aria-hidden", "true");
      hero.appendChild(backCanvas);
    }

    var frontCanvas = doc.getElementById("season-hero-front");
    if (!frontCanvas) {
      frontCanvas = doc.createElement("canvas");
      frontCanvas.id = "season-hero-front";
      frontCanvas.className = "season-hero-canvas season-hero-canvas--front";
      frontCanvas.setAttribute("aria-hidden", "true");
      hero.appendChild(frontCanvas);
    }

    var bCtx = null, fCtx = null;
    try {
      bCtx = backCanvas.getContext("2d");
      fCtx = frontCanvas.getContext("2d");
    } catch (_) { return null; }
    if (!bCtx || !fCtx) return null;

    var snowSprites = createSnowflakeSprites();
    var w = 0, h = 0, dpr = 1, rafId = 0, isVisible = true;
    var windX = 0, windY = 0, targetWindX = 0, targetWindY = 0;
    var cursorX = -999, cursorY = -999;
    var backParticles = [], frontParticles = [], heroTrees = [], seededKey = "";

    var AUTUMN_RGB = ["245,158,11", "234,88,12", "217,119,6", "251,191,36", "185,28,28"];
    var SPRING_RGB = ["255,228,236", "251,182,206", "249,168,212", "255,255,255"];

    var rebuildHeroTrees = function () {
      heroTrees = [];
      if (w < 680) return;
      if (activeSeason === "newyear" || activeSeason === "winter") {
        var deco = activeSeason === "newyear";
        var mainH = Math.min(h * 0.9, 520);
        var mainW = mainH * 0.72;
        var mainTree = createTreeModel(mainW, mainH, deco, 901);
        if (mainTree) heroTrees.push({ tree: mainTree, x: w - mainW * 0.78, y: h - mainH + 14, alpha: deco ? 0.92 : 0.62 });
        if (w >= 1120) {
          var sideH = mainH * 0.68, sideW = sideH * 0.72;
          var sideTree = createTreeModel(sideW, sideH, deco, 412);
          if (sideTree) heroTrees.push({ tree: sideTree, x: -sideW * 0.34, y: h - sideH + 12, alpha: deco ? 0.62 : 0.42 });
        }
      }
    };

    var resize = function () {
      var rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      w = Math.floor(rect.width);
      h = Math.floor(rect.height);
      backCanvas.width = Math.floor(w * dpr);
      backCanvas.height = Math.floor(h * dpr);
      bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      frontCanvas.width = Math.floor(w * dpr);
      frontCanvas.height = Math.floor(h * dpr);
      fCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuildHeroTrees();
    };

    var seedParticles = function () {
      backParticles = [];
      frontParticles = [];
      seededKey = activeSeason + ":" + activeTime;
      var bw = w || 1280, bh = h || 680;

      if (activeSeason === "winter" || activeSeason === "newyear") {
        for (var i = 0; i < 62; i++) {
          var far = i < 34;
          backParticles.push({
            kind: "flake", sprite: far ? 1 : 0, x: Math.random() * bw, y: Math.random() * bh,
            size: far ? 7 + Math.random() * 6 : 12 + Math.random() * 10,
            vy: far ? 0.42 + Math.random() * 0.32 : 0.72 + Math.random() * 0.5,
            vx: -0.2 + Math.random() * 0.45, rot: Math.random() * 6.28, vrot: -0.015 + Math.random() * 0.03,
            phase: Math.random() * 6.28, sway: far ? 0.32 : 0.58,
            alpha: far ? 0.55 + Math.random() * 0.28 : 0.75 + Math.random() * 0.25
          });
        }
        for (var f = 0; f < 14; f++) {
          frontParticles.push({
            kind: "flake", sprite: f % 2 === 0 ? 2 : 0, x: Math.random() * bw, y: Math.random() * bh,
            size: f % 2 === 0 ? 18 + Math.random() * 14 : 15 + Math.random() * 8,
            vy: 0.95 + Math.random() * 0.65, vx: -0.15 + Math.random() * 0.5,
            rot: Math.random() * 6.28, vrot: -0.018 + Math.random() * 0.036,
            phase: Math.random() * 6.28, sway: 0.75,
            alpha: f % 2 === 0 ? 0.36 + Math.random() * 0.22 : 0.52 + Math.random() * 0.24
          });
        }
        if (activeSeason === "newyear") {
          for (var s = 0; s < 22; s++) {
            backParticles.push({
              kind: "spark", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.2 + Math.random() * 2.6, vy: -0.22 - Math.random() * 0.32,
              vx: -0.15 + Math.random() * 0.3, phase: Math.random() * 6.28, alpha: 0.5 + Math.random() * 0.45
            });
          }
        }
      } else if (activeSeason === "spring") {
        for (var p = 0; p < 34; p++) {
          (p < 26 ? backParticles : frontParticles).push({
            kind: "petal", x: Math.random() * bw, y: Math.random() * bh,
            size: p < 26 ? 5 + Math.random() * 4.5 : 8 + Math.random() * 5,
            vx: 0.42 + Math.random() * 0.6, vy: 0.3 + Math.random() * 0.45,
            rot: Math.random() * 6.28, vrot: -0.025 + Math.random() * 0.05,
            flip: Math.random() * 6.28, vflip: 0.022 + Math.random() * 0.035,
            phase: Math.random() * 6.28, alpha: p < 26 ? 0.65 + Math.random() * 0.3 : 0.48 + Math.random() * 0.25,
            rgb: SPRING_RGB[p % SPRING_RGB.length]
          });
        }
      } else if (activeSeason === "summer") {
        if (activeTime === "evening") {
          for (var ff = 0; ff < 28; ff++) {
            (ff < 20 ? backParticles : frontParticles).push({
              kind: "firefly", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.2 + Math.random() * 2.2, angle: Math.random() * 6.28,
              speed: 0.24 + Math.random() * 0.34, turn: -0.02 + Math.random() * 0.04,
              phase: Math.random() * 6.28, pulseSpeed: 1.5 + Math.random() * 1.9
            });
          }
        } else {
          for (var m = 0; m < 32; m++) {
            (m < 24 ? backParticles : frontParticles).push({
              kind: "fluff", x: Math.random() * bw, y: Math.random() * bh,
              r: 2 + Math.random() * 2.8, vx: 0.25 + Math.random() * 0.4, vy: -0.06 - Math.random() * 0.14,
              phase: Math.random() * 6.28, alpha: 0.35 + Math.random() * 0.36, warm: m % 2 === 0
            });
          }
        }
      } else {
        for (var a = 0; a < 32; a++) {
          (a < 24 ? backParticles : frontParticles).push({
            kind: "leaf", x: Math.random() * bw, y: Math.random() * bh,
            size: a < 24 ? 7 + Math.random() * 6 : 11 + Math.random() * 6,
            vx: 0.32 + Math.random() * 0.58, vy: 0.48 + Math.random() * 0.62,
            rot: Math.random() * 6.28, vrot: -0.02 + Math.random() * 0.04,
            flip: Math.random() * 6.28, vflip: 0.025 + Math.random() * 0.032,
            phase: Math.random() * 6.28, alpha: a < 24 ? 0.72 + Math.random() * 0.25 : 0.55 + Math.random() * 0.25,
            rgb: AUTUMN_RGB[a % AUTUMN_RGB.length], maple: a % 2 === 0
          });
        }
      }
    };

    var updateAndDrawList = function (ctx, list, t) {
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.kind === "flake") {
          p.x += p.vx + Math.sin(t * 1.15 + p.phase) * p.sway + windX * 1.65;
          p.y += p.vy + windY * 0.28;
          p.rot += p.vrot;
          if (p.y > h + 24) { p.y = -20; p.x = Math.random() * w; }
          if (p.x > w + 26) p.x = -22;
          if (p.x < -26) p.x = w + 22;
          var sp = snowSprites[p.sprite] || snowSprites[0];
          if (sp) {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.drawImage(sp, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
            ctx.restore();
          }
        } else if (p.kind === "spark") {
          p.x += p.vx + windX * 0.7;
          p.y += p.vy + Math.sin(t * 2 + p.phase) * 0.16;
          if (p.y < -14) { p.y = h + 12; p.x = Math.random() * w; }
          if (p.x > w + 14) p.x = -12;
          if (p.x < -14) p.x = w + 12;
          var tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.6 + p.phase), 2);
          drawFourPointSparkle(ctx, p.x, p.y, p.r * (0.7 + tw * 0.7), "rgba(254,240,138," + (p.alpha * tw).toFixed(3) + ")");
        } else if (p.kind === "petal") {
          p.x += p.vx + Math.sin(t * 1.4 + p.phase) * 0.5 + windX * 1.6;
          p.y += p.vy + Math.cos(t * 1.1 + p.phase) * 0.15;
          p.rot += p.vrot;
          p.flip += p.vflip;
          if (cursorX > 0) {
            var pdx = p.x - cursorX, pdy = p.y - cursorY, pd2 = pdx * pdx + pdy * pdy;
            if (pd2 < 10000 && pd2 > 1) {
              var push = (1 - pd2 / 10000) * 1.25;
              p.x += (pdx / Math.sqrt(pd2)) * push;
              p.y += (pdy / Math.sqrt(pd2)) * push;
            }
          }
          if (p.y > h + 20 || p.x > w + 24) { p.y = -14 - Math.random() * 30; p.x = Math.random() * w * 0.9; }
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
          var fg = ctx.createRadialGradient(p.x, p.y, 0.3, p.x, p.y, p.r * 2.4);
          fg.addColorStop(0, "rgba(" + (p.warm ? "254,249,195," : "255,255,255,") + fa.toFixed(3) + ")");
          fg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.4, 0, Math.PI * 2);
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
          var fAlpha = 0.2 + glow * 0.76;
          var radF = p.r * (2.4 + glow * 2.8);
          var ff = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, radF);
          ff.addColorStop(0, "rgba(254,249,195," + fAlpha.toFixed(3) + ")");
          ff.addColorStop(0.45, "rgba(250,204,21," + (fAlpha * 0.48).toFixed(3) + ")");
          ff.addColorStop(1, "rgba(250,204,21,0)");
          ctx.fillStyle = ff;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radF, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "leaf") {
          p.x += p.vx + Math.sin(t * 1.5 + p.phase) * 0.85 + windX * 1.9;
          p.y += p.vy + Math.abs(Math.sin(t * 1.5 + p.phase)) * 0.2;
          p.rot += p.vrot;
          p.flip += p.vflip;
          if (cursorX > 0) {
            var ldx = p.x - cursorX, ldy = p.y - cursorY, ld2 = ldx * ldx + ldy * ldy;
            if (ld2 < 12000 && ld2 > 1) {
              var lpush = (1 - ld2 / 12000) * 1.5;
              p.x += (ldx / Math.sqrt(ld2)) * lpush;
              p.y += (ldy / Math.sqrt(ld2)) * lpush;
              p.rot += 0.04;
            }
          }
          if (p.y > h + 24 || p.x > w + 28) { p.y = -20 - Math.random() * 40; p.x = Math.random() * w * 0.95; }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.max(0.32, Math.abs(Math.cos(p.flip))));
          ctx.fillStyle = "rgba(" + p.rgb + "," + p.alpha.toFixed(3) + ")";
          var sz = p.size;
          ctx.beginPath();
          if (p.maple) {
            ctx.moveTo(0, -sz); ctx.lineTo(sz * 0.34, -sz * 0.3); ctx.lineTo(sz * 0.95, -sz * 0.35);
            ctx.lineTo(sz * 0.45, sz * 0.14); ctx.lineTo(sz * 0.72, sz * 0.82); ctx.lineTo(0, sz * 0.45);
            ctx.lineTo(-sz * 0.72, sz * 0.82); ctx.lineTo(-sz * 0.45, sz * 0.14); ctx.lineTo(-sz * 0.95, -sz * 0.35);
            ctx.lineTo(-sz * 0.34, -sz * 0.3); ctx.closePath();
          } else {
            ctx.moveTo(0, -sz);
            ctx.bezierCurveTo(sz * 0.85, -sz * 0.35, sz * 0.75, sz * 0.55, 0, sz);
            ctx.bezierCurveTo(-sz * 0.75, sz * 0.55, -sz * 0.85, -sz * 0.35, 0, -sz);
          }
          ctx.fill();
          ctx.restore();
        }
      }
    };

    var drawFrame = function (ts) {
      rafId = 0;
      if (!isHighActive() || !isVisible || doc.hidden) return;
      if (!w || !h) resize();
      if (seededKey !== activeSeason + ":" + activeTime || backParticles.length === 0) {
        seedParticles();
        rebuildHeroTrees();
      }
      bCtx.clearRect(0, 0, w, h);
      fCtx.clearRect(0, 0, w, h);
      windX += (targetWindX - windX) * 0.045;
      windY += (targetWindY - windY) * 0.045;
      targetWindX *= 0.95;
      targetWindY *= 0.95;

      var t = ts * 0.001;
      for (var ti = 0; ti < heroTrees.length; ti++) {
        paintTreeLiveLights(bCtx, heroTrees[ti].tree, heroTrees[ti].x, heroTrees[ti].y, t, heroTrees[ti].alpha);
      }
      updateAndDrawList(bCtx, backParticles, t);
      updateAndDrawList(fCtx, frontParticles, t);
      rafId = win.requestAnimationFrame(drawFrame);
    };

    var sync = function () {
      if (isHighActive() && isVisible && !doc.hidden) {
        doc.documentElement.setAttribute("data-season-canvas", "active");
        resize();
        if (seededKey !== activeSeason + ":" + activeTime) {
          seedParticles();
          rebuildHeroTrees();
        }
        if (!rafId) rafId = win.requestAnimationFrame(drawFrame);
      } else {
        doc.documentElement.removeAttribute("data-season-canvas");
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
        if (w && h) { bCtx.clearRect(0, 0, w, h); fCtx.clearRect(0, 0, w, h); }
      }
    };

    if (isDesktopHover()) {
      hero.addEventListener("pointermove", function (e) {
        if (!isHighActive()) return;
        var rect = hero.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        cursorX = e.clientX - rect.left;
        cursorY = e.clientY - rect.top;
        targetWindX = (cursorX / rect.width - 0.5) * 2.1;
        targetWindY = (cursorY / rect.height - 0.5) * 1.1;
      });
      hero.addEventListener("pointerleave", function () { cursorX = -999; cursorY = -999; });
    }

    if ("IntersectionObserver" in win) {
      new win.IntersectionObserver(function (entries) {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        sync();
      }, { threshold: 0.01 }).observe(hero);
    }

    doc.addEventListener("visibilitychange", sync);
    return { sync: sync, resize: resize };
  }

  /* ========================================================================
     7. Preview Bar (?season=...) & Global Season Lifecycle
     ======================================================================== */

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
        btns[i].textContent = overrideSeason === "summer" && activeTime === "evening" ? "Лето (вечер)" : "Лето";
      }
    }
  }

  function applySeasonState(userTriggered) {
    activeSeason = overrideSeason || detectCalendarSeason();
    activeTime = overrideTime || detectDayTime();

    doc.documentElement.setAttribute("data-season", activeSeason);
    doc.documentElement.setAttribute("data-season-time", activeTime);

    if (garlandCtrl) garlandCtrl.sync();
    if (heroCtrl) heroCtrl.sync();
    for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
    syncPreviewBarButtons();

    if (userTriggered) {
      var label = SEASON_LABELS[activeSeason] || activeSeason;
      if (activeSeason === "summer" && activeTime === "evening") label = "Лето (вечерние светлячки)";
      notifyToast(overrideSeason ? "Сезон (предпросмотр): " + label : "Сезон: Авто (" + label + ")");
    }
  }

  function initSurfaceControllers() {
    var specs = [
      { el: doc.querySelector(".chalkboard-card"), seed: 101, compact: true, garland: true, withBgTrees: false, lightTopOnly: false },
      { el: doc.querySelector(".facts-grid > .fact-card:first-child"), seed: 202, compact: true, garland: true, withBgTrees: false, lightTopOnly: false },
      { el: doc.querySelector(".stats-banner"), seed: 303, compact: false, garland: true, withBgTrees: true, lightTopOnly: false },
      { el: doc.querySelector(".cta-card"), seed: 404, compact: false, garland: true, withBgTrees: true, lightTopOnly: false },
      { el: doc.getElementById("live-widget-card"), seed: 505, compact: true, garland: true, withBgTrees: false, lightTopOnly: true }
    ];
    for (var i = 0; i < specs.length; i++) {
      if (specs[i].el) {
        var ctrl = createSurfaceController(specs[i].el, specs[i]);
        if (ctrl) surfaceCtrls.push(ctrl);
      }
    }
  }

  function bootSeasons() {
    var query = readQueryOverride();
    if (query.season) overrideSeason = query.season;

    initSurfaceControllers();
    garlandCtrl = buildGarlandController();
    heroCtrl = buildHeroSeasonController();

    if (query.hasParam) mountPreviewBar();
    applySeasonState(false);

    win.addEventListener("yambirno:gfxchange", function () { applySeasonState(false); });
    win.addEventListener("resize", function () {
      if (resizeTimer) win.clearTimeout(resizeTimer);
      resizeTimer = win.setTimeout(function () {
        if (heroCtrl) heroCtrl.resize();
        if (garlandCtrl) garlandCtrl.resize();
        for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
      }, 160);
    }, { passive: true });

    if (doc.body && typeof win.MutationObserver === "function") {
      new win.MutationObserver(function () { applySeasonState(false); }).observe(doc.body, {
        attributes: true,
        attributeFilter: ["class"]
      });
    }
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", bootSeasons);
  else bootSeasons();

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
