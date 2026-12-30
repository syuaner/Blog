(function (g) {
  g.SC = g.SC || {};

  function buildBlockedSet(game, selfSnake) {
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    var blocked = new Set();

    // Active bricks
    for (var i = 0; i < game.bricks.length; i++) {
      var bg = game.bricks[i];
      if (bg.state !== 'active') continue;
      for (var j = 0; j < bg.cells.length; j++) {
        blocked.add(util.keyOf(bg.cells[j].x, bg.cells[j].y));
      }
    }

    // Alive snake bodies
    for (var sIdx = 0; sIdx < game.snakes.length; sIdx++) {
      var s = game.snakes[sIdx];
      if (!s.alive) continue;
      var limit = s.cells.length;
      // Own tail will vacate if not growing
      if (s === selfSnake && s.pendingGrowth === 0 && limit > 1) {
        limit = limit - 1;
      }
      for (var k = 0; k < limit; k++) {
        if (s === selfSnake && k === 0) continue;
        blocked.add(util.keyOf(s.cells[k].x, s.cells[k].y));
      }
    }
    return blocked;
  }

  function floodFillCount(startX, startY, blocked, maxCount, cols, rows) {
    var util = g.SC.util;
    var visited = new Set();
    var qx = [startX];
    var qy = [startY];
    visited.add(util.keyOf(startX, startY));
    var head = 0;

    while (head < qx.length && visited.size < maxCount) {
      var cx = qx[head];
      var cy = qy[head];
      head++;
      for (var d = 0; d < 4; d++) {
        var dir = g.SC.DIRS[d];
        var nx = cx + dir.dx;
        var ny = cy + dir.dy;
        if (!util.inBounds(nx, ny, cols, rows)) continue;
        var key = util.keyOf(nx, ny);
        if (visited.has(key) || blocked.has(key)) continue;
        visited.add(key);
        qx.push(nx);
        qy.push(ny);
        if (visited.size >= maxCount) break;
      }
    }
    return visited.size;
  }

  function bfsDistance(startX, startY, targetX, targetY, blocked, cols, rows, maxVisited) {
    if (startX === targetX && startY === targetY) return 0;
    var util = g.SC.util;
    var visited = new Set();
    var qx = [startX];
    var qy = [startY];
    var qd = [0];
    visited.add(util.keyOf(startX, startY));
    var head = 0;
    var cap = maxVisited || 160;

    while (head < qx.length && visited.size < cap) {
      var cx = qx[head];
      var cy = qy[head];
      var cd = qd[head];
      head++;

      for (var d = 0; d < 4; d++) {
        var dir = g.SC.DIRS[d];
        var nx = cx + dir.dx;
        var ny = cy + dir.dy;
        if (nx === targetX && ny === targetY) return cd + 1;
        if (!util.inBounds(nx, ny, cols, rows)) continue;
        var key = util.keyOf(nx, ny);
        if (visited.has(key) || blocked.has(key)) continue;
        visited.add(key);
        qx.push(nx);
        qy.push(ny);
        qd.push(cd + 1);
      }
    }
    // Fallback to manhattan + penalty if unreachable within BFS budget
    return util.manhattan(startX, startY, targetX, targetY) + 12;
  }

  function chooseTarget(game, snake) {
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    var head = snake.cells[0];

    if (snake.personality === 'aggressive') {
      var player = game.snakes.find(function (s) { return s.role === 'player'; });
      if (player && player !== snake && player.alive) {
        var ph = player.cells[0];
        var distToPlayer = util.manhattan(head.x, head.y, ph.x, ph.y);
        if (distToPlayer <= 18) {
          var tx = util.clamp(ph.x + player.dir.dx * 3, 1, cfg.COLS - 2);
          var ty = util.clamp(ph.y + player.dir.dy * 3, 1, cfg.ROWS - 2);
          return { x: tx, y: ty, kind: 'intercept' };
        }
      }
    }

    var best = null;
    var bestCost = Infinity;

    for (var i = 0; i < game.pigs.length; i++) {
      var p = game.pigs[i];
      var d = util.manhattan(head.x, head.y, p.x, p.y);
      var bonus = p.kind === 'golden' ? -7 : 0;
      var cost = d + bonus;
      if (cost < bestCost) {
        bestCost = cost;
        best = { x: p.x, y: p.y, kind: p.kind };
      }
    }

    for (var j = 0; j < game.powerups.length; j++) {
      var pu = game.powerups[j];
      var dp = util.manhattan(head.x, head.y, pu.x, pu.y) - (snake.personality === 'greedy' ? 4 : 2);
      if (dp < bestCost) {
        bestCost = dp;
        best = { x: pu.x, y: pu.y, kind: 'powerup' };
      }
    }

    return best || { x: Math.floor(cfg.COLS / 2), y: Math.floor(cfg.ROWS / 2), kind: 'center' };
  }

  function decideAI(game, snake) {
    if (!snake.alive || snake.cells.length === 0) return;
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    var head = snake.cells[0];
    var blocked = buildBlockedSet(game, snake);
    var target = chooseTarget(game, snake);
    var areaCap = snake.cells.length * 2 + 10;

    var candidates = [];
    for (var d = 0; d < 4; d++) {
      var dir = g.SC.DIRS[d];
      if (util.isOpposite(dir, snake.dir)) continue;
      var nx = head.x + dir.dx;
      var ny = head.y + dir.dy;
      if (!util.inBounds(nx, ny, cfg.COLS, cfg.ROWS)) continue;
      if (blocked.has(util.keyOf(nx, ny))) continue;

      var area = floodFillCount(nx, ny, blocked, areaCap, cfg.COLS, cfg.ROWS);
      var score = 0;

      if (area < snake.cells.length + 1) {
        score -= 400 - area * 15;
      } else {
        score += Math.min(area, areaCap) * 0.8;
      }

      var dist = bfsDistance(nx, ny, target.x, target.y, blocked, cfg.COLS, cfg.ROWS, 140);
      var distWeight = (snake.personality === 'greedy' || snake.personality === 'player') ? 4.2 : snake.personality === 'aggressive' ? 3.8 : 2.8;
      score += (35 - dist) * distWeight;

      // Penalize proximity to other snake heads
      if (snake.invincibleTimer <= 0 && snake.buffs.shield <= 0) {
        for (var sIdx = 0; sIdx < game.snakes.length; sIdx++) {
          var other = game.snakes[sIdx];
          if (other === snake || !other.alive) continue;
          var oh = other.cells[0];
          var md = util.manhattan(nx, ny, oh.x, oh.y);
          if (md <= 1) {
            score -= snake.personality === 'sleepy' ? 95 : 55;
          } else if (md === 2 && snake.personality === 'sleepy') {
            score -= 18;
          }
        }
      }

      // Penalize spike balls current and next cell
      for (var b = 0; b < game.spikes.length; b++) {
        var sb = game.spikes[b];
        if (!sb.alive) continue;
        if ((sb.x === nx && sb.y === ny) || (sb.x + sb.vx === nx && sb.y + sb.vy === ny)) {
          score -= 180;
        } else if (util.manhattan(nx, ny, sb.x, sb.y) <= 2) {
          score -= 30;
        }
      }

      // Slight preference to keep going straight (less jitter)
      if (dir.dx === snake.dir.dx && dir.dy === snake.dir.dy) {
        score += 1.5;
      }

      // Tiny tie-breaker noise
      score += game.rng() * 0.8;

      candidates.push({ dir: dir, score: score, area: area, nx: nx, ny: ny });
    }

    if (candidates.length === 0) {
      snake.wantBoost = false;
      return;
    }

    candidates.sort(function (a, b) { return b.score - a.score; });

    var chosen = candidates[0];
    if (snake.personality === 'sleepy' && game.rng() < 0.10) {
      var safeOnes = candidates.filter(function (c) { return c.area >= snake.cells.length + 1; });
      if (safeOnes.length > 0) {
        chosen = util.pick(game.rng, safeOnes);
      }
    }

    snake.nextDirQueue = [{ dx: chosen.dir.dx, dy: chosen.dir.dy }];

    // Boost logic: straight line toward close food with safe lookahead
    var wantBoost = false;
    if (snake.energy > 35 && chosen.area >= snake.cells.length + 3) {
      var sameLine = (chosen.dir.dx !== 0 && target.y === head.y && Math.sign(target.x - head.x) === chosen.dir.dx) ||
                     (chosen.dir.dy !== 0 && target.x === head.x && Math.sign(target.y - head.y) === chosen.dir.dy);
      var tDist = util.manhattan(head.x, head.y, target.x, target.y);
      if (sameLine && tDist >= 2 && tDist <= 7) {
        var ax = head.x + chosen.dir.dx * 2;
        var ay = head.y + chosen.dir.dy * 2;
        if (util.inBounds(ax, ay, cfg.COLS, cfg.ROWS) && !blocked.has(util.keyOf(ax, ay))) {
          wantBoost = true;
        }
      }
    }
    snake.wantBoost = wantBoost;
  }

  g.SC.ai = {
    decideAI: decideAI
  };
})(typeof window !== 'undefined' ? window : globalThis);
