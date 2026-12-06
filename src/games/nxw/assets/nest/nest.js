/* 奶蛙小窝 0.10.180 · NaiwaNest：重做的「小窝」页（衣帽间 + 装扮小家）
 *
 * 点底栏“小窝”时游戏照常打开它原来的「布置小窝」面板（#sheetBackdrop.k-studio-open），这一页盖在上面：
 *   原面板留着但藏起来，游戏的状态（面板开着、奶蛙不乱跑）和原来一样；买家具、摆放、摇一摇、建设都去点原面板里的按钮，规则不复制。
 *   “原布置面板”按钮把原面板露出来（建设、锻造等还在那里）。
 * 上面 58% 是真实的 3D 小窝：镜头和奶蛙朝向只在画之前改、画完还原（room.js 调 NaiwaNest.frame / restore），游戏逻辑读到的始终是自己的值。
 *   衣帽间：推近全身特写，左右滑动转奶蛙 360°；装扮小家：拉远俯一点看整个房间。
 * 下面 42% 是抽屉。原衣柜物品的拥有和穿戴写原存档字段（outfitEquipped / equipped / cosmeticEquipped），典藏、气泡、软装在 naiwa-nest-v1。
 * 穿着典藏套装时，原来的衣服和帽子只在画面上藏起来（包一层 char.setEquipment），存档里的穿搭不变，脱下就回来。
 * 0.10.181：换装不再卡。典藏、森灵服、软装由 NaiwaWarm 在后台分帧准备并常驻；没准备好时用纯 CSS 的“星光棉花糖换装云雾”兜底（见 dressFx）。
 */
