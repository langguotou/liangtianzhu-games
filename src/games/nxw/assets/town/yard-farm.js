/* 奶蛙小窝 0.10.205 · 小院菜园 NaiwaYardFarm
 *
 * 小院（town.js）薄荷花房西边开 6 块圆润的木框菜地（3D，跟着小院昼夜），种三样：
 *   星光草莓（4 小时，收 6 颗 → 宠物零食「草莓软糖」）、奶油南瓜（8 小时，收 3 个 → 公会大锅的高级食材，另给饼干）、黄金胡萝卜（2 小时，收 5 根 → 饼干）。
 * 自己的菜可以浇一次水（剩下的时间 −20%）。熟了放太久，好友会顺手“摸走”1 颗（每块地最多被摸 1 次，记在篱笆访客日志里），
 * 日志里点「坐火车去摸回来」或底部「坐小火车去串门」：小火车“咔嚓”进站，到好友的菜园——熟的能摸走（每位好友每天最多 2 颗），干的能帮忙浇水（+饼干）。
 * 好友现在是本机模拟（NaiwaSocial 的模拟好友），他们的菜园按好友 id + 日期生成；接正式后台时改 friendFarm()/steal()/water() 三处。
 * 本机存档 localStorage naiwa-farm-v1；发东西：饼干走 NaiwaHost.grant + commit，草莓走 NaiwaPets.creditItem。
 * town.js 调用：mount(api) 建模型、frame(dt, night)、tap(x, z) 点到菜地返回 true、hide()；对外 open()、count(id)、take(id)、debug。
 */
