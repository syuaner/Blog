(function (g) {
  g.SC = g.SC || {};

  var CELL = 24;
  var COLS = 48;
  var ROWS = 32;

  g.SC.CONFIG = {
    CELL: CELL,
    COLS: COLS,
    ROWS: ROWS,
    WIDTH: COLS * CELL,
    HEIGHT: ROWS * CELL,

    BASE_SPEED: 5,
    BOOST_SPEED: 8,
    TUBE_WIDTH_RATIO: 0.72,
    HEAD_SCALE_MULT: 0.74,
    HEAD_BACK_OFFSET: 0.25,

    INITIAL_LENGTH: 4,
    PLAYER_START_INVINCIBLE: 1.0,
    INVINCIBLE_DURATION: 2.0,

    ENEMY_INITIAL_LENGTH: 5,
    ENEMY_SPAWN_WARN: 1.5,
    ENEMY_RESPAWN_DELAY: 5.0,
    ENEMY_FIRST_DELAY: 2.0,
    ENEMY_MIN_PLAYER_DIST: 10,

    MAX_ENERGY: 100,
    ENERGY_DRAIN_PER_SEC: 100 / 3,
    ENERGY_PER_PIG: 15,
    ENERGY_PER_GOLDEN: 30,
    MIN_BOOST_ENERGY: 4,

    PIG_TARGET_COUNT: 10,
    MAX_TOTAL_PIGS: 65,
    DEBRIS_LIFETIME: 18,
    GOLDEN_PIG_INTERVAL: 20,
    GOLDEN_PIG_LIFETIME: 14,
    MAX_GOLDEN_PIGS: 1,

    POWERUP_INTERVAL: 12,
    MAX_POWERUPS: 2,
    POWERUP_LIFETIME: 16,
    BUFF_SPEED_DURATION: 5.0,
    BUFF_SHIELD_DURATION: 6.0,
    BUFF_MAGNET_DURATION: 8.0,
    MAGNET_RADIUS: 5.0,

    BRICK_INTERVAL: 12,
    BRICK_WARN_TIME: 2.0,
    BRICK_ACTIVE_TIME: 25.0,
    MAX_BRICK_CELLS: 55,
    BRICK_MIN_HEAD_DIST: 4,

    SPIKE_SPEED: 3.0,
    SPIKE_SPAWN_GAP: 4.0,

    SCORE_PIG: 1,
    SCORE_GOLDEN: 5,
    SCORE_ENEMY_DEFEAT: 5,

    STAGES: [
      { score: 0,   name: '悠闲觅食', bricks: false, enemies: 0, spikes: 0 },
      { score: 10,  name: '砖块来袭', bricks: true,  enemies: 0, spikes: 0 },
      { score: 20,  name: '敌蛇出没', bricks: true,  enemies: 1, spikes: 0 },
      { score: 35,  name: '刺球滚动', bricks: true,  enemies: 1, spikes: 1 },
      { score: 50,  name: '群蛇环伺', bricks: true,  enemies: 2, spikes: 1 },
      { score: 70,  name: '危机四伏', bricks: true,  enemies: 3, spikes: 2 },
      { score: 100, name: '长猫地狱', bricks: true,  enemies: 4, spikes: 3 },
      { score: 140, name: '极限挑战', bricks: true,  enemies: 6, spikes: 4 }
    ],

    PLAYER: {
      type: 'player',
      name: '极其猫',
      role: 'player',
      personality: 'player',
      speedMult: 1.0,
      accent: '#9b72f2',
      badgeBg: '#2b1e4a',
      spawn: { x: 10, y: 16, dx: 1, dy: 0 },
      fallbackColors: { outline: '#3b2c59', stripe: '#6f59a8', fill: '#fdf8f5' }
    },

    ENEMY_TYPES: [
      {
        type: 'dragon',
        name: '白龙娘',
        role: 'ai',
        personality: 'aggressive',
        speedMult: 0.95,
        accent: '#c9c3e6',
        badgeBg: '#28263b',
        fallbackColors: { outline: '#5c5573', stripe: '#c9c3e6', fill: '#ffffff' }
      },
      {
        type: 'orange',
        name: '克克',
        role: 'ai',
        personality: 'greedy',
        speedMult: 0.95,
        accent: '#f08c42',
        badgeBg: '#3d2415',
        fallbackColors: { outline: '#3b2316', stripe: '#e67e35', fill: '#fff6e8' }
      },
      {
        type: 'whale',
        name: '大肥鱼',
        role: 'ai',
        personality: 'sleepy',
        speedMult: 0.85,
        accent: '#4d88e8',
        badgeBg: '#172642',
        fallbackColors: { outline: '#1e2854', stripe: '#2c3a7a', fill: '#f8fbff' }
      }
    ]
  };

  g.SC.DIRS = [
    { dx: 0, dy: -1, name: 'up' },
    { dx: 0, dy: 1, name: 'down' },
    { dx: -1, dy: 0, name: 'left' },
    { dx: 1, dy: 0, name: 'right' }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
