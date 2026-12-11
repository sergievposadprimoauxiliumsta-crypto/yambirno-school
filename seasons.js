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
    gold:    { rgb: "253,224,71",  core: "#fffef2", mid: "#facc15", deep: "#b45309", dark: "#451a03" },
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

  var scrollGlintEnergy = 0;
  var scrollAnglePos = 0;
  var scrollSlipY = 0;
  var lastGlobalScrollY = win.scrollY || 0;
  var scrollGlintBound = false;

  var liveWeather = {
    temp: -4,
    wind: 3,
    code: 0,
    isSnow: false,
    isRain: false,
    ready: false
  };

  function getTempFrostBand(temp) {
    if (temp <= -12) return 3;
    if (temp <= -7) return 2;
    if (temp <= -4) return 1;
    if (temp >= 0) return -1;
    return 0;
  }

  function ingestWeatherPayload(payload) {
    if (!payload || typeof payload !== "object") return false;
    var nextTemp = typeof payload.temp === "number" && isFinite(payload.temp) ? payload.temp : liveWeather.temp;
    var nextWind = typeof payload.wind === "number" && isFinite(payload.wind)
      ? Math.max(0, Math.min(25, payload.wind))
      : liveWeather.wind;
    var prevFrostBand = getTempFrostBand(liveWeather.temp);
    var nextFrostBand = getTempFrostBand(nextTemp);
    var prevSnow = liveWeather.isSnow;
    var wasReady = liveWeather.ready;

    liveWeather.temp = nextTemp;
    liveWeather.wind = nextWind;
    liveWeather.code = Number(payload.code) || 0;
    liveWeather.isSnow = Boolean(payload.isSnow);
    liveWeather.isRain = Boolean(payload.isRain);
    liveWeather.ready = true;

    return !wasReady || prevFrostBand !== nextFrostBand || prevSnow !== liveWeather.isSnow;
  }

  function isDeepFrost() {
    return liveWeather.ready && liveWeather.temp <= -7;
  }

  function isExtremeFrost() {
    return liveWeather.ready && liveWeather.temp <= -12;
  }

  function isThawWeather() {
    return liveWeather.ready && liveWeather.temp >= 0;
  }

  // 0 = none / thaw, 1 = delicate frost dusting (<= -4°C), 2 = lush snowfall caps
  function getSnowCapLevel() {
    if (isThawWeather()) return 0;
    if (liveWeather.ready && liveWeather.isSnow) return 2;
    if ((activeSeason === "newyear" || activeSeason === "winter") && (!liveWeather.ready || liveWeather.temp <= -4)) {
      return 1;
    }
    return 0;
  }

  function isEveningScene() {
    return activeTime === "evening";
  }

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

    if (scrollGlintEnergy > 0.008) {
      scrollGlintEnergy *= 0.93;
    } else {
      scrollGlintEnergy = 0;
    }

    if (Math.abs(scrollSlipY) > 0.025) {
      scrollSlipY *= 0.89;
    } else {
      scrollSlipY = 0;
    }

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

  function bindGlobalScrollGlint() {
    if (scrollGlintBound) return;
    scrollGlintBound = true;
    win.addEventListener("scroll", function () {
      if (!isAnimActive() || doc.hidden) return;
      var curY = win.scrollY || doc.documentElement.scrollTop || 0;
      var dy = curY - lastGlobalScrollY;
      lastGlobalScrollY = curY;
      if (Math.abs(dy) < 1) return;

      scrollSlipY = Math.max(-18, Math.min(18, scrollSlipY + Math.max(-9, Math.min(9, dy * 0.28))));
      if (isHighActive()) {
        scrollGlintEnergy = Math.min(1, scrollGlintEnergy + Math.min(0.45, Math.abs(dy) * 0.012));
        scrollAnglePos = (scrollAnglePos + dy * 0.0018) % 1;
        if (scrollAnglePos < 0) scrollAnglePos += 1;
      }
    }, { passive: true });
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

  function detectDayTime(seasonName) {
    var h = getMoscowParts().hour;
    if (seasonName === "newyear" || seasonName === "winter") {
      return h >= 16 || h < 8 ? "evening" : "day";
    }
    var hero = doc.getElementById("hero-ambient");
    if (hero && hero.classList.contains("ambient-evening")) return "evening";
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
      var rr = k > 0 ? r * 0.48 : r;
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

  function drawPrismaticGlint(ctx, x, y, r, alpha) {
    if (alpha <= 0.06) return;
    var a = Math.min(1, alpha);
    if (a > 0.34) {
      var disp = Math.min(2.2, 0.8 + a * 1.3);
      drawStarGlint(ctx, x - disp, y + disp * 0.45, r * 0.88, "rgba(56,189,248," + (a * 0.46).toFixed(3) + ")", 4);
      drawStarGlint(ctx, x + disp, y - disp * 0.45, r * 0.82, "rgba(253,224,71," + (a * 0.44).toFixed(3) + ")", 4);
    }
    drawStarGlint(ctx, x, y, r, "rgba(244,251,255," + a.toFixed(3) + ")", 8);
  }

  function drawLunarHalo(ctx, x, y, r, alpha, t) {
    if (alpha <= 0.02) return;
    var pulse = 0.86 + 0.14 * Math.sin(t * 0.55);
    var a = alpha * pulse;
    var haloR = r * 4.35;

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    var glow = ctx.createRadialGradient(x, y, r * 0.25, x, y, haloR * 1.35);
    glow.addColorStop(0, "rgba(255, 252, 235, " + (a * 0.58).toFixed(3) + ")");
    glow.addColorStop(0.24, "rgba(224, 242, 254, " + (a * 0.24).toFixed(3) + ")");
    glow.addColorStop(0.68, "rgba(186, 230, 253, " + (a * 0.06).toFixed(3) + ")");
    glow.addColorStop(0.76, "rgba(224, 242, 254, " + (a * 0.22).toFixed(3) + ")");
    glow.addColorStop(0.84, "rgba(147, 197, 253, " + (a * 0.12).toFixed(3) + ")");
    glow.addColorStop(1, "rgba(147, 197, 253, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, haloR * 1.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(224, 242, 254, " + (a * 0.3).toFixed(3) + ")";
    ctx.lineWidth = Math.max(1.1, r * 0.12);
    ctx.beginPath();
    ctx.arc(x, y, haloR, 0, Math.PI * 2);
    ctx.stroke();

    if (isDeepFrost()) {
      var parhA = isExtremeFrost() ? a * 0.54 : a * 0.38;
      stampGlowSprite(ctx, "ice", x - haloR, y, r * 1.45, parhA);
      stampGlowSprite(ctx, "ice", x + haloR, y, r * 1.45, parhA);
    }

    ctx.translate(x, y);
    ctx.rotate(-0.34);
    ctx.fillStyle = "rgba(255, 252, 236, " + Math.min(1, a * 1.25).toFixed(3) + ")";
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.arc(0, 0, r, -Math.PI * 0.5, Math.PI * 0.5, false);
    ctx.quadraticCurveTo(r * 0.92, 0, 0, -r);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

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
    var rng = makeRng(20269977);

    for (var i = 0; i < 310; i++) {
      var x = rng() * 64;
      var y = rng() * 64;
      var roll = rng();
      if (roll < 0.5) {
        ctx.fillStyle = "rgba(255, 255, 255, " + (0.34 + rng() * 0.5).toFixed(2) + ")";
        ctx.fillRect(x, y, 1.3, 1.3);
      } else if (roll < 0.8) {
        ctx.fillStyle = "rgba(186, 230, 253, " + (0.16 + rng() * 0.24).toFixed(2) + ")";
        ctx.fillRect(x, y, 1.7, 1.15);
      } else {
        ctx.fillStyle = "rgba(125, 211, 252, " + (0.12 + rng() * 0.18).toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(x, y, 0.7 + rng() * 1.0, 0, Math.PI * 2);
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
      ctx.globalAlpha = alpha || 0.78;
      ctx.fillStyle = pat;
      ctx.fill();
      ctx.restore();
    } catch (_) {}
  }

  function getSpruceStamps() {
    if (bakedSpruceStamps) return bakedSpruceStamps;
    var stamps = [];
    var palettes = [
      { stem: "#181008", base: "#021810", mid: "#062e20", tip: "#0c4b34", frost: 0.04 },
      { stem: "#24160b", base: "#042519", mid: "#0b4d35", tip: "#166f4b", frost: 0.1 },
      { stem: "#331e0f", base: "#063625", mid: "#136544", tip: "#25915e", frost: 0.2 },
      { stem: "#3b2313", base: "#0a422e", mid: "#18764f", tip: "#46aa7b", frost: 0.52 }
    ];

    for (var s = 0; s < 8; s++) {
      var p = palettes[Math.floor(s / 2)];
      var variant = s % 2;
      var c = doc.createElement("canvas");
      c.width = 72;
      c.height = 52;
      var ctx = c.getContext("2d");
      if (!ctx) continue;
      var rng = makeRng(8201 + s * 1307);

      var curveY = variant === 0 ? 23.5 : 28.5;
      ctx.strokeStyle = p.stem;
      ctx.lineWidth = 2.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(4, 26);
      ctx.quadraticCurveTo(34, curveY, 62, 26);
      ctx.stroke();

      for (var layer = 0; layer < 2; layer++) {
        var nCount = layer === 0 ? 22 : 24;
        for (var n = 0; n < nCount; n++) {
          var u = (n + 0.35 + (rng() - 0.5) * 0.25) / nCount;
          u = Math.max(0.02, Math.min(0.96, u));
          var omu = 1 - u;
          var ox = omu * omu * 4 + 2 * omu * u * 34 + u * u * 62;
          var oy = omu * omu * 26 + 2 * omu * u * curveY + u * u * 26 + (rng() - 0.5) * 2.4;
          var side = n % 2 === 0 ? -1 : 1;
          var spread = (layer === 0 ? 0.58 : 0.42) + (1 - u * 0.45) * 0.48 + (rng() - 0.5) * 0.26;
          var ang = side * spread;
          var nl = (layer === 0 ? 11.5 : 15.5) * (1 - u * 0.36) * (0.78 + rng() * 0.42);

          var ex = ox + Math.cos(ang) * nl;
          var ey = oy + Math.sin(ang) * nl;
          var cx = ox + Math.cos(ang * 0.62) * nl * 0.56;
          var cy = oy + Math.sin(ang * 0.62) * nl * 0.56;

          var ng = ctx.createLinearGradient(ox, oy, ex, ey);
          ng.addColorStop(0, p.base);
          ng.addColorStop(0.55, layer === 0 ? p.base : p.mid);
          ng.addColorStop(1, layer === 0 ? p.mid : p.tip);
          ctx.strokeStyle = ng;
          ctx.lineWidth = (layer === 0 ? 1.85 : 1.35) - u * 0.3;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();

          if (layer === 1 && rng() < p.frost) {
            ctx.strokeStyle = "rgba(235, 248, 255, 0.82)";
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(ox + (ex - ox) * 0.64, oy + (ey - oy) * 0.64);
            ctx.lineTo(ex, ey);
            ctx.stroke();
          }
        }
      }

      for (var t = -3; t <= 3; t++) {
        var ta = t * 0.19 + (rng() - 0.5) * 0.08;
        var tl = 8.5 + rng() * 4.5 - Math.abs(t) * 0.7;
        ctx.strokeStyle = rng() < p.frost ? "rgba(236, 248, 255, 0.84)" : p.tip;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(60, 26);
        ctx.lineTo(60 + Math.cos(ta) * tl, 26 + Math.sin(ta) * tl);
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
      var g = ctx.createRadialGradient(36, 36, 0.8, 36, 36, 35);
      g.addColorStop(0, "rgba(255,255,255,0.96)");
      g.addColorStop(0.14, "rgba(" + rgb + ",0.86)");
      g.addColorStop(0.38, "rgba(" + rgb + ",0.32)");
      g.addColorStop(0.7, "rgba(" + rgb + ",0.08)");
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

      var hg = ctx.createLinearGradient(0, 14, 96, 14);
      hg.addColorStop(0, "rgba(" + rgb + ",0)");
      hg.addColorStop(0.34, "rgba(" + rgb + ",0.22)");
      hg.addColorStop(0.5, "rgba(255,255,255,0.94)");
      hg.addColorStop(0.66, "rgba(" + rgb + ",0.22)");
      hg.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(48, 14, 46, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();

      var vg = ctx.createLinearGradient(48, 1, 48, 27);
      vg.addColorStop(0, "rgba(" + rgb + ",0)");
      vg.addColorStop(0.5, "rgba(255,255,255,0.78)");
      vg.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.ellipse(48, 14, 2.0, 12.5, 0, 0, Math.PI * 2);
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
    var cold = [];
    var warm = [];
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
      cold.push(c);

      var wc = doc.createElement("canvas");
      wc.width = size;
      wc.height = size;
      var wctx = wc.getContext("2d");
      if (wctx) {
        wctx.drawImage(c, 0, 0);
        wctx.globalCompositeOperation = "source-atop";
        var wg = wctx.createRadialGradient(cx, cy, 1, cx, cy, cx);
        wg.addColorStop(0, "rgba(255, 250, 224, 0.96)");
        wg.addColorStop(0.52, "rgba(253, 224, 130, 0.86)");
        wg.addColorStop(1, "rgba(251, 146, 60, 0.72)");
        wctx.fillStyle = wg;
        wctx.fillRect(0, 0, size, size);
      }
      warm.push(wc);
    }
    return { cold: cold, warm: warm };
  }

  function drawOrganicSnowClump(ctx, ptsTop, ptsBot, grainAlpha) {
    if (!ptsTop || ptsTop.length < 2) return;
    var minY = 1e9, maxY = -1e9;
    for (var i = 0; i < ptsTop.length; i++) {
      if (ptsTop[i].y < minY) minY = ptsTop[i].y;
      if (ptsBot[i].y > maxY) maxY = ptsBot[i].y;
    }

    ctx.fillStyle = "rgba(4, 20, 42, 0.34)";
    ctx.beginPath();
    ctx.moveTo(ptsTop[0].x, ptsTop[0].y + 2.2);
    for (var a = 1; a < ptsTop.length; a++) ctx.lineTo(ptsTop[a].x, ptsTop[a].y + 2.2);
    for (var b = ptsBot.length - 1; b >= 0; b--) ctx.lineTo(ptsBot[b].x, ptsBot[b].y + 2.8);
    ctx.closePath();
    ctx.fill();

    var sGrad = ctx.createLinearGradient(0, minY - 1, 0, maxY + 2);
    sGrad.addColorStop(0, "rgba(255, 255, 255, 0.99)");
    sGrad.addColorStop(0.5, "rgba(238, 247, 255, 0.95)");
    sGrad.addColorStop(0.84, "rgba(176, 222, 253, 0.88)");
    sGrad.addColorStop(1, "rgba(116, 186, 248, 0.72)");
    ctx.fillStyle = sGrad;

    ctx.beginPath();
    ctx.moveTo(ptsTop[0].x, ptsTop[0].y);
    for (var t2 = 1; t2 < ptsTop.length; t2++) ctx.lineTo(ptsTop[t2].x, ptsTop[t2].y);
    for (var b2 = ptsBot.length - 1; b2 >= 0; b2--) ctx.lineTo(ptsBot[b2].x, ptsBot[b2].y);
    ctx.closePath();
    ctx.fill();
    applySnowGrainOverlay(ctx, grainAlpha || 0.72);
  }

  function drawStampedPineBough(ctx, x1, y1, x2, y2, thickness, rng, snowAmt) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    if (len < 6) return;
    var sag = len * 0.14;
    var mx = (x1 + x2) * 0.5;
    var my = (y1 + y2) * 0.5 + sag;
    var stamps = getSpruceStamps();
    var steps = Math.max(4, Math.floor(len / Math.max(5.5, thickness * 0.78)));

    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i <= steps; i++) {
        var u = i / steps;
        var omu = 1 - u;
        var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
        var py = omu * omu * y1 + 2 * omu * u * my + u * u * y2;
        var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
        var ty = 2 * omu * (my - y1) + 2 * u * (y2 - my);
        var tang = Math.atan2(ty, tx);
        var sc = (thickness / 14.5) * (1 - u * 0.34) * (0.82 + rng() * 0.32);

        var toneBand = pass === 0 ? (rng() < 0.65 ? 0 : 1) : (u > 0.68 && snowAmt > 0.35 ? 3 : 2);
        var st = stamps[toneBand * 2 + (rng() > 0.5 ? 1 : 0)] || stamps[2];
        if (!st) continue;

        ctx.save();
        ctx.translate(px, py + (pass === 0 ? 1.5 : -0.7));
        ctx.rotate(tang + (rng() - 0.5) * 0.36);
        ctx.scale(sc, sc * (rng() > 0.5 ? 1 : -1));
        ctx.drawImage(st, -16, -26, 72, 52);
        ctx.restore();
      }
    }

    if (snowAmt > 0.2) {
      var snowStart = 0.22 + rng() * 0.12;
      var snowEnd = 0.94;
      var topPts = [];
      var botPts = [];
      var sSegs = 8;

      for (var s = 0; s <= sSegs; s++) {
        var su = snowStart + (snowEnd - snowStart) * (s / sSegs);
        var oms = 1 - su;
        var sx = oms * oms * x1 + 2 * oms * su * mx + su * su * x2;
        var sy = oms * oms * y1 + 2 * oms * su * my + su * su * y2;
        var arch = Math.pow(Math.sin((s / sSegs) * Math.PI), 0.7);
        var thick = (2.1 + thickness * 0.36 * snowAmt) * arch * (0.72 + rng() * 0.48);
        var ragged = (rng() - 0.3) * thick * 0.52;
        topPts.push({ x: sx, y: sy - thick * 0.92 });
        botPts.push({ x: sx, y: sy + thick * 0.34 + ragged });
      }
      drawOrganicSnowClump(ctx, topPts, botPts, 0.72);
    }
  }

  function drawBotanicalNeedleShoot(ctx, x1, y1, x2, y2, needleLen, rng, toneBand, snowAmt) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    if (len < 4) return;
    var sag = len * 0.14;
    var mx = (x1 + x2) * 0.5;
    var my = (y1 + y2) * 0.5 + sag;

    ctx.strokeStyle = toneBand === 0 ? "rgba(22, 13, 6, 0.82)" : "rgba(44, 27, 15, 0.76)";
    ctx.lineWidth = Math.max(0.85, needleLen * 0.15);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(mx, my, x2, y2);
    ctx.stroke();

    var stepPx = Math.max(2.6, needleLen * 0.34);
    var steps = Math.max(6, Math.min(34, Math.floor(len / stepPx)));
    var baseCol = toneBand === 0 ? "#021810" : toneBand === 1 ? "#04291c" : "#073629";
    var midCol = toneBand === 0 ? "#063122" : toneBand === 1 ? "#0d593d" : "#187452";
    var tipCol = toneBand === 0 ? "#0c4f36" : toneBand === 1 ? "#1f8c5d" : "#34ad75";

    for (var i = 0; i <= steps; i++) {
      var u = i / steps;
      var omu = 1 - u;
      var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
      var py = omu * omu * y1 + 2 * omu * u * my + u * u * y2;
      var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
      var ty = 2 * omu * (my - y1) + 2 * u * (y2 - my);
      var tang = Math.atan2(ty, tx);
      var taper = 1 - u * 0.42;

      for (var side = -1; side <= 1; side += 2) {
        var spread = side * (0.42 + (1 - u * 0.4) * 0.48 + (rng() - 0.5) * 0.34);
        var na = tang + spread;
        var nl = needleLen * taper * (0.68 + rng() * 0.58);
        var ex = px + Math.cos(na) * nl;
        var ey = py + Math.sin(na) * nl + nl * 0.12;
        var cx = px + Math.cos(tang + spread * 0.56) * nl * 0.54;
        var cy = py + Math.sin(tang + spread * 0.56) * nl * 0.54;

        var roll = rng();
        ctx.strokeStyle = roll < 0.3 ? baseCol : roll < 0.72 ? midCol : tipCol;
        ctx.lineWidth = (toneBand === 0 ? 1.32 : 1.05) * (0.72 + taper * 0.36);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(cx, cy, ex, ey);
        ctx.stroke();

        if (toneBand >= 1 && (side < 0 || u > 0.65) && rng() < snowAmt * 0.46) {
          ctx.strokeStyle = "rgba(235, 248, 255, " + (0.46 + rng() * 0.4).toFixed(2) + ")";
          ctx.lineWidth = 0.74;
          ctx.beginPath();
          ctx.moveTo(px + (ex - px) * 0.62, py + (ey - py) * 0.62);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
      }
    }

    var endAng = Math.atan2(y2 - my, x2 - mx);
    for (var tt = -2; tt <= 2; tt++) {
      var ta = endAng + tt * 0.24 + (rng() - 0.5) * 0.1;
      var tl = needleLen * (0.58 + rng() * 0.36);
      ctx.strokeStyle = rng() < snowAmt * 0.5 ? "rgba(232, 246, 255, 0.84)" : tipCol;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 + Math.cos(ta) * tl, y2 + Math.sin(ta) * tl);
      ctx.stroke();
    }
  }

  function drawBotanicalSpruceBough(ctx, x1, y1, x2, y2, needleLen, rng, toneBand, snowAmt, snowPadsOut) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy);
    if (len < 6) return;
    var ang = Math.atan2(dy, dx);
    var sag = len * 0.16;
    var mx = (x1 + x2) * 0.5;
    var my = (y1 + y2) * 0.5 + sag;

    var forks = len > 42 ? 2 : len > 20 ? 1 : 0;
    for (var f = 0; f < forks; f++) {
      var fu = 0.3 + (f / Math.max(1, forks)) * 0.44;
      var omf = 1 - fu;
      var fx = omf * omf * x1 + 2 * omf * fu * mx + fu * fu * x2;
      var fy = omf * omf * y1 + 2 * omf * fu * my + fu * fu * y2;
      var side = f % 2 === 0 ? 1 : -1;
      var fAng = ang + side * (0.44 + rng() * 0.26) + 0.14;
      var fLen = len * (0.34 + rng() * 0.18) * (1 - fu * 0.32);
      drawBotanicalNeedleShoot(
        ctx,
        fx,
        fy,
        fx + Math.cos(fAng) * fLen,
        fy + Math.sin(fAng) * fLen,
        needleLen * 0.82,
        rng,
        toneBand,
        snowAmt
      );
    }

    drawBotanicalNeedleShoot(ctx, x1, y1, x2, y2, needleLen, rng, toneBand, snowAmt);

    if (snowAmt > 0.22 && toneBand >= 1) {
      var snowStart = 0.26 + rng() * 0.14;
      var snowEnd = 0.92;
      var topPts = [];
      var botPts = [];
      var sSegs = 8;
      for (var s = 0; s <= sSegs; s++) {
        var su = snowStart + (snowEnd - snowStart) * (s / sSegs);
        var oms = 1 - su;
        var sx = oms * oms * x1 + 2 * oms * su * mx + su * su * x2;
        var sy = oms * oms * y1 + 2 * oms * su * my + su * su * y2;
        var arch = Math.pow(Math.sin((s / sSegs) * Math.PI), 0.72);
        var thick = (1.6 + needleLen * 0.24 * snowAmt) * arch * (0.65 + rng() * 0.58);
        var jag = (rng() - 0.35) * thick * 0.65;
        topPts.push({ x: sx, y: sy - thick * 0.9 });
        botPts.push({ x: sx, y: sy + thick * 0.28 + jag });
      }
      drawOrganicSnowClump(ctx, topPts, botPts, 0.74);

      if (snowPadsOut && len > 24) {
        var midPt = topPts[4];
        if (midPt) {
          snowPadsOut.push({
            x: midPt.x,
            y: midPt.y + 1.5,
            r: Math.max(10, Math.min(24, len * 0.34)),
            layer: toneBand === 2 ? "front" : "mid",
            lightIdx: -1
          });
        }
      }
    }
  }

  function drawGlassBauble(ctx, x, y, r, tone, withBand) {
    var pal = BULB_PAL[tone] || BULB_PAL.gold;
    ctx.save();

    ctx.fillStyle = "rgba(2, 10, 22, 0.52)";
    ctx.beginPath();
    ctx.arc(x + r * 0.16, y + r * 0.28, r * 1.02, 0, Math.PI * 2);
    ctx.fill();

    var g = ctx.createRadialGradient(x - r * 0.34, y - r * 0.34, r * 0.08, x, y, r);
    g.addColorStop(0, pal.core);
    g.addColorStop(0.3, pal.mid);
    g.addColorStop(0.76, pal.deep);
    g.addColorStop(0.94, pal.dark);
    g.addColorStop(1, "rgba(" + pal.rgb + ", 0.45)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    if (withBand && r >= 4.0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = "rgba(254, 240, 138, 0.65)";
      ctx.lineWidth = Math.max(0.8, r * 0.16);
      ctx.beginPath();
      ctx.ellipse(x, y + r * 0.08, r * 1.06, r * 0.34, 0.12, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - r * 0.34, r * 0.28, r * 0.14, -0.68, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.beginPath();
    ctx.arc(x + r * 0.34, y + r * 0.34, r * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#facc15";
    ctx.fillRect(x - r * 0.3, y - r - 1.6, r * 0.6, 2.2);
    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(x, y - r - 2.3, r * 0.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawVintageOrnament(ctx, x, y, r, tone, kind, withThread) {
    if (withThread) {
      ctx.save();
      ctx.strokeStyle = "rgba(254, 240, 138, 0.56)";
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(x, y - r - 6.5);
      ctx.lineTo(x, y - r - 1.5);
      ctx.stroke();
      ctx.restore();
    }

    if (kind === "icicle") {
      var palI = BULB_PAL[tone] || BULB_PAL.ice;
      ctx.save();
      ctx.translate(x, y);

      ctx.fillStyle = "rgba(2, 10, 22, 0.44)";
      ctx.beginPath();
      ctx.moveTo(-r * 0.45 + 1.2, -r * 0.6 + 1.2);
      ctx.quadraticCurveTo(r * 0.72 + 1.2, r * 0.15, 1.2, r * 1.95);
      ctx.quadraticCurveTo(-r * 0.72 + 1.2, r * 0.15, -r * 0.45 + 1.2, -r * 0.6 + 1.2);
      ctx.fill();

      var fg = ctx.createLinearGradient(-r * 0.6, -r * 0.6, r * 0.6, r * 1.85);
      fg.addColorStop(0, palI.core);
      fg.addColorStop(0.32, palI.mid);
      fg.addColorStop(0.75, palI.deep);
      fg.addColorStop(1, palI.core);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.95);
      ctx.bezierCurveTo(r * 0.78, -r * 0.4, r * 0.66, r * 0.45, 0, r * 1.85);
      ctx.bezierCurveTo(-r * 0.66, r * 0.45, -r * 0.78, -r * 0.4, 0, -r * 0.95);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.65);
      ctx.quadraticCurveTo(-r * 0.34, r * 0.3, -r * 0.04, r * 1.5);
      ctx.stroke();

      ctx.fillStyle = "#facc15";
      ctx.fillRect(-r * 0.28, -r * 1.18, r * 0.56, 2.0);
      ctx.restore();
      return;
    }

    if (kind === "snowflake") {
      var palS = BULB_PAL[tone] || BULB_PAL.ruby;
      ctx.save();
      ctx.fillStyle = "rgba(2, 10, 22, 0.48)";
      ctx.beginPath();
      ctx.arc(x + r * 0.14, y + r * 0.24, r, 0, Math.PI * 2);
      ctx.fill();

      var mg = ctx.createRadialGradient(x - r * 0.28, y - r * 0.28, r * 0.12, x, y, r);
      mg.addColorStop(0, palS.mid);
      mg.addColorStop(0.72, palS.deep);
      mg.addColorStop(1, palS.dark);
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.84)";
      ctx.lineWidth = Math.max(0.65, r * 0.12);
      ctx.lineCap = "round";
      var sr = r * 0.56;
      for (var arm = 0; arm < 3; arm++) {
        ctx.save();
        ctx.rotate((arm * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -sr);
        ctx.lineTo(0, sr);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = "#facc15";
      ctx.fillRect(x - r * 0.3, y - r - 1.5, r * 0.6, 2.1);
      ctx.restore();
      return;
    }

    if (kind === "cone") {
      ctx.save();
      ctx.translate(x, y);
      var cg = ctx.createRadialGradient(-r * 0.2, -r * 0.3, 0.6, 0, r * 0.15, r * 1.25);
      cg.addColorStop(0, "#fef08a");
      cg.addColorStop(0.42, "#d97706");
      cg.addColorStop(0.86, "#78350f");
      cg.addColorStop(1, "#3b1806");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.18, r * 0.72, r * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 251, 235, 0.64)";
      ctx.lineWidth = 0.75;
      for (var row = -r * 0.6; row <= r * 0.85; row += r * 0.38) {
        ctx.beginPath();
        ctx.arc(0, row, r * 0.56, 0.25, Math.PI - 0.25);
        ctx.stroke();
      }
      ctx.fillStyle = "#facc15";
      ctx.fillRect(-r * 0.26, -r * 1.08, r * 0.52, 2.0);
      ctx.restore();
      return;
    }

    drawGlassBauble(ctx, x, y, r, tone, true);
  }

  function bakeOrnamentSprite(r, tone, kind) {
    var dpr = getTargetDpr();
    var pad = Math.ceil(r * 2.2) + 8;
    var tLen = 6.5;
    var w = pad * 2;
    var h = Math.ceil(tLen + r * 3.8 + 12);
    var c = doc.createElement("canvas");
    c.width = Math.max(1, Math.floor(w * dpr));
    c.height = Math.max(1, Math.floor(h * dpr));
    var oCtx = c.getContext("2d");
    if (!oCtx) return null;
    oCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var ax = pad;
    var ay = 3;
    var cy = ay + tLen + r + 1.5;

    oCtx.strokeStyle = "rgba(254, 240, 138, 0.62)";
    oCtx.lineWidth = 0.7;
    oCtx.beginPath();
    oCtx.moveTo(ax, ay);
    oCtx.lineTo(ax, cy - r - 1.2);
    oCtx.stroke();

    drawVintageOrnament(oCtx, ax, cy, r, tone, kind, false);
    return { canvas: c, w: w, h: h, ax: ax, ay: ay, cyOffset: cy - ay };
  }

  function drawHollyLeaf(c, x, y, ang, sc) {
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    c.scale(sc, sc);
    var lg = c.createLinearGradient(0, -6, 16, 6);
    lg.addColorStop(0, "#053e2f");
    lg.addColorStop(0.5, "#15803d");
    lg.addColorStop(1, "#042612");
    c.fillStyle = lg;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(4, -5.8, 6.2, -3.5);
    c.quadraticCurveTo(10.5, -7.2, 13.5, -3.2);
    c.lineTo(18, 0);
    c.lineTo(13.5, 3.2);
    c.quadraticCurveTo(10.5, 7.2, 6.2, 3.5);
    c.quadraticCurveTo(4, 5.8, 0, 0);
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(187, 247, 208, 0.5)";
    c.lineWidth = 0.72;
    c.beginPath();
    c.moveTo(1.5, 0);
    c.lineTo(16, 0);
    c.stroke();

    if (isDeepFrost()) {
      c.strokeStyle = "rgba(235, 248, 255, 0.76)";
      c.lineWidth = 0.68;
      c.beginPath();
      c.moveTo(6.2, -3.5);
      c.quadraticCurveTo(10.5, -7.2, 13.5, -3.2);
      c.lineTo(18, 0);
      c.stroke();
    }
    c.restore();
  }

  function drawLayeredPinecone(c, x, y, rot, sc) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(sc, sc);
    var cg = c.createRadialGradient(-1.4, -2.4, 1, 0, 1, 10);
    cg.addColorStop(0, "#b45309");
    cg.addColorStop(0.48, "#6b3114");
    cg.addColorStop(1, "#240e05");
    c.fillStyle = cg;
    c.beginPath();
    c.ellipse(0, 0, 6.0, 8.8, 0, 0, Math.PI * 2);
    c.fill();

    for (var row = -5.8; row <= 5.8; row += 2.2) {
      var rw = 4.8 - Math.abs(row) * 0.34;
      c.strokeStyle = isDeepFrost() ? "rgba(224, 244, 255, 0.64)" : "rgba(251, 191, 36, 0.4)";
      c.lineWidth = 0.85;
      c.beginPath();
      c.arc(0, row, rw, 0.2, Math.PI - 0.2);
      c.stroke();
    }
    var capLv = getSnowCapLevel();
    c.fillStyle = capLv >= 2 || isDeepFrost() ? "rgba(248, 252, 255, 0.96)" : "rgba(244, 250, 255, 0.86)";
    c.beginPath();
    c.ellipse(-1.4, -4.5, capLv >= 2 || isDeepFrost() ? 3.8 : 3.0, capLv >= 2 || isDeepFrost() ? 1.85 : 1.45, -0.22, 0, Math.PI * 2);
    c.ellipse(1.2, -2.0, capLv >= 2 || isDeepFrost() ? 2.4 : 1.8, 1.0, 0.15, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawIsometricGift(c, x, baseY, bw, bh, depth, sideDir, style, tilt) {
    c.save();
    c.translate(x, baseY);
    c.rotate(tilt);

    var sX = sideDir * depth;
    var sY = -depth * 0.44;

    c.fillStyle = "rgba(2, 10, 28, 0.5)";
    c.beginPath();
    c.ellipse(sX * 0.36, 2.8, bw * 0.65 + depth * 0.44, 5.4, 0, 0, Math.PI * 2);
    c.fill();

    var fxEdge = sideDir > 0 ? bw * 0.5 : -bw * 0.5;
    c.fillStyle = style.side;
    c.beginPath();
    c.moveTo(fxEdge, 0);
    c.lineTo(fxEdge + sX, sY);
    c.lineTo(fxEdge + sX, -bh + sY);
    c.lineTo(fxEdge, -bh);
    c.closePath();
    c.fill();

    var bG = c.createLinearGradient(-bw * 0.5, -bh, bw * 0.5, 0);
    bG.addColorStop(0, style.frontHi);
    bG.addColorStop(0.52, style.front);
    bG.addColorStop(1, style.frontDark);
    c.fillStyle = bG;
    c.fillRect(-bw * 0.5, -bh, bw, bh);

    c.save();
    c.beginPath();
    c.rect(-bw * 0.5, -bh, bw, bh);
    c.clip();
    if (style.pattern === "stripes") {
      c.strokeStyle = "rgba(255, 255, 255, 0.18)";
      c.lineWidth = Math.max(2, bw * 0.085);
      for (var st = -bw; st < bw; st += bw * 0.25) {
        c.beginPath();
        c.moveTo(st, -bh - 4);
        c.lineTo(st + bh * 0.72, 4);
        c.stroke();
      }
    } else if (style.pattern === "stars") {
      for (var sy = -bh * 0.8; sy < -4; sy += bh * 0.33) {
        for (var sx = -bw * 0.34; sx <= bw * 0.34; sx += bw * 0.34) {
          drawStarGlint(c, sx, sy, Math.max(2.4, bw * 0.08), "rgba(254, 240, 138, 0.52)", 4);
        }
      }
    } else if (style.pattern === "diamond") {
      c.strokeStyle = "rgba(254, 240, 138, 0.22)";
      c.lineWidth = 0.95;
      var sp = Math.max(7, bw * 0.24);
      for (var dx = -bw; dx < bw; dx += sp) {
        c.beginPath();
        c.moveTo(dx, -bh); c.lineTo(dx + bh * 0.7, 0);
        c.moveTo(dx + bh * 0.7, -bh); c.lineTo(dx, 0);
        c.stroke();
      }
    } else if (style.pattern === "tartan") {
      c.fillStyle = "rgba(190, 18, 60, 0.16)";
      c.fillRect(-bw * 0.35, -bh, bw * 0.14, bh);
      c.fillRect(bw * 0.22, -bh, bw * 0.14, bh);
      c.fillRect(-bw * 0.5, -bh * 0.78, bw, bh * 0.12);
      c.fillRect(-bw * 0.5, -bh * 0.26, bw, bh * 0.12);
      c.strokeStyle = "rgba(234, 179, 8, 0.34)";
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(-bw * 0.28, -bh); c.lineTo(-bw * 0.28, 0);
      c.moveTo(bw * 0.29, -bh); c.lineTo(bw * 0.29, 0);
      c.stroke();
    } else {
      c.fillStyle = "rgba(255, 255, 255, 0.16)";
      c.fillRect(-bw * 0.42, -bh, bw * 0.24, bh);
    }
    c.restore();

    var rw = Math.max(4.6, bw * 0.18);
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

    var lidH = Math.max(6.8, bh * 0.24);
    var lidW = bw + 4.8;
    var lidEdge = sideDir > 0 ? lidW * 0.5 : -lidW * 0.5;

    c.fillStyle = "rgba(2, 8, 22, 0.4)";
    c.fillRect(-bw * 0.5, -bh + lidH - 1, bw, 3.6);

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
    c.fillStyle = "rgba(255, 255, 255, 0.34)";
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

    if (bw >= 30) {
      c.save();
      c.translate(rw * 0.48, -bh + lidH * 0.65);
      c.rotate(0.24 * sideDir);
      c.fillStyle = "#fffbeb";
      c.strokeStyle = "#d97706";
      c.lineWidth = 0.75;
      c.beginPath();
      if (c.roundRect) c.roundRect(0, 0, 8.2, 5.6, 1.3);
      else c.rect(0, 0, 8.2, 5.6);
      c.fill();
      c.stroke();
      c.fillStyle = "#be123c";
      c.beginPath();
      c.arc(2.0, 2.8, 1.1, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    var bowX = sX * 0.42;
    var bowY = -bh - 1 + sY * 0.42;
    var bowR = Math.max(6.2, bw * 0.24);

    c.strokeStyle = style.rib;
    c.lineWidth = 1.6;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(bowX - 2, bowY); c.quadraticCurveTo(bowX - bowR, bowY + 2, bowX - bowR * 1.25, bowY + 8);
    c.moveTo(bowX + 2, bowY); c.quadraticCurveTo(bowX + bowR, bowY + 2, bowX + bowR * 1.25, bowY + 8);
    c.stroke();

    c.strokeStyle = style.ribHi;
    c.fillStyle = style.rib;
    c.lineWidth = 1.25;
    c.beginPath();
    c.ellipse(bowX - bowR * 0.75, bowY - bowR * 0.44, bowR * 0.86, bowR * 0.46, -0.44, 0, Math.PI * 2);
    c.ellipse(bowX + bowR * 0.75, bowY - bowR * 0.44, bowR * 0.86, bowR * 0.46, 0.44, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.fillStyle = style.ribHi;
    c.beginPath();
    c.ellipse(bowX - bowR * 0.42, bowY - bowR * 0.66, bowR * 0.48, bowR * 0.28, -0.24, 0, Math.PI * 2);
    c.ellipse(bowX + bowR * 0.42, bowY - bowR * 0.66, bowR * 0.48, bowR * 0.28, 0.24, 0, Math.PI * 2);
    c.fill();

    c.beginPath();
    c.arc(bowX, bowY - 2, Math.max(2.8, rw * 0.45), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function createTreeModel(width, height, decorated, seed, withMiniGifts, omitLocalMound) {
    var dpr = getTargetDpr();
    var pw = Math.max(1, Math.floor(width * dpr));
    var ph = Math.max(1, Math.floor(height * dpr));

    var makeLayer = function () {
      var lc = doc.createElement("canvas");
      lc.width = pw;
      lc.height = ph;
      var lctx = lc.getContext("2d");
      if (lctx) lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { canvas: lc, ctx: lctx };
    };

    var backL = makeLayer();
    var midL = makeLayer();
    var frontL = makeLayer();
    if (!backL.ctx || !midL.ctx || !frontL.ctx) return null;

    var rng = makeRng(seed);
    var cx = width * 0.5;
    var topY = height * 0.12;
    var foliageBaseY = height * 0.875;
    var groundY = height * 0.965;
    var treeH = foliageBaseY - topY;
    var maxHalfW = width * 0.39;
    var lights = [];
    var innerGlows = [];
    var ornaments = [];
    var swingOrnaments = [];
    var tinselTwinkles = [];
    var boughTips = [];
    var rawSnowPads = [];
    var baseNeedle = Math.max(5.5, Math.min(13.5, width * 0.044));
    var ORN_KINDS = ["bauble", "snowflake", "icicle", "cone"];

    var bCtx = backL.ctx;
    var mCtx = midL.ctx;
    var fCtx = frontL.ctx;

    var aura = bCtx.createRadialGradient(cx, topY + treeH * 0.5, 6, cx, topY + treeH * 0.52, width * 0.48);
    if (decorated) {
      aura.addColorStop(0, isEveningScene() ? "rgba(251, 191, 36, 0.24)" : "rgba(251, 191, 36, 0.15)");
      aura.addColorStop(0.55, "rgba(56, 189, 248, 0.08)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    } else {
      aura.addColorStop(0, "rgba(186, 230, 253, 0.2)");
      aura.addColorStop(0.55, "rgba(96, 165, 250, 0.07)");
      aura.addColorStop(1, "rgba(15, 23, 42, 0)");
    }
    bCtx.fillStyle = aura;
    bCtx.fillRect(0, 0, width, height);

    var trunkTopY = foliageBaseY - height * 0.07;
    var trunkW = Math.max(9, width * 0.082);
    var trGrad = bCtx.createLinearGradient(cx - trunkW * 0.7, 0, cx + trunkW * 0.7, 0);
    trGrad.addColorStop(0, "#140b06");
    trGrad.addColorStop(0.32, "#3c2314");
    trGrad.addColorStop(0.54, "#593520");
    trGrad.addColorStop(0.84, "#24140b");
    trGrad.addColorStop(1, "#0d0704");
    bCtx.fillStyle = trGrad;
    bCtx.beginPath();
    bCtx.moveTo(cx - trunkW * 0.42, trunkTopY);
    bCtx.lineTo(cx + trunkW * 0.42, trunkTopY);
    bCtx.quadraticCurveTo(cx + trunkW * 0.54, groundY - 6, cx + trunkW * 0.76, groundY + 2);
    bCtx.lineTo(cx - trunkW * 0.76, groundY + 2);
    bCtx.quadraticCurveTo(cx - trunkW * 0.54, groundY - 6, cx - trunkW * 0.42, trunkTopY);
    bCtx.closePath();
    bCtx.fill();

    bCtx.strokeStyle = "rgba(10, 5, 2, 0.62)";
    bCtx.lineWidth = 1.0;
    for (var bk = -2; bk <= 2; bk++) {
      bCtx.beginPath();
      bCtx.moveTo(cx + bk * (trunkW * 0.16), trunkTopY + 3);
      bCtx.quadraticCurveTo(
        cx + bk * (trunkW * 0.2) + (rng() - 0.5) * 2.5,
        (trunkTopY + groundY) * 0.5,
        cx + bk * (trunkW * 0.25),
        groundY
      );
      bCtx.stroke();
    }

    if (!omitLocalMound) {
      var moundH = height * 0.1;
      var mGrad = bCtx.createRadialGradient(cx, groundY + 2, maxHalfW * 0.12, cx, groundY + 2, maxHalfW * 1.15);
      mGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      mGrad.addColorStop(0.58, "rgba(216, 238, 255, 0.86)");
      mGrad.addColorStop(0.88, "rgba(147, 197, 253, 0.32)");
      mGrad.addColorStop(1, "rgba(147, 197, 253, 0)");
      bCtx.fillStyle = mGrad;
      bCtx.beginPath();
      bCtx.ellipse(cx, groundY - moundH * 0.12, maxHalfW * 1.12, moundH * 0.92, 0, Math.PI, Math.PI * 2);
      bCtx.closePath();
      bCtx.fill();
      applySnowGrainOverlay(bCtx, 0.62);

      bCtx.fillStyle = "rgba(15, 36, 72, 0.28)";
      bCtx.beginPath();
      bCtx.ellipse(cx, groundY - moundH * 0.22, maxHalfW * 0.44, moundH * 0.24, 0, 0, Math.PI * 2);
      bCtx.fill();
    }

    var tiers = 10;
    for (var t = tiers - 1; t >= 0; t--) {
      var frac = t / (tiers - 1);
      var yBase = topY + treeH * (0.09 + frac * 0.91);
      var tierH = treeH * (0.125 + frac * 0.056);
      var halfW = maxHalfW * (0.14 + Math.pow(frac, 0.88) * 0.86);

      var coreG = bCtx.createRadialGradient(cx, yBase - tierH * 0.45, 2, cx, yBase, halfW * 0.98);
      coreG.addColorStop(0, "#05241a");
      coreG.addColorStop(0.52, "#02130d");
      coreG.addColorStop(1, "rgba(2, 10, 8, 0)");
      bCtx.fillStyle = coreG;
      bCtx.beginPath();
      bCtx.moveTo(cx, yBase - tierH * 1.14);
      bCtx.quadraticCurveTo(cx + halfW * 0.58, yBase - tierH * 0.32, cx + halfW * 0.9, yBase + 4);
      bCtx.quadraticCurveTo(cx, yBase + 14, cx - halfW * 0.9, yBase + 4);
      bCtx.quadraticCurveTo(cx - halfW * 0.58, yBase - tierH * 0.32, cx, yBase - tierH * 1.14);
      bCtx.fill();

      var aoG = mCtx.createLinearGradient(0, yBase - tierH * 0.72, 0, yBase + 6);
      aoG.addColorStop(0, "rgba(1, 10, 8, 0.42)");
      aoG.addColorStop(0.55, "rgba(1, 12, 9, 0.16)");
      aoG.addColorStop(1, "rgba(1, 12, 9, 0)");
      mCtx.fillStyle = aoG;
      mCtx.beginPath();
      mCtx.ellipse(cx, yBase - tierH * 0.12, halfW * 0.76, tierH * 0.44, 0, 0, Math.PI * 2);
      mCtx.fill();

      var boughs = 4 + Math.floor(frac * 6);
      var tierNeedle = baseNeedle * (0.68 + frac * 0.44);
      for (var br = 0; br < boughs; br++) {
        var u = boughs === 1 ? 0.5 : br / (boughs - 1);
        var sgn = (u - 0.5) * 2;
        var asym = (rng() - 0.5) * 0.16;
        var ox = cx + sgn * halfW * 0.12;
        var oy = yBase - tierH * (0.68 - Math.abs(sgn) * 0.22);
        var ex = cx + sgn * halfW * (0.94 + asym + rng() * 0.14);
        var ey = yBase + (1 - Math.abs(sgn) * 0.45) * 7 + (rng() - 0.5) * 5;
        var snowAmt = 0.52 + rng() * 0.38;

        drawBotanicalSpruceBough(bCtx, ox, oy + 2.2, ex, ey + 2.2, tierNeedle * 0.96, rng, 0, snowAmt * 0.32, null);

        if (br % 2 === 0 || Math.abs(sgn) > 0.58) {
          drawBotanicalSpruceBough(mCtx, ox, oy, ex * 0.97 + cx * 0.03, ey, tierNeedle * 0.94, rng, 1, snowAmt * 0.78, decorated ? rawSnowPads : null);
        } else {
          drawBotanicalSpruceBough(fCtx, ox, oy - 1.2, ex, ey - 1.0, tierNeedle * 0.9, rng, 2, snowAmt, decorated ? rawSnowPads : null);
        }

        if (t >= 1 && (br === 0 || br === boughs - 1 || br % 2 === 1)) {
          boughTips.push({ x: ex, y: ey, frac: frac });
        }
      }

      if (decorated && t >= 1 && t <= tiers - 1) {
        // 1. Deep wrap-around garland tucked between back and mid layers (3D depth!)
        var bx1 = cx - halfW * 0.8;
        var by1 = yBase - tierH * 0.1;
        var bx2 = cx + halfW * 0.8;
        var by2 = yBase - tierH * 0.36;
        var bcx = (bx1 + bx2) * 0.5;
        var bcy = Math.min(by1, by2) - 4 - frac * 5;

        bCtx.save();
        bCtx.strokeStyle = "rgba(180, 120, 28, 0.36)";
        bCtx.lineWidth = 1.1;
        bCtx.beginPath();
        bCtx.moveTo(bx1, by1);
        bCtx.quadraticCurveTo(bcx, bcy, bx2, by2);
        bCtx.stroke();
        bCtx.restore();

        var backBulbs = 2 + Math.floor(frac * 2);
        for (var bb0 = 0; bb0 < backBulbs; bb0++) {
          var bbt = (bb0 + 0.5) / backBulbs;
          var ombb = 1 - bbt;
          lights.push({
            x: ombb * ombb * bx1 + 2 * ombb * bbt * bcx + bbt * bbt * bx2,
            y: ombb * ombb * by1 + 2 * ombb * bbt * bcy + bbt * bbt * by2,
            tone: GARLAND_TONES[(t * 2 + bb0 + 1) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.25 + rng() * 1.4,
            r: 2.2 + rng() * 1.1,
            layer: "back",
            frac: frac
          });
        }

        // 2. Front-facing draped golden beads & bulbs across mid/front layers
        var gx1 = cx - halfW * 0.76;
        var gy1 = yBase - tierH * 0.32;
        var gx2 = cx + halfW * 0.78;
        var gy2 = yBase - tierH * 0.08;
        var gcx = (gx1 + gx2) * 0.5;
        var gcy = Math.max(gy1, gy2) + 8 + frac * 8;

        var beads = 11 + Math.floor(frac * 14);
        for (var bd = 0; bd <= beads; bd++) {
          var bdu = bd / beads;
          var omb = 1 - bdu;
          var bdx = omb * omb * gx1 + 2 * omb * bdu * gcx + bdu * bdu * gx2;
          var bdy = omb * omb * gy1 + 2 * omb * bdu * gcy + bdu * bdu * gy2;
          mCtx.fillStyle = "#92400e";
          mCtx.beginPath();
          mCtx.arc(bdx, bdy + 0.7, 1.55, 0, Math.PI * 2);
          mCtx.fill();
          mCtx.fillStyle = "#fef08a";
          mCtx.beginPath();
          mCtx.arc(bdx - 0.25, bdy - 0.2, 1.2, 0, Math.PI * 2);
          mCtx.fill();
        }

        if (t >= 2 && t <= tiers - 2 && width >= 150) {
          var tx1 = cx - halfW * 0.68;
          var ty1 = yBase - tierH * 0.14;
          var tx2 = cx + halfW * 0.7;
          var ty2 = yBase - tierH * 0.42;
          var tcx = (tx1 + tx2) * 0.5;
          var tcy = Math.max(ty1, ty2) + 11 + frac * 6;
          var tGrad = fCtx.createLinearGradient(tx1, ty1, tx2, ty2);
          tGrad.addColorStop(0, "rgba(224, 242, 254, 0.32)");
          tGrad.addColorStop(0.35, "rgba(254, 240, 138, 0.78)");
          tGrad.addColorStop(0.65, "rgba(255, 255, 255, 0.85)");
          tGrad.addColorStop(1, "rgba(253, 224, 71, 0.38)");
          fCtx.save();
          fCtx.strokeStyle = tGrad;
          fCtx.lineWidth = 1.15;
          fCtx.beginPath();
          fCtx.moveTo(tx1, ty1);
          fCtx.quadraticCurveTo(tcx, tcy, tx2, ty2);
          fCtx.stroke();

          var tFringes = 10 + Math.floor(frac * 12);
          fCtx.lineWidth = 0.65;
          for (var tf = 1; tf < tFringes; tf++) {
            var tfu = tf / tFringes;
            var omtf = 1 - tfu;
            var tfx = omtf * omtf * tx1 + 2 * omtf * tfu * tcx + tfu * tfu * tx2;
            var tfy = omtf * omtf * ty1 + 2 * omtf * tfu * tcy + tfu * tfu * ty2;
            fCtx.strokeStyle = tf % 2 === 0 ? "rgba(254, 249, 195, 0.62)" : "rgba(224, 242, 254, 0.58)";
            fCtx.beginPath();
            fCtx.moveTo(tfx, tfy - 2.4);
            fCtx.lineTo(tfx + (rng() - 0.5) * 2.2, tfy + 3.2);
            fCtx.stroke();
            if (tf % 4 === 2) {
              tinselTwinkles.push({
                x: tfx,
                y: tfy,
                r: 2.1 + rng() * 1.4,
                phase: rng() * 6.28,
                speed: 2.2 + rng() * 2.4,
                frac: frac
              });
            }
          }
          fCtx.restore();
        }

        innerGlows.push({
          x: cx + (rng() - 0.5) * halfW * 0.55,
          y: yBase - tierH * 0.24,
          r: Math.max(18, halfW * 0.58),
          tone: t % 2 === 0 ? "gold" : "pearl",
          phase: rng() * 6.28,
          frac: frac
        });

        var bulbsOnSwag = 3 + Math.floor(frac * 3);
        for (var b = 0; b < bulbsOnSwag; b++) {
          var bt = (b + 0.5) / bulbsOnSwag;
          var omt = 1 - bt;
          lights.push({
            x: omt * omt * gx1 + 2 * omt * bt * gcx + bt * bt * gx2,
            y: omt * omt * gy1 + 2 * omt * bt * gcy + bt * bt * gy2,
            tone: GARLAND_TONES[(t * 3 + b) % GARLAND_TONES.length],
            phase: rng() * 6.28,
            speed: 1.45 + rng() * 1.8,
            r: 2.0 + rng() * 1.1,
            layer: b % 2 === 0 ? "front" : "mid",
            frac: frac
          });
        }

        if (t >= 2) {
          var ornCount = 2 + Math.floor(frac * 3);
          for (var bb = 0; bb < ornCount; bb++) {
            var bbu = (bb + 0.35 + rng() * 0.3) / ornCount;
            var ox2 = cx - halfW * 0.64 + bbu * halfW * 1.28;
            var oy2 = yBase - tierH * (0.12 + rng() * 0.34);
            var or2 = 3.4 + frac * 2.1 + rng() * 1.1;
            var ot2 = (t + bb) % 3 === 0 ? "ruby" : (t + bb) % 3 === 1 ? "gold" : "ice";
            var ok2 = ORN_KINDS[(t * 2 + bb) % ORN_KINDS.length];

            if (width >= 210 && t >= 3 && bb === 0 && swingOrnaments.length < 7 && (ok2 === "bauble" || ok2 === "icicle" || ok2 === "snowflake")) {
              var oSp = bakeOrnamentSprite(or2 * 1.12, ot2, ok2);
              if (oSp) {
                swingOrnaments.push({
                  x: ox2,
                  y: oy2 - oSp.cyOffset,
                  r: or2 * 1.12,
                  tone: ot2,
                  sprite: oSp,
                  phase: rng() * 6.28,
                  speed: 1.45 + rng() * 0.95,
                  angle: 0,
                  vel: 0,
                  boost: 0,
                  frac: frac,
                  echoHit: false
                });
                continue;
              }
            }
            ornaments.push({ x: ox2, y: oy2, r: or2, tone: ot2, kind: ok2 });
          }
        }
      }
    }

    var snowPads = [];
    if (decorated && rawSnowPads.length > 0 && lights.length > 0) {
      var maxDist2 = (width * 0.28) * (width * 0.28);
      for (var spIdx = 0; spIdx < rawSnowPads.length && snowPads.length < 16; spIdx++) {
        var pad = rawSnowPads[spIdx];
        var bestIdx = -1;
        var bestD2 = maxDist2;
        for (var li = 0; li < lights.length; li++) {
          if (lights[li].layer === "back") continue;
          var ldx = lights[li].x - pad.x;
          var ldy = lights[li].y - pad.y;
          var ld2 = ldx * ldx + ldy * ldy;
          if (ld2 < bestD2) {
            bestD2 = ld2;
            bestIdx = li;
          }
        }
        if (bestIdx !== -1) {
          pad.lightIdx = bestIdx;
          snowPads.push(pad);
        }
      }
    }

    drawBotanicalNeedleShoot(fCtx, cx, topY + treeH * 0.14, cx, topY + 2, baseNeedle * 0.72, rng, 2, 0.54);

    for (var bi = 0; bi < ornaments.length; bi++) {
      var bo = ornaments[bi];
      drawVintageOrnament(fCtx, bo.x, bo.y, bo.r, bo.tone, bo.kind, true);
    }

    if (decorated && withMiniGifts && width >= 145) {
      var gsc = Math.min(1, width / 230);
      var rubyMini = {
        frontHi: "#e11d48", front: "#be123c", frontDark: "#881337",
        side: "#680c27", top: "#f43f5e", rib: "#eab308", ribHi: "#fef08a", ribDark: "#a16207", pattern: "stars"
      };
      var goldMini = {
        frontHi: "#fbbf24", front: "#d97706", frontDark: "#92400e",
        side: "#78350f", top: "#fde047", rib: "#be123c", ribHi: "#fda4af", ribDark: "#881337", pattern: "stripes"
      };
      drawIsometricGift(fCtx, cx - maxHalfW * 0.42, groundY - 1, 24 * gsc, 20 * gsc, 6.5 * gsc, 1, rubyMini, -0.04);
      drawIsometricGift(fCtx, cx + maxHalfW * 0.42, groundY, 20 * gsc, 17 * gsc, 5.5 * gsc, -1, goldMini, 0.04);
    }

    var starPos = { x: cx, y: topY - 2 };
    if (decorated) {
      var sr = Math.max(9, Math.min(17, width * 0.068));
      fCtx.save();
      fCtx.globalCompositeOperation = "lighter";
      stampGlowSprite(fCtx, "gold", cx, starPos.y, sr * 2.1, 0.72);
      fCtx.restore();

      fCtx.save();
      fCtx.translate(cx, starPos.y);
      for (var p = 0; p < 5; p++) {
        var aOut = -Math.PI / 2 + (p * Math.PI * 2) / 5;
        var aInL = aOut - Math.PI / 5;
        var aInR = aOut + Math.PI / 5;
        fCtx.fillStyle = "#fef9c3";
        fCtx.beginPath();
        fCtx.moveTo(0, 0);
        fCtx.lineTo(Math.cos(aOut) * sr, Math.sin(aOut) * sr);
        fCtx.lineTo(Math.cos(aInL) * sr * 0.42, Math.sin(aInL) * sr * 0.42);
        fCtx.closePath();
        fCtx.fill();

        fCtx.fillStyle = "#d97706";
        fCtx.beginPath();
        fCtx.moveTo(0, 0);
        fCtx.lineTo(Math.cos(aOut) * sr, Math.sin(aOut) * sr);
        fCtx.lineTo(Math.cos(aInR) * sr * 0.42, Math.sin(aInR) * sr * 0.42);
        fCtx.closePath();
        fCtx.fill();
      }
      fCtx.restore();
    }

    return {
      canvas: backL.canvas,
      back: backL.canvas,
      mid: midL.canvas,
      front: frontL.canvas,
      w: width,
      h: height,
      cx: cx,
      groundY: groundY,
      topY: topY,
      treeH: treeH,
      lights: lights,
      innerGlows: innerGlows,
      snowPads: snowPads,
      swingOrnaments: swingOrnaments,
      tinselTwinkles: tinselTwinkles,
      boughTips: boughTips,
      star: decorated ? starPos : null
    };
  }

  function paintTreeStatic(ctx, tree, offsetX, offsetY, alphaMul) {
    if (!tree) return;
    ctx.save();
    ctx.globalAlpha = alphaMul;
    ctx.drawImage(tree.back, offsetX, offsetY, tree.w, tree.h);
    ctx.drawImage(tree.mid, offsetX, offsetY, tree.w, tree.h);
    ctx.drawImage(tree.front, offsetX, offsetY, tree.w, tree.h);
    if (tree.swingOrnaments && tree.swingOrnaments.length > 0) {
      for (var i = 0; i < tree.swingOrnaments.length; i++) {
        var so = tree.swingOrnaments[i];
        var sp = so.sprite;
        ctx.drawImage(sp.canvas, offsetX + so.x - sp.ax, offsetY + so.y - sp.ay, sp.w, sp.h);
      }
    }
    ctx.restore();
  }

  function paintTreeLiveLights(ctx, tree, offsetX, offsetY, t, alphaMul, starBoost, squallWind, treeImpulse, dt, echoWave) {
    if (!tree) return;
    var stepDt = dt || 0.016;
    var eveBoost = isEveningScene() ? 1.26 : 1;
    var sBoost = starBoost || 0;
    var sq = squallWind || 0;
    var imp = treeImpulse || 0;
    var eWave = typeof echoWave === "number" ? echoWave : -1;
    var hasEcho = eWave >= 0 && eWave <= 1.25;
    var doSway = t > 0 && isHighActive();
    var windAmp = (liveWeather.ready ? Math.min(2.2, 0.75 + liveWeather.wind * 0.1) : 1) + sq * 0.85;
    var echoRipple = hasEcho ? Math.sin(eWave * Math.PI * 2.5) * 0.01 : 0;
    var midAngle = doSway ? Math.sin(t * 1.15 + offsetX * 0.01) * 0.0085 * windAmp + imp * 0.016 + echoRipple * 0.65 : 0;
    var frontAngle = doSway ? Math.sin(t * 1.48 + offsetX * 0.01 + 0.9) * 0.0135 * windAmp + imp * 0.026 + echoRipple : 0;
    var pivX = offsetX + tree.cx;
    var pivY = offsetY + tree.groundY;

    ctx.save();
    ctx.globalAlpha = alphaMul;
    ctx.drawImage(tree.back, offsetX, offsetY, tree.w, tree.h);

    // Deep wrap-around bulbs glowing softly through the foliage between back and mid layers
    if (tree.lights && tree.lights.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var backAlphaBase = (isEveningScene() ? 0.36 : 0.22) * eveBoost;
      for (var blI = 0; blI < tree.lights.length; blI++) {
        var bl = tree.lights[blI];
        if (bl.layer !== "back") continue;
        var bEcho = hasEcho ? Math.max(0, 1 - Math.abs(bl.frac - eWave) / 0.22) : 0;
        var bPulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * bl.speed + bl.phase), 2);
        var bHaloR = bl.r * (3.6 + (bPulse + bEcho * 0.65) * 2.8) * eveBoost;
        stampGlowSprite(ctx, bl.tone, offsetX + bl.x, offsetY + bl.y, bHaloR, alphaMul * backAlphaBase * (0.55 + bPulse * 0.5 + bEcho * 0.45));
      }
      ctx.restore();
    }

    if (tree.innerGlows && tree.innerGlows.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var innerBase = (isEveningScene() ? 0.24 : 0.13) + sBoost * 0.18;
      for (var ig = 0; ig < tree.innerGlows.length; ig++) {
        var g = tree.innerGlows[ig];
        var gEcho = hasEcho ? Math.max(0, 1 - Math.abs(g.frac - eWave) / 0.24) * 0.24 : 0;
        var gPulse = 0.78 + 0.22 * Math.sin(t * 1.4 + g.phase);
        stampGlowSprite(ctx, g.tone, offsetX + g.x, offsetY + g.y, g.r * (1 + gEcho * 0.4), alphaMul * (innerBase + gEcho) * gPulse);
      }
      ctx.restore();
    }

    var renderLayerWithLights = function (layerCanvas, angle, layerName) {
      ctx.save();
      if (angle !== 0) {
        ctx.translate(pivX, pivY);
        ctx.rotate(angle);
        ctx.translate(-pivX, -pivY);
      }
      ctx.globalAlpha = alphaMul;
      ctx.drawImage(layerCanvas, offsetX, offsetY, tree.w, tree.h);

      if (doSway && tree.snowPads && tree.snowPads.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var padBase = (isEveningScene() ? 0.28 : 0.16) + sBoost * 0.14;
        for (var spI = 0; spI < tree.snowPads.length; spI++) {
          var pad = tree.snowPads[spI];
          if (pad.layer !== layerName) continue;
          var pl = tree.lights[pad.lightIdx];
          if (!pl) continue;
          var pEcho = hasEcho ? Math.max(0, 1 - Math.abs(pl.frac - eWave) / 0.22) * 0.35 : 0;
          var padPulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * pl.speed + pl.phase), 2);
          stampGlowSprite(ctx, pl.tone, offsetX + pad.x, offsetY + pad.y, pad.r * (0.9 + (padPulse + pEcho) * 0.45), alphaMul * (padBase + pEcho * 0.2) * padPulse);
        }
        ctx.restore();
      }

      if (layerName === "front" && tree.swingOrnaments && tree.swingOrnaments.length > 0) {
        for (var oi = 0; oi < tree.swingOrnaments.length; oi++) {
          var orn = tree.swingOrnaments[oi];
          var sp = orn.sprite;
          if (doSway) {
            if (hasEcho && !orn.echoHit && eWave >= orn.frac - 0.06) {
              orn.echoHit = true;
              orn.vel = Math.max(-5.0, Math.min(5.0, orn.vel + (oi % 2 === 0 ? 1 : -1) * 2.55));
              orn.boost = Math.max(orn.boost, 0.92);
            } else if (!hasEcho && orn.echoHit) {
              orn.echoHit = false;
            }
            var targetAng = Math.sin(t * orn.speed + orn.phase) * (0.068 + sq * 0.055) + imp * 0.16 - angle * 2.1;
            orn.vel += ((targetAng - orn.angle) * 44 - orn.vel * 4.2) * stepDt;
            orn.angle += orn.vel * stepDt;
            if (orn.angle > 0.54) orn.angle = 0.54;
            if (orn.angle < -0.54) orn.angle = -0.54;
            orn.boost = Math.max(0, orn.boost - stepDt * 1.1);
          } else {
            orn.angle = 0;
            orn.vel = 0;
            orn.boost = 0;
          }

          ctx.save();
          ctx.translate(offsetX + orn.x, offsetY + orn.y);
          ctx.rotate(orn.angle);
          ctx.drawImage(sp.canvas, -sp.ax, -sp.ay, sp.w, sp.h);
          var glintPow = Math.max(
            Math.abs(Math.sin(t * orn.speed * 1.5 + orn.phase)) - 0.85,
            orn.boost * 0.95
          );
          if (doSway && glintPow > 0.04) {
            ctx.globalCompositeOperation = "lighter";
            drawPrismaticGlint(ctx, -orn.r * 0.25, sp.cyOffset - orn.r * 0.25, orn.r * (0.58 + orn.boost * 0.65), Math.min(1, glintPow * 4.2));
          }
          ctx.restore();
        }
      }

      ctx.globalCompositeOperation = "lighter";
      if (layerName === "front" && doSway && tree.tinselTwinkles && tree.tinselTwinkles.length > 0) {
        for (var tt = 0; tt < tree.tinselTwinkles.length; tt++) {
          var tw = tree.tinselTwinkles[tt];
          var gl = Math.pow(0.5 + 0.5 * Math.sin(t * tw.speed + tw.phase), 8);
          if (hasEcho) {
            var te = Math.max(0, 1 - Math.abs(tw.frac - eWave) / 0.16);
            gl = Math.max(gl, te * 0.96);
          }
          if (gl > 0.22) {
            drawStarGlint(ctx, offsetX + tw.x, offsetY + tw.y, tw.r * (0.65 + gl * 0.9), "rgba(255,252,224," + (alphaMul * gl * 0.9).toFixed(3) + ")", 4);
          }
        }
      }

      for (var i = 0; i < tree.lights.length; i++) {
        var l = tree.lights[i];
        if (l.layer !== layerName) continue;
        var lEcho = hasEcho ? Math.max(0, 1 - Math.abs(l.frac - eWave) / 0.2) * 0.72 : 0;
        var pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * l.speed + l.phase), 2);
        var lit = Math.min(1.35, pulse + sBoost * 0.45 + lEcho);
        var lx = offsetX + l.x;
        var ly = offsetY + l.y;
        var haloR = l.r * (2.6 + lit * 2.5) * eveBoost;
        stampGlowSprite(ctx, l.tone, lx, ly, haloR, alphaMul * Math.min(1, (0.45 + lit * 0.42) * eveBoost));

        if (layerName === "front") {
          ctx.globalAlpha = alphaMul * Math.min(1, 0.72 + lit * 0.28);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(lx, ly, Math.max(1.1, l.r * 0.48), 0, Math.PI * 2);
          ctx.fill();
        }
        if (lit > 0.84) {
          stampFlareSprite(ctx, l.tone, lx, ly, l.r * 8.8 * eveBoost, alphaMul * Math.min(1, (lit - 0.84) * 3.2));
        }
      }

      if (layerName === "front" && tree.star) {
        var spStar = 0.55 + 0.45 * Math.sin(t * 2.5);
        var sx = offsetX + tree.star.x;
        var sy = offsetY + tree.star.y;
        var starMul = 1 + sBoost * 1.45;
        stampGlowSprite(ctx, "gold", sx, sy, Math.min(34, tree.w * 0.14) * starMul, alphaMul * Math.min(1, (0.48 + sBoost * 0.5) * eveBoost));
        stampFlareSprite(ctx, "gold", sx, sy, Math.min(48, tree.w * 0.22) * eveBoost * starMul, alphaMul * Math.min(1, 0.42 + spStar * 0.4 + sBoost * 0.45));
        ctx.globalAlpha = alphaMul;
        drawStarGlint(
          ctx,
          sx,
          sy,
          Math.min(18, tree.w * 0.068) * (0.85 + spStar * 0.28 + sBoost * 0.55),
          "rgba(255, 251, 235, " + Math.min(1, 0.62 + spStar * 0.38 + sBoost * 0.3).toFixed(3) + ")",
          8
        );
      }
      ctx.restore();
    };

    renderLayerWithLights(tree.mid, midAngle, "mid");
    renderLayerWithLights(tree.front, frontAngle, "front");
    ctx.restore();
  }

 function drawRingedIcicle(ctx, ix, topY, len, halfBase, rng, sparklesOut, iciclesOut) {
    var tipShift = (rng() - 0.5) * 1.4;
    var segs = len > 16 ? 5 : 3;
    var leftPts = [];
    var rightPts = [];

    for (var s = 0; s <= segs; s++) {
      var u = s / segs;
      var y = topY + len * u;
      var rootFlare = s === 0 ? 1.32 : 1;
      var taper = Math.pow(1 - u, 0.85);
      var ring = s > 0 && s < segs ? (s % 2 === 0 ? 1.2 : 0.84) : 1;
      var hw = halfBase * taper * ring * rootFlare;
      var cx = ix + tipShift * u * u;
      leftPts.push({ x: cx - hw, y: y });
      rightPts.push({ x: cx + hw, y: y });
    }

    ctx.fillStyle = "rgba(4, 18, 44, 0.44)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.25, topY);
    for (var r1 = 0; r1 <= segs; r1++) ctx.lineTo(rightPts[r1].x + 1.1, rightPts[r1].y + 1.0);
    ctx.lineTo(ix + tipShift + 0.8, topY + len + 1.2);
    ctx.closePath();
    ctx.fill();

    var ig = ctx.createLinearGradient(ix - halfBase, topY, ix + halfBase, topY + len);
    ig.addColorStop(0, "rgba(255, 255, 255, 0.99)");
    ig.addColorStop(0.22, "rgba(224, 242, 254, 0.9)");
    ig.addColorStop(0.6, "rgba(116, 206, 252, 0.66)");
    ig.addColorStop(0.88, "rgba(186, 230, 253, 0.85)");
    ig.addColorStop(1, "rgba(255, 255, 255, 0.97)");
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (var l2 = 1; l2 <= segs; l2++) ctx.lineTo(leftPts[l2].x, leftPts[l2].y);
    for (var r2 = segs - 1; r2 >= 0; r2--) ctx.lineTo(rightPts[r2].x, rightPts[r2].y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(12, 56, 108, 0.38)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(rightPts[0].x - 0.6, rightPts[0].y);
    for (var r3 = 1; r3 <= segs; r3++) ctx.lineTo(rightPts[r3].x - 0.45, rightPts[r3].y);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.64, topY);
    ctx.lineTo(ix - halfBase * 0.04, topY);
    ctx.lineTo(ix + tipShift - 0.2, topY + len * 0.92);
    ctx.closePath();
    ctx.fill();

    if (len > 12) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
      ctx.beginPath();
      ctx.ellipse(ix + tipShift * 0.24, topY + len * 0.32, 0.7, 1.5, 0, 0, Math.PI * 2);
      ctx.ellipse(ix + tipShift * 0.5, topY + len * 0.56, 0.55, 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(ix - halfBase * 0.48, topY + 1.4);
    ctx.lineTo(ix + tipShift - 0.2, topY + len * 0.9);
    ctx.stroke();

    ctx.fillStyle = "rgba(244, 250, 255, 0.98)";
    ctx.beginPath();
    ctx.arc(ix + tipShift, topY + len - 0.4, Math.min(1.85, halfBase * 0.4), 0, Math.PI * 2);
    ctx.fill();

    if (sparklesOut) sparklesOut.push({ x: ix + tipShift, y: topY + len - 0.4, r: 4.0 });
    if (iciclesOut) {
      iciclesOut.push({
        x: ix,
        topY: topY,
        len: len,
        halfBase: halfBase,
        tipX: ix + tipShift,
        tipY: topY + len,
        bulbIdx: -1
      });
    }
  }

  function drawTopEdgeSnowAndGarland(ctx, w, h, seed, compact, withGarland, sparklesOut, snowTwinklesOut, iciclesOut) {
    var rng = makeRng(seed);
    var isSmall = w < 480;
    var borderY = compact ? 19 : 23;
    var padX = compact ? 10 : 14;
    var usableW = Math.max(20, w - padX * 2);
    var step = 7;

    var backTop = [];
    var frontTop = [];
    var botPts = [];

    for (var x = padX; x <= w - padX + step; x += step) {
      var cx = Math.min(w - padX, x);
      var u = (cx - padX) / usableW;
      var shoulder = Math.pow(Math.sin(u * Math.PI), 0.3);
      var cornerDip = Math.pow(Math.max(0, Math.abs(u - 0.5) * 2 - 0.84) / 0.16, 2) * (compact ? 4 : 6);

      var backH = (compact ? 9.5 : 14.4) * shoulder * (isSmall ? 0.82 : 1);
      var backWave =
        Math.sin(cx * 0.017 + seed) * (compact ? 2.6 : 4.2) +
        Math.sin(cx * 0.048 + seed * 1.9) * (compact ? 1.5 : 2.3);

      var frontH = (compact ? 6.4 : 9.4) * shoulder * (isSmall ? 0.82 : 1);
      var frontWave =
        Math.cos(cx * 0.024 + seed * 0.8) * (compact ? 1.9 : 3.0) +
        Math.sin(cx * 0.064 + seed * 2.3) * (compact ? 1.1 : 1.8);

      var lipDrop = (compact ? 4.2 : 6.2) * shoulder + Math.sin(cx * 0.046 + seed) * 1.8;

      backTop.push({ x: cx, y: Math.max(2.0, borderY + cornerDip - backH - backWave * 0.55) });
      frontTop.push({ x: cx, y: Math.max(3.5, borderY + cornerDip - frontH - frontWave * 0.5) });
      botPts.push({ x: cx, y: borderY + cornerDip + Math.max(1.5, lipDrop) });
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(botPts[0].x, borderY + 1);
    for (var s1 = 0; s1 < botPts.length; s1++) ctx.lineTo(botPts[s1].x, botPts[s1].y + 5.0);
    ctx.lineTo(botPts[botPts.length - 1].x, borderY + 1);
    ctx.closePath();
    var shG = ctx.createLinearGradient(0, borderY, 0, borderY + 15);
    shG.addColorStop(0, "rgba(2, 8, 26, 0.48)");
    shG.addColorStop(1, "rgba(2, 8, 26, 0)");
    ctx.fillStyle = shG;
    ctx.fill();

    var icCount = isSmall ? 6 : compact ? 9 : Math.max(13, Math.min(22, Math.floor(usableW / 52)));
    for (var ic = 0; ic < icCount; ic++) {
      var ix = padX + (0.04 + ((ic + 0.18 + rng() * 0.64) / icCount) * 0.92) * usableW;
      var pIdx = Math.min(botPts.length - 1, Math.max(0, Math.floor((ix - padX) / step)));
      var startY = botPts[pIdx].y - 2.0;
      var maxLen = Math.max(8, h - startY - 3);
      var isBig = ic % 3 === 0;
      var icLen = Math.min(maxLen, (isBig ? (compact ? 12.5 : 19) : (compact ? 7.5 : 11)) + rng() * (compact ? 9 : 14));
      drawRingedIcicle(ctx, ix, startY, icLen, (isBig ? 2.7 : 1.9) + rng() * 1.4, rng, sparklesOut, iciclesOut);
    }

    ctx.beginPath();
    ctx.moveTo(backTop[0].x, backTop[0].y);
    for (var bt1 = 1; bt1 < backTop.length; bt1++) ctx.lineTo(backTop[bt1].x, backTop[bt1].y);
    for (var bb1 = botPts.length - 1; bb1 >= 0; bb1--) ctx.lineTo(botPts[bb1].x, botPts[bb1].y);
    ctx.closePath();
    var backSnowG = ctx.createLinearGradient(0, 2, 0, borderY + 6);
    backSnowG.addColorStop(0, "rgba(255, 255, 255, 1)");
    backSnowG.addColorStop(0.58, "rgba(229, 243, 255, 0.98)");
    backSnowG.addColorStop(1, "rgba(162, 214, 253, 0.92)");
    ctx.fillStyle = backSnowG;
    ctx.fill();
    applySnowGrainOverlay(ctx, 0.72);

    ctx.beginPath();
    ctx.moveTo(frontTop[0].x, frontTop[0].y);
    for (var ft1 = 1; ft1 < frontTop.length; ft1++) ctx.lineTo(frontTop[ft1].x, frontTop[ft1].y);
    for (var fb1 = botPts.length - 1; fb1 >= 0; fb1--) ctx.lineTo(botPts[fb1].x, botPts[fb1].y);
    ctx.closePath();

    var frontSnowG = ctx.createLinearGradient(0, borderY - 10, 0, borderY + 10);
    frontSnowG.addColorStop(0, "rgba(255, 255, 255, 0.99)");
    frontSnowG.addColorStop(0.4, "rgba(240, 248, 255, 0.98)");
    frontSnowG.addColorStop(0.76, "rgba(170, 220, 253, 0.94)");
    frontSnowG.addColorStop(1, "rgba(96, 176, 246, 0.86)");
    ctx.fillStyle = frontSnowG;
    ctx.fill();
    applySnowGrainOverlay(ctx, 0.84);

    // Sculpted diagonal wind-blown sastrugi folds & crust micro-scales
    ctx.save();
    ctx.clip();
    var foldCount = Math.max(5, Math.floor(usableW / 40));
    for (var f = 0; f < foldCount; f++) {
      var fx = padX + ((f + 0.5) / foldCount) * usableW + (rng() - 0.5) * 14;
      var fy = borderY - 1 + (rng() - 0.5) * 5;
      var frx = 13 + rng() * 16;
      var fry = 3.8 + rng() * 3.4;

      var shadeG = ctx.createLinearGradient(fx - frx * 0.7, fy - fry, fx + frx * 0.7, fy + fry);
      shadeG.addColorStop(0, "rgba(255, 255, 255, 0.82)");
      shadeG.addColorStop(0.44, "rgba(240, 248, 255, 0.14)");
      shadeG.addColorStop(1, "rgba(37, 99, 235, 0.28)");
      ctx.fillStyle = shadeG;
      ctx.beginPath();
      ctx.ellipse(fx, fy, frx, fry, -0.18, 0, Math.PI * 2);
      ctx.fill();

      // Crisp crust micro-ridge highlight on windward slope
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(fx - frx * 0.65, fy - fry * 0.15);
      ctx.quadraticCurveTo(fx - frx * 0.1, fy - fry * 0.72, fx + frx * 0.45, fy - fry * 0.25);
      ctx.stroke();
    }
    ctx.restore();

    // Dual rim light along the sculpted snow ridge: cool sky edge in troughs + warm golden crest rim
    ctx.save();
    ctx.strokeStyle = "rgba(147, 197, 253, 0.58)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(frontTop[0].x, frontTop[0].y + 1.1);
    for (var rf1 = 1; rf1 < frontTop.length; rf1++) ctx.lineTo(frontTop[rf1].x, frontTop[rf1].y + 1.1);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(backTop[0].x, backTop[0].y + 0.5);
    for (var t2 = 1; t2 < backTop.length; t2++) ctx.lineTo(backTop[t2].x, backTop[t2].y + 0.5);
    ctx.stroke();

    if (withGarland) {
      var warmRimG = ctx.createLinearGradient(padX, 0, w - padX, 0);
      warmRimG.addColorStop(0, "rgba(254, 240, 138, 0.18)");
      warmRimG.addColorStop(0.25, "rgba(254, 240, 138, 0.58)");
      warmRimG.addColorStop(0.5, "rgba(255, 251, 235, 0.72)");
      warmRimG.addColorStop(0.75, "rgba(254, 240, 138, 0.58)");
      warmRimG.addColorStop(1, "rgba(254, 240, 138, 0.18)");
      ctx.strokeStyle = warmRimG;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(frontTop[0].x, frontTop[0].y + 0.2);
      for (var rf2 = 1; rf2 < frontTop.length; rf2++) ctx.lineTo(frontTop[rf2].x, frontTop[rf2].y + 0.2);
      ctx.stroke();
    }
    ctx.restore();

    if (snowTwinklesOut) {
      var twCount = Math.max(6, Math.min(18, Math.floor(usableW / 50)));
      for (var tw = 0; tw < twCount; tw++) {
        var tx = padX + (0.06 + rng() * 0.88) * usableW;
        var tpIdx = Math.min(backTop.length - 1, Math.max(0, Math.floor((tx - padX) / step)));
        var prevPt = backTop[Math.max(0, tpIdx - 1)];
        var nextPt = backTop[Math.min(backTop.length - 1, tpIdx + 1)];
        var slopeVal = Math.max(-1, Math.min(1, (nextPt.y - prevPt.y) * 0.22));
        snowTwinklesOut.push({
          x: tx,
          y: backTop[tpIdx].y + 2.5 + rng() * 6,
          slope: slopeVal,
          phase: rng() * 6.28,
          speed: 2.2 + rng() * 2.8,
          r: 2.3 + rng() * 1.5
        });
      }
    }

    var bulbs = [];
    if (withGarland) {
      var stamps = getSpruceStamps();
      var swags = isSmall ? 2 : Math.max(3, Math.min(6, Math.round(usableW / 185)));
      var sag = compact ? 7.2 : 11.2;
      var yAnchor = borderY + 0.5;
      var xStart = padX + 8;
      var spanW = Math.max(20, usableW - 16);

      for (var s = 0; s < swags; s++) {
        var x1 = xStart + (s / swags) * spanW;
        var x2 = xStart + ((s + 1) / swags) * spanW;
        var mx = (x1 + x2) * 0.5;
        var cy = yAnchor + sag * 1.42;

        var sprigs = compact ? 10 : 14;
        for (var k = 0; k <= sprigs; k++) {
          var ku = k / sprigs;
          var omk = 1 - ku;
          var px = omk * omk * x1 + 2 * omk * ku * mx + ku * ku * x2;
          var py = omk * omk * yAnchor + 2 * omk * ku * cy + ku * ku * yAnchor;
          var tx = 2 * omk * (mx - x1) + 2 * ku * (x2 - mx);
          var ty = 2 * omk * (cy - yAnchor) + 2 * ku * (yAnchor - cy);
          var st = stamps[(k % 6) + 2] || stamps[2];
          if (st) {
            var sc = compact ? 0.25 : 0.33;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(Math.atan2(ty, tx) + (rng() - 0.5) * 0.42);
            ctx.scale(sc, sc * (k % 2 === 0 ? 1 : -1));
            ctx.drawImage(st, -20, -26, 72, 52);
            ctx.restore();
          }
        }

        // Subtle contact shadow + golden thread along card garland
        ctx.strokeStyle = "rgba(4, 16, 12, 0.44)";
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(x1, yAnchor + 1.2);
        ctx.quadraticCurveTo(mx, cy + 1.4, x2, yAnchor + 1.2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(253, 224, 71, 0.82)";
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(x1, yAnchor);
        ctx.quadraticCurveTo(mx, cy, x2, yAnchor);
        ctx.stroke();

        if (s > 0) {
          ctx.fillStyle = "rgba(3, 14, 10, 0.42)";
          ctx.beginPath();
          ctx.arc(x1, yAnchor + 1.6, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#e11d48";
          ctx.beginPath();
          ctx.arc(x1 - 2, yAnchor + 1, 2.0, 0, Math.PI * 2);
          ctx.arc(x1 + 2, yAnchor + 1, 2.0, 0, Math.PI * 2);
          ctx.fill();
        }

        var perSwag = isSmall ? 3 : 4;
        for (var b = 0; b < perSwag; b++) {
          var bt = (b + 0.5) / perSwag;
          var omt = 1 - bt;
          var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
          var by = omt * omt * yAnchor + 2 * omt * bt * cy + bt * bt * yAnchor;
          bulbs.push({
            x: bx,
            y: by + 3.8,
            tone: GARLAND_TONES[(s * 3 + b + seed) % GARLAND_TONES.length],
            phase: (s * 4.2 + b * 1.6) % 6.28,
            speed: 1.65 + ((b + s) % 3) * 0.55,
            r: compact ? 2.5 : 3.1
          });
        }
      }

      for (var bi = 0; bi < bulbs.length; bi++) {
        var bl = bulbs[bi];
        var pal = BULB_PAL[bl.tone] || BULB_PAL.gold;
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(bl.x - 1.4, bl.y - 4.4, 2.8, 2.2);
        ctx.fillStyle = "#facc15";
        ctx.fillRect(bl.x - 1.5, bl.y - 2.4, 3.0, 0.95);

        var bg = ctx.createRadialGradient(bl.x - 0.6, bl.y - 0.6, 0.3, bl.x, bl.y, bl.r * 1.24);
        bg.addColorStop(0, pal.core);
        bg.addColorStop(0.46, pal.mid);
        bg.addColorStop(1, pal.deep);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(bl.x, bl.y + 0.5, bl.r * 0.86, bl.r * 1.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (iciclesOut && iciclesOut.length > 0 && bulbs.length > 0) {
      for (var ii = 0; ii < iciclesOut.length; ii++) {
        var icObj = iciclesOut[ii];
        var bestB = -1;
        var bestDist = 110;
        for (var bj = 0; bj < bulbs.length; bj++) {
          var d = Math.abs(bulbs[bj].x - icObj.x);
          if (d < bestDist) {
            bestDist = d;
            bestB = bj;
          }
        }
        icObj.bulbIdx = bestB;
      }
    }

    ctx.restore();
    return bulbs;
  }

  function drawWindowFrostCorners(ctx, w, h, seed, compact, sparklesOut) {
    var rng = makeRng(seed + 77);
    var curCorner = null;
    var frostBoost = isExtremeFrost() ? 1.26 : isDeepFrost() ? 1.14 : isThawWeather() ? 0.72 : 1;
    var corners = [
      { ox: 0, oy: 0, sx: 1, sy: 1 },
      { ox: w, oy: 0, sx: -1, sy: 1 },
      { ox: 0, oy: h, sx: 1, sy: -1 },
      { ox: w, oy: h, sx: -1, sy: -1 }
    ];

    var edgeW = Math.min(22, w * 0.03 * frostBoost);
    var lG = ctx.createLinearGradient(0, 0, edgeW, 0);
    lG.addColorStop(0, "rgba(224,242,254," + (0.22 * frostBoost).toFixed(2) + ")");
    lG.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = lG;
    ctx.fillRect(0, 0, edgeW, h);

    var rG = ctx.createLinearGradient(w, 0, w - edgeW, 0);
    rG.addColorStop(0, "rgba(224,242,254," + (0.22 * frostBoost).toFixed(2) + ")");
    rG.addColorStop(1, "rgba(224,242,254,0)");
    ctx.fillStyle = rG;
    ctx.fillRect(w - edgeW, 0, edgeW, h);

    var drawFrostFrond = function (x, y, ang, len, curve, depth) {
      if (depth <= 0 || len < 3.5) return;
      var midAng = ang + curve * 0.48;
      var endAng = ang + curve;
      var cx = x + Math.cos(midAng) * len * 0.55;
      var cy = y + Math.sin(midAng) * len * 0.55;
      var ex = x + Math.cos(endAng) * len;
      var ey = y + Math.sin(endAng) * len;

      var shX = 0.85 * curCorner.sx;
      var shY = 1.05 * curCorner.sy;
      var lw = Math.max(0.36, depth * 0.34);

      ctx.strokeStyle = "rgba(6, 22, 54, " + Math.min(0.42, (0.12 + depth * 0.08) * frostBoost).toFixed(3) + ")";
      ctx.lineWidth = lw + 0.32;
      ctx.beginPath();
      ctx.moveTo(x + shX, y + shY);
      ctx.quadraticCurveTo(cx + shX, cy + shY, ex + shX, ey + shY);
      ctx.stroke();

      ctx.strokeStyle = "rgba(238, 250, 255, " + Math.min(0.68, (0.1 + depth * 0.12) * frostBoost).toFixed(3) + ")";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();

      if (depth >= 2) {
        var barbs = depth === 3 ? 6 : 4;
        for (var b = 1; b <= barbs; b++) {
          var bu = b / (barbs + 0.5);
          var omb = 1 - bu;
          var bx = omb * omb * x + 2 * omb * bu * cx + bu * bu * ex;
          var by = omb * omb * y + 2 * omb * bu * cy + bu * bu * ey;
          var bLen = len * (0.34 - bu * 0.16) * (0.75 + rng() * 0.4);
          var bAng = ang + curve * bu;
          var lx1 = bx + Math.cos(bAng + 0.85) * bLen;
          var ly1 = by + Math.sin(bAng + 0.85) * bLen;
          var lx2 = bx + Math.cos(bAng - 0.85) * bLen;
          var ly2 = by + Math.sin(bAng - 0.85) * bLen;

          ctx.strokeStyle = "rgba(6, 22, 54, " + Math.min(0.28, (0.08 + (1 - bu) * 0.1) * frostBoost).toFixed(3) + ")";
          ctx.lineWidth = 0.62;
          ctx.beginPath();
          ctx.moveTo(bx + shX * 0.75, by + shY * 0.75);
          ctx.lineTo(lx1 + shX * 0.75, ly1 + shY * 0.75);
          ctx.moveTo(bx + shX * 0.75, by + shY * 0.75);
          ctx.lineTo(lx2 + shX * 0.75, ly2 + shY * 0.75);
          ctx.stroke();

          ctx.strokeStyle = "rgba(228, 246, 255, " + Math.min(0.52, (0.12 + (1 - bu) * 0.18) * frostBoost).toFixed(3) + ")";
          ctx.lineWidth = 0.48;
          ctx.beginPath();
          ctx.moveTo(bx, by); ctx.lineTo(lx1, ly1);
          ctx.moveTo(bx, by); ctx.lineTo(lx2, ly2);
          ctx.stroke();
        }
      }

      var subLen = len * (0.5 + rng() * 0.12);
      var b1x = 0.36 * x + 0.48 * cx + 0.16 * ex;
      var b1y = 0.36 * y + 0.48 * cy + 0.16 * ey;
      drawFrostFrond(b1x, b1y, midAng + 0.72, subLen * 0.65, curve * 0.6, depth - 1);
      drawFrostFrond(b1x, b1y, midAng - 0.72, subLen * 0.65, -curve * 0.6, depth - 1);
    };

    var drawMicroCrack = function (x, y, ang, len, depth) {
      if (depth <= 0 || len < 6) return;
      var cx = x, cy = y, ca = ang;
      var pts = [{ x: cx, y: cy }];
      for (var s = 0; s < 3; s++) {
        var sl = (len / 3) * (0.75 + rng() * 0.45);
        ca += (rng() - 0.5) * 0.5;
        cx += Math.cos(ca) * sl;
        cy += Math.sin(ca) * sl;
        pts.push({ x: cx, y: cy });
      }

      var cShX = 0.75 * curCorner.sx;
      var cShY = 0.95 * curCorner.sy;
      ctx.strokeStyle = "rgba(4, 16, 38, " + (0.24 + depth * 0.08).toFixed(3) + ")";
      ctx.lineWidth = depth * 0.48;
      ctx.beginPath();
      ctx.moveTo(pts[0].x + cShX, pts[0].y + cShY);
      for (var p1 = 1; p1 < pts.length; p1++) ctx.lineTo(pts[p1].x + cShX, pts[p1].y + cShY);
      ctx.stroke();

      ctx.strokeStyle = "rgba(244, 250, 255, " + (0.3 + depth * 0.13).toFixed(3) + ")";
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
          r: 3.8
        });
        drawMicroCrack(fk.x, fk.y, ca + (rng() > 0.5 ? 0.62 : -0.62), len * 0.54, depth - 1);
      }
      drawMicroCrack(cx, cy, ca + (rng() - 0.5) * 0.35, len * 0.58, depth - 1);
    };

    var reach = Math.max(54, Math.min(compact ? 112 : 148, Math.min(w, h) * (compact ? 0.25 : 0.28) * frostBoost));
    var frondAngles = isDeepFrost() ? [0.12, 0.36, 0.62, 0.88, 1.15, 1.4] : [0.14, 0.42, 0.72, 1.04, 1.36];

    for (var ci = 0; ci < corners.length; ci++) {
      var co = corners[ci];
      curCorner = co;
      var lr = ci >= 2 ? reach * 0.88 : reach;

      ctx.save();
      ctx.translate(co.ox, co.oy);
      ctx.scale(co.sx, co.sy);

      var fog = ctx.createRadialGradient(0, 0, 2, 0, 0, lr * 1.18);
      fog.addColorStop(0, "rgba(236, 248, 255, " + Math.min(0.62, 0.48 * frostBoost).toFixed(2) + ")");
      fog.addColorStop(0.34, "rgba(186, 230, 253, " + Math.min(0.3, 0.2 * frostBoost).toFixed(2) + ")");
      fog.addColorStop(0.72, "rgba(147, 197, 253, 0.05)");
      fog.addColorStop(1, "rgba(147, 197, 253, 0)");
      ctx.fillStyle = fog;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, lr * 1.18, 0, Math.PI * 0.5);
      ctx.closePath();
      ctx.fill();

      for (var fc = 0; fc < 5; fc++) {
        var fa = (fc + 0.3 + rng() * 0.4) * (Math.PI * 0.5 / 5);
        var fd = lr * (0.08 + rng() * 0.24);
        var fx = Math.cos(fa) * fd;
        var fy = Math.sin(fa) * fd;
        var fr = 5.5 + rng() * 9;
        ctx.fillStyle = "rgba(255, 255, 255, " + (0.06 + rng() * 0.08).toFixed(3) + ")";
        ctx.strokeStyle = "rgba(240, 249, 255, " + (0.16 + rng() * 0.14).toFixed(3) + ")";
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

      var grains = Math.floor(lr * 2.5 * frostBoost);
      for (var g = 0; g < grains; g++) {
        var dist = Math.pow(rng(), 1.85) * lr;
        var a = rng() * Math.PI * 0.5;
        var ga = (1 - dist / lr) * (0.2 + rng() * 0.48);
        ctx.fillStyle = "rgba(245,251,255," + ga.toFixed(3) + ")";
        ctx.fillRect(Math.cos(a) * dist, Math.sin(a) * dist, 1.2, 1.2);
      }

      for (var f = 0; f < frondAngles.length; f++) {
        var curveDir = f % 2 === 0 ? 0.24 : -0.24;
        drawFrostFrond(2, 2, frondAngles[f] + (rng() - 0.5) * 0.07, lr * (0.4 + rng() * 0.28), curveDir, 3);
      }

      drawMicroCrack(0, 6 + rng() * 10, 0.36 + rng() * 0.24, lr * 0.46, 2);
      drawMicroCrack(8 + rng() * 12, 0, 1.05 + rng() * 0.24, lr * 0.44, 2);
      ctx.restore();
    }

    return reach;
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
    var artStaticBuf = null, capStaticBuf = null;
    try {
      artCtx = artCanvas.getContext("2d");
      glintCtx = glintCanvas.getContext("2d");
      capCtx = capCanvas.getContext("2d");
    } catch (_) { return null; }
    if (!artCtx || !glintCtx || !capCtx) return null;

    var w = 0, h = 0, cw = 0, ch = 0, dpr = 1, lastSpawn = 0, lastThawAdd = 0, nextDripAt = 0, lastTickTs = 0;
    var frostReach = 120, frostGrow = 1, frostGrowStarted = false, frostGrowStartMs = 0;
    var sparkles = [], capSparkles = [], capIcicles = [], snowTwinkles = [], capBulbs = [], bgTrees = [];
    var drops = [], meltSpots = [], thawDew = [], thawDrips = [];
    var cursorX = -999, cursorY = -999, isHovered = false, isVisible = false, frostDirty = false;

    var paintStaticCapGlow = function () {
      if (!capStaticBuf || !cw || !ch) return;
      capCtx.clearRect(0, 0, cw, ch);
      capCtx.drawImage(capStaticBuf, 0, 0, cw, ch);
      if (capBulbs.length > 0) {
        capCtx.save();
        capCtx.globalCompositeOperation = "lighter";
        var baseA = isEveningScene() ? 0.78 : 0.64;
        var sssA = isEveningScene() ? 0.42 : 0.28;
        for (var b = 0; b < capBulbs.length; b++) {
          var bl = capBulbs[b];
          stampGlowSprite(capCtx, bl.tone, bl.x, bl.y - 6.8, bl.r * 4.4, sssA);
          stampGlowSprite(capCtx, bl.tone, bl.x, bl.y, bl.r * 3.8, baseA);
        }
        capCtx.restore();
      }
    };

    var paintBgTreesWithVignette = function (t, dt) {
      if (!treeCtx || !w || !h || bgTrees.length === 0) return;
      treeCtx.clearRect(0, 0, w, h);
      for (var bt = 0; bt < bgTrees.length; bt++) {
        paintTreeLiveLights(treeCtx, bgTrees[bt].tree, bgTrees[bt].x, bgTrees[bt].y, t, bgTrees[bt].alpha, 0, 0, 0, dt || 0.016, -1);
      }
      var vig = treeCtx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.12, w * 0.5, h * 0.5, w * 0.52);
      vig.addColorStop(0, "rgba(7, 16, 41, 0.36)");
      vig.addColorStop(0.62, "rgba(7, 16, 41, 0.16)");
      vig.addColorStop(1, "rgba(7, 16, 41, 0)");
      treeCtx.fillStyle = vig;
      treeCtx.fillRect(0, 0, w, h);
    };

    var compositeFrost = function () {
      if (!artStaticBuf || !w || !h) return;
      artCtx.clearRect(0, 0, w, h);

      var isCold = activeSeason === "winter" || activeSeason === "newyear";
      if (!config.lightTopOnly && isCold && frostGrow < 0.995) {
        var eased = 1 - Math.pow(1 - Math.max(0, Math.min(1, frostGrow)), 3);
        var rad = frostReach * 1.42 * eased;
        if (rad > 2) {
          artCtx.save();
          artCtx.beginPath();
          artCtx.moveTo(0, 0); artCtx.arc(0, 0, rad, 0, Math.PI * 2);
          artCtx.moveTo(w, 0); artCtx.arc(w, 0, rad, 0, Math.PI * 2);
          artCtx.moveTo(0, h); artCtx.arc(0, h, rad, 0, Math.PI * 2);
          artCtx.moveTo(w, h); artCtx.arc(w, h, rad, 0, Math.PI * 2);
          artCtx.clip();
          artCtx.drawImage(artStaticBuf, 0, 0, w, h);
          artCtx.restore();
        }
      } else {
        artCtx.drawImage(artStaticBuf, 0, 0, w, h);
      }

      if (meltSpots.length === 0) return;

      artCtx.save();
      artCtx.globalCompositeOperation = "destination-out";
      for (var i = 0; i < meltSpots.length; i++) {
        var ms = meltSpots[i];
        var mg = artCtx.createRadialGradient(ms.x, ms.y, ms.r * 0.14, ms.x, ms.y, ms.r);
        mg.addColorStop(0, "rgba(0,0,0," + (ms.life * 0.92).toFixed(3) + ")");
        mg.addColorStop(0.54, "rgba(0,0,0," + (ms.life * 0.56).toFixed(3) + ")");
        mg.addColorStop(0.84, "rgba(0,0,0," + (ms.life * 0.16).toFixed(3) + ")");
        mg.addColorStop(1, "rgba(0,0,0,0)");
        artCtx.fillStyle = mg;
        artCtx.beginPath();
        artCtx.arc(ms.x, ms.y, ms.r, 0, Math.PI * 2);
        artCtx.fill();

        var lx = ms.x + ms.ox;
        var ly = ms.y + ms.oy;
        var lr = ms.r * 0.72;
        var mg2 = artCtx.createRadialGradient(lx, ly, lr * 0.1, lx, ly, lr);
        mg2.addColorStop(0, "rgba(0,0,0," + (ms.life * 0.68).toFixed(3) + ")");
        mg2.addColorStop(0.7, "rgba(0,0,0," + (ms.life * 0.22).toFixed(3) + ")");
        mg2.addColorStop(1, "rgba(0,0,0,0)");
        artCtx.fillStyle = mg2;
        artCtx.beginPath();
        artCtx.arc(lx, ly, lr, 0, Math.PI * 2);
        artCtx.fill();
      }
      artCtx.restore();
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

      artStaticBuf = doc.createElement("canvas");
      artStaticBuf.width = artCanvas.width;
      artStaticBuf.height = artCanvas.height;
      var asCtx = artStaticBuf.getContext("2d");
      if (asCtx) asCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      glintCanvas.width = Math.floor(w * dpr);
      glintCanvas.height = Math.floor(h * dpr);
      glintCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      glintCtx.clearRect(0, 0, w, h);

      var capRect = capCanvas.getBoundingClientRect();
      cw = Math.max(10, Math.floor(capRect.width || w + 4));
      ch = Math.max(30, Math.floor(capRect.height || (config.compact ? 56 : 70)));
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
      capIcicles = [];
      snowTwinkles = [];
      capBulbs = [];
      bgTrees = [];
      meltSpots = [];
      thawDew = [];
      thawDrips = [];
      frostDirty = false;

      var isCold = activeSeason === "winter" || activeSeason === "newyear";
      if (isCold) {
        if (!config.lightTopOnly && asCtx) {
          frostReach = drawWindowFrostCorners(asCtx, w, h, config.seed, config.compact, sparkles) || 120;
          if (!frostGrowStarted && isHighActive()) {
            frostGrow = isVisible ? 0.02 : 0;
            if (isVisible) {
              frostGrowStarted = true;
              frostGrowStartMs = performance.now();
            }
          } else {
            frostGrow = 1;
          }
          compositeFrost();
        }
        if (csCtx) {
          capBulbs = drawTopEdgeSnowAndGarland(
            csCtx, cw, ch, config.seed,
            config.compact || config.lightTopOnly,
            activeSeason === "newyear" && config.garland,
            capSparkles,
            snowTwinkles,
            capIcicles
          );
          paintStaticCapGlow();
        }
        capCanvas.classList.add("is-ready");
      } else {
        frostGrow = 1;
        capCanvas.classList.remove("is-ready");
        if (!config.lightTopOnly && asCtx) {
          if (activeSeason === "spring") drawSpringBlossomCorners(asCtx, w, h, config.seed);
          else if (activeSeason === "summer") drawSummerDewAndFoliage(asCtx, w, h, config.seed, sparkles);
          else if (activeSeason === "autumn") drawAutumnLeafCorners(asCtx, w);
          artCtx.drawImage(artStaticBuf, 0, 0, w, h);
        }
      }

      if (treeCanvas && treeCtx) {
        treeCanvas.width = Math.floor(w * dpr);
        treeCanvas.height = Math.floor(h * dpr);
        treeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        treeCtx.clearRect(0, 0, w, h);

        if (isCold && w >= 920) {
          var isTallCard = h >= 340;
          var th = isTallCard ? Math.min(h * 0.54, 255) : Math.min(h * 0.82, 205);
          var tw = th * 0.68;
          var deco = activeSeason === "newyear";
          var padSide = 4;
          var leftTree = createTreeModel(tw, th, deco, config.seed + 501, isTallCard, false);
          var rightTree = createTreeModel(tw * 0.94, th * 0.94, deco, config.seed + 709, isTallCard, false);
          if (leftTree) {
            bgTrees.push({
              tree: leftTree,
              x: padSide,
              y: h - th - 2,
              alpha: isTallCard ? (deco ? 0.68 : 0.48) : (deco ? 0.56 : 0.38)
            });
          }
          if (rightTree) {
            bgTrees.push({
              tree: rightTree,
              x: w - tw * 0.94 - padSide,
              y: h - th * 0.94 - 2,
              alpha: isTallCard ? (deco ? 0.66 : 0.46) : (deco ? 0.54 : 0.36)
            });
          }
          paintBgTreesWithVignette(0, 0.016);
        }
      }
      artCanvas.classList.add("is-ready");
    };

    var needsLiveLoop = function () {
      if (!isAnimActive() || !isVisible || doc.hidden) return false;
      if (isHighActive()) {
        return (
          frostGrow < 1 ||
          drops.length > 0 ||
          meltSpots.length > 0 ||
          thawDew.length > 0 ||
          thawDrips.length > 0 ||
          isHovered ||
          scrollGlintEnergy > 0.02 ||
          capBulbs.length > 0 ||
          capSparkles.length > 0 ||
          snowTwinkles.length > 0 ||
          bgTrees.length > 0
        );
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
      var dt = lastTickTs ? Math.min(0.05, Math.max(0.008, (ts - lastTickTs) / 1000)) : 0.016;
      lastTickTs = ts;
      var high = isHighActive();
      var eveBoost = isEveningScene() ? 1.22 : 1;
      var isCold = activeSeason === "newyear" || activeSeason === "winter";
      var bulbLits = [];

      if (capStaticBuf && isCold) {
        capCtx.clearRect(0, 0, cw, ch);
        capCtx.drawImage(capStaticBuf, 0, 0, cw, ch);
        capCtx.save();
        capCtx.globalCompositeOperation = "lighter";

        for (var b = 0; b < capBulbs.length; b++) {
          var bl = capBulbs[b];
          var pulse = 0.36 + 0.64 * Math.pow(0.5 + 0.5 * Math.sin(t * bl.speed + bl.phase), 2);
          var boost = 0;
          if (high && isHovered) {
            var bdx = bl.x - cursorX, bdy = bl.y - (cursorY + 20);
            var bd = Math.sqrt(bdx * bdx + bdy * bdy);
            if (bd < 95) boost = (1 - bd / 95) * 0.65;
          }
          var totalLit = pulse + boost;
          bulbLits.push(totalLit);

          var sssR = bl.r * (4.1 + totalLit * 2.1) * eveBoost;
          var sssA = (0.2 + totalLit * 0.36) * eveBoost;
          stampGlowSprite(capCtx, bl.tone, bl.x, bl.y - 6.8, sssR, sssA);

          var hr = bl.r * (3.0 + totalLit * 2.8) * eveBoost;
          stampGlowSprite(capCtx, bl.tone, bl.x, bl.y, hr, (0.52 + totalLit * 0.42) * eveBoost);
          if (high && totalLit > 0.85) {
            stampFlareSprite(capCtx, bl.tone, bl.x, bl.y, bl.r * 9.0 * eveBoost, (totalLit - 0.85) * 2.8);
          }
        }

        if (high && capIcicles.length > 0 && capBulbs.length > 0) {
          for (var icI = 0; icI < capIcicles.length; icI++) {
            var ic = capIcicles[icI];
            if (ic.bulbIdx < 0 || ic.bulbIdx >= capBulbs.length) continue;
            var nBulb = capBulbs[ic.bulbIdx];
            var nLit = bulbLits[ic.bulbIdx] || 0.4;
            var nPal = BULB_PAL[nBulb.tone] || BULB_PAL.gold;
            var refA = Math.min(0.68, (0.14 + nLit * 0.34) * eveBoost);
            var refG = capCtx.createLinearGradient(ic.x, ic.topY, ic.tipX, ic.tipY);
            refG.addColorStop(0, "rgba(" + nPal.rgb + "," + (refA * 0.82).toFixed(3) + ")");
            refG.addColorStop(0.55, "rgba(" + nPal.rgb + "," + (refA * 0.44).toFixed(3) + ")");
            refG.addColorStop(1, "rgba(255,255,255," + (refA * 0.92).toFixed(3) + ")");
            capCtx.fillStyle = refG;
            capCtx.beginPath();
            capCtx.moveTo(ic.x - ic.halfBase * 0.56, ic.topY + 1);
            capCtx.lineTo(ic.x + ic.halfBase * 0.56, ic.topY + 1);
            capCtx.lineTo(ic.tipX, ic.tipY - 0.5);
            capCtx.closePath();
            capCtx.fill();
          }
        }

        if (high) {
          capCtx.globalAlpha = 1;
          var viewSlope = isHovered
            ? (cursorX / Math.max(1, cw) - 0.5) * 2
            : Math.sin(scrollAnglePos * Math.PI * 2 + t * 0.4);
          var crustWaveX = scrollGlintEnergy > 0.03 ? scrollAnglePos * (cw + 120) - 60 : -999;

          for (var st = 0; st < snowTwinkles.length; st++) {
            var sw = snowTwinkles[st];
            var spark = Math.pow(0.5 + 0.5 * Math.sin(t * sw.speed + sw.phase), 6);
            var angleMatch = Math.max(0, 1 - Math.abs((sw.slope || 0) - viewSlope * 0.85) * 1.15);
            if (crustWaveX > -40) {
              var cwDist = Math.abs(sw.x - crustWaveX);
              if (cwDist < 120) {
                spark = Math.max(spark, (1 - cwDist / 120) * (0.45 + angleMatch * 0.55) * scrollGlintEnergy);
              }
            }
            if (isHovered && cursorY < 75) {
              var hDist = Math.abs(sw.x - cursorX);
              if (hDist < 110) {
                spark = Math.max(spark, (1 - hDist / 110) * (0.4 + angleMatch * 0.6) * 0.95);
              }
            }
            if (spark > 0.24) {
              if (spark > 0.72) {
                drawPrismaticGlint(capCtx, sw.x, sw.y, sw.r * (0.65 + spark * 0.95), spark * 0.94);
              } else {
                drawStarGlint(capCtx, sw.x, sw.y, sw.r * (0.6 + spark * 0.9), "rgba(255,255,255," + (spark * 0.94).toFixed(3) + ")", 4);
              }
            }
          }

          if (capSparkles.length > 0) {
            var sweepPhase = (t * 0.21 + config.seed * 0.017) % 1;
            var sweepX = sweepPhase < 0.45 ? (sweepPhase / 0.45) * (cw + 120) - 60 : -999;
            var scrollSweepX = scrollGlintEnergy > 0.03 ? scrollAnglePos * (cw + 100) - 50 : -999;

            for (var cs = 0; cs < capSparkles.length; cs++) {
              var csp = capSparkles[cs];
              var glintAmt = 0;
              if (sweepX > -50) {
                var sDist = Math.abs(csp.x - sweepX);
                if (sDist < 55) glintAmt = Math.max(glintAmt, (1 - sDist / 55) * 0.84);
              }
              if (scrollSweepX > -50) {
                var scDist = Math.abs(csp.x - scrollSweepX);
                if (scDist < 95) glintAmt = Math.max(glintAmt, (1 - scDist / 95) * scrollGlintEnergy * 0.98);
              }
              if (isHovered && cursorY < 80) {
                var cdx = Math.abs(csp.x - cursorX);
                if (cdx < 135) glintAmt = Math.max(glintAmt, (1 - cdx / 135) * 0.96);
              }
              if (glintAmt > 0.08) {
                drawPrismaticGlint(capCtx, csp.x, csp.y, csp.r * (0.85 + glintAmt * 1.15), glintAmt);
              }
            }

            if (isThawWeather() && ts > nextDripAt) {
              nextDripAt = ts + 2200 + Math.random() * 3400;
              var pick = capSparkles[Math.floor(Math.random() * capSparkles.length)];
              if (pick) {
                thawDrips.push({
                  x: pick.x,
                  y: pick.y,
                  vy: 0.25,
                  r: 1.55 + Math.random() * 0.65,
                  life: 1
                });
              }
            }
          }
        }
        capCtx.restore();
      }

      if (!high) return;

      glintCtx.clearRect(0, 0, w, h);

      if (!config.lightTopOnly && isCold && capIcicles.length > 0) {
        var topOff = config.compact ? 18 : 22;
        var scrollShift = (scrollAnglePos - 0.5) * 14;
        glintCtx.save();
        glintCtx.globalCompositeOperation = "lighter";
        for (var ci = 0; ci < capIcicles.length; ci += 2) {
          var cic = capIcicles[ci];
          var cyBase = cic.tipY - topOff + 7;
          if (cyBase < 3 || cyBase > 54) continue;
          var cRgb = "186,230,253";
          var cPow = 0.48 + 0.32 * Math.sin(t * 2.2 + ci * 1.3);
          if (cic.bulbIdx >= 0 && cic.bulbIdx < capBulbs.length) {
            var cb = capBulbs[cic.bulbIdx];
            var cp2 = BULB_PAL[cb.tone] || BULB_PAL.gold;
            cRgb = cp2.rgb;
            cPow = 0.35 + (bulbLits[cic.bulbIdx] || 0.5) * 0.65;
          }
          var cx = cic.tipX - (config.compact ? 2 : 4) + scrollShift + Math.sin(t * 1.9 + ci) * 2.6;
          var ca = Math.min(0.24, (0.08 + cPow * 0.12) * eveBoost + scrollGlintEnergy * 0.08);
          var crx = 6.5 + cic.halfBase * 2.1;
          var cry = 2.6 + cic.halfBase * 0.55;
          var cg = glintCtx.createRadialGradient(cx, cyBase, 0.5, cx, cyBase, crx);
          cg.addColorStop(0, "rgba(255,255,255," + (ca * 0.9).toFixed(3) + ")");
          cg.addColorStop(0.45, "rgba(" + cRgb + "," + (ca * 0.65).toFixed(3) + ")");
          cg.addColorStop(1, "rgba(" + cRgb + ",0)");
          glintCtx.fillStyle = cg;
          glintCtx.beginPath();
          glintCtx.ellipse(cx, cyBase, crx, cry, Math.sin(t + ci) * 0.14, 0, Math.PI * 2);
          glintCtx.fill();
        }
        glintCtx.restore();
      }

      if (!config.lightTopOnly && isCold && frostGrow < 1) {
        if (!frostGrowStarted) {
          frostGrowStarted = true;
          frostGrowStartMs = ts;
        }
        var rawProg = Math.min(1, (ts - frostGrowStartMs) / 1450);
        frostGrow = rawProg;
        compositeFrost();

        if (frostGrow < 0.98) {
          var easedR = frostReach * 1.38 * (1 - Math.pow(1 - frostGrow, 3));
          var edgeAlpha = Math.sin(frostGrow * Math.PI) * 0.82;
          var cornerPts = [
            { x: 0, y: 0, sx: 1, sy: 1 },
            { x: w, y: 0, sx: -1, sy: 1 },
            { x: 0, y: h, sx: 1, sy: -1 },
            { x: w, y: h, sx: -1, sy: -1 }
          ];
          glintCtx.save();
          glintCtx.globalCompositeOperation = "lighter";
          for (var cr = 0; cr < cornerPts.length; cr++) {
            var cp = cornerPts[cr];
            for (var spk = 0; spk < 3; spk++) {
              var ang = 0.24 + spk * 0.54 + Math.sin(t * 4 + cr + spk) * 0.08;
              var gx = cp.x + cp.sx * Math.cos(ang) * easedR;
              var gy = cp.y + cp.sy * Math.sin(ang) * easedR;
              drawPrismaticGlint(glintCtx, gx, gy, 3.2 + (spk % 2) * 1.4, edgeAlpha);
            }
          }
          glintCtx.restore();
        }
      }

      if (thawDrips.length > 0) {
        var aliveDrips = [];
        for (var td = 0; td < thawDrips.length; td++) {
          var dr = thawDrips[td];
          dr.y += dr.vy;
          dr.vy = Math.min(4.2, dr.vy + 0.14);
          dr.life -= 0.016;
          if (dr.life > 0.04 && dr.y < h + 10) {
            var gy = dr.y - (config.compact ? 18 : 22);
            if (gy > 0) {
              glintCtx.fillStyle = "rgba(224, 242, 254, " + (dr.life * 0.86).toFixed(3) + ")";
              glintCtx.beginPath();
              glintCtx.ellipse(dr.x, gy, dr.r * 0.85, dr.r * 1.65, 0, 0, Math.PI * 2);
              glintCtx.fill();
              glintCtx.fillStyle = "rgba(255, 255, 255, " + dr.life.toFixed(3) + ")";
              glintCtx.beginPath();
              glintCtx.arc(dr.x - 0.35, gy - dr.r * 0.5, dr.r * 0.38, 0, Math.PI * 2);
              glintCtx.fill();
            }
            aliveDrips.push(dr);
          }
        }
        thawDrips = aliveDrips;
      }

      if (!config.lightTopOnly && (meltSpots.length > 0 || frostDirty)) {
        var nextMelt = [];
        for (var mi = 0; mi < meltSpots.length; mi++) {
          var ms = meltSpots[mi];
          ms.r = Math.min(ms.maxR, ms.r + 0.62);
          ms.life -= 0.0046;
          if (ms.life > 0.02) nextMelt.push(ms);
        }
        meltSpots = nextMelt;
        compositeFrost();
        frostDirty = meltSpots.length > 0;
      }

      if (thawDew.length > 0) {
        var aliveDew = [];
        for (var dw = 0; dw < thawDew.length; dw++) {
          var dd = thawDew[dw];
          dd.y += dd.vy;
          dd.vy = Math.min(0.32, dd.vy + 0.004);
          dd.life -= dd.decay;
          if (dd.life > 0.03 && dd.y < h - 4) {
            var da = Math.min(1, dd.life * 1.2);
            glintCtx.fillStyle = "rgba(186, 230, 253, " + (da * 0.58).toFixed(3) + ")";
            glintCtx.beginPath();
            glintCtx.ellipse(dd.x, dd.y, dd.r * 0.85, dd.r * 1.25, 0, 0, Math.PI * 2);
            glintCtx.fill();
            glintCtx.fillStyle = "rgba(255, 255, 255, " + (da * 0.92).toFixed(3) + ")";
            glintCtx.beginPath();
            glintCtx.arc(dd.x - dd.r * 0.25, dd.y - dd.r * 0.32, Math.max(0.45, dd.r * 0.34), 0, Math.PI * 2);
            glintCtx.fill();
            aliveDew.push(dd);
          }
        }
        thawDew = aliveDew;
      }

      if (treeCtx && bgTrees.length > 0 && isCold) {
        paintBgTreesWithVignette(t, dt);
      }

      if (sparkles.length > 0 && (isHovered || scrollGlintEnergy > 0.04)) {
        glintCtx.save();
        glintCtx.globalCompositeOperation = "lighter";
        var scrollBandX = scrollAnglePos * w;
        for (var s = 0; s < sparkles.length; s++) {
          var sp = sparkles[s];
          var shine = 0;
          if (isHovered) {
            var sdx = sp.x - cursorX, sdy = sp.y - cursorY, d2 = sdx * sdx + sdy * sdy;
            if (d2 < 22000) shine = Math.max(shine, 1 - Math.sqrt(d2) / 148);
          }
          if (scrollGlintEnergy > 0.04) {
            var sbDist = Math.abs(sp.x - scrollBandX);
            if (sbDist < 120) shine = Math.max(shine, (1 - sbDist / 120) * scrollGlintEnergy * 0.88);
          }
          if (shine > 0.08) {
            var tw = 0.5 + 0.5 * Math.sin(t * 7 + s * 2.1);
            drawPrismaticGlint(glintCtx, sp.x, sp.y, sp.r * (0.85 + shine * 1.4) * (0.65 + tw * 0.45), shine * 0.92);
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
      return frostGrow < 1 || isHovered || scrollGlintEnergy > 0.04 || drops.length > 0 || meltSpots.length > 0 || thawDew.length > 0 || thawDrips.length > 0 ? 0 : 40;
    });

    var wake = function () {
      if (needsLiveLoop()) {
        lastTickTs = performance.now();
        loopTask.start();
      } else {
        loopTask.stop();
      }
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
        var inCorner = (cursorX <= 132 || cursorX >= rect.width - 132) && (cursorY <= 132 || cursorY >= rect.height - 132);
        if (!config.lightTopOnly && (activeSeason === "winter" || activeSeason === "newyear") && inCorner && now - lastThawAdd > 85) {
          lastThawAdd = now;
          meltSpots.push({
            x: cursorX,
            y: cursorY,
            ox: (Math.random() - 0.5) * 18,
            oy: (Math.random() - 0.5) * 14,
            r: 14,
            maxR: 36 + Math.random() * 14,
            life: 1
          });
          if (meltSpots.length > 12) meltSpots = meltSpots.slice(meltSpots.length - 12);

          for (var dw = 0; dw < 2; dw++) {
            thawDew.push({
              x: cursorX + (Math.random() - 0.5) * 26,
              y: cursorY + (Math.random() - 0.5) * 20,
              vy: 0.04 + Math.random() * 0.08,
              r: 1.15 + Math.random() * 1.25,
              life: 0.9 + Math.random() * 0.25,
              decay: 0.008 + Math.random() * 0.006
            });
          }
          if (thawDew.length > 28) thawDew = thawDew.slice(thawDew.length - 28);
          frostDirty = true;
        }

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
        if (isVisible) {
          if (!frostGrowStarted && frostGrow < 1 && isHighActive()) {
            frostGrowStarted = true;
            frostGrowStartMs = performance.now();
          }
          wake();
        } else {
          loopTask.stop();
        }
      }, { threshold: 0.06 }).observe(host);
    } else {
      isVisible = true;
      frostGrow = 1;
    }

    doc.addEventListener("visibilitychange", function () {
      if (doc.hidden) loopTask.stop();
      else wake();
    });

    return {
      sync: function () {
        loopTask.stop();
        drops = [];
        meltSpots = [];
        thawDew = [];
        thawDrips = [];
        renderStaticArt();
        wake();
      }
    };
  }

  function buildGarlandController() {
    var header = doc.querySelector(".site-header");
    if (!header) return null;

    var container = null, canvas = null, ctx = null, staticBuf = null, bowBaseSprite = null;
    var w = 0, h = 128, dpr = 1;
    var bulbs = [], icicleGlints = [], ribbonTwinkles = [], sparks = [], bowJoints = [];
    var lastTs = 0, lastMoveX = 0, lastMoveTs = 0;
    var hoverX = -999, hoverY = -999, pointerBound = false, scrollBound = false;
    var lastScrollY = win.scrollY || 0, lastScrollTs = 0;
    var archOffsetY = 0, archVelY = 0;
    var celebWave = { active: false, startMs: 0, duration: 2200 };

    var drawVelvetBowBase = function (c, jx, jy, sc, snowLv) {
      c.save();
      c.translate(jx, jy);
      c.scale(sc, sc);

      drawHollyLeaf(c, -2, 3, 2.52, 0.92);
      drawHollyLeaf(c, 2, 3, 0.62, 0.92);
      drawHollyLeaf(c, -1, -2, -2.5, 0.72);
      drawHollyLeaf(c, 1, -2, -0.64, 0.72);

      var lG = c.createLinearGradient(-14, -7, 0, 5);
      lG.addColorStop(0, "#fda4af");
      lG.addColorStop(0.32, "#e11d48");
      lG.addColorStop(0.76, "#9f1239");
      lG.addColorStop(1, "#4c0519");
      c.fillStyle = lG;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(-6.5, -7.8, -15.5, -6.2, -14.2, 0.8);
      c.bezierCurveTo(-12.6, 6.8, -4.5, 4.8, 0, 1.8);
      c.closePath();
      c.fill();

      var rG = c.createLinearGradient(14, -7, 0, 5);
      rG.addColorStop(0, "#fda4af");
      rG.addColorStop(0.32, "#e11d48");
      rG.addColorStop(0.76, "#9f1239");
      rG.addColorStop(1, "#4c0519");
      c.fillStyle = rG;
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(6.5, -7.8, 15.5, -6.2, 14.2, 0.8);
      c.bezierCurveTo(12.6, 6.8, 4.5, 4.8, 0, 1.8);
      c.closePath();
      c.fill();

      c.strokeStyle = "rgba(254, 240, 138, 0.86)";
      c.lineWidth = 0.85;
      c.beginPath();
      c.moveTo(-11.8, 0.2); c.quadraticCurveTo(-6.5, -3.0, -2, 0.2);
      c.moveTo(11.8, 0.2); c.quadraticCurveTo(6.5, -3.0, 2, 0.2);
      c.stroke();

      if (snowLv >= 2) {
        c.fillStyle = "rgba(248, 252, 255, 0.95)";
        c.beginPath();
        c.ellipse(-8.6, -4.6, 4.4, 1.5, -0.22, 0, Math.PI * 2);
        c.ellipse(8.6, -4.6, 4.4, 1.5, 0.22, 0, Math.PI * 2);
        c.fill();
      } else if (snowLv === 1) {
        c.strokeStyle = "rgba(244, 251, 255, 0.78)";
        c.lineWidth = 1.15;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(-11.4, -3.6); c.quadraticCurveTo(-8.2, -5.6, -5.2, -4.2);
        c.moveTo(5.2, -4.2); c.quadraticCurveTo(8.2, -5.6, 11.4, -3.6);
        c.stroke();
      }

      var berries = [{ dx: -3.6, dy: 1.8 }, { dx: 3.6, dy: 1.8 }, { dx: 0, dy: -1.6 }];
      for (var bo = 0; bo < berries.length; bo++) {
        var rx = berries[bo].dx, ry = berries[bo].dy;
        var bg = c.createRadialGradient(rx - 1.0, ry - 1.0, 0.3, rx, ry, 3.6);
        bg.addColorStop(0, "#ffffff");
        bg.addColorStop(0.28, "#fb7185");
        bg.addColorStop(0.82, "#be123c");
        bg.addColorStop(1, "#4c0519");
        c.fillStyle = bg;
        c.beginPath();
        c.arc(rx, ry, 3.25, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    var bakeBowBaseSprite = function (sc, snowLv) {
      var sw = Math.ceil(46 * sc);
      var sh = Math.ceil(36 * sc);
      var cx = sw * 0.5;
      var cy = sh * 0.5;
      var c = doc.createElement("canvas");
      c.width = Math.max(1, Math.floor(sw * dpr));
      c.height = Math.max(1, Math.floor(sh * dpr));
      var bCtx = c.getContext("2d");
      if (!bCtx) return null;
      bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawVelvetBowBase(bCtx, cx, cy, sc, snowLv);
      return { canvas: c, w: sw, h: sh, cx: cx, cy: cy };
    };

    var drawDynamicBowJoint = function (c, bj, yShift) {
      var bend = bj.angle * 0.42;
      var py = bj.y + (yShift || 0);
      var sc = bj.sc;

      // 1. Gently swinging pinecones nestled right behind the bow
      var coneSway = bj.angle * 0.24;
      c.save();
      c.translate(bj.x - 8.2 * sc, py + 2.2 * sc);
      c.rotate(coneSway);
      drawLayeredPinecone(c, 0, 4.6 * sc, 0.36, sc * 0.94);
      c.restore();

      c.save();
      c.translate(bj.x + 8.2 * sc, py + 2.2 * sc);
      c.rotate(coneSway * 0.92);
      drawLayeredPinecone(c, 0, 4.6 * sc, -0.36, sc * 0.94);
      c.restore();

      // 2. Dynamic velvet bow tails swaying in wind & scroll inertia
      c.save();
      c.translate(bj.x, py);
      c.scale(sc, sc);

      var drawTail = function (dir) {
        var sw = bend * 9.5;
        var tipX = dir * 12 + sw;
        var tipY = 18.8;
        var innerX = dir * 6.0 + sw * 0.85;
        var innerY = 16.2;
        var ctrlX = dir * 8.5 + sw * 0.5;
        var ctrlY = 11.4;

        var tg = c.createLinearGradient(0, 2, tipX, tipY);
        tg.addColorStop(0, "#be123c");
        tg.addColorStop(0.55, "#9f1239");
        tg.addColorStop(1, "#6b0824");
        c.fillStyle = tg;
        c.beginPath();
        c.moveTo(dir * 2.0, 2.2);
        c.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
        c.lineTo(innerX, innerY);
        c.quadraticCurveTo(dir * 3.8 + sw * 0.35, 10.0, dir * 0.5, 3.2);
        c.closePath();
        c.fill();

        c.strokeStyle = "rgba(254, 240, 138, 0.56)";
        c.lineWidth = 0.65;
        c.beginPath();
        c.moveTo(dir * 1.4, 3.2);
        c.quadraticCurveTo(dir * 6.2 + sw * 0.45, 10.6, (tipX + innerX) * 0.5, (tipY + innerY) * 0.5 - 0.6);
        c.stroke();
      };

      drawTail(-1);
      drawTail(1);
      c.restore();

      // 3. Crisp pre-baked bow loops, holly leaves, berries & snow dusting on top
      if (bowBaseSprite) {
        c.drawImage(bowBaseSprite.canvas, bj.x - bowBaseSprite.cx, py - bowBaseSprite.cy, bowBaseSprite.w, bowBaseSprite.h);
      }
    };

    var drawBraidedGoldenTinsel = function (sCtx, x1, topY, mx, cy, x2, isMobile, rng) {
      var segs = 46;
      var amp = isMobile ? 2.6 : 4.1;
      var freq = Math.PI * 9;

      // Contact shadow resting directly on the spruce needles
      sCtx.save();
      sCtx.strokeStyle = "rgba(2, 14, 10, 0.46)";
      sCtx.lineWidth = isMobile ? 3.8 : 5.4;
      sCtx.lineCap = "round";
      sCtx.beginPath();
      for (var sh = 0; sh <= segs; sh++) {
        var shu = sh / segs;
        var omsh = 1 - shu;
        var shx = omsh * omsh * x1 + 2 * omsh * shu * mx + shu * shu * x2;
        var shy = omsh * omsh * topY + 2 * omsh * shu * cy + shu * shu * topY + 2.4;
        if (sh === 0) sCtx.moveTo(shx, shy);
        else sCtx.lineTo(shx, shy);
      }
      sCtx.stroke();

      // Two intertwined helical strands (dark gold shadow strand + luminous highlight strand)
      var strandA = sCtx.createLinearGradient(x1, topY, x2, cy);
      strandA.addColorStop(0, "#78350f");
      strandA.addColorStop(0.28, "#d97706");
      strandA.addColorStop(0.55, "#fef08a");
      strandA.addColorStop(0.82, "#b45309");
      strandA.addColorStop(1, "#78350f");

      var strandB = sCtx.createLinearGradient(x1, topY, x2, cy);
      strandB.addColorStop(0, "#b45309");
      strandB.addColorStop(0.24, "#fef9c3");
      strandB.addColorStop(0.5, "#facc15");
      strandB.addColorStop(0.76, "#ffffff");
      strandB.addColorStop(1, "#a16207");

      var ptsA = [];
      var ptsB = [];
      for (var g = 0; g <= segs; g++) {
        var gu = g / segs;
        var omgu = 1 - gu;
        var bx = omgu * omgu * x1 + 2 * omgu * gu * mx + gu * gu * x2;
        var by = omgu * omgu * topY + 2 * omgu * gu * cy + gu * gu * topY;
        var wave = Math.sin(gu * freq) * amp;
        ptsA.push({ x: bx, y: by + wave });
        ptsB.push({ x: bx, y: by - wave });
        if (g % 9 === 4) {
          ribbonTwinkles.push({
            x: bx,
            y: by + wave * 0.5,
            phase: rng() * 6.28,
            speed: 2.0 + rng() * 2.2,
            r: isMobile ? 2.2 : 3.2
          });
        }
      }

      sCtx.lineWidth = isMobile ? 1.55 : 2.25;
      sCtx.strokeStyle = strandA;
      sCtx.beginPath();
      for (var a1 = 0; a1 < ptsA.length; a1++) {
        if (a1 === 0) sCtx.moveTo(ptsA[a1].x, ptsA[a1].y);
        else sCtx.lineTo(ptsA[a1].x, ptsA[a1].y);
      }
      sCtx.stroke();

      sCtx.strokeStyle = strandB;
      sCtx.beginPath();
      for (var b1 = 0; b1 < ptsB.length; b1++) {
        if (b1 === 0) sCtx.moveTo(ptsB[b1].x, ptsB[b1].y);
        else sCtx.lineTo(ptsB[b1].x, ptsB[b1].y);
      }
      sCtx.stroke();

      // Fine metallic cross-weave shimmer ticks at braid intersections
      sCtx.strokeStyle = "rgba(255, 252, 232, 0.72)";
      sCtx.lineWidth = 0.85;
      for (var wv = 2; wv < ptsA.length - 1; wv += 3) {
        sCtx.beginPath();
        sCtx.moveTo(ptsA[wv].x - 1.2, ptsA[wv].y);
        sCtx.lineTo(ptsB[wv].x + 1.2, ptsB[wv].y);
        sCtx.stroke();
      }
      sCtx.restore();
    };

    var strokeCableWithFrost = function (sCtx, x1, y1, cx, cy, x2, y2, isMobile, frostOn) {
      sCtx.strokeStyle = "rgba(6, 28, 18, 0.88)";
      sCtx.lineWidth = isMobile ? 1.15 : 1.5;
      sCtx.beginPath();
      sCtx.moveTo(x1, y1);
      sCtx.quadraticCurveTo(cx, cy, x2, y2);
      sCtx.stroke();

      if (frostOn) {
        sCtx.save();
        sCtx.strokeStyle = "rgba(236, 249, 255, 0.88)";
        sCtx.lineWidth = isMobile ? 1.15 : 1.55;
        sCtx.setLineDash([2.2, 1.8]);
        sCtx.beginPath();
        sCtx.moveTo(x1, y1 - 0.9);
        sCtx.quadraticCurveTo(cx, cy - 1.1, x2, y2 - 0.9);
        sCtx.stroke();
        sCtx.setLineDash([]);
        sCtx.fillStyle = "rgba(255, 255, 255, 0.92)";
        for (var k = 1; k <= 5; k++) {
          var u = k / 6;
          var om = 1 - u;
          var fx = om * om * x1 + 2 * om * u * cx + u * u * x2;
          var fy = om * om * y1 + 2 * om * u * cy + u * u * y2 - 1.2;
          sCtx.fillRect(fx - 0.7, fy - 0.7, 1.4, 1.4);
        }
        sCtx.restore();
      }
    };

    var buildMasterpieceSpruceSwags = function (sCtx, sw) {
      var rng = makeRng(20261210);
      var stamps = getSpruceStamps();
      var isMobile = sw <= 768;
      var isSmall = sw <= 480;
      var arches = isSmall ? 2 : isMobile ? 3 : sw < 1140 ? 4 : 5;
      var archW = sw / arches;
      var sag = isSmall ? 12 : isMobile ? 16 : 24;
      var topY = isSmall ? 14 : isMobile ? 16 : 24;
      var ornKinds = ["snowflake", "bauble", "icicle", "cone"];
      var frostOn = isDeepFrost();
      var snowLv = getSnowCapLevel();
      bulbs = [];
      ribbonTwinkles = [];
      bowJoints = [];
      bowBaseSprite = bakeBowBaseSprite(isMobile ? 0.76 : 1.05, snowLv);

      var steps = isSmall ? 22 : isMobile ? 30 : 44;

      for (var a = 0; a < arches; a++) {
        var x1 = a * archW;
        var x2 = (a + 1) * archW;
        var mx = (x1 + x2) * 0.5;
        var cy = topY + sag * 1.82;

        sCtx.save();
        sCtx.shadowColor = "rgba(4, 18, 28, 0.34)";
        sCtx.shadowBlur = isMobile ? 7 : 13;
        sCtx.shadowOffsetY = isMobile ? 3 : 6;
        sCtx.strokeStyle = "rgba(3, 28, 18, 0.52)";
        sCtx.lineWidth = isMobile ? 6.5 : 10.5;
        sCtx.lineCap = "round";
        sCtx.beginPath();
        sCtx.moveTo(x1, topY);
        sCtx.quadraticCurveTo(mx, cy, x2, topY);
        sCtx.stroke();
        sCtx.restore();

        for (var pass = 0; pass < 3; pass++) {
          for (var i = 0; i <= steps; i++) {
            var u = i / steps;
            var omu = 1 - u;
            var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
            var py = omu * omu * topY + 2 * omu * u * cy + u * u * topY;
            var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
            var ty = 2 * omu * (cy - topY) + 2 * u * (topY - cy);
            var tang = Math.atan2(ty, tx);

            var baseScale = isSmall ? 0.36 : isMobile ? 0.44 : 0.62;
            var band = pass === 0 ? 0 : pass === 1 ? (i % 2 === 0 ? 1 : 2) : 3;
            if (pass === 2 && i % 2 === 1) continue;

            for (var side = -1; side <= 1; side += 2) {
              if (pass === 2 && side < 0 && rng() > 0.55) continue;
              var st = stamps[band * 2 + (rng() > 0.5 ? 1 : 0)] || stamps[2];
              if (!st) continue;
              var sc = baseScale * (pass === 0 ? 1.08 : pass === 2 ? 0.78 : 0.94) * (0.8 + rng() * 0.36);
              var tilt = side * (0.26 + rng() * 0.52);
              sCtx.save();
              sCtx.translate(px + (rng() - 0.5) * 4.5, py + (pass === 0 ? 2.2 : -0.8) + (rng() - 0.5) * 3.2);
              sCtx.rotate(tang + tilt);
              sCtx.scale(sc, sc * side);
              sCtx.drawImage(st, -16, -26, 72, 52);
              sCtx.restore();
            }
          }
        }

        if (!isSmall) {
          var clumps = isMobile ? 3 : 4;
          for (var cl = 0; cl < clumps; cl++) {
            var cStart = 0.08 + (cl / clumps) * 0.84;
            var cEnd = Math.min(0.94, cStart + 0.14 + rng() * 0.05);
            var sTop = [], sBot = [];
            var segs = 6;
            for (var cs = 0; cs <= segs; cs++) {
              var su = cStart + (cEnd - cStart) * (cs / segs);
              var oms = 1 - su;
              var sx = oms * oms * x1 + 2 * oms * su * mx + su * su * x2;
              var sy = oms * oms * topY + 2 * oms * su * cy + su * su * topY - (isMobile ? 4.2 : 6.6);
              var arch = Math.pow(Math.sin((cs / segs) * Math.PI), 0.65);
              var th = (isMobile ? 3.2 : 4.8) * arch * (0.72 + rng() * 0.5);
              sTop.push({ x: sx, y: sy - th * 0.85 });
              sBot.push({ x: sx, y: sy + th * 0.42 + (rng() - 0.35) * 2.0 });
            }
            drawOrganicSnowClump(sCtx, sTop, sBot, 0.74);
          }
        }

        drawBraidedGoldenTinsel(sCtx, x1, topY, mx, cy, x2, isMobile, rng);

        if (!isSmall) {
          var miniOrns = isMobile ? 2 : 3;
          for (var mo = 0; mo < miniOrns; mo++) {
            var mou = (mo + 0.5) / miniOrns;
            var omm = 1 - mou;
            var mox = omm * omm * x1 + 2 * omm * mou * mx + mou * mou * x2;
            var moy = omm * omm * topY + 2 * omm * mou * cy + mou * mou * topY + (mo % 2 === 0 ? -1 : 3.5);
            var mor = isMobile ? 4.4 : 5.8;
            var mTone = (a + mo) % 3 === 0 ? "ruby" : (a + mo) % 3 === 1 ? "gold" : "ice";
            drawVintageOrnament(sCtx, mox, moy, mor, mTone, ornKinds[(a + mo) % ornKinds.length], false);
          }
        }

        var perArch = isSmall ? 3 : isMobile ? 4 : 5;
        var prevBx = x1, prevBy = topY + 2;

        for (var b = 0; b < perArch; b++) {
          var bt = (b + 0.5) / perArch;
          var omt = 1 - bt;
          var bx = omt * omt * x1 + 2 * omt * bt * mx + bt * bt * x2;
          var by = omt * omt * topY + 2 * omt * bt * cy + bt * bt * topY + (isMobile ? 3.5 : 6.0);

          strokeCableWithFrost(sCtx, prevBx, prevBy, (prevBx + bx) * 0.5, Math.max(prevBy, by) + (isMobile ? 5 : 8), bx, by, isMobile, frostOn);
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
            waved: false,
            scale: isSmall ? 0.68 : isMobile ? 0.8 : 1.06
          });
        }
        strokeCableWithFrost(sCtx, prevBx, prevBy, (prevBx + x2) * 0.5, Math.max(prevBy, topY + 2) + (isMobile ? 4 : 7), x2, topY + 2, isMobile, frostOn);
      }

      // Deep Ambient Occlusion recessed pockets under each bow & pinecone joint
      for (var j = 1; j < arches; j++) {
        var jx = j * archW;
        var jy = topY + (isMobile ? 2 : 3);
        var jsc = isMobile ? 0.76 : 1.05;

        var aoG = sCtx.createRadialGradient(jx, jy + 3.5 * jsc, 2, jx, jy + 3.5 * jsc, 24 * jsc);
        aoG.addColorStop(0, "rgba(2, 12, 10, 0.62)");
        aoG.addColorStop(0.55, "rgba(2, 14, 12, 0.28)");
        aoG.addColorStop(1, "rgba(2, 14, 12, 0)");
        sCtx.fillStyle = aoG;
        sCtx.beginPath();
        sCtx.ellipse(jx, jy + 3.5 * jsc, 24 * jsc, 14 * jsc, 0, 0, Math.PI * 2);
        sCtx.fill();

        bowJoints.push({
          x: jx,
          y: jy,
          sc: jsc,
          angle: 0,
          vel: 0,
          phase: j * 1.7
        });
      }
    };

    var buildWinterHeaderIcicles = function (sCtx, sw) {
      var rng = makeRng(20260115);
      var isMobile = sw <= 768;
      var topY = isMobile ? 14 : 22;
      icicleGlints = [];

      var sTop = [], sBot = [];
      var step = 10;
      for (var x = 0; x <= sw + step; x += step) {
        var cx = Math.min(sw, x);
        sTop.push({ x: cx, y: topY - 4 - Math.sin(cx * 0.03) * 1.8 });
        sBot.push({ x: cx, y: topY + 4 + Math.cos(cx * 0.04) * 1.6 });
      }
      drawOrganicSnowClump(sCtx, sTop, sBot, 0.72);

      var count = Math.max(12, Math.min(38, Math.floor(sw / 42)));
      for (var i = 0; i < count; i++) {
        var ix = ((i + 0.18 + rng() * 0.64) / count) * sw;
        var len = (i % 3 === 0 ? 19 : 10) + rng() * (sw < 640 ? 10 : 20);
        drawRingedIcicle(sCtx, ix, topY + 2, len, (i % 3 === 0 ? 2.7 : 1.9) + rng() * 1.6, rng, icicleGlints, null);
      }
    };

    var drawRibbedVintageBulb = function (c, b, intensity, showFlare, showCone, goldWave, yShift, snowLv) {
      var pal = BULB_PAL[b.tone] || BULB_PAL.gold;
      var glowTone = goldWave > 0.35 ? "gold" : b.tone;
      var sc = b.scale;
      var eveMul = isEveningScene() ? 1.24 : 1;
      var tiltNorm = Math.max(-1, Math.min(1, b.angle / 26));

      c.save();
      c.translate(b.x, b.y + (yShift || 0));
      c.rotate(b.angle * (Math.PI / 180));
      c.scale(sc, sc);

      if (showCone) {
        c.save();
        c.globalCompositeOperation = "lighter";
        var coneG = c.createLinearGradient(0, 16, 0, 62);
        coneG.addColorStop(0, "rgba(" + pal.rgb + "," + (0.14 + intensity * 0.16).toFixed(3) + ")");
        coneG.addColorStop(0.55, "rgba(" + pal.rgb + "," + (0.04 + intensity * 0.06).toFixed(3) + ")");
        coneG.addColorStop(1, "rgba(" + pal.rgb + ",0)");
        c.fillStyle = coneG;
        c.beginPath();
        c.moveTo(-5, 16);
        c.lineTo(-24, 62);
        c.lineTo(24, 62);
        c.lineTo(5, 16);
        c.closePath();
        c.fill();
        c.restore();
      }

      var sockG = c.createLinearGradient(-3.8, 0, 3.8, 0);
      sockG.addColorStop(0, "#0f172a");
      sockG.addColorStop(0.38, "#64748b");
      sockG.addColorStop(0.7, "#334155");
      sockG.addColorStop(1, "#090d1a");
      c.fillStyle = sockG;
      c.fillRect(-3.5, 0.5, 7.0, 5.4);

      if (snowLv >= 2) {
        c.fillStyle = "rgba(186, 230, 253, 0.85)";
        c.beginPath();
        c.ellipse(0, 1.4, 4.3, 1.8, 0, Math.PI, Math.PI * 2);
        c.fill();
        c.fillStyle = "rgba(255, 255, 255, 0.98)";
        c.beginPath();
        c.moveTo(-4.1, 1.3);
        c.quadraticCurveTo(-1.2, -2.1, 1.6, -1.2);
        c.quadraticCurveTo(3.4, -0.5, 4.1, 1.3);
        c.closePath();
        c.fill();
      } else if (snowLv === 1) {
        c.fillStyle = "rgba(244, 251, 255, 0.84)";
        c.beginPath();
        c.moveTo(-3.6, 1.0);
        c.quadraticCurveTo(0, -0.9, 3.6, 1.0);
        c.lineTo(3.3, 1.8);
        c.lineTo(-3.3, 1.8);
        c.closePath();
        c.fill();
      }

      var brassG = c.createLinearGradient(-3.8, 5.5, 3.8, 5.5);
      brassG.addColorStop(0, "#b45309");
      brassG.addColorStop(0.45, "#fef08a");
      brassG.addColorStop(1, "#92400e");
      c.fillStyle = brassG;
      c.fillRect(-3.8, 5.4, 7.6, 1.8);

      var bodyG = c.createRadialGradient(-2.0 + tiltNorm * 3.1, 14, 1.0, 0, 17, 13);
      bodyG.addColorStop(0, pal.core);
      bodyG.addColorStop(0.36, pal.mid);
      bodyG.addColorStop(0.82, pal.deep);
      bodyG.addColorStop(1, pal.dark);
      c.fillStyle = bodyG;

      c.beginPath();
      c.moveTo(-4.0, 7.2);
      c.bezierCurveTo(-7.6, 12.6, -6.6, 21.8, 0, 27.2);
      c.bezierCurveTo(6.6, 21.8, 7.6, 12.6, 4.0, 7.2);
      c.closePath();
      c.fill();

      c.strokeStyle = "rgba(255, 255, 255, 0.28)";
      c.lineWidth = 0.72;
      c.beginPath();
      c.moveTo(-2.1 + tiltNorm * 0.6, 7.8); c.quadraticCurveTo(-4.0 + tiltNorm * 0.9, 15.5, -0.4, 25.4);
      c.moveTo(2.1 + tiltNorm * 0.6, 7.8);  c.quadraticCurveTo(4.0 + tiltNorm * 0.9, 15.5, 0.4, 25.4);
      c.stroke();

      c.strokeStyle = "rgba(255, 255, 245, " + (0.78 + intensity * 0.22).toFixed(2) + ")";
      c.lineWidth = 1.15;
      c.beginPath();
      c.moveTo(-1.3, 9.2);
      c.lineTo(-1.1, 15.2);
      c.bezierCurveTo(-0.5, 19.6, 0.5, 19.6, 1.1, 15.2);
      c.lineTo(1.3, 9.2);
      c.stroke();

      var hiX = -2.8 + tiltNorm * 3.6;
      var hiRot = 0.22 - tiltNorm * 0.34;
      c.fillStyle = "rgba(255, 255, 255, " + (0.82 + Math.abs(tiltNorm) * 0.16).toFixed(2) + ")";
      c.beginPath();
      c.ellipse(hiX, 13.8, 1.35, 3.8, hiRot, 0, Math.PI * 2);
      c.fill();

      if (Math.abs(tiltNorm) > 0.14) {
        c.fillStyle = "rgba(255, 255, 255, " + (Math.abs(tiltNorm) * 0.42).toFixed(2) + ")";
        c.beginPath();
        c.ellipse(-hiX * 0.88, 16.4, 0.9, 2.5, -hiRot, 0, Math.PI * 2);
        c.fill();
      }

      c.globalCompositeOperation = "lighter";
      stampGlowSprite(c, glowTone, tiltNorm * 1.4, 16, (18 + intensity * 16 + goldWave * 10) * eveMul, (0.52 + intensity * 0.42 + goldWave * 0.28) * eveMul);
      stampGlowSprite(c, glowTone, 0, -6, 19 * eveMul, (0.2 + intensity * 0.28 + goldWave * 0.2) * eveMul);
      if (showFlare && (intensity > 0.68 || goldWave > 0.35)) {
        stampFlareSprite(c, glowTone, 0, 16, (34 + intensity * 24 + goldWave * 24) * eveMul, Math.max((intensity - 0.68) * 2.3, goldWave * 0.95));
      }

      c.restore();
    };

    var rebuildStatic = function () {
      if (!canvas || !container) return;
      var rect = container.getBoundingClientRect();
      if (!rect.width) return;
      dpr = getTargetDpr();
      w = Math.floor(rect.width);
      h = Math.floor(rect.height) || 128;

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
      ribbonTwinkles = [];
      sparks = [];
      bowJoints = [];
      bowBaseSprite = null;
      archOffsetY = 0;
      archVelY = 0;

      if (activeSeason === "newyear") buildMasterpieceSpruceSwags(sCtx, w);
      else if (activeSeason === "winter") buildWinterHeaderIcicles(sCtx, w);

      renderFrame(performance.now(), true);
    };

    var renderFrame = function (now, isStaticPass) {
      if (!ctx || !staticBuf || !w) return;
      ctx.clearRect(0, 0, w, h);

      var t = now * 0.001;
      var dt = lastTs ? Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000)) : 0.016;
      lastTs = now;
      var high = isHighActive();
      var evening = isEveningScene();
      var snowLv = getSnowCapLevel();

      if (!isStaticPass && isAnimActive()) {
        archVelY += (-145 * archOffsetY - 12.5 * archVelY) * dt;
        archOffsetY += archVelY * dt;
        if (archOffsetY > 3.2) archOffsetY = 3.2;
        if (archOffsetY < -3.2) archOffsetY = -3.2;
        if (Math.abs(archOffsetY) < 0.015 && Math.abs(archVelY) < 0.06) {
          archOffsetY = 0;
          archVelY = 0;
        }
      } else {
        archOffsetY = 0;
        archVelY = 0;
      }

      var yShift = activeSeason === "newyear" ? archOffsetY : 0;
      if (yShift !== 0 && high) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.26, Math.abs(yShift) * 0.09);
        ctx.drawImage(staticBuf, 0, yShift * 1.45 + 2.5, w, h);
        ctx.restore();
      }

      ctx.drawImage(staticBuf, 0, yShift, w, h);

      // Layer on top of spruce & AO: dynamic pinecones -> dynamic velvet tails -> crisp bow base
      if (activeSeason === "newyear" && bowJoints.length > 0) {
        var windPush = liveWeather.ready ? Math.min(1.6, 0.2 + liveWeather.wind * 0.09) : 0.35;
        for (var bjI = 0; bjI < bowJoints.length; bjI++) {
          var bj = bowJoints[bjI];
          if (!isStaticPass && isAnimActive()) {
            var targetA = (Math.sin(t * 1.65 + bj.phase) * 0.42 + Math.sin(t * 3.1 + bj.phase) * 0.16) * windPush;
            bj.vel += ((targetA - bj.angle) * 46 - bj.vel * 5.2 + archVelY * 0.18) * dt;
            bj.angle += bj.vel * dt;
            if (bj.angle > 1.35) bj.angle = 1.35;
            if (bj.angle < -1.35) bj.angle = -1.35;
          } else {
            bj.angle = 0;
            bj.vel = 0;
          }
          drawDynamicBowJoint(ctx, bj, yShift);
        }
      }

      var waveX = -999;
      if (celebWave.active) {
        var wp = (now - celebWave.startMs) / celebWave.duration;
        if (wp >= 1) {
          celebWave.active = false;
        } else {
          waveX = wp * (w + 220) - 110;
        }
      }

      if (activeSeason === "newyear") {
        if (!isStaticPass && isAnimActive() && bulbs.length > 0) {
          var windForce = liveWeather.ready ? Math.min(8, liveWeather.wind * 0.45) : 1.5;
          var breeze = (Math.sin(t * 0.85) * 2.6 + Math.sin(t * 2.05) * 1.2) * (0.65 + windForce * 0.18);
          for (var k = 0; k < bulbs.length; k++) {
            var bk = bulbs[k];
            var neighborPull = 0;
            if (k > 0) neighborPull += (bulbs[k - 1].angle - bk.angle) * 18;
            if (k < bulbs.length - 1) neighborPull += (bulbs[k + 1].angle - bk.angle) * 18;
            bk.vel += (-106 * bk.angle - 3.8 * bk.vel + neighborPull + breeze * Math.cos(k * 0.6 + t * 0.5)) * dt;

            if (waveX > -100 && !bk.waved && Math.abs(bk.x - waveX) < 62) {
              bk.waved = true;
              bk.vel = Math.max(-280, Math.min(280, bk.vel + (k % 2 === 0 ? 115 : -115)));
              bk.boost = 1;
              if (high) {
                for (var gs = 0; gs < 5; gs++) {
                  sparks.push({
                    x: bk.x + (-8 + Math.random() * 16),
                    y: bk.y + yShift + 14,
                    vx: -0.9 + Math.random() * 1.8,
                    vy: -0.6 + Math.random() * 1.4,
                    grav: 0.036,
                    r: 2.6 + Math.random() * 2.4,
                    rays: 8,
                    life: 0.96,
                    decay: 0.017 + Math.random() * 0.012,
                    rgb: gs % 2 === 0 ? "254,240,138" : "255,255,255"
                  });
                }
                if (sparks.length > 110) sparks = sparks.slice(sparks.length - 110);
              }
            }
          }
          for (var m = 0; m < bulbs.length; m++) {
            bulbs[m].angle += bulbs[m].vel * dt;
            if (bulbs[m].angle > 28) bulbs[m].angle = 28;
            if (bulbs[m].angle < -28) bulbs[m].angle = -28;
            bulbs[m].boost = Math.max(0, bulbs[m].boost - dt * 1.15);
          }
        } else if (isStaticPass) {
          for (var z = 0; z < bulbs.length; z++) {
            bulbs[z].angle = 0;
            bulbs[z].vel = 0;
            bulbs[z].boost = 0;
          }
        }

        if (high && !isStaticPass && ribbonTwinkles.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          var scBandX = scrollGlintEnergy > 0.04 ? scrollAnglePos * w : -999;
          for (var rt = 0; rt < ribbonTwinkles.length; rt++) {
            var tw = ribbonTwinkles[rt];
            var gl = Math.pow(0.5 + 0.5 * Math.sin(t * tw.speed + tw.phase), 6);
            if (scBandX > -40) {
              var rsd = Math.abs(tw.x - scBandX);
              if (rsd < 110) gl = Math.max(gl, (1 - rsd / 110) * scrollGlintEnergy);
            }
            if (gl > 0.22) {
              drawStarGlint(ctx, tw.x, tw.y + yShift, tw.r * (0.65 + gl * 0.9), "rgba(255,250,210," + (gl * 0.88).toFixed(3) + ")", 4);
            }
          }
          ctx.restore();
        }

        for (var i = 0; i < bulbs.length; i++) {
          var b = bulbs[i];
          var wave = 0.2 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.6 - i * 0.55), 3);
          var breath = isStaticPass ? 0.56 : 0.3 + 0.44 * Math.pow(0.5 + 0.5 * Math.sin(t * b.speed + b.phase), 2) + wave;
          var gWave = waveX > -100 ? Math.max(0, 1 - Math.abs(b.x - waveX) / 140) : 0;
          drawRibbedVintageBulb(ctx, b, Math.min(1, breath + b.boost + gWave * 0.55), high && !isStaticPass, evening && !isStaticPass && (high || i % 2 === 0), gWave, yShift, snowLv);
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
        var scrollX = scrollGlintEnergy > 0.03 ? scrollAnglePos * (w + 100) - 50 : -999;
        for (var g = 0; g < icicleGlints.length; g++) {
          var ig = icicleGlints[g];
          var amt = 0;
          if (sweepX > -60) {
            var sd = Math.abs(ig.x - sweepX);
            if (sd < 65) amt = Math.max(amt, (1 - sd / 65) * 0.8);
          }
          if (scrollX > -60) {
            var scd = Math.abs(ig.x - scrollX);
            if (scd < 110) amt = Math.max(amt, (1 - scd / 110) * scrollGlintEnergy * 0.96);
          }
          if (waveX > -100) {
            var wd = Math.abs(ig.x - waveX);
            if (wd < 120) amt = Math.max(amt, (1 - wd / 120) * 0.98);
          }
          if (hoverX > -100) {
            var dx = ig.x - hoverX, dy = ig.y - hoverY, d2 = dx * dx + dy * dy;
            if (d2 < 24000) amt = Math.max(amt, (1 - Math.sqrt(d2) / 155) * 0.96);
          }
          if (amt > 0.08) {
            drawPrismaticGlint(ctx, ig.x, ig.y, ig.r * (0.9 + amt * 1.3), amt);
          }
        }
        ctx.restore();
      }
    };

    var isSwinging = function () {
      if (celebWave.active || sparks.length > 0 || hoverX > -100 || scrollGlintEnergy > 0.04) return true;
      if (Math.abs(archOffsetY) > 0.04 || Math.abs(archVelY) > 0.18) return true;
      for (var bjI = 0; bjI < bowJoints.length; bjI++) {
        if (Math.abs(bowJoints[bjI].vel) > 0.12) return true;
      }
      for (var i = 0; i < bulbs.length; i++) {
        if (Math.abs(bulbs[i].angle) > 0.38 || Math.abs(bulbs[i].vel) > 1.0 || bulbs[i].boost > 0.02) {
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
      if (!isHighActive()) return isSwinging() ? 24 : 52;
      return isSwinging() ? 0 : 32;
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

      if (emitSparks && isHighActive()) {
        var pal = BULB_PAL[b.tone] || BULB_PAL.gold;
        for (var k = 0; k < 10; k++) {
          var isFrost = k >= 6;
          sparks.push({
            x: b.x + (-10 + Math.random() * 20),
            y: b.y + archOffsetY + (isFrost ? 2 : 16),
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

    var triggerCelebrationWave = function () {
      if (!container || !isAnimActive() || doc.hidden) return;
      if (activeSeason !== "newyear" && activeSeason !== "winter") return;
      celebWave.active = true;
      celebWave.startMs = performance.now();
      archVelY = Math.max(-36, Math.min(36, archVelY + 18));
      for (var bjI = 0; bjI < bowJoints.length; bjI++) {
        bowJoints[bjI].vel += (bjI % 2 === 0 ? 2.4 : -2.4);
      }
      for (var i = 0; i < bulbs.length; i++) bulbs[i].waved = false;
      wake();
    };

    var bindScrollInertia = function () {
      if (scrollBound) return;
      scrollBound = true;
      win.addEventListener("scroll", function () {
        if (!container || !isAnimActive() || doc.hidden || activeSeason !== "newyear" || bulbs.length === 0) return;
        var now = performance.now();
        var curY = win.scrollY || 0;
        var dy = curY - lastScrollY;
        var dtMs = now - lastScrollTs;
        lastScrollY = curY;
        lastScrollTs = now;
        if (dtMs > 260 || Math.abs(dy) < 2) return;

        archVelY = Math.max(-40, Math.min(40, archVelY - Math.max(-16, Math.min(16, dy * 0.26))));

        var bowPush = Math.max(-3.2, Math.min(3.2, dy * 0.05));
        for (var bjI = 0; bjI < bowJoints.length; bjI++) {
          bowJoints[bjI].vel = Math.max(-5, Math.min(5, bowJoints[bjI].vel + bowPush * (bjI % 2 === 0 ? 1 : -1)));
        }

        var impulse = Math.max(-135, Math.min(135, dy * 1.45));
        for (var i = 0; i < bulbs.length; i++) {
          var phaseWave = Math.sin(i * 0.95 + curY * 0.015);
          bulbs[i].vel = Math.max(-240, Math.min(240, bulbs[i].vel + impulse * (0.45 + 0.55 * phaseWave)));
        }
        wake();
      }, { passive: true });
    };

    var bindPassivePointer = function () {
      if (pointerBound || !isDesktopHover()) return;
      pointerBound = true;
      win.addEventListener("pointermove", function (e) {
        if (!container || !isHighActive() || doc.hidden) return;
        if (activeSeason !== "newyear" && activeSeason !== "winter") return;
        var rect = container.getBoundingClientRect();
        var relY = e.clientY - rect.top;
        if (relY < -8 || relY > rect.height + 10) {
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
          var bdx = relX - b.x, bdy = relY - (b.y + archOffsetY + 15);
          if (bdx * bdx + bdy * bdy < 720 && b.boost < 0.62) {
            impulseBulb(i, -dir * mag, 1, true);
            impulseBulb(i - 1, -dir * mag * 0.44, 0.58, false);
            impulseBulb(i + 1, -dir * mag * 0.44, 0.58, false);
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
        bindScrollInertia();
      }
      rebuildStatic();
      wake();
    };

    var unmount = function () {
      loopTask.stop();
      if (container && container.parentNode) container.parentNode.removeChild(container);
      container = canvas = ctx = staticBuf = bowBaseSprite = null;
      bulbs = [];
      icicleGlints = [];
      ribbonTwinkles = [];
      sparks = [];
      bowJoints = [];
      archOffsetY = 0;
      archVelY = 0;
      celebWave.active = false;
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
      },
      triggerCelebrationWave: triggerCelebrationWave
    };
  }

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
    var w = 0, h = 0, dpr = 1, sceneBottom = 0, isVisible = true, clickBound = false;
    var fairyLights = [];
    var snowSparkles = [];
    var footerMotes = [];
    var footerStars = [];
    var lanterns = [];
    var villageLights = [];
    var schoolWindows = [];
    var schoolChimney = null;
    var chimneySmoke = [];
    var giftBowGlints = [];
    var giftHitZones = [];
    var giftSparks = [];
    var nextSmokeAt = 0;
    var shootingStar = { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, len: 48, nextAt: performance.now() + 18000 };

    var computeDockLift = function (widthPx) {
      if (widthPx > 768) return 0;
      if (getGfxTier() === "lite") return 0;
      if (doc.body && doc.body.classList.contains("has-quick-dock")) return 76;
      return 0;
    };

    var spawnShootingStar = function (nowMs) {
      if (!w || !h) return;
      var skyH = Math.max(24, sceneBottom * 0.32);
      var fromRight = Math.random() > 0.35;
      shootingStar.active = true;
      shootingStar.x = fromRight ? w * (0.58 + Math.random() * 0.32) : w * (0.15 + Math.random() * 0.3);
      shootingStar.y = 6 + Math.random() * skyH;
      shootingStar.vx = (fromRight ? -1 : 1) * (4.4 + Math.random() * 2.2);
      shootingStar.vy = 1.15 + Math.random() * 0.85;
      shootingStar.life = 1;
      shootingStar.len = 42 + Math.random() * 26;
      shootingStar.nextAt = (nowMs || performance.now()) + 21000 + Math.random() * 12000;
    };

    var drawMiniLantern = function (c, x, baseY, sc) {
      c.save();
      c.translate(x, baseY);
      c.scale(sc, sc);

      var poolR = isEveningScene() ? 46 : 34;
      var poolA = isEveningScene() ? 0.46 : 0.32;
      var pool = c.createRadialGradient(0, -4, 2, 0, -4, poolR);
      pool.addColorStop(0, "rgba(254, 240, 138, " + poolA + ")");
      pool.addColorStop(0.55, "rgba(251, 191, 36, " + (poolA * 0.38).toFixed(2) + ")");
      pool.addColorStop(1, "rgba(251, 191, 36, 0)");
      c.fillStyle = pool;
      c.beginPath();
      c.ellipse(0, 0, poolR, 12, 0, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = "#1e293b";
      c.fillRect(-7, -3, 14, 3);

      var gG = c.createRadialGradient(0, -12, 1, 0, -12, 8);
      gG.addColorStop(0, "#ffffff");
      gG.addColorStop(0.42, "#fef08a");
      gG.addColorStop(1, "#d97706");
      c.fillStyle = gG;
      c.fillRect(-5.2, -19, 10.4, 16);

      c.strokeStyle = "#0f172a";
      c.lineWidth = 1.4;
      c.strokeRect(-5.5, -19, 11, 16);
      c.beginPath();
      c.moveTo(0, -19); c.lineTo(0, -3);
      c.stroke();

      c.fillStyle = "#0f172a";
      c.beginPath();
      c.moveTo(-7.5, -19);
      c.lineTo(0, -25.5);
      c.lineTo(7.5, -19);
      c.closePath();
      c.fill();

      c.strokeStyle = "#facc15";
      c.lineWidth = 1.1;
      c.beginPath();
      c.arc(0, -27.5, 2.2, 0, Math.PI * 2);
      c.stroke();

      c.fillStyle = "rgba(248, 252, 255, 0.94)";
      c.beginPath();
      c.moveTo(-6, -20.2);
      c.quadraticCurveTo(0, -26.2, 5.5, -20.5);
      c.quadraticCurveTo(0, -22, -6, -20.2);
      c.fill();

      c.restore();
    };

    var drawRuralSchoolhouse = function (c, sx, baseY, sc) {
      var bodyW = 46 * sc;
      var bodyH = 16 * sc;
      var roofH = 11 * sc;

      c.save();
      c.translate(sx, baseY);

      // Subtle warm glow spill onto distant snowbank right in front of the school
      var spillG = c.createRadialGradient(0, 1.5 * sc, 2, 0, 1.5 * sc, bodyW * 0.78);
      spillG.addColorStop(0, isEveningScene() ? "rgba(254, 240, 138, 0.28)" : "rgba(254, 240, 138, 0.16)");
      spillG.addColorStop(1, "rgba(251, 191, 36, 0)");
      c.fillStyle = spillG;
      c.beginPath();
      c.ellipse(0, 1.5 * sc, bodyW * 0.78, 7 * sc, 0, 0, Math.PI * 2);
      c.fill();

      // Chimney silhouette
      var chX = bodyW * 0.28;
      var chTop = -(bodyH + roofH * 0.95);
      c.fillStyle = isEveningScene() ? "#0d1b3a" : "#182d59";
      c.fillRect(chX - 2 * sc, chTop, 4 * sc, 8 * sc);
      schoolChimney = { x: sx + chX, y: baseY + chTop - 1 };

      // Main rural school building silhouette
      c.fillStyle = isEveningScene() ? "#0e1d3e" : "#1a3161";
      c.fillRect(-bodyW * 0.5, -bodyH, bodyW, bodyH + 2);

      // Pitched roof + central entrance gable
      c.beginPath();
      c.moveTo(-bodyW * 0.57, -bodyH + 1);
      c.lineTo(0, -(bodyH + roofH));
      c.lineTo(bodyW * 0.57, -bodyH + 1);
      c.closePath();
      c.fill();

      c.fillStyle = isEveningScene() ? "#13264f" : "#223d73";
      c.beginPath();
      c.moveTo(-bodyW * 0.19, -bodyH + 1);
      c.lineTo(0, -(bodyH + roofH * 0.74));
      c.lineTo(bodyW * 0.19, -bodyH + 1);
      c.closePath();
      c.fill();

      // Fresh snow layer resting along roof eaves and central pediment
      c.strokeStyle = "rgba(238, 248, 255, 0.92)";
      c.lineWidth = Math.max(1.4, 2.0 * sc);
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      c.moveTo(-bodyW * 0.57, -bodyH + 0.8);
      c.lineTo(0, -(bodyH + roofH));
      c.lineTo(bodyW * 0.57, -bodyH + 0.8);
      c.stroke();

      c.lineWidth = Math.max(1.0, 1.35 * sc);
      c.beginPath();
      c.moveTo(-bodyW * 0.18, -bodyH + 0.6);
      c.lineTo(0, -(bodyH + roofH * 0.74));
      c.lineTo(bodyW * 0.18, -bodyH + 0.6);
      c.stroke();

      // Register 3 cozy school windows for live warm glow & reflection
      var winXs = [-bodyW * 0.3, 0, bodyW * 0.3];
      var winW = 4.6 * sc;
      var winH = 5.8 * sc;
      var winY = -bodyH * 0.62;
      for (var wi = 0; wi < winXs.length; wi++) {
        c.fillStyle = "rgba(254, 243, 199, 0.9)";
        c.fillRect(winXs[wi] - winW * 0.5, winY, winW, winH);
        c.strokeStyle = "rgba(15, 28, 58, 0.55)";
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(winXs[wi], winY);
        c.lineTo(winXs[wi], winY + winH);
        c.moveTo(winXs[wi] - winW * 0.5, winY + winH * 0.45);
        c.lineTo(winXs[wi] + winW * 0.5, winY + winH * 0.45);
        c.stroke();

        schoolWindows.push({
          x: sx + winXs[wi],
          y: baseY + winY + winH * 0.5,
          w: winW,
          h: winH,
          phase: wi * 1.9 + 0.6,
          speed: 1.05 + wi * 0.25
        });
      }

      c.restore();
    };

    var drawDistantConiferForest = function (c, bw, sBot, rng) {
      var horizonY = sBot - (bw < 640 ? 22 : 30);
      var ridgeCount = Math.max(18, Math.floor(bw / 26));
      var schoolCenterX = bw * 0.5;
      var hasSchool = bw >= 540;

      c.save();
      c.fillStyle = isEveningScene() ? "rgba(15, 32, 68, 0.56)" : "rgba(30, 58, 118, 0.38)";
      for (var i = 0; i < ridgeCount; i++) {
        var tx = (i / ridgeCount) * bw + (rng() - 0.5) * 18;
        if (hasSchool && Math.abs(tx - schoolCenterX) < 30) continue;
        var th = 14 + rng() * 24;
        var tw = 6 + rng() * 7;
        var ty = horizonY - Math.sin((tx / Math.max(1, bw)) * Math.PI) * 6;
        c.beginPath();
        c.moveTo(tx, ty - th);
        c.lineTo(tx - tw, ty + 6);
        c.lineTo(tx + tw, ty + 6);
        c.closePath();
        c.fill();

        if (rng() < 0.42) {
          c.fillStyle = "rgba(186, 230, 253, 0.15)";
          c.beginPath();
          c.moveTo(tx, ty - th);
          c.lineTo(tx - tw * 0.42, ty - th * 0.42);
          c.lineTo(tx + tw * 0.25, ty - th * 0.48);
          c.closePath();
          c.fill();
          c.fillStyle = isEveningScene() ? "rgba(15, 32, 68, 0.56)" : "rgba(30, 58, 118, 0.38)";
        }
      }

      if (hasSchool) {
        var scSchool = bw < 760 ? 0.78 : bw < 1080 ? 0.92 : 1.06;
        drawRuralSchoolhouse(c, schoolCenterX, horizonY - 3, scSchool);
      }

      if (bw >= 720) {
        var vPositions = bw >= 1100 ? [0.33, 0.39, 0.61, 0.67] : [0.35, 0.65];
        for (var v = 0; v < vPositions.length; v++) {
          var vx = bw * vPositions[v] + (rng() - 0.5) * 20;
          var vy = horizonY - 2 - rng() * 6;
          villageLights.push({
            x: vx,
            y: vy,
            r: 1.3 + rng() * 0.9,
            phase: rng() * 6.28,
            speed: 1.1 + rng() * 1.4,
            hasChimney: v % 2 === 0
          });
        }
      }
      c.restore();
    };

    var drawSnowBankLayer = function (c, bw, sBot, fullH, heightPx, phase, colTop, colMid, colBot, withGrain) {
      var sG = c.createLinearGradient(0, sBot - heightPx, 0, fullH);
      sG.addColorStop(0, colTop);
      sG.addColorStop(0.54, colMid);
      sG.addColorStop(1, colBot);
      c.fillStyle = sG;
      c.beginPath();
      c.moveTo(0, fullH + 2);
      for (var sx = 0; sx <= bw + 18; sx += 18) {
        var edgeRise = Math.pow(Math.abs(sx / Math.max(1, bw) - 0.5) * 2, 1.8) * (heightPx * 0.45);
        var sy = sBot - (heightPx * (0.48 + 0.28 * Math.sin(sx * 0.013 + phase) + 0.16 * Math.cos(sx * 0.032 + phase)) + edgeRise);
        c.lineTo(Math.min(bw, sx), sy);
      }
      c.lineTo(bw, fullH + 2);
      c.closePath();
      c.fill();
      if (withGrain) applySnowGrainOverlay(c, 0.72);
    };

    var paintStaticAndLights = function (t, isStaticPass, nowMs) {
      if (!staticBuf || !w || !h) return;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(staticBuf, 0, 0, w, h);

      var high = isHighActive();
      var evening = isEveningScene();
      var deepFrost = isDeepFrost();
      var eveMul = evening ? 1.25 : 1;
      var windDrift = liveWeather.ready ? Math.min(0.8, liveWeather.wind * 0.045) : 0.12;

      if (footerStars.length > 0) {
        ctx.save();
        for (var st = 0; st < footerStars.length; st++) {
          var star = footerStars[st];
          var tw = isStaticPass ? 0.75 : 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * star.speed + star.phase), 2);
          var sa = star.alpha * tw * (evening ? 1.2 : 0.9);
          ctx.fillStyle = "rgba(232, 240, 255, " + Math.min(0.92, sa).toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
          ctx.fill();
          if (high && !isStaticPass && star.r > 1.25 && tw > 0.86) {
            drawStarGlint(ctx, star.x, star.y, star.r * 2.8, "rgba(224,242,254," + (sa * 0.7).toFixed(3) + ")", 4);
          }
        }
        ctx.restore();
      }

      if ((evening || deepFrost) && w >= 560) {
        drawLunarHalo(ctx, w * 0.82, Math.min(36, sceneBottom * 0.22), w < 768 ? 5.5 : 7.4, evening ? 0.52 : 0.36, isStaticPass ? 0 : t);
      }

      if (high && !isStaticPass && (evening || deepFrost || activeSeason === "newyear")) {
        if (!shootingStar.active && nowMs >= shootingStar.nextAt) {
          spawnShootingStar(nowMs);
        }
        if (shootingStar.active) {
          shootingStar.x += shootingStar.vx;
          shootingStar.y += shootingStar.vy;
          shootingStar.life -= 0.026;
          if (shootingStar.life <= 0.02 || shootingStar.x < -60 || shootingStar.x > w + 60 || shootingStar.y > sceneBottom * 0.78) {
            shootingStar.active = false;
          } else {
            var mag = Math.hypot(shootingStar.vx, shootingStar.vy) || 1;
            var tx = shootingStar.x - (shootingStar.vx / mag) * shootingStar.len * shootingStar.life;
            var ty = shootingStar.y - (shootingStar.vy / mag) * shootingStar.len * shootingStar.life;
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            var sg = ctx.createLinearGradient(shootingStar.x, shootingStar.y, tx, ty);
            sg.addColorStop(0, "rgba(255,255,255," + (shootingStar.life * 0.94).toFixed(3) + ")");
            sg.addColorStop(0.35, "rgba(186,230,253," + (shootingStar.life * 0.54).toFixed(3) + ")");
            sg.addColorStop(1, "rgba(186,230,253,0)");
            ctx.strokeStyle = sg;
            ctx.lineWidth = 1.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shootingStar.x, shootingStar.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();
            drawStarGlint(ctx, shootingStar.x, shootingStar.y, 3.6 * shootingStar.life, "rgba(255,255,255," + shootingStar.life.toFixed(3) + ")", 4);
            ctx.restore();
          }
        }
      }

      // Cozy glowing schoolhouse windows + golden snow reflection + subtle frost pillars
      if (schoolWindows.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var swBase = evening ? 0.84 : deepFrost ? 0.62 : 0.44;
        var showPillarsSw = evening || deepFrost;
        for (var swi = 0; swi < schoolWindows.length; swi++) {
          var swin = schoolWindows[swi];
          var swp = isStaticPass ? 0.85 : 0.78 + 0.22 * Math.sin(t * swin.speed + swin.phase);

          if (showPillarsSw && (high || isStaticPass) && swi === 1) {
            var spH = (evening ? 52 : 36) * swp;
            var sPil = ctx.createLinearGradient(swin.x, swin.y, swin.x, swin.y - spH);
            sPil.addColorStop(0, "rgba(254, 240, 138, " + (swBase * 0.24).toFixed(3) + ")");
            sPil.addColorStop(0.5, "rgba(251, 191, 36, " + (swBase * 0.09).toFixed(3) + ")");
            sPil.addColorStop(1, "rgba(251, 191, 36, 0)");
            ctx.fillStyle = sPil;
            ctx.fillRect(swin.x - 4.5, swin.y - spH, 9, spH);
          }

          stampGlowSprite(ctx, "gold", swin.x, swin.y, swin.w * 2.8, swBase * swp * 0.42);
          stampGlowSprite(ctx, "gold", swin.x, swin.y + swin.h * 1.45, swin.w * 2.4, swBase * swp * 0.22);
        }
        ctx.restore();
      }

      if (villageLights.length > 0 && (evening || activeSeason === "newyear" || deepFrost)) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var vBase = evening ? 0.78 : deepFrost ? 0.54 : 0.34;
        var showPillars = evening || deepFrost;
        for (var vi = 0; vi < villageLights.length; vi++) {
          var vl = villageLights[vi];
          var vp = isStaticPass ? 0.8 : 0.65 + 0.35 * Math.sin(t * vl.speed + vl.phase);

          if (showPillars && (high || isStaticPass)) {
            var pH = (evening ? 54 : 38) * (0.82 + vp * 0.28);
            var pW = vl.r * 2.4;
            var pilG = ctx.createLinearGradient(vl.x, vl.y, vl.x, vl.y - pH);
            pilG.addColorStop(0, "rgba(254, 240, 138, " + (vBase * vp * 0.3).toFixed(3) + ")");
            pilG.addColorStop(0.42, "rgba(251, 191, 36, " + (vBase * vp * 0.12).toFixed(3) + ")");
            pilG.addColorStop(1, "rgba(251, 191, 36, 0)");
            ctx.fillStyle = pilG;
            ctx.fillRect(vl.x - pW, vl.y - pH, pW * 2, pH);
          }

          stampGlowSprite(ctx, "gold", vl.x, vl.y, vl.r * 5.2, vBase * vp * 0.46);
          ctx.globalAlpha = vBase * vp;
          ctx.fillStyle = "#fef3c7";
          ctx.fillRect(vl.x - vl.r * 0.5, vl.y - vl.r * 0.5, vl.r, vl.r);
        }
        ctx.restore();
      }

      if (high && !isStaticPass && (villageLights.length > 0 || schoolChimney)) {
        if (nowMs > nextSmokeAt) {
          nextSmokeAt = nowMs + 520 + Math.random() * 480;
          if (schoolChimney) {
            chimneySmoke.push({
              x: schoolChimney.x,
              y: schoolChimney.y,
              vx: 0.1 + windDrift * 0.46 + (Math.random() - 0.5) * 0.05,
              vy: -(0.16 + Math.random() * 0.1),
              r: 2.6 + Math.random() * 1.4,
              life: 1,
              decay: 0.0075 + Math.random() * 0.004
            });
          }
          for (var cv = 0; cv < villageLights.length; cv++) {
            var cvl = villageLights[cv];
            if (!cvl.hasChimney) continue;
            chimneySmoke.push({
              x: cvl.x + 1.5,
              y: cvl.y - 5,
              vx: 0.08 + windDrift * 0.42 + (Math.random() - 0.5) * 0.06,
              vy: -(0.14 + Math.random() * 0.1),
              r: 2.2 + Math.random() * 1.4,
              life: 1,
              decay: 0.008 + Math.random() * 0.005
            });
          }
          if (chimneySmoke.length > 36) chimneySmoke = chimneySmoke.slice(chimneySmoke.length - 36);
        }

        if (chimneySmoke.length > 0) {
          ctx.save();
          var aliveSm = [];
          for (var sm = 0; sm < chimneySmoke.length; sm++) {
            var puff = chimneySmoke[sm];
            puff.x += puff.vx + Math.sin(t * 1.3 + sm) * 0.06;
            puff.y += puff.vy;
            puff.r += 0.055;
            puff.life -= puff.decay;
            if (puff.life > 0.03 && puff.y > 2) {
              var sAlpha = Math.sin(puff.life * Math.PI) * (evening ? 0.15 : 0.22);
              var sGrad = ctx.createRadialGradient(puff.x, puff.y, 0.5, puff.x, puff.y, puff.r);
              sGrad.addColorStop(0, "rgba(226, 238, 252, " + sAlpha.toFixed(3) + ")");
              sGrad.addColorStop(1, "rgba(226, 238, 252, 0)");
              ctx.fillStyle = sGrad;
              ctx.beginPath();
              ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
              ctx.fill();
              aliveSm.push(puff);
            }
          }
          chimneySmoke = aliveSm;
          ctx.restore();
        }
      }

      if (high && !isStaticPass && footerMotes.length > 0) {
        ctx.save();
        for (var m = 0; m < footerMotes.length; m++) {
          var mo = footerMotes[m];
          mo.x += mo.vx + windDrift + Math.sin(t * 0.9 + mo.phase) * 0.14 + scrollSlipY * 0.04;
          mo.y += mo.vy - scrollSlipY * 0.14;
          if (mo.y > sceneBottom - 18) { mo.y = -4; mo.x = Math.random() * w; }
          if (mo.y < -8) { mo.y = sceneBottom - 20; mo.x = Math.random() * w; }
          if (mo.x > w + 6) mo.x = -4;
          if (mo.x < -6) mo.x = w + 4;
          var ma = mo.alpha * (0.55 + 0.45 * Math.sin(t * 2.4 + mo.phase));
          ctx.fillStyle = mo.warm ? "rgba(254,240,138," + ma.toFixed(3) + ")" : "rgba(224,242,254," + ma.toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(mo.x, mo.y, mo.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (activeSeason === "newyear" && evening && !isStaticPass && lanterns.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (var li = 0; li < lanterns.length; li++) {
          var ln = lanterns[li];
          var flk = 0.75 + 0.25 * Math.sin(t * 4.2 + li * 2.3);
          stampGlowSprite(ctx, "gold", ln.x, ln.y, 44 * ln.sc * flk, 0.36 * flk);
        }
        ctx.restore();
      }

      if (activeSeason === "newyear" && fairyLights.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (var i = 0; i < fairyLights.length; i++) {
          var fl = fairyLights[i];
          var pulse = isStaticPass ? 0.66 : 0.36 + 0.64 * Math.pow(0.5 + 0.5 * Math.sin(t * fl.speed + fl.phase), 2);
          stampGlowSprite(ctx, fl.tone, fl.x, fl.y, fl.r * (2.6 + pulse * 2.5) * eveMul, (0.52 + pulse * 0.44) * eveMul);
          if (high && !isStaticPass && pulse > 0.8) {
            stampFlareSprite(ctx, fl.tone, fl.x, fl.y, fl.r * 9.5 * eveMul, (pulse - 0.8) * 3.0);
          }
        }
        ctx.restore();
      }

      if (high && !isStaticPass && giftBowGlints.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var scX = scrollAnglePos * w;
        for (var gb = 0; gb < giftBowGlints.length; gb++) {
          var gbg = giftBowGlints[gb];
          var bSpark = Math.pow(0.5 + 0.5 * Math.sin(t * gbg.speed + gbg.phase), 8) * 0.82;
          if (scrollGlintEnergy > 0.04) {
            var gd = Math.abs(gbg.x - scX);
            if (gd < 180) bSpark = Math.max(bSpark, (1 - gd / 180) * scrollGlintEnergy * 0.96);
          }
          if (bSpark > 0.22) {
            drawStarGlint(ctx, gbg.x, gbg.y, gbg.r * (0.7 + bSpark * 0.9), "rgba(255,250,210," + bSpark.toFixed(3) + ")", 6);
          }
        }
        ctx.restore();
      }

      if (high && !isStaticPass && snowSparkles.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var sWaveX = scrollGlintEnergy > 0.03 ? scrollAnglePos * (w + 140) - 70 : -999;
        for (var s = 0; s < snowSparkles.length; s++) {
          var sp = snowSparkles[s];
          var gl = Math.pow(0.5 + 0.5 * Math.sin(t * sp.speed + sp.phase), 6);
          if (sWaveX > -40) {
            var sd = Math.abs(sp.x - sWaveX);
            if (sd < 130) gl = Math.max(gl, (1 - sd / 130) * scrollGlintEnergy);
          }
          if (gl > 0.24) {
            drawPrismaticGlint(ctx, sp.x, sp.y, sp.r * (0.65 + gl * 0.9), gl * 0.92);
          }
        }
        ctx.restore();
      }

      if (giftSparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var aliveG = [];
        for (var gi = 0; gi < giftSparks.length; gi++) {
          var gs = giftSparks[gi];
          gs.x += gs.vx;
          gs.y += gs.vy;
          gs.vy += gs.grav;
          gs.vx *= 0.985;
          gs.life -= gs.decay;
          if (gs.life > 0.02 && gs.y < h + 10) {
            drawStarGlint(ctx, gs.x, gs.y, gs.r * gs.life, "rgba(" + gs.rgb + "," + gs.life.toFixed(3) + ")", gs.rays);
            aliveG.push(gs);
          }
        }
        giftSparks = aliveG;
        ctx.restore();
      }
    };

    var renderStatic = function () {
      if (!canRenderStatic() || (activeSeason !== "newyear" && activeSeason !== "winter")) {
        canvas.classList.remove("is-ready");
        fairyLights = [];
        snowSparkles = [];
        footerMotes = [];
        footerStars = [];
        lanterns = [];
        villageLights = [];
        schoolWindows = [];
        schoolChimney = null;
        chimneySmoke = [];
        giftBowGlints = [];
        giftHitZones = [];
        giftSparks = [];
        shootingStar.active = false;
        return;
      }

      var rect = footer.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = getTargetDpr();
      w = Math.floor(rect.width);
      h = Math.floor(rect.height);
      var dockLift = computeDockLift(w);
      sceneBottom = Math.max(108, h - dockLift);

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
      snowSparkles = [];
      footerMotes = [];
      footerStars = [];
      lanterns = [];
      villageLights = [];
      schoolWindows = [];
      schoolChimney = null;
      chimneySmoke = [];
      giftBowGlints = [];
      giftHitZones = [];
      giftSparks = [];
      shootingStar.active = false;

      var starCount = w < 640 ? 16 : 34;
      for (var st = 0; st < starCount; st++) {
        footerStars.push({
          x: rng() * w,
          y: 6 + rng() * Math.max(22, sceneBottom * 0.44),
          r: 0.7 + rng() * 0.95,
          alpha: 0.22 + rng() * 0.44,
          phase: rng() * 6.28,
          speed: 1.1 + rng() * 2.4
        });
      }

      drawDistantConiferForest(sCtx, w, sceneBottom, rng);

      drawSnowBankLayer(
        sCtx, w, sceneBottom, h, w < 640 ? 28 : 38, 0.3,
        "rgba(147, 197, 253, 0.24)", "rgba(96, 165, 250, 0.14)", "rgba(30, 58, 138, 0.08)", false
      );

      var mistG = sCtx.createLinearGradient(0, sceneBottom - 54, 0, sceneBottom - 10);
      mistG.addColorStop(0, "rgba(186, 230, 253, 0)");
      mistG.addColorStop(0.55, isEveningScene() ? "rgba(147, 197, 253, 0.14)" : "rgba(224, 242, 254, 0.2)");
      mistG.addColorStop(1, "rgba(186, 230, 253, 0)");
      sCtx.fillStyle = mistG;
      sCtx.fillRect(0, sceneBottom - 54, w, 44);

      drawSnowBankLayer(
        sCtx, w, sceneBottom, h, w < 640 ? 20 : 28, 1.4,
        "rgba(224, 242, 254, 0.62)", "rgba(186, 230, 253, 0.42)", "rgba(125, 211, 252, 0.26)", false
      );

      if (activeSeason === "newyear") {
        var baseY = sceneBottom - (w < 640 ? 13 : 16);
        var sc = w < 480 ? 0.64 : w < 768 ? 0.78 : w < 1100 ? 0.9 : 1.04;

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
        var ivoryStyle = {
          frontHi: "#fffbeb", front: "#fef3c7", frontDark: "#fde68a",
          side: "#d6c394", top: "#ffffff", rib: "#be123c", ribHi: "#fb7185", ribDark: "#881337", pattern: "tartan"
        };

        if (w >= 1060 && sceneBottom >= 132) {
          var mth = Math.min(sceneBottom * 0.64, 126);
          var mtw = mth * 0.7;
          var ftL = createTreeModel(mtw, mth, true, 8811, false, true);
          var ftR = createTreeModel(mtw, mth, true, 8837, false, true);
          if (ftL) paintTreeStatic(sCtx, ftL, 4, sceneBottom - mth - 4, 0.94);
          if (ftR) paintTreeStatic(sCtx, ftR, w - mtw - 4, sceneBottom - mth - 4, 0.94);
        }

        var leftOffset = w >= 1060 ? 58 : 14;
        var rightOffset = w >= 1060 ? 58 : 14;
        if (w >= 560) {
          drawStampedPineBough(sCtx, leftOffset - 6, baseY - 2, leftOffset + 132 * sc, baseY - 16 * sc, 5.4 * sc, rng, 0.56);
          drawStampedPineBough(sCtx, w - leftOffset + 6, baseY - 2, w - (rightOffset + 132 * sc), baseY - 16 * sc, 5.4 * sc, rng, 0.56);
        }

        drawIsometricGift(sCtx, leftOffset + 34 * sc, baseY, 44 * sc, 36 * sc, 11.5 * sc, 1, rubyStyle, -0.03);
        drawIsometricGift(sCtx, leftOffset + 76 * sc, baseY + 2, 34 * sc, 28 * sc, 9.5 * sc, 1, sapphireStyle, 0.04);
        giftHitZones.push({ x: leftOffset + 58 * sc, y: baseY - 18 * sc, r: 58 * sc });
        giftBowGlints.push({ x: leftOffset + 39 * sc, y: baseY - 40 * sc, r: 4.0 * sc, phase: 0.4, speed: 1.9 });
        giftBowGlints.push({ x: leftOffset + 80 * sc, y: baseY - 30 * sc, r: 3.4 * sc, phase: 2.1, speed: 2.3 });

        if (w >= 760) {
          drawIsometricGift(sCtx, leftOffset + 114 * sc, baseY + 3, 28 * sc, 23 * sc, 8.5 * sc, 1, ivoryStyle, -0.025);
          giftBowGlints.push({ x: leftOffset + 117 * sc, y: baseY - 24 * sc, r: 3.1 * sc, phase: 3.8, speed: 2.1 });
          drawLayeredPinecone(sCtx, leftOffset + 140 * sc, baseY + 1, 0.55, 0.85 * sc);
          drawVintageOrnament(sCtx, leftOffset + 154 * sc, baseY - 4 * sc, 6.2 * sc, "gold", "snowflake", false);
          drawMiniLantern(sCtx, leftOffset + 174 * sc, baseY + 2, 0.92 * sc);
          lanterns.push({ x: leftOffset + 174 * sc, y: baseY - 11 * sc, sc: sc });
          fairyLights.push({
            x: leftOffset + 174 * sc, y: baseY - 10 * sc,
            tone: "gold", r: 5.2 * sc, phase: 0.4, speed: 1.8
          });
        }

        drawIsometricGift(sCtx, w - (rightOffset + 34 * sc), baseY, 42 * sc, 38 * sc, 11.5 * sc, -1, emeraldStyle, 0.03);
        drawIsometricGift(sCtx, w - (rightOffset + 78 * sc), baseY + 2, 34 * sc, 26 * sc, 9.5 * sc, -1, goldStyle, -0.04);
        giftHitZones.push({ x: w - (rightOffset + 58 * sc), y: baseY - 18 * sc, r: 58 * sc });
        giftBowGlints.push({ x: w - (rightOffset + 39 * sc), y: baseY - 42 * sc, r: 4.0 * sc, phase: 1.2, speed: 2.0 });
        giftBowGlints.push({ x: w - (rightOffset + 82 * sc), y: baseY - 28 * sc, r: 3.4 * sc, phase: 4.5, speed: 2.4 });

        if (w >= 760) {
          drawIsometricGift(sCtx, w - (rightOffset + 116 * sc), baseY + 3, 29 * sc, 29 * sc, 8.5 * sc, -1, rubyStyle, 0.025);
          giftBowGlints.push({ x: w - (rightOffset + 119 * sc), y: baseY - 30 * sc, r: 3.1 * sc, phase: 5.1, speed: 1.8 });
          drawLayeredPinecone(sCtx, w - (rightOffset + 142 * sc), baseY + 1, -0.55, 0.85 * sc);
          drawVintageOrnament(sCtx, w - (rightOffset + 156 * sc), baseY - 4 * sc, 6.2 * sc, "ruby", "snowflake", false);
          drawMiniLantern(sCtx, w - (rightOffset + 176 * sc), baseY + 2, 0.92 * sc);
          lanterns.push({ x: w - (rightOffset + 176 * sc), y: baseY - 11 * sc, sc: sc });
          fairyLights.push({
            x: w - (rightOffset + 176 * sc), y: baseY - 10 * sc,
            tone: "gold", r: 5.2 * sc, phase: 2.1, speed: 1.7
          });
        }

        var lCount = w < 640 ? 8 : 16;
        for (var k = 0; k < lCount; k++) {
          var isRight = k % 2 === 1;
          var span = (w < 640 ? 115 : 168) * sc;
          var gx = isRight ? w - (rightOffset + rng() * span) : leftOffset + rng() * span;
          var gy = baseY - (6 + rng() * 42 * sc);
          fairyLights.push({
            x: gx,
            y: gy,
            tone: k % 4 === 0 ? "gold" : k % 4 === 1 ? "pearl" : k % 4 === 2 ? "ruby" : "ice",
            r: (w < 640 ? 2.4 : 3.1) + rng() * 1.3,
            phase: rng() * 6.28,
            speed: 1.4 + rng() * 1.6
          });
        }
      }

      var frontSnowH = w < 640 ? 15 : 21;
      drawSnowBankLayer(
        sCtx, w, sceneBottom, h, frontSnowH, 2.35,
        "rgba(255, 255, 255, 0.98)", "rgba(218, 239, 255, 0.92)",
        dockLift > 0 ? "rgba(18, 39, 78, 0.92)" : "rgba(147, 197, 253, 0.74)",
        true
      );

      if (dockLift > 0) {
        var dockFade = sCtx.createLinearGradient(0, sceneBottom - 4, 0, h);
        dockFade.addColorStop(0, "rgba(12, 28, 60, 0)");
        dockFade.addColorStop(0.55, "rgba(10, 22, 48, 0.62)");
        dockFade.addColorStop(1, "rgba(6, 12, 29, 0.92)");
        sCtx.fillStyle = dockFade;
        sCtx.fillRect(0, sceneBottom - 4, w, h - sceneBottom + 6);
      }

      var spCount = w < 640 ? 8 : 18;
      for (var sp = 0; sp < spCount; sp++) {
        snowSparkles.push({
          x: 14 + rng() * Math.max(10, w - 28),
          y: sceneBottom - (4 + rng() * (frontSnowH * 0.72)),
          r: 2.2 + rng() * 1.5,
          phase: rng() * 6.28,
          speed: 2.0 + rng() * 2.6
        });
      }

      var mCount = w < 640 ? 8 : 18;
      for (var m = 0; m < mCount; m++) {
        footerMotes.push({
          x: rng() * w,
          y: rng() * Math.max(20, sceneBottom - 14),
          vx: -0.1 + rng() * 0.25,
          vy: 0.14 + rng() * 0.22,
          r: 0.9 + rng() * 1.1,
          alpha: 0.25 + rng() * 0.35,
          phase: rng() * 6.28,
          warm: activeSeason === "newyear" && m % 3 === 0
        });
      }

      paintStaticAndLights(0, true, 0);
      canvas.classList.add("is-ready");
    };

    var bindGiftEasterEgg = function () {
      if (clickBound) return;
      clickBound = true;
      footer.addEventListener("click", function (e) {
        if (!isAnimActive() || activeSeason !== "newyear" || giftHitZones.length === 0) return;
        if (e.target && e.target.closest && e.target.closest("a, button, input, label")) return;
        var rect = footer.getBoundingClientRect();
        var rx = e.clientX - rect.left;
        var ry = e.clientY - rect.top;
        for (var i = 0; i < giftHitZones.length; i++) {
          var z = giftHitZones[i];
          var dx = rx - z.x, dy = ry - z.y;
          if (dx * dx + dy * dy <= z.r * z.r) {
            var palette = ["254,240,138", "255,255,255", "251,113,133", "125,211,252", "52,211,153"];
            for (var p = 0; p < 24; p++) {
              var ang = -Math.PI * 0.12 - Math.random() * Math.PI * 0.76;
              var spd = 1.4 + Math.random() * 2.6;
              giftSparks.push({
                x: rx + (Math.random() - 0.5) * 16,
                y: ry + (Math.random() - 0.5) * 10,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 0.6,
                grav: 0.055,
                r: 2.6 + Math.random() * 3.0,
                rays: p % 2 === 0 ? 8 : 4,
                life: 1,
                decay: 0.016 + Math.random() * 0.012,
                rgb: palette[p % palette.length]
              });
            }
            if (giftSparks.length > 72) giftSparks = giftSparks.slice(giftSparks.length - 72);
            if (garlandCtrl && typeof garlandCtrl.triggerCelebrationWave === "function") {
              garlandCtrl.triggerCelebrationWave();
            }
            wake();
            break;
          }
        }
      });
    };

    var stepFooter = function (ts) {
      if (!isAnimActive() || !isVisible || doc.hidden) {
        loopTask.stop();
        return;
      }
      if (activeSeason !== "newyear" && activeSeason !== "winter") {
        loopTask.stop();
        return;
      }
      paintStaticAndLights(ts * 0.001, false, ts);
    };

    var loopTask = registerLoopTask(stepFooter, function () {
      if (giftSparks.length > 0 || shootingStar.active) return 0;
      return isHighActive() ? 36 : 64;
    });

    var wake = function () {
      if (isAnimActive() && isVisible && !doc.hidden && (activeSeason === "newyear" || (activeSeason === "winter" && isHighActive()))) {
        loopTask.start();
      } else {
        loopTask.stop();
      }
    };

    bindGiftEasterEgg();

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
      },
      triggerShootingStar: function () {
        if (!isHighActive()) return;
        spawnShootingStar(performance.now());
        wake();
      }
    };
  }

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
    var w = 0, h = 0, dpr = 1, isVisible = true, clickBound = false;
    var windX = 0, windY = 0, targetWindX = 0, targetWindY = 0;
    var cursorX = -999, cursorY = -999, lastHeroMoveX = 0, lastTreeShedMs = 0, lastOrnHitMs = 0, lastFrameTs = 0;
    var horizonBackBuf = null, horizonFrontBuf = null, horizonHeight = 72;
    var backParticles = [], frontParticles = [], pozemka = [], sunMotes = [];
    var heroTrees = [], landingZones = [], landingGlints = [], landingPuffs = [];
    var eveningBokeh = [], horizonTwinkles = [], starSparks = [], treePowder = [], heroPillars = [];
    var treeImpulses = [0, 0], treeImpulseVels = [0, 0];
    var treeEchos = [
      { active: false, startMs: 0, dur: 1650, lastTier: -1 },
      { active: false, startMs: 0, dur: 1650, lastTier: -1 }
    ];
    var squall = { active: false, startMs: 0, dur: 4400, nextAt: performance.now() + 9500, strength: 0, shedDone: false };
    var starBoost = 0, seededKey = "";

    var AUTUMN_RGB = ["245,158,11", "234,88,12", "217,119,6", "251,191,36", "185,28,28"];
    var SPRING_RGB = ["255,228,236", "251,182,206", "249,168,212", "255,255,255"];

    var resolveNextSectionBgColor = function () {
      try {
        var el = hero.nextElementSibling;
        while (el) {
          if (!el.classList.contains("hidden") && !el.hasAttribute("hidden")) {
            var bg = win.getComputedStyle(el).backgroundColor;
            if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
            break;
          }
          el = el.nextElementSibling;
        }
      } catch (_) {}
      return "#f4f6fb";
    };

    var sampleHorizonTopY = function (x) {
      var u = x / Math.max(1, w);
      var edgeRise = Math.pow(Math.abs(u - 0.5) * 2, 1.7) * (w < 768 ? 14 : 26);
      var wave = Math.sin(x * 0.0085 + 0.6) * 8 + Math.cos(x * 0.021 + 1.4) * 4.5;
      return h - (horizonHeight * 0.48 + edgeRise + wave);
    };

    var rebuildHorizon = function () {
      horizonBackBuf = null;
      horizonFrontBuf = null;
      horizonTwinkles = [];
      heroPillars = [];
      if (!w || !h || (activeSeason !== "newyear" && activeSeason !== "winter")) return;

      horizonHeight = w < 768 ? 58 : 78;
      var bh = horizonHeight + 34;
      var pw = Math.max(1, Math.floor(w * dpr));
      var ph = Math.max(1, Math.floor(bh * dpr));
      var nextBg = resolveNextSectionBgColor();

      var makeBuf = function () {
        var c = doc.createElement("canvas");
        c.width = pw;
        c.height = ph;
        var c2 = c.getContext("2d");
        if (c2) c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { canvas: c, ctx: c2 };
      };

      var bBuf = makeBuf();
      var fBuf = makeBuf();
      if (!bBuf.ctx || !fBuf.ctx) return;

      var bc = bBuf.ctx;
      var fc = fBuf.ctx;
      var baseOffY = h - bh;

      var backG = bc.createLinearGradient(0, 6, 0, bh);
      backG.addColorStop(0, "rgba(219, 238, 255, 0.72)");
      backG.addColorStop(0.55, "rgba(186, 224, 253, 0.86)");
      backG.addColorStop(0.84, "rgba(186, 224, 253, 0.55)");
      backG.addColorStop(1, "rgba(235, 240, 248, 0)");
      bc.fillStyle = backG;
      bc.beginPath();
      bc.moveTo(0, bh + 2);
      for (var bx = 0; bx <= w + 16; bx += 16) {
        var cx = Math.min(w, bx);
        var by = sampleHorizonTopY(cx) - baseOffY - 12 - Math.sin(cx * 0.012 + 2.1) * 6;
        bc.lineTo(cx, by);
      }
      bc.lineTo(w, bh + 2);
      bc.closePath();
      bc.fill();

      var frontG = fc.createLinearGradient(0, 14, 0, bh);
      frontG.addColorStop(0, "rgba(255, 255, 255, 0.99)");
      frontG.addColorStop(0.36, "rgba(241, 248, 255, 0.97)");
      frontG.addColorStop(0.68, "rgba(214, 235, 254, 0.94)");
      frontG.addColorStop(0.86, "rgba(230, 240, 251, 0.97)");
      frontG.addColorStop(1, nextBg);
      fc.fillStyle = frontG;
      fc.beginPath();
      fc.moveTo(0, bh + 2);
      for (var fx = 0; fx <= w + 14; fx += 14) {
        var fcx = Math.min(w, fx);
        fc.lineTo(fcx, sampleHorizonTopY(fcx) - baseOffY);
      }
      fc.lineTo(w, bh + 2);
      fc.closePath();
      fc.fill();
      applySnowGrainOverlay(fc, 0.64);

      // Sculpted wind-blown sastrugi ridges & crust micro-scales
      fc.save();
      fc.clip();
      var rngR = makeRng(2026771);
      var ridgeCount = Math.max(7, Math.floor(w / 105));
      for (var r = 0; r < ridgeCount; r++) {
        var rx = ((r + 0.25 + rngR() * 0.5) / ridgeCount) * w;
        var ry = sampleHorizonTopY(rx) - baseOffY + 10 + rngR() * 18;
        var rrx = 36 + rngR() * 48;
        var rry = 5.2 + rngR() * 5.2;
        var rGrad = fc.createLinearGradient(rx - rrx * 0.45, ry - rry, rx + rrx * 0.45, ry + rry);
        rGrad.addColorStop(0, "rgba(255, 255, 255, 0.88)");
        rGrad.addColorStop(0.45, "rgba(240, 248, 255, 0.14)");
        rGrad.addColorStop(1, "rgba(59, 130, 246, 0.22)");
        fc.fillStyle = rGrad;
        fc.beginPath();
        fc.ellipse(rx, ry, rrx, rry, -0.11, 0, Math.PI * 2);
        fc.fill();

        fc.strokeStyle = "rgba(255, 255, 255, 0.72)";
        fc.lineWidth = 0.95;
        fc.beginPath();
        fc.moveTo(rx - rrx * 0.68, ry - rry * 0.15);
        fc.quadraticCurveTo(rx - rrx * 0.12, ry - rry * 0.82, rx + rrx * 0.52, ry - rry * 0.24);
        fc.stroke();
      }

      // Seamless bottom transition feather into the next page section (zero harsh cutoff!)
      var seamG = fc.createLinearGradient(0, bh - 24, 0, bh);
      seamG.addColorStop(0, "rgba(244, 246, 251, 0)");
      seamG.addColorStop(0.55, "rgba(239, 244, 250, 0.52)");
      seamG.addColorStop(1, nextBg);
      fc.fillStyle = seamG;
      fc.fillRect(0, bh - 24, w, 26);
      fc.restore();

      // Dual rim light along the snow horizon crest (cool sky underside + golden highlight near right tree)
      fc.strokeStyle = "rgba(147, 197, 253, 0.46)";
      fc.lineWidth = 2.4;
      fc.beginPath();
      for (var rx1 = 0; rx1 <= w + 14; rx1 += 14) {
        var rcx1 = Math.min(w, rx1);
        var ry1 = sampleHorizonTopY(rcx1) - baseOffY + 1.4;
        if (rx1 === 0) fc.moveTo(rcx1, ry1);
        else fc.lineTo(rcx1, ry1);
      }
      fc.stroke();

      var crestGrad = fc.createLinearGradient(0, 0, w, 0);
      crestGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      crestGrad.addColorStop(0.62, "rgba(255, 255, 255, 0.98)");
      crestGrad.addColorStop(0.84, activeSeason === "newyear" ? "rgba(254, 243, 199, 0.98)" : "rgba(240, 249, 255, 0.98)");
      crestGrad.addColorStop(1, "rgba(255, 255, 255, 0.95)");
      fc.strokeStyle = crestGrad;
      fc.lineWidth = 1.65;
      fc.beginPath();
      for (var rx2 = 0; rx2 <= w + 14; rx2 += 14) {
        var rcx = Math.min(w, rx2);
        var ry2 = sampleHorizonTopY(rcx) - baseOffY + 0.5;
        if (rx2 === 0) fc.moveTo(rcx, ry2);
        else fc.lineTo(rcx, ry2);
      }
      fc.stroke();

      var rngT = makeRng(2026441);
      var twCount = w < 768 ? 12 : 26;
      for (var tw = 0; tw < twCount; tw++) {
        var tx = 18 + rngT() * Math.max(20, w - 36);
        var yL = sampleHorizonTopY(Math.max(0, tx - 14));
        var yR = sampleHorizonTopY(Math.min(w, tx + 14));
        var ty = sampleHorizonTopY(tx) + 6 + rngT() * 18;
        horizonTwinkles.push({
          x: tx,
          y: Math.min(h - 16, ty),
          slope: Math.max(-1, Math.min(1, (yR - yL) * 0.16)),
          r: 2.0 + rngT() * 1.8,
          phase: rngT() * 6.28,
          speed: 1.8 + rngT() * 2.4
        });
      }

      if (w >= 768) {
        var pCount = 5;
        for (var pi = 0; pi < pCount; pi++) {
          heroPillars.push({
            x: w * (0.48 + (pi / pCount) * 0.46) + (rngT() - 0.5) * 35,
            width: 14 + rngT() * 22,
            height: h * (0.34 + rngT() * 0.28),
            phase: rngT() * 6.28,
            speed: 0.45 + rngT() * 0.5,
            warm: activeSeason === "newyear" && pi % 2 === 0
          });
        }
      }

      horizonBackBuf = { canvas: bBuf.canvas, bh: bh };
      horizonFrontBuf = { canvas: fBuf.canvas, bh: bh };
    };

    var measureLandingZones = function () {
      landingZones = [];
      if (!isHighActive()) return;
      var heroRect = hero.getBoundingClientRect();
      if (!heroRect.width || !heroRect.height) return;
      var targets = [doc.getElementById("live-widget-card"), doc.querySelector(".chalkboard-card")];
      for (var i = 0; i < targets.length; i++) {
        var el = targets[i];
        if (!el) continue;
        var r = el.getBoundingClientRect();
        if (r.width > 40 && r.height > 40) {
          landingZones.push({
            x1: r.left - heroRect.left + 12,
            x2: r.right - heroRect.left - 12,
            y: r.top - heroRect.top - 4
          });
        }
      }
    };

    var rebuildHeroTrees = function () {
      heroTrees = [];
      eveningBokeh = [];
      treeImpulses = [0, 0];
      treeImpulseVels = [0, 0];
      if (w < 840 || !canRenderStatic()) return;
      if (activeSeason === "newyear" || activeSeason === "winter") {
        var deco = activeSeason === "newyear";
        var mainH = Math.min(h * 0.84, 470);
        var mainW = mainH * 0.72;
        var mainX = Math.max(8, w - mainW - 22);
        var mainGroundY = sampleHorizonTopY(mainX + mainW * 0.5) + 14;
        var mainTree = createTreeModel(mainW, mainH, deco, 901, true, true);
        if (mainTree) {
          heroTrees.push({
            tree: mainTree,
            x: mainX,
            y: mainGroundY - mainTree.groundY,
            alpha: deco ? 0.94 : 0.76
          });
        }

        if (w >= 1240) {
          var sideH = mainH * 0.64, sideW = sideH * 0.72;
          var sideX = 12;
          var sideGroundY = sampleHorizonTopY(sideX + sideW * 0.5) + 12;
          var sideTree = createTreeModel(sideW, sideH, deco, 412, false, true);
          if (sideTree) {
            heroTrees.push({
              tree: sideTree,
              x: sideX,
              y: sideGroundY - sideTree.groundY,
              alpha: deco ? 0.66 : 0.48
            });
          }
        }

        if (deco && isHighActive()) {
          var rngB = makeRng(202688);
          for (var b = 0; b < 11; b++) {
            eveningBokeh.push({
              x: w * (0.58 + rngB() * 0.38),
              y: h * (0.14 + rngB() * 0.74),
              r: 18 + rngB() * 34,
              tone: b % 3 === 0 ? "gold" : b % 3 === 1 ? "pearl" : "ruby",
              phase: rngB() * 6.28,
              speed: 0.7 + rngB() * 0.9
            });
          }
        }
      }
    };

    var shedTreeSnow = function (treeEntry, nearX, nearY, count, pushVx, fracMin, fracMax) {
      if (!treeEntry || !treeEntry.tree) return;
      var tips = treeEntry.tree.boughTips || [];
      var filtered = tips;
      if (typeof fracMin === "number" && typeof fracMax === "number" && tips.length > 0) {
        filtered = [];
        for (var ti = 0; ti < tips.length; ti++) {
          if (tips[ti].frac >= fracMin && tips[ti].frac <= fracMax) filtered.push(tips[ti]);
        }
        if (filtered.length === 0) filtered = tips;
      }

      for (var i = 0; i < count; i++) {
        var sx, sy;
        if (nearX !== null && nearY !== null) {
          sx = nearX + (Math.random() - 0.5) * 34;
          sy = nearY + (Math.random() - 0.5) * 24;
        } else if (filtered.length > 0) {
          var pick = filtered[Math.floor(Math.random() * filtered.length)];
          sx = treeEntry.x + pick.x + (Math.random() - 0.5) * 14;
          sy = treeEntry.y + pick.y + (Math.random() - 0.5) * 10;
        } else {
          sx = treeEntry.x + treeEntry.tree.w * (0.25 + Math.random() * 0.5);
          sy = treeEntry.y + treeEntry.tree.h * (0.2 + Math.random() * 0.55);
        }
        treePowder.push({
          x: sx,
          y: sy,
          vx: (pushVx || 0.6) + (Math.random() - 0.4) * 1.1,
          vy: 0.28 + Math.random() * 0.62,
          r: 1.1 + Math.random() * 1.9,
          life: 0.86 + Math.random() * 0.25,
          decay: 0.011 + Math.random() * 0.008,
          sparkle: i % 2 === 0
        });
      }
      if (treePowder.length > 90) treePowder = treePowder.slice(treePowder.length - 90);
    };

    var triggerTreeEcho = function (treeIdx) {
      if (!isHighActive() || heroTrees.length === 0) return;
      var idx = typeof treeIdx === "number" && treeIdx >= 0 && treeIdx < heroTrees.length ? treeIdx : 0;
      var ec = treeEchos[idx];
      if (!ec) return;
      ec.active = true;
      ec.startMs = performance.now();
      ec.lastTier = -1;
      var sOrns = heroTrees[idx].tree && heroTrees[idx].tree.swingOrnaments;
      if (sOrns) {
        for (var i = 0; i < sOrns.length; i++) sOrns[i].echoHit = false;
      }
    };

    var triggerSquall = function () {
      if (!isHighActive() || (activeSeason !== "newyear" && activeSeason !== "winter")) return;
      squall.active = true;
      squall.startMs = performance.now();
      squall.dur = 4200 + Math.random() * 1600;
      squall.shedDone = false;
    };

    var drawDaytimeSunbeams = function (ctx, t) {
      if (w < 680) return;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var beams = [
        { x: w * 0.66, width: 120, angle: 0.34, alpha: 0.075, phase: 0.2 },
        { x: w * 0.82, width: 165, angle: 0.36, alpha: 0.095, phase: 1.9 },
        { x: w * 0.96, width: 135, angle: 0.38, alpha: 0.07, phase: 3.4 }
      ];
      for (var i = 0; i < beams.length; i++) {
        var bm = beams[i];
        var swayX = Math.sin(t * 0.22 + bm.phase) * 18;
        var pulse = 0.8 + 0.2 * Math.sin(t * 0.45 + bm.phase);
        var topX = bm.x + swayX;
        var botX = topX - h * Math.tan(bm.angle);
        var grad = ctx.createLinearGradient(topX, 0, botX, h * 0.88);
        var a = bm.alpha * pulse;
        grad.addColorStop(0, "rgba(255, 250, 224, " + a.toFixed(3) + ")");
        grad.addColorStop(0.48, "rgba(224, 242, 254, " + (a * 0.52).toFixed(3) + ")");
        grad.addColorStop(1, "rgba(224, 242, 254, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(topX - bm.width * 0.4, -10);
        ctx.lineTo(topX + bm.width * 0.6, -10);
        ctx.lineTo(botX + bm.width * 1.1, h * 0.92);
        ctx.lineTo(botX - bm.width * 0.2, h * 0.92);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    var drawHeroDepthMist = function (ctx) {
      var mistTop = h - horizonHeight - 62;
      var mistG = ctx.createLinearGradient(0, mistTop, 0, h - 18);
      mistG.addColorStop(0, "rgba(224, 242, 254, 0)");
      mistG.addColorStop(0.58, isEveningScene() ? "rgba(186, 224, 253, 0.11)" : "rgba(240, 249, 255, 0.22)");
      mistG.addColorStop(1, "rgba(224, 242, 254, 0)");
      ctx.fillStyle = mistG;
      ctx.fillRect(0, mistTop, w, h - mistTop - 16);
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
      rebuildHorizon();
      measureLandingZones();
      rebuildHeroTrees();
    };

    var seedParticles = function () {
      backParticles = [];
      frontParticles = [];
      pozemka = [];
      sunMotes = [];
      landingGlints = [];
      landingPuffs = [];
      treePowder = [];
      var high = isHighActive();
      var weatherKey = (liveWeather.isSnow ? "S" : "C") + (isDeepFrost() ? "D" : "N");
      seededKey = activeSeason + ":" + activeTime + ":" + (high ? "H" : "B") + ":" + weatherKey;
      var bw = w || 1280, bh = h || 680;
      var denseMul = high ? (bw < 768 ? 0.65 : 1) : 0.34;
      if (liveWeather.isSnow) denseMul *= 1.24;

      if (activeSeason === "winter" || activeSeason === "newyear") {
        var bCount = Math.max(20, Math.min(118, Math.round(86 * denseMul)));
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
          var fCount = Math.min(22, Math.round(16 * denseMul));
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

          var pzCount = bw < 768 ? 14 : 28;
          for (var pz = 0; pz < pzCount; pz++) {
            pozemka.push({
              x: Math.random() * bw,
              lift: 2 + Math.random() * 30,
              len: 20 + Math.random() * 44,
              thick: 1.2 + Math.random() * 2.2,
              speed: 1.6 + Math.random() * 2.4,
              phase: Math.random() * 6.28,
              alpha: 0.16 + Math.random() * 0.28
            });
          }

          if (!isEveningScene() && bw >= 680) {
            for (var sm = 0; sm < 18; sm++) {
              sunMotes.push({
                x: bw * (0.44 + Math.random() * 0.52),
                y: Math.random() * (bh * 0.82),
                vx: -0.08 + Math.random() * 0.22,
                vy: 0.08 + Math.random() * 0.16,
                r: 1.4 + Math.random() * 1.9,
                phase: Math.random() * 6.28,
                speed: 2.2 + Math.random() * 2.8
              });
            }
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
        if (high && isDeepFrost()) {
          for (var dd = 0; dd < 26; dd++) {
            backParticles.push({
              kind: "diamond", x: Math.random() * bw, y: Math.random() * bh,
              r: 1.5 + Math.random() * 1.8, vx: -0.08 + Math.random() * 0.2,
              vy: 0.1 + Math.random() * 0.18, phase: Math.random() * 6.28, speed: 3.5 + Math.random() * 3.5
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

    var updateAndDrawList = function (ctx, list, t, gust, speedScale, allowVortex, checkLandings) {
      var weatherWind = liveWeather.ready ? Math.min(2.4, liveWeather.wind * 0.14) : 0.28;
      var sq = squall.strength;
      var high = isHighActive();
      var warmLitScene = high && activeSeason === "newyear";
      var evening = isEveningScene();
      var slipY = scrollSlipY;
      var slipAbs = Math.abs(slipY);

      for (var i = 0; i < list.length; i++) {
        var p = list[i];
        if (p.kind === "flake") {
          var prevY = p.y;
          var curlX = 0, curlY = 0;
          if (high) {
            curlX = (Math.cos(p.y * 0.0085 + t * 0.48) * 0.58 + Math.cos(p.y * 0.017 - p.x * 0.0055 + t * 0.85) * 0.34) * p.sway;
            curlY = (Math.sin(p.x * 0.009 + t * 0.42) * 0.22 - Math.cos(p.x * 0.016 + p.y * 0.006 - t * 0.66) * 0.14) * p.depth;
          } else {
            curlX = Math.sin(t * 1.2 + p.phase) * p.sway;
          }

          var slipSwirlX = slipAbs > 0.15 ? Math.sin(p.phase + t * 2.2) * slipAbs * 0.075 * p.depth : 0;
          var stepVx = (p.vx + curlX + slipSwirlX + (windX * 1.65 + gust + weatherWind + sq * 2.55) * p.depth) * speedScale;
          var stepVy = (p.vy + curlY + sq * 0.38 * p.depth + windY * 0.28 * p.depth - slipY * 0.22 * p.depth) * speedScale;
          p.x += stepVx;
          p.y += stepVy;
          p.rot += (p.vrot + (gust + curlX * 0.4 + weatherWind * 0.5 + sq * 1.6 + slipAbs * 0.14) * 0.008) * speedScale;
          p.tumble += p.vtumble * speedScale;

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

          if (checkLandings && stepVy > 0 && p.sprite < 4 && landingZones.length > 0 && landingGlints.length < 28) {
            for (var lz = 0; lz < landingZones.length; lz++) {
              var z = landingZones[lz];
              if (prevY <= z.y && p.y >= z.y && p.x >= z.x1 && p.x <= z.x2 && Math.random() < 0.38) {
                landingGlints.push({
                  x: p.x,
                  y: z.y + (Math.random() - 0.5) * 4,
                  r: Math.min(6.5, p.size * 0.38),
                  life: 1,
                  decay: 0.016 + Math.random() * 0.01
                });
                for (var pf = 0; pf < 3; pf++) {
                  landingPuffs.push({
                    x: p.x + (Math.random() - 0.5) * 8,
                    y: z.y,
                    vx: (Math.random() - 0.5) * 0.8 + (weatherWind + sq) * 0.22,
                    vy: -(0.18 + Math.random() * 0.35),
                    r: 1.0 + Math.random() * 1.5,
                    life: 0.85,
                    decay: 0.022 + Math.random() * 0.012
                  });
                }
                if (landingPuffs.length > 48) landingPuffs = landingPuffs.slice(landingPuffs.length - 48);
                p.y = -24;
                p.x = Math.random() * w;
                break;
              }
            }
          }

          if (p.y > h + 30) { p.y = -26; p.x = Math.random() * w; }
          if (p.y < -34) { p.y = h + 24; p.x = Math.random() * w; }
          if (p.x > w + 32) p.x = -28;
          if (p.x < -32) p.x = w + 28;

          var spCold = snowSprites.cold[p.sprite] || snowSprites.cold[0];
          if (spCold) {
            var warmFactor = 0;
            if (warmLitScene) {
              var topWarm = p.y < 155 ? (1 - p.y / 155) * (evening ? 0.82 : 0.62) : 0;
              var rightWarm = p.x > w * 0.54 ? Math.min(1, (p.x - w * 0.54) / Math.max(1, w * 0.34)) * (evening ? 0.88 : 0.52) : 0;
              warmFactor = Math.min(0.9, Math.max(topWarm, rightWarm));
            }

            if (high && p.depth > 1.4 && (sq > 0.22 || slipAbs > 4.5)) {
              var blurStrength = Math.max(sq, Math.min(1, slipAbs / 14));
              var streakLen = Math.min(26, (Math.abs(stepVx) + Math.abs(stepVy)) * blurStrength * 3.1);
              if (streakLen > 3) {
                var sGrad = ctx.createLinearGradient(p.x, p.y, p.x - stepVx * 3.0, p.y - stepVy * 3.0);
                var sRgb = warmFactor > 0.35 ? "254,243,199" : "232,246,255";
                sGrad.addColorStop(0, "rgba(" + sRgb + "," + (p.alpha * blurStrength * 0.42).toFixed(3) + ")");
                sGrad.addColorStop(1, "rgba(" + sRgb + ",0)");
                ctx.strokeStyle = sGrad;
                ctx.lineWidth = Math.max(1.2, p.size * 0.14);
                ctx.lineCap = "round";
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x - stepVx * 2.8, p.y - stepVy * 2.8);
                ctx.stroke();
              }
            }

            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            if (p.sprite < 4) {
              var sy = 0.58 + 0.42 * Math.abs(Math.cos(p.tumble));
              ctx.scale(1, sy);
            }
            ctx.globalAlpha = p.alpha;
            ctx.drawImage(spCold, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
            if (warmFactor > 0.08 && snowSprites.warm[p.sprite]) {
              ctx.globalAlpha = p.alpha * warmFactor;
              ctx.drawImage(snowSprites.warm[p.sprite], -p.size * 0.5, -p.size * 0.5, p.size, p.size);
            }
            ctx.restore();
          }
        } else if (p.kind === "diamond") {
          p.x += (p.vx + (weatherWind + sq * 1.4) * 0.4 + Math.sin(t * 1.4 + p.phase) * 0.18) * speedScale;
          p.y += (p.vy - slipY * 0.08) * speedScale;
          if (p.y > h + 10) { p.y = -8; p.x = Math.random() * w; }
          if (p.y < -12) { p.y = h + 6; p.x = Math.random() * w; }
          if (p.x > w + 10) p.x = -8;
          var dtTw = Math.pow(0.5 + 0.5 * Math.sin(t * p.speed + p.phase), 4);
          if (dtTw > 0.18) {
            drawPrismaticGlint(ctx, p.x, p.y, p.r * (0.7 + dtTw * 1.1), dtTw * 0.9);
          }
        } else if (p.kind === "spark") {
          p.x += (p.vx + windX * 0.7) * speedScale;
          p.y += (p.vy + Math.sin(t * 2 + p.phase) * 0.16 - slipY * 0.12) * speedScale;
          if (p.y < -14) { p.y = h + 12; p.x = Math.random() * w; }
          if (p.y > h + 16) { p.y = -10; p.x = Math.random() * w; }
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

    var drawGroundedHeroBackdrop = function (t, isStaticPass, dt, echoProgs) {
      var isCold = activeSeason === "newyear" || activeSeason === "winter";
      if (!isCold) return;

      if (horizonBackBuf) {
        bCtx.drawImage(horizonBackBuf.canvas, 0, h - horizonBackBuf.bh, w, horizonBackBuf.bh);
      }

      if (!isStaticPass && isHighActive()) {
        drawHeroDepthMist(bCtx);
      }

      for (var ti = 0; ti < heroTrees.length; ti++) {
        var ht = heroTrees[ti];
        var shX = ht.x + ht.tree.cx;
        var shY = ht.y + ht.tree.groundY - 4;
        var shW = ht.tree.w * 0.44;
        bCtx.save();
        var cSh = bCtx.createRadialGradient(shX, shY, 4, shX, shY, shW);
        cSh.addColorStop(0, "rgba(10, 28, 66, 0.34)");
        cSh.addColorStop(0.55, "rgba(30, 58, 128, 0.16)");
        cSh.addColorStop(1, "rgba(30, 58, 128, 0)");
        bCtx.fillStyle = cSh;
        bCtx.beginPath();
        bCtx.ellipse(shX, shY, shW, Math.max(9, shW * 0.18), 0, 0, Math.PI * 2);
        bCtx.fill();
        bCtx.restore();

        if (!isStaticPass && isHighActive()) {
          var ep = echoProgs && typeof echoProgs[ti] === "number" ? echoProgs[ti] : -1;
          paintTreeLiveLights(bCtx, ht.tree, ht.x, ht.y, t, ht.alpha, ti === 0 ? starBoost : starBoost * 0.5, squall.strength, treeImpulses[ti] || 0, dt || 0.016, ep);
        } else {
          paintTreeStatic(bCtx, ht.tree, ht.x, ht.y, ht.alpha);
        }
      }

      if (horizonFrontBuf) {
        bCtx.drawImage(horizonFrontBuf.canvas, 0, h - horizonFrontBuf.bh, w, horizonFrontBuf.bh);
      }

      if (!isStaticPass && isHighActive() && horizonTwinkles.length > 0) {
        bCtx.save();
        bCtx.globalCompositeOperation = "lighter";
        var viewSlope = cursorX > 0 ? (cursorX / Math.max(1, w) - 0.5) * 2 : Math.sin(scrollAnglePos * Math.PI * 2 + t * 0.35);
        var waveX = scrollGlintEnergy > 0.03 ? scrollAnglePos * (w + 160) - 80 : -999;

        for (var tw = 0; tw < horizonTwinkles.length; tw++) {
          var htw = horizonTwinkles[tw];
          var gl = Math.pow(0.5 + 0.5 * Math.sin(t * htw.speed + htw.phase), 6);
          var slopeAlign = Math.max(0, 1 - Math.abs((htw.slope || 0) - viewSlope * 0.85) * 1.1);
          if (waveX > -40) {
            var wd = Math.abs(htw.x - waveX);
            if (wd < 145) gl = Math.max(gl, (1 - wd / 145) * (0.45 + slopeAlign * 0.55) * scrollGlintEnergy);
          }
          if (cursorX > 0 && cursorY > h - horizonHeight - 40) {
            var cd = Math.abs(htw.x - cursorX);
            if (cd < 130) gl = Math.max(gl, (1 - cd / 130) * (0.4 + slopeAlign * 0.6) * 0.96);
          }
          if (gl > 0.24) {
            drawPrismaticGlint(bCtx, htw.x, htw.y, htw.r * (0.62 + gl * 0.95), gl * 0.92);
          }
        }
        bCtx.restore();
      }
    };

    var renderStaticHero = function () {
      if (!w || !h) resize();
      if (!w || !h) return;
      bCtx.clearRect(0, 0, w, h);
      fCtx.clearRect(0, 0, w, h);
      if ((activeSeason === "newyear" || activeSeason === "winter") && (isEveningScene() || isDeepFrost()) && w >= 768) {
        drawLunarHalo(bCtx, w * 0.86, Math.min(130, h * 0.2), 11, isEveningScene() ? 0.42 : 0.28, 0);
      }
      drawGroundedHeroBackdrop(0, true, 0.016, null);
    };

    var drawFrame = function (ts) {
      if (!isAnimActive() || !isVisible || doc.hidden) {
        loopTask.stop();
        return;
      }
      if (!w || !h) resize();
      var high = isHighActive();
      var isCold = activeSeason === "newyear" || activeSeason === "winter";
      var dt = lastFrameTs ? Math.min(0.032, Math.max(0.004, (ts - lastFrameTs) / 1000)) : 0.016;
      lastFrameTs = ts;

      var weatherKey = (liveWeather.isSnow ? "S" : "C") + (isDeepFrost() ? "D" : "N");
      var wantKey = activeSeason + ":" + activeTime + ":" + (high ? "H" : "B") + ":" + weatherKey;
      if (seededKey !== wantKey || backParticles.length === 0) {
        seedParticles();
        rebuildHorizon();
        rebuildHeroTrees();
        measureLandingZones();
      }

      bCtx.clearRect(0, 0, w, h);
      if (high) fCtx.clearRect(0, 0, w, h);

      windX += (targetWindX - windX) * 0.045;
      windY += (targetWindY - windY) * 0.045;
      targetWindX *= 0.95;
      targetWindY *= 0.95;
      if (starBoost > 0.005) starBoost *= 0.965;
      else starBoost = 0;

      var echoProgs = [-1, -1];
      for (var ti0 = 0; ti0 < 2; ti0++) {
        treeImpulseVels[ti0] += (-58 * treeImpulses[ti0] - 6.8 * treeImpulseVels[ti0]) * dt;
        treeImpulses[ti0] += treeImpulseVels[ti0] * dt;
        if (Math.abs(treeImpulses[ti0]) < 0.002 && Math.abs(treeImpulseVels[ti0]) < 0.01) {
          treeImpulses[ti0] = 0;
          treeImpulseVels[ti0] = 0;
        }

        var ec = treeEchos[ti0];
        if (ec.active && heroTrees[ti0]) {
          var prog = (ts - ec.startMs) / ec.dur;
          if (prog >= 1.25) {
            ec.active = false;
            echoProgs[ti0] = -1;
          } else {
            echoProgs[ti0] = prog;
            var tierStep = Math.floor(prog * 5);
            if (tierStep > ec.lastTier && tierStep >= 0 && tierStep < 5) {
              ec.lastTier = tierStep;
              shedTreeSnow(heroTrees[ti0], null, null, 6, 0.9 + squall.strength * 0.8, tierStep * 0.2, (tierStep + 1) * 0.22);
            }
          }
        }
      }

      if (high && isCold) {
        if (!squall.active && ts >= squall.nextAt) {
          squall.active = true;
          squall.startMs = ts;
          squall.dur = 4000 + Math.random() * 1800;
          squall.shedDone = false;
        }
        if (squall.active) {
          var sqProg = (ts - squall.startMs) / squall.dur;
          if (sqProg >= 1) {
            squall.active = false;
            squall.strength = 0;
            var baseGap = liveWeather.ready && liveWeather.wind >= 8 ? 7200 : 11500;
            squall.nextAt = ts + baseGap + Math.random() * 4800;
          } else {
            squall.strength = Math.sin(sqProg * Math.PI);
            if (squall.strength > 0.72 && !squall.shedDone && heroTrees.length > 0) {
              squall.shedDone = true;
              triggerTreeEcho(0);
              treeImpulseVels[0] += 1.6;
            }
          }
        } else {
          squall.strength = 0;
        }
      } else {
        squall.strength = 0;
      }

      var t = ts * 0.001;
      var gust = Math.sin(t * 0.36) * 0.68 + Math.sin(t * 1.05) * 0.34;
      var speedScale = high ? 1 : 1.7;

      if (high && isCold) {
        bCtx.save();
        bCtx.globalCompositeOperation = "lighter";
        var ax = w * (0.5 + 0.16 * Math.sin(t * 0.25));
        var ag = bCtx.createRadialGradient(ax, 12, 10, ax, 20, w * 0.48);
        if (activeSeason === "newyear") {
          ag.addColorStop(0, isEveningScene() ? "rgba(254, 240, 138, 0.22)" : "rgba(254, 240, 138, 0.14)");
          ag.addColorStop(0.5, "rgba(125, 211, 252, 0.08)");
        } else {
          ag.addColorStop(0, "rgba(186, 230, 253, 0.16)");
          ag.addColorStop(0.5, "rgba(147, 197, 253, 0.07)");
        }
        ag.addColorStop(1, "rgba(15, 23, 42, 0)");
        bCtx.fillStyle = ag;
        bCtx.fillRect(0, 0, w, h * 0.45);

        if ((isEveningScene() || isDeepFrost()) && heroPillars.length > 0) {
          for (var hp = 0; hp < heroPillars.length; hp++) {
            var pil = heroPillars[hp];
            var pPulse = 0.65 + 0.35 * Math.sin(t * pil.speed + pil.phase);
            var pBaseY = sampleHorizonTopY(pil.x) + 12;
            var pTopY = Math.max(0, pBaseY - pil.height);
            var pilGrad = bCtx.createLinearGradient(pil.x, pBaseY, pil.x, pTopY);
            var pRgb = pil.warm ? "253, 224, 130" : "186, 230, 253";
            var pAlpha = (isEveningScene() ? 0.11 : 0.075) * pPulse;
            pilGrad.addColorStop(0, "rgba(" + pRgb + ", " + pAlpha.toFixed(3) + ")");
            pilGrad.addColorStop(0.55, "rgba(" + pRgb + ", " + (pAlpha * 0.45).toFixed(3) + ")");
            pilGrad.addColorStop(1, "rgba(" + pRgb + ", 0)");
            bCtx.fillStyle = pilGrad;
            bCtx.fillRect(pil.x - pil.width * 0.5, pTopY, pil.width, pBaseY - pTopY);
          }
        }

        if (activeSeason === "newyear" && isEveningScene() && eveningBokeh.length > 0) {
          for (var eb = 0; eb < eveningBokeh.length; eb++) {
            var bk = eveningBokeh[eb];
            var pulseB = 0.55 + 0.45 * Math.sin(t * bk.speed + bk.phase);
            stampGlowSprite(bCtx, bk.tone, bk.x, bk.y, bk.r, 0.16 * pulseB);
          }
        }
        bCtx.restore();

        if (!isEveningScene()) {
          drawDaytimeSunbeams(bCtx, t);
          if (sunMotes.length > 0) {
            bCtx.save();
            bCtx.globalCompositeOperation = "lighter";
            for (var smi = 0; smi < sunMotes.length; smi++) {
              var sm = sunMotes[smi];
              sm.x += sm.vx + Math.sin(t * 0.9 + sm.phase) * 0.12;
              sm.y += sm.vy - scrollSlipY * 0.08;
              if (sm.y > h * 0.86) { sm.y = 8; sm.x = w * (0.44 + Math.random() * 0.52); }
              if (sm.x > w - 10) sm.x = w * 0.46;
              if (sm.x < w * 0.42) sm.x = w * 0.94;
              var smGl = Math.pow(0.5 + 0.5 * Math.sin(t * sm.speed + sm.phase), 4);
              if (smGl > 0.22) {
                drawPrismaticGlint(bCtx, sm.x, sm.y, sm.r * (0.7 + smGl * 0.95), smGl * 0.68);
              }
            }
            bCtx.restore();
          }
        }

        if ((isEveningScene() || isDeepFrost()) && w >= 768) {
          drawLunarHalo(bCtx, w * 0.86, Math.min(130, h * 0.2), w >= 1200 ? 12 : 9.5, isEveningScene() ? 0.44 : 0.28, t);
        }
      }

      drawGroundedHeroBackdrop(t, false, dt, echoProgs);
      updateAndDrawList(bCtx, backParticles, t, gust, speedScale, high, false);

      if (high) {
        if (isCold && pozemka.length > 0) {
          var pWind = (liveWeather.ready ? Math.max(0.7, Math.min(2.6, 0.7 + liveWeather.wind * 0.14)) : 1) + squall.strength * 1.45;
          var pzLiftScroll = Math.max(0, Math.min(16, Math.abs(scrollSlipY) * 0.9));
          fCtx.save();
          for (var pz = 0; pz < pozemka.length; pz++) {
            var pw = pozemka[pz];
            pw.x += (pw.speed * pWind + Math.max(0, gust) * 0.8 + Math.max(0, windX) * 0.9);
            if (pw.x - pw.len > w + 20) pw.x = -pw.len - Math.random() * 40;
            var py = sampleHorizonTopY(Math.max(0, Math.min(w, pw.x))) - pw.lift - pzLiftScroll + Math.sin(t * 2.4 + pw.phase) * 4.5;
            var pGrad = fCtx.createLinearGradient(pw.x - pw.len, py, pw.x, py);
            pGrad.addColorStop(0, "rgba(255,255,255,0)");
            pGrad.addColorStop(0.5, "rgba(240,249,255," + Math.min(0.55, pw.alpha * (1 + squall.strength * 0.65)).toFixed(3) + ")");
            pGrad.addColorStop(1, "rgba(255,255,255,0)");
            fCtx.strokeStyle = pGrad;
            fCtx.lineWidth = pw.thick;
            fCtx.lineCap = "round";
            fCtx.beginPath();
            fCtx.moveTo(pw.x - pw.len, py + 2);
            fCtx.quadraticCurveTo(pw.x - pw.len * 0.5, py - 2.5, pw.x, py);
            fCtx.stroke();
          }
          fCtx.restore();
        }

        if (treePowder.length > 0) {
          var aliveTp = [];
          var tpWind = (liveWeather.ready ? Math.min(1.8, liveWeather.wind * 0.1) : 0.25) + squall.strength * 1.8;
          for (var tp = 0; tp < treePowder.length; tp++) {
            var pd = treePowder[tp];
            pd.x += pd.vx + tpWind * 0.4 + windX * 0.45;
            pd.y += pd.vy - scrollSlipY * 0.1;
            pd.vy += 0.018;
            pd.vx *= 0.985;
            pd.life -= pd.decay;
            if (pd.life > 0.03 && pd.y < h + 8) {
              if (pd.sparkle) {
                drawStarGlint(fCtx, pd.x, pd.y, pd.r * 1.6 * pd.life, "rgba(248,252,255," + pd.life.toFixed(3) + ")", 4);
              } else {
                fCtx.fillStyle = "rgba(240,249,255," + (pd.life * 0.85).toFixed(3) + ")";
                fCtx.beginPath();
                fCtx.arc(pd.x, pd.y, pd.r, 0, Math.PI * 2);
                fCtx.fill();
              }
              aliveTp.push(pd);
            }
          }
          treePowder = aliveTp;
        }

        updateAndDrawList(fCtx, frontParticles, t, gust, 1, true, isCold);

        if (landingPuffs.length > 0) {
          var alivePf = [];
          for (var lpi = 0; lpi < landingPuffs.length; lpi++) {
            var lp = landingPuffs[lpi];
            lp.x += lp.vx;
            lp.y += lp.vy;
            lp.vy += 0.025;
            lp.life -= lp.decay;
            if (lp.life > 0.03) {
              fCtx.fillStyle = "rgba(248,252,255," + (lp.life * 0.78).toFixed(3) + ")";
              fCtx.beginPath();
              fCtx.arc(lp.x, lp.y, lp.r, 0, Math.PI * 2);
              fCtx.fill();
              alivePf.push(lp);
            }
          }
          landingPuffs = alivePf;
        }

        if (landingGlints.length > 0) {
          fCtx.save();
          fCtx.globalCompositeOperation = "lighter";
          var aliveG = [];
          for (var lg = 0; lg < landingGlints.length; lg++) {
            var gl = landingGlints[lg];
            gl.life -= gl.decay;
            if (gl.life > 0.03) {
              var flash = Math.sin(gl.life * Math.PI);
              drawPrismaticGlint(fCtx, gl.x, gl.y, gl.r * (0.7 + flash * 0.9), flash * 0.95);
              aliveG.push(gl);
            }
          }
          landingGlints = aliveG;
          fCtx.restore();
        }

        if (starSparks.length > 0) {
          fCtx.save();
          fCtx.globalCompositeOperation = "lighter";
          var aliveS = [];
          for (var ss = 0; ss < starSparks.length; ss++) {
            var spk = starSparks[ss];
            spk.x += spk.vx;
            spk.y += spk.vy;
            spk.vy += spk.grav;
            spk.vx *= 0.985;
            spk.life -= spk.decay;
            if (spk.life > 0.02) {
              drawStarGlint(fCtx, spk.x, spk.y, spk.r * spk.life, "rgba(" + spk.rgb + "," + spk.life.toFixed(3) + ")", spk.rays);
              aliveS.push(spk);
            }
          }
          starSparks = aliveS;
          fCtx.restore();
        }
      }
    };

    var loopTask = registerLoopTask(drawFrame, function () {
      return isHighActive() ? 0 : 42;
    });

    var bindStarEasterEgg = function () {
      if (clickBound) return;
      clickBound = true;
      hero.addEventListener("click", function (e) {
        if (!isHighActive() || activeSeason !== "newyear" || heroTrees.length === 0) return;
        if (e.target && e.target.closest && e.target.closest("a, button, input, select, textarea, label, .chalkboard-card, .live-widget")) {
          return;
        }
        var rect = hero.getBoundingClientRect();
        var rx = e.clientX - rect.left;
        var ry = e.clientY - rect.top;

        for (var i = 0; i < heroTrees.length; i++) {
          var ht = heroTrees[i];
          if (!ht.tree || !ht.tree.star) continue;
          var sx = ht.x + ht.tree.star.x;
          var sy = ht.y + ht.tree.star.y;
          var dx = rx - sx, dy = ry - sy;
          if (dx * dx + dy * dy <= 1600) {
            starBoost = 1;
            treeImpulseVels[i] += 2.2;
            triggerTreeEcho(i);
            var palette = ["254,240,138", "255,255,255", "251,191,36", "125,211,252"];
            for (var p = 0; p < 28; p++) {
              var ang = (p / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
              var spd = 1.2 + Math.random() * 2.8;
              starSparks.push({
                x: sx,
                y: sy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 0.4,
                grav: 0.036,
                r: 2.8 + Math.random() * 3.4,
                rays: p % 2 === 0 ? 8 : 4,
                life: 1,
                decay: 0.014 + Math.random() * 0.01,
                rgb: palette[p % palette.length]
              });
            }
            if (starSparks.length > 84) starSparks = starSparks.slice(starSparks.length - 84);
            if (garlandCtrl && typeof garlandCtrl.triggerCelebrationWave === "function") {
              garlandCtrl.triggerCelebrationWave();
            }
            break;
          }
        }
      });
    };

    var sync = function () {
      var isCold = activeSeason === "newyear" || activeSeason === "winter";
      if (!canRenderStatic()) {
        doc.documentElement.removeAttribute("data-season-canvas");
        loopTask.stop();
        if (w && h) { bCtx.clearRect(0, 0, w, h); fCtx.clearRect(0, 0, w, h); }
        return;
      }

      if (isAnimActive() && isVisible && !doc.hidden) {
        doc.documentElement.setAttribute("data-season-canvas", "active");
        resize();
        var weatherKey = (liveWeather.isSnow ? "S" : "C") + (isDeepFrost() ? "D" : "N");
        var wantKey = activeSeason + ":" + activeTime + ":" + (isHighActive() ? "H" : "B") + ":" + weatherKey;
        if (seededKey !== wantKey) {
          seedParticles();
          rebuildHorizon();
          rebuildHeroTrees();
        }
        lastFrameTs = performance.now();
        loopTask.start();
      } else if (isCold && !isAnimActive()) {
        doc.documentElement.setAttribute("data-season-canvas", "static");
        loopTask.stop();
        resize();
        renderStaticHero();
      } else {
        doc.documentElement.removeAttribute("data-season-canvas");
        loopTask.stop();
        if (w && h) { bCtx.clearRect(0, 0, w, h); fCtx.clearRect(0, 0, w, h); }
      }
    };

    bindStarEasterEgg();

    // Keep bottom horizon seamless if #school-publications toggles visibility after CSV load
    var pubSection = doc.getElementById("school-publications");
    if (pubSection && typeof win.MutationObserver === "function") {
      new win.MutationObserver(function () {
        if (w && h && (activeSeason === "newyear" || activeSeason === "winter")) {
          rebuildHorizon();
          if (!isAnimActive() && canRenderStatic()) renderStaticHero();
        }
      }).observe(pubSection, { attributes: true, attributeFilter: ["class"] });
    }

    if (isDesktopHover()) {
      hero.addEventListener("pointermove", function (e) {
        if (!isHighActive()) return;
        var rect = hero.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        var prevX = lastHeroMoveX || cursorX;
        cursorX = e.clientX - rect.left;
        cursorY = e.clientY - rect.top;
        lastHeroMoveX = cursorX;
        targetWindX = (cursorX / rect.width - 0.5) * 2.2;
        targetWindY = (cursorY / rect.height - 0.5) * 1.1;

        var now = performance.now();
        if ((activeSeason === "newyear" || activeSeason === "winter") && heroTrees.length > 0) {
          var moveDx = cursorX - prevX;
          var dir = moveDx === 0 ? 1 : moveDx > 0 ? 1 : -1;

          if (now - lastOrnHitMs > 55) {
            for (var oi0 = 0; oi0 < heroTrees.length; oi0++) {
              var oht = heroTrees[oi0];
              var sOrns = oht.tree && oht.tree.swingOrnaments;
              if (!sOrns || sOrns.length === 0) continue;
              for (var oj = 0; oj < sOrns.length; oj++) {
                var orn = sOrns[oj];
                var ocx = oht.x + orn.x;
                var ocy = oht.y + orn.y + orn.sprite.cyOffset;
                var odx = cursorX - ocx, ody = cursorY - ocy;
                if (odx * odx + ody * ody < 540 && orn.boost < 0.55) {
                  lastOrnHitMs = now;
                  orn.vel = Math.max(-5.2, Math.min(5.2, orn.vel - dir * Math.min(4.2, Math.max(1.8, Math.abs(moveDx) * 0.2))));
                  orn.boost = 1;
                  treeImpulseVels[oi0] = Math.max(-4.5, Math.min(4.5, treeImpulseVels[oi0] + dir * 0.9));
                  shedTreeSnow(oht, ocx, ocy, 4, dir * 0.7);
                  break;
                }
              }
            }
          }

          if (now - lastTreeShedMs > 110) {
            for (var ti = 0; ti < heroTrees.length; ti++) {
              var ht = heroTrees[ti];
              var tx0 = ht.x + ht.tree.w * 0.12;
              var tx1 = ht.x + ht.tree.w * 0.88;
              var ty0 = ht.y + ht.tree.h * 0.14;
              var ty1 = ht.y + ht.tree.h * 0.88;
              if (cursorX >= tx0 && cursorX <= tx1 && cursorY >= ty0 && cursorY <= ty1) {
                lastTreeShedMs = now;
                treeImpulseVels[ti] = Math.max(-4.5, Math.min(4.5, treeImpulseVels[ti] + dir * Math.min(2.4, Math.max(0.7, Math.abs(moveDx) * 0.08))));
                shedTreeSnow(ht, cursorX, cursorY, 5, dir * 0.85);
                break;
              }
            }
          }
        }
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
    return {
      sync: sync,
      triggerSquall: triggerSquall,
      triggerTreeEcho: triggerTreeEcho,
      resize: function () {
        resize();
        if (!isAnimActive() && canRenderStatic() && (activeSeason === "newyear" || activeSeason === "winter")) {
          renderStaticHero();
        }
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
          } else if (overrideSeason === key && (key === "summer" || key === "newyear" || key === "winter")) {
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
      if (k === "summer" || k === "newyear" || k === "winter") {
        btns[i].textContent = overrideSeason === k && activeTime === "evening" ? SEASON_LABELS[k] + " (вечер)" : SEASON_LABELS[k];
      }
    }
  }

  function applySeasonState(userTriggered) {
    activeSeason = overrideSeason || detectCalendarSeason();
    activeTime = overrideTime || detectDayTime(activeSeason);

    doc.documentElement.setAttribute("data-season", activeSeason);
    doc.documentElement.setAttribute("data-season-time", activeTime);

    if (garlandCtrl) garlandCtrl.sync();
    if (heroCtrl) heroCtrl.sync();
    for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
    if (footerCtrl) footerCtrl.sync();
    syncPreviewBarButtons();

    if (userTriggered) {
      var label = SEASON_LABELS[activeSeason] || activeSeason;
      if (activeTime === "evening" && (activeSeason === "newyear" || activeSeason === "winter" || activeSeason === "summer")) {
        label += " (вечер)";
      }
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

    if (win.__yambirnoWeather) {
      ingestWeatherPayload(win.__yambirnoWeather);
    }

    activeSeason = overrideSeason || detectCalendarSeason();
    activeTime = overrideTime || detectDayTime(activeSeason);
    doc.documentElement.setAttribute("data-season", activeSeason);
    doc.documentElement.setAttribute("data-season-time", activeTime);

    bindGlobalScrollGlint();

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

    win.addEventListener("yambirno:weather", function (e) {
      if (e && e.detail && ingestWeatherPayload(e.detail)) {
        if (garlandCtrl) garlandCtrl.sync();
        if (heroCtrl) heroCtrl.sync();
        for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
        if (footerCtrl) footerCtrl.sync();
      }
    });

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
    getTimeMode: function () { return activeTime; },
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
    setWeatherPreview: function (temp, wind, isSnow) {
      ingestWeatherPayload({ temp: temp, wind: wind, isSnow: Boolean(isSnow), code: isSnow ? 73 : 0 });
      applySeasonState(false);
    },
    triggerFestiveWave: function () {
      if (garlandCtrl && typeof garlandCtrl.triggerCelebrationWave === "function") {
        garlandCtrl.triggerCelebrationWave();
      }
    },
    triggerSquall: function () {
      if (heroCtrl && typeof heroCtrl.triggerSquall === "function") {
        heroCtrl.triggerSquall();
      }
    },
    triggerTreeEcho: function () {
      if (heroCtrl && typeof heroCtrl.triggerTreeEcho === "function") {
        heroCtrl.triggerTreeEcho(0);
      }
    },
    triggerShootingStar: function () {
      if (footerCtrl && typeof footerCtrl.triggerShootingStar === "function") {
        footerCtrl.triggerShootingStar();
      }
    },
    showPreviewBar: mountPreviewBar
  };
})(window, document);
