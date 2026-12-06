/* 奶蛙小窝 0.10.180 · 小窝页与流星祈福的配置（只有数据，规则在 nest-store.js / wish.js）
 *
 * 物品编号（奖池、存档、兑换坊共用）：
 *   o:<原衣柜 id>   游戏原来的衣服、帽子、拖尾。拥有记录仍写在原存档 outfitOwned / cosmeticOwned 里（运行包认识这些 id）。
 *   c:astral        SSR 典藏套装【星月守夜人】（assets/couture/astral.js，三种配色）
 *   c:keeper        SR 史诗套装【森灵巡林客】（assets/couture/keeper.js）
 *   k:opera / k:opal 星月守夜人的色彩宝石（歌剧红 / 欧泊白金；星穹蓝随套装附带）
 *   b:<皮肤>        对话气泡（data-bubble-skin）
 *   d:<软装>        装扮小家的软装（nest-decor.js 画）
 * 新物品的拥有记录在本机 naiwa-nest-v1，不写进原存档（原运行包读档会过滤不认识的 id）。
 */
(function () {
  'use strict';
  if (window.NaiwaNestConfig) return;

  var RARITY = {
    R:   { name: 'R',   label: '精选', order: 1, colors: ['#bfeedd', '#cfe6ff'] },      // 薄荷 / 晴空贴纸
    SR:  { name: 'SR',  label: '史诗', order: 2, colors: ['#ffc9d6', '#d9ccff'] },      // 草莓 / 星云紫
    SSR: { name: 'SSR', label: '典藏', order: 3, colors: ['#fff1cf', '#f1cf83'] }       // 流光香槟金
  };

  // 原衣柜物品分级；event 是活动典藏（星河巡礼、生日），不进流星祈福，只按原来的方式获得
  var ORIG = {
    hat_leaf: 'R', hat_party: 'R', cap_berry: 'R', cap_cloud: 'R', cap_crown: 'SR',
    trail_mint: 'R', trail_pink: 'R', trail_gold: 'SR',
    cream_bakery: 'R', caramel_overalls: 'R', mint_sport: 'R', cloud_pajamas: 'R',
    berry_baseball: 'R', salt_sailor: 'R', sunset_street: 'R',
    midnight_maid: 'SR', rose_garden: 'SR', forest_ranger: 'SR', steam_detective: 'SR',
    snow_velvet: 'SR', porcelain_tea: 'SR', star_dress: 'SR',
    star_river_orbit: 'SSR', star_river_silk: 'SSR', star_river_couture: 'SSR',   // 0.10.189 星河巡礼去掉，三件改成流星祈福 SSR
    birthday_star_crown: 'SR', birthday_crown_cape: 'SR'
  };
  var EVENT = ['birthday_star_crown', 'birthday_crown_cape'];   // 0.10.189 星河三件移到祈福 SSR

  var COUTURE = [
    { id: 'astral', name: '星月守夜人', rarity: 'SSR', chroma: true, hat: true,
      desc: '歪戴的丝绒软尖帽挂着星滴，荷叶领、花瓣小披肩和极光里子斗篷；右肩弯月灯，月蛾绕着飞。' },
    { id: 'keeper', name: '森灵巡林客', rarity: 'SR', hat: true,
      desc: '兜帽斗篷、菱格小褂和金叶盘扣，手里提着萤火灯，在林子里慢慢巡夜。' }
  ];
  // 星月守夜人三种配色：星穹蓝随套装附带，另外两种要色彩宝石
  var CHROMA = [
    { id: 'prince', name: '星穹蓝', color: '#1e2460', ring: '#e8c77a', stone: null, bubble: 'astral-sapphire' },
    { id: 'opera', name: '歌剧红', color: '#6e1428', ring: '#e2b765', stone: 'k:opera', bubble: 'astral-crimson' },
    { id: 'opal', name: '欧泊白金', color: '#faf7f2', ring: '#d3c08a', stone: 'k:opal', bubble: 'astral-opal' }
  ];
  var STONES = [
    { id: 'opera', name: '歌剧红 · 色彩宝石', rarity: 'SSR', chroma: 'opera', desc: '星月守夜人换成酒红丝绒和熔金滚边。' },
    { id: 'opal', name: '欧泊白金 · 色彩宝石', rarity: 'SSR', chroma: 'opal', desc: '星月守夜人换成珍珠白丝绸和粉蓝欧泊变彩。' }
  ];

  // 对话气泡：nest-* 的样式在 nest-bubbles.css，astral-* 的样式在 bubble-skins.css（0.10.177）
  var BUBBLES = [
    { id: 'nest-mint', name: '薄荷汽水', rarity: 'R', line: '咕嘟咕嘟，冒泡泡啦～' },
    { id: 'nest-sky', name: '晴空云朵', rarity: 'R', line: '今天的云软软的！' },
    { id: 'nest-berry', name: '草莓果酱', rarity: 'SR', line: '甜甜的，想分你一口。' },
    { id: 'nest-nebula', name: '星云絮语', rarity: 'SR', line: '悄悄告诉你一个星星的秘密。' },
    { id: 'nest-ribbon', name: '嘉年华彩带', rarity: 'SR', event: true, line: '今天也是值得庆祝的一天！' },   // 0.10.205 七日嘉年华第 3 天限定（不进奖池）
    { id: 'astral-sapphire', name: '星穹 · 典藏气泡', rarity: 'SSR', line: '今夜的星轨，为你点亮。' },
    { id: 'astral-crimson', name: '歌剧红 · 典藏气泡', rarity: 'SSR', line: '帷幕拉开，主角登场！' },
    { id: 'astral-opal', name: '欧泊 · 典藏气泡', rarity: 'SSR', line: '月光落在贝母上，好温柔。' },
    // 0.10.187 ¥68 森灵巡林限定礼盒附带（样式在 assets/economy/economy.css）
    { id: 'keeper-forest', name: '森灵 · 萤火藤框', rarity: 'SR', line: '萤火虫替我提着灯，陪你走夜路。' }
  ];

  // 装扮小家：五个摆放位，每个位置同时只摆一件
  var SLOTS = [
    { id: 'curtain', name: '窗帘', cat: 'hard' },
    { id: 'rug', name: '地毯', cat: 'hard' },
    { id: 'bunting', name: '彩旗', cat: 'cozy' },
    { id: 'lamp', name: '床头灯', cat: 'cozy' },
    { id: 'pouf', name: '坐墩', cat: 'soft' }
  ];
  var THEMES = [
    { id: 'astro', name: '星月占星阁', tag: '典藏主题', colors: ['#27306f', '#f1d48e'],
      desc: '星轨窗帘、月相彩旗、星盘地毯和水晶床头灯，把小窝变成能看星星的占星阁。' },
    { id: 'bake', name: '奶油烘焙屋', tag: '甜点主题', colors: ['#fff0dc', '#f4a3b4'],
      desc: '格纹窗帘、甜甜圈挂旗、草莓蛋糕地毯，房间里一直飘着奶油香。' },
    { id: 'picnic', name: '春日野餐房', tag: '春日主题', colors: ['#e3f4d9', '#f6c27a'],
      desc: '雏菊窗帘、三角小旗、格子野餐毯和花篮提灯，像在草地上过周末。' }
  ];
  var DECOR = [
    { id: 'astro_curtain', theme: 'astro', slot: 'curtain', name: '星轨窗帘', rarity: 'SSR' },
    { id: 'astro_bunting', theme: 'astro', slot: 'bunting', name: '月相彩旗', rarity: 'SSR' },
    { id: 'astro_rug', theme: 'astro', slot: 'rug', name: '星盘地毯', rarity: 'SSR' },
    { id: 'astro_lamp', theme: 'astro', slot: 'lamp', name: '水晶床头灯', rarity: 'SSR' },
    { id: 'astro_pouf', theme: 'astro', slot: 'pouf', name: '星月丝绒墩', rarity: 'SR' },
    { id: 'bake_curtain', theme: 'bake', slot: 'curtain', name: '奶油格纹窗帘', rarity: 'R' },
    { id: 'bake_bunting', theme: 'bake', slot: 'bunting', name: '甜甜圈挂旗', rarity: 'R' },
    { id: 'bake_rug', theme: 'bake', slot: 'rug', name: '草莓蛋糕地毯', rarity: 'SR' },
    { id: 'bake_lamp', theme: 'bake', slot: 'lamp', name: '杯子蛋糕灯', rarity: 'SR' },
    { id: 'bake_pouf', theme: 'bake', slot: 'pouf', name: '泡芙坐墩', rarity: 'R' },
    { id: 'picnic_curtain', theme: 'picnic', slot: 'curtain', name: '雏菊碎花窗帘', rarity: 'R' },
    { id: 'picnic_bunting', theme: 'picnic', slot: 'bunting', name: '小花三角旗', rarity: 'R' },
    { id: 'picnic_rug', theme: 'picnic', slot: 'rug', name: '野餐格子毯', rarity: 'SR' },
    { id: 'picnic_lamp', theme: 'picnic', slot: 'lamp', name: '花篮提灯', rarity: 'SR' },
    { id: 'picnic_pouf', theme: 'picnic', slot: 'pouf', name: '藤编坐垫', rarity: 'R' }
  ];

  // 温馨度：只是展示，不影响玩法数值
  var COZY = {
    furniture: { bed: 14, chair: 12, radio: 10 },          // 原家具（摆出来才算）
    shop: { rug_rose: 8, plant: 8, star: 6, lamp: 8 },      // 原小铺装饰（拥有就在房间里）
    rarity: { R: 6, SR: 10, SSR: 16 },                      // 摆着的软装
    themeSet: 20,                                           // 同一主题五件都摆上
    base: 20
  };

  // 流星祈福：本机单机奖池（结果在本机随机），价格和概率在界面上公示
  var WISH = {
    cost: { single: { tickets: 1, sand: 30 }, ten: { tickets: 10, sand: 270 } },   // 十连九折
    rates: { SSR: 0.02, SR: 0.13, R: 0.85 },
    pity: 35,                 // 连续 35 次没出 SSR，第 35 次必出“还没有的 SSR”（选了心愿就是心愿那件）
    wishShare: 0.5,           // 平时抽到 SSR 时，有一半机会直接是心愿那件
    tenFloor: 'SR',           // 十连至少一件 SR 或以上
    firstSSR: 'c:astral',     // 第一次出 SSR（且没选别的心愿）给星月守夜人套装
    starterTen: true,         // 每个存档第一次十连免费
    fakeOut: 0.35,            // SR / SSR 流星先装成低一档颜色、再炸开升阶的机会
    shards: { R: 2, SR: 10, SSR: 40 },   // 已拥有再抽到，换成星辉碎晶
    history: 60
  };
  // 0.10.187：祈福拆成两个池（森灵奇遇常驻池 / 星月典藏至臻池），奖池和兑换坊的规则搬到 assets/economy/economy.config.js。
  // 这里只留一份“哪些东西是从祈福来的”的清单，给小窝卡片显示来源用：
  //   R / SR 是森灵池和至臻池的外观；SSR 是星月守夜人三阶（只从至臻池来）。森灵巡林客改成 ¥68 限定礼盒，不在任何奖池里。
  var POOL = {
    R: ['o:cap_berry', 'o:cap_cloud', 'o:trail_mint', 'o:trail_pink', 'o:salt_sailor', 'o:sunset_street', 'o:berry_baseball',
      'b:nest-mint', 'b:nest-sky',
      'd:bake_curtain', 'd:bake_bunting', 'd:bake_pouf', 'd:picnic_curtain', 'd:picnic_bunting', 'd:picnic_pouf'],
    SR: ['o:cap_crown', 'o:trail_gold', 'o:midnight_maid', 'o:rose_garden', 'o:forest_ranger', 'o:steam_detective',
      'o:snow_velvet', 'o:porcelain_tea', 'o:star_dress', 'b:nest-berry', 'b:nest-nebula',
      'd:bake_rug', 'd:bake_lamp', 'd:picnic_rug', 'd:picnic_lamp',
      'd:astro_curtain', 'd:astro_bunting', 'd:astro_rug', 'd:astro_lamp', 'd:astro_pouf'],
    SSR: ['c:astral', 'k:opera', 'k:opal', 'b:astral-sapphire', 'b:astral-crimson', 'b:astral-opal',
      'o:star_river_couture', 'o:star_river_orbit', 'o:star_river_silk']
  };
  // 星辉兑换坊（星辉碎晶）：只换森灵池的外观；典藏不再能用星辉碎晶换（价格同 economy.config.js 的 shardShop）
  var EXCHANGE = [
    { id: 'o:midnight_maid', price: 90 }, { id: 'o:rose_garden', price: 90 }, { id: 'o:star_dress', price: 90 }, { id: 'o:snow_velvet', price: 90 },
    { id: 'b:nest-berry', price: 60 }, { id: 'b:nest-nebula', price: 60 }, { id: 'd:bake_rug', price: 60 }, { id: 'd:picnic_lamp', price: 60 }
  ];

  window.NaiwaNestConfig = {
    version: 1, rarity: RARITY, orig: ORIG, event: EVENT, couture: COUTURE, chroma: CHROMA, stones: STONES,
    bubbles: BUBBLES, slots: SLOTS, themes: THEMES, decor: DECOR, cozy: COZY, wish: WISH, pool: POOL, exchange: EXCHANGE
  };
})();