(function () {
  'use strict';
  if (window.NaiwaNest) return;
  var CFG = window.NaiwaNestConfig, S = window.NaiwaNestStore, D = window.NaiwaNestDecor;
  if (!CFG || !S || !D) return;
  var H = function () { return window.NaiwaHost; };
  var html = document.documentElement;

  // ================================================================ 小工具
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, htmlStr) { var e = document.createElement(tag); if (cls) e.className = cls; if (htmlStr != null) e.innerHTML = htmlStr; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function reduced() { var h = H(); return !!(h && h.reduced && h.reduced()); }
  function toast(t) { var h = H(); if (h) h.toast(t); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  // 轻轻的“啵”（WebAudio 合成；跟随游戏的声音开关）
  function blip(f0, f1, dur, vol, type) {
    var h = H(), a = h && h.audio && h.audio(); if (!a) return;
    try {
      var c = a.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.out); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function popSound(k) { blip(520 + (k || 0) * 60, 980 + (k || 0) * 80, 0.16, 0.1, 'triangle'); }

  // ================================================================ 穿搭（look）
  // look = {outfit, hat, trail, couture, chroma, bubble}
  function wardrobe() { var h = H(); return h && h.wardrobe ? h.wardrobe() : null; }
  function realLook() {
    var d = H().data(), w = wardrobe(), s = S.load(), L = { outfit: null, hat: null, trail: null, couture: null, chroma: 'prince', bubble: s.bubble || 'auto' };
    if (!d || !w) return L;
    L.outfit = d.outfitEquipped || null;
    try { L.hat = w.slot(d, 'hat') || null; L.trail = w.slot(d, 'trail') || null; } catch (e) {}
    if (s.worn && S.owned('c:' + s.worn.id)) { L.couture = s.worn.id; L.chroma = s.worn.chroma || 'prince'; }
    return L;
  }
  function sameLook(a, b) { return a && b && a.outfit === b.outfit && a.hat === b.hat && a.trail === b.trail && a.couture === b.couture && a.chroma === b.chroma && a.bubble === b.bubble; }
  function ownedPart(kind, v) {
    if (v == null || v === 'auto' || v === 'default') return true;
    if (kind === 'couture') return S.owned('c:' + v);
    if (kind === 'chroma') return S.chromaOwned(v);
    if (kind === 'bubble') return S.owned('b:' + v);
    return S.owned('o:' + v);
  }
  // 画出来用的存档副本：典藏套装穿着时藏起原来的衣服和帽子
  function equipCopy(L) {
    var d = H().data(), w = wardrobe();
    var c = JSON.parse(JSON.stringify(d));
    c.outfitEquipped = L.outfit || null;
    if (c.equipped) c.equipped.hat = null;
    if (c.cosmeticEquipped) { c.cosmeticEquipped.hat = null; c.cosmeticEquipped.trail = null; }
    try { if (L.hat) c = w.apply(c, L.hat); if (L.trail) c = w.apply(c, L.trail); } catch (e) {}
    c.outfitEquipped = L.outfit || null;
    if (L.couture) strip(c);
    return c;
  }
  function strip(c) {
    c.outfitEquipped = null;
    if (c.equipped) c.equipped.hat = null;
    if (c.cosmeticEquipped) c.cosmeticEquipped.hat = null;
    return c;
  }
  var equipOverride = null, charWrapped = null;
  function wrapChar() {
    var h = H(), ch = h && h.char && h.char();
    if (!ch || !ch.setEquipment || ch === charWrapped) return ch;
    var orig = ch.setEquipment;
    ch.setEquipment = function (d) {
      try {
        if (equipOverride) d = equipOverride;
        else if (d && realLook().couture) d = strip(JSON.parse(JSON.stringify(d)));
      } catch (e) {}
      return orig.call(this, d);
    };
    charWrapped = ch;
    return ch;
  }
  function couture(id, chroma) {
    var NC = window.NaiwaCouture; if (!NC || !NC.wear) return;
    var s = {}; try { s = NC.state() || {}; } catch (e) {}
    var changed = false;
    if (id === 'astral') { if (s.want !== 'astral' || s.variant !== chroma) { NC.wear('astral', chroma || 'prince'); changed = true; } }
    else if (id === 'keeper') { if (s.want !== 'keeper') { NC.wear('keeper'); changed = true; } }
    else if (s.want) { NC.wear(null); changed = true; }
    if (changed) dressFx(id);
  }

  // ================================================================ 0.10.181 换装不卡：后台预热 + 星光棉花糖换装云雾
  // 典藏礼装、森灵服和软装在主房间第一帧画完 1.5 秒后，用 NaiwaWarm 分帧在后台做好、编好着色器、藏着常驻；
  // 打开小窝 / 进装扮小家时把它们提到前面。点到还没准备好的衣服：卡片上走一道微光进度，奶蛙身前绽开一团纯 CSS 云雾，
  // 准备好的那一帧衣服出现，云雾往两边散开，奶蛙 Q 弹一下亮相；已经准备好的直接换上，只闪几颗小星星。
  var WARM = { started: false, roomBoost: false };
  function lowMem() { return !!(navigator.deviceMemory && navigator.deviceMemory <= 2); }
  function decorIds(theme) { return CFG.decor.filter(function (d) { return !theme || d.theme === theme; }).map(function (d) { return d.id; }); }
  function prewarmAll() {
    if (WARM.started) return;
    WARM.started = true;
    var NC = window.NaiwaCouture; if (!NC || !NC.prewarm) return;
    var worn = realLook().couture, order = worn === 'keeper' ? ['keeper', 'astral'] : ['astral', 'keeper'];
    if (lowMem()) order = worn ? [worn] : [];          // 内存很小的手机：只准备穿着的那件，别的等点到再做
    (function next(i) {
      if (i >= order.length) { if (!lowMem()) D.prewarm(decorIds(), 0); return; }
      NC.prewarm(order[i], 0);
      NC.onReady(order[i], function () { setTimeout(function () { next(i + 1); }, 400); });
    })(0);
  }
  function boostWarm(room) {
    var NC = window.NaiwaCouture;
    if (NC && NC.prewarm) { NC.prewarm('astral', 1); NC.prewarm('keeper', 1); }
    if (room && !WARM.roomBoost) { WARM.roomBoost = true; D.prewarm(decorIds(), 1); }
  }
  function warmingNow(id) { var NC = window.NaiwaCouture; return !!(NC && NC.ready && (id === 'astral' || id === 'keeper') && !NC.ready(id)); }
  var fog = { seq: 0, id: null, t0: 0, prog: 0, hideT: 0 };
  function dressFx(id) {
    if (!page.on || !layer) return;
    if (id && warmingNow(id)) { fogShow(id); return; }
    if (fog.id === 'look') return;                     // 普通衣服正在云雾后面穿，由 fogBuild 散开
    if (fog.id) fogPart(false);
    twinkle();
  }
  // 绽开云雾；id 是典藏 id，或 'look'（普通衣服在云雾后面现做），card 是要走微光的卡片
  function fogOpen(id, card) {
    var f = layer && $('.nest-fog', layer); if (!f) return 0;
    var seq = ++fog.seq, again = !!fog.id;
    fog.id = id; fog.card = card || null; fog.t0 = performance.now();
    clearTimeout(fog.hideT);
    f.hidden = false; f.classList.remove('part');
    if (!again) { f.classList.remove('bloom'); void f.offsetWidth; f.classList.add('bloom'); }
    placeFx(f, true);
    markWarm();
    return seq;
  }
  function fogShow(id) {
    var NC = window.NaiwaCouture, seq = fogOpen(id);
    if (!seq) return;
    NC.prewarm(id, 2);
    NC.onReady(id, function () {
      if (seq !== fog.seq) return;
      var left = Math.max(0, 350 - (performance.now() - fog.t0));     // 云雾至少开 0.35 秒，不一闪而过
      setTimeout(function () { if (seq === fog.seq) fogPart(true); }, left);
    });
  }
  function fogPart(reveal) {
    var f = layer && $('.nest-fog', layer); if (!f || !fog.id) return;
    fog.id = null; fog.seq++;
    f.classList.add('part');
    clearTimeout(fog.hideT);
    fog.hideT = setTimeout(function () { if (!fog.id) { f.hidden = true; f.classList.remove('part', 'bloom'); } }, 620);
    markWarm();
    if (reveal) { V.pop = reduced() ? null : { t0: performance.now() }; popSound(5); setTimeout(function () { popSound(7); }, 110); twinkle(); }
  }
  function twinkle() {
    var t = layer && $('.nest-twk', layer); if (!t || reduced()) return;
    t.hidden = false; t.classList.remove('go'); void t.offsetWidth; t.classList.add('go');
    placeFx(t, true);
    clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; t.classList.remove('go'); }, 760);
  }
  // 卡片上的微光进度：render() 会重画卡片，所以每次都按 fog.id 重新标
  var decorWait = {};                                // 软装还在准备：选择器 → 次数
  function markWarm() {
    if (!layer) return;
    $$('.nc-warm', layer).forEach(function (e) { e.remove(); });
    $$('.nc-warming', layer).forEach(function (e) { e.classList.remove('nc-warming'); });
    var list = [];
    if (fog.id === 'look') { if (fog.card) list.push([fog.card, -1]); }
    else if (fog.id) { var NC = window.NaiwaCouture; list.push(['[data-id="c:' + fog.id + '"]', NC && NC.progress ? NC.progress(fog.id) : 0]); }
    Object.keys(decorWait).forEach(function (s) { list.push([s, -1]); });
    list.forEach(function (it) {
      var c = $(it[0], layer); if (!c) return;
      c.classList.add('nc-warming');
      var w = el('span', 'nc-warm' + (it[1] < 0 ? ' nc-warm-any' : ''), '<i></i><b></b>');
      if (it[1] >= 0) w.style.setProperty('--p', it[1].toFixed(3));
      c.appendChild(w);
    });
  }
  function warmTick() {
    if (!fog.id || fog.id === 'look' || !layer) return;
    var NC = window.NaiwaCouture, p = NC && NC.progress ? NC.progress(fog.id) : 0;
    var w = $('[data-id="c:' + fog.id + '"] .nc-warm', layer); if (!w) { markWarm(); return; }
    w.style.setProperty('--p', p.toFixed(3));
  }
  setInterval(warmTick, 100);
  // 软装：没准备好的先在后台插队做好（卡片上走微光），好了再摆；最多等 3 秒
  function decorReady(ids, sel, fn) {
    var need = ids.filter(function (id) { return !(D.isWarm && D.isWarm(id)); });
    if (!need.length || !D.prewarm || !window.NaiwaWarm) { fn(); return; }
    D.prewarm(need, 2);
    decorWait[sel] = (decorWait[sel] || 0) + 1; markWarm();
    var t0 = performance.now();
    (function poll() {
      var done = need.every(function (id) { return D.isWarm(id); });
      if (!done && performance.now() - t0 < 3000) { requestAnimationFrame(poll); return; }
      if (!--decorWait[sel]) delete decorWait[sel];
      markWarm();
      if (page.on) fn();
    })();
  }
  // 云雾 / 星点放在奶蛙身前：脚到帽尖投影到屏幕上（只在镜头被小窝页接管时）
  function placeFx(e, force) {
    if (!e || e.hidden || !V.mdl) return;
    var m = V.mdl, a = project(m.position.x, 0.1, m.position.z), b = project(m.position.x, 5.5, m.position.z);
    if (!a || !b) return;
    var h = Math.max(80, a.y - b.y), w = h * 0.86, x = (a.x + b.x) / 2 - w / 2, y = b.y;
    var k = Math.round(x) + ',' + Math.round(y) + ',' + Math.round(w);
    if (!force && e._k === k) return;
    e._k = k;
    e.style.width = Math.round(w) + 'px'; e.style.height = Math.round(h) + 'px';
    e.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
  }
  // 亮相：奶蛙先压扁一点再弹高、来回两下停住（只改画出来的缩放，画完还原）
  function popFrame(mdl) {
    if (!V.pop || !mdl) return;
    var k = (performance.now() - V.pop.t0) / 620;
    if (k >= 1) { V.pop = null; return; }
    var amp = (1 - k) * (1 - k), w = Math.cos(k * Math.PI * 3.2);
    V.savedS = { m: mdl, s: mdl.scale.clone() };
    mdl.scale.set(mdl.scale.x * (1 + 0.07 * amp * w), mdl.scale.y * (1 - 0.12 * amp * w), mdl.scale.z * (1 + 0.07 * amp * w));
    mdl.updateMatrixWorld(true);
  }
  function renderLook(L, preview) {
    var ch = wrapChar(); if (!ch) return;
    equipOverride = preview ? equipCopy(L) : null;
    try { ch.setEquipment(preview ? equipOverride : H().data()); } catch (e) {}
    couture(L.couture, L.chroma);
  }
  // 把 look 里“已经拥有”的部分写进存档（没拥有的只是试穿）
  function commitOwned(L) {
    var d = H().data(), w = wardrobe(); if (!d || !w) return false;
    var R = realLook(), changed = false;
    if (H().session && H().session()) return false;
    if (L.outfit !== R.outfit && ownedPart('outfit', L.outfit)) { d.outfitEquipped = L.outfit || null; changed = true; }
    if (L.hat !== R.hat && ownedPart('hat', L.hat)) {
      if (L.hat) { var c1 = w.apply(d, L.hat); d.equipped = c1.equipped; d.cosmeticEquipped = c1.cosmeticEquipped; }
      else { if (d.equipped) d.equipped.hat = null; if (d.cosmeticEquipped) d.cosmeticEquipped.hat = null; }
      changed = true;
    }
    if (L.trail !== R.trail && ownedPart('trail', L.trail)) {
      if (L.trail) { var c2 = w.apply(d, L.trail); d.cosmeticEquipped = c2.cosmeticEquipped; }
      else if (d.cosmeticEquipped) d.cosmeticEquipped.trail = null;
      changed = true;
    }
    var st = S.load(), sChanged = false;
    if ((L.couture !== R.couture || (L.couture && L.chroma !== R.chroma)) && ownedPart('couture', L.couture) && (!L.couture || ownedPart('chroma', L.chroma))) {
      st.worn = L.couture ? { id: L.couture, chroma: L.chroma || 'prince' } : null; sChanged = true;
    }
    if (L.bubble !== R.bubble && ownedPart('bubble', L.bubble)) { st.bubble = L.bubble; sChanged = true; }
    if (changed && !H().commit()) { toast('没保存上，再试一次'); return false; }
    if (sChanged) S.save();
    return changed || sChanged;
  }

  // ================================================================ 镜头和奶蛙朝向（room.js 每帧调用）
  var V = { T: null, cam: null, mdl: null, view: null, pose: 'game', from: null, t: 1, dur: 0.85, active: false,
    saved: null, savedQ: null, shown: null, yaw: 0, yawV: 0, mixY: 0, home: false, cutin: false, lastPage: 'game', tmp: null };
  function setPose(p, dur) {
    if (V.pose === p) return;
    V.from = V.shown ? { p: V.shown.p.clone(), q: V.shown.q.clone(), fov: V.shown.fov } : null;
    V.pose = p; V.t = 0; V.dur = dur || (p === 'game' ? 0.7 : 0.9);
    if (window.NaiwaWarm && NaiwaWarm.hold) NaiwaWarm.hold(V.dur * 1000 + 120);    // 0.10.181：镜头推拉时后台预热先让开
  }
  function fracs() {
    var sc = $('#scene'), r = sc ? sc.getBoundingClientRect() : { top: 0, height: innerHeight };
    var top = 0.08, bot = 0.42;
    var tb = $('.nest-top'), dr = $('.nest-drawer');
    if (page.on && tb && dr && r.height > 0) {
      top = clamp((tb.getBoundingClientRect().bottom - r.top + 6) / r.height, 0.02, 0.3);
      bot = clamp((r.top + r.height - dr.getBoundingClientRect().top + 8) / r.height, 0.2, 0.6);
    }
    if (V.pose === 'cutin') { top = 0.23; bot = 0.11; }       // 上面留给典藏标题和台词气泡
    return { top: top, bot: bot };
  }
  function poseFor(name, camera, mdl) {
    var T = V.T, fr = fracs(), mx = mdl ? mdl.position.x : 0, mz = mdl ? mdl.position.z : 0, c, spanH, spanW, yaw, pitch, fov;
    if (name === 'ward') {
      var tall = page.look && (page.look.couture || page.look.hat) ? 5.75 : 5.0;
      if (page.on && page.mode === 'ward' && page.sub === 'bubble') tall += 0.6;
      c = new T.Vector3(mx, tall / 2 - 0.12, mz); spanH = tall + 0.35; spanW = 3.7; yaw = 0.07; pitch = -0.1; fov = camera.fov;   // 0.10.181：略微俯一点，镜头抬高，窗外能看到坡和树
    } else if (name === 'room') {
      c = new T.Vector3(-0.15, 3.55, -0.9); spanH = 7.6; spanW = 10.6; yaw = 0.0; pitch = -0.27; fov = 44;
    } else if (name === 'cutin') {
      c = new T.Vector3(mx, 2.95, mz); spanH = 6.4; spanW = 4.4; yaw = 0.3; pitch = 0.05; fov = 32;
    } else return null;
    var tanH = Math.tan(fov * Math.PI / 360), free = Math.max(0.25, 1 - fr.top - fr.bot);
    var d = Math.max(spanH / (2 * tanH * free), spanW / (2 * tanH * camera.aspect));
    // 装扮小家在宽屏上按高度退远时，左右会看出房间外（露出整片蓝底）。横向最多看 17 米宽（门在右边、右侧房间边更近，中心往左挪 1.2 米）：
    // 退不了那么远就近一点，房间上沿裁掉，地面和奶蛙保留（视野下沿固定在地板）
    if (name === 'room') {
      var dW = 17 / (2 * tanH * camera.aspect);
      if (dW < d) { var S = 2 * tanH * dW * free; c.y = Math.min(c.y, -0.25 + S / 2); c.x -= 1.2; d = dW; }
    }
    var q = new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'));
    var fwd = new T.Vector3(0, 0, -1).applyQuaternion(q), up = new T.Vector3(0, 1, 0).applyQuaternion(q);
    var yn = 1 - 2 * (fr.top + free / 2);
    var p = c.clone().addScaledVector(fwd, -d).addScaledVector(up, -yn * tanH * d);
    return { p: p, q: q, fov: fov, yaw: yaw };
  }
  function goHome(extra) { V.homeT = Math.round(V.yaw / (2 * Math.PI)) * 2 * Math.PI + (extra || 0); V.home = true; }
  function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function frame(dt, sc, camera, mdl, T) {
    if (!T || !camera) return;
    if (!V.T) { V.T = T; V.tmp = new T.Vector3(); D.init(T); V.view = camera.clone(); if (window.NaiwaWarm) NaiwaWarm.idle(prewarmAll); }
    V.cam = camera; V.mdl = mdl;
    var room = window.NaiwaRoom, swapping = true;
    // 软装：只在小窝里画（挂在房间组上）
    try { D.frame(dt, room && room.group ? room.group() : null, room && room.tint ? room.tint() : null, reduced()); } catch (e) { try { console.warn('[nest] decor', e); } catch (x) {} }
    if (!decorSynced && room && room.group && room.group()) { decorSynced = true; D.want(S.load().decor || {}, false); }
    // 镜头
    V.saved = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, far: camera.far };
    var target = V.pose === 'game' ? { p: V.saved.p, q: V.saved.q, fov: V.saved.fov } : poseFor(V.pose, camera, mdl);
    if (!target) target = { p: V.saved.p, q: V.saved.q, fov: V.saved.fov };
    if (V.t < 1) V.t = Math.min(1, V.t + dt / V.dur);
    if (V.pose === 'game' && V.t >= 1) { V.active = false; V.shown = null; V.saved = null; yawFrame(dt, mdl, false); return; }
    V.active = true;
    var e = reduced() ? 1 : ease(V.t), from = V.from || { p: V.saved.p, q: V.saved.q, fov: V.saved.fov };
    var P = from.p.clone().lerp(target.p, e);
    if (V.t < 1 && !reduced()) P.y += Math.sin(Math.PI * e) * (V.pose === 'room' ? 1.4 : 0.6);     // 微缩运镜：中途轻轻抬一下，像摇臂
    var Q = from.q.clone().slerp(target.q, e), F = from.fov + (target.fov - from.fov) * e;
    V.shown = { p: P, q: Q, fov: F };
    camera.position.copy(P); camera.quaternion.copy(Q);
    if (Math.abs(camera.fov - F) > 1e-3 || camera.far < 95) { camera.fov = F; camera.far = Math.max(camera.far, 95); camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld(true);
    // 拿来点击和投影的镜头副本
    V.view.position.copy(P); V.view.quaternion.copy(Q); V.view.fov = F; V.view.aspect = camera.aspect; V.view.near = camera.near; V.view.far = camera.far;
    V.view.updateProjectionMatrix(); V.view.updateMatrixWorld(true);
    yawFrame(dt, mdl, V.pose === 'ward' || V.pose === 'cutin');
    popFrame(mdl);
    try { D.pre(reduced()); } catch (e2) {}
    placeBubble();
    if (layer) { placeFx($('.nest-fog', layer), false); placeFx($('.nest-twk', layer), false); }
  }
  // 衣帽间 / 典藏降临：奶蛙面朝镜头，手指左右滑动转一圈（只改画出来的朝向）
  function yawFrame(dt, mdl, on) {
    V.mixY += ((on ? 1 : 0) - V.mixY) * (1 - Math.exp(-dt * 7));
    if (!on && V.mixY < 0.002) { V.mixY = 0; V.yaw = 0; V.yawV = 0; return; }
    if (!mdl || !V.T) return;
    if (!drag.on) { V.yaw += V.yawV * dt; V.yawV *= Math.exp(-dt * 3.2); }
    // 换了衣服 / 换了分类：慢慢转回正面（转过几圈也只回最近的正面）
    if (V.home && !drag.on) {
      var tgt = V.homeT, dy = tgt - V.yaw;
      V.yawV = 0; V.yaw += dy * (1 - Math.exp(-dt * 4.5));
      if (Math.abs(dy) < 0.004) { V.yaw = tgt; V.home = false; }
    }
    if (V.pose === 'cutin' && !reduced()) V.yaw += dt * 0.25;
    var base = V.shown ? (V.pose === 'cutin' ? 0.3 : 0.07) : 0;
    var q = new V.T.Quaternion().setFromAxisAngle(new V.T.Vector3(0, 1, 0), base + V.yaw);
    V.savedQ = { m: mdl, q: mdl.quaternion.clone() };
    mdl.quaternion.slerp(q, V.mixY);
    mdl.updateMatrixWorld(true);
  }
  function restore() {
    try { D.post(); } catch (e) {}
    if (V.savedS) { var sm = V.savedS.m; sm.scale.copy(V.savedS.s); V.savedS = null; if (!V.savedQ) sm.updateMatrixWorld(true); }
    if (V.savedQ) { V.savedQ.m.quaternion.copy(V.savedQ.q); V.savedQ.m.updateMatrixWorld(true); V.savedQ = null; }
    if (V.saved && V.cam && V.active) {
      var c = V.cam;
      c.position.copy(V.saved.p); c.quaternion.copy(V.saved.q);
      if (c.fov !== V.saved.fov || c.far !== V.saved.far) { c.fov = V.saved.fov; c.far = V.saved.far; c.updateProjectionMatrix(); }
      c.updateMatrixWorld(true);
    }
    V.saved = null;
  }
  function project(x, y, z) {
    if (!V.view || !V.T || !V.shown) return null;
    var sc = $('#scene'); if (!sc) return null;
    var r = sc.getBoundingClientRect(), v = V.tmp.set(x, y, z).project(V.view);
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }

  // ================================================================ 页面
  var page = { on: false, built: false, mode: 'ward', sub: 'suit', dsub: 'soft', sel: null, look: null, classic: false, decorPrev: null };
  var layer = null, decorSynced = false;
  var SUBS = [['suit', '高定套装'], ['hat', '头饰小物'], ['trail', '步尘拖尾'], ['bubble', '对话气泡']];
  var DSUBS = [['soft', '软装家具'], ['hard', '墙地硬装'], ['cozy', '温馨饰品'], ['theme', '✨主题套系']];
  var ICON = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
    wish: '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="tail" d="M4 25.5 15 14.5"/><path class="tail2" d="M8.5 27 15.5 20"/><path class="st" d="M21 4.5c.7 3.4 2.4 5.1 5.8 5.8-3.4.7-5.1 2.4-5.8 5.8-.7-3.4-2.4-5.1-5.8-5.8 3.4-.7 5.1-2.4 5.8-5.8z"/></svg>',
    hanger: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 9.5a2.6 2.6 0 1 1 2.6-2.6c0 1.6-2.6 2-2.6 3.8v1.2L4.5 20.5c-1 .8-.4 2.4.9 2.4h21.2c1.3 0 1.9-1.6.9-2.4L16 12"/></svg>',
    lock: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3.2" y="7" width="9.6" height="6.8" rx="2"/><path d="M5.4 7V5.2a2.6 2.6 0 0 1 5.2 0V7"/></svg>',
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.4 2.9 2.8 6-6.2"/></svg>',
    none: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="14"/><path d="m14 34 20-20"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.6 4.6 2.9 6.9 7.5 7.5-4.6.6-6.9 2.9-7.5 7.5-.6-4.6-2.9-6.9-7.5-7.5 4.6-.6 6.9-2.9 7.5-7.5z"/></svg>'
  };
  var COUTURE_ART = {
    astral: '<svg viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="nsA" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#4a51b8"/><stop offset=".6" stop-color="#262c78"/><stop offset="1" stop-color="#161a4c"/></radialGradient><linearGradient id="nsG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff4d0"/><stop offset=".5" stop-color="#e9c46f"/><stop offset="1" stop-color="#b48a3c"/></linearGradient></defs><circle cx="60" cy="62" r="50" fill="url(#nsA)"/><path d="M36 58c4-22 18-36 40-38-6 6-8 12-6 18 6-2 12-1 16 3-10 2-18 8-22 18z" fill="#2b337f" stroke="url(#nsG)" stroke-width="3" stroke-linejoin="round"/><circle cx="86" cy="42" r="5" fill="#cfe1ff" stroke="url(#nsG)" stroke-width="2"/><path d="M30 60c10 6 46 6 60 0-2 26-14 40-30 40S32 86 30 60z" fill="#f4c95d"/><path d="M42 70c6 4 30 4 36 0-2 8-8 14-18 14s-16-6-18-14z" fill="#fff3d6"/><path d="M72 84a12 12 0 1 1-6-20 9 9 0 1 0 6 20z" fill="url(#nsG)"/><path d="M24 30l2 6 6 2-6 2-2 6-2-6-6-2 6-2z M96 74l1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5z" fill="#fff6d8"/></svg>',
    keeper: '<svg viewBox="0 0 120 120" aria-hidden="true"><defs><radialGradient id="nsK" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#4b5b84"/><stop offset="1" stop-color="#232d48"/></radialGradient></defs><circle cx="60" cy="62" r="50" fill="url(#nsK)"/><path d="M30 64c0-22 14-38 30-38s30 16 30 38c-6-6-14-8-30-8s-24 2-30 8z" fill="#3e4c6e" stroke="#f3d68a" stroke-width="2.5"/><path d="M34 64c8 4 44 4 52 0-2 24-12 36-26 36S36 88 34 64z" fill="#f4c95d"/><circle cx="50" cy="68" r="3.2" fill="#2b2b2b"/><circle cx="70" cy="68" r="3.2" fill="#2b2b2b"/><path d="M84 70v14" stroke="#c9a35a" stroke-width="2"/><rect x="78" y="84" width="12" height="14" rx="4" fill="#fff1c4" stroke="#c9a35a" stroke-width="2"/><circle cx="84" cy="91" r="9" fill="#ffe9a8" opacity=".35"/></svg>'
  };
  // 每次给一份渐变 id 不重复的图：同一个 id 第一次出现在隐藏的节点里时，后面引用它的图会画不出渐变
  var artUid = 0;
  function artOf(k) { var s = COUTURE_ART[k] || '', n = ++artUid; return s.replace(/\b(ns[A-Z])\b/g, '$1_' + n); }
  function galleryImg(key) { return './assets/wardrobe/gallery/' + key + '-front.webp'; }
  function rarityTag(r) { return '<i class="nc-rar nc-rar-' + r + '">' + r + '</i>'; }

  function build() {
    if (page.built) return;
    page.built = true;
    layer = el('div', 'nest-layer');
    layer.hidden = true;
    layer.innerHTML =
      '<div class="nest-top">' +
        '<button type="button" class="nest-back" aria-label="返回小窝">' + ICON.back + '</button>' +
        '<div class="nest-seg" role="tablist"><button type="button" role="tab" data-mode="ward">衣帽间</button><button type="button" role="tab" data-mode="room">装扮小家</button><span class="nest-seg-pill"></span></div>' +
        '<button type="button" class="nest-wish" aria-label="流星祈福">' + ICON.wish + '<span>流星祈福</span><b class="nest-dot" hidden></b></button>' +
      '</div>' +
      '<div class="nest-stage" aria-label="三维小窝，左右滑动转动奶蛙"></div>' +
      '<div class="nest-fog" hidden aria-hidden="true">' +
        '<i class="nf-p nf-l nf-1"></i><i class="nf-p nf-r nf-2"></i><i class="nf-p nf-l nf-3"></i><i class="nf-p nf-r nf-4"></i>' +
        '<i class="nf-p nf-l nf-5"></i><i class="nf-p nf-r nf-6"></i><i class="nf-p nf-l nf-7"></i>' +
        '<b class="nf-s nf-s1"></b><b class="nf-s nf-s2"></b><b class="nf-s nf-s3"></b><b class="nf-s nf-s4"></b><b class="nf-s nf-s5"></b>' +
      '</div>' +
      '<div class="nest-twk" hidden aria-hidden="true"><b></b><b></b><b></b><b></b><b></b><b></b></div>' +
      '<div class="nest-chroma" hidden></div>' +
      '<div class="nest-cozy" hidden><span>✨ 小窝温馨度</span><b>0</b></div>' +
      '<div class="nest-say" hidden><span></span><i></i></div>' +
      '<div class="nest-tip" hidden></div>' +
      '<section class="nest-drawer" aria-label="小窝抽屉">' +
        '<div class="nest-drawer-head"><div class="nest-subs" role="tablist"></div><div class="nest-hangers"></div></div>' +
        '<div class="nest-grid"></div>' +
        '<div class="nest-bar"></div>' +
      '</section>';
    document.body.appendChild(layer);
    layer.addEventListener('click', onClick);
    var stage = $('.nest-stage', layer);
    stage.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    var hangers = $('.nest-hangers', layer);
    for (var i = 0; i < 3; i++) hangers.insertAdjacentHTML('beforeend', '<button type="button" class="nest-hanger" data-preset="' + i + '" aria-label="搭配 ' + (i + 1) + '">' + ICON.hanger + '<b>' + (i + 1) + '</b></button>');
  }

  // ---------------------------------------------------------------- 打开 / 关闭（跟着原「布置小窝」面板）
  function studioOpen() {
    var b = $('#sheetBackdrop');
    return !!(b && !b.hidden && b.classList.contains('k-studio-open') && b.querySelector('.studio-panel'));
  }
  function sync() {
    var want = studioOpen() && !page.classic;
    if (!studioOpen()) page.classic = false;
    html.classList.toggle('nw-nest-classic', studioOpen() && page.classic);
    if (want && !page.on) open();
    else if (!want && page.on) close(true);
  }
  function open() {
    build();
    page.on = true;
    html.classList.add('nw-nest');
    layer.hidden = false;
    wrapChar();
    page.look = realLook();
    page.sel = null; page.decorPrev = null;
    requestAnimationFrame(function () { layer.classList.add('show'); });
    boostWarm(page.mode === 'room');               // 0.10.181：打开小窝就把典藏 / 森灵服的后台准备提到前面
    setMode(page.mode, true);
    popSound(0);
  }
  function close(fromStudio) {
    if (!page.on) return;
    page.on = false;
    if (fog.id) { fog.id = null; fog.seq++; }
    var fe = layer && $('.nest-fog', layer); if (fe) { fe.hidden = true; fe.classList.remove('part', 'bloom'); }
    V.pop = null;
    // 还原：没拥有的试穿、试摆都撤掉
    page.look = null; equipOverride = null;
    var R = realLook();
    renderLook(R, false);
    if (page.decorPrev) { page.decorPrev = null; D.want(S.load().decor || {}, true); }
    layer.classList.remove('show');
    html.classList.remove('nw-nest');
    setTimeout(function () { if (!page.on) layer.hidden = true; }, 260);
    setPose('game');
    sayHide();
    if (!fromStudio) { var c = $('#closeSheet'); if (c) c.click(); }
  }
  function setMode(m, first) {
    page.mode = m;
    layer.dataset.mode = m;
    $$('.nest-seg [data-mode]', layer).forEach(function (b) { var on = b.dataset.mode === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    setPose(m === 'ward' ? 'ward' : 'room', first ? 1.0 : 0.95);
    page.sel = null;
    if (m === 'room') boostWarm(true);
    if (m === 'room') { page.look && renderLook(realLook(), false); page.look = realLook(); ensureFurnitureTab(); }
    else if (page.decorPrev) { page.decorPrev = null; D.want(S.load().decor || {}, true); }
    render();
    tip(m === 'ward' ? '左右滑动，让奶蛙转一圈' : '点摇椅会晃一晃，点床头灯开关暖光', 3200);
  }

  // ---------------------------------------------------------------- 衣帽间：卡片
  function wardItems(sub) {
    var w = wardrobe(); if (!w) return [];
    var out = [];
    if (sub === 'suit') {
      out.push({ none: true, label: '不穿套装', act: 'none:outfit' });
      CFG.couture.forEach(function (c) { if (c.rarity !== 'SSR') out.push(S.info('c:' + c.id)); });
      w.items().forEach(function (it) { if (it.kind === 'outfit') out.push(S.info('o:' + it.id)); });
    } else if (sub === 'hat') {
      out.push({ none: true, label: '不戴', act: 'none:hat' });
      w.items().forEach(function (it) { if (it.kind === 'hat') out.push(S.info('o:' + it.id)); });
    } else if (sub === 'trail') {
      out.push({ none: true, label: '不带', act: 'none:trail' });
      w.items().forEach(function (it) { if (it.kind === 'trail') out.push(S.info('o:' + it.id)); });
    } else if (sub === 'bubble') {
      out.push({ none: true, label: '跟随礼装', act: 'bubble:auto', bubbleCard: 'auto' });
      out.push({ none: true, label: '默认气泡', act: 'bubble:default', bubbleCard: 'default' });
      CFG.bubbles.forEach(function (b) { out.push(S.info('b:' + b.id)); });
    }
    var order = { SSR: 0, SR: 1, R: 2 };
    var head = out.filter(function (x) { return x && x.none; }), rest = out.filter(function (x) { return x && !x.none; });
    rest.sort(function (a, b) { return (order[a.rarity] - order[b.rarity]) || ((S.owned(b.id) ? 1 : 0) - (S.owned(a.id) ? 1 : 0)); });
    return head.concat(rest);
  }
  function lookHas(info) {
    var L = page.look; if (!L || !info) return false;
    if (info.kind === 'couture') return L.couture === info.key;
    if (info.kind === 'bubble') return L.bubble === info.key;
    if (info.kind === 'outfit') return !L.couture && L.outfit === info.key;
    if (info.group === 'hat') return !L.couture && L.hat === info.key;
    if (info.group === 'trail') return L.trail === info.key;
    return false;
  }
  function card(info) {
    if (info.none) {
      var on = info.bubbleCard ? page.look && page.look.bubble === info.bubbleCard
        : info.act === 'none:outfit' ? page.look && !page.look.outfit && !page.look.couture
        : info.act === 'none:hat' ? page.look && !page.look.hat && !page.look.couture : page.look && !page.look.trail;
      var art = info.bubbleCard ? '<span class="nc-mini' + (info.bubbleCard === 'auto' ? ' nc-mini-auto' : '') + '">' + (info.bubbleCard === 'auto' ? '✦' : '…') + '</span>' : ICON.none;
      return '<button type="button" class="nc-card nc-none' + (on ? ' on' : '') + '" data-act="' + info.act + '"><span class="nc-art">' + art + '</span><span class="nc-name">' + info.label + '</span>' + (on ? '<span class="nc-on">' + ICON.check + '</span>' : '') + '</button>';
    }
    var owned = S.owned(info.id), on2 = lookHas(info), fresh = S.load().seen[info.id] === false, art2;
    if (info.kind === 'couture') art2 = artOf(info.key);
    else if (info.kind === 'bubble') art2 = '<span class="nc-bub" data-bubble-skin="' + info.key + '">嗨～<i></i></span>';
    else if (info.kind === 'decor') art2 = '<img alt="" src="' + D.thumb(info.key) + '">';
    else art2 = '<img alt="" loading="lazy" src="' + galleryImg(info.key) + '">';
    var cls = 'nc-card nc-' + info.rarity + (owned ? ' own' : ' lock') + (on2 ? ' on' : '') + (page.sel === info.id ? ' sel' : '');
    return '<button type="button" class="' + cls + '" data-id="' + info.id + '"><span class="nc-art">' + art2 + '</span>' + rarityTag(info.rarity) +
      '<span class="nc-name">' + esc(info.name) + '</span>' + (owned ? '' : '<span class="nc-lock">' + ICON.lock + '</span>') +
      (on2 ? '<span class="nc-on">' + ICON.check + '</span>' : '') + (fresh ? '<span class="nc-new">新</span>' : '') + '</button>';
  }
  function ssrCard() {
    var info = S.info('c:astral'), owned = S.owned('c:astral'), L = page.look, on = L && L.couture === 'astral';
    var dots = CFG.chroma.map(function (c) {
      return '<i style="--c:' + c.color + ';--r:' + c.ring + '" class="' + (S.chromaOwned(c.id) ? 'got' : '') + (L && L.couture === 'astral' && L.chroma === c.id ? ' cur' : '') + '" title="' + c.name + '"></i>';
    }).join('');
    return '<button type="button" class="nc-ssr' + (owned ? ' own' : ' lock') + (on ? ' on' : '') + (page.sel === info.id ? ' sel' : '') + '" data-id="c:astral">' +
      '<span class="nc-ssr-foil"></span><span class="nc-ssr-art">' + artOf('astral') + '</span>' +
      '<span class="nc-ssr-txt"><em>SSR · 典藏至臻</em><b>星月守夜人</b><small>' + (owned ? (on ? '正在穿着 · 旁边圆点换配色' : '已拥有 · 点一下穿上') : '未拥有 · 可以先试穿') + '</small><span class="nc-ssr-dots">' + dots + '</span></span>' +
      (on ? '<span class="nc-on">' + ICON.check + '</span>' : '') + (S.load().seen['c:astral'] === false ? '<span class="nc-new">新</span>' : '') + '</button>';
  }

  // ---------------------------------------------------------------- 装扮小家：卡片
  var ORIG_FURN = { soft: ['bed', 'chair', 'radio'], hard: ['rug_rose'], cozy: ['plant', 'star', 'lamp'] };
  function origRow(id) { return $('#sheetBackdrop [data-studio-item="' + id + '"]'); }
  function ensureFurnitureTab() {
    if (origRow('bed') || origRow('chair')) return;
    var t = $('#sheetBackdrop [data-studio="tab:furniture"]'); if (t) t.click();
  }
  function origInfo(id) {
    var row = origRow(id); if (!row) return null;
    var h3 = $('h3', row), name = h3 ? (h3.childNodes[0] && h3.childNodes[0].textContent || h3.textContent).trim() : id;
    var badge = h3 ? h3.textContent : '';
    var icon = row.firstElementChild && !row.firstElementChild.matches('div') ? row.firstElementChild.outerHTML : (row.querySelector('svg, img') ? row.querySelector('svg, img').outerHTML : '');
    var p = $('p', row), small = $('small', row);
    var btns = $$('[data-studio]', row).map(function (b) { return { act: b.dataset.studio, text: b.textContent.trim(), disabled: b.disabled, primary: /primary|green|main/.test(b.className) }; });
    return { id: 'f:' + id, key: id, name: name, placed: /已放置/.test(badge), owned: /已放置|已拥有/.test(badge), icon: icon, tip: p ? p.textContent.trim() : '', effect: small ? small.textContent.trim() : '', btns: btns };
  }
  function furnCard(f) {
    var cls = 'nc-card nc-furn' + (f.owned ? ' own' : ' lock') + (f.placed ? ' on' : '') + (page.sel === f.id ? ' sel' : '');
    return '<button type="button" class="' + cls + '" data-id="' + f.id + '"><span class="nc-art nc-art-orig">' + f.icon + '</span><span class="nc-name">' + esc(f.name) + '</span>' +
      (f.placed ? '<span class="nc-on">' + ICON.check + '</span>' : '') + (f.owned ? '' : '<span class="nc-lock">' + ICON.lock + '</span>') + '</button>';
  }
  function decorMap() { return page.decorPrev || S.load().decor || {}; }
  function decorCard(info) {
    var owned = S.owned(info.id), placed = (S.load().decor || {})[info.slot] === info.key, trying = page.decorPrev && page.decorPrev[info.slot] === info.key && !placed;
    var cls = 'nc-card nc-' + info.rarity + (owned ? ' own' : ' lock') + (placed ? ' on' : '') + (trying ? ' trying' : '') + (page.sel === info.id ? ' sel' : '');
    return '<button type="button" class="' + cls + '" data-id="' + info.id + '"><span class="nc-art"><img alt="" src="' + D.thumb(info.key) + '"></span>' + rarityTag(info.rarity) +
      '<span class="nc-name">' + esc(info.name) + '</span>' + (owned ? '' : '<span class="nc-lock">' + ICON.lock + '</span>') +
      (placed ? '<span class="nc-on">' + ICON.check + '</span>' : '') + (S.load().seen[info.id] === false ? '<span class="nc-new">新</span>' : '') + '</button>';
  }
  function themeCard(th) {
    var pieces = CFG.decor.filter(function (d) { return d.theme === th.id; });
    var got = pieces.filter(function (d) { return S.owned('d:' + d.id); }).length;
    var placed = pieces.filter(function (d) { return (S.load().decor || {})[d.slot] === d.id; }).length;
    var full = placed === pieces.length;
    var icons = pieces.map(function (d) { var o = S.owned('d:' + d.id); return '<span class="nt-pc' + (o ? ' got' : '') + '"><img alt="" src="' + D.thumb(d.id) + '"><i>' + (o ? ICON.check : ICON.lock) + '</i></span>'; }).join('');
    return '<article class="nt-card nt-' + th.id + (full ? ' full' : '') + '" style="--a:' + th.colors[0] + ';--b:' + th.colors[1] + '">' +
      '<header><em>' + th.tag + '</em><b>' + th.name + '</b><span class="nt-prog"><i style="width:' + Math.round(got / pieces.length * 100) + '%"></i></span><small>收集 ' + got + '/' + pieces.length + (full ? ' · 全套加成 +' + CFG.cozy.themeSet + ' 温馨度' : '') + '</small></header>' +
      '<p>' + th.desc + '</p><div class="nt-pcs">' + icons + '</div>' +
      '<div class="nt-acts"><button type="button" class="nb-btn nb-main" data-act="theme:' + th.id + '"' + (got ? '' : ' disabled') + '>一键布置全屋</button>' +
      (placed ? '<button type="button" class="nb-btn" data-act="untheme:' + th.id + '">收起这套</button>' : '') + '</div></article>';
  }

  // ---------------------------------------------------------------- 渲染抽屉
  function render() {
    if (!layer) return;
    var subs = $('.nest-subs', layer), grid = $('.nest-grid', layer);
    var list = page.mode === 'ward' ? SUBS : DSUBS, cur = page.mode === 'ward' ? page.sub : page.dsub;
    subs.innerHTML = list.map(function (s) { return '<button type="button" role="tab" data-sub="' + s[0] + '" class="' + (s[0] === cur ? 'on' : '') + '" aria-selected="' + (s[0] === cur) + '">' + s[1] + '</button>'; }).join('');
    $('.nest-hangers', layer).hidden = page.mode !== 'ward';
    var htmlStr = '';
    if (page.mode === 'ward') {
      if (page.sub === 'suit') htmlStr += ssrCard();
      htmlStr += '<div class="nc-grid">' + wardItems(page.sub).map(card).join('') + '</div>';
      renderHangers();
    } else if (page.dsub === 'theme') {
      htmlStr = '<div class="nt-list">' + CFG.themes.map(themeCard).join('') + '</div>';
    } else {
      var items = (ORIG_FURN[page.dsub] || []).map(origInfo).filter(Boolean).map(furnCard);
      CFG.decor.forEach(function (d) { var sl = find(CFG.slots, d.slot); if (sl && sl.cat === page.dsub) items.push(decorCard(S.info('d:' + d.id))); });
      htmlStr = '<div class="nc-grid">' + items.join('') + '</div>' + (page.dsub === 'soft' ? '<button type="button" class="nest-classic" data-act="classic">原布置面板 · 建设与更多</button>' : '');
    }
    var keep = grid.scrollTop;
    grid.innerHTML = htmlStr;
    if (grid.dataset.k === page.mode + cur) grid.scrollTop = keep; else grid.scrollTop = 0;
    grid.dataset.k = page.mode + cur;
    renderBar();
    renderChroma();
    renderCozy();
    markWarm();
    var dot = $('.nest-wish .nest-dot', layer); if (dot) dot.hidden = !(window.NaiwaWish && NaiwaWish.free && NaiwaWish.free());
  }
  function renderHangers() {
    var ps = S.load().presets;
    $$('.nest-hanger', layer).forEach(function (b, i) { b.classList.toggle('got', !!ps[i]); b.title = ps[i] ? '穿上搭配 ' + (i + 1) + '（长按重新保存）' : '把现在的穿搭存进搭配 ' + (i + 1); });
  }
  function selectedInfo() {
    if (!page.sel) return null;
    if (page.sel.indexOf('f:') === 0) return origInfo(page.sel.slice(2));
    return S.info(page.sel);
  }
  // 0.10.187：获取途径以 NaiwaEconomy.howToGet 为准（双奖池 / 阶位 / 礼盒），找不到再用老说明
  function ecoGet(id) { try { return window.NaiwaEconomy && NaiwaEconomy.howToGet ? NaiwaEconomy.howToGet(id) : null; } catch (e) { return null; } }
  function chromaId(c) { return c === 'prince' ? 'c:astral' : 'k:' + c; }
  function getBtn(id, cls) { var g = ecoGet(id); return g && g.act ? '<button type="button" class="nb-btn ' + (cls || 'nb-wish') + '" data-act="get:' + g.act + '">' + esc(g.label || '怎么获得') + '</button>' : ''; }
  function doGet(act) {
    var a = act.split(':'), k = a[0], v = a.slice(1).join(':');
    if (k === 'pool') { if (window.NaiwaWish) NaiwaWish.open({ from: 'nest', pool: v }); else toast('祈福台还没准备好'); return; }
    if (k === 'crownshop') { if (window.NaiwaWish) NaiwaWish.open({ from: 'nest', pool: 'supreme', panel: 'crownshop' }); return; }
    if (k === 'opera') {
      var r = NaiwaEconomy.awakenOpera();
      if (r.ok) { toast('歌剧红丝绒国王 · 唤醒！'); popSound(3); var L6 = Object.assign({}, page.look || realLook()); L6.couture = 'astral'; L6.chroma = 'opera'; tryOn(L6, null); render(); }
      else toast(r.why === 'tier1' ? '需先唤醒星穹占星王子主套' : r.why === 'stone' ? '还没有歌剧红·炫彩觉醒石' : '已经唤醒过啦');
      return;
    }
    if (k === 'shop') { if (window.NaiwaMonetize) NaiwaMonetize.purchase(v); else if (window.NaiwaShop && NaiwaShop.open) NaiwaShop.open(); }
  }
  function howToGet(info) {
    var eg = ecoGet(info.id); if (eg) return eg.text;
    if (info.kind === 'decor' || info.kind === 'couture' || info.kind === 'bubble' || info.kind === 'stone' || info.pool) {
      var s = '去流星祈福获取';
      if (info.exchange) s += ' · 星辉兑换坊 ' + info.exchange + ' 碎晶';
      return s;
    }
    if (info.event) return '活动典藏：' + '生日活动' + '里获得';
    if (info.source === 'craft') return '用材料在原衣柜锻造';
    if (info.source === 'bed') return '领取软床心愿后获得';
    if (info.cost != null) return info.cost + ' 饼干解锁';
    return '去流星祈福获取';
  }
  function renderBar() {
    var bar = $('.nest-bar', layer), info = selectedInfo();
    var unownedTry = [];
    if (page.mode === 'ward' && page.look) {
      var L = page.look;
      [['couture', L.couture, 'c:'], ['outfit', L.couture ? null : L.outfit, 'o:'], ['hat', L.couture ? null : L.hat, 'o:'], ['trail', L.trail, 'o:'], ['bubble', L.bubble, 'b:']].forEach(function (p) {
        if (p[1] && !ownedPart(p[0], p[1])) { var i2 = S.info(p[2] + p[1]); if (i2) unownedTry.push(i2.name); }
      });
      if (L.couture === 'astral' && S.owned('c:astral') && !S.chromaOwned(L.chroma)) unownedTry.push(find(CFG.chroma, L.chroma).name + '配色');
    }
    if (!info) {
      if (unownedTry.length) {
        // 试穿典藏配色时，按钮直接带去对应的获取途径
        var tryId = page.look && page.look.couture === 'astral' ? (S.owned('c:astral') ? chromaId(page.look.chroma) : 'c:astral') : page.look && page.look.couture ? 'c:' + page.look.couture : null;
        var tg = tryId && ecoGet(tryId);
        bar.innerHTML = '<div class="nb-txt"><b>试穿中</b><small>' + esc(tg ? tg.text : unownedTry.join('、') + ' 还没有') + '</small></div>' +
          '<button type="button" class="nb-btn" data-act="revert">脱下试穿</button>' + (tg && tg.act ? getBtn(tryId) : '<button type="button" class="nb-btn nb-wish" data-act="wish">去流星祈福</button>');
      } else bar.innerHTML = '<div class="nb-txt nb-quiet">' + (page.mode === 'ward' ? '点卡片直接换上，没拥有的也能先试穿' : '点卡片摆上或试摆，已拥有的主题可以一键布置全屋') + '</div>';
      return;
    }
    var h = '<div class="nb-txt"><b>' + (info.rarity ? rarityTag(info.rarity) : '') + esc(info.name) + '</b><small>' + esc(info.tip || info.effect || '') + '</small></div>';
    if (page.sel.indexOf('f:') === 0) {
      info.btns.forEach(function (b) { h += '<button type="button" class="nb-btn' + (/摆|放|摇|躺|听|领/.test(b.text) ? ' nb-main' : '') + '" data-orig="' + esc(b.act) + '"' + (b.disabled ? ' disabled' : '') + '>' + esc(b.text) + '</button>'; });
    } else if (S.owned(info.id)) {
      if (info.kind === 'decor') {
        var placed = (S.load().decor || {})[info.slot] === info.key;
        h += '<button type="button" class="nb-btn nb-main" data-act="' + (placed ? 'unplace' : 'place') + ':' + info.id + '">' + (placed ? '收起' : '摆上') + '</button>';
      } else h += '<span class="nb-own">已拥有</span>';
    } else {
      var get = howToGet(info);
      h = '<div class="nb-txt"><b>' + rarityTag(info.rarity) + esc(info.name) + '<em class="nb-lock">未拥有</em></b><small>' + esc(get) + '</small></div>';
      if (info.cost != null && !info.event) h += '<button type="button" class="nb-btn nb-main" data-act="buy:' + info.key + '">' + info.cost + ' 饼干解锁</button>';
      else if (info.source === 'craft') h += '<button type="button" class="nb-btn" data-act="classic-dress">去锻造</button>';
      else if (info.exchange && S.wallet().shards >= info.exchange) h += '<button type="button" class="nb-btn" data-act="exchange:' + info.id + '">' + info.exchange + ' 碎晶兑换</button>';
      if (!info.event && info.source !== 'craft' && info.cost == null) h += getBtn(info.id) || '<button type="button" class="nb-btn nb-wish" data-act="wish:' + info.id + '">去流星祈福</button>';
    }
    bar.innerHTML = h;
  }
  function renderChroma() {
    var box = $('.nest-chroma', layer), L = page.look;
    var show = page.on && page.mode === 'ward' && L && L.couture === 'astral';
    box.hidden = !show;
    if (!show) return;
    box.innerHTML = CFG.chroma.map(function (c) {
      var got = S.chromaOwned(c.id);
      return '<button type="button" class="nest-cdot' + (L.chroma === c.id ? ' on' : '') + (got ? '' : ' lock') + '" data-chroma="' + c.id + '" style="--c:' + c.color + ';--r:' + c.ring + '" aria-label="' + c.name + (got ? '' : '（未拥有）') + '"><i></i><span>' + c.name + '</span></button>';
    }).join('');
  }
  var cozyShown = -1;
  function cozyScore() {
    var d = H().data() || {}, C = CFG.cozy, n = C.base;
    (d.furniturePlaced || []).forEach(function (f) { n += C.furniture[f] || 0; });
    Object.keys(C.shop).forEach(function (k) { var r = origInfo(k); if (r ? r.placed || r.owned : (d.owned || []).indexOf(k) >= 0) n += C.shop[k]; });
    var dm = S.load().decor || {}, perTheme = {};
    Object.keys(dm).forEach(function (slot) { var it = find(CFG.decor, dm[slot]); if (it) { n += C.rarity[it.rarity] || 0; perTheme[it.theme] = (perTheme[it.theme] || 0) + 1; } });
    Object.keys(perTheme).forEach(function (t) { if (perTheme[t] >= 5) n += C.themeSet; });
    return n;
  }
  function renderCozy() {
    var box = $('.nest-cozy', layer);
    box.hidden = !(page.on && page.mode === 'room');
    if (box.hidden) return;
    var target = cozyScore(), b = $('b', box);
    if (cozyShown < 0 || reduced()) { cozyShown = target; b.textContent = target; return; }
    if (cozyShown === target) return;
    var from = cozyShown, t0 = performance.now(); cozyShown = target;
    box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump');
    (function step() { var k = Math.min(1, (performance.now() - t0) / 700); b.textContent = Math.round(from + (target - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })();
  }

  // ---------------------------------------------------------------- 气泡预览（衣帽间 · 对话气泡）
  var sayTimer = 0;
  function say(skin, text) {
    var b = $('.nest-say', layer); if (!b) return;
    if (skin) b.setAttribute('data-bubble-skin', skin); else b.removeAttribute('data-bubble-skin');
    $('span', b).textContent = text;
    b.hidden = false;
    b.classList.remove('bs-pop'); void b.offsetWidth; b.classList.add('bs-pop');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(sayHide, 5200);
    placeBubble();
  }
  function sayHide() { var b = layer && $('.nest-say', layer); if (b) b.hidden = true; }
  function placeBubble() {
    var b = layer && $('.nest-say', layer); if (!b || b.hidden || !V.mdl) return;
    var m = V.mdl, top = page.look && (page.look.couture || page.look.hat) ? 5.6 : 4.8;
    var p = project(m.position.x + 0.15, top, m.position.z);
    if (!p) return;
    var w = b.offsetWidth || 160, x = clamp(p.x - w / 2, 12, innerWidth - w - 12), tb = $('.nest-top', layer).getBoundingClientRect().bottom;
    var y = Math.max(tb + 6, p.y - b.offsetHeight - 14);
    b.style.left = x + 'px'; b.style.top = y + 'px';
    b.style.setProperty('--nw-tail', clamp(p.x - x, 22, w - 22) + 'px');
  }
  var tipTimer = 0;
  function tip(t, ms) {
    var e = layer && $('.nest-tip', layer); if (!e) return;
    e.textContent = t; e.hidden = false; e.classList.remove('out');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { e.classList.add('out'); setTimeout(function () { e.hidden = true; }, 400); }, ms || 2600);
  }

  // ---------------------------------------------------------------- 操作
  // 普通衣服 / 帽子 / 拖尾：原游戏第一次穿某件时在主线程现做模型（电脑真显卡实测 0.5~0.9 秒，第二次只要几毫秒）。
  // 这一段没法拆，就先让云雾在奶蛙身前绽开、画上屏幕（纯 CSS 合成动画，主线程忙时照样在动），再在云雾后面穿上，
  // 等第一次画完（着色器也在这时编好）云雾散开、Q 弹亮相。做过的记在 builtParts，之后直接换。
  var builtParts = null;
  function partsOf(L) { return L.couture ? [] : [L.outfit && 'o:' + L.outfit, L.hat && 'h:' + L.hat, L.trail && 't:' + L.trail].filter(Boolean); }
  function needsBuild(L) {
    if (!builtParts) { builtParts = new Set(); var R = realLook(); R.couture = null; partsOf(R).forEach(function (p) { builtParts.add(p); }); }
    return partsOf(L).some(function (p) { return !builtParts.has(p); });
  }
  function tryOn(next, info) {
    if (page.on && layer && needsBuild(next)) { fogBuild(next, info); return; }
    applyLook(next, info);
    if (fog.id === 'look') fogPart(true);
  }
  function fogBuild(next, info) {
    page.look = next; goHome(0); render();
    var seq = fogOpen('look', info ? '[data-id="' + info.id + '"]' : null);
    if (!seq) { applyLook(next, info); return; }
    requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(function () {
      if (seq !== fog.seq) return;                                    // 又点了别的，交给后一次
      applyLook(next, info);
      partsOf(next).forEach(function (p) { builtParts.add(p); });
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        var left = Math.max(0, 350 - (performance.now() - fog.t0));
        setTimeout(function () { if (seq === fog.seq) fogPart(true); }, left);
      }); });
    }, 30); }); });
  }
  function applyLook(next, info) {
    page.look = next;
    goHome(0);
    renderLook(next, true);
    var changed = commitOwned(next);
    // 全部都拥有：画面直接用存档，不再盖副本
    var allOwned = ['outfit', 'hat', 'trail', 'couture', 'bubble'].every(function (k) { return ownedPart(k === 'couture' ? 'couture' : k, next[k]); }) && (!next.couture || ownedPart('chroma', next.chroma));
    if (allOwned) renderLook(next, false);
    if (info && changed) toast((info.kind === 'bubble' ? '换上了「' : '换上了「') + info.name + '」');
    render();
  }
  function onCard(id) {
    if (id.indexOf('f:') === 0) { page.sel = page.sel === id ? null : id; render(); popSound(1); return; }
    var info = S.info(id); if (!info) return;
    if (S.load().seen[id] === false) S.patch(function (s) { s.seen[id] = true; });
    page.sel = id;
    popSound(info.rarity === 'SSR' ? 3 : info.rarity === 'SR' ? 2 : 1);
    if (info.kind === 'decor') {
      if (!(D.isWarm && D.isWarm(info.key))) render();          // 先亮选中框，后台准备好再摆
      decorReady([info.key], '[data-id="' + id + '"]', function () {
        var real = S.load().decor || {};
        if (S.owned(id)) {
          page.decorPrev = null;
          if (real[info.slot] !== info.key) placeDecor(info, true);
          else render();
        } else {
          page.decorPrev = Object.assign({}, real); page.decorPrev[info.slot] = info.key;
          D.want(page.decorPrev, true);
          tip('试摆中：「' + info.name + '」还没有，离开就收回去', 2600);
          render();
        }
      });
      return;
    }
    var L = Object.assign({}, page.look || realLook());
    if (info.kind === 'couture') { L.couture = L.couture === info.key ? null : info.key; if (L.couture === 'astral' && !L.chroma) L.chroma = 'prince'; }
    else if (info.kind === 'outfit') { L.outfit = (!L.couture && L.outfit === info.key) ? null : info.key; L.couture = null; }
    else if (info.group === 'hat') { L.hat = (!L.couture && L.hat === info.key) ? null : info.key; L.couture = null; }
    else if (info.group === 'trail') { L.trail = L.trail === info.key ? null : info.key; }
    else if (info.kind === 'bubble') { L.bubble = info.key; say(info.key, info.line); }
    tryOn(L, info);
  }
  function placeDecor(info, on) {
    S.patch(function (s) { s.decor = s.decor || {}; if (on) s.decor[info.slot] = info.key; else if (s.decor[info.slot] === info.key) delete s.decor[info.slot]; });
    D.want(S.load().decor, true);
    if (on) { popSound(4); setTimeout(function () { popSound(6); }, 120); toast('「' + info.name + '」摆好啦'); }
    render();
  }
  function applyTheme(tid, on) {
    if (on) {
      var ids = CFG.decor.filter(function (d) { return d.theme === tid && S.owned('d:' + d.id); }).map(function (d) { return d.id; });
      decorReady(ids, '.nt-card.nt-' + tid, function () { applyThemeNow(tid, true); });
    } else applyThemeNow(tid, false);
  }
  function applyThemeNow(tid, on) {
    var pieces = CFG.decor.filter(function (d) { return d.theme === tid; }), n = 0;
    page.decorPrev = null;
    pieces.forEach(function (d, i) {
      if (on && !S.owned('d:' + d.id)) return;
      setTimeout(function () {
        S.patch(function (s) { s.decor = s.decor || {}; if (on) s.decor[d.slot] = d.id; else if (s.decor[d.slot] === d.id) delete s.decor[d.slot]; });
        D.want(S.load().decor, true);
        if (on) popSound(i + 2);
        render();
      }, (reduced() ? 0 : 1) * n * 170);
      n++;
    });
    if (on) toast('「' + find(CFG.themes, tid).name + '」布置好啦'); else toast('收起来了');
  }
  function clickOrig(act) {
    ensureFurnitureTab();
    var b = $('#sheetBackdrop [data-studio="' + act + '"]');
    if (!b) { toast('稍等一下再点'); return; }
    b.click();
    setTimeout(function () { render(); }, 120);
    setTimeout(function () { render(); }, 700);
  }
  function preset(i, overwrite) {
    var ps = S.load().presets;
    if (!ps[i] || overwrite) {
      var L = page.look || realLook();
      S.patch(function (s) { s.presets[i] = { outfit: L.outfit, hat: L.hat, trail: L.trail, couture: L.couture, chroma: L.chroma, bubble: L.bubble }; });
      toast('存进搭配 ' + (i + 1) + ' 啦');
      popSound(2); render(); return;
    }
    var P = ps[i], L2 = Object.assign({}, page.look || realLook());
    ['outfit', 'hat', 'trail', 'couture', 'bubble'].forEach(function (k) { if (ownedPart(k, P[k])) L2[k] = P[k]; });
    if (P.couture && ownedPart('chroma', P.chroma)) L2.chroma = P.chroma;
    tryOn(L2, null);
    toast('换上搭配 ' + (i + 1));
    popSound(3);
  }
  function onClick(e) {
    var t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.classList.contains('nest-back')) { close(false); return; }
    if (t.classList.contains('nest-wish')) { openWish(null); return; }
    if (t.dataset.mode) { if (t.dataset.mode !== page.mode) { setMode(t.dataset.mode); popSound(1); } return; }
    if (t.dataset.sub) {
      if (page.mode === 'ward') page.sub = t.dataset.sub; else page.dsub = t.dataset.sub;
      page.sel = null; goHome(0); render(); setPose(page.mode === 'ward' ? 'ward' : 'room');
      if (page.sub === 'bubble' && page.mode === 'ward') { var sk = skinFor(page.look); var bi = find(CFG.bubbles, sk); say(sk, bi ? bi.line : '今天也想和你说说话～'); } else sayHide();
      return;
    }
    if (t.dataset.preset != null) { var i = +t.dataset.preset; if (holdFired) { holdFired = false; return; } preset(i, false); return; }
    if (t.dataset.chroma) {
      var c = t.dataset.chroma, L = Object.assign({}, page.look || realLook());
      L.chroma = c; L.couture = 'astral';
      tryOn(L, null);
      var ci = find(CFG.chroma, c);
      if ((L.bubble === 'auto') && ci) say(ci.bubble, find(CFG.bubbles, ci.bubble).line);
      if (!S.chromaOwned(c)) { var cg = ecoGet(S.owned('c:astral') ? chromaId(c) : 'c:astral'); tip(cg ? '「' + ci.name + '」' + cg.text : '先试穿看看：套装和配色都在流星祈福里', 3600); }
      popSound(2);
      return;
    }
    if (t.dataset.orig) { clickOrig(t.dataset.orig); return; }
    if (t.dataset.id) { onCard(t.dataset.id); return; }
    var act = t.dataset.act || ''; if (!act) return;
    var a = act.split(':'), kind = a[0], arg = a.slice(1).join(':');
    if (kind === 'none') {
      var L3 = Object.assign({}, page.look || realLook());
      if (arg === 'outfit') { L3.outfit = null; L3.couture = null; } else if (arg === 'hat') { L3.hat = null; if (L3.couture) L3.couture = null; } else L3.trail = null;
      page.sel = null; tryOn(L3, null); popSound(1);
    } else if (kind === 'bubble') {
      var L4 = Object.assign({}, page.look || realLook()); L4.bubble = arg; page.sel = null; tryOn(L4, null);
      var sk2 = skinFor(L4), b2 = find(CFG.bubbles, sk2); say(sk2, b2 ? b2.line : '嗯嗯，就用普通的气泡吧。');
    } else if (kind === 'revert') { var R = realLook(); page.look = R; page.sel = null; renderLook(R, false); render(); }
    else if (kind === 'wish') openWish(arg || null);
    else if (kind === 'get') doGet(arg);
    else if (kind === 'place' || kind === 'unplace') {
      var di = S.info(arg);
      if (di && kind === 'place') decorReady([di.key], '[data-id="' + di.id + '"]', function () { placeDecor(di, true); });
      else if (di) placeDecor(di, false);
    }
    else if (kind === 'theme') applyTheme(arg, true);
    else if (kind === 'untheme') applyTheme(arg, false);
    else if (kind === 'exchange') { if (window.NaiwaWish && NaiwaWish.exchange) { var r = NaiwaWish.exchange(arg); if (r && r.ok) { toast('兑换成功！'); render(); } } }
    else if (kind === 'buy') { var w = wardrobe(); var st = H().state && H().state(); if (st && st.buy(arg)) {
        H().commit();
        // 按物品类型放进对应的格子（套装 / 头饰 / 拖尾）
        var bi = S.info('o:' + arg), L5 = Object.assign({}, page.look || realLook());
        if (bi && bi.kind === 'outfit') { L5.outfit = arg; L5.couture = null; }
        else if (bi && bi.group === 'trail') L5.trail = arg;
        else { L5.hat = arg; L5.couture = null; }
        tryOn(L5, bi); toast('解锁啦');
      } else toast('饼干还不够'); }
    else if (kind === 'classic' || kind === 'classic-dress') { openClassic(kind === 'classic-dress' ? 'dress' : 'furniture'); }
  }
  function openWish(target) {
    if (!window.NaiwaWish) { toast('祈福台还没准备好'); return; }
    NaiwaWish.open({ from: 'nest', wish: target && target.indexOf(':') > 0 && S.info(target) ? target : null });
  }
  function openClassic(tab) {
    page.classic = true;
    close(true);
    html.classList.add('nw-nest-classic');
    var t = $('#sheetBackdrop [data-studio="tab:' + tab + '"]'); if (t) t.click();
  }
  function skinFor(L) {
    if (!L) return '';
    if (L.bubble && L.bubble !== 'auto' && L.bubble !== 'default') return L.bubble;
    if (L.bubble === 'auto' && L.couture === 'astral') { var c = find(CFG.chroma, L.chroma); return c ? c.bubble : ''; }
    return '';
  }

  // ---------------------------------------------------------------- 手势：衣帽间转奶蛙，装扮小家点家具
  var drag = { on: false, id: -1, x: 0, y: 0, x0: 0, y0: 0, t: 0, moved: false };
  var holdFired = false;
  function onDown(e) {
    drag.on = true; drag.id = e.pointerId; drag.x = drag.x0 = e.clientX; drag.y = drag.y0 = e.clientY; drag.t = performance.now(); drag.moved = false;
    V.yawV = 0; V.home = false;
  }
  function onMove(e) {
    if (!drag.on || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x; drag.x = e.clientX; drag.y = e.clientY;
    if (Math.abs(drag.x - drag.x0) > 6) drag.moved = true;
    if (page.mode === 'ward' || V.pose === 'cutin') {
      var k = 2 * Math.PI / Math.max(260, innerWidth * 0.9);
      V.yaw += dx * k;
      var dt = Math.max(1, performance.now() - drag.t) / 1000; drag.t = performance.now();
      V.yawV = clamp(dx * k / dt, -14, 14) * 0.6 + V.yawV * 0.4;
    }
  }
  function onUp(e) {
    if (!drag.on || e.pointerId !== drag.id) return;
    drag.on = false;
    if (drag.moved) return;
    if (page.mode === 'room') tapRoom(e.clientX, e.clientY);
    else if (page.mode === 'ward') { goHome(Math.random() < 0.5 ? -2 * Math.PI : 2 * Math.PI); popSound(2); }   // 点一下：原地转一圈回到正面
  }
  var ray = null;
  function tapRoom(x, y) {
    if (!V.view || !V.T) return;
    var sc = $('#scene'), r = sc.getBoundingClientRect();
    if (!ray) ray = new V.T.Raycaster();
    ray.camera = V.view;
    ray.setFromCamera(new V.T.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height * 2 - 1)), V.view);
    var hit = null; try { hit = D.pick(ray); } catch (e) { hit = null; }
    if (hit === 'chair') { D.rock(); blip(300, 220, 0.3, 0.08, 'sine'); }
    else if (hit === 'lamp') { var on = !D.lamp(); D.lamp(on); S.patch(function (s) { s.lampOn = on; }); blip(on ? 880 : 660, on ? 1320 : 440, 0.12, 0.09, 'square'); }
  }
  // 长按衣架：重新保存
  document.addEventListener('pointerdown', function (e) {
    var b = e.target.closest && e.target.closest('.nest-hanger'); if (!b) return;
    var i = +b.dataset.preset, timer = setTimeout(function () { holdFired = true; preset(i, true); }, 650);
    var cancel = function () { clearTimeout(timer); document.removeEventListener('pointerup', cancel); document.removeEventListener('pointercancel', cancel); };
    document.addEventListener('pointerup', cancel); document.addEventListener('pointercancel', cancel);
  }, true);

  // 原面板开着时点别的底栏页签：先关原面板（和玩耍页一样）
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('.bottom-nav [data-tab]');
    if (!b || b.dataset.tab === 'home' || !studioOpen()) return;
    var c = $('#closeSheet'); if (c) c.click();
  }, true);

  // ================================================================ 主页入口：右侧胶囊里加「祈福」
  function homeEntry() {
    var side = $('#stage .side-tools'); if (!side || side.querySelector('.nw-wish-entry')) return;
    var b = el('button', 'round-tool nw-wish-entry', ICON.wish + '<span>祈福</span><b class="nw-wish-dot" hidden></b>');
    b.type = 'button'; b.setAttribute('aria-label', '流星祈福');
    b.addEventListener('click', function () { openWish(null); });
    side.insertBefore(b, side.firstChild);
  }
  function homeDot() {
    var d = $('.nw-wish-entry .nw-wish-dot'); if (d) d.hidden = !(window.NaiwaWish && NaiwaWish.free && NaiwaWish.free());
  }

  // ================================================================ 启动
  var booted = false;
  function boot() {
    var h = H(); if (!h || !h.ready) return false;
    var ch = wrapChar(); if (!ch) return false;
    if (!window.NaiwaCouture) return false;
    if (booted) return true;
    booted = true;
    var st = S.load();
    D.lamp(st.lampOn !== false);
    var L = realLook();
    couture(L.couture, L.chroma);
    try { ch.setEquipment(h.data()); } catch (e) {}
    return true;
  }
  var obs = null;
  function watch() {
    var b = $('#sheetBackdrop');
    if (b && !obs) { obs = new MutationObserver(function () { sync(); }); obs.observe(b, { attributes: true, attributeFilter: ['hidden', 'class'], childList: true }); }
    sync();
    homeEntry(); homeDot();
    boot();
    if (page.on) {
      if (!studioOpen()) close(true);
      else if (page.mode === 'room' && !$('#sheetBackdrop [data-studio-item]')) ensureFurnitureTab();
    }
  }
  setInterval(watch, 500);
  window.addEventListener('resize', function () { if (page.on) setTimeout(placeBubble, 60); });
  S.on(function () { if (page.on) render(); homeDot(); });

  window.NaiwaNest = {
    version: '0.2.0',
    frame: function (dt, sc, cam, mdl, T) { try { frame(dt, sc, cam, mdl, T); } catch (e) { try { console.warn('[nest] frame', e); } catch (x) {} } },
    restore: restore,
    open: function (mode) { if (mode) page.mode = mode; var b = $('.bottom-nav [data-tab="home"]'); if (b) b.click(); },
    close: function () { close(false); },
    isOpen: function () { return page.on; },
    // 主页台词气泡的皮肤（home-hud.js 每 0.6 秒问一次）
    bubbleSkin: function () { return skinFor(page.on && page.look ? page.look : realLook()); },
    // 流星祈福的典藏降临：镜头推到奶蛙正面（on=false 回到原来的镜头）
    cutin: function (on) {
      if (on) { V.lastPage = V.pose; setPose('cutin', 1.1); V.yaw = -0.5; }
      else setPose(page.on ? (page.mode === 'ward' ? 'ward' : 'room') : 'game', 0.8);
    },
    look: function () { return page.look || realLook(); },
    coutureArt: artOf,
    // 奶蛙头顶（世界高度 h）在屏幕上的位置；只有镜头被小窝页接管时才有
    head: function (h) { var m = V.mdl; return m ? project(m.position.x + 0.15, h || 5.8, m.position.z) : null; },
    preview: function (L) { if (L) renderLook(L, true); else renderLook(page.look || realLook(), !!page.look); },
    refresh: function () { if (page.on) render(); D.want(page.decorPrev || S.load().decor || {}, true); homeDot(); },
    project: project,
    state: function () {
      return { on: page.on, mode: page.mode, sub: page.sub, dsub: page.dsub, sel: page.sel, pose: V.pose, t: +V.t.toFixed(2), active: V.active, yaw: +V.yaw.toFixed(2),
        mixY: +V.mixY.toFixed(2), look: page.look, real: realLook(), decor: S.load().decor, cozy: page.on ? cozyScore() : null, decor3d: D.state(),
        cam: V.shown ? V.shown.p.toArray().map(function (v) { return +v.toFixed(2); }) : null, classic: page.classic,
        fog: fog.id, pop: !!V.pop, warm: { started: WARM.started, room: WARM.roomBoost, decorWait: Object.keys(decorWait) } };
    }
  };
})();
