/* 奶蛙小窝 0.10.183 · NaiwaSocialVisit：去好友的小窝看看、逗好友家的奶蛙
 *
 * 只读拜访：用自己这台设备的房间和奶蛙模型，“临时”换成好友小窝快照里的样子，离开时全部还原，自己的存档一点不改：
 *   穿搭   NaiwaNest.preview(好友的 look)（小窝试穿同一条路，不写存档）→ 离开时 NaiwaNest.preview(null)
 *   软装   NaiwaNestDecor.want(好友的软装) → 离开时 NaiwaNest.refresh()（按自己的 naiwa-nest-v1 摆回去）
 *   气泡   包一层 NaiwaNest.bubbleSkin，拜访期间主页台词气泡用好友的气泡皮肤
 *   宠物   自己的宠物组 naiwa-pets 拜访期间强制不显示；好友在小窝的宠物（最多 2 只）用 NaiwaPets.petModel 现做，放在同样的两个位置
 *   逗它   全屏透明的接触层挡在画布上面：手指点奶蛙走 NaiwaTalk.poke(x, y)（talk.js 的戳一戳效果，不经过游戏原来的点击，
 *          所以不会给自己的奶蛙加亲密度 / 心情），放屁、奶油派、小水枪直接调 NaiwaTalk 的效果。
 * 每个动作通过 adapter.visit.act 记一次（好友那边的来访记录，亲密度每天有上限）；发奖只认收据（NaiwaSocialStore.pay）。
 * 切换底栏页签、打开别的界面、页面藏到后台都会自动回家。
 */
