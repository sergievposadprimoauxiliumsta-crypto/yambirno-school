(function (win, doc) {
  "use strict";

  var core = win.__YambirnoSeasonCore;
  if (!core || typeof core.registerModule !== "function") return;

  core.registerModule("spring", function (C) {
    var makeRng = C.makeRng;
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

      var w = 0, h = 0, dpr = 1, lastSpawn = 0, isVisible = true;
      var drops = [];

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

        drawSpringBlossomCorners(artCtx, w, h, seed);
        artCanvas.classList.add("is-ready");
      };

      var tick = function () {
        if (!C.isHighActive() || !isVisible || doc.hidden || drops.length === 0) {
          loopTask.stop();
          if (w && h) glintCtx.clearRect(0, 0, w, h);
          return;
        }
        glintCtx.clearRect(0, 0, w, h);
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
            glintCtx.ellipse(0, 0, d.r * 1.45, d.r * 0.82, 0, 0, Math.PI * 2);
            glintCtx.fill();
            glintCtx.restore();
            alive.push(d);
          }
        }
        drops = alive;
        if (drops.length === 0) loopTask.stop();
      };

      var loopTask = C.registerLoopTask(tick, function () { return 0; });

      if (C.isDesktopHover()) {
        addListener(host, "pointermove", function (e) {
          if (!C.isHighActive() || doc.hidden) return;
          var rect = host.getBoundingClientRect();
          var cx = e.clientX - rect.left;
          var cy = e.clientY - rect.top;
          var now = performance.now();
          if (now - lastSpawn > 110 && cy <= 76 && (cx <= 116 || cx >= rect.width - 116)) {
            lastSpawn = now;
            for (var i = 0; i < 4; i++) {
              drops.push({
                x: cx + (-14 + Math.random() * 28), y: Math.max(8, cy + Math.random() * 10),
                vx: -0.35 + Math.random() * 0.9, vy: 0.35 + Math.random() * 0.5,
                grav: 0.009, sway: 0.55, r: 2.6 + Math.random() * 1.6,
                rot: Math.random() * 6.28, vrot: -0.05 + Math.random() * 0.1,
                phase: Math.random() * 6.28, life: 0.85 + Math.random() * 0.24,
                decay: 0.011 + Math.random() * 0.007,
                rgb: i % 2 === 0 ? "255,228,230" : "251,207,232"
              });
            }
            if (drops.length > 48) drops = drops.slice(drops.length - 48);
            loopTask.start();
          }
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
          drops = [];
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

      var SPRING_RGB = ["255,228,236", "251,182,206", "249,168,212", "255,255,255"];
      var w = 0, h = 0, dpr = 1, isVisible = true;
      var windX = 0, targetWindX = 0, cursorX = -999, cursorY = -999;
      var backParticles = [], frontParticles = [], seededTier = "";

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
        seededTier = high ? "H" : "B";
        var bw = w || 1280, bh = h || 680;
        var dense = high ? (bw < 768 ? 0.65 : 1) : 0.35;
        var count = Math.max(12, Math.round(38 * dense));
        for (var p = 0; p < count; p++) {
          (high && p >= count * 0.75 ? frontParticles : backParticles).push({
            x: Math.random() * bw, y: Math.random() * bh,
            size: 5.5 + Math.random() * 4.5,
            vx: 0.42 + Math.random() * 0.62, vy: 0.3 + Math.random() * 0.45,
            rot: Math.random() * 6.28, vrot: -0.025 + Math.random() * 0.05,
            flip: Math.random() * 6.28, vflip: 0.022 + Math.random() * 0.035,
            phase: Math.random() * 6.28, alpha: 0.66 + Math.random() * 0.28,
            rgb: SPRING_RGB[p % SPRING_RGB.length]
          });
        }
      };

      var drawList = function (ctx, list, t, gust, scale, allowVortex) {
        var slipY = C.getScrollState().slipY;
        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          p.x += (p.vx + Math.sin(t * 1.4 + p.phase) * 0.5 + windX * 1.6 + gust * 0.6) * scale;
          p.y += (p.vy + Math.cos(t * 1.1 + p.phase) * 0.15 - slipY * 0.12) * scale;
          p.rot += p.vrot * scale;
          p.flip += p.vflip * scale;
          if (allowVortex && cursorX > 0) {
            var dx = p.x - cursorX, dy = p.y - cursorY, d2 = dx * dx + dy * dy;
            if (d2 < 10000 && d2 > 1) {
              var push = (1 - d2 / 10000) * 1.25;
              p.x += (dx / Math.sqrt(d2)) * push;
              p.y += (dy / Math.sqrt(d2)) * push;
            }
          }
          if (p.y > h + 20 || p.x > w + 24) { p.y = -14 - Math.random() * 30; p.x = Math.random() * w * 0.9; }
          if (p.y < -28) { p.y = h + 14; p.x = Math.random() * w; }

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
        }
      };

      var drawFrame = function (ts) {
        if (!C.isAnimActive() || !isVisible || doc.hidden) {
          loopTask.stop();
          return;
        }
        if (!w || !h) resize();
        var high = C.isHighActive();
        if (seededTier !== (high ? "H" : "B") || backParticles.length === 0) seed();
        bCtx.clearRect(0, 0, w, h);
        if (high) fCtx.clearRect(0, 0, w, h);
        windX += (targetWindX - windX) * 0.045;
        targetWindX *= 0.95;
        var t = ts * 0.001;
        var gust = Math.sin(t * 0.36) * 0.6 + Math.sin(t * 1.05) * 0.3;
        drawList(bCtx, backParticles, t, gust, high ? 1 : 1.7, high);
        if (high) drawList(fCtx, frontParticles, t, gust, 1, true);
      };

      var loopTask = C.registerLoopTask(drawFrame, function () {
        return C.isHighActive() ? 0 : 42;
      });

      var sync = function () {
        if (C.isAnimActive() && isVisible && !doc.hidden) {
          doc.documentElement.setAttribute("data-season-canvas", "active");
          resize();
          if (seededTier !== (C.isHighActive() ? "H" : "B")) seed();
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
          if (!rect.width) return;
          cursorX = e.clientX - rect.left;
          cursorY = e.clientY - rect.top;
          targetWindX = (cursorX / rect.width - 0.5) * 2.0;
        });
        addListener(hero, "pointerleave", function () { cursorX = -999; cursorY = -999; });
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