(function () {
  'use strict';
  if (window.NaiwaYardFarm) return;
  var KEY = 'naiwa-farm-v1', HOUR = 3600e3;
  var CROPS = {
    carrot: { name: '黄金胡萝卜', grow: 2 * HOUR, yield: 5, cookies: 15, color: 0xf2a24a, tip: '收获换饼干' },
    strawberry: { name: '星光草莓', grow: 4 * HOUR, yield: 6, snack: 'gummy', color: 0xec6f7c, tip: '收获变成宠物的草莓软糖' },
    pumpkin: { name: '奶油南瓜', grow: 8 * HOUR, yield: 3, cookies: 20, pot: true, color: 0xf0b25a, tip: '公会大锅的高级食材，另给饼干' }
  };
  var ORDER = ['carrot', 'strawberry', 'pumpkin'];
  var PLOTS = [[-6.6, -2.75], [-5.6, -2.75], [-4.6, -2.75], [-6.6, -1.75], [-5.6, -1.75], [-4.6, -1.75]], PW = 0.86, PD = 0.74;
  var ICON = {
    carrot: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 29 9 12h14z" fill="#f2a24a" stroke="#5a4636" stroke-width="1.6" stroke-linejoin="round"/><path d="M16 12c-1-4-4-6-6-6 2 2 3 4 3 6M16 12c0-5 1-7 2-9 1 3 0 6-1 9M17 12c2-3 5-4 7-4-2 2-4 3-5 4" fill="#8cc97a" stroke="#5a4636" stroke-width="1.4" stroke-linejoin="round"/><path d="M12 17h4M13 21h3" stroke="#c97a2e" stroke-width="1.4" stroke-linecap="round"/></svg>',
    strawberry: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 28C8 22 6 15 9 11c3-3 11-3 14 0 3 4 1 11-7 17z" fill="#ec6f7c" stroke="#5a4636" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 10c2-3 4-4 6-4s4 1 6 4c-2 0-4 1-6 1s-4-1-6-1z" fill="#8cc97a" stroke="#5a4636" stroke-width="1.4" stroke-linejoin="round"/><g fill="#fff3d6"><circle cx="13" cy="16" r="1"/><circle cx="19" cy="15" r="1"/><circle cx="16" cy="20" r="1"/><circle cx="12" cy="21" r="0.9"/><circle cx="20" cy="20" r="0.9"/></g></svg>',
    pumpkin: '<svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="19" rx="12" ry="9" fill="#f0b25a" stroke="#5a4636" stroke-width="1.6"/><path d="M16 10c-3 3-3 15 0 18M16 10c3 3 3 15 0 18M9 12c-2 4-2 10 1 15M23 12c2 4 2 10-1 15" fill="none" stroke="#c98a3a" stroke-width="1.3"/><path d="M16 10c0-3 1-5 3-6" fill="none" stroke="#7a9a5a" stroke-width="2.2" stroke-linecap="round"/></svg>',
    water: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3 5 6 8 6 12a6 6 0 0 1-12 0c0-4 3-7 6-12z" fill="#9fd3e8" stroke="#5a4636" stroke-width="1.5" stroke-linejoin="round"/></svg>',
    train: '<svg viewBox="0 0 160 70" aria-hidden="true"><g stroke="#5a4636" stroke-width="2.4" stroke-linejoin="round"><rect x="6" y="22" width="44" height="30" rx="9" fill="#fff1d6"/><rect x="56" y="22" width="44" height="30" rx="9" fill="#ffd9cf"/><path d="M106 52V18h26c8 0 14 6 14 14v20z" fill="#f6c86a"/><rect x="118" y="6" width="10" height="14" rx="3" fill="#c9a27a"/><rect x="14" y="28" width="12" height="10" rx="3" fill="#bfe0ea"/><rect x="30" y="28" width="12" height="10" rx="3" fill="#bfe0ea"/><rect x="64" y="28" width="12" height="10" rx="3" fill="#bfe0ea"/><rect x="80" y="28" width="12" height="10" rx="3" fill="#bfe0ea"/><rect x="112" y="24" width="14" height="12" rx="3" fill="#bfe0ea"/></g><g fill="#5a4636"><circle cx="18" cy="56" r="6"/><circle cx="40" cy="56" r="6"/><circle cx="68" cy="56" r="6"/><circle cx="90" cy="56" r="6"/><circle cx="116" cy="56" r="6"/><circle cx="138" cy="56" r="6"/></g></svg>'
  };
  function H() { return window.NaiwaHost; }
  function now() { return Date.now(); }
  function day() { var h = H(); return h && h.day ? h.day() : new Date(now() + 8 * 3600e3).toISOString().slice(0, 10); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { if (api && api.toast) api.toast(t); else { var h = H(); if (h && h.toast) h.toast(t); } }
  function hm(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / HOUR), m = Math.ceil(ms % HOUR / 60e3); if (m === 60) { h++; m = 0; } return h ? h + ' 小时 ' + m + ' 分' : m + ' 分钟'; }

  // ---------------------------------------------------------------- 存档
  var st = null;
  function blank() { return { v: 1, plots: PLOTS.map(function () { return { c: '', t: 0, w: false, stolen: 0 }; }), bag: { carrot: 0, strawberry: 0, pumpkin: 0 }, log: [], visit: { day: '', who: {} }, npcAt: 0, got: 0 }; }
  function load() {
    if (st) return st;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
    if (!st || st.v !== 1 || !Array.isArray(st.plots)) st = blank();
    while (st.plots.length < PLOTS.length) st.plots.push({ c: '', t: 0, w: false, stolen: 0 });
    st.plots.forEach(function (p) { if (p.c && !CROPS[p.c]) { p.c = ''; p.t = 0; } });
    if (!st.bag) st.bag = {}; ORDER.forEach(function (k) { st.bag[k] = Math.max(0, st.bag[k] | 0); });
    if (!Array.isArray(st.log)) st.log = [];
    if (!st.visit || typeof st.visit !== 'object') st.visit = { day: '', who: {} };
    if (st.visit.day !== day()) st.visit = { day: day(), who: {} };
    return st;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; } }
  function info(p) {
    if (!p.c) return { state: 'empty' };
    var C = CROPS[p.c], need = C.grow * (p.w ? 0.8 : 1), left = p.t + need - now();
    return { state: left <= 0 ? 'ripe' : 'grow', left: left, frac: Math.min(1, (now() - p.t) / need), crop: C, n: Math.max(1, C.yield - (p.stolen | 0)) };
  }

  // ---------------------------------------------------------------- 发东西
  function grantCrop(id, n, key) {
    var C = CROPS[id], out = [];
    var h = H(), d = h && h.data && h.data();
    if (C.cookies && d) { var g = h.grant(C.cookies * n, 0); if (h.commit) h.commit(); out.push('饼干 +' + ((g && g.cookies) || C.cookies * n)); }
    if (C.snack && window.NaiwaPets && NaiwaPets.creditItem) { var r = NaiwaPets.creditItem('snack', C.snack, n, 'farm:' + key); if (r && r.ok) out.push('草莓软糖 ×' + n + '（宠物零食）'); }
    if (C.pot) { load().bag.pumpkin += n; out.push('南瓜 ×' + n + '（可以放进公会大锅）'); }
    return out;
  }
  function note(kind, data) { try { if (window.NaiwaRetention && NaiwaRetention.note) NaiwaRetention.note(kind, data); } catch (e) {} }

  // ---------------------------------------------------------------- 自己的菜地
  function plant(i, id) {
    var s = load(), p = s.plots[i]; if (!p || p.c || !CROPS[id]) return false;
    p.c = id; p.t = now(); p.w = false; p.stolen = 0; save(); dirty = true;
    toast('种下了' + CROPS[id].name + '，' + hm(CROPS[id].grow) + '后成熟'); return true;
  }
  function water(i) {
    var s = load(), p = s.plots[i], f = info(p); if (f.state !== 'grow' || p.w) return false;
    p.w = true; save(); dirty = true; sparkle(i, 0x9fd3e8); toast('浇好水啦，剩下的时间少了两成'); return true;
  }
  function harvest(i) {
    var s = load(), p = s.plots[i], f = info(p); if (f.state !== 'ripe') return false;
    var id = p.c, n = f.n, key = i + ':' + p.t;
    p.c = ''; p.t = 0; p.w = false; p.stolen = 0; s.got++; save(); dirty = true;
    var out = grantCrop(id, n, key); save();
    sparkle(i, CROPS[id].color);
    toast('收获' + CROPS[id].name + ' ×' + n + '：' + out.join('，'));
    note('farm', { crop: CROPS[id].name, n: n });
    return true;
  }
  // 好友顺手摸菜（模拟）：熟了超过 1 小时、还没被摸过的地，35% 被摸走 1 颗；20 分钟最多判一次
  function npcSteal() {
    var s = load(); if (now() - (s.npcAt || 0) < 20 * 60e3) return; s.npcAt = now();
    var fr = friendsCache(); if (!fr.length) return;
    s.plots.forEach(function (p, i) {
      var f = info(p); if (f.state !== 'ripe' || p.stolen || -f.left < HOUR) return;
      if (Math.random() < 0.35) { var who = fr[(Math.random() * fr.length) | 0]; p.stolen = 1; s.log.unshift({ t: now(), uid: who.uid, name: who.name, crop: p.c, n: 1, kind: 'steal' }); }
    });
    s.log = s.log.slice(0, 12); save();
  }

  // ---------------------------------------------------------------- 好友（模拟）的菜园
  var FR = { list: [], at: 0 };
  function friendsCache() {
    var a = window.NaiwaSocial && NaiwaSocial.adapter;
    if (a && now() - FR.at > 30e3) { FR.at = now(); a.friends.list().then(function (r) { if (r && r.ok) FR.list = r.friends.map(function (f) { return { uid: f.uid, name: f.remark || f.name, avatar: f.avatar }; }); }); }
    return FR.list;
  }
  function rng(seed) { var h = 2166136261; for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  function friendFarm(uid) {
    var r = rng(uid + ':' + day()), w = load().visit.who[uid] || {};
    return PLOTS.map(function (q, i) {
      var c = ORDER[(r() * 3) | 0], k = r(), state = k < 0.4 ? 'ripe' : k < 0.75 ? 'dry' : 'grow';
      if ((w.taken || []).indexOf(i) >= 0) state = 'taken';
      if ((w.watered || []).indexOf(i) >= 0) state = 'watered';
      return { c: c, state: state };
    });
  }
  function steal(uid, i) {
    var s = load(), w = s.visit.who[uid] || (s.visit.who[uid] = { taken: [], watered: [] });
    if ((w.taken || []).length >= 2) { toast('今天在这位好友家已经摸了 2 颗啦，留点给主人'); return false; }
    var pl = friendFarm(uid)[i]; if (!pl || pl.state !== 'ripe') return false;
    w.taken.push(i); s.bag[pl.c] = (s.bag[pl.c] | 0); var out = grantCrop(pl.c, 1, 'steal:' + uid + ':' + day() + ':' + i); save();
    toast('顺手摸走了 1 个' + CROPS[pl.c].name + '：' + out.join('，')); return true;
  }
  function waterFriend(uid, i) {
    var s = load(), w = s.visit.who[uid] || (s.visit.who[uid] = { taken: [], watered: [] });
    var pl = friendFarm(uid)[i]; if (!pl || pl.state !== 'dry') return false;
    w.watered.push(i); save();
    var h = H(); if (h && h.grant) { h.grant(8, 0); if (h.commit) h.commit(); }
    toast('帮好友浇了水，好友会记得你的～ 饼干 +8'); return true;
  }

  // ---------------------------------------------------------------- 3D 菜地（挂在小院场景里）
  var api = null, g3 = null, cells = [], dirty = true, t3 = 0, sparks = [];
  function mat(T, c) { return new T.MeshLambertMaterial({ color: c }); }
  function mount(o) {
    api = o; var T = o.T;
    if (g3) { if (g3.parent !== o.scene) o.scene.add(g3); return; }
    g3 = new T.Group(); g3.name = 'yard-farm'; o.scene.add(g3);
    var wood = mat(T, 0xc9a27a), wood2 = mat(T, 0xb48a62), soil = mat(T, 0x9b7a5a);
    PLOTS.forEach(function (q, i) {
      var c = new T.Group(); c.position.set(q[0], 0, q[1]);
      [[0, -PD / 2, PW + 0.12, 0.12], [0, PD / 2, PW + 0.12, 0.12], [-PW / 2, 0, 0.12, PD], [PW / 2, 0, 0.12, PD]].forEach(function (b) { var m = new T.Mesh(new T.BoxGeometry(b[2], 0.16, b[3]), wood); m.position.set(b[0], 0.08, b[1]); m.castShadow = true; c.add(m); });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (k) { var post = new T.Mesh(new T.CylinderGeometry(0.06, 0.07, 0.24, 8), wood2); post.position.set(k[0] * PW / 2, 0.12, k[1] * PD / 2); c.add(post); });
      var dirt = new T.Mesh(new T.BoxGeometry(PW - 0.06, 0.1, PD - 0.06), soil); dirt.position.y = 0.05; c.add(dirt);
      var crop = new T.Group(); c.add(crop);
      g3.add(c); cells.push({ g: c, crop: crop, key: '' });
    });
    // 小木牌
    var sign = new T.Group(); var post2 = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.8, 8), wood2); post2.position.y = 0.4; sign.add(post2);
    var board = new T.Mesh(new T.BoxGeometry(0.7, 0.36, 0.06), mat(T, 0xf3e3c6)); board.position.y = 0.8; sign.add(board);
    sign.position.set(-7.4, 0, -2.25); sign.rotation.y = 0.5; g3.add(sign);
    dirty = true;
  }
  function cropMesh(T, id, stage) {
    var G = new T.Group(), leaf = mat(T, 0x8cc97a), C = CROPS[id];
    var n = 6;
    for (var k = 0; k < n; k++) {
      var x = ((k % 3) - 1) * 0.24, z = (k < 3 ? -0.12 : 0.12);
      if (stage === 0) { var s0 = new T.Mesh(new T.SphereGeometry(0.03, 6, 4), mat(T, 0x6e5440)); s0.position.set(x, 0.11, z); G.add(s0); continue; }
      var hgt = stage === 1 ? 0.1 : 0.18;
      var sp = new T.Mesh(new T.ConeGeometry(0.05, hgt, 6), leaf); sp.position.set(x, 0.1 + hgt / 2, z); G.add(sp);
      if (stage >= 2) { var l2 = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), leaf); l2.scale.set(1, 0.5, 1); l2.position.set(x + 0.04, 0.2, z); G.add(l2); }
      if (stage === 3) {
        if (id === 'strawberry') { var b = new T.Mesh(new T.SphereGeometry(0.07, 10, 8), mat(T, C.color)); b.scale.set(1, 1.2, 1); b.position.set(x, 0.17, z + 0.05); G.add(b); }
        else if (id === 'carrot' && k % 2 === 0) { var cr = new T.Mesh(new T.ConeGeometry(0.06, 0.08, 8), mat(T, C.color)); cr.rotation.x = Math.PI; cr.position.set(x, 0.13, z); G.add(cr); }
      }
    }
    if (stage === 3 && id === 'pumpkin') { var pk = new T.Mesh(new T.SphereGeometry(0.2, 14, 10), mat(T, C.color)); pk.scale.set(1.2, 0.8, 1.2); pk.position.set(0, 0.24, 0); G.add(pk); var st2 = new T.Mesh(new T.CylinderGeometry(0.025, 0.03, 0.1, 6), mat(T, 0x7a9a5a)); st2.position.set(0, 0.4, 0); G.add(st2); }
    return G;
  }
  function refresh3d() {
    if (!api || !g3) return; var T = api.T, s = load();
    s.plots.forEach(function (p, i) {
      var f = info(p), stage = f.state === 'empty' ? -1 : f.state === 'ripe' ? 3 : f.frac < 0.25 ? 0 : f.frac < 0.6 ? 1 : 2;
      var key = p.c + ':' + stage, c = cells[i];
      if (c.key === key) return; c.key = key;
      while (c.crop.children.length) { var o = c.crop.children.pop(); o.traverse(function (m) { if (m.geometry) m.geometry.dispose(); }); }
      if (stage >= 0) c.crop.add(cropMesh(T, p.c, stage));
    });
  }
  function sparkle(i, color) { if (!api || !g3) return; var T = api.T, q = PLOTS[i]; for (var k = 0; k < 8; k++) { var m = new T.Mesh(new T.SphereGeometry(0.05, 6, 4), new T.MeshBasicMaterial({ color: color, transparent: true })); m.position.set(q[0] + (Math.random() - 0.5) * 0.6, 0.3, q[1] + (Math.random() - 0.5) * 0.5); g3.add(m); sparks.push({ m: m, t: 0, vy: 0.8 + Math.random() * 0.8 }); } }
  function frame(dt) {
    if (!g3) return;
    t3 += dt; if (dirty || t3 > 1) { t3 = 0; dirty = false; refresh3d(); }
    var s = load();
    cells.forEach(function (c, i) { var f = info(s.plots[i]); if (f.state === 'ripe') c.crop.position.y = 0.02 * Math.sin(now() / 300 + i); else c.crop.position.y = 0; });
    for (var k = sparks.length - 1; k >= 0; k--) { var sp = sparks[k]; sp.t += dt; sp.m.position.y += sp.vy * dt; sp.m.material.opacity = Math.max(0, 1 - sp.t / 0.9); if (sp.t > 0.9) { g3.remove(sp.m); sp.m.geometry.dispose(); sp.m.material.dispose(); sparks.splice(k, 1); } }
  }
  function tap(x, z) {
    for (var i = 0; i < PLOTS.length; i++) if (Math.abs(x - PLOTS[i][0]) < PW / 2 + 0.15 && Math.abs(z - PLOTS[i][1]) < PD / 2 + 0.15) { open(i); return true; }
    return false;
  }

  // ---------------------------------------------------------------- 界面（手账风卡片，挂在小院图层上）
  var el = null, view = { mode: 'mine', sel: -1, uid: '' };
  function host() { return (api && api.layer && api.layer()) || document.body; }
  function ensureUi() {
    if (el && el.root.isConnected) return el;
    var root = document.createElement('div'); root.className = 'yf-layer'; root.hidden = true;
    root.innerHTML = '<div class="yf-bg" data-yf="close"></div><section class="yf-sheet" role="dialog" aria-label="小院菜园"><header><b class="yf-title">小院菜园</b><button type="button" class="yf-x" data-yf="close" aria-label="关闭">×</button></header><div class="yf-body"></div></section>' +
      '<div class="yf-train" hidden><div class="yf-track"></div><div class="yf-loco">' + ICON.train + '</div><b>咔嚓——小火车进站啦</b></div>';
    root.addEventListener('click', onClick);
    host().appendChild(root);
    var chip = document.createElement('button'); chip.type = 'button'; chip.className = 'yf-chip'; chip.innerHTML = ICON.strawberry + '<span>菜园</span><em hidden></em>';
    chip.addEventListener('click', function (e) { e.stopPropagation(); open(-1); });
    host().appendChild(chip);
    el = { root: root, body: root.querySelector('.yf-body'), title: root.querySelector('.yf-title'), train: root.querySelector('.yf-train'), chip: chip };
    return el;
  }
  function chipDot() {
    if (!el) return; var s = load(), n = 0; s.plots.forEach(function (p) { var f = info(p); if (f.state === 'ripe' || f.state === 'empty') n++; });
    var em = el.chip.querySelector('em'); em.hidden = !n; em.textContent = n;
  }
  function open(sel) {
    ensureUi(); npcSteal(); view = { mode: 'mine', sel: sel, uid: '' };
    if (api && api.look) api.look(-5.0, -1.6);
    el.root.hidden = false; render();
  }
  function close() { if (el) el.root.hidden = true; }
  function plotCard(p, i) {
    var f = info(p), sel = view.sel === i ? ' sel' : '';
    if (f.state === 'empty') return '<div class="yf-plot empty' + sel + '"><small>第 ' + (i + 1) + ' 块地</small><p>种点什么？</p><div class="yf-seeds">' + ORDER.map(function (k) { var C = CROPS[k]; return '<button type="button" data-yf="plant:' + i + ':' + k + '">' + ICON[k] + '<b>' + C.name + '</b><small>' + hm(C.grow) + ' · 收 ' + C.yield + '</small></button>'; }).join('') + '</div></div>';
    var C = f.crop;
    if (f.state === 'ripe') return '<div class="yf-plot ripe' + sel + '"><i class="yf-ic">' + ICON[p.c] + '</i><b>' + C.name + '熟啦</b>' + (p.stolen ? '<small>被好友摸走了 1 个</small>' : '<small>' + esc(C.tip) + '</small>') + '<button type="button" class="yf-btn pri" data-yf="harvest:' + i + '">收获 ×' + f.n + '</button></div>';
    return '<div class="yf-plot grow' + sel + '"><i class="yf-ic">' + ICON[p.c] + '</i><b>' + C.name + '</b><i class="yf-bar"><u style="width:' + Math.round(f.frac * 100) + '%"></u></i><small>还要 ' + hm(f.left) + '</small>' +
      (p.w ? '<small class="ok">已经浇过水</small>' : '<button type="button" class="yf-btn" data-yf="water:' + i + '">' + ICON.water + '浇水（快两成）</button>') + '</div>';
  }
  function render() {
    var s = load();
    if (view.mode === 'friend') return renderFriend();
    if (view.mode === 'pick') return renderPick();
    el.title.textContent = '小院菜园';
    var log = s.log.slice(0, 5).map(function (L) { return '<li><span>' + esc(L.name) + ' 刚摸走了你 ' + L.n + ' 个' + esc(CROPS[L.crop] ? CROPS[L.crop].name : '菜') + '</span><button type="button" class="yf-btn sm" data-yf="visit:' + esc(L.uid) + '">坐火车去摸回来</button></li>'; }).join('');
    el.body.innerHTML = '<div class="yf-grid">' + s.plots.map(plotCard).join('') + '</div>' +
      '<div class="yf-bag">仓库：' + ORDER.map(function (k) { return '<span>' + ICON[k] + (s.bag[k] | 0) + '</span>'; }).join('') + '<small>南瓜可以放进公会大锅</small></div>' +
      '<div class="yf-log"><b>篱笆访客日志</b>' + (log ? '<ul>' + log + '</ul>' : '<p>还没有好友来过。熟了的菜放太久，好友会顺手摸走一个哦。</p>') + '</div>' +
      '<button type="button" class="yf-btn wide" data-yf="pick">坐小火车去好友家串门</button>';
    chipDot();
  }
  function renderPick() {
    var fr = friendsCache();
    el.title.textContent = '去谁家串门？';
    el.body.innerHTML = (fr.length ? '<div class="yf-friends">' + fr.map(function (f) { return '<button type="button" data-yf="visit:' + esc(f.uid) + '"><b>' + esc(f.name) + '</b><small>的菜园</small></button>'; }).join('') + '</div>' : '<p class="yf-empty">还没有好友。去「好友」里加几位吧。</p>') +
      '<button type="button" class="yf-btn wide ghost" data-yf="mine">回自己的菜园</button>';
  }
  function renderFriend() {
    var fr = friendsCache().filter(function (f) { return f.uid === view.uid; })[0] || { name: '好友' }, fp = friendFarm(view.uid), w = load().visit.who[view.uid] || {};
    el.title.textContent = fr.name + ' 的菜园';
    el.body.innerHTML = '<p class="yf-tip">熟了的可以顺手摸走（今天在这家还能摸 ' + Math.max(0, 2 - (w.taken || []).length) + ' 个），干巴巴的帮忙浇浇水。</p><div class="yf-grid">' + fp.map(function (pl, i) {
        var C = CROPS[pl.c];
        if (pl.state === 'ripe') return '<div class="yf-plot ripe"><i class="yf-ic">' + ICON[pl.c] + '</i><b>' + C.name + '熟了</b><button type="button" class="yf-btn pri" data-yf="steal:' + i + '">顺手摸一个</button></div>';
        if (pl.state === 'dry') return '<div class="yf-plot dry"><i class="yf-ic">' + ICON[pl.c] + '</i><b>' + C.name + '有点干</b><button type="button" class="yf-btn" data-yf="wfriend:' + i + '">' + ICON.water + '帮忙浇水</button></div>';
        if (pl.state === 'taken') return '<div class="yf-plot grow"><i class="yf-ic">' + ICON[pl.c] + '</i><b>已经摸过啦</b></div>';
        if (pl.state === 'watered') return '<div class="yf-plot grow"><i class="yf-ic">' + ICON[pl.c] + '</i><b>浇过水了</b><small class="ok">水灵灵的</small></div>';
        return '<div class="yf-plot grow"><i class="yf-ic">' + ICON[pl.c] + '</i><b>' + C.name + '</b><small>还在长</small></div>';
      }).join('') + '</div><button type="button" class="yf-btn wide ghost" data-yf="mine">坐火车回家</button>';
  }
  function train(then) {
    var t = el.train; t.hidden = false; t.classList.remove('go'); void t.offsetWidth; t.classList.add('go');
    try { if (window.NaiwaSfx) NaiwaSfx.play('boing'); } catch (e) {}
    setTimeout(function () { t.hidden = true; then(); }, 1700);
  }
  function onClick(e) {
    var b = e.target.closest('[data-yf]'); if (!b) return;
    var p = b.dataset.yf.split(':'), k = p[0];
    if (k === 'close') return close();
    if (k === 'plant') { plant(+p[1], p[2]); view.sel = +p[1]; return render(); }
    if (k === 'water') { water(+p[1]); return render(); }
    if (k === 'harvest') { harvest(+p[1]); return render(); }
    if (k === 'pick') { view.mode = 'pick'; return render(); }
    if (k === 'mine') { if (view.mode === 'friend') { view.mode = 'mine'; return train(render); } view.mode = 'mine'; return render(); }
    if (k === 'visit') { view.uid = p.slice(1).join(':'); view.mode = 'friend'; return train(render); }
    if (k === 'steal') { steal(view.uid, +p[1]); return render(); }
    if (k === 'wfriend') { waterFriend(view.uid, +p[1]); return render(); }
  }

  window.NaiwaYardFarm = {
    version: '0.1.0', key: KEY, crops: CROPS,
    mount: mount, frame: frame, tap: tap, open: open, close: close,
    hide: function () { close(); if (el && el.chip) el.chip.hidden = true; },
    show: function () { ensureUi(); el.chip.hidden = false; chipDot(); friendsCache(); },
    count: function (id) { return load().bag[id] | 0; },
    take: function (id, n) { var s = load(); n = n || 1; if ((s.bag[id] | 0) < n) return false; s.bag[id] -= n; save(); return true; },
    state: function () { var s = load(); return { plots: s.plots.map(function (p) { var f = info(p); return [p.c, f.state, Math.round((f.left || 0) / 60e3)]; }), bag: s.bag, log: s.log.length }; },
    debug: null
  };
})();
