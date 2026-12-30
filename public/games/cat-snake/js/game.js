(function (g) {
  g.SC = g.SC || {};

  function createGame(options) {
    options = options || {};
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    var rng = options.rng || util.createRng(options.seed);
    var onEvent = options.onEvent || function () {};
    var autoPlayer = !!options.autoPlayer;
    var startScore = options.startScore || 0;

    var pDef = cfg.PLAYER;
    var player = g.SC.snake.createSnake(
      pDef,
      'player',
      pDef.spawn.x,
      pDef.spawn.y,
      pDef.spawn.dx,
      pDef.spawn.dy,
      cfg.INITIAL_LENGTH
    );
    player.invincibleTimer = cfg.PLAYER_START_INVINCIBLE;
    player.autopilot = autoPlayer;
    player.score = startScore;

    var game = {
      rng: rng,
      onEvent: onEvent,

      state: 'playing', // 'title' | 'playing' | 'paused' | 'ended'
      elapsed: 0,
      stage: 0,
      maxStageReached: 0,

      snakes: [player],
      pigs: [],
      powerups: [],
      bricks: [],
      spikes: [],
      pendingSpawns: [],
      floatingTexts: [],
      particles: [],

      goldenTimer: cfg.GOLDEN_PIG_INTERVAL,
      powerupTimer: cfg.POWERUP_INTERVAL,
      brickTimer: cfg.BRICK_INTERVAL,
      enemyCounter: 0,
      enemySpawnTimer: cfg.ENEMY_FIRST_DELAY,
      spikeTimer: 0,

      stats: {
        enemiesSpawned: 0,
        enemiesDefeated: 0,
        bricksSpawned: 0,
        spikesSpawned: 0,
        maxPigsSeen: 0,
        maxLength: cfg.INITIAL_LENGTH
      }
    };

    updateStage(game, true);
    maintainNormalPigs(game);
    return game;
  }

  function getPlayer(game) {
    for (var i = 0; i < game.snakes.length; i++) {
      if (game.snakes[i].role === 'player') return game.snakes[i];
    }
    return null;
  }

  function updateStage(game, silent) {
    var cfg = g.SC.CONFIG;
    var player = getPlayer(game);
    if (!player) return;
    while (game.stage + 1 < cfg.STAGES.length && player.score >= cfg.STAGES[game.stage + 1].score) {
      game.stage++;
      if (game.stage > game.maxStageReached) game.maxStageReached = game.stage;
      if (!silent) {
        game.onEvent('stage', { stage: game.stage, def: cfg.STAGES[game.stage] });
      }
    }
  }

  function isCellOccupiedBySnake(game, x, y) {
    for (var i = 0; i < game.snakes.length; i++) {
      var s = game.snakes[i];
      if (!s.alive) continue;
      for (var k = 0; k < s.cells.length; k++) {
        if (s.cells[k].x === x && s.cells[k].y === y) return true;
      }
    }
    return false;
  }

  function isCellPendingSpawn(game, x, y) {
    for (var i = 0; i < game.pendingSpawns.length; i++) {
      var ps = game.pendingSpawns[i];
      for (var j = 0; j < ps.cells.length; j++) {
        if (ps.cells[j].x === x && ps.cells[j].y === y) return true;
      }
    }
    return false;
  }

  function isCellBrick(game, x, y, activeOnly) {
    for (var i = 0; i < game.bricks.length; i++) {
      var bg = game.bricks[i];
      if (activeOnly && bg.state !== 'active') continue;
      for (var j = 0; j < bg.cells.length; j++) {
        if (bg.cells[j].x === x && bg.cells[j].y === y) return true;
      }
    }
    return false;
  }

  function isCellPig(game, x, y) {
    for (var i = 0; i < game.pigs.length; i++) {
      if (game.pigs[i].x === x && game.pigs[i].y === y) return true;
    }
    return false;
  }

  function isCellPowerup(game, x, y) {
    for (var i = 0; i < game.powerups.length; i++) {
      if (game.powerups[i].x === x && game.powerups[i].y === y) return true;
    }
    return false;
  }

  function isCellSpike(game, x, y) {
    for (var i = 0; i < game.spikes.length; i++) {
      if (game.spikes[i].alive && game.spikes[i].x === x && game.spikes[i].y === y) return true;
    }
    return false;
  }

  function findFreeCell(game, minHeadDist, margin, playerOnlyDist) {
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    margin = margin || 0;
    for (var attempt = 0; attempt < 120; attempt++) {
      var x = util.randInt(game.rng, margin, cfg.COLS - 1 - margin);
      var y = util.randInt(game.rng, margin, cfg.ROWS - 1 - margin);
      if (isCellOccupiedBySnake(game, x, y)) continue;
      if (isCellBrick(game, x, y, false)) continue;
      if (isCellPig(game, x, y)) continue;
      if (isCellPowerup(game, x, y)) continue;
      if (isCellSpike(game, x, y)) continue;

      if (minHeadDist > 0) {
        var tooClose = false;
        for (var i = 0; i < game.snakes.length; i++) {
          var s = game.snakes[i];
          if (!s.alive) continue;
          if (playerOnlyDist && s.role !== 'player') continue;
          if (util.manhattan(x, y, s.cells[0].x, s.cells[0].y) < minHeadDist) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
      }
      return { x: x, y: y };
    }
    return null;
  }

  function addPig(game, x, y, kind, lifetime) {
    var cfg = g.SC.CONFIG;
    if (game.pigs.length >= cfg.MAX_TOTAL_PIGS) {
      var evictIdx = -1;
      for (var i = 0; i < game.pigs.length; i++) {
        if (game.pigs[i].kind === 'debris') {
          evictIdx = i;
          break;
        }
      }
      if (evictIdx >= 0) {
        game.pigs.splice(evictIdx, 1);
      } else {
        return null;
      }
    }
    var p = g.SC.entities.createPig(x, y, kind, game.elapsed, lifetime);
    game.pigs.push(p);
    if (game.pigs.length > game.stats.maxPigsSeen) {
      game.stats.maxPigsSeen = game.pigs.length;
    }
    return p;
  }

  function maintainNormalPigs(game) {
    var cfg = g.SC.CONFIG;
    var count = 0;
    for (var i = 0; i < game.pigs.length; i++) {
      if (game.pigs[i].kind === 'normal') count++;
    }
    while (count < cfg.PIG_TARGET_COUNT) {
      var pos = findFreeCell(game, 1, 1, false);
      if (!pos) break;
      if (!addPig(game, pos.x, pos.y, 'normal', 0)) break;
      count++;
    }
  }

  function spawnGoldenPig(game) {
    var cfg = g.SC.CONFIG;
    var count = 0;
    for (var i = 0; i < game.pigs.length; i++) {
      if (game.pigs[i].kind === 'golden') count++;
    }
    if (count >= cfg.MAX_GOLDEN_PIGS) return;
    var pos = findFreeCell(game, 2, 1, false);
    if (pos) {
      addPig(game, pos.x, pos.y, 'golden', cfg.GOLDEN_PIG_LIFETIME);
    }
  }

  function spawnPowerup(game) {
    var cfg = g.SC.CONFIG;
    if (game.powerups.length >= cfg.MAX_POWERUPS) return;
    var pos = findFreeCell(game, 2, 1, false);
    if (!pos) return;
    var types = ['speed', 'shield', 'magnet'];
    var type = g.SC.util.pick(game.rng, types);
    game.powerups.push(g.SC.entities.createPowerup(pos.x, pos.y, type, game.elapsed, cfg.POWERUP_LIFETIME));
  }

  function totalBrickCells(game) {
    var n = 0;
    for (var i = 0; i < game.bricks.length; i++) n += game.bricks[i].cells.length;
    return n;
  }

  function spawnBrickGroup(game) {
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    if (totalBrickCells(game) >= cfg.MAX_BRICK_CELLS) return;

    for (var attempt = 0; attempt < 60; attempt++) {
      var isL = game.rng() < 0.45;
      var cells = [];
      var sx = util.randInt(game.rng, 2, cfg.COLS - 6);
      var sy = util.randInt(game.rng, 2, cfg.ROWS - 6);

      if (!isL) {
        var len = util.randInt(game.rng, 3, 5);
        var horiz = game.rng() < 0.5;
        for (var i = 0; i < len; i++) {
          cells.push({ x: sx + (horiz ? i : 0), y: sy + (horiz ? 0 : i) });
        }
      } else {
        var legA = util.randInt(game.rng, 2, 3);
        var legB = util.randInt(game.rng, 2, 3);
        var dirX = game.rng() < 0.5 ? 1 : -1;
        var dirY = game.rng() < 0.5 ? 1 : -1;
        cells.push({ x: sx, y: sy });
        for (var a = 1; a < legA; a++) cells.push({ x: sx + dirX * a, y: sy });
        for (var b = 1; b < legB; b++) cells.push({ x: sx, y: sy + dirY * b });
      }

      if (totalBrickCells(game) + cells.length > cfg.MAX_BRICK_CELLS) continue;

      var valid = true;
      for (var c = 0; c < cells.length; c++) {
        var cx = cells[c].x;
        var cy = cells[c].y;
        if (!util.inBounds(cx, cy, cfg.COLS, cfg.ROWS)) { valid = false; break; }
        if (isCellOccupiedBySnake(game, cx, cy) || isCellBrick(game, cx, cy, false) ||
            isCellSpike(game, cx, cy) || isCellPendingSpawn(game, cx, cy)) {
          valid = false;
          break;
        }
        for (var sIdx = 0; sIdx < game.snakes.length; sIdx++) {
          var s = game.snakes[sIdx];
          if (!s.alive) continue;
          if (util.manhattan(cx, cy, s.cells[0].x, s.cells[0].y) < cfg.BRICK_MIN_HEAD_DIST) {
            valid = false;
            break;
          }
        }
        if (!valid) break;
      }

      if (valid) {
        game.bricks.push(g.SC.entities.createBrickGroup(cells, game.elapsed, cfg.BRICK_WARN_TIME, cfg.BRICK_ACTIVE_TIME));
        game.stats.bricksSpawned++;
        return;
      }
    }
  }

  function spawnSpikeBall(game) {
    var pos = findFreeCell(game, 6, 2, true);
    if (!pos) return false;
    var vx = game.rng() < 0.5 ? 1 : -1;
    var vy = game.rng() < 0.5 ? 1 : -1;
    game.spikes.push(g.SC.entities.createSpikeBall(pos.x, pos.y, vx, vy));
    game.stats.spikesSpawned++;
    return true;
  }

  function queueEnemySpawn(game) {
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    var player = getPlayer(game);
    var def = util.pick(game.rng, cfg.ENEMY_TYPES);
    var len = cfg.ENEMY_INITIAL_LENGTH;
    var cxMid = cfg.COLS / 2;
    var cyMid = cfg.ROWS / 2;

    for (var attempt = 0; attempt < 100; attempt++) {
      var hx = util.randInt(game.rng, 3, cfg.COLS - 4);
      var hy = util.randInt(game.rng, 3, cfg.ROWS - 4);

      if (player && player.alive && player.cells.length > 0) {
        if (util.manhattan(hx, hy, player.cells[0].x, player.cells[0].y) < cfg.ENEMY_MIN_PLAYER_DIST) {
          continue;
        }
      }

      // Order directions preferring toward board center with randomness
      var dirs = g.SC.DIRS.slice().sort(function (a, b) {
        var da = (cxMid - hx) * a.dx + (cyMid - hy) * a.dy;
        var db = (cxMid - hx) * b.dx + (cyMid - hy) * b.dy;
        return (db + (game.rng() - 0.5) * 8) - (da + (game.rng() - 0.5) * 8);
      });

      for (var dIdx = 0; dIdx < dirs.length; dIdx++) {
        var dir = dirs[dIdx];
        var fx = hx + dir.dx;
        var fy = hy + dir.dy;
        if (!util.inBounds(fx, fy, cfg.COLS, cfg.ROWS)) continue;
        if (isCellOccupiedBySnake(game, fx, fy) || isCellBrick(game, fx, fy, false) || isCellSpike(game, fx, fy)) {
          continue;
        }

        var cells = [];
        var ok = true;
        for (var i = 0; i < len; i++) {
          var cx = hx - dir.dx * i;
          var cy = hy - dir.dy * i;
          if (!util.inBounds(cx, cy, cfg.COLS, cfg.ROWS) ||
              isCellOccupiedBySnake(game, cx, cy) ||
              isCellBrick(game, cx, cy, false) ||
              isCellSpike(game, cx, cy) ||
              isCellPendingSpawn(game, cx, cy)) {
            ok = false;
            break;
          }
          cells.push({ x: cx, y: cy });
        }

        if (ok) {
          game.pendingSpawns.push({
            type: def.type,
            accent: def.accent,
            def: def,
            cells: cells,
            dir: { dx: dir.dx, dy: dir.dy },
            timer: cfg.ENEMY_SPAWN_WARN
          });
          return true;
        }
      }
    }
    return false;
  }

  function spawnBurstParticles(game, gx, gy, color, count, shape) {
    var cell = g.SC.CONFIG.CELL;
    var px = (gx + 0.5) * cell;
    var py = (gy + 0.5) * cell;
    for (var i = 0; i < count; i++) {
      var ang = game.rng() * Math.PI * 2;
      var spd = 40 + game.rng() * 140;
      game.particles.push(g.SC.entities.createParticle(
        px, py,
        Math.cos(ang) * spd, Math.sin(ang) * spd,
        color, 3 + game.rng() * 4, 0.4 + game.rng() * 0.45, shape || 'circle'
      ));
    }
  }

  function dropDebrisFromCells(game, cells) {
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    var dropped = 0;
    for (var i = 0; i < cells.length; i += 2) {
      var c = cells[i];
      if (!util.inBounds(c.x, c.y, cfg.COLS, cfg.ROWS)) continue;
      if (isCellBrick(game, c.x, c.y, true)) continue;
      if (addPig(game, c.x, c.y, 'debris', cfg.DEBRIS_LIFETIME)) {
        dropped++;
      }
    }
    if (dropped === 0 && cells.length > 0) {
      var c0 = cells[0];
      if (util.inBounds(c0.x, c0.y, cfg.COLS, cfg.ROWS) && !isCellBrick(game, c0.x, c0.y, true)) {
        addPig(game, c0.x, c0.y, 'debris', cfg.DEBRIS_LIFETIME);
      }
    }
  }

  function killSnake(game, snake, killer) {
    if (!snake.alive) return;
    var cfg = g.SC.CONFIG;

    if (snake.cells.length > 0) {
      var h = snake.cells[0];
      var hx = g.SC.util.clamp(h.x, 0, cfg.COLS - 1);
      var hy = g.SC.util.clamp(h.y, 0, cfg.ROWS - 1);
      spawnBurstParticles(game, hx, hy, snake.accent, 18, 'star');
      game.floatingTexts.push(g.SC.entities.createFloatingText(
        (hx + 0.5) * cfg.CELL, (hy + 0.2) * cfg.CELL,
        'KO!', '#ff6b81', 1.0
      ));
    }

    dropDebrisFromCells(game, snake.cells);

    snake.alive = false;
    snake.deaths++;
    snake.cells = [];
    snake.prevCells = [];
    snake.nextDirQueue = [];
    snake.buffs.speed = 0;
    snake.buffs.shield = 0;
    snake.buffs.magnet = 0;
    snake.boosting = false;
    snake.wantBoost = false;

    if (snake.role === 'player') {
      game.state = 'ended';
      game.onEvent('death', { snake: snake, killer: killer });
      game.onEvent('gameover', {});
      return;
    }

    // Enemy snake dies -> remove and delay replacement
    snake.removed = true;
    game.enemySpawnTimer = Math.max(game.enemySpawnTimer, cfg.ENEMY_RESPAWN_DELAY);

    if (killer && killer.role === 'player') {
      killer.score += cfg.SCORE_ENEMY_DEFEAT;
      killer.kills++;
      game.stats.enemiesDefeated++;
      if (killer.alive && killer.cells.length > 0) {
        var kh = killer.cells[0];
        game.floatingTexts.push(g.SC.entities.createFloatingText(
          (kh.x + 0.5) * cfg.CELL, (kh.y + 0.2) * cfg.CELL,
          '+' + cfg.SCORE_ENEMY_DEFEAT + ' 击退!', '#ffd166', 1.1
        ));
      }
      updateStage(game, false);
    }

    game.onEvent('death', { snake: snake, killer: killer });
  }

  function shatterBrickCell(game, x, y) {
    for (var i = game.bricks.length - 1; i >= 0; i--) {
      var bg = game.bricks[i];
      for (var j = bg.cells.length - 1; j >= 0; j--) {
        if (bg.cells[j].x === x && bg.cells[j].y === y) {
          bg.cells.splice(j, 1);
          spawnBurstParticles(game, x, y, '#c08457', 10, 'shard');
          if (bg.cells.length === 0) game.bricks.splice(i, 1);
          return true;
        }
      }
    }
    return false;
  }

  function eatPig(game, snake, pigIdx) {
    var cfg = g.SC.CONFIG;
    var p = game.pigs[pigIdx];
    game.pigs.splice(pigIdx, 1);

    var pts = p.kind === 'golden' ? cfg.SCORE_GOLDEN : cfg.SCORE_PIG;
    var grow = p.kind === 'golden' ? 3 : 1;
    var eng = p.kind === 'golden' ? cfg.ENERGY_PER_GOLDEN : cfg.ENERGY_PER_PIG;

    snake.pendingGrowth += grow;
    snake.energy = Math.min(cfg.MAX_ENERGY, snake.energy + eng);
    snake.pigsEaten++;
    snake.eatSquish = 1.0;
    if (snake.swallowBulges) {
      snake.swallowBulges.push({ t: 0, golden: p.kind === 'golden' });
    }

    if (snake.role === 'player') {
      snake.score += pts;
      game.floatingTexts.push(g.SC.entities.createFloatingText(
        (p.fx + 0.5) * cfg.CELL, (p.fy + 0.3) * cfg.CELL,
        '+' + pts,
        p.kind === 'golden' ? '#ffd700' : '#ff9ebb',
        0.85
      ));
      if (p.kind === 'golden') {
        snake.speechText = '极其好吃喵';
        snake.speechTimer = 2.4;
      }
      updateStage(game, false);
    }

    spawnBurstParticles(
      game,
      p.fx,
      p.fy,
      p.kind === 'golden' ? '#ffd700' : '#ffb6c1',
      snake.role === 'player' ? (p.kind === 'golden' ? 12 : 6) : 4,
      'circle'
    );
    game.onEvent('eat', { snake: snake, pig: p });
  }

  function pickupPowerup(game, snake, idx) {
    var cfg = g.SC.CONFIG;
    var pu = game.powerups[idx];
    game.powerups.splice(idx, 1);

    var label = '';
    var color = '#7ceeff';
    if (pu.type === 'speed') {
      snake.buffs.speed = cfg.BUFF_SPEED_DURATION;
      label = '⚡ 极速!';
      color = '#ffe066';
    } else if (pu.type === 'shield') {
      snake.buffs.shield = cfg.BUFF_SHIELD_DURATION;
      label = '🛡 护盾!';
      color = '#6be5ff';
    } else if (pu.type === 'magnet') {
      snake.buffs.magnet = cfg.BUFF_MAGNET_DURATION;
      label = '🧲 磁铁!';
      color = '#ff7eb6';
    }

    if (snake.role === 'player') {
      game.floatingTexts.push(g.SC.entities.createFloatingText(
        (pu.x + 0.5) * cfg.CELL, (pu.y + 0.3) * cfg.CELL,
        label, color, 1.0
      ));
    }
    spawnBurstParticles(game, pu.x, pu.y, color, 12, 'star');
    game.onEvent('powerup', { snake: snake, powerup: pu });
  }

  function checkPickupsAtHead(game, snake) {
    if (!snake.alive || snake.cells.length === 0) return;
    var h = snake.cells[0];

    for (var i = game.pigs.length - 1; i >= 0; i--) {
      var p = game.pigs[i];
      if ((p.x === h.x && p.y === h.y) || (Math.abs(p.fx - h.x) < 0.7 && Math.abs(p.fy - h.y) < 0.7)) {
        eatPig(game, snake, i);
      }
    }

    for (var j = game.powerups.length - 1; j >= 0; j--) {
      var pu = game.powerups[j];
      if (pu.x === h.x && pu.y === h.y) {
        pickupPowerup(game, snake, j);
      }
    }
  }

  function revertSnakeStep(snake) {
    if (snake.prevCells && snake.prevCells.length > 0) {
      snake.cells = snake.prevCells.map(function (c) { return { x: c.x, y: c.y }; });
    }
  }

  function resolveSnakeStepCollisions(game, snake) {
    if (!snake.alive || snake.cells.length === 0) return;
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;
    var h = snake.cells[0];
    var ph = snake.prevCells[0] || h;

    // 1. Arena bounds
    if (!util.inBounds(h.x, h.y, cfg.COLS, cfg.ROWS)) {
      revertSnakeStep(snake);
      killSnake(game, snake, null);
      return;
    }

    // 2. Active bricks
    if (isCellBrick(game, h.x, h.y, true)) {
      if (snake.buffs.shield > 0) {
        snake.buffs.shield = 0;
        shatterBrickCell(game, h.x, h.y);
        game.onEvent('shieldBreak', { snake: snake });
      } else if (snake.invincibleTimer > 0) {
        // Phase through safely while invincible
      } else {
        revertSnakeStep(snake);
        killSnake(game, snake, null);
        return;
      }
    }

    // 3. Spike balls (same cell or pass-through)
    for (var b = game.spikes.length - 1; b >= 0; b--) {
      var sb = game.spikes[b];
      if (!sb.alive) continue;
      var hitSame = (sb.x === h.x && sb.y === h.y);
      var hitSwap = (sb.x === ph.x && sb.y === ph.y && sb.prevX === h.x && sb.prevY === h.y);
      if (hitSame || hitSwap) {
        if (snake.invincibleTimer > 0) {
          continue;
        } else if (snake.buffs.shield > 0) {
          snake.buffs.shield = 0;
          sb.alive = false;
          spawnBurstParticles(game, sb.x, sb.y, '#ff595e', 16, 'shard');
          game.spikes.splice(b, 1);
          game.onEvent('shieldBreak', { snake: snake });
        } else {
          killSnake(game, snake, null);
          return;
        }
      }
    }

    // 4. Other snakes (head-to-head and head-to-body) & self body
    for (var sIdx = 0; sIdx < game.snakes.length; sIdx++) {
      var other = game.snakes[sIdx];
      if (!other.alive || other.cells.length === 0) continue;

      if (other === snake) {
        for (var k = 1; k < snake.cells.length; k++) {
          if (snake.cells[k].x === h.x && snake.cells[k].y === h.y) {
            if (snake.invincibleTimer > 0) {
              break;
            } else if (snake.buffs.shield > 0) {
              snake.buffs.shield = 0;
              revertSnakeStep(snake);
              snake.invincibleTimer = Math.max(snake.invincibleTimer, 0.5);
              game.onEvent('shieldBreak', { snake: snake });
              return;
            } else {
              killSnake(game, snake, null);
              return;
            }
          }
        }
      } else {
        var oh = other.cells[0];
        var oph = other.prevCells[0] || oh;
        // Head-to-head
        if ((oh.x === h.x && oh.y === h.y) || (oh.x === ph.x && oh.y === ph.y && oph.x === h.x && oph.y === h.y)) {
          if (snake.invincibleTimer > 0 || other.invincibleTimer > 0) {
            continue;
          }
          var aShield = snake.buffs.shield > 0;
          var bShield = other.buffs.shield > 0;
          if (aShield && !bShield) {
            snake.buffs.shield = 0;
            game.onEvent('shieldBreak', { snake: snake });
            killSnake(game, other, snake);
          } else if (!aShield && bShield) {
            other.buffs.shield = 0;
            game.onEvent('shieldBreak', { snake: other });
            killSnake(game, snake, other);
            return;
          } else if (aShield && bShield) {
            snake.buffs.shield = 0;
            other.buffs.shield = 0;
            revertSnakeStep(snake);
            snake.invincibleTimer = 0.5;
            other.invincibleTimer = 0.5;
            game.onEvent('shieldBreak', { snake: snake });
            return;
          } else {
            killSnake(game, other, null);
            killSnake(game, snake, null);
            return;
          }
        }

        // Head hits other's body
        for (var j = 1; j < other.cells.length; j++) {
          if (other.cells[j].x === h.x && other.cells[j].y === h.y) {
            if (snake.invincibleTimer > 0) {
              break;
            } else if (snake.buffs.shield > 0) {
              snake.buffs.shield = 0;
              revertSnakeStep(snake);
              snake.invincibleTimer = Math.max(snake.invincibleTimer, 0.5);
              game.onEvent('shieldBreak', { snake: snake });
              return;
            } else {
              killSnake(game, snake, other);
              return;
            }
          }
        }
      }
    }

    // 5. Pickups
    checkPickupsAtHead(game, snake);
  }

  function stepSpikeBall(game, sb) {
    var cfg = g.SC.CONFIG;
    var util = g.SC.util;

    sb.prevX = sb.x;
    sb.prevY = sb.y;

    var nx = sb.x + sb.vx;
    var ny = sb.y + sb.vy;

    var blockX = !util.inBounds(nx, sb.y, cfg.COLS, cfg.ROWS) || isCellBrick(game, nx, sb.y, true);
    var blockY = !util.inBounds(sb.x, ny, cfg.COLS, cfg.ROWS) || isCellBrick(game, sb.x, ny, true);

    if (blockX) sb.vx = -sb.vx;
    if (blockY) sb.vy = -sb.vy;

    nx = sb.x + sb.vx;
    ny = sb.y + sb.vy;

    if (!util.inBounds(nx, ny, cfg.COLS, cfg.ROWS) || isCellBrick(game, nx, ny, true)) {
      sb.vx = -sb.vx;
      sb.vy = -sb.vy;
      nx = sb.x + sb.vx;
      ny = sb.y + sb.vy;
    }

    if (util.inBounds(nx, ny, cfg.COLS, cfg.ROWS) && !isCellBrick(game, nx, ny, true)) {
      sb.x = nx;
      sb.y = ny;
    }

    for (var sIdx = 0; sIdx < game.snakes.length; sIdx++) {
      var s = game.snakes[sIdx];
      if (!s.alive || s.cells.length === 0) continue;
      if (s.invincibleTimer > 0) continue;

      var h = s.cells[0];
      var ph = s.prevCells[0] || h;
      var headHit = (sb.x === h.x && sb.y === h.y) ||
                    (sb.x === ph.x && sb.y === ph.y && sb.prevX === h.x && sb.prevY === h.y);
      if (headHit) {
        if (s.buffs.shield > 0) {
          s.buffs.shield = 0;
          sb.alive = false;
          spawnBurstParticles(game, sb.x, sb.y, '#ff595e', 16, 'shard');
          game.onEvent('shieldBreak', { snake: s });
          return;
        } else {
          killSnake(game, s, null);
          continue;
        }
      }

      for (var k = 1; k < s.cells.length; k++) {
        var seg = s.cells[k];
        var pseg = s.prevCells[k] || seg;
        var segHit = (sb.x === seg.x && sb.y === seg.y) ||
                     (sb.x === pseg.x && sb.y === pseg.y && sb.prevX === seg.x && sb.prevY === seg.y);
        if (segHit) {
          var severed = s.cells.splice(k);
          s.prevCells.splice(k);
          dropDebrisFromCells(game, severed);
          spawnBurstParticles(game, sb.x, sb.y, s.accent, 12, 'star');
          game.floatingTexts.push(g.SC.entities.createFloatingText(
            (sb.x + 0.5) * cfg.CELL, (sb.y + 0.3) * cfg.CELL,
            '断尾!', '#ff9f1c', 0.9
          ));
          game.onEvent('cut', { snake: s });
          break;
        }
      }
    }
  }

  function countAliveEnemies(game) {
    var n = 0;
    for (var i = 0; i < game.snakes.length; i++) {
      if (game.snakes[i].role === 'ai' && game.snakes[i].alive) n++;
    }
    return n;
  }

  function updateGame(game, dt) {
    if (game.state !== 'playing') return;
    if (dt > 0.1) dt = 0.1;

    var cfg = g.SC.CONFIG;
    game.elapsed += dt;

    var stageDef = cfg.STAGES[game.stage];

    // Periodic golden pig & powerups
    game.goldenTimer -= dt;
    if (game.goldenTimer <= 0) {
      game.goldenTimer = cfg.GOLDEN_PIG_INTERVAL;
      spawnGoldenPig(game);
    }

    game.powerupTimer -= dt;
    if (game.powerupTimer <= 0) {
      game.powerupTimer = cfg.POWERUP_INTERVAL;
      spawnPowerup(game);
    }

    // Stage-gated bricks
    if (stageDef.bricks) {
      game.brickTimer -= dt;
      if (game.brickTimer <= 0) {
        game.brickTimer = cfg.BRICK_INTERVAL;
        spawnBrickGroup(game);
      }
    }

    // Stage-gated spike balls
    var aliveSpikes = 0;
    for (var sp = 0; sp < game.spikes.length; sp++) {
      if (game.spikes[sp].alive) aliveSpikes++;
    }
    if (aliveSpikes < stageDef.spikes) {
      game.spikeTimer -= dt;
      if (game.spikeTimer <= 0) {
        if (spawnSpikeBall(game)) {
          game.spikeTimer = cfg.SPIKE_SPAWN_GAP;
        } else {
          game.spikeTimer = 1.0;
        }
      }
    }

    // Stage-gated enemy spawns
    var targetEnemies = stageDef.enemies;
    if (countAliveEnemies(game) + game.pendingSpawns.length < targetEnemies) {
      game.enemySpawnTimer -= dt;
      if (game.enemySpawnTimer <= 0) {
        queueEnemySpawn(game);
        game.enemySpawnTimer = 4.0;
      }
    }

    // Process pending enemy spawns
    for (var psi = game.pendingSpawns.length - 1; psi >= 0; psi--) {
      var ps = game.pendingSpawns[psi];
      ps.timer -= dt;
      if (ps.timer <= 0) {
        game.pendingSpawns.splice(psi, 1);
        var clear = true;
        for (var pc = 0; pc < ps.cells.length; pc++) {
          var cell = ps.cells[pc];
          if (isCellOccupiedBySnake(game, cell.x, cell.y) ||
              isCellBrick(game, cell.x, cell.y, false) ||
              isCellSpike(game, cell.x, cell.y)) {
            clear = false;
            break;
          }
        }
        if (clear && countAliveEnemies(game) < targetEnemies) {
          var newId = ps.type + '-' + (++game.enemyCounter);
          var enemy = g.SC.snake.createSnake(
            ps.def,
            newId,
            ps.cells[0].x,
            ps.cells[0].y,
            ps.dir.dx,
            ps.dir.dy,
            ps.cells.length
          );
          enemy.role = 'ai';
          enemy.invincibleTimer = cfg.INVINCIBLE_DURATION;
          game.snakes.push(enemy);
          game.stats.enemiesSpawned++;
          spawnBurstParticles(game, ps.cells[0].x, ps.cells[0].y, ps.accent, 10, 'star');
        }
      }
    }

    // Update bricks lifecycle
    for (var bi = game.bricks.length - 1; bi >= 0; bi--) {
      var bg = game.bricks[bi];
      var age = game.elapsed - bg.bornAt;
      if (bg.state === 'warning' && age >= bg.warnTime) {
        bg.state = 'active';
      } else if (age >= bg.warnTime + bg.activeTime) {
        for (var bc = 0; bc < bg.cells.length; bc++) {
          spawnBurstParticles(game, bg.cells[bc].x, bg.cells[bc].y, '#c08457', 4, 'shard');
        }
        game.bricks.splice(bi, 1);
      }
    }

    // Update pigs (expiry, speech bubble, magnet pull)
    for (var pi = game.pigs.length - 1; pi >= 0; pi--) {
      var p = game.pigs[pi];
      if (p.lifetime > 0 && (game.elapsed - p.bornAt) >= p.lifetime) {
        game.pigs.splice(pi, 1);
        continue;
      }

      if (p.kind === 'normal') {
        if (p.bubbleShow > 0) {
          p.bubbleShow = Math.max(0, p.bubbleShow - dt);
        } else {
          p.bubbleTimer -= dt;
          if (p.bubbleTimer <= 0) {
            p.bubbleText = (g.SC.voices && g.SC.voices.pickBattleLine('pig', game.rng)) || '㊗️';
            p.bubbleShow = p.bubbleText === '㊗️' ? 2.0 : 2.8;
            p.bubbleTimer = 12 + game.rng() * 15;
          }
        }
      }

      var pulled = false;
      for (var ms = 0; ms < game.snakes.length; ms++) {
        var snake = game.snakes[ms];
        if (!snake.alive || snake.buffs.magnet <= 0 || snake.cells.length === 0) continue;
        var sh = snake.cells[0];
        var dx = sh.x - p.fx;
        var dy = sh.y - p.fy;
        var dist = Math.hypot(dx, dy);
        if (dist <= cfg.MAGNET_RADIUS && dist > 0.01) {
          var pullStep = Math.min(dist, 9.5 * dt);
          p.fx += (dx / dist) * pullStep;
          p.fy += (dy / dist) * pullStep;
          p.x = Math.round(p.fx);
          p.y = Math.round(p.fy);
          pulled = true;
          if (dist < 0.7) {
            eatPig(game, snake, pi);
          }
          break;
        }
      }
      if (!pulled && pi < game.pigs.length && game.pigs[pi] === p) {
        p.fx = p.x;
        p.fy = p.y;
      }
    }

    // Update powerups expiry
    for (var ui = game.powerups.length - 1; ui >= 0; ui--) {
      if ((game.elapsed - game.powerups[ui].bornAt) >= game.powerups[ui].lifetime) {
        game.powerups.splice(ui, 1);
      }
    }

    // Maintain base pigs
    maintainNormalPigs(game);

    // Update snakes
    for (var si = 0; si < game.snakes.length; si++) {
      var s = game.snakes[si];
      g.SC.snake.updateTimers(s, dt);

      if (!s.alive) continue;

      if (s.type === 'player' && game.rng() < dt * 5) {
        var ph = s.cells[0];
        game.particles.push(g.SC.entities.createParticle(
          (ph.x + 0.5 + (game.rng() - 0.5) * 1.4) * cfg.CELL,
          (ph.y + 0.2 + (game.rng() - 0.5) * 1.1) * cfg.CELL,
          (game.rng() - 0.5) * 16, -15 - game.rng() * 18,
          '#d8b4fe', 4 + game.rng() * 3, 0.55, 'star'
        ));
      }
      if (s.type === 'whale') {
        s.zzzTimer -= dt;
        if (s.zzzTimer <= 0) {
          s.zzzTimer = 1.6 + game.rng() * 1.2;
          var wh = s.cells[0];
          game.particles.push(g.SC.entities.createParticle(
            (wh.x + 0.8) * cfg.CELL, (wh.y - 0.2) * cfg.CELL,
            10, -24, '#93c5fd', 12, 1.2, 'zzz'
          ));
        }
      }

      // Enemy periodic in-character voice bubbles (kept infrequent to keep board clean)
      if (s.role === 'ai' && g.SC.voices && s.speechTimer <= 0) {
        s.voiceCooldown -= dt;
        if (s.voiceCooldown <= 0) {
          var line = g.SC.voices.pickBattleLine(s.type, game.rng);
          if (line) {
            s.speechText = line;
            s.speechTimer = 2.8;
          }
          s.voiceCooldown = 14 + game.rng() * 14;
        }
      }

      var speed = g.SC.snake.getEffectiveSpeed(s);
      s.moveAccum += speed * dt;
      while (s.moveAccum >= 1.0 && s.alive) {
        s.moveAccum -= 1.0;
        if (s.role === 'ai' || s.autopilot) {
          g.SC.ai.decideAI(game, s);
        }
        g.SC.snake.stepSnake(s);
        resolveSnakeStepCollisions(game, s);
      }
      s.stepProgress = s.alive ? Math.min(1, s.moveAccum) : 0;
    }

    // Update spike balls
    for (var ski = game.spikes.length - 1; ski >= 0; ski--) {
      var sb = game.spikes[ski];
      if (!sb.alive) {
        game.spikes.splice(ski, 1);
        continue;
      }
      sb.angle += dt * 7.0;
      sb.moveAccum += cfg.SPIKE_SPEED * dt;
      while (sb.moveAccum >= 1.0 && sb.alive) {
        sb.moveAccum -= 1.0;
        stepSpikeBall(game, sb);
      }
      if (!sb.alive) {
        game.spikes.splice(ski, 1);
      }
    }

    // Remove dead enemies after iteration
    game.snakes = game.snakes.filter(function (sn) { return !sn.removed; });

    // Track player max length
    var player = getPlayer(game);
    if (player && player.alive && player.cells.length > game.stats.maxLength) {
      game.stats.maxLength = player.cells.length;
    }

    // Update floating texts
    for (var fi = game.floatingTexts.length - 1; fi >= 0; fi--) {
      var ft = game.floatingTexts[fi];
      ft.age += dt;
      ft.y -= 28 * dt;
      if (ft.age >= ft.duration) game.floatingTexts.splice(fi, 1);
    }

    // Update particles
    for (var pti = game.particles.length - 1; pti >= 0; pti--) {
      var pt = game.particles[pti];
      pt.age += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      if (pt.age >= pt.life) game.particles.splice(pti, 1);
    }
  }

  g.SC.game = {
    createGame: createGame,
    updateGame: updateGame
  };
})(typeof window !== 'undefined' ? window : globalThis);
