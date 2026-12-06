/* 奶蛙奶桶屋 · 网页版（2026-11-28）
   内容由小程序 js/modules/toilet-chest.js 原样生成，外面包了一层网页用的小画布界面（代替小程序的 canvas-ui）。
   界面：全屏固定画布，宽屏时居中成手机比例；按钮点击 / 滑动 / 提示条的逻辑照 canvas-ui。 */
(function () {
'use strict';
var ui = (function () {
  var G = window, view = null, cv = null, ctx = null, raf = 0, buttons = [], toastSt = null, touch = null;
  var W = 390, H = 780, DPR = 1, ox = 0;
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function fillRoundRect(c, x, y, w, h, r, fill, stroke, lw) {
    rr(c, x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.lineWidth = lw == null ? 2 : lw; c.strokeStyle = stroke; c.stroke(); }
  }
  function drawText(c, text, x, y, o) {
    o = o || {};
    var size = o.size || 14;
    c.font = (o.weight || (o.bold ? 'bold' : '')) + ' ' + size + 'px sans-serif';
    c.fillStyle = o.color || '#2b3a57'; c.textAlign = o.align || 'left'; c.textBaseline = o.baseline || 'middle';
    var s = String(text == null ? '' : text);
    if (o.maxW > 0) c.fillText(s, x, y, o.maxW); else c.fillText(s, x, y);
  }
  function wrapLines(c, text, maxW, size, font) {
    c.font = (font ? font + ' ' : '') + (size || 14) + 'px sans-serif';
    var lines = [];
    String(text || '').split('\n').forEach(function (para) {
      var line = '';
      for (var i = 0; i < para.length; i++) { var ch = para[i]; if (c.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch; }
      lines.push(line);
    });
    return lines;
  }
  function size() {
    var iw = Math.max(1, window.innerWidth), ih = Math.max(1, window.innerHeight);
    H = ih; W = Math.min(iw, Math.max(360, Math.round(ih * 0.62)));
    ox = Math.round((iw - W) / 2);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(iw * DPR); cv.height = Math.round(ih * DPR);
  }
  function inBtn(b, x, y) { return b.onClick && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
  function ptr(kind, e) {
    if (!view) return;
    var x = e.clientX - ox, y = e.clientY;
    if (kind === 'start') {
      if (touch) return;
      touch = { id: e.pointerId, sx: x, sy: y, moved: false };
      var hit = buttons.some(function (b) { return inBtn(b, x, y); });
      if (!hit && typeof view.onPointer === 'function') { touch.ptr = true; view.onPointer('start', x, y); }
      return;
    }
    if (!touch || e.pointerId !== touch.id) return;
    if (touch.ptr) { if (kind !== 'move') touch = null; view.onPointer(kind, x, y); return; }
    if (kind === 'move') { if (Math.abs(y - touch.sy) > 8 || Math.abs(x - touch.sx) > 8) touch.moved = true; return; }
    var moved = touch.moved; touch = null;
    if (kind === 'end' && !moved) {
      for (var i = buttons.length - 1; i >= 0; i--) { if (inBtn(buttons[i], x, y)) { try { buttons[i].onClick(); } catch (er) { console.error(er); } break; } }
    }
    api.invalidate();
  }
  function ensure() {
    if (cv) return;
    cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:100012;touch-action:none;display:none;background:#1d2740;-webkit-tap-highlight-color:transparent;user-select:none';
    document.body.appendChild(cv);
    ctx = cv.getContext('2d');
    cv.addEventListener('pointerdown', function (e) { try { cv.setPointerCapture(e.pointerId); } catch (x) {} ptr('start', e); });
    cv.addEventListener('pointermove', function (e) { ptr('move', e); });
    cv.addEventListener('pointerup', function (e) { ptr('end', e); });
    cv.addEventListener('pointercancel', function (e) { ptr('cancel', e); });
    ['pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu'].forEach(function (ev) {
      cv.addEventListener(ev, function (e) { e.stopPropagation(); if (ev === 'contextmenu' || ev === 'touchmove') e.preventDefault(); }, { passive: false });
    });
    window.addEventListener('resize', function () { if (view) { size(); api.invalidate(); } });
    window.addEventListener('keydown', function (e) { if (!view) return; e.stopImmediatePropagation(); if (e.key === 'Escape') { try { G.__nwBoxUI.close(); } catch (x) {} } }, true);
    window.addEventListener('keyup', function (e) { if (view) e.stopImmediatePropagation(); }, true);
  }
  function draw() {
    raf = 0;
    if (!view || !ctx) return;
    buttons = [];
    ctx.save();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.translate(ox, 0);
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
    var r = {
      ctx: ctx, x: 0, y: 0, viewY: 0, w: W, h: H, scrollY: 0, maxScrollY: 0,
      addBtn: function (bx, by, bw, bh, onClick) { buttons.push({ x: bx, y: by, w: bw, h: bh, onClick: onClick }); },
      fillRoundRect: function (x, y, w, h, rad, f, s, lw) { fillRoundRect(ctx, x, y, w, h, rad, f, s, lw); },
      drawText: function (t, x, y, o) { drawText(ctx, t, x, y, o); },
      wrapLines: function (t, mw, sz, font) { return wrapLines(ctx, t, mw, sz, font); },
    };
    try { view.render(r); } catch (er) { console.error('naitong render', er); }
    if (toastSt) {
      if (Date.now() > toastSt.until) toastSt = null;
      else {
        ctx.font = 'bold 15px sans-serif';
        var tw = Math.min(W - 40, ctx.measureText(toastSt.text).width + 36), tx = (W - tw) / 2, ty = H * 0.78;
        fillRoundRect(ctx, tx, ty, tw, 40, 20, 'rgba(30,38,58,0.88)');
        drawText(ctx, toastSt.text, W / 2, ty + 21, { size: 15, bold: true, color: '#ffffff', align: 'center', maxW: W - 56 });
        setTimeout(function () { api.invalidate(); }, Math.max(16, toastSt.until - Date.now() + 5));
      }
    }
    ctx.restore();
  }
  var api = {
    invalidate: function () { if (view && !raf) raf = requestAnimationFrame(draw); },
    open: function (v) { ensure(); view = v; touch = null; size(); cv.style.display = 'block'; api.invalidate(); },
    close: function () { view = null; touch = null; toastSt = null; if (cv) cv.style.display = 'none'; },
    isOpen: function (id) { return !!(view && view.id === id); },
    toast: function (text, ms) { toastSt = { text: String(text || ''), until: Date.now() + (ms || 2200) }; api.invalidate(); },
  };
  return api;
})();

// 网页衣柜（outfits.v4.js）没有 byId / icon / abs / rarUi：奶桶屋奖池和领奖弹窗要用，这里补上（只补缺的，不改原有的）
(function () {
  var G = window, cat = null, loading = false, imgs = {};
  var RAR = { green: { bd: '#2f9e44', st: '#e2f6e5', nm: '绿色' }, blue: { bd: '#2f80ed', st: '#e3efff', nm: '蓝色' }, purple: { bd: '#8a5cf6', st: '#efe7ff', nm: '紫色' }, red: { bd: '#e53935', st: '#ffe6e4', nm: '红色' } };
  function load() {
    if (cat || loading) return; loading = true;
    fetch('/mp/api/chars').then(function (r) { return r.json(); }).then(function (d) {
      cat = { list: Array.isArray(d && d.outfits) ? d.outfits : [], style: (d && d.rarityStyle) || {} }; loading = false; ui.invalidate();
    }, function () { loading = false; });
  }
  function poly() {
    var O = G.__nwOutfits; if (!O) return;
    if (!O.byId) O.byId = function (id) { load(); return cat ? cat.list.find(function (o) { return o && o.id === id; }) || null : null; };
    if (!O.all) O.all = function () { load(); return cat ? cat.list : []; };
    if (!O.abs) O.abs = function (u) { return u || ''; };
    if (!O.icon) O.icon = function (u) {
      if (!u) return null; var e = imgs[u];
      if (!e) { var im = new Image(); e = imgs[u] = { im: im, ok: false }; im.onload = function () { e.ok = true; ui.invalidate(); }; im.src = u; }
      return e.ok ? e.im : null;
    };
    if (!O.rarUi) O.rarUi = function (k) { var b = RAR[k]; if (!b) return null; var v = cat && cat.style && cat.style[k]; return v ? { bd: v.color || b.bd, st: v.bg || b.st, nm: v.name || b.nm } : b; };
    load();
  }
  try { poly(); } catch (e) {}
  setTimeout(function () { try { poly(); } catch (e) {} }, 2000);
})();

/* 奶蛙马桶宝箱屋（手机竖屏游戏原生 Canvas UI）
   - 浅蓝色背景 + 游戏原生返回按钮 / 金币栏 / 奶油色底板
   - 3 级宝箱：木头（10 分钟）、银子（30 分钟）、奶蛙金（1 小时），不同种类支持同时倒计时解锁
   - 拥有为亮色、多个右下角显示 ×N、未拥有为柔和浅灰色
   - 开箱播放「左脚侧倾悬空跳 → 右脚侧倾悬空跳 → 回正开盖」动画并真实发放游戏金币 */
// （网页版：ui 用上面那层）

const G = typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
const wx = G.__nwWx || G.wx;
const NAVY = '#2b3a57';
const PI = Math.PI;
const STORAGE_KEY = 'naiwaToiletChestV1';
const IMG_DIR = 'images/toilet-chest/';
const COIN_SRC = 'subpackages/game-assets/ui-assets/coin-icon.png';

const CHESTS = [
  { id: 'wood',   name: '木头奶桶', rarity: '普通', rCol: '#9a7350', dur: 10 * 60, label: '10分钟', coins: [80, 120],  rar: { red: 5, purple: 6, green: 10.5, blue: 9 },  draws: 3 },
  { id: 'silver', name: '银子奶桶', rarity: '稀有', rCol: '#4a8fd6', dur: 30 * 60, label: '30分钟', coins: [240, 360], rar: { red: 10, purple: 10, green: 17.5, blue: 15 }, draws: 5 },
  { id: 'gold',   name: '奶蛙金桶', rarity: '传说', rCol: '#f08c00', dur: 60 * 60, label: '1小时',  coins: [600, 900], rar: { red: 15, purple: 20, green: 35, blue: 30 }, draws: 8 },
];

// 每格按衣服等级颜色抽（2026-11-28 用户定）：金桶 紫20% 绿35% 蓝30%，银桶 ×0.5，木桶 ×0.3，剩下出金币。
// 红色现在没有衣服，不参与。颜色里的衣服取后台衣服列表（上架、非活动送的），列表还没拿到时用下面两组顶上（紫 / 绿）。
const EXTRA_SUITS = [
  { id: 'suit_full_dino',  name: '毛绒绿恐龙睡衣', price: 3444 },
  { id: 'suit_body_roach', name: '蟑螂套装',       price: 2944 },
];
const EXTRA_SERIES = [
  { id: 'inner_laoda_pink',   name: '牢大粉双马尾短袖', price: 1000 },
  { id: 'inner_laoda_purple', name: '牢大紫发短袖',     price: 1000 },
  { id: 'inner_laoda_fox',    name: '牢大狐耳短袖',     price: 1000 },
  { id: 'inner_laoda_ice',    name: '牢大冰蓝短袖',     price: 1000 },
  { id: 'inner_icedblacktea', name: '冰红茶短袖',       price: 1000 },
  { id: 'pants_icedblacktea', name: '冰红茶短裤',       price: 944 },
  { id: 'inner_cooltea',      name: '劲凉冰红茶短袖',   price: 1000 },
  { id: 'pants_cooltea',      name: '劲凉冰红茶短裤',   price: 944 },
  { id: 'inner_icedgreentea', name: '冰绿茶短袖',       price: 1000 },
  { id: 'pants_icedgreentea', name: '冰绿茶短裤',       price: 944 },
  { id: 'inner_jasminegreen', name: '茉莉清茶短袖',     price: 1000 },
  { id: 'pants_jasminegreen', name: '茉莉清茶短裤',     price: 944 },
  { id: 'inner_jasminefruit', name: '茉莉果茶短袖',     price: 1000 },
  { id: 'pants_jasminefruit', name: '茉莉果茶短裤',     price: 944 },
  { id: 'inner_jasminehoney', name: '茉莉蜜茶短袖',     price: 1000 },
  { id: 'pants_jasminehoney', name: '茉莉蜜茶短裤',     price: 944 },
];

const RAR_KEYS = ['red', 'purple', 'green', 'blue'];
function outfitCatalog() {
  try { const C = G.__nwCharsCfg; const l = C && C.outfits && C.outfits(); if (Array.isArray(l) && l.length) return l; } catch (e) {}
  try { const O = G.__nwOutfits; const l = O && O.all && O.all(); if (Array.isArray(l) && l.length) return l; } catch (e) {}
  return [];
}
function rarPool(k) {
  const cat = outfitCatalog();
  if (cat.length) {
    return cat.filter((o) => o && o.id && o.rarity === k && !o.off && !o.gift && (!o.for || o.for === 'classic'))
      .map((o) => ({ id: o.id, name: o.name || o.id, price: Math.floor(Number(o.price)) || 1000 }));
  }
  return k === 'purple' ? EXTRA_SUITS : k === 'green' ? EXTRA_SERIES : [];
}
function liveOutfitMeta(it) {
  try {
    const o = G.__nwOutfits && G.__nwOutfits.byId && G.__nwOutfits.byId(it.id);
    if (o) return { id: it.id, name: o.name || it.name, price: Number(o.price) > 0 ? Math.floor(Number(o.price)) : it.price };
  } catch (e) {}
  return { id: it.id, name: it.name, price: it.price };
}
function isOutfitOwned(id) {
  try {
    const st = G.__nwOutfits && G.__nwOutfits.state && G.__nwOutfits.state();
    if (st && st.mine && st.mine.owned && st.mine.owned[id]) return true;
  } catch (e) {}
  return false;
}
function mergedDropsFor(cur) {
  const base = Array.isArray(cur.drops) && cur.drops.length
    ? cur.drops.slice()
    : [{ kind: 'coin', name: '金币', min: cur.coins[0], max: cur.coins[1], chance: 100 }];
  const seen = {};
  base.forEach((d) => { if (d && d.kind === 'outfit' && d.id) seen[d.id] = 1; });
  RAR_KEYS.forEach((k) => {
    const pct = (cur.rar && cur.rar[k]) || 0;
    const pool = rarPool(k);
    if (!pct || !pool.length) return;
    const each = Math.round((pct / pool.length) * 100) / 100;
    pool.forEach((it) => {
      if (seen[it.id]) return;
      const m = liveOutfitMeta(it);
      base.push({ kind: 'outfit', id: m.id, name: m.name, chance: each });
      seen[it.id] = 1;
    });
  });
  return base;
}
function rollExtraOutfits(cfg, existingItems) {
  const extraItems = [];
  let extraCoins = 0;
  const grantedIds = [];
  const ownedNow = {};
  (existingItems || []).forEach((it) => { if (it && it.key === 'outfit' && it.id) ownedNow[it.id] = true; });

  const targetDraws = Math.max(1, cfg.draws || 3);
  const need = Math.max(0, targetDraws - (existingItems ? existingItems.length : 0));
  const [cLo, cHi] = cfg.coins || [80, 120];

  for (let i = 0; i < need; i++) {
    const r = Math.random() * 100;
    let raw = null, acc = 0;
    for (const k of RAR_KEYS) {
      acc += (cfg.rar && cfg.rar[k]) || 0;
      if (r < acc) { const pool = rarPool(k); if (pool.length) raw = pool[Math.floor(Math.random() * pool.length)]; break; }
    }
    if (raw) {
      const meta = liveOutfitMeta(raw);
      if (ownedNow[meta.id] || isOutfitOwned(meta.id)) {
        extraCoins += meta.price;
        extraItems.push({ key: 'coin', name: '已有折算(' + meta.name + ')', count: meta.price });
      } else {
        ownedNow[meta.id] = true;
        grantedIds.push(meta.id);
        extraItems.push({ key: 'outfit', id: meta.id, name: meta.name, count: 1 });
      }
    } else {
      const gain = cLo + Math.floor(Math.random() * (cHi - cLo + 1));
      extraCoins += gain;
      extraItems.push({ key: 'coin', name: '金币', count: gain });
    }
  }
  return { extraItems, extraCoins, grantedIds };
}

// ---------- 图片缓存 ----------
const imgs = {};
function loadImg(key, src) {
  let e = imgs[key];
  if (!e) {
    const ImgCtor = G.__nwImage || G.Image;
    const im = ImgCtor ? new ImgCtor() : (wx && wx.createImage ? wx.createImage() : null);
    if (!im) return null;
    e = imgs[key] = { im, ok: false };
    im.onload = () => { e.ok = true; ui.invalidate(); };
    im.src = src;
  }
  return e.ok ? e.im : null;
}
function chestImg(id, open, empty) {
  if (empty) return loadImg('gray_closed', IMG_DIR + 'gray_closed.png');
  const k = id + (open ? '_open' : '_closed');
  return loadImg(k, IMG_DIR + k + '.png');
}
// 衣服等级颜色（{ bd, st, nm }，普通返回 null）
function outfitRar(id) { try { const O = G.__nwOutfits, o = O && O.byId && O.byId(id); return o && O.rarUi ? O.rarUi(o.rarity) : null; } catch (e) { return null; } }
function coinImg() { return loadImg('coin', COIN_SRC); }

// ---------- 持久化状态 ----------
function defaultData() {
  return {
    sel: 0,
    inv: { wood: 3, silver: 0, gold: 2 },
    unlock: { wood: null, silver: null, gold: null }, // null | endTimeMs
  };
}
function loadData() {
  try {
    let raw = '';
    if (wx && wx.getStorageSync) raw = wx.getStorageSync(STORAGE_KEY);
    else if (G.localStorage) raw = G.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultData();
    const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      sel: Math.max(0, Math.min(2, Number(p.sel) || 0)),
      inv: {
        wood: Math.max(0, Math.floor(Number(p.inv?.wood ?? 3))),
        silver: Math.max(0, Math.floor(Number(p.inv?.silver ?? 0))),
        gold: Math.max(0, Math.floor(Number(p.inv?.gold ?? 2))),
      },
      unlock: {
        wood: p.unlock?.wood || null,
        silver: p.unlock?.silver || null,
        gold: p.unlock?.gold || null,
      },
    };
  } catch (e) {
    return defaultData();
  }
}
let data = loadData();
function saveData() {
  try {
    const s = JSON.stringify(data);
    if (wx && wx.setStorageSync) wx.setStorageSync(STORAGE_KEY, s);
    else if (G.localStorage) G.localStorage.setItem(STORAGE_KEY, s);
  } catch (e) {}
}

function getWallet() {
  try {
    if (G.__nwBoxWallet && G.__nwBoxWallet.get) return G.__nwBoxWallet.get();
    if (G.__nwPetAcct && G.__nwPetAcct.wallet) return G.__nwPetAcct.wallet();
    if (G.__nwChestBridge && G.__nwChestBridge.wallet) return G.__nwChestBridge.wallet();
  } catch (e) {}
  return 0;
}
function addWallet(n) {
  try {
    if (G.__nwBoxWallet && G.__nwBoxWallet.add) return G.__nwBoxWallet.add(n);
  } catch (e) {}
  return getWallet();
}

// nwChestTest（2026-11-27 用户：「添加宝箱测试」）：开发版 / 体验版才有，正式版看不到
let testEnv = null;
function isTestEnv() {
  if (testEnv === null) {
    testEnv = false;
    try {
      const ev = wx && wx.getAccountInfoSync && wx.getAccountInfoSync().miniProgram.envVersion;
      testEnv = ev === 'develop' || ev === 'trial';
    } catch (e) {}
  }
  return testEnv;
}
let testDemoN = 14;
function testAddChests() {
  toast('奶桶现在由服务器发：后台「宝箱奖池」→ 给玩家发奶桶'); return;
  const now = Date.now();
  CHESTS.forEach((c) => { data.inv[c.id] += 1; data.unlock[c.id] = now - 100; });
  saveData();
  ui.invalidate();
}

// nwChestServer（2026-11-28，logic v209）：宝箱数量、解锁倒计时、开出什么都由服务器决定（后台「宝箱奖池」可改）。
// 本地 data 只当显示缓存；倒计时用服务器时间换算（offset = 本机时间 - 服务器时间）。
const srv = { loaded: false, loading: false, err: '', login: true, offset: 0, speedFree: true };
let busy = false;
function acct() { return G.__naiwaAccount; }
function toast(m) { try { if (m && ui.toast) ui.toast(m); } catch (e) {} }
function durLabel(sec) {
  sec = Math.max(0, Math.floor(Number(sec) || 0));
  if (sec <= 0) return '立即';
  if (sec % 3600 === 0) return (sec / 3600) + '小时';
  if (sec >= 60) return Math.round(sec / 60) + '分钟';
  return sec + '秒';
}
function applySrv(d) {
  if (!d || !d.inv) return;
  srv.offset = Date.now() - (Number(d.now) || Date.now());
  data.inv = { wood: Math.max(0, d.inv.wood | 0), silver: Math.max(0, d.inv.silver | 0), gold: Math.max(0, d.inv.gold | 0) };
  data.unlock = {};
  for (const c of CHESTS) data.unlock[c.id] = d.unlock && d.unlock[c.id] ? Number(d.unlock[c.id]) + srv.offset : null;
  srv.speedFree = d.speedFree !== false;
  srv.ad = d.ad || null;   // nwChestPoolA：{ min, left }（logic v211）
  for (const c of CHESTS) {
    const sc = d.chests && d.chests[c.id];
    if (sc) { c.name = sc.name || c.name; c.dur = Number(sc.dur) || 0; c.label = durLabel(sc.dur); c.drops = Array.isArray(sc.drops) ? sc.drops : null; if (Number(sc.draws) > 0) c.draws = Number(sc.draws); if (sc.rar && typeof sc.rar === 'object') c.rar = sc.rar; }   // nwChestPool：奖池
  }
  srv.loaded = true; srv.err = '';
  saveData();
  ui.invalidate();
}
function srvLoad() {
  const A = acct();
  if (!A || !A.user || !A.user()) { srv.login = false; srv.loaded = false; ui.invalidate(); return; }
  srv.login = true; srv.loading = true; srv.err = '';
  A.api('tchest').then((d) => { srv.loading = false; applySrv(d); }, (e) => { srv.loading = false; srv.err = (e && e.message) || '网络错误'; ui.invalidate(); });
}
function srvCall(route, id) {
  const A = acct();
  if (busy) return Promise.reject(new Error(''));
  if (!A || !A.user || !A.user()) { srv.login = false; ui.invalidate(); return Promise.reject(new Error('请先登录')); }
  busy = true; ui.invalidate();
  return A.api(route, { id }).then((d) => { busy = false; return d; }, (e) => { busy = false; toast(e && e.message); srvLoad(); throw e; });
}
// 开箱奖励到账：金币走服务器「待入账」取走再加进钱包；衣服让衣柜重新拉；敦煌奶碎片加进本地（服务器已经记了）
function applyGrants(d) {
  if (!d) return;
  const g = G.__naiwaGameApi, A = acct();
  if (d.coins > 0 && A) {
    A.api('mailcoinstake', {}).then((r) => {
      if (r && r.taken && g && g.mailCoins) { g.mailCoins(r.taken); try { g.flushAccountSave && g.flushAccountSave(); } catch (e) {} }
      ui.invalidate();
    }).catch(() => {});
  }
  if (d.outfits) { try { G.__nwOutfits && G.__nwOutfits.reload && G.__nwOutfits.reload(); } catch (e) {} }
  if (d.frags && d.frags.dunhuang && G.__nwDhFragAdd) { try { G.__nwDhFragAdd(d.frags.dunhuang); } catch (e) {} }
}

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p = (v) => (v < 10 ? '0' + v : String(v));
  return h > 0 ? `${p(h)}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}

// ---------- 运行时动画 & 弹窗状态 ----------
let tickTimer = null;
let openAnim = null; // { id, t0, rewarded, coins }
let rewardPop = null;
let poolOpen = false, poolErrShown = false, poolT0 = 0, poolTimer = null;   // nwChestPool
let poolScroll = 0, poolMaxScroll = 0, poolDrag = null;
function poolKick() { clearInterval(poolTimer); const t = Date.now(); poolTimer = setInterval(() => { ui.invalidate(); if (Date.now() - t > 300) { clearInterval(poolTimer); poolTimer = null; } }, 16); } // { name, coins }
let t0 = Date.now();

function startUnlock(id) {
  const cfg = CHESTS.find((c) => c.id === id);
  if (!cfg || data.inv[id] <= 0 || data.unlock[id]) return;
  srvCall('tchestunlock', id).then(applySrv).catch(() => {});
}

// nwChestPoolA：看激励视频减解锁时间（广告位 adunit-bded17f3e71ee71a，统一走 reward-ad.js 的 __nwShowRewardAd）
const TC_AD_UNIT = 'adunit-bded17f3e71ee71a';
let adBusy = false;
function adSpeed(id) {
  if (adBusy || busy || openAnim || rewardPop) return;
  const show = G.__nwShowRewardAd;
  if (typeof show !== 'function') { toast('当前环境暂不支持广告'); return; }
  adBusy = true; ui.invalidate();
  show(TC_AD_UNIT, (res) => {
    if (!res || !res.ended) {
      adBusy = false; ui.invalidate();
      toast(res && res.msg ? res.msg : '看完广告才能减少时间');
      return;
    }
    srvCall('tchestad', id).then((d) => {
      adBusy = false; applySrv(d);
      toast('解锁时间减少 ' + ((srv.ad && srv.ad.min) || 30) + ' 分钟');
    }, () => { adBusy = false; ui.invalidate(); });
  });
}
function speedUp(id) {
  if (!data.unlock[id]) return;
  if (!srv.speedFree) { toast('加速暂未开放'); return; }
  srvCall('tchestspeed', id).then(applySrv).catch(() => {});
}

function claimChest(id) {
  const cfg = CHESTS.find((c) => c.id === id);
  const end = data.unlock[id];
  if (!cfg || !end || end > Date.now() || data.inv[id] <= 0 || openAnim) return;
  // 先让服务器开箱拿到奖励，再按配置抽取恐龙/小强套装与饮料/牢大系列（已有则折算等价金币）
  srvCall('tchestopen', id).then((d) => {
    const baseItems = Array.isArray(d.items) ? d.items.slice() : [];
    const ext = d && d.drawn ? { extraItems: [], extraCoins: 0, grantedIds: [] } : rollExtraOutfits(cfg, baseItems);   // logic v217 起衣服由服务器抽，存在账号里
    openAnim = {
      id,
      name: cfg.name,
      t0: Date.now(),
      rewarded: false,
      items: baseItems.concat(ext.extraItems),
      res: d,
      extraCoins: ext.extraCoins,
      grantedIds: ext.grantedIds,
    };
    ui.invalidate();
  }).catch(() => {});
}

// ---------- 基础绘图工具（1:1 对齐 pet-nest.js & chest-shop.js 原生游戏组件） ----------
function rrPath(g, x, y, w, h, r) {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + q, y);
  g.arcTo(x + w, y, x + w, y + h, q);
  g.arcTo(x + w, y + h, x, y + h, q);
  g.arcTo(x, y + h, x, y, q);
  g.arcTo(x, y, x + w, y, q);
  g.closePath();
}

// 游戏原生黄色渐变圆角钮（来自 pet-nest.js ybtn）
function ybtn(g, x, y, w, h, r) {
  g.save();
  rrPath(g, x, y + 5, w, h, r); g.fillStyle = NAVY; g.fill();
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, '#ffe46b'); gr.addColorStop(1, '#ffb21f');
  rrPath(g, x, y, w, h, r); g.fillStyle = gr; g.fill();
  g.save(); rrPath(g, x, y, w, h, r); g.clip();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x, y, w, 4);
  g.restore();
  rrPath(g, x, y, w, h, r); g.lineWidth = 3.5; g.strokeStyle = NAVY; g.stroke();
  g.restore();
}

// nwChestUI2（2026-11-27 用户：「返回按钮用商店的，金币组件也要更换一下」）：
// 返回键、金币框照商店 / 滑板店（skateboard.js）的样式：蓝色圆形返回键 + 白底金币框
function drawNativeBackBtn(r, off) {
  const ctx = r.ctx, bx = 11, by = 14 + off, bs = 40;
  ctx.save();
  ctx.beginPath(); ctx.arc(bx + bs / 2, by + bs / 2 + 2.3, bs / 2, 0, PI * 2); ctx.fillStyle = '#1f5fa8'; ctx.fill();
  const bg = ctx.createLinearGradient(0, by, 0, by + bs); bg.addColorStop(0, '#6cc7ff'); bg.addColorStop(1, '#2f86e0');
  ctx.beginPath(); ctx.arc(bx + bs / 2, by + bs / 2, bs / 2, 0, PI * 2); ctx.fillStyle = bg; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = NAVY; ctx.stroke();
  ctx.save(); ctx.translate(bx + 5.65 + 7.6, by + 6.05 + 3.4); ctx.rotate(-23 * PI / 180);
  ctx.beginPath(); ctx.ellipse(0, 0, 7.6, 3.4, 0, 0, PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.moveTo(bx + 23, by + 12); ctx.lineTo(bx + 16, by + 20); ctx.lineTo(bx + 23, by + 28);
  ctx.lineWidth = 4.56; ctx.strokeStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
  r.addBtn(bx - 6, by - 6, bs + 12, bs + 12, () => close());
}

function drawNativeCoinPill(r, W, off) {
  const ctx = r.ctx;
  const wt = String(getWallet());
  ctx.save(); ctx.font = '900 13px sans-serif';
  const ww = Math.max(102, ctx.measureText(wt).width + 41);
  ctx.restore();
  const wx = W - 11 - ww, wy = 20 + off;
  rrPath(ctx, wx, wy + 2.5, ww, 28, 14); ctx.fillStyle = '#c9d8e6'; ctx.fill();
  rrPath(ctx, wx, wy, ww, 28, 14); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = NAVY; ctx.stroke();
  const ccx = wx + 14, ccy = wy + 14, d = 22;
  ctx.save();
  const cg = ctx.createLinearGradient(ccx - d / 2, ccy - d / 2, ccx + d / 2, ccy + d / 2);
  cg.addColorStop(0, '#fff0a6'); cg.addColorStop(0.48, '#f8ba35'); cg.addColorStop(1, '#b96b12');
  ctx.beginPath(); ctx.arc(ccx, ccy, d / 2, 0, PI * 2); ctx.fillStyle = cg; ctx.fill();
  const ci = coinImg();
  if (ci) { try { ctx.drawImage(ci, ccx - d / 2, ccy - d / 2, d, d); } catch (e) {} }
  ctx.restore();
  r.drawText(wt, wx + 29, wy + 14.5, { size: 13, weight: '900', color: NAVY });
}

// 游戏原生蓝色圆形左右箭头（1:1 chest-shop.js arrow）
function drawArrow(r, x, y, right, onClick) {
  const g = r.ctx, s = 44, cx = x + s / 2, cy = y + s / 2;
  g.save();
  g.beginPath(); g.arc(cx, cy + 4, s / 2, 0, PI * 2); g.fillStyle = '#1d3f7a'; g.fill();
  const gr = g.createLinearGradient(0, y, 0, y + s);
  gr.addColorStop(0, '#5aa9ff'); gr.addColorStop(1, '#2f6fe0');
  g.beginPath(); g.arc(cx, cy, s / 2, 0, PI * 2); g.fillStyle = gr; g.fill();
  g.beginPath(); g.arc(cx, cy, s / 2 - 2, 0, PI * 2); g.lineWidth = 4; g.strokeStyle = '#1d3f7a'; g.stroke();
  const d = right ? -1 : 1, a = 6.5;
  g.beginPath();
  g.moveTo(cx + d * 2.5 + d * a * 0.5, cy - a);
  g.lineTo(cx + d * 2.5 - d * a * 0.6, cy);
  g.lineTo(cx + d * 2.5 + d * a * 0.5, cy + a);
  g.lineWidth = 4.8; g.strokeStyle = '#ffffff'; g.lineJoin = 'miter'; g.lineCap = 'square'; g.stroke();
  g.restore();
  r.addBtn(x - 4, y - 4, s + 8, s + 12, onClick);
}

// 胶囊按钮（1:1 chest-shop.js pill）
function pill(g, x, y, w, h, fill, stroke, lw, shadow) {
  if (shadow) { rrPath(g, x, y + shadow, w, h, h / 2); g.fillStyle = stroke; g.fill(); }
  rrPath(g, x, y, w, h, h / 2); g.fillStyle = fill; g.fill();
  if (lw) {
    rrPath(g, x + lw / 2, y + lw / 2, w - lw, h - lw, (h - lw) / 2);
    g.lineWidth = lw; g.strokeStyle = stroke; g.stroke();
  }
}

// nwChestHops（2026-11-27 用户：「木的跳一次等级高一级加一次」）：
// 木头宝箱跳 1 次、银子 2 次、奶蛙金 3 次（左、右、左交替，每次 0.6 秒），然后回正蓄力 0.25 秒、开盖
const HOP = 0.60, SQ = 0.25;
function hopsOf(id) { return Math.max(1, CHESTS.findIndex((c) => c.id === id) + 1); }
function openStartOf(hops) { return hops * HOP + SQ; }
function evalHopOpen(elSec, hops) {
  if (elSec < hops * HOP) {
    const k = Math.floor(elSec / HOP);
    const p = (elSec - k * HOP) / HOP;
    const hop = Math.sin(p * PI);
    const d = k % 2 === 0 ? -1 : 1;
    return { dx: 10 * d * hop, dy: -(36 + 2 * (k % 2)) * hop, rot: 0.34 * d * Math.sin(Math.min(1, p * 1.15) * PI), sx: 1 - 0.05 * hop, sy: 1 + 0.06 * hop, open: false };
  }
  const os = openStartOf(hops);
  if (elSec < os) {
    const p = (elSec - hops * HOP) / SQ;
    const sq = Math.sin(p * PI);
    return { dx: 0, dy: 6 * sq, rot: 0, sx: 1 + 0.08 * sq, sy: 1 - 0.09 * sq, open: false };
  }
  const p = Math.min(1, (elSec - os) / 0.35);
  const pop = Math.sin(p * PI);
  return { dx: 0, dy: -16 * pop, rot: 0, sx: 1 - 0.04 * pop, sy: 1 + 0.06 * pop, open: true };
}

function render(r) {
  const g = r.ctx, W = r.w, H = r.h;
  const now = Date.now();
  const el = (now - t0) / 1000;
  // 奖池抽屉打开时屏蔽底层所有按钮，防止 canvas-ui 吞掉抽屉内的滑动事件（仅保留遮罩上部和 ✕ 关闭钮）
  const rawAddBtn = r.addBtn;
  const poolModalOn = !!(poolOpen && !rewardPop && !openAnim);
  if (poolModalOn) r = Object.assign({}, r, { addBtn() {} });

  // 处理开盖动画结束 & 发放奖励
  if (openAnim) {
    const aSec = (now - openAnim.t0) / 1000;
    const aOs = openStartOf(hopsOf(openAnim.id));
    if (aSec >= aOs + 0.4 && !openAnim.rewarded) {
      openAnim.rewarded = true;
      applySrv(openAnim.res);
      applyGrants(openAnim.res);
      if (openAnim.extraCoins > 0) addWallet(openAnim.extraCoins);
      if (Array.isArray(openAnim.grantedIds)) {
        openAnim.grantedIds.forEach((oid) => {
          try { if (G.__nwOutfits && G.__nwOutfits.grantLocal) G.__nwOutfits.grantLocal(oid); } catch (e) {}
        });
      }
      rewardPop = { id: openAnim.id, name: openAnim.name, t0: Date.now(), items: openAnim.items };
    }
    if (aSec >= aOs + 0.9) openAnim = null;
  }

  // 1. 背景：滑板店同款（底色 #c3e0f2 + 展示台蓝色斜向渐变），铺到底部面板上沿
  g.fillStyle = '#c3e0f2'; g.fillRect(0, 0, W, H);
  {
    const bgH = H - Math.min(208, Math.max(182, Math.round(H * 0.265))) + 30;
    const sg = g.createLinearGradient(0, 0, W * 0.17, bgH);
    sg.addColorStop(0, '#4b74cc'); sg.addColorStop(0.48, '#6d9fe1'); sg.addColorStop(0.83, '#b8def4'); sg.addColorStop(1, '#e5eefb');
    g.fillStyle = sg; g.fillRect(0, 0, W, bgH);
  }

  // 2. 顶栏：游戏原生返回按钮 + 居中描边标题 + 游戏原生金币栏
  const mr = G.__nwMenuRect;
  const off = mr && mr.bottom ? mr.bottom + 6 - 10 : Math.max(14, (G.__nwSafeTop || 20) - 6);
  drawNativeBackBtn(r, off);
  drawNativeCoinPill(r, W, off);
  if (false && isTestEnv()) {   // nwChestPoolA：用户要求去掉页面上的测试按钮
    const tw0 = 102, tx0 = W - 11 - tw0, ty0 = off + 56;
    pill(g, tx0, ty0, tw0, 24, '#ff5384', NAVY, 2, 2);
    r.drawText('测试：怎么加奶桶', tx0 + tw0 / 2, ty0 + 12.5, { size: 11.5, weight: '900', color: '#ffffff', align: 'center' });
    r.addBtn(tx0 - 4, ty0 - 4, tw0 + 8, 34, () => { if (!openAnim && !rewardPop) testAddChests(); });
    const ty1 = ty0 + 30;
    pill(g, tx0, ty1, tw0, 24, '#8a5cf6', NAVY, 2, 2);
    r.drawText('测试：多物品', tx0 + tw0 / 2, ty1 + 12.5, { size: 11.5, weight: '900', color: '#ffffff', align: 'center' });
    r.addBtn(tx0 - 4, ty1 - 2, tw0 + 8, 30, () => {
      if (openAnim || rewardPop) return;
      testDemoN = testDemoN === 3 ? 8 : testDemoN === 8 ? 14 : 3;   // 每点一次换 3 / 8 / 14 个
      const pool = [['coin', '金币', 860], ['chest_wood', '木头奶桶', 2], ['chest_silver', '银子奶桶', 1], ['chest_gold', '奶蛙金桶', 1]];
      const items = [];
      for (let k = 0; k < testDemoN; k++) { const p = pool[k % pool.length]; items.push({ key: p[0], name: p[1], count: k < pool.length ? p[2] : 1 + (k % 3) }); }
      rewardPop = { id: 'gold', name: '奶蛙金桶', t0: Date.now(), items };   // 只是看界面，点收下不会发东西
      ui.invalidate();
    });
  }
  g.save();
  g.font = '900 22px sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 5; g.strokeStyle = NAVY;
  g.strokeText('奶蛙奶桶屋', W / 2, 34 + off);
  g.fillStyle = '#ffe46b';
  g.fillText('奶蛙奶桶屋', W / 2, 34 + off);
  g.restore();

  if (!srv.login && acct() && acct().user && acct().user()) srvLoad();   // 刚登录回来
  if (!srv.login || !srv.loaded) {
    const msgT = !srv.login ? '登录后才能开奶桶' : (srv.err ? '奶桶屋加载失败：' + srv.err : '奶桶屋加载中…');
    r.drawText(msgT, W / 2, H * 0.4, { size: 16, weight: '900', color: '#ffffff', align: 'center', maxW: W - 40 });
    if (!srv.login || srv.err) {
      const bw = 170, bh = 46, bx = W / 2 - bw / 2, by = H * 0.4 + 30;
      ybtn(g, bx, by, bw, bh, 23);
      r.drawText(!srv.login ? '去登录' : '重试', W / 2, by + bh / 2 + 1, { size: 16, weight: '900', color: '#3a2a10', align: 'center' });
      r.addBtn(bx, by, bw, bh + 5, () => { if (!srv.login) { const A = acct(); if (A && A.open) A.open(); } else srvLoad(); });
    }
    return H;
  }

  // 3. 底部奶油色「全部宝箱」面板尺寸计算
  const panelH = Math.min(208, Math.max(182, Math.round(H * 0.265)));
  const panelY = H - panelH;
  const stageTop = off + 66;
  const stageH = panelY - stageTop;
  const cx = W / 2;

  const cur = CHESTS[data.sel];
  const curCnt = data.inv[cur.id];
  const curEnd = data.unlock[cur.id];
  const curEmpty = curCnt <= 0;
  const curRem = curEnd ? Math.max(0, (curEnd - now) / 1000) : null;
  const curUnlocking = !curEmpty && curEnd && curRem > 0;
  const curReady = !curEmpty && curEnd && curRem <= 0;
  const isOpeningCur = openAnim && openAnim.id === cur.id;

  let activeCount = 0;
  CHESTS.forEach((c) => {
    if (data.inv[c.id] > 0 && data.unlock[c.id]) activeCount++;
  });

  // 4. 大展示台（居中饱满布局）
  // nwChestUI3（2026-11-27 用户：「留白有点多」）：宝箱按宽度 72%、可用高度扣掉下面名字/按钮/提示后放大，最大 300（原来最大 220、只占一半高度）
  const pvSize = Math.min(300, Math.max(150, Math.round(Math.min(W * 0.72, stageH - 136 - 24))));
  const blockH = pvSize + 10 + 30 + 12 + 52 + 8 + 24;
  let y = stageTop + Math.max(4, (stageH - blockH) / 2);

  // 金色奶油椭圆底座（1:1 chest-shop.js）
  const platW = Math.round(pvSize * 0.96), platH = Math.round(pvSize * 0.21);
  const platY = y + pvSize - platH * 0.72;
  g.save();
  g.beginPath(); g.ellipse(cx, platY + platH / 2 + 5, platW / 2, platH / 2, 0, 0, PI * 2);
  g.fillStyle = '#8a6420'; g.fill();
  const pg = g.createLinearGradient(0, platY, 0, platY + platH);
  pg.addColorStop(0, '#fff6dc'); pg.addColorStop(1, '#e2c07a');
  g.beginPath(); g.ellipse(cx, platY + platH / 2, platW / 2, platH / 2, 0, 0, PI * 2);
  g.fillStyle = pg; g.fill();
  g.lineWidth = 4; g.strokeStyle = '#b88a3a'; g.stroke();
  g.restore();

  // 大展示台 3D 渲染图 + 动画变换
  let dx = 0, dy = 0, rot = 0, sx = 1, sy = 1, showOpen = false;
  if (isOpeningCur) {
    const kf = evalHopOpen((now - openAnim.t0) / 1000, hopsOf(openAnim.id));
    dx = kf.dx; dy = kf.dy; rot = kf.rot; sx = kf.sx; sy = kf.sy; showOpen = kf.open;
  } else if (curReady) {
    const ph = (el * 3.8) % (PI * 2);
    rot = Math.sin(ph) * 0.20;
    dy = -Math.abs(Math.sin(ph)) * 14;
  } else if (curUnlocking) {
    const ph = el * 2.6;
    rot = Math.sin(ph) * 0.08;
    dy = -Math.abs(Math.sin(ph)) * 5;
  } else if (!curEmpty) {
    dy = -Math.abs(Math.sin(el * 2.0)) * 6;
  }

  // 开盖时金色放射光芒
  if (showOpen) {
    g.save();
    g.translate(cx, y + pvSize * 0.45);
    g.rotate(el * 0.9);
    g.fillStyle = 'rgba(255, 212, 92, 0.34)';
    for (let i = 0; i < 10; i++) {
      g.rotate((PI * 2) / 10);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-14, -pvSize * 0.65); g.lineTo(14, -pvSize * 0.65); g.closePath(); g.fill();
    }
    g.restore();
  }

  // nwChestSlide：滑动偏移；偏移时旁边那个宝箱跟着从边上进来
  lastSpan = Math.round(W * 0.8);
  const slOff = slideOffset();
  if (slOff) {
    const nk = (data.sel + (slOff < 0 ? 1 : CHESTS.length - 1)) % CHESTS.length, nc = CHESTS[nk];
    const nim = chestImg(nc.id, false, data.inv[nc.id] <= 0);
    if (nim) { g.save(); g.translate(cx + slOff + (slOff < 0 ? lastSpan : -lastSpan), y + pvSize * 0.84); g.drawImage(nim, -pvSize / 2, -pvSize * 0.84, pvSize, pvSize); g.restore(); }
  }
  const heroIm = chestImg(cur.id, showOpen, curEmpty);
  if (heroIm) {
    g.save();
    g.translate(cx + dx + slOff, y + pvSize * 0.84 + dy);
    g.rotate(rot);
    g.scale(sx, sy);
    g.drawImage(heroIm, -pvSize / 2, -pvSize * 0.84, pvSize, pvSize);
    g.restore();
  }

  // 右下角多数量角标（> 1 时显示）
  if (curCnt > 1) {
    const bTxt = '×' + curCnt;
    g.save(); g.font = '900 15px sans-serif';
    const bw = Math.max(40, g.measureText(bTxt).width + 18), bh = 28;
    g.restore();
    const bx = cx + pvSize * 0.30 + slOff, by = platY + platH * 0.1;
    pill(g, bx, by, bw, bh, '#ff5384', NAVY, 3, 3);
    r.drawText(bTxt, bx + bw / 2, by + bh / 2 + 0.5, { size: 15, weight: '900', color: '#ffffff', align: 'center' });
  }

  y += pvSize + 8;

  // 名称 + 稀有度标签
  const nameY = y + 15;
  g.save();
  g.font = '900 22px sans-serif';
  const nw = g.measureText(cur.name).width;
  g.font = '900 12.5px sans-serif';
  const tw = g.measureText(cur.rarity).width + 22;
  const nx = cx - (nw + 8 + tw) / 2;
  g.font = '900 22px sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round';
  g.fillStyle = NAVY; g.strokeStyle = NAVY; g.lineWidth = 4;
  g.strokeText(cur.name, nx, nameY + 3); g.fillText(cur.name, nx, nameY + 3);
  g.strokeText(cur.name, nx, nameY);
  g.fillStyle = '#ffffff'; g.fillText(cur.name, nx, nameY);
  g.restore();
  pill(g, nx + nw + 8, nameY - 12, tw, 24, cur.rCol, NAVY, 3);
  r.drawText(cur.rarity, nx + nw + 8 + tw / 2, nameY + 0.5, { size: 12.5, weight: '900', color: '#ffffff', align: 'center' });
  y += 32;

  // 主胶囊按钮居中（nwChestSwipe：左右箭头去掉了，改成左右滑动切换）
  y += 8;
  const actW = Math.min(204, W - 136), actH = 50;
  const ax = cx - actW / 2;
  const ag = g.createLinearGradient(0, y, 0, y + actH);
  let btnLabel = '', btnCol = '#3a2a10', btnEnabled = true;
  if (curEmpty) {
    ag.addColorStop(0, '#e6e9f1'); ag.addColorStop(1, '#c9cfdd');
    btnLabel = '暂未拥有'; btnCol = '#6b7690'; btnEnabled = false;
  } else if (isOpeningCur) {
    ag.addColorStop(0, '#ffd45c'); ag.addColorStop(1, '#ff9f1c');
    btnLabel = '开盖中...'; btnCol = '#3a2a10'; btnEnabled = false;
  } else if (curReady) {
    ag.addColorStop(0, '#7be866'); ag.addColorStop(1, '#37b83c');
    btnLabel = '开启奶桶！'; btnCol = '#163a18'; btnEnabled = true;
  } else if (curUnlocking) {
    ag.addColorStop(0, '#5aa9ff'); ag.addColorStop(1, '#2f6fe0');
    btnLabel = '解锁中 ' + fmtTime(curRem); btnCol = '#ffffff'; btnEnabled = false;
  } else {
    ag.addColorStop(0, '#ffd45c'); ag.addColorStop(1, '#ff9f1c');
    btnLabel = '解锁 · ' + cur.label; btnCol = '#3a2a10'; btnEnabled = true;
  }
  if (busy && !isOpeningCur) { btnLabel = '请稍候…'; btnEnabled = false; }
  pill(g, ax, y, actW, actH, ag, NAVY, 4, 5);
  r.drawText(btnLabel, ax + actW / 2, y + actH / 2 + 1, { size: 17, weight: '900', color: btnCol, align: 'center' });
  if (btnEnabled) {
    r.addBtn(ax, y, actW, actH + 5, () => {
      if (rewardPop || openAnim) return;
      if (curReady) claimChest(cur.id);
      else if (!curUnlocking) startUnlock(cur.id);
    });
  }

  y += actH + 10;

  // 提示行 / 加速小按钮
  if (curUnlocking) {
    const hTxt = `同时解锁中 ${activeCount}/3`;
    g.save(); g.font = '900 12.5px sans-serif';
    const hw = g.measureText(hTxt).width;
    g.restore();
    // nwChestPoolA：免费加速只在后台开着时显示；有广告次数时加「看广告 -N分钟」绿色按钮
    const showSp = srv.speedFree !== false, showAd = !!(srv.ad && srv.ad.left > 0 && G.__nwDrawAdBtn);
    const spW = showSp ? 76 : 0, adW = showAd ? 132 : 0;
    const totalW = hw + (spW ? 10 + spW : 0) + (adW ? 10 + adW : 0);
    const hx = cx - totalW / 2;
    r.drawText(hTxt, hx, y + 11, { size: 12.5, weight: '900', color: '#2b4a6f' });
    let bx2 = hx + hw + 10;
    if (showSp) {
      pill(g, bx2, y, spW, 23, '#ffd45c', '#8a4b00', 2.5, 2);
      r.drawText('⚡ 加速', bx2 + spW / 2, y + 11.5, { size: 11.5, weight: '900', color: '#5c2e00', align: 'center' });
      r.addBtn(bx2 - 4, y - 4, spW + 8, 31, () => { if (!rewardPop && !openAnim) speedUp(cur.id); });
      bx2 += spW + 10;
    }
    if (showAd) {
      G.__nwDrawAdBtn(r, bx2, y - 3, adW, 28, { label: '-' + (srv.ad.min || 30) + '分钟', badge: '剩' + srv.ad.left, busy: adBusy, busyText: '广告中…', size: 13, onClick: () => adSpeed(cur.id) });
    }
  } else {
    const tip = curEmpty
      ? `跑酷局内收集可获得${cur.name}`
      : (curReady ? '倒计时完成，点击按钮开盖领金币！' : '不同种类奶桶可同时倒计时解锁');
    r.drawText(tip, cx, y + 11, { size: 12.5, weight: '900', color: '#2b4a6f', align: 'center' });
  }

  // 5. 底部奶油色面板（1:1 chest-shop.js .nwcs-panel）
  g.save();
  const pr = 26;
  g.beginPath();
  g.moveTo(0, H + 10); g.lineTo(0, panelY + pr); g.arcTo(0, panelY, pr, panelY, pr);
  g.lineTo(W - pr, panelY); g.arcTo(W, panelY, W, panelY + pr, pr); g.lineTo(W, H + 10); g.closePath();
  g.fillStyle = '#fff8e8'; g.fill();
  g.beginPath();
  g.moveTo(2.5, H + 10); g.lineTo(2.5, panelY + pr); g.arcTo(2.5, panelY + 2.5, pr, panelY + 2.5, pr - 2.5);
  g.lineTo(W - pr, panelY + 2.5); g.arcTo(W - 2.5, panelY + 2.5, W - 2.5, panelY + pr, pr - 2.5); g.lineTo(W - 2.5, H + 10);
  g.lineWidth = 5; g.strokeStyle = NAVY; g.stroke();
  g.restore();

  // —— 全部宝箱 ——
  const tY = panelY + 24;
  g.save(); g.font = '900 15px sans-serif';
  const ttw = g.measureText('全部奶桶').width;
  g.restore();
  r.fillRoundRect(cx - ttw / 2 - 10 - 54, tY - 1.5, 54, 3, 1.5, '#e0b24a');
  r.fillRoundRect(cx + ttw / 2 + 10, tY - 1.5, 54, 3, 1.5, '#e0b24a');
  r.drawText('全部奶桶', cx, tY, { size: 15, weight: '900', color: '#b35a00', align: 'center' });

  // 3 列宝箱槽位
  const px = 14, pw = W - 28, gap = 9;
  const cw = (pw - gap * 2) / 3;
  const cellY = panelY + 42;
  const cellH = panelH - 54;

  CHESTS.forEach((item, k) => {
    const bx = px + k * (cw + gap), by = cellY;
    const sel = k === data.sel;
    const cnt = data.inv[item.id];
    const end = data.unlock[item.id];
    const empty = cnt <= 0;
    const rem = end ? Math.max(0, (end - now) / 1000) : null;
    const unlocking = !empty && end && rem > 0;
    const ready = !empty && end && rem <= 0;

    if (sel) r.fillRoundRect(bx - 3, by - 3, cw + 6, cellH + 6, 17, empty ? 'rgba(124,138,160,0.32)' : 'rgba(255,122,26,0.35)');
    const bgCol = empty ? '#eef1f5' : (sel ? '#fff3d6' : '#ffffff');
    const bdCol = empty ? (sel ? '#7c8aa0' : '#bcc5d3') : (sel ? '#ff7a1a' : '#e0b24a');
    r.fillRoundRect(bx, by, cw, cellH, 14, bgCol);
    r.fillRoundRect(bx + 1.5, by + 1.5, cw - 3, cellH - 3, 12.5, null, bdCol, 3);

    // 宝箱图（拥有亮色，未拥有柔和浅灰）
    const im = chestImg(item.id, false, empty);
    const imgSz = Math.min(cw - 14, cellH - 48);
    const imX = bx + (cw - imgSz) / 2, imY = by + 6;
    if (im) {
      g.drawImage(im, imX, imY, imgSz, imgSz);
    }

    // 左上角解锁状态标签
    if (ready || unlocking) {
      const stTxt = ready ? '可开启' : '解锁中';
      const stBg = ready ? '#ff9f1c' : '#2f7ae5';
      pill(g, bx + 5, by + 5, 42, 16, stBg, NAVY, 1.5);
      r.drawText(stTxt, bx + 26, by + 13.5, { size: 9.5, weight: '900', color: '#ffffff', align: 'center' });
    }

    // 右下角数量角标（> 1 时显示）
    if (cnt > 1) {
      const cTxt = '×' + cnt;
      g.save(); g.font = '900 11px sans-serif';
      const bw2 = Math.max(26, g.measureText(cTxt).width + 10);
      g.restore();
      pill(g, bx + cw - bw2 - 5, imY + imgSz - 18, bw2, 19, '#ff5384', NAVY, 2);
      r.drawText(cTxt, bx + cw - bw2 / 2 - 5, imY + imgSz - 8, { size: 11, weight: '900', color: '#ffffff', align: 'center' });
    }

    // 名称 + 时间/倒计时
    const ccx = bx + cw / 2;
    const ny = by + cellH - 32;
    r.drawText(item.name, ccx, ny, { size: 12.5, weight: '900', color: empty ? '#7b8799' : '#3a2a10', align: 'center', maxW: cw - 6 });
    const subTxt = empty ? '未拥有' : (ready ? '点击开启！' : (unlocking ? fmtTime(rem) : item.label));
    const subCol = empty ? '#94a3b8' : (ready ? '#d97706' : (unlocking ? '#2563eb' : '#b35a00'));
    r.drawText(subTxt, ccx, ny + 17, { size: 11.5, weight: '900', color: subCol, align: 'center' });

    r.addBtn(bx, by, cw, cellH, () => {
      if (openAnim || rewardPop) return;
      data.sel = k;
      saveData();
      ui.invalidate();
    });
  });

  // 5.5 奖池按钮 + 奖池弹窗 nwChestPool（2026-11-28 用户：「界面添加一个按钮点击可以看到奖池」）
  if (!rewardPop && !openAnim) {
    const pbw = 64, pbh = 28, pbx = W - 11 - pbw, pby = off + 64;   // 放右边（用户要求）
    pill(g, pbx, pby, pbw, pbh, '#ffd45c', NAVY, 3, 3);
    r.drawText('奖池', pbx + pbw / 2, pby + pbh / 2 + 0.5, { size: 14, weight: '900', color: '#3a2a10', align: 'center' });
    r.addBtn(pbx - 4, pby - 4, pbw + 8, pbh + 10, () => { if (!openAnim && !rewardPop) { poolOpen = true; poolScroll = 0; poolDrag = null; poolT0 = Date.now(); poolKick(); ui.invalidate(); } });
  }
  if (poolOpen && !rewardPop && !openAnim) { g.save(); try {   // nwChestPoolA：方案 A 底部抽屉（全量显示 + 支持上下滑动）
    const pk = Math.min(1, (now - (poolT0 || now)) / 220), pe = 1 - Math.pow(1 - pk, 3);
    g.fillStyle = 'rgba(12, 22, 40, ' + (0.66 * pe).toFixed(3) + ')'; g.fillRect(0, 0, W, H);
    const drops = mergedDropsFor(cur);
    const pad = 16, gap = 12, cw = Math.floor((W - pad * 2 - gap) / 2), ch = 96, headH = 76;
    const rows = Math.ceil(drops.length / 2);
    const contentH = rows * (ch + gap) + 6;
    const maxSheet = Math.round(H * 0.78);
    const sheetH = Math.min(maxSheet, headH + contentH + 24);
    const viewH = Math.max(ch, sheetH - headH - 16);
    poolMaxScroll = Math.max(0, contentH - viewH);
    poolScroll = Math.max(0, Math.min(poolMaxScroll, poolScroll));
    const top = Math.round(H - sheetH * pe);
    // 仅遮罩上半区可点击关闭，抽屉内部不注册按钮以便 onPointer 自由上下滑动
    rawAddBtn(0, 0, W, Math.max(1, top), () => { poolOpen = false; poolDrag = null; ui.invalidate(); });
    // 抽屉本体（上圆角）
    g.beginPath(); g.moveTo(0, H + 10); g.lineTo(0, top + 26); g.arcTo(0, top, 26, top, 26); g.lineTo(W - 26, top); g.arcTo(W, top, W, top + 26, 26); g.lineTo(W, H + 10); g.closePath();
    g.fillStyle = '#fff7e6'; g.fill(); g.lineWidth = 4; g.strokeStyle = NAVY; g.stroke();
    // 标题：宝箱图（压在抽屉上沿）+ 名字 + 说明 + ✕
    const ti = chestImg(cur.id, false, false);
    if (ti) g.drawImage(ti, 14, top - 34, 84, 84);
    r.drawText(cur.name + ' · 奖池', 104, top + 26, { size: 20, weight: '900', color: NAVY, maxW: W - 170 });
    r.drawText(`每次开 ${cur.draws || 3} 个 · 共 ${drops.length} 项（上下滑动）`, 104, top + 50, { size: 12, weight: '700', color: '#6b7690' });
    const xs = 34, xx = W - 16 - xs, xy = top + 12;
    pill(g, xx, xy, xs, xs, '#e6e9f1', NAVY, 2.5, 2);
    g.save(); g.strokeStyle = NAVY; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
    g.moveTo(xx + 12, xy + 12); g.lineTo(xx + xs - 12, xy + xs - 12); g.moveTo(xx + xs - 12, xy + 12); g.lineTo(xx + 12, xy + xs - 12); g.stroke(); g.restore();
    rawAddBtn(xx - 6, xy - 6, xs + 12, xs + 12, () => { poolOpen = false; poolDrag = null; ui.invalidate(); });
    const tierOf = (c) => (c >= 100 ? '#37b83c' : c >= 30 ? '#4a8fd6' : c >= 10 ? '#8a5cf6' : '#f08c00');
    const fmtN = (d) => d.kind === 'outfit' ? '×1' : (d.min === d.max ? '×' + d.min : '×' + d.min + '~' + d.max);
    const fmtP = (d) => (Number(d.chance) >= 100 ? '必出' : (Math.round(Number(d.chance) * 100) / 100) + '%');

    // 可滚动列表裁剪区：全部显示，不再截断「还有 N 项」
    const clipTop = top + headH - 2;
    g.save();
    g.beginPath(); g.rect(0, clipTop, W, viewH + 4); g.clip();
    for (let i = 0; i < drops.length; i++) {
      const x = pad + (i % 2) * (cw + gap);
      const y2 = top + headH + Math.floor(i / 2) * (ch + gap) - poolScroll;
      if (y2 + ch < clipTop - 10 || y2 > clipTop + viewH + 10) continue;
      rrPath(g, x, y2 + 3, cw, ch, 16); g.fillStyle = NAVY; g.fill();
      rrPath(g, x, y2, cw, ch, 16); g.fillStyle = '#ffffff'; g.fill();
      rrPath(g, x + 1.5, y2 + 1.5, cw - 3, ch - 3, 14.5); g.lineWidth = 3; g.strokeStyle = NAVY; g.stroke();
      const d = drops[i], icx = x + 38, icy = y2 + ch / 2;
      let im = null;
      if (d.kind === 'coin') im = coinImg();
      else if (d.kind === 'chest') im = chestImg(d.id || 'wood', false, false);
      else if (d.kind === 'outfit') { try { const O = G.__nwOutfits, o = O && O.byId && O.byId(d.id), u = o && (o.img || o.icon); im = u && O.icon ? O.icon(O.abs ? O.abs(u) : u) : null; } catch (e) { im = null; } }
      if (d.kind === 'outfit') { const rr = outfitRar(d.id); if (rr) { rrPath(g, icx - 32, icy - 32, 64, 64, 14); g.fillStyle = rr.st; g.fill(); } }   // 衣服等级底色
      if (im && (im.width || im.naturalWidth)) { const isz = d.kind === 'coin' ? 44 : 56; g.drawImage(im, icx - isz / 2, icy - isz / 2, isz, isz); }
      else if (d.kind === 'frag') {
        g.save(); g.translate(icx, icy); g.rotate(-0.25);
        const w = 15, h = 21, sg2 = g.createLinearGradient(-w, -h, w, h);
        sg2.addColorStop(0, '#f1d9ff'); sg2.addColorStop(0.5, '#b37bff'); sg2.addColorStop(1, '#6a2fd6');
        g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -h * 0.2); g.lineTo(w * 0.55, h); g.lineTo(-w * 0.6, h * 0.85); g.lineTo(-w, -h * 0.25); g.closePath();
        g.fillStyle = sg2; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.stroke(); g.restore();
      } else { g.save(); g.beginPath(); g.arc(icx, icy, 20, 0, PI * 2); g.fillStyle = '#e6e9f1'; g.fill(); g.restore(); }
      const tx = x + 74, tw = cw - 80;
      r.drawText(d.name || '奖励', tx, y2 + 26, { size: 14, weight: '900', color: NAVY, maxW: tw });
      r.drawText(fmtN(d), tx, y2 + 48, { size: 13, weight: '900', color: '#ff5384', maxW: tw });
      const pw = Math.min(64, tw);
      pill(g, tx, y2 + 62, pw, 22, tierOf(Number(d.chance)), NAVY, 2, 0);
      r.drawText(fmtP(d), tx + pw / 2, y2 + 73.5, { size: 12, weight: '900', color: '#ffffff', align: 'center' });
    }
    g.restore();

    // 右侧滚动条指示器
    if (poolMaxScroll > 0) {
      const sbX = W - 7, sbH = Math.max(28, Math.round(viewH * (viewH / contentH)));
      const sbY = clipTop + Math.round((viewH - sbH) * (poolScroll / poolMaxScroll));
      rrPath(g, sbX, sbY, 4, sbH, 2); g.fillStyle = 'rgba(43,58,87,0.35)'; g.fill();
    }
  } catch (e) {
    poolOpen = false;
    if (!poolErrShown) { poolErrShown = true; toast('奖池显示出错：' + ((e && e.message) || e)); }
    try { console.error('[toilet-chest] pool', e); } catch (x) {}
  } g.restore(); }

  // 6. 领奖弹窗 nwRewardUIB（2026-11-27 用户从 5 个方案里选了「方案 B 全屏庆祝」，并要求「去掉物品的背景」）：
  //    没有卡片：暗底 + 旋转光芒；大号金色描边「恭喜获得」回弹出现；打开的宝箱落下后轻轻浮动；
  //    奖励直接放在暗底上（没有底框）：图标 + 右下角粉色数量 + 下面白字名字，依次弹出；1~4 个一排、最多 3 排（12 格），再多最后一格「还有 N 种」；
  //    全部出来后点屏幕任意处或「全部收下」关闭。
  //    rewardPop = { id, name, t0, items: [{ key: 'coin' | 'chest_wood' | 'chest_silver' | 'chest_gold', name, count }] }
  if (rewardPop) {
    const rt = (now - (rewardPop.t0 || now)) / 1000;
    const clamp01 = (p) => Math.min(1, Math.max(0, p));
    const backOut = (p) => { p = clamp01(p); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
    const fade = clamp01(rt / 0.18);
    const star = (x, y, rr, a) => {
      g.save(); g.globalAlpha = a; g.fillStyle = '#fff7c9';
      g.beginPath(); g.moveTo(x, y - rr);
      g.quadraticCurveTo(x, y, x + rr, y); g.quadraticCurveTo(x, y, x, y + rr);
      g.quadraticCurveTo(x, y, x - rr, y); g.quadraticCurveTo(x, y, x, y - rr);
      g.fill(); g.restore();
    };
    const iconOf = (k, oid) => {   // nwRewardIcons：金币 / 宝箱 / 衣服（衣柜图标）
      if (k === 'coin') return coinImg();
      if (k && k.indexOf('chest_') === 0) return chestImg(k.slice(6), false, false);
      if (k === 'outfit') {
        try { const O = G.__nwOutfits, o = O && O.byId && O.byId(oid), u = o && (o.img || o.icon); return u && O.icon ? O.icon(O.abs ? O.abs(u) : u) : null; } catch (e) { return null; }
      }
      return null;
    };
    const shard = (cx0, cy0, sz) => {   // 角色碎片：紫色水晶
      g.save();
      g.translate(cx0, cy0); g.rotate(-0.25);
      const w = sz * 0.36, h = sz * 0.5;
      const sg2 = g.createLinearGradient(-w, -h, w, h);
      sg2.addColorStop(0, '#f1d9ff'); sg2.addColorStop(0.5, '#b37bff'); sg2.addColorStop(1, '#6a2fd6');
      g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -h * 0.2); g.lineTo(w * 0.55, h); g.lineTo(-w * 0.6, h * 0.85); g.lineTo(-w, -h * 0.25); g.closePath();
      g.fillStyle = sg2; g.fill();
      g.lineWidth = 2.5; g.strokeStyle = '#ffffff'; g.lineJoin = 'round'; g.stroke();
      g.beginPath(); g.moveTo(0, -h); g.lineTo(-w * 0.15, h * 0.2); g.lineTo(w * 0.55, h); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.5; g.stroke();
      g.restore();
    };

    const all = (rewardPop.items && rewardPop.items.length) ? rewardPop.items : [{ key: 'coin', name: '金币', count: rewardPop.coins || 0 }];
    const MAXC = 12;
    const items = all.length > MAXC ? all.slice(0, MAXC - 1).concat([{ key: 'more', name: '还有 ' + (all.length - MAXC + 1) + ' 种', count: 0 }]) : all;
    const n = items.length;
    const cols = n <= 4 ? n : (n <= 6 ? 3 : 4);
    const rows = Math.ceil(n / cols);
    const lastIn = 0.45 + (n - 1) * 0.07 + 0.25;
    const ready = rt > Math.max(0.5, Math.min(1.3, lastIn));

    // 暗底（点任意处：动画放完后关闭）
    g.save(); g.globalAlpha = fade; g.fillStyle = 'rgba(12, 22, 40, 0.74)'; g.fillRect(0, 0, W, H); g.restore();
    r.addBtn(0, 0, W, H, () => { if (ready) { rewardPop = null; ui.invalidate(); } });

    // 竖向排版：标题 → 宝箱 → 奖励格子 → 提示 → 按钮，整体居中
    const pcx = W / 2;
    const gap = 8;
    const cellW = Math.min(n === 1 ? 92 : 74, Math.floor((W - 36 - gap * (cols - 1)) / cols));
    const cellH = cellW + 22;
    const chestSz = n > 8 ? 104 : 128;
    const titleH = 48;
    const gridH = rows * cellH + (rows - 1) * 12;
    const totalH = titleH + 6 + chestSz + 18 + gridH + 26 + 50;
    const top = Math.max(off + 58, Math.round((H - totalH) / 2));
    const titleY = top + titleH / 2;
    const chestY = top + titleH + 6;
    const chestCy = chestY + chestSz * 0.5;
    const gridY = chestY + chestSz + 18;

    // 旋转光芒（从宝箱中心发出）+ 光晕
    g.save();
    g.globalAlpha = fade;
    g.translate(pcx, chestCy);
    g.rotate(el * 0.5);
    const rayR = Math.max(W, H) * 0.7;
    for (let i = 0; i < 16; i++) {
      g.rotate((PI * 2) / 16);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-20, -rayR); g.lineTo(20, -rayR); g.closePath();
      g.fillStyle = i % 2 ? 'rgba(255, 214, 92, 0.22)' : 'rgba(255, 255, 255, 0.07)';
      g.fill();
    }
    g.restore();
    g.save();
    g.globalAlpha = fade;
    const halo = g.createRadialGradient(pcx, chestCy, 4, pcx, chestCy, chestSz * 0.95);
    halo.addColorStop(0, 'rgba(255, 226, 130, 0.75)'); halo.addColorStop(1, 'rgba(255, 226, 130, 0)');
    g.fillStyle = halo; g.beginPath(); g.arc(pcx, chestCy, chestSz * 0.95, 0, PI * 2); g.fill();
    g.restore();

    // 大标题「恭喜获得」
    const ts = backOut(rt / 0.35);
    if (ts > 0.01) {
      g.save();
      g.translate(pcx, titleY); g.scale(ts, ts);
      g.font = '900 36px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 8; g.strokeStyle = NAVY;
      g.strokeText('恭喜获得', 0, 5); g.fillStyle = NAVY; g.fillText('恭喜获得', 0, 5);
      g.strokeText('恭喜获得', 0, 0);
      const tg = g.createLinearGradient(0, -18, 0, 18);
      tg.addColorStop(0, '#fff3a6'); tg.addColorStop(1, '#ffc93a');
      g.fillStyle = tg; g.fillText('恭喜获得', 0, 0);
      g.restore();
    }

    // 打开的宝箱：从上面落下来，之后轻轻浮动
    const drop = clamp01((rt - 0.08) / 0.32);
    const dropY = (1 - backOut(drop)) * -40;
    const bob = Math.sin(el * 3.0) * 3;
    const ci = chestImg(rewardPop.id || 'wood', true, false);
    if (ci && drop > 0) {
      g.save(); g.globalAlpha = clamp01(drop * 2);
      g.drawImage(ci, pcx - chestSz / 2, chestY + dropY + bob, chestSz, chestSz);
      g.restore();
    }
    [[pcx - chestSz * 0.62, chestY + chestSz * 0.2, 9, 0.9], [pcx + chestSz * 0.6, chestY + chestSz * 0.12, 11, 2.4],
     [pcx + chestSz * 0.5, chestY + chestSz * 0.82, 7, 4.0], [pcx - chestSz * 0.52, chestY + chestSz * 0.78, 6, 1.6]]
      .forEach(([x, y, rr, ph]) => star(x, y, rr, fade * (0.3 + 0.7 * Math.abs(Math.sin(el * 2.6 + ph)))));

    // 奖励：没有底框，图标 + 数量 + 名字
    for (let i = 0; i < n; i++) {
      const it = items[i];
      const row = Math.floor(i / cols), col = i % cols;
      const inRow = Math.min(cols, n - row * cols);
      const rowW = inRow * cellW + (inRow - 1) * gap;
      const x = pcx - rowW / 2 + col * (cellW + gap), y = gridY + row * (cellH + 12);
      const t0i = rt - 0.45 - i * 0.07;
      const ap = backOut(t0i / 0.28);
      if (ap <= 0.01) continue;
      const icx = x + cellW / 2, icy = y + cellW / 2;
      g.save();
      g.translate(icx, icy); g.scale(ap, ap); g.translate(-icx, -icy);
      if (it.key === 'more') {
        r.drawText('···', icx, icy, { size: 26, weight: '900', color: '#ffffff', align: 'center' });
      } else {
        if (it.key === 'outfit') { const rr = outfitRar(it.id); if (rr) { const bs = Math.round(cellW * 0.98); rrPath(g, icx - bs / 2, icy - bs / 2, bs, bs, Math.round(bs * 0.2)); g.fillStyle = rr.st; g.fill(); } }   // 衣服等级底色
        const im = iconOf(it.key, it.id);
        const isz = Math.round(cellW * (it.key === 'coin' ? 0.72 : 0.98));
        if (im) { try { g.drawImage(im, icx - isz / 2, icy - isz / 2, isz, isz); } catch (e) {} }
        else if (it.key.indexOf('frag_') === 0) shard(icx, icy, isz);
        if (it.count > 1 || it.key === 'coin') {
          const cntVal = it.key === 'coin' ? Math.round((it.count || 0) * clamp01(t0i / 0.7)) : (it.count || 0);
          const ct = '×' + cntVal;
          const fs = cellW < 66 ? 11 : 12.5;
          g.save(); g.font = '900 ' + fs + 'px sans-serif';
          const bw = Math.max(26, g.measureText(ct).width + 12);
          g.restore();
          const bh = fs + 8, bx = Math.min(x + cellW - bw + 6, x + cellW + 2 - bw), by = y + cellW - bh + 2;
          pill(g, bx, by, bw, bh, '#ff5384', '#ffffff', 2, 0);
          r.drawText(ct, bx + bw / 2, by + bh / 2 + 0.5, { size: fs, weight: '900', color: '#ffffff', align: 'center' });
        }
      }
      g.restore();
      // 名字：白字 + 深色描边，暗底上也看得清
      g.save();
      g.globalAlpha = clamp01(ap);
      g.font = '900 12px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 3.5; g.strokeStyle = 'rgba(10,18,34,0.9)';
      g.strokeText(it.name, icx, y + cellW + 12, cellW + gap);
      g.fillStyle = '#ffffff'; g.fillText(it.name, icx, y + cellW + 12, cellW + gap);
      g.restore();
    }

    // 提示 + 按钮
    const hintY = gridY + gridH + 16;
    if (ready) r.drawText('点击任意处继续', pcx, hintY, { size: 12, weight: '800', color: 'rgba(207,224,255,' + (0.55 + 0.45 * Math.abs(Math.sin(el * 2))) + ')', align: 'center' });
    const okW = Math.min(190, W - 120), okH = 44, okX = pcx - okW / 2, okY = hintY + 14;
    const bs = backOut((rt - 0.5) / 0.3);
    if (bs > 0.01) {
      g.save();
      g.translate(pcx, okY + okH / 2); g.scale(bs, bs); g.translate(-pcx, -(okY + okH / 2));
      ybtn(g, okX, okY, okW, okH, 22);
      r.drawText(n > 1 ? '全部收下' : '开心收下', pcx, okY + okH / 2 + 1, { size: 17, weight: '900', color: '#3a2a10', align: 'center' });
      g.restore();
    }
    if (ready) {
      r.addBtn(okX, okY, okW, okH + 5, () => {
        rewardPop = null;
        ui.invalidate();
      });
    }
  }
  return H;
}

// nwChestSwipe：没点在按钮上的触摸 —— 横向滑动超过 40 像素就切换宝箱（往左滑 = 下一个，往右滑 = 上一个）
// nwChestSlide：拖动时宝箱跟手；松手后 0.26 秒缓动到位（够 40 像素就切换，不够就弹回）
let swipe = null, slideAnim = null, slideTimer = null, lastSpan = 300;
function slideOffset() {
  if (swipe && swipe.drag) return swipe.dx;
  if (!slideAnim) return 0;
  const t = Math.min(1, (Date.now() - slideAnim.t0) / slideAnim.dur);
  if (t >= 1) { slideAnim = null; return 0; }
  return slideAnim.from * Math.pow(1 - t, 3);
}
function slideKick() {
  clearInterval(slideTimer);
  slideTimer = setInterval(() => {
    ui.invalidate();
    if (!slideAnim && !(swipe && swipe.drag)) { clearInterval(slideTimer); slideTimer = null; }
  }, 16);
}
function onPointer(kind, x, y) {
  if (poolOpen && !openAnim && !rewardPop) {
    if (kind === 'start') { poolDrag = { y, s0: poolScroll }; return; }
    if (kind === 'move' && poolDrag) {
      poolScroll = Math.max(0, Math.min(poolMaxScroll, poolDrag.s0 + (poolDrag.y - y)));
      ui.invalidate();
      return;
    }
    poolDrag = null;
    return;
  }
  if (kind === 'start') { swipe = (openAnim || rewardPop) ? null : { x, y, dx: 0, drag: false }; if (swipe) slideAnim = null; return; }
  if (!swipe) return;
  const dx = x - swipe.x, dy = y - swipe.y;
  if (kind === 'move') {
    if (!swipe.drag && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { swipe.drag = true; slideKick(); }
    if (swipe.drag) { swipe.dx = Math.max(-lastSpan, Math.min(lastSpan, dx)); ui.invalidate(); }
    return;
  }
  const was = swipe; swipe = null;
  if (!was.drag) return;
  if (kind === 'end' && Math.abs(was.dx) >= 40 && !openAnim && !rewardPop) {
    const dir = was.dx < 0 ? 1 : -1;
    data.sel = (data.sel + dir + CHESTS.length) % CHESTS.length;
    saveData();
    slideAnim = { from: was.dx + dir * lastSpan, t0: Date.now(), dur: 260 };
  } else {
    slideAnim = { from: was.dx, t0: Date.now(), dur: 200 };
  }
  slideKick(); ui.invalidate();
}
const view = { id: 'toilet-chest', chrome: 'none', render, onPointer };

function open() {
  data = loadData();
  t0 = Date.now();
  openAnim = null;
  rewardPop = null;
  poolOpen = false;
  ui.open(view);
  srvLoad();
  clearInterval(tickTimer);
  tickTimer = setInterval(() => {
    if (!ui.isOpen('toilet-chest')) { clearInterval(tickTimer); tickTimer = null; return; }
    ui.invalidate();
  }, 50);
}

function close() {
  clearInterval(tickTimer); tickTimer = null;
  openAnim = null; rewardPop = null;
  if (ui.isOpen('toilet-chest')) ui.close();
  try { if (G.__nwBoxWallet && G.__nwBoxWallet.refresh) G.__nwBoxWallet.refresh(); } catch (e) {}
}

function badge() {
  const now = Date.now();
  let n = 0;
  CHESTS.forEach((c) => {
    if (data.inv[c.id] > 0 && data.unlock[c.id] && data.unlock[c.id] <= now) n++;
  });
  return n;
}

function grant(id, count = 1) {
  if (!data.inv || data.inv[id] === undefined) return;
  data.inv[id] += Math.max(1, Math.floor(count));
  saveData();
  ui.invalidate();
}

G.__nwBoxUI = { open, close, badge, grant };
// ---------- 跑酷路上捡宝箱（game-core 的 __nwTcTick / __nwTcGet 调用）----------
const runPick = { left: null, at: 0, loading: false };
function pickPrime(force) {
  const A = acct();
  if (!A || !A.user || !A.user()) { runPick.left = null; return; }
  if (runPick.loading || (!force && Date.now() - runPick.at < 60000)) return;
  runPick.loading = true;
  A.api('tchest').then((d) => {
    runPick.loading = false; runPick.at = Date.now(); runPick.left = (d && d.pickLeft) || null;
    try { if (!data) data = loadData(); applySrv(d); } catch (e) {}
  }, () => { runPick.loading = false; });
}
G.__nwTchestRun = {
  prime: pickPrime,
  can(id) { const A = acct(); return !!(A && A.user && A.user() && runPick.left && runPick.left[id] > 0); },
  reserve(id) { if (runPick.left && runPick.left[id] > 0) runPick.left[id] -= 1; },
  name(id) { const c = CHESTS.find((x) => x.id === id); return c ? c.name : '奶桶'; },
  pick(id) {
    const A = acct();
    if (!A || !A.user || !A.user()) return;
    A.api('tchestpick', { id }).then((d) => {
      if (d && d.pickLeft) runPick.left = d.pickLeft;
      try { if (!data) data = loadData(); applySrv(d); } catch (e) {}
    }, (e) => { toast((e && e.message) || '奶桶没存上'); });
  },
};
try { setTimeout(() => pickPrime(true), 3000); } catch (e) {}



})();
