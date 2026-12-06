/* 奶蛙小窝 0.10.205 · 六章场地规则 NaiwaExpArena（由 exp-tactics.js 创建、转发）
 *
 * 用干净圆润的大块面做出六套不同的走位考题（不在内场撒碎石杂草）：
 *   第一章 森境双木桥：一条小溪横穿场地，只有两座木桥能过；有时会来“贪吃怪”直奔我方野餐篮，守住篮子多带回饼干。
 *   第二章 奶杏沙暴掩体：每隔一阵从西边刮暖金沙暴（减速、掉一点血），躲到砂岩柱的背风面，或者跟着慢慢移动的绿洲圈打。
 *   第三章 霜糖无栏浮冰岛：地面打滑有惯性；场地边缘是冰海——把怪狠狠击飞进冰海直接落海，自己滑进去会扣血弹回。
 *   第四章 贝母涨落潮：号角响后涨潮，低处变成浅水（奶蛙和怪都变慢，闪电打水里的怪 ×1.5），三座高礁石上不受影响。
 *   第五章 桧木屏风汤谷：三扇矮屏风挡住星弹、也挡路；温泉眼定时喷发，踩上去的重甲怪会被烫软（6 秒不挡伤害）。
 *   第六章 云端分离折跃岛：三座不相连的浮空圆台，踩弹跳云垫跳过去；远程怪站在两边的小岛上；星弹穿过星门会分裂。
 * 只影响这一章的战斗；公会特别战（B.special）照样生效。
 */
