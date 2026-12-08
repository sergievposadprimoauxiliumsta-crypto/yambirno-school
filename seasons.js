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

  var GARLAND_TONES = ["gold", "ruby", "ice", "pearl", "emerald"];
  var BULB_PAL = {
    gold:    { rgb: "253,224,71",  core: "#fffbeb", mid: "#facc15", deep: "#b45309" },
    ice:     { rgb: "125,211,252", core: "#f0f9ff", mid: "#38bdf8", deep: "#1d4ed8" },
    pearl:   { rgb: "255,243,214", core: "#ffffff", mid: "#fde68a", deep: "#d97706" },
    ruby:    { rgb: "251,113,133", core: "#fff1f2", mid: "#f43f5e", deep: "#9f1239" },
    emerald: { rgb: "52,211,153",  core: "#ecfdf5", mid: "#10b981", deep: "#047857" }
  };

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

  function drawStarGlint(ctx, x, y, r, color, rays) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    var count = rays || 4;
    for (var k = 0; k < count / 2; k++) {
      ctx.save();
      if (k > 0) ctx.rotate(Math.PI / 4);
      var rr = k > 0 ? r * 0.58 : r;
      ctx.beginPath();
      ctx.moveTo(0, -rr);
      ctx.quadraticCurveTo(0, 0, rr, 0);
      ctx.quadraticCurveTo(0, 0, 0, rr);
      ctx.quadraticCurveTo(0, 0, -rr, 0);
      ctx.quadraticCurveTo(0, 0, 0, -rr);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /* ========================================================================
     1. Four Pre-rendered Crystalline Snowflake & Bokeh Sprites
     ======================================================================== */

  function createSnowflakeSprites() {
    var sprites = [];
    for (var type = 0; type < 4; type++) {
      var size = type === 3 ? 52 : type === 2 ? 18 : 42;
      var c = doc.createElement("canvas");
      c.width = size;
      c.height = size;
      var ctx = c.getContext("2d");
      if (!ctx) continue;
      var cx = size / 2;
      var cy = size / 2;

      if (type === 3) {
        var bg = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx - 2);
        bg.addColorStop(0, "rgba(255,255,255,0.92)");
        bg.addColorStop(0.38, "rgba(224,242,254,0.68)");
        bg.addColorStop(0.76, "rgba(147,197,253,0.22)");
        bg.addColorStop(1, "rgba(147,197,253,0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 2) {
        var dg = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, cx - 1);
        dg.addColorStop(0, "rgba(255,255,255,1)");
        dg.addColorStop(0.45, "rgba(224,242,254,0.82)");
        dg.addColorStop(0.8, "rgba(59,130,246,0.26)");
        dg.addColorStop(1, "rgba(59,130,246,0)");
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var r = cx - 4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = "rgba(30, 58, 138, 0.42)";
        ctx.shadowBlur = 3.5;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
        ctx.lineCap = "round";

        for (var arm = 0; arm < 6; arm++) {
          ctx.save();
          ctx.rotate((arm * Math.PI) / 3);
          ctx.lineWidth = type === 0 ? 1.55 : 1.3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -r);
          ctx.stroke();

          ctx.lineWidth = 1.05;
          var levels = type === 0 ? [0.36, 0.6, 0.8] : [0.44, 0.72];
          for (var lv = 0; lv < levels.length; lv++) {
            var pos = r * levels[lv];
            var bl = r * (type === 0 ? 0.34 - lv * 0.08 : 0.28 - lv * 0.07);
            ctx.beginPath();
            ctx.moveTo(0, -pos);
            ctx.lineTo(-bl * 0.86, -pos - bl * 0.52);
            ctx.moveTo(0, -pos);
            ctx.lineTo(bl * 0.86, -pos - bl * 0.52);
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.fillStyle = "rgba(240, 249, 255, 0.95)";
        ctx.beginPath();
        var hr = type === 0 ? 3.8 : 4.6;
        for (var h = 0; h < 6; h++) {
          var ha = (h * Math.PI) / 3;
          if (h === 0) ctx.moveTo(Math.cos(ha) * hr, Math.sin(ha) * hr);
          else ctx.lineTo(Math.cos(ha) * hr, Math.sin(ha) * hr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      sprites.push(c);
    }
    return sprites;
  }

  /* ========================================================================
     2. Volumetric Multi-Needle 3D Spruce Tree + Additive Dynamic Lighting
     ======================================================================== */

  function drawNeedleCluster(ctx, x, y, angle, len, spread, rng, frostAmt) {
    var needles = 9;
    var ex = x + Math.cos(angle) * len;
    var ey = y + Math.sin(angle) * len;

    ctx.strokeStyle = "rgba(3, 21, 16, 0.88)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    for (var i = 0; i < needles; i++) {
      var u = (i + 0.5) / needles;
      var bx = x + (ex - x) * u;
      var by = y + (ey - y) * u;
      var nl = len * (0.42 - u * 0.16) * (0.85 + rng() * 0.3);

      for (var side = -1; side <= 1; side += 2) {
        var na = angle + side * (spread + (rng() - 0.5) * 0.22);
        var nx = bx + Math.cos(na) * nl;
        var ny = by + Math.sin(na) * nl;
        var tone = rng();
        if (tone < 0.32) ctx.strokeStyle = "rgba(4, 34, 24, 0.95)";
        else if (tone < 0.72) ctx.strokeStyle = "rgba(15, 81, 56, 0.92)";
        else if (tone < 0.92) ctx.strokeStyle = "rgba(22, 128, 76, 0.84)";
        else ctx.strokeStyle = "rgba(167, 243, 208, " + (0.38 + frostAmt * 0.35).toFixed(2) + ")";
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(nx, ny);
        ctx.stroke();
      }
    }
  }

  function drawBumpySnowPillow(ctx, x, y, rx, ry, rot, rng) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    ctx.fillStyle = "rgba(2, 12, 26, 0.48)";
    ctx.beginPath();
    ctx.ellipse(0, 3.2, rx * 0.96, ry * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    var sg = ctx.createLinearGradient(0, -ry * 1.2, 0, ry * 1.15);
    sg.addColorStop(0, "rgba(255, 255, 255, 0.99)");
    sg.addColorStop(0.5, "rgba(232, 244, 255, 0.95)");
    sg.addColorStop(0.84, "rgba(186, 230, 253, 0.88)");
    sg.addColorStop(1, "rgba(125, 211, 252, 0.76)");
    ctx.fillStyle = sg;

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.ellipse(-rx * 0.46, 0.8, rx * 0.56, ry * 0.82, -0.1, 0, Math.PI * 2);
    ctx.ellipse(rx * 0.46, 0.8, rx * 0.56, ry * 0.82, 0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.12, -ry * 0.36, rx * 0.62, ry * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    for (var g = 0; g < 6; g++) {
      ctx.fillStyle = "rgba(255, 255, 255, " + (0.55 + rng() * 0.45).toFixed(2) + ")";
      ctx.fillRect((rng() - 0.5) * rx * 1.3, (rng() - 0.5) * ry * 0.9, 1.3, 1.3);
    }
    ctx.restore();
  }

  function createTreeModel(width, height, decorated, seed) {
    var c = doc.createElement("canvas");
    var dpr = Math.min(win.devicePixelRatio || 1, 1.5);
    c.width = Math.max(1, Math.floor(width * dpr));
    c.height = Math.max(1, Math.floor(height * dpr));
    var ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = "round";

    var rng = makeRng(seed);
    var cx = width * 0.5;
    var topY = height * 0.095;
    var baseY = height * 0.935;
    var treeH = baseY - topY;
    var maxHalfW = width * 0.44;
    var lights = [];
    var baubles = [];

    var aura = ctx.createRadialGradient(cx, topY + treeH * 0.46, 8, cx, topY + treeH * 0.5, maxHalfW * 1.28);
    if (decorated) {
      aura.addColorStop(0, "rgba(251, 191, 36, 0.28)");
      aura.addColorStop(0.45, "rgba(56, 189, 248, 0.14)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    } else {
      aura.addColorStop(0, "rgba(186, 230, 253, 0.28)");
      aura.addColorStop(0.55, "rgba(96, 165, 250, 0.1)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    }
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    var mound = ctx.createRadialGradient(cx, baseY + 6, 4, cx, baseY + 8, maxHalfW);
    mound.addColorStop(0, "rgba(248, 252, 255, 0.92)");
    mound.addColorStop(0.55, "rgba(186, 230, 253, 0.48)");
    mound.addColorStop(1, "rgba(147, 197, 253, 0)");
    ctx.fillStyle = mound;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 3, maxHalfW * 0.95, height * 0.065, 0, 0, Math.PI * 2);
    ctx.fill();

    var trunkW = width * 0.095;
    var trGrad = ctx.createLinearGradient(cx - trunkW * 0.5, 0, cx + trunkW * 0.5, 0);
    trGrad.addColorStop(0, "#1c120b");
    trGrad.addColorStop(0.45, "#3f2818");
    trGrad.addColorStop(1, "#140c07");
    ctx.fillStyle = trGrad;
    ctx.fillRect(cx - trunkW * 0.5, baseY - height * 0.09, trunkW, height * 0.11);

    var tiers = 8;
    for (var t = tiers - 1; t >= 0; t--) {
      var frac = t / (tiers - 1);
      var yBottom = topY + treeH * (0.14 + frac * 0.81);
      var tierH = treeH * (0.19 + frac * 0.065);
      var yTop = yBottom - tierH;
      var halfW = maxHalfW * (0.2 + frac * 0.82);

      var coreG = ctx.createRadialGradient(cx, yTop + tierH * 0.45, 2, cx, yBottom, halfW * 1.05);
      coreG.addColorStop(0, "#0b3b2c");
      coreG.addColorStop(0.65, "#052219");
      coreG.addColorStop(1, "#02120d");
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.moveTo(cx, yTop);
      ctx.quadraticCurveTo(cx + halfW * 0.55, yTop + tierH * 0.5, cx + halfW * 0.92, yBottom - 2);
      ctx.quadraticCurveTo(cx, yBottom + 10, cx - halfW * 0.92, yBottom - 2);
      ctx.quadraticCurveTo(cx - halfW * 0.55, yTop + tierH * 0.5, cx, yTop);
      ctx.fill();

      var branchCount = 5 + Math.floor(frac * 8);
      for (var br = 0; br < branchCount; br++) {
        var bu = branchCount === 1 ? 0.5 : br / (branchCount - 1);
        var spreadSigned = (bu - 0.5) * 2;
        var originX = cx + spreadSigned * halfW * 0.24;
        var originY = yTop + tierH * (0.22 + (1 - Math.abs(spreadSigned)) * 0.25);
        var bAngle = Math.PI * 0.5 - spreadSigned * (1.08 - frac * 0.1) + (rng() - 0.5) * 0.12;
        var bLen = Math.hypot(halfW * (0.48 + Math.abs(spreadSigned) * 0.52), tierH * 0.54) * (0.76 + rng() * 0.22);
        drawNeedleCluster(ctx, originX, originY, bAngle, bLen, 0.54, rng, 0.8);
      }

      var snowPads = 2 + Math.floor(frac * 5);
      for (var sp = 0; sp < snowPads; sp++) {
        var su = (sp + 0.5) / snowPads;
        var sx = cx - halfW * 0.84 + su * halfW * 1.68;
        var sy = yBottom - 7 + Math.sin(su * Math.PI) * 6 - (1 - Math.abs(su - 0.5) * 2) * 4;
        var srx = (halfW / snowPads) * (0.72 + rng() * 0.24);
        var sry = 4.2 + frac * 3.4 + rng() * 1.8;
        drawBumpySnowPillow(ctx, sx, sy, srx, sry, (su - 0.5) * 0.26, rng);
      }

      if (decorated && t >= 1) {
        var gx1 = cx - halfW * 0.8;
        var gy1 = yBottom - tierH * 0.34;
        var gx2 = cx + halfW * 0.82;
        var gy2 = yBottom - tierH * 0.1;
        var gcx = (gx1 + gx2) * 0.5;
        var gcy = Math.max(gy1, gy2) + 12 + frac * 11;

        ctx.strokeStyle = "rgba(253, 224, 71, 0.62)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(gx1, gy1);
        ctx.quadraticCurveTo(gcx, gcy, gx2, gy2);
        ctx.stroke();

        var bulbsOnSwag = 5 + Math.floor(frac * 4);
        for (var b = 0; b < bulbsOnSwag; b++) {
          var bt = (b + 0.5) / bulbsOnSwag;
          var omt = 1 - bt;
          var lx = omt * omt * gx1 + 2 * omt * bt * gcx + bt * bt * gx2;
          var ly = omt * omt * gy1 + 2 * omt * bt * gcy + bt * bt * gy2;
          lights.push({
            x: lx, y: ly,
            tone: GARLAND_TONES[(t * 3 + b) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.7 + rng() * 2.1,
            r: 2.5 + rng() * 1.5
          });
        }

        var baubleCount = 2 + Math.floor(frac * 3);
        for (var bb = 0; bb < baubleCount; bb++) {
          var bbu = (bb + 0.5 + (rng() - 0.5) * 0.28) / baubleCount;
          baubles.push({
            x: cx - halfW * 0.68 + bbu * halfW * 1.36,
            y: yBottom - tierH * (0.2 + rng() * 0.36),
            r: 4.4 + frac * 2.6 + rng() * 1.5,
            tone: bb % 3 === 0 ? "ruby" : bb % 3 === 1 ? "gold" : "ice"
          });
        }
      }
    }

    for (var bi = 0; bi < baubles.length; bi++) {
      var bo = baubles[bi];
      var pal = BULB_PAL[bo.tone] || BULB_PAL.gold;
      ctx.save();
      ctx.fillStyle = "rgba(2, 8, 20, 0.46)";
      ctx.beginPath();
      ctx.arc(bo.x + 1.2, bo.y + 2.2, bo.r, 0, Math.PI * 2);
      ctx.fill();

      var bg2 = ctx.createRadialGradient(bo.x - bo.r * 0.34, bo.y - bo.r * 0.34, bo.r * 0.1, bo.x, bo.y, bo.r);
      bg2.addColorStop(0, pal.core);
      bg2.addColorStop(0.38, pal.mid);
      bg2.addColorStop(0.84, pal.deep);
      bg2.addColorStop(1, "#090d1a");
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.arc(bo.x, bo.y, bo.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.ellipse(bo.x - bo.r * 0.32, bo.y - bo.r * 0.32, bo.r * 0.24, bo.r * 0.14, -0.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fde047";
      ctx.fillRect(bo.x - bo.r * 0.3, bo.y - bo.r - 1.8, bo.r * 0.6, 2.4);
      ctx.restore();
    }

    var starPos = { x: cx, y: topY - 3 };
    if (decorated) {
      var stg = ctx.createRadialGradient(cx, topY - 3, 2, cx, topY - 3, width * 0.16);
      stg.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      stg.addColorStop(0.35, "rgba(254, 240, 138, 0.72)");
      stg.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = stg;
      ctx.beginPath();
      ctx.arc(cx, topY - 3, width * 0.16, 0, Math.PI * 2);
      ctx.fill();
      drawStarGlint(ctx, cx, topY - 3, width * 0.11, "#fde047", 8);
      drawStarGlint(ctx, cx, topY - 3, width * 0.06, "#ffffff", 4);
    }

    return { canvas: c, w: width, h: height, lights: lights, star: decorated ? starPos : null };
  }

  function paintTreeLiveLights(ctx, tree, offsetX, offsetY, t, alphaMul) {
    if (!tree) return;
    ctx.save();
    ctx.globalAlpha = alphaMul;
    ctx.drawImage(tree.canvas, offsetX, offsetY, tree.w, tree.h);

    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < tree.lights.length; i++) {
      var l = tree.lights[i];
      var pulse = 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * l.speed + l.phase), 2);
      var lx = offsetX + l.x;
      var ly = offsetY + l.y;
      var pal = BULB_PAL[l.tone] || BULB_PAL.gold;
      var haloR = l.r * (3.8 + pulse * 4.2);

      var g = ctx.createRadialGradient(lx, ly, 0.4, lx, ly, haloR);
      g.addColorStop(0, "rgba(255,255,255," + (0.72 + pulse * 0.28).toFixed(3) + ")");
      g.addColorStop(0.28, "rgba(" + pal.rgb + "," + (0.48 + pulse * 0.42).toFixed(3) + ")");
      g.addColorStop(1, "rgba(" + pal.rgb + ",0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tree.star) {
      var sp = 0.65 + 0.35 * Math.sin(t * 2.8);
      drawStarGlint(
        ctx, offsetX + tree.star.x, offsetY + tree.star.y,
        tree.w * (0.085 + sp * 0.032),
        "rgba(255, 251, 235, " + (0.65 + sp * 0.35).toFixed(3) + ")", 8
      );
    }
    ctx.restore();
  }

  /* ========================================================================
     3. Glacial Relief Art: 4-Layer Snowcap, Faceted Icicles, Voronoi Ice Shards,
        3-Pass Refractive Cracks, Dendritic Frost, Badge Garlands & Botanicals
     ======================================================================== */

  function drawFacetedIcicle(ctx, ix, topY, len, halfBase, sparklesOut) {
    ctx.fillStyle = "rgba(8, 30, 62, 0.36)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.85, topY);
    ctx.quadraticCurveTo(ix + halfBase * 0.45, topY + len * 0.6, ix + 0.8, topY + len + 1);
    ctx.lineTo(ix + halfBase * 1.05, topY);
    ctx.closePath();
    ctx.fill();

    var ig = ctx.createLinearGradient(ix - halfBase, topY, ix + halfBase, topY + len);
    ig.addColorStop(0, "rgba(248, 252, 255, 0.94)");
    ig.addColorStop(0.35, "rgba(186, 230, 253, 0.72)");
    ig.addColorStop(0.75, "rgba(125, 211, 252, 0.56)");
    ig.addColorStop(1, "rgba(255, 255, 255, 0.88)");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(ix - halfBase, topY);
    ctx.quadraticCurveTo(ix - halfBase * 0.32, topY + len * 0.62, ix, topY + len);
    ctx.quadraticCurveTo(ix + halfBase * 0.32, topY + len * 0.58, ix + halfBase, topY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.6, topY);
    ctx.lineTo(ix - halfBase * 0.08, topY);
    ctx.lineTo(ix - 0.2, topY + len * 0.85);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.46, topY + 1.5);
    ctx.lineTo(ix - 0.2, topY + len * 0.88);
    ctx.stroke();

    if (sparklesOut) sparklesOut.push({ x: ix, y: topY + len - 1, r: 3.6 });
  }

  function drawSnowcapAndIcicles(ctx, w, h, seed, compact, sparklesOut) {
    var rng = makeRng(seed);
    var baseThick = compact ? 8 : 14;
    var step = 8;
    var pts = [];

    for (var x = 0; x <= w + step; x += step) {
      var u = Math.min(1, x / Math.max(1, w));
      var edgeBoost = Math.pow(Math.abs(u - 0.5) * 2, 2.1) * (compact ? 5.5 : 10);
      var wave =
        Math.sin(x * 0.028 + seed) * (compact ? 2.4 : 3.6) +
        Math.sin(x * 0.074 + seed * 1.9) * (compact ? 1.5 : 2.3) +
        Math.cos(x * 0.16) * 1.05;
      pts.push({ x: Math.min(w, x), y: Math.max(4.5, baseThick + edgeBoost + wave) });
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (var i = 0; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 6.5);
    ctx.lineTo(w, 0);
    ctx.closePath();
    var sh = ctx.createLinearGradient(0, 0, 0, baseThick + 19);
    sh.addColorStop(0, "rgba(2, 8, 23, 0.52)");
    sh.addColorStop(1, "rgba(2, 8, 23, 0)");
    ctx.fillStyle = sh;
    ctx.fill();

    var icicleCount = compact ? 6 : Math.max(8, Math.min(15, Math.floor(w / 72)));
    for (var ic = 0; ic < icicleCount; ic++) {
      var ix = ((ic + 0.3 + rng() * 0.5) / icicleCount) * w;
      var pIdx = Math.min(pts.length - 1, Math.floor(ix / step));
      var topY = pts[pIdx].y - 3.5;
      var icLen = (compact ? 11 : 16) + rng() * (compact ? 13 : 22);
      drawFacetedIcicle(ctx, ix, topY, icLen, 2.6 + rng() * 2.4, sparklesOut);
    }

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (var j = pts.length - 1; j >= 0; j--) ctx.lineTo(pts[j].x, pts[j].y);
    ctx.closePath();
    var bodyGrad = ctx.createLinearGradient(0, 0, 0, baseThick + 13);
    bodyGrad.addColorStop(0, "rgba(255, 255, 255, 0.99)");
    bodyGrad.addColorStop(0.48, "rgba(238, 247, 255, 0.96)");
    bodyGrad.addColorStop(0.8, "rgba(186, 230, 253, 0.9)");
    bodyGrad.addColorStop(1, "rgba(125, 211, 252, 0.78)");
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    for (var b = 0; b < Math.floor(w / 14); b++) {
      var bx = rng() * w;
      var by = 2 + rng() * baseThick;
      var br = 2.2 + rng() * 4.5;
      ctx.fillStyle = b % 2 === 0 ? "rgba(255,255,255,0.52)" : "rgba(147,197,253,0.22)";
      ctx.beginPath();
      ctx.ellipse(bx, by, br, br * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(2, 1.3);
    ctx.lineTo(w - 2, 1.3);
    ctx.stroke();

    for (var sp = 0; sp < Math.floor(w / 18); sp++) {
      var sx = rng() * w;
      var sy = 1.5 + rng() * (baseThick * 0.8);
      ctx.fillStyle = "rgba(255, 255, 255, " + (0.6 + rng() * 0.4).toFixed(2) + ")";
      ctx.fillRect(sx, sy, 1.4, 1.4);
      if (sp % 4 === 0) sparklesOut.push({ x: sx, y: sy, r: 3 });
    }
    ctx.restore();
  }

  function drawGlacialFrostAndCracks(ctx, w, h, seed, intensity, sparklesOut) {
    var rng = makeRng(seed + 77);
    var curCorner = null;
    var corners = [
      { ox: 0, oy: 0, sx: 1, sy: 1 },
      { ox: w, oy: 0, sx: -1, sy: 1 },
      { ox: 0, oy: h, sx: 1, sy: -1 },
      { ox: w, oy: h, sx: -1, sy: -1 }
    ];

    var sideW = Math.min(28, w * 0.05);
    var lgL = ctx.createLinearGradient(0, 0, sideW, 0);
    lgL.addColorStop(0, "rgba(224,242,254,0.26)");
    lgL.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = lgL;
    ctx.fillRect(0, 0, sideW, h);

    var lgR = ctx.createLinearGradient(w, 0, w - sideW, 0);
    lgR.addColorStop(0, "rgba(224,242,254,0.26)");
    lgR.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = lgR;
    ctx.fillRect(w - sideW, 0, sideW, h);

    var drawFern = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 4.2) return;
      var ex = x + Math.cos(ang) * len;
      var ey = y + Math.sin(ang) * len;
      ctx.strokeStyle = "rgba(232, 246, 255, " + (0.16 + depth * 0.16).toFixed(3) + ")";
      ctx.lineWidth = Math.max(0.45, depth * 0.48);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      var subLen = len * (0.54 + rng() * 0.14);
      var midX = x + (ex - x) * 0.54;
      var midY = y + (ey - y) * 0.54;
      drawFern(midX, midY, ang + 0.98, subLen * 0.72, depth - 1);
      drawFern(midX, midY, ang - 0.98, subLen * 0.72, depth - 1);
      drawFern(ex, ey, ang + (rng() - 0.5) * 0.24, subLen * 0.84, depth - 1);
    };

    var drawCrack = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 7) return;
      var curX = x, curY = y, curAng = ang;
      var pathPts = [{ x: curX, y: curY }];

      for (var s = 0; s < 3; s++) {
        var sl = (len / 3) * (0.72 + rng() * 0.54);
        curAng += (rng() - 0.5) * 0.58;
        curX += Math.cos(curAng) * sl;
        curY += Math.sin(curAng) * sl;
        pathPts.push({ x: curX, y: curY });
      }

      var passes = [
        { col: "rgba(125,211,252," + (0.16 + depth * 0.09).toFixed(3) + ")", lw: depth * 1.7 + 1.4, dx: 0, dy: 0 },
        { col: "rgba(2,10,28," + (0.36 + depth * 0.14).toFixed(3) + ")", lw: Math.max(0.85, depth * 0.75), dx: 1.1, dy: 1.4 },
        { col: "rgba(255,255,255," + (0.48 + depth * 0.18).toFixed(3) + ")", lw: Math.max(0.6, depth * 0.5), dx: 0, dy: 0 }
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
          r: 4.8
        });
        drawCrack(fork.x, fork.y, curAng + (rng() > 0.5 ? 0.68 : -0.68), len * 0.64, depth - 1);
      }
      drawCrack(curX, curY, curAng + (rng() - 0.5) * 0.42, len * 0.7, depth - 1);
    };

    var reach = Math.max(88, Math.min(205, Math.min(w, h) * (intensity > 0.8 ? 0.4 : 0.32)));
    var fernAngles = [0.14, 0.42, 0.74, 1.06, 1.38];

    for (var ci = 0; ci < corners.length; ci++) {
      var co = corners[ci];
      curCorner = co;
      var isBottom = ci >= 2;
      var lr = isBottom ? reach * 0.85 : reach;

      ctx.save();
      ctx.translate(co.ox, co.oy);
      ctx.scale(co.sx, co.sy);

      var fog = ctx.createRadialGradient(0, 0, 4, 0, 0, lr * 1.2);
      fog.addColorStop(0, "rgba(232,246,255," + (isBottom ? 0.42 : 0.56) + ")");
      fog.addColorStop(0.36, "rgba(186,230,253," + (isBottom ? 0.18 : 0.26) + ")");
      fog.addColorStop(0.72, "rgba(125,211,252,0.08)");
      fog.addColorStop(1, "rgba(125,211,252,0)");
      ctx.fillStyle = fog;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, lr * 1.2, 0, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();

      for (var sh = 0; sh < 8; sh++) {
        var sa = (sh + 0.3 + rng() * 0.4) * (Math.PI * 0.5 / 8);
        var sd = lr * (0.14 + rng() * 0.46);
        var sx = Math.cos(sa) * sd;
        var sy = Math.sin(sa) * sd;
        var sr = 8 + rng() * 16;
        ctx.fillStyle = sh % 2 === 0
          ? "rgba(255,255,255," + (0.08 + rng() * 0.12).toFixed(3) + ")"
          : "rgba(125,211,252," + (0.07 + rng() * 0.1).toFixed(3) + ")";
        ctx.strokeStyle = "rgba(255,255,255," + (0.14 + rng() * 0.18).toFixed(3) + ")";
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        var sides = 4 + (sh % 2);
        for (var v = 0; v < sides; v++) {
          var va = (v / sides) * 6.28 + sa;
          var vr = sr * (0.65 + rng() * 0.5);
          if (v === 0) ctx.moveTo(sx + Math.cos(va) * vr, sy + Math.sin(va) * vr);
          else ctx.lineTo(sx + Math.cos(va) * vr, sy + Math.sin(va) * vr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      var grainCount = Math.floor(lr * 1.8);
      for (var g = 0; g < grainCount; g++) {
        var dist = Math.pow(rng(), 1.75) * lr;
        var a = rng() * Math.PI * 0.5;
        var ga = (1 - dist / lr) * (0.28 + rng() * 0.56);
        ctx.fillStyle = "rgba(245,251,255," + ga.toFixed(3) + ")";
        ctx.fillRect(Math.cos(a) * dist, Math.sin(a) * dist, 1.35, 1.35);
      }

      for (var f = 0; f < fernAngles.length; f++) {
        drawFern(2, 2, fernAngles[f] + (rng() - 0.5) * 0.08, lr * (0.36 + rng() * 0.24), 3);
      }

      drawCrack(0, 10 + rng() * 16, 0.34 + rng() * 0.3, lr * 0.72, 3);
      drawCrack(12 + rng() * 18, 0, 1.04 + rng() * 0.28, lr * 0.66, 3);
      drawCrack(2, 2, 0.72 + (rng() - 0.5) * 0.18, lr * 0.58, 2);
      ctx.restore();
    }
  }

  function buildBadgeGarlandBulbs(ctx, w, seed, compact) {
    var rng = makeRng(seed + 333);
    var swags = Math.max(2, Math.min(5, Math.round(w / 230)));
    var bulbs = [];
    var sag = compact ? 11 : 21;
    var topOff = compact ? 5 : 9;

    ctx.save();
    for (var s = 0; s < swags; s++) {
      var x1 = (s / swags) * w;
      var x2 = ((s + 1) / swags) * w;
      var mx = (x1 + x2) * 0.5;
      var cy = topOff + sag * 1.48;

      var sprigSteps = compact ? 14 : 20;
      for (var k = 0; k <= sprigSteps; k++) {
        var u = k / sprigSteps;
        var omu = 1 - u;
        var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
        var py = omu * omu * topOff + 2 * omu * u * cy + u * u * topOff;
        var nLen = (compact ? 4.2 : 6.2) * (0.8 + rng() * 0.4);
        ctx.strokeStyle = k % 3 === 0 ? "rgba(20, 83, 45, 0.85)" : "rgba(6, 54, 36, 0.88)";
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + (rng() - 0.5) * nLen * 1.4, py + nLen * (0.4 + rng() * 0.7));
        ctx.moveTo(px, py);
        ctx.lineTo(px + (rng() - 0.5) * nLen * 1.2, py - nLen * 0.45);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(15, 23, 42, 0.82)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x1, topOff);
      ctx.quadraticCurveTo(mx, cy, x2, topOff);
      ctx.stroke();

      var perSwag = compact ? 4 : 5;
      for (var b = 0; b < perSwag; b++) {
        var bt = (b + 0.5) / perSwag;
        var omt = 1 - bt;
        var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
        var by = omt * omt * topOff + 2 * omt * bt * cy + bt * bt * topOff;
        bulbs.push({
          x: bx, y: by + 4.5,
          tone: GARLAND_TONES[(s * 3 + b + seed) % GARLAND_TONES.length],
          phase: (s * 5 + b * 1.7) % 6.28,
          speed: 1.8 + ((b + s) % 3) * 0.65,
          r: compact ? 2.9 : 3.6
        });
      }
    }

    for (var i = 0; i < bulbs.length; i++) {
      var bl = bulbs[i];
      var pal = BULB_PAL[bl.tone] || BULB_PAL.gold;
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(bl.x - 1.8, bl.y - 5.2, 3.6, 2.8);
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(bl.x - 1.6, bl.y - 2.8, 3.2, 1.1);

      var bg = ctx.createRadialGradient(bl.x - 0.8, bl.y - 0.8, 0.4, bl.x, bl.y, bl.r * 1.2);
      bg.addColorStop(0, pal.core);
      bg.addColorStop(0.55, pal.mid);
      bg.addColorStop(1, pal.deep);
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(bl.x, bl.y + 0.5, bl.r * 0.88, bl.r * 1.25, 0, 0, Math.PI * 2);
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
        var pg = ctx.createRadialGradient(0, -6, 1, 0, -6, 8.5);
        pg.addColorStop(0, "#ffffff");
        pg.addColorStop(0.55, "#ffe4e6");
        pg.addColorStop(1, "#f472b6");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(0, -1);
        ctx.bezierCurveTo(-5.8, -5, -4.2, -12.5, 0, -12);
        ctx.bezierCurveTo(4.2, -12.5, 5.8, -5, 0, -1);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    var leaves = [{ x: 30, y: 14, a: -0.4 }, { x: 88, y: 34, a: 0.35 }, { x: 52, y: 50, a: 1.1 }];
    for (var side = 0; side < 2; side++) {
      ctx.save();
      if (side === 1) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      var bg = ctx.createRadialGradient(0, 0, 4, 0, 0, 145);
      bg.addColorStop(0, "rgba(251,207,232,0.26)");
      bg.addColorStop(1, "rgba(251,207,232,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 165, 125);

      ctx.strokeStyle = "rgba(168,148,136,0.78)";
      ctx.lineWidth = 2.3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, 12); ctx.quadraticCurveTo(48, 16, 122, 36);
      ctx.moveTo(38, 18); ctx.quadraticCurveTo(56, 40, 62, 68);
      ctx.moveTo(74, 26); ctx.quadraticCurveTo(96, 14, 120, 10);
      ctx.stroke();

      for (var l = 0; l < leaves.length; l++) {
        ctx.save();
        ctx.translate(leaves[l].x, leaves[l].y);
        ctx.rotate(leaves[l].a);
        ctx.fillStyle = "rgba(134,239,172,0.78)";
        ctx.beginPath();
        ctx.ellipse(6, 0, 9.5, 4.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawFlower(52, 22, 1.12);
      drawFlower(98, 16, 0.9);
      drawFlower(60, 62, 0.84);
      drawFlower(22, 34, 0.74 + rng() * 0.12);
      ctx.restore();
    }
  }

  function drawSummerDewAndFoliage(ctx, w, h, seed, sparklesOut) {
    var rng = makeRng(seed + 31);
    var dropCount = Math.max(6, Math.min(13, Math.floor(w / 68)));
    for (var i = 0; i < dropCount; i++) {
      var dx = ((i + 0.35 + rng() * 0.35) / dropCount) * w;
      var dy = 6 + rng() * 7;
      var rx = 3.4 + rng() * 3.6;
      var ry = rx * (0.72 + rng() * 0.15);

      ctx.fillStyle = "rgba(4,12,24,0.4)";
      ctx.beginPath();
      ctx.ellipse(dx + 1, dy + 2.2, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      var dg = ctx.createRadialGradient(dx - rx * 0.25, dy - ry * 0.3, 0.4, dx, dy, rx * 1.12);
      dg.addColorStop(0, "rgba(255,255,255,0.28)");
      dg.addColorStop(0.65, "rgba(186,230,253,0.48)");
      dg.addColorStop(1, "rgba(224,242,254,0.82)");
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(224,242,254,0.8)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(dx, dy, rx * 0.68, 0.2, Math.PI - 0.2);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(dx - rx * 0.34, dy - ry * 0.34, Math.max(1, rx * 0.26), 0, Math.PI * 2);
      ctx.fill();
      sparklesOut.push({ x: dx - rx * 0.34, y: dy - ry * 0.34, r: 2.8 });
    }

    var pts = [
      { x: 24, y: 14, a: -0.3, s: 1.12 }, { x: 64, y: 22, a: -0.2, s: 1.02 },
      { x: 98, y: 26, a: 0.15, s: 0.88 }, { x: 38, y: 46, a: 1.15, s: 0.96 }
    ];
    for (var side = 0; side < 2; side++) {
      ctx.save();
      if (side === 1) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      ctx.strokeStyle = "rgba(134,239,172,0.58)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, 10); ctx.quadraticCurveTo(46, 18, 110, 28);
      ctx.moveTo(30, 16); ctx.quadraticCurveTo(44, 42, 46, 68);
      ctx.stroke();

      for (var k = 0; k < pts.length; k++) {
        var pt = pts[k];
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.a);
        ctx.scale(pt.s, pt.s);
        var lg = ctx.createLinearGradient(0, -5, 18, 5);
        lg.addColorStop(0, "rgba(74,222,128,0.68)");
        lg.addColorStop(1, "rgba(187,247,208,0.48)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.quadraticCurveTo(9, -8, 21, 0); ctx.quadraticCurveTo(9, 8, 0, 0);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.32)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(2, 0); ctx.lineTo(18, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function drawAutumnLeafCorners(ctx, w) {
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
      ctx.strokeStyle = "rgba(255,247,237,0.36)";
      ctx.lineWidth = 0.75;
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
      var ag = ctx.createRadialGradient(0, 0, 4, 0, 0, 150);
      ag.addColorStop(0, "rgba(251,191,36,0.28)");
      ag.addColorStop(1, "rgba(251,191,36,0)");
      ctx.fillStyle = ag;
      ctx.fillRect(0, 0, 165, 125);
      drawMaple(32, 24, 19, 0.25, "rgba(251,191,36,0.88)", "rgba(234,88,12,0.8)");
      drawMaple(78, 18, 15, -0.35, "rgba(245,158,11,0.84)", "rgba(185,28,28,0.76)");
      drawMaple(22, 56, 14, 0.7, "rgba(253,224,71,0.8)", "rgba(217,119,6,0.78)");
      drawMaple(56, 44, 12, -0.15, "rgba(234,88,12,0.74)", "rgba(153,27,27,0.72)");
      ctx.restore();
    }
  }
  /* ========================================================================
     4. Surface Controller (Glacial Cracks, 4-Layer Snow, Additive Micro-Lights)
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
          drawGlacialFrostAndCracks(artCtx, w, h, config.seed, config.compact ? 0.78 : 1, sparkles);
        }
        drawSnowcapAndIcicles(artCtx, w, h, config.seed, config.compact || config.lightTopOnly, sparkles);
        if (activeSeason === "newyear" && config.garland) {
          badgeBulbs = buildBadgeGarlandBulbs(artCtx, w, config.seed, config.compact || config.lightTopOnly);
        }
      } else if (!config.lightTopOnly) {
        if (activeSeason === "spring") drawSpringBlossomCorners(artCtx, w, h, config.seed);
        else if (activeSeason === "summer") drawSummerDewAndFoliage(artCtx, w, h, config.seed, sparkles);
        else if (activeSeason === "autumn") drawAutumnLeafCorners(artCtx, w);
      }

      if (treeCanvas && treeCtx) {
        treeCanvas.width = Math.floor(w * dpr);
        treeCanvas.height = Math.floor(h * dpr);
        treeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        treeCtx.clearRect(0, 0, w, h);

        if ((activeSeason === "newyear" || activeSeason === "winter") && w >= 520) {
          var th = Math.min(h * 0.94, 330);
          var tw = th * 0.72;
          var deco = activeSeason === "newyear";
          var leftTree = createTreeModel(tw, th, deco, config.seed + 501);
          var rightTree = createTreeModel(tw * 0.92, th * 0.92, deco, config.seed + 709);
          if (leftTree) bgTrees.push({ tree: leftTree, x: -tw * 0.14, y: h - th + 8, alpha: deco ? 0.88 : 0.56 });
          if (rightTree) bgTrees.push({ tree: rightTree, x: w - tw * 0.78, y: h - th * 0.92 + 8, alpha: deco ? 0.84 : 0.52 });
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

      if (badgeBulbs.length > 0) {
        glintCtx.save();
        glintCtx.globalCompositeOperation = "lighter";
        for (var b = 0; b < badgeBulbs.length; b++) {
          var bl = badgeBulbs[b];
          var pulse = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * bl.speed + bl.phase), 2);
          var distBoost = 0;
          if (isHovered) {
            var bdx = bl.x - cursorX, bdy = bl.y - cursorY;
            var bd = Math.sqrt(bdx * bdx + bdy * bdy);
            if (bd < 110) distBoost = (1 - bd / 110) * 0.65;
          }
          var hr = bl.r * (4 + (pulse + distBoost) * 4.4);
          var pal = BULB_PAL[bl.tone] || BULB_PAL.gold;
          var gg = glintCtx.createRadialGradient(bl.x, bl.y, 0.4, bl.x, bl.y, hr);
          gg.addColorStop(0, "rgba(255,255,255," + Math.min(1, 0.78 + pulse * 0.22).toFixed(3) + ")");
          gg.addColorStop(0.28, "rgba(" + pal.rgb + "," + Math.min(0.95, 0.48 + (pulse + distBoost) * 0.45).toFixed(3) + ")");
          gg.addColorStop(1, "rgba(" + pal.rgb + ",0)");
          glintCtx.fillStyle = gg;
          glintCtx.beginPath();
          glintCtx.arc(bl.x, bl.y, hr, 0, Math.PI * 2);
          glintCtx.fill();
        }
        glintCtx.restore();
      }

      if (treeCtx && bgTrees.length > 0 && activeSeason === "newyear") {
        treeCtx.clearRect(0, 0, w, h);
        for (var bt = 0; bt < bgTrees.length; bt++) {
          paintTreeLiveLights(treeCtx, bgTrees[bt].tree, bgTrees[bt].x, bgTrees[bt].y, t, bgTrees[bt].alpha);
        }
      }

      if (isHovered && sparkles.length > 0) {
        glintCtx.save();
        glintCtx.globalCompositeOperation = "lighter";
        for (var s = 0; s < sparkles.length; s++) {
          var sp = sparkles[s];
          var sdx = sp.x - cursorX, sdy = sp.y - cursorY, d2 = sdx * sdx + sdy * sdy;
          if (d2 < 27000) {
            var prox = 1 - Math.sqrt(d2) / 165;
            var tw = 0.5 + 0.5 * Math.sin(t * 7.5 + s * 2.1);
            drawStarGlint(
              glintCtx, sp.x, sp.y,
              sp.r * (0.95 + prox * 1.65) * (0.65 + tw * 0.5),
              "rgba(240,249,255," + (prox * 0.94).toFixed(3) + ")", 8
            );
          }
        }
        glintCtx.restore();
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
      var count = isCold ? 8 : 3;
      for (var i = 0; i < count; i++) {
        if (isCold) {
          drops.push({
            x: x + (-20 + Math.random() * 40), y: Math.max(6, y + Math.random() * 8),
            vx: -0.55 + Math.random() * 1.1, vy: 0.4 + Math.random() * 0.8,
            grav: 0.025, sway: 0.28, r: 1.2 + Math.random() * 2.1, rot: 0, vrot: 0,
            phase: Math.random() * 6.28, life: 0.84 + Math.random() * 0.24, decay: 0.013 + Math.random() * 0.008,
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
      if (drops.length > 68) drops = drops.slice(drops.length - 68);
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
        if (now - lastSpawn > 105 && (cursorY <= 30 || (cursorY <= 78 && (cursorX <= 120 || cursorX >= rect.width - 120)))) {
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
     5. Masterpiece Header Border Canvas Engine:
        - New Year: Volumetric Spruce Swags, Holly Berries, Gold Ribbon,
          Faceted C9 Filament Bulbs, Additive Pine Bounce Light & Wave Physics
        - Winter: Glacial Frosted Ledge with Faceted Glass Icicles & Glints
     ======================================================================== */

  function buildGarlandController() {
    var header = doc.querySelector(".site-header");
    if (!header) return null;

    var container = null;
    var canvas = null;
    var ctx = null;
    var staticBuf = null;
    var w = 0, h = 84, dpr = 1;
    var bulbs = [];
    var icicleGlints = [];
    var sparks = [];
    var rafId = 0;
    var lastTs = 0;
    var lastMoveX = 0;
    var lastMoveTs = 0;
    var hoverX = -999;
    var hoverY = -999;
    var pointerBound = false;

    var buildNewYearStaticSwags = function (sCtx, sw) {
      var rng = makeRng(20261225);
      var arches = sw < 640 ? 3 : sw < 1100 ? 4 : 5;
      var archW = sw / arches;
      var sag = sw < 640 ? 15 : 22;
      var topY = 5;
      bulbs = [];

      sCtx.save();
      sCtx.strokeStyle = "rgba(2, 8, 23, 0.24)";
      sCtx.lineWidth = sw < 640 ? 11 : 15;
      sCtx.lineCap = "round";
      sCtx.beginPath();
      for (var a0 = 0; a0 < arches; a0++) {
        var sx0 = a0 * archW, ex0 = (a0 + 1) * archW;
        if (a0 === 0) sCtx.moveTo(sx0, topY + 6);
        sCtx.quadraticCurveTo((sx0 + ex0) * 0.5, topY + sag * 1.85 + 6, ex0, topY + 6);
      }
      sCtx.stroke();
      sCtx.restore();

      var stepsPerArch = sw < 640 ? 22 : 34;
      sCtx.lineCap = "round";
      for (var a = 0; a < arches; a++) {
        var x1 = a * archW;
        var x2 = (a + 1) * archW;
        var mx = (x1 + x2) * 0.5;
        var cy = topY + sag * 1.85;

        for (var i = 0; i <= stepsPerArch; i++) {
          var u = i / stepsPerArch;
          var omu = 1 - u;
          var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
          var py = omu * omu * topY + 2 * omu * u * cy + u * u * topY;
          var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
          var ty = 2 * omu * (cy - topY) + 2 * u * (topY - cy);
          var tang = Math.atan2(ty, tx);

          var tuftN = sw < 640 ? 5 : 7;
          for (var n = 0; n < tuftN; n++) {
            var side = n % 2 === 0 ? 1 : -1;
            var spread = side * (0.45 + rng() * 1.05);
            var nLen = (sw < 640 ? 7 : 10.5) * (0.7 + rng() * 0.65);
            var na = tang + spread;
            var nx = px + Math.cos(na) * nLen;
            var ny = py + Math.sin(na) * nLen;
            var roll = rng();
            if (roll < 0.34) sCtx.strokeStyle = "rgba(4, 34, 24, 0.96)";
            else if (roll < 0.74) sCtx.strokeStyle = "rgba(15, 84, 58, 0.94)";
            else if (roll < 0.91) sCtx.strokeStyle = "rgba(22, 134, 80, 0.86)";
            else sCtx.strokeStyle = "rgba(219, 244, 255, 0.72)";
            sCtx.lineWidth = roll < 0.34 ? 1.8 : 1.3;
            sCtx.beginPath();
            sCtx.moveTo(px + (rng() - 0.5) * 3, py + (rng() - 0.5) * 2.5);
            sCtx.lineTo(nx, ny);
            sCtx.stroke();
          }

          if (i % 7 === 3 && sw >= 640) {
            drawBumpySnowPillow(sCtx, px, py - 2.5, 9 + rng() * 5, 3 + rng() * 1.5, tang * 0.4, rng);
          }
        }

        sCtx.save();
        sCtx.strokeStyle = "rgba(253, 224, 71, 0.78)";
        sCtx.lineWidth = 1.65;
        sCtx.beginPath();
        for (var g = 0; g <= 28; g++) {
          var gu = g / 28;
          var omgu = 1 - gu;
          var gx = omgu * omgu * x1 + 2 * omgu * gu * mx + gu * gu * x2;
          var gy = omgu * omgu * topY + 2 * omgu * gu * cy + gu * gu * topY + Math.sin(gu * Math.PI * 6) * 3.8;
          if (g === 0) sCtx.moveTo(gx, gy);
          else sCtx.lineTo(gx, gy);
        }
        sCtx.stroke();
        sCtx.restore();

        var perArch = sw < 640 ? 4 : 5;
        for (var b = 0; b < perArch; b++) {
          var bt = (b + 0.5) / perArch;
          var omt = 1 - bt;
          var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
          var by = omt * omt * topY + 2 * omt * bt * cy + bt * bt * topY;
          bulbs.push({
            x: bx,
            y: by + 3,
            tone: GARLAND_TONES[(a * 3 + b) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.5 + rng() * 1.7,
            angle: 0,
            vel: 0,
            boost: 0,
            scale: sw < 640 ? 0.78 : 1
          });
        }
      }

      for (var j = 1; j < arches; j++) {
        var jx = j * archW;
        var jy = topY + 3;

        sCtx.save();
        sCtx.strokeStyle = "#facc15";
        sCtx.fillStyle = "rgba(234, 179, 8, 0.85)";
        sCtx.lineWidth = 1.6;
        sCtx.beginPath();
        sCtx.ellipse(jx - 6, jy - 1, 5.5, 3, -0.35, 0, Math.PI * 2);
        sCtx.ellipse(jx + 6, jy - 1, 5.5, 3, 0.35, 0, Math.PI * 2);
        sCtx.fill();
        sCtx.restore();

        var bOffsets = [{ dx: -3.5, dy: 2 }, { dx: 3.5, dy: 2 }, { dx: 0, dy: -1.2 }];
        for (var bo = 0; bo < bOffsets.length; bo++) {
          var rx = jx + bOffsets[bo].dx;
          var ry = jy + bOffsets[bo].dy;
          var bg = sCtx.createRadialGradient(rx - 1, ry - 1, 0.4, rx, ry, 3.6);
          bg.addColorStop(0, "#fff1f2");
          bg.addColorStop(0.35, "#fb7185");
          bg.addColorStop(0.85, "#be123c");
          bg.addColorStop(1, "#4c0519");
          sCtx.fillStyle = bg;
          sCtx.beginPath();
          sCtx.arc(rx, ry, 3.4, 0, Math.PI * 2);
          sCtx.fill();
        }
      }
    };

    var buildWinterStaticIcicles = function (sCtx, sw) {
      var rng = makeRng(20260115);
      icicleGlints = [];

      var shelfG = sCtx.createLinearGradient(0, 0, 0, 9);
      shelfG.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      shelfG.addColorStop(0.55, "rgba(224, 242, 254, 0.84)");
      shelfG.addColorStop(1, "rgba(147, 197, 253, 0)");
      sCtx.fillStyle = shelfG;
      sCtx.fillRect(0, 0, sw, 9);

      var count = Math.max(12, Math.min(34, Math.floor(sw / 46)));
      for (var i = 0; i < count; i++) {
        var ix = ((i + 0.2 + rng() * 0.6) / count) * sw;
        var isCluster = i % 3 === 0;
        var len = (isCluster ? 16 : 9) + rng() * (sw < 640 ? 10 : 18);
        drawFacetedIcicle(sCtx, ix, 2, len, 2.2 + rng() * 2.1, icicleGlints);
      }
    };

    var drawFacetedBulb = function (c, b, intensity) {
      var pal = BULB_PAL[b.tone] || BULB_PAL.gold;
      var sc = b.scale;

      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.angle * (Math.PI / 180));
      c.scale(sc, sc);

      c.strokeStyle = "#0f172a";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(0, -3);
      c.lineTo(0, 2);
      c.stroke();

      var sockG = c.createLinearGradient(-4, 2, 4, 2);
      sockG.addColorStop(0, "#1e293b");
      sockG.addColorStop(0.5, "#64748b");
      sockG.addColorStop(1, "#0f172a");
      c.fillStyle = sockG;
      c.fillRect(-3.6, 1.5, 7.2, 5.5);

      c.fillStyle = "#facc15";
      c.fillRect(-3.8, 6.2, 7.6, 1.6);

      var bodyG = c.createRadialGradient(-2, 14, 1, 0, 17, 12);
      bodyG.addColorStop(0, pal.core);
      bodyG.addColorStop(0.42, pal.mid);
      bodyG.addColorStop(0.86, pal.deep);
      bodyG.addColorStop(1, "rgba(15, 23, 42, 0.72)");
      c.fillStyle = bodyG;

      c.beginPath();
      c.moveTo(-4, 7.8);
      c.bezierCurveTo(-7.2, 13, -6.4, 21.5, 0, 26.5);
      c.bezierCurveTo(6.4, 21.5, 7.2, 13, 4, 7.8);
      c.closePath();
      c.fill();

      c.strokeStyle = "rgba(255, 255, 255, " + (0.72 + intensity * 0.28).toFixed(2) + ")";
      c.lineWidth = 1.15;
      c.beginPath();
      c.moveTo(-1.3, 9.5);
      c.lineTo(-1.1, 16);
      c.quadraticCurveTo(0, 19.5, 1.1, 16);
      c.lineTo(1.3, 9.5);
      c.stroke();

      c.fillStyle = "rgba(255, 255, 255, 0.78)";
      c.beginPath();
      c.ellipse(-2.8, 13.5, 1.4, 3.6, 0.22, 0, Math.PI * 2);
      c.fill();

      c.globalCompositeOperation = "lighter";
      var bloomR = 19 + intensity * 18;
      var blG = c.createRadialGradient(0, 16, 1.2, 0, 16, bloomR);
      blG.addColorStop(0, "rgba(255,255,255," + Math.min(1, 0.52 + intensity * 0.48).toFixed(3) + ")");
      blG.addColorStop(0.28, "rgba(" + pal.rgb + "," + Math.min(0.95, 0.4 + intensity * 0.45).toFixed(3) + ")");
      blG.addColorStop(1, "rgba(" + pal.rgb + ",0)");
      c.fillStyle = blG;
      c.beginPath();
      c.arc(0, 16, bloomR, 0, Math.PI * 2);
      c.fill();

      var upG = c.createRadialGradient(0, -4, 1, 0, -4, 18);
      upG.addColorStop(0, "rgba(" + pal.rgb + "," + (0.22 + intensity * 0.26).toFixed(3) + ")");
      upG.addColorStop(1, "rgba(" + pal.rgb + ",0)");
      c.fillStyle = upG;
      c.beginPath();
      c.arc(0, -4, 18, 0, Math.PI * 2);
      c.fill();

      c.restore();
    };

    var rebuildStatic = function () {
      if (!canvas || !container) return;
      var rect = container.getBoundingClientRect();
      if (!rect.width) return;
      dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      w = Math.floor(rect.width);
      h = Math.floor(rect.height) || 84;

      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      staticBuf = doc.createElement("canvas");
      staticBuf.width = canvas.width;
      staticBuf.height = canvas.height;
      var sCtx = staticBuf.getContext("2d");
      if (!sCtx) return;
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      bulbs = [];
      icicleGlints = [];
      sparks = [];

      if (activeSeason === "newyear") buildNewYearStaticSwags(sCtx, w);
      else if (activeSeason === "winter") buildWinterStaticIcicles(sCtx, w);

      renderFrame(performance.now(), true);
    };

    var renderFrame = function (now, isStaticPass) {
      if (!ctx || !staticBuf || !w) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(staticBuf, 0, 0, w, h);

      var t = now * 0.001;
      var dt = lastTs ? Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000)) : 0.016;
      lastTs = now;

      if (activeSeason === "newyear") {
        for (var i = 0; i < bulbs.length; i++) {
          var b = bulbs[i];
          if (!isStaticPass) {
            b.vel += (-108 * b.angle - 4.4 * b.vel) * dt;
            b.angle += b.vel * dt;
            b.boost = Math.max(0, b.boost - dt * 1.4);
          }
          var breath = isStaticPass ? 0.45 : 0.35 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(t * b.speed + b.phase), 2);
          drawFacetedBulb(ctx, b, Math.min(1, breath + b.boost));
        }

        if (sparks.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          var alive = [];
          for (var s = 0; s < sparks.length; s++) {
            var sp = sparks[s];
            sp.x += sp.vx;
            sp.y += sp.vy;
            sp.vy += 0.045;
            sp.life -= sp.decay;
            if (sp.life > 0.02 && sp.y < h + 8) {
              drawStarGlint(ctx, sp.x, sp.y, sp.r * sp.life, "rgba(" + sp.rgb + "," + sp.life.toFixed(3) + ")", 4);
              alive.push(sp);
            }
          }
          sparks = alive;
          ctx.restore();
        }
      } else if (activeSeason === "winter" && hoverX > -100 && icicleGlints.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (var g = 0; g < icicleGlints.length; g++) {
          var ig = icicleGlints[g];
          var dx = ig.x - hoverX, dy = ig.y - hoverY;
          var d2 = dx * dx + dy * dy;
          if (d2 < 24000) {
            var prox = 1 - Math.sqrt(d2) / 155;
            var tw = 0.5 + 0.5 * Math.sin(t * 8 + g * 1.9);
            drawStarGlint(ctx, ig.x, ig.y, ig.r * (0.9 + prox * 1.4) * (0.7 + tw * 0.4), "rgba(240,249,255," + (prox * 0.92).toFixed(3) + ")", 8);
          }
        }
        ctx.restore();
      }
    };

    var loop = function (now) {
      rafId = 0;
      if (!container || !isHighActive() || doc.hidden) return;
      if (activeSeason !== "newyear" && activeSeason !== "winter") return;

      renderFrame(now, false);

      if (activeSeason === "newyear" || (activeSeason === "winter" && hoverX > -100)) {
        rafId = win.requestAnimationFrame(loop);
      }
    };

    var wake = function () {
      if (!rafId && container && isHighActive() && !doc.hidden) {
        if (activeSeason === "newyear" || (activeSeason === "winter" && hoverX > -100)) {
          lastTs = performance.now();
          rafId = win.requestAnimationFrame(loop);
        }
      }
    };

    var impulseBulb = function (idx, vel, boostVal, emitSparks) {
      if (idx < 0 || idx >= bulbs.length) return;
      var b = bulbs[idx];
      b.vel = Math.max(-320, Math.min(320, b.vel + vel));
      b.boost = Math.max(b.boost, boostVal);

      if (emitSparks) {
        var pal = BULB_PAL[b.tone] || BULB_PAL.gold;
        for (var k = 0; k < 7; k++) {
          sparks.push({
            x: b.x + (-7 + Math.random() * 14),
            y: b.y + 16,
            vx: -1.0 + Math.random() * 2.0,
            vy: -0.3 + Math.random() * 1.5,
            r: 3 + Math.random() * 2.6,
            life: 0.96,
            decay: 0.02 + Math.random() * 0.015,
            rgb: k % 3 === 0 ? "255,255,255" : pal.rgb
          });
        }
        if (sparks.length > 75) sparks = sparks.slice(sparks.length - 75);
      }
      wake();
    };

    var bindPassivePointer = function () {
      if (pointerBound || !isDesktopHover()) return;
      pointerBound = true;
      win.addEventListener("pointermove", function (e) {
        if (!container || !isHighActive() || doc.hidden) return;
        if (activeSeason !== "newyear" && activeSeason !== "winter") return;
        var rect = container.getBoundingClientRect();
        var relY = e.clientY - rect.top;
        if (relY < -14 || relY > rect.height + 10) {
          if (hoverX > -100) {
            hoverX = -999;
            hoverY = -999;
            if (activeSeason === "winter") renderFrame(performance.now(), true);
          }
          return;
        }
        var relX = e.clientX - rect.left;
        hoverX = relX;
        hoverY = relY;

        if (activeSeason === "winter") {
          wake();
          return;
        }

        var now = performance.now();
        var dx = now - lastMoveTs < 140 ? relX - lastMoveX : 12;
        lastMoveX = relX;
        lastMoveTs = now;
        var dir = dx === 0 ? 1 : dx > 0 ? 1 : -1;
        var mag = Math.min(230, Math.max(85, Math.abs(dx) * 9));

        for (var i = 0; i < bulbs.length; i++) {
          var b = bulbs[i];
          var bdx = relX - b.x;
          var bdy = relY - (b.y + 14);
          if (bdx * bdx + bdy * bdy < 580 && b.boost < 0.6) {
            impulseBulb(i, -dir * mag, 1, true);
            impulseBulb(i - 1, -dir * mag * 0.34, 0.52, false);
            impulseBulb(i + 1, -dir * mag * 0.34, 0.52, false);
          }
        }
      }, { passive: true });
    };

    var mount = function () {
      if (!container) {
        container = doc.createElement("div");
        container.id = "season-garland";
        container.className = "season-garland";
        container.setAttribute("aria-hidden", "true");

        canvas = doc.createElement("canvas");
        canvas.className = "season-garland-canvas";
        canvas.setAttribute("aria-hidden", "true");
        container.appendChild(canvas);
        try { ctx = canvas.getContext("2d"); } catch (_) { ctx = null; }
        header.appendChild(container);
        bindPassivePointer();
      }
      rebuildStatic();
      wake();
    };

    var unmount = function () {
      if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
      if (container && container.parentNode) container.parentNode.removeChild(container);
      container = canvas = ctx = staticBuf = null;
      bulbs = [];
      icicleGlints = [];
      sparks = [];
    };

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden && rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
      else wake();
    });

    return {
      sync: function () {
        if ((activeSeason === "newyear" || activeSeason === "winter") && !isReducedOrLite()) mount();
        else unmount();
      },
      resize: function () {
        if (container) { rebuildStatic(); wake(); }
      }
    };
  }

  /* ========================================================================
     6. Cinema Two-Plane Hero Atmosphere + Gusting Turbulence + 3D Spruce Trees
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
        var mainH = Math.min(h * 0.92, 540);
        var mainW = mainH * 0.72;
        var mainTree = createTreeModel(mainW, mainH, deco, 901);
        if (mainTree) heroTrees.push({ tree: mainTree, x: w - mainW * 0.76, y: h - mainH + 14, alpha: deco ? 0.94 : 0.68 });
        if (w >= 1120) {
          var sideH = mainH * 0.7, sideW = sideH * 0.72;
          var sideTree = createTreeModel(sideW, sideH, deco, 412);
          if (sideTree) heroTrees.push({ tree: sideTree, x: -sideW * 0.3, y: h - sideH + 12, alpha: deco ? 0.68 : 0.46 });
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
        for (var i = 0; i < 76; i++) {
          var stratum = i < 28 ? 0 : i < 54 ? 1 : 2;
          backParticles.push({
            kind: "flake",
            sprite: stratum === 0 ? 2 : stratum === 1 ? 1 : 0,
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: stratum === 0 ? 5 + Math.random() * 5 : stratum === 1 ? 10 + Math.random() * 6 : 15 + Math.random() * 10,
            vy: stratum === 0 ? 0.36 + Math.random() * 0.28 : stratum === 1 ? 0.64 + Math.random() * 0.42 : 0.92 + Math.random() * 0.55,
            vx: -0.18 + Math.random() * 0.42,
            depth: stratum === 0 ? 0.45 : stratum === 1 ? 0.85 : 1.25,
            rot: Math.random() * 6.28,
            vrot: -0.018 + Math.random() * 0.036,
            phase: Math.random() * 6.28,
            sway: stratum === 0 ? 0.25 : stratum === 1 ? 0.5 : 0.72,
            alpha: stratum === 0 ? 0.5 + Math.random() * 0.28 : stratum === 1 ? 0.68 + Math.random() * 0.24 : 0.8 + Math.random() * 0.2
          });
        }
        for (var f = 0; f < 16; f++) {
          var isBokeh = f % 2 === 0;
          frontParticles.push({
            kind: "flake",
            sprite: isBokeh ? 3 : 0,
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: isBokeh ? 22 + Math.random() * 18 : 17 + Math.random() * 9,
            vy: 1.05 + Math.random() * 0.72,
            vx: -0.15 + Math.random() * 0.55,
            depth: 1.65,
            rot: Math.random() * 6.28,
            vrot: -0.02 + Math.random() * 0.04,
            phase: Math.random() * 6.28,
            sway: 0.85,
            alpha: isBokeh ? 0.34 + Math.random() * 0.22 : 0.56 + Math.random() * 0.24
          });
        }
        if (activeSeason === "newyear") {
          for (var s = 0; s < 24; s++) {
            backParticles.push({
              kind: "spark", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.4 + Math.random() * 2.8, vy: -0.24 - Math.random() * 0.34,
              vx: -0.15 + Math.random() * 0.3, phase: Math.random() * 6.28, alpha: 0.55 + Math.random() * 0.42
            });
          }
        }
      } else if (activeSeason === "spring") {
        for (var p = 0; p < 36; p++) {
          (p < 27 ? backParticles : frontParticles).push({
            kind: "petal", x: Math.random() * bw, y: Math.random() * bh,
            size: p < 27 ? 5.5 + Math.random() * 4.5 : 8.5 + Math.random() * 5,
            vx: 0.42 + Math.random() * 0.62, vy: 0.3 + Math.random() * 0.45,
            rot: Math.random() * 6.28, vrot: -0.025 + Math.random() * 0.05,
            flip: Math.random() * 6.28, vflip: 0.022 + Math.random() * 0.035,
            phase: Math.random() * 6.28, alpha: p < 27 ? 0.68 + Math.random() * 0.28 : 0.5 + Math.random() * 0.25,
            rgb: SPRING_RGB[p % SPRING_RGB.length]
          });
        }
      } else if (activeSeason === "summer") {
        if (activeTime === "evening") {
          for (var ff = 0; ff < 30; ff++) {
            (ff < 22 ? backParticles : frontParticles).push({
              kind: "firefly", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.2 + Math.random() * 2.4, angle: Math.random() * 6.28,
              speed: 0.24 + Math.random() * 0.34, turn: -0.02 + Math.random() * 0.04,
              phase: Math.random() * 6.28, pulseSpeed: 1.5 + Math.random() * 1.9
            });
          }
        } else {
          for (var m = 0; m < 34; m++) {
            (m < 25 ? backParticles : frontParticles).push({
              kind: "fluff", x: Math.random() * bw, y: Math.random() * bh,
              r: 2 + Math.random() * 2.8, vx: 0.26 + Math.random() * 0.4, vy: -0.06 - Math.random() * 0.14,
              phase: Math.random() * 6.28, alpha: 0.38 + Math.random() * 0.36, warm: m % 2 === 0
            });
          }
        }
      } else {
        for (var a = 0; a < 34; a++) {
          (a < 25 ? backParticles : frontParticles).push({
            kind: "leaf", x: Math.random() * bw, y: Math.random() * bh,
            size: a < 25 ? 7.5 + Math.random() * 6 : 11.5 + Math.random() * 6,
            vx: 0.34 + Math.random() * 0.58, vy: 0.5 + Math.random() * 0.62,
            rot: Math.random() * 6.28, vrot: -0.02 + Math.random() * 0.04,
            flip: Math.random() * 6.28, vflip: 0.025 + Math.random() * 0.032,
            phase: Math.random() * 6.28, alpha: a < 25 ? 0.74 + Math.random() * 0.24 : 0.58 + Math.random() * 0.24,
            rgb: AUTUMN_RGB[a % AUTUMN_RGB.length], maple: a % 2 === 0
          });
        }
      }
    };

    var updateAndDrawList = function (ctx, list, t, gust) {
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.kind === "flake") {
          p.x += p.vx + Math.sin(t * 1.2 + p.phase) * p.sway + (windX * 1.6 + gust) * p.depth;
          p.y += p.vy + windY * 0.28 * p.depth;
          p.rot += p.vrot + gust * 0.008;
          if (p.y > h + 28) { p.y = -24; p.x = Math.random() * w; }
          if (p.x > w + 30) p.x = -26;
          if (p.x < -30) p.x = w + 26;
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
          drawStarGlint(ctx, p.x, p.y, p.r * (0.7 + tw * 0.75), "rgba(254,240,138," + (p.alpha * tw).toFixed(3) + ")", 4);
        } else if (p.kind === "petal") {
          p.x += p.vx + Math.sin(t * 1.4 + p.phase) * 0.5 + windX * 1.6 + gust * 0.6;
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
          var fAlpha = 0.22 + glow * 0.78;
          var radF = p.r * (2.5 + glow * 3);
          var ff = ctx.createRadialGradient(p.x, p.y, 0.4, p.x, p.y, radF);
          ff.addColorStop(0, "rgba(254,249,195," + fAlpha.toFixed(3) + ")");
          ff.addColorStop(0.42, "rgba(250,204,21," + (fAlpha * 0.5).toFixed(3) + ")");
          ff.addColorStop(1, "rgba(250,204,21,0)");
          ctx.fillStyle = ff;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radF, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "leaf") {
          p.x += p.vx + Math.sin(t * 1.5 + p.phase) * 0.85 + windX * 1.9 + gust * 0.8;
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
      var gust = Math.sin(t * 0.38) * 0.65 + Math.sin(t * 1.07) * 0.32;
      for (var ti = 0; ti < heroTrees.length; ti++) {
        paintTreeLiveLights(bCtx, heroTrees[ti].tree, heroTrees[ti].x, heroTrees[ti].y, t, heroTrees[ti].alpha);
      }
      updateAndDrawList(bCtx, backParticles, t, gust);
      updateAndDrawList(fCtx, frontParticles, t, gust);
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
        targetWindX = (cursorX / rect.width - 0.5) * 2.2;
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
