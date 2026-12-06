/* 奶蛙小窝 · 宠物系统 NaiwaPets 1.2（0.10.138 起；0.10.142 加了四个新品种的叫声和走法；0.10.143 颜色收集、删掉奶豆）
 *
 * 规则（数值在 pets.config.js）：
 *   - 奶糖：新的付费货币，只用于扭蛋；来源是小铺充值、新手礼、每日小礼。
 *   - 扭蛋：单抽 / 十连；连续 10 抽必出宠物、连续 60 抽必出稀有宠物；不是宠物时出玩具或零食；
 *           每天最多开 100 个（含新手免费十连）。概率页面直接读配置，和实际抽取用同一份数据。
 *   - 颜色：抽到 / 孵出的宠物可能是异色（12 选 1）、炫彩（6 选 1）、彩虹（只能扭蛋）。每只宠物的每种颜色都收进背包和图鉴，
 *           同一品种共用亲密度，小窝里同一品种一次出场一只（选穿哪种颜色）。异色及以上不挑食。
 *   - 宠物：主界面最多放 2 只，奶鼠不能和奶猫放在一起；重复抽到加亲密度，满级后换成零食。
 *   - 食物：各品种吃各自的食物，只能买已拥有品种的；倒满一盆吃 6 小时。饿了只会不开心，不会生病或离开。
 *   - 奶蛋（0.10.143）：按颜色记个数，可以留着当宠物，也可以拿一个去孵（12 小时，结果在开始孵化时就定好）：
 *           孵出一只随机的“除奶蛋以外”的宠物，颜色跟着蛋走；炫彩蛋 0.5% 孵出彩虹，彩虹蛋一定孵出彩虹。奶鸡不再下蛋。
 *
 * 存档：独立的 localStorage 键 naiwa-pets-v1，不改游戏原存档格式。买食物扣饼干走游戏原存档（和游戏自己的商店一样直接扣，
 * 再保存）；任何一步保存失败，整笔操作回滚。
 *
 * 3D：通过 NaiwaBath.frame 拿到小窝场景，宠物、食盆、玩具、蛋窝只在画小窝时显示（和手绘房间同一个时机）。
 * 点宠物会蹦跶、冒爱心、叫一声；点食盆打开宠物页。
 */
