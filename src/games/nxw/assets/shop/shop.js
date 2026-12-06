/* 奶蛙小窝 · 小铺 shop 1.0（激励广告 + 内购）
 *
 * 结构：
 *   provider  —— 只管“播广告 / 拉起支付 / 恢复购买”：
 *                native  ：233 乐园平台桥 window.NaiwaNative（MetaH5Ad + H5MetaApi）
 *                none    ：没有可用渠道时，小铺入口不出现
 *   deliver() —— 唯一的发货函数：同一笔交易只发一次，走游戏原来的钱包上限与存档；保存失败则回滚、不确认交易。
 *
 * 本机记录：naiwa-shop-v1（今日广告次数、已买过的限购、月卡到期日、已处理的交易号）。
 */
(function () {
  'use strict';
  if (window.NaiwaShop) return;
  var CFG = window.NAIWA_SHOP_CONFIG || { provider: 'none', ads: {}, products: [] };
  var KEY = 'naiwa-shop-v1';
  var H = null, provider = null, ui = {}, busy = false, offer = null, offerTimer = 0;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function isWeb() { return !!window.__NAIWA_WEB_EDITION__; }
  function openWebPromo(scene, extra) { if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open(scene || 'general', extra); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function day() { return H ? H.day() : new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
  function addDays(d, n) { var t = Date.parse(d + 'T00:00:00Z') + n * 86400000; return new Date(t).toISOString().slice(0, 10); }
  function product(id) { for (var i = 0; i < CFG.products.length; i++) if (CFG.products[i].id === id) return CFG.products[i]; return null; }

  // ------------------------------------------------------------ local record
  var store = load();
  function blank() { return { v: 1, day: '', ads: { free: 0, double: 0, topup: 0 }, owned: {}, first: {}, monthly: null, tx: {}, txOrder: [], lastInter: 0, firstSeen: Date.now() }; }
  // 奶糖：本次购买实际到账多少（首次购买翻倍，之后加赠）
  function candyFor(p) {
    if (!p || !(p.candy > 0)) return 0;
    if (p.firstDouble && !store.first[p.id]) return p.candy * 2;
    return p.candy + (p.bonusCandy || 0);
  }
  function pets() { return window.NaiwaPets && typeof window.NaiwaPets.creditCandy === 'function' ? window.NaiwaPets : null; }
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!o || o.v !== 1) return blank();
      var b = blank();
      b.day = typeof o.day === 'string' ? o.day : '';
      b.ads.free = clamp(o.ads && o.ads.free | 0, 0, 99); b.ads.double = clamp(o.ads && o.ads.double | 0, 0, 99); b.ads.topup = clamp(o.ads && o.ads.topup | 0, 0, 99);
      b.owned = o.owned && typeof o.owned === 'object' ? o.owned : {};
      b.first = o.first && typeof o.first === 'object' ? o.first : {};
      b.monthly = o.monthly && /^\d{4}-\d{2}-\d{2}$/.test(o.monthly.until) ? { until: o.monthly.until, claimed: typeof o.monthly.claimed === 'string' ? o.monthly.claimed : '' } : null;
      b.tx = o.tx && typeof o.tx === 'object' ? o.tx : {};
      b.txOrder = Array.isArray(o.txOrder) ? o.txOrder.slice(-200) : [];
      b.lastInter = +o.lastInter || 0; b.firstSeen = +o.firstSeen || Date.now();
      return b;
    } catch (e) { return blank(); }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
  function rollDay() { var d = day(); if (store.day !== d) { store.day = d; store.ads.free = 0; store.ads.double = 0; store.ads.topup = 0; save(); } }
  function noAds() { return !!store.owned['naiwa.noads']; }
  function monthlyLeft() { if (!store.monthly) return 0; var d = day(); if (store.monthly.until < d) return 0; return Math.round((Date.parse(store.monthly.until) - Date.parse(d)) / 86400000) + 1; }

  // ------------------------------------------------------------ providers
  var pending = {}, seq = 0;
  function nativeCall(method, args) {
    return new Promise(function (resolve) {
      var id = 'r' + Date.now().toString(36) + (++seq);
      pending[id] = resolve;
      try { window.NaiwaNative[method].apply(window.NaiwaNative, args.concat([id])); }
      catch (e) { delete pending[id]; resolve({ ok: false, reason: 'bridge' }); }
      setTimeout(function () { if (pending[id]) { delete pending[id]; resolve({ ok: false, reason: 'timeout' }); } }, method === 'purchase' ? 600000 : 120000);
    });
  }
  var Native = {
    name: 'native',
    rewarded: function (placement) { return nativeCall('showRewardedAd', [placement]); },
    purchase: function (id) { return nativeCall('purchase', [id]); },
    restore: function () { return typeof window.NaiwaNative.restorePurchases === 'function' ? nativeCall('restorePurchases', []) : Promise.resolve({ ok: false, reason: 'unsupported' }); },
    finish: function (tx) { try { if (window.NaiwaNative.finishPurchase) window.NaiwaNative.finishPurchase(tx); } catch (e) {} },
    interstitial: function (placement) { try { if (window.NaiwaNative.showInterstitial) window.NaiwaNative.showInterstitial(placement); } catch (e) {} },
    prices: function () { return typeof window.NaiwaNative.getProducts === 'function' ? nativeCall('getProducts', [CFG.products.map(function (p) { return p.id; }).join(',')]) : Promise.resolve({ ok: false }); }
  };
  function chooseProvider() {
    if (CFG.provider === 'none') return null;
    if (window.NaiwaNative && typeof window.NaiwaNative.showRewardedAd === 'function') return Native;
    return null;
  }

  // ------------------------------------------------------------ delivery (single path)
  // 0.10.187：小铺自己没有、经济模块认识的商品（星钻、礼盒、特权卡、通行证、限时礼包）交给 NaiwaEconomy.deliver（同一交易号只发一次）
  function econ(id) { var E = window.NaiwaEconomy; return !product(id) && E && E.has(id) ? E : null; }
  function deliver(id, tx) {
    var EC = econ(id);
    if (EC) {
      if (!H || !H.data()) return { ok: false, reason: 'unknown' };
      var er = EC.deliver(id, tx);
      if (er.ok) provider && provider.finish(String(tx || ''));
      return er;
    }
    var p = product(id);
    if (!p || !H || !H.data()) return { ok: false, reason: 'unknown' };
    tx = String(tx || '');
    if (!tx) return { ok: false, reason: 'no-tx' };
    if (store.tx[tx] === 'done') { provider && provider.finish(tx); return { ok: true, duplicate: true }; }
    if (p.kind === 'once' && store.owned[id]) return { ok: false, reason: 'owned' };
    var candy = candyFor(p), P = pets();
    if (candy && !P) return { ok: false, reason: 'unknown' };          // 宠物模块没加载：不确认交易，下次启动再补发
    var SS = p.social ? window.NaiwaSocialStore : null;               // 0.10.183 名片礼包：社交模块没加载同样不确认交易
    if (p.social && !(SS && SS.creditPack)) return { ok: false, reason: 'unknown' };
    var GT = p.guildTicket ? window.NaiwaSocialStore : null;          // 创建公会直购凭证
    if (p.guildTicket && !(GT && GT.creditGuildTicket)) return { ok: false, reason: 'unknown' };
    var d = H.data(), before = { cookies: d.cookies, starSand: d.starSand }, snap = JSON.stringify(store), got = { cookies: 0, stars: 0, candy: 0, guildTicket: 0 };
    if (p.kind === 'entitlement') store.owned[id] = true;
    else {
      var g = window.NaiwaSand ? NaiwaSand.exempt(function () { return H.grant(p.cookies || 0, p.stars || 0); }) : H.grant(p.cookies || 0, p.stars || 0);   // 0.10.203 买的东西不限流
      got.cookies = g.cookies; got.stars = g.stars;
      if (p.kind === 'once') store.owned[id] = true;
      if (p.kind === 'monthly') {
        var today = day(), base = store.monthly && store.monthly.until >= today ? addDays(store.monthly.until, 1) : today;
        store.monthly = { until: addDays(base, (p.days || 30) - 1), claimed: store.monthly ? store.monthly.claimed : '' };
      }
    }
    // 奶糖记在宠物存档里，同一交易号只记一次
    var credited = false;
    if (candy) {
      var c = P.creditCandy(candy, 'shop:' + tx);
      if (!c.ok) { d.cookies = before.cookies; d.starSand = before.starSand; store = JSON.parse(snap); return { ok: false, reason: 'save' }; }
      credited = !c.duplicate;
      got.candy = candy;
      store.first[id] = 1;
    }
    // 名片 / 头衔 / 气泡记在 naiwa-social-v1，同一交易号只记一次；后面保存失败就撤回
    var socialed = false;
    if (SS) {
      var sc = SS.creditPack(p.social, 'shop:' + tx);
      if (!sc.ok) { d.cookies = before.cookies; d.starSand = before.starSand; store = JSON.parse(snap); if (credited) P.uncreditCandy('shop:' + tx); return { ok: false, reason: 'save' }; }
      socialed = !sc.duplicate;
      got.social = p.social.length;
    }
    // 创建公会凭证记在 naiwa-social-v1，同一交易号只记一次；后面保存失败就撤回
    var guildTicketed = false;
    if (GT) {
      var gc = GT.creditGuildTicket('shop:' + tx);
      if (!gc.ok) {
        d.cookies = before.cookies; d.starSand = before.starSand; store = JSON.parse(snap);
        if (credited) P.uncreditCandy('shop:' + tx);
        if (socialed) SS.uncreditPack('shop:' + tx);
        return { ok: false, reason: 'save' };
      }
      guildTicketed = !gc.duplicate;
      got.guildTicket = 1;
    }
    store.tx[tx] = 'done'; store.txOrder.push(tx);
    while (store.txOrder.length > 200) delete store.tx[store.txOrder.shift()];
    // 先保存游戏存档；失败就全部回滚，不确认交易（平台会在下次启动时重新下发）
    if (!H.commit() || !save()) {
      d.cookies = before.cookies; d.starSand = before.starSand;
      store = JSON.parse(snap); save(); H.commit();
      if (credited) P.uncreditCandy('shop:' + tx);
      if (socialed) SS.uncreditPack('shop:' + tx);
      if (guildTicketed) GT.uncreditGuildTicket('shop:' + tx);
      return { ok: false, reason: 'save' };
    }
    provider && provider.finish(tx);
    return { ok: true, got: got, product: p };
  }
  function gotText(got) {
    var bits = [];
    if (got.guildTicket) bits.push('创建公会凭证 +1');
    if (got.social) bits.push('名片、头衔、气泡已收进「好友 › 名片」');
    if (got.candy) bits.push('奶糖 +' + got.candy);
    if (got.stars) bits.push('星砂 +' + got.stars);
    if (got.cookies) bits.push('饼干 +' + got.cookies);
    return bits.join(' ');
  }
  function grantReward(cookies, stars) {
    var d = H.data(); if (!d) return null;
    var before = { cookies: d.cookies, starSand: d.starSand };
    var g = window.NaiwaSand ? NaiwaSand.exempt(function () { return H.grant(cookies, stars); }) : H.grant(cookies, stars);   // 0.10.203 看广告的补给自带每日次数，不再限流
    if (!H.commit()) { d.cookies = before.cookies; d.starSand = before.starSand; H.commit(); return null; }
    return g;
  }

  // ------------------------------------------------------------ actions
  function adReady() {
    if (noAds()) return true;
    return !!(window.Naiwa233Bridge && typeof window.Naiwa233Bridge.isAdSupported === 'function' && window.Naiwa233Bridge.isAdSupported());
  }
  async function watchAd(placement) {
    if (noAds()) return { ok: true, skipped: true };
    if (!provider || !adReady()) return { ok: false, reason: 'unsupported' };
    note('ad');
    var r = await provider.rewarded(placement);
    return r && r.ok === true ? { ok: true } : { ok: false, reason: (r && r.reason) || 'closed' };
  }
  async function claimFree() {
    if (isWeb() && !noAds()) { openWebPromo('ad'); return; }
    rollDay();
    var cfg = CFG.ads.free; if (!cfg || busy || !adReady()) return;
    if (store.ads.free >= cfg.perDay) { toast('今天的小广告奖励领完啦，明天再来～'); return; }
    busy = true; render();
    try {
      var r = await watchAd(cfg.placement);
      if (!r.ok) { if (r.reason !== 'web_233_only') toast(r.reason === 'closed' ? '看完整段才有奖励哦' : '广告暂时没准备好，稍后再试'); return; }
      rollDay();
      var g = grantReward(cfg.cookies, cfg.stars);
      if (!g) { toast('保存没成功，这次奖励没有发放'); return; }
      store.ads.free++; save();
      celebrate('饼干 +' + g.cookies + (g.stars ? ' · 星砂 +' + g.stars : ''));
    } finally { busy = false; render(); }
  }
  function claimMonthly() {
    var p = product('naiwa.monthly'); if (!p || busy) return;
    var left = monthlyLeft(), d = day();
    if (!left || store.monthly.claimed === d) return;
    var g = grantReward(p.dailyCookies || 0, p.dailyStars || 0);
    if (!g) { toast('保存没成功，稍后再领'); return; }
    store.monthly.claimed = d; save();
    celebrate('月卡今日：星砂 +' + g.stars + (g.cookies ? ' · 饼干 +' + g.cookies : ''));
    render();
  }
  function iapOn() { return CFG.iap !== false; }
  // 0.10.168：返回结果（小院补给卡要知道买没买成，成功后直接开工）
  async function buy(id) {
    var EC = econ(id), p = product(id) || (EC && EC.product(id));
    if (isWeb()) {
      openWebPromo(id === 'naiwa.guild.create' ? 'guild_create' : 'general');
      return { ok: false, reason: 'web_233_only', message: '' };
    }
    if (!p || busy || !provider || !iapOn()) return { ok: false, reason: 'unavailable' };
    if (p.retired) { toast('该商品已下架'); return { ok: false, reason: 'retired' }; }
    if (EC) {
      var cb = EC.canBuy ? EC.canBuy(id) : { ok: !EC.ownedOnce(id), why: 'owned' };
      if (!cb.ok) {
        toast(cb.why === 'locked' ? '请先解锁前一档特惠' : cb.why === 'inactive' ? '当前赛季未开放' : '已经拥有啦');
        return { ok: false, reason: cb.why || 'owned' };
      }
    } else if ((p.kind === 'once' || p.kind === 'entitlement') && store.owned[id]) { toast('已经拥有啦'); return { ok: false, reason: 'owned' }; }
    busy = true; render();
    try {
      var r = await provider.purchase(id);
      if (!r || !r.ok) {
        var failMsg = (r && r.message) || (r && r.reason === 'timeout' ? '支付没有完成，稍后可以点“恢复购买”' : r && r.reason === 'env_unsupported' ? '当前环境暂不支持购买，请在 233 乐园内打开' : '这次没有购买成功，没有扣费的话可以再试一次');
        if (r && r.reason !== 'cancel') toast(failMsg);
        return { ok: false, reason: (r && r.reason) || 'fail', message: (r && r.reason === 'cancel') ? '已取消支付' : failMsg };
      }
      var res = deliver(id, r.transactionId);
      if (EC) { if (!res.ok) toast(res.reason === 'save' ? '存档保存失败，稍后重启游戏会自动补发' : res.reason === 'owned' ? '已经拥有啦' : '这件商品暂时不能购买'); return res; }   // 开箱演出由 NaiwaMonetize 放
      if (res.ok && !res.duplicate) celebrate(p.kind === 'entitlement' ? p.title + '已生效' : '到账：' + gotText(res.got));
      else if (!res.ok) toast(res.reason === 'save' ? '存档保存失败，稍后重启游戏会自动补发' : '这件商品暂时不能购买');
      return res.ok ? { ok: true, got: res.got } : { ok: false, reason: res.reason, message: res.reason === 'save' ? '存档保存失败，请重试' : '这件商品暂时不能购买' };
    } finally { busy = false; render(); }
  }
  // 0.10.168 小院建设“只差一点点”：看一段广告。只负责广告和每天的次数，补什么、补多少由调用方发放
  async function topupAd() {
    if (isWeb() && !noAds()) { openWebPromo('ad'); return { ok: false, reason: 'web_233_only' }; }
    rollDay();
    var cfg = CFG.ads.topup; if (!cfg || busy || !provider || !adReady()) return { ok: false, reason: 'unavailable' };
    if (store.ads.topup >= cfg.perDay) return { ok: false, reason: 'limit' };
    busy = true; render();
    try {
      var r = await watchAd(cfg.placement);
      if (!r.ok) { if (r.reason !== 'web_233_only') toast(r.reason === 'closed' ? '看完整段才能补齐哦' : '广告暂时没准备好，稍后再试'); return { ok: false, reason: r.reason }; }
      rollDay(); store.ads.topup++; save();
      return { ok: true };
    } finally { busy = false; render(); }
  }
  function info() {
    rollDay();
    var c = CFG.ads.topup || {};
    return {
      provider: provider ? provider.name : 'none', iap: !isWeb() && !!provider && iapOn(), noAds: noAds(), adSupported: adReady(),
      topupLeft: provider && adReady() && c.perDay ? Math.max(0, c.perDay - store.ads.topup) : 0, small: c.small || null,
      products: isWeb() ? [] : CFG.products.filter(function (p) { return !p.retired; }).map(function (p) { return { id: p.id, title: p.title, price: p.price, cookies: p.cookies || 0, stars: p.stars || 0, kind: p.kind, group: p.group, owned: !!store.owned[p.id] }; })
    };
  }
  async function restore() {
    if (isWeb()) { openWebPromo('general'); return; }
    if (!provider || busy) return;
    busy = true; render();
    try {
      var r = await provider.restore();
      if (!r || !r.ok) { toast('暂时无法恢复购买'); return; }
      var n = 0;
      (r.purchases || []).forEach(function (row) { var res = deliver(row.productId, row.transactionId); if (res.ok && !res.duplicate) n++; });
      toast(n ? '已恢复 ' + n + ' 项购买' : '没有需要恢复的购买');
    } finally { busy = false; render(); }
  }

  // 小游戏结算后的“翻倍”提议
  function onResult(e) {
    try {
      if (!provider || !adReady()) return;
      var cfg = CFG.ads.double; if (!cfg) return;
      if (['runner', 'adventure', 'catch', 'bubble', 'jump'].indexOf(e.kind) < 0) return;
      var r = e.result || {}, amount = +(r.totalReward != null ? r.totalReward : r.reward != null ? r.reward : r.cookies) || 0;
      if (amount < (cfg.minReward || 5)) return;
      rollDay();
      if (store.ads.double >= cfg.perDay) return;
      offer = { amount: Math.min(cfg.max || 200, Math.floor(amount)), id: e.id, at: Date.now() };
      // 0.10.141：跑酷的翻倍不再弹在顶上，放进跑酷结算页里（NaiwaRunnerPlus 读 inlineOffer）
      if (e.kind === 'runner') offer.inline = true; else showOffer();
      offerChanged();
      store.pendingInter = true;
    } catch (x) {}
  }
  var offerFns = [];
  function offerChanged() { offerFns.slice().forEach(function (fn) { try { fn(); } catch (e) {} }); }
  async function takeOffer() {
    if (!offer || busy || offer.done) return { ok: false };
    if (isWeb() && !noAds()) { openWebPromo('ad'); return { ok: false, reason: 'web_233_only' }; }
    var o = offer;
    busy = true; renderOffer(); offerChanged();
    try {
      var r = await watchAd(CFG.ads.double.placement);
      if (!r.ok) { if (r.reason !== 'web_233_only') toast(r.reason === 'closed' ? '看完整段才能翻倍哦' : '广告暂时没准备好'); return { ok: false }; }
      if (offer !== o) return { ok: false };
      var g = grantReward(o.amount, 0);
      if (!g) { toast('保存没成功，这次没有翻倍'); return { ok: false }; }
      rollDay(); store.ads.double++; save();
      if (o.inline) { o.done = true; o.amount = g.cookies; } else hideOffer();
      celebrate('奖励翻倍：饼干 +' + g.cookies);
      return { ok: true, cookies: g.cookies };
    } finally { busy = false; renderOffer(); offerChanged(); }
  }

  // 插屏（默认关闭）
  var notes = { talk: 0 };
  function note(kind) { notes[kind] = (notes[kind] || 0) + 1; }
  function maybeInterstitial() {
    var c = CFG.ads.interstitial;
    if (!c || !c.enabled || !provider || noAds() || !store.pendingInter) return;
    var t = Date.now();
    store.pendingInter = false;
    if (t - store.firstSeen < (c.graceSec || 600) * 1000) return;
    if (t - store.lastInter < (c.minGapSec || 240) * 1000) return;
    store.lastInter = t; save();
    provider.interstitial(c.placement);
  }

  // ------------------------------------------------------------ overlay layer
  // 跑酷/冒险时游戏会隐藏 #app 里不认识的元素，所以浮层放在 body 上一个与 #app 同宽的固定层里
  function layer() {
    if (ui.layer && ui.layer.isConnected) return ui.layer;
    ui.layer = document.createElement('div');
    ui.layer.className = 'shop-layer';
    document.body.appendChild(ui.layer);
    return ui.layer;
  }

  // ------------------------------------------------------------ shop UI
  var COOKIE = '<svg class="shop-cookie" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#e7b46c" stroke="#b98245" stroke-width="1.4"/><circle cx="9" cy="9.5" r="1.3" fill="#7a4e2c"/><circle cx="14.5" cy="8.5" r="1.1" fill="#7a4e2c"/><circle cx="15" cy="14" r="1.4" fill="#7a4e2c"/><circle cx="9.5" cy="15" r="1" fill="#7a4e2c"/><circle cx="12" cy="12" r=".8" fill="#7a4e2c"/></svg>';
  function SAND(cls) { return '<img class="' + (cls || 'shop-sand') + '" src="./star-sand.svg" alt="" aria-hidden="true">'; }
  var ICON_BAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/></svg>';
  function CANDY(cls) { var P = pets(); return P ? '<img class="' + (cls || 'shop-candy') + '" src="' + P.img('candy.webp') + '" alt="" aria-hidden="true">' : ''; }
  function rewardLine(p) {
    var bits = [];
    if (p.candy && pets()) bits.push(CANDY() + '<b>' + candyFor(p) + '</b>');
    if (p.stars) bits.push(SAND() + '<b>' + p.stars + '</b>');
    if (p.cookies) bits.push(COOKIE + '<b>' + p.cookies + '</b>');
    return bits.join('<span class="shop-plus">+</span>');
  }
  function art(p) {
    if (p.group === 'candy') {
      var k = p.candy >= 1280 ? 3 : p.candy >= 300 ? 2 : 1, s2 = '';
      for (var j = 0; j < k; j++) s2 += CANDY('shop-art-candy s' + j);
      return '<div class="shop-art shop-art-' + k + '">' + s2 + '</div>';
    }
    var n = p.group === 'sand' ? (p.stars >= 3000 ? 3 : p.stars >= 1000 ? 2 : 1) : 1;
    if (p.group === 'sand') { var s = ''; for (var i = 0; i < n; i++) s += SAND('shop-art-sand s' + i); return '<div class="shop-art shop-art-' + n + '">' + s + '</div>'; }
    if (p.group === 'cookie') return '<div class="shop-art shop-art-1">' + COOKIE + '</div>';
    if (p.group === 'social') return '<div class="shop-art shop-art-social" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="11" r="2.4"/><path d="M5.5 16.5c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14 9.5h4.5M14 12.5h3"/><path d="M18.5 3.2l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z"/></svg></div>';
    if (p.kind === 'monthly') return '<div class="shop-art shop-art-cal" aria-hidden="true"><span>30</span><small>天</small></div>';
    if (p.kind === 'entitlement') return '<div class="shop-art shop-art-perk" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="3"/><path d="m10 9.5 4.5 2.5L10 14.5z"/><path d="M4 20 20 4"/></svg></div>';
    return '<div class="shop-art shop-art-gift" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C5 7.5 5.5 2 9 3.4L12 7Zm0 0c7 .5 6.5-5 3-3.6L12 7Z"/></svg></div>';
  }
  function buildUi() {
    var app = document.getElementById('app'), side = document.querySelector('.side-tools');
    if (!app || !side) return false;
    // 入口：右侧“心愿/更多”下面的小铺按钮
    var entry = document.createElement('button');
    entry.type = 'button'; entry.id = 'shopEntry'; entry.className = 'round-tool shop-entry';
    entry.setAttribute('aria-label', '打开奶蛙小铺');
    entry.innerHTML = ICON_BAG + '<span>小铺</span><i class="shop-dot" hidden></i>';
    side.appendChild(entry);
    entry.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(); });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { entry.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });

    var back = document.createElement('div');
    back.className = 'shop-backdrop'; back.hidden = true;
    back.innerHTML = '<section class="shop-sheet" role="dialog" aria-modal="true" aria-labelledby="shopTitle"><div class="shop-handle"></div>' +
      '<header class="shop-head"><div><small>NAIWA SHOP</small><h2 id="shopTitle">奶蛙小铺</h2></div><div class="shop-wallet"><span>' + COOKIE + '<b data-w="cookies">0</b></span><span>' + SAND() + '<b data-w="stars">0</b></span>' + (pets() ? '<span>' + CANDY() + '<b data-w="candy">0</b></span>' : '') + (window.NaiwaEconomy ? '<span data-w-wrap="dia">' + NaiwaEconomy.ico('dia', 20) + '<b data-w="dia">0</b></span>' : '') + '</div>' +
      '<button type="button" class="shop-close" aria-label="关闭小铺"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button></header>' +
      '<nav class="shop-tabs" role="tablist" aria-label="小铺分页" hidden></nav><div class="shop-body"></div></section>';
    app.appendChild(back);
    ui = { entry: entry, back: back, body: back.querySelector('.shop-body'), tabs: back.querySelector('.shop-tabs'), dot: entry.querySelector('.shop-dot'), tab: 'featured' };
    ui.tabs.addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (!b || b.dataset.tab === ui.tab) return; ui.tab = b.dataset.tab; ui.body.scrollTop = 0; render(); });
    back.addEventListener('click', function (e) {
      if (e.target === back || e.target.closest('.shop-close')) { close(); return; }
      var a = e.target.closest('[data-shop]'); if (!a || a.disabled) return;
      var act = a.dataset.shop;
      if (act === 'free') claimFree();
      else if (act === 'monthly') claimMonthly();
      else if (act === 'buy') buy(a.dataset.id);
      else if (act === 'restore') restore();
      else if (act === 'web-233') openWebPromo('general');
      else if (act === 'gacha' && window.NaiwaPetsUI) { close(); window.NaiwaPetsUI.open('gacha'); }
    });
    // 0.10.187：星钻 / 礼盒 / 特权卡 / 通行证的按钮（NaiwaMonetize 画的）
    back.addEventListener('click', function (e) {
      var m = e.target.closest('[data-mz]'); if (!m || m.disabled || !window.NaiwaMonetize) return;
      if (m.tagName === 'INPUT') { NaiwaMonetize.act(m.dataset.mz, m.dataset.id, m); return; }
      e.preventDefault(); NaiwaMonetize.act(m.dataset.mz, m.dataset.id, m);
    });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { back.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    document.addEventListener('keydown', function (e) { if (!back.hidden && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);

    // 翻倍提议卡片
    var card = document.createElement('div');
    card.className = 'shop-offer'; card.hidden = true; card.setAttribute('role', 'status');
    card.innerHTML = '<div class="shop-offer-art" aria-hidden="true">' + COOKIE + '<span>×2</span></div><div class="shop-offer-copy"><b></b><small></small></div><button type="button" class="shop-offer-go"></button><button type="button" class="shop-offer-x" aria-label="不用了"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button>';
    layer().appendChild(card);
    ui.offer = card;
    card.querySelector('.shop-offer-go').onclick = takeOffer;
    card.querySelector('.shop-offer-x').onclick = hideOffer;
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { card.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });

    var t = document.createElement('div'); t.className = 'shop-toast'; t.hidden = true; t.setAttribute('role', 'status');
    layer().appendChild(t); ui.toast = t;
    setInterval(sync, 700);
    sync();
    return true;
  }
  function sync() {
    if (!ui.entry || !H) return;
    var tab = H.currentTab(), mode = H.mode();
    ui.entry.hidden = !provider;
    if (provider) {
      rollDay();
      var freeLeft = (CFG.ads.free && adReady() && (!isWeb() || noAds())) ? CFG.ads.free.perDay - store.ads.free : 0;
      var monthlyReady = monthlyLeft() > 0 && store.monthly.claimed !== day();
      ui.dot.hidden = !(freeLeft > 0 || monthlyReady);
    }
    if (!ui.back.hidden) renderWallet();
    if (offer && Date.now() - offer.at > (offer.inline ? 600 : CFG.ads.double.offerSeconds || 25) * 1000 && !busy) hideOffer();
    if (store.pendingInter && tab === 'companion' && !mode) maybeInterstitial();
  }
  function renderWallet() {
    var d = H && H.data(); if (!d) return;
    ui.back.querySelector('[data-w="cookies"]').textContent = d.cookies;
    ui.back.querySelector('[data-w="stars"]').textContent = d.starSand;
    var c = ui.back.querySelector('[data-w="candy"]'), P = pets();
    if (c && P) c.textContent = P.candy();
    var dw = ui.back.querySelector('[data-w="dia"]');
    if (dw && window.NaiwaEconomy) {
      var diaVal = NaiwaEconomy.wallet().dia;
      dw.textContent = diaVal;
      var dwWrap = ui.back.querySelector('[data-w-wrap="dia"]');
      if (dwWrap) dwWrap.hidden = isWeb() && diaVal <= 0;
    }
  }
  function render() {
    if (!ui.body || ui.back.hidden) return;
    rollDay();
    renderWallet();
    var html = '', free = CFG.ads.free, today = day();
    // 0.10.188 分页：精选 / 星钻 / 特权 / 补给（网页版彻底隐藏充值分页，只保留免费领与赛季通行证）
    var paged = !isWeb() && iapOn() && window.NaiwaMonetize && NaiwaMonetize.shopDots, tab = paged ? ui.tab : '';
    renderTabs(paged);
    var webBanner = isWeb()
      ? '<div class="nw-shop-web-banner"><div><b>看广告与更多福利在 233 乐园开放</b><small>网页版部分玩法暂未开放，请在 233 乐园搜索「233奶蛙小窝」</small></div><button type="button" data-shop="web-233">前往 233</button></div>'
      : '';
    var freeHtml = '';
    // 免费领（严格前置 233 广告支持性校验：未持有免广告卡且广告不支持时不展示可点击广告入口；网页版显示 233 乐园开放引导）
    var mp = product('naiwa.monthly'), ml = monthlyLeft();
    var showFreeAd = !!(free && adReady());
    if (showFreeAd || (mp && ml)) {
      html += '<h3 class="shop-h" data-group="free">每天免费领</h3><div class="shop-list">';
      if (showFreeAd) {
        var left = free.perDay - store.ads.free;
        var webAdOnly = isWeb() && !noAds();
        html += '<div class="shop-row"><div class="shop-art shop-art-ad" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/></svg></div><div class="shop-copy"><b>' + (noAds() ? '每日小礼物' : '看个小广告') + '</b><small>' + rewardLine(free) + '<span class="shop-count">' + (webAdOnly ? '在 233 乐园开放' : ('今天还剩 ' + Math.max(0, left) + ' 次')) + '</span></small></div>' +
          '<button type="button" class="shop-btn' + ((webAdOnly || left > 0) ? ' primary' : '') + '" data-shop="free"' + ((webAdOnly || (left > 0 && !busy)) ? '' : ' disabled') + '>' + (webAdOnly ? '233乐园开放' : left <= 0 ? '明天再来' : noAds() ? '直接领取' : '看广告') + '</button></div>';
      }
      if (mp && ml) {
        var claimed = store.monthly.claimed === today;
        html += '<div class="shop-row"><div class="shop-art shop-art-cal" aria-hidden="true"><span>' + ml + '</span><small>天</small></div><div class="shop-copy"><b>月卡今日奖励</b><small>' + rewardLine({ stars: mp.dailyStars, cookies: mp.dailyCookies }) + '<span class="shop-count">还剩 ' + ml + ' 天</span></small></div>' +
          '<button type="button" class="shop-btn' + (claimed ? '' : ' primary') + '" data-shop="monthly"' + (claimed || busy ? ' disabled' : '') + '>' + (claimed ? '今日已领' : '领取') + '</button></div>';
      }
      html += '</div>';
    }
    freeHtml = html; html = '';
    if (isWeb()) {
      var webExtra = window.NaiwaMonetize && NaiwaMonetize.webShopHtml ? NaiwaMonetize.webShopHtml() : '';
      html = webBanner + freeHtml + webExtra +
        '<footer class="shop-foot"><button type="button" class="shop-link" data-shop="web-233">前往 233 乐园（搜索 233奶蛙小窝）</button><p>网页版看广告福利、星月典藏奖池与创建公会均在 233 乐园开放，请在 233 乐园搜索「233奶蛙小窝」体验完整版。</p></footer>';
      ui.body.innerHTML = html; ui.body.dataset.tab = 'web';
      return;
    }
    if (paged && tab !== 'supply') {
      // 精选 = 每日特惠 + 限时礼包 + 每天免费领 + 珍藏礼盒；星钻；特权 = 特权卡 + 通行证
      if (tab === 'featured') { var fm = NaiwaMonetize.shopHtml('featured'), cut = fm.indexOf('<h3 class="shop-h" data-group="packs"'); html = webBanner + (cut >= 0 ? fm.slice(0, cut) + freeHtml + fm.slice(cut) : fm + freeHtml); }
      else html = webBanner + NaiwaMonetize.shopHtml(tab);
      html += '<footer class="shop-foot">' + (isWeb() ? '<button type="button" class="shop-link" data-shop="web-233">前往 233 乐园（搜索 233奶蛙小窝）</button>' : '<button type="button" class="shop-link" data-shop="restore"' + (busy ? ' disabled' : '') + '>恢复购买</button>') + '<p>' + esc(isWeb() ? '网页版看广告与充值均在 233 乐园开放，请在 233 乐园搜索「233奶蛙小窝」体验完整版。' : (CFG.notice || '')) + '</p></footer>';
      ui.body.innerHTML = html; ui.body.dataset.tab = tab;
      return;
    }
    html = webBanner + (paged ? '' : freeHtml);
    // 礼包（内购关闭时整段不显示）
    var groups = iapOn() ? [['pack', '超值礼包'], ['candy', '奶糖 · 宠物扭蛋专用'], ['social', '名片与气泡'], ['sand', '星砂补给'], ['cookie', '饼干'], ['perk', '特权']] : [];
    groups.forEach(function (g) {
      var list = CFG.products.filter(function (p) { return !p.retired && !p.hiddenInShop && p.group === g[0] && (!p.candy || pets()) && (!p.social || window.NaiwaSocialStore); });
      if (!list.length) return;
      var tiles = g[0] === 'sand' || g[0] === 'candy';
      html += '<h3 class="shop-h" data-group="' + g[0] + '">' + g[1] + (g[0] === 'candy' && window.NaiwaPetsUI ? '<button type="button" class="shop-link shop-h-go" data-shop="gacha">去扭蛋 ›</button>' : '') + '</h3><div class="shop-' + (tiles ? 'grid' : 'list') + '">';
      list.forEach(function (p) {
        var owned = (p.kind === 'once' || p.kind === 'entitlement') && store.owned[p.id];
        var label = owned ? '已拥有' : isWeb() ? '233开放' : (p.kind === 'monthly' && ml ? '续 ' + p.price : p.price);
        var priceTag = isWeb() ? ('233开放 · ' + p.price) : p.price;
        if (g[0] === 'candy') {
          var first = p.firstDouble && !store.first[p.id];
          var badge = first ? '首充双倍' : p.bonusCandy ? '多送 ' + p.bonusCandy : '';
          html += '<button type="button" class="shop-tile shop-tile-candy' + (first ? ' first' : '') + '" data-shop="buy" data-id="' + esc(p.id) + '"' + (busy ? ' disabled' : '') + '>' + (badge ? '<span class="shop-badge">' + esc(badge) + '</span>' : '') + art(p) + '<b>' + esc(p.title) + '</b><small>' + CANDY() + candyFor(p) + '</small><span class="shop-price">' + esc(priceTag) + '</span></button>';
        } else if (g[0] === 'sand') {
          html += '<button type="button" class="shop-tile" data-shop="buy" data-id="' + esc(p.id) + '"' + (busy ? ' disabled' : '') + '>' + (p.bonus ? '<span class="shop-badge">' + esc(p.bonus) + '</span>' : '') + art(p) + '<b>' + esc(p.title) + '</b><small>' + SAND() + p.stars + '</small><span class="shop-price">' + esc(priceTag) + '</span></button>';
        } else {
          html += '<div class="shop-row' + (g[0] === 'pack' ? ' shop-row-hot' : '') + '">' + art(p) + '<div class="shop-copy"><b>' + esc(p.title) + (p.badge ? '<em>' + esc(p.badge) + '</em>' : '') + '</b><small>' + (p.note ? esc(p.note) : rewardLine(p)) + '</small></div>' +
            '<button type="button" class="shop-btn' + (owned ? '' : ' buy') + '" data-shop="buy" data-id="' + esc(p.id) + '"' + (owned || busy ? ' disabled' : '') + '>' + esc(label) + '</button></div>';
        }
      });
      html += '</div>';
    });
    if (iapOn()) html += '<footer class="shop-foot">' + (isWeb() ? '<button type="button" class="shop-link" data-shop="web-233">前往 233 乐园（搜索 233奶蛙小窝）</button>' : '<button type="button" class="shop-link" data-shop="restore"' + (busy ? ' disabled' : '') + '>恢复购买</button>') + '<p>' + esc(isWeb() ? '网页版看广告与充值均在 233 乐园开放，请在 233 乐园搜索「233奶蛙小窝」体验完整版。' : (CFG.notice || '')) + '</p></footer>';
    else html += '<footer class="shop-foot"><p>广告由平台播放，看完整段才会发放奖励。</p></footer>';
    ui.body.innerHTML = html; ui.body.dataset.tab = tab || 'all';
  }
  // 0.10.188 页签
  var TABS = [['featured', '精选', '<path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.4l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>'], ['dia', '星钻', '<path d="M6 4h12l3.5 5L12 20.5 2.5 9z"/><path d="M2.5 9h19M9 4l3 16.5L15 4"/>'], ['vip', '特权', '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'], ['supply', '补给', '<path d="M4 8h16v12H4z"/><path d="M2.5 4.5h19V8h-19zM12 4.5V20"/>']];
  var TAB_OF = { free: 'featured', packs: 'featured', daily: 'featured', deal: 'featured', piggy: 'featured', dia: 'dia', cards: 'vip', pass: 'vip', fund: 'vip', vip: 'vip', pack: 'supply', candy: 'supply', social: 'supply', sand: 'supply', cookie: 'supply', perk: 'supply' };
  function renderTabs(paged) {
    if (!ui.tabs) return;
    ui.tabs.hidden = !paged; if (!paged) return;
    var dots = NaiwaMonetize.shopDots(), freeLeft = (CFG.ads.free && adReady() && (!isWeb() || noAds())) ? CFG.ads.free.perDay - store.ads.free : 0;
    if (freeLeft > 0 || monthlyLeft() > 0 && store.monthly.claimed !== day()) dots.featured = true;
    ui.tabs.innerHTML = TABS.map(function (t) { var on = t[0] === ui.tab; return '<button type="button" role="tab" data-tab="' + t[0] + '" aria-selected="' + on + '"' + (on ? ' class="on"' : '') + '><svg viewBox="0 0 24 24" aria-hidden="true">' + t[2] + '</svg><span>' + t[1] + '</span>' + (dots[t[0]] && !on ? '<i class="shop-tab-dot"></i>' : '') + '</button>'; }).join('');
  }
  function open(section) {
    if (!provider || !ui.back) return;
    ui.back.hidden = false;
    ui.tab = (section && TAB_OF[section]) || (section ? ui.tab : 'featured');
    ui.body.scrollTop = 0;
    render();
    var c = ui.back.querySelector('.shop-close'); if (c) c.focus({ preventScroll: true });
    if (section) {
      var h = ui.body.querySelector('[data-group="' + section + '"]');
      // 手绘主题里钱包浮在列表顶上（约 40px），标题要停在它下面
      if (h) { ui.body.scrollTop = 0; ui.body.scrollTop = Math.max(0, h.offsetTop - ui.body.offsetTop - 44); }
    }
  }
  function close() { ui.back.hidden = true; ui.entry && ui.entry.focus({ preventScroll: true }); }
  function showOffer() {
    if (!ui.offer || !offer) return;
    clearTimeout(offerTimer);
    ui.offer.hidden = false;
    ui.offer.classList.remove('on'); void ui.offer.offsetWidth; ui.offer.classList.add('on');
    renderOffer();
  }
  function renderOffer() {
    if (!ui.offer || !offer) return;
    ui.offer.querySelector('.shop-offer-copy b').textContent = '本局饼干再得 +' + offer.amount;
    ui.offer.querySelector('.shop-offer-copy small').textContent = noAds() ? '免广告卡：直接领取' : isWeb() ? '看广告翻倍 · 在 233 乐园开放' : '看一段小广告就翻倍';
    var go = ui.offer.querySelector('.shop-offer-go');
    go.textContent = busy ? '请稍候…' : noAds() ? '领取' : isWeb() ? '去 233' : '翻倍';
    go.disabled = busy;
  }
  function hideOffer() { var had = !!offer; offer = null; if (ui.offer) { ui.offer.classList.remove('on'); ui.offer.hidden = true; } if (had) offerChanged(); }
  var toastTimer = 0;
  function toast(text) {
    if (!ui.toast) return;
    ui.toast.textContent = text; ui.toast.hidden = false;
    ui.toast.classList.remove('on'); void ui.toast.offsetWidth; ui.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { ui.toast.classList.remove('on'); setTimeout(function () { ui.toast.hidden = true; }, 220); }, 2600);
  }
  function celebrate(text) {
    toast(text);
    try { if (H) H.vibrate(20); } catch (e) {}
    try { var a = H && H.audio(); if (a) [784, 988, 1319].forEach(function (f, i) { var o = a.ctx.createOscillator(), g = a.ctx.createGain(), t = a.ctx.currentTime + i * 0.07; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.connect(g); g.connect(a.out); o.start(t); o.stop(t + 0.4); }); } catch (e) {}
    if (ui.entry) { ui.entry.classList.remove('shop-pop'); void ui.entry.offsetWidth; ui.entry.classList.add('shop-pop'); }
  }

  // ------------------------------------------------------------ install
  window.NaiwaShop = {
    version: '1.0.0',
    // 原生壳回调：NaiwaShop.onNative(requestId, json字符串或对象)
    onNative: function (id, payload) {
      var fn = pending[id]; if (!fn) return;
      delete pending[id];
      var r = payload; try { if (typeof payload === 'string') r = JSON.parse(payload); } catch (e) { r = { ok: false, reason: 'parse' }; }
      fn(r || { ok: false });
    },
    // 原生壳在启动或支付延迟完成时主动通知的已付款订单（未确认的会在这里补发）
    onPurchaseUpdate: function (payload) {
      var rows = payload; try { if (typeof payload === 'string') rows = JSON.parse(payload); } catch (e) { return; }
      if (!Array.isArray(rows)) rows = [rows];
      H && rows.forEach(function (row) { if (row && row.productId && row.transactionId) { var res = deliver(row.productId, row.transactionId); if (res.ok && !res.duplicate) celebrate('已补发：' + res.product.title); } });
      render();
    },
    open: function (section) { open(section); },
    buy: function (id) { return buy(id); }, topup: function () { return topupAd(); }, info: info,
    // 0.10.205 首领战免费复活：看一段激励广告（严格前置平台支持校验）
    ad: function (placement) { return watchAd(placement || 'revive'); }, canAd: function () { return isWeb() ? noAds() : adReady(); },
    refresh: function () { render(); },
    note: note,
    // 跑酷结算页里的“看广告翻倍”（0.10.141）
    inlineOffer: function () { return offer && offer.inline ? { amount: offer.amount, done: !!offer.done, busy: busy, noAds: noAds() } : null; },
    takeOffer: function () { return offer && offer.inline ? takeOffer() : Promise.resolve({ ok: false }); },
    onOfferChange: function (fn) { offerFns.push(fn); },
    provider: function () { return provider ? provider.name : 'none'; },
    debug: null
  };
  function boot() {
    if (!window.NaiwaHost) return;
    window.NaiwaHost.when(function (host) {
      H = host;
      provider = chooseProvider();
      rollDay();
      if (!buildUi()) return;
      host.on('complete', onResult);
      host.on('tab', function () { if (!ui.back.hidden) close(); sync(); });
      if (provider === Native) Native.prices().then(function (r) {
        if (r && r.ok && Array.isArray(r.products)) r.products.forEach(function (row) { var p = product(row.productId); if (p && row.price) p.price = String(row.price).slice(0, 16); });
      });
    });
  }
  boot();
})();
