// 奶蛙小窝 0.10.175 · 典藏「星月礼装」收官（三种配色：星穹占星王子 / 歌剧红丝绒国王 / 圣洁欧泊白金）
// 形状在 Blender 里做（art/couture/make_astral.py -- export）：
//   - 宽檐波浪软尖帽（压低、歪 8°，帽尖圆润弯钩挂星滴宝石）——0.10.174 的帽型原样锁定；
//   - 贴颈的低矮荷叶软领 + 三道竖着垂下的水滴形丝绸软褶领巾 + 鎏金新月包镶欧泊圆宝石胸针；
//   - 胸前合拢、下沿倒 V 花瓣交叠的双层丝绒小披肩；
//   - 竖向折裥衬裙 + 倒 V 开衩半透明薄纱外裙（手臂两侧向内柔和收窄避让）；
//   - 圆弧花瓣下摆 + 金流苏长斗篷，背后从肩往下散开五道竖褶；
//   - 伴生的鎏金水晶弯月灯；脚下零厚度的香槟金星盘微光贴花，双脚后外侧几小簇水晶蘑菇。
// Blender 导出不带贴图的 assets/couture/astral/astral.glb（网格名 K_<rule>__<材质>），每个顶点带烘好的遮蔽值（COLOR_0，0 敞开 / 1 被挡）。
// 花纹贴图三种配色共用（art/couture/make_astral_tex.py：R 金线刺绣、G 蕾丝），颜色全部在这里的着色器按配色上，换配色不用重新加载。
// 这里负责：
//   - 遮蔽：按烘好的遮蔽值给暗处染配色的阴影色（欧泊白金是淡雾紫灰），并压掉缝隙里的环境反光和绒光，层次不靠贴图；
//   - 奢华着色：金子用亮的棚拍环境图做金属反光、扫光和细碎闪点；
//     丝绒中心压深、边缘双色柔光（欧泊白金是樱粉 / 冰蓝贝母光）；欧泊白金的暗部再按亮度换成淡紫灰；
//     斗篷里子是玫瑰金 / 熔金琥珀 / 暮光粉紫的流动极光星云；
//   - 薄纱外裙：中间透、边缘浓（Fresnel），金线不透；
//   - 按 rule 抄身体骨骼权重和呼吸形变（衣服跟着动），斗篷和裙摆轻摆，帽尖宝石在头骨上自己摆；
//   - 右肩外侧偏前漂浮的弯月灯（跟着奶蛙、慢半拍），灯后一张高斯羽化的暮色星云贴片（不是球、没有边），里面几颗小星闪烁，三只发光小蝶绕灯飞；
//   - 胸针欧泊和帽尖宝石上的星芒高光；脚下星盘贴花（坐到家具上时淡出），小蘑菇自发光，细碎金星尘慢慢往上飘；
//   - 发光分流（0.10.175）：小窝里白天夜里都亮着灯，服装自发光一直克制（glowNow 最多 0.15）；
//     到了小院（town.js 每帧调 NaiwaCouture.yardFrame），衣服搬到小院的奶蛙身上，夜里满血发光：灯的暖金光晕和照亮周围的点光、斗篷极光、蘑菇。
// 现在只是试穿：网址加 ?couture=astral（&cvar=opera / opal 换配色，&couturenight=1 强制夜里），
// 或控制台 NaiwaCouture.wear('astral', 'prince'|'opera'|'opal') / NaiwaCouture.variant('opal') / wear(null)。
// 不写存档；洗澡时自动藏起来；模型和贴图只在穿上时才加载（约 3.3 MB）。守夜人（keeper.js）原样保留，两件互斥。
//
// 0.10.177 动态与细节（网格、帽型、领结、弯月灯、脚下贴花全部原样，没有任何减面）：
//   - 层级：身体 < 衬裙（1）< 薄纱（4）< 裙摆和斗篷金边（5）；薄纱和金边 polygonOffset -2/-2；衬裙、薄纱的背面不再按遮蔽压黑。
//     衬裙和薄纱在正前方肚皮弧面（±35° 内）一起外扩约 5 mm（Blender），搭在肚皮上的手指尖不再卡在两层之间（隔着薄纱就是两个灰蓝斑）。
//   - 运动状态：跑酷（runner-plus 每帧 NaiwaCouture.runnerFrame 传 isRunning / forwardSpeed / lateralVelocity / verticalVelocity / isGrounded），
//     小窝、小院按奶蛙的位置变化自己估算；只在 CPU 上跑几个二阶弹簧标量，斗篷、裙摆、帽尖全部在顶点着色器里按 uniform 变形。
//     奔跑时斗篷以肩线为轴向后扬起约 22°~28° 并带丝绸波纹（腿踢不进去），换道时下摆和金流苏反向甩，起跳收拢、下落鼓起、落地轻弹；
//     帽尖和星滴宝石落地 Q 弹。弯月灯挂在奶蛙身上，0.12 秒阻尼跟随（始终在右肩外侧，到不了脸前），移动时拖出细碎金星尘。
//     脚下：站着时星盘贴花和小蘑菇；跑起来、跳起来时淡出，换成每一步冰蓝 + 香槟金的星尘脚印。
//   - 灯旁两只半透明发光月蛾（按配色：冰蓝 / 暖琥珀 / 粉紫），左手腕细香槟金星星手环（Blender，和灯分在两边）。
//
// 0.10.181 换装不卡（外观、网格、配色表一点没改）：
//   - 准备工作全部后台分帧（NaiwaWarm.gate：每帧只做几毫秒）：图片 decode() 在后台解码；抄骨骼权重 / 形变按顶点切片；
//     画布贴图只画一次（高斯柔光改成径向渐变，不再逐像素算）；再逐件编译着色器、等驱动编译完、1×1 预渲染（网格、形变贴图、贴图上传都在这一步）。
//   - 做好以后常驻：脱下只是 visible = false、跳过每帧更新，绝不销毁重建；藏着的零件不参与点选（射线检测）。
//   - 换配色：只把颜色参数在 0.3 秒里渐变过去（不新建材质、不改宏、不触发重新编译）；虹彩最小保留 1e-4，配色之间切换不会跨过 0 而重编译。
//   - 对外：prewarm(id, 优先级) 后台预热、ready(id)、progress(id)、onReady(id, fn)；没准备好时 wear() 照样记下，准备好的那一帧才显示。
(function () {
  'use strict';
  var VERSION = '0.5.0';
  var BASE = './assets/couture/astral/', ASSETV = '90d509f1bda2';
  var TEXS = ['skirt_pat', 'chiffon_pat', 'capelet_pat', 'cape_pat', 'hat_pat'];
  var T = null, model = null, body = null, K = null, want = false, broken = false;
  var kit = null, loading = false, variant = 'prince';
  var clock = 0, nightNow = 0, nightForce = null;
  // 0.10.181：后台准备
  //   job：正在进行的准备（Promise）；JP：它的优先级（0 空闲预热 / 1 页面开着 / 2 玩家在等），排队时可以抬高
  //   phase：idle → loading → building → warming → ready（failed）；prog：0..1
  var W = window.NaiwaWarm;
  var job = null, JP = { prio: 0 }, phase = 'idle', prog = 0, readyFns = [], shownNow = false, TX = null, TW = null, loadP = null;
  function gate(est, label) { return W ? W.gate(JP, est, label) : Promise.resolve(); }
  function setProg(v) { prog = Math.max(prog, Math.min(1, v)); }

  // ------------------------------------------------------------ 三种配色（颜色都是 sRGB 十六进制；整套不用任何绿色）
  // velvet 丝绒底色，deep / deepK 丝绒正对镜头处压深（中心浓郁），rim / rim2 丝绒边缘双色柔光，rimMul 强度
  // silk 领巾和荷叶领丝绸，under / underK 衬裙（带配色淡色调、压暗一点），srim / srim2 / srimMul 丝绸边缘光；chiffon 薄纱外裙，chA0 正面透明度、chA1 边缘浓度
  // aoTint / aoK 烘好的遮蔽处染的阴影色和强度；shTint / shK 暗部按亮度换色（欧泊白金的淡雾紫灰、冰蓝灰）
  // ln* 斗篷里子极光星云；mushA / mushB 两色水晶蘑菇（三套都是冰晶青蓝 + 暖珀流金）；neb / nebA 弯月灯后的暮色星云（颜色、中心浓度）；disc 脚下星盘贴花的香槟金
  var PRESETS = {
    prince: {
      name: '星穹占星王子',
      velvet: '#1E2460', deep: '#aab0ee', deepK: 1, rim: '#7d74f2', rim2: '#a8c4ff', rimMul: 1, sheen: '#5f69c8', velvetIri: 0, crush: 1,
      silk: '#FFFDF8', lace: '#f6eee6', silkSheen: '#f3d8ff', silkIri: 0.35, srim: '#d8dcff', srim2: '#ffe2f0', srimMul: 0.35,
      under: '#e6e4f7', underK: 0.74, chiffon: '#2f3592', chA0: 0.6, chA1: 0.94, pearl: '#fff6ea',
      gold: '#FFE6A3', goldGlow: '#ffd98a',
      aoTint: '#4f5296', aoK: 0.85, shTint: [0.86, 0.9, 1.25], shK: 0.18,
      lnDeep: '#2b1d5c', lnMid: '#7b3d8c', lnBand: '#f2a48e', lnBand2: '#ffb347', lnBand3: '#ff8fc4', lnStar: '#fff3d6',
      dust: '#ffe7a8',
      mushA: '#7DF9FF', mushB: '#FFB347', stem: '#e6e2f6',
      gem: '#d6ecff', gemGlow: '#bfe2ff', opal: '#eef4ff',
      crystal: '#fff3d8', core: '#ffc65a', light: '#ffcf8c', fly: '#ffe9b8', flyGlow: '#ffd98a', neb: '#2B246B', nebA: 0.45, disc: '#f2d595',
      moth: '#bfe9ff', mothGlow: '#8fd6ff', trailA: '#a8e6ff', trailB: '#ffe3a0'
    },
    opera: {
      name: '歌剧红丝绒国王',
      velvet: '#6E1428', deep: '#c08a98', deepK: 1, rim: '#ff6f86', rim2: '#ffae8a', rimMul: 1, sheen: '#c8566c', velvetIri: 0, crush: 1,
      silk: '#FFF8F0', lace: '#ffe8c6', silkSheen: '#ffe0c8', silkIri: 0.2, srim: '#ffd9c8', srim2: '#ffe9d0', srimMul: 0.3,
      under: '#f6e2d6', underK: 0.74, chiffon: '#7a1630', chA0: 0.6, chA1: 0.94, pearl: '#fff3e4',
      gold: '#FFDA8C', goldGlow: '#ffc56e',
      aoTint: '#7e4254', aoK: 0.85, shTint: [1.18, 0.88, 0.94], shK: 0.14,
      lnDeep: '#3a1440', lnMid: '#8e2f62', lnBand: '#f7a07c', lnBand2: '#ffb347', lnBand3: '#e08cff', lnStar: '#fff0cc',
      dust: '#ffd08a',
      mushA: '#7DF9FF', mushB: '#FFB347', stem: '#f6e2d8',
      gem: '#ff6a3c', gemGlow: '#ff8a4a', opal: '#fff0ea',
      crystal: '#fff0d6', core: '#ffb94f', light: '#ffb867', fly: '#ffe2cc', flyGlow: '#ffc070', neb: '#631B35', nebA: 0.42, disc: '#f4d29a',
      moth: '#ffd29a', mothGlow: '#ffb35c', trailA: '#a8e6ff', trailB: '#ffd88a'
    },
    opal: {
      name: '圣洁欧泊白金',
      velvet: '#FBF6EE', velvetK: 0.8, deep: '#ffffff', deepK: 0, rim: '#ffc4dc', rim2: '#a9dcff', rimMul: 1.5, sheen: '#f2c4dc', velvetIri: 0.7, crush: 0.45,
      silk: '#F4F5FB', lace: '#ffffff', silkSheen: '#dcefff', silkIri: 1.0, srim: '#ffc4dc', srim2: '#a9dcff', srimMul: 1.1,
      under: '#F4F5FB', underK: 0.76, chiffon: '#efe8fa', chA0: 0.3, chA1: 0.78, pearl: '#fff8f0',
      gold: '#D4AE68', goldGlow: '#ffe2a8', goldLift: 0.2,
      aoTint: '#8d88b8', aoK: 0.95, shTint: [0.93, 0.89, 1.16], shK: 0.85, shLift: 0.32,
      lnDeep: '#4a3d86', lnMid: '#a27cc6', lnBand: '#ffc0b0', lnBand2: '#ffd08a', lnBand3: '#a9dcff', lnStar: '#ffffff',
      dust: '#fff6e0',
      mushA: '#7DF9FF', mushB: '#FFB347', stem: '#f4f2ff',
      gem: '#eef6ff', gemGlow: '#d8ecff', opal: '#f6f8ff',
      crystal: '#ffffff', core: '#ffd98a', light: '#ffe0b8', fly: '#fbf2ff', flyGlow: '#ffd6ec', neb: '#6E68A8', nebA: 0.33, disc: '#f5ddb0',
      moth: '#f0d2ff', mothGlow: '#e6a8ff', trailA: '#b8e8ff', trailB: '#ffe6b0'
    }
  };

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

  // ------------------------------------------------------------ 身体表面（和守夜人同一套做法）
  // 奶蛙绑定姿势：y 朝上，脸朝 +z，身体中轴 (0, y, AX)。θ = 0 正前方，π/2 是 +x 一侧，π 正后方。
  var AX = 0.05, DY = 0.04, NY = 125, NTH = 180;
  // 0.10.181：只量奶蛙身体一件；顶点按切片做，补洞的三遍各占一步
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
    }, 'astral bins');
    for (var pass = 0; pass < 3; pass++) {
      await gate(4, 'astral bins fill');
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
  async function nearGrid(geo) {
    var p = geo.attributes.position, cell = 0.09, map = new Map();
    function key(ix, iy, iz) { return (ix + 512) * 1048576 + (iy + 512) * 1024 + (iz + 512); }
    await W.loop(JP, p.count, function (i) {
      var k = key(Math.floor(p.getX(i) / cell), Math.floor(p.getY(i) / cell), Math.floor(p.getZ(i) / cell));
      var a = map.get(k); if (!a) map.set(k, a = []); a.push(i);
    }, 'astral near');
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
  // 0.10.181：分帧做（骨骼权重按顶点切片，呼吸形变一份一份抄），每一片之前等这一帧还有预算
  async function skinGeo(geo, refs) {
    var bg = body.geometry, si = bg.attributes.skinIndex, sw = bg.attributes.skinWeight, n = geo.attributes.position.count;
    var I = new Uint16Array(n * 4), Wt = new Float32Array(n * 4);
    await W.loop(JP, n, function (v) {
      var k = refs[v];
      I[v * 4] = si.getX(k); I[v * 4 + 1] = si.getY(k); I[v * 4 + 2] = si.getZ(k); I[v * 4 + 3] = si.getW(k);
      Wt[v * 4] = sw.getX(k); Wt[v * 4 + 1] = sw.getY(k); Wt[v * 4 + 2] = sw.getZ(k); Wt[v * 4 + 3] = sw.getW(k);
    }, 'astral skin');
    geo.setAttribute('skinIndex', new T.Float32BufferAttribute(I, 4));   // 0.10.181：浮点（D3D11 上整数索引要在第一次画时多编一份顶点程序，卡一下）
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(Wt, 4));
    var mp = bg.morphAttributes && bg.morphAttributes.position;
    if (mp && mp.length) {
      var out = [];
      for (var t = 0; t < mp.length; t++) {
        var a = mp[t], d = new Float32Array(n * 3);
        await W.loop(JP, n, function (v) { var k = refs[v]; d[v * 3] = a.getX(k); d[v * 3 + 1] = a.getY(k); d[v * 3 + 2] = a.getZ(k); }, 'astral morph');
        out.push(new T.Float32BufferAttribute(d, 3));
      }
      geo.morphTargetsRelative = bg.morphTargetsRelative;
      geo.morphAttributes.position = out;
    }
    return geo;
  }
  function skinned(geo, mat, name) {
    var m = new T.SkinnedMesh(geo, mat);
    m.name = 'Astral · ' + name;
    m.frustumCulled = false;
    m.visible = false;                                 // 0.10.181：准备好之前一直藏着（游戏画这一帧时不会顺手同步编译它）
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

  // ------------------------------------------------------------ 加载（只在穿上时）
  // Blender 烘好的遮蔽值在顶点色 COLOR_0 的 r 里（归一化的 16 位整数）；换成单通道 aNwOcc，顶点色本身不用
  function occOf(geo) {
    var c = geo.attributes.color, n = geo.attributes.position.count, a = new Float32Array(n);
    if (c) { for (var i = 0; i < n; i++) a[i] = c.getX(i); geo.deleteAttribute('color'); }
    geo.setAttribute('aNwOcc', new T.BufferAttribute(a, 1));
    return geo;
  }
  // 用到遮蔽着色器、但不是 Blender 导出的网格（比如小蝶身体）补一条全 0 的遮蔽值：缺了这个属性，显卡会读到别的东西留下的旧值
  function occZero(geo) {
    if (!geo.attributes.aNwOcc) geo.setAttribute('aNwOcc', new T.BufferAttribute(new Float32Array(geo.attributes.position.count), 1));
    return geo;
  }
  // 0.10.181：返回 Promise。图片先 decode()（浏览器在后台解码，上传时不再在主线程解码）；遮蔽值换算挪到分帧的准备里做
  function loadAsync() {
    if (kit) return Promise.resolve(kit);
    if (loadP) return loadP;
    loadP = new Promise(function (res, rej) {
      (function wait(n) {
        var loader = null;
        try { loader = window.NaiwaHost && NaiwaHost.gltf && NaiwaHost.gltf(); } catch (e) {}
        if (!loader) { if (n > 600) rej(new Error('no gltf loader')); else setTimeout(function () { wait(n + 1); }, 100); return; }
        loading = true;
        var q = '?v=' + ASSETV, left = 1 + TEXS.length, got = { geo: {}, img: {}, occ: false };
        function one() { if (--left === 0) { kit = got; loading = false; say('loaded', Object.keys(got.geo).length + ' meshes'); res(got); } }
        function bad(what) { return function (e) { loading = false; rej(new Error(what + ' ' + ((e && e.message) || ''))); }; }
        loader.load(BASE + 'astral.glb.bin' + q, function (g) {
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

  // ------------------------------------------------------------ 贴图
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function patTex(n) {
    if (K.texBy[n]) return K.texBy[n];
    var t = new T.Texture(kit.img[n]);
    t.flipY = false;                                   // glTF 的 UV 原点在左上
    t.colorSpace = T.NoColorSpace;                     // 遮罩，不是颜色
    t.wrapS = T.RepeatWrapping; t.wrapT = T.ClampToEdgeWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    K.tex.push(t); K.texBy[n] = t;
    return t;
  }
  // 高斯柔光：a = exp(-k·r²)，减掉边缘值再归一，正好在贴图边上落到 0（0.10.175：以前的渐变有一圈看得见的“球边”）
  //   flat 为真时用 r⁴（“平顶高斯”）：中间一大块接近满浓度，外圈照样无痕羽化到 0
  //   0.10.181：不再逐像素算（getImageData / putImageData），改成一张径向渐变，按同一条曲线取 48 个色标（8 位透明度下和逐像素画的看不出差别）
  function gaussTex(S, k, flat) {
    var c0 = canvas(S, S), c = c0.getContext('2d'), e = Math.exp(-k), h = S / 2, g = c.createRadialGradient(h, h, 0, h, h, h), N = 48;
    for (var i = 0; i <= N; i++) {
      var r = i / N, r2 = r * r, q = flat ? r2 * r2 : r2, a = i === N ? 0 : (Math.exp(-k * q) - e) / (1 - e);
      g.addColorStop(r, 'rgba(255,255,255,' + Math.max(0, Math.min(1, a)).toFixed(4) + ')');
    }
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    return new T.CanvasTexture(c0);
  }
  function paintGlow() { return gaussTex(64, 5.5); }
  // 金属反光用的“棚拍”环境图：暖色室内 + 几条很亮的柔光箱（金子靠反射这些亮条才显得亮、不发闷）
  function paintEnv() {
    var W = 1024, H = 512, c0 = canvas(W, H), c = c0.getContext('2d'), g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fffaf0'); g.addColorStop(0.3, '#f1dcbc'); g.addColorStop(0.5, '#a88a66'); g.addColorStop(0.62, '#5e4834'); g.addColorStop(1, '#251b14');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    function box(x, y, w, h, col, a) {
      var l = c.createLinearGradient(x, 0, x + w, 0);
      l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.2, col); l.addColorStop(0.8, col); l.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalAlpha = a; c.fillStyle = l; c.fillRect(x, y, w, h); c.globalAlpha = 1;
    }
    box(70, 40, 120, 250, '#ffffff', 1);              // 主光柔光箱
    box(420, 70, 70, 190, '#fff4dc', 0.95);
    box(600, 20, 260, 60, '#ffffff', 0.9);            // 顶上一条
    box(800, 90, 60, 200, '#ffe8c4', 0.9);
    box(0, 250, W, 26, '#fff0d8', 0.55);              // 地平线的窗光
    var t = new T.CanvasTexture(c0);
    t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  // 0.10.177 小月蛾的一侧翅膀（翅根在左边中点）：圆润的前翅 + 后翅拖一条弯弯的长尾（月蛾的样子），
  //   中间亮、往外半透明，翅脉、外缘一道淡金边，前后翅各一个淡淡的月牙眼斑；白色画，颜色由材质按配色乘上
  function paintMoth() {
    var W = 128, H = 128, c0 = canvas(W, H), c = c0.getContext('2d');
    c.translate(4, 60);
    function fore() { c.moveTo(0, -3); c.bezierCurveTo(14, -40, 70, -56, 98, -44); c.bezierCurveTo(116, -36, 100, -14, 64, -6); c.bezierCurveTo(40, -1, 16, 0, 0, 1); c.closePath(); }
    function hind() {
      c.moveTo(0, 3); c.bezierCurveTo(22, 2, 56, 8, 60, 24);
      c.bezierCurveTo(63, 36, 74, 50, 96, 62);                  // 长尾：往后外方弯出去
      c.bezierCurveTo(78, 64, 60, 54, 46, 40);
      c.bezierCurveTo(32, 28, 12, 16, 0, 8); c.closePath();
    }
    function wings() { c.beginPath(); fore(); hind(); }
    wings();
    var g = c.createRadialGradient(8, 0, 4, 24, 0, 108);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.86)'); g.addColorStop(1, 'rgba(255,255,255,0.5)');
    c.fillStyle = g; c.fill();
    c.save(); c.clip();
    c.globalCompositeOperation = 'source-atop';
    c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 1.2;     // 翅脉
    [[-30, 96, -40], [-18, 100, -22], [-6, 70, -8], [8, 56, 22], [14, 84, 58]].forEach(function (v) {
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(v[1] * 0.5, v[0], v[1], v[2]); c.stroke();
    });
    c.restore();
    // 外缘淡金边
    wings();
    c.lineWidth = 2.4; c.strokeStyle = 'rgba(255,236,196,0.95)'; c.stroke();
    // 月牙眼斑（一圈淡环 + 里面一弯亮月牙）
    function eye(x, y, r) {
      c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
      c.fillStyle = 'rgba(255,255,255,1)'; c.beginPath(); c.arc(x, y, r * 0.62, Math.PI * 0.55, Math.PI * 1.65); c.arc(x + r * 0.22, y - r * 0.08, r * 0.5, Math.PI * 1.65, Math.PI * 0.55, true); c.fill();
    }
    eye(62, -28, 6.5); eye(38, 20, 7);
    var t = new T.CanvasTexture(c0); t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  // 弯月灯后的暮色星云（0.10.175，代替 0.10.174 叠在一起的几层半透明暗球）：一张白色贴片，颜色和中心浓度由材质按配色给。
  //   平顶高斯：月牙镂空和吊坠后面一整块都接近配色给的浓度（普通高斯只有正中一点到 0.45，叠在亮窗前几乎看不出），四周无痕羽化到 0
  function paintNebula() { return gaussTex(128, 4.5, true); }
  // 脚下星盘微光贴花（白色带透明度，材质按配色染成浅香槟金）：很淡的圆底、三道细环、一圈小四芒星和几颗小点，最外面羽化到 0
  function paintDisc() {
    var S = 512, c0 = canvas(S, S), c = c0.getContext('2d'), h = S / 2;
    function ring(r, w, a) { c.strokeStyle = 'rgba(255,255,255,' + a + ')'; c.lineWidth = w; c.beginPath(); c.arc(h, h, r, 0, TAU); c.stroke(); }
    function star(x, y, r, a, rot) {
      c.fillStyle = 'rgba(255,255,255,' + a + ')'; c.beginPath();
      for (var i = 0; i < 8; i++) { var an = rot + Math.PI * i / 4, rr = i % 2 ? r * 0.2 : r; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); }
      c.closePath(); c.fill();
    }
    // 底：中间淡、一圈光带最亮（脚边那圈），往外慢慢没
    var g = c.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0.3)'); g.addColorStop(0.72, 'rgba(255,255,255,0.42)'); g.addColorStop(0.86, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    ring(h * 0.845, 3.2, 0.95); ring(h * 0.805, 1.4, 0.7); ring(h * 0.585, 2, 0.75); ring(h * 0.56, 1, 0.5);
    var rnd = rng(1752);
    for (var i = 0; i < 16; i++) {                                // 两环之间一圈小四芒星（大小交替）
      var a = TAU * i / 16, r = h * 0.7;
      star(h + Math.cos(a) * r, h + Math.sin(a) * r, i % 2 ? 9 : 16, i % 2 ? 0.8 : 1, -Math.PI / 2);
    }
    for (i = 0; i < 56; i++) {                                    // 零星小点
      var a2 = rnd() * TAU, r2 = h * (0.36 + rnd() * 0.56);
      c.fillStyle = 'rgba(255,255,255,' + (0.45 + rnd() * 0.5).toFixed(2) + ')'; c.beginPath(); c.arc(h + Math.cos(a2) * r2, h + Math.sin(a2) * r2, 1 + rnd() * 1.6, 0, TAU); c.fill();
    }
    // 整张再按半径羽化一遍：0.86 以外渐隐到 0（没有硬边）
    c.globalCompositeOperation = 'destination-in';
    var f = c.createRadialGradient(h, h, 0, h, h, h);
    f.addColorStop(0, 'rgba(0,0,0,1)'); f.addColorStop(0.86, 'rgba(0,0,0,1)'); f.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = f; c.fillRect(0, 0, S, S);
    var t = new T.CanvasTexture(c0); t.anisotropy = 4;
    return t;
  }
  // 四芒星高光（胸针欧泊、帽尖宝石）：细长十字星 + 斜向短星芒 + 小光点
  function paintStar() {
    var S = 128, c0 = canvas(S, S), c = c0.getContext('2d'), h = S / 2;
    c.globalCompositeOperation = 'lighter';
    function ray(ang, len, wid, a) {
      c.save(); c.translate(h, h); c.rotate(ang);
      var g = c.createLinearGradient(0, -len, 0, len);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + a + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, -len); c.quadraticCurveTo(wid, 0, 0, len); c.quadraticCurveTo(-wid, 0, 0, -len); c.fill();
      c.restore();
    }
    ray(0, 62, 5, 1); ray(Math.PI / 2, 62, 5, 1); ray(Math.PI / 4, 30, 3, 0.7); ray(-Math.PI / 4, 30, 3, 0.7);
    var g = c.createRadialGradient(h, h, 0, h, h, 18);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    var t = new T.CanvasTexture(c0);
    return t;
  }

  // 0.10.181：画布贴图全局只画一次（每张一步，分在不同的帧里），常驻
  async function paintAll() {
    if (TX) return TX;
    var tx = {};
    await gate(6, 'astral env'); tx.env = paintEnv();
    await gate(2, 'astral glow'); tx.glow = paintGlow();
    await gate(3, 'astral star'); tx.star = paintStar();
    await gate(3, 'astral neb'); tx.neb = paintNebula();
    await gate(5, 'astral disc'); tx.disc = paintDisc();
    await gate(2, 'astral moth'); tx.moth = paintMoth();
    return (TX = tx);
  }

  // ------------------------------------------------------------ 着色器改写
  var NIGHTS = [];    // [对象, 属性, 白天值, 夜里值]
  function nightProp(o, prop, d, n) { NIGHTS.push([o, prop, d, n]); o[prop] = d; return o; }
  function patch(m, key, fn) {
    var prev = m.onBeforeCompile, pk = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); fn(sh, r); };
    m.customProgramCacheKey = function () { return pk.call(this) + '|' + key; };
    return m;
  }
  var GLSL_COMMON =
    'uniform float uNwT;\nvarying vec3 vNwP;\n' +
    'float nwHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n' +
    'float nwHash3(vec3 p){ return nwHash(p.xy + vec2(p.z * 17.17, p.z * 3.71)); }\n' +
    'float nwNoise3(vec3 p){ vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);\n' +
    '  float a = nwHash3(i), b = nwHash3(i + vec3(1.0,0.0,0.0)), c = nwHash3(i + vec3(0.0,1.0,0.0)), d = nwHash3(i + vec3(1.0,1.0,0.0));\n' +
    '  float e = nwHash3(i + vec3(0.0,0.0,1.0)), g = nwHash3(i + vec3(1.0,0.0,1.0)), h = nwHash3(i + vec3(0.0,1.0,1.0)), k = nwHash3(i + vec3(1.0,1.0,1.0));\n' +
    '  return mix(mix(mix(a,b,f.x), mix(c,d,f.x), f.y), mix(mix(e,g,f.x), mix(h,k,f.x), f.y), f.z); }\n' +
    'float nwNoise2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);\n' +
    '  return mix(mix(nwHash(i), nwHash(i + vec2(1.0,0.0)), f.x), mix(nwHash(i + vec2(0.0,1.0)), nwHash(i + vec2(1.0,1.0)), f.x), f.y); }\n' +
    'float nwFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * nwNoise2(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }\n' +
    // 扫光：沿身体斜着一道细光带，每 uNwPeriod 秒扫过一次（约 60% 时间在扫、其余时间休息）
    'uniform float uNwPeriod;\n' +
    'float nwGlint(vec3 p){ float ph = fract(uNwT / uNwPeriod); float s = (p.y * 0.82 + p.x * 0.42 + p.z * 0.2) / 5.4;\n' +
    '  float d = (s - (-0.25 + ph * 1.9)) / 0.042; return exp(-d * d); }\n' +
    // 金线上的细碎闪点
    'float nwSpark(vec3 p){ vec2 c = floor(p.xy * 46.0 + vec2(p.z * 31.0, p.z * 13.0)); float h = nwHash(c);\n' +
    '  float s = 0.5 + 0.5 * sin(uNwT * (2.0 + 3.0 * h) + h * 60.0); return step(0.965, h) * s * s * s * s * s * s; }\n';
  function vtxPos(sh) {
    sh.vertexShader = 'varying vec3 vNwP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNwP = position;');
  }
  // 遮蔽：Blender 烘在顶点上的遮蔽值（aNwOcc，0 敞开 / 1 被挡）
  //   - 漫反射乘上配色的阴影色（金子只是变暗，不染色）；
  //   - 缝隙里压掉环境反光和绒光（不然白丝绸的褶子里也亮成一片）；
  //   - 暗部换色：按最后的亮度，把暗处换成同亮度的 uNwShTint（欧泊白金的淡雾紫灰 / 冰蓝灰），金子不换。
  function occ(m, o) {
    o = o || {};
    if (m.userData.nwOcc) return m;
    m.userData.nwOcc = true;
    return patch(m, 'naiwa-astral-occ' + (o.mul ? '-' + o.mul : '') + (o.back ? '-b' : ''), function (sh) {
      sh.uniforms.uNwAoTint = U.aoTint; sh.uniforms.uNwAoK = U.aoK; sh.uniforms.uNwAoLo = U.aoLo; sh.uniforms.uNwAoHi = U.aoHi;
      sh.uniforms.uNwShTint = U.shTint; sh.uniforms.uNwShK = U.shK; sh.uniforms.uNwShLo = U.shLo; sh.uniforms.uNwShHi = U.shHi; sh.uniforms.uNwShLift = U.shLift;
      sh.vertexShader = 'attribute float aNwOcc;\nvarying float vNwOcc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNwOcc = aNwOcc;');
      var f = 'varying float vNwOcc;\nuniform vec3 uNwAoTint; uniform float uNwAoK; uniform float uNwAoLo; uniform float uNwAoHi;\n' +
        'uniform vec3 uNwShTint; uniform float uNwShK; uniform float uNwShLo; uniform float uNwShHi; uniform float uNwShLift;\n' + sh.fragmentShader;
      f = f.replace('#include <emissivemap_fragment>',
        'float nwAo = smoothstep(uNwAoLo, uNwAoHi, vNwOcc) * uNwAoK' + (o.mul ? ' * ' + (+o.mul).toFixed(2) : '') + ';\n' +
        // 0.10.177：衬裙、薄纱的背面（里侧）只在缝隙里露出一点，不按遮蔽压成黑块
        (o.back ? '#if defined( DOUBLE_SIDED ) || defined( FLIP_SIDED )\nif (!gl_FrontFacing) nwAo *= 0.3;\n#endif\n' : '') +
        'float nwGx = 0.0;\n#ifdef NW_LUX\nnwGx = nwG;\n#endif\n' +
        'diffuseColor.rgb *= mix(vec3(1.0), mix(uNwAoTint, vec3(0.55), nwGx), nwAo);\n#include <emissivemap_fragment>');
      f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' +
        'reflectedLight.indirectSpecular *= 1.0 - 0.8 * nwAo;\n#ifdef USE_SHEEN\nsheenSpecularIndirect *= 1.0 - 0.85 * nwAo;\n#endif\n');
      f = f.replace('#include <opaque_fragment>',
        '{ float nwLum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));\n' +
        '  float nwShd = (1.0 - smoothstep(uNwShLo, uNwShHi, nwLum)) * uNwShK * (1.0 - nwGx);\n' +
        '  outgoingLight = mix(outgoingLight, uNwShTint * mix(nwLum, 0.5, uNwShLift), nwShd); }\n#include <opaque_fragment>');
      sh.fragmentShader = f;
    });
  }
  // lux：金子 / 花纹布料共用的改写（自带遮蔽 occ）
  //   o.pat：用花纹贴图（R 金、G 蕾丝），底色 uNwBase；o.solid：整件都是金
  //   扫光、闪点、夜里微亮都只在金的部分；
  //   o.rim = 'velvet' | 'silk'：边缘双色柔光（被挡的地方弱）；o.deep：丝绒正对镜头处压深（中心深邃）；
  //   o.sheer：薄纱，正面透、边缘浓，金线不透
  function lux(m, key, o) {
    m.userData.nw = o;
    occ(m, { mul: o.aoMul, back: o.back });
    return patch(m, 'naiwa-astral-lux-' + key, function (sh) {
      sh.uniforms.uNwT = U.T; sh.uniforms.uNwPeriod = U.period;
      sh.uniforms.uNwGold = U.gold; sh.uniforms.uNwGoldGlow = U.goldGlow; sh.uniforms.uNwGlow = U.glow; sh.uniforms.uNwGlint = U.glint; sh.uniforms.uNwGoldLift = U.goldLift;
      if (o.pat) { sh.uniforms.uNwBase = o.base; sh.uniforms.uNwLace = U.lace; sh.uniforms.uNwGoldRough = { value: o.goldRough || 0.24 }; sh.uniforms.uNwCrush = U.crush; }
      if (o.rim) {
        var s = o.rim === 'silk';
        sh.uniforms.uNwRim = s ? U.srim : U.rim; sh.uniforms.uNwRim2 = s ? U.srim2 : U.rim2;
        sh.uniforms.uNwRimMul = s ? U.srimMul : U.rimMul; sh.uniforms.uNwRimK = U.rimK;
      }
      if (o.deep) { sh.uniforms.uNwDeep = U.deep; sh.uniforms.uNwDeepK = U.deepK; }
      if (o.sheer) { sh.uniforms.uNwChA0 = U.chA0; sh.uniforms.uNwChA1 = U.chA1; }
      vtxPos(sh);
      var f = sh.fragmentShader;
      var head = '#define NW_LUX\n' + GLSL_COMMON + 'uniform vec3 uNwGold; uniform vec3 uNwGoldGlow; uniform float uNwGlow; uniform float uNwGlint; uniform float uNwGoldLift;\n' +
        (o.pat ? 'uniform vec3 uNwBase; uniform vec3 uNwLace; uniform float uNwGoldRough; uniform float uNwCrush;\n' : '') +
        (o.rim ? 'uniform vec3 uNwRim; uniform vec3 uNwRim2; uniform float uNwRimMul; uniform float uNwRimK;\n' : '') +
        (o.deep ? 'uniform vec3 uNwDeep; uniform float uNwDeepK;\n' : '') +
        (o.sheer ? 'uniform float uNwChA0; uniform float uNwChA1;\n' : '');
      f = head + f;
      if (o.pat) {
        f = f.replace('#include <map_fragment>',
          'vec4 nwPat = texture2D( map, vMapUv );\nfloat nwG = smoothstep(0.08, 0.7, nwPat.r);\nfloat nwL = nwPat.g;\n' +
          'float nwCr = nwNoise3(vNwP * 4.0) * 0.65 + nwNoise3(vNwP * 11.0) * 0.35;\n' +
          (o.silk ? 'vec3 nwB = uNwBase * (0.97 + 0.06 * nwCr);\n'           // 丝绸是顺滑的，不要丝绒的压绒斑
            : 'vec3 nwB = uNwBase * mix(1.0, 0.74 + 0.5 * nwCr, uNwCrush);\n') +
          'nwB = mix(nwB, uNwLace, nwL * 0.85);\n' +
          'diffuseColor.rgb = mix(nwB, uNwGold, nwG);\n');
        f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, uNwGoldRough, nwG);\n');
        f = f.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 1.0, nwG);\n');
        f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' +
          '#ifdef USE_SHEEN\nmaterial.sheenColor *= 1.0 - nwG;\n#endif\n#ifdef USE_IRIDESCENCE\nmaterial.iridescence *= 1.0 - nwG;\n#endif\n');
      } else {
        f = f.replace('#include <map_fragment>', '#include <map_fragment>\nfloat nwG = ' + (o.solid ? '1.0' : '0.0') + ';\n');
      }
      f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' +
        'float nwFr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);\n' +
        'totalEmissiveRadiance += uNwGoldGlow * nwG * (1.0 - 0.6 * nwAo) * (uNwGlow + nwGlint(vNwP) * uNwGlint * 2.2 + nwSpark(vNwP) * 1.6 * uNwGlint);\n' +
        // 浅色款的金线垫一点底亮：细小的金点反射到环境图的暗处时，在白丝绒上会像脏点
        'totalEmissiveRadiance += uNwGold * nwG * uNwGoldLift;\n' +
        // 丝绒：正对镜头的地方压深、更浓（中心深邃），往边缘回到原色
        (o.deep ? 'diffuseColor.rgb *= mix(vec3(1.0), mix(uNwDeep, vec3(1.0), smoothstep(0.1, 0.86, nwFr)), (1.0 - nwG) * uNwDeepK);\n' : '') +
        // 边缘双色柔光：两种颜色沿身体和视角缓慢流动（贝母偏光），缝隙里弱
        (o.rim ? 'vec3 nwRc = mix(uNwRim, uNwRim2, 0.5 + 0.5 * sin(nwFr * 5.0 + vNwP.y * 2.3 + vNwP.x * 1.7 + uNwT * 0.35));\n' +
          'totalEmissiveRadiance += nwRc * pow(nwFr, 1.9) * (1.0 - nwG) * uNwRimK * uNwRimMul * (1.0 - 0.75 * nwAo);\n' : '') +
        (o.sheer ? 'diffuseColor.a *= mix(mix(uNwChA0, uNwChA1, pow(nwFr, 1.3)), 1.0, nwG);\n' : ''));
      sh.fragmentShader = f;
    });
  }
  // 斗篷 / 裙摆：aSway = (往外方向 x, z, 摆幅, 相位)。摆幅 ≥ 0 是斗篷（0 肩线 → 1 下摆），< 0 是裙子（腰 0 → 下摆 -0.55）。
  //   平时轻摆；0.10.177 起按运动 uniform 变形（全在顶点着色器里，CPU 只算几个弹簧标量，不碰顶点）：
  //   - 奔跑：斗篷绕肩线（y 3.62）向后扬起，越往下角度越大（下摆约 0.48 rad ≈ 27°），往外撑开一点，再叠一道往下走的丝绸波纹；
  //            裙子只有后半片绕腰线轻轻扬起，前片不动、不往里收（不会压到腿上）；
  //   - 换道：下摆和金流苏往运动反方向甩，弹簧回弹时反甩；
  //   - 空中：上升时斗篷下摆收拢，下落时鼓起上扬；落地轻弹。
  //   衬裙和薄纱在同一高度、同一方向上的位移完全相同，两层之间的间距不变。
  function sway(m) {
    return patch(m, 'naiwa-astral-sway', function (sh) {
      sh.uniforms.uKT = U.T;
      sh.uniforms.uMvRun = U.mvRun; sh.uniforms.uMvLat = U.mvLat; sh.uniforms.uMvAir = U.mvAir; sh.uniforms.uMvLand = U.mvLand; sh.uniforms.uMvPh = U.mvPh;
      var head = 'attribute vec4 aSway;\nuniform float uKT; uniform float uMvRun; uniform float uMvLat; uniform float uMvAir; uniform float uMvLand; uniform float uMvPh;\n' +
        'float nwSwCape(){ return step(0.0, aSway.z); }\n' +
        'float nwSwHc(){ return nwSwCape() > 0.5 ? abs(aSway.z) : abs(aSway.z) / 0.55; }\n' +
        'float nwSwAng(){ float hc = nwSwHc(), cape = nwSwCape();\n' +
        '  float back = cape > 0.5 ? 1.0 : clamp(-aSway.y, 0.0, 1.0);\n' +
        '  float run = uMvRun * mix(0.2, 0.48, cape) * pow(hc, 1.15);\n' +
        '  float air = clamp(uMvAir, -0.6, 1.2) * mix(0.1, 0.26, cape) * hc;\n' +
        '  return (run + air) * back; }\n' +
        'vec2 nwRotYZ(vec2 d, float a){ float c = cos(a), s = sin(a); return vec2(d.x * c - d.y * s, d.x * s + d.y * c); }\n';
      var v = sh.vertexShader.replace('#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nfloat nwAng = nwSwAng();\nobjectNormal.yz = nwRotYZ(objectNormal.yz, nwAng);\n');
      v = v.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n{ float hk = abs(aSway.z), cape = nwSwCape(), hc = nwSwHc(), k = hk * hk;\n' +
        '  float calm = 1.0 - 0.6 * uMvRun;\n' +
        '  float w = 0.036 * sin(uKT * 1.5 + aSway.w * 11.0) + 0.022 * sin(uKT * 0.83 + aSway.w * 4.0 + 1.3);\n' +
        '  transformed.xz += aSway.xy * (k * w * calm);\n  transformed.y += k * 0.014 * sin(uKT * 1.15 + aSway.w * 7.0) * calm;\n' +
        '  vec2 piv = cape > 0.5 ? vec2(3.62, 0.05) : vec2(2.7, 0.05);\n' +
        '  transformed.yz = piv + nwRotYZ(transformed.yz - piv, nwAng);\n' +
        '  float wv = sin(hc * 8.0 - uMvPh + aSway.w * 12.566);\n' +
        '  if (cape < 0.5) wv = 0.5 + 0.5 * wv;\n' +
        '  transformed.xz += aSway.xy * (uMvRun * hc * (0.07 * cape + mix(0.01, 0.05, cape) * wv));\n' +
        '  transformed.y += uMvRun * mix(0.006, 0.035, cape) * hc * sin(hc * 6.0 - uMvPh * 1.3 + aSway.w * 25.13);\n' +
        '  transformed.x -= uMvLat * mix(0.07, 0.36, cape) * pow(hc, 1.4);\n' +
        '  float air = clamp(uMvAir, -0.6, 1.2);\n' +
        '  transformed.xz += aSway.xy * (hc * (air > 0.0 ? air * mix(0.05, 0.12, cape) : air * 0.05 * cape));\n' +
        '  transformed.y += uMvLand * mix(0.03, 0.14, cape) * hc; }');
      sh.vertexShader = head + v;
    });
  }
  // 帽尖（0.10.177）：落地 Q 弹、跑动时往后拖一点、换道时往外甩。只动 y > 4.85 的帽尖部分（帽檐、帽带都在 4.7 以下，
  //   帽尖挂钩 y≈4.95 几乎不动，星滴宝石照样挂在上面）。帽子、帽上的金线 / 金叶 / 珍珠共用这一段（别处的金子坐标都低于 4.85 或以自己为原点，不受影响）
  function tipBend(m) {
    return patch(m, 'naiwa-astral-tip', function (sh) {
      sh.uniforms.uNwTip = U.tip;
      sh.vertexShader = 'uniform vec3 uNwTip;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n{ float nwTw = smoothstep(4.85, 5.6, transformed.y); transformed += uNwTip * (nwTw * sqrt(nwTw)); }');
    });
  }
  // 里子：暮光粉紫底上三道流动的极光帘（玫瑰金 / 熔金琥珀 / 粉紫），帘上有竖向光丝，加两层视差星空和会闪的十字星（只画背面）
  function liningMat(scale) {
    var m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.0, side: T.BackSide, envMap: K.env, envMapIntensity: 0.5 });
    K.mats.push(m);
    return patch(m, 'naiwa-astral-lining', function (sh) {
      sh.uniforms.uNwT = U.T; sh.uniforms.uNwPeriod = U.period;
      sh.uniforms.uLnDeep = U.lnDeep; sh.uniforms.uLnMid = U.lnMid; sh.uniforms.uLnBand = U.lnBand; sh.uniforms.uLnBand2 = U.lnBand2; sh.uniforms.uLnBand3 = U.lnBand3; sh.uniforms.uLnStar = U.lnStar;
      sh.uniforms.uLnGlow = U.lnGlow; sh.uniforms.uLnScale = { value: new T.Vector2(scale[0], scale[1]) };
      sh.vertexShader = 'varying vec2 vNwUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNwUv = uv;');
      vtxPos(sh);
      var f = GLSL_COMMON + 'varying vec2 vNwUv;\nuniform vec3 uLnDeep; uniform vec3 uLnMid; uniform vec3 uLnBand; uniform vec3 uLnBand2; uniform vec3 uLnBand3; uniform vec3 uLnStar; uniform float uLnGlow; uniform vec2 uLnScale;\n' +
        'float nwStars(vec2 p, float seed){ vec2 c = floor(p); vec2 f = fract(p) - 0.5; float h = nwHash(c + seed * 17.0);\n' +
        '  vec2 o = vec2(nwHash(c + 3.7 + seed), nwHash(c + 9.1 + seed)) - 0.5; vec2 d = f - o * 0.55;\n' +
        '  float tw = 0.55 + 0.45 * sin(uNwT * (1.3 + h * 3.0) + h * 40.0);\n' +
        '  float core = 1.0 - smoothstep(0.0, 0.07, length(d));\n' +
        '  float cx = (1.0 - smoothstep(0.0, 0.014, abs(d.x))) * (1.0 - smoothstep(0.0, 0.3, abs(d.y)));\n' +
        '  float cy = (1.0 - smoothstep(0.0, 0.014, abs(d.y))) * (1.0 - smoothstep(0.0, 0.3, abs(d.x)));\n' +
        '  return step(0.74, h) * core * tw + step(0.93, h) * (cx + cy) * tw * tw; }\n' +
        sh.fragmentShader;
      f = f.replace('#include <map_fragment>',
        'vec2 nwQ = vNwUv * uLnScale;\n' +
        'vec2 nwPar = normalize(vViewPosition).xy;\n' +
        'float nwA = nwFbm(nwQ * 0.8 + vec2(uNwT * 0.025, 0.0) + nwPar * 0.4);\n' +
        'float nwB2 = nwFbm(nwQ * 1.5 - vec2(0.0, uNwT * 0.018) + nwPar * 0.8 + 3.1);\n' +
        'vec3 nwCol = mix(uLnDeep, uLnMid, smoothstep(0.2, 0.85, nwA * 0.75 + vNwUv.y * 0.45));\n' +
        // 极光帘：每道沿 u 波动，帘上竖向光丝（像真的极光那样一条条垂下来）
        'float nwSk = 0.5 + 0.5 * sin(nwQ.x * 7.0 + nwB2 * 6.0 + uNwT * 0.28);\n' +
        'float nwSk2 = 0.5 + 0.5 * sin(nwQ.x * 12.0 - nwA * 5.0 - uNwT * 0.21 + 1.7);\n' +
        'float nwD1 = (vNwUv.y - 0.26 - 0.1 * sin(vNwUv.x * 7.0 + uNwT * 0.12 + nwB2 * 2.4)) / 0.1;\n' +
        'float nwD2 = (vNwUv.y - 0.52 - 0.12 * sin(vNwUv.x * 5.0 - uNwT * 0.09 + nwA * 2.0 + 1.3)) / 0.12;\n' +
        'float nwD3 = (vNwUv.y - 0.78 - 0.09 * sin(vNwUv.x * 9.0 + uNwT * 0.15 + nwB2 * 1.6 + 2.6)) / 0.09;\n' +
        'nwCol = mix(nwCol, uLnBand, exp(-nwD1 * nwD1) * (0.45 + 0.55 * nwSk) * 0.9);\n' +
        'nwCol = mix(nwCol, uLnBand2, exp(-nwD2 * nwD2) * (0.4 + 0.6 * nwSk2) * 0.85);\n' +
        'nwCol = mix(nwCol, uLnBand3, exp(-nwD3 * nwD3) * (0.45 + 0.55 * nwSk) * 0.8);\n' +
        'float nwSt = nwStars(nwQ * 2.2 + nwPar * 1.2, 0.0) + 0.7 * nwStars(nwQ * 3.6 + nwPar * 2.6 + vec2(uNwT * 0.01, 0.0), 1.0);\n' +
        'diffuseColor.rgb = nwCol;\n');
      f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' +
        'totalEmissiveRadiance += nwCol * uLnGlow + uLnStar * nwSt * (0.7 + uLnGlow);\n');
      sh.fragmentShader = f;
    });
  }
  // 水晶（蘑菇、弯月灯、宝石）：呼吸发光 + 边缘亮
  function crystalMat(colorU, glowU, o) {
    var m = new T.MeshPhysicalMaterial({
      color: 0xffffff, roughness: o.rough == null ? 0.08 : o.rough, metalness: 0, transparent: true, opacity: o.opacity || 0.82,
      depthWrite: !!o.depthWrite, envMap: K.env, envMapIntensity: 1.5, iridescence: o.iri || 0, iridescenceIOR: 1.35,
      iridescenceThicknessRange: [180, 520], clearcoat: 0.6, clearcoatRoughness: 0.08, side: o.side || T.FrontSide
    });
    K.mats.push(m);
    m.userData.colorU = colorU;
    return patch(m, 'naiwa-astral-crystal-' + (o.key || ''), function (sh) {
      sh.uniforms.uNwT = U.T; sh.uniforms.uNwPeriod = U.period; sh.uniforms.uCryC = colorU; sh.uniforms.uCryK = glowU;
      vtxPos(sh);
      var opal = o.key === 'opal';
      var f = GLSL_COMMON + 'uniform vec3 uCryC; uniform float uCryK;\n' +
        // 欧泊变彩：以粉蓝为主，冰蓝 → 樱粉 → 薰衣草 → 蜜桃粉循环（刻意不经过绿色）
        (opal ? 'vec3 nwOpal(float h){ h = fract(h) * 4.0; vec3 a = vec3(0.4,0.78,1.0), b = vec3(1.0,0.52,0.74), c = vec3(0.72,0.6,1.0), d = vec3(1.0,0.7,0.76);\n' +
          '  if (h < 1.0) return mix(a, b, smoothstep(0.0, 1.0, h)); if (h < 2.0) return mix(b, c, smoothstep(1.0, 2.0, h));\n' +
          '  if (h < 3.0) return mix(c, d, smoothstep(2.0, 3.0, h)); return mix(d, a, smoothstep(3.0, 4.0, h)); }\n' : '') +
        sh.fragmentShader;
      f = f.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= uCryC;\n');
      f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' +
        'float nwFr = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);\n' +
        'float nwBr = 0.62 + 0.38 * sin(uNwT * 1.35 + vNwP.x * 4.0 + vNwP.z * 3.0 + vNwP.y * 2.0);\n' +
        'totalEmissiveRadiance += uCryC * (uCryK * nwBr * (0.55 + 0.9 * nwFr) + 0.18 * pow(nwFr, 3.0));\n' +
        (opal ? 'float nwOq = nwNoise3(vNwP * 55.0 + vec3(0.0, uNwT * 0.04, 0.0));\n' +
          'vec3 nwOc = nwOpal(nwOq * 1.6 + nwFr * 0.9 + dot(normal, vec3(0.35, 0.55, 0.25)) * 0.7 + uNwT * 0.03);\n' +
          'float nwFl = smoothstep(0.5, 0.82, nwNoise3(vNwP * 130.0 + 3.0));\n' +
          'diffuseColor.rgb *= nwOc;\n' +
          'totalEmissiveRadiance += nwOc * (0.18 + 0.6 * nwFl) * (0.6 + uCryK);\n' : ''));
      sh.fragmentShader = f;
    });
  }

  // ------------------------------------------------------------ 共用 uniform（换配色只改这些值）
  var U = null;
  function makeUniforms() {
    function C() { return { value: new T.Color() }; }
    function F(v) { return { value: v }; }
    return {
      T: F(0), period: F(3.6),
      velvet: C(), silk: C(), under: C(), lace: C(), chiffon: C(), gold: C(), goldGlow: C(), crush: F(1),
      rim: C(), rim2: C(), rimMul: F(1), srim: C(), srim2: C(), srimMul: F(0.3), deep: C(), deepK: F(1), chA0: F(0.4), chA1: F(0.85),
      aoTint: C(), aoK: F(0.85), aoLo: F(0.3), aoHi: F(0.95), shTint: { value: new T.Vector3(1, 1, 1) }, shK: F(0), shLo: F(0.12), shHi: F(0.62), shLift: F(0),
      glow: F(0.04), glint: F(1), rimK: F(0.3), goldLift: F(0),
      lnDeep: C(), lnMid: C(), lnBand: C(), lnBand2: C(), lnBand3: C(), lnStar: C(), lnGlow: F(0.3),
      mushA: C(), mushB: C(), gem: C(), crystal: C(), opalC: C(),
      mushK: F(0.2), gemK: F(0.3), cryK: F(0.3),
      // 0.10.177 运动（CPU 上几个二阶弹簧的当前值）：mvRun 奔跑 0~1、mvLat 横向甩（换道，带回弹）、mvAir 空中（+ 下落鼓起 / - 上升收拢）、
      //   mvLand 落地回弹、mvPh 奔跑波纹相位；tip 帽尖偏移（绑定姿势坐标）
      mvRun: F(0), mvLat: F(0), mvAir: F(0), mvLand: F(0), mvPh: F(0), tip: { value: new T.Vector3() }
    };
  }
  // 0.10.181：换配色 = 记下现在的值 → 直接套新配色 → 再记一次 → 退回旧值，然后在 step() 里 0.3 秒渐变过去。
  //   只改 uniform 和材质的颜色 / 数值（虹彩至少 1e-4，不会从 0 变正触发重编译），不新建材质、不改宏、不设 needsUpdate。
  var TW_DUR = 0.3;
  function slots() {
    var M = K.M, out = [];
    Object.keys(U).forEach(function (k) { var v = U[k].value; if (k !== 'tip' && v && (v.isColor || v.isVector3)) out.push([U[k], 'value']); });
    ['chA0', 'chA1', 'goldLift', 'rimMul', 'crush', 'srimMul', 'deepK', 'aoK', 'shK', 'shLift'].forEach(function (k) { out.push([U[k], 'value']); });
    [M.hat, M.capelet, M.cape, M.skirt, M.chiffon, M.silk, M.frill].forEach(function (m) { out.push([m, 'sheenColor'], [m, 'iridescence']); });
    [M.silk, M.frill, M.pearl, M.gold, M.goldSway, M.goldLeaf, M.stem].forEach(function (m) { out.push([m, 'color']); });
    out.push([M.goldLeaf, 'emissive'], [K, 'nebA'], [K, 'lightCol'], [K, 'dustCol']);
    if (K.coreMat) out.push([K.coreMat, 'color']);
    if (K.nebMat) out.push([K.nebMat, 'color']);
    if (K.discMat) out.push([K.discMat, 'color']);
    K.glows.forEach(function (g) { out.push([g.material, 'color']); });
    K.flies.forEach(function (fl) { out.push([fl.mat, 'color']); });
    if (K.trailCols) out.push([K.trailCols.c, 'value'], [K.trailCols.a, 'value'], [K.trailCols.b, 'value']);
    return out.filter(function (s) { return s[0] && s[0][s[1]] != null; });
  }
  function grab(sl) { return sl.map(function (s) { var v = s[0][s[1]]; return typeof v === 'number' ? v : v.clone(); }); }
  function put(sl, vals) { sl.forEach(function (s, i) { var v = vals[i]; if (typeof v === 'number') s[0][s[1]] = v; else s[0][s[1]].copy(v); }); }
  function applyPreset(instant) {
    if (!K || !K.M) return;
    var sl = TW ? TW.sl : slots(), from = grab(sl);
    applyRaw();
    if (instant || !shownNow) { TW = null; return; }
    var to = grab(sl);
    put(sl, from);
    TW = { sl: sl, a: from, b: to, t: 0 };
  }
  function tweenStep(dt) {
    if (!TW) return;
    TW.t += dt;
    var x = Math.min(1, TW.t / TW_DUR), k = x * x * (3 - 2 * x), sl = TW.sl;
    for (var i = 0; i < sl.length; i++) {
      var a = TW.a[i], b = TW.b[i], o = sl[i][0], key = sl[i][1];
      if (typeof a === 'number') o[key] = a + (b - a) * k;
      else o[key].copy(a).lerp(b, k);
    }
    if (x >= 1) TW = null;
  }
  function applyRaw() {
    var p = PRESETS[variant] || PRESETS.prince, M = K.M;
    // 游戏不做色调映射（白色会直接顶满），白色丝绸、白丝绒压一点亮度，褶皱和荷叶边才看得出层次
    U.velvet.value.set(p.velvet).multiplyScalar(p.velvetK || 1); U.silk.value.set(p.silk).multiplyScalar(0.8); U.lace.value.set(p.lace).multiplyScalar(0.86);
    U.chiffon.value.set(p.chiffon).multiplyScalar(0.85); U.chA0.value = p.chA0; U.chA1.value = p.chA1;
    U.gold.value.set(p.gold); U.goldGlow.value.set(p.goldGlow); U.goldLift.value = p.goldLift || 0;
    U.rim.value.set(p.rim); U.rim2.value.set(p.rim2); U.rimMul.value = p.rimMul; U.crush.value = p.crush;
    U.srim.value.set(p.srim); U.srim2.value.set(p.srim2); U.srimMul.value = p.srimMul;
    // deep、aoTint 是乘数，不是颜色：按原值用（不经过 sRGB → 线性换算，否则会暗很多）
    U.deep.value.setHex(parseInt(p.deep.slice(1), 16), T.NoColorSpace); U.deepK.value = p.deepK;
    U.aoTint.value.setHex(parseInt(p.aoTint.slice(1), 16), T.NoColorSpace); U.aoK.value = p.aoK;
    U.under.value.set(p.under).multiplyScalar(p.underK || 0.72); U.shTint.value.set(p.shTint[0], p.shTint[1], p.shTint[2]); U.shK.value = p.shK; U.shLift.value = p.shLift || 0;
    U.lnDeep.value.set(p.lnDeep); U.lnMid.value.set(p.lnMid); U.lnBand.value.set(p.lnBand); U.lnBand2.value.set(p.lnBand2); U.lnBand3.value.set(p.lnBand3); U.lnStar.value.set(p.lnStar);
    U.mushA.value.set(p.mushA); U.mushB.value.set(p.mushB); U.gem.value.set(p.gem); U.crystal.value.set(p.crystal); U.opalC.value.set(p.opal);
    // 0.10.181：虹彩最少 1e-4（看不出来），星穹 / 歌剧红（0）和欧泊白金（0.7）之间切换时不跨过 0，材质版本不变、不重新编译
    [M.hat, M.capelet, M.cape].forEach(function (m) { m.sheenColor.set(p.sheen); m.iridescence = Math.max(1e-4, p.velvetIri); });
    [M.skirt, M.chiffon, M.silk, M.frill].forEach(function (m) { m.sheenColor.set(p.silkSheen); m.iridescence = Math.max(1e-4, p.silkIri); });
    M.silk.color.copy(U.silk.value); M.frill.color.copy(U.silk.value);
    M.pearl.color.set(p.pearl).multiplyScalar(0.84);
    [M.gold, M.goldSway, M.goldLeaf].forEach(function (m) { m.color.set(p.gold); });
    M.goldLeaf.emissive.set(p.goldGlow);
    M.stem.color.set(p.stem);
    if (K.coreMat) K.coreMat.color.set(p.core);
    if (K.nebMat) { K.nebMat.color.set(p.neb); K.nebA = p.nebA; }
    if (K.discMat) K.discMat.color.set(p.disc);
    K.lightCol.set(p.light);
    K.glows.forEach(function (g) { g.material.color.set(p[g.userData.key] || '#ffffff'); });
    K.flies.forEach(function (fl) { fl.mat.color.set(p.moth); });
    K.dustCol.set(p.dust);
    if (K.trailCols) { K.trailCols.c.value.set(p.trailB); K.trailCols.a.value.set(p.trailA); K.trailCols.b.value.set(p.dust); }
  }

  function makeMats() {
    var env = K.env = TX.env, M = {};                  // 0.10.181：画布贴图是全局常驻的一份（TX）
    function physical(o) { o.envMap = env; var m = new T.MeshPhysicalMaterial(o); K.mats.push(m); return m; }
    // 花纹布料：丝绒（帽子、小披肩、斗篷）和丝绸（短裙）
    function fabric(n, base, o) {
      var pat = patTex(n);
      var m = physical({
        color: 0xffffff, map: pat, bumpMap: pat, bumpScale: o.bump || 1.6, roughness: o.rough, metalness: 0,
        sheen: o.sheen, sheenColor: '#ffffff', sheenRoughness: o.sheenRough || 0.45, envMapIntensity: o.env || 1.0,
        iridescence: 0, iridescenceIOR: 1.3, iridescenceThicknessRange: [120, 420], side: o.side || T.FrontSide,
        transparent: !!o.sheer, depthWrite: !o.sheer
      });
      return lux(m, n, { pat: true, base: base, rim: o.rim || false, deep: !!o.deep, sheer: !!o.sheer, goldRough: 0.2, silk: !!o.silk, aoMul: o.aoMul, back: !!o.back });
    }
    M.hat = tipBend(fabric('hat_pat', U.velvet, { rough: 0.82, sheen: 1, rim: 'velvet', deep: true, side: T.DoubleSide }));
    M.capelet = fabric('capelet_pat', U.velvet, { rough: 0.82, sheen: 1, rim: 'velvet', deep: true });
    M.cape = sway(fabric('cape_pat', U.velvet, { rough: 0.84, sheen: 1, rim: 'velvet', deep: true }));
    // 衬裙：比领巾暗一点、带配色的淡色调（折裥的明暗才不会被顶成一片白）
    M.skirt = sway(fabric('skirt_pat', U.under, { rough: 0.42, sheen: 0.35, sheenRough: 0.34, rim: 'silk', side: T.DoubleSide, env: 0.65, bump: 1.2, silk: true, back: true }));
    // 薄纱外裙：正面透出下面的折裥衬裙，边缘浓；金线滚边和星轨不透
    M.chiffon = sway(fabric('chiffon_pat', U.chiffon, { rough: 0.45, sheen: 0.8, sheenRough: 0.3, rim: 'silk', side: T.DoubleSide, env: 0.7, bump: 0.8, silk: true, sheer: true, aoMul: 0.6, back: true }));
    // 0.10.177 固定层级：身体 < 衬裙（renderOrder 1）< 薄纱（4）< 裙摆和斗篷的金边（5）；薄纱和金边往镜头方向偏一点深度，贴得很近的地方不闪
    M.chiffon.polygonOffset = true; M.chiffon.polygonOffsetFactor = -2; M.chiffon.polygonOffsetUnits = -2;
    M.lnCapelet = liningMat([10, 1.3]);
    M.lnCape = sway(liningMat([6, 3.4]));
    M.silk = occ(physical({ color: '#ffffff', roughness: 0.36, metalness: 0, sheen: 0.5, sheenColor: '#ffffff', sheenRoughness: 0.32, envMapIntensity: 0.8,
      iridescence: 0, iridescenceIOR: 1.3, iridescenceThicknessRange: [120, 420], side: T.DoubleSide }));
    // 领巾：同一种丝绸；层次主要靠烘好的遮蔽，每层上半截再略压暗一点（偏暖奶油）
    M.frill = patch(occ(physical({ color: '#ffffff', roughness: 0.36, metalness: 0, sheen: 0.5, sheenColor: '#ffffff', sheenRoughness: 0.32, envMapIntensity: 0.8,
      iridescence: 0, iridescenceIOR: 1.3, iridescenceThicknessRange: [120, 420], side: T.DoubleSide })), 'naiwa-astral-frill', function (sh) {
      sh.vertexShader = 'varying vec2 vNwUv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvNwUv = uv;');
      sh.fragmentShader = 'varying vec2 vNwUv;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' +
        'float nwSh = smoothstep(0.04, 0.8, vNwUv.y);\n' +
        'diffuseColor.rgb *= mix(vec3(0.84, 0.8, 0.8), vec3(1.0), nwSh);\n');
    });
    // 珍珠（领结、帽带珍珠）：珠光清漆 + 一点虹彩
    M.pearl = tipBend(occ(physical({ color: '#ffffff', roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.6, sheenColor: '#ffe6f2', sheenRoughness: 0.3,
      iridescence: 0.55, iridescenceIOR: 1.4, iridescenceThicknessRange: [200, 480], envMapIntensity: 1.1 })));
    // 金：香槟金、低粗糙、强反射；整件都参与扫光和闪点
    M.gold = tipBend(lux(physical({ color: '#ffffff', metalness: 1, roughness: 0.2, envMapIntensity: 1.75, side: T.DoubleSide, clearcoat: 0.35, clearcoatRoughness: 0.1 }), 'gold', { solid: true }));
    // 裙摆、开衩、斗篷的金边：放进透明队列（不透明度 1、照样写深度），排在薄纱后面画，并往镜头方向偏一点深度
    M.goldSway = sway(lux(physical({ color: '#ffffff', metalness: 1, roughness: 0.2, envMapIntensity: 1.75, side: T.DoubleSide, clearcoat: 0.35, clearcoatRoughness: 0.1,
      transparent: true, opacity: 1, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'goldSway', { solid: true }));
    M.goldSway.forceSinglePass = true;
    M.goldLeaf = tipBend(lux(physical({ color: '#ffffff', metalness: 0.75, roughness: 0.26, envMapIntensity: 1.6, transparent: true, opacity: 0.62, depthWrite: false,
      side: T.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.12 }), 'goldLeaf', { solid: true }));
    M.opal = crystalMat(U.opalC, U.gemK, { key: 'opal', opacity: 0.96, depthWrite: true, iri: 1.0, rough: 0.12 });
    M.gem = crystalMat(U.gem, U.gemK, { key: 'gem', opacity: 0.86, depthWrite: true, iri: 0.8 });
    M.crystal = crystalMat(U.crystal, U.cryK, { key: 'lamp', opacity: 0.76, iri: 0.45 });
    M.mushA = crystalMat(U.mushA, U.mushK, { key: 'mushA', opacity: 0.86, depthWrite: true, iri: 0.25 });
    M.mushB = crystalMat(U.mushB, U.mushK, { key: 'mushB', opacity: 0.86, depthWrite: true, iri: 0.25 });
    M.stem = occ(physical({ color: '#ffffff', roughness: 0.5, sheen: 0.5, sheenColor: '#ffffff', envMapIntensity: 0.6 }));
    M.glowTex = TX.glow;
    M.starTex = TX.star;
    M.nebTex = TX.neb;
    M.discTex = TX.disc;
    // 发光程度（glowNow，0 → 1）：前一个值是小窝里的样子（白天夜里都一样克制，最多再往后挪 0.15），后一个是小院夜里的满血发光
    //   金线微亮、边缘光、星云、蘑菇、宝石、灯（蘑菇平时也自己微微亮）
    nightProp(U.glow, 'value', 0.035, 0.3);
    nightProp(U.rimK, 'value', 0.24, 0.55);
    nightProp(U.lnGlow, 'value', 0.55, 1.0);
    nightProp(U.mushK, 'value', 0.55, 1.6);
    nightProp(U.gemK, 'value', 0.26, 1.1);
    nightProp(U.cryK, 'value', 0.5, 1.25);
    nightProp(M.goldLeaf, 'emissiveIntensity', 0.1, 0.4);
    return M;
  }
  function glowSprite(key, size, dayOp, nightOp) {
    var m = new T.SpriteMaterial({ map: K.M.glowTex, color: '#ffffff', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    K.mats.push(m);
    nightProp(m, 'opacity', dayOp, nightOp);
    var s = new T.Sprite(m); s.scale.set(size, size, 1);
    s.userData.key = key;
    K.glows.push(s);
    return s;
  }
  // 星芒高光：每隔几秒亮一下、慢慢转；跟着一个随骨骼动的点（get(v) 写入世界坐标），往镜头挪一点免得埋进宝石里
  function starSpark(root, size, period, phase, get) {
    var m = new T.SpriteMaterial({ map: K.M.starTex, color: '#ffffff', transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    K.mats.push(m);
    var s = new T.Sprite(m); s.name = 'Astral star spark'; s.renderOrder = 10;
    root.add(s);
    var w = new T.Vector3(), c = new T.Vector3();
    K.tick.push(function (t, dt, still, night) {
      if (!get(w)) { s.visible = false; return; }
      s.visible = true;
      if (K.cam) { K.cam.getWorldPosition(c); c.sub(w).normalize().multiplyScalar(0.06 * model.scale.x); w.add(c); }
      root.worldToLocal(s.position.copy(w));
      var ph = still ? 0.5 : ((t / period + phase) % 1), pk = Math.exp(-Math.pow((ph - 0.5) / 0.07, 2));
      var k = still ? 0.55 : 0.25 + 0.75 * pk;
      m.opacity = k * (0.75 + 0.25 * night);
      m.rotation = still ? 0 : t * 0.4 + pk * 0.6;
      var sz = size * (0.7 + 0.5 * pk) / Math.max(1e-3, root.scale.x) * model.scale.x;
      s.scale.set(sz, sz, 1);
    });
    return s;
  }

  // ------------------------------------------------------------ 穿上
  // 0.10.181：整个“穿上”拆成很多小步，每步之前 await gate()（这一帧预算用完就等下一帧）；
  //   新建的零件一出生就藏着（hideAll），准备好（编译 + 预渲染）之前游戏画面里看不到、也不会被顺手同步编译。
  //   J = { m: 奶蛙模型, b: 它的身体 }：每一步开头 use() 一下（中间几帧里游戏可能改了全局的 model / body）
  function use(J) { model = J.m; body = J.b; }
  function hideAll() { if (!K) return; K.parts.forEach(function (p) { p.visible = false; }); K.extra.forEach(function (p) { p.visible = false; }); }
  async function build(J) {
    // anchors：挂在骨头上的组（换到小院的奶蛙时按骨头名挂过去）；follow：跟着奶蛙走的组（灯、星盘、星芒，挂在奶蛙所在的场景里）；
    // resets：换奶蛙时要清掉的跟随 / 摆动 / 地面记录
    // 0.10.177：onModel 挂在奶蛙模型上的组（弯月灯，跟着画出来的朝向走，换奶蛙时挂过去）；world 挂在场景最顶层的组（星尘轨迹、脚印，世界坐标）
    await paintAll();
    await gate(3, 'astral mats'); use(J);
    var k0 = { parts: [], extra: [], tex: [], texBy: {}, mats: [], tick: [], glows: [], flies: [], dustCol: null, cam: null,
      anchors: [], follow: [], onModel: [], world: [], resets: [], lightCol: new T.Color('#ffcf8c'), nebA: 0.45, trailCols: null, body: J.b, model: J.m };
    K = k0;
    NIGHTS = [];
    U = makeUniforms();
    var M = K.M = makeMats();
    // 遮蔽值（顶点色 → aNwOcc），一件一件做
    var gnames = Object.keys(kit.geo).sort();
    if (!kit.occ) { for (var gi = 0; gi < gnames.length; gi++) { await gate(1, 'astral occ'); occOf(kit.geo[gnames[gi]]); } kit.occ = true; }
    setProg(0.1);
    use(J);
    var gBody = await binsOf(J.b), near = await nearGrid(J.b.geometry);
    await gate(3, 'astral table');
    var tabBody = table(gBody, 4.0, 0, { blur: 3 });
    await gate(3, 'astral table');
    var tabFit = table(gBody, 4.0, 1.0, { fit: true, blur: 3 });
    function refAt(y, th, tab) { var p = at(y, th, R(tab, y, th) * 0.96); return near(p[0], p[1], p[2]); }
    await gate(1, 'astral refs');
    var hatRef = near(0, 4.62, 0.25), broochRef = refAt(3.86, 0, tabBody);
    setProg(0.18);
    async function refsOf(geo, rule) {
      var p = geo.attributes.position, n = p.count, refs = new Int32Array(n);
      var sw = rule === 'cloak' || rule === 'skirt' ? new Float32Array(n * 4) : null;
      await W.loop(JP, n, function (i) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i), th = Math.atan2(x, z - AX);
        if (rule === 'cloak') {                         // 斗篷下摆跟着腰部以上的身体走，不跟腿
          refs[i] = refAt(Math.max(y, 1.75), th, tabBody);
          var h = clamp((3.62 - y) / 3.42, 0, 1);
          sw[i * 4] = Math.sin(th); sw[i * 4 + 1] = Math.cos(th); sw[i * 4 + 2] = h; sw[i * 4 + 3] = th / TAU + 0.5;
        } else if (rule === 'skirt') {
          refs[i] = refAt(Math.max(y, 1.7), th, tabBody);
          // 裙子写负数（着色器靠正负分斗篷 / 裙子）；腰线以上是 0，在着色器里算作斗篷的 0，所有位移都乘 hc = 0，等于不动
          var hs = clamp((2.7 - y) / 1.2, 0, 1) * 0.55;
          sw[i * 4] = Math.sin(th); sw[i * 4 + 1] = Math.cos(th); sw[i * 4 + 2] = -hs; sw[i * 4 + 3] = th / TAU + 0.5;
        } else if (rule === 'capelet' || rule === 'collar') refs[i] = refAt(Math.max(y, 3.0), th, tabBody);
        else if (rule === 'jabot') refs[i] = refAt(y, th, tabFit);
        else if (rule === 'hat') refs[i] = hatRef;
        else refs[i] = broochRef;
      }, 'astral refs');
      if (sw) geo.setAttribute('aSway', new T.BufferAttribute(sw, 4));
      return refs;
    }
    var MAT = {
      hat: [M.hat], capelet: [M.capelet, M.lnCapelet], cape: [M.cape, M.lnCape], skirt: [M.skirt], chiffon: [M.chiffon], silk: [M.silk],
      pearl: [M.pearl], gold: [M.gold], goldleaf: [M.goldLeaf], opal: [M.opal]
    };
    // 常驻以后不会再重建，衣服网格直接用加载来的那份（以前每次穿上都 clone 一份）
    for (var ni = 0; ni < gnames.length; ni++) {
      var name = gnames[ni], mm = /^K_([a-z]+)__([a-zA-Z]+)$/.exec(name);
      if (!mm || mm[1] === 'lamp' || mm[1] === 'ring' || mm[1] === 'charm' || mm[1] === 'cuff' || !MAT[mm[2]]) continue;
      var rule = mm[1], geo = kit.geo[name];
      var mats = (rule === 'cloak' || rule === 'skirt') && mm[2] === 'gold' ? [M.goldSway] : rule === 'jabot' && mm[2] === 'silk' ? [M.frill] : MAT[mm[2]];
      use(J);
      var refs = await refsOf(geo, rule);
      use(J);
      await skinGeo(geo, refs);
      await gate(1, 'astral part'); use(J);
      mats.forEach(function (mat, i) {
        var part = skinned(geo, mat, name.slice(2) + (i ? ' lining' : ''));
        // 小院里投影子的只有大件（帽子、小披肩、斗篷、裙子），金边、里子和小零件不投，省一点
        part.userData.nwShadow = !i && /^(hat__hat|capelet__capelet|cloak__cape|skirt__skirt|skirt__chiffon)$/.test(name.slice(2));
        if (mm[2] === 'chiffon') part.renderOrder = 4;            // 薄纱在衬裙和小窝窗户光层（3）之后画
        else if (rule === 'skirt' && mm[2] === 'skirt') part.renderOrder = 1;   // 衬裙在身体之后
        else if (mat === M.goldSway) part.renderOrder = 5;        // 裙摆 / 斗篷金边在薄纱之后
        if (rule === 'brooch' && mm[2] === 'opal') K.opalPart = part;
      });
      setProg(0.18 + 0.4 * (ni + 1) / gnames.length);
    }
    await gate(3, 'astral extras'); use(J);
    var sparks = new T.Group(); sparks.name = 'Astral sparks'; model.parent.add(sparks); K.extra.push(sparks); K.follow.push(sparks);
    buildTrails(M); hideAll();
    await gate(3, 'astral charm'); use(J);
    buildCharm(M, sparks); hideAll();
    await gate(4, 'astral lamp'); use(J);
    buildLamp(M); hideAll();
    await gate(4, 'astral ring'); use(J);
    buildRing(M); hideAll();
    await gate(3, 'astral cuff'); use(J);
    buildCuff(M); hideAll();
    // 挂在奶蛙身上的零件（灯、骨头上的挂件）不参与点选：游戏点奶蛙时用射线检测，灯的大光晕不能算成点到奶蛙
    K.onModel.concat(K.anchors.map(function (a) { return a.g; })).forEach(noRay);
    // 胸针欧泊上的星芒：跟着胸针所在的骨骼动
    if (K.opalPart && K.opalPart.applyBoneTransform) {
      var op = K.opalPart;
      starSpark(sparks, 0.3, 2.8, 0.15, function (w) {
        if (!op.visible) return false;
        w.set(OPAL_AT[0], OPAL_AT[1], OPAL_AT[2]);
        op.applyBoneTransform(0, w);
        w.applyMatrix4(op.matrixWorld);
        return true;
      });
    }
    // 不是 Blender 导出的网格，如果用了带遮蔽的材质，补一条全 0 的遮蔽值
    K.parts.concat(K.extra).forEach(function (o) {
      o.traverse(function (x) {
        var mt = x.material;
        if (x.geometry && mt && !Array.isArray(mt) && mt.userData && mt.userData.nwOcc) occZero(x.geometry);
      });
    });
    gl1Skin();
    applyPreset(true);
    // 常驻：网格做好标记（寻宝复制奶蛙后清理时不会把它们当成自己的去销毁）；藏着的时候不参与点选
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
    say('built', K.parts.length + ' parts, ' + variant);
  }
  function gl1Skin() {
    if (!window.__NAIWA_WEBGL1__) return;
    var size = Math.max(4, Math.ceil(Math.sqrt(body.skeleton.bones.length * 4) / 4) * 4);
    var done = new Set();
    K.parts.forEach(function (m) {
      var mat = m.material;
      if (!mat || done.has(mat) || mat.userData.naiwaBoneTextureSize === size) return;
      done.add(mat);
      patch(mat, 'naiwa-astral-gl1-' + size, function (sh, r) {
        if (r && r.capabilities && r.capabilities.isWebGL2) return;
        sh.vertexShader = sh.vertexShader.replace('#include <skinning_pars_vertex>',
          '#ifdef USE_SKINNING\nuniform mat4 bindMatrix;\nuniform mat4 bindMatrixInverse;\nuniform highp sampler2D boneTexture;\n' +
          'mat4 getBoneMatrix(const in float i){ float size=' + size.toFixed(1) + '; float j=i*4.0; float x=mod(j,size); float y=floor(j/size);\n' +
          ' vec4 a=texture2D(boneTexture,(vec2(x+0.5,y+0.5))/size); vec4 b=texture2D(boneTexture,(vec2(x+1.5,y+0.5))/size);\n' +
          ' vec4 c=texture2D(boneTexture,(vec2(x+2.5,y+0.5))/size); vec4 d=texture2D(boneTexture,(vec2(x+3.5,y+0.5))/size); return mat4(a,b,c,d); }\n#endif\n');
      });
      mat.userData.naiwaBoneTextureSize = size;
      mat.needsUpdate = true;
    });
  }
  function boneGroup(name) {
    var sk = body.skeleton, i = sk.bones.findIndex(function (b) { return b.name === name; });
    if (i < 0) return null;
    var g = new T.Group();
    g.name = 'Astral anchor ' + name;
    g.applyMatrix4(sk.boneInverses[i]);
    sk.bones[i].add(g);
    K.extra.push(g); K.anchors.push({ g: g, bone: name });
    return g;
  }

  // 帽尖的星星水滴宝石：挂在头骨上，跟着头的动作晃，平时轻轻摆
  // 挂点在 Blender 导出时打印（origin(gltf) charm …）；胸针欧泊中心同样（opal(gltf) …）
  var CHARM_HOOK = [-0.8354, 4.9531, -0.057];
  var OPAL_AT = [0.035, 3.87, 1.0765];
  function buildCharm(M, sparks) {
    var head = boneGroup('Head');
    if (!head) return;
    var pivot = new T.Group(); pivot.position.set(CHARM_HOOK[0], CHARM_HOOK[1], CHARM_HOOK[2]); head.add(pivot);
    [['gem', M.gem], ['gold', M.gold]].forEach(function (a) {
      var g = kit.geo['K_charm__' + a[0]];
      if (g) { var m = new T.Mesh(g, a[1]); m.renderOrder = a[0] === 'gem' ? 2 : 0; pivot.add(m); }
    });
    var gl = glowSprite('gemGlow', 0.55, 0.12, 0.85); gl.position.set(0, -0.27, 0); pivot.add(gl);
    pendulum(pivot, 0.05, 2.2);
    // 0.10.177：落地时星滴 Q 弹（跟着落地弹簧先压扁再拉长，几下就停）
    K.tick.push(function (t, dt, still) {
      var L = still ? 0 : clamp(SPR.land.x, -1, 1);
      pivot.scale.set(1 - 0.14 * L, 1 + 0.22 * L, 1 - 0.14 * L);
    });
    if (sparks) starSpark(sparks, 0.26, 3.7, 0.6, function (w) { pivot.updateWorldMatrix(true, false); pivot.localToWorld(w.set(0.03, -0.24, 0.04)); return true; });
  }
  // 左手腕细金星星手环（0.10.177，Blender 做的，以手腕中心为原点）：挂在手骨上，跟着手走。和弯月灯不在同一边，平衡画面
  var CUFF = { bone: 'Hand_L', at: [-0.7919, 2.5067, 0.9791] };
  function buildCuff(M) {
    var g = boneGroup(CUFF.bone);
    if (!g) return;
    var piv = new T.Group(); piv.name = 'Astral cuff'; piv.position.set(CUFF.at[0], CUFF.at[1], CUFF.at[2]); g.add(piv);
    ['gold', 'goldleaf'].forEach(function (k) {
      var geo = kit.geo['K_cuff__' + k];
      if (geo) piv.add(new T.Mesh(geo, M.gold));                  // 小星星也用实心金（金叶材质是半透明的，太淡）
    });
  }
  function noRay(o) { o.traverse(function (x) { x.raycast = function () {}; }); }
  // 摆：始终往下垂（跟着奶蛙整体朝向），身体一动就晃一晃
  function pendulum(pivot, idle, freq) {
    var q1 = new T.Quaternion(), q2 = new T.Quaternion(), qs = new T.Quaternion(), e = new T.Euler(), wp = new T.Vector3(), lp = new T.Vector3(), vel = new T.Vector3(), acc = new T.Vector3(), inv = new T.Quaternion(), v = new T.Vector3();
    var sw = { x: 0, z: 0, vx: 0, vz: 0, has: false };
    K.resets.push(function () { sw.has = false; sw.x = sw.z = sw.vx = sw.vz = 0; });
    K.tick.push(function (t, dt, still) {
      dt = Math.min(0.05, Math.max(0.001, dt));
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
        var k2 = 6 * freq * freq, d = 2.6, g = 0.012;
        sw.vx += (-k2 * sw.x - d * sw.vx + clamp(acc.z, -40, 40) * g) * dt;
        sw.vz += (-k2 * sw.z - d * sw.vz - clamp(acc.x, -40, 40) * g) * dt;
        sw.x = clamp(sw.x + sw.vx * dt, -0.7, 0.7); sw.z = clamp(sw.z + sw.vz * dt, -0.7, 0.7);
      }
      e.set(sw.x + (still ? 0 : Math.sin(t * 1.3) * idle * 0.6), 0, sw.z + (still ? 0 : Math.sin(t * 0.9 + 1) * idle));
      qs.setFromEuler(e);
      pivot.parent.getWorldQuaternion(q1);
      pivot.quaternion.copy(q1.invert()).multiply(q2).multiply(qs);
    });
  }

  // 跟随：弯月灯跟着奶蛙（位置、朝向、大小），慢半拍；苔藓圈贴地
  var tmpQ = null, tmpE = null;
  function modelYaw() {
    tmpE.setFromQuaternion(model.quaternion, 'YXZ');
    return tmpE.y;
  }
  // 粒子（金粉、星光微粒）：每颗有大小、透明度和颜色种类（0 金粉色、1 蘑菇青、2 蘑菇琥珀）
  //   cols（0.10.177，可选）：{ c, a, b } 三种颜色的 uniform，换掉默认的金粉 / 蘑菇色
  function particles(root, N, tex, name, cols) {
    var pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), kind = new Float32Array(N);
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new T.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new T.BufferAttribute(alpha, 1));
    geo.setAttribute('aKind', new T.BufferAttribute(kind, 1));
    var mat = new T.ShaderMaterial({
      uniforms: { uMap: { value: tex }, uC: cols ? cols.c : { value: K.dustCol }, uA: cols ? cols.a : U.mushA, uB: cols ? cols.b : U.mushB },
      vertexShader: 'attribute float aSize; attribute float aAlpha; attribute float aKind; varying float vA; varying float vK;\n' +
        'void main(){ vA = aAlpha; vK = aKind; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * 400.0 / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D uMap; uniform vec3 uC; uniform vec3 uA; uniform vec3 uB; varying float vA; varying float vK;\n' +
        'void main(){ vec4 t = texture2D(uMap, gl_PointCoord); vec3 c = vK < 0.5 ? uC : (vK < 1.5 ? uA : uB); gl_FragColor = vec4(c * t.a * vA, 1.0); }',
      transparent: true, depthWrite: false, blending: T.AdditiveBlending
    });
    K.mats.push(mat);
    var pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.name = name; pts.renderOrder = 10;
    root.add(pts);
    return { pos: pos, size: size, alpha: alpha, kind: kind, flush: function () {
      geo.attributes.position.needsUpdate = true; geo.attributes.aSize.needsUpdate = true; geo.attributes.aAlpha.needsUpdate = true;
    }, mark: function () { geo.attributes.aKind.needsUpdate = true; } };
  }
  // 弯月灯在右肩外侧偏前（0.10.175：往外、往前挪一点、略低，不和帽檐挤在一起；太往前的话侧面看会挡在脸前）。和 Blender 预览里的 LAMP_C 一致
  var LAMP_AT = [1.7, 3.84, 0.32];
  // 星云中心：月牙内弧和下角垂着的水晶吊坠之间（灯的局部坐标；月牙镂空处的圆心约在 (0.10, 0.07)，吊坠从 (0.25, -0.1) 垂到 -0.3）
  var NEB_AT = [0.13, -0.05];
  // 星云里几颗微弱闪烁的小星芒：[x, y, 大小, 相位]，都在月牙镂空处和吊坠旁边，不压在水晶上
  var LAMP_STARS = [[0.14, 0.11, 0.12, 0.0], [0.21, -0.01, 0.09, 0.37], [0.05, -0.1, 0.08, 0.62], [0.36, -0.2, 0.1, 0.81], [0.33, 0.13, 0.07, 0.18]];
  // 0.10.177：灯挂在奶蛙模型上（以前在场景里按奶蛙的位置和朝向弹簧跟随；奶蛙画出来的朝向和逻辑朝向不一样时——比如转身平滑——灯会跑到胸前）。
  //   现在：目标点 = LAMP_AT 跟着胸骨起伏（70%），再按奶蛙在自己坐标里的速度往后落 0.12 秒（一阶阻尼）；
  //   最后夹在右肩外侧的安全区里（x ≥ 1.38、z ≤ 0.62），无论怎么转身、跑、甩，都到不了脸前。
  var LAMP_TAU = 0.12;
  function buildLamp(M) {
    var root = new T.Group(); root.name = 'Astral lamp follow';
    model.add(root); K.extra.push(root); K.onModel.push(root);
    var lamp = new T.Group(); lamp.position.set(LAMP_AT[0], LAMP_AT[1], LAMP_AT[2]); root.add(lamp);
    var bob = new T.Group(); lamp.add(bob);
    [['crystal', M.crystal, 8], ['gold', M.gold, 0], ['goldleaf', M.goldLeaf, 9], ['core', null, 1]].forEach(function (a) {
      var g = kit.geo['K_lamp__' + a[0]];
      if (!g) return;
      var mat = a[1];
      if (!mat) { mat = K.coreMat = new T.MeshBasicMaterial({ color: '#ffc65a' }); K.mats.push(mat); }
      var m = new T.Mesh(g, mat); m.renderOrder = a[2]; bob.add(m);
    });
    // 灯芯在月牙内侧（Blender 里绕深度轴转 -35° 后往左 0.2；Blender 的 z 是这里的 y）
    var core = new T.Vector3(-0.2 * Math.cos(35 * Math.PI / 180), -0.2 * Math.sin(35 * Math.PI / 180), 0);
    // 暮色星云（0.10.175，代替一层层半透明暗球）：一张始终面向镜头的高斯贴片，普通混合，中心浓度按配色（0.33 ~ 0.45），四周无痕羽化到 0；
    //   放在月牙后面一点（离镜头更远），把亮窗压下去一点，镂空的水晶月牙和吊坠才看得清
    var nm = K.nebMat = new T.SpriteMaterial({ map: M.nebTex, color: '#ffffff', transparent: true, depthWrite: false, fog: false });
    K.mats.push(nm);
    var neb = new T.Sprite(nm); neb.name = 'Astral lamp nebula'; neb.renderOrder = 6; neb.scale.set(1.1, 1.1, 1); bob.add(neb);
    var nebAt = new T.Vector3(NEB_AT[0], NEB_AT[1], 0);
    // 灯芯一小团暖金柔光（室内克制）；外面一大圈很淡的暖光（灯照亮了周围），只在小院夜里出来
    var g0 = glowSprite('core', 0.46, 0.4, 1.0); g0.position.copy(core); g0.renderOrder = 7; bob.add(g0);
    var g2 = glowSprite('light', 2.6, 0.0, 0.3); g2.position.copy(core); g2.renderOrder = 7; bob.add(g2);
    // 星云里的小星芒：各自隔几秒亮一下
    var stars = LAMP_STARS.map(function (a) {
      var m = new T.SpriteMaterial({ map: M.starTex, color: '#fff1d6', transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
      K.mats.push(m);
      var s = new T.Sprite(m); s.name = 'Astral lamp twinkle'; s.renderOrder = 10; s.position.set(a[0], a[1], 0.02); bob.add(s);
      return { s: s, m: m, size: a[2], ph: a[3] };
    });
    // 0.10.177：两只半透明发光小月蛾绕灯慢慢飞（代替原来三只小蝶）：前翅圆、后翅拖一条长尾，翅上一圈淡淡的眼斑；
    //   颜色按配色（星穹冰蓝 / 歌剧红暖琥珀 / 欧泊粉紫），翅膀轻扇、身体呼吸般上下浮。
    var mothTex = TX.moth;
    for (var k = 0; k < 2; k++) {
      var mat = new T.MeshBasicMaterial({ map: mothTex, transparent: true, opacity: 0.82, depthWrite: false, side: T.DoubleSide, color: '#ffffff', fog: false });
      K.mats.push(mat);
      var fly = new T.Group(), wings = [];
      for (var s = -1; s <= 1; s += 2) {               // 翅膀平放（XZ 平面），绕身体（z 轴）上下扇；贴图左边是翅根
        var hinge = new T.Group();
        var pl = new T.Mesh(new T.PlaneGeometry(0.24, 0.24), mat);
        pl.rotation.x = -Math.PI / 2; pl.position.x = s * 0.115; pl.scale.x = s; pl.renderOrder = 7;
        hinge.add(pl); fly.add(hinge); wings.push(hinge);
      }
      var bodyM = new T.Mesh(new T.CapsuleGeometry(0.011, 0.06, 3, 6), M.gold); bodyM.rotation.x = Math.PI / 2; fly.add(bodyM);
      var fg = glowSprite('mothGlow', 0.34, 0.26, 0.75); fg.renderOrder = 7; fly.add(fg);
      fly.scale.setScalar(k ? 0.86 : 1);
      lamp.add(fly);
      K.flies.push({ g: fly, wings: wings, mat: mat, glow: fg, ph: k * Math.PI, r: [0.44, 0.36][k], h: [0.12, -0.12][k], w: [0.55, -0.7][k], fl: [1.5, 1.8][k] });
    }
    // 金粉：从灯芯往上飘
    K.dustCol = new T.Color('#ffe7a8');
    var N = 14, rnd = rng(173), P = particles(lamp, N, M.glowTex, 'Astral gold dust');
    var dust = [];
    for (var i = 0; i < N; i++) dust.push({ a: rnd() * TAU, r: 0.05 + rnd() * 0.28, sp: 0.18 + rnd() * 0.25, ph: rnd(), s: 0.5 + rnd() * 0.7, h: 0.9 });
    var chest = boneGroup('Chest'), base = new T.Vector3(), cp = new T.Vector3(), inv = new T.Matrix4(), off = new T.Vector3(), offT = new T.Vector3();
    var wl = new T.Vector3(), wc = new T.Vector3(), wq = new T.Vector3();
    K.lampCore = function (v) { return bob.localToWorld(v.copy(core)); };
    K.resets.push(function () { off.set(0, 0, 0); });
    K.tick.push(function (t, dt, still, glow) {
      base.set(LAMP_AT[0], LAMP_AT[1], LAMP_AT[2]);
      if (chest && !still) {                            // 胸骨起伏（呼吸、跑动）：换到奶蛙自己的坐标里，取 70%
        chest.updateWorldMatrix(true, false);
        chest.localToWorld(cp.set(LAMP_AT[0], LAMP_AT[1], LAMP_AT[2]));
        cp.applyMatrix4(inv.copy(model.matrixWorld).invert());
        base.lerp(cp, 0.7);
      }
      if (still) off.set(0, 0, 0);
      else {                                            // 一阶阻尼：匀速移动时落后 速度 × 0.12 秒
        offT.copy(MS.vLocal).multiplyScalar(-LAMP_TAU);
        if (offT.length() > 0.9) offT.setLength(0.9);
        off.lerp(offT, 1 - Math.exp(-dt / LAMP_TAU));
      }
      lamp.position.copy(base).add(off);
      lamp.position.x = Math.max(1.38, lamp.position.x);
      lamp.position.z = clamp(lamp.position.z, -1.1, 0.62);
      lamp.position.y = clamp(lamp.position.y, LAMP_AT[1] - 0.55, LAMP_AT[1] + 0.45);
      lamp.rotation.set(0, 0, still ? 0 : clamp(-SPR.lat.x * 0.18, -0.3, 0.3));   // 换道时灯绕自己轻轻荡一下
      // 漂浮：上下浮动 + 轻轻转
      bob.position.y = still ? 0 : Math.sin(t * 1.1) * 0.06;
      bob.rotation.set(still ? 0 : Math.sin(t * 0.7) * 0.06, still ? 0 : Math.sin(t * 0.45) * 0.25, still ? 0 : Math.sin(t * 0.9 + 1) * 0.05);
      // 星云：从中心往远离镜头的方向挪 0.3（世界坐标算好再换回灯的局部坐标）
      root.updateMatrixWorld(true);
      var ws = worldScale();
      if (K.cam) {
        bob.localToWorld(wl.copy(nebAt));
        K.cam.getWorldPosition(wc);
        wc.sub(wl).normalize().multiplyScalar(-0.3 * ws);
        bob.worldToLocal(neb.position.copy(wl).add(wc));
      } else neb.position.set(nebAt.x, nebAt.y, -0.3);
      nm.opacity = K.nebA * (1 - 0.25 * glow);                  // 小院夜里背景本来就暗，星云淡一点，暖光为主
      for (var j = 0; j < stars.length; j++) {
        var st = stars[j], ph = still ? 0.5 : ((t / (3.1 + j * 0.45) + st.ph) % 1), pk = Math.exp(-Math.pow((ph - 0.5) / 0.09, 2));
        st.m.opacity = (still ? 0.35 : 0.12 + 0.5 * pk) * (0.75 + 0.25 * glow);
        st.m.rotation = still ? 0 : t * 0.3 + j;
        var sz = st.size * (0.75 + 0.45 * pk); st.s.scale.set(sz, sz, 1);
      }
      // 小院夜里：灯真的照亮周围（town.js 预先放好的一盏点光，这里只挪位置、调亮度；不在小院时 town 会把它关掉）
      if (Y.on && Y.light) {
        bob.localToWorld(wq.copy(core));
        Y.light.position.copy(wq); Y.light.color.copy(K.lightCol);
        Y.light.distance = 7 * ws; Y.light.intensity = glow * 2.6;
      }
      // 小月蛾：绕灯慢慢飞，翅膀轻扇（每秒一两下），身体像呼吸一样上下浮，光晕跟着一明一暗
      K.flies.forEach(function (fl) {
        var a = fl.ph + (still ? 0 : t * fl.w);
        var br = still ? 0 : Math.sin(t * 1.25 + fl.ph * 1.7);
        var x = Math.cos(a) * fl.r, z = Math.sin(a) * fl.r * 0.8, y = fl.h + (still ? 0 : br * 0.07 + Math.sin(a * 2) * 0.03);
        fl.g.position.set(core.x + x, core.y + y, z);
        fl.g.rotation.set(0.25 + (still ? 0 : br * 0.08), -a + (fl.w > 0 ? 0 : Math.PI), (fl.w > 0 ? -1 : 1) * 0.2);
        var flap = still ? 0.35 : 0.12 + 0.8 * (0.5 + 0.5 * Math.sin(t * TAU * fl.fl + fl.ph));
        fl.wings[0].rotation.z = -flap; fl.wings[1].rotation.z = flap;
        var gs = 0.34 * (0.85 + 0.15 * br); fl.glow.scale.set(gs, gs, 1);
      });
      // 金粉
      for (var i = 0; i < N; i++) {
        var d = dust[i], life = still ? 0.5 : (d.ph + t * d.sp / d.h) % 1;
        var aa = d.a + life * 1.5;
        P.pos[i * 3] = core.x + Math.cos(aa) * d.r; P.pos[i * 3 + 1] = core.y - 0.1 + life * d.h; P.pos[i * 3 + 2] = Math.sin(aa) * d.r;
        P.size[i] = 0.07 * d.s;
        P.alpha[i] = Math.sin(Math.PI * life) * (0.45 + 0.55 * glow);
      }
      P.flush();
    });
  }
  // ------------------------------------------------------------ 0.10.177 世界坐标里的星尘
  //   弯月灯移动时拖出的细碎金星尘轨迹 + 跑跳时每一步冰蓝 / 香槟金的星尘脚印（落地时脚边一圈）。
  //   挂在场景最顶层，留在原地慢慢飘散；跑酷里世界往镜头方向滚，粒子跟着地面一起往后退（MS.drift，世界单位/秒）。
  //   一共 120 颗，CPU 只更新这 120 个点。
  var TRAIL_N = 120;
  function topOf(o) { while (o && o.parent) o = o.parent; return o; }
  var _ws = null;
  function worldScale() { if (!_ws) _ws = new T.Vector3(); model.getWorldScale(_ws); return Math.abs(_ws.x) || 1; }
  function buildTrails(M) {
    var g = new T.Group(); g.name = 'Astral trails';
    topOf(model).add(g); K.extra.push(g); K.world.push(g);
    var cols = K.trailCols = { c: { value: new T.Color('#ffe3a0') }, a: { value: new T.Color('#a8e6ff') }, b: { value: new T.Color('#ffe7a8') } };
    var P = particles(g, TRAIL_N, M.glowTex, 'Astral stardust trail', cols);
    var L = [], rnd = rng(1771), next = 0, acc = 0, feet = null;
    for (var i = 0; i < TRAIL_N; i++) L.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, s: 0 });
    var v = new T.Vector3(), w = new T.Vector3(), inv = new T.Matrix4();
    function emit(x, y, z, vx, vy, vz, kind, size, life) {
      var p = L[next], j = next; next = (next + 1) % TRAIL_N;
      P.pos[j * 3] = x; P.pos[j * 3 + 1] = y; P.pos[j * 3 + 2] = z;
      p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; p.s = size;
      P.kind[j] = kind; P.mark();
    }
    function burst(x, y, z, n, ws, ring) {
      for (var k = 0; k < n; k++) {
        var a = ring ? TAU * k / n + rnd() * 0.4 : rnd() * TAU, sp = (ring ? 0.9 : 0.35) + rnd() * 0.45;
        emit(x + Math.cos(a) * 0.12 * ws, y, z + Math.sin(a) * 0.12 * ws, Math.cos(a) * sp * ws, (0.3 + rnd() * 0.55) * ws, Math.sin(a) * sp * ws,
          k % 5 < 3 ? 1 : 0, (0.05 + rnd() * 0.045) * ws, 0.55 + rnd() * 0.45);
      }
    }
    function footBones() {
      var bs = body.skeleton.bones, out = [];
      ['Foot_L', 'Foot_R'].forEach(function (n) { for (var k = 0; k < bs.length; k++) if (bs[k].name === n) out.push({ b: bs[k], lift: false, min: null }); });
      return out;
    }
    K.resets.push(function () { for (var k = 0; k < TRAIL_N; k++) { L[k].life = 0; P.alpha[k] = 0; } feet = null; acc = 0; P.flush(); });
    K.tick.push(function (t, dt, still) {
      var ws = worldScale(), drift = MS.drift || 0;
      if (still) { for (var k = 0; k < TRAIL_N; k++) { L[k].life = 0; P.alpha[k] = 0; } P.flush(); return; }
      // 灯的拖尾：移动越快越密
      if (K.lampCore && MS.speed > 0.6) {
        acc += dt * Math.min(34, 8 + MS.speed * 2.2);
        if (acc >= 1) K.lampCore(v);
        while (acc >= 1) {
          acc -= 1;
          emit(v.x + (rnd() - 0.5) * 0.14 * ws, v.y + (rnd() - 0.5) * 0.14 * ws, v.z + (rnd() - 0.5) * 0.14 * ws,
            (rnd() - 0.5) * 0.16 * ws, (0.04 + rnd() * 0.16) * ws, (rnd() - 0.5) * 0.16 * ws, 2, (0.03 + rnd() * 0.03) * ws, 0.8 + rnd() * 0.6);
        }
      } else acc = 0;
      // 脚印：脚骨（换到奶蛙自己的坐标）抬起又落下时，在脚下撒一小撮
      if (!feet) feet = footBones();
      if (MS.footOn || MS.landPulse) {
        inv.copy(model.matrixWorld).invert();
        for (var f = 0; f < feet.length; f++) {
          var ft = feet[f];
          ft.b.updateWorldMatrix(true, false);
          ft.b.getWorldPosition(w);
          var y = v.copy(w).applyMatrix4(inv).y;
          ft.min = ft.min == null ? y : Math.min(ft.min + dt * 0.15, y);
          var h = y - ft.min;
          if (h > 0.22) ft.lift = true;
          else if (ft.lift && h < 0.08 && MS.footOn) { ft.lift = false; burst(w.x, w.y - 0.2 * ws, w.z, 5, ws, false); }
          if (MS.landPulse) burst(w.x, w.y - 0.2 * ws, w.z, 7, ws, true);
        }
        MS.landPulse = 0;
      } else for (var f2 = 0; f2 < feet.length; f2++) { feet[f2].lift = false; feet[f2].min = null; }
      for (var i2 = 0; i2 < TRAIL_N; i2++) {
        var p = L[i2];
        if (p.life <= 0) { P.alpha[i2] = 0; continue; }
        p.life -= dt;
        var k2 = Math.max(0, p.life / p.max), fr = Math.exp(-dt * 2.2);
        p.vx *= fr; p.vz *= fr; p.vy = p.vy * fr + 0.05 * ws * dt;
        P.pos[i2 * 3] += p.vx * dt; P.pos[i2 * 3 + 1] += p.vy * dt; P.pos[i2 * 3 + 2] += (p.vz - drift) * dt;
        P.size[i2] = p.s * (0.45 + 0.55 * k2);
        P.alpha[i2] = Math.min(1, (1 - k2) * 7) * k2 * (0.7 + 0.3 * Math.sin(t * 9 + i2 * 1.7));
      }
      P.flush();
    });
  }

  // ------------------------------------------------------------ 0.10.177 运动状态 → 二阶弹簧 → uniform
  //   跑酷直接给（世界单位）：isRunning、forwardSpeed、lateralVelocity、verticalVelocity、isGrounded；
  //   小窝、小院没有人给，就按奶蛙世界位置的变化自己估算（换到奶蛙自己的坐标，单位是奶蛙模型单位）。
  //   弹簧：run 临界阻尼（不回弹）；lat 欠阻尼（换道后下摆反甩）；air 起跳收拢 / 下落鼓起；land 落地时踢一下、弹几下就停。
  var MS = { ext: null, host: '', vLocal: null, speed: 0, drift: 0, ground: true, wasGround: true, vy: 0, footOn: false, landPulse: 0, ph: 0, has: false };
  var SPR = { run: { x: 0, v: 0 }, lat: { x: 0, v: 0 }, air: { x: 0, v: 0 }, land: { x: 0, v: 0 } };
  function springTo(s, target, w, z, dt) {
    var n = dt > 0.02 ? Math.ceil(dt / 0.02) : 1, h = dt / n;
    for (var i = 0; i < n; i++) { s.v += (w * w * (target - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; }
  }
  function motionZero() {
    Object.keys(SPR).forEach(function (k) { SPR[k].x = SPR[k].v = 0; });
    MS.has = false; MS.speed = 0; MS.drift = 0; MS.footOn = false; MS.landPulse = 0; MS.ground = MS.wasGround = true; MS.vy = 0; MS.floorY = null;
    if (MS.vLocal) { MS.vLocal.set(0, 0, 0); MS.sm.set(0, 0, 0); }
    if (U) { U.mvRun.value = U.mvLat.value = U.mvAir.value = U.mvLand.value = 0; U.tip.value.set(0, 0, 0); }
  }
  function motionStep(dt, still, host) {
    if (!MS.vLocal) { MS.vLocal = new T.Vector3(); MS.p = new T.Vector3(); MS.sm = new T.Vector3(); MS.wp = new T.Vector3(); MS.tv = new T.Vector3(); MS.q = new T.Quaternion(); }
    if (host !== MS.host) { MS.host = host; motionZero(); }
    if (still) { motionZero(); return; }
    if (!(dt > 0)) return;
    var ws = worldScale(), e = MS.ext, run, lat, vy, ground;
    if (e) {
      var fw = Math.max(0, +e.forwardSpeed || 0), lv = +e.lateralVelocity || 0, vv = +e.verticalVelocity || 0;
      run = e.isRunning ? clamp(0.82 + fw / 150, 0.82, 1) : 0;
      lat = clamp(lv / 9, -1.3, 1.3);
      vy = clamp(vv / 12, -1.6, 1.6);
      ground = e.isGrounded !== false;
      MS.vLocal.set(lv / ws, vv / ws, e.isRunning ? fw / ws : 0);
      MS.drift = e.isRunning ? fw : 0;
      MS.speed = e.isRunning ? Math.max(4, fw / ws) : Math.abs(lv / ws);
    } else {
      model.getWorldPosition(MS.wp);
      if (!MS.has) { MS.p.copy(MS.wp); MS.sm.set(0, 0, 0); MS.has = true; MS.floorY = null; }
      MS.tv.subVectors(MS.wp, MS.p).divideScalar(dt * ws); MS.p.copy(MS.wp);
      if (MS.tv.length() > 40) MS.tv.set(0, 0, 0);           // 瞬移（换场景、坐下、回家）不算
      MS.sm.lerp(MS.tv, 1 - Math.exp(-dt / 0.08));
      model.getWorldQuaternion(MS.q).invert();
      MS.vLocal.copy(MS.sm).applyQuaternion(MS.q);
      var sp = Math.hypot(MS.vLocal.x, MS.vLocal.z);
      MS.speed = sp; MS.drift = 0;
      run = clamp((sp - 0.6) / 4.5, 0, 1);
      lat = clamp(MS.vLocal.x / 9, -1, 1);
      vy = clamp(MS.vLocal.y / 10, -1.6, 1.6);
      var gy = Y.on && host === 'yard' ? Y.ground : (MS.floorY == null || MS.wp.y < MS.floorY ? (MS.floorY = MS.wp.y) : MS.floorY);
      ground = (MS.wp.y - gy) / ws < 0.35;
    }
    if (ground && !MS.wasGround) { var imp = clamp(Math.abs(MS.vy), 0.35, 1.4); SPR.land.v -= imp * 7; MS.landPulse = imp; }
    MS.wasGround = MS.ground = ground; MS.vy = vy;
    springTo(SPR.run, run, 6, 1, dt);
    springTo(SPR.lat, lat, 9, 0.32, dt);
    springTo(SPR.air, ground ? 0 : clamp(-vy, -1, 1.2), 7, 0.55, dt);
    springTo(SPR.land, 0, 15, 0.22, dt);
    MS.ph = (MS.ph + dt * (6 + 7 * SPR.run.x)) % 6283.0;
    MS.footOn = SPR.run.x > 0.35 && ground;
    U.mvRun.value = clamp(SPR.run.x, 0, 1.1); U.mvLat.value = clamp(SPR.lat.x, -1.4, 1.4);
    U.mvAir.value = clamp(SPR.air.x, -1, 1.3); U.mvLand.value = clamp(SPR.land.x, -1, 1); U.mvPh.value = MS.ph;
    U.tip.value.set(-U.mvLat.value * 0.1, U.mvLand.value * 0.16 + clamp(SPR.air.x, -1, 1) * 0.06, -U.mvRun.value * 0.07);
  }

  // 把蘑菇网格的顶点按水平距离聚成一朵一朵，返回每朵伞盖附近的点 [x, y, z]
  function blobsOf(geo) {
    var p = geo.attributes.position, cl = [];
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i), hit = null;
      for (var j = 0; j < cl.length; j++) {
        var c = cl[j];
        if (Math.hypot(c.sx / c.n - x, c.sz / c.n - z) < 0.16) { hit = c; break; }
      }
      if (!hit) cl.push(hit = { sx: 0, sz: 0, n: 0, top: 0 });
      hit.sx += x; hit.sz += z; hit.n++; if (y > hit.top) hit.top = y;
    }
    return cl.filter(function (c) { return c.n > 20; }).map(function (c) { return [c.sx / c.n, c.top * 0.82, c.sz / c.n]; });
  }
  // 脚下（0.10.175：去掉像充气泳圈的苔藓垫和一圈蘑菇）：
  //   - 零厚度、贴地、边缘羽化到 0 的浅香槟金星盘微光贴花，慢慢转；
  //   - 双脚后外侧 2~3 小簇冰晶蓝 / 暖珀金水晶小蘑菇（Blender 里摆好位置），伞盖上一团柔光；
  //   - 细碎金星尘慢慢往上飘。
  function buildRing(M) {
    var root = new T.Group(); root.name = 'Astral star disc';
    model.parent.add(root); K.extra.push(root); K.follow.push(root);
    var dm = K.discMat = new T.MeshBasicMaterial({ map: M.discTex, color: '#ffffff', transparent: true, depthWrite: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    K.mats.push(dm);
    var disc = new T.Mesh(new T.PlaneGeometry(3.6, 3.6), dm);
    disc.name = 'Astral star disc decal'; disc.rotation.x = -Math.PI / 2; disc.position.y = 0.008; disc.renderOrder = 2; root.add(disc);
    var mats = { mushA: M.mushA, mushB: M.mushB, stem: M.stem };
    Object.keys(mats).forEach(function (k) {
      var g = kit.geo['K_ring__' + k];
      if (!g) return;
      var m = new T.Mesh(g, mats[k]); m.renderOrder = 1; root.add(m);
      if (k !== 'stem') blobsOf(g).forEach(function (b) {
        var gs = glowSprite(k, 0.36, 0.26, 0.85); gs.position.set(b[0], b[1], b[2]); gs.renderOrder = 7; root.add(gs);
      });
    });
    K.ringA = 1;
    var floorY = null, spin = 0;
    K.resets.push(function () { floorY = null; });
    // 细碎金星尘：从脚边慢慢飘起来
    var N = 22, rnd = rng(1751), P = particles(root, N, M.glowTex, 'Astral gold stardust'), motes = [];
    for (var i = 0; i < N; i++) motes.push({ a: rnd() * TAU, r: 0.75 + rnd() * 0.95, sp: 0.07 + rnd() * 0.08, ph: rnd(), s: 0.45 + rnd() * 0.5, h: 1.0 + rnd() * 0.9, sw: 0.06 + rnd() * 0.14 });
    K.tick.push(function (t, dt, still, glow) {
      spin += still ? 0 : dt * 0.06;
      disc.rotation.z = spin;
      dm.opacity = K.ringA * (0.85 + 0.15 * glow) * (still ? 1 : 0.92 + 0.08 * Math.sin(t * 0.8));
      for (var i = 0; i < N; i++) {
        var d = motes[i], life = still ? 0.5 : (d.ph + t * d.sp / d.h) % 1, aa = d.a + (still ? 0 : Math.sin(life * 3 + d.ph * 9) * d.sw);
        P.pos[i * 3] = Math.sin(aa) * d.r; P.pos[i * 3 + 1] = 0.05 + life * d.h; P.pos[i * 3 + 2] = Math.cos(aa) * d.r;
        P.size[i] = 0.07 * d.s * (1 - 0.35 * life);
        var tw = still ? 1 : 0.65 + 0.35 * Math.sin(t * 4 + d.ph * 40);
        P.alpha[i] = Math.sin(Math.PI * life) * tw * (0.45 + 0.55 * glow) * K.ringA;
      }
      P.flush();
    });
    K.tick.push(function (t, dt) {
      // 地面：小窝里取见过的最低高度；小院里由 town.js 给出脚下地面高度（院子有缓坡）
      var y = model.position.y, fy;
      if (Y.on) fy = Y.ground;
      else { if (floorY == null || y < floorY) floorY = y; fy = floorY; }
      // 奶蛙坐到床上、椅子上、长椅上时（离地明显高）星盘淡出；跳一下不算
      var up = (y - fy) / Math.max(0.01, model.scale.y);
      // 0.10.177：跑起来、跳起来时也淡出（换成每一步的星尘脚印）
      var target = up > 0.6 || SPR.run.x > 0.25 || !MS.ground ? 0 : 1;
      K.ringA += (target - K.ringA) * Math.min(1, dt * (target ? 2.5 : 5));
      root.visible = K.ringA > 0.02;
      var yaw = modelYaw();                            // 中心在身体中轴（模型原点往前 AX）
      root.position.set(model.position.x + Math.sin(yaw) * AX * model.scale.z, fy, model.position.z + Math.cos(yaw) * AX * model.scale.z);
      root.rotation.set(0, yaw, 0);
      var s = 0.7 + 0.3 * K.ringA;
      root.scale.set(model.scale.x * s, model.scale.y * (0.3 + 0.7 * K.ringA), model.scale.z * s);
    });
  }

  // 小窝原来的圆地毯（奶油底 + 薄荷绿宽边）：穿着星月礼装、星盘在脚下时柔和地淡下去（0.10.175：以前是一下子藏起来），
  // 绿边不会从星盘边上露出来（这套礼装不要任何绿色）；脱下、去洗澡、坐上家具时再淡回来。
  //   淡的时候给地毯换一份可以半透明的材质拷贝，完全回来以后换回原材质；地毯本身不改。
  //   地毯上还有一圈细白缝线（圆环 r≈1.53）和一圈小刻痕，和地毯一起淡。
  var rug = null, rugSet = [], rugScene = null, rugHidden = false, rugTry = -9, rugA = 1;
  function rugIn(sc) {
    if (sc !== rugScene) { rugReset(); rugScene = sc; rug = null; rugSet = []; rugTry = -9; }
    if (!rug && sc && clock - rugTry > 2) {
      rugTry = clock;
      sc.traverse(function (o) {
        if (rug || !o.isMesh || !o.geometry || o.geometry.type !== 'CylinderGeometry') return;
        var gp = o.geometry.parameters;
        if (gp && Math.abs(gp.radiusTop - 1.65) < 0.01 && o.position.y < 0.05) rug = o;
      });
      if (rug) {
        rugSet = [rug];
        (rug.parent ? rug.parent.children : []).forEach(function (o) {
          if (o === rug || !o.isMesh || !o.geometry || o.position.y > 0.06) return;
          var gp = o.geometry.parameters || {}, d = Math.hypot(o.position.x - rug.position.x, o.position.z - rug.position.z);
          if (o.geometry.type === 'TorusGeometry' && gp.radius > 1.3 && gp.radius < 1.7 && d < 0.1) rugSet.push(o);
          else if (o.geometry.type === 'BoxGeometry' && gp.height <= 0.012 && gp.width <= 0.08 && d > 1.3 && d < 1.75) rugSet.push(o);
        });
      }
    }
    return rug;
  }
  // 地毯（和缝线、刻痕）可以半透明的材质拷贝：每件只做一份，原材质换了才重做
  function rugCopy(o) {
    var u = o.userData, src = u.nwRugMat || o.material;
    if (!u.nwRugCopy || u.nwRugCopyOf !== src) {
      var cl = function (m) { var c = m.clone(); c.transparent = true; c.userData.nwOp0 = m.opacity; return c; };
      u.nwRugCopy = Array.isArray(src) ? src.map(cl) : cl(src);
      u.nwRugCopyOf = src;
    }
    return u.nwRugCopy;
  }
  // 预热用：地毯拷贝材质的代替网格（同一份几何体、不进场景），编译它们的半透明着色器
  function rugProxies(sc) {
    if (!sc || !T) return [];
    rugIn(sc);
    return rugSet.map(function (o) {
      var m = rugCopy(o), px = new T.Mesh(o.geometry, Array.isArray(m) ? m[0] : m);
      px.name = 'naiwa warm rug'; px.matrixAutoUpdate = false; px.matrixWorld.copy(o.matrixWorld);
      return px;
    });
  }
  function rugApply() {
    rugSet.forEach(function (o) {
      var u = o.userData;
      if (rugA >= 0.999) {                             // 完全回来：换回原材质
        // 0.10.181：拷贝留着下次用（以前在这里销毁，连带编译好的半透明着色器也被释放，下次穿上淡出时又要重新编译，卡一下）
        if (u.nwRugMat) { o.material = u.nwRugMat; u.nwRugMat = null; }
        if (u.nwRugVis != null) { o.visible = u.nwRugVis; u.nwRugVis = null; }
        return;
      }
      if (!u.nwRugMat) {
        u.nwRugMat = o.material; u.nwRugVis = o.visible;
        o.material = rugCopy(o);
      }
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.opacity = m.userData.nwOp0 * rugA; });
      o.visible = u.nwRugVis && rugA > 0.01;
    });
    rugHidden = rugA < 0.5;
  }
  // 往 to 慢慢淡（to = 1 显示、0 淡没），约 0.6 秒
  function rugTo(to, dt) {
    if (!rug) return;
    var a = rugA + clamp(to - rugA, -dt * 1.7, dt * 1.7);
    if (a === rugA) return;
    rugA = a; rugApply();
  }
  function rugReset() { if (rug && rugA < 1) { rugA = 1; rugApply(); } rugA = 1; rugHidden = false; }

  // ------------------------------------------------------------ 小院（0.10.175）：town.js 每帧调 yardFrame，衣服搬到小院的奶蛙（复制体）身上
  // 小院开着时小窝那边的每帧直接跳过；小院停下（超过 0.4 秒没调 yardFrame）后，第一次小窝的帧把衣服搬回原来的奶蛙。
  var Y = { at: -1e9, on: false, model: null, body: null, ground: 0, night: 0, light: null, shadow: false };
  var hm = null, hb = null;                             // 小窝里的奶蛙（游戏原模型）和它的身体
  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function yardLive() { return nowMs() - Y.at < 400; }
  function boneOf(b2, name) { var bs = b2.skeleton.bones; for (var i = 0; i < bs.length; i++) if (bs[i].name === name) return bs[i]; return null; }
  // 把整套衣服换到另一只奶蛙身上（同一份骨骼结构：小院的复制体是 clone(true) 后按骨头名重建的骨架）
  function moveTo(m2, b2, inYard) {
    model = m2; body = b2; K.model = m2; K.body = b2;
    K.parts.forEach(function (p) {
      b2.parent.add(p);
      p.position.copy(b2.position); p.quaternion.copy(b2.quaternion); p.scale.copy(b2.scale);
      p.bind(b2.skeleton, b2.bindMatrix);
      if (p.morphTargetInfluences && b2.morphTargetInfluences) { p.morphTargetDictionary = b2.morphTargetDictionary; p.morphTargetInfluences = b2.morphTargetInfluences; }
      p.castShadow = !!(inYard && Y.shadow && p.userData.nwShadow);
    });
    K.anchors.forEach(function (a) { var bone = boneOf(b2, a.bone); if (bone) bone.add(a.g); });
    reparent();
    K.resets.forEach(function (fn) { fn(); });
    Y.on = !!inYard;
    say('moved', inYard ? 'yard' : 'home');
  }
  // 跟随组挂到奶蛙所在的父级、世界组挂到场景最顶层、灯挂到奶蛙模型上（换场景、进出跑酷时奶蛙会被挪到别的场景里）
  function reparent() {
    var par = model.parent, top = topOf(model);
    if (!par) return;
    K.follow.forEach(function (g) { if (g.parent !== par) par.add(g); });
    K.world.forEach(function (g) { if (g.parent !== top) top.add(g); });
    K.onModel.forEach(function (g) { if (g.parent !== model) model.add(g); });
  }

  // 0.10.181：只在出错（停用）时整套销毁；平时脱下只是藏起来（setShown(false)）
  function dispose() {
    rugReset();
    Y.on = false; shownNow = false;
    if (!K) return;
    K.parts.concat(K.extra).forEach(function (o) {
      if (o.parent) o.parent.remove(o);
      o.traverse(function (x) { if (x.geometry && !x.isSprite) x.geometry.dispose(); });
    });
    K.tex.forEach(function (t) { t.dispose(); });
    K.mats.forEach(function (m) { m.dispose(); });
    if (TX) { Object.keys(TX).forEach(function (k) { TX[k].dispose(); }); TX = null; }
    if (Y.light) Y.light.intensity = 0;
    K = null;
  }
  // 显示 / 藏起整套（零件、伴生物件）。重新出现时清掉跟随、摆动、拖尾、运动弹簧的旧记录（等于以前重新穿上的样子）
  function setShown(v) {
    if (!K || !K.ok) { shownNow = false; return; }
    if (v && !shownNow) { K.ringA = 1; K.resets.forEach(function (fn) { fn(); }); motionZero(); }
    if (!v && shownNow) { rugReset(); TW = null; if (Y.light) Y.light.intensity = 0; }
    shownNow = v;
    for (var i = 0; i < K.parts.length; i++) K.parts[i].visible = v;
    for (i = 0; i < K.extra.length; i++) K.extra[i].visible = v;
  }

  // ------------------------------------------------------------ 0.10.181 后台准备：加载 → 分帧搭建 → 编译 → 预渲染 → 常驻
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
    while (!T || !hm || !hb) await wait(6);           // 小窝的奶蛙还没出现（游戏还没画第一帧）
    phase = 'building';
    await build({ m: hm, b: hb });
    phase = 'warming'; setProg(0.6);
    var objs = K.parts.concat(K.extra).concat(rugProxies(lastSc));
    if (W && W.prepare) await W.prepare(objs, JP, function (f) { setProg(0.6 + 0.4 * f); });
    markReady();
    try { var st = W.stats(); say('ready', 'longest slice ' + st.longest + 'ms (' + st.longAt + '), compiled ' + st.compiled + ', parallel ' + st.parallel); } catch (e) {}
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
  function say(a, b) { try { console.info('[astral]', a, b || ''); } catch (e) {} }
  function fail(e) {
    broken = true; phase = 'failed';
    try { console.warn('[astral] disabled:', e); } catch (x) {}
    try { dispose(); } catch (x) {}
    var fns = readyFns; readyFns = [];                // 等着的界面（换装云雾）也要收到，免得一直转
    fns.forEach(function (f) { try { f(); } catch (x) {} });
  }
  // 小窝里白天夜里都亮着灯：服装自发光一直克制，夜里也只往“夜里值”挪 15%
  var INDOOR_GLOW = 0.15;
  var glowNow = 0;
  function step(dt, still, glowTarget) {
    tweenStep(dt);                                    // 0.10.181 换配色的渐变
    clock += dt; U.T.value = still ? 0 : clock;
    U.glint.value = still ? 0 : 1;
    glowNow += (glowTarget - glowNow) * Math.min(1, dt * 2);
    for (var i = 0; i < NIGHTS.length; i++) { var n = NIGHTS[i]; n[0][n[1]] = n[2] + (n[3] - n[2]) * glowNow; }
    for (i = 0; i < K.tick.length; i++) K.tick[i](clock, dt, still, glowNow);
  }

  var lastSc = null;
  function reducedNow() { try { return !!(window.NaiwaHost && NaiwaHost.reduced()); } catch (e) { return false; } }
  function frame(dt, sc, cam, mdl, THREE) {
    if (broken || !THREE || !mdl) return;
    if (!T) { T = THREE; tmpQ = new T.Quaternion(); tmpE = new T.Euler(); }
    if (yardLive() || runnerLive()) return;                   // 小院 / 跑酷开着：衣服在那边的奶蛙身上，由那边每帧驱动
    if (RN.scene && sc !== RN.scene && topOf(mdl) === RN.scene) return;   // 奶蛙此刻还在跑酷场景里：小窝这一帧不接管（帧率很低时也不会来回抢）
    if (mdl !== hm) { hm = mdl; hb = null; }                 // 0.10.181：换了奶蛙不再销毁，做好的衣服下面搬过去
    if (!hb) { hb = hm.getObjectByName('Nailong_Body'); if (!hb || !hb.isSkinnedMesh) { hb = null; return; } }
    var stage = document.getElementById('stage');
    var bath = !!(stage && stage.classList.contains('bp-bath'));    // 洗澡间
    if (!bath) { lastSc = sc; if (W) W.see(sc, cam, THREE); }       // 后台预热用小窝场景的灯、雾和镜头
    if (K && K.ok && (Y.on || K.body !== hb)) moveTo(hm, hb, false);  // 刚从小院回来 / 奶蛙换了：搬回原来的奶蛙
    if (K && K.ok) { model = hm; body = hb; }
    if (!want) { setShown(false); return; }
    if (!hm.parent) return;
    if (!K || !K.ready) { ensure(2); setShown(false); return; }    // 还在后台准备：先不显示，准备好的那一帧才出现
    reparent();                                               // 刚从跑酷回来：星盘、星尘搬回小窝的场景
    MS.ext = DBG_MOTION;                                      // 平时是 null（按位置变化自己估算）；调试时可以假装在跑
    K.cam = cam || null;
    dt = Math.min(0.1, Math.max(0, dt || 0));
    var still = reducedNow();
    var show = !bath;
    setShown(show);
    rugIn(sc);
    if (!show) { rugReset(); return; }
    nightNow += ((nightForce != null ? nightForce : nightOf(hourNow())) - nightNow) * Math.min(1, dt * 2);
    motionStep(dt, still, 'home');
    step(dt, still, INDOOR_GLOW * nightNow);
    rugTo(K.ringA > 0.35 || SPR.run.x > 0.25 ? 0 : 1, dt);
  }

  // 跑酷每帧（runner-plus.js 在画跑酷场景前调用）：o = { dt, T, model: 奶蛙（小窝那只，被挪进跑酷场景）, cam, reduced,
  //   motion: { isRunning, forwardSpeed, lateralVelocity, verticalVelocity, isGrounded }（世界单位） }
  var RN = { at: -1e9 };
  var DBG_MOTION = null;                                      // NaiwaCouture.motionTest({...}) 在小窝里假装跑跳，看斗篷 / 裙摆 / 灯的样子
  function runnerLive() { return nowMs() - RN.at < 1200; }
  var RUNNER_GLOW = 0.18;
  function runnerFrame(o) {
    if (!o || broken || !o.T || !o.model) return;
    if (!T) { T = o.T; tmpQ = new T.Quaternion(); tmpE = new T.Euler(); }
    RN.at = nowMs(); RN.scene = topOf(o.model);
    if (o.model !== hm) { hm = o.model; hb = null; }
    if (!hb) { hb = hm.getObjectByName('Nailong_Body'); if (!hb || !hb.isSkinnedMesh) { hb = null; return; } }
    if (K && K.ok && (Y.on || K.body !== hb)) moveTo(hm, hb, false);
    if (K && K.ok) { model = hm; body = hb; }
    if (!want) { setShown(false); return; }
    if (!hm.parent) return;
    if (!K || !K.ok) { ensure(2); return; }
    markReady();                                              // 跑酷里不等小窝的预热（场景、灯都不一样），做好了就直接显示
    reparent();
    MS.ext = o.motion || null;
    K.cam = o.cam || null;
    setShown(true);
    var dt = Math.min(0.1, Math.max(0, o.dt || 0)), still = !!o.reduced;
    motionStep(dt, still, 'runner');
    step(dt, still, RUNNER_GLOW);
  }

  // 小院每帧（town.js update 里镜头放好之后调用）：
  //   o = { dt, T, model: 小院的奶蛙, cam, night: 小院夜色 0~1, ground: 脚下地面高度, light: 预先放好的点光（可能没有）, shadow: 是否投影子, reduced }
  function yardFrame(o) {
    if (!o || broken || !o.T || !o.model) return;
    if (!T) { T = o.T; tmpQ = new T.Quaternion(); tmpE = new T.Euler(); }
    Y.at = nowMs();
    Y.light = o.light || null;
    if (Y.light) Y.light.intensity = 0;
    if (!want) { setShown(false); return; }                   // 0.10.181：脱下只藏起来（下次回小窝时搬回原来的奶蛙）
    var yb = Y.model === o.model ? Y.body : null;
    if (!yb) { yb = o.model.getObjectByName('Nailong_Body'); if (!yb || !yb.isSkinnedMesh) return; Y.model = o.model; Y.body = yb; }
    if (!o.model.parent) return;
    Y.ground = +o.ground || 0; Y.night = clamp(+o.night || 0, 0, 1); Y.shadow = !!o.shadow;
    if (!K || !K.ok) { ensure(2); return; }                   // 在小窝的奶蛙身上做好，再搬过来
    markReady();
    if (!Y.on || K.body !== yb) moveTo(o.model, yb, true);
    reparent();
    MS.ext = null;
    K.cam = o.cam || null;
    setShown(true);
    var dt = Math.min(0.1, Math.max(0, o.dt || 0));
    motionStep(dt, !!o.reduced, 'yard');
    step(dt, !!o.reduced, nightForce != null ? nightForce : Y.night);
  }

  function hook() {
    var NB = window.NaiwaBath;
    if (!NB || NB.__astralHooked) return !!(NB && NB.__astralHooked);
    var orig = NB.frame;
    NB.frame = function (dt, sc, cam, mdl, THREE) {
      orig.apply(this, arguments);
      try { frame(dt, sc, cam, mdl, THREE); } catch (e) { fail(e); }
    };
    NB.__astralHooked = true;
    return true;
  }
  if (!hook()) { var tries = 0, iv = setInterval(function () { if (hook() || ++tries > 200) clearInterval(iv); }, 50); }

  // ------------------------------------------------------------ 对外：和守夜人共用一个 NaiwaCouture（两件互斥）
  var keeper = window.NaiwaCouture || null;
  // 换配色：穿着、看得见时 0.3 秒渐变（减少动态时直接换）；藏着时直接换
  function setVariant(v) { if (v && PRESETS[v] && v !== variant) { variant = v; applyPreset(reducedNow()); } return variant; }


  window.NaiwaCouture = {
    version: VERSION,
    outfits: ['keeper', 'astral'],
    variants: Object.keys(PRESETS).map(function (k) { return { id: k, name: PRESETS[k].name }; }),
    // 试穿：wear('astral', 'prince'|'opera'|'opal')、wear('keeper')、wear(null)（不写存档）
    // 0.10.181：没准备好时也立刻记下（后台准备抬到最高优先级），准备好的那一帧才显示；脱下只是藏起来
    wear: function (id, v) {
      if (id === 'astral') {
        if (keeper) keeper.wear(null);
        want = true; setVariant(v);
        ensure(2);
        return 'astral';
      }
      want = false; setShown(false);
      return keeper ? keeper.wear(id) : null;
    },
    variant: setVariant,
    // 0.10.181 后台预热：prewarm('astral' | 'keeper', 优先级 0 空闲 / 1 页面开着 / 2 玩家在等)；再调一次可以抬高优先级
    prewarm: function (id, prio) {
      if (id === 'keeper') return keeper && keeper.prewarm ? keeper.prewarm('keeper', prio) : null;
      if (id !== 'astral') return null;
      ensure(prio || 0);
      return phase;
    },
    // 准备好了（编译、预渲染都完成）：穿上就是秒换
    ready: function (id) {
      if (id === 'keeper') return !!(keeper && keeper.ready && keeper.ready('keeper'));
      return id === 'astral' ? !!(K && K.ready) || broken : true;
    },
    progress: function (id) {
      if (id === 'keeper') return keeper && keeper.progress ? keeper.progress('keeper') : 1;
      return id === 'astral' ? (K && K.ready ? 1 : +prog.toFixed(2)) : 1;
    },
    // 准备好（或者出错停用）时回调一次；已经好了就马上回调
    onReady: function (id, fn) {
      if (id === 'keeper') { if (keeper && keeper.onReady) return keeper.onReady('keeper', fn); try { fn(); } catch (e) {} return; }
      if (id !== 'astral' || (K && K.ready) || broken) { try { fn(); } catch (e) {} return; }
      readyFns.push(fn);
    },
    // 小院每帧调用（town.js）：衣服搬到小院的奶蛙身上，夜里满血发光
    yardFrame: function (o) { try { yardFrame(o); } catch (e) { fail(e); } },
    // 0.10.177 跑酷每帧调用（runner-plus.js）：带上运动状态，斗篷、帽尖、灯、脚印跟着跑跳
    runnerFrame: function (o) { try { runnerFrame(o); } catch (e) { fail(e); } },
    night: function (v) { nightForce = v == null ? null : clamp(+v, 0, 1); if (keeper) keeper.night(v); return nightForce; },
    state: function () {
      var ks = keeper ? keeper.state() : null;
      return {
        want: want ? 'astral' : ks && ks.want, variant: variant, loaded: !!kit, loading: loading, built: !!(K && K.ok), parts: K ? K.parts.length : 0,
        ready: !!(K && K.ready), phase: phase, progress: K && K.ready ? 1 : +prog.toFixed(2), shown: shownNow, prio: JP.prio, tween: !!TW,
        night: +nightNow.toFixed(2), glow: +glowNow.toFixed(2), host: K ? (runnerLive() ? 'runner' : Y.on ? 'yard' : 'home') : null, yardNight: +Y.night.toFixed(2), broken: broken,
        ring: K ? +K.ringA.toFixed(2) : 0, rugHidden: rugHidden, rug: +rugA.toFixed(2), rugParts: rugSet.length, keeper: ks,
        motion: { run: +SPR.run.x.toFixed(2), lat: +SPR.lat.x.toFixed(2), air: +SPR.air.x.toFixed(2), land: +SPR.land.x.toFixed(2), speed: +MS.speed.toFixed(2),
          ground: MS.ground, feet: MS.footOn, ext: !!MS.ext }
      };
    },
    // 0.10.176：头上和肩旁的东西（帽子、帽尖星滴、弯月灯），主页台词气泡要躲开它们
    headgear: function () {
      if (want && K && K.ok && shownNow) {
        var out = K.parts.filter(function (p) { return p.visible && /^Astral · hat__/.test(p.name); });
        K.extra.forEach(function (g) { if (g.visible && g.name === 'Astral lamp follow') out.push(g); });
        return out;
      }
      return keeper && keeper.headgear ? keeper.headgear() : [];
    },
    // 调试：列出奶蛙脚边贴地的物体（查是谁的颜色从苔藓圈边上露出来）
    floorProbe: function () {
      if (!rugScene || !model || !T) return null;
      var out = [], p = new T.Vector3(), mp = new T.Vector3();
      model.getWorldPosition(mp);
      rugScene.traverse(function (o) {
        if (!o.isMesh || !o.visible) return;
        o.getWorldPosition(p);
        if (Math.hypot(p.x - mp.x, p.z - mp.z) > 3 || p.y > mp.y + 0.3) return;
        var g = o.geometry, gp = g && g.parameters, mat = Array.isArray(o.material) ? o.material[0] : o.material;
        out.push([o.name || (o.parent && o.parent.name) || '?', g && g.type, gp ? JSON.stringify(gp).slice(0, 90) : '', +p.y.toFixed(3), mat && mat.color ? '#' + mat.color.getHexString() : '', mat && mat.map ? 'map' : '', mat && mat.transparent ? 't' + (+mat.opacity).toFixed(2) : '']);
      });
      return out;
    },
    // 截图用：debug.view({turn, cam:{dist, h, y, fov}})（由 keeper.js 的调试镜头实现，两件衣服共用）
    debug: keeper && keeper.debug ? keeper.debug : { view: function () { return null; } },
    // 调试：穿着时的内部对象（零件、材质、伴生物件）
    inspect: function () { return K; },
    // 调试：在小窝里假装在跑跳，参数同跑酷接口 { isRunning, forwardSpeed, lateralVelocity, verticalVelocity, isGrounded }；传 null 恢复
    motionTest: function (o) { DBG_MOTION = o || null; return !!DBG_MOTION; },
    // 调参用：NaiwaCouture.tune('aoK', 0.6) 改共用 uniform 的数值（不改配色表，换配色会还原）
    tune: function (key, v) {
      if (!U || !U[key]) return U ? Object.keys(U) : null;
      if (v != null) { if (typeof v === 'number') U[key].value = v; else if (U[key].value.set) U[key].value.set(v); }
      var x = U[key].value;
      return typeof x === 'number' ? x : x.toArray ? x.toArray() : x;
    }
  };
})();
