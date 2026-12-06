/* 奶蛙小窝 0.10.181 · NaiwaWarm：换装不卡的后台分帧预热
 *
 * 换上星月礼装 / 森灵巡林客、换装扮主题时，最贵的几件事——解析模型、抄骨骼权重、画贴图、编译着色器、
 * 上传网格和贴图——以前都挤在点击后的那一帧里同步做（0.10.180 无头电脑实测卡 1~5 秒）。现在：
 *   - 每件事拆成一小步，每步之前 await NaiwaWarm.gate(优先级, 预计毫秒)：这一帧的预算用完就等下一帧（requestAnimationFrame）。
 *     预算：后台 5 ms、小窝 / 祈福页开着 8 ms、玩家正在等 10 ms；单步本身超过预算的（上传一张大贴图）独占一帧。
 *   - 着色器：renderer.compile 每次只编译一件网格（按 材质 + 是否带骨骼 + 形变数 去重）；
 *     有 KHR_parallel_shader_compile 时轮询 program.isReady()（驱动在后台线程编译，主线程不等），没有时隔两帧再用。
 *   - 预渲染：把一件衣服临时放进一个私有小场景（灯就是小窝场景里那几盏原物、雾和环境也一样），直接画到屏幕上
 *     左下角 1×1 像素的视口 / 裁剪区里（不清屏）。和真正显示时同一个目标（屏幕的多重采样、格式都一样），
 *     程序缓存键和驱动内部的管线都相同；顺带把网格、形变贴图、贴图、uniform 位置都准备好。画完立刻还原显隐和父级。
 *   - 后台任务只在主页小窝在画时进行（跑酷、寻宝、小院、冒险时暂停；页面在后台时 rAF 本来就停）；游戏自己刚卡了一帧时让一帧。
 * 只在自己的 requestAnimationFrame 里调 compile / render，从不在游戏渲染中途调（three.js 的 compile 会清掉当前渲染状态）。
 */