(function () {
  'use strict';
  if (window.NaiwaPets) return;
  var CFG = window.NAIWA_PETS_CONFIG || {};
  var KEY = 'naiwa-pets-v1';
  var HOUR = 3600000;
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var H = null;
  var SPECIES = {}, FOODS = {}, TOYS = {}, SNACKS = {};
  (CFG.species || []).forEach(function (s) { SPECIES[s.id] = s; });
  (CFG.foods || []).forEach(function (f) { FOODS[f.id] = f; });
  (CFG.toys || []).forEach(function (t) { TOYS[t.id] = t; });
  (CFG.snacks || []).forEach(function (s) { SNACKS[s.id] = s; });
  var listeners = [];
  var timeOffset = 0;                 // 只给测试用：NaiwaPets.debug.skip(小时)
  function now() { return Date.now() + timeOffset; }
  function today() { return H ? H.day(now()) : new Date(now() + 8 * HOUR).toISOString().slice(0, 10); }
  function int(v, max) { v = Math.floor(Number(v) || 0); return v < 0 ? 0 : max != null && v > max ? max : v; }
  function rnd() { try { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; } catch (e) { return Math.random(); } }
  // 图片、模型地址带上内容版本（build.cjs 把 __PET_IMGV__ / __PET_MODELV__ 换成哈希）：换了图或模型，浏览器不会继续用旧缓存
  var IMGV = '86f575591295', MODELV = '1ccae9eb8644';
  function imgUrl(name) {
    try { return new URL('img/' + name + '?v=' + IMGV, SRC || new URL('assets/pets/pets.js', location.href).href).href; } catch (e) { return './assets/pets/img/' + name + '?v=' + IMGV; }
  }

  // ------------------------------------------------------------ 存档
  function blank() {
    // v2（0.10.143）：奶蛋按颜色记个数 pets.egg.stock；eggs 只放孵蛋窝里正在孵的蛋；dex 记每个品种收集过的颜色（孵掉的蛋也算）
    return {
      v: 2, candy: 0, newbie: CFG.newbieFreeTen !== false, dailyDay: '',
      pets: {}, home: [], bowls: {}, items: { food: {}, toy: {}, snack: {} }, toyOut: '',
      eggs: [], dex: {},
      gacha: { day: '', today: 0, sincePet: 0, sinceRare: 0, total: 0, log: [] },
      tx: {}, txOrder: [], seen: 0, notice: '', shards: 0,
      place: {},       // 0.10.143 玩家自己摆的位置：宠物 id → [x, z]（宠物活动的中心，食盆跟着它）
      yard: { lv: [1, 0], petDay: {} },   // 0.10.143 小院宠物屋等级（0 = 还没解锁）；petDay 记每只宠物今天摸过没
      advTeam: null    // 0.10.143 冒险同行的宠物（null = 用小窝里的）
    };
  }
  // ------------------------------------------------------------ 颜色（0.10.143）：每只宠物记下它拥有的颜色 colors，skin 是现在穿的那种
  var NC = window.NaiwaPetColors;
  var COLORS = CFG.colors || {}, LEGACY = COLORS.legacy || {};
  function validColor(c) { return typeof c === 'string' && !!(NC && NC.get(c)); }
  function legacyShiny(id) { return LEGACY[id] && validColor('s-' + LEGACY[id]) ? 's-' + LEGACY[id] : ''; }
  function rank(c) { return NC ? NC.rank(c) : 0; }
  function bestColor(list) { return list.slice().sort(function (a, b) { return rank(b) - rank(a); })[0]; }
  function cleanPet(id, p) {
    var colors = Array.isArray(p.colors) ? p.colors.filter(function (c, i, a) { return validColor(c) && a.indexOf(c) === i; }) : [];
    // 0.10.142 以前：普通外观一直都有，抽到过异色就多一种固定的异色
    if (!colors.length && !p.stock) { colors = ['base']; if (p.shiny && legacyShiny(id)) colors.push(legacyShiny(id)); }
    var stock = null;
    if (id === 'egg') {
      // 奶蛋：每种颜色有几个蛋。旧存档没有 stock 时，每种已有的颜色算 1 个
      stock = {};
      if (p.stock && typeof p.stock === 'object') Object.keys(p.stock).forEach(function (c) { var n = int(p.stock[c], 999); if (validColor(c) && n > 0) stock[c] = n; });
      else colors.forEach(function (c) { stock[c] = 1; });
      colors = colors.filter(function (c) { return stock[c] > 0; });
      Object.keys(stock).forEach(function (c) { if (colors.indexOf(c) < 0) colors.push(c); });
    }
    if (!colors.length) return null;
    var skin = colors.indexOf(p.skin) >= 0 ? p.skin : p.skin === 'shiny' && colors.indexOf(legacyShiny(id)) >= 0 ? legacyShiny(id) : colors.indexOf('base') >= 0 ? 'base' : bestColor(colors);
    var fresh = Array.isArray(p.fresh) ? p.fresh.filter(function (c, i, a) { return colors.indexOf(c) >= 0 && a.indexOf(c) === i; }) : [];
    var out = { got: int(p.got), count: Math.max(1, int(p.count)), exp: int(p.exp, 99999), colors: colors, skin: skin, fresh: fresh, mood: Math.max(20, Math.min(100, int(p.mood) || 80)), moodAt: int(p.moodAt) };
    if (stock) out.stock = stock;
    return out;
  }
  function dexAdd(b, id, color) { var d = b.dex[id] || (b.dex[id] = []); if (d.indexOf(color) < 0) d.push(color); }
  function addNotice(b, n) { b.notice = b.notice ? b.notice + '|' + n : n; }
  // 给存档加几个奶蛋（没有奶蛋就先有一只）：旧存档迁移和抽到奶蛋都用它
  function addEggs(b, color, n, at) {
    if (!(n > 0)) return;
    var p = b.pets.egg;
    if (!p) {
      p = b.pets.egg = { got: at || now(), count: 0, exp: int(b.eggExp, 99999), colors: [], skin: color, fresh: [], stock: {}, mood: 80, moodAt: now() };
    }
    p.count += n;
    p.stock[color] = Math.min(999, (p.stock[color] || 0) + n);
    if (p.colors.indexOf(color) < 0) { p.colors.push(color); if (color !== 'base') p.fresh.push(color); }
    dexAdd(b, 'egg', color);
  }
  // 0.10.143 删掉了奶豆：旧存档里的奶豆换成一个奶蛋（异色奶豆另外多一个对应颜色的奶蛋），甜豆浆换成同价的温温奶
  function migrateBean(b, bean) {
    var hadEgg = !!b.pets.egg;
    addEggs(b, 'base', 1, int(bean.got));
    if (bean.shiny && legacyShiny('bean')) addEggs(b, legacyShiny('bean'), 1);
    if (!hadEgg) { b.pets.egg.exp = int(bean.exp, 99999); b.pets.egg.mood = Math.max(20, Math.min(100, int(bean.mood) || 80)); }
    addNotice(b, 'bean');
  }
  function clean(o) {
    var b = blank();
    if (!o || typeof o !== 'object') return b;
    b.candy = int(o.candy, 9999999);
    b.eggExp = int(o.eggExp, 99999);
    b.newbie = o.newbie !== false && b.newbie;
    b.dailyDay = typeof o.dailyDay === 'string' ? o.dailyDay : '';
    Object.keys(o.pets || {}).forEach(function (id) {
      var p = o.pets[id]; if (!SPECIES[id] || !p) return;
      var q = cleanPet(id, p); if (q) b.pets[id] = q;
    });
    // 图鉴：收集过的颜色（旧存档从现有颜色补上）
    Object.keys((o.dex && typeof o.dex === 'object') ? o.dex : {}).forEach(function (id) {
      if (SPECIES[id] && Array.isArray(o.dex[id])) o.dex[id].forEach(function (c) { if (validColor(c)) dexAdd(b, id, c); });
    });
    Object.keys(b.pets).forEach(function (id) { b.pets[id].colors.forEach(function (c) { dexAdd(b, id, c); }); });
    if (typeof o.notice === 'string' && o.notice) b.notice = o.notice;
    var beanGone = !SPECIES.bean && o.pets && o.pets.bean;
    if (beanGone) migrateBean(b, o.pets.bean);
    // 0.10.143 奶鸡不再下蛋：旧存档里还没孵的蛋、蛋窝里保留的蛋，都换成原色奶蛋
    var oldEggs = (Array.isArray(o.eggs) ? o.eggs : []).slice(0, 20);
    if (int(o.v) < 2) {
      var spare = oldEggs.filter(function (e) { return !e || !int(e.hatchAt); }).length + int(o.kept, 99);
      if (spare > 0) { addEggs(b, 'base', spare); addNotice(b, 'eggs:' + spare); }
      oldEggs = oldEggs.filter(function (e) { return e && int(e.hatchAt); });
    }
    var rawHome = (Array.isArray(o.home) ? o.home : []).map(function (id) { return id === 'bean' && beanGone ? 'egg' : id; });
    b.home = rawHome.filter(function (id, i, a) { return b.pets[id] && a.indexOf(id) === i; }).slice(0, CFG.maxHome || 2);
    if (conflict(b.home)) b.home = b.home.slice(0, 1);
    Object.keys(o.bowls || {}).forEach(function (id) { var w = o.bowls[id]; if (SPECIES[id] && SPECIES[id].eats !== false && w && FOODS[w.food]) b.bowls[id] = { food: w.food, until: int(w.until) }; });
    ['food', 'toy', 'snack'].forEach(function (k) {
      var src = (o.items && o.items[k]) || {}, ok = k === 'food' ? FOODS : k === 'toy' ? TOYS : SNACKS;
      Object.keys(src).forEach(function (id) {
        if (ok[id]) b.items[k][id] = Math.min(9999, (b.items[k][id] || 0) + int(src[id], 9999));
        else if (k === 'food' && id === 'soymilk' && FOODS.warmmilk) b.items.food.warmmilk = Math.min(9999, (b.items.food.warmmilk || 0) + int(src[id], 9999));
      });
    });
    b.toyOut = TOYS[o.toyOut] && b.items.toy[o.toyOut] ? o.toyOut : '';
    // 孵蛋窝：只有已经开始孵、结果已经定好的蛋（eggColor 是放进去的那个奶蛋的颜色）
    b.eggs = oldEggs.map(function (e) {
      var r = e && e.result, rid = r && (r.id === 'bean' && !SPECIES.bean ? 'egg' : r.id);
      if (!rid || !SPECIES[rid] || !int(e.hatchAt)) return null;
      var color = validColor(r.color) ? r.color : r.shiny ? legacyShiny(r.id) || 'base' : 'base';
      return { id: String(e.id || rnd().toString(36).slice(2)), laid: int(e.laid), hatchAt: int(e.hatchAt), eggColor: validColor(e.eggColor) ? e.eggColor : 'base', result: { id: rid, color: color } };
    }).filter(Boolean);
    var g = o.gacha || {};
    var log = (Array.isArray(g.log) ? g.log.slice(-60) : []).map(function (r) {
      if (!r || typeof r !== 'object') return null;
      if (r.k === 'pet') {
        var id = r.id === 'bean' && !SPECIES.bean ? 'egg' : r.id;
        if (!SPECIES[id]) return null;
        var c = validColor(r.c) ? r.c : r.s ? legacyShiny(r.id) || 'base' : 'base';
        return { t: int(r.t), k: 'pet', id: id, c: c, f: r.f ? 1 : 0 };
      }
      if ((r.k === 'toy' && TOYS[r.id]) || (r.k === 'snack' && SNACKS[r.id])) return { t: int(r.t), k: r.k, id: r.id, f: r.f ? 1 : 0 };
      return null;
    }).filter(Boolean);
    b.gacha = { day: typeof g.day === 'string' ? g.day : '', today: int(g.today), sincePet: int(g.sincePet), sinceRare: int(g.sinceRare), total: int(g.total), log: log };
    if (o.tx && typeof o.tx === 'object') { b.tx = o.tx; b.txOrder = Array.isArray(o.txOrder) ? o.txOrder.slice(-200) : Object.keys(o.tx).slice(-200); }
    b.seen = int(o.seen);
    b.shards = int(o.shards, 999999);
    var y = o.yard || {}, ycfg = CFG.yard || {}, nh = (ycfg.houses || []).length || 2;
    for (var yi = 0; yi < nh; yi++) b.yard.lv[yi] = Math.max(yi === 0 ? 1 : 0, Math.min(3, int(Array.isArray(y.lv) ? y.lv[yi] : 0)));
    if (y.petDay && typeof y.petDay === 'object') Object.keys(y.petDay).forEach(function (id) { if (SPECIES[id] && typeof y.petDay[id] === 'string') b.yard.petDay[id] = y.petDay[id]; });
    if (Array.isArray(o.advTeam)) b.advTeam = o.advTeam.filter(function (id, i, a) { return b.pets[id] && a.indexOf(id) === i; }).slice(0, 2);
    Object.keys((o.place && typeof o.place === 'object') ? o.place : {}).forEach(function (id) {
      var a = o.place[id];
      if (SPECIES[id] && Array.isArray(a) && isFinite(a[0]) && isFinite(a[1])) b.place[id] = clampAnchor(+a[0], +a[1]);
    });
    return b;
  }
  var store = blank(), storeOk = true;
  function load() {
    try { store = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { store = blank(); }
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
  // 一次操作：要么全部生效并保存，要么全部回滚
  function transact(fn) {
    var snap = JSON.stringify(store), res;
    try { res = fn(); } catch (e) { store = clean(JSON.parse(snap)); return { ok: false, reason: 'error', error: String(e) }; }
    if (res && res.ok === false) { store = clean(JSON.parse(snap)); return res; }
    if (!persist()) { store = clean(JSON.parse(snap)); return { ok: false, reason: 'save' }; }
    emit();
    return res || { ok: true };
  }
  function emit() { listeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} }); }

  // ------------------------------------------------------------ 规则小工具
  function owned(id) { return !!store.pets[id]; }
  function conflict(list) {
    for (var i = 0; i < list.length; i++) {
      var s = SPECIES[list[i]]; if (!s || !s.avoid) continue;
      for (var j = 0; j < list.length; j++) if (s.avoid.indexOf(list[j]) >= 0) return [list[i], list[j]];
    }
    return null;
  }
  function level(exp) { var L = 0; (CFG.bondLevels || []).forEach(function (t) { if (exp >= t) L++; }); return L; }
  function maxLevel() { return (CFG.bondLevels || []).length; }
  // 剩余时间最多一整盆（手机时间被往回调时，不会算出超过一盆的食物）
  function bowlLeft(id) { var b = store.bowls[id]; return b ? Math.max(0, Math.min((CFG.bowlHours || 6) * HOUR, b.until - now())) : 0; }
  // 0.10.143 奶蛋不用喂饭（配置 eats: false）：永远算吃饱，没有食盆
  function eats(id) { return !!SPECIES[id] && SPECIES[id].eats !== false; }
  function fed(id) { return !eats(id) || bowlLeft(id) > 0; }
  function rollDay() {
    var d = today(), g = store.gacha;
    if (g.day !== d) { g.day = d; g.today = 0; }
  }

  // 按真实时间补算心情（离线也算，但不会因为离线受罚）。0.10.143 起奶鸡不再下蛋
  function catchUp() {
    var t = now(), hour = HOUR;
    Object.keys(store.pets).forEach(function (id) {
      var p = store.pets[id];
      if (!p.moodAt || !eats(id)) { p.moodAt = t; return; }
      var dt = Math.max(0, Math.min(t - p.moodAt, 72 * hour));
      if (dt < 1000) return;
      var b = store.bowls[id], fedMs = 0;
      if (b && store.home.indexOf(id) >= 0) fedMs = Math.max(0, Math.min(t, b.until) - Math.max(p.moodAt, b.until - (CFG.bowlHours || 6) * hour));
      var hungryMs = store.home.indexOf(id) >= 0 ? dt - fedMs : 0;
      p.mood = Math.max(20, Math.min(100, p.mood + fedMs / hour * 10 - hungryMs / hour * 8));
      p.moodAt = t;
    });
  }
  function tick() { if (!storeOk) return; catchUp(); persist(); emit(); }

  // ------------------------------------------------------------ 结果入库（扭蛋和孵蛋共用）
  // 抽到 / 孵出一只：新品种进背包；已有品种的新颜色也收进背包（比现在穿的颜色更高级就自动换上）；重复照旧加亲密度
  // 奶蛋例外：抽到重复的奶蛋是多一个蛋（可以拿去孵），不加亲密度
  function givePet(id, color) {
    color = validColor(color) ? color : 'base';
    var tier = NC ? NC.tier(color) : 'base';
    var r = { kind: 'pet', id: id, name: SPECIES[id].name, rare: !!SPECIES[id].rare, color: color, tier: tier, colorName: NC ? NC.name(color) : '', shiny: tier !== 'base', isNew: false, colorNew: false };
    var p = store.pets[id];
    dexAdd(store, id, color);
    if (id === 'egg') {
      var had = p && p.colors.indexOf(color) >= 0, old = p ? p.skin : '';
      addEggs(store, color, 1);
      p = store.pets.egg;
      r.isNew = p.count === 1; r.colorNew = !had && color !== 'base'; r.eggs = p.stock[color];
      if (r.isNew) { p.skin = color; if (store.home.length < (CFG.maxHome || 2) && !conflict(store.home.concat(id))) store.home.push(id); }
      else if (!had && rank(color) > rank(old)) { p.skin = color; r.equipped = true; }
      if (!r.isNew) r.eggPlus = true;
      return r;
    }
    if (!p) {
      store.pets[id] = { got: now(), count: 1, exp: 0, colors: [color], skin: color, fresh: color === 'base' ? [] : [color], mood: 80, moodAt: now() };
      r.isNew = true; r.colorNew = color !== 'base';
      if (store.home.length < (CFG.maxHome || 2) && !conflict(store.home.concat(id))) store.home.push(id);
      return r;
    }
    p.count++;
    if (p.colors.indexOf(color) < 0) {
      p.colors.push(color); p.fresh.push(color); r.colorNew = true;
      if (rank(color) > rank(p.skin)) { p.skin = color; r.equipped = true; }
    }
    var before = level(p.exp);
    if (before >= maxLevel()) {
      // 亲密度满了：换成彩虹碎片（攒够换彩虹奶蛋）
      var n = shardsFor(id, color);
      store.shards = Math.min(999999, (store.shards || 0) + n);
      r.shards = n;
    } else {
      p.exp += CFG.duplicateBond || 5;
      r.bond = { before: before, after: level(p.exp) };
    }
    return r;
  }
  var SH = CFG.shards || {};
  function shardsFor(id, color) {
    var n = SPECIES[id] && SPECIES[id].rare ? (SH.rare || 25) : (SH.normal || 10);
    return rank(color) >= 1 ? n * (SH.colorX || 2) : n;
  }
  // 用彩虹碎片换一个彩虹奶蛋（进背包里的奶蛋，按颜色记数；孵出来一定是彩虹宠物）
  function exchangeShards() {
    var cost = SH.eggCost || 300;
    if ((store.shards || 0) < cost) return { ok: false, reason: 'shards', need: cost - (store.shards || 0) };
    var had = !!(store.pets.egg && store.pets.egg.colors.indexOf('rainbow') >= 0);
    return transact(function () {
      store.shards -= cost;
      addEggs(store, 'rainbow', 1);
      return { ok: true, colorNew: !had, eggs: store.pets.egg.stock.rainbow };
    });
  }
  function give(entry, color) {
    if (entry.kind === 'pet') return givePet(entry.id, color);
    var bag = entry.kind === 'toy' ? store.items.toy : store.items.snack;
    bag[entry.id] = (bag[entry.id] || 0) + 1;
    var def = entry.kind === 'toy' ? TOYS[entry.id] : SNACKS[entry.id];
    return { kind: entry.kind, id: entry.id, name: def ? def.name : entry.id };
  }
  function pick(list) {
    var sum = 0; list.forEach(function (e) { sum += e.p; });
    var r = rnd() * sum;
    for (var i = 0; i < list.length; i++) { r -= list[i].p; if (r < 0) return list[i]; }
    return list[list.length - 1];
  }
  // 掷颜色：先看彩虹、再炫彩、再异色，都没中就是原色；炫彩、异色在各自的颜色里等概率挑一种
  function rollColor(odds) {
    odds = odds || {};
    if (!NC) return 'base';
    var r = rnd();
    var tiers = [['rainbow', odds.rainbow || 0], ['prism', odds.prism || 0], ['shiny', odds.shiny || 0]];
    for (var i = 0; i < tiers.length; i++) {
      if (r < tiers[i][1]) { var ids = NC.ids(tiers[i][0]); if (ids.length) return ids[Math.floor(rnd() * ids.length)]; }
      r -= tiers[i][1];
    }
    return 'base';
  }

  // ------------------------------------------------------------ 扭蛋
  function pull(n, free) {
    var G = CFG.gacha || {};
    n = n === 10 ? 10 : 1;
    catchUp(); rollDay();
    if (free && (!store.newbie || n !== 10)) return { ok: false, reason: 'nofree' };
    if (store.gacha.today + n > (G.dailyCap || 100)) return { ok: false, reason: 'cap', left: (G.dailyCap || 100) - store.gacha.today };
    var cost = free ? 0 : n === 10 ? G.ten : G.single * n;
    if (store.candy < cost) return { ok: false, reason: 'candy', need: cost - store.candy };
    var results = [];
    var res = transact(function () {
      store.candy -= cost;
      if (free) store.newbie = false;
      var g = store.gacha, pets = G.odds.filter(function (e) { return e.kind === 'pet'; });
      var rares = pets.filter(function (e) { return SPECIES[e.id] && SPECIES[e.id].rare; });
      for (var i = 0; i < n; i++) {
        var entry, forced = '';
        if (g.sinceRare + 1 >= (G.pityRare || 60)) { entry = pick(rares); forced = 'rare'; }
        else if (g.sincePet + 1 >= (G.pityPet || 10)) { entry = pick(pets); forced = 'pet'; }
        else entry = pick(G.odds);
        var color = entry.kind === 'pet' ? rollColor(COLORS.gacha) : '';
        var out = give(entry, color);
        out.forced = forced;
        if (entry.kind === 'pet') { g.sincePet = 0; if (SPECIES[entry.id].rare) g.sinceRare = 0; else g.sinceRare++; }
        else { g.sincePet++; g.sinceRare++; }
        results.push(out);
        var rec = { t: now(), k: out.kind, id: out.id, f: free ? 1 : 0 };
        if (out.kind === 'pet') rec.c = out.color;
        g.log.push(rec);
      }
      while (g.log.length > 60) g.log.shift();
      g.today += n; g.total += n;
      return { ok: true };
    });
    if (!res.ok) return res;
    return { ok: true, results: results, cost: cost };
  }

  // ------------------------------------------------------------ 食物、喂饭、零食、玩具、摆放
  // ------------------------------------------------------------ 小院宠物屋（0.10.143）：星砂解锁 / 升级；谁住哪间；每天摸一摸
  var YC = CFG.yard || {};
  function yardCap(i) { return (YC.capacity || [0, 2, 3, 4])[store.yard.lv[i] || 0] || 0; }
  // 住小院的宠物：拥有、不在小窝，按图鉴顺序先住满第一间再住第二间；住不下的不出现
  function yardResidents() {
    var list = (CFG.species || []).filter(function (s) { return store.pets[s.id] && store.home.indexOf(s.id) < 0; }).map(function (s) { return s.id; });
    var out = [], k = 0;
    store.yard.lv.forEach(function (lv, i) { for (var n = 0; n < yardCap(i) && k < list.length; n++) out.push({ id: list[k++], house: i, skin: store.pets[list[k - 1]].skin }); });
    return { housed: out, waiting: list.slice(k) };
  }
  // 解锁（等级 0 → 1）或升级（1 → 2 → 3），花星砂：先扣游戏存档里的星砂，宠物存档保存失败就退回
  function yardBuild(i) {
    var lv = store.yard.lv[i]; if (lv == null) return { ok: false, reason: 'unknown' };
    if (lv >= 3) return { ok: false, reason: 'max' };
    var cost = lv === 0 ? (YC.unlock || [0, 300])[i] || 0 : (YC.upgrade || [200, 400])[lv - 1] || 0;
    var d = H && H.data(); if (!d) return { ok: false, reason: 'nogame' };
    if (!((d.starSand || 0) >= cost)) return { ok: false, reason: 'sand', need: cost - (d.starSand || 0) };
    var before = d.starSand;
    d.starSand -= cost;
    var res = transact(function () { store.yard.lv[i] = lv + 1; return { ok: true, lv: lv + 1, cost: cost }; });
    if (!res.ok) { d.starSand = before; return res; }
    if (!H.commit()) { d.starSand = before; transact(function () { store.yard.lv[i] = lv; return { ok: true }; }); H.commit(); return { ok: false, reason: 'save' }; }
    return res;
  }
  // 在小院里摸一下：心情 +2；每只每天第一次亲密度 +petBond
  function yardPet(id) {
    var p = store.pets[id]; if (!p) return { ok: false };
    var d = today(), first = store.yard.petDay[id] !== d;
    return transact(function () {
      p.mood = Math.min(100, p.mood + 2);
      var r = { ok: true, first: first };
      if (first) { store.yard.petDay[id] = d; var before = level(p.exp); if (before < maxLevel()) p.exp += YC.petBond || 1; r.bond = { before: before, after: level(p.exp) }; }
      return r;
    });
  }
  // 冒险同行：玩家选的（最多 2 只）；没选过就是小窝里的
  function advTeam() { return (store.advTeam || store.home).filter(function (id) { return store.pets[id]; }).slice(0, 2); }
  function setAdvTeam(list) {
    list = (list || []).filter(function (id, i, a) { return store.pets[id] && a.indexOf(id) === i; }).slice(0, 2);
    return transact(function () { store.advTeam = list; return { ok: true, team: list }; });
  }
  function buyFood(foodId, qty) {
    var f = FOODS[foodId]; qty = Math.max(1, Math.min(10, int(qty) || 1));
    if (!f || f.sell === false) return { ok: false, reason: 'unknown' };
    if (!owned(f.species)) return { ok: false, reason: 'locked' };
    var d = H && H.data(); if (!d) return { ok: false, reason: 'nogame' };
    var price = f.cookies * qty;
    if (!(d.cookies >= price)) return { ok: false, reason: 'cookies', need: price - (d.cookies || 0) };
    var before = d.cookies;
    d.cookies -= price;
    var res = transact(function () { store.items.food[foodId] = (store.items.food[foodId] || 0) + qty; return { ok: true }; });
    if (!res.ok) { d.cookies = before; return res; }
    if (!H.commit()) {
      d.cookies = before;
      transact(function () { store.items.food[foodId] = Math.max(0, (store.items.food[foodId] || 0) - qty); return { ok: true }; });
      H.commit();
      return { ok: false, reason: 'save' };
    }
    return { ok: true, qty: qty, price: price };
  }
  // 异色 / 炫彩 / 彩虹（现在穿着的颜色）不挑食：自己的食物没有了，就用背包里存得最多的别的宠物粮
  function noPicky(id) { var p = store.pets[id]; return !!(COLORS.noPicky && p && rank(p.skin) >= 1); }
  function bowlFood(id) {
    var s = SPECIES[id], f = store.items.food;
    if (f[s.food] > 0 || !noPicky(id)) return s.food;
    var best = '', n = 0;
    Object.keys(f).forEach(function (k) { if (FOODS[k] && f[k] > n) { best = k; n = f[k]; } });
    return best || s.food;
  }
  function fillBowl(id) {
    var s = SPECIES[id]; if (!s || !owned(id)) return { ok: false, reason: 'unknown' };
    if (!eats(id)) return { ok: false, reason: 'nofeed' };
    var left = bowlLeft(id), full = (CFG.bowlHours || 6) * HOUR;
    if (left > full / 2) return { ok: false, reason: 'full', left: left };
    var food = bowlFood(id);
    if (!(store.items.food[food] > 0)) return { ok: false, reason: 'nofood', food: s.food };
    catchUp();
    return transact(function () {
      store.items.food[food]--;
      store.bowls[id] = { food: food, until: now() + full };
      return { ok: true, food: food, other: food !== s.food };
    });
  }
  function feedSnack(id, snackId) {
    var p = store.pets[id], sn = SNACKS[snackId];
    if (!p || !sn) return { ok: false, reason: 'unknown' };
    if (!(store.items.snack[snackId] > 0)) return { ok: false, reason: 'nosnack' };
    return transact(function () {
      store.items.snack[snackId]--;
      var before = level(p.exp);
      if (before < maxLevel()) p.exp += sn.bond || 1;
      p.mood = Math.min(100, p.mood + (sn.mood || 10));
      return { ok: true, bond: { before: before, after: level(p.exp) } };
    });
  }
  function setHome(list) {
    list = (list || []).filter(function (id, i, a) { return owned(id) && a.indexOf(id) === i; });
    if (list.length > (CFG.maxHome || 2)) return { ok: false, reason: 'max' };
    var c = conflict(list); if (c) return { ok: false, reason: 'conflict', pair: c };
    catchUp();
    return transact(function () { store.home = list; return { ok: true }; });
  }
  function toggleHome(id) {
    var list = store.home.slice(), i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else {
      if (list.length >= (CFG.maxHome || 2)) return { ok: false, reason: 'max' };
      list.push(id);
    }
    return setHome(list);
  }
  // 换颜色：只能换成背包里已经有的颜色
  function setSkin(id, color) {
    var p = store.pets[id]; if (!p) return { ok: false };
    if (p.colors.indexOf(color) < 0) return { ok: false, reason: 'locked' };
    return transact(function () { p.skin = color; p.fresh = p.fresh.filter(function (c) { return c !== color; }); return { ok: true }; });
  }
  // 看过了：去掉新颜色的小红点
  function seeColor(id, color) {
    var p = store.pets[id]; if (!p || p.fresh.indexOf(color) < 0) return { ok: false };
    return transact(function () { p.fresh = p.fresh.filter(function (c) { return c !== color; }); return { ok: true }; });
  }
  // 图鉴进度：每个品种的每种颜色算一格，按“收集过”算（奶蛋孵掉了也还在图鉴里）
  function dexOf(id) { return store.dex[id] || []; }
  function dex() {
    var per = NC ? NC.ids().length : 1, got = 0, bySp = {};
    var tierGot = { base: 0, shiny: 0, prism: 0, rainbow: 0 };
    (CFG.species || []).forEach(function (s) {
      var d = dexOf(s.id); got += d.length; bySp[s.id] = d.length;
      d.forEach(function (c) { tierGot[NC ? NC.tier(c) : 'base']++; });
    });
    return { total: per * (CFG.species || []).length, per: per, got: got, species: bySp, tiers: tierGot };
  }
  function setToy(id) {
    if (id && !(store.items.toy[id] > 0)) return { ok: false, reason: 'notoy' };
    return transact(function () { store.toyOut = id || ''; return { ok: true }; });
  }

  // ------------------------------------------------------------ 奶蛋孵化（0.10.143）
  // 孵出来的颜色跟着蛋走：原色 → 原色，异色 → 同一种异色，炫彩 → 同一种炫彩（有 prismToRainbow 的机会是彩虹），彩虹 → 彩虹
  function hatchColor(eggColor) {
    var t = NC ? NC.tier(eggColor) : 'base', E = CFG.egg || {};
    if (t === 'rainbow') return 'rainbow';
    if (t === 'prism' && rnd() < (E.prismToRainbow || 0)) return 'rainbow';
    return validColor(eggColor) ? eggColor : 'base';
  }
  // 拿一个某种颜色的奶蛋去孵：从奶蛋里扣掉一个（最后一个也孵掉的话，奶蛋就不在背包里了），结果在这一刻就定好
  function hatchEgg(color) {
    var E = CFG.egg || {}, p = store.pets.egg;
    if (!p || !(p.stock[color] > 0)) return { ok: false, reason: 'noegg' };
    if (store.eggs.length >= (E.maxIncubating || 3)) return { ok: false, reason: 'full' };
    var table = (E.hatch || []).filter(function (h) { return h.id !== 'egg' && SPECIES[h.id]; });
    if (!table.length) return { ok: false, reason: 'config' };
    catchUp();
    var entry = null;
    var res = transact(function () {
      p.stock[color]--;
      p.count = Math.max(0, (p.count | 0) - 1);
      if (!p.stock[color]) {
        delete p.stock[color];
        p.colors = p.colors.filter(function (c) { return c !== color; });
        p.fresh = p.fresh.filter(function (c) { return c !== color; });
        if (p.skin === color && p.colors.length) p.skin = bestColor(p.colors);
      }
      if (!p.colors.length) {
        store.eggExp = Math.max(int(store.eggExp, 99999), int(p.exp, 99999));
        delete store.pets.egg;
        store.home = store.home.filter(function (id) { return id !== 'egg'; });
        delete store.bowls.egg;
      }
      entry = { id: now().toString(36) + rnd().toString(36).slice(2, 6), laid: now(), hatchAt: now() + (E.hatchHours || 12) * HOUR, eggColor: color, result: { id: pick(table).id, color: hatchColor(color) } };
      store.eggs.push(entry);
      return { ok: true };
    });
    return res.ok ? { ok: true, egg: entry, left: eggCount() } : res;
  }
  function eggCount() { var p = store.pets.egg, n = 0; if (p) Object.keys(p.stock).forEach(function (c) { n += p.stock[c]; }); return n; }
  function claimEgg(eggId) {
    var e = store.eggs.find(function (x) { return x.id === eggId; });
    if (!e || !e.hatchAt || e.hatchAt > now() || !e.result) return { ok: false };
    var out = null;
    var res = transact(function () {
      store.eggs = store.eggs.filter(function (x) { return x !== e; });
      out = givePet(e.result.id, e.result.color);
      return { ok: true };
    });
    return res.ok ? { ok: true, result: out, eggColor: e.eggColor } : res;
  }

  // ------------------------------------------------------------ 奶糖
  function claimDaily() {
    var d = today();
    if (store.dailyDay === d || !(CFG.dailyCandy > 0)) return { ok: false };
    return transact(function () { store.dailyDay = d; store.candy += CFG.dailyCandy; return { ok: true, amount: CFG.dailyCandy }; });
  }
  // 小铺充值到账：同一交易号只记一次
  function creditCandy(amount, tx) {
    amount = int(amount); tx = String(tx || '');
    if (!tx || !amount) return { ok: false, reason: 'bad' };
    if (store.tx[tx]) return { ok: true, duplicate: true };
    return transact(function () {
      store.candy += amount; store.tx[tx] = amount; store.txOrder.push(tx);
      while (store.txOrder.length > 200) delete store.tx[store.txOrder.shift()];
      return { ok: true, amount: amount };
    });
  }
  // 0.10.186 公会荣誉商店：发宠物零食 / 玩具（tx 去重，同一张收据只到一次；失败可撤回）
  function creditItem(kind, id, n, tx) {
    n = int(n); tx = 'item:' + String(tx || '');
    var bag = kind === 'toy' ? store.items.toy : kind === 'food' ? store.items.food : store.items.snack;
    var known = kind === 'toy' ? TOYS[id] : kind === 'food' ? FOODS[id] : SNACKS[id];
    if (!known || !n || tx === 'item:') return { ok: false, reason: 'bad' };
    if (store.tx[tx]) return { ok: true, duplicate: true };
    return transact(function () {
      bag[id] = (bag[id] | 0) + n; store.tx[tx] = n; store.txOrder.push(tx);
      while (store.txOrder.length > 200) delete store.tx[store.txOrder.shift()];
      return { ok: true, amount: n };
    });
  }
  function uncreditItem(kind, id, tx) {
    tx = 'item:' + String(tx || ''); var n = store.tx[tx]; if (!n) return { ok: false };
    var bag = kind === 'toy' ? store.items.toy : kind === 'food' ? store.items.food : store.items.snack;
    return transact(function () { bag[id] = Math.max(0, (bag[id] | 0) - n); delete store.tx[tx]; store.txOrder = store.txOrder.filter(function (x) { return x !== tx; }); return { ok: true }; });
  }
  // 0.10.187 破冰首充送宠物：同一交易号只发一次；后面的保存失败时立刻用快照撤回（快照只在内存里，撤回只能紧跟着发生）
  var petUndo = {};
  function creditPet(id, color, tx) {
    tx = 'pet:' + String(tx || '');
    if (!SPECIES[id] || tx === 'pet:') return { ok: false, reason: 'bad' };
    if (store.tx[tx]) return { ok: true, duplicate: true };
    var snap = JSON.stringify(store);
    var r = transact(function () {
      var got = givePet(id, color || 'base');
      store.tx[tx] = 1; store.txOrder.push(tx);
      while (store.txOrder.length > 200) delete store.tx[store.txOrder.shift()];
      return { ok: true, pet: got };
    });
    if (r.ok) petUndo[tx] = snap;
    return r;
  }
  function uncreditPet(tx) {
    tx = 'pet:' + String(tx || ''); var snap = petUndo[tx];
    if (!snap) return { ok: false };
    delete petUndo[tx];
    return transact(function () { store = clean(JSON.parse(snap)); return { ok: true }; });
  }
  function uncreditCandy(tx) {
    var amount = store.tx[tx]; if (!amount) return { ok: false };
    return transact(function () { store.candy = Math.max(0, store.candy - amount); delete store.tx[tx]; store.txOrder = store.txOrder.filter(function (x) { return x !== tx; }); return { ok: true }; });
  }

  // ======================================================================== 3D：小窝里的宠物
  var V = { T: null, scene: null, hooked: null, K: null, group: null, ents: {}, bowls: {}, toy: null, toyId: '', nest: null, nestN: -1, cam: null, model: null, sig: '', fx: [], tex: {}, t: 0, broken: false, on: false };
  function texture(name) {
    if (V.tex[name]) return V.tex[name];
    var t = new V.T.TextureLoader().load(imgUrl(name));
    t.colorSpace = V.T.SRGBColorSpace;
    return (V.tex[name] = t);
  }
  function canvasTex(key, draw) {
    if (V.tex[key]) return V.tex[key];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    draw(c.getContext('2d'));
    var t = new V.T.CanvasTexture(c); t.colorSpace = V.T.SRGBColorSpace;
    return (V.tex[key] = t);
  }
  function heartTex() {
    return canvasTex('heart', function (g) {
      g.translate(32, 34); g.scale(2.3, 2.3);
      g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(-14, -2, -8, -14, 0, -6); g.bezierCurveTo(8, -14, 14, -2, 0, 8);
      g.fillStyle = '#ff7a9c'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#3d2b1f'; g.stroke();
    });
  }
  function zzzTex() {
    return canvasTex('zzz', function (g) { g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#3d2b1f'; g.strokeText('z', 32, 46); g.fillStyle = '#ffffff'; g.fillText('z', 32, 46); });
  }
  function sparkTex() {
    return canvasTex('spark', function (g) {
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,230,1)'); gr.addColorStop(0.3, 'rgba(255,240,170,.9)'); gr.addColorStop(1, 'rgba(255,220,120,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.lineTo(38, 26); g.lineTo(62, 32); g.lineTo(38, 38); g.lineTo(32, 62); g.lineTo(26, 38); g.lineTo(2, 32); g.lineTo(26, 26); g.closePath(); g.fill();
    });
  }
  // 摆放模式的虚线圈（贴在地上，共用一份几何体和材质）
  function markMesh(r) {
    if (!V.markGeo) {
      V.markGeo = new V.T.CircleGeometry(1, 48);
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g = c.getContext('2d');
      g.fillStyle = 'rgba(255,206,70,0.5)'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
      g.lineWidth = 11; g.strokeStyle = 'rgba(110,70,25,0.6)'; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
      g.setLineDash([15, 10]); g.lineWidth = 7; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke();
      var tx = new V.T.CanvasTexture(c); tx.colorSpace = V.T.SRGBColorSpace;
      V.markMat = new V.T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false });
    }
    var mk = new V.T.Mesh(V.markGeo, V.markMat);
    mk.rotation.x = -Math.PI / 2; mk.position.y = 0.016; mk.scale.setScalar(r); mk.renderOrder = 3;
    return mk;
  }
  // 彩虹宠物脚下的彩虹光圈：一圈色环，内外都淡出（转起来就是流动的彩虹）
  function ringTex() {
    if (V.tex.ring) return V.tex.ring;
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), n = 72;
    for (var i = 0; i < n; i++) {
      g.beginPath(); g.moveTo(64, 64); g.arc(64, 64, 64, i / n * Math.PI * 2, (i + 1.15) / n * Math.PI * 2); g.closePath();
      g.fillStyle = 'hsl(' + Math.round(i / n * 360) + ',95%,66%)'; g.fill();
    }
    g.globalCompositeOperation = 'destination-in';
    var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(0.72, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new V.T.CanvasTexture(c); t.colorSpace = V.T.SRGBColorSpace;
    return (V.tex.ring = t);
  }
  // 小窝里的位置：两只宠物各有一块活动区和一个食盆。竖屏手机上左右两列按钮会挡住画面边缘，所以活动范围收在中间偏前
  // （镜头斜着看房间：世界 z 越大越靠近镜头、也越往屏幕左边偏，所以右边给得比左边多）
  var SPOTS = [
    { pet: [-0.85, 1.7], bowl: [-0.55, 2.5] },
    { pet: [1.15, 1.5], bowl: [0.95, 2.4] }
  ];
  var TOY_AT = [0.3, 2.95];   // 0.10.143 奶鸡不再下蛋，小窝里也不再摆蛋窝
  var PET_SCALE = 1.15, BOWL_SCALE = 1.1;
  var AREA = { x0: -1.05, x1: 1.45, z0: 1.0, z1: 3.0 };
  function clampX(x) { return Math.max(AREA.x0, Math.min(AREA.x1, x)); }
  function clampZ(z) { return Math.max(AREA.z0, Math.min(AREA.z1, z)); }

  function hook(sc) {
    if (V.hooked === sc) return;
    V.hooked = sc;
    var before = sc.onBeforeRender, after = sc.onAfterRender, env = null;
    sc.onBeforeRender = function () {
      try {
        if (!env || env.parent !== sc) env = sc.getObjectByName('Continuous room envelope');
        var home = !!(env && (env.visible || (window.NaiwaRoom && NaiwaRoom.swapping && NaiwaRoom.swapping())));
        if (V.group && home && !V.broken) { V.group.visible = true; V.on = true; }
      } catch (e) {}
      return before.apply(this, arguments);
    };
    sc.onAfterRender = function () {
      var r = after.apply(this, arguments);
      if (V.group && V.on) { V.group.visible = false; V.on = false; }
      return r;
    };
  }
  // ---- 摆放位置（0.10.143）：宠物活动中心 anchor 可以由玩家拖动；食盆放在 anchor 前面一点（靠镜头）
  // 范围和原来两个固定位置一样收在镜头看得见、又不被两侧按钮挡住的地方
  var ANCHOR = { x0: -1.05, x1: 1.45, z0: 1.0, z1: 2.35 };
  function clampAnchor(x, z) { return [Math.round(Math.max(ANCHOR.x0, Math.min(ANCHOR.x1, x)) * 100) / 100, Math.round(Math.max(ANCHOR.z0, Math.min(ANCHOR.z1, z)) * 100) / 100]; }
  function anchorOf(id, i) { return store.place[id] || (SPOTS[i] || SPOTS[0]).pet; }
  function bowlFor(a) { return [a[0] + (a[0] < 0.3 ? 0.3 : -0.2), a[1] + 0.85]; }
  function bowlOf(id, i) { var a = store.place[id]; return a ? bowlFor(a) : (SPOTS[i] || SPOTS[0]).bowl; }
  function sigOf() {
    return JSON.stringify([store.home.map(function (id) { var p = store.pets[id]; return [id, p.skin]; }), store.home.map(function (id) { var b = store.bowls[id]; return b ? b.food : ''; }), store.toyOut, store.home.map(function (id) { return store.place[id] || 0; }), V.arrange]);
  }
  // 用户的正式模型：用到哪只才加载哪只（每只 100–180 KB）；加载前和加载失败时继续用手绘占位模型
  var MODELS = { state: {} };
  function modelUrl(rel) {
    try { return new URL(rel + '?v=' + MODELV, SRC || new URL('assets/pets/pets.js', location.href).href).href; } catch (e) { return './assets/pets/' + rel + '?v=' + MODELV; }
  }
  function ensureModel(id) {
    var sp = SPECIES[id], M = window.NaiwaPetModels;
    if (!sp || !sp.model || !M || !M.useGlb || MODELS.state[id] || !V.K) return;
    var loader = H && H.gltf && H.gltf();
    if (!loader) { MODELS.state[id] = 'noloader'; return; }
    MODELS.state[id] = 'loading';
    loader.load(modelUrl(sp.model), function (gltf) {
      try { M.useGlb(V.K, id, gltf, { height: sp.height }); MODELS.state[id] = 'ready'; V.sig = ''; }
      catch (e) { MODELS.state[id] = 'failed'; try { console.warn('[pets] model', id, e); } catch (x) {} }
    }, undefined, function (e) { MODELS.state[id] = 'failed'; try { console.warn('[pets] model', id, e); } catch (x) {} });
  }
  function buildScene() {
    var M = window.NaiwaPetModels, K = V.K, T = V.T;
    store.home.forEach(ensureModel);
    // 清掉旧的
    Object.keys(V.ents).forEach(function (id) {
      var e = V.ents[id]; V.group.remove(e.m.root); M.dispose(e.m.root);
      if (e.bowl) { V.group.remove(e.bowl.root); M.dispose(e.bowl.root); }
      e.sparks.forEach(function (s) { s.s.material.dispose(); });
      if (e.ring) e.ring.material.dispose();
      if (e.bubble) e.bubble.material.dispose();
    });
    V.ents = {};
    if (V.toy) { V.group.remove(V.toy); M.dispose(V.toy); V.toy = null; }
    if (V.nest) { V.group.remove(V.nest); M.dispose(V.nest); V.nest = null; }
    store.home.forEach(function (id, i) {
      var p = store.pets[id], spot = { pet: anchorOf(id, i), bowl: bowlOf(id, i) };
      var m = M.pet(K, id, { color: p.skin });
      m.root.position.set(spot.pet[0], 0, spot.pet[1]);
      m.root.scale.setScalar(PET_SCALE);
      V.group.add(m.root);
      var food = (store.bowls[id] && store.bowls[id].food) || SPECIES[id].food, bowl = null;
      if (eats(id)) {
        bowl = M.bowl(K, id, food);
        bowl.root.position.set(spot.bowl[0], 0, spot.bowl[1]);
        bowl.root.scale.setScalar(BOWL_SCALE);
        V.group.add(bowl.root);
      }
      var e = { id: id, m: m, bowl: bowl, x: spot.pet[0], z: spot.pet[1], home: spot.pet, yaw: 0, state: 'idle', timer: 1 + rnd() * 2, tx: 0, tz: 0, next: '', t: rnd() * 10, blink: 2 + rnd() * 3, hop: 0, hopV: 0, look: 0, bubble: null, sparks: [] };
      // 饿了时头顶冒的食物泡泡
      var sm = new T.SpriteMaterial({ map: texture('food-' + SPECIES[id].food + '.webp'), transparent: true, depthWrite: false });
      e.bubble = new T.Sprite(sm); e.bubble.scale.set(0.42, 0.42, 1); e.bubble.visible = false; m.root.add(e.bubble);
      // 炫彩：两颗染成渐变两端颜色的小星星；彩虹：五颗彩色小星星 + 脚下转动的彩虹光圈。异色和原色没有特效
      var tier = NC ? NC.tier(p.skin) : 'base', cols = NC ? NC.sparkColors(p.skin) : [];
      var nSpark = tier === 'rainbow' ? 5 : tier === 'prism' ? 2 : 0;
      for (var k = 0; k < nSpark; k++) {
        var spm = new T.SpriteMaterial({ map: sparkTex(), transparent: true, depthWrite: false, blending: T.AdditiveBlending });
        if (cols.length) spm.color = new T.Color(cols[k % cols.length]);
        var sp = new T.Sprite(spm);
        sp.scale.set(tier === 'rainbow' ? 0.24 : 0.2, tier === 'rainbow' ? 0.24 : 0.2, 1); m.root.add(sp); e.sparks.push({ s: sp, ph: k * (Math.PI * 2 / nSpark) });
      }
      if (tier === 'rainbow') {
        // 普通混合（加色混合在浅色地毯上会被洗白看不见）
        var ring = new T.Mesh(new T.CircleGeometry(0.62, 40), new T.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, opacity: 0.8 }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.014; ring.renderOrder = 2;
        ring.userData.geos = [ring.geometry];
        m.root.add(ring); e.ring = ring;
      }
      // 摆放模式：宠物和食盆脚下各一个虚线圈，提示可以拖
      if (V.arrange) {
        e.marks = [markMesh(0.5)]; m.root.add(e.marks[0]);
        if (bowl) { e.marks.push(markMesh(0.36)); bowl.root.add(e.marks[1]); }
      }
      V.ents[id] = e;
    });
    if (store.toyOut) { V.toy = M.toy(K, store.toyOut); V.toy.position.set(TOY_AT[0], 0, TOY_AT[1]); V.toy.scale.setScalar(BOWL_SCALE); V.group.add(V.toy); }
  }
  function sound(kind) {
    var a = H && H.audio(); if (!a) return;
    try {
      var ctx = a.ctx, t = ctx.currentTime;
      var tone = function (f0, f1, dur, type, gain, delay) {
        var o = ctx.createOscillator(), g = ctx.createGain(), s = t + (delay || 0);
        o.type = type || 'sine'; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + dur);
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain || 0.06, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
        o.connect(g); g.connect(a.out); o.start(s); o.stop(s + dur + 0.02);
      };
      if (kind === 'mew') { tone(780, 1100, 0.12, 'triangle', 0.05); tone(1100, 620, 0.32, 'triangle', 0.05, 0.1); }
      else if (kind === 'woof') { tone(340, 180, 0.12, 'square', 0.035); tone(360, 190, 0.14, 'square', 0.035, 0.18); }
      else if (kind === 'peep') { tone(2000, 2600, 0.07, 'triangle', 0.04); tone(2100, 2700, 0.07, 'triangle', 0.04, 0.11); }
      else if (kind === 'squeak') { tone(2500, 3200, 0.08, 'sine', 0.04); tone(2700, 3300, 0.06, 'sine', 0.035, 0.09); }
      else if (kind === 'blub') { tone(300, 900, 0.08, 'sine', 0.06); tone(420, 1200, 0.08, 'sine', 0.05, 0.11); tone(520, 1500, 0.07, 'sine', 0.04, 0.2); }
      else if (kind === 'plop') { tone(220, 90, 0.18, 'sine', 0.08); tone(900, 1400, 0.06, 'triangle', 0.03, 0.14); }
      else if (kind === 'slurp') { tone(500, 1500, 0.22, 'triangle', 0.035); tone(1500, 700, 0.12, 'triangle', 0.03, 0.2); }
      else if (kind === 'coo') { tone(600, 820, 0.15, 'sine', 0.05); tone(820, 520, 0.24, 'sine', 0.045, 0.14); }
      else { tone(520, 820, 0.16, 'sine', 0.06); tone(820, 640, 0.14, 'sine', 0.05, 0.14); }
    } catch (e) {}
  }
  function burst(e, kind) {
    var T = V.T, n = kind === 'heart' ? 3 : 1;
    for (var i = 0; i < n; i++) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: kind === 'heart' ? heartTex() : zzzTex(), transparent: true, depthWrite: false }));
      s.position.set(e.x + (rnd() - 0.5) * 0.4, e.m.height * PET_SCALE + 0.1 + i * 0.12, e.z);
      s.scale.set(0.3, 0.3, 1);
      V.group.add(s);
      V.fx.push({ s: s, life: 0, max: kind === 'heart' ? 1.1 : 1.8, vx: (rnd() - 0.5) * 0.3, vy: kind === 'heart' ? 0.9 : 0.35, delay: i * 0.12 });
    }
  }
  function ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function choose(e) {
    var hungry = !fed(e.id), r = rnd(), spot = e.home;
    // 不吃饭的（奶蛋）没有食盆：用自己的位置当参照，不会去讨饭、吃饭
    var bowl = e.bowl ? e.bowl.root.position : { x: spot[0], z: spot[1] + 0.8 };
    if (!e.bowl) r = Math.max(r, 0.26);
    var side = bowl.x < 0 ? 1 : -1;      // 站到食盆靠里的一侧，不挡住盆
    if (hungry && r < 0.35) { go(e, bowl.x + side * 0.4, bowl.z - 0.1, 'beg'); return; }
    if (!hungry && r < 0.25) { go(e, bowl.x + side * 0.42, bowl.z - 0.05, 'eat'); return; }
    if (V.toy && r < 0.45) { go(e, TOY_AT[0] + (bowl.x < 0 ? -0.45 : 0.45), TOY_AT[1] - 0.35, 'play'); return; }
    if (r < 0.55 && !hungry) { e.state = 'nap'; e.timer = 5 + rnd() * 4; return; }
    var a = rnd() * Math.PI * 2, d = 0.2 + rnd() * 0.4;
    go(e, spot[0] + Math.cos(a) * d, spot[1] + Math.sin(a) * d * 0.7, 'idle');
  }
  function go(e, x, z, next) { e.state = 'walk'; e.tx = clampX(x); e.tz = clampZ(z); e.next = next; e.timer = 6; }
  function animate(dt) {
    var T = V.T, t = (V.t += dt), cam = V.cam, mdl = V.model;
    var red = H && H.reduced();
    Object.keys(V.ents).forEach(function (id) {
      var e = V.ents[id], m = e.m, sp = SPECIES[id];
      e.t += dt;
      // 摆放模式：宠物站在自己的位置上不乱跑（正在被拖的跟着手指）
      if (V.arrange) {
        e.state = 'idle'; e.timer = 1; e.flee = 1;
        if (!(V.drag && V.drag.e === e)) { e.x = e.home[0]; e.z = e.home[1]; }
        // 虚线圈轻轻一呼一吸，被拖的那只放大一点
        (e.marks || []).forEach(function (mk, k) { var base = k ? 0.36 : 0.5; mk.scale.setScalar(base * ((V.drag && V.drag.e === e) ? 1.15 : 1 + Math.sin(e.t * 4) * 0.06)); });
      }
      // 躲开奶蛙
      e.flee = (e.flee || 0) - dt;
      if (mdl && e.flee <= 0) {
        var dx = e.x - mdl.position.x, dz = e.z - mdl.position.z, d = Math.sqrt(dx * dx + dz * dz);
        if (d < 1.35 && e.state !== 'walk') { go(e, e.x + dx / (d || 1) * 0.8, e.z + dz / (d || 1) * 0.8, 'idle'); e.flee = 2.5; }
      }
      var walkK = 0, headPitch = 0, eyesK = 1, sleepK = 0;
      if (e.state === 'walk') {
        var vx = e.tx - e.x, vz = e.tz - e.z, dist = Math.sqrt(vx * vx + vz * vz), spd = 0.85;
        if (dist < 0.05 || (e.timer -= dt) <= 0) { e.state = e.next || 'idle'; e.timer = e.state === 'eat' ? 4 : e.state === 'play' ? 3.5 : e.state === 'beg' ? 3 : 1.5 + rnd() * 3; }
        else { e.x += vx / dist * Math.min(dist, spd * dt); e.z += vz / dist * Math.min(dist, spd * dt); e.yaw = lerpAngle(e.yaw, Math.atan2(vx, vz), Math.min(1, dt * 8)); walkK = 1; }
      } else {
        e.timer -= dt;
        if (e.state === 'eat') { headPitch = 0.45 + Math.sin(e.t * 9) * 0.12; if (!fed(id)) e.timer = Math.min(e.timer, 0.2); }
        if (e.state === 'beg') headPitch = -0.15;
        if (e.state === 'play' && V.toy) { e.hop = Math.max(e.hop, Math.abs(Math.sin(e.t * 6)) * 0.12); V.toy.rotation.y += dt * 2; }
        if (e.state === 'nap') { sleepK = 1; eyesK = 0.08; if (rnd() < dt * 0.5) burst(e, 'zzz'); }
        if (e.state === 'happy') e.timer = Math.min(e.timer, 1.4);
        if (e.timer <= 0) { if (e.state === 'idle' || e.state === 'happy') choose(e); else { e.state = 'idle'; e.timer = 1 + rnd() * 2.5; } }
        // 站着时慢慢转向镜头
        if (cam && e.state === 'idle') { var cy = Math.atan2(cam.position.x - e.x, cam.position.z - e.z); e.yaw = lerpAngle(e.yaw, cy * 0.6, Math.min(1, dt * 1.5)); }
        if (e.state === 'eat' || e.state === 'beg') { var b = e.bowl.root.position; e.yaw = lerpAngle(e.yaw, Math.atan2(b.x - e.x, b.z - e.z), Math.min(1, dt * 6)); }
      }
      // 蹦跶（被点）
      if (e.hopV || e.hop > 0) { e.hopV -= 9 * dt; e.hop = Math.max(0, e.hop + e.hopV * dt); if (e.hop === 0) e.hopV = 0; }
      // 眨眼
      e.blink -= dt;
      if (e.blink < 0) { eyesK = Math.min(eyesK, 0.1); if (e.blink < -0.12) e.blink = 2 + rnd() * 3.5; }
      var bob = red ? 0 : walkK * Math.abs(Math.sin(e.t * 12)) * 0.06;
      var mv = sp.move || 'walk', lift = 0, pitch = 0, tilt = red ? 0 : walkK * Math.sin(e.t * 12) * 0.06;
      var sx = 1 + sleepK * 0.05, sy = 1 + Math.sin(e.t * 2.2) * 0.02 - sleepK * 0.12;
      if (mv === 'float') {
        // 奶鱼：浮在半空慢慢上下游，游的时候身子往前倾、左右摆（影子留在地上）
        lift = (sleepK ? 0.1 : 0.24) + (red ? 0 : Math.sin(e.t * 1.8) * 0.05);
        bob = 0; pitch = walkK ? 0.18 : 0;
        tilt = red ? 0 : Math.sin(e.t * (walkK ? 7 : 2)) * (walkK ? 0.1 : 0.04);
      } else if (mv === 'hop') {
        // 奶茶：走路一蹦一蹦，落地的一下压扁
        var hp = Math.abs(Math.sin(e.t * 7));
        bob = red ? 0 : walkK * hp * 0.16;
        if (!red && walkK) { var land = Math.max(0, 1 - hp * 3); sy -= land * 0.1; sx += land * 0.06; }
        tilt = 0;
      } else if (mv === 'waddle') {
        // 奶瓶：一摇一摆
        bob = red ? 0 : walkK * Math.abs(Math.sin(e.t * 8)) * 0.03;
        tilt = red ? 0 : walkK ? Math.sin(e.t * 8) * 0.16 : Math.sin(e.t * 1.4) * 0.03;
      } else if (mv === 'squish') {
        // 奶屎：软软地弹着挪，站着时也轻轻抖
        var q = red ? 0 : walkK ? Math.sin(e.t * 9) : Math.sin(e.t * 3) * 0.3;
        bob = walkK * Math.max(0, q) * 0.06;
        sy += q * 0.08; sx -= q * 0.05;
        tilt = 0;
      }
      e.lift = lift;
      m.root.position.set(e.x, 0, e.z);
      m.root.rotation.y = e.yaw;
      m.pivot.position.y = bob + e.hop + lift;
      m.pivot.rotation.z = tilt;
      m.pivot.rotation.x = pitch;
      m.pivot.scale.set(sx, sy, mv === 'squish' ? sx : 1);
      if (m.head) { m.head.rotation.x = headPitch + sleepK * 0.35; m.head.rotation.z = e.state === 'idle' ? Math.sin(e.t * 0.7) * 0.12 : 0; }
      if (m.eyes) m.eyes.scale.y = eyesK;
      var wag = e.state === 'happy' ? 14 : fed(id) ? 5 : 2;
      if (m.tail) m.tail.rotation.y = Math.sin(e.t * wag) * (fed(id) ? 0.45 : 0.15);
      if (m.wings) m.wings.children.forEach(function (w) { w.rotation.z = w.userData.side * (e.state === 'happy' ? 0.3 + Math.sin(e.t * 26) * 0.5 : Math.sin(e.t * 1.6) * 0.05); });
      // 饿了：头顶冒食物泡泡
      var hungry = !fed(id);
      e.bubble.visible = hungry;
      if (hungry) e.bubble.position.set(0, m.height + 0.26 + lift + Math.sin(e.t * 2.4) * 0.04, 0);
      e.sparks.forEach(function (s, k) {
        var a = (red ? 0 : e.t * 1.4) + s.ph;
        s.s.position.set(Math.cos(a) * 0.5, 0.35 + Math.sin(e.t * 2 + k) * 0.2 + (k % 3) * 0.17, Math.sin(a) * 0.4);
        s.s.material.opacity = red ? 0.7 : 0.35 + 0.65 * Math.abs(Math.sin(e.t * 3 + k));
      });
      if (e.ring && !red) e.ring.rotation.z += dt * 0.7;
      // 食盆里的食物随剩余时间变少
      var left = Math.min(1, bowlLeft(id) / ((CFG.bowlHours || 6) * HOUR));
      if (e.bowl) {
        e.bowl.fill.visible = left > 0.01;
        e.bowl.fill.scale.set(0.6 + 0.4 * left, Math.max(0.05, left), 0.6 + 0.4 * left);
      }
    });
    for (var i = V.fx.length - 1; i >= 0; i--) {
      var f = V.fx[i];
      if (f.delay > 0) { f.delay -= dt; f.s.visible = false; continue; }
      f.s.visible = true; f.life += dt;
      f.s.position.x += f.vx * dt; f.s.position.y += f.vy * dt;
      f.s.material.opacity = 1 - Math.pow(f.life / f.max, 2);
      if (f.life >= f.max) { V.group.remove(f.s); f.s.material.dispose(); V.fx.splice(i, 1); }
    }
  }
  function lerpAngle(a, b, k) { var d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return a + d * k; }
  function frame(dt, sc, cam, mdl, THREE) {
    if (V.broken || !sc || !THREE) return;
    if (!V.T) V.T = THREE;
    V.cam = cam; V.model = mdl;
    // 离开小窝（去玩小游戏、跑酷等）就自动退出摆放模式
    if (V.arrange && H && H.mode && H.mode() && H.mode() !== 'habit') arrange(false);
    if (V.scene !== sc) { V.scene = sc; hook(sc); }
    if (!V.K) {
      var kit = window.NaiwaRoom && NaiwaRoom.kit && NaiwaRoom.kit();
      if (!kit || !window.NaiwaPetModels) return;
      V.K = NaiwaPetModels.kit(kit);
      V.group = new THREE.Group(); V.group.name = 'naiwa-pets'; V.group.visible = false;
      // 拥有的宠物都先在后台把正式模型加载好（跑酷带它助跑时直接就是正式模型，不会先出手绘占位）
      setTimeout(function () { if (H && H.gltf) Object.keys(store.pets).forEach(ensureModel); }, 3000);
    }
    if (V.group.parent !== sc) sc.add(V.group);
    var s = sigOf();
    if (s !== V.sig) { V.sig = s; buildScene(); }
    animate(Math.min(0.1, Math.max(0, dt || 0)));
  }
  function hookFrame() {
    var NB = window.NaiwaBath;
    if (!NB || NB.__petsHooked) return !!(NB && NB.__petsHooked);
    var orig = NB.frame;
    NB.frame = function (dt, sc, cam, mdl, THREE) {
      orig.apply(this, arguments);
      try { frame(dt, sc, cam, mdl, THREE); } catch (e) { fail3d(e); }
    };
    NB.__petsHooked = true;
    return true;
  }
  function fail3d(e) {
    if (V.broken) return;
    V.broken = true;
    try { console.warn('[pets] 3D disabled:', e); } catch (x) {}
    try { if (V.group) { V.group.visible = false; if (V.group.parent) V.group.parent.remove(V.group); } } catch (x) {}
  }
  // 点宠物：蹦跶 + 爱心 + 叫一声（加一点心情）；点食盆：打开宠物页
  var ray = null, ndc = null, tapAt = 0;
  // 手指在地板（y = 0）上的位置
  function floorAt(ev) {
    var T = V.T, canvas = document.getElementById('scene'); if (!canvas || !V.cam) return null;
    if (!ray) { ray = new T.Raycaster(); ndc = new T.Vector2(); }
    var r = canvas.getBoundingClientRect();
    ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, V.cam);
    var pl = V.plane || (V.plane = new T.Plane(new T.Vector3(0, 1, 0), 0)), hit = new T.Vector3();
    return ray.ray.intersectPlane(pl, hit) ? hit : null;
  }
  function onDragMove(ev) {
    var d = V.drag; if (!d || ev.pointerId !== d.pid) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    var f = floorAt(ev); if (!f) return;
    var a = clampAnchor(f.x + d.dx, f.z + d.dz), e = d.e;
    e.home = a; e.x = a[0]; e.z = a[1];
    if (e.bowl) { var b = bowlFor(a); e.bowl.root.position.set(b[0], 0, b[1]); }
    d.moved = true;
  }
  function onDragEnd(ev) {
    var d = V.drag; if (!d || ev.pointerId !== d.pid) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    V.drag = null;
    if (d.moved) transact(function () { store.place[d.e.id] = clampAnchor(d.e.home[0], d.e.home[1]); return { ok: true }; });
  }
  // 打开 / 关掉摆放模式（界面上的提示条在 pets-ui.js）
  function arrange(on) { on = !!on; if (V.arrange === on) return; V.arrange = on; V.drag = null; V.sig = ''; emit(); }
  function onPointer(ev) {
    if (V.broken || !V.cam || !V.group || !ev.isPrimary || (ev.button != null && ev.button !== 0)) return;
    var canvas = document.getElementById('scene');
    if (ev.target !== canvas || !Object.keys(V.ents).length) return;
    var sb = document.getElementById('sheetBackdrop'); if (sb && !sb.hidden) return;
    var stage = document.getElementById('stage'); if (stage && stage.classList.contains('bp-bath')) return;
    if (H && H.mode && H.mode() && H.mode() !== 'habit') return;
    var T = V.T; if (!ray) { ray = new T.Raycaster(); ndc = new T.Vector2(); }
    var r = canvas.getBoundingClientRect();
    ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, V.cam);
    var best = null, bestD = 1e9, c = new T.Vector3();
    Object.keys(V.ents).forEach(function (id) {
      var e = V.ents[id];
      var hh = e.m.height * PET_SCALE;
      c.set(e.x, hh * 0.5 + e.hop + (e.lift || 0), e.z);
      var d = ray.ray.distanceToPoint(c);
      if (d < Math.max(0.32, hh * 0.6) && ray.ray.origin.distanceTo(c) < bestD) { best = { kind: 'pet', e: e }; bestD = ray.ray.origin.distanceTo(c); }
      if (!e.bowl) return;
      var b = e.bowl.root.position; c.set(b.x, 0.14, b.z);
      d = ray.ray.distanceToPoint(c);
      if (d < 0.42 && ray.ray.origin.distanceTo(c) < bestD) { best = { kind: 'bowl', e: e }; bestD = ray.ray.origin.distanceTo(c); }
    });
    if (!best) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (V.arrange) {
      // 摆放模式：按住宠物或它的食盆开始拖（两个一起动）
      var f0 = floorAt(ev);
      if (f0) V.drag = { e: best.e, dx: best.e.home[0] - f0.x, dz: best.e.home[1] - f0.z, pid: ev.pointerId };
      return;
    }
    if (best.kind === 'bowl') { if (window.NaiwaPetsUI) NaiwaPetsUI.open('pets', best.e.id); return; }
    var t = now();
    if (t - tapAt < 250) return;
    tapAt = t;
    var e = best.e;
    e.state = 'happy'; e.timer = 1.4; e.hopV = H && H.reduced() ? 1.5 : 2.6;
    burst(e, 'heart');
    sound(SPECIES[e.id].sound);
    try { H && H.vibrate(8); } catch (x) {}
    var p = store.pets[e.id];
    if (p) { p.mood = Math.min(100, p.mood + 2); persist(); }
  }

  // ======================================================================== 对外接口
  window.NaiwaPets = {
    version: '1.2.0',
    config: CFG,
    species: function (id) { return id ? SPECIES[id] : CFG.species || []; },
    food: function (id) { return FOODS[id]; }, toy: function (id) { return TOYS[id]; }, snack: function (id) { return SNACKS[id]; },
    img: imgUrl,
    on: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    state: function () { catchUp(); rollDay(); return store; },
    level: level, maxLevel: maxLevel, eats: eats, bowlLeft: bowlLeft, fed: fed, conflict: conflict, today: today, now: now,
    pull: pull, buyFood: buyFood, fillBowl: fillBowl, feedSnack: feedSnack, setHome: setHome, toggleHome: toggleHome,
    setSkin: setSkin, setToy: setToy, hatchEgg: hatchEgg, claimEgg: claimEgg, eggCount: eggCount, dexOf: dexOf,
    claimDaily: claimDaily, creditCandy: creditCandy, uncreditCandy: uncreditCandy, creditItem: creditItem, uncreditItem: uncreditItem,
    creditPet: creditPet, uncreditPet: uncreditPet,
    seeColor: seeColor, dex: dex, noPicky: noPicky, bowlFood: bowlFood,
    shards: function () { return store.shards || 0; }, exchangeShards: exchangeShards,
    yardState: function () { return { lv: store.yard.lv.slice(), cap: store.yard.lv.map(function (l, i) { return yardCap(i); }), residents: yardResidents() }; },
    yardBuild: yardBuild, yardPet: yardPet, advTeam: advTeam, setAdvTeam: setAdvTeam,
    // 摆放位置（0.10.143）：arrange(true/false) 开关摆放模式；resetPlace() 恢复默认位置
    arrange: arrange, arranging: function () { return !!V.arrange; },
    resetPlace: function () { return transact(function () { store.place = {}; return { ok: true }; }); },
    // 头像：某只宠物某种颜色（不写颜色就是它现在穿的）的图片地址；换好色之前先给原图，换好后会通知一次
    face: function (id, color, size) {
      var p = store.pets[id];
      color = color || (p ? p.skin : 'base');
      return NC ? NC.face(id, color, size || 128, imgUrl('pet-' + id + '.webp')) : imgUrl('pet-' + id + '.webp');
    },
    // 一次性的提示（例如旧存档里的奶豆换成了奶蛋）：读一次就清掉
    takeNotice: function () { var n = store.notice; if (n) { store.notice = ''; persist(); } return n; },
    candy: function () { return store.candy; },
    // 给跑酷“宠物助跑”用：一只宠物的 3D 模型（正式模型还没加载时先给手绘占位，并开始加载）。opt.skin / opt.color 是颜色 id
    // 手绘零件工具箱（冒险、小院搭小屋用）；小窝还没画过时是 null
    kit: function () { return V.K; },
    three: function () { return V.T; },
    petModel: function (id, opt) {
      if (!V.K || !window.NaiwaPetModels || !SPECIES[id]) return null;
      ensureModel(id);
      opt = opt || {};
      var p = store.pets[id];
      return window.NaiwaPetModels.pet(V.K, id, { color: opt.color || opt.skin || (p ? p.skin : 'base') });
    },
    // 需要提醒的事：可领奶糖、新手十连、饿肚子、蛋可以领
    alerts: function () {
      catchUp();
      var a = [];
      if (store.newbie) a.push('newbie');
      if (CFG.dailyCandy > 0 && store.dailyDay !== today()) a.push('daily');
      store.home.forEach(function (id) { if (!fed(id)) a.push('hungry:' + id); });
      store.eggs.forEach(function (e) { if (e.hatchAt <= now()) a.push('hatched'); });
      Object.keys(store.pets).forEach(function (id) { if (store.pets[id].fresh.length) a.push('fresh:' + id); });
      return a;
    },
    debug: null
  };

  function boot() {
    load();
    catchUp(); persist();
    if (NC) NC.onFace(emit);       // 头像换好色以后，让打开着的界面重画一次
    if (!hookFrame()) {
      var tries = 0, iv = setInterval(function () { if (hookFrame() || ++tries > 100) clearInterval(iv); }, 100);
    }
    window.addEventListener('pointerdown', function (ev) { try { onPointer(ev); } catch (e) { fail3d(e); } }, true);
    window.addEventListener('pointermove', function (ev) { try { onDragMove(ev); } catch (e) {} }, true);
    window.addEventListener('pointerup', function (ev) { try { onDragEnd(ev); } catch (e) {} }, true);
    window.addEventListener('pointercancel', function (ev) { try { onDragEnd(ev); } catch (e) {} }, true);
    setInterval(tick, 20000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
    if (window.NaiwaHost) window.NaiwaHost.when(function (host) {
      H = host;
      rollDay(); catchUp(); persist(); emit();
      // 奶蛙吃完饭、洗完澡，宠物也跟着蹦一下
      host.on('complete', function () { Object.keys(V.ents).forEach(function (id) { var e = V.ents[id]; e.state = 'happy'; e.timer = 1.2; e.hopV = 2; }); });
    });
  }
  boot();
})();
