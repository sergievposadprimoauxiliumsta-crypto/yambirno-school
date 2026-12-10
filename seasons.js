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
    gold:    { rgb: "253,224,71",  core: "#fffef0", mid: "#facc15", deep: "#b45309", dark: "#451a03" },
    ice:     { rgb: "125,211,252", core: "#f0f9ff", mid: "#38bdf8", deep: "#1d4ed8", dark: "#172554" },
    pearl:   { rgb: "255,244,218", core: "#ffffff", mid: "#fde68a", deep: "#d97706", dark: "#451a03" },
    ruby:    { rgb: "251,113,133", core: "#fff1f2", mid: "#f43f5e", deep: "#9f1239", dark: "#4c0519" },
    emerald: { rgb: "52,211,153",  core: "#ecfdf5", mid: "#10b981", deep: "#047857", dark: "#022c22" }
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

  /* ========================================================================
     Unified SeasonLoop Scheduler (60fps High / 20-24fps Balanced / 0fps Lite)
     ======================================================================== */

  var loopTasks = [];
  var masterRafId = 0;

  function getGfxTier() {
    if (win.YambirnoGfx && typeof win.YambirnoGfx.getTier === "function") {
      return win.YambirnoGfx.getTier();
    }
    return doc.documentElement.getAttribute("data-gfx-tier") || "balanced";
  }

  function isA11yActive() {
    return Boolean(doc.body && doc.body.classList.contains("visually-impaired"));
  }

  function isReducedMotion() {
    try {
      return Boolean(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (_) {
      return false;
    }
  }

  function isDesktopHover() {
    try {
      return Boolean(win.matchMedia && win.matchMedia("(hover: hover) and (pointer: fine)").matches);
    } catch (_) {
      return false;
    }
  }

  function canRenderStatic() {
    return !isA11yActive();
  }

  function isHighActive() {
    return !isA11yActive() && !isReducedMotion() && getGfxTier() === "high";
  }

  function isAnimActive() {
    if (isA11yActive() || isReducedMotion()) return false;
    var tier = getGfxTier();
    return tier === "high" || tier === "balanced";
  }

  function getTargetDpr() {
    var tier = getGfxTier();
    var raw = win.devicePixelRatio || 1;
    if (tier === "high") return Math.min(raw, 1.75);
    if (tier === "balanced") return Math.min(raw, 1.25);
    return 1;
  }

  function runMasterLoop(ts) {
    masterRafId = 0;
    if (!isAnimActive() || doc.hidden) return;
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
        if (!isAnimActive() || doc.hidden) return;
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
      var rr = k > 0 ? r * 0.5 : r;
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
     1. Pre-Baked Cinema Sprite & Texture Atlas:
        - 64x64 Crystalline Snow-Grain Tile
        - 4 Botanical Conifer Sprig Stamps (tapered needles + frost + AO)
        - Dual-Stage Glow + Anamorphic Optical Flare Sprites
        - 6 Detailed Snowflake & Bokeh Sprites
     ======================================================================== */

  var bakedSnowTile = null;
  var bakedGlowSprites = null;
  var bakedFlareSprites = null;
  var bakedSpruceStamps = null;

  function getSnowGrainTile() {
    if (bakedSnowTile) return bakedSnowTile;
    var c = doc.createElement("canvas");
    c.width = 64;
    c.height = 64;
    var ctx = c.getContext("2d");
    if (!ctx) return null;
    var rng = makeRng(20269933);

    for (var i = 0; i < 280; i++) {
      var x = rng() * 64;
      var y = rng() * 64;
      var roll = rng();
      if (roll < 0.48) {
        ctx.fillStyle = "rgba(255, 255, 255, " + (0.3 + rng() * 0.48).toFixed(2) + ")";
        ctx.fillRect(x, y, 1.35, 1.35);
      } else if (roll < 0.8) {
        ctx.fillStyle = "rgba(186, 230, 253, " + (0.14 + rng() * 0.24).toFixed(2) + ")";
        ctx.fillRect(x, y, 1.8, 1.2);
      } else {
        ctx.fillStyle = "rgba(125, 211, 252, " + (0.12 + rng() * 0.16).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(x, y, 0.75 + rng() * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    bakedSnowTile = c;
    return c;
  }

  function applySnowGrainOverlay(ctx, alpha) {
    var tile = getSnowGrainTile();
    if (!tile) return;
    try {
      var pat = ctx.createPattern(tile, "repeat");
      if (!pat) return;
      ctx.save();
      ctx.globalAlpha = alpha || 0.76;
      ctx.fillStyle = pat;
      ctx.fill();
      ctx.restore();
    } catch (_) {}
  }

  function getSpruceStamps() {
    if (bakedSpruceStamps) return bakedSpruceStamps;
    var stamps = [];
    // 0: deep interior shadow sprig, 1: rich spruce mid, 2: sunlit emerald, 3: frost-dusted outer tip
    var palettes = [
      { stem: "#1a1109", base: "#031b13", mid: "#073526", tip: "#0e523a", frost: 0.05 },
      { stem: "#2b190d", base: "#052a1d", mid: "#0d573d", tip: "#1b7c54", frost: 0.12 },
      { stem: "#382112", base: "#083c2a", mid: "#156d49", tip: "#299d66", frost: 0.22 },
      { stem: "#3d2515", base: "#0b4632", mid: "#1a7d54", tip: "#52b788", frost: 0.55 }
    ];

    for (var s = 0; s < palettes.length; s++) {
      var p = palettes[s];
      var c = doc.createElement("canvas");
      c.width = 56;
      c.height = 44;
      var ctx = c.getContext("2d");
      if (!ctx) continue;
      var rng = makeRng(7001 + s * 919);

      // Soft conifer core mass for realistic volume (no bald gaps)
      var bg = ctx.createRadialGradient(26, 22, 2, 26, 22, 21);
      bg.addColorStop(0, p.base);
      bg.addColorStop(0.68, p.mid);
      bg.addColorStop(1, "rgba(4, 30, 20, 0)");
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(27, 22, 21, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Central woody shoot
      ctx.strokeStyle = p.stem;
      ctx.lineWidth = 2.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(4, 22);
      ctx.quadraticCurveTo(26, 20.5, 48, 22);
      ctx.stroke();

      // 30 tapered curved botanical pine needles fanning naturally forward
      var count = 30;
      for (var n = 0; n < count; n++) {
        var u = (n + 0.4) / count;
        var ox = 6 + u * 40;
        var oy = 21.5 + (rng() - 0.5) * 2.2;
        var side = n % 2 === 0 ? -1 : 1;
        var ang = side * (0.48 + (1 - u * 0.42) * 0.52 + (rng() - 0.5) * 0.22);
        var nl = (12.5 + rng() * 6.5) * (1 - u * 0.32);
        var ex = ox + Math.cos(ang) * nl;
        var ey = oy + Math.sin(ang) * nl;
        var ctrlX = ox + Math.cos(ang * 0.65) * nl * 0.58;
        var ctrlY = oy + Math.sin(ang * 0.65) * nl * 0.58;

        var ng = ctx.createLinearGradient(ox, oy, ex, ey);
        ng.addColorStop(0, p.base);
        ng.addColorStop(0.55, p.mid);
        ng.addColorStop(1, p.tip);
        ctx.strokeStyle = ng;
        ctx.lineWidth = 1.65 - u * 0.35;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.quadraticCurveTo(ctrlX, ctrlY, ex, ey);
        ctx.stroke();

        // Delicate frost tip on outer needles
        if (rng() < p.frost) {
          ctx.strokeStyle = "rgba(235, 248, 255, 0.78)";
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(ox + (ex - ox) * 0.66, oy + (ey - oy) * 0.66);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }

      // Forward terminal needle tuft at branch tip
      for (var t = -2; t <= 2; t++) {
        var ta = t * 0.22;
        var tl = 8 + rng() * 3.5;
        ctx.strokeStyle = rng() < p.frost ? "rgba(232, 246, 255, 0.8)" : p.tip;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(46, 22);
        ctx.lineTo(46 + Math.cos(ta) * tl, 22 + Math.sin(ta) * tl);
        ctx.stroke();
      }
      stamps.push(c);
    }
    bakedSpruceStamps = stamps;
    return stamps;
  }

  function getGlowSprites() {
    if (bakedGlowSprites) return bakedGlowSprites;
    var map = {};
    var tones = GARLAND_TONES.concat(["white"]);
    for (var i = 0; i < tones.length; i++) {
      var tone = tones[i];
      var c = doc.createElement("canvas");
      c.width = 72;
      c.height = 72;
      var ctx = c.getContext("2d");
      if (!ctx) continue;
      var rgb = tone === "white" ? "240,249,255" : (BULB_PAL[tone] ? BULB_PAL[tone].rgb : BULB_PAL.gold.rgb);
      var g = ctx.createRadialGradient(36, 36, 1.2, 36, 36, 35);
      g.addColorStop(0, "rgba(255,255,255,0.98)");
      g.addColorStop(0.18, "rgba(" + rgb + ",0.88)");
      g.addColorStop(0.45, "rgba(" + rgb + ",0.34)");
      g.addColorStop(0.76, "rgba(" + rgb + ",0.09)");
      g.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 72, 72);
      map[tone] = c;
    }
    bakedGlowSprites = map;
    return map;
  }

  function getAnamorphicFlareSprites() {
    if (bakedFlareSprites) return bakedFlareSprites;
    var map = {};
    var tones = GARLAND_TONES.concat(["white"]);
    for (var i = 0; i < tones.length; i++) {
      var tone = tones[i];
      var c = doc.createElement("canvas");
      c.width = 96;
      c.height = 28;
      var ctx = c.getContext("2d");
      if (!ctx) continue;
      var rgb = tone === "white" ? "240,249,255" : (BULB_PAL[tone] ? BULB_PAL[tone].rgb : BULB_PAL.gold.rgb);

      // Horizontal optical camera lens streak
      var hg = ctx.createLinearGradient(0, 14, 96, 14);
      hg.addColorStop(0, "rgba(" + rgb + ",0)");
      hg.addColorStop(0.32, "rgba(" + rgb + ",0.22)");
      hg.addColorStop(0.5, "rgba(255,255,255,0.92)");
      hg.addColorStop(0.68, "rgba(" + rgb + ",0.22)");
      hg.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(48, 14, 46, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Short crisp vertical cross-glint
      var vg = ctx.createLinearGradient(48, 1, 48, 27);
      vg.addColorStop(0, "rgba(" + rgb + ",0)");
      vg.addColorStop(0.5, "rgba(255,255,255,0.75)");
      vg.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.ellipse(48, 14, 2.2, 12.5, 0, 0, Math.PI * 2);
      ctx.fill();

      map[tone] = c;
    }
    bakedFlareSprites = map;
    return map;
  }

  function stampGlowSprite(ctx, tone, x, y, radius, alpha) {
    var sprites = getGlowSprites();
    var sp = sprites[tone] || sprites.gold;
    if (!sp || alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sp, x - radius, y - radius, radius * 2, radius * 2);
  }

  function stampFlareSprite(ctx, tone, x, y, width, alpha) {
    var sprites = getAnamorphicFlareSprites();
    var sp = sprites[tone] || sprites.gold;
    if (!sp || alpha <= 0.02) return;
    var h = width * (28 / 96);
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sp, x - width * 0.5, y - h * 0.5, width, h);
  }

  function createSnowflakeSprites() {
    var sprites = [];
    // 0,1,2: intricate 6-fold stellar dendrites, 3: hexagonal crystal plate, 4: soft powder puff, 5: cinema bokeh
    for (var type = 0; type < 6; type++) {
      var size = type === 5 ? 58 : type === 4 ? 22 : type === 3 ? 34 : 46;
      var c = doc.createElement("canvas");
      c.width = size;
      c.height = size;
      var ctx = c.getContext("2d");
      if (!ctx) continue;
      var cx = size / 2;
      var cy = size / 2;

      if (type === 5) {
        var bg = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx - 2);
        bg.addColorStop(0, "rgba(255,255,255,0.92)");
        bg.addColorStop(0.42, "rgba(224,242,254,0.66)");
        bg.addColorStop(0.78, "rgba(147,197,253,0.22)");
        bg.addColorStop(1, "rgba(147,197,253,0)");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 4) {
        var dg = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, cx - 1);
        dg.addColorStop(0, "rgba(255,255,255,1)");
        dg.addColorStop(0.46, "rgba(224,242,254,0.85)");
        dg.addColorStop(0.82, "rgba(59,130,246,0.24)");
        dg.addColorStop(1, "rgba(59,130,246,0)");
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.arc(cx, cy, cx - 1, 0, Math.PI * 2);
        ctx.fill();
      } else if (type === 3) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = "rgba(30, 58, 138, 0.34)";
        ctx.shadowBlur = 3;
        var pr = cx - 5;
        ctx.fillStyle = "rgba(224, 242, 254, 0.65)";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (var h3 = 0; h3 < 6; h3++) {
          var a3 = (h3 * Math.PI) / 3;
          if (h3 === 0) ctx.moveTo(Math.cos(a3) * pr, Math.sin(a3) * pr);
          else ctx.lineTo(Math.cos(a3) * pr, Math.sin(a3) * pr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
        ctx.lineWidth = 0.85;
        for (var sp3 = 0; sp3 < 6; sp3++) {
          var as3 = (sp3 * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(as3) * pr, Math.sin(as3) * pr);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        var r = cx - 4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = "rgba(30, 58, 138, 0.42)";
        ctx.shadowBlur = 3.6;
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

          ctx.lineWidth = 1.0;
          var levels = type === 0 ? [0.34, 0.58, 0.78] : type === 1 ? [0.4, 0.7] : [0.3, 0.55, 0.82];
          for (var lv = 0; lv < levels.length; lv++) {
            var pos = r * levels[lv];
            var bl = r * (0.34 - lv * 0.08);
            ctx.beginPath();
            ctx.moveTo(0, -pos);
            ctx.lineTo(-bl * 0.86, -pos - bl * 0.52);
            ctx.moveTo(0, -pos);
            ctx.lineTo(bl * 0.86, -pos - bl * 0.52);
            ctx.stroke();
          }
          if (type === 2) {
            ctx.fillStyle = "rgba(240, 249, 255, 0.94)";
            ctx.beginPath();
            ctx.arc(0, -r, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Inner hexagonal crystal ring
        ctx.strokeStyle = "rgba(224, 242, 254, 0.92)";
        ctx.fillStyle = "rgba(240, 249, 255, 0.88)";
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        var hr = type === 1 ? 5.2 : 4.0;
        for (var h = 0; h < 6; h++) {
          var ha = (h * Math.PI) / 3;
          if (h === 0) ctx.moveTo(Math.cos(ha) * hr, Math.sin(ha) * hr);
          else ctx.lineTo(Math.cos(ha) * hr, Math.sin(ha) * hr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      sprites.push(c);
    }
    return sprites;
  }

  /* ========================================================================
     2. Photorealistic 3D Spruce Tree (Botanical Sprig Stamps, Gravity-Draped
        SSS Snow Ledges, Pearl Bead Garland, Dual-Finish Ornaments, 3D Star)
     ======================================================================== */

  function drawStampedPineBough(ctx, x1, y1, x2, y2, thickness, rng, snowAmt) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    if (len < 6) return;
    var ang = Math.atan2(dy, dx);
    var sag = len * 0.14;
    var mx = (x1 + x2) * 0.5;
    var my = (y1 + y2) * 0.5 + sag;
    var stamps = getSpruceStamps();
    var steps = Math.max(4, Math.floor(len / Math.max(5.5, thickness * 0.82)));

    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i <= steps; i++) {
        var u = i / steps;
        var omu = 1 - u;
        var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
        var py = omu * omu * y1 + 2 * omu * u * my + u * u * y2;
        var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
        var ty = 2 * omu * (my - y1) + 2 * u * (y2 - my);
        var tang = Math.atan2(ty, tx);
        var sc = (thickness / 11.5) * (1 - u * 0.34) * (0.82 + rng() * 0.32);

        var stIdx = pass === 0 ? (rng() < 0.65 ? 0 : 1) : (u > 0.68 && snowAmt > 0.35 ? 3 : 2);
        var st = stamps[stIdx] || stamps[1];
        if (!st) continue;

        ctx.save();
        ctx.translate(px, py + (pass === 0 ? 1.5 : -0.6));
        ctx.rotate(tang + (rng() - 0.5) * 0.32);
        ctx.scale(sc, sc * (rng() > 0.5 ? 1 : -1));
        ctx.drawImage(st, -14, -22, 56, 44);
        ctx.restore();
      }
    }

    // Gravity-draped sculpted snow shelf resting strictly on upper slope of branch
    if (snowAmt > 0.2) {
      var snowStart = 0.2 + rng() * 0.12;
      var snowEnd = 0.96;
      var topPts = [];
      var botPts = [];
      var sSegs = 8;

      for (var s = 0; s <= sSegs; s++) {
        var su = snowStart + (snowEnd - snowStart) * (s / sSegs);
        var oms = 1 - su;
        var sx = oms * oms * x1 + 2 * oms * su * mx + su * su * x2;
        var sy = oms * oms * y1 + 2 * oms * su * my + su * su * y2;
        var arch = Math.pow(Math.sin((s / sSegs) * Math.PI), 0.72);
        var thick = (2.5 + thickness * 0.42 * snowAmt) * arch * (0.72 + rng() * 0.48);
        var ragged = (rng() - 0.32) * thick * 0.5;
        topPts.push({ x: sx, y: sy - thick * 0.95 });
        botPts.push({ x: sx, y: sy + thick * 0.36 + ragged });
      }

      // Cool shadow beneath snow on pine needles
      ctx.fillStyle = "rgba(4, 20, 42, 0.34)";
      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y + 2.4);
      for (var t1 = 1; t1 < topPts.length; t1++) ctx.lineTo(topPts[t1].x, topPts[t1].y + 2.4);
      for (var b1 = botPts.length - 1; b1 >= 0; b1--) ctx.lineTo(botPts[b1].x, botPts[b1].y + 2.8);
      ctx.closePath();
      ctx.fill();

      var minY = topPts[Math.floor(sSegs / 2)].y - 2;
      var maxY = botPts[Math.floor(sSegs / 2)].y + 3;
      var sGrad = ctx.createLinearGradient(0, minY, 0, maxY);
      sGrad.addColorStop(0, "rgba(255, 255, 255, 0.99)");
      sGrad.addColorStop(0.54, "rgba(232, 245, 255, 0.94)");
      sGrad.addColorStop(1, "rgba(147, 197, 253, 0.72)");
      ctx.fillStyle = sGrad;

      ctx.beginPath();
      ctx.moveTo(topPts[0].x, topPts[0].y);
      for (var t2 = 1; t2 < topPts.length; t2++) ctx.lineTo(topPts[t2].x, topPts[t2].y);
      for (var b2 = botPts.length - 1; b2 >= 0; b2--) ctx.lineTo(botPts[b2].x, botPts[b2].y);
      ctx.closePath();
      ctx.fill();
      applySnowGrainOverlay(ctx, 0.7);
    }
  }

  function drawGlassBauble(ctx, x, y, r, tone, withBand) {
    var pal = BULB_PAL[tone] || BULB_PAL.gold;
    ctx.save();

    // Soft cast shadow behind ornament onto pine needles
    ctx.fillStyle = "rgba(2, 10, 22, 0.5)";
    ctx.beginPath();
    ctx.arc(x + r * 0.16, y + r * 0.28, r * 1.02, 0, Math.PI * 2);
    ctx.fill();

    // Deep glossy sphere gradient with rim backlight
    var g = ctx.createRadialGradient(x - r * 0.34, y - r * 0.34, r * 0.08, x, y, r);
    g.addColorStop(0, pal.core);
    g.addColorStop(0.32, pal.mid);
    g.addColorStop(0.78, pal.deep);
    g.addColorStop(0.95, pal.dark);
    g.addColorStop(1, "rgba(" + pal.rgb + ", 0.45)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Optional delicate gold equatorial decorative band
    if (withBand && r >= 4.2) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = "rgba(254, 240, 138, 0.62)";
      ctx.lineWidth = Math.max(0.8, r * 0.16);
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.08, r * 1.06, r * 0.34, 0.12, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // Curved window-pane specular highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.28, r * 0.14, -0.68, 0, Math.PI * 2);
    ctx.fill();

    // Tiny secondary lower-right bounce dot
    ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
    ctx.beginPath();
    ctx.arc(x + r * 0.34, y + r * 0.34, r * 0.14, 0, Math.PI * 2);
    ctx.fill();

    // Brass crown cap & hanging eyelet
    ctx.fillStyle = "#facc15";
    ctx.fillRect(x - r * 0.3, y - r - 1.6, r * 0.6, 2.2);
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(x, y - r - 2.3, r * 0.18, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function createTreeModel(width, height, decorated, seed) {
    var c = doc.createElement("canvas");
    var dpr = getTargetDpr();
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

    // Atmospheric volumetric warm/cool halo behind tree
    var aura = ctx.createRadialGradient(cx, topY + treeH * 0.5, 8, cx, topY + treeH * 0.52, maxHalfW * 1.3);
    if (decorated) {
      aura.addColorStop(0, "rgba(251, 191, 36, 0.26)");
      aura.addColorStop(0.48, "rgba(56, 189, 248, 0.11)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    } else {
      aura.addColorStop(0, "rgba(186, 230, 253, 0.24)");
      aura.addColorStop(0.55, "rgba(96, 165, 250, 0.09)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    }
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    // Flared textured bark trunk buried deep into snowbank
    var trunkTopY = foliageBaseY - height * 0.08;
    var trunkW = Math.max(11, width * 0.095);
    var trGrad = ctx.createLinearGradient(cx - trunkW * 0.7, 0, cx + trunkW * 0.7, 0);
    trGrad.addColorStop(0, "#140b06");
    trGrad.addColorStop(0.32, "#3c2314");
    trGrad.addColorStop(0.54, "#57341e");
    trGrad.addColorStop(0.84, "#24140b");
    trGrad.addColorStop(1, "#0d0704");
    ctx.fillStyle = trGrad;
    ctx.beginPath();
    ctx.moveTo(cx - trunkW * 0.42, trunkTopY);
    ctx.lineTo(cx + trunkW * 0.42, trunkTopY);
    ctx.quadraticCurveTo(cx + trunkW * 0.52, groundY - 8, cx + trunkW * 0.78, groundY + 4);
    ctx.lineTo(cx - trunkW * 0.78, groundY + 4);
    ctx.quadraticCurveTo(cx - trunkW * 0.52, groundY - 8, cx - trunkW * 0.42, trunkTopY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(10, 5, 2, 0.62)";
    ctx.lineWidth = 1.05;
    for (var bk = -2; bk <= 2; bk++) {
      ctx.beginPath();
      ctx.moveTo(cx + bk * (trunkW * 0.16), trunkTopY + 4);
      ctx.quadraticCurveTo(cx + bk * (trunkW * 0.22) + (rng() - 0.5) * 3, (trunkTopY + groundY) * 0.5, cx + bk * (trunkW * 0.28), groundY);
      ctx.stroke();
    }

    // Grounded two-tone snowbank mound burying trunk root cleanly
    var moundH = height * 0.105;
    var mGrad = ctx.createLinearGradient(0, groundY - moundH, 0, height);
    mGrad.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    mGrad.addColorStop(0.55, "rgba(224, 242, 254, 0.92)");
    mGrad.addColorStop(1, "rgba(147, 197, 253, 0.76)");
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.moveTo(cx - maxHalfW * 0.96, height + 2);
    ctx.quadraticCurveTo(cx - maxHalfW * 0.36, groundY - moundH * 1.12, cx, groundY - moundH * 0.65);
    ctx.quadraticCurveTo(cx + maxHalfW * 0.38, groundY - moundH * 1.06, cx + maxHalfW * 0.96, height + 2);
    ctx.closePath();
    ctx.fill();
    applySnowGrainOverlay(ctx, 0.68);

    ctx.fillStyle = "rgba(15, 36, 72, 0.26)";
    ctx.beginPath();
    ctx.ellipse(cx, groundY - moundH * 0.3, maxHalfW * 0.44, moundH * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    var tiers = 10;
    for (var t = tiers - 1; t >= 0; t--) {
      var frac = t / (tiers - 1);
      var yBase = topY + treeH * (0.1 + frac * 0.9);
      var tierH = treeH * (0.13 + frac * 0.056);
      var halfW = maxHalfW * (0.14 + Math.pow(frac, 0.88) * 0.86);

      // Deep dark conifer ambient occlusion interior
      var coreG = ctx.createRadialGradient(cx, yBase - tierH * 0.45, 2, cx, yBase, halfW * 0.98);
      coreG.addColorStop(0, "#083024");
      coreG.addColorStop(0.65, "#031b14");
      coreG.addColorStop(1, "rgba(2, 14, 10, 0)");
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.moveTo(cx, yBase - tierH * 1.15);
      ctx.quadraticCurveTo(cx + halfW * 0.58, yBase - tierH * 0.32, cx + halfW * 0.92, yBase + 4);
      ctx.quadraticCurveTo(cx, yBase + 14, cx - halfW * 0.92, yBase + 4);
      ctx.quadraticCurveTo(cx - halfW * 0.58, yBase - tierH * 0.32, cx, yBase - tierH * 1.15);
      ctx.fill();

      // Natural fan of stamped drooping spruce boughs
      var boughs = 3 + Math.floor(frac * 6);
      for (var br = 0; br < boughs; br++) {
        var u = boughs === 1 ? 0.5 : br / (boughs - 1);
        var sgn = (u - 0.5) * 2;
        var ox = cx + sgn * halfW * 0.14;
        var oy = yBase - tierH * (0.68 - Math.abs(sgn) * 0.22);
        var ex = cx + sgn * halfW * (0.88 + rng() * 0.15);
        var ey = yBase + (1 - Math.abs(sgn) * 0.45) * 8 + (rng() - 0.5) * 5;
        drawStampedPineBough(ctx, ox, oy, ex, ey, 6.8 + frac * 6.4, rng, 0.6 + rng() * 0.38);
      }

      // Golden beaded pearl garland + warm fairy lights + glass baubles (New Year)
      if (decorated && t >= 1 && t <= tiers - 1) {
        var gx1 = cx - halfW * 0.78;
        var gy1 = yBase - tierH * 0.32;
        var gx2 = cx + halfW * 0.8;
        var gy2 = yBase - tierH * 0.08;
        var gcx = (gx1 + gx2) * 0.5;
        var gcy = Math.max(gy1, gy2) + 11 + frac * 9;

        // Individual golden pearl beads draped across tier
        var beads = 12 + Math.floor(frac * 14);
        for (var bd = 0; bd <= beads; bd++) {
          var bdu = bd / beads;
          var omb = 1 - bdu;
          var bdx = omb * omb * gx1 + 2 * omb * bdu * gcx + bdu * bdu * gx2;
          var bdy = omb * omb * gy1 + 2 * omb * bdu * gcy + bdu * bdu * gy2;
          ctx.fillStyle = "#b45309";
          ctx.beginPath();
          ctx.arc(bdx, bdy + 0.8, 1.75, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fef08a";
          ctx.beginPath();
          ctx.arc(bdx - 0.3, bdy - 0.2, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }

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
            r: 2.3 + rng() * 1.3
          });
        }

        if (t >= 2) {
          var baubleCount = 1 + Math.floor(frac * 3);
          for (var bb = 0; bb < baubleCount; bb++) {
            var bbu = (bb + 0.5 + (rng() - 0.5) * 0.32) / baubleCount;
            baubles.push({
              x: cx - halfW * 0.64 + bbu * halfW * 1.28,
              y: yBase - tierH * (0.12 + rng() * 0.34),
              r: 4.1 + frac * 2.3 + rng() * 1.2,
              tone: (t + bb) % 3 === 0 ? "ruby" : (t + bb) % 3 === 1 ? "gold" : "ice",
              band: (t + bb) % 2 === 0
            });
          }
        }
      }
    }

    drawStampedPineBough(ctx, cx, topY + treeH * 0.14, cx, topY + 2, 5.8, rng, 0.52);

    for (var bi = 0; bi < baubles.length; bi++) {
      var bo = baubles[bi];
      drawGlassBauble(ctx, bo.x, bo.y, bo.r, bo.tone, bo.band);
    }

    // 3D faceted Bethlehem crystal-gold star topper
    var starPos = { x: cx, y: topY - 1 };
    if (decorated) {
      var sr = Math.max(10, Math.min(20, width * 0.072));
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      stampGlowSprite(ctx, "gold", cx, starPos.y, sr * 2.4, 0.86);
      ctx.restore();

      ctx.save();
      ctx.translate(cx, starPos.y);
      for (var p = 0; p < 5; p++) {
        var aOut = -Math.PI / 2 + (p * Math.PI * 2) / 5;
        var aInL = aOut - Math.PI / 5;
        var aInR = aOut + Math.PI / 5;
        ctx.fillStyle = "#fef9c3";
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
      var haloR = l.r * (3.6 + pulse * 3.8);
      stampGlowSprite(ctx, l.tone, lx, ly, haloR, alphaMul * (0.62 + pulse * 0.38));
      if (pulse > 0.82) {
        stampFlareSprite(ctx, l.tone, lx, ly, l.r * 10.5, alphaMul * (pulse - 0.82) * 3.6);
      }
    }

    if (tree.star) {
      var sp = 0.6 + 0.4 * Math.sin(t * 2.6);
      var sx = offsetX + tree.star.x;
      var sy = offsetY + tree.star.y;
      stampFlareSprite(ctx, "gold", sx, sy, Math.min(48, tree.w * 0.19) * (0.85 + sp * 0.35), alphaMul * (0.48 + sp * 0.42));
      ctx.globalAlpha = alphaMul;
      drawStarGlint(
        ctx, sx, sy,
        Math.min(22, tree.w * 0.072) * (0.85 + sp * 0.3),
        "rgba(255, 251, 235, " + (0.58 + sp * 0.38).toFixed(3) + ")", 8
      );
    }
    ctx.restore();
  }

  /* ========================================================================
     3. Refractive Ringed Icicles, Wind-Sculpted SSS Snowdrifts with Twinkling
        Crystals, Feathered Botanical Window Frost (Behind Text) & Botanicals
     ======================================================================== */

  function drawRingedIcicle(ctx, ix, topY, len, halfBase, rng, sparklesOut) {
    var tipShift = (rng() - 0.5) * 1.5;
    var segs = len > 15 ? 5 : 3;
    var leftPts = [];
    var rightPts = [];

    for (var s = 0; s <= segs; s++) {
      var u = s / segs;
      var y = topY + len * u;
      var taper = Math.pow(1 - u, 0.86);
      var ring = s > 0 && s < segs ? (s % 2 === 0 ? 1.2 : 0.84) : 1;
      var hw = halfBase * taper * ring;
      var cx = ix + tipShift * u * u;
      leftPts.push({ x: cx - hw, y: y });
      rightPts.push({ x: cx + hw, y: y });
    }

    // 1. Cast shadow right side
    ctx.fillStyle = "rgba(6, 22, 52, 0.42)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.3, topY);
    for (var r1 = 0; r1 <= segs; r1++) ctx.lineTo(rightPts[r1].x + 1.0, rightPts[r1].y + 0.9);
    ctx.lineTo(ix + tipShift + 0.7, topY + len + 1.2);
    ctx.closePath();
    ctx.fill();

    // 2. Translucent refractive glass-ice body
    var ig = ctx.createLinearGradient(ix - halfBase, topY, ix + halfBase, topY + len);
    ig.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    ig.addColorStop(0.24, "rgba(224, 242, 254, 0.88)");
    ig.addColorStop(0.62, "rgba(125, 211, 252, 0.64)");
    ig.addColorStop(0.88, "rgba(186, 230, 253, 0.82)");
    ig.addColorStop(1, "rgba(255, 255, 255, 0.96)");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (var l2 = 1; l2 <= segs; l2++) ctx.lineTo(leftPts[l2].x, leftPts[l2].y);
    for (var r2 = segs - 1; r2 >= 0; r2--) ctx.lineTo(rightPts[r2].x, rightPts[r2].y);
    ctx.closePath();
    ctx.fill();

    // 3. Total internal reflection (TIR) dark inner rim + bright caustic facet
    ctx.strokeStyle = "rgba(14, 65, 118, 0.34)";
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(rightPts[0].x - 0.5, rightPts[0].y);
    for (var r3 = 1; r3 <= segs; r3++) ctx.lineTo(rightPts[r3].x - 0.4, rightPts[r3].y);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.54)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.62, topY);
    ctx.lineTo(ix - halfBase * 0.04, topY);
    ctx.lineTo(ix + tipShift - 0.2, topY + len * 0.92);
    ctx.closePath();
    ctx.fill();

    // Trapped elongated air bubbles inside ice
    if (len > 12) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
      ctx.beginPath();
      ctx.ellipse(ix + tipShift * 0.24, topY + len * 0.32, 0.65, 1.45, 0, 0, Math.PI * 2);
      ctx.ellipse(ix + tipShift * 0.5, topY + len * 0.56, 0.5, 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Razor left specular gleam + glistening water-drop lens at tip
    ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.44, topY + 1.4);
    ctx.lineTo(ix + tipShift - 0.2, topY + len * 0.9);
    ctx.stroke();

    ctx.fillStyle = "rgba(240, 249, 255, 0.96)";
    ctx.beginPath();
    ctx.arc(ix + tipShift, topY + len - 0.4, Math.min(1.65, halfBase * 0.38), 0, Math.PI * 2);
    ctx.fill();

    if (sparklesOut) sparklesOut.push({ x: ix + tipShift, y: topY + len - 0.5, r: 3.8 });
  }

  function drawTopEdgeSnowAndGarland(ctx, w, h, seed, compact, withGarland, sparklesOut, snowTwinklesOut) {
    var rng = makeRng(seed);
    var isSmall = w < 480;
    var borderY = compact ? 15 : 19;
    var step = 7;
    var topPts = [];
    var botPts = [];

    for (var x = 0; x <= w + step; x += step) {
      var u = Math.min(1, x / Math.max(1, w));
      var edgePinch = Math.pow(Math.sin(u * Math.PI), 0.24);
      var ridgeH = (compact ? 7.8 : 11.8) * edgePinch * (isSmall ? 0.8 : 1);
      var drift =
        Math.sin(x * 0.02 + seed) * (compact ? 2.4 : 3.8) +
        Math.sin(x * 0.058 + seed * 1.7) * (compact ? 1.4 : 2.2) +
        Math.cos(x * 0.13) * 0.9;
      var lipDrop = (compact ? 3.8 : 5.6) * edgePinch + Math.sin(x * 0.048 + seed) * 1.6;
      topPts.push({ x: Math.min(w, x), y: Math.max(1.4, borderY - ridgeH - drift * 0.62) });
      botPts.push({ x: Math.min(w, x), y: borderY + Math.max(1.5, lipDrop) });
    }

    ctx.save();
    // 1. Deep contact shadow beneath overhanging snow lip
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, borderY);
    for (var s1 = 0; s1 < botPts.length; s1++) ctx.lineTo(botPts[s1].x, botPts[s1].y + 4.0);
    ctx.lineTo(w, borderY);
    ctx.closePath();
    ctx.fillStyle = "rgba(2, 8, 24, 0.42)";
    ctx.fill();

    // 2. Refractive ringed icicles (clustered organically like real eaves!)
    var icCount = isSmall ? 6 : compact ? 9 : Math.max(12, Math.min(22, Math.floor(w / 54)));
    for (var ic = 0; ic < icCount; ic++) {
      var ix = (0.04 + ((ic + 0.2 + rng() * 0.6) / icCount) * 0.92) * w;
      var pIdx = Math.min(botPts.length - 1, Math.floor(ix / step));
      var startY = botPts[pIdx].y - 1.6;
      var maxLen = Math.max(7, h - startY - 3);
      var isBig = ic % 3 === 0;
      var icLen = Math.min(maxLen, (isBig ? (compact ? 11 : 16) : (compact ? 6.5 : 9)) + rng() * (compact ? 8 : 13));
      drawRingedIcicle(ctx, ix, startY, icLen, (isBig ? 2.5 : 1.7) + rng() * 1.5, rng, sparklesOut);
    }

    // 3. Sculpted SSS snowdrift body + baked crystalline snow grain
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (var t1 = 1; t1 < topPts.length; t1++) ctx.lineTo(topPts[t1].x, topPts[t1].y);
    for (var b1 = botPts.length - 1; b1 >= 0; b1--) ctx.lineTo(botPts[b1].x, botPts[b1].y);
    ctx.closePath();

    var snowG = ctx.createLinearGradient(0, 1, 0, borderY + 9);
    snowG.addColorStop(0, "rgba(255, 255, 255, 1)");
    snowG.addColorStop(0.45, "rgba(244, 250, 255, 0.99)");
    snowG.addColorStop(0.78, "rgba(186, 230, 253, 0.94)");
    snowG.addColorStop(1, "rgba(125, 211, 252, 0.84)");
    ctx.fillStyle = snowG;
    ctx.fill();
    applySnowGrainOverlay(ctx, 0.82);

    // 4. Sculpted puffy drift pillows inside snow + bright sunlit rim + live snow crystal points
    ctx.save();
    ctx.clip();
    for (var g = 0; g < Math.floor(w / 10); g++) {
      var gx = rng() * w;
      var gy = 2 + rng() * (borderY + 5);
      var gr = 2.2 + rng() * 4.8;
      ctx.fillStyle = g % 2 === 0 ? "rgba(255,255,255,0.68)" : "rgba(147,197,253,0.26)";
      ctx.beginPath();
      ctx.ellipse(gx, gy, gr, gr * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y + 0.5);
    for (var t2 = 1; t2 < topPts.length; t2++) ctx.lineTo(topPts[t2].x, topPts[t2].y + 0.5);
    ctx.stroke();

    if (snowTwinklesOut) {
      var twCount = Math.max(5, Math.min(14, Math.floor(w / 62)));
      for (var tw = 0; tw < twCount; tw++) {
        var tx = (0.06 + rng() * 0.88) * w;
        var tpIdx = Math.min(topPts.length - 1, Math.floor(tx / step));
        snowTwinklesOut.push({
          x: tx,
          y: topPts[tpIdx].y + 2 + rng() * 5,
          phase: rng() * 6.28,
          speed: 2.2 + rng() * 2.8,
          r: 2.2 + rng() * 1.4
        });
      }
    }

    // 5. Exterior botanical rim garland perched along TOP card border (New Year)
    var bulbs = [];
    if (withGarland) {
      var stamps = getSpruceStamps();
      var swags = isSmall ? 2 : Math.max(3, Math.min(6, Math.round(w / 180)));
      var sag = compact ? 6.2 : 9.6;
      var yAnchor = borderY - 1.5;

      for (var s = 0; s < swags; s++) {
        var x1 = 10 + (s / swags) * (w - 20);
        var x2 = 10 + ((s + 1) / swags) * (w - 20);
        var mx = (x1 + x2) * 0.5;
        var cy = yAnchor + sag * 1.45;

        // Lush miniature botanical spruce sprigs along the rim swag
        var sprigs = compact ? 9 : 13;
        for (var k = 0; k <= sprigs; k++) {
          var ku = k / sprigs;
          var omk = 1 - ku;
          var px = omk * omk * x1 + 2 * omk * ku * mx + ku * ku * x2;
          var py = omk * omk * yAnchor + 2 * omk * ku * cy + ku * ku * yAnchor;
          var tx = 2 * omk * (mx - x1) + 2 * ku * (x2 - mx);
          var ty = 2 * omk * (cy - yAnchor) + 2 * ku * (yAnchor - cy);
          var st = stamps[(k % 3) + 1] || stamps[1];
          if (st) {
            var sc = compact ? 0.28 : 0.36;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(Math.atan2(ty, tx) + (rng() - 0.5) * 0.45);
            ctx.scale(sc, sc * (k % 2 === 0 ? 1 : -1));
            ctx.drawImage(st, -18, -22, 56, 44);
            ctx.restore();
          }
        }

        // Subtle gold tinsel cord
        ctx.strokeStyle = "rgba(253, 224, 71, 0.72)";
        ctx.lineWidth = 1.05;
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
            y: by + 3.6,
            tone: GARLAND_TONES[(s * 3 + b + seed) % GARLAND_TONES.length],
            phase: (s * 4.2 + b * 1.6) % 6.28,
            speed: 1.7 + ((b + s) % 3) * 0.55,
            r: compact ? 2.6 : 3.2
          });
        }
      }

      // Colored light bounce onto snow ridge above each rim bulb
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (var bi0 = 0; bi0 < bulbs.length; bi0++) {
        stampGlowSprite(ctx, bulbs[bi0].tone, bulbs[bi0].x, bulbs[bi0].y - 5.5, bulbs[bi0].r * 3.8, 0.34);
      }
      ctx.restore();

      for (var bi = 0; bi < bulbs.length; bi++) {
        var bl = bulbs[bi];
        var pal = BULB_PAL[bl.tone] || BULB_PAL.gold;
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(bl.x - 1.5, bl.y - 4.4, 3.0, 2.2);
        ctx.fillStyle = "#facc15";
        ctx.fillRect(bl.x - 1.5, bl.y - 2.4, 3.0, 1.0);

        var bg = ctx.createRadialGradient(bl.x - 0.6, bl.y - 0.6, 0.3, bl.x, bl.y, bl.r * 1.24);
        bg.addColorStop(0, pal.core);
        bg.addColorStop(0.5, pal.mid);
        bg.addColorStop(1, pal.deep);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(bl.x, bl.y + 0.5, bl.r * 0.88, bl.r * 1.28, 0, 0, Math.PI * 2);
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

    // Subtle frosted perimeter vignette (zero text obstruction)
    var edgeW = Math.min(20, w * 0.034);
    var lG = ctx.createLinearGradient(0, 0, edgeW, 0);
    lG.addColorStop(0, "rgba(224,242,254,0.26)");
    lG.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = lG;
    ctx.fillRect(0, 0, edgeW, h);

    var rG = ctx.createLinearGradient(w, 0, w - edgeW, 0);
    rG.addColorStop(0, "rgba(224,242,254,0.26)");
    rG.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = rG;
    ctx.fillRect(w - edgeW, 0, edgeW, h);

    // Organic curved ice-fern plume (looks like real frozen window flowers!)
    var drawCurvedIcePlume = function (x, y, ang, len, curve, depth) {
      if (depth <= 0 || len < 3.6) return;
      var midAng = ang + curve * 0.45;
      var endAng = ang + curve;
      var cx = x + Math.cos(midAng) * len * 0.55;
      var cy = y + Math.sin(midAng) * len * 0.55;
      var ex = x + Math.cos(endAng) * len;
      var ey = y + Math.sin(endAng) * len;

      ctx.strokeStyle = "rgba(235, 248, 255, " + (0.1 + depth * 0.13).toFixed(3) + ")";
      ctx.lineWidth = Math.max(0.35, depth * 0.36);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();

      // Fine crystalline barbs along the curved plume
      var subLen = len * (0.5 + rng() * 0.14);
      var b1x = 0.36 * x + 0.48 * cx + 0.16 * ex;
      var b1y = 0.36 * y + 0.48 * cy + 0.16 * ey;
      var b2x = 0.09 * x + 0.42 * cx + 0.49 * ex;
      var b2y = 0.09 * y + 0.42 * cy + 0.49 * ey;

      drawCurvedIcePlume(b1x, b1y, midAng + 0.78, subLen * 0.68, curve * 0.6, depth - 1);
      drawCurvedIcePlume(b1x, b1y, midAng - 0.78, subLen * 0.68, -curve * 0.6, depth - 1);
      drawCurvedIcePlume(b2x, b2y, endAng + 0.72, subLen * 0.54, curve * 0.5, depth - 1);
      drawCurvedIcePlume(b2x, b2y, endAng - 0.72, subLen * 0.54, -curve * 0.5, depth - 1);
    };

    // Dual-bevel refractive hairline ice micro-fracture
    var drawMicroCrack = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 6) return;
      var cx = x, cy = y, ca = ang;
      var pts = [{ x: cx, y: cy }];
      for (var s = 0; s < 3; s++) {
        var sl = (len / 3) * (0.75 + rng() * 0.45);
        ca += (rng() - 0.5) * 0.52;
        cx += Math.cos(ca) * sl;
        cy += Math.sin(ca) * sl;
        pts.push({ x: cx, y: cy });
      }

      ctx.strokeStyle = "rgba(4, 16, 38, " + (0.24 + depth * 0.08).toFixed(3) + ")";
      ctx.lineWidth = depth * 0.52;
      ctx.beginPath();
      ctx.moveTo(pts[0].x + 0.7, pts[0].y + 0.9);
      for (var p1 = 1; p1 < pts.length; p1++) ctx.lineTo(pts[p1].x + 0.7, pts[p1].y + 0.9);
      ctx.stroke();

      ctx.strokeStyle = "rgba(244, 250, 255, " + (0.3 + depth * 0.14).toFixed(3) + ")";
      ctx.lineWidth = Math.max(0.4, depth * 0.36);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var p2 = 1; p2 < pts.length; p2++) ctx.lineTo(pts[p2].x, pts[p2].y);
      ctx.stroke();

      if (pts.length > 2) {
        var fk = pts[1];
        sparklesOut.push({
          x: curCorner.ox + curCorner.sx * fk.x,
          y: curCorner.oy + curCorner.sy * fk.y,
          r: 4.0
        });
        drawMicroCrack(fk.x, fk.y, ca + (rng() > 0.5 ? 0.65 : -0.65), len * 0.56, depth - 1);
      }
      drawMicroCrack(cx, cy, ca + (rng() - 0.5) * 0.35, len * 0.6, depth - 1);
    };

    var reach = Math.max(58, Math.min(compact ? 112 : 148, Math.min(w, h) * (compact ? 0.26 : 0.29)));
    var plumeAngles = [0.12, 0.36, 0.62, 0.88, 1.15, 1.4];

    for (var ci = 0; ci < corners.length; ci++) {
      var co = corners[ci];
      curCorner = co;
      var lr = ci >= 2 ? reach * 0.9 : reach;

      ctx.save();
      ctx.translate(co.ox, co.oy);
      ctx.scale(co.sx, co.sy);

      var fog = ctx.createRadialGradient(0, 0, 2, 0, 0, lr * 1.2);
      fog.addColorStop(0, "rgba(236, 248, 255, 0.52)");
      fog.addColorStop(0.36, "rgba(186, 230, 253, 0.22)");
      fog.addColorStop(0.74, "rgba(147, 197, 253, 0.06)");
      fog.addColorStop(1, "rgba(147, 197, 253, 0)");
      ctx.fillStyle = fog;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, lr * 1.2, 0, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();

      // Delicate translucent crystalline facets right in the glass corner
      for (var fc = 0; fc < 5; fc++) {
        var fa = (fc + 0.3 + rng() * 0.4) * (Math.PI * 0.5 / 5);
        var fd = lr * (0.1 + rng() * 0.28);
        var fx = Math.cos(fa) * fd;
        var fy = Math.sin(fa) * fd;
        var fr = 6 + rng() * 10;
        ctx.fillStyle = "rgba(255, 255, 255, " + (0.07 + rng() * 0.09).toFixed(3) + ")";
        ctx.strokeStyle = "rgba(240, 249, 255, " + (0.14 + rng() * 0.16).toFixed(3) + ")";
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        for (var v = 0; v < 5; v++) {
          var va = (v / 5) * 6.28 + fa;
          var vr = fr * (0.68 + rng() * 0.48);
          if (v === 0) ctx.moveTo(fx + Math.cos(va) * vr, fy + Math.sin(va) * vr);
          else ctx.lineTo(fx + Math.cos(va) * vr, fy + Math.sin(va) * vr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Fine hoarfrost crystalline stipple
      var grains = Math.floor(lr * 2.6);
      for (var g = 0; g < grains; g++) {
        var dist = Math.pow(rng(), 1.8) * lr;
        var a = rng() * Math.PI * 0.5;
        var ga = (1 - dist / lr) * (0.22 + rng() * 0.52);
        ctx.fillStyle = "rgba(245,251,255," + ga.toFixed(3) + ")";
        ctx.fillRect(Math.cos(a) * dist, Math.sin(a) * dist, 1.25, 1.25);
      }

      // Curved botanical frost plumes
      for (var f = 0; f < plumeAngles.length; f++) {
        var curveDir = f % 2 === 0 ? 0.22 : -0.22;
        drawCurvedIcePlume(2, 2, plumeAngles[f] + (rng() - 0.5) * 0.07, lr * (0.4 + rng() * 0.28), curveDir, 3);
      }

      drawMicroCrack(0, 6 + rng() * 10, 0.36 + rng() * 0.25, lr * 0.55, 2);
      drawMicroCrack(8 + rng() * 12, 0, 1.05 + rng() * 0.25, lr * 0.52, 2);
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
     4. Surface Controller (Static Baked on Lite + Twinkle on Balanced +
        Live Sunlit Snow Crystals, Traveling Icicle Gleams & Prismatic Frost)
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
    var sparkles = [], capSparkles = [], snowTwinkles = [], capBulbs = [], bgTrees = [], drops = [];
    var cursorX = -999, cursorY = -999, isHovered = false, isVisible = true;

    var paintStaticCapGlow = function () {
      if (!capStaticBuf || !cw || !ch) return;
      capCtx.clearRect(0, 0, cw, ch);
      capCtx.drawImage(capStaticBuf, 0, 0, cw, ch);
      if (capBulbs.length > 0) {
        capCtx.save();
        capCtx.globalCompositeOperation = "lighter";
        for (var b = 0; b < capBulbs.length; b++) {
          var bl = capBulbs[b];
          stampGlowSprite(capCtx, bl.tone, bl.x, bl.y, bl.r * 4.5, 0.74);
        }
        capCtx.restore();
      }
    };

    var renderStaticArt = function () {
      if (!canRenderStatic()) {
        artCanvas.classList.remove("is-ready");
        capCanvas.classList.remove("is-ready");
        if (treeCtx && w && h) treeCtx.clearRect(0, 0, w, h);
        return;
      }

      var rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = getTargetDpr();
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
      cw = Math.max(10, Math.floor(capRect.width || w - 6));
      ch = Math.max(26, Math.floor(capRect.height || (config.compact ? 42 : 54)));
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
      snowTwinkles = [];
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
            capSparkles,
            snowTwinkles
          );
          paintStaticCapGlow();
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
          if (leftTree) bgTrees.push({ tree: leftTree, x: -tw * 0.36, y: h - th + 4, alpha: deco ? 0.58 : 0.38 });
          if (rightTree) bgTrees.push({ tree: rightTree, x: w - tw * 0.62, y: h - th * 0.94 + 4, alpha: deco ? 0.56 : 0.36 });
          for (var bt = 0; bt < bgTrees.length; bt++) {
            paintTreeLiveLights(treeCtx, bgTrees[bt].tree, bgTrees[bt].x, bgTrees[bt].y, 0, bgTrees[bt].alpha);
          }
        }
      }
      artCanvas.classList.add("is-ready");
    };

    var needsLiveLoop = function () {
      if (!isAnimActive() || !isVisible || doc.hidden) return false;
      if (isHighActive()) {
        return drops.length > 0 || isHovered || capBulbs.length > 0 || capSparkles.length > 0 || snowTwinkles.length > 0 || (bgTrees.length > 0 && activeSeason === "newyear");
      }
      return capBulbs.length > 0;
    };

    var tickLive = function (ts) {
      if (!needsLiveLoop()) {
        loopTask.stop();
        if (w && h) glintCtx.clearRect(0, 0, w, h);
        paintStaticCapGlow();
        return;
      }

      var t = ts * 0.001;
      var high = isHighActive();

      if (capStaticBuf && (activeSeason === "newyear" || activeSeason === "winter")) {
        capCtx.clearRect(0, 0, cw, ch);
        capCtx.drawImage(capStaticBuf, 0, 0, cw, ch);
        capCtx.save();
        capCtx.globalCompositeOperation = "lighter";

        for (var b = 0; b < capBulbs.length; b++) {
          var bl = capBulbs[b];
          var pulse = 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * bl.speed + bl.phase), 2);
          var boost = 0;
          if (high && isHovered) {
            var bdx = bl.x - cursorX, bdy = bl.y - (cursorY + 14);
            var bd = Math.sqrt(bdx * bdx + bdy * bdy);
            if (bd < 95) boost = (1 - bd / 95) * 0.65;
          }
          var hr = bl.r * (3.6 + (pulse + boost) * 3.5);
          stampGlowSprite(capCtx, bl.tone, bl.x, bl.y, hr, 0.58 + (pulse + boost) * 0.42);
          if (high && pulse + boost > 0.86) {
            stampFlareSprite(capCtx, bl.tone, bl.x, bl.y, bl.r * 9.5, (pulse + boost - 0.86) * 2.8);
          }
        }

        // High-tier diamond micro-twinkles across snowdrift crest + traveling icicle gleam
        if (high) {
          capCtx.globalAlpha = 1;
          for (var st = 0; st < snowTwinkles.length; st++) {
            var sw = snowTwinkles[st];
            var spark = Math.pow(0.5 + 0.5 * Math.sin(t * sw.speed + sw.phase), 6);
            if (spark > 0.25) {
              drawStarGlint(capCtx, sw.x, sw.y, sw.r * (0.6 + spark * 0.9), "rgba(255,255,255," + (spark * 0.92).toFixed(3) + ")", 4);
            }
          }

          if (capSparkles.length > 0) {
            var sweepPhase = (t * 0.21 + config.seed * 0.017) % 1;
            var sweepX = sweepPhase < 0.45 ? (sweepPhase / 0.45) * (cw + 120) - 60 : -999;
            for (var cs = 0; cs < capSparkles.length; cs++) {
              var csp = capSparkles[cs];
              var glintAmt = 0;
              if (sweepX > -50) {
                var sDist = Math.abs(csp.x - sweepX);
                if (sDist < 55) glintAmt = Math.max(glintAmt, (1 - sDist / 55) * 0.82);
              }
              if (isHovered && cursorY < 78) {
                var cdx = Math.abs(csp.x - cursorX);
                if (cdx < 135) glintAmt = Math.max(glintAmt, (1 - cdx / 135) * 0.96);
              }
              if (glintAmt > 0.08) {
                drawStarGlint(capCtx, csp.x, csp.y, csp.r * (0.85 + glintAmt * 1.15), "rgba(240,249,255," + glintAmt.toFixed(3) + ")", 8);
              }
            }
          }
        }
        capCtx.restore();
      }

      if (!high) return;

      glintCtx.clearRect(0, 0, w, h);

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
          if (d2 < 22000) {
            var prox = 1 - Math.sqrt(d2) / 148;
            var tw = 0.5 + 0.5 * Math.sin(t * 7 + s * 2.1);
            var tint = s % 3 === 0 ? "224,242,254" : s % 3 === 1 ? "255,255,255" : "254,249,195";
            drawStarGlint(glintCtx, sp.x, sp.y, sp.r * (0.85 + prox * 1.4) * (0.65 + tw * 0.45), "rgba(" + tint + "," + (prox * 0.9).toFixed(3) + ")", 8);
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
      if (!isHighActive()) return 56;
      return isHovered || drops.length > 0 ? 0 : 40;
    });

    var wake = function () {
      if (needsLiveLoop()) loopTask.start();
      else loopTask.stop();
    };

    var spawnShake = function (x, y) {
      if (!isHighActive() || doc.hidden) return;
      var isCold = activeSeason === "winter" || activeSeason === "newyear";
      var count = isCold ? 8 : 3;
      for (var i = 0; i < count; i++) {
        if (isCold) {
          drops.push({
            x: x + (-18 + Math.random() * 36), y: Math.max(4, y + Math.random() * 6),
            vx: -0.5 + Math.random(), vy: 0.4 + Math.random() * 0.75,
            grav: 0.024, sway: 0.26, r: 1.2 + Math.random() * 1.9, rot: 0, vrot: 0,
            phase: Math.random() * 6.28, life: 0.82 + Math.random() * 0.25, decay: 0.013 + Math.random() * 0.008,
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
        if (now - lastSpawn > 105 && (cursorY <= 28 || (cursorY <= 72 && (cursorX <= 104 || cursorX >= rect.width - 104)))) {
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
     5. Masterpiece Header Border Garland (v6.0):
        - Pre-baked Botanical Spruce Sprig Swags (dense 3D foliage, zero bar!)
        - Holly Leaves & Crimson Berries, Layered Frosted Pinecones,
          Pleated Velvet Bows, Miniature Blown-Glass Baubles, Gold Satin Ribbon
        - Twisted Cord & Ribbed Vintage C9 Bulbs with Glowing Coiled Filament,
          Dual-Stage Bloom, Anamorphic Star Flare & Coupled Wave Physics!
     ======================================================================== */

  function buildGarlandController() {
    var header = doc.querySelector(".site-header");
    if (!header) return null;

    var container = null, canvas = null, ctx = null, staticBuf = null;
    var w = 0, h = 98, dpr = 1;
    var bulbs = [], icicleGlints = [], sparks = [];
    var lastTs = 0, lastMoveX = 0, lastMoveTs = 0;
    var hoverX = -999, hoverY = -999, pointerBound = false;

    var drawHollyLeaf = function (c, x, y, ang, sc) {
      c.save();
      c.translate(x, y);
      c.rotate(ang);
      c.scale(sc, sc);
      var lg = c.createLinearGradient(0, -6, 15, 6);
      lg.addColorStop(0, "#064e3b");
      lg.addColorStop(0.5, "#15803d");
      lg.addColorStop(1, "#052e16");
      c.fillStyle = lg;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(4, -5.5, 6, -3.5);
      c.quadraticCurveTo(10, -7, 13, -3);
      c.lineTo(17, 0);
      c.lineTo(13, 3);
      c.quadraticCurveTo(10, 7, 6, 3.5);
      c.quadraticCurveTo(4, 5.5, 0, 0);
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(187, 247, 208, 0.45)";
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(1.5, 0);
      c.lineTo(15, 0);
      c.stroke();
      c.restore();
    };

    var drawLayeredPinecone = function (c, x, y, rot, sc) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.scale(sc, sc);
      var cg = c.createRadialGradient(-1.4, -2.2, 1, 0, 1, 9.5);
      cg.addColorStop(0, "#b45309");
      cg.addColorStop(0.48, "#6b3114");
      cg.addColorStop(1, "#271006");
      c.fillStyle = cg;
      c.beginPath();
      c.ellipse(0, 0, 5.8, 8.6, 0, 0, Math.PI * 2);
      c.fill();

      for (var row = -5.5; row <= 5.5; row += 2.3) {
        var rw = 4.6 - Math.abs(row) * 0.34;
        c.strokeStyle = "rgba(251, 191, 36, 0.36)";
        c.lineWidth = 0.8;
        c.beginPath();
        c.arc(0, row, rw, 0.22, Math.PI - 0.22);
        c.stroke();
      }
      c.fillStyle = "rgba(244, 250, 255, 0.8)";
      c.beginPath();
      c.ellipse(-1.4, -4.4, 2.8, 1.4, -0.22, 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    var drawPleatedVelvetBow = function (c, jx, jy, sc) {
      c.save();
      c.translate(jx, jy);
      c.scale(sc, sc);

      drawHollyLeaf(c, -2, 3, 2.55, 0.88);
      drawHollyLeaf(c, 2, 3, 0.58, 0.88);

      // Flowing crimson tails with golden edge
      c.fillStyle = "#9f1239";
      c.beginPath();
      c.moveTo(-2, 2);
      c.quadraticCurveTo(-8, 11, -11.5, 17.5);
      c.lineTo(-6.2, 15.2);
      c.quadraticCurveTo(-3.8, 10, -0.5, 3);
      c.closePath();
      c.fill();

      c.beginPath();
      c.moveTo(2, 2);
      c.quadraticCurveTo(8, 11, 11.5, 17.5);
      c.lineTo(6.2, 15.2);
      c.quadraticCurveTo(3.8, 10, 0.5, 3);
      c.closePath();
      c.fill();

      // Volumetric crimson velvet loops
      var lG = c.createLinearGradient(-13, -6, 0, 5);
      lG.addColorStop(0, "#fda4af");
      lG.addColorStop(0.35, "#e11d48");
      lG.addColorStop(0.78, "#9f1239");
      lG.addColorStop(1, "#4c0519");
      c.fillStyle = lG;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-6, -7.2, -15, -5.8, -13.8, 0.8);
      c.bezierCurveTo(-12.4, 6.6, -4.5, 4.6, 0, 1.8);
      c.closePath();
      c.fill();

      var rG = c.createLinearGradient(13, -6, 0, 5);
      rG.addColorStop(0, "#fda4af");
      rG.addColorStop(0.35, "#e11d48");
      rG.addColorStop(0.78, "#9f1239");
      rG.addColorStop(1, "#4c0519");
      c.fillStyle = rG;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(6, -7.2, 15, -5.8, 13.8, 0.8);
      c.bezierCurveTo(12.4, 6.6, 4.5, 4.6, 0, 1.8);
      c.closePath();
      c.fill();

      c.strokeStyle = "rgba(254, 240, 138, 0.84)";
      c.lineWidth = 0.85;
      c.beginPath();
      c.moveTo(-11.5, 0.2); c.quadraticCurveTo(-6.5, -2.8, -2, 0.2);
      c.moveTo(11.5, 0.2); c.quadraticCurveTo(6.5, -2.8, 2, 0.2);
      c.stroke();

      // 3 glossy 3D holly berries nestled in knot
      var berries = [{ dx: -3.5, dy: 1.8 }, { dx: 3.5, dy: 1.8 }, { dx: 0, dy: -1.5 }];
      for (var bo = 0; bo < berries.length; bo++) {
        var rx = berries[bo].dx, ry = berries[bo].dy;
        var bg = c.createRadialGradient(rx - 1.0, ry - 1.0, 0.3, rx, ry, 3.6);
        bg.addColorStop(0, "#ffffff");
        bg.addColorStop(0.3, "#fb7185");
        bg.addColorStop(0.82, "#be123c");
        bg.addColorStop(1, "#4c0519");
        c.fillStyle = bg;
        c.beginPath();
        c.arc(rx, ry, 3.2, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    var buildMasterpieceSpruceSwags = function (sCtx, sw) {
      var rng = makeRng(20261209);
      var stamps = getSpruceStamps();
      var isMobile = sw <= 768;
      var isSmall = sw <= 480;
      var arches = isSmall ? 2 : isMobile ? 3 : sw < 1140 ? 4 : 5;
      var archW = sw / arches;
      var sag = isSmall ? 12 : isMobile ? 16 : 24;
      var topY = isMobile ? 6 : 8;
      bulbs = [];

      var steps = isSmall ? 18 : isMobile ? 26 : 38;

      for (var a = 0; a < arches; a++) {
        var x1 = a * archW;
        var x2 = (a + 1) * archW;
        var mx = (x1 + x2) * 0.5;
        var cy = topY + sag * 1.85;

        // Soft diffused floating shadow beneath evergreen arch
        sCtx.save();
        sCtx.shadowColor = "rgba(4, 18, 28, 0.34)";
        sCtx.shadowBlur = isMobile ? 7 : 12;
        sCtx.shadowOffsetY = isMobile ? 3 : 5;
        sCtx.strokeStyle = "rgba(4, 34, 22, 0.55)";
        sCtx.lineWidth = isMobile ? 7 : 11;
        sCtx.lineCap = "round";
        sCtx.beginPath();
        sCtx.moveTo(x1, topY);
        sCtx.quadraticCurveTo(mx, cy, x2, topY);
        sCtx.stroke();
        sCtx.restore();

        // Layer 1 & 2: Dense pre-baked botanical spruce sprig stamps (back dark shadow + mid lush spruce)
        for (var pass = 0; pass < 3; pass++) {
          for (var i = 0; i <= steps; i++) {
            var u = i / steps;
            var omu = 1 - u;
            var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
            var py = omu * omu * topY + 2 * omu * u * cy + u * u * topY;
            var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
            var ty = 2 * omu * (cy - topY) + 2 * u * (topY - cy);
            var tang = Math.atan2(ty, tx);

            var baseScale = isSmall ? 0.42 : isMobile ? 0.52 : 0.72;
            var stIdx = pass === 0 ? 0 : pass === 1 ? (i % 2 === 0 ? 1 : 2) : 3;
            var st = stamps[stIdx] || stamps[1];
            if (!st) continue;

            if (pass === 2 && i % 2 === 1) continue;

            for (var side = -1; side <= 1; side += 2) {
              if (pass === 2 && side < 0 && rng() > 0.5) continue;
              var sc = baseScale * (pass === 0 ? 1.1 : pass === 2 ? 0.82 : 0.96) * (0.82 + rng() * 0.34);
              var tilt = side * (0.28 + rng() * 0.48);
              sCtx.save();
              sCtx.translate(px + (rng() - 0.5) * 4, py + (pass === 0 ? 2 : -1) + (rng() - 0.5) * 3);
              sCtx.rotate(tang + tilt);
              sCtx.scale(sc, sc * side);
              sCtx.drawImage(st, -14, -22, 56, 44);
              sCtx.restore();
            }
          }
        }

        // Layer 3: Sculpted crystalline snow pillows resting atop the spruce arch
        if (!isSmall) {
          var drifts = isMobile ? 3 : 5;
          for (var dr = 0; dr < drifts; dr++) {
            var du = (dr + 0.5) / drifts;
            var omd = 1 - du;
            var dx = omd * omd * x1 + 2 * omd * du * mx + du * du * x2;
            var dy = omd * omd * topY + 2 * omd * du * cy + du * du * topY - (isMobile ? 4 : 6.8);
            var rx = (isMobile ? 8 : 14.5) + rng() * 6.5;
            var ry = (isMobile ? 2.6 : 4.0) + rng() * 1.5;
            var sg = sCtx.createLinearGradient(dx, dy - ry, dx, dy + ry);
            sg.addColorStop(0, "rgba(255,255,255,0.98)");
            sg.addColorStop(0.58, "rgba(224,242,254,0.88)");
            sg.addColorStop(1, "rgba(147,197,253,0.52)");
            sCtx.fillStyle = sg;
            sCtx.beginPath();
            sCtx.ellipse(dx, dy, rx, ry, (du - 0.5) * 0.28, 0, Math.PI * 2);
            sCtx.fill();
            applySnowGrainOverlay(sCtx, 0.64);
          }
        }

        // Layer 4: Woven metallic gold-edged satin ribbon spiraling over & under the arch
        sCtx.save();
        var ribGrad = sCtx.createLinearGradient(x1, topY, x2, cy);
        ribGrad.addColorStop(0, "#ca8a04");
        ribGrad.addColorStop(0.25, "#fef08a");
        ribGrad.addColorStop(0.5, "#eab308");
        ribGrad.addColorStop(0.75, "#fef9c3");
        ribGrad.addColorStop(1, "#b45309");
        sCtx.strokeStyle = ribGrad;
        sCtx.lineWidth = isMobile ? 1.8 : 2.6;
        sCtx.lineCap = "round";
        sCtx.beginPath();
        for (var g = 0; g <= 38; g++) {
          var gu = g / 38;
          var omgu = 1 - gu;
          var gx = omgu * omgu * x1 + 2 * omgu * gu * mx + gu * gu * x2;
          var gy = omgu * omgu * topY + 2 * omgu * gu * cy + gu * gu * topY + Math.sin(gu * Math.PI * 5) * (isMobile ? 3.2 : 5.2);
          if (g === 0) sCtx.moveTo(gx, gy);
          else sCtx.lineTo(gx, gy);
        }
        sCtx.stroke();
        sCtx.restore();

        // Miniature blown-glass ornaments tucked right into the evergreen swag
        if (!isSmall) {
          var miniOrns = isMobile ? 2 : 3;
          for (var mo = 0; mo < miniOrns; mo++) {
            var mou = (mo + 0.5) / miniOrns;
            var omm = 1 - mou;
            var mox = omm * omm * x1 + 2 * omm * mou * mx + mou * mou * x2;
            var moy = omm * omm * topY + 2 * omm * mou * cy + mou * mou * topY + (mo % 2 === 0 ? -1 : 3);
            var mor = isMobile ? 4.2 : 5.6;
            var mTone = (a + mo) % 3 === 0 ? "ruby" : (a + mo) % 3 === 1 ? "gold" : "ice";
            drawGlassBauble(sCtx, mox, moy, mor, mTone, true);
          }
        }

        // Twisted dark-green electrical cord + register C9 faceted vintage bulbs
        var perArch = isSmall ? 3 : isMobile ? 4 : 5;
        var prevBx = x1, prevBy = topY + 2;
        sCtx.strokeStyle = "rgba(8, 32, 22, 0.86)";
        sCtx.lineWidth = isMobile ? 1.15 : 1.5;

        for (var b = 0; b < perArch; b++) {
          var bt = (b + 0.5) / perArch;
          var omt = 1 - bt;
          var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
          var by = omt * omt * topY + 2 * omt * bt * cy + bt * bt * topY + (isMobile ? 3 : 5.5);

          sCtx.beginPath();
          sCtx.moveTo(prevBx, prevBy);
          sCtx.quadraticCurveTo((prevBx + bx) * 0.5, Math.max(prevBy, by) + (isMobile ? 5 : 8), bx, by);
          sCtx.stroke();
          prevBx = bx;
          prevBy = by;

          bulbs.push({
            x: bx,
            y: by,
            tone: GARLAND_TONES[(a * 3 + b) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.45 + rng() * 1.75,
            angle: 0,
            vel: 0,
            boost: 0,
            scale: isSmall ? 0.66 : isMobile ? 0.78 : 1.04
          });
        }
        sCtx.beginPath();
        sCtx.moveTo(prevBx, prevBy);
        sCtx.quadraticCurveTo((prevBx + x2) * 0.5, Math.max(prevBy, topY + 2) + (isMobile ? 4 : 7), x2, topY + 2);
        sCtx.stroke();
      }

      // Arch crest clusters: frosted pinecones + holly leaves + pleated crimson velvet bows
      for (var j = 1; j < arches; j++) {
        var jx = j * archW;
        var jy = topY + (isMobile ? 4 : 6);
        var sc = isMobile ? 0.74 : 1.04;
        drawLayeredPinecone(sCtx, jx - 8.5 * sc, jy + 6 * sc, 0.38, sc * 0.94);
        drawLayeredPinecone(sCtx, jx + 8.5 * sc, jy + 6 * sc, -0.38, sc * 0.94);
        drawPleatedVelvetBow(sCtx, jx, jy, sc);
      }
    };

    var buildWinterHeaderIcicles = function (sCtx, sw) {
      var rng = makeRng(20260115);
      icicleGlints = [];

      var shelfG = sCtx.createLinearGradient(0, 0, 0, 11);
      shelfG.addColorStop(0, "rgba(255, 255, 255, 0.98)");
      shelfG.addColorStop(0.55, "rgba(224, 242, 254, 0.88)");
      shelfG.addColorStop(1, "rgba(147, 197, 253, 0)");
      sCtx.fillStyle = shelfG;
      sCtx.fillRect(0, 0, sw, 11);

      var count = Math.max(12, Math.min(38, Math.floor(sw / 42)));
      for (var i = 0; i < count; i++) {
        var ix = ((i + 0.18 + rng() * 0.64) / count) * sw;
        var len = (i % 3 === 0 ? 18 : 9.5) + rng() * (sw < 640 ? 10 : 19);
        drawRingedIcicle(sCtx, ix, 2, len, (i % 3 === 0 ? 2.6 : 1.8) + rng() * 1.6, rng, icicleGlints);
      }
    };

    var drawRibbedVintageBulb = function (c, b, intensity, showFlare) {
      var pal = BULB_PAL[b.tone] || BULB_PAL.gold;
      var sc = b.scale;

      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.angle * (Math.PI / 180));
      c.scale(sc, sc);

      // Threaded metallic socket + golden collar
      var sockG = c.createLinearGradient(-3.8, 0, 3.8, 0);
      sockG.addColorStop(0, "#0f172a");
      sockG.addColorStop(0.38, "#64748b");
      sockG.addColorStop(0.7, "#334155");
      sockG.addColorStop(1, "#090d1a");
      c.fillStyle = sockG;
      c.fillRect(-3.5, 0.5, 7.0, 5.4);

      var brassG = c.createLinearGradient(-3.8, 5.5, 3.8, 5.5);
      brassG.addColorStop(0, "#b45309");
      brassG.addColorStop(0.45, "#fef08a");
      brassG.addColorStop(1, "#92400e");
      c.fillStyle = brassG;
      c.fillRect(-3.8, 5.4, 7.6, 1.8);

      // Fluted diamond-faceted C9 glass envelope
      var bodyG = c.createRadialGradient(-2.0, 14, 1.0, 0, 17, 13);
      bodyG.addColorStop(0, pal.core);
      bodyG.addColorStop(0.38, pal.mid);
      bodyG.addColorStop(0.84, pal.deep);
      bodyG.addColorStop(1, pal.dark);
      c.fillStyle = bodyG;

      c.beginPath();
      c.moveTo(-4.0, 7.2);
      c.bezierCurveTo(-7.6, 12.6, -6.6, 21.8, 0, 27.2);
      c.bezierCurveTo(6.6, 21.8, 7.6, 12.6, 4.0, 7.2);
      c.closePath();
      c.fill();

      // Subtle vertical glass flute ribs catching interior light
      c.strokeStyle = "rgba(255, 255, 255, 0.24)";
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(-2.1, 7.8); c.quadraticCurveTo(-4.0, 15.5, -0.4, 25.4);
      c.moveTo(2.1, 7.8);  c.quadraticCurveTo(4.0, 15.5, 0.4, 25.4);
      c.stroke();

      // Glowing coiled tungsten filament inside glass
      c.strokeStyle = "rgba(255, 255, 245, " + (0.76 + intensity * 0.24).toFixed(2) + ")";
      c.lineWidth = 1.15;
      c.beginPath();
      c.moveTo(-1.3, 9.2);
      c.lineTo(-1.1, 15.2);
      c.bezierCurveTo(-0.5, 19.6, 0.5, 19.6, 1.1, 15.2);
      c.lineTo(1.3, 9.2);
      c.stroke();

      // Crisp curved glass highlight crescent
      c.fillStyle = "rgba(255, 255, 255, 0.86)";
      c.beginPath();
      c.ellipse(-2.9, 13.8, 1.4, 3.8, 0.22, 0, Math.PI * 2);
      c.fill();

      // Dual-stage additive optical bloom + upward spruce bounce + subtle anamorphic flare
      c.globalCompositeOperation = "lighter";
      stampGlowSprite(c, b.tone, 0, 16, 21 + intensity * 19, 0.58 + intensity * 0.42);
      stampGlowSprite(c, b.tone, 0, -6, 21, 0.24 + intensity * 0.3);
      if (showFlare && intensity > 0.66) {
        stampFlareSprite(c, b.tone, 0, 16, 36 + intensity * 26, (intensity - 0.66) * 2.1);
      }

      c.restore();
    };

    var rebuildStatic = function () {
      if (!canvas || !container) return;
      var rect = container.getBoundingClientRect();
      if (!rect.width) return;
      dpr = getTargetDpr();
      w = Math.floor(rect.width);
      h = Math.floor(rect.height) || 98;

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

      if (activeSeason === "newyear") buildMasterpieceSpruceSwags(sCtx, w);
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
      var high = isHighActive();

      if (activeSeason === "newyear") {
        // Coupled spring-chain wave propagation + gentle ambient winter breeze
        if (!isStaticPass && high && bulbs.length > 0) {
          var breeze = Math.sin(t * 0.9) * 3.2 + Math.sin(t * 2.1) * 1.4;
          for (var k = 0; k < bulbs.length; k++) {
            var bk = bulbs[k];
            var neighborPull = 0;
            if (k > 0) neighborPull += (bulbs[k - 1].angle - bk.angle) * 16;
            if (k < bulbs.length - 1) neighborPull += (bulbs[k + 1].angle - bk.angle) * 16;
            bk.vel += (-104 * bk.angle - 3.9 * bk.vel + neighborPull + breeze * Math.cos(k * 0.6 + t * 0.5)) * dt;
          }
          for (var m = 0; m < bulbs.length; m++) {
            bulbs[m].angle += bulbs[m].vel * dt;
            bulbs[m].boost = Math.max(0, bulbs[m].boost - dt * 1.25);
          }
        } else if (isStaticPass) {
          for (var z = 0; z < bulbs.length; z++) {
            bulbs[z].angle = 0;
            bulbs[z].vel = 0;
            bulbs[z].boost = 0;
          }
        }

        for (var i = 0; i < bulbs.length; i++) {
          var b = bulbs[i];
          var breath = isStaticPass ? 0.58 : 0.34 + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(t * b.speed + b.phase), 2);
          drawRibbedVintageBulb(ctx, b, Math.min(1, breath + b.boost), high && !isStaticPass);
        }

        if (high && sparks.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          var alive = [];
          for (var s = 0; s < sparks.length; s++) {
            var sp = sparks[s];
            sp.x += sp.vx;
            sp.y += sp.vy;
            sp.vy += sp.grav;
            sp.life -= sp.decay;
            if (sp.life > 0.02 && sp.y < h + 10) {
              drawStarGlint(ctx, sp.x, sp.y, sp.r * sp.life, "rgba(" + sp.rgb + "," + sp.life.toFixed(3) + ")", sp.rays);
              alive.push(sp);
            }
          }
          sparks = alive;
          ctx.restore();
        }
      } else if (activeSeason === "winter" && high && icicleGlints.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var sweep = (t * 0.18) % 1;
        var sweepX = sweep < 0.48 ? (sweep / 0.48) * (w + 140) - 70 : -999;
        for (var g = 0; g < icicleGlints.length; g++) {
          var ig = icicleGlints[g];
          var amt = 0;
          if (sweepX > -60) {
            var sd = Math.abs(ig.x - sweepX);
            if (sd < 65) amt = Math.max(amt, (1 - sd / 65) * 0.78);
          }
          if (hoverX > -100) {
            var dx = ig.x - hoverX, dy = ig.y - hoverY, d2 = dx * dx + dy * dy;
            if (d2 < 24000) amt = Math.max(amt, (1 - Math.sqrt(d2) / 155) * 0.96);
          }
          if (amt > 0.08) {
            drawStarGlint(ctx, ig.x, ig.y, ig.r * (0.9 + amt * 1.3), "rgba(240,249,255," + amt.toFixed(3) + ")", 8);
          }
        }
        ctx.restore();
      }
    };

    var isSwinging = function () {
      if (!isHighActive()) return false;
      if (sparks.length > 0 || hoverX > -100) return true;
      for (var i = 0; i < bulbs.length; i++) {
        if (Math.abs(bulbs[i].angle) > 0.35 || Math.abs(bulbs[i].vel) > 0.8 || bulbs[i].boost > 0.02) {
          return true;
        }
      }
      return false;
    };

    var loop = function (now) {
      if (!container || !isAnimActive() || doc.hidden) {
        loopTask.stop();
        return;
      }
      if (activeSeason !== "newyear" && activeSeason !== "winter") {
        loopTask.stop();
        return;
      }
      renderFrame(now, false);
    };

    var loopTask = registerLoopTask(loop, function () {
      if (!isHighActive()) return 50;
      return isSwinging() ? 0 : 34;
    });

    var wake = function () {
      if (container && isAnimActive() && !doc.hidden && (activeSeason === "newyear" || (activeSeason === "winter" && isHighActive()))) {
        lastTs = performance.now();
        loopTask.start();
      }
    };

    var impulseBulb = function (idx, vel, boostVal, emitSparks) {
      if (idx < 0 || idx >= bulbs.length) return;
      var b = bulbs[idx];
      b.vel = Math.max(-340, Math.min(340, b.vel + vel));
      b.boost = Math.max(b.boost, boostVal);

      if (emitSparks) {
        var pal = BULB_PAL[b.tone] || BULB_PAL.gold;
        for (var k = 0; k < 10; k++) {
          var isFrost = k >= 6;
          sparks.push({
            x: b.x + (-10 + Math.random() * 20),
            y: b.y + (isFrost ? 2 : 16),
            vx: -1.1 + Math.random() * 2.2,
            vy: isFrost ? 0.35 + Math.random() * 1.1 : -0.45 + Math.random() * 1.5,
            grav: isFrost ? 0.032 : 0.045,
            r: isFrost ? 2.0 + Math.random() * 1.6 : 2.8 + Math.random() * 2.6,
            rays: isFrost ? 4 : 8,
            life: 0.98,
            decay: 0.018 + Math.random() * 0.014,
            rgb: isFrost ? "232,248,255" : (k % 2 === 0 ? "255,255,255" : pal.rgb)
          });
        }
        if (sparks.length > 90) sparks = sparks.slice(sparks.length - 90);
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
        if (relY < -16 || relY > rect.height + 12) {
          hoverX = -999;
          hoverY = -999;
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
        var mag = Math.min(250, Math.max(95, Math.abs(dx) * 10));

        for (var i = 0; i < bulbs.length; i++) {
          var b = bulbs[i];
          var bdx = relX - b.x, bdy = relY - (b.y + 15);
          if (bdx * bdx + bdy * bdy < 680 && b.boost < 0.62) {
            impulseBulb(i, -dir * mag, 1, true);
            impulseBulb(i - 1, -dir * mag * 0.42, 0.56, false);
            impulseBulb(i + 1, -dir * mag * 0.42, 0.56, false);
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
        if ((activeSeason === "newyear" || activeSeason === "winter") && canRenderStatic()) mount();
        else unmount();
      },
      resize: function () {
        if (container) { rebuildStatic(); wake(); }
      }
    };
  }

  /* ========================================================================
     6. Footer 2.5D Isometric Holiday Gifts Scene (.site-footer)
        Back snowbank -> Stamped Spruce Boughs + Glass Bauble -> Luxury 2.5D
        Textured Gift Boxes with Gold Tags & Multi-Loop Bows -> Draped Fairy
        Wire -> Foreground Fluffy Snowbank -> Live Warm Glows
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

    var staticBuf = null;
    var w = 0, h = 0, dpr = 1, isVisible = true;
    var fairyLights = [];

    var drawIsometricGift = function (c, x, baseY, bw, bh, depth, sideDir, style, tilt) {
      c.save();
      c.translate(x, baseY);
      c.rotate(tilt);

      var sX = sideDir * depth;
      var sY = -depth * 0.44;

      // Ground contact shadow
      c.fillStyle = "rgba(2, 10, 28, 0.48)";
      c.beginPath();
      c.ellipse(sX * 0.36, 2.6, bw * 0.64 + depth * 0.42, 5.2, 0, 0, Math.PI * 2);
      c.fill();

      // Shaded 2.5D side wall
      var fxEdge = sideDir > 0 ? bw * 0.5 : -bw * 0.5;
      c.fillStyle = style.side;
      c.beginPath();
      c.moveTo(fxEdge, 0);
      c.lineTo(fxEdge + sX, sY);
      c.lineTo(fxEdge + sX, -bh + sY);
      c.lineTo(fxEdge, -bh);
      c.closePath();
      c.fill();

      // Front wrapped body
      var bG = c.createLinearGradient(-bw * 0.5, -bh, bw * 0.5, 0);
      bG.addColorStop(0, style.frontHi);
      bG.addColorStop(0.54, style.front);
      bG.addColorStop(1, style.frontDark);
      c.fillStyle = bG;
      c.fillRect(-bw * 0.5, -bh, bw, bh);

      // Luxury embossed wrap textures
      c.save();
      c.beginPath();
      c.rect(-bw * 0.5, -bh, bw, bh);
      c.clip();
      if (style.pattern === "stripes") {
        c.strokeStyle = "rgba(255, 255, 255, 0.16)";
        c.lineWidth = Math.max(2, bw * 0.085);
        for (var st = -bw; st < bw; st += bw * 0.26) {
          c.beginPath();
          c.moveTo(st, -bh - 4);
          c.lineTo(st + bh * 0.72, 4);
          c.stroke();
        }
      } else if (style.pattern === "stars") {
        for (var sy = -bh * 0.8; sy < -4; sy += bh * 0.34) {
          for (var sx = -bw * 0.34; sx <= bw * 0.34; sx += bw * 0.34) {
            drawStarGlint(c, sx, sy, Math.max(2.3, bw * 0.078), "rgba(254, 240, 138, 0.46)", 4);
          }
        }
      } else if (style.pattern === "diamond") {
        c.strokeStyle = "rgba(254, 240, 138, 0.18)";
        c.lineWidth = 0.9;
        var sp = Math.max(7, bw * 0.24);
        for (var dx = -bw; dx < bw; dx += sp) {
          c.beginPath();
          c.moveTo(dx, -bh); c.lineTo(dx + bh * 0.7, 0);
          c.moveTo(dx + bh * 0.7, -bh); c.lineTo(dx, 0);
          c.stroke();
        }
      } else {
        c.fillStyle = "rgba(255, 255, 255, 0.15)";
        c.fillRect(-bw * 0.42, -bh, bw * 0.24, bh);
      }
      c.restore();

      // Satin metallic ribbons on front & side
      var rw = Math.max(4.6, bw * 0.175);
      var rG = c.createLinearGradient(-rw * 0.5, 0, rw * 0.5, 0);
      rG.addColorStop(0, style.rib);
      rG.addColorStop(0.42, style.ribHi);
      rG.addColorStop(1, style.rib);
      c.fillStyle = rG;
      c.fillRect(-rw * 0.5, -bh, rw, bh);
      c.fillRect(-bw * 0.5, -bh * 0.5 - rw * 0.4, bw, rw * 0.8);

      c.fillStyle = style.ribDark;
      c.beginPath();
      c.moveTo(fxEdge, -bh * 0.5 - rw * 0.4);
      c.lineTo(fxEdge + sX, -bh * 0.5 - rw * 0.4 + sY);
      c.lineTo(fxEdge + sX, -bh * 0.5 + rw * 0.4 + sY);
      c.lineTo(fxEdge, -bh * 0.5 + rw * 0.4);
      c.closePath();
      c.fill();

      // Overhanging 2.5D lid + crisp shadow beneath lid
      var lidH = Math.max(6.8, bh * 0.24);
      var lidW = bw + 4.8;
      var lidEdge = sideDir > 0 ? lidW * 0.5 : -lidW * 0.5;

      c.fillStyle = "rgba(2, 8, 22, 0.38)";
      c.fillRect(-bw * 0.5, -bh + lidH - 1, bw, 3.4);

      c.fillStyle = style.top;
      c.beginPath();
      c.moveTo(-lidW * 0.5, -bh - 1);
      c.lineTo(lidW * 0.5, -bh - 1);
      c.lineTo(lidW * 0.5 + sX, -bh - 1 + sY);
      c.lineTo(-lidW * 0.5 + sX, -bh - 1 + sY);
      c.closePath();
      c.fill();

      c.fillStyle = style.side;
      c.beginPath();
      c.moveTo(lidEdge, -bh - 1);
      c.lineTo(lidEdge + sX, -bh - 1 + sY);
      c.lineTo(lidEdge + sX, -bh - 1 + lidH + sY);
      c.lineTo(lidEdge, -bh - 1 + lidH);
      c.closePath();
      c.fill();

      c.fillStyle = bG;
      c.fillRect(-lidW * 0.5, -bh - 1, lidW, lidH);
      c.fillStyle = "rgba(255, 255, 255, 0.28)";
      c.fillRect(-lidW * 0.5, -bh - 1, lidW, 1.8);

      c.fillStyle = style.ribHi;
      c.beginPath();
      c.moveTo(-rw * 0.5, -bh - 1);
      c.lineTo(rw * 0.5, -bh - 1);
      c.lineTo(rw * 0.5 + sX, -bh - 1 + sY);
      c.lineTo(-rw * 0.5 + sX, -bh - 1 + sY);
      c.closePath();
      c.fill();
      c.fillStyle = rG;
      c.fillRect(-rw * 0.5, -bh - 1, rw, lidH);

      // Small golden gift tag dangling from ribbon on larger boxes
      if (bw >= 34) {
        c.save();
        c.translate(rw * 0.45, -bh + lidH * 0.65);
        c.rotate(0.24 * sideDir);
        c.fillStyle = "#fef9c3";
        c.strokeStyle = "#d97706";
        c.lineWidth = 0.7;
        c.beginPath();
        c.roundRect ? c.roundRect(0, 0, 7.5, 5.2, 1.2) : c.rect(0, 0, 7.5, 5.2);
        c.fill();
        c.stroke();
        c.restore();
      }

      // Sculpted 4-loop satin bow + curling ribbon tails
      var bowX = sX * 0.42;
      var bowY = -bh - 1 + sY * 0.42;
      var bowR = Math.max(6.2, bw * 0.24);

      c.strokeStyle = style.rib;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(bowX - 2, bowY); c.quadraticCurveTo(bowX - bowR, bowY + 2, bowX - bowR * 1.2, bowY + 7.5);
      c.moveTo(bowX + 2, bowY); c.quadraticCurveTo(bowX + bowR, bowY + 2, bowX + bowR * 1.2, bowY + 7.5);
      c.stroke();

      c.strokeStyle = style.ribHi;
      c.fillStyle = style.rib;
      c.lineWidth = 1.3;
      c.beginPath();
      c.ellipse(bowX - bowR * 0.74, bowY - bowR * 0.44, bowR * 0.84, bowR * 0.46, -0.44, 0, Math.PI * 2);
      c.ellipse(bowX + bowR * 0.74, bowY - bowR * 0.44, bowR * 0.84, bowR * 0.46, 0.44, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = style.ribHi;
      c.beginPath();
      c.ellipse(bowX - bowR * 0.42, bowY - bowR * 0.64, bowR * 0.48, bowR * 0.28, -0.25, 0, Math.PI * 2);
      c.ellipse(bowX + bowR * 0.42, bowY - bowR * 0.64, bowR * 0.48, bowR * 0.28, 0.25, 0, Math.PI * 2);
      c.fill();

      c.beginPath();
      c.arc(bowX, bowY - 2, Math.max(2.8, rw * 0.45), 0, Math.PI * 2);
      c.fill();
      c.restore();
    };

    var drawSnowBankLayer = function (c, bw, bh, heightPx, phase, alphaTop, alphaBot, withGrain) {
      var sG = c.createLinearGradient(0, bh - heightPx, 0, bh);
      sG.addColorStop(0, "rgba(248, 252, 255, " + alphaTop + ")");
      sG.addColorStop(0.55, "rgba(186, 230, 253, " + ((alphaTop + alphaBot) * 0.5).toFixed(2) + ")");
      sG.addColorStop(1, "rgba(147, 197, 253, " + alphaBot + ")");
      c.fillStyle = sG;
      c.beginPath();
      c.moveTo(0, bh + 2);
      for (var sx = 0; sx <= bw + 20; sx += 20) {
        var sy = bh - heightPx * (0.48 + 0.32 * Math.sin(sx * 0.014 + phase) + 0.2 * Math.cos(sx * 0.036 + phase));
        c.lineTo(Math.min(bw, sx), sy);
      }
      c.lineTo(bw, bh + 2);
      c.closePath();
      c.fill();
      if (withGrain) applySnowGrainOverlay(c, 0.68);
    };

    var paintStaticAndLights = function (t, isStaticPass) {
      if (!staticBuf || !w || !h) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(staticBuf, 0, 0, w, h);

      if (fairyLights.length > 0 && activeSeason === "newyear") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var high = isHighActive();
        for (var i = 0; i < fairyLights.length; i++) {
          var fl = fairyLights[i];
          var pulse = isStaticPass ? 0.64 : 0.38 + 0.62 * Math.pow(0.5 + 0.5 * Math.sin(t * fl.speed + fl.phase), 2);
          stampGlowSprite(ctx, fl.tone, fl.x, fl.y, fl.r * (2.8 + pulse * 2.6), 0.54 + pulse * 0.44);
          if (high && !isStaticPass && pulse > 0.82) {
            stampFlareSprite(ctx, fl.tone, fl.x, fl.y, fl.r * 9, (pulse - 0.82) * 2.8);
          }
        }
        ctx.restore();
      }
    };

    var renderStatic = function () {
      if (!canRenderStatic() || (activeSeason !== "newyear" && activeSeason !== "winter")) {
        canvas.classList.remove("is-ready");
        fairyLights = [];
        return;
      }

      var rect = footer.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = getTargetDpr();
      w = Math.floor(rect.width);
      h = Math.floor(rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      staticBuf = doc.createElement("canvas");
      staticBuf.width = canvas.width;
      staticBuf.height = canvas.height;
      var sCtx = staticBuf.getContext("2d");
      if (!sCtx) return;
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var rng = makeRng(20261231);
      fairyLights = [];

      // Layer 1: Soft background snowbank
      var backSnowH = w < 640 ? 20 : 28;
      drawSnowBankLayer(sCtx, w, h, backSnowH, 0.4, 0.54, 0.28, false);

      if (activeSeason === "newyear") {
        var baseY = h - (w < 640 ? 10 : 12);
        var sc = w < 480 ? 0.66 : w < 768 ? 0.78 : w < 1080 ? 0.9 : 1.04;

        var rubyStyle = {
          frontHi: "#e11d48", front: "#be123c", frontDark: "#881337",
          side: "#680c27", top: "#f43f5e", rib: "#eab308", ribHi: "#fef08a", ribDark: "#a16207", pattern: "stars"
        };
        var sapphireStyle = {
          frontHi: "#3b82f6", front: "#1d4ed8", frontDark: "#1e3a8a",
          side: "#152864", top: "#60a5fa", rib: "#cbd5e1", ribHi: "#ffffff", ribDark: "#64748b", pattern: "stripes"
        };
        var emeraldStyle = {
          frontHi: "#10b981", front: "#047857", frontDark: "#064e3b",
          side: "#04382a", top: "#34d399", rib: "#f59e0b", ribHi: "#fef08a", ribDark: "#b45309", pattern: "diamond"
        };
        var goldStyle = {
          frontHi: "#fbbf24", front: "#d97706", frontDark: "#92400e",
          side: "#78350f", top: "#fde047", rib: "#be123c", ribHi: "#fda4af", ribDark: "#881337", pattern: "stripes"
        };

        // Botanical spruce boughs framing gift piles on desktop/tablet
        if (w >= 640) {
          drawStampedPineBough(sCtx, 8, baseY - 3, 138 * sc, baseY - 18 * sc, 5.8 * sc, rng, 0.52);
          drawStampedPineBough(sCtx, w - 8, baseY - 3, w - 138 * sc, baseY - 18 * sc, 5.8 * sc, rng, 0.52);
        }

        // Left 2.5D gift cluster + glass ornament nestled in snow
        drawIsometricGift(sCtx, 40 * sc + 16, baseY, 46 * sc, 38 * sc, 12 * sc, 1, rubyStyle, -0.03);
        drawIsometricGift(sCtx, 84 * sc + 18, baseY + 2, 34 * sc, 28 * sc, 9.5 * sc, 1, sapphireStyle, 0.04);
        if (w >= 960) {
          drawIsometricGift(sCtx, 124 * sc + 20, baseY + 3, 28 * sc, 24 * sc, 8.5 * sc, 1, emeraldStyle, -0.025);
          drawGlassBauble(sCtx, 152 * sc + 18, baseY - 5 * sc, 6.5 * sc, "gold", true);
        }

        // Right 2.5D gift cluster + glass ornament nestled in snow
        drawIsometricGift(sCtx, w - (40 * sc + 16), baseY, 44 * sc, 40 * sc, 12 * sc, -1, emeraldStyle, 0.03);
        drawIsometricGift(sCtx, w - (86 * sc + 18), baseY + 2, 35 * sc, 27 * sc, 9.5 * sc, -1, goldStyle, -0.04);
        if (w >= 960) {
          drawIsometricGift(sCtx, w - (126 * sc + 20), baseY + 3, 29 * sc, 30 * sc, 8.5 * sc, -1, rubyStyle, 0.025);
          drawGlassBauble(sCtx, w - (154 * sc + 18), baseY - 5 * sc, 6.5 * sc, "ruby", true);
        }

        // Subtle warm fairy-light wire draped around gift piles
        var lCount = w < 640 ? 6 : 14;
        for (var k = 0; k < lCount; k++) {
          var isRight = k % 2 === 1;
          var gx = isRight ? w - (18 + rng() * 138 * sc) : 18 + rng() * 138 * sc;
          var gy = baseY - (10 + rng() * 48 * sc);
          fairyLights.push({
            x: gx,
            y: gy,
            tone: k % 3 === 0 ? "gold" : k % 3 === 1 ? "pearl" : "ice",
            r: (w < 640 ? 2.5 : 3.2) + rng() * 1.4,
            phase: rng() * 6.28,
            speed: 1.4 + rng() * 1.6
          });
        }
      }

      // Layer 3: Foreground crystalline fluffy snow ridge tucking bottom edges of gifts
      var frontSnowH = w < 640 ? 13 : 18;
      drawSnowBankLayer(sCtx, w, h, frontSnowH, 2.3, 0.96, 0.72, true);

      paintStaticAndLights(0, true);
      canvas.classList.add("is-ready");
    };

    var stepFooter = function (ts) {
      if (!isAnimActive() || !isVisible || doc.hidden || activeSeason !== "newyear" || fairyLights.length === 0) {
        loopTask.stop();
        return;
      }
      paintStaticAndLights(ts * 0.001, false);
    };

    var loopTask = registerLoopTask(stepFooter, function () {
      return isHighActive() ? 42 : 64;
    });

    var wake = function () {
      if (isAnimActive() && isVisible && !doc.hidden && activeSeason === "newyear" && fairyLights.length > 0) {
        loopTask.start();
      } else {
        loopTask.stop();
      }
    };

    if ("IntersectionObserver" in win) {
      new win.IntersectionObserver(function (entries) {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        if (isVisible) wake();
        else loopTask.stop();
      }, { threshold: 0.01 }).observe(footer);
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) loopTask.stop();
      else wake();
    });

    return {
      sync: function () {
        loopTask.stop();
        renderStatic();
        wake();
      },
      resize: function () {
        loopTask.stop();
        renderStatic();
        wake();
      }
    };
  }

  /* ========================================================================
     7. Cinema Hero Atmosphere:
        - 6 Detailed Snow/Crystal/Bokeh Sprites with 3D Tumble Flutter
        - Interactive Cursor Vortex Wake + Multi-Octave Gusting Wind
        - 3D Botanical Spruce Trees + Subtle Festive Twilight Shimmer
        - Balanced Mobile Mode: Smooth 24fps Single-Plane Snowfall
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
      if (w < 820 || !isHighActive()) return;
      if (activeSeason === "newyear" || activeSeason === "winter") {
        var deco = activeSeason === "newyear";
        var mainH = Math.min(h * 0.9, 515);
        var mainW = mainH * 0.7;
        var mainTree = createTreeModel(mainW, mainH, deco, 901);
        if (mainTree) heroTrees.push({ tree: mainTree, x: w - mainW * 0.72, y: h - mainH + 2, alpha: deco ? 0.95 : 0.74 });
        if (w >= 1180) {
          var sideH = mainH * 0.68, sideW = sideH * 0.7;
          var sideTree = createTreeModel(sideW, sideH, deco, 412);
          if (sideTree) heroTrees.push({ tree: sideTree, x: -sideW * 0.34, y: h - sideH + 2, alpha: deco ? 0.66 : 0.46 });
        }
      }
    };

    var resize = function () {
      var rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = getTargetDpr();
      w = Math.floor(rect.width);
      h = Math.floor(rect.height);
      backCanvas.width = Math.floor(w * dpr);
      backCanvas.height = Math.floor(h * dpr);
      bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (isHighActive()) {
        frontCanvas.width = Math.floor(w * dpr);
        frontCanvas.height = Math.floor(h * dpr);
        fCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      rebuildHeroTrees();
    };

    var seedParticles = function () {
      backParticles = [];
      frontParticles = [];
      var high = isHighActive();
      seededKey = activeSeason + ":" + activeTime + ":" + (high ? "H" : "B");
      var bw = w || 1280, bh = h || 680;
      var denseMul = high ? (bw < 768 ? 0.65 : 1) : 0.34;

      if (activeSeason === "winter" || activeSeason === "newyear") {
        var bCount = Math.max(20, Math.round(84 * denseMul));
        for (var i = 0; i < bCount; i++) {
          var stratum = i < bCount * 0.34 ? 0 : i < bCount * 0.68 ? 1 : 2;
          var spIdx = stratum === 0 ? 4 : stratum === 1 ? (i % 2 === 0 ? 3 : 1) : (i % 3 === 0 ? 0 : i % 3 === 1 ? 2 : 1);
          backParticles.push({
            kind: "flake",
            sprite: spIdx,
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: stratum === 0 ? 5.5 + Math.random() * 5 : stratum === 1 ? 10.5 + Math.random() * 6 : 15 + Math.random() * 10,
            vy: stratum === 0 ? 0.38 + Math.random() * 0.28 : stratum === 1 ? 0.66 + Math.random() * 0.44 : 0.92 + Math.random() * 0.56,
            vx: -0.18 + Math.random() * 0.42,
            depth: stratum === 0 ? 0.45 : stratum === 1 ? 0.85 : 1.28,
            rot: Math.random() * 6.28,
            vrot: -0.02 + Math.random() * 0.04,
            tumble: Math.random() * 6.28,
            vtumble: 0.014 + Math.random() * 0.026,
            phase: Math.random() * 6.28,
            sway: stratum === 0 ? 0.26 : stratum === 1 ? 0.52 : 0.76,
            alpha: stratum === 0 ? 0.52 + Math.random() * 0.28 : stratum === 1 ? 0.72 + Math.random() * 0.22 : 0.84 + Math.random() * 0.16
          });
        }
        if (high) {
          var fCount = Math.round(16 * denseMul);
          for (var f = 0; f < fCount; f++) {
            var isBokeh = f % 2 === 0;
            frontParticles.push({
              kind: "flake",
              sprite: isBokeh ? 5 : (f % 4 === 1 ? 0 : 2),
              x: Math.random() * bw,
              y: Math.random() * bh,
              size: isBokeh ? 24 + Math.random() * 18 : 17 + Math.random() * 9,
              vy: 1.05 + Math.random() * 0.72,
              vx: -0.15 + Math.random() * 0.55,
              depth: 1.68,
              rot: Math.random() * 6.28,
              vrot: -0.022 + Math.random() * 0.044,
              tumble: Math.random() * 6.28,
              vtumble: 0.018 + Math.random() * 0.024,
              phase: Math.random() * 6.28,
              sway: 0.88,
              alpha: isBokeh ? 0.34 + Math.random() * 0.22 : 0.56 + Math.random() * 0.24
            });
          }
        }
        if (activeSeason === "newyear") {
          var spCount = high ? Math.round(24 * denseMul) : 8;
          for (var s = 0; s < spCount; s++) {
            backParticles.push({
              kind: "spark", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.4 + Math.random() * 2.8, vy: -0.24 - Math.random() * 0.34,
              vx: -0.15 + Math.random() * 0.3, phase: Math.random() * 6.28, alpha: 0.55 + Math.random() * 0.42
            });
          }
        }
      } else if (activeSeason === "spring") {
        var pCount = Math.max(12, Math.round(36 * denseMul));
        for (var p = 0; p < pCount; p++) {
          (high && p >= pCount * 0.75 ? frontParticles : backParticles).push({
            kind: "petal", x: Math.random() * bw, y: Math.random() * bh,
            size: 5.5 + Math.random() * 4.5,
            vx: 0.42 + Math.random() * 0.62, vy: 0.3 + Math.random() * 0.45,
            rot: Math.random() * 6.28, vrot: -0.025 + Math.random() * 0.05,
            flip: Math.random() * 6.28, vflip: 0.022 + Math.random() * 0.035,
            phase: Math.random() * 6.28, alpha: 0.66 + Math.random() * 0.28,
            rgb: SPRING_RGB[p % SPRING_RGB.length]
          });
        }
      } else if (activeSeason === "summer") {
        if (activeTime === "evening") {
          var ffCount = Math.max(10, Math.round(30 * denseMul));
          for (var ff = 0; ff < ffCount; ff++) {
            (high && ff >= ffCount * 0.72 ? frontParticles : backParticles).push({
              kind: "firefly", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.2 + Math.random() * 2.4, angle: Math.random() * 6.28,
              speed: 0.24 + Math.random() * 0.34, turn: -0.02 + Math.random() * 0.04,
              phase: Math.random() * 6.28, pulseSpeed: 1.5 + Math.random() * 1.9
            });
          }
        } else {
          var mCount = Math.max(12, Math.round(34 * denseMul));
          for (var m = 0; m < mCount; m++) {
            (high && m >= mCount * 0.74 ? frontParticles : backParticles).push({
              kind: "fluff", x: Math.random() * bw, y: Math.random() * bh,
              r: 2 + Math.random() * 2.8, vx: 0.26 + Math.random() * 0.4, vy: -0.06 - Math.random() * 0.14,
              phase: Math.random() * 6.28, alpha: 0.38 + Math.random() * 0.36, warm: m % 2 === 0
            });
          }
        }
      } else {
        var aCount = Math.max(12, Math.round(34 * denseMul));
        for (var a = 0; a < aCount; a++) {
          (high && a >= aCount * 0.74 ? frontParticles : backParticles).push({
            kind: "leaf", x: Math.random() * bw, y: Math.random() * bh,
            size: 7.5 + Math.random() * 6,
            vx: 0.34 + Math.random() * 0.58, vy: 0.5 + Math.random() * 0.62,
            rot: Math.random() * 6.28, vrot: -0.02 + Math.random() * 0.04,
            flip: Math.random() * 6.28, vflip: 0.025 + Math.random() * 0.032,
            phase: Math.random() * 6.28, alpha: 0.72 + Math.random() * 0.24,
            rgb: AUTUMN_RGB[a % AUTUMN_RGB.length], maple: a % 2 === 0
          });
        }
      }
    };

    var updateAndDrawList = function (ctx, list, t, gust, speedScale, allowVortex) {
      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.kind === "flake") {
          p.x += (p.vx + Math.sin(t * 1.2 + p.phase) * p.sway + (windX * 1.65 + gust) * p.depth) * speedScale;
          p.y += (p.vy + windY * 0.28 * p.depth) * speedScale;
          p.rot += (p.vrot + gust * 0.008) * speedScale;
          p.tumble += p.vtumble * speedScale;

          // Subtle cursor air-vortex parting snowflakes naturally around pointer
          if (allowVortex && cursorX > 0 && p.sprite !== 5) {
            var fdx = p.x - cursorX, fdy = p.y - cursorY, fd2 = fdx * fdx + fdy * fdy;
            if (fd2 < 14400 && fd2 > 4) {
              var fd = Math.sqrt(fd2);
              var push = (1 - fd / 120) * 1.15 * p.depth;
              p.x += (fdx / fd) * push - (fdy / fd) * push * 0.35;
              p.y += (fdy / fd) * push + (fdx / fd) * push * 0.25;
              p.rot += 0.035;
            }
          }

          if (p.y > h + 30) { p.y = -26; p.x = Math.random() * w; }
          if (p.x > w + 32) p.x = -28;
          if (p.x < -32) p.x = w + 28;
          var sp = snowSprites[p.sprite] || snowSprites[0];
          if (sp) {
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            if (p.sprite < 4) {
              var sy = 0.58 + 0.42 * Math.abs(Math.cos(p.tumble));
              ctx.scale(1, sy);
            }
            ctx.drawImage(sp, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
            ctx.restore();
          }
        } else if (p.kind === "spark") {
          p.x += (p.vx + windX * 0.7) * speedScale;
          p.y += (p.vy + Math.sin(t * 2 + p.phase) * 0.16) * speedScale;
          if (p.y < -14) { p.y = h + 12; p.x = Math.random() * w; }
          if (p.x > w + 14) p.x = -12;
          if (p.x < -14) p.x = w + 12;
          var tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.6 + p.phase), 2);
          drawStarGlint(ctx, p.x, p.y, p.r * (0.7 + tw * 0.78), "rgba(254,240,138," + (p.alpha * tw).toFixed(3) + ")", 4);
        } else if (p.kind === "petal") {
          p.x += (p.vx + Math.sin(t * 1.4 + p.phase) * 0.5 + windX * 1.6 + gust * 0.6) * speedScale;
          p.y += (p.vy + Math.cos(t * 1.1 + p.phase) * 0.15) * speedScale;
          p.rot += p.vrot * speedScale;
          p.flip += p.vflip * speedScale;
          if (allowVortex && cursorX > 0) {
            var pdx = p.x - cursorX, pdy = p.y - cursorY, pd2 = pdx * pdx + pdy * pdy;
            if (pd2 < 10000 && pd2 > 1) {
              var push2 = (1 - pd2 / 10000) * 1.25;
              p.x += (pdx / Math.sqrt(pd2)) * push2;
              p.y += (pdy / Math.sqrt(pd2)) * push2;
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
          p.x += (p.vx + Math.sin(t * 1.2 + p.phase) * 0.25 + windX * 1.1) * speedScale;
          p.y += (p.vy + Math.cos(t * 0.9 + p.phase) * 0.2 + windY * 0.35) * speedScale;
          if (p.x > w + 14) p.x = -12;
          if (p.x < -14) p.x = w + 12;
          if (p.y < -14) p.y = h + 12;
          if (p.y > h + 14) p.y = -12;
          ctx.save();
          stampGlowSprite(ctx, p.warm ? "pearl" : "white", p.x, p.y, p.r * 2.4, p.alpha * (0.6 + 0.4 * Math.sin(t * 2.2 + p.phase)));
          ctx.restore();
        } else if (p.kind === "firefly") {
          p.angle += (p.turn + Math.sin(t * 0.9 + p.phase) * 0.025) * speedScale;
          p.x += (Math.cos(p.angle) * p.speed + windX * 0.4) * speedScale;
          p.y += (Math.sin(p.angle) * p.speed + windY * 0.3) * speedScale;
          if (p.x > w + 16) p.x = -14;
          if (p.x < -16) p.x = w + 14;
          if (p.y > h + 16) p.y = -14;
          if (p.y < -16) p.y = h + 14;
          var glow = Math.pow(0.5 + 0.5 * Math.sin(t * p.pulseSpeed + p.phase), 2);
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          stampGlowSprite(ctx, "gold", p.x, p.y, p.r * (2.6 + glow * 3.0), 0.24 + glow * 0.74);
          ctx.restore();
        } else if (p.kind === "leaf") {
          p.x += (p.vx + Math.sin(t * 1.5 + p.phase) * 0.85 + windX * 1.9 + gust * 0.8) * speedScale;
          p.y += (p.vy + Math.abs(Math.sin(t * 1.5 + p.phase)) * 0.2) * speedScale;
          p.rot += p.vrot * speedScale;
          p.flip += p.vflip * speedScale;
          if (allowVortex && cursorX > 0) {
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
      if (!isAnimActive() || !isVisible || doc.hidden) {
        loopTask.stop();
        return;
      }
      if (!w || !h) resize();
      var high = isHighActive();
      var wantKey = activeSeason + ":" + activeTime + ":" + (high ? "H" : "B");
      if (seededKey !== wantKey || backParticles.length === 0) {
        seedParticles();
        rebuildHeroTrees();
      }

      bCtx.clearRect(0, 0, w, h);
      if (high) fCtx.clearRect(0, 0, w, h);

      windX += (targetWindX - windX) * 0.045;
      windY += (targetWindY - windY) * 0.045;
      targetWindX *= 0.95;
      targetWindY *= 0.95;

      var t = ts * 0.001;
      var gust = Math.sin(t * 0.36) * 0.68 + Math.sin(t * 1.05) * 0.34;
      var speedScale = high ? 1 : 1.7;

      // Subtle atmospheric aurora/winter light ribbon along upper Hero on High tier
      if (high && (activeSeason === "newyear" || activeSeason === "winter")) {
        bCtx.save();
        bCtx.globalCompositeOperation = "lighter";
        var ax = w * (0.5 + 0.16 * Math.sin(t * 0.25));
        var ag = bCtx.createRadialGradient(ax, 12, 10, ax, 20, w * 0.48);
        if (activeSeason === "newyear") {
          ag.addColorStop(0, "rgba(254, 240, 138, 0.14)");
          ag.addColorStop(0.5, "rgba(125, 211, 252, 0.08)");
        } else {
          ag.addColorStop(0, "rgba(186, 230, 253, 0.16)");
          ag.addColorStop(0.5, "rgba(147, 197, 253, 0.07)");
        }
        ag.addColorStop(1, "rgba(15, 23, 42, 0)");
        bCtx.fillStyle = ag;
        bCtx.fillRect(0, 0, w, h * 0.45);
        bCtx.restore();
      }

      if (high) {
        for (var ti = 0; ti < heroTrees.length; ti++) {
          paintTreeLiveLights(bCtx, heroTrees[ti].tree, heroTrees[ti].x, heroTrees[ti].y, t, heroTrees[ti].alpha);
        }
      }
      updateAndDrawList(bCtx, backParticles, t, gust, speedScale, high);
      if (high) updateAndDrawList(fCtx, frontParticles, t, gust, 1, true);
    };

    var loopTask = registerLoopTask(drawFrame, function () {
      return isHighActive() ? 0 : 42;
    });

    var sync = function () {
      if (isAnimActive() && isVisible && !doc.hidden) {
        doc.documentElement.setAttribute("data-season-canvas", "active");
        resize();
        var wantKey = activeSeason + ":" + activeTime + ":" + (isHighActive() ? "H" : "B");
        if (seededKey !== wantKey) {
          seedParticles();
          rebuildHeroTrees();
        }
        loopTask.start();
      } else {
        doc.documentElement.removeAttribute("data-season-canvas");
        loopTask.stop();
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
     8. Preview Bar API & Staggered Non-Blocking Season Lifecycle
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
    if (footerCtrl) footerCtrl.sync();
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

    activeSeason = overrideSeason || detectCalendarSeason();
    activeTime = overrideTime || detectDayTime();
    doc.documentElement.setAttribute("data-season", activeSeason);
    doc.documentElement.setAttribute("data-season-time", activeTime);

    garlandCtrl = buildGarlandController();
    heroCtrl = buildHeroSeasonController();
    if (garlandCtrl) garlandCtrl.sync();
    if (heroCtrl) heroCtrl.sync();

    win.requestAnimationFrame(function () {
      initSurfaceControllers();
      for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
      win.requestAnimationFrame(function () {
        footerCtrl = buildFooterGiftsController();
        if (footerCtrl) footerCtrl.sync();
      });
    });

    if (query.hasParam) mountPreviewBar();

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
