/* 奶蛙小窝 · 手绘家具 NaiwaFurniture 1.0（0.10.135）
 *
 * 只描述“家具长什么样”。每个函数拿到 room.js 给的工具箱 kit，返回一个 THREE.Group：
 *   - bed / chair / radio / plant / lamp / star：坐标相对游戏原来的那个组（room.js 会把它挂进去）；
 *   - table / minis：世界坐标。
 * 关键尺寸都和游戏原来的家具对齐，奶蛙坐、躺、跳舞的位置不变：
 *   床垫面 y≈0.71，枕头在 z=-1.92；摇椅坐垫面 y=0.78，弧形底在 z=0 处着地；
 *   音响放在桌面上（组原点就是桌面）；桌面 y≈1.27；台灯底座在窗台上；星星挂在窗帘杆下面。
 * 画法：圆润的形状 + 深棕色描边（kit.part 自动加）+ 明快的粉彩色，和手绘界面、手绘房间一致。
 */
(function () {
  'use strict';
  if (window.NaiwaFurniture) return;
  var TAU = Math.PI * 2;

  var C = {
    wood: 0xeeb070, woodD: 0xd08f55, woodL: 0xf8cf96,
    cream: 0xfff5e2, white: 0xfffbf3,
    cloud: 0xc4e6fa, cloudD: 0x9fd0f0,
    mint: 0x93dcc2, mintD: 0x6fc4a6,
    pink: 0xff9fb6, pinkD: 0xf27c98, coral: 0xff9f8a,
    yellow: 0xffd768, teal: 0x6fcac2, blue: 0x8fc8f0,
    leaf: 0x74c473, leafL: 0x9bd987, terra: 0xf3a27c, terraD: 0xe08664,
    dark: 0x4a3a30, gold: 0xffcd4a, red: 0xff7f7f
  };

  function heart(s, r) {
    s.moveTo(0, -r);
    s.bezierCurveTo(r * 1.35, -r * 0.15, r * 0.95, r * 1.05, 0, r * 0.45);
    s.bezierCurveTo(-r * 0.95, r * 1.05, -r * 1.35, -r * 0.15, 0, -r);
  }
  function star(s, r1, r2) {
    for (var i = 0; i < 10; i++) {
      var a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? r2 : r1;
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
  }
  // 一根圆柱从 a 连到 b（用来做花茎、叶柄）
  function rod(kit, g, a, b, r, color, ol) {
    var T = kit.T, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    var m = kit.part(g, kit.cyl(r, r, L, 8), color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], null, ol);
    var q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx / L, dy / L, dz / L));
    m.quaternion.copy(q);
    var hull = g.children[g.children.length - 1];
    if (hull !== m) hull.quaternion.copy(q);
    return m;
  }
  // 小脸：两只眼睛 + 弯弯的嘴（贴在 +z 面上）
  function face(kit, g, x, y, z, s) {
    kit.part(g, kit.ball(0.035 * s, 0.04 * s, 0.025 * s), C.dark, [x - 0.085 * s, y + 0.03 * s, z], null, 0);
    kit.part(g, kit.ball(0.035 * s, 0.04 * s, 0.025 * s), C.dark, [x + 0.085 * s, y + 0.03 * s, z], null, 0);
    kit.part(g, kit.torus(0.05 * s, 0.012 * s, Math.PI), C.dark, [x, y - 0.025 * s, z], [0, 0, Math.PI], 0);
    kit.part(g, kit.ball(0.04 * s, 0.025 * s, 0.015 * s), C.pink, [x - 0.15 * s, y - 0.02 * s, z - 0.005], null, 0);
    kit.part(g, kit.ball(0.04 * s, 0.025 * s, 0.015 * s), C.pink, [x + 0.15 * s, y - 0.02 * s, z - 0.005], null, 0);
  }

  var NF = {
    version: '1.0.0',

    // ------------------------------------------------------------ 云朵软床（组原点在床中心地面）
    bed: function (kit) {
      var g = new kit.T.Group();
      kit.shadow(g, 3.5, 6.0, [0, 0.006, 0], 0.3);
      [-1.18, 1.18].forEach(function (x) { [-2.3, 2.3].forEach(function (z) { kit.part(g, kit.cyl(0.12, 0.1, 0.36), C.woodD, [x, 0.18, z]); }); });
      kit.part(g, kit.rbox(2.78, 0.3, 5.12, 0.1), C.wood, [0, 0.33, 0]);
      kit.part(g, kit.rbox(2.6, 0.3, 4.86, 0.13), C.white, [0, 0.56, 0.05]);
      // 床尾叠好的拼布被子
      kit.part(g, kit.rbox(2.72, 0.16, 1.5, 0.07), kit.tex('quilt'), [0, 0.74, 1.72]);
      kit.part(g, kit.rbox(2.76, 0.1, 0.2, 0.05), C.white, [0, 0.8, 0.98]);
      // 大枕头
      kit.part(g, kit.rbox(1.8, 0.5, 0.92, 0.24), C.white, [0, 0.95, -1.92]);
      kit.part(g, kit.rbox(1.82, 0.06, 0.94, 0.03), C.cloud, [0, 0.83, -1.92], null, 0);
      // 云朵床头板 + 小爱心
      var board = kit.shape('cloudBoard', function (s) {
        s.moveTo(-1.38, 0.2); s.lineTo(1.38, 0.2); s.lineTo(1.38, 0.74);
        s.absarc(0.94, 0.74, 0.44, 0, Math.PI * 0.9, false);
        s.absarc(0, 0.76, 0.46, Math.PI * 0.12, Math.PI * 0.88, false);
        s.absarc(-0.94, 0.74, 0.44, Math.PI * 0.1, Math.PI, false);
        s.lineTo(-1.38, 0.2);
      }, 0.14, 0.04);
      kit.part(g, board, C.cloud, [0, 0, -2.56]);
      kit.part(g, kit.shape('heart16', function (s) { heart(s, 0.16); }, 0.05, 0.025), C.pink, [0, 0.9, -2.46]);
      // 床尾板
      kit.part(g, kit.rbox(2.78, 0.46, 0.16, 0.08), C.wood, [0, 0.56, 2.56]);
      kit.part(g, kit.ball(0.09, 0.09, 0.09), C.woodL, [-1.32, 0.84, 2.56]);
      kit.part(g, kit.ball(0.09, 0.09, 0.09), C.woodL, [1.32, 0.84, 2.56]);
      return g;
    },

    // ------------------------------------------------------------ 薄荷摇椅（组原点在弧形底的着地点；游戏让整个组前后摇）
    chair: function (kit) {
      var g = new kit.T.Group();
      kit.shadow(g, 3.0, 3.5, [0, 0.006, 0.05], 0.28);
      var rockerGeo = kit.shape('rocker', function (s) {
        var z0 = -1.5, z1 = 1.62, n = 24, yb = function (z) { return 0.03 + 0.14 * (z / 1.46) * (z / 1.46); };
        s.moveTo(z0, yb(z0));
        for (var i = 1; i <= n; i++) { var z = z0 + (z1 - z0) * i / n; s.lineTo(z, yb(z)); }
        for (var j = n; j >= 0; j--) { var z2 = z0 + (z1 - z0) * j / n; s.lineTo(z2, yb(z2) + 0.13); }
        s.closePath();
      }, 0.12, 0.025);
      [-1.24, 1.24].forEach(function (x) {
        kit.part(g, rockerGeo, C.wood, [x, 0, 0], [0, -Math.PI / 2, 0]);
        [-0.85, 0.85].forEach(function (z) { kit.part(g, kit.cyl(0.065, 0.065, 0.42), C.mintD, [x, 0.4, z]); });
        kit.part(g, kit.rbox(0.26, 0.12, 2.1, 0.06), C.woodL, [x, 1.14, 0.08]);
        kit.part(g, kit.cyl(0.055, 0.055, 0.5), C.mintD, [x, 0.84, 0.86]);
        kit.part(g, kit.cyl(0.045, 0.045, 0.5), C.mint, [x, 0.84, 0.2]);
      });
      kit.part(g, kit.rbox(2.62, 0.16, 2.12, 0.06), C.mintD, [0, 0.5, -0.2]);
      kit.part(g, kit.rbox(2.36, 0.2, 1.86, 0.1), kit.tex('dots'), [0, 0.68, -0.18]);
      var back = kit.shape('chairBack', function (s) {
        s.moveTo(-1.22, 0); s.lineTo(1.22, 0); s.lineTo(1.22, 1.55);
        s.quadraticCurveTo(1.22, 2.02, 0, 2.06); s.quadraticCurveTo(-1.22, 2.02, -1.22, 1.55); s.closePath();
      }, 0.12, 0.03);
      kit.part(g, back, C.mint, [0, 0.55, -1.27]);
      kit.part(g, kit.rbox(1.9, 1.2, 0.16, 0.09), kit.tex('dots'), [0, 1.42, -1.14]);
      kit.part(g, kit.shape('heart14', function (s) { heart(s, 0.14); }, 0.05, 0.02), C.pink, [0, 2.28, -1.19]);
      return g;
    },

    // ------------------------------------------------------------ 点心音响（组原点在桌面上）
    radio: function (kit) {
      var g = new kit.T.Group();
      kit.part(g, kit.rbox(0.16, 0.06, 0.4, 0.02), C.woodD, [-0.26, 0.03, 0]);
      kit.part(g, kit.rbox(0.16, 0.06, 0.4, 0.02), C.woodD, [0.26, 0.03, 0]);
      kit.part(g, kit.rbox(0.84, 1.0, 0.58, 0.16), C.coral, [0, 0.56, 0]);
      kit.part(g, kit.rbox(0.7, 0.86, 0.06, 0.06), C.cream, [0, 0.56, 0.28], null, 0.02);
      kit.part(g, kit.cyl(0.24, 0.24, 0.04, 28), 0x6f857c, [0, 0.74, 0.31], [Math.PI / 2, 0, 0], 0);
      kit.part(g, kit.torus(0.245, 0.035), C.teal, [0, 0.74, 0.33], null, 0.018);
      for (var r = -2; r <= 2; r++) for (var c = -2; c <= 2; c++) if (r * r + c * c < 6) kit.part(g, kit.ball(0.018, 0.018, 0.01), 0xd8ecd8, [c * 0.07, 0.74 + r * 0.07, 0.335], null, 0);
      kit.part(g, kit.rbox(0.42, 0.13, 0.04, 0.04), C.yellow, [0, 0.37, 0.32], null, 0.018);
      kit.part(g, kit.rbox(0.015, 0.1, 0.02, 0.005), C.red, [0.06, 0.37, 0.345], null, 0);
      [-0.25, 0.25].forEach(function (x) { kit.part(g, kit.cyl(0.065, 0.065, 0.07), C.teal, [x, 0.19, 0.32], [Math.PI / 2, 0, 0], 0.018); });
      kit.part(g, kit.torus(0.27, 0.045, Math.PI), C.woodL, [0, 1.05, 0]);
      rod(kit, g, [0.22, 1.05, -0.12], [0.5, 1.58, -0.18], 0.018, C.dark, 0);
      kit.part(g, kit.ball(0.065, 0.065, 0.065), C.pink, [0.5, 1.6, -0.18], null, 0.018);
      kit.part(g, kit.shape('heart07', function (s) { heart(s, 0.07); }, 0.03, 0.012), C.pink, [-0.24, 0.9, 0.3], null, 0.015);
      return g;
    },

    // ------------------------------------------------------------ 桌子 + 书 + 小杯子（世界坐标）
    table: function (kit) {
      var g = new kit.T.Group(), X = -3.5, Z = -2.9;
      kit.shadow(g, 2.5, 1.2, [X, 0.006, Z + 0.05], 0.26);
      [-0.78, 0.78].forEach(function (dx) {
        [-0.24, 0.24].forEach(function (dz) {
          kit.part(g, kit.cyl(0.075, 0.055, 1.02), C.wood, [X + dx, 0.55, Z + dz]);
          kit.part(g, kit.ball(0.075, 0.06, 0.075), C.woodD, [X + dx, 0.05, Z + dz]);
        });
      });
      kit.part(g, kit.rbox(1.74, 0.22, 0.62, 0.04), C.woodD, [X, 1.03, Z]);
      kit.part(g, kit.rbox(0.8, 0.15, 0.04, 0.03), C.cream, [X, 1.03, Z + 0.32], null, 0.02);
      kit.part(g, kit.ball(0.045, 0.045, 0.03), C.pink, [X, 1.03, Z + 0.35], null, 0.015);
      kit.part(g, kit.rbox(1.98, 0.14, 0.78, 0.05), C.woodL, [X, 1.2, Z]);
      var books = [[C.pink, 0.42], [C.mint, 0.47], [C.yellow, 0.52], [C.blue, 0.57]];
      books.forEach(function (b, i) {
        var h = b[1], x = X - 0.64 + i * 0.18;
        kit.part(g, kit.rbox(0.15, h, 0.34, 0.025), b[0], [x, 1.27 + h / 2, Z - 0.02]);
        kit.part(g, kit.rbox(0.152, 0.05, 0.02, 0.01), C.cream, [x, 1.27 + h * 0.7, Z + 0.155], null, 0);
      });
      // 小杯子放在书前面（右边留给音响）
      kit.part(g, kit.cyl(0.085, 0.075, 0.16), C.cream, [X - 0.45, 1.35, Z + 0.29]);
      kit.part(g, kit.torus(0.05, 0.016), C.cream, [X - 0.35, 1.36, Z + 0.29], null, 0.015);
      kit.part(g, kit.cyl(0.07, 0.07, 0.01), 0xb57a52, [X - 0.45, 1.425, Z + 0.29], null, 0);
      return g;
    },

    // ------------------------------------------------------------ 笑脸盆栽（组坐标：花盆在 (-2.55, 0, -0.45)）
    plant: function (kit) {
      var g = new kit.T.Group(), PX = -2.55, PZ = -0.45;
      kit.shadow(g, 1.0, 0.8, [PX, 0.006, PZ], 0.28);
      kit.part(g, kit.cyl(0.36, 0.33, 0.06), C.terraD, [PX, 0.03, PZ]);
      kit.part(g, kit.cyl(0.33, 0.25, 0.6, 24), C.terra, [PX, 0.38, PZ]);
      kit.part(g, kit.torus(0.33, 0.05), C.terraD, [PX, 0.67, PZ], [Math.PI / 2, 0, 0]);
      kit.part(g, kit.cyl(0.3, 0.3, 0.03), 0x8a5a3a, [PX, 0.68, PZ], null, 0);
      face(kit, g, PX, 0.4, PZ + 0.3, 1.1);
      for (var i = 0; i < 7; i++) {
        var a = -1.15 + i * 0.383, len = 0.5 + (i % 2) * 0.16, back = (i % 2 ? -0.07 : 0.08);
        var base = [PX, 0.68, PZ], tip = [PX + Math.sin(a) * len, 0.9 + Math.cos(a) * len, PZ + back];
        rod(kit, g, base, tip, 0.022, 0x5aa85a, 0);
        kit.part(g, kit.ball(0.2, 0.36, 0.05), i % 2 ? C.leaf : C.leafL, [tip[0] + Math.sin(a) * 0.2, tip[1] + Math.cos(a) * 0.2, tip[2]], [0, 0, -a], 0.022);
      }
      // 中间探出来一朵小花
      rod(kit, g, [PX, 0.68, PZ + 0.1], [PX + 0.05, 2.0, PZ + 0.12], 0.018, 0x5aa85a, 0);
      kit.part(g, kit.ball(0.07, 0.07, 0.07), C.yellow, [PX + 0.05, 2.02, PZ + 0.14], null, 0.015);
      for (var p = 0; p < 5; p++) {
        var pa = p * TAU / 5;
        kit.part(g, kit.ball(0.065, 0.065, 0.03), C.pink, [PX + 0.05 + Math.cos(pa) * 0.1, 2.02 + Math.sin(pa) * 0.1, PZ + 0.12], null, 0.012);
      }
      return g;
    },

    // ------------------------------------------------------------ 蘑菇台灯（组坐标：灯在 (2.35, 0, 0)，组本身放在窗台上）
    lamp: function (kit) {
      var g = new kit.T.Group(), LX = 2.35;
      kit.shadow(g, 0.9, 0.6, [LX, 0.095, 0.05], 0.22);
      kit.part(g, kit.cyl(0.3, 0.32, 0.1), C.cream, [LX, 0.14, 0]);
      kit.part(g, kit.cyl(0.09, 0.11, 0.62), C.cream, [LX, 0.5, 0]);
      kit.part(g, kit.cyl(0.5, 0.5, 0.03, 28), 0xffe7a6, [LX, 0.78, 0], null, 0.02);
      kit.part(g, kit.dome(0.52, 0.75), 0xff8f8f, [LX, 0.78, 0]);
      [[0.2, 0.55], [0.75, 0.45], [1.3, 0.6], [2.1, 0.5], [1.0, 1.05], [1.8, 1.0]].forEach(function (s) {
        var th = s[0], ph = s[1], r = 0.5;
        kit.part(g, kit.ball(0.075, 0.06, 0.075), C.white, [LX + r * Math.sin(ph) * Math.cos(th), 0.78 + r * Math.cos(ph) * 0.75, r * Math.sin(ph) * Math.sin(th)], null, 0);
      });
      kit.glow(g, [LX, 0.9, 0.2], 1.6, 0xffc070, 0.3);
      return g;
    },

    // ------------------------------------------------------------ 小星星挂饰（挂在窗帘杆下面）
    star: function (kit) {
      var g = new kit.T.Group();
      kit.part(g, kit.cyl(0.009, 0.009, 0.16, 6), C.dark, [0, 0.43, -0.03], null, 0);
      kit.part(g, kit.shape('star30', function (s) { star(s, 0.3, 0.15); }, 0.05, 0.05), C.yellow, [0, 0, 0]);
      face(kit, g, 0, 0.0, 0.105, 0.75);
      return g;
    },

    // ------------------------------------------------------------ 建设：小花园 / 面包小铺 / 奖章墙（世界坐标，随等级重建）
    minis: function (kit, lv) {
      var g = new kit.T.Group();
      if (lv.garden) {
        var GX = 0.5, GZ = -2.62;
        kit.shadow(g, 1.2, 0.9, [GX, 0.006, GZ], 0.25);
        kit.part(g, kit.cyl(0.44, 0.36, 0.28, 24), C.terra, [GX, 0.15, GZ]);
        kit.part(g, kit.torus(0.44, 0.045), C.terraD, [GX, 0.29, GZ], [Math.PI / 2, 0, 0]);
        kit.part(g, kit.cyl(0.4, 0.4, 0.02), 0x8a5a3a, [GX, 0.295, GZ], null, 0);
        for (var i = 0; i < lv.garden + 1; i++) {
          var fx = GX + Math.cos(i * 2.4) * 0.27, fz = GZ + Math.sin(i * 2.4) * 0.24, fy = 0.52 + (i % 2) * 0.12;
          rod(kit, g, [fx, 0.29, fz], [fx, fy, fz], 0.018, 0x5aa85a, 0);
          kit.part(g, kit.ball(0.06, 0.03, 0.025), C.leaf, [fx + 0.05, 0.38, fz], [0, 0, -0.5], 0.012);
          kit.part(g, kit.ball(0.05, 0.05, 0.05), C.yellow, [fx, fy, fz + 0.02], null, 0.012);
          for (var p = 0; p < 5; p++) {
            var pa = p * TAU / 5 + i;
            kit.part(g, kit.ball(0.05, 0.05, 0.025), i % 2 ? C.pink : C.white, [fx + Math.cos(pa) * 0.075, fy + Math.sin(pa) * 0.075, fz], null, 0.012);
          }
        }
      }
      if (lv.bakery) {
        var BX = 2.35, BZ = -1.75;
        kit.shadow(g, 1.4, 1.0, [BX, 0.006, BZ + 0.05], 0.25);
        kit.part(g, kit.rbox(0.92, 0.6, 0.62, 0.06), C.cream, [BX, 0.31, BZ]);
        [-0.3, 0, 0.3].forEach(function (dx) { kit.part(g, kit.rbox(0.12, 0.48, 0.02, 0.01), C.pink, [BX + dx, 0.31, BZ + 0.315], null, 0); });
        kit.part(g, kit.rbox(1.12, 0.1, 0.8, 0.04), C.woodL, [BX, 0.66, BZ]);
        for (var b = 0; b < Math.min(6, lv.bakery + 1); b++) {
          kit.part(g, kit.ball(0.07, 0.055, 0.1), 0xdc9552, [2.05 + b * 0.125, 0.76, BZ + 0.1], null, 0.015);
          kit.part(g, kit.rbox(0.012, 0.012, 0.09, 0.005), 0xf6d29a, [2.05 + b * 0.125, 0.81, BZ + 0.1], null, 0);
        }
        if (lv.bakery >= 2) {
          [1.9, 2.8].forEach(function (x) { kit.part(g, kit.cyl(0.035, 0.035, 0.95), C.woodD, [x, 1.13, BZ - 0.25]); });
          for (var k = 0; k < 4; k++) kit.part(g, kit.rbox(0.29, 0.08, 0.84, 0.03), k % 2 ? C.white : C.red, [1.915 + k * 0.29, 1.62, BZ - 0.03], null, 0.02);
          for (var e = 0; e < 8; e++) kit.part(g, kit.ball(0.06, 0.06, 0.04), e % 2 ? C.white : C.red, [1.83 + e * 0.149, 1.56, BZ + 0.4], null, 0.012);
        }
      }
      if (lv.gallery) {
        var AX = -2.7, AY = 5.65, AZ = -3.15;
        kit.part(g, kit.rbox(1.44, 0.88, 0.1, 0.05), C.wood, [AX, AY, AZ]);
        kit.part(g, kit.rbox(1.24, 0.7, 0.04, 0.03), C.cream, [AX, AY, AZ + 0.05], null, 0);
        for (var m = 0; m < Math.min(lv.gallery, 6); m++) {
          var mx = AX - 0.44 + m * 0.22, rc = m % 2 ? C.red : C.blue;
          kit.part(g, kit.rbox(0.05, 0.16, 0.015, 0.008), rc, [mx - 0.025, AY + 0.1, AZ + 0.08], [0, 0, 0.3], 0);
          kit.part(g, kit.rbox(0.05, 0.16, 0.015, 0.008), rc, [mx + 0.025, AY + 0.1, AZ + 0.08], [0, 0, -0.3], 0);
          kit.part(g, kit.cyl(0.075, 0.075, 0.03, 20), C.gold, [mx, AY - 0.04, AZ + 0.1], [Math.PI / 2, 0, 0], 0.015);
        }
      }
      return g;
    }
  };
  window.NaiwaFurniture = NF;
})();
