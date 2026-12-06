/* 奶蛙探险 · 地形机关 NaiwaExpTerrain 0.1（0.10.193）
 * 每章的可交互地形：exp-battle 在开局时 create(I)，每帧 update(dt)，换关 reset()，结束 dispose()。
 * 模型来自 W.PROP[kind]（exp-biomes.js 造），数值全在 exp.config.js 的 terrain 段。
 *   暖沙：流沙小漩涡（把怪卷到一起）、爆爆仙人掌桶（打一下四面射刺）、绿洲清泉（站进去回血，泉水会用完再慢慢回来）
 *   冰川：镜面滑冰区（奶蛙更快但刹不住、怪被打飞滑很远）、滚滚大雪球（打一下滚出去，越滚越大，冻住碰到的怪）、暖暖篝火炉（驱寒回血）
 *         ——冰川挨打会“着凉”变慢，篝火旁很快暖回来
 *   珊瑚：奇幻大水泡（怪碰到被困住浮起来，几秒后爆开炸周围；打它提前爆）、浅滩潮汐浪（定时一道浪横扫推怪）、珍珠大蚌壳（敲三下开出饼干和糖星）
 *   熔岩：间歇蒸汽喷口（定时喷：怪被掀飞，奶蛙站上去被托起当一次闪避）、熔岩泉眼（定时喷发：把首领引过去能烫掉它的护甲）
 *   星空：低重力星盘（站在上面闪避变成星星大跳，怪会浮起来变慢）、双生星门（奶蛙和星弹都能穿过去）
 * I = { B, p, C, W, F, ctx, AR, st, damage, hurt, each, jump, heal, dropGem, dropHeart, dropAtk, struck, sfx, ui }
 */
