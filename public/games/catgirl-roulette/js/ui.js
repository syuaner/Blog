(function (root) {
  const SS = (root.SS = root.SS || {});

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function pickLine(key) {
    const arr = SS.CONFIG.texts.lines[key] || [];
    if (arr.length === 0) return "";
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function createCandleSVG(lit) {
    return (
      `<svg class="candle-icon${lit ? "" : " out"}" viewBox="0 0 24 28" aria-hidden="true">` +
      (lit
        ? `<path d="M12 1C14.5 4.2 15.2 6.8 12 9.4C8.8 6.8 9.5 4.2 12 1Z" fill="#ffd966"/>` +
          `<path d="M12 3.8C13.2 5.4 13.4 6.8 12 8.2C10.6 6.8 10.8 5.4 12 3.8Z" fill="#ff6b6b"/>`
        : "") +
      `<rect x="8" y="10" width="8" height="15" rx="2" fill="${lit ? "#f6ecff" : "#5a5270"}" stroke="#1a1030" stroke-width="1.5"/>` +
      `<rect x="6" y="24" width="12" height="3" rx="1.2" fill="#8b6cc9"/>` +
      `</svg>`
    );
  }

  function createUI(engine, opts) {
    opts = opts || {};
    const debugMode = !!opts.debugMode;
    const seedParam = opts.seed;

    const el = {
      stage: document.getElementById("stage"),
      famA: document.getElementById("fam-sprite-a"),
      famB: document.getElementById("fam-sprite-b"),
      dialogueText: document.getElementById("dialogue-text"),
      compBar: document.getElementById("composition-bar"),
      compPills: document.getElementById("comp-pills"),
      roundFlags: document.getElementById("round-flags"),
      starRow: document.getElementById("star-row"),
      btnEatConfirm: document.getElementById("btn-eat-confirm"),
      btnCancelTarget: document.getElementById("btn-cancel-target"),
      targetHint: document.getElementById("target-hint"),
      fxLayer: document.getElementById("fx-layer"),
      cardCutin: document.getElementById("card-cutin"),
      cutinIcon: document.getElementById("cutin-icon"),
      cutinName: document.getElementById("cutin-name"),
      cutinDesc: document.getElementById("cutin-desc"),
      drawShowcase: document.getElementById("draw-showcase"),
      drawShowcaseCards: document.getElementById("draw-showcase-cards"),
      settleBanner: document.getElementById("settle-banner"),
      settleBannerEn: document.getElementById("settle-banner-en"),
      settleBannerZh: document.getElementById("settle-banner-zh"),
      settleBannerSub: document.getElementById("settle-banner-sub"),
      famHud: document.getElementById("fam-hud"),
      famMeterNum: document.getElementById("fam-meter-num"),
      famBarFill: document.getElementById("fam-bar-fill"),
      famLimitMarker: document.getElementById("fam-limit-marker"),
      famOverdrunkZone: document.getElementById("fam-overdrunk-zone"),
      playerHud: document.getElementById("player-hud"),
      playerMeterNum: document.getElementById("player-meter-num"),
      playerBarFill: document.getElementById("player-bar-fill"),
      livesCandles: document.getElementById("lives-candles"),
      roundPill: document.getElementById("round-pill"),
      specialRulePill: document.getElementById("special-rule-pill"),
      handTray: document.getElementById("hand-tray"),
      btnRules: document.getElementById("btn-rules"),
      btnTitleRules: document.getElementById("btn-title-rules"),
      btnRulesClose: document.getElementById("btn-rules-close"),
      rulesModal: document.getElementById("rules-modal"),
      rulesList: document.getElementById("rules-list"),
      btnLogToggle: document.getElementById("btn-log-toggle"),
      btnLogClose: document.getElementById("btn-log-close"),
      logDrawer: document.getElementById("log-drawer"),
      logList: document.getElementById("log-list"),
      btnMute: document.getElementById("btn-mute"),
      titleScreen: document.getElementById("title-screen"),
      btnStart: document.getElementById("btn-start"),
      specialRuleModal: document.getElementById("special-rule-modal"),
      specialRuleModalTitle: document.getElementById("special-rule-modal-title"),
      specialRuleModalDesc: document.getElementById("special-rule-modal-desc"),
      btnSpecialRuleConfirm: document.getElementById("btn-special-rule-confirm"),
      settleModal: document.getElementById("settle-modal"),
      settleTitle: document.getElementById("settle-title"),
      settleDesc: document.getElementById("settle-desc"),
      settleStats: document.getElementById("settle-stats"),
      btnSettleContinue: document.getElementById("btn-settle-continue"),
      ending1Screen: document.getElementById("ending1-screen"),
      ending1Title: document.getElementById("ending1-title"),
      ending1Epilogue: document.getElementById("ending1-epilogue"),
      btnEnding1Restart: document.getElementById("btn-ending1-restart"),
      ending2Screen: document.getElementById("ending2-screen"),
      ending2Title: document.getElementById("ending2-title"),
      ending2Quote: document.getElementById("ending2-quote"),
      ending2Epilogue: document.getElementById("ending2-epilogue"),
      btnEnding2Restart: document.getElementById("btn-ending2-restart"),
      gameoverScreen: document.getElementById("gameover-screen"),
      gameoverTitle: document.getElementById("gameover-title"),
      gameoverDesc: document.getElementById("gameover-desc"),
      btnGameoverRestart: document.getElementById("btn-gameover-restart"),
      debugPanel: document.getElementById("debug-panel"),
      debugCards: document.getElementById("debug-cards"),
      debugFamVal: document.getElementById("debug-fam-val"),
      debugSetFam: document.getElementById("debug-set-fam"),
      debugEnding1: document.getElementById("debug-ending1"),
      debugEnding2: document.getElementById("debug-ending2"),
      debugGameover: document.getElementById("debug-gameover"),
    };

    let activeSpriteSlot = "a";
    let currentSpriteKey = "bow";
    let busy = false;
    let selectedStarUid = null;
    let targetingCardIndex = null;
    let lastComposition = [];

    function fitStage() {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scale = Math.min(vw / 1280, vh / 720);
      el.stage.style.setProperty("--stage-scale", "scale(" + scale + ")");
      el.stage.style.transform = "scale(" + scale + ")";
    }

    function setSprite(key) {
      if (!SS.CONFIG.sprites[key]) key = "idle";
      if (key === currentSpriteKey) return;
      currentSpriteKey = key;
      const nextImg = activeSpriteSlot === "a" ? el.famB : el.famA;
      const prevImg = activeSpriteSlot === "a" ? el.famA : el.famB;
      activeSpriteSlot = activeSpriteSlot === "a" ? "b" : "a";

      nextImg.src = SS.CONFIG.sprites[key];
      nextImg.classList.remove("bounce");
      void nextImg.offsetWidth;
      nextImg.classList.add("active", "bounce");
      prevImg.classList.remove("active");
    }

    function getBaseMoodSprite(state) {
      if (!state || state.phase === "title") return "bow";
      const ratio = state.fam.value / Math.max(1, state.fam.limit);
      if (ratio < 0.4) return "idle";
      if (ratio < 0.75) return "tipsy";
      return "drunk";
    }

    function setDialogue(text) {
      el.dialogueText.textContent = text;
    }

    function addLog(text) {
      const li = document.createElement("li");
      li.textContent = text;
      el.logList.prepend(li);
      while (el.logList.children.length > 40) {
        el.logList.removeChild(el.logList.lastChild);
      }
    }

    function triggerShake() {
      el.stage.classList.remove("shake");
      void el.stage.offsetWidth;
      el.stage.classList.add("shake");
    }

    function spawnFloatDelta(text, xPct, yPct, cls) {
      const node = document.createElement("div");
      node.className = "float-delta " + (cls || "pos");
      node.textContent = text;
      node.style.left = xPct + "%";
      node.style.top = yPct + "%";
      el.fxLayer.appendChild(node);
      setTimeout(function () {
        if (node.parentNode) node.parentNode.removeChild(node);
      }, 980);
    }

    function renderMeters(overrideVals) {
      const state = engine.getState();
      if (!state) return;
      overrideVals = overrideVals || {};

      const famVal = overrideVals.famValue != null ? overrideVals.famValue : state.fam.value;
      const playerVal = overrideVals.playerValue != null ? overrideVals.playerValue : state.player.value;

      // Fam meter with overdrunk zone
      const famMaxDisplay = state.fam.limit + SS.CONFIG.overdrunkMargin;
      const limitPct = (state.fam.limit / famMaxDisplay) * 100;
      const overPct = (SS.CONFIG.overdrunkMargin / famMaxDisplay) * 100;
      const famFillPct = Math.min(100, (famVal / famMaxDisplay) * 100);
      const minDuel = SS.CONFIG.ending1MinDuel || 1;
      const endingUnlocked = state.duelIndex + 1 >= minDuel;

      el.famMeterNum.textContent = famVal + " / " + state.fam.limit;
      el.famBarFill.style.width = famFillPct + "%";
      el.famLimitMarker.style.left = limitPct + "%";
      el.famOverdrunkZone.style.width = overPct + "%";
      el.famOverdrunkZone.classList.toggle("locked", !endingUnlocked);
      el.famOverdrunkZone.querySelector("span").textContent = endingUnlocked
        ? "超醉 +" + SS.CONFIG.overdrunkMargin
        : "第" + minDuel + "场解锁";

      // Player meter
      const pFillPct = Math.min(100, (playerVal / Math.max(1, state.player.limit)) * 100);
      el.playerMeterNum.textContent = playerVal + " / " + state.player.limit;
      el.playerBarFill.style.width = pFillPct + "%";

      // Lives candles
      let candlesHtml = "";
      for (let i = 0; i < SS.CONFIG.lives; i++) {
        candlesHtml += createCandleSVG(i < state.lives);
      }
      el.livesCandles.innerHTML = candlesHtml;

      el.roundPill.textContent =
        "第 " + (state.duelIndex + 1) + " 场 · 第 " + Math.max(1, state.roundIndex) + " 轮";

      if (state.specialRule && state.phase !== "title") {
        let extra = "";
        if (state.specialRule.id === "gambler") {
          extra = "（本轮 " + (state.flags.gamblerGain || 0) + "/3）";
        } else if (state.specialRule.id === "big_one") {
          extra = state.duelFlags.bigOneBounced ? "（已触发反弹）" : "（未破盾）";
        }
        el.specialRulePill.innerHTML =
          `<div class="sr-pill-title">特殊规则【${state.specialRule.name}】${extra}</div>` +
          `<div class="sr-pill-desc">${state.specialRule.desc}</div>`;
        el.specialRulePill.classList.remove("hidden");
      } else {
        el.specialRulePill.classList.add("hidden");
      }
    }

    function renderComposition() {
      const state = engine.getState();
      if (!state) return;

      const counts = {};
      for (let i = 0; i < lastComposition.length; i++) {
        const t = lastComposition[i];
        counts[t] = (counts[t] || 0) + 1;
      }

      const order = ["carbon", "neon", "helium", "hydrogen"];
      let html = "";
      for (let i = 0; i < order.length; i++) {
        const t = order[i];
        if (!counts[t]) continue;
        const def = SS.Stars.getStarDef(t);
        const baseVal = SS.Stars.getBaseValue(t, state);
        html +=
          `<div class="comp-pill c-${t}">` +
          `<span>${def.name} (${SS.Stars.formatSigned(baseVal)})</span>` +
          `<span class="comp-pill-count">×${counts[t]}</span>` +
          `</div>`;
      }
      el.compPills.innerHTML = html;

      let flagsHtml = "";
      if (state.flags.bell) {
        flagsHtml += `<span class="flag-pill">错乱之钟: 极其猫吃2颗</span>`;
      }
      if (state.flags.twohandUid != null) {
        flagsHtml += `<span class="flag-pill">双手奉上已指定</span>`;
      }
      el.roundFlags.innerHTML = flagsHtml;
    }

    function renderCompositionPreview(types) {
      const state = engine.getState();
      const order = { carbon: 0, neon: 1, helium: 2, hydrogen: 3 };
      const sorted = types.slice().sort(function (a, b) {
        return (order[a] || 0) - (order[b] || 0);
      });

      el.starRow.innerHTML = "";
      sorted.forEach(function (t) {
        const slot = document.createElement("div");
        slot.className = "star-slot disabled revealed-" + t;
        const def = SS.Stars.getStarDef(t);
        const badgeText = SS.Stars.getValueBadgeText(t, 1, false, state);
        slot.innerHTML =
          SS.Stars.renderStarSVG(t, { hidden: false, mult: 1, size: 74 }) +
          `<div class="star-value-badge" style="background:${def.badgeBg};color:${def.badgeColor}">${def.name} ${badgeText}</div>`;
        el.starRow.appendChild(slot);
      });
    }

    function renderTable(forceRevealAll, animOpts) {
      const state = engine.getState();
      if (!state) return;
      animOpts = animOpts || null;

      el.starRow.innerHTML = "";
      const activeCard =
        targetingCardIndex != null ? SS.Cards.get(state.player.hand[targetingCardIndex]) : null;

      state.table.forEach(function (star) {
        const slot = document.createElement("div");
        slot.className = "star-slot";
        slot.dataset.uid = String(star.uid);

        let isHidden;
        if (forceRevealAll) {
          isHidden = false;
        } else if (animOpts && animOpts.revealedUids) {
          isHidden = !animOpts.revealedUids.has(star.uid);
        } else {
          isHidden = !star.revealed;
        }

        if (star.destroyed) slot.classList.add("destroyed");
        if (!isHidden && !star.destroyed) {
          slot.classList.add("revealed-" + star.type);
        }
        if (animOpts && animOpts.eatenUids && animOpts.eatenUids.has(star.uid)) {
          slot.classList.add("eaten-gone");
        }
        if (animOpts && animOpts.spotlightUid === star.uid) {
          slot.classList.add("spotlight");
        }
        if (star.forFam && !star.destroyed) slot.classList.add("for-fam");

        let isValidTarget = false;
        if (activeCard && !busy) {
          isValidTarget = engine.canUseCard(targetingCardIndex, star.uid);
          if (isValidTarget) slot.classList.add("targetable");
          else slot.classList.add("disabled");
        } else {
          if (selectedStarUid === star.uid) slot.classList.add("selected");
          if (
            !star.destroyed &&
            (state.phase === "discard" || (!engine.canPickStar(star.uid) && state.phase === "playerTurn"))
          ) {
            slot.classList.add("disabled");
          }
        }

        let inner = "";
        if (star.forFam && !star.destroyed) {
          inner += `<div class="star-tag-top">极其猫必吃</div>`;
        } else if (star.destroyed) {
          inner += `<div class="star-tag-top" style="background:#555">已碎裂</div>`;
        }

        inner += SS.Stars.renderStarSVG(star.type, {
          hidden: isHidden,
          mult: star.mult,
          size: 74,
        });

        const badgeText = SS.Stars.getValueBadgeText(star.type, star.mult, isHidden, state);
        if (badgeText) {
          const def = SS.Stars.getStarDef(star.type);
          const bg = isHidden ? "#45237a" : def.badgeBg;
          const col = isHidden ? "#ffe28a" : def.badgeColor;
          const label = isHidden ? badgeText : def.name + " " + badgeText;
          inner += `<div class="star-value-badge" style="background:${bg};color:${col}">${label}</div>`;
        }

        if (debugMode && isHidden && !star.destroyed) {
          const def = SS.Stars.getStarDef(star.type);
          const baseVal = SS.Stars.getBaseValue(star.type, state);
          inner += `<span class="star-debug-tag">${def.name[0]}${SS.Stars.formatSigned(baseVal)}</span>`;
        }

        slot.innerHTML = inner;

        slot.addEventListener("click", function () {
          if (busy || state.phase !== "playerTurn") return;
          if (targetingCardIndex != null) {
            if (isValidTarget) {
              handlePlayCard(targetingCardIndex, star.uid);
            }
            return;
          }
          if (!engine.canPickStar(star.uid)) return;
          selectedStarUid = selectedStarUid === star.uid ? null : star.uid;
          renderTable(false);
          renderActionBar();
        });

        el.starRow.appendChild(slot);
      });
    }

    function renderActionBar() {
      const state = engine.getState();
      el.targetHint.classList.remove("discard-hint");
      if (!state || busy || (state.phase !== "playerTurn" && state.phase !== "discard")) {
        el.btnEatConfirm.classList.add("hidden");
        el.btnCancelTarget.classList.add("hidden");
        el.targetHint.classList.add("hidden");
        return;
      }

      if (state.phase === "discard") {
        const over = state.player.hand.length - SS.CONFIG.handMax;
        el.btnEatConfirm.classList.add("hidden");
        el.btnCancelTarget.classList.add("hidden");
        el.targetHint.classList.remove("hidden");
        el.targetHint.classList.add("discard-hint");
        el.targetHint.textContent =
          "手牌超出上限（" + state.player.hand.length + " / " + SS.CONFIG.handMax + "），请点击弃置 " + over + " 张手牌";
        return;
      }

      if (targetingCardIndex != null) {
        const card = SS.Cards.get(state.player.hand[targetingCardIndex]);
        el.btnEatConfirm.classList.add("hidden");
        el.btnCancelTarget.classList.remove("hidden");
        el.targetHint.classList.remove("hidden");
        el.targetHint.textContent = "请选择【" + card.name + "】的目标星星";
      } else {
        el.btnCancelTarget.classList.add("hidden");
        el.targetHint.classList.add("hidden");
        if (selectedStarUid != null) {
          el.btnEatConfirm.classList.remove("hidden");
        } else {
          el.btnEatConfirm.classList.add("hidden");
        }
      }
    }

    function renderHand() {
      const state = engine.getState();
      if (!state) return;

      el.handTray.innerHTML = "";
      const isDiscard = state.phase === "discard";
      const newSet = new Set(isDiscard ? state.lastDrawnIndices || [] : []);

      // Group identical cards into stacks (keep newly drawn cards separate in discard mode so player can see & discard them directly)
      const groups = [];
      const byId = {};
      state.player.hand.forEach(function (cid, idx) {
        if (isDiscard && newSet.has(idx)) {
          groups.push({ cid: cid, count: 1, firstIndex: idx, indices: [idx], isNew: true });
          return;
        }
        if (!byId[cid]) {
          byId[cid] = { cid: cid, count: 0, firstIndex: idx, indices: [], isNew: false };
          groups.push(byId[cid]);
        }
        byId[cid].count += 1;
        byId[cid].indices.push(idx);
      });

      groups.forEach(function (g) {
        const card = SS.Cards.get(g.cid);
        const btn = document.createElement("button");
        btn.className = "hand-card";
        if (g.count === 2) btn.classList.add("stacked");
        else if (g.count >= 3) btn.classList.add("stacked-many");
        if (g.isNew) btn.classList.add("new-drawn");

        const isActive =
          targetingCardIndex != null && g.indices.indexOf(targetingCardIndex) !== -1;
        if (isActive) btn.classList.add("active-card");

        if (isDiscard) {
          btn.classList.add("discard-mode");
          btn.disabled = busy;
        } else {
          const usable = !busy && engine.canUseCard(g.firstIndex, null);
          btn.disabled = !usable;
        }

        let badgeHtml = "";
        if (g.isNew) {
          badgeHtml += `<span class="card-new-tag">新牌 NEW</span>`;
        } else if (g.count > 1) {
          badgeHtml += `<span class="card-count-badge">×${g.count}</span>`;
        }
        if (isDiscard) {
          badgeHtml += `<span class="card-discard-tag">点击弃置</span>`;
        }

        const req = SS.Cards.getMinRequirement(g.cid, state);
        const reqMet = SS.Cards.meetsMinRequirement(g.cid, state);
        const reqText =
          req.who === "fam" ? "需猫猫 ≥ " + req.min : "需星醉 ≥ " + req.min;

        btn.innerHTML =
          badgeHtml +
          `<div class="card-top"><span class="card-icon">${card.icon}</span><span class="card-name">${card.name}</span></div>` +
          `<div class="card-desc">${card.desc}</div>` +
          `<div class="card-req${reqMet ? "" : " unmet"}">${reqText}</div>`;

        btn.addEventListener("click", function () {
          if (busy) return;
          if (isDiscard) {
            const res = engine.discardCard(g.firstIndex);
            if (res.ok) {
              SS.Audio.play("card");
              addLog("弃置了多余手牌：【" + card.name + "】");
              renderHand();
              renderTable(false);
              renderActionBar();
            }
            return;
          }
          if (!engine.canUseCard(g.firstIndex, null)) return;
          if (!card.needsTarget) {
            handlePlayCard(g.firstIndex, null);
          } else {
            if (isActive) {
              targetingCardIndex = null;
            } else {
              targetingCardIndex = g.firstIndex;
              selectedStarUid = null;
            }
            renderHand();
            renderTable(false);
            renderActionBar();
          }
        });

        el.handTray.appendChild(btn);
      });
    }

    function showGameHud(visible) {
      const method = visible ? "remove" : "add";
      el.famHud.classList[method]("hidden");
      el.playerHud.classList[method]("hidden");
      el.roundPill.classList[method]("hidden");
      el.compBar.classList[method]("hidden");
      el.handTray.classList[method]("hidden");
      el.btnLogToggle.classList[method]("hidden");
    }

    async function showCardCutIn(card) {
      el.cutinIcon.innerHTML = card.icon;
      el.cutinName.textContent = card.name;
      el.cutinDesc.textContent = card.desc;
      el.cardCutin.classList.remove("hidden");
      SS.Audio.play("card");
      await sleep(SS.getTiming("cardCutIn"));
      el.cardCutin.classList.add("hidden");
    }

    async function showDrawShowcase(cardIds) {
      if (!cardIds || cardIds.length === 0) return;
      el.drawShowcaseCards.innerHTML = cardIds
        .map(function (cid) {
          const c = SS.Cards.get(cid);
          return (
            `<div class="showcase-card-item">` +
            `<div class="cutin-icon">${c.icon}</div>` +
            `<div class="cutin-name">${c.name}</div>` +
            `<div class="cutin-desc">${c.desc}</div>` +
            `</div>`
          );
        })
        .join("");
      el.drawShowcase.classList.remove("hidden");
      SS.Audio.play("reveal");
      await sleep(SS.getTiming("drawShowcase"));
      el.drawShowcase.classList.add("hidden");
    }

    function showSpecialRuleModal(rule, btnText) {
      return new Promise(function (resolve) {
        el.specialRuleModalTitle.textContent = "【" + rule.name + "】";
        el.specialRuleModalDesc.textContent = rule.desc;
        el.btnSpecialRuleConfirm.textContent = btnText || "明白了，开始本场对决！";
        el.specialRuleModal.classList.remove("hidden");
        SS.Audio.play("reveal");

        function done() {
          el.specialRuleModal.classList.add("hidden");
          el.btnSpecialRuleConfirm.removeEventListener("click", done);
          window.removeEventListener("keydown", onKey);
          resolve();
        }
        function onKey(e) {
          if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
            e.preventDefault();
            done();
          }
        }
        el.btnSpecialRuleConfirm.addEventListener("click", done);
        window.addEventListener("keydown", onKey);
      });
    }

    async function playSettleBanner(theme, enText, zhText, subText) {
      el.settleBanner.className = "theme-" + theme;
      el.settleBannerEn.textContent = enText;
      el.settleBannerZh.textContent = zhText;
      el.settleBannerSub.textContent = subText || "";
      el.settleBanner.classList.remove("hidden");
      // Force restart animation
      void el.settleBanner.offsetWidth;
      await sleep(SS.getTiming("settleBanner"));
      el.settleBanner.classList.add("hidden");
    }

    async function playRoundIntro(events) {
      busy = true;
      selectedStarUid = null;
      targetingCardIndex = null;

      const duelEv = events.find(function (e) {
        return e.type === "duelStart";
      });
      if (duelEv && duelEv.specialRule) {
        addLog("【特殊规则】" + duelEv.specialRule.name + "：" + duelEv.specialRule.desc);
        renderMeters();
        await showSpecialRuleModal(duelEv.specialRule, "明白了，开始本场对决！");
      }

      const compEv = events.find(function (e) {
        return e.type === "composition";
      });
      if (compEv) lastComposition = compEv.types;

      const roundEv = events.find(function (e) {
        return e.type === "roundStart";
      });
      if (roundEv) {
        addLog("--- 第 " + (roundEv.duelIndex + 1) + " 场 · 第 " + roundEv.roundIndex + " 轮 ---");
        if (roundEv.gamblerBonus) {
          addLog("【赌·怪】奖励触发：本轮额外多摸 1 张牌！");
        }
        if (roundEv.drawn && roundEv.drawn.length > 0) {
          const names = roundEv.drawn.map(function (c) {
            return SS.Cards.get(c).name;
          });
          addLog("摸到星诡卡：" + names.join("、"));
        }
      }

      renderMeters();
      renderComposition();
      renderHand();
      renderActionBar();

      // Step 1: Show sorted composition preview face-up (does NOT leak final shuffled positions!)
      setSprite("cheers");
      const hasCarbon = lastComposition.indexOf("carbon") !== -1;
      setDialogue(pickLine(hasCarbon ? "roundStartCarbon" : "roundStart"));
      renderCompositionPreview(lastComposition);
      await sleep(SS.getTiming("revealComp"));

      // Step 2: Flip face-down & shuffle animation, then land on the truly shuffled state.table
      SS.Audio.play("shuffle");
      renderTable(false);
      const slots = el.starRow.querySelectorAll(".star-slot");
      slots.forEach(function (s, idx) {
        s.style.setProperty("--shuffle-dir", idx % 2 === 0 ? "1" : "-1");
        s.classList.add("shuffling");
      });
      await sleep(SS.getTiming("shuffle"));
      slots.forEach(function (s) {
        s.classList.remove("shuffling");
      });

      // Step 3: If hand exceeded handMax on draw, showcase the newly drawn card(s) before discard choice
      if (roundEv && roundEv.needDiscard && roundEv.drawn && roundEv.drawn.length > 0) {
        await showDrawShowcase(roundEv.drawn);
      }

      setSprite(getBaseMoodSprite(engine.getState()));
      busy = false;
      renderHand();
      renderTable(false);
      renderActionBar();
    }

    async function handlePlayCard(handIndex, targetUid) {
      const state = engine.getState();
      const cid = state.player.hand[handIndex];
      const card = SS.Cards.get(cid);
      busy = true;
      targetingCardIndex = null;
      selectedStarUid = null;
      renderActionBar();

      const res = engine.useCard(handIndex, targetUid);
      if (!res.ok) {
        busy = false;
        renderHand();
        renderTable(false);
        return;
      }

      addLog("你打出了【" + card.name + "】");
      await showCardCutIn(card);

      setSprite("shocked");
      setDialogue(pickLine("playerCard"));

      for (let i = 0; i < res.events.length; i++) {
        const ev = res.events[i];
        if (ev.type === "reveal") {
          SS.Audio.play("reveal");
          renderTable(false);
          const slot = el.starRow.querySelector('[data-uid="' + ev.uid + '"]');
          if (slot) slot.classList.add("flipping");
          const def = SS.Stars.getStarDef(ev.starType);
          addLog((ev.fromCoin ? "天堂地狱变为：" : "揭示星星：") + def.name + " (" + SS.Stars.formatSigned(def.value * ev.mult) + ")");
          await sleep(SS.getTiming("starFlip"));
        } else if (ev.type === "destroy") {
          SS.Audio.play("bigEat");
          triggerShake();
          const def = SS.Stars.getStarDef(ev.starType);
          addLog("碎星锤摧毁了 " + def.name + " (" + SS.Stars.formatSigned(def.value * ev.mult) + ")");
          renderTable(false);
          await sleep(SS.getTiming("starFlip"));
        } else if (ev.type === "icepick") {
          SS.Audio.play("reveal");
          spawnFloatDelta(SS.Stars.formatSigned(ev.valueDelta), 22, 82, "neg");
          addLog("冷静冰锥：自身星醉度 " + ev.valueDelta + "，上限 " + ev.limitDelta);
          renderMeters();
          await sleep(SS.getTiming("starFlip"));
        } else if (ev.type === "bless") {
          SS.Audio.play("reveal");
          addLog("星辉祝福：目标星倍率提升至 ×" + ev.mult);
          renderTable(false);
          await sleep(SS.getTiming("starFlip") * 0.7);
        } else if (ev.type === "bell") {
          SS.Audio.play("card");
          addLog("错乱之钟生效：本轮极其猫必须吃 2 颗星！");
        } else if (ev.type === "twohand") {
          SS.Audio.play("card");
          addLog("双手奉上：指定了极其猫本轮必吃的星星！");
        } else if (ev.type === "gamblerTick") {
          spawnFloatDelta("+1", 22, 82, "pos");
          addLog(
            "【赌·怪】出牌自身星醉度 +1（" +
              ev.gain +
              "/3）" +
              (ev.bonusUnlocked ? "，本轮结束将多摸 1 张牌！" : "")
          );
          renderMeters();
        }
      }

      renderMeters();
      renderComposition();
      renderTable(false);
      await sleep(SS.getTiming("cardReactHold"));
      setSprite(getBaseMoodSprite(engine.getState()));
      busy = false;
      renderHand();
      renderActionBar();
    }

    async function handleConfirmEat() {
      if (busy || selectedStarUid == null) return;
      const uid = selectedStarUid;
      const stateBefore = engine.getState();

      // Snapshot meters & already-revealed stars BEFORE pickStar mutates state
      let displayPlayerVal = stateBefore.player.value;
      let displayFamVal = stateBefore.fam.value;
      const animRevealedUids = new Set();
      const animEatenUids = new Set();
      stateBefore.table.forEach(function (s) {
        if (s.revealed) animRevealedUids.add(s.uid);
      });

      busy = true;
      selectedStarUid = null;
      targetingCardIndex = null;
      renderActionBar();
      renderHand();

      const res = engine.pickStar(uid);
      if (!res.ok) {
        busy = false;
        renderHand();
        renderTable(false);
        return;
      }

      for (let i = 0; i < res.events.length; i++) {
        const ev = res.events[i];
        if (ev.type === "eat") {
          const def = SS.Stars.getStarDef(ev.starType);
          const signed = SS.Stars.formatSigned(ev.delta);

          if (ev.who === "player") {
            // Step 1: Reveal & spotlight player's chosen star (meters stay at pre-eat values!)
            const wasHidden = !animRevealedUids.has(ev.uid);
            animRevealedUids.add(ev.uid);
            renderTable(false, {
              revealedUids: animRevealedUids,
              eatenUids: animEatenUids,
              spotlightUid: ev.uid,
            });
            if (wasHidden) {
              SS.Audio.play("reveal");
              const flipSlot = el.starRow.querySelector('[data-uid="' + ev.uid + '"]');
              if (flipSlot) flipSlot.classList.add("flipping");
            }
            setDialogue("你翻开了这颗星星——是 " + def.name + "（" + signed + "）！");
            await sleep(SS.getTiming("eatRevealHold"));

            // Step 2: Fly star to player FIRST, then update player meter AFTER eat animation finishes
            const slot = el.starRow.querySelector('[data-uid="' + ev.uid + '"]');
            if (slot) {
              slot.classList.remove("spotlight");
              slot.classList.add("eat-to-player");
            }
            if (ev.delta >= 9) {
              SS.Audio.play("bigEat");
              triggerShake();
              setSprite("smug");
              setDialogue(pickLine("playerEatHigh"));
            } else {
              SS.Audio.play("eat");
              setSprite("idle");
              setDialogue(pickLine("playerEatLow"));
            }
            await sleep(SS.getTiming("eatFly"));

            displayPlayerVal = ev.value;
            spawnFloatDelta(signed, 22, 82, ev.delta < 0 ? "neg" : ev.delta >= 9 ? "big" : "pos");
            addLog("你吃下了 " + def.name + " (" + signed + ")，当前星醉度 " + ev.value);
            renderMeters({ playerValue: displayPlayerVal, famValue: displayFamVal });

            animEatenUids.add(ev.uid);
            renderTable(false, {
              revealedUids: animRevealedUids,
              eatenUids: animEatenUids,
            });
            await sleep(SS.getTiming("betweenEats"));
          } else {
            // Step 3: Cat thinks, then reveals her chosen star (cat meter STILL at pre-eat value!)
            setSprite("cheers");
            setDialogue("轮到我挑一颗星星咯喵~");
            await sleep(SS.getTiming("famThink"));

            const wasHidden = !animRevealedUids.has(ev.uid);
            animRevealedUids.add(ev.uid);
            renderTable(false, {
              revealedUids: animRevealedUids,
              eatenUids: animEatenUids,
              spotlightUid: ev.uid,
            });
            if (wasHidden) {
              SS.Audio.play("reveal");
              const flipSlot = el.starRow.querySelector('[data-uid="' + ev.uid + '"]');
              if (flipSlot) flipSlot.classList.add("flipping");
            }
            setDialogue("极其猫翻开了 " + def.name + "（" + signed + "）！");
            await sleep(SS.getTiming("eatRevealHold"));

            // Step 4: Cat eats it — play fly animation FIRST, THEN increase cat meter!
            setSprite("eat");
            const slot = el.starRow.querySelector('[data-uid="' + ev.uid + '"]');
            if (slot) {
              slot.classList.remove("spotlight");
              slot.classList.add("eat-to-fam");
            }
            if (ev.delta >= 9) {
              SS.Audio.play("bigEat");
              triggerShake();
            } else {
              SS.Audio.play("eat");
            }
            await sleep(SS.getTiming("eatFly"));

            displayFamVal = ev.value;
            spawnFloatDelta(signed, 50, 32, ev.delta < 0 ? "neg" : ev.delta >= 9 ? "big" : "pos");
            addLog("极其猫吃下了 " + def.name + " (" + signed + ")，当前星醉度 " + ev.value);
            renderMeters({ playerValue: displayPlayerVal, famValue: displayFamVal });

            animEatenUids.add(ev.uid);
            renderTable(false, {
              revealedUids: animRevealedUids,
              eatenUids: animEatenUids,
            });
            await sleep(SS.getTiming("famEatHold"));

            // Step 5: Cat reaction pose + pause
            if (ev.delta < 0) {
              setSprite("smug");
              setDialogue(pickLine("famEatHydrogen"));
            } else if (ev.delta >= 9) {
              setSprite("shocked");
              setDialogue(pickLine("famEatHigh"));
            } else {
              setSprite(getBaseMoodSprite(engine.getState()));
              setDialogue(pickLine("famEatLow"));
            }
            await sleep(SS.getTiming("famReactHold"));
          }
        } else if (ev.type === "bounceback") {
          SS.Audio.play("reveal");
          triggerShake();
          setSprite("smug");
          displayFamVal = ev.newValue;
          spawnFloatDelta("反弹 → " + ev.newValue, 50, 28, "neg");
          setDialogue(
            "【大的要来了】哼哼，超出不到 5 点可打不倒我！星醉度从 " +
              ev.prevValue +
              " 倒扣回 " +
              ev.newValue +
              " 喵♪"
          );
          addLog("【大的要来了】触发反弹：极其猫星醉度 " + ev.prevValue + " → " + ev.newValue);
          renderMeters({ playerValue: displayPlayerVal, famValue: displayFamVal });
          await sleep(SS.getTiming("famReactHold"));
        } else if (ev.type === "settle") {
          renderMeters();
          await handleSettleEvent(ev);
        }
      }
    }

    async function handleSettleEvent(ev) {
      await sleep(SS.getTiming("settleDelay"));

      if (ev.outcome === "continue") {
        const nextEvents = engine.continueAfterSettle();
        await playRoundIntro(nextEvents);
        return;
      }

      if (ev.outcome === "ending1") {
        SS.Audio.play("ending");
        triggerShake();
        setSprite("drunk");
        setDialogue(pickLine("ending1Trigger"));
        addLog("【结局一触发】极其猫星醉度溢出 +" + ev.overflow + "！");
        await sleep(SS.getTiming("settleReactHold"));
        await playSettleBanner("ending1", "OVERDRUNK", "星满溢出！", "极其猫彻底被星光灌醉了……");
        showEnding1();
        busy = false;
        return;
      }

      if (ev.outcome === "ending2") {
        SS.Audio.play("ending");
        triggerShake();
        setSprite("drunk");
        setDialogue(SS.CONFIG.texts.ending2.quote);
        addLog("【结局二触发】第 " + (SS.CONFIG.ending2Duel || 25) + " 场结束，星星被吃光了！");
        await sleep(SS.getTiming("settleReactHold"));
        await playSettleBanner("ending2", "STAR DEPLETED", "星星被吃完了！", "酒馆的星星库存彻底告罄……");
        showEnding2();
        busy = false;
        return;
      }

      if (ev.outcome === "gameover") {
        SS.Audio.play("bust");
        triggerShake();
        setSprite("laugh");
        setDialogue(pickLine("famWin"));
        addLog("【失败】蜡烛耗尽，游戏结束。");
        await sleep(SS.getTiming("settleReactHold"));
        await playSettleBanner("lose", "GAME OVER", "烛火熄灭", "你在璀璨的星醉中倒下了……");
        showGameOver();
        busy = false;
        return;
      }

      // Settlement reaction hold -> cut-in animation -> modal
      SS.Audio.play("bust");
      triggerShake();
      const state = engine.getState();
      const g = SS.CONFIG.growth;
      const nextDuelNum = state.duelIndex + 2;
      const pGainRaw = ev.outcome === "lose" ? g.playerStep * g.playerLoseMult : g.playerStep;
      const nextPLim = Math.min(g.playerCap, state.playerBaseLimit + pGainRaw);
      const actualPGain = nextPLim - state.playerBaseLimit;
      const isMilestone = (state.duelIndex + 1) % g.famMilestoneEvery === 0;
      const fGainRaw = isMilestone ? g.famMilestoneStep : g.famStep;
      const nextFLim = Math.min(g.famCap, state.famBaseLimit + fGainRaw);
      const actualFGain = nextFLim - state.famBaseLimit;

      let pTag;
      if (actualPGain <= 0) {
        pTag = " (已达上限)";
      } else if (nextPLim >= g.playerCap) {
        pTag = " (+" + actualPGain + "·已达上限)";
      } else {
        pTag = ev.outcome === "lose" ? " (失利双倍+" + actualPGain + ")" : " (+" + actualPGain + ")";
      }

      let fTag;
      if (actualFGain <= 0) {
        fTag = " (已达上限)";
      } else if (nextFLim >= g.famCap) {
        fTag = " (+" + actualFGain + "·已达上限)";
      } else {
        fTag = isMilestone ? " (5场大涨+" + actualFGain + ")" : " (+" + actualFGain + ")";
      }

      const growthHint = "下场上限：你 " + nextPLim + pTag + " ｜ 极其猫 " + nextFLim + fTag;

      if (ev.outcome === "win") {
        setSprite("pout");
        setDialogue(pickLine("playerWin"));
        await sleep(SS.getTiming("settleReactHold"));
        await playSettleBanner("win", "VICTORY", "对决胜利！", "极其猫星醉爆表 · 迈向第 " + nextDuelNum + " 场");
        el.settleTitle.textContent = "对决胜利！";
        if (ev.overdrunkLocked) {
          el.settleDesc.textContent =
            "极其猫已经超醉（超出上限 " +
            ev.overflow +
            " 点），但本场只是热身！从第 " +
            (SS.CONFIG.ending1MinDuel || 1) +
            " 场对决起灌至超醉即可触发【结局一】！下场起手多拿 1 张卡。";
        } else if (!ev.ending1Unlocked) {
          el.settleDesc.textContent =
            "极其猫星醉爆表了！从第 " +
            (SS.CONFIG.ending1MinDuel || 1) +
            " 场起将其灌至超出上限 " +
            SS.CONFIG.overdrunkMargin +
            " 点可触发【结局一】。下场起手多拿 1 张卡。";
        } else {
          el.settleDesc.textContent =
            "极其猫星醉爆表了（超出上限 " +
            ev.overflow +
            " 点，还差 " +
            (SS.CONFIG.overdrunkMargin - ev.overflow) +
            " 点触发结局一）！下场起手多拿 1 张卡。";
        }
        addLog("对决胜利！进入第 " + nextDuelNum + " 场。");
      } else if (ev.outcome === "lose") {
        setSprite("laugh");
        setDialogue(pickLine("famWin"));
        await sleep(SS.getTiming("settleReactHold"));
        await playSettleBanner("lose", "BUSTED", "星醉倒下……", "熄灭一根蜡烛 · 剩余 " + ev.lives + " 根");
        el.settleTitle.textContent = "星醉倒下……";
        el.settleDesc.textContent =
          "你的星醉度达到上限，熄灭了一根蜡烛！剩余蜡烛：" + ev.lives + "。作为失利补偿，下场你的上限双倍成长！";
        addLog("本场失利，剩余蜡烛 " + ev.lives + "。");
      } else {
        setSprite("shocked");
        setDialogue(pickLine("draw"));
        await sleep(SS.getTiming("settleReactHold"));
        await playSettleBanner("draw", "DRAW", "同归于尽", "双方同时星醉爆表 · 不扣蜡烛");
        el.settleTitle.textContent = "同归于尽 · 平局";
        el.settleDesc.textContent = "双方同时达到星醉上限！不扣蜡烛，双方上限照常成长后进入下一场。";
        addLog("双方同爆，平局进入下场。");
      }

      el.settleStats.innerHTML =
        `<span>你: ${ev.playerValue}/${ev.playerLimit}</span>` +
        `<span>极其猫: ${ev.famValue}/${ev.famLimit}</span>` +
        `<span>${growthHint}</span>`;
      el.settleModal.classList.remove("hidden");
      busy = false;
    }

    function showEnding1() {
      const e1 = SS.CONFIG.texts.ending1;
      el.ending1Title.textContent = e1.title;
      el.ending1Epilogue.innerHTML = e1.epilogue
        .map(function (line) {
          return "<p>" + line + "</p>";
        })
        .join("");
      el.ending1Screen.classList.remove("hidden");
    }

    function showEnding2() {
      const e2 = SS.CONFIG.texts.ending2;
      el.ending2Title.textContent = e2.title;
      el.ending2Quote.textContent = e2.quote;
      el.ending2Epilogue.innerHTML = e2.epilogue
        .map(function (line) {
          return "<p>" + line + "</p>";
        })
        .join("");
      el.ending2Screen.classList.remove("hidden");
    }

    function showGameOver() {
      const go = SS.CONFIG.texts.gameOver;
      el.gameoverTitle.textContent = go.title;
      el.gameoverDesc.textContent = go.desc;
      el.gameoverScreen.classList.remove("hidden");
    }

    async function startNewRun() {
      el.titleScreen.classList.add("hidden");
      el.settleModal.classList.add("hidden");
      el.ending1Screen.classList.add("hidden");
      el.ending2Screen.classList.add("hidden");
      el.gameoverScreen.classList.add("hidden");
      el.logList.innerHTML = "";

      engine.newGame(seedParam);
      showGameHud(true);
      const events = engine.startDuel().concat(engine.startRound());
      await playRoundIntro(events);
    }

    function initDebugPanel() {
      if (!debugMode) return;
      el.debugPanel.classList.remove("hidden");
      el.debugCards.innerHTML = "";
      SS.Cards.LIST.forEach(function (cid) {
        const card = SS.Cards.get(cid);
        const btn = document.createElement("button");
        btn.className = "mini-btn";
        btn.textContent = "+" + card.name.slice(0, 2);
        btn.title = "添加 " + card.name;
        btn.addEventListener("click", async function () {
          if (busy) return;
          engine.debugAddCard(cid);
          const st = engine.getState();
          renderHand();
          renderTable(false);
          renderActionBar();
          if (st.phase === "discard") {
            busy = true;
            await showDrawShowcase([cid]);
            busy = false;
            renderHand();
            renderActionBar();
          }
        });
        el.debugCards.appendChild(btn);
      });

      el.debugSetFam.addEventListener("click", function () {
        if (busy) return;
        engine.debugSetFamValue(el.debugFamVal.value);
        renderMeters();
        setSprite(getBaseMoodSprite(engine.getState()));
      });

      el.debugEnding1.addEventListener("click", async function () {
        if (busy) return;
        if (!engine.getState() || engine.getState().phase === "title") {
          engine.newGame(seedParam);
          engine.startDuel();
          engine.startRound();
          el.titleScreen.classList.add("hidden");
          showGameHud(true);
        }
        const evs = engine.debugTriggerEnding1();
        renderMeters();
        await handleSettleEvent(evs[0]);
      });

      el.debugEnding2.addEventListener("click", async function () {
        if (busy) return;
        if (!engine.getState() || engine.getState().phase === "title") {
          engine.newGame(seedParam);
          engine.startDuel();
          engine.startRound();
          el.titleScreen.classList.add("hidden");
          showGameHud(true);
        }
        const evs = engine.debugTriggerEnding2();
        renderMeters();
        await handleSettleEvent(evs[0]);
      });

      el.debugGameover.addEventListener("click", async function () {
        if (busy) return;
        if (!engine.getState() || engine.getState().phase === "title") {
          engine.newGame(seedParam);
          engine.startDuel();
          engine.startRound();
          el.titleScreen.classList.add("hidden");
          showGameHud(true);
        }
        const evs = engine.debugTriggerGameOver();
        renderMeters();
        await handleSettleEvent(evs[0]);
      });
    }

    function bindEvents() {
      window.addEventListener("resize", fitStage);
      fitStage();

      // Populate rules
      el.rulesList.innerHTML = SS.CONFIG.texts.rules
        .map(function (r) {
          return "<li>" + r + "</li>";
        })
        .join("");

      el.btnStart.addEventListener("click", startNewRun);
      el.btnEnding1Restart.addEventListener("click", startNewRun);
      el.btnEnding2Restart.addEventListener("click", startNewRun);
      el.btnGameoverRestart.addEventListener("click", startNewRun);

      el.btnEatConfirm.addEventListener("click", handleConfirmEat);
      el.btnCancelTarget.addEventListener("click", function () {
        targetingCardIndex = null;
        renderHand();
        renderTable(false);
        renderActionBar();
      });

      el.btnSettleContinue.addEventListener("click", async function () {
        el.settleModal.classList.add("hidden");
        const events = engine.continueAfterSettle();
        await playRoundIntro(events);
      });

      function openRules() {
        el.rulesModal.classList.remove("hidden");
      }
      function closeRules() {
        el.rulesModal.classList.add("hidden");
      }
      el.btnRules.addEventListener("click", openRules);
      el.btnTitleRules.addEventListener("click", openRules);
      el.btnRulesClose.addEventListener("click", closeRules);

      el.btnLogToggle.addEventListener("click", function () {
        el.logDrawer.classList.toggle("hidden");
      });
      el.btnLogClose.addEventListener("click", function () {
        el.logDrawer.classList.add("hidden");
      });

      el.specialRulePill.addEventListener("click", function () {
        const st = engine.getState();
        if (st && st.specialRule && !busy) {
          showSpecialRuleModal(st.specialRule, "关闭");
        }
      });

      function updateMuteBtn() {
        el.btnMute.textContent = SS.Audio.isMuted() ? "音效: 关" : "音效: 开";
      }
      el.btnMute.addEventListener("click", function () {
        SS.Audio.toggleMute();
        updateMuteBtn();
      });

      window.addEventListener("keydown", function (e) {
        if (e.key === "Escape") {
          if (!el.rulesModal.classList.contains("hidden")) {
            closeRules();
          } else if (targetingCardIndex != null) {
            targetingCardIndex = null;
            renderHand();
            renderTable(false);
            renderActionBar();
          }
        } else if (e.key === "m" || e.key === "M") {
          SS.Audio.toggleMute();
          updateMuteBtn();
        }
      });

      initDebugPanel();
    }

    function init() {
      engine.newGame(seedParam);
      bindEvents();
      setDialogue(pickLine("welcome"));
    }

    return {
      init: init,
    };
  }

  SS.UI = {
    create: createUI,
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
