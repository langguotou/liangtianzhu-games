/* 奶蛙探险 · 六章生态 NaiwaExpBiomes 0.1（0.10.193）
 * 每一章：天气粒子（weather）、四种怪的样子（mobs）、地形机关模型（props）、场外后景（backdrop / outer，0.10.199）。
 * 0.10.199 减法：内场地面只铺一块干净的纯色（exp-world 画），场内不再撒任何装饰；景物只放在场外北侧和左右上角的 U 形后景带，每章 3~4 组圆润主景。
 * 首领造型在 bosses 里（沿用布丁国王的招式，exp-world 的 bossKit 搭骨架）。
 * 全是程序化零件，颜色由 exp-world 的 part() 收成低饱和水彩色（景物 ≤32%，怪物 ≤50%）。
 * 机关的玩法在 exp-terrain.js；这里只造模型，模型约定写在每个 PROP 旁边。
 */
(function () {
  'use strict';
  if (window.NaiwaExpBiomes) return;
  var TAU = Math.PI * 2;

  // ------------------------------------------------------------ 小工具
  function sprite(api, size, draw) { var c = api.canvas(size || 64), g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); draw(g, c.width / 2); return api.canvasTex(c); }
  function softDot(g, r, a) { var gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(255,255,255,' + (a || 1) + ')'); gr.addColorStop(0.5, 'rgba(255,255,255,' + (a || 1) * 0.55 + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
  // 平贴在地上的画布贴花（size 是半径）
  function decal(api, size, px, draw, o) {
    o = o || {};
    var c = api.canvas(px || 256), g = c.getContext('2d'); draw(g, c.width / 2);
    var T = api.T, m = new T.MeshBasicMaterial({ map: api.canvasTex(c), transparent: true, depthWrite: false, opacity: o.opacity == null ? 1 : o.opacity, fog: true });
    api.mat(m);
    var pg = api.geo(new T.PlaneGeometry(2, 2)); pg.rotateX(-Math.PI / 2);
    var mesh = new T.Mesh(pg, m); mesh.scale.set(size, 1, o.sz || size); mesh.position.y = o.y || 0.03; mesh.renderOrder = o.order == null ? 0 : o.order;
    return mesh;
  }
  function ring(g, r, w, col) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  function starPath(g, r1, r2, n) { g.beginPath(); for (var k = 0; k < n * 2; k++) { var a = k * Math.PI / n - Math.PI / 2, r = k % 2 ? r2 : r1; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); }
  // 地面上随手点的小东西（小花 / 石子 / 贝壳 / 闪点）
  // 天气粒子的贴图
  function texFluff(api) { return sprite(api, 64, function (g, r) { softDot(g, r * 0.35, 0.9); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.4; for (var i = 0; i < 14; i++) { var a = i / 14 * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); g.stroke(); } }); }
  function texDot(api) { return sprite(api, 64, function (g, r) { softDot(g, r * 0.9, 1); }); }
  function texFlake(api) { return sprite(api, 64, function (g, r) { g.strokeStyle = '#fff'; g.lineWidth = 3.2; g.lineCap = 'round'; for (var i = 0; i < 6; i++) { g.save(); g.rotate(i * Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r * 0.8); g.moveTo(0, -r * 0.45); g.lineTo(r * 0.2, -r * 0.65); g.moveTo(0, -r * 0.45); g.lineTo(-r * 0.2, -r * 0.65); g.stroke(); g.restore(); } softDot(g, r * 0.3, 0.8); }); }
  function texBubble(api) { return sprite(api, 64, function (g, r) { var gr = g.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 0.92); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(0.85, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.92, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(-r * 0.32, -r * 0.34, r * 0.18, r * 0.11, -0.7, 0, 7); g.fill(); }); }
  function texPuff(api) { return sprite(api, 64, function (g, r) { for (var i = 0; i < 6; i++) { g.save(); g.translate(Math.cos(i * 1.1) * r * 0.3, Math.sin(i * 1.7) * r * 0.22); softDot(g, r * 0.55, 0.45); g.restore(); } }); }
  function texSpark(api) { return sprite(api, 64, function (g, r) { softDot(g, r * 0.45, 0.6); g.fillStyle = '#fff'; starPath(g, r * 0.92, r * 0.16, 4); g.fill(); }); }
  function wrap01(v) { return v - Math.floor(v); }

  // ------------------------------------------------------------ 第一章 晨雾苔原森境
  var forest = {
    mobs: function (api) {
      var S = api.S, part = api.part, eyes = api.eyes, cheeks = api.cheeks, L, out = {};
      L = [];   // 软糖团子：Q 弹果冻球
      part(L, S.sph, 0xf0b2c2, 0, 0.52, 0, 0.62, 0.52, 0.6);
      part(L, S.sph, 0xf7d3dc, -0.18, 0.86, 0.12, 0.16, 0.08, 0.12);
      part(L, S.cone, 0x9fbf8a, 0, 1.07, 0, 0.09, 0.16, 0.09);
      eyes(L, 0.2, 0.6, 0.5); cheeks(L, 0.34, 0.47, 0.5);
      part(L, S.sphLo, 0x9a5565, 0, 0.44, 0.57, 0.06, 0.035, 0.03);
      out.gummy = L;
      L = [];   // 蒲公英绒球：一团白绒毛 + 细茎
      part(L, S.sph, 0xfbf8f0, 0, 0.88, 0, 0.42, 0.4, 0.42);
      for (var i = 0; i < 12; i++) { var a = i / 12 * TAU, b = (i % 3 - 1) * 0.5; part(L, S.sphLo, 0xf3efe4, Math.cos(a) * 0.4 * Math.cos(b), 0.88 + Math.sin(b) * 0.38, Math.sin(a) * 0.4 * Math.cos(b), 0.15); }
      part(L, S.cyl, 0xb7c49e, 0, 0.36, 0, 0.04, 0.5, 0.04);
      part(L, S.sph, 0xb7c49e, 0.12, 0.25, 0, 0.14, 0.05, 0.08, 0, 0, 0.4);
      eyes(L, 0.15, 0.92, 0.38, 0.07); cheeks(L, 0.26, 0.82, 0.36);
      out.ghost = L;
      L = [];   // 蘑菇宝宝：豆沙红伞白点
      part(L, S.cyl, 0xf6eee0, 0, 0.32, 0, 0.3, 0.64, 0.3);
      part(L, S.hemi, 0xe39a8e, 0, 0.6, 0, 0.66, 0.5, 0.66);
      part(L, S.cyl, 0xf1dccd, 0, 0.6, 0, 0.62, 0.04, 0.62);
      [[0.3, 0.9, 0.25], [-0.32, 0.86, 0.18], [0, 1.05, -0.1], [0.05, 0.85, 0.48], [-0.2, 0.8, -0.42], [0.42, 0.78, -0.2]].forEach(function (d) { part(L, S.sphLo, 0xffffff, d[0], d[1], d[2], 0.11, 0.05, 0.11); });
      eyes(L, 0.12, 0.36, 0.28, 0.065); cheeks(L, 0.2, 0.28, 0.27);
      out.shroom = L;
      L = [];   // 橡果骑士：橡果身体 + 帽子 + 饼干盾
      part(L, S.sph, 0xd6a878, 0, 0.6, 0, 0.56, 0.62, 0.54);
      part(L, S.hemi, 0x8f6a4b, 0, 0.88, 0, 0.6, 0.38, 0.58);
      part(L, S.cyl, 0x75573f, 0, 1.28, 0, 0.06, 0.18, 0.06);
      eyes(L, 0.18, 0.66, 0.48); cheeks(L, 0.3, 0.55, 0.45);
      part(L, S.cyl, 0xe8c896, 0.22, 0.55, 0.66, 0.42, 0.07, 0.42, Math.PI / 2);
      part(L, S.tor, 0xb98a5c, 0.22, 0.55, 0.7, 0.4, 0.4, 0.5);
      [[0.12, 0.65], [0.34, 0.5], [0.16, 0.42], [0.3, 0.7]].forEach(function (d) { part(L, S.sphLo, 0x7a5a40, d[0], d[1], 0.74, 0.05); });
      out.acorn = L;
      out.head = { gummy: 1.12, ghost: 1.38, shroom: 1.18, acorn: 1.42 };
      return out;
    },
    weather: function (api) {
      return { n: 24, size: [0.35, 0.6], color: 0xfffaf0, tex: texFluff(api), alpha: 0.8, h: [0.6, 7],
        step: function (P, o, s, dt, t) { P[o] += (0.55 + Math.sin(t * 0.4 + s) * 0.35) * dt; P[o + 1] += Math.sin(t * 0.9 + s * 3) * 0.28 * dt; P[o + 2] += Math.cos(t * 0.5 + s) * 0.25 * dt; } };
    }
  };

  // ------------------------------------------------------------ 第二章 暖沙绿洲遗迹
  var desert = {
    mobs: function (api) {
      var S = api.S, part = api.part, eyes = api.eyes, cheeks = api.cheeks, L, out = {}, i;
      L = [];   // 顶陶罐沙狐
      part(L, S.sph, 0xe6bd8c, 0, 0.5, 0, 0.55, 0.5, 0.55); part(L, S.sph, 0xf6e6cc, 0, 0.42, 0.3, 0.36, 0.32, 0.28);
      part(L, S.sph, 0xe6bd8c, 0, 0.55, 0.48, 0.2, 0.16, 0.22); part(L, S.sphLo, 0x4a3a30, 0, 0.58, 0.7, 0.05);
      [-1, 1].forEach(function (s) { part(L, S.cone, 0xdcab78, s * 0.3, 0.98, 0.05, 0.15, 0.32, 0.1, 0, 0, -s * 0.35); part(L, S.cone, 0xf3dccd, s * 0.3, 0.96, 0.1, 0.08, 0.2, 0.05, 0, 0, -s * 0.35); });
      part(L, S.cyl, 0xc98d6e, 0, 1.12, 0, 0.3, 0.26, 0.3); part(L, S.tor, 0xb97c5e, 0, 1.26, 0, 0.3, 0.3, 0.5, Math.PI / 2);
      part(L, S.cyl, 0x7a5244, 0, 1.27, 0, 0.22, 0.02, 0.22); part(L, S.cyl, 0xe9d2b6, 0, 1.1, 0, 0.31, 0.04, 0.31);
      part(L, S.sph, 0xe6bd8c, 0, 0.45, -0.55, 0.2, 0.2, 0.32); part(L, S.sphLo, 0xf6e6cc, 0, 0.5, -0.8, 0.12);
      eyes(L, 0.17, 0.66, 0.46, 0.07); cheeks(L, 0.3, 0.52, 0.45);
      out.gummy = L;
      L = [];   // 沙尘团子（飘）
      part(L, S.sph, 0xeadcc4, 0, 0.82, 0, 0.42);
      for (i = 0; i < 7; i++) { var a = i / 7 * TAU; part(L, S.sphLo, 0xe0cfb2, Math.cos(a) * 0.38, 0.78 + (i % 2) * 0.12, Math.sin(a) * 0.38, 0.2); }
      part(L, S.cone, 0xe0cfb2, 0.05, 1.25, 0, 0.1, 0.22, 0.1, 0, 0, 0.4); part(L, S.tor, 0xd6c3a2, 0, 0.5, 0, 0.32, 0.32, 0.3, Math.PI / 2);
      eyes(L, 0.14, 0.9, 0.38, 0.07); cheeks(L, 0.25, 0.8, 0.36);
      out.ghost = L;
      L = [];   // 仙人掌喷喷（远程）
      part(L, S.cyl, 0xcf957a, 0, 0.18, 0, 0.36, 0.36, 0.36); part(L, S.tor, 0xbd8468, 0, 0.36, 0, 0.36, 0.36, 0.45, Math.PI / 2);
      part(L, S.sph, 0x9fb594, 0, 0.68, 0, 0.42, 0.46, 0.42);
      for (i = 0; i < 6; i++) { a = i / 6 * TAU + 0.3; part(L, S.sph, 0x91a988, Math.cos(a) * 0.36, 0.68, Math.sin(a) * 0.36, 0.07, 0.42, 0.07); }
      for (i = 0; i < 10; i++) { a = i * 2.4; part(L, S.sphLo, 0xf4eedc, Math.cos(a) * 0.42, 0.5 + (i % 4) * 0.12, Math.sin(a) * 0.42, 0.03); }
      for (i = 0; i < 5; i++) { a = i / 5 * TAU; part(L, S.sphLo, 0xe9b0bd, Math.cos(a) * 0.12, 1.16, Math.sin(a) * 0.12, 0.09, 0.05, 0.09); }
      part(L, S.sphLo, 0xf0d48e, 0, 1.18, 0, 0.07);
      eyes(L, 0.14, 0.72, 0.38, 0.065); cheeks(L, 0.24, 0.62, 0.36);
      out.shroom = L;
      L = [];   // 发条圣甲虫（冲锋带盾）
      part(L, S.sph, 0x8ea6a2, 0, 0.55, -0.05, 0.6, 0.48, 0.66); part(L, S.box, 0x6f8784, 0, 0.98, -0.05, 0.03, 0.08, 1.1);
      part(L, S.tor, 0xd9bd7e, 0, 0.5, -0.05, 0.6, 0.6, 0.4, Math.PI / 2);
      part(L, S.sph, 0x5f6e6c, 0, 0.55, 0.55, 0.32, 0.28, 0.26); part(L, S.cone, 0x5f6e6c, 0, 0.88, 0.62, 0.08, 0.3, 0.08, 0.5);
      [-1, 1].forEach(function (s) { for (var j = 0; j < 3; j++) part(L, S.cyl, 0x5f6e6c, s * 0.55, 0.18, -0.3 + j * 0.3, 0.04, 0.36, 0.04, 0, 0, s * 0.8); });
      part(L, S.cyl, 0xd9bd7e, 0, 0.75, -0.8, 0.05, 0.3, 0.05, Math.PI / 2); [-1, 1].forEach(function (s) { part(L, S.tor, 0xd9bd7e, s * 0.14, 0.75, -1.0, 0.12, 0.12, 0.3, 0, Math.PI / 2); });
      part(L, S.cyl, 0xd8c08a, 0.25, 0.5, 0.74, 0.42, 0.07, 0.42, Math.PI / 2); part(L, S.tor, 0xb39a68, 0.25, 0.5, 0.78, 0.4, 0.4, 0.5); part(L, S.sphLo, 0x9fc0b8, 0.25, 0.5, 0.82, 0.1);
      eyes(L, 0.12, 0.62, 0.78, 0.055);
      out.acorn = L;
      out.head = { gummy: 1.42, ghost: 1.38, shroom: 1.3, acorn: 1.25 };
      return out;
    },
    props: function (api, PROP) {
      var T = api.T, S = api.S, part = api.part;
      // quicksand：贴花漩涡。userData.disc 转动，userData.mat 透明度 / 亮度
      PROP.quicksand = function () {
        var d = decal(api, 1, 256, function (g, r) {
          var gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, 'rgba(176,140,98,.85)'); gr.addColorStop(0.6, 'rgba(214,186,142,.75)'); gr.addColorStop(1, 'rgba(226,207,168,0)');
          g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
          g.translate(r, r); g.lineCap = 'round';
          for (var a = 0; a < 3; a++) { g.strokeStyle = 'rgba(150,115,78,.55)'; g.lineWidth = 7; g.beginPath(); for (var s = 0; s < 60; s++) { var t = s / 60, rr2 = t * r * 0.92, an = a / 3 * TAU + t * 5; if (s) g.lineTo(Math.cos(an) * rr2, Math.sin(an) * rr2); else g.moveTo(0, 0); } g.stroke(); }
          for (a = 0; a < 3; a++) { g.strokeStyle = 'rgba(250,238,214,.55)'; g.lineWidth = 3; g.beginPath(); for (s = 0; s < 60; s++) { t = s / 60; rr2 = t * r * 0.9; an = a / 3 * TAU + t * 5 + 0.4; if (s) g.lineTo(Math.cos(an) * rr2, Math.sin(an) * rr2); else g.moveTo(0, 0); } g.stroke(); }
        }, { y: 0.025 });
        var grp = new T.Group(); grp.add(d); grp.userData.disc = d; grp.userData.mat = d.material; return grp;
      };
      // cactus：爆爆仙人掌桶（single，可闪白）
      var Lc = [];
      part(Lc, S.cyl, 0xb98d6c, 0, 0.32, 0, 0.5, 0.64, 0.5); part(Lc, S.tor, 0x9f7656, 0, 0.12, 0, 0.5, 0.5, 0.4, Math.PI / 2); part(Lc, S.tor, 0x9f7656, 0, 0.56, 0, 0.5, 0.5, 0.4, Math.PI / 2);
      part(Lc, S.sph, 0x9fb594, 0, 0.98, 0, 0.5, 0.5, 0.5);
      for (var i = 0; i < 16; i++) { var a = i * 2.39, h = 0.75 + (i % 5) * 0.1; part(Lc, S.cone, 0xf2ead6, Math.cos(a) * 0.48, h, Math.sin(a) * 0.48, 0.035, 0.16, 0.035, Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4); }
      for (i = 0; i < 5; i++) { a = i / 5 * TAU; part(Lc, S.sphLo, 0xe8a7a0, Math.cos(a) * 0.14, 1.5, Math.sin(a) * 0.14, 0.11, 0.06, 0.11); }
      part(Lc, S.sphLo, 0xf0d48e, 0, 1.52, 0, 0.08);
      PROP.cactus = function () { return api.single(Lc.slice()); };
      // oasis：绿洲清泉。userData.water（随泉水多少缩放）
      var Lr = [];
      for (i = 0; i < 12; i++) { a = i / 12 * TAU; part(Lr, S.dode, i % 2 ? 0xd9c7a4 : 0xe4d4b2, Math.cos(a) * 2.35, 0.12, Math.sin(a) * 2.35, 0.42, 0.26, 0.36, 0, a); }
      for (i = 0; i < 7; i++) { a = 0.6 + i * 0.22; part(Lr, S.cyl, 0x9fb38e, Math.cos(a) * 2.5, 0.55, Math.sin(a) * 2.5, 0.04, 1.1, 0.04, 0, 0, (i % 3 - 1) * 0.15); }
      part(Lr, S.sph, 0xa8bb9a, -2.3, 0.4, -0.8, 0.5, 0.4, 0.5); part(Lr, S.sphLo, 0xebc3c9, -2.2, 0.82, -0.7, 0.14, 0.08, 0.14);
      PROP.oasis = function () {
        var grp = api.single(Lr.slice(), 0.03);
        var w = decal(api, 2.35, 128, function (g, r) {
          var gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, '#d3e7e0'); gr.addColorStop(0.7, '#b9d6cc'); gr.addColorStop(0.92, '#a9c9bf'); gr.addColorStop(1, 'rgba(169,201,191,0)');
          g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2);
          g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.translate(r, r); ring(g, r * 0.35, 2, 'rgba(255,255,255,.5)'); ring(g, r * 0.6, 2, 'rgba(255,255,255,.35)');
          g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.25, r * 0.16, r * 0.06, -0.5, 0, 7); g.fill();
        }, { y: 0.06, order: 1 });
        grp.add(w); grp.userData.water = w; return grp;
      };
    },
    weather: function (api) {
      return { n: 24, size: [0.12, 0.24], color: 0xf1dcad, tex: texDot(api), alpha: 0.7, h: [0.2, 5],
        step: function (P, o, s, dt, t, A, j) { P[o] += (0.8 + Math.sin(s) * 0.3) * dt; P[o + 2] += Math.sin(t * 0.7 + s) * 0.4 * dt; P[o + 1] += Math.sin(t * 2 + s * 5) * 0.3 * dt; A[j] = 0.55 + 0.45 * Math.abs(Math.sin(t * 1.3 + s)); } };
    }
  };

  // ------------------------------------------------------------ 第三章 极光薄荷冰川
  var glacier = {
    mobs: function (api) {
      var S = api.S, part = api.part, eyes = api.eyes, cheeks = api.cheeks, L, out = {}, i, a;
      L = [];   // 围巾小企鹅
      part(L, S.sph, 0x66758a, 0, 0.55, 0, 0.5, 0.58, 0.48); part(L, S.sph, 0xf4f1ea, 0, 0.5, 0.2, 0.38, 0.46, 0.32);
      part(L, S.cone, 0xe2a66f, 0, 0.66, 0.52, 0.08, 0.16, 0.08, Math.PI / 2);
      [-1, 1].forEach(function (s) { part(L, S.sph, 0x5c6a7e, s * 0.48, 0.5, 0, 0.1, 0.28, 0.18, 0, 0, s * 0.3); part(L, S.sph, 0xe2a66f, s * 0.18, 0.05, 0.2, 0.14, 0.05, 0.2); });
      part(L, S.tor, 0xd9938e, 0, 0.86, 0, 0.38, 0.38, 0.7, Math.PI / 2); part(L, S.box, 0xd9938e, 0.25, 0.65, -0.36, 0.14, 0.36, 0.06, 0, 0, 0.3);
      part(L, S.hemi, 0xd9938e, 0, 1.0, 0, 0.32, 0.22, 0.32); part(L, S.sph, 0xf3e6dc, 0, 1.2, 0, 0.1);
      eyes(L, 0.16, 0.76, 0.42, 0.065); cheeks(L, 0.26, 0.66, 0.4);
      out.gummy = L;
      L = [];   // 雪花精灵（飘）
      part(L, S.sph, 0xf5f8fa, 0, 0.85, 0, 0.36);
      for (i = 0; i < 6; i++) { a = i / 6 * TAU; part(L, S.cone, 0xe3eef2, Math.cos(a) * 0.48, 0.85 + Math.sin(a) * 0.48, -0.05, 0.09, 0.3, 0.09, 0, 0, a - Math.PI / 2); part(L, S.sphLo, 0xd5e6ee, Math.cos(a) * 0.66, 0.85 + Math.sin(a) * 0.66, -0.05, 0.07); }
      eyes(L, 0.12, 0.9, 0.32, 0.06); cheeks(L, 0.21, 0.8, 0.31);
      out.ghost = L;
      L = [];   // 冰晶果冻怪（远程）
      part(L, S.hemi, 0xbfdcd4, 0, 0.05, 0, 0.62, 0.78, 0.62); part(L, S.sph, 0xd9eee8, 0, 0.42, 0.06, 0.36);
      [[0.18, 0.92, 0.05, 0.3], [-0.2, 0.86, -0.08, -0.35], [0.02, 0.98, -0.18, 0.1]].forEach(function (d) { part(L, S.oct, 0xd8ecef, d[0], d[1], d[2], 0.1, 0.28, 0.1, 0, 0, d[3]); });
      part(L, S.tor, 0xa9cdc3, 0, 0.08, 0, 0.6, 0.6, 0.4, Math.PI / 2);
      eyes(L, 0.16, 0.45, 0.54, 0.07); cheeks(L, 0.27, 0.35, 0.52);
      out.shroom = L;
      L = [];   // 冰壳海象（冲锋带盾）
      part(L, S.sph, 0xb9aca2, 0, 0.55, 0, 0.62, 0.52, 0.68); part(L, S.sph, 0xc4b8ae, 0, 0.7, 0.48, 0.38, 0.34, 0.32);
      [-1, 1].forEach(function (s) { part(L, S.sph, 0xd8cdc3, s * 0.1, 0.6, 0.72, 0.14, 0.12, 0.1); part(L, S.cone, 0xf7f2e8, s * 0.1, 0.38, 0.74, 0.04, 0.24, 0.04, Math.PI); part(L, S.sph, 0xa99c92, s * 0.55, 0.15, 0.25, 0.25, 0.08, 0.18); });
      part(L, S.hemi, 0xd3e6ea, 0, 0.78, -0.12, 0.55, 0.34, 0.55);
      part(L, S.box, 0xd8ecf0, 0.25, 0.55, 0.8, 0.55, 0.6, 0.12); part(L, S.box, 0xeaf5f6, 0.18, 0.66, 0.86, 0.12, 0.3, 0.02, 0, 0, 0.4);
      eyes(L, 0.14, 0.8, 0.74, 0.055);
      out.acorn = L;
      out.head = { gummy: 1.3, ghost: 1.52, shroom: 1.25, acorn: 1.3 };
      return out;
    },
    props: function (api, PROP) {
      var T = api.T, S = api.S, part = api.part;
      // ice：镜面滑冰区（椭圆贴花，scale.x = rx，scale.z = rz）。userData.mat
      PROP.ice = function () {
        var d = decal(api, 1, 256, function (g, r) {
          g.translate(r, r);
          var gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(232,244,246,.92)'); gr.addColorStop(0.8, 'rgba(208,230,234,.85)'); gr.addColorStop(0.94, 'rgba(190,216,222,.7)'); gr.addColorStop(1, 'rgba(190,216,222,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
          g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 6; g.lineCap = 'round';
          [[-0.5, -0.2, 0.1, -0.55], [-0.3, 0.15, 0.35, -0.3], [0.05, 0.4, 0.45, 0.05]].forEach(function (s) { g.beginPath(); g.moveTo(s[0] * r, s[1] * r); g.lineTo(s[2] * r, s[3] * r); g.stroke(); });
          g.strokeStyle = 'rgba(160,196,206,.45)'; g.lineWidth = 2; ring(g, r * 0.9, 3, 'rgba(170,205,214,.6)');
        }, { y: 0.02, order: 0 });
        var grp = new T.Group(); grp.add(d); grp.userData.disc = d; grp.userData.mat = d.material; return grp;
      };
      // snowball：滚滚大雪球（半径 1；exp-terrain 缩放）。userData.ball 用来转
      PROP.snowball = function () {
        var grp = new T.Group(), ball = new T.Group();
        var L = []; part(L, S.sph, 0xf7f8f7, 0, 0, 0, 1); for (var i = 0; i < 6; i++) { var a = i * 2.1; part(L, S.sphLo, 0xe8eef0, Math.cos(a) * 0.75, Math.sin(i) * 0.5, Math.sin(a) * 0.75, 0.32); }
        var g = api.merge(L); ball.add(new T.Mesh(g, api.outlineMat(0.04))); ball.add(new T.Mesh(g, api.flashify(api.toon({ vertexColors: true }))));
        grp.add(ball); grp.userData.ball = ball; return grp;
      };
      // brazier：暖暖篝火炉。userData.flame、userData.glow
      var Lb = [];
      part(Lb, S.cyl8, 0x9c8f86, 0, 0.35, 0, 0.75, 0.7, 0.75); part(Lb, S.tor, 0x8a7d74, 0, 0.7, 0, 0.72, 0.72, 0.5, Math.PI / 2);
      for (var i = 0; i < 8; i++) { var a = i / 8 * TAU; part(Lb, S.dode, i % 2 ? 0xb3a79e : 0xa69a90, Math.cos(a) * 0.78, 0.18, Math.sin(a) * 0.78, 0.22); }
      part(Lb, S.cyl, 0x7a5a40, 0.15, 0.78, 0, 0.08, 0.7, 0.08, 0, 0, 1.2); part(Lb, S.cyl, 0x7a5a40, -0.15, 0.78, 0.05, 0.08, 0.7, 0.08, 0.3, 0, -1.2);
      PROP.brazier = function () {
        var grp = api.single(Lb.slice());
        var fm = api.mat(new T.MeshBasicMaterial({ color: api.PAL ? api.PAL.mob(0xf3b88c) : 0xf3b88c })), fm2 = api.mat(new T.MeshBasicMaterial({ color: 0xfff1d8 }));
        var fl = new T.Group(); fl.position.y = 0.82;
        var f1 = new T.Mesh(S.cone, fm); f1.scale.set(0.36, 0.9, 0.36); f1.position.y = 0.42; fl.add(f1);
        var f2 = new T.Mesh(S.cone, fm2); f2.scale.set(0.18, 0.5, 0.18); f2.position.y = 0.28; f2.renderOrder = 3; fl.add(f2);
        grp.add(fl);
        var glow = new T.Sprite(api.mat(new T.SpriteMaterial({ map: texDot(api), color: 0xffd9b0, transparent: true, opacity: 0.5, depthWrite: false }))); glow.position.y = 1.2; glow.scale.setScalar(3.2); grp.add(glow);
        grp.userData.flame = fl; grp.userData.glow = glow; return grp;
      };
    },
    weather: function (api) {
      return { n: 36, size: [0.16, 0.3], color: 0xffffff, tex: texFlake(api), alpha: 0.85, h: [0, 11],
        step: function (P, o, s, dt, t) { P[o + 1] -= (0.7 + wrap01(s) * 0.5) * dt; P[o] += (Math.sin(t * 0.8 + s) * 0.45 + 0.2) * dt; P[o + 2] += Math.cos(t * 0.6 + s * 2) * 0.25 * dt; } };
    }
  };

  // ------------------------------------------------------------ 第四章 珍珠珊瑚浅湾
  var coral = {
    mobs: function (api) {
      var S = api.S, part = api.part, eyes = api.eyes, cheeks = api.cheeks, L, out = {}, i, a;
      L = [];   // 圆圆河豚
      part(L, S.sph, 0xe7c7a7, 0, 0.6, 0, 0.55); part(L, S.sph, 0xf6ecdf, 0, 0.5, 0.18, 0.42, 0.38, 0.38);
      for (i = 0; i < 12; i++) { a = i * 2.4; var b = (i % 3 - 1) * 0.6, nx = Math.cos(a) * Math.cos(b), ny = Math.sin(b), nz = Math.sin(a) * Math.cos(b); if (nz > 0.6) continue; part(L, S.cone, 0xd9b394, nx * 0.55, 0.6 + ny * 0.55, nz * 0.55, 0.05, 0.16, 0.05, Math.atan2(nz, ny), 0, -Math.atan2(nx, ny)); }
      part(L, S.sph, 0xe3a6a0, 0, 0.5, 0.55, 0.12, 0.08, 0.06);
      [-1, 1].forEach(function (s) { part(L, S.sph, 0xd9b9a0, s * 0.56, 0.6, 0, 0.06, 0.18, 0.2); });
      part(L, S.cone, 0xd9b9a0, 0, 0.62, -0.62, 0.2, 0.28, 0.06, -Math.PI / 2);
      eyes(L, 0.2, 0.72, 0.46, 0.08);
      out.gummy = L;
      L = [];   // 果冻水母（飘）
      part(L, S.hemi, 0xdcc3d8, 0, 0.75, 0, 0.5, 0.45, 0.5); part(L, S.tor, 0xcfb2cc, 0, 0.75, 0, 0.48, 0.48, 0.3, Math.PI / 2); part(L, S.sph, 0xeddbe8, 0, 0.85, 0, 0.3);
      for (i = 0; i < 6; i++) { a = i / 6 * TAU; part(L, S.cyl, 0xd6bcd2, Math.cos(a) * 0.3, 0.42, Math.sin(a) * 0.3, 0.035, 0.6, 0.035, Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2); part(L, S.sphLo, 0xe9d5e4, Math.cos(a) * 0.33, 0.12, Math.sin(a) * 0.33, 0.06); }
      eyes(L, 0.15, 0.88, 0.42, 0.06); cheeks(L, 0.26, 0.79, 0.4);
      out.ghost = L;
      L = [];   // 海葵泡泡炮（远程）
      part(L, S.cyl, 0xd79f97, 0, 0.3, 0, 0.42, 0.6, 0.42); part(L, S.tor, 0xc98d85, 0, 0.05, 0, 0.44, 0.44, 0.4, Math.PI / 2);
      for (i = 0; i < 10; i++) { a = i / 10 * TAU; part(L, S.sph, 0xe8bdb5, Math.cos(a) * 0.38, 0.72, Math.sin(a) * 0.38, 0.1, 0.2, 0.1, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); }
      part(L, S.cyl, 0xb87a74, 0, 0.62, 0, 0.22, 0.04, 0.22); part(L, S.sph, 0xeaf4f2, 0, 0.95, 0, 0.14);
      eyes(L, 0.14, 0.42, 0.4, 0.065); cheeks(L, 0.25, 0.32, 0.38);
      out.shroom = L;
      L = [];   // 寄居蟹盾兵（冲锋带盾）
      part(L, S.sph, 0xe8d3c3, 0, 0.72, -0.15, 0.5, 0.48, 0.5); part(L, S.sph, 0xe2cab8, 0, 1.06, -0.25, 0.32); part(L, S.sph, 0xe8d3c3, 0, 1.3, -0.32, 0.18);
      part(L, S.cone, 0xe8d3c3, 0, 1.47, -0.36, 0.1, 0.2, 0.1); part(L, S.tor, 0xd6b9a5, 0, 0.78, -0.15, 0.48, 0.48, 0.35, Math.PI / 2);
      part(L, S.sph, 0xdba08a, 0, 0.38, 0.25, 0.42, 0.3, 0.36);
      [-1, 1].forEach(function (s) { for (var j = 0; j < 3; j++) part(L, S.cyl, 0xcf927d, s * 0.45, 0.18, 0.05 + j * 0.2, 0.035, 0.34, 0.035, 0, 0, s * 0.9); part(L, S.cyl, 0xcf927d, s * 0.12, 0.62, 0.45, 0.03, 0.22, 0.03); });
      part(L, S.sph, 0xd9957f, -0.42, 0.42, 0.45, 0.2, 0.16, 0.24);
      part(L, S.cyl, 0xf1e4dc, 0.25, 0.5, 0.72, 0.42, 0.06, 0.42, Math.PI / 2);
      for (i = 0; i < 5; i++) part(L, S.box, 0xe2cfc3, 0.25 + (i - 2) * 0.13, 0.5, 0.76, 0.03, 0.6 - Math.abs(i - 2) * 0.12, 0.02);
      eyes(L, 0.12, 0.76, 0.48, 0.06);
      out.acorn = L;
      out.head = { gummy: 1.22, ghost: 1.3, shroom: 1.15, acorn: 1.66 };
      return out;
    },
    props: function (api, PROP) {
      var T = api.T, S = api.S, part = api.part;
      // bubble：奇幻大水泡（半径 1）。userData.ball
      PROP.bubble = function () {
        var grp = new T.Group();
        var m = new T.Mesh(S.sph, api.mat(new T.MeshLambertMaterial({ color: 0xe8f3f2, emissive: 0xc9e2e0, emissiveIntensity: 0.25, transparent: true, opacity: 0.38, depthWrite: false })));
        var ink = new T.Mesh(S.sph, api.outlineMat(0.03)); var hi = new T.Mesh(S.sphLo, api.mat(new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })));
        hi.position.set(-0.4, 0.45, 0.6); hi.scale.set(0.18, 0.1, 0.06); hi.rotation.z = 0.6;
        // 0.10.198：先只写深度画一遍水泡，描边里面那半透过透明水泡就看不见了（原来地上会出现一块深棕圆斑），只剩外圈轮廓
        var pre = new T.Mesh(S.sph, api.mat(new T.MeshBasicMaterial({ colorWrite: false }))); pre.renderOrder = 4; ink.renderOrder = 5;
        var ball = new T.Group(); ball.add(pre); ball.add(ink); ball.add(m); ball.add(hi); m.renderOrder = 6; grp.add(ball); grp.userData.ball = ball; return grp;
      };
      // wave：潮汐浪（沿 x 长 1，exp-terrain 拉长）。userData.mat
      PROP.wave = function () {
        var grp = new T.Group(), g = api.geo(new T.CylinderGeometry(1, 1, 1, 18, 1, true, 0, Math.PI)); g.rotateZ(Math.PI / 2);
        var mm = api.mat(new T.MeshLambertMaterial({ color: 0xbfd8d0, emissive: 0xa9c9c0, emissiveIntensity: 0.25, transparent: true, opacity: 0.62, side: T.DoubleSide, depthWrite: false }));
        var w = new T.Mesh(g, mm); w.scale.set(1, 1.1, 0.9); w.renderOrder = 7; grp.add(w);
        var foam = new T.Mesh(api.geo(new T.CylinderGeometry(0.16, 0.16, 1, 10)), api.mat(new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.3, transparent: true, opacity: 0.85 })));
        foam.rotation.z = Math.PI / 2; foam.position.y = 1.08; grp.add(foam);
        grp.userData.mat = mm; grp.userData.foam = foam.material; return grp;
      };
      // clam：珍珠大蚌壳。userData.lid（绕 x 打开）、userData.pearl
      var Lbot = [], Llid = [], i;
      part(Lbot, S.hemi, 0xe9d2cf, 0, 0.32, 0, 1.0, 0.36, 0.85, Math.PI); for (i = 0; i < 7; i++) part(Lbot, S.box, 0xdcbcb8, (i - 3) * 0.24, 0.12, 0.1, 0.05, 0.08, 1.3, 0, (i - 3) * 0.16);
      part(Llid, S.hemi, 0xefdcd8, 0, 0, 0.85, 1.0, 0.42, 0.85); for (i = 0; i < 7; i++) part(Llid, S.box, 0xe2c5c1, (i - 3) * 0.24, 0.38, 0.9, 0.05, 0.08, 1.4, 0, (i - 3) * 0.16);
      PROP.clam = function () {
        var grp = api.single(Lbot.slice());
        var lid = new T.Group(); lid.position.set(0, 0.32, -0.85); var lm = api.merge(Llid.slice());
        lid.add(new T.Mesh(lm, api.outlineMat(0.035))); lid.add(new T.Mesh(lm, api.toon({ vertexColors: true }))); grp.add(lid);
        var pearl = new T.Mesh(S.sph, api.mat(new T.MeshLambertMaterial({ color: 0xfaf3ef, emissive: 0xf3e4ea, emissiveIntensity: 0.35 }))); pearl.position.set(0, 0.42, 0.05); pearl.scale.setScalar(0.3); grp.add(pearl);
        grp.userData.lid = lid; grp.userData.pearl = pearl; return grp;
      };
    },
    weather: function (api) {
      return { n: 16, size: [0.2, 0.45], color: 0xf3fbfa, tex: texBubble(api), alpha: 0.6, h: [0, 8],
        step: function (P, o, s, dt, t, A, j, h) { P[o + 1] += (0.4 + wrap01(s * 3.7) * 0.35) * dt; P[o] += Math.sin(t * 2 + s) * 0.3 * dt; var y = (P[o + 1] - h[0]) / (h[1] - h[0]); A[j] = Math.min(1, y * 5) * (1 - Math.max(0, y - 0.7) / 0.3); } };
    }
  };

  // ------------------------------------------------------------ 第五章 暖陶熔岩温泉谷
  var lava = {
    mobs: function (api) {
      var S = api.S, part = api.part, eyes = api.eyes, cheeks = api.cheeks, L, out = {}, i, a;
      L = [];   // 煤炭小黑球
      part(L, S.ico, 0x605855, 0, 0.55, 0, 0.55);
      for (i = 0; i < 9; i++) { a = i * 2.3; var b = (i % 3 - 1) * 0.5; part(L, S.sphLo, 0xe9a580, Math.cos(a) * Math.cos(b) * 0.52, 0.55 + Math.sin(b) * 0.52, Math.sin(a) * Math.cos(b) * 0.52 - 0.05, 0.06, 0.03, 0.06); }
      [-1, 1].forEach(function (s) { part(L, S.sph, 0xfff3e2, s * 0.18, 0.64, 0.45, 0.13, 0.15, 0.08); part(L, S.sphLo, 0x3a2c24, s * 0.18, 0.62, 0.52, 0.06, 0.07, 0.03); });
      part(L, S.cone, 0xefb48e, 0, 1.12, 0, 0.12, 0.26, 0.12); cheeks(L, 0.3, 0.48, 0.44);
      out.gummy = L;
      L = [];   // 火星绒绒（飘）
      part(L, S.sph, 0xf1b78f, 0, 0.8, 0, 0.42); part(L, S.sph, 0xf8e3c9, 0, 0.8, 0.16, 0.28);
      part(L, S.cone, 0xeeab84, 0, 1.25, 0, 0.16, 0.36, 0.16); part(L, S.cone, 0xeeab84, 0.2, 1.12, 0, 0.1, 0.24, 0.1, 0, 0, -0.4); part(L, S.cone, 0xeeab84, -0.2, 1.12, 0, 0.1, 0.24, 0.1, 0, 0, 0.4);
      for (i = 0; i < 4; i++) { a = i / 4 * TAU; part(L, S.sphLo, 0xf3c9a6, Math.cos(a) * 0.55, 0.6, Math.sin(a) * 0.55, 0.05); }
      eyes(L, 0.14, 0.86, 0.4, 0.065); cheeks(L, 0.25, 0.76, 0.38);
      out.ghost = L;
      L = [];   // 岩浆蜗牛（远程）
      part(L, S.sph, 0xcbb9a7, 0, 0.18, 0.15, 0.38, 0.18, 0.62); part(L, S.sph, 0xcbb9a7, 0, 0.4, 0.6, 0.22);
      [-1, 1].forEach(function (s) { part(L, S.cyl, 0xbfae9c, s * 0.08, 0.64, 0.64, 0.025, 0.24, 0.025); });
      part(L, S.sph, 0x8d8279, 0, 0.62, -0.1, 0.46); part(L, S.tor, 0xe5a77f, 0.02, 0.62, -0.1, 0.3, 0.3, 0.5, 0, Math.PI / 2); part(L, S.tor, 0xe5a77f, 0.04, 0.62, -0.1, 0.16, 0.16, 0.5, 0, Math.PI / 2);
      part(L, S.cone, 0x8d8279, 0, 1.08, -0.15, 0.12, 0.18, 0.12); part(L, S.sphLo, 0xe9a580, 0, 1.17, -0.15, 0.07);
      eyes(L, 0.08, 0.76, 0.66, 0.055);
      out.shroom = L;
      L = [];   // 火山岩龟（冲锋带盾）
      part(L, S.hemi, 0x8f857c, 0, 0.3, -0.05, 0.72, 0.58, 0.74); for (i = 0; i < 7; i++) { a = i / 7 * TAU; part(L, S.dode, 0x9b9087, Math.cos(a) * 0.4, 0.62, Math.sin(a) * 0.4 - 0.05, 0.18, 0.1, 0.18); }
      part(L, S.dode, 0x9b9087, 0, 0.86, -0.05, 0.2, 0.1, 0.2);
      for (i = 0; i < 6; i++) { a = i / 6 * TAU + 0.3; part(L, S.sphLo, 0xe7a67e, Math.cos(a) * 0.58, 0.5, Math.sin(a) * 0.58 - 0.05, 0.06, 0.03, 0.06); }
      part(L, S.tor, 0xa89c90, 0, 0.3, -0.05, 0.72, 0.72, 0.35, Math.PI / 2);
      part(L, S.sph, 0xb7a594, 0, 0.45, 0.74, 0.26); [-1, 1].forEach(function (s) { part(L, S.sph, 0xb7a594, s * 0.55, 0.15, 0.4, 0.2, 0.14, 0.24); part(L, S.sph, 0xb7a594, s * 0.5, 0.15, -0.5, 0.18, 0.12, 0.2); });
      part(L, S.cyl, 0x7e756d, 0.25, 0.45, 0.88, 0.4, 0.08, 0.4, Math.PI / 2); part(L, S.box, 0xe7a67e, 0.25, 0.45, 0.93, 0.05, 0.5, 0.02, 0, 0, 0.5);
      eyes(L, 0.11, 0.52, 0.96, 0.055);
      out.acorn = L;
      out.head = { gummy: 1.2, ghost: 1.48, shroom: 1.25, acorn: 1.15 };
      return out;
    },
    props: function (api, PROP) {
      var T = api.T, S = api.S, part = api.part;
      // vent：间歇蒸汽喷口。userData.hole（喷之前发亮）
      var Lv = [], i;
      part(Lv, S.cone, 0xa99e94, 0, 0.32, 0, 0.95, 0.64, 0.95); part(Lv, S.cyl, 0xb6aba1, 0, 0.62, 0, 0.42, 0.08, 0.42);
      for (i = 0; i < 6; i++) { var a = i / 6 * TAU; part(Lv, S.dode, 0x988d84, Math.cos(a) * 0.85, 0.15, Math.sin(a) * 0.85, 0.24, 0.18, 0.22); }
      PROP.vent = function () {
        var grp = api.single(Lv.slice());
        var hm = api.mat(new T.MeshBasicMaterial({ color: 0x5b524d })); var hole = new T.Mesh(api.geo(new T.CircleGeometry(0.34, 18)), hm); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.67; grp.add(hole);
        grp.userData.hole = hm; return grp;
      };
      // lava：熔岩泉眼。userData.pool（MeshBasic，预警时变亮）
      var Lk = [];
      for (i = 0; i < 10; i++) { var b = i / 10 * TAU; part(Lk, S.dode, i % 2 ? 0x8f857c : 0x9b9087, Math.cos(b) * 1.55, 0.2, Math.sin(b) * 1.55, 0.42, 0.34, 0.38, 0, b); }
      PROP.lava = function () {
        var grp = api.single(Lk.slice());
        var pm = api.mat(new T.MeshBasicMaterial({ color: api.PAL ? api.PAL.mob(0xeaa27c) : 0xeaa27c }));
        var pool = new T.Mesh(api.geo(new T.CircleGeometry(1.35, 24)), pm); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.08; grp.add(pool);
        var crust = new T.Mesh(api.geo(new T.RingGeometry(0.7, 0.95, 20)), api.mat(new T.MeshBasicMaterial({ color: 0xd88d6a, transparent: true, opacity: 0.6 }))); crust.rotation.x = -Math.PI / 2; crust.position.y = 0.09; grp.add(crust);
        grp.userData.pool = pm; grp.userData.base = pm.color.clone(); return grp;
      };
    },
    weather: function (api) {
      // 0.10.199：只留轻柔白雾（慢慢升起、变淡），去掉杏色火星
      return { n: 30, size: [1.6, 2.8], color: 0xfdf8f2, tex: texPuff(api), alpha: 0.34, h: [0, 7],
        step: function (P, o, s, dt, t, A, j, h) { P[o + 1] += (0.45 + wrap01(s) * 0.3) * dt; P[o] += Math.sin(t * 0.3 + s) * 0.25 * dt; var y = (P[o + 1] - h[0]) / (h[1] - h[0]); A[j] = Math.min(1, y * 4) * (1 - y); } };
    }
  };

  // ------------------------------------------------------------ 第六章 星轨浮空圣殿
  var sky = {
    mobs: function (api) {
      var T = api.T, S = api.S, part = api.part, eyes = api.eyes, cheeks = api.cheeks, L, out = {}, i, a;
      L = [];   // 星星团子
      part(L, S.star, 0xead8ac, 0, 0.62, 0, 0.6, 0.6, 0.6); part(L, S.sphLo, 0xf6ead0, -0.15, 0.85, 0.2, 0.1, 0.06, 0.04);
      eyes(L, 0.16, 0.66, 0.31, 0.07); cheeks(L, 0.28, 0.55, 0.3);
      out.gummy = L;
      L = [];   // 云朵小羊（飘）
      for (i = 0; i < 8; i++) { a = i / 8 * TAU; part(L, S.sph, 0xf8f5ef, Math.cos(a) * 0.32, 0.82 + Math.sin(a * 2) * 0.08, Math.sin(a) * 0.32 - 0.05, 0.28); }
      part(L, S.sph, 0xfbf9f4, 0, 0.98, -0.05, 0.34);
      part(L, S.sph, 0x9f949f, 0, 0.78, 0.42, 0.24, 0.22, 0.2);
      [-1, 1].forEach(function (s) { part(L, S.tor, 0xe2d3b8, s * 0.24, 0.98, 0.32, 0.12, 0.12, 0.5, 0, Math.PI / 2); part(L, S.cyl, 0x9f949f, s * 0.15, 0.42, 0.1, 0.05, 0.3, 0.05); part(L, S.cyl, 0x9f949f, s * 0.15, 0.42, -0.2, 0.05, 0.3, 0.05); });
      eyes(L, 0.09, 0.82, 0.6, 0.05);
      out.ghost = L;
      L = [];   // 月牙炮台（远程）
      var arc = api.geo(new T.TorusGeometry(1, 0.32, 8, 22, Math.PI * 1.25));
      part(L, S.cyl, 0xe6dfd3, 0, 0.18, 0, 0.4, 0.36, 0.4); part(L, S.tor, 0xdcc99f, 0, 0.36, 0, 0.4, 0.4, 0.4, Math.PI / 2);
      part(L, arc, 0xd9d1e6, 0, 0.9, 0, 0.42, 0.42, 0.42, 0, 0, -Math.PI * 0.12); part(L, S.star, 0xebd8a8, 0.05, 0.9, 0.05, 0.13, 0.13, 0.13);
      eyes(L, 0.12, 0.24, 0.38, 0.055);
      out.shroom = L;
      L = [];   // 星盾骑士（冲锋带盾）
      part(L, S.sph, 0xcfc6da, 0, 0.55, 0, 0.55, 0.55, 0.5); part(L, S.hemi, 0xe8e1d4, 0, 0.82, 0, 0.5, 0.42, 0.48); part(L, S.box, 0xd8cfc0, 0, 0.82, 0.45, 0.6, 0.06, 0.05);
      part(L, S.star, 0xe8d29c, 0, 1.32, 0, 0.22, 0.22, 0.22); part(L, S.cyl, 0xe8d29c, 0, 1.14, 0, 0.04, 0.16, 0.04);
      part(L, S.cyl, 0xe9d9b0, 0.22, 0.55, 0.66, 0.42, 0.07, 0.42, Math.PI / 2); part(L, S.tor, 0xcdb98a, 0.22, 0.55, 0.7, 0.4, 0.4, 0.5); part(L, S.star, 0xd5c6e2, 0.22, 0.55, 0.74, 0.18, 0.18, 0.08);
      eyes(L, 0.17, 0.62, 0.46, 0.065); cheeks(L, 0.29, 0.5, 0.44);
      out.acorn = L;
      out.head = { gummy: 1.32, ghost: 1.4, shroom: 1.4, acorn: 1.5 };
      return out;
    },
    props: function (api, PROP) {
      var T = api.T, S = api.S;
      // stars：低重力星盘（贴花，转动）。userData.disc
      PROP.stars = function () {
        var d = decal(api, 1, 256, function (g, r) {
          g.translate(r, r);
          var gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(236,228,244,.9)'); gr.addColorStop(0.85, 'rgba(222,212,236,.75)'); gr.addColorStop(1, 'rgba(222,212,236,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
          ring(g, r * 0.9, 4, 'rgba(206,178,120,.85)'); ring(g, r * 0.62, 3, 'rgba(206,178,120,.7)'); ring(g, r * 0.3, 2, 'rgba(206,178,120,.6)');
          g.strokeStyle = 'rgba(206,178,120,.75)'; g.lineWidth = 3;
          for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82); g.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); g.stroke(); }
          g.fillStyle = 'rgba(232,206,150,.95)';
          [[0.45, 0.2], [-0.3, 0.5], [-0.5, -0.25], [0.15, -0.55], [0.6, -0.4]].forEach(function (p) { g.save(); g.translate(p[0] * r, p[1] * r); starPath(g, r * 0.07, r * 0.03, 5); g.fill(); g.restore(); });
          g.strokeStyle = 'rgba(206,178,120,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0.45 * r, 0.2 * r); g.lineTo(0.6 * r, -0.4 * r); g.lineTo(0.15 * r, -0.55 * r); g.lineTo(-0.5 * r, -0.25 * r); g.stroke();
        }, { y: 0.03 });
        var grp = new T.Group(); grp.add(d); grp.userData.disc = d; grp.userData.mat = d.material; return grp;
      };
      // gate：双生星门（立着的星环 + 转动的漩涡）。userData.swirl、userData.ring
      var swirlTex = (function () {
        var c = api.canvas(128), g = c.getContext('2d'), r = 64; g.translate(r, r);
        var gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(255,246,228,.95)'); gr.addColorStop(0.5, 'rgba(214,204,232,.75)'); gr.addColorStop(1, 'rgba(200,190,222,.2)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3;
        for (var a = 0; a < 4; a++) { g.beginPath(); for (var s = 0; s < 40; s++) { var t = s / 40, rr2 = t * r, an = a / 4 * TAU + t * 4; if (s) g.lineTo(Math.cos(an) * rr2, Math.sin(an) * rr2); else g.moveTo(0, 0); } g.stroke(); }
        return api.canvasTex(c);
      })();
      PROP.gate = function () {
        var grp = new T.Group(), ringM = api.toon({ color: 0xe2cd98, emissive: 0x6a5530, emissiveIntensity: 0.3 });
        var ring1 = new T.Group(); ring1.position.y = 1.55; grp.add(ring1);
        var tr = new T.Mesh(S.tor, ringM); tr.scale.set(1.2, 1.2, 0.6); ring1.add(tr);
        var ti = new T.Mesh(S.tor, api.outlineMat(0.03)); ti.scale.copy(tr.scale); ring1.add(ti);
        var sw = new T.Mesh(api.geo(new T.CircleGeometry(1.05, 28)), api.mat(new T.MeshBasicMaterial({ map: swirlTex, transparent: true, depthWrite: false, side: T.DoubleSide }))); sw.renderOrder = 5; ring1.add(sw);
        var st = new T.Mesh(S.star, api.toon({ color: 0xedd9a6 })); st.scale.setScalar(0.28); st.position.y = 1.55; ring1.add(st); st.position.set(0, 1.5, 0);
        var base = []; api.part(base, S.cyl8, 0xe6dfd3, 0, 0.12, 0, 1.0, 0.24, 0.7); api.part(base, S.box, 0xdcd2c0, 0, 0.3, 0, 0.5, 0.2, 0.3);
        var bg = api.merge(base); grp.add(new T.Mesh(bg, api.outlineMat(0.03))); grp.add(new T.Mesh(bg, api.toon({ vertexColors: true })));
        grp.userData.swirl = sw; grp.userData.ring = ring1; return grp;
      };
    },
    weather: function (api) {
      return { n: 30, size: [0.14, 0.3], color: 0xf2dfb0, tex: texSpark(api), alpha: 0.8, h: [0.3, 9],
        step: function (P, o, s, dt, t, A, j) { P[o] += Math.sin(t * 0.2 + s) * 0.25 * dt; P[o + 1] += Math.sin(t * 0.5 + s * 2) * 0.15 * dt + 0.08 * dt; P[o + 2] += Math.cos(t * 0.25 + s) * 0.2 * dt; A[j] = 0.25 + 0.75 * Math.pow(Math.abs(Math.sin(t * 1.6 + s * 4)), 3); } };
    }
  };

  // ============================================================ 0.10.199 场外后景（U 形画框）
  // 规则：全部在围栏外（离中心 ≥ 18.7），只放在北侧（-Z）和左右上角；镜头这一侧（+Z）什么都不放。
  // 每章 3~4 组圆润大块主景（api.land 合成一个网格）+ 一层远景剪影（api.farLayer，画布左 = 屏幕左）。
  function hill(g, w, h, col, base, amp, f, ph, f2) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
    for (var x = 0; x <= w; x += 8) { var u = x / w; g.lineTo(x, h * base - h * amp * (0.62 * (0.5 + 0.5 * Math.sin(u * f * TAU + ph)) + 0.38 * (0.5 + 0.5 * Math.sin(u * (f2 || f * 2.3) * TAU + ph * 1.7)))); }
    g.lineTo(w, h); g.closePath(); g.fill();
  }
  function bump(g, cx, by, rw, rh, col) {   // 一座圆圆的小山包 / 树冠剪影
    g.fillStyle = col; g.beginPath(); g.ellipse(cx, by, rw, rh, 0, Math.PI, TAU); g.lineTo(cx + rw, by + 2); g.lineTo(cx - rw, by + 2); g.closePath(); g.fill();
  }
  function roundTree(api, L, x, z, s, leaf, leaf2, trunk) {
    var S = api.S, P = api.part;
    P(L, S.cyl, trunk, x, 1.1 * s, z, 0.3 * s, 2.2 * s, 0.3 * s);
    P(L, S.sph, leaf, x, 3.3 * s, z, 1.9 * s, 1.7 * s, 1.9 * s);
    P(L, S.sph, leaf2, x - 1.15 * s, 2.75 * s, z + 0.35 * s, 1.15 * s);
    P(L, S.sph, leaf2, x + 1.2 * s, 2.9 * s, z - 0.2 * s, 1.05 * s);
    P(L, S.sph, leaf, x + 0.2 * s, 4.45 * s, z - 0.15 * s, 1.05 * s);
  }
  function glowSprite(api, col, size, op) {
    var T = api.T;
    if (!api._glowTex) {
      var c = api.canvas(64), g = c.getContext('2d'); g.translate(32, 32); softDot(g, 32, 1);
      api._glowTex = api.canvasTex(c);
    }
    var sp = new T.Sprite(api.mat(new T.SpriteMaterial({ map: api._glowTex, color: col, transparent: true, opacity: op == null ? 0.5 : op, depthWrite: false })));
    sp.scale.setScalar(size); return sp;
  }

  // 第一章：浅木小栅栏绕北边一圈、左右上角各一棵圆冠树；远景是柔和草坡和风车剪影
  forest.backdrop = function (api) {
    var S = api.S, P = api.part, L = [], i, R = 19.1, A0 = -1.05, A1 = 1.05, N = 15;
    for (i = 0; i <= N; i++) {
      var a = A0 + (A1 - A0) * i / N, x = Math.sin(a) * R, z = -Math.cos(a) * R;
      P(L, S.cyl, 0xdcc4a0, x, 0.5, z, 0.13, 1.0, 0.13); P(L, S.sphLo, 0xe6d1b0, x, 1.02, z, 0.15, 0.1, 0.15);
      if (i < N) {
        var b = a + (A1 - A0) / N / 2, xm = Math.sin(b) * R, zm = -Math.cos(b) * R, len = 2 * R * Math.sin((A1 - A0) / N / 2);
        P(L, S.box, 0xe3cca8, xm, 0.42, zm, len, 0.1, 0.07, 0, -b, 0); P(L, S.box, 0xe3cca8, xm, 0.78, zm, len, 0.1, 0.07, 0, -b, 0);
      }
    }
    api.land(L, 0, 0, 0, 1, { check: false });
    L = []; roundTree(api, L, 0, 0, 1, 0x9fb08b, 0xafbd9b, 0xa88a6c); P(L, S.sph, 0xb3c09f, 1.3, 0.35, 0.9, 0.75, 0.5, 0.7);
    api.land(L, -10.6, -18.2, 0.3, 1);
    L = []; roundTree(api, L, 0, 0, 0.85, 0xa6b592, 0xb5c2a1, 0xa88a6c);
    api.land(L, 11.2, -17.8, -0.3, 1);
    api.farLayer(function (g, w, h) {
      hill(g, w, h, '#cfd7bf', 0.62, 0.3, 1.6, 0.4);
      // 风车剪影（偏右）
      var mx = w * 0.6, my = h * 0.42, c = '#c2ccb0';
      g.fillStyle = c; g.beginPath(); g.moveTo(mx - 16, h * 0.7); g.lineTo(mx - 9, my); g.lineTo(mx + 9, my); g.lineTo(mx + 16, h * 0.7); g.closePath(); g.fill();
      g.beginPath(); g.arc(mx, my, 11, Math.PI, TAU); g.fill();
      g.save(); g.translate(mx, my + 2); g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = 9;
      for (var k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -48); g.stroke(); }
      g.restore();
      hill(g, w, h, '#c3cdb0', 0.8, 0.22, 2.4, 2.1);
    });
  };

  // 第二章：左上一座圆润砂岩拱门；右上一汪清透薄荷色月牙泉 + 两株胖圆仙人掌；远景是柔和弧形沙丘线
  function cactus(api, L, x, z, s) {
    var S = api.S, P = api.part, c = 0xa6b896;
    P(L, S.cyl, c, x, 0.7 * s, z, 0.5 * s, 1.4 * s, 0.5 * s); P(L, S.sph, c, x, 1.4 * s, z, 0.5 * s);
    P(L, S.sph, 0xb4c4a4, x + 0.62 * s, 1.05 * s, z, 0.26 * s, 0.42 * s, 0.26 * s); P(L, S.sph, 0xb4c4a4, x - 0.58 * s, 0.85 * s, z + 0.05 * s, 0.22 * s, 0.34 * s, 0.22 * s);
    P(L, S.sphLo, 0xe9bdb9, x, 1.92 * s, z, 0.16 * s);
  }
  desert.backdrop = function (api) {
    var T = api.T, S = api.S, P = api.part, L = [];
    var half = api.geo(new T.TorusGeometry(1.5, 0.44, 10, 26, Math.PI));
    [-1, 1].forEach(function (s) { P(L, S.cyl, 0xe5cda6, s * 1.5, 1.3, 0, 0.44, 2.6, 0.44); P(L, S.cyl, 0xdcc39c, s * 1.5, 0.12, 0, 0.58, 0.24, 0.58); });
    P(L, half, 0xe9d3ae, 0, 2.6, 0, 1, 1, 1);
    P(L, S.sph, 0xdfc49e, 2.7, 0.34, 0.9, 0.52, 0.38, 0.46);
    api.land(L, -9.6, -18.8, 0.28, 1);
    // 月牙泉：外圆 R1、内圆 R2（圆心右移 d）相减
    function crescent(R1, R2, d) {
      var xi = (R1 * R1 - R2 * R2 + d * d) / (2 * d), yi = Math.sqrt(Math.max(0.01, R1 * R1 - xi * xi));
      var a1 = Math.atan2(yi, xi), b1 = Math.atan2(yi, xi - d);
      var sh = new T.Shape(); sh.absarc(0, 0, R1, a1, TAU - a1, false); sh.absarc(d, 0, R2, TAU - b1, b1, true);
      var g = api.geo(new T.ShapeGeometry(sh, 24)); g.rotateX(-Math.PI / 2); return g;
    }
    L = [];
    P(L, crescent(2.75, 2.25, 1.35), 0xeadcbf, 0, 0.03, 0, 1);
    P(L, crescent(2.45, 2.25, 1.45), 0xbfe0d4, 0.05, 0.06, 0, 1);
    cactus(api, L, 2.5, -1.7, 1); cactus(api, L, 3.3, -0.1, 0.72);
    api.land(L, 9.4, -18.9, -0.25, 1);
    api.farLayer(function (g, w, h) {
      hill(g, w, h, '#ecdcbc', 0.6, 0.24, 1.2, 0.8, 2.1);
      hill(g, w, h, '#e4d0aa', 0.74, 0.2, 1.7, 2.6, 2.9);
      g.strokeStyle = 'rgba(255,248,232,.55)'; g.lineWidth = 3; g.beginPath();
      for (var x = 0; x <= w; x += 8) { var u = x / w, y = h * 0.74 - h * 0.2 * (0.62 * (0.5 + 0.5 * Math.sin(u * 1.7 * TAU + 2.6)) + 0.38 * (0.5 + 0.5 * Math.sin(u * 2.9 * TAU + 2.6 * 1.7))); if (x) g.lineTo(x, y + 4); else g.moveTo(x, y + 4); }
      g.stroke();
    });
  };

  // 第三章：左上一间亮着暖灯的小木屋；右上两棵雪顶圆锥松 + 一个圆滚滚雪人；远景是柔和雪山和一道淡极光
  glacier.backdrop = function (api) {
    var T = api.T, S = api.S, P = api.part, L = [];
    P(L, S.box, 0xd9c1a4, 0, 0.95, 0, 2.8, 1.9, 2.2);
    var tri = new T.Shape(); tri.moveTo(-1.1, 0); tri.lineTo(1.1, 0); tri.lineTo(0, 0.95); tri.closePath();
    var gab = api.geo(new T.ExtrudeGeometry(tri, { depth: 2.8, bevelEnabled: false })); gab.rotateY(Math.PI / 2); gab.translate(-1.4, 1.9, 0);
    P(L, gab, 0xd3b998, 0, 0, 0, 1);
    [1, -1].forEach(function (s) {   // 屋顶两片（盖着雪）
      P(L, S.box, 0xb99d80, 0, 2.38, s * 0.68, 3.3, 0.16, 1.7, s * 0.62, 0, 0);
      P(L, S.box, 0xf6f8f8, 0, 2.5, s * 0.66, 3.4, 0.2, 1.72, s * 0.62, 0, 0);
    });
    P(L, S.box, 0xc8ab8d, 0.85, 3.05, -0.45, 0.36, 0.9, 0.36); P(L, S.sph, 0xf6f8f8, 0.85, 3.52, -0.45, 0.26, 0.12, 0.26);
    P(L, S.box, 0xb79a7c, -0.65, 0.62, 1.11, 0.62, 1.2, 0.05);
    P(L, S.box, 0xb79a7c, 0.62, 1.15, 1.12, 0.84, 0.08, 0.04); P(L, S.box, 0xb79a7c, 0.62, 1.15, 1.12, 0.08, 0.72, 0.04);
    P(L, S.sph, 0xf4f7f7, -1.55, 0.2, 0.8, 0.8, 0.42, 0.7); P(L, S.sph, 0xf4f7f7, 1.7, 0.18, 0.3, 0.7, 0.36, 0.9);
    var cabin = api.land(L, -9.8, -18.7, 0.3, 1);
    var win = new T.Mesh(api.geo(new T.PlaneGeometry(0.76, 0.64)), api.mat(new T.MeshBasicMaterial({ color: 0xffd9a2 })));
    win.position.set(0.62, 1.15, 1.105); cabin.add(win);
    var glow = glowSprite(api, 0xffd6a0, 2.6, 0.42); glow.position.set(0.62, 1.15, 1.5); cabin.add(glow);
    L = [];
    function pine(x, z, s) {
      P(L, S.cyl, 0x9c8573, x, 0.35 * s, z, 0.2 * s, 0.7 * s, 0.2 * s);
      [[0.0, 1.5, 1.25], [1.0, 1.25, 1.0], [1.85, 0.95, 0.8]].forEach(function (t) {
        P(L, S.cone, 0xa9bfb8, x, (1.2 + t[0]) * s, z, t[1] * s, t[2] * 1.3 * s, t[1] * s);
        P(L, S.cone, 0xf6f8f8, x, (1.2 + t[0] + t[2] * 0.42) * s, z, t[1] * 0.55 * s, t[2] * 0.55 * s, t[1] * 0.55 * s);
      });
    }
    pine(0, 0, 1); pine(1.9, -1.3, 0.78);
    P(L, S.sph, 0xfafbfb, -1.7, 0.72, 1.0, 0.78); P(L, S.sph, 0xfafbfb, -1.7, 1.75, 1.0, 0.54); P(L, S.sph, 0xfafbfb, -1.7, 2.5, 1.0, 0.38);
    P(L, S.tor, 0xd9aaa6, -1.7, 2.15, 1.0, 0.42, 0.42, 0.5, Math.PI / 2, 0, 0);
    P(L, S.cone, 0xe8a77a, -1.7, 2.5, 1.48, 0.07, 0.3, 0.07, Math.PI / 2, 0, 0);
    P(L, S.sphLo, 0x4a3a30, -1.83, 2.6, 1.33, 0.05); P(L, S.sphLo, 0x4a3a30, -1.57, 2.6, 1.33, 0.05);
    api.land(L, 10.4, -18.6, -0.3, 1);
    api.farLayer(function (g, w, h) {
      var au = g.createLinearGradient(0, 0, 0, h * 0.45);   // 一道很淡的极光
      au.addColorStop(0, 'rgba(208,236,226,0)'); au.addColorStop(0.5, 'rgba(208,236,226,.42)'); au.addColorStop(1, 'rgba(222,214,240,0)');
      g.strokeStyle = au; g.lineWidth = h * 0.16; g.lineCap = 'round'; g.beginPath();
      for (var x = w * 0.18; x <= w * 0.82; x += 8) { var u = x / w, y = h * 0.2 + Math.sin(u * TAU * 1.4 + 0.6) * h * 0.06; if (x > w * 0.18) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      [[0.3, 0.36, 0.2], [0.47, 0.3, 0.17], [0.66, 0.38, 0.22], [0.83, 0.34, 0.16], [0.14, 0.4, 0.18]].forEach(function (m) {   // 圆顶雪山
        g.fillStyle = '#e7eef0'; g.beginPath(); g.moveTo(w * (m[0] - m[2]), h); g.quadraticCurveTo(w * m[0], h * m[1] - h * 0.35, w * (m[0] + m[2]), h); g.closePath(); g.fill();
      });
      hill(g, w, h, '#dce6e8', 0.82, 0.18, 2.1, 1.2);
    });
  };

  // 第四章：北边是安静的浅海；左上一只圆圆的粉色海螺，右上一条浅木小船在水边轻轻晃
  coral.outer = function (P2) {
    var g = P2.g, X = P2.X, k = P2.k, W2 = P2.W / 2, x;
    function shore(x) { return -19.6 + Math.sin(x * 0.23 + 0.6) * 0.9; }
    g.beginPath(); g.moveTo(X(-W2), X(-W2));
    for (x = -W2; x <= W2; x += 0.5) g.lineTo(X(x), X(shore(x)));
    g.lineTo(X(W2), X(-W2)); g.closePath();
    var sg = g.createLinearGradient(0, X(-19), 0, X(-W2)); sg.addColorStop(0, '#d6e7e2'); sg.addColorStop(1, '#c4dbd8');
    g.fillStyle = sg; g.fill();
    g.strokeStyle = 'rgba(255,253,248,.8)'; g.lineWidth = 0.22 * k; g.beginPath();
    for (x = -W2; x <= W2; x += 0.5) { if (x > -W2) g.lineTo(X(x), X(shore(x))); else g.moveTo(X(x), X(shore(x))); } g.stroke();
    g.strokeStyle = 'rgba(255,253,248,.35)'; g.lineWidth = 0.12 * k; g.beginPath();
    for (x = -W2; x <= W2; x += 0.5) { var z = shore(x) - 1.6 + Math.sin(x * 0.4) * 0.3; if (x > -W2) g.lineTo(X(x), X(z)); else g.moveTo(X(x), X(z)); } g.stroke();
  };
  coral.backdrop = function (api) {
    var S = api.S, P = api.part, L = [], i;
    P(L, S.sph, 0xeec5bd, 0, 0.95, 0, 1.45, 1.0, 1.05, 0, 0, 0.25);
    for (i = 0; i < 4; i++) { var t = i / 4; P(L, S.cone, i % 2 ? 0xf0cfc7 : 0xe9bdb4, 1.2 + t * 1.25, 1.35 + t * 0.55, -0.1, 0.85 - t * 0.2, 0.7, 0.85 - t * 0.2, 0, 0, -1.2); }
    P(L, S.tor, 0xf3d6cf, 1.35, 1.42, -0.1, 0.62, 0.62, 0.4, 0, Math.PI / 2, 0.35);
    P(L, S.sph, 0xfae6df, -0.55, 0.8, 0.85, 0.85, 0.72, 0.3, 0, 0.25, 0);
    P(L, S.sph, 0xdfd3c7, -1.8, 0.22, 0.6, 0.38, 0.26, 0.34); P(L, S.sph, 0xe6dad0, 2.1, 0.18, 1.1, 0.3, 0.2, 0.28);
    api.land(L, -10.0, -18.4, 0.4, 1);
    L = [];
    P(L, S.hemi, 0xdcc3a0, 0, 0.62, 0, 2.0, 0.75, 0.85, Math.PI, 0, 0);
    P(L, S.cyl, 0xcaab85, 0, 0.6, 0, 1.92, 0.06, 0.8);
    P(L, S.box, 0xe4cfae, 0, 0.72, 0, 0.3, 0.1, 1.5);
    P(L, S.cyl, 0xd2b893, 0.5, 1.5, 0, 0.05, 1.7, 0.05);
    P(L, S.box, 0xf1d3c9, 0.78, 2.05, 0, 0.5, 0.36, 0.03);
    var boat = api.land(L, 9.8, -20.6, -0.35, 1);
    api.tick(function (dt, t) { boat.position.y = Math.sin(t * 1.1) * 0.06 - 0.06; boat.rotation.z = Math.sin(t * 0.8) * 0.04; });
    api.farLayer(function (g, w, h) {
      var sg = g.createLinearGradient(0, h * 0.55, 0, h); sg.addColorStop(0, '#d2e3e1'); sg.addColorStop(1, '#c4dbd8');
      g.fillStyle = sg; g.fillRect(0, h * 0.55, w, h * 0.45);
      g.fillStyle = 'rgba(255,253,248,.7)'; g.fillRect(0, h * 0.55, w, 2);
      g.fillStyle = 'rgba(255,253,248,.35)'; for (var i = 0; i < 6; i++) g.fillRect(w * (0.1 + i * 0.14), h * (0.66 + (i % 3) * 0.08), w * 0.05, 2);
    }, { h: 6 });
  };

  // 第五章：北边一池桧木温泉和一盏小石灯，右上一棵柔和红叶树；远景是低矮暖灰的山
  lava.backdrop = function (api) {
    var T = api.T, S = api.S, P = api.part, L = [], i;
    P(L, S.cyl, 0xe5cea9, 0, 0.34, 0, 3.0, 0.68, 3.0);
    P(L, api.geo(new T.TorusGeometry(3.0, 0.18, 8, 44)), 0xeed9b7, 0, 0.7, 0, 1, 1, 1, Math.PI / 2, 0, 0);
    P(L, S.cyl, 0xd3e2de, 0, 0.66, 0, 2.86, 0.04, 2.86);
    for (i = 0; i < 6; i++) { var a = Math.PI + (i - 2.5) * 0.42; P(L, S.sph, i % 2 ? 0xcbc2b8 : 0xd3cbc1, Math.sin(a) * 3.35, 0.32, Math.cos(a) * 3.35, 0.72, 0.5, 0.62); }
    var pool = api.land(L, 0, -21.8, 0, 1);
    var steam = [];
    for (i = 0; i < 3; i++) { var sp = glowSprite(api, 0xffffff, 2.4, 0); sp.position.set((i - 1) * 1.3, 1.2, 0.2 * i); pool.add(sp); steam.push(sp); }
    api.tick(function (dt, t) { steam.forEach(function (s, j) { var u = (t * 0.12 + j / 3) % 1; s.position.y = 1.0 + u * 2.4; s.material.opacity = Math.sin(u * Math.PI) * 0.4; s.scale.setScalar(2.0 + u * 1.6); }); });
    L = [];
    P(L, S.hex, 0xbdb2a6, 0, 0.15, 0, 0.62, 0.3, 0.62); P(L, S.cyl, 0xc6bbaf, 0, 0.8, 0, 0.22, 1.1, 0.22);
    P(L, S.hex, 0xc6bbaf, 0, 1.4, 0, 0.55, 0.12, 0.55); P(L, S.hex, 0xfff2d6, 0, 1.75, 0, 0.42, 0.6, 0.42);
    P(L, S.hex, 0xbdb2a6, 0, 2.12, 0, 0.82, 0.16, 0.82); P(L, S.cone, 0xbdb2a6, 0, 2.38, 0, 0.66, 0.38, 0.66); P(L, S.sph, 0xc6bbaf, 0, 2.62, 0, 0.14);
    var lantern = api.land(L, -7.6, -20.4, 0.2, 1);
    var lg = glowSprite(api, 0xffd8a6, 1.8, 0.5); lg.position.set(0, 1.75, 0.3); lantern.add(lg);
    L = []; roundTree(api, L, 0, 0, 0.95, 0xd9a593, 0xe2b4a3, 0x9c8473);
    api.land(L, 10.6, -18.2, -0.3, 1);
    api.farLayer(function (g, w, h) {
      hill(g, w, h, '#ddd4ca', 0.58, 0.26, 1.3, 1.1);
      [[0.22, 0.6], [0.29, 0.58], [0.74, 0.62], [0.8, 0.6]].forEach(function (b) { bump(g, w * b[0], h * b[1] + 12, 26, 22, '#d6c4bb'); });
      hill(g, w, h, '#d3c9be', 0.78, 0.18, 2.2, 2.4);
    });
  };

  // 第六章：暖白圆形石台浮在云海上，北边一圈细细的香槟金星环，外圈几团饱满的奶油云
  sky.outer = function (P2) {
    var g = P2.g, X = P2.X, k = P2.k, R = P2.R;
    g.fillStyle = '#e9e4ea'; g.fillRect(0, 0, P2.size, P2.size);
    [[-21, -8, 4.5], [-12, -24, 5], [4, -26, 5.5], [18, -18, 5], [24, 2, 4.5], [-24, 12, 5], [10, 26, 6], [-8, 25, 5]].forEach(function (c) {
      var gr = g.createRadialGradient(X(c[0]), X(c[1]), 0, X(c[0]), X(c[1]), c[2] * k); gr.addColorStop(0, 'rgba(255,252,247,.85)'); gr.addColorStop(1, 'rgba(255,252,247,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(X(c[0]), X(c[1]), c[2] * k, 0, 7); g.fill();
    });
    var eg = g.createRadialGradient(X(0), X(0), (R + 1) * k, X(0), X(0), (R + 2.2) * k); eg.addColorStop(0, 'rgba(201,192,184,.55)'); eg.addColorStop(1, 'rgba(201,192,184,0)');
    g.fillStyle = eg; g.beginPath(); g.arc(X(0), X(0), (R + 2.2) * k, 0, 7); g.fill();   // 石台边缘下面一圈淡影，看得出是浮着的
  };
  sky.backdrop = function (api) {
    var T = api.T, S = api.S, P = api.part;
    [[-11.6, -16.4, 1], [-5.4, -20.6, 1.1], [7.6, -20.0, 1.2], [12.4, -15.6, 0.95]].forEach(function (c, j) {
      var L = [], s = c[2];
      P(L, S.sph, 0xfcf7f0, 0, 0.5 * s, 0, 1.6 * s, 1.25 * s, 1.4 * s);
      P(L, S.sph, 0xfbf5ee, 1.35 * s, 0.25 * s, 0.35 * s, 1.1 * s, 0.9 * s, 1.0 * s);
      P(L, S.sph, 0xfdf9f3, -1.3 * s, 0.3 * s, 0.25 * s, 1.15 * s, 0.95 * s, 1.0 * s);
      P(L, S.sph, 0xfefbf6, 0.35 * s, 1.35 * s, -0.2 * s, 0.95 * s);
      var cl = api.land(L, c[0], c[1], j * 0.7, 1, { ink: false });
      api.tick(function (dt, t) { cl.position.y = Math.sin(t * 0.35 + j * 1.7) * 0.12; });
    });
    var ringM = api.toon({ color: 0xe9d4a2, emissive: 0x5a4a20, emissiveIntensity: 0.25 });
    var rg = api.add(new T.Mesh(api.geo(new T.TorusGeometry(4.6, 0.12, 8, 72)), ringM));
    rg.position.set(0, 6.0, -23.6); rg.rotation.x = -0.18;
    api.tick(function (dt, t) { rg.rotation.y = Math.sin(t * 0.25) * 0.18; rg.position.y = 6.0 + Math.sin(t * 0.4) * 0.15; });
    api.farLayer(function (g, w, h) {
      [[0.12, 0.66, 70, 34], [0.27, 0.6, 90, 40], [0.45, 0.68, 80, 30], [0.6, 0.62, 100, 42], [0.78, 0.66, 85, 34], [0.92, 0.64, 70, 30]].forEach(function (b) {
        bump(g, w * b[0], h * b[1] + 20, b[2], b[3], 'rgba(252,248,242,.9)');
      });
      g.fillStyle = 'rgba(252,248,242,.9)'; g.fillRect(0, h * 0.66 + 20, w, h);
    }, { h: 6 });
  };

  // ------------------------------------------------------------ 各章首领（招式同布丁国王；外形在 bossKit 骨架上加）
  var bosses = {
    sandking: function (api) {
      var T = api.T, S = api.S, P = api.part, i;
      var K = api.bossKit({ profile: function (t) { return t < 0.5 ? 1.6 : t < 0.53 ? 1.6 - (t - 0.5) / 0.03 * 0.4 : t < 0.82 ? 1.2 : t < 0.85 ? 1.2 - (t - 0.82) / 0.03 * 0.2 : 1.0; }, h: 2.5, color: 0xe6cc9c, face: 1.6, eyeZ: 1.24, armX: 1.75, armY: 0.8, armor: 0xc99573, armorY: [0.45, 1.0], armorR: 1.75 });
      var grp = K.grp, parts = K.parts, brickM = api.toon({ color: 0xdcc08f });
      var Lb = [], Ld = [];
      for (i = 0; i < 10; i++) { var a = i / 10 * TAU; P(Lb, S.box, 0xdcc08f, Math.cos(a) * 1.48, 1.38, Math.sin(a) * 1.48, 0.3, 0.3, 0.3, 0, -a, 0); }
      for (i = 0; i < 8; i++) { a = i / 8 * TAU; P(Lb, S.box, 0xdcc08f, Math.cos(a) * 0.92, 2.6, Math.sin(a) * 0.92, 0.26, 0.24, 0.26, 0, -a, 0); }
      grp.add(new T.Mesh(api.merge(Lb), brickM));
      [0.4, 0.85].forEach(function (y) { P(Ld, S.torThin, 0xcfb385, 0, y, 0, 1.61, 1.61, 1.61, Math.PI / 2, 0, 0); });
      P(Ld, S.box, 0x9c7a5c, 0, 0.42, 1.56, 0.55, 0.84, 0.12);
      // 法老头巾：一层层条纹合并为 1 个顶点色网格
      var nc = [0xe8dcc0, 0x9fb7b2];
      for (i = 0; i < 6; i++) { var rr = 1.02 - i * 0.12; P(Ld, S.cyl, nc[i % 2], 0, 2.55 + i * 0.13, 0, rr, 0.13, rr); }
      [-1, 1].forEach(function (sd) { P(Ld, S.box, nc[1], sd * 0.88, 2.15, 0.35, 0.22, 0.95, 0.55); P(Ld, S.box, nc[0], sd * 0.89, 2.0, 0.35, 0.23, 0.1, 0.56); });
      grp.add(new T.Mesh(api.merge(Ld), api.toon({ vertexColors: true })));
      var crown = new T.Group(); crown.position.set(0, 3.35, 0.15); grp.add(crown); parts.crown = crown;
      var gold = api.toon({ color: 0xe2c27e, emissive: 0x6a4a00, emissiveIntensity: 0.2 });
      var cb = new T.Mesh(S.cone, gold); cb.scale.set(0.16, 0.42, 0.16); crown.add(cb);
      var gm = new T.Mesh(S.sphLo, api.toon({ color: 0x9fc4c0 })); gm.position.set(0, 0.05, 0.16); gm.scale.setScalar(0.09); crown.add(gm);
      grp.userData.flashMats.push(brickM);
      return grp;
    },
    snowlord: function (api) {
      var T = api.T, S = api.S, P = api.part, i;
      var K = api.bossKit({ profile: function (t) { return 1.6 * Math.sin(Math.PI * (0.1 + 0.85 * t)) * (1 - 0.15 * t) + 0.1; }, h: 3.0, color: 0xf3f1ec, face: 1.95, eyeZ: 1.5, armX: 1.7, armY: 1.1, armor: 0xbcd8d2, armorY: [0.7, 1.45], armorR: 1.85 });
      var grp = K.grp, parts = K.parts, fur = api.toon({ color: 0xf8f7f3 });
      var Lf = [], Ld = [];
      for (i = 0; i < 16; i++) {
        var t = 0.12 + (i % 8) / 8 * 0.75, a = i * 2.39 + (i > 7 ? 0.4 : 0), y = t * 3.0, r = 1.6 * Math.sin(Math.PI * (0.1 + 0.85 * t)) * (1 - 0.15 * t) + 0.1;
        if (Math.cos(a) > 0.7 && y > 1.3 && y < 2.4) continue;
        var sc = 0.34 + (i % 3) * 0.06;
        P(Lf, S.ico, 0xf8f7f3, Math.sin(a) * r, y, Math.cos(a) * r, sc, sc, sc);
      }
      if (Lf.length) grp.add(new T.Mesh(api.merge(Lf), fur));
      P(Ld, S.sph, 0xc8d0d6, 0, 1.82, 0.98, 0.78, 0.6, 0.48);
      [-1, 1].forEach(function (s) {
        P(Ld, S.cone, 0xe5dccb, s * 0.72, 3.0, 0, 0.18, 0.62, 0.18, 0, 0, -s * 0.45);
        P(Ld, S.sph, 0xd99891, s * 1.32, 2.45, 0, 0.34, 0.34, 0.34);
      });
      var bandG = api.geo(new T.TorusGeometry(1.32, 0.09, 8, 24, Math.PI));
      P(Ld, bandG, 0xd99891, 0, 2.45, 0, 1, 1, 1);
      grp.add(new T.Mesh(api.merge(Ld), api.toon({ vertexColors: true })));
      grp.userData.flashMats.push(fur);
      return grp;
    },
    octopus: function (api) {
      var T = api.T, S = api.S, P = api.part, i;
      var K = api.bossKit({ profile: function (t) { return t < 0.15 ? 1.35 + t * 1.6 : 1.6 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.15) / 0.85, 2))) + 0.05; }, h: 2.8, color: 0xdca5a2, face: 1.4, eyeZ: 1.52, armX: 1.8, armY: 0.7, armor: 0xeee2da, armorY: [0.45, 1.05], armorR: 1.8 });
      var grp = K.grp, parts = K.parts, tm = K.bodyM, dotM = api.toon({ color: 0xf0d3cb });
      var tents = [];
      for (i = 0; i < 8; i++) {
        var a = i / 8 * TAU + 0.2; if (Math.cos(a) > 0.85) continue;
        var tg = new T.Group(); tg.position.set(Math.sin(a) * 1.25, 0.25, Math.cos(a) * 1.25); tg.rotation.y = a; grp.add(tg);
        for (var j = 0; j < 5; j++) { var s = new T.Mesh(S.sph, tm); var k = 0.36 - j * 0.055; s.position.set(0, j * j * 0.03, 0.35 + j * 0.42); s.scale.set(k, k * 0.8, k * 1.2); tg.add(s); if (j % 2 === 0) { var d = new T.Mesh(S.sphLo, dotM); d.position.set(0, -k * 0.6 + j * j * 0.03, 0.35 + j * 0.42); d.scale.set(k * 0.4, 0.04, k * 0.4); tg.add(d); } }
        tents.push(tg);
      }
      var hat = new T.Group(), Lhat = []; hat.position.set(0, 2.7, 0); grp.add(hat); parts.crown = hat;
      P(Lhat, S.cyl, 0x6d7385, 0, 0.2, 0, 0.95, 0.4, 0.95);
      P(Lhat, S.cyl, 0x6d7385, 0, 0, 0.12, 1.3, 0.06, 1.15);
      P(Lhat, S.cyl, 0xd9c08a, 0, 0.12, 0, 0.97, 0.08, 0.97);
      P(Lhat, S.star, 0xd9c08a, 0, 0.25, 0.95, 0.2, 0.2, 0.2);
      hat.add(new T.Mesh(api.merge(Lhat), api.toon({ vertexColors: true })));
      var Leye = [];
      P(Leye, S.cyl, 0x3a2c24, 0.48, 1.42, 1.58, 0.25, 0.04, 0.25, Math.PI / 2, 0, 0);
      P(Leye, S.torThin, 0x3a2c24, 0, 1.55, 0, 1.52, 1.52, 1.52, Math.PI / 2, 0, 0.35);
      grp.add(new T.Mesh(api.merge(Leye), api.toon({ vertexColors: true })));
      grp.userData.tick = function (t) {
        for (var q = 0; q < tents.length; q++) {
          var tg = tents[q], chs = tg.children;
          tg.rotation.x = Math.sin(t * 2.2 + q) * 0.12;
          for (var jj = 0; jj < chs.length; jj++) chs[jj].position.y = jj * jj * 0.03 + Math.sin(t * 3 + q + jj) * 0.08 * jj;
        }
      };
      return grp;
    },
    golem: function (api) {
      var T = api.T, S = api.S, P = api.part, i;
      var K = api.bossKit({ profile: function (t) { return 1.5 - 0.2 * t + 0.16 * Math.sin(t * 9); }, h: 2.7, color: 0x948a83, face: 1.75, eyeZ: 1.36, armX: 1.85, armY: 1.0, armor: 0x6f6660, armorY: [0.6, 1.3], armorR: 1.78, cheeks: false });
      var grp = K.grp, parts = K.parts, rock = api.toon({ color: 0x8a807a });
      var jamM = api.mat(new T.MeshBasicMaterial({ color: api.PAL ? api.PAL.mob(0xeba47e) : 0xeba47e })), jamBase = jamM.color.clone();
      var Lr = [], Lj = [], Lh = [];
      [-1, 1].forEach(function (s) { P(Lr, S.dode, 0x8a807a, s * 1.4, 2.05, -0.1, 0.62, 0.62, 0.62); });
      grp.add(new T.Mesh(api.merge(Lr), rock));
      for (i = 0; i < 7; i++) { var a = -0.9 + i * 0.3, y = 0.4 + (i % 3) * 0.55; var rr = 1.5 - 0.2 * (y / 2.7) + 0.16 * Math.sin(y / 2.7 * 9); P(Lj, S.box, 0xeba47e, Math.sin(a) * rr * 0.99, y, Math.cos(a) * rr * 0.99, 0.06, 0.38, 0.04, 0, a, 0.5 + i); }
      P(Lj, S.box, 0xeba47e, 0, 1.0, 1.4, 0.66, 0.3, 0.08);
      grp.add(new T.Mesh(api.merge(Lj), jamM));
      var oven = new T.Mesh(S.box, api.toon({ color: 0x4f4642 })); oven.position.set(0, 1.0, 1.32); oven.scale.set(0.85, 0.48, 0.2); grp.add(oven);
      var hatM = api.toon({ color: 0xf6f1e8 }), hat = new T.Group(); hat.position.y = 2.72; grp.add(hat); parts.crown = hat;
      P(Lh, S.cyl, 0xf6f1e8, 0, 0.2, 0, 0.72, 0.42, 0.72);
      [[0, 0.62, 0, 0.62], [0.42, 0.55, 0.1, 0.4], [-0.4, 0.55, -0.05, 0.42], [0.05, 0.6, 0.42, 0.38]].forEach(function (d) { P(Lh, S.sph, 0xf6f1e8, d[0], d[1], d[2], d[3], d[3] * 0.7, d[3]); });
      hat.add(new T.Mesh(api.merge(Lh), hatM));
      grp.userData.tick = function (t) { var k = 0.85 + 0.15 * Math.sin(t * 3.2); jamM.color.copy(jamBase).multiplyScalar(k + 0.1); };
      grp.userData.flashMats.push(rock);
      return grp;
    },
    starkeeper: function (api) {
      var T = api.T, S = api.S, i;
      var K = api.bossKit({ profile: function (t) { return 1.45 * Math.sin(Math.PI * (0.06 + 0.9 * t)) + 0.05; }, h: 2.9, color: 0xece5d8, face: 1.6, eyeZ: 1.5, armX: 1.7, armY: 1.1, armor: 0xd9c79c, armorY: [0.75, 1.5], armorR: 1.72 });
      var grp = K.grp, parts = K.parts, gold = api.toon({ color: 0xe0c98f, emissive: 0x6a5530, emissiveIntensity: 0.25 });
      var rA = new T.Group(), rB = new T.Group(); rA.position.y = 1.5; rB.position.y = 1.5; grp.add(rA); grp.add(rB);
      var t1 = new T.Mesh(S.torThin, gold); t1.scale.setScalar(2.15); t1.rotation.x = Math.PI / 2 + 0.4; rA.add(t1);
      var s1 = new T.Mesh(S.star, gold); s1.scale.setScalar(0.22); s1.position.set(2.15, 0, 0); rA.add(s1);
      var t2 = new T.Mesh(S.torThin, gold); t2.scale.setScalar(2.45); t2.rotation.x = Math.PI / 2 - 0.6; rB.add(t2);
      var s2 = new T.Mesh(S.sphLo, api.toon({ color: 0xd6cbe6 })); s2.scale.setScalar(0.2); s2.position.set(-2.45, 0, 0); rB.add(s2);
      var face = new T.Mesh(S.cyl, api.toon({ color: 0xf6f0e4 })); face.position.set(0, 2.85, 0); face.scale.set(0.62, 0.16, 0.62); grp.add(face);
      var hand1 = new T.Mesh(S.box, api.toon({ color: 0x8a7a68 })); hand1.position.set(0, 2.95, 0.12); hand1.scale.set(0.05, 0.04, 0.4); grp.add(hand1);
      var crown = new T.Group(); crown.position.y = 3.25; grp.add(crown); parts.crown = crown;
      var st = new T.Mesh(S.star, gold); st.scale.setScalar(0.36); crown.add(st);
      var pend = new T.Group(); pend.position.set(0, 1.05, 1.42); grp.add(pend);
      var rod = new T.Mesh(S.cyl, gold); rod.scale.set(0.035, 0.75, 0.035); rod.position.y = -0.38; pend.add(rod);
      var bob = new T.Mesh(S.sph, api.toon({ color: 0xd6cbe6 })); bob.scale.setScalar(0.2); bob.position.y = -0.8; pend.add(bob);
      grp.userData.tick = function (t, b) { var sp = b && b.phase === 2 ? 2.2 : 1; rA.rotation.y = t * 0.7 * sp; rB.rotation.y = -t * 0.5 * sp; pend.rotation.z = Math.sin(t * 2.4) * 0.45; hand1.rotation.y = t; st.rotation.y = t * 0.8; };
      return grp;
    }
  };

  window.NaiwaExpBiomes = { version: '0.3.0', forest: forest, desert: desert, glacier: glacier, coral: coral, lava: lava, sky: sky, bosses: bosses };
})();
