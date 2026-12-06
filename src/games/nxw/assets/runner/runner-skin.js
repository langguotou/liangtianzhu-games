/* 奶蛙小窝 · 跑酷手绘画面 NaiwaRunnerSkin 1.1（0.10.137；runnerwip 加了连续换景过渡和天色）
 *
 * runnerwip：
 *   - 一局里会换地图（排程在 runner-plus.js 的 NaiwaRunnerPlus.scene()）：赛道色调、天空、远景、云按换图点前后 200 米慢慢过渡，
 *     远景两张交叉淡入；花瓣 / 海鸥 / 萤火虫等各自飞出画面后才换成新地图的（不会在身边一下子全换）。
 *   - 天色：按开跑时间 210 秒一轮，白天 → 傍晚 → 夜里 → 清晨。天空、雾、远景、云和两盏灯跟着变（画之前设置、画完还原）；
 *     夜里有星星、月亮（森林远景自带月亮，就不再加）和更多萤火虫。不影响玩法和碰撞。
 *   - 彩旗 / 小灯笼按每段路自己的地图挂（以前按当前地图）。
 *
 * 跑酷的玩法、地图、障碍、碰撞、奖励都在游戏运行包里，这里一行都不改，只在“画”的时候换画风：
 *   1. 卡通分层着色（MeshToonMaterial）+ 颜色提鲜；赛道按地图换色调（小镇暖米、码头蜂蜜木、森林苔绿）；
 *   2. 列车、障碍、路牌这类玩法物件加深棕描边（省电画质不加）；两边风景顶点太多，只换着色不加描边；
 *   3. 天空按地图换配色，关掉原来的程序云，换成手绘云层（慢慢飘）；
 *   4. 远处加一层手绘远景（小镇山丘风车热气球 / 码头海岛灯塔帆船 / 森林松林月亮）；
 *   5. 小镇街道上空挂彩旗串、森林里挂发光小灯笼（挂在游戏的风景段上，跟着一起滚动）；
 *   6. 小生命：小镇飘花瓣、码头海鸥飞过、森林萤火虫（按世界滚动速度一起往后飘）。
 *
 * 做法：拿到游戏的 renderer，包一层 render()。画的场景里有“Sky blue and drifting soft clouds”（跑酷的天空）
 * 时才处理；材质替换做一次、之后每帧同步颜色/透明度；天空、雾的颜色在画之前设置、画完还原。
 * 奶蛙本人（带骨骼的模型）不动。任何一步出错就停用，跑酷照常是原来的样子。
 */
