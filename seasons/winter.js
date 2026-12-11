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

    // Ultra-soft misty 22-degree lunar halo (zero hard stroke ring!)
    function drawLunarHalo(ctx, x, y, r, alpha, t) {
      if (alpha <= 0.02) return;
      var pulse = 0.88 + 0.12 * Math.sin(t * 0.5);
      var a = alpha * pulse;
      var haloR = r * 4.4;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Wide atmospheric haze + diffused soft 22° ice-crystal ring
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

      // Subtle soft parhelia (moondogs) in frost without hard edges
      if (isDeepFrost()) {
        var pA = isExtremeFrost() ? a * 0.22 : a * 0.15;
        drawSoftEllipseGlow(ctx, x - haloR * 1.02, y, r * 1.7, r * 2.2, "204,236,255", pA, 0);
        drawSoftEllipseGlow(ctx, x + haloR * 1.02, y, r * 1.7, r * 2.2, "204,236,255", pA, 0);
      }

      // Faint earthshine disc + luminous soft crescent moon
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
      c.width = 64;
      c.height = 64;
      var ctx = c.getContext("2d");
      if (!ctx) return null;
      var rng = makeRng(20269977);

      for (var i = 0; i < 340; i++) {
        var x = rng() * 64;
        var y = rng() * 64;
        var roll = rng();
        if (roll < 0.48) {
          ctx.fillStyle = "rgba(255, 255, 255, " + (0.34 + rng() * 0.52).toFixed(2) + ")";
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

      // Soft contact shadow right under the snow pillow for crisp 3D volume
      ctx.fillStyle = "rgba(2, 16, 36, 0.42)";
      ctx.beginPath();
      ctx.moveTo(ptsTop[0].x, ptsTop[0].y + 2.4);
      for (var a = 1; a < ptsTop.length; a++) ctx.lineTo(ptsTop[a].x, ptsTop[a].y + 2.4);
      for (var b = ptsBot.length - 1; b >= 0; b--) ctx.lineTo(ptsBot[b].x, ptsBot[b].y + 3.2);
      ctx.closePath();
      ctx.fill();

      var sGrad = ctx.createLinearGradient(0, minY - 1, 0, maxY + 2);
      sGrad.addColorStop(0, "rgba(255, 255, 255, 0.99)");
      sGrad.addColorStop(0.46, "rgba(241, 248, 255, 0.96)");
      sGrad.addColorStop(0.82, "rgba(176, 222, 253, 0.9)");
      sGrad.addColorStop(1, "rgba(104, 178, 246, 0.78)");
      ctx.fillStyle = sGrad;

      ctx.beginPath();
      ctx.moveTo(ptsTop[0].x, ptsTop[0].y);
      for (var t2 = 1; t2 < ptsTop.length; t2++) ctx.lineTo(ptsTop[t2].x, ptsTop[t2].y);
      for (var b2 = ptsBot.length - 1; b2 >= 0; b2--) ctx.lineTo(ptsBot[b2].x, ptsBot[b2].y);
      ctx.closePath();
      ctx.fill();
      applySnowGrainOverlay(ctx, grainAlpha || 0.76);

      // Luminous rim highlight along the top edge of the pillow
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(ptsTop[0].x, ptsTop[0].y + 0.4);
      for (var t3 = 1; t3 < ptsTop.length; t3++) ctx.lineTo(ptsTop[t3].x, ptsTop[t3].y + 0.4);
      ctx.stroke();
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

      // Woody twig skeleton with subtle shadow underside
      ctx.strokeStyle = toneBand === 0 ? "rgba(18, 10, 4, 0.88)" : "rgba(46, 28, 15, 0.82)";
      ctx.lineWidth = Math.max(0.9, needleLen * 0.16);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(mx, my, x2, y2);
      ctx.stroke();

      var stepPx = Math.max(2.3, needleLen * 0.3);
      var steps = Math.max(7, Math.min(38, Math.floor(len / stepPx)));
      var baseCol = toneBand === 0 ? "#01130c" : toneBand === 1 ? "#032418" : "#063626";
      var midCol = toneBand === 0 ? "#052a1d" : toneBand === 1 ? "#0b5438" : "#167652";
      var tipCol = toneBand === 0 ? "#0a4731" : toneBand === 1 ? "#1c8759" : "#38b37c";

      for (var i = 0; i <= steps; i++) {
        var u = i / steps;
        var omu = 1 - u;
        var px = omu * omu * x1 + 2 * omu * u * mx + u * u * x2;
        var py = omu * omu * y1 + 2 * omu * u * my + u * u * y2;
        var tx = 2 * omu * (mx - x1) + 2 * u * (x2 - mx);
        var ty = 2 * omu * (my - y1) + 2 * u * (y2 - my);
        var tang = Math.atan2(ty, tx);
        var taper = 1 - u * 0.4;

        for (var side = -1; side <= 1; side += 2) {
          var spread = side * (0.4 + (1 - u * 0.38) * 0.5 + (rng() - 0.5) * 0.34);
          var na = tang + spread;
          var nl = needleLen * taper * (0.72 + rng() * 0.56);
          var ex = px + Math.cos(na) * nl;
          var ey = py + Math.sin(na) * nl + nl * 0.12;
          var cx = px + Math.cos(tang + spread * 0.56) * nl * 0.54;
          var cy = py + Math.sin(tang + spread * 0.56) * nl * 0.54;

          var roll = rng();
          ctx.strokeStyle = roll < 0.28 ? baseCol : roll < 0.7 ? midCol : tipCol;
          ctx.lineWidth = (toneBand === 0 ? 1.38 : 1.08) * (0.72 + taper * 0.36);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();

          if (toneBand >= 1 && (side < 0 || u > 0.62) && rng() < snowAmt * 0.5) {
            ctx.strokeStyle = "rgba(238, 249, 255, " + (0.48 + rng() * 0.42).toFixed(2) + ")";
            ctx.lineWidth = 0.76;
            ctx.beginPath();
            ctx.moveTo(px + (ex - px) * 0.6, py + (ey - py) * 0.6);
            ctx.lineTo(ex, ey);
            ctx.stroke();
          }
        }
      }

      var endAng = Math.atan2(y2 - my, x2 - mx);
      for (var tt = -2; tt <= 2; tt++) {
        var ta = endAng + tt * 0.24 + (rng() - 0.5) * 0.1;
        var tl = needleLen * (0.6 + rng() * 0.36);
        ctx.strokeStyle = rng() < snowAmt * 0.52 ? "rgba(236, 248, 255, 0.88)" : tipCol;
        ctx.lineWidth = 0.92;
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

      var forks = len > 40 ? 2 : len > 18 ? 1 : 0;
      for (var f = 0; f < forks; f++) {
        var fu = 0.28 + (f / Math.max(1, forks)) * 0.46;
        var omf = 1 - fu;
        var fx = omf * omf * x1 + 2 * omf * fu * mx + fu * fu * x2;
        var fy = omf * omf * y1 + 2 * omf * fu * my + fu * fu * y2;
        var side = f % 2 === 0 ? 1 : -1;
        var fAng = ang + side * (0.44 + rng() * 0.26) + 0.14;
        var fLen = len * (0.35 + rng() * 0.18) * (1 - fu * 0.32);
        drawBotanicalNeedleShoot(
          ctx,
          fx,
          fy,
          fx + Math.cos(fAng) * fLen,
          fy + Math.sin(fAng) * fLen,
          needleLen * 0.84,
          rng,
          toneBand,
          snowAmt
        );
      }

      drawBotanicalNeedleShoot(ctx, x1, y1, x2, y2, needleLen, rng, toneBand, snowAmt);

      if (snowAmt > 0.22 && toneBand >= 1) {
        var snowStart = 0.24 + rng() * 0.14;
        var snowEnd = 0.93;
        var topPts = [];
        var botPts = [];
        var sSegs = 8;
        for (var s = 0; s <= sSegs; s++) {
          var su = snowStart + (snowEnd - snowStart) * (s / sSegs);
          var oms = 1 - su;
          var sx = oms * oms * x1 + 2 * oms * su * mx + su * su * x2;
          var sy = oms * oms * y1 + 2 * oms * su * my + su * su * y2;
          var arch = Math.pow(Math.sin((s / sSegs) * Math.PI), 0.7);
          var thick = (1.7 + needleLen * 0.26 * snowAmt) * arch * (0.66 + rng() * 0.56);
          var jag = (rng() - 0.35) * thick * 0.62;
          topPts.push({ x: sx, y: sy - thick * 0.92 });
          botPts.push({ x: sx, y: sy + thick * 0.28 + jag });
        }
        drawOrganicSnowClump(ctx, topPts, botPts, 0.78);

        if (snowPadsOut && len > 22) {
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

    // Unified High-Relief Botanical Spruce Tree (v13.0):
    // Baked as a single cohesive volume with deep tier AO so wind bending NEVER splits into 2 trees!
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
      var topY = height * 0.11;
      var foliageBaseY = height * 0.88;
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

      // 1. Subtle soft ambient aura behind crown
      var aura = ctx.createRadialGradient(cx, topY + treeH * 0.5, 6, cx, topY + treeH * 0.52, width * 0.48);
      if (decorated) {
        aura.addColorStop(0, isEveningScene() ? "rgba(251, 191, 36, 0.24)" : "rgba(251, 191, 36, 0.15)");
        aura.addColorStop(0.55, "rgba(56, 189, 248, 0.08)");
        aura.addColorStop(1, "rgba(15, 23, 42, 0)");
      } else {
        aura.addColorStop(0, "rgba(186, 230, 253, 0.2)");
        aura.addColorStop(0.55, "rgba(96, 165, 250, 0.07)");
        aura.addColorStop(1, "rgba(15, 23, 42, 0)");
      }
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      // 2. Textured woody trunk
      var trunkTopY = foliageBaseY - height * 0.07;
      var trunkW = Math.max(9, width * 0.082);
      var trGrad = ctx.createLinearGradient(cx - trunkW * 0.7, 0, cx + trunkW * 0.7, 0);
      trGrad.addColorStop(0, "#140b06");
      trGrad.addColorStop(0.32, "#3c2314");
      trGrad.addColorStop(0.54, "#593520");
      trGrad.addColorStop(0.84, "#24140b");
      trGrad.addColorStop(1, "#0d0704");
      ctx.fillStyle = trGrad;
      ctx.beginPath();
      ctx.moveTo(cx - trunkW * 0.42, trunkTopY);
      ctx.lineTo(cx + trunkW * 0.42, trunkTopY);
      ctx.quadraticCurveTo(cx + trunkW * 0.54, groundY - 6, cx + trunkW * 0.76, groundY + 2);
      ctx.lineTo(cx - trunkW * 0.76, groundY + 2);
      ctx.quadraticCurveTo(cx - trunkW * 0.54, groundY - 6, cx - trunkW * 0.42, trunkTopY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(10, 5, 2, 0.62)";
      ctx.lineWidth = 1.0;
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
        applySnowGrainOverlay(ctx, 0.62);
        drawSoftEllipseGlow(ctx, cx, groundY - moundH * 0.22, maxHalfW * 0.46, moundH * 0.26, "12,32,68", 0.3, 0);
      }

      // 3. Multi-pass high-relief tiers (back-to-front per tier so upper tiers cast real AO onto lower tiers!)
      var tiers = 11;
      for (var t = tiers - 1; t >= 0; t--) {
        var frac = t / (tiers - 1);
        var yBase = topY + treeH * (0.08 + frac * 0.92);
        var tierH = treeH * (0.12 + frac * 0.052);
        var halfW = maxHalfW * (0.13 + Math.pow(frac, 0.88) * 0.87);

        // Deep forest interior volume core
        var coreG = ctx.createRadialGradient(cx, yBase - tierH * 0.45, 2, cx, yBase, halfW * 0.98);
        coreG.addColorStop(0, "#042017");
        coreG.addColorStop(0.56, "#01110b");
        coreG.addColorStop(1, "rgba(1, 10, 7, 0)");
        ctx.fillStyle = coreG;
        ctx.beginPath();
        ctx.moveTo(cx, yBase - tierH * 1.14);
        ctx.quadraticCurveTo(cx + halfW * 0.58, yBase - tierH * 0.32, cx + halfW * 0.9, yBase + 4);
        ctx.quadraticCurveTo(cx, yBase + 14, cx - halfW * 0.9, yBase + 4);
        ctx.quadraticCurveTo(cx - halfW * 0.58, yBase - tierH * 0.32, cx, yBase - tierH * 1.14);
        ctx.fill();

        // Deep wrap-around garland tucked inside the dark foliage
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

        // Compute boughs for this tier
        var boughs = 4 + Math.floor(frac * 6);
        var tierNeedle = baseNeedle * (0.68 + frac * 0.44);
        var tierBoughs = [];
        for (var br = 0; br < boughs; br++) {
          var u = boughs === 1 ? 0.5 : br / (boughs - 1);
          var sgn = (u - 0.5) * 2;
          var asym = (rng() - 0.5) * 0.16;
          var ox = cx + sgn * halfW * 0.12;
          var oy = yBase - tierH * (0.68 - Math.abs(sgn) * 0.22);
          var ex = cx + sgn * halfW * (0.94 + asym + rng() * 0.14);
          var ey = yBase + (1 - Math.abs(sgn) * 0.45) * 7 + (rng() - 0.5) * 5;
          var snowAmt = 0.52 + rng() * 0.38;
          tierBoughs.push({ ox: ox, oy: oy, ex: ex, ey: ey, sgn: sgn, snowAmt: snowAmt, idx: br });
          if (t >= 1 && (br === 0 || br === boughs - 1 || br % 2 === 1)) {
            boughTips.push({ x: ex, y: ey, frac: frac });
          }
        }

        // Pass A: Deep dark shadow under-boughs
        for (var bA = 0; bA < tierBoughs.length; bA++) {
          var ba = tierBoughs[bA];
          drawBotanicalSpruceBough(ctx, ba.ox, ba.oy + 2.5, ba.ex, ba.ey + 2.5, tierNeedle * 0.96, rng, 0, ba.snowAmt * 0.25, null);
        }

        // Soft Ambient Occlusion separating shadow boughs from mid/front sunlit boughs
        drawSoftEllipseGlow(ctx, cx, yBase - tierH * 0.1, halfW * 0.78, tierH * 0.42, "1,11,8", 0.44, 0);

        // Pass B: Rich emerald mid-crown boughs + snow pillows
        for (var bB = 0; bB < tierBoughs.length; bB++) {
          var bb1 = tierBoughs[bB];
          if (bb1.idx % 2 === 0 || Math.abs(bb1.sgn) > 0.58) {
            drawBotanicalSpruceBough(ctx, bb1.ox, bb1.oy, bb1.ex * 0.97 + cx * 0.03, bb1.ey, tierNeedle * 0.94, rng, 1, bb1.snowAmt * 0.78, decorated ? rawSnowPads : null);
          }
        }

        // Pass C: Draped golden beads resting across mid-crown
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
            drawBotanicalSpruceBough(ctx, bc2.ox, bc2.oy - 1.2, bc2.ex, bc2.ey - 1.0, tierNeedle * 0.9, rng, 2, bc2.snowAmt, decorated ? rawSnowPads : null);
          }
        }

        // Pass E: Shimmering metallic tinsel & ornaments on foreground boughs
        if (decorated && t >= 2 && t <= tiers - 2 && width >= 150) {
          var tx1 = cx - halfW * 0.68;
          var ty1 = yBase - tierH * 0.14;
          var tx2 = cx + halfW * 0.7;
          var ty2 = yBase - tierH * 0.42;
          var tcx = (tx1 + tx2) * 0.5;
          var tcy = Math.max(ty1, ty2) + 11 + frac * 6;
          var tGrad = ctx.createLinearGradient(tx1, ty1, tx2, ty2);
          tGrad.addColorStop(0, "rgba(224, 242, 254, 0.34)");
          tGrad.addColorStop(0.35, "rgba(254, 240, 138, 0.8)");
          tGrad.addColorStop(0.65, "rgba(255, 255, 255, 0.88)");
          tGrad.addColorStop(1, "rgba(253, 224, 71, 0.4)");
          ctx.save();
          ctx.strokeStyle = tGrad;
          ctx.lineWidth = 1.15;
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
            ctx.strokeStyle = tf % 2 === 0 ? "rgba(254, 249, 195, 0.64)" : "rgba(224, 242, 254, 0.6)";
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

      // Bind snow pillows to nearest front/mid garland lights for warm bounce reflections
      var snowPads = [];
      if (decorated && rawSnowPads.length > 0 && lights.length > 0) {
        var maxDist2 = (width * 0.28) * (width * 0.28);
        for (var spIdx = 0; spIdx < rawSnowPads.length && snowPads.length < 16; spIdx++) {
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

      drawBotanicalNeedleShoot(ctx, cx, topY + treeH * 0.14, cx, topY + 2, baseNeedle * 0.72, rng, 2, 0.56);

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

      var starPos = { x: cx, y: topY - 2 };
      if (decorated) {
        var sr = Math.max(9, Math.min(17, width * 0.068));
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        stampGlowSprite(ctx, "gold", cx, starPos.y, sr * 2.1, 0.72);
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
        boughTips: boughTips,
        star: decorated ? starPos : null
      };
    }

    function paintTreeStatic(ctx, tree, offsetX, offsetY, alphaMul) {
      if (!tree) return;
      ctx.save();
      ctx.globalAlpha = alphaMul;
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
      var windAmp = (wData.ready ? Math.min(2.2, 0.75 + wData.wind * 0.1) : 1) + sq * 0.85;
      var echoRipple = hasEcho ? Math.sin(eWave * Math.PI * 2.5) * 0.012 : 0;

      // Single unified elastic wind shear pinned at groundY — zero double-tree ghosting!
      var shear = doSway
        ? (Math.sin(t * 1.15 + offsetX * 0.01) * 0.011 + Math.sin(t * 2.05 + offsetX * 0.018) * 0.0035) * windAmp + imp * 0.022 + echoRipple
        : 0;
      var pivX = offsetX + tree.cx;
      var pivY = offsetY + tree.groundY;

      ctx.save();
      if (shear !== 0) {
        ctx.translate(pivX, pivY);
        ctx.transform(1, 0, -shear, 1, 0, 0);
        ctx.translate(-pivX, -pivY);
      }

      // 1. Unified high-relief tree body
      ctx.globalAlpha = alphaMul;
      ctx.drawImage(tree.body, offsetX, offsetY, tree.w, tree.h);

      // 2. Warm inner foliage glows + dynamic color bounce on snowy bough pads
      ctx.globalCompositeOperation = "lighter";
      if (tree.innerGlows && tree.innerGlows.length > 0) {
        var innerBase = (isEveningScene() ? 0.22 : 0.12) + sBoost * 0.16;
        for (var ig = 0; ig < tree.innerGlows.length; ig++) {
          var g = tree.innerGlows[ig];
          var gEcho = hasEcho ? Math.max(0, 1 - Math.abs(g.frac - eWave) / 0.24) * 0.22 : 0;
          var gPulse = 0.78 + 0.22 * Math.sin(t * 1.4 + g.phase);
          stampGlowSprite(ctx, g.tone, offsetX + g.x, offsetY + g.y, g.r * (1 + gEcho * 0.35), alphaMul * (innerBase + gEcho) * gPulse);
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
          stampGlowSprite(ctx, pl.tone, offsetX + pad.x, offsetY + pad.y, pad.r * (0.9 + (padPulse + pEcho) * 0.42), alphaMul * (padBase + pEcho * 0.18) * padPulse);
        }
      }

      // 3. Tinsel micro-sparkles
      if (doSway && tree.tinselTwinkles && tree.tinselTwinkles.length > 0) {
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

      // 4. Deep-tucked & foreground garland bulbs
      for (var i = 0; i < tree.lights.length; i++) {
        var l = tree.lights[i];
        var lEcho = hasEcho ? Math.max(0, 1 - Math.abs(l.frac - eWave) / 0.2) * 0.72 : 0;
        var pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * l.speed + l.phase), 2);
        var lit = Math.min(1.35, pulse + sBoost * 0.45 + lEcho);
        var lx = offsetX + l.x;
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

      // 5. Crown star glow & rays
      if (tree.star) {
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

      // 6. Rigid hanging pendulum ornaments anchored to exact sheared bough points (no skewing!)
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
            var targetAng = Math.sin(t * orn.speed + orn.phase) * (0.06 + sq * 0.05) + imp * 0.14 - shear * 1.8;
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

          var anchorX = offsetX + orn.x + (tree.groundY - orn.y) * shear;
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
