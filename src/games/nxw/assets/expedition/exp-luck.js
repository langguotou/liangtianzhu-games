/* 奶蛙探险 · 幸运发条与徽章架 NaiwaExpLuck 0.1（0.10.182）
 * 只管规则（纯数据，不碰画面），exp.js 负责转盘、徽章跳动、升调音效和把“星运爆发”打到怪身上。
 *
 * 星运槽：打怪、弹刀、闪避、打失衡都会攒；满了自动转一次发条（不暂停战斗）。完美弹刀 / 极限闪避送一次“黄金摇奖”。
 * 一次摇奖：三个转轮各出一个符号 → 符号加“基础威力”，对子 / 三连加“连携倍率” →
 *   徽章架从左到右依次结算（加威力、加倍率、乘倍率、再次触发邻居、吞噬邻居）→ 威力 × 倍率 = 星运爆发。
 * 可以玩的地方：
 *   精简符号（simplify）：去掉一种符号，转轮更容易出对子 / 三连；
 *   相邻联动：回声铃铛 / 双子镜让左右邻居再触发一次，连锁齿轮按邻居触发次数加倍率；
 *   吞噬：贪吃糖罐每次结算前吃掉右边的徽章，永久变强；
 *   调整顺序：swap(i, j) 随时换位置（战斗中不暂停）。
 */