(function () {
  'use strict';
  if (window.NaiwaRunnerSkin) return;

  var TEXV = '12a0e83e5e8f';
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var HOUSEV = '9dabce7a52bc';   // 0.10.209 新地图房子模型的内容版本（build.cjs 换成哈希）
  var INK = 0x3d2b1f;
  // tint：赛道色调；scene：两边风景色调
  var THEMES = {
    town: { top: '#5ab4f2', horizon: '#e4f4ff', tint: [1.3, 1.06, 0.8], scene: [1.06, 1.0, 0.95], pano: 'run-town', cloud: 0xffffff },
    harbor: { top: '#3caef0', horizon: '#d8f4ff', tint: [1.24, 1.04, 0.78], scene: [1.04, 1.0, 0.97], pano: 'run-harbor', cloud: 0xffffff },
    forest: { top: '#7884da', horizon: '#ffe0cb', tint: [0.94, 1.12, 0.9], scene: [1.0, 1.04, 0.98], pano: 'run-forest', cloud: 0xffe4ef, shift: -0.09 },
    // 0.10.208 三张新地图：远景是程序画的（panoTex），wash = 把赛道 / 两边风景往这个颜色洗多少（雪地变白、沙地变暖）
    candy: { top: '#ff9fcf', horizon: '#fff0f7', tint: [1.3, 1.0, 1.14], scene: [1.1, 0.96, 1.08], pano: 'run-candy', cloud: 0xffe6f4, wash: [1, 0.88, 0.95, 0.16] },
    desert: { top: '#f39a55', horizon: '#ffe6bf', tint: [1.34, 1.06, 0.78], scene: [1.1, 1.0, 0.86], pano: 'run-desert', cloud: 0xfff0dc, wash: [0.95, 0.8, 0.56, 0.42] },
    snow: { top: '#7fb4ea', horizon: '#eef7ff', tint: [1.08, 1.14, 1.26], scene: [1.04, 1.08, 1.16], pano: 'run-snow', cloud: 0xffffff, wash: [0.94, 0.97, 1.0, 0.46], snow: 0.85 }
  };
  var NO_WASH = [1, 1, 1, 0];   // shift：远景贴图左右挪一点，让月亮这类主角在竖屏里也看得到
  // 远景和云层：离镜头的距离、画面高度、一张贴图铺多宽（宽屏时左右重复）
  var PANO = { d: 212, h: 70, tile: 280, base: -2 }, CLOUD = { d: 225, h: 72, tile: 290, base: 6 }, STARS = { d: 223, h: 84, tile: 300, base: 10 };
  // runnerwip 天色：傍晚、夜里要混进去的颜色（天空顶/地平线、云、远景的乘色）和灯光
  var SUNSET = { top: '#8a7fd6', horizon: '#ffb07a', cloud: '#ffd0b8', pano: '#ffd6c2', dir: '#ffb27a', hemi: '#ffd9bf' };
  var NIGHT = { top: '#22306a', horizon: '#5a4f96', cloud: '#7f88bd', pano: '#6a74ad', dir: '#9fb0ff', hemi: '#aab8ff', ground: '#5b5b8a' };
  var CYCLE = 210;   // 秒：0–75 白天，75–95 变傍晚，95–110 傍晚，110–130 入夜，130–180 夜里，180–210 清晨回到白天
  function dayCycle(t) {
    var x = ((t % CYCLE) + CYCLE) % CYCLE, sun = 0, night = 0, k;
    if (x < 75) sun = 0;
    else if (x < 95) sun = smooth((x - 75) / 20);
    else if (x < 110) sun = 1;
    else if (x < 130) { k = smooth((x - 110) / 20); sun = 1 - k; night = k; }
    else if (x < 180) night = 1;
    else if (x < 200) { k = smooth((x - 180) / 20); night = 1 - k; sun = 0.6 * k; }
    else sun = 0.6 * (1 - smooth((x - 200) / 10));
    return { sun: sun, night: night, x: x };
  }
  function smooth(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function plusScene() { var P = window.NaiwaRunnerPlus; try { return P && P.scene ? P.scene() : null; } catch (e) { return null; } }

  var T = null, renderer = null, home = null, broken = false;
  var S = {
    scene: null, sky: null, skyU: null, model: null, layers: null, theme: '', themeAt: 0,
    toon: new Map(), outlined: new WeakSet(), hulls: {}, grad: null, ink: null, tint: null,
    tex: {}, pending: 0, ready: false, failed: false, saved: {}, speed: 26, trackZ: null, lastT: 0,
    decorated: new WeakSet(), stats: { frames: 0, toon: 0, outlines: 0, decor: 0 }, cls: {}, big: []
  };
  var isRunner = new WeakMap();

  function texBase() {
    try { return new URL('tex/', SRC || new URL('assets/runner/runner-skin.js', location.href).href).href; } catch (e) { return './assets/runner/tex/'; }
  }
  function loadTextures() {
    if (S.pending || S.ready) return;
    var loader = new T.TextureLoader(), base = texBase();
    ['run-clouds', 'run-town', 'run-harbor', 'run-forest', 'run-petal', 'run-gull1', 'run-gull2'].forEach(function (n) {
      S.pending++;
      S.tex[n] = loader.load(base + n + '.webp?v=' + TEXV, function () { if (--S.pending === 0 && !S.failed) S.ready = true; }, undefined, function () { S.failed = true; });
      S.tex[n].colorSpace = T.SRGBColorSpace;
    });
    S.tex['run-clouds'].wrapS = T.RepeatWrapping;
    ['candy', 'desert', 'snow'].forEach(function (n) { try { S.tex['run-' + n] = panoTex(n); } catch (e) { S.tex['run-' + n] = S.tex['run-town']; } });
  }
  // 0.10.208 新地图远景：1024×256（2 的幂，WebGL1 也能横向重复），左右无缝；只画下半截的山和小东西，上面透明露出天空
  function panoTex(kind) {
    var W = 1024, Hh = 256, c = document.createElement('canvas'); c.width = W; c.height = Hh;
    var x = c.getContext('2d'), seed = kind.length * 977, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    var ink = 'rgba(61,43,31,0.55)';
    var wave = function (base, parts) { return function (px) { var y = base; parts.forEach(function (p) { y += p[0] * Math.sin(2 * Math.PI * p[1] * px / W + p[2]); }); return y; }; };
    var band = function (f, fill, lw) {
      x.beginPath(); x.moveTo(-4, Hh + 4);
      for (var px = -4; px <= W + 4; px += 4) x.lineTo(px, f(px));
      x.lineTo(W + 4, Hh + 4); x.closePath(); x.fillStyle = fill; x.fill();
      x.beginPath(); for (var q = -4; q <= W + 4; q += 4) { if (q === -4) x.moveTo(q, f(q)); else x.lineTo(q, f(q)); }
      x.strokeStyle = ink; x.lineWidth = lw || 3; x.stroke();
    };
    var twice = function (px, fn) { fn(px); if (px < 80) fn(px + W); if (px > W - 80) fn(px - W); };
    var circle = function (cx, cy, r, fill) { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = fill; x.fill(); x.strokeStyle = ink; x.lineWidth = 2.5; x.stroke(); };
    if (kind === 'candy') {
      var f1 = wave(168, [[16, 2, 0.4], [9, 5, 1.3]]), f2 = wave(204, [[12, 3, 2.1], [7, 7, 0.2]]), f3 = wave(236, [[5, 9, 0.9]]);
      band(f1, '#ffc6df');
      for (var i = 0; i < 6; i++) twice(i * W / 6 + 60, function (px) { var y = f1(px) + 6; [[0, 0, 22], [-24, 8, 16], [24, 8, 17]].forEach(function (p) { circle(px + p[0], y - 14 + p[1], p[2], '#fff3fa'); }); });
      band(f2, '#bdeedc');
      var cols = ['#ff7aa8', '#ffd166', '#8fd6f5', '#c9a7ff'];
      for (var j = 0; j < 9; j++) twice(j * W / 9 + 30, function (px) {
        var y = f2(px) + 4, h = 34 + (j % 3) * 8;
        x.fillStyle = '#fff6ea'; x.fillRect(px - 2.5, y - h, 5, h); x.strokeStyle = ink; x.lineWidth = 2; x.strokeRect(px - 2.5, y - h, 5, h);
        circle(px, y - h - 12, 14, cols[j % 4]);
        x.strokeStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = 3; x.beginPath(); x.arc(px, y - h - 12, 7, 0.4, 4.6); x.stroke();
      });
      band(f3, '#fff3e6', 2.5);
    } else if (kind === 'desert') {
      for (var m = 0; m < 4; m++) twice(m * W / 4 + 90, function (px) {
        var w = 120 + (m % 2) * 50, h = 46 + (m % 3) * 12, b = 196;
        x.beginPath(); x.moveTo(px - w / 2 - 18, b); x.lineTo(px - w / 2, b - h); x.lineTo(px + w / 2, b - h); x.lineTo(px + w / 2 + 18, b); x.closePath();
        x.fillStyle = '#e6a06a'; x.fill(); x.strokeStyle = ink; x.lineWidth = 3; x.stroke();
        x.fillStyle = '#d98b57'; x.fillRect(px - w / 2 + 6, b - h + 10, w - 12, 6);
      });
      var d1 = wave(206, [[12, 2, 0.8], [6, 5, 2.4]]), d2 = wave(238, [[6, 3, 1.7], [3, 8, 0.4]]);
      band(d1, '#f2c78a');
      for (var k = 0; k < 7; k++) twice(k * W / 7 + 50, function (px) {
        var y = d1(px) + 4, h = 30 + (k % 3) * 10;
        x.fillStyle = '#6dbb72'; x.strokeStyle = ink; x.lineWidth = 2.5;
        var stem = function (ax, ay, w2, hh) { x.beginPath(); x.moveTo(ax - w2, ay); x.lineTo(ax - w2, ay - hh + w2); x.arc(ax, ay - hh + w2, w2, Math.PI, 0); x.lineTo(ax + w2, ay); x.closePath(); x.fill(); x.stroke(); };
        stem(px, y, 6, h); stem(px - 11, y - h * 0.45, 4, h * 0.35); stem(px + 11, y - h * 0.3, 4, h * 0.3);
      });
      band(d2, '#f8dcaa', 2.5);
    } else {
      var peaks = [];
      for (var p = 0; p < 7; p++) peaks.push([p * W / 7 + 40, 120 + (p % 3) * 18]);
      x.beginPath(); x.moveTo(-4, 200);
      var px0 = -4;
      for (var e = -1; e <= peaks.length; e++) { var pk = peaks[(e + peaks.length) % peaks.length], ox = (e < 0 ? -W : e >= peaks.length ? W : 0) + pk[0]; x.lineTo(ox - 60, 196); x.lineTo(ox, pk[1]); x.lineTo(ox + 60, 196); }
      x.lineTo(W + 4, 200); x.lineTo(W + 4, Hh); x.lineTo(px0, Hh); x.closePath();
      x.fillStyle = '#bcd6ef'; x.fill(); x.strokeStyle = ink; x.lineWidth = 3; x.stroke();
      peaks.forEach(function (pk) { twice(pk[0], function (cx) { x.beginPath(); x.moveTo(cx, pk[1]); x.lineTo(cx - 22, pk[1] + 26); x.lineTo(cx - 8, pk[1] + 20); x.lineTo(cx + 4, pk[1] + 28); x.lineTo(cx + 22, pk[1] + 26); x.closePath(); x.fillStyle = '#ffffff'; x.fill(); x.strokeStyle = ink; x.lineWidth = 2; x.stroke(); }); });
      var s1 = wave(210, [[10, 2, 1.1], [6, 6, 0.3]]), s2 = wave(240, [[5, 4, 2.2], [3, 9, 1.0]]);
      band(s1, '#f3f8ff');
      for (var t = 0; t < 10; t++) twice(t * W / 10 + 20 + (t % 2) * 18, function (px) {
        var y = s1(px) + 6, h = 30 + (t % 3) * 9;
        for (var l = 0; l < 3; l++) { var yy = y - l * h * 0.3, ww = 14 - l * 3.5; x.beginPath(); x.moveTo(px - ww, yy); x.lineTo(px, yy - h * 0.45); x.lineTo(px + ww, yy); x.closePath(); x.fillStyle = '#4f8f86'; x.fill(); x.strokeStyle = ink; x.lineWidth = 2; x.stroke(); x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(px - ww * 0.45, yy - h * 0.25); x.lineTo(px, yy - h * 0.45); x.lineTo(px + ww * 0.45, yy - h * 0.25); x.closePath(); x.fill(); }
      });
      band(s2, '#ffffff', 2.5);
    }
    var tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = T.RepeatWrapping;
    return tx;
  }

  // ---------------------------------------------------------------- 卡通材质
  function gradient() {
    if (S.grad) return S.grad;
    var d = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
    var t = new T.DataTexture(d, 3, 1, T.RGBAFormat);
    t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    return (S.grad = t);
  }
  function toonFor(src, kind) {
    var key = src.uuid + ':' + kind, m = S.toon.get(key);
    if (m) return m;
    m = new T.MeshToonMaterial({
      color: src.color ? src.color.clone() : 0xffffff, vertexColors: !!src.vertexColors, map: src.map || null,
      gradientMap: gradient(), side: src.side, fog: src.fog !== false
    });
    if (src.emissive) { m.emissive.copy(src.emissive); m.emissiveIntensity = src.emissiveIntensity; }
    m.userData.naiwaSrc = src;
    var tint = kind === 'track' ? ' * uTint' : kind === 'scene' ? ' * uSceneTint' : '', sat = kind === 'scene' ? '1.45' : '1.3';
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uTint = S.tint; sh.uniforms.uSceneTint = S.sceneTint; sh.uniforms.uWash = S.wash; sh.uniforms.uSnow = S.snow;
      sh.fragmentShader = 'uniform vec3 uTint;\nuniform vec3 uSceneTint;\nuniform vec4 uWash;\nuniform float uSnow;\n' + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' +
        (kind === 'track' ? '' : '  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.98, 1.0), uSnow * smoothstep(0.35, 0.75, dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz))));\n')).replace('#include <color_fragment>',
        '#include <color_fragment>\n' +
        // 0.10.208 新地图借用港口 / 森林的底子：偏蓝的水面跟着 wash 洗掉（沙漠变沙丘、雪原变冰面），原三张图 wash.a = 0 不受影响
        (kind === 'scene' ? '  diffuseColor.rgb = mix(diffuseColor.rgb, uWash.rgb * 0.92, min(1.0, uWash.a * 2.2) * clamp((diffuseColor.b - max(diffuseColor.r, diffuseColor.g)) * 4.0, 0.0, 1.0));\n' : '') +
        '  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, ' + sat + ')' + tint + ';' +
        (kind === 'prop' ? '' : '\n  diffuseColor.rgb = mix(diffuseColor.rgb, uWash.rgb, uWash.a * ' + (kind === 'track' ? '0.55' : '1.0') + ');'));
    };
    m.customProgramCacheKey = function () { return 'naiwa-toon-' + kind; };
    S.toon.set(key, m);
    S.stats.toon++;
    return m;
  }
  function syncToon() {
    S.toon.forEach(function (m) {
      var s = m.userData.naiwaSrc;
      if (s.color) m.color.copy(s.color);
      if (s.emissive) { m.emissive.copy(s.emissive); m.emissiveIntensity = s.emissiveIntensity; }
      m.visible = s.visible;
    });
  }

  // ---------------------------------------------------------------- 描边
  function inflate(geo, t) {
    var g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, acc = {}, keys = new Array(p.count);
    ['color', 'uv', 'uv1', 'uv2', 'tangent'].forEach(function (a) { if (g.attributes[a]) g.deleteAttribute(a); });
    for (var i = 0; i < p.count; i++) {
      var k = Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500);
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
  var PRIM = { BoxGeometry: 1, SphereGeometry: 1, CylinderGeometry: 1, CapsuleGeometry: 1 };
  function addOutline(mesh) {
    if (S.outlined.has(mesh)) return;
    var geo = mesh.geometry, t = 0.035, hull;
    if (!geo || !geo.attributes || !geo.attributes.normal) { S.outlined.add(mesh); return; }
    if (PRIM[geo.type]) {
      // 单位几何体靠缩放成形：按世界尺寸算一个往外放大的比例，线条粗细一致
      if (!geo.boundingBox) geo.computeBoundingBox();
      mesh.updateWorldMatrix(true, false);
      var size = geo.boundingBox.getSize(new T.Vector3()), ws = mesh.getWorldScale(new T.Vector3());
      var wx = size.x * Math.abs(ws.x), wy = size.y * Math.abs(ws.y), wz = size.z * Math.abs(ws.z);
      var maxD = Math.max(wx, wy, wz), minD = Math.min(wx, wy, wz);
      // 跳过缩放为 0（已消失粒子）以及极小火花粒子/细速度线，避免描边倍率爆炸或挡屏
      if (minD < 1e-4) return;
      S.outlined.add(mesh);
      if (maxD < 0.22 || (wx * wy * wz < 0.006 && minD < 0.06)) return;
      hull = new T.Mesh(geo, S.ink);
      hull.scale.set(
        Math.min(1.35, 1 + 2 * t / Math.max(0.15, wx)),
        Math.min(1.35, 1 + 2 * t / Math.max(0.15, wy)),
        Math.min(1.35, 1 + 2 * t / Math.max(0.15, wz))
      );
    } else {
      S.outlined.add(mesh);
      if (geo.attributes.position.count > 12000) return;
      var key = geo.uuid;
      var hg = S.hulls[key] || (S.hulls[key] = inflate(geo, t));
      hull = new T.Mesh(hg, S.ink);
    }
    hull.name = 'naiwa-outline'; hull.castShadow = false; hull.receiveShadow = false; hull.raycast = function () {};
    mesh.add(hull);
    S.stats.outlines++;
  }

  // ---------------------------------------------------------------- 场景准备与逐帧处理
  function prepare(scene) {
    S.scene = scene; S.model = null; S.layers = null; S.theme = '';
    S.sky = scene.getObjectByName('Sky blue and drifting soft clouds');
    S.skyU = null;
    if (S.sky) S.sky.traverse(function (o) { if (o.material && o.material.uniforms && o.material.uniforms.horizon) S.skyU = o.material.uniforms; });
    // 奶蛙模型：含骨骼网格的那个顶层子物体
    scene.children.forEach(function (c) { var sk = false; c.traverse(function (o) { if (o.isSkinnedMesh) sk = true; }); if (sk) S.model = c; });
    if (!S.ink) S.ink = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
    if (!S.tint) S.tint = { value: new T.Vector3(1, 1, 1) };
    if (!S.sceneTint) S.sceneTint = { value: new T.Vector3(1, 1, 1) };
      if (!S.wash) S.wash = { value: new T.Vector4(1, 1, 1, 0) };
    if (!S.snow) S.snow = { value: 0 };   // 0.10.208 雪原：朝上的面盖一层雪
    // runnerwip：天色要调的两盏灯，以及算颜色用的临时变量
    S.hemi = null; S.dir = null;
    scene.children.forEach(function (c) { if (c.isHemisphereLight && !S.hemi) S.hemi = c; if (c.isDirectionalLight && !S.dir) S.dir = c; });
    if (!S.c1) { S.c1 = new T.Color(); S.c2 = new T.Color(); S.c3 = new T.Color(); S.c4 = new T.Color(); S.pal = {}; }
  }
  function pal(name) { return S.pal[name] || (S.pal[name] = new T.Color(name)); }
  // 白天颜色 c 按天色混进傍晚 / 夜里的颜色
  function tod(c, key, d) { if (d.sun > 0 && SUNSET[key]) c.lerp(pal(SUNSET[key]), d.sun); if (d.night > 0 && NIGHT[key]) c.lerp(pal(NIGHT[key]), d.night); return c; }
  function detectTheme(scene) {
    var ch = scene.children;
    for (var i = 0; i < ch.length; i++) {
      var m = /^route-(\w+)-/.exec(ch[i].name || '');
      if (m && ch[i].visible && THEMES[m[1]]) return m[1];
    }
    return '';
  }
  // WebGL1：奶蛙在跑酷里会投影子，阴影用的深度着色器默认用 texelFetch 读骨骼（WebGL2 才有），
  // 程序编译失败会一直报 INVALID_OPERATION（0.10.136 以前就有）。这里给带骨骼的网格配一个改写过的深度材质。
  function fixSkinDepth(scene) {
    if (!renderer || renderer.capabilities.isWebGL2) return;
    scene.traverse(function (o) {
      if (!o.isSkinnedMesh || !o.skeleton || o.customDepthMaterial) return;
      var size = Math.max(4, Math.ceil(Math.sqrt(o.skeleton.bones.length * 4) / 4) * 4);
      var m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
      m.onBeforeCompile = function (sh) {
        sh.vertexShader = sh.vertexShader.replace('#include <skinning_pars_vertex>', [
          '#ifdef USE_SKINNING', 'uniform mat4 bindMatrix;', 'uniform mat4 bindMatrixInverse;', 'uniform highp sampler2D boneTexture;',
          'mat4 getBoneMatrix(const in float i){', '  float size=' + size.toFixed(1) + ';', '  float j=i*4.0;', '  float x=mod(j,size);', '  float y=floor(j/size);',
          '  vec4 a=texture2D(boneTexture,(vec2(x+0.5,y+0.5))/size);', '  vec4 b=texture2D(boneTexture,(vec2(x+1.5,y+0.5))/size);',
          '  vec4 c=texture2D(boneTexture,(vec2(x+2.5,y+0.5))/size);', '  vec4 d=texture2D(boneTexture,(vec2(x+3.5,y+0.5))/size);',
          '  return mat4(a,b,c,d);', '}', '#endif'].join('\n'));
      };
      m.customProgramCacheKey = function () { return 'naiwa-gl1-depth-' + size; };
      o.customDepthMaterial = m;
      S.stats.depth = (S.stats.depth || 0) + 1;
    });
  }
  function convert(scene, quality) {
    var ch = scene.children;
    for (var i = 0; i < ch.length; i++) {
      var top = ch[i];
      if (top === S.model || top === S.sky || top === S.layers || top.isLight) continue;
      var route = /^route-/.test(top.name || '');
      top.traverse(function (o) {
        if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.name === 'naiwa-outline' || o.userData.naiwaDecor) return;
        var mat = o.material;
        if (!mat || Array.isArray(mat) || mat.userData.naiwaSrc) return;
        if (!(mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) || mat.transparent) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        var r = o.geometry.boundingSphere ? o.geometry.boundingSphere.radius : 0, bb = o.geometry.boundingBox;
        // 占地很大的（宽 30 多、长 19 的整段赛道连坡道和护墙）是赛道：换色调、不描边；
        // 其余是列车、障碍、路牌等玩法物件（列车 24 长，按最长边判断会和赛道混，所以看宽和长两边）
        var sx = bb ? bb.max.x - bb.min.x : 0, sz = bb ? bb.max.z - bb.min.z : 0;
        var flat = sx > 15 && sz > 10;
        var kind = route ? 'scene' : flat ? 'track' : 'prop';
        S.cls[kind] = (S.cls[kind] || 0) + 1;
        if (kind === 'prop' && r > 4 && S.big.length < 12) S.big.push([Math.round(r * 10) / 10, Math.round((bb.max.x - bb.min.x) * 10) / 10, Math.round((bb.max.y - bb.min.y) * 10) / 10, Math.round((bb.max.z - bb.min.z) * 10) / 10, o.geometry.attributes.position.count, !!mat.vertexColors].join('/'));
        o.material = toonFor(mat, kind);
        if (kind === 'prop' && quality !== 'battery' && r < 14) addOutline(o);
      });
    }
  }

  // ---------------------------------------------------------------- 天空云层 + 远景 + 小生命
  function makeLayers(scene) {
    var g = new T.Group(); g.name = 'naiwa-runner-layers';
    ['run-town', 'run-harbor', 'run-forest', 'run-candy', 'run-desert', 'run-snow'].forEach(function (n) { if (S.tex[n]) S.tex[n].wrapS = T.RepeatWrapping; });
    var unit = new T.PlaneGeometry(1, 1);
    // runnerwip：夜里的星星和月亮（在云后面、天空球前面）
    var stars = new T.Mesh(unit, new T.MeshBasicMaterial({ map: starTex(), transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    stars.renderOrder = -905; stars.visible = false; g.add(stars);
    var moon = new T.Mesh(unit, new T.MeshBasicMaterial({ map: moonTex(), transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    moon.renderOrder = -904; moon.visible = false; g.add(moon);
    var cloud = new T.Mesh(unit, new T.MeshBasicMaterial({ map: S.tex['run-clouds'], transparent: true, depthWrite: false, fog: false }));
    cloud.renderOrder = -900; g.add(cloud);
    var pano = new T.Mesh(unit, new T.MeshBasicMaterial({ map: S.tex['run-town'], transparent: true, depthWrite: false, fog: false }));
    pano.renderOrder = -890; g.add(pano);
    // 换图时第二张远景（交叉淡入）
    var pano2 = new T.Mesh(unit, new T.MeshBasicMaterial({ map: S.tex['run-harbor'], transparent: true, depthWrite: false, fog: false }));
    pano2.renderOrder = -889; pano2.visible = false; g.add(pano2);
    var fx = new T.Group(); g.add(fx);
    // 萤火虫光点贴图
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.25, 'rgba(230,255,140,0.9)'); gr.addColorStop(1, 'rgba(180,255,120,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    var glow = new T.CanvasTexture(c); glow.colorSpace = T.SRGBColorSpace;
    var parts = [];
    // 0–35 跟着地图（花瓣 / 海鸥 / 萤火虫），36–47 是夜里在所有地图都有的萤火虫
    for (var i = 0; i < 48; i++) {
      var sp = new T.Sprite(new T.SpriteMaterial({ map: S.tex['run-petal'], transparent: true, depthWrite: false }));
      sp.visible = false; fx.add(sp);
      parts.push({ s: sp, kind: '', x: 0, y: 0, z: 0, vx: 0, vy: 0, ph: Math.random() * 6.28, f: 0 });
    }
    g.add(fx);
    scene.add(g);
    S.layers = g;
    S.L = { cloud: cloud, pano: pano, pano2: pano2, stars: stars, moon: moon, fx: fx, parts: parts, glow: glow, theme: '' };
  }
  function starTex() {
    var c = document.createElement('canvas'); c.width = 512; c.height = 256;
    var x = c.getContext('2d'), seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var i = 0; i < 120; i++) {
      var px = rnd() * 512, py = Math.pow(rnd(), 1.4) * 200 + 4, r = 0.7 + rnd() * 1.5;
      x.fillStyle = 'rgba(255,' + (240 + Math.floor(rnd() * 15)) + ',' + (200 + Math.floor(rnd() * 55)) + ',' + (0.55 + rnd() * 0.45) + ')';
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    x.strokeStyle = 'rgba(255,248,210,0.95)'; x.lineCap = 'round';
    for (var j = 0; j < 12; j++) {
      var sx = rnd() * 512, sy = rnd() * 150 + 8, s = 3 + rnd() * 4;
      x.lineWidth = 1.6; x.beginPath(); x.moveTo(sx - s, sy); x.lineTo(sx + s, sy); x.moveTo(sx, sy - s); x.lineTo(sx, sy + s); x.stroke();
      x.fillStyle = '#fffbe6'; x.beginPath(); x.arc(sx, sy, 1.6, 0, Math.PI * 2); x.fill();
    }
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping;
    return t;
  }
  function moonTex() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 20, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,246,200,0.55)'); g.addColorStop(1, 'rgba(255,246,200,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#fff6cf'; x.strokeStyle = '#3d2b1f'; x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 30, 0, Math.PI * 2); x.fill(); x.stroke();
    x.fillStyle = 'rgba(230,214,160,0.9)'; [[54, 56, 6], [74, 70, 5], [60, 76, 4]].forEach(function (k) { x.beginPath(); x.arc(k[0], k[1], k[2], 0, Math.PI * 2); x.fill(); });
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function dotTex(name, draw) {
    if (S.tex[name]) return S.tex[name];
    var c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d'));
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return (S.tex[name] = t);
  }
  var SPRINKLE = [0xff7aa8, 0xffd166, 0x8fe3cf, 0xc9a7ff, 0x8fd6f5, 0xffffff];
  function spawn(p, theme, camZ, first) {
    p.kind = theme;
    var m = p.s.material;
    m.color.setHex(0xffffff);
    if (theme === 'candy') {        // 0.10.208 糖果乐园：彩色糖针
      m.map = dotTex('__sprinkle', function (x) { x.fillStyle = '#ffffff'; x.strokeStyle = 'rgba(61,43,31,0.6)'; x.lineWidth = 4; x.beginPath(); x.moveTo(20, 24); x.arcTo(56, 24, 56, 40, 8); x.arcTo(56, 40, 8, 40, 8); x.arcTo(8, 40, 8, 24, 8); x.arcTo(8, 24, 56, 24, 8); x.closePath(); x.fill(); x.stroke(); });
      m.color.setHex(SPRINKLE[Math.floor(Math.random() * SPRINKLE.length)]); m.blending = T.NormalBlending; m.opacity = 1;
      p.x = rand(-13, 13); p.y = rand(2, 13); p.z = camZ + (first ? rand(8, 90) : rand(70, 95));
      p.vx = rand(-0.5, 0.5); p.vy = rand(-1.4, -0.7); p.size = rand(0.3, 0.5);
    } else if (theme === 'snow') {  // 奶昔雪原：慢慢飘的雪花
      m.map = dotTex('__snow', function (x) { var g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
      m.blending = T.NormalBlending; m.opacity = 0.95;
      p.x = rand(-15, 15); p.y = rand(1, 14); p.z = camZ + (first ? rand(6, 90) : rand(60, 95));
      p.vx = rand(-0.4, 0.4); p.vy = rand(-1.6, -0.8); p.size = rand(0.22, 0.5);
    } else if (theme === 'desert') { // 焦糖沙丘：被风吹着横飘的沙粒
      m.map = dotTex('__dust', function (x) { var g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(255,240,210,1)'); g.addColorStop(1, 'rgba(255,240,210,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); });
      m.color.setHex(0xf3d29a); m.blending = T.NormalBlending; m.opacity = 0.75;
      p.x = rand(-16, 16); p.y = rand(0.4, 4.5); p.z = camZ + (first ? rand(6, 80) : rand(50, 90));
      p.vx = rand(2.5, 4.5); p.vy = rand(-0.1, 0.2); p.size = rand(0.18, 0.4);
    } else if (theme === 'town') {
      m.map = S.tex['run-petal']; m.blending = T.NormalBlending; m.opacity = 0.95;
      p.x = rand(-13, 13); p.y = rand(2, 13); p.z = camZ + (first ? rand(8, 90) : rand(70, 95));
      p.vx = rand(-0.6, 0.6); p.vy = rand(-0.9, -0.4); p.size = rand(0.35, 0.6);
    } else if (theme === 'harbor') {
      m.map = S.tex['run-gull1']; m.blending = T.NormalBlending; m.opacity = 1;
      var dir = Math.random() < 0.5 ? -1 : 1;
      p.x = -dir * rand(30, 70); p.y = rand(13, 26); p.z = camZ + rand(45, 95);
      p.vx = dir * rand(5, 9); p.vy = rand(-0.3, 0.3); p.size = rand(2.2, 3.2); p.f = Math.random();
    } else {
      // 森林萤火虫；'night' 是夜里所有地图都有的萤火虫（范围更宽一点）
      m.map = S.tex.__glow || (S.tex.__glow = S.L.glow); m.blending = T.AdditiveBlending; m.opacity = 1;
      var side = Math.random() < 0.5 ? -1 : 1, wide = theme === 'night';
      p.x = side * rand(3.6, wide ? 15 : 13); p.y = rand(0.5, wide ? 7 : 5.5); p.z = camZ + (first ? rand(6, 90) : rand(70, 95));
      p.vx = rand(-0.3, 0.3); p.vy = rand(-0.2, 0.2); p.size = rand(0.35, 0.6);
    }
    m.needsUpdate = true;
  }
  // from / to / k：两张地图和过渡比例（不换图时 from === to、k = 0）；d：天色 {sun, night}
  function stepLayers(scene, camera, dt, from, to, k, d) {
    var L = S.L, A = THEMES[from], B = THEMES[to], theme = k < 0.5 ? from : to;
    var cp = camera.position, dir = camera.getWorldDirection(S.v1 || (S.v1 = new T.Vector3()));
    dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
    var yaw = Math.atan2(dir.x, dir.z);
    // 宽度按当前画面的水平视角铺满；贴图按固定“一张多宽”重复，竖屏横屏看到的大小一样
    var halfH = Math.atan(Math.tan(camera.fov * Math.PI / 360) * (camera.aspect || 0.5));
    var place = function (m, c) {
      var w = 2 * c.d * Math.tan(halfH) * 1.2 + 20;
      m.scale.set(w, c.h, 1);
      m.position.set(cp.x + dir.x * c.d, c.base + c.h / 2, cp.z + dir.z * c.d);
      m.rotation.set(0, yaw + Math.PI, 0);
      return w;
    };
    // 远景：两张交叉淡入，按天色乘色
    var pw = place(L.pano, PANO); place(L.pano2, PANO);
    var tint = tod(S.c3.setRGB(1, 1, 1), 'pano', d);
    [[L.pano, from, (from === to ? 1 : 1 - k) * (NEW_THEMES[from] ? 0 : 1)], [L.pano2, to, (from === to ? 0 : k) * (NEW_THEMES[to] ? 0 : 1)]].forEach(function (q) {   // 0.10.209 新地图用立体远山，不画平面远景
      var m = q[0], th = THEMES[q[1]], tx = S.tex[th.pano];
      if (m.material.map !== tx) { m.material.map = tx; m.material.needsUpdate = true; }
      m.visible = q[2] > 0.004; m.material.opacity = q[2]; m.material.color.copy(tint);
      tx.repeat.x = pw / PANO.tile; tx.offset.x = (1 - tx.repeat.x) / 2 + (th.shift || 0);
    });
    var cw = place(L.cloud, CLOUD);
    L.cloud.material.map.repeat.x = cw / CLOUD.tile;
    L.cloud.material.map.offset.x += dt * 0.004;
    L.cloud.material.color.copy(tod(S.c3.setHex(A.cloud).lerp(S.c4.setHex(B.cloud), k), 'cloud', d));
    L.cloud.material.opacity = 1 - 0.4 * d.night;
    // 星星、月亮（森林远景自带月亮）
    var t = performance.now() / 1000, calm = !!(window.NaiwaHost && NaiwaHost.reduced && NaiwaHost.reduced());
    L.stars.visible = d.night > 0.01;
    if (L.stars.visible) { var sw = place(L.stars, STARS); L.stars.material.map.repeat.x = sw / STARS.tile; L.stars.material.opacity = d.night * (calm ? 0.9 : 0.8 + 0.2 * Math.sin(t * 1.7)); }
    var forest = (from === 'forest' ? 1 - k : 0) + (to === 'forest' && to !== from ? k : 0);
    var mo = d.night * (1 - forest);
    L.moon.visible = mo > 0.01;
    if (L.moon.visible) {
      // 画面左上（镜头朝 +z 时，世界 +x 在画面左边），避开右上的饼干数
      L.moon.scale.set(20, 20, 1);
      L.moon.position.set(cp.x + dir.x * 220 + dir.z * 0.26 * pw, 48, cp.z + dir.z * 220 - dir.x * 0.26 * pw);
      L.moon.rotation.set(0, yaw + Math.PI, 0);
      L.moon.material.opacity = mo;
    }
    // 小生命：换图时不一下子全换，每个飞出画面后再按新地图出来
    var n = theme === 'harbor' ? 6 : theme === 'town' ? 26 : theme === 'candy' ? 28 : theme === 'snow' ? 36 : theme === 'desert' ? 16 : 34, fresh = L.theme === '';
    L.theme = theme;
    var sp = S.speed;
    L.parts.forEach(function (p, i) {
      var night = i >= 36;
      if (!p.kind) {
        if (night ? d.night > 0.03 : i < n) { spawn(p, night ? 'night' : theme, cp.z, fresh || night); p.s.visible = true; }
        else return;
      }
      if (p.kind === 'harbor') {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.f += dt;
        if (p.f > 0.18) { p.f = 0; p.s.material.map = p.s.material.map === S.tex['run-gull1'] ? S.tex['run-gull2'] : S.tex['run-gull1']; }
        if (Math.abs(p.x) > 75) { if (i < n) spawn(p, theme, cp.z); else { p.kind = ''; p.s.visible = false; return; } }
        p.s.scale.set(p.size * (p.vx < 0 ? -1 : 1), p.size, 1);
      } else {
        p.z -= sp * dt;
        p.x += (p.vx + Math.sin(t * 1.3 + p.ph) * 0.5) * dt;
        p.y += (p.vy + (p.kind === 'forest' || p.kind === 'night' ? Math.cos(t * 2 + p.ph) * 0.4 : 0)) * dt;
        if (p.kind === 'town' || p.kind === 'candy') { p.s.material.rotation = t * 1.5 + p.ph; if (p.y < 0.3) p.y = rand(8, 13); }
        if (p.kind === 'snow' && p.y < 0.15) p.y = rand(9, 14);
        if (p.kind === 'desert' && p.x > 17) p.x = -17;
        if (p.kind === 'forest') p.s.material.opacity = 0.55 + 0.45 * Math.sin(t * 3 + p.ph);
        if (p.kind === 'night') p.s.material.opacity = d.night * (0.55 + 0.45 * Math.sin(t * 3 + p.ph));
        if (p.z < cp.z + 1.5) {
          if (night) { if (d.night > 0.03) spawn(p, 'night', cp.z); else { p.kind = ''; p.s.visible = false; return; } }
          else if (i < n) spawn(p, theme, cp.z);
          else { p.kind = ''; p.s.visible = false; return; }
        }
        p.s.scale.set(p.size, p.size, 1);
      }
      p.s.position.set(p.x, p.y, p.z);
    });
  }
  // 挂在游戏风景段上的装饰：小镇彩旗串、森林发光小灯笼串（只装一次，跟着风景段一起滚；按每段路自己的地图挂）
  function decorate(scene) {
    var ch = scene.children;
    for (var i = 0; i < ch.length; i++) {
      var g = ch[i], m = /^route-(town|forest)-/.exec(g.name || '');
      if (!m || S.decorated.has(g)) continue;
      S.decorated.add(g);
      g.add(m[1] === 'town' ? bunting() : lanterns());
      S.stats.decor++;
    }
  }
  // 0.10.208 新地图的路边摆设：挂在借来的路段上（小镇段 → 糖果、码头段 → 沙丘、森林段 → 雪原），每帧按这段路所在的地图显示
  var THEME_OF_BASE = { town: 'candy', harbor: 'desert', forest: 'snow' };
  function propKit() {
    var pos = [], nor = [], col = [];
    var api = {
      add: function (geo, color, p, r, sc) {
        var m4 = new T.Matrix4().compose(new T.Vector3(p[0], p[1], p[2]), new T.Quaternion().setFromEuler(new T.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0)), new T.Vector3(sc ? sc[0] : 1, sc ? sc[1] : 1, sc ? sc[2] : 1));
        var g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m4);
        var a = g.attributes.position, nn = g.attributes.normal, c = new T.Color(color);
        for (var i = 0; i < a.count; i++) { pos.push(a.getX(i), a.getY(i), a.getZ(i)); nor.push(nn.getX(i), nn.getY(i), nn.getZ(i)); col.push(c.r, c.g, c.b); }
        if (g !== geo) g.dispose(); geo.dispose(); return api;
      },
      cyl: function (rt, rb, h, c, x, y, z, rx, ry, rz) { return api.add(new T.CylinderGeometry(rt, rb, h, 12), c, [x, y, z], [rx || 0, ry || 0, rz || 0]); },
      ball: function (r, c, x, y, z, sx, sy, sz) { return api.add(new T.SphereGeometry(r, 12, 8), c, [x, y, z], null, [sx || 1, sy || 1, sz || 1]); },
      cone: function (r, h, c, x, y, z) { return api.add(new T.ConeGeometry(r, h, 12), c, [x, y, z]); },
      torus: function (R0, r, c, x, y, z, rx, ry, rz, arc) { return api.add(new T.TorusGeometry(R0, r, 8, 18, arc || Math.PI * 2), c, [x, y, z], [rx || 0, ry || 0, rz || 0]); },
      build: function () { var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
    };
    return api;
  }
  function themePropGeo(theme) {
    S.propGeo = S.propGeo || {};
    if (S.propGeo[theme]) return S.propGeo[theme];
    var k = propKit();
    [[1, 5], [-1, 17]].forEach(function (q, idx) {
      var sx = q[0] * 6.55, z = q[1];
      if (theme === 'candy') {
        if (idx === 0) {
          k.cyl(0.09, 0.09, 2.4, '#fff6ea', sx, 1.2, z);
          k.cyl(0.8, 0.8, 0.2, '#ffd166', sx, 2.75, z, 0, 0, Math.PI / 2);
          for (var r = 0; r < 3; r++) k.torus(0.64 - r * 0.2, 0.06, r % 2 ? '#ff5d8f' : '#8fe3cf', sx - q[0] * 0.11, 2.75, z, 0, Math.PI / 2, r, Math.PI * 1.6);
          k.ball(0.45, '#ff9fcf', sx + 0.6, 0.3, z + 1.6, 1, 0.7, 1); k.ball(0.35, '#bdeedc', sx - 0.4, 0.25, z + 2.4, 1, 0.7, 1);
        } else {
          for (var i = 0; i < 5; i++) k.cyl(0.13, 0.13, 0.5, i % 2 ? '#fff6ea' : '#ff5d8f', sx, 0.25 + i * 0.5, z);
          k.torus(0.36, 0.13, '#ff5d8f', sx + q[0] * 0.36, 2.5, z, 0, 0, q[0] > 0 ? 0 : Math.PI, Math.PI);
          k.ball(0.4, '#c9a7ff', sx - 0.5, 0.28, z - 1.5, 1, 0.7, 1);
        }
      } else if (theme === 'desert') {
        if (idx === 0) {
          k.cyl(0.34, 0.36, 2.6, '#6dbb72', sx, 1.3, z); k.ball(0.34, '#6dbb72', sx, 2.6, z);
          k.cyl(0.18, 0.18, 0.8, '#6dbb72', sx, 1.5, z - 0.5, Math.PI / 2, 0, 0); k.cyl(0.18, 0.18, 0.9, '#6dbb72', sx, 1.9, z - 0.9); k.ball(0.18, '#6dbb72', sx, 2.35, z - 0.9);
          k.cyl(0.16, 0.16, 0.6, '#6dbb72', sx, 1.2, z + 0.4, Math.PI / 2, 0, 0); k.cyl(0.16, 0.16, 0.6, '#6dbb72', sx, 1.45, z + 0.7); k.ball(0.16, '#6dbb72', sx, 1.75, z + 0.7);
          k.ball(0.14, '#ff6f91', sx, 2.92, z, 1, 0.7, 1);
        } else {
          k.ball(0.75, '#d9a066', sx, 0.3, z, 1.3, 0.75, 1); k.ball(0.5, '#e8b77d', sx - q[0] * 0.2, 0.75, z + 0.9, 1.1, 0.8, 1); k.ball(0.35, '#c98d55', sx + q[0] * 0.3, 0.2, z - 1.0, 1, 0.7, 1);
        }
      } else {
        if (idx === 0) {
          k.cyl(0.14, 0.18, 0.7, '#7d5636', sx, 0.35, z);
          [[1.1, 1.1, 1.0], [0.85, 0.95, 1.75], [0.55, 0.8, 2.4]].forEach(function (c) { k.cone(c[0], c[1], '#4f8f86', sx, c[2], z); k.cone(c[0] * 0.62, c[1] * 0.42, '#ffffff', sx, c[2] + c[1] * 0.3, z); });
          k.ball(0.55, '#ffffff', sx - 0.4, 0.15, z + 1.2, 1.3, 0.5, 1);
        } else {
          k.ball(0.55, '#ffffff', sx, 0.5, z, 1, 0.92, 1); k.ball(0.38, '#ffffff', sx, 1.25, z);
          k.cyl(0.36, 0.36, 0.09, '#e65a5a', sx, 1.0, z); k.ball(0.05, '#1b1b22', sx - q[0] * 0.33, 1.32, z - 0.12); k.ball(0.05, '#1b1b22', sx - q[0] * 0.33, 1.32, z + 0.12);
          k.cone(0.05, 0.28, '#ff9f43', sx - q[0] * 0.42, 1.24, z);
          k.ball(0.5, '#f4fbff', sx + 0.3, 0.12, z - 1.3, 1.4, 0.45, 1);
        }
      }
    });
    return (S.propGeo[theme] = k.build());
  }
  function themeProps(scene, info, quality) {
    var P = window.NaiwaRunnerPlus, has = P && P.themeAt && info;
    var ch = scene.children;
    for (var i = 0; i < ch.length; i++) {
      var g = ch[i], m = /^route-(town|harbor|forest)-/.exec(g.name || '');
      if (!m) continue;
      var th = THEME_OF_BASE[m[1]], u = g.userData;
      if (!u.nwProps) {
        if (!has) continue;
        var mesh = new T.Mesh(themePropGeo(th), S.propMat || (S.propMat = new T.MeshToonMaterial({ vertexColors: true, gradientMap: gradient() })));
        mesh.userData.naiwaDecor = true; mesh.castShadow = true; mesh.name = 'naiwa-theme-props';
        g.add(mesh); u.nwProps = mesh; S.stats.decor++;
        // 原来的彩旗 / 灯笼在新地图里也留着（糖果、雪原上挺搭）
      }
      var on = !!has && g.visible && P.themeAt(info.d + g.position.z + 12) === th;
      if (u.nwProps.visible !== on) u.nwProps.visible = on;
    }
  }

  // ================================================================ 0.10.209 新地图自己的房子（Blender 建模，art/make_runner_houses.py）
  // 运行包两边的布景是一组一组的（没有名字；小镇是几块网格的房子，港口是单块灯塔 / 小屋，森林是成片树丛）。在糖果 / 沙丘 / 雪原里把原来的子物体藏起来，
  // 挂上这张图自己的一块地（右边原样、左边镜像），回到原来三张图时还原。每 6 块地大约一块是地标。
  var NEW_THEMES = { candy: 1, desert: 1, snow: 1 };
  var HOUSE_SETS = { candy: ['candy_a', 'candy_b', 'candy_c', 'candy_l'], desert: ['desert_a', 'desert_b', 'desert_c', 'desert_l'], snow: ['snow_a', 'snow_b', 'snow_c', 'snow_l'] };
  function assetUrl(rel) { try { return new URL(rel, SRC || new URL('assets/runner/runner-skin.js', location.href).href).href; } catch (e) { return './assets/runner/' + rel; } }
  function houseLoad() {
    if (S.houses || S.housesLoading || S.housesFailed) return;
    var loader = null; try { loader = window.NaiwaHost && window.NaiwaHost.gltf && window.NaiwaHost.gltf(); } catch (e) {}
    if (!loader) return;
    S.housesLoading = true;
    loader.load(assetUrl('houses/runner-houses.glb?v=' + HOUSEV), function (gltf) {
      try {
        var geos = {};
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse(function (o) {
          if (!o.isMesh) return;
          var gg = o.geometry.clone(); gg.applyMatrix4(o.matrixWorld); gg.computeBoundingSphere();
          geos[o.name] = gg;
        });
        S.houses = geos;
      } catch (e) { S.housesFailed = true; }
      S.housesLoading = false;
    }, null, function () { S.housesFailed = true; S.housesLoading = false; });
  }
  function nightU() { return S.nightU || (S.nightU = { value: 0 }); }
  function houseMat() {
    if (S.houseMat) return S.houseMat;
    var m = new T.MeshToonMaterial({ vertexColors: true, gradientMap: gradient() });
    // 顶点颜色的透明度 < 1 是会发光的窗户 / 灯：白天微微亮，夜里亮起来
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uNight = nightU();
      sh.fragmentShader = 'uniform float uNight;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef USE_COLOR_ALPHA\n  float nwGlow = 1.0 - vColor.a;\n#else\n  float nwGlow = 0.0;\n#endif\n  diffuseColor.a = 1.0;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * nwGlow * (0.35 + 1.5 * uNight);');
    };
    m.customProgramCacheKey = function () { return 'naiwa-run-house'; };
    return (S.houseMat = m);
  }
  function hash01(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function lotOf(g) {
    var u = g.userData;
    if (u.nwLot !== undefined) return u.nwLot;
    u.nwLot = null;
    // 小镇是一栋栋房子（几块网格一组），港口是单块的灯塔 / 小屋，森林是成片的树丛：都按“在路一侧、离路 6.5 米外”认
    if (g.name || !g.isGroup || !g.children.length) return null;
    var bb = (S.bb || (S.bb = new T.Box3())).makeEmpty();
    g.updateMatrixWorld(true);
    g.traverse(function (o) { if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); S.bb2 = (S.bb2 || new T.Box3()).copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bb.union(S.bb2); } });
    if (bb.isEmpty()) return null;
    var inner = Math.min(Math.abs(bb.min.x), Math.abs(bb.max.x));
    if (bb.min.x * bb.max.x <= 0 || inner < 6.5 || inner > 20 || bb.max.y > 14 || bb.max.z - bb.min.z < 3 || bb.max.z - bb.min.z > 26) return null;
    u.nwLot = { side: bb.min.x > 0 ? 1 : -1, cz: (bb.min.z + bb.max.z) / 2 - g.position.z, inner: inner, kind: g.children.length === 1 && bb.max.z - bb.min.z > 12 ? 'grove' : 'house' };
    return u.nwLot;
  }
  function themeHouses(scene, info) {
    var P = window.NaiwaRunnerPlus;
    if (!P || !P.themeAt || !info) return;
    houseLoad();
    var ready = !!S.houses, ch = scene.children;
    for (var i = 0; i < ch.length; i++) {
      var g = ch[i];
      if (!g.isGroup || g.name) continue;
      var L = lotOf(g);
      if (!L) continue;
      var u = g.userData, w = info.d + g.position.z + L.cz, th = P.themeAt(w), set = ready ? HOUSE_SETS[th] : null;
      var key = Math.round(w / 9) * 2 + (L.side > 0 ? 1 : 0), r = hash01(key);
      // 雪原借的是森林：留三分之一的雪松林，其余换成小屋
      if (set && th === 'snow' && L.kind === 'grove' && hash01(key + 0.25) < 0.34) set = null;
      var want = !!set;
      if (want) {
        var name = set[r < 0.17 ? 3 : Math.floor(hash01(key + 0.5) * 3) % 3];
        var mesh = u.nwHouse;
        if (!mesh) {
          mesh = u.nwHouse = new T.Mesh(S.houses[name], houseMat());
          mesh.userData.naiwaDecor = true; mesh.name = 'naiwa-theme-house'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
          g.add(mesh);
        }
        if (u.nwHouseName !== name || u.nwHouseZ !== Math.round(g.position.z * 0 + L.cz * 100) || mesh.parent !== g) {
          if (mesh.parent !== g) g.add(mesh);
          if (S.houses[name]) mesh.geometry = S.houses[name];
          u.nwHouseName = name; u.nwHouseZ = Math.round(L.cz * 100);
          // 想要的世界位置：路的这一边、贴着原来那块地的里侧；左边镜像。运行包只会沿 z 平移整组，所以换算成组里的固定位置就行
          g.updateMatrixWorld(true);
          var want4 = (S.m4a || (S.m4a = new T.Matrix4())).makeScale(L.side, 1, 1).setPosition(L.side * 7.6, 0, g.position.z + L.cz);
          mesh.matrix.copy((S.m4b || (S.m4b = new T.Matrix4())).copy(g.matrixWorld).invert()).multiply(want4);
          mesh.matrixWorldNeedsUpdate = true;
        }
        if (!mesh.visible) mesh.visible = true;
      } else if (u.nwHouse && u.nwHouse.visible) u.nwHouse.visible = false;
      if (u.nwHid !== want) {
        u.nwHid = want;
        for (var j = 0; j < g.children.length; j++) {
          var c = g.children[j];
          if (c === u.nwHouse) continue;
          if (want) { c.userData.nwWas = c.visible; c.visible = false; c.userData.nwHidden = true; }
          else if (c.userData.nwHidden) { c.visible = c.userData.nwWas !== false; c.userData.nwHidden = false; }
        }
      }
    }
  }

  // ================================================================ 0.10.209 新地图的远景：真的立体山（以前是一张画）
  // 两排山跟着镜头走（中景 95～125 米、远景 150～185 米，越远越淡），换图时旧的山沉下去、新的山升起来；
  // 路两边 27～75 米还有一圈会跟着跑动往后退的近处山坡，上面长着树 / 仙人掌 / 棒棒糖（四块轮流接上）。
  var VISTA = {
    candy: { mid: { cols: ['#ffb5d4', '#a9e8d2', '#cdb8ff', '#ffe09a'], h: 22 }, far: { cols: ['#ffd3e6', '#c9f1e3', '#e2d6ff'], h: 34 }, hill: '#ffd6e8', hill2: '#c6f0df' },
    desert: { mid: { cols: ['#e9a46a', '#d98b57', '#f2c487'], h: 24 }, far: { cols: ['#f0b47e', '#e8a774'], h: 30 }, hill: '#f2cf96', hill2: '#e8b979' },
    snow: { mid: { cols: ['#93a9c4', '#a9bdd6'], h: 34 }, far: { cols: ['#b3c6de', '#c4d4e8'], h: 52 }, hill: '#f4f8ff', hill2: '#e2ecf7' }
  };
  var VL = { mid: { z0: 95, z1: 125, par: 0.75, haze: 0.28, seed: 3 }, far: { z0: 150, z1: 185, par: 0.9, haze: 0.55, seed: 11 } };
  function vistaMat(haze, fog) {
    var m = new T.MeshToonMaterial({ vertexColors: true, gradientMap: gradient(), fog: !!fog });
    var hz = { value: haze };
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uHaze = S.hazeU || (S.hazeU = { value: new T.Color(0xffffff) }); sh.uniforms.uHazeK = hz;
      sh.vertexShader = 'varying float vNwY;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vNwY = position.y;');
      sh.fragmentShader = 'uniform vec3 uHaze;\nuniform float uHazeK;\nvarying float vNwY;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
        '#include <dithering_fragment>\n  float nwK = uHazeK + (1.0 - uHazeK) * 0.55 * step(0.2, uHazeK) * (1.0 - smoothstep(-6.0, 9.0, vNwY));\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, nwK);');
    };
    m.customProgramCacheKey = function () { return 'naiwa-vista-' + haze + (fog ? 'f' : ''); };
    return m;
  }
  function seeded(seed) { return function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
  // 一排山：x 方向 ±260 米，前排埋在地平线下，后排是山脊；颜色按主题（雪顶、岩层、糖果山一座一个颜色）
  function ridgeGeo(theme, layer) {
    var V = VISTA[theme][layer], Lr = VL[layer], rnd = seeded(Lr.seed * 97 + theme.length * 13);
    var N = 130, M = 6, X0 = -260, X1 = 260, H = V.h;
    var bumps = [];
    for (var b = 0; b < 26; b++) bumps.push({ x: X0 + (X1 - X0) * (b + rnd() * 0.8) / 26, w: 14 + rnd() * 24, h: 0.45 + rnd() * 0.55, c: Math.floor(rnd() * V.cols.length) });
    var hAt = function (x) {
      var y = 0, best = 0, bi = 0;
      for (var i = 0; i < bumps.length; i++) {
        var q = bumps[i], t = (x - q.x) / q.w, v;
        if (theme === 'snow') v = q.h * Math.max(0, 1 - Math.abs(t)) * (1 + 0.08 * Math.sin(x * 0.9 + i));          // 尖峰
        else if (theme === 'desert') v = q.h * (layer === 'mid' ? Math.min(1, Math.max(0, 1.6 - Math.abs(t) * 1.6) * 1.15) : Math.exp(-t * t * 1.4));   // 中景平顶台地、远景沙丘
        else v = q.h * Math.sqrt(Math.max(0, 1 - t * t));                                                     // 圆圆的糖果山
        if (v > best) { best = v; bi = i; }
        y = Math.max(y, v);
      }
      return { y: 0.18 + y * 0.82, c: bumps[bi].c };
    };
    var pos = [], col = [], idx = [], c = new T.Color(), cap = new T.Color(theme === 'snow' ? 0xffffff : theme === 'candy' ? 0xfff6fb : 0xf6d3a0);
    for (var iz = 0; iz <= M; iz++) {
      var tz = iz / M, z = Lr.z0 + (Lr.z1 - Lr.z0) * tz, shape = Math.pow(Math.sin(tz * Math.PI / 2), 1.3);
      for (var ix = 0; ix <= N; ix++) {
        var x = X0 + (X1 - X0) * ix / N, hh = hAt(x), y = -8 + (H * hh.y + 8) * shape;
        if (theme === 'snow' && iz > 1) y += (hash01(ix * 7 + iz * 131) - 0.5) * 2.2;          // 岩石面上的起伏
        pos.push(x, y, z);
        c.set(V.cols[hh.c]);
        if (theme === 'snow' && y > H * (0.5 + 0.12 * hash01(ix))) c.lerp(cap, 0.92);
        if (theme === 'desert' && layer === 'mid') { var band = Math.floor(y / 3.2); if (band % 2) c.multiplyScalar(0.9); if (y > H * 0.86 * hh.y) c.lerp(cap, 0.35); }
        if (theme === 'candy') { if (y > H * 0.7 * hh.y + 1) c.lerp(cap, 0.55); else if (Math.floor((x + y * 0.8) / 5) % 2) c.lerp(cap, 0.18); }
        col.push(c.r, c.g, c.b);
      }
    }
    for (var a = 0; a < M; a++) for (var bx = 0; bx < N; bx++) {
      var p0 = a * (N + 1) + bx, p1 = p0 + 1, p2 = p0 + N + 1, p3 = p2 + 1;
      idx.push(p0, p2, p1, p1, p2, p3);
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  // 中景山上加点东西：糖果山顶的棉花糖树、台地上的仙人掌剪影、雪山脚下的松林
  function ridgeDeco(theme, k) {
    var rnd = seeded(theme.length * 31 + 7), H = VISTA[theme].mid.h, z = VL.mid.z0 + 10;
    for (var i = 0; i < 26; i++) {
      var x = -220 + 440 * (i + rnd()) / 26, s = 2.2 + rnd() * 1.6;
      if (theme === 'candy') { k.cyl(0.35 * s, 0.45 * s, 3.2 * s, '#fff6ea', x, 1.6 * s - 4, z); k.ball(1.6 * s, ['#ff9fcf', '#9fd6f5', '#c9a7ff'][i % 3], x, 3.6 * s - 4, z); }
      else if (theme === 'desert') { k.cyl(0.5 * s, 0.6 * s, 4 * s, '#6dbb72', x, 2 * s - 5, z); k.cyl(0.3 * s, 0.3 * s, 1.6 * s, '#6dbb72', x + 1.1 * s, 1.8 * s - 5, z); }
      else { k.cone(1.6 * s, 4.6 * s, '#3f7f6a', x, 2.3 * s - 6, z); k.cone(0.9 * s, 1.8 * s, '#ffffff', x, 3.4 * s - 6, z); }
    }
    return H;
  }
  function vistaFor(theme) {
    S.vista = S.vista || {};
    if (S.vista[theme]) return S.vista[theme];
    var g = new T.Group(); g.name = 'naiwa-vista-' + theme; g.userData.naiwaDecor = true;
    ['far', 'mid'].forEach(function (layer) {
      var m = new T.Mesh(ridgeGeo(theme, layer), vistaMat(VL[layer].haze));
      m.userData.naiwaDecor = true; m.userData.layer = layer; m.frustumCulled = false;
      g.add(m);
      if (layer === 'mid') {
        var k = propKit(); ridgeDeco(theme, k);
        var dm = new T.Mesh(k.build(), m.material); dm.userData.naiwaDecor = true; dm.userData.layer = 'mid'; dm.frustumCulled = false;
        g.add(dm);
      }
    });
    g.visible = false;
    S.layers.add(g);
    return (S.vista[theme] = g);
  }
  // 近处山坡：右边一块 60 米长、x 27～75 米，按地形高度摆东西；左边镜像
  function hillGeo(theme, variant) {
    var rnd = seeded(theme.length * 53 + variant * 17 + 5), V = VISTA[theme];
    var NX = 12, NZ = 15, X0 = 25, X1 = 78, LEN = 60;
    var hAt = function (x, z) {
      var t = (x - X0) / (X1 - X0);
      var base = theme === 'snow' ? 13 : theme === 'desert' ? 8 : 9;
      return -0.4 + base * Math.pow(t, 1.4) + 1.6 * Math.sin(z * 0.11 + variant * 2.1) * t + 1.1 * Math.sin(z * 0.27 + x * 0.13 + variant) * t;
    };
    var pos = [], col = [], idx = [], c = new T.Color(), c2 = new T.Color(V.hill2);
    for (var iz = 0; iz <= NZ; iz++) for (var ix = 0; ix <= NX; ix++) {
      var x = X0 + (X1 - X0) * ix / NX, z = LEN * iz / NZ, y = hAt(x, z);
      pos.push(x, y, z);
      c.set(V.hill).lerp(c2, 0.5 + 0.5 * Math.sin(x * 0.21 + z * 0.17 + variant));
      col.push(c.r, c.g, c.b);
    }
    for (var a = 0; a < NZ; a++) for (var b = 0; b < NX; b++) {
      var p0 = a * (NX + 1) + b, p1 = p0 + 1, p2 = p0 + NX + 1, p3 = p2 + 1;
      idx.push(p0, p2, p1, p1, p2, p3);
    }
    var k = propKit();
    for (var i = 0; i < 16; i++) {
      var x2 = X0 + 4 + rnd() * (X1 - X0 - 10), z2 = 3 + rnd() * (LEN - 6), y2 = hAt(x2, z2) - 0.2, s = 1.2 + rnd() * 1.3;
      if (theme === 'candy') {
        if (i % 3 === 0) { k.cyl(0.12 * s, 0.12 * s, 3.4 * s, '#fff6ea', x2, y2 + 1.7 * s, z2); k.cyl(1.1 * s, 1.1 * s, 0.3 * s, ['#ff7aa8', '#ffd166', '#8fd6f5', '#c9a7ff'][i % 4], x2, y2 + 3.6 * s, z2, Math.PI / 2, 0, 0); }
        else { k.cyl(0.18 * s, 0.24 * s, 2.4 * s, '#fff6ea', x2, y2 + 1.2 * s, z2); k.ball(1.25 * s, ['#ff9fcf', '#9fd6f5', '#c9a7ff', '#bdeedc'][i % 4], x2, y2 + 3.0 * s, z2); k.ball(0.85 * s, '#fff0f7', x2 + 0.7 * s, y2 + 2.6 * s, z2 - 0.4 * s); }
      } else if (theme === 'desert') {
        if (i % 3 === 0) k.ball(1.6 * s, '#d9a066', x2, y2 + 0.4 * s, z2, 1.4, 0.7, 1);
        else { k.cyl(0.35 * s, 0.4 * s, 2.8 * s, '#6dbb72', x2, y2 + 1.4 * s, z2); k.ball(0.35 * s, '#6dbb72', x2, y2 + 2.8 * s, z2); k.cyl(0.2 * s, 0.2 * s, 1.0 * s, '#6dbb72', x2 + 0.55 * s, y2 + 1.9 * s, z2); }
      } else {
        k.cyl(0.16 * s, 0.2 * s, 0.8 * s, '#7d5636', x2, y2 + 0.4 * s, z2);
        [[1.3, 1.6, 1.1], [1.0, 1.4, 2.0], [0.7, 1.2, 2.8]].forEach(function (q) { k.cone(q[0] * s, q[1] * s, '#3f7f6a', x2, y2 + q[2] * s, z2); k.cone(q[0] * 0.6 * s, q[1] * 0.45 * s, '#ffffff', x2, y2 + (q[2] + q[1] * 0.3) * s, z2); });
      }
    }
    var deco = k.build(), dp = deco.attributes.position, dn = deco.attributes.normal, dc = deco.attributes.color, base = pos.length / 3;
    var g = new T.BufferGeometry(), nor = [];
    var tmp = new T.BufferGeometry(); tmp.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); tmp.setIndex(idx); tmp.computeVertexNormals();
    var tn = tmp.attributes.normal; for (var q = 0; q < tn.count; q++) nor.push(tn.getX(q), tn.getY(q), tn.getZ(q));
    for (var v = 0; v < dp.count; v++) { pos.push(dp.getX(v), dp.getY(v), dp.getZ(v)); nor.push(dn.getX(v), dn.getY(v), dn.getZ(v)); col.push(dc.getX(v), dc.getY(v), dc.getZ(v)); idx.push(base + v); }
    tmp.dispose(); deco.dispose();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return g;
  }
  function hillsInit(cp) {
    if (S.hills) return S.hills;
    var mat = vistaMat(0.08, true), list = [];
    for (var side = -1; side <= 1; side += 2) for (var i = 0; i < 4; i++) {
      var m = new T.Mesh(new T.BufferGeometry(), mat);
      m.userData.naiwaDecor = true; m.scale.x = side; m.visible = false; m.receiveShadow = false;
      m.position.set(0, 0, cp.z - 20 + i * 60);
      m.userData.side = side; m.userData.i = i;
      S.layers.add(m); list.push(m);
    }
    return (S.hills = list);
  }
  function stepVista(camera, dt, from, to, k, info) {
    var any = NEW_THEMES[from] || NEW_THEMES[to] || (S.vista && Object.keys(S.vista).some(function (t) { return S.vista[t].visible; }));
    if (!any && !(S.hills && S.hills.some(function (m) { return m.visible; }))) return;
    var cp = camera.position;
    for (var th in NEW_THEMES) {
      var vis = from === to ? (th === from ? 1 : 0) : th === from ? 1 - k : th === to ? k : 0;
      if (vis <= 0.004 && !(S.vista && S.vista[th] && S.vista[th].visible)) continue;
      var g = vistaFor(th);
      g.visible = vis > 0.004;
      if (!g.visible) continue;
      var e = vis * vis * (3 - 2 * vis);                       // 沉下去 / 升起来
      g.children.forEach(function (m) {
        var L = VL[m.userData.layer];
        m.position.set(cp.x * L.par, -(1 - e) * (m.userData.layer === 'far' ? 70 : 45), cp.z);
      });
    }
    // 近处山坡：跟着世界往后退，退出镜头后接到最前面；每块按它自己所在的位置决定是哪张图
    var P = window.NaiwaRunnerPlus, list = hillsInit(cp), sp = S.speed;
    list.forEach(function (m) {
      m.position.z -= sp * dt;
      if (m.position.z < cp.z - 75) m.position.z += 240;
      var th = info && P && P.themeAt ? P.themeAt(info.d + m.position.z + 30) : '';
      if (!NEW_THEMES[th]) { if (m.visible) m.visible = false; return; }
      var key = th + ((m.userData.i + (m.userData.side > 0 ? 1 : 0)) % 2);
      if (m.userData.key !== key) {
        S.hillGeo = S.hillGeo || {};
        m.geometry = S.hillGeo[key] || (S.hillGeo[key] = hillGeo(th, (m.userData.i + (m.userData.side > 0 ? 1 : 0)) % 2));
        m.userData.key = key;
      }
      if (!m.visible) m.visible = true;
    });
  }
  function sagY(x, y0, span) { return y0 - 0.9 * (1 - (x / span) * (x / span)); }
  function bunting() {
    var g = new T.Group(); g.userData.naiwaDecor = true;
    var cols = [0xff8ca0, 0xffd45a, 0x8fd88c, 0x78c4f0, 0xffa86e, 0xbea0ff], span = 7.5, y0 = 10.5, n = 12;
    var pos = [], col = [], line = [];
    for (var i = 0; i <= 40; i++) { var x = -span + 2 * span * i / 40; line.push(x, sagY(x, y0, span), 0); }
    for (var k = 0; k < n; k++) {
      var x0 = -span + 2 * span * (k + 0.15) / n, x1 = -span + 2 * span * (k + 0.85) / n, xm = (x0 + x1) / 2;
      var c = new T.Color(cols[k % cols.length]);
      pos.push(x0, sagY(x0, y0, span), 0, xm, sagY(xm, y0, span) - 0.85, 0, x1, sagY(x1, y0, span), 0);
      for (var j = 0; j < 3; j++) col.push(c.r, c.g, c.b);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    var flags = new T.Mesh(geo, S.flagMat || (S.flagMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
    flags.userData.naiwaDecor = true; g.add(flags);
    var lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(line, 3));
    g.add(new T.Line(lg, S.lineMat || (S.lineMat = new T.LineBasicMaterial({ color: INK }))));
    return g;
  }
  function lanterns() {
    var g = new T.Group(); g.userData.naiwaDecor = true;
    var span = 7.5, y0 = 10.4, line = [];   // 挂得比镜头高（镜头 y 6.2），从头顶掠过
    for (var i = 0; i <= 40; i++) { var x = -span + 2 * span * i / 40; line.push(x, sagY(x, y0, span), 0); }
    var lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(line, 3));
    g.add(new T.Line(lg, S.lineMat || (S.lineMat = new T.LineBasicMaterial({ color: INK }))));
    var ball = S.lanternGeo || (S.lanternGeo = new T.SphereGeometry(0.28, 12, 8));
    var cols = [0xffe48a, 0xffb0c8, 0xb8f0a0];
    for (var k = 0; k < 7; k++) {
      var x0 = -span + 2 * span * (k + 0.5) / 7;
      var m = new T.Mesh(ball, S['lan' + k % 3] || (S['lan' + k % 3] = new T.MeshBasicMaterial({ color: cols[k % 3] })));
      m.position.set(x0, sagY(x0, y0, span) - 0.45, 0); m.userData.naiwaDecor = true;
      g.add(m);
      var o = new T.Mesh(ball, S.ink); o.scale.setScalar(1.18); o.position.copy(m.position); o.userData.naiwaDecor = true; g.add(o);
    }
    return g;
  }
  function measureSpeed(scene, dt) {
    var ch = scene.children, g = null;
    for (var i = 0; i < ch.length; i++) if (/^route-/.test(ch[i].name || '') && ch[i].visible) { g = ch[i]; break; }
    if (!g || dt <= 0) return;
    if (S.trackG === g && S.trackZ != null) {
      var dz = S.trackZ - g.position.z;
      if (dz >= 0 && dz < 8) S.speed += (dz / dt - S.speed) * Math.min(1, dt * 3);
    }
    S.trackG = g; S.trackZ = g.position.z;
  }

  // ---------------------------------------------------------------- 画之前 / 画之后
  function before(scene, camera) {
    var known = isRunner.get(scene);
    if (known === undefined) { known = !!scene.getObjectByName('Sky blue and drifting soft clouds'); isRunner.set(scene, known); }
    if (!known) return false;
    fixSkinDepth(scene);                    // 不等贴图：第一帧阴影就要用对的深度着色器
    loadTextures();
    if (!S.ready) return false;
    if (S.scene !== scene) prepare(scene);
    var now = performance.now(), dt = S.lastT ? Math.min(0.1, (now - S.lastT) / 1000) : 0.016;
    S.lastT = now;
    var quality = window.NaiwaHost ? window.NaiwaHost.quality() : 'high';
    // runnerwip：哪两张地图、过渡到哪了（没有 runner-plus 时照旧按看得见的路段判断）
    var info = plusScene();
    var from = info && THEMES[info.from] ? info.from : (detectTheme(scene) || S.theme || 'town');
    var to = info && THEMES[info.to] ? info.to : from, k = info && to !== from ? info.k : 0;
    var A = THEMES[from], B = THEMES[to];
    S.theme = k < 0.5 ? from : to;
    var d = dayCycle(S.forceT != null ? S.forceT : info ? info.t : 0);
    S.tod = d;
    S.tint.value.set(lerp(A.tint[0], B.tint[0], k), lerp(A.tint[1], B.tint[1], k), lerp(A.tint[2], B.tint[2], k));
    S.sceneTint.value.set(lerp(A.scene[0], B.scene[0], k), lerp(A.scene[1], B.scene[1], k), lerp(A.scene[2], B.scene[2], k));
    var wa = A.wash || NO_WASH, wb = B.wash || NO_WASH;
    if (S.wash) S.wash.value.set(lerp(wa[0], wb[0], k), lerp(wa[1], wb[1], k), lerp(wa[2], wb[2], k), lerp(wa[3], wb[3], k));
    if (S.snow) S.snow.value = lerp(A.snow || 0, B.snow || 0, k);
    convert(scene, quality);
    syncToon();
    decorate(scene);
    themeProps(scene, info, quality);
    themeHouses(scene, info);   // 0.10.209
    if (info) S.speed += ((info.paused ? 0 : info.speed) - S.speed) * Math.min(1, dt * 6);
    else measureSpeed(scene, dt);
    if (!S.layers || S.layers.parent !== scene) makeLayers(scene);
    S.layers.visible = true;
    stepLayers(scene, camera, dt, from, to, k, d);
    stepVista(camera, dt, from, to, k, info);   // 0.10.209
    nightU().value = d.night;
    // 天空和雾：画之前换成这张地图（过渡中两张混合）+ 天色的配色，画完还原
    var sv = S.saved;
    var top = tod(S.c1.set(A.top).lerp(S.c2.set(B.top), k), 'top', d);
    var hor = tod(S.c2.set(A.horizon).lerp(S.c3.set(B.horizon), k), 'horizon', d);
    (S.hazeU || (S.hazeU = { value: new T.Color() })).value.copy(hor);   // 0.10.209 远山往地平线的颜色淡
    if (S.skyU) {
      sv.top = S.skyU.top.value.getHex(); sv.horizon = S.skyU.horizon.value.getHex(); sv.opacity = S.skyU.opacity.value;
      S.skyU.top.value.copy(top); S.skyU.horizon.value.copy(hor); S.skyU.opacity.value = 0;
    }
    if (scene.fog) { sv.fog = scene.fog.color.getHex(); scene.fog.color.copy(hor); }
    if (scene.background && scene.background.isColor) { sv.bg = scene.background.getHex(); scene.background.copy(hor); }
    // 灯：傍晚偏暖、夜里偏蓝变暗（障碍还要看得清，所以不压太暗）
    sv.light = d.sun > 0.001 || d.night > 0.001;
    if (sv.light) {
      if (S.dir) {
        sv.dirI = S.dir.intensity; (sv.dirC || (sv.dirC = new T.Color())).copy(S.dir.color);
        S.dir.intensity = sv.dirI * (1 - 0.18 * d.sun - 0.38 * d.night);
        S.dir.color.lerp(pal(SUNSET.dir), 0.55 * d.sun).lerp(pal(NIGHT.dir), 0.6 * d.night);
      }
      if (S.hemi) {
        sv.hemiI = S.hemi.intensity; (sv.hemiC || (sv.hemiC = new T.Color())).copy(S.hemi.color); (sv.hemiG || (sv.hemiG = new T.Color())).copy(S.hemi.groundColor);
        S.hemi.intensity = sv.hemiI * (1 - 0.05 * d.sun - 0.14 * d.night);
        S.hemi.color.lerp(pal(SUNSET.hemi), 0.4 * d.sun).lerp(pal(NIGHT.hemi), 0.5 * d.night);
        S.hemi.groundColor.lerp(pal(NIGHT.ground), 0.45 * d.night);
      }
    }
    S.stats.frames++;
    return true;
  }
  function after(scene) {
    var sv = S.saved;
    if (S.skyU && sv.top != null) { S.skyU.top.value.setHex(sv.top); S.skyU.horizon.value.setHex(sv.horizon); S.skyU.opacity.value = sv.opacity; }
    if (scene.fog && sv.fog != null) scene.fog.color.setHex(sv.fog);
    if (scene.background && scene.background.isColor && sv.bg != null) scene.background.setHex(sv.bg);
    if (sv.light) {
      if (S.dir && sv.dirC) { S.dir.intensity = sv.dirI; S.dir.color.copy(sv.dirC); }
      if (S.hemi && sv.hemiC) { S.hemi.intensity = sv.hemiI; S.hemi.color.copy(sv.hemiC); S.hemi.groundColor.copy(sv.hemiG); }
      sv.light = false;
    }
  }

  function fail(e) {
    if (broken) return;
    broken = true;
    try { console.warn('[runner-skin] disabled:', e); } catch (x) {}
    try {
      // 换回原来的材质，去掉描边和装饰
      if (S.scene) S.scene.traverse(function (o) { if (o.material && o.material.userData && o.material.userData.naiwaSrc) o.material = o.material.userData.naiwaSrc; });
      if (S.scene) S.scene.traverse(function (o) { if (o.userData && o.userData.nwHidden) { o.visible = o.userData.nwWas !== false; o.userData.nwHidden = false; } });   // 0.10.209
      if (S.scene) { var rm = []; S.scene.traverse(function (o) { if (o.name === 'naiwa-outline' || (o.userData.naiwaDecor && o.parent && !o.parent.userData.naiwaDecor)) rm.push(o); }); rm.forEach(function (o) { o.parent.remove(o); }); }
      if (S.layers && S.layers.parent) S.layers.parent.remove(S.layers);
    } catch (x) {}
  }

  function wrapRenderer(r) {
    if (renderer || !r || !r.render) return;
    renderer = r;
    var orig = r.render;
    r.render = function (scene, camera) {
      var on = false;
      if (!broken && scene && scene !== home && scene.isScene) { try { on = before(scene, camera); } catch (e) { fail(e); on = false; } }
      try { return orig.apply(this, arguments); }
      finally { if (on) { try { after(scene); } catch (e) { fail(e); } } }
    };
  }
  function hookFrame() {
    var NB = window.NaiwaBath;
    if (!NB || NB.__runnerSkinHooked) return !!(NB && NB.__runnerSkinHooked);
    var origF = NB.frame;
    NB.frame = function (dt, sc, cam, mdl, THREE) {
      origF.apply(this, arguments);
      try {
        if (!T && THREE) T = THREE;
        if (sc && home !== sc) {
          home = sc;
          var ob = sc.onBeforeRender;
          sc.onBeforeRender = function (r) { try { wrapRenderer(r); } catch (e) {} return ob.apply(this, arguments); };
        }
      } catch (e) { fail(e); }
    };
    NB.__runnerSkinHooked = true;
    return true;
  }

  var dbg = function () { return { kinds: S.cls, bigProps: S.big }; };
  // 测试用：NaiwaRunnerSkin.debug.sky(150) 把天色固定在第 150 秒（夜里）；sky(null) 恢复按开跑时间走
  dbg.scene = function () { return S.scene; };   // 0.10.209 测试用
  dbg.houses = function () { var n = 0, on = 0, names = {}; if (S.scene) S.scene.children.forEach(function (g) { var u = g.userData; if (u && u.nwLot) { n++; if (u.nwHouse && u.nwHouse.visible && g.visible) { on++; names[u.nwHouseName] = (names[u.nwHouseName] || 0) + 1; } } }); return { loaded: !!S.houses, failed: !!S.housesFailed, lots: n, shown: on, names: names, hills: S.hills ? S.hills.filter(function (m) { return m.visible; }).length : 0, vista: S.vista ? Object.keys(S.vista).filter(function (t) { return S.vista[t].visible; }) : [] }; };
  dbg.sky = function (t) { if (arguments.length) S.forceT = t == null ? null : +t; return S.forceT == null ? null : S.forceT; };
  window.NaiwaRunnerSkin = {
    version: '1.1.0',
    state: function () { return { broken: broken, ready: S.ready, failed: S.failed, theme: S.theme, speed: Math.round(S.speed * 10) / 10, toon: S.stats.toon, outlines: S.stats.outlines, decor: S.stats.decor, frames: S.stats.frames, sun: S.tod ? Math.round(S.tod.sun * 100) / 100 : 0, night: S.tod ? Math.round(S.tod.night * 100) / 100 : 0 }; },
    debug: dbg,
    // 0.10.162：选图页出来时先把贴图下好（以前是跑酷第一帧才开始下，头几帧是旧画风，然后跳一下换成新画风）
    preload: function () { try { if (T && !broken) loadTextures(); return !!T; } catch (e) { return false; } },
    off: function () { fail('off'); }
  };
  if (!hookFrame()) {
    if (window.NaiwaHost) window.NaiwaHost.when(function () { hookFrame(); });
    var tries = 0, iv = setInterval(function () { if (hookFrame() || ++tries > 100) clearInterval(iv); }, 100);
  }
})();
