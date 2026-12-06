/* 奶蛙小窝 · 小院宠物屋 NaiwaYardPets 1.1（0.10.143）
 *
 * 小院（屋外小院）里有两间手绘宠物小屋：粉色一开始就有，蓝色要用星砂解锁；每间能升到 3 级，多住一只宠物、多一些装饰
 * （规则和花费在 pets.js / pets.config.js 的 yard）。没放在小窝里的宠物住在这里，在小屋旁边溜达。
 *   - 点宠物：蹦一下、冒爱心（每只每天第一次亲密度 +1）；
 *   - 点小屋（或还没建的空地）：弹出小卡片，看谁住这里，解锁 / 升级。
 * 位置选在小窝门前大路下方、长椅左边那块空草地（一进小院竖屏手机就看得见；镜头一个单位约 39×27 像素）。
 * 不改运行包：包一层 renderer.render，画小院场景（body.courtyard-mode、奶蛙模型在这个场景里、不是小窝场景）之前放进小屋和宠物；
 * 点击在 canvas 上按屏幕距离判断，点中了才拦下（不影响点地面走路）。小屋和宠物不进小院的行走碰撞。
 */
(function () {
  'use strict';
  if (window.NaiwaYardPets) return;
  var ALL = window.NAIWA_PETS_CONFIG || {};
  var CFG = ALL.yard || {}, HOUSES = CFG.houses || [];
  var H = null, A = null, T = null;
  var V = { group: null, scene: null, cam: null, last: 0, sig: '', ents: [], houses: [], fx: [], tex: {} };
  var NAMES = ['粉粉小屋', '蓝蓝小屋'];

  function P() { return window.NaiwaPets; }
  function rnd() { return Math.random(); }
  function topOf(o) { while (o && o.parent) o = o.parent; return o; }
  function assets() {
    try { A = H && H.char() && H.char().runnerAssets(); } catch (e) { A = null; }
    if (A && A.THREE) T = A.THREE;
    return A;
  }
  function textTex(key, lines, bg) {
    if (V.tex[key]) return V.tex[key];
    var c = document.createElement('canvas'); c.width = 256; c.height = 128;
    var g = c.getContext('2d');
    g.fillStyle = bg || '#c98a55'; g.strokeStyle = '#4a3324'; g.lineWidth = 8;
    g.beginPath(); g.moveTo(24, 10); g.lineTo(232, 10); g.quadraticCurveTo(250, 10, 250, 28); g.lineTo(250, 100); g.quadraticCurveTo(250, 118, 232, 118); g.lineTo(24, 118); g.quadraticCurveTo(6, 118, 6, 100); g.lineTo(6, 28); g.quadraticCurveTo(6, 10, 24, 10); g.fill(); g.stroke();
    g.fillStyle = '#fff8e6'; g.textAlign = 'center'; g.font = '900 34px sans-serif';
    lines.forEach(function (l, i) { g.fillText(l, 128, lines.length > 1 ? 54 + i * 40 : 76); });
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return (V.tex[key] = t);
  }
  function heartTex() {
    if (V.tex.heart) return V.tex.heart;
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'); g.translate(32, 34); g.scale(2.3, 2.3);
    g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(-14, -2, -8, -14, 0, -6); g.bezierCurveTo(8, -14, 14, -2, 0, 8);
    g.fillStyle = '#ff7a9c'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#3d2b1f'; g.stroke();
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return (V.tex.heart = t);
  }

  // ------------------------------------------------------------ 小屋：按等级多加装饰；没解锁时是一块空地 + 木牌
  function house(K, color, lv, i) {
    var P2 = K.P, g = new T.Group();
    if (!lv) {
      var cost = (CFG.unlock || [0, 300])[i] || 0;
      g.add(K.block([P2(K.rbox(1.9, 0.06, 1.6, 0.05), 0xd9b98a, [0, 0.03, 0.1], null, true),
        P2(K.cyl(0.05, 0.05, 0.7, 8), 0x9a6b3e, [0.5, 0.35, 0.55]),
        P2(K.rbox(0.9, 0.06, 0.05, 0.02), 0xe9c58f, [0, 0.12, 0.85], null, true)], 0.025));
      var sign = new T.Sprite(new T.SpriteMaterial({ map: textTex('lock' + cost, [cost + ' 星砂', '建小屋']), transparent: true, depthWrite: false }));
      sign.position.set(0.5, 0.95, 0.55); sign.scale.set(1.15, 0.58, 1); sign.renderOrder = 4;
      g.add(sign);
      K.kit.shadow(g, 2.1, 1.8, [0, 0.008, 0.1], 0.12);
      return g;
    }
    var big = lv >= 3 ? 1.12 : 1;
    var parts = [
      P2(K.rbox(1.9 * big, 0.1, 1.6, 0.04), 0xe8d2aa, [0, 0.05, 0.1]),
      P2(K.rbox(1.6 * big, 1.0 * big, 1.3, 0.12), 0xfff1d6, [0, 0.6 * big, 0]),
      P2(K.rbox(1.05 * big, 0.12, 1.55, 0.05), color, [-0.42 * big, 1.28 * big, 0], [0, 0, 0.62]),
      P2(K.rbox(1.05 * big, 0.12, 1.55, 0.05), color, [0.42 * big, 1.28 * big, 0], [0, 0, -0.62]),
      P2(K.rbox(0.5, 0.62, 0.06, 0.2), 0x7a5236, [0, 0.42, 0.66], null, true),
      P2(K.cyl(0.25, 0.25, 0.06, 20), 0x7a5236, [0, 0.72, 0.66], [Math.PI / 2, 0, 0], true),
      P2(K.cyl(0.15, 0.15, 0.04, 18), 0xbfe6ff, [0.52 * big, 0.75 * big, 0.66], [Math.PI / 2, 0, 0], true),
      P2(K.rbox(0.7, 0.04, 0.4, 0.02), 0xff9ac6, [0, 0.1, 0.95], null, true),
      P2(K.ball(0.09, 0.09, 0.05), 0xffd36e, [0, 1.12 * big, 0.68], null, true)
    ];
    if (lv >= 2) {
      // 2 级：门前一圈小篱笆、两边花圃
      for (var k = -3; k <= 3; k++) { if (Math.abs(k) < 1) continue; parts.push(P2(K.rbox(0.08, 0.32, 0.08, 0.03), 0xf7e3c0, [k * 0.3, 0.2, 1.25 - Math.abs(k) * 0.05])); }
      parts.push(P2(K.rbox(1.95, 0.06, 0.05, 0.02), 0xf7e3c0, [0, 0.3, 1.2]));
      [-1, 1].forEach(function (s) {
        parts.push(P2(K.rbox(0.42, 0.1, 0.3, 0.05), 0x9a6b3e, [s * 0.95 * big, 0.08, 0.75]));
        [0xff8fb1, 0xffd36e, 0xffffff].forEach(function (c, j) { parts.push(P2(K.ball(0.07, 0.07, 0.07), c, [s * 0.95 * big + (j - 1) * 0.12, 0.2, 0.75], null, true)); });
      });
    }
    if (lv >= 3) {
      // 3 级：烟囱、门边两盏小灯笼、屋顶一颗星
      parts.push(P2(K.rbox(0.22, 0.4, 0.22, 0.04), 0xd98a6a, [0.5, 1.6, -0.25]));
      [-1, 1].forEach(function (s) {
        parts.push(P2(K.cyl(0.03, 0.03, 0.9, 6), 0x7a5236, [s * 0.45, 0.45, 1.05]));
        parts.push(P2(K.ball(0.1, 0.12, 0.1), 0xffc94a, [s * 0.45, 0.95, 1.05], null, true));
      });
      parts.push(P2(K.ball(0.13, 0.13, 0.06), 0xffd36e, [0, 1.72, 0], null, true));
    }
    g.add(K.block(parts, 0.03));
    K.kit.shadow(g, 2.3 * big, 2.0, [0, 0.01, 0.1], 0.25);
    return g;
  }

  function stateNow() { return P() && P().yardState ? P().yardState() : { lv: [1, 0], cap: [2, 0], residents: { housed: [], waiting: [] } }; }
  function build() {
    var K = P() && P().kit();
    if (!K) return false;
    V.group.children.slice().forEach(function (o) { V.group.remove(o); });
    V.fx = [];
    var st = stateNow();
    V.houses = HOUSES.map(function (h, i) {
      var g = house(K, h.color || 0xffb3c1, st.lv[i] || 0, i);
      g.position.set(h.x, 0, h.z);
      g.rotation.y = h.x < 0 ? 0.22 : -0.22;        // 两间小屋稍微朝向彼此
      V.group.add(g);
      return g;
    });
    // 每间小屋旁边两侧轮流站（不挡门、也不走到下面的提示字上）
    var perHouse = {};
    V.ents = st.residents.housed.map(function (r) {
      var hh = HOUSES[r.house] || { x: 0, z: 3 }, n = perHouse[r.house] = (perHouse[r.house] || 0) + 1;
      var inward = hh.x < 0 ? 1 : -1, side = n % 2 ? inward : -inward, far = n > 2 ? 0.45 : 0;
      var cx = hh.x + side * (1.25 + far), cz = hh.z + 0.35 + (n > 2 ? 0.45 : 0);
      var e = { id: r.id, skin: r.skin, cx: cx, cz: cz, x: cx + (rnd() - 0.5) * 0.6, z: cz + (rnd() - 0.5) * 0.4, tx: 0, tz: 0, walk: false, timer: rnd() * 2, yaw: 0, t: rnd() * 10, hop: 0, model: null };
      place(e);
      return e;
    });
    return true;
  }
  function place(e) {
    if (e.model) V.group.remove(e.model.root);
    e.model = P() && P().petModel(e.id, { color: e.skin });
    if (!e.model) return;
    e.model.root.scale.setScalar(CFG.scale || 0.62);
    V.group.add(e.model.root);
  }
  function frame(scene) {
    var now = performance.now() / 1000, dt = Math.min(0.05, now - (V.last || now)); V.last = now;
    if (V.scene !== scene || !V.group || V.group.parent !== scene) {
      V.scene = scene; V.group = new T.Group(); V.group.name = 'naiwa-yard-pets'; scene.add(V.group); V.sig = '';
    }
    V.group.visible = true;
    var st = stateNow(), sig = JSON.stringify([st.lv, st.residents.housed]);
    if (sig !== V.sig) { if (!build()) return; V.sig = sig; }
    var red = H && H.reduced();
    V.ents.forEach(function (e) {
      // 正式模型加载好了就换掉手绘占位
      if (!e.model || (!e.model.glb && window.NaiwaPetModels && NaiwaPetModels.hasGlb(e.id))) place(e);
      if (!e.model) return;
      e.t += dt; e.timer -= dt; e.hop = Math.max(0, e.hop - dt * 2.4);
      if (e.walk) {
        var dx = e.tx - e.x, dz = e.tz - e.z, d = Math.sqrt(dx * dx + dz * dz);
        if (d < 0.05 || e.timer <= 0) { e.walk = false; e.timer = 1.5 + rnd() * 3; }
        else { var sp = Math.min(d, 0.7 * dt); e.x += dx / d * sp; e.z += dz / d * sp; e.yaw = Math.atan2(dx, dz); }
      } else if (e.timer <= 0) {
        var a = rnd() * Math.PI * 2, r = 0.2 + rnd() * 0.6;
        e.tx = e.cx + Math.cos(a) * r; e.tz = e.cz + Math.sin(a) * r * 0.7;
        e.walk = true; e.timer = 5;
      } else e.yaw += (0.25 - e.yaw) * Math.min(1, dt * 2);   // 站着时慢慢转向镜头
      e.model.root.position.set(e.x, 0, e.z);
      e.model.root.rotation.y = e.yaw;
      e.model.pivot.position.y = (red ? 0 : e.walk ? Math.abs(Math.sin(e.t * 11)) * 0.07 : Math.max(0, Math.sin(e.t * 1.7)) * 0.015) + Math.sin(Math.min(1, e.hop) * Math.PI) * 0.5;
      e.model.pivot.rotation.z = red || !e.walk ? 0 : Math.sin(e.t * 11) * 0.06;
    });
    for (var i = V.fx.length - 1; i >= 0; i--) {
      var f = V.fx[i]; f.life += dt;
      f.s.position.y += dt * 0.9; f.s.material.opacity = Math.max(0, 1 - f.life / 1.1);
      if (f.life > 1.1) { V.group.remove(f.s); f.s.material.dispose(); V.fx.splice(i, 1); }
    }
  }

  // ------------------------------------------------------------ 点击：按屏幕距离找最近的宠物 / 小屋
  function project(x, y, z) {
    if (!V.cam || !T) return null;
    var c = document.getElementById('scene'), r = c.getBoundingClientRect(), v = new T.Vector3(x, y, z).project(V.cam);
    return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  }
  function onPointer(ev) {
    if (!document.body.classList.contains('courtyard-mode') || !V.group || !V.group.visible || !V.cam) return;
    if (ev.target !== document.getElementById('scene') || (ev.button != null && ev.button !== 0)) return;
    var best = null, bd = 1e9;
    V.ents.forEach(function (e) {
      var s = project(e.x, 0.35, e.z); if (!s) return;
      var d = Math.hypot(s[0] - ev.clientX, s[1] - ev.clientY);
      if (d < 30 && d < bd) { bd = d; best = { kind: 'pet', e: e }; }
    });
    HOUSES.forEach(function (h, i) {
      var s = project(h.x, 0.6, h.z); if (!s) return;
      var d = Math.hypot(s[0] - ev.clientX, s[1] - ev.clientY);
      if (d < 46 && d < bd) { bd = d; best = { kind: 'house', i: i }; }
    });
    if (!best) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (best.kind === 'pet') petIt(best.e); else openHouse(best.i);
  }
  function petIt(e) {
    e.hop = 1; e.walk = false; e.timer = 1.5;
    var s = new T.Sprite(new T.SpriteMaterial({ map: heartTex(), transparent: true, depthWrite: false }));
    s.position.set(e.x, 0.9, e.z); s.scale.set(0.45, 0.45, 1); s.renderOrder = 5; V.group.add(s); V.fx.push({ s: s, life: 0 });
    try { H && H.vibrate(8); } catch (x) {}
    var r = P().yardPet(e.id);
    if (r && r.first && r.bond) toast(P().species(e.id).name + '很开心，亲密度 +' + (CFG.petBond || 1) + '（每天一次）');
  }

  // ------------------------------------------------------------ 小屋卡片（挂在宠物页的浮层里，用同一套蜡笔样式）
  var card = null;
  function layer() { return document.querySelector('.pets-layer'); }
  function toast(text) {
    var t = layer() && layer().querySelector('.pt-toast');
    if (!t) { try { H.toast(text); } catch (e) {} return; }
    t.textContent = text; t.hidden = false; t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
    clearTimeout(toast.k); toast.k = setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.hidden = true; }, 200); }, 2400);
  }
  function openHouse(i) {
    var L = layer(); if (!L) return;
    if (!card) {
      card = document.createElement('div');
      card.className = 'pt-yard pt-card';
      L.appendChild(card);
      card.addEventListener('click', function (ev) {
        var a = ev.target.closest('[data-yard]'); if (!a || a.disabled) return;
        if (a.dataset.yard === 'close') { card.hidden = true; return; }
        var idx = +a.dataset.i, r = P().yardBuild(idx);
        if (r.ok) toast(r.lv === 1 ? NAMES[idx] + '建好啦！' : NAMES[idx] + '升到 ' + r.lv + ' 级，能多住一只啦');
        else toast(r.reason === 'sand' ? '星砂不够，还差 ' + r.need : r.reason === 'max' ? '已经是最高级' : '没有成功，稍后再试');
        render(idx);
      });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { card.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    }
    card.hidden = false;
    render(i);
  }
  function render(i) {
    var st = stateNow(), lv = st.lv[i] || 0, cap = st.cap ? st.cap[i] : 0, sand = (H && H.data() && H.data().starSand) || 0;
    var who = st.residents.housed.filter(function (r) { return r.house === i; });
    var cost = !lv ? (CFG.unlock || [0, 300])[i] || 0 : lv < 3 ? (CFG.upgrade || [200, 400])[lv - 1] || 0 : 0;
    var html = '<button type="button" class="pt-x" data-yard="close" aria-label="关闭"></button><b class="pt-yt">' + NAMES[i] + (lv ? ' · ' + lv + ' 级' : '（还没建）') + '</b>';
    if (lv) html += '<small>住了 ' + who.length + ' / ' + cap + ' 只' + (st.residents.waiting.length ? '，还有 ' + st.residents.waiting.length + ' 只在宠物小屋排队' : '') + '</small><div class="pt-yfaces">' +
      who.map(function (r) { return '<img src="' + P().face(r.id, r.skin, 96) + '" alt="' + P().species(r.id).name + '">'; }).join('') + '</div>';
    else html += '<small>建好后能住 ' + ((CFG.capacity || [0, 2])[1] || 2) + ' 只宠物</small>';
    if (lv < 3) html += '<button type="button" class="pt-mini orange" data-yard="build" data-i="' + i + '"' + (sand >= cost ? '' : ' disabled') + '>' + (lv ? '升到 ' + (lv + 1) + ' 级' : '建小屋') + ' · ' + cost + ' 星砂</button><small class="pt-ynote">' + (lv ? '多住一只，还会加' + (lv === 1 ? '篱笆和花圃' : '烟囱、灯笼和屋顶星星') : '') + '（现有星砂 ' + sand + '）</small>';
    else html += '<small class="pt-ynote">已经是最高级啦</small>';
    card.innerHTML = html;
  }

  var hooked = false;
  function hookRender() {
    if (hooked || !assets() || !A.renderer) return;
    hooked = true;
    var r = A.renderer, orig = r.render;
    r.render = function (scene, camera) {
      try {
        if (A.model && document.body.classList.contains('courtyard-mode') && topOf(A.model) === scene && scene !== A.scene) { V.cam = camera; frame(scene); }
        else {
          if (V.group && V.group.parent === scene) V.group.visible = false;
          if (card && !card.hidden && !document.body.classList.contains('courtyard-mode')) card.hidden = true;
        }
      } catch (e) { try { console.warn('[yard-pets]', e); } catch (x) {} }
      return orig.apply(this, arguments);
    };
  }
  window.NaiwaYardPets = {
    version: '1.1.0',
    openHouse: openHouse,
    // 测试用：小院里的 (x, z) 在屏幕上的位置（CSS 像素）；player 是奶蛙现在的位置
    project: function (x, z) { var p = project(x, 0, z); return p ? [Math.round(p[0]), Math.round(p[1])] : null; },
    player: function () { return A && A.model ? [+A.model.position.x.toFixed(2), +A.model.position.z.toFixed(2)] : null; },
    debug: function () { return { houses: V.houses.length, lv: stateNow().lv, pets: V.ents.map(function (e) { var s = project(e.x, 0.35, e.z); return { id: e.id, x: +e.x.toFixed(2), z: +e.z.toFixed(2), glb: !!(e.model && e.model.glb), screen: s && [Math.round(s[0]), Math.round(s[1])] }; }) }; }
  };
  function boot() {
    if (!window.NaiwaHost) return;
    NaiwaHost.when(function (host) {
      H = host;
      var tries = 0, iv = setInterval(function () { hookRender(); if (hooked || ++tries > 60) clearInterval(iv); }, 500);
      window.addEventListener('pointerdown', function (ev) { try { onPointer(ev); } catch (e) {} }, true);
    });
  }
  boot();
})();