(function () {
  'use strict';
  if (window.NaiwaExpLuck) return;

  var RACK = 6;
  // 符号：base 是基础威力；img 是画面用的图（包里现成的食物 / 星砂图）
  var SYMBOLS = {
    cookie: { name: '饼干', base: 5, img: 'assets/care/food/cookie.webp' },
    berry: { name: '草莓', base: 6, img: 'assets/care/food/strawberry.webp' },
    milk: { name: '牛奶', base: 7, img: 'assets/care/food/milk.webp' },
    donut: { name: '甜甜圈', base: 8, img: 'assets/care/food/donut.webp' },
    pudding: { name: '布丁', base: 10, img: 'assets/care/food/pudding.webp' },
    star: { name: '星砂', base: 12, img: 'star-sand.svg' },
    moon: { name: '月亮', base: 15, img: 'moon' }
  };
  var POOL0 = { cookie: 4, berry: 3, milk: 3, donut: 2, pudding: 2, star: 2, moon: 1 };

  // 徽章：tier 0 普通 / 1 稀有 / 2 史诗；fire(c, self) 返回 [{op, v, note}]，op = base（加威力）/ madd（加倍率）/ mmul（乘倍率）/ retrig（再次触发邻居 dir）
  var BADGES = {
    cookie_pin: { name: '饼干胸针', tier: 0, glyph: 'cookie', tint: '#f3b36b', tip: '威力 +20',
      fire: function () { return [{ op: 'base', v: 20 }]; } },
    star_pin: { name: '星星徽章', tier: 0, glyph: 'star', tint: '#ffd75e', tip: '每个星砂符号威力 +10（没有也 +4）',
      fire: function (c) { var n = c.count('star'); return [{ op: 'base', v: n ? 10 * n : 4 }]; } },
    moon_pin: { name: '月亮徽章', tier: 1, glyph: 'moon', tint: '#b9a8ff', tip: '转出月亮：倍率 ×1.6，否则 ×1.1',
      fire: function (c) { return [{ op: 'mmul', v: c.count('moon') ? 1.6 : 1.1 }]; } },
    triple_pin: { name: '三连奖章', tier: 1, glyph: 'three', tint: '#ff9a9a', tip: '三连 ×3，对子 ×1.5',
      fire: function (c) { return c.triple ? [{ op: 'mmul', v: 3 }] : c.pair ? [{ op: 'mmul', v: 1.5 }] : []; } },
    echo_bell: { name: '回声铃铛', tier: 1, glyph: 'bell', tint: '#ffe07a', tip: '让左边的徽章再触发一次',
      fire: function () { return [{ op: 'retrig', v: -1 }]; } },
    mirror: { name: '双子镜', tier: 1, glyph: 'mirror', tint: '#9fd8ff', tip: '让右边的徽章再触发一次',
      fire: function () { return [{ op: 'retrig', v: 1 }]; } },
    greedy_jar: { name: '贪吃糖罐', tier: 2, glyph: 'jar', tint: '#ffb3d1', tip: '每次结算前吃掉右边的徽章，永久倍率 +0.6（吃得越多越凶）',
      devour: true,
      fire: function (c, self) { var s = self.stack || 0; return s ? [{ op: 'mmul', v: 1 + 0.6 * s, note: '已吃 ' + s }] : [{ op: 'madd', v: 0.2 }]; } },
    gear_cog: { name: '连锁齿轮', tier: 1, glyph: 'cog', tint: '#c9d3e0', tip: '左右邻居每触发过一次，倍率 +0.5',
      fire: function (c, self, i) { var n = c.firedAt(i - 1) + c.firedAt(i + 1); return [{ op: 'madd', v: 0.5 * n, note: '邻居 ' + n + ' 次' }]; } },
    clover: { name: '四叶草', tier: 0, glyph: 'clover', tint: '#a8e6a0', tip: '更容易转出金色符号；倍率 +0.5',
      luck: 0.08, fire: function () { return [{ op: 'madd', v: 0.5 }]; } },
    pop_candy: { name: '跳跳糖', tier: 0, glyph: 'candy', tint: '#ffa7c4', tip: '屏幕上每有一只怪，威力 +3',
      fire: function (c) { return [{ op: 'base', v: 3 * Math.min(40, c.enemies | 0) }]; } },
    honey_jar: { name: '蜂蜜罐', tier: 1, glyph: 'honey', tint: '#ffcf5a', tip: '每触发一次永久威力 +6（越转越香）',
      fire: function (c, self) { self.stack = (self.stack || 0) + 1; return [{ op: 'base', v: 6 * self.stack, note: '第 ' + self.stack + ' 勺' }]; } },
    witch_watch: { name: '魔女怀表', tier: 2, glyph: 'watch', tint: '#d7b8ff', tip: '黄金摇奖时倍率 ×2.5，平时 +0.5',
      fire: function (c) { return [c.golden ? { op: 'mmul', v: 2.5 } : { op: 'madd', v: 0.5 }]; } },
    astral_crest: { name: '星月纹章', tier: 2, glyph: 'crest', tint: '#ffe39a', tip: '穿着星月礼装：倍率 ×2（星月共鸣），否则 ×1.25',
      fire: function (c) { return [{ op: 'mmul', v: c.astral ? 2 : 1.25, note: c.astral ? '星月共鸣' : '' }]; } },
    pudding_crown: { name: '布丁王冠', tier: 2, glyph: 'crown', tint: '#ffd36b', tip: '倍率 ×1.8（打倒布丁国王才有）', boss: true,
      fire: function () { return [{ op: 'mmul', v: 1.8 }]; } }
  };
  var DROP = ['cookie_pin', 'star_pin', 'moon_pin', 'triple_pin', 'echo_bell', 'mirror', 'greedy_jar', 'gear_cog', 'clover', 'pop_candy', 'honey_jar', 'witch_watch', 'astral_crest'];
  var TIER_W = [10, 5, 2];

  function rngOf(r) { return typeof r === 'function' ? r : Math.random; }
  function pickW(table, rng) {
    var sum = 0, k; for (k in table) sum += table[k];
    var r = rng() * sum; for (k in table) { r -= table[k]; if (r <= 0) return k; }
    return k;
  }
  function make(id) { return BADGES[id] ? { id: id, stack: 0 } : null; }
  function newState() {
    var p = {}; for (var k in POOL0) p[k] = POOL0[k];
    return { pool: p, rack: new Array(RACK).fill(null), pending: null, gauge: 0, spins: 0, best: 0, removed: [] };
  }
  // 加一枚徽章：放进最左边的空位；满了就放在“待放”（玩家点一个位置替换，或丢掉）
  function addBadge(st, id) {
    var b = make(id); if (!b) return -1;
    for (var i = 0; i < RACK; i++) if (!st.rack[i]) { st.rack[i] = b; return i; }
    st.pending = b; return -1;
  }
  function placePending(st, i) {
    if (!st.pending || i < 0 || i >= RACK) return null;
    var old = st.rack[i]; st.rack[i] = st.pending; st.pending = null; return old;
  }
  function dropPending(st) { var p = st.pending; st.pending = null; return p; }
  function swap(st, i, j) {
    if (i === j || i < 0 || j < 0 || i >= RACK || j >= RACK) return false;
    var t = st.rack[i]; st.rack[i] = st.rack[j]; st.rack[j] = t; return true;
  }
  // 精简符号：去掉权重最低价值的一种（至少留 3 种）；返回去掉的符号
  function simplify(st, which) {
    var keys = Object.keys(st.pool).filter(function (k) { return st.pool[k] > 0; });
    if (keys.length <= 3) return null;
    var k = which && st.pool[which] ? which : keys.sort(function (a, b) { return SYMBOLS[a].base - SYMBOLS[b].base; })[0];
    delete st.pool[k]; st.removed.push(k);
    return k;
  }
  // 随机一枚掉落的徽章（已经在架子上的不重复给；boss 掉布丁王冠）
  function roll(st, rng, opt) {
    rng = rngOf(rng); opt = opt || {};
    if (opt.boss) return 'pudding_crown';
    var have = {}; st.rack.forEach(function (b) { if (b) have[b.id] = 1; });
    var table = {};
    DROP.forEach(function (id) { if (!have[id] && (id !== 'astral_crest' || opt.astral || rng() < 0.4)) table[id] = TIER_W[BADGES[id].tier]; });
    if (!Object.keys(table).length) DROP.forEach(function (id) { table[id] = 1; });
    return pickW(table, rng);
  }
  function luckOf(st) { var l = 0.1; st.rack.forEach(function (b) { if (b && BADGES[b.id].luck) l += BADGES[b.id].luck; }); return Math.min(0.5, l); }

  // 一次摇奖。ctx = { golden, enemies, astral, rng }。不改 rack 以外的东西；返回逐步结算的过程（画面按 steps 播放）
  function spin(st, ctx) {
    ctx = ctx || {};
    var rng = rngOf(ctx.rng), golden = !!ctx.golden, steps = [], base = 0, mult = 1;
    // 1 吞噬：贪吃糖罐吃掉右边邻居（从左往右，各吃一次）
    for (var i = 0; i < RACK; i++) {
      var b = st.rack[i];
      if (b && BADGES[b.id].devour && i + 1 < RACK && st.rack[i + 1] && !BADGES[st.rack[i + 1].id].devour) {
        var eaten = st.rack[i + 1]; st.rack[i + 1] = null; b.stack = (b.stack || 0) + 1;
        steps.push({ t: 'devour', i: i, j: i + 1, id: eaten.id, name: BADGES[eaten.id].name, stack: b.stack });
      }
    }
    // 2 转轮
    var reels = [], gl = Math.min(0.6, luckOf(st) + (ctx.luckAdd || 0));   // 0.10.186 幸运羁绊：金色符号多一点
    for (var r = 0; r < 3; r++) {
      var sym = pickW(st.pool, rng), gold = golden || rng() < gl;
      reels.push({ sym: sym, gold: gold });
    }
    var counts = {}; reels.forEach(function (x) { counts[x.sym] = (counts[x.sym] || 0) + 1; });
    var top = 0; for (var k in counts) top = Math.max(top, counts[k]);
    // 0.10.186 神装「发条戒指 · 对子变三连」：对子按三连结算
    var asT = !!ctx.pairTriple && top === 2;
    var c = { triple: top === 3 || asT, pair: top === 2 && !asT, golden: golden, enemies: ctx.enemies || 0, astral: !!ctx.astral,
      count: function (s) { return counts[s] || 0; }, fired: new Array(RACK).fill(0), firedAt: function (j) { return j >= 0 && j < RACK ? c.fired[j] : 0; } };
    reels.forEach(function (x, ri) {
      var add = SYMBOLS[x.sym].base * (x.gold ? 2 : 1);
      base += add;
      if (x.gold) mult += 0.5;
      steps.push({ t: 'reel', i: ri, sym: x.sym, gold: x.gold, add: add, base: base, mult: mult });
    });
    if (c.triple) { mult *= 3; steps.push({ t: 'combo', kind: 'triple', v: 3, base: base, mult: mult }); }
    else if (c.pair) { mult += 1; steps.push({ t: 'combo', kind: 'pair', v: 1, base: base, mult: mult }); }
    // 3 徽章从左到右；retrig 让邻居再触发一次（被再次触发的徽章如果自己也是 retrig 就不再连锁，避免死循环）
    function fire(i, retrig) {
      var b = st.rack[i]; if (!b) return;
      var ops = BADGES[b.id].fire(c, b, i) || [];
      c.fired[i]++;
      ops.forEach(function (o) {
        if (o.op === 'retrig') {
          var j = i + o.v;
          steps.push({ t: 'badge', i: i, id: b.id, op: 'retrig', v: o.v, base: base, mult: mult, retrig: retrig });
          if (!retrig && j >= 0 && j < RACK && st.rack[j] && BADGES[st.rack[j].id].fire !== BADGES.echo_bell.fire && BADGES[st.rack[j].id].fire !== BADGES.mirror.fire) fire(j, true);
          return;
        }
        if (o.op === 'base') base += o.v;
        else if (o.op === 'madd') mult += o.v;
        else if (o.op === 'mmul') mult *= o.v;
        steps.push({ t: 'badge', i: i, id: b.id, op: o.op, v: o.v, note: o.note || '', base: base, mult: mult, retrig: retrig });
      });
    }
    for (i = 0; i < RACK; i++) fire(i, false);
    if (golden) { mult *= 2; steps.push({ t: 'golden', v: 2, base: base, mult: mult }); }
    mult = Math.min(25, Math.round(mult * 100) / 100);
    var power = Math.round(base * mult);
    st.spins++; st.best = Math.max(st.best, power);
    return { reels: reels, golden: golden, steps: steps, base: base, mult: mult, power: power, triple: c.triple, pair: c.pair };
  }

  // 徽章的小图（贴纸风：白边圆章 + 简单图形），给界面用；glyph 不认识时画一颗星
  var GLYPH = {
    cookie: '<circle cx="32" cy="33" r="15" fill="#e8a75c"/><circle cx="26" cy="29" r="2.6" fill="#7a4a2a"/><circle cx="37" cy="31" r="2.4" fill="#7a4a2a"/><circle cx="31" cy="39" r="2.4" fill="#7a4a2a"/>',
    star: '<path d="M32 15l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z" fill="#ffd24a" stroke="#c98a1c" stroke-width="2" stroke-linejoin="round"/>',
    moon: '<path d="M38 16a17 17 0 1 0 8 29a13 13 0 1 1-8-29z" fill="#fff1a8" stroke="#c9a33a" stroke-width="2"/>',
    three: '<circle cx="21" cy="33" r="6" fill="#ff7a8a"/><circle cx="32" cy="33" r="6" fill="#ff7a8a"/><circle cx="43" cy="33" r="6" fill="#ff7a8a"/>',
    bell: '<path d="M22 40c0-12 4-20 10-20s10 8 10 20z" fill="#ffd34d" stroke="#b9861d" stroke-width="2"/><rect x="19" y="39" width="26" height="5" rx="2.5" fill="#f2b33a"/><circle cx="32" cy="47" r="3" fill="#b9861d"/>',
    mirror: '<ellipse cx="32" cy="29" rx="11" ry="13" fill="#dff3ff" stroke="#6aa8d8" stroke-width="3"/><rect x="30" y="41" width="4" height="10" rx="2" fill="#6aa8d8"/>',
    jar: '<rect x="21" y="23" width="22" height="24" rx="8" fill="#ffd0e2" stroke="#d6709a" stroke-width="2.5"/><rect x="24" y="18" width="16" height="6" rx="3" fill="#d6709a"/><circle cx="28" cy="34" r="2" fill="#7a3a52"/><circle cx="36" cy="34" r="2" fill="#7a3a52"/>',
    cog: '<circle cx="32" cy="32" r="12" fill="none" stroke="#7d8a9c" stroke-width="7" stroke-dasharray="5 4"/><circle cx="32" cy="32" r="6" fill="#aeb9c8"/>',
    clover: '<circle cx="26" cy="27" r="6" fill="#6cc86a"/><circle cx="38" cy="27" r="6" fill="#6cc86a"/><circle cx="26" cy="38" r="6" fill="#6cc86a"/><circle cx="38" cy="38" r="6" fill="#6cc86a"/><path d="M32 33l6 14" stroke="#4a9a48" stroke-width="2.5"/>',
    candy: '<circle cx="32" cy="32" r="9" fill="#ff8fb6"/><path d="M23 32l-8-6v12zM41 32l8-6v12z" fill="#ffc3d8"/><path d="M27 28l10 8" stroke="#fff" stroke-width="2.5"/>',
    honey: '<path d="M22 26h20v16a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8z" fill="#ffc94a" stroke="#c98a1c" stroke-width="2"/><path d="M22 26c4 5 8-2 10 4s8-2 10-4" fill="#ffe08a"/>',
    watch: '<circle cx="32" cy="34" r="13" fill="#f4ecff" stroke="#8b6bd6" stroke-width="3"/><path d="M32 34V26M32 34l6 3" stroke="#5a3fa8" stroke-width="2.5" stroke-linecap="round"/><rect x="29" y="16" width="6" height="5" rx="2" fill="#8b6bd6"/>',
    crest: '<path d="M32 16l14 6v10c0 9-6 15-14 18-8-3-14-9-14-18V22z" fill="#2b3474" stroke="#e8c463" stroke-width="2.5"/><path d="M36 24a8 8 0 1 0 3 14a6 6 0 1 1-3-14z" fill="#ffe39a"/>',
    crown: '<path d="M18 40l3-16 7 8 4-11 4 11 7-8 3 16z" fill="#ffd24a" stroke="#c98a1c" stroke-width="2" stroke-linejoin="round"/><rect x="18" y="40" width="28" height="5" rx="2" fill="#f2b33a"/>'
  };
  function badgeSvg(id) {
    var B = BADGES[id] || {}, g = GLYPH[B.glyph] || GLYPH.star;
    var ring = ['#ffffff', '#cfe7ff', '#ffe2a8'][B.tier || 0];
    return '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" fill="' + ring + '"/><circle cx="32" cy="32" r="25" fill="' + (B.tint || '#fff') + '"/>' +
      '<circle cx="32" cy="32" r="25" fill="none" stroke="#5a3b28" stroke-width="2.5"/>' + g + '</svg>';
  }
  var MOON_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M40 10a23 23 0 1 0 12 40a17 17 0 1 1-12-40z" fill="#ffe680" stroke="#c99a2a" stroke-width="3"/><circle cx="22" cy="40" r="2" fill="#fff8cc"/></svg>';

  window.NaiwaExpLuck = {
    version: '0.1.0', RACK: RACK, SYMBOLS: SYMBOLS, BADGES: BADGES, DROP: DROP,
    newState: newState, addBadge: addBadge, placePending: placePending, dropPending: dropPending, swap: swap,
    simplify: simplify, roll: roll, spin: spin, luckOf: luckOf, badgeSvg: badgeSvg, moonSvg: MOON_SVG
  };
})();
