/* 奶蛙小窝 · 简约家具 NaiwaFurnitureSimple 1.1（0.10.153）
 *
 * “简约”房间主题用的家具。1.0（0.10.152）用户觉得“有点太素了”，1.1 在不加描边、不加颜色种类的前提下加细节：
 *   软包床头的拉扣和木边、格纹被子 + 翻折的白床单 + 针织毯、摇椅的木条靠背和带滚边的坐垫、
 *   音响的点阵喇叭网和调频窗、桌子的抽屉和桌旗、龟背竹一样的大叶子盆栽、带滚边的褶皱灯罩、挂着小珠子的星星。
 * 和手绘家具（furniture.js）同样的接口和关键尺寸（奶蛙坐、躺、跳舞的位置不变）：
 *   床垫面 y≈0.71，枕头在 z=-1.92；摇椅坐垫面 y=0.78；音响放在桌面上；桌面 y≈1.27；台灯在窗台上；星星挂在杆下面。
 * 布料贴图（sQuilt / sKnit / sGrille / sRunner / sPot）由 room.js 的 fabrics() 在画布上现画。
 */
(function () {
  'use strict';
  if (window.NaiwaFurnitureSimple) return;
  var TAU = Math.PI * 2;

  var C = {
    wood: 0xe0bf95, woodD: 0xc9a47a, woodL: 0xecd5b3,
    linen: 0xfbf7ef, cream: 0xf3e9d6, white: 0xffffff,
    sage: 0xbcd2ae, sageD: 0xa2bd94,
    peach: 0xf2c7b1, peachD: 0xe6ad94, peachL: 0xf8dccd,
    butter: 0xf5dc9c, blue: 0xbcd5e5, blueD: 0x9cbfd5,
    terra: 0xe2ae92, leaf: 0x96c38c, leafD: 0x7aac72, stem: 0x6f9b67,
    dark: 0x6b6058, brass: 0xd8b874, gold: 0xf0cc6a, soil: 0x9a7a5e
  };

  function rod(kit, g, a, b, r, color) {
    var T = kit.T, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var m = kit.part(g, kit.cyl(r, r, L, 8), color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]);
    m.quaternion.copy(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / L, dy / L, dz / L)));
    return m;
  }
  function star(s, r1, r2) {
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r2 : r1;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
  }
  // 上沿是半圆的板（床头、椅背）
  function arch(s, w, h) {
    var r = w / 2;
    s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r);
    s.absarc(0, h - r, r, 0, Math.PI, false);
    s.lineTo(-r, 0);
  }
  // 一片叶子（尖头的橄榄形），中间一条叶脉另外加
  function leafShape(s, L, W) {
    s.moveTo(0, 0);
    s.bezierCurveTo(W, L * 0.25, W * 0.9, L * 0.75, 0, L);
    s.bezierCurveTo(-W * 0.9, L * 0.75, -W, L * 0.25, 0, 0);
  }

  var NF = {
    version: '1.1.0',

    // ------------------------------------------------------------ 床
    bed: function (kit) {
      var g = new kit.T.Group();
      kit.shadow(g, 3.4, 5.9, [0, 0.006, 0], 0.24);
      // 圆锥形木腿 + 木床架 + 一圈浅色木边
      [-1.18, 1.18].forEach(function (x) { [-2.3, 2.3].forEach(function (z) { kit.part(g, kit.cyl(0.09, 0.065, 0.36, 16), C.woodD, [x, 0.18, z]); }); });
      kit.part(g, kit.rbox(2.78, 0.26, 5.12, 0.1), C.wood, [0, 0.33, 0]);
      kit.part(g, kit.rbox(2.84, 0.05, 5.18, 0.025), C.woodL, [0, 0.45, 0]);
      // 床垫：亚麻色，侧面一道滚边
      kit.part(g, kit.rbox(2.6, 0.3, 4.86, 0.14), C.linen, [0, 0.56, 0.05]);
      kit.part(g, kit.rbox(2.63, 0.035, 4.89, 0.017), C.cream, [0, 0.63, 0.05]);
      // 格纹被子 + 翻折出来的白床单
      kit.part(g, kit.rbox(2.72, 0.14, 2.5, 0.07), kit.tex('sQuilt'), [0, 0.74, 1.2]);
      kit.part(g, kit.rbox(2.74, 0.1, 0.42, 0.05), C.white, [0, 0.79, 0.02]);
      kit.part(g, kit.rbox(2.76, 0.02, 0.06, 0.01), C.sageD, [0, 0.845, 0.1]);
      // 床尾一条针织毯
      kit.part(g, kit.rbox(2.8, 0.07, 0.7, 0.035), kit.tex('sKnit'), [0, 0.84, 2.0]);
      // 两个枕头：大的亚麻枕 + 小的蜜桃靠垫（中间一颗扣子）
      kit.part(g, kit.rbox(1.72, 0.42, 0.86, 0.2), C.linen, [0, 0.93, -1.92]);
      kit.part(g, kit.rbox(1.76, 0.03, 0.9, 0.015), C.cream, [0, 0.93, -1.92]);
      kit.part(g, kit.rbox(0.9, 0.36, 0.5, 0.16), C.peach, [0.5, 0.9, -1.42], [0, -0.2, 0.08]);
      kit.part(g, kit.ball(0.035, 0.035, 0.025), C.peachD, [0.47, 0.92, -1.17], [0, -0.2, 0]);
      // 拱形软包床头：木边 + 蜜桃软包 + 3×2 拉扣
      kit.part(g, kit.shape('sArchBedRim', function (s) { arch(s, 2.92, 1.78); }, 0.12, 0.03), C.wood, [0, 0.08, -2.6]);
      kit.part(g, kit.shape('sArchBedPad', function (s) { arch(s, 2.6, 1.58); }, 0.14, 0.06), C.peach, [0, 0.2, -2.5]);
      [[-0.6, 1.1], [0, 1.1], [0.6, 1.1], [-0.3, 1.45], [0.3, 1.45], [0, 1.72]].forEach(function (p) {
        kit.part(g, kit.ball(0.04, 0.04, 0.025), C.peachD, [p[0], p[1], -2.355]);
      });
      // 床尾板 + 两个圆木头
      kit.part(g, kit.rbox(2.78, 0.34, 0.12, 0.06), C.wood, [0, 0.5, 2.56]);
      [-1.3, 1.3].forEach(function (x) {
        kit.part(g, kit.cyl(0.07, 0.07, 0.52, 14), C.woodD, [x, 0.5, 2.56]);
        kit.part(g, kit.ball(0.085, 0.085, 0.085), C.woodL, [x, 0.8, 2.56]);
      });
      return g;
    },

    // ------------------------------------------------------------ 摇椅：木摇脚 + 木条靠背 + 带滚边的坐垫、靠垫
    chair: function (kit) {
      var g = new kit.T.Group();
      kit.shadow(g, 2.9, 3.4, [0, 0.006, 0.05], 0.22);
      var rockerGeo = kit.shape('sRocker', function (s) {
        var z0 = -1.5, z1 = 1.62, n = 24, yb = function (z) { return 0.03 + 0.14 * (z / 1.46) * (z / 1.46); };
        s.moveTo(z0, yb(z0));
        for (var i = 1; i <= n; i++) { var z = z0 + (z1 - z0) * i / n; s.lineTo(z, yb(z)); }
        for (var j = n; j >= 0; j--) { var z2 = z0 + (z1 - z0) * j / n; s.lineTo(z2, yb(z2) + 0.11); }
        s.closePath();
      }, 0.1, 0.02);
      [-1.22, 1.22].forEach(function (x) {
        kit.part(g, rockerGeo, C.wood, [x, 0, 0], [0, -Math.PI / 2, 0]);
        [-0.85, 0.85].forEach(function (z) { kit.part(g, kit.cyl(0.055, 0.045, 0.42, 12), C.woodD, [x, 0.4, z]); });
        // 扶手：木条 + 圆头
        kit.part(g, kit.rbox(0.2, 0.09, 1.9, 0.045), C.woodL, [x, 1.12, 0.12]);
        kit.part(g, kit.ball(0.11, 0.07, 0.11), C.woodL, [x, 1.12, 1.07]);
        kit.part(g, kit.cyl(0.04, 0.04, 0.5, 12), C.woodD, [x, 0.84, 0.86]);
        // 靠背两根立柱
        kit.part(g, kit.cyl(0.06, 0.06, 2.0, 14), C.woodD, [x, 1.45, -1.28]);
        kit.part(g, kit.ball(0.08, 0.08, 0.08), C.woodL, [x, 2.48, -1.28]);
      });
      kit.part(g, kit.rbox(2.6, 0.14, 2.1, 0.06), C.wood, [0, 0.5, -0.2]);
      // 靠背：上下两条横木 + 五根细木条
      kit.part(g, kit.rbox(2.5, 0.2, 0.1, 0.05), C.wood, [0, 2.28, -1.3]);
      kit.part(g, kit.rbox(2.46, 0.1, 0.08, 0.04), C.wood, [0, 0.72, -1.3]);
      for (var k = -2; k <= 2; k++) kit.part(g, kit.cyl(0.035, 0.035, 1.5, 10), C.woodL, [k * 0.42, 1.5, -1.3]);
      // 坐垫：鼠尾草绿 + 一圈浅色滚边 + 两颗扣子
      kit.part(g, kit.rbox(2.34, 0.2, 1.84, 0.1), C.sage, [0, 0.68, -0.18]);
      kit.part(g, kit.rbox(2.37, 0.03, 1.87, 0.015), C.linen, [0, 0.68, -0.18]);
      [-0.5, 0.5].forEach(function (x) { kit.part(g, kit.ball(0.04, 0.02, 0.04), C.sageD, [x, 0.785, -0.18]); });
      // 靠垫：亚麻色 + 绿色滚边 + 系在木条上的两根小带子
      kit.part(g, kit.rbox(1.8, 1.05, 0.18, 0.14), C.linen, [0, 1.4, -1.15]);
      kit.part(g, kit.rbox(1.83, 1.08, 0.03, 0.03), C.sageD, [0, 1.4, -1.15]);
      [-0.6, 0.6].forEach(function (x) { kit.part(g, kit.rbox(0.05, 0.2, 0.03, 0.01), C.sageD, [x, 2.0, -1.24]); });
      // 搭在扶手上的一条针织毯
      kit.part(g, kit.rbox(0.36, 0.05, 1.1, 0.025), kit.tex('sKnit'), [1.22, 1.2, 0.1], [0, 0, 0.12]);
      kit.part(g, kit.rbox(0.05, 0.5, 1.1, 0.025), kit.tex('sKnit'), [1.4, 0.98, 0.1], [0, 0, 0.1]);
      return g;
    },

    // ------------------------------------------------------------ 音响：奶油黄小盒 + 木侧板 + 点阵喇叭 + 调频窗
    radio: function (kit) {
      var g = new kit.T.Group();
      [-0.28, 0.28].forEach(function (x) { kit.part(g, kit.cyl(0.05, 0.04, 0.06, 12), C.woodD, [x, 0.03, 0.15]); kit.part(g, kit.cyl(0.05, 0.04, 0.06, 12), C.woodD, [x, 0.03, -0.15]); });
      kit.part(g, kit.rbox(0.84, 0.94, 0.56, 0.16), C.butter, [0, 0.53, 0]);
      [-0.43, 0.43].forEach(function (x) { kit.part(g, kit.rbox(0.04, 0.88, 0.5, 0.02), C.wood, [x, 0.53, 0]); });
      kit.part(g, kit.rbox(0.66, 0.5, 0.04, 0.04), C.cream, [0, 0.68, 0.28]);
      kit.part(g, kit.cyl(0.22, 0.22, 0.03, 32), kit.tex('sGrille'), [0, 0.68, 0.305], [Math.PI / 2, 0, 0]);
      kit.part(g, kit.torus(0.22, 0.02, TAU), C.woodD, [0, 0.68, 0.31]);
      // 调频窗：浅色窗 + 刻度 + 一根红指针
      kit.part(g, kit.rbox(0.5, 0.11, 0.03, 0.03), 0xfff8e6, [0, 0.33, 0.29]);
      for (var t = -4; t <= 4; t++) kit.part(g, kit.rbox(0.008, t % 2 ? 0.03 : 0.05, 0.01, 0.003), C.dark, [t * 0.05, 0.345, 0.305]);
      kit.part(g, kit.rbox(0.012, 0.09, 0.012, 0.004), 0xe57a5e, [0.07, 0.33, 0.31]);
      [-0.3, 0.3].forEach(function (x) { kit.part(g, kit.cyl(0.045, 0.045, 0.05, 16), C.woodD, [x, 0.18, 0.29], [Math.PI / 2, 0, 0]); });
      // 提手 + 一根细天线
      kit.part(g, kit.torus(0.24, 0.03, Math.PI), C.woodD, [0, 0.98, 0]);
      rod(kit, g, [0.3, 0.98, -0.15], [0.52, 1.5, -0.2], 0.012, C.brass);
      kit.part(g, kit.ball(0.035, 0.035, 0.035), C.brass, [0.52, 1.51, -0.2]);
      return g;
    },

    // ------------------------------------------------------------ 桌子：带抽屉和桌旗，书、杯子、小花瓶（世界坐标）
    table: function (kit) {
      var g = new kit.T.Group(), X = -3.5, Z = -2.9;
      kit.shadow(g, 2.4, 1.1, [X, 0.006, Z + 0.05], 0.22);
      [-0.78, 0.78].forEach(function (dx) {
        [-0.24, 0.24].forEach(function (dz) { kit.part(g, kit.cyl(0.06, 0.04, 1.1, 12), C.wood, [X + dx, 0.57, Z + dz]); });
      });
      kit.part(g, kit.rbox(1.7, 0.2, 0.56, 0.04), C.woodD, [X, 1.05, Z]);
      kit.part(g, kit.rbox(0.7, 0.13, 0.03, 0.02), C.woodL, [X, 1.05, Z + 0.285]);
      kit.part(g, kit.ball(0.03, 0.03, 0.03), C.brass, [X, 1.05, Z + 0.31]);
      kit.part(g, kit.rbox(1.96, 0.1, 0.76, 0.05), C.woodL, [X, 1.2, Z]);
      // 桌旗：从桌面垂下来一点
      kit.part(g, kit.rbox(0.5, 0.012, 0.78, 0.004), kit.tex('sRunner'), [X + 0.05, 1.256, Z]);
      kit.part(g, kit.rbox(0.5, 0.2, 0.012, 0.004), kit.tex('sRunner'), [X + 0.05, 1.16, Z + 0.39]);
      // 三本书（书脊一道浅色带）
      [[C.sage, 0.46], [C.peach, 0.52], [C.blue, 0.42]].forEach(function (b, i) {
        var x = X - 0.62 + i * 0.18;
        kit.part(g, kit.rbox(0.16, b[1], 0.34, 0.03), b[0], [x, 1.26 + b[1] / 2, Z - 0.02]);
        kit.part(g, kit.rbox(0.165, 0.04, 0.02, 0.008), C.linen, [x, 1.26 + b[1] * 0.72, Z + 0.155]);
      });
      // 白杯子（里面是奶茶）
      kit.part(g, kit.cyl(0.08, 0.07, 0.17, 20), C.linen, [X - 0.45, 1.345, Z + 0.28]);
      kit.part(g, kit.cyl(0.068, 0.068, 0.01, 20), 0xc89c72, [X - 0.45, 1.425, Z + 0.28]);
      kit.part(g, kit.torus(0.05, 0.014), C.linen, [X - 0.36, 1.35, Z + 0.28]);
      // 小花瓶 + 两枝小花
      kit.part(g, kit.ball(0.09, 0.11, 0.09), C.blueD, [X + 0.3, 1.36, Z + 0.1]);
      kit.part(g, kit.cyl(0.035, 0.045, 0.1, 12), C.blueD, [X + 0.3, 1.49, Z + 0.1]);
      rod(kit, g, [X + 0.3, 1.5, Z + 0.1], [X + 0.24, 1.82, Z + 0.1], 0.01, C.stem);
      rod(kit, g, [X + 0.3, 1.5, Z + 0.1], [X + 0.38, 1.76, Z + 0.12], 0.01, C.stem);
      kit.part(g, kit.ball(0.05, 0.05, 0.05), C.peach, [X + 0.24, 1.84, Z + 0.1]);
      kit.part(g, kit.ball(0.045, 0.045, 0.045), C.linen, [X + 0.38, 1.78, Z + 0.12]);
      return g;
    },

    // ------------------------------------------------------------ 盆栽：条纹陶盆 + 大叶子（组坐标：花盆在 (-2.55, 0, -0.45)）
    plant: function (kit) {
      var g = new kit.T.Group(), PX = -2.55, PZ = -0.45, T = kit.T;
      kit.shadow(g, 0.95, 0.75, [PX, 0.006, PZ], 0.22);
      kit.part(g, kit.cyl(0.3, 0.2, 0.1, 20), C.woodD, [PX, 0.05, PZ]);          // 小木托
      kit.part(g, kit.cyl(0.32, 0.25, 0.6, 28), kit.tex('sPot'), [PX, 0.4, PZ]);
      kit.part(g, kit.torus(0.315, 0.025), C.linen, [PX, 0.7, PZ], [Math.PI / 2, 0, 0]);
      kit.part(g, kit.cyl(0.3, 0.3, 0.02, 24), C.soil, [PX, 0.705, PZ]);
      var leaf = kit.shape('sLeaf', function (s) { leafShape(s, 0.62, 0.22); }, 0.025, 0.012);
      var vein = kit.rbox(0.012, 0.56, 0.03, 0.005);
      [[-1.0, 0.75, 0.05, C.leafD], [-0.55, 0.95, -0.12, C.leaf], [-0.1, 1.05, 0.1, C.leafD], [0.35, 0.95, -0.08, C.leaf],
       [0.85, 0.78, 0.06, C.leafD], [0.15, 0.7, 0.22, C.leaf], [-0.4, 0.65, 0.2, C.leaf]].forEach(function (l, i) {
        var a = l[0], len = l[1], dz = l[2];
        var base = [PX, 0.69, PZ], tip = [PX + Math.sin(a) * len, 0.69 + Math.cos(a) * len, PZ + dz];
        rod(kit, g, base, tip, 0.016, C.stem);
        var holder = new T.Group();
        holder.position.set(tip[0], tip[1], tip[2]);
        holder.rotation.set(dz * 2.2, i * 0.4 - 1.2, -a * 1.1);
        g.add(holder);
        kit.part(holder, leaf, l[3], [0, -0.04, 0]);
        kit.part(holder, vein, 0xd9ead0, [0, 0.27, 0.02]);
      });
      return g;
    },

    // ------------------------------------------------------------ 台灯：木底座 + 黄铜杆 + 带滚边的褶皱灯罩（组坐标：灯在 (2.35, 0, 0)）
    lamp: function (kit) {
      var g = new kit.T.Group(), LX = 2.35;
      kit.shadow(g, 0.8, 0.5, [LX, 0.095, 0.05], 0.18);
      kit.part(g, kit.cyl(0.25, 0.28, 0.08, 28), C.wood, [LX, 0.13, 0]);
      kit.part(g, kit.ball(0.15, 0.13, 0.15), C.linen, [LX, 0.25, 0]);
      kit.part(g, kit.cyl(0.035, 0.035, 0.5, 12), C.brass, [LX, 0.58, 0]);
      kit.part(g, kit.cyl(0.25, 0.42, 0.44, 32), C.peachL, [LX, 0.9, 0]);
      for (var i = 0; i < 16; i++) {                                                    // 灯罩上的竖褶（顺着灯罩的斜面往里收）
        var a = i / 16 * TAU, m = kit.part(g, kit.rbox(0.03, 0.42, 0.02, 0.01), C.peach, [LX + Math.cos(a) * 0.345, 0.9, Math.sin(a) * 0.345]);
        m.rotation.set(0, -a, 0); m.rotateZ(0.37);
      }
      kit.part(g, kit.torus(0.42, 0.022), C.peachD, [LX, 0.68, 0], [Math.PI / 2, 0, 0]);
      kit.part(g, kit.torus(0.25, 0.02), C.peachD, [LX, 1.12, 0], [Math.PI / 2, 0, 0]);
      kit.glow(g, [LX, 0.8, 0.2], 1.4, 0xffcf8a, 0.24);
      return g;
    },

    // ------------------------------------------------------------ 星星挂饰：奶油黄星星 + 挂绳上的小木珠
    star: function (kit) {
      var g = new kit.T.Group();
      kit.part(g, kit.cyl(0.006, 0.006, 0.36, 6), C.dark, [0, 0.47, -0.03]);
      [0.36, 0.48, 0.6].forEach(function (y, i) { kit.part(g, kit.ball(0.03, 0.03, 0.03), [C.woodL, C.peach, C.woodL][i], [0, y, -0.03]); });
      kit.part(g, kit.shape('sStar28', function (s) { star(s, 0.28, 0.14); }, 0.06, 0.04), C.butter, [0, 0, 0]);
      kit.part(g, kit.shape('sStar12', function (s) { star(s, 0.12, 0.06); }, 0.04, 0.02), C.linen, [0, 0, 0.06]);
      return g;
    },

    // ------------------------------------------------------------ 建设：小花园 / 面包小铺 / 奖章墙（世界坐标，随等级重建）
    minis: function (kit, lv) {
      var g = new kit.T.Group();
      if (lv.garden) {
        var GX = 0.5, GZ = -2.62;
        kit.shadow(g, 1.1, 0.8, [GX, 0.006, GZ], 0.2);
        kit.part(g, kit.rbox(0.9, 0.3, 0.5, 0.08), kit.tex('sPot'), [GX, 0.15, GZ]);
        kit.part(g, kit.rbox(0.82, 0.02, 0.42, 0.01), C.soil, [GX, 0.3, GZ]);
        for (var i = 0; i < lv.garden + 1; i++) {
          var fx = GX - 0.3 + (i % 4) * 0.2, fz = GZ + (i > 3 ? 0.1 : -0.05), fy = 0.5 + (i % 2) * 0.12;
          rod(kit, g, [fx, 0.3, fz], [fx, fy, fz], 0.014, C.stem);
          kit.part(g, kit.ball(0.06, 0.025, 0.03), C.leaf, [fx + 0.05, 0.38, fz], [0, 0, -0.5]);
          var col = [C.peach, C.butter, C.linen, C.blue][i % 4];
          for (var p = 0; p < 5; p++) {
            var pa = p * TAU / 5 + i;
            kit.part(g, kit.ball(0.04, 0.04, 0.02), col, [fx + Math.cos(pa) * 0.055, fy + Math.sin(pa) * 0.055, fz]);
          }
          kit.part(g, kit.ball(0.03, 0.03, 0.03), C.gold, [fx, fy, fz + 0.015]);
        }
      }
      if (lv.bakery) {
        var BX = 2.35, BZ = -1.75;
        kit.shadow(g, 1.3, 0.9, [BX, 0.006, BZ + 0.05], 0.2);
        kit.part(g, kit.rbox(0.92, 0.6, 0.62, 0.08), C.cream, [BX, 0.31, BZ]);
        [-0.3, 0, 0.3].forEach(function (dx) { kit.part(g, kit.rbox(0.2, 0.42, 0.02, 0.02), C.linen, [BX + dx, 0.31, BZ + 0.315]); });
        kit.part(g, kit.rbox(1.1, 0.08, 0.78, 0.04), C.woodL, [BX, 0.65, BZ]);
        for (var b = 0; b < Math.min(6, lv.bakery + 1); b++) {
          kit.part(g, kit.ball(0.075, 0.055, 0.1), 0xdcaa72, [2.05 + b * 0.125, 0.74, BZ + 0.1]);
          kit.part(g, kit.rbox(0.012, 0.012, 0.08, 0.005), 0xf1d3a6, [2.05 + b * 0.125, 0.79, BZ + 0.1]);
        }
        if (lv.bakery >= 2) {
          [1.9, 2.8].forEach(function (x) { kit.part(g, kit.cyl(0.03, 0.03, 0.95, 10), C.woodD, [x, 1.13, BZ - 0.25]); });
          for (var k = 0; k < 4; k++) kit.part(g, kit.rbox(0.29, 0.08, 0.84, 0.03), k % 2 ? C.linen : C.sage, [1.915 + k * 0.29, 1.62, BZ - 0.03]);
          for (var e = 0; e < 8; e++) kit.part(g, kit.ball(0.055, 0.055, 0.035), e % 2 ? C.linen : C.sage, [1.83 + e * 0.149, 1.56, BZ + 0.4]);
        }
      }
      if (lv.gallery) {
        var AX = -2.7, AY = 5.65, AZ = -3.15;
        kit.part(g, kit.rbox(1.44, 0.86, 0.08, 0.05), C.wood, [AX, AY, AZ]);
        kit.part(g, kit.rbox(1.28, 0.7, 0.04, 0.03), C.linen, [AX, AY, AZ + 0.04]);
        for (var m = 0; m < Math.min(lv.gallery, 6); m++) {
          var mx = AX - 0.44 + m * 0.22, rc = m % 2 ? C.peach : C.blue;
          kit.part(g, kit.rbox(0.04, 0.15, 0.012, 0.008), rc, [mx - 0.022, AY + 0.1, AZ + 0.07], [0, 0, 0.3]);
          kit.part(g, kit.rbox(0.04, 0.15, 0.012, 0.008), rc, [mx + 0.022, AY + 0.1, AZ + 0.07], [0, 0, -0.3]);
          kit.part(g, kit.cyl(0.07, 0.07, 0.03, 20), C.gold, [mx, AY - 0.05, AZ + 0.08], [Math.PI / 2, 0, 0]);
        }
      }
      return g;
    }
  };
  window.NaiwaFurnitureSimple = NF;
})();
