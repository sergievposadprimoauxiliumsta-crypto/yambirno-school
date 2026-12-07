(function (win, doc) {
  "use strict";

  if (win.__yambirnoCinemaBooted) return;
  win.__yambirnoCinemaBooted = true;

  var TIER_LABELS = { high: "Ультра", balanced: "Стандарт", lite: "Эконом" };
  var MODE_LABELS = { auto: "Авто", high: "Максимум", lite: "Эконом" };

  var SPOTLIGHT_GRID_SEL =
    ".facts-grid, .pillars-grid, .teachers-grid, .success-grid, .contacts-grid, .publications-grid, .info-blocks-grid, .steps-guide-grid, .gallery-grid";
  var TILT_CARD_SEL =
    ".fact-card, .success-card, .pillar-card, .teacher-card, .info-box, .contact-card";
  var MAGNETIC_SEL =
    ".hero-actions .btn, .cta-bottom-action .btn-cta, .nav-cta-btn, #scroll-top-btn, .qr-share-actions .btn-max, .brand .logo-img";
  var RIPPLE_SEL =
    ".btn, .btn-pub-action, .digital-tab-btn, .topic-chip, .pub-filter-chip, .btn-share-chat, .btn-max-mini, .btn-copy-mini, .btn-copy-ticket, .btn-refresh, .chalk-btn, .chalk-reveal-btn, .dock-btn";

  var flipUpdaters = [];
  var springNodes = new Set();
  var springRafId = 0;
  var springLastTs = 0;
  var resizeRafId = 0;
  var scrollRafId = 0;
  var statsAnimatedOnce = false;
  var heroCanvasCtrl = null;
  var chalkDustCtrl = null;
  var quickDockSyncFn = null;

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
    var tier = getGfxTier();
    var reduced = false;
    try {
      reduced = Boolean(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (_) {}
    var isA11y = Boolean(doc.body && doc.body.classList.contains("visually-impaired"));
    return tier === "lite" || reduced || isA11y;
  }

  function isHighActive() {
    return getGfxTier() === "high" && !isReducedOrLite();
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
    }, 3000);
  }

  function createSvgUseIcon(symbolId, size) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = doc.createElementNS(ns, "svg");
    svg.setAttribute("class", "ui-ico");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    var use = doc.createElementNS(ns, "use");
    use.setAttribute("href", "#" + symbolId);
    svg.appendChild(use);
    return svg;
  }

  function refreshAllFlipIndicators() {
    for (var i = 0; i < flipUpdaters.length; i++) {
      flipUpdaters[i]();
    }
    if (typeof win.refreshAllGlidePills === "function") {
      win.refreshAllGlidePills();
    }
  }

  function syncA11yWithGfxEngine() {
    if (!doc.body) return;
    var pushState = function () {
      var isEnabled = doc.body.classList.contains("visually-impaired");
      if (win.YambirnoGfx && typeof win.YambirnoGfx.syncA11y === "function") {
        win.YambirnoGfx.syncA11y(isEnabled);
      }
    };
    pushState();
    if (typeof win.MutationObserver === "function") {
      new win.MutationObserver(pushState).observe(doc.body, {
        attributes: true,
        attributeFilter: ["class"]
      });
    }
  }

  function flushRevealAndCountersForLite() {
    if (!isReducedOrLite()) return;
    var pending = doc.querySelectorAll(".reveal.reveal-pending");
    for (var i = 0; i < pending.length; i++) {
      pending[i].classList.remove("reveal-pending");
      pending[i].classList.add("visible");
    }
    var statsBanner = doc.querySelector(".stats-banner");
    if (statsBanner) {
      statsBanner.classList.remove("stats-pending");
      statsBanner.classList.add("stats-animated");
      statsAnimatedOnce = true;
    }
    var counters = doc.querySelectorAll("[data-target]");
    for (var j = 0; j < counters.length; j++) {
      var el = counters[j];
      var target = parseFloat(el.getAttribute("data-target"));
      if (!isNaN(target)) {
        var decimals = parseInt(el.getAttribute("data-decimals") || "0", 10);
        var suffix = el.getAttribute("data-suffix") || "";
        el.textContent = target.toFixed(decimals) + suffix;
      }
    }
  }

  function enforceLiteLazyImages(rootNode) {
    if (getGfxTier() !== "lite") return;
    var scope = rootNode && rootNode.querySelectorAll ? rootNode : doc;
    var imgs = scope.querySelectorAll("img:not(#hero-backdrop-img):not(.logo-img)");
    for (var i = 0; i < imgs.length; i++) {
      if (!imgs[i].getAttribute("loading")) imgs[i].setAttribute("loading", "lazy");
      if (!imgs[i].getAttribute("decoding")) imgs[i].setAttribute("decoding", "async");
    }
  }

  function wakeSpringLoop() {
    if (springRafId || springNodes.size === 0) return;
    springLastTs = performance.now();
    springRafId = win.requestAnimationFrame(stepSpringLoop);
  }

  function stepSpringLoop(now) {
    springRafId = 0;
    var dt = Math.min(0.032, Math.max(0.004, (now - springLastTs) / 1000));
    springLastTs = now;

    if (!isHighActive() || doc.hidden) {
      springNodes.forEach(function (node) { node.snapToRest(); });
      springNodes.clear();
      return;
    }

    var stillMoving = false;
    springNodes.forEach(function (node) {
      if (node.tick(dt)) {
        stillMoving = true;
      } else {
        springNodes.delete(node);
      }
    });

    if (stillMoving && springNodes.size > 0) {
      springRafId = win.requestAnimationFrame(stepSpringLoop);
    }
  }

  function resetHighOnlyTransforms() {
    if (isHighActive()) return;

    springNodes.forEach(function (node) { node.snapToRest(); });
    springNodes.clear();

    var hero = doc.getElementById("hero-ambient");
    if (hero) {
      hero.style.setProperty("--hero-parallax", "0px");
      hero.style.setProperty("--hero-zoom", "1.03");
    }

    var tilted = doc.querySelectorAll(".tilt-card");
    for (var i = 0; i < tilted.length; i++) {
      tilted[i].classList.remove("is-spring-driven");
      tilted[i].style.setProperty("--rx", "0deg");
      tilted[i].style.setProperty("--ry", "0deg");
      tilted[i].style.setProperty("--lift-y", "0px");
    }

    var magnets = doc.querySelectorAll(".magnetic-target");
    for (var m = 0; m < magnets.length; m++) {
      magnets[m].classList.remove("is-spring-driven");
      magnets[m].style.setProperty("--mag-x", "0px");
      magnets[m].style.setProperty("--mag-y", "0px");
    }

    var grids = doc.querySelectorAll(".spotlight-grid");
    for (var g = 0; g < grids.length; g++) {
      grids[g].classList.remove("is-spotlight-active");
    }
  }

  function injectEditorialLayers() {
    var pillars = doc.querySelectorAll(".pillars-grid > .pillar-card");
    for (var i = 0; i < pillars.length; i++) {
      var card = pillars[i];
      if (!card.querySelector(".bento-watermark")) {
        var numEl = card.querySelector(".pillar-num");
        var match = numEl && numEl.textContent ? numEl.textContent.match(/\d+/) : null;
        var label = match ? match[0] : (i + 1 < 10 ? "0" + (i + 1) : String(i + 1));
        var wm = doc.createElement("span");
        wm.className = "bento-watermark";
        wm.setAttribute("aria-hidden", "true");
        wm.textContent = label;
        card.appendChild(wm);
      }
    }

    var grainHosts = doc.querySelectorAll(
      ".stats-banner, .cta-card, .facts-grid > .fact-card:first-child, .chalkboard-card"
    );
    for (var g = 0; g < grainHosts.length; g++) {
      if (!grainHosts[g].querySelector(".film-grain-layer")) {
        var grain = doc.createElement("span");
        grain.className = "film-grain-layer";
        grain.setAttribute("aria-hidden", "true");
        grainHosts[g].prepend(grain);
      }
    }

    var attachHolo = function (el, isSapphire) {
      if (!el || el.querySelector(".holo-sheen")) return;
      el.classList.add("holo-card");
      if (isSapphire) el.classList.add("holo-card--sapphire");
      var sheen = doc.createElement("span");
      sheen.className = "holo-sheen";
      sheen.setAttribute("aria-hidden", "true");
      el.appendChild(sheen);
    };

    var successCards = doc.querySelectorAll(".success-card");
    for (var s = 0; s < successCards.length; s++) {
      attachHolo(successCards[s], false);
    }

    attachHolo(doc.querySelector(".facts-grid > .fact-card:first-child"), true);

    var teacherCards = doc.querySelectorAll(".teacher-card");
    for (var t = 0; t < teacherCards.length; t++) {
      var badge = teacherCards[t].querySelector(".teacher-badge");
      if (!badge || badge.classList.contains("badge-outline")) continue;
      if (badge.classList.contains("badge-gold") || t < 3) {
        attachHolo(teacherCards[t], !badge.classList.contains("badge-gold"));
      }
    }
  }

  function initSpringTiltCards() {
    if (!isDesktopHover()) return;

    var bindCard = function (card) {
      if (!card || card.dataset.springTiltBound === "1") return;
      card.dataset.springTiltBound = "1";
      card.dataset.tiltBound = "1";
      card.classList.add("tilt-card");

      var isHolo = card.classList.contains("holo-card");
      var st = {
        rx: 0, ry: 0, lift: 0, angle: 115,
        vrx: 0, vry: 0, vlift: 0,
        trx: 0, try: 0, tlift: 0, tangle: 115,
        active: false
      };

      var node = {
        tick: function (dt) {
          st.vrx += ((st.trx - st.rx) * 210 - st.vrx * 22) * dt;
          st.vry += ((st.try - st.ry) * 210 - st.vry * 22) * dt;
          st.vlift += ((st.tlift - st.lift) * 210 - st.vlift * 22) * dt;
          st.rx += st.vrx * dt;
          st.ry += st.vry * dt;
          st.lift += st.vlift * dt;
          st.angle += (st.tangle - st.angle) * Math.min(1, dt * 11);

          card.style.setProperty("--rx", st.rx.toFixed(2) + "deg");
          card.style.setProperty("--ry", st.ry.toFixed(2) + "deg");
          card.style.setProperty("--lift-y", st.lift.toFixed(2) + "px");
          if (isHolo) card.style.setProperty("--holo-angle", st.angle.toFixed(1) + "deg");

          var settled =
            !st.active &&
            Math.abs(st.rx - st.trx) < 0.02 &&
            Math.abs(st.ry - st.try) < 0.02 &&
            Math.abs(st.lift - st.tlift) < 0.04 &&
            Math.abs(st.vrx) < 0.04 &&
            Math.abs(st.vry) < 0.04;

          if (settled) {
            node.snapToRest();
            return false;
          }
          return true;
        },
        snapToRest: function () {
          st.rx = st.ry = st.lift = st.vrx = st.vry = st.vlift = st.trx = st.try = st.tlift = 0;
          st.active = false;
          card.classList.remove("is-spring-driven");
          card.style.setProperty("--rx", "0deg");
          card.style.setProperty("--ry", "0deg");
          card.style.setProperty("--lift-y", "0px");
        }
      };

      card.addEventListener("pointermove", function (e) {
        if (!isHighActive()) return;
        var rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        var nx = (e.clientX - rect.left) / rect.width - 0.5;
        var ny = (e.clientY - rect.top) / rect.height - 0.5;
        st.trx = Math.max(-6, Math.min(6, ny * -10));
        st.try = Math.max(-6, Math.min(6, nx * 10));
        st.tlift = -5.5;
        st.tangle = 115 + nx * 64 + ny * 28;
        st.active = true;
        card.classList.add("is-spring-driven");
        springNodes.add(node);
        wakeSpringLoop();
      });

      card.addEventListener("pointerleave", function () {
        st.trx = 0;
        st.try = 0;
        st.tlift = 0;
        st.tangle = 115;
        st.active = false;
        if (isHighActive()) {
          springNodes.add(node);
          wakeSpringLoop();
        } else {
          node.snapToRest();
        }
      });
    };

    var cards = doc.querySelectorAll(TILT_CARD_SEL);
    for (var i = 0; i < cards.length; i++) bindCard(cards[i]);
  }

  function initSpringMagneticButtons() {
    if (!isDesktopHover()) return;

    var targets = doc.querySelectorAll(MAGNETIC_SEL);
    for (var i = 0; i < targets.length; i++) {
      (function (el) {
        if (el.dataset.magneticBound === "1") return;
        el.dataset.magneticBound = "1";
        el.classList.add("magnetic-target");

        var st = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, active: false };
        var node = {
          tick: function (dt) {
            st.vx += ((st.tx - st.x) * 260 - st.vx * 20) * dt;
            st.vy += ((st.ty - st.y) * 260 - st.vy * 20) * dt;
            st.x += st.vx * dt;
            st.y += st.vy * dt;

            el.style.setProperty("--mag-x", st.x.toFixed(2) + "px");
            el.style.setProperty("--mag-y", st.y.toFixed(2) + "px");

            var settled =
              !st.active &&
              Math.abs(st.x) < 0.03 &&
              Math.abs(st.y) < 0.03 &&
              Math.abs(st.vx) < 0.05 &&
              Math.abs(st.vy) < 0.05;

            if (settled) {
              node.snapToRest();
              return false;
            }
            return true;
          },
          snapToRest: function () {
            st.x = st.y = st.vx = st.vy = st.tx = st.ty = 0;
            st.active = false;
            el.classList.remove("is-spring-driven");
            el.style.setProperty("--mag-x", "0px");
            el.style.setProperty("--mag-y", "0px");
          }
        };

        var release = function () {
          st.tx = 0;
          st.ty = 0;
          st.active = false;
          if (isHighActive()) {
            springNodes.add(node);
            wakeSpringLoop();
          } else {
            node.snapToRest();
          }
        };

        el.addEventListener("pointermove", function (e) {
          if (!isHighActive() || el.disabled) return;
          var rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          var relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
          var relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
          st.tx = Math.max(-6, Math.min(6, relX * 6));
          st.ty = Math.max(-4.5, Math.min(4.5, relY * 4.5));
          st.active = true;
          el.classList.add("is-spring-driven");
          springNodes.add(node);
          wakeSpringLoop();
        });

        el.addEventListener("pointerleave", release);
        el.addEventListener("pointerdown", release);
      })(targets[i]);
    }
  }

  function initHeroGoldenHourCanvas() {
    var hero = doc.getElementById("hero-ambient");
    if (!hero) return;

    var canvas = doc.getElementById("hero-light-canvas");
    if (!canvas) {
      canvas = doc.createElement("canvas");
      canvas.id = "hero-light-canvas";
      canvas.className = "hero-light-canvas";
      canvas.setAttribute("aria-hidden", "true");
      var backdrop = doc.getElementById("hero-backdrop");
      if (backdrop && backdrop.parentNode === hero) {
        hero.insertBefore(canvas, backdrop.nextSibling);
      } else {
        hero.prepend(canvas);
      }
    }

    var ctx = null;
    try { ctx = canvas.getContext("2d"); } catch (_) { return; }
    if (!ctx) return;

    var width = 0, height = 0, dpr = 1, rafId = 0, isVisible = true;
    var breezeX = 0, breezeY = 0, targetBreezeX = 0, targetBreezeY = 0;
    var motes = [];

    var seedMotes = function () {
      motes = [];
      for (var i = 0; i < 26; i++) {
        motes.push({
          x: Math.random() * (width || 1200),
          y: Math.random() * (height || 640),
          r: 1.2 + Math.random() * 2.6,
          vx: 0.14 + Math.random() * 0.28,
          vy: -0.06 - Math.random() * 0.16,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.18 + Math.random() * 0.34,
          warm: i % 3 !== 0
        });
      }
    };

    var resize = function () {
      var rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(win.devicePixelRatio || 1, 1.5);
      width = Math.floor(rect.width);
      height = Math.floor(rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (motes.length === 0) seedMotes();
    };

    var draw = function (ts) {
      rafId = 0;
      if (!isHighActive() || !isVisible || doc.hidden) return;
      if (!width || !height) resize();

      ctx.clearRect(0, 0, width, height);
      breezeX += (targetBreezeX - breezeX) * 0.05;
      breezeY += (targetBreezeY - breezeY) * 0.05;
      targetBreezeX *= 0.94;
      targetBreezeY *= 0.94;

      var t = ts * 0.00045;
      var sunX = width * 0.78 + Math.sin(t) * 28 + breezeX * 14;
      var sunY = height * 0.12 + Math.cos(t * 0.8) * 16 + breezeY * 10;
      var rayRad = Math.max(width, height) * 0.72;

      var sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, rayRad);
      sunGrad.addColorStop(0, "rgba(254, 240, 138, 0.28)");
      sunGrad.addColorStop(0.32, "rgba(251, 191, 36, 0.11)");
      sunGrad.addColorStop(0.68, "rgba(96, 165, 250, 0.05)");
      sunGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, width, height);

      for (var i = 0; i < motes.length; i++) {
        var m = motes[i];
        m.x += m.vx + breezeX * 0.65;
        m.y += m.vy + Math.sin(t * 3 + m.phase) * 0.18 + breezeY * 0.4;
        if (m.x > width + 12) m.x = -12;
        if (m.x < -12) m.x = width + 12;
        if (m.y < -12) m.y = height + 12;
        if (m.y > height + 12) m.y = -12;

        var a = m.alpha * (0.65 + 0.35 * Math.sin(t * 4 + m.phase));
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = m.warm
          ? "rgba(254, 240, 138, " + a.toFixed(3) + ")"
          : "rgba(191, 219, 254, " + a.toFixed(3) + ")";
        ctx.fill();
      }
      rafId = win.requestAnimationFrame(draw);
    };

    var syncState = function () {
      if (isHighActive() && isVisible && !doc.hidden) {
        resize();
        if (!rafId) rafId = win.requestAnimationFrame(draw);
      } else {
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
        if (width && height) ctx.clearRect(0, 0, width, height);
      }
    };

    if (isDesktopHover()) {
      hero.addEventListener("pointermove", function (e) {
        if (!isHighActive()) return;
        var rect = hero.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        targetBreezeX = ((e.clientX - rect.left) / rect.width - 0.5) * 1.8;
        targetBreezeY = ((e.clientY - rect.top) / rect.height - 0.5) * 1.2;
      });
    }

    if ("IntersectionObserver" in win) {
      new win.IntersectionObserver(function (entries) {
        isVisible = Boolean(entries[0] && entries[0].isIntersecting);
        syncState();
      }, { threshold: 0.01 }).observe(hero);
    }

    doc.addEventListener("visibilitychange", syncState);
    win.addEventListener("resize", function () { if (isHighActive()) resize(); }, { passive: true });
    heroCanvasCtrl = { sync: syncState };
    syncState();
  }

  function initChalkboardDustParticles() {
    var stage = doc.getElementById("chalkboard-stage");
    var wipeEl = doc.getElementById("chalkboard-wet-wipe");
    if (!stage || !wipeEl) return;

    var canvas = stage.querySelector(".chalk-dust-canvas");
    if (!canvas) {
      canvas = doc.createElement("canvas");
      canvas.className = "chalk-dust-canvas";
      canvas.setAttribute("aria-hidden", "true");
      stage.appendChild(canvas);
    }

    var ctx = null;
    try { ctx = canvas.getContext("2d"); } catch (_) { return; }
    if (!ctx) return;

    var particles = [], rafId = 0, w = 0, h = 0;

    var resize = function () {
      var rect = stage.getBoundingClientRect();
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
      if (!isHighActive() || doc.hidden || particles.length === 0) {
        particles = [];
        if (w && h) ctx.clearRect(0, 0, w, h);
        return;
      }
      ctx.clearRect(0, 0, w, h);
      var alive = [];
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.025;
        p.vx *= 0.985;
        p.life -= p.decay;
        if (p.life > 0.02) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(248, 250, 252, " + (p.life * 0.55).toFixed(3) + ")";
          ctx.fill();
          alive.push(p);
        }
      }
      particles = alive;
      if (particles.length > 0) {
        rafId = win.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    var spawnBurst = function () {
      if (!isHighActive() || doc.hidden) return;
      resize();
      if (!w || !h) return;
      for (var i = 0; i < 34; i++) {
        particles.push({
          x: w * (0.14 + Math.random() * 0.72),
          y: h * (0.28 + Math.random() * 0.44),
          vx: 0.7 + Math.random() * 1.9,
          vy: -0.9 + Math.random() * 1.2,
          r: 0.9 + Math.random() * 2.1,
          life: 0.65 + Math.random() * 0.35,
          decay: 0.014 + Math.random() * 0.012
        });
      }
      if (!rafId) rafId = win.requestAnimationFrame(tick);
    };

    if (typeof win.MutationObserver === "function") {
      var wasWiping = false;
      new win.MutationObserver(function () {
        var nowWiping = wipeEl.classList.contains("wiping");
        if (nowWiping && !wasWiping) spawnBurst();
        wasWiping = nowWiping;
      }).observe(wipeEl, { attributes: true, attributeFilter: ["class"] });
    }

    chalkDustCtrl = {
      clear: function () {
        particles = [];
        if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
        if (w && h) ctx.clearRect(0, 0, w, h);
      }
    };
  }

  function initFloatingHeaderAndHeroCinema() {
    var header = doc.querySelector(".site-header");
    var hero = doc.getElementById("hero-ambient");
    var heroInView = true;

    if (hero && "IntersectionObserver" in win) {
      new win.IntersectionObserver(function (entries) {
        heroInView = Boolean(entries[0] && entries[0].isIntersecting);
      }, { threshold: 0 }).observe(hero);
    }

    var syncScroll = function () {
      scrollRafId = 0;
      var y = win.scrollY || doc.documentElement.scrollTop || 0;
      if (header) header.classList.toggle("is-scrolled", y > 28);
      if (hero && heroInView && isHighActive() && isDesktopHover()) {
        hero.style.setProperty("--hero-parallax", Math.min(y * 0.16, 54).toFixed(1) + "px");
        hero.style.setProperty("--hero-zoom", (1.04 + Math.min(y / 2800, 0.075)).toFixed(4));
      }
    };

    win.addEventListener("scroll", function () {
      if (!scrollRafId) scrollRafId = win.requestAnimationFrame(syncScroll);
    }, { passive: true });
    syncScroll();
  }

  function initSchoolQuickDock() {
    var hero = doc.getElementById("hero-ambient");
    var liveWidget = doc.getElementById("live-widget-card");
    if (!hero || !liveWidget || doc.getElementById("school-quick-dock")) return;

    var dock = doc.createElement("nav");
    dock.id = "school-quick-dock";
    dock.className = "school-quick-dock";
    dock.setAttribute("aria-label", "Быстрый доступ к разделам портала");

    var statusPill = doc.createElement("span");
    statusPill.className = "dock-status-pill";
    var statusDot = doc.createElement("span");
    statusDot.className = "dock-status-dot";
    statusDot.setAttribute("aria-hidden", "true");
    var statusText = doc.createElement("span");
    statusText.textContent = "Школа с. Ямбирно";
    statusPill.appendChild(statusDot);
    statusPill.appendChild(statusText);
    dock.appendChild(statusPill);

    var actions = doc.createElement("div");
    actions.className = "dock-actions";
    var items = [
      { href: "#live-widget-card", ico: "ico-schedule", label: "Расписание", id: "dock-schedule" },
      { href: "#school-publications", ico: "ico-board", label: "Материалы", id: "dock-pubs" },
      { href: "#digital-guide", ico: "ico-cat-memo", label: "Навигатор", id: "dock-guide" },
      { href: "feedback.html", ico: "ico-send", label: "Написать", id: "dock-feedback", accent: true }
    ];

    var pubsBtn = null;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var link = doc.createElement("a");
      link.href = item.href;
      link.id = item.id;
      link.className = "dock-btn" + (item.accent ? " is-accent" : "");
      link.setAttribute("aria-label", item.label);
      link.appendChild(createSvgUseIcon(item.ico, 15));
      var span = doc.createElement("span");
      span.textContent = item.label;
      link.appendChild(span);
      actions.appendChild(link);
      if (item.id === "dock-pubs") pubsBtn = link;
    }

    dock.appendChild(actions);
    doc.body.appendChild(dock);
    doc.body.classList.add("has-quick-dock");

    var syncDockMeta = function () {
      var weatherEl = doc.getElementById("top-weather-text");
      var dayStatusEl = doc.getElementById("school-day-status-text");
      var wText = weatherEl && weatherEl.textContent ? weatherEl.textContent.trim() : "";
      if (wText && wText.indexOf("...") === -1) {
        statusText.textContent = wText;
      } else if (dayStatusEl && dayStatusEl.textContent) {
        statusText.textContent = dayStatusEl.textContent.trim();
      }
      var pubSec = doc.getElementById("school-publications");
      if (pubsBtn && pubSec) {
        pubsBtn.classList.toggle("hidden", pubSec.classList.contains("hidden"));
      }
    };

    var heroVisible = true;
    var syncDockVisibility = function () {
      var show = !heroVisible && !isReducedOrLite();
      dock.classList.toggle("is-visible", show);
      dock.setAttribute("aria-hidden", String(!show));
      syncDockMeta();
    };

    if ("IntersectionObserver" in win) {
      new win.IntersectionObserver(function (entries) {
        heroVisible = Boolean(entries[0] && entries[0].isIntersecting);
        syncDockVisibility();
      }, { threshold: 0.08 }).observe(hero);
    }

    if (typeof win.MutationObserver === "function") {
      var weatherTarget = doc.getElementById("top-weather-text");
      if (weatherTarget) {
        new win.MutationObserver(syncDockMeta).observe(weatherTarget, {
          childList: true, characterData: true, subtree: true
        });
      }
      var pubTarget = doc.getElementById("school-publications");
      if (pubTarget) {
        new win.MutationObserver(syncDockMeta).observe(pubTarget, {
          attributes: true, attributeFilter: ["class"]
        });
      }
    }

    quickDockSyncFn = syncDockVisibility;
    syncDockVisibility();
  }

  function initFlipGroup(container, indicatorClass, activeSelector, propsMap, extraBindFn) {
    if (!container) return;
    var indicator = container.querySelector("." + indicatorClass);
    if (!indicator) {
      indicator = doc.createElement("span");
      indicator.className = indicatorClass;
      indicator.setAttribute("aria-hidden", "true");
      container.prepend(indicator);
    }

    var rafId = 0;
    var getActiveFn = typeof activeSelector === "function"
      ? activeSelector
      : function () { return container.querySelector(activeSelector); };

    var update = function () {
      rafId = 0;
      var active = getActiveFn();
      if (
        !active || isReducedOrLite() ||
        container.classList.contains("hidden") ||
        container.classList.contains("is-a11y-locked") ||
        active.offsetWidth === 0 || active.offsetHeight === 0
      ) {
        container.classList.remove("has-glide");
        return;
      }
      container.classList.add("has-glide");
      if (propsMap.x) indicator.style.setProperty(propsMap.x, active.offsetLeft.toFixed(1) + "px");
      if (propsMap.y) indicator.style.setProperty(propsMap.y, active.offsetTop.toFixed(1) + "px");
      if (propsMap.w) indicator.style.setProperty(propsMap.w, active.offsetWidth.toFixed(1) + "px");
      if (propsMap.h) indicator.style.setProperty(propsMap.h, active.offsetHeight.toFixed(1) + "px");
    };

    var schedule = function () { if (!rafId) rafId = win.requestAnimationFrame(update); };
    flipUpdaters.push(schedule);

    if (typeof win.MutationObserver === "function") {
      new win.MutationObserver(schedule).observe(container, {
        subtree: true, attributes: true, attributeFilter: ["class"]
      });
    }
    if (typeof extraBindFn === "function") extraBindFn(schedule);
    schedule();
  }

  function initAllFlipCapsules() {
    initFlipGroup(
      doc.getElementById("schedule-grade-pills"),
      "grade-glide-indicator",
      ".grade-pill.active",
      { x: "--grade-x", y: "--grade-y", w: "--grade-w", h: "--grade-h" },
      function (schedule) {
        var bar = doc.getElementById("schedule-grade-pills");
        bar.addEventListener("click", function (e) {
          if (e.target && e.target.closest && e.target.closest(".grade-pill")) schedule();
        });
      }
    );

    initFlipGroup(
      doc.getElementById("gfx-switcher"),
      "gfx-glide-indicator",
      ".gfx-choice-btn.active",
      { x: "--gfx-x", w: "--gfx-w" }
    );

    initFlipGroup(
      doc.querySelector(".digital-tabs"),
      "dtab-glide-indicator",
      ".digital-tab-btn.active",
      { x: "--dtab-x", y: "--dtab-y", w: "--dtab-w", h: "--dtab-h" },
      function (schedule) {
        var tabs = doc.querySelector(".digital-tabs");
        tabs.addEventListener("click", function (e) {
          if (e.target && e.target.closest && e.target.closest(".digital-tab-btn")) schedule();
        });
      }
    );

    var nav = doc.querySelector(".main-nav");
    if (nav) {
      var hoveredNav = null;
      var isTrackable = function (el) {
        return Boolean(
          el && el.classList.contains("nav-link") &&
          !el.classList.contains("nav-link-accent") &&
          !el.classList.contains("nav-link-live") &&
          !el.classList.contains("hidden")
        );
      };
      initFlipGroup(
        nav,
        "nav-glide-indicator",
        function () {
          return hoveredNav || nav.querySelector(".nav-link.spy-active:not(.nav-link-accent):not(.nav-link-live):not(.hidden)");
        },
        { x: "--nav-x", y: "--nav-y", w: "--nav-w", h: "--nav-h" },
        function (schedule) {
          if (!isDesktopHover()) return;
          nav.addEventListener("pointerover", function (e) {
            var link = e.target && e.target.closest ? e.target.closest(".nav-link") : null;
            hoveredNav = isTrackable(link) ? link : null;
            schedule();
          });
          nav.addEventListener("pointerleave", function () {
            hoveredNav = null;
            schedule();
          });
        }
      );
    }
  }

  function applyRevealStaggerDelays() {
    var grids = doc.querySelectorAll(
      ".facts-grid, .pillars-grid, .teachers-grid, .success-grid, .contacts-grid, .gallery-grid, .cta-reasons-grid"
    );
    for (var i = 0; i < grids.length; i++) {
      var cards = grids[i].children;
      for (var j = 0; j < cards.length; j++) {
        cards[j].style.setProperty("--reveal-delay", Math.min((j % 4) * 55, 220) + "ms");
      }
    }
  }

  function initStatsProgressReveal() {
    var banner = doc.querySelector(".stats-banner");
    if (!banner) return;
    if (isReducedOrLite() || !("IntersectionObserver" in win)) {
      banner.classList.remove("stats-pending");
      banner.classList.add("stats-animated");
      statsAnimatedOnce = true;
      return;
    }
    if (statsAnimatedOnce) return;
    banner.classList.add("stats-pending");
    new win.IntersectionObserver(function (entries, observer) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          banner.classList.remove("stats-pending");
          banner.classList.add("stats-animated");
          statsAnimatedOnce = true;
          observer.unobserve(banner);
        }
      }
    }, { threshold: 0.35 }).observe(banner);
  }

  function bindSpotlightGrid(grid) {
    if (!grid) return;
    var refreshCards = function () {
      var items = grid.querySelectorAll(":scope > .elevate-card, :scope > .guide-step-card");
      for (var i = 0; i < items.length; i++) items[i].classList.add("spotlight-card");
      return items;
    };

    var cards = refreshCards();
    if (grid.dataset.spotlightBound === "1") return;
    grid.dataset.spotlightBound = "1";
    grid.classList.add("spotlight-grid");
    if (!isDesktopHover()) return;

    var rafId = 0, lastX = 0, lastY = 0;
    var paint = function () {
      rafId = 0;
      if (!isHighActive()) { grid.classList.remove("is-spotlight-active"); return; }
      for (var i = 0; i < cards.length; i++) {
        var rect = cards[i].getBoundingClientRect();
        cards[i].style.setProperty("--mx", (lastX - rect.left).toFixed(1) + "px");
        cards[i].style.setProperty("--my", (lastY - rect.top).toFixed(1) + "px");
      }
    };

    grid.addEventListener("pointermove", function (e) {
      if (!isHighActive()) return;
      lastX = e.clientX;
      lastY = e.clientY;
      grid.classList.add("is-spotlight-active");
      if (!rafId) rafId = win.requestAnimationFrame(paint);
    });

    grid.addEventListener("pointerleave", function () {
      if (rafId) { win.cancelAnimationFrame(rafId); rafId = 0; }
      grid.classList.remove("is-spotlight-active");
    });

    if (typeof win.MutationObserver === "function") {
      new win.MutationObserver(function () { cards = refreshCards(); }).observe(grid, { childList: true });
    }
  }

  function initBorderSpotlightGrids() {
    var grids = doc.querySelectorAll(SPOTLIGHT_GRID_SEL);
    for (var i = 0; i < grids.length; i++) bindSpotlightGrid(grids[i]);
  }

  function initMaterialRipple() {
    doc.addEventListener("pointerdown", function (e) {
      if (isReducedOrLite()) return;
      if (typeof e.button === "number" && e.button !== 0) return;
      var host = e.target && e.target.closest ? e.target.closest(RIPPLE_SEL) : null;
      if (!host || host.disabled) return;

      host.classList.add("ui-ripple-host");
      var rect = host.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      var diameter = Math.max(rect.width, rect.height) * 2.15;
      var isKeyboard = e.clientX === 0 && e.clientY === 0;
      var x = isKeyboard ? rect.width / 2 : e.clientX - rect.left;
      var y = isKeyboard ? rect.height / 2 : e.clientY - rect.top;

      var wave = doc.createElement("span");
      wave.className = "ui-ripple-wave";
      wave.setAttribute("aria-hidden", "true");
      wave.style.width = diameter.toFixed(1) + "px";
      wave.style.height = diameter.toFixed(1) + "px";
      wave.style.left = x.toFixed(1) + "px";
      wave.style.top = y.toFixed(1) + "px";
      host.appendChild(wave);

      var cleaned = false;
      var cleanup = function () {
        if (cleaned) return;
        cleaned = true;
        if (wave.parentNode) wave.parentNode.removeChild(wave);
      };
      wave.addEventListener("animationend", cleanup, { once: true });
      win.setTimeout(cleanup, 650);
    }, { passive: true });
  }

  function initExtendedAmbientAutoPause() {
    var targets = [
      doc.getElementById("chalkboard-widget"),
      doc.getElementById("school-publications"),
      doc.querySelector(".stats-banner"),
      doc.querySelector(".cta-card")
    ].filter(Boolean);
    if (targets.length === 0) return;

    var visibilityMap = new WeakMap();
    for (var i = 0; i < targets.length; i++) visibilityMap.set(targets[i], true);

    var syncPause = function () {
      var hiddenTab = Boolean(doc.hidden);
      var liteTier = getGfxTier() === "lite";
      for (var k = 0; k < targets.length; k++) {
        var inView = visibilityMap.get(targets[k]) !== false;
        targets[k].classList.toggle("ambient-paused", hiddenTab || liteTier || !inView);
      }
    };

    if ("IntersectionObserver" in win) {
      var io = new win.IntersectionObserver(function (entries) {
        for (var j = 0; j < entries.length; j++) {
          visibilityMap.set(entries[j].target, entries[j].isIntersecting);
        }
        syncPause();
      }, { threshold: 0.01 });
      for (var m = 0; m < targets.length; m++) io.observe(targets[m]);
    }

    doc.addEventListener("visibilitychange", syncPause);
    win.addEventListener("yambirno:gfxchange", syncPause);
    syncPause();
  }

  function observeDynamicFeedImages() {
    var pubGrid = doc.getElementById("publications-grid");
    if (!pubGrid || typeof win.MutationObserver !== "function") return;
    new win.MutationObserver(function () {
      enforceLiteLazyImages(pubGrid);
      bindSpotlightGrid(pubGrid);
    }).observe(pubGrid, { childList: true });
  }

  function bindGlobalReactions() {
    win.addEventListener("yambirno:gfxchange", function (e) {
      var detail = (e && e.detail) || {};
      var tier = detail.tier || getGfxTier();
      var mode = detail.mode || "auto";

      resetHighOnlyTransforms();
      flushRevealAndCountersForLite();
      enforceLiteLazyImages(doc);
      refreshAllFlipIndicators();

      if (heroCanvasCtrl) heroCanvasCtrl.sync();
      if (chalkDustCtrl && !isHighActive()) chalkDustCtrl.clear();
      if (typeof quickDockSyncFn === "function") quickDockSyncFn();

      if (detail.isUserAction && !detail.isA11y) {
        var modeName = MODE_LABELS[mode] || "Авто";
        var tierName = TIER_LABELS[tier] || "Стандарт";
        notifyToast(
          mode === "auto" ? "Графика: Авто (" + tierName + ")" : "Графика: " + modeName
        );
      }
    });

    win.addEventListener("resize", function () {
      if (resizeRafId) return;
      resizeRafId = win.requestAnimationFrame(function () {
        resizeRafId = 0;
        refreshAllFlipIndicators();
      });
    }, { passive: true });

    win.addEventListener("load", refreshAllFlipIndicators, { once: true });
  }

  function bootCinemaEngine() {
    if (win.YambirnoGfx && typeof win.YambirnoGfx.bindSwitcher === "function") {
      win.YambirnoGfx.bindSwitcher();
    }
    syncA11yWithGfxEngine();
    injectEditorialLayers();
    initFloatingHeaderAndHeroCinema();
    applyRevealStaggerDelays();
    initStatsProgressReveal();
    initAllFlipCapsules();
    initBorderSpotlightGrids();
    initSpringTiltCards();
    initSpringMagneticButtons();
    initMaterialRipple();
    initHeroGoldenHourCanvas();
    initChalkboardDustParticles();
    initSchoolQuickDock();
    initExtendedAmbientAutoPause();
    observeDynamicFeedImages();
    bindGlobalReactions();
    resetHighOnlyTransforms();
    flushRevealAndCountersForLite();
    enforceLiteLazyImages(doc);
  }

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", bootCinemaEngine);
  } else {
    bootCinemaEngine();
  }

  var api = {
    refreshAllFlips: refreshAllFlipIndicators,
    refreshGradeCapsule: refreshAllFlipIndicators,
    enforceLiteLazy: function () { enforceLiteLazyImages(doc); }
  };
  win.YambirnoMotion = api;
  win.YambirnoCinema = api;
})(window, document);
