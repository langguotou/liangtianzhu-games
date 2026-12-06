/* 奶蛙探险 · 舞台与造型 NaiwaExpWorld 0.2（0.10.182；0.10.193 六章生态 + 水彩绘本柔色）
 * 全部程序化：地面画布、实例化的景物、四种小怪（每种一个 InstancedMesh + 描边）、精英小王冠、关底首领、交互物、三把武器的小模型。
 * 0.10.193：
 *   - 每一章的地面、景物、怪物外形、首领、地形机关模型、天气粒子都在 exp-biomes.js（NaiwaExpBiomes[biome]），这里只提供工具和公共部分；
 *   - 颜色全部过 NaiwaExpPalette（环境 ≤32% 饱和、怪物 ≤50%），暖白 + 天蓝半球光、低对比暖阴影、按章节的粉彩雾；
 *   - W.tick(dt, t, cx, cz) 每帧推动天气粒子和会动的景物（exp.js 调用）。
 * 怪物的行为 id 不变（gummy 咬人 / ghost 飘浮 / shroom 远程 / acorn 冲锋带盾），只是每章换一身样子。
 */
(function () {
  'use strict';
  if (window.NaiwaExpWorld) return;
  var INK = 0x5a4636;

  function build(T, scene, CH, opt) {
    opt = opt || {};
    var low = !!opt.low;
    var PAL = window.NaiwaExpPalette;
    var BIO = (window.NaiwaExpBiomes || {})[CH.biome || 'forest'] || (window.NaiwaExpBiomes || {}).forest || {};
    var W = { T: T, geos: [], mats: [], texs: [], objs: [], ticks: [], CH: CH, biome: CH.biome || 'forest' };
    function geo(g) { W.geos.push(g); return g; }
    function mat(m) { W.mats.push(m); return m; }
    function tex(t) { W.texs.push(t); return t; }
    function add(o, parent) { (parent || scene).add(o); if (!parent) W.objs.push(o); return o; }
    function rr(a, b) { return a + Math.random() * (b - a); }
    function srgb(t) { if ('colorSpace' in t && T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; else if (T.sRGBEncoding) t.encoding = T.sRGBEncoding; return t; }
    // 颜色档位：part() 按当前档位把颜色收成低饱和（env 环境 / mob 怪物首领 / raw 不处理）
    var TONE = 'mob';
    function tone(c) { if (!PAL || TONE === 'raw') return c; return TONE === 'env' ? PAL.env(c) : PAL.mob(c); }

    // ------------------------------------------------------------ 材质：三阶卡通光（低对比，暗部不发黑）
    var gData = new Uint8Array([178, 178, 178, 255, 216, 216, 216, 255, 255, 255, 255, 255]);
    var grad = new T.DataTexture(gData, 3, 1, T.RGBAFormat); grad.minFilter = grad.magFilter = T.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true; tex(grad);
    function toon(o) {
      o = Object.assign({ gradientMap: grad }, o || {});
      if (PAL && o.color != null && !o.rawColor) o.color = PAL.mob(o.color);
      if (o.emissiveIntensity != null) o.emissiveIntensity *= 0.6;
      delete o.rawColor;
      return mat(new T.MeshToonMaterial(o));
    }
    // 受击闪白：每个实例一个 aFlash（0~1），片元最后混暖白
    function flashify(m) {
      m.onBeforeCompile = function (s) {
        s.vertexShader = 'attribute float aFlash;\nvarying float vFlash;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlash = aFlash;');
        s.fragmentShader = 'varying float vFlash;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.97, 0.92), vFlash);');
      };
      m.customProgramCacheKey = function () { return 'naiwa-exp-flash'; };
      return m;
    }
    var inkCache = {};
    function outlineMat(w) {
      var ww = w || 0.045, key = ww.toFixed(3);
      if (inkCache[key]) return inkCache[key];
      var m = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
      var u = { value: ww };
      m.onBeforeCompile = function (s) {
        s.uniforms.uOutlineW = u;
        s.vertexShader = 'uniform float uOutlineW;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normal * uOutlineW;');
      };
      m.customProgramCacheKey = function () { return 'naiwa-exp-ink'; };
      inkCache[key] = mat(m);
      return m;
    }

    // ------------------------------------------------------------ 合并零件（带顶点色），一种怪 = 一份几何体
    function part(list, g, color, x, y, z, sx, sy, sz, rx, ry, rz) {
      var m = new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
      list.push({ g: g, c: new T.Color(tone(color)), m: m });
    }
    function merge(list) {
      var pos = [], nor = [], colr = [], idx = [], off = 0, nm = new T.Matrix3(), v = new T.Vector3();
      list.forEach(function (p) {
        var g = p.g, P = g.attributes.position, N = g.attributes.normal;
        nm.getNormalMatrix(p.m);
        for (var i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(p.m); pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
          colr.push(p.c.r, p.c.g, p.c.b);
        }
        if (g.index) for (i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + off);
        else for (i = 0; i < P.count; i++) idx.push(i + off);
        off += P.count;
      });
      var out = new T.BufferGeometry();
      out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      out.setAttribute('color', new T.Float32BufferAttribute(colr, 3));
      out.setIndex(idx);
      out.computeBoundingSphere();
      return geo(out);
    }
    var S = {
      sph: geo(new T.SphereGeometry(1, low ? 14 : 20, low ? 10 : 14)), sphLo: geo(new T.SphereGeometry(1, 10, 7)),
      cyl: geo(new T.CylinderGeometry(1, 1, 1, 16)), cone: geo(new T.ConeGeometry(1, 1, 16)),
      ico: geo(new T.IcosahedronGeometry(1, 1)), tor: geo(new T.TorusGeometry(1, 0.28, 8, 20)),
      hemi: geo(new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)),
      box: geo(new T.BoxGeometry(1, 1, 1)), oct: geo(new T.OctahedronGeometry(1, 0)), dode: geo(new T.DodecahedronGeometry(1, 0)),
      hex: geo(new T.CylinderGeometry(1, 1, 1, 6)), cyl8: geo(new T.CylinderGeometry(1, 1, 1, 8)), torThin: geo(new T.TorusGeometry(1, 0.08, 6, 36))
    };
    // 五角星（挤出）：星星团子、星盾、法杖都能用
    (function () {
      var sh = new T.Shape();
      for (var i = 0; i < 10; i++) { var ra = i % 2 ? 0.45 : 1, an = i / 10 * Math.PI * 2 + Math.PI / 2; if (i) sh.lineTo(Math.cos(an) * ra, Math.sin(an) * ra); else sh.moveTo(Math.cos(an) * ra, Math.sin(an) * ra); }
      var g = new T.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.14, bevelSegments: 2 }); g.center(); S.star = geo(g);
    })();
    function eyes(list, x, y, z, r) {
      r = r || 0.085;
      [-1, 1].forEach(function (s) {
        part(list, S.sphLo, 0x3a2c24, s * x, y, z, r, r * 1.15, r * 0.7);
        part(list, S.sphLo, 0xffffff, s * x + 0.025, y + 0.035, z + r * 0.55, r * 0.32);
      });
    }
    function cheeks(list, x, y, z) { [-1, 1].forEach(function (s) { part(list, S.sphLo, 0xeab3bd, s * x, y, z, 0.07, 0.045, 0.03); }); }

    // ------------------------------------------------------------ 怪物（按章节换外形，行为 id 不变）
    var KIND = {};
    var kindMat = flashify(toon({ vertexColors: true }));
    var kindInk = outlineMat(0.04);
    function kind(id, list, cap) {
      var g = merge(list);
      var flash = new T.InstancedBufferAttribute(new Float32Array(cap), 1); flash.setUsage(T.DynamicDrawUsage);
      g.setAttribute('aFlash', flash);
      var m = new T.InstancedMesh(g, kindMat, cap); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.count = 0; m.frustumCulled = false;
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceColor.setUsage(T.DynamicDrawUsage);
      var o = new T.InstancedMesh(g, kindInk, cap); o.instanceMatrix = m.instanceMatrix; o.count = 0; o.frustumCulled = false;
      add(o); add(m);
      KIND[id] = { mesh: m, ink: o, flash: flash, cap: cap };
    }
    // 给章节模块用的工具
    var api = {
      T: T, S: S, CH: CH, low: low, INK: INK, scene: scene, PAL: PAL,
      part: part, merge: merge, toon: toon, flashify: flashify, outlineMat: outlineMat, eyes: eyes, cheeks: cheeks,
      geo: geo, mat: mat, tex: tex, add: add, rr: rr, srgb: srgb,
      tone: function (k) { TONE = k; },
      tick: function (fn) { W.ticks.push(fn); },
      canvas: function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; },
      canvasTex: function (c) { var t = srgb(new T.CanvasTexture(c)); t.needsUpdate = true; return tex(t); }
    };
    W.api = api;
    TONE = 'mob';
    var MOBS = (BIO.mobs || (window.NaiwaExpBiomes.forest || {}).mobs)(api);
    kind('gummy', MOBS.gummy, 80); kind('ghost', MOBS.ghost, 80); kind('shroom', MOBS.shroom, 60); kind('acorn', MOBS.acorn, 50);
    W.HEAD = MOBS.head || null;
    // 精英的小王冠（暖杏香槟金）
    var L = [];
    part(L, S.cyl, 0xe9c97e, 0, 0, 0, 0.26, 0.14, 0.26);
    for (var i = 0; i < 5; i++) { var a = i / 5 * Math.PI * 2; part(L, S.cone, 0xe6c271, Math.cos(a) * 0.22, 0.14, Math.sin(a) * 0.22, 0.07, 0.16, 0.07); }
    part(L, S.sphLo, 0xe3a3b0, 0, 0.05, 0.25, 0.05);
    kind('crown', L, 24);

    // ------------------------------------------------------------ 地面（0.10.199 减法：内场一块干净的纯色，场外换一档颜色，交界一圈奶白细线）
    // 内场 100% 平整（y = 0 一整块平面），不画任何碎花纹、斑点、小路；只有对比度不到 5% 的中心亮和两三块安静的扁平圆角石板。
    var G = CH.ground || {}, WORLD = 72, ARENA_R = 17.5;
    var gc = api.canvas(low ? 512 : 1024), gx = gc.getContext('2d'), k = gc.width / WORLD;
    function X(x) { return (x + WORLD / 2) * k; }
    var paint = { g: gx, X: X, k: k, rr: rr, W: WORLD, G: G, size: gc.width, R: ARENA_R };
    gx.fillStyle = G.base || '#c6ceb2'; gx.fillRect(0, 0, gc.width, gc.height);
    var cg = gx.createRadialGradient(X(0), X(0), 0, X(0), X(0), ARENA_R * k);   // 中心微微亮一点
    cg.addColorStop(0, 'rgba(255,253,246,.06)'); cg.addColorStop(1, 'rgba(255,253,246,0)'); gx.fillStyle = cg; gx.fillRect(0, 0, gc.width, gc.height);
    (G.slabs || [[-6, 5, 2.4, 1.7, 0.2], [7, -2, 2.1, 1.5, -0.3], [-2, -10, 2.6, 1.8, 0.1]]).forEach(function (s) {   // 两三块安静的扁平圆角石板
      gx.save(); gx.translate(X(s[0]), X(s[1])); gx.rotate(s[4] || 0);
      var w = s[2] * k, h = s[3] * k, r = Math.min(w, h) * 0.32;
      gx.fillStyle = 'rgba(255,252,244,.07)'; gx.beginPath(); gx.moveTo(-w / 2 + r, -h / 2); gx.arcTo(w / 2, -h / 2, w / 2, h / 2, r); gx.arcTo(w / 2, h / 2, -w / 2, h / 2, r); gx.arcTo(-w / 2, h / 2, -w / 2, -h / 2, r); gx.arcTo(-w / 2, -h / 2, w / 2, -h / 2, r); gx.closePath(); gx.fill();
      gx.restore();
    });
    var rg = gx.createRadialGradient(X(0), X(0), (ARENA_R - 0.2) * k, X(0), X(0), (ARENA_R + 1.4) * k);   // 场外换一档颜色
    var eH = parseInt(String(G.edge || '#aab49a').replace('#', ''), 16), eRGB = (eH >> 16 & 255) + ',' + (eH >> 8 & 255) + ',' + (eH & 255);   // 直接拆十六进制（three 的 Color 会转成线性空间，变暗）
    rg.addColorStop(0, 'rgba(' + eRGB + ',0)'); rg.addColorStop(1, 'rgb(' + eRGB + ')');   // 同色透明过渡（从透明黑过渡会在边界外压出一圈脏灰带）
    gx.fillStyle = rg; gx.fillRect(0, 0, gc.width, gc.height);
    if (BIO.outer) {   // 场外的章节底色（浅海、云海……），只画在边界外
      gx.save(); gx.beginPath(); gx.rect(0, 0, gc.width, gc.height); gx.arc(X(0), X(0), (ARENA_R + 1.0) * k, 0, Math.PI * 2, true); gx.clip('evenodd');
      BIO.outer(paint, api); gx.restore();
    }
    gx.strokeStyle = G.rim || 'rgba(255,250,238,.8)'; gx.lineWidth = 0.14 * k; gx.beginPath(); gx.arc(X(0), X(0), (ARENA_R + 0.25) * k, 0, 7); gx.stroke();   // 边界：一圈奶白细线
    var gTex = api.canvasTex(gc); gTex.anisotropy = 4;
    var groundMat = mat(new T.MeshLambertMaterial({ map: gTex }));
    var ground = add(new T.Mesh(geo(new T.PlaneGeometry(WORLD, WORLD)), groundMat));
    ground.rotation.x = -Math.PI / 2; ground.renderOrder = -1; ground.matrixAutoUpdate = false; ground.updateMatrix();
    W.groundMat = groundMat;

    // ------------------------------------------------------------ 场外后景（0.10.199）：只在北侧（-Z）和左右上角的 U 形带里放 3~4 组圆润主景 + 一层远景剪影；镜头这一侧（+Z）什么都不放
    // land(L, x, z, ry, s)：把一组大块圆润零件合成一个网格（带描边）放到场外；farLayer(draw, o)：竖着的 U 形弧面，画布画远景剪影
    var landMat = null, landInk = null;
    function land(list, x, z, ry, s, o) {
      o = o || {};
      if (o.check !== false && (z > 4 || Math.hypot(x, z) < ARENA_R + 1.2)) console.warn('[exp] 后景放进场内或前景了', x, z);
      landMat = landMat || toon({ vertexColors: true }); landInk = landInk || outlineMat(0.05);
      var gm = merge(list), grp = new T.Group();
      if (o.ink !== false) { var im = new T.Mesh(gm, landInk); im.matrixAutoUpdate = false; im.updateMatrix(); grp.add(im); }
      var bm = new T.Mesh(gm, landMat); bm.matrixAutoUpdate = false; bm.updateMatrix(); grp.add(bm);
      grp.position.set(x, o.y || 0, z); grp.rotation.y = ry || 0; grp.scale.setScalar(s || 1);
      return add(grp);
    }
    // 远景剪影：画布左 = 屏幕左（西），右 = 屏幕右（东），正中 = 正北；两头自动淡出
    function farLayer(draw, o) {
      o = o || {};
      var R = o.r || 25, Hh = o.h || 7, c = api.canvas(low ? 1024 : 2048, 256), g = c.getContext('2d');
      g.save(); g.translate(c.width, 0); g.scale(-1, 1); draw(g, c.width, c.height); g.restore();
      g.save(); g.globalCompositeOperation = 'destination-in';
      var fe = g.createLinearGradient(0, 0, c.width, 0); fe.addColorStop(0, 'rgba(0,0,0,0)'); fe.addColorStop(0.12, '#000'); fe.addColorStop(0.88, '#000'); fe.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fe; g.fillRect(0, 0, c.width, c.height); g.restore();
      var m = mat(new T.MeshBasicMaterial({ map: api.canvasTex(c), transparent: true, depthWrite: false, side: T.BackSide, fog: o.fog !== false }));
      var a0 = Math.PI / 2 - 0.15, len = Math.PI + 0.3;   // 从东边绕过北边到西边，不伸到镜头这一侧
      var mesh = add(new T.Mesh(geo(new T.CylinderGeometry(R, R, Hh, 64, 1, true, a0, len)), m));
      mesh.position.y = Hh / 2 + (o.y || 0); mesh.renderOrder = -1; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      return mesh;
    }
    var baseRingMat = null, baseRingGeos = {};
    function baseRing(r, o) {   // 机关底座：一圈干净的奶白色细环（贴地）
      o = o || {};
      if (!baseRingMat) baseRingMat = mat(new T.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: 0.9, depthWrite: false, fog: true }));
      var inner = Math.max(0.1, Math.min(0.98, 1 - (o.w || 0.1) / r)), rk = inner.toFixed(2);
      var gR = baseRingGeos[rk];
      if (!gR) { gR = geo(new T.RingGeometry(inner, 1, 36)); gR.rotateX(-Math.PI / 2); baseRingGeos[rk] = gR; }
      var mesh = new T.Mesh(gR, baseRingMat); mesh.scale.set(r * (o.sx || 1), 1, r * (o.sz || 1)); mesh.position.y = 0.025; mesh.renderOrder = 1;
      return mesh;
    }
    api.land = land; api.farLayer = farLayer; W.baseRing = baseRing;
    TONE = 'env';
    if (BIO.backdrop) { try { BIO.backdrop(api); } catch (e) { console.warn('[exp] backdrop', e); } }
    TONE = 'mob';

    // ------------------------------------------------------------ 灯光（暖白 + 天蓝半球光线性等价合并为 1 盏，减半片元计算）与粉彩雾
    var HM = CH.hemi || [0xfff6ea, 0xcfd0bc];
    var hTop = new T.Color(HM[0]).multiplyScalar(1.55 / 1.9).add(new T.Color(0xdfeaf2).multiplyScalar(0.35 / 1.9));
    var hBot = new T.Color(HM[1]).multiplyScalar(1.55 / 1.9).add(new T.Color(0xf1e4d2).multiplyScalar(0.35 / 1.9));
    var hemi = add(new T.HemisphereLight(hTop, hBot, 1.9));
    var sky = hemi;
    var sun = add(new T.DirectionalLight(CH.sun || 0xfff0dc, 1.85)); sun.position.set(-5, 15, 13);   // 偏镜头一侧，奶蛙正面亮
    scene.fog = new T.Fog(CH.fog || 0xe5e8db, 34, 70);
    scene.background = new T.Color(CH.fog || 0xe5e8db);

    // ------------------------------------------------------------ 天气粒子（每章一种；跟着镜头的一个盒子里循环）
    var WXL = BIO.weather ? BIO.weather(api) : null;
    if (WXL && !Array.isArray(WXL)) WXL = [WXL];
    var weathers = [];
    (WXL || []).forEach(function (WX, li) {
      var WN = Math.max(4, Math.min(Math.floor(20 / WXL.length), Math.round(WX.n * 0.5))), BOX = WX.box || 24, HT = WX.h || [0.3, 9];   // 0.10.199 天气减半：同屏最多约 20 颗慢速微粒
      if (low) WN = Math.round(WN * 0.7);
      var wPos = new Float32Array(WN * 3), wSize = new Float32Array(WN), wAlpha = new Float32Array(WN), wSeed = new Float32Array(WN);
      for (var q = 0; q < WN; q++) { wPos[q * 3] = rr(-BOX / 2, BOX / 2); wPos[q * 3 + 1] = rr(HT[0], HT[1]); wPos[q * 3 + 2] = rr(-BOX / 2, BOX / 2); wSize[q] = rr(WX.size[0], WX.size[1]); wSeed[q] = Math.random() * 100; wAlpha[q] = 1; }
      var wGeo = geo(new T.BufferGeometry());
      wGeo.setAttribute('position', new T.BufferAttribute(wPos, 3).setUsage(T.DynamicDrawUsage));
      wGeo.setAttribute('aSize', new T.BufferAttribute(wSize, 1));
      wGeo.setAttribute('aAlpha', new T.BufferAttribute(wAlpha, 1).setUsage(T.DynamicDrawUsage));
      var wMat = mat(new T.ShaderMaterial({
        uniforms: { uTex: { value: WX.tex }, uColor: { value: new T.Color(WX.color) }, uScale: { value: 600 }, uA: { value: WX.alpha || 0.8 } },
        vertexShader: 'attribute float aSize; attribute float aAlpha; uniform float uScale; varying float vA;' +
          'void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); float d=-mv.z; vA=aAlpha*smoothstep(7.0,13.0,d); gl_PointSize=min(56.0, aSize*uScale/max(0.1,d)); gl_Position=projectionMatrix*mv; }',   // 0.10.193 离镜头太近的淡出、限制最大尺寸（不然飘到镜头前变成大白团）
        fragmentShader: 'uniform sampler2D uTex; uniform vec3 uColor; uniform float uA; varying float vA;' +
          'void main(){ vec4 t=texture2D(uTex, vec2(gl_PointCoord.x, 1.0-gl_PointCoord.y)); float a=t.a*vA*uA; if(a<0.01) discard; gl_FragColor=vec4(uColor*t.rgb, a); }',
        transparent: true, depthWrite: false
      }));
      var wPts = add(new T.Points(wGeo, wMat)); wPts.frustumCulled = false; wPts.renderOrder = 18 + li;
      weathers.push({ WX: WX, n: WN, pos: wPos, alpha: wAlpha, seed: wSeed, size: wSize, geo: wGeo, mat: wMat, box: BOX, h: HT });
    });
    W.setScale = function (h, fov) { weathers.forEach(function (w) { w.mat.uniforms.uScale.value = h * 0.5 / Math.tan(fov * Math.PI / 360); }); };
    function stepWeather(dt, t, cx, cz) {
      for (var L2 = 0; L2 < weathers.length; L2++) {
        var w = weathers[L2], P = w.pos, half = w.box / 2, f = w.WX.step;
        for (var j = 0; j < w.n; j++) {
          var o = j * 3;
          f(P, o, w.seed[j], dt * 0.65, t * 0.65, w.alpha, j, w.h);   // 0.10.199 再放慢一点
          // 绕着镜头焦点循环（出了盒子从另一边回来）
          var dx = P[o] - cx, dz = P[o + 2] - cz;
          if (dx > half) P[o] -= w.box; else if (dx < -half) P[o] += w.box;
          if (dz > half) P[o + 2] -= w.box; else if (dz < -half) P[o + 2] += w.box;
          if (P[o + 1] > w.h[1]) { P[o + 1] = w.h[0]; } else if (P[o + 1] < w.h[0] - 0.2) { P[o + 1] = w.h[1]; }
        }
        w.geo.attributes.position.needsUpdate = true; w.geo.attributes.aAlpha.needsUpdate = true;
      }
    }
    // ------------------------------------------------------------ 交互物（第一章的松果、蘑菇垫、蜜罐；其他章的机关模型由章节模块加进 PROP）
    function singleFromGeo(g, inkW) {
      var grp = new T.Group(), uf = { value: 0 };
      var fm = toon({ vertexColors: true });
      fm.onBeforeCompile = function (s) {
        s.uniforms.uFlash = uf;
        s.fragmentShader = 'uniform float uFlash;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.97, 0.92), uFlash);');
      };
      fm.customProgramCacheKey = function () { return 'naiwa-exp-uflash'; };
      grp.add(new T.Mesh(g, outlineMat(inkW || 0.04))); grp.add(new T.Mesh(g, fm)); grp.userData.uFlash = uf;
      return grp;
    }
    function single(list, inkW) { return singleFromGeo(merge(list), inkW); }
    api.single = single;
    function setFlash(grp, v) { var uf = grp && grp.userData && grp.userData.uFlash; if (!uf || uf.value === v) return; uf.value = v; }
    var PROP = {}, propGeos = {};
    TONE = 'mob';
    L = []; // 爆炸松果
    for (var row = 0; row < 5; row++) { var yy = 0.2 + row * 0.28, rad = 0.55 - Math.abs(row - 1.6) * 0.13; for (var c = 0; c < 7; c++) { var aa = c / 7 * 6.283 + row; part(L, S.sphLo, row % 2 ? 0x9a6234 : 0xb57943, Math.cos(aa) * rad, yy, Math.sin(aa) * rad, 0.24, 0.14, 0.2, 0, -aa, 0.5); } }
    part(L, S.sph, 0x8a5530, 0, 0.75, 0, 0.42, 0.75, 0.42);
    part(L, S.cyl, 0x6e4426, 0, 1.6, 0, 0.05, 0.25, 0.05); part(L, S.sphLo, 0xe39a78, 0, 1.78, 0, 0.1);
    var Lpc = L;
    PROP.pinecone = function () { return singleFromGeo(propGeos.pc || (propGeos.pc = merge(Lpc))); };
    var Lmu = []; // 弹力蘑菇垫
    part(Lmu, S.cyl, 0xf6eee0, 0, 0.45, 0, 0.42, 0.9, 0.42);
    part(Lmu, S.hemi, 0xe4a9b8, 0, 0.85, 0, 1.15, 0.72, 1.15);
    part(Lmu, S.cyl, 0xf1dbe0, 0, 0.85, 0, 1.08, 0.05, 1.08);
    [[0.5, 1.3, 0.4], [-0.55, 1.25, 0.25], [0.05, 1.5, -0.2], [0.2, 1.2, 0.85], [-0.3, 1.15, -0.8], [0.8, 1.1, -0.35]].forEach(function (d) { part(Lmu, S.sphLo, 0xffffff, d[0], d[1], d[2], 0.18, 0.07, 0.18); });
    PROP.mushroom = function () { return singleFromGeo(propGeos.mu || (propGeos.mu = merge(Lmu))); };
    var Lh = []; // 甜梦蜜罐
    part(Lh, S.sph, 0xe8b773, 0, 0.62, 0, 0.62, 0.6, 0.62);
    part(Lh, S.cyl, 0xd9a061, 0, 1.12, 0, 0.42, 0.16, 0.42);
    part(Lh, S.cyl, 0xefd093, 0, 1.22, 0, 0.36, 0.06, 0.36);
    part(Lh, S.sphLo, 0xf2d38f, 0.32, 1.0, 0.4, 0.12, 0.22, 0.1); part(Lh, S.sphLo, 0xf2d38f, -0.3, 0.92, 0.44, 0.1, 0.16, 0.1);
    part(Lh, S.tor, 0xb98244, 0, 1.0, 0, 0.47, 0.47, 0.6, Math.PI / 2);
    PROP.honey = function () { return singleFromGeo(propGeos.hn || (propGeos.hn = merge(Lh))); };
    var puddleMat = mat(new T.MeshBasicMaterial({ color: PAL ? PAL.env(0xf0c27a) : 0xffc23d, transparent: true, opacity: 0.62, depthWrite: false }));
    var puddleGeo = geo(new T.CircleGeometry(1, 28)); puddleGeo.rotateX(-Math.PI / 2);
    PROP.puddle = function () { var m = new T.Mesh(puddleGeo, puddleMat); m.renderOrder = 2; return m; };
    if (BIO.props) BIO.props(api, PROP);

    // ------------------------------------------------------------ 0.10.186 公会首领：巨型发条甜点魔龙（奶油身体、焦糖翅膀、背上一把会转的金发条钥匙、头顶奶油王冠）
    function dragonModel() {
      var grp = new T.Group(), parts = {}, i;
      var bodyM = toon({ color: 0xffc7d8 }), bellyM = toon({ color: 0xfff1d6 }), wingM = toon({ color: 0xd98a4a, side: T.DoubleSide });
      var goldM = toon({ color: 0xffd24a, emissive: 0x6a4a00, emissiveIntensity: 0.35 }), eyeM = toon({ color: 0x2b1d17 }), hiM = mat(new T.MeshBasicMaterial({ color: 0xffffff })), berryM = toon({ color: 0xff4d6d });
      var pts = []; for (i = 0; i <= 14; i++) { var t = i / 14; pts.push(new T.Vector2(1.75 * Math.sin(Math.PI * (0.08 + 0.86 * t)) * (1 - 0.25 * t) + 0.05, t * 3.0)); }
      var bodyG = geo(new T.LatheGeometry(pts, 30)), body = new T.Mesh(bodyG, bodyM); grp.add(body); parts.body = body;
      grp.add(new T.Mesh(bodyG, outlineMat(0.06)));
      var belly = new T.Mesh(S.sph, bellyM); belly.position.set(0, 1.2, 1.05); belly.scale.set(1.15, 1.25, 0.72); grp.add(belly);
      var head = new T.Group(); head.position.set(0, 3.35, 0.55); grp.add(head); parts.head = head;
      var hd = new T.Mesh(S.sph, bodyM); hd.scale.set(1.05, 0.95, 1.0); head.add(hd);
      var hdInk = new T.Mesh(S.sph, outlineMat(0.05)); hdInk.scale.copy(hd.scale); head.add(hdInk);
      var snout = new T.Mesh(S.sph, bellyM); snout.position.set(0, -0.25, 0.85); snout.scale.set(0.62, 0.42, 0.5); head.add(snout);
      [-1, 1].forEach(function (s) {
        var e = new T.Mesh(S.sph, eyeM); e.position.set(s * 0.42, 0.18, 0.82); e.scale.set(0.17, 0.21, 0.1); head.add(e);
        var h = new T.Mesh(S.sphLo, hiM); h.position.set(s * 0.42 + 0.05, 0.26, 0.9); h.scale.setScalar(0.06); head.add(h);
        var horn = new T.Mesh(S.cone, goldM); horn.position.set(s * 0.55, 0.85, -0.1); horn.scale.set(0.16, 0.5, 0.16); horn.rotation.z = -s * 0.35; head.add(horn);
        var nos = new T.Mesh(S.sphLo, eyeM); nos.position.set(s * 0.16, -0.12, 1.3); nos.scale.setScalar(0.05); head.add(nos);
      });
      var crown = new T.Group(), Lcr = []; crown.position.set(0, 0.95, 0); head.add(crown); parts.crown = crown;
      part(Lcr, S.cyl, 0xfff1d6, 0, 0, 0, 0.5, 0.22, 0.5);
      for (i = 0; i < 5; i++) { var a = i / 5 * 6.283; part(Lcr, S.sph, 0xfff1d6, Math.cos(a) * 0.42, 0.28, Math.sin(a) * 0.42, 0.18, 0.3, 0.18); part(Lcr, S.sphLo, 0xff4d6d, Math.cos(a) * 0.42, 0.6, Math.sin(a) * 0.42, 0.11); }
      crown.add(new T.Mesh(merge(Lcr), toon({ vertexColors: true })));
      var ws = new T.Shape(); ws.moveTo(0, 0); ws.bezierCurveTo(0.8, 1.6, 2.2, 2.2, 3.1, 1.9);
      for (i = 0; i < 4; i++) { var x0 = 3.1 - i * 0.78; ws.quadraticCurveTo(x0 - 0.2, 1.1 - i * 0.18, x0 - 0.78, 1.3 - i * 0.3); }
      ws.lineTo(0, 0);
      var wg = geo(new T.ExtrudeGeometry(ws, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }));
      [['wingL', -1], ['wingR', 1]].forEach(function (w) {
        var piv = new T.Group(); piv.position.set(w[1] * 0.9, 2.2, -0.6); grp.add(piv);
        var m = new T.Mesh(wg, wingM); m.scale.set(w[1], 1, 1); m.rotation.y = w[1] * 0.35; piv.add(m);
        var ink = new T.Mesh(wg, outlineMat(0.03)); ink.scale.copy(m.scale); ink.rotation.copy(m.rotation); piv.add(ink);
        parts[w[0]] = piv; piv.position.x = w[1] * 0.9;
      });
      var key = new T.Group(), Lkey = []; key.position.set(0, 2.0, -1.55); grp.add(key); parts.key = key;
      part(Lkey, S.cyl, 0xffd24a, 0, 0, -0.35, 0.14, 0.9, 0.14, Math.PI / 2, 0, 0);
      [-1, 1].forEach(function (s) { part(Lkey, S.tor, 0xffd24a, s * 0.42, 0, -0.85, 0.38, 0.38, 0.38, 0, Math.PI / 2, 0); });
      key.add(new T.Mesh(merge(Lkey), goldM));
      var tail = new T.Group(), Ltl = []; tail.position.set(0, 0.4, -1.4); grp.add(tail); parts.tail = tail;
      for (i = 0; i < 6; i++) { var sc = 0.5 - i * 0.06; part(Ltl, S.sph, i % 2 ? 0xfff1d6 : 0xffc7d8, Math.sin(i * 0.6) * 0.3, i * 0.1, -i * 0.55, sc); }
      part(Ltl, S.sph, 0xff4d6d, Math.sin(3.6) * 0.3, 0.65, -3.4, 0.3, 0.36, 0.3);
      tail.add(new T.Mesh(merge(Ltl), toon({ vertexColors: true })));
      [-1, 1].forEach(function (s) { var cl = new T.Mesh(S.sph, bodyM); cl.position.set(s * 1.5, 1.4, 0.8); cl.scale.set(0.36, 0.3, 0.42); grp.add(cl); parts['arm' + s] = cl; });
      var armor = new T.Group(), Larm = [];
      [0.9, 1.9].forEach(function (y, j) { part(Larm, S.tor, 0xffd24a, 0, y, 0, 1.85 - j * 0.25, 1.85 - j * 0.25, 1.2, Math.PI / 2, 0, 0);
        for (var k2 = 0; k2 < 10; k2++) { var a2 = k2 / 10 * 6.283; part(Larm, S.cyl, 0xffd24a, Math.cos(a2) * (2.05 - j * 0.27), y, Math.sin(a2) * (2.05 - j * 0.27), 0.12, 0.22, 0.12); } });
      armor.add(new T.Mesh(merge(Larm), goldM));
      armor.visible = false; grp.add(armor); parts.armor = armor;
      grp.userData.parts = parts; grp.userData.flashMats = [bodyM, bellyM, wingM];
      grp.userData.tick = function (t, b) {
        var fl = b && b.broken > 0 ? 0.15 : 1;
        parts.wingL.rotation.z = -0.25 - Math.sin(t * 5) * 0.45 * fl; parts.wingR.rotation.z = 0.25 + Math.sin(t * 5) * 0.45 * fl;
        key.rotation.z = t * (b && b.phase === 2 ? 7 : 2.5);
        tail.rotation.y = Math.sin(t * 2.2) * 0.35; head.rotation.x = Math.sin(t * 1.7) * 0.08;
        armor.rotation.y = t * 0.8;
      };
      return grp;
    }

    // ------------------------------------------------------------ 关底首领：公共骨架（梨形身体 + 脸 + 两只小手 + 第二阶段护甲），章节模块在上面加造型
    // o: { profile(t)→半径, h 高度, color, face 脸的高度, eyeZ, armor 护甲颜色, armorY [y…], armorR 半径 }
    function bossKit(o) {
      var grp = new T.Group(), parts = {}, j;
      var pts = []; for (j = 0; j <= 14; j++) { var t = j / 14; pts.push(new T.Vector2(Math.max(0.02, o.profile(t)), t * o.h)); }
      pts.push(new T.Vector2(0.0, o.h));
      var bodyG = geo(new T.LatheGeometry(pts, 28));
      var bodyM = toon({ color: o.color });
      var body = new T.Mesh(bodyG, bodyM); grp.add(body); parts.body = body;
      grp.add(new T.Mesh(bodyG, outlineMat(0.06)));
      var eyeM = toon({ color: 0x3a2c24 }), hiM = mat(new T.MeshBasicMaterial({ color: 0xffffff })), ckM = toon({ color: 0xe8a9b4 });
      var fy = o.face, fz = o.eyeZ, Lface = [];
      [-1, 1].forEach(function (s) {
        part(Lface, S.sph, 0x3a2c24, s * 0.48, fy, fz, 0.2, 0.24, 0.12);
        var h = new T.Mesh(S.sphLo, hiM); h.position.set(s * 0.48 + 0.06, fy + 0.09, fz + 0.1); h.scale.setScalar(0.07); grp.add(h);
        if (o.cheeks !== false) part(Lface, S.sphLo, 0xe8a9b4, s * 0.85, fy - 0.27, fz - 0.14, 0.2, 0.12, 0.06);
        var arm = new T.Mesh(S.sph, o.armMat || bodyM); arm.position.set(s * (o.armX || 1.55), o.armY || 0.95, 0.35); arm.scale.set(0.34, 0.3, 0.34); grp.add(arm); parts['arm' + s] = arm;
      });
      grp.add(new T.Mesh(merge(Lface), toon({ vertexColors: true })));
      var mouth = new T.Mesh(S.sph, toon({ color: 0x8a4a3a })); mouth.position.set(0, fy - 0.37, fz + 0.06); mouth.scale.set(0.22, 0.1, 0.06); grp.add(mouth); parts.mouth = mouth;
      var armor = new T.Group(), arM = toon({ color: o.armor || 0xc9a27e }), Lar = [];
      (o.armorY || [0.5, 1.15]).forEach(function (y, jj) { var rs = (o.armorR || 1.58) - jj * 0.12; part(Lar, S.tor, o.armor || 0xc9a27e, 0, y, 0, rs, rs, 1.4, Math.PI / 2, 0, 0); });
      armor.add(new T.Mesh(merge(Lar), arM));
      armor.visible = false; grp.add(armor); parts.armor = armor;
      grp.userData.parts = parts; grp.userData.flashMats = [bodyM, arM];
      return { grp: grp, parts: parts, bodyM: bodyM, armor: armor, armorM: arM, eyeM: eyeM };
    }
    api.bossKit = bossKit;
    // 布丁国王（第一章）
    function puddingModel() {
      var K = bossKit({ profile: function (t) { return 1.55 - 0.45 * t * t + 0.12 * Math.sin(t * 3.1); }, h: 2.4, color: 0xf3dc9a, face: 1.55, eyeZ: 1.32, armor: 0xc99a6a });
      var grp = K.grp, parts = K.parts;
      var capPts = []; for (var j = 0; j <= 8; j++) { var u = j / 8; capPts.push(new T.Vector2(1.18 * (1 - u * u) + 0.02, 2.3 + u * 0.45)); }
      var capM = toon({ color: 0xa9714a }); var cap = new T.Mesh(geo(new T.LatheGeometry(capPts, 28)), capM); grp.add(cap); parts.cap = cap;
      var Ldr = [];
      for (j = 0; j < 9; j++) { var a2 = j / 9 * 6.283; part(Ldr, S.sph, 0xa9714a, Math.cos(a2) * 1.12, 2.1 - (j % 3) * 0.18, Math.sin(a2) * 1.12, 0.16, 0.32 + (j % 3) * 0.1, 0.16); }
      grp.add(new T.Mesh(merge(Ldr), capM));
      var crown = new T.Group(), Lcr2 = []; crown.position.y = 2.82;
      var crM = toon({ vertexColors: true, emissive: 0x6a4a00, emissiveIntensity: 0.2 });
      part(Lcr2, S.cyl, 0xe9c97e, 0, 0, 0, 0.62, 0.28, 0.62);
      var gemCols = [0xe3a3b0, 0xa9c6d8, 0xc0b2d6];
      for (j = 0; j < 6; j++) { var a3 = j / 6 * 6.283; part(Lcr2, S.cone, 0xe9c97e, Math.cos(a3) * 0.52, 0.32, Math.sin(a3) * 0.52, 0.16, 0.42, 0.16); part(Lcr2, S.sphLo, gemCols[j % 3], Math.cos(a3) * 0.6, 0.05, Math.sin(a3) * 0.6, 0.09); }
      crown.add(new T.Mesh(merge(Lcr2), crM));
      grp.add(crown); parts.crown = crown;
      grp.userData.flashMats.push(capM);
      return grp;
    }
    function bossModel(id) {
      if (id === 'dragon') return dragonModel();
      var B2 = (window.NaiwaExpBiomes || {}).bosses || {};
      if (B2[id]) { TONE = 'mob'; return B2[id](api); }
      return puddingModel();
    }

    // ------------------------------------------------------------ 武器小模型（挂在奶蛙手上）
    function weaponModel(id) {
      var grp = new T.Group(), Lw = [];
      TONE = 'raw';
      if (id === 'staff') {
        for (i = 0; i < 6; i++) part(Lw, S.cyl, i % 2 ? 0xffffff : 0xf0c3cf, 0, i * 0.18, 0, 0.05, 0.18, 0.05);
        var star = new T.Shape(); for (i = 0; i < 10; i++) { var ra = i % 2 ? 0.13 : 0.3, an = i / 10 * 6.283 + Math.PI / 2; if (i) star.lineTo(Math.cos(an) * ra, Math.sin(an) * ra); else star.moveTo(Math.cos(an) * ra, Math.sin(an) * ra); }
        var sg = geo(new T.ExtrudeGeometry(star, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 })); sg.center();
        part(Lw, sg, 0xedd08a, 0, 1.22, 0, 1);
        part(Lw, S.sphLo, 0xfff6dc, 0, 1.22, 0.07, 0.08);
      } else if (id === 'hammer') {
        part(Lw, S.cyl, 0xb08a62, 0, 0.45, 0, 0.06, 0.95, 0.06);
        part(Lw, S.cyl, 0xe3b582, 0, 0.98, 0, 0.36, 0.3, 0.36, 0, 0, Math.PI / 2);
        part(Lw, S.cyl, 0xf6e6c8, 0.155, 0.98, 0, 0.33, 0.02, 0.33, 0, 0, Math.PI / 2);
        part(Lw, S.cyl, 0xf6e6c8, -0.155, 0.98, 0, 0.33, 0.02, 0.33, 0, 0, Math.PI / 2);
        [[0.1, 0.12], [-0.12, 0.06], [0.02, -0.14], [0.17, -0.08]].forEach(function (d) { part(Lw, S.sphLo, 0x7a5a40, 0.16, 0.98 + d[0], d[1], 0.04); part(Lw, S.sphLo, 0x7a5a40, -0.16, 0.98 + d[1], d[0], 0.04); });
      } else {
        part(Lw, S.cyl, 0xf6eee0, 0, 0.08, 0, 0.05, 0.22, 0.05);
        part(Lw, S.tor, 0xeccbd3, 0, 0.2, 0, 0.1, 0.1, 0.25, Math.PI / 2);
        part(Lw, S.sph, 0xa9d6c8, 0, 0.6, 0, 0.11, 0.42, 0.04);
        part(Lw, S.sph, 0xe2f3ec, 0.03, 0.62, 0.02, 0.05, 0.32, 0.02);
      }
      TONE = 'mob';
      var g = merge(Lw);
      grp.add(new T.Mesh(g, outlineMat(0.022)));
      grp.add(new T.Mesh(g, toon({ vertexColors: true, emissive: id === 'staff' ? 0x403010 : 0x000000 })));
      return grp;
    }

    // ------------------------------------------------------------ 每帧：天气 + 会动的景物
    var clock = 0;
    function tick(dt, t, cx, cz) {
      clock += dt;
      stepWeather(dt, clock, cx || 0, cz || 0);
      for (var j = 0; j < W.ticks.length; j++) { try { W.ticks[j](dt, clock, cx || 0, cz || 0); } catch (e) {} }
    }
    function dispose() {
      for (var kk in KIND) {
        try { if (KIND[kk].mesh && KIND[kk].mesh.dispose) KIND[kk].mesh.dispose(); } catch (e) {}
        try { if (KIND[kk].ink && KIND[kk].ink.dispose) KIND[kk].ink.dispose(); } catch (e) {}
      }
      W.objs.forEach(function (o) { if (o.parent) o.parent.remove(o); });
      W.geos.forEach(function (g) { g.dispose(); }); W.mats.forEach(function (m) { m.dispose(); }); W.texs.forEach(function (t) { t.dispose(); });
      W.objs = []; W.geos = []; W.mats = []; W.texs = []; W.ticks = [];
    }
    W.KIND = KIND; W.PROP = PROP; W.bossModel = bossModel; W.weaponModel = weaponModel; W.setFlash = setFlash;
    W.toon = toon; W.outlineMat = outlineMat; W.merge = merge; W.part = part; W.S = S; W.hemi = hemi; W.sky = sky; W.sun = sun; W.ground = ground;
    W.flashify = flashify; W.dispose = dispose; W.tick = tick; W.tone = api.tone;
    return W;
  }

  // 出发页轻量武器模型（不创建整张战斗世界）
  function standaloneWeaponModel(T, id) {
    var grp = new T.Group(), Lw = [], tmpGeos = [];
    function mk(g) { tmpGeos.push(g); return g; }
    var cyl = mk(new T.CylinderGeometry(1, 1, 1, 16)), sph = mk(new T.SphereGeometry(1, 16, 12)), sphLo = mk(new T.SphereGeometry(1, 10, 7)), tor = mk(new T.TorusGeometry(1, 0.28, 8, 20));
    function pt(g, color, x, y, z, sx, sy, sz, rx, ry, rz) {
      var m = new T.Matrix4().compose(new T.Vector3(x || 0, y || 0, z || 0), new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)), new T.Vector3(sx || 1, sy || sx || 1, sz || sx || 1));
      Lw.push({ g: g, c: new T.Color(color), m: m });
    }
    var i;
    if (id === 'staff') {
      for (i = 0; i < 6; i++) pt(cyl, i % 2 ? 0xffffff : 0xf0c3cf, 0, i * 0.18, 0, 0.05, 0.18, 0.05);
      var star = new T.Shape(); for (i = 0; i < 10; i++) { var ra = i % 2 ? 0.13 : 0.3, an = i / 10 * 6.283 + Math.PI / 2; if (i) star.lineTo(Math.cos(an) * ra, Math.sin(an) * ra); else star.moveTo(Math.cos(an) * ra, Math.sin(an) * ra); }
      var sg = mk(new T.ExtrudeGeometry(star, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 })); sg.center();
      pt(sg, 0xedd08a, 0, 1.22, 0, 1);
      pt(sphLo, 0xfff6dc, 0, 1.22, 0.07, 0.08);
    } else if (id === 'hammer') {
      pt(cyl, 0xb08a62, 0, 0.45, 0, 0.06, 0.95, 0.06);
      pt(cyl, 0xe3b582, 0, 0.98, 0, 0.36, 0.3, 0.36, 0, 0, Math.PI / 2);
      pt(cyl, 0xf6e6c8, 0.155, 0.98, 0, 0.33, 0.02, 0.33, 0, 0, Math.PI / 2);
      pt(cyl, 0xf6e6c8, -0.155, 0.98, 0, 0.33, 0.02, 0.33, 0, 0, Math.PI / 2);
      [[0.1, 0.12], [-0.12, 0.06], [0.02, -0.14], [0.17, -0.08]].forEach(function (d) { pt(sphLo, 0x7a5a40, 0.16, 0.98 + d[0], d[1], 0.04); pt(sphLo, 0x7a5a40, -0.16, 0.98 + d[1], d[0], 0.04); });
    } else {
      pt(cyl, 0xf6eee0, 0, 0.08, 0, 0.05, 0.22, 0.05);
      pt(tor, 0xeccbd3, 0, 0.2, 0, 0.1, 0.1, 0.25, Math.PI / 2);
      pt(sph, 0xa9d6c8, 0, 0.6, 0, 0.11, 0.42, 0.04);
      pt(sph, 0xe2f3ec, 0.03, 0.62, 0.02, 0.05, 0.32, 0.02);
    }
    var pos = [], nor = [], colr = [], idx = [], off = 0, nm = new T.Matrix3(), v = new T.Vector3();
    for (i = 0; i < Lw.length; i++) {
      var p = Lw[i], gg = p.g, P = gg.attributes.position, N = gg.attributes.normal;
      nm.getNormalMatrix(p.m);
      for (var vi = 0; vi < P.count; vi++) {
        v.fromBufferAttribute(P, vi).applyMatrix4(p.m); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, vi).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
        colr.push(p.c.r, p.c.g, p.c.b);
      }
      if (gg.index) { for (var ji = 0; ji < gg.index.count; ji++) idx.push(gg.index.getX(ji) + off); }
      else { for (var ki = 0; ki < P.count; ki++) idx.push(ki + off); }
      off += P.count;
    }
    for (i = 0; i < tmpGeos.length; i++) tmpGeos[i].dispose();
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(colr, 3));
    out.setIndex(idx); out.computeBoundingSphere();
    var ink = new T.MeshBasicMaterial({ color: INK, side: T.BackSide, fog: false });
    var u = { value: 0.022 };
    ink.onBeforeCompile = function (s) {
      s.uniforms.uOutlineW = u;
      s.vertexShader = 'uniform float uOutlineW;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = vec3(position) + normal * uOutlineW;');
    };
    ink.customProgramCacheKey = function () { return 'naiwa-exp-ink'; };
    var ramp = new T.DataTexture(new Uint8Array([178, 178, 178, 255, 216, 216, 216, 255, 255, 255, 255, 255]), 3, 1, T.RGBAFormat);
    ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.generateMipmaps = false; ramp.needsUpdate = true;
    var bodyMat = new T.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: ramp, emissive: id === 'staff' ? 0x403010 : 0x000000 });
    var mInk = new T.Mesh(out, ink); mInk.userData.ownMat = true;
    var mBody = new T.Mesh(out, bodyMat); mBody.userData.ownGeo = true; mBody.userData.ownMat = true; mBody.userData.ownTex = ramp;
    grp.add(mInk); grp.add(mBody);
    return grp;
  }

  window.NaiwaExpWorld = { version: '0.2.0', build: build, weaponModel: standaloneWeaponModel };
})();