(function () {
  'use strict';
  if (window.NaiwaSocialVisit) return;
  var CFG = window.NaiwaSocialConfig;
  var H = function () { return window.NaiwaHost; };
  var C = function () { return window.NaiwaSocialCard; };
  var V = { on: false, uid: '', nest: null, group: null, ents: [], ownPets: null, ownVis: true, origSkin: null, origFrame: null, sent: {}, tally: {}, layer: null, opt: null, squirt: false, t0: 0 };
  var SPOTS = [[-0.85, 1.7], [1.15, 1.5]], PET_SCALE = 1.15;
  var ICON = {
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5M6.5 10v8.5h11V10" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M10.2 18.5v-4.2h3.6v4.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    poke: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v3.5c0 3.6-2.4 6-6 6-2.6 0-4-1.2-5.4-3.4L5 14.6a1.5 1.5 0 0 1 2.5-1.6L9 15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    fart: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="14" r="4" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="15" cy="11" r="3.2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="18.5" cy="16.5" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    pie: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 13.5h17l-1.6 4.5H5.1z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M5 13.5c.4-3.4 3.4-6 7-6s6.6 2.6 7 6" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="6" r="1.6" fill="currentColor"/></svg>',
    squirt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5h9l2-2h3.5v4H15l-1 1H9.5L8 17H5.5l1-3.5H4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M20 7.5c1 .8 1 2.2 0 3M21.5 6c1.8 1.5 1.8 4.5 0 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.5h14v10H10l-4 3.5v-3.5H5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 9.5h7M8.5 12.5h4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return C().esc(s); }
  function toast(t) { var h = H(); if (h) h.toast(t); }

  // ---------------------------------------------------------------- 气泡皮肤（好友选的；auto 时跟着好友穿的星月礼装配色）
  var SKIN_OF = { prince: 'astral-sapphire', opera: 'astral-crimson', opal: 'astral-opal' };
  function friendSkin() {
    var n = V.nest; if (!n) return '';
    var b = (n.owner && n.owner.bubble) || n.look.bubble || '';
    if (b && b !== 'auto' && /^(social|nest|astral)-[a-z]+$/.test(b)) return b;
    if (n.look.couture === 'astral') return SKIN_OF[n.look.chroma] || 'astral-sapphire';
    return '';
  }

  // ---------------------------------------------------------------- 3D：好友的宠物、藏起自己的宠物
  function frame(dt, sc, cam, mdl, T) {
    if (!V.on || !sc || !T) return;
    var own = sc.getObjectByName('naiwa-pets');
    if (own && V.ownPets !== own) {
      unhideOwn();
      V.ownPets = own; V.ownVis = own.visible;
      Object.defineProperty(own, 'visible', { configurable: true, get: function () { return false; }, set: function (v) { V.ownVis = v; } });
    }
    if (!V.group) { V.group = new T.Group(); V.group.name = 'naiwa-visit-pets'; }
    if (V.group.parent !== sc) sc.add(V.group);
    if (!V.ents.length && V.nest.pets.length && !V.petTried) buildPets();
    var t = (performance.now() - V.t0) / 1000;
    V.ents.forEach(function (e, i) {
      if (!e.m || !e.m.root) return;
      // 不是正式模型（还在加载）：每秒看一次，加载好了换上
      if (!e.m.glb && t - e.chk > 1) { e.chk = t; swapGlb(e); }
      var a = t * 0.6 + i * 2.1, r = 0.18;
      var x = e.home[0] + Math.sin(a) * r, z = e.home[1] + Math.sin(a * 0.7) * r * 0.6;
      e.m.root.position.set(x, 0, z);
      e.m.root.rotation.y = Math.atan2(Math.cos(a) * r, Math.cos(a * 0.7) * r * 0.42) * 0.5 + 0.2;
      if (e.m.pivot) { e.m.pivot.position.y = Math.abs(Math.sin(t * 3.2 + i)) * 0.06 + (e.hop || 0); e.m.pivot.rotation.z = Math.sin(t * 2 + i) * 0.06; }
      if (e.hop > 0) e.hop = Math.max(0, e.hop - (dt || 0.016) * 1.6);
    });
  }
  function makePet(p) {
    try { return window.NaiwaPets && NaiwaPets.petModel ? NaiwaPets.petModel(p.id, { color: p.skin || 'base' }) : null; } catch (e) { return null; }
  }
  function buildPets() {
    if (!window.NaiwaPets || !NaiwaPets.kit || !NaiwaPets.kit()) return;     // 小窝还没画过：下一帧再试
    V.petTried = true;
    V.nest.pets.slice(0, 2).forEach(function (p, i) {
      var m = makePet(p); if (!m || !m.root) return;
      m.root.scale.setScalar(PET_SCALE);
      V.group.add(m.root);
      V.ents.push({ p: p, m: m, home: SPOTS[i] || SPOTS[0], chk: 0, hop: 0 });
    });
  }
  function swapGlb(e) {
    var m = makePet(e.p); if (!m || !m.root || !m.glb) return;
    try { if (e.m.root.parent) e.m.root.parent.remove(e.m.root); } catch (x) {}
    m.root.scale.setScalar(PET_SCALE); V.group.add(m.root); e.m = m;
  }
  function unhideOwn() {
    var g = V.ownPets; if (!g) return;
    try { delete g.visible; g.visible = V.ownVis; } catch (e) {}
    V.ownPets = null;
  }
  function clear3d() {
    unhideOwn();
    if (V.group) { try { if (V.group.parent) V.group.parent.remove(V.group); } catch (e) {} V.group.clear && V.group.clear(); }
    V.group = null; V.ents = []; V.petTried = false;
  }

  // ---------------------------------------------------------------- 动作：本地效果 + 记一次（同类动作 1.5 秒内只上报一次）
  function report(act) {
    V.tally[act] = (V.tally[act] || 0) + 1;
    var t = Date.now(); if (t - (V.sent[act] || 0) < 1500) return;
    V.sent[act] = t;
    var A = window.NaiwaSocial && NaiwaSocial.adapter; if (!A) return;
    var uid = V.uid;
    A.visit.act(uid, act).then(function (r) {
      if (!r || !r.ok) return;
      if (r.receipt) {
        var pr = window.NaiwaSocialStore.pay(r.receipt);
        if (pr.ok && !pr.dup) toast('拜访小礼：饼干 +' + ((pr.got && pr.got.cookies) | 0));
      }
      if (r.pts > 0 && V.on && V.uid === uid) bondTip(r.pts);
    });
  }
  function bondTip(n) {
    var b = V.layer && $('.sv-bond-tip', V.layer); if (!b) return;
    b.textContent = '亲密度 +' + n; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  }
  function talk() { return window.NaiwaTalk || null; }
  function doAct(act) {
    var T = talk(); if (!T) return;
    if (act === 'fart') T.fart();
    else if (act === 'pie') T.pie();
    else if (act === 'squirt') {             // 点一下滋 1.6 秒；按住一直滋（最多 4 秒，talk.js 自己会停）
      squirtOn(1600);
    }
    V.ents.forEach(function (e) { e.hop = 0.25; });
    report(act);
  }
  function squirtOn(ms) {
    var T = talk(); if (!T) return;
    if (!V.squirt) { V.squirt = true; T.squirt(true); }
    clearTimeout(V.sqT);
    if (ms) V.sqT = setTimeout(squirtOff, ms);
  }
  function squirtOff() {
    clearTimeout(V.sqT);
    if (!V.squirt) return;
    V.squirt = false; try { talk().squirt(false); } catch (e) {}
  }
  function onCatch(ev) {
    if (!V.on || !ev.isPrimary || (ev.button != null && ev.button !== 0)) return;
    ev.preventDefault();
    var T = talk(); if (!T || !T.poke) return;
    var hit = T.poke(ev.clientX, ev.clientY);
    if (hit !== false) report('poke');
  }

  // ---------------------------------------------------------------- 界面
  function buildLayer() {
    var n = V.nest, o = n.owner || {}, lv = o.level || { name: '' };
    var L = el('div', 'sv-layer');
    L.setAttribute('role', 'region'); L.setAttribute('aria-label', esc(o.name) + ' 的小窝');
    L.innerHTML =
      '<div class="sv-catch" aria-hidden="true"></div>' +
      '<div class="sv-top">' +
        '<button type="button" class="sv-home" aria-label="回自己的小窝">' + ICON.home + '<span>回家</span></button>' +
        '<div class="sv-who"><img alt="" src="' + C().emoteUrl(o.avatar) + '"><div><b>' + esc(o.name) + ' 的小窝</b><small>' + esc(lv.name || '') + (n.visitorsToday ? ' · 今天来了 ' + n.visitorsToday + ' 位客人' : '') + '</small></div></div>' +
      '</div>' +
      '<p class="sv-hint">点它戳一戳，或者用下面的小把戏逗逗它</p>' +
      '<span class="sv-bond-tip" aria-live="polite"></span>' +
      '<div class="sv-bar">' +
        '<button type="button" data-act="fart">' + ICON.fart + '<span>放屁</span></button>' +
        '<button type="button" data-act="pie">' + ICON.pie + '<span>奶油派</span></button>' +
        '<button type="button" data-act="squirt">' + ICON.squirt + '<span>小水枪</span></button>' +
        '<button type="button" data-act="note" class="sv-note-btn">' + ICON.note + '<span>留言</span></button>' +
      '</div>';
    $('.sv-catch', L).addEventListener('pointerdown', onCatch);
    $('.sv-home', L).addEventListener('click', function () { exit('home'); });
    // 小水枪：按住一直滋，松手停（和自己小窝里的一样）；键盘 / 读屏用 click 走点一下
    var sq = $('[data-act="squirt"]', L), held = 0;
    sq.addEventListener('pointerdown', function (ev) {
      if (!ev.isPrimary) return;
      held = performance.now();
      try { sq.setPointerCapture(ev.pointerId); } catch (e) {}
      squirtOn(4000); V.ents.forEach(function (e) { e.hop = 0.25; }); report('squirt');
    });
    var up = function () { if (!held) return; var long = performance.now() - held > 350; held = -1; if (long) squirtOff(); else squirtOn(1600); };
    sq.addEventListener('pointerup', up); sq.addEventListener('pointercancel', up);
    sq.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    L.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-act]'); if (!b) return;
      var a = b.dataset.act;
      if (a === 'squirt' && held) { held = 0; return; }   // 指针已经处理过了
      if (a === 'note') { if (V.opt && V.opt.note) V.opt.note(V.uid, o); return; }
      doAct(a);
    });
    return L;
  }

  // ---------------------------------------------------------------- 进 / 出
  // nest = adapter.visit.snapshot(uid) 的 nest；opt = {note(uid, owner), onExit(why, tally)}
  function enter(uid, nest, opt) {
    if (V.on) exit('switch');
    var h = H(); if (!h || !nest) return false;
    if (window.NaiwaNest && NaiwaNest.isOpen && NaiwaNest.isOpen()) NaiwaNest.close();
    if (h.currentTab() !== 'companion') { var b = $('.bottom-nav [data-tab="companion"]'); if (b) b.click(); }
    if (h.mode() && h.mode() !== 'habit') return false;
    var lk = nest.look || {};
    nest.look = { outfit: lk.outfit || null, hat: lk.hat || null, trail: lk.trail || null, couture: lk.couture === 'astral' || lk.couture === 'keeper' ? lk.couture : null, chroma: lk.chroma || lk.variant || 'prince', bubble: lk.bubble || 'auto' };
    nest.pets = Array.isArray(nest.pets) ? nest.pets.filter(function (p) { return p && /^[a-z]{2,12}$/.test(p.id || ''); }).slice(0, 2) : [];
    nest.decor = nest.decor && typeof nest.decor === 'object' ? nest.decor : {};
    V.on = true; V.uid = uid; V.nest = nest; V.opt = opt || {}; V.sent = {}; V.tally = {}; V.t0 = performance.now(); V.squirt = false;
    // 外观、软装
    try { NaiwaNest.preview(nest.look); } catch (e) {}
    try {
      var map = {}; ['curtain', 'rug', 'bunting', 'lamp', 'pouf'].forEach(function (k) { if (nest.decor[k] && window.NaiwaNestConfig && NaiwaNestConfig.decor.some(function (d) { return d.id === nest.decor[k]; })) map[k] = nest.decor[k]; });
      if (window.NaiwaNestDecor) NaiwaNestDecor.want(map, true);
    } catch (e) {}
    // 泥点 / 奶油（naiwa-mud-v1 是自己奶蛙身上的）：拜访期间奶油派不往自己身上糊、小水枪不冲自己的泥点
    var NB = window.NaiwaBath;
    if (NB && NB.dirt && !V.dirt) {
      V.dirt = { add: NB.dirt.add, wash: NB.dirt.washScreen };
      NB.dirt.add = function () {};
      NB.dirt.washScreen = function () { return { hit: false, region: -1, removed: 0 }; };
    }
    // 台词气泡
    if (window.NaiwaNest && !V.origSkin) { V.origSkin = NaiwaNest.bubbleSkin; NaiwaNest.bubbleSkin = function () { return V.on ? friendSkin() : V.origSkin.apply(this, arguments); }; }
    // 每帧（room.js 调 NaiwaNest.frame）
    if (window.NaiwaNest && !V.origFrame) {
      V.origFrame = NaiwaNest.frame;
      NaiwaNest.frame = function (dt, sc, cam, mdl, T) { V.origFrame.apply(this, arguments); try { frame(dt, sc, cam, mdl, T); } catch (e) { try { console.warn('[visit] frame', e); } catch (x) {} } };
    }
    document.documentElement.classList.add('nw-visit');
    V.layer = buildLayer();
    document.body.appendChild(V.layer);
    var nm = (nest.owner && nest.owner.name) || '好友';
    setTimeout(function () { if (V.on && H()) H().say('这里是' + nm + '的小窝～'); }, 500);
    return true;
  }
  function exit(why) {
    if (!V.on) return;
    V.on = false;
    clearTimeout(V.sqT);
    try { if (V.squirt && talk()) talk().squirt(false); } catch (e) {}
    V.squirt = false;
    clear3d();
    try { NaiwaNest.preview(null); } catch (e) {}
    try { NaiwaNest.refresh(); } catch (e) {}
    if (V.dirt && window.NaiwaBath && NaiwaBath.dirt) { NaiwaBath.dirt.add = V.dirt.add; NaiwaBath.dirt.washScreen = V.dirt.wash; }
    V.dirt = null;
    if (V.origSkin) { NaiwaNest.bubbleSkin = V.origSkin; V.origSkin = null; }
    if (V.origFrame) { NaiwaNest.frame = V.origFrame; V.origFrame = null; }
    document.documentElement.classList.remove('nw-visit');
    if (V.layer) { V.layer.remove(); V.layer = null; }
    var tally = V.tally, uid = V.uid, cb = V.opt && V.opt.onExit;
    V.nest = null; V.uid = ''; V.opt = null;
    if (cb) try { cb(why, tally, uid); } catch (e) {}
  }
  // 自动回家：换页签、打开原来的弹出页、进别的玩法、页面藏到后台
  setInterval(function () {
    if (!V.on) return;
    var h = H(); if (!h) return;
    if (h.currentTab() !== 'companion') return exit('tab');
    if (h.mode() && h.mode() !== 'habit') return exit('mode');
    var sb = $('#sheetBackdrop'); if (sb && !sb.hidden) return exit('sheet');
    if (window.NaiwaNest && NaiwaNest.isOpen && NaiwaNest.isOpen()) return exit('nest');
  }, 400);
  document.addEventListener('visibilitychange', function () { if (document.hidden && V.on) exit('hidden'); });

  window.NaiwaSocialVisit = {
    version: '0.1.0', enter: enter, exit: exit,
    active: function () { return V.on ? V.uid : ''; },
    state: function () { return { on: V.on, uid: V.uid, pets: V.ents.map(function (e) { return { id: e.p.id, glb: !!(e.m && e.m.glb) }; }), skin: V.on ? friendSkin() : '', tally: V.tally, ownHidden: !!V.ownPets }; }
  };
})();
