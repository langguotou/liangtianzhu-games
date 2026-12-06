// 奶蛙小窝 0.10.172 · 典藏「月光守夜人」（NaiwaCouture）
// 衣服的形状在 Blender 里做（art/couture/make_keeper.py -- export，和概念图同一套模型，含肚子上的小褂），
// 导出成不烘焙、不带贴图的 assets/couture/keeper/keeper.glb；网格名字是 K_<rule>__<材质>。这里只负责：
//   - 按材质名配材质（贴图是 art/couture/pack_keeper_tex.py 打包的 WebP：颜色 + ORM，ORM 的 R 是金线遮罩）；
//   - 按 rule 抄最近一处身体顶点的骨骼权重和呼吸 / 鼓肚子形变，衣服跟着骨骼、肚子一起动；斗篷下半截随风轻摆；
//   - 提灯挂在 +x 那只手上自己摆（灯一直往下垂）；
//   - 夜里（按小窝窗外时间）金线、里子星点、铃铛和提灯里的萤火变亮，身边飞萤火虫。
// 现在只是试穿预览：网址加 ?couture=keeper（?keepernight=1 强制夜里），或控制台 NaiwaCouture.wear('keeper') / wear(null)。
// 不写存档；洗澡时自动藏起来。模型和贴图只在穿上时才加载（约 2.2 MB）。
// 0.10.181 换装不卡（外观、网格一点没改）：和星月礼装同一套做法——后台分帧准备（NaiwaWarm）、做好后常驻，
//   脱下只是藏起来；准备好（编译 + 1×1 预渲染）之前不显示。prewarm / ready / progress / onReady 由 astral.js 的 NaiwaCouture 转过来。
(function () {
  'use strict';
  var VERSION = '0.3.0';
  var BASE = './assets/couture/keeper/', ASSETV = '43f144a926ef';
  var TEXS = ['cloak_col', 'cloak_orm', 'cape_col', 'cape_orm', 'tunic_col', 'tunic_orm', 'lining_col', 'lining_orm'];
  var T = null, model = null, body = null, K = null, want = null, broken = false;
  var kit = null, loading = false;
  var TIME = { value: 0 }, clock = 0, nightNow = 0, nightForce = null;
  var W = window.NaiwaWarm;
  var job = null, JP = { prio: 0 }, phase = 'idle', prog = 0, readyFns = [], shownNow = false, TX = null, loadP = null;
  var hm = null, hb = null, lastSc = null;            // 小窝里的奶蛙和它的身体
  function gate(est, label) { return W ? W.gate(JP, est, label) : Promise.resolve(); }
  function setProg(v) { prog = Math.max(prog, Math.min(1, v)); }

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sm(a, b, x) { var k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }
  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  var TAU = Math.PI * 2;

  // ------------------------------------------------------------ 身体表面：按高度 × 角度记录最外一层的半径
  // 坐标是奶蛙的绑定姿势：y 朝上，脸朝 +z，身体中轴在 (0, y, AX)。θ = 0 是正前方，π/2 是 +x 一侧，π 是正后方。
  var AX = 0.05, DY = 0.04, NY = 125, NTH = 180;
  async function binsOf(m) {
    var g = new Float32Array(NY * NTH), p = m.geometry.attributes.position;
    await W.loop(JP, p.count, function (i) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i) - AX;
      var r = Math.sqrt(x * x + z * z);
      if (r < 1e-4) return;
      var j = Math.floor(((Math.atan2(x, z) / TAU) % 1 + 1) % 1 * NTH) % NTH;
      var iy = Math.round(y / DY);
      if (iy < 0 || iy >= NY) return;
      var k = iy * NTH + j;
      if (r > g[k]) g[k] = r;
    }, 'keeper bins');
    for (var pass = 0; pass < 3; pass++) {           // 顶点之间没落到的小格子，用旁边的补上
      await gate(4, 'keeper bins fill');
      var h = g.slice();
      for (var iy = 0; iy < NY; iy++) for (var j = 0; j < NTH; j++) {
        var k = iy * NTH + j;
        if (g[k] > 0) continue;
        var m = 0;
        for (var d = -2; d <= 2; d++) {
          var v = g[iy * NTH + (j + d + NTH) % NTH]; if (v > m) m = v;
          if (iy + d >= 0 && iy + d < NY) { v = g[(iy + d) * NTH + j]; if (v > m) m = v; }
        }
        h[k] = m;
      }
      g = h;
    }
    return g;
  }
  function blurC(a, k) {
    if (!k) return a;
    var n = a.length, out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var s = 0, w = 0;
      for (var j = -k; j <= k; j++) { var ww = 1 - Math.abs(j) / (k + 1); s += a[(i + j + n) % n] * ww; w += ww; }
      out[i] = s / w;
    }
    return out;
  }
  // 从 yTop 往下：fit 直接用这一层的半径（贴身）；否则取“到这一层为止最宽的半径”（布从上面垂下来）
  function table(g, yTop, yBot, o) {
    o = o || {};
    var i0 = Math.min(NY - 1, Math.ceil(yTop / DY)), i1 = Math.max(0, Math.floor(yBot / DY));
    var rows = {}, rm = new Float32Array(NTH);
    for (var iy = i0; iy >= i1; iy--) {
      for (var j = 0; j < NTH; j++) rm[j] = o.fit ? g[iy * NTH + j] : Math.max(rm[j], g[iy * NTH + j]);
      rows[iy] = blurC(Float32Array.from(rm), o.blur == null ? 2 : o.blur);
    }
    return { rows: rows, i0: i0, i1: i1 };
  }
  function R(tab, y, th) {
    var fy = clamp(y / DY, tab.i1, tab.i0), a = Math.floor(fy), b = Math.min(tab.i0, a + 1), u = fy - a;
    var fj = (((th / TAU) % 1 + 1) % 1) * NTH, j = Math.floor(fj) % NTH, j2 = (j + 1) % NTH, w = fj - Math.floor(fj);
    var ra = tab.rows[a], rb = tab.rows[b];
    return (ra[j] * (1 - w) + ra[j2] * w) * (1 - u) + (rb[j] * (1 - w) + rb[j2] * w) * u;
  }
  function at(y, th, r) { return [Math.sin(th) * r, y, AX + Math.cos(th) * r]; }

  // ------------------------------------------------------------ 最近的身体顶点（抄骨骼权重用）
  async function nearGrid(geo) {
    var p = geo.attributes.position, cell = 0.09, map = new Map();
    function key(ix, iy, iz) { return (ix + 512) * 1048576 + (iy + 512) * 1024 + (iz + 512); }
    await W.loop(JP, p.count, function (i) {
      var k = key(Math.floor(p.getX(i) / cell), Math.floor(p.getY(i) / cell), Math.floor(p.getZ(i) / cell));
      var a = map.get(k); if (!a) map.set(k, a = []); a.push(i);
    }, 'keeper near');
    return function (x, y, z) {
      var cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell), best = 0, bd = 1e9;
      for (var ring = 1; ring <= 8 && bd > 1e8; ring++) {
        for (var dx = -ring; dx <= ring; dx++) for (var dy = -ring; dy <= ring; dy++) for (var dz = -ring; dz <= ring; dz++) {
          var a = map.get(key(cx + dx, cy + dy, cz + dz)); if (!a) continue;
          for (var n = 0; n < a.length; n++) {
            var i = a[n], ex = p.getX(i) - x, ey = p.getY(i) - y, ez = p.getZ(i) - z, d = ex * ex + ey * ey + ez * ez;
            if (d < bd) { bd = d; best = i; }
          }
        }
      }
      return best;
    };
  }
  async function skinGeo(geo, refs) {
    var bg = body.geometry, si = bg.attributes.skinIndex, sw = bg.attributes.skinWeight, n = geo.attributes.position.count;
    var I = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
    await W.loop(JP, n, function (v) {
      var k = refs[v];
      I[v * 4] = si.getX(k); I[v * 4 + 1] = si.getY(k); I[v * 4 + 2] = si.getZ(k); I[v * 4 + 3] = si.getW(k);
      Wt[v * 4] = sw.getX(k); Wt[v * 4 + 1] = sw.getY(k); Wt[v * 4 + 2] = sw.getZ(k); Wt[v * 4 + 3] = sw.getW(k);
    }, 'keeper skin');
    geo.setAttribute('skinIndex', new T.Float32BufferAttribute(I, 4));   // 0.10.181：浮点（D3D11 上整数索引要在第一次画时多编一份顶点程序，卡一下）
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(Wt, 4));
    var mp = bg.morphAttributes && bg.morphAttributes.position;
    if (mp && mp.length) {                            // 呼吸、鼓肚子的形变也抄过来，衣服跟着一起起伏（一份一份抄）
      var out = [];
      for (var t = 0; t < mp.length; t++) {
        var a = mp[t], d = new Float32Array(n * 3);
        await W.loop(JP, n, function (v) { var k = refs[v]; d[v * 3] = a.getX(k); d[v * 3 + 1] = a.getY(k); d[v * 3 + 2] = a.getZ(k); }, 'keeper morph');
        out.push(new T.Float32BufferAttribute(d, 3));
      }
      geo.morphTargetsRelative = bg.morphTargetsRelative;
      geo.morphAttributes.position = out;
    }
    return geo;
  }
  function skinned(geo, mat, name) {
    var m = new T.SkinnedMesh(geo, mat);
    m.name = 'Keeper · ' + name;
    m.frustumCulled = false;
    m.visible = false;                                // 0.10.181：准备好之前一直藏着
    m.position.copy(body.position); m.quaternion.copy(body.quaternion); m.scale.copy(body.scale);
    body.parent.add(m);
    m.bindMode = body.bindMode;
    m.bind(body.skeleton, body.bindMatrix);
    if (geo.morphAttributes.position && body.morphTargetInfluences) {
      m.morphTargetDictionary = body.morphTargetDictionary;
      m.morphTargetInfluences = body.morphTargetInfluences;
    }
    K.parts.push(m);
    return m;
  }

  // ------------------------------------------------------------ 加载 Blender 导出的衣服和贴图（只在穿上时）
  // 0.10.181：返回 Promise；图片先 decode()（后台解码）
  function loadAsync() {
    if (kit) return Promise.resolve(kit);
    if (loadP) return loadP;
    loadP = new Promise(function (res, rej) {
      (function wait(n) {
        var loader = null;
        try { loader = window.NaiwaHost && NaiwaHost.gltf && NaiwaHost.gltf(); } catch (e) {}
        if (!loader) { if (n > 600) rej(new Error('no gltf loader')); else setTimeout(function () { wait(n + 1); }, 100); return; }   // 运行包还没准备好
        loading = true;
        var q = '?v=' + ASSETV, left = 1 + TEXS.length, got = { geo: {}, img: {} };
        function one() { if (--left === 0) { kit = got; loading = false; say('loaded', Object.keys(got.geo).length + ' meshes'); res(got); } }
        function bad(what) { return function (e) { loading = false; rej(new Error(what + ' ' + ((e && e.message) || ''))); }; }
        loader.load(BASE + 'keeper.glb.bin' + q, function (g) {
          g.scene.traverse(function (o) { if (o.isMesh && /^K_/.test(o.name)) got.geo[o.name] = o.geometry; });
          one();
        }, undefined, bad('model'));
        TEXS.forEach(function (n) {
          var im = new Image();
          im.decoding = 'async';
          im.onload = function () {
            var d = im.decode ? im.decode() : Promise.resolve();
            d.then(null, function () {}).then(function () { got.img[n] = im; one(); });
          };
          im.onerror = bad('texture ' + n);
          im.src = BASE + n + '.webp' + q;
        });
      })(0);
    });
    loadP.then(null, function () { loadP = null; });
    return loadP;
  }

  // ------------------------------------------------------------ 贴图、材质
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  // 同一张图只建一个 Texture，要不同平铺时 clone（共用图片，只上传一次）
  function tex(n, srgb, rep) {
    var key = n + (rep ? '@' + rep.join('x') : '');
    if (K.texBy[key]) return K.texBy[key];
    var base = K.texBy[n], t = base ? base.clone() : new T.Texture(kit.img[n]);
    t.flipY = false;                                  // glTF 的 UV 原点在左上
    t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    t.wrapS = T.RepeatWrapping;
    t.wrapT = rep ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    if (rep) t.repeat.set(rep[0], rep[1]);
    t.anisotropy = 4;
    t.needsUpdate = true;
    K.tex.push(t);
    K.texBy[key] = t;
    return t;
  }
  function paintGlow() {
    var c0 = canvas(64, 64), c = c0.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.75)'); g.addColorStop(0.45, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c0);
  }
  // 金属反光用的环境图（暖色室内：上亮下暗，两块窗光）
  function paintEnv() {
    var c0 = canvas(512, 256), c = c0.getContext('2d'), g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#fff6e2'); g.addColorStop(0.38, '#d9c19a'); g.addColorStop(0.55, '#6d5a44'); g.addColorStop(1, '#1e1812');
    c.fillStyle = g; c.fillRect(0, 0, 512, 256);
    [[0.18, 0.08, '#ffffff'], [0.52, 0.04, '#fff2d6'], [0.78, 0.09, '#ffe9c4']].forEach(function (b) {
      var l = c.createLinearGradient((b[0] - b[1]) * 512, 0, (b[0] + b[1]) * 512, 0);
      l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.3, b[2]); l.addColorStop(0.7, b[2]); l.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = l; c.fillRect((b[0] - b[1]) * 512, 30, b[1] * 1024, 110);
    });
    var t = new T.CanvasTexture(c0);
    t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  // 0.10.181：画布贴图全局只画一次，常驻
  async function paintAll() {
    if (TX) return TX;
    var tx = {};
    await gate(4, 'keeper env'); tx.env = paintEnv();
    await gate(2, 'keeper glow'); tx.glow = paintGlow();
    return (TX = tx);
  }

  var NIGHTS = [];    // [材质, 属性, 白天值, 夜里值]
  function nightProp(m, prop, d, n) { NIGHTS.push([m, prop, d, n]); m[prop] = d; return m; }
  // 给材质加一段着色器改写（可以叠好几层），程序缓存键跟着区分
  function patch(m, key, fn) {
    var prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); fn(sh, r); };
    m.customProgramCacheKey = function () { return pk.call(this) + '|' + key; };
    return m;
  }
  // 发光只取 ORM 贴图的 R（金线 / 星点遮罩）
  function glowR(m) {
    return patch(m, 'naiwa-keeper-glowR', function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#ifdef USE_EMISSIVEMAP\n  totalEmissiveRadiance *= texture2D( emissiveMap, vEmissiveMapUv ).r;\n#endif');
    });
  }
  // 斗篷下半截随风轻摆：aSway = (往外方向 x, z, 摆幅, 相位)
  function sway(m) {
    return patch(m, 'naiwa-keeper-sway', function (sh) {
      sh.uniforms.uKT = TIME;
      sh.vertexShader = 'attribute vec4 aSway;\nuniform float uKT;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n{ float k = aSway.z * aSway.z;\n' +
        '  float w = 0.036 * sin(uKT * 1.5 + aSway.w * 11.0) + 0.022 * sin(uKT * 0.83 + aSway.w * 4.0 + 1.3);\n' +
        '  transformed.xz += aSway.xy * (k * w);\n  transformed.y += k * 0.014 * sin(uKT * 1.15 + aSway.w * 7.0); }');
    });
  }
  function makeMats() {
    var env = TX.env, M = {};
    function physical(o) { o.envMap = env; var m = new T.MeshPhysicalMaterial(o); K.mats.push(m); return m; }
    // 斗篷、肩披、小褂：Blender 里同一个材质的做法（颜色贴图 + 金线处金属、光滑、夜里发光，其余是带光泽的丝绒）
    function cloth(n, sheenC, glow) {
      var orm = tex(n + '_orm', false);
      return glowR(nightProp(physical({
        map: tex(n + '_col', true), roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1,
        bumpMap: orm, bumpScale: 1.2, emissiveMap: orm, emissive: '#ffd98a',
        sheen: 1, sheenColor: sheenC, sheenRoughness: 0.42, envMapIntensity: 0.9
      }), 'emissiveIntensity', 0.0, glow));
    }
    // 里子：夜空蓝缎面撒金色小星（只画背面），夜里星点亮
    function lining(rep) {
      var lo = tex('lining_orm', false, rep);
      return glowR(nightProp(physical({
        map: tex('lining_col', true, rep), roughnessMap: lo, metalnessMap: lo, roughness: 1, metalness: 1,
        emissiveMap: lo, emissive: '#ffe08a', sheen: 0.6, sheenColor: '#9fb6e0', sheenRoughness: 0.4,
        envMapIntensity: 0.8, side: T.BackSide
      }), 'emissiveIntensity', 0.04, 1.6));
    }
    M.cloak = sway(cloth('cloak', '#9ccf92', 1.1));
    M.cape = cloth('cape', '#9ccf92', 1.1);
    M.tunic = cloth('tunic', '#bfe0ad', 0.9);
    M.lnCloak = sway(lining([5, 2]));
    M.lnCape = lining([5, 1]);
    M.lnTunic = lining([5, 1.6]);
    M.lnHood = lining([3, 1.2]);
    M.velvet = physical({ color: '#4f7449', roughness: 0.8, sheen: 1, sheenColor: '#9ccf92', sheenRoughness: 0.42, envMapIntensity: 0.6 });
    M.roll = physical({ color: '#5d8455', roughness: 0.72, sheen: 1, sheenColor: '#9ccf92', sheenRoughness: 0.45, envMapIntensity: 0.6 });
    M.gold = nightProp(physical({ color: '#e7c06a', metalness: 0.95, roughness: 0.28, envMapIntensity: 1.5, emissive: '#ffd98a', side: T.DoubleSide }), 'emissiveIntensity', 0.0, 0.22);
    M.goldSway = sway(nightProp(M.gold.clone(), 'emissiveIntensity', 0.0, 0.22)); K.mats.push(M.goldSway);
    M.brass = physical({ color: '#c99a52', metalness: 0.9, roughness: 0.36, envMapIntensity: 1.3 });
    M.leaf = physical({ color: '#86b36a', roughness: 0.55, sheen: 0.6, sheenColor: '#d9f0c8', side: T.DoubleSide, envMapIntensity: 0.5 });
    M.glass = physical({ color: '#f3fff2', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, envMapIntensity: 1.7, depthWrite: false, side: T.DoubleSide });
    // 萤火：白天是睡着的淡黄绿，夜里亮
    M.fly = nightProp(physical({ color: '#dfe8b0', roughness: 0.4, emissive: '#d8ff6e' }), 'emissiveIntensity', 0.0, 2.4);
    M.glowTex = TX.glow;
    return M;
  }
  function glowSprite(M, color, size, dayOp, nightOp) {
    var m = new T.SpriteMaterial({ map: M.glowTex, color: color, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    K.mats.push(m);
    nightProp(m, 'opacity', dayOp, nightOp);
    var s = new T.Sprite(m); s.scale.set(size, size, 1);
    return s;
  }

  // ------------------------------------------------------------ 穿上
  // rule：cloak 斗篷（会飘）；cape 肩披；tunic 小褂；head 兜帽；crown 帽尾、铃铛、嫩芽；clasp 月牙扣；lantern 提灯
  var HC = [0, 4.05, 0.04];                           // 兜帽的球心（Blender 里的 HC）
  // 0.10.181：分帧搭建（每步之前 await gate()），新建的东西一出生就藏着；J = { m: 奶蛙, b: 身体 }
  function use(J) { model = J.m; body = J.b; }
  function hideAll() { if (!K) return; K.parts.forEach(function (p) { p.visible = false; }); K.extra.forEach(function (p) { p.visible = false; }); }
  async function build(J) {
    await paintAll();
    await gate(3, 'keeper mats'); use(J);
    K = { parts: [], extra: [], tex: [], texBy: {}, mats: [], tick: [], anchors: [], onModel: [], resets: [], body: J.b, model: J.m };
    NIGHTS = [];
    var M = makeMats();
    K.M = M;
    setProg(0.12);
    var gBody = await binsOf(J.b), near = await nearGrid(J.b.geometry);
    await gate(3, 'keeper table');
    var tabBody = table(gBody, 4.0, 0, { blur: 3 });
    await gate(3, 'keeper table');
    var tabFit = table(gBody, 4.0, 1.0, { fit: true, blur: 3 });
    function refAt(y, th, tab) { var p = at(y, th, R(tab, y, th) * 0.96); return near(p[0], p[1], p[2]); }
    await gate(1, 'keeper refs');
    var crownRef = near(0, 4.6, AX - 0.3), claspRef = refAt(3.93, 0, tabBody);
    setProg(0.2);
    async function refsOf(geo, rule) {
      var p = geo.attributes.position, n = p.count, refs = new Int32Array(n), sw = rule === 'cloak' ? new Float32Array(n * 4) : null;
      await W.loop(JP, n, function (i) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i), th = Math.atan2(x, z - AX);
        if (rule === 'cloak') {                       // 斗篷下摆跟着腰部以上的身体走，不跟腿
          refs[i] = refAt(Math.max(y, 1.75), th, tabBody);
          var h = clamp((3.62 - y) / 3.42, 0, 1);
          sw[i * 4] = Math.sin(th); sw[i * 4 + 1] = Math.cos(th); sw[i * 4 + 2] = h; sw[i * 4 + 3] = th / TAU + 0.5;
        } else if (rule === 'cape') refs[i] = refAt(Math.max(y, 3.0), th, tabBody);
        else if (rule === 'tunic') refs[i] = refAt(Math.min(y, 3.96), th, tabFit);
        else if (rule === 'head') refs[i] = near(HC[0] + (x - HC[0]) * 0.88, HC[1] + (y - HC[1]) * 0.88, HC[2] + (z - HC[2]) * 0.88);
        else if (rule === 'crown') refs[i] = crownRef;
        else refs[i] = claspRef;
      }, 'keeper refs');
      if (sw) geo.setAttribute('aSway', new T.BufferAttribute(sw, 4));
      return refs;
    }
    var MAT = {
      cloak: [M.cloak, M.lnCloak], cape: [M.cape, M.lnCape], tunic: [M.tunic, M.lnTunic], hood: [M.velvet, M.lnHood],
      velvet: [M.velvet], roll: [M.roll], gold: [M.gold], brass: [M.brass], leaf: [M.leaf], glass: [M.glass], firefly: [M.fly]
    };
    var bell = null, names = Object.keys(kit.geo).sort();
    // 常驻以后不会再重建，衣服网格直接用加载来的那份（以前每次穿上都 clone 一份）
    for (var ni = 0; ni < names.length; ni++) {
      var name = names[ni], mm = /^K_([a-z]+)__([a-z]+)$/.exec(name);
      if (!mm || mm[1] === 'lantern' || !MAT[mm[2]]) continue;
      var rule = mm[1], geo = kit.geo[name], mats = rule === 'cloak' && mm[2] === 'gold' ? [M.goldSway] : MAT[mm[2]];
      use(J);
      var refs = await refsOf(geo, rule);
      use(J);
      await skinGeo(geo, refs);
      await gate(1, 'keeper part'); use(J);
      mats.forEach(function (mat, i) { skinned(geo, mat, name.slice(2) + (i ? ' lining' : '')); });
      if (name === 'K_crown__firefly') { geo.computeBoundingSphere(); bell = geo.boundingSphere.center.clone(); }
      setProg(0.2 + 0.4 * (ni + 1) / names.length);
    }
    await gate(3, 'keeper lantern'); use(J);
    if (bell) {                                       // 帽尾铃铛里的萤火：夜里一小团光
      var head = boneGroup('Head');
      if (head) { var gs = glowSprite(M, '#e4ff9a', 0.34, 0.0, 0.9); gs.position.copy(bell); head.add(gs); }
    }
    buildLantern(M); hideAll();
    await gate(2, 'keeper swarm'); use(J);
    buildSwarm(M);
    gl1Skin();
    // 常驻：网格做好标记（寻宝复制奶蛙后的清理不会销毁它们）；藏着的时候不参与点选
    K.parts.concat(K.extra).forEach(function (o) {
      o.traverse(function (x) {
        if (x.geometry) x.geometry.userData.nwResident = true;
        if (x.raycast && !x.__nwRayGuard) {
          var r0 = x.raycast; x.__nwRayGuard = true;
          x.raycast = function () { if (shownNow) return r0.apply(this, arguments); };
        }
      });
    });
    hideAll();
    K.ok = true;
    say('built', K.parts.length + ' parts');
  }
  // WebGL1 运行包：带骨骼的网格要用 texture2D 读骨骼贴图（和运行包给自己衣服做的改写一样）
  function gl1Skin() {
    if (!window.__NAIWA_WEBGL1__) return;
    var size = Math.max(4, Math.ceil(Math.sqrt(body.skeleton.bones.length * 4) / 4) * 4);
    var done = new Set();
    K.parts.forEach(function (m) {
      var mat = m.material;
      if (!mat || done.has(mat) || mat.userData.naiwaBoneTextureSize === size) return;
      done.add(mat);
      patch(mat, 'naiwa-keeper-gl1-' + size, function (sh, r) {
        if (r && r.capabilities && r.capabilities.isWebGL2) return;
        sh.vertexShader = sh.vertexShader.replace('#include <skinning_pars_vertex>',
          '#ifdef USE_SKINNING\nuniform mat4 bindMatrix;\nuniform mat4 bindMatrixInverse;\nuniform highp sampler2D boneTexture;\n' +
          'mat4 getBoneMatrix(const in float i){ float size=' + size.toFixed(1) + '; float j=i*4.0; float x=mod(j,size); float y=floor(j/size);\n' +
          ' vec4 a=texture2D(boneTexture,(vec2(x+0.5,y+0.5))/size); vec4 b=texture2D(boneTexture,(vec2(x+1.5,y+0.5))/size);\n' +
          ' vec4 c=texture2D(boneTexture,(vec2(x+2.5,y+0.5))/size); vec4 d=texture2D(boneTexture,(vec2(x+3.5,y+0.5))/size); return mat4(a,b,c,d); }\n#endif\n');
      });
      mat.userData.naiwaBoneTextureSize = size;      // 运行包换衣服时再走一遍改写会跳过它
      mat.needsUpdate = true;
    });
  }

  function boneGroup(name) {
    var sk = body.skeleton, i = sk.bones.findIndex(function (b) { return b.name === name; });
    if (i < 0) return null;
    var g = new T.Group();
    g.name = 'Keeper anchor ' + name;
    g.applyMatrix4(sk.boneInverses[i]);   // 子物体按绑定姿势的世界坐标摆，再挂到骨骼上
    sk.bones[i].add(g);
    K.extra.push(g); K.anchors.push({ g: g, bone: name });
    return g;
  }
  // 萤火提灯：Blender 做的铜灯（坐标以提手顶为原点），挂在 +x 那只手上
  function buildLantern(M) {
    var sk = body.skeleton, hands = ['Hand_L', 'Hand_R'].map(function (n) {
      var i = sk.bones.findIndex(function (b) { return b.name === n; });
      if (i < 0) return null;
      var p = new T.Vector3().setFromMatrixPosition(new T.Matrix4().copy(sk.boneInverses[i]).invert());
      return { name: n, p: p };
    }).filter(Boolean).sort(function (a, b) { return b.p.x - a.p.x; });
    if (!hands.length) return;
    var hand = hands[0], anchor = boneGroup(hand.name);
    var hook = [hand.p.x + 0.04, hand.p.y - 0.06, hand.p.z + 0.06];
    var pivot = new T.Group(); pivot.position.set(hook[0], hook[1], hook[2]); anchor.add(pivot);
    var lamp = new T.Group(); lamp.position.y = -0.09; pivot.add(lamp);
    ['brass', 'gold', 'glass'].forEach(function (mk) {
      var g = kit.geo['K_lantern__' + mk];
      if (g) { var m = new T.Mesh(g.clone(), M[mk]); m.renderOrder = mk === 'glass' ? 2 : 0; lamp.add(m); }
    });
    var C = -0.43;                                    // 灯身中心（提手顶往下）
    var flies = [];
    for (var k = 0; k < 3; k++) { var f = new T.Mesh(new T.SphereGeometry(0.022, 10, 8), M.fly); f.position.y = C; lamp.add(f); flies.push(f); }
    var glow = glowSprite(M, '#f2ffbe', 0.8, 0.0, 1.0); glow.position.y = C; lamp.add(glow);
    var glow2 = glowSprite(M, '#c8ff7a', 1.7, 0.0, 0.42); glow2.position.y = C; lamp.add(glow2);
    // 挂钩：从手里弯下来，接一小段链子到提手
    var hookC = new T.CatmullRomCurve3([new T.Vector3(0, 0.02, 0), new T.Vector3(0.03, -0.05, 0), new T.Vector3(0, -0.02, 0)]);
    pivot.add(new T.Mesh(new T.TubeGeometry(hookC, 8, 0.012, 6, false), M.brass));
    var chain = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.07, 6), M.brass); chain.position.y = -0.055; pivot.add(chain);

    // 摆动：灯始终往下垂（跟着奶蛙整体朝向），手动起来灯晃一晃
    var q1 = new T.Quaternion(), q2 = new T.Quaternion(), qs = new T.Quaternion(), e = new T.Euler(), wp = new T.Vector3(), lp = new T.Vector3(), vel = new T.Vector3(), acc = new T.Vector3(), inv = new T.Quaternion(), v = new T.Vector3();
    var sw = { x: 0, z: 0, vx: 0, vz: 0, has: false };
    K.resets.push(function () { sw.has = false; sw.x = sw.z = sw.vx = sw.vz = 0; });
    K.tick.push(function (t, dt, still) {
      dt = Math.min(0.05, Math.max(0.001, dt));
      flies.forEach(function (f, i) { f.position.set(Math.cos(t * (0.9 + i * 0.3) + i * 2) * 0.06, C + Math.sin(t * (1.3 + i * 0.2) + i) * 0.07, Math.sin(t * (0.8 + i * 0.4) + i * 4) * 0.06); });
      pivot.parent.updateWorldMatrix(true, false);
      pivot.getWorldPosition(wp);
      if (!sw.has) { lp.copy(wp); vel.set(0, 0, 0); sw.has = true; }
      v.subVectors(wp, lp).divideScalar(dt);
      acc.subVectors(v, vel).divideScalar(dt); vel.copy(v); lp.copy(wp);
      model.getWorldQuaternion(q2);
      inv.copy(q2).invert();
      acc.applyQuaternion(inv);
      if (still) { sw.x = sw.z = sw.vx = sw.vz = 0; }
      else {
        var k2 = 26, d = 3.2, g = 0.012;
        sw.vx += (-k2 * sw.x - d * sw.vx + clamp(acc.z, -40, 40) * g) * dt;
        sw.vz += (-k2 * sw.z - d * sw.vz - clamp(acc.x, -40, 40) * g) * dt;
        sw.x = clamp(sw.x + sw.vx * dt, -0.6, 0.6); sw.z = clamp(sw.z + sw.vz * dt, -0.6, 0.6);
      }
      e.set(sw.x + (still ? 0 : Math.sin(t * 1.3) * 0.03), 0, sw.z + (still ? 0 : Math.sin(t * 0.9 + 1) * 0.04));
      qs.setFromEuler(e);
      pivot.parent.getWorldQuaternion(q1);
      pivot.quaternion.copy(q1.invert()).multiply(q2).multiply(qs);
    });
  }
  // 身边的萤火虫（一个 Points，位置每帧在 CPU 上算，数量很少）：白天零星几只，夜里亮起来
  function buildSwarm(M) {
    var N = 18, rnd = rng(77);
    var pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setAttribute('aSize', new T.BufferAttribute(size, 1));
    g.setAttribute('aAlpha', new T.BufferAttribute(alpha, 1));
    var mat = new T.ShaderMaterial({
      uniforms: { uMap: { value: M.glowTex } },
      vertexShader: 'attribute float aSize; attribute float aAlpha; varying vec3 vC; varying float vA;\n' +
        'void main(){ vC = color; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * 400.0 / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D uMap; varying vec3 vC; varying float vA;\n' +
        'void main(){ vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(vC * t.a * vA, 1.0); }',
      vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending
    });
    K.mats.push(mat);
    var pts = new T.Points(g, mat);
    pts.name = 'Keeper fireflies'; pts.frustumCulled = false;
    pts.visible = false;
    model.add(pts); K.extra.push(pts); K.onModel.push(pts);
    var flies = [];
    for (var i = 0; i < N; i++) flies.push({ r: 1.4 + rnd() * 0.8, y: 0.6 + rnd() * 4.0, a: rnd() * TAU, w: (0.12 + rnd() * 0.2) * (rnd() < 0.5 ? -1 : 1), ph: rnd() * TAU, bob: 0.15 + rnd() * 0.25, s: 0.7 + rnd() * 0.6 });
    K.tick.push(function (t, dt, still, night) {
      var fk = 0.25 + 0.75 * night;
      for (var i = 0; i < N; i++) {
        var f = flies[i], a = f.a + (still ? 0 : t * f.w);
        pos[i * 3] = Math.sin(a) * f.r; pos[i * 3 + 1] = f.y + (still ? 0 : Math.sin(t * 0.7 + f.ph) * f.bob); pos[i * 3 + 2] = AX + Math.cos(a) * f.r;
        var blink = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(t * (1.2 + f.s) + f.ph)), 2);
        col[i * 3] = 0.85; col[i * 3 + 1] = 1.0; col[i * 3 + 2] = 0.5;
        size[i] = 0.15 * f.s; alpha[i] = blink * fk * (i < 6 || night > 0.3 ? 1 : night / 0.3);
      }
      g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true;
    });
  }

  // 0.10.181：只在出错（停用）时整套销毁；平时脱下只是藏起来
  function dispose() {
    shownNow = false;
    if (!K) return;
    K.parts.concat(K.extra).forEach(function (o) {
      if (o.parent) o.parent.remove(o);
      o.traverse(function (x) { if (x.geometry) x.geometry.dispose(); });
    });
    K.tex.forEach(function (t) { t.dispose(); });
    K.mats.forEach(function (m) { m.dispose(); });
    if (TX) { Object.keys(TX).forEach(function (k) { TX[k].dispose(); }); TX = null; }
    K = null;
  }
  function setShown(v) {
    if (!K || !K.ok) { shownNow = false; return; }
    if (v && !shownNow) K.resets.forEach(function (fn) { fn(); });
    shownNow = v;
    for (var i = 0; i < K.parts.length; i++) K.parts[i].visible = v;
    for (i = 0; i < K.extra.length; i++) K.extra[i].visible = v;
  }
  function boneOf(b2, name) { var bs = b2.skeleton.bones; for (var i = 0; i < bs.length; i++) if (bs[i].name === name) return bs[i]; return null; }
  // 换了奶蛙（游戏重建了模型）：做好的衣服搬过去，不重建
  function moveTo(m2, b2) {
    K.model = m2; K.body = b2; model = m2; body = b2;
    K.parts.forEach(function (p) {
      b2.parent.add(p);
      p.position.copy(b2.position); p.quaternion.copy(b2.quaternion); p.scale.copy(b2.scale);
      p.bind(b2.skeleton, b2.bindMatrix);
      if (p.morphTargetInfluences && b2.morphTargetInfluences) { p.morphTargetDictionary = b2.morphTargetDictionary; p.morphTargetInfluences = b2.morphTargetInfluences; }
    });
    K.anchors.forEach(function (a) { var bone = boneOf(b2, a.bone); if (bone) bone.add(a.g); });
    K.onModel.forEach(function (g) { m2.add(g); });
    K.resets.forEach(function (fn) { fn(); });
  }

  // ------------------------------------------------------------ 0.10.181 后台准备
  function ensure(prio) {
    if (broken) return null;
    if ((prio || 0) > JP.prio) JP.prio = prio || 0;
    if (!job) job = run().then(null, function (e) { fail((e && e.message) || e); });
    return job;
  }
  function wait(n) { return W && W.frames ? W.frames(n) : new Promise(function (r) { setTimeout(r, 16 * n); }); }
  async function run() {
    phase = 'loading'; setProg(0.02);
    await loadAsync();
    setProg(0.08);
    while (!T || !hm || !hb) await wait(6);
    phase = 'building';
    await build({ m: hm, b: hb });
    phase = 'warming'; setProg(0.6);
    if (W && W.prepare) await W.prepare(K.parts.concat(K.extra), JP, function (f) { setProg(0.6 + 0.4 * f); });
    markReady();
  }
  function markReady() {
    if (!K || K.ready) return;
    K.ready = true; phase = 'ready'; prog = 1;
    var fns = readyFns; readyFns = [];
    fns.forEach(function (f) { try { f(); } catch (e) {} });
  }

  // ------------------------------------------------------------ 每帧
  function hourNow() {
    try { if (window.NaiwaRoom && NaiwaRoom.time) { var h = NaiwaRoom.time(); if (h != null && isFinite(h)) return +h; } } catch (e) {}
    var d = new Date(); return d.getHours() + d.getMinutes() / 60;
  }
  function nightOf(h) { var day = sm(5.2, 7.2, h) * (1 - sm(17.4, 19.4, h)); return 1 - day; }
  function say(a, b) { try { console.info('[keeper]', a, b || ''); } catch (e) {} }
  function fail(e) {
    broken = true; phase = 'failed';
    try { console.warn('[keeper] disabled:', e); } catch (x) {}
    try { dispose(); } catch (x) {}
    var fns = readyFns; readyFns = [];
    fns.forEach(function (f) { try { f(); } catch (x) {} });
  }

  function frame(dt, sc, cam, mdl, THREE) {
    if (broken || !THREE || !mdl) return;
    if (!T) T = THREE;
    if (mdl !== hm) { hm = mdl; hb = null; }                 // 0.10.181：换了奶蛙不再销毁，做好的衣服搬过去
    if (!hb) { hb = hm.getObjectByName('Nailong_Body'); if (!hb || !hb.isSkinnedMesh) { hb = null; return; } }
    if (K && K.ok) { if (K.body !== hb) moveTo(hm, hb); model = hm; body = hb; }
    else if (!K) { model = hm; body = hb; }
    var stage = document.getElementById('stage');
    var bath = !!(stage && stage.classList.contains('bp-bath'));    // 洗澡间（和宠物同一个判断）
    if (!bath) lastSc = sc;
    if (DBG.turn || DBG.cam) debugView(sc, cam);
    if (!want) { setShown(false); return; }
    if (!K || !K.ready) { ensure(2); setShown(false); return; }    // 还在后台准备：准备好的那一帧才出现
    dt = Math.min(0.1, Math.max(0, dt || 0));
    var still = false;
    try { still = !!(window.NaiwaHost && NaiwaHost.reduced()); } catch (e) {}
    var show = !bath;
    setShown(show);
    if (!show) return;
    clock += dt; TIME.value = still ? 0 : clock;
    var target = nightForce != null ? nightForce : nightOf(hourNow());
    nightNow += (target - nightNow) * Math.min(1, dt * 2);
    for (var i = 0; i < NIGHTS.length; i++) { var n = NIGHTS[i]; n[0][n[1]] = n[2] + (n[3] - n[2]) * nightNow; }
    for (i = 0; i < K.tick.length; i++) K.tick[i](clock, dt, still, nightNow);
  }

  // 调试用（截图对比）：这一帧临时转身 / 把镜头推近，画完立刻还原，不影响游戏自己的镜头和朝向
  var DBG = { turn: 0, cam: null }, undo = [];
  function debugView(sc, cam) {
    if (!sc.__keeperAfter) {
      var prev = sc.onAfterRender;
      sc.onAfterRender = function () {
        if (prev) prev.apply(this, arguments);
        while (undo.length) { try { undo.pop()(); } catch (e) {} }
      };
      sc.__keeperAfter = true;
    }
    if (DBG.turn) {
      var ry = model.rotation.y;
      model.rotation.y = ry + DBG.turn; model.updateMatrixWorld(true);
      undo.push(function () { model.rotation.y = ry; model.updateMatrixWorld(true); });
    }
    if (DBG.cam && cam) {
      var sk = body.skeleton, head = sk.getBoneByName('Head'), foot = new T.Vector3(), hp = new T.Vector3();
      model.getWorldPosition(foot); head.getWorldPosition(hp);
      var hgt = Math.max(0.5, hp.y - foot.y), tgt = new T.Vector3(foot.x, foot.y + hgt * (DBG.cam.y == null ? 0.62 : DBG.cam.y), foot.z);
      var p0 = cam.position.clone(), q0 = cam.quaternion.clone(), f0 = cam.fov;
      var dir = p0.clone().sub(tgt); dir.y = 0; dir.normalize();
      var d = hgt * (DBG.cam.dist || 3.2);
      cam.position.copy(tgt).addScaledVector(dir, d); cam.position.y += hgt * (DBG.cam.h == null ? 0.35 : DBG.cam.h);
      cam.lookAt(tgt);
      if (DBG.cam.fov) { cam.fov = DBG.cam.fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld(true);
      undo.push(function () { cam.position.copy(p0); cam.quaternion.copy(q0); if (cam.fov !== f0) { cam.fov = f0; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true); });
    }
  }

  function hook() {
    var NB = window.NaiwaBath;
    if (!NB || NB.__keeperHooked) return !!(NB && NB.__keeperHooked);
    var orig = NB.frame;
    NB.frame = function (dt, sc, cam, mdl, THREE) {
      orig.apply(this, arguments);
      try { frame(dt, sc, cam, mdl, THREE); } catch (e) { fail(e); }
    };
    NB.__keeperHooked = true;
    return true;
  }
  if (!hook()) { var tries = 0, iv = setInterval(function () { if (hook() || ++tries > 200) clearInterval(iv); }, 50); }

  window.NaiwaCouture = {
    version: VERSION,
    // 试穿：wear('keeper') 穿上，wear(null) 脱下（不写存档）
    // 0.10.181：没准备好时也立刻记下（准备抬到最高优先级），准备好的那一帧才显示；脱下只是藏起来
    wear: function (id) { want = id === 'keeper' ? 'keeper' : null; if (want) ensure(2); else setShown(false); return want; },
    prewarm: function (id, prio) { if (id !== 'keeper') return null; ensure(prio || 0); return phase; },
    ready: function (id) { return id === 'keeper' ? !!(K && K.ready) || broken : true; },
    progress: function (id) { return id === 'keeper' ? (K && K.ready ? 1 : +prog.toFixed(2)) : 1; },
    onReady: function (id, fn) {
      if (id !== 'keeper' || (K && K.ready) || broken) { try { fn(); } catch (e) {} return; }
      readyFns.push(fn);
    },
    // 调试：night(0..1) 强制昼夜，night(null) 跟着窗外
    night: function (v) { nightForce = v == null ? null : clamp(+v, 0, 1); return nightForce; },
    state: function () {
      return {
        want: want, loaded: !!kit, loading: loading, built: !!(K && K.ok), parts: K ? K.parts.length : 0, night: +nightNow.toFixed(2), broken: broken,
        ready: !!(K && K.ready), phase: phase, progress: K && K.ready ? 1 : +prog.toFixed(2), shown: shownNow, prio: JP.prio,
        uv: kit ? Object.keys(kit.geo).filter(function (n) { return !!kit.geo[n].attributes.uv; }).length : 0
      };
    },
    // 0.10.176：头上的东西（兜帽、帽尾），主页台词气泡要躲开它们
    headgear: function () {
      if (!K || !K.ok || !shownNow) return [];
      return K.parts.filter(function (p) { return p.visible && /^Keeper · (head|crown)__/.test(p.name); });
    },
    // 截图用：debug.view({turn: 弧度, cam: {dist, h, y, fov}})，debug.view(null) 还原
    debug: { view: function (o) { DBG.turn = (o && o.turn) || 0; DBG.cam = (o && o.cam) || null; return DBG; } }
  };
})();
