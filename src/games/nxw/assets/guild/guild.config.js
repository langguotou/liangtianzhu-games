/* 奶蛙小窝 0.10.186 · 公会篝火营地 / 公会对决（0.10.197 起替换星屿战）/ 公会首领 / 荣誉商店的数值（只有数据；规则在 guild.js，模拟后台在 guild-net.js）
 * war 段是旧星屿战，0.10.197 起没有入口，只留着给旧存档领上一季的奖励。
 *
 * 本人记录在本机 naiwa-social-v1 的 gx 字段（荣誉、收据、今日次数、大锅饭加成、每周限购）；
 * “世界”数据（共用首领血量、会友的模拟伤害、对手公会积分、大锅进度）在模拟后台 naiwa-guild-mock-v1。
 * 正式后台上线时只换 guild-net.js，接口见交付里的说明。
 */
(function () {
  'use strict';
  if (window.NAIWA_GUILD_CONFIG) return;
  window.NAIWA_GUILD_CONFIG = {
    version: 1,
    // ---------------------------------------------------------------- 共享大锅：会友往锅里放点心，满了开饭，选一个今日探险加成
    pot: {
      need: 600,                  // 一锅要多少“香气”
      feedsPerDay: 5,             // 我每天最多放几次
      foods: [
        { id: 'cookie', name: '黄油饼干', img: 'assets/care/food/cookie.webp', pts: 20, cost: { cookies: 20 } },
        { id: 'strawberry', name: '草莓', img: 'assets/care/food/strawberry.webp', pts: 30, cost: { cookies: 30 } },
        { id: 'pudding', name: '布丁', img: 'assets/care/food/pudding.webp', pts: 45, cost: { cookies: 45 } },
        { id: 'donut', name: '甜甜圈', img: 'assets/care/food/donut.webp', pts: 60, cost: { cookies: 60 } },
        { id: 'milk', name: '热牛奶', img: 'assets/care/food/milk.webp', pts: 80, cost: { sand: 8 } },
        // 0.10.205 小院菜园收的奶油南瓜：高级食材，不花钱，香气最多
        { id: 'pumpkin', name: '小院南瓜', img: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><ellipse cx="16" cy="19" rx="12" ry="9" fill="#f0b25a" stroke="#5a4636" stroke-width="1.6"/><path d="M16 10c-3 3-3 15 0 18M16 10c3 3 3 15 0 18" fill="none" stroke="#c98a3a" stroke-width="1.3"/><path d="M16 10c0-3 1-5 3-6" fill="none" stroke="#7a9a5a" stroke-width="2.2" stroke-linecap="round"/></svg>'), pts: 100, cost: { farm: 'pumpkin' } }
      ],
      honorPerFeed: 4,
      // 开饭后三选一（当天有效，北京时间换日清零）；数值直接进探险
      buffs: [
        { id: 'drop', name: '掉宝浓汤', tip: '今天探险，神装掉落率 +25%', v: 0.25, icon: 'gear' },
        { id: 'crit', name: '辣辣火锅', tip: '今天探险，暴击率 +5%', v: 0.05, icon: 'crit' },
        { id: 'star', name: '星砂甜汤', tip: '今天探险，结算的基础星砂 +20%', v: 0.2, icon: 'star' }
      ]
    },
    // ---------------------------------------------------------------- 星屿战：外围前哨（扫荡）→ 内圈要塞（每日轮换加成）→ 中央王座（公会首领）
    war: {
      sweepsPerDay: 3,            // 前哨扫荡次数（立刻结算，不用打）
      drumPerSweep: 1, drumMax: 5,// 战鼓：每层探险 / 公会战伤害 +4%（当天）
      sweepHonor: 10, sweepScore: 5,
      outposts: [
        { id: 'o1', name: '棉花糖浮岛', a: 0 }, { id: 'o2', name: '薄荷礁', a: 60 }, { id: 'o3', name: '焦糖瀑布', a: 120 },
        { id: 'o4', name: '果冻沙洲', a: 180 }, { id: 'o5', name: '饼干风车岛', a: 240 }, { id: 'o6', name: '星糖灯塔', a: 300 }
      ],
      fortresses: [
        { id: 'f1', name: '奶油钟楼', a: 30 }, { id: 'f2', name: '可可城墙', a: 150 }, { id: 'f3', name: '蜂蜜花园', a: 270 }
      ],
      fortDur: 45, fortElites: 3, fortTriesPerDay: 3,
      fortHonor: { win: 30, lose: 8 }, fortScore: { win: 20, lose: 0 },
      // 要塞每日轮换：武器加成（只认这把武器的普攻 / 蓄力）+ 流派加成（只认这个流派的伤害）
      rotate: {
        weapons: [['staff', 1.5], ['hammer', 1.5], ['blades', 1.5]],
        schools: [['crescent', 1.6], ['frost', 1.6], ['spark', 1.6], ['nebula', 1.6], ['petal', 1.6]]
      },
      // 0.10.195 赛季（每周一北京时间 0 点换季）结算：按上周名次发一次，在星屿页领；对手公会白天也会来抢浮岛
      seasonRewards: [
        { rank: 1, honor: 300, sand: 60 },
        { rank: 2, honor: 200, sand: 40 },
        { rank: 3, honor: 140, sand: 25 },
        { rank: 4, honor: 90, sand: 15 }
      ],
      rivalRaid: { outpost: 0.16, fort: 0.05 },   // 每个对手每小时来抢一座前哨 / 要塞的概率（乘它的 rate）
      logKeep: 30,
      rivals: [
        { id: 'rv1', name: '布丁骑士团', color: '#ff9fbf', rate: 1.0 },
        { id: 'rv2', name: '薄荷星港', color: '#7fd0c4', rate: 0.85 },
        { id: 'rv3', name: '焦糖夜航', color: '#e8a75c', rate: 1.15 }
      ]
    },
    // ---------------------------------------------------------------- 0.10.197 公会对决（替换星屿战）：每周一和一个对手公会配对，比这周谁打魔龙的总伤害高
    // 出战就是打公会首领（90 秒爆发窗口），一刀同时算进魔龙血条和对决；对手公会的伤害在模拟后台里按小时推算。
    duel: {
      perkExtra: 1,                     // 星耀卡特权（economy 的 perk 'sweep'）：每天多出战 1 次
      result: {                         // 周一结算，本周自己出过战才能领（收据 duel:公会:周）
        win: { honor: 300, sand: 60 },
        draw: { honor: 200, sand: 40 },
        lose: { honor: 120, sand: 20 }
      },
      drawPct: 0.01,                    // 两边相差不到 1% 算平手
      milestones: [                     // 本周个人累计伤害宝箱（收据 dms:公会:周:序号）
        { dmg: 300000, honor: 30 },
        { dmg: 1000000, honor: 60, sand: 10 },
        { dmg: 2500000, honor: 100, sand: 25 }
      ],
      aceAvg: 150000,                   // 对手王牌的单次伤害起点：之后跟着我的实际出战伤害慢慢调（实力相近）
      logKeep: 30,
      foes: [
        { id: 'rv1', name: '布丁骑士团', color: '#e9a3b8' },
        { id: 'rv2', name: '薄荷星港', color: '#8fc9bd' },
        { id: 'rv3', name: '焦糖夜航', color: '#d9a86e' },
        { id: 'rv4', name: '云朵邮差会', color: '#9fb9dc' },
        { id: 'rv5', name: '蜂蜜灯塔', color: '#e6c36a' },
        { id: 'rv6', name: '可可漫游团', color: '#b89a86' }
      ],
      foeNames: ['焦糖小勇', '布丁阿团', '薄荷船长', '可可豆豆', '软糖骑士', '奶盖星星', '蜂蜜飞飞', '果冻泡泡', '曲奇队长', '麻薯团子', '芋圆圆', '雪球球', '橘子汽水', '杏仁酥']
    },
    // ---------------------------------------------------------------- 公会首领：巨型发条甜点魔龙（exp.config.js boss.dragon），全公会共用一条血
    boss: {
      id: 'dragon', maxHp: 3000000, growth: 0.2,     // 每打倒一次，下一只血量 +20%
      triesPerDay: 3, partStar: 3,                    // 每次 90 秒爆发窗口；打坏一个部位 +3 星砂
      honorPer: 2500,                                 // 每 2500 伤害 1 荣誉
      honorCap: 120,                                  // 单次最多
      partHonor: 10, killHonor: 100, mvpHonor: 50
    },
    // ---------------------------------------------------------------- 荣誉商店（荣誉只在公会里赚、只在这里花）
    // kind: social（气泡 / 头衔，进社交物品）、camp（营地头饰）、forge（神装宝箱，品质保底）、pet（宠物零食）、sand（星砂）、ticket（银星铃券，0.10.187 起流星券改名）
    shop: [
      { id: 'hat-crown', kind: 'camp', name: '发条小王冠', desc: '营地里戴在奶蛙头上的金色发条王冠（只在公会营地显示）', cost: 180, once: true },
      { id: 'bubble:guild-ember', kind: 'social', name: '气泡「篝火余烬」', desc: '聊天 / 探险幻影都能用', cost: 120, once: true },
      { id: 'bubble:guild-crown', kind: 'social', name: '气泡「魔龙王冠」', desc: '深莓红丝绒 + 金色发条王冠', cost: 360, once: true },
      { id: 'title:dragonslayer', kind: 'social', name: '头衔「屠龙小勇士」', desc: '名片上的头衔', cost: 200, once: true },
      { id: 'forge-purple', kind: 'forge', name: '星紫神装宝箱', desc: '开出一件星紫以上的神装（香槟金 16%、欧泊 2%）', cost: 150, week: 2, tierMin: 2 },
      { id: 'snack-gummy', kind: 'pet', item: ['snack', 'gummy', 3], name: '草莓软糖 ×3', desc: '宠物亲密度 +2 / 个', cost: 40, week: 5 },
      { id: 'snack-lolly', kind: 'pet', item: ['snack', 'lolly', 1], name: '彩虹棒棒糖', desc: '宠物亲密度 +4', cost: 60, week: 3 },
      { id: 'sand-30', kind: 'sand', n: 30, name: '星砂 ×30', desc: '直接到账', cost: 50, week: 5 },
      { id: 'ticket-1', kind: 'ticket', n: 1, name: '银星铃券 ×1', desc: '森灵奇遇单抽一次', cost: 120, week: 2 }
    ],
    // 营地：一起坐在树桩上的会友（含自己）最多几位（每只奶蛙约 16 万三角形；低内存 / WebGL1 再少一位，guild-camp.js 决定）
    campSeats: 4,
    lines: ['今天的火好暖～', '锅里好香！', '魔龙又来了，冲！', '这周对决我们领先！', '谁的宠物在偷吃饼干', '对面王牌好凶，快去打一刀', '晚上的星星好多', '一起去打首领吗？']
  };
})();
