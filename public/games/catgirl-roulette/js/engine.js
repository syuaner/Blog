(function (root) {
  const SS = (root.SS = root.SS || {});

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function weightedPick(entries, rng) {
    let total = 0;
    for (let i = 0; i < entries.length; i++) total += entries[i].weight;
    let r = rng() * total;
    for (let i = 0; i < entries.length; i++) {
      r -= entries[i].weight;
      if (r <= 0) return entries[i].key;
    }
    return entries[entries.length - 1].key;
  }

  function shuffleInPlace(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function createEngine() {
    let rng = mulberry32(1);
    let uidCounter = 1;
    let state = null;
    let pendingWinBonus = false;
    let lastOutcome = null;
    let completedDuels = 0;

    function getStarsPerRound(duelIndex) {
      const arr = SS.CONFIG.starsPerDuel || [3, 3, 3, 4];
      return arr[Math.min(duelIndex, arr.length - 1)];
    }

    function drawCardId() {
      const weights = SS.CONFIG.cardWeights;
      const entries = Object.keys(weights).map(function (k) {
        return { key: k, weight: weights[k] };
      });
      return weightedPick(entries, rng);
    }

    function drawCards(count) {
      const drawn = [];
      const drawnIndices = [];
      for (let i = 0; i < count; i++) {
        const cid = drawCardId();
        drawnIndices.push(state.player.hand.length);
        state.player.hand.push(cid);
        drawn.push(cid);
      }
      state.lastDrawn = drawn.slice();
      state.lastDrawnIndices = drawnIndices;
      return drawn;
    }

    function pickSpecialRule(duelNum) {
      const every = SS.CONFIG.specialRuleEvery || 3;
      if (duelNum % every !== 0) return null;
      const pool = (SS.CONFIG.specialRules || []).filter(function (r) {
        return duelNum >= (r.minDuel || 1);
      });
      if (pool.length === 0) return null;
      return pool[Math.floor(rng() * pool.length)];
    }

    function generateRoundStars(count) {
      const cfg = SS.CONFIG;
      const starDefs = cfg.stars;
      const duelNum = state.duelIndex + 1;
      const thiefActive = state.specialRule && state.specialRule.id === "gemini_thief";
      const carbonAllowed = !thiefActive && duelNum >= (cfg.carbonMinDuel || 1);
      const hydrogenAllowed = !thiefActive && duelNum >= (cfg.hydrogenMinDuel || 1);

      const entries = Object.keys(starDefs)
        .filter(function (k) {
          if (k === "carbon" && !carbonAllowed) return false;
          if (k === "hydrogen" && !hydrogenAllowed) return false;
          return true;
        })
        .map(function (k) {
          let w = starDefs[k].weight;
          if (k === "carbon" && state.playerBaseLimit < (cfg.carbonLowLimitThreshold || 0)) {
            w = cfg.carbonLowWeight != null ? cfg.carbonLowWeight : w;
          }
          return { key: k, weight: w };
        });

      let types = [];
      let attempts = 0;
      while (attempts < 50) {
        types = [];
        for (let i = 0; i < count; i++) {
          types.push(weightedPick(entries, rng));
        }
        const distinct = new Set(types).size;
        if (distinct >= Math.min(SS.CONFIG.minDistinctTypes, count)) break;
        attempts++;
      }
      if (new Set(types).size < Math.min(SS.CONFIG.minDistinctTypes, count)) {
        const fallback = carbonAllowed ? "carbon" : "neon";
        types[types.length - 1] = types[0] === fallback ? "helium" : fallback;
      }

      const composition = types.slice();
      shuffleInPlace(types, rng);

      const table = types.map(function (t) {
        return {
          uid: uidCounter++,
          type: t,
          mult: 1,
          revealed: false,
          destroyed: false,
          forFam: false,
        };
      });

      return { composition, table };
    }

    function newGame(seed) {
      const s = seed != null ? Number(seed) : Math.floor(Math.random() * 0xffffffff);
      rng = mulberry32(isNaN(s) ? 1 : s);
      uidCounter = 1;
      pendingWinBonus = false;
      lastOutcome = null;
      completedDuels = 0;
      const g = SS.CONFIG.growth;

      state = {
        phase: "title",
        seed: s,
        duelIndex: 0,
        roundIndex: 0,
        lives: SS.CONFIG.lives,
        wins: 0,
        playerBaseLimit: g.playerStart,
        famBaseLimit: g.famStart,
        specialRule: null,
        duelFlags: { bigOneBounced: false },
        lastDrawn: [],
        lastDrawnIndices: [],
        player: {
          value: 0,
          limit: g.playerStart,
          hand: [],
        },
        fam: {
          value: 0,
          limit: g.famStart,
        },
        table: [],
        flags: {
          bell: false,
          twohandUid: null,
          gamblerGain: 0,
          gamblerBonusDraw: false,
        },
      };
      return [{ type: "newGame", seed: s }];
    }

    function startDuel() {
      const cfg = SS.CONFIG;
      const duelNum = state.duelIndex + 1;
      const starsCount = getStarsPerRound(state.duelIndex);
      state.roundIndex = 0;
      state.player.value = 0;
      state.player.limit = state.playerBaseLimit;
      state.player.hand = [];
      state.fam.value = 0;
      state.fam.limit = state.famBaseLimit;
      state.table = [];
      state.specialRule = pickSpecialRule(duelNum);
      state.duelFlags = { bigOneBounced: false };
      state.flags = { bell: false, twohandUid: null, gamblerGain: 0, gamblerBonusDraw: false };
      state.phase = "duelStart";
      state.lastDrawn = [];
      state.lastDrawnIndices = [];
      lastOutcome = null;

      const startCount = cfg.startHand + (pendingWinBonus ? cfg.winBonusCards : 0);
      pendingWinBonus = false;
      const drawn = drawCards(startCount);

      return [
        {
          type: "duelStart",
          duelIndex: state.duelIndex,
          famLimit: state.fam.limit,
          playerLimit: state.player.limit,
          starsPerRound: starsCount,
          specialRule: state.specialRule,
          drawn: drawn,
        },
      ];
    }

    function startRound() {
      const cfg = SS.CONFIG;
      const starsCount = getStarsPerRound(state.duelIndex);
      const prevGamblerBonus = !!(state.flags && state.flags.gamblerBonusDraw);
      state.roundIndex += 1;
      state.flags = { bell: false, twohandUid: null, gamblerGain: 0, gamblerBonusDraw: false };

      let drawn = [];
      if (state.roundIndex > 1) {
        drawn = drawCards(cfg.cardsPerRound + (prevGamblerBonus ? 1 : 0));
      } else {
        state.lastDrawn = [];
        state.lastDrawnIndices = [];
      }

      const gen = generateRoundStars(starsCount);
      state.table = gen.table;
      state.phase = state.player.hand.length > cfg.handMax ? "discard" : "playerTurn";

      return [
        {
          type: "roundStart",
          duelIndex: state.duelIndex,
          roundIndex: state.roundIndex,
          drawn: drawn,
          gamblerBonus: prevGamblerBonus,
          needDiscard: state.phase === "discard",
        },
        {
          type: "composition",
          types: gen.composition,
        },
        {
          type: "shuffle",
          count: state.table.length,
        },
      ];
    }

    function discardCard(handIndex) {
      if (!state || state.phase !== "discard") return { ok: false, events: [] };
      if (handIndex < 0 || handIndex >= state.player.hand.length) return { ok: false, events: [] };
      const removed = state.player.hand.splice(handIndex, 1)[0];
      // Update lastDrawnIndices after splice
      state.lastDrawnIndices = state.lastDrawnIndices
        .filter(function (idx) {
          return idx !== handIndex;
        })
        .map(function (idx) {
          return idx > handIndex ? idx - 1 : idx;
        });
      if (state.player.hand.length <= SS.CONFIG.handMax) {
        state.phase = "playerTurn";
        state.lastDrawnIndices = [];
      }
      return {
        ok: true,
        events: [
          {
            type: "discard",
            cardId: removed,
            remaining: state.player.hand.length,
            done: state.phase === "playerTurn",
          },
        ],
      };
    }

    function canUseCard(handIndex, targetUid) {
      if (!state || state.phase !== "playerTurn") return false;
      const cid = state.player.hand[handIndex];
      if (!cid) return false;
      const card = SS.Cards.get(cid);
      if (!card) return false;
      if (!SS.Cards.meetsMinRequirement(cid, state)) return false;
      return card.canUse(state, targetUid);
    }

    function useCard(handIndex, targetUid) {
      if (!canUseCard(handIndex, targetUid)) {
        return { ok: false, events: [] };
      }
      const cid = state.player.hand[handIndex];
      const card = SS.Cards.get(cid);
      state.player.hand.splice(handIndex, 1);

      const events = [{ type: "cardUsed", cardId: cid, cardName: card.name, targetUid: targetUid }];
      const effectEvents = card.apply(state, targetUid, rng);
      for (let i = 0; i < effectEvents.length; i++) {
        events.push(effectEvents[i]);
      }

      // Special Rule: 【赌·怪】每使用一张星诡牌自身星醉度+1（本轮最多+3，满+3轮末多摸一张牌）
      if (state.specialRule && state.specialRule.id === "gambler" && state.flags.gamblerGain < 3) {
        state.flags.gamblerGain += 1;
        state.player.value += 1;
        if (state.flags.gamblerGain >= 3) {
          state.flags.gamblerBonusDraw = true;
        }
        events.push({
          type: "gamblerTick",
          gain: state.flags.gamblerGain,
          bonusUnlocked: state.flags.gamblerBonusDraw,
          playerValue: state.player.value,
        });
      }

      return { ok: true, events: events };
    }

    function canPickStar(uid) {
      if (!state || state.phase !== "playerTurn") return false;
      const star = state.table.find(function (s) {
        return s.uid === uid;
      });
      if (!star || star.destroyed) return false;
      if (state.flags.twohandUid != null && star.uid === state.flags.twohandUid) return false;
      return true;
    }

    function pickStar(uid) {
      if (!canPickStar(uid)) {
        return { ok: false, events: [] };
      }
      state.phase = "resolving";
      const events = [];

      // 1. Player eats chosen star
      const playerStar = state.table.find(function (s) {
        return s.uid === uid;
      });
      playerStar.revealed = true;
      const pDelta = SS.Stars.getEffectiveValue(playerStar.type, playerStar.mult, state);
      state.player.value = Math.max(0, state.player.value + pDelta);
      events.push({
        type: "eat",
        who: "player",
        uid: playerStar.uid,
        starType: playerStar.type,
        mult: playerStar.mult,
        delta: pDelta,
        value: state.player.value,
      });

      // 2. Fam chooses from remaining alive stars
      const remaining = state.table.filter(function (s) {
        return !s.destroyed && s.uid !== playerStar.uid;
      });
      const famEatCount = state.flags.bell ? 2 : 1;
      const famPicks = SS.AI.chooseFamStars(state, remaining, famEatCount, rng);

      for (let i = 0; i < famPicks.length; i++) {
        const fStar = famPicks[i];
        fStar.revealed = true;
        const fDelta = SS.Stars.getEffectiveValue(fStar.type, fStar.mult, state);
        state.fam.value = Math.max(0, state.fam.value + fDelta);
        events.push({
          type: "eat",
          who: "fam",
          uid: fStar.uid,
          starType: fStar.type,
          mult: fStar.mult,
          delta: fDelta,
          value: state.fam.value,
        });
      }

      // Special Rule: 【大的要来了】首次打败猫猫需超出上限>=5，否则超出部分从上限倒扣
      if (
        state.specialRule &&
        state.specialRule.id === "big_one" &&
        !state.duelFlags.bigOneBounced &&
        state.fam.value >= state.fam.limit
      ) {
        const rawOver = state.fam.value - state.fam.limit;
        if (rawOver < 5) {
          const prevVal = state.fam.value;
          state.fam.value = Math.max(0, state.fam.limit - rawOver);
          state.duelFlags.bigOneBounced = true;
          events.push({
            type: "bounceback",
            prevValue: prevVal,
            newValue: state.fam.value,
            overflow: rawOver,
            famLimit: state.fam.limit,
          });
        }
      }

      // 3. Settle (bust = value >= limit)
      const pBust = state.player.value >= state.player.limit;
      const fBust = state.fam.value >= state.fam.limit;
      const overflow = state.fam.value - state.fam.limit;

      let outcome = "continue";
      const duelNum = state.duelIndex + 1;
      const minDuel = SS.CONFIG.ending1MinDuel || 1;
      const ending2Duel = SS.CONFIG.ending2Duel || 25;
      const ending1Unlocked = duelNum >= minDuel;
      let overdrunkLocked = false;

      if (pBust && fBust) {
        outcome = "draw";
        state.phase = "settled";
      } else if (fBust) {
        if (overflow >= SS.CONFIG.overdrunkMargin && ending1Unlocked) {
          outcome = "ending1";
          state.wins += 1;
          state.phase = "ending1";
        } else {
          if (overflow >= SS.CONFIG.overdrunkMargin && !ending1Unlocked) {
            overdrunkLocked = true;
          }
          outcome = "win";
          state.wins += 1;
          state.phase = "settled";
        }
      } else if (pBust) {
        state.lives = Math.max(0, state.lives - 1);
        if (state.lives <= 0) {
          outcome = "gameover";
          state.phase = "gameover";
        } else {
          outcome = "lose";
          state.phase = "settled";
        }
      } else {
        outcome = "continue";
        state.phase = "roundEnd";
      }

      // Ending 2: Reaching Duel 25 and finishing the duel triggers Ending 2 regardless of win/lose (unless Ending 1)
      if (outcome !== "continue" && outcome !== "ending1" && duelNum >= ending2Duel) {
        outcome = "ending2";
        state.phase = "ending2";
      }

      lastOutcome = outcome;
      events.push({
        type: "settle",
        outcome: outcome,
        overflow: overflow,
        overdrunkLocked: overdrunkLocked,
        ending1Unlocked: ending1Unlocked,
        playerValue: state.player.value,
        playerLimit: state.player.limit,
        famValue: state.fam.value,
        famLimit: state.fam.limit,
        lives: state.lives,
      });

      return { ok: true, events: events };
    }

    function continueAfterSettle() {
      if (!state) return [];
      if (state.phase === "roundEnd") {
        return startRound();
      }
      if (state.phase === "settled") {
        const g = SS.CONFIG.growth;
        completedDuels += 1;

        // Player limit growth (doubled on loss), capped at playerCap
        const pGain =
          lastOutcome === "lose" ? g.playerStep * g.playerLoseMult : g.playerStep;
        state.playerBaseLimit = Math.min(g.playerCap, state.playerBaseLimit + pGain);

        // Fam limit growth (higher milestone boost every 5 duels), capped at famCap
        const isMilestone = completedDuels % g.famMilestoneEvery === 0;
        const fGain = isMilestone ? g.famMilestoneStep : g.famStep;
        state.famBaseLimit = Math.min(g.famCap, state.famBaseLimit + fGain);

        // Advance duel index every duel so progression reaches Duel 5+ naturally
        state.duelIndex += 1;
        pendingWinBonus = lastOutcome === "win";

        return startDuel().concat(startRound());
      }
      return [];
    }

    // Debug helpers (?debug=1)
    function debugAddCard(cardId) {
      if (!state || !SS.Cards.get(cardId)) return false;
      const newIdx = state.player.hand.length;
      state.player.hand.push(cardId);
      state.lastDrawn = [cardId];
      if (state.phase === "playerTurn" && state.player.hand.length > SS.CONFIG.handMax) {
        state.phase = "discard";
        state.lastDrawnIndices = [newIdx];
      } else if (state.phase === "discard") {
        state.lastDrawnIndices.push(newIdx);
      }
      return true;
    }

    function debugSetFamValue(val) {
      if (!state) return;
      state.fam.value = Math.max(0, Number(val) || 0);
    }

    function debugTriggerEnding1() {
      if (!state) return [];
      state.fam.value = state.fam.limit + SS.CONFIG.overdrunkMargin;
      state.phase = "ending1";
      lastOutcome = "ending1";
      return [
        {
          type: "settle",
          outcome: "ending1",
          overflow: SS.CONFIG.overdrunkMargin,
          playerValue: state.player.value,
          playerLimit: state.player.limit,
          famValue: state.fam.value,
          famLimit: state.fam.limit,
          lives: state.lives,
        },
      ];
    }

    function debugTriggerEnding2() {
      if (!state) return [];
      state.duelIndex = Math.max(state.duelIndex, (SS.CONFIG.ending2Duel || 25) - 1);
      state.phase = "ending2";
      lastOutcome = "ending2";
      return [
        {
          type: "settle",
          outcome: "ending2",
          overflow: state.fam.value - state.fam.limit,
          playerValue: state.player.value,
          playerLimit: state.player.limit,
          famValue: state.fam.value,
          famLimit: state.fam.limit,
          lives: state.lives,
        },
      ];
    }

    function debugTriggerGameOver() {
      if (!state) return [];
      state.player.value = state.player.limit;
      state.lives = 0;
      state.phase = "gameover";
      lastOutcome = "gameover";
      return [
        {
          type: "settle",
          outcome: "gameover",
          overflow: state.fam.value - state.fam.limit,
          playerValue: state.player.value,
          playerLimit: state.player.limit,
          famValue: state.fam.value,
          famLimit: state.fam.limit,
          lives: 0,
        },
      ];
    }

    return {
      newGame: newGame,
      startDuel: startDuel,
      startRound: startRound,
      discardCard: discardCard,
      canUseCard: canUseCard,
      useCard: useCard,
      canPickStar: canPickStar,
      pickStar: pickStar,
      continueAfterSettle: continueAfterSettle,
      getState: function () {
        return state;
      },
      getRng: function () {
        return rng;
      },
      debugAddCard: debugAddCard,
      debugSetFamValue: debugSetFamValue,
      debugTriggerEnding1: debugTriggerEnding1,
      debugTriggerEnding2: debugTriggerEnding2,
      debugTriggerGameOver: debugTriggerGameOver,
    };
  }

  SS.Engine = {
    create: createEngine,
    mulberry32: mulberry32,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
