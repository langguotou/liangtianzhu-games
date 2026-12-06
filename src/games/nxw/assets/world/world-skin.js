/* 奶蛙小窝 · 小院与冒险新画风 NaiwaWorldSkin 1.0（0.10.144）
 *
 * 用户要求小院和冒险“大大地更新”，画风随我定，大胆一点但不能乱，存档要兼容。
 * 做法和跑酷手绘画面（runner-skin.js）一样：玩法、地图、碰撞、存档都在运行包里，一行不改，只在“画”的时候换画风。
 *   1. 卡通两层光：给原来的材质原地加一段着色器（onBeforeCompile），按统一的太阳方向分出亮面和暗面，
 *      亮面偏暖、暗面偏冷紫；只在画小院 / 冒险时打开（uNwOn），别的场景就算共用同一个材质也是原样；
 *   2. 深棕描边：沿平滑过的法线往外推一个固定的世界距离、只画背面；太小、太扁的东西不加；省电画质不加；
 *   3. 新配色：小院那一整块静态场景按原来的 71 种顶点色逐一换（亮草地、暖沙小路、红顶小屋、蓝色车站、木色冒险门、
 *      白栅栏、彩色花坛）；冒险第一章花园按材质颜色换；其余东西统一提鲜、偏暖；
 *   4. 外圈：小院和冒险场地外面铺一大片手画草地（冒险按章节换），雾和底色跟着换，不再是一片灰；
 *   5. 小动静：小院有蝴蝶，傍晚和夜里有萤火虫、窗户亮灯（按手机本地时间分清晨 / 白天 / 傍晚 / 夜里）；花园飘花瓣。
 * 不动：奶蛙本体（带骨骼的模型）、宠物、所有半透明的提示圈和特效（玩法要看得清）。
 * 任何一步出错就整个停用：关掉开关、藏起描边和装饰、还原顶点色和材质颜色，游戏照常是原来的样子。
 * 网址加 ?world=off 可以临时关掉（对比用）。
 */
