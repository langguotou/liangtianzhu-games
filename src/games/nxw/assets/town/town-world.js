/* 奶蛙小窝 · 小院场景 NaiwaTownWorld 1.0（0.10.165）
 *
 * 用户要“从暖阳小窝推门走出去的童话后院”，去掉“空旷的梦境感和塑料白模感”，复杂、要质感的东西用 JS 做。所以这一版小院不再整片烘焙：
 *   · 地面：一整块会起伏的地（后山慢慢抬高），颜色来自一张现画的画布（草地深浅、踩出来的土路、小广场石板、池塘沙岸、花坛的土、铁轨碎石、
 *     建筑脚下的接触阴影），着色器再叠一层细碎的草地颗粒、慢慢飘过的云影和树下晃动的光斑；
 *   · 小路是一块块圆润的石板汀步；木栅栏、矮石墙、花灌木、草簇、三叶草、小野花、树、后山的小松树，全部用实例化（InstancedMesh）一次画一大片，
 *     草和花随风轻轻摆；
 *   · 房子、车站、火车、风车、山洞这些造型复杂的零件来自 town.glb（Blender 导出，不烘光，颜色在顶点上），这里按 town-layout.js 摆好；
 *   · 光和影子都是实时的（town.js 里的太阳、天光、阴影），所以昼夜、下午四点的暖金斜阳、夜里窗户透出的暖光都能随时间变。
 * 只管“搭”和每帧的风；会动的小东西（火车、水、鸭子、烟、花瓣……）在 town.js。
 */
