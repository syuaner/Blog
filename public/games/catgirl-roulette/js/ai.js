(function (root) {
  const SS = (root.SS = root.SS || {});

  function chooseFamStars(state, remainingStars, count, rng) {
    const pool = remainingStars.slice();
    const chosen = [];

    // If twohand specified a star and it's in the pool, fam MUST eat it first
    if (state.flags.twohandUid != null) {
      const idx = pool.findIndex(function (s) {
        return s.uid === state.flags.twohandUid;
      });
      if (idx !== -1) {
        chosen.push(pool.splice(idx, 1)[0]);
      }
    }

    while (chosen.length < count && pool.length > 0) {
      const rIdx = Math.floor(rng() * pool.length);
      chosen.push(pool.splice(rIdx, 1)[0]);
    }

    return chosen;
  }

  SS.AI = {
    chooseFamStars: chooseFamStars,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
