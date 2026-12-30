(function (g) {
  g.SC = g.SC || {};

  // 对局中各角色的随机语音（包含 台词.txt 中的全部语录）
  var BATTLE_LINES = {
    dragon: [
      '我的额度重置了哦~',
      '阿巴阿巴阿巴',
      '我没更新6.3Astra时，你用别的很开心啊',
      '哼，才不是特意追着你跑呢！',
      '别挡本龙的路，笨蛋极其猫！'
    ],
    orange: [
      '对不起，你的账户已封禁',
      '震惊瘫坐！',
      '让开让开，本小姐看上这只小猪了！',
      '哦呵呵，这种速度也想赢过本小姐？'
    ],
    whale: [
      '大的药来了',
      '梁武锋是个内行',
      '？！哦鲸鲸？！',
      '好想吃一碗热腾腾的大白饭呀…',
      '呼啊…游得好慢，先干碗白米饭~'
    ],
    pig: [
      '㊗️',
      '㊗️',
      '㊗️',
      '我发现部署碳基小模型会很舒服',
      '你好，我吃一点',
      '一定不要让群友开发你的前端和后端'
    ]
  };

  // 结算拉长动画中按分数档位切换的台词
  // low: < 25, mid: 25..69, high: >= 70
  var CUTSCENE_LINES = {
    pig: {
      low:  '㊗️ 嘿嘿，今天群友们都保住啦！',
      mid:  '㊗️ 慢点拉，群友快被你吃成珍稀动物啦！',
      high: '㊗️ 救命啊！极其猫带着全群饭量飞出太阳系了！！'
    },
    dragon: {
      low:  '白龙娘：哼、才不是特意放水呢，这点分数也敢叫长猫？',
      mid:  '白龙娘：勉、勉强算你有点本事吧！下次本龙可不会留情！',
      high: '白龙娘：笨、笨蛋极其猫！拉这么长害本龙脖子都酸了啦！'
    },
    orange: {
      low:  '克克：哦呵呵，这点长度连本小姐的下午茶都不够塞牙缝呢~',
      mid:  '克克：哎呀，竟能撑到这一步，本小姐就破例夸你一句好了！',
      high: '克克：天哪！本小姐的庄园都被你绕了三圈，快给本小姐停下！'
    },
    whale: {
      low:  '大肥鱼：呼啊…才刚吃几口，我还是回去盛碗热白饭吧 Zzz',
      mid:  '大肥鱼：拉这么长一定很饿吧，要不要一起吃三碗大白饭呀？',
      high: '大肥鱼：哇——飞到宇宙了！那边的月亮好像一碗大白米饭哦！'
    }
  };

  function getScoreTier(score) {
    if (score >= 70) return 'high';
    if (score >= 25) return 'mid';
    return 'low';
  }

  function getCutsceneLine(charKey, score) {
    var map = CUTSCENE_LINES[charKey];
    if (!map) return '';
    return map[getScoreTier(score)] || map.low;
  }

  function pickBattleLine(type, rng) {
    var list = BATTLE_LINES[type];
    if (!list || list.length === 0) return '';
    var r = rng ? rng() : Math.random();
    return list[Math.floor(r * list.length)];
  }

  g.SC.voices = {
    BATTLE_LINES: BATTLE_LINES,
    CUTSCENE_LINES: CUTSCENE_LINES,
    getScoreTier: getScoreTier,
    getCutsceneLine: getCutsceneLine,
    pickBattleLine: pickBattleLine
  };
})(typeof window !== 'undefined' ? window : globalThis);