(function () {
  'use strict';
  if (window.NaiwaExpArena) return;
  var TAU = Math.PI * 2;
  function rr(a, b) { return a + Math.random() * (b - a); }

  function create(I, H) {
    var B = I.B, p = I.p, C = I.C, T = I.T, F = I.F, ctx = I.ctx, AR = I.AR, st = I.st, ui = I.ui, sfx = I.sfx;
    var CH = (ctx.chapter && ctx.chapter.id) || 'cream', root = H.root, mat = H.mat, say = H.say;
    var A = (C.arena || {})[CH] || {};
    var g = new T.Group(); g.name = 'exp-arena-' + CH; root.add(g);
    var S = { t: 0, phase: '', mv: 1, lastZ: p.z, high: 0, storm: 0 };
    var basicMats = {}, vcToonMat = null;
    function getVcToon() {
      if (!vcToonMat) vcToonMat = mat(0xffffff, { vertexColors: true });
      return vcToonMat;
    }
    function basicMat(color, o) {
      var op = o && o.opacity != null ? o.opacity : 1;
      var tr = !o || o.transparent !== false;
      var dw = o && o.depthWrite === true;
      var key = color + ':' + op + ':' + (tr ? 1 : 0) + ':' + (dw ? 1 : 0);
      if (basicMats[key]) return basicMats[key];
      basicMats[key] = new T.MeshBasicMaterial({ color: color, transparent: tr, opacity: op, depthWrite: dw });
      return basicMats[key];
    }
    function add(m, isStatic) {
      if (isStatic) { m.matrixAutoUpdate = false; m.updateMatrix(); }
      g.add(m); return m;
    }
    // 静态零件合并（保持原色、合批为 1 个 Draw Call）
    function mergeParts(parts, useVertexColor) {
      var pos = [], nor = [], colr = [], idx = [], off = 0, nm = new T.Matrix3(), v = new T.Vector3();
      for (var pi = 0; pi < parts.length; pi++) {
        var pt = parts[pi], geo = pt.g, P = geo.attributes.position, N = geo.attributes.normal;
        nm.getNormalMatrix(pt.m);
        for (var i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(pt.m); pos.push(v.x, v.y, v.z);
          if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); }
          if (useVertexColor) colr.push(pt.c.r, pt.c.g, pt.c.b);
        }
        if (geo.index) { for (var j = 0; j < geo.index.count; j++) idx.push(geo.index.getX(j) + off); }
        else { for (var k = 0; k < P.count; k++) idx.push(k + off); }
        off += P.count;
        if (pt.own) geo.dispose();
      }
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      if (nor.length) out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      if (useVertexColor) out.setAttribute('color', new T.Float32BufferAttribute(colr, 3));
      out.setIndex(idx);
      out.computeBoundingSphere();
      return out;
    }
    function partMatrix(x, y, z, rx, ry, rz) {
      return new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(1, 1, 1));
    }
    function pushPart(list, geo, color, x, y, z, rx, ry, rz, own) {
      list.push({ g: geo, c: color != null ? new T.Color(color) : null, m: partMatrix(x, y, z, rx, ry, rz), own: own !== false });
    }
    function disk(r, color, y, o) {
      var matObj = (o && o.unique) ? new T.MeshBasicMaterial(Object.assign({ color: color, transparent: true, opacity: 1, depthWrite: false }, o)) : basicMat(color, o);
      var m = new T.Mesh(new T.CircleGeometry(r, 48), matObj);
      m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 1;
      return add(m);
    }
    function pushOutCircle(o, x, z, r) {
      var dx = o.x - x, dz = o.z - z, d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-8) { var d = Math.sqrt(d2); o.x = x + dx / d * r; o.z = z + dz / d * r; return true; }
      return false;
    }
    // 斜放的矩形（屏风）：把点推出去（预计算 cos/sin）
    function pushOutRect(o, R, pad) {
      var c = R.cos, s = R.sin, dx = o.x - R.x, dz = o.z - R.z;
      var lx = dx * c - dz * s, lz = dx * s + dz * c, hx = R.w / 2 + pad, hz = R.d / 2 + pad;
      if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) return false;
      if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = lx < 0 ? -hx : hx; else lz = lz < 0 ? -hz : hz;
      o.x = R.x + lx * c + lz * s; o.z = R.z - lx * s + lz * c; return true;
    }
    function inRect(x, z, R, pad) {
      var c = R.cos, s = R.sin, dx = x - R.x, dz = z - R.z;
      return Math.abs(dx * c - dz * s) < R.w / 2 + pad && Math.abs(dx * s + dz * c) < R.d / 2 + pad;
    }

    // ================================================================ 第一章：小溪 + 双木桥 + 野餐篮
    var BR = A.bridges || [-5, 5], Z0 = A.z0 != null ? A.z0 : -1.6, Z1 = A.z1 != null ? A.z1 : 0.4, BW = A.bw || 1.3, basket = null;
    function onBridge(x) { for (var i = 0; i < BR.length; i++) if (Math.abs(x - BR[i]) < BW) return true; return false; }
    function inStream(x, z) { return z > Z0 && z < Z1 && !onBridge(x); }
    function buildCream() {
      var w = new T.Mesh(new T.PlaneGeometry(AR * 2 + 6, Z1 - Z0), basicMat(0xbfe0e8, { opacity: 0.95 }));
      w.rotation.x = -Math.PI / 2; w.position.set(0, 0.012, (Z0 + Z1) / 2); w.renderOrder = 1; add(w, true);
      var edgeGeo = new T.PlaneGeometry(AR * 2 + 6, 0.16), edgeParts = [];
      pushPart(edgeParts, edgeGeo, null, 0, 0.014, Z0, -Math.PI / 2, 0, 0, false);
      pushPart(edgeParts, edgeGeo, null, 0, 0.014, Z1, -Math.PI / 2, 0, 0, false);
      var edges = new T.Mesh(mergeParts(edgeParts, false), basicMat(0xf4f8f2, { opacity: 0.9 }));
      edgeGeo.dispose(); edges.renderOrder = 1; add(edges, true);
      var bParts = [];
      var deckGeo = new T.BoxGeometry(BW * 2, 0.16, Z1 - Z0 + 1.2);
      var plankGeo = new T.BoxGeometry(BW * 2 + 0.04, 0.02, 0.06);
      var railGeo = new T.CylinderGeometry(0.07, 0.07, Z1 - Z0 + 1.2, 8);
      var postGeo = new T.CylinderGeometry(0.1, 0.12, 0.6, 8);
      for (var bi = 0; bi < BR.length; bi++) {
        var x = BR[bi];
        pushPart(bParts, deckGeo, 0xd6b086, x, 0.08, (Z0 + Z1) / 2, 0, 0, 0, false);
        for (var k = 0; k < 5; k++) pushPart(bParts, plankGeo, 0xb98f66, x, 0.17, Z0 - 0.4 + k * (Z1 - Z0 + 0.8) / 4, 0, 0, 0, false);
        for (var si = -1; si <= 1; si += 2) {
          var rx = x + si * (BW - 0.1);
          pushPart(bParts, railGeo, 0xc49b72, rx, 0.55, (Z0 + Z1) / 2, Math.PI / 2, 0, 0, false);
          pushPart(bParts, postGeo, 0xc49b72, rx, 0.3, Z0 - 0.5, 0, 0, 0, false);
          pushPart(bParts, postGeo, 0xc49b72, rx, 0.3, Z1 + 0.5, 0, 0, 0, false);
        }
      }
      var bridges = new T.Mesh(mergeParts(bParts, true), getVcToon());
      deckGeo.dispose(); plankGeo.dispose(); railGeo.dispose(); postGeo.dispose();
      add(bridges, true);
    }
    function basketMesh() {
      var pts = [];
      pushPart(pts, new T.CylinderGeometry(0.6, 0.5, 0.5, 18), 0xe2b07a, 0, 0.25, 0);
      pushPart(pts, new T.CylinderGeometry(0.62, 0.62, 0.06, 18), 0xf3c7c0, 0, 0.52, 0);
      pushPart(pts, new T.TorusGeometry(0.42, 0.05, 8, 20, Math.PI), 0xc98f5e, 0, 0.52, 0);
      pushPart(pts, new T.SphereGeometry(0.22, 12, 8), 0xfff1d6, 0.15, 0.62, 0);
      return new T.Mesh(mergeParts(pts, true), getVcToon());
    }
    function dropBasket() {
      if (!basket) return;
      if (basket.m) { g.remove(basket.m); if (basket.m.geometry) basket.m.geometry.dispose(); }
      basket = null;
    }
    function startBasket() {
      dropBasket();
      basket = { x: 0, z: A.basketZ || 5.5, hp: 100, max: 100, t: 0, m: basketMesh(), next: 3 };
      basket.m.position.set(basket.x, 0, basket.z); add(basket.m);
      ui.banner('保卫野餐篮！', '贪吃怪会从小溪那边冲过来偷吃，守在桥口拦住它们');
    }
    function updateBasket(dt) {
      if (!basket || basket.hp <= 0) return;
      basket.next -= dt;
      if (basket.next <= 0 && B.stage && !B.stage.done) {
        basket.next = A.greedyEvery || 7;
        var bx = BR[(Math.random() * BR.length) | 0];
        for (var i = 0; i < 3; i++) { var e = I.spawn('gummy', bx + rr(-2, 2), Z0 - rr(6, 9), false); e.tx = 'greedy'; e.greedy = true; e.hp = e.max = Math.round(e.max * 0.8); }
        say('greedy', bx, Z0 - 6, '贪吃怪来了！', 'big', 3);
      }
      basket.m.rotation.y = Math.sin(B.real * 2) * 0.05;
    }
    function greedyAI(e, dt) {
      if (!basket || basket.hp <= 0) { e.greedy = false; return false; }
      var tx = basket.x, tz = basket.z;
      // 过小溪要先走到最近的桥
      if (e.z < Z1 + 0.2 && !onBridge(e.x)) {
        var bx = BR[0], bd0 = Math.abs(BR[0] - e.x);
        for (var bi = 1; bi < BR.length; bi++) { var d0 = Math.abs(BR[bi] - e.x); if (d0 < bd0) { bd0 = d0; bx = BR[bi]; } }
        tx = bx; tz = Z1 + 0.6;
      }
      var dx = tx - e.x, dz = tz - e.z, d = Math.sqrt(dx * dx + dz * dz) || 1, sp = e.K.speed * 1.05 * (1 - (e.slow || 0));
      e.x += dx / d * sp * dt; e.z += dz / d * sp * dt; e.face = Math.atan2(dx, dz);
      var bdx = basket.x - e.x, bdz = basket.z - e.z;
      if (bdx * bdx + bdz * bdz < 1.21) {
        basket.hp -= 20; e.dead = true; e.deadT = 0.1; F.burst(basket.x, 0.8, basket.z, { n: 10, colors: [0xfff1d6, 0xf3c7c0], shape: 'candy', speed: 3, up: 3, size: 0.4 }); say('eat', basket.x, basket.z, '偷吃！', 'hurt', 0.8);
        if (basket.hp <= 0) { ui.banner('野餐篮被吃光了…', '下一次守在桥口拦住贪吃怪'); g.remove(basket.m); if (basket.m.geometry) basket.m.geometry.dispose(); basket.m = null; }
      }
      return true;
    }

    // ================================================================ 第二章：沙暴 + 砂岩柱 + 移动绿洲
    var PIL = A.pillars || [[-6, -4], [1, -9], [6.5, 1.5]], PR = A.pillarR || 1.1, oasis = null;
    function buildDune() {
      var pParts = [], lParts = [];
      var bodyGeo = new T.CylinderGeometry(PR * 0.85, PR, 2.4, 18);
      var topGeo = new T.SphereGeometry(PR * 0.86, 18, 10, 0, TAU, 0, Math.PI / 2);
      var leeGeo = new T.PlaneGeometry(4.2, PR * 2.4);
      for (var i = 0; i < PIL.length; i++) {
        var q = PIL[i];
        pushPart(pParts, bodyGeo, 0xe8c79a, q[0], 1.2, q[1], 0, 0, 0, false);
        pushPart(pParts, topGeo, 0xf0d6ad, q[0], 2.4, q[1], 0, 0, 0, false);
        pushPart(lParts, leeGeo, null, q[0] + 2.3, 0.013, q[1], -Math.PI / 2, 0, 0, false);
      }
      add(new T.Mesh(mergeParts(pParts, true), getVcToon()), true);
      var lees = new T.Mesh(mergeParts(lParts, false), basicMat(0xfff4dc, { opacity: 0.45 }));
      lees.renderOrder = 1; add(lees, true);
      bodyGeo.dispose(); topGeo.dispose(); leeGeo.dispose();
      oasis = { a: 0, x: 0, z: -3, m: disk(A.oasisR || 2.3, 0xbfe6dc, 0.014, { opacity: 0.9 }) };
      var rim = new T.Mesh(new T.RingGeometry((A.oasisR || 2.3) - 0.12, (A.oasisR || 2.3) + 0.06, 48), basicMat(0x9fd3c3));
      rim.rotation.x = -Math.PI / 2; rim.position.y = 0.015; rim.renderOrder = 1; oasis.rim = add(rim);
    }
    function leeOf(x, z) { for (var i = 0; i < PIL.length; i++) { var q = PIL[i]; if (x > q[0] + 0.3 && x < q[0] + 4.6 && Math.abs(z - q[1]) < PR + 0.45) return true; } return false; }
    function inOasis(x, z) { if (!oasis) return false; var dx = x - oasis.x, dz = z - oasis.z, r = A.oasisR || 2.3; return dx * dx + dz * dz < r * r; }
    function exposed(x, z) { return !leeOf(x, z) && !inOasis(x, z); }
    function updateDune(dt) {
      var cyc = A.stormCycle || [9, 2.5, 5], tot = cyc[0] + cyc[1] + cyc[2], t = S.t % tot;
      var ph = t < cyc[0] ? 'calm' : t < cyc[0] + cyc[1] ? 'warn' : 'storm';
      if (ph !== S.phase) {
        S.phase = ph;
        if (ph === 'warn') { ui.banner('沙暴要来了！', '躲到砂岩柱的背风面，或者站进绿洲圈'); sfx('wind'); }
        if (ui.weather) ui.weather(ph === 'storm' ? 'sandstorm' : ph === 'warn' ? 'sandwarn' : '');
      }
      oasis.a += dt * 0.11; oasis.x = Math.sin(oasis.a) * 6; oasis.z = -3 + Math.cos(oasis.a) * 4.5;
      oasis.m.position.set(oasis.x, 0.014, oasis.z); oasis.rim.position.set(oasis.x, 0.015, oasis.z);
      S.mv = 1;
      if (ph === 'storm') {
        if (Math.random() < 0.9) F.burst(p.x - 9, rr(0.3, 2.2), p.z + rr(-7, 7), { n: 1, colors: [0xf2d39a, 0xfff0c8], shape: 'dot', speed: 0.1, up: 0, grav: 0, size: 0.5, life: 0.9, vx: 16 });
        if (exposed(p.x, p.z) && p.air <= 0) {
          S.mv = 1 - (A.stormSlow || 0.4);
          var dmg = p.max * (A.stormDps || 0.02) * dt; if (p.hp - dmg > 1) p.hp -= dmg;
          say('storm', p.x, p.z, '沙暴！找掩体', 'hurt', 2.2); B.lastSrc = { src: 'storm' };
        }
        if (inOasis(p.x, p.z) && p.hp < p.max) p.hp = Math.min(p.max, p.hp + p.max * 0.01 * dt);
      }
      S.storm = ph === 'storm' ? 1 : 0;
    }

    // ================================================================ 第三章：浮冰岛（冰海边缘 + 打滑）
    var EDGE = A.edge || 1.4;
    function buildFrost() {
      var sea = new T.Mesh(new T.RingGeometry(AR - EDGE, AR + 8, 72), basicMat(0xbfdde8, { opacity: 0.95 })); sea.rotation.x = -Math.PI / 2; sea.position.y = 0.012; sea.renderOrder = 1; add(sea, true);
      var foam = new T.Mesh(new T.RingGeometry(AR - EDGE - 0.08, AR - EDGE + 0.12, 72), basicMat(0xffffff, { opacity: 0.9 })); foam.rotation.x = -Math.PI / 2; foam.position.y = 0.014; foam.renderOrder = 1; add(foam, true);
      B.txGrip = A.grip || 4.8;
    }
    function frostEnemy(e) {
      var sp2 = e.kx * e.kx + e.kz * e.kz;
      if (sp2 > 9) e.slideT = Math.max(e.slideT || 0, 0.25);
      var fs = A.fallSpeed || 5, lim = AR - EDGE;
      if (!e.boss && !e.dead && sp2 > fs * fs && e.x * e.x + e.z * e.z > lim * lim) {
        e.dead = true; e.deadT = 0; B.kills++; F.burst(e.x, 0.3, e.z, { n: 14, colors: [0xcfeaf5, 0xffffff], shape: 'dot', speed: 4, up: 4, size: 0.5 }); F.ring(e.x, e.z, 1.6, 0xffffff, 0.4);
        say('sea', e.x, e.z, e.elite ? '精英落海！' : '落海！', 'big', 0.5); sfx('splat'); I.dropGem(e.x * 0.9, e.z * 0.9, e.elite ? 6 : 1);
      }
    }
    function frostPlayer() {
      var r2 = p.x * p.x + p.z * p.z, lim = AR - EDGE + 0.15;
      if (r2 > lim * lim && p.air <= 0 && p.hp > 0) {
        var r = Math.sqrt(r2), v = Math.round(p.max * (A.fallDmg || 0.12)); p.hp = Math.max(1, p.hp - v);
        var k = (AR - EDGE - 3) / r; p.x *= k; p.z *= k; p.vx = p.vz = 0; p.inv = Math.max(p.inv, 1);
        ui.num(p.x, 2.6, p.z, '滑进冰海 -' + v, 'hurt'); ui.hurt(); sfx('splat'); B.lastSrc = { src: 'sea' };
      }
    }

    // ================================================================ 第四章：涨落潮 + 高礁石
    var ROCK = A.rocks || [[-7, -3], [7, -5], [0, 7]], RR = A.rockR || 2.1, water = null;
    function buildCoral() {
      var rParts = [], tParts = [];
      var rGeo = new T.CylinderGeometry(RR, RR + 0.25, 0.4, 32), tGeo = new T.CircleGeometry(RR - 0.1, 48);
      for (var i = 0; i < ROCK.length; i++) {
        var q = ROCK[i];
        pushPart(rParts, rGeo, 0xecd5c8, q[0], 0.02, q[1], 0, 0, 0, false);
        pushPart(tParts, tGeo, null, q[0], 0.225, q[1], -Math.PI / 2, 0, 0, false);
      }
      add(new T.Mesh(mergeParts(rParts, true), getVcToon()), true);
      var tops = new T.Mesh(mergeParts(tParts, false), basicMat(0xf6e6dc, { opacity: 1 }));
      tops.renderOrder = 1; add(tops, true);
      rGeo.dispose(); tGeo.dispose();
      water = disk(AR + 2, 0xbfe3ea, 0.03, { opacity: 0, unique: true });
    }
    function onRock(x, z) { var r2 = RR * RR; for (var i = 0; i < ROCK.length; i++) { var dx = x - ROCK[i][0], dz = z - ROCK[i][1]; if (dx * dx + dz * dz < r2) return true; } return false; }
    function wetAt(x, z) { return S.high > 0.5 && !onRock(x, z); }
    function updateCoral(dt) {
      var cyc = A.tideCycle || [8, 3, 7, 1.5], tot = cyc[0] + cyc[1] + cyc[2] + cyc[3], t = S.t % tot, ph, h;
      if (t < cyc[0]) { ph = 'calm'; h = 0; }
      else if (t < cyc[0] + cyc[1]) { ph = 'warn'; h = (t - cyc[0]) / cyc[1] * 0.4; }
      else if (t < cyc[0] + cyc[1] + cyc[2]) { ph = 'high'; h = 1; }
      else { ph = 'ebb'; h = 1 - (t - cyc[0] - cyc[1] - cyc[2]) / cyc[3]; }
      if (ph !== S.phase) { S.phase = ph; if (ph === 'warn') { ui.banner('涨潮号角！', '快站到高礁石上；泡在水里的怪挨闪电会更疼'); sfx('boss'); } }
      S.high = h; water.material.opacity = 0.55 * h; water.position.y = 0.03 + 0.05 * h;
      S.mv = wetAt(p.x, p.z) && p.air <= 0 ? 1 - (A.wetSlow || 0.35) : 1;
      if (S.mv < 1) say('wet', p.x, p.z, '泡在水里，走不快', 'block', 3);
    }

    // ================================================================ 第五章：屏风 + 温泉眼
    var SCR = (A.screens || [[-5, -4, 0.3], [5, -1, -0.4], [0, -9.5, 0]]).map(function (q) { return { x: q[0], z: q[1], a: q[2], cos: Math.cos(q[2]), sin: Math.sin(q[2]), w: A.screenW || 3.4, d: 0.32 }; });
    var VENT = (A.vents || [[-3.5, 3.5], [4.5, -6.5]]).map(function (q, i) { return { x: q[0], z: q[1], t: i * 3.5, st: 'idle' }; }), VR = A.ventR || 1.6;
    function buildEmber() {
      var sParts = [], pParts = [];
      for (var i = 0; i < SCR.length; i++) {
        var R = SCR[i], ca = R.cos, sa = R.sin;
        pushPart(sParts, new T.BoxGeometry(R.w, 1.15, 0.22), 0xc9a27a, R.x, 0.575, R.z, 0, R.a, 0);
        pushPart(sParts, new T.BoxGeometry(R.w - 0.3, 0.9, 0.24), 0xf6ebd9, R.x, 0.6, R.z, 0, R.a, 0);
        for (var k = 1; k < 3; k++) {
          var lx = -R.w / 2 + k * R.w / 3;
          pushPart(sParts, new T.BoxGeometry(0.06, 0.92, 0.26), 0xc9a27a, R.x + lx * ca, 0.6, R.z - lx * sa, 0, R.a, 0);
        }
      }
      var ringGeo = new T.TorusGeometry(VR, 0.18, 8, 32), poolGeo = new T.CircleGeometry(VR - 0.1, 48);
      for (var vi = 0; vi < VENT.length; vi++) {
        var v = VENT[vi];
        pushPart(sParts, ringGeo, 0xbcae9f, v.x, 0.08, v.z, Math.PI / 2, 0, 0, false);
        pushPart(pParts, poolGeo, null, v.x, 0.014, v.z, -Math.PI / 2, 0, 0, false);
      }
      add(new T.Mesh(mergeParts(sParts, true), getVcToon()), true);
      var pools = new T.Mesh(mergeParts(pParts, false), basicMat(0xd9eee6, { opacity: 0.9 }));
      pools.renderOrder = 1; add(pools, true);
      ringGeo.dispose(); poolGeo.dispose();
    }
    function updateEmber(dt) {
      var cyc = A.ventCycle || [5, 1.2, 2], tot = cyc[0] + cyc[1] + cyc[2], vr2 = VR * VR;
      for (var i = 0; i < VENT.length; i++) {
        var v = VENT[i];
        v.t += dt; var t = v.t % tot;
        var stt = t < cyc[0] ? 'idle' : t < cyc[0] + cyc[1] ? 'warn' : 'erupt';
        if (Math.random() < (stt === 'idle' ? 0.08 : 0.5)) F.burst(v.x + rr(-0.6, 0.6), 0.3, v.z + rr(-0.6, 0.6), { n: 1, color: 0xffffff, shape: 'dot', speed: 0.4, up: stt === 'erupt' ? 9 : 1.6, grav: -0.5, size: stt === 'erupt' ? 0.9 : 0.5, life: 0.9 });
        if (stt === 'erupt' && v.st !== 'erupt') {
          F.ring(v.x, v.z, VR + 0.3, 0xfff2e0, 0.5); sfx('wind');
          I.each(v.x, v.z, VR, function (e) { if (e.boss) return; if (e.tx === 'armored') { e.softT = A.softFor || 6; say('soft' + e.uid, e.x, e.z, '烫软了！'); } I.damage(e, 18 * st.atk, { react: true, crit: false, src: 'terrain' }); });
          var dx = p.x - v.x, dz = p.z - v.z;
          if (dx * dx + dz * dz < vr2 && p.air <= 0 && p.inv <= 0) { I.hurt(p.max * 0.06, v.x, v.z); B.lastSrc = { src: 'vent' }; }
        }
        v.st = stt;
      }
    }

    // ================================================================ 第六章：三座浮空岛 + 弹跳云垫
    var ISL = (A.islands || [[0, 1, 10], [-12.5, -7, 4.3], [12.5, -7, 4.3]]).map(function (q) { return { x: q[0], z: q[1], r: q[2] }; });
    var PADS = (A.pads || [[-7.4, -5.4, 1, -12.5, -7], [7.4, -5.4, 2, 12.5, -7], [-10.2, -5.2, 0, -5.4, -2.2], [10.2, -5.2, 0, 5.4, -2.2]]).map(function (q) { return { x: q[0], z: q[1], tx: q[3], tz: q[4], cd: 0 }; });
    var cachedGates = null, cachedGatesSrc = null, cachedGatesLen = -1;
    function buildAstra() {
      var cv = document.createElement('canvas'); cv.width = cv.height = 512; var c2 = cv.getContext('2d');
      c2.fillStyle = '#eceef8'; c2.fillRect(0, 0, 512, 512);
      for (var i = 0; i < 70; i++) { c2.fillStyle = ['#f7f8fd', '#e3e6f3', '#f1eef8'][i % 3]; c2.beginPath(); c2.arc(Math.random() * 512, Math.random() * 512, 18 + Math.random() * 46, 0, TAU); c2.fill(); }
      var tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(3, 3);
      var sea = new T.Mesh(new T.CircleGeometry(AR + 8, 64), new T.MeshBasicMaterial({ map: tex, depthWrite: false })); sea.rotation.x = -Math.PI / 2; sea.position.y = 0.01; sea.renderOrder = 1; add(sea, true);
      var sideParts = [], topParts = [], rimParts = [];
      for (var ii = 0; ii < ISL.length; ii++) {
        var q = ISL[ii];
        pushPart(sideParts, new T.CylinderGeometry(q.r, q.r * 0.82, 0.9, 48), 0xd9cfc3, q.x, -0.44, q.z);
        pushPart(topParts, new T.CircleGeometry(q.r, 48), null, q.x, 0.02, q.z, -Math.PI / 2, 0, 0);
        pushPart(rimParts, new T.RingGeometry(q.r - 0.1, q.r, 64), null, q.x, 0.021, q.z, -Math.PI / 2, 0, 0);
      }
      add(new T.Mesh(mergeParts(sideParts, true), getVcToon()), true);
      var tops = new T.Mesh(mergeParts(topParts, false), basicMat(0xefe9df, { opacity: 1 })); tops.renderOrder = 1; add(tops, true);
      var rims = new T.Mesh(mergeParts(rimParts, false), basicMat(0xcdbfb3, { transparent: false })); rims.renderOrder = 2; add(rims, true);
      var padGeo = new T.CircleGeometry(0.75, 48), padMat = basicMat(0xf6d08a, { opacity: 1 });
      var pRingGeo = new T.RingGeometry(0.5, 0.62, 24), prParts = [];
      for (var pi = 0; pi < PADS.length; pi++) {
        var pd = PADS[pi];
        pd.m = new T.Mesh(padGeo, padMat); pd.m.rotation.x = -Math.PI / 2; pd.m.position.set(pd.x, 0.025, pd.z); pd.m.renderOrder = 2; add(pd.m);
        pushPart(prParts, pRingGeo, null, pd.x, 0.027, pd.z, -Math.PI / 2, 0, 0, false);
      }
      var pRings = new T.Mesh(mergeParts(prParts, false), basicMat(0xffffff, { transparent: false })); pRings.renderOrder = 3; add(pRings, true);
      pRingGeo.dispose();
    }
    function onIsland(x, z, pad) {
      var pp = pad || 0;
      for (var i = 0; i < ISL.length; i++) { var q = ISL[i], dx = x - q.x, dz = z - q.z, r = q.r + pp; if (dx * dx + dz * dz < r * r) return q; }
      return null;
    }
    function astraPlayer(dt) {
      for (var i = 0; i < PADS.length; i++) {
        var pd = PADS[i];
        pd.cd -= dt;
        var pdx = p.x - pd.x, pdz = p.z - pd.z;
        if (pd.cd <= 0 && p.air <= 0 && pdx * pdx + pdz * pdz < 0.64 && I.jump) { pd.cd = 1.2; I.jump(pd.tx, pd.tz, 0.9, 'pad'); F.ring(pd.x, pd.z, 1.2, 0xf6d08a, 0.4); sfx('boing'); }
        if (pd.m) pd.m.scale.setScalar(1 + 0.08 * Math.sin(B.real * 4 + pd.x));
      }
      if (p.air > 0 || p.hp <= 0) return;
      if (!onIsland(p.x, p.z, 0.1)) {
        var best = null, bd = 1e9;
        for (var j = 0; j < ISL.length; j++) { var q = ISL[j], d0 = Math.sqrt((p.x - q.x) * (p.x - q.x) + (p.z - q.z) * (p.z - q.z)) - q.r; if (d0 < bd) { bd = d0; best = q; } }
        var dx = p.x - best.x, dz = p.z - best.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
        var v = Math.round(p.max * (A.fallDmg || 0.12)); p.hp = Math.max(1, p.hp - v);
        p.x = best.x + dx / d * (best.r - 1.6); p.z = best.z + dz / d * (best.r - 1.6); p.vx = p.vz = 0; p.inv = Math.max(p.inv, 1);
        ui.num(p.x, 2.6, p.z, '掉下云海 -' + v, 'hurt'); ui.hurt(); sfx('splat'); B.lastSrc = { src: 'void' };
      }
    }
    function astraEnemy(e) {
      if (e.isl == null && e.st !== 'spawn') {
        e.isl = 0;
        if (e.kind === 'shroom' && !e.boss) { var q = ISL[1 + ((Math.random() * 2) | 0)], a = rr(0, TAU), rd = rr(0, q.r - 1); e.x = q.x + Math.sin(a) * rd; e.z = q.z + Math.cos(a) * rd; e.isl = 1; e.ax = e.x; e.az = e.z; }
      }
      if (e.isl === 1) { var dx = e.x - e.ax, dz = e.z - e.az, d2 = dx * dx + dz * dz; if (d2 > 4) { var dq = Math.sqrt(d2); e.x = e.ax + dx / dq * 2; e.z = e.az + dz / dq * 2; } }
    }
    // 星弹穿过星门：从另一扇门出来，并且分裂成 3 枚（缓存星门列表避免每帧 filter）
    function getGates(TR) {
      if (cachedGatesSrc === TR.list && cachedGatesLen === TR.list.length) return cachedGates;
      cachedGatesSrc = TR.list; cachedGatesLen = TR.list.length;
      cachedGates = [];
      for (var i = 0; i < TR.list.length; i++) if (TR.list[i].kind === 'gate') cachedGates.push(TR.list[i]);
      return cachedGates;
    }
    function gateBall(b) {
      var TR = B.terrain; if (!TR || !TR.list || b.gated) return false;
      var gates = getGates(TR); if (gates.length < 2) return false;
      var gr = (C.terrain && C.terrain.gate.r) || 1.15, gr2 = gr * gr;
      for (var i = 0; i < gates.length; i++) {
        var m = gates[i], gx = b.x - m.x, gz = b.z - m.z;
        if (gx * gx + gz * gz > gr2) continue;
        var o = gates[(i + 1) % gates.length]; b.x = o.x; b.z = o.z; b.gated = true; b.dmg *= 1.25; b.size = (b.size || 1) * 1.3; b.life = Math.max(b.life, 0.6);
        var sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz) || 1, a0 = Math.atan2(b.vx, b.vz);
        var das = [-0.35, 0.35];
        for (var di = 0; di < 2; di++) { var da = das[di]; if (B.balls.length < 90) B.balls.push({ x: o.x, z: o.z, y: 1.1, vx: Math.sin(a0 + da) * sp, vz: Math.cos(a0 + da) * sp, dmg: b.dmg * 0.7, kind: b.kind, life: 0.6, split: false, bounce: 0, color: 0xd9c8ff, size: 0.9, hit: null, pierce: 0, gated: true }); }
        F.ring(o.x, o.z, 1.2, 0xd9c8ff, 0.3); say('gate', o.x, o.z, '星门分裂！', 'big', 2);
        return false;
      }
      return false;
    }

    // ================================================================ 分发
    if (CH === 'cream') buildCream();
    else if (CH === 'dune') buildDune();
    else if (CH === 'frost') buildFrost();
    else if (CH === 'coral') buildCoral();
    else if (CH === 'ember') buildEmber();
    else if (CH === 'astra') buildAstra();

    function solid(o, pad) {
      if (CH === 'dune') { for (var i = 0; i < PIL.length; i++) pushOutCircle(o, PIL[i][0], PIL[i][1], PR + pad); }
      else if (CH === 'ember') { for (var j = 0; j < SCR.length; j++) pushOutRect(o, SCR[j], pad); }
    }
    return {
      enemyAI: function (e, dt) { return e.greedy ? greedyAI(e, dt) : false; },
      enemyPost: function (e, dt) {
        if (e.dead) return;
        if (CH === 'cream' && !e.boss && inStream(e.x, e.z)) { e.slow = Math.max(e.slow || 0, 0.6); e.slowT = Math.max(e.slowT || 0, 0.2); }
        if (CH === 'dune' && S.storm && !e.boss && exposed(e.x, e.z)) { e.slow = Math.max(e.slow || 0, 0.3); e.slowT = Math.max(e.slowT || 0, 0.2); }
        if (CH === 'coral' && wetAt(e.x, e.z) && !e.boss) { e.slow = Math.max(e.slow || 0, 0.35); e.slowT = Math.max(e.slowT || 0, 0.2); }
        if (CH === 'frost') frostEnemy(e);
        if (CH === 'astra') astraEnemy(e);
        if (!e.boss) solid(e, e.r * 0.8);
      },
      playerPost: function (dt) {
        if (CH === 'cream' && p.air <= 0) {
          if (inStream(p.x, p.z)) { p.z = S.lastZ >= (Z0 + Z1) / 2 ? Z1 : Z0; p.vz = 0; say('river', p.x, p.z, '走木桥过河', 'block', 3); }
          S.lastZ = p.z;
        }
        if (CH === 'frost') frostPlayer();
        if (CH === 'astra') astraPlayer(dt);
        if (p.air <= 0) solid(p, 0.45);
      },
      ball: function (b) {
        if (CH === 'ember') { for (var i = 0; i < SCR.length; i++) if (inRect(b.x, b.z, SCR[i], 0.15)) { F.burst(b.x, 0.8, b.z, { n: 4, color: 0xf6ebd9, shape: 'dot', speed: 2, up: 1, size: 0.4, life: 0.3 }); return true; } }
        if (CH === 'astra') gateBall(b);
        return false;
      },
      mvMul: function () { return S.mv; },
      wet: function (e) { return CH === 'coral' && wetAt(e.x, e.z); },
      update: function (edt, dt) {
        S.t += edt;
        if (CH === 'cream') updateBasket(edt);
        else if (CH === 'dune') updateDune(edt);
        else if (CH === 'coral') updateCoral(edt);
        else if (CH === 'ember') updateEmber(edt);
      },
      sync: function () {},
      stage: function (St) {
        S.t = 0; S.phase = ''; S.mv = 1; S.lastZ = p.z;
        cachedGates = null; cachedGatesSrc = null; cachedGatesLen = -1;
        if (ui.weather) ui.weather('');
        dropBasket();
        if (CH === 'cream' && St && St.type === 'battle' && (St.tier | 0) >= 1 && !B.special && !St.tour && !B.basketDone && Math.random() < (A.basketChance || 0.6)) { B.basketDone = true; startBasket(); }
      },
      clear: function (St) {
        if (ui.weather) ui.weather('');
        if (basket) {
          if (basket.hp > 0) { B.bank.cookies += A.basketBonus || 40; ui.banner('野餐篮守住啦！', '多带回 ' + (A.basketBonus || 40) + ' 饼干'); }
          dropBasket();
        }
      },
      dispose: function () {
        if (ui.weather) ui.weather('');
        dropBasket();
        root.remove(g);
        var seenGeo = [], seenMat = [];
        g.traverse(function (o) {
          if (o.geometry && seenGeo.indexOf(o.geometry) < 0) { seenGeo.push(o.geometry); o.geometry.dispose(); }
          if (o.material && seenMat.indexOf(o.material) < 0) {
            seenMat.push(o.material);
            if (o.material.map && o.material.map.dispose) o.material.map.dispose();
            if (o.material.dispose) o.material.dispose();
          }
        });
        B.txGrip = 0;
      },
      state: function () { return { ch: CH, phase: S.phase, mv: S.mv, high: S.high, basket: basket ? basket.hp : null }; }
    };
  }

  window.NaiwaExpArena = { version: '0.1.0', create: create };
})();
