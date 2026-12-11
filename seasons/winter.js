(function (win, doc) {
  "use strict";

  var core = win.__YambirnoSeasonCore;
  if (!core || typeof core.registerModule !== "function") return;

  core.registerModule("winter", function (C) {
    var GARLAND_TONES = C.GARLAND_TONES;
    var BULB_PAL = C.BULB_PAL;
    var makeRng = C.makeRng;
    var drawStarGlint = C.drawStarGlint;
    var drawPrismaticGlint = C.drawPrismaticGlint;
    var drawSoftEllipseGlow = C.drawSoftEllipseGlow;
    var stampGlowSprite = C.stampGlowSprite;
    var stampFlareSprite = C.stampFlareSprite;

    var cleanupFns = [];
    var garlandCtrl = null;
    var heroCtrl = null;
    var footerCtrl = null;
    var surfaceCtrls = [];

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

    function getSeason() { return C.getSeason(); }
    function getWeather() { return C.getWeather(); }
    function isDeepFrost() { return C.isDeepFrost(); }
    function isExtremeFrost() { return C.isExtremeFrost(); }
    function isThawWeather() { return C.isThawWeather(); }
    function getSnowCapLevel() { return C.getSnowCapLevel(); }
    function isEveningScene() { return C.isEveningScene(); }
    function getGfxTier() { return C.getGfxTier(); }
    function isDesktopHover() { return C.isDesktopHover(); }
    function canRenderStatic() { return C.canRenderStatic(); }
    function isHighActive() { return C.isHighActive(); }
    function isAnimActive() { return C.isAnimActive(); }
    function getTargetDpr() { return C.getTargetDpr(); }

    // Ultra-soft exponential atmospheric bloom for tree star (zero hard circular boundary!)
    function drawSoftStarBloom(ctx, x, y, maxR, intensity, eveBoost) {
      var a = Math.min(1, intensity * eveBoost);
      if (a <= 0.02 || maxR <= 2) return;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // 1. Wide exponential warm golden atmospheric falloff (reaches pure 0 long before edge)
      var wideR = maxR * 2.25;
      var wideG = ctx.createRadialGradient(x, y, 0, x, y, wideR);
      wideG.addColorStop(0, "rgba(255, 252, 232, " + (a * 0.42).toFixed(3) + ")");
      wideG.addColorStop(0.14, "rgba(254, 240, 165, " + (a * 0.28).toFixed(3) + ")");
      wideG.addColorStop(0.32, "rgba(253, 224, 110, " + (a * 0.135).toFixed(3) + ")");
      wideG.addColorStop(0.55, "rgba(251, 191, 36, " + (a * 0.048).toFixed(3) + ")");
      wideG.addColorStop(0.78, "rgba(251, 191, 36, " + (a * 0.012).toFixed(3) + ")");
      wideG.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = wideG;
      ctx.beginPath();
      ctx.arc(x, y, wideR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Soft creamy incandescent core glow
      var coreR = maxR * 0.68;
      var coreG = ctx.createRadialGradient(x, y, 0, x, y, coreR);
      coreG.addColorStop(0, "rgba(255, 255, 248, " + (a * 0.72).toFixed(3) + ")");
      coreG.addColorStop(0.35, "rgba(254, 246, 200, " + (a * 0.34).toFixed(3) + ")");
      coreG.addColorStop(0.72, "rgba(253, 224, 71, " + (a * 0.08).toFixed(3) + ")");
      coreG.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.fillStyle = coreG;
      ctx.beginPath();
      ctx.arc(x, y, coreR, 0, Math.PI * 2);
      ctx.fill();

      // 3. Feathered translucent optical diffraction rays (zero hard polygon spikes!)
      var rayAxes = [
        { ang: 0, len: maxR * 1.48, w: 2.2, op: 0.44 },
        { ang: Math.PI * 0.5, len: maxR * 1.32, w: 2.0, op: 0.4 },
        { ang: Math.PI * 0.25, len: maxR * 0.88, w: 1.5, op: 0.24 },
        { ang: -Math.PI * 0.25, len: maxR * 0.88, w: 1.5, op: 0.24 }
      ];
      for (var i = 0; i < rayAxes.length; i++) {
        var r = rayAxes[i];
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(r.ang);
        var rg = ctx.createLinearGradient(-r.len, 0, r.len, 0);
        rg.addColorStop(0, "rgba(254, 243, 199, 0)");
        rg.addColorStop(0.28, "rgba(254, 243, 199, " + (a * r.op * 0.28).toFixed(3) + ")");
        rg.addColorStop(0.5, "rgba(255, 254, 242, " + (a * r.op).toFixed(3) + ")");
        rg.addColorStop(0.72, "rgba(254, 243, 199, " + (a * r.op * 0.28).toFixed(3) + ")");
        rg.addColorStop(1, "rgba(254, 243, 199, 0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(0, 0, r.len, r.w, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    // Ultra-soft misty 22-degree lunar halo (zero hard stroke ring!)
    function drawLunarHalo(ctx, x, y, r, alpha, t) {
      if (alpha <= 0.02) return;
      var pulse = 0.88 + 0.12 * Math.sin(t * 0.5);
      var a = alpha * pulse;
      var haloR = r * 4.4;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      var haloG = ctx.createRadialGradient(x, y, r * 0.35, x, y, haloR * 1.48);
      haloG.addColorStop(0, "rgba(255, 252, 236, " + (a * 0.48).toFixed(3) + ")");
      haloG.addColorStop(0.18, "rgba(224, 242, 254, " + (a * 0.22).toFixed(3) + ")");
      haloG.addColorStop(0.42, "rgba(186, 230, 253, " + (a * 0.045).toFixed(3) + ")");
      haloG.addColorStop(0.61, "rgba(186, 230, 253, " + (a * 0.03).toFixed(3) + ")");
      haloG.addColorStop(0.69, "rgba(224, 242, 254, " + (a * 0.145).toFixed(3) + ")");
      haloG.addColorStop(0.75, "rgba(186, 230, 253, " + (a * 0.11).toFixed(3) + ")");
      haloG.addColorStop(0.84, "rgba(147, 197, 253, " + (a * 0.035).toFixed(3) + ")");
      haloG.addColorStop(1, "rgba(147, 197, 253, 0)");
      ctx.fillStyle = haloG;
      ctx.beginPath();
      ctx.arc(x, y, haloR * 1.48, 0, Math.PI * 2);
      ctx.fill();

      if (isDeepFrost()) {
        var pA = isExtremeFrost() ? a * 0.22 : a * 0.15;
        drawSoftEllipseGlow(ctx, x - haloR * 1.02, y, r * 1.7, r * 2.2, "204,236,255", pA, 0);
        drawSoftEllipseGlow(ctx, x + haloR * 1.02, y, r * 1.7, r * 2.2, "204,236,255", pA, 0);
      }

      ctx.translate(x, y);
      ctx.rotate(-0.34);

      ctx.fillStyle = "rgba(186, 224, 253, " + (a * 0.08).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
      ctx.fill();

      var moonG = ctx.createRadialGradient(r * 0.35, -r * 0.18, r * 0.1, 0, 0, r * 1.15);
      moonG.addColorStop(0, "rgba(255, 254, 244, " + Math.min(1, a * 1.35).toFixed(3) + ")");
      moonG.addColorStop(0.65, "rgba(254, 246, 214, " + Math.min(0.95, a * 1.1).toFixed(3) + ")");
      moonG.addColorStop(1, "rgba(224, 242, 254, " + (a * 0.65).toFixed(3) + ")");
      ctx.fillStyle = moonG;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.arc(0, 0, r, -Math.PI * 0.5, Math.PI * 0.5, false);
      ctx.quadraticCurveTo(r * 0.88, 0, 0, -r);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    var bakedSnowTile = null;
    var bakedSpruceStamps = null;

    function getSnowGrainTile() {
      if (bakedSnowTile) return bakedSnowTile;
      var c = doc.createElement("canvas");
      c.width = 96;
      c.height = 96;
      var ctx = c.getContext("2d");
      if (!ctx) return null;
      var rng = makeRng(20269977);

      // Tactile sugar-snow micro-grain: shadow pits, pale glacial cyan & crisp ice facets
      for (var i = 0; i < 620; i++) {
        var x = rng() * 96;
        var y = rng() * 96;
        var roll = rng();
        if (roll < 0.42) {
          ctx.fillStyle = "rgba(255, 255, 255, " + (0.38 + rng() * 0.56).toFixed(2) + ")";
          ctx.fillRect(x, y, 1.35, 1.35);
        } else if (roll < 0.68) {
          ctx.fillStyle = "rgba(186, 230, 253, " + (0.2 + rng() * 0.28).toFixed(2) + ")";
          ctx.fillRect(x, y, 1.8, 1.15);
        } else if (roll < 0.88) {
          ctx.fillStyle = "rgba(74, 144, 226, " + (0.09 + rng() * 0.14).toFixed(2) + ")";
          ctx.beginPath();
          ctx.arc(x, y, 0.72 + rng() * 1.0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "rgba(255, 255, 255, " + (0.74 + rng() * 0.26).toFixed(2) + ")";
          ctx.beginPath();
          ctx.arc(x, y, 0.55 + rng() * 0.62, 0, Math.PI * 2);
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

    // 8 3D-beveled volumetric crystal & fluffy snow-clump sprites (readable on BOTH light & dark backgrounds!)
    function createSnowflakeSprites() {
      var cold = [];
      var warm = [];
      for (var type = 0; type < 8; type++) {
        var size = type === 5 ? 66 : type === 4 ? 30 : type === 6 ? 22 : type === 3 ? 42 : type === 7 ? 36 : 58;
        var c = doc.createElement("canvas");
        c.width = size;
        c.height = size;
        var ctx = c.getContext("2d");
        if (!ctx) continue;
        var cx = size / 2;
        var cy = size / 2;

        if (type === 5) {
          // Foreground out-of-focus soft hexagonal snow bokeh
          var bg = ctx.createRadialGradient(cx - 2, cy - 2, 2, cx, cy, cx - 2);
          bg.addColorStop(0, "rgba(255,255,255,0.95)");
          bg.addColorStop(0.35, "rgba(224,242,254,0.7)");
          bg.addColorStop(0.68, "rgba(147,197,253,0.3)");
          bg.addColorStop(0.86, "rgba(96,165,250,0.12)");
          bg.addColorStop(1, "rgba(59,130,246,0)");
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (type === 4) {
          // 3D sculptural fluffy snow clump ("хлопья") with sunlit top-left lobe & cool-blue shaded underside
          var lobes = [
            { dx: -3.2, dy: -2.0, r: cx * 0.44 },
            { dx: 3.0, dy: -1.4, r: cx * 0.36 },
            { dx: -1.2, dy: 2.8, r: cx * 0.4 },
            { dx: 2.6, dy: 2.2, r: cx * 0.34 },
            { dx: 0, dy: 0, r: cx * 0.48 }
          ];
          // Soft depth drop-shadow on underside
          for (var ls = 0; ls < lobes.length; ls++) {
            var sl = lobes[ls];
            var sg = ctx.createRadialGradient(cx + sl.dx + 1.2, cy + sl.dy + 1.8, 0.5, cx + sl.dx + 1.2, cy + sl.dy + 1.8, sl.r * 1.15);
            sg.addColorStop(0, "rgba(48, 102, 198, 0.42)");
            sg.addColorStop(0.7, "rgba(96, 165, 250, 0.16)");
            sg.addColorStop(1, "rgba(96, 165, 250, 0)");
            ctx.fillStyle = sg;
            ctx.beginPath();
            ctx.arc(cx + sl.dx + 1.2, cy + sl.dy + 1.8, sl.r * 1.15, 0, Math.PI * 2);
            ctx.fill();
          }
          // Bright snowy cotton lobes
          for (var lb = 0; lb < lobes.length; lb++) {
            var bl = lobes[lb];
            var lg = ctx.createRadialGradient(cx + bl.dx - bl.r * 0.32, cy + bl.dy - bl.r * 0.35, 0.6, cx + bl.dx, cy + bl.dy, bl.r * 1.05);
            lg.addColorStop(0, "rgba(255, 255, 255, 1)");
            lg.addColorStop(0.55, "rgba(238, 247, 255, 0.96)");
            lg.addColorStop(0.86, "rgba(186, 224, 253, 0.72)");
            lg.addColorStop(1, "rgba(147, 197, 253, 0)");
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.arc(cx + bl.dx, cy + bl.dy, bl.r * 1.05, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (type === 6) {
          // Crisp sparkling micro-diamond ice mote with subtle blue halo
          ctx.save();
          ctx.translate(cx, cy);
          drawSoftEllipseGlow(ctx, 0.8, 1.0, cx * 0.62, cx * 0.62, "30,72,168", 0.34, 0);
          drawStarGlint(ctx, 0, 0, cx - 3, "rgba(255,255,255,0.99)", 4);
          ctx.restore();
        } else if (type === 7) {
          // 3D beveled crystalline diamond prism with bright facet & cool shadow facet
          ctx.save();
          ctx.translate(cx, cy);
          ctx.shadowColor = "rgba(24, 58, 138, 0.56)";
          ctx.shadowBlur = 3.4;
          ctx.shadowOffsetX = 0.8;
          ctx.shadowOffsetY = 1.2;
          var dr = cx - 5.5;
          var dg = ctx.createLinearGradient(-dr, -dr, dr, dr);
          dg.addColorStop(0, "rgba(255,255,255,1)");
          dg.addColorStop(0.46, "rgba(224,242,254,0.92)");
          dg.addColorStop(1, "rgba(130,188,252,0.82)");
          ctx.fillStyle = dg;
          ctx.strokeStyle = "rgba(255,255,255,0.99)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (var d6 = 0; d6 < 6; d6++) {
            var da6 = (d6 * Math.PI) / 3;
            var rad6 = d6 % 2 === 0 ? dr : dr * 0.7;
            if (d6 === 0) ctx.moveTo(Math.cos(da6) * rad6, Math.sin(da6) * rad6);
            else ctx.lineTo(Math.cos(da6) * rad6, Math.sin(da6) * rad6);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Internal bright specular facet line
          ctx.shadowColor = "transparent";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(-dr * 0.45, -dr * 0.45);
          ctx.lineTo(dr * 0.35, -dr * 0.15);
          ctx.lineTo(-dr * 0.1, dr * 0.4);
          ctx.stroke();
          ctx.restore();
        } else if (type === 3) {
          // 3D etched hexagonal ice plate with internal beveled ridges & shadow depth
          ctx.save();
          ctx.translate(cx, cy);
          ctx.shadowColor = "rgba(20, 52, 130, 0.58)";
          ctx.shadowBlur = 3.8;
          ctx.shadowOffsetX = 0.8;
          ctx.shadowOffsetY = 1.3;
          var pr = cx - 6;
          var plg = ctx.createLinearGradient(-pr, -pr, pr, pr);
          plg.addColorStop(0, "rgba(255, 255, 255, 0.98)");
          plg.addColorStop(0.55, "rgba(212, 236, 255, 0.84)");
          plg.addColorStop(1, "rgba(136, 192, 252, 0.72)");
          ctx.fillStyle = plg;
          ctx.strokeStyle = "rgba(255, 255, 255, 1)";
          ctx.lineWidth = 1.55;
          ctx.beginPath();
          for (var h3 = 0; h3 < 6; h3++) {
            var a3 = (h3 * Math.PI) / 3;
            if (h3 === 0) ctx.moveTo(Math.cos(a3) * pr, Math.sin(a3) * pr);
            else ctx.lineTo(Math.cos(a3) * pr, Math.sin(a3) * pr);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.shadowColor = "transparent";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
          ctx.lineWidth = 0.95;
          for (var sp3 = 0; sp3 < 6; sp3++) {
            var as3 = (sp3 * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(as3) * pr, Math.sin(as3) * pr);
            ctx.stroke();
          }
          ctx.beginPath();
          for (var hi = 0; hi < 6; hi++) {
            var ai = (hi * Math.PI) / 3;
            if (hi === 0) ctx.moveTo(Math.cos(ai) * pr * 0.52, Math.sin(ai) * pr * 0.52);
            else ctx.lineTo(Math.cos(ai) * pr * 0.52, Math.sin(ai) * pr * 0.52);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        } else {
          // 0: Ornate fern dendrite, 1: Royal star dendrite, 2: Diamond-tipped lace crystal
          // Rendered in 2 passes (cool 3D underside bevel + bright sunlit top crystal!)
          var r = cx - 5;
          var drawDendritePass = function (ox, oy, strokeCol, coreFill, lwMul, blurAmt) {
            ctx.save();
            ctx.translate(cx + ox, cy + oy);
            if (blurAmt > 0) {
              ctx.shadowColor = "rgba(18, 48, 128, 0.62)";
              ctx.shadowBlur = blurAmt;
            }
            ctx.strokeStyle = strokeCol;
            ctx.lineCap = "round";

            for (var arm = 0; arm < 6; arm++) {
              ctx.save();
              ctx.rotate((arm * Math.PI) / 3);
              ctx.lineWidth = (type === 0 ? 1.7 : 1.45) * lwMul;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              ctx.lineTo(0, -r);
              ctx.stroke();

              var levels = type === 0 ? [0.28, 0.48, 0.68, 0.84] : type === 1 ? [0.36, 0.64, 0.82] : [0.32, 0.56, 0.78];
              for (var lv = 0; lv < levels.length; lv++) {
                var pos = r * levels[lv];
                var bl = r * (type === 0 ? (0.39 - lv * 0.065) : (0.35 - lv * 0.07));
                ctx.lineWidth = Math.max(0.85, (1.25 - lv * 0.12) * lwMul);
                ctx.beginPath();
                ctx.moveTo(0, -pos);
                ctx.lineTo(-bl * 0.86, -pos - bl * 0.52);
                ctx.moveTo(0, -pos);
                ctx.lineTo(bl * 0.86, -pos - bl * 0.52);
                ctx.stroke();

                if (type === 0 && lv >= 1 && lv <= 2) {
                  var sb = bl * 0.42;
                  ctx.lineWidth = 0.75 * lwMul;
                  ctx.beginPath();
                  ctx.moveTo(-bl * 0.45, -pos - bl * 0.27);
                  ctx.lineTo(-bl * 0.45 - sb * 0.25, -pos - bl * 0.27 - sb * 0.9);
                  ctx.moveTo(bl * 0.45, -pos - bl * 0.27);
                  ctx.lineTo(bl * 0.45 + sb * 0.25, -pos - bl * 0.27 - sb * 0.9);
                  ctx.stroke();
                }
              }

              if (type === 2 || type === 1) {
                ctx.fillStyle = coreFill;
                ctx.beginPath();
                ctx.moveTo(0, -r - 1.9);
                ctx.lineTo(2.1, -r + 0.8);
                ctx.lineTo(0, -r + 2.7);
                ctx.lineTo(-2.1, -r + 0.8);
                ctx.closePath();
                ctx.fill();
              }
              ctx.restore();
            }

            ctx.fillStyle = coreFill;
            ctx.lineWidth = 1.1 * lwMul;
            ctx.beginPath();
            var hr = type === 1 ? 5.8 : 4.4;
            for (var h = 0; h < 6; h++) {
              var ha = (h * Math.PI) / 3;
              if (h === 0) ctx.moveTo(Math.cos(ha) * hr, Math.sin(ha) * hr);
              else ctx.lineTo(Math.cos(ha) * hr, Math.sin(ha) * hr);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          };

          // 3D glacial blue underside bevel + crisp sunlit white crystal top face
          drawDendritePass(0.9, 1.1, "rgba(122, 186, 252, 0.78)", "rgba(147, 197, 253, 0.72)", 1.16, 4.0);
          drawDendritePass(-0.2, -0.2, "rgba(255, 255, 255, 1)", "rgba(248, 252, 255, 0.96)", 0.94, 0);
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
          wg.addColorStop(0, "rgba(255, 251, 228, 0.98)");
          wg.addColorStop(0.52, "rgba(253, 224, 130, 0.88)");
          wg.addColorStop(1, "rgba(251, 146, 60, 0.74)");
          wctx.fillStyle = wg;
          wctx.fillRect(0, 0, size, size);
        }
        warm.push(wc);
      }
      return { cold: cold, warm: warm };
    }

    // Soft organic tufted snow pillows (no smooth vector ribbon lines on tree boughs!)
    function drawOrganicSnowClump(ctx, ptsTop, ptsBot, grainAlpha) {
      if (!ptsTop || ptsTop.length < 2) return;
      var minY = 1e9, maxY = -1e9;
      for (var i = 0; i < ptsTop.length; i++) {
        if (ptsTop[i].y < minY) minY = ptsTop[i].y;
        if (ptsBot[i].y > maxY) maxY = ptsBot[i].y;
      }

      // Soft contact shadow directly beneath snow tufts
      ctx.fillStyle = "rgba(2, 14, 34, 0.44)";
      ctx.beginPath();
      ctx.moveTo(ptsTop[0].x, ptsTop[0].y + 2.2);
      for (var a = 1; a < ptsTop.length; a++) ctx.lineTo(ptsTop[a].x, ptsTop[a].y + 2.2);
      for (var b = ptsBot.length - 1; b >= 0; b--) ctx.lineTo(ptsBot[b].x, ptsBot[b].y + 3.2);
      ctx.closePath();
      ctx.fill();

      var sGrad = ctx.createLinearGradient(0, minY - 1, 0, maxY + 2);
      sGrad.addColorStop(0, "rgba(255, 255, 255, 0.99)");
      sGrad.addColorStop(0.45, "rgba(242, 249, 255, 0.97)");
      sGrad.addColorStop(0.78, "rgba(176, 220, 253, 0.9)");
      sGrad.addColorStop(1, "rgba(104, 174, 246, 0.78)");
      ctx.fillStyle = sGrad;

      ctx.beginPath();
      ctx.moveTo(ptsTop[0].x, ptsTop[0].y);
      for (var t2 = 1; t2 < ptsTop.length; t2++) ctx.lineTo(ptsTop[t2].x, ptsTop[t2].y);
      for (var b2 = ptsBot.length - 1; b2 >= 0; b2--) ctx.lineTo(ptsBot[b2].x, ptsBot[b2].y);
      ctx.closePath();
      ctx.fill();
      applySnowGrainOverlay(ctx, grainAlpha || 0.84);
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
        drawOrganicSnowClump(ctx, topPts, botPts, 0.76);
      }
    }

    // Hyper-detailed 3-depth botanical spruce twig & individual tapered needle shoot (v14.0)
    function drawBotanicalNeedleShoot(ctx, x1, y1, x2, y2, needleLen, rng, toneBand, snowAmt, lightBias) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var len = Math.hypot(dx, dy);
      if (len < 3.5) return;
      var sag = len * 0.14;
      var mx = (x1 + x2) * 0.5;
      var my = (y1 + y2) * 0.5 + sag;
      var lit = typeof lightBias === "number" ? lightBias : 0.5;

      // Soft cast shadow beneath the shoot onto deeper boughs
      if (toneBand >= 1) {
        ctx.strokeStyle = "rgba(1, 10, 14, 0.34)";
        ctx.lineWidth = Math.max(2.4, needleLen * 0.46);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1 + 2.3);
        ctx.quadraticCurveTo(mx, my + 2.7, x2, y2 + 2.3);
        ctx.stroke();
      }

      var stepPx = Math.max(1.75, needleLen * 0.22);
      var steps = Math.max(9, Math.min(54, Math.floor(len / stepPx)));

      // Rich natural spruce palette (deep shadow pine -> blue-spruce -> vibrant sunlit emerald)
      var deepCol = toneBand === 0 ? "#010e08" : toneBand === 1 ? "#021c12" : "#04281c";
      var darkCol = toneBand === 0 ? "#031e14" : toneBand === 1 ? "#073b27" : "#0b4d35";
      var midCol  = toneBand === 0 ? "#052d1f" : toneBand === 1 ? "#0e5d3e" : (lit > 0.52 ? "#1b865d" : "#136e4b");
      var blueSp  = toneBand === 0 ? "#07342b" : toneBand === 1 ? "#115e52" : "#1c8070";
      var tipCol  = toneBand === 0 ? "#0a4731" : toneBand === 1 ? (lit > 0.52 ? "#269e6b" : "#1b8055") : (lit > 0.52 ? "#4fd194" : "#34b077");
      var frostTint = lit > 0.52 ? "rgba(246, 252, 255, " : "rgba(214, 238, 255, ";

      // Layer 1: Dark dense underside shadow needles (creates real lush cylindrical sprig thickness)
      ctx.lineCap = "round";
      for (var i0 = 0; i0 <= steps; i0 += 2) {
        var u0 = i0 / steps;
        var om0 = 1 - u0;
        var px0 = om0 * om0 * x1 + 2 * om0 * u0 * mx + u0 * u0 * x2;
        var py0 = om0 * om0 * y1 + 2 * om0 * u0 * my + u0 * u0 * y2;
        var tx0 = 2 * om0 * (mx - x1) + 2 * u0 * (x2 - mx);
        var ty0 = 2 * om0 * (my - y1) + 2 * u0 * (y2 - my);
        var tang0 = Math.atan2(ty0, tx0);
        var taper0 = 1 - u0 * 0.36;

        for (var sd0 = -1; sd0 <= 1; sd0 += 2) {
          var na0 = tang0 + sd0 * (0.58 + (1 - u0 * 0.35) * 0.44 + (rng() - 0.5) * 0.28);
          var nl0 = needleLen * taper0 * (0.76 + rng() * 0.44);
          ctx.strokeStyle = rng() < 0.55 ? deepCol : darkCol;
          ctx.lineWidth = (toneBand === 0 ? 1.45 : 1.25) * (0.75 + taper0 * 0.3);
          ctx.beginPath();
          ctx.moveTo(px0, py0 + 0.9);
          ctx.lineTo(px0 + Math.cos(na0) * nl0, py0 + 1.1 + Math.sin(na0) * nl0);
          ctx.stroke();
        }
      }

      // Layer 2: Tapered woody central twig with bark highlight
      ctx.strokeStyle = toneBand === 0 ? "rgba(18, 10, 4, 0.92)" : "rgba(62, 38, 20, 0.88)";
      ctx.lineWidth = Math.max(0.95, needleLen * 0.16);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      // Layer 3: Dense individual upper/lateral needles radiating forward in botanical V-pairs
      for (var i = 0; i <= steps; i++) {
        var u = i / steps;
        var omu = 1 - u;
        var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
        var py = omu * omu * y1 + 2 * omu * u * my + u * u * y2;
        var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
        var ty = 2 * omu * (my - y1) + 2 * u * (y2 - my);
        var tang = Math.atan2(ty, tx);
        var taper = 1 - u * 0.38;

        for (var side = -1; side <= 1; side += 2) {
          var spread = side * (0.34 + (1 - u * 0.36) * 0.52 + (rng() - 0.5) * 0.32);
          var na = tang + spread;
          var nl = needleLen * taper * (0.7 + rng() * 0.62);
          var ex = px + Math.cos(na) * nl;
          var ey = py + Math.sin(na) * nl + nl * 0.1;
          var cx = px + Math.cos(tang + spread * 0.54) * nl * 0.55;
          var cy = py + Math.sin(tang + spread * 0.54) * nl * 0.55;

          var roll = rng();
          var col = roll < 0.2 ? darkCol : roll < 0.54 ? midCol : roll < 0.72 ? blueSp : tipCol;
          ctx.strokeStyle = col;
          ctx.lineWidth = (toneBand === 0 ? 1.25 : 0.98) * (0.68 + taper * 0.36);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();

          // Delicate backlit frost crystal micro-tip on upper/sunlit needles
          if (toneBand >= 1 && (side < 0 || u > 0.54) && rng() < snowAmt * (0.42 + lit * 0.22)) {
            ctx.strokeStyle = frostTint + (0.48 + rng() * 0.44).toFixed(2) + ")";
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(px + (ex - px) * 0.62, py + (ey - py) * 0.62);
            ctx.lineTo(ex, ey);
            ctx.stroke();
          }
        }
      }

      // Layer 4: Botanical 3-fingered radiating spruce tip rosette
      var endAng = Math.atan2(y2 - my, x2 - mx);
      for (var tt = -3; tt <= 3; tt++) {
        var ta = endAng + tt * 0.2 + (rng() - 0.5) * 0.08;
        var tl = needleLen * (0.64 + rng() * 0.38 - Math.abs(tt) * 0.06);
        ctx.strokeStyle = rng() < snowAmt * 0.52 ? "rgba(242, 250, 255, 0.92)" : (Math.abs(tt) <= 1 ? tipCol : midCol);
        ctx.lineWidth = 0.88;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 + Math.cos(ta) * tl, y2 + Math.sin(ta) * tl);
        ctx.stroke();
      }
    }

    function drawBotanicalSpruceBough(ctx, x1, y1, x2, y2, needleLen, rng, toneBand, snowAmt, snowPadsOut, lightBias, branchGlintsOut, fracVal) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var len = Math.hypot(dx, dy);
      if (len < 6) return;
      var ang = Math.atan2(dy, dx);
      var sag = len * 0.16;
      var mx = (x1 + x2) * 0.5;
      var my = (y1 + y2) * 0.5 + sag;

      // Natural branching sub-twigs fanning out along the bough + 2 tip-crown twigs
      var forks = len > 46 ? 4 : len > 24 ? 2 : len > 14 ? 1 : 0;
      for (var f = 0; f < forks; f++) {
        var fu = 0.22 + (f / Math.max(1, forks)) * 0.56;
        var omf = 1 - fu;
        var fx = omf * omf * x1 + 2 * omf * fu * mx + fu * fu * x2;
        var fy = omf * omf * y1 + 2 * omf * fu * my + fu * fu * y2;
        var side = f % 2 === 0 ? 1 : -1;
        var fAng = ang + side * (0.42 + rng() * 0.26) + 0.12;
        var fLen = len * (0.34 + rng() * 0.18) * (1 - fu * 0.3);
        drawBotanicalNeedleShoot(
          ctx,
          fx,
          fy,
          fx + Math.cos(fAng) * fLen,
          fy + Math.sin(fAng) * fLen,
          needleLen * 0.82,
          rng,
          toneBand,
          snowAmt,
          lightBias
        );
      }

      drawBotanicalNeedleShoot(ctx, x1, y1, x2, y2, needleLen, rng, toneBand, snowAmt, lightBias);

      // Broken powdery snow tufts nestled organically inside the needles (never a hard ribbon!)
      if (snowAmt > 0.22 && toneBand >= 1) {
        var tufts = len > 38 ? 2 : 1;
        for (var tf = 0; tf < tufts; tf++) {
          var snowStart = tufts === 1 ? (0.24 + rng() * 0.14) : (tf === 0 ? 0.18 + rng() * 0.08 : 0.54 + rng() * 0.08);
          var snowEnd = tufts === 1 ? 0.92 : (tf === 0 ? 0.52 : 0.93);
          var topPts = [];
          var botPts = [];
          var sSegs = 8;
          for (var s = 0; s <= sSegs; s++) {
            var su = snowStart + (snowEnd - snowStart) * (s / sSegs);
            var oms = 1 - su;
            var sx = oms * oms * x1 + 2 * oms * su * mx + su * su * x2;
            var sy = oms * oms * y1 + 2 * oms * su * my + su * su * y2;
            var arch = Math.pow(Math.sin((s / sSegs) * Math.PI), 0.72);
            var thick = (1.7 + needleLen * 0.26 * snowAmt) * arch * (0.68 + rng() * 0.54);
            var jag = (rng() - 0.35) * thick * 0.65;
            topPts.push({ x: sx, y: sy - thick * 0.92 + (rng() - 0.5) * 0.9 });
            botPts.push({ x: sx, y: sy + thick * 0.28 + jag });
          }
          drawOrganicSnowClump(ctx, topPts, botPts, 0.84);

          // Individual crisp emerald needles poking right through the snow edges
          var pokeCount = len > 32 ? 4 : 3;
          ctx.lineCap = "round";
          for (var pk = 0; pk < pokeCount; pk++) {
            var pIdx = Math.min(botPts.length - 1, Math.max(1, Math.floor((pk + 0.5) / pokeCount * (botPts.length - 1))));
            var bp = botPts[pIdx];
            var pAng = ang + (pk % 2 === 0 ? 0.58 : -0.46) + (rng() - 0.5) * 0.35;
            var pLen = needleLen * (0.44 + rng() * 0.3);
            ctx.strokeStyle = pk % 2 === 0 ? "#146e4b" : "#34b077";
            ctx.lineWidth = 0.88;
            ctx.beginPath();
            ctx.moveTo(bp.x, bp.y - 1.2);
            ctx.lineTo(bp.x + Math.cos(pAng) * pLen, bp.y + Math.sin(pAng) * pLen);
            ctx.stroke();
          }

          if (tf === 0 && snowPadsOut && len > 22) {
            var midPt = topPts[4];
            if (midPt) {
              snowPadsOut.push({
                x: midPt.x,
                y: midPt.y + 1.5,
                r: Math.max(10, Math.min(24, len * 0.34)),
                lightIdx: -1
              });
            }
          }

          if (branchGlintsOut && toneBand === 2 && len > 24 && rng() < 0.52) {
            var gPt = topPts[3 + Math.floor(rng() * 3)];
            if (gPt) {
              branchGlintsOut.push({
                x: gPt.x,
                y: gPt.y + 1.2,
                r: 1.9 + rng() * 1.4,
                phase: rng() * 6.28,
                speed: 1.8 + rng() * 2.4,
                frac: fracVal || 0.5
              });
            }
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

      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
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

      drawSoftEllipseGlow(c, sX * 0.36, 2.5, bw * 0.72 + depth * 0.5, 6.2, "4,14,34", 0.52, 0);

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

    // Unified High-Relief Botanical Spruce Tree (v14.0):
    // 3-depth individual needle shoots, tufted natural snow, generous star headroom (zero baked hard halo!)
    function createTreeModel(width, height, decorated, seed, withMiniGifts, omitLocalMound) {
      var dpr = getTargetDpr();
      var pw = Math.max(1, Math.floor(width * dpr));
      var ph = Math.max(1, Math.floor(height * dpr));

      var bodyC = doc.createElement("canvas");
      bodyC.width = pw;
      bodyC.height = ph;
      var ctx = bodyC.getContext("2d");
      if (!ctx) return null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var rng = makeRng(seed);
      var cx = width * 0.5;
      // Extra top headroom so star bloom never clips against canvas top edge
      var topY = height * 0.145;
      var foliageBaseY = height * 0.885;
      var groundY = height * 0.965;
      var treeH = foliageBaseY - topY;
      var maxHalfW = width * 0.4;
      var lights = [];
      var innerGlows = [];
      var ornaments = [];
      var swingOrnaments = [];
      var tinselTwinkles = [];
      var branchGlints = [];
      var boughTips = [];
      var rawSnowPads = [];
      var baseNeedle = Math.max(5.8, Math.min(14.2, width * 0.046));
      var ORN_KINDS = ["bauble", "snowflake", "icicle", "cone"];

      // 1. Soft atmospheric ambient aura behind crown
      var aura = ctx.createRadialGradient(cx, topY + treeH * 0.52, 6, cx, topY + treeH * 0.54, width * 0.48);
      if (decorated) {
        aura.addColorStop(0, isEveningScene() ? "rgba(251, 191, 36, 0.22)" : "rgba(251, 191, 36, 0.13)");
        aura.addColorStop(0.55, "rgba(56, 189, 248, 0.06)");
        aura.addColorStop(1, "rgba(15, 23, 42, 0)");
      } else {
        aura.addColorStop(0, "rgba(186, 230, 253, 0.2)");
        aura.addColorStop(0.55, "rgba(96, 165, 250, 0.06)");
        aura.addColorStop(1, "rgba(15, 23, 42, 0)");
      }
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      // 2. Sculpted bark-textured trunk
      var trunkTopY = foliageBaseY - height * 0.07;
      var trunkW = Math.max(9.5, width * 0.084);
      var trGrad = ctx.createLinearGradient(cx - trunkW * 0.7, 0, cx + trunkW * 0.7, 0);
      trGrad.addColorStop(0, "#120905");
      trGrad.addColorStop(0.32, "#3c2314");
      trGrad.addColorStop(0.54, "#613a23");
      trGrad.addColorStop(0.84, "#24140b");
      trGrad.addColorStop(1, "#0b0603");
      ctx.fillStyle = trGrad;
      ctx.beginPath();
      ctx.moveTo(cx - trunkW * 0.42, trunkTopY);
      ctx.lineTo(cx + trunkW * 0.42, trunkTopY);
      ctx.quadraticCurveTo(cx + trunkW * 0.54, groundY - 6, cx + trunkW * 0.76, groundY + 2);
      ctx.lineTo(cx - trunkW * 0.76, groundY + 2);
      ctx.quadraticCurveTo(cx - trunkW * 0.54, groundY - 6, cx - trunkW * 0.42, trunkTopY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(10, 5, 2, 0.68)";
      ctx.lineWidth = 1.05;
      for (var bk = -2; bk <= 2; bk++) {
        ctx.beginPath();
        ctx.moveTo(cx + bk * (trunkW * 0.16), trunkTopY + 3);
        ctx.quadraticCurveTo(
          cx + bk * (trunkW * 0.2) + (rng() - 0.5) * 2.5,
          (trunkTopY + groundY) * 0.5,
          cx + bk * (trunkW * 0.25),
          groundY
        );
        ctx.stroke();
      }

      if (!omitLocalMound) {
        var moundH = height * 0.1;
        var mGrad = ctx.createRadialGradient(cx, groundY + 2, maxHalfW * 0.12, cx, groundY + 2, maxHalfW * 1.15);
        mGrad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
        mGrad.addColorStop(0.58, "rgba(216, 238, 255, 0.86)");
        mGrad.addColorStop(0.88, "rgba(147, 197, 253, 0.32)");
        mGrad.addColorStop(1, "rgba(147, 197, 253, 0)");
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.ellipse(cx, groundY - moundH * 0.12, maxHalfW * 1.12, moundH * 0.92, 0, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        applySnowGrainOverlay(ctx, 0.64);
        drawSoftEllipseGlow(ctx, cx, groundY - moundH * 0.22, maxHalfW * 0.46, moundH * 0.26, "12,32,68", 0.3, 0);
      }

      // 3. 13 sculpted high-relief botanical tiers with cylindrical directional lighting
      var tiers = 13;
      for (var t = tiers - 1; t >= 0; t--) {
        var frac = t / (tiers - 1);
        var yBase = topY + treeH * (0.07 + frac * 0.93);
        var tierH = treeH * (0.108 + frac * 0.045);
        var halfW = maxHalfW * (0.11 + Math.pow(frac, 0.88) * 0.89);

        var coreG = ctx.createRadialGradient(cx - halfW * 0.12, yBase - tierH * 0.45, 2, cx, yBase, halfW * 1.02);
        coreG.addColorStop(0, "#042319");
        coreG.addColorStop(0.52, "#01120c");
        coreG.addColorStop(1, "rgba(1, 10, 7, 0)");
        ctx.fillStyle = coreG;
        ctx.beginPath();
        ctx.moveTo(cx, yBase - tierH * 1.16);
        ctx.quadraticCurveTo(cx + halfW * 0.6, yBase - tierH * 0.32, cx + halfW * 0.92, yBase + 4);
        ctx.quadraticCurveTo(cx, yBase + 14, cx - halfW * 0.92, yBase + 4);
        ctx.quadraticCurveTo(cx - halfW * 0.6, yBase - tierH * 0.32, cx, yBase - tierH * 1.16);
        ctx.fill();

        if (decorated && t >= 1 && t <= tiers - 1) {
          var bx1 = cx - halfW * 0.8;
          var by1 = yBase - tierH * 0.1;
          var bx2 = cx + halfW * 0.8;
          var by2 = yBase - tierH * 0.36;
          var bcx = (bx1 + bx2) * 0.5;
          var bcy = Math.min(by1, by2) - 4 - frac * 5;

          ctx.save();
          ctx.strokeStyle = "rgba(180, 120, 28, 0.36)";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(bx1, by1);
          ctx.quadraticCurveTo(bcx, bcy, bx2, by2);
          ctx.stroke();
          ctx.restore();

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
              depth: "deep",
              frac: frac
            });
          }
        }

        var boughs = 5 + Math.floor(frac * 6);
        var tierNeedle = baseNeedle * (0.68 + frac * 0.44);
        var tierBoughs = [];
        for (var br = 0; br < boughs; br++) {
          var u = boughs === 1 ? 0.5 : br / (boughs - 1);
          var sgn = (u - 0.5) * 2;
          var asym = (rng() - 0.5) * 0.16;
          var ox = cx + sgn * halfW * 0.1;
          var oy = yBase - tierH * (0.7 - Math.abs(sgn) * 0.22);
          var ex = cx + sgn * halfW * (0.95 + asym + rng() * 0.14);
          var ey = yBase + (1 - Math.abs(sgn) * 0.44) * 7.5 + (rng() - 0.5) * 5;
          var snowAmt = 0.54 + rng() * 0.38;
          var lBias = Math.max(0.15, Math.min(0.95, 0.52 + sgn * 0.24 + (1 - frac) * 0.2));
          tierBoughs.push({ ox: ox, oy: oy, ex: ex, ey: ey, sgn: sgn, snowAmt: snowAmt, lBias: lBias, idx: br });
          if (t >= 1 && (br === 0 || br === boughs - 1 || br % 2 === 1)) {
            boughTips.push({ x: ex, y: ey, frac: frac });
          }
        }

        // Pass A: Deep shadow under-boughs
        for (var bA = 0; bA < tierBoughs.length; bA++) {
          var ba = tierBoughs[bA];
          drawBotanicalSpruceBough(ctx, ba.ox, ba.oy + 2.6, ba.ex, ba.ey + 2.6, tierNeedle * 0.96, rng, 0, ba.snowAmt * 0.22, null, ba.lBias * 0.5, null, frac);
        }

        drawSoftEllipseGlow(ctx, cx, yBase - tierH * 0.08, halfW * 0.82, tierH * 0.44, "1,11,8", 0.48, 0);

        // Pass B: Mid-crown botanical boughs
        for (var bB = 0; bB < tierBoughs.length; bB++) {
          var bb1 = tierBoughs[bB];
          if (bb1.idx % 2 === 0 || Math.abs(bb1.sgn) > 0.58) {
            drawBotanicalSpruceBough(ctx, bb1.ox, bb1.oy, bb1.ex * 0.97 + cx * 0.03, bb1.ey, tierNeedle * 0.94, rng, 1, bb1.snowAmt * 0.78, decorated ? rawSnowPads : null, bb1.lBias, null, frac);
          }
        }

        if (width >= 180 && t >= 3 && t <= tiers - 2) {
          var coneX = cx + (t % 2 === 0 ? 1 : -1) * halfW * (0.34 + rng() * 0.28);
          var coneY = yBase - tierH * (0.24 + rng() * 0.16);
          drawLayeredPinecone(ctx, coneX, coneY, (t % 2 === 0 ? 0.28 : -0.28), Math.min(0.68, width / 420));
        }

        if (decorated && t >= 1 && t <= tiers - 1) {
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
            ctx.fillStyle = "#92400e";
            ctx.beginPath();
            ctx.arc(bdx, bdy + 0.7, 1.55, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#fef08a";
            ctx.beginPath();
            ctx.arc(bdx - 0.25, bdy - 0.2, 1.2, 0, Math.PI * 2);
            ctx.fill();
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
              depth: b % 2 === 0 ? "front" : "mid",
              frac: frac
            });
          }
        }

        // Pass D: Foreground sunlit & frost-tipped sculptural spruce boughs
        for (var bC = 0; bC < tierBoughs.length; bC++) {
          var bc2 = tierBoughs[bC];
          if (!(bc2.idx % 2 === 0 || Math.abs(bc2.sgn) > 0.58)) {
            drawBotanicalSpruceBough(ctx, bc2.ox, bc2.oy - 1.3, bc2.ex, bc2.ey - 1.0, tierNeedle * 0.92, rng, 2, bc2.snowAmt, decorated ? rawSnowPads : null, bc2.lBias, branchGlints, frac);
          }
        }

        // Pass E: Shimmering metallic tinsel & ornaments
        if (decorated && t >= 2 && t <= tiers - 2 && width >= 150) {
          var tx1 = cx - halfW * 0.68;
          var ty1 = yBase - tierH * 0.14;
          var tx2 = cx + halfW * 0.7;
          var ty2 = yBase - tierH * 0.42;
          var tcx = (tx1 + tx2) * 0.5;
          var tcy = Math.max(ty1, ty2) + 11 + frac * 6;
          var tGrad = ctx.createLinearGradient(tx1, ty1, tx2, ty2);
          tGrad.addColorStop(0, "rgba(224, 242, 254, 0.34)");
          tGrad.addColorStop(0.35, "rgba(254, 240, 138, 0.82)");
          tGrad.addColorStop(0.65, "rgba(255, 255, 255, 0.9)");
          tGrad.addColorStop(1, "rgba(253, 224, 71, 0.42)");
          ctx.save();
          ctx.strokeStyle = tGrad;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(tx1, ty1);
          ctx.quadraticCurveTo(tcx, tcy, tx2, ty2);
          ctx.stroke();

          var tFringes = 10 + Math.floor(frac * 12);
          ctx.lineWidth = 0.65;
          for (var tf = 1; tf < tFringes; tf++) {
            var tfu = tf / tFringes;
            var omtf = 1 - tfu;
            var tfx = omtf * omtf * tx1 + 2 * omtf * tfu * tcx + tfu * tfu * tx2;
            var tfy = omtf * omtf * ty1 + 2 * omtf * tfu * tcy + tfu * tfu * ty2;
            ctx.strokeStyle = tf % 2 === 0 ? "rgba(254, 249, 195, 0.66)" : "rgba(224, 242, 254, 0.62)";
            ctx.beginPath();
            ctx.moveTo(tfx, tfy - 2.4);
            ctx.lineTo(tfx + (rng() - 0.5) * 2.2, tfy + 3.2);
            ctx.stroke();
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
          ctx.restore();
        }

        if (decorated && t >= 2) {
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

      var snowPads = [];
      if (decorated && rawSnowPads.length > 0 && lights.length > 0) {
        var maxDist2 = (width * 0.28) * (width * 0.28);
        for (var spIdx = 0; spIdx < rawSnowPads.length && snowPads.length < 18; spIdx++) {
          var pad = rawSnowPads[spIdx];
          var bestIdx = -1;
          var bestD2 = maxDist2;
          for (var li = 0; li < lights.length; li++) {
            if (lights[li].depth === "deep") continue;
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

      drawBotanicalNeedleShoot(ctx, cx, topY + treeH * 0.14, cx, topY + 2, baseNeedle * 0.72, rng, 2, 0.58, 0.85);

      for (var bi = 0; bi < ornaments.length; bi++) {
        var bo = ornaments[bi];
        drawVintageOrnament(ctx, bo.x, bo.y, bo.r, bo.tone, bo.kind, true);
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
        drawIsometricGift(ctx, cx - maxHalfW * 0.42, groundY - 1, 24 * gsc, 20 * gsc, 6.5 * gsc, 1, rubyMini, -0.04);
        drawIsometricGift(ctx, cx + maxHalfW * 0.42, groundY, 20 * gsc, 17 * gsc, 5.5 * gsc, -1, goldMini, 0.04);
      }

      // Crisp 3D faceted golden star ONLY (atmospheric bloom is rendered dynamically with zero clipping/hard contour!)
      var starPos = { x: cx, y: topY - 2 };
      if (decorated) {
        var sr = Math.max(8.5, Math.min(16, width * 0.065));
        ctx.save();
        ctx.translate(cx, starPos.y);
        for (var p = 0; p < 5; p++) {
          var aOut = -Math.PI / 2 + (p * Math.PI * 2) / 5;
          var aInL = aOut - Math.PI / 5;
          var aInR = aOut + Math.PI / 5;
          ctx.fillStyle = "#fffbeb";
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

      return {
        body: bodyC,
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
        branchGlints: branchGlints.slice(0, 22),
        boughTips: boughTips,
        star: decorated ? starPos : null
      };
    }

    function paintTreeStatic(ctx, tree, offsetX, offsetY, alphaMul) {
      if (!tree) return;
      ctx.save();
      ctx.globalAlpha = alphaMul;
      if (tree.star) {
        drawSoftStarBloom(ctx, offsetX + tree.star.x, offsetY + tree.star.y, Math.min(24, tree.w * 0.1), 0.72, isEveningScene() ? 1.2 : 1);
      }
      ctx.drawImage(tree.body, offsetX, offsetY, tree.w, tree.h);
      if (tree.swingOrnaments && tree.swingOrnaments.length > 0) {
        for (var i = 0; i < tree.swingOrnaments.length; i++) {
          var so = tree.swingOrnaments[i];
          var sp = so.sprite;
          ctx.drawImage(sp.canvas, offsetX + so.x - sp.ax, offsetY + so.y - sp.ay, sp.w, sp.h);
        }
      }
      ctx.restore();
    }

    // Flexible quadratic wind-bend renderer (trunk rooted, upper crown flexes naturally + diffused star bloom!)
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
      var wData = getWeather();
      var windAmp = (wData.ready ? Math.min(2.2, 0.75 + wData.wind * 0.1) : 1) + sq * 0.9;
      var echoRipple = hasEcho ? Math.sin(eWave * Math.PI * 2.5) * 0.015 : 0;

      var bendAmt = doSway
        ? (Math.sin(t * 1.12 + offsetX * 0.01) * 0.016 + Math.sin(t * 2.18 + offsetX * 0.018) * 0.0045) * windAmp + imp * 0.028 + echoRipple
        : 0;

      var bendAtY = function (localY) {
        if (bendAmt === 0) return 0;
        var hNorm = Math.max(0, (tree.groundY - localY) / Math.max(1, tree.groundY - tree.topY));
        return bendAmt * tree.h * 0.56 * Math.pow(hNorm, 1.65);
      };

      // 1. Draw flexible bending unified tree via 14 seamless pixel-aligned horizontal bands
      ctx.save();
      ctx.globalAlpha = alphaMul;
      if (Math.abs(bendAmt) < 0.0005) {
        ctx.drawImage(tree.body, offsetX, offsetY, tree.w, tree.h);
      } else {
        var strips = 14;
        var bw = tree.body.width;
        var bh = tree.body.height;
        for (var k = 0; k < strips; k++) {
          var sy0 = Math.round((k / strips) * bh);
          var sy1 = Math.round(((k + 1) / strips) * bh);
          var sh = sy1 - sy0;
          if (sh <= 0) continue;
          var dy0 = (sy0 / bh) * tree.h;
          var dh = (sh / bh) * tree.h;
          var shiftX = bendAtY(dy0 + dh * 0.5);
          ctx.drawImage(tree.body, 0, sy0, bw, sh, offsetX + shiftX, offsetY + dy0, tree.w, dh);
        }
      }

      // 2. Warm inner foliage glows + dynamic color bounce on snowy bough pads
      ctx.globalCompositeOperation = "lighter";
      if (tree.innerGlows && tree.innerGlows.length > 0) {
        var innerBase = (isEveningScene() ? 0.22 : 0.12) + sBoost * 0.16;
        for (var ig = 0; ig < tree.innerGlows.length; ig++) {
          var g = tree.innerGlows[ig];
          var gEcho = hasEcho ? Math.max(0, 1 - Math.abs(g.frac - eWave) / 0.24) * 0.22 : 0;
          var gPulse = 0.78 + 0.22 * Math.sin(t * 1.4 + g.phase);
          stampGlowSprite(ctx, g.tone, offsetX + g.x + bendAtY(g.y), offsetY + g.y, g.r * (1 + gEcho * 0.35), alphaMul * (innerBase + gEcho) * gPulse);
        }
      }

      if (doSway && tree.snowPads && tree.snowPads.length > 0) {
        var padBase = (isEveningScene() ? 0.26 : 0.14) + sBoost * 0.14;
        for (var spI = 0; spI < tree.snowPads.length; spI++) {
          var pad = tree.snowPads[spI];
          var pl = tree.lights[pad.lightIdx];
          if (!pl) continue;
          var pEcho = hasEcho ? Math.max(0, 1 - Math.abs(pl.frac - eWave) / 0.22) * 0.32 : 0;
          var padPulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * pl.speed + pl.phase), 2);
          stampGlowSprite(ctx, pl.tone, offsetX + pad.x + bendAtY(pad.y), offsetY + pad.y, pad.r * (0.9 + (padPulse + pEcho) * 0.42), alphaMul * (padBase + pEcho * 0.18) * padPulse);
        }
      }

      // 3. Crisp sunlight / frost micro-glints on snow-covered spruce boughs
      if (doSway && tree.branchGlints && tree.branchGlints.length > 0) {
        for (var bgI = 0; bgI < tree.branchGlints.length; bgI++) {
          var bg = tree.branchGlints[bgI];
          var bgl = Math.pow(0.5 + 0.5 * Math.sin(t * bg.speed + bg.phase), 8);
          if (hasEcho) bgl = Math.max(bgl, Math.max(0, 1 - Math.abs(bg.frac - eWave) / 0.18) * 0.94);
          if (bgl > 0.28) {
            drawPrismaticGlint(ctx, offsetX + bg.x + bendAtY(bg.y), offsetY + bg.y, bg.r * (0.6 + bgl * 0.9), alphaMul * bgl * 0.88);
          }
        }
      }

      // 4. Tinsel micro-sparkles
      if (doSway && tree.tinselTwinkles && tree.tinselTwinkles.length > 0) {
        for (var tt = 0; tt < tree.tinselTwinkles.length; tt++) {
          var tw = tree.tinselTwinkles[tt];
          var gl = Math.pow(0.5 + 0.5 * Math.sin(t * tw.speed + tw.phase), 8);
          if (hasEcho) {
            var te = Math.max(0, 1 - Math.abs(tw.frac - eWave) / 0.16);
            gl = Math.max(gl, te * 0.96);
          }
          if (gl > 0.22) {
            drawStarGlint(ctx, offsetX + tw.x + bendAtY(tw.y), offsetY + tw.y, tw.r * (0.65 + gl * 0.9), "rgba(255,252,224," + (alphaMul * gl * 0.9).toFixed(3) + ")", 4);
          }
        }
      }

      // 5. Deep-tucked & foreground garland bulbs moving in lockstep with bent branches
      for (var i = 0; i < tree.lights.length; i++) {
        var l = tree.lights[i];
        var lEcho = hasEcho ? Math.max(0, 1 - Math.abs(l.frac - eWave) / 0.2) * 0.72 : 0;
        var pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * l.speed + l.phase), 2);
        var lit = Math.min(1.35, pulse + sBoost * 0.45 + lEcho);
        var lx = offsetX + l.x + bendAtY(l.y);
        var ly = offsetY + l.y;

        if (l.depth === "deep") {
          var dBase = (isEveningScene() ? 0.34 : 0.2) * eveBoost;
          stampGlowSprite(ctx, l.tone, lx, ly, l.r * (3.4 + lit * 2.4) * eveBoost, alphaMul * dBase * (0.55 + lit * 0.45));
        } else {
          var haloR = l.r * (2.6 + lit * 2.5) * eveBoost;
          stampGlowSprite(ctx, l.tone, lx, ly, haloR, alphaMul * Math.min(1, (0.45 + lit * 0.42) * eveBoost));
          if (l.depth === "front") {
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
      }

      // 6. Soft feathered exponential atmospheric bloom around the crown star (zero hard edge!)
      if (tree.star) {
        var spStar = 0.72 + 0.28 * Math.sin(t * 2.2);
        var sx = offsetX + tree.star.x + bendAtY(tree.star.y);
        var sy = offsetY + tree.star.y;
        var bloomR = Math.min(30, tree.w * 0.12) * (0.94 + spStar * 0.14 + sBoost * 0.48);
        drawSoftStarBloom(ctx, sx, sy, bloomR, alphaMul * (0.64 + spStar * 0.22 + sBoost * 0.35), eveBoost);
      }

      ctx.restore();

      // 7. Rigid hanging pendulum ornaments anchored directly to flexible bough points
      if (tree.swingOrnaments && tree.swingOrnaments.length > 0) {
        ctx.save();
        ctx.globalAlpha = alphaMul;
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
            var targetAng = Math.sin(t * orn.speed + orn.phase) * (0.06 + sq * 0.05) + imp * 0.14 - bendAmt * 1.6;
            orn.vel += ((targetAng - orn.angle) * 44 - orn.vel * 4.2) * stepDt;
            orn.angle += orn.vel * stepDt;
            if (orn.angle > 0.52) orn.angle = 0.52;
            if (orn.angle < -0.52) orn.angle = -0.52;
            orn.boost = Math.max(0, orn.boost - stepDt * 1.1);
          } else {
            orn.angle = 0;
            orn.vel = 0;
            orn.boost = 0;
          }

          var anchorX = offsetX + orn.x + bendAtY(orn.y);
          var anchorY = offsetY + orn.y;
          ctx.save();
          ctx.translate(anchorX, anchorY);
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
        ctx.restore();
      }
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
      applySnowGrainOverlay(ctx, 0.74);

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
      applySnowGrainOverlay(ctx, 0.86);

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

        ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(fx - frx * 0.65, fy - fry * 0.15);
        ctx.quadraticCurveTo(fx - frx * 0.1, fy - fry * 0.72, fx + frx * 0.45, fy - fry * 0.25);
        ctx.stroke();
      }
      ctx.restore();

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

    // Grounded corner-anchored snowbank inside Stats Banner & CTA Card (fixes floating trees!)
    function buildCardSnowbankBuffers(w, h, dpr, isTall, seed) {
      var bh = isTall ? 52 : 44;
      var pw = Math.max(1, Math.floor(w * dpr));
      var ph = Math.max(1, Math.floor(bh * dpr));

      var makeBuf = function () {
        var c = doc.createElement("canvas");
        c.width = pw;
        c.height = ph;
        var c2 = c.getContext("2d");
        if (c2) c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        return { canvas: c, ctx: c2 };
      };

      var backB = makeBuf();
      var frontB = makeBuf();
      if (!backB.ctx || !frontB.ctx) return null;

      var bc = backB.ctx;
      var fc = frontB.ctx;
      var maxCornerH = isTall ? 26 : 21;

      var sampleCornerRise = function (x) {
        var u = x / Math.max(1, w);
        var leftPeak = Math.exp(-Math.pow(u / 0.18, 2));
        var rightPeak = Math.exp(-Math.pow((1 - u) / 0.18, 2));
        var centerDip = 0.09;
        var wave = Math.sin(x * 0.025 + seed) * 2.4 + Math.cos(x * 0.062 + seed * 0.7) * 1.1;
        return maxCornerH * (centerDip + Math.max(leftPeak, rightPeak) * 0.92) + wave * Math.max(0.28, leftPeak + rightPeak);
      };

      var bGrad = bc.createLinearGradient(0, 6, 0, bh);
      bGrad.addColorStop(0, "rgba(186, 224, 253, 0.34)");
      bGrad.addColorStop(0.58, "rgba(147, 197, 253, 0.26)");
      bGrad.addColorStop(1, "rgba(96, 165, 250, 0.18)");
      bc.fillStyle = bGrad;
      bc.beginPath();
      bc.moveTo(0, bh + 2);
      for (var bx = 0; bx <= w + 10; bx += 10) {
        var cx = Math.min(w, bx);
        var by = bh - sampleCornerRise(cx) * 1.18 - 3;
        bc.lineTo(cx, by);
      }
      bc.lineTo(w, bh + 2);
      bc.closePath();
      bc.fill();

      var fGrad = fc.createLinearGradient(0, bh - maxCornerH - 4, 0, bh);
      fGrad.addColorStop(0, "rgba(255, 255, 255, 0.94)");
      fGrad.addColorStop(0.44, "rgba(224, 242, 254, 0.88)");
      fGrad.addColorStop(0.82, "rgba(147, 197, 253, 0.68)");
      fGrad.addColorStop(1, "rgba(96, 165, 250, 0.42)");
      fc.fillStyle = fGrad;
      fc.beginPath();
      fc.moveTo(0, bh + 2);
      for (var fx = 0; fx <= w + 10; fx += 10) {
        var fcx = Math.min(w, fx);
        fc.lineTo(fcx, bh - sampleCornerRise(fcx));
      }
      fc.lineTo(w, bh + 2);
      fc.closePath();
      fc.fill();
      applySnowGrainOverlay(fc, 0.66);

      // Feather center horizontally so middle content area stays completely clean
      fc.save();
      fc.globalCompositeOperation = "destination-out";
      var centerFade = fc.createLinearGradient(w * 0.24, 0, w * 0.76, 0);
      centerFade.addColorStop(0, "rgba(0,0,0,0)");
      centerFade.addColorStop(0.32, "rgba(0,0,0,0.68)");
      centerFade.addColorStop(0.5, "rgba(0,0,0,0.82)");
      centerFade.addColorStop(0.68, "rgba(0,0,0,0.68)");
      centerFade.addColorStop(1, "rgba(0,0,0,0)");
      fc.fillStyle = centerFade;
      fc.fillRect(w * 0.24, 0, w * 0.52, bh);
      fc.restore();

      return { back: backB.canvas, front: frontB.canvas, bh: bh, sampleRise: sampleCornerRise };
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
      var artStaticBuf = null, capStaticBuf = null, cardSnowBuf = null;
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

      var paintBgTreesGrounded = function (t, dt) {
        if (!treeCtx || !w || !h || bgTrees.length === 0) return;
        treeCtx.clearRect(0, 0, w, h);

        if (cardSnowBuf) {
          treeCtx.drawImage(cardSnowBuf.back, 0, h - cardSnowBuf.bh, w, cardSnowBuf.bh);
        }

        for (var bt = 0; bt < bgTrees.length; bt++) {
          var bte = bgTrees[bt];
          var shX = bte.x + bte.tree.cx;
          var shY = bte.y + bte.tree.groundY - 4;
          drawSoftEllipseGlow(treeCtx, shX, shY, bte.tree.w * 0.42, 7.5, "4,14,34", 0.36, 0);
          if (t > 0 && isHighActive()) {
            paintTreeLiveLights(treeCtx, bte.tree, bte.x, bte.y, t, bte.alpha, 0, 0, 0, dt || 0.016, -1);
          } else {
            paintTreeStatic(treeCtx, bte.tree, bte.x, bte.y, bte.alpha);
          }
        }

        if (cardSnowBuf) {
          treeCtx.drawImage(cardSnowBuf.front, 0, h - cardSnowBuf.bh, w, cardSnowBuf.bh);
        }

        var vig = treeCtx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.1, w * 0.5, h * 0.46, w * 0.48);
        vig.addColorStop(0, "rgba(7, 16, 41, 0.32)");
        vig.addColorStop(0.6, "rgba(7, 16, 41, 0.14)");
        vig.addColorStop(1, "rgba(7, 16, 41, 0)");
        treeCtx.fillStyle = vig;
        treeCtx.fillRect(0, 0, w, h);
      };

      var compositeFrost = function () {
        if (!artStaticBuf || !w || !h) return;
        artCtx.clearRect(0, 0, w, h);

        if (!config.lightTopOnly && frostGrow < 0.995) {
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
        cardSnowBuf = null;
        meltSpots = [];
        thawDew = [];
        thawDrips = [];
        frostDirty = false;

        var season = getSeason();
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
            season === "newyear" && config.garland,
            capSparkles,
            snowTwinkles,
            capIcicles
          );
          paintStaticCapGlow();
        }
        capCanvas.classList.add("is-ready");

        if (treeCanvas && treeCtx) {
          treeCanvas.width = Math.floor(w * dpr);
          treeCanvas.height = Math.floor(h * dpr);
          treeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          treeCtx.clearRect(0, 0, w, h);

          if (w >= 860) {
            var isTallCard = h >= 340;
            cardSnowBuf = buildCardSnowbankBuffers(w, h, dpr, isTallCard, config.seed);
            var th = isTallCard ? Math.min(h * 0.56, 255) : Math.min(h * 0.84, 205);
            var tw = th * 0.68;
            var deco = season === "newyear";
            var padSide = 4;

            var leftTree = createTreeModel(tw, th, deco, config.seed + 501, isTallCard, true);
            var rightTree = createTreeModel(tw * 0.94, th * 0.94, deco, config.seed + 709, isTallCard, true);
            var leftCenterX = padSide + tw * 0.5;
            var rightCenterX = w - tw * 0.94 - padSide + tw * 0.94 * 0.5;
            var leftRise = cardSnowBuf ? cardSnowBuf.sampleRise(leftCenterX) : 14;
            var rightRise = cardSnowBuf ? cardSnowBuf.sampleRise(rightCenterX) : 14;

            if (leftTree) {
              bgTrees.push({
                tree: leftTree,
                x: padSide,
                y: h - leftRise * 0.32 - leftTree.groundY,
                alpha: isTallCard ? (deco ? 0.72 : 0.52) : (deco ? 0.58 : 0.42)
              });
            }
            if (rightTree) {
              bgTrees.push({
                tree: rightTree,
                x: w - tw * 0.94 - padSide,
                y: h - rightRise * 0.32 - rightTree.groundY,
                alpha: isTallCard ? (deco ? 0.7 : 0.5) : (deco ? 0.56 : 0.4)
              });
            }
            paintBgTreesGrounded(0, 0.016);
          }
        }
        artCanvas.classList.add("is-ready");
      };

      var needsLiveLoop = function () {
        if (!isAnimActive() || !isVisible || doc.hidden) return false;
        var scState = C.getScrollState();
        if (isHighActive()) {
          return (
            frostGrow < 1 ||
            drops.length > 0 ||
            meltSpots.length > 0 ||
            thawDew.length > 0 ||
            thawDrips.length > 0 ||
            isHovered ||
            scState.glintEnergy > 0.02 ||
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
        var scState = C.getScrollState();
        var scrollGlintEnergy = scState.glintEnergy;
        var scrollAnglePos = scState.anglePos;
        var bulbLits = [];

        if (capStaticBuf) {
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

        // Ultra-diffused feathered glass caustics (ZERO hard oval contours!)
        if (!config.lightTopOnly && capIcicles.length > 0) {
          var topOff = config.compact ? 18 : 22;
          var padSideX = config.compact ? 2 : 4;
          var scrollShift = (scrollAnglePos - 0.5) * 10;
          glintCtx.save();
          glintCtx.globalCompositeOperation = "lighter";
          for (var ci = 0; ci < capIcicles.length; ci += 2) {
            var cic = capIcicles[ci];
            var tipInCardY = cic.tipY - topOff;
            if (tipInCardY < -6 || tipInCardY > 44) continue;
            var cRgb = "186,230,253";
            var cPow = 0.42 + 0.3 * Math.sin(t * 2.0 + ci * 1.3);
            if (cic.bulbIdx >= 0 && cic.bulbIdx < capBulbs.length) {
              var cb = capBulbs[cic.bulbIdx];
              var cp2 = BULB_PAL[cb.tone] || BULB_PAL.gold;
              cRgb = cp2.rgb;
              cPow = 0.32 + (bulbLits[cic.bulbIdx] || 0.45) * 0.58;
            }
            var cx = cic.tipX - padSideX + scrollShift * 0.75 + Math.sin(t * 1.6 + ci) * 2.0;
            var cy = Math.max(4, tipInCardY + 6);
            var ca = Math.min(0.14, (0.045 + cPow * 0.068) * eveBoost + scrollGlintEnergy * 0.045);

            drawSoftEllipseGlow(glintCtx, cx, cy + 5, 22 + cic.halfBase * 4.2, 11 + cic.halfBase * 1.8, cRgb, ca * 0.72, 0);
            drawSoftEllipseGlow(glintCtx, cx, cy + 1, 9 + cic.halfBase * 1.8, 5.5 + cic.halfBase * 0.9, "245,252,255", ca * 0.55, 0);
          }
          glintCtx.restore();
        }

        if (!config.lightTopOnly && frostGrow < 1) {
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

        if (treeCtx && bgTrees.length > 0) {
          paintBgTreesGrounded(t, dt);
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
            d.life -= d.decay;
            if (d.life > 0.02 && d.y < h + 14) {
              glintCtx.fillStyle = "rgba(" + d.rgb + "," + Math.min(1, d.life).toFixed(3) + ")";
              glintCtx.beginPath();
              glintCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
              glintCtx.fill();
              alive.push(d);
            }
          }
          drops = alive;
        }

        if (!needsLiveLoop()) loopTask.stop();
      };

      var loopTask = C.registerLoopTask(tickLive, function () {
        if (!isHighActive()) return 56;
        var scState = C.getScrollState();
        return frostGrow < 1 || isHovered || scState.glintEnergy > 0.04 || drops.length > 0 || meltSpots.length > 0 || thawDew.length > 0 || thawDrips.length > 0 ? 0 : 40;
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
        var isNY = getSeason() === "newyear";
        for (var i = 0; i < 8; i++) {
          drops.push({
            x: x + (-18 + Math.random() * 36), y: Math.max(4, y + Math.random() * 6),
            vx: -0.5 + Math.random(), vy: 0.4 + Math.random() * 0.75,
            grav: 0.024, sway: 0.26, r: 1.2 + Math.random() * 1.9,
            phase: Math.random() * 6.28, life: 0.82 + Math.random() * 0.25, decay: 0.013 + Math.random() * 0.008,
            rgb: isNY && i % 3 === 0 ? "254,240,138" : "240,249,255"
          });
        }
        if (drops.length > 64) drops = drops.slice(drops.length - 64);
        wake();
      };

      if (isDesktopHover()) {
        addListener(host, "pointermove", function (e) {
          if (!isHighActive()) return;
          var rect = host.getBoundingClientRect();
          cursorX = e.clientX - rect.left;
          cursorY = e.clientY - rect.top;
          isHovered = true;
          wake();

          var now = performance.now();
          var inCorner = (cursorX <= 132 || cursorX >= rect.width - 132) && (cursorY <= 132 || cursorY >= rect.height - 132);
          if (!config.lightTopOnly && inCorner && now - lastThawAdd > 85) {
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
        addListener(host, "pointerleave", function () {
          isHovered = false;
          cursorX = -999;
          cursorY = -999;
        });
      }

      if ("IntersectionObserver" in win) {
        var io = trackObserver(new win.IntersectionObserver(function (entries) {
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
        }, { threshold: 0.06 }));
        io.observe(host);
      } else {
        isVisible = true;
        frostGrow = 1;
      }

      addListener(doc, "visibilitychange", function () {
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
        },
        unmount: function () {
          loopTask.destroy();
          if (artCanvas && artCanvas.parentNode) artCanvas.parentNode.removeChild(artCanvas);
          if (glintCanvas && glintCanvas.parentNode) glintCanvas.parentNode.removeChild(glintCanvas);
          if (capCanvas && capCanvas.parentNode) capCanvas.parentNode.removeChild(capCanvas);
          if (treeCanvas && treeCanvas.parentNode) treeCanvas.parentNode.removeChild(treeCanvas);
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

        if (bowBaseSprite) {
          c.drawImage(bowBaseSprite.canvas, bj.x - bowBaseSprite.cx, py - bowBaseSprite.cy, bowBaseSprite.w, bowBaseSprite.h);
        }
      };

      var drawBraidedGoldenTinsel = function (sCtx, x1, topY, mx, cy, x2, isMobile, rng) {
        var segs = 46;
        var amp = isMobile ? 2.6 : 4.1;
        var freq = Math.PI * 9;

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

        for (var j = 1; j < arches; j++) {
          var jx = j * archW;
          var jy = topY + (isMobile ? 2 : 3);
          var jsc = isMobile ? 0.76 : 1.05;

          drawSoftEllipseGlow(sCtx, jx, jy + 3.5 * jsc, 24 * jsc, 14 * jsc, "2,12,10", 0.58, 0);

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

        if (getSeason() === "newyear") buildMasterpieceSpruceSwags(sCtx, w);
        else buildWinterHeaderIcicles(sCtx, w);

        renderFrame(performance.now(), true);
      };

      var renderFrame = function (now, isStaticPass) {
        if (!ctx || !staticBuf || !w) return;
        ctx.clearRect(0, 0, w, h);

        var season = getSeason();
        var t = now * 0.001;
        var dt = lastTs ? Math.min(0.032, Math.max(0.004, (now - lastTs) / 1000)) : 0.016;
        lastTs = now;
        var high = isHighActive();
        var evening = isEveningScene();
        var snowLv = getSnowCapLevel();
        var scState = C.getScrollState();
        var scrollGlintEnergy = scState.glintEnergy;
        var scrollAnglePos = scState.anglePos;
        var wData = getWeather();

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

        var yShift = season === "newyear" ? archOffsetY : 0;
        if (yShift !== 0 && high) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.26, Math.abs(yShift) * 0.09);
          ctx.drawImage(staticBuf, 0, yShift * 1.45 + 2.5, w, h);
          ctx.restore();
        }

        ctx.drawImage(staticBuf, 0, yShift, w, h);

        if (season === "newyear" && bowJoints.length > 0) {
          var windPush = wData.ready ? Math.min(1.6, 0.2 + wData.wind * 0.09) : 0.35;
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

        if (season === "newyear") {
          if (!isStaticPass && isAnimActive() && bulbs.length > 0) {
            var windForce = wData.ready ? Math.min(8, wData.wind * 0.45) : 1.5;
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
        } else if (high && icicleGlints.length > 0) {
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
        var scState = C.getScrollState();
        if (celebWave.active || sparks.length > 0 || hoverX > -100 || scState.glintEnergy > 0.04) return true;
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
        renderFrame(now, false);
      };

      var loopTask = C.registerLoopTask(loop, function () {
        if (!isHighActive()) return isSwinging() ? 24 : 52;
        return isSwinging() ? 0 : 32;
      });

      var wake = function () {
        if (container && isAnimActive() && !doc.hidden && (getSeason() === "newyear" || isHighActive())) {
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
        addListener(win, "scroll", function () {
          if (!container || !isAnimActive() || doc.hidden || getSeason() !== "newyear" || bulbs.length === 0) return;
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
        addListener(win, "pointermove", function (e) {
          if (!container || !isHighActive() || doc.hidden) return;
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
          if (getSeason() === "winter") { wake(); return; }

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

      var unmount = function (destroyTask) {
        if (destroyTask) loopTask.destroy();
        else loopTask.stop();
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

      addListener(doc, "visibilitychange", function () {
        if (doc.hidden) loopTask.stop();
        else wake();
      });

      return {
        sync: function () {
          if (canRenderStatic()) mount();
          else unmount(false);
        },
        resize: function () {
          if (container) { rebuildStatic(); wake(); }
        },
        triggerCelebrationWave: triggerCelebrationWave,
        unmount: function () { unmount(true); }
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

      var sampleBankY = function (x, bw, sBot, heightPx, phase) {
        var edgeRise = Math.pow(Math.abs(x / Math.max(1, bw) - 0.5) * 2, 1.8) * (heightPx * 0.42);
        return sBot - (heightPx * (0.48 + 0.24 * Math.sin(x * 0.012 + phase) + 0.14 * Math.cos(x * 0.029 + phase)) + edgeRise);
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

        var poolR = isEveningScene() ? 48 : 36;
        var poolA = isEveningScene() ? 0.42 : 0.28;
        drawSoftEllipseGlow(c, 0, -2, poolR, 14, "254,240,138", poolA, 0);
        drawSoftEllipseGlow(c, 0, 1.5, 11, 3.6, "4,12,30", 0.52, 0);

        c.fillStyle = "#1e293b";
        c.fillRect(-7, -3, 14, 3.5);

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

      var drawPainterlySpruceSilhouette = function (c, x, baseY, height, halfW, fillCol, frostAlpha, rng) {
        var tiers = height > 24 ? 4 : 3;
        c.fillStyle = fillCol;
        for (var t = 0; t < tiers; t++) {
          var frac = t / (tiers - 1 || 1);
          var tTop = baseY - height * (1 - frac * 0.62);
          var tBot = baseY - height * (0.64 - frac * 0.66) + 3;
          var tw = halfW * (0.38 + frac * 0.68) * (0.9 + rng() * 0.2);
          var asym = (rng() - 0.5) * tw * 0.24;

          c.beginPath();
          c.moveTo(x + asym * 0.25, tTop);
          c.quadraticCurveTo(x - tw * 0.45, (tTop + tBot) * 0.54, x - tw + asym, tBot);
          c.quadraticCurveTo(x - tw * 0.32, tBot + 2.2, x, tBot - 1.2);
          c.quadraticCurveTo(x + tw * 0.32, tBot + 2.2, x + tw + asym, tBot);
          c.quadraticCurveTo(x + tw * 0.45, (tTop + tBot) * 0.54, x + asym * 0.25, tTop);
          c.closePath();
          c.fill();

          if (frostAlpha > 0.02 && t <= 2) {
            c.strokeStyle = "rgba(216, 238, 255, " + (frostAlpha * (1 - frac * 0.32)).toFixed(3) + ")";
            c.lineWidth = 0.85;
            c.beginPath();
            c.moveTo(x - tw * 0.72 + asym, tBot - 0.8);
            c.quadraticCurveTo(x - tw * 0.28, (tTop + tBot) * 0.55, x + asym * 0.25, tTop + 0.5);
            c.quadraticCurveTo(x + tw * 0.28, (tTop + tBot) * 0.55, x + tw * 0.68 + asym, tBot - 0.8);
            c.stroke();
          }
        }
      };

      // Rural schoolhouse with warm layered window interiors, tiny festive tree silhouette & realistic snow spill
      var drawRuralSchoolhouse = function (c, sx, baseY, sc, rng) {
        var bodyW = 48 * sc;
        var bodyH = 16 * sc;
        var roofH = 11 * sc;

        var sideCol = isEveningScene() ? "rgba(13, 27, 58, 0.78)" : "rgba(22, 46, 92, 0.58)";
        drawPainterlySpruceSilhouette(c, sx - bodyW * 0.68, baseY + 2, 24 * sc, 9 * sc, sideCol, 0.14, rng);
        drawPainterlySpruceSilhouette(c, sx + bodyW * 0.66, baseY + 2, 21 * sc, 8 * sc, sideCol, 0.14, rng);

        c.save();
        c.translate(sx, baseY);

        // Soft warm snow-slope light pool radiating out from the schoolhouse front
        drawSoftEllipseGlow(c, 0, 2.5 * sc, bodyW * 0.96, 10 * sc, "253,224,130", isEveningScene() ? 0.26 : 0.15, 0);

        // Chimney silhouette
        var chX = bodyW * 0.27;
        var chTop = -(bodyH + roofH * 0.92);
        c.fillStyle = isEveningScene() ? "rgba(16, 33, 70, 0.88)" : "rgba(28, 54, 102, 0.74)";
        c.fillRect(chX - 2 * sc, chTop, 4 * sc, 8 * sc);
        schoolChimney = { x: sx + chX, y: baseY + chTop - 1 };

        // Soft atmospheric wall facade
        var wallG = c.createLinearGradient(0, -bodyH, 0, 4);
        wallG.addColorStop(0, isEveningScene() ? "rgba(17, 34, 72, 0.9)" : "rgba(28, 54, 104, 0.78)");
        wallG.addColorStop(1, isEveningScene() ? "rgba(24, 48, 96, 0.74)" : "rgba(44, 78, 134, 0.58)");
        c.fillStyle = wallG;
        c.fillRect(-bodyW * 0.5, -bodyH, bodyW, bodyH + 4);

        // Subtle warm bounce lighting along the front facade around the windows
        drawSoftEllipseGlow(c, 0, -bodyH * 0.42, bodyW * 0.48, bodyH * 0.42, "251,191,36", isEveningScene() ? 0.16 : 0.08, 0);

        // Pitched roof & central entrance pediment
        c.fillStyle = isEveningScene() ? "rgba(14, 29, 64, 0.92)" : "rgba(24, 48, 94, 0.8)";
        c.beginPath();
        c.moveTo(-bodyW * 0.56, -bodyH + 1);
        c.lineTo(0, -(bodyH + roofH));
        c.lineTo(bodyW * 0.56, -bodyH + 1);
        c.closePath();
        c.fill();

        c.fillStyle = isEveningScene() ? "rgba(20, 40, 84, 0.88)" : "rgba(32, 62, 114, 0.76)";
        c.beginPath();
        c.moveTo(-bodyW * 0.19, -bodyH + 1);
        c.lineTo(0, -(bodyH + roofH * 0.74));
        c.lineTo(bodyW * 0.19, -bodyH + 1);
        c.closePath();
        c.fill();

        // Soft fluffy snow blanket along roof eaves (no harsh razor stroke)
        var roofSnowG = c.createLinearGradient(0, -(bodyH + roofH), 0, -bodyH + 2);
        roofSnowG.addColorStop(0, "rgba(244, 250, 255, 0.88)");
        roofSnowG.addColorStop(1, "rgba(186, 224, 253, 0.72)");
        c.strokeStyle = roofSnowG;
        c.lineWidth = Math.max(1.5, 2.2 * sc);
        c.lineCap = "round";
        c.lineJoin = "round";
        c.beginPath();
        c.moveTo(-bodyW * 0.56, -bodyH + 0.8);
        c.lineTo(0, -(bodyH + roofH));
        c.lineTo(bodyW * 0.56, -bodyH + 0.8);
        c.stroke();

        c.lineWidth = Math.max(1.0, 1.35 * sc);
        c.beginPath();
        c.moveTo(-bodyW * 0.18, -bodyH + 0.6);
        c.lineTo(0, -(bodyH + roofH * 0.74));
        c.lineTo(bodyW * 0.18, -bodyH + 0.6);
        c.stroke();

        // 3 cozy warm schoolhouse windows with realistic interior gradient, sill snow & tiny festive tree in center
        var winXs = [-bodyW * 0.3, 0, bodyW * 0.3];
        var winW = 5.0 * sc;
        var winH = 6.2 * sc;
        var winY = -bodyH * 0.64;

        for (var wi = 0; wi < winXs.length; wi++) {
          var wx = winXs[wi];
          var wl = wx - winW * 0.5;

          // Subtle recessed outer frame
          c.fillStyle = "rgba(10, 20, 46, 0.72)";
          c.fillRect(wl - 0.6, winY - 0.6, winW + 1.2, winH + 1.2);

          // Realistic warm tungsten interior gradient (brighter honey core in lower-center, softer amber near top ceiling)
          var wg = c.createRadialGradient(wx, winY + winH * 0.68, 0.4, wx, winY + winH * 0.5, winH * 0.95);
          wg.addColorStop(0, "#fffef0");
          wg.addColorStop(0.42, "#fef08a");
          wg.addColorStop(0.82, "#f59e0b");
          wg.addColorStop(1, "#b45309");
          c.fillStyle = wg;
          c.fillRect(wl, winY, winW, winH);

          // Tiny silhouetted festive classroom tree inside the middle window
          if (wi === 1 && winW >= 4.2) {
            c.fillStyle = "rgba(68, 36, 14, 0.42)";
            c.beginPath();
            c.moveTo(wx, winY + winH * 0.24);
            c.lineTo(wx - winW * 0.28, winY + winH * 0.88);
            c.lineTo(wx + winW * 0.28, winY + winH * 0.88);
            c.closePath();
            c.fill();
          }

          // Delicate translucent wooden muntin bars so warm light wraps slightly around them
          c.strokeStyle = "rgba(28, 34, 54, 0.54)";
          c.lineWidth = Math.max(0.5, 0.65 * sc);
          c.beginPath();
          c.moveTo(wx, winY);
          c.lineTo(wx, winY + winH);
          c.moveTo(wl, winY + winH * 0.42);
          c.lineTo(wl + winW, winY + winH * 0.42);
          c.stroke();

          // Tiny sunlit-warm snow sill right under each window
          c.fillStyle = "rgba(255, 248, 224, 0.78)";
          c.fillRect(wl - 0.5, winY + winH + 0.3, winW + 1.0, Math.max(0.8, 1.1 * sc));

          schoolWindows.push({
            x: sx + wx,
            y: baseY + winY + winH * 0.5,
            sillY: baseY + winY + winH,
            baseY: baseY + 1.5 * sc,
            w: winW,
            h: winH,
            phase: wi * 2.1 + 0.5,
            speed: 0.75 + wi * 0.22
          });
        }

        c.restore();
      };

      var drawDistantConiferForest = function (c, bw, sBot, rng) {
        var horizonY = sBot - (bw < 640 ? 22 : 30);
        var schoolCenterX = bw * 0.5;
        var hasSchool = bw >= 540;

        c.save();

        var farCol = isEveningScene() ? "rgba(14, 30, 64, 0.48)" : "rgba(28, 56, 112, 0.3)";
        var farCount = Math.max(18, Math.floor(bw / 28));
        for (var f = 0; f < farCount; f++) {
          var fx = (f / farCount) * bw + (rng() - 0.5) * 20;
          var fh = 16 + rng() * 20;
          var fw = 8 + rng() * 6;
          var fy = horizonY - Math.sin((fx / Math.max(1, bw)) * Math.PI) * 5 + 2;
          drawPainterlySpruceSilhouette(c, fx, fy, fh, fw, farCol, 0.06, rng);
        }

        var hazeG = c.createLinearGradient(0, horizonY - 26, 0, horizonY + 12);
        hazeG.addColorStop(0, "rgba(186, 224, 253, 0)");
        hazeG.addColorStop(0.65, isEveningScene() ? "rgba(30, 64, 128, 0.22)" : "rgba(147, 197, 253, 0.16)");
        hazeG.addColorStop(1, "rgba(186, 224, 253, 0)");
        c.fillStyle = hazeG;
        c.fillRect(0, horizonY - 26, bw, 38);

        var nearCol = isEveningScene() ? "rgba(12, 26, 56, 0.68)" : "rgba(22, 46, 94, 0.48)";
        var nearCount = Math.max(14, Math.floor(bw / 34));
        for (var n = 0; n < nearCount; n++) {
          var nx = (n / nearCount) * bw + (rng() - 0.5) * 22;
          if (hasSchool && Math.abs(nx - schoolCenterX) < 38) continue;
          var nh = 15 + rng() * 22;
          var nw = 7.5 + rng() * 6.5;
          var ny = horizonY - Math.sin((nx / Math.max(1, bw)) * Math.PI) * 4 + 4;
          drawPainterlySpruceSilhouette(c, nx, ny, nh, nw, nearCol, 0.14, rng);
        }

        if (hasSchool) {
          var scSchool = bw < 760 ? 0.78 : bw < 1080 ? 0.92 : 1.06;
          drawRuralSchoolhouse(c, schoolCenterX, horizonY + 1, scSchool, rng);
        }

        if (bw >= 720) {
          var vPositions = bw >= 1100 ? [0.32, 0.39, 0.61, 0.68] : [0.34, 0.66];
          for (var v = 0; v < vPositions.length; v++) {
            var vx = bw * vPositions[v] + (rng() - 0.5) * 18;
            var vy = horizonY - 1 - rng() * 5;
            villageLights.push({
              x: vx,
              y: vy,
              r: 1.3 + rng() * 0.85,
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
        for (var sx = 0; sx <= bw + 14; sx += 14) {
          var cx = Math.min(bw, sx);
          c.lineTo(cx, sampleBankY(cx, bw, sBot, heightPx, phase));
        }
        c.lineTo(bw, fullH + 2);
        c.closePath();
        c.fill();
        if (withGrain) applySnowGrainOverlay(c, 0.74);
      };

      var paintStaticAndLights = function (t, isStaticPass, nowMs) {
        if (!staticBuf || !w || !h) return;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(staticBuf, 0, 0, w, h);

        var season = getSeason();
        var high = isHighActive();
        var evening = isEveningScene();
        var deepFrost = isDeepFrost();
        var eveMul = evening ? 1.25 : 1;
        var wData = getWeather();
        var windDrift = wData.ready ? Math.min(0.8, wData.wind * 0.045) : 0.12;
        var scState = C.getScrollState();
        var scrollGlintEnergy = scState.glintEnergy;
        var scrollAnglePos = scState.anglePos;
        var scrollSlipY = scState.slipY;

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
          drawLunarHalo(ctx, w * 0.82, Math.min(36, sceneBottom * 0.22), w < 768 ? 5.5 : 7.4, evening ? 0.5 : 0.34, isStaticPass ? 0 : t);
        }

        if (high && !isStaticPass && (evening || deepFrost || season === "newyear")) {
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

        // Realistic multi-layer cozy tungsten glow around schoolhouse windows + projected light beams onto snow
        if (schoolWindows.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          var swBase = evening ? 0.9 : deepFrost ? 0.68 : 0.52;
          var showPillarsSw = evening || deepFrost;

          for (var swi = 0; swi < schoolWindows.length; swi++) {
            var swin = schoolWindows[swi];
            var warmBreath = isStaticPass ? 0.9 : (0.86 + 0.14 * Math.sin(t * swin.speed + swin.phase));

            // 1. Subtle frosty atmospheric light pillar rising softly from central classroom window
            if (showPillarsSw && (high || isStaticPass) && swi === 1) {
              var spH = (evening ? 46 : 32) * warmBreath;
              var sPil = ctx.createLinearGradient(swin.x, swin.y, swin.x, swin.y - spH);
              sPil.addColorStop(0, "rgba(254, 240, 138, " + (swBase * 0.16).toFixed(3) + ")");
              sPil.addColorStop(0.52, "rgba(251, 191, 36, " + (swBase * 0.06).toFixed(3) + ")");
              sPil.addColorStop(1, "rgba(251, 191, 36, 0)");
              ctx.fillStyle = sPil;
              ctx.fillRect(swin.x - 5.5, swin.y - spH, 11, spH);
            }

            // 2. Soft exponential atmospheric haze blooming outside the window glass (no sharp dot!)
            drawSoftEllipseGlow(ctx, swin.x, swin.y, swin.w * 2.9, swin.h * 2.1, "251,191,36", swBase * warmBreath * 0.22, 0);
            drawSoftEllipseGlow(ctx, swin.x, swin.y, swin.w * 1.45, swin.h * 1.25, "254,243,199", swBase * warmBreath * 0.34, 0);

            // 3. Soft trapezoid light beam falling from window sill onto the snow outside
            var beamG = ctx.createLinearGradient(swin.x, swin.sillY, swin.x, swin.baseY + 8);
            beamG.addColorStop(0, "rgba(254, 240, 138, " + (swBase * warmBreath * 0.26).toFixed(3) + ")");
            beamG.addColorStop(0.55, "rgba(251, 191, 36, " + (swBase * warmBreath * 0.1).toFixed(3) + ")");
            beamG.addColorStop(1, "rgba(251, 191, 36, 0)");
            ctx.fillStyle = beamG;
            ctx.beginPath();
            ctx.moveTo(swin.x - swin.w * 0.5, swin.sillY);
            ctx.lineTo(swin.x + swin.w * 0.5, swin.sillY);
            ctx.lineTo(swin.x + swin.w * 1.65, swin.baseY + 8);
            ctx.lineTo(swin.x - swin.w * 1.65, swin.baseY + 8);
            ctx.closePath();
            ctx.fill();

            // 4. Warm golden snow reflection patch directly under each window
            drawSoftEllipseGlow(ctx, swin.x, swin.baseY + 3.5, swin.w * 2.1, 3.8, "254,240,138", swBase * warmBreath * 0.2, 0);
          }
          ctx.restore();
        }

        if (villageLights.length > 0 && (evening || season === "newyear" || deepFrost)) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          var vBase = evening ? 0.74 : deepFrost ? 0.52 : 0.32;
          var showPillars = evening || deepFrost;
          for (var vi = 0; vi < villageLights.length; vi++) {
            var vl = villageLights[vi];
            var vp = isStaticPass ? 0.8 : 0.65 + 0.35 * Math.sin(t * vl.speed + vl.phase);

            if (showPillars && (high || isStaticPass)) {
              var pH = (evening ? 50 : 34) * (0.82 + vp * 0.28);
              var pW = vl.r * 2.4;
              var pilG = ctx.createLinearGradient(vl.x, vl.y, vl.x, vl.y - pH);
              pilG.addColorStop(0, "rgba(254, 240, 138, " + (vBase * vp * 0.26).toFixed(3) + ")");
              pilG.addColorStop(0.42, "rgba(251, 191, 36, " + (vBase * vp * 0.1).toFixed(3) + ")");
              pilG.addColorStop(1, "rgba(251, 191, 36, 0)");
              ctx.fillStyle = pilG;
              ctx.fillRect(vl.x - pW, vl.y - pH, pW * 2, pH);
            }

            drawSoftEllipseGlow(ctx, vl.x, vl.y, vl.r * 4.6, vl.r * 4.2, "253,224,110", vBase * vp * 0.38, 0);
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
                var sAlpha = Math.sin(puff.life * Math.PI) * (evening ? 0.14 : 0.2);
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

        if (season === "newyear" && evening && !isStaticPass && lanterns.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (var li = 0; li < lanterns.length; li++) {
            var ln = lanterns[li];
            var flk = 0.75 + 0.25 * Math.sin(t * 4.2 + li * 2.3);
            stampGlowSprite(ctx, "gold", ln.x, ln.y, 44 * ln.sc * flk, 0.36 * flk);
          }
          ctx.restore();
        }

        if (season === "newyear" && fairyLights.length > 0) {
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
        if (!canRenderStatic()) {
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
        var season = getSeason();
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

        var backSnowH = w < 640 ? 28 : 38;
        var midSnowH = w < 640 ? 20 : 28;
        var frontSnowH = w < 640 ? 14 : 19;

        drawSnowBankLayer(
          sCtx, w, sceneBottom, h, backSnowH, 0.3,
          "rgba(147, 197, 253, 0.26)", "rgba(96, 165, 250, 0.15)", "rgba(30, 58, 138, 0.08)", false
        );

        var mistG = sCtx.createLinearGradient(0, sceneBottom - 54, 0, sceneBottom - 10);
        mistG.addColorStop(0, "rgba(186, 230, 253, 0)");
        mistG.addColorStop(0.55, isEveningScene() ? "rgba(147, 197, 253, 0.14)" : "rgba(224, 242, 254, 0.2)");
        mistG.addColorStop(1, "rgba(186, 230, 253, 0)");
        sCtx.fillStyle = mistG;
        sCtx.fillRect(0, sceneBottom - 54, w, 44);

        drawSnowBankLayer(
          sCtx, w, sceneBottom, h, midSnowH, 1.4,
          "rgba(224, 242, 254, 0.7)", "rgba(186, 230, 253, 0.48)", "rgba(125, 211, 252, 0.3)", false
        );

        var getGroundY = function (xPos) {
          var midY = sampleBankY(xPos, w, sceneBottom, midSnowH, 1.4);
          var frontY = sampleBankY(xPos, w, sceneBottom, frontSnowH, 2.35);
          return Math.min(sceneBottom - 3, Math.max(midY + 5, frontY + 4));
        };

        if (season === "newyear") {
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

          var leftOffset = w >= 1060 ? 58 : 16;
          var rightOffset = w >= 1060 ? 86 : w >= 768 ? 72 : 16;

          if (w >= 1060 && sceneBottom >= 132) {
            var mth = Math.min(sceneBottom * 0.64, 126);
            var mtw = mth * 0.7;
            var ftL = createTreeModel(mtw, mth, true, 8811, false, true);
            var ftR = createTreeModel(mtw, mth, true, 8837, false, true);
            var lxTree = 6;
            var rxTree = w - mtw - 38;
            if (ftL) paintTreeStatic(sCtx, ftL, lxTree, getGroundY(lxTree + mtw * 0.5) - ftL.groundY + 2, 0.94);
            if (ftR) paintTreeStatic(sCtx, ftR, rxTree, getGroundY(rxTree + mtw * 0.5) - ftR.groundY + 2, 0.94);
          }

          if (w >= 560) {
            var lBoughY = getGroundY(leftOffset + 40 * sc);
            var rBoughY = getGroundY(w - (rightOffset + 40 * sc));
            drawStampedPineBough(sCtx, leftOffset - 6, lBoughY - 4, leftOffset + 132 * sc, lBoughY - 18 * sc, 5.4 * sc, rng, 0.56);
            drawStampedPineBough(sCtx, w - rightOffset + 6, rBoughY - 4, w - (rightOffset + 132 * sc), rBoughY - 18 * sc, 5.4 * sc, rng, 0.56);
          }

          var lx1 = leftOffset + 34 * sc;
          var ly1 = getGroundY(lx1);
          var lx2 = leftOffset + 76 * sc;
          var ly2 = getGroundY(lx2);
          drawIsometricGift(sCtx, lx1, ly1, 44 * sc, 36 * sc, 11.5 * sc, 1, rubyStyle, -0.03);
          drawIsometricGift(sCtx, lx2, ly2, 34 * sc, 28 * sc, 9.5 * sc, 1, sapphireStyle, 0.04);
          giftHitZones.push({ x: leftOffset + 58 * sc, y: (ly1 + ly2) * 0.5 - 18 * sc, r: 58 * sc });
          giftBowGlints.push({ x: lx1 + 5 * sc, y: ly1 - 40 * sc, r: 4.0 * sc, phase: 0.4, speed: 1.9 });
          giftBowGlints.push({ x: lx2 + 4 * sc, y: ly2 - 32 * sc, r: 3.4 * sc, phase: 2.1, speed: 2.3 });

          if (w >= 760) {
            var lx3 = leftOffset + 114 * sc;
            var ly3 = getGroundY(lx3);
            var lConeX = leftOffset + 140 * sc;
            var lOrnX = leftOffset + 154 * sc;
            var lLanX = leftOffset + 174 * sc;
            var lLanY = getGroundY(lLanX);

            drawIsometricGift(sCtx, lx3, ly3, 28 * sc, 23 * sc, 8.5 * sc, 1, ivoryStyle, -0.025);
            giftBowGlints.push({ x: lx3 + 3 * sc, y: ly3 - 26 * sc, r: 3.1 * sc, phase: 3.8, speed: 2.1 });
            drawLayeredPinecone(sCtx, lConeX, getGroundY(lConeX) - 3 * sc, 0.55, 0.85 * sc);
            drawVintageOrnament(sCtx, lOrnX, getGroundY(lOrnX) - 6.5 * sc, 6.2 * sc, "gold", "snowflake", false);
            drawMiniLantern(sCtx, lLanX, lLanY, 0.92 * sc);
            lanterns.push({ x: lLanX, y: lLanY - 12 * sc, sc: sc });
            fairyLights.push({
              x: lLanX, y: lLanY - 11 * sc,
              tone: "gold", r: 5.2 * sc, phase: 0.4, speed: 1.8
            });
          }

          var rx1 = w - (rightOffset + 34 * sc);
          var ry1 = getGroundY(rx1);
          var rx2 = w - (rightOffset + 78 * sc);
          var ry2 = getGroundY(rx2);
          drawIsometricGift(sCtx, rx1, ry1, 42 * sc, 38 * sc, 11.5 * sc, -1, emeraldStyle, 0.03);
          drawIsometricGift(sCtx, rx2, ry2, 34 * sc, 26 * sc, 9.5 * sc, -1, goldStyle, -0.04);
          giftHitZones.push({ x: w - (rightOffset + 58 * sc), y: (ry1 + ry2) * 0.5 - 18 * sc, r: 58 * sc });
          giftBowGlints.push({ x: rx1 - 5 * sc, y: ry1 - 42 * sc, r: 4.0 * sc, phase: 1.2, speed: 2.0 });
          giftBowGlints.push({ x: rx2 - 4 * sc, y: ry2 - 30 * sc, r: 3.4 * sc, phase: 4.5, speed: 2.4 });

          if (w >= 760) {
            var rx3 = w - (rightOffset + 116 * sc);
            var ry3 = getGroundY(rx3);
            var rConeX = w - (rightOffset + 142 * sc);
            var rOrnX = w - (rightOffset + 156 * sc);
            var rLanX = w - (rightOffset + 176 * sc);
            var rLanY = getGroundY(rLanX);

            drawIsometricGift(sCtx, rx3, ry3, 29 * sc, 29 * sc, 8.5 * sc, -1, rubyStyle, 0.025);
            giftBowGlints.push({ x: rx3 - 3 * sc, y: ry3 - 32 * sc, r: 3.1 * sc, phase: 5.1, speed: 1.8 });
            drawLayeredPinecone(sCtx, rConeX, getGroundY(rConeX) - 3 * sc, -0.55, 0.85 * sc);
            drawVintageOrnament(sCtx, rOrnX, getGroundY(rOrnX) - 6.5 * sc, 6.2 * sc, "ruby", "snowflake", false);
            drawMiniLantern(sCtx, rLanX, rLanY, 0.92 * sc);
            lanterns.push({ x: rLanX, y: rLanY - 12 * sc, sc: sc });
            fairyLights.push({
              x: rLanX, y: rLanY - 11 * sc,
              tone: "gold", r: 5.2 * sc, phase: 2.1, speed: 1.7
            });
          }

          var lCount = w < 640 ? 8 : 16;
          for (var k = 0; k < lCount; k++) {
            var isRight = k % 2 === 1;
            var span = (w < 640 ? 115 : 168) * sc;
            var gx = isRight ? w - (rightOffset + rng() * span) : leftOffset + rng() * span;
            var gy = getGroundY(gx) - (8 + rng() * 38 * sc);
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

        drawSnowBankLayer(
          sCtx, w, sceneBottom, h, frontSnowH, 2.35,
          "rgba(255, 255, 255, 0.98)", "rgba(218, 239, 255, 0.94)",
          dockLift > 0 ? "rgba(18, 39, 78, 0.92)" : "rgba(147, 197, 253, 0.78)",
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
          var spx = 14 + rng() * Math.max(10, w - 28);
          var spTop = sampleBankY(spx, w, sceneBottom, frontSnowH, 2.35);
          snowSparkles.push({
            x: spx,
            y: Math.min(sceneBottom - 3, spTop + 3 + rng() * 8),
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
            warm: season === "newyear" && m % 3 === 0
          });
        }

        paintStaticAndLights(0, true, 0);
        canvas.classList.add("is-ready");
      };

      var bindGiftEasterEgg = function () {
        if (clickBound) return;
        clickBound = true;
        addListener(footer, "click", function (e) {
          if (!isAnimActive() || getSeason() !== "newyear" || giftHitZones.length === 0) return;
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
        paintStaticAndLights(ts * 0.001, false, ts);
      };

      var loopTask = C.registerLoopTask(stepFooter, function () {
        if (giftSparks.length > 0 || shootingStar.active) return 0;
        return isHighActive() ? 36 : 64;
      });

      var wake = function () {
        if (isAnimActive() && isVisible && !doc.hidden && (getSeason() === "newyear" || isHighActive())) {
          loopTask.start();
        } else {
          loopTask.stop();
        }
      };

      bindGiftEasterEgg();

      if ("IntersectionObserver" in win) {
        var io = trackObserver(new win.IntersectionObserver(function (entries) {
          isVisible = Boolean(entries[0] && entries[0].isIntersecting);
          if (isVisible) wake();
          else loopTask.stop();
        }, { threshold: 0.01 }));
        io.observe(footer);
      }

      addListener(doc, "visibilitychange", function () {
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
        },
        unmount: function () {
          loopTask.destroy();
          if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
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
      var horizonBackBuf = null, horizonFrontBuf = null, horizonHeight = 84;
      var backParticles = [], frontParticles = [], pozemka = [], ridgeDriftDust = [], sunMotes = [];
      var heroTrees = [], landingZones = [], landingGlints = [], landingPuffs = [];
      var eveningBokeh = [], horizonTwinkles = [], starSparks = [], treePowder = [], heroPillars = [];
      var treeImpulses = [0, 0], treeImpulseVels = [0, 0];
      var treeEchos = [
        { active: false, startMs: 0, dur: 1650, lastTier: -1 },
        { active: false, startMs: 0, dur: 1650, lastTier: -1 }
      ];
      var squall = { active: false, startMs: 0, dur: 4400, nextAt: performance.now() + 9200, strength: 0, shedDone: false };
      var starBoost = 0, seededKey = "";

      var parseCssRgb = function (colorStr) {
        if (!colorStr) return [244, 246, 251];
        var m = colorStr.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
        if (m) return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
        var hex = colorStr.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
        if (hex) {
          var s = hex[1];
          if (s.length === 3) {
            return [parseInt(s[0] + s[0], 16), parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16)];
          }
          return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
        }
        return [244, 246, 251];
      };

      var resolveNextSectionBgRgb = function () {
        try {
          var el = hero.nextElementSibling;
          while (el) {
            if (!el.classList.contains("hidden") && !el.hasAttribute("hidden")) {
              var bg = win.getComputedStyle(el).backgroundColor;
              if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return parseCssRgb(bg);
              break;
            }
            el = el.nextElementSibling;
          }
        } catch (_) {}
        return [244, 246, 251];
      };

      // Continuous organic wind-blown snow silhouette profile
      var sampleHorizonTopY = function (x) {
        var u = x / Math.max(1, w);
        var edgeRise = Math.pow(Math.abs(u - 0.5) * 2, 1.62) * (w < 768 ? 16 : 30);
        var macroDrift = Math.sin(x * 0.0068 + 0.45) * 8.5 + Math.cos(x * 0.0165 + 1.35) * 5.0;
        var windLip = Math.sin(x * 0.039 + 2.2) * 2.2 + Math.cos(x * 0.082 + 0.8) * 0.95;
        return h - (horizonHeight * 0.5 + edgeRise + macroDrift + windLip);
      };

      // Procedural 2D Heightmap + Surface-Normal-Lit Real Snow Shader (ZERO vector outlines or strokes!)
      var renderSnowHeightmapLayer = function (widthPx, bh, topProfileFn, opts) {
        var bw = Math.max(2, Math.floor(widthPx));
        var hPx = Math.max(8, Math.floor(bh));
        var c = doc.createElement("canvas");
        c.width = bw;
        c.height = hPx;
        var c2 = c.getContext("2d");
        if (!c2) return null;

        var img = c2.createImageData(bw, hPx);
        var data = img.data;
        var isFront = opts.isFront;
        var nextRgb = opts.nextRgb;
        var warmTreeX = opts.warmTreeX;
        var warmStrength = opts.warmStrength || 0;
        var featherPx = isFront ? 3.2 : 4.2;

        // Precompute top edge profile per column
        var topYs = new Float32Array(bw);
        for (var cx = 0; cx < bw; cx++) topYs[cx] = topProfileFn(cx);

        // Smooth domain-warped 2D heightfield: wind-carved snow pillows, gentle sastrugi & powdery undulations
        var evalHeight = function (x, yRel) {
          var warp = Math.sin(x * 0.011 + yRel * 0.065) * 14.0;
          var xw = x + warp;
          var h1 = Math.sin(xw * 0.0145 + yRel * 0.095 + 0.6) * 0.48;
          var h2 = Math.cos(xw * 0.031 - yRel * 0.145 + 1.9) * 0.28;
          var h3 = Math.sin(x * 0.068 + yRel * 0.21 + 0.4) * 0.14;
          var h4 = Math.cos(x * 0.135 - yRel * 0.29 + 2.5) * 0.07;
          // Natural dome rounding near the upper crest so top edge gently rolls away from camera (3D volume!)
          var crestRoll = 1.0 - Math.exp(-yRel * 0.115);
          return crestRoll * 1.45 + (h1 + h2 + h3 + h4) * Math.min(1.0, 0.25 + yRel * 0.055);
        };

        // Fast deterministic 2D pixel hash for fine tactile sugar-snow crystals
        var hash2 = function (x, y) {
          var n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
          n = (n ^ (n >>> 13)) * 1274126177;
          return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
        };

        for (var x = 0; x < bw; x++) {
          var edgeJitter = (hash2(x, 7) - 0.5) * 1.15;
          var topY = topYs[x] + edgeJitter;
          var yStart = Math.max(0, Math.floor(topY - featherPx));

          // Warm golden light spill proximity under right New Year tree
          var warmT = 0;
          if (warmStrength > 0 && warmTreeX > 0) {
            var dtx = (x - warmTreeX) / 145;
            if (dtx > -1.35 && dtx < 1.35) {
              warmT = Math.exp(-dtx * dtx * 1.6) * warmStrength;
            }
          }

          for (var y = yStart; y < hPx; y++) {
            var yRel = y - topY;
            if (yRel < -featherPx) continue;

            // Soft powdery top edge alpha ramp (zero razor line!)
            var edgeAlpha = 1.0;
            if (yRel < featherPx) {
              var tEdge = (yRel + featherPx) / (featherPx * 2.0);
              edgeAlpha = tEdge * tEdge * (3.0 - 2.0 * tEdge);
            }

            var yClamped = yRel < 0 ? 0 : yRel;

            // Compute smooth 3D surface normal via central differences of heightmap
            var eps = 2.0;
            var hx1 = evalHeight(x + eps, yClamped);
            var hx0 = evalHeight(x - eps, yClamped);
            var hy1 = evalHeight(x, yClamped + eps);
            var hy0 = evalHeight(x, Math.max(0, yClamped - eps));
            var dhdx = (hx1 - hx0) / (eps * 2.0);
            var dhdy = (hy1 - hy0) / (eps * 2.0);

            // Surface normal N = normalize(-dhdx * relief, -dhdy * relief, 1)
            var relief = isFront ? 5.8 : 3.6;
            var nx = -dhdx * relief;
            var ny = -dhdy * relief;
            var nz = 1.0;
            var invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + nz * nz);
            nx *= invLen;
            ny *= invLen;
            nz *= invLen;

            // Directional winter sun light from upper-right-front
            var ndotl = nx * 0.42 + ny * (-0.74) + nz * 0.52;
            var lit = ndotl < 0 ? 0 : ndotl > 1 ? 1 : ndotl;
            // Soft wrap-around Subsurface Scattering (real snow scatters light softly into shadows!)
            var sss = Math.max(0, Math.min(1, (ndotl + 0.55) / 1.55));
            var shade = 0.28 + 0.44 * sss + 0.28 * Math.pow(lit, 1.35);

            // Fine powdery sugar-snow micro-grain & occasional sunlit ice crystal spark
            var gNoise = hash2(x, y);
            var gNoise2 = hash2(x >> 1, y >> 1);
            var grainDelta = ((gNoise - 0.5) * 0.055 + (gNoise2 - 0.5) * 0.032) * (isFront ? 1.0 : 0.65);
            var microSpark = (isFront && gNoise > 0.986 && sss > 0.45) ? (gNoise - 0.986) * 14.0 : 0;

            var lum = Math.max(0, Math.min(1.08, shade + grainDelta + microSpark));

            // Physical snow color ramp: glacial shadow blue -> soft icy midtone -> crisp pure snow white
            var r, g, b;
            if (isFront) {
              if (lum < 0.62) {
                var k1 = lum / 0.62;
                r = 166 + (222 - 166) * k1;
                g = 204 + (238 - 204) * k1;
                b = 248 + (254 - 248) * k1;
              } else {
                var k2 = Math.min(1, (lum - 0.62) / 0.38);
                r = 222 + (255 - 222) * k2;
                g = 238 + (255 - 238) * k2;
                b = 254 + (255 - 254) * k2;
              }
            } else {
              // Back ridge stays slightly cooler & hazier for natural atmospheric depth
              var kb = Math.min(1, lum);
              r = 178 + (236 - 178) * kb;
              g = 212 + (246 - 212) * kb;
              b = 248 + (255 - 248) * kb;
            }

            // Warm golden bounce light onto snow beneath the Christmas tree
            if (isFront && warmT > 0.01) {
              var wyFactor = Math.exp(-Math.pow((yClamped - 14) / 26, 2)) * warmT;
              r = Math.min(255, r + wyFactor * 24);
              g = Math.min(255, g + wyFactor * 16);
              b = Math.max(0, b - wyFactor * 22);
            }

            // Seamless bottom transition into next section background (last 28px of front drift)
            var outAlpha = edgeAlpha * (isFront ? 0.99 : 0.88);
            var distFromBot = hPx - 1 - y;
            if (isFront && distFromBot < 28) {
              var bt = 1.0 - distFromBot / 28.0;
              var smoothBt = bt * bt * (3.0 - 2.0 * bt);
              r = r + (nextRgb[0] - r) * smoothBt;
              g = g + (nextRgb[1] - g) * smoothBt;
              b = b + (nextRgb[2] - b) * smoothBt;
              outAlpha = edgeAlpha * (0.99 + 0.01 * smoothBt);
            } else if (!isFront && distFromBot < 18) {
              outAlpha *= distFromBot / 18.0;
            }

            var idx = (y * bw + x) * 4;
            data[idx] = r > 255 ? 255 : r < 0 ? 0 : r | 0;
            data[idx + 1] = g > 255 ? 255 : g < 0 ? 0 : g | 0;
            data[idx + 2] = b > 255 ? 255 : b < 0 ? 0 : b | 0;
            data[idx + 3] = Math.max(0, Math.min(255, Math.round(outAlpha * 255)));
          }
        }

        c2.putImageData(img, 0, 0);
        return c;
      };

      var rebuildHorizon = function () {
        horizonBackBuf = null;
        horizonFrontBuf = null;
        horizonTwinkles = [];
        heroPillars = [];
        if (!w || !h) return;

        horizonHeight = w < 768 ? 64 : 88;
        var bh = horizonHeight + 48;
        var baseOffY = h - bh;
        var nextRgb = resolveNextSectionBgRgb();
        var season = getSeason();

        // Render heightmap at clean 1x logical resolution (capped at 1440px wide for instant <6ms bake)
        var mapW = Math.min(w, 1440);
        var scaleX = w / mapW;

        var backCanvasMap = renderSnowHeightmapLayer(
          mapW,
          bh,
          function (mx) {
            var x = mx * scaleX;
            return sampleHorizonTopY(x) - baseOffY - 15 - Math.sin(x * 0.0098 + 2.15) * 7.5 - Math.cos(x * 0.028 + 0.6) * 2.2;
          },
          { isFront: false, nextRgb: nextRgb, warmTreeX: -1, warmStrength: 0 }
        );

        var warmX = (season === "newyear" && w >= 840) ? ((w - 165) / scaleX) : -1;
        var frontCanvasMap = renderSnowHeightmapLayer(
          mapW,
          bh,
          function (mx) {
            var x = mx * scaleX;
            return sampleHorizonTopY(x) - baseOffY;
          },
          {
            isFront: true,
            nextRgb: nextRgb,
            warmTreeX: warmX,
            warmStrength: isEveningScene() ? 0.55 : 0.28
          }
        );

        var rngT = makeRng(2026441);
        var twCount = w < 768 ? 18 : 38;
        for (var tw = 0; tw < twCount; tw++) {
          var tx = 14 + rngT() * Math.max(20, w - 28);
          var yL = sampleHorizonTopY(Math.max(0, tx - 14));
          var yR = sampleHorizonTopY(Math.min(w, tx + 14));
          var ty = sampleHorizonTopY(tx) + 4 + rngT() * 24;
          horizonTwinkles.push({
            x: tx,
            y: Math.min(h - 18, ty),
            slope: Math.max(-1, Math.min(1, (yR - yL) * 0.16)),
            r: 2.1 + rngT() * 2.0,
            phase: rngT() * 6.28,
            speed: 1.9 + rngT() * 2.6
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
              warm: season === "newyear" && pi % 2 === 0
            });
          }
        }

        if (backCanvasMap) horizonBackBuf = { canvas: backCanvasMap, bh: bh };
        if (frontCanvasMap) horizonFrontBuf = { canvas: frontCanvasMap, bh: bh };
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
        var deco = getSeason() === "newyear";
        var mainH = Math.min(h * 0.86, 480);
        var mainW = mainH * 0.72;
        var mainX = Math.max(8, w - mainW - 22);
        var mainGroundY = sampleHorizonTopY(mainX + mainW * 0.5) + 15;
        var mainTree = createTreeModel(mainW, mainH, deco, 901, true, true);
        if (mainTree) {
          heroTrees.push({
            tree: mainTree,
            x: mainX,
            y: mainGroundY - mainTree.groundY,
            alpha: deco ? 0.96 : 0.78
          });
        }

        if (w >= 1240) {
          var sideH = mainH * 0.64, sideW = sideH * 0.72;
          var sideX = 12;
          var sideGroundY = sampleHorizonTopY(sideX + sideW * 0.5) + 13;
          var sideTree = createTreeModel(sideW, sideH, deco, 412, false, true);
          if (sideTree) {
            heroTrees.push({
              tree: sideTree,
              x: sideX,
              y: sideGroundY - sideTree.groundY,
              alpha: deco ? 0.68 : 0.5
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
        if (!isHighActive()) return;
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
        var mistTop = h - horizonHeight - 64;
        var mistG = ctx.createLinearGradient(0, mistTop, 0, h - 18);
        mistG.addColorStop(0, "rgba(224, 242, 254, 0)");
        mistG.addColorStop(0.58, isEveningScene() ? "rgba(186, 224, 253, 0.12)" : "rgba(240, 249, 255, 0.24)");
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
        ridgeDriftDust = [];
        sunMotes = [];
        landingGlints = [];
        landingPuffs = [];
        treePowder = [];
        var high = isHighActive();
        var season = getSeason();
        var wData = getWeather();
        var weatherKey = (wData.isSnow ? "S" : "C") + (isDeepFrost() ? "D" : "N");
        seededKey = season + ":" + C.getTimeMode() + ":" + (high ? "H" : "B") + ":" + weatherKey;
        var bw = w || 1280, bh = h || 680;
        var denseMul = high ? (bw < 768 ? 0.7 : 1.12) : 0.38;
        if (wData.isSnow) denseMul *= 1.24;

        // 4 rich volumetric depth strata across all 8 beveled crystal & snow-clump sprites
        var bCount = Math.max(26, Math.min(140, Math.round(104 * denseMul)));
        for (var i = 0; i < bCount; i++) {
          var stratum = i < bCount * 0.26 ? 0 : i < bCount * 0.6 ? 1 : 2;
          var spIdx =
            stratum === 0 ? (i % 3 === 0 ? 6 : 4) :
            stratum === 1 ? (i % 4 === 0 ? 4 : i % 4 === 1 ? 3 : i % 4 === 2 ? 7 : 1) :
            (i % 5 === 0 ? 4 : i % 5 === 1 ? 0 : i % 5 === 2 ? 2 : i % 5 === 3 ? 1 : 3);
          backParticles.push({
            kind: "flake",
            sprite: spIdx,
            x: Math.random() * bw,
            y: Math.random() * bh,
            size: stratum === 0 ? 6.0 + Math.random() * 6.0 : stratum === 1 ? 11.5 + Math.random() * 7.0 : 17 + Math.random() * 12,
            vy: stratum === 0 ? 0.36 + Math.random() * 0.28 : stratum === 1 ? 0.64 + Math.random() * 0.44 : 0.92 + Math.random() * 0.58,
            vx: -0.18 + Math.random() * 0.44,
            depth: stratum === 0 ? 0.45 : stratum === 1 ? 0.88 : 1.34,
            rot: Math.random() * 6.28,
            vrot: -0.024 + Math.random() * 0.048,
            tumble: Math.random() * 6.28,
            vtumble: 0.016 + Math.random() * 0.03,
            flutter: Math.random() * 6.28,
            vflutter: 0.032 + Math.random() * 0.035,
            phase: Math.random() * 6.28,
            sway: stratum === 0 ? 0.3 : stratum === 1 ? 0.58 : 0.86,
            canFlash: stratum === 2 && spIdx <= 3 && i % 2 === 0,
            alpha: stratum === 0 ? 0.62 + Math.random() * 0.28 : stratum === 1 ? 0.8 + Math.random() * 0.18 : 0.9 + Math.random() * 0.1
          });
        }

        if (high) {
          var fCount = Math.min(28, Math.round(22 * denseMul));
          for (var f = 0; f < fCount; f++) {
            var isBokeh = f % 3 === 0;
            var fSprite = isBokeh ? 5 : (f % 4 === 1 ? 0 : f % 4 === 2 ? 4 : 2);
            frontParticles.push({
              kind: "flake",
              sprite: fSprite,
              x: Math.random() * bw,
              y: Math.random() * bh,
              size: isBokeh ? 28 + Math.random() * 20 : (fSprite === 4 ? 15 + Math.random() * 9 : 19 + Math.random() * 11),
              vy: 1.08 + Math.random() * 0.78,
              vx: -0.14 + Math.random() * 0.6,
              depth: 1.74,
              rot: Math.random() * 6.28,
              vrot: -0.026 + Math.random() * 0.052,
              tumble: Math.random() * 6.28,
              vtumble: 0.02 + Math.random() * 0.028,
              flutter: Math.random() * 6.28,
              vflutter: 0.036 + Math.random() * 0.03,
              phase: Math.random() * 6.28,
              sway: 0.96,
              canFlash: !isBokeh && fSprite !== 4,
              alpha: isBokeh ? 0.36 + Math.random() * 0.22 : 0.74 + Math.random() * 0.22
            });
          }

          var pzCount = bw < 768 ? 16 : 34;
          for (var pz = 0; pz < pzCount; pz++) {
            pozemka.push({
              x: Math.random() * bw,
              lift: 2 + Math.random() * 34,
              len: 26 + Math.random() * 54,
              thick: 1.4 + Math.random() * 2.5,
              speed: 1.7 + Math.random() * 2.5,
              phase: Math.random() * 6.28,
              alpha: 0.2 + Math.random() * 0.32
            });
          }

          var rdCount = bw < 768 ? 16 : 32;
          for (var rd = 0; rd < rdCount; rd++) {
            ridgeDriftDust.push({
              x: Math.random() * bw,
              lift: 1 + Math.random() * 22,
              vx: 0.9 + Math.random() * 1.65,
              r: 0.95 + Math.random() * 1.55,
              phase: Math.random() * 6.28,
              alpha: 0.38 + Math.random() * 0.46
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

        if (season === "newyear") {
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
          for (var dd = 0; dd < 28; dd++) {
            backParticles.push({
              kind: "diamond", x: Math.random() * bw, y: Math.random() * bh,
              r: 1.5 + Math.random() * 1.9, vx: -0.08 + Math.random() * 0.2,
              vy: 0.1 + Math.random() * 0.18, phase: Math.random() * 6.28, speed: 3.5 + Math.random() * 3.5
            });
          }
        }
      };

      var updateAndDrawList = function (ctx, list, t, gust, speedScale, allowVortex, checkLandings) {
        var wData = getWeather();
        var weatherWind = wData.ready ? Math.min(2.4, wData.wind * 0.14) : 0.28;
        var sq = squall.strength;
        var high = isHighActive();
        var warmLitScene = high && getSeason() === "newyear";
        var evening = isEveningScene();
        var slipY = C.getScrollState().slipY;
        var slipAbs = Math.abs(slipY);

        for (var i = 0; i < list.length; i++) {
          var p = list[i];
          if (p.kind === "flake") {
            var prevY = p.y;
            var curlX = 0, curlY = 0;
            if (high) {
              curlX = (Math.cos(p.y * 0.0085 + t * 0.48) * 0.64 + Math.cos(p.y * 0.017 - p.x * 0.0055 + t * 0.85) * 0.38) * p.sway;
              curlY = (Math.sin(p.x * 0.009 + t * 0.42) * 0.25 - Math.cos(p.x * 0.016 + p.y * 0.006 - t * 0.66) * 0.16) * p.depth;
            } else {
              curlX = Math.sin(t * 1.2 + p.phase) * p.sway;
            }

            p.flutter += p.vflutter * speedScale;
            var flutterX = Math.sin(p.flutter) * 0.24 * p.sway;
            var slipSwirlX = slipAbs > 0.15 ? Math.sin(p.phase + t * 2.2) * slipAbs * 0.075 * p.depth : 0;
            var stepVx = (p.vx + curlX + flutterX + slipSwirlX + (windX * 1.65 + gust + weatherWind + sq * 2.65) * p.depth) * speedScale;
            var stepVy = (p.vy + curlY + sq * 0.38 * p.depth + windY * 0.28 * p.depth - slipY * 0.22 * p.depth) * speedScale;
            p.x += stepVx;
            p.y += stepVy;
            p.rot += (p.vrot + (gust + curlX * 0.42 + weatherWind * 0.5 + sq * 1.65 + slipAbs * 0.14) * 0.0085) * speedScale;
            p.tumble += p.vtumble * speedScale;

            if (allowVortex && cursorX > 0 && p.sprite !== 5) {
              var fdx = p.x - cursorX, fdy = p.y - cursorY, fd2 = fdx * fdx + fdy * fdy;
              if (fd2 < 16900 && fd2 > 4) {
                var fd = Math.sqrt(fd2);
                var push = (1 - fd / 130) * 1.3 * p.depth;
                p.x += (fdx / fd) * push - (fdy / fd) * push * 0.4;
                p.y += (fdy / fd) * push + (fdx / fd) * push * 0.3;
                p.rot += 0.044;
              }
            }

            if (checkLandings && stepVy > 0 && p.sprite !== 5 && landingZones.length > 0 && landingGlints.length < 30) {
              for (var lz = 0; lz < landingZones.length; lz++) {
                var z = landingZones[lz];
                if (prevY <= z.y && p.y >= z.y && p.x >= z.x1 && p.x <= z.x2 && Math.random() < 0.42) {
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

              if (high && p.depth > 1.35 && (sq > 0.2 || slipAbs > 4.5)) {
                var blurStrength = Math.max(sq, Math.min(1, slipAbs / 14));
                var streakLen = Math.min(28, (Math.abs(stepVx) + Math.abs(stepVy)) * blurStrength * 3.2);
                if (streakLen > 3) {
                  var sGrad = ctx.createLinearGradient(p.x, p.y, p.x - stepVx * 3.1, p.y - stepVy * 3.1);
                  var sRgb = warmFactor > 0.35 ? "254,243,199" : "232,246,255";
                  sGrad.addColorStop(0, "rgba(" + sRgb + "," + (p.alpha * blurStrength * 0.44).toFixed(3) + ")");
                  sGrad.addColorStop(1, "rgba(" + sRgb + ",0)");
                  ctx.strokeStyle = sGrad;
                  ctx.lineWidth = Math.max(1.2, p.size * 0.14);
                  ctx.lineCap = "round";
                  ctx.beginPath();
                  ctx.moveTo(p.x, p.y);
                  ctx.lineTo(p.x - stepVx * 2.9, p.y - stepVy * 2.9);
                  ctx.stroke();
                }
              }

              var tumbleCos = Math.abs(Math.cos(p.tumble));
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rot);
              if (p.sprite < 4 || p.sprite === 7) {
                ctx.scale(1, 0.5 + 0.5 * tumbleCos);
              }
              ctx.globalAlpha = p.alpha;
              ctx.drawImage(spCold, -p.size * 0.5, -p.size * 0.5, p.size, p.size);
              if (warmFactor > 0.08 && snowSprites.warm[p.sprite]) {
                ctx.globalAlpha = p.alpha * warmFactor;
                ctx.drawImage(snowSprites.warm[p.sprite], -p.size * 0.5, -p.size * 0.5, p.size, p.size);
              }
              ctx.restore();

              if (high && p.canFlash && tumbleCos > 0.962) {
                var flA = (tumbleCos - 0.962) * 23;
                ctx.save();
                ctx.globalCompositeOperation = "lighter";
                drawPrismaticGlint(ctx, p.x, p.y, p.size * 0.34, Math.min(0.86, flA));
                ctx.restore();
              }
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
          }
        }
      };

      var drawGroundedHeroBackdrop = function (t, isStaticPass, dt, echoProgs) {
        if (horizonBackBuf) {
          bCtx.save();
          bCtx.imageSmoothingEnabled = true;
          bCtx.drawImage(horizonBackBuf.canvas, 0, h - horizonBackBuf.bh, w, horizonBackBuf.bh);
          bCtx.restore();
        }

        if (!isStaticPass && isHighActive()) {
          drawHeroDepthMist(bCtx);
        }

        for (var ti = 0; ti < heroTrees.length; ti++) {
          var ht = heroTrees[ti];
          var shX = ht.x + ht.tree.cx;
          var shY = ht.y + ht.tree.groundY - 4;
          drawSoftEllipseGlow(bCtx, shX, shY, ht.tree.w * 0.46, Math.max(10, ht.tree.w * 0.095), "10,28,66", 0.38, 0);

          if (!isStaticPass && isHighActive()) {
            var ep = echoProgs && typeof echoProgs[ti] === "number" ? echoProgs[ti] : -1;
            paintTreeLiveLights(bCtx, ht.tree, ht.x, ht.y, t, ht.alpha, ti === 0 ? starBoost : starBoost * 0.5, squall.strength, treeImpulses[ti] || 0, dt || 0.016, ep);
          } else {
            paintTreeStatic(bCtx, ht.tree, ht.x, ht.y, ht.alpha);
          }
        }

        if (horizonFrontBuf) {
          bCtx.save();
          bCtx.imageSmoothingEnabled = true;
          bCtx.drawImage(horizonFrontBuf.canvas, 0, h - horizonFrontBuf.bh, w, horizonFrontBuf.bh);
          bCtx.restore();
        }

        if (!isStaticPass && isHighActive() && horizonTwinkles.length > 0) {
          var scState = C.getScrollState();
          bCtx.save();
          bCtx.globalCompositeOperation = "lighter";
          var viewSlope = cursorX > 0 ? (cursorX / Math.max(1, w) - 0.5) * 2 : Math.sin(scState.anglePos * Math.PI * 2 + t * 0.35);
          var waveX = scState.glintEnergy > 0.03 ? scState.anglePos * (w + 160) - 80 : -999;

          for (var tw = 0; tw < horizonTwinkles.length; tw++) {
            var htw = horizonTwinkles[tw];
            var gl = Math.pow(0.5 + 0.5 * Math.sin(t * htw.speed + htw.phase), 6);
            var slopeAlign = Math.max(0, 1 - Math.abs((htw.slope || 0) - viewSlope * 0.85) * 1.1);
            if (waveX > -40) {
              var wd = Math.abs(htw.x - waveX);
              if (wd < 145) gl = Math.max(gl, (1 - wd / 145) * (0.45 + slopeAlign * 0.55) * scState.glintEnergy);
            }
            if (cursorX > 0 && cursorY > h - horizonHeight - 40) {
              var cd = Math.abs(htw.x - cursorX);
              if (cd < 130) gl = Math.max(gl, (1 - cd / 130) * (0.4 + slopeAlign * 0.6) * 0.96);
            }
            if (gl > 0.22) {
              drawPrismaticGlint(bCtx, htw.x, htw.y, htw.r * (0.62 + gl * 0.98), gl * 0.94);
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
        if ((isEveningScene() || isDeepFrost()) && w >= 768) {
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
        var season = getSeason();
        var wData = getWeather();
        var dt = lastFrameTs ? Math.min(0.032, Math.max(0.004, (ts - lastFrameTs) / 1000)) : 0.016;
        lastFrameTs = ts;

        var weatherKey = (wData.isSnow ? "S" : "C") + (isDeepFrost() ? "D" : "N");
        var wantKey = season + ":" + C.getTimeMode() + ":" + (high ? "H" : "B") + ":" + weatherKey;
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

        if (high) {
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
              var baseGap = wData.ready && wData.wind >= 8 ? 7200 : 11200;
              squall.nextAt = ts + baseGap + Math.random() * 4600;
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
        var slipY = C.getScrollState().slipY;

        if (high) {
          bCtx.save();
          bCtx.globalCompositeOperation = "lighter";
          var ax = w * (0.5 + 0.16 * Math.sin(t * 0.25));
          var ag = bCtx.createRadialGradient(ax, 12, 10, ax, 20, w * 0.48);
          if (season === "newyear") {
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

          if (season === "newyear" && isEveningScene() && eveningBokeh.length > 0) {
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
                sm.y += sm.vy - slipY * 0.08;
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
          var pWind = (wData.ready ? Math.max(0.7, Math.min(2.6, 0.7 + wData.wind * 0.14)) : 1) + squall.strength * 1.6;
          var pzLiftScroll = Math.max(0, Math.min(16, Math.abs(slipY) * 0.9));

          if (pozemka.length > 0) {
            fCtx.save();
            for (var pz = 0; pz < pozemka.length; pz++) {
              var pw = pozemka[pz];
              pw.x += (pw.speed * pWind + Math.max(0, gust) * 0.85 + Math.max(0, windX) * 0.95);
              if (pw.x - pw.len > w + 24) pw.x = -pw.len - Math.random() * 40;
              var py = sampleHorizonTopY(Math.max(0, Math.min(w, pw.x))) - pw.lift - pzLiftScroll + Math.sin(t * 2.4 + pw.phase) * 4.8;
              var pGrad = fCtx.createLinearGradient(pw.x - pw.len, py, pw.x, py);
              pGrad.addColorStop(0, "rgba(255,255,255,0)");
              pGrad.addColorStop(0.5, "rgba(244,251,255," + Math.min(0.62, pw.alpha * (1 + squall.strength * 0.72)).toFixed(3) + ")");
              pGrad.addColorStop(1, "rgba(255,255,255,0)");
              fCtx.strokeStyle = pGrad;
              fCtx.lineWidth = pw.thick;
              fCtx.lineCap = "round";
              fCtx.beginPath();
              fCtx.moveTo(pw.x - pw.len, py + 2.2);
              fCtx.quadraticCurveTo(pw.x - pw.len * 0.5, py - 2.8, pw.x, py);
              fCtx.stroke();
            }
            fCtx.restore();
          }

          if (ridgeDriftDust.length > 0) {
            fCtx.save();
            for (var rd = 0; rd < ridgeDriftDust.length; rd++) {
              var rdp = ridgeDriftDust[rd];
              rdp.x += rdp.vx * pWind + Math.max(0, gust) * 0.65;
              if (rdp.x > w + 10) rdp.x = -8;
              var ry = sampleHorizonTopY(Math.max(0, Math.min(w, rdp.x))) - rdp.lift * (0.65 + squall.strength * 0.8) - pzLiftScroll * 0.5 + Math.sin(t * 4.2 + rdp.phase) * 3.2;
              var rA = rdp.alpha * (0.55 + 0.45 * Math.sin(t * 5.2 + rdp.phase)) * (0.8 + squall.strength * 0.4);
              fCtx.fillStyle = "rgba(255,255,255," + Math.min(0.95, rA).toFixed(3) + ")";
              fCtx.beginPath();
              fCtx.arc(rdp.x, ry, rdp.r, 0, Math.PI * 2);
              fCtx.fill();
            }
            fCtx.restore();
          }

          if (treePowder.length > 0) {
            var aliveTp = [];
            var tpWind = (wData.ready ? Math.min(1.8, wData.wind * 0.1) : 0.25) + squall.strength * 1.8;
            for (var tp = 0; tp < treePowder.length; tp++) {
              var pd = treePowder[tp];
              pd.x += pd.vx + tpWind * 0.4 + windX * 0.45;
              pd.y += pd.vy - slipY * 0.1;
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

          updateAndDrawList(fCtx, frontParticles, t, gust, 1, true, true);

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

      var loopTask = C.registerLoopTask(drawFrame, function () {
        return isHighActive() ? 0 : 42;
      });

      var bindStarEasterEgg = function () {
        if (clickBound) return;
        clickBound = true;
        addListener(hero, "click", function (e) {
          if (!isHighActive() || getSeason() !== "newyear" || heroTrees.length === 0) return;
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
        if (!canRenderStatic()) {
          doc.documentElement.removeAttribute("data-season-canvas");
          loopTask.stop();
          if (w && h) { bCtx.clearRect(0, 0, w, h); fCtx.clearRect(0, 0, w, h); }
          return;
        }

        if (isAnimActive() && isVisible && !doc.hidden) {
          doc.documentElement.setAttribute("data-season-canvas", "active");
          resize();
          var wData = getWeather();
          var weatherKey = (wData.isSnow ? "S" : "C") + (isDeepFrost() ? "D" : "N");
          var wantKey = getSeason() + ":" + C.getTimeMode() + ":" + (isHighActive() ? "H" : "B") + ":" + weatherKey;
          if (seededKey !== wantKey) {
            seedParticles();
            rebuildHorizon();
            rebuildHeroTrees();
          }
          lastFrameTs = performance.now();
          loopTask.start();
        } else if (!isAnimActive()) {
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

      var pubSection = doc.getElementById("school-publications");
      if (pubSection && typeof win.MutationObserver === "function") {
        var pubObs = trackObserver(new win.MutationObserver(function () {
          if (w && h) {
            rebuildHorizon();
            if (!isAnimActive() && canRenderStatic()) renderStaticHero();
          }
        }));
        pubObs.observe(pubSection, { attributes: true, attributeFilter: ["class"] });
      }

      if (isDesktopHover()) {
        addListener(hero, "pointermove", function (e) {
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
          if (heroTrees.length > 0) {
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
        addListener(hero, "pointerleave", function () { cursorX = -999; cursorY = -999; });
      }

      if ("IntersectionObserver" in win) {
        var heroIo = trackObserver(new win.IntersectionObserver(function (entries) {
          isVisible = Boolean(entries[0] && entries[0].isIntersecting);
          sync();
        }, { threshold: 0.01 }));
        heroIo.observe(hero);
      }

      addListener(doc, "visibilitychange", sync);
      return {
        sync: sync,
        triggerSquall: triggerSquall,
        triggerTreeEcho: triggerTreeEcho,
        resize: function () {
          resize();
          if (!isAnimActive() && canRenderStatic()) renderStaticHero();
        },
        unmount: function () {
          loopTask.destroy();
          doc.documentElement.removeAttribute("data-season-canvas");
          if (backCanvas && backCanvas.parentNode) backCanvas.parentNode.removeChild(backCanvas);
          if (frontCanvas && frontCanvas.parentNode) frontCanvas.parentNode.removeChild(frontCanvas);
        }
      };
    }

    var isMounted = false;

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

    return {
      mount: function () {
        if (isMounted) return;
        isMounted = true;
        garlandCtrl = buildGarlandController();
        heroCtrl = buildHeroSeasonController();
        if (garlandCtrl) garlandCtrl.sync();
        if (heroCtrl) heroCtrl.sync();

        win.requestAnimationFrame(function () {
          if (!isMounted) return;
          initSurfaceControllers();
          for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
          win.requestAnimationFrame(function () {
            if (!isMounted) return;
            footerCtrl = buildFooterGiftsController();
            if (footerCtrl) footerCtrl.sync();
          });
        });
      },
      sync: function () {
        if (!isMounted) return;
        if (garlandCtrl) garlandCtrl.sync();
        if (heroCtrl) heroCtrl.sync();
        for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
        if (footerCtrl) footerCtrl.sync();
      },
      resize: function () {
        if (!isMounted) return;
        if (heroCtrl) heroCtrl.resize();
        if (garlandCtrl) garlandCtrl.resize();
        if (footerCtrl) footerCtrl.resize();
        for (var i = 0; i < surfaceCtrls.length; i++) surfaceCtrls[i].sync();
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
      unmount: function () {
        isMounted = false;
        if (garlandCtrl && garlandCtrl.unmount) garlandCtrl.unmount();
        if (heroCtrl && heroCtrl.unmount) heroCtrl.unmount();
        if (footerCtrl && footerCtrl.unmount) footerCtrl.unmount();
        for (var i = 0; i < surfaceCtrls.length; i++) {
          if (surfaceCtrls[i] && surfaceCtrls[i].unmount) surfaceCtrls[i].unmount();
        }
        garlandCtrl = null;
        heroCtrl = null;
        footerCtrl = null;
        surfaceCtrls = [];
        for (var c = 0; c < cleanupFns.length; c++) {
          try { cleanupFns[c](); } catch (_) {}
        }
        cleanupFns = [];
      }
    };
  });
})(window, document);