(function () {
  'use strict';
  if (window.NaiwaTownWorld) return;

  var NOISE = [
    'float nwHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float nwNoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(nwHash(i), nwHash(i + vec2(1.0, 0.0)), u.x), mix(nwHash(i + vec2(0.0, 1.0)), nwHash(i + vec2(1.0, 1.0)), u.x), u.y); }', ''].join('\n');

  // 0.10.167 丝绒草坪：草地的质感交给地面画布上大块的水彩色斑（暖阳黄绿、嫩草绿、树影里偏青的绿），不再满地撒细尖的单根草叶；
  // 留下的 3D 草是圆润低矮的“抱团草簇”，只长在栅栏根、路边、树下、石头和灌木旁，颜色从脚下的地面取（根部和地面一个颜色，只有草尖提亮一点）；
  // 草地、色斑、草簇、三叶草、野花都延伸到栅栏外面，随离院子的远近慢慢变稀，栅栏外还有缓缓的小坡。
  function build(ctx) {
    var T = ctx.T, L = ctx.L, KIT = ctx.kit || {}, KI = (ctx.kitInfo && ctx.kitInfo.pieces) || {}, scene = ctx.scene, low = !!ctx.low;
    var rnd = mulberry(165);
    var U = {
      time: { value: 0 }, wind: { value: 1 }, glow: { value: 0 }, day: { value: 1 },
      sunCol: { value: new T.Vector3(0.6, 0.5, 0.36) }, trees: { value: [] }
    };
    for (var ti = 0; ti < 8; ti++) U.trees.value.push(new T.Vector4(0, 0, 0, 0));
    var W = { U: U, mats: [], fx: { lamps: [], windows: [], smoke: [], torches: [], crystals: [], fire: [] }, parts: {}, pieces: {}, heightAt: heightAt, counts: {} };
    var group = new T.Group(); group.name = 'naiwa-town-world'; scene.add(group);
    var Lambert = T.MeshLambertMaterial || T.MeshStandardMaterial;
    var M4 = new T.Matrix4(), Q = new T.Quaternion(), P3 = new T.Vector3(), S3 = new T.Vector3(), E = new T.Euler(), COL = new T.Color(), UP = new T.Vector3(0, 1, 0);

    // ------------------------------------------------------------ 共用的着色器小改动
    // ao：越靠近零件底部越暗一点（像地上的接触阴影往上渗）；颜色透明度 < 1 的部分是“会发光的”（窗户、灯、火把），晚上亮；
    // sway：实例化的草、花、灌木随风摆；cloud：慢慢飘过的云影；dapple：树下晃动的光斑（只给地面和草）。
    function stylize(mat, o) {
      o = o || {};
      var key = 'nwt-' + [o.ao || 0, o.aoMin || 0, o.sway || 0, o.ground ? 1 : 0, o.dapple ? 1 : 0, o.cloud === false ? 0 : 1, o.lift || 0].join('-');
      mat.onBeforeCompile = function (sh) {
        sh.uniforms.nwTime = U.time; sh.uniforms.nwWind = U.wind; sh.uniforms.nwGlow = U.glow; sh.uniforms.nwDay = U.day;
        sh.uniforms.nwSunCol = U.sunCol; sh.uniforms.nwTrees = U.trees;
        var vs = sh.vertexShader, fs = sh.fragmentShader;
        vs = 'uniform float nwTime; uniform float nwWind; varying vec3 nwW; varying float nwLy;\n' + vs;
        var sway = '';
        if (o.sway) sway = '\n#ifdef USE_INSTANCING\n{ float nwPh = instanceMatrix[3].x * 0.63 + instanceMatrix[3].z * 0.41; float nwH = max(position.y - ' + (o.lift || 0).toFixed(3) + ', 0.0);\n' +
          '  float nwG = 0.65 + 0.35 * sin(nwTime * 0.47 + nwPh * 0.15);\n' +
          '  transformed.x += sin(nwTime * 1.7 + nwPh) * ' + o.sway.toFixed(3) + ' * nwH * nwG * nwWind;\n' +
          '  transformed.z += cos(nwTime * 1.3 + nwPh * 1.3) * ' + (o.sway * 0.6).toFixed(3) + ' * nwH * nwG * nwWind; }\n#endif\n';
        vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nnwLy = position.y;' + sway);
        vs = vs.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 nwP = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n nwP = instanceMatrix * nwP;\n#endif\n nwW = (modelMatrix * nwP).xyz; }');
        fs = 'uniform float nwTime; uniform float nwGlow; uniform float nwDay; uniform vec3 nwSunCol; uniform vec4 nwTrees[8]; varying vec3 nwW; varying float nwLy;\n' + NOISE + fs;
        var col = 'float nwEm = 0.0;\n#if defined( USE_COLOR_ALPHA )\n nwEm = 1.0 - vColor.a; diffuseColor.rgb *= vColor.rgb;\n#elif defined( USE_COLOR )\n diffuseColor.rgb *= vColor;\n#endif\n';
        if (o.ao) col += 'diffuseColor.rgb *= mix(' + (o.aoMin || 0.7).toFixed(3) + ', 1.0, smoothstep(0.0, ' + o.ao.toFixed(3) + ', nwLy));\n';
        fs = fs.replace('#include <color_fragment>', col);
        if (o.ground) fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\n{ float g1 = nwNoise(nwW.xz * 2.2); float g2 = nwNoise(nwW.xz * 0.45 + 3.1); diffuseColor.rgb *= (0.97 + 0.06 * g1) * (0.95 + 0.1 * g2); }');
        fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * nwEm * nwGlow;');
        // 夜里环境光往深蓝里调（草本来是绿的，只换灯光颜色会是一片墨绿）；路灯、窗户的暖光不动，冷暖才分得开
        var light = '{ vec3 nwI = reflectedLight.indirectDiffuse; float nwL = dot(nwI, vec3(0.3, 0.55, 0.15)); reflectedLight.indirectDiffuse = mix(nwI, nwL * vec3(0.6, 0.78, 1.4), 0.6 * (1.0 - nwDay)); }\n';
        if (o.cloud !== false) light += '{ float nwCl = nwNoise(nwW.xz * 0.06 + vec2(nwTime * 0.011, nwTime * 0.006)); reflectedLight.directDiffuse *= mix(1.0, 0.8, smoothstep(0.58, 0.8, nwCl) * nwDay); }\n';
        if (o.dapple) light += '{ float nwSpot = 0.0;\n for (int i = 0; i < 8; i++) { vec4 tr = nwTrees[i]; if (tr.z <= 0.0) continue; float d = length(nwW.xz - tr.xy) / tr.z; float inside = 1.0 - smoothstep(0.5, 1.0, d);\n' +
          '  if (inside <= 0.0) continue; float n = nwNoise(nwW.xz * 2.4 + vec2(nwTime * 0.16, -nwTime * 0.1) + float(i) * 7.1); nwSpot += inside * smoothstep(0.6, 0.72, n) * tr.w; }\n' +
          ' reflectedLight.directDiffuse += diffuseColor.rgb * nwSunCol * nwSpot * (1.0 - smoothstep(0.5, 1.6, nwW.y)) * nwDay; }\n';
        fs = fs.replace('#include <aomap_fragment>', light + '#include <aomap_fragment>');
        sh.vertexShader = vs; sh.fragmentShader = fs;
      };
      mat.customProgramCacheKey = function () { return key; };
      W.mats.push(mat);
      return mat;
    }
    function lambert(o, opts) { return stylize(new Lambert(o || {}), opts); }

    // ------------------------------------------------------------ 地形
    function sstep(a, b, v) { var t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
    function heightAt(x, z) {
      var H = L.hill; if (!H) return 0;
      var s = sstep(H.start, H.full, z), h = H.h * s;
      if (H.far) h += H.far.h * sstep(H.far.start, H.far.full, z);
      var ks = H.knolls || [], g = sstep(H.start + 0.6, H.start - 1.4, z);
      for (var i = 0; i < ks.length; i++) { var k = ks[i], d2 = (x - k[0]) * (x - k[0]) + (z - k[1]) * (z - k[1]); h += k[2] * Math.exp(-d2 / k[3]) * g; }
      var Y = L.yard;                                                  // 0.10.167：院子外面（东、西、南三边）缓缓的小坡
      if (Y) {
        var ox = Math.max(Y.x0 - x, x - Y.x1, 0), oz = Math.max(z - Y.z1, 0), o = Math.sqrt(ox * ox + oz * oz);
        if (o > 0) h += (0.16 + 0.14 * Math.sin(x * 0.43 + 1.3) * Math.sin(z * 0.37 + 0.4) + 0.08 * Math.sin(x * 0.9 - z * 0.7)) * sstep(0.4, 4.5, o) * sstep(-6.4, -4.8, z);
      }
      return h;
    }

    // ------------------------------------------------------------ 地面贴图：一张画布现画（世界坐标 x ∈ [X0, X1]，z ∈ [Z0, Z1]）
    var X0 = -16, X1 = 16, Z0 = -24, Z1 = 14, CW = 1280, CH = Math.round(CW * (Z1 - Z0) / (X1 - X0));
    var PX = CW / (X1 - X0);                                       // 一米多少像素
    var cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
    var g = cv.getContext('2d');
    function cx(x) { return (x - X0) * PX; }
    function cz(z) { return (z - Z0) * PX; }
    function blob(x, z, r, color, a) {
      var gr = g.createRadialGradient(cx(x), cz(z), 0, cx(x), cz(z), r * PX);
      gr.addColorStop(0, color.replace('A', a)); gr.addColorStop(1, color.replace('A', 0));
      g.fillStyle = gr; g.beginPath(); g.arc(cx(x), cz(z), r * PX, 0, Math.PI * 2); g.fill();
    }
    function ellipse(x, z, rx, rz, rot, fill) { g.save(); g.translate(cx(x), cz(z)); g.rotate(rot || 0); g.scale(1, rz / rx); g.beginPath(); g.arc(0, 0, rx * PX, 0, Math.PI * 2); g.restore(); g.fillStyle = fill; g.fill(); }
    // 1. 草地（0.10.167 丝绒草坪）：底色 + 几层大块、很软的水彩色斑，像绘本里的晕染；不再撒细碎的深浅颗粒（俯视时像噪点）
    g.fillStyle = '#8cc063'; g.fillRect(0, 0, CW, CH);
    var WASH = [['rgba(184,212,106,A)', 0.34], ['rgba(140,196,98,A)', 0.3], ['rgba(108,164,112,A)', 0.22], ['rgba(166,206,112,A)', 0.3], ['rgba(196,214,120,A)', 0.24]];
    for (var i = 0; i < 150; i++) { var wa = WASH[i % WASH.length]; blob(X0 + rnd() * (X1 - X0), Z0 + rnd() * (Z1 - Z0), 2.6 + rnd() * 3.6, wa[0], wa[1] * (0.6 + rnd() * 0.5)); }
    for (i = 0; i < 420; i++) { var wb = WASH[(i * 3) % WASH.length]; blob(X0 + rnd() * (X1 - X0), Z0 + rnd() * (Z1 - Z0), 0.9 + rnd() * 1.4, wb[0], wb[1] * 0.5); }
    (L.trees || []).forEach(function (tr) { blob(tr.at[0] + 0.5, tr.at[1] + 0.35, 2.1 * tr.s, 'rgba(96,150,110,A)', 0.3); });   // 树荫里偏青一点
    var hg = g.createLinearGradient(0, cz(-9.5), 0, cz(-17)); hg.addColorStop(0, 'rgba(176,201,104,0)'); hg.addColorStop(1, 'rgba(176,201,104,0.35)');
    g.fillStyle = hg; g.fillRect(0, 0, CW, cz(-9.5));
    for (i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(96,140,70,0.07)' : 'rgba(214,232,160,0.08)'; var sz = 2 + rnd() * 3; g.fillRect(rnd() * CW, rnd() * CH, sz, sz); }
    // 2. 栅栏、石墙脚下一道很淡的暖色（不再是深色的土，草簇长在这里，根部要和地面融在一起）
    (L.fences || []).forEach(function (f) { strokePts(f.pts, 0.9, 'rgba(150,170,84,0.18)'); strokePts(f.pts, 0.5, 'rgba(160,140,92,0.14)'); });
    // 3. 小路（0.10.166）：一条连贯、软边的土路，不再一路撒圆石板。'g' 的边是草地上的近路，不画。
    //    画法：外圈一道很淡的压痕 → 土色主体 → 中间被踩亮的一道 → 细碎小石子；圆头圆角，所以几段路接起来是顺的。
    var N = (L.nav && L.nav.nodes) || {}, EDGES = (L.nav && L.nav.edges) || [], PAVED = L.nav && L.nav.paved;
    var ROAD = EDGES.filter(function (e) { return e[2] !== 'g' && N[e[0]] && N[e[1]]; });
    // 有 L.nav.roads 时按整条路画：Catmull-Rom 曲线穿过每个节点，接头处是顺的
    var CURVES = ((L.nav && L.nav.roads) || ROAD).map(function (ids) {
      var p = ids.map(function (k) { return typeof k === 'string' ? N[k] : k; }).filter(Boolean), out = [];
      for (var k = 0; k < p.length - 1; k++) {
        var p0 = p[Math.max(0, k - 1)], p1 = p[k], p2 = p[k + 1], p3 = p[Math.min(p.length - 1, k + 2)];
        for (var s = 0; s < 12; s++) {
          var u = s / 12, u2 = u * u, u3 = u2 * u;
          out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
                    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3)]);
        }
      }
      if (p.length) out.push(p[p.length - 1]);
      return out;
    }).filter(function (c) { return c.length > 1; });
    if (L.nav && L.nav.roads) { ROAD = []; CURVES.forEach(function (c) { for (var k = 0; k < c.length - 1; k++) ROAD.push([c[k], c[k + 1]]); }); }
    else ROAD = ROAD.map(function (e) { return [N[e[0]], N[e[1]]]; });
    function roadPass(w, color) { CURVES.forEach(function (c) { strokePts(c, w, color); }); }
    // 0.10.167：边缘一层层由宽到窄、由淡到实，土路软软地化进草里；路口画一团圆的，十字交叉变成圆润的小空地；不再撒深色碎石点
    var JN = {};
    ((L.nav && L.nav.roads) || []).forEach(function (ids) { ids.forEach(function (k, j) { if (typeof k !== 'string') return; JN[k] = (JN[k] || 0) + (j === 0 || j === ids.length - 1 ? 1 : 2); }); });
    var JUNC = Object.keys(JN).filter(function (k) { return JN[k] >= 3 && N[k] && !(PAVED && Math.hypot(N[k][0] - PAVED.c[0], N[k][1] - PAVED.c[1]) < PAVED.r + 0.6); }).map(function (k) { return N[k]; });
    function roadLayer(w, color) { roadPass(w, color); JUNC.forEach(function (p) { g.fillStyle = color; g.beginPath(); g.arc(cx(p[0]), cz(p[1]), (w * 0.5 + 0.28) * PX, 0, Math.PI * 2); g.fill(); }); }
    roadLayer(1.5, 'rgba(176,186,104,0.14)');
    roadLayer(1.3, 'rgba(190,176,112,0.2)');
    roadLayer(1.12, 'rgba(204,180,128,0.4)');
    roadLayer(0.98, 'rgba(208,184,138,0.75)');
    roadLayer(0.84, '#d8c296');
    roadLayer(0.46, 'rgba(234,218,180,0.5)');
    // 4. 小广场：一圈圈石板
    if (L.patio) {
      var pc = L.patio.c, pr = L.patio.r;
      g.fillStyle = '#b9a989'; g.beginPath(); g.arc(cx(pc[0]), cz(pc[1]), pr * PX, 0, Math.PI * 2); g.fill();
      var rings = [[0.55, 6], [1.0, 11], [1.45, 15], [1.85, 19]], stoneCols = ['#eadfc8', '#e2d4b8', '#efe6d3', '#dccdb0', '#e6dac2'];
      rings.forEach(function (rg, ri) {
        var r0 = ri ? rings[ri - 1][0] : 0.1, r1 = rg[0], n2 = rg[1];
        for (var k = 0; k < n2; k++) {
          var a0 = (k + 0.06) / n2 * Math.PI * 2 + ri * 0.4, a1 = (k + 0.94) / n2 * Math.PI * 2 + ri * 0.4;
          g.beginPath();
          g.arc(cx(pc[0]), cz(pc[1]), (r1 - 0.04) * PX, a0, a1);
          g.arc(cx(pc[0]), cz(pc[1]), (r0 + 0.04) * PX, a1, a0, true);
          g.closePath(); g.fillStyle = stoneCols[(k * 7 + ri * 3) % stoneCols.length]; g.fill();
        }
      });
    }
    // 5. 池塘：沙岸和水底（水面是 town.js 里实时画的，半透明，透出这里的水底）
    var PD = L.pond;
    if (PD) {
      blob(PD.c[0], PD.c[1], PD.r + 0.75, 'rgba(120,150,90,A)', 0.5);
      g.fillStyle = '#d8c592'; g.beginPath(); g.arc(cx(PD.c[0]), cz(PD.c[1]), (PD.r + 0.38) * PX, 0, Math.PI * 2); g.fill();
      var bed = g.createRadialGradient(cx(PD.c[0]), cz(PD.c[1]), 0, cx(PD.c[0]), cz(PD.c[1]), PD.r * PX);
      bed.addColorStop(0, '#4f8f93'); bed.addColorStop(0.65, '#76a99a'); bed.addColorStop(1, '#a9b98a');
      g.fillStyle = bed; g.beginPath(); g.arc(cx(PD.c[0]), cz(PD.c[1]), PD.r * PX, 0, Math.PI * 2); g.fill();
    }
    // 6. 花坛的土
    (L.flowerBeds || []).forEach(function (b) {
      ellipse(b.c[0], b.c[1], b.r[0] + 0.12, b.r[1] + 0.12, 0, 'rgba(124,96,68,0.55)');
      ellipse(b.c[0], b.c[1], b.r[0], b.r[1], 0, '#8a6a4c');
      for (var k = 0; k < 40; k++) { g.fillStyle = rnd() < 0.5 ? 'rgba(60,40,24,0.35)' : 'rgba(180,150,110,0.35)'; g.fillRect(cx(b.c[0] + (rnd() - 0.5) * 2 * b.r[0]) , cz(b.c[1] + (rnd() - 0.5) * 2 * b.r[1]), 2, 2); }
    });
    // 7. 铁轨下面的碎石
    if (L.rails) {
      var rz = L.rails.z;
      g.fillStyle = '#b4a993'; g.fillRect(0, cz(rz - 0.62), CW, 1.24 * PX);
      for (i = 0; i < 2600; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(90,82,70,0.4)' : 'rgba(225,215,195,0.45)'; g.fillRect(rnd() * CW, cz(rz - 0.6 + rnd() * 1.2), 2, 2); }
    }
    function strokePts(pts, w, color) {
      g.strokeStyle = color; g.lineWidth = w * PX; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); pts.forEach(function (p, k) { if (k) g.lineTo(cx(p[0]), cz(p[1])); else g.moveTo(cx(p[0]), cz(p[1])); }); g.stroke();
    }

    // ------------------------------------------------------------ 零件（来自 town.glb）
    var kitMat = lambert({ vertexColors: true }, { ao: 0.55, aoMin: 0.72 });
    var foot = [];                                                  // 地上已经被占用的地方（撒草、花时避开）：[x0, x1, z0, z1]
    function place(pc) {
      var geo = KIT[pc.kit]; if (!geo) return null;
      var info = KI[pc.kit] || {}, box = info.box || [-0.5, 0.5, 0, 1, -0.5, 0.5];
      var y = pc.y != null ? pc.y : heightAt(pc.at[0], pc.at[1]) - (pc.sink || 0);
      var grp = new T.Group(); grp.position.set(pc.at[0], y, pc.at[1]); grp.rotation.y = pc.rot || 0;
      var mesh = new T.Mesh(geo, kitMat); mesh.castShadow = true; mesh.receiveShadow = true;
      grp.add(mesh); group.add(grp);
      var c = Math.cos(pc.rot || 0), s = Math.sin(pc.rot || 0);
      function tw(px, pz) { return [pc.at[0] + px * c + pz * s, pc.at[1] - px * s + pz * c]; }
      // 自带的特效点（窗户、灯、烟囱……）换算成世界坐标
      ['lamps', 'windows', 'smoke', 'torches', 'crystals', 'fire'].forEach(function (k) {
        (info[k] || []).forEach(function (q) { var w = tw(q[0], q[2]), r = [w[0], y + q[1], w[1]]; if (q.length > 3) r.push(q[3]); W.fx[k].push(r); });
      });
      if (box[3] - box[2] > 0.35 && !pc.part) {                    // 占地（撒草避开）+ 地上的接触阴影
        var xs = [], zs = [];
        [[box[0], box[4]], [box[1], box[4]], [box[0], box[5]], [box[1], box[5]]].forEach(function (q) { var w = tw(q[0], q[1]); xs.push(w[0]); zs.push(w[1]); });
        var fx0 = Math.min.apply(null, xs), fx1 = Math.max.apply(null, xs), fz0 = Math.min.apply(null, zs), fz1 = Math.max.apply(null, zs);
        foot.push([fx0, fx1, fz0, fz1]);
        if (pc.kit !== 'picnic' && pc.kit !== 'veggies') ellipse((fx0 + fx1) / 2, (fz0 + fz1) / 2, (fx1 - fx0) / 2 * 0.95 + 0.1, (fz1 - fz0) / 2 * 0.95 + 0.1, 0, 'rgba(46,70,34,0.26)');
      }
      if (pc.id) W.pieces[pc.id] = grp;
      if (pc.part) { W.parts[pc.part] = grp; grp.visible = false; }
      return { grp: grp, mesh: mesh, y: y };
    }
    (L.pieces || []).forEach(function (pc) {
      if (pc.kit === 'mill') {                                      // 风车：塔身 + 叶片（叶片绕轮轴转）
        var r = place(pc), bl = KIT.millblades, hub = (ctx.kitInfo && ctx.kitInfo.extra && ctx.kitInfo.extra.mill && ctx.kitInfo.extra.mill.hub) || [0, 3, 0.74];
        if (r && bl) {
          var bg = bl.clone(); bg.translate(-hub[0], -hub[1], -hub[2]);
          var bm = new T.Mesh(bg, kitMat); bm.position.set(hub[0], hub[1], hub[2]); bm.castShadow = true; r.grp.add(bm); W.mill = bm;
        }
        return;
      }
      place(pc);
    });
    // 玩家建筑的地块也算占地，画接触阴影
    (L.plots || []).forEach(function (p) {
      var hw = 1.9 * p.k * (p.id === 'apprentice' ? 0.6 : 1) + 0.15, hd = 1.75 * p.k * (p.id === 'apprentice' ? 0.6 : 1) + 0.15;
      if (p.id === 'fountain') { hw = hd = 1.25; }
      foot.push([p.at[0] - hw, p.at[0] + hw, p.at[1] - hd, p.at[1] + hd]);
      if (p.id !== 'fountain') ellipse(p.at[0], p.at[1], hw + 0.15, hd + 0.15, 0, 'rgba(46,70,34,0.24)');
    });
    // 小火车（会动，town.js 管它）
    if (KIT.train && L.rails && L.train) {
      var tg = new T.Group(); tg.position.set(L.train.stop, 0, L.rails.z);
      var tm = new T.Mesh(KIT.train, kitMat); tm.castShadow = true; tm.receiveShadow = true; tg.add(tm); group.add(tg); W.train = tg;
    }
    if (KIT.duck) W.duck = { geometry: KIT.duck, material: kitMat };

    // ------------------------------------------------------------ 实例化的小工具
    function inst(geo, mat, list, opt) {
      if (!list.length) return null;
      opt = opt || {};
      var m = new T.InstancedMesh(geo, mat, list.length);
      for (var k = 0; k < list.length; k++) {
        var it = list[k];
        P3.set(it.x, it.y || 0, it.z);
        E.set(it.rx || 0, it.ry || 0, it.rz || 0); Q.setFromEuler(E);
        if (it.sx != null) S3.set(it.sx, it.sy, it.sz); else S3.set(it.s || 1, it.s || 1, it.s || 1);
        M4.compose(P3, Q, S3); m.setMatrixAt(k, M4);
        if (it.c != null) m.setColorAt(k, COL.set(it.c));
      }
      m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.castShadow = !!opt.cast; m.receiveShadow = opt.receive !== false; m.frustumCulled = false;
      group.add(m);
      return m;
    }
    function jitterGeo(geo, amt, seed) {                            // 把规整的几何体捏得不那么规整（石头、石板）
      var r2 = mulberry(seed), pos = geo.attributes.position, map = {};
      for (var k = 0; k < pos.count; k++) {
        var key = pos.getX(k).toFixed(3) + ',' + pos.getY(k).toFixed(3) + ',' + pos.getZ(k).toFixed(3);
        if (!map[key]) map[key] = [(r2() - 0.5) * amt, (r2() - 0.5) * amt * 0.4, (r2() - 0.5) * amt];
        var d = map[key]; pos.setXYZ(k, pos.getX(k) + d[0], pos.getY(k) + d[1], pos.getZ(k) + d[2]);
      }
      geo.computeVertexNormals(); return geo;
    }
    var stoneMat = lambert({}, { ao: 0.18, aoMin: 0.8 });
    var plainMat = lambert({});

    // ------------------------------------------------------------ 石板汀步
    // 0.10.166：路改成地上画的连续土路，只在家门口和院门里各留两三块踏脚石板当“门槛”
    var stones = [], STONE_C = ['#d9cfbd', '#cfc3ad', '#e3dac9', '#c8bda8', '#d4c7ae'];
    [['door', 'a1', [0.18, 0.5]], ['gate', 'lawnN', [0.12, 0.38, 0.64]]].forEach(function (q) {
      var a = N[q[0]], b = N[q[1]]; if (!a || !b) return;
      q[2].forEach(function (t, k) { var x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; stones.push({ x: x + (k % 2 ? 0.06 : -0.06), y: heightAt(x, z) + 0.015, z: z, ry: rnd() * 6.28, sx: 1.25, sy: 0.8, sz: 1.1, c: STONE_C[k % STONE_C.length] }); });
    });
    inst(jitterGeo(new T.CylinderGeometry(0.21, 0.23, 0.06, 9), 0.07, 7), stoneMat, stones, {});
    W.counts.stones = stones.length;
    // 小广场外沿一圈矮路缘石
    if (L.patio) {
      var curb = [], pcn = 46;      // 0.10.166：路缘石压扁、放密，看起来是一圈软软的边，不再像一圈尖刺
      for (i = 0; i < pcn; i++) { var an = i / pcn * Math.PI * 2; curb.push({ x: L.patio.c[0] + Math.cos(an) * (L.patio.r + 0.04), y: 0.012, z: L.patio.c[1] + Math.sin(an) * (L.patio.r + 0.04), ry: -an, sx: 0.15, sy: 0.04, sz: 0.12, c: i % 2 ? '#e2d6be' : '#d4c6aa' }); }
      inst(jitterGeo(new T.SphereGeometry(1, 8, 5), 0.18, 11), stoneMat, curb, {});
    }

    // ------------------------------------------------------------ 池塘：一圈石头、跳跳石、睡莲、香蒲
    if (PD) {
      var rim = [];
      // 0.10.167：岸石大小、疏密错落（几块大的、旁边挨两三块小的，中间空出几段长芦苇和小花），不再一圈等距的圆石头
      var RIMC = ['#cfc6b4', '#bdb4a2', '#d9d0bf', '#b2a996'], ra = 0.35;
      while (ra < Math.PI * 2 + 0.3) {
        var big = rnd() < 0.4, sz2 = big ? 0.24 + rnd() * 0.1 : 0.1 + rnd() * 0.08, rr = PD.r + 0.08 + sz2 * 0.4 + (rnd() - 0.5) * 0.08;
        rim.push({ x: PD.c[0] + Math.cos(ra) * rr, y: 0.02 + sz2 * 0.2, z: PD.c[1] + Math.sin(ra) * rr, ry: rnd() * 6, sx: sz2 * (1 + rnd() * 0.3), sy: sz2 * (0.55 + rnd() * 0.25), sz: sz2 * (0.85 + rnd() * 0.3), c: RIMC[Math.floor(rnd() * RIMC.length)] });
        ra += (sz2 * 1.7 + 0.04) / PD.r;
        if (rnd() < 0.2) ra += 0.35 + rnd() * 0.45;                   // 空出一段：长草、芦苇、小花
      }
      W.counts.rim = rim.length;
      inst(jitterGeo(new T.SphereGeometry(1, 9, 6), 0.25, 13), stoneMat, rim, { cast: true });
      inst(jitterGeo(new T.CylinderGeometry(1, 1.08, 1, 14), 0.06, 17), stoneMat, (PD.stones || []).map(function (q) { return { x: q[0], y: 0.09, z: q[1], sx: q[2], sy: 0.18, sz: q[2] * 0.92, ry: rnd() * 6, c: '#f2eee4' }; }), { cast: true });
      W.fx.rocks = (PD.stones || []).map(function (q) { return [q[0], q[1], q[2] + 0.04]; });
      var lilyGeo = new T.CircleGeometry(0.2, 12, 0.35, 5.6); lilyGeo.rotateX(-Math.PI / 2);
      inst(lilyGeo, plainMat, (PD.lilies || []).map(function (q) { return { x: q[0], y: PD.y + 0.012, z: q[1], ry: rnd() * 6, s: 0.9 + rnd() * 0.3, c: '#6fae5f' }; }), {});
      var lf = (PD.lilies || []).filter(function (q) { return q[2]; });
      inst(new T.SphereGeometry(0.06, 8, 5), plainMat, lf.map(function (q) { return { x: q[0] - 0.03, y: PD.y + 0.05, z: q[1], sx: 1, sy: 0.7, sz: 1, c: '#f6c6cf' }; }), {});
      var reeds = [], tips = [];
      (PD.reeds || []).forEach(function (q) {
        for (var k = 0; k < q[2]; k++) {
          var x = q[0] + (rnd() - 0.5) * 0.35, z = q[1] + (rnd() - 0.5) * 0.3, h = 0.5 + rnd() * 0.25;
          reeds.push({ x: x, y: 0, z: z, sx: 1, sy: h, sz: 1, rz: (rnd() - 0.5) * 0.12, c: '#5f9a55' });
          tips.push({ x: x + (rnd() - 0.5) * 0.02, y: h - 0.02, z: z, sx: 1, sy: 1, sz: 1, c: '#9a6b45' });
          W.fx.reeds = W.fx.reeds || []; if (!k) W.fx.reeds.push([q[0], 0.72, q[1]]);
        }
      });
      var rg = new T.CylinderGeometry(0.012, 0.02, 1, 4); rg.translate(0, 0.5, 0);
      inst(rg, lambert({}, { sway: 0.08 }), reeds, {});
      inst(new T.CylinderGeometry(0.03, 0.03, 0.16, 6), lambert({}, { sway: 0.08 }), tips, {});
    }

    // ------------------------------------------------------------ 铁轨
    if (L.rails) {
      var rz2 = L.rails.z, sleepers = [], planks = [];
      for (var x = -40; x <= 40; x += 0.5) { if (Math.abs(x - L.rails.cross) < 0.9) continue; sleepers.push({ x: x, y: 0.04, z: rz2, sx: 0.18, sy: 0.06, sz: 0.92, c: '#8a6648' }); }
      inst(new T.BoxGeometry(1, 1, 1), plainMat, sleepers, {});
      var railM = lambert({ color: 0x77706a });
      [-0.3, 0.3].forEach(function (dz) { var rm = new T.Mesh(new T.BoxGeometry(80, 0.06, 0.06), railM); rm.position.set(0, 0.1, rz2 + dz); rm.receiveShadow = true; group.add(rm); });
      for (i = 0; i < 5; i++) planks.push({ x: L.rails.cross - 0.6 + i * 0.3, y: 0.085, z: rz2, sx: 0.28, sy: 0.1, sz: 1.5, c: i % 2 ? '#ecc793' : '#d9a56d' });
      inst(new T.BoxGeometry(1, 1, 1), plainMat, planks, {});
      foot.push([-40, 40, rz2 - 0.7, rz2 + 0.7]);
      // 道口两边的栏杆柱（栏杆本身 town.js 做，火车来了会放下）
      var posts = [];
      (L.rails.gates || []).forEach(function (q) { posts.push({ x: q[0], y: 0.5, z: q[2], sx: 1, sy: 1, sz: 1, c: '#fbf7ee' }); });
      inst(new T.CylinderGeometry(0.07, 0.08, 1.0, 8), plainMat, posts, { cast: true });
      inst(new T.BoxGeometry(0.2, 0.2, 0.2), plainMat, (L.rails.gates || []).map(function (q) { return { x: q[0], y: 0.98, z: q[2], c: '#6f6a66' }; }), { cast: true });
    }

    // ------------------------------------------------------------ 木栅栏、矮石墙、宠物窝的矮篱笆
    var pickets = [], fposts = [], frails = [], wall = [], moss = [];
    (L.fences || []).forEach(function (f) {
      for (var k = 0; k < f.pts.length - 1; k++) {
        var a = f.pts[k], b = f.pts[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len;
        if (f.kind === 'stone') {
          var n2 = Math.ceil(len / 0.36);
          for (var j = 0; j <= n2; j++) {
            var t = j / n2, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
            var col = ['#bab2a4', '#a99f90', '#c8c0b1', '#b3a993'][j % 4];
            wall.push({ x: x, y: 0.13, z: z, ry: ry + (rnd() - 0.5) * 0.4, sx: 0.24 + rnd() * 0.06, sy: 0.16, sz: 0.2, c: col });
            if (j % 2 === 0) wall.push({ x: x + ux * 0.18, y: 0.34, z: z + uz * 0.18, ry: ry + (rnd() - 0.5) * 0.4, sx: 0.22 + rnd() * 0.05, sy: 0.13, sz: 0.18, c: ['#c4bcad', '#ada395'][j % 2] });
            if (rnd() < 0.3) moss.push({ x: x + (rnd() - 0.5) * 0.2, y: 0.46, z: z + (rnd() - 0.5) * 0.1, sx: 0.13 + rnd() * 0.07, sy: 0.05, sz: 0.11, c: rnd() < 0.5 ? '#86b468' : '#9cc777' });
          }
          continue;
        }
        var lowF = f.kind === 'low', ph = lowF ? 0.34 : 0.6, gap = lowF ? 0.2 : 0.16;
        var np = Math.floor(len / gap);
        for (j = 0; j <= np; j++) { var tt = j / np; pickets.push({ x: a[0] + (b[0] - a[0]) * tt, y: ph / 2, z: a[1] + (b[1] - a[1]) * tt, ry: ry, sx: 0.075, sy: ph, sz: 0.035, c: '#f6efe0' }); }
        var npo = Math.max(1, Math.round(len / 1.4));
        for (j = 0; j <= npo; j++) { var t2 = j / npo; fposts.push({ x: a[0] + (b[0] - a[0]) * t2, y: (ph + 0.1) / 2, z: a[1] + (b[1] - a[1]) * t2, ry: ry, sx: 0.11, sy: ph + 0.1, sz: 0.11, c: '#efe6d2' }); }
        [ph * 0.32, ph * 0.78].forEach(function (yy) { frails.push({ x: (a[0] + b[0]) / 2, y: yy, z: (a[1] + b[1]) / 2 - 0.0, ry: ry, sx: len, sy: 0.05, sz: 0.03, c: '#e9dfc9' }); });
      }
    });
    var boxG = new T.BoxGeometry(1, 1, 1);
    inst(boxG, plainMat, pickets, { cast: true }); inst(boxG, plainMat, fposts, { cast: true }); inst(boxG, plainMat, frails, { cast: true });
    inst(jitterGeo(new T.SphereGeometry(1, 9, 6), 0.22, 23), stoneMat, wall, { cast: true });
    inst(new T.SphereGeometry(1, 8, 5), plainMat, moss, {});
    (L.fences || []).forEach(function (f) { for (var k = 0; k < f.pts.length - 1; k++) { var a = f.pts[k], b = f.pts[k + 1]; foot.push([Math.min(a[0], b[0]) - 0.25, Math.max(a[0], b[0]) + 0.25, Math.min(a[1], b[1]) - 0.25, Math.max(a[1], b[1]) + 0.25]); } });

    // ------------------------------------------------------------ 花灌木
    var FLOWER = { white: '#fbf6ea', pink: '#f4b9c4', butter: '#f6d677', lilac: '#cdb8e8', apricot: '#f8c9a6', blush: '#f7dfe3' };
    var shrubs = [], blooms = [], HEDGE_G = ['#6fa65a', '#7fb565', '#679e55', '#86ba6b'];
    (L.hedges || []).forEach(function (h) {
      for (var k = 0; k < h.n; k++) {
        var a = k / h.n * Math.PI * 2 + rnd(), d = h.r * (0.3 + rnd() * 0.6), x = h.c[0] + Math.cos(a) * d, z = h.c[1] + Math.sin(a) * d * 0.8, s = 0.3 + rnd() * 0.16;
        var hy = heightAt(x, z);
        shrubs.push({ x: x, y: hy + s * 0.62, z: z, ry: rnd() * 6, sx: s * 1.1, sy: s * 0.85, sz: s, c: HEDGE_G[(k + Math.abs(Math.floor(h.c[0] * 3))) % HEDGE_G.length] });
        if (h.flowers) for (var j = 0; j < (h.bloom ? 9 : 4); j++) { var fa = rnd() * 6.28, fb = rnd() * 1.2; blooms.push({ x: x + Math.cos(fa) * Math.sin(fb) * s * 1.05, y: hy + s * 0.62 + Math.cos(fb) * s * 0.82, z: z + Math.sin(fa) * Math.sin(fb) * s, s: 0.045 + rnd() * 0.02, c: FLOWER[h.flowers] }); }
      }
      foot.push([h.c[0] - h.r - 0.2, h.c[0] + h.r + 0.2, h.c[1] - h.r - 0.2, h.c[1] + h.r + 0.2]);
    });
    var shrubMat = lambert({}, { sway: 0.018, ao: 0.6, aoMin: 0.6, lift: -0.2 });
    inst(new T.SphereGeometry(1, 14, 10), shrubMat, shrubs, { cast: true });
    inst(new T.SphereGeometry(1, 6, 4), lambert({}, { sway: 0.02 }), blooms, {});

    // ------------------------------------------------------------ 树：粗短的树干 + 几团树冠；地上的光斑跟着树走（town.js 按太阳方向算位置）
    // 0.10.167：c 2 是暖白开花树、c 3 是淡杏粉开花树（一片绿里点一两棵）
    var trunks = [], crowns = [], petals = [], TREE_G = [['#78b066', '#6aa35b', '#86bd70'], ['#6fa95f', '#5f9a52', '#7cb466'], ['#f4ece2', '#efd9dc', '#f8f1ea'], ['#f6d8c4', '#f2c4b2', '#f9e4d4']];
    W.trees = [];
    (L.trees || []).forEach(function (tr, k) {
      var x = tr.at[0], z = tr.at[1], s = tr.s, y0 = heightAt(x, z), pal = TREE_G[tr.c || 0];
      trunks.push({ x: x, y: y0 + 0.75 * s, z: z, sx: s, sy: s, sz: s, rz: (rnd() - 0.5) * 0.08, c: '#9a7350' });
      var parts = [[0, 1.95, 0, 0.95], [-0.55, 1.6, 0.25, 0.68], [0.6, 1.65, 0.15, 0.72], [0.1, 2.45, -0.2, 0.7], [0.2, 1.55, 0.6, 0.6], [-0.35, 2.15, -0.45, 0.6]];
      parts.forEach(function (q, j) { crowns.push({ x: x + q[0] * s, y: y0 + q[1] * s, z: z + q[2] * s, ry: rnd() * 6, sx: q[3] * s * 1.05, sy: q[3] * s * 0.88, sz: q[3] * s, c: pal[j % pal.length] }); });
      if (tr.c >= 2) {                                              // 开花树：树冠上一点点深一号的花簇、树下落一圈花瓣
        for (var pk = 0; pk < 26; pk++) { var pq = parts[pk % parts.length], pa2 = rnd() * 6.28, pb = rnd() * 1.3; petals.push({ x: x + pq[0] * s + Math.cos(pa2) * Math.sin(pb) * pq[3] * s, y: y0 + pq[1] * s + Math.cos(pb) * pq[3] * s * 0.86, z: z + pq[2] * s + Math.sin(pa2) * Math.sin(pb) * pq[3] * s, s: 0.07 * s, c: tr.c === 2 ? '#f2b9c6' : '#ee9f86' }); }
        for (pk = 0; pk < 22; pk++) { var pr2 = Math.sqrt(rnd()) * 1.5 * s, pa3 = rnd() * 6.28; ellipse(x + Math.cos(pa3) * pr2, z + Math.sin(pa3) * pr2 * 0.8, 0.05, 0.035, rnd() * 3, tr.c === 2 ? 'rgba(250,236,240,0.85)' : 'rgba(250,222,204,0.85)'); }
      }
      W.trees.push({ x: x, z: z, y: y0 + 1.9 * s, r: 1.35 * s });
      foot.push([x - 0.6, x + 0.6, z - 0.6, z + 0.6]);
      ellipse(x, z, 1.05 * s, 0.85 * s, 0, 'rgba(46,70,34,0.18)');
    });
    var tg2 = new T.CylinderGeometry(0.13, 0.2, 1.5, 8);
    inst(tg2, lambert({}, {}), trunks, { cast: true });
    inst(new T.SphereGeometry(1, 16, 11), lambert({}, { sway: 0.012, ao: 1.0, aoMin: 0.82, lift: -0.4 }), crowns, { cast: true });
    inst(new T.SphereGeometry(1, 6, 4), lambert({}, { sway: 0.012, lift: -0.4 }), petals, {});
    // 后山的小松树（三层圆锥）
    var cones = [], ptr = [];
    (L.pines || []).forEach(function (p, k) {
      var x = p[0], z = p[1], s = p[2], y0 = heightAt(x, z);
      ptr.push({ x: x, y: y0 + 0.35 * s, z: z, sx: s, sy: s, sz: s, c: '#8f6a4a' });
      for (var j = 0; j < 3; j++) cones.push({ x: x, y: y0 + (0.85 + j * 0.5) * s, z: z, ry: rnd() * 6, sx: (0.78 - j * 0.2) * s, sy: 0.85 * s, sz: (0.78 - j * 0.2) * s, c: ['#5f9d5c', '#6fae66', '#5a9455'][(j + k) % 3] });
    });
    inst(new T.CylinderGeometry(0.1, 0.13, 0.7, 6), lambert({}), ptr, { cast: true });
    inst(new T.ConeGeometry(1, 1, 9), lambert({}, { ao: 0.6, aoMin: 0.8 }), cones, { cast: true });

    // ------------------------------------------------------------ 撒草、三叶草、小野花（避开路、广场、池塘、房子、栅栏脚下）
    var YD = L.yard || { x0: -7.5, x1: 7.5, z0: -6, z1: 6.6 };
    function onPath(x, z, pad) {
      for (var k = 0; k < ROAD.length; k++) {
        var a = ROAD[k][0], b = ROAD[k][1];
        var dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz, t = l2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        var ex = a[0] + dx * t - x, ez = a[1] + dz * t - z; if (ex * ex + ez * ez < pad * pad) return true;
      }
      return false;
    }
    function blocked(x, z, pad) {
      if (PAVED && Math.hypot(x - PAVED.c[0], z - PAVED.c[1]) < PAVED.r + 0.2) return true;
      if (PD && Math.hypot(x - PD.c[0], z - PD.c[1]) < PD.r + 0.45) return true;
      for (var k = 0; k < foot.length; k++) { var f = foot[k]; if (x > f[0] - pad && x < f[1] + pad && z > f[2] - pad && z < f[3] + pad) return true; }
      return onPath(x, z, 0.42);
    }
    W.blocked = blocked;
    // ---- 0.10.167 抱团草簇：根部颜色从脚下的地面画布上取，根和地面一个颜色，只有草尖提亮一点暖黄绿
    var GIMG = g.getImageData(0, 0, CW, CH).data;
    function groundRGB(x, z) {
      var ix = Math.max(0, Math.min(CW - 1, Math.round(cx(x)))), iz = Math.max(0, Math.min(CH - 1, Math.round(cz(z)))), o = (iz * CW + ix) * 4;
      return [GIMG[o], GIMG[o + 1], GIMG[o + 2]];
    }
    function hex(c, k, blue) { k = k || 1; var r = Math.min(255, Math.round(c[0] * k)), gg = Math.min(255, Math.round(c[1] * k)), bb = Math.min(255, Math.round(c[2] * k + (blue || 0))); return '#' + ((1 << 24) | (r << 16) | (gg << 8) | bb).toString(16).slice(1); }
    // 叶片三角形一律朝上绕（从上往下看逆时针）。双面材质遇到反绕的三角形会把法线翻到地下，那一半叶子就成了黑的
    function upWind(p, c) {
      for (var i = 0; i < p.length; i += 9) {
        var ax = p[i], az = p[i + 2], bx = p[i + 3], bz = p[i + 5], qx = p[i + 6], qz = p[i + 8];
        if ((bz - az) * (qx - ax) - (bx - ax) * (qz - az) >= 0) continue;
        for (var k = 0; k < 3; k++) { var tmp = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = tmp; if (c) { tmp = c[i + 3 + k]; c[i + 3 + k] = c[i + 6 + k]; c[i + 6 + k] = tmp; } }
      }
    }
    function clumpGeo() {                                        // 一团圆润低矮的草：外圈 6 片短而宽的叶子往外趴，里圈 3 片稍高
      var pos = [], col = [], nor = [];
      function leaf(a, lean, h, w) {
        var ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca, b0 = 0.02, m = b0 + lean * 0.6, t = b0 + lean;
        var bL = [ca * b0 + px * w * 0.55, 0, sa * b0 + pz * w * 0.55], bR = [ca * b0 - px * w * 0.55, 0, sa * b0 - pz * w * 0.55];
        var mL = [ca * m + px * w, h * 0.72, sa * m + pz * w], mR = [ca * m - px * w, h * 0.72, sa * m - pz * w], tp = [ca * t, h, sa * t];
        var cB = [1, 1, 1], cM = [1.04, 1.05, 0.97], cT = [1.13, 1.13, 0.88];
        [[bL, cB], [bR, cB], [mR, cM], [bL, cB], [mR, cM], [mL, cM], [mL, cM], [mR, cM], [tp, cT]].forEach(function (v) { pos.push(v[0][0], v[0][1], v[0][2]); col.push(v[1][0], v[1][1], v[1][2]); nor.push(0, 1, 0); });
      }
      for (var k = 0; k < 6; k++) leaf(k / 6 * Math.PI * 2 + 0.2, 0.11, 0.075 + (k % 2) * 0.02, 0.034);
      for (k = 0; k < 3; k++) leaf(k / 3 * Math.PI * 2 + 0.9, 0.06, 0.12, 0.03);
      upWind(pos, col);
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      return geo;
    }
    // 哪里长草：栅栏根、路边、树下、灌木和石头旁、建筑墙根；院子外面一圈，越远越稀；草坪中间几乎不长
    function segDist(x, z, a2, b2) { var dx = b2[0] - a2[0], dz = b2[1] - a2[1], l2 = dx * dx + dz * dz, t = l2 ? ((x - a2[0]) * dx + (z - a2[1]) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(a2[0] + dx * t - x, a2[1] + dz * t - z); }
    var FSEG = []; (L.fences || []).forEach(function (f) { for (var k = 0; k < f.pts.length - 1; k++) FSEG.push([f.pts[k], f.pts[k + 1]]); });
    function outside(x, z) { var ox = Math.max(YD.x0 - x, x - YD.x1, 0), oz = Math.max(YD.z0 - z, z - YD.z1, 0); return Math.sqrt(ox * ox + oz * oz); }
    function grassWeight(x, z) {
      var w = 0.012, d, k;
      for (k = 0; k < FSEG.length; k++) { d = segDist(x, z, FSEG[k][0], FSEG[k][1]); if (d < 0.75) { w = Math.max(w, 0.95 - d * 0.6); break; } }
      for (k = 0; k < ROAD.length && w < 0.6; k++) { d = segDist(x, z, ROAD[k][0], ROAD[k][1]); if (d > 0.5 && d < 0.9) w = Math.max(w, 0.45); }
      (L.trees || []).forEach(function (tr) { d = Math.hypot(x - tr.at[0], z - tr.at[1]); if (d > 0.45 && d < 1.5 * tr.s) w = Math.max(w, 0.7); });
      (L.hedges || []).forEach(function (h) { d = Math.hypot(x - h.c[0], z - h.c[1]) - h.r; if (d > 0.1 && d < 0.75) w = Math.max(w, 0.8); });
      for (k = 0; k < foot.length; k++) { var f = foot[k]; d = Math.max(f[0] - x, x - f[1], f[2] - z, z - f[3]); if (d > 0 && d < 0.5 && f[1] - f[0] < 30) w = Math.max(w, 0.5); }
      if (PD) { d = Math.hypot(x - PD.c[0], z - PD.c[1]) - PD.r; if (d > 0.4 && d < 1.0) w = Math.max(w, 0.75); }
      var o = outside(x, z); if (o > 0) w = Math.max(w, 0.3 * (1 - sstep(4, 10, o)));
      return w;
    }
    W.grassWeight = grassWeight;
    var tufts = [], clover = [], stems = [], heads = [], nT = low ? 460 : 1150, tries = 0;
    while (tufts.length < nT && tries < nT * 40) {
      tries++;
      var gx = -15 + rnd() * 30, gz = -13 + rnd() * 26;
      if (blocked(gx, gz, 0.08) || onPath(gx, gz, 0.5)) continue;
      if (rnd() > grassWeight(gx, gz)) continue;
      var gc = groundRGB(gx, gz), n3 = 1 + (rnd() < 0.55 ? 1 : 0) + (rnd() < 0.3 ? 1 : 0);
      for (var q = 0; q < n3; q++) {                            // 一处长两三团，挨在一起，像抱成一团
        var qx = gx + (rnd() - 0.5) * 0.26, qz = gz + (rnd() - 0.5) * 0.22, qc = q ? groundRGB(qx, qz) : gc, s2 = 0.85 + rnd() * 0.55;
        tufts.push({ x: qx, y: heightAt(qx, qz), z: qz, ry: rnd() * 6.28, sx: s2 * 1.25, sy: s2 * (0.8 + rnd() * 0.35), sz: s2 * 1.2, c: hex(qc) });
      }
    }
    var grassMat = lambert({ vertexColors: true, side: T.DoubleSide }, { sway: 0.16, dapple: true, ground: true });
    inst(clumpGeo(), grassMat, tufts, {});
    // 三叶草：一小片一小片，长在草簇附近和院子外面；颜色比脚下的地深一点、偏一点青
    for (i = 0, tries = 0; i < (low ? 16 : 36) && tries < 4000; tries++) {
      var ccx = -14 + rnd() * 28, ccz = -12 + rnd() * 24;
      if (rnd() > grassWeight(ccx, ccz) * 0.9) continue;
      i++;
      for (var j = 0; j < 9; j++) {
        var x2 = ccx + (rnd() - 0.5) * 0.7, z2 = ccz + (rnd() - 0.5) * 0.6;
        if (blocked(x2, z2, 0.02)) continue;
        clover.push({ x: x2, y: heightAt(x2, z2) + 0.012, z: z2, ry: rnd() * 6.28, s: 0.8 + rnd() * 0.5, c: hex(groundRGB(x2, z2), 0.93, 4) });
      }
    }
    var cg = new T.BufferGeometry(), cp = [], cn = [];
    for (i = 0; i < 3; i++) {                                     // 三片心形小叶（简化成三个小扇形）
      var ca = i / 3 * Math.PI * 2;
      for (j = 0; j < 6; j++) {
        var a0 = ca - 0.9 + j / 6 * 1.8, a1 = ca - 0.9 + (j + 1) / 6 * 1.8, rr0 = 0.045 + 0.018 * Math.sin(j / 6 * Math.PI), rr1 = 0.045 + 0.018 * Math.sin((j + 1) / 6 * Math.PI);
        cp.push(0, 0, 0, Math.cos(a1) * rr1, 0, Math.sin(a1) * rr1, Math.cos(a0) * rr0, 0, Math.sin(a0) * rr0); cn.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
    }
    upWind(cp); cg.setAttribute('position', new T.Float32BufferAttribute(cp, 3)); cg.setAttribute('normal', new T.Float32BufferAttribute(cn, 3));
    inst(cg, lambert({ side: T.DoubleSide }, { dapple: true }), clover, {});
    // 小野花：白、奶黄、浅粉为主，偶尔一朵淡紫；长在墙根、路边、灌木旁和院子外面，花坛里密一些
    var FCOL = [FLOWER.white, FLOWER.white, FLOWER.butter, FLOWER.pink, FLOWER.pink, FLOWER.lilac];
    function addFlower(x, z, h) {
      var y = heightAt(x, z), hh = h || (0.14 + rnd() * 0.12);
      stems.push({ x: x, y: y, z: z, sx: 1, sy: hh, sz: 1, rz: (rnd() - 0.5) * 0.2, c: '#6aa456' });
      heads.push({ x: x, y: y + hh, z: z, ry: rnd() * 6, rx: -0.5, s: 0.85 + rnd() * 0.4, c: FCOL[Math.floor(rnd() * FCOL.length)] });
    }
    var nF = low ? 140 : 340;
    for (tries = 0, i = 0; i < nF && tries < nF * 30; tries++) {
      var fx = -14 + rnd() * 28, fz = -12 + rnd() * 24;
      if (blocked(fx, fz, 0.1) || onPath(fx, fz, 0.5)) continue;
      if (rnd() > grassWeight(fx, fz) * 0.75) continue;
      addFlower(fx, fz); i++;
    }
    (L.flowerBeds || []).forEach(function (b) { for (var k = 0; k < b.n * (low ? 1 : 2); k++) { var a = rnd() * 6.28, d = Math.sqrt(rnd()); addFlower(b.c[0] + Math.cos(a) * d * b.r[0], b.c[1] + Math.sin(a) * d * b.r[1], 0.2 + rnd() * 0.15); } W.fx.flowers = W.fx.flowers || []; W.fx.flowers.push([b.c[0], b.c[1]]); });
    var sg = new T.CylinderGeometry(0.008, 0.012, 1, 3); sg.translate(0, 0.5, 0);
    inst(sg, lambert({}, { sway: 0.28 }), stems, {});
    var hgeo = new T.BufferGeometry(), hp = [], hn = [];             // 花头：五片花瓣（平的小星形）+ 花心
    for (i = 0; i < 5; i++) {
      var pa = i / 5 * Math.PI * 2;
      for (j = 0; j < 4; j++) {
        var b0 = pa - 0.5 + j / 4, b1 = pa - 0.5 + (j + 1) / 4, q0 = 0.055 * Math.sin((j / 4) * Math.PI) + 0.015, q1 = 0.055 * Math.sin(((j + 1) / 4) * Math.PI) + 0.015;
        hp.push(0, 0, 0, Math.cos(b1) * q1, 0, Math.sin(b1) * q1, Math.cos(b0) * q0, 0, Math.sin(b0) * q0); hn.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
      }
    }
    upWind(hp); hgeo.setAttribute('position', new T.Float32BufferAttribute(hp, 3)); hgeo.setAttribute('normal', new T.Float32BufferAttribute(hn, 3));
    inst(hgeo, lambert({ side: T.DoubleSide }, { sway: 0.28, lift: -1.0 }), heads, {});
    W.counts.tufts = tufts.length; W.counts.flowers = heads.length; W.counts.clover = clover.length;

    // ------------------------------------------------------------ 地面（最后画：前面撒东西时往画布上补了接触阴影）
    var geoG = new T.PlaneGeometry(72, 84, 72, 84); geoG.rotateX(-Math.PI / 2); geoG.translate(0, 0, -12);
    var gp = geoG.attributes.position, guv = geoG.attributes.uv;
    for (i = 0; i < gp.count; i++) {
      var vx = gp.getX(i), vz = gp.getZ(i);
      gp.setY(i, heightAt(vx, vz));
      guv.setXY(i, (vx - X0) / (X1 - X0), 1 - (vz - Z0) / (Z1 - Z0));
    }
    geoG.computeVertexNormals();
    if (ctx.gl1) {                                                 // WebGL1 要边长是 2 的幂：自己缩一张，免得渲染器每次警告
      var cv2 = document.createElement('canvas'); cv2.width = 1024; cv2.height = 1024;   // 0.10.167 画布变宽（1280），这里统一缩到 1024²
      cv2.getContext('2d').drawImage(cv, 0, 0, 1024, 1024); cv = cv2;
    }
    var tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    if (T.ClampToEdgeWrapping) tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
    var groundMat = lambert({ map: tex }, { ground: true, dapple: true });
    var ground = new T.Mesh(geoG, groundMat); ground.receiveShadow = true; ground.name = 'naiwa-town-ground'; group.add(ground);
    W.ground = ground; W.groundTex = tex;

    W.group = group;
    W.update = function (dt, reducedMotion) { if (!reducedMotion) U.time.value += dt; U.wind.value = reducedMotion ? 0 : 1; };
    // 太阳方向变了以后，树下光斑的位置跟着树冠的影子挪
    W.setSun = function (dir) {
      var k = 0, sy = Math.max(0.25, dir.y);
      for (; k < 8; k++) {
        var t = W.trees[k], v = U.trees.value[k];
        if (!t) { v.set(0, 0, 0, 0); continue; }
        v.set(t.x - dir.x / sy * t.y, t.z - dir.z / sy * t.y, t.r * 1.05, 1);
      }
    };
    return W;
  }

  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  window.NaiwaTownWorld = { version: '1.0.0', build: build };
})();
