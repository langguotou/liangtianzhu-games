/* 奶蛙探险 · 场景小道具与环境减益 NaiwaExpEnv 0.1（0.10.200）
 * 每章一个轻微的环境减益（数值在 exp.config.js 的 env 段），场上隔一会儿在奶蛙附近冒出一件本章特色的小道具（同屏最多 2 件，20 秒后自己消失）：
 *   捡的（pick）：走过去捡起来，一段时间内不受环境减益影响，还给一个小增益；
 *   碰的（hit）：走过去碰一下或打一下，触发本章的效果。
 *   森境 藤蔓绊脚（移速 -8%）：蒲公英（轻快）/ 野莓丛（掉爱心）
 *   沙漠 烈日当头（闪避冷却 +20%）：冰椰子（清凉）/ 风滚草（滚出去撞怪）
 *   冰川 冻僵小手（攻速 -8%）：热可可（暖手，着凉马上好）/ 冰晶花（冻住周围的怪）
 *   浅湾 咸咸海风（伤害 -8%）：幸运海星（伤害 +20%）/ 贝壳号角（一圈浪推开怪）
 *   温泉 闷热蒸汽（回血 -30%）：温泉蛋（回血、移速）/ 烤栗子（过一会儿炸开晕怪）
 *   云端 稀薄星尘（暴击率 -8%）：流星碎片（暴击率 +20%）/ 云朵弹床（弹到怪堆里）
 * 减益和增益只通过 B.envMv / envDodge / envAspd / envDmg / envHeal / envCrit 交给 exp-battle（每帧重写，不碰地形机关自己的 B.mvMul）。
 * 内场保持干净：道具都矮小，底下一圈奶白细环；不进碰撞。公会特别战（ctx.noEnv）不创建。
 * I = { B, p, C, W, F, ctx, AR, st, damage, each, jump, heal, dropHeart, dropAtk, struck, cluster, sfx, ui }
 */
