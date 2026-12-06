/* 奶蛙小窝 0.10.180 · NaiwaNestDecor：装扮小家的主题软装（3D，程序画）
 *
 * 五个摆放位：窗帘 curtain、地毯 rug、彩旗 bunting、床头灯 lamp、坐墩 pouf；三套主题 astro / bake / picnic。
 * 软装挂在房间模块当前的房间组上（NaiwaRoom.group()），跟着小窝一起显示，洗澡间、小院、跑酷都看不到。
 * 只加东西，不改游戏自己的家具；摇椅轻轻晃是“画之前转一下、画完转回去”（pre / post），游戏逻辑读到的还是原来的朝向。
 *
 * 位置都按房间坐标（和 art/make_cozy_room.py 一致）：
 *   窗 x 0.2–3.4、y 3.1–6.4，原窗帘在 x -0.36 / 3.96（宽 1.0，z -3.05），窗帘杆 y 7.26；后墙 z -3.28；左墙 x -4.925；
 *   原圆地毯中心 (0.15, 0.25) 半径 1.65；左后矮柜顶面 y≈1.28（音响在 x -3.02）。
 *
 * 0.10.181：做过的软装按 id 常驻，收起只是藏着，再摆上是同一份（不重画贴图、不重建、不重新编译）；
 *   prewarm(ids, 优先级) 在后台分帧把整套主题先做好、编译、1×1 预渲染，卡片缩略图一并画好；星尘精灵放回池子复用。
 */