(function () {
  'use strict';
  if (window.NaiwaWorldSkin) return;
  var OFF = /[?&]world=off\b/.test(location.search);

  var INK = 0x3b2a1e;
  var H = null, A = null, T = null, hooked = false, broken = false;
  var U = null;                         // 改过的材质共用的开关、光、描边粗细
  var patched = [];                     // 改过的材质
  var hulls = [];                       // 加上的描边
  var normCache = new WeakMap();        // 几何体 → 平滑法线（几何体被游戏丢掉时一起回收）
  var restore = [];                     // 出错时还原用：function 列表
  var excl = new WeakMap();             // 场景顶层物体 → 要不要跳过
  var VS = {};                          // 每种场景的状态
  var stats = { frames: 0, mats: 0, hulls: 0, recolor: 0, kind: '', time: '', theme: '' };
  var v3 = null, S_BOX = null;

  // ------------------------------------------------------------ 配色
  // 小院静态场景：原顶点色（线性，四位小数）→ 新颜色（sRGB）。第三项 1 = 夜里会亮（窗玻璃、车站灯）
  var YARD = {
    // 草地、小路
    '0.4735,0.6514,0.3968': 0x93d05c,   // 大草坪
    '0.5271,0.6308,0.4508': 0xa9dd6e,   // 门前草坪浅边
    '0.2831,0.4287,0.2346': 0xa8784a,   // 草地边缘的侧面：泥土
    '0.7682,0.8070,0.6867': 0xf5dfae,   // 小路
    '0.7157,0.7758,0.6172': 0xf0d49c,   // 门前空地
    '0.6724,0.7454,0.6038': 0xdba76a,   // 门廊木地板
    '0.4621,0.5776,0.4233': 0xebd29b,   // 后栅栏外的小路
    // 灌木、树
    '0.3278,0.5149,0.2664': 0x58b04a,
    '0.3916,0.5711,0.3231': 0x76c653,
    '0.2423,0.4125,0.2270': 0x3d963f,
    '0.3763,0.5647,0.3050': 0x63ba4b,
    '0.3613,0.3005,0.1912': 0x9b6a42,   // 树干
    // 花
    '0.6795,0.4397,0.5210': 0xff8db4,
    '0.8228,0.7991,0.7157': 0xfff6dc,
    '0.7529,0.5029,0.5972': 0xffa2c6,
    '0.5711,0.5841,0.7758': 0x9db7ff,
    '0.6654,0.5333,0.6654': 0xd9a3f2,
    '0.8796,0.8308,0.7011': 0xffe07a,
    '0.6867,0.4793,0.5457': 0xff7ca7,
    '0.2623,0.3916,0.2086': 0x4f9a3c,
    '0.2961,0.4508,0.2346': 0x57a643,
    '0.3005,0.4125,0.2270': 0x4f9a3c,
    // 我的小窝：奶油墙、红屋顶、木门、蓝玻璃
    '0.9647,0.9734,0.8963': 0xfff3dc,
    '0.5520,0.6172,0.4910': 0xd8b48a,
    '0.8228,0.8714,0.7605': 0xfffaf0,
    '0.7758,0.6939,0.5841': 0xcc7c4b,
    '0.2542,0.4020,0.2423': 0xe2644a,
    '0.1746,0.2961,0.1878': 0xd85a42,
    '0.0908,0.1912,0.1170': 0xc44f3b,
    '0.1274,0.2384,0.1470': 0xb64a36,
    '0.1651,0.2831,0.1812': 0xd65c44,
    '0.2502,0.4397,0.4342': [0x8ed4f2, 1],
    '0.7157,0.7913,0.6514': 0xffffff,
    '0.8469,0.9047,0.8070': 0xfffdf6,
    '0.1812,0.2918,0.1912': 0x8a5a36,
    '0.0307,0.0723,0.0513': 0x6f4426,
    '0.5972,0.6654,0.5395': 0xc9775a,
    '0.8228,0.8714,0.7682': 0xe8cdb0,
    // 后面的白栅栏和绿篱
    '0.4072,0.4851,0.3419': 0xfffaf0,
    '0.6867,0.7605,0.6308': 0xf3e7d0,
    '0.2747,0.3712,0.2346': 0x47963b,
    '0.5906,0.6795,0.5271': 0x6cbd4d,
    // 车站（左边）：藏青 + 天蓝 + 黄灯
    '0.0865,0.1470,0.1248': 0x33557e,
    '0.3763,0.4233,0.3095': 0xd7c6a3,
    '0.2159,0.3278,0.2195': 0x3d6da3,
    '0.2270,0.2918,0.2542': 0xb9a888,
    '0.0648,0.1500,0.1845': [0x2c4766, 1],
    '0.6939,0.7682,0.6724': 0xe8dcc0,
    '0.1590,0.3372,0.3564': 0x4d8fd0,
    '0.8632,0.9216,0.8469': 0xffffff,
    '0.6584,0.8070,0.7305': [0xbfe3f7, 1],
    '0.0529,0.1356,0.1746': 0x2a4466,
    '0.1683,0.2664,0.2159': 0x4a6a8f,
    '0.4851,0.6514,0.5906': 0x5aa0e0,
    '1.0000,0.9047,0.5906': [0xffd34d, 1],
    // 冒险门（右边）：木头 + 橙色拱 + 红旗
    '0.2502,0.1500,0.0782': 0x7a4a26,
    '0.5210,0.3372,0.1845': 0xc98a4a,
    '0.7157,0.7913,0.6308': 0xf2b04e,
    '0.5972,0.6724,0.5457': 0xb9773f,
    '0.8148,0.8632,0.7379': 0xffd98a,
    '0.4564,0.5520,0.3968': 0xcdb08a,
    '0.2831,0.4793,0.3419': 0xe8584a,
    '0.9047,0.9301,0.8469': 0xfff3d6,
    '0.1878,0.3005,0.1845': 0x8a5a33,
    '0.2051,0.3916,0.3095': 0xff7a59,
    // 长椅、信箱
    '0.2307,0.3095,0.1981': 0x7a5233,
    '0.3968,0.5647,0.4452': 0xd98b4a,
    '0.5395,0.6584,0.5089': 0xeaa25c,
    '0.2961,0.3564,0.2623': 0x8a5a35,
    '0.5647,0.7084,0.5972': 0xe8574a,
    '0.1384,0.2346,0.1779': 0xffd24d
  };
  // 小院里不是顶点色的两样：小窝的门、门把手（材质颜色 sRGB → 新颜色）
  var YARD_MATS = { '62866a': 0x9a6236, dce8c7: 0xffd24d };
  // 冒险第一章“奶油花园”场地的材质颜色（sRGB）→ 新颜色。地面保持暖色，敌人（有绿色的薄荷兔）才看得清
  var ARENA = {
    garden: { e5e6c9: 0xf7e0b0, '809e77': 0x5fae45, a1bd88: 0x4ea43f, c7b590: 0xc98a4f, f3d4af: 0xff8fb5, e7a85d: 0xec7a3f, fff0b4: 0xffe9a0, be872d: 0x9a5a2a }
  };
  // 外圈草地、雾、天光
  var THEME = {
    garden: { ground: 'meadow', base: '#7cc35a', fog: 0x86c766, lit: [1.05, 1.0, 0.94], shade: [0.64, 0.64, 0.8], sat: 1.3, tint: [1.03, 1.0, 0.93], petals: true },
    bakery: { ground: 'cloth', base: '#f2c99a', fog: 0xe9b98a, lit: [1.06, 0.99, 0.9], shade: [0.66, 0.58, 0.74], sat: 1.25, tint: [1.05, 0.99, 0.9], petals: false },
    mint: { ground: 'mint', base: '#7fd1b4', fog: 0x86d2b8, lit: [1.0, 1.02, 0.98], shade: [0.58, 0.66, 0.82], sat: 1.28, tint: [0.98, 1.02, 1.0], petals: false }
  };
  var YARD_TIME = {
    dawn: { lit: [1.08, 0.98, 0.9], shade: [0.68, 0.62, 0.78], night: 0, fog: 0x8fca63 },
    day: { lit: [1.05, 1.0, 0.94], shade: [0.64, 0.65, 0.82], night: 0, fog: 0x8fca63 },
    dusk: { lit: [1.1, 0.88, 0.74], shade: [0.55, 0.48, 0.72], night: 0.45, fog: 0x86b45c, ground: [1.0, 0.86, 0.74] },
    night: { lit: [0.52, 0.58, 0.9], shade: [0.3, 0.32, 0.56], night: 1, fog: 0x2c4a44, ground: [0.46, 0.52, 0.8] }
  };
  function yardTime() {
    var h = new Date().getHours() + new Date().getMinutes() / 60;
    var f = /[?&]yardtime=(\w+)/.exec(location.search);   // 测试用：?yardtime=night
    if (f && YARD_TIME[f[1]]) return f[1];
    return h >= 19.5 || h < 5 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk';
  }

  // ------------------------------------------------------------ 基础
  function topOf(o) { while (o && o.parent) o = o.parent; return o; }
  function assets() {
    try { A = H && H.char() && H.char().runnerAssets(); } catch (e) { A = null; }
    if (A && A.THREE) T = A.THREE;
    return A;
  }
  function quality() { try { return H ? H.quality() : 'high'; } catch (e) { return 'high'; } }
  function lin(hex) { var c = new T.Color().setHex(hex); return [c.r, c.g, c.b]; }
  function kindOf(scene) {
    if (!scene || !scene.isScene || !A || !A.model || scene === A.scene) return '';
    if (topOf(A.model) !== scene) return '';
    var cl = document.body.classList;
    if (cl.contains('courtyard-mode')) return 'yard';
    if (cl.contains('adventure-mode')) return 'adv';
    return '';
  }

  // ------------------------------------------------------------ 共用的开关和光
  function makeUniforms() {
    U = {
      uNwOn: { value: 0 },
      uNwSun: { value: new T.Vector3(-0.42, 0.78, 0.46).normalize() },
      uNwLit: { value: new T.Vector3(1.05, 1.0, 0.94) },
      uNwShade: { value: new T.Vector3(0.64, 0.65, 0.82) },
      uNwSat: { value: 1.3 },
      uNwTint: { value: new T.Vector3(1.03, 1.0, 0.93) },
      uNwNight: { value: 0 },
      uNwInk: { value: 0.05 }
    };
    v3 = new T.Vector3();
  }
  var VERT_HEAD = 'varying vec3 vNwN;\n#ifdef NW_GLOW\nattribute float nwGlow;\nvarying float vNwGlow;\n#endif\n';
  var VERT_BODY = [
    '{',
    '  vec3 nwN = objectNormal;',
    '  #ifdef USE_INSTANCING',
    '    nwN = mat3(instanceMatrix) * nwN;',
    '  #endif',
    '  vNwN = normalize(mat3(modelMatrix) * nwN);',
    '  #ifdef NW_GLOW',
    '    vNwGlow = nwGlow;',
    '  #endif',
    '}'
  ].join('\n');
  var FRAG_HEAD = [
    'uniform float uNwOn;', 'uniform vec3 uNwSun;', 'uniform vec3 uNwLit;', 'uniform vec3 uNwShade;',
    'uniform float uNwSat;', 'uniform vec3 uNwTint;', 'uniform float uNwGrade;', 'uniform float uNwNight;',
    'varying vec3 vNwN;',
    '#ifdef NW_GLOW', 'varying float vNwGlow;', '#endif',
    // 提鲜偏暖：在接近 sRGB 的空间里算，否则线性空间里加饱和度会发灰发脏
    'vec3 nwGrade(vec3 c) {',
    '  vec3 s = pow(max(c, vec3(0.0)), vec3(0.4545));',
    '  float l = dot(s, vec3(0.299, 0.587, 0.114));',
    '  s = clamp(mix(vec3(l), s, uNwSat) * uNwTint, 0.0, 1.0);',
    '  return pow(s, vec3(2.2));',
    '}'
  ].join('\n');
  var FRAG_ALBEDO = '#include <color_fragment>\n  if (uNwOn > 0.5 && uNwGrade > 0.5) diffuseColor.rgb = nwGrade(diffuseColor.rgb);\n  vec3 nwAlb = diffuseColor.rgb;';
  var FRAG_LIGHT = [
    'if (uNwOn > 0.5) {',
    '  vec3 nwNrm = normalize(vNwN);',
    '  float nwD = dot(nwNrm, uNwSun);',
    '  float nwLitK = smoothstep(0.02, 0.14, nwD);',
    '  float nwSky = clamp(nwNrm.y * 0.5 + 0.5, 0.0, 1.0);',
    '  vec3 nwL = mix(uNwShade, uNwLit, nwLitK) * mix(0.9, 1.03, nwSky);',
    '  outgoingLight = nwAlb * nwL + totalEmissiveRadiance;',
    '  #ifdef NW_GLOW',
    '    outgoingLight = mix(outgoingLight, vec3(1.0, 0.8, 0.42) * (0.75 + 0.35 * dot(nwAlb, vec3(0.333))), clamp(vNwGlow * uNwNight, 0.0, 1.0));',
    '  #endif',
    '}',
    '#include <opaque_fragment>'
  ].join('\n');

  function inject(sh, m) {
    if (sh.vertexShader.indexOf('#include <project_vertex>') < 0 || sh.vertexShader.indexOf('#include <beginnormal_vertex>') < 0) return;
    if (sh.fragmentShader.indexOf('#include <opaque_fragment>') < 0 || sh.fragmentShader.indexOf('#include <color_fragment>') < 0) return;
    for (var k in U) sh.uniforms[k] = U[k];
    sh.uniforms.uNwGrade = m.userData.nwGradeU || (m.userData.nwGradeU = { value: m.userData.nwNoGrade ? 0 : 1 });
    var glow = m.userData.nwGlow ? '#define NW_GLOW\n' : '';
    sh.vertexShader = glow + sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
    sh.fragmentShader = glow + sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <color_fragment>', FRAG_ALBEDO).replace('#include <opaque_fragment>', FRAG_LIGHT);
  }
  function patch(m) {
    if (!m || m.userData.nwWorld || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial)) return false;
    m.userData.nwWorld = 1;
    var prev = m.onBeforeCompile, own = typeof prev === 'function' && prev !== T.Material.prototype.onBeforeCompile;
    var base = '';
    try { base = String(m.customProgramCacheKey()); } catch (e) {}
    var prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      if (own) prev.call(this, sh, r);
      if (!broken) inject(sh, this);
    };
    m.customProgramCacheKey = function () { return base + '|naiwa-world-1' + (this.userData.nwGlow ? '-glow' : ''); };
    m.needsUpdate = true;
    patched.push(m);
    restore.push(function () { m.onBeforeCompile = prev; m.customProgramCacheKey = prevKey; m.needsUpdate = true; });
    stats.mats++;
    return true;
  }

  // ------------------------------------------------------------ 描边
  function smoothNormals(geo) {
    var a = normCache.get(geo);
    if (a) return a;
    var p = geo.attributes.position, n = geo.attributes.normal, cnt = p.count, acc = new Map(), keys = new Array(cnt);
    for (var i = 0; i < cnt; i++) {
      var k = Math.round(p.getX(i) * 400) + ',' + Math.round(p.getY(i) * 400) + ',' + Math.round(p.getZ(i) * 400);
      keys[i] = k;
      var s = acc.get(k);
      if (!s) acc.set(k, s = [0, 0, 0]);
      s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i);
    }
    var out = new Float32Array(cnt * 3);
    for (var j = 0; j < cnt; j++) {
      var v = acc.get(keys[j]), L = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
      out[j * 3] = v[0] / L; out[j * 3 + 1] = v[1] / L; out[j * 3 + 2] = v[2] / L;
    }
    a = new T.BufferAttribute(out, 3);
    normCache.set(geo, a);
    return a;
  }
  var inkMat = null;
  function ink() {
    if (inkMat) return inkMat;
    var m = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
    m.onBeforeCompile = function (sh) {
      sh.uniforms.uNwInk = U.uNwInk; sh.uniforms.uNwOn = U.uNwOn;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uNwInk;\nuniform float uNwOn;')
        .replace('#include <project_vertex>', [
          '#include <project_vertex>',
          '{',
          '  vec4 nwP = vec4(transformed, 1.0);',
          '  vec3 nwN = normal;',
          '  #ifdef USE_INSTANCING',
          '    nwP = instanceMatrix * nwP; nwN = mat3(instanceMatrix) * nwN;',
          '  #endif',
          '  vec4 nwW = modelMatrix * nwP;',
          // 贴着地面的部分（地砖、小路边、花坛底）不描：线条只留给站起来的东西，画面不乱
          '  nwW.xyz += normalize(mat3(modelMatrix) * nwN) * uNwInk * smoothstep(0.03, 0.2, nwW.y);',
          '  mvPosition = viewMatrix * nwW;',
          '  gl_Position = projectionMatrix * mvPosition;',
          '}'].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNwOn;')
        .replace('void main() {', 'void main() {\n  if (uNwOn < 0.5) discard;');
    };
    m.customProgramCacheKey = function () { return 'naiwa-world-ink-1'; };
    return (inkMat = m);
  }
  function hasInk(o) { for (var i = 0; i < o.children.length; i++) if (o.children[i].name === 'naiwa-world-ink') return true; return false; }
  function shown(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
  function outline(o) {
    if (o.userData.nwInk) return;
    if (!shown(o)) return;            // 藏着的（敌人的其他造型、没轮到的道具）等它出现了再加，省得一下子几百个
    o.userData.nwInk = 1;
    if (hasInk(o) || o.isInstancedMesh || o.isSkinnedMesh) return;
    var g = o.geometry, m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!g || !g.attributes.position || !g.attributes.normal || g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    if (!m || (m.transparent && m.opacity < 0.95) || m.side === T.DoubleSide && g.attributes.position.count < 8) return;
    if (g.attributes.position.count > 80000) return;
    if (!g.boundingBox) g.computeBoundingBox();
    o.updateWorldMatrix(true, false);
    var wb = (S_BOX || (S_BOX = new T.Box3())).copy(g.boundingBox).applyMatrix4(o.matrixWorld), s = o.getWorldScale(v3);
    var sx = wb.max.x - wb.min.x, sy = wb.max.y - wb.min.y, sz = wb.max.z - wb.min.z;
    if (Math.max(sx, sy, sz) < 0.18) return;          // 眼睛、小珠子
    if (sy < 0.03) return;                             // 平铺在地上的薄片：从上面看不到侧面
    if (wb.max.y < 0.26) return;                       // 矮矮的路沿、地砖：贴地部分本来就不描，省一次绘制
    var hg = new T.BufferGeometry();
    if (g.index) hg.setIndex(g.index);
    hg.setAttribute('position', g.attributes.position);
    hg.setAttribute('normal', smoothNormals(g));
    if (g.boundingSphere) hg.boundingSphere = g.boundingSphere.clone(); else { g.computeBoundingSphere(); hg.boundingSphere = g.boundingSphere.clone(); }
    hg.boundingSphere.radius += 0.12 / Math.max(1e-3, Math.min(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)));
    hg.groups = g.groups;
    var hull = new T.Mesh(hg, ink());
    hull.name = 'naiwa-world-ink'; hull.userData.nwSkin = 1;
    hull.castShadow = false; hull.receiveShadow = false; hull.raycast = function () {};
    hull.renderOrder = o.renderOrder; hull.frustumCulled = o.frustumCulled;
    o.add(hull);
    hulls.push(hull);
    stats.hulls++;
  }

  // ------------------------------------------------------------ 换颜色
  function gradeLinear(r, g, b, sat, tint) {
    var s = [Math.pow(Math.max(r, 0), 1 / 2.2), Math.pow(Math.max(g, 0), 1 / 2.2), Math.pow(Math.max(b, 0), 1 / 2.2)];
    var l = s[0] * 0.299 + s[1] * 0.587 + s[2] * 0.114;
    for (var i = 0; i < 3; i++) s[i] = Math.min(1, Math.max(0, (l + (s[i] - l) * sat) * tint[i]));
    return [Math.pow(s[0], 2.2), Math.pow(s[1], 2.2), Math.pow(s[2], 2.2)];
  }
  function recolorYard(o) {
    if (o.userData.nwRecolored) return;
    o.userData.nwRecolored = 1;
    var g = o.geometry, col = g.attributes.color;
    if (!col || col.itemSize < 3) return;
    var orig = col.array.slice(0), glow = new Float32Array(col.count), cache = new Map(), miss = 0;
    for (var i = 0; i < col.count; i++) {
      var r = col.getX(i), gg = col.getY(i), b = col.getZ(i);
      var key = r.toFixed(4) + ',' + gg.toFixed(4) + ',' + b.toFixed(4), e = cache.get(key);
      if (!e) {
        var to = YARD[key];
        if (to == null) { e = gradeLinear(r, gg, b, 1.45, [1.03, 1.0, 0.93]).concat(0); miss++; }
        else if (Array.isArray(to)) e = lin(to[0]).concat(to[1]);
        else e = lin(to).concat(0);
        cache.set(key, e);
      }
      col.setXYZ(i, e[0], e[1], e[2]); glow[i] = e[3];
    }
    col.needsUpdate = true;
    g.setAttribute('nwGlow', new T.BufferAttribute(glow, 1));
    var m = o.material;
    m.userData.nwNoGrade = 1; m.userData.nwGlow = 1; m.needsUpdate = true;
    if (m.userData.nwGradeU) m.userData.nwGradeU.value = 0;
    restore.push(function () { col.array.set(orig); col.needsUpdate = true; g.deleteAttribute('nwGlow'); });
    stats.recolor++; stats.yardMiss = miss;
  }
  function recolorMat(m, table) {
    if (!m || !m.color || m.userData.nwRecolor) return;
    var hex = m.color.getHexString(), to = table[hex];
    m.userData.nwRecolor = hex;
    if (to == null) return;
    var old = m.color.getHex();
    m.color.setHex(to);
    m.userData.nwNoGrade = 1;
    if (m.userData.nwGradeU) m.userData.nwGradeU.value = 0;
    restore.push(function () { m.color.setHex(old); });
    stats.recolor++;
  }

  // ------------------------------------------------------------ 扫一遍场景：新材质、新网格
  function skipTop(top) {
    if (excl.has(top)) return excl.get(top);
    var skip = top.isLight || top === A.model || /^naiwa/.test(top.name || '');
    if (!skip) top.traverse(function (o) { if (o.isSkinnedMesh) skip = true; });
    excl.set(top, skip);
    return skip;
  }
  function sweep(scene, kind, st) {
    var lines = quality() !== 'battery';
    var ch = scene.children;
    for (var i = 0; i < ch.length; i++) {
      var top = ch[i];
      if (top.userData.nwSkin || skipTop(top)) continue;
      var arena = /^Arena (\w+)/.exec(top.name || '');
      if (arena && top.visible && top.children.length) st.theme = THEME[arena[1]] ? arena[1] : st.theme;
      top.traverse(function (o) {
        if (!o.isMesh || o.userData.nwSkin) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material], ok = false;
        for (var j = 0; j < mats.length; j++) {
          var m = mats[j];
          if (!m || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial)) continue;
          if (arena && ARENA[arena[1]]) recolorMat(m, ARENA[arena[1]]);
          else if (kind === 'yard') recolorMat(m, YARD_MATS);
          patch(m); ok = true;
        }
        if (!ok) return;
        if (kind === 'yard' && o.name === 'Courtyard static scenery') recolorYard(o);
        if (lines) outline(o);
      });
    }
  }

  // ------------------------------------------------------------ 外圈草地和小动静
  function canvasTex(w, h, draw, repeat) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; }
    return t;
  }
  function rnd(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  // 能无缝平铺：靠近边的笔画在对面再画一次
  function wrapDraw(g, W, x, y, r, fn) {
    for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
      var px = x + dx * W, py = y + dy * W;
      if (px + r < 0 || px - r > W || py + r < 0 || py - r > W) continue;
      fn(px, py);
    }
  }
  function groundTex(kind) {
    var W = 256;
    return canvasTex(W, W, function (g) {
      var R = rnd(kind === 'meadow' ? 7 : kind === 'mint' ? 11 : 5), i;
      if (kind === 'cloth') {
        // 野餐格子布：两种奶油色方格 + 细线
        g.fillStyle = '#f6dcb2'; g.fillRect(0, 0, W, W);
        g.fillStyle = 'rgba(232,140,110,.42)'; g.fillRect(0, 0, W / 2, W); g.fillRect(0, 0, W, W / 2);
        g.fillStyle = 'rgba(232,140,110,.28)'; g.fillRect(0, 0, W / 2, W / 2);
        g.strokeStyle = 'rgba(255,250,240,.55)'; g.lineWidth = 3;
        for (i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * W / 4 + 32, 0); g.lineTo(i * W / 4 + 32, W); g.stroke(); g.beginPath(); g.moveTo(0, i * W / 4 + 32); g.lineTo(W, i * W / 4 + 32); g.stroke(); }
        return;
      }
      var base = kind === 'mint' ? '#7fd1b4' : '#7cc35a', dark = kind === 'mint' ? '#5cb898' : '#5fae45', light = kind === 'mint' ? '#a6e4cc' : '#a3d872';
      g.fillStyle = base; g.fillRect(0, 0, W, W);
      // 一小簇一小簇的草：三笔
      for (i = 0; i < 170; i++) {
        var x = R() * W, y = R() * W, c = R() < 0.55 ? dark : light, s = 4 + R() * 5;
        wrapDraw(g, W, x, y, 12, function (px, py) {
          g.strokeStyle = c; g.lineWidth = 2; g.lineCap = 'round';
          g.beginPath(); g.moveTo(px - s * 0.6, py); g.lineTo(px - s * 0.9, py - s); g.moveTo(px, py); g.lineTo(px, py - s * 1.2); g.moveTo(px + s * 0.6, py); g.lineTo(px + s * 0.9, py - s); g.stroke();
        });
      }
      // 小花：白 / 粉 / 黄
      var petals = kind === 'mint' ? ['#ffffff', '#e8f6ff', '#fff3b0'] : ['#ffffff', '#ffb3cc', '#ffe27a'];
      for (i = 0; i < 16; i++) {
        var fx = R() * W, fy = R() * W, pc = petals[i % 3];
        wrapDraw(g, W, fx, fy, 10, function (px, py) {
          g.fillStyle = pc;
          for (var k = 0; k < 5; k++) { var a = k * 1.2566; g.beginPath(); g.arc(px + Math.cos(a) * 3.2, py + Math.sin(a) * 3.2, 2.6, 0, 6.283); g.fill(); }
          g.fillStyle = '#f2b33d'; g.beginPath(); g.arc(px, py, 1.8, 0, 6.283); g.fill();
        });
      }
    }, true);
  }
  function butterflyTex(color) {
    return canvasTex(64, 64, function (g) {
      g.translate(32, 34);
      g.fillStyle = color; g.strokeStyle = '#3b2a1e'; g.lineWidth = 2.4;
      [[-1, -1], [1, -1]].forEach(function (d) { g.beginPath(); g.ellipse(d[0] * 12, -7, 12, 10, d[0] * 0.5, 0, 6.283); g.fill(); g.stroke(); });
      [[-1, 1], [1, 1]].forEach(function (d) { g.beginPath(); g.ellipse(d[0] * 9, 7, 8, 7, -d[0] * 0.5, 0, 6.283); g.fill(); g.stroke(); });
      g.fillStyle = '#3b2a1e'; g.beginPath(); g.ellipse(0, 0, 3, 12, 0, 0, 6.283); g.fill();
    });
  }
  function glowTex() {
    return canvasTex(64, 64, function (g) {
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,220,1)'); gr.addColorStop(0.25, 'rgba(240,255,150,0.9)'); gr.addColorStop(1, 'rgba(190,255,120,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
  }
  function petalTex() {
    return canvasTex(32, 32, function (g) {
      g.translate(16, 16); g.rotate(0.6);
      g.fillStyle = '#ffb3cc'; g.strokeStyle = '#e0789c'; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(0, 0, 11, 6, 0, 0, 6.283); g.fill(); g.stroke();
    });
  }
  var TEX = {};
  function tex(name, make) { return TEX[name] || (TEX[name] = make()); }

  function makeLayers(scene, kind) {
    var g = new T.Group(); g.name = 'naiwa-world-layers'; g.userData.nwSkin = 1;
    var ground = new T.Mesh(new T.PlaneGeometry(240, 240), new T.MeshBasicMaterial({ map: null, color: 0xffffff }));
    ground.rotation.x = -Math.PI / 2; ground.renderOrder = -10; ground.userData.nwSkin = 1;
    ground.raycast = function () {};
    g.add(ground);
    var fx = [];
    for (var i = 0; i < 22; i++) {
      var sp = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false }));
      sp.visible = false; sp.userData.nwSkin = 1; sp.raycast = function () {};
      g.add(sp);
      fx.push({ s: sp, kind: '', x: 0, y: 0, z: 0, tx: 0, tz: 0, ph: Math.random() * 6.28, sp: 0 });
    }
    scene.add(g);
    restore.push(function () { if (g.parent) g.parent.remove(g); });
    return { group: g, ground: ground, fx: fx, groundKind: '', fxKind: '' };
  }
  function centerOf() { return A.model.getWorldPosition(v3); }
  function placeFx(p, kind, c, first) {
    var R = Math.random;
    if (kind === 'fly') {
      p.x = c.x + (R() - 0.5) * 9; p.z = c.z + (R() - 0.5) * 9 - 1; p.y = 0.7 + R() * 1.1;
      p.tx = p.x; p.tz = p.z; p.sp = 0.8 + R() * 0.6;
    } else if (kind === 'firefly') {
      p.x = c.x + (R() - 0.5) * 10; p.z = c.z + (R() - 0.5) * 12; p.y = 0.4 + R() * 1.8; p.sp = 0.3 + R() * 0.4;
    } else {
      p.x = c.x - 7 + R() * 4 - (first ? R() * -14 : 0); p.z = c.z - 9 + R() * 16; p.y = 1.5 + R() * 3; p.sp = 0.7 + R() * 0.5;
    }
  }
  function stepLayers(scene, kind, st, dt) {
    var L = st.layers, c = centerOf(), t = performance.now() / 1000;
    var gk = kind === 'yard' ? 'meadow' : (THEME[st.theme] || THEME.garden).ground;
    if (L.groundKind !== gk) {
      L.groundKind = gk;
      var gt = tex('ground-' + gk, function () { return groundTex(gk); });
      gt.repeat.set(30, 30);
      L.ground.material.map = gt; L.ground.material.needsUpdate = true;
    }
    L.ground.position.set(0, kind === 'yard' ? -0.16 : -0.3, 0);
    // 外圈草地是不受光的材质：傍晚、夜里跟着压暗
    var gc = kind === 'yard' ? (YARD_TIME[stats.time] || {}).ground : null;
    if (gc) L.ground.material.color.setRGB(gc[0], gc[1], gc[2]); else L.ground.material.color.setRGB(1, 1, 1);
    // 小院：白天蝴蝶，傍晚 / 夜里萤火虫；冒险花园：花瓣
    var night = U.uNwNight.value;
    var want = kind === 'yard' ? (night > 0.3 ? 'firefly' : 'fly') : (THEME[st.theme] || {}).petals ? 'petal' : '';
    if (L.fxKind !== want) {
      L.fxKind = want;
      var colors = ['#ffd84d', '#ff9ec2', '#9fd4ff', '#ffffff'];
      L.fx.forEach(function (p, i) {
        var n = want === 'fly' ? 5 : want === 'firefly' ? 18 : want === 'petal' ? 14 : 0;
        p.kind = i < n ? want : '';
        p.s.visible = !!p.kind;
        if (!p.kind) return;
        var m = p.s.material;
        if (want === 'fly') { m.map = tex('fly' + i % 4, function () { return butterflyTex(colors[i % 4]); }); m.blending = T.NormalBlending; m.opacity = 1; }
        else if (want === 'firefly') { m.map = tex('glow', glowTex); m.blending = T.AdditiveBlending; m.opacity = 1; }
        else { m.map = tex('petal', petalTex); m.blending = T.NormalBlending; m.opacity = 0.95; }
        m.needsUpdate = true;
        placeFx(p, want, c, true);
      });
    }
    L.fx.forEach(function (p) {
      if (!p.kind) return;
      var s = p.s;
      if (p.kind === 'fly') {
        var dx = p.tx - p.x, dz = p.tz - p.z;
        if (dx * dx + dz * dz < 0.05) { p.tx = c.x + (Math.random() - 0.5) * 9; p.tz = c.z + (Math.random() - 0.5) * 9 - 1; }
        var d = Math.sqrt(dx * dx + dz * dz) || 1;
        p.x += dx / d * p.sp * dt; p.z += dz / d * p.sp * dt;
        if (Math.abs(p.x - c.x) > 9 || Math.abs(p.z - c.z) > 10) placeFx(p, 'fly', c);
        var flap = 0.35 + 0.65 * Math.abs(Math.sin(t * 9 + p.ph));
        s.position.set(p.x, p.y + Math.sin(t * 2 + p.ph) * 0.18, p.z);
        s.scale.set(0.42 * flap, 0.42, 1);
      } else if (p.kind === 'firefly') {
        p.x += Math.sin(t * 0.7 + p.ph) * p.sp * dt; p.z += Math.cos(t * 0.6 + p.ph * 1.3) * p.sp * dt;
        if (Math.abs(p.x - c.x) > 7 || Math.abs(p.z - c.z) > 8) placeFx(p, 'firefly', c);
        s.position.set(p.x, p.y + Math.sin(t * 1.4 + p.ph) * 0.25, p.z);
        s.material.opacity = (0.45 + 0.55 * Math.max(0, Math.sin(t * 2.2 + p.ph))) * Math.min(1, night * 1.4);
        s.scale.set(0.32, 0.32, 1);
      } else {
        p.x += p.sp * dt; p.z += p.sp * 0.35 * dt; p.y -= p.sp * 0.22 * dt;
        if (p.x > c.x + 7 || p.y < 0.05) placeFx(p, 'petal', c);
        s.material.rotation = t * 1.6 + p.ph;
        s.position.set(p.x, p.y, p.z);
        s.scale.set(0.26, 0.26, 1);
      }
    });
  }

  // ------------------------------------------------------------ 每帧：画之前 / 画之后
  function before(scene, camera) {
    var kind = kindOf(scene);
    if (!kind) return '';
    if (!U) makeUniforms();
    var st = VS[kind];
    if (!st || st.scene !== scene) st = VS[kind] = { scene: scene, frame: 0, layers: null, saved: {}, theme: kind === 'adv' ? 'garden' : '', last: 0 };
    var now = performance.now(), dt = st.last ? Math.min(0.1, (now - st.last) / 1000) : 0.016;
    st.last = now;
    if (st.frame++ % 30 === 0) sweep(scene, kind, st);     // 换房间、刷怪、建房子都会出现新东西
    var th = kind === 'yard' ? null : THEME[st.theme] || THEME.garden, fogHex;
    if (kind === 'yard') {
      var tt = yardTime(), Y = YARD_TIME[tt];
      stats.time = tt;
      U.uNwLit.value.set(Y.lit[0], Y.lit[1], Y.lit[2]); U.uNwShade.value.set(Y.shade[0], Y.shade[1], Y.shade[2]);
      U.uNwSat.value = 1.3; U.uNwTint.value.set(1.03, 1.0, 0.93); U.uNwNight.value = Y.night; U.uNwInk.value = 0.05;
      fogHex = Y.fog;
    } else {
      stats.theme = st.theme;
      U.uNwLit.value.set(th.lit[0], th.lit[1], th.lit[2]); U.uNwShade.value.set(th.shade[0], th.shade[1], th.shade[2]);
      U.uNwSat.value = th.sat; U.uNwTint.value.set(th.tint[0], th.tint[1], th.tint[2]); U.uNwNight.value = 0; U.uNwInk.value = 0.055;
      fogHex = th.fog;
    }
    if (!st.layers || st.layers.group.parent !== scene) st.layers = makeLayers(scene, kind);
    stepLayers(scene, kind, st, dt);
    var sv = st.saved;
    sv.bg = scene.background && scene.background.isColor ? scene.background.getHex() : null;
    if (sv.bg != null) scene.background.setHex(fogHex);
    sv.fog = scene.fog ? [scene.fog.color.getHex(), scene.fog.near, scene.fog.far] : null;
    if (scene.fog) { scene.fog.color.setHex(fogHex); scene.fog.near = Math.max(scene.fog.near, 30); scene.fog.far = Math.max(scene.fog.far, 90); }
    U.uNwOn.value = 1;
    stats.frames++; stats.kind = kind;
    return kind;
  }
  function after(scene, kind) {
    if (U) U.uNwOn.value = 0;
    var st = VS[kind], sv = st && st.saved;
    if (!sv) return;
    if (sv.bg != null && scene.background && scene.background.isColor) scene.background.setHex(sv.bg);
    if (sv.fog && scene.fog) { scene.fog.color.setHex(sv.fog[0]); scene.fog.near = sv.fog[1]; scene.fog.far = sv.fog[2]; }
  }
  function fail(e) {
    if (broken) return;
    broken = true;
    try { console.warn('[world-skin] disabled:', e); } catch (x) {}
    try { if (U) U.uNwOn.value = 0; } catch (x) {}
    hulls.forEach(function (h) { try { if (h.parent) h.parent.remove(h); } catch (x) {} });
    restore.slice().reverse().forEach(function (f) { try { f(); } catch (x) {} });
  }

  function hook() {
    if (hooked || OFF || !assets() || !A.renderer) return;
    hooked = true;
    var r = A.renderer, orig = r.render;
    r.render = function (scene, camera) {
      var kind = '';
      if (!broken) { try { kind = before(scene, camera); } catch (e) { fail(e); kind = ''; } }
      try { return orig.apply(this, arguments); }
      finally { if (kind) { try { after(scene, kind); } catch (e) { fail(e); } } }
    };
  }

  window.NaiwaWorldSkin = {
    version: '1.0.0',
    state: function () { var info = A && A.renderer && A.renderer.info; return { on: hooked && !broken, broken: broken, frames: stats.frames, mats: stats.mats, hulls: stats.hulls, recolor: stats.recolor, yardMiss: stats.yardMiss || 0, kind: stats.kind, time: stats.time, theme: stats.theme, calls: info ? info.render.calls : 0, tris: info ? info.render.triangles : 0, programs: info && info.programs ? info.programs.length : 0 }; },
    off: function () { fail('off'); }
  };
  function boot() {
    if (!window.NaiwaHost) return;
    NaiwaHost.when(function (host) {
      H = host;
      var tries = 0, iv = setInterval(function () { hook(); if (hooked || OFF || ++tries > 80) clearInterval(iv); }, 400);
    });
  }
  boot();
})();