(function () {
  'use strict';
  if (window.NaiwaExpTerrain) return;
  var TAU = Math.PI * 2;
  function rr(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function create(I) {
    var B = I.B, p = I.p, C = I.C, W = I.W, F = I.F, ctx = I.ctx, AR = I.AR, st = I.st, TC = C.terrain || {};
    var ch = ctx.chapter || {}, MECH = ch.mechs || {};
    var list = [], gates = [], told = {};
    var T = { list: list, chill: 0 };
    if (!Object.keys(MECH).length) return null;

    function envK() { return (B.stage ? 1 + 0.22 * (B.stage.tier || 0) : 1) * Math.max(1, Math.sqrt(st.atk || 1)); }
    function hit(e, amt, o) { return I.damage(e, amt * envK(), Object.assign({ crit: false, src: 'terrain' }, o || {})); }
    function tell(key, title, sub) { if (told[key]) return; told[key] = 1; I.ui.banner(title, sub); }
    function radOf(kind) { var c = TC[kind] || {}; return kind === 'ice' ? c.rx || 5 : kind === 'quicksand' ? c.r : kind === 'lava' ? c.r : kind === 'stars' ? c.r : kind === 'oasis' ? c.r : kind === 'brazier' ? 1 : c.r || 1; }
    function spot(r, far) {
      for (var k = 0; k < 60; k++) {
        var a = rr(0, TAU), d = rr(far ? AR * 0.45 : 3.5 + r * 0.4, AR - Math.max(2.2, r * 0.75)), x = Math.sin(a) * d, z = Math.cos(a) * d;
        if (Math.hypot(x, z - 2) < r + 2.5) continue;
        var ok = true;
        for (var i = 0; i < list.length; i++) { var m = list[i]; if (Math.hypot(m.x - x, m.z - z) < m.rad + r + 1.4) { ok = false; break; } }
        if (ok) for (i = 0; i < B.props.length; i++) { var q = B.props[i]; if (Math.hypot(q.x - x, q.z - z) < r + 2.5) { ok = false; break; } }
        if (ok) return [x, z];
      }
      return [rr(-AR / 2, AR / 2), rr(-AR / 2, AR / 2)];
    }
    // 0.10.199：机关摆在固定的整齐位置（左右上方各一个；星门一对在左右两侧），重生回原位；底下一圈奶白细环
    var SLOTS = [[-5.2, -6], [5.2, -6]], slotI = 0;
    var RING = { cactus: 1.05, oasis: 0, lava: 0, stars: 0, vent: 0, brazier: 1.15, clam: 1.45, gate: 1.45 };
    function add(kind, o) {
      if (!W.PROP[kind] && !(kind === 'tide' && W.PROP.wave)) return null;
      var r = radOf(kind), s = (o && o.at) || SLOTS[slotI++] || spot(r, o && o.far);
      var g = W.PROP[kind === 'tide' ? 'wave' : kind]();
      g.position.set(s[0], 0, s[1]); ctx.scene.add(g);
      if (W.baseRing && RING[kind] != null) { var br = W.baseRing(RING[kind] || r + 0.12, { w: 0.09 }); g.add(br); }
      var m = Object.assign({ kind: kind, g: g, x: s[0], z: s[1], home: [s[0], s[1]], rad: r, st: 'idle', t: 0, cd: 0, phase: rr(0, 1), sq: 0, sqv: 0 }, o || {});
      list.push(m); return m;
    }

    // ------------------------------------------------------------ 摆放
    Object.keys(MECH).slice(0, 2).forEach(function (kind) {
      var n = Math.min(1, MECH[kind] | 0), c = TC[kind] || {};
      for (var i = 0; i < n; i++) {
        var m;
        if (kind === 'quicksand') { m = add(kind); if (m) { m.g.userData.disc.scale.set(c.r, 1, c.r); m.next = rr(2, c.every); } }
        else if (kind === 'oasis') { m = add(kind); if (m) m.pool = c.pool; }
        else if (kind === 'ice') { m = add(kind); if (m) { m.ang = rr(0, Math.PI); m.g.userData.disc.scale.set(c.rx, 1, c.rz); m.g.rotation.y = m.ang; } }
        else if (kind === 'snowball') { m = add(kind, { far: true }); if (m) { m.r = c.r0; m.g.scale.setScalar(c.r0); m.g.position.y = c.r0; } }
        else if (kind === 'bubble') { m = add(kind); if (m) { m.home = [m.x, m.z]; m.g.scale.setScalar(c.r); m.g.position.y = c.r + 0.2; m.wob = rr(0, TAU); } }
        else if (kind === 'tide') { m = add(kind, { at: [0, 0] }); if (m) { m.g.visible = false; m.next = rr(4, c.every); } }
        else if (kind === 'clam') { m = add(kind); if (m) { m.hits = 0; m.open = 0; } }
        else if (kind === 'vent') { m = add(kind); if (m) m.next = rr(1.5, c.every); }
        else if (kind === 'lava') { m = add(kind); if (m) m.next = rr(3, c.every); }
        else if (kind === 'stars') { m = add(kind, MECH.gate ? { at: [0, -8] } : null); if (m) m.g.userData.disc.scale.set(c.r, 1, c.r); }
        else if (kind === 'gate') {
          // 一对星门：两头离得远
          var a = add(kind, { at: [-9.5, 1] }); if (!a) continue;
          var b = add(kind, { at: [9.5, 1] });
          a.twin = b; b.twin = a; gates.push(a, b);
          [a, b].forEach(function (g) { g.g.rotation.y = Math.atan2(-g.x, -g.z); });
        }
        else m = add(kind);
      }
    });

    // ------------------------------------------------------------ 每帧
    var lastHp = p.hp, chillFx = 0;
    function inside(m, x, z, pad) {
      if (m.kind === 'ice') {
        var c = TC.ice, dx = x - m.x, dz = z - m.z, ca = Math.cos(m.ang), sa = Math.sin(m.ang);
        var u = dx * ca - dz * sa, v = dx * sa + dz * ca;   // 和 rotation.y 一致的局部坐标
        return (u * u) / ((c.rx + (pad || 0)) * (c.rx + (pad || 0))) + (v * v) / ((c.rz + (pad || 0)) * (c.rz + (pad || 0))) <= 1;
      }
      return Math.hypot(x - m.x, z - m.z) <= m.rad + (pad || 0);
    }
    function update(dt) {
      if (B.over) return;
      var t = B.t, mv = 1, grip = 14, onStars = false, chilly = MECH.ice || MECH.snowball || MECH.brazier, warm = false;
      // 着凉（冰川）：挨打一下变慢一点，慢慢回暖；篝火旁马上暖和
      if (chilly) {
        if (p.hp < lastHp - 0.5) { T.chill = Math.min(TC.chill.max, T.chill + TC.chill.perHit); if (T.chill > 0.2) tell('chill', '着凉啦', '去暖暖篝火炉旁边烤一烤'); }
        T.chill = Math.max(0, T.chill - TC.chill.decay * dt);
      }
      lastHp = p.hp;
      for (var i = 0; i < list.length; i++) {
        var m = list[i], c = TC[m.kind] || {}, g = m.g, U = g.userData;
        m.t += dt; m.cd -= dt;
        m.sqv += (-m.sq * 70 - m.sqv * 8) * dt; m.sq += m.sqv * dt;
        switch (m.kind) {
          // ---------------- 流沙小漩涡
          case 'quicksand': {
            m.next -= dt;
            if (m.st === 'idle') { U.mat.opacity = 0.55; U.disc.rotation.y += dt * 0.25; if (m.next <= 0) { m.st = 'warn'; m.t = 0; m.tel = F.tel('circle', false, m.x, m.z, { r: c.r }); } }
            else if (m.st === 'warn') { F.telSet(m.tel, clamp(m.t / c.warn, 0, 1)); U.disc.rotation.y += dt * 1.5; U.mat.opacity = 0.6 + 0.3 * Math.sin(m.t * 12); if (m.t >= c.warn) { F.telFree(m.tel); m.tel = null; m.st = 'on'; m.t = 0; I.sfx('boing'); tell('quicksand', '流沙小漩涡！', '把怪卷到一起，正好一锅端'); } }
            else if (m.st === 'on') {
              U.disc.rotation.y += dt * 4.5; U.mat.opacity = 0.95;
              B.enemies.forEach(function (e) {
                if (e.dead) return; var dx = m.x - e.x, dz = m.z - e.z, d = Math.hypot(dx, dz); if (d > c.r + e.r || d < 0.05) return;
                var k = c.pull * dt * (0.4 + 0.6 * d / c.r); e.x += dx / d * Math.min(d, k); e.z += dz / d * Math.min(d, k);
                e.slow = Math.max(e.slow, 0.35); e.slowT = Math.max(e.slowT || 0, 0.15);
                if (d < 1.3 && (e.qsCd || 0) < B.t) { e.qsCd = B.t + 0.3; hit(e, c.dmg, { noNum: true }); }
              });
              if (inside(m, p.x, p.z) && p.air <= 0) { var pdx = m.x - p.x, pdz = m.z - p.z, pd = Math.hypot(pdx, pdz) || 1; p.x += pdx / pd * Math.min(pd, c.pullP * dt); p.z += pdz / pd * Math.min(pd, c.pullP * dt); }
              if (Math.random() < 0.6) { var a = rr(0, TAU), rd = rr(0.5, c.r); F.burst(m.x + Math.sin(a) * rd, 0.2, m.z + Math.cos(a) * rd, { n: 1, color: 0xe2cfa4, shape: 'dot', speed: 0.6, up: 0.4, grav: 0, size: 0.5, life: 0.5 }); }
              if (m.t >= c.on) { m.st = 'idle'; m.t = 0; m.next = c.every * rr(0.85, 1.15); }
            }
            break;
          }
          // ---------------- 爆爆仙人掌桶
          case 'cactus': {
            if (m.st === 'gone') { if (m.t > c.respawn) { var s = m.home; m.x = s[0]; m.z = s[1]; g.position.set(m.x, 0, m.z); g.visible = true; m.st = 'idle'; m.t = 0; m.sqv = 12; } break; }
            if (m.st === 'idle' && I.struck(m.x, m.z, c.r)) { m.st = 'fuse'; m.t = 0; I.sfx('fuse'); }
            if (m.st === 'fuse') {
              W.setFlash(g, Math.sin(m.t * 40) > 0 ? 0.7 : 0.1); m.sq = 0.15 * Math.sin(m.t * 30);
              if (m.t >= c.fuse) {
                m.st = 'gone'; m.t = 0; g.visible = false; W.setFlash(g, 0);
                var a0 = rr(0, TAU), hitList = [];
                for (var n = 0; n < c.needles; n++) {
                  var a1 = a0 + n / c.needles * TAU, sx = Math.sin(a1), sz = Math.cos(a1);
                  for (var q = 1; q <= 5; q++) F.burst(m.x + sx * q * c.range / 5, 0.7, m.z + sz * q * c.range / 5, { n: 1, color: 0xf2ead6, shape: 'spark', speed: 0.5, up: 0, grav: 0, size: 0.45, life: 0.25 + q * 0.05 });
                  I.each(m.x, m.z, c.range, function (e, d) {
                    if (hitList.indexOf(e) >= 0) return; var ex = e.x - m.x, ez = e.z - m.z, al = ex * sx + ez * sz, sd = Math.abs(ex * sz - ez * sx);
                    if (al > 0 && sd < 0.55 + e.r) { hitList.push(e); hit(e, c.dmg, { knock: 3, dir: [sx, sz] }); }
                  });
                }
                F.ring(m.x, m.z, 2, 0xe8c9a0, 0.4); F.burst(m.x, 0.9, m.z, { n: 14, colors: [0x9fb594, 0xe9b0bd, 0xf2ead6], shapes: ['dot', 'star'], speed: 6, up: 4, size: 0.5, life: 0.6 });
                if (Math.hypot(p.x - m.x, p.z - m.z) < 1.4 && p.inv <= 0) I.hurt(8, m.x, m.z);
                B.shake = Math.max(B.shake, 0.35); I.sfx('boom'); tell('cactus', '爆爆仙人掌！', '打一下，四面八方射出尖刺');
              }
            }
            break;
          }
          // ---------------- 绿洲清泉
          case 'oasis': {
            var inP = inside(m, p.x, p.z) && p.air <= 0;
            if (inP && m.pool > 0 && m.cd <= 0 && p.hp < p.max) { var hv = Math.min(c.heal, m.pool); m.pool -= hv; m.cd = c.cd; I.heal(hv); tell('oasis', '绿洲清泉', '站在泉水里慢慢回血，泉水用完会再涌出来'); F.ring(m.x, m.z, c.r * 0.8, 0xb9d6cc, 0.4); }
            if (!inP) m.pool = Math.min(c.pool, m.pool + c.refill * dt);
            var fr = 0.45 + 0.55 * m.pool / c.pool; U.water.scale.set(c.r * fr, 1, c.r * fr);
            if (inP && Math.random() < 0.15) F.burst(p.x, 0.3, p.z, { n: 1, color: 0xd3e7e0, shape: 'dot', speed: 1, up: 1.5, size: 0.4, life: 0.5 });
            break;
          }
          // ---------------- 镜面滑冰区
          case 'ice': {
            if (inside(m, p.x, p.z) && p.air <= 0) { mv = Math.max(mv, c.speed); grip = Math.min(grip, c.grip); tell('ice', '镜面滑冰区', '在冰上跑得更快，可是刹不住哦'); if (Math.hypot(p.vx, p.vz) > 3 && Math.random() < 0.3) F.burst(p.x, 0.1, p.z, { n: 1, color: 0xffffff, shape: 'spark', speed: 0.4, up: 0.2, grav: 0, size: 0.35, life: 0.3 }); }
            B.enemies.forEach(function (e) { if (!e.dead && inside(m, e.x, e.z)) e.slideT = 0.12; });
            break;
          }
          // ---------------- 滚滚大雪球
          case 'snowball': {
            if (m.st === 'gone') { if (m.t > c.respawn) { var s2 = m.home; m.x = s2[0]; m.z = s2[1]; m.r = c.r0; g.scale.setScalar(m.r); g.position.set(m.x, m.r, m.z); g.visible = true; m.st = 'idle'; m.t = 0; } break; }
            if (m.st === 'idle') {
              if (I.struck(m.x, m.z, m.r + 0.2)) {
                var dx2 = m.x - p.x, dz2 = m.z - p.z, d2 = Math.hypot(dx2, dz2) || 1;
                m.vx = dx2 / d2; m.vz = dz2 / d2; m.st = 'roll'; m.t = 0; m.dist = 0; m.hit = []; I.sfx('slam');
                tell('snowball', '滚滚大雪球！', '越滚越大，碰到的怪都会冻住');
              }
            } else if (m.st === 'roll') {
              var step = c.speed * dt; m.x += m.vx * step; m.z += m.vz * step; m.dist += step;
              m.r = c.r0 + (c.r1 - c.r0) * Math.min(1, m.dist / c.len);
              g.scale.setScalar(m.r); g.position.set(m.x, m.r, m.z);
              U.ball.rotation.x += m.vz * step / m.r; U.ball.rotation.z -= m.vx * step / m.r;
              if (Math.random() < 0.7) F.burst(m.x - m.vx * m.r, 0.15, m.z - m.vz * m.r, { n: 1, color: 0xffffff, shape: 'snow', speed: 1, up: 1, size: 0.5, life: 0.5 });
              I.each(m.x, m.z, m.r, function (e) {
                if (m.hit.indexOf(e) >= 0) return; m.hit.push(e);
                hit(e, c.dmg * (0.7 + 0.5 * m.r / c.r1), { knock: 4, dir: [m.vx, m.vz], stag: 2 });
                if (!e.boss && !e.dead) { e.frozen = Math.max(e.frozen || 0, c.freeze); if (e.atk) I.dropAtk(e.atk); }
              });
              if (m.dist >= c.len || Math.hypot(m.x, m.z) > AR + 0.5) {
                m.st = 'gone'; m.t = 0; g.visible = false;
                F.burst(m.x, m.r, m.z, { n: 24, colors: [0xffffff, 0xe3eef2], shapes: ['snow', 'dot'], speed: 6, up: 4, size: 0.6, life: 0.8 }); F.ring(m.x, m.z, m.r + 1.5, 0xdcebf0, 0.4);
                I.each(m.x, m.z, m.r + 1.2, function (e) { if (m.hit.indexOf(e) < 0) hit(e, c.dmg * 0.5, { knock: 2, dir: [(e.x - m.x) / 2, (e.z - m.z) / 2] }); });
                I.sfx('boom'); B.shake = Math.max(B.shake, 0.3);
              }
            }
            break;
          }
          // ---------------- 暖暖篝火炉
          case 'brazier': {
            var fl = U.flame; fl.scale.set(1 + Math.sin(B.real * 9) * 0.08, 1 + Math.sin(B.real * 13 + 1) * 0.12, 1 + Math.cos(B.real * 9) * 0.08);
            U.glow.material.opacity = 0.42 + 0.1 * Math.sin(B.real * 7);
            if (Math.random() < 0.25) F.burst(m.x + rr(-0.3, 0.3), 1.3, m.z + rr(-0.3, 0.3), { n: 1, color: 0xf3c9a0, shape: 'dot', speed: 0.3, up: 1.6, grav: -0.5, size: 0.3, life: 0.8 });
            if (Math.hypot(p.x - m.x, p.z - m.z) < c.r) {
              warm = true; T.chill = Math.max(0, T.chill - c.warm * TC.chill.decay * dt);
              if (m.cd <= 0) { m.cd = 1; if (p.hp < p.max) I.heal(c.heal); tell('brazier', '暖暖篝火炉', '烤一烤，着凉马上好'); }
            }
            break;
          }
          // ---------------- 奇幻大水泡
          case 'bubble': {
            if (m.st === 'gone') { if (m.t > c.respawn) { var s3 = m.home; m.x = s3[0]; m.z = s3[1]; g.visible = true; m.st = 'idle'; m.t = 0; g.scale.setScalar(0.1); } break; }
            if (m.st === 'idle') {
              m.wob += dt * c.drift; m.x = m.home[0] + Math.sin(m.wob) * 1.2; m.z = m.home[1] + Math.cos(m.wob * 0.8) * 1.0;
              var gs = Math.min(c.r, g.scale.x + dt * 3); g.scale.set(gs * (1 + m.sq * 0.2), gs * (1 - m.sq * 0.2), gs * (1 + m.sq * 0.2));
              g.position.set(m.x, c.r + 0.25 + Math.sin(B.real * 2 + m.wob) * 0.15, m.z);
              var cap = null;
              for (var j = 0; j < B.enemies.length && !cap; j++) { var e2 = B.enemies[j]; if (!e2.dead && !e2.elite && e2.st !== 'spawn' && Math.hypot(e2.x - m.x, e2.z - m.z) < c.r + e2.r * 0.6) cap = e2; }
              if (cap) {
                m.st = 'hold'; m.t = 0; m.e = cap; cap.bubbled = 1; cap.st = 'stun'; cap.t = 0; cap.stunFor = c.hold + 0.3; if (cap.atk) I.dropAtk(cap.atk); m.sqv += 8; I.sfx('boing');
                tell('bubble', '奇幻大水泡！', '怪被泡泡困住，过一会儿“啵”地炸开；打它能提前戳破');
              } else if (I.struck(m.x, m.z, c.r)) { m.sqv -= 10; }
            } else if (m.st === 'hold') {
              var ce = m.e;
              if (!ce || ce.dead) { pop(m, 0.6); break; }
              ce.lift = Math.min(1.5, m.t * 2); ce.kx *= 0.5; ce.kz *= 0.5; m.x = ce.x; m.z = ce.z;
              g.position.set(m.x, ce.lift + 0.6 * ce.sc + 0.2, m.z); var bs = Math.max(c.r, ce.r * 1.7); g.scale.set(bs * (1 + Math.sin(B.real * 8) * 0.05), bs, bs * (1 - Math.sin(B.real * 8) * 0.05));
              if (I.struck(m.x, m.z, bs + 0.2)) pop(m, 1.5);
              else if (m.t >= c.hold) pop(m, 1);
            }
            break;
          }
          // ---------------- 浅滩潮汐浪
          case 'tide': {
            m.next -= dt;
            if (m.st === 'idle' && m.next <= 0) {
              m.a = Math.floor(rr(0, 4)) * Math.PI / 2 + rr(-0.3, 0.3);   // 浪往哪个方向推
              var bx = -Math.sin(m.a) * (AR + 1), bz = -Math.cos(m.a) * (AR + 1);
              m.tel = F.tel('line', false, bx, bz, { ang: m.a, len: 3.5, w: AR * 2 });
              m.st = 'warn'; m.t = 0; tell('tide', '潮汐浪来啦', '浪会把怪推走，奶蛙也会被冲一下');
            } else if (m.st === 'warn') {
              F.telSet(m.tel, clamp(m.t / c.warn, 0, 1));
              if (m.t >= c.warn) { F.telFree(m.tel); m.tel = null; m.st = 'go'; m.t = 0; m.pos = -(AR + 1); m.hit = []; g.visible = true; I.sfx('splat'); }
            } else if (m.st === 'go') {
              m.pos += c.speed * dt;
              var sx2 = Math.sin(m.a), sz2 = Math.cos(m.a);
              g.position.set(sx2 * m.pos, 0, sz2 * m.pos); g.rotation.y = m.a + Math.PI / 2; g.scale.set(AR * 2.2, 1.1, 1.1);
              U.mat.opacity = 0.62 * Math.min(1, (AR + 1 - Math.abs(m.pos)) / 3 + 0.3);
              var front = m.pos;
              B.enemies.forEach(function (e) {
                if (e.dead) return; var al = e.x * sx2 + e.z * sz2;
                if (al < front + 0.8 && al > front - 1.6) { if (m.hit.indexOf(e) < 0) { m.hit.push(e); hit(e, c.dmg, { noNum: false }); } e.kx = sx2 * c.push; e.kz = sz2 * c.push; }
              });
              var pa = p.x * sx2 + p.z * sz2;
              if (pa < front + 0.8 && pa > front - 1.6 && p.air <= 0) { p.vx += sx2 * c.pushP * 4 * dt * 10; p.vz += sz2 * c.pushP * 4 * dt * 10; p.x += sx2 * c.pushP * dt * 3; p.z += sz2 * c.pushP * dt * 3; }
              if (Math.random() < 0.8) { var off = rr(-AR, AR); F.burst(sx2 * front + Math.cos(m.a) * off, 1.0, sz2 * front - Math.sin(m.a) * off, { n: 1, color: 0xffffff, shape: 'dot', speed: 1.5, up: 2, size: 0.6, life: 0.4 }); }
              if (m.pos > AR + 1.5) { m.st = 'idle'; m.t = 0; g.visible = false; m.next = c.every * rr(0.85, 1.15); }
            }
            break;
          }
          // ---------------- 珍珠大蚌壳
          case 'clam': {
            if (m.st === 'gone') { U.lid.rotation.x = -1.0 * Math.max(0, 1 - m.t / 1.5) - 0.0; if (m.t > c.respawn) { m.st = 'idle'; m.hits = 0; m.t = 0; U.pearl.visible = true; U.lid.rotation.x = 0; g.visible = true; m.sqv = 10; } break; }
            U.lid.rotation.x = -0.12 - 0.08 * Math.sin(B.real * 1.6 + m.phase * 6);   // 一开一合在“呼吸”
            if (m.cd <= 0 && I.struck(m.x, m.z, c.r)) {
              m.hits++; m.cd = 0.35; m.sqv -= 14; W.setFlash(g, 0.6); setTimeout(function (mm) { return function () { W.setFlash(mm.g, 0); }; }(m), 90);
              F.burst(m.x, 0.6, m.z, { n: 5, colors: [0xf3e4ea, 0xffffff], shape: 'spark', speed: 3, up: 2, size: 0.4, life: 0.35 });
              I.ui.num(m.x, 1.6, m.z, m.hits + '/' + c.hits, 'block');
              if (m.hits >= c.hits) {
                m.st = 'gone'; m.t = 0; U.pearl.visible = false; U.lid.rotation.x = -1.0;
                B.bank.cookies += c.cookies; I.ui.num(m.x, 2.2, m.z, '+' + c.cookies + ' 饼干', 'big');
                for (var gq = 0; gq < c.gems; gq++) I.dropGem(m.x + rr(-0.8, 0.8), m.z + rr(-0.8, 0.8), 2);
                I.dropHeart(m.x, m.z + 0.8);
                F.burst(m.x, 0.8, m.z, { n: 26, colors: [0xfaf3ef, 0xf3e4ea, 0xe5cd95], shapes: ['star', 'dot', 'spark'], speed: 6, up: 6, size: 0.55, life: 0.9 });
                I.sfx('gem'); tell('clam', '珍珠大蚌壳', '敲三下，开出饼干和糖星');
              }
            }
            break;
          }
          // ---------------- 间歇蒸汽喷口
          case 'vent': {
            m.next -= dt;
            if (m.st === 'idle') { U.hole.color.setHex(0x5b524d); if (Math.random() < 0.05) F.burst(m.x, 0.8, m.z, { n: 1, color: 0xfdf8f2, shape: 'dot', speed: 0.3, up: 1.2, grav: -0.3, size: 0.8, life: 0.8 }); if (m.next <= 0) { m.st = 'warn'; m.t = 0; m.tel = F.tel('circle', true, m.x, m.z, { r: c.r }); } }
            else if (m.st === 'warn') {
              F.telSet(m.tel, clamp(m.t / c.warn, 0, 1)); U.hole.color.setRGB(0.36 + 0.5 * m.t / c.warn, 0.32 + 0.3 * m.t / c.warn, 0.3); m.sq = 0.06 * Math.sin(m.t * 30);
              if (Math.random() < 0.4) F.burst(m.x, 0.8, m.z, { n: 1, color: 0xfdf8f2, shape: 'dot', speed: 0.6, up: 2, size: 0.7, life: 0.5 });
              if (m.t >= c.warn) {
                F.telFree(m.tel); m.tel = null; m.st = 'idle'; m.t = 0; m.next = c.every * rr(0.85, 1.15); m.sqv += 12;
                F.burst(m.x, 0.8, m.z, { n: 22, colors: [0xfdf8f2, 0xf6efe6, 0xffffff], shape: 'dot', speed: 2.5, up: 9, grav: 1, size: 1.4, life: 1.1 });
                F.ring(m.x, m.z, c.r + 0.4, 0xf6efe6, 0.4);
                I.each(m.x, m.z, c.r, function (e) { hit(e, c.dmg, { knock: 2, dir: [(e.x - m.x) / 2, (e.z - m.z) / 2] }); if (!e.boss && !e.dead) { e.launchT = 0.9; e.st = 'stun'; e.t = 0; e.stunFor = 1.0; if (e.atk) I.dropAtk(e.atk); } });
                if (Math.hypot(p.x - m.x, p.z - m.z) < c.r && p.air <= 0) { I.jump(p.x + p.fx * 1.5, p.z + p.fz * 1.5, c.air, 'vent'); tell('vent', '蒸汽托起来啦', '站在喷口上，喷气时会把奶蛙托起来躲开攻击'); }
                I.sfx('flash');
              }
            }
            break;
          }
          // ---------------- 熔岩泉眼
          case 'lava': {
            m.next -= dt;
            if (m.st === 'idle') { U.pool.color.copy(U.base).multiplyScalar(0.85 + 0.1 * Math.sin(B.real * 2 + m.phase * 5)); if (Math.random() < 0.08) F.burst(m.x + rr(-1, 1), 0.2, m.z + rr(-1, 1), { n: 1, color: 0xf1ad86, shape: 'dot', speed: 0.3, up: 1.5, size: 0.35, life: 0.6 }); if (m.next <= 0) { m.st = 'warn'; m.t = 0; m.tel = F.tel('circle', true, m.x, m.z, { r: c.r }); } }
            else if (m.st === 'warn') {
              F.telSet(m.tel, clamp(m.t / c.warn, 0, 1)); U.pool.color.copy(U.base).multiplyScalar(1 + 0.25 * Math.sin(m.t * 18));
              if (Math.random() < 0.5) F.burst(m.x + rr(-1.2, 1.2), 0.3, m.z + rr(-1.2, 1.2), { n: 1, colors: [0xf1ad86, 0xf3c9a0], shape: 'dot', speed: 0.5, up: 3, size: 0.4, life: 0.5 });
              if (m.t >= c.warn) {
                F.telFree(m.tel); m.tel = null; m.st = 'idle'; m.t = 0; m.next = c.every * rr(0.85, 1.15);
                F.burst(m.x, 0.5, m.z, { n: 34, colors: [0xeaa27c, 0xf3c9a0, 0xfdf3e6], shapes: ['dot', 'spark'], speed: 6, up: 10, grav: 1, size: 0.6, life: 1.0 });
                F.ring(m.x, m.z, c.r + 0.5, 0xeaa27c, 0.5); B.shake = Math.max(B.shake, 0.3); I.sfx('boom');
                I.each(m.x, m.z, c.r, function (e) {
                  if (e.boss) {
                    hit(e, c.bossDmg, { stag: 1 }); e.stag = Math.min(e.stagMax, e.stag + e.stagMax * c.stag);
                    if (e.armor) { e.armor = false; if (e.parts && e.parts.armor) e.parts.armor.visible = false; F.shardBurst(e.x, 1.4, e.z, 20, 0xd8a687, 6); I.ui.banner('护甲烫掉啦！', '把首领引到熔岩泉眼旁边，喷发时能烫掉它的护甲'); I.sfx('break'); }
                    else I.ui.num(e.x, 4, e.z, '好烫！', 'big');
                  } else hit(e, c.enemyDmg, { knock: 3, dir: [(e.x - m.x) / 2, (e.z - m.z) / 2] });
                });
                if (Math.hypot(p.x - m.x, p.z - m.z) < c.r && p.inv <= 0 && p.air <= 0) I.hurt(c.dmg, m.x, m.z);
              }
            }
            if (B.boss && B.boss.armor && !B.boss.dead) tell('lavaBoss', '首领穿上了护甲', '把它引到熔岩泉眼旁边，等泉眼喷发！');
            break;
          }
          // ---------------- 低重力星盘
          case 'stars': {
            U.disc.rotation.y += dt * 0.3;
            if (inside(m, p.x, p.z)) { onStars = true; tell('stars', '低重力星盘', '在星盘上闪避会变成星星大跳'); if (Math.random() < 0.2) F.burst(p.x, 0.5, p.z, { n: 1, color: 0xf2dfb0, shape: 'star', speed: 0.5, up: 1.5, grav: -0.3, size: 0.35, life: 0.8 }); }
            B.enemies.forEach(function (e) { if (!e.dead && inside(m, e.x, e.z)) { e.floatT = 0.15; e.slow = Math.max(e.slow, c.slow); e.slowT = Math.max(e.slowT || 0, 0.15); } });
            break;
          }
          // ---------------- 双生星门
          case 'gate': {
            U.swirl.rotation.z -= dt * 2.4; U.ring.position.y = 1.55 + Math.sin(B.real * 1.6 + m.phase * 5) * 0.08;
            var tw = m.twin; if (!tw) break;
            if (m.cd <= 0 && p.air <= 0 && p.dodgeT <= 0 && !p.dash && Math.hypot(p.x - m.x, p.z - m.z) < c.r) {
              var ox = tw.x * -1, oz = tw.z * -1, od = Math.hypot(ox, oz) || 1;   // 出来往场中间走一步
              F.burst(p.x, 1, p.z, { n: 16, colors: [0xf2dfb0, 0xd6cbe6, 0xffffff], shapes: ['star', 'spark'], speed: 4, up: 3, size: 0.5, life: 0.6 });
              p.x = tw.x + ox / od * 1.6; p.z = tw.z + oz / od * 1.6; p.inv = Math.max(p.inv, 0.4);
              m.cd = tw.cd = c.cd; I.sfx('flash');
              F.burst(p.x, 1, p.z, { n: 16, colors: [0xf2dfb0, 0xd6cbe6, 0xffffff], shapes: ['star', 'spark'], speed: 4, up: 3, size: 0.5, life: 0.6 }); F.ring(tw.x, tw.z, 2, 0xe2cd98, 0.4);
              tell('gate', '双生星门', '奶蛙和星弹都能从一扇门穿到另一扇');
            }
            // 星弹穿门：从一头进、另一头出来，方向不变
            for (var bi = 0; bi < B.balls.length; bi++) {
              var bl = B.balls[bi]; if ((bl.gateCd || 0) > B.t) continue;
              if (Math.hypot(bl.x - m.x, bl.z - m.z) < c.r) { bl.x = tw.x + bl.vx * 0.06; bl.z = tw.z + bl.vz * 0.06; bl.gateCd = B.t + 0.5; bl.life = Math.max(bl.life, 0.6); bl.hit = null; F.burst(tw.x, 1.1, tw.z, { n: 4, color: 0xf2dfb0, shape: 'spark', speed: 2, up: 1, size: 0.4, life: 0.3 }); }
            }
            break;
          }
        }
        if (m.kind === 'cactus' || m.kind === 'clam' || m.kind === 'vent') { var sc = 1 + m.sq * 0.3; g.scale.set(1 / Math.sqrt(Math.max(0.3, sc)), sc, 1 / Math.sqrt(Math.max(0.3, sc))); }
      }
      // 着凉影响移动；星盘上闪避变大跳
      B.mvMul = mv * (1 - T.chill); B.grip = grip;
      B.dodgeHook = onStars ? starLeap : null;
      if (T.chill > 0.05 && (chillFx -= dt) <= 0) { chillFx = 0.25; F.burst(p.x, 1.6, p.z, { n: 1, color: 0xe3eef2, shape: 'snow', speed: 0.4, up: 0.3, grav: 0.5, size: 0.4, life: 0.6 }); }
      // 被掀飞 / 浮起来的怪：e.lift 给画面用
      B.enemies.forEach(function (e) {
        if (e.launchT > 0) { e.launchT -= dt; var k = 1 - e.launchT / 0.9; e.lift = Math.sin(clamp(k, 0, 1) * Math.PI) * 2.6; if (e.launchT <= 0) e.lift = 0; }
        else if (e.bubbled) { /* 水泡里 */ }
        else if (e.floatT > 0) { e.floatT -= dt; e.lift = Math.min(0.9, (e.lift || 0) + dt * 2) + Math.sin(B.real * 3 + e.seed) * 0.05; }
        else if (e.lift) { e.lift = Math.max(0, e.lift - dt * 3); }
      });
    }
    function pop(m, k) {
      var c = TC.bubble, e = m.e;
      if (e) { e.bubbled = 0; e.lift = 0; if (!e.dead) { e.st = 'chase'; e.t = 0; e.cd = 1; } }
      F.burst(m.x, 1.2, m.z, { n: 22, colors: [0xf3fbfa, 0xdceeed, 0xffffff], shapes: ['dot', 'spark'], speed: 6, up: 4, size: 0.6, life: 0.6 }); F.ring(m.x, m.z, c.pop, 0xd8ecea, 0.45);
      I.each(m.x, m.z, c.pop, function (o) { hit(o, c.dmg * k, { knock: 3, dir: [(o.x - m.x) / 2, (o.z - m.z) / 2] }); });
      m.st = 'gone'; m.t = 0; m.e = null; m.g.visible = false; I.sfx('splat');
    }
    // 星星大跳：往闪避方向跳一大步（全程无敌），落地洒一圈星星
    function starLeap(dx, dz) {
      var d = Math.hypot(dx, dz); if (d < 0.1) { dx = p.fx; dz = p.fz; d = 1; }
      var c = TC.stars, len = 6.5, tx = p.x + dx / d * len, tz = p.z + dz / d * len, r = Math.hypot(tx, tz);
      if (r > AR - 0.5) { tx *= (AR - 0.5) / r; tz *= (AR - 0.5) / r; }
      p.fx = dx / d; p.fz = dz / d; p.dodgeCd = st.dodgeCd; p.lastDodge = B.t;
      I.jump(tx, tz, c.air, 'float'); I.sfx('boing');
      F.burst(p.x, 0.4, p.z, { n: 14, colors: [0xf2dfb0, 0xffffff, 0xd6cbe6], shapes: ['star', 'spark'], speed: 3, up: 2, size: 0.5, life: 0.6 });
      return true;
    }
    // 落地（exp-battle 的 land 调过来）
    T.land = function (kind) {
      if (kind === 'float') {
        F.ring(p.x, p.z, 2.6, 0xe2cd98, 0.4); F.burst(p.x, 0.3, p.z, { n: 16, colors: [0xf2dfb0, 0xffffff], shapes: ['star'], speed: 4, up: 2, size: 0.5, life: 0.6 });
        I.each(p.x, p.z, 2.4, function (e, d) { var dd = d || 1; hit(e, 30, { knock: 4, dir: [(e.x - p.x) / dd, (e.z - p.z) / dd] }); });
      }
    };
    function reset() {
      list.forEach(function (m) {
        if (m.tel) { F.telFree(m.tel); m.tel = null; }
        if (m.kind === 'bubble' && m.e) { m.e.bubbled = 0; m.e = null; m.st = 'idle'; m.g.visible = true; }
        if (m.kind === 'tide') { m.st = 'idle'; m.g.visible = false; m.next = rr(4, TC.tide.every); }
        if (m.kind === 'quicksand') { m.st = 'idle'; m.next = rr(2, TC.quicksand.every); }
        if (m.kind === 'vent' || m.kind === 'lava') { m.st = 'idle'; m.next = rr(2, TC[m.kind].every); }
        if (m.kind === 'oasis') m.pool = TC.oasis.pool;
      });
      T.chill = 0; lastHp = p.hp;
    }
    function dispose() {
      list.forEach(function (m) { if (m.tel) F.telFree(m.tel); ctx.scene.remove(m.g); });
      list.length = 0; B.mvMul = 1; B.grip = 14; B.dodgeHook = null;
    }
    T.update = update; T.reset = reset; T.dispose = dispose; T.inside = inside;
    return T;
  }

  window.NaiwaExpTerrain = { version: '0.2.0', create: create };
})();
