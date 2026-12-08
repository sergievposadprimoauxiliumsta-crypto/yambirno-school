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

  var activeSeason = "newyear";
  var activeTime = "day";
  var overrideSeason = null;
  var overrideTime = null;
  var previewBarEl = null;
  var garlandCtrl = null;
  var heroCtrl = null;
var footerCtrl = null;
  var surfaceCtrls = [];
  var resizeTimer = 0;
  var loopTasks = [];
  var masterRafId = 0;

  function runMasterLoop(ts) {
    masterRafId = 0;
    if (!isHighActive() || doc.hidden) return;
    var anyActive = false;
    for (var i = 0; i < loopTasks.length; i++) {
      var task = loopTasks[i];
      if (!task.active) continue;
      var minGap = task.getInterval ? task.getInterval() : 0;
      if (minGap === 0 || ts - task.lastRun >= minGap) {
        task.lastRun = ts;
        task.step(ts);
      }
      if (task.active) anyActive = true;
    }
    if (anyActive) {
      masterRafId = win.requestAnimationFrame(runMasterLoop);
    }
  }

  function registerLoopTask(stepFn, getIntervalFn) {
    var task = {
      step: stepFn,
      getInterval: getIntervalFn || null,
      active: false,
      lastRun: 0
    };
    loopTasks.push(task);
    return {
      start: function () {
        if (!isHighActive() || doc.hidden) return;
        task.active = true;
        if (!masterRafId) {
          masterRafId = win.requestAnimationFrame(runMasterLoop);
        }
      },
      stop: function () {
        task.active = false;
      }
    };
  }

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
    if (m === 12 || (m === 1 && d <= 10)) return "newyear";
    if (m === 1 || m === 2) return "winter";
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
      var rr = k > 0 ? r * 0.52 : r;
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
     1. Four Crystalline Snowflake & Bokeh Sprites (60 fps Hero)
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
        bg.addColorStop(0, "rgba(255,255,255,0.9)");
        bg.addColorStop(0.38, "rgba(224,242,254,0.65)");
        bg.addColorStop(0.76, "rgba(147,197,253,0.2)");
        bg.addColorStop(1, "rgba(147,197,253,0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 2) {
        var dg = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, cx - 1);
        dg.addColorStop(0, "rgba(255,255,255,1)");
        dg.addColorStop(0.45, "rgba(224,242,254,0.82)");
        dg.addColorStop(0.8, "rgba(59,130,246,0.25)");
        dg.addColorStop(1, "rgba(59,130,246,0)");
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
        ctx.fill();
      } else {
        var r = cx - 4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = "rgba(30, 58, 138, 0.38)";
        ctx.shadowBlur = 3.2;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
        ctx.lineCap = "round";

        for (var arm = 0; arm < 6; arm++) {
          ctx.save();
          ctx.rotate((arm * Math.PI) / 3);
          ctx.lineWidth = type === 0 ? 1.5 : 1.25;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -r);
          ctx.stroke();

          ctx.lineWidth = 1.0;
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
        var hr = type === 0 ? 3.5 : 4.2;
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
     2. Photorealistic Lush 3D Spruce Tree (Natural Draped Snow, Grounded Trunk,
        Feathery Curved Needles, Recessed Baubles, Refined 3D Star)
     ======================================================================== */

  function drawFeatheryPineBough(ctx, x1, y1, x2, y2, thickness, rng, snowAmt) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    if (len < 6) return;
    var ang = Math.atan2(dy, dx);
    var sag = len * 0.14;
    var mx = (x1 + x2) * 0.5;
    var my = (y1 + y2) * 0.5 + sag;

    var steps = Math.max(8, Math.floor(len / 4.2));
    ctx.lineCap = "round";
    for (var pass = 0; pass < 3; pass++) {
      for (var i = 0; i <= steps; i++) {
        var u = i / steps;
        var omu = 1 - u;
        var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
        var py = omu * omu * y1 + 2 * omu * u * my + u * u * y2;
        var taper = 1 - u * 0.42;
        var nl = thickness * taper * (0.72 + rng() * 0.52);

        for (var side = -1; side <= 1; side += 2) {
          var na = ang + side * (0.48 + rng() * 0.48) + 0.12;
          var ctrlA = ang + side * 0.25;
          var ex = px + Math.cos(na) * nl;
          var ey = py + Math.sin(na) * nl + nl * 0.14;
          var cx = px + Math.cos(ctrlA) * nl * 0.55;
          var cy = py + Math.sin(ctrlA) * nl * 0.55;

          if (pass === 0) {
            ctx.strokeStyle = "rgba(3, 28, 20, 0.92)";
            ctx.lineWidth = 2.1;
          } else if (pass === 1) {
            ctx.strokeStyle = rng() > 0.45 ? "rgba(13, 74, 51, 0.9)" : "rgba(18, 96, 63, 0.86)";
            ctx.lineWidth = 1.45;
          } else {
            if (rng() > 0.58) continue;
            ctx.strokeStyle = rng() > 0.3
              ? "rgba(34, 134, 86, 0.72)"
              : "rgba(219, 244, 255, " + (0.28 + snowAmt * 0.32).toFixed(2) + ")";
            ctx.lineWidth = 1.05;
          }

          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();
        }
      }
    }

    if (snowAmt > 0.2) {
      var snowStart = 0.26 + rng() * 0.12;
      var snowEnd = 0.94;
      var topPts = [];
      var botPts = [];
      var sSegs = 7;

      for (var s = 0; s <= sSegs; s++) {
        var su = snowStart + (snowEnd - snowStart) * (s / sSegs);
        var oms = 1 - su;
        var sx = oms * oms * x1 + 2 * oms * su * mx + su * su * x2;
        var sy = oms * oms * y1 + 2 * oms * su * my + su * su * y2;
        var arch = Math.sin((s / sSegs) * Math.PI);
        var thick = (2.2 + thickness * 0.34 * snowAmt) * arch * (0.7 + rng() * 0.55);
        var ragged = (rng() - 0.35) * thick * 0.55;
        topPts.push({ x: sx, y: sy - thick * 0.92 });
        botPts.push({ x: sx, y: sy + thick * 0.38 + ragged });
      }

      ctx.fillStyle = "rgba(4, 22, 42, 0.32)";
      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y + 2);
      for (var t1 = 1; t1 < topPts.length; t1++) ctx.lineTo(topPts[t1].x, topPts[t1].y + 2);
      for (var b1 = botPts.length - 1; b1 >= 0; b1--) ctx.lineTo(botPts[b1].x, botPts[b1].y + 2.5);
      ctx.closePath();
      ctx.fill();

      var minY = topPts[Math.floor(sSegs / 2)].y - 2;
      var maxY = botPts[Math.floor(sSegs / 2)].y + 3;
      var sGrad = ctx.createLinearGradient(0, minY, 0, maxY);
      sGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      sGrad.addColorStop(0.58, "rgba(229, 243, 255, 0.9)");
      sGrad.addColorStop(1, "rgba(147, 197, 253, 0.68)");
      ctx.fillStyle = sGrad;

      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (var t2 = 1; t2 < topPts.length; t2++) ctx.lineTo(topPts[t2].x, topPts[t2].y);
      for (var b2 = botPts.length - 1; b2 >= 0; b2--) ctx.lineTo(botPts[b2].x, botPts[b2].y);
      ctx.closePath();
      ctx.fill();
    }
  }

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
    var topY = height * 0.085;
    var foliageBaseY = height * 0.885;
    var groundY = height * 0.985;
    var treeH = foliageBaseY - topY;
    var maxHalfW = width * 0.44;
    var lights = [];
    var baubles = [];

    var aura = ctx.createRadialGradient(cx, topY + treeH * 0.5, 8, cx, topY + treeH * 0.52, maxHalfW * 1.25);
    if (decorated) {
      aura.addColorStop(0, "rgba(251, 191, 36, 0.22)");
      aura.addColorStop(0.5, "rgba(56, 189, 248, 0.1)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    } else {
      aura.addColorStop(0, "rgba(186, 230, 253, 0.22)");
      aura.addColorStop(0.55, "rgba(96, 165, 250, 0.08)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    }
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    var trunkTopY = foliageBaseY - height * 0.07;
    var trunkW = Math.max(10, width * 0.095);
    var trGrad = ctx.createLinearGradient(cx - trunkW * 0.6, 0, cx + trunkW * 0.6, 0);
    trGrad.addColorStop(0, "#160d07");
    trGrad.addColorStop(0.32, "#3a2214");
    trGrad.addColorStop(0.55, "#4d2f1c");
    trGrad.addColorStop(0.85, "#23140c");
    trGrad.addColorStop(1, "#0f0804");
    ctx.fillStyle = trGrad;
    ctx.beginPath();
    ctx.moveTo(cx - trunkW * 0.42, trunkTopY);
    ctx.lineTo(cx + trunkW * 0.42, trunkTopY);
    ctx.lineTo(cx + trunkW * 0.64, groundY + 4);
    ctx.lineTo(cx - trunkW * 0.64, groundY + 4);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(12, 6, 3, 0.58)";
    ctx.lineWidth = 1;
    for (var bk = -2; bk <= 2; bk++) {
      ctx.beginPath();
      ctx.moveTo(cx + bk * (trunkW * 0.16), trunkTopY + 4);
      ctx.quadraticCurveTo(cx + bk * (trunkW * 0.2) + (rng() - 0.5) * 3, (trunkTopY + groundY) * 0.5, cx + bk * (trunkW * 0.24), groundY);
      ctx.stroke();
    }

    var moundH = height * 0.095;
    var mGrad = ctx.createLinearGradient(0, groundY - moundH, 0, height);
    mGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    mGrad.addColorStop(0.55, "rgba(224, 242, 254, 0.9)");
    mGrad.addColorStop(1, "rgba(147, 197, 253, 0.72)");
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.moveTo(cx - maxHalfW * 0.92, height + 2);
    ctx.quadraticCurveTo(cx - maxHalfW * 0.36, groundY - moundH * 1.08, cx, groundY - moundH * 0.65);
    ctx.quadraticCurveTo(cx + maxHalfW * 0.38, groundY - moundH * 1.02, cx + maxHalfW * 0.92, height + 2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(15, 36, 72, 0.22)";
    ctx.beginPath();
    ctx.ellipse(cx, groundY - moundH * 0.32, maxHalfW * 0.42, moundH * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    var tiers = 10;
    for (var t = tiers - 1; t >= 0; t--) {
      var frac = t / (tiers - 1);
      var yBase = topY + treeH * (0.1 + frac * 0.9);
      var tierH = treeH * (0.13 + frac * 0.055);
      var halfW = maxHalfW * (0.14 + Math.pow(frac, 0.88) * 0.86);

      var coreG = ctx.createRadialGradient(cx, yBase - tierH * 0.45, 2, cx, yBase, halfW * 0.96);
      coreG.addColorStop(0, "#093225");
      coreG.addColorStop(0.65, "#041e16");
      coreG.addColorStop(1, "rgba(2, 14, 10, 0)");
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.moveTo(cx, yBase - tierH * 1.15);
      ctx.quadraticCurveTo(cx + halfW * 0.58, yBase - tierH * 0.32, cx + halfW * 0.9, yBase + 4);
      ctx.quadraticCurveTo(cx, yBase + 14, cx - halfW * 0.9, yBase + 4);
      ctx.quadraticCurveTo(cx - halfW * 0.58, yBase - tierH * 0.32, cx, yBase - tierH * 1.15);
      ctx.fill();

      var boughs = 3 + Math.floor(frac * 6);
      for (var br = 0; br < boughs; br++) {
        var u = boughs === 1 ? 0.5 : br / (boughs - 1);
        var sgn = (u - 0.5) * 2;
        var ox = cx + sgn * halfW * 0.16;
        var oy = yBase - tierH * (0.68 - Math.abs(sgn) * 0.22);
        var ex = cx + sgn * halfW * (0.86 + rng() * 0.16);
        var ey = yBase + (1 - Math.abs(sgn) * 0.45) * 7 + (rng() - 0.5) * 5;
        var bThick = 6.5 + frac * 6.2;
        drawFeatheryPineBough(ctx, ox, oy, ex, ey, bThick, rng, 0.58 + rng() * 0.38);
      }

      if (decorated && t >= 1 && t <= tiers - 1) {
        var gx1 = cx - halfW * 0.78;
        var gy1 = yBase - tierH * 0.32;
        var gx2 = cx + halfW * 0.8;
        var gy2 = yBase - tierH * 0.08;
        var gcx = (gx1 + gx2) * 0.5;
        var gcy = Math.max(gy1, gy2) + 10 + frac * 9;

        ctx.strokeStyle = "rgba(253, 224, 71, 0.42)";
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(gx1, gy1);
        ctx.quadraticCurveTo(gcx, gcy, gx2, gy2);
        ctx.stroke();

        var bulbsOnSwag = 4 + Math.floor(frac * 4);
        for (var b = 0; b < bulbsOnSwag; b++) {
          var bt = (b + 0.5) / bulbsOnSwag;
          var omt = 1 - bt;
          lights.push({
            x: omt * omt * gx1 + 2 * omt * bt * gcx + bt * bt * gx2,
            y: omt * omt * gy1 + 2 * omt * bt * gcy + bt * bt * gy2,
            tone: GARLAND_TONES[(t * 3 + b) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.5 + rng() * 1.9,
            r: 2.1 + rng() * 1.2
          });
        }

        if (t >= 2) {
          var baubleCount = 1 + Math.floor(frac * 3);
          for (var bb = 0; bb < baubleCount; bb++) {
            var bbu = (bb + 0.5 + (rng() - 0.5) * 0.35) / baubleCount;
            baubles.push({
              x: cx - halfW * 0.64 + bbu * halfW * 1.28,
              y: yBase - tierH * (0.12 + rng() * 0.35),
              r: 3.8 + frac * 2.2 + rng() * 1.2,
              tone: (t + bb) % 3 === 0 ? "ruby" : (t + bb) % 3 === 1 ? "gold" : "ice"
            });
          }
        }
      }
    }

    drawFeatheryPineBough(ctx, cx, topY + treeH * 0.14, cx, topY + 2, 5.5, rng, 0.5);

    for (var bi = 0; bi < baubles.length; bi++) {
      var bo = baubles[bi];
      var pal = BULB_PAL[bo.tone] || BULB_PAL.gold;
      ctx.save();
      ctx.fillStyle = "rgba(2, 10, 20, 0.48)";
      ctx.beginPath();
      ctx.arc(bo.x + 1, bo.y + 2, bo.r, 0, Math.PI * 2);
      ctx.fill();

      var bg2 = ctx.createRadialGradient(bo.x - bo.r * 0.34, bo.y - bo.r * 0.34, bo.r * 0.1, bo.x, bo.y, bo.r);
      bg2.addColorStop(0, pal.core);
      bg2.addColorStop(0.36, pal.mid);
      bg2.addColorStop(0.84, pal.deep);
      bg2.addColorStop(1, "#090d1a");
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.arc(bo.x, bo.y, bo.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.ellipse(bo.x - bo.r * 0.32, bo.y - bo.r * 0.32, bo.r * 0.24, bo.r * 0.13, -0.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#fde047";
      ctx.fillRect(bo.x - bo.r * 0.28, bo.y - bo.r - 1.5, bo.r * 0.56, 2);
      ctx.restore();
    }

    var starPos = { x: cx, y: topY - 1 };
    if (decorated) {
      var sr = Math.max(9, Math.min(18, width * 0.068));
      var stg = ctx.createRadialGradient(cx, starPos.y, 1, cx, starPos.y, sr * 2.1);
      stg.addColorStop(0, "rgba(255, 255, 255, 0.92)");
      stg.addColorStop(0.35, "rgba(254, 240, 138, 0.55)");
      stg.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = stg;
      ctx.beginPath();
      ctx.arc(cx, starPos.y, sr * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, starPos.y);
      for (var p = 0; p < 5; p++) {
        var aOut = -Math.PI / 2 + (p * Math.PI * 2) / 5;
        var aInL = aOut - Math.PI / 5;
        var aInR = aOut + Math.PI / 5;
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(aOut) * sr, Math.sin(aOut) * sr);
        ctx.lineTo(Math.cos(aInL) * sr * 0.42, Math.sin(aInL) * sr * 0.42);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#d97706";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(aOut) * sr, Math.sin(aOut) * sr);
        ctx.lineTo(Math.cos(aInR) * sr * 0.42, Math.sin(aInR) * sr * 0.42);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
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
      var pulse = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(t * l.speed + l.phase), 2);
      var lx = offsetX + l.x;
      var ly = offsetY + l.y;
      var pal = BULB_PAL[l.tone] || BULB_PAL.gold;
      var haloR = l.r * (3.2 + pulse * 3.4);

      var g = ctx.createRadialGradient(lx, ly, 0.4, lx, ly, haloR);
      g.addColorStop(0, "rgba(255,255,255," + (0.68 + pulse * 0.32).toFixed(3) + ")");
      g.addColorStop(0.28, "rgba(" + pal.rgb + "," + (0.42 + pulse * 0.38).toFixed(3) + ")");
      g.addColorStop(1, "rgba(" + pal.rgb + ",0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    if (tree.star) {
      var sp = 0.6 + 0.4 * Math.sin(t * 2.6);
      drawStarGlint(
        ctx, offsetX + tree.star.x, offsetY + tree.star.y,
        Math.min(20, tree.w * 0.068) * (0.85 + sp * 0.3),
        "rgba(255, 251, 235, " + (0.55 + sp * 0.38).toFixed(3) + ")", 4
      );
    }
    ctx.restore();
  }

  /* ========================================================================
     3. Relief Icicles, Exterior Top-Border Snowdrift + Rim Garland,
        Delicate Window-Pane Corner Frost (Strictly Behind Text) & Botanicals
     ======================================================================== */

  function drawReliefIcicle(ctx, ix, topY, len, halfBase, rng, sparklesOut) {
    var midW = halfBase * (0.42 + rng() * 0.14);
    var tipShift = (rng() - 0.5) * 1.4;

    ctx.fillStyle = "rgba(6, 24, 54, 0.38)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.5, topY);
    ctx.quadraticCurveTo(ix + midW * 1.15, topY + len * 0.58, ix + tipShift + 1, topY + len + 1);
    ctx.lineTo(ix + halfBase * 1.08, topY);
    ctx.closePath();
    ctx.fill();

    var ig = ctx.createLinearGradient(ix - halfBase, topY, ix + halfBase, topY + len);
    ig.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    ig.addColorStop(0.28, "rgba(224, 242, 254, 0.84)");
    ig.addColorStop(0.68, "rgba(125, 211, 252, 0.58)");
    ig.addColorStop(1, "rgba(240, 249, 255, 0.92)");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(ix - halfBase, topY);
    ctx.bezierCurveTo(ix - halfBase * 0.72, topY + len * 0.36, ix - midW * 0.6, topY + len * 0.72, ix + tipShift, topY + len);
    ctx.bezierCurveTo(ix + midW * 0.75, topY + len * 0.72, ix + halfBase * 0.65, topY + len * 0.36, ix + halfBase, topY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.62, topY);
    ctx.lineTo(ix - halfBase * 0.08, topY);
    ctx.lineTo(ix + tipShift - 0.3, topY + len * 0.88);
    ctx.closePath();
    ctx.fill();

    if (len > 14) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.beginPath();
      ctx.ellipse(ix + tipShift * 0.3, topY + len * 0.35, 0.65, 1.4, 0, 0, Math.PI * 2);
      ctx.ellipse(ix + tipShift * 0.5, topY + len * 0.58, 0.5, 1.0, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.45, topY + 1.5);
    ctx.lineTo(ix + tipShift - 0.2, topY + len * 0.88);
    ctx.stroke();

    if (sparklesOut) sparklesOut.push({ x: ix + tipShift, y: topY + len - 1, r: 3.2 });
  }

  function drawTopEdgeSnowAndGarland(ctx, w, h, seed, compact, withGarland, sparklesOut) {
    var rng = makeRng(seed);
    var isSmall = w < 480;
    var borderY = compact ? 13 : 16;
    var step = 8;
    var topPts = [];
    var botPts = [];

    for (var x = 0; x <= w + step; x += step) {
      var u = Math.min(1, x / Math.max(1, w));
      var endTaper = Math.sin(u * Math.PI);
      var edgePinch = Math.pow(endTaper, 0.28);
      var ridgeH = (compact ? 6.5 : 9.5) * edgePinch * (isSmall ? 0.78 : 1);
      var bump =
        Math.sin(x * 0.025 + seed) * (compact ? 2.1 : 3.1) +
        Math.sin(x * 0.068 + seed * 1.8) * (compact ? 1.2 : 1.9) +
        Math.cos(x * 0.14) * 0.8;
      var lipDrop = (compact ? 3.2 : 4.6) * edgePinch + Math.sin(x * 0.05 + seed) * 1.4;
      topPts.push({ x: Math.min(w, x), y: Math.max(1.5, borderY - ridgeH - bump * 0.65) });
      botPts.push({ x: Math.min(w, x), y: borderY + Math.max(1.2, lipDrop) });
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, borderY);
    for (var s1 = 0; s1 < botPts.length; s1++) ctx.lineTo(botPts[s1].x, botPts[s1].y + 3.2);
    ctx.lineTo(w, borderY);
    ctx.closePath();
    ctx.fillStyle = "rgba(2, 8, 24, 0.36)";
    ctx.fill();

    var icCount = isSmall ? 5 : compact ? 7 : Math.max(9, Math.min(16, Math.floor(w / 68)));
    for (var ic = 0; ic < icCount; ic++) {
      var ix = (0.04 + ((ic + 0.25 + rng() * 0.5) / icCount) * 0.92) * w;
      var pIdx = Math.min(botPts.length - 1, Math.floor(ix / step));
      var startY = botPts[pIdx].y - 1.5;
      var maxLen = Math.max(6, h - startY - 3);
      var icLen = Math.min(maxLen, (compact ? 7 : 10) + rng() * (compact ? 8 : 12));
      drawReliefIcicle(ctx, ix, startY, icLen, 2.0 + rng() * 1.8, rng, sparklesOut);
    }

    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (var t1 = 1; t1 < topPts.length; t1++) ctx.lineTo(topPts[t1].x, topPts[t1].y);
    for (var b1 = botPts.length - 1; b1 >= 0; b1--) ctx.lineTo(botPts[b1].x, botPts[b1].y);
    ctx.closePath();

    var snowG = ctx.createLinearGradient(0, 2, 0, borderY + 7);
    snowG.addColorStop(0, "rgba(255, 255, 255, 1)");
    snowG.addColorStop(0.52, "rgba(241, 248, 255, 0.97)");
    snowG.addColorStop(0.84, "rgba(186, 230, 253, 0.92)");
    snowG.addColorStop(1, "rgba(125, 211, 252, 0.8)");
    ctx.fillStyle = snowG;
    ctx.fill();

    ctx.save();
    ctx.clip();
    for (var g = 0; g < Math.floor(w / 12); g++) {
      var gx = rng() * w;
      var gy = 3 + rng() * (borderY + 3);
      var gr = 2 + rng() * 4;
      ctx.fillStyle = g % 2 === 0 ? "rgba(255,255,255,0.58)" : "rgba(147,197,253,0.22)";
      ctx.beginPath();
      ctx.ellipse(gx, gy, gr, gr * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y + 0.5);
    for (var t2 = 1; t2 < topPts.length; t2++) ctx.lineTo(topPts[t2].x, topPts[t2].y + 0.5);
    ctx.stroke();

    var bulbs = [];
    if (withGarland) {
      var swags = isSmall ? 2 : Math.max(3, Math.min(6, Math.round(w / 180)));
      var sag = compact ? 5.5 : 8.5;
      var yAnchor = borderY - 1.5;

      for (var s = 0; s < swags; s++) {
        var x1 = 10 + (s / swags) * (w - 20);
        var x2 = 10 + ((s + 1) / swags) * (w - 20);
        var mx = (x1 + x2) * 0.5;
        var cy = yAnchor + sag * 1.4;

        var tufts = compact ? 10 : 14;
        for (var k = 0; k <= tufts; k++) {
          var ku = k / tufts;
          var omk = 1 - ku;
          var px = omk * omk * x1 + 2 * omk * ku * mx + ku * ku * x2;
          var py = omk * omk * yAnchor + 2 * omk * ku * cy + ku * ku * yAnchor;
          ctx.strokeStyle = k % 2 === 0 ? "rgba(14, 78, 52, 0.85)" : "rgba(6, 48, 32, 0.88)";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + (rng() - 0.5) * 6, py + 2.5 + rng() * 3.5);
          ctx.moveTo(px, py);
          ctx.lineTo(px + (rng() - 0.5) * 5, py - 2 - rng() * 2.5);
          ctx.stroke();
        }

        ctx.strokeStyle = "rgba(15, 23, 42, 0.72)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x1, yAnchor);
        ctx.quadraticCurveTo(mx, cy, x2, yAnchor);
        ctx.stroke();

        var perSwag = isSmall ? 3 : 4;
        for (var b = 0; b < perSwag; b++) {
          var bt = (b + 0.5) / perSwag;
          var omt = 1 - bt;
          var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
          var by = omt * omt * yAnchor + 2 * omt * bt * cy + bt * bt * yAnchor;
          bulbs.push({
            x: bx,
            y: by + 3.2,
            tone: GARLAND_TONES[(s * 3 + b + seed) % GARLAND_TONES.length],
            phase: (s * 4.2 + b * 1.6) % 6.28,
            speed: 1.7 + ((b + s) % 3) * 0.55,
            r: compact ? 2.4 : 3.0
          });
        }
      }

      for (var bi = 0; bi < bulbs.length; bi++) {
        var bl = bulbs[bi];
        var pal = BULB_PAL[bl.tone] || BULB_PAL.gold;
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(bl.x - 1.4, bl.y - 4.2, 2.8, 2.2);
        ctx.fillStyle = "#facc15";
        ctx.fillRect(bl.x - 1.4, bl.y - 2.3, 2.8, 0.9);

        var bg = ctx.createRadialGradient(bl.x - 0.6, bl.y - 0.6, 0.3, bl.x, bl.y, bl.r * 1.2);
        bg.addColorStop(0, pal.core);
        bg.addColorStop(0.55, pal.mid);
        bg.addColorStop(1, pal.deep);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(bl.x, bl.y + 0.4, bl.r * 0.86, bl.r * 1.22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
    return bulbs;
  }

  function drawWindowFrostCorners(ctx, w, h, seed, compact, sparklesOut) {
    var rng = makeRng(seed + 77);
    var curCorner = null;
    var corners = [
      { ox: 0, oy: 0, sx: 1, sy: 1 },
      { ox: w, oy: 0, sx: -1, sy: 1 },
      { ox: 0, oy: h, sx: 1, sy: -1 },
      { ox: w, oy: h, sx: -1, sy: -1 }
    ];

    var edgeW = Math.min(18, w * 0.032);
    var lG = ctx.createLinearGradient(0, 0, edgeW, 0);
    lG.addColorStop(0, "rgba(224,242,254,0.22)");
    lG.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = lG;
    ctx.fillRect(0, 0, edgeW, h);

    var rG = ctx.createLinearGradient(w, 0, w - edgeW, 0);
    rG.addColorStop(0, "rgba(224,242,254,0.22)");
    rG.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = rG;
    ctx.fillRect(w - edgeW, 0, edgeW, h);

    var drawLaceFern = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 3.5) return;
      var ex = x + Math.cos(ang) * len;
      var ey = y + Math.sin(ang) * len;
      ctx.strokeStyle = "rgba(232, 246, 255, " + (0.09 + depth * 0.11).toFixed(3) + ")";
      ctx.lineWidth = Math.max(0.35, depth * 0.34);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      var subLen = len * (0.52 + rng() * 0.14);
      var m1x = x + (ex - x) * 0.42, m1y = y + (ey - y) * 0.42;
      var m2x = x + (ex - x) * 0.72, m2y = y + (ey - y) * 0.72;
      drawLaceFern(m1x, m1y, ang + 0.88, subLen * 0.68, depth - 1);
      drawLaceFern(m1x, m1y, ang - 0.88, subLen * 0.68, depth - 1);
      drawLaceFern(m2x, m2y, ang + 0.82, subLen * 0.56, depth - 1);
      drawLaceFern(m2x, m2y, ang - 0.82, subLen * 0.56, depth - 1);
    };

    var drawMicroCrack = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 6) return;
      var cx = x, cy = y, ca = ang;
      var pts = [{ x: cx, y: cy }];
      for (var s = 0; s < 3; s++) {
        var sl = (len / 3) * (0.75 + rng() * 0.45);
        ca += (rng() - 0.5) * 0.55;
        cx += Math.cos(ca) * sl;
        cy += Math.sin(ca) * sl;
        pts.push({ x: cx, y: cy });
      }

      ctx.strokeStyle = "rgba(4, 16, 38, " + (0.22 + depth * 0.08).toFixed(3) + ")";
      ctx.lineWidth = depth * 0.48;
      ctx.beginPath();
      ctx.moveTo(pts[0].x + 0.7, pts[0].y + 0.9);
      for (var p1 = 1; p1 < pts.length; p1++) ctx.lineTo(pts[p1].x + 0.7, pts[p1].y + 0.9);
      ctx.stroke();

      ctx.strokeStyle = "rgba(240, 249, 255, " + (0.26 + depth * 0.14).toFixed(3) + ")";
      ctx.lineWidth = Math.max(0.4, depth * 0.34);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var p2 = 1; p2 < pts.length; p2++) ctx.lineTo(pts[p2].x, pts[p2].y);
      ctx.stroke();

      if (pts.length > 2) {
        var fk = pts[1];
        sparklesOut.push({
          x: curCorner.ox + curCorner.sx * fk.x,
          y: curCorner.oy + curCorner.sy * fk.y,
          r: 3.6
        });
        drawMicroCrack(fk.x, fk.y, ca + (rng() > 0.5 ? 0.65 : -0.65), len * 0.56, depth - 1);
      }
      drawMicroCrack(cx, cy, ca + (rng() - 0.5) * 0.35, len * 0.6, depth - 1);
    };

    var reach = Math.max(54, Math.min(compact ? 104 : 138, Math.min(w, h) * (compact ? 0.25 : 0.28)));
    var fernAngles = [0.14, 0.38, 0.64, 0.92, 1.18, 1.42];

    for (var ci = 0; ci < corners.length; ci++) {
      var co = corners[ci];
      curCorner = co;
      var lr = ci >= 2 ? reach * 0.9 : reach;

      ctx.save();
      ctx.translate(co.ox, co.oy);
      ctx.scale(co.sx, co.sy);

      var fog = ctx.createRadialGradient(0, 0, 2, 0, 0, lr * 1.15);
      fog.addColorStop(0, "rgba(232, 246, 255, 0.44)");
      fog.addColorStop(0.38, "rgba(186, 230, 253, 0.18)");
      fog.addColorStop(0.75, "rgba(147, 197, 253, 0.05)");
      fog.addColorStop(1, "rgba(147, 197, 253, 0)");
      ctx.fillStyle = fog;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, lr * 1.15, 0, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();

      var grains = Math.floor(lr * 2.4);
      for (var g = 0; g < grains; g++) {
        var dist = Math.pow(rng(), 1.9) * lr;
        var a = rng() * Math.PI * 0.5;
        var ga = (1 - dist / lr) * (0.2 + rng() * 0.48);
        ctx.fillStyle = "rgba(245,251,255," + ga.toFixed(3) + ")";
        ctx.fillRect(Math.cos(a) * dist, Math.sin(a) * dist, 1.25, 1.25);
      }

      for (var f = 0; f < fernAngles.length; f++) {
        drawLaceFern(2, 2, fernAngles[f] + (rng() - 0.5) * 0.08, lr * (0.38 + rng() * 0.28), 3);
      }

      drawMicroCrack(0, 6 + rng() * 10, 0.36 + rng() * 0.25, lr * 0.52, 2);
      drawMicroCrack(8 + rng() * 12, 0, 1.05 + rng() * 0.25, lr * 0.48, 2);
      ctx.restore();
    }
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
      var bg = ctx.createRadialGradient(0, 0, 4, 0, 0, 130);
      bg.addColorStop(0, "rgba(251,207,232,0.22)");
      bg.addColorStop(1, "rgba(251,207,232,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 150, 110);

      ctx.strokeStyle = "rgba(168,148,136,0.72)";
      ctx.lineWidth = 2.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-4, 10); ctx.quadraticCurveTo(44, 14, 110, 30);
      ctx.moveTo(34, 16); ctx.quadraticCurveTo(50, 36, 54, 60);
      ctx.moveTo(68, 22); ctx.quadraticCurveTo(88, 12, 110, 8);
      ctx.stroke();

      for (var l = 0; l < leaves.length; l++) {
        ctx.save();
        ctx.translate(leaves[l].x, leaves[l].y);
        ctx.rotate(leaves[l].a);
        ctx.fillStyle = "rgba(134,239,172,0.74)";
        ctx.beginPath();
        ctx.ellipse(6, 0, 8.5, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      drawFlower(48, 20, 1.0);
      drawFlower(92, 14, 0.82);
      drawFlower(54, 54, 0.76);
      drawFlower(20, 30, 0.68 + rng() * 0.12);
      ctx.restore();
    }
  }

  function drawSummerDewAndFoliage(ctx, w, h, seed, sparklesOut) {
    var rng = makeRng(seed + 31);
    var dropCount = Math.max(5, Math.min(12, Math.floor(w / 72)));
    for (var i = 0; i < dropCount; i++) {
      var dx = ((i + 0.35 + rng() * 0.35) / dropCount) * w;
      var dy = 6 + rng() * 6;
      var rx = 3.2 + rng() * 3.2;
      var ry = rx * (0.72 + rng() * 0.15);

      ctx.fillStyle = "rgba(4,12,24,0.36)";
      ctx.beginPath();
      ctx.ellipse(dx + 1, dy + 2, rx, ry, 0, 0, Math.PI * 2);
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
      sparklesOut.push({ x: dx - rx * 0.34, y: dy - ry * 0.34, r: 2.6 });
    }

    var pts = [
      { x: 22, y: 12, a: -0.3, s: 1.0 }, { x: 58, y: 20, a: -0.2, s: 0.94 },
      { x: 90, y: 24, a: 0.15, s: 0.8 }, { x: 34, y: 42, a: 1.15, s: 0.88 }
    ];
    for (var side = 0; side < 2; side++) {
      ctx.save();
      if (side === 1) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      ctx.strokeStyle = "rgba(134,239,172,0.55)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-4, 10); ctx.quadraticCurveTo(42, 16, 100, 26);
      ctx.moveTo(28, 15); ctx.quadraticCurveTo(40, 38, 42, 62);
      ctx.stroke();

      for (var k = 0; k < pts.length; k++) {
        var pt = pts[k];
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.a);
        ctx.scale(pt.s, pt.s);
        var lg = ctx.createLinearGradient(0, -5, 18, 5);
        lg.addColorStop(0, "rgba(74,222,128,0.65)");
        lg.addColorStop(1, "rgba(187,247,208,0.45)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.quadraticCurveTo(9, -8, 20, 0); ctx.quadraticCurveTo(9, 8, 0, 0);
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.3)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(2, 0); ctx.lineTo(17, 0);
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
      ctx.strokeStyle = "rgba(255,247,237,0.35)";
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
      var ag = ctx.createRadialGradient(0, 0, 4, 0, 0, 130);
      ag.addColorStop(0, "rgba(251,191,36,0.24)");
      ag.addColorStop(1, "rgba(251,191,36,0)");
      ctx.fillStyle = ag;
      ctx.fillRect(0, 0, 145, 110);
      drawMaple(28, 22, 16, 0.25, "rgba(251,191,36,0.86)", "rgba(234,88,12,0.78)");
      drawMaple(68, 16, 13, -0.35, "rgba(245,158,11,0.82)", "rgba(185,28,28,0.74)");
      drawMaple(20, 50, 12, 0.7, "rgba(253,224,71,0.78)", "rgba(217,119,6,0.74)");
      drawMaple(50, 38, 10, -0.15, "rgba(234,88,12,0.72)", "rgba(153,27,27,0.7)");
      ctx.restore();
    }
  }
  /* ========================================================================
     4. Surface Controller (Behind-Text Frost & Trees + Top-Border Cap Canvas)
     ======================================================================== */

  function createSurfaceController(host, config) {
    if (!host) return null;

    var artCanvas = host.querySelector(":scope > .season-surface-canvas:not([data-role='tree'])");
    if (!artCanvas) {
      artCanvas = doc.createElement("canvas");
      artCanvas.className = "season-surface-canvas";
      artCanvas.setAttribute("aria-hidden", "true");
      host.prepend(artCanvas);
    }

    var glintCanvas = host.querySelector(":scope > .season-glint-canvas");
    if (!glintCanvas) {
      glintCanvas = doc.createElement("canvas");
      glintCanvas.className = "season-glint-canvas";
      glintCanvas.setAttribute("aria-hidden", "true");
      host.prepend(glintCanvas);
    }

    var capCanvas = host.querySelector(":scope > .season-cap-canvas");
    if (!capCanvas) {
      capCanvas = doc.createElement("canvas");
      capCanvas.className = "season-cap-canvas" + (config.compact ? " season-cap-canvas--compact" : "");
      capCanvas.setAttribute("aria-hidden", "true");
      host.appendChild(capCanvas);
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

    var artCtx = null, glintCtx = null, capCtx = null;
    var capStaticBuf = null;
    try {
      artCtx = artCanvas.getContext("2d");
      glintCtx = glintCanvas.getContext("2d");
      capCtx = capCanvas.getContext("2d");
    } catch (_) { return null; }
    if (!artCtx || !glintCtx || !capCtx) return null;

    var w = 0, h = 0, cw = 0, ch = 0, dpr = 1, lastSpawn = 0;
    var sparkles = [], capSparkles = [], capBulbs = [], bgTrees = [], drops = [];
    var cursorX = -999, cursorY = -999, isHovered = false, isVisible = true;

    var renderStaticArt = function () {
      if (isReducedOrLite()) {
        artCanvas.classList.remove("is-ready");
        capCanvas.classList.remove("is-ready");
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

      var capRect = capCanvas.getBoundingClientRect();
      cw = Math.max(10, Math.floor(capRect.width || w - 8));
      ch = Math.max(24, Math.floor(capRect.height || (config.compact ? 36 : 44)));
      capCanvas.width = Math.floor(cw * dpr);
      capCanvas.height = Math.floor(ch * dpr);
      capCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      capCtx.clearRect(0, 0, cw, ch);

      capStaticBuf = doc.createElement("canvas");
      capStaticBuf.width = capCanvas.width;
      capStaticBuf.height = capCanvas.height;
      var csCtx = capStaticBuf.getContext("2d");
      if (csCtx) csCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      sparkles = [];
      capSparkles = [];
      capBulbs = [];
      bgTrees = [];

      if (activeSeason === "winter" || activeSeason === "newyear") {
        if (!config.lightTopOnly) {
          drawWindowFrostCorners(artCtx, w, h, config.seed, config.compact, sparkles);
        }
        if (csCtx) {
          capBulbs = drawTopEdgeSnowAndGarland(
            csCtx, cw, ch, config.seed,
            config.compact || config.lightTopOnly,
            activeSeason === "newyear" && config.garland,
            capSparkles
          );
          capCtx.drawImage(capStaticBuf, 0, 0, cw, ch);
        }
        capCanvas.classList.add("is-ready");
      } else {
        capCanvas.classList.remove("is-ready");
        if (!config.lightTopOnly) {
          if (activeSeason === "spring") drawSpringBlossomCorners(artCtx, w, h, config.seed);
          else if (activeSeason === "summer") drawSummerDewAndFoliage(artCtx, w, h, config.seed, sparkles);
          else if (activeSeason === "autumn") drawAutumnLeafCorners(artCtx, w);
        }
      }

      if (treeCanvas && treeCtx) {
        treeCanvas.width = Math.floor(w * dpr);
        treeCanvas.height = Math.floor(h * dpr);
        treeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        treeCtx.clearRect(0, 0, w, h);

        if ((activeSeason === "newyear" || activeSeason === "winter") && w >= 920) {
          var th = Math.min(h * 0.88, 290);
          var tw = th * 0.68;
          var deco = activeSeason === "newyear";
          var leftTree = createTreeModel(tw, th, deco, config.seed + 501);
          var rightTree = createTreeModel(tw * 0.94, th * 0.94, deco, config.seed + 709);
          if (leftTree) bgTrees.push({ tree: leftTree, x: -tw * 0.36, y: h - th + 4, alpha: deco ? 0.56 : 0.38 });
          if (rightTree) bgTrees.push({ tree: rightTree, x: w - tw * 0.62, y: h - th * 0.94 + 4, alpha: deco ? 0.54 : 0.36 });
          for (var bt = 0; bt < bgTrees.length; bt++) {
            paintTreeLiveLights(treeCtx, bgTrees[bt].tree, bgTrees[bt].x, bgTrees[bt].y, 0, bgTrees[bt].alpha);
          }
        }
      }
      artCanvas.classList.add("is-ready");
    };

    var needsLiveLoop = function () {
      if (!isHighActive() || !isVisible || doc.hidden) return false;
      return drops.length > 0 || isHovered || capBulbs.length > 0 || (bgTrees.length > 0 && activeSeason === "newyear");
    };

    var tickLive = function (ts) {
      if (!needsLiveLoop()) {
        loopTask.stop();
        if (w && h) glintCtx.clearRect(0, 0, w, h);
        if (capStaticBuf && cw && ch) {
          capCtx.clearRect(0, 0, cw, ch);
          capCtx.drawImage(capStaticBuf, 0, 0, cw, ch);
        }
        return;
      }

      var t = ts * 0.001;
      glintCtx.clearRect(0, 0, w, h);

      if (capStaticBuf && (activeSeason === "newyear" || activeSeason === "winter")) {
        capCtx.clearRect(0, 0, cw, ch);
        capCtx.drawImage(capStaticBuf, 0, 0, cw, ch);
        capCtx.save();
        capCtx.globalCompositeOperation = "lighter";

        for (var b = 0; b < capBulbs.length; b++) {
          var bl = capBulbs[b];
          var pulse = 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * bl.speed + bl.phase), 2);
          var boost = 0;
          if (isHovered) {
            var bdx = bl.x - cursorX, bdy = bl.y - (cursorY + 12);
            var bd = Math.sqrt(bdx * bdx + bdy * bdy);
            if (bd < 90) boost = (1 - bd / 90) * 0.6;
          }
          var hr = bl.r * (3.2 + (pulse + boost) * 3.4);
          var pal = BULB_PAL[bl.tone] || BULB_PAL.gold;
          var gg = capCtx.createRadialGradient(bl.x, bl.y, 0.3, bl.x, bl.y, hr);
          gg.addColorStop(0, "rgba(255,255,255," + Math.min(1, 0.72 + pulse * 0.28).toFixed(3) + ")");
          gg.addColorStop(0.3, "rgba(" + pal.rgb + "," + Math.min(0.92, 0.44 + (pulse + boost) * 0.42).toFixed(3) + ")");
          gg.addColorStop(1, "rgba(" + pal.rgb + ",0)");
          capCtx.fillStyle = gg;
          capCtx.beginPath();
          capCtx.arc(bl.x, bl.y, hr, 0, Math.PI * 2);
          capCtx.fill();
        }

        if (isHovered && capSparkles.length > 0) {
          for (var cs = 0; cs < capSparkles.length; cs++) {
            var csp = capSparkles[cs];
            var cdx = csp.x - cursorX;
            if (Math.abs(cdx) < 130 && cursorY < 75) {
              var cprox = 1 - Math.abs(cdx) / 130;
              drawStarGlint(capCtx, csp.x, csp.y, csp.r * (0.9 + cprox * 1.1), "rgba(240,249,255," + (cprox * 0.9).toFixed(3) + ")", 8);
            }
          }
        }
        capCtx.restore();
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
          if (d2 < 20000) {
            var prox = 1 - Math.sqrt(d2) / 142;
            var tw = 0.5 + 0.5 * Math.sin(t * 7 + s * 2.1);
            drawStarGlint(glintCtx, sp.x, sp.y, sp.r * (0.85 + prox * 1.35) * (0.65 + tw * 0.45), "rgba(240,249,255," + (prox * 0.85).toFixed(3) + ")", 8);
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

      if (!needsLiveLoop()) loopTask.stop();
    };

    var loopTask = registerLoopTask(tickLive, function () {
      return isHovered || drops.length > 0 ? 0 : 40;
    });

    var wake = function () {
      if (needsLiveLoop()) loopTask.start();
      else loopTask.stop();
    };
    
    var spawnShake = function (x, y) {
      if (!isHighActive() || doc.hidden) return;
      var isCold = activeSeason === "winter" || activeSeason === "newyear";
      var count = isCold ? 7 : 3;
      for (var i = 0; i < count; i++) {
        if (isCold) {
          drops.push({
            x: x + (-18 + Math.random() * 36), y: Math.max(4, y + Math.random() * 6),
            vx: -0.5 + Math.random(), vy: 0.4 + Math.random() * 0.75,
            grav: 0.024, sway: 0.25, r: 1.2 + Math.random() * 1.9, rot: 0, vrot: 0,
            phase: Math.random() * 6.28, life: 0.8 + Math.random() * 0.25, decay: 0.013 + Math.random() * 0.008,
            shape: "dot", rgb: activeSeason === "newyear" && i % 3 === 0 ? "254,240,138" : "240,249,255"
          });
        } else if (activeSeason === "spring" || activeSeason === "autumn") {
          var isSp = activeSeason === "spring";
          drops.push({
            x: x + (-14 + Math.random() * 28), y: Math.max(8, y + Math.random() * 10),
            vx: -0.35 + Math.random() * 0.9, vy: 0.35 + Math.random() * 0.5,
            grav: isSp ? 0.009 : 0.012, sway: 0.55, r: (isSp ? 2.6 : 3) + Math.random() * 1.6,
            rot: Math.random() * 6.28, vrot: -0.05 + Math.random() * 0.1, phase: Math.random() * 6.28,
            life: 0.85 + Math.random() * 0.24, decay: 0.011 + Math.random() * 0.007, shape: "petal",
            rgb: isSp ? (i % 2 === 0 ? "255,228,230" : "251,207,232") : (i % 2 === 0 ? "251,191,36" : "234,88,12")
          });
        } else {
          drops.push({
            x: x + (-12 + Math.random() * 24), y: Math.max(5, y + Math.random() * 6),
            vx: -0.2 + Math.random() * 0.4, vy: 0.3 + Math.random() * 0.45,
            grav: 0.02, sway: 0.1, r: 1.3 + Math.random() * 1.4, rot: 0, vrot: 0,
            phase: Math.random() * 6.28, life: 0.72 + Math.random() * 0.24, decay: 0.018 + Math.random() * 0.01,
            shape: "dot", rgb: "224,242,254"
          });
        }
      }
      if (drops.length > 60) drops = drops.slice(drops.length - 60);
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
        if (now - lastSpawn > 110 && (cursorY <= 26 || (cursorY <= 68 && (cursorX <= 96 || cursorX >= rect.width - 96)))) {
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
        else loopTask.stop();
      }, { threshold: 0.01 }).observe(host);
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) loopTask.stop();
      else wake();
    });

    return {
      sync: function () {
        loopTask.stop();
        drops = [];
        renderStaticArt();
        wake();
      }
    };
  }

  /* ========================================================================
     5. Photorealistic Lush Pine Header Border Garland (Zero Dark Bar!)
        Dense 4-layer curved spruce foliage, pinecones, holly berries,
        golden ribbon, snow dusting, C9 filament bulbs + wave physics
     ======================================================================== */

  function buildGarlandController() {
    var header = doc.querySelector(".site-header");
    if (!header) return null;

    var container = null, canvas = null, ctx = null, staticBuf = null;
    var w = 0, h = 82, dpr = 1;
    var bulbs = [], icicleGlints = [], sparks = [];
    var lastTs = 0, lastMoveX = 0, lastMoveTs = 0;
    var hoverX = -999, hoverY = -999, pointerBound = false;

    var drawMiniPinecone = function (c, x, y, rot, sc) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.scale(sc, sc);
      var cg = c.createRadialGradient(-1, -2, 1, 0, 1, 8);
      cg.addColorStop(0, "#92400e");
      cg.addColorStop(0.55, "#5c2b12");
      cg.addColorStop(1, "#2a1207");
      c.fillStyle = cg;
      c.beginPath();
      c.ellipse(0, 0, 4.8, 7.2, 0, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = "rgba(217, 119, 6, 0.45)";
      c.lineWidth = 0.7;
      for (var row = -4; row <= 4; row += 2.4) {
        c.beginPath();
        c.arc(0, row, 3.6 - Math.abs(row) * 0.35, 0.25, Math.PI - 0.25);
        c.stroke();
      }
      c.fillStyle = "rgba(240, 249, 255, 0.65)";
      c.beginPath();
      c.ellipse(-1.2, -3.5, 2.2, 1.1, -0.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    var buildLushSpruceSwags = function (sCtx, sw) {
      var rng = makeRng(20261201);
      var isMobile = sw <= 768;
      var isSmall = sw <= 480;
      var arches = isSmall ? 2 : isMobile ? 3 : sw < 1140 ? 4 : 5;
      var archW = sw / arches;
      var sag = isSmall ? 10 : isMobile ? 13 : 20;
      var topY = isMobile ? 4 : 6;
      bulbs = [];

      var steps = isSmall ? 26 : isMobile ? 34 : 48;
      sCtx.lineCap = "round";

      for (var a = 0; a < arches; a++) {
        var x1 = a * archW;
        var x2 = (a + 1) * archW;
        var mx = (x1 + x2) * 0.5;
        var cy = topY + sag * 1.78;

        for (var pass = 0; pass < 4; pass++) {
          for (var i = 0; i <= steps; i++) {
            var u = i / steps;
            var omu = 1 - u;
            var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
            var py = omu * omu * topY + 2 * omu * u * cy + u * u * topY;
            var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
            var ty = 2 * omu * (cy - topY) + 2 * u * (topY - cy);
            var tang = Math.atan2(ty, tx);

            var tufts = pass === 0 ? (isMobile ? 4 : 6) : pass === 3 ? 2 : (isMobile ? 3 : 5);
            for (var n = 0; n < tufts; n++) {
              var side = n % 2 === 0 ? 1 : -1;
              var spread = side * (0.38 + rng() * 0.92);
              var nLen = (isMobile ? 8 : 13.5) * (pass === 0 ? 1.08 : pass === 3 ? 0.82 : 0.96) * (0.68 + rng() * 0.55);
              var na = tang + spread;
              var ctrlA = tang + spread * 0.55;
              var ox = px + (rng() - 0.5) * (isMobile ? 3 : 5);
              var oy = py + (rng() - 0.5) * (isMobile ? 2.5 : 4.2);
              var nx = ox + Math.cos(na) * nLen;
              var ny = oy + Math.sin(na) * nLen + (side > 0 ? 1.8 : -0.4);
              var cpx = ox + Math.cos(ctrlA) * nLen * 0.55;
              var cpy = oy + Math.sin(ctrlA) * nLen * 0.55;

              if (pass === 0) {
                sCtx.strokeStyle = "rgba(4, 38, 26, 0.94)";
                sCtx.lineWidth = isMobile ? 2.1 : 2.6;
              } else if (pass === 1) {
                sCtx.strokeStyle = "rgba(13, 82, 55, 0.92)";
                sCtx.lineWidth = isMobile ? 1.5 : 1.9;
              } else if (pass === 2) {
                sCtx.strokeStyle = "rgba(25, 134, 82, 0.85)";
                sCtx.lineWidth = isMobile ? 1.15 : 1.45;
              } else {
                sCtx.strokeStyle = rng() > 0.35 ? "rgba(224, 244, 255, 0.72)" : "rgba(110, 231, 183, 0.52)";
                sCtx.lineWidth = 1.0;
              }

              sCtx.beginPath();
              sCtx.moveTo(ox, oy);
              sCtx.quadraticCurveTo(cpx, cpy, nx, ny);
              sCtx.stroke();
            }
          }
        }

        if (!isSmall) {
          var drifts = isMobile ? 3 : 5;
          for (var dr = 0; dr < drifts; dr++) {
            var du = (dr + 0.5) / drifts;
            var omd = 1 - du;
            var dx = omd * omd * x1 + 2 * omd * du * mx + du * du * x2;
            var dy = omd * omd * topY + 2 * omd * du * cy + du * du * topY - (isMobile ? 3 : 5);
            var rx = (isMobile ? 7 : 12) + rng() * 6;
            var ry = (isMobile ? 2.2 : 3.2) + rng() * 1.4;
            var sg = sCtx.createLinearGradient(dx, dy - ry, dx, dy + ry);
            sg.addColorStop(0, "rgba(255,255,255,0.92)");
            sg.addColorStop(0.65, "rgba(224,242,254,0.82)");
            sg.addColorStop(1, "rgba(147,197,253,0.45)");
            sCtx.fillStyle = sg;
            sCtx.beginPath();
            sCtx.ellipse(dx, dy, rx, ry, (du - 0.5) * 0.28, 0, Math.PI * 2);
            sCtx.fill();
          }
        }

        sCtx.save();
        sCtx.strokeStyle = "rgba(253, 224, 71, 0.82)";
        sCtx.lineWidth = isMobile ? 1.3 : 1.75;
        sCtx.beginPath();
        for (var g = 0; g <= 32; g++) {
          var gu = g / 32;
          var omgu = 1 - gu;
          var gx = omgu * omgu * x1 + 2 * omgu * gu * mx + gu * gu * x2;
          var gy = omgu * omgu * topY + 2 * omgu * gu * cy + gu * gu * topY + Math.sin(gu * Math.PI * 5) * (isMobile ? 2.6 : 4.2);
          if (g === 0) sCtx.moveTo(gx, gy);
          else sCtx.lineTo(gx, gy);
        }
        sCtx.stroke();
        sCtx.restore();

        var perArch = isSmall ? 3 : isMobile ? 4 : 5;
        for (var b = 0; b < perArch; b++) {
          var bt = (b + 0.5) / perArch;
          var omt = 1 - bt;
          var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
          var by = omt * omt * topY + 2 * omt * bt * cy + bt * bt * topY;
          bulbs.push({
            x: bx,
            y: by + (isMobile ? 2 : 4),
            tone: GARLAND_TONES[(a * 3 + b) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.5 + rng() * 1.7,
            angle: 0,
            vel: 0,
            boost: 0,
            scale: isSmall ? 0.62 : isMobile ? 0.72 : 0.96
          });
        }
      }

      for (var j = 1; j < arches; j++) {
        var jx = j * archW;
        var jy = topY + (isMobile ? 3 : 5);
        var sc = isMobile ? 0.72 : 1;

        drawMiniPinecone(sCtx, jx - 7 * sc, jy + 5 * sc, 0.35, sc * 0.92);
        drawMiniPinecone(sCtx, jx + 7 * sc, jy + 5 * sc, -0.35, sc * 0.92);

        sCtx.save();
        sCtx.translate(jx, jy);
        sCtx.scale(sc, sc);
        sCtx.fillStyle = "#be123c";
        sCtx.beginPath();
        sCtx.ellipse(-7, -1, 6.5, 3.6, -0.25, 0, Math.PI * 2);
        sCtx.ellipse(7, -1, 6.5, 3.6, 0.25, 0, Math.PI * 2);
        sCtx.fill();
        sCtx.strokeStyle = "#fde047";
        sCtx.lineWidth = 0.85;
        sCtx.stroke();

        var berries = [{ dx: -3.2, dy: 1.5 }, { dx: 3.2, dy: 1.5 }, { dx: 0, dy: -1.4 }];
        for (var bo = 0; bo < berries.length; bo++) {
          var rx = berries[bo].dx, ry = berries[bo].dy;
          var bg = sCtx.createRadialGradient(rx - 0.8, ry - 0.8, 0.3, rx, ry, 3.2);
          bg.addColorStop(0, "#fff1f2");
          bg.addColorStop(0.35, "#fb7185");
          bg.addColorStop(0.85, "#be123c");
          bg.addColorStop(1, "#4c0519");
          sCtx.fillStyle = bg;
          sCtx.beginPath();
          sCtx.arc(rx, ry, 3.0, 0, Math.PI * 2);
          sCtx.fill();
        }
        sCtx.restore();
      }
    };

    var buildWinterHeaderIcicles = function (sCtx, sw) {
      var rng = makeRng(20260115);
      icicleGlints = [];

      var shelfG = sCtx.createLinearGradient(0, 0, 0, 8);
      shelfG.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      shelfG.addColorStop(0.55, "rgba(224, 242, 254, 0.84)");
      shelfG.addColorStop(1, "rgba(147, 197, 253, 0)");
      sCtx.fillStyle = shelfG;
      sCtx.fillRect(0, 0, sw, 8);

      var count = Math.max(10, Math.min(34, Math.floor(sw / 48)));
      for (var i = 0; i < count; i++) {
        var ix = ((i + 0.2 + rng() * 0.6) / count) * sw;
        var len = (i % 3 === 0 ? 15 : 8) + rng() * (sw < 640 ? 8 : 16);
        drawReliefIcicle(sCtx, ix, 2, len, 2.0 + rng() * 1.9, rng, icicleGlints);
      }
    };

    var drawFacetedBulb = function (c, b, intensity) {
      var pal = BULB_PAL[b.tone] || BULB_PAL.gold;
      var sc = b.scale;

      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.angle * (Math.PI / 180));
      c.scale(sc, sc);

      var sockG = c.createLinearGradient(-3.6, 1, 3.6, 1);
      sockG.addColorStop(0, "#1e293b");
      sockG.addColorStop(0.5, "#64748b");
      sockG.addColorStop(1, "#0f172a");
      c.fillStyle = sockG;
      c.fillRect(-3.4, 1, 6.8, 5.2);

      c.fillStyle = "#facc15";
      c.fillRect(-3.6, 5.6, 7.2, 1.5);

      var bodyG = c.createRadialGradient(-1.8, 13, 1, 0, 16, 11.5);
      bodyG.addColorStop(0, pal.core);
      bodyG.addColorStop(0.42, pal.mid);
      bodyG.addColorStop(0.86, pal.deep);
      bodyG.addColorStop(1, "rgba(15, 23, 42, 0.72)");
      c.fillStyle = bodyG;

      c.beginPath();
      c.moveTo(-3.8, 7.2);
      c.bezierCurveTo(-6.8, 12.2, -6.0, 20.5, 0, 25.2);
      c.bezierCurveTo(6.0, 20.5, 6.8, 12.2, 3.8, 7.2);
      c.closePath();
      c.fill();

      c.strokeStyle = "rgba(255, 255, 255, " + (0.72 + intensity * 0.28).toFixed(2) + ")";
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(-1.2, 9);
      c.lineTo(-1.0, 15.2);
      c.quadraticCurveTo(0, 18.6, 1.0, 15.2);
      c.lineTo(1.2, 9);
      c.stroke();

      c.fillStyle = "rgba(255, 255, 255, 0.8)";
      c.beginPath();
      c.ellipse(-2.6, 13, 1.3, 3.4, 0.22, 0, Math.PI * 2);
      c.fill();

      c.globalCompositeOperation = "lighter";
      var bloomR = 17 + intensity * 16;
      var blG = c.createRadialGradient(0, 15, 1.0, 0, 15, bloomR);
      blG.addColorStop(0, "rgba(255,255,255," + Math.min(1, 0.5 + intensity * 0.48).toFixed(3) + ")");
      blG.addColorStop(0.28, "rgba(" + pal.rgb + "," + Math.min(0.92, 0.36 + intensity * 0.44).toFixed(3) + ")");
      blG.addColorStop(1, "rgba(" + pal.rgb + ",0)");
      c.fillStyle = blG;
      c.beginPath();
      c.arc(0, 15, bloomR, 0, Math.PI * 2);
      c.fill();

      var upG = c.createRadialGradient(0, -4, 1, 0, -4, 17);
      upG.addColorStop(0, "rgba(" + pal.rgb + "," + (0.2 + intensity * 0.24).toFixed(3) + ")");
      upG.addColorStop(1, "rgba(" + pal.rgb + ",0)");
      c.fillStyle = upG;
      c.beginPath();
      c.arc(0, -4, 17, 0, Math.PI * 2);
      c.fill();

      c.restore();
    };

    var rebuildStatic = function () {
      if (!canvas || !container) return;
      var rect = container.getBoundingClientRect();
      if (!rect.width) return;
      dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      w = Math.floor(rect.width);
      h = Math.floor(rect.height) || 82;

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

      if (activeSeason === "newyear") buildLushSpruceSwags(sCtx, w);
      else if (activeSeason === "winter") buildWinterHeaderIcicles(sCtx, w);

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
          var dx = ig.x - hoverX, dy = ig.y - hoverY, d2 = dx * dx + dy * dy;
          if (d2 < 22000) {
            var prox = 1 - Math.sqrt(d2) / 148;
            var tw = 0.5 + 0.5 * Math.sin(t * 8 + g * 1.9);
            drawStarGlint(ctx, ig.x, ig.y, ig.r * (0.9 + prox * 1.35) * (0.7 + tw * 0.4), "rgba(240,249,255," + (prox * 0.92).toFixed(3) + ")", 8);
          }
        }
        ctx.restore();
      }
    };

    var isSwinging = function () {
      if (sparks.length > 0 || hoverX > -100) return true;
      for (var i = 0; i < bulbs.length; i++) {
        if (Math.abs(bulbs[i].angle) > 0.1 || Math.abs(bulbs[i].vel) > 0.2 || bulbs[i].boost > 0.02) {
          return true;
        }
      }
      return false;
    };

    var loop = function (now) {
      if (!container || !isHighActive() || doc.hidden) {
        loopTask.stop();
        return;
      }
      if (activeSeason !== "newyear" && activeSeason !== "winter") {
        loopTask.stop();
        return;
      }
      renderFrame(now, false);
      if (!(activeSeason === "newyear" || (activeSeason === "winter" && hoverX > -100))) {
        loopTask.stop();
      }
    };

    var loopTask = registerLoopTask(loop, function () {
      return isSwinging() ? 0 : 40;
    });

    var wake = function () {
      if (container && isHighActive() && !doc.hidden && (activeSeason === "newyear" || (activeSeason === "winter" && hoverX > -100))) {
        lastTs = performance.now();
        loopTask.start();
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
            y: b.y + 15,
            vx: -1.0 + Math.random() * 2.0,
            vy: -0.3 + Math.random() * 1.5,
            r: 2.8 + Math.random() * 2.4,
            life: 0.96,
            decay: 0.02 + Math.random() * 0.015,
            rgb: k % 3 === 0 ? "255,255,255" : pal.rgb
          });
        }
        if (sparks.length > 72) sparks = sparks.slice(sparks.length - 72);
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
        if (activeSeason === "winter") { wake(); return; }

        var now = performance.now();
        var dx = now - lastMoveTs < 140 ? relX - lastMoveX : 12;
        lastMoveX = relX;
        lastMoveTs = now;
        var dir = dx === 0 ? 1 : dx > 0 ? 1 : -1;
        var mag = Math.min(230, Math.max(85, Math.abs(dx) * 9));

        for (var i = 0; i < bulbs.length; i++) {
          var b = bulbs[i];
          var bdx = relX - b.x, bdy = relY - (b.y + 14);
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
      loopTask.stop();
      if (container && container.parentNode) container.parentNode.removeChild(container);
      container = canvas = ctx = staticBuf = null;
      bulbs = [];
      icicleGlints = [];
      sparks = [];
    };

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) loopTask.stop();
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
     6. Footer 3D Holiday Gifts Scene (.site-footer — Responsive PC/Tablet/Mob)
     ======================================================================== */

  function buildFooterGiftsController() {
    var footer = doc.querySelector(".site-footer");
    if (!footer) return null;

    var canvas = footer.querySelector(":scope > .season-footer-canvas");
    if (!canvas) {
      canvas = doc.createElement("canvas");
      canvas.className = "season-footer-canvas";
      canvas.setAttribute("aria-hidden", "true");
      footer.prepend(canvas);
    }

    var ctx = null;
    try { ctx = canvas.getContext("2d"); } catch (_) { return null; }
    if (!ctx) return null;

    var drawGiftBox = function (x, baseY, bw, bh, boxCol, darkCol, ribCol, ribHi, tilt) {
      ctx.save();
      ctx.translate(x, baseY);
      ctx.rotate(tilt);

      ctx.fillStyle = "rgba(4, 14, 34, 0.38)";
      ctx.beginPath();
      ctx.ellipse(2, 2, bw * 0.62, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();

      var bG = ctx.createLinearGradient(-bw * 0.5, -bh, bw * 0.5, 0);
      bG.addColorStop(0, boxCol);
      bG.addColorStop(0.68, boxCol);
      bG.addColorStop(1, darkCol);
      ctx.fillStyle = bG;
      ctx.fillRect(-bw * 0.5, -bh, bw, bh);

      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(-bw * 0.44, -bh, bw * 0.22, bh);

      var rw = Math.max(4.5, bw * 0.18);
      var rG = ctx.createLinearGradient(-rw * 0.5, 0, rw * 0.5, 0);
      rG.addColorStop(0, ribCol);
      rG.addColorStop(0.45, ribHi);
      rG.addColorStop(1, ribCol);
      ctx.fillStyle = rG;
      ctx.fillRect(-rw * 0.5, -bh, rw, bh);
      ctx.fillRect(-bw * 0.5, -bh * 0.52 - rw * 0.42, bw, rw * 0.84);

      var lidH = Math.max(6, bh * 0.24);
      var lidW = bw + 4;
      ctx.fillStyle = "rgba(2, 8, 22, 0.28)";
      ctx.fillRect(-bw * 0.5, -bh + lidH, bw, 2.8);

      ctx.fillStyle = bG;
      ctx.fillRect(-lidW * 0.5, -bh - 1, lidW, lidH);
      ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
      ctx.fillRect(-lidW * 0.5, -bh - 1, lidW, 2);

      ctx.fillStyle = rG;
      ctx.fillRect(-rw * 0.5, -bh - 1, rw, lidH);

      var bowY = -bh - 1;
      var bowR = Math.max(5.5, bw * 0.22);
      ctx.strokeStyle = ribHi;
      ctx.fillStyle = ribCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-bowR * 0.72, bowY - bowR * 0.42, bowR * 0.78, bowR * 0.44, -0.42, 0, Math.PI * 2);
      ctx.ellipse(bowR * 0.72, bowY - bowR * 0.42, bowR * 0.78, bowR * 0.44, 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ribHi;
      ctx.beginPath();
      ctx.arc(0, bowY - 2, Math.max(2.6, rw * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    var render = function () {
      if (isReducedOrLite() || (activeSeason !== "newyear" && activeSeason !== "winter")) {
        canvas.classList.remove("is-ready");
        return;
      }

      var rect = footer.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      var w = Math.floor(rect.width);
      var h = Math.floor(rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      var rng = makeRng(20261231);

      var snowH = w < 640 ? 16 : 22;
      var sG = ctx.createLinearGradient(0, h - snowH, 0, h);
      sG.addColorStop(0, "rgba(240, 249, 255, 0.85)");
      sG.addColorStop(0.55, "rgba(186, 230, 253, 0.65)");
      sG.addColorStop(1, "rgba(147, 197, 253, 0.48)");
      ctx.fillStyle = sG;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (var sx = 0; sx <= w + 24; sx += 24) {
        var sy = h - snowH * (0.45 + 0.35 * Math.sin(sx * 0.015) + 0.2 * Math.cos(sx * 0.04));
        ctx.lineTo(Math.min(w, sx), sy);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      if (activeSeason === "newyear") {
        var baseY = h - 7;
        var sc = w < 480 ? 0.68 : w < 768 ? 0.78 : w < 1080 ? 0.88 : 1;

        drawGiftBox(34 * sc + 16, baseY, 44 * sc, 36 * sc, "#be123c", "#881337", "#eab308", "#fef08a", -0.04);
        drawGiftBox(72 * sc + 16, baseY + 2, 32 * sc, 26 * sc, "#1d4ed8", "#1e3a8a", "#e2e8f0", "#ffffff", 0.05);
        if (w >= 960) {
          drawGiftBox(108 * sc + 16, baseY + 3, 26 * sc, 22 * sc, "#047857", "#064e3b", "#f59e0b", "#fef08a", -0.03);
        }

        drawGiftBox(w - (36 * sc + 16), baseY, 42 * sc, 38 * sc, "#047857", "#064e3b", "#facc15", "#fef9c3", 0.04);
        drawGiftBox(w - (76 * sc + 16), baseY + 2, 34 * sc, 25 * sc, "#9f1239", "#4c0519", "#fcd34d", "#fffbeb", -0.05);
        if (w >= 960) {
          drawGiftBox(w - (112 * sc + 16), baseY + 3, 28 * sc, 28 * sc, "#2563eb", "#1e3a8a", "#fde047", "#ffffff", 0.03);
        }

        for (var k = 0; k < (w < 640 ? 6 : 12); k++) {
          var isRight = k % 2 === 1;
          var gx = isRight ? w - (22 + rng() * 110 * sc) : 22 + rng() * 110 * sc;
          var gy = baseY - (20 + rng() * 44 * sc);
          drawStarGlint(ctx, gx, gy, 3 + rng() * 2.5, "rgba(254, 240, 138, " + (0.55 + rng() * 0.4).toFixed(2) + ")", 4);
        }
      }

      canvas.classList.add("is-ready");
    };

    return { sync: render, resize: render };
  }

  /* ========================================================================
     7. Cinema Two-Plane Hero Atmosphere + Gusting Turbulence + 3D Spruce Trees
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
    var w = 0, h = 0, dpr = 1, isVisible = true;
    var windX = 0, windY = 0, targetWindX = 0, targetWindY = 0;
    var cursorX = -999, cursorY = -999;
    var backParticles = [], frontParticles = [], heroTrees = [], seededKey = "";

    var AUTUMN_RGB = ["245,158,11", "234,88,12", "217,119,6", "251,191,36", "185,28,28"];
    var SPRING_RGB = ["255,228,236", "251,182,206", "249,168,212", "255,255,255"];

    var rebuildHeroTrees = function () {
      heroTrees = [];
      if (w < 820) return;
      if (activeSeason === "newyear" || activeSeason === "winter") {
        var deco = activeSeason === "newyear";
        var mainH = Math.min(h * 0.9, 510);
        var mainW = mainH * 0.7;
        var mainTree = createTreeModel(mainW, mainH, deco, 901);
        if (mainTree) heroTrees.push({ tree: mainTree, x: w - mainW * 0.72, y: h - mainH + 2, alpha: deco ? 0.94 : 0.72 });
        if (w >= 1180) {
          var sideH = mainH * 0.68, sideW = sideH * 0.7;
          var sideTree = createTreeModel(sideW, sideH, deco, 412);
          if (sideTree) heroTrees.push({ tree: sideTree, x: -sideW * 0.34, y: h - sideH + 2, alpha: deco ? 0.64 : 0.45 });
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
      var denseMul = bw < 768 ? 0.65 : 1;

      if (activeSeason === "winter" || activeSeason === "newyear") {
        var bCount = Math.round(76 * denseMul);
        for (var i = 0; i < bCount; i++) {
          var stratum = i < bCount * 0.36 ? 0 : i < bCount * 0.72 ? 1 : 2;
          backParticles.push({
            kind: "flake",
            sprite: stratum === 0 ? 2 : stratum === 1 ? 1 : 0,
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: stratum === 0 ? 5 + Math.random() * 5 : stratum === 1 ? 10 + Math.random() * 6 : 14 + Math.random() * 9,
            vy: stratum === 0 ? 0.36 + Math.random() * 0.28 : stratum === 1 ? 0.64 + Math.random() * 0.42 : 0.9 + Math.random() * 0.52,
            vx: -0.18 + Math.random() * 0.42,
            depth: stratum === 0 ? 0.45 : stratum === 1 ? 0.85 : 1.25,
            rot: Math.random() * 6.28,
            vrot: -0.018 + Math.random() * 0.036,
            phase: Math.random() * 6.28,
            sway: stratum === 0 ? 0.25 : stratum === 1 ? 0.5 : 0.72,
            alpha: stratum === 0 ? 0.5 + Math.random() * 0.28 : stratum === 1 ? 0.68 + Math.random() * 0.24 : 0.8 + Math.random() * 0.2
          });
        }
        var fCount = Math.round(14 * denseMul);
        for (var f = 0; f < fCount; f++) {
          var isBokeh = f % 2 === 0;
          frontParticles.push({
            kind: "flake",
            sprite: isBokeh ? 3 : 0,
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: isBokeh ? 22 + Math.random() * 16 : 16 + Math.random() * 8,
            vy: 1.05 + Math.random() * 0.7,
            vx: -0.15 + Math.random() * 0.55,
            depth: 1.65,
            rot: Math.random() * 6.28,
            vrot: -0.02 + Math.random() * 0.04,
            phase: Math.random() * 6.28,
            sway: 0.85,
            alpha: isBokeh ? 0.32 + Math.random() * 0.2 : 0.54 + Math.random() * 0.22
          });
        }
        if (activeSeason === "newyear") {
          for (var s = 0; s < Math.round(22 * denseMul); s++) {
            backParticles.push({
              kind: "spark", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.3 + Math.random() * 2.6, vy: -0.24 - Math.random() * 0.32,
              vx: -0.15 + Math.random() * 0.3, phase: Math.random() * 6.28, alpha: 0.52 + Math.random() * 0.42
            });
          }
        }
      } else if (activeSeason === "spring") {
        for (var p = 0; p < Math.round(36 * denseMul); p++) {
          (p < 27 * denseMul ? backParticles : frontParticles).push({
            kind: "petal", x: Math.random() * bw, y: Math.random() * bh,
            size: p < 27 * denseMul ? 5.5 + Math.random() * 4.5 : 8.5 + Math.random() * 5,
            vx: 0.42 + Math.random() * 0.62, vy: 0.3 + Math.random() * 0.45,
            rot: Math.random() * 6.28, vrot: -0.025 + Math.random() * 0.05,
            flip: Math.random() * 6.28, vflip: 0.022 + Math.random() * 0.035,
            phase: Math.random() * 6.28, alpha: p < 27 * denseMul ? 0.68 + Math.random() * 0.28 : 0.5 + Math.random() * 0.25,
            rgb: SPRING_RGB[p % SPRING_RGB.length]
          });
        }
      } else if (activeSeason === "summer") {
        if (activeTime === "evening") {
          for (var ff = 0; ff < Math.round(30 * denseMul); ff++) {
            (ff < 22 * denseMul ? backParticles : frontParticles).push({
              kind: "firefly", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.2 + Math.random() * 2.4, angle: Math.random() * 6.28,
              speed: 0.24 + Math.random() * 0.34, turn: -0.02 + Math.random() * 0.04,
              phase: Math.random() * 6.28, pulseSpeed: 1.5 + Math.random() * 1.9
            });
          }
        } else {
          for (var m = 0; m < Math.round(34 * denseMul); m++) {
            (m < 25 * denseMul ? backParticles : frontParticles).push({
              kind: "fluff", x: Math.random() * bw, y: Math.random() * bh,
              r: 2 + Math.random() * 2.8, vx: 0.26 + Math.random() * 0.4, vy: -0.06 - Math.random() * 0.14,
              phase: Math.random() * 6.28, alpha: 0.38 + Math.random() * 0.36, warm: m % 2 === 0
            });
          }
        }
      } else {
        for (var a = 0; a < Math.round(34 * denseMul); a++) {
          (a < 25 * denseMul ? backParticles : frontParticles).push({
            kind: "leaf", x: Math.random() * bw, y: Math.random() * bh,
            size: a < 25 * denseMul ? 7.5 + Math.random() * 6 : 11.5 + Math.random() * 6,
            vx: 0.34 + Math.random() * 0.58, vy: 0.5 + Math.random() * 0.62,
            rot: Math.random() * 6.28, vrot: -0.02 + Math.random() * 0.04,
            flip: Math.random() * 6.28, vflip: 0.025 + Math.random() * 0.032,
            phase: Math.random() * 6.28, alpha: a < 25 * denseMul ? 0.74 + Math.random() * 0.24 : 0.58 + Math.random() * 0.24,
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
     8. Preview Bar (?season=...) & Global Season Lifecycle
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
    if (footerCtrl) footerCtrl.sync();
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
    footerCtrl = buildFooterGiftsController();

    if (query.hasParam) mountPreviewBar();
    applySeasonState(false);

    win.addEventListener("yambirno:gfxchange", function () { applySeasonState(false); });
    win.addEventListener("resize", function () {
      if (resizeTimer) win.clearTimeout(resizeTimer);
      resizeTimer = win.setTimeout(function () {
        if (heroCtrl) heroCtrl.resize();
        if (garlandCtrl) garlandCtrl.resize();
        if (footerCtrl) footerCtrl.resize();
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
