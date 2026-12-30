(function (g) {
  g.SC = g.SC || {};

  function loadImages() {
    var ids = ['player', 'dragon', 'orange', 'whale'];
    var imgs = {};
    function loadOne(key, src) {
      var img = new Image();
      img._loaded = false;
      img._failed = false;
      img.onload = function () { img._loaded = true; };
      img.onerror = function () { img._failed = true; };
      img.src = src;
      imgs[key] = img;
    }
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      loadOne(id + '_head', 'assets/' + id + '_head.png');
      loadOne(id + '_head_play', 'assets/' + id + '_head_play.png');
      loadOne(id + '_feet', 'assets/' + id + '_feet.png');
      loadOne(id + '_full', 'assets/' + id + '_full.png');
    }
    loadOne('pig', 'assets/pig.png');
    return imgs;
  }

  function getSnakePoints(snake) {
    var cell = g.SC.CONFIG.CELL;
    var p = snake.stepProgress;
    var n = snake.cells.length;
    if (n === 0) return [];
    if (n === 1) {
      var c0 = snake.cells[0];
      var pc0 = snake.prevCells[0] || c0;
      return [{
        x: (pc0.x + (c0.x - pc0.x) * p + 0.5) * cell,
        y: (pc0.y + (c0.y - pc0.y) * p + 0.5) * cell
      }];
    }

    var pts = [];
    function pushUnique(x, y) {
      if (pts.length > 0) {
        var last = pts[pts.length - 1];
        if (Math.hypot(x - last.x, y - last.y) < 0.25) return;
      }
      pts.push({ x: x, y: y });
    }

    // 1. Interpolated head
    var h = snake.cells[0];
    var ph = snake.prevCells[0] || h;
    pushUnique(
      (ph.x + (h.x - ph.x) * p + 0.5) * cell,
      (ph.y + (h.y - ph.y) * p + 0.5) * cell
    );

    // 2. Exact grid corners along body so turns NEVER cut diagonally across corners
    for (var i = 0; i < n - 1; i++) {
      var gc = snake.prevCells[i] || snake.cells[i];
      pushUnique((gc.x + 0.5) * cell, (gc.y + 0.5) * cell);
    }

    // 3. Interpolated tail
    var tCell = snake.cells[n - 1];
    var ptCell = snake.prevCells[n - 1] || tCell;
    pushUnique(
      (ptCell.x + (tCell.x - ptCell.x) * p + 0.5) * cell,
      (ptCell.y + (tCell.y - ptCell.y) * p + 0.5) * cell
    );

    return pts;
  }

  function getMeta(type) {
    var all = g.SC_ASSET_META || {};
    return all[type] || null;
  }

  function getColors(snake) {
    var meta = getMeta(snake.type);
    if (meta && meta.colors) return meta.colors;
    return snake.fallbackColors;
  }

  function drawArena(ctx, cfg, t, theme) {
    ctx.clearRect(0, 0, cfg.WIDTH, cfg.HEIGHT);

    var isLight = theme === 'light';
    // Translucent frosted board so full-bleed sky/cosmos shines through
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.24)' : 'rgba(16, 15, 34, 0.58)';
    ctx.fillRect(0, 0, cfg.WIDTH, cfg.HEIGHT);

    var cell = cfg.CELL;
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.035)';
    for (var y = 0; y < cfg.ROWS; y++) {
      for (var x = 0; x < cfg.COLS; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    }

    ctx.strokeStyle = isLight ? 'rgba(80, 90, 140, 0.10)' : 'rgba(180, 160, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = 1; gx < cfg.COLS; gx++) {
      ctx.moveTo(gx * cell + 0.5, 0);
      ctx.lineTo(gx * cell + 0.5, cfg.HEIGHT);
    }
    for (var gy = 1; gy < cfg.ROWS; gy++) {
      ctx.moveTo(0, gy * cell + 0.5);
      ctx.lineTo(cfg.WIDTH, gy * cell + 0.5);
    }
    ctx.stroke();

    var pulse = 0.55 + 0.2 * Math.sin(t * 2.5);
    ctx.strokeStyle = isLight
      ? 'rgba(255, 255, 255, ' + (0.65 + 0.2 * Math.sin(t * 2.5)).toFixed(2) + ')'
      : 'rgba(200, 170, 255, ' + pulse.toFixed(2) + ')';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, cfg.WIDTH - 3, cfg.HEIGHT - 3);
  }

  function drawBricks(ctx, game, cfg, t) {
    var cell = cfg.CELL;
    for (var i = 0; i < game.bricks.length; i++) {
      var bg = game.bricks[i];
      var age = game.elapsed - bg.bornAt;

      for (var j = 0; j < bg.cells.length; j++) {
        var c = bg.cells[j];
        var px = c.x * cell;
        var py = c.y * cell;

        if (bg.state === 'warning') {
          var flash = 0.35 + 0.45 * Math.abs(Math.sin(t * 11));
          ctx.fillStyle = 'rgba(255, 168, 60, ' + (flash * 0.45).toFixed(2) + ')';
          ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
          ctx.strokeStyle = 'rgba(255, 196, 80, ' + flash.toFixed(2) + ')';
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 2.5, py + 2.5, cell - 5, cell - 5);
          ctx.fillStyle = 'rgba(255, 230, 150, ' + flash.toFixed(2) + ')';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', px + cell * 0.5, py + cell * 0.52);
        } else {
          var remain = (bg.warnTime + bg.activeTime) - age;
          var alpha = remain < 2.5 ? (0.45 + 0.55 * Math.abs(Math.sin(t * 14))) : 1.0;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = '#4e3c6b';
          ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
          ctx.fillStyle = '#7c5fa8';
          ctx.fillRect(px + 2.5, py + 2.5, cell - 5, cell * 0.42);
          ctx.fillStyle = '#36274f';
          ctx.fillRect(px + 2.5, py + cell * 0.55, cell - 5, cell * 0.34);
          ctx.strokeStyle = '#251938';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
          ctx.beginPath();
          ctx.moveTo(px + 1.5, py + cell * 0.5);
          ctx.lineTo(px + cell - 1.5, py + cell * 0.5);
          ctx.moveTo(px + cell * 0.5, py + 1.5);
          ctx.lineTo(px + cell * 0.5, py + cell * 0.5);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fillRect(px + 3, py + 3, cell - 6, 2.5);
          ctx.restore();
        }
      }
    }
  }

  function drawPendingSpawns(ctx, game, cfg, t) {
    if (!game.pendingSpawns || game.pendingSpawns.length === 0) return;
    var cell = cfg.CELL;
    for (var i = 0; i < game.pendingSpawns.length; i++) {
      var ps = game.pendingSpawns[i];
      var flash = 0.35 + 0.55 * Math.abs(Math.sin(t * 10 + i));
      ctx.save();
      for (var j = 0; j < ps.cells.length; j++) {
        var c = ps.cells[j];
        var px = c.x * cell;
        var py = c.y * cell;
        ctx.globalAlpha = flash * 0.32;
        ctx.fillStyle = ps.accent || '#ff6b81';
        ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
        ctx.globalAlpha = flash;
        ctx.strokeStyle = ps.accent || '#ff6b81';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + 2, cell - 4, cell - 4);
        if (j === 0) {
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', px + cell * 0.5, py + cell * 0.53);
        }
      }
      ctx.restore();
    }
  }

  function drawPigs(ctx, game, imgs, cfg, t) {
    var cell = cfg.CELL;
    var pigImg = imgs.pig;
    var hasImg = pigImg && pigImg._loaded && !pigImg._failed;

    for (var i = 0; i < game.pigs.length; i++) {
      var p = game.pigs[i];
      var age = game.elapsed - p.bornAt;
      var pop = Math.min(1, age * 4.5);
      var popScale = pop < 1 ? (1 + Math.sin(pop * Math.PI) * 0.25) * pop : 1;

      var baseSize = p.kind === 'debris' ? cell * 0.72 : p.kind === 'golden' ? cell * 1.24 : cell * 1.04;
      var bounce = Math.abs(Math.sin(t * 4.8 + p.phase)) * 2.8;
      var squish = 1 + Math.sin(t * 9.6 + p.phase) * 0.06;
      var sway = Math.sin(t * 3.6 + p.phase) * (5 * Math.PI / 180);

      var cx = (p.fx + 0.5) * cell;
      var cy = (p.fy + 0.55) * cell - bounce;

      ctx.save();
      ctx.translate(cx, cy);

      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.ellipse(0, bounce + baseSize * 0.34, baseSize * 0.34, baseSize * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();

      if (p.kind === 'golden') {
        var rGlow = baseSize * (0.72 + 0.1 * Math.sin(t * 7));
        var gGrad = ctx.createRadialGradient(0, 0, 3, 0, 0, rGlow);
        gGrad.addColorStop(0, 'rgba(255, 224, 75, 0.78)');
        gGrad.addColorStop(1, 'rgba(255, 210, 0, 0)');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(0, 0, rGlow, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.rotate(sway);
      ctx.scale(popScale * squish, popScale / squish);

      if (hasImg) {
        if (p.kind === 'golden') {
          ctx.filter = 'sepia(1) saturate(3) brightness(1.1)';
        }
        var aspect = pigImg.naturalWidth / Math.max(1, pigImg.naturalHeight);
        var dw = baseSize * (aspect >= 1 ? 1.12 : aspect * 1.12);
        var dh = dw / Math.max(0.2, aspect);
        ctx.drawImage(pigImg, -dw / 2, -dh / 2, dw, dh);
        if (p.kind === 'golden') {
          ctx.filter = 'none';
        }
      } else {
        ctx.fillStyle = p.kind === 'golden' ? '#ffd54f' : '#ffccd5';
        ctx.beginPath();
        ctx.arc(0, 0, baseSize * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff8fab';
        ctx.beginPath();
        ctx.ellipse(0, 2, baseSize * 0.16, baseSize * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Speech bubble: "㊗️" or pig voice line
      if (p.kind === 'normal' && p.bubbleShow > 0) {
        var bText = p.bubbleText || '㊗️';
        var isEmojiOnly = bText === '㊗️';
        var bAlpha = Math.min(1, p.bubbleShow * 2.5);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, bAlpha));
        ctx.font = isEmojiOnly
          ? '13px "Apple Color Emoji", "Segoe UI Emoji", "Microsoft YaHei", sans-serif'
          : 'bold 11px "Microsoft YaHei", sans-serif';
        var bw = isEmojiOnly ? 26 : Math.ceil(ctx.measureText(bText).width + 14);
        var bh = 21;
        var bx = Math.max(bw / 2 + 4, Math.min(cfg.WIDTH - bw / 2 - 4, cx));
        var by = Math.max(bh + 4, cy - baseSize * 0.72);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.strokeStyle = 'rgba(60, 45, 90, 0.3)';
        ctx.lineWidth = 1.2;
        roundRect(ctx, bx - bw / 2, by - bh + 2, bw, bh, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2d2246';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bText, bx, by - bh / 2 + 2.5);
        ctx.restore();
      }
    }
  }

  function drawPowerups(ctx, game, cfg, t) {
    var cell = cfg.CELL;
    for (var i = 0; i < game.powerups.length; i++) {
      var pu = game.powerups[i];
      var bob = Math.sin(t * 5 + pu.phase) * 3.0;
      var cx = (pu.x + 0.5) * cell;
      var cy = (pu.y + 0.5) * cell + bob;

      var color = pu.type === 'speed' ? '#ffe066' : pu.type === 'shield' ? '#56e0ff' : '#ff7eb6';
      var icon = pu.type === 'speed' ? '⚡' : pu.type === 'shield' ? '🛡' : '🧲';

      ctx.save();
      ctx.translate(cx, cy);

      var r = cell * (0.48 + 0.06 * Math.sin(t * 6 + pu.phase));
      ctx.fillStyle = 'rgba(20, 18, 38, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(icon, 0, 1);

      ctx.restore();
    }
  }

  function drawSpikes(ctx, game, cfg, t) {
    var cell = cfg.CELL;
    for (var i = 0; i < game.spikes.length; i++) {
      var sb = game.spikes[i];
      if (!sb.alive) continue;
      var p = sb.moveAccum;
      var ix = sb.prevX + (sb.x - sb.prevX) * p;
      var iy = sb.prevY + (sb.y - sb.prevY) * p;
      var cx = (ix + 0.5) * cell;
      var cy = (iy + 0.5) * cell;

      ctx.save();
      ctx.translate(cx, cy);

      var glow = ctx.createRadialGradient(0, 0, 3, 0, 0, cell * 0.78);
      glow.addColorStop(0, 'rgba(255, 68, 92, 0.55)');
      glow.addColorStop(1, 'rgba(255, 68, 92, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.78, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(sb.angle);

      var spikes = 8;
      var outerR = cell * 0.52;
      var innerR = cell * 0.30;
      ctx.fillStyle = '#ff4d6d';
      ctx.strokeStyle = '#2b0f1b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (var k = 0; k < spikes * 2; k++) {
        var rad = (k % 2 === 0) ? outerR : innerR;
        var a = (k * Math.PI) / spikes;
        var sx = Math.cos(a) * rad;
        var sy = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#3c1f30';
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.24, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffccd5';
      ctx.beginPath();
      ctx.arc(-2.5, -2.5, 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function pointAlongPath(pts, frac) {
    if (pts.length === 0) return { x: 0, y: 0 };
    if (pts.length === 1) return pts[0];
    var idxF = frac * (pts.length - 1);
    var i0 = Math.floor(idxF);
    var i1 = Math.min(pts.length - 1, i0 + 1);
    var local = idxF - i0;
    return {
      x: pts[i0].x + (pts[i1].x - pts[i0].x) * local,
      y: pts[i0].y + (pts[i1].y - pts[i0].y) * local
    };
  }

  function drawSnakeBody(ctx, snake, pts, cfg, t) {
    if (pts.length < 2) return;
    var tubeW = cfg.CELL * cfg.TUBE_WIDTH_RATIO;
    var colors = getColors(snake);
    var blink = snake.invincibleTimer > 0 && Math.floor(t * 14) % 2 === 0;

    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    var cornerR = cfg.CELL * 0.48;
    function tracePath() {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 2) {
        ctx.lineTo(pts[1].x, pts[1].y);
      } else {
        for (var i = 1; i < pts.length - 1; i++) {
          var prev = pts[i - 1];
          var curr = pts[i];
          var next = pts[i + 1];
          var d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
          var d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
          var cross = Math.abs((curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x));
          if (d1 > 0.5 && d2 > 0.5 && cross > 0.5) {
            var r = Math.min(cornerR, d1 * 0.49, d2 * 0.49);
            ctx.arcTo(curr.x, curr.y, next.x, next.y, r);
          } else {
            ctx.lineTo(curr.x, curr.y);
          }
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      }
      ctx.stroke();
    }

    if (snake.boosting) {
      ctx.strokeStyle = snake.accent;
      ctx.globalAlpha = blink ? 0.2 : 0.34;
      ctx.lineWidth = tubeW + 8;
      tracePath();
      ctx.globalAlpha = blink ? 0.45 : 1.0;
    }

    ctx.strokeStyle = colors.outline;
    ctx.lineWidth = tubeW;
    tracePath();

    ctx.strokeStyle = colors.stripe;
    ctx.lineWidth = tubeW * 0.84;
    tracePath();

    ctx.strokeStyle = colors.fill;
    ctx.lineWidth = tubeW * 0.56;
    tracePath();

    // Traveling swallow bulges along body (inspired by BV1U4STzrEue)
    if (snake.swallowBulges && snake.swallowBulges.length > 0) {
      for (var bi = 0; bi < snake.swallowBulges.length; bi++) {
        var b = snake.swallowBulges[bi];
        var pos = pointAlongPath(pts, b.t);
        var env = Math.sin(b.t * Math.PI);
        var rad = (tubeW * 0.5) * (1 + (b.golden ? 0.55 : 0.38) * env);

        ctx.fillStyle = colors.outline;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = colors.stripe;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad * 0.84, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = b.golden ? '#fff3b0' : colors.fill;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawSnakeFeet(ctx, snake, pts, imgs, cfg, t, idx) {
    if (pts.length < 2) return;
    var tail = pts[pts.length - 1];
    var prev = pts[pts.length - 2];
    var dx = prev.x - tail.x;
    var dy = prev.y - tail.y;
    var angle = Math.atan2(dy, dx) + Math.PI / 2;
    var wag = Math.sin(t * 9.5 + idx * 1.7) * (10 * Math.PI / 180);

    var blink = snake.invincibleTimer > 0 && Math.floor(t * 14) % 2 === 0;
    var tubeW = cfg.CELL * cfg.TUBE_WIDTH_RATIO;
    var img = imgs[snake.type + '_feet'];
    var meta = getMeta(snake.type);

    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    ctx.translate(tail.x, tail.y);
    ctx.rotate(angle + wag);

    if (img && img._loaded && !img._failed && meta && meta.feet && meta.feet.tubeW > 0) {
      var scale = (tubeW / meta.feet.tubeW) * 0.92;
      var dw = meta.feet.w * scale;
      var dh = meta.feet.h * scale;
      var ax = meta.feet.tubeCx * scale;
      ctx.drawImage(img, -ax, -tubeW * 0.25, dw, dh);
    } else {
      var colors = getColors(snake);
      ctx.fillStyle = colors.stripe;
      ctx.beginPath();
      ctx.arc(0, 3, tubeW * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSnakeHead(ctx, snake, pts, imgs, cfg, t) {
    if (pts.length === 0) return;
    var head = pts[0];
    var tubeW = cfg.CELL * cfg.TUBE_WIDTH_RATIO;
    var img = imgs[snake.type + '_head_play'] || imgs[snake.type + '_head'];
    var meta = getMeta(snake.type);
    var headMeta = meta && (meta.headPlay || meta.head);
    var blink = snake.invincibleTimer > 0 && Math.floor(t * 14) % 2 === 0;

    // Align cleanly with leading segment / snake.dir
    var angle = Math.atan2(snake.dir.dy, snake.dir.dx) + Math.PI / 2;

    var squish = 1 + Math.sin(snake.eatSquish * Math.PI) * 0.14;
    var headMult = 0.88;

    var hasSprite = img && img._loaded && !img._failed && headMeta && headMeta.tubeW > 0;
    var dw = cfg.CELL * 1.25;
    var dh = cfg.CELL * 1.25;
    var ax = dw * 0.5;
    var drawY = -dh * 0.55;
    if (hasSprite) {
      var scale = (tubeW / headMeta.tubeW) * headMult;
      dw = headMeta.w * scale;
      dh = headMeta.h * scale;
      ax = headMeta.tubeCx * scale;
      // Place feathered neck edge slightly behind pts[0] so face sits directly on pts[0]
      // and blends seamlessly into the smooth rounded body tube with zero gap!
      var neckY = (headMeta.neckY || headMeta.h * 0.86) * scale;
      drawY = -neckY + cfg.CELL * 0.30;
    }

    var auraCy = drawY + dh * 0.45;
    var auraR = Math.max(dw * 0.52, cfg.CELL * 0.78);

    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    ctx.translate(head.x, head.y);
    ctx.rotate(angle);

    if (snake.buffs.magnet > 0) {
      ctx.strokeStyle = 'rgba(255, 126, 182, ' + (0.45 + 0.25 * Math.sin(t * 10)).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, auraCy, auraR * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.save();
    ctx.scale(squish, 1 / squish);

    if (hasSprite) {
      ctx.drawImage(img, -ax, drawY, dw, dh);
    } else {
      var colors = getColors(snake);
      ctx.fillStyle = colors.stripe;
      ctx.strokeStyle = colors.outline;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -3, tubeW * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-4, -5, 2.8, 0, Math.PI * 2);
      ctx.arc(4, -5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    if (snake.buffs.shield > 0) {
      ctx.fillStyle = 'rgba(86, 224, 255, 0.16)';
      ctx.strokeStyle = 'rgba(130, 240, 255, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, auraCy, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawParticlesAndTexts(ctx, game) {
    for (var i = 0; i < game.particles.length; i++) {
      var pt = game.particles[i];
      var a = Math.max(0, 1 - pt.age / pt.life);
      ctx.save();
      ctx.globalAlpha = a;
      if (pt.shape === 'zzz') {
        ctx.fillStyle = pt.color;
        ctx.font = 'bold ' + Math.round(pt.size * (0.8 + 0.4 * (1 - a))) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Zzz', pt.x, pt.y);
      } else if (pt.shape === 'star') {
        ctx.fillStyle = pt.color;
        ctx.translate(pt.x, pt.y);
        ctx.beginPath();
        var r = pt.size;
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.32, -r * 0.32);
        ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.32, r * 0.32);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.32, r * 0.32);
        ctx.lineTo(-r, 0);
        ctx.lineTo(-r * 0.32, -r * 0.32);
        ctx.closePath();
        ctx.fill();
      } else if (pt.shape === 'shard') {
        ctx.fillStyle = pt.color;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.age * 8);
        ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size);
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (var j = 0; j < game.floatingTexts.length; j++) {
      var ft = game.floatingTexts[j];
      var fa = Math.max(0, 1 - ft.age / ft.duration);
      ctx.save();
      ctx.globalAlpha = fa;
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(20, 14, 34, 0.9)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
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

  function renderGame(ctx, game, imgs, nowSec, theme) {
    var cfg = g.SC.CONFIG;
    drawArena(ctx, cfg, nowSec, theme);
    drawBricks(ctx, game, cfg, nowSec);
    drawPendingSpawns(ctx, game, cfg, nowSec);
    drawPigs(ctx, game, imgs, cfg, nowSec);
    drawPowerups(ctx, game, cfg, nowSec);
    drawSpikes(ctx, game, cfg, nowSec);

    var snakePts = [];
    for (var i = 0; i < game.snakes.length; i++) {
      var s = game.snakes[i];
      snakePts.push(s.alive ? getSnakePoints(s) : null);
    }

    for (var b = 0; b < game.snakes.length; b++) {
      if (snakePts[b]) drawSnakeBody(ctx, game.snakes[b], snakePts[b], cfg, nowSec);
    }
    for (var f = 0; f < game.snakes.length; f++) {
      if (snakePts[f]) drawSnakeFeet(ctx, game.snakes[f], snakePts[f], imgs, cfg, nowSec, f);
    }
    for (var h = 0; h < game.snakes.length; h++) {
      if (snakePts[h]) drawSnakeHead(ctx, game.snakes[h], snakePts[h], imgs, cfg, nowSec);
    }

    // Upright comic speech bubbles above snake heads (e.g. "极其好吃喵")
    for (var sp = 0; sp < game.snakes.length; sp++) {
      var sn = game.snakes[sp];
      if (!snakePts[sp] || !sn.speechText || sn.speechTimer <= 0) continue;
      var sh = snakePts[sp][0];
      var sAlpha = Math.min(1, sn.speechTimer * 3);
      ctx.save();
      ctx.globalAlpha = sAlpha;
      ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
      var tw = ctx.measureText(sn.speechText).width + 16;
      var bh = 24;
      var bx = Math.max(tw / 2 + 6, Math.min(cfg.WIDTH - tw / 2 - 6, sh.x));
      var by = Math.max(bh + 8, sh.y - cfg.CELL * 1.05);
      ctx.fillStyle = '#fff9e6';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      roundRect(ctx, bx - tw / 2, by - bh, tw, bh, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sn.speechText, bx, by - bh / 2);
      ctx.restore();
    }

    drawParticlesAndTexts(ctx, game);
  }

  g.SC.render = {
    loadImages: loadImages,
    renderGame: renderGame
  };
})(typeof window !== 'undefined' ? window : globalThis);
