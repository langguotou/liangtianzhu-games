/* 奶蛙小窝 · 宠物颜色 NaiwaPetColors 1.0（0.10.143）
 *
 * 四档颜色（数值在 pets.config.js 的 colors）：
 *   原色 base     ：模型本来的奶蛙黄。
 *   异色 s-<名字> ：整只换成一种颜色（围绕灰轴旋转 RGB = 换色相，再调饱和度 / 提亮 / 亮度）。静态。
 *   炫彩 p-<名字> ：两种颜色从下往上渐变，慢慢流动；身上一圈柔光描边，偶尔一道淡淡的闪光。
 *   彩虹 rainbow  ：五彩流光 + 全息镭射感（色相随高度、法线、视角变化，加一道扫过的高光和彩色边光），20 秒无缝循环。
 *
 * 同一套算法用在两处，保证小窝里的 3D 和界面上的头像是同一个颜色：
 *   material(base, 品种, 颜色)：给 MeshBasicMaterial 克隆一份，在着色器里换色（WebGL1/2 都能用，只用 GLSL ES 1.0 的写法）；
 *   face(品种, 颜色, 尺寸)    ：把头像图按像素换色，缓存成 dataURL（炫彩、彩虹的流动由 CSS 动画做，见 pets.css 的 .pv）。
 * 动画时间统一用 20 秒一圈的循环（所有速度都是 20 秒内的整数圈），所以循环处没有跳变。
 */
