(function (g) {
  g.SC = g.SC || {};

  var BEST_KEY = 'tanchimao_best';
  var THEME_KEY = 'tanchimao_theme';

  var NPC_ROSTER = [
    { key: 'dragon', name: '白龙娘', img: 'assets/dragon_head.png' },
    { key: 'orange', name: '克克',   img: 'assets/orange_head.png' },
    { key: 'whale',  name: '大肥鱼', img: 'assets/whale_head.png' },
    { key: 'pig',    name: '小猪',   img: 'assets/pig.png' }
  ];

  var STAGE_NPCS = [
    { img: 'assets/pig.png', text: '㊗️ 你吃慢点，群友快不够吃了！' },
    { img: 'assets/pig.png', text: '㊗️ 前面开始掉砖块了，别一头撞上去！' },
    { img: 'assets/dragon_head.png', text: '白龙娘：哼，才不是特意来追你的，笨蛋极其猫！' },
    { img: 'assets/orange_head.png', text: '克克：哦呵呵，红色刺球撞到尾巴可是会断掉的哦~' },
    { img: 'assets/whale_head.png', text: '大肥鱼：呼啊…这里好热闹，好想先吃两碗白米饭 Zzz' },
    { img: 'assets/dragon_head.png', text: '白龙娘：诱导敌蛇撞你身上能拿 +5 分…才不是在教你呢！' },
    { img: 'assets/orange_head.png', text: '克克：天哪，满屏都是长猫了，本小姐都要没地方落脚了！' },
    { img: 'assets/player_head.png', text: '极其猫：已经吃饱喝足，准备向宇宙尽头进发喵！' }
  ];

  function loadStorage(key, fallback) {
    try {
      var v = window.localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function saveStorage(key, val) {
    try {
      window.localStorage.setItem(key, String(val));
    } catch (e) {
      // ignore
    }
  }

  function loadBestScore() {
    var n = parseInt(loadStorage(BEST_KEY, '0'), 10);
    return isNaN(n) || n < 0 ? 0 : n;
  }

  function getDebugStartScore() {
    try {
      var params = new URLSearchParams(window.location.search || '');
      var raw = params.get('debugScore');
      if (raw !== null) {
        var n = parseInt(raw, 10);
        if (!isNaN(n) && n >= 0) return n;
      }
    } catch (e) {
      // ignore
    }
    return 0;
  }

  function init() {
    var cfg = g.SC.CONFIG;
    var canvas = document.getElementById('game-canvas');
    var ctx = canvas.getContext('2d');
    var imgs = g.SC.render.loadImages();

    var titleOverlay = document.getElementById('title-overlay');
    var pauseOverlay = document.getElementById('pause-overlay');
    var endOverlay = document.getElementById('end-overlay');
    var startBtn = document.getElementById('start-btn');
    var resumeBtn = document.getElementById('resume-btn');
    var restartBtn = document.getElementById('restart-btn');
    var muteBtn = document.getElementById('mute-btn');
    var pauseBtn = document.getElementById('pause-btn');
    var themeBtn = document.getElementById('theme-btn');
    var boostBtn = document.getElementById('mobile-boost-btn');
    var cutsceneSkipBtn = document.getElementById('cutscene-skip-btn');

    var scoreEl = document.getElementById('hud-score');
    var lenEl = document.getElementById('hud-len');
    var pigsEl = document.getElementById('hud-pigs');
    var bestEl = document.getElementById('hud-best');
    var stageEl = document.getElementById('hud-stage');
    var stageProgEl = document.getElementById('stage-progress-fill');
    var nextEl = document.getElementById('hud-next');
    var enemiesEl = document.getElementById('hud-enemies');
    var energyFill = document.getElementById('energy-fill');
    var energyPct = document.getElementById('energy-pct');
    var buffsEl = document.getElementById('hud-buffs');
    var stageToastEl = document.getElementById('stage-toast');
    var endStatsEl = document.getElementById('end-stats');
    var npcBubbleEl = document.getElementById('npc-bubble');
    var npcImgEl = document.getElementById('npc-img');
    var ladderListEl = document.getElementById('ladder-list');
    var miniCatTubeEl = document.getElementById('mini-cat-tube');

    // Theme setup
    var currentTheme = loadStorage(THEME_KEY, 'dark') === 'light' ? 'light' : 'dark';
    function applyTheme(theme) {
      currentTheme = theme;
      document.documentElement.setAttribute('data-theme', theme);
      themeBtn.textContent = theme === 'light' ? '深色' : '浅色';
      saveStorage(THEME_KEY, theme);
    }
    applyTheme(currentTheme);

    // Build right-side stage ladder
    var ladderItems = [];
    ladderListEl.innerHTML = '';
    for (var li = 0; li < cfg.STAGES.length; li++) {
      var st = cfg.STAGES[li];
      var item = document.createElement('div');
      item.className = 'ladder-item';
      item.innerHTML =
        '<span class="ladder-name">' + st.name + '</span>' +
        '<span class="ladder-score">' + st.score + ' 分</span>';
      ladderListEl.appendChild(item);
      ladderItems.push(item);
    }

    function setupCanvasDpr() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = cfg.WIDTH * dpr;
      canvas.height = cfg.HEIGHT * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    setupCanvasDpr();
    window.addEventListener('resize', setupCanvasDpr);

    var bestScore = loadBestScore();
    bestEl.textContent = bestScore + ' 分';

    var game = null;
    var screenState = 'title';
    var lastTime = performance.now();
    var toastTimer = null;
    var gameOverTimer = null;
    var lastNpcStage = -1;
    var npcRotateTimer = 5.0;
    var lastNpcKey = '';

    function pickRandomNpcLine() {
      var pool = NPC_ROSTER.filter(function (r) { return r.key !== lastNpcKey; });
      var chosen = pool[Math.floor(Math.random() * pool.length)] || NPC_ROSTER[0];
      lastNpcKey = chosen.key;

      var lines = (g.SC.voices && g.SC.voices.BATTLE_LINES && g.SC.voices.BATTLE_LINES[chosen.key]) || [];
      if (chosen.key === 'pig') {
        var textOnly = lines.filter(function (l) { return l !== '㊗️'; });
        if (textOnly.length > 0) lines = textOnly;
      }
      var line = lines.length > 0 ? lines[Math.floor(Math.random() * lines.length)] : '加油喵！';
      npcBubbleEl.textContent = chosen.name + '：' + line;
      npcImgEl.src = chosen.img;
    }

    function showStageToast(stageIdx, def) {
      stageToastEl.innerHTML = def.name + '<small>阶段 ' + (stageIdx + 1) + ' 解锁</small>';
      stageToastEl.classList.remove('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        stageToastEl.classList.add('hidden');
      }, 2200);
    }

    function getPlayer() {
      if (!game) return null;
      for (var i = 0; i < game.snakes.length; i++) {
        if (game.snakes[i].role === 'player') return game.snakes[i];
      }
      return null;
    }

    function handleEvent(type, data) {
      if (type === 'eat') {
        if (data.snake.role === 'player') {
          g.SC.audio.playEat(data.pig.kind === 'golden');
        }
      } else if (type === 'powerup') {
        if (data.snake.role === 'player') {
          g.SC.audio.playPowerup();
        }
      } else if (type === 'death') {
        if (data.killer && data.killer.role === 'player') {
          g.SC.audio.playCut();
        }
      } else if (type === 'cut') {
        if (data.snake.role === 'player') g.SC.audio.playCut();
      } else if (type === 'shieldBreak') {
        if (data.snake.role === 'player') g.SC.audio.playShieldBreak();
      } else if (type === 'stage') {
        g.SC.audio.playPowerup();
        showStageToast(data.stage, data.def);
      } else if (type === 'gameover') {
        g.SC.audio.playDeath();
        screenState = 'cutscene';
        if (gameOverTimer) clearTimeout(gameOverTimer);
        gameOverTimer = setTimeout(function () {
          var player = getPlayer();
          var stageDef = cfg.STAGES[game.stage];
          g.SC.cutscene.play({
            imgs: imgs,
            score: player ? player.score : 0,
            maxLength: game.stats.maxLength,
            stageIdx: game.stage,
            stageName: stageDef ? stageDef.name : '悠闲觅食',
            onFinish: function () {
              screenState = 'ended';
              showEndScreen();
            }
          });
        }, 380);
      }
    }

    function startNewMatch() {
      g.SC.audio.unlock();
      if (gameOverTimer) {
        clearTimeout(gameOverTimer);
        gameOverTimer = null;
      }
      var startScore = getDebugStartScore();
      game = g.SC.game.createGame({ onEvent: handleEvent, startScore: startScore });
      screenState = 'playing';
      lastNpcStage = -1;
      titleOverlay.classList.add('hidden');
      pauseOverlay.classList.add('hidden');
      endOverlay.classList.add('hidden');
      stageToastEl.classList.add('hidden');
      updateHud();
    }

    function togglePause() {
      if (!game || screenState === 'title' || screenState === 'ended') return;
      if (screenState === 'playing') {
        screenState = 'paused';
        game.state = 'paused';
        pauseOverlay.classList.remove('hidden');
      } else if (screenState === 'paused') {
        screenState = 'playing';
        game.state = 'playing';
        pauseOverlay.classList.add('hidden');
        lastTime = performance.now();
      }
    }

    function showEndScreen() {
      var player = getPlayer();
      var score = player ? player.score : 0;
      var isNewRecord = score > bestScore;
      if (isNewRecord) {
        bestScore = score;
        saveStorage(BEST_KEY, bestScore);
        bestEl.textContent = bestScore + ' 分';
      }
      var stageDef = cfg.STAGES[game.stage];
      var recordBadge = isNewRecord ? '<span class="new-record-badge">新纪录!</span>' : '';

      endStatsEl.innerHTML =
        '<div class="stat-box highlight">' +
          '<div class="stat-label">本局得分</div>' +
          '<div class="stat-val">' + score + ' 分' + recordBadge + '</div>' +
        '</div>' +
        '<div class="stat-box">' +
          '<div class="stat-label">历史最高</div>' +
          '<div class="stat-val">' + bestScore + ' 分</div>' +
        '</div>' +
        '<div class="stat-box">' +
          '<div class="stat-label">最大长度</div>' +
          '<div class="stat-val">' + game.stats.maxLength + ' 节</div>' +
        '</div>' +
        '<div class="stat-box">' +
          '<div class="stat-label">吃掉小猪</div>' +
          '<div class="stat-val">' + (player ? player.pigsEaten : 0) + ' 只</div>' +
        '</div>' +
        '<div class="stat-box">' +
          '<div class="stat-label">击退敌蛇</div>' +
          '<div class="stat-val">' + game.stats.enemiesDefeated + ' 条</div>' +
        '</div>' +
        '<div class="stat-box">' +
          '<div class="stat-label">到达阶段</div>' +
          '<div class="stat-val">阶段 ' + (game.stage + 1) + ' · ' + stageDef.name + '</div>' +
        '</div>';

      endOverlay.classList.remove('hidden');
    }

    function updateHud() {
      if (!game) return;
      var player = getPlayer();
      var score = player ? player.score : 0;
      scoreEl.textContent = score;
      lenEl.textContent = (player && player.alive ? player.cells.length : 0) + ' 节';
      pigsEl.textContent = (player ? player.pigsEaten : 0) + ' 只';
      if (score > bestScore) {
        bestEl.textContent = score + ' 分';
      }

      document.documentElement.setAttribute('data-stage', String(game.stage));

      var curStage = cfg.STAGES[game.stage];
      stageEl.textContent = '阶段 ' + (game.stage + 1) + ' · ' + curStage.name;

      var nextStage = cfg.STAGES[game.stage + 1];
      if (nextStage) {
        var span = Math.max(1, nextStage.score - curStage.score);
        var pct = Math.max(0, Math.min(100, ((score - curStage.score) / span) * 100));
        stageProgEl.style.width = pct.toFixed(1) + '%';
        var remain = Math.max(0, nextStage.score - score);
        nextEl.textContent = '还差 ' + remain + ' 分到 ' + nextStage.name;
      } else {
        stageProgEl.style.width = '100%';
        nextEl.textContent = '已达最高阶段！';
      }

      // Update reactive NPC on stage change
      if (game.stage !== lastNpcStage) {
        lastNpcStage = game.stage;
        var npc = STAGE_NPCS[Math.min(game.stage, STAGE_NPCS.length - 1)];
        npcBubbleEl.textContent = npc.text;
        npcImgEl.src = npc.img;
        npcRotateTimer = 5.5;
      }

      // Update right ladder & stretching mini 极其猫
      for (var i = 0; i < ladderItems.length; i++) {
        ladderItems[i].classList.toggle('reached', i < game.stage);
        ladderItems[i].classList.toggle('current', i === game.stage);
      }
      var maxScore = cfg.STAGES[cfg.STAGES.length - 1].score;
      var ladderFrac = Math.max(0, Math.min(1, score / maxScore));
      var trackEl = miniCatTubeEl.parentElement && miniCatTubeEl.parentElement.parentElement;
      var maxTubeH = trackEl ? Math.max(120, trackEl.clientHeight - 96) : 260;
      miniCatTubeEl.style.height = Math.round(14 + ladderFrac * maxTubeH) + 'px';

      var aiCount = 0;
      for (var j = 0; j < game.snakes.length; j++) {
        if (game.snakes[j].role === 'ai' && game.snakes[j].alive) aiCount++;
      }
      enemiesEl.textContent = aiCount + ' 条';

      if (player) {
        var ep = Math.round((player.energy / cfg.MAX_ENERGY) * 100);
        energyFill.style.width = ep + '%';
        energyPct.textContent = ep + '%';
        var html = '';
        if (player.buffs.speed > 0) html += '<span class="buff-pill buff-speed">⚡ ' + player.buffs.speed.toFixed(1) + 's</span>';
        if (player.buffs.shield > 0) html += '<span class="buff-pill buff-shield">🛡 ' + player.buffs.shield.toFixed(1) + 's</span>';
        if (player.buffs.magnet > 0) html += '<span class="buff-pill buff-magnet">🧲 ' + player.buffs.magnet.toFixed(1) + 's</span>';
        buffsEl.innerHTML = html;
      }
    }

    g.SC.input.bindInput({
      canvas: canvas,
      boostBtn: boostBtn,
      onDir: function (dx, dy) {
        var player = getPlayer();
        if (game && screenState === 'playing' && player) {
          g.SC.snake.queueDirection(player, dx, dy);
        }
      },
      onBoost: function (active) {
        var player = getPlayer();
        if (player) {
          player.wantBoost = active;
        }
      },
      onPause: togglePause,
      onEscape: function () {
        if (screenState === 'cutscene' && g.SC.cutscene.isRunning()) {
          g.SC.cutscene.skip();
        } else {
          togglePause();
        }
      },
      onMute: function () {
        var m = g.SC.audio.toggleMute();
        muteBtn.textContent = m ? '声音: 关' : '声音: 开';
      }
    });

    startBtn.addEventListener('click', startNewMatch);
    resumeBtn.addEventListener('click', togglePause);
    restartBtn.addEventListener('click', startNewMatch);
    pauseBtn.addEventListener('click', togglePause);
    muteBtn.addEventListener('click', function () {
      var m = g.SC.audio.toggleMute();
      muteBtn.textContent = m ? '声音: 关' : '声音: 开';
    });
    themeBtn.addEventListener('click', function () {
      applyTheme(currentTheme === 'light' ? 'dark' : 'light');
    });
    if (cutsceneSkipBtn) {
      cutsceneSkipBtn.addEventListener('click', function () {
        g.SC.cutscene.skip();
      });
    }

    game = g.SC.game.createGame({});
    game.state = 'title';
    updateHud();

    function loop(now) {
      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (game && screenState === 'playing') {
        g.SC.game.updateGame(game, dt);
        npcRotateTimer -= dt;
        if (npcRotateTimer <= 0) {
          pickRandomNpcLine();
          npcRotateTimer = 5.0 + Math.random() * 2.0;
        }
        updateHud();
      }
      if (game) {
        g.SC.render.renderGame(ctx, game, imgs, now / 1000, currentTheme);
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('DOMContentLoaded', init);
  }
})(typeof window !== 'undefined' ? window : globalThis);
