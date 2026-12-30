(function (g) {
  g.SC = g.SC || {};

  var idCounter = 1;
  function nextId() {
    return idCounter++;
  }

  function createPig(x, y, kind, now, lifetime) {
    return {
      id: nextId(),
      x: x,
      y: y,
      fx: x,
      fy: y,
      kind: kind || 'normal', // 'normal' | 'golden' | 'debris'
      bornAt: now || 0,
      lifetime: lifetime || 0, // 0 = no expiry
      phase: (idCounter * 1.37) % (Math.PI * 2),
      bubbleTimer: 3 + ((idCounter * 2.13) % 7),
      bubbleShow: 0
    };
  }

  function createPowerup(x, y, type, now, lifetime) {
    return {
      id: nextId(),
      x: x,
      y: y,
      type: type, // 'speed' | 'shield' | 'magnet'
      bornAt: now || 0,
      lifetime: lifetime || 16,
      phase: (idCounter * 0.91) % (Math.PI * 2)
    };
  }

  function createBrickGroup(cells, now, warnTime, activeTime) {
    return {
      id: nextId(),
      cells: cells.map(function (c) { return { x: c.x, y: c.y }; }),
      bornAt: now || 0,
      warnTime: warnTime,
      activeTime: activeTime,
      state: 'warning' // 'warning' | 'active'
    };
  }

  function createSpikeBall(x, y, vx, vy) {
    return {
      id: nextId(),
      x: x,
      y: y,
      prevX: x,
      prevY: y,
      vx: vx, // -1 or 1
      vy: vy, // -1 or 1
      moveAccum: 0,
      angle: 0,
      alive: true
    };
  }

  function createFloatingText(x, y, text, color, duration) {
    return {
      x: x,
      y: y,
      text: text,
      color: color || '#ffffff',
      age: 0,
      duration: duration || 0.9
    };
  }

  function createParticle(x, y, vx, vy, color, size, life, shape) {
    return {
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      color: color,
      size: size,
      age: 0,
      life: life,
      shape: shape || 'circle' // 'circle' | 'star' | 'zzz' | 'shard'
    };
  }

  g.SC.entities = {
    createPig: createPig,
    createPowerup: createPowerup,
    createBrickGroup: createBrickGroup,
    createSpikeBall: createSpikeBall,
    createFloatingText: createFloatingText,
    createParticle: createParticle
  };
})(typeof window !== 'undefined' ? window : globalThis);
