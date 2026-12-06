/* 奶蛙小窝 · 宠物占位模型 NaiwaPetModels 1.0（0.10.138）
 *
 * 在用户的正式宠物模型到来之前，用和家具同一套手绘画法（圆润造型 + 深棕描边 + 粉彩色）程序化搭出六种宠物、
 * 食盆、玩具和蛋窝。为了手机性能，每只宠物的零件按“能不能动”合并成几块网格：
 *   身体（不动）、头（会转头/低头吃饭）、眼睛（会眨）、尾巴或翅膀/小芽（会摆），每块再配一层描边。
 * 一只宠物约 7 次绘制。
 *
 * 换成正式模型：在 pets.config.js 的品种里加 model: 'assets/pets/models/<id>.glb.bin'，pets.js 会改用 GLB
 *（约 1 个单位高、面朝 +Z、脚底在原点；动作片段可命名 Idle / Walk / Eat / Happy / Sleep），这里的占位模型就不再使用。
 */
(function () {
  'use strict';
  if (window.NaiwaPetModels) return;
  var INK = 0x3d2b1f;

  // 占位模型的颜色（正式模型加载前、或加载失败时用）。0.10.142 起奶猫、奶鸡和新来的四只都是用户模型里的奶黄色。
  // 0.10.143：奶豆删掉；奶蛋改成奶蛙的配色（奶黄蛋壳、奶油色肚斑、橄榄棕小脚、绿圈眼睛）。
  // 异色 / 炫彩 / 彩虹不再单独配色，统一由 pets-colors.js 在着色器里换（和头像同一个公式）。
  var PAL = {
    cat: { body: 0xf6d86a, inner: 0xffbac8, accent: 0xfff2c4 },
    dog: { body: 0xfff0db, inner: 0xdeac76, accent: 0xffffff },
    chick: { body: 0xf8dc6c, inner: 0xff5a4e, accent: 0xffa046 },
    egg: { body: 0xfbe8a6, inner: 0xffefc0, accent: 0xfff6dc },   // 和用户的奶蛋模型（naidan.glb）本色一致的浅奶黄
    mouse: { body: 0xf0eae4, inner: 0xffbac8, accent: 0xff8296 },
    fish: { body: 0xf4d564, inner: 0xfff0c0, accent: 0xe8c04c },
    bottle: { body: 0xf4d564, inner: 0xfff0cc, accent: 0xe0b84a },
    tea: { body: 0xf4d564, inner: 0x7a5236, accent: 0x6a5a48 },
    poop: { body: 0xe8c24e, inner: 0xd6a83c, accent: 0xffffff }
  };
  var DARK = 0x342822;
  var PINK = 0xffa8ba, WHITE = 0xffffff, ORANGE = 0xffa046;
  var OLIVE = 0x9a7b45, EYE_GREEN = 0x8cc63f, CRACK = 0x8a6b3a;
  // 旧的 opt.shiny（跑酷等旧调用）按配置里的 legacy 表换成新的颜色 id
  function colorOf(id, opt) {
    if (!opt) return 'base';
    if (opt.color) return opt.color;
    if (opt.shiny) { var L = ((window.NAIWA_PETS_CONFIG || {}).colors || {}).legacy || {}; return L[id] ? 's-' + L[id] : 'base'; }
    return 'base';
  }
  // 给一只宠物换颜色：只换身体这类顶点色材质（描边是 BackSide、影子没有顶点色，都不动）；炫彩、彩虹的网格每次画之前更新流动时间
  function tint(K, root, id, color) {
    var NC = window.NaiwaPetColors;
    if (!NC || !color || !NC.get(color)) return;
    // 原色：配置了 base 的品种也要换成奶蛙色（奶蛋保持本色）
    if (color === 'base' && !(NC.hasBaseTone && NC.hasBaseTone(id))) return;
    var anim = NC.rank(color) >= 2, cache = K.tints || (K.tints = {});
    root.traverse(function (o) {
      if (!o.isMesh || !o.material || !o.material.vertexColors || o.material.side === K.T.BackSide) return;
      var key = id + '|' + color + '|' + o.material.uuid;
      o.material = cache[key] || (cache[key] = NC.material(o.material, id, color));
      if (anim) NC.animate(o);
    });
  }

  function Kit(kit) {
    var T = kit.T;
    var LIGHT = new T.Vector3(-0.35, 0.8, 0.5).normalize();
    var matCache = {};
    function basic() { return matCache.b || (matCache.b = new T.MeshBasicMaterial({ vertexColors: true })); }
    function ink() { return matCache.i || (matCache.i = new T.MeshBasicMaterial({ color: INK, side: T.BackSide })); }

    // 把若干零件烘成一块网格：顶点颜色 = 零件颜色 × 按变换后法线算的明暗
    function bake(parts) {
      var pos = [], nor = [], col = [], idx = [], base = 0;
      var m = new T.Matrix4(), nm = new T.Matrix3(), v = new T.Vector3(), n = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color();
      parts.forEach(function (p) {
        e.set(p.rot ? p.rot[0] : 0, p.rot ? p.rot[1] : 0, p.rot ? p.rot[2] : 0);
        q.setFromEuler(e);
        m.compose(v.set(p.pos[0], p.pos[1], p.pos[2]), q, n.set(1, 1, 1));
        nm.getNormalMatrix(m);
        c.setHex(p.color);
        var g = p.geo, P = g.attributes.position, N = g.attributes.normal, I = g.index;
        for (var i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(m);
          n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
          pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z);
          var k = p.flat ? 1 : 0.76 + 0.24 * Math.max(0, n.dot(LIGHT));
          col.push(c.r * k, c.g * k, c.b * k);
        }
        if (I) for (var j = 0; j < I.count; j++) idx.push(I.getX(j) + base);
        else for (var j2 = 0; j2 < P.count; j2++) idx.push(j2 + base);
        base += P.count;
      });
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      return geo;
    }
    function inflate(geo, t) {
      var g = new T.BufferGeometry(), P = geo.attributes.position, N = geo.attributes.normal, acc = {}, keys = new Array(P.count), out = new Float32Array(P.count * 3);
      for (var i = 0; i < P.count; i++) {
        var k = Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000);
        keys[i] = k;
        var a = acc[k] || (acc[k] = [0, 0, 0]);
        a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i);
      }
      for (var j = 0; j < P.count; j++) {
        var s = acc[keys[j]], L = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]) || 1;
        out[j * 3] = P.getX(j) + s[0] / L * t; out[j * 3 + 1] = P.getY(j) + s[1] / L * t; out[j * 3 + 2] = P.getZ(j) + s[2] / L * t;
      }
      g.setAttribute('position', new T.BufferAttribute(out, 3));
      g.setIndex(geo.index.clone());
      g.computeBoundingSphere();
      return g;
    }
    // 一块（可选描边）：返回 Group，里面是网格 + 描边
    function block(parts, outline) {
      var g = new T.Group();
      if (!parts.length) return g;
      var geo = bake(parts);
      var mesh = new T.Mesh(geo, basic());
      g.add(mesh);
      g.userData.geos = [geo];
      if (outline !== 0) { var hg = inflate(geo, outline || 0.022); g.add(new T.Mesh(hg, ink())); g.userData.geos.push(hg); }
      return g;
    }
    var P = function (geo, color, pos, rot, flat) { return { geo: geo, color: color, pos: pos, rot: rot, flat: flat }; };
    return { T: T, kit: kit, bake: bake, inflate: inflate, block: block, P: P, ink: ink, ball: kit.ball, cyl: kit.cyl, rbox: kit.rbox, dome: kit.dome, torus: kit.torus };
  }

  // ------------------------------------------------------------ 用户的正式模型（GLB，0.10.139 起：奶狗、奶鼠；0.10.142 起其余六只）
  // 模型已在 art/optimize_pet_models.py 里减面、缩到 1 个单位高、脚底在原点、面朝 +Z。
  // 这里只做：烘一层柔和明暗（和手绘家具同一套光向）、加深棕描边；换颜色交给 tint()。没有分开的头和尾巴，动作靠整体摆动。
  var GLB = {};
  // 正式模型的描边外壳：表面有细小起伏（Tripo 高模减面后留下的），直接沿顶点法线往外撑，外壳会在凹处自己交叠、翻面，
  // 从正面露出一道道深棕细纹。这里先把法线在网格上平滑几遍（UV 接缝处的重复顶点按位置合并），再往外撑。
  function inflateSmooth(T, geo, t, iters) {
    var P = geo.attributes.position, I = geo.index.array, n = P.count, keys = {}, id = new Int32Array(n), m = 0, i, j, f;
    for (i = 0; i < n; i++) {
      var k = Math.round(P.getX(i) * 2000) + ',' + Math.round(P.getY(i) * 2000) + ',' + Math.round(P.getZ(i) * 2000);
      if (keys[k] === undefined) keys[k] = m++;
      id[i] = keys[k];
    }
    var nrm = new Float32Array(m * 3), nb = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    for (i = 0; i < m; i++) nb.push([]);
    for (f = 0; f < I.length; f += 3) {
      a.fromBufferAttribute(P, I[f]); b.fromBufferAttribute(P, I[f + 1]); c.fromBufferAttribute(P, I[f + 2]);
      b.sub(a); c.sub(a); b.cross(c);                       // 面积加权的面法线
      var v0 = id[I[f]], v1 = id[I[f + 1]], v2 = id[I[f + 2]];
      [v0, v1, v2].forEach(function (v) { nrm[v * 3] += b.x; nrm[v * 3 + 1] += b.y; nrm[v * 3 + 2] += b.z; });
      nb[v0].push(v1, v2); nb[v1].push(v0, v2); nb[v2].push(v0, v1);
    }
    function unit(arr) { for (var q = 0; q < m; q++) { var x = arr[q * 3], y = arr[q * 3 + 1], z = arr[q * 3 + 2], L = Math.sqrt(x * x + y * y + z * z) || 1; arr[q * 3] = x / L; arr[q * 3 + 1] = y / L; arr[q * 3 + 2] = z / L; } }
    unit(nrm);
    for (var it = 0; it < iters; it++) {
      var nn = new Float32Array(m * 3);
      for (i = 0; i < m; i++) {
        var sx = nrm[i * 3] * 2, sy = nrm[i * 3 + 1] * 2, sz = nrm[i * 3 + 2] * 2, L2 = nb[i];
        for (j = 0; j < L2.length; j++) { sx += nrm[L2[j] * 3]; sy += nrm[L2[j] * 3 + 1]; sz += nrm[L2[j] * 3 + 2]; }
        nn[i * 3] = sx; nn[i * 3 + 1] = sy; nn[i * 3 + 2] = sz;
      }
      unit(nn); nrm = nn;
    }
    var out = new Float32Array(n * 3);
    for (i = 0; i < n; i++) { var o = id[i] * 3; out[i * 3] = P.getX(i) + nrm[o] * t; out[i * 3 + 1] = P.getY(i) + nrm[o + 1] * t; out[i * 3 + 2] = P.getZ(i) + nrm[o + 2] * t; }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(out, 3));
    g.setIndex(geo.index.clone());
    g.computeBoundingSphere();
    return g;
  }
  // 几块网格拼成一块（位置、法线、顶点色、UV；缺的属性补默认值）
  function mergeGeos(T, list) {
    var names = ['position', 'normal', 'color', 'uv'], size = { position: 3, normal: 3, color: 3, uv: 2 };
    var has = {}, total = 0, idxTotal = 0;
    names.forEach(function (n) { has[n] = list.some(function (g) { return g.attributes[n]; }); });
    list.forEach(function (g) { total += g.attributes.position.count; idxTotal += g.index ? g.index.count : g.attributes.position.count; });
    var out = {}, idx = total > 65535 ? new Uint32Array(idxTotal) : new Uint16Array(idxTotal), base = 0, ip = 0;
    names.forEach(function (n) { if (has[n]) out[n] = new Float32Array(total * size[n]); });
    list.forEach(function (g) {
      var cnt = g.attributes.position.count;
      names.forEach(function (n) {
        if (!has[n]) return;
        var A = g.attributes[n], s = size[n], arr = out[n];
        for (var i = 0; i < cnt; i++) for (var c = 0; c < s; c++) arr[(base + i) * s + c] = A ? A.getComponent(i, c) : n === 'color' ? 1 : 0;
      });
      if (g.index) for (var j = 0; j < g.index.count; j++) idx[ip++] = g.index.getX(j) + base;
      else for (var j2 = 0; j2 < cnt; j2++) idx[ip++] = j2 + base;
      base += cnt;
    });
    var geo = new T.BufferGeometry();
    names.forEach(function (n) { if (has[n]) geo.setAttribute(n, new T.BufferAttribute(out[n], size[n])); });
    geo.setIndex(new T.BufferAttribute(idx, 1));
    return geo;
  }
  function useGlb(K, id, gltf, spec) {
    var T = K.T, meshes = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(function (o) { if (o.isMesh) meshes.push(o); });
    if (!meshes.length) throw new Error('no mesh in ' + id);
    var src = meshes[0];
    // 0.10.143：奶蛋的模型分两块（蛋身 + 脸上的腮红、眼睛、肚斑），合成一块画；描边只给第一块（蛋身）
    var parts = meshes.map(function (m) { var g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); if (!g.attributes.normal) g.computeVertexNormals(); return g; });
    var geo = parts.length > 1 ? mergeGeos(T, parts) : parts[0];
    var outlineSrc = parts[0];
    var LIGHT = new T.Vector3(-0.35, 0.8, 0.5).normalize(), N = geo.attributes.normal, C = geo.attributes.color;
    var col = new Float32Array(N.count * 3), n = new T.Vector3();
    for (var i = 0; i < N.count; i++) {
      n.fromBufferAttribute(N, i);
      var k = 0.8 + 0.28 * Math.max(0, n.dot(LIGHT)) - 0.08 * Math.max(0, -n.y);
      col[i * 3] = (C ? C.getX(i) : 1) * k; col[i * 3 + 1] = (C ? C.getY(i) : 1) * k; col[i * 3 + 2] = (C ? C.getZ(i) : 1) * k;
    }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    var map = src.material && src.material.map || null;
    if (map) { map.colorSpace = T.SRGBColorSpace; map.anisotropy = 1; }
    // 双面：减面时删掉了折过去的细长三角，留下的小缝从里面看也是同样的颜色，不会露出背后的深棕描边
    var base = new T.MeshBasicMaterial({ map: map, vertexColors: true, side: T.DoubleSide });
    var outline = inflateSmooth(T, outlineSrc, (spec.outline || 0.02) / (spec.height || 1), 6);
    GLB[id] = { geo: geo, outline: outline, base: base, mats: {}, spec: spec };
    return GLB[id];
  }
  function glbPet(K, id, opt) {
    var T = K.T, g = GLB[id], spec = g.spec;
    var root = new T.Group(), pivot = new T.Group(); root.add(pivot);
    var body = new T.Group(); body.scale.setScalar(spec.height || 0.85); pivot.add(body);
    body.add(new T.Mesh(g.geo, g.base));
    body.add(new T.Mesh(g.outline, K.ink ? K.ink() : new T.MeshBasicMaterial({ color: INK, side: T.BackSide })));
    tint(K, root, id, colorOf(id, opt));
    var sh = K.kit.shadow(root, 0.9, 0.75, [0, 0.008, 0], 0.28);
    sh.renderOrder = 1;
    return { root: root, pivot: pivot, head: null, eyes: null, tail: null, wings: null, height: (spec.height || 0.85) * 1.1, glb: true };
  }

  // ------------------------------------------------------------ 六种宠物
  // 返回 { root, pivot, head, eyes, tail, extra, height }
  function pet(K, id, opt) {
    // 奶蛋的正式模型是蛋形态；“破壳”形态还是用下面的手绘造型（同样是奶蛙配色）
    if (GLB[id] && !(id === 'egg' && opt && opt.form === 'hatched')) return glbPet(K, id, opt);
    var T = K.T, pal = PAL[id] || PAL.cat, P = K.P;
    var root = new T.Group(), pivot = new T.Group(); root.add(pivot);
    var body = [], head = [], eyes = [], tail = [], extra = [];
    var headAt = [0, 0.6, 0.3], tailAt = [0, 0.42, -0.38], extraAt = null, height = 1.0;
    function eyePair(x, y, z, r, ring) {
      r = r || 0.048;
      [-1, 1].forEach(function (k) {
        // 奶蛙那样的绿圈眼睛：黑眼珠后面垫一圈绿色
        if (ring) eyes.push(P(K.ball(r * 1.5, r * 1.65, r * 0.45), ring, [k * x, y, z - r * 0.2], null, true));
        eyes.push(P(K.ball(r * 0.95, r * 1.15, r * 0.7), DARK, [k * x, y, z], null, true));
        eyes.push(P(K.ball(r * 0.36, r * 0.36, r * 0.2), WHITE, [k * x + r * 0.32, y + r * 0.42, z + r * 0.55], null, true));
      });
    }
    function blush(x, y, z, w) {
      [-1, 1].forEach(function (k) { head.push(P(K.ball(w || 0.06, (w || 0.06) * 0.55, 0.02), PINK, [k * x, y, z], [0, k * 0.5, 0], true)); });
    }
    function paws(xs, zs, y, color, r) {
      xs.forEach(function (x) { zs.forEach(function (z) { body.push(P(K.ball(r || 0.09, (r || 0.09) * 0.75, (r || 0.09) * 1.1), color, [x, y || 0.07, z])); }); });
    }
    if (id === 'cat') {
      body.push(P(K.ball(0.36, 0.27, 0.44), pal.body, [0, 0.33, 0]));
      paws([-0.18, 0.18], [0.27, -0.24], 0.07, pal.body);
      head.push(P(K.ball(0.3, 0.27, 0.27), pal.body, [0, 0.1, 0]));
      [-1, 1].forEach(function (k) {
        head.push(P(K.cyl(0.004, 0.11, 0.2, 12), pal.body, [k * 0.17, 0.34, 0], [0, 0, -k * 0.35]));
        head.push(P(K.cyl(0.003, 0.065, 0.12, 12), pal.inner, [k * 0.165, 0.32, 0.055], [0, 0, -k * 0.35], true));
        head.push(P(K.rbox(0.16, 0.008, 0.008, 0.003), 0x8a7a70, [k * 0.25, 0.04, 0.2], [0, 0, k * 0.12], true));
        head.push(P(K.rbox(0.16, 0.008, 0.008, 0.003), 0x8a7a70, [k * 0.25, 0.0, 0.2], [0, 0, -k * 0.08], true));
      });
      head.push(P(K.ball(0.1, 0.065, 0.06), pal.accent, [0, 0.03, 0.235]));
      head.push(P(K.ball(0.032, 0.022, 0.02), 0xff8ca0, [0, 0.075, 0.275], null, true));
      blush(0.17, 0.02, 0.2);
      eyePair(0.1, 0.13, 0.245);
      tail.push(P(K.ball(0.07, 0.07, 0.07), pal.body, [0, 0.08, -0.05]));
      tail.push(P(K.ball(0.065, 0.065, 0.065), pal.body, [0, 0.19, -0.1]));
      tail.push(P(K.ball(0.06, 0.06, 0.06), pal.body, [0, 0.3, -0.07]));
      headAt = [0, 0.62, 0.3]; tailAt = [0, 0.4, -0.38]; height = 1.15;
    } else if (id === 'dog') {
      body.push(P(K.ball(0.36, 0.28, 0.45), pal.body, [0, 0.34, 0]));
      paws([-0.18, 0.18], [0.28, -0.25], 0.07, pal.body);
      head.push(P(K.ball(0.29, 0.26, 0.26), pal.body, [0, 0.08, 0]));
      head.push(P(K.ball(0.13, 0.09, 0.11), pal.accent, [0, 0.0, 0.21]));
      head.push(P(K.ball(0.05, 0.04, 0.03), DARK, [0, 0.045, 0.32], null, true));
      head.push(P(K.ball(0.04, 0.025, 0.05), 0xff8ca0, [0, -0.06, 0.27], null, true));
      [-1, 1].forEach(function (k) { head.push(P(K.ball(0.085, 0.16, 0.05), pal.inner, [k * 0.27, 0.02, 0.0], [0, 0, k * 0.25])); });
      head.push(P(K.ball(0.07, 0.06, 0.03), pal.inner, [-0.1, 0.15, 0.2], null, true));
      blush(0.18, -0.02, 0.19);
      eyePair(0.1, 0.12, 0.23);
      tail.push(P(K.ball(0.055, 0.15, 0.055), pal.body, [0, 0.1, -0.02], [-0.5, 0, 0]));
      headAt = [0, 0.64, 0.3]; tailAt = [0, 0.46, -0.4]; height = 1.1;
    } else if (id === 'chick') {
      body.push(P(K.ball(0.4, 0.38, 0.38), pal.body, [0, 0.4, 0]));
      [-1, 1].forEach(function (k) { body.push(P(K.ball(0.05, 0.03, 0.08), ORANGE, [k * 0.12, 0.03, 0.14])); });
      head.push(P(K.cyl(0.004, 0.065, 0.12, 12), ORANGE, [0, 0.0, 0.4], [Math.PI / 2, 0, 0]));
      [[-0.07, 0.32, 0.02], [0, 0.36, 0.0], [0.07, 0.32, 0.02]].forEach(function (c) { head.push(P(K.ball(0.055, 0.055, 0.05), pal.inner, c)); });
      blush(0.2, -0.02, 0.32, 0.07);
      eyePair(0.12, 0.07, 0.33);
      [-1, 1].forEach(function (k) { extra.push(P(K.ball(0.07, 0.17, 0.13), pal.body, [k * 0.39, 0, 0], [0, 0, k * 0.25])); });
      headAt = [0, 0.55, 0.0]; tailAt = null; extraAt = [0, 0.42, 0.0]; height = 0.9;
    } else if (id === 'egg') {
      // 奶蛋（0.10.143 奶蛙配色）：奶黄蛋壳 + 一圈橄榄棕裂纹，肚子上一块奶油色圆斑，绿圈眼睛，底下一对橄榄棕小脚
      var hatched = opt && opt.form === 'hatched';
      if (!hatched) {
        body.push(P(K.ball(0.32, 0.42, 0.32), pal.body, [0, 0.42, 0]));
        body.push(P(K.torus(0.315, 0.012), CRACK, [0, 0.54, 0], [Math.PI / 2, 0, 0], true));
        body.push(P(K.ball(0.17, 0.14, 0.06), pal.accent, [0, 0.22, 0.255], [-0.5, 0, 0], true));
        [-1, 1].forEach(function (k) { body.push(P(K.ball(0.075, 0.04, 0.085), OLIVE, [k * 0.12, 0.03, 0.13])); });
        blush(0.17, -0.07, 0.26);
        eyePair(0.1, 0.0, 0.29, 0.045, EYE_GREEN);
        headAt = [0, 0.4, 0.0];
      } else {
        body.push(P(K.dome(0.31, 0.9), pal.body, [0, 0.27, 0], [Math.PI, 0, 0]));
        body.push(P(K.torus(0.305, 0.012), CRACK, [0, 0.27, 0], [Math.PI / 2, 0, 0], true));
        body.push(P(K.ball(0.25, 0.27, 0.25), pal.inner, [0, 0.42, 0]));
        body.push(P(K.ball(0.13, 0.11, 0.05), pal.accent, [0, 0.37, 0.215], [-0.3, 0, 0], true));
        head.push(P(K.dome(0.3, 0.75), pal.body, [0, 0.22, -0.02], [-0.25, 0, 0.15]));
        blush(0.15, -0.02, 0.22);
        eyePair(0.09, 0.05, 0.23, 0.045, EYE_GREEN);
        headAt = [0, 0.46, 0.0];
      }
      tailAt = null; height = 0.95;
    } else if (id === 'mouse') {
      body.push(P(K.ball(0.3, 0.25, 0.36), pal.body, [0, 0.28, 0]));
      paws([-0.15, 0.15], [0.22, -0.2], 0.06, pal.body, 0.075);
      head.push(P(K.ball(0.22, 0.2, 0.22), pal.body, [0, 0.0, 0]));
      head.push(P(K.ball(0.09, 0.07, 0.1), pal.body, [0, -0.04, 0.19]));
      head.push(P(K.ball(0.035, 0.03, 0.03), pal.accent, [0, -0.02, 0.29], null, true));
      [-1, 1].forEach(function (k) {
        head.push(P(K.ball(0.14, 0.14, 0.04), pal.body, [k * 0.18, 0.2, -0.03], [0, -k * 0.3, 0]));
        head.push(P(K.ball(0.09, 0.09, 0.02), pal.inner, [k * 0.18, 0.2, 0.0], [0, -k * 0.3, 0], true));
      });
      blush(0.13, -0.06, 0.17, 0.045);
      eyePair(0.08, 0.04, 0.19, 0.04);
      tail.push(P(K.torus(0.2, 0.018, Math.PI * 1.2), 0xf0aab4, [0, 0.0, -0.18], [0, Math.PI / 2, 0.4]));
      headAt = [0, 0.5, 0.26]; tailAt = [0, 0.22, -0.34]; height = 0.85;
    } else if (id === 'fish') {
      // 奶鱼：往后靠着坐的胖鱼，肚皮朝前，两边小鳍，尾巴贴地
      body.push(P(K.ball(0.26, 0.36, 0.24), pal.body, [0, 0.44, -0.02], [-0.3, 0, 0]));
      body.push(P(K.ball(0.18, 0.25, 0.08), pal.inner, [0, 0.42, 0.17], [-0.3, 0, 0], true));
      [-1, 1].forEach(function (k) { body.push(P(K.ball(0.12, 0.04, 0.07), pal.accent, [k * 0.27, 0.42, 0.06], [0, 0, k * 0.5])); });
      head.push(P(K.ball(0.04, 0.025, 0.03), 0xe8a040, [0, -0.05, 0.19]));
      blush(0.12, -0.08, 0.15, 0.04);
      eyePair(0.08, 0.02, 0.17, 0.04);
      [-1, 1].forEach(function (k) { tail.push(P(K.ball(0.13, 0.04, 0.09), pal.accent, [k * 0.09, 0, -0.04], [0, k * 0.6, 0])); });
      headAt = [0, 0.66, 0.05]; tailAt = [0, 0.06, -0.12]; height = 0.95;
    } else if (id === 'bottle') {
      // 奶瓶：梨形的胖宝宝，肚子上一块奶油色
      body.push(P(K.ball(0.32, 0.3, 0.3), pal.body, [0, 0.3, 0]));
      body.push(P(K.ball(0.23, 0.25, 0.22), pal.body, [0, 0.58, 0]));
      body.push(P(K.ball(0.2, 0.18, 0.08), pal.inner, [0, 0.3, 0.25], null, true));
      [-1, 1].forEach(function (k) { body.push(P(K.ball(0.07, 0.04, 0.09), pal.accent, [k * 0.12, 0.03, 0.12])); });
      head.push(P(K.ball(0.035, 0.025, 0.03), 0xe8a040, [0, -0.03, 0.21]));
      eyePair(0.1, 0.02, 0.19, 0.04);
      tail.push(P(K.ball(0.05, 0.07, 0.05), pal.accent, [0, 0, 0]));
      headAt = [0, 0.64, 0.0]; tailAt = [0, 0.84, 0.0]; height = 0.95;
    } else if (id === 'tea') {
      // 奶茶：带把手的杯子，杯口是茶，下面两只小脚，正面一张笑脸
      body.push(P(K.cyl(0.28, 0.24, 0.5, 24), pal.body, [0, 0.38, 0]));
      body.push(P(K.torus(0.27, 0.03), pal.body, [0, 0.63, 0], [Math.PI / 2, 0, 0]));
      body.push(P(K.cyl(0.25, 0.25, 0.02, 24), pal.inner, [0, 0.62, 0], null, true));
      body.push(P(K.torus(0.12, 0.035, Math.PI), pal.body, [0.27, 0.42, 0], [0, 0, -Math.PI / 2]));
      [-1, 1].forEach(function (k) {
        body.push(P(K.cyl(0.05, 0.05, 0.1, 10), pal.body, [k * 0.1, 0.1, 0.02]));
        body.push(P(K.ball(0.07, 0.04, 0.09), pal.accent, [k * 0.1, 0.04, 0.05]));
        body.push(P(K.ball(0.06, 0.05, 0.05), pal.body, [k * 0.25, 0.3, 0.14]));
      });
      head.push(P(K.ball(0.07, 0.045, 0.03), 0x7a3a2e, [0, -0.1, 0.03], null, true));
      blush(0.15, -0.06, 0.0, 0.045);
      eyePair(0.09, 0.02, 0.02, 0.035);
      headAt = [0, 0.48, 0.24]; tailAt = null; height = 0.85;
    } else if (id === 'poop') {
      // 奶屎：三层软软的圈圈，顶上一个小尖，眼睛长在最上面一层
      body.push(P(K.ball(0.36, 0.13, 0.36), pal.body, [0, 0.12, 0]));
      body.push(P(K.ball(0.28, 0.12, 0.28), pal.body, [0, 0.3, 0]));
      body.push(P(K.ball(0.19, 0.11, 0.19), pal.body, [0, 0.46, 0]));
      [0.2, 0.38].forEach(function (y, i) { body.push(P(K.torus(0.3 - i * 0.08, 0.008), pal.inner, [0, y, 0], [Math.PI / 2, 0, 0], true)); });
      tail.push(P(K.cyl(0.01, 0.1, 0.16, 12), pal.body, [0, 0.06, 0], [0, 0, 0.3]));
      blush(0.11, -0.04, 0.0, 0.035);
      eyePair(0.07, 0.0, 0.0, 0.035);
      headAt = [0, 0.48, 0.17]; tailAt = [0, 0.56, 0]; height = 0.72;
    }
    pivot.add(K.block(body));
    var headG = new T.Group(); headG.position.set(headAt[0], headAt[1], headAt[2]); pivot.add(headG);
    headG.add(K.block(head));
    var eyesG = K.block(eyes, 0); headG.add(eyesG);
    var tailG = null;
    if (tailAt) { tailG = new T.Group(); tailG.position.set(tailAt[0], tailAt[1], tailAt[2]); tailG.add(K.block(tail, 0.018)); pivot.add(tailG); }
    var extraG = null;
    if (extraAt && extra.length) {
      extraG = new T.Group(); extraG.position.set(extraAt[0], extraAt[1], extraAt[2]);
      // 两只翅膀分开挂，扇动时各自转
      extra.forEach(function (p, i) {
        var w = new T.Group(); w.position.set(p.pos[0], p.pos[1], p.pos[2]);
        w.add(K.block([K.P(p.geo, p.color, [0, 0, 0], p.rot)], 0.018));
        w.userData.side = i ? 1 : -1;
        extraG.add(w);
      });
      pivot.add(extraG);
    }
    tint(K, root, id, colorOf(id, opt));
    var sh = K.kit.shadow(root, 0.9, 0.75, [0, 0.008, 0], 0.28);
    sh.renderOrder = 1;
    return { root: root, pivot: pivot, head: headG, eyes: eyesG, tail: tailG, wings: extraG, height: height };
  }

  // ------------------------------------------------------------ 食盆、玩具、蛋窝
  var BOWL = { cat: 0xffa8ba, dog: 0x8cc8f0, chick: 0xffd768, egg: 0x9fd07a, mouse: 0xffb48c, fish: 0x86dce6, bottle: 0xb4c8ff, tea: 0xe2bc90, poop: 0xb6e09a };
  var FOOD = { fish: 0xffbe78, biscuitbone: 0xecc48c, grain: 0xffe282, warmmilk: 0xfffcf4, cheese: 0xffd65a, shrimp: 0xff9a7c, formula: 0xfffaf0, pearl: 0x5a3a2a, yam: 0xe88a4c };
  function bowl(K, species, food) {
    var T = K.T, P = K.P, g = new T.Group();
    g.add(K.block([P(K.cyl(0.3, 0.23, 0.14, 24), BOWL[species] || 0xffa8ba, [0, 0.07, 0]), P(K.torus(0.29, 0.03), 0xfff6ea, [0, 0.14, 0], [Math.PI / 2, 0, 0])]));
    var fill = new T.Group(); fill.position.y = 0.12; g.add(fill);
    var liquid = food === 'warmmilk' || food === 'formula';
    fill.add(K.block([liquid ? P(K.cyl(0.25, 0.25, 0.04, 24), FOOD[food] || 0xffbe78, [0, 0, 0], null, true) : P(K.dome(0.24, 0.45), FOOD[food] || 0xffbe78, [0, 0, 0])], 0));
    K.kit.shadow(g, 0.8, 0.8, [0, 0.008, 0], 0.22);
    return { root: g, fill: fill };
  }
  function toy(K, id) {
    var T = K.T, P = K.P, parts = [];
    if (id === 'yarn') { parts.push(P(K.ball(0.16, 0.16, 0.16), 0xff96b4, [0, 0.16, 0])); parts.push(P(K.torus(0.15, 0.012), 0xdc648c, [0, 0.16, 0], [0.6, 0, 0.3], true)); parts.push(P(K.torus(0.15, 0.012), 0xdc648c, [0, 0.16, 0], [-0.4, 0.8, 0], true)); }
    else if (id === 'ball') { parts.push(P(K.ball(0.17, 0.17, 0.17), 0xfffaf0, [0, 0.17, 0])); parts.push(P(K.torus(0.17, 0.035), 0xff828c, [0, 0.17, 0], [0, 0, 0])); parts.push(P(K.torus(0.17, 0.035), 0x78c8f0, [0, 0.17, 0], [0, Math.PI / 2, 0])); }
    else if (id === 'wand') { parts.push(P(K.cyl(0.015, 0.015, 0.6, 8), 0xc48954, [0, 0.03, 0], [Math.PI / 2 - 0.15, 0, 0])); parts.push(P(K.ball(0.08, 0.04, 0.12), 0xffd65c, [0, 0.08, 0.32])); parts.push(P(K.ball(0.07, 0.035, 0.1), 0xff96b4, [0.05, 0.08, 0.36])); }
    else if (id === 'bone') { parts.push(P(K.rbox(0.32, 0.08, 0.1, 0.04), 0x8cc8f0, [0, 0.06, 0])); [-1, 1].forEach(function (k) { parts.push(P(K.ball(0.06, 0.06, 0.06), 0x8cc8f0, [k * 0.17, 0.06, 0.04])); parts.push(P(K.ball(0.06, 0.06, 0.06), 0x8cc8f0, [k * 0.17, 0.06, -0.04])); }); }
    else if (id === 'cushion') { parts.push(P(K.ball(0.36, 0.09, 0.3), 0xffbe96, [0, 0.09, 0])); parts.push(P(K.ball(0.26, 0.05, 0.2), 0xffdcbe, [0, 0.15, 0], null, true)); }
    else { parts.push(P(K.cyl(0.015, 0.015, 0.5, 8), 0xc48954, [0, 0.25, 0])); [0xff828c, 0xffd25a, 0x78c8f0, 0x82d696].forEach(function (c, i) { parts.push(P(K.ball(0.1, 0.03, 0.06), c, [Math.cos(i * Math.PI / 2) * 0.08, 0.5 + Math.sin(i * Math.PI / 2) * 0.08, 0.02], [0, 0, i * Math.PI / 2 + 0.6])); }); }
    var g = new T.Group(); g.add(K.block(parts, 0.016));
    K.kit.shadow(g, 0.55, 0.45, [0, 0.008, 0], 0.2);
    return g;
  }
  function nest(K, count) {
    var T = K.T, P = K.P, parts = [P(K.torus(0.26, 0.07), 0xc99a64, [0, 0.07, 0], [Math.PI / 2, 0, 0])];
    var eggs = [];
    for (var i = 0; i < Math.min(6, count); i++) {
      var a = i * 2.4;
      eggs.push(P(K.ball(0.08, 0.1, 0.08), 0xfffaec, [Math.cos(a) * (i ? 0.12 : 0), 0.12 + (i > 3 ? 0.06 : 0), Math.sin(a) * (i ? 0.1 : 0)]));
    }
    var g = new T.Group(); g.add(K.block(parts.concat(eggs), 0.016));
    K.kit.shadow(g, 0.7, 0.6, [0, 0.008, 0], 0.2);
    return g;
  }

  window.NaiwaPetModels = {
    version: '1.3.0',
    kit: Kit,
    pet: pet, bowl: bowl, toy: toy, nest: nest,
    useGlb: useGlb, hasGlb: function (id) { return !!GLB[id]; },
    // 只释放 bake 出来的几何体；影子用的是房间工具箱里共享的平面，不能释放
    dispose: function (obj) {
      obj.traverse(function (o) { (o.userData.geos || []).forEach(function (g) { g.dispose(); }); });
      obj.traverse(function (o) { if (o.isMesh && o.material && o.material.map === undefined && o.material.userData.own) o.material.dispose(); });
    }
  };
})();
