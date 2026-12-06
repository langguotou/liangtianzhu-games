/* 奶蛙探险 · 武器养成 NaiwaExpArms 0.2（0.10.192）
 *
 * 新探险自己的一套武器养成：等级 Lv 1~60、突破 ★0~5、熟练、形态、词条与洗练、突破特性。
 *   - 全部存在 naiwa-expedition-v1 的 rec.arms（v 仍是 1）：
 *       { v:1, w:[{ lv, star, m(熟练房间数), f(形态 0/1), a:[{k,q}|null ×4], lk:[bool×4], pend:{a,at}|null, n }×3],
 *         tickets, free:'北京日期', mig:{...}|null, migSeen }
 *     词条只存 键 + 品质，数值从 exp.config.js 的 arms 取（以后调数值不用改存档）。
 *   - 原存档 nailong-mobile-v2 的 arsenal.weaponLevels / overloadLevels / forms / mastery 只在第一次转换时读一次，之后不读也不写
 *     （经典版照样用它们玩原冒险）。升级、突破、洗练花的饼干 / 星砂 / 糖晶 / 材料仍是原存档里的同一份钱。
 *   - 旧档对照：新 Lv = 旧锻造 Lv × 2 + 旧过载 × 8（旧 0 级 → 新 Lv 1），★ = 旧过载；形态、熟练原样带过来。
 *     攻击曲线按这个对照设计：换算前后攻击力相同（旧 0 级的会多 7.5%）。
 *   - 洗练先付钱、结果先放 pend，玩家选“保留新的 / 原来的”才落定（刷新页面也还是同一个结果，不能白嫖重掷）。
 */
