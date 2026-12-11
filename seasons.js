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

  var SCRIPT_BASE = (function () {
    try {
      var cur = doc.currentScript;
      if (cur && cur.src) return cur.src.replace(/[^/]*([?#].*)?$/, "");
    } catch (_) {}
    try {
      if (win.location && win.location.pathname.indexOf("/yambirno-school/") === 0) {
        return "/yambirno-school/";
      }
    } catch (_) {}
    return "./";
  })();

  var activeSeason = "newyear";
  var activeTime = "day";
  var overrideSeason = null;
  var overrideTime = null;
  var previewBarEl = null;
  var resizeTimer = 0;

  var scrollGlintEnergy = 0;
  var scrollAnglePos = 0;
  var scrollSlipY = 0;
  var lastGlobalScrollY = win.scrollY || 0;
  var scrollGlintBound = false;

  var moduleFactories = {};
  var loadingScripts = {};
  var activeModuleKey = null;
  var activeModuleCtrl = null;
  var moduleLoadSeq = 0;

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
      if (!task || !task.active) continue;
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
      lastRun: 0,
      destroyed: false
    };
    loopTasks.push(task);
    return {
      start: function () {
        if (task.destroyed || !isAnimActive() || doc.hidden) return;
        task.active = true;
        if (!masterRafId) {
          masterRafId = win.requestAnimationFrame(runMasterLoop);
        }
      },
      stop: function () {
        task.active = false;
      },
      destroy: function () {
        task.active = false;
        task.destroyed = true;
        var idx = loopTasks.indexOf(task);
        if (idx !== -1) loopTasks.splice(idx, 1);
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

  // Zero-hard-edge elliptical radial wash (fixes clipped oval contours!)
  function drawSoftEllipseGlow(ctx, cx, cy, rx, ry, rgb, alpha, rot) {
    if (rx <= 0.5 || ry <= 0.5 || alpha <= 0.004) return;
    ctx.save();
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, "rgba(" + rgb + "," + alpha.toFixed(3) + ")");
    g.addColorStop(0.32, "rgba(" + rgb + "," + (alpha * 0.56).toFixed(3) + ")");
    g.addColorStop(0.68, "rgba(" + rgb + "," + (alpha * 0.16).toFixed(3) + ")");
    g.addColorStop(1, "rgba(" + rgb + ",0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  var bakedGlowSprites = null;
  var bakedFlareSprites = null;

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

  function getModuleKeyForSeason(seasonName) {
    if (seasonName === "newyear" || seasonName === "winter") return "winter";
    if (seasonName === "spring") return "spring";
    if (seasonName === "summer") return "summer";
    return "autumn";
  }

  function unmountActiveModule() {
    if (activeModuleCtrl && typeof activeModuleCtrl.unmount === "function") {
      try { activeModuleCtrl.unmount(); } catch (_) {}
    }
    activeModuleCtrl = null;
    activeModuleKey = null;
    doc.documentElement.removeAttribute("data-season-canvas");
  }

  function activateModuleForSeason(seasonName) {
    var wantKey = getModuleKeyForSeason(seasonName);
    if (activeModuleKey === wantKey && activeModuleCtrl) {
      if (typeof activeModuleCtrl.sync === "function") activeModuleCtrl.sync();
      return;
    }

    var seq = ++moduleLoadSeq;

    var mountLoaded = function () {
      if (seq !== moduleLoadSeq) return;
      var factory = moduleFactories[wantKey];
      if (typeof factory !== "function") return;
      unmountActiveModule();
      activeModuleKey = wantKey;
      activeModuleCtrl = factory(coreApi) || null;
      if (activeModuleCtrl && typeof activeModuleCtrl.mount === "function") {
        activeModuleCtrl.mount();
      } else if (activeModuleCtrl && typeof activeModuleCtrl.sync === "function") {
        activeModuleCtrl.sync();
      }
    };

    if (moduleFactories[wantKey]) {
      mountLoaded();
      return;
    }

    if (loadingScripts[wantKey]) {
      loadingScripts[wantKey].push(mountLoaded);
      return;
    }

    loadingScripts[wantKey] = [mountLoaded];
    var script = doc.createElement("script");
    script.src = SCRIPT_BASE + "seasons/" + wantKey + ".js";
    script.async = true;
    script.onload = function () {
      var cbs = loadingScripts[wantKey] || [];
      delete loadingScripts[wantKey];
      for (var i = 0; i < cbs.length; i++) cbs[i]();
    };
    script.onerror = function () {
      delete loadingScripts[wantKey];
    };
    (doc.head || doc.documentElement).appendChild(script);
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

    activateModuleForSeason(activeSeason);
    syncPreviewBarButtons();

    if (userTriggered) {
      var label = SEASON_LABELS[activeSeason] || activeSeason;
      if (activeTime === "evening" && (activeSeason === "newyear" || activeSeason === "winter" || activeSeason === "summer")) {
        label += " (вечер)";
      }
      notifyToast(overrideSeason ? "Сезон (предпросмотр): " + label : "Сезон: Авто (" + label + ")");
    }
  }

  var coreApi = {
    GARLAND_TONES: GARLAND_TONES,
    BULB_PAL: BULB_PAL,
    getSeason: function () { return activeSeason; },
    getTimeMode: function () { return activeTime; },
    getWeather: function () { return liveWeather; },
    isDeepFrost: isDeepFrost,
    isExtremeFrost: isExtremeFrost,
    isThawWeather: isThawWeather,
    getSnowCapLevel: getSnowCapLevel,
    isEveningScene: isEveningScene,
    getGfxTier: getGfxTier,
    isA11yActive: isA11yActive,
    isReducedMotion: isReducedMotion,
    isDesktopHover: isDesktopHover,
    canRenderStatic: canRenderStatic,
    isHighActive: isHighActive,
    isAnimActive: isAnimActive,
    getTargetDpr: getTargetDpr,
    getScrollState: function () {
      return {
        glintEnergy: scrollGlintEnergy,
        anglePos: scrollAnglePos,
        slipY: scrollSlipY
      };
    },
    registerLoopTask: registerLoopTask,
    makeRng: makeRng,
    drawStarGlint: drawStarGlint,
    drawPrismaticGlint: drawPrismaticGlint,
    drawSoftEllipseGlow: drawSoftEllipseGlow,
    getGlowSprites: getGlowSprites,
    getAnamorphicFlareSprites: getAnamorphicFlareSprites,
    stampGlowSprite: stampGlowSprite,
    stampFlareSprite: stampFlareSprite,
    registerModule: function (moduleKey, factoryFn) {
      moduleFactories[moduleKey] = factoryFn;
    }
  };

  win.__YambirnoSeasonCore = coreApi;

  function bootSeasons() {
    if (win.__yambirnoWeather) {
      ingestWeatherPayload(win.__yambirnoWeather);
    }

    bindGlobalScrollGlint();
    applySeasonState(false);

    win.addEventListener("yambirno:weather", function (e) {
      if (e && e.detail && ingestWeatherPayload(e.detail)) {
        if (activeModuleCtrl && typeof activeModuleCtrl.sync === "function") {
          activeModuleCtrl.sync();
        }
      }
    });

    win.addEventListener("yambirno:gfxchange", function () {
      applySeasonState(false);
    });

    win.addEventListener("resize", function () {
      if (resizeTimer) win.clearTimeout(resizeTimer);
      resizeTimer = win.setTimeout(function () {
        if (activeModuleCtrl && typeof activeModuleCtrl.resize === "function") {
          activeModuleCtrl.resize();
        }
      }, 160);
    }, { passive: true });

    if (doc.body && typeof win.MutationObserver === "function") {
      new win.MutationObserver(function () {
        if (activeModuleCtrl && typeof activeModuleCtrl.sync === "function") {
          activeModuleCtrl.sync();
        }
      }).observe(doc.body, {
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
      if (activeModuleCtrl && typeof activeModuleCtrl.sync === "function") {
        activeModuleCtrl.sync();
      }
    },
    triggerFestiveWave: function () {
      if (activeModuleCtrl && typeof activeModuleCtrl.triggerFestiveWave === "function") {
        activeModuleCtrl.triggerFestiveWave();
      }
    },
    triggerSquall: function () {
      if (activeModuleCtrl && typeof activeModuleCtrl.triggerSquall === "function") {
        activeModuleCtrl.triggerSquall();
      }
    },
    triggerTreeEcho: function () {
      if (activeModuleCtrl && typeof activeModuleCtrl.triggerTreeEcho === "function") {
        activeModuleCtrl.triggerTreeEcho();
      }
    },
    triggerShootingStar: function () {
      if (activeModuleCtrl && typeof activeModuleCtrl.triggerShootingStar === "function") {
        activeModuleCtrl.triggerShootingStar();
      }
    },
    showPreviewBar: mountPreviewBar
  };
})(window, document);