(function () {
  'use strict';
  if (window.NaiwaPetColors) return;
  var CFG = window.NAIWA_PETS_CONFIG || {};
  var C = CFG.colors || {};
  var SPECIES = {};
  (CFG.species || []).forEach(function (s) { SPECIES[s.id] = s; });
  var LOOP = 20;          // 秒

  // ------------------------------------------------------------ 颜色表
  var LIST = [{ id: 'base', tier: 'base', name: '原色' }];
  (C.shiny || []).forEach(function (c) { LIST.push({ id: 's-' + c.id, tier: 'shiny', name: c.name, a: c }); });
  (C.prism || []).forEach(function (c) { LIST.push({ id: 'p-' + c.id, tier: 'prism', name: c.name, a: c.a, b: c.b }); });
  if (C.rainbow) LIST.push({ id: 'rainbow', tier: 'rainbow', name: C.rainbow.name || '彩虹' });
  var BY = {};
  LIST.forEach(function (c) { BY[c.id] = c; });
  var TIERS = { base: { name: '原色', rank: 0 }, shiny: { name: '异色', rank: 1 }, prism: { name: '炫彩', rank: 2 }, rainbow: { name: '彩虹', rank: 3 } };
  function get(id) { return BY[id] || null; }
  function tier(id) { var c = BY[id]; return c ? c.tier : 'base'; }
  function rank(id) { return TIERS[tier(id)].rank; }
  function ids(t) { return LIST.filter(function (c) { return !t || c.tier === t; }).map(function (c) { return c.id; }); }

  // 旋转角（弧度）：目标色相 − 这个品种原色的色相
  function baseHue(sp) { var s = SPECIES[sp]; return s && s.hue != null ? s.hue : 50; }
  function ang(target, sp) { var d = target - baseHue(sp); d = ((d % 360) + 540) % 360 - 180; return d * Math.PI / 180; }
  // 一端颜色 → [角度, 饱和度, 提亮, 亮度]。品种配置里的 sat 是这个品种换色时的饱和度倍数（奶蛋本色很淡，要多给一些）
  function end(c, sp) { var k = SPECIES[sp] && SPECIES[sp].sat || 1; return [ang(c.h, sp), (c.s == null ? 1 : c.s) * k, c.l || 0, c.g == null ? 1 : c.g]; }
  // 原色按奶蛙的颜色来（0.10.143）：配置了 base 的品种，原色也要换色——转到奶蛙色相 naiwaHue，再按 s、g 压饱和度和亮度。
  // 没配 base（奶蛋）就保持模型本色。返回 [角度, 饱和度, 提亮, 亮度]，没有就是 null
  function baseTone(sp) {
    var b = SPECIES[sp] && SPECIES[sp].base;
    if (!b) return null;
    return [ang(C.naiwaHue == null ? 44 : C.naiwaHue, sp), b.s == null ? 1 : b.s, 0, b.g == null ? 1 : b.g];
  }
  // 炫彩两端：b 的角度按最短路线接在 a 后面（不会绕一大圈变成彩虹）
  function ends(c, sp) {
    var A = end(c.a, sp), B = end(c.b, sp);
    var d = B[0] - A[0];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    B[0] = A[0] + d;
    return [A, B];
  }

  // ------------------------------------------------------------ 像素换色（头像、色块）——和着色器同一个公式
  var K = 0.5773502691896258;
  // c*cos + (k×c)*sin + k(k·c)(1−cos)，k = (1,1,1)/√3；k×c = K·(b−g, r−b, g−r)，和 GLSL 的 cross(k, c) 一致
  function rot(r, g, b, a, out) {
    var cs = Math.cos(a), sn = Math.sin(a), d = (r + g + b) * K * K * (1 - cs);
    out[0] = r * cs + (b - g) * K * sn + d;
    out[1] = g * cs + (r - b) * K * sn + d;
    out[2] = b * cs + (g - r) * K * sn + d;
    return out;
  }
  function tone(o, s, l, g) {
    var L = o[0] * 0.299 + o[1] * 0.587 + o[2] * 0.114;
    for (var i = 0; i < 3; i++) {
      var v = L + (o[i] - L) * s;
      v = v < 0 ? 0 : v > 1 ? 1 : v;
      v = v + (1 - v) * l;
      o[i] = v * g;
    }
    return o;
  }
  function hsv(h, s, v, out) {
    for (var i = 0; i < 3; i++) {
      var k = Math.abs(((h * 6 + [0, 4, 2][i]) % 6 + 6) % 6 - 3) - 1;
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      out[i] = v * (1 + (k - 1) * s);
    }
    return out;
  }
  function smooth(e0, e1, x) { var t = (x - e0) / (e1 - e0); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  // 一个像素（0..1）换成某种颜色；y、x 是在图里的位置（0..1，y 向上）
  function shade(sp, id, r, g, b, x, y, o) {
    var c = BY[id];
    if (!c || c.tier === 'base') {
      var bt = baseTone(sp);
      if (!bt) { o[0] = r; o[1] = g; o[2] = b; return o; }
      rot(r, g, b, bt[0], o); return tone(o, bt[1], bt[2], bt[3]);
    }
    if (c.tier === 'shiny') { var A = end(c.a, sp); rot(r, g, b, A[0], o); return tone(o, A[1], A[2], A[3]); }
    if (c.tier === 'prism') {
      var E = ends(c, sp), w = 0.5 + 0.5 * Math.sin(y * 0.6 * Math.PI * 2 - 1.2 + x * 0.8);
      rot(r, g, b, E[0][0] + (E[1][0] - E[0][0]) * w, o);
      return tone(o, E[0][1] + (E[1][1] - E[0][1]) * w, E[0][2] + (E[1][2] - E[0][2]) * w, E[0][3] + (E[1][3] - E[0][3]) * w);
    }
    // 彩虹
    var L = r * 0.299 + g * 0.587 + b * 0.114, ch = Math.max(r, g, b) - Math.min(r, g, b), m = smooth(0.08, 0.3, ch);
    var h = ((y * 0.9 + x * 0.35) % 1 + 1) % 1, k = Math.min(1.25, L / 0.78);
    hsv(h, 0.68, 1, o);
    var band = Math.pow(Math.max(0, Math.sin((y * 2 + x * 1.2 - 0.3) * Math.PI)), 24) * 0.4;
    for (var i = 0; i < 3; i++) o[i] = [r, g, b][i] * (1 - m) + (o[i] * k + band) * m;
    return o;
  }
  function hex(o) { return '#' + o.map(function (v) { v = Math.round(Math.max(0, Math.min(1, v)) * 255); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  // 界面上的小色块：拿奶蛙黄（#f5cf4a）按同一公式换色。炫彩给两端颜色，彩虹给一条 CSS 渐变
  var SW = {};
  function swatch(id) {
    if (SW[id]) return SW[id];
    var c = BY[id], o = [0, 0, 0], r = 245 / 255, g = 207 / 255, b = 74 / 255, sp = '__swatch';
    SPECIES.__swatch = { hue: 47 };
    var res;
    if (!c || c.tier === 'base') res = '#f2ca5c';   // 奶蛙的颜色（用户要再黄一点后：242,202,92）
    else if (c.tier === 'shiny') res = hex(shade(sp, id, r, g, b, 0.5, 0.5, o));
    else if (c.tier === 'prism') {
      var E = ends(c, sp), a = [0, 0, 0], z = [0, 0, 0];
      rot(r, g, b, E[0][0], a); tone(a, E[0][1], E[0][2], E[0][3]);
      rot(r, g, b, E[1][0], z); tone(z, E[1][1], E[1][2], E[1][3]);
      res = 'linear-gradient(135deg,' + hex(a) + ',' + hex(z) + ')';
    } else res = 'linear-gradient(135deg,#ff9ac6,#ffd36e,#9df0a8,#86d6ff,#c3a2ff,#ff9ac6)';
    return (SW[id] = res);
  }
  // 炫彩 / 彩虹在 3D 里的点缀色（小星星）
  function sparkColors(id) {
    var c = BY[id];
    if (!c) return [];
    if (c.tier === 'rainbow') return [0xff9ac6, 0xffd36e, 0x9df0a8, 0x86d6ff, 0xc3a2ff];
    if (c.tier !== 'prism') return [];
    var m = /#([0-9a-f]{6}),#([0-9a-f]{6})/.exec(swatch(id));
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16)] : [];
  }

  // ------------------------------------------------------------ 头像换色（缓存成 dataURL）
  var IMG = {}, FACE = {}, waiting = {}, faceListeners = [], notifyT = 0;
  function notify() {
    if (notifyT) return;
    notifyT = setTimeout(function () { notifyT = 0; faceListeners.slice().forEach(function (fn) { try { fn(); } catch (e) {} }); }, 40);
  }
  function make(sp, id, size, img) {
    var key = sp + '|' + id + '|' + size;
    try {
      var cv = document.createElement('canvas'); cv.width = cv.height = size;
      var g = cv.getContext('2d');
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(size / w, size / h);
      g.drawImage(img, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
      var d = g.getImageData(0, 0, size, size), p = d.data, o = [0, 0, 0];
      for (var y = 0; y < size; y++) {
        for (var x = 0; x < size; x++) {
          var i = (y * size + x) * 4;
          if (!p[i + 3]) continue;
          shade(sp, id, p[i] / 255, p[i + 1] / 255, p[i + 2] / 255, x / size, 1 - y / size, o);
          p[i] = Math.round(Math.max(0, Math.min(1, o[0])) * 255);
          p[i + 1] = Math.round(Math.max(0, Math.min(1, o[1])) * 255);
          p[i + 2] = Math.round(Math.max(0, Math.min(1, o[2])) * 255);
        }
      }
      g.putImageData(d, 0, 0);
      FACE[key] = cv.toDataURL('image/png');
    } catch (e) { FACE[key] = 'fail'; }
    notify();
  }
  // 头像：已经换好色就给 dataURL；还没好先给原图，换好后通知（界面重画一次就对了）
  function face(sp, id, size, baseUrl) {
    size = size || 128;
    if (!id || !BY[id]) id = 'base';
    if (id === 'base' && !baseTone(sp)) return baseUrl;
    var key = sp + '|' + id + '|' + size;
    var got = FACE[key];
    if (got && got !== 'fail' && got !== 'busy') return got;
    if (got) return baseUrl;
    FACE[key] = 'busy';
    var im = IMG[sp];
    if (im && im.complete && im.naturalWidth) { setTimeout(function () { make(sp, id, size, im); }, 0); return baseUrl; }
    (waiting[sp] = waiting[sp] || []).push([id, size]);
    if (!im) {
      im = IMG[sp] = new Image();
      im.onload = function () { var q = waiting[sp] || []; waiting[sp] = []; q.forEach(function (j, n) { setTimeout(function () { make(sp, j[0], j[1], im); }, n * 8); }); };
      im.onerror = function () { (waiting[sp] || []).forEach(function (j) { FACE[sp + '|' + j[0] + '|' + j[1]] = 'fail'; }); waiting[sp] = []; };
      im.src = baseUrl;
    }
    return baseUrl;
  }

  // ------------------------------------------------------------ 3D 着色器
  var TIME = { value: 0 };
  var reduced = false;
  try { var mq = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)'); reduced = !!(mq && mq.matches); if (mq && mq.addEventListener) mq.addEventListener('change', function (e) { reduced = e.matches; }); } catch (e) {}
  var still = false, stillAt = -1e9;
  function clock() {
    var t = performance.now();
    if (t - stillAt > 500) {
      stillAt = t; still = reduced;
      try { var host = window.NaiwaHost; still = still || !!(host && host.reduced && host.reduced()); } catch (e) {}
    }
    TIME.value = still ? 3 : (t / 1000) % LOOP;
  }
  var GLSL_HEAD =
    'uniform vec4 uNwA;\nuniform vec4 uNwB;\nuniform float uNwTime;\nvarying vec3 vNwP;\nvarying vec3 vNwN;\nvarying vec3 vNwV;\n' +
    'vec3 nwRot(vec3 c, float a) { float cs = cos(a); float sn = sin(a); vec3 k = vec3(0.57735027); return c * cs + cross(k, c) * sn + k * dot(k, c) * (1.0 - cs); }\n' +
    'vec3 nwTone(vec3 c, float s, float l, float g) { float L = dot(c, vec3(0.299, 0.587, 0.114)); c = clamp(mix(vec3(L), c, s), 0.0, 1.0); c = c + (1.0 - c) * l; return c * g; }\n' +
    'vec3 nwHsv(float h, float s, float v) { vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }\n';
  var GLSL_BODY =
    '{\n vec3 c = diffuseColor.rgb;\n vec3 N = normalize(vNwN); vec3 V = normalize(vNwV);\n float rim = 1.0 - abs(dot(N, V));\n' +
    '#if NW_TIER == 1\n#ifdef NW_SRGB\n c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));\n#endif\n c = nwTone(nwRot(c, uNwA.x), uNwA.y, uNwA.z, uNwA.w);\n#ifdef NW_SRGB\n c = pow(max(c, vec3(0.0)), vec3(2.2));\n#endif\n' +
    '#elif NW_TIER == 2\n' +
    ' float w = 0.5 + 0.5 * sin(vNwP.y * 3.77 - uNwTime * 0.6283185 + N.x * 1.2);\n' +
    ' c = nwRot(c, mix(uNwA.x, uNwB.x, w));\n' +
    ' c = nwTone(c, mix(uNwA.y, uNwB.y, w), mix(uNwA.z, uNwB.z, w), mix(uNwA.w, uNwB.w, w));\n' +
    ' float glint = pow(max(0.0, sin((vNwP.y * 1.6 + N.x * 0.6 - uNwTime * 0.4) * 3.14159265)), 30.0);\n' +
    ' c += vec3(1.0, 0.97, 0.9) * (pow(rim, 2.5) * 0.22 + glint * 0.16);\n' +
    '#elif NW_TIER == 3\n' +
    ' float L = dot(c, vec3(0.299, 0.587, 0.114));\n' +
    ' float ch = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));\n' +
    ' float m = smoothstep(0.08, 0.3, ch);\n' +
    ' float h = fract(vNwP.y * 0.9 + N.x * 0.25 + N.y * 0.15 + rim * 0.3 - uNwTime * 0.2);\n' +
    ' vec3 rb = nwHsv(h, 0.68, 1.0) * clamp(L / 0.78, 0.0, 1.25);\n' +
    ' float band = pow(max(0.0, sin((vNwP.y * 2.0 + N.x * 1.2 - uNwTime * 0.8) * 3.14159265)), 24.0);\n' +
    ' rb += band * 0.45 + nwHsv(fract(h + 0.35), 0.5, 1.0) * pow(rim, 2.2) * 0.55;\n' +
    ' c = mix(c, rb, m);\n' +
    '#endif\n diffuseColor.rgb = c;\n}\n';
  var TIER_N = { shiny: 1, prism: 2, rainbow: 3 };
  // 给一份 MeshBasicMaterial 换色：返回克隆（原色直接返回 base 本身）
  function material(base, sp, id) {
    var c = BY[id];
    if (!c) return base;
    var bt = c.tier === 'base' ? baseTone(sp) : null;
    if (c.tier === 'base' && !bt) return base;
    var m = base.clone();
    m.userData.own = true;
    m.userData.nwTier = c.tier;
    var A = [0, 1, 0, 1], B = [0, 1, 0, 1];
    if (bt) A = bt;
    else if (c.tier === 'shiny') A = end(c.a, sp);
    else if (c.tier === 'prism') { var E = ends(c, sp); A = E[0]; B = E[1]; }
    var n = bt ? 1 : TIER_N[c.tier];   // 原色换成奶蛙色用的是和异色同一段着色器
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uNwA = { value: { x: A[0], y: A[1], z: A[2], w: A[3], isVector4: true } };
      sh.uniforms.uNwB = { value: { x: B[0], y: B[1], z: B[2], w: B[3], isVector4: true } };
      sh.uniforms.uNwTime = TIME;
      // 原色换奶蛙色在 sRGB 里算（和头像、配置里量的数值一致）；异色保持原来的算法
      var defs = '#define NW_TIER ' + n + '\n' + (bt ? '#define NW_SRGB\n' : '');
      sh.vertexShader = defs + sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vNwP;\nvarying vec3 vNwN;\nvarying vec3 vNwV;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvNwP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNwN = normalize(normalMatrix * normal);\nvNwV = -mvPosition.xyz;');
      sh.fragmentShader = defs + sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + GLSL_HEAD)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + GLSL_BODY);
    };
    m.customProgramCacheKey = function () { return 'naiwa-petcolor-' + n + (bt ? '-srgb' : ''); };
    return m;
  }
  // 会流动的颜色：画这块网格之前更新一次时间（不依赖小窝的帧回调，跑酷里也会动）
  function animate(mesh) { if (mesh) mesh.onBeforeRender = clock; return mesh; }

  window.NaiwaPetColors = {
    version: '1.0.0',
    list: function () { return LIST.slice(); },
    ids: ids, get: get, tier: tier, rank: rank,
    tierName: function (t) { return (TIERS[t] || TIERS.base).name; },
    name: function (id) { var c = BY[id]; return c ? c.name : '原色'; },
    swatch: swatch, sparkColors: sparkColors,
    face: face, onFace: function (fn) { faceListeners.push(fn); },
    material: material, animate: animate, time: TIME, loop: LOOP, hasBaseTone: function (sp) { return !!baseTone(sp); },
    // 测试用：按配置和公式算出一个像素（Node 里的规则检查也用它）
    _shade: shade
  };
})();
