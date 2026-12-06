/* 奶蛙小窝 · 手绘浴室 NaiwaBathroom 1.0（0.10.136）
 *
 * bath-plus.js 进浴室时调用 NaiwaBathroom.build(THREE)，拿到一整组手绘浴室，代替原来写实风的浴室。
 * 用的是 room.js 的手绘工具箱（NaiwaRoom.kit()）和它预先加载好的贴图；工具箱没准备好时返回 null，
 * bath-plus 会稍等一会儿，还不行就用原来的浴室。
 *
 * 坐标和原来的浴室一样：整组跟着奶蛙的位置走，原点在奶蛙脚下；后墙在 z≈-3.2。
 * 圆浴盆尺寸不变（半径 1.5，水面 y≈0.25），游戏的泡泡照样落进盆里；两只小黄鸭仍由 bath-plus 让它们漂、可以戳。
 */
(function () {
  'use strict';
  if (window.NaiwaBathroom) return;

  var C = {
    white: 0xffffff, cream: 0xfff5e2, wood: 0xeeb070, woodD: 0xd08f55, woodL: 0xf8cf96,
    pink: 0xff9fb6, pinkL: 0xffc4d0, blue: 0x8fd0ee, blueL: 0xc6ebfa, mint: 0x93dcc2, yellow: 0xffd768,
    duck: 0xffd84a, duckL: 0xffe887, beak: 0xff9a3c, dark: 0x4a3a30, tub: 0xf6fbff, water: 0xbfe9f7, gold: 0xffcd4a
  };

  function build(T) {
    var kit = window.NaiwaRoom && window.NaiwaRoom.kit ? window.NaiwaRoom.kit() : null;
    if (!kit) return null;
    var G = new T.Group(), ducks = [], P = kit.part;
    function flat(geo, mat, pos, rx) {
      var m = new T.Mesh(geo, mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (rx) m.rotation.x = rx;
      G.add(m);
      return m;
    }

    // ---------------------------------------------------------------- 墙、墙裙、地砖、踢脚线
    flat(kit.plane(44, 22), kit.paint('bathwall'), [0, 8, -3.24]);
    flat(kit.plane(44, 2.8), kit.paint('bathtile'), [0, 1.4, -3.22]);
    flat(kit.plane(24, 24), kit.paint('bathfloor'), [0, 0, 4], -Math.PI / 2);
    P(G, kit.rbox(24, 0.16, 0.1, 0.04), C.white, [0, 0.08, -3.17]);

    // ---------------------------------------------------------------- 圆圆的舷窗：窗外是小窝同一张风景
    var WX = 2.4, WY = 4.85, WZ = -3.17;
    flat(kit.circle(0.92), kit.paint('view'), [WX, WY, WZ - 0.01]);
    P(G, kit.rbox(0.06, 1.8, 0.05, 0.02), C.white, [WX, WY, WZ + 0.02], null, 0.02);
    P(G, kit.rbox(1.8, 0.06, 0.05, 0.02), C.white, [WX, WY + 0.15, WZ + 0.02], null, 0.02);
    P(G, kit.torus(0.95, 0.13), C.white, [WX, WY, WZ + 0.04]);
    P(G, kit.torus(0.95, 0.04), C.blue, [WX, WY, WZ + 0.15], null, 0);
    for (var b = 0; b < 8; b++) {
      var ba = b * Math.PI / 4 + Math.PI / 8;
      P(G, kit.ball(0.05, 0.05, 0.03), C.gold, [WX + Math.cos(ba) * 0.95, WY + Math.sin(ba) * 0.95, WZ + 0.16], null, 0.012);
    }

    // ---------------------------------------------------------------- 置物架：洗发水、按压瓶、小罐子、卷毛巾
    P(G, kit.rbox(1.7, 0.1, 0.42, 0.04), C.woodL, [-2.4, 4.55, -2.97]);
    P(G, kit.rbox(0.08, 0.24, 0.26, 0.03), C.woodD, [-3.05, 4.4, -3.05]);
    P(G, kit.rbox(0.08, 0.24, 0.26, 0.03), C.woodD, [-1.75, 4.4, -3.05]);
    P(G, kit.rbox(0.26, 0.46, 0.2, 0.09), C.pink, [-3.0, 4.83, -2.95]);
    P(G, kit.rbox(0.2, 0.1, 0.03, 0.02), C.white, [-3.0, 4.86, -2.845], null, 0);
    P(G, kit.cyl(0.06, 0.07, 0.1), C.white, [-3.0, 5.11, -2.95], null, 0.015);
    P(G, kit.cyl(0.12, 0.12, 0.38), C.blue, [-2.6, 4.79, -2.95]);
    P(G, kit.cyl(0.025, 0.025, 0.14), C.white, [-2.6, 5.05, -2.95], null, 0.012);
    P(G, kit.rbox(0.14, 0.04, 0.05, 0.015), C.white, [-2.55, 5.12, -2.95], null, 0.012);
    P(G, kit.cyl(0.15, 0.15, 0.24), C.mint, [-2.2, 4.72, -2.95]);
    P(G, kit.cyl(0.16, 0.16, 0.05), C.woodL, [-2.2, 4.86, -2.95], null, 0.015);
    P(G, kit.ball(0.06, 0.06, 0.06), C.pink, [-2.2, 4.92, -2.95], null, 0.012);
    P(G, kit.cyl(0.13, 0.13, 0.34), C.yellow, [-1.83, 4.73, -2.93], [Math.PI / 2, 0, 0]);

    // ---------------------------------------------------------------- 毛巾架 + 粉色条纹毛巾
    P(G, kit.cyl(0.035, 0.035, 1.5), C.woodD, [-2.4, 3.78, -3.02], [0, 0, Math.PI / 2]);
    P(G, kit.ball(0.07, 0.07, 0.07), C.woodL, [-3.17, 3.78, -3.02], null, 0.015);
    P(G, kit.ball(0.07, 0.07, 0.07), C.woodL, [-1.63, 3.78, -3.02], null, 0.015);
    P(G, kit.rbox(0.8, 1.06, 0.06, 0.04), C.pinkL, [-2.55, 3.24, -2.99]);
    P(G, kit.rbox(0.82, 0.14, 0.1, 0.05), C.pinkL, [-2.55, 3.76, -3.0]);
    [2.88, 3.0].forEach(function (y) { P(G, kit.rbox(0.8, 0.05, 0.065, 0.01), C.white, [-2.55, y, -2.985], null, 0); });

    // ---------------------------------------------------------------- 小凳子 + 叠好的毛巾 + 一只小鸭摆件
    var stool = new T.Group(); stool.position.set(-2.55, 0, -0.9); G.add(stool);
    kit.shadow(stool, 1.5, 1.2, [0, 0.03, 0], 0.26);
    P(stool, kit.cyl(0.52, 0.5, 0.1), C.pink, [0, 0.7, 0]);
    for (var s = 0; s < 3; s++) {
      var la = s * 2.1 + 0.5;
      P(stool, kit.cyl(0.045, 0.045, 0.66), C.woodD, [Math.cos(la) * 0.34, 0.33, Math.sin(la) * 0.34], [Math.sin(la) * 0.12, 0, -Math.cos(la) * 0.12]);
    }
    [C.mint, C.yellow, C.blueL].forEach(function (c, i) {
      P(stool, kit.rbox(0.72 - i * 0.05, 0.13, 0.52 - i * 0.04, 0.06), c, [0, 0.82 + i * 0.14, 0], [0, 0.1 - i * 0.09, 0]);
    });
    duck(kit, stool, [0, 1.19, 0.02], 0.55);

    // ---------------------------------------------------------------- 盆栽：直接用小窝那盆笑脸植物
    if (window.NaiwaFurniture && window.NaiwaFurniture.plant) {
      var plant = window.NaiwaFurniture.plant(kit);
      plant.position.set(2.8 + 2.55, 0, -1.6 + 0.45);   // 植物模型的花盆在组坐标 (-2.55, 0, -0.45)
      G.add(plant);
    }

    // ---------------------------------------------------------------- 浴垫 + 圆浴盆（尺寸和原来一样）
    flat(kit.plane(4.5, 4.0), kit.paint('bathmat', { transparent: true, alphaTest: 0.4 }), [0, 0.012, 0.1], -Math.PI / 2);
    kit.shadow(G, 3.7, 3.5, [0, 0.022, 0.05], 0.3);
    P(G, kit.cyl(1.5, 1.42, 0.3, 48), C.tub, [0, 0.19, 0]);
    P(G, kit.cyl(1.505, 1.48, 0.07, 48), C.pinkL, [0, 0.13, 0], null, 0);
    P(G, kit.torus(1.48, 0.1), C.blue, [0, 0.35, 0], [Math.PI / 2, 0, 0]);
    [0.25, 1.75, 3.35, 4.85].forEach(function (a) { P(G, kit.ball(0.1, 0.08, 0.1), C.gold, [Math.cos(a) * 1.38, 0.05, Math.sin(a) * 1.38], null, 0.02); });
    P(G, kit.cyl(1.39, 1.39, 0.026, 48), C.water, [0, 0.25, 0], null, 0);
    [[-0.55, 0.35, 0.32, 0.08], [0.45, -0.5, 0.24, 0.06], [0.75, 0.55, 0.16, 0.05]].forEach(function (h) {
      P(G, kit.ball(h[2], 0.006, h[3]), C.white, [h[0], 0.266, h[1]], [0, 0.4, 0], 0);
    });
    for (var bb = 0; bb < 7; bb++) {
      var bang = Math.PI * (1.02 + bb * 0.16), br = 0.08 + (bb % 3) * 0.045;
      P(G, kit.ball(br, br * 0.8, br), C.white, [Math.cos(bang) * 1.22, 0.3, Math.sin(bang) * 1.22], null, 0.018);
    }

    // ---------------------------------------------------------------- 两只小黄鸭（bath-plus 负责让它们漂和被戳）
    [[0.82, 1], [-0.98, 0.78]].forEach(function (d, i) {
      var g = new T.Group();
      duck(kit, g, [0, 0, 0], d[1]);
      G.add(g);
      ducks.push({ g: g, a: d[0], hop: 0, ph: i * 2.1, k: d[1] });
    });

    return { group: G, ducks: ducks, bg: '#d8f1f3' };
  }

  // 小黄鸭：身体、头、嘴、尾巴、翅膀、眼睛和腮红
  function duck(kit, g, o, k) {
    var P = kit.part;
    P(g, kit.ball(0.2 * k, 0.16 * k, 0.25 * k), C.duck, [o[0], o[1], o[2]], null, 0.02 * k + 0.006);
    P(g, kit.ball(0.13 * k, 0.13 * k, 0.13 * k), C.duck, [o[0], o[1] + 0.2 * k, o[2] + 0.12 * k], null, 0.02 * k + 0.006);
    P(g, kit.ball(0.06 * k, 0.03 * k, 0.07 * k), C.beak, [o[0], o[1] + 0.18 * k, o[2] + 0.25 * k], null, 0.012);
    P(g, kit.ball(0.07 * k, 0.07 * k, 0.09 * k), C.duck, [o[0], o[1] + 0.08 * k, o[2] - 0.22 * k], null, 0.012);
    P(g, kit.ball(0.04 * k, 0.07 * k, 0.12 * k), C.duckL, [o[0] + 0.18 * k, o[1] + 0.02 * k, o[2] - 0.02 * k], null, 0);
    P(g, kit.ball(0.04 * k, 0.07 * k, 0.12 * k), C.duckL, [o[0] - 0.18 * k, o[1] + 0.02 * k, o[2] - 0.02 * k], null, 0);
    P(g, kit.ball(0.022 * k, 0.026 * k, 0.02 * k), C.dark, [o[0] + 0.06 * k, o[1] + 0.25 * k, o[2] + 0.22 * k], null, 0);
    P(g, kit.ball(0.022 * k, 0.026 * k, 0.02 * k), C.dark, [o[0] - 0.06 * k, o[1] + 0.25 * k, o[2] + 0.22 * k], null, 0);
    P(g, kit.ball(0.03 * k, 0.018 * k, 0.01 * k), C.pink, [o[0] + 0.1 * k, o[1] + 0.19 * k, o[2] + 0.2 * k], null, 0);
    P(g, kit.ball(0.03 * k, 0.018 * k, 0.01 * k), C.pink, [o[0] - 0.1 * k, o[1] + 0.19 * k, o[2] + 0.2 * k], null, 0);
  }

  window.NaiwaBathroom = {
    version: '1.0.0',
    ready: function () { return !!(window.NaiwaRoom && window.NaiwaRoom.kit && window.NaiwaRoom.kit()); },
    build: build
  };
})();
