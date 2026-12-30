(function (g) {
  g.SC = g.SC || {};

  var rafId = null;
  var running = false;
  var finishCb = null;

  var CAMEOS = [
    { side: -1, charKey: 'pig',    imgKey: 'pig',         frac: 0.08 },
    { side: 1,  charKey: 'dragon', imgKey: 'dragon_head', frac: 0.30 },
    { side: -1, charKey: 'orange', imgKey: 'orange_head', frac: 0.52 },
    { side: 1,  charKey: 'whale',  imgKey: 'whale_head',  frac: 0.74 }
  ];

  function lerpColor(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t)
    ];
  }

  function rgbStr(c) {
    return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function playStretchCutscene(opts) {
    var overlay = document.getElementById('cutscene-overlay');
    var canvas = document.getElementById('cutscene-canvas');
    if (!overlay || !canvas) {
      if (opts && opts.onFinish) opts.onFinish();
      return;
    }

    stop(false);
    running = true;
    finishCb = opts.onFinish || function () {};

    var imgs = opts.imgs || {};
    var finalScore = opts.score || 0;
    var maxLen = opts.maxLength || 4;
    var stageName = opts.stageName || '悠闲觅食';
    var stageIdx = opts.stageIdx || 0;

    // Slower, relaxed ascent so passing characters are clearly readable;
    // stays at the top until the player manually exits (ESC / top-right button / click after arrival).
    var ascentDuration = Math.min(8.5, 6.8 + stageIdx * 0.25);
    var startTime = performance.now();
    var ctx = canvas.getContext('2d');

    overlay.classList.remove('hidden');

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = overlay.clientWidth || window.innerWidth;
      var h = overlay.clientHeight || window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: w, h: h };
    }

    var size = resize();

    var clouds = [];
    for (var ci = 0; ci < 14; ci++) {
      clouds.push({
        x: ((ci * 0.27 + 0.08) % 0.92),
        yOffset: ci * 130,
        rx: 75 + (ci % 4) * 34,
        ry: 26 + (ci % 3) * 11
      });
    }
    var stars = [];
    for (var si = 0; si < 65; si++) {
      stars.push({
        x: ((si * 0.371 + 0.05) % 0.96),
        yOffset: si * 64,
        r: 1 + (si % 3) * 0.9,
        phase: si * 0.7
      });
    }

    var meta = (g.SC_ASSET_META && g.SC_ASSET_META.player) || null;
    var colors = (meta && meta.colors) || { outline: '#3b2c59', stripe: '#765eaa', fill: '#fef3f1' };

    function drawFrame(now) {
      if (!running) return;
      var elapsed = (now - startTime) / 1000;
      var p = Math.min(1, elapsed / ascentDuration);
      var arrived = p >= 1;
      var ease = 1 - Math.pow(1 - p, 2.0);

      var w = size.w;
      var h = size.h;
      var scrollPx = ease * (2200 + stageIdx * 450) + (arrived ? (elapsed - ascentDuration) * 18 : 0);

      // 1. Sky-to-cosmos gradient shifting as we ascend
      var topCol, botCol;
      if (ease < 0.45) {
        var t1 = ease / 0.45;
        topCol = lerpColor([72, 138, 214], [38, 42, 108], t1);
        botCol = lerpColor([164, 214, 245], [108, 72, 146], t1);
      } else {
        var t2 = (ease - 0.45) / 0.55;
        topCol = lerpColor([38, 42, 108], [8, 8, 28], t2);
        botCol = lerpColor([108, 72, 146], [34, 18, 66], t2);
      }
      var grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, rgbStr(topCol));
      grad.addColorStop(1, rgbStr(botCol));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 2. Stars scrolling downward & twinkling
      if (ease > 0.18) {
        var baseStarAlpha = Math.min(0.95, (ease - 0.18) * 1.4);
        for (var i = 0; i < stars.length; i++) {
          var st = stars[i];
          var sy = ((st.yOffset + scrollPx * 0.55) % (h + 80)) - 40;
          var tw = 0.65 + 0.35 * Math.sin(elapsed * 3.5 + st.phase);
          ctx.fillStyle = 'rgba(255, 255, 255, ' + (baseStarAlpha * tw).toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(st.x * w, sy, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Clouds drifting downward (fade out in deep space)
      if (ease < 0.72) {
        var cloudAlpha = Math.max(0, 0.42 * (1 - ease / 0.72));
        ctx.fillStyle = 'rgba(255, 255, 255, ' + cloudAlpha.toFixed(2) + ')';
        for (var c = 0; c < clouds.length; c++) {
          var cl = clouds[c];
          var cy = ((cl.yOffset + scrollPx * 0.95) % (h + 220)) - 110;
          ctx.beginPath();
          ctx.ellipse(cl.x * w, cy, cl.rx, cl.ry, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Vertical comic speed lines (fade down gently when arrived)
      var speedLineAlpha = arrived ? 0.05 : 0.18 * (1 - p * 0.4);
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + speedLineAlpha.toFixed(2) + ')';
      ctx.lineWidth = 2;
      for (var sl = 0; sl < 14; sl++) {
        var sx = ((sl * 0.071 + 0.03) % 1) * w;
        if (Math.abs(sx - w * 0.5) < 110) continue;
        var len = 50 + (sl % 4) * 35;
        var sy0 = ((sl * 193 + scrollPx * 1.6) % (h + len * 2)) - len;
        ctx.beginPath();
        ctx.moveTo(sx, sy0);
        ctx.lineTo(sx, sy0 + len);
        ctx.stroke();
      }

      // 5. Passing cameo NPCs — larger (148px) and slower drift
      for (var k = 0; k < CAMEOS.length; k++) {
        var cm = CAMEOS[k];
        var local = (p - cm.frac) * 1.75;
        if (local < -0.25 || local > 1.25) continue;
        var cmY = local * (h + 240) - 120;
        var cmX = cm.side < 0 ? Math.max(175, w * 0.22) : Math.min(w - 175, w * 0.78);
        var cmImg = imgs[cm.imgKey];

        ctx.save();
        if (cmImg && cmImg._loaded && !cmImg._failed) {
          var ar = cmImg.naturalWidth / Math.max(1, cmImg.naturalHeight);
          var ch = 148;
          var cw = ch * ar;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
          ctx.shadowBlur = 14;
          ctx.drawImage(cmImg, cmX - cw / 2, cmY - ch / 2, cw, ch);
          ctx.shadowBlur = 0;
        }

        // Larger comic speech bubble (score-based persona dialogue)
        var lineText = (g.SC.voices && g.SC.voices.getCutsceneLine(cm.charKey, finalScore)) || '';
        ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
        var tw = ctx.measureText(lineText).width + 26;
        var bh = 36;
        var bx = Math.max(tw / 2 + 12, Math.min(w - tw / 2 - 12, cmX));
        var by = cmY - 96;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#241b3d';
        ctx.lineWidth = 2.5;
        roundRect(ctx, bx - tw / 2, by - bh / 2, tw, bh, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#241b3d';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lineText, bx, by);
        ctx.restore();
      }

      // 6. Center stretching 极其猫 — stretch exact bottom slice of player_head.png so seam is 100% invisible!
      var cx = w * 0.5;
      var wobble = arrived ? 0 : Math.sin(elapsed * 24) * 1.8;
      var headY = h * 0.36 + Math.sin(elapsed * 4.5) * 5;
      var tubeW = 54;

      var headImg = imgs.player_head;
      if (headImg && headImg._loaded && !headImg._failed && meta && meta.head) {
        var sc = tubeW / meta.head.tubeW;
        var dw = meta.head.w * sc;
        var dh = meta.head.h * sc;
        var ax = meta.head.tubeCx * sc;
        var ay = meta.head.anchorY * sc;
        var drawX = cx + wobble - ax;
        var drawY = headY + 40 - ay;
        var headBottomY = drawY + dh;

        // Exact pixel slice from bottom of player_head.png stretched seamlessly to bottom of screen
        var srcH = 8;
        var srcY = Math.max(0, headImg.naturalHeight - srcH - 2);
        ctx.drawImage(
          headImg,
          0, srcY, headImg.naturalWidth, srcH,
          drawX, headBottomY - 4, dw, Math.max(20, h - headBottomY + 24)
        );
        ctx.drawImage(headImg, drawX, drawY, dw, dh);
      } else {
        var tubeTop = headY + 12;
        ctx.fillStyle = colors.outline;
        ctx.fillRect(cx + wobble - tubeW / 2, tubeTop, tubeW, h - tubeTop + 10);
        ctx.fillStyle = colors.stripe;
        ctx.fillRect(cx + wobble - tubeW * 0.42, tubeTop, tubeW * 0.84, h - tubeTop + 10);
        ctx.fillStyle = colors.fill;
        ctx.fillRect(cx + wobble - tubeW * 0.28, tubeTop, tubeW * 0.56, h - tubeTop + 10);
      }

      // 7. Top-center live stretching score & length readout
      var dispScore = Math.round(finalScore * ease);
      var dispLen = Math.round(4 + (maxLen - 4) * ease);

      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText((arrived ? '拉长完成 · ' : '拉长结算中 · ') + stageName, cx, 56);

      ctx.font = '900 44px "Microsoft YaHei", sans-serif';
      ctx.strokeStyle = 'rgba(18, 12, 42, 0.85)';
      ctx.lineWidth = 6;
      var bigText = dispScore + ' 分 · ' + dispLen + ' 节';
      ctx.strokeText(bigText, cx, 108);
      ctx.fillStyle = '#fde047';
      ctx.fillText(bigText, cx, 108);

      // Bottom-center manual exit hint
      var hintAlpha = arrived ? (0.72 + 0.28 * Math.sin(elapsed * 4.5)) : 0.65;
      ctx.globalAlpha = hintAlpha;
      var hintText = arrived ? '按 ESC 或点击右上角按钮查看本局成绩' : '按 ESC 或点击右上角可随时跳过';
      ctx.font = 'bold 15px "Microsoft YaHei", sans-serif';
      var htw = ctx.measureText(hintText).width + 32;
      ctx.fillStyle = 'rgba(20, 22, 52, 0.82)';
      ctx.strokeStyle = arrived ? '#fde047' : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, cx - htw / 2, h - 66, htw, 38, 19);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = arrived ? '#fde047' : '#e9d5ff';
      ctx.textBaseline = 'middle';
      ctx.fillText(hintText, cx, h - 47);
      ctx.restore();

      // Never auto-close: keep looping until player manually exits!
      rafId = requestAnimationFrame(drawFrame);
    }

    rafId = requestAnimationFrame(drawFrame);
  }

  function stop(invokeFinish) {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    var wasRunning = running;
    running = false;
    var overlay = document.getElementById('cutscene-overlay');
    if (overlay) overlay.classList.add('hidden');
    if (invokeFinish && wasRunning && finishCb) {
      var cb = finishCb;
      finishCb = null;
      cb();
    }
  }

  function skip() {
    if (running) stop(true);
  }

  function isRunning() {
    return running;
  }

  g.SC.cutscene = {
    play: playStretchCutscene,
    skip: skip,
    isRunning: isRunning
  };
})(typeof window !== 'undefined' ? window : globalThis);
