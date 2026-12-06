/* 奶蛙探险 · 装备规则 NaiwaExpGear 1.0（0.10.186 童话铁匠铺）
 *
 * 两部分，都只管数据和规则（界面在 exp-forge.js，战斗效果在 exp-mech.js）：
 *   1. 旧寻宝装备（0.10.146，rec.gear）：函数和数值原样保留，老玩家身上的帽子 / 外套照常加成。
 *   2. 神装（0.10.186，rec.forge）：四个部位（主武器、星铃护符、披风徽扣、发条戒指），品质 0 青芽 → 4 欧泊虹彩；
 *      三件同部位同品质 → 合成一件高一品（三合一）；紫及以上每突破一次多一条“机制词条”。
 *      rec.forge = { items: { f1: {id, slot, tier, base, mechs:[id…], at} }, eq: {weapon, bell, clasp, ring}, next, merges, got }
 * 存档仍是 naiwa-expedition-v1（只多一个 forge 字段），原存档格式不变。
 */
(function () {
  'use strict';
  if (window.NaiwaExpGear) return;
  var CFG = window.NAIWA_EXP_CONFIG || {};
  var C = CFG.gear || {};

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pickIndex(w) { var s = 0, i; for (i = 0; i < w.length; i++) s += w[i]; var r = Math.random() * s; for (i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; } return w.length - 1; }

  // ================================================================ 1. 旧寻宝装备（原样）
  function ensure(rec) {
    var g = rec.gear;
    if (!g || typeof g !== 'object') g = rec.gear = {};
    if (!g.items || typeof g.items !== 'object') g.items = {};
    if (!Array.isArray(g.stash)) g.stash = [];
    if (!g.eq || typeof g.eq !== 'object') g.eq = {};
    C.equip.forEach(function (e) { if (g.eq[e[0]] === undefined || (g.eq[e[0]] && !g.items[g.eq[e[0]]])) g.eq[e[0]] = null; });
    g.stash = g.stash.filter(function (id) { return !!g.items[id]; });
    if (!(g.next > 0)) g.next = 1;
    return g;
  }
  function make(slot, rar, weights) {
    var S = C.slots[slot];
    if (rar == null) rar = pickIndex(weights || C.rarityWeights);
    var n = rar + 1, keys = S.pool.slice(), aff = [];
    if (S.main) { aff.push(S.main); keys.splice(keys.indexOf(S.main), 1); n--; }
    while (n > 0 && keys.length) { aff.push(keys.splice(Math.floor(Math.random() * keys.length), 1)[0]); n--; }
    var g = { slot: slot, rar: rar, lv: 0, name: C.names[slot][rar], aff: aff.map(function (k) {
      var A = C.affixes[k], v = A.base * C.rarityMul[rar] * rnd(0.8, 1.2);
      return { k: k, v: A.unit === '%' ? Math.max(1, Math.round(v)) : Math.max(2, Math.round(v)) };
    }) };
    if (slot === 'bag') g.grid = C.bagGrid[rar].slice();
    return g;
  }
  function randomSlot() { var s = ['hat', 'coat', 'trinket', 'trinket', 'bag']; return s[Math.floor(Math.random() * s.length)]; }
  function val(g, a) { return Math.round(a.v * (1 + C.levelBonus * (g.lv || 0))); }
  function affText(g, a) { var A = C.affixes[a.k]; return A.name + (A.minus ? ' -' : ' +') + val(g, a) + (A.unit === '%' ? '%' : ''); }
  function lines(g) { var out = []; if (g.grid) out.push('背包 ' + g.grid[0] + '×' + g.grid[1] + ' 格'); g.aff.forEach(function (a) { out.push(affText(g, a)); }); return out; }
  function sum(rec) {
    var g = ensure(rec), t = { atk: 0, spd: 0, hp: 0, move: 0, crit: 0, armor: 0, search: 0, dash: 0 }, grid = null;
    C.equip.forEach(function (e) {
      var it = g.eq[e[0]] && g.items[g.eq[e[0]]]; if (!it) return;
      it.aff.forEach(function (a) { t[a.k] = (t[a.k] || 0) + val(it, a); });
      if (it.grid) grid = it.grid;
    });
    for (var k in C.caps) t[k] = Math.min(t[k], C.caps[k]);
    t.grid = grid;
    return t;
  }
  function upgradeCost(g) { return g.lv >= C.levelMax ? null : { cookies: C.upgradeCost[g.lv][0], mats: C.upgradeCost[g.lv][1], mat: C.slotMat[g.slot] }; }
  function salvage(g) { var s = C.salvage[g.rar]; return { cookies: s[0] + (g.lv || 0) * 15, mats: s[1], mat: C.slotMat[g.slot] }; }
  function size(g) { var S = C.slots[g.slot]; return { w: S.w, h: S.h }; }
  function add(rec, g) { var G = ensure(rec); g.id = 'g' + (G.next++); G.items[g.id] = g; G.stash.unshift(g.id); return g; }
  function remove(rec, id) {
    var G = ensure(rec);
    delete G.items[id];
    G.stash = G.stash.filter(function (x) { return x !== id; });
    C.equip.forEach(function (e) { if (G.eq[e[0]] === id) G.eq[e[0]] = null; });
  }
  function slotName(g) { return C.slots[g.slot].name; }

  // ================================================================ 2. 神装（三合一 + 机制词条）
  var FC = CFG.forge || { tiers: [], slots: {}, mechs: {}, mechK: [], drop: {}, caps: {} };
  var SLOTS = ['weapon', 'bell', 'clasp', 'ring'];
  var MAXT = FC.tiers.length - 1;
  function fensure(rec) {
    var f = rec.forge;
    if (!f || typeof f !== 'object' || Array.isArray(f)) f = rec.forge = {};
    if (!f.items || typeof f.items !== 'object' || Array.isArray(f.items)) f.items = {};
    if (!f.eq || typeof f.eq !== 'object') f.eq = {};
    // 清理：坏掉的件丢掉；品质、部位夹到合法范围
    Object.keys(f.items).forEach(function (id) {
      var it = f.items[id];
      if (!it || SLOTS.indexOf(it.slot) < 0) { delete f.items[id]; return; }
      it.id = id; it.tier = Math.max(0, Math.min(MAXT, it.tier | 0));
      if (!Array.isArray(it.mechs)) it.mechs = [];
      if (it.set && !(CFG.sets || {})[it.set]) delete it.set;   // 0.10.205 套装
      it.mechs = it.mechs.filter(function (m) { return FC.slots[it.slot].mechs.indexOf(m) >= 0; }).slice(0, 3);
    });
    SLOTS.forEach(function (s) { if (!f.eq[s] || !f.items[f.eq[s]] || f.items[f.eq[s]].slot !== s) f.eq[s] = null; });
    if (!(f.next > 0)) f.next = 1;
    f.merges = Math.max(0, f.merges | 0); f.got = Math.max(0, f.got | 0);
    return f;
  }
  // 紫 1 条、金 2 条、欧泊 3 条（突破时补到这个数）
  function mechCount(tier) { return tier >= 4 ? 3 : tier >= 3 ? 2 : tier >= 2 ? 1 : 0; }
  function fillMechs(it) {
    var pool = FC.slots[it.slot].mechs.filter(function (m) { return it.mechs.indexOf(m) < 0; }), added = [];
    while (it.mechs.length < mechCount(it.tier) && pool.length) { var m = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; it.mechs.push(m); added.push(m); }
    return added;
  }
  function fmake(slot, tier, set) {
    if (SLOTS.indexOf(slot) < 0) slot = SLOTS[Math.floor(Math.random() * SLOTS.length)];
    var it = { slot: slot, tier: Math.max(0, Math.min(MAXT, tier | 0)), mechs: [], at: Date.now() };
    if (set && (CFG.sets || {})[set]) it.set = set;
    fillMechs(it);
    return it;
  }
  // 按来源掉一件（null = 没掉）
  function roll(src, rng, mul) {
    rng = rng || Math.random;
    var D = FC.drop[src]; if (!D) return null;
    if (rng() > Math.min(1, D.chance * (mul || 1))) return null;
    return fmake(SLOTS[Math.floor(rng() * SLOTS.length)], pickIndex(D.w));
  }
  function fadd(rec, it) {
    var f = fensure(rec);
    it.id = 'f' + (f.next++); f.items[it.id] = it; f.got++;
    if (!f.eq[it.slot]) f.eq[it.slot] = it.id;           // 空着的部位直接穿上
    return it;
  }
  function count(rec) { return Object.keys(fensure(rec).items).length; }
  function equip(rec, id) { var f = fensure(rec), it = f.items[id]; if (!it) return false; f.eq[it.slot] = id; return true; }
  function name(it) { var SD = it.set && (CFG.sets || {})[it.set]; return (SD ? SD.name.slice(0, 2) + '·' : '') + FC.slots[it.slot].names[it.tier]; }
  // 三合一：ids 三件同部位同品质；新件继承其中一件的机制（再按新品质补齐），身上穿着的那件合完直接穿新的
  function merge(rec, ids) {
    var f = fensure(rec);
    if (!Array.isArray(ids) || ids.length !== 3) return { ok: false, why: 'count' };
    if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) return { ok: false, why: 'dup' };
    var its = ids.map(function (id) { return f.items[id]; });
    if (its.some(function (x) { return !x; })) return { ok: false, why: 'missing' };
    var slot = its[0].slot, tier = its[0].tier;
    if (its.some(function (x) { return x.slot !== slot || x.tier !== tier; })) return { ok: false, why: 'mismatch' };
    if (tier >= MAXT) return { ok: false, why: 'max' };
    var keep = its.slice().sort(function (a, b) { return b.mechs.length - a.mechs.length; })[0];
    var wasEq = ids.indexOf(f.eq[slot]) >= 0;
    var it = { slot: slot, tier: tier + 1, mechs: keep.mechs.slice(), at: Date.now() };
    var setK = its.filter(function (x) { return x.set; }).map(function (x) { return x.set; })[0]; if (setK) it.set = setK;   // 0.10.205 合成保留套装
    var added = fillMechs(it);
    ids.forEach(function (id) { delete f.items[id]; });
    if (wasEq) f.eq[slot] = null;
    it.id = 'f' + (f.next++); f.items[it.id] = it; f.merges++;
    if (wasEq || !f.eq[slot]) f.eq[slot] = it.id;
    return { ok: true, item: it, added: added };
  }
  // 能合的组：同部位同品质 ≥ 3 件
  function groups(rec) {
    var f = fensure(rec), g = {};
    Object.keys(f.items).forEach(function (id) { var it = f.items[id]; if (it.tier >= MAXT) return; var k = it.slot + ':' + it.tier; (g[k] = g[k] || []).push(it); });
    return Object.keys(g).filter(function (k) { return g[k].length >= 3; }).map(function (k) { return { slot: g[k][0].slot, tier: g[k][0].tier, items: g[k] }; });
  }
  // 一键智能合成的计划：从低品质往高品质合，穿着的那件优先参与（合完直接穿新的），其余按“机制多的留下”
  // gate（0.10.187）：只合品质 < gate 的组；星紫 → 香槟金、香槟金 → 欧泊要神铸胚，必须自己点
  function smartPlan(rec, gate) {
    var copy = JSON.parse(JSON.stringify(fensure(rec))), plan = [], guard = 0;
    var fake = { forge: copy };
    while (guard++ < 60) {
      var gs = groups(fake).filter(function (g) { return gate == null || g.tier < gate; }).sort(function (a, b) { return a.tier - b.tier; });
      if (!gs.length) break;
      var G = gs[0], eqId = copy.eq[G.slot];
      var list = G.items.slice().sort(function (a, b) { return (b.id === eqId) - (a.id === eqId) || a.mechs.length - b.mechs.length; });
      var ids = list.slice(0, 3).map(function (x) { return x.id; });
      plan.push({ slot: G.slot, tier: G.tier, ids: ids });
      merge(fake, ids);
    }
    return plan;
  }
  // 重铸机制词条（0.10.187）：条数不变，换一组（尽量和原来不同）；扣费由外面先扣
  function reroll(rec, id) {
    var f = fensure(rec), it = f.items[id]; if (!it || !it.mechs.length) return { ok: false, why: 'none' };
    var old = it.mechs.slice(), all = FC.slots[it.slot].mechs, n = old.length;
    if (all.length <= n) return { ok: false, why: 'full' };
    var fresh = all.filter(function (m) { return old.indexOf(m) < 0; }), next = [];
    while (next.length < n && fresh.length) next.push(fresh.splice(Math.floor(Math.random() * fresh.length), 1)[0]);
    var rest = old.slice();
    while (next.length < n && rest.length) next.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
    it.mechs = next;
    return { ok: true, item: it, old: old };
  }
  function fsum(rec) {
    var f = fensure(rec), t = { atk: 0, crit: 0, gauge: 0, hp: 0, armor: 0, dash: 0 }, mechs = {}, sets = {};
    SLOTS.forEach(function (s) {
      var it = f.eq[s] && f.items[f.eq[s]]; if (!it) return;
      var S = FC.slots[s], mul = FC.tiers[it.tier].mul;
      t[S.stat] += S.base * mul; t[S.sub] += S.subBase * mul;
      var k = FC.mechK[it.tier] || 0;
      it.mechs.forEach(function (m) { mechs[m] = Math.max(mechs[m] || 0, k); });
      if (it.set) sets[it.set] = (sets[it.set] | 0) + 1;
    });
    for (var k in t) t[k] = Math.round(Math.min(t[k], FC.caps[k] == null ? 1e9 : FC.caps[k]) * 10) / 10;
    t.mechs = mechs; t.sets = sets;
    return t;
  }
  function statText(it) {
    var S = FC.slots[it.slot], mul = FC.tiers[it.tier].mul;
    var N = { atk: '攻击', crit: '暴击', gauge: '星运充能', hp: '生命', armor: '减伤', dash: '闪避冷却' };
    function one(k, v) { return N[k] + (k === 'dash' ? ' -' : ' +') + (Math.round(v * 10) / 10) + (k === 'hp' ? '' : '%'); }
    var out = [one(S.stat, S.base * mul), one(S.sub, S.subBase * mul)];
    var SD = it.set && (CFG.sets || {})[it.set]; if (SD) out.push('套装「' + SD.name + '」2 件：' + SD.two + '；4 件：' + SD.four);
    return out;
  }
  // 战力（只展示）：品质越高越多
  function power(rec) { var f = fensure(rec), p = 0; SLOTS.forEach(function (s) { var it = f.eq[s] && f.items[f.eq[s]]; if (it) p += [12, 26, 50, 90, 150][it.tier] + it.mechs.length * 18; }); return p; }

  window.NaiwaExpGear = {
    version: '1.0.0', cfg: C, ensure: ensure, make: make, randomSlot: randomSlot, lines: lines, affText: affText, val: val, sum: sum,
    upgradeCost: upgradeCost, salvage: salvage, size: size, add: add, remove: remove, slotName: slotName, pickIndex: pickIndex,
    forge: {
      cfg: FC, SLOTS: SLOTS, MAXT: MAXT, ensure: fensure, make: fmake, roll: roll, add: fadd, count: count, equip: equip, name: name,
      merge: merge, groups: groups, smartPlan: smartPlan, reroll: reroll, sum: fsum, statText: statText, power: power, mechCount: mechCount
    }
  };
})();
