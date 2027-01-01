(function (root) {
  const SS = (root.SS = root.SS || {});

  function getAliveStars(state) {
    return state.table.filter(function (s) {
      return !s.destroyed;
    });
  }

  function findStar(state, uid) {
    for (let i = 0; i < state.table.length; i++) {
      if (state.table[i].uid === uid) return state.table[i];
    }
    return null;
  }

  function getMinRequirement(cardId, state) {
    const base = (SS.CONFIG.cardMinReq && SS.CONFIG.cardMinReq[cardId]) || { who: "player", min: 0 };
    let min = base.min;
    if (state && state.specialRule && state.specialRule.id === "drunk_or_bust") {
      min += base.who === "fam" ? 2 : 5;
    }
    return { who: base.who, min: min };
  }

  function meetsMinRequirement(cardId, state) {
    if (!state) return false;
    const req = getMinRequirement(cardId, state);
    if (req.who === "fam") {
      return state.fam.value >= req.min;
    }
    return state.player.value >= req.min;
  }

  const ICONS = {
    peek: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
    bless: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/></svg>`,
    bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
    hammer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4l6 6-4 4-6-6 4-4z"/><path d="M12 10L4 18l2 2 8-8"/></svg>`,
    icepick: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M4.93 4.93l14.14 14.14M2 12h20M4.93 19.07L19.07 4.93"/></svg>`,
    twohand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 11V6a2 2 0 0 1 4 0v4"/><path d="M11 10V5a2 2 0 0 1 4 0v6"/><path d="M15 11V7a2 2 0 0 1 4 0v7a6 6 0 0 1-6 6H9a5 5 0 0 1-5-5v-3a2 2 0 0 1 3-1.73"/></svg>`,
    coin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9 10h6M9 14h6"/></svg>`,
  };

  const CARDS = {
    peek: {
      id: "peek",
      name: "星轨透视",
      desc: "揭示目标星，并额外随机揭示 1 颗盖着的星",
      icon: ICONS.peek,
      needsTarget: true,
      canUse: function (state, targetUid) {
        const unrevealed = getAliveStars(state).filter(function (s) {
          return !s.revealed;
        });
        if (unrevealed.length === 0) return false;
        if (targetUid == null) return true;
        const t = findStar(state, targetUid);
        return !!(t && !t.destroyed && !t.revealed);
      },
      apply: function (state, targetUid, rng) {
        const events = [];
        const target = findStar(state, targetUid);
        if (target && !target.destroyed && !target.revealed) {
          target.revealed = true;
          events.push({ type: "reveal", uid: target.uid, starType: target.type, mult: target.mult });
        }
        const extraCount = SS.CONFIG.cardParams.peekExtra || 0;
        for (let k = 0; k < extraCount; k++) {
          const rest = getAliveStars(state).filter(function (s) {
            return !s.revealed;
          });
          if (rest.length === 0) break;
          const idx = Math.floor(rng() * rest.length);
          const pick = rest[idx];
          pick.revealed = true;
          events.push({ type: "reveal", uid: pick.uid, starType: pick.type, mult: pick.mult, extra: true });
        }
        return events;
      },
    },

    bless: {
      id: "bless",
      name: "星辉祝福",
      desc: "目标星倍率 ×3（可叠加，盖着的星也可使用）",
      icon: ICONS.bless,
      needsTarget: true,
      canUse: function (state, targetUid) {
        const alive = getAliveStars(state);
        if (alive.length === 0) return false;
        if (targetUid == null) return true;
        const t = findStar(state, targetUid);
        return !!(t && !t.destroyed);
      },
      apply: function (state, targetUid) {
        const target = findStar(state, targetUid);
        const factor = SS.CONFIG.cardParams.blessMult || 3;
        target.mult = (target.mult || 1) * factor;
        return [{ type: "bless", uid: target.uid, mult: target.mult }];
      },
    },

    bell: {
      id: "bell",
      name: "错乱之钟",
      desc: "本轮极其猫必须吃 2 颗星（每轮限 1 次）",
      icon: ICONS.bell,
      needsTarget: false,
      canUse: function (state) {
        return !state.flags.bell && getAliveStars(state).length >= 3;
      },
      apply: function (state) {
        state.flags.bell = true;
        return [{ type: "bell" }];
      },
    },

    hammer: {
      id: "hammer",
      name: "碎星锤",
      desc: "摧毁并揭示目标星（桌面存活星 ≥ 3 时可用）",
      icon: ICONS.hammer,
      needsTarget: true,
      canUse: function (state, targetUid) {
        const minAlive = SS.CONFIG.cardParams.hammerMinAlive || 3;
        const alive = getAliveStars(state);
        if (alive.length < minAlive) return false;
        if (targetUid == null) return true;
        const t = findStar(state, targetUid);
        return !!(t && !t.destroyed);
      },
      apply: function (state, targetUid) {
        const target = findStar(state, targetUid);
        target.destroyed = true;
        target.revealed = true;
        if (state.flags.twohandUid === target.uid) {
          state.flags.twohandUid = null;
          target.forFam = false;
        }
        return [
          {
            type: "destroy",
            uid: target.uid,
            starType: target.type,
            mult: target.mult,
          },
        ];
      },
    },

    icepick: {
      id: "icepick",
      name: "冷静冰锥",
      desc: "自身星醉度 −10（最低 0），上限 −3（最低 8）",
      icon: ICONS.icepick,
      needsTarget: false,
      canUse: function (state) {
        return meetsMinRequirement("icepick", state);
      },
      apply: function (state) {
        const p = SS.CONFIG.cardParams;
        const prevVal = state.player.value;
        const prevLim = state.player.limit;
        state.player.value = Math.max(0, state.player.value - p.icepickReduce);
        state.player.limit = Math.max(SS.CONFIG.minLimit, state.player.limit - p.icepickLimitCost);
        return [
          {
            type: "icepick",
            valueDelta: state.player.value - prevVal,
            limitDelta: state.player.limit - prevLim,
            playerValue: state.player.value,
            playerLimit: state.player.limit,
          },
        ];
      },
    },

    twohand: {
      id: "twohand",
      name: "双手奉上",
      desc: "指定 1 颗星让极其猫必吃（每轮限 1 次，你不能吃它）",
      icon: ICONS.twohand,
      needsTarget: true,
      canUse: function (state, targetUid) {
        if (state.flags.twohandUid != null) return false;
        const alive = getAliveStars(state);
        if (alive.length < 2) return false;
        if (targetUid == null) return true;
        const t = findStar(state, targetUid);
        return !!(t && !t.destroyed);
      },
      apply: function (state, targetUid) {
        const target = findStar(state, targetUid);
        state.flags.twohandUid = target.uid;
        target.forFam = true;
        return [{ type: "twohand", uid: target.uid }];
      },
    },

    coin: {
      id: "coin",
      name: "天堂地狱",
      desc: "50% 变为 Hydrogen (−3)，50% 变为当前最高烈度星（Carbon / 前3场为 Neon），保留倍率并揭示",
      icon: ICONS.coin,
      needsTarget: true,
      canUse: function (state, targetUid) {
        const alive = getAliveStars(state);
        if (alive.length === 0) return false;
        if (targetUid == null) return true;
        const t = findStar(state, targetUid);
        return !!(t && !t.destroyed);
      },
      apply: function (state, targetUid, rng) {
        const target = findStar(state, targetUid);
        const duelNum = state.duelIndex + 1;
        const thiefActive = state.specialRule && state.specialRule.id === "gemini_thief";
        const carbonAllowed = !thiefActive && duelNum >= (SS.CONFIG.carbonMinDuel || 1);
        const hydrogenAllowed = !thiefActive && duelNum >= (SS.CONFIG.hydrogenMinDuel || 1);
        const highType = carbonAllowed ? "carbon" : "neon";
        const lowType = hydrogenAllowed ? "hydrogen" : "helium";
        const newType = rng() < 0.5 ? lowType : highType;
        target.type = newType;
        target.revealed = true;
        return [
          {
            type: "reveal",
            uid: target.uid,
            starType: target.type,
            mult: target.mult,
            fromCoin: true,
          },
        ];
      },
    },
  };

  SS.Cards = {
    DEFS: CARDS,
    LIST: Object.keys(CARDS),
    get: function (id) {
      return CARDS[id];
    },
    getMinRequirement: getMinRequirement,
    meetsMinRequirement: meetsMinRequirement,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
