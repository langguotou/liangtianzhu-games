/* 奶蛙小窝 · 手绘新房间 NaiwaRoom 1.1（0.10.135）
 *
 * 1.0（0.10.134）换了“房间外壳”：墙、地板、窗户和窗外。
 * 1.1（0.10.135）把家具也换成手绘的：软床、摇椅、音响、桌子和书、植物、蘑菇台灯、星星挂饰、
 *     小花园、面包小铺、奖章墙。长什么样在 furniture.js，这里负责找到游戏自己的物件和替换。
 *
 * 做法：游戏每次画小窝时（scene.onBeforeRender），如果游戏自己的房间外壳正显示着，就临时藏起旧外壳和
 * 旧家具的零件、换上手绘版本；画完（onAfterRender）立刻还原。
 * - 床、摇椅、音响、植物、台灯、星星：手绘模型挂在游戏原来的那个组里，所以摆放/收起、位置、摇椅摇晃、
 *   奶蛙坐上去躺上去，全都还是游戏自己控制；
 * - 游戏的点按判定只看“可见”物件，而替换只发生在渲染的一瞬间，所以点哪里、点到什么都和以前一样；
 * - 洗澡间、跑酷、小院等场景不受影响；贴图没加载完或出错时，继续显示旧房间和旧家具。
 *
 * 贴图由 TreeholeDev/ui135/art/make_room_art.py 用 Python 画出，放在 assets/room/tex/。
 */
