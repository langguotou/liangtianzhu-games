/* 奶蛙小窝 0.10.193 · NaiwaSocialStore：好友 / 公会在本机的“我”（名片设置、买到的名片皮肤 / 头衔 / 气泡、建会凭证、已领过的奖励收据）
 *
 * 本机键 naiwa-social-v1。原存档 nailong-mobile-v2 只通过运行包自己的字段改（starSand、cookies），然后 NaiwaHost.commit()；
 * 星辉碎晶在 naiwa-nest-v1（流星祈福）。tx(fn) 是唯一的扣费入口：三处一起成功，或者一起退回。
 * 联机数据（好友、消息、公会、来访）由 NaiwaSocial.adapter 连接阿里云正式后台处理。
 *
 * 发奖只认收据：后台每发一次奖给一张收据 {id, cookies, sand}，pay(receipt) 同一个 id 只到账一次，
 * 重复点、重复回调、刷新页面后再领都不会多给。
 */
(function () {
  'use strict';
  if (window.NaiwaSocialStore) return;
  var KEY = 'naiwa-social-v1';
  var CFG = window.NaiwaSocialConfig;
  var H = function () { return window.NaiwaHost; };
  var NS = function () { return window.NaiwaNestStore || null; };
  var st = null, listeners = [];

  function rand6() {
    var n = 0;
    try { var a = new Uint32Array(1); crypto.getRandomValues(a); n = a[0]; } catch (e) { n = Math.floor(Math.random() * 4294967295); }
    return String(200000 + n % 800000);      // 2xxxxx–9xxxxx；1xxxxx 留给模拟玩家
  }
  function blank() {
    return { v: 1, uid: '', name: '', sign: '', avatar: 'egg-yellow-smile', card: 'cream', title: 'newbie', bubble: 'social-cream',
      owned: {}, credits: {}, paid: {}, paidOrder: [], seen: {}, created: Date.now(),
      guildTickets: 0,
      gx: {} };   // 0.10.186 公会营地 / 星屿战 / 荣誉商店的本人记录（guild.js 管）
  }
  function load() {
    if (st) return st;
    var raw = null; try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    var b = blank();
    if (raw && typeof raw === 'object' && raw.v === 1) {
      for (var k in b) if (raw[k] !== undefined && typeof raw[k] === typeof b[k]) b[k] = raw[k];
      if (!Array.isArray(b.paidOrder)) b.paidOrder = [];
      b.guildTickets = Math.max(0, b.guildTickets | 0);
    }
    if (!/^\d{6}$/.test(b.uid)) b.uid = rand6();
    if (!b.name) b.name = '奶蛙主人' + b.uid.slice(-3);
    st = b;
    return st;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; } }
  function emit(why) { for (var i = 0; i < listeners.length; i++) { try { listeners[i](why); } catch (e) {} } }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  // ---------------------------------------------------------------- 文本：去掉控制字符和尖括号，合并空白，按字数截断（显示时还会再转义）
  function clean(s, max) {
    s = String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim();
    return Array.from(s).slice(0, max).join('');
  }
  function len(s) { return Array.from(String(s || '')).length; }

  // ---------------------------------------------------------------- 物品
  function nestBubble(key) {
    var NC = window.NaiwaNestConfig; return NC ? find(NC.bubbles, key) : null;
  }
  function info(id) {
    if (!id) return null;
    var i = id.indexOf(':'), ns = id.slice(0, i), key = id.slice(i + 1), it = null;
    if (ns === 'card') it = find(CFG.cards, key);
    else if (ns === 'title') it = find(CFG.titles, key);
    else if (ns === 'bubble') {
      it = find(CFG.bubbles, key);
      if (!it) { var nb = nestBubble(key); if (nb) it = { id: key, name: nb.name, rarity: nb.rarity, src: 'nest', desc: '小窝里的对话气泡（流星祈福 / 星辉兑换坊）' }; }
    }
    if (!it) return null;
    return { id: id, ns: ns, key: key, name: it.name, rarity: it.rarity, price: it.price || null, src: it.src || (it.price ? 'buy' : ''), desc: it.desc || '', cond: it.cond || null, guildLevel: it.guildLevel || 0 };
  }
  function owned(id) {
    var it = info(id); if (!it) return false;
    if (it.src === 'free') return true;
    if (it.src === 'nest') { var n = NS(); return !!(n && n.owned('b:' + it.key)); }
    return !!load().owned[id];
  }
  // 条件解锁（头衔、公会纹章）：ctx = {friends, visitors, pets, power, contrib, guildLevel}；达成后永久拥有。返回新解锁的
  function unlock(ctx) {
    ctx = ctx || {};
    var s = load(), got = [];
    CFG.titles.forEach(function (t) {
      if (t.src !== 'cond' || s.owned['title:' + t.id]) return;
      var ok = true;
      for (var k in t.cond) if (!((ctx[k] || 0) >= t.cond[k])) ok = false;
      if (ok) { s.owned['title:' + t.id] = 1; got.push('title:' + t.id); }
    });
    CFG.cards.forEach(function (c) {
      if (c.src === 'guild' && !s.owned['card:' + c.id] && (ctx.guildLevel || 0) >= c.guildLevel) { s.owned['card:' + c.id] = 1; got.push('card:' + c.id); }
    });
    if (got.length) { got.forEach(function (id) { s.seen[id] = false; }); save(); emit('unlock'); }
    return got;
  }
  function list(ns) {
    var src = ns === 'card' ? CFG.cards : ns === 'title' ? CFG.titles : CFG.bubbles, out = src.map(function (x) { return info(ns + ':' + x.id); });
    if (ns === 'bubble' && window.NaiwaNestConfig) NaiwaNestConfig.bubbles.forEach(function (b) { out.push(info('bubble:' + b.id)); });
    return out.filter(Boolean);
  }

  // ---------------------------------------------------------------- 钱包
  function wallet() {
    var d = H() && H().data(), n = NS(), w = n ? n.load().wish : null;
    return { sand: d ? Math.max(0, Math.floor(d.starSand || 0)) : 0, cookies: d ? Math.max(0, Math.floor(d.cookies || 0)) : 0, shards: w ? Math.max(0, w.shards | 0) : 0 };
  }
  function afford(cost) {
    var w = wallet(); cost = cost || {};
    return (cost.sand || 0) <= w.sand && (cost.cookies || 0) <= w.cookies && (cost.shards || 0) <= w.shards;
  }

  // ---------------------------------------------------------------- 事务：本机 naiwa-social-v1 + 原存档（星砂、饼干）+ naiwa-nest-v1（碎晶）一起成功或一起退回
  // fn(s, d, nestState) 里改；返回 {ok:false} 表示不做了（全部退回）。
  function tx(fn) {
    var h = H(), d = h && h.data();
    if (!d) return { ok: false, why: 'nodata' };
    if (h.session && h.session()) return { ok: false, why: 'busy' };
    var s0 = JSON.stringify(load());
    function undoSocial() { st = JSON.parse(s0); save(); }
    var n = NS();
    if (n && n.tx) {
      // 小窝存档的事务负责原存档 + 碎晶的提交和退回；本机社交存档在 fn 里写好，外面失败了再补偿退回
      var socialSaved = false, out = null;
      var r = n.tx(function (nst, dd) {
        out = fn(load(), dd, nst);
        if (out && out.ok === false) return out;
        if (!save()) return { ok: false, why: 'save' };
        socialSaved = true;
        return out || { ok: true };
      });
      if (!r || r.ok === false) { st = JSON.parse(s0); if (socialSaved) save(); return r && r.why ? r : { ok: false, why: (r && r.why) || 'error' }; }
      emit('tx');
      return r;
    }
    // 没有小窝模块（不应该发生）：只管原存档的星砂 / 饼干
    var d0 = { starSand: d.starSand, cookies: d.cookies };
    function rollback() { d.starSand = d0.starSand; d.cookies = d0.cookies; st = JSON.parse(s0); }
    var o;
    try { o = fn(load(), d, null); } catch (e) { rollback(); return { ok: false, why: 'error' }; }
    if (o && o.ok === false) { rollback(); return o; }
    var touched = d.starSand !== d0.starSand || d.cookies !== d0.cookies;
    if (touched && !h.commit()) { rollback(); h.commit(); return { ok: false, why: 'save' }; }
    if (!save()) { rollback(); if (touched) h.commit(); undoSocial(); return { ok: false, why: 'save' }; }
    emit('tx');
    return o || { ok: true };
  }
  // 在事务里扣一笔：钱不够返回 false（调用方返回 {ok:false, why:'poor'}）
  function deduct(cost, d, nst) {
    cost = cost || {};
    var sand = cost.sand | 0, cookies = cost.cookies | 0, shards = cost.shards | 0;
    if (sand > (d.starSand | 0) || cookies > (d.cookies | 0)) return false;
    if (shards && (!nst || (nst.wish.shards | 0) < shards)) return false;
    if (sand) d.starSand = (d.starSand | 0) - sand;
    if (cookies) d.cookies = (d.cookies | 0) - cookies;
    if (shards) nst.wish.shards = (nst.wish.shards | 0) - shards;
    return true;
  }
  function buy(id) {
    var it = info(id);
    if (!it || !it.price) return { ok: false, why: 'unbuyable' };
    if (owned(id)) return { ok: false, why: 'owned' };
    return tx(function (s, d, nst) {
      if (!deduct(it.price, d, nst)) return { ok: false, why: 'poor' };
      s.owned[id] = 1; s.seen[id] = false;
      return { ok: true, id: id };
    });
  }
  // 公会创建这类“先扣钱、再等后台答复”的：charge 扣掉并给一张退款单，后台失败就 refund 原样退回
  function charge(cost, why) {
    var token = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var r = tx(function (s, d, nst) {
      if (!deduct(cost, d, nst)) return { ok: false, why: 'poor' };
      s.credits['refund:' + token] = { cost: cost, why: why || '', at: Date.now() };
      return { ok: true };
    });
    return r.ok ? { ok: true, token: token } : r;
  }
  function settle(token) { var s = load(); if (s.credits['refund:' + token]) { delete s.credits['refund:' + token]; save(); } }
  function refund(token) {
    var s = load(), rec = s.credits['refund:' + token];
    if (!rec) return { ok: false, why: 'none' };
    return tx(function (s2, d, nst) {
      var c = rec.cost || {};
      if (c.sand) d.starSand = (d.starSand | 0) + (c.sand | 0);
      if (c.cookies) d.cookies = (d.cookies | 0) + (c.cookies | 0);
      if (c.shards && nst) nst.wish.shards = (nst.wish.shards | 0) + (c.shards | 0);
      delete s2.credits['refund:' + token];
      return { ok: true };
    });
  }

  // ---------------------------------------------------------------- 小铺礼包：同一交易号只记一次；保存失败时 shop.js 调 uncreditPack 撤回
  function creditPack(items, key) {
    var s = load();
    if (!key || !Array.isArray(items)) return { ok: false };
    if (s.credits[key]) return { ok: true, duplicate: true };
    var s0 = JSON.stringify(s), added = [];
    items.forEach(function (id) { if (info(id) && !s.owned[id]) { s.owned[id] = 1; s.seen[id] = false; added.push(id); } });
    s.credits[key] = { items: added, at: Date.now() };
    if (!save()) { st = JSON.parse(s0); return { ok: false }; }
    emit('credit');
    return { ok: true, added: added };
  }
  function uncreditPack(key) {
    var s = load(), rec = s.credits[key]; if (!rec) return false;
    (rec.items || []).forEach(function (id) { delete s.owned[id]; });
    delete s.credits[key];
    save(); emit('credit');
    return true;
  }

  // ---------------------------------------------------------------- 创建公会 ¥6 直购凭证（幂等发券，建会成功才消耗，失败自动保留）
  function guildTicketCount() { return Math.max(0, load().guildTickets | 0); }
  function hasGuildTicket() { return guildTicketCount() > 0; }
  function creditGuildTicket(key) {
    var s = load();
    if (!key) return { ok: false };
    if (s.credits[key]) return { ok: true, duplicate: true };
    var s0 = JSON.stringify(s);
    s.guildTickets = Math.max(0, s.guildTickets | 0) + 1;
    s.credits[key] = { guildTicket: 1, at: Date.now() };
    if (!save()) { st = JSON.parse(s0); return { ok: false }; }
    emit('credit');
    return { ok: true, count: s.guildTickets };
  }
  function uncreditGuildTicket(key) {
    var s = load(), rec = s.credits[key]; if (!rec || !rec.guildTicket) return false;
    s.guildTickets = Math.max(0, (s.guildTickets | 0) - (rec.guildTicket | 0));
    delete s.credits[key];
    save(); emit('credit');
    return true;
  }
  function consumeGuildTicket() {
    var s = load();
    if ((s.guildTickets | 0) <= 0) return false;
    var s0 = JSON.stringify(s);
    s.guildTickets = Math.max(0, (s.guildTickets | 0) - 1);
    if (!save()) { st = JSON.parse(s0); return false; }
    emit('credit');
    return true;
  }
  function setServerUid(uid) {
    if (!/^\d{6}$/.test(String(uid || ''))) return false;
    var s = load();
    var oldDefault = '奶蛙主人' + String(s.uid || '').slice(-3);
    s.uid = String(uid);
    if (!s.name || s.name === oldDefault) s.name = '奶蛙主人' + s.uid.slice(-3);
    save(); emit('profile');
    return true;
  }

  // ---------------------------------------------------------------- 发奖收据：同一个 id 只到账一次
  function paid(id) { return !!load().paid[id]; }
  function pay(rc) {
    if (!rc || !rc.id) return { ok: false, why: 'bad' };
    var s = load();
    if (s.paid[rc.id]) return { ok: true, dup: true, got: { cookies: 0, stars: 0 } };
    var h = H(), d = h && h.data();
    if (!d) return { ok: false, why: 'nodata' };
    if (h.session && h.session()) return { ok: false, why: 'busy' };
    var before = { cookies: d.cookies, starSand: d.starSand }, s0 = JSON.stringify(s), got;
    try { got = h.grant(Math.max(0, rc.cookies | 0), Math.max(0, rc.sand | 0)) || { cookies: 0, stars: 0 }; }
    catch (e) { return { ok: false, why: 'error' }; }
    s.paid[rc.id] = H().day(); s.paidOrder.push(rc.id);
    while (s.paidOrder.length > 400) delete s.paid[s.paidOrder.shift()];
    if (!h.commit() || !save()) {
      d.cookies = before.cookies; d.starSand = before.starSand; st = JSON.parse(s0); save(); h.commit();
      return { ok: false, why: 'save' };
    }
    emit('pay');
    return { ok: true, got: got };
  }

  // ---------------------------------------------------------------- 名片设置
  function setProfile(f) {
    var s = load(), next = {};
    if (f.name != null) {
      var nm = clean(f.name, CFG.limits.nameLen[1]);
      if (len(nm) < CFG.limits.nameLen[0]) return { ok: false, why: 'name' };
      next.name = nm;
    }
    if (f.sign != null) next.sign = clean(f.sign, CFG.limits.signLen);
    if (f.avatar != null) { if (!find(CFG.emotes, f.avatar)) return { ok: false, why: 'avatar' }; next.avatar = f.avatar; }
    if (f.card != null) { if (!owned('card:' + f.card)) return { ok: false, why: 'locked' }; next.card = f.card; }
    if (f.title != null) { if (!owned('title:' + f.title)) return { ok: false, why: 'locked' }; next.title = f.title; }
    if (f.bubble != null) { if (!owned('bubble:' + f.bubble)) return { ok: false, why: 'locked' }; next.bubble = f.bubble; }
    var s0 = JSON.stringify(s);
    for (var k in next) s[k] = next[k];
    if (!save()) { st = JSON.parse(s0); return { ok: false, why: 'save' }; }
    emit('profile');
    return { ok: true };
  }
  function seeAll() { var s = load(), ch = false; for (var k in s.seen) if (s.seen[k] === false) { s.seen[k] = true; ch = true; } if (ch) save(); }
  function fresh() { var s = load(), n = 0; for (var k in s.seen) if (s.seen[k] === false) n++; return n; }

  window.NaiwaSocialStore = {
    key: KEY, load: load, save: save, info: info, owned: owned, list: list, unlock: unlock, wallet: wallet, afford: afford,
    tx: tx, deduct: deduct, buy: buy, charge: charge, refund: refund, settle: settle, creditPack: creditPack, uncreditPack: uncreditPack,
    guildTicketCount: guildTicketCount, hasGuildTicket: hasGuildTicket, creditGuildTicket: creditGuildTicket, uncreditGuildTicket: uncreditGuildTicket, consumeGuildTicket: consumeGuildTicket, setServerUid: setServerUid,
    paid: paid, pay: pay, setProfile: setProfile, clean: clean, len: len, seeAll: seeAll, fresh: fresh,
    on: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    emit: emit
  };
})();