(function () {
  'use strict';
  if (window.NaiwaNestDecor) return;
  var T = null, root = null, parentNow = null;
  var pieces = {};            // slot -> { id, group, pop, mats:[], glow, pool, flags }
  var texCache = {}, thumbCache = {};
  var allMats = [];
  var sparks = [], sparkTex = null, glowTex = null;
  var lamp = { on: true, k: 1, origGlow: null };
  var rock = { t: -1, saved: null, obj: null, q: null };
  var clock = 0;

  var POS = {
    curtainL: [-0.36, -2.9], curtainR: [3.96, -2.9], curtainY: [2.62, 7.2],
    rug: [0.15, 0.026, 0.25],
    bunting: { x0: -4.72, x1: -1.1, y: 7.32, sag: 0.62, z: -3.18 },
    lamp: [-2.6, 1.28, -2.86],
    pouf: [-1.75, 0, -2.3]
  };

  // ---------------------------------------------------------------- 小工具
  function canvas(w, h, draw) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    // 0.10.181：纯 CPU 画布。浏览器默认把大一点的 2D 画布交给显卡，卡片缩略图 toDataURL 时要从显卡读回，
    // 得等显卡把前面排队的活（刚预渲染的软装）干完，真显卡上实测一次卡 100~150 毫秒；画出来的内容不变
    var g = c.getContext('2d', { willReadFrequently: true }); draw(g, w, h); return c;
  }
  function ctex(key, w, h, draw, rep) {
    if (texCache[key]) return texCache[key];
    var t = new T.CanvasTexture(canvas(w, h, draw));
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    texCache[key] = t;
    return t;
  }
  function radial(stops) {
    var t = new T.CanvasTexture(canvas(128, 128, function (g) {
      var gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }));
    t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  var LIGHT = null;
  // 顶点明暗：和烘焙房间一样的柔和受光（左上偏前），不用实时灯，夜里由材质颜色乘房间的夜色
  function shade(geo, hex, lift) {
    if (!LIGHT) LIGHT = new T.Vector3(-0.35, 0.85, 0.55).normalize();
    var n = geo.attributes.normal, cnt = geo.attributes.position.count, col = new Float32Array(cnt * 3);
    var c = new T.Color(hex == null ? 0xffffff : hex), v = new T.Vector3();
    for (var i = 0; i < cnt; i++) {
      v.fromBufferAttribute(n, i);
      var k = 0.7 + 0.3 * Math.max(0, v.dot(LIGHT)) + 0.06 * v.z + (lift || 0);
      col[i * 3] = Math.min(1, c.r * k); col[i * 3 + 1] = Math.min(1, c.g * k); col[i * 3 + 2] = Math.min(1, c.b * k);
    }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    return geo;
  }
  function mat(opts) {
    var m = new T.MeshBasicMaterial(opts);
    m.userData.nestTint = true;
    allMats.push(m);
    return m;
  }
  function mesh(geo, hex, opts) {
    var o = { vertexColors: true }; for (var k in opts) if (k !== 'lift') o[k] = opts[k];
    return new T.Mesh(shade(geo, hex, opts && opts.lift), mat(o));
  }
  function put(parent, obj, x, y, z, rx, ry, rz) {
    obj.position.set(x || 0, y || 0, z || 0);
    if (rx || ry || rz) obj.rotation.set(rx || 0, ry || 0, rz || 0);
    parent.add(obj); return obj;
  }
  function star5(g, cx, cy, r, fill) {
    g.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = fill; g.fill();
  }
  function sparkle(g, cx, cy, r, fill) {   // 十字星
    g.beginPath();
    g.moveTo(cx, cy - r); g.quadraticCurveTo(cx + r * 0.16, cy - r * 0.16, cx + r, cy);
    g.quadraticCurveTo(cx + r * 0.16, cy + r * 0.16, cx, cy + r);
    g.quadraticCurveTo(cx - r * 0.16, cy + r * 0.16, cx - r, cy);
    g.quadraticCurveTo(cx - r * 0.16, cy - r * 0.16, cx, cy - r);
    g.fillStyle = fill; g.fill();
  }
  function rnd(seed) { var s = seed || 1; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

  // ---------------------------------------------------------------- 画布图案
  var PAINT = {
    curtain: {
      astro: function (g, w, h) {
        var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2d3787'); gr.addColorStop(1, '#1c2258');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        var R = rnd(7);
        g.strokeStyle = 'rgba(241,212,142,.55)'; g.lineWidth = 2.2;
        for (var i = 0; i < 4; i++) { g.beginPath(); g.ellipse(w * 0.5, 120 + i * 230, w * 0.62, 46 + i * 6, -0.28 + i * 0.16, 0, Math.PI * 2); g.stroke(); }
        for (var j = 0; j < 46; j++) { var x = R() * w, y = R() * h * 0.92; sparkle(g, x, y, 3 + R() * 6, R() < 0.7 ? '#f6dc9c' : '#ffffff'); }
        for (var k = 0; k < 3; k++) {          // 月牙
          var mx = 50 + k * 70 + R() * 30, my = 180 + k * 300;
          g.fillStyle = '#f3d48c'; g.beginPath(); g.arc(mx, my, 15, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#25307a'; g.beginPath(); g.arc(mx + 7, my - 4, 13, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#e9c878'; g.fillRect(0, h - 34, w, 8);
        for (var f = 0; f < w; f += 12) { g.fillStyle = f % 24 ? '#f6dc9c' : '#d8b261'; g.fillRect(f, h - 26, 6, 26); }
      },
      bake: function (g, w, h) {
        g.fillStyle = '#fff5e8'; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(246,168,186,.32)';
        for (var x = 0; x < w; x += 48) g.fillRect(x, 0, 22, h);
        for (var y = 0; y < h; y += 48) g.fillRect(0, y, w, 22);
        var R = rnd(3);
        for (var i = 0; i < 18; i++) {           // 小樱桃
          var cx = R() * w, cy = R() * (h - 80);
          g.strokeStyle = '#6f9a54'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(cx + 6, cy - 14, cx + 10, cy - 18); g.stroke();
          g.fillStyle = '#e2445f'; g.beginPath(); g.arc(cx, cy + 4, 6, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(cx - 2, cy + 2, 2, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#ffffff';
        for (var s = 0; s < w + 20; s += 20) { g.beginPath(); g.arc(s, h - 30, 11, 0, Math.PI); g.fill(); }
        g.fillStyle = '#f2a8b8'; g.fillRect(0, h - 44, w, 6);
      },
      picnic: function (g, w, h) {
        g.fillStyle = '#e7f6df'; g.fillRect(0, 0, w, h);
        var R = rnd(11);
        for (var i = 0; i < 40; i++) {
          var cx = R() * w, cy = R() * (h - 60), r = 7 + R() * 6;
          if (R() < 0.35) { g.fillStyle = '#9cc98a'; g.beginPath(); g.ellipse(cx, cy, r * 0.9, r * 0.4, R() * 3, 0, Math.PI * 2); g.fill(); continue; }
          g.fillStyle = R() < 0.25 ? '#ffd7e2' : '#ffffff';
          for (var p = 0; p < 6; p++) { var a = p * Math.PI / 3; g.beginPath(); g.ellipse(cx + Math.cos(a) * r * 0.7, cy + Math.sin(a) * r * 0.7, r * 0.5, r * 0.28, a, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#f6c33d'; g.beginPath(); g.arc(cx, cy, r * 0.32, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#f6c27a'; g.fillRect(0, h - 30, w, 14);
        g.fillStyle = '#ffffff'; for (var d = 6; d < w; d += 16) { g.beginPath(); g.arc(d, h - 23, 3, 0, Math.PI * 2); g.fill(); }
      }
    },
    valance: {
      astro: ['#232b72', '#f1d48e'], bake: ['#ffffff', '#f4a3b4'], picnic: ['#f6c27a', '#ffffff']
    },
    rug: {
      astro: function (g, w, h) {
        var c = w / 2;
        g.fillStyle = '#1f2763'; g.beginPath(); g.arc(c, c, c - 4, 0, Math.PI * 2); g.fill();
        var gr = g.createRadialGradient(c, c, 0, c, c, c); gr.addColorStop(0, 'rgba(110,120,220,.5)'); gr.addColorStop(1, 'rgba(110,120,220,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(c, c, c - 6, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#efcf86'; g.lineWidth = 6; g.beginPath(); g.arc(c, c, c - 18, 0, Math.PI * 2); g.stroke();
        g.lineWidth = 2.5; g.beginPath(); g.arc(c, c, c - 30, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(c, c, c * 0.52, 0, Math.PI * 2); g.stroke();
        g.beginPath(); g.arc(c, c, c * 0.3, 0, Math.PI * 2); g.stroke();
        for (var i = 0; i < 72; i++) {           // 刻度
          var a = i / 72 * Math.PI * 2, r0 = c - 30, r1 = r0 - (i % 6 ? 8 : 18);
          g.lineWidth = i % 6 ? 1.6 : 3; g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); g.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1); g.stroke();
        }
        for (var k = 0; k < 12; k++) {           // 十二个小星座点
          var b = (k + 0.5) / 12 * Math.PI * 2, rr = c * 0.7;
          sparkle(g, c + Math.cos(b) * rr, c + Math.sin(b) * rr, k % 3 ? 8 : 13, k % 3 ? '#f6dc9c' : '#ffffff');
        }
        g.strokeStyle = 'rgba(239,207,134,.7)'; g.lineWidth = 2;
        for (var s = 0; s < 4; s++) { var q = s * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.moveTo(c + Math.cos(q) * c * 0.3, c + Math.sin(q) * c * 0.3); g.lineTo(c + Math.cos(q) * c * 0.52, c + Math.sin(q) * c * 0.52); g.stroke(); }
        g.fillStyle = '#f3d48c'; g.beginPath(); g.arc(c, c, c * 0.17, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#1f2763'; g.beginPath(); g.arc(c + c * 0.07, c - c * 0.04, c * 0.15, 0, Math.PI * 2); g.fill();
        for (var d = 0; d < 90; d++) { var e = d / 90 * Math.PI * 2; g.fillStyle = d % 2 ? '#f6dc9c' : '#d4ad5c'; g.beginPath(); g.arc(c + Math.cos(e) * (c - 8), c + Math.sin(e) * (c - 8), 3, 0, Math.PI * 2); g.fill(); }
      },
      bake: function (g, w, h) {
        var c = w / 2;
        g.fillStyle = '#f7a9bb';                 // 花边奶油
        for (var i = 0; i < 24; i++) { var a = i / 24 * Math.PI * 2; g.beginPath(); g.arc(c + Math.cos(a) * (c - 26), c + Math.sin(a) * (c - 26), 24, 0, Math.PI * 2); g.fill(); }
        g.beginPath(); g.arc(c, c, c - 26, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff4e4'; g.beginPath(); g.arc(c, c, c - 48, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.beginPath(); g.arc(c, c, c - 40, 0, Math.PI * 2); g.stroke();
        g.fillStyle = '#ffd6df'; g.beginPath(); g.arc(c, c, c * 0.42, 0, Math.PI * 2); g.fill();
        for (var k = 0; k < 10; k++) {           // 草莓
          var b = k / 10 * Math.PI * 2, rr = c * 0.62, x = c + Math.cos(b) * rr, y = c + Math.sin(b) * rr;
          g.fillStyle = '#e2445f'; g.beginPath(); g.moveTo(x, y + 16); g.bezierCurveTo(x - 20, y + 2, x - 14, y - 14, x, y - 10); g.bezierCurveTo(x + 14, y - 14, x + 20, y + 2, x, y + 16); g.fill();
          g.fillStyle = '#6fb15a'; g.beginPath(); g.ellipse(x, y - 11, 9, 4, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#ffe9a8'; for (var s = 0; s < 5; s++) { g.beginPath(); g.arc(x - 6 + (s % 3) * 6, y - 2 + Math.floor(s / 3) * 7, 1.6, 0, Math.PI * 2); g.fill(); }
        }
        var R = rnd(5); for (var d = 0; d < 40; d++) { var e = R() * Math.PI * 2, r2 = R() * c * 0.38; g.fillStyle = ['#8fd3c4', '#ffe08a', '#b9a4f0', '#ffffff'][d % 4]; g.save(); g.translate(c + Math.cos(e) * r2, c + Math.sin(e) * r2); g.rotate(R() * 3); g.fillRect(-5, -1.6, 10, 3.2); g.restore(); }
      },
      picnic: function (g, w, h) {
        var r = 40;
        g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect ? g.roundRect(6, 6, w - 12, h - 12, r) : g.rect(6, 6, w - 12, h - 12); g.fill();
        g.save(); g.beginPath(); g.roundRect ? g.roundRect(6, 6, w - 12, h - 12, r) : g.rect(6, 6, w - 12, h - 12); g.clip();
        g.fillStyle = 'rgba(233,96,96,.55)';
        for (var x = 6; x < w; x += 56) g.fillRect(x, 0, 28, h);
        for (var y = 6; y < h; y += 56) g.fillRect(0, y, w, 28);
        g.restore();
        g.strokeStyle = '#ffffff'; g.lineWidth = 10; g.beginPath(); g.roundRect ? g.roundRect(30, 30, w - 60, h - 60, 24) : g.rect(30, 30, w - 60, h - 60); g.stroke();
        var R = rnd(9);
        for (var i = 0; i < 26; i++) {          // 边上的小雏菊
          var t = i / 26, px, py;
          if (t < 0.25) { px = 30 + t * 4 * (w - 60); py = 30; } else if (t < 0.5) { px = w - 30; py = 30 + (t - 0.25) * 4 * (h - 60); }
          else if (t < 0.75) { px = w - 30 - (t - 0.5) * 4 * (w - 60); py = h - 30; } else { px = 30; py = h - 30 - (t - 0.75) * 4 * (h - 60); }
          g.fillStyle = '#ffffff'; for (var p = 0; p < 5; p++) { var a = p * Math.PI * 0.4 + R(); g.beginPath(); g.ellipse(px + Math.cos(a) * 7, py + Math.sin(a) * 7, 7, 4, a, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#f6c33d'; g.beginPath(); g.arc(px, py, 4.5, 0, Math.PI * 2); g.fill();
        }
      }
    },
    flags: {
      astro: function (g, i, x, y, s) {
        g.fillStyle = '#26307a'; g.beginPath(); g.arc(x, y, s * 0.42, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#efcf86'; g.lineWidth = s * 0.05; g.stroke();
        var ph = [0.15, 0.35, 0.5, 0.75, 1, 0.75, 0.5][i % 7];   // 月相
        g.save(); g.beginPath(); g.arc(x, y, s * 0.3, 0, Math.PI * 2); g.clip();
        g.fillStyle = '#f6dc9c'; g.beginPath(); g.arc(x, y, s * 0.3, 0, Math.PI * 2); g.fill();
        if (ph < 1) { g.fillStyle = '#26307a'; g.beginPath(); g.arc(x - s * 0.6 * ph - s * 0.02, y, s * 0.3, 0, Math.PI * 2); g.fill(); }
        g.restore();
        sparkle(g, x, y + s * 0.6, s * 0.12, '#f6dc9c');
      },
      bake: function (g, i, x, y, s) {
        if (i % 2) {   // 饼干
          g.fillStyle = '#e3b06b'; g.beginPath(); g.arc(x, y, s * 0.36, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#c48848'; g.lineWidth = s * 0.04; g.stroke();
          g.fillStyle = '#6b4329'; [[-.12, -.1], [.12, -.05], [0, .14], [-.15, .12], [.15, .15]].forEach(function (p) { g.beginPath(); g.arc(x + p[0] * s, y + p[1] * s, s * 0.04, 0, Math.PI * 2); g.fill(); });
        } else {       // 甜甜圈
          g.fillStyle = '#f0c48a'; g.beginPath(); g.arc(x, y, s * 0.4, 0, Math.PI * 2); g.fill();
          g.fillStyle = ['#f7a9bb', '#b9a4f0', '#8fd3c4'][(i / 2) % 3]; g.beginPath(); g.arc(x, y - s * 0.02, s * 0.34, 0, Math.PI * 2); g.fill();
          var R = rnd(i + 3); for (var k = 0; k < 9; k++) { var a = R() * Math.PI * 2, r = s * (0.18 + R() * 0.12); g.fillStyle = ['#ffffff', '#ffe08a', '#e2445f'][k % 3]; g.save(); g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); g.rotate(R() * 3); g.fillRect(-s * 0.04, -s * 0.012, s * 0.08, s * 0.024); g.restore(); }
          g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, s * 0.12, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over';
        }
      },
      picnic: function (g, i, x, y, s) {
        var col = ['#f6c27a', '#a8dcc4', '#f7b2c4'][i % 3];
        g.fillStyle = col; g.beginPath(); g.moveTo(x - s * 0.36, y - s * 0.42); g.lineTo(x + s * 0.36, y - s * 0.42); g.lineTo(x, y + s * 0.42); g.closePath(); g.fill();
        g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.45)';
        for (var k = -4; k < 5; k++) { g.fillRect(x + k * s * 0.12, y - s * 0.5, s * 0.05, s); g.fillRect(x - s * 0.5, y + k * s * 0.12, s, s * 0.05); }
        g.restore();
        g.fillStyle = '#ffffff'; for (var p = 0; p < 5; p++) { var a = p * Math.PI * 0.4; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.08, y - s * 0.12 + Math.sin(a) * s * 0.08, s * 0.07, s * 0.04, a, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#f6c33d'; g.beginPath(); g.arc(x, y - s * 0.12, s * 0.045, 0, Math.PI * 2); g.fill();
      }
    }
  };
  var COLORS = {
    astro: { lampBase: 0xe8c77a, lampTop: 0xc9d6ff, glow: 0xb9c6ff, pouf: 0x2a3386, poufTrim: 0xf1d48e, string: 0xe8c77a },
    bake: { lampBase: 0xf5b3c2, lampTop: 0xfff3e0, glow: 0xffd3a8, pouf: 0xf8e0b8, poufTrim: 0xfff8ec, string: 0xffffff },
    picnic: { lampBase: 0xd7a868, lampTop: 0xfff2c2, glow: 0xffe1a0, pouf: 0xd9b27a, poufTrim: 0xffffff, string: 0xb98a55 }
  };

  // ---------------------------------------------------------------- 各件的 3D 造型
  var BUILD = {
    curtain: function (theme) {
      var g = new T.Group(), tex = ctex('cur-' + theme, 256, 512, PAINT.curtain[theme]);
      var H = POS.curtainY[1] - POS.curtainY[0];
      [POS.curtainL, POS.curtainR].forEach(function (p, side) {
        var geo = new T.PlaneGeometry(1.22, H, 28, 8), pos = geo.attributes.position, cols = new Float32Array(pos.count * 3);
        for (var i = 0; i < pos.count; i++) {
          var x = pos.getX(i), y = pos.getY(i), u = x / 1.22 + 0.5, v = y / H + 0.5;
          var ph = u * Math.PI * 2 * 4.2 + side;
          var gather = 1 - 0.16 * Math.pow(1 - v, 1.6) * Math.max(0, Math.sin(v * 3.1)) ;   // 下半段轻轻收一点
          pos.setX(i, x * gather);
          pos.setZ(i, Math.sin(ph) * 0.06);
          var k = 0.8 + 0.2 * Math.cos(ph);
          cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = k;
        }
        geo.setAttribute('color', new T.BufferAttribute(cols, 3));
        geo.computeVertexNormals();
        var m = new T.Mesh(geo, mat({ map: tex, vertexColors: true, side: T.DoubleSide }));
        put(g, m, p[0], POS.curtainY[0] + H / 2, p[1]);
      });
      // 扇贝帷幔，挡住窗帘杆
      var vc = PAINT.valance[theme];
      var vt = ctex('val-' + theme, 512, 64, function (c, w, h) {
        c.clearRect(0, 0, w, h);
        c.fillStyle = vc[0]; c.fillRect(0, 0, w, h * 0.55);
        for (var x = 0; x < w + 32; x += 32) { c.beginPath(); c.arc(x + 16, h * 0.55, 16, 0, Math.PI); c.fill(); }
        c.fillStyle = vc[1]; c.fillRect(0, h * 0.18, w, 4);
        for (var y = 0; y < w; y += 32) { c.beginPath(); c.arc(y + 16, h * 0.66, 3.2, 0, Math.PI * 2); c.fill(); }
      });
      vt.wrapS = T.RepeatWrapping; vt.repeat.set(3, 1);
      var vg = new T.PlaneGeometry(5.9, 0.6, 30, 1), vp = vg.attributes.position;
      for (var j = 0; j < vp.count; j++) vp.setZ(j, Math.sin(vp.getX(j) * 2.2) * 0.04);
      vg.computeVertexNormals();
      var vm = new T.Mesh(shade(vg, 0xffffff, 0.08), mat({ map: vt, vertexColors: true, transparent: true, alphaTest: 0.4, side: T.DoubleSide }));
      put(g, vm, 1.8, 7.2, -2.84);
      return g;
    },
    rug: function (theme) {
      var g = new T.Group(), tex = ctex('rug-' + theme, 512, theme === 'picnic' ? 384 : 512, PAINT.rug[theme]);
      var geo = theme === 'picnic' ? new T.PlaneGeometry(4.2, 3.15) : new T.CircleGeometry(2.05, 64);
      geo.rotateX(-Math.PI / 2);
      var m = new T.Mesh(shade(geo, 0xffffff, 0.06), mat({ map: tex, vertexColors: true, transparent: true, alphaTest: 0.35,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      m.renderOrder = 1;
      put(g, m, POS.rug[0], POS.rug[1], POS.rug[2], 0, theme === 'picnic' ? 0.08 : 0, 0);
      return g;
    },
    bunting: function (theme) {
      var g = new T.Group(), B = POS.bunting, C = COLORS[theme];
      var pts = [], N = 7;
      for (var i = 0; i <= 20; i++) { var t = i / 20; pts.push(new T.Vector3(B.x0 + (B.x1 - B.x0) * t, B.y - B.sag * 4 * t * (1 - t), B.z)); }
      var curve = new T.CatmullRomCurve3(pts);
      put(g, mesh(new T.TubeGeometry(curve, 40, 0.016, 6, false), C.string), 0, 0, 0);
      [B.x0, B.x1].forEach(function (x) { put(g, mesh(new T.SphereGeometry(0.06, 10, 8), C.string), x, B.y, B.z + 0.02); });
      var S = 160, atlas = ctex('flag-' + theme, S * N, S + 40, function (c) {
        c.clearRect(0, 0, S * N, S + 40);
        for (var k = 0; k < N; k++) PAINT.flags[theme](c, k, k * S + S / 2, S / 2, S);
      });
      var flags = [];
      for (var f = 0; f < N; f++) {
        var t2 = (f + 0.5) / N, p = curve.getPoint(t2);
        var geo = new T.PlaneGeometry(0.62, 0.62 * (S + 40) / S), uv = geo.attributes.uv;
        for (var q = 0; q < uv.count; q++) uv.setX(q, (f + uv.getX(q)) / N);
        geo.translate(0, -0.62 * (S + 40) / S / 2 + 0.02, 0);
        var piv = new T.Group();
        var fm = new T.Mesh(shade(geo, 0xffffff, 0.12), mat({ map: atlas, vertexColors: true, transparent: true, alphaTest: 0.4, side: T.DoubleSide }));
        piv.add(fm);
        put(g, piv, p.x, p.y, p.z + 0.03);
        flags.push(piv);
      }
      g.userData.flags = flags;
      return g;
    },
    lamp: function (theme) {
      var g = new T.Group(), C = COLORS[theme], top;
      if (theme === 'astro') {
        put(g, mesh(new T.CylinderGeometry(0.26, 0.3, 0.08, 28), C.lampBase), 0, 0.04, 0);
        put(g, mesh(new T.CylinderGeometry(0.035, 0.05, 0.5, 12), C.lampBase), 0, 0.33, 0);
        put(g, mesh(new T.TorusGeometry(0.16, 0.02, 8, 28), C.lampBase), 0, 0.6, 0, Math.PI / 2, 0, 0);
        top = mesh(new T.OctahedronGeometry(0.26, 0).scale(1, 1.55, 1), C.lampTop, { transparent: true, opacity: 0.92, lift: 0.2 });
        put(g, top, 0, 0.98, 0);
        var moon = mesh(new T.TorusGeometry(0.17, 0.035, 8, 24, Math.PI * 1.3), 0xf6dc9c);
        put(g, moon, 0.0, 1.5, 0, 0, 0, 2.4);
      } else if (theme === 'bake') {
        put(g, mesh(new T.CylinderGeometry(0.3, 0.22, 0.38, 20, 1, true), C.lampBase, { side: T.DoubleSide }), 0, 0.19, 0);
        for (var i = 0; i < 10; i++) { var a = i / 10 * Math.PI * 2; put(g, mesh(new T.BoxGeometry(0.03, 0.38, 0.03), 0xffffff), Math.cos(a) * 0.265, 0.19, Math.sin(a) * 0.265, 0, -a, Math.cos(a) * 0.2); }
        top = mesh(new T.SphereGeometry(0.34, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.62).scale(1, 0.85, 1), C.lampTop, { transparent: true, opacity: 0.95, lift: 0.18 });
        put(g, top, 0, 0.36, 0);
        put(g, mesh(new T.SphereGeometry(0.08, 14, 10), 0xe2445f), 0, 0.68, 0);
        put(g, mesh(new T.TorusGeometry(0.29, 0.06, 10, 28), 0xffffff), 0, 0.42, 0, Math.PI / 2, 0, 0);
      } else {
        put(g, mesh(new T.CylinderGeometry(0.3, 0.24, 0.32, 18), C.lampBase), 0, 0.16, 0);
        for (var w = 0; w < 4; w++) put(g, mesh(new T.TorusGeometry(0.285 - w * 0.015, 0.018, 6, 24), 0xb98a55), 0, 0.05 + w * 0.08, 0, Math.PI / 2, 0, 0);
        put(g, mesh(new T.TorusGeometry(0.28, 0.025, 8, 24, Math.PI), 0xb98a55), 0, 0.32, 0);
        top = mesh(new T.SphereGeometry(0.16, 18, 12), C.lampTop, { transparent: true, opacity: 0.95, lift: 0.25 });
        put(g, top, 0, 0.42, 0);
        [[0.18, 0.36, 0.06, 0xffffff], [-0.16, 0.36, 0.1, 0xffd7e2], [0.02, 0.38, -0.18, 0xffffff], [-0.05, 0.36, 0.2, 0xf6c33d]].forEach(function (f) {
          put(g, mesh(new T.SphereGeometry(0.07, 10, 8).scale(1, 0.6, 1), f[3]), f[0], f[1], f[2]);
        });
      }
      g.userData.top = top;
      var glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: C.glow, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false }));
      glow.scale.set(1.5, 1.5, 1); glow.position.copy(top.position); glow.renderOrder = 6;
      g.add(glow);
      var pool = new T.Mesh(new T.PlaneGeometry(3.4, 3.0), new T.MeshBasicMaterial({ map: glowTex, color: C.glow, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false }));
      pool.position.set(0, top.position.y - 0.2, -0.34); pool.renderOrder = 2;
      g.add(pool);
      g.userData.glow = glow; g.userData.pool = pool;
      g.position.set(POS.lamp[0], POS.lamp[1], POS.lamp[2]);
      var holder = new T.Group(); holder.add(g); g.position.set(0, 0, 0); holder.position.set(POS.lamp[0], POS.lamp[1], POS.lamp[2]);
      holder.userData = g.userData;
      return holder;
    },
    pouf: function (theme) {
      var g = new T.Group(), C = COLORS[theme];
      if (theme === 'astro') {
        put(g, mesh(new T.CylinderGeometry(0.58, 0.55, 0.52, 32), C.pouf), 0, 0.3, 0);
        put(g, mesh(new T.SphereGeometry(0.58, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 1), C.pouf, { lift: 0.08 }), 0, 0.56, 0);
        put(g, mesh(new T.TorusGeometry(0.575, 0.035, 8, 40), C.poufTrim), 0, 0.56, 0, Math.PI / 2, 0, 0);
        put(g, mesh(new T.TorusGeometry(0.55, 0.03, 8, 40), C.poufTrim), 0, 0.06, 0, Math.PI / 2, 0, 0);
        var sh = new T.Shape(); for (var i = 0; i < 10; i++) { var a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.09 : 0.21; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
        var sg = new T.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 });
        put(g, mesh(sg, C.poufTrim, { lift: 0.15 }), 0, 0.75, 0.02, -Math.PI / 2, 0, 0);
      } else if (theme === 'bake') {
        [[0, 0.24, 0, 0.6, 0.42], [0, 0.58, 0, 0.46, 0.34], [0, 0.82, 0, 0.26, 0.22]].forEach(function (b, i) {
          put(g, mesh(new T.SphereGeometry(1, 28, 16).scale(b[3], b[4], b[3]), i === 2 ? 0xfffaf2 : C.pouf, { lift: i * 0.05 }), b[0], b[1], b[2]);
        });
        var R = rnd(4); for (var s = 0; s < 22; s++) { var a2 = R() * Math.PI * 2, y = 0.3 + R() * 0.5, rr = 0.58 - (y - 0.3) * 0.5; put(g, mesh(new T.SphereGeometry(0.025, 6, 5), 0xffffff), Math.cos(a2) * rr, y, Math.sin(a2) * rr); }
      } else {
        put(g, mesh(new T.CylinderGeometry(0.6, 0.56, 0.36, 28), C.pouf), 0, 0.18, 0);
        for (var w = 0; w < 4; w++) put(g, mesh(new T.TorusGeometry(0.585 - w * 0.01, 0.022, 6, 32), 0xb98a55), 0, 0.04 + w * 0.1, 0, Math.PI / 2, 0, 0);
        put(g, mesh(new T.CylinderGeometry(0.52, 0.55, 0.14, 28), 0xfff6e8, { lift: 0.06 }), 0, 0.42, 0);
        for (var p = 0; p < 6; p++) { var a3 = p * Math.PI / 3; put(g, mesh(new T.SphereGeometry(0.1, 10, 8).scale(1, 0.4, 0.6), 0xffffff), Math.cos(a3) * 0.14, 0.5, Math.sin(a3) * 0.14, 0, -a3, 0); }
        put(g, mesh(new T.SphereGeometry(0.07, 10, 8), 0xf6c33d), 0, 0.52, 0);
      }
      // 软影子
      var shadow = new T.Mesh(new T.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: shadowTex(), color: 0x6a4424, transparent: true, opacity: 0.28, depthWrite: false }));
      shadow.position.y = 0.012; shadow.renderOrder = 1; g.add(shadow);
      g.position.set(POS.pouf[0], POS.pouf[1], POS.pouf[2]);
      return g;
    }
  };
  var _shadow = null;
  function shadowTex() { return _shadow || (_shadow = radial([[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']])); }

  // ---------------------------------------------------------------- 星尘
  function starTex() {
    var t = new T.CanvasTexture(canvas(64, 64, function (g) {
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,246,210,.7)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      sparkle(g, 32, 32, 30, 'rgba(255,255,255,.95)');
    }));
    t.colorSpace = T.SRGBColorSpace; return t;
  }
  // 0.10.181：星尘精灵用完放回池子里再用（以前每颗用完就销毁材质：全部销毁后着色器也被释放，下一次撒星尘又要重新编译）
  var sparkPool = [];
  function burst(center, color, n) {
    if (!root) return;
    if (!sparkTex) sparkTex = starTex();
    for (var i = 0; i < (n || 22); i++) {
      var s = sparkPool.pop() || new T.Sprite(new T.SpriteMaterial({ map: sparkTex, color: 0xfff1c4, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false }));
      s.material.color.set(color || 0xfff1c4); s.material.opacity = 1; s.visible = true;
      var a = Math.random() * Math.PI * 2, up = 0.6 + Math.random() * 1.6, sp = 0.8 + Math.random() * 1.6;
      s.position.copy(center);
      s.userData = { v: new T.Vector3(Math.cos(a) * sp, up * 1.5, Math.sin(a) * sp * 0.6), life: 0, max: 0.7 + Math.random() * 0.6, size: 0.12 + Math.random() * 0.2 };
      s.renderOrder = 12;
      root.add(s); sparks.push(s);
    }
  }

  // ---------------------------------------------------------------- 摆放与动画
  function themeOf(id) { return id ? id.split('_')[0] : null; }
  var oldN = 0;
  // 0.10.181：做过的软装按 id 常驻（built），收起来只是藏着；再摆上就是同一份，不重新画贴图、不重新建网格和材质、不重新编译着色器
  var built = {};
  function piece(slot, id) {
    var grp = built[id];
    if (!grp) {
      var th = themeOf(id); if (!BUILD[slot] || !PAINT.rug[th]) return null;
      grp = BUILD[slot](th);
      grp.name = 'Nest decor ' + id;
      grp.userData.base = grp.scale.clone();
      grp.visible = false;
      built[id] = grp;
    }
    if (root && grp.parent !== root) root.add(grp);
    return grp;
  }
  // map = {slot: 软装 id}；pop 为真时旧的缩回去、新的 Q 弹长出来并撒星尘（刚进页面、读档时不播）
  function want(map, pop) {
    if (!T || !root) return;
    ['curtain', 'rug', 'bunting', 'lamp', 'pouf'].forEach(function (slot) {
      var id = map[slot] || null, cur = pieces[slot];
      if (cur && cur.id === id) return;
      if (cur) {
        delete pieces[slot];
        if (pop) { cur.leaving = true; pieces['_old' + (++oldN)] = cur; }
        else { pieces._tmp = cur; drop('_tmp'); }
      }
      if (!id) return;
      // 同一件还在缩回去（很快又点回来）：直接接着用，不留两份
      for (var k in pieces) if (pieces[k].leaving && pieces[k].id === id) delete pieces[k];
      var grp = piece(slot, id); if (!grp) return;
      grp.scale.copy(grp.userData.base);
      grp.visible = true;
      warmed[id] = true;                             // 已经画出来过：着色器也编好了
      var p = { id: id, slot: slot, group: grp, pop: pop ? 0 : 1, base: grp.userData.base.clone(), leaving: false, delay: pop && cur ? 0.18 : 0, burstPending: !!pop };
      if (pop) grp.scale.set(0.001, 0.001, 0.001);
      pieces[slot] = p;
    });
  }
  // 收起：只藏起来（0.10.181 以前在这里销毁几何体和材质，再摆一次要重新画、重新编译）
  function drop(key) {
    var p = pieces[key]; if (!p) return;
    delete pieces[key];
    for (var k in pieces) if (pieces[k].group === p.group) return;     // 同一份已经又摆上了
    p.group.visible = false;
    p.group.scale.copy(p.group.userData.base || p.base);
  }
  // 后台预热（NaiwaWarm 分帧）：ids 里没做过的软装一件一步做出来（藏着），编译、1×1 预渲染，再把卡片缩略图也画好
  var warmJob = null, warmP = { prio: 0 }, warmQ = [], warmed = {};
  function prewarm(ids, prio) {
    var W = window.NaiwaWarm;
    if (!W || !T) return null;
    if ((prio || 0) > warmP.prio) warmP.prio = prio || 0;
    var add = (ids || []).filter(function (id) { return !warmed[id]; });
    if ((prio || 0) >= 1) {                          // 马上要用的插到队伍最前面
      warmQ = warmQ.filter(function (id) { return add.indexOf(id) < 0; });
      warmQ = add.concat(warmQ);
    } else add.forEach(function (id) { if (warmQ.indexOf(id) < 0) warmQ.push(id); });
    if (warmJob) return warmJob;
    warmJob = (async function () {
      if (!sparkPool.length && !sparks.length) {      // 星尘精灵也先编译好一颗（放进池子）
        await W.gate(warmP, 3, 'decor spark');
        if (!sparkTex) sparkTex = starTex();
        var s0 = new T.Sprite(new T.SpriteMaterial({ map: sparkTex, color: 0xfff1c4, transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false }));
        s0.renderOrder = 12; sparkPool.push(s0);
        await W.prepare([s0], warmP);
      }
      while (warmQ.length) {
        var id = warmQ.shift(), slot = id.split('_')[1];
        if (!built[id]) {
          await W.gate(warmP, 6, 'decor build');
          if (!root) { root = new T.Group(); root.name = 'Nest decor'; }
          var g = piece(slot, id);
          if (!g) continue;
          await W.prepare([g], warmP);
        }
        if (!thumbCache[id]) { await W.gate(warmP, 3, 'decor thumb'); thumb(id); }
        warmed[id] = true;
      }
      warmJob = null; warmP.prio = 0;
    })().then(null, function (e) { warmJob = null; try { console.warn('[decor] prewarm', e); } catch (x) {} });
    return warmJob;
  }
  function center(p) {
    var b = new T.Box3().setFromObject(p.group);
    return b.isEmpty() ? p.group.position.clone() : b.getCenter(new T.Vector3());
  }
  var tmpQ = null, AX = null;
  function frame(dt, parent, tint, reduced) {
    if (!T) return;
    clock += dt;
    if (!root) { root = new T.Group(); root.name = 'Nest decor'; }
    if (parent && root.parent !== parent) { parent.add(root); parentNow = parent; }
    root.visible = !!parent;
    for (var key in pieces) {
      var p = pieces[key];
      if (p.leaving) {
        p.pop = Math.max(0, p.pop - dt * 4.5);
        var k0 = p.pop * p.pop; p.group.scale.set(p.base.x * k0 + 1e-3, p.base.y * k0 + 1e-3, p.base.z * k0 + 1e-3);
        if (p.pop <= 0) drop(key);
        continue;
      }
      if (p.delay > 0) { p.delay -= dt; continue; }
      if (p.pop < 1) {
        p.pop = reduced ? 1 : Math.min(1, p.pop + dt / 0.7);
        if (p.burstPending) { p.burstPending = false; burst(center(p), p.id.indexOf('astro') === 0 ? 0xffe6a6 : 0xffffff, reduced ? 6 : 26); }
        var t = p.pop, k = easeOutBack(Math.min(1, t / 0.45)), wob = Math.sin(t * 16) * Math.exp(-t * 5) * 0.16;
        p.group.scale.set(p.base.x * k * (1 + wob), p.base.y * k * (1 - wob), p.base.z * k * (1 + wob));
        if (p.pop >= 1) p.group.scale.copy(p.base);
      }
      var fl = p.group.userData.flags;
      if (fl && !reduced) for (var i = 0; i < fl.length; i++) fl[i].rotation.z = Math.sin(clock * 1.4 + i * 0.9) * 0.07;
      if (p.slot === 'lamp') lampFrame(p.group, dt);
    }
    origLampFrame(dt);
    // 星尘
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s], u = sp.userData;
      u.life += dt;
      if (u.life >= u.max) { root.remove(sp); sparks.splice(s, 1); if (sparkPool.length < 60) sparkPool.push(sp); else sp.material.dispose(); continue; }
      u.v.y -= 2.6 * dt;
      sp.position.addScaledVector(u.v, dt);
      var a = u.life / u.max, sz = u.size * (a < 0.2 ? a / 0.2 : 1) * (1 - a * 0.6);
      sp.scale.set(sz, sz, 1); sp.material.opacity = 1 - a * a;
    }
    // 夜色（不是暖阳小窝时用白色）
    for (var m = 0; m < allMats.length; m++) { if (tint) allMats[m].color.copy(tint); else allMats[m].color.setRGB(1, 1, 1); }
  }
  function easeOutBack(x) { var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
  function lampFrame(g, dt) {
    lamp.k += ((lamp.on ? 1 : 0) - lamp.k) * (1 - Math.exp(-dt * 8));
    var u = g.userData;
    if (u.glow) { u.glow.material.opacity = 0.12 + 0.58 * lamp.k; var s = 1.1 + 0.5 * lamp.k + Math.sin(clock * 2.2) * 0.04 * lamp.k; u.glow.scale.set(s, s, 1); }
    if (u.pool) u.pool.material.opacity = 0.32 * lamp.k;
    if (u.top && u.top.material) u.top.material.opacity = 0.75 + 0.2 * lamp.k;
  }
  // 原来的蘑菇小夜灯（没摆主题床头灯时）：点一下开关一团暖光
  function origLampFrame(dt) {
    var F = window.NaiwaRoom && NaiwaRoom.furniture ? NaiwaRoom.furniture() : null, L = F && F.lamp;
    var has = !pieces.lamp && L && L.visible && root.parent;
    if (!has) { if (lamp.origGlow) lamp.origGlow.visible = false; return; }
    if (!lamp.origGlow) {
      lamp.origGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
      lamp.origGlow.renderOrder = 6; root.add(lamp.origGlow);
    }
    lamp.k += ((lamp.on ? 1 : 0) - lamp.k) * (1 - Math.exp(-dt * 8));
    var g = lamp.origGlow; g.visible = true;
    L.getWorldPosition(g.position); g.position.y += 0.45;
    g.material.opacity = 0.5 * lamp.k; var s = 1.2 + 0.4 * lamp.k; g.scale.set(s, s, 1);
  }

  // 摇椅：画之前晃一下，画完转回去
  function pre(reduced) {
    if (rock.t < 0) return;
    var F = window.NaiwaRoom && NaiwaRoom.furniture ? NaiwaRoom.furniture() : null, ch = F && F.chair;
    if (!ch || !ch.visible) { rock.t = -1; return; }
    rock.t += 1 / 60;
    var t = rock.t, ang = (reduced ? 0.05 : 0.16) * Math.sin(t * 5.2) * Math.exp(-t * 1.1);
    if (t > 4) { rock.t = -1; return; }
    if (!tmpQ) { tmpQ = new T.Quaternion(); AX = new T.Vector3(1, 0, 0); }
    rock.obj = ch; rock.saved = ch.quaternion.clone();
    ch.quaternion.multiply(tmpQ.setFromAxisAngle(AX, ang));
    ch.updateMatrixWorld(true);
  }
  function post() {
    if (!rock.saved || !rock.obj) return;
    rock.obj.quaternion.copy(rock.saved); rock.obj.updateMatrixWorld(true);
    rock.saved = null;
  }
  // 点了哪里：'lamp' / 'chair' / null
  function pick(ray) {
    var F = window.NaiwaRoom && NaiwaRoom.furniture ? NaiwaRoom.furniture() : null, tests = [];
    if (pieces.lamp && !pieces.lamp.leaving) tests.push(['lamp', pieces.lamp.group]);
    else if (F && F.lamp && F.lamp.visible) tests.push(['lamp', F.lamp]);
    if (F && F.chair && F.chair.visible) tests.push(['chair', F.chair]);
    var best = null, bd = 1e9;
    tests.forEach(function (t) {
      var hit = ray.intersectObject(t[1], true);
      for (var i = 0; i < hit.length; i++) { if (hit[i].object.isSprite) continue; if (hit[i].distance < bd) { bd = hit[i].distance; best = t[0]; } break; }
    });
    return best;
  }

  // ---------------------------------------------------------------- 卡片缩略图（2D，和 3D 用同一套图案）
  function thumb(id) {
    if (thumbCache[id]) return thumbCache[id];
    var parts = id.split('_'), th = parts[0], slot = parts[1], S = 160;
    var c = canvas(S, S, function (g) {
      g.clearRect(0, 0, S, S);
      if (slot === 'curtain') {
        var cv = canvas(128, 256, PAINT.curtain[th]);
        g.drawImage(cv, 18, 30, 56, 116); g.drawImage(cv, 86, 30, 56, 116);
        var vc = PAINT.valance[th]; g.fillStyle = vc[0]; g.fillRect(10, 18, 140, 16);
        for (var x = 10; x < 150; x += 14) { g.beginPath(); g.arc(x + 7, 34, 7, 0, Math.PI); g.fill(); }
        g.fillStyle = vc[1]; g.fillRect(10, 22, 140, 2);
      } else if (slot === 'rug') {
        var rv = canvas(256, th === 'picnic' ? 192 : 256, PAINT.rug[th]);
        g.save(); g.translate(S / 2, S / 2 + 6); g.scale(1, th === 'picnic' ? 0.7 : 0.62);
        g.drawImage(rv, -70, -70 * (th === 'picnic' ? 0.75 : 1), 140, 140 * (th === 'picnic' ? 0.75 : 1)); g.restore();
      } else if (slot === 'bunting') {
        g.strokeStyle = '#' + COLORS[th].string.toString(16).padStart(6, '0'); g.lineWidth = 3;
        g.beginPath(); g.moveTo(8, 34); g.quadraticCurveTo(80, 78, 152, 34); g.stroke();
        for (var i = 0; i < 4; i++) { var t = (i + 0.5) / 4, x2 = 8 + 144 * t, y2 = 34 + 44 * 2 * t * (1 - t) * 1.0; PAINT.flags[th](g, i, x2, y2 + 26, 44); }
      } else if (slot === 'lamp') drawLamp(g, th, S);
      else drawPouf(g, th, S);
    });
    thumbCache[id] = c.toDataURL('image/png');
    return thumbCache[id];
  }
  function hex(n) { return '#' + n.toString(16).padStart(6, '0'); }
  function drawLamp(g, th, S) {
    var C = COLORS[th], cx = S / 2;
    var gr = g.createRadialGradient(cx, 58, 4, cx, 58, 70); gr.addColorStop(0, hex(C.glow) + 'cc'); gr.addColorStop(1, hex(C.glow) + '00');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    if (th === 'astro') {
      g.fillStyle = hex(C.lampBase); g.fillRect(cx - 26, 134, 52, 10); g.fillRect(cx - 4, 84, 8, 52);
      g.fillStyle = '#dfe6ff'; g.beginPath(); g.moveTo(cx, 24); g.lineTo(cx + 26, 62); g.lineTo(cx, 100); g.lineTo(cx - 26, 62); g.closePath(); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(cx, 24); g.lineTo(cx + 26, 62); g.lineTo(cx, 62); g.closePath(); g.fill();
      sparkle(g, cx + 30, 30, 9, '#f6dc9c');
    } else if (th === 'bake') {
      g.fillStyle = hex(C.lampBase); g.beginPath(); g.moveTo(cx - 34, 92); g.lineTo(cx + 34, 92); g.lineTo(cx + 26, 140); g.lineTo(cx - 26, 140); g.closePath(); g.fill();
      g.fillStyle = '#fff3e0'; g.beginPath(); g.ellipse(cx, 90, 40, 30, 0, Math.PI, 0); g.fill(); g.beginPath(); g.ellipse(cx, 90, 40, 8, 0, 0, Math.PI); g.fill();
      g.fillStyle = '#e2445f'; g.beginPath(); g.arc(cx, 54, 9, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = hex(C.lampBase); g.fillRect(cx - 34, 100, 68, 40);
      g.strokeStyle = '#b98a55'; g.lineWidth = 4; for (var i = 0; i < 4; i++) { g.beginPath(); g.moveTo(cx - 34, 106 + i * 10); g.lineTo(cx + 34, 106 + i * 10); g.stroke(); }
      g.beginPath(); g.arc(cx, 100, 34, Math.PI, 0); g.stroke();
      g.fillStyle = '#fff2c2'; g.beginPath(); g.arc(cx, 88, 16, 0, Math.PI * 2); g.fill();
      [[-20, 96, '#ffffff'], [18, 94, '#ffd7e2'], [0, 100, '#f6c33d']].forEach(function (f) { g.fillStyle = f[2]; g.beginPath(); g.arc(cx + f[0], f[1], 8, 0, Math.PI * 2); g.fill(); });
    }
  }
  function drawPouf(g, th, S) {
    var C = COLORS[th], cx = S / 2;
    g.fillStyle = 'rgba(106,68,36,.16)'; g.beginPath(); g.ellipse(cx, 136, 58, 12, 0, 0, Math.PI * 2); g.fill();
    if (th === 'astro') {
      g.fillStyle = hex(C.pouf); g.beginPath(); g.ellipse(cx, 66, 56, 18, 0, 0, Math.PI * 2); g.fill(); g.fillRect(cx - 56, 66, 112, 66); g.beginPath(); g.ellipse(cx, 132, 56, 12, 0, 0, Math.PI); g.fill();
      g.strokeStyle = hex(C.poufTrim); g.lineWidth = 4; g.beginPath(); g.ellipse(cx, 66, 56, 18, 0, 0, Math.PI * 2); g.stroke();
      star5(g, cx, 62, 14, hex(C.poufTrim));
    } else if (th === 'bake') {
      [[cx, 112, 56, 30, hex(C.pouf)], [cx, 82, 44, 24, hex(C.pouf)], [cx, 58, 26, 18, '#fffaf2']].forEach(function (b) { g.fillStyle = b[4]; g.beginPath(); g.ellipse(b[0], b[1], b[2], b[3], 0, 0, Math.PI * 2); g.fill(); });
      g.fillStyle = '#ffffff'; for (var i = 0; i < 9; i++) { g.beginPath(); g.arc(cx - 40 + i * 10, 104 - (i % 3) * 14, 2.5, 0, Math.PI * 2); g.fill(); }
    } else {
      g.fillStyle = hex(C.pouf); g.fillRect(cx - 56, 84, 112, 46); g.beginPath(); g.ellipse(cx, 130, 56, 10, 0, 0, Math.PI); g.fill();
      g.strokeStyle = '#b98a55'; g.lineWidth = 3; for (var j = 0; j < 4; j++) { g.beginPath(); g.moveTo(cx - 56, 92 + j * 11); g.lineTo(cx + 56, 92 + j * 11); g.stroke(); }
      g.fillStyle = '#fff6e8'; g.beginPath(); g.ellipse(cx, 82, 54, 16, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; for (var p = 0; p < 6; p++) { var a = p * Math.PI / 3; g.beginPath(); g.ellipse(cx + Math.cos(a) * 12, 78 + Math.sin(a) * 5, 9, 4, a, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#f6c33d'; g.beginPath(); g.arc(cx, 78, 5, 0, Math.PI * 2); g.fill();
    }
  }

  window.NaiwaNestDecor = {
    init: function (THREE) {
      if (T) return;
      T = THREE;
      glowTex = radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
    },
    ready: function () { return !!T; },
    want: want, frame: frame, pre: pre, post: post, pick: pick, thumb: thumb,
    // 0.10.181：后台预热软装（ids 例如 ['astro_curtain', …]，优先级 0 / 1 / 2）；isBuilt(id) 做没做好
    prewarm: prewarm, isBuilt: function (id) { return !!built[id]; }, isWarm: function (id) { return !!warmed[id]; },
    rock: function () { if (rock.t < 0 || rock.t > 1.2) rock.t = 0; },
    lamp: function (on) { if (on != null) lamp.on = !!on; return lamp.on; },
    burst: function (pos, color, n) { if (T && pos) burst(new T.Vector3(pos[0], pos[1], pos[2]), color, n); },
    state: function () { var o = {}; for (var k in pieces) o[k] = pieces[k].id + (pieces[k].leaving ? '(out)' : '') + ':' + pieces[k].pop.toFixed(2); return { pieces: o, sparks: sparks.length, lamp: lamp.on, attached: !!(root && root.parent), mats: allMats.length, built: Object.keys(built), warming: warmQ.length + (warmJob ? 1 : 0) }; }
  };
})();
