(function (g) {
  g.SC = g.SC || {};

  function createRng(seed) {
    let s = (seed == null ? Date.now() : seed) >>> 0;
    if (s === 0) s = 0x6d2b79f5;
    return function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  function pick(rng, arr) {
    if (!arr || arr.length === 0) return undefined;
    return arr[Math.floor(rng() * arr.length)];
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function manhattan(ax, ay, bx, by) {
    return Math.abs(ax - bx) + Math.abs(ay - by);
  }

  function keyOf(x, y) {
    return x + ',' + y;
  }

  function inBounds(x, y, cols, rows) {
    return x >= 0 && y >= 0 && x < cols && y < rows;
  }

  function isOpposite(a, b) {
    return a.dx + b.dx === 0 && a.dy + b.dy === 0;
  }

  g.SC.util = {
    createRng: createRng,
    randInt: randInt,
    pick: pick,
    clamp: clamp,
    lerp: lerp,
    manhattan: manhattan,
    keyOf: keyOf,
    inBounds: inBounds,
    isOpposite: isOpposite
  };
})(typeof window !== 'undefined' ? window : globalThis);