(function () {
  'use strict';
  if (window.NaiwaExpEnv) return;
  var TAU = Math.PI * 2;
  function rr(a, b) { return a + Math.random() * (b - a); }

  // ------------------------------------------------------------ 模型（用 exp-world 的零件工具合成一个网格 + 描边）
  function makers(A) {
    var S = A.S, part = A.part, P = {};
    P.dandelion = function () {   // 蒲公英：细茎、两片叶子、一颗白绒球
      var L = [];
      part(L, S.cyl, 0x9fb594, 0, 0.42, 0, 0.035, 0.84, 0.035);
      [-1, 1].forEach(function (s) { part(L, S.sphLo, 0x93ad88, s * 0.18, 0.07, 0, 0.22, 0.05, 0.09, 0, 0, s * 0.3); });
      part(L, S.sph, 0xfbf8ef, 0, 0.95, 0, 0.27);
      for (var i = 0; i < 16; i++) {   // 一圈小绒毛（球面上均匀撒）
        var y = 1 - (i + 0.5) / 16 * 2, r = Math.sqrt(1 - y * y), a = i * 2.4;
        part(L, S.sphLo, 0xffffff, Math.cos(a) * r * 0.3, 0.95 + y * 0.3, Math.sin(a) * r * 0.3, 0.07);
      }
      return A.single(L, 0.03);
    };
    P.berry = function () {   // 野莓丛：三团叶子 + 几颗红莓
      var L = [];
      part(L, S.sph, 0x8fae86, 0, 0.36, 0, 0.5, 0.38, 0.45);
      part(L, S.sph, 0x9ab78f, -0.36, 0.27, 0.1, 0.34, 0.28, 0.32);
      part(L, S.sph, 0x86a57e, 0.37, 0.26, -0.05, 0.36, 0.27, 0.32);
      [[0.15, 0.62, 0.33], [-0.27, 0.5, 0.36], [0.44, 0.44, 0.24], [-0.1, 0.74, 0.12], [0.3, 0.63, -0.12], [-0.48, 0.38, 0.22]].forEach(function (b) {
        part(L, S.sphLo, 0xd96f7c, b[0], b[1], b[2], 0.095);
        part(L, S.sphLo, 0xfff4f0, b[0] + 0.03, b[1] + 0.04, b[2] + 0.06, 0.028);
      });
      return A.single(L, 0.035);
    };
    P.coconut = function () {   // 冰椰子：椰壳、切开的奶白顶、粉吸管、一片橙
      var L = [];
      part(L, S.sph, 0x8b6446, 0, 0.38, 0, 0.4, 0.38, 0.4);
      part(L, S.cyl, 0xf4ecdc, 0, 0.72, 0, 0.27, 0.03, 0.27);
      part(L, S.cyl, 0xe9a6b2, 0.08, 0.96, 0, 0.03, 0.52, 0.03, 0, 0, -0.32);
      part(L, S.cyl, 0xf0c27a, -0.24, 0.76, 0.1, 0.13, 0.03, 0.13, 1.1, 0, 0.3);
      [[0.12, 0.52, 0.34], [-0.12, 0.5, 0.35], [0, 0.4, 0.38]].forEach(function (d) { part(L, S.sphLo, 0x6e4f38, d[0], d[1], d[2], 0.035); });
      return A.single(L, 0.035);
    };
    P.tumble = function () {   // 风滚草：一团干草球（中心在原点，滚的时候整体转）
      var L = [];
      part(L, S.ico, 0xd2b386, 0, 0, 0, 0.46);
      [[0, 0, 0], [Math.PI / 2, 0, 0], [0, 0, Math.PI / 2], [0.8, 0.6, 0], [0, 0.9, 1.1]].forEach(function (r) { part(L, S.torThin, 0xa98756, 0, 0, 0, 0.55, 0.55, 0.55, r[0], r[1], r[2]); });
      [[0.4, 0.2, 0.1], [-0.3, 0.35, -0.2], [0.1, -0.4, 0.3], [-0.2, -0.1, 0.45]].forEach(function (d) { part(L, S.cyl, 0xb8955f, d[0], d[1], d[2], 0.025, 0.3, 0.025, d[1] * 3, d[0] * 2, d[2] * 3); });
      return A.single(L, 0.035);
    };
    P.cocoa = function () {   // 热可可：小碟子、奶白杯子、可可面、两块棉花糖
      var L = [];
      part(L, S.cyl, 0xebdfce, 0, 0.025, 0, 0.42, 0.05, 0.42);
      part(L, S.cyl, 0xf3e7d6, 0, 0.3, 0, 0.28, 0.5, 0.28);
      part(L, S.cyl, 0xe6aaa9, 0, 0.22, 0, 0.286, 0.08, 0.286);
      part(L, S.cyl, 0x8a5a3e, 0, 0.55, 0, 0.245, 0.02, 0.245);
      part(L, S.tor, 0xf3e7d6, 0.3, 0.32, 0, 0.13, 0.13, 0.2);
      part(L, S.box, 0xfffaf2, 0.06, 0.58, 0.05, 0.11, 0.08, 0.11, 0, 0.4, 0);
      part(L, S.box, 0xfdf3f2, -0.08, 0.58, -0.05, 0.1, 0.07, 0.1, 0, -0.3, 0);
      return A.single(L, 0.035);
    };
    P.iceflower = function () {   // 冰晶花：一圈冰蓝晶瓣
      var L = [];
      part(L, S.cyl, 0xbcd5de, 0, 0.2, 0, 0.05, 0.4, 0.05);
      for (var i = 0; i < 6; i++) { var a = i / 6 * TAU; part(L, S.cone, i % 2 ? 0xd7e9f0 : 0xc6dee8, Math.cos(a) * 0.17, 0.52, Math.sin(a) * 0.17, 0.1, 0.42, 0.1, 0, -a, -0.85); }
      part(L, S.sph, 0xf6fbfd, 0, 0.5, 0, 0.15);
      part(L, S.oct, 0xdcebf2, 0.2, 0.08, 0.12, 0.09, 0.14, 0.09); part(L, S.oct, 0xe4f0f5, -0.18, 0.07, -0.1, 0.07, 0.12, 0.07);
      return A.single(L, 0.035);
    };
    P.starfish = function () {   // 幸运海星：平躺的五角星 + 小圆点
      var L = [];
      part(L, S.star, 0xe8a68f, 0, 0.12, 0, 0.5, 0.5, 0.36, -Math.PI / 2, 0, 0);
      for (var i = 0; i < 5; i++) { var an = i / 5 * TAU + Math.PI / 2; part(L, S.sphLo, 0xf8e6d8, Math.cos(an) * 0.28, 0.24, -Math.sin(an) * 0.28, 0.05); }
      part(L, S.sphLo, 0xf8e6d8, 0, 0.25, 0, 0.07);
      return A.single(L, 0.035);
    };
    P.conch = function () {   // 贝壳号角：横躺的螺壳，开口朝右
      var L = [];
      part(L, S.cone, 0xf1d6cb, 0, 0.32, 0, 0.3, 0.85, 0.3, 0, 0, Math.PI / 2);
      [[0.25, 0.22], [0.02, 0.15], [-0.2, 0.08]].forEach(function (q) { part(L, S.torThin, 0xdfb0a5, q[0], 0.32, 0, q[1], q[1], q[1], 0, Math.PI / 2, 0); });
      part(L, S.sph, 0xf7e7e1, 0.42, 0.32, 0, 0.1, 0.3, 0.3);
      part(L, S.sph, 0xe8a9a7, 0.46, 0.32, 0, 0.05, 0.21, 0.21);
      return A.single(L, 0.035);
    };
    P.onsen = function () {   // 温泉蛋：小木碗、热水、两颗蛋
      var L = [];
      part(L, S.hemi, 0x9c6e4c, 0, 0.32, 0, 0.45, 0.32, 0.45, Math.PI, 0, 0);
      part(L, S.tor, 0x87593c, 0, 0.32, 0, 0.44, 0.44, 0.45, Math.PI / 2, 0, 0);
      part(L, S.cyl, 0xd7e9e4, 0, 0.29, 0, 0.4, 0.02, 0.4);
      part(L, S.sph, 0xf7f0e3, -0.06, 0.4, 0, 0.19, 0.24, 0.19);
      part(L, S.sph, 0xf2e5d1, 0.17, 0.36, 0.1, 0.14, 0.18, 0.14);
      return A.single(L, 0.035);
    };
    P.chestnut = function () {   // 烤栗子：小铁锅里三颗栗子
      var L = [];
      part(L, S.cyl, 0x726a64, 0, 0.04, 0, 0.55, 0.08, 0.55);
      part(L, S.cyl, 0x8d847d, 0.62, 0.06, 0, 0.2, 0.04, 0.05, 0, 0, Math.PI / 2);
      [[-0.2, 0.08, 0.06], [0.2, 0.08, 0], [0, 0.3, -0.12]].forEach(function (c) {
        part(L, S.sph, 0x8a5434, c[0], c[1] + 0.16, c[2], 0.24, 0.2, 0.21);
        part(L, S.sph, 0xdcbd92, c[0], c[1] + 0.05, c[2], 0.2, 0.07, 0.18);
        part(L, S.cone, 0x6e3f25, c[0], c[1] + 0.38, c[2], 0.04, 0.08, 0.04);
      });
      return A.single(L, 0.035);
    };
    P.meteor = function () {   // 流星碎片：一簇香槟金小晶体
      var L = [];
      part(L, S.oct, 0xf0d9a4, 0, 0.5, 0, 0.24, 0.42, 0.24);
      part(L, S.oct, 0xf6e7c3, 0.2, 0.32, 0.05, 0.12, 0.22, 0.12, 0, 0, 0.45);
      part(L, S.oct, 0xead09a, -0.18, 0.3, -0.05, 0.1, 0.19, 0.1, 0, 0, -0.45);
      part(L, S.star, 0xfff3d4, 0, 1.08, 0, 0.12, 0.12, 0.08);
      return A.single(L, 0.035);
    };
    P.cloudpad = function () {   // 云朵弹床：几团压扁的奶白云
      var L = [];
      part(L, S.sph, 0xd9dcf1, 0, 0.24, 0, 0.72, 0.28, 0.72);   // 淡淡的薰衣草云（纯白在奶白地面上看不见）
      [[0.5, 0.28, 0.12, 0.42], [-0.5, 0.27, 0.05, 0.42], [0.05, 0.3, 0.45, 0.4], [-0.1, 0.3, -0.45, 0.38]].forEach(function (c, i) { part(L, S.sph, i % 2 ? 0xe4e1f3 : 0xd2d8ef, c[0], c[1], c[2], c[3], 0.27, c[3]); });
      part(L, S.star, 0xeccb85, 0, 0.53, 0, 0.18, 0.18, 0.07, -Math.PI / 2, 0, 0);
      return A.single(L, 0.04);
    };
    return P;
  }
  // 道具的大小（接触半径）、底环半径、离地高度
  var SIZE = { dandelion: 0.55, berry: 0.75, coconut: 0.5, tumble: 0.6, cocoa: 0.5, iceflower: 0.55, starfish: 0.55, conch: 0.55, onsen: 0.5, chestnut: 0.6, meteor: 0.5, cloudpad: 1.0 };
  var LIFT = { tumble: 0.55 };

  function create(I) {
    var B = I.B, p = I.p, C = I.C, W = I.W, F = I.F, ctx = I.ctx, AR = I.AR, st = I.st;
    var EC = C.env || {}, ch = ctx.chapter || {}, E = EC[ch.id];
    if (!E || !W.api || !W.api.single) return null;
    var MK = makers(W.api), pool = {}, live = [], told = {};
    var X = { buffT: 0, live: live, E: E, spawnT: EC.first || 3.5, turn: 0 };

    function envK() { return (B.stage ? 1 + 0.22 * (B.stage.tier || 0) : 1) * Math.max(1, Math.sqrt(st.atk || 1)); }
    function hit(e, amt, o) { return I.damage(e, amt * envK(), Object.assign({ crit: false, src: 'env' }, o || {})); }
    function tell(key, title, sub) { if (told[key]) return; told[key] = 1; I.ui.banner(title, sub); }

    function take(kind) {
      var L = pool[kind] || (pool[kind] = []);
      for (var i = 0; i < L.length; i++) if (!L[i].userData.busy) return L[i];
      if (!MK[kind]) return null;
      var g = MK[kind](), r = SIZE[kind] || 0.6;
      if (W.baseRing) { var br = W.baseRing(r + 0.12, { w: 0.07 }); br.name = 'envRing'; br.position.y -= LIFT[kind] || 0; g.add(br); g.userData.ring = br; }
      g.visible = false; ctx.scene.add(g); L.push(g);
      return g;
    }
    function free(it) { it.g.visible = false; it.g.userData.busy = false; W.setFlash(it.g, 0); var i = live.indexOf(it); if (i >= 0) live.splice(i, 1); }

    // 摆放：奶蛙附近、画面里看得到的地方（左右 4 米以内），离机关、交互物、别的道具、首领都远一点
    function spot(r) {
      var TL = (B.terrain && B.terrain.list) || [];
      for (var k = 0; k < 40; k++) {
        var dx = rr(-4.2, 4.2), dz = rr(-6.5, 3.2), x = p.x + dx, z = p.z + dz;
        if (Math.hypot(dx, dz) < 3) continue;
        if (Math.hypot(x, z) > AR - 2.2) continue;
        var ok = true, i;
        for (i = 0; ok && i < TL.length; i++) if (Math.hypot(TL[i].x - x, TL[i].z - z) < (TL[i].rad || 1) + r + 1.6) ok = false;
        for (i = 0; ok && i < B.props.length; i++) if (Math.hypot(B.props[i].x - x, B.props[i].z - z) < 2.4 + r) ok = false;
        for (i = 0; ok && i < live.length; i++) if (Math.hypot(live[i].x - x, live[i].z - z) < 2.6 + r) ok = false;
        if (ok && B.boss && !B.boss.dead && Math.hypot(B.boss.x - x, B.boss.z - z) < B.boss.r + 3) ok = false;
        if (ok) return [x, z];
      }
      return null;
    }
    function spawn() {
      var picks = live.filter(function (q) { return q.role === 'pick'; }).length, hits = live.length - picks;
      var role = picks && !hits ? 'hit' : hits && !picks ? 'pick' : (X.turn++ % 2 ? 'hit' : 'pick');
      var D = E[role]; if (!D) return false;
      var r = SIZE[D.kind] || 0.6, at = spot(r); if (!at) return false;
      var g = take(D.kind); if (!g) return false;
      g.userData.busy = true; g.visible = true; g.position.set(at[0], LIFT[D.kind] || 0, at[1]); g.rotation.set(0, rr(-0.5, 0.5), 0); g.scale.setScalar(0.01);
      if (g.userData.ring) g.userData.ring.visible = true;
      var it = { kind: D.kind, role: role, D: D, g: g, x: at[0], z: at[1], r: r, t: 0, life: EC.life || 20, st: 'idle', sq: 0, sqv: 9, cd: 0, phase: rr(0, TAU), hit: null };
      live.push(it);
      F.ring(at[0], at[1], r + 0.6, 0xfff6e6, 0.35);
      F.burst(at[0], 0.4, at[1], { n: 6, colors: [0xfff6e6, 0xffffff], shape: 'dot', speed: 1.5, up: 2, size: 0.4, life: 0.45 });
      return true;
    }

    // ------------------------------------------------------------ 捡起来：一段时间内不怕环境减益，还给一个小增益
    function pickUp(it) {
      var D = it.D;
      X.buffT = D.t || 10;
      if (D.heal) I.heal(D.heal, it.x, it.z, true);
      if (it.kind === 'cocoa' && B.terrain) B.terrain.chill = 0;   // 冰川：着凉马上好
      I.ui.num(it.x, 2.1, it.z, D.buff + '！', 'big');
      F.burst(it.x, 0.8, it.z, { n: 16, colors: FXC[it.kind] || [0xffffff], shapes: ['star', 'dot'], speed: 4, up: 4, size: 0.45, life: 0.7 });
      F.ring(p.x, p.z, 1.8, 0xfff2cf, 0.35);
      I.sfx('heal');
      tell('pick', D.name, D.buff + '：' + D.tip + '，' + D.t + ' 秒内不怕「' + E.name + '」');
      free(it);
    }
    var FXC = { dandelion: [0xffffff, 0xfbf8ef], coconut: [0xf4ecdc, 0xe9a6b2, 0xbfe0d8], cocoa: [0xf3e7d6, 0xc99a76], starfish: [0xe8a68f, 0xf8e6d8], onsen: [0xf7f0e3, 0xd7e9e4], meteor: [0xf0d9a4, 0xfff3d4] };

    // ------------------------------------------------------------ 碰一下 / 打一下
    function trigger(it) {
      var D = it.D, k = it.kind;
      tell('hit', D.name, D.tip);
      if (k === 'berry') {
        for (var i = 0; i < (D.hearts || 2); i++) I.dropHeart(it.x + rr(-0.9, 0.9), it.z + rr(0.3, 1.1));
        F.burst(it.x, 0.6, it.z, { n: 14, colors: [0xd96f7c, 0x8fae86, 0xfff4f0], shapes: ['dot', 'heart'], speed: 4, up: 4, size: 0.45, life: 0.6 });
        I.sfx('pop'); free(it);
      } else if (k === 'tumble') {
        var dx = it.x - p.x, dz = it.z - p.z, d = Math.hypot(dx, dz);
        if (d < 0.2) { dx = p.fx; dz = p.fz; d = 1; }
        it.vx = dx / d; it.vz = dz / d; it.st = 'roll'; it.t = 0; it.dist = 0; it.hit = [];
        if (it.g.userData.ring) it.g.userData.ring.visible = false;
        I.sfx('slam');
      } else if (k === 'iceflower') {
        F.ring(it.x, it.z, D.r, 0xd7e9f0, 0.5); F.ring(it.x, it.z, D.r * 0.5, 0xffffff, 0.3);
        F.burst(it.x, 0.8, it.z, { n: 24, colors: [0xffffff, 0xd7e9f0], shapes: ['snow', 'spark'], speed: 6, up: 3, size: 0.55, life: 0.7 });
        I.each(it.x, it.z, D.r, function (e) {
          hit(e, D.dmg);
          if (e.boss) { e.stag = Math.min(e.stagMax, e.stag + e.stagMax * 0.1); }
          else if (!e.dead) { e.frozen = Math.max(e.frozen || 0, D.freeze); if (e.atk) I.dropAtk(e.atk); }
        });
        I.sfx('break'); free(it);
      } else if (k === 'conch') {
        F.ring(it.x, it.z, D.r, 0xcfe4ea, 0.55); F.ring(it.x, it.z, D.r * 0.6, 0xffffff, 0.35);
        F.burst(it.x, 0.6, it.z, { n: 22, colors: [0xffffff, 0xdcebef, 0xf1d6cb], shape: 'dot', speed: 7, up: 2, size: 0.55, life: 0.6 });
        I.each(it.x, it.z, D.r, function (e, d2) {
          var dd = d2 || 1; hit(e, D.dmg, { knock: D.knock, dir: [(e.x - it.x) / dd, (e.z - it.z) / dd] });
          if (e.boss) e.stag = Math.min(e.stagMax, e.stag + e.stagMax * 0.08);
        });
        B.shake = Math.max(B.shake, 0.2); I.sfx('splat'); free(it);
      } else if (k === 'chestnut') {
        it.st = 'fuse'; it.t = 0; I.sfx('fuse');
      } else if (k === 'cloudpad') {
        if (it.cd > 0 || p.air > 0) return;
        var tg = I.cluster(p.x, p.z, 8), mx = p.moveX || p.fx, mz = p.moveZ || p.fz, md = Math.hypot(mx, mz) || 1;
        var tx = tg ? tg.x : p.x + mx / md * 5, tz = tg ? tg.z : p.z + mz / md * 5;
        I.jump(tx, tz, D.air || 0.9, 'bounce'); it.sqv -= 16; it.cd = D.cd || 1.5; I.sfx('boing');
        F.burst(it.x, 0.6, it.z, { n: 10, colors: [0xffffff, 0xf0dcae], shapes: ['dot', 'star'], speed: 3, up: 3, size: 0.45, life: 0.5 });
      }
    }
    function boom(it) {   // 烤栗子炸开：周围的怪被炸到、晕一下（不伤奶蛙）
      var D = it.D;
      F.ring(it.x, it.z, D.r + 0.4, 0xe8b48a, 0.45); F.ring(it.x, it.z, D.r * 0.5, 0xfff3e2, 0.3);
      F.burst(it.x, 0.6, it.z, { n: 26, colors: [0x8a5434, 0xdcbd92, 0xfff3e2, 0xf1ad86], shapes: ['dot', 'spark', 'candy'], speed: 7, up: 6, size: 0.5, life: 0.8 });
      I.each(it.x, it.z, D.r, function (e, d2) {
        var dd = d2 || 1; hit(e, D.dmg, { knock: 3, dir: [(e.x - it.x) / dd, (e.z - it.z) / dd] });
        if (!e.boss && !e.dead) { e.st = 'stun'; e.t = 0; e.stunFor = D.stun || 1.2; if (e.atk) I.dropAtk(e.atk); }
      });
      B.shake = Math.max(B.shake, 0.3); I.sfx('boom'); free(it);
    }

    // ------------------------------------------------------------ 每帧
    function update(dt) {
      if (B.over) return;
      var S = B.stage, i;
      if (X.buffT > 0) X.buffT -= dt;
      // 开局提示一次（等关卡名横幅过去）
      if (S && !S.done && S.t > 3.2) tell('env', E.name, E.tip + ' · 捡「' + E.pick.name + '」能暂时甩掉 · 「' + E.hit.name + '」' + E.hit.tip);
      // 刷道具：关卡进行中，同屏最多 max 件
      if (S && !S.done && S.t > (EC.first || 3.5)) {
        X.spawnT -= dt;
        if (X.spawnT <= 0) {
          X.spawnT = (S.type === 'boss' ? EC.bossEvery || 13 : EC.every || 9) * rr(0.8, 1.2);
          if (live.length < (EC.max || 2) && !spawn()) X.spawnT = 1.5;   // 没找到合适的空地，过一会儿再试
        }
      }
      for (i = live.length - 1; i >= 0; i--) {
        var it = live[i], g = it.g, D = it.D;
        it.t += dt; it.cd -= dt;
        it.sqv += (-it.sq * 70 - it.sqv * 8) * dt; it.sq += it.sqv * dt;
        var grow = Math.min(1, it.t / 0.35), sc = (0.2 + 0.8 * grow) * (1 + it.sq * 0.25);
        if (it.st === 'roll') {   // 风滚草滚出去：一路撞怪
          var step = (D.speed || 10) * dt; it.x += it.vx * step; it.z += it.vz * step; it.dist += step;
          g.position.set(it.x, LIFT.tumble + Math.abs(Math.sin(it.dist * 1.6)) * 0.25, it.z);
          g.rotation.x += it.vz * step / 0.55; g.rotation.z -= it.vx * step / 0.55; g.scale.setScalar(1);
          if (Math.random() < 0.5) F.burst(it.x - it.vx * 0.5, 0.15, it.z - it.vz * 0.5, { n: 1, color: 0xe7d3b0, shape: 'dot', speed: 0.8, up: 0.8, size: 0.45, life: 0.45 });
          I.each(it.x, it.z, 0.9, function (e) { if (it.hit.indexOf(e) >= 0) return; it.hit.push(e); hit(e, D.dmg, { knock: 5, dir: [it.vx, it.vz] }); });
          if (it.dist >= (D.len || 11) || Math.hypot(it.x, it.z) > AR) {
            F.burst(it.x, 0.5, it.z, { n: 16, colors: [0xd2b386, 0xa98756, 0xf4e6c8], shapes: ['dot', 'spark'], speed: 5, up: 3, size: 0.45, life: 0.6 });
            I.sfx('pop'); free(it);
          }
          continue;
        }
        if (it.st === 'fuse') {   // 烤栗子：噼啪抖一会儿再炸
          W.setFlash(g, Math.sin(it.t * 36) > 0 ? 0.65 : 0.1); g.scale.set(sc * (1 + Math.sin(it.t * 40) * 0.08), sc * (1 - Math.sin(it.t * 40) * 0.06), sc);
          if (Math.random() < 0.4) F.burst(it.x + rr(-0.3, 0.3), 0.6, it.z + rr(-0.3, 0.3), { n: 1, color: 0xfff3e2, shape: 'spark', speed: 1.5, up: 2, size: 0.3, life: 0.3 });
          if (it.t >= (D.fuse || 0.8)) boom(it);
          continue;
        }
        // 闲着：轻轻晃、快消失时闪一闪
        var left = it.life - it.t;
        if (left <= 0) { F.burst(it.x, 0.4, it.z, { n: 5, color: 0xfff6e6, shape: 'dot', speed: 1, up: 1.5, size: 0.4, life: 0.4 }); free(it); continue; }
        g.visible = left > 3 || Math.sin(it.t * 14) > -0.3;
        var bob = it.role === 'pick' ? 0.06 * Math.sin(B.real * 2.4 + it.phase) : 0;
        g.position.y = (LIFT[it.kind] || 0) + bob;
        var side = (0.2 + 0.8 * grow) / Math.sqrt(Math.max(0.3, 1 + it.sq * 0.25));
        g.scale.set(side, sc, side);
        if (it.kind === 'meteor') g.rotation.y += dt * 1.2;
        else if (it.kind === 'dandelion' || it.kind === 'iceflower') g.rotation.z = Math.sin(B.real * 1.6 + it.phase) * 0.05;
        if (it.role === 'pick' && Math.random() < dt * 1.2) F.burst(it.x + rr(-0.3, 0.3), 0.9, it.z + rr(-0.3, 0.3), { n: 1, color: 0xfff4d6, shape: 'star', speed: 0.3, up: 1, grav: -0.3, size: 0.3, life: 0.7 });
        if (it.t < 0.35) continue;
        var near = p.air <= 0 && Math.hypot(p.x - it.x, p.z - it.z) < it.r + 0.5;
        if (it.role === 'pick') { if (near) pickUp(it); }
        else if (near || (it.kind !== 'cloudpad' && I.struck(it.x, it.z, it.r))) trigger(it);
      }
      apply();
    }
    // 把减益 / 增益交给战斗（每帧重写）
    function apply() {
      var m = { mv: 1, dodge: 1, aspd: 1, dmg: 1, heal: 1, crit: 0 };
      var o = X.buffT > 0 ? E.pick.mod : E.mod;
      if (o) { if (o.mv) m.mv *= o.mv; if (o.dodge) m.dodge *= o.dodge; if (o.aspd) m.aspd *= o.aspd; if (o.dmg) m.dmg *= o.dmg; if (o.heal) m.heal *= o.heal; if (o.crit) m.crit += o.crit; }
      B.envMv = m.mv; B.envDodge = m.dodge; B.envAspd = m.aspd; B.envDmg = m.dmg; B.envHeal = m.heal; B.envCrit = m.crit;
    }
    function neutral() { B.envMv = B.envDodge = B.envAspd = B.envDmg = B.envHeal = 1; B.envCrit = 0; }
    // 自动巡游：附近有可以捡 / 碰的道具，身边又没有怪，就顺路过去
    function want(x, z) {
      var best = null, bd = 7.5;
      live.forEach(function (it) {
        if (it.st !== 'idle' || it.t < 0.35 || (it.kind === 'cloudpad' && it.cd > 0)) return;
        var d = Math.hypot(it.x - x, it.z - z); if (d < bd) { bd = d; best = it; }
      });
      return best;
    }
    // 顶栏小胶囊
    function chip() {
      if (X.buffT > 0) return { cls: 'buff', name: E.pick.buff, tip: E.pick.tip.replace(/^回 \d+ 血，/, ''), sec: Math.ceil(X.buffT) };
      return { cls: 'deb', name: E.name, tip: E.tip, sec: 0 };
    }
    function reset() {
      live.slice().forEach(free); X.spawnT = EC.first || 3.5;
      apply();
    }
    function dispose() {
      Object.keys(pool).forEach(function (k) { pool[k].forEach(function (g) { ctx.scene.remove(g); }); });
      live.length = 0; neutral();
    }
    apply();
    X.update = update; X.reset = reset; X.dispose = dispose; X.want = want; X.chip = chip;
    X.debug = { spawn: function (role) { if (role) X.turn = role === 'hit' ? 1 : 0; return spawn(); }, buff: function (s) { X.buffT = s == null ? 10 : s; apply(); } };
    return X;
  }

  window.NaiwaExpEnv = { version: '0.1.0', create: create };
})();