(function () {
  'use strict';
  if (window.NaiwaRoom) return;

  var TEXV = 'fd53be247cc5';
  var SRC = (document.currentScript && document.currentScript.src) || '';
  // 0.10.148 描边从近黑换成暖棕，背景线稿不再和前景抢
  var INK = 0x5b3f2b;
  var OL = 0.035;                       // 描边粗细（世界单位）
  var WALL_Z = -3.28, LEFT_X = -4.925, RAIL_Y = 1.925;
  var WIN = { x0: 0.4, x1: 3.2, y0: 2.4, y1: 5.0 };
  var WARM = 0xf6e4c4;                  // 画小窝时的雾色/背景色

  // 0.10.152 房间主题：'simple'（简约，默认）/ 'storybook'（原来的手绘绘本房间）。存在独立的本机键里，不动游戏存档。
  // 0.10.154 新增 'cozy'（暖阳小窝：Blender 搭建、光照烘焙进贴图，默认）。键名换成 v2，让之前选过“简约”的也先看到新房间。
  // 0.10.165：用户决定只保留暖阳小窝，去掉另外两个房间的选择。主题固定为 cozy；简约房间只在暖阳小窝模型还没加载好 / 加载失败时临时顶上，
  // 手绘房间的工具箱（浴室、宠物要用）照旧在。以前存过的选择不再读取。
  var THEME_KEY = 'naiwa-room-theme-v2', THEMES = ['cozy'];
  var theme = 'cozy';
  var S = null;                                       // 简约房间（R 是手绘房间；浴室、宠物一直用 R 的工具箱）
  var C = null;                                       // 暖阳小窝（模型没加载好或加载失败时，先用简约房间顶上）
  var GLBV = '261e587ea55e';
  // 0.10.155 昼夜：默认用手机的真实时间。调试：网址加 ?roomtime=21.5（0–24 的小时数）、?aurora=1；或 NaiwaRoom.time(21.5) / NaiwaRoom.aurora(true)，传 null 恢复
  var timeForce = (function () { var m = /[?&]roomtime=([\d.]+)/.exec(location.search); return m ? Math.max(0, Math.min(24, +m[1])) : null; })();
  var auroraForce = /[?&]aurora=1\b/.test(location.search) ? true : null;
  var T = null, scene = null, R = null, broken = false, hooked = null;
  var env = null, win = null, rugMesh = null, findAt = 0;
  var swap = { on: false, winVis: true, bg: null, fog: null, hidden: [], lights: [] };
  var lightList = null, lightScene = null;
  var stats = { swaps: 0, loaded: 0, failed: 0 };
  // 家具替换表：{ key, kind: 'children' | 'meshes' | 'self', target, repl }
  var furn = { list: [], found: {}, sig: '', minis: null, minisFor: null };

  function texBase() {
    try { return new URL('tex/', SRC || new URL('assets/room/room.js', location.href).href).href; } catch (e) { return './assets/room/tex/'; }
  }

  // ---------------------------------------------------------------- 小工具
  var LIGHT = null;
  function shade(geo) {
    // 按法线给顶点上色：朝上、朝前亮一点，侧面和底面暗一点，配合描边像手绘的体积
    if (!LIGHT) LIGHT = new T.Vector3(-0.35, 0.8, 0.5).normalize();
    var n = geo.attributes.normal, c = new Float32Array(n.count * 3), v = new T.Vector3();
    for (var i = 0; i < n.count; i++) {
      v.fromBufferAttribute(n, i);
      var k = 0.74 + 0.26 * Math.max(0, v.dot(LIGHT));
      c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k;
    }
    geo.setAttribute('color', new T.BufferAttribute(c, 3));
    return geo;
  }
  // 0.10.148「安静背景」：房间、家具的颜色统一降一点饱和、往暖纸色提一点，像绘本里退在后面的背景，
  // 奶蛙和界面自然站到前面。只改颜色，不动贴图和形状；uCalm = 0 就是原样。
  var CALM = { value: 1 };
  function calm(m) {
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uCalm = CALM;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCalm;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  { float nwL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));\n    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(nwL), 0.17 * uCalm);\n    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.92, 0.78), 0.1 * uCalm); }');
    };
    m.customProgramCacheKey = function () { return 'naiwa-room-calm-1'; };
    return m;
  }
  function flat(color, extra) {
    var o = { color: color, vertexColors: true };
    for (var k in extra) o[k] = extra[k];
    return calm(new T.MeshBasicMaterial(o));
  }
  function painted(map, extra) {
    var o = { map: map };
    for (var k in extra) o[k] = extra[k];
    return calm(new T.MeshBasicMaterial(o));
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ---------------------------------------------------------------- 家具用的几何工具（交给 furniture.js）
  // 圆角盒子：沿每个轴把 7 条网格线挪进圆角区，再把角上的点推到圆角球面上
  function rboxGeo(w, h, d, r) {
    r = Math.max(0.004, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
    var g = new T.BoxGeometry(w, h, d, 6, 6, 6), p = g.attributes.position, n = g.attributes.normal;
    var half = [w / 2, h / 2, d / 2], v = [0, 0, 0], c = [0, 0, 0];
    for (var i = 0; i < p.count; i++) {
      v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i);
      for (var a = 0; a < 3; a++) {
        var E = half[a], idx = Math.round((v[a] / (2 * E) + 0.5) * 6);
        v[a] = [-E, -E + 0.3 * r, -E + r, 0, E - r, E - 0.3 * r, E][idx];
        c[a] = clamp(v[a], -E + r, E - r);
      }
      var dx = v[0] - c[0], dy = v[1] - c[1], dz = v[2] - c[2], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= L; dy /= L; dz /= L;
      p.setXYZ(i, c[0] + dx * r, c[1] + dy * r, c[2] + dz * r);
      n.setXYZ(i, dx, dy, dz);
    }
    return g;
  }
  // 描边外壳：同位置顶点的法线取平均，再沿法线往外推 t（反面渲染成墨线）
  function inflate(geo, t) {
    var g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, acc = {}, keys = new Array(p.count);
    if (g.attributes.color) g.deleteAttribute('color');
    for (var i = 0; i < p.count; i++) {
      var k = Math.round(p.getX(i) * 2000) + ',' + Math.round(p.getY(i) * 2000) + ',' + Math.round(p.getZ(i) * 2000);
      keys[i] = k;
      var a = acc[k] || (acc[k] = [0, 0, 0]);
      a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i);
    }
    for (var j = 0; j < p.count; j++) {
      var s = acc[keys[j]], L = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]) || 1;
      p.setXYZ(j, p.getX(j) + s[0] / L * t, p.getY(j) + s[1] / L * t, p.getZ(j) + s[2] / L * t);
    }
    return g;
  }

  function makeRoom() {
    var g = new T.Group();
    g.name = 'Naiwa hand-drawn room';
    g.visible = false;
    var room = { group: g, ready: false, failed: false, pending: 0, tex: {}, clouds: [], hands: null, disposables: [] };
    var base = texBase(), loader = new T.TextureLoader();
    function tex(name, repeat) {
      room.pending++;
      var t = loader.load(base + name + '.webp?v=' + TEXV, function () {
        stats.loaded++;
        if (--room.pending === 0 && !room.failed) room.ready = true;
      }, undefined, function () { room.failed = true; stats.failed++; });
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 8;
      if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
      room.tex[name] = t;
      room.disposables.push(t);
      return t;
    }
    var G = {
      box: shade(new T.BoxGeometry(1, 1, 1)),
      cyl: shade(new T.CylinderGeometry(1, 1, 1, 20)),
      ball: shade(new T.SphereGeometry(1, 18, 12))
    };
    var M = { ink: new T.MeshBasicMaterial({ color: INK, side: T.BackSide }) };
    room.disposables.push(G.box, G.cyl, G.ball, M.ink);
    var mats = {};
    function mat(color) {
      if (!mats[color]) { mats[color] = flat(color); room.disposables.push(mats[color]); }
      return mats[color];
    }
    function add(parent, geo, material, pos, scl, rot) {
      var m = new T.Mesh(geo, material);
      m.position.set(pos[0], pos[1], pos[2]);
      if (scl) m.scale.set(scl[0], scl[1], scl[2]);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      parent.add(m);
      return m;
    }
    // 实心小物件 + 反面外扩的墨线（手绘描边）
    function box(parent, pos, size, color, rot) {
      add(parent, G.box, mat(color), pos, size, rot);
      add(parent, G.box, M.ink, pos, [size[0] + OL * 2, size[1] + OL * 2, size[2] + OL * 2], rot);
    }
    function cyl(parent, pos, r, h, color, rot) {
      add(parent, G.cyl, mat(color), pos, [r, h, r], rot);
      add(parent, G.cyl, M.ink, pos, [r + OL, h + OL * 2, r + OL], rot);
    }
    function ball(parent, pos, r, color, sy) {
      add(parent, G.ball, mat(color), pos, [r, r * (sy || 1), r]);
      add(parent, G.ball, M.ink, pos, [r + OL, r * (sy || 1) + OL, r + OL]);
    }
    // 平面：按世界坐标给 UV（贴图 repeat 决定每几单位重复一次）
    function plane(w, h, pos, rotY, uv, material, segX) {
      var geo = new T.PlaneGeometry(w, h, segX || 1, 1);
      var p = geo.attributes.position, u = geo.attributes.uv, cs = Math.cos(rotY || 0), sn = Math.sin(rotY || 0);
      if (uv) for (var i = 0; i < p.count; i++) {
        var lx = p.getX(i), ly = p.getY(i);
        var wx = pos[0] + lx * cs, wy = pos[1] + ly, wz = pos[2] - lx * sn;
        var r = uv(wx, wy, wz);
        u.setXY(i, r[0], r[1]);
      }
      room.disposables.push(geo);
      var m = new T.Mesh(geo, material);
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.y = rotY || 0;
      g.add(m);
      return m;
    }

    // ---------------------------------------------------------------- 贴图
    var tWall = tex('wallpaper', [0.25, 0.25]);
    var tWains = tex('wainscot', [0.25, 1]);
    var tFloor = tex('floor', [0.25, 0.25]);
    var tView = tex('view'), tCloud = tex('cloud'), tCurtain = tex('curtain'), tBunting = tex('bunting');
    var tPortrait = tex('portrait'), tClock = tex('clock'), tSun = tex('sunbeam'), tRug = tex('rug');
    tWains.wrapT = T.ClampToEdgeWrapping;

    // ---------------------------------------------------------------- 地板（木地板）
    var floor = plane(90, 44, [0, -0.004, 18], 0, null, painted(tFloor));
    floor.rotation.x = -Math.PI / 2;
    (function () {
      var p = floor.geometry.attributes.position, u = floor.geometry.attributes.uv;
      for (var i = 0; i < p.count; i++) u.setXY(i, p.getX(i), -p.getY(i) + 18);
    })();

    // ---------------------------------------------------------------- 后墙：上半墙纸（带窗洞），下半护墙板
    var sh = new T.Shape();
    sh.moveTo(-45, RAIL_Y); sh.lineTo(45, RAIL_Y); sh.lineTo(45, 30); sh.lineTo(-45, 30); sh.closePath();
    var hole = new T.Path();
    hole.moveTo(WIN.x0, WIN.y0); hole.lineTo(WIN.x0, WIN.y1); hole.lineTo(WIN.x1, WIN.y1); hole.lineTo(WIN.x1, WIN.y0); hole.closePath();
    sh.holes.push(hole);
    var wallGeo = new T.ShapeGeometry(sh);          // ShapeGeometry 的 UV 就是 (x, y)
    room.disposables.push(wallGeo);
    var wallMat = painted(tWall), wainsMat = painted(tWains);
    var back = new T.Mesh(wallGeo, wallMat);
    back.position.z = WALL_Z;
    g.add(back);
    var wainsUV = function (x, y, z, along) { return [along, (y + 0.2) / 2.125]; };
    plane(90, 2.125, [0, 0.8625, WALL_Z + 0.001], 0, function (x, y) { return wainsUV(x, y, 0, x); }, wainsMat, 1);

    // 左墙（宽屏时看得到）
    var lzC = (WALL_Z + 44) / 2, lzW = 44 - WALL_Z;
    plane(lzW, 30 - RAIL_Y, [LEFT_X, (30 + RAIL_Y) / 2, lzC], Math.PI / 2, function (x, y, z) { return [-z, y]; }, wallMat);
    plane(lzW, 2.125, [LEFT_X + 0.001, 0.8625, lzC], Math.PI / 2, function (x, y, z) { return wainsUV(x, y, z, -z); }, wainsMat);
    box(g, [LEFT_X + 0.07, 15, WALL_Z + 0.07], [0.16, 30.4, 0.16], 0xfff1d8);      // 墙角木条

    // ---------------------------------------------------------------- 窗户
    var FRAME = 0xfff4dc, FRAME2 = 0xf2dcb4;
    var cx = (WIN.x0 + WIN.x1) / 2, cy = (WIN.y0 + WIN.y1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0;
    box(g, [WIN.x0 - 0.07, cy + 0.06, -3.33], [0.24, wh + 0.36, 0.5], FRAME);
    box(g, [WIN.x1 + 0.07, cy + 0.06, -3.33], [0.24, wh + 0.36, 0.5], FRAME);
    box(g, [cx, WIN.y1 + 0.08, -3.33], [ww + 0.62, 0.26, 0.54], FRAME);
    box(g, [cx, WIN.y1 + 0.26, -3.2], [ww + 0.8, 0.1, 0.36], FRAME2);              // 窗楣
    box(g, [cx, cy, -3.45], [0.08, wh, 0.08], FRAME);                              // 竖棂
    box(g, [cx, 3.62, -3.45], [ww, 0.08, 0.08], FRAME);                            // 横棂
    // 窗台（尺寸、位置和原来一样：台灯和纪念品放在上面）
    box(g, [1.8, 2.34, -2.97], [3.15, 0.17, 0.65], FRAME);
    box(g, [1.8, 2.165, -3.16], [2.9, 0.18, 0.24], FRAME2);
    for (var bx of [0.6, 3.0]) box(g, [bx, 2.0, -3.2], [0.12, 0.3, 0.16], FRAME2); // 托架

    // 窗外：一整张手绘风景 + 两朵慢慢飘的云
    var view = plane(8, 6.5, [1.8, 3.6, -6.2], 0, null, painted(tView, { fog: false }));
    view.renderOrder = -1;
    var cloudMat = painted(tCloud, { transparent: true, alphaTest: 0.35, fog: false, depthWrite: false });
    for (var ci = 0; ci < 2; ci++) {
      var cl = plane(1.3 - ci * 0.3, 0.65 - ci * 0.15, [0, 4.6 - ci * 0.42, -6.05 + ci * 0.02], 0, null, cloudMat);
      room.clouds.push({ m: cl, x: ci ? 3.2 : -0.6, speed: ci ? 0.05 : 0.07 });
    }

    // 窗帘杆 + 两片窗帘（右边镜像）
    var ROD = 0xc98a52;
    cyl(g, [1.8, 5.86, -3.0], 0.045, 5.3, ROD, [0, 0, Math.PI / 2]);
    ball(g, [-0.88, 5.86, -3.0], 0.11, 0xf2b860);
    ball(g, [4.48, 5.86, -3.0], 0.11, 0xf2b860);
    for (var rx of [-0.45, 4.05]) box(g, [rx, 5.86, -3.14], [0.08, 0.08, 0.28], ROD);
    var curtainMat = painted(tCurtain, { alphaTest: 0.45, side: T.DoubleSide });
    [[-0.145, 1], [3.745, -1]].forEach(function (c) {
      var m = plane(0.95, 3.3, [c[0], 4.12, -3.05], 0, null, curtainMat, 12);
      var p = m.geometry.attributes.position;
      for (var i = 0; i < p.count; i++) p.setZ(i, 0.035 * Math.sin((p.getX(i) / 0.95 + 0.5) * Math.PI * 5));
      p.needsUpdate = true;
      m.scale.x = c[1];
    });

    // 彩旗
    // 0.10.148 去掉顶部彩旗：它正好压在顶栏和台词后面，图底打架最厉害的就是这一条
    void tBunting;

    // 窗右边：小画 + 小木架（宽屏能看到）
    plane(0.9, 1.1, [4.9, 4.0, -3.255], 0, null, painted(tPortrait, { alphaTest: 0.45 }));
    box(g, [4.95, 2.78, -3.12], [1.3, 0.09, 0.32], 0xe0a868);
    for (var sx of [4.5, 5.4]) box(g, [sx, 2.66, -3.2], [0.07, 0.16, 0.14], 0xc98a52);
    cyl(g, [4.6, 2.93, -3.1], 0.11, 0.2, 0xe88a5c);
    ball(g, [4.6, 3.12, -3.1], 0.11, 0x8cc878, 1.2);
    cyl(g, [5.0, 2.96, -3.1], 0.085, 0.26, 0x9fd4ef);
    ball(g, [5.0, 3.13, -3.1], 0.05, 0xff8aa6);
    box(g, [5.35, 2.88, -3.1], [0.28, 0.1, 0.22], 0xff9f7a);
    box(g, [5.35, 2.98, -3.1], [0.24, 0.09, 0.2], 0x8fc6ec);

    // 左边：挂钟（指针按本机时间走）
    plane(0.84, 0.84, [-4.32, 4.3, -3.255], 0, null, painted(tClock, { alphaTest: 0.45 }));
    var hands = [];
    [[0.17, 0.05], [0.27, 0.035]].forEach(function (h) {
      var pivot = new T.Group();
      pivot.position.set(-4.32, 4.3, -3.235);
      add(pivot, G.box, mat(INK), [0, h[0] / 2, 0], [h[1], h[0], 0.02]);
      g.add(pivot);
      hands.push(pivot);
    });
    room.hands = hands;

    // 地上的窗格阳光（加法混合，很淡）
    (function () {
      var dx = -0.22, dz = 0.85, y = 0.03, pts = [[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1]];
      var pos = new Float32Array(12), uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
      pts.forEach(function (p, i) { pos[i * 3] = p[0] + dx * p[1]; pos[i * 3 + 1] = y; pos[i * 3 + 2] = WALL_Z + dz * p[1]; });
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex([0, 2, 1, 0, 3, 2]);
      room.disposables.push(geo);
      var m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: tSun, color: 0xffd27a, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
      m.renderOrder = 2;
      g.add(m);
      room.sun = m;
    })();

    room.rugTex = tRug;
    tex('quilt'); tex('dots', [1, 1]);
    // 浴室（0.10.136，bathroom.js 用）：墙纸 44×22、墙裙 44×2.8、地砖 24×24 的平面，按 4 / 4 / 2 单位重复
    tex('bathwall', [11, 5.5]); tex('bathtile', [11, 1]).wrapT = T.ClampToEdgeWrapping; tex('bathfloor', [12, 12]); tex('bathmat');
    room.kit = makeKit(room, mat, M);
    return room;
  }

  // ---------------------------------------------------------------- 简约房间（0.10.152）
  // 又好看又简单：纯色奶油墙 + 鼠尾草绿墙裙 + 白色细腰线和踢脚线、燕麦色木地板、白窗框配亚麻窗帘、
  // 窗外一张干净的天空和小山、左边一幅彩虹小画、右边一块小搁板。不描边、不铺花纹、不挂彩旗和钟。
  // 贴图都用画布现画（不需要额外图片），所以建好就能用。尺寸和手绘房间一致：窗台、窗帘杆、墙面位置不变。
  function makeSimpleRoom() {
    var g = new T.Group();
    g.name = 'Naiwa simple room';
    g.visible = false;
    var room = { group: g, ready: true, failed: false, pending: 0, tex: {}, clouds: [], hands: null, disposables: [], simple: true };
    function keep(x) { room.disposables.push(x); return x; }
    function canvasTex(w, h, draw, repeat) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
      if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
      return keep(t);
    }
    var mats = {};
    function mat(color) { return mats[color] || (mats[color] = keep(new T.MeshBasicMaterial({ color: color, vertexColors: true }))); }
    function plain(color, extra) { var o = { color: color }; for (var k in extra) o[k] = extra[k]; return keep(new T.MeshBasicMaterial(o)); }
    function pic(map, extra) { var o = { map: map }; for (var k in extra) o[k] = extra[k]; return keep(new T.MeshBasicMaterial(o)); }
    var G = { box: keep(shade(new T.BoxGeometry(1, 1, 1))), cyl: keep(shade(new T.CylinderGeometry(1, 1, 1, 24))), ball: keep(shade(new T.SphereGeometry(1, 20, 14))) };
    function add(geo, material, pos, scl, rot) {
      var m = new T.Mesh(geo, material);
      m.position.set(pos[0], pos[1], pos[2]);
      if (scl) m.scale.set(scl[0], scl[1], scl[2]);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      g.add(m);
      return m;
    }
    function box(pos, size, color) { return add(G.box, mat(color), pos, size); }
    function plane(w, h, pos, rotY, material, segX) {
      var geo = keep(new T.PlaneGeometry(w, h, segX || 1, 1)), m = new T.Mesh(geo, material);
      m.position.set(pos[0], pos[1], pos[2]); m.rotation.y = rotY || 0; g.add(m);
      return m;
    }
    var P = { wall: 0xf1e3cf, wains: 0xcddbbd, white: 0xfdfaf4, wood: 0xe0bf95, woodL: 0xecd5b3, linen: 0xf3ebde, sage: 0xbcd2ae, peach: 0xf2c7b1, leaf: 0x96c38c };

    // 地板：燕麦色长木条，颜色只有一点点深浅
    var tFloor = canvasTex(512, 512, function (c, w, h) {
      c.fillStyle = '#e0c49c'; c.fillRect(0, 0, w, h);
      var rows = 8, rh = h / rows;
      for (var r = 0; r < rows; r++) {
        var off = (r * 197) % w;
        for (var k = -1; k < 2; k++) {
          var x0 = off + k * w * 0.75, tone = [0, 6, -5, 3, -3, 5][(r + k + 6) % 6];
          c.fillStyle = 'rgb(' + (226 + tone) + ',' + (199 + tone) + ',' + (160 + tone) + ')';
          c.fillRect(x0, r * rh, w * 0.75 - 3, rh - 3);
        }
        c.fillStyle = '#cfae84'; c.fillRect(0, r * rh + rh - 3, w, 3);
      }
    }, [0.25, 0.25]);
    var floor = plane(90, 44, [0, -0.004, 18], 0, pic(tFloor));
    floor.rotation.x = -Math.PI / 2;
    (function () {
      var p = floor.geometry.attributes.position, u = floor.geometry.attributes.uv;
      for (var i = 0; i < p.count; i++) u.setXY(i, p.getX(i), -p.getY(i) + 18);
    })();

    // 后墙：上半纯色（带窗洞），下半墙裙；白色腰线和踢脚线
    var sh = new T.Shape();
    sh.moveTo(-45, RAIL_Y); sh.lineTo(45, RAIL_Y); sh.lineTo(45, 30); sh.lineTo(-45, 30); sh.closePath();
    var hole = new T.Path();
    hole.moveTo(WIN.x0, WIN.y0); hole.lineTo(WIN.x0, WIN.y1); hole.lineTo(WIN.x1, WIN.y1); hole.lineTo(WIN.x1, WIN.y0); hole.closePath();
    sh.holes.push(hole);
    var back = new T.Mesh(keep(new T.ShapeGeometry(sh)), plain(P.wall));
    back.position.z = WALL_Z; g.add(back);
    plane(90, RAIL_Y, [0, RAIL_Y / 2, WALL_Z + 0.001], 0, plain(P.wains));
    box([0, RAIL_Y, WALL_Z + 0.04], [90, 0.07, 0.08], P.white);
    box([0, 0.09, WALL_Z + 0.04], [90, 0.18, 0.08], P.white);
    // 左墙（宽屏时看得到）
    var lzC = (WALL_Z + 44) / 2, lzW = 44 - WALL_Z;
    plane(lzW, 30 - RAIL_Y, [LEFT_X, (30 + RAIL_Y) / 2, lzC], Math.PI / 2, plain(P.wall));
    plane(lzW, RAIL_Y, [LEFT_X + 0.001, RAIL_Y / 2, lzC], Math.PI / 2, plain(P.wains));
    box([LEFT_X + 0.04, RAIL_Y, lzC], [0.08, 0.07, lzW], P.white);
    box([LEFT_X + 0.04, 0.09, lzC], [0.08, 0.18, lzW], P.white);

    // 窗户：白色细窗框 + 窗台（尺寸位置和原来一样，台灯、纪念品放在上面）
    var cx = (WIN.x0 + WIN.x1) / 2, cy = (WIN.y0 + WIN.y1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0;
    box([WIN.x0 - 0.06, cy, -3.3], [0.16, wh + 0.2, 0.42], P.white);
    box([WIN.x1 + 0.06, cy, -3.3], [0.16, wh + 0.2, 0.42], P.white);
    box([cx, WIN.y1 + 0.06, -3.3], [ww + 0.28, 0.16, 0.42], P.white);
    box([cx, cy, -3.45], [0.06, wh, 0.06], P.white);
    box([1.8, 2.34, -2.97], [3.15, 0.17, 0.65], P.white);
    // 窗外：干净的天空、太阳、两层小山和几棵圆树
    var tView = canvasTex(512, 512, function (c, w, h) {
      var sky = c.createLinearGradient(0, 0, 0, h * 0.7);
      sky.addColorStop(0, '#a9d5ec'); sky.addColorStop(1, '#e2f1ee');
      c.fillStyle = sky; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,246,214,.95)'; c.beginPath(); c.arc(w * 0.72, h * 0.26, 34, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,246,214,.35)'; c.beginPath(); c.arc(w * 0.72, h * 0.26, 58, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c9e2b5'; c.beginPath(); c.moveTo(0, h * 0.66); c.quadraticCurveTo(w * 0.3, h * 0.5, w * 0.62, h * 0.64); c.quadraticCurveTo(w * 0.85, h * 0.56, w, h * 0.62); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      c.fillStyle = '#add39a'; c.beginPath(); c.moveTo(0, h * 0.78); c.quadraticCurveTo(w * 0.45, h * 0.64, w, h * 0.76); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      [[0.18, 0.63, 30], [0.27, 0.66, 22], [0.82, 0.62, 26], [0.58, 0.68, 18]].forEach(function (t) {
        c.fillStyle = '#b39478'; c.fillRect(w * t[0] - 3, h * t[1], 6, t[2] * 0.9);
        c.fillStyle = '#8fbf7f'; c.beginPath(); c.arc(w * t[0], h * t[1], t[2], 0, Math.PI * 2); c.fill();
      });
    });
    var view = plane(8, 6.5, [1.8, 3.6, -6.2], 0, pic(tView, { fog: false }));
    view.renderOrder = -1;
    var tCloud = canvasTex(256, 128, function (c) {
      c.fillStyle = '#ffffff';
      [[70, 78, 38], [118, 62, 48], [170, 80, 36], [120, 92, 40]].forEach(function (b) { c.beginPath(); c.arc(b[0], b[1], b[2], 0, Math.PI * 2); c.fill(); });
    });
    var cloudMat = pic(tCloud, { transparent: true, opacity: 0.92, fog: false, depthWrite: false });
    for (var ci = 0; ci < 2; ci++) {
      var cl = plane(1.2 - ci * 0.3, 0.6 - ci * 0.15, [0, 4.55 - ci * 0.4, -6.05 + ci * 0.02], 0, cloudMat);
      room.clouds.push({ m: cl, x: ci ? 3.2 : -0.6, speed: ci ? 0.05 : 0.07 });
    }
    // 细木窗帘杆 + 两片素色亚麻窗帘（星星挂饰挂在杆下面）
    add(G.cyl, mat(P.wood), [1.8, 5.86, -3.0], [0.035, 5.3, 0.035], [0, 0, Math.PI / 2]);
    [-0.88, 4.48].forEach(function (x) { add(G.ball, mat(P.woodL), [x, 5.86, -3.0], [0.08, 0.08, 0.08]); });
    var curtainMat = keep(new T.MeshBasicMaterial({ color: P.linen, side: T.DoubleSide, vertexColors: true }));
    [[-0.15, 1], [3.75, -1]].forEach(function (c) {
      var m = plane(0.9, 3.4, [c[0], 4.1, -3.05], 0, curtainMat, 12), p = m.geometry.attributes.position, col = new Float32Array(p.count * 3);
      for (var i = 0; i < p.count; i++) {
        var s = Math.sin((p.getX(i) / 0.9 + 0.5) * Math.PI * 4);
        p.setZ(i, 0.03 * s);
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0.93 + 0.07 * s;
      }
      m.geometry.setAttribute('color', new T.BufferAttribute(col, 3));
      m.scale.x = c[1];
    });

    // 左边：一幅彩虹小画（浅木框）
    var tArt = canvasTex(256, 256, function (c, w, h) {
      c.fillStyle = '#fbf6ec'; c.fillRect(0, 0, w, h);
      ['#f2b8a2', '#f5d69a', '#bcd6a8', '#a9cde0'].forEach(function (col, i) {
        c.strokeStyle = col; c.lineWidth = 20; c.lineCap = 'round';
        c.beginPath(); c.arc(w / 2, h * 0.7, 92 - i * 22, Math.PI, 0); c.stroke();
      });
    });
    box([-3.55, 3.05, WALL_Z + 0.03], [1.06, 1.06, 0.05], P.wood);
    plane(0.9, 0.9, [-3.55, 3.05, WALL_Z + 0.06], 0, pic(tArt));
    // 右边：一块小搁板，放一个小花瓶和两本书（宽屏能看到）
    box([4.95, 2.78, -3.12], [1.3, 0.07, 0.3], P.woodL);
    add(G.cyl, mat(P.white), [4.62, 2.93, -3.1], [0.1, 0.24, 0.1]);
    add(G.ball, mat(P.leaf), [4.62, 3.13, -3.1], [0.13, 0.15, 0.12]);
    box([5.12, 2.96, -3.1], [0.12, 0.3, 0.22], P.peach);
    box([5.26, 2.94, -3.1], [0.12, 0.26, 0.22], P.sage);

    // 地上的窗格阳光（加法混合，很淡）
    var tSun = canvasTex(64, 64, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,.6)');
      c.fillStyle = gr; c.fillRect(4, 0, w - 8, h);
    });
    (function () {
      var dx = -0.22, dz = 0.85, y = 0.03, pts = [[WIN.x0, WIN.y0], [WIN.x1, WIN.y0], [WIN.x1, WIN.y1], [WIN.x0, WIN.y1]];
      var pos = new Float32Array(12), uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
      pts.forEach(function (p, i) { pos[i * 3] = p[0] + dx * p[1]; pos[i * 3 + 1] = y; pos[i * 3 + 2] = WALL_Z + dz * p[1]; });
      var geo = keep(new T.BufferGeometry());
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex([0, 2, 1, 0, 3, 2]);
      var m = new T.Mesh(geo, keep(new T.MeshBasicMaterial({ map: tSun, color: 0xffe2a8, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, fog: false })));
      m.renderOrder = 2; g.add(m);
    })();

    // 圆地毯：素色 + 一圈细边
    room.rugTex = canvasTex(256, 256, function (c, w, h) {
      c.fillStyle = '#efd2c2'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#e2b9a3'; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h / 2, w * 0.4, 0, Math.PI * 2); c.stroke();
    });
    // 0.10.153 家具用的布料小贴图（格纹被子、针织毯、喇叭网、条纹桌旗、陶盆条纹），都在画布上现画
    fabrics(room, canvasTex);
    var M = { ink: keep(new T.MeshBasicMaterial({ color: INK, side: T.BackSide })) };
    room.kit = makeKit(room, mat, M, { noInk: true });
    room.warm = new T.Color(0xf0e3d0);
    return room;
  }

  // ---------------------------------------------------------------- 暖阳小窝（0.10.154）
  // 用户想要《会说话的汤姆猫》那种看着舒服的房间。做法：房间和家具在 Blender 里搭好、打好光，把光照“烘焙”进贴图
  // （art/make_cozy_room.py → cozy/cozy-room.glb），游戏里原样贴上、不打光：墙角和家具底下自然变暗，窗户照进一块暖光。
  // 模型里的节点：Wall（墙和墙裙）、Trim（窗、窗帘、小画、搁板）、Floor（只有明暗，乘到平铺的木纹上）、
  // Bed / Chair / Table / Radio / Plant / Lamp / Star（坐标相对游戏里各自的组，和原家具对齐）。
  // 窗外风景、云、地毯花样还是画布现画；花园、面包小铺、奖章墙随等级变化，沿用简约款。
  function makeCozyRoom() {
    var g = new T.Group();
    g.name = 'Naiwa cozy room';
    g.visible = false;
    var room = { group: g, ready: false, failed: false, loading: false, tries: 0, tex: {}, clouds: [], hands: null, disposables: [], cozy: true, parts: {}, shadows: {}, charShadow: null, furn: null };
    function keep(x) { room.disposables.push(x); return x; }
    function canvasTex(w, h, draw, repeat) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
      if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
      return keep(t);
    }
    function pic(map, extra) { var o = { map: map, fog: false }; for (var k in extra) o[k] = extra[k]; return keep(new T.MeshBasicMaterial(o)); }
    function plane(w, h, pos, rotY, material) {
      var m = new T.Mesh(keep(new T.PlaneGeometry(w, h)), material);
      m.position.set(pos[0], pos[1], pos[2]); m.rotation.y = rotY || 0; g.add(m);
      return m;
    }
    var WALLC = 0xcfe3d3;                               // 烘焙范围外的墙（很少看得到）用的平均色
    // 蜂蜜色木地板：一条条长木板，深浅略有不同。烘焙范围内的地板再乘上明暗贴图
    var tPlank = canvasTex(512, 512, function (c, w, h) {
      // 深浅差别很小（不然地板会显得花），主要靠细缝分出一条条木板
      var rows = 8, rh = h / rows, tones = [[231, 189, 137], [228, 185, 132], [234, 193, 142], [227, 184, 131], [230, 188, 136], [233, 192, 141]];
      for (var r = 0; r < rows; r++) {
        var off = (r * 211) % w;
        for (var k = -2; k < 3; k++) {
          var t = tones[(r * 2 + k + 8) % 6];
          c.fillStyle = 'rgb(' + t.join(',') + ')';
          c.fillRect(off + k * w * 0.6, r * rh, w * 0.6, rh);
          c.fillStyle = 'rgba(160,112,66,.32)'; c.fillRect(off + k * w * 0.6, r * rh, 2, rh);
        }
        c.fillStyle = 'rgba(160,112,66,.4)'; c.fillRect(0, r * rh, w, 2);
        c.fillStyle = 'rgba(255,236,200,.28)'; c.fillRect(0, r * rh + 2, w, 2);
      }
    }, [0.25, 0.25]);
    var floorFar = plane(90, 44, [0, -0.012, 18], 0, pic(tPlank, { color: 0xf6f2ea }));
    floorFar.rotation.x = -Math.PI / 2;
    (function () {
      var p = floorFar.geometry.attributes.position, u = floorFar.geometry.attributes.uv;
      for (var i = 0; i < p.count; i++) u.setXY(i, p.getX(i), -p.getY(i) + 18);
    })();
    // 烘焙范围外的墙：右边、上边和左墙的远处
    var far = keep(new T.MeshBasicMaterial({ color: WALLC, fog: false }));
    plane(40, 40, [29, 15, WALL_Z], 0, far);                         // 后墙 x > 9
    plane(54, 30, [-18, 25, WALL_Z], 0, far);                        // 后墙 y > 10
    plane(36, 40, [LEFT_X, 15, 26], Math.PI / 2, far);               // 左墙 z > 8
    plane(11.28, 30, [LEFT_X, 25, 2.36], Math.PI / 2, far);          // 左墙 y > 10
    // 窗外（0.10.169 立体窗景盒，取代 0.10.168 的分层平面画）：近处花箱和树枝、中间缓坡栅栏树和风车、远处远山和云，都是真的 3D，
    // 最后面一张天空（着色器：渐变、太阳光晕、层云、月亮、星星、极光、流星）。详见下面 buildDiorama。
    var CW_ = { x0: 0.2, x1: 3.4, y0: 3.1, y1: 6.4 };                 // 暖阳小窝的窗洞（make_cozy_room.py 的 WX0..WY1）
    var VD = { sky: WALL_Z - 32 };     // 小窝镜头的远裁剪面是 60（离镜头），整个窗景盒都放在离墙 32 以内
    var view = new T.Group(); view.name = 'naiwa-window-view'; g.add(view);
    var V = { key: '', built: false, sky: null, clouds: [], flies: [], blades: null };
    var skyU = {
      uC0: { value: new T.Color() }, uC1: { value: new T.Color() }, uC2: { value: new T.Color() }, uC3: { value: new T.Color() }, uC4: { value: new T.Color() },
      uTime: { value: 0 }, uStars: { value: 0 }, uAur: { value: 0 }, uAsp: { value: 1 }, uStreak: { value: 0 },
      uStreakTop: { value: new T.Color() }, uStreakBot: { value: new T.Color() }, uSunCol: { value: new T.Color(0xfff6d8) },
      uSun: { value: new T.Vector4(0.5, 0.7, 0.06, 1) }, uGlow: { value: new T.Vector4(1, 0.8, 0.6, 0) },
      uMoon: { value: new T.Vector4(0.3, 0.8, 0.05, 0) }, uShoot: { value: new T.Vector4(0.8, 0.9, 0, 0) }, uMap: { value: new T.Vector4(1, 0, 1, 0) },
      uRef: { value: new T.Vector3(2.5, 4.9, 21) }
    };
    var skyMat = keep(new T.ShaderMaterial({
      uniforms: skyU, fog: false, depthWrite: false,
      vertexShader: 'varying vec3 vDir;\nvoid main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vDir = wp.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: [
        'precision highp float;',
        'varying vec3 vDir; uniform vec3 uRef;',
        'uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3; uniform vec3 uC4; uniform vec3 uSunCol; uniform vec3 uStreakTop; uniform vec3 uStreakBot;',
        'uniform float uTime; uniform float uStars; uniform float uAur; uniform float uAsp; uniform float uStreak;',
        'uniform vec4 uSun; uniform vec4 uMoon; uniform vec4 uShoot; uniform vec4 uMap; uniform vec4 uGlow;',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        // 一条层云：沿 x 断断续续、上下轻轻起伏；返回 (浓度, 在云里的上下位置 -1..1)
        'vec2 band(vec2 w, float y0, float th, float k){',
        '  float x = w.x + uTime * 0.005 * k;',
        '  float d = (w.y - y0 - 0.012 * sin(x * 8.0 + k * 3.0) - 0.006 * sin(x * 21.0 + k)) / th;',
        '  float seg = smoothstep(0.2, 0.75, 0.5 + 0.5 * sin(x * 3.6 + k * 5.1) + 0.28 * sin(x * 10.0 - k * 2.0));',
        '  return vec2(smoothstep(1.0, 0.15, abs(d)) * seg, d);',
        '}',
        'void main(){',
        // 视线方向 → “窗口坐标”（参考镜头沿这个方向看出去落在窗洞平面上的位置；窗洞左下 (0,0)，右上 (1,1)）
        '  vec3 dir = normalize(vDir); float dz = min(dir.z, -0.05);',
        '  vec3 hit = uRef + dir * ((' + WALL_Z.toFixed(3) + ' - uRef.z) / dz);',
        '  vec2 w = vec2((hit.x - ' + CW_.x0.toFixed(3) + ') / ' + (CW_.x1 - CW_.x0).toFixed(3) + ', (hit.y - ' + CW_.y0.toFixed(3) + ') / ' + (CW_.y1 - CW_.y0).toFixed(3) + ');',
        '  vec2 asp = vec2(uAsp, 1.0);',
        '  vec3 col = mix(uC0, uC1, smoothstep(0.05, 0.3, w.y));',
        '  col = mix(col, uC2, smoothstep(0.26, 0.5, w.y));',
        '  col = mix(col, uC3, smoothstep(0.46, 0.74, w.y));',
        '  col = mix(col, uC4, smoothstep(0.7, 1.1, w.y));',
        // 太阳的大光晕：压扁的一大片，傍晚是橙粉色，铺满半边天
        '  vec2 sd = (w - uSun.xy) * asp; vec2 gq = sd * vec2(0.5, 1.35);',
        '  col += uGlow.rgb * exp(-dot(gq, gq) * 5.0) * uGlow.a;',
        '  if (uAur > 0.01) {',
        '    float wv = sin(w.x * 5.0 + uTime * 0.22) * 0.5 + sin(w.x * 11.0 - uTime * 0.16) * 0.25;',
        '    float y = w.y - 0.52 - 0.07 * wv;',
        '    float bnd = smoothstep(0.0, 0.1, y) * (1.0 - smoothstep(0.12, 0.42, y));',
        '    float rays = 0.55 + 0.45 * sin(w.x * 46.0 + wv * 5.0 + uTime * 0.6);',
        '    vec3 ac = mix(vec3(0.25, 1.0, 0.62), vec3(0.62, 0.42, 1.0), smoothstep(0.05, 0.4, y));',
        '    col += ac * bnd * rays * uAur * 0.75;',
        '    float y2 = w.y - 0.66 - 0.05 * sin(w.x * 7.0 - uTime * 0.18);',
        '    col += vec3(0.3, 0.95, 0.8) * smoothstep(0.0, 0.06, y2) * (1.0 - smoothstep(0.06, 0.26, y2)) * (0.5 + 0.5 * sin(w.x * 30.0 - uTime * 0.4)) * uAur * 0.4;',
        '  }',
        '  if (uStars > 0.01) {',
        '    vec2 gg = w * vec2(40.0 * uAsp, 40.0); vec2 id = floor(gg); vec2 f = fract(gg) - 0.5;',
        '    float h = hash(id);',
        '    vec2 off = (vec2(hash(id + 1.7), hash(id + 5.3)) - 0.5) * 0.6;',
        '    float tw = 0.62 + 0.38 * sin(uTime * (0.8 + h * 2.4) + h * 40.0);',
        '    float s = step(0.84, h) * smoothstep(0.1 + 0.06 * h, 0.0, length(f - off)) * tw;',
        '    col += vec3(1.0, 0.97, 0.88) * s * uStars * smoothstep(0.34, 0.6, w.y);',
        '  }',
        // 层云：傍晚上面粉紫、下面被夕阳照成金色；白天是淡淡的白丝；夜里是暗蓝
        '  if (uStreak > 0.01) {',
        '    vec2 b1 = band(w, 0.47, 0.018, 1.0), b2 = band(w, 0.57, 0.026, 2.0), b3 = band(w, 0.68, 0.016, 3.0), b4 = band(w, 0.8, 0.022, 4.0);',
        '    vec2 bb = b1; if (b2.x > bb.x) bb = b2; if (b3.x > bb.x) bb = b3; if (b4.x > bb.x) bb = b4;',
        '    col = mix(col, mix(uStreakBot, uStreakTop, clamp(bb.y * 0.6 + 0.5, 0.0, 1.0)), bb.x * uStreak);',
        '  }',
        '  if (uShoot.w > 0.01) {',
        '    vec2 dir = normalize(vec2(-0.8, -0.45)); vec2 head = uShoot.xy + dir * uShoot.z * 0.55;',
        '    vec2 rel = (w - head) * asp; float along = dot(rel, -dir); float across = length(rel + dir * along);',
        '    col += vec3(1.0, 0.98, 0.9) * smoothstep(0.012, 0.0, across) * smoothstep(0.2, 0.0, along) * step(0.0, along) * uShoot.w;',
        '  }',
        '  float ds = length(sd);',
        '  col += uSunCol * 0.35 * smoothstep(uSun.z * 3.2, 0.0, ds) * uSun.w;',
        '  col = mix(col, uSunCol, smoothstep(uSun.z, uSun.z * 0.86, ds) * uSun.w);',
        '  float dm = length((w - uMoon.xy) * asp);',
        '  float cut = length((w - uMoon.xy - vec2(0.024, 0.014)) * asp);',
        '  float moon = smoothstep(uMoon.z, uMoon.z * 0.88, dm) * smoothstep(uMoon.z * 0.82, uMoon.z * 0.96, cut);',
        '  col += vec3(1.0, 0.96, 0.82) * (moon + 0.16 * smoothstep(uMoon.z * 3.4, 0.0, dm)) * uMoon.w;',
        '  gl_FragColor = vec4(col, 1.0);',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n')
    }));
    // ================================================================ 0.10.169 立体窗景盒
    // 窗外是一个真正的小 3D 景：紧贴窗外的木花箱和探进左上角的树枝（近）、暖黄绿的缓坡、一段木栅栏、几棵树、
    // 坡后露出一角的小屋顶和慢慢转的风车（中）、两道低饱和远山和蓬松的云（远），最后面是天空。
    // 都是几何体拼的，颜色按“上亮下暗、朝光亮”预先算进每个顶点；一个小着色器负责：乘时间色调、按离窗远近融进空气（远淡近浓）、
    // 树叶和花随风轻轻晃。镜头一动（推门出去时）前后自然错开。整套只建一次，镜头动不会重画（0.10.168 每次重画三张大画布，会卡）。
    var DIO = { L: new T.Vector3(0.42, 0.82, 0.4).normalize() };
    var dioU = { uTime: { value: 0 }, uTint: { value: new T.Color(1, 1, 1) }, uHaze: { value: new T.Color(0xe8efe6) }, uHazeK: { value: 0.56 } };
    var dioMat = keep(new T.ShaderMaterial({
      uniforms: dioU, fog: false, side: T.DoubleSide,
      vertexShader: [
        'attribute vec3 aCol; attribute float aSway;',
        'uniform float uTime; uniform float uHazeK;',
        'varying vec3 vCol; varying float vH;',
        'void main(){',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  if (aSway > 0.0) {',
        '    float ph = uTime * 1.4 + wp.x * 1.7 + wp.y * 1.1;',
        '    wp.x += (sin(ph) + 0.4 * sin(ph * 2.3 + 1.7)) * 0.028 * aSway;',
        '    wp.y += sin(ph * 1.3 + 0.6) * 0.014 * aSway;',
        '    wp.z += cos(ph * 0.9) * 0.018 * aSway;',
        '  }',
        '  float d = max(0.0, ' + WALL_Z.toFixed(3) + ' - wp.z);',
        '  vH = uHazeK * (1.0 - exp(-d / 22.0));',
        '  vCol = aCol;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'].join('\n'),
      fragmentShader: [
        'uniform vec3 uTint; uniform vec3 uHaze;',
        'varying vec3 vCol; varying float vH;',
        'void main(){',
        '  vec3 c = mix(vCol * uTint, uHaze, vH);',
        '  gl_FragColor = vec4(c, 1.0);',
        '  #include <colorspace_fragment>',
        '}'].join('\n')
    }));
    // 把一个个小几何体合成一大块：每个顶点带上算好的颜色和“随风晃多少”
    var _v = new T.Vector3(), _n = new T.Vector3(), _c = new T.Color();
    function Dio() { this.p = []; this.c = []; this.s = []; }
    Dio.prototype.add = function (geo, at, rot, scl, color, o) {
      o = o || {};
      var gg = geo.index ? geo.toNonIndexed() : geo;
      var m = new T.Matrix4().compose(new T.Vector3(at[0], at[1], at[2]), new T.Quaternion().setFromEuler(new T.Euler(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0)),
        new T.Vector3(scl ? scl[0] : 1, scl ? scl[1] : 1, scl ? scl[2] : 1));
      gg.applyMatrix4(m);
      if (!gg.attributes.normal || o.flat) gg.computeVertexNormals();
      var P = gg.attributes.position, N = gg.attributes.normal, base = new T.Color(color);
      for (var i = 0; i < P.count; i++) {
        _v.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i).normalize();
        var s = 0.66 + 0.34 * Math.max(0, _n.dot(DIO.L)) + 0.05 * _n.y;
        if (o.ao) s *= 0.72 + 0.28 * clamp((_v.y - o.ao[0]) / o.ao[1], 0, 1);
        _c.copy(base);
        if (o.paint) o.paint(_c, _v, _n);
        _c.multiplyScalar(s);
        this.p.push(_v.x, _v.y, _v.z); this.c.push(_c.r, _c.g, _c.b);
        this.s.push(o.sway ? o.sway * (o.tip ? clamp(o.tip(_v), 0, 1) : 1) : 0);
      }
      if (gg !== geo) gg.dispose();
      geo.dispose();
      return this;
    };
    Dio.prototype.mesh = function (order) {
      var bg = keep(new T.BufferGeometry());
      bg.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
      bg.setAttribute('aCol', new T.Float32BufferAttribute(this.c, 3));
      bg.setAttribute('aSway', new T.Float32BufferAttribute(this.s, 1));
      bg.computeBoundingSphere();
      var m = new T.Mesh(bg, dioMat); m.renderOrder = order || 0; m.frustumCulled = false;
      return m;
    };
    function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
    function ico(r, det) { return new T.IcosahedronGeometry(r, det == null ? 1 : det); }
    // 窗外的地：离墙越远越高（缓坡往远处抬），左右两个圆坡（左边放风车，右边坡后藏一个小屋顶）
    function hillY(x, z) {
      var d = Math.max(0, WALL_Z - z);
      var y = 1.3 + 3.1 * (1 - Math.exp(-d / 7));
      y += (0.3 * Math.sin(x * 0.42 + 0.6) + 0.2 * Math.sin(x * 0.19 - d * 0.21 + 1.3)) * sm(3, 10, d);
      y += 0.9 * Math.exp(-(Math.pow((x + 1.2) / 3.0, 2) + Math.pow((d - 16) / 4.5, 2)));
      y += 0.75 * Math.exp(-(Math.pow((x - 4.6) / 2.8, 2) + Math.pow((d - 14) / 4, 2)));
      y += 0.8 * Math.exp(-(Math.pow((x + 7.5) / 3.5, 2) + Math.pow((d - 15) / 5, 2)));
      y += 0.5 * Math.exp(-Math.pow((d - 11) / 2.0, 2)) * (0.75 + 0.25 * Math.sin(x * 0.55 + 0.4));
      return y;
    }
    function zAt(d) { return WALL_Z - d; }
    function leafPaint(a, b) { var ca = new T.Color(a), cb = new T.Color(b); return function (c, v) { c.copy(ca).lerp(cb, 0.5 + 0.5 * Math.sin(v.x * 9.1 + v.y * 7.3 + v.z * 5.7)); }; }
    // 一棵树：几团大小不一的叶子挤在一起（不是一个圆球），下面一截树干
    function tree(D, x, d, s, greens, poplar) {
      var z = zAt(d), y = hillY(x, z) - 0.05;
      D.add(new T.CylinderGeometry(0.06 * s, 0.09 * s, 0.7 * s, 6), [x, y + 0.35 * s, z], null, null, 0x9a7656);
      var paint = leafPaint(greens[0], greens[1]), r = rnd(Math.round(x * 97 + d * 31) + 7);
      var blobs = poplar ? [[0, 1.0, 0, 0.34, 2.0], [0.05, 1.55, 0.02, 0.27, 1.8], [-0.04, 0.72, 0.06, 0.28, 1.2]]
        : [[0, 0.98, 0, 0.44, 0.92], [-0.32, 0.8, 0.08, 0.32, 0.9], [0.34, 0.82, -0.04, 0.34, 0.9], [0.06, 1.28, -0.02, 0.32, 0.92], [0.2, 0.66, 0.24, 0.24, 0.85], [-0.18, 1.12, 0.18, 0.24, 0.9]];
      blobs.forEach(function (b) {
        var k = 0.9 + r() * 0.2;
        D.add(ico(b[3] * s * k, 1), [x + b[0] * s, y + b[1] * s, z + b[2] * s], [r() * 3, r() * 3, 0], [1, b[4], 1], greens[0], { paint: paint, ao: [y + 0.4 * s, 1.2 * s], sway: 0.25 });
      });
    }
    function buildDiorama() {
      var D = new Dio(), R = rnd(169);
      // ---- 地：缓坡，颜色是一片片暖黄绿和清新绿的色斑（不撒细草）
      var grid = new T.PlaneGeometry(36, 26, 60, 40); grid.rotateX(-Math.PI / 2);
      var gp = grid.attributes.position;
      for (var i = 0; i < gp.count; i++) {
        var gx = gp.getX(i) - 3, gd = 1.2 + (13 - gp.getZ(i)), gz = zAt(gd);
        gp.setXYZ(i, gx, hillY(gx, gz), gz);
      }
      grid.computeVertexNormals();
      var gA = new T.Color(0xb7cf77), gB = new T.Color(0xa2c46b), gC = new T.Color(0xc9d585);
      D.add(grid, [0, 0, 0], null, null, 0xb7cf77, { paint: function (c, v) {
        var n1 = Math.sin(v.x * 0.55 + v.z * 0.31) + Math.sin(v.x * 0.23 - v.z * 0.47 + 2.0) * 0.8;
        c.copy(gA).lerp(gB, clamp(0.5 + 0.35 * n1, 0, 1)).lerp(gC, clamp(Math.sin(v.x * 0.9 + v.z * 0.7) * 0.6 - 0.15, 0, 1) * 0.6);
      } });
      // ---- 两道远山：低饱和的灰蓝、灰绿剪影，山脊柔和
      function ridge(d, base, amp, ph, color, top) {
        var pts = [], x;
        for (x = -30; x <= 24; x += 0.8) pts.push(new T.Vector2(x, base + amp * (0.55 * Math.sin(x * 0.21 + ph) + 0.3 * Math.sin(x * 0.47 + ph * 1.7) + 0.15 * Math.sin(x * 1.03 + ph * 0.6))));
        pts.push(new T.Vector2(24, -2), new T.Vector2(-30, -2));
        var sg = new T.ShapeGeometry(new T.Shape(pts), 1), ct = new T.Color(top), cb = new T.Color(color);
        D.add(sg, [0, 0, zAt(d)], null, null, color, { flat: true, paint: function (c, v) { c.copy(cb).lerp(ct, clamp((v.y - base + amp * 0.6) / (amp * 1.6), 0, 1)); } });
      }
      ridge(28.5, 5.6, 0.7, 1.0, 0xb0c2cd, 0xd3dfe4);
      ridge(23, 5.0, 0.5, 2.6, 0xa9c49d, 0xc9dab5);
      // ---- 树：大小不一，近处的绿浓一点，远处的被空气冲淡
      var G1 = [0x7ea75a, 0x94bb68], G2 = [0x86ad60, 0xa2c372], G3 = [0x8db36a, 0xa9c77c];
      [[-1.8, 9.2, 1.0, G1], [4.2, 8.6, 1.1, G1], [5.0, 15, 0.8, G2], [0.4, 19.5, 0.62, G3], [2.4, 20.5, 0.55, G3], [-0.9, 20.8, 0.5, G3], [3.4, 13.4, 0.7, G2],
       [-4.6, 10.5, 1.15, G1], [-7.2, 13, 1.0, G2], [-9.8, 11, 1.2, G1], [-6, 19, 0.75, G3], [-3.4, 17.5, 0.7, G3], [7.2, 12, 0.95, G2], [-11.5, 15.5, 0.9, G2]].forEach(function (t) { tree(D, t[0], t[1], t[2], t[3]); });
      // 0.10.181：离窗近的两棵大树（右边一棵高的、左后一棵）。镜头低（小窝页衣帽间）时往上看，窗里也有树冠挡在天前面，
      // 镜头一动近处的树比远山移得多，是真实的视差，不是把景往上抬
      tree(D, 3.9, 3.6, 1.9, G1); tree(D, -0.7, 5.4, 1.5, G1);
      // 栅栏根和坡上的几丛矮灌木
      [[-0.6, 5.6, 0.2], [2.3, 5.4, 0.18], [4.4, 5.9, 0.22], [-2.4, 6.2, 0.2], [1.2, 6.4, 0.15]].forEach(function (b, k) {
        var z = zAt(b[1]), y = hillY(b[0], z), p = leafPaint(0x8ab565, 0xa0c474);
        for (var q = 0; q < 3; q++) D.add(ico(b[2] * (0.8 + q * 0.15), 1), [b[0] + (q - 1) * b[2] * 0.9, y + b[2] * 0.5, z + (q % 2) * 0.1], null, [1, 0.75, 1], 0x8ab565, { paint: p, ao: [y, b[2] * 1.4], sway: 0.2 });
      });
      // 栅栏后的草地上零星几丛草和小白花、小黄花（离墙 7.5–11.5；窗台挡住了离墙 5 以内的地）
      (function () {
        var r3 = rnd(1169), tuft = leafPaint(0x96bd68, 0xacc97a), fc = [0xffffff, 0xfff3c4, 0xf6d57a];
        [[-1.6, 8.2], [0.9, 7.7], [2.9, 9.4], [-0.2, 10.4], [4.1, 8.0], [1.7, 11.2], [-2.8, 10.0], [-3.9, 7.9]].forEach(function (p, k) {
          var z = zAt(p[1]), y = hillY(p[0], z), s = 0.2 + r3() * 0.1;
          for (var q = 0; q < 3; q++) D.add(ico(s * (0.75 + q * 0.12), 1), [p[0] + (q - 1) * s * 0.85, y + s * 0.35, z + (q % 2) * 0.06], null, [1, 0.55, 1], 0x96bd68, { paint: tuft, ao: [y, s], sway: 0.15 });
          for (var f = 0; f < 3 + (k % 3); f++) D.add(ico(0.05 + r3() * 0.02, 0), [p[0] + (r3() - 0.5) * s * 3, y + s * 0.65 + r3() * 0.05, z + (r3() - 0.5) * 0.2], null, null, fc[(k + f) % 3], { flat: true });
        });
      })();
      // ---- 一段木栅栏：顺着坡，稍微斜着跑
      var posts = [];
      for (var fx = -2.9; fx <= 4.9; fx += 0.6) { var fd = 6.8 + 0.12 * fx + 0.18 * Math.sin(fx * 0.8), fz = zAt(fd); posts.push([fx, hillY(fx, fz), fz]); }
      posts.forEach(function (p, k) {
        D.add(new T.BoxGeometry(0.075, 0.56, 0.075), [p[0], p[1] + 0.25, p[2]], [0, 0, (R() - 0.5) * 0.08], null, 0xcaa27c, { ao: [p[1], 0.5] });
        D.add(new T.ConeGeometry(0.055, 0.07, 4), [p[0], p[1] + 0.565, p[2]], [0, Math.PI / 4, 0], null, 0xcaa27c);
        if (k) {
          var a = posts[k - 1], len = Math.hypot(p[0] - a[0], p[2] - a[2]), ang = -Math.atan2(p[2] - a[2], p[0] - a[0]), tilt = Math.atan2(p[1] - a[1], len);
          [0.17, 0.38].forEach(function (h) { D.add(new T.BoxGeometry(len + 0.06, 0.05, 0.035), [(p[0] + a[0]) / 2, (p[1] + a[1]) / 2 + h, (p[2] + a[2]) / 2], [0, ang, tilt], null, 0xd9b68f); });
        }
      });
      // ---- 右边坡后露出一角的小屋顶（小院那边的屋子），只露屋顶和烟囱
      (function () {
        var x = 3.1, z = zAt(18.8), y = hillY(x, z) - 0.3, yaw = 0.55, cy = Math.cos(yaw), sy = Math.sin(yaw);
        function at(dx, dy, dz) { return [x + dx * cy + dz * sy, y + dy, z - dx * sy + dz * cy]; }
        D.add(new T.BoxGeometry(1.7, 0.95, 1.3), at(0, 0.3, 0), [0, yaw, 0], null, 0xf3e6cf, { ao: [y, 0.9] });
        var rs = new T.Shape(); rs.moveTo(-0.92, 0); rs.lineTo(0.92, 0); rs.lineTo(0, 0.78); rs.lineTo(-0.92, 0);
        var rg = new T.ExtrudeGeometry(rs, { depth: 2.05, bevelEnabled: false }); rg.translate(0, 0, -1.025); rg.rotateY(Math.PI / 2);
        D.add(rg, at(0, 0.76, 0), [0, yaw, 0], null, 0xd6a08a, { flat: true });
        D.add(new T.CylinderGeometry(0.13, 0.13, 0.04, 14).rotateZ(Math.PI / 2), at(-1.03, 0.98, 0), [0, yaw, 0], null, 0xf6dc9c);
        D.add(new T.CylinderGeometry(0.13, 0.13, 0.04, 14).rotateX(Math.PI / 2), at(-0.3, 0.42, 0.66), [0, yaw, 0], null, 0xf6dc9c);
        D.add(new T.BoxGeometry(0.2, 0.5, 0.2), at(0.5, 1.25, -0.1), [0, yaw, 0], null, 0xb98670);
      })();
      // ---- 左坡上的风车：塔身奶油色、屋顶暖棕，叶片单独一块（慢慢转）
      var wx = -0.35, wz = zAt(19.5), wy = hillY(wx, wz) - 0.05, ws = 0.72;
      D.add(new T.CylinderGeometry(0.27 * ws, 0.42 * ws, 1.55 * ws, 12), [wx, wy + 0.77 * ws, wz], null, null, 0xf2e6d2, { ao: [wy, 1.2 * ws] });
      D.add(new T.ConeGeometry(0.38 * ws, 0.46 * ws, 12), [wx, wy + 1.78 * ws, wz], null, null, 0xc88d6a);
      D.add(new T.BoxGeometry(0.16 * ws, 0.3 * ws, 0.05), [wx, wy + 0.15 * ws, wz + 0.37 * ws], null, null, 0x9d7a5e);
      var hub = [wx, wy + 1.5 * ws, wz + 0.36 * ws];
      // ---- 云：一团团挤在一起，底部略灰蓝、顶上亮；每朵单独一块，好慢慢飘
      function cloudMesh(seed, sc) {
        var C2 = new Dio(), r = rnd(seed), top = new T.Color(0xffffff), bot = new T.Color(0xdfe7ee);
        [[0, 0, 0, 1], [0.95, -0.12, 0, 0.74], [-0.9, -0.14, 0.1, 0.7], [0.38, 0.42, -0.1, 0.72], [-0.32, 0.36, 0.05, 0.62], [1.6, -0.26, 0, 0.46], [-1.55, -0.3, 0, 0.42]].forEach(function (b) {
          var k = 0.9 + r() * 0.2;
          C2.add(ico(b[3] * sc * k, 2), [b[0] * sc, b[1] * sc * 0.8, b[2] * sc], [r() * 3, r() * 3, 0], [1, 0.62, 0.7], 0xffffff, { paint: function (c, v) { c.copy(bot).lerp(top, clamp((v.y / sc + 0.3) / 0.6, 0, 1)).multiplyScalar(1.14); } });
        });
        return C2.mesh(-4);
      }
      [[-6.5, 26, 7.1, 0.75, 0.12, 11], [3.6, 27, 7.55, 0.62, 0.09, 23], [-1.0, 28, 6.95, 0.5, 0.07, 37], [-13, 25, 7.3, 0.7, 0.1, 51]].forEach(function (q) {
        var cm = cloudMesh(q[5], q[3]); cm.position.set(q[0], q[2], zAt(q[1])); view.add(cm);
        V.clouds.push({ m: cm, v: q[4], x0: -20, x1: 10 });
      });
      // ---- 风车叶片
      var B = new Dio();
      for (var bl = 0; bl < 4; bl++) {
        var a2 = bl * Math.PI / 2, ca = Math.cos(a2), sa = Math.sin(a2);
        B.add(new T.BoxGeometry(0.06, 1.0, 0.04), [-sa * 0.5, ca * 0.5, 0], [0, 0, a2], null, 0xb08868);
        B.add(new T.BoxGeometry(0.24, 0.72, 0.02), [-sa * 0.6 + ca * 0.13, ca * 0.6 + sa * 0.13, 0.02], [0, 0, a2], null, 0xfbf3e4);
      }
      B.add(new T.CylinderGeometry(0.07, 0.07, 0.12, 10), [0, 0, 0.03], [Math.PI / 2, 0, 0], null, 0x9c7a5c);
      V.blades = B.mesh(0); V.blades.position.set(hub[0], hub[1], hub[2]); V.blades.scale.setScalar(ws); view.add(V.blades);
      // ---- 紧贴窗外：木花箱，里面小雏菊和一丛丛叶子
      var N2 = new Dio(), bx = 1.8, bz = WALL_Z - 0.4, top = 3.16, r2 = rnd(77);
      N2.add(new T.BoxGeometry(3.3, 0.36, 0.5), [bx, top - 0.18, bz], null, null, 0xb98a5f, { paint: function (c, v) { if (Math.abs(((v.y - top) * 22) % 1) < 0.12) c.multiplyScalar(0.86); } });
      N2.add(new T.BoxGeometry(3.38, 0.05, 0.56), [bx, top + 0.005, bz], null, null, 0xc99a6c);
      N2.add(new T.BoxGeometry(3.18, 0.03, 0.4), [bx, top + 0.02, bz], null, null, 0x7d5d42);
      var lp = leafPaint(0x76a75a, 0x93c06c);
      for (var lf = 0; lf < 22; lf++) {
        var lx = 0.3 + lf * 0.142 + (r2() - 0.5) * 0.08, lz = bz + (r2() - 0.5) * 0.3, lr = 0.07 + r2() * 0.05;
        N2.add(ico(lr, 0), [lx, top + 0.05 + lr * 0.5, lz], [r2() * 3, r2() * 3, 0], [1.2, 0.7, 1], 0x80b060, { paint: lp, sway: 0.35, tip: function (v) { return (v.y - top) / 0.15; } });
      }
      // 垂下来的藤：几串小叶子从花箱前沿垂出来（往窗下垂，能看到开头那一截弯）
      [0.45, 1.35, 2.25, 3.1].forEach(function (vx, k) {
        for (var q = 0; q < 6; q++) {
          var tq = q / 5;
          N2.add(ico(0.045, 0), [vx + Math.sin(tq * 3 + k) * 0.08, top + 0.06 - tq * tq * 0.5, bz + 0.24 + tq * 0.12], [r2() * 3, r2() * 3, 0], [1.3, 0.5, 1], 0x86b764, { paint: lp, sway: 0.6 + tq });
        }
      });
      // 小雏菊：白花瓣、黄花心，花盘朝外偏上（从屋里看是侧前方），高高低低
      for (var fl = 0; fl < 14; fl++) {
        var fx2 = 0.38 + fl * 0.205 + (r2() - 0.5) * 0.1, fz2 = bz + (r2() - 0.5) * 0.26, fh = 0.17 + r2() * 0.17, hy = top + 0.03 + fh;
        var tipFn = function (v) { return (v.y - top) / 0.35; };
        N2.add(new T.CylinderGeometry(0.009, 0.012, fh, 5), [fx2, top + 0.03 + fh / 2, fz2], null, null, 0x6c9a4e, { sway: 0.6, tip: tipFn });
        var yaw = (r2() - 0.5) * 0.9, tiltX = 0.55 + r2() * 0.4, sc = 0.85 + r2() * 0.35;
        var q4 = new T.Quaternion().setFromEuler(new T.Euler(tiltX, yaw, 0)), off = new T.Vector3();
        for (var pt = 0; pt < 9; pt++) {
          var pa = pt / 9 * Math.PI * 2;
          off.set(Math.cos(pa) * 0.05 * sc, 0, Math.sin(pa) * 0.05 * sc).applyQuaternion(q4);
          var pe = new T.Euler().setFromQuaternion(q4.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(0, -pa, 0))));
          N2.add(ico(1, 0), [fx2 + off.x, hy + off.y, fz2 + off.z], [pe.x, pe.y, pe.z], [0.05 * sc, 0.012, 0.022 * sc], 0xfffaf0, { sway: 0.8, tip: tipFn });
        }
        off.set(0, 0.012, 0).applyQuaternion(q4);
        N2.add(ico(0.026 * sc, 1), [fx2 + off.x, hy + off.y, fz2 + off.z], null, [1, 0.6, 1], 0xf3c24c, { sway: 0.8, tip: tipFn });
      }
      // ---- 左上角探进来的一枝树枝：一根细枝上挂着一片片小叶子，随风轻轻晃（越靠枝梢晃得越多）
      var t0 = new T.Vector3(-0.5, 6.78, WALL_Z - 0.55), t1 = new T.Vector3(1.5, 6.18, WALL_Z - 0.78);
      var twigLen = t0.distanceTo(t1), mid = t0.clone().lerp(t1, 0.5);
      N2.add(new T.CylinderGeometry(0.022, 0.04, twigLen, 6), [mid.x, mid.y, mid.z], [0, 0, Math.atan2(t1.y - t0.y, t1.x - t0.x) - Math.PI / 2], null, 0x86674c, { sway: 0.4, tip: function (v) { return (v.x - t0.x) / 2.1; } });
      var leafP = leafPaint(0x6f9f52, 0x9ac672);
      // 一片叶子：尖头椭圆的薄片，沿中脉微微折起（两面都画）
      function leafGeo() {
        var sh = new T.Shape(); sh.moveTo(0, -1); sh.quadraticCurveTo(0.62, -0.35, 0, 1); sh.quadraticCurveTo(-0.62, -0.35, 0, -1);
        var lg = new T.ShapeGeometry(sh, 4), lp2 = lg.attributes.position;
        for (var q = 0; q < lp2.count; q++) lp2.setZ(q, Math.abs(lp2.getX(q)) * 0.35);
        lg.computeVertexNormals(); return lg;
      }
      for (var lv = 0; lv < 64; lv++) {
        var tt = Math.pow(r2(), 0.75), at = t0.clone().lerp(t1, 0.12 + tt * 0.88);
        var drop = 0.04 + r2() * 0.3 * (0.35 + tt), ls = 0.075 + r2() * 0.04;
        N2.add(leafGeo(), [at.x + (r2() - 0.5) * 0.22, at.y - drop, at.z + (r2() - 0.5) * 0.28], [-0.4 - r2() * 1.0, r2() * 6, (r2() - 0.5) * 1.4], [ls, ls * 1.25, ls], 0x7fae5f,
          { paint: leafP, sway: 0.7 + tt * 1.3 });
      }
      view.add(D.mesh(-3)); view.add(N2.mesh(-2));
      // ---- 夜里几只萤火虫，在栅栏前的草坡上
      for (var ff = 0; ff < 7; ff++) {
        var fm = new T.SpriteMaterial({ map: tGlow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0, fog: false, color: 0xd8ff9a });
        var sp = new T.Sprite(fm); sp.renderOrder = 1; sp.scale.setScalar(0.18); view.add(sp); keep(fm);
        var fd2 = 4.6 + (ff % 3) * 1.1, fx3 = 0.1 + ff * 0.52;
        V.flies.push({ s: sp, x: fx3, y: hillY(fx3, zAt(fd2)) + 0.35 + (ff % 2) * 0.25, z: zAt(fd2), ph: ff * 1.7 });
      }
    }
    var tGlow = canvasTex(64, 64, function (c, w, h) {
      var gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,236,190,1)'); gr.addColorStop(0.3, 'rgba(255,200,120,.55)'); gr.addColorStop(1, 'rgba(255,170,80,0)');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
    });
    // 镜头透过窗洞在深度 z 那一层上能看到的范围；u 再把推门出去 / 回来时镜头左右各移 5.6 也算进去
    function seeRect(P, z) {
      var xs = [], ys = [];
      [[CW_.x0, CW_.y0], [CW_.x1, CW_.y0], [CW_.x0, CW_.y1], [CW_.x1, CW_.y1]].forEach(function (c) {
        var k = (z - P.z) / (WALL_Z - P.z); xs.push(P.x + (c[0] - P.x) * k); ys.push(P.y + (c[1] - P.y) * k);
      });
      return { x0: Math.min.apply(null, xs), x1: Math.max.apply(null, xs), y0: Math.min.apply(null, ys), y1: Math.max.apply(null, ys) };
    }
    // 0.10.170：天空里太阳、月亮、星星的坐标按固定的参考镜头（第一次画小窝时的镜头，也就是这台设备的默认镜头）换算，钉在天上不动。
    // 以前按当前镜头换算：奶蛙坐椅子、上床时镜头推近抬高，月亮跟着漂；天空平面每变 0.5 才换算一次，于是漂一段再“闪”一下。
    var SKY_REF = null;
    // 0.10.181：天空按“看过去的方向”上色，当作无限远：太阳、月亮、星星、层云只跟视线方向有关，跟镜头站在哪无关
    // （真实的月亮就是这样：人走动时它不会跟着滑，只是在窗框里的位置随角度变）。方向换算成“参考镜头（第一次画小窝的镜头）
    // 沿这个方向看出去落在窗洞平面上的位置”，所以默认镜头下和以前一模一样。天空平面本身做得很大、只摆一次，换什么镜头都盖得住，不会露出蓝底。
    function placeView(cam) {
      var p = cam.position;
      if (!V.built) { V.built = true; var b0 = performance.now(); buildDiorama(); V.ms = Math.round(performance.now() - b0); }
      if (V.sky) return;
      SKY_REF = { x: p.x, y: p.y, z: p.z };
      skyU.uRef.value.set(p.x, p.y, p.z);
      skyU.uAsp.value = (CW_.x1 - CW_.x0) / (CW_.y1 - CW_.y0);
      V.sky = new T.Mesh(keep(new T.PlaneGeometry(1, 1)), skyMat); V.sky.renderOrder = -6; V.sky.frustumCulled = false; view.add(V.sky);
      V.sky.position.set((CW_.x0 + CW_.x1) / 2, (CW_.y0 + CW_.y1) / 2 + 6, VD.sky); V.sky.scale.set(260, 160, 1);
    }
    room.place = function (cam) { if (cam && cam.position) { room.cam = [cam.position.x, cam.position.y, cam.position.z, cam.fov, cam.aspect, cam.far]; placeView(cam); } };
    // ---- 窗玻璃：极淡的两三道斜向反光，靠窗框的一圈稍暗（像玻璃边上的阴影），玻璃本身几乎透明
    var glassU = { uHl: { value: 0.08 }, uAo: { value: 0.2 }, uSheen: { value: new T.Color(0xffffff) } };
    var glass = new T.Mesh(keep(new T.PlaneGeometry(CW_.x1 - CW_.x0, CW_.y1 - CW_.y0)), keep(new T.ShaderMaterial({
      uniforms: glassU, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform float uHl; uniform float uAo; uniform vec3 uSheen;',
        'varying vec2 vUv;',
        'void main(){',
        '  vec2 wpx = vUv * vec2(' + (CW_.x1 - CW_.x0).toFixed(2) + ', ' + (CW_.y1 - CW_.y0).toFixed(2) + ');',
        '  float s = vUv.x * 1.0 + vUv.y * 0.85;',
        '  float hl = (1.0 - smoothstep(0.0, 0.09, abs(s - 0.62))) * 0.75 + (1.0 - smoothstep(0.0, 0.03, abs(s - 0.8))) * 0.55 + (1.0 - smoothstep(0.0, 0.16, abs(s - 1.38))) * 0.35;',
        '  hl *= smoothstep(0.0, 0.35, vUv.y) * (0.75 + 0.25 * vUv.y);',
        '  float e = min(min(wpx.x, ' + (CW_.x1 - CW_.x0).toFixed(2) + ' - wpx.x), min(wpx.y, ' + (CW_.y1 - CW_.y0).toFixed(2) + ' - wpx.y));',
        '  float ao = (1.0 - smoothstep(0.0, 0.22, e)) * uAo;',
        '  float a = clamp(hl * uHl + ao, 0.0, 0.6);',
        '  vec3 col = mix(vec3(0.18, 0.2, 0.17), uSheen, hl * uHl / max(a, 0.0001));',
        '  gl_FragColor = vec4(col, a);',
        '  #include <colorspace_fragment>',
        '}'].join('\n')
    })));
    glass.position.set((CW_.x0 + CW_.x1) / 2, (CW_.y0 + CW_.y1) / 2, WALL_Z - 0.04); glass.renderOrder = 3; g.add(glass);
    // ---- 屋里：窗口四周一圈柔和的天光落在墙和窗框上，窗下斜斜一道很淡的光柱；颜色和窗外天色一起变
    var tWinGlow = canvasTex(128, 128, function (c, w, h) {
      var img = c.createImageData(w, h), ins = 0.24;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var ux = Math.abs(x / (w - 1) - 0.5) * 2, uy = Math.abs(y / (h - 1) - 0.5) * 2;
        var ex = Math.max(0, ux - (1 - ins)) / ins, ey = Math.max(0, uy - (1 - ins)) / ins;
        var dd = Math.sqrt(ex * ex + ey * ey), inside = ux < 1 - ins && uy < 1 - ins;
        var v = inside ? 0 : Math.max(0, 1 - dd) * Math.max(0, 1 - dd);
        var o = (y * w + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(v * 255);
      }
      c.putImageData(img, 0, 0);
    });
    var winGlow = new T.Mesh(keep(new T.PlaneGeometry((CW_.x1 - CW_.x0) / 0.52, (CW_.y1 - CW_.y0) / 0.52)), keep(new T.MeshBasicMaterial({ map: tWinGlow, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, opacity: 0.16 })));
    winGlow.position.set((CW_.x0 + CW_.x1) / 2, (CW_.y0 + CW_.y1) / 2, WALL_Z + 0.32); winGlow.renderOrder = 3; g.add(winGlow);
    var tBeam = canvasTex(128, 256, function (c, w, h) {
      var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.45, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.globalCompositeOperation = 'destination-in';
      var gx = c.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(0.18, 'rgba(0,0,0,1)'); gx.addColorStop(0.3, 'rgba(0,0,0,.6)'); gx.addColorStop(0.42, 'rgba(0,0,0,1)'); gx.addColorStop(0.62, 'rgba(0,0,0,.7)'); gx.addColorStop(0.8, 'rgba(0,0,0,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gx; c.fillRect(0, 0, w, h);
    });
    var beamGeo = keep(new T.BufferGeometry());
    beamGeo.setAttribute('position', new T.Float32BufferAttribute([0.3, 3.05, WALL_Z + 0.12, 3.3, 3.05, WALL_Z + 0.12, -0.9, 0.02, 0.4, 2.1, 0.02, 0.4], 3));
    beamGeo.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
    beamGeo.setIndex([0, 2, 1, 1, 2, 3]);
    var beam = new T.Mesh(beamGeo, keep(new T.MeshBasicMaterial({ map: tBeam, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, side: T.DoubleSide, opacity: 0.08 })));
    beam.renderOrder = 3; g.add(beam);
    room.windowFx = { glass: glass, glow: winGlow, beam: beam };
    room.viewInfo = function () { return { buildMs: V.ms, frameMs: +(perf.n ? perf.sum / perf.n : 0).toFixed(3), frameMax: +perf.max.toFixed(2), built: V.built, clouds: V.clouds.length, blades: !!V.blades, flies: V.flies.length, parts: view.children.length, sky: !!V.sky, cam: room.cam && room.cam.slice(0, 3).map(function (v) { return +v.toFixed(2); }), ref: SKY_REF && [+SKY_REF.x.toFixed(2), +SKY_REF.y.toFixed(2), +SKY_REF.z.toFixed(2)] }; };

    // ---- 时间：0–24 小时。白天 / 清晨傍晚 / 夜里之间平滑过渡；房间整体颜色、照奶蛙的灯也跟着变
    var SKY = {
      dayTop: new T.Color(0x8fcdf0), dayBot: new T.Color(0xe4f4f2), duskTop: new T.Color(0x6f7fc0), duskBot: new T.Color(0xffb98c),
      nightTop: new T.Color(0x0e1838), nightBot: new T.Color(0x2a4575),
      tintDay: new T.Color(1, 1, 1), tintDusk: new T.Color(1.0, 0.9, 0.82), tintNight: new T.Color(0.6, 0.67, 0.9),
      hillNight: new T.Color(0.24, 0.32, 0.5), cloudDusk: new T.Color(1.0, 0.82, 0.8), cloudNight: new T.Color(0.42, 0.48, 0.68)
    };
    // 0.10.168 窗外的颜色：天空五段（地平线 → 天顶），白天 / 晚霞 / 夜里三套；层云上下两色；各层整体乘的颜色
    function cols(a) { return a.map(function (h) { return new T.Color(h); }); }
    var SKYC = {
      // 0.10.169：白天是奶油色地平线 + 浅蓝天顶（不再饱和的蓝）；傍晚是柔和的杏色、蜜桃、淡藕紫（不再高饱和紫粉）
      day: cols(['#f8f1dc', '#e9f0e6', '#d4e7ee', '#bcdaec', '#a6cde8']),
      dusk: cols(['#fbe0b4', '#f7cfa8', '#ecc0ac', '#c9b5c4', '#8f95b8']),
      night: cols(['#33496f', '#2a4066', '#203559', '#182a4b', '#0f1d38']),
      stDay: cols(['#ffffff', '#f2f5f2']), stDusk: cols(['#f3c4b2', '#fbe2b6']), stNight: cols(['#3d4a78', '#2b3762']),
      // 窗景盒：整体乘的颜色（线性值）和空气的颜色
      tint: [new T.Color().setRGB(1, 1, 1), new T.Color().setRGB(1.0, 0.85, 0.74), new T.Color().setRGB(0.3, 0.38, 0.6)],
      haze: cols(['#e9efe4', '#f3d6c0', '#1d2c4c']),
      beam: cols(['#fff1d2', '#ffc98c', '#9db4ff'])
    };
    var tmpA = new T.Color();
    function three(out, arr, day, twi) { return out.copy(arr[2]).lerp(arr[0], day).lerp(arr[1], twi); }
    far.userData.base = new T.Color(WALLC); floorFar.material.userData.base = new T.Color(0xf6f2ea);
    var tintMats = [far, floorFar.material], tint = new T.Color(1, 1, 1), tmpC = new T.Color();
    var sky = { h: 12, day: 1, twi: 0, night: 0, aur: 0, shootAt: 6, shootT: -1, clock: 0 };
    function sm(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
    function auroraOn() {
      if (auroraForce != null) return !!auroraForce;
      // “有时候”：夜里每 8 分钟一段，大约四成的时段有极光（按日期和时段算，同一时段里稳定）
      var d = new Date(), block = Math.floor((d.getHours() * 60 + d.getMinutes()) / 8), seed = d.getDate() * 131 + d.getMonth() * 17 + block * 7.13;
      return (Math.sin(seed * 12.9898) * 43758.5453 % 1 + 1) % 1 < 0.4;
    }
    room.tintColor = tint;                // 0.10.180：装扮小家的软装跟着房间一起变夜色
    room.time = function (dt) {
      var d = new Date(), h = timeForce != null ? timeForce : d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
      sky.clock += dt;
      var day = sm(5.6, 7.4, h) * (1 - sm(17.4, 19.4, h));
      var twi = Math.max(sm(4.9, 6.2, h) * (1 - sm(6.2, 7.8, h)), sm(16.6, 18.2, h) * (1 - sm(18.2, 19.9, h)));
      var night = 1 - day;
      sky.h = h; sky.day = day; sky.twi = twi; sky.night = night;
      skyU.uTime.value = sky.clock;
      for (var si = 0; si < 5; si++) three(skyU['uC' + si].value, [SKYC.day[si], SKYC.dusk[si], SKYC.night[si]], day, twi * 0.92);
      skyU.uStars.value = night * night * (1 - twi);
      // 太阳：早上从左边升起，中午出了窗口上沿，傍晚落在右边的远山后面（窗口坐标）
      // 0.10.168：18 点前后太阳正好压在远山的山脊上（窗口 y≈0.5），又大又橙，18:45 左右沉到山后（远山那一层挡住它）
      var sd = (h - 5.8) / 13, sy = sd < 0 ? 0.56 + 1.2 * sd : sd > 1 ? 0.56 - 1.2 * (sd - 1) : 0.56 + 0.5 * Math.sin(Math.PI * sd);
      skyU.uSun.value.set(0.18 + 0.62 * clamp(sd, -0.06, 1.06), sy, 0.062 + 0.034 * twi, clamp(day * 1.6, 0, 1));
      skyU.uSunCol.value.setRGB(1.0, 0.97 - 0.3 * twi, 0.86 - 0.56 * twi);
      skyU.uGlow.value.set(1.0, 0.92 - 0.4 * twi, 0.72 - 0.48 * twi, 0.1 * day + 0.95 * twi);
      var hn = h < 12 ? h + 24 : h, md = clamp((hn - 19) / 10.5, 0, 1);
      skyU.uMoon.value.set(0.82 - 0.6 * md, 0.6 + 0.26 * Math.sin(Math.PI * md), 0.055, night * (1 - twi));
      var aurTarget = night > 0.92 && auroraOn() ? 1 : 0;
      sky.aur += clamp(aurTarget - sky.aur, -dt * 0.25, dt * 0.25);
      skyU.uAur.value = sky.aur;
      if (sky.shootT >= 0) { sky.shootT += dt / 0.9; if (sky.shootT >= 1) sky.shootT = -1; }
      else if (night > 0.92 && (sky.shootAt -= dt) <= 0) { sky.shootT = 0; sky.shootAt = 9 + Math.random() * 16; skyU.uShoot.value.x = 0.45 + Math.random() * 0.5; skyU.uShoot.value.y = 0.8 + Math.random() * 0.16; }
      skyU.uShoot.value.z = Math.max(0, sky.shootT);
      skyU.uShoot.value.w = sky.shootT >= 0 ? Math.sin(Math.PI * sky.shootT) : 0;
      skyU.uStreak.value = 0.16 * day * (1 - twi) + 0.6 * twi + 0.24 * night * (1 - twi);
      three(skyU.uStreakTop.value, [SKYC.stDay[0], SKYC.stDusk[0], SKYC.stNight[0]], day, twi);
      three(skyU.uStreakBot.value, [SKYC.stDay[1], SKYC.stDusk[1], SKYC.stNight[1]], day, twi);
      // 窗景盒：整体色调、空气颜色和浓淡跟着时间走；云慢慢飘，风车慢慢转，夜里萤火虫
      three(dioU.uTint.value, SKYC.tint, day, twi * 0.9);
      three(dioU.uHaze.value, SKYC.haze, day, twi);
      dioU.uHazeK.value = 0.5 + 0.08 * twi - 0.08 * night;
      dioU.uTime.value = sky.clock;
      V.clouds.forEach(function (c) { c.m.position.x += c.v * dt; if (c.m.position.x > c.x1) c.m.position.x = c.x0; });
      if (V.blades) V.blades.rotation.z -= dt * 0.42;
      V.flies.forEach(function (f) {
        var tt = sky.clock;
        f.s.position.set(f.x + 0.25 * Math.sin(tt * 0.5 + f.ph), f.y + 0.15 * Math.sin(tt * 0.8 + f.ph * 1.3), f.z + 0.2 * Math.cos(tt * 0.4 + f.ph));
        f.s.material.opacity = night * (1 - twi) * (0.35 + 0.65 * Math.max(0, Math.sin(tt * 1.7 + f.ph)));
      });
      // 屋里跟着窗外：窗口一圈天光、窗下的光柱（白天暖白、傍晚金色、夜里一点点月光）、玻璃反光
      if (room.windowFx) {
        var wf = room.windowFx;
        wf.glow.material.color.copy(skyU.uC0.value).lerp(skyU.uC2.value, 0.3);
        wf.glow.material.opacity = 0.14 * day + 0.1 * twi + 0.05 * night * (1 - twi);
        three(wf.beam.material.color, SKYC.beam, day, twi);
        wf.beam.material.opacity = 0.075 * day * (1 - twi) + 0.13 * twi + 0.03 * night * (1 - twi);
        glassU.uHl.value = 0.09 * day + 0.06 * night;
        glassU.uAo.value = 0.16 * day + 0.24 * night;
      }
      tint.copy(SKY.tintNight).lerp(SKY.tintDay, day);
      tmpC.copy(SKY.tintDay).lerp(SKY.tintDusk, twi * 0.85);
      tint.multiply(tmpC);
      for (var i = 0; i < tintMats.length; i++) tintMats[i].color.copy(tintMats[i].userData.base || SKY.tintDay).multiply(tint);
      room.warm.setHex(WALLC).multiply(tint);
      room.lightK = 0.8 + 0.2 * day;                   // 照奶蛙的灯夜里暗两成（渲染前后在 beforeRender / afterRender 里改、还原）
      room.sky = sky;
    };
    // 圆地毯：奶油底 + 一圈薄荷绿宽边 + 一圈珊瑚色细线
    room.rugTex = canvasTex(256, 256, function (c, w, h) {
      c.fillStyle = '#f7eedd'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#a9d8cb'; c.lineWidth = 16; c.beginPath(); c.arc(w / 2, h / 2, w * 0.42, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#f2b29c'; c.lineWidth = 4; c.beginPath(); c.arc(w / 2, h / 2, w * 0.33, 0, Math.PI * 2); c.stroke();
    });
    fabrics(room, canvasTex);
    var mats = {};
    function mat(color) { return mats[color] || (mats[color] = keep(new T.MeshBasicMaterial({ color: color, vertexColors: true }))); }
    var M = { ink: keep(new T.MeshBasicMaterial({ color: INK, side: T.BackSide })) };
    room.kit = makeKit(room, mat, M, { noInk: true });
    room.warm = new T.Color(WALLC);

    function baked(name) {
      var p = room.parts[name];
      return new T.Mesh(p.geo, p.mat);
    }
    function onLoad(gltf) {
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse(function (o) {
        if (!o.isMesh) return;
        var geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
        var map = o.material && o.material.map;
        if (map) { map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; keep(map); }
        var nm = o.name || (o.parent && o.parent.name) || '';
        if (/^Sh(Floor|Wall)/.test(nm)) {
          // 0.10.157 家具影子：一张“变暗了多少”的灰度图，叠乘在地板 / 墙上（同一份网格，略微往前偏一点防闪），家具摆出来才显示
          var sm2 = keep(new T.MeshBasicMaterial({ map: map, fog: false, transparent: true, blending: T.MultiplyBlending, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
          var smesh = new T.Mesh(keep(geo), sm2);
          smesh.name = nm; smesh.visible = false; smesh.renderOrder = 1;
          var key = nm.replace(/^Sh(Floor|Wall)/, '').toLowerCase();
          (room.shadows[key] || (room.shadows[key] = [])).push(smesh);
          return;
        }
        var bm = keep(new T.MeshBasicMaterial({ map: map, fog: false }));
        tintMats.push(bm);
        room.parts[nm] = { geo: keep(geo), map: map, mat: bm };
      });
      Object.keys(room.shadows).forEach(function (k) { room.shadows[k].forEach(function (m) { g.add(m); }); });
      // 0.10.161 门：门扇挂在合页上（能转开），门洞后面一块亮的“外面”——门关着时看不见
      if (room.parts.Door) {
        room.door = new T.Group(); room.door.position.set(DOOR.hx, 0, DOOR.hz); room.door.add(baked('Door')); g.add(room.door);
        var tOut = canvasTex(64, 128, function (c, w, h) {
          var gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#dff3fb'); gr.addColorStop(0.55, '#fffbe6'); gr.addColorStop(0.56, '#cfe9b4'); gr.addColorStop(1, '#a8d68a');
          c.fillStyle = gr; c.fillRect(0, 0, w, h);
        });
        plane(5, 8, [DOOR.cx, 3.6, WALL_Z - 1.4], 0, pic(tOut));
      }
      ['Wall', 'Trim', 'Floor', 'Bed', 'Chair', 'Table', 'Radio', 'Plant', 'Lamp', 'Star'].forEach(function (n) { if (!room.parts[n] || !room.parts[n].map) throw new Error('cozy part missing: ' + n); });
      g.add(baked('Wall')); g.add(baked('Trim'));
      // 地板：木纹按世界坐标平铺（第二套 UV），再乘烘焙的明暗。烘的时候地板是 50% 灰，所以亮度乘回 2 倍；
      // 这一版 three.js 的不打光材质会把光照贴图再除以 π，一并补上。
      var fp = room.parts.Floor, pos = fp.geo.attributes.position, uv1 = new Float32Array(pos.count * 2);
      for (var i = 0; i < pos.count; i++) { uv1[i * 2] = pos.getX(i); uv1[i * 2 + 1] = pos.getZ(i); }
      fp.geo.setAttribute('uv1', new T.BufferAttribute(uv1, 2));
      var planks = keep(tPlank.clone()); planks.channel = 1; planks.needsUpdate = true;
      fp.map.channel = 0;
      var fm = keep(new T.MeshBasicMaterial({ map: planks, lightMap: fp.map, lightMapIntensity: 2 * Math.PI, fog: false }));
      tintMats.push(fm);
      g.add(new T.Mesh(fp.geo, fm));
      // 家具：烘焙好的模型。床、椅子、矮柜、盆栽有烘焙的真实影子（room.shadows）；万一模型里没有影子图，才退回一块软影子
      function piece(name, sh, glow) {
        return function (kit) {
          var grp = new T.Group();
          if (sh && !room.shadows[name.toLowerCase()]) kit.shadow(grp, sh[0], sh[1], sh[2], sh[3], 0);
          grp.add(baked(name));
          if (glow) kit.glow(grp, glow, 1.5, 0xffcf8a, 0.22);
          return grp;
        };
      }
      room.furn = {
        version: 'cozy-1',
        bed: piece('Bed', [3.6, 6.1, [0, 0.008, 0.05], 0.3]),
        chair: piece('Chair', [3.1, 3.3, [0, 0.008, -0.1], 0.28]),
        radio: piece('Radio'),
        table: piece('Table', [2.6, 1.3, [-3.5, 0.008, -2.82], 0.28]),
        plant: piece('Plant', [1.1, 0.9, [-2.55, 0.008, -0.45], 0.3]),
        lamp: piece('Lamp', null, [2.35, 0.7, 0.25]),
        star: piece('Star'),
        minis: function (kit, lv) { return window.NaiwaFurnitureSimple.minis(kit, lv); }
      };
      // 奶蛙脚下的软影子：跟着它走（frame() 里更新位置），让它“站”在地板上
      room.charShadow = room.kit.shadow(g, 2.9, 2.1, [0, 0.05, 0.1], 0.3, 0);
      room.charShadow.renderOrder = 3;
      room.ready = true;
      stats.cozy = 'ready';
    }
    room.load = function () {
      if (room.loading || room.ready || room.failed) return;
      var loader = null;
      try { loader = window.NaiwaHost && window.NaiwaHost.gltf && window.NaiwaHost.gltf(); } catch (e) { loader = null; }
      if (!loader) { if (++room.tries > 600) { room.failed = true; stats.cozy = 'noloader'; } return; }
      room.loading = true; stats.cozy = 'loading';
      var url;
      try { url = new URL('cozy/cozy-room.glb.bin?v=' + GLBV, SRC || new URL('assets/room/room.js', location.href).href).href; } catch (e) { url = './assets/room/cozy/cozy-room.glb.bin?v=' + GLBV; }
      function done(gltf) {
        try { onLoad(gltf); } catch (e) { room.failed = true; stats.cozy = 'failed'; try { console.warn('[room] cozy model:', e); } catch (x) {} }
      }
      function fetchIt() {
        loader.load(url, done, undefined, function (e) { room.failed = true; stats.cozy = 'neterror'; try { console.warn('[room] cozy model load:', e); } catch (x) {} });
      }
      // 0.10.162：加载页（NaiwaBoot）已经把这个文件和游戏程序同时下回来了就直接用；没有、或者那份坏了，照旧自己下载
      var early = null;
      try { early = window.NaiwaBoot && window.NaiwaBoot.take && loader.parse ? window.NaiwaBoot.take(url) : null; } catch (e) { early = null; }
      if (early && early.then) {
        stats.cozySource = 'boot';
        early.then(function (buf) {
          var again = function () { if (stats.cozySource === 'boot') { stats.cozySource = 'boot-bad'; fetchIt(); } };
          try { loader.parse(buf, url.replace(/[^/]*$/, ''), done, again); } catch (e) { again(); }
        }, function () { stats.cozySource = 'boot-miss'; fetchIt(); });
      } else fetchIt();
    };
    return room;
  }

  // ---------------------------------------------------------------- 0.10.161 出门 / 回家（房间这一半）
  // 点“玩耍”：奶蛙转身跑向右边的门，镜头跟着右移，门打开，它跑出去（town.js 接着切到小镇）；回家是倒过来。
  // 位置、朝向、镜头的改动只在画这一帧时生效，画完立刻还原，游戏自己的逻辑看不到。
  var DOOR = { hx: 5.46, hz: -3.36, cx: 7.0, inZ: -2.3, outZ: -4.5 };
  var doorAnim = { k: 0, dir: 0, lastDir: 1, dur: 1, done: null, saved: null, pose: null };
  function cl01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function es(v) { v = cl01(v); return v * v * (3 - 2 * v); }
  function charPlay(name) { try { var c = window.NaiwaHost && window.NaiwaHost.char(); if (c && c.play) c.play(name); } catch (e) {} }
  function doorStart(dir, dur, done) {
    if (broken || !C || !C.ready || !C.door || eff() !== 'cozy' || !scene) return false;
    doorAnim.dir = dir; doorAnim.lastDir = dir; doorAnim.dur = Math.max(0.2, dur || 1); doorAnim.done = done || null; doorAnim.k = dir > 0 ? 0 : 1;
    charPlay('Run');
    return true;
  }
  function doorRestore() {
    var sv = doorAnim.saved; if (!sv) return;
    doorAnim.saved = null;
    sv.mdl.position.copy(sv.pos); sv.mdl.rotation.y = sv.ry; sv.cam.position.x = sv.cx;
    sv.mdl.updateMatrixWorld(true); sv.cam.updateMatrixWorld(true);
  }
  function doorFrame(dt, cam, mdl) {
    doorRestore();
    var D = doorAnim;
    if (D.dir) {
      D.k += D.dir * dt / D.dur;
      if ((D.dir > 0 && D.k >= 1) || (D.dir < 0 && D.k <= 0)) {
        D.k = D.dir > 0 ? 1 : 0;
        var back = D.dir < 0, done = D.done; D.dir = 0; D.done = null;
        if (back) charPlay('Idle');
        if (done) { try { done(); } catch (e) {} }
      }
    }
    if (!C || !C.door) return;
    var k = D.k;
    C.door.rotation.y = 1.75 * es((k - 0.3) / 0.35);
    if (k <= 0 || !mdl || !cam) return;
    D.saved = { mdl: mdl, cam: cam, pos: mdl.position.clone(), ry: mdl.rotation.y, cx: cam.position.x };
    var sx = mdl.position.x, sz = mdl.position.z, a = es(k / 0.8), b = cl01((k - 0.8) / 0.2);
    mdl.position.x = sx + (DOOR.cx - sx) * a;
    mdl.position.z = sz + (DOOR.inZ - sz) * a + (DOOR.outZ - DOOR.inZ) * b;
    // 0.10.170 朝向重写（用户：出门没朝着门外；回家时先背着身、最后还绕着转一大圈）。朝向都是绝对方向，转身都走最短的那一边：
    //   出门：从原来的朝向转向门口 → 走到门口 → 转成面朝门外（背对镜头）走出去；
    //   回家：从门外面朝屏幕走进来 → 转向原来站的地方走过去 → 最后转回原来的朝向。
    var base = sv0(D.saved.ry), yIn = Math.atan2(DOOR.cx - sx, DOOR.inZ - sz), yaw;
    if (D.dir < 0 || (D.dir === 0 && D.lastDir < 0)) {
      var yHome = Math.atan2(sx - DOOR.cx, sz - DOOR.inZ);
      yaw = k > 0.8 ? 0 : k > 0.16 ? angTo(0, yHome, es((0.8 - k) / 0.1)) : angTo(yHome, base, es((0.16 - k) / 0.16));
    } else {
      yaw = k < 0.76 ? angTo(base, yIn, es(k / 0.16)) : angTo(yIn, Math.PI, es((k - 0.76) / 0.14));
    }
    mdl.rotation.y = yaw;
    D.pose = [+mdl.position.x.toFixed(3), +mdl.position.z.toFixed(3), +yaw.toFixed(3)];
    cam.position.x += 5.6 * es((k - 0.05) / 0.75);
    mdl.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    if (C.charShadow) { C.charShadow.position.x = mdl.position.x; C.charShadow.position.z = mdl.position.z + 0.1; }
  }
  function sv0(v) { return v || 0; }
  function angTo(a, b, u) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * u; }

  // 0.10.169 转身平滑：原运行包坐床 / 坐椅子回来的最后一段（以及椅子前转身）会先把朝向一下子设成“背对镜头”再慢慢转回，
  // 看着奶蛙突然转一下。这里只改“画出来的朝向”：显示用的朝向追着游戏的朝向转（最快约 7.5 弧度 / 秒），画完立刻还原，
  // 游戏逻辑读到的始终是它自己的值。只在小窝里用；离开小窝、隔了 0.3 秒没画（比如去了浴室）就直接对齐，不补转。
  var turn = { q: null, mdl: null, at: 0, saved: null, n: 0, max: 0, off: /[?&]turn=off\b/.test(location.search) };   // ?turn=off 关掉（调试对比用）
  function turnRestore() {
    if (!turn.saved) return;
    turn.mdl.quaternion.copy(turn.saved); turn.saved = null;
    turn.mdl.updateMatrixWorld(true);
  }
  function turnFrame(dt, mdl) {
    turnRestore();
    if (!mdl || !T || !mdl.quaternion) return;
    if (turn.off || doorAnim.k > 0) { turn.mdl = mdl; turn.q = mdl.quaternion.clone(); turn.at = performance.now(); return; }
    var now = performance.now(), home = env && win && env.visible && env.parent === scene;
    if (!home || !turn.q || turn.mdl !== mdl || now - turn.at > 300 || !(dt > 0)) {
      turn.q = mdl.quaternion.clone(); turn.mdl = mdl; turn.at = now; return;
    }
    turn.at = now;
    var ang = turn.q.angleTo(mdl.quaternion);
    if (ang < 1e-3) { turn.q.copy(mdl.quaternion); return; }
    var step = Math.min(ang * (1 - Math.exp(-16 * dt)), 7.5 * dt);
    if (ang > turn.max) turn.max = ang;
    turn.q.slerp(mdl.quaternion, Math.min(1, step / ang));
    if (turn.q.angleTo(mdl.quaternion) < 0.004) return;
    turn.n++;
    turn.saved = mdl.quaternion.clone();
    mdl.quaternion.copy(turn.q);
    mdl.updateMatrixWorld(true);
  }

  // 简约家具的布料贴图（0.10.153）：小而精的图案，让家具不那么素，但颜色仍然很少
  function fabrics(room, canvasTex) {
    // 被子：鼠尾草绿底 + 浅色格纹 + 细细的白色缝线
    room.tex.sQuilt = canvasTex(256, 256, function (c, w, h) {
      c.fillStyle = '#bcd2ae'; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(255,255,255,.22)';
      for (var i = 0; i < 4; i++) { c.fillRect(i * 64 + 24, 0, 16, h); c.fillRect(0, i * 64 + 24, w, 16); }
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; c.setLineDash([6, 6]);
      for (var j = 0; j < 4; j++) { c.beginPath(); c.moveTo(j * 64, 0); c.lineTo(j * 64, h); c.stroke(); c.beginPath(); c.moveTo(0, j * 64); c.lineTo(w, j * 64); c.stroke(); }
    }, [2, 2]);
    // 针织毯：蜜桃色 + 奶油色宽条 + 一排排小 V 纹
    room.tex.sKnit = canvasTex(128, 128, function (c, w, h) {
      c.fillStyle = '#f2c7b1'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fbf1e4'; c.fillRect(0, 44, w, 22); c.fillRect(0, 104, w, 8);
      c.strokeStyle = 'rgba(160,100,80,.18)'; c.lineWidth = 2;
      for (var y = 4; y < h; y += 10) for (var x = 0; x < w; x += 10) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 5, y + 5); c.lineTo(x + 10, y); c.stroke(); }
    }, [2, 2]);
    // 喇叭网：奶油底 + 小圆点阵
    room.tex.sGrille = canvasTex(128, 128, function (c, w, h) {
      c.fillStyle = '#efe3c8'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#c9b089';
      for (var y = 8; y < h; y += 14) for (var x = (y / 14 % 2) * 7 + 8; x < w; x += 14) { c.beginPath(); c.arc(x, y, 3.2, 0, Math.PI * 2); c.fill(); }
    });
    // 桌旗：亚麻底 + 两条鼠尾草绿细边
    room.tex.sRunner = canvasTex(128, 128, function (c, w, h) {
      c.fillStyle = '#f6efe3'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#a9c39b'; c.fillRect(0, 14, w, 8); c.fillRect(0, h - 22, w, 8);
      c.fillStyle = 'rgba(169,195,155,.35)'; c.fillRect(0, 30, w, 3); c.fillRect(0, h - 33, w, 3);
    });
    // 陶盆：白底 + 一圈陶土色细条纹
    room.tex.sPot = canvasTex(128, 128, function (c, w, h) {
      c.fillStyle = '#fbf7ef'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#e2ae92'; c.fillRect(0, 34, w, 10); c.fillRect(0, 52, w, 4);
    });
  }

  // ---------------------------------------------------------------- 家具工具箱：给 furniture.js 用
  var OL_F = 0.03;
  function makeKit(room, mat, M, opts) {
    var noInk = !!(opts && opts.noInk);
    // 简约主题的布料贴图不做“安静背景”的降饱和（配色本来就柔和）
    var look = noInk ? function (m) { return m; } : calm;
    var gcache = {}, hulls = {}, tmats = {}, sTex = null, gTex = null;
    function keep(x) { room.disposables.push(x); return x; }
    function cached(key, make) { return gcache[key] || (gcache[key] = keep(shade(make()))); }
    function radial(stops) {
      var c = document.createElement('canvas'); c.width = c.height = 128;
      var g2 = c.getContext('2d'), gr = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
      stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
      g2.fillStyle = gr; g2.fillRect(0, 0, 128, 128);
      var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
      return keep(t);
    }
    var kit = {
      T: T, INK: INK,
      rbox: function (w, h, d, r) { return cached('rb' + [w, h, d, r], function () { return rboxGeo(w, h, d, r); }); },
      cyl: function (rt, rb, h, seg) { return cached('cy' + [rt, rb, h, seg], function () { return new T.CylinderGeometry(rt, rb, h, seg || 20); }); },
      ball: function (rx, ry, rz) { return cached('ba' + [rx, ry, rz], function () { return new T.SphereGeometry(1, 18, 12).scale(rx, ry, rz); }); },
      dome: function (r, sy) { return cached('do' + [r, sy], function () { return new T.SphereGeometry(r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, sy, 1); }); },
      torus: function (r, tube, arc) { return cached('to' + [r, tube, arc], function () { return new T.TorusGeometry(r, tube, 8, 28, arc || Math.PI * 2); }); },
      // 平面图形挤出成厚片，前后居中（z 从 -depth/2 到 depth/2）
      shape: function (key, build, depth, bevel) {
        return cached('sh' + key, function () {
          var s = new T.Shape(); build(s);
          var g = new T.ExtrudeGeometry(s, { depth: depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 });
          g.translate(0, 0, -depth / 2);
          return g;
        });
      },
      mat: mat,
      tex: function (name, color) {
        var key = name + ':' + (color || 0xffffff);
        return tmats[key] || (tmats[key] = keep(look(new T.MeshBasicMaterial({ map: room.tex[name], color: color || 0xffffff, vertexColors: true }))));
      },
      // 纯贴图材质（墙、地这类平面用，不带顶点明暗）
      paint: function (name, extra) {
        var key = 'p:' + name + ':' + JSON.stringify(extra || {});
        if (!tmats[key]) { var o = { map: room.tex[name] }; for (var k in extra) o[k] = extra[k]; tmats[key] = keep(look(new T.MeshBasicMaterial(o))); }
        return tmats[key];
      },
      plane: function (w, h) { return cached('pl' + [w, h], function () { return new T.PlaneGeometry(w, h); }); },
      circle: function (r) { return cached('ci' + r, function () { return new T.CircleGeometry(r, 40); }); },
      // 一个零件 + 它的墨线描边
      part: function (parent, geo, look, pos, rot, ol) {
        var m = new T.Mesh(geo, typeof look === 'number' ? mat(look) : look);
        m.position.set(pos[0], pos[1], pos[2]);
        if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
        parent.add(m);
        if (ol !== 0 && !noInk) {
          var t = ol || OL_F, key = geo.uuid + ':' + t;
          var hull = hulls[key] || (hulls[key] = keep(inflate(geo, t)));
          var o = new T.Mesh(hull, M.ink);
          o.position.copy(m.position); o.rotation.copy(m.rotation);
          parent.add(o);
        }
        return m;
      },
      // 贴地的软影子（椭圆），让家具“站”在木地板上
      shadow: function (parent, w, d, pos, opacity, rotY) {
        if (!sTex) sTex = radial([[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]);
        var m = new T.Mesh(cached('pl1', function () { return new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); }),
          new T.MeshBasicMaterial({ map: sTex, color: 0x6a4424, transparent: true, opacity: opacity || 0.3, depthWrite: false }));
        m.scale.set(w, 1, d); m.position.set(pos[0], pos[1], pos[2]); m.rotation.y = rotY || 0; m.renderOrder = 1;
        keep(m.material); parent.add(m);
        return m;
      },
      // 暖光晕（加法混合的小圆片，永远朝向镜头）
      glow: function (parent, pos, size, color, opacity) {
        if (!gTex) gTex = radial([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
        var s = new T.Sprite(keep(new T.SpriteMaterial({ map: gTex, color: color, transparent: true, opacity: opacity || 0.5, blending: T.AdditiveBlending, depthWrite: false })));
        s.position.set(pos[0], pos[1], pos[2]); s.scale.set(size, size, 1);
        parent.add(s);
        return s;
      }
    };
    return kit;
  }

  // ---------------------------------------------------------------- 找到游戏自己的家具
  function near(p, x, y, z) { return Math.abs(p.x - x) < 0.02 && Math.abs(p.y - y) < 0.02 && Math.abs(p.z - z) < 0.02; }
  function findFurniture() {
    var F = furn.found, ch = scene.children, table = [];
    for (var i = 0; i < ch.length; i++) {
      var o = ch[i], nm = o.name || '';
      if (nm.indexOf('Home furniture ') === 0) F[nm.slice(15)] = o;
      else if (nm === 'Growing home miniatures') F.minis = o;
      else if (o.isGroup && !nm && o.children.length) {
        if (near(o.position, 1.7, 0, -2.17)) F.plant = o;        // 原游戏：植物组放在 (O1.plant.x+2.55, 0, O1.plant.z+.45)
        else if (near(o.position, 0.45, 2.34, -2.98)) F.lamp = o; // 台灯组 (O1.lamp.x-2.35, O1.lamp.y, O1.lamp.z)
        else if (near(o.position, 1.05, 5.35, -3.02)) F.star = o; // 星星挂饰
      } else if (o.isMesh && !o.isSkinnedMesh && o.position.x > -4.6 && o.position.x < -2.4 && o.position.z > -3.4 && o.position.z < -2.4 && o.position.y > 0 && o.position.y < 1.8) {
        table.push(o);                                              // 桌子和书（游戏直接放在场景里的零件）
      }
    }
    if (table.length >= 6) F.table = table;
  }
  function entry(key) { for (var i = 0; i < furn.list.length; i++) if (furn.list[i].key === key) return furn.list[i]; return null; }
  // 实际在用的主题：选了暖阳但模型还没好（或失败）时退回简约
  function eff() {
    if (theme === 'cozy') return C && C.ready ? 'cozy' : (S ? 'simple' : 'storybook');
    if (theme === 'simple') return S ? 'simple' : 'storybook';
    return 'storybook';
  }
  function active() { var e = eff(); return e === 'cozy' ? C : e === 'simple' ? S : R; }
  function furnSet() { var e = eff(); return e === 'cozy' ? C.furn : e === 'simple' ? window.NaiwaFurnitureSimple : window.NaiwaFurniture; }
  // 换主题：拿掉当前这套家具，下一帧按新主题重建（游戏自己的家具和位置不动）
  function clearFurniture() {
    for (var i = 0; i < furn.list.length; i++) { var r = furn.list[i].repl; if (r && r.parent) r.parent.remove(r); }
    furn.list.length = 0; furn.sig = ''; furn.theme = null;
  }
  function buildFurniture() {
    var NF = furnSet(), F = furn.found, A = active();
    if (!NF || !A || !A.kit) return;
    furn.theme = eff();
    ['bed', 'chair', 'radio', 'plant', 'lamp', 'star'].forEach(function (k) {
      var t = F[k], e = entry(k);
      if (!t || (e && e.target === t) || !NF[k]) return;
      if (e) furn.list.splice(furn.list.indexOf(e), 1);
      var repl = NF[k](A.kit);
      repl.name = 'Hand-drawn ' + k; repl.visible = false;
      t.add(repl);
      furn.list.push({ key: k, kind: 'children', target: t, repl: repl });
    });
    if (F.table && !entry('table') && NF.table) {
      var tr = NF.table(A.kit); tr.name = 'Hand-drawn table';
      A.group.add(tr);
      furn.list.push({ key: 'table', kind: 'meshes', target: F.table, repl: tr });
    }
    if (F.minis && !entry('minis')) furn.list.push({ key: 'minis', kind: 'self', target: F.minis, repl: null });
  }
  function syncMinis() {
    var e = entry('minis'), NF = furnSet(), A = active();
    if (!e || !NF || !NF.minis || !A || !window.NaiwaHost) return;
    var d = window.NaiwaHost.data(), b = (d && d.buildings) || {};
    var sig = [b.garden || 0, b.bakery || 0, b.gallery || 0].join(',');
    if (sig === furn.sig && e.repl) return;
    furn.sig = sig;
    if (e.repl && e.repl.parent) e.repl.parent.remove(e.repl);
    e.repl = NF.minis(A.kit, { garden: b.garden || 0, bakery: b.bakery || 0, gallery: b.gallery || 0 });
    e.repl.name = 'Hand-drawn miniatures';
    A.group.add(e.repl);
  }

  // ---------------------------------------------------------------- 找到游戏自己的房间外壳和地毯
  function findShell() {
    env = win = null;
    var ch = scene.children;
    for (var i = 0; i < ch.length; i++) {
      if (ch[i].name === 'Continuous room envelope') env = ch[i];
      else if (ch[i].name === 'Open window and forest') win = ch[i];
    }
    if (!rugMesh) {
      for (var j = 0; j < ch.length; j++) {
        var o = ch[j], gp = o.geometry && o.geometry.parameters;
        if (o.isMesh && gp && o.geometry.type === 'CylinderGeometry' && Math.abs(gp.radiusTop - 1.65) < 0.01 && o.position.y < 0.05) { rugMesh = o; break; }
      }
    }
  }

  function beforeRender(sc) {
    var A = active();
    if (broken || !A || !A.ready || swap.on) return;
    if (!env || env.parent !== sc || !win || win.parent !== sc) {
      var now = Date.now();
      if (now - findAt < 1000) return;
      findAt = now;
      findShell();
      if (!env || !win) return;
      if (!furn.off) { try { findFurniture(); buildFurniture(); } catch (e) { furnFail(e); } }
    }
    if (!furn.off && furn.theme !== eff()) { try { clearFurniture(); buildFurniture(); } catch (e) { furnFail(e); } }
    if (!env.visible) return;               // 洗澡间等场景正在用，不插手
    swap.on = true;
    env.visible = false;
    swap.winVis = win.visible;
    win.visible = false;
    A.group.visible = true;
    if (A.group.parent !== sc) sc.add(A.group);
    // 暖阳小窝的夜里：照奶蛙的灯暗一点（只在画小窝的这一下改，画完还原，别的场景不受影响）
    if (A.lightK != null && A.lightK < 0.995) {
      if (!lightList || lightScene !== sc || (stats.swaps % 300) === 0) { lightList = []; lightScene = sc; sc.traverse(function (o) { if (o.isLight) lightList.push(o); }); }
      for (var li = 0; li < lightList.length; li++) { swap.lights.push([lightList[li], lightList[li].intensity]); lightList[li].intensity *= A.lightK; }
    }
    if (sc.background && sc.background.isColor) { swap.bg = sc.background; sc.background = A.warm; }
    if (sc.fog && sc.fog.color) { swap.fog = sc.fog.color; sc.fog.color = A.warm; }
    if (rugMesh && A.rugTex && rugMesh.material && rugMesh.material.map !== A.rugTex) {
      rugMesh.material.map = A.rugTex;
      rugMesh.material.needsUpdate = true;
    }
    // 家具：藏起旧零件，显示手绘版本
    for (var i = 0; i < furn.list.length; i++) {
      var e = furn.list[i];
      var shown = false;
      if (e.kind === 'children') {
        var ch = e.target.children;
        for (var j = 0; j < ch.length; j++) { var c = ch[j]; if (c !== e.repl && c.visible) { c.visible = false; swap.hidden.push(c); } }
        e.repl.visible = true;
        shown = e.target.visible;
      } else if (e.kind === 'meshes') {
        var any = false;
        for (var k = 0; k < e.target.length; k++) { var m = e.target[k]; if (m.visible) { any = true; m.visible = false; swap.hidden.push(m); } }
        e.repl.visible = any;
        shown = any;
      }
      // 这件家具烘焙好的影子（暖阳小窝才有）：家具在场才显示
      if (A.shadows && A.shadows[e.key]) { var sl = A.shadows[e.key]; for (var s2 = 0; s2 < sl.length; s2++) sl[s2].visible = shown; }
      if (e.kind === 'self' && e.repl) {
        e.repl.visible = e.target.visible;
        if (e.target.visible) { e.target.visible = false; swap.hidden.push(e.target); }
      }
    }
    stats.swaps++;
  }
  // 0.10.180 小窝页（src/nest）：运镜和转奶蛙只改“这一帧画出来的样子”，要在房间自己的还原（转身平滑）之前先还原
  function nestRestore() { var N = window.NaiwaNest; if (N && N.restore) { try { N.restore(); } catch (e) {} } }
  function afterRender(sc) {
    nestRestore();
    turnRestore();
    doorRestore();
    if (!swap.on) return;
    swap.on = false;
    for (var i = 0; i < swap.hidden.length; i++) swap.hidden[i].visible = true;
    swap.hidden.length = 0;
    for (var li = 0; li < swap.lights.length; li++) swap.lights[li][0].intensity = swap.lights[li][1];
    swap.lights.length = 0;
    for (var j = 0; j < furn.list.length; j++) if (furn.list[j].kind === 'children') furn.list[j].repl.visible = false;
    env.visible = true;
    win.visible = swap.winVis;
    R.group.visible = false;
    if (S) S.group.visible = false;
    if (C) C.group.visible = false;
    if (swap.bg) { sc.background = swap.bg; swap.bg = null; }
    if (swap.fog) { sc.fog.color = swap.fog; swap.fog = null; }
  }
  function hook(sc) {
    if (hooked === sc) return;
    hooked = sc;
    var before = sc.onBeforeRender, after = sc.onAfterRender;
    sc.onBeforeRender = function () {
      try { beforeRender(sc); } catch (e) { fail(e); }
      return before.apply(this, arguments);
    };
    sc.onAfterRender = function () {
      var r = after.apply(this, arguments);
      try { afterRender(sc); } catch (e) { fail(e); }
      return r;
    };
  }

  // 家具出错只停用家具，房间外壳照常
  function furnFail(e) {
    try { console.warn('[room] furniture disabled:', e); } catch (x) {}
    furn.off = true;
    for (var i = 0; i < furn.list.length; i++) {
      var r = furn.list[i].repl;
      if (r) { r.visible = false; if (r.parent) r.parent.remove(r); }
    }
    furn.list.length = 0;
  }

  function tick(dt) {
    if (!R || !R.ready) return;
    dt = Math.min(0.1, Math.max(0, dt || 0));
    if (!furn.off) { try { syncMinis(); } catch (e) { furnFail(e); } }
    var clouds = R.clouds.concat(S ? S.clouds : [], C ? C.clouds : []);
    if (C && C.time) C.time(dt);
    for (var i = 0; i < clouds.length; i++) {
      var c = clouds[i];
      c.x += c.speed * dt;
      if (c.x > 4.8) c.x = -1.4;
      c.m.position.x = c.x;
    }
    var d = new Date(), h = d.getHours() % 12 + d.getMinutes() / 60, mi = d.getMinutes() + d.getSeconds() / 60;
    if (R.hands) {
      R.hands[0].rotation.z = -h / 12 * Math.PI * 2;
      R.hands[1].rotation.z = -mi / 60 * Math.PI * 2;
    }
  }

  // 0.10.169 调试：房间每帧脚本耗时（毫秒，平均 / 最大），NaiwaRoom.view() 里看
  var perf = { n: 0, sum: 0, max: 0 };
  function frame(dt, sc, cam, mdl, THREE) {
    var p0 = performance.now();
    try { frame0(dt, sc, cam, mdl, THREE); } finally { var pd = performance.now() - p0; perf.n++; perf.sum += pd; if (pd > perf.max && perf.n > 30) perf.max = pd; }
  }
  function frame0(dt, sc, cam, mdl, THREE) {
    if (broken || !sc || !THREE) return;
    if (!T) T = THREE;
    if (scene !== sc) { scene = sc; env = win = rugMesh = null; findAt = 0; }
    if (swap.on) afterRender(sc);           // 上一帧渲染中途出错没走到 onAfterRender 时，先还原
    nestRestore();
    if (!R) { R = makeRoom(); R.warm = new T.Color(WARM); }
    if (!S && window.NaiwaFurnitureSimple) { try { S = makeSimpleRoom(); } catch (e) { S = null; try { console.warn('[room] simple theme off:', e); } catch (x) {} } }
    hook(sc);
    if (R.group.parent !== sc) sc.add(R.group);
    if (S && S.group.parent !== sc) sc.add(S.group);
    if (!C && S) { try { C = makeCozyRoom(); } catch (e) { C = { failed: true, ready: false, clouds: [], group: new T.Group(), load: function () {} }; try { console.warn('[room] cozy theme off:', e); } catch (x) {} } }
    if (C && C.group.parent !== sc) sc.add(C.group);
    if (C && C.load && !C.ready && !C.failed) C.load();
    if (C && C.place && cam) { try { C.place(cam); } catch (e) { C.place = null; try { console.warn('[room] window view off:', e); } catch (x) {} } }
    tick(dt);
    // 奶蛙脚下的影子跟着它走
    if (C && C.charShadow && mdl) { C.charShadow.position.x = mdl.position.x; C.charShadow.position.z = mdl.position.z + 0.1; }
    try { turnRestore(); } catch (e) { turn.saved = null; }
    try { doorFrame(Math.min(0.05, Math.max(0, dt || 0)), cam, mdl); } catch (e) { doorAnim.dir = 0; doorAnim.k = 0; doorRestore(); }
    try { turnFrame(Math.min(0.1, Math.max(0, dt || 0)), mdl); } catch (e) { turn.saved = null; turn.q = null; }
    // 0.10.180 小窝页：在转身平滑之后接管镜头和奶蛙朝向（画完由 nestRestore 还原）
    var NN = window.NaiwaNest;
    if (NN && NN.frame) { try { NN.frame(Math.min(0.1, Math.max(0, dt || 0)), sc, cam, mdl, T); } catch (e) { try { console.warn('[room] nest frame', e); } catch (x) {} } }
  }

  function fail(e) {
    if (broken) return;
    broken = true;
    try { console.warn('[room] disabled:', e); } catch (x) {}
    try { if (swap.on && scene) afterRender(scene); } catch (x) {}
    try { if (R) R.group.visible = false; if (S) S.group.visible = false; if (C) C.group.visible = false; } catch (x) {}
    try { if (rugMesh && R && (rugMesh.material.map === R.rugTex || (S && rugMesh.material.map === S.rugTex) || (C && rugMesh.material.map === C.rugTex))) { rugMesh.material.map = null; rugMesh.material.needsUpdate = true; } } catch (x) {}
  }

  function hookFrame() {
    var NB = window.NaiwaBath;
    if (!NB || NB.__roomHooked) return !!(NB && NB.__roomHooked);
    var orig = NB.frame;
    NB.frame = function (dt, sc, cam, mdl, THREE) {
      orig.apply(this, arguments);
      try { frame(dt, sc, cam, mdl, THREE); } catch (e) { fail(e); }
    };
    NB.__roomHooked = true;
    return true;
  }

  window.NaiwaRoom = {
    version: '1.4.0',
    // 0.10.152 房间主题：NaiwaRoom.theme() 读，NaiwaRoom.theme('simple' | 'storybook') 换（存在本机，下一帧生效）
    themes: function () { return THEMES.slice(); },
    // 调试 / 预览：简约主题的家具工具箱（不加描边）
    simpleKit: function () { return !broken && S ? S.kit : null; },
    // 0.10.161 出门 / 回家：exit(秒, 完成回调) 跑向门出去；arrive(秒, 回调) 从门口跑回来；能播就返回 true（不是暖阳小窝时返回 false）
    exit: function (dur, done) { return doorStart(1, dur, done); },
    arrive: function (dur, done) { doorAnim.k = 1; return doorStart(-1, dur, done); },
    exitReset: function () { doorAnim.dir = 0; doorAnim.k = 0; doorAnim.done = null; doorRestore(); charPlay('Idle'); },
    door: function () { return +doorAnim.k.toFixed(2); },
    // 0.10.170 调试：出门 / 回家这一帧奶蛙画在哪、朝哪（[x, z, yaw]）
    doorPose: function () { return doorAnim.k > 0 ? doorAnim.pose : null; },
    // 0.10.169 调试：转身平滑用过几帧、追过的最大角度（弧度）
    turns: function (reset) { var m = turn.mdl, yw = function (q) { return q ? +(2 * Math.atan2(q.y, q.w)).toFixed(3) : null; }; var r = { frames: turn.n, maxGap: +turn.max.toFixed(2), game: m ? yw(turn.saved || m.quaternion) : null, shown: yw(turn.q), x: m ? +m.position.x.toFixed(3) : null, z: m ? +m.position.z.toFixed(3) : null }; if (reset) { turn.n = 0; turn.max = 0; } return r; },
    cam: function () { return C && C.cam; },
    // 0.10.169 调试：窗景盒各部分是否建好
    view: function () { return C && C.viewInfo ? C.viewInfo() : null; },
    // 昼夜调试：time(21.5) 固定在晚上九点半，time(null) 回到真实时间；aurora(true/false/null)
    time: function (h) { if (arguments.length) timeForce = h == null ? null : Math.max(0, Math.min(24, +h)); return C && C.sky ? +C.sky.h.toFixed(2) : timeForce; },
    aurora: function (v) { if (arguments.length) auroraForce = v == null ? null : !!v; return C && C.sky ? +C.sky.aur.toFixed(2) : 0; },
    theme: function (v) {
      if (v != null && THEMES.indexOf(v) >= 0 && v !== theme) {
        theme = v;
        try { localStorage.setItem(THEME_KEY, v); } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('naiwa-room-theme', { detail: v })); } catch (e) {}
      }
      return theme;
    },
    calm: function (v) { if (v != null) CALM.value = +v; return CALM.value; },
    // 调试：NaiwaRoom.state()；NaiwaRoom.off() 回到旧房间（本次打开有效）
    state: function () {
      return {
        broken: broken, ready: !!(R && R.ready), failed: !!(R && R.failed), pending: R ? R.pending : -1, shell: !!(env && win), rug: !!rugMesh,
        furniture: furn.off ? 'off' : furn.list.map(function (e) { return e.key + (e.kind === 'meshes' ? '(' + e.target.length + ')' : ''); }).join(','),
        minis: furn.sig, swaps: stats.swaps, loaded: stats.loaded, theme: theme, using: R ? eff() : '', cozy: stats.cozy || '', cozySource: stats.cozySource || ''
      };
    },
    off: function () { fail('off'); },
    // 手绘工具箱（贴图都加载好以后才给）：浴室 bathroom.js、宠物 pets-models.js 用它
    kit: function () { return !broken && R && R.ready && R.kit ? R.kit : null; },
    // 这一帧是不是正在画小窝（房间模块临时藏起了原来的外壳）：宠物模块据此决定要不要显示
    swapping: function () { return swap.on; },
    // 0.10.180 小窝页：当前在用的房间组（装扮小家的软装挂在这里，跟着房间一起显示 / 隐藏）、游戏自己的家具组、原来的圆地毯
    group: function () { var A = active(); return !broken && A && A.ready ? A.group : null; },
    furniture: function () { return furn.found; },
    rug: function () { return rugMesh; },
    tint: function () { return C && eff() === 'cozy' && C.tintColor ? C.tintColor : null; },
    using: function () { return R ? eff() : ''; }
  };
  if (!hookFrame()) {
    if (window.NaiwaHost) window.NaiwaHost.when(function () { hookFrame(); });
    var tries = 0, iv = setInterval(function () { if (hookFrame() || ++tries > 100) clearInterval(iv); }, 100);
  }
})();
