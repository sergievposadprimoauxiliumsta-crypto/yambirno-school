(function (win, doc) {
  "use strict";

  var core = win.__YambirnoSeasonCore;
  if (!core || typeof core.registerModule !== "function") return;

  core.registerModule("summer", function (C) {
    var makeRng = C.makeRng;
    var stampGlowSprite = C.stampGlowSprite;
    var drawPrismaticGlint = C.drawPrismaticGlint;
    var cleanupFns = [];
    var heroCtrl = null;
    var surfaceCtrls = [];
    var isMounted = false;

    function addListener(target, type, fn, opts) {
      if (!target || !target.addEventListener) return;
      target.addEventListener(type, fn, opts);
      cleanupFns.push(function () {
        try { target.removeEventListener(type, fn, opts); } catch (_) {}
      });
    }

    function trackObserver(obs) {
      if (!obs) return obs;
      cleanupFns.push(function () {
        try { obs.disconnect(); } catch (_) {}
      });
      return obs;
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

    function createSurfaceController(host, seed) {
      if (!host) return null;
      var artCanvas = doc.createElement("canvas");
      artCanvas.className = "season-surface-canvas";
      artCanvas.setAttribute("aria-hidden", "true");
      host.prepend(artCanvas);

      var glintCanvas = doc.createElement("canvas");
      glintCanvas.className = "season-glint-canvas";
      glintCanvas.setAttribute("aria-hidden", "true");
      host.prepend(glintCanvas);

      var artCtx = null, glintCtx = null;
      try {
        artCtx = artCanvas.getContext("2d");
        glintCtx = glintCanvas.getContext("2d");
      } catch (_) { return null; }
      if (!artCtx || !glintCtx) return null;

      var w = 0, h = 0, dpr = 1, cursorX = -999, cursorY = -999, isHovered = false, isVisible = true;
      var sparkles = [];

      var renderStatic = function () {
        if (!C.canRenderStatic()) {
          artCanvas.classList.remove("is-ready");
          return;
        }
        var rect = host.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        dpr = C.getTargetDpr();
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
        drawSummerDewAndFoliage(artCtx, w, h, seed, sparkles);
        artCanvas.classList.add("is-ready");
      };

      var tick = function (ts) {
        var scState = C.getScrollState();
        if (!C.isHighActive() || !isVisible || doc.hidden || (!isHovered && scState.glintEnergy < 0.04)) {
          loopTask.stop();
          if (w && h) glintCtx.clearRect(0, 0, w, h);
          return;
        }
        glintCtx.clearRect(0, 0, w, h);
        var t = ts * 0.001;
        glintCtx.save();
        glintCtx.globalCompositeOperation = "lighter";
        for (var i = 0; i < sparkles.length; i++) {
          var sp = sparkles[i];
          var shine = 0;
          if (isHovered) {
            var dx = sp.x - cursorX, dy = sp.y - cursorY, d2 = dx * dx + dy * dy;
            if (d2 < 20000) shine = Math.max(shine, 1 - Math.sqrt(d2) / 142);
          }
          if (scState.glintEnergy > 0.04) {
            var sd = Math.abs(sp.x - scState.anglePos * w);
            if (sd < 120) shine = Math.max(shine, (1 - sd / 120) * scState.glintEnergy);
          }
          if (shine > 0.1) {
            var tw = 0.6 + 0.4 * Math.sin(t * 6 + i * 1.9);
            drawPrismaticGlint(glintCtx, sp.x, sp.y, sp.r * (0.85 + shine * 1.3) * tw, shine * 0.9);
          }
        }
        glintCtx.restore();
      };

      var loopTask = C.registerLoopTask(tick, function () { return 0; });

      if (C.isDesktopHover()) {
        addListener(host, "pointermove", function (e) {
          if (!C.isHighActive()) return;
          var rect = host.getBoundingClientRect();
          cursorX = e.clientX - rect.left;
          cursorY = e.clientY - rect.top;
          isHovered = true;
          loopTask.start();
        });
        addListener(host, "pointerleave", function () {
          isHovered = false;
          cursorX = -999;
          cursorY = -999;
        });
      }

      if ("IntersectionObserver" in win) {
        var io = trackObserver(new win.IntersectionObserver(function (entries) {
          isVisible = Boolean(entries[0] && entries[0].isIntersecting);
          if (!isVisible) loopTask.stop();
        }, { threshold: 0.01 }));
        io.observe(host);
      }

      addListener(doc, "visibilitychange", function () {
        if (doc.hidden) loopTask.stop();
      });

      return {
        sync: function () {
          loopTask.stop();
          renderStatic();
        },
        unmount: function () {
          loopTask.destroy();
          if (artCanvas.parentNode) artCanvas.parentNode.removeChild(artCanvas);
          if (glintCanvas.parentNode) glintCanvas.parentNode.removeChild(glintCanvas);
        }
      };
    }

    function buildHeroController() {
      var hero = doc.getElementById("hero-ambient");
      if (!hero) return null;

      var backCanvas = doc.createElement("canvas");
      backCanvas.id = "season-hero-back";
      backCanvas.className = "season-hero-canvas season-hero-canvas--back";
      backCanvas.setAttribute("aria-hidden", "true");
      hero.appendChild(backCanvas);

      var frontCanvas = doc.createElement("canvas");
      frontCanvas.id = "season-hero-front";
      frontCanvas.className = "season-hero-canvas season-hero-canvas--front";
      frontCanvas.setAttribute("aria-hidden", "true");
      hero.appendChild(frontCanvas);

      var bCtx = null, fCtx = null;
      try {
        bCtx = backCanvas.getContext("2d");
        fCtx = frontCanvas.getContext("2d");
      } catch (_) { return null; }
      if (!bCtx || !fCtx) return null;

      var w = 0, h = 0, dpr = 1, isVisible = true;
      var windX = 0, windY = 0, targetWindX = 0, targetWindY = 0;
      var backParticles = [], frontParticles = [], seededKey = "";

      var resize = function () {
        var rect = hero.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        dpr = C.getTargetDpr();
        w = Math.floor(rect.width);
        h = Math.floor(rect.height);
        backCanvas.width = Math.floor(w * dpr);
        backCanvas.height = Math.floor(h * dpr);
        bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (C.isHighActive()) {
          frontCanvas.width = Math.floor(w * dpr);
          frontCanvas.height = Math.floor(h * dpr);
          fCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      };

      var seed = function () {
        backParticles = [];
        frontParticles = [];
        var high = C.isHighActive();
        var evening = C.isEveningScene();
        seededKey = (high ? "H" : "B") + ":" + (evening ? "E" : "D");
        var bw = w || 1280, bh = h || 680;
        var dense = high ? (bw < 768 ? 0.65 : 1) : 0.35;

        if (evening) {
          var ffCount = Math.max(10, Math.round(32 * dense));
          for (var ff = 0; ff < ffCount; ff++) {
            (high && ff >= ffCount * 0.72 ? frontParticles : backParticles).push({
              kind: "firefly", x: Math.random() * bw, y: Math.random() * bh,
              r: 2.2 + Math.random() * 2.4, angle: Math.random() * 6.28,
              speed: 0.24 + Math.random() * 0.34, turn: -0.02 + Math.random() * 0.04,
              phase: Math.random() * 6.28, pulseSpeed: 1.5 + Math.random() * 1.9
            });
          }
        } else {
          var mCount = Math.max(12, Math.round(34 * dense));
          for (var m = 0; m < mCount; m++) {
            (high && m >= mCount * 0.74 ? frontParticles : backParticles).push({
              kind: "fluff", x: Math.random() * bw, y: Math.random() * bh,
              r: 2 + Math.random() * 2.8, vx: 0.26 + Math.random() * 0.4, vy: -0.06 - Math.random() * 0.14,
              phase: Math.random() * 6.28, alpha: 0.38 + Math.random() * 0.36, warm: m % 2 === 0
            });
          }
        }
      };

      var drawList = function (ctx, list, t, scale) {
        var slipY = C.getScrollState().slipY;
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          if (p.kind === "firefly") {
            p.angle += (p.turn + Math.sin(t * 0.9 + p.phase) * 0.025) * scale;
            p.x += (Math.cos(p.angle) * p.speed + windX * 0.4) * scale;
            p.y += (Math.sin(p.angle) * p.speed + windY * 0.3 - slipY * 0.08) * scale;
            if (p.x > w + 16) p.x = -14;
            if (p.x < -16) p.x = w + 14;
            if (p.y > h + 16) p.y = -14;
            if (p.y < -16) p.y = h + 14;
            var glow = Math.pow(0.5 + 0.5 * Math.sin(t * p.pulseSpeed + p.phase), 2);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            stampGlowSprite(ctx, "gold", p.x, p.y, p.r * (2.6 + glow * 3.0), 0.24 + glow * 0.74);
            ctx.restore();
          } else {
            p.x += (p.vx + Math.sin(t * 1.2 + p.phase) * 0.25 + windX * 1.1) * scale;
            p.y += (p.vy + Math.cos(t * 0.9 + p.phase) * 0.2 + windY * 0.35 - slipY * 0.1) * scale;
            if (p.x > w + 14) p.x = -12;
            if (p.x < -14) p.x = w + 12;
            if (p.y < -14) p.y = h + 12;
            if (p.y > h + 14) p.y = -12;
            ctx.save();
            stampGlowSprite(ctx, p.warm ? "pearl" : "white", p.x, p.y, p.r * 2.4, p.alpha * (0.6 + 0.4 * Math.sin(t * 2.2 + p.phase)));
            ctx.restore();
          }
        }
      };

      var drawFrame = function (ts) {
        if (!C.isAnimActive() || !isVisible || doc.hidden) {
          loopTask.stop();
          return;
        }
        if (!w || !h) resize();
        var high = C.isHighActive();
        var want = (high ? "H" : "B") + ":" + (C.isEveningScene() ? "E" : "D");
        if (seededKey !== want || backParticles.length === 0) seed();
        bCtx.clearRect(0, 0, w, h);
        if (high) fCtx.clearRect(0, 0, w, h);
        windX += (targetWindX - windX) * 0.045;
        windY += (targetWindY - windY) * 0.045;
        targetWindX *= 0.95;
        targetWindY *= 0.95;
        var t = ts * 0.001;
        drawList(bCtx, backParticles, t, high ? 1 : 1.7);
        if (high) drawList(fCtx, frontParticles, t, 1);
      };

      var loopTask = C.registerLoopTask(drawFrame, function () {
        return C.isHighActive() ? 0 : 42;
      });

      var sync = function () {
        if (C.isAnimActive() && isVisible && !doc.hidden) {
          doc.documentElement.setAttribute("data-season-canvas", "active");
          resize();
          var want = (C.isHighActive() ? "H" : "B") + ":" + (C.isEveningScene() ? "E" : "D");
          if (seededKey !== want) seed();
          loopTask.start();
        } else {
          doc.documentElement.removeAttribute("data-season-canvas");
          loopTask.stop();
          if (w && h) { bCtx.clearRect(0, 0, w, h); fCtx.clearRect(0, 0, w, h); }
        }
      };

      if (C.isDesktopHover()) {
        addListener(hero, "pointermove", function (e) {
          if (!C.isHighActive()) return;
          var rect = hero.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          targetWindX = ((e.clientX - rect.left) / rect.width - 0.5) * 2.0;
          targetWindY = ((e.clientY - rect.top) / rect.height - 0.5) * 1.1;
        });
      }

      if ("IntersectionObserver" in win) {
        var io = trackObserver(new win.IntersectionObserver(function (entries) {
          isVisible = Boolean(entries[0] && entries[0].isIntersecting);
          sync();
        }, { threshold: 0.01 }));
        io.observe(hero);
      }

      addListener(doc, "visibilitychange", sync);

      return {
        sync: sync,
        resize: resize,
        unmount: function () {
          loopTask.destroy();
          doc.documentElement.removeAttribute("data-season-canvas");
          if (backCanvas.parentNode) backCanvas.parentNode.removeChild(backCanvas);
          if (frontCanvas.parentNode) frontCanvas.parentNode.removeChild(frontCanvas);
        }
      };
    }

    return {
      mount: function () {
        if (isMounted) return;
        isMounted = true;
        heroCtrl = buildHeroController();
        if (heroCtrl) heroCtrl.sync();
        win.requestAnimationFrame(function () {
          if (!isMounted) return;
          var targets = [
            { el: doc.querySelector(".chalkboard-card"), seed: 101 },
            { el: doc.querySelector(".facts-grid > .fact-card:first-child"), seed: 202 },
            { el: doc.querySelector(".stats-banner"), seed: 303 },
            { el: doc.querySelector(".cta-card"), seed: 404 }
          ];
          for (var i = 0; i < targets.length; i++) {
            if (targets[i].el) {
              var ctrl = createSurfaceController(targets[i].el, targets[i].seed);
              if (ctrl) { surfaceCtrls.push(ctrl); ctrl.sync(); }
            }
          }
        });
      },
      sync: function () {
        if (!isMounted) return;
        if (heroCtrl) heroCtrl.sync();
        for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
      },
      resize: function () {
        if (!isMounted) return;
        if (heroCtrl) heroCtrl.resize();
        for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
      },
      unmount: function () {
        isMounted = false;
        if (heroCtrl && heroCtrl.unmount) heroCtrl.unmount();
        for (var i = 0; i < surfaceCtrls.length; i++) {
          if (surfaceCtrls[i] && surfaceCtrls[i].unmount) surfaceCtrls[i].unmount();
        }
        heroCtrl = null;
        surfaceCtrls = [];
        for (var c = 0; c < cleanupFns.length; c++) {
          try { cleanupFns[c](); } catch (_) {}
        }
        cleanupFns = [];
      }
    };
  });
})(window, document);