(function () {
  'use strict';
  if (window.NaiwaExpArms) return;
  var C = window.NAIWA_EXP_CONFIG || {}, A = C.arms || {};
  var AFF = A.affixes || {}, KEYS = Object.keys(AFF), MAXSLOT = 4;
  var G = A.grow || { max: 60, caps: [20, 28, 36, 44, 52, 60], early: 0.075, band: 8 };
  var STARS = G.caps.length - 1;
  function H() { return window.NaiwaHost || null; }
  function data() { try { return (H() && H().data()) || null; } catch (e) { return null; } }
  function ars(d) { return (d && d.arsenal) || {}; }
  function bjDay(t) { return new Date((t || Date.now()) + 8 * 3600e3).toISOString().slice(0, 10); }
  function cleanAff(x) { if (!x || typeof x !== 'object' || KEYS.indexOf(x.k) < 0) return null; return { k: x.k, q: Math.max(0, Math.min(3, x.q | 0)) }; }
  function clampI(v, a, b) { v = Math.floor(+v || 0); return v < a ? a : v > b ? b : v; }
  function rows(rec) { return ensure(rec).w; }

  // ------------------------------------------------------------ 存档
  function ensure(rec) {
    var m = rec.arms;
    if (!m || typeof m !== 'object' || Array.isArray(m)) m = rec.arms = {};
    m.v = 1;
    if (!Array.isArray(m.w)) m.w = [];
    for (var i = 0; i < 3; i++) {
      var w = m.w[i]; if (!w || typeof w !== 'object' || Array.isArray(w)) w = m.w[i] = {};
      w.star = clampI(w.star, 0, STARS);
      w.lv = clampI(w.lv || 1, 1, G.caps[w.star]);
      w.m = clampI(w.m, 0, 999999);
      w.f = w.f === 1 ? 1 : 0;
      var a = Array.isArray(w.a) ? w.a : [];
      w.a = [0, 1, 2, 3].map(function (k) { return cleanAff(a[k]); });
      var lk = Array.isArray(w.lk) ? w.lk : [];
      w.lk = [0, 1, 2, 3].map(function (k) { return lk[k] === true; });
      if (w.pend && (typeof w.pend !== 'object' || !Array.isArray(w.pend.a))) w.pend = null;
      if (w.pend) { var pa = w.pend.a; w.pend = { a: [0, 1, 2, 3].map(function (k) { return cleanAff(pa[k]); }), at: +w.pend.at || 0 }; }
      else w.pend = null;
      w.n = Math.max(0, w.n | 0);
    }
    m.w.length = 3;
    m.tickets = Math.max(0, Math.min(999, m.tickets | 0));
    if (typeof m.free !== 'string') m.free = '';
    if (m.mig != null && (typeof m.mig !== 'object' || Array.isArray(m.mig))) m.mig = null;
    m.migSeen = m.migSeen === true;
    return m;
  }
  // 这几个函数第一个参数是探险记录 rec（以前是原存档 d；这版起新养成只看 rec）
  function lvOf(rec, wi) { return rows(rec)[wi].lv; }
  function starOf(rec, wi) { return rows(rec)[wi].star; }
  function capOf(star) { return G.caps[clampI(star, 0, STARS)]; }

  // ------------------------------------------------------------ 攻击曲线
  // Lv 1~20 每级 +7.5%；之后每 8 级一段，每段加的总量 = 原过载表那一级（10% / 12% / 15% / 18% / 25%），段内平分
  function lvBonus(lv) {
    lv = clampI(lv, 1, G.max);
    var b = G.early * Math.min(lv, G.caps[0]), T = A.overload || [], over = lv - G.caps[0];
    for (var s = 0; over > 0 && s < T.length; s++) { var n = Math.min(G.band, over); b += T[s] * n / G.band; over -= n; }
    return b;
  }
  function overloadSum(ov) { var t = 0, T = A.overload || []; for (var i = 0; i < ov && i < T.length; i++) t += T[i]; return t; }
  // 旧档等价：新 Lv 对应的旧锻造等级（首领血量等按旧数值调过的地方用它）
  function lvEq(lv) { return Math.min(10, Math.max(0, lv) / 2); }

  // ------------------------------------------------------------ 升级 / 突破的价钱
  // 升级：Lv 1~20 每级是原锻造一级价钱的一半（两级新 Lv = 一级旧锻造）；20 级以后按段涨
  function lvCost(lv) {
    if (lv < G.caps[0]) { var L = Math.floor(lv / 2); return { crystals: Math.ceil((8 + 4 * L + Math.floor(L * L / 2)) / 2), cookies: Math.ceil((12 + 10 * L) / 2) }; }
    var U = G.late || { crystals: [70, 22], cookies: [180, 45] }, k = lv - G.caps[0];
    return { crystals: U.crystals[0] + U.crystals[1] * k, cookies: U.cookies[0] + U.cookies[1] * k };
  }
  // 突破：价钱照原过载每一级“一次”的价钱，必定成功（原来要赌成功率）
  function starCost(star) {
    var s = (G.breakCost || [])[star]; if (!s) return null;
    var c = { cookies: s.cookies, crystals: s.crystals }; if (s.starSand) c.starSand = s.starSand;   // 0.10.204 突破默认不花星砂
    (G.materials || []).forEach(function (k, i) { c[k] = s.materials[i]; });
    return c;
  }
  function plan(rec, wi) {
    var w = rows(rec)[wi], cap = capOf(w.star), atMax = w.lv >= G.max;
    if (atMax) return { kind: 'max' };
    if (w.lv < cap) return { kind: 'lv', cost: lvCost(w.lv), to: w.lv + 1 };
    return { kind: 'star', cost: starCost(w.star), to: w.star + 1, name: ((G.breakCost || [])[w.star] || {}).name || '' };
  }
  // 0.10.204 星砂补差价：缺的每样最多补 maxShare；返回 { ok, sand, parts:{k:补多少}, blocked:[超过一半补不了的] }
  function fillPlan(d, cost) {
    var F = G.sandFill || { crystals: 2, cookies: 25, material: 1, maxShare: 0.5 }, out = { ok: true, sand: 0, parts: {}, blocked: [] };
    if (!cost) return { ok: false, sand: 0, parts: {}, blocked: [] };
    Object.keys(cost).forEach(function (k) {
      if (k === 'starSand') return;
      var short = cost[k] - have(d, k); if (short <= 0) return;
      if (short > Math.floor(cost[k] * F.maxShare)) { out.ok = false; out.blocked.push(k); return; }
      var per = k === 'crystals' ? F.crystals : k === 'cookies' ? F.cookies : F.material;
      out.parts[k] = short; out.sand += Math.ceil(short / per);
    });
    if (!Object.keys(out.parts).length && !out.blocked.length) out.ok = false;   // 不缺东西
    return out;
  }
  // 把补来的东西先加到原存档上（调用方已经扣了星砂；之后 upgrade 正常扣）
  function addParts(d, parts) {
    Object.keys(parts).forEach(function (k) {
      if (k === 'crystals') d.arsenal.crystals = (d.arsenal.crystals | 0) + parts[k];
      else if (k === 'cookies') d.cookies = (d.cookies | 0) + parts[k];
      else { d.materials = d.materials || {}; d.materials[k] = (d.materials[k] | 0) + parts[k]; }
    });
  }
  function have(d, k) { return k === 'crystals' ? (ars(d).crystals | 0) : k === 'cookies' || k === 'starSand' ? (d[k] | 0) : ((d.materials || {})[k] | 0); }
  function missing(d, cost) { return cost ? Object.keys(cost).filter(function (k) { return have(d, k) < cost[k]; }) : []; }
  function pay(d, cost) {
    Object.keys(cost).forEach(function (k) {
      if (k === 'crystals') d.arsenal.crystals = (d.arsenal.crystals | 0) - cost[k];
      else if (k === 'cookies' || k === 'starSand') d[k] = (d[k] | 0) - cost[k];
      else { d.materials = d.materials || {}; d.materials[k] = (d.materials[k] | 0) - cost[k]; }
    });
  }
  // 升一级或突破一次：直接改原存档对象 d 的钱和 rec，调用方负责保存和失败退回
  function upgrade(rec, wi, d) {
    d = d || data(); var w = rows(rec)[wi], p = plan(rec, wi);
    if (!d || !d.arsenal) return { ok: false, why: 'nodata' };
    if (p.kind === 'max') return { ok: false, why: 'max' };
    var miss = missing(d, p.cost); if (miss.length) return { ok: false, why: 'cost', miss: miss };
    pay(d, p.cost);
    if (p.kind === 'lv') w.lv++; else w.star++;
    return { ok: true, kind: p.kind, lv: w.lv, star: w.star, name: p.name || '' };
  }

  // ------------------------------------------------------------ 规则
  function slots(lv, star) { var n = 0; (A.unlock || [4, 10, 16]).forEach(function (l) { if (lv >= l) n++; }); return n + (star >= 1 ? 1 : 0); }
  function slotsOf(rec, wi) { var w = rows(rec)[wi]; return slots(w.lv, w.star); }
  function unlockText(k) { var u = A.unlock || [4, 10, 16]; return k < u.length ? '升到 Lv ' + u[k] + ' 解锁' : '突破 ★1 解锁'; }
  function rollQ(star, rng, floor) {
    var w = (A.odds || [[55, 30, 12, 3]])[Math.min(5, star | 0)] || [55, 30, 12, 3], t = 0, s = 0, i;
    for (i = 0; i < w.length; i++) t += w[i];
    var x = rng() * t;
    for (i = 0; i < w.length; i++) { s += w[i]; if (x < s) break; }
    return Math.max(floor | 0, Math.min(3, i));
  }
  function rollKey(exclude, rng) {
    var pool = KEYS.filter(function (k) { return exclude.indexOf(k) < 0; });
    if (!pool.length) pool = KEYS.slice();
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }
  function value(a) { var D = a && AFF[a.k]; return D ? D.v[a.q] : 0; }
  function text(a) { var D = a && AFF[a.k]; if (!D) return ''; var v = D.v[a.q]; return D.name + ' +' + v + D.unit; }
  // 新解锁的词条位自动掷一条（不花钱）；返回这次新加的条数
  function sync(rec) {
    var m = ensure(rec), added = 0;
    for (var wi = 0; wi < 3; wi++) {
      var w = m.w[wi], n = slots(w.lv, w.star);
      for (var k = 0; k < n; k++) if (!w.a[k]) {
        var ex = w.a.filter(Boolean).map(function (x) { return x.k; });
        w.a[k] = { k: rollKey(ex, Math.random), q: rollQ(w.star, Math.random, k === 3 ? 1 : 0) };
        added++;
      }
    }
    return added;
  }
  function active(rec, wi) { var w = rows(rec)[wi]; return w.a.slice(0, slots(w.lv, w.star)); }
  function sum(rec, wi) {
    var o = {}; KEYS.forEach(function (k) { o[k] = 0; });
    active(rec, wi).forEach(function (a) { if (a) o[a.k] += value(a); });
    return o;
  }
  function masteryOf(rec, wi) {
    var M = A.mastery || { per: 25, step: 0.01, cap: 0.12 }, rooms = rows(rec)[wi].m, b = Math.min(M.cap, Math.floor(rooms / M.per) * M.step);
    return { rooms: rooms, bonus: b, next: b >= M.cap ? 0 : M.per - rooms % M.per };
  }
  function addMastery(rec, wi, n) { if (wi < 0 || wi > 2) return; var w = rows(rec)[wi]; w.m = Math.min(999999, w.m + Math.max(0, n | 0)); }
  function formOpen(rec, wi) { return lvOf(rec, wi) >= (A.formAt || 6); }
  function formOf(rec, wi) { if (!formOpen(rec, wi)) return null; var F = (A.forms || [])[wi] || []; return F[rows(rec)[wi].f] || null; }
  function setForm(rec, wi, f) { if (!formOpen(rec, wi)) return false; rows(rec)[wi].f = f === 1 ? 1 : 0; return true; }
  function traitOf(rec, wi) { var st = starOf(rec, wi), T = (A.traits || [])[wi]; if (!T || st < 1) return null; return { name: T.name, ov: st, tip: T.tip(st), k: [0.2, 0.4, 0.45][wi] + 0.1 * (st - 1), id: ['star4', 'aftershock', 'wind3'][wi] }; }
  // 等级 + 熟练的攻击倍率（不含词条、装备）
  function atkMult(rec, wi) { return (1 + lvBonus(lvOf(rec, wi))) * (1 + masteryOf(rec, wi).bonus); }
  // exp-profile.stats 用：一把武器的全部加成
  function mods(rec, wi) {
    var w = rows(rec)[wi];
    return { lv: w.lv, star: w.star, lvEq: lvEq(w.lv), atkMult: atkMult(rec, wi), mastery: masteryOf(rec, wi), aff: sum(rec, wi), form: formOf(rec, wi), trait: traitOf(rec, wi) };
  }
  // 战斗用的武器定义：原配置复制一份，按形态 / 突破特性 / 词条改（原配置对象不动）
  function weapon(wi, st, rec) {
    var W = JSON.parse(JSON.stringify((C.weapons || [])[wi] || {})), f = formOf(rec, wi), tr = traitOf(rec, wi), af = sum(rec, wi);
    if (!W.tap || !W.charge) return W;
    if (f) {
      if (f.id === 'pierce') W.tap.pierce = 1;
      else if (f.id === 'volley') { W.tap.volley = 0.45; W.charge.dmg *= 0.88; }
      else if (f.id === 'long') W.tap.range += 0.4;
      else if (f.id === 'heavy') { W.tap.dmg *= 1.2; W.tap.every *= 1.1; }
      else if (f.id === 'gale') { W.tap.every *= 0.88; W.tap.dmg *= 0.95; }
      else if (f.id === 'riposte') W.tap.riposte = 1.6;
      W.form = f.id;
    }
    if (tr) W.trait = { id: tr.id, k: tr.k };
    W.charge.dmg *= 1 + af.charge / 100;
    W.charge.time *= 1 - Math.min(40, af.ctime) / 100;
    return W;
  }
  // 面板上的具体数字（st 是 exp-profile.stats 的结果）
  function numbers(wi, st, rec) {
    var W = weapon(wi, st, rec);
    return { atk: Math.round((A.baseAtk || 100) * st.atk), tap: Math.round(W.tap.dmg * st.atk), hold: Math.round(W.charge.dmg * st.atk), aps: st.spd / W.tap.every, crit: st.crit, cdmg: st.critDmg || 1.8 };
  }

  // ------------------------------------------------------------ 洗练
  function locks(rec, wi) { var w = rows(rec)[wi], n = slots(w.lv, w.star), c = 0; for (var k = 0; k < n; k++) if (w.lk[k]) c++; return c; }
  function cost(rec, wi) {
    var m = ensure(rec), R = A.reroll || { crystals: [20, 3], cookies: [60, 10], lockMul: 0.5, freePerDay: 1 };
    var lv = m.w[wi].lv, L = locks(rec, wi), mul = 1 + (R.lockMul || 0) * L;
    return { free: m.free !== bjDay() && (R.freePerDay | 0) > 0, ticket: m.tickets > 0, tickets: m.tickets, locks: L,
      crystals: Math.ceil((R.crystals[0] + R.crystals[1] * lv) * mul), cookies: Math.ceil((R.cookies[0] + R.cookies[1] * lv) * mul) };
  }
  function toggleLock(rec, wi, k) {
    var w = rows(rec)[wi], n = slots(w.lv, w.star);
    if (k < 0 || k >= n || !w.a[k]) return { ok: false, why: 'slot' };
    if (w.pend) return { ok: false, why: 'pending' };
    if (!w.lk[k] && locks(rec, wi) >= n - 1) return { ok: false, why: 'all' };
    w.lk[k] = !w.lk[k];
    return { ok: true, on: w.lk[k] };
  }
  // 付钱（免费 / 券 / 糖晶 + 饼干，直接改原存档对象 d，调用方负责 commit 和失败退回），结果放 pend
  function reroll(rec, wi, rng, d) {
    rng = rng || Math.random; d = d || data();
    var m = ensure(rec), w = m.w[wi], n = slots(w.lv, w.star);
    if (!d) return { ok: false, why: 'nodata' };
    if (n < 1) return { ok: false, why: 'locked' };
    if (w.pend) return { ok: false, why: 'pending' };
    if (locks(rec, wi) >= n) return { ok: false, why: 'all' };
    var c = cost(rec, wi), pay;
    if (c.free) { m.free = bjDay(); pay = 'free'; }
    else if (c.ticket) { m.tickets--; pay = 'ticket'; }
    else {
      var a = d.arsenal || {};
      if ((a.crystals | 0) < c.crystals || (d.cookies | 0) < c.cookies) return { ok: false, why: 'cost', cost: c };
      a.crystals -= c.crystals; d.cookies -= c.cookies; pay = 'res';
    }
    var out = [], keep = [];
    for (var k = 0; k < n; k++) if (w.lk[k] && w.a[k]) keep.push(w.a[k].k);
    for (k = 0; k < MAXSLOT; k++) {
      if (k >= n) { out.push(w.a[k] || null); continue; }
      if (w.lk[k] && w.a[k]) { out.push(w.a[k]); continue; }
      var ex = keep.concat(out.filter(Boolean).map(function (x) { return x.k; }));
      out.push({ k: rollKey(ex, rng), q: rollQ(w.star, rng, k === 3 ? 1 : 0) });
    }
    w.pend = { a: out, at: Date.now() }; w.n++;
    return { ok: true, pay: pay, cost: c };
  }
  function settle(rec, wi, keepNew) {
    var w = rows(rec)[wi];
    if (!w.pend) return false;
    if (keepNew) w.a = w.pend.a.slice();
    w.pend = null;
    return true;
  }

  // ------------------------------------------------------------ 旧冒险存档转换（只做一次）
  function oldLv(d, wi) { return clampI((ars(d).weaponLevels || [])[wi], 0, 10); }
  function oldOv(d, wi) { return oldLv(d, wi) >= 10 ? clampI((ars(d).overloadLevels || [])[wi], 0, STARS) : 0; }
  // 对照表：新 Lv = 旧 Lv × 2 + 旧过载 × 8（旧 0 级 → 新 Lv 1）；★ = 旧过载
  function convert(L, O) { L = clampI(L, 0, 10); O = L >= 10 ? clampI(O, 0, STARS) : 0; return { lv: Math.max(1, L * 2 + O * 8), star: O }; }
  function hasOld(d) {
    var a = ars(d), lv = a.weaponLevels || [], ms = a.mastery || [], gl = a.gearLevels || {};
    return [0, 1, 2].some(function (i) { return (lv[i] | 0) > 0 || (ms[i] | 0) > 0; }) || (a.rooms | 0) > 0 || (d.adventureWins | 0) > 0 ||
      Object.keys(gl).some(function (k) { return (gl[k] | 0) > 0 || !/^(mint_charm|cream_core|mint_boots)$/.test(k); });
  }
  function migrate(rec, d, FG, rng) {
    rng = rng || Math.random; d = d || data();
    var m = ensure(rec);
    if (m.mig || !d) return null;
    var old = hasOld(d), a = ars(d), M = A.migrate || {}, out = { at: Date.now(), old: old, weapons: [], gear: [], tickets: 0, gearDone: false };
    if (old) {
      // 1) 三把武器：按对照表换成新等级和突破，形态、熟练原样带过来；已解锁的词条位按等级保底品质各送一条
      for (var wi = 0; wi < 3; wi++) {
        var L = oldLv(d, wi), O = oldOv(d, wi), cv = convert(L, O), w = m.w[wi], before = atkMult(rec, wi);
        w.lv = cv.lv; w.star = cv.star;
        w.m = clampI((a.mastery || [])[wi], 0, 999999);
        w.f = (a.forms || [])[wi] === 1 ? 1 : 0;
        var n = slots(w.lv, w.star), fl = 0;
        (M.floor || []).forEach(function (f) { if (w.lv >= f[0]) fl = Math.max(fl, f[1]); });
        for (var k = 0; k < n; k++) if (!w.a[k]) {
          var ex = w.a.filter(Boolean).map(function (x) { return x.k; });
          w.a[k] = { k: rollKey(ex, rng), q: rollQ(w.star, rng, k === 3 ? Math.max(fl, 2) : fl) };
        }
        var fm = formOf(rec, wi), tr = traitOf(rec, wi), ms = masteryOf(rec, wi);
        out.weapons.push({ oldLv: L, oldOv: O, lv: w.lv, star: w.star, atk: Math.round((A.baseAtk || 100) * (1 + lvBonus(w.lv))),
          oldAtk: Math.round((A.baseAtk || 100) * (1 + 0.15 * L + overloadSum(O))), form: fm ? fm.name : '', trait: tr ? tr.name : '', rooms: ms.rooms, mastery: ms.bonus, aff: n });
        void before;
      }
      // 2) 旧饰品 → 铁匠铺神装（穿着的先转，空部位直接穿上）
      if (FG) {
        var gl = a.gearLevels || {}, eq = a.equipped || {}, ids = Object.keys(gl), first = [eq.charm, eq.core, eq.boots].filter(function (x) { return x && ids.indexOf(x) >= 0; });
        first.concat(ids.filter(function (x) { return first.indexOf(x) < 0; })).forEach(function (id) {
          var part = String(id).split('_')[1], slot = (M.gearSlot || {})[part]; if (!slot) return;
          var glv = Math.max(0, Math.min(5, gl[id] | 0)), tier = (M.gearTier || [0, 1, 1, 2, 2, 3])[glv] | 0;
          var it = FG.add(rec, FG.make(slot, tier));
          out.gear.push({ from: id, lv: glv, slot: slot, tier: tier, name: FG.name(it) });
        });
        out.gearDone = true;
      }
      // 3) 回归洗练券
      var T = M.tickets || { base: 3, perWins: 2, max: 20 };
      out.tickets = Math.min(T.max, T.base + Math.floor((d.adventureWins | 0) / Math.max(1, T.perWins)));
      m.tickets += out.tickets;
    }
    m.mig = out; m.migSeen = !old;
    return out;
  }
  function legacyOff(rec) { var m = rec && rec.arms; return !!(m && m.mig && m.mig.gearDone); }

  window.NaiwaExpArms = {
    version: '0.2.0', cfg: A, grow: G, ensure: ensure, slots: slots, slotsOf: slotsOf, unlockText: unlockText, sync: sync, active: active, sum: sum,
    value: value, text: text, overloadSum: overloadSum, lvBonus: lvBonus, lvEq: lvEq, capOf: capOf, lvCost: lvCost, starCost: starCost, plan: plan,
    missing: missing, have: have, upgrade: upgrade, masteryOf: masteryOf, addMastery: addMastery, formOpen: formOpen, formOf: formOf, setForm: setForm,
    traitOf: traitOf, atkMult: atkMult, mods: mods, weapon: weapon, numbers: numbers, cost: cost, locks: locks, toggleLock: toggleLock, reroll: reroll, settle: settle,
    convert: convert, hasOld: hasOld, migrate: migrate, legacyOff: legacyOff, bjDay: bjDay, lvOf: lvOf, starOf: starOf,
    fillPlan: fillPlan, addParts: addParts
  };
})();
