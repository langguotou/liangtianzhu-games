/* 奶蛙小窝 · 奶蛙探险（林间肉鸽）数值配置 0.10.182 第一阶段
 * 改数值只改这里。exp.js（战斗）、exp-luck.js（星运发条与徽章）、exp-profile.js（存档、战力、公会名片）都从这里读。
 * gear 一段是 0.10.146 的装备规则（exp-gear.js 在用），第三阶段装备工坊重做前原样保留，玩家已有的装备照常生效。
 */
window.NAIWA_EXP_CONFIG = {
  version: 2,
  // ------------------------------------------------------------ 0.10.193 六章童话生态地图（低饱和水彩绘本色：环境饱和度 18~32%，掺暖奶油 / 暖灰）
  // 通关上一章解锁下一章，已解锁的随时切换。ground 地面画布配色；hemi [天空, 地面] 半球光；fog 远处雾色（= 背景色）；
  // mobs 四种行为（咬人 / 飘浮 / 远程孢子 / 冲锋带盾）在这一章的样子和名字；mechs 本章的地形机关（数量）；hard 怪物和首领更结实，reward 收获倍率。
  chapters: [
    { id: 'cream', name: '晨雾苔原森境', short: '苔原森境', sub: '第一章 · 苔原上的点心怪', boss: 'pudding', biome: 'forest', weather: 'fluff',
      fog: 0xe5e8db, hemi: [0xfff6ea, 0xcfd0bc], sun: 0xfff0dc, hard: 1, reward: 1,
      ground: { base: '#c6ceb2', blobs: ['#bcc5a7', '#d0d7bf', '#c8cfb4'], path: '#e8ddc6', edge: '#bac4a6', dots: ['#f3efe4', '#e7d8d3', '#ece3c7', '#d9dde0'] },
      leaf: [0x9eae8a, 0xb0bc9a, 0x92a280, 0xe3cfcd], trunk: 0xa88a6c,
      mobs: { gummy: '软糖团子', ghost: '蒲公英绒球', shroom: '蘑菇宝宝', acorn: '橡果骑士' },
      waves: ['第一波 · 软糖散步', '第二波 · 蘑菇合唱', '第三波 · 橡果骑士团'],
      props: { pinecone: 1, honey: 1 }, mechs: {},
      route: { battle: '森境战斗', event: '林间奇遇' }, tag: '爆炸松果 · 甜梦蜜罐' },
    { id: 'dune', name: '暖沙绿洲遗迹', short: '绿洲遗迹', sub: '第二章 · 断拱下的沙丘点心', boss: 'sandking', biome: 'desert', weather: 'sand',
      fog: 0xf0e6d4, hemi: [0xfff4e2, 0xdccbb0], sun: 0xfff0d8, hard: 1.15, reward: 1.1,
      ground: { base: '#e1cfaa', blobs: ['#d9c49d', '#ead9b8', '#ddc8a1'], path: '#efe4cc', edge: '#d7c39e', dots: ['#d3b591', '#eee1c8', '#c9a585', '#bcc9b4'] },
      leaf: [0xa9b99a, 0xb7c3a4, 0x9fb091, 0xe8c9c0], trunk: 0xb08f6e,
      mobs: { gummy: '顶陶罐沙狐', ghost: '沙尘团子', shroom: '仙人掌喷喷', acorn: '发条圣甲虫' },
      waves: ['第一波 · 沙狐巡逻', '第二波 · 仙人掌合唱', '第三波 · 圣甲虫方阵'],
      props: {}, mechs: { cactus: 1, oasis: 1 },
      route: { battle: '沙丘战斗', event: '遗迹奇遇' }, tag: '爆爆仙人掌桶 · 绿洲清泉' },
    { id: 'frost', name: '极光薄荷冰川', short: '薄荷冰川', sub: '第三章 · 极光下的雪坡', boss: 'snowlord', biome: 'glacier', weather: 'snow',
      fog: 0xe2eaec, hemi: [0xf6f8fb, 0xd3dcdc], sun: 0xfff3e6, hard: 1.3, reward: 1.2,
      ground: { base: '#dde6e8', blobs: ['#d3dfe2', '#e9eff0', '#d7e3df'], path: '#f2f5f3', edge: '#cfdbde', dots: ['#ffffff', '#e3eee9', '#d8e3ea', '#efe6dc'] },
      leaf: [0xb4c7c0, 0xc6d5cf, 0xa7bcb5, 0xe9dcd6], trunk: 0x9c8573,
      mobs: { gummy: '围巾小企鹅', ghost: '雪花精灵', shroom: '冰晶果冻怪', acorn: '冰壳海象' },
      waves: ['第一波 · 企鹅滑雪', '第二波 · 果冻冰雹', '第三波 · 海象冰墙'],
      props: {}, mechs: { snowball: 1, brazier: 1 },
      route: { battle: '雪坡战斗', event: '冰川奇遇' }, tag: '滚滚大雪球 · 暖暖篝火炉' },
    { id: 'coral', name: '珍珠珊瑚浅湾', short: '珊瑚浅湾', sub: '第四章 · 潮声里的贝壳兵', boss: 'octopus', biome: 'coral', weather: 'bubble',
      fog: 0xe9e4de, hemi: [0xfbf6f0, 0xd6d9cf], sun: 0xfff2e2, hard: 1.45, reward: 1.3,
      ground: { base: '#e9dfd2', blobs: ['#e1d5c7', '#f1e9de', '#dde0d5'], path: '#f3ece2', edge: '#dfd4c6', dots: ['#f4e8e4', '#e6d0cd', '#d7e2da', '#efe3cf'] },
      leaf: [0xd9b9b4, 0xc9d4c6, 0xe2c9c0, 0xb9cbc2], trunk: 0xb59c86,
      mobs: { gummy: '圆圆河豚', ghost: '果冻水母', shroom: '海葵泡泡炮', acorn: '寄居蟹盾兵' },
      waves: ['第一波 · 河豚吹泡', '第二波 · 水母漂漂', '第三波 · 寄居蟹盾阵'],
      props: {}, mechs: { bubble: 1, clam: 1 },
      route: { battle: '浅滩战斗', event: '海湾奇遇' }, tag: '奇幻大水泡 · 珍珠大蚌壳' },
    { id: 'ember', name: '暖陶熔岩温泉谷', short: '熔岩温泉谷', sub: '第五章 · 蒸汽里的烘焙炉', boss: 'golem', biome: 'lava', weather: 'steam',
      fog: 0xe3dad2, hemi: [0xfff1e4, 0xcbbfb3], sun: 0xffead6, hard: 1.6, reward: 1.4,
      ground: { base: '#d8cfc4', blobs: ['#b6aba0', '#cbc0b5', '#bbafa3'], path: '#d9cdbf', edge: '#cdc2b5', dots: ['#d6c7b8', '#e2b79c', '#c9bdb1', '#9f948b'], lava: '#e7a67e' },
      leaf: [0xb8a99a, 0xc7b8a8, 0xa99b8d, 0xdcb8a2], trunk: 0x8f7b6c,
      mobs: { gummy: '煤炭小黑球', ghost: '火星绒绒', shroom: '岩浆蜗牛', acorn: '火山岩龟' },
      waves: ['第一波 · 煤球打滚', '第二波 · 蜗牛喷浆', '第三波 · 岩龟冲锋'],
      props: {}, mechs: { vent: 1, lava: 1 },
      route: { battle: '温泉谷战斗', event: '温泉奇遇' }, tag: '间歇蒸汽喷口 · 熔岩泉眼（引首领破甲）' },
    { id: 'astra', name: '星轨浮空圣殿', short: '浮空圣殿', sub: '第六章 · 云海上的星环', boss: 'starkeeper', biome: 'sky', weather: 'stardust',
      fog: 0xdcd7e3, hemi: [0xfbf6f2, 0xd3cdd9], sun: 0xfff0e0, hard: 1.75, reward: 1.5,
      ground: { base: '#efe9df', blobs: ['#dfd7ca', '#efe9de', '#dcd6d6'], path: '#f1ece3', edge: '#ddd5d2', dots: ['#efe2c4', '#e0d8e8', '#f6f1e6', '#d9cfc0'], sea: '#d8d3e0' },
      leaf: [0xd3cbdc, 0xe2dbe6, 0xc6bfd2, 0xe9dcc4], trunk: 0xb8a99a,
      mobs: { gummy: '星星团子', ghost: '云朵小羊', shroom: '月牙炮台', acorn: '星盾骑士' },
      waves: ['第一波 · 星星蹦蹦', '第二波 · 云羊漫步', '第三波 · 星盾巡礼'],
      props: {}, mechs: { stars: 2, gate: 1 },
      route: { battle: '圣殿战斗', event: '星轨奇遇' }, tag: '低重力星盘 · 双生星门' }
  ],
  // 0.10.193 地形机关的数值（exp-terrain.js）；dmg 都还要乘奶蛙攻击力系数
  terrain: {
    quicksand: { r: 4.2, every: 7.5, warn: 1.2, on: 3, pull: 4.6, pullP: 2.2, dmg: 4 },
    cactus: { r: 0.8, needles: 12, range: 7, dmg: 42, fuse: 0.35, respawn: 14 },
    oasis: { r: 2.4, heal: 5, pool: 45, refill: 2.5, cd: 1 },
    ice: { rx: 5.6, rz: 3.4, grip: 3.2, speed: 1.24, slide: 2.2 },
    snowball: { r0: 0.75, r1: 1.75, speed: 9.5, len: 17, dmg: 58, freeze: 2.2, respawn: 12 },
    brazier: { r: 2.8, warm: 8, heal: 3 },
    chill: { perHit: 0.12, max: 0.36, decay: 0.025 },
    bubble: { r: 1.1, hold: 2.6, dmg: 55, pop: 3.3, respawn: 9, drift: 0.7 },
    tide: { every: 11, warn: 1.8, push: 7.5, pushP: 3, dmg: 16, speed: 13 },
    clam: { r: 1.15, hits: 3, cookies: 10, gems: 6, respawn: 24 },
    vent: { r: 1.6, every: 6.5, warn: 1.1, dmg: 46, air: 1.0, lift: 0.9 },
    lava: { r: 3, every: 9.5, warn: 1.7, dmg: 24, enemyDmg: 75, bossDmg: 320, stag: 0.35 },
    stars: { r: 3.4, air: 1.55, slow: 0.4 },
    gate: { r: 1.15, cd: 1.3 }
  },
  // 0.10.200 环境（exp-env.js）：每章一个轻微的环境减益 + 两种本章特色小道具。
  //   pick 捡起来：t 秒内不受减益影响，并给 mod 里的增益；hit 碰一下 / 打一下触发效果。
  //   mod 字段：mv 移速倍率、dodge 闪避冷却倍率、aspd 攻速倍率、dmg 伤害倍率、heal 回血倍率、crit 暴击率加减。
  //   first 关卡开始几秒后第一次刷、every 之后每隔几秒（首领关 bossEvery）、max 同屏最多几件、life 放多久自己消失。
  env: {
    first: 3.5, every: 9, bossEvery: 13, max: 2, life: 20,
    cream: { name: '藤蔓绊脚', tip: '移速 -8%', mod: { mv: 0.92 },
      pick: { kind: 'dandelion', name: '蒲公英', buff: '轻快', tip: '移速 +18%', mod: { mv: 1.18 }, t: 9 },
      hit: { kind: 'berry', name: '野莓丛', tip: '碰一下掉两颗爱心', hearts: 2 } },
    dune: { name: '烈日当头', tip: '闪避冷却 +20%', mod: { dodge: 1.2 },
      pick: { kind: 'coconut', name: '冰椰子', buff: '清凉', tip: '回 8 血，闪避冷却 -20%', mod: { dodge: 0.8 }, heal: 8, t: 10 },
      hit: { kind: 'tumble', name: '风滚草', tip: '碰一下滚出去撞怪', dmg: 38, speed: 10, len: 11 } },
    frost: { name: '冻僵小手', tip: '攻速 -8%', mod: { aspd: 0.92 },
      pick: { kind: 'cocoa', name: '热可可', buff: '暖手', tip: '攻速 +15%，着凉马上好', mod: { aspd: 1.15 }, t: 10 },
      hit: { kind: 'iceflower', name: '冰晶花', tip: '碰一下冻住周围的怪', r: 4.2, freeze: 2.2, dmg: 20 } },
    coral: { name: '咸咸海风', tip: '伤害 -8%', mod: { dmg: 0.92 },
      pick: { kind: 'starfish', name: '幸运海星', buff: '海星祝福', tip: '伤害 +20%', mod: { dmg: 1.2 }, t: 10 },
      hit: { kind: 'conch', name: '贝壳号角', tip: '碰一下吹出一圈浪推开怪', r: 5.5, knock: 8, dmg: 30 } },
    ember: { name: '闷热蒸汽', tip: '回血效果 -30%', mod: { heal: 0.7 },
      pick: { kind: 'onsen', name: '温泉蛋', buff: '泡透', tip: '回 18 血，移速 +10%', mod: { mv: 1.1 }, heal: 18, t: 10 },
      hit: { kind: 'chestnut', name: '烤栗子', tip: '碰一下，过一会儿噼啪炸开晕怪', r: 3.4, fuse: 0.8, dmg: 48, stun: 1.2 } },
    astra: { name: '稀薄星尘', tip: '暴击率 -8%', mod: { crit: -0.08 },
      pick: { kind: 'meteor', name: '流星碎片', buff: '星光', tip: '暴击率 +20%', mod: { crit: 0.2 }, t: 10 },
      hit: { kind: 'cloudpad', name: '云朵弹床', tip: '踩上去弹到怪堆里', air: 0.9, cd: 1.5 } }
  },
  // ------------------------------------------------------------ 一局的节奏（秒）：三波怪 + 关底 Boss，目标 3~4 分钟
  waves: [
    { t: 0, name: '第一波 · 软糖散步', every: 1.15, pack: [2, 3], max: 26, kinds: { gummy: 6, ghost: 3 } },
    { t: 50, name: '第二波 · 蘑菇合唱', every: 0.95, pack: [2, 4], max: 34, kinds: { gummy: 4, shroom: 4, ghost: 3, acorn: 1 }, elite: 0.06 },
    { t: 105, name: '第三波 · 橡果骑士团', every: 0.8, pack: [3, 5], max: 44, kinds: { gummy: 3, shroom: 3, ghost: 5, acorn: 3 }, elite: 0.09 },
    { t: 160, name: '关底 · 布丁国王', boss: true, every: 2.6, pack: [2, 3], max: 14, kinds: { gummy: 3, ghost: 4 } }
  ],
  // ------------------------------------------------------------ 0.10.184 第二阶段：章节路线（exp-map.js 生成，一局约 5~7 分钟）
  // 6 排：开路战斗 → 三选一 ×3 → 营火 → 布丁国王。每排节点只连下一排相邻的节点。
  route: {
    rows: [['battle'], ['battle', 'event', 'treasure'], ['battle', 'elite', 'event'], ['event', 'battle', 'elite', 'treasure'], ['camp'], ['boss']],
    width: 3,
    // 节点种类：名字、图标颜色、说明（地图上点开看）
    kinds: {
      battle: { name: '林间战斗', color: '#e2bcc3', tip: '打退一阵点心怪，清场后拿升级卡和饼干' },
      elite: { name: '精英巢穴', color: '#dfab97', tip: '戴王冠的精英会一只只冒出来，全打倒才算过关；奖励更好的卡和徽章' },
      event: { name: '奇遇', color: '#acc6d6', tip: '林子里遇到点什么……' },
      treasure: { name: '宝箱', color: '#e5cd95', tip: '一只亮闪闪的宝箱：稀有以上的卡三选一，外加饼干' },
      camp: { name: '营火', color: '#e2b38c', tip: '坐下歇歇：回血、修炼或许愿' },
      boss: { name: '关底首领', color: '#c9b8d8', tip: '关底首领' }
    },
    // 每关时长（秒）和怪潮：wave 是上面 waves 的序号
    stage: { battle: { dur: 34, waves: [0, 0, 1, 2] }, elite: { dur: 36, wave: 1, eliteN: 2 }, boss: { wave: 3 } },
    stageCookies: { battle: 6, elite: 14 },
    treasure: { cookies: [18, 30] },
    eliteReward: { cookies: 12, badge: 0.6 },
    camp: { heal: 0.4, wish: 2 }
  },
  // 奇遇：每局最多出现不重复的几种。效果在 exp-map.js 的 EVENTS 里，数值在这里
  events: {
    mushroom: { name: '蘑菇赌约', bet: 0.25, win: 0.55 },
    lostpet: { name: '迷路的小宠物', heal: 0.25, gauge: 60 },
    spring: { name: '星砂泉', star: 4, heal: 0.15 },
    stall: { name: '糖果小摊', price: [20, 30, 45] },
    dummy: { name: '训练木桩', hpCost: 0.15 },
    mirror: { name: '许愿镜', hpCost: 0.1 },
    // 0.10.186 高风险奇遇
    cauldron: { name: '林间乱炖大锅', hpCost: 0.15, win: 0.5, cream: 25, creamHeal: 0.4, creamMax: 10 },
    slots: { name: '疯狂发条老虎机', price: 20, pulls: 3, jackpot: 0.1, pair: 0.32, boom: 0.22, boomHp: 0.12 },
    barter: { name: '神秘以物易物商人', hpCost: 0.2, cookieMin: 30 }
  },
  // ------------------------------------------------------------ 热度契约（首次打倒布丁国王后解锁）：每档热度都是看得懂的一句话
  heat: {
    contracts: [
      { id: 'hp', name: '厚皮点心', tip: '怪物生命 +25%', heat: 1, max: 3, mod: { hp: 0.25 } },
      { id: 'dmg', name: '尖牙软糖', tip: '怪物伤害 +30%', heat: 1, max: 2, mod: { dmg: 0.3 } },
      { id: 'crowd', name: '怪潮汹涌', tip: '怪物多 25%，刷得更快', heat: 1, max: 2, mod: { spawn: 0.25 } },
      { id: 'fast', name: '急性子', tip: '怪物预警缩短 15%、走得更快', heat: 2, max: 2, mod: { windup: -0.15, speed: 0.08 } },
      { id: 'red', name: '红光森林', tip: '咬人的怪 25% 改成红光（只能闪避）', heat: 2, max: 1, mod: { red: 0.25 } },
      { id: 'elite', name: '王冠满林', tip: '精英巢多一只精英，普通战斗也更常见精英', heat: 1, max: 2, mod: { eliteN: 1, elite: 0.04 } },
      { id: 'noregen', name: '不打盹', tip: '战斗中不再慢慢回血，营火回血减半', heat: 2, max: 1, mod: { noRegen: true } },
      { id: 'cards', name: '挑食', tip: '升级卡只给 2 张', heat: 2, max: 1, mod: { cards: -1 } },
      { id: 'king', name: '首领暴君', tip: '关底首领生命 +30%、出招更快', heat: 2, max: 2, mod: { bossHp: 0.3, bossCd: 0.12 } }
    ],
    rewardPer: 0.05,                       // 每 1 热度奖励 +5%
    milestones: [[4, 10], [8, 20], [12, 35], [16, 60]]   // 第一次以这个热度通关，额外星砂（只发一次）
  },
  // ------------------------------------------------------------ 奶蛙
  player: { hp: 120, speed: 5.6, radius: 0.55, dodgeCd: 0.9, dodgeTime: 0.3, dodgeDist: 4.4, pickup: 2.3, hurtGrace: 0.55,
    perfectWindow: 0.24,      // 怪物出手前这段时间内弹刀 / 闪避算“完美”
    witchTime: 2.6,           // 魔女时间（真实秒），期间敌人 0.22 倍速
    arena: 17.5 },
  // 武器顺序和原冒险一致（原存档 arsenal.weaponLevels[0..2]）：每级伤害 +15%，过载每级再 +5%
  weaponLevelBonus: 0.15, overloadBonus: 0.05,
  // 0.10.190 原冒险的武器锻造 / 过载，规则照原运行包（state.forgeWeapon / overloadWeapon）：
  //   锻造 0→10 级，每级 糖晶 8+4n+⌊n²/2⌋、饼干 12+10n；满 10 级后才能过载。
  //   过载 5 级，下表照抄原运行包（只给出发页显示用；真正扣费、掷概率都在原函数里做，价钱对不上原函数会拒绝，不扣东西）。
  //   第 1 级在原活动期间糖晶和材料 ×0.5，活动结束后 ×0.75（原运行包 IL()）。失败也会用掉材料（原规则）。
  overload: {
    max: 10,
    promo: { start: Date.parse('2026-10-04T16:58:00+08:00'), end: Date.parse('2026-10-09T16:58:00+08:00'), during: 0.5, after: 0.75 },
    materials: [['cream_cotton', '奶油棉'], ['caramel_button', '焦糖纽扣'], ['mint_fiber', '薄荷纤维']],
    steps: [
      { level: 1, chance: 0.5, name: '初醒光纹', cookies: 2400, starSand: 240, crystals: 650, materials: [120, 100, 80] },
      { level: 2, chance: 0.15, name: '流光回路', cookies: 6000, starSand: 700, crystals: 1800, materials: [360, 300, 240] },
      { level: 3, chance: 0.05, name: '辉晶共鸣', cookies: 16000, starSand: 1800, crystals: 5000, materials: [1000, 900, 800] },
      { level: 4, chance: 0.01, name: '双重星轨', cookies: 48000, starSand: 5200, crystals: 15000, materials: [3200, 3000, 2800] },
      { level: 5, chance: 0.001, name: '极昼星冕', cookies: 144000, starSand: 16000, crystals: 45000, materials: [10000, 9500, 9000] }
    ]
  },
  // 0.10.192 新武器养成（存在 naiwa-expedition-v1 的 rec.arms；原存档的旧锻造 / 过载只在第一次转换时读一次）
  //   攻击力 = 100 ×（1 + 等级加成）×（1 + 熟练）× 各种百分比；点按 / 长按伤害 = 武器基础伤害 × 攻击力 / 100。
  //   旧档对照：新 Lv = 旧锻造 Lv × 2 + 旧过载 × 8，★ = 旧过载。旧 Lv 10 = 新 Lv 20（★0 的上限），旧过载 5 = 新 Lv 60 ★5。
  // 0.10.205 战术层（exp-tactics.js）：战术怪出现率、首领半血蓄力、超武
  tactics: { base: 0.05, perTier: 0.035, elite: 0.55, prismEvery: 6.5, prismOn: 2.2, healPer: 0.005, stormAt: 0.5, stormPrep: 2.8, stormWindow: 0.7, stormDmg: 0.92,
    // 0.10.207 首领全屏震波的掩体：在奶蛙身边升起一块石头，石头背后（背对首领）那一片没有震波。第 1 章离得近、影子长；后面几章离得远一点，噩梦影子短
    cover: { r: 1.25, nearLat: [1.4, 2.2], farLat: [3.2, 4.6], len: 5.5, lenLater: 4.6, lenNightmare: 3.6, prepCh1: 3.4, hideBreak: 3.5 },
    // 第 1 章还没通关时的首领战：悄悄让“惊险赢下来”比“差一点输掉”多（界面上不显示）
    thrill: { saves: 3, lowHp: 0.35, take: 0.8, bossLow: 0.2, bossTake: 1.25, stormFloor: 0.12 }, pillarHp: 0.05, healerHp: 0.045, superLv: 8, superCd: 9 },
  maxMods: 4,          // 局内被动槽：武器改造最多 4 个（主动槽 = 流派 maxSchools 4 个）
  // 0.10.205 六章场地规则（exp-arena.js）
  arena: {
    cream: { z0: -1.6, z1: 0.4, bridges: [-5, 5], bw: 1.3, basketZ: 5.5, basketChance: 0.6, basketBonus: 40, greedyEvery: 7 },
    dune: { pillars: [[-6, -4], [1, -9], [6.5, 1.5]], pillarR: 1.1, oasisR: 2.3, stormCycle: [9, 2.5, 5], stormSlow: 0.4, stormDps: 0.02 },
    frost: { edge: 1.4, grip: 4.8, fallSpeed: 5, fallDmg: 0.12 },
    coral: { rocks: [[-7, -3], [7, -5], [0, 7]], rockR: 2.1, tideCycle: [8, 3, 7, 1.5], wetSlow: 0.35 },
    ember: { screens: [[-5, -4, 0.3], [5, -1, -0.4], [0, -9.5, 0]], screenW: 3.4, vents: [[-3.5, 3.5], [4.5, -6.5]], ventR: 1.6, ventCycle: [5, 1.2, 2], softFor: 6 },
    astra: { islands: [[0, 1, 10], [-12.5, -7, 4.3], [12.5, -7, 4.3]], fallDmg: 0.12 }
  },
  // 0.10.205 四档难度：普通 → 困难险境（通关普通解锁）→ 噩梦灾变（通关困难解锁）；星渊无限塔（通关第三章普通解锁）
  //   rec 推荐战力（再乘章节系数 chRec）；低于推荐时伤害打折、受伤加重（最多 −30% / +30%）；setDrop 掉落神装带套装的概率，minTier 掉落最低品质
  diffs: [
    { id: 'normal', name: '普通', hp: 1, dmg: 1, reward: 1, elite: 0, trait: 0, rec: 1, setDrop: 0, minTier: 0 },
    { id: 'hard', name: '困难险境', hp: 1.7, dmg: 1.4, reward: 1.6, elite: 0.06, eliteN: 1, trait: 0.12, rec: 1.7, setDrop: 0.3, minTier: 2 },
    { id: 'nightmare', name: '噩梦灾变', hp: 2.8, dmg: 1.9, reward: 2.5, elite: 0.12, eliteN: 1, trait: 0.25, rec: 2.8, setDrop: 0.6, minTier: 3 },
    { id: 'tower', name: '星渊无限塔', hp: 1, dmg: 1, reward: 1, elite: 0.04, trait: 0.08, rec: 1, setDrop: 0.25, minTier: 1 }
  ],
  chRec: [700, 1000, 1400, 1900, 2500, 3200],
  tower: { unlock: 'frost', grow: 0.16, bossEvery: 5, dur: 38, milestone: 5, tickets: 2 },
  // 0.10.205 神装套装（铁匠铺）：困难 / 噩梦 / 无限塔掉的神装可能带套装
  sets: {
    hunter: { name: '星轨猎手', two: '破盾增伤 +25%（盾卫、重甲、泡泡、首领护甲）', four: '首领克星：对首领和精英 +20%' },
    warm: { name: '暖阳守护', two: '击杀回血：每打倒一只回 1% 生命', four: '受伤后 3 秒内减伤 25%' },
    gale: { name: '疾风连击', two: '移动速度 +10%', four: '每打倒 25 只放一圈冲击波' }
  },
  // 0.10.204 悄悄的“丝血反杀”（界面上不显示）：只在关键战斗里生效——首领关、精英关、这一章还没通关时的每一关。
  //   参考很多动作游戏的做法：最后一点血其实比显示的“耐打”（隐藏的残血减伤 + 致命一击留 1 血的次数），残血时自己的伤害也悄悄高一点，
  //   让玩家常常能在丝血时反杀，记住“差点就输了”的那一下。每关重新计次，复活 / 自动巡游照常。
  clutch: { low: 0.25, take: 0.7, saves: 2, inv: 1.2, rage: 0.15, rageAt: 0.25 },
  arms: {
    baseAtk: 100,
    grow: {
      max: 60,
      caps: [20, 28, 36, 44, 52, 60],                     // ★0~★5 的等级上限：到上限要突破才能继续升
      early: 0.075,                                       // Lv 1~20 每级攻击 +7.5%（两级 = 原锻造一级 15%）
      band: 8,                                            // 20 级以后每 8 级一段，每段总共加 overload 表里那一级
      late: { crystals: [70, 22], cookies: [180, 45] },   // Lv 20 以后升一级的价钱：基础 + 每级递增
      materials: ['cream_cotton', 'caramel_button', 'mint_fiber'],
      // 突破 ★1~★5：价钱照原过载每级“一次”的价钱，必定成功（原过载要赌 50% / 15% / 5% / 1% / 0.1%，失败材料也没了）
      // 0.10.204：突破不再花星砂（星砂限流后太重）。缺的部分可以用星砂补，见 sandFill。
      breakCost: [
        { name: '初醒光纹', cookies: 2400, crystals: 650, materials: [120, 100, 80] },
        { name: '流光回路', cookies: 6000, crystals: 1800, materials: [360, 300, 240] },
        { name: '辉晶共鸣', cookies: 16000, crystals: 5000, materials: [1000, 900, 800] },
        { name: '双重星轨', cookies: 48000, crystals: 15000, materials: [3200, 3000, 2800] },
        { name: '极昼星冕', cookies: 144000, crystals: 45000, materials: [10000, 9500, 9000] }
      ],
      // 星砂补差价：1 星砂 = 2 糖晶 / 1 份材料 / 25 饼干；每样最多补一半（另一半得自己攒）。星砂不够时可以按 1 星钻 = 10 星砂补（经济系统原规则）。
      // 定价思路：补 ★1 缺的一半大约要 300~400 星砂（约 2 小时活跃游玩的星砂，或 30~40 星钻 ≈ ¥3~4），差一点时会想补、但不会便宜到不用攒。
      sandFill: { crystals: 2, cookies: 25, material: 1, maxShare: 0.5 }
    },
    overload: [0.10, 0.12, 0.15, 0.18, 0.25],            // 20 级以后每段加的攻击（和旧过载 1~5 级一一对应，累计 +80%）
    mastery: { per: 25, step: 0.01, cap: 0.12 },          // 熟练 = 用这把武器打过的房间数（旧档 arsenal.mastery 带过来）：每 25 间 +1% 攻击，封顶 +12%
    unlock: [4, 10, 16],                                  // 第 1 / 2 / 3 条词条：Lv 4 / 10 / 16 开（= 旧锻造 2 / 5 / 8）；第 4 条：突破 ★1 开
    formAt: 6,                                            // 形态：Lv 6 开（= 旧锻造 3）
    quality: [
      { name: '普通', color: '#9dbfa5' }, { name: '精良', color: '#9db7cd' },
      { name: '稀有', color: '#b5a6c8' }, { name: '传说', color: '#d9b97f' }
    ],
    // 品质概率（%）按这把武器的过载等级：过载越高越容易出好词条（每条单独掷）
    odds: [[55, 30, 12, 3], [45, 33, 17, 5], [36, 35, 22, 7], [28, 36, 26, 10], [20, 36, 31, 13], [12, 35, 36, 17]],
    affixes: {
      atk: { name: '攻击力', v: [4, 7, 10, 14], unit: '%' },
      crit: { name: '暴击率', v: [2, 3.5, 5, 7], unit: '%' },
      cdmg: { name: '暴击伤害', v: [8, 14, 20, 30], unit: '%' },
      spd: { name: '攻击速度', v: [3, 5, 7, 10], unit: '%' },
      elite: { name: '对精英和首领', v: [6, 10, 15, 22], unit: '%' },
      charge: { name: '长按伤害', v: [8, 13, 19, 26], unit: '%' },
      ctime: { name: '蓄力加快', v: [5, 8, 11, 15], unit: '%' },
      school: { name: '流派技能伤害', v: [6, 10, 14, 20], unit: '%' },
      stag: { name: '失衡削减', v: [8, 13, 18, 25], unit: '%' },
      move: { name: '移动速度', v: [2, 3, 4, 6], unit: '%' },
      pickup: { name: '拾取范围', v: [8, 12, 18, 25], unit: '%' },
      heal: { name: '击倒回血', v: [1, 1.5, 2, 3], unit: '' },
      shield: { name: '破盾增伤', v: [10, 16, 24, 34], unit: '%' },    // 0.10.205 对盾卫、重甲、泡泡、首领护甲
      boss: { name: '首领克星', v: [8, 12, 18, 26], unit: '%' }         // 0.10.205 只对首领
    },
    // 洗练：没锁的词条全部重掷，掷完自己选“保留新的 / 保留原来的”。每天第一次免费；有洗练券先用券
    reroll: { crystals: [20, 3], cookies: [60, 10], lockMul: 0.5, freePerDay: 1 },   // 价钱 = 基础 + 每个新 Lv 递增
    // 形态：照原冒险两种二选一（旧档 arsenal.forms 带过来，存 rec.arms.w[i].f，随时可换）；效果按新探险重写
    forms: [
      [{ id: 'pierce', name: '贯星', tip: '星弹多穿透 1 个敌人' }, { id: 'volley', name: '繁星', tip: '每发两侧再飞出 2 枚小星弹（各 45% 伤害），长按伤害 −12%' }],
      [{ id: 'long', name: '长柄', tip: '抡锤范围 +0.4 米' }, { id: 'heavy', name: '重心', tip: '抡锤伤害 +20%，间隔 +10%' }],
      [{ id: 'gale', name: '疾风', tip: '连斩间隔 −12%，伤害 −5%' }, { id: 'riposte', name: '回锋', tip: '极限闪避后下一刀伤害 +60%' }]
    ],
    // 突破特性：照原冒险三把武器的过载特性，突破 ★1 起生效，每多 1 星更强
    traits: [
      { name: '星纹贯穿', tip: function (ov) { return '每第 4 发变成强化星弹：伤害 +' + Math.round((0.2 + 0.1 * (ov - 1)) * 100) + '%，多穿透 1 个'; } },
      { name: '连续落锤', tip: function (ov) { return '长按跳劈落地后再补一锤余震：' + Math.round((0.4 + 0.1 * (ov - 1)) * 100) + '% 长按伤害'; } },
      { name: '薄荷追风', tip: function (ov) { return '每第 3 刀追加一道风刃：' + Math.round((0.45 + 0.1 * (ov - 1)) * 100) + '% 伤害，可穿透 2 个'; } }
    ],
    // 旧冒险存档转换（只做一次，原存档一个字都不改；经典版照样能玩原冒险）
    migrate: {
      gearSlot: { charm: 'bell', core: 'clasp', boots: 'ring' },   // 旧饰品 → 铁匠铺部位
      gearTier: [0, 1, 1, 2, 2, 3],                                // 旧饰品等级 0~5 → 神装品质
      tickets: { base: 3, perWins: 2, max: 20 },                   // 回归洗练券：3 张 + 旧冒险每胜 2 场 1 张，最多 20
      floor: [[10, 1], [20, 2]],                                   // 送初始词条时的保底品质：新 Lv ≥10 至少精良，≥20 至少稀有
      names: { mint_charm: '薄荷怀表', cream_charm: '奶油护符', star_charm: '星糖棱镜', mint_core: '薄荷齿轮', cream_core: '饼干胸针', star_core: '晨星徽章', mint_boots: '轻风鞋扣', cream_boots: '软糖鞋垫', star_boots: '流星鞋扣' }
    }
  },
  // 旧冒险饰品的隐藏加成：0.10.192 起旧饰品转换成铁匠铺神装后就不再算（exp-arms legacyOff）
  legacyGear: { core: { hp: 0.1 }, boots: { speed: 0.04 }, charm: { crit: 0.04 } },
  weapons: [
    { id: 'staff', name: '星糖法杖', art: 'assets/ui/weapon-staff.webp', card: 'assets/duel/cards/staff.webp', hue: '#8ec7ff',
      tap: { name: '棱镜星弹', dmg: 15, every: 0.36, range: 10, speed: 17, split: 2 },
      charge: { name: '聚怪法阵', time: 0.7, dmg: 70, r: 3.4, pull: 1.3 },
      tip: '点按：星弹命中后棱镜分裂 · 长按：法阵把怪吸到一起再炸开' },
    { id: 'hammer', name: '饼干重锤', art: 'assets/ui/weapon-hammer.webp', card: 'assets/duel/cards/hammer.webp', hue: '#ffb067',
      tap: { name: '抡锤', dmg: 34, every: 0.7, range: 2.8, arc: 2.6, knock: 3.6 },
      charge: { name: '蓄力跳劈', time: 0.85, dmg: 95, r: 3.5, leap: 5.5 },
      tip: '点按：大范围击退 · 长按：跳起来砸下，能砸碎盾牌、狠狠削失衡条' },
    { id: 'blades', name: '薄荷双刃', art: 'assets/ui/weapon-blades.webp', card: 'assets/duel/cards/blades.webp', hue: '#7fe0c4',
      tap: { name: '连斩', dmg: 12, every: 0.22, range: 2.3, arc: 1.9, backstab: 2 },
      charge: { name: '穿透一闪', time: 0.55, dmg: 48, dash: 6.5 },
      tip: '点按：快速连斩，闪避后接攻击是背刺双倍 · 长按：一闪穿过整排怪' }
  ],
  // ------------------------------------------------------------ 升级流派：每级都改弹道 / 形态 / 元素机制；满 5 级 + 对应信物 = 超武觉醒
  schools: {
    crescent: { name: '月牙刀光', color: '#e6cd8f', relic: 'watch', super: '新月回旋舞',
      lv: ['向前甩出一道宽幅月牙', '月牙更宽，能穿透一整排', '前后各一道', '月牙飞出去会回旋回来再砍一次', '十字四向月牙'],
      awake: '八道巨型月牙螺旋扩散，扫过整个屏幕' },
    frost: { name: '霜糖冰晶', color: '#a8ccd9', relic: 'globe', super: '冰雪城堡',
      lv: ['射出冰晶，命中减速', '连中 3 次冻成冰块', '冰块碎裂时溅出冰片打旁边的怪', '每 6 秒放一圈冰环', '冰片会继续冻住被溅到的怪'],
      awake: '冰柱从地下螺旋拔起，冻住全场再一起碎裂' },
    spark: { name: '跳跳电糖', color: '#e8dc9e', relic: 'bell', super: '雷云音乐会',
      lv: ['锯齿闪电连锁 3 只怪', '连锁 5 只', '闪电会分叉', '被电过的怪留下静电，过一会再电一次', '天上随机落雷'],
      awake: '头顶跟着一朵雷云，一秒落三道雷' },
    nebula: { name: '星云引力', color: '#bcaed1', relic: 'astrolabe', super: '银河黑洞',
      lv: ['放下小星云，把怪吸进去慢慢伤害', '星云变大、吸力更强', '星云最后坍缩爆炸', '同时两团星云', '星云绕着奶蛙转'],
      awake: '巨大黑洞吸住整个屏幕，再来一次大爆炸' },
    petal: { name: '花瓣风刃', color: '#e3bccb', relic: 'chime', super: '百花龙卷',
      lv: ['三片花瓣绕身旋转', '五片花瓣', '花瓣定时飞出去当风刃再飞回来', '走过的地方开小花，踩到回血', '花瓣变成小龙卷'],
      awake: '三股花瓣龙卷在场上横冲直撞' }
  },
  relics: {
    watch: { name: '星月怀表', school: 'crescent', tip: '月牙刀光满级后觉醒' },
    globe: { name: '雪花水晶球', school: 'frost', tip: '霜糖冰晶满级后觉醒' },
    bell: { name: '跳跳铃铛', school: 'spark', tip: '跳跳电糖满级后觉醒' },
    astrolabe: { name: '小星盘', school: 'nebula', tip: '星云引力满级后觉醒' },
    chime: { name: '花铃风铃', school: 'petal', tip: '花瓣风刃满级后觉醒' }
  },
  maxSchools: 4,
  // 武器改造（升级卡里也会出现；同样是肉眼可见的变化）
  mods: {
    staff: [{ id: 'prism3', name: '三棱镜', tip: '星弹分裂成 3 道' }, { id: 'bounce', name: '弹弹星', tip: '星弹打中后弹向下一只怪' }, { id: 'bigcircle', name: '大法阵', tip: '法阵半径 +40%，吸力更强' }],
    hammer: [{ id: 'quake', name: '震地波', tip: '抡锤落地时放出一圈地波' }, { id: 'double', name: '双连砸', tip: '蓄力跳劈落地再砸一次' }, { id: 'wide', name: '大锤头', tip: '锤子挥动范围 +35%' }],
    blades: [{ id: 'combo3', name: '三连舞', tip: '每第三下变成回旋斩' }, { id: 'ghost', name: '残影', tip: '一闪留下残影，过 0.4 秒再斩一次' }, { id: 'reach', name: '长刃', tip: '连斩距离 +30%' }]
  },
  xp: { base: 4, step: 3.2 },          // 升到下一级需要 base + step × 当前等级 颗糖星
  // ------------------------------------------------------------ 敌人（软萌怪物）。tel: yellow 可以弹刀，red 只能闪避
  enemies: {
    gummy: { name: '软糖团子', hp: 30, dmg: 10, speed: 2.5, r: 0.55, range: 1.35, windup: 0.62, cd: 1.9, tel: 'yellow', atk: 'bite', xp: 1, color: 0xff9cbc },
    ghost: { name: '棉花糖幽灵', hp: 18, dmg: 7, speed: 3.5, r: 0.45, range: 1.1, windup: 0.42, cd: 1.6, tel: 'yellow', atk: 'bite', xp: 1, color: 0xf5f0ff, float: true },
    pillar: { name: '蓄力石柱', hp: 1, dmg: 0, speed: 0, r: 0.9, range: 0, windup: 9, cd: 999, tel: 'yellow', atk: 'none', xp: 1, color: 0xd8c7a8 },
      shroom: { name: '蘑菇宝宝', hp: 28, dmg: 11, speed: 1.9, r: 0.55, range: 7.5, windup: 0.85, cd: 2.6, tel: 'red', atk: 'spore', aoe: 1.25, keep: 5.5, xp: 1, color: 0xff7a6b },
    acorn: { name: '橡果骑士', hp: 64, dmg: 14, speed: 2.1, r: 0.62, range: 5, windup: 0.8, cd: 2.8, tel: 'yellow', atk: 'charge', shield: 0.8, xp: 2, color: 0xc98a52 }
  },
  elite: { hp: 3.2, dmg: 1.4, scale: 1.4, xp: 6, badge: 0.35 },
  boss: {
    pudding: { name: '布丁国王 · 噗噜噜', hp: 2600, stagger: 520, r: 2.1, speed: 1.6, dmg: 22,
      phases: [1, 0.66, 0.33], phaseNames: ['摇摇布丁', '焦糖盔甲', '暴走甜点雨'] },
    // 0.10.193 各章关底首领：招式沿用布丁国王那一套（跳砸 / 横扫 / 翻滚 / 甜点雨 / 召唤），外形和名字按章节换
    sandking: { name: '法老沙堡甜点王 · 酥酥', short: '法老沙堡甜点王', hp: 2600, stagger: 520, r: 2.2, speed: 1.6, dmg: 22,
      phases: [1, 0.66, 0.33], phaseNames: ['沙堡摇摇', '琉璃砖甲', '流沙甜点雨'] },
    snowlord: { name: '绒毛雪山领主 · 呼噜噜', short: '绒毛雪山领主', hp: 2600, stagger: 540, r: 2.3, speed: 1.55, dmg: 23,
      phases: [1, 0.66, 0.33], phaseNames: ['雪球翻滚', '冰壳护甲', '暴风糖霜'] },
    octopus: { name: '章鱼船长 · 咕噜', short: '章鱼船长', hp: 2600, stagger: 520, r: 2.2, speed: 1.7, dmg: 22,
      phases: [1, 0.66, 0.33], phaseNames: ['舵轮摇摆', '贝壳铠甲', '墨汁甜点雨'] },
    golem: { name: '熔岩烘焙魔像 · 烤烤', short: '熔岩烘焙魔像', hp: 2700, stagger: 560, r: 2.3, speed: 1.45, dmg: 24,
      phases: [1, 0.66, 0.33], phaseNames: ['炉火温热', '焦岩护甲（引到熔岩泉眼能冲破）', '熔岩甜点雨'] },
    starkeeper: { name: '星轨钟摆守护者 · 叮铃', short: '星轨钟摆守护者', hp: 2700, stagger: 540, r: 2.2, speed: 1.65, dmg: 24,
      phases: [1, 0.66, 0.33], phaseNames: ['星环轻摆', '星盘护甲', '流星甜点雨'] },
    // 0.10.186 公会首领：90 秒爆发窗口，公会共用血条（hp 由公会战传进来）；阶段按时间切换；部位可以打坏
    dragon: { name: '巨型发条甜点魔龙', hp: 3000000, stagger: 1500, r: 2.8, speed: 1.2, dmg: 20, timed: 90, parryStag: 0.45,
      phases: [1, 0.66, 0.33], phaseNames: ['发条上弦', '奶油喷吐', '齿轮暴走'],
      parts: [{ id: 'wingL', name: '左翼', hp: 2200 }, { id: 'wingR', name: '右翼', hp: 2200 }, { id: 'key', name: '发条钥匙', hp: 3200 }, { id: 'crown', name: '奶油王冠', hp: 4200 }],
      partStar: 3 }
  },
  // ------------------------------------------------------------ 场地交互物
  props: { pinecone: { n: 3, dmg: 85, r: 3.3, fuse: 0.55, respawn: 12 }, mushroom: { n: 2, launch: 5.2, air: 0.9, dmg: 34, r: 2.6 },
    honey: { n: 2, r: 2.8, last: 8, slow: 0.45, heal: 2, respawn: 18 } },
  // ------------------------------------------------------------ 奖励（真实打完结算一次；倒下按比例保留）
  reward: { cookiePerKill: 0.55, cookieWin: 140, starWin: 8, starLose: 2, crystalWin: 2, matWin: [2, 4], keepOnLose: 0.65, cookieCap: 600 },
  // 星砂和饼干走原存档（NaiwaHost.grant + commit），失败整笔退回；流星券来源还没定，这里不产出
  // ------------------------------------------------------------ 0.10.146 装备（exp-gear.js 在用，第三阶段重做前原样保留）
  gear: {
    slots: {
      hat: { name: '帽子', w: 2, h: 2, main: 'hp', pool: ['hp', 'armor', 'crit', 'search'] },
      coat: { name: '外套', w: 2, h: 2, main: 'armor', pool: ['hp', 'armor', 'move', 'dash'] },
      trinket: { name: '饰品', w: 1, h: 1, main: null, pool: ['atk', 'spd', 'crit', 'move', 'search', 'dash'] },
      bag: { name: '背包', w: 2, h: 2, main: null, pool: ['search', 'move', 'hp'] }
    },
    equip: [['hat', 'hat'], ['coat', 'coat'], ['trinket1', 'trinket'], ['trinket2', 'trinket'], ['bag', 'bag']],
    names: {
      hat: ['小饼干帽', '奶油贝雷帽', '星星礼帽', '彩虹王冠'],
      coat: ['碎花围裙', '奶油雨衣', '饼干铠甲', '星河披风'],
      trinket: ['糖果项链', '铃铛手链', '四叶草胸针', '星星怀表'],
      bag: ['布袋', '野餐篮', '旅行背包', '饼干大背包']
    },
    bagGrid: [[6, 4], [6, 5], [7, 5], [8, 5]],
    // 探险里：搜索速度 = 拾取范围，闪身冷却 = 闪避冷却
    affixes: {
      atk: { name: '攻击', unit: '%', base: 6 }, spd: { name: '攻速', unit: '%', base: 5 }, hp: { name: '生命', unit: '', base: 12 },
      move: { name: '移速', unit: '%', base: 4 }, crit: { name: '暴击', unit: '%', base: 3 }, armor: { name: '减伤', unit: '%', base: 3 },
      search: { name: '拾取范围', unit: '%', base: 10 }, dash: { name: '闪避冷却', unit: '%', base: 8, minus: true }
    },
    caps: { armor: 60, dash: 50, crit: 60 },
    rarityWeights: [60, 30, 9, 1], rarityMul: [1, 1.35, 1.8, 2.4],
    levelMax: 5, levelBonus: 0.12,
    upgradeCost: [[60, 1], [100, 2], [160, 3], [240, 4], [340, 5]],
    forgeCost: { cookies: 120, mats: 3 },
    slotMat: { hat: 'cream_cotton', coat: 'cream_cotton', trinket: 'caramel_button', bag: 'mint_fiber' },
    matNames: { cream_cotton: '奶油棉', caramel_button: '焦糖纽扣', mint_fiber: '薄荷纤维' },
    salvage: [[10, 1], [25, 2], [60, 3], [150, 5]],
    value: [30, 80, 200, 500],
    stashMax: 40,
    drop: { crate: 0.05, chest: 0.16, vault: 0.5, elite: 0.12, boss: 1 },
    tier2Rarity: [40, 38, 18, 4],
    tier2LoseEquipped: 1
  },

  // ------------------------------------------------------------ 0.10.186 童话铁匠铺：看得见的神装（exp-gear.js 的 forge 部分）
  // 四个部位；品质 0 绿 → 1 蓝 → 2 紫 → 3 香槟金 → 4 欧泊虹彩。三件同部位同品质合成一件高一品。
  // 紫及以上每突破一次解锁一条“机制词条”（会改变玩法的那种），欧泊时所有机制再强一截。
  forge: {
    tiers: [
      { name: '青芽', color: '#9dbfa5', glow: '#e1ede2', mul: 1 },
      { name: '晴空', color: '#9db7cd', glow: '#e2ebf3', mul: 1.45 },
      { name: '星紫', color: '#b5a6c8', glow: '#ece5f2', mul: 2.05 },
      { name: '香槟金', color: '#d9b97f', glow: '#f6ecd4', mul: 2.8 },
      { name: '欧泊虹彩', color: '#e6c6cf', glow: '#fcf3f1', mul: 3.7 }
    ],
    slots: {
      weapon: { name: '副武器', stat: 'atk', base: 6, sub: 'crit', subBase: 1.5, mechs: ['meteor', 'echo', 'chain'],
        names: ['奶油木剑', '晴空星糖剑', '紫晶月牙刃', '香槟金流星锤', '欧泊虹光圣剑'] },
      bell: { name: '星铃护符', stat: 'gauge', base: 8, sub: 'hp', subBase: 8, mechs: ['blessing', 'magnet', 'fever'],
        names: ['青芽小铃', '晴空风铃', '星紫占星铃', '香槟金祈愿铃', '欧泊极光铃'] },
      clasp: { name: '披风徽扣', stat: 'hp', base: 14, sub: 'armor', subBase: 2, mechs: ['candyBomb', 'thorns', 'phase'],
        names: ['叶片纽扣', '云朵徽扣', '星紫流苏扣', '香槟金月桂扣', '欧泊天鹅扣'] },
      ring: { name: '发条戒指', stat: 'crit', base: 2.5, sub: 'dash', subBase: 4, mechs: ['pairTriple', 'bloom', 'overclock'],
        names: ['青芽发条', '晴空齿轮戒', '星紫双簧戒', '香槟金怀表戒', '欧泊永动戒'] }
    },
    // 机制词条：k 是强度（按品质 2/3/4 分别 ×1 / ×1.4 / ×2）
    mechs: {
      meteor: { name: '弹刀流星', tip: '完美弹刀后，一颗流星砸向身边怪最多的地方', icon: 'meteor' },
      echo: { name: '回响重击', tip: '蓄力攻击 0.35 秒后在原地再打一次（60% 伤害）', icon: 'echo' },
      chain: { name: '暴击连锁', tip: '暴击时闪电弹向附近 2 只怪', icon: 'chain' },
      blessing: { name: '开局祝福', tip: '每局第一关开场先挑一张传说祝福卡：一个流派直接升到 3 级（欧泊 4 级）', icon: 'bless' },
      magnet: { name: '星屑磁场', tip: '星运槽攒得快 25%，拾取范围 +30%', icon: 'magnet' },
      fever: { name: '萌宠狂热', tip: '主战宠物助攻冷却 -35%，连携处决伤害 +30%', icon: 'fever' },
      candyBomb: { name: '糖果炸弹', tip: '闪避时在原地留下一颗糖果炸弹，0.7 秒后爆炸', icon: 'bomb' },
      thorns: { name: '奶油反击', tip: '受伤时弹出一圈奶油冲击波', icon: 'thorns' },
      phase: { name: '星影闪', tip: '闪避冷却 -20%，极限闪避后下一击必定暴击', icon: 'phase' },
      pairTriple: { name: '对子变三连', tip: '幸运发条摇出对子时，按三连结算', icon: 'reel' },
      bloom: { name: '暴击绽放', tip: '暴击时炸开一圈花瓣，打旁边的怪', icon: 'bloom' },
      overclock: { name: '发条超频', tip: '星运爆发后 4 秒内攻速 +40%', icon: 'clock' }
    },
    mechK: [0, 0, 1, 1.4, 2],
    // 掉落：来源 → 各品质权重（精英、首领、宝箱、奇遇）
    drop: { elite: { chance: 0.55, w: [60, 32, 8, 0, 0] }, boss: { chance: 1, w: [20, 45, 28, 7, 0] }, chest: { chance: 0.45, w: [55, 35, 10, 0, 0] }, event: { chance: 1, w: [40, 40, 18, 2, 0] },
      honor: { chance: 1, w: [0, 0, 82, 16, 2] } },
    caps: { atk: 120, crit: 35, gauge: 80, hp: 400, armor: 30, dash: 35 },
    stashMax: 60,
    smartKeep: 0          // 一键合成：同部位同品质至少留几件不合（0 = 能合就合）
  },

  // ------------------------------------------------------------ 0.10.186 萌宠小队：1 主战 + 2 助战（exp-squad.js）
  squad: {
    // 主战宠物：跟着奶蛙、蹦跳、自动助攻（宠物等级 = 小窝亲密度等级 0~5，轻度加成）
    assist: { cd: 5.5, cdPerLv: 0.25, dmg: 42, dmgPerLv: 0.06, range: 8 },
    // 连携处决：精英或首领被打崩（蓄力重击 / 完美弹刀）后点亮
    combo: { boss: 900, elite: 1, star: { elite: 2, boss: 6 }, candy: { elite: 1, boss: 3 }, starCap: 30, candyCap: 10, window: { elite: 3.2 } },
    eliteBreak: 0.55,        // 精英失衡：累计（蓄力 ×3）伤害达到最大生命的这个比例
    // 助战羁绊：宠物种类 → 流派（元素状态 / 幸运倍率 / 护盾反击）；两只同流派 = 共鸣 ×1.6
    bonds: {
      elem: { name: '元素羁绊', tip: '命中有 18% 机会附加元素状态（冰霜减速 / 焦糖灼烧）', species: ['cat', 'fish', 'tea', 'poop'] },
      luck: { name: '幸运羁绊', tip: '星运槽攒得快 20%，摇奖金色符号多 6%', species: ['mouse', 'bottle', 'egg'] },
      shield: { name: '护盾羁绊', tip: '每 12 秒一层护盾，挡下伤害并反击', species: ['dog', 'chick'] }
    },
    phantom: { dur: 20, every: 0.55, dmg: 26, lines: ['我来帮忙啦！', '交给我！', '星星守夜团出动～', '一起打一起打！', '你家奶蛙好软，我罩你！'] }
  }
};
