/* 奶蛙小窝 0.10.180 · NaiwaNestStore：小窝页和流星祈福共用的物品、钱包和本机存档
 *
 * 本机键 naiwa-nest-v1（新物品、摆放、搭配、祈福保底和记录）。原存档 nailong-mobile-v2 只通过运行包自己的字段改：
 *   原衣柜物品写 outfitOwned / cosmeticOwned，花星砂改 starSand，然后 NaiwaHost.commit()。
 * tx(fn) 是唯一的写入口：先记下两边的样子，fn 里改，原存档保存失败或本机存档写不进去就整笔退回（奖励只发一次）。
 */
(function () {
  'use strict';
  if (window.NaiwaNestStore) return;
  var KEY = 'naiwa-nest-v1';
  var CFG = window.NaiwaNestConfig;
  var H = function () { return window.NaiwaHost; };
  var st = null, listeners = [];

  function blank() {
    return {
      // eco：0.10.187 商业化经济（星钻、金星铃券、星冕碎晶、水晶、通行证、月卡、限时礼包……），规则在 assets/economy/economy.js；
      // 放在同一个本机键里，和原存档、小窝存档一起成功或一起退回
      v: 1, owned: {}, seen: {}, worn: null, bubble: 'auto', decor: {}, lampOn: true, presets: [null, null, null], eco: null,
      wish: { pity: 0, total: 0, wishlist: null, starterUsed: false, ssrCount: 0, tickets: 0, shards: 0, history: [], last: null, testGift: 0 }
    };
  }
  function load() {
    if (st) return st;
    var raw = null; try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { raw = null; }
    var b = blank();
    if (raw && typeof raw === 'object' && raw.v === 1) {
      for (var k in b) if (raw[k] !== undefined) b[k] = raw[k];
      var w = blank().wish; for (var k2 in w) if (b.wish[k2] === undefined) b.wish[k2] = w[k2];
      if (!Array.isArray(b.presets) || b.presets.length !== 3) b.presets = [null, null, null];
      if (!Array.isArray(b.wish.history)) b.wish.history = [];
    }
    st = b;
    return st;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; }
  }
  function emit(why) { for (var i = 0; i < listeners.length; i++) { try { listeners[i](why); } catch (e) {} } }

  // ---------------------------------------------------------------- 目录
  var catalog = null;
  function wardrobe() { var h = H(); return h && h.wardrobe ? h.wardrobe() : null; }
  function origItem(id) {
    var w = wardrobe(); if (!w) return null;
    try { var list = w.items(); for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; } catch (e) {}
    return null;
  }
  function info(id) {
    if (!id) return null;
    var ns = id.slice(0, 2), key = id.slice(2), r = null;
    if (ns === 'o:') {
      var it = origItem(key);
      if (!it) return null;
      r = { id: id, key: key, kind: it.kind === 'outfit' ? 'outfit' : it.kind, group: it.kind === 'outfit' ? 'suit' : it.kind === 'hat' ? 'hat' : 'trail',
        name: it.name, rarity: CFG.orig[key] || 'R', item: it, source: it.source || (it.cost != null ? 'shop' : 'draw'),
        event: CFG.event.indexOf(key) >= 0, tip: it.tip || '', cost: it.cost };
    } else if (ns === 'c:') {
      var c = find(CFG.couture, key); if (!c) return null;
      r = { id: id, key: key, kind: 'couture', group: 'suit', name: c.name, rarity: c.rarity, couture: c, tip: c.desc };
    } else if (ns === 'k:') {
      var s = find(CFG.stones, key); if (!s) return null;
      r = { id: id, key: key, kind: 'stone', group: 'suit', name: s.name, rarity: s.rarity, chroma: s.chroma, tip: s.desc };
    } else if (ns === 'b:') {
      var b = find(CFG.bubbles, key); if (!b) return null;
      r = { id: id, key: key, kind: 'bubble', group: 'bubble', name: b.name, rarity: b.rarity, line: b.line, tip: '对话气泡：' + b.line };
    } else if (ns === 'd:') {
      var d = find(CFG.decor, key); if (!d) return null;
      var th = find(CFG.themes, d.theme), sl = find(CFG.slots, d.slot);
      r = { id: id, key: key, kind: 'decor', group: 'decor', name: d.name, rarity: d.rarity, theme: d.theme, themeName: th ? th.name : '', slot: d.slot,
        slotName: sl ? sl.name : '', cat: sl ? sl.cat : 'cozy', tip: (th ? '【' + th.name + '】' : '') + (sl ? sl.name : '') };
    }
    if (r) { r.pool = inPool(id); r.exchange = exchangePrice(id); }
    return r;
  }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function inPool(id) { var P = CFG.pool; for (var t in P) if (P[t].indexOf(id) >= 0) return t; return null; }
  function exchangePrice(id) { var e = find(CFG.exchange, id); return e ? e.price : 0; }

  // ---------------------------------------------------------------- 拥有
  function owned(id) {
    if (!id) return false;
    if (id.indexOf('o:') === 0) {
      var w = wardrobe(), it = origItem(id.slice(2)), d = H() && H().data();
      if (!w || !it || !d) return false;
      try { return !!w.owned(d, it); } catch (e) { return false; }
    }
    return !!load().owned[id];
  }
  // 发放一件（调用方在 tx 里）：返回 'new' 或 'dup'
  function grant(id) {
    if (owned(id)) return 'dup';
    if (id.indexOf('o:') === 0) {
      var it = origItem(id.slice(2)), d = H().data();
      if (!it || !d) throw new Error('unknown item ' + id);
      if (it.kind === 'outfit') d.outfitOwned.push(it.id);
      else if (it.cost != null) d.owned.push(it.id);
      else d.cosmeticOwned.push(it.id);
    } else {
      load().owned[id] = true;
    }
    load().seen[id] = false;            // 新到手：小窝里带个“新”角标
    return 'new';
  }
  function chromaOwned(ch) {
    var c = find(CFG.chroma, ch); if (!c) return false;
    if (!owned('c:astral')) return false;
    return !c.stone || owned(c.stone);
  }

  // ---------------------------------------------------------------- 钱包
  function wallet() {
    var d = H() && H().data(), w = load().wish;
    return { sand: d ? Math.max(0, Math.floor(d.starSand || 0)) : 0, cookies: d ? Math.max(0, Math.floor(d.cookies || 0)) : 0, tickets: w.tickets, shards: w.shards };
  }

  // ---------------------------------------------------------------- 事务：两边一起成功或一起退回
  function tx(fn) {
    var h = H(), d = h && h.data();
    if (!d) return { ok: false, why: 'nodata' };
    if (h.session && h.session()) return { ok: false, why: 'busy' };
    var s0 = JSON.stringify(load());
    var d0 = { starSand: d.starSand, cookies: d.cookies, outfitOwned: d.outfitOwned.slice(), cosmeticOwned: d.cosmeticOwned.slice(), owned: d.owned.slice() };
    var out;
    function rollback() {
      st = JSON.parse(s0);
      d.starSand = d0.starSand; d.cookies = d0.cookies;
      d.outfitOwned = d0.outfitOwned; d.cosmeticOwned = d0.cosmeticOwned; d.owned = d0.owned;
    }
    try { out = fn(load(), d); } catch (e) { rollback(); try { console.warn('[nest] tx', e); } catch (x) {} return { ok: false, why: 'error' }; }
    if (out && out.ok === false) { rollback(); return out; }
    var touched = d.starSand !== d0.starSand || d.cookies !== d0.cookies || d.outfitOwned.length !== d0.outfitOwned.length ||
      d.cosmeticOwned.length !== d0.cosmeticOwned.length || d.owned.length !== d0.owned.length;
    if (touched && !h.commit()) { rollback(); h.commit(); return { ok: false, why: 'save' }; }
    if (!save()) { rollback(); if (touched) h.commit(); return { ok: false, why: 'save' }; }
    emit('tx');
    return out || { ok: true };
  }
  // 只改本机存档的小事（摆放、搭配、灯开关）
  function patch(fn) { fn(load()); var ok = save(); emit('patch'); return ok; }

  window.NaiwaNestStore = {
    key: KEY, load: load, save: save, info: info, owned: owned, grant: grant, chromaOwned: chromaOwned, wallet: wallet,
    tx: tx, patch: patch, origItem: origItem, inPool: inPool,
    on: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    emit: emit
  };
})();
