(function (root) {
  const SS = (root.SS = root.SS || {});

  SS.CONFIG = {
    id: "star-shot",
    title: "贪星猫娘的星诡",
    subtitle: "星之酒馆 · 恶魔轮盘赌",
    meterLabel: "星醉度",
    famName: "极其猫",
    playerName: "你",

    // 四种元素星星（统一使用官方四色 Gemini 星星图标，配不同色系光环与角标区分）
    stars: {
      carbon: {
        id: "carbon",
        name: "Carbon",
        zh: "碳星",
        value: 9,
        weight: 3,
        glowColor: "rgba(234, 67, 53, 0.55)",
        borderColor: "#EA4335",
        badgeBg: "#42151b",
        badgeColor: "#ff7b82",
      },
      neon: {
        id: "neon",
        name: "Neon",
        zh: "氖星",
        value: 5,
        weight: 3,
        glowColor: "rgba(155, 114, 203, 0.55)",
        borderColor: "#9B72CB",
        badgeBg: "#2e1848",
        badgeColor: "#d39bff",
      },
      helium: {
        id: "helium",
        name: "Helium",
        zh: "氦星",
        value: 1,
        weight: 3,
        glowColor: "rgba(251, 188, 4, 0.5)",
        borderColor: "#FBBC04",
        badgeBg: "#3d2f0e",
        badgeColor: "#ffd859",
      },
      hydrogen: {
        id: "hydrogen",
        name: "Hydrogen",
        zh: "氢星",
        value: -3,
        weight: 1, // 概率最低
        glowColor: "rgba(66, 133, 244, 0.55)",
        borderColor: "#4285F4",
        badgeBg: "#112b4a",
        badgeColor: "#7cc4ff",
      },
    },

    minDistinctTypes: 2,

    // 双方数值、成长上限与对决配置（预计第 8–10 场达成结局一）
    lives: 5,
    minLimit: 8,
    overdrunkMargin: 9,      // 极其猫超出上限 >= 此值触发结局一
    ending1MinDuel: 5,       // 第 5 场对决起才允许触发结局一
    ending2Duel: 25,         // 进行到第 25 场结束时（除非触发结局一）触发结局二
    carbonMinDuel: 4,        // 前 3 场不出现 Carbon，第 4 场起解锁
    carbonLowLimitThreshold: 18, // 玩家上限未达到 18 时降低 Carbon 出现概率
    carbonLowWeight: 1.2,    // 玩家上限 < 18 时的 Carbon 权重
    hydrogenMinDuel: 4,      // 前 3 场不出现 Hydrogen (-3)，第 3 场后才出现
    bothBustRule: "draw",    // 双方同时爆表算平局，重打本场不扣命
    famAi: "random",

    // 动态成长上限配置
    growth: {
      playerStart: 14,        // 玩家第 1 场初始上限
      playerStep: 1,          // 每场结束后玩家基础上限 +1
      playerLoseMult: 2,      // 若本场失败，玩家上限成长翻倍（+2）
      playerCap: 24,          // 玩家上限封顶

      famStart: 11,           // 极其猫第 1 场初始上限
      famStep: 2,             // 每场结束后极其猫上限 +2
      famMilestoneEvery: 5,   // 每逢第 5 场结束触发一次大额上限提升
      famMilestoneStep: 5,    // 每 5 场的上限提升值
      famCap: 28,             // 极其猫上限封顶
    },

    // 按场次递增桌面星数（第 1–3 场 3 颗，第 4 场起 4 颗）
    starsPerDuel: [3, 3, 3, 4],

    // 手牌配置（仿原版：初始 1 张起手，每轮摸 1 张，胜场下场 +1）
    startHand: 1,
    cardsPerRound: 1,
    handMax: 5,
    winBonusCards: 1,

    // 卡牌满级效果参数与最低星醉度要求
    cardParams: {
      peekExtra: 1,        // 星轨透视：额外随机揭示 1 颗
      blessMult: 3,        // 星辉祝福：倍率 ×3（可叠加）
      icepickReduce: 10,   // 冷静冰锥：自身星醉度 -10
      icepickLimitCost: 3, // 冷静冰锥：自身上限 -3
      hammerMinAlive: 3,   // 碎星锤：存活星 >= 3 才可用
    },

    // 各卡牌最低星醉度要求（who: "player" | "fam"）
    cardMinReq: {
      peek: { who: "player", min: 0 },
      hammer: { who: "player", min: 5 },
      bless: { who: "player", min: 8 },
      twohand: { who: "fam", min: 10 },
      bell: { who: "player", min: 8 },
      icepick: { who: "player", min: 10 }, // 当前星醉度 >= 冰锥下降值 (10)
      coin: { who: "player", min: 3 },
    },

    // 每 3 场触发一次的特殊规则
    specialRuleEvery: 3,
    specialRules: [
      {
        id: "neon2",
        name: "Neon 2 ?",
        desc: "本场 Neon (+5) 的度数翻倍为 +10！",
        minDuel: 1,
      },
      {
        id: "gemini_thief",
        name: "Gemini大盗",
        desc: "本场只会刷新 Helium (+1) 与 Neon (+5)！",
        minDuel: 1,
      },
      {
        id: "drunk_or_bust",
        name: "不醉不归",
        desc: "使用星诡牌所需的自身星醉度 +5，指定猫猫喝（双手奉上）所需猫猫星醉度 +2！",
        minDuel: 1,
      },
      {
        id: "gambler",
        name: "赌·怪",
        desc: "每使用 1 张星诡牌自身星醉度 +1（每轮最多 +3）；若本轮达到 +3，轮末多摸 1 张牌！",
        minDuel: 1,
      },
      {
        id: "big_one",
        name: "大的要来了",
        desc: "本场首次打败极其猫需超出上限 ≥5 点，否则超出部分改为从上限倒扣（例 23/20 → 17/20）！",
        minDuel: 5,
      },
    ],

    // 卡牌抽取权重
    cardWeights: {
      peek: 24,
      bless: 16,
      bell: 13,
      hammer: 10,
      icepick: 12,
      twohand: 15,
      coin: 10,
    },

    // 动画时长（ms），?fast=1 时统一 ×0.25
    timings: {
      revealComp: 1450,
      shuffle: 780,
      drawShowcase: 1100,
      cardCutIn: 680,
      cardReactHold: 720,
      starFlip: 480,
      eatRevealHold: 780,
      eatFly: 620,
      betweenEats: 820,
      famThink: 760,
      famEatHold: 620,
      famReactHold: 980,
      settleReactHold: 1650,
      settleBanner: 1350,
      settleDelay: 750,
    },

    // 立绘与插画路径（相对路径，便于直接部署进博客）
    sprites: {
      idle: "assets/sprites/fam_idle.webp",
      bow: "assets/sprites/fam_bow.webp",
      tipsy: "assets/sprites/fam_tipsy.webp",
      drunk: "assets/sprites/fam_drunk.webp",
      cheers: "assets/sprites/fam_cheers.webp",
      eat: "assets/sprites/fam_eat.webp",
      smug: "assets/sprites/fam_smug.webp",
      shocked: "assets/sprites/fam_shocked.webp",
      laugh: "assets/sprites/fam_laugh.webp",
      pout: "assets/sprites/fam_pout.webp",
      bg: "assets/sprites/bg_bar.webp",
      ending1: "assets/sprites/cg_ending1.webp",
    },

    // 文本与台词
    texts: {
      rules: [
        "每轮桌面会出现若干颗 Gemini 元素星：Carbon (+9)、Neon (+5)、Helium (+1)、Hydrogen (−3)；前 3 场不会出现 Carbon 与 Hydrogen，且玩家上限未达 18 前 Carbon 概率较低。",
        "先亮明本轮构成，再洗牌盖住。若摸牌后手牌超过上限（5 张），会先展示新牌，再由你自由取舍弃置（可直接弃新牌）。",
        "每场对决结束后双方星醉度上限都会成长（你涨得较少，若该场失利则双倍成长；极其猫每 5 场会额外大涨一次，均设有上限）。",
        "谁的星醉度达到或超过上限（≥ 上限）即算爆表出局；双方同爆则平局重赛不扣命。",
        "从第 5 场对决起，将极其猫灌至超出上限 10 点及以上可触发【结局一 · 星满溢出】；若一直对决到第 25 场结束仍未超醉，则会触发【结局二 · 星星被吃完了】！",
      ],
      lines: {
        welcome: [
          "欢迎光临星之酒馆喵~ 要不要和我赌几颗星星？",
          "哼哼，敢坐上我的吧台，做好被星星灌晕的准备了吗？",
          "星光闪闪的轮盘已经摆好啦，希望你运气够好喵♪",
        ],
        roundStart: [
          "记好桌上的星星咯，我要开始洗牌啦喵~",
          "眨眼的话，星星可就要藏起来了哦♪",
          "新一轮！来猜猜哪颗才是最高度数的星吧~",
        ],
        roundStartCarbon: [
          "Carbon 出场咯！猜猜哪颗才是碳星吧喵~",
          "这轮混进了超烈的 Carbon，小心别踩雷哦♪",
          "记好 Carbon 的位置喵，我要开始洗牌啦！",
        ],
        playerCard: [
          "唔…竟然用星诡卡耍赖，真狡猾喵！",
          "欸？！等一下，你刚才对星星做了什么！",
          "哼，就算出牌我也不一定会输给你喵！",
        ],
        playerEatLow: [
          "切，居然让你摸到温和的星星了。",
          "运气不错嘛，不过下一轮可就没这么好运咯~",
          "才涨这么一点点？真无趣喵~",
        ],
        playerEatHigh: [
          "噗哈哈！正中红心，滋味怎么样喵？",
          "哇哦，这颗星星可真够劲，你脸都红啦♪",
          "好耶！看来星之神站在我这边喵~",
        ],
        famEatLow: [
          "嚼嚼…嗯，像小甜点一样，完全没问题喵♪",
          "这点星光对我来说小意思啦~",
          "呼~ 虚惊一场，味道还挺清爽的喵！",
        ],
        famEatHigh: [
          "唔咕——！好、好烈！！眼睛要转圈了喵！",
          "呜哇！这颗怎么这么上头…头好晕…",
          "可恶！你是故意留这颗给我的吧喵！！",
        ],
        famEatHydrogen: [
          "啊~ 冰冰凉凉的氢星！瞬间清醒了喵♪",
          "谢啦，正好解解晕，状态满血复活~",
          "呼呼，星醉度降下去咯，气不气喵？",
        ],
        famTipsy: [
          "唔嗯…感觉吧台在轻轻晃呀…没、没事喵…",
          "星光有点耀眼了呢…我还能继续喝…不对，吃！",
          "脸有点烫烫的…但赢家肯定还是我喵~",
        ],
        famDrunk: [
          "呜喵…星星变成两倍了…别、别再塞给我了…",
          "唔嘿嘿…满屋子都在飘小星星耶…",
          "头顶在转圈圈…再吃一颗就要溢出来了喵…",
        ],
        playerWin: [
          "唔咕…这次算你赢了！不服气，再来下一场喵！",
          "哼！我只是刚才没发挥好，下场加难度咯！",
          "可恶…差点就被你灌晕了，下一场绝不放水喵！",
        ],
        famWin: [
          "哈哈哈哈！你先倒下啦，星之酒馆是我赢咯喵♪",
          "哎呀呀，这就撑不住了？还剩几根蜡烛呀~",
          "胜利属于极其猫！爬起来继续陪我玩喵！",
        ],
        draw: [
          "唔哇…我们俩一起晕过去了？！算平局重来喵！",
          "好险好险，同归于尽就不算你输，重新开一局吧~",
          "星光同时炸开啦！这局作废，再来一次喵！",
        ],
        ending1Trigger: [
          "呜喵——不行了、星星要从嘴里溢出来了啦——！！",
          "转、转不动了…满脑子都是彩虹色的 Gemini 星星喵……",
          "你这家伙…到底塞了多少倍的星光进来啊……噗哇……",
        ],
      },
      ending1: {
        title: "结局一 · 星满溢出",
        epilogue: [
          "极其猫彻底趴倒在深紫色的吧台上，异色瞳变成了晕乎乎的蚊香圈。",
          "一颗又一颗彩虹色的 Gemini 四角星从她嘴角与猫耳边噗噜噗噜地冒了出来，在酒馆里漫天飞舞。",
          "「呜喵…下次…绝对要把你灌成星星……」她迷迷糊糊地嘟囔着，很快便在星光堆里发出了轻微的呼噜声。",
          "今晚星之酒馆的大赢家，毫无疑问是你。",
        ],
      },
      ending2: {
        title: "结局二 · 星星被吃完了",
        quote: "「极其极其极其极其极其极其极其极其极其极其极其极其极其极其......」",
        epilogue: [
          "整整二十五场对决过去，星之酒馆架子上的每一罐星星都被你们俩吃得一干二净。",
          "极其猫晃晃悠悠地晕在吧台后，眼前全是转圈的小星星，嘴里不停复读着奇怪的猫猫咒语。",
          "看来今天只能先打烊，等明天再去星海补货了……",
        ],
      },
      gameOver: {
        title: "星海沉沦",
        desc: "所有蜡烛都熄灭了，你在璀璨的星醉中倒在了吧台前……极其猫得意地晃了晃尾巴：「随时欢迎再来挑战喵♪」",
      },
    },
  };

  SS.getTiming = function (key) {
    const base = (SS.CONFIG.timings && SS.CONFIG.timings[key]) || 400;
    if (typeof location !== "undefined" && location.search && location.search.indexOf("fast=1") !== -1) {
      return Math.max(40, Math.round(base * 0.25));
    }
    return base;
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
