(function (g) {
  g.SC = g.SC || {};

  function createSnake(def, id, hx, hy, dx, dy, len) {
    var s = {
      id: id,
      type: def.type,
      name: def.name,
      role: def.role || 'ai',
      personality: def.personality,
      speedMult: def.speedMult || 1.0,
      accent: def.accent,
      badgeBg: def.badgeBg,
      fallbackColors: def.fallbackColors,

      alive: true,
      removed: false,
      autopilot: false,
      invincibleTimer: 0,

      cells: [],
      prevCells: [],
      dir: { dx: dx, dy: dy },
      nextDirQueue: [],
      pendingGrowth: 0,

      moveAccum: 0,
      stepProgress: 0,
      energy: g.SC.CONFIG.MAX_ENERGY,
      boosting: false,
      wantBoost: false,

      buffs: {
        speed: 0,
        shield: 0,
        magnet: 0
      },

      score: 0,
      kills: 0,
      deaths: 0,
      pigsEaten: 0,

      eatSquish: 0,
      swallowBulges: [],
      speechText: '',
      speechTimer: 0,
      voiceCooldown: 6 + Math.random() * 7,
      facingX: dx < 0 ? -1 : 1,
      zzzTimer: 0.8
    };
    resetSnakeCells(s, hx, hy, dx, dy, len);
    return s;
  }

  function resetSnakeCells(snake, hx, hy, dx, dy, length) {
    snake.cells = [];
    snake.prevCells = [];
    for (var i = 0; i < length; i++) {
      var cx = hx - dx * i;
      var cy = hy - dy * i;
      snake.cells.push({ x: cx, y: cy });
      snake.prevCells.push({ x: cx, y: cy });
    }
    snake.dir = { dx: dx, dy: dy };
    snake.nextDirQueue = [];
    snake.pendingGrowth = 0;
    snake.moveAccum = 0;
    snake.stepProgress = 0;
    if (dx !== 0) snake.facingX = dx < 0 ? -1 : 1;
  }

  function queueDirection(snake, dx, dy) {
    if (!snake.alive) return;
    var util = g.SC.util;
    var refDir = snake.nextDirQueue.length > 0
      ? snake.nextDirQueue[snake.nextDirQueue.length - 1]
      : snake.dir;
    var nd = { dx: dx, dy: dy };
    if (nd.dx === refDir.dx && nd.dy === refDir.dy) return;
    if (util.isOpposite(nd, refDir)) return;
    if (snake.nextDirQueue.length >= 2) {
      snake.nextDirQueue[1] = nd;
    } else {
      snake.nextDirQueue.push(nd);
    }
  }

  function getEffectiveSpeed(snake) {
    var cfg = g.SC.CONFIG;
    var freeBoost = snake.buffs.speed > 0;
    var canBoost = freeBoost || (snake.wantBoost && snake.energy > cfg.MIN_BOOST_ENERGY);
    snake.boosting = canBoost;
    var base = canBoost ? cfg.BOOST_SPEED : cfg.BASE_SPEED;
    return base * snake.speedMult;
  }

  function updateTimers(snake, dt) {
    var cfg = g.SC.CONFIG;
    if (snake.invincibleTimer > 0) {
      snake.invincibleTimer = Math.max(0, snake.invincibleTimer - dt);
    }
    if (snake.eatSquish > 0) {
      snake.eatSquish = Math.max(0, snake.eatSquish - dt * 4.5);
    }
    if (snake.speechTimer > 0) {
      snake.speechTimer = Math.max(0, snake.speechTimer - dt);
      if (snake.speechTimer === 0) snake.speechText = '';
    }
    if (snake.swallowBulges && snake.swallowBulges.length > 0) {
      for (var bi = snake.swallowBulges.length - 1; bi >= 0; bi--) {
        snake.swallowBulges[bi].t += dt * 2.2;
        if (snake.swallowBulges[bi].t >= 1) {
          snake.swallowBulges.splice(bi, 1);
        }
      }
    }
    if (snake.buffs.speed > 0) snake.buffs.speed = Math.max(0, snake.buffs.speed - dt);
    if (snake.buffs.shield > 0) snake.buffs.shield = Math.max(0, snake.buffs.shield - dt);
    if (snake.buffs.magnet > 0) snake.buffs.magnet = Math.max(0, snake.buffs.magnet - dt);

    if (snake.alive) {
      if (snake.buffs.speed <= 0 && snake.wantBoost && snake.energy > 0) {
        snake.energy = Math.max(0, snake.energy - cfg.ENERGY_DRAIN_PER_SEC * dt);
        if (snake.energy <= 0) snake.boosting = false;
      } else if (!snake.wantBoost) {
        snake.boosting = snake.buffs.speed > 0;
      }
    }
  }

  function stepSnake(snake) {
    if (snake.nextDirQueue.length > 0) {
      var cand = snake.nextDirQueue.shift();
      if (!g.SC.util.isOpposite(cand, snake.dir)) {
        snake.dir = cand;
      }
    }
    if (snake.dir.dx !== 0) {
      snake.facingX = snake.dir.dx < 0 ? -1 : 1;
    }

    snake.prevCells = snake.cells.map(function (c) { return { x: c.x, y: c.y }; });

    var head = snake.cells[0];
    var newHead = { x: head.x + snake.dir.dx, y: head.y + snake.dir.dy };
    snake.cells.unshift(newHead);

    if (snake.pendingGrowth > 0) {
      snake.pendingGrowth--;
      var lastPrev = snake.prevCells[snake.prevCells.length - 1];
      snake.prevCells.push({ x: lastPrev.x, y: lastPrev.y });
    } else {
      snake.cells.pop();
    }
  }

  g.SC.snake = {
    createSnake: createSnake,
    resetSnakeCells: resetSnakeCells,
    queueDirection: queueDirection,
    getEffectiveSpeed: getEffectiveSpeed,
    updateTimers: updateTimers,
    stepSnake: stepSnake
  };
})(typeof window !== 'undefined' ? window : globalThis);