(function () {
  'use strict';
  if (window.NaiwaWarm) return;
  var VERSION = '0.1.0';
  var html = document.documentElement;
  function now() { return performance.now(); }

  // ---------------------------------------------------------------- 分帧调度
  var BUDGET = [5, 8, 10];                       // 毫秒：0 后台空闲 / 1 小窝或祈福页开着 / 2 玩家正在等
  var Q = [], seq = 0, raf = 0, lastTs = 0, skipped = 0;
  var slot = { t0: -1e9, prio: 0 };
  var home = { scene: null, cam: null, T: null, at: -1e9, first: 0 };
  var stats = { slices: 0, longest: 0, longAt: '', compiled: 0, warmed: 0, textures: 0, parallel: null, steps: {}, warmMax: 0, warmMs: [], texMs: [] };
  // 调试：?warmwait=毫秒 —— 没有并行编译扩展时，编译完再多等这么久才第一次用（看显卡进程能不能先在后台编完）
  var WAIT = +((location.search.match(/[?&]warmwait=(\d+)/) || [])[1] || 0);
  // 调试：?warmpx=像素 —— 预渲染画满整件网格、视口开成这么大（默认只画一个三角形、1 个像素）
  var PX = +((location.search.match(/[?&]warmpx=(\d+)/) || [])[1] || 0);
  // 调试：?warmidle=毫秒 —— 小窝第一帧后隔多久开始空闲预热（默认 1500）；设很大再调 NaiwaWarm.startIdle() 手动开始，方便采样
  var IDLE_MS = +((location.search.match(/[?&]warmidle=(\d+)/) || [])[1] || 1500);
  function pr(p) { return typeof p === 'number' ? p : (p && p.prio) || 0; }
  function budget(p) { return BUDGET[p < 0 ? 0 : p > 2 ? 2 : p]; }
  var runnerEl = null;
  function runnerOn() { if (!runnerEl || !runnerEl.isConnected) runnerEl = document.querySelector('.runner-ui'); return !!(runnerEl && !runnerEl.hidden); }
  function homeLive() { return now() - home.at < 700; }
  // 后台任务暂停：主页小窝没在画，或者在跑酷 / 寻宝 / 冒险 / 小院（这些时候主页的帧钩子可能还在跑）
  function bootUp() { var B = window.NaiwaBoot; return !!(B && B.active); }    // 加载页还盖着：先让首屏
  function paused() {
    if (document.hidden || !homeLive() || bootUp()) return true;
    var b = document.body;
    // 0.10.186：探险的类名是 xp-on（旧寻宝是 exp-on），公会营地是 gd-on；以前漏了 xp-on，探险时还在后台预热
    return html.classList.contains('exp-on') || html.classList.contains('xp-on') || html.classList.contains('gd-on') || !!(b && (b.classList.contains('adventure-mode') || b.classList.contains('courtyard-mode'))) || runnerOn();
  }
  // 玩家正在点 / 拖、镜头正在推拉时，后台任务先让开（玩家在等的那件除外）：没有并行编译时，编一个复杂着色器可能要停几十到几百毫秒
  var holdUntil = 0;
  function hold(ms) { holdUntil = Math.max(holdUntil, now() + (ms || 0)); }
  function held(P) { return P < 2 && now() < holdUntil; }
  ['pointerdown', 'wheel', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { hold(450); }, { capture: true, passive: true }); });
  window.addEventListener('pointermove', function (e) { if (e.buttons || e.pointerType === 'touch') hold(450); }, { capture: true, passive: true });
  function tick(ts) {
    raf = 0;
    if (!Q.length) return;
    raf = requestAnimationFrame(tick);
    var gap = lastTs ? ts - lastTs : 16; lastTs = ts;
    if (document.hidden) return;
    Q.sort(function (a, b) { return pr(b.p) - pr(a.p) || a.n - b.n; });
    var top = Q[0], P = pr(top.p);
    if (held(P)) return;
    if (P < 2 && gap > 90 && skipped < 2) { skipped++; return; }      // 游戏刚卡了一帧（切页、开弹窗）：后台任务让一帧
    skipped = 0;
    if (P < 1 && paused()) return;                                   // 空闲预热只在主页小窝里做；页面开着 / 玩家在等时照做
    Q.shift();
    slot.t0 = now(); slot.prio = P; stats.slices++;
    top.res();
  }
  // 等到这一帧还有 est 毫秒的预算；p 可以是数字，也可以是带 prio 的任务对象（排队时优先级被抬高也算数）
  function gate(p, est, label) {
    var t = now(), P = pr(p), used = t - slot.t0;
    if (used >= 0 && used < 250 && used > stats.longest) { stats.longest = +used.toFixed(1); stats.longAt = label || ''; }
    if (label) stats.steps[label] = (stats.steps[label] || 0) + 1;
    if (used + (est || 1) <= budget(P) && !(P < 1 && paused()) && !held(P)) return Promise.resolve();
    return new Promise(function (res) { Q.push({ res: res, p: p, n: seq++ }); if (!raf) raf = requestAnimationFrame(tick); });
  }
  // 按时间切的循环：fn(i) 一直做到这一帧预算用完，再等下一帧
  async function loop(p, n, fn, label) {
    var i = 0;
    while (i < n) {
      await gate(p, 1.5, label || 'loop');
      var end = slot.t0 + budget(pr(p)) - 0.4;
      do { fn(i++); } while (i < n && ((i & 31) || now() < end));
    }
  }
  function frames(n) {
    return new Promise(function (res) { (function f() { if (n-- <= 0) res(); else requestAnimationFrame(f); })(); });
  }

  // ---------------------------------------------------------------- 主页场景（礼装每帧告诉这里）
  var idleList = [], idleFired = false;
  function see(scene, cam, T) {
    if (!scene || !cam) return;
    home.scene = scene; home.cam = cam; home.at = now();
    if (T) home.T = T;
    if (!home.first && !bootUp()) { home.first = home.at; setTimeout(fireIdle, IDLE_MS); }   // 加载页让开后，小窝画出来的 1.5 秒后
  }
  function fireIdle() { if (idleFired) return; idleFired = true; var l = idleList; idleList = []; l.forEach(function (f) { try { f(); } catch (e) { try { console.warn('[warm] idle', e); } catch (x) {} } }); }
  // 主房间第一帧画出来 1.5 秒后执行（已经过了就马上执行）
  function idle(fn) { if (idleFired) { try { fn(); } catch (e) {} } else idleList.push(fn); }

  function renderer() {
    try { var h = window.NaiwaHost, ch = h && h.char && h.char(), ra = ch && ch.runnerAssets && ch.runnerAssets(); return (ra && ra.renderer) || null; } catch (e) { return null; }
  }
  function parallel(r) { try { return !!(r && r.extensions && r.extensions.has('KHR_parallel_shader_compile')); } catch (e) { return false; } }

  // ---------------------------------------------------------------- 贴图上传
  function textures(list) {
    var out = [];
    list.forEach(function (t) { if (t && t.isTexture && out.indexOf(t) < 0) out.push(t); });
    return out;
  }
  function texOf(o, out) {
    var ms = Array.isArray(o.material) ? o.material : [o.material];
    ms.forEach(function (m) {
      if (!m) return;
      ['map', 'bumpMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'normalMap', 'alphaMap', 'aoMap'].forEach(function (k) { if (m[k] && m[k].isTexture) out.push(m[k]); });
      if (m.uniforms) for (var k in m.uniforms) { var v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) out.push(v); }
    });
  }
  // 每张贴图一步（大贴图独占一帧）；equirect 环境图的 PMREM 留给编译那一步
  async function upload(list, p) {
    var r = renderer(); if (!r) return;
    var ts = textures(list);
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i], img = t.image, px = img && img.width && img.height ? img.width * img.height : 0;
      await gate(p, px > 1e6 ? 9 : px > 2.6e5 ? 5 : 2, 'texture');
      var tu = now();
      try { r.initTexture(t); stats.textures++; } catch (e) {}
      tu = now() - tu; if (stats.texMs.length < 60) stats.texMs.push(Math.round(tu) + (px > 1e6 ? 'L' : ''));
    }
  }

  // ---------------------------------------------------------------- 着色器
  function drawables(obj) {
    var out = [];
    obj.traverse(function (o) { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material) out.push(o); });
    return out;
  }
  // 编译 objs 里用到的所有着色器：每件网格一步，按 材质 + 骨骼 + 形变数 去重（同一件材质给带骨骼 / 不带骨骼的网格用时是两份程序）
  async function compile(objs, p, seen) {
    seen = seen || new Set();
    var mats = [];
    for (var k = 0; k < objs.length; k++) {
      var list = drawables(objs[k]);
      for (var i = 0; i < list.length; i++) {
        var o = list[i], m = Array.isArray(o.material) ? o.material[0] : o.material;
        var mc = o.geometry && o.geometry.morphAttributes && o.geometry.morphAttributes.position ? o.geometry.morphAttributes.position.length : 0;
        var key = m.uuid + (o.isSkinnedMesh ? '|s' : '') + '|' + mc + (o.isPoints ? '|p' : o.isSprite ? '|sp' : '');
        if (seen.has(key)) continue;
        seen.add(key);
        // 第一次用到某张环境图时，编译里会顺带把它转成 PMREM（几次小渲染）：给它独占一帧
        await gate(p, m.envMap && !m.envMap.__nwPm ? 10 : 4, 'compile');
        var r = renderer(), sc = home.scene, cam = home.cam;
        if (!r || !sc || !cam) continue;
        // 编译时渲染目标必须是屏幕（null）：输出色彩空间 / 色调映射是程序缓存键的一部分，游戏上一帧最后画的可能是别的渲染目标
        var prevRT = r.getRenderTarget();
        try { if (prevRT) r.setRenderTarget(null); r.compile(o, cam, sc); stats.compiled++; if (m.envMap) m.envMap.__nwPm = true; }
        catch (e) { try { console.warn('[warm] compile', e); } catch (x) {} }
        finally { if (prevRT) try { r.setRenderTarget(prevRT); } catch (e) {} }
        if (mats.indexOf(m) < 0) mats.push(m);
      }
    }
    return mats;
  }
  // 等这些材质的程序编译完（并行编译扩展存在时轮询；不存在时隔两帧，给显卡进程留点时间，第一次用时少等一点）
  async function ready(mats, p, maxMs) {
    var r = renderer(); if (!r) return;
    var par = stats.parallel = parallel(r);
    if (!par) { await frames(2); if (WAIT) await new Promise(function (res) { setTimeout(res, WAIT); }); return; }
    var progs = [];
    mats.forEach(function (m) {
      var pp = null; try { pp = r.properties.get(m).programs; } catch (e) {}
      if (pp) pp.forEach(function (g) { if (g && g.program && progs.indexOf(g) < 0) progs.push(g); });
    });
    var t0 = now();
    while (progs.length && now() - t0 < (maxMs || 6000)) {
      progs = progs.filter(function (g) { try { return g.program && !g.isReady(); } catch (e) { return false; } });
      if (!progs.length) break;
      await frames(1);
    }
  }

  // ---------------------------------------------------------------- 预渲染（屏幕上 1×1 像素）
  // 画到屏幕本身（不是离屏小图）：屏幕带多重采样、格式也和离屏图不同，显卡驱动 / 软件渲染器会按“画到哪种目标”
  // 再准备一份内部管线。0.10.181 第一版画进 1×1 离屏图，无头实测第一次真正显示星月礼装时仍停了约 3 秒、守夜人约 1.3 秒。
  // 现在视口和裁剪都只开左下角 1 个像素（在底栏下面），不清屏；每件网格只画一个三角形，几乎碰不到那个像素。
  var WS = null, VP = null, SC = null;
  // 同步：调之前先 await gate()。obj 留在原父级（不 add，不触发 added / removed），只临时借用私有场景的 children 数组
  function warm(obj) {
    var r = renderer(), sc = home.scene, cam = home.cam, T = home.T;
    if (!r || !sc || !cam || !T || !obj) return false;
    if (!WS) {
      WS = new T.Scene(); WS.name = 'Naiwa warm'; WS.matrixWorldAutoUpdate = false;
      VP = new T.Vector4(); SC = new T.Vector4();
    }
    var lights = [];
    sc.traverseVisible(function (o) { if (o.isLight) lights.push(o); });
    WS.fog = sc.fog || null; WS.environment = sc.environment || null; WS.background = null;
    if (sc.environmentRotation && WS.environmentRotation) WS.environmentRotation.copy(sc.environmentRotation);
    var undo = [], ranges = new Map();
    obj.traverse(function (o) {
      if (o.visible === false) { undo.push([o, 'visible', false]); o.visible = true; }
      if (o.frustumCulled && (o.isMesh || o.isSprite || o.isPoints)) { undo.push([o, 'frustumCulled', true]); o.frustumCulled = false; }
      // 只画一个三角形（点 / 线也只画一两个）：程序、贴图、顶点缓冲、骨骼和变形数据照样全部准备好，
      // 顶点着色器却不用把几万个顶点都算一遍（手机上省一点，软件渲染时省很多）
      var g = o.geometry;
      if (!PX && g && g.attributes && g.attributes.position && !o.isSprite && !ranges.has(g)) {
        ranges.set(g, [g.drawRange.start, g.drawRange.count]);
        g.drawRange.start = 0; g.drawRange.count = o.isPoints ? 1 : (o.isLine || o.isLineSegments) ? 2 : 3;
      }
    });
    var kids = WS.children;
    WS.children = lights.concat([obj]);
    var prev = r.getRenderTarget(), sm = r.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate, ok = false;
    var ac = r.autoClear, st = r.getScissorTest();
    r.getViewport(VP); r.getScissor(SC);
    sm.autoUpdate = false; sm.needsUpdate = false;    // 不重画阴影贴图（沿用小窝刚画好的那张）
    var tw = now();
    try {
      if (prev) r.setRenderTarget(null);
      r.autoClear = false;
      var px = PX || 1;
      r.setViewport(0, 0, px, px); r.setScissor(0, 0, px, px); r.setScissorTest(true);
      r.render(WS, cam); ok = true; stats.warmed++;
    }
    catch (e) { try { console.warn('[warm] render', e); } catch (x) {} }
    finally {
      try { r.setScissorTest(st); r.setScissor(SC); r.setViewport(VP); r.autoClear = ac; if (prev) r.setRenderTarget(prev); } catch (e) {}
      sm.autoUpdate = au; sm.needsUpdate = nu;
      WS.children = kids;
      for (var i = undo.length - 1; i >= 0; i--) undo[i][0][undo[i][1]] = undo[i][2];
      ranges.forEach(function (v, g) { g.drawRange.start = v[0]; g.drawRange.count = v[1]; });
      tw = now() - tw; if (tw > stats.warmMax) stats.warmMax = +tw.toFixed(1);
      if (stats.warmMs.length < 60) stats.warmMs.push(Math.round(tw));
    }
    return ok;
  }

  function verts(obj) {
    var n = 0;
    obj.traverse(function (o) {
      var g = o.geometry, p = g && g.attributes && g.attributes.position;
      if (!p) return;
      var mt = g.morphAttributes && g.morphAttributes.position ? g.morphAttributes.position.length : 0;
      n += p.count * (1 + mt * 0.5);
    });
    return n;
  }
  // 一整套：贴图 → 编译（逐件）→ 等编译完 → 逐件预渲染。onStep(完成比例 0..1) 用来报进度
  async function prepare(objs, p, onStep) {
    objs = objs.filter(Boolean);
    var texs = [];
    objs.forEach(function (o) { drawables(o).forEach(function (d) { texOf(d, texs); }); });
    var steps = 3 + objs.length * 2, done = 0;
    function step() { done++; if (onStep) try { onStep(Math.min(1, done / steps)); } catch (e) {} }
    await upload(texs, p); step();
    var seen = new Set(), mats = [];
    for (var i = 0; i < objs.length; i++) { mats = mats.concat(await compile([objs[i]], p, seen)); step(); }
    await ready(mats, p); step();
    var par = parallel(renderer());
    for (i = 0; i < objs.length; i++) {
      // 第一次画：上传网格（带形变的还要建形变贴图）。小件几件挤一帧，大件独占一帧；
      // 没有并行编译时第一次用程序可能要等显卡编完，每件都独占一帧
      await gate(p, par ? Math.min(9, 1.5 + verts(objs[i]) / 3000) : 99, 'warm');
      warm(objs[i]); step();
    }
    await gate(p, 1, 'prepared'); step();
  }

  window.NaiwaWarm = {
    version: VERSION,
    gate: gate, loop: loop, frames: frames, see: see, idle: idle, homeLive: homeLive, paused: paused, hold: hold, startIdle: fireIdle,
    renderer: renderer, upload: upload, compile: compile, ready: ready, warm: warm, prepare: prepare,
    // 调试：切片数、最长一片（毫秒）、编译 / 预渲染 / 上传次数、有没有并行编译扩展、各步骤次数
    stats: function (reset) { var s = JSON.parse(JSON.stringify(stats)); s.queue = Q.length; s.paused = paused(); if (reset) { stats.longest = 0; stats.longAt = ''; stats.steps = {}; stats.warmMax = 0; stats.warmMs = []; stats.texMs = []; } return s; }
  };
})();
