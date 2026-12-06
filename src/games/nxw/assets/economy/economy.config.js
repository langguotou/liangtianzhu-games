/* 奶蛙小窝 0.10.187 · 商业化经济配置（只有数据；规则在 economy.js，界面在 monetize.js / wish.js）
 *
 * 三种钱：
 *   暖暖金币 = 原来的饼干（data.cookies，不改名、不换存档字段）：喂食、铁匠铺基础合成费；
 *   星砂     = 原来的星砂（data.starSand，活动产出、绑定）：森灵池、神装词条重铸、首领复活、超武卡刷新、每周换金星铃券；
 *   虹彩星钻 = 新的付费货币（只能充值、特权卡、礼包获得）：金星铃券、至臻池、限定礼包；星砂不够时可以按 1 星钻 = 10 星砂补齐，星砂不能换星钻。
 * 券：银星铃券（= 以前的流星券，存档字段 wish.tickets 不变）只用于森灵池；金星铃券（新）只用于至臻池。
 * 所有概率都在祈福台「概率公示」里原样列出。
 */
(function () {
  'use strict';
  if (window.NaiwaEconomyConfig) return;

  var CURRENCY = {
    cookies: { name: '暖暖金币', short: '金币', note: '就是平常的饼干' },
    sand: { name: '星砂', note: '活动产出，绑定' },
    dia: { name: '虹彩星钻', short: '星钻', note: '只能充值、特权卡和礼包获得' },
    silver: { name: '银星铃券', note: '森灵奇遇常驻池专用' },
    gold: { name: '金星铃券', note: '星月典藏至臻池专用' },
    crown: { name: '星冕碎晶', note: '至臻池每抽都掉，288 个换一颗至臻星冕水晶' },
    crystal: { name: '至臻星冕水晶', note: '唤醒星月守夜人第一阶 / 第三阶' },
    opera: { name: '歌剧红·炫彩觉醒石', note: '唤醒星月守夜人第二阶' },
    blank: { name: '星辰神铸胚', note: '铁匠铺星紫 → 香槟金、香槟金 → 欧泊的突破材料' },
    fubag: { name: '星光旅团福袋', note: '去公会篝火营地派发给会友' },
    shards: { name: '星辉碎晶', note: '森灵池重复物品转化，在星辉兑换坊用' }
  };
  var DIA_PER_SAND = 10;      // 1 星钻补 10 星砂（只能这个方向）

  // ---------------------------------------------------------------- 两个奖池
  // 物品编号：o: 原衣柜  b: 气泡  d: 软装  c: 典藏套装  k: 典藏配色
  //          g:box0~3 神装宝箱（青芽 / 晴空 / 星紫 / 香槟金）  g:tri 三合一神装宝箱（同部位晴空蓝 ×3）
  //          p:<零食>×n 宠物零食  e:blank 星辰神铸胚  e:stardust 星河步尘（小窝脚印特效）  x:crystal 至臻星冕水晶
  var POOLS = {
    forest: {
      id: 'forest', name: '森灵奇遇', tag: '常驻池', icon: 'leaf',
      cost: { single: { silver: 1, sand: 100 }, ten: { silver: 10, sand: 900 } },
      rates: { SSR: 0.005, SR: 0.12, R: 0.875 },      // 0.10.189：原星河巡礼三件并入 SSR（0.5%）
      tenFloor: 'SR',           // 十连至少一件 SR
      starterTen: true,         // 每个存档第一次十连免费（沿用 0.10.180 的 starterUsed，用过的不再送）
      fakeOut: 0.3,
      shards: { R: 2, SR: 10, SSR: 40 }, // 重复外观 → 星辉碎晶（SSR 40，和 0.10.180 一样）
      ssrFresh: true,           // 抽到 SSR 时优先给还没拥有的那件（三件都有了才会重复）
      items: {
        SSR: ['o:star_river_couture', 'o:star_river_orbit', 'o:star_river_silk'],
        R: ['o:cap_berry', 'o:cap_cloud', 'o:trail_mint', 'o:trail_pink', 'o:salt_sailor', 'o:sunset_street', 'o:berry_baseball',
          'b:nest-mint', 'b:nest-sky', 'd:bake_curtain', 'd:bake_bunting', 'd:bake_pouf', 'd:picnic_curtain', 'd:picnic_bunting', 'd:picnic_pouf',
          'g:box0', 'g:box1', 'p:biscuit*2', 'p:gummy*1'],
        SR: ['o:cap_crown', 'o:trail_gold', 'o:midnight_maid', 'o:rose_garden', 'o:forest_ranger', 'o:steam_detective', 'o:snow_velvet', 'o:porcelain_tea', 'o:star_dress',
          'b:nest-berry', 'b:nest-nebula', 'd:bake_rug', 'd:bake_lamp', 'd:picnic_rug', 'd:picnic_lamp', 'g:box2', 'p:lolly*1']
      }
    },
    supreme: {
      id: 'supreme', name: '星月典藏', tag: '至臻池', icon: 'crown',
      cost: { single: { gold: 1, dia: 100 }, ten: { gold: 10, dia: 900 } },
      rates: { X: 0.003, SSR: 0.068, SR: 0.065, R: 0.864 },   // 0.10.188：至臻 0.25% → 0.3%；0.10.189：星河三件 SSR 6.8%（从 R 里让出）
      tenFloor: 'SR',           // 十连至少一件 SR（SR 里包含香槟金神装宝箱）
      fakeOut: 0.5,             // 一半机会：蓝 / 紫流星在半空顿住、碎环、变成香槟金彩虹彗星
      dupCrown: { SR: 10, SSR: 20 },   // 重复的 SR 软装 / 步尘 → 星冕碎晶；重复的 SSR 星河外观 → 20
      ssrFresh: true,
      items: {
        X: ['x:crystal'],
        SSR: ['o:star_river_couture', 'o:star_river_orbit', 'o:star_river_silk'],
        SR: ['d:astro_curtain', 'd:astro_bunting', 'd:astro_rug', 'd:astro_lamp', 'd:astro_pouf', 'e:stardust', 'e:blank', 'g:box3'],
        R: ['g:tri', 'p:gummy*2', 'p:lolly*1']
      },
      // 每抽额外掉 1~5 个星冕碎晶（0.10.188 加权平均 1.62 → 1.76）
      crownDrop: [[1, 0.55], [2, 0.25], [3, 0.12], [4, 0.05], [5, 0.03]],
      crystalPrice: 288,
      // 累计抽数礼盒（永久累计，不随赛季清零）
      milestones: [
        { at: 10, name: '星露小礼盒', items: ['g:tri', 'g:tri'], crown: 10 },
        { at: 30, name: '月辉礼盒', items: ['e:blank'], crown: 15 },
        { at: 60, name: '星丝礼盒', items: ['d:astro_pouf'], crown: 20 },
        { at: 100, name: '鎏金礼盒', items: ['e:blank', 'e:blank'], crown: 30 },
        { at: 150, name: '至臻礼盒', items: ['e:stardust'], crown: 50 }
      ]
    }
  };

  // 星冕兑换坊（星冕碎晶）
  var CROWN_SHOP = [
    { id: 'crystal', name: '至臻星冕水晶', price: 288, give: 'x:crystal', note: '唤醒星月守夜人第一阶（星穹），已有第一阶时唤醒第三阶（欧泊）' },
    { id: 'opera', name: '歌剧红·炫彩觉醒石', price: 128, give: 'e:opera', note: '唤醒第二阶（歌剧红），需先拥有第一阶' },
    { id: 'blank', name: '星辰神铸胚', price: 40, give: 'e:blank', week: 3 },
    { id: 'tri', name: '三合一神装宝箱', price: 20, give: 'g:tri', week: 5 }
  ];
  // 星辉兑换坊（星辉碎晶，森灵池重复转化）：只换森灵池里的东西，不再换典藏（典藏只在至臻池）
  var SHARD_SHOP = [
    { id: 'o:midnight_maid', price: 90 }, { id: 'o:rose_garden', price: 90 }, { id: 'o:star_dress', price: 90 }, { id: 'o:snow_velvet', price: 90 },
    { id: 'b:nest-berry', price: 60 }, { id: 'b:nest-nebula', price: 60 }, { id: 'd:bake_rug', price: 60 }, { id: 'd:picnic_lamp', price: 60 },
    { id: 'g:box2', price: 45, week: 2 }, { id: 'g:box1', price: 15, week: 5 }
  ];

  // ---------------------------------------------------------------- 星月守夜人三阶（只从至臻池来）
  var TIERS = [
    { n: 1, chroma: 'prince', name: '星穹占星王子', need: '至臻星冕水晶 ×1', grants: ['c:astral', 'b:astral-sapphire'],
      perks: ['整套 3D 礼装（帽子、披肩、斗篷、弯月灯、月蛾）', '星穹蓝典藏气泡'] },
    { n: 2, chroma: 'opera', name: '歌剧红丝绒国王', need: '先有第一阶 + 歌剧红·炫彩觉醒石', grants: ['k:opera', 'b:astral-crimson'],
      perks: ['歌剧红配色', '红丝绒鎏金气泡', '公会聊天高亮徽章'] },
    { n: 3, chroma: 'opal', name: '圣洁欧泊白金', need: '先有第一阶 + 第二颗至臻星冕水晶', grants: ['k:opal', 'b:astral-opal'],
      perks: ['欧泊白金配色', '欧泊全息气泡', '探险超武外观「巨型鎏金弯月轰炸」', '公会营地中央王座 + 星盘光环 + 身形 1.1 倍'] }
  ];

  // ---------------------------------------------------------------- 铁匠铺
  var FORGE = {
    fee: [20, 60, 150, 400],      // 从第 i 品合到 i+1 品的暖暖金币
    blank: [0, 0, 1, 2],          // 需要的星辰神铸胚：星紫 → 香槟金 1 个，香槟金 → 欧泊 2 个
    gateFrom: 2,                  // 一键智能合成只做到星紫（突破要自己点）
    reroll: { sand: 100, minTier: 2 }   // 星紫及以上：重铸机制词条
  };
  // ---------------------------------------------------------------- 探险
  var EXP = {
    revive: { sand: 60 },         // 首领战倒下：满血复活一次
    refresh: { sand: 30 },        // 升级卡刷新
    cardFree: 3                   // 特权卡每局送 3 次免费刷新
  };
  // 每周：600 星砂换 1 张金星铃券，最多 2 张
  var WEEKLY = { goldForSand: { sand: 600, max: 2 } };

  // ---------------------------------------------------------------- 内购商品（商品 id 要和平台后台一致；价格文字只做展示）
  var PRODUCTS = [
    // 星钻充值：每档第一次双倍
    { id: 'naiwa.dia.60', kind: 'dia', price: '¥6', rmb: 6, dia: 60, title: '一捧星钻' },
    { id: 'naiwa.dia.300', kind: 'dia', price: '¥30', rmb: 30, dia: 300, title: '一袋星钻' },
    { id: 'naiwa.dia.680', kind: 'dia', price: '¥68', rmb: 68, dia: 680, title: '一盒星钻' },
    { id: 'naiwa.dia.1280', kind: 'dia', price: '¥128', rmb: 128, dia: 1280, title: '一匣星钻' },
    { id: 'naiwa.dia.3280', kind: 'dia', price: '¥328', rmb: 328, dia: 3280, title: '一箱星钻' },
    { id: 'naiwa.dia.6480', kind: 'dia', price: '¥648', rmb: 648, dia: 6480, title: '星钻宝库' },
    // 破冰首充：SR 套装（午夜女仆，有了换玫瑰花园）+ 奶茶宠物 + 5 金星铃券 + 300 星砂
    { id: 'naiwa.ice6', kind: 'once', price: '¥6', rmb: 6, title: '破冰首充礼', badge: '超值 1000%',
      gives: { suit: ['midnight_maid', 'rose_garden'], pet: 'tea', gold: 5, sand: 300 },
      value: '按单买折算约 ¥66', note: 'SR 套装 + 3D 奶茶宠物 + 金星铃券 ×5 + 星砂 300' },
    // 森灵巡林限定礼盒
    { id: 'naiwa.keeper68', kind: 'once', price: '¥68', rmb: 68, title: '森灵巡林限定礼盒', badge: '限定',
      gives: { items: ['c:keeper', 'b:keeper-forest'], gold: 10, ownedFallback: { shards: 90 } },
      note: '3D 森灵巡林客整套 + 森灵气泡框 + 金星铃券 ×10' },
    // 0.10.188 每日特惠（北京时间每天刷新）：先 ¥6 两张金星铃；买完当天解锁 ¥12 两张
    { id: 'naiwa.daily.6', kind: 'daily', step: 1, price: '¥6', rmb: 6, title: '每日特惠 · 星铃小包', gives: { gold: 2 } },
    { id: 'naiwa.daily.12', kind: 'daily', step: 2, after: 'naiwa.daily.6', price: '¥12', rmb: 12, title: '每日特惠 · 星铃加购', gives: { gold: 2 } },
    // 特权卡（30 天，可叠加续期）
    { id: 'naiwa.card.moon', kind: 'card', card: 'moon', price: '¥30', rmb: 30, title: '月光旅人卡', days: 30,
      dia: 300, daily: { sand: 60, silver: 1 }, perks: ['speed', 'refresh', 'automove', 'bag'],
      note: '立得 300 星钻；30 天每天 60 星砂 + 1 银星铃券；探险巡游自动走位、2 倍速、每局 3 次免费刷新' },
    { id: 'naiwa.card.star', kind: 'card', card: 'star', price: '¥68', rmb: 68, title: '星河领主卡', days: 30,
      dia: 680, daily: { sand: 120, silver: 2 }, perks: ['speed', 'refresh', 'automove', 'autopick', 'sweep', 'bagplus'],
      note: '立得 680 星钻；30 天每天 120 星砂 + 2 银星铃券；月光卡全部特权 + 巡游自动选卡 + 公会对决每天多出战 1 次' },
    // 赛季通行证
    { id: 'naiwa.pass.s1', kind: 'pass', price: '¥68', rmb: 68, title: '星河赛季通行证', note: '解锁本季高级奖励：限定软装、金星铃券 ×15、自选香槟金神装、30 级歌剧红·炫彩觉醒石' },
    // 智能限时礼包（只在条件满足时出现，真实 2 小时倒计时，同一种 7 天内最多出现一次）
    { id: 'naiwa.deal.sprint30', kind: 'deal', deal: 'sprint', price: '¥30', rmb: 30, title: '星冕冲刺助力包', gives: { gold: 3, crown: 30 } },
    { id: 'naiwa.deal.sprint98', kind: 'deal', deal: 'sprint', price: '¥98', rmb: 98, title: '星冕冲刺助力包 · 大', gives: { gold: 10, crown: 60 } },
    // 0.10.205 破冰与复购：星钻存钱罐（攒满 500 才能敲）、探险章节成长基金、首领奇迹复活包
    { id: 'naiwa.piggy', kind: 'piggy', price: '¥12', rmb: 12, title: '星钻存钱罐', note: '探险每清一关、跑酷每跑 100 米往罐子里存星钻；攒满 500 才能敲开全拿走（按星钻常规价约 4 倍）' },
    { id: 'naiwa.fund68', kind: 'once', price: '¥68', rmb: 68, title: '探险章节成长基金', fund: true, gives: { dia: 680 }, note: '立得 680 星钻；之后每通关第 2~6 章的普通 / 困难再领，最多再领 4000' },
    { id: 'naiwa.revive6', kind: 'revive', price: '¥6', rmb: 6, title: '奇迹复活包', gives: { sand: 100 }, note: '首领战原地满血复活 + 全屏震波破盾 + 100 星砂' },
    { id: 'naiwa.deal.smith18', kind: 'deal', deal: 'smith', price: '¥18', rmb: 18, title: '神匠突破礼盒', gives: { blank: 2, cookies: 300 } }
  ];
  var CARD_PERKS = {
    automove: '巡游自动走位（追怪、躲红圈、捡糖星）', speed: '探险 2 倍速开关', refresh: '每局 3 次免费刷新升级卡', autopick: '自动巡游时自动选卡（免手操）', sweep: '公会对决每天多出战 1 次',
    bag: '巡游小行囊最多攒 12 小时、饼干 ×1.2', bagplus: '巡游小行囊最多攒 16 小时、饼干 ×1.3'
  };
  var DEALS = {
    sprint: { products: ['naiwa.deal.sprint30', 'naiwa.deal.sprint98'], hours: 2, coolDays: 7, crown: [180, 260],
      line: '星冕碎晶已经攒到 {crown}/288，差一点就能换至臻水晶' },
    smith: { products: ['naiwa.deal.smith18'], hours: 2, coolDays: 7, line: '你的神装只差星辰神铸胚就能突破' }
  };

  // ---------------------------------------------------------------- 星河赛季通行证（S1 月光萤火季，6 周）
  // 0.10.204 拉长：30 级 → 50 级、每级 100 → 120 经验（共 6000）。玩法经验有每日上限，另加每日 3 个、每周 5 个任务。
  //   认真玩：每天最多约 225（登录 20 + 探险 60 + 公会 30 + 小游戏 25 + 每日任务 90），每周任务约 870 → 最快约 2.5 周打满；
  //   平时玩（每天 ~140 + 每周一半任务）约 4 周；整季 6 周，留出余量。
  var PASS = {
    season: 'S1', v: 2, name: '月光萤火季', start: '2026-12-01', end: '2027-01-11', levels: 50, xpPer: 120,
    xp: { daily: 20, expRun: 15, expWin: 10, guild: 10, mini: 5 },
    caps: { exp: 60, guild: 30, mini: 25 },                                  // 每天最多从这几类拿多少经验
    capOf: { expRun: 'exp', expWin: 'exp', guild: 'guild', mini: 'mini' },
    tasks: {
      daily: [
        { id: 'd-exp', name: '去探险 1 局', ev: ['expRun'], need: 1, xp: 30 },
        { id: 'd-care', name: '喂奶蛙或给它洗澡 2 次', ev: ['feed', 'bath'], need: 2, xp: 30 },
        { id: 'd-play', name: '跑酷或小游戏 2 局', ev: ['runner', 'mini'], need: 2, xp: 30 }
      ],
      weekly: [
        { id: 'w-win', name: '探险胜利 5 次', ev: ['expWin'], need: 5, xp: 200 },
        { id: 'w-run', name: '跑酷 10 局', ev: ['runner'], need: 10, xp: 150 },
        { id: 'w-guild', name: '公会出力 5 次', ev: ['guild'], need: 5, xp: 150 },
        { id: 'w-wish', name: '祈福 10 次', ev: ['wish'], need: 10, xp: 120 },
        { id: 'w-daily', name: '完成 15 个每日任务', ev: ['dailyDone'], need: 15, xp: 250 }
      ]
    },
    free: {}, premium: {}
  };
  (function () {
    for (var lv = 1; lv <= 50; lv++) {
      var f = [], p = [];
      if (lv % 2 === 0) f.push(['silver', 1]); else f.push(['sand', 30]);
      if (lv === 8) f.push(['g:box0', 2]); if (lv === 16) f.push(['g:box1', 2]); if (lv === 24) f.push(['g:box1', 3]);
      if (lv === 32) f.push(['g:box2', 1]); if (lv === 40) f.push(['g:tri', 1]); if (lv === 50) f.push(['silver', 5]);
      if (lv % 3 === 0 && lv <= 45) p.push(['gold', 1]);                       // 3,6,…,45：15 张
      if (lv === 16) p.push(['d:astro_curtain', 1]); if (lv === 32) p.push(['d:astro_lamp', 1]);
      if (lv === 24) p.push(['e:blank', 2]); if (lv === 40) p.push(['g:pick3', 1]);   // 自选香槟金神装（挑部位）
      if (lv === 50) p.push(['e:opera', 1]);
      if (lv % 4 === 2) p.push(['sand', 120]);
      PASS.free[lv] = f; PASS.premium[lv] = p;
    }
  })();

  // 0.10.205 星钻存钱罐 / 成长基金
  var PIGGY = { cap: 500, perStage: 8, per100m: 2 };
  var FUND = { rows: [['dune', 'normal', 300], ['dune', 'hard', 500], ['frost', 'normal', 300], ['frost', 'hard', 500], ['coral', 'normal', 300], ['coral', 'hard', 500], ['ember', 'normal', 300], ['ember', 'hard', 500], ['astra', 'normal', 300], ['astra', 'hard', 500]] };
  window.NaiwaEconomyConfig = {
    version: 1, currency: CURRENCY, diaPerSand: DIA_PER_SAND, pools: POOLS, crownShop: CROWN_SHOP, shardShop: SHARD_SHOP,
    piggy: PIGGY, fund: FUND,
    tiers: TIERS, forge: FORGE, exp: EXP, weekly: WEEKLY, products: PRODUCTS, cardPerks: CARD_PERKS, deals: DEALS, pass: PASS,
    // 旧档迁移：旧流星券 = 银星铃券（1:1，同一个字段）；旧祈福保底进度每 1 抽换 4 个星冕碎晶（一次）
    migrate: { pityToCrown: 4 }
  };
})();
