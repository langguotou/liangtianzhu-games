/* 奶蛙小窝 · 小院 NaiwaTown 1.0（0.10.165）
 *
 * 历史：0.10.161 起是一座 Blender 整片烘焙的“小镇”，0.10.162~0.10.164 一路加水、山洞、宠物小院、玩家的建筑、留白。
 * 0.10.165 按用户的新要求整体重做成“从暖阳小窝推门走出去的童话后院”：
 *   · 空间：纵向缩短、横向扩宽到约 1.6 个屏宽；木栅栏、矮石墙、花灌木围出紧凑温馨的院子，宠物窝、茶亭、烘焙屋、池塘都在里面；
 *     铁轨横过北边院门外，风车、观测台、山洞在后山。镜头是小视角（长焦）从东南斜上方看，柔和地平移，不跟着奶蛙跑。
 *   · 质感全部用 JS：地面画布 + 着色器（草地颗粒、云影、树下光斑）、石板汀步、实例化的草簇、三叶草、小野花（随风摆）、实时的太阳和影子。
 *     白天是下午四点的暖金斜阳，夜里深蓝静谧、窗户和路灯透出暖橘色的光。场景的搭建在 town-world.js；摆在哪里在 town-layout.js（手写）。
 *   · 慢节奏的动静：卡通水面、岸边白沫和涟漪、烘焙屋和小屋的炊烟、白天飘落的花瓣和阳光里的微尘、夜里的萤火虫、小火车、风车、鸭子、鱼、蜻蜓。
 *   · 奶蛙和院子里的宠物自己过日子：奶蛙在几个生活点之间慢慢走（门口台阶坐坐、长椅上歇歇、池塘边看鸭子、野餐垫上吃点心、
 *     照顾菜地、逗宠物、靠着树打盹……），宠物在院子各个角落溜达、打滚、发呆。点底部地点栏只是镜头移过去、出卡片，不打断它们；
 *     点卡片上的按钮（真正开始一个玩法）时，奶蛙才跑过去“演出”一下再进去。
 * 规则、存档都不动：各玩法还是游戏原来的入口；宠物小院、建设走 pets.js 和运行包原来的函数。网址加 ?town=off 回到原来的玩耍页。
 */
(function () {
  'use strict';
  if (window.NaiwaTown) return;
  var OFF = /[?&]town=off\b/.test(location.search);
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var GLBV = '15ab555fe986';
  var L = window.NaiwaTownLayout || null, KI = window.NaiwaTownKit || null;
  var root = document.documentElement;
  var H = null, A = null, T = null, renderer = null, inner = null, hooked = false;
  var S = null, WD = null, loadState = '', active = false, busy = false, bypass = false, raf = 0, lastT = 0;
  // 奶蛙：mode = walk（沿小路走）/ stay（在某个生活点待着）；sit 是坐下的程度（0 站，1 坐）；perform 是点了功能以后的“跑过去演出”
  var st = { x: 0, y: 0, z: 0, yaw: 0, yawTo: null, mode: 'stay', anchor: null, last: [], path: [], speed: 1.15, fast: false, until: 0, micro: 0,
    sit: 0, sitTo: 0, seat: 0, nap: 0, napTo: 0, base: 'Idle', clipUntil: 0, perform: null, look: null, hy: 0, hp: 0, wait: false, react: 0 };
  var sel = null;                                   // 选中的地点：镜头看着它、卡片开着
  var cam = { fx: 0, fz: 0, vx: 0, vz: 0, tx: 0, tz: 0 };
  var el = {}, pins = {}, dock = {}, planks = {}, intro = null, clock = 0, drag = null;
  var SCALE = 0.32, TAU = Math.PI * 2, SIT_DROP = 0.72;      // SIT_DROP：坐下时身体放低多少（站着时骨盆高度的几成）

  // 0.10.166 手账风：图标换成“贴纸”——有颜色的小块 + 深暖咖描边（sticker()），不再是细线工具图标
  var IC = {
    home: '<path d="M5.6 10.6v8.6h12.8v-8.6" fill="#fff4dc"/><path d="M12 3.8 3.2 11.3h17.6z" fill="#f29b5c"/><rect x="10" y="13.6" width="4" height="5.6" rx="1.8" fill="#c98a55"/>',
    board: '<rect x="5" y="4" width="14" height="16" rx="2.4" fill="#fff4dc"/><path d="M8.4 9h7.2M8.4 12.2h7.2M8.4 15.4h4.4" fill="none"/><circle cx="12" cy="4.4" r="1.7" fill="#ec8a7a"/>',
    pets: '<ellipse cx="12" cy="15.4" rx="5" ry="4.2" fill="#fff4dc"/><circle cx="5.8" cy="10.4" r="2.1" fill="#fff4dc"/><circle cx="9.4" cy="6.6" r="2.1" fill="#fff4dc"/><circle cx="14.6" cy="6.6" r="2.1" fill="#fff4dc"/><circle cx="18.2" cy="10.4" r="2.1" fill="#fff4dc"/><path d="M10 15.6c.6-1.4 3.4-1.4 4 0 .3 1-1 2-2 2.6-1-.6-2.3-1.6-2-2.6z" fill="#f49bb0" stroke="none"/>',
    bench: '<circle cx="12" cy="13.4" r="7" fill="#fff4dc"/><rect x="10" y="3.4" width="4" height="2.6" rx="1" fill="#f3ad7c"/><path d="M12 9.6v4l2.6 1.6" fill="none"/>',
    pond: '<ellipse cx="12" cy="15" rx="8.6" ry="4.8" fill="#9fd6e8"/><ellipse cx="8.8" cy="14.6" rx="2.4" ry="1.4" fill="#fff4dc"/><ellipse cx="15.2" cy="16" rx="2.1" ry="1.2" fill="#fff4dc"/><path d="M8.2 9.4c1.2-2.4 3.4-3 5-1.4" fill="none"/><circle cx="15.4" cy="8.2" r="1.7" fill="#f5ca5d"/>',
    station: '<rect x="5" y="4.4" width="14" height="12.6" rx="3.4" fill="#ef8f7f"/><rect x="7.6" y="7" width="8.8" height="4.4" rx="1.4" fill="#fff4dc"/><circle cx="8.8" cy="14.2" r="1" fill="#5b4030" stroke="none"/><circle cx="15.2" cy="14.2" r="1" fill="#5b4030" stroke="none"/><path d="M8.6 17.2 7 20.4M15.4 17.2l1.6 3.2" fill="none"/>',
    cave: '<path d="M2.6 19.6 9 7.4l2.6 3 2.4-3.2 7.4 12.4z" fill="#b5c98f"/><path d="M9.2 19.6v-3.2a2.8 2.8 0 0 1 5.6 0v3.2z" fill="#6b4c36"/><path d="M17.4 3.6l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z" fill="#f5ca5d"/>',
    build: '<rect x="10.6" y="8.6" width="2.8" height="12" rx="1.4" fill="#e0a868"/><path d="M5.4 5.2h9.8c1.7 0 3 1.3 3 3v1.2H7.6L5.4 7.8z" fill="#b7c9d6"/>',
    sign: '<rect x="10.8" y="3.4" width="2.4" height="17.4" rx="1.1" fill="#b98352"/><path d="M4.6 5.6h11l2.6 2.4-2.6 2.4h-11z" fill="#f5ca5d"/><path d="M19.4 12.2h-11l-2.6 2.4 2.6 2.4h11z" fill="#a6cf8f"/>'
  };
  var META = {
    home: { name: '奶蛙的家', short: '家', desc: '回小窝歇一会儿', go: '回家', icon: IC.home },
    board: { name: '公告牌', short: '公告', sub: '心愿和小任务', desc: '看看心愿和今天的小任务', go: '看一看', icon: IC.board },
    pets: { name: '宠物小院', short: '宠物', desc: '小伙伴们住在这里，点一点它们', go: '看小屋', icon: IC.pets },
    bench: { name: '长椅', short: '长椅', sub: '专注一会', desc: '坐下来，奶蛙陪你专注一会儿', go: '坐一会', icon: IC.bench },
    pond: { name: '跳跳石', short: '池塘', sub: '跳一跳', desc: '踩着石头过池塘，看能跳多远', go: '跳一跳', icon: IC.pond },
    station: { name: '点心快线', short: '车站', tag: '跑酷', sub: '跑酷', desc: '跳上车顶，一路向前冲', go: '出发', icon: IC.station },
    cave: { name: '林间山洞', short: '山洞', tag: '探险', sub: '奶蛙探险', desc: '穿过山洞去奶油林间打怪升级，挑战布丁国王', go: '去探险', icon: IC.cave }
  };
  // 底部只放四个常用的：家、宠物、建设、指路牌；玩法地点收进指路牌抽屉
  var DOCK_IDS = ['home', 'pets', 'build', 'sign'], SIGN_IDS = ['station', 'cave', 'pond', 'bench', 'board'];
  function sticker(inner2) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="#5b4030" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">' + inner2 + '</g></svg>'; }
  function svg(inner2) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner2 + '</svg>'; }
  function $(s) { return document.querySelector(s); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function ease(t) { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // 0.10.168：在小院里用自己的手账小纸条（游戏原来的提示条在小院里会被上下两条位置规则拉成一整条白框）
  var toastT = 0;
  function toast(t) {
    var e = el && el.toast;
    if (e && el.layer && !el.layer.hidden) {
      e.textContent = t; e.hidden = false; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
      clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); toastT = setTimeout(function () { e.hidden = true; }, 260); }, 2400);
      return;
    }
    try { if (H && H.toast) H.toast(t); } catch (x) {}
  }
  function reduced() { try { return (H && H.reduced && H.reduced()) || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function assets() {
    try { A = H && H.char() && H.char().runnerAssets(); } catch (e) { A = null; }
    if (A && A.THREE) T = A.THREE;
    return A && A.model && A.renderer ? A : null;
  }

  function groundY(x, z) { return WD ? WD.heightAt(x, z) : 0; }
  var PS = [];      // 玩家建筑的地块，当成“小地点”：能点、有卡片，但不单独占底部地点栏（setupBuilds 里填）
  function spot(id) {
    var i;
    for (i = 0; i < L.spots.length; i++) if (L.spots[i].id === id) return L.spots[i];
    for (i = 0; i < PS.length; i++) if (PS[i].id === id) return PS[i];
    return null;
  }

  // ------------------------------------------------------------ 小路网：奶蛙沿着石板汀步走（town-layout.js 的 nav）
  var NAV = null;
  function navInit() {
    var n = L.nav.nodes, adj = {};
    Object.keys(n).forEach(function (k) { adj[k] = []; });
    L.nav.edges.forEach(function (e) {
      var a = n[e[0]], b = n[e[1]]; if (!a || !b) return;
      var d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      adj[e[0]].push([e[1], d]); adj[e[1]].push([e[0], d]);
    });
    NAV = { n: n, adj: adj };
  }
  function nearestNode(x, z) {
    var best = null, bd = 1e9;
    Object.keys(NAV.n).forEach(function (k) { var p = NAV.n[k], d = (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z); if (d < bd) { bd = d; best = k; } });
    return best;
  }
  function navPath(a, b) {                             // 最短路（节点很少，直接挨个找）
    var dist = {}, prev = {}, todo = Object.keys(NAV.n);
    todo.forEach(function (k) { dist[k] = 1e9; });
    dist[a] = 0;
    while (todo.length) {
      var bi = 0;
      for (var i = 1; i < todo.length; i++) if (dist[todo[i]] < dist[todo[bi]]) bi = i;
      var u = todo.splice(bi, 1)[0];
      if (u === b || dist[u] >= 1e9) break;
      NAV.adj[u].forEach(function (q) { var nd = dist[u] + q[1]; if (nd < dist[q[0]]) { dist[q[0]] = nd; prev[q[0]] = u; } });
    }
    if (dist[b] >= 1e9) return null;
    var out = [b]; while (out[0] !== a) out.unshift(prev[out[0]]);
    return out;
  }
  // 从现在的位置走到 (x, z)：先上最近的小路节点，沿路走，最后一小段直接过去。返回路有多长
  function routeTo(x, z) {
    var a = nearestNode(st.x, st.z), b = nearestNode(x, z), ids = navPath(a, b) || [a, b], pts = ids.map(function (k) { return NAV.n[k].slice(); });
    if (pts.length > 1) { var p0 = pts[0], p1 = pts[1]; if (Math.hypot(st.x - p1[0], st.z - p1[1]) < Math.hypot(p0[0] - p1[0], p0[1] - p1[1])) pts.shift(); }
    if (pts.length && Math.hypot(pts[pts.length - 1][0] - x, pts[pts.length - 1][1] - z) < 0.05) pts.pop();
    pts.push([x, z]);
    var len = 0, px = st.x, pz = st.z;
    pts.forEach(function (p) { len += Math.hypot(p[0] - px, p[1] - pz); px = p[0]; pz = p[1]; });
    st.path = pts;
    return len;
  }

  // ------------------------------------------------------------ 复制一只奶蛙（同寻宝的做法），带上全部动作，记下要摆姿势的骨头
  var CLIPS = ['Idle', 'Run', 'Happy', 'Laugh', 'Jump', 'Spin', 'Eat', 'Wash'];
  function cloneCharacter() {
    var src = A.model, clone = src.clone(true), map = new Map();
    (function walk(a, b) { map.set(a, b); for (var i = 0; i < a.children.length && i < b.children.length; i++) walk(a.children[i], b.children[i]); })(src, clone);
    clone.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      var srcMesh = null; map.forEach(function (b, a) { if (b === node) srcMesh = a; });
      if (!srcMesh || !srcMesh.skeleton) return;
      var bones = srcMesh.skeleton.bones.map(function (b) { return map.get(b) || b; });
      node.bind(new T.Skeleton(bones, srcMesh.skeleton.boneInverses.map(function (m) { return m.clone(); })), srcMesh.bindMatrix.clone());
      node.frustumCulled = false;
    });
    var drop = [];
    // 0.10.175：典藏衣服（Astral 开头）不跟着复制——穿着时由 astral.js 每帧把整套衣服搬到这只复制体身上（NaiwaCouture.yardFrame）
    // 0.10.181：森灵服做好后常驻在奶蛙身上（没穿时藏着），藏着的那份也不复制
    clone.traverse(function (o) { if (o !== clone && (/footlight/i.test(o.name || '') || /^n[aw]/.test(o.name || '') || /^Astral/.test(o.name || '') || (/^Keeper/.test(o.name || '') && !o.visible))) drop.push(o); });
    drop.forEach(function (o) { if (o.parent) o.parent.remove(o); });
    clone.position.set(0, 0, 0); clone.rotation.set(0, 0, 0); clone.visible = true;
    clone.scale.setScalar(src.scale.x * SCALE);
    // 影子：WebGL2 才让奶蛙自己投影子（WebGL1 下带骨骼的深度着色器以前出过问题），另外脚下一直有一小块软影子
    clone.traverse(function (o) { if (o.isMesh) { o.castShadow = !!S.gl2; o.receiveShadow = false; } });
    var mixer = new T.AnimationMixer(clone), acts = {}, bones = {};
    CLIPS.forEach(function (n) { var a = A.actions && A.actions[n]; if (a) acts[n] = mixer.clipAction(a.getClip()); });
    clone.traverse(function (o) { if (o.isBone) bones[o.name] = o; });
    var P = { root: clone, mixer: mixer, acts: acts, bones: bones, cur: '', w: {}, fade: 0.25, rest: [] };
    // 量一下站着时骨盆离脚底多高（坐下时要把身体放低多少）
    try {
      if (acts.Idle) { acts.Idle.play(); acts.Idle.setEffectiveWeight(1); P.w.Idle = 1; P.cur = 'Idle'; mixer.update(0); }
      clone.updateMatrixWorld(true);
      var v = new T.Vector3(); bones.Pelvis.getWorldPosition(v); P.hip = v.y;
    } catch (e) { P.hip = 0.62; }
    // 要额外摆姿势的骨头记下站姿。有的动作（站着、吃东西）根本不带腿和头的关键帧，混合器就不会每帧重写它们，
    // 坐下的角度会一帧一帧叠上去，腿就转个不停（0.10.165 “乱抽搐”）。所以每帧先还原，再交给动画、再摆姿势。
    POSE_BONES.forEach(function (n) { if (bones[n]) P.rest.push([bones[n], bones[n].quaternion.clone()]); });
    return P;
  }
  var POSE_BONES = ['Pelvis', 'Spine', 'Thigh_L', 'Thigh_R', 'Shin_L', 'Shin_R', 'Foot_L', 'Foot_R', 'Neck', 'Head'];
  // 换动作：once = 只做一遍（做完回到 st.base）。权重由 blendActs 每帧慢慢挪：
  // 不再用 reset + crossFadeTo——上一段还没淡完又换回来时，权重会一下跳到 1，身体“咯噔”一下。
  function play(name, opt) {
    opt = opt || {};
    var P = S.char, next = P.acts[name]; if (!next) return;
    if (P.cur === name && !opt.once) { next.timeScale = opt.speed || 1; return; }
    if (opt.once || (P.w[name] || 0) < 0.02) next.reset();          // 还在画面里的循环动作接着放，不从头来
    next.enabled = true; next.paused = false; next.timeScale = opt.speed || 1;
    if (opt.once) { next.setLoop(T.LoopOnce, 1); next.clampWhenFinished = true; st.clipUntil = clock + next.getClip().duration / (opt.speed || 1) - 0.15; }
    else { next.setLoop(T.LoopRepeat, Infinity); next.clampWhenFinished = false; st.clipUntil = 0; }
    next.setEffectiveWeight(P.w[name] || 0);
    next.play();
    P.fade = opt.fade || 0.25; P.cur = name;
  }
  function blendActs(dt) {
    var P = S.char, step = dt / Math.max(0.05, P.fade);
    for (var n in P.acts) {
      var a = P.acts[n], w = P.w[n] || 0, to = n === P.cur ? 1 : 0;
      if (w === to && (to === 1 || !a.isScheduled())) continue;
      w = to > w ? Math.min(to, w + step) : Math.max(to, w - step);
      P.w[n] = w; a.setEffectiveWeight(w);
      if (w <= 0 && to === 0) a.stop();
    }
  }
  function setBase(name, speed) { st.base = name; st.baseSpeed = speed || 1; if (!st.clipUntil) play(name, { speed: speed }); }
  // 在动画之上再摆姿势：坐下（游戏里坐床、坐摇椅用的同一组角度）、打盹时往后靠、低头，转头看东西
  var PQ = null, PE = null;
  function bend(name, x, y, z) { var b = S.char.bones[name]; if (!b) return; PE.set(x, y, z); PQ.setFromEuler(PE); b.quaternion.multiply(PQ); }
  function applyPose() {
    if (!PQ) { PQ = new T.Quaternion(); PE = new T.Euler(); }
    var s = st.sit, n = st.nap, sw = st.mode === 'stay' && s > 0.9 && !reduced() ? Math.sin(clock * 2.2) * 0.12 * (1 - n) : 0;
    if (s > 0.001) {
      bend('Pelvis', -0.06 * s - 0.32 * n, 0, 0);
      bend('Spine', 0.025 * s + 0.1 * n, 0, 0);
      bend('Thigh_L', -1.32 * s, 0, 0); bend('Thigh_R', -1.32 * s, 0, 0);
      bend('Shin_L', 1.22 * s + sw, 0, 0); bend('Shin_R', 1.22 * s - sw, 0, 0);      // 坐着时小腿一晃一晃
      bend('Foot_L', -0.07 * s, 0, 0); bend('Foot_R', -0.07 * s, 0, 0);
    }
    if (n > 0.001) bend('Neck', 0.32 * n, 0, 0.12 * n);
    if (Math.abs(st.hy) > 0.002 || Math.abs(st.hp) > 0.002) { bend('Neck', st.hp * 0.4, st.hy * 0.4, 0); bend('Head', st.hp * 0.6, st.hy * 0.6, 0); }
  }

  // ------------------------------------------------------------ 小贴图（画布现画）和精灵
  function canvasTex(size, draw) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    draw(c.getContext('2d'), size);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function radial(g, s, stops) {
    var gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  function makeTextures() {
    var X = {};
    X.dot = canvasTex(64, function (g, s) { radial(g, s, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]); });
    X.puff = canvasTex(64, function (g, s) { radial(g, s, [[0, 'rgba(255,255,255,.95)'], [0.55, 'rgba(255,255,255,.8)'], [0.8, 'rgba(244,246,246,.35)'], [1, 'rgba(240,244,244,0)']]); });
    X.shadow = canvasTex(64, function (g, s) { radial(g, s, [[0, 'rgba(40,60,30,.42)'], [0.6, 'rgba(40,60,30,.2)'], [1, 'rgba(40,60,30,0)']]); });
    X.star = canvasTex(64, function (g, s) {
      radial(g, s, [[0, 'rgba(255,255,255,.9)'], [0.22, 'rgba(255,255,255,.3)'], [0.5, 'rgba(255,255,255,0)']]);
      g.fillStyle = '#fff'; g.beginPath();
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, r = i % 2 ? s * 0.06 : s * 0.46; g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); }
      g.closePath(); g.fill();
    });
    X.fly = ['#ffffff', '#ffd66e', '#f7a8c0', '#a9d8f2'].map(function (col) {
      return canvasTex(64, function (g, s) {
        g.fillStyle = col; g.strokeStyle = 'rgba(90,70,50,.55)'; g.lineWidth = 2;
        [[-1, 22, 13, 16], [1, 22, 13, 16], [-1, 40, 9, 11], [1, 40, 9, 11]].forEach(function (w) {
          g.beginPath(); g.ellipse(s / 2 + w[0] * 14, w[1], w[2], w[3], w[0] * 0.5, 0, TAU); g.fill(); g.stroke();
        });
        g.fillStyle = '#6a5642'; g.beginPath(); g.ellipse(s / 2, 32, 3, 14, 0, 0, TAU); g.fill();
      });
    });
    // 水圈：一圈白线里面再套一圈淡的
    X.ring = canvasTex(128, function (g, s) {
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 6; g.beginPath(); g.arc(s / 2, s / 2, s * 0.41, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 3; g.beginPath(); g.arc(s / 2, s / 2, s * 0.28, 0, TAU); g.stroke();
    });
    // 火车轮子的正面：深色轮圈、奶油色轮盘、辐条和四颗铆钉（转起来看得出在转）
    X.wheel = canvasTex(128, function (g, s) {
      var c = s / 2, i, a;
      g.fillStyle = '#5c5049'; g.beginPath(); g.arc(c, c, c, 0, TAU); g.fill();
      g.fillStyle = '#f3e6cf'; g.beginPath(); g.arc(c, c, c * 0.7, 0, TAU); g.fill();
      g.strokeStyle = '#d6c29c'; g.lineWidth = 7; g.lineCap = 'round';
      for (i = 0; i < 3; i++) { a = i * Math.PI / 3; g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.62, c + Math.sin(a) * c * 0.62); g.lineTo(c - Math.cos(a) * c * 0.62, c - Math.sin(a) * c * 0.62); g.stroke(); }
      g.fillStyle = '#ea8571'; for (i = 0; i < 3; i++) { a = i * TAU / 3 + 0.5; g.beginPath(); g.arc(c + Math.cos(a) * c * 0.47, c + Math.sin(a) * c * 0.47, c * 0.1, 0, TAU); g.fill(); }
      g.fillStyle = '#f0c64e'; g.beginPath(); g.arc(c, c, c * 0.22, 0, TAU); g.fill();
    });
    X.dark = canvasTex(4, function (g, s) { g.fillStyle = '#5c5049'; g.fillRect(0, 0, s, s); });
    // 道口栏杆：红白相间
    X.stripe = canvasTex(64, function (g, s) { for (var i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#fffdf6' : '#e0503f'; g.fillRect(i * s / 4, 0, s / 4 + 1, s); } });
    X.heart = canvasTex(64, function (g) {
      g.translate(32, 34); g.scale(2.3, 2.3);
      g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(-14, -2, -8, -14, 0, -6); g.bezierCurveTo(8, -14, 14, -2, 0, 8);
      g.fillStyle = '#ff7a9c'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = 'rgba(255,255,255,.9)'; g.stroke();
    });
    // 蜻蜓：细身子、两对透明翅膀
    X.dfly = canvasTex(64, function (g, s) {
      g.fillStyle = 'rgba(210,240,255,.85)'; g.strokeStyle = 'rgba(90,130,150,.55)'; g.lineWidth = 1.5;
      [[-1, 24], [1, 24], [-1, 33], [1, 33]].forEach(function (w) { g.beginPath(); g.ellipse(s / 2 + w[0] * 14, w[1], 13, 4, w[0] * 0.25, 0, TAU); g.fill(); g.stroke(); });
      g.fillStyle = '#4fa3a0'; g.beginPath(); g.ellipse(s / 2, 34, 2.6, 17, 0, 0, TAU); g.fill();
      g.fillStyle = '#2f6f6c'; g.beginPath(); g.arc(s / 2, 17, 4, 0, TAU); g.fill();
    });
    // 跳出水面的小鱼
    X.fish = canvasTex(64, function (g, s) {
      g.fillStyle = '#f6a25a'; g.beginPath(); g.ellipse(28, 32, 17, 9, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(42, 32); g.lineTo(58, 21); g.lineTo(58, 43); g.closePath(); g.fill();
      g.fillStyle = '#fff3d6'; g.beginPath(); g.ellipse(26, 35, 11, 4, 0, 0, TAU); g.fill();
      g.fillStyle = '#4a4038'; g.beginPath(); g.arc(18, 30, 2, 0, TAU); g.fill();
    });
    X.cloud = canvasTex(128, function (g, s) {
      [[40, 50, 38], [78, 44, 34], [62, 78, 36], [94, 76, 26], [28, 82, 22]].forEach(function (b) {
        var gr = g.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
        gr.addColorStop(0, 'rgba(36,64,52,.2)'); gr.addColorStop(0.6, 'rgba(36,64,52,.12)'); gr.addColorStop(1, 'rgba(36,64,52,0)');
        g.fillStyle = gr; g.fillRect(0, 0, s, s);
      });
    });
    return X;
  }
  var ADD = 2;
  function sprite(map, add, color) {
    var m = new T.SpriteMaterial({ map: map, transparent: true, depthWrite: false, fog: false, blending: add ? ADD : T.NormalBlending });
    if (color != null) m.color.setHex(color);
    var s = new T.Sprite(m); S.scene.add(s); return s;
  }
  function groundPlane(map, w, d, add) {
    var m = new T.MeshBasicMaterial({ map: map, transparent: true, depthWrite: false, fog: false, blending: add ? ADD : T.NormalBlending });
    var mesh = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m);
    mesh.renderOrder = 2; S.scene.add(mesh); return mesh;
  }


  function lowMemory() {
    if (/[?&]townlow=1\b/.test(location.search)) return true;
    try { if (navigator.deviceMemory && navigator.deviceMemory <= 4) return true; } catch (e) {}
    try { return !A.renderer.capabilities.isWebGL2; } catch (e) { return false; }
  }

  // 新加的小贴图：花瓣、打盹的 z
  function addTextures(X) {
    X.petal = ['#ffd3dc', '#fff4f0', '#ffe2b8'].map(function (col) {
      return canvasTex(32, function (g, s) { g.translate(s / 2, s / 2); g.rotate(0.5); g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, s * 0.42, s * 0.24, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-s * 0.08, -s * 0.04, s * 0.18, s * 0.08, 0, 0, TAU); g.fill(); });
    });
    X.zzz = canvasTex(64, function (g, s) { g.font = '900 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = 'rgba(70,90,120,.55)'; g.strokeText('z', s / 2, s / 2); g.fillStyle = '#f6f2ff'; g.fillText('z', s / 2, s / 2); });
  }

  // ------------------------------------------------------------ 场景
  function build() {
    if (S || loadState === 'failed' || !L || !L.nav || !assets() || !window.NaiwaTownWorld) return;
    var loader = null; try { loader = H.gltf && H.gltf(); } catch (e) {}
    if (!loader) return;
    if (T.AdditiveBlending != null) ADD = T.AdditiveBlending;
    navInit();
    S = { scene: new T.Scene(), cam: new T.PerspectiveCamera(L.cam.fov, 0.5, 4, 260), ready: false, mats: [], char: null, shadow: null, bg: new T.Color(0x8fbf6a), day: 1, night: 0, twi: 0,
      low: lowMemory(), petParts: {}, gl2: !!(A.renderer.capabilities && A.renderer.capabilities.isWebGL2), dir: new T.Vector3(-1, 0.8, 0.5).normalize(), lamps: [] };
    S.scene.background = S.bg;
    // 光：一盏天光（天空偏蓝、地面偏暖，影子里是冷的）+ 一个太阳（下午四点的暖金色，会投影子）。夜里太阳换成月光，路灯点亮
    S.hemi = new T.HemisphereLight(0xc8dcff, 0x8a7a55, 1.5); S.scene.add(S.hemi);
    S.sun = new T.DirectionalLight(0xffd6a0, 3.2); S.sun.castShadow = true;
    var sz = S.low ? 1024 : 2048; S.sun.shadow.mapSize.set(sz, sz);
    var sc = S.sun.shadow.camera; sc.left = -15; sc.right = 15; sc.top = 15; sc.bottom = -15; sc.near = 1; sc.far = 100;
    S.sun.shadow.bias = -0.0005; S.sun.shadow.normalBias = 0.03;
    S.scene.add(S.sun); S.scene.add(S.sun.target);
    loadState = 'loading';
    var url; try { url = new URL('town.glb.bin?v=' + GLBV, SRC || location.href).href; } catch (e) { url = './assets/town/town.glb.bin?v=' + GLBV; }
    loader.load(url, function (gltf) {
      try {
        var kit = {};
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse(function (o) {
          if (!o.isMesh) return;
          var nm = (o.name || (o.parent && o.parent.name) || '').replace(/^Kit_/i, '').toLowerCase();
          var geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); kit[nm] = geo;
        });
        if (Object.keys(kit).length < 10) throw new Error('town kit ' + Object.keys(kit).length);
        WD = window.NaiwaTownWorld.build({ T: T, L: L, kit: kit, kitInfo: KI, scene: S.scene, low: S.low, gl1: !S.gl2 });
        S.mats = WD.mats.slice(); S.petParts = WD.parts; S.train = WD.train; S.mill = WD.mill; S.duck = WD.duck;
        S.char = cloneCharacter(); S.scene.add(S.char.root);
        S.tex = makeTextures(); addTextures(S.tex);
        S.shadow = groundPlane(S.tex.shadow, 1.3, 1.0);
        buildLife();
        // 0.10.205 小院菜园（town/yard-farm.js）：6 块木框菜地挂进场景
        if (window.NaiwaYardFarm) try { NaiwaYardFarm.mount({ T: T, scene: S.scene, layer: function () { return el.layer; }, toast: toast, look: function (x, z) { setCamTarget(x, z); } }); } catch (e) { console.warn('[town] farm', e); }
        var d = L.nav.nodes.door; st.x = d[0]; st.z = d[1];
        S.ready = true; loadState = 'ready';
      } catch (e) { loadState = 'failed'; try { console.warn('[town] build', e); } catch (x) {} }
    }, undefined, function (e) { loadState = 'failed'; try { console.warn('[town] load', e); } catch (x) {} });
  }
  function hookRender() {
    if (hooked || !A || !A.renderer) return;
    hooked = true; renderer = A.renderer; inner = renderer.render;
    renderer.render = function (scene) {
      if (active && S && S.ready && scene !== S.scene && renderer.getRenderTarget() === null) return;   // 小院开着：游戏自己的画面不画
      return inner.apply(this, arguments);
    };
  }

  // ------------------------------------------------------------ 会动的东西
  var life = null;
  function buildLife() {
    var fx = WD.fx, X = S.tex, i, p, PD = L.pond;
    life = { puffs: [], sparks: [], flies: [], bugs: [], glows: [], pools: [], torches: [], crystals: [], petals: [], motes: [], hearts: [],
      emit: { train: 0, chim: 0, fire: 0, bake: 0, rock: 0 }, lite: reduced() || S.low };
    // 烟：一池子白色小团，火车、烟囱、烘焙屋、篝火共用
    for (i = 0; i < (life.lite ? 16 : 30); i++) { p = sprite(X.puff); p.visible = false; life.puffs.push({ s: p, life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1, grow: 1 }); }
    // 水面的闪光
    if (PD) for (i = 0; i < (life.lite ? 6 : 12); i++) { p = sprite(X.star, true); p.material.opacity = 0; life.sparks.push({ s: p, t: rand(0, 2), dur: rand(0.7, 1.5), size: rand(0.2, 0.34) }); }
    // 蝴蝶（白天）：围着花坛飞
    var fl = fx.flowers || [];
    for (i = 0; i < Math.min(life.lite ? 3 : 6, fl.length * 2); i++) {
      p = sprite(X.fly[i % X.fly.length]);
      life.flies.push({ s: p, c: fl[i % fl.length], a: rand(0, TAU), r: rand(0.5, 1.0), w: rand(0.5, 0.9) * (i % 2 ? 1 : -1), ph: rand(0, 9), h: rand(0.45, 0.85) });
    }
    // 萤火虫（晚上）：草丛、花坛、池塘边慢慢飘
    var bugAt = fl.concat((L.hedges || []).map(function (h) { return h.c; }), PD ? [PD.c] : []);
    for (i = 0; i < (life.lite ? 8 : 20); i++) {
      p = sprite(X.dot, true, 0xe8ff9a);
      var c = bugAt.length ? bugAt[i % bugAt.length] : [0, 0];
      life.bugs.push({ s: p, c: [c[0] + rand(-1.2, 1.2), c[1] + rand(-1.2, 1.2)], ph: rand(0, 9), sp: rand(0.25, 0.6), r: rand(0.4, 1.2), h: rand(0.3, 1.2) });
    }
    // 晚上亮起来的：路灯（灯头一团光 + 地上一圈暖光）、窗户
    (fx.lamps || []).forEach(function (q) {
      var g = sprite(X.dot, true, 0xffc27a); g.position.set(q[0], q[1], q[2]); g.scale.setScalar(1.0); life.glows.push({ s: g, k: 0.85 });
      var pool = groundPlane(X.dot, 3.6, 3.6, true); pool.material.color.setHex(0xff9a48); pool.position.set(q[0], groundY(q[0], q[2]) + 0.06, q[2]); life.pools.push(pool);
    });
    (fx.windows || []).forEach(function (q) { var g = sprite(X.dot, true, 0xffc070); g.position.set(q[0], q[1], q[2]); g.scale.setScalar((q[3] || 0.5) * 2.2); life.glows.push({ s: g, k: 0.7 }); });
    // 夜里真的会照亮周围的灯：门口的灯、院子里的路灯（低内存的手机只点一盏）
    (fx.lamps || []).filter(function (q) { return q[2] > -6.5; }).slice(0, S.low ? 1 : 3).forEach(function (q) {
      var pl = new T.PointLight(0xffa860, 0, 6.5, 1.6); pl.position.set(q[0], q[1] - 0.15, q[2]); S.scene.add(pl); S.lamps.push(pl);
    });
    // 0.10.175：典藏衣服的弯月灯在小院夜里真的照亮周围。点光预先放好（亮度 0），穿上时 astral.js 只挪位置、调亮度——
    //   中途加灯会让小院所有材质重新编译、卡一下。低内存的手机不放。
    if (!S.low) { S.compLight = new T.PointLight(0xffcf8c, 0, 2, 1.6); S.compLight.position.set(0, -40, 0); S.scene.add(S.compLight); }
    // 火把、篝火、水晶
    (fx.torches || []).concat(fx.fire || []).forEach(function (q, k) { var g = sprite(X.dot, true, 0xffb45e); g.position.set(q[0], q[1], q[2]); life.torches.push({ s: g, ph: k * 1.7 }); });
    (fx.crystals || []).forEach(function (q, k) { var g = sprite(X.dot, true, [0x9df0e0, 0xd9b8ff, 0xa8dcff][k % 3]); g.position.set(q[0], q[1], q[2]); life.crystals.push({ s: g, ph: k * 2.1 }); });
    // 小火车：第一次出门时停在站台前。车轮是这里加的（会转），挂在火车的组里跟着走
    var TX = KI && KI.extra && KI.extra.train;
    if (S.train && TX && L.train) {
      life.train = { x: L.train.stop, v: 0, state: 'stop', t: 7, wheels: [] };
      var face = new T.MeshLambertMaterial({ map: X.wheel }), side = new T.MeshLambertMaterial({ map: X.dark });
      (TX.wheels || []).forEach(function (w) {
        var r = (TX.wheelR || 0.2) * w[3], g = new T.CylinderGeometry(r, r, 0.08, 18); g.rotateX(Math.PI / 2);
        var me = new T.Mesh(g, [side, face, side]); me.position.set(w[0], w[1], w[2]); me.castShadow = true;
        S.train.add(me); life.train.wheels.push({ m: me, r: r });
      });
    }
    // 道口栏杆：火车要来了放下来、红灯闪，过去了抬起
    life.gates = [];
    if (L.rails && (L.rails.gates || []).length) {
      var gm = new T.MeshLambertMaterial({ map: X.stripe });
      L.rails.gates.forEach(function (q) {
        var piv = new T.Group(); piv.position.set(q[0], q[1], q[2]);
        var arm = new T.Mesh(new T.BoxGeometry(1.8, 0.075, 0.06).translate(q[3] * 0.9, 0, 0), gm); arm.castShadow = true; piv.add(arm);
        S.scene.add(piv);
        var glow = sprite(X.dot, true, 0xff5a4a); glow.position.set(q[0], q[1] + 0.22, q[2]); glow.scale.setScalar(0.5);
        life.gates.push({ p: piv, d: q[3], k: 1, glow: glow });
      });
    }
    buildWater();
    setupBuilds();
    // 水圈：跳跳石边、鸭子身后、鱼落水的地方
    life.rings = [];
    for (i = 0; i < (life.lite ? 5 : 10); i++) { p = groundPlane(X.ring, 1, 1); p.visible = false; p.renderOrder = 4; life.rings.push({ m: p, life: 0, max: 1, s0: 0.3, s1: 1 }); }
    // 小鸭子：两只，一大一小，在池塘里慢慢游，小的跟在后面
    life.ducks = [];
    if (S.duck && L.ducks && PD) for (i = 0; i < 2; i++) {
      p = new T.Mesh(S.duck.geometry, S.duck.material); p.scale.setScalar(i ? 0.72 : 1); p.castShadow = true; S.scene.add(p);
      life.ducks.push({ m: p, a: 2.4 - i * 0.62, ph: i * 1.7, dip: 0, next: rand(4, 9) + i * 3, wake: i * 0.4, sc: i ? 0.72 : 1 });
    }
    // 蜻蜓（白天）：停在香蒲上面，隔一会儿换个位置
    life.dflies = [];
    (fx.reeds || []).slice(0, life.lite ? 1 : 3).forEach(function (q, k) {
      var s = sprite(X.dfly); life.dflies.push({ s: s, c: q, x: q[0], y: q[1] + 0.2, z: q[2], tx: q[0], ty: q[1] + 0.2, tz: q[2], t: rand(0, 2), ph: k * 2.3 });
    });
    // 池塘里偶尔跳一下的小鱼
    if (PD && !life.lite) { p = sprite(X.fish); p.visible = false; life.fish = { s: p, t: -rand(3, 7), a: [0, 0], b: [0, 0] }; }
    // 白天：飘落的花瓣、阳光里的微尘（都在镜头附近）
    if (!life.lite) {
      for (i = 0; i < 16; i++) { p = sprite(X.petal[i % 3]); p.visible = false; life.petals.push({ s: p, t: -rand(0, 8), x: 0, y: 0, z: 0, vx: 0, ph: rand(0, 9), spin: rand(-2, 2) }); }
      for (i = 0; i < 22; i++) { p = sprite(X.dot, true, 0xfff0c0); p.visible = false; life.motes.push({ s: p, ox: rand(-5, 5), oz: rand(-7, 7), h: rand(0.4, 2.4), ph: rand(0, 9), sp: rand(0.05, 0.14) }); }
    }
    life.zzz = [];
    for (i = 0; i < 3; i++) { p = sprite(X.zzz); p.visible = false; life.zzz.push({ s: p, t: i / 3 }); }
  }

  // ------------------------------------------------------------ 水面：池塘用一个小着色器（会流的光纹、岸边白沫、中间深两边浅）
  // ------------------------------------------------------------ 水面：小溪、池塘、喷泉都用同一个小着色器
  // 位置坐标用 uv 传进来（小溪：沿水流的长度和离中线多远；池塘：世界坐标），aE 是“离岸多远”（0 在岸边，1 在最中间）。
  // 颜色直接按屏幕颜色写（不经过引擎的颜色转换）；昼夜的色调用 uTint 乘上去。花纹只用正弦，低精度的手机上也不会花。
  var WATER_VS = 'attribute float aE; varying vec2 vP; varying float vE; void main(){ vP = uv; vE = aE; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var WATER_FS = [
    'uniform float uT; uniform float uFlow; uniform float uFoam; uniform float uDeepAt; uniform vec3 uTint; uniform vec3 uShallow; uniform vec3 uDeep;',
    'varying vec2 vP; varying float vE;',
    'void main(){',
    '  vec2 q = vec2(vP.x - uT * uFlow, vP.y);',
    '  float a1 = sin(q.x * 2.1 + sin(q.y * 3.1 + uT * 0.7) * 1.2);',
    '  float a2 = sin(q.y * 4.3 + sin(q.x * 1.7 - uT * 0.5) * 1.4 + 1.3);',
    '  float net = 1.0 - smoothstep(0.0, 0.07, abs(a1 * a2));',                       // 弯弯曲曲的亮线，像水底的光纹
    '  float depth = smoothstep(0.0, uDeepAt, vE);',
    '  vec3 col = mix(uShallow, uDeep, depth);',
    '  col += net * 0.13 * (0.3 + 0.7 * depth);',
    '  float edge = uFoam * (0.2 + 0.07 * sin(vP.x * 4.3 + uT * 1.5) + 0.06 * sin(vP.y * 5.1 - uT * 1.1 + vP.x * 2.0));',
    '  float foam = 1.0 - smoothstep(edge * 0.5, edge, vE);',                           // 岸边一圈会动的白沫
    '  col = mix(col, vec3(1.0), foam * 0.82);',
    '  float a = max(mix(0.5, 0.93, depth), foam * 0.88);',
    '  gl_FragColor = vec4(col * uTint, a);',
    '}'].join('\n');
  function v3(hex) { return new T.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255); }
  function buildWater() {
    var W = { pond: L.pond ? { c: L.pond.c, r: L.pond.r - 0.02, y: L.pond.y } : null }; life.water = [];
    if (!W || !T.ShaderMaterial || !T.BufferGeometry) return;
    function mat(flow, foam, deepAt) {
      var m = new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uFlow: { value: flow }, uFoam: { value: foam }, uDeepAt: { value: deepAt }, uTint: { value: new T.Vector3(1, 1, 1) }, uShallow: { value: v3(0x9fe0ee) }, uDeep: { value: v3(0x45b1df) } },
        vertexShader: WATER_VS, fragmentShader: WATER_FS, transparent: true, depthWrite: false, fog: false });
      life.water.push(m); return m;
    }
    function mesh(pos, uv, e, idx, m, order) {
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
      g.setAttribute('aE', new T.BufferAttribute(new Float32Array(e), 1));
      g.setIndex(idx);
      var me = new T.Mesh(g, m); me.renderOrder = order; me.frustumCulled = false; S.scene.add(me); return me;
    }
    // 小溪：沿中线铺一条带子，每一截三个点（左岸、中间、右岸）
    var P = W.stream && W.stream.path, i, k;
    if (P && P.length > 2) {
      var pos = [], uv = [], e = [], idx = [], len = 0;
      for (i = 0; i < P.length; i++) {
        var a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d, hw = P[i][2] / 2;
        if (i) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
        for (k = -1; k <= 1; k++) { pos.push(P[i][0] + nx * hw * k, W.stream.y, P[i][1] + nz * hw * k); uv.push(len, hw * k); e.push(k ? 0 : 1); }
        if (i) { var o = (i - 1) * 3; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); }
      }
      mesh(pos, uv, e, idx, mat(0.55, 0.8, 0.6), 2).material.side = T.DoubleSide;
    }
    // 圆形的水面（池塘、喷泉的水盆和上面的小碗）：几圈同心圆；小溪流进来的那个口子不画白沫
    function round(cfg, foam, deepAt, order) {
      if (!cfg) return;
      var fr = [0, 0.4, 0.72, 0.9, 1], seg = 40, pos = [], uv = [], e = [], idx = [], r, s;
      for (r = 0; r < fr.length; r++) for (s = 0; s < seg; s++) {
        var an = s / seg * TAU, x = cfg.c[0] + Math.cos(an) * cfg.r * fr[r], z = cfg.c[1] + Math.sin(an) * cfg.r * fr[r], ev = 1 - fr[r];
        if (cfg.inflow != null && r >= 3) { var da = Math.abs(an - ((cfg.inflow % TAU) + TAU) % TAU); if (da > Math.PI) da = TAU - da; if (da < 0.36) ev = Math.max(ev, 0.5 * (1 - da / 0.36) + ev * (da / 0.36)); }
        pos.push(x, cfg.y, z); uv.push(x, z); e.push(ev);
      }
      for (r = 0; r < fr.length - 1; r++) for (s = 0; s < seg; s++) { var a0 = r * seg + s, a1 = r * seg + (s + 1) % seg, b0 = a0 + seg, b1 = a1 + seg; idx.push(a0, b0, a1, a1, b0, b1); }
      mesh(pos, uv, e, idx, mat(0, foam, deepAt), order).material.side = T.DoubleSide;
    }
    round(W.pond, 0.24, 0.3, 3);
    round(W.basin, 0.4, 0.45, 3);
    round(W.bowl, 0.5, 0.7, 3);
    // 喷泉：从上面的小碗沿一圈落进水盆的水帘
    if (W.bowl && W.basin && T.CylinderGeometry) {
      var cm = new T.ShaderMaterial({ uniforms: { uT: { value: 0 }, uTint: { value: new T.Vector3(1, 1, 1) } },
        vertexShader: 'varying vec2 vP; void main(){ vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uT; uniform vec3 uTint; varying vec2 vP; void main(){ float s = sin(vP.x * 87.96 + sin(vP.y * 9.0 + uT * 7.0) * 1.2) * 0.5 + 0.5; float f = sin(vP.y * 3.1416); gl_FragColor = vec4(vec3(0.88, 0.97, 1.0) * uTint, (0.14 + 0.4 * s * s) * (0.3 + 0.7 * f)); }',
        transparent: true, depthWrite: false, side: T.DoubleSide, fog: false });
      var h = W.bowl.y - W.basin.y - 0.08, cyl = new T.Mesh(new T.CylinderGeometry(W.bowl.r + 0.09, W.bowl.r + 0.2, h, 28, 1, true), cm);
      cyl.position.set(W.bowl.c[0], W.basin.y + 0.02 + h / 2, W.bowl.c[1]); cyl.renderOrder = 4; S.scene.add(cyl);
      life.water.push(cm);
    }
  }
  function ring(x, y, z, s0, s1, dur) {
    for (var i = 0; i < life.rings.length; i++) {
      var p = life.rings[i]; if (p.life > 0) continue;
      p.life = p.max = dur; p.s0 = s0; p.s1 = s1; p.m.position.set(x, y, z); p.m.scale.set(s0, 1, s0); p.m.visible = true; return;
    }
  }
  function puff(x, y, z, vx, vy, vz, size, max, grow) {
    for (var i = 0; i < life.puffs.length; i++) {
      var p = life.puffs[i]; if (p.life > 0) continue;
      p.life = p.max = max; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.grow = grow;
      p.s.position.set(x, y, z); p.s.visible = true; return;
    }
  }

  // 火车现在挡不挡道口：只有“正在进站”开过道口的那一段
  function trainSweeping() {
    var tn = life && life.train, TX = KI.extra.train; if (!tn || tn.state !== 'in') return false;
    return tn.x + TX.front < L.rails.cross + 9.5 && tn.x + TX.back > L.rails.cross - 1.2;
  }
  function updateTrain(dt) {
    var tn = life.train, TX = KI.extra.train, TR = L.train, rz = L.rails.z, cross = L.rails.cross; if (!tn) return;
    var inBand = Math.abs(st.z - rz) < 0.9 && Math.abs(st.x - cross) < 1.8;
    if (tn.state === 'hidden') { tn.t -= dt; if (tn.t <= 0) { tn.state = 'in'; tn.x = TR.start; tn.v = 6; } }
    else if (tn.state === 'in') {
      var dist = tn.x - TR.stop, want = Math.min(6, Math.sqrt(Math.max(0, 2 * 2.0 * dist)) + 0.3);
      if (inBand && tn.x + TX.front > cross + 1.2) want = Math.min(want, Math.max(0, (tn.x + TX.front - cross - 1.2) * 2));      // 奶蛙还在道口上：在外面等一下
      tn.v += clamp(want - tn.v, -6 * dt, 3 * dt);
      tn.x -= tn.v * dt;
      if (tn.x <= TR.stop + 0.02) { tn.x = TR.stop; tn.v = 0; tn.state = 'stop'; tn.t = rand(8, 12); }
    } else if (tn.state === 'stop') { tn.t -= dt; if (tn.t <= 0) tn.state = 'out'; }
    else { tn.v = Math.min(6, tn.v + 1.6 * dt); tn.x -= tn.v * dt; if (tn.x <= TR.end) { tn.state = 'hidden'; tn.t = rand(12, 22); tn.v = 0; } }
    S.train.position.set(tn.x, tn.v > 0.2 ? Math.sin(clock * 22) * 0.008 : 0, rz);
    S.train.visible = tn.state !== 'hidden';
    for (var wi = 0; wi < tn.wheels.length; wi++) tn.wheels[wi].m.rotation.z += tn.v * dt / tn.wheels[wi].r;      // 往左开，轮子逆时针转
    var down = tn.state === 'in' && tn.x + TX.front < cross + 16;
    for (var gi = 0; gi < life.gates.length; gi++) {
      var gt = life.gates[gi];
      gt.k += clamp((down ? 0 : 1) - gt.k, -dt * 1.5, dt * 1.1);
      gt.p.rotation.z = gt.d * 1.3 * ease(gt.k);
      gt.glow.visible = gt.k < 0.92; gt.glow.material.opacity = Math.sin(clock * 9 + gi * Math.PI) > 0 ? 0.95 : 0.12;
    }
    if (S.train.visible) {                             // 烟：开得越快冒得越密，停着也隔一会儿冒一小团
      life.emit.train += dt * (tn.v > 0.2 ? 3 + tn.v * 0.9 : 0.8);
      while (life.emit.train > 1) { life.emit.train -= 1; puff(tn.x + TX.funnel[0], TX.funnel[1], rz, tn.v * 0.35 + rand(-0.1, 0.1), rand(0.7, 1.0), rand(-0.1, 0.1), rand(0.28, 0.4), rand(1.3, 1.9), 1.5); }
    }
  }
  function updateLife(dt) {
    if (!life) return;
    var fx = WD.fx, day = S.day, night = S.night, i, p, t = clock, PD = L.pond;
    updateTrain(dt);
    if (S.mill) S.mill.rotation.z -= dt * 0.6;
    // 炊烟：奶蛙家的烟囱、烘焙屋（建好以后）、营地的篝火
    life.emit.chim += dt * 0.6; life.emit.fire += dt * 0.55; life.emit.bake += dt * 0.7;
    while (life.emit.chim > 1) { life.emit.chim -= 1; (fx.smoke || []).forEach(function (q) { puff(q[0], q[1], q[2], rand(0.12, 0.22), rand(0.45, 0.6), rand(-0.05, 0.05), rand(0.14, 0.2), rand(2.4, 3.2), 2.2); }); }
    while (life.emit.fire > 1) { life.emit.fire -= 1; (fx.fire || []).forEach(function (q) { puff(q[0], q[1] + 0.2, q[2], rand(0.05, 0.14), rand(0.4, 0.55), 0, rand(0.15, 0.2), rand(1.4, 1.9), 1.6); }); }
    while (life.emit.bake > 1) {
      life.emit.bake -= 1;
      var bk = bd.mgr && plotOf('bakery'), bi = bk && buildInfo('bakery');
      if (bi && bi.lv > 0) puff(bk.at[0] + 0.45 * bk.k, (bd.top.bakery || 1.8) + 0.05, bk.at[1] - 0.35 * bk.k, rand(0.1, 0.2), rand(0.45, 0.6), rand(-0.04, 0.04), rand(0.14, 0.2), rand(2.4, 3.2), 2.2);
    }
    for (i = 0; i < life.puffs.length; i++) {
      p = life.puffs[i]; if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.s.visible = false; continue; }
      var u = 1 - p.life / p.max;
      p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
      p.s.scale.setScalar(p.size * (1 + u * p.grow));
      p.s.material.opacity = (u < 0.15 ? u / 0.15 : 1 - ease((u - 0.3) / 0.7)) * (0.22 + 0.3 * day);
    }
    // 水面闪光
    for (i = 0; i < life.sparks.length; i++) {
      p = life.sparks[i]; p.t += dt;
      if (p.t > p.dur) { p.t = 0; p.dur = rand(0.7, 1.5); var a = rand(0, TAU), r = PD.r * 0.85 * Math.sqrt(Math.random()); p.s.position.set(PD.c[0] + r * Math.cos(a), PD.y + 0.03, PD.c[1] + r * Math.sin(a)); }
      var k = Math.sin(Math.PI * p.t / p.dur);
      p.s.material.opacity = k * (0.2 + 0.6 * day); p.s.scale.setScalar(p.size * (0.5 + 0.7 * k));
    }
    // 蝴蝶：绕着花坛飞，翅膀一张一合
    for (i = 0; i < life.flies.length; i++) {
      p = life.flies[i]; p.a += p.w * dt;
      var rx = p.r * (1 + 0.3 * Math.sin(t * 0.7 + p.ph));
      p.s.position.set(p.c[0] + Math.cos(p.a) * rx, p.h + 0.18 * Math.sin(t * 2.3 + p.ph), p.c[1] + Math.sin(p.a * 1.3) * rx * 0.8);
      p.s.scale.set(0.28 * (0.2 + 0.8 * Math.abs(Math.sin(t * 13 + p.ph))), 0.28, 1);
      p.s.material.opacity = day; p.s.visible = day > 0.05;
    }
    // 萤火虫
    for (i = 0; i < life.bugs.length; i++) {
      p = life.bugs[i];
      p.s.visible = night > 0.05; if (!p.s.visible) continue;
      p.s.position.set(p.c[0] + Math.sin(t * p.sp + p.ph) * p.r, p.h + 0.3 * Math.sin(t * p.sp * 1.7 + p.ph * 2), p.c[1] + Math.cos(t * p.sp * 0.8 + p.ph) * p.r);
      p.s.scale.setScalar(0.24); p.s.material.opacity = night * (0.35 + 0.65 * Math.max(0, Math.sin(t * 1.9 + p.ph * 3)));
    }
    // 灯光
    var glow = Math.max(night, S.twi * 0.5);
    for (i = 0; i < life.glows.length; i++) { p = life.glows[i]; p.s.visible = glow > 0.03; p.s.material.opacity = glow * p.k; }
    for (i = 0; i < life.pools.length; i++) { p = life.pools[i]; p.visible = glow > 0.03; p.material.opacity = glow * 0.32; }
    for (i = 0; i < life.torches.length; i++) {
      p = life.torches[i];
      var fl = 0.8 + 0.2 * Math.sin(t * 11 + p.ph) * Math.sin(t * 7.3 + p.ph * 2);
      p.s.scale.setScalar((0.7 + 1.0 * night) * fl); p.s.material.opacity = (0.35 + 0.5 * night) * fl;
    }
    for (i = 0; i < life.crystals.length; i++) {
      p = life.crystals[i];
      var pu = 0.6 + 0.4 * Math.sin(t * 1.6 + p.ph);
      p.s.scale.setScalar(0.7 + 0.5 * night); p.s.material.opacity = (0.18 + 0.55 * night) * pu;
    }
    // 水面：时间往前走，夜里水色跟着变暗变蓝
    var wt = S.waterTint;
    for (i = 0; i < life.water.length; i++) { var un = life.water[i].uniforms; un.uT.value = t; if (wt) un.uTint.value.copy(wt); }
    // 水圈：慢慢变大变淡
    for (i = 0; i < life.rings.length; i++) {
      p = life.rings[i]; if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) { p.m.visible = false; continue; }
      var ru = 1 - p.life / p.max, rs = p.s0 + (p.s1 - p.s0) * (1 - (1 - ru) * (1 - ru));
      p.m.scale.set(rs, 1, rs); p.m.material.opacity = (1 - ru) * (0.35 + 0.4 * day);
    }
    var rocks = fx.rocks || [];                        // 跳跳石边上隔一会儿冒一圈
    if (rocks.length && PD) {
      life.emit.rock += dt * (life.lite ? 0.6 : 1.2);
      while (life.emit.rock > 1) { life.emit.rock -= 1; var rk = rocks[Math.floor(Math.random() * rocks.length)]; ring(rk[0], PD.y + 0.02, rk[1], rk[2] * 1.6, rk[2] * 3.0, rand(1.4, 2.0)); }
    }
    // 小鸭子：沿椭圆慢慢游，身子轻轻晃，隔一会儿低头扎一下水；身后拖着水圈
    var D = L.ducks;
    for (i = 0; i < life.ducks.length; i++) {
      p = life.ducks[i]; p.a += dt * 0.28;
      var ca = Math.cos(p.a), sa = Math.sin(p.a), dkx = D.c[0] + D.rx * ca, dkz = D.c[1] + D.rz * sa;
      p.next -= dt; if (p.next <= 0) { p.dip = 1.3; p.next = rand(7, 14); }
      p.dip = Math.max(0, p.dip - dt);
      var dipK = p.dip > 0 ? Math.sin(Math.PI * (1 - p.dip / 1.3)) : 0;
      p.m.position.set(dkx, PD.y - 0.03 * p.sc + 0.01 * Math.sin(t * 2.2 + p.ph), dkz);
      p.m.rotation.set(0, Math.atan2(D.rz * ca, D.rx * sa), dipK * 0.8 + 0.05 * Math.sin(t * 1.7 + p.ph));
      p.wake += dt; if (p.wake > 0.95) { p.wake = 0; ring(dkx, PD.y + 0.008, dkz, 0.3 * p.sc, 0.8 * p.sc, 1.5); }
    }
    // 蜻蜓
    for (i = 0; i < life.dflies.length; i++) {
      p = life.dflies[i]; p.t -= dt;
      if (p.t <= 0) { p.t = rand(1.2, 3.2); p.tx = p.c[0] + rand(-0.45, 0.45); p.ty = p.c[1] + rand(0.08, 0.5); p.tz = p.c[2] + rand(-0.35, 0.35); }
      var dk = 1 - Math.exp(-dt * 7);
      p.x += (p.tx - p.x) * dk; p.y += (p.ty - p.y) * dk; p.z += (p.tz - p.z) * dk;
      p.s.position.set(p.x + 0.015 * Math.sin(t * 31 + p.ph), p.y + 0.012 * Math.sin(t * 27 + p.ph), p.z);
      p.s.scale.set(0.28, 0.28 * (0.75 + 0.25 * Math.abs(Math.sin(t * 40 + p.ph))), 1);
      p.s.material.opacity = day; p.s.visible = day > 0.05;
    }
    // 小鱼：跳出来划一道小弧线再落回去
    var fi = life.fish;
    if (fi) {
      var was = fi.t; fi.t += dt;
      if (was < 0 && fi.t >= 0) {
        var fa = rand(Math.PI * 1.05, Math.PI * 1.95), fr = PD.r * rand(0.25, 0.65);
        fi.a = [PD.c[0] + Math.cos(fa) * fr + 0.25, PD.c[1] + Math.sin(fa) * fr];
        fi.b = [fi.a[0] - 0.5, fi.a[1] + rand(-0.12, 0.12)];
        ring(fi.a[0], PD.y + 0.01, fi.a[1], 0.15, 0.6, 1.0);
      }
      if (fi.t >= 0) {
        var fu = fi.t / 0.62;
        if (fu >= 1) { fi.s.visible = false; ring(fi.b[0], PD.y + 0.01, fi.b[1], 0.2, 0.85, 1.3); fi.t = -rand(7, 14); }
        else {
          fi.s.visible = true;
          fi.s.position.set(fi.a[0] + (fi.b[0] - fi.a[0]) * fu, PD.y + 0.42 * Math.sin(Math.PI * fu), fi.a[1] + (fi.b[1] - fi.a[1]) * fu);
          fi.s.scale.set(0.24, 0.24, 1); fi.s.material.rotation = -(0.9 - 1.8 * fu);
          fi.s.material.opacity = 0.95 * (0.5 + 0.5 * day);
        }
      }
    }
    // 花瓣：从镜头附近的高处慢慢飘下来，打着转，落地后淡掉（白天）
    for (i = 0; i < life.petals.length; i++) {
      p = life.petals[i]; p.t += dt;
      if (p.t < 0) continue;
      if (!p.s.visible) {
        if (day < 0.3) { p.t = -rand(2, 6); continue; }
        p.x = cam.fx + rand(-5, 5); p.z = cam.fz + rand(-7, 6); p.y = rand(2.5, 4.2); p.vx = rand(0.15, 0.35); p.s.visible = true; p.t = 0;
      }
      p.x += (p.vx + 0.12 * Math.sin(t * 1.3 + p.ph)) * dt; p.z += 0.06 * Math.cos(t * 0.9 + p.ph) * dt; p.y -= (0.32 + 0.08 * Math.sin(t * 2.1 + p.ph)) * dt;
      var gy = groundY(p.x, p.z) + 0.03;
      p.s.position.set(p.x, Math.max(gy, p.y), p.z);
      p.s.material.rotation += p.spin * dt; p.s.scale.set(0.11, 0.11 * (0.5 + 0.5 * Math.abs(Math.sin(t * 2.4 + p.ph))), 1);
      p.s.material.opacity = day * (p.y < gy ? Math.max(0, 1 - (gy - p.y) * 1.5) : 1);
      if (p.y < gy - 0.7) { p.s.visible = false; p.t = -rand(1, 5); }
    }
    // 阳光里的微尘：暖金色的小点，慢慢浮着、一闪一闪（白天）
    for (i = 0; i < life.motes.length; i++) {
      p = life.motes[i];
      p.s.visible = day > 0.2; if (!p.s.visible) continue;
      var mx = cam.fx + p.ox + Math.sin(t * p.sp + p.ph) * 0.8, mz = cam.fz + p.oz + Math.cos(t * p.sp * 0.8 + p.ph) * 0.6;
      p.s.position.set(mx, groundY(mx, mz) + p.h + 0.25 * Math.sin(t * 0.5 + p.ph), mz);
      p.s.scale.setScalar(0.07); p.s.material.opacity = day * 0.55 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 1.3 + p.ph * 2)));
    }
    // 打盹的 z：从头顶一个接一个飘起来
    for (i = 0; i < life.zzz.length; i++) {
      p = life.zzz[i];
      if (st.nap < 0.6 || !S.char) { p.s.visible = false; continue; }
      p.t = (p.t + dt * 0.35) % 1;
      var hx = st.x + Math.sin(st.yaw) * 0.1, hz = st.z + Math.cos(st.yaw) * 0.1;
      p.s.visible = true; p.s.position.set(hx + p.t * 0.35, st.y + 1.15 + p.t * 0.7, hz);
      p.s.scale.setScalar(0.14 + p.t * 0.14); p.s.material.opacity = Math.sin(Math.PI * p.t) * 0.9;
    }
    for (i = life.hearts.length - 1; i >= 0; i--) {
      var hh = life.hearts[i]; hh.life += dt;
      hh.s.position.y += dt * 0.7; hh.s.material.opacity = Math.max(0, 1 - hh.life / 1.1);
      if (hh.life > 1.1) { S.scene.remove(hh.s); hh.s.material.dispose(); life.hearts.splice(i, 1); }
    }
  }
  function heart(x, y, z, s) { var h = sprite(S.tex.heart); h.position.set(x, y, z); h.scale.setScalar(s || 0.34); h.renderOrder = 6; life.hearts.push({ s: h, life: 0 }); }

  // ------------------------------------------------------------ 宠物小院：小屋按等级显示；没在小窝里的宠物在院子里各个角落过日子
  // 规则和存档都是 pets.js 原来的（yardState / yardBuild / yardPet），这里只管画和点。
  var yard = { sig: null, ents: [], at: 0 };
  var PET_SCALE = 0.62, HOUSE_NAMES = ['粉粉小屋', '蓝蓝小屋'];
  function petsApi() { return window.NaiwaPets || null; }
  function yardState() { try { var P = petsApi(); return P && P.yardState ? P.yardState() : null; } catch (e) { return null; } }
  function petHouseAt(i) { var p = (L.pieces || []).filter(function (q) { return q.part === (i ? 'b1' : 'a1'); })[0]; return p ? p.at : [4.6, 3.9]; }
  function placePet(e) {
    var P = petsApi(); if (!P || !P.petModel) return;
    if (e.model) S.scene.remove(e.model.root);
    try { e.model = P.petModel(e.id, { color: e.skin }); } catch (x) { e.model = null; }
    if (!e.model) return;
    e.model.root.scale.setScalar(PET_SCALE);
    e.model.root.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    S.scene.add(e.model.root);
  }
  function freeAnchor(e) {                            // 挑一个没被别的宠物占着、离奶蛙不太近的地方
    var A2 = L.petAnchors || [[4.4, 3.2]], best = null, tries = 0;
    while (tries++ < 12) {
      var c = A2[Math.floor(Math.random() * A2.length)];
      if (yard.ents.some(function (o) { return o !== e && Math.hypot(o.tx - c[0], o.tz - c[1]) < 0.9; })) continue;
      if (Math.hypot(st.x - c[0], st.z - c[1]) < 0.9) continue;
      best = c; break;
    }
    best = best || A2[0];
    return [best[0] + rand(-0.35, 0.35), best[1] + rand(-0.3, 0.3)];
  }
  function syncYard() {
    if (!S || !S.ready) return;
    var y = yardState(), lv = y ? y.lv : [1, 0], parts = S.petParts;
    ['a', 'b'].forEach(function (k, hi) { var l = lv[hi] || 0; for (var n = 0; n <= 3; n++) if (parts[k + n]) parts[k + n].visible = n === 0 ? l < 1 : l >= n; });
    var housed = y ? y.residents.housed.slice(0, 8) : [], sig = JSON.stringify(housed);
    if (sig === yard.sig) return;
    yard.sig = sig;
    yard.ents.forEach(function (e) { if (e.model) S.scene.remove(e.model.root); if (e.sh) S.scene.remove(e.sh); });
    yard.ents = [];
    housed.forEach(function (r) {
      var e = { id: r.id, skin: r.skin, x: 0, z: 0, tx: 0, tz: 0, walk: false, timer: rand(1, 6), yaw: rand(-1, 1), yawTo: 0.3, t: rand(0, 10), hop: 0, mood: 'idle', moodT: 0, model: null, sh: groundPlane(S.tex.shadow, 0.6, 0.48) };
      yard.ents.push(e);
      var c = freeAnchor(e); e.x = e.tx = c[0]; e.z = e.tz = c[1];
      placePet(e);
    });
  }
  // 每只宠物：在一个地方待一会儿（发呆、东张西望、趴下打个盹、原地蹦一下），然后慢慢挪到另一个地方
  function updateYard(dt) {
    yard.at -= dt; if (yard.at <= 0) { yard.at = 0.6; syncYard(); }
    var red = reduced(), i, e;
    for (i = 0; i < yard.ents.length; i++) {
      e = yard.ents[i];
      if (!e.model || (!e.model.glb && window.NaiwaPetModels && NaiwaPetModels.hasGlb && NaiwaPetModels.hasGlb(e.id))) placePet(e);
      if (!e.model) { e.sh.visible = false; continue; }
      e.t += dt; e.timer -= dt; e.hop = Math.max(0, e.hop - dt * 2.4);
      if (e.walk) {
        var dx = e.tx - e.x, dz = e.tz - e.z, d = Math.hypot(dx, dz);
        if (d < 0.05) { e.walk = false; e.timer = rand(5, 13); e.mood = ['idle', 'look', 'nap', 'idle', 'look'][Math.floor(Math.random() * 5)]; e.moodT = 0; }
        else { var sp = Math.min(d, 0.5 * dt); e.x += dx / d * sp; e.z += dz / d * sp; e.yawTo = Math.atan2(dx, dz); }
      } else if (e.timer <= 0) {
        var c = freeAnchor(e); e.tx = c[0]; e.tz = c[1]; e.walk = true; e.mood = 'walk';
      } else {
        e.moodT += dt;
        if (e.greet > clock) e.yawTo = Math.atan2(st.x - e.x, st.z - e.z);
        else if (e.mood === 'look') e.yawTo = 0.3 + Math.sin(e.moodT * 0.6 + e.t) * 1.1;          // 东张西望
        else e.yawTo = 0.3;
        if (e.mood === 'idle' && Math.random() < dt * 0.06) e.hop = 0.6;                        // 偶尔原地蹦一下
      }
      var df = e.yawTo - e.yaw; while (df > Math.PI) df -= TAU; while (df < -Math.PI) df += TAU;
      e.yaw += df * (1 - Math.exp(-dt * (e.walk ? 8 : 2)));
      var gy = groundY(e.x, e.z), nap = e.mood === 'nap' && !e.walk ? Math.min(1, e.moodT / 1.2) : 0;
      e.model.root.position.set(e.x, gy, e.z); e.model.root.rotation.y = e.yaw;
      if (e.model.pivot) {
        e.model.pivot.position.y = (red ? 0 : e.walk ? Math.abs(Math.sin(e.t * 10)) * 0.06 : Math.max(0, Math.sin(e.t * 1.7)) * 0.012 * (1 - nap)) + Math.sin(Math.min(1, e.hop) * Math.PI) * 0.45;
        e.model.pivot.rotation.z = red || !e.walk ? 0 : Math.sin(e.t * 10) * 0.06;
        // 打盹：慢慢压扁一点、一起一伏地呼吸
        var br = nap ? 1 + Math.sin(e.t * 1.6) * 0.03 : 1;
        e.model.pivot.scale.set(1 + 0.08 * nap, (1 - 0.14 * nap) * br, 1 + 0.06 * nap);
      }
      e.sh.visible = true; e.sh.position.set(e.x, gy + 0.05, e.z + 0.03);
    }
  }
  // 奶蛙走到宠物窝：宠物们停下来、转过去看它，一个接一个蹦一下
  function greetYard() {
    yard.ents.forEach(function (e, k) {
      if (Math.hypot(e.x - st.x, e.z - st.z) > 4) return;
      e.walk = false; e.timer = Math.max(e.timer, 2.4 + k * 0.15); e.greet = clock + 2.6; e.mood = 'idle';
      setTimeout(function () { e.hop = 1; }, 120 + k * 130);
    });
  }
  function petAt(cx, cy) {
    var r = el.canvas.getBoundingClientRect(), best = null, bdd = 34;
    yard.ents.forEach(function (e) {
      if (!e.model) return;
      var p = project(e.x, groundY(e.x, e.z) + 0.3, e.z), d = Math.hypot(r.left + p[0] * r.width - cx, r.top + p[1] * r.height - cy);
      if (d < bdd) { bdd = d; best = e; }
    });
    return best;
  }
  function petIt(e) {
    e.hop = 1; e.walk = false; e.timer = Math.max(e.timer, 2.5); e.mood = 'idle';
    heart(e.x, groundY(e.x, e.z) + 0.8, e.z, 0.34);
    try { if (H.vibrate) H.vibrate(8); } catch (x) {}
    var P = petsApi(), res = null; try { res = P && P.yardPet && P.yardPet(e.id); } catch (x) {}
    if (res && res.first && res.bond) { var sp = null; try { sp = P.species(e.id); } catch (x) {} toast(((sp && sp.name) || '它') + '很开心，亲密度 +1（每天一次）'); }
  }

  // 小院卡片：两间小屋的等级、住了谁、用星砂建 / 升级
  function yardCost(i, lv) { var c = (window.NAIWA_PETS_CONFIG || {}).yard || {}; return !lv ? (c.unlock || [0, 300])[i] || 0 : lv < 3 ? (c.upgrade || [200, 400])[lv - 1] || 0 : 0; }
  function starSand() { try { var d = H.data && H.data(); return (d && d.starSand) || 0; } catch (e) { return 0; } }
  function renderYard() {
    var P = petsApi(), y = yardState(), sheet = el.sheet; if (!sheet) return;
    var sand = starSand(), html = '';
    if (!y) html = '<p class="town-note">宠物小屋还没准备好，回小窝看看宠物再来。</p>';
    else {
      y.lv.forEach(function (lv, i) {
        var who = y.residents.housed.filter(function (r) { return r.house === i; }), cost = yardCost(i, lv), cap = y.cap ? y.cap[i] : 0;
        html += '<article class="town-house' + (lv ? '' : ' lot') + '"><i class="town-house-ic h' + i + '">' + sticker(IC.home) + '</i><div class="town-house-tx"><b>' + HOUSE_NAMES[i] + (lv ? '<em>' + lv + ' 级</em>' : '') + '</b>';
        if (lv) {
          html += '<small>住了 ' + who.length + ' / ' + cap + ' 只</small>';
          if (who.length) html += '<span class="town-faces">' + who.map(function (r) { var nm = ''; try { nm = P.species(r.id).name; } catch (e) {} return '<img src="' + P.face(r.id, r.skin, 96) + '" alt="' + nm + '">'; }).join('') + '</span>';
        } else html += '<small>还是一块空地，建好能住 2 只</small>';
        html += '</div>';
        if (lv < 3) html += '<button type="button" class="town-build town-clay" data-i="' + i + '"' + (sand >= cost ? '' : ' data-short="1"') + '><span>' + (lv ? '升到 ' + (lv + 1) + ' 级' : '建小屋') + '</span><small><i></i>' + cost + '</small></button>';
        else html += '<span class="town-max">已满级</span>';
        html += '</article>';
      });
      var wait = y.residents.waiting.length;
      html += '<p class="town-note">' + (wait ? '还有 ' + wait + ' 只在宠物小屋里排队，建小屋或升级就能多出来一只。' : '没放在小窝里的宠物住在这里，点一点它们会很开心。') + '</p>';
    }
    sheet.querySelector('.town-sand b').textContent = sand;
    sheet.querySelector('.town-houses').innerHTML = html;
  }
  function openYard() { if (!el.sheet) return; hideCard(); renderYard(); el.sheet.hidden = false; el.sheet.classList.remove('in'); void el.sheet.offsetWidth; el.sheet.classList.add('in'); el.layer.classList.add('town-carded'); }
  function closeYard(back) { if (!el.sheet || el.sheet.hidden) return; el.sheet.hidden = true; el.layer.classList.remove('town-carded'); if (back && sel && sel.id === 'pets') showCard(sel); }
  function buildHouse(i) {
    var P = petsApi(), y = yardState(); if (!P || !P.yardBuild || !y) return;
    var cost = yardCost(i, y.lv[i] || 0), sand = starSand();
    if (sand < cost) { needForHouse(i); return; }
    var res = null; try { res = P.yardBuild(i); } catch (e) {}
    if (res && res.ok) {
      toast(res.lv === 1 ? HOUSE_NAMES[i] + '建好啦！' : HOUSE_NAMES[i] + '升到 ' + res.lv + ' 级，能多住一只啦');
      yard.at = 0; syncYard();
      var h = petHouseAt(i);      // 庆祝一下：小屋上冒几团烟、几圈水圈一样的光环，院子里的宠物一起蹦
      for (var k = 0; k < 7; k++) puff(h[0] + rand(-0.6, 0.6), rand(0.3, 1.2), h[1] + rand(-0.3, 0.6), rand(-0.3, 0.3), rand(0.5, 1.0), rand(-0.1, 0.1), rand(0.3, 0.5), rand(0.8, 1.3), 1.4);
      yard.ents.forEach(function (e) { e.hop = 1; });
      try { if (H.hud) H.hud(); } catch (e) {}
    } else toast(res && res.reason === 'sand' ? '星砂不够，还差 ' + res.need : res && res.reason === 'max' ? '已经是最高级' : '没有成功，稍后再试');
    renderYard();
  }

  // ------------------------------------------------------------ 玩家建的建筑（旧小院的“建设”，0.10.163 搬进来）
  // 存档还是游戏原来的 data.yardBuild（等级、施工中的任务、第二施工位）。规则、花费、用时、建筑模型都调运行包自己的函数（H.yard()），
  // 这里只管摆位置和界面。位置在 town-layout.js 的 plots。
  var bd = { mgr: null, group: null, defs: {}, sh: {}, top: {}, at: 0, chips: {}, open: '', marks: {}, markG: null, done: {} };
  // 还没建的地块：运行包的 0 级是一块灰白地基。0.10.165 换成土、木桩和麻绳，用户觉得像施工工地；
  // 0.10.167 改成“一小圈三叶草和小白花围成的花环 + 一个小巧的木桩路牌”，新存档满眼也是童话花园。
  // 只是外观：点它、建设规则、存档都不变；一开工就换回运行包自己的施工模型。
  function plotMark(id, w, d) {
    if (bd.marks[id]) return bd.marks[id];
    if (!bd.markG) { bd.markG = new T.Group(); bd.markG.name = 'town-plot-marks'; S.scene.add(bd.markG); }
    var g = new T.Group(); g.name = 'town-plot-mark ' + id;
    var leafG = new T.SphereGeometry(1, 8, 5), M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), SC = new T.Vector3(), C = new T.Color();
    var n = 16, leaves = [], flowers = [], hearts = [];
    for (var i = 0; i < n; i++) {
      var an = i / n * Math.PI * 2 + (i % 3) * 0.05, rx = w * 0.5 * (0.96 + 0.08 * Math.sin(i * 2.1)), rz = d * 0.5 * (0.96 + 0.08 * Math.cos(i * 1.7));
      var x = Math.cos(an) * rx, z = Math.sin(an) * rz;
      leaves.push([x, z, 0.09 + (i % 2) * 0.025]);
      if (i % 2 === 0) { var fx = x * 1.02 + (Math.random() - 0.5) * 0.06, fz = z * 1.02; flowers.push([fx, fz]); hearts.push([fx, fz]); }
    }
    function instMesh(geo, mat, list, f) {
      var m = new T.InstancedMesh(geo, mat, list.length);
      list.forEach(function (q, k) { f(q, k); m.setMatrixAt(k, M.compose(P, Q, SC)); });
      m.instanceMatrix.needsUpdate = true; m.receiveShadow = true; g.add(m); return m;
    }
    instMesh(leafG, new T.MeshLambertMaterial({ color: 0x78b45e }), leaves, function (q) { P.set(q[0], 0.025, q[1]); Q.identity(); SC.set(q[2], q[2] * 0.42, q[2] * 0.9); });
    var petalG = new T.CircleGeometry(0.055, 10); petalG.rotateX(-Math.PI / 2);
    instMesh(petalG, new T.MeshLambertMaterial({ color: 0xfdf8ee, side: T.DoubleSide }), flowers, function (q) { P.set(q[0], 0.075, q[1]); Q.identity(); SC.set(1, 1, 1); });
    instMesh(new T.SphereGeometry(0.022, 6, 4), new T.MeshLambertMaterial({ color: 0xf6d06a }), hearts, function (q) { P.set(q[0], 0.082, q[1]); Q.identity(); SC.set(1, 0.6, 1); });
    // 小木桩路牌：一根圆木桩 + 一块圆角小木牌（像箭头一样一头尖），脚下一朵小花
    var wood = new T.MeshLambertMaterial({ color: 0xa8784a }), plank = new T.MeshLambertMaterial({ color: 0xecc995 });
    var sx = w * 0.5 * 0.55, sz = d * 0.5 + 0.05;
    var post = new T.Mesh(new T.CylinderGeometry(0.032, 0.04, 0.5, 8), wood); post.position.set(sx, 0.25, sz); post.castShadow = true; g.add(post);
    var cap = new T.Mesh(new T.SphereGeometry(0.036, 8, 5), wood); cap.position.set(sx, 0.5, sz); g.add(cap);
    var shape = new T.Shape(); shape.moveTo(-0.17, -0.08); shape.lineTo(0.11, -0.08); shape.lineTo(0.19, 0); shape.lineTo(0.11, 0.08); shape.lineTo(-0.17, 0.08); shape.lineTo(-0.17, -0.08);
    var bgeo = new T.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.012, bevelSegments: 2 });
    var board = new T.Mesh(bgeo, plank); board.position.set(sx + 0.02, 0.38, sz + 0.02); board.rotation.set(0, -0.25, 0.06); board.castShadow = true; g.add(board);
    var line = new T.Mesh(new T.BoxGeometry(0.2, 0.014, 0.006), wood); line.position.set(0.0, 0.0, 0.048); board.add(line);
    var bud = new T.Mesh(new T.CircleGeometry(0.05, 10), new T.MeshLambertMaterial({ color: 0xf6c3cf, side: T.DoubleSide })); bud.rotation.x = -Math.PI / 2; bud.position.set(sx - 0.09, 0.07, sz + 0.06); g.add(bud);
    bd.markG.add(g); bd.marks[id] = g; return g;
  }
  var ICON_BUILD = IC.build;
  var RES = { cookies: '#d9a56d', starSand: '#6fb0ee', crystals: '#f09ac0', mint_fiber: '#8fd0b4', cream_cotton: '#e9d9b8', caramel_button: '#d99a5b' };
  function yardApi() { try { return H && H.yard ? H.yard() : null; } catch (e) { return null; } }
  function plotOf(id) { var a = L.plots || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function fmtLeft(ms) {
    var sec = Math.ceil(Math.max(0, ms) / 1000), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), ss = sec % 60;
    return h ? h + ' 小时 ' + (m < 10 ? '0' : '') + m + ' 分' : m ? m + ' 分 ' + (ss < 10 ? '0' : '') + ss + ' 秒' : ss + ' 秒';
  }
  function fmtClock(ms) {
    var sec = Math.ceil(Math.max(0, ms) / 1000), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), ss = sec % 60;
    return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }
  function fmtSpan(ms) { var h = ms / 3600000; return h >= 1 ? (Math.round(h * 10) / 10) + ' 小时' : Math.round(ms / 60000) + ' 分钟'; }
  function playUnlock() { try { var a = H.rawAudio && H.rawAudio(); if (a && a.play && H.soundOn()) a.play('unlock'); } catch (e) {} }
  function setupBuilds() {
    var Y = yardApi(), plots = L.plots; if (!Y || !Y.make || !plots || !plots.length || !H.data()) return;
    try {
      (Y.defs || []).forEach(function (d) { bd.defs[d.id] = d; });
      bd.group = new T.Group(); bd.group.name = 'town-builds'; S.scene.add(bd.group);
      bd.mgr = Y.make(bd.group);
      PS = plots.filter(function (p) { return bd.defs[p.id]; }).map(function (p) { return { id: 'b:' + p.id, plot: p, stand: p.stand, face: p.at, focus: [p.at[0] * 0.85, p.at[1] + 1.4], bubble: [p.at[0], 2.0 + groundY(p.at[0], p.at[1]), p.at[1]] }; });
      syncBuilds(true);
    } catch (e) { bd.mgr = null; PS = []; try { console.warn('[town] builds', e); } catch (x) {} }
  }
  // 运行包做出来的建筑是按旧小院的坐标和大小摆的：这里挪到新地块上（可以转个方向、放到山坡上）、缩到合适的大小，让它们投影子
  function placeBuilds() {
    if (!bd.mgr) return;
    var box = new T.Box3();
    function fit(p, def) { var rot = p.rot || 0; return { k: p.k, rot: rot, c: Math.cos(rot), s: Math.sin(rot), y: groundY(p.at[0], p.at[1]) }; }
    bd.mgr.roots.forEach(function (root, id) {
      var p = plotOf(id), def = bd.defs[id]; if (!p || !def) { root.visible = false; return; }
      var f = fit(p, def);
      root.scale.setScalar(f.k); root.rotation.y = f.rot;
      if (id === 'fountain') root.position.set(p.at[0], f.y, p.at[1]);
      else { var ox = def.x * f.k, oz = def.z * f.k; root.position.set(p.at[0] - (ox * f.c + oz * f.s), f.y, p.at[1] - (-ox * f.s + oz * f.c)); }
      root.updateMatrixWorld(true);
      try { box.setFromObject(root); bd.top[id] = isFinite(box.max.y) ? f.y + clamp(box.max.y - f.y, 0.5, 4) : f.y + 1.2; } catch (e) { bd.top[id] = f.y + 1.2; }
      var yb = (H.data() || {}).yardBuild || {}, empty = id !== 'fountain' && def.buildable !== false && !((yb.levels || {})[id]) && !((yb.jobs || {})[id]);
      if (empty && isFinite(box.max.x)) {
        var mk = plotMark(id, clamp((box.max.x - box.min.x) * 0.66, 1.0, 1.7), clamp((box.max.z - box.min.z) * 0.66, 0.8, 1.35));
        mk.position.set((box.min.x + box.max.x) / 2, f.y, (box.min.z + box.max.z) / 2); mk.visible = true;
        root.visible = false; bd.top[id] = f.y + 0.65;
      } else { root.visible = true; if (bd.marks[id]) bd.marks[id].visible = false; }
    });
    // 6 级以后的小动画（花、风铃、星星……）是另外一组，原点在建筑中心：同样挪过来
    bd.group.children.forEach(function (ch) {
      var m = /^Yard animated details (\w+)/.exec(ch.name || ''); if (!m) return;
      var p = plotOf(m[1]), def = bd.defs[m[1]]; if (!p || !def) return;
      var f = fit(p, def);
      ch.position.set(p.at[0], f.y, p.at[1]); ch.rotation.y = f.rot; ch.scale.setScalar(f.k * (def.scale || 1));
    });
    bd.group.traverse(function (o) { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // 0.10.167：喷泉换成清透的天蓝水、亮白的水花和暖白石头（运行包原来是灰青色的半透明水，在石盘上看着发灰）
    var fr = bd.mgr.roots.get('fountain'); bd.fwater = [];
    if (fr) fr.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      var m = Array.isArray(o.material) ? o.material[0] : o.material, nm = o.name || '';
      if (/flowing water/i.test(nm)) { m.opacity = Math.max(m.opacity, 0.88); bd.fwater.push({ m: m, day: [0.46, 0.8, 0.96], night: [0.2, 0.36, 0.56] }); }
      else if (/ripples/i.test(nm)) { m.opacity = Math.max(m.opacity, 0.62); bd.fwater.push({ m: m, day: [0.94, 0.99, 1.0], night: [0.55, 0.66, 0.8] }); }
      else if (/droplets/i.test(nm)) { m.opacity = Math.max(m.opacity, 0.95); bd.fwater.push({ m: m, day: [1.0, 1.0, 1.0], night: [0.7, 0.8, 0.92] }); }
      else if (/stonework/i.test(nm)) { m.color.setRGB(1.04, 1.02, 1.0); warmStone(o.geometry); }
    });
    fountainDress(fr);
    fountainTint();
    PS.forEach(function (sp) { sp.bubble[1] = (bd.top[sp.plot.id] || 1.2) + 0.3; });
    // 旧小院的建筑配色偏淡：给材质提一点饱和度（现在有了真实的光和影子，提得比上一版少）
    bd.group.traverse(function (o) {
      var ms = o.isMesh ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach(function (m) {
        if (!m || !m.isMeshStandardMaterial || (m.userData && m.userData.nwTown)) return;
        m.userData.nwTown = 1;
        m.onBeforeCompile = function (sh) {
          sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>',
            '{ float nwL = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)); gl_FragColor.rgb = clamp(mix(vec3(nwL), gl_FragColor.rgb, 1.15), 0.0, 1.0); }\n#include <dithering_fragment>');
        };
        m.customProgramCacheKey = function () { return 'naiwa-town-sat'; };
        m.needsUpdate = true;
      });
    });
  }
  // 喷泉石头：运行包的顶点色是灰绿（带青苔），按亮度换成暖白石头的明暗，原色只留一成
  function warmStone(geo) {
    var c = geo && geo.attributes.color; if (!c || geo.userData.nwWarm) return; geo.userData.nwWarm = 1;
    var W0 = [0.93, 0.86, 0.75];                                   // 暖白（线性）
    for (var i = 0; i < c.count; i++) {
      var r = c.getX(i), g = c.getY(i), b = c.getZ(i), l = 0.3 * r + 0.59 * g + 0.11 * b, k = Math.max(0.42, Math.min(1.08, 0.2 + l * 1.45));
      c.setXYZ(i, W0[0] * k * 0.9 + r * 0.1, W0[1] * k * 0.9 + g * 0.1, W0[2] * k * 0.9 + b * 0.1);
    }
    c.needsUpdate = true;
  }
  // 0 级的喷泉在规则里是还没修好的“废墟”，运行包不出水。这里只在外观上给池子里盛一汪清透的天蓝雨水，
  // 断柱顶上咕嘟冒几颗小水珠，水面闪几点光；修好以后（1 级起）运行包自己的水流接手，这一层自动拿掉。
  function fountainDress(fr) {
    var info = buildInfo('fountain'), want = !!(fr && info && info.lv === 0);
    var D = bd.fdress;
    if (D && (!want || D.root !== fr)) { if (D.g.parent) D.g.parent.remove(D.g); bd.fdress = null; D = null; }
    if (!want || D) { if (D) bd.fwater.push(D.tint); return; }
    var g = new T.Group(); g.name = 'naiwa-fountain-pool';
    var cv = document.createElement('canvas'); cv.width = cv.height = 128; var x = cv.getContext('2d');
    var gr = x.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, '#5fc3ee'); gr.addColorStop(0.62, '#86d6f4'); gr.addColorStop(0.9, '#c4ecf8'); gr.addColorStop(1, '#e9f8fb');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 2.2; x.lineCap = 'round';
    [[40, 46, 16, 3.6, 4.3], [82, 76, 12, 0.4, 1.3], [58, 92, 9, 3.9, 4.7]].forEach(function (a) { x.beginPath(); x.arc(a[0], a[1], a[2], a[3], a[4]); x.stroke(); });
    var tex = new T.CanvasTexture(cv); if ('colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace || 'srgb'; else tex.encoding = T.sRGBEncoding;
    var wm = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.93 });
    var disc = new T.Mesh(new T.CircleGeometry(1, 40), wm); disc.rotation.x = -Math.PI / 2; disc.scale.set(1.25, 1.06, 1); disc.position.y = 0.316; disc.renderOrder = 1; g.add(disc);
    var dm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }), dg = new T.SphereGeometry(0.028, 6, 4), drops = [];
    for (var i = 0; i < 7; i++) { var d = new T.Mesh(dg, dm); d.userData.ph = i / 7; d.userData.an = i * 2.4; g.add(d); drops.push(d); }
    var rm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }), rings = [];
    for (i = 0; i < 3; i++) { var r = new T.Mesh(new T.RingGeometry(0.8, 1, 28), rm.clone()); r.rotation.x = -Math.PI / 2; r.position.y = 0.322; r.userData.ph = i / 3; g.add(r); rings.push(r); }
    var sc = document.createElement('canvas'); sc.width = sc.height = 32; var sx = sc.getContext('2d'), sg = sx.createRadialGradient(16, 16, 0, 16, 16, 16);
    sg.addColorStop(0, 'rgba(255,255,255,1)'); sg.addColorStop(0.35, 'rgba(255,255,255,0.6)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); sx.fillStyle = sg; sx.fillRect(0, 0, 32, 32);
    var stex = new T.CanvasTexture(sc), sparks = [];
    for (i = 0; i < 6; i++) {
      var sp = new T.Sprite(new T.SpriteMaterial({ map: stex, transparent: true, depthWrite: false, opacity: 0 })); var a = i * 1.9 + 0.4, rr = 0.35 + (i % 3) * 0.28;
      sp.position.set(Math.cos(a) * rr * 1.2, 0.34, Math.sin(a) * rr); sp.scale.setScalar(0.16); sp.userData.ph = i * 0.37; g.add(sp); sparks.push(sp);
    }
    fr.add(g);
    D = bd.fdress = { g: g, root: fr, t: 0, drops: drops, rings: rings, sparks: sparks, tint: { m: wm, day: [1, 1, 1], night: [0.42, 0.52, 0.74] } };
    bd.fwater.push(D.tint);
  }
  function fountainAnim(dt) {
    var D = bd.fdress; if (!D) return;
    var still = reduced(); D.t += still ? 0 : dt; var t = D.t, top = [0.09, 0.99, 0.03];
    D.drops.forEach(function (d) {                               // 断柱顶上咕嘟冒出来，抛一小段落回水里
      var p = (t * 0.55 + d.userData.ph) % 1, an = d.userData.an + Math.floor(t * 0.55 + d.userData.ph) * 1.3, rr = 0.42 * p;
      d.position.set(top[0] + Math.cos(an) * rr, top[1] + 0.32 * p - 1.0 * p * p, top[2] + Math.sin(an) * rr * 0.86);
      d.visible = d.position.y > 0.33;
    });
    D.rings.forEach(function (r) { var p = (t * 0.32 + r.userData.ph) % 1, s = 0.12 + p * 0.55; r.scale.set(s, s * 0.86, 1); r.material.opacity = 0.42 * (1 - p); });
    D.sparks.forEach(function (sp) { var v = Math.sin(t * 2.1 + sp.userData.ph * 6.28); sp.material.opacity = still ? 0.35 : Math.max(0, v) * 0.85 * (S && S.day != null ? 0.4 + 0.6 * S.day : 1); });
  }
  function fountainTint() {
    var k = S ? (S.day == null ? 1 : S.day) : 1;
    (bd.fwater || []).forEach(function (w) { w.m.color.setRGB(w.night[0] + (w.day[0] - w.night[0]) * k, w.night[1] + (w.day[1] - w.night[1]) * k, w.night[2] + (w.day[2] - w.night[2]) * k); });
  }
  function buildInfo(id) {
    var Y = yardApi(), d = H.data(), def = bd.defs[id]; if (!Y || !d || !def) return null;
    var yb = d.yardBuild || {}, lv = (yb.levels && yb.levels[id]) || 0, job = (yb.jobs && yb.jobs[id]) || null, left = 0, total = 0;
    if (job) { try { left = Y.left(d, id); total = Y.time(id, job.fromLevel); } catch (e) {} }
    var max = def.maxLevel || 8, looks = def.looks || [];
    return { id: id, def: def, lv: lv, job: !!job, left: left, total: total, max: max, look: lv ? looks[lv - 1] || '' : '', next: lv < max ? looks[lv] || '' : '',
      fixed: def.buildable === false, canPlay: !job && lv >= (def.interactionLevel || 99) };
  }
  function slotInfo() { var d = H.data(), yb = (d && d.yardBuild) || {}; return { used: Object.keys(yb.jobs || {}).length, total: yb.secondSlot ? 2 : 1, second: !!yb.secondSlot }; }
  // 每秒一次：有没有完工的（完工的升一级、存档、庆祝一下），建筑要不要重做，各处的倒计时
  function syncBuilds(force) {
    var Y = yardApi(), d = H.data(); if (!bd.mgr || !Y || !d) return;
    var done = []; try { done = Y.tick(d) || []; } catch (e) {}
    if (done.length) {
      try { H.commit(); } catch (e) {}
      toast(done.map(function (id) { return bd.defs[id] ? bd.defs[id].name : id; }).join('、') + '建好啦');
      done.forEach(function (id) { var p = plotOf(id); if (p) for (var k = 0; k < 8; k++) puff(p.at[0] + rand(-0.9, 0.9), rand(0.3, 1.6), p.at[1] + rand(-0.5, 0.8), rand(-0.3, 0.3), rand(0.5, 1.0), rand(-0.1, 0.1), rand(0.35, 0.55), rand(0.9, 1.4), 1.4); });
      playUnlock();
    }
    var changed = false; try { changed = bd.mgr.sync(d); } catch (e) { try { console.warn('[town] build sync', e); } catch (x) {} }
    if (changed || force || done.length) { placeBuilds(); if (bd.open) renderBuild(); refreshCard(); }
    else if (bd.open) tickBuildSheet();
    done.forEach(function (id) { bd.done[id] = Date.now(); });
    PS.forEach(chipFill);
  }
  // 0.10.166：建筑头顶的小木牌只在有事时出现——施工中（只显示倒计时）、刚建好（“××建好啦”，轻轻呼吸，看过或 40 秒后消失）；
  // 选中时显示名字和等级小印章。空地不挂牌子（地上有小木牌和麻绳就够了）。
  function chipFill(sp) {
    var c = bd.chips[sp.id], b = buildInfo(sp.plot.id); if (!c || !b) return;
    var id = sp.plot.id, cur = !!c._cur;
    if (bd.done[id] && (cur || Date.now() - bd.done[id] > 40000)) delete bd.done[id];
    var kind = b.job ? 'job' : bd.done[id] ? 'done' : '';
    var html = cur ? b.def.name + (b.job ? ' · ' + fmtClock(b.left) : b.fixed ? '' : '<em>' + (b.lv ? b.lv + ' 级' : b.def.ruin ? '废墟' : '空地') + '</em>')
      : kind === 'job' ? fmtClock(b.left) : kind === 'done' ? b.def.name + '建好啦' : '';
    if (c._text !== html) { c._text = html; c.firstChild.innerHTML = html; }
    if (c._kind !== kind) { c._kind = kind; c.classList.toggle('job', kind === 'job'); c.classList.toggle('done', kind === 'done'); }
  }
  function updateBuilds(dt) {
    if (!bd.mgr) return;
    try { bd.mgr.tick(dt, reduced()); } catch (e) {}
    try { fountainAnim(dt); } catch (e) {}
    var nowT = Date.now(); if (nowT - bd.at >= 1000) { bd.at = nowT; syncBuilds(false); }      // 按真实时间每秒一次（倒计时要准，不能跟着帧率慢下来）
  }
  // 卡片上的文字：玩家的建筑是活的（等级、施工中），每次现算
  function metaOf(sp) {
    if (!sp.plot) return META[sp.id];
    var b = buildInfo(sp.plot.id); if (!b) return null;
    var m = { name: b.def.name, icon: ICON_BUILD, tag: b.lv && !b.fixed ? b.lv + ' 级' : '' };
    if (b.fixed) { m.desc = '小奶娃学徒住在这里，帮忙照看小院'; m.go = '打招呼'; }
    else if (b.job) { m.desc = '正在施工，还要 ' + fmtLeft(b.left); m.go = '看进度'; }
    else if (!b.lv) { m.desc = (b.def.ruin ? '一处废墟，修好就是“' : '一块空地，可以建“') + b.next + '”'; m.go = b.def.ruin ? '修复' : '建造'; }
    else if (b.lv >= b.max) { m.desc = '“' + b.look + '” · 已经满级'; m.go = '看看'; }
    else { m.desc = '现在是“' + b.look + '”，可以升级成“' + b.next + '”'; m.go = '升级'; }
    return m;
  }
  function refreshCard() { var id = el.card && !el.card.hidden ? el.card.dataset.spot : '', sp = id && spot(id); if (sp && sp.plot) fillCard(sp); }
  // 建设卡片：列表（底部地点栏的“建设”）或某一座建筑的详情（花费、用时、开工、倒计时）
  function resChip(r) {
    return '<span class="town-cost' + (r.missing > 0 ? ' short' : '') + '"><i style="background:' + (RES[r.key] || '#b8c2ac') + '"></i>' + r.name + '<b>' + r.need + '</b><small>有 ' + r.have + '</small></span>';
  }
  function renderBuild() {
    var sheet = el.bsheet, Y = yardApi(), d = H.data(); if (!sheet || !Y || !d || !bd.open) return;
    var id = bd.open === 'list' ? '' : bd.open, html = '', title = '小院建设', sl = slotInfo();
    if (id) {
      var b = buildInfo(id); if (!b) return;
      title = b.def.name;
      html += '<div class="town-bhead"><i class="town-bdot" style="background:' + (b.def.color || '#b8c2ac') + '">' + sticker(ICON_BUILD) + '</i><div><b>' + (b.lv ? b.lv + ' 级 · ' + b.look : b.def.ruin ? '废墟' : '空地') + '</b><small>' +
        (b.lv >= b.max ? '已经是最高级' : '下一级：' + (b.lv + 1) + ' 级 · ' + b.next) + '</small></div></div>';
      if (b.job) {
        html += '<div class="town-bjob"><div><b>施工中</b><span class="town-btime">' + fmtClock(b.left) + '</span></div><div class="town-bbar"><i style="width:' + (b.total ? Math.round(100 * (1 - b.left / b.total)) : 0) + '%"></i></div></div>';
      } else if (b.lv < b.max) {
        var rows = []; try { rows = Y.cost(d, id, b.lv) || []; } catch (e) {}
        var full = sl.used >= sl.total, miss = full ? [] : rows.filter(function (r) { return r.missing > 0; }), span = 0;   // 施工位占着时先说施工位，免得补齐了还开不了工 try { span = Y.time(id, b.lv); } catch (e) {}
        html += '<div class="town-costs">' + rows.map(resChip).join('') + '<span class="town-cost time"><i></i>用时<b>' + fmtSpan(span) + '</b></span></div>';
        html += '<button type="button" class="town-start town-clay' + (miss.length ? ' town-start-need' : '') + '" data-id="' + id + '"' + (miss.length ? ' data-need="1"' : full ? ' data-short="1"' : '') + '>' +
          (miss.length ? '<span>还缺 ' + (miss.length > 2 ? miss.length + ' 样材料' : miss.map(function (r) { return r.missing + ' ' + r.name; }).join('、')) + '</span><em>去补齐</em>' : full ? '施工位正在用' : (b.lv ? '开工升级' : b.def.ruin ? '开工修复' : '开工建造')) + '</button>';
        if (full && !sl.second) html += '<button type="button" class="town-slot">开第二个施工位 · 500 星砂</button>';
      }
      if (b.canPlay) html += '<button type="button" class="town-play" data-id="' + id + '">' + (b.def.interaction || '看看它') + '</button>';
    } else {
      PS.forEach(function (sp) {
        var b = buildInfo(sp.plot.id); if (!b || b.fixed) return;
        var sub = b.job ? '施工中 · 还要 ' + fmtLeft(b.left) : !b.lv ? (b.def.ruin ? '废墟 · 可以修复' : '空地 · 可以建造') : b.lv + ' 级 · ' + b.look + (b.lv >= b.max ? ' · 满级' : '');
        html += '<button type="button" class="town-brow' + (b.job ? ' job' : '') + '" data-id="' + b.id + '"><i class="town-bdot" style="background:' + (b.def.color || '#b8c2ac') + '">' + sticker(ICON_BUILD) + '</i><span><b>' + b.def.name + '</b><small>' + sub + '</small></span><em>' +
          (b.job ? '进度' : !b.lv ? (b.def.ruin ? '修复' : '建造') : b.lv >= b.max ? '看看' : '升级') + '</em></button>';
      });
      html += '<p class="town-note">施工位 ' + sl.used + ' / ' + sl.total + '。' + (sl.second ? '两处可以同时施工。' : '同一时间只能建一处；花 500 星砂可以永久多开一个。') + '</p>';
      if (!sl.second) html += '<button type="button" class="town-slot">开第二个施工位 · 500 星砂</button>';
    }
    sheet.querySelector('.town-btitle').textContent = title;
    sheet.querySelector('.town-bback').hidden = !id;
    sheet.querySelector('.town-wallet').innerHTML = '<span><i style="background:' + RES.cookies + '"></i>' + (d.cookies || 0) + '</span><span><i class="gem"></i>' + (d.starSand || 0) + '</span>';
    sheet.querySelector('.town-bbody').innerHTML = html;
  }
  function tickBuildSheet() {      // 只更新倒计时的数字和进度条，不重画整张卡片
    var sheet = el.bsheet; if (!sheet || sheet.hidden || !bd.open || bd.open === 'list') { if (bd.open === 'list') renderBuild(); return; }
    var b = buildInfo(bd.open), t = sheet.querySelector('.town-btime'), bar = sheet.querySelector('.town-bbar i');
    if (b && b.job && t) { t.textContent = fmtClock(b.left); if (bar && b.total) bar.style.width = Math.round(100 * (1 - b.left / b.total)) + '%'; }
  }
  function openBuild(id) {
    if (!el.bsheet || !bd.mgr) return;
    hideCard(); closeYard(false);
    bd.open = id || 'list'; renderBuild();
    if (el.bsheet.hidden) { el.bsheet.hidden = false; el.bsheet.classList.remove('in'); void el.bsheet.offsetWidth; el.bsheet.classList.add('in'); }
    el.layer.classList.add('town-carded');
  }
  function closeBuild(back) {
    if (!el.bsheet || el.bsheet.hidden) return;
    el.bsheet.hidden = true; bd.open = ''; el.layer.classList.remove('town-carded');
    if (back && sel && sel.plot) showCard(sel);
  }
  function sheetOpen() { return el.sheet && !el.sheet.hidden ? el.sheet : el.bsheet && !el.bsheet.hidden ? el.bsheet : null; }
  function startBuild(id) {
    var Y = yardApi(), d = H.data(); if (!Y || !d) return;
    var b0 = buildInfo(id), res = null; try { res = Y.start(d, id); } catch (e) {}
    if (res && res.ok) {
      var saved = false; try { saved = H.commit(); } catch (e) {}
      playUnlock();
      toast('已开工，' + fmtSpan(res.readyAt - Date.now()) + '后完工' + (saved ? '' : '（这次没能存上，请稍后再看）'));
    } else toast((res && res.reason) || '现在没法开工，等一下再试');
    syncBuilds(true);
    if (b0 && bd.open) renderBuild();
  }
  function openSlot() {
    var Y = yardApi(), d = H.data(); if (!Y || !d) return;
    var res = null; try { res = Y.slot(d); } catch (e) {}
    if (res && res.ok) { try { H.commit(); } catch (e) {} playUnlock(); toast('第二个施工位开好了，可以两处一起建'); }
    else toast((res && res.reason) || '现在开不了');
    renderBuild();
  }
  // ------------------------------------------------------------ 0.10.168 材料不够：补给卡
  // 一张卡说清楚差什么、去哪儿拿；只差一点点时看一段广告直接补齐并开工；能买的一下就拉起支付，买完自动开工。
  var need = null, needBusy = false;
  var GET = {
    cookies: { how: '点心快线、跳一跳都能赚', go: [['station', '去点心快线'], ['pond', '去跳一跳']] },
    starSand: { how: '点心快线跑旅程、做心愿小任务会给', go: [['station', '去点心快线'], ['board', '看心愿任务']] },
    crystals: { how: '藏宝山洞里开宝箱、打点心怪会掉', go: [['cave', '去藏宝山洞']] },
    material: { how: '藏宝山洞里开宝箱，撤离时带回来', go: [['cave', '去藏宝山洞']] }
  };
  function kindOf(key) { return key === 'cookies' || key === 'starSand' || key === 'crystals' ? key : 'material'; }
  function shopInfo() { try { return window.NaiwaShop && NaiwaShop.info ? NaiwaShop.info() : null; } catch (e) { return null; } }
  function priceNum(p) { var m = /([\d.]+)/.exec(p || ''); return m ? +m[1] : 1e9; }
  function needForBuild(id) {
    var b = buildInfo(id); if (!b) return;
    openNeed({ what: (b.lv ? '升级' : b.def.ruin ? '修复' : '建造') + '「' + b.def.name + '」', act: '开工',
      rows: function () { var Y = yardApi(), d = H.data(), bb = buildInfo(id), r = []; try { r = (Y.cost(d, id, bb.lv) || []).filter(function (x) { return x.missing > 0; }); } catch (e) {} return bb && !bb.job ? r : []; },
      done: function () { startBuild(id); } });
  }
  function needForHouse(i) {
    openNeed({ what: (yardState() && yardState().lv[i] ? '升级' : '建') + HOUSE_NAMES[i], act: '建好',
      rows: function () { var y = yardState(), cost = y ? yardCost(i, y.lv[i] || 0) : 0, sand = starSand(); return sand < cost ? [{ key: 'starSand', name: '星砂', have: sand, need: cost, missing: cost - sand }] : []; },
      done: function () { buildHouse(i); } });
  }
  // 怎么补：全部都只差一点点 → 看广告补齐；只差饼干 / 星砂 → 找一件最便宜、一次就够的商品；都不行就只给获取途径
  function needPlan(rows) {
    var I = shopInfo(), plan = { ad: null, buy: null, buys: [] }; if (!I || I.provider === 'none' || !rows.length) return plan;
    var cap = I.small || {}, d = H.data() || {};
    var small = rows.every(function (r) {
      var k = kindOf(r.key), lim = k === 'material' ? cap.material : cap[k];
      if (k === 'crystals' && !d.arsenal) return false;
      return lim > 0 && r.missing <= lim;
    });
    if (small && (I.noAds || I.topupLeft > 0)) plan.ad = { left: I.noAds ? -1 : I.topupLeft };
    if (!window.__NAIWA_WEB_EDITION__ && I.iap && rows.every(function (r) { return r.key === 'cookies' || r.key === 'starSand'; })) {
      var miss = { cookies: 0, starSand: 0 }; rows.forEach(function (r) { miss[r.key] = r.missing; });
      var ok = I.products.filter(function (p) { return (p.kind === 'consumable' || (p.kind === 'once' && !p.owned)) && (p.cookies > 0 || p.stars > 0); });
      var one = ok.filter(function (p) { return p.cookies >= miss.cookies && p.stars >= miss.starSand; }).sort(function (a, b) { return priceNum(a.price) - priceNum(b.price); })[0];
      if (one) plan.buy = one;
      else ['cookies', 'starSand'].forEach(function (k) {
        if (!miss[k]) return;
        var f = k === 'cookies' ? 'cookies' : 'stars', c = ok.filter(function (p) { return p[f] > 0; }).sort(function (a, b) { return priceNum(a.price) - priceNum(b.price); });
        var fit = c.filter(function (p) { return p[f] >= miss[k]; })[0] || c[c.length - 1]; if (fit && plan.buys.indexOf(fit) < 0) plan.buys.push(fit);
      });
    }
    return plan;
  }
  function gotLine(p) { return [p.cookies ? '饼干 +' + p.cookies : '', p.stars ? '星砂 +' + p.stars : ''].filter(Boolean).join(' · '); }
  function openNeed(ctx) {
    if (!el.need) return;
    need = ctx; renderNeed();
    if (!need) return;
    el.need.hidden = false; el.needBg.hidden = false; el.need.classList.remove('in'); void el.need.offsetWidth; el.need.classList.add('in');
  }
  function closeNeed() { need = null; if (el.need) { el.need.hidden = true; el.needBg.hidden = true; } }
  function renderNeed() {
    if (!need || !el.need) return;
    var rows = need.rows();
    if (!rows.length) { var fn = need.done; closeNeed(); if (fn) fn(); return; }
    var plan = needPlan(rows), html = '', gos = [], seen = {};
    var small = !!plan.ad;
    html += '<header><b>' + (small ? '就差一点点' : '材料还不够') + '</b><button type="button" class="town-x" aria-label="关闭">' + svg('<path d="M7 7l10 10M17 7 7 17"/>') + '</button></header>';
    html += '<p class="town-need-sub">' + need.what + '还需要：</p><div class="town-need-rows">';
    rows.forEach(function (r) {
      var g = GET[kindOf(r.key)];
      g.go.forEach(function (q) { if (!seen[q[0]]) { seen[q[0]] = 1; gos.push(q); } });
      var ico = r.key === 'cookies' ? 'i-cookie' : r.key === 'starSand' ? 'i-gem' : '';   // 饼干、星砂用顶栏同一套图标；糖晶和材料仍是色点（和建设清单一致）
      html += '<div class="town-need-row">' + (ico ? '<i class="img" style="background:url(./assets/ui/hand/' + ico + '.webp) center/contain no-repeat"></i>' : '<i style="background:' + (RES[r.key] || '#b8c2ac') + '"></i>') + '<span><b>' + r.name + '</b><small>' + g.how + '</small></span><em>差 ' + r.missing + '<small>有 ' + r.have + ' / 要 ' + r.need + '</small></em></div>';
    });
    html += '</div><div class="town-need-acts">';
    var webMode = !!window.__NAIWA_WEB_EDITION__;
    if (plan.ad) html += '<button type="button" class="town-clay town-need-main" data-need="ad"><b>' + (plan.ad.left < 0 ? '免广告卡 · 直接补齐并' + need.act : webMode ? '看广告补齐（233乐园开放）' : '看个小广告 · 补齐并' + need.act) + '</b><small>' + (plan.ad.left < 0 ? '不用看广告' : webMode ? '在 233 乐园搜索「233奶蛙小窝」' : '今天还能补 ' + plan.ad.left + ' 次') + '</small></button>';
    if (plan.buy) html += '<button type="button" class="' + (plan.ad ? 'town-need-buy' : 'town-clay town-need-main honey') + '" data-need="buy" data-id="' + plan.buy.id + '"><b>' + (webMode ? ('直购补齐（233开放） · ' + plan.buy.price) : ((plan.ad ? '直接买' : '补齐并' + need.act) + ' · ' + plan.buy.price)) + '</b><small>' + plan.buy.title + '：' + gotLine(plan.buy) + '</small></button>';
    plan.buys.forEach(function (p) { html += '<button type="button" class="town-need-buy" data-need="buy" data-id="' + p.id + '"><b>' + (webMode ? ('233开放 · ' + p.title + ' ' + p.price) : ('买' + p.title + ' · ' + p.price)) + '</b><small>' + gotLine(p) + '</small></button>'; });
    if (!plan.ad && !plan.buy && !plan.buys.length && gos.length) { var g0 = gos.shift(); html += '<button type="button" class="town-clay town-need-main" data-need="go" data-spot="' + g0[0] + '"><b>' + g0[1] + '</b><small>玩一局就能攒一些</small></button>'; }
    html += '</div>';
    if (gos.length) html += '<div class="town-need-go"><span>自己攒：</span>' + gos.map(function (q) { return '<button type="button" data-need="go" data-spot="' + q[0] + '">' + q[1] + '</button>'; }).join('') + '</div>';
    if (needBusy) html = html.replace(/<button type="button" class="(town-clay town-need-main[^"]*|town-need-buy)"/g, '<button type="button" disabled class="$1"');
    el.need.innerHTML = html;
  }
  // 广告看完：把差的都补上（饼干、星砂、糖晶、材料），先存档，存不上就全部退回
  function grantRows(rows) {
    var d = H.data(); if (!d) return false;
    var snap = JSON.stringify({ c: d.cookies, s: d.starSand, k: d.arsenal ? d.arsenal.crystals : null, m: d.materials || null });
    function num(v) { return Number.isSafeInteger(v) && v >= 0 ? v : 0; }
    rows.forEach(function (r) {
      if (r.key === 'cookies') d.cookies = num(d.cookies) + r.missing;
      else if (r.key === 'starSand') d.starSand = num(d.starSand) + r.missing;
      else if (r.key === 'crystals') { if (d.arsenal) d.arsenal.crystals = num(d.arsenal.crystals) + r.missing; }
      else { d.materials = d.materials || {}; d.materials[r.key] = num(d.materials[r.key]) + r.missing; }
    });
    var ok = false; try { ok = H.commit(); } catch (e) {}
    if (!ok) {
      var o = JSON.parse(snap); d.cookies = o.c; d.starSand = o.s; if (d.arsenal && o.k != null) d.arsenal.crystals = o.k; if (o.m) d.materials = o.m;
      try { H.commit(); } catch (e) {}
    }
    try { if (H.hud) H.hud(); } catch (e) {}
    return ok;
  }
  function needClick(e) {
    var b = e.target.closest('button'); if (!b || !need) return;
    if (b.classList.contains('town-x')) return closeNeed();
    var k = b.dataset.need; if (!k || needBusy) return;
    if (k === 'go') { var sp = b.dataset.spot; closeNeed(); closeBuild(false); closeYard(false); act(sp); return; }
    var cur = need; needBusy = true; renderNeed();
    var p = k === 'ad' ? window.NaiwaShop.topup() : window.NaiwaShop.buy(b.dataset.id);
    Promise.resolve(p).then(function (r) {
      needBusy = false;
      if (need !== cur) return;
      if (r && r.ok && k === 'ad') {
        if (!grantRows(cur.rows())) { toast('这次没存上，奖励没有发放，再试一次'); renderNeed(); return; }
        playUnlock();
      }
      renderNeed();                                  // 补够了就自动关卡片并开工；还差就留着，显示还差多少
      if (bd.open) renderBuild(); if (el.sheet && !el.sheet.hidden) renderYard();
    }, function () { needBusy = false; renderNeed(); });
  }
  function playBuild(id) {
    var ok = false; try { ok = bd.mgr.interact(id); } catch (e) {}
    if (ok) closeBuild(true);
  }


  // ------------------------------------------------------------ 昼夜：和小窝窗外同一套时间。白天下午四点的暖金斜阳，影子里偏冷；夜里月光偏蓝，窗户、路灯暖橘色
  function sm(a, b, x) { return ease((x - a) / (b - a)); }
  var SUN = null, MOON = null, C1 = null, C2 = null;
  function mixRGB(out, a, b, k) { return out.setRGB(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); }
  function env() {
    var forced = /[?&]roomtime=([\d.]+)/.exec(location.search), d = new Date();
    var h = forced ? +forced[1] : d.getHours() + d.getMinutes() / 60;
    var day = sm(5.6, 7.4, h) * (1 - sm(17.4, 19.4, h));
    var twi = Math.max(sm(4.9, 6.2, h) * (1 - sm(6.2, 7.8, h)), sm(16.6, 18.2, h) * (1 - sm(18.2, 19.9, h)));
    if (!SUN) { SUN = new T.Vector3().fromArray(L.sun).normalize(); MOON = new T.Vector3().fromArray(L.moon).normalize(); C1 = new T.Color(); C2 = new T.Color(); }
    S.dir.copy(MOON).lerp(SUN, day).normalize();
    mixRGB(S.sun.color, [0.5, 0.62, 1.0], [1.0, 0.8, 0.56], day);
    if (twi > 0) S.sun.color.lerp(C1.setRGB(1.0, 0.62, 0.45), twi * 0.6);
    S.sun.intensity = 0.75 + 2.6 * day;
    mixRGB(S.hemi.color, [0.24, 0.34, 0.84], [0.84, 0.88, 0.96], day);
    mixRGB(S.hemi.groundColor, [0.1, 0.12, 0.28], [0.66, 0.54, 0.34], day);
    S.hemi.intensity = 0.95 + 0.7 * day;
    mixRGB(S.bg, [0.08, 0.12, 0.24], [0.52, 0.72, 0.4], day);
    var glow = Math.min(1, (1 - day) + twi * 0.4);
    WD.U.day.value = day; WD.U.glow.value = glow * 1.6;
    C2.copy(S.sun.color).multiplyScalar(S.sun.intensity / Math.PI * 0.75);
    WD.U.sunCol.value.set(C2.r, C2.g, C2.b);
    WD.setSun(S.dir);
    for (var i = 0; i < S.lamps.length; i++) S.lamps[i].intensity = glow * 7;
    S.waterTint = S.waterTint || new T.Vector3(1, 1, 1);
    S.waterTint.set(0.42 + 0.58 * day, 0.5 + 0.5 * day, 0.78 + 0.22 * day);
    S.day = day; S.night = 1 - day; S.twi = twi;
    fountainTint();
    var nt = S.night > 0.55;                                  // 界面跟着换：夜里是暖烛光羊皮纸
    if (el.layer && nt !== el.night) { el.night = nt; el.layer.classList.toggle('town-night', nt); }
  }

  // ------------------------------------------------------------ 镜头：长焦、从东南斜上方看；平时看着选中的地方（没选就是家门口一带），手指拖动时跟手
  var V = null;
  function project(x, y, z) {
    if (!V) V = new T.Vector3();
    V.set(x, y, z).project(S.cam);
    return [(V.x * 0.5 + 0.5), (-V.y * 0.5 + 0.5), V.z];
  }
  function setCamTarget(x, z) { var b = L.cam.bounds; cam.tx = clamp(x, b.x0, b.x1); cam.tz = clamp(z, b.z0, b.z1); }
  function focusOn(s) { var f = s.focus || s.face || s.stand; if (f) setCamTarget(f[0], f[1]); }
  function snapCam() { cam.fx = cam.tx; cam.fz = cam.tz; cam.vx = cam.vz = 0; }
  function stepCam(dt) {
    var om = drag ? 14 : 2.6;                          // 平时慢慢地、软软地移过去
    cam.vx += (om * om * (cam.tx - cam.fx) - 2 * om * cam.vx) * dt; cam.fx += cam.vx * dt;
    cam.vz += (om * om * (cam.tz - cam.fz) - 2 * om * cam.vz) * dt; cam.fz += cam.vz * dt;
  }
  var CAMV = null;
  function placeCam(k) {
    // k=1：正常的镜头；k=0：贴近家门口（出门、回家的那一小段）
    var c = L.cam, e = ease(k), pitch = c.pitch * Math.PI / 180, yaw = c.yaw, dist = c.near + (c.dist - c.near) * e;
    var drift = reduced() ? 0 : 1, fx = cam.fx + 0.06 * Math.sin(clock * 0.21) * drift, fz = cam.fz + 0.05 * Math.sin(clock * 0.17 + 1) * drift;
    if (e < 1) { var hs = spot('home'), hx = hs.door[0] + 0.8, hz = hs.door[1] - 0.4; fx = hx + (fx - hx) * e; fz = hz + (fz - hz) * e; }
    var fy = c.look_y + groundY(fx, fz) * 0.6;
    S.cam.position.set(fx + Math.sin(yaw) * Math.cos(pitch) * dist, fy + Math.sin(pitch) * dist, fz + Math.cos(yaw) * Math.cos(pitch) * dist);
    S.cam.lookAt(fx, fy, fz);
    S.cam.updateMatrixWorld(true);
    // 影子的范围跟着镜头看的地方走
    if (!CAMV) CAMV = new T.Vector3();
    CAMV.set(fx, 0, fz - 1.5);
    S.sun.target.position.copy(CAMV); S.sun.position.copy(CAMV).addScaledVector(S.dir, 45);
    S.sun.target.updateMatrixWorld();
  }
  function groundAt(clientX, clientY, r) {
    if (!V) V = new T.Vector3();
    V.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height * 2 - 1), 0.5).unproject(S.cam);
    var o = S.cam.position, dy = V.y - o.y; if (Math.abs(dy) < 1e-5) return null;
    var k = -o.y / dy; if (k < 0) return null;
    return [o.x + (V.x - o.x) * k, o.z + (V.z - o.z) * k];
  }
  // 手指拖动：屏幕上横着拖是沿镜头的左右挪，竖着拖是沿地面往前后挪
  function panBy(d, dx, dy) {
    var c = L.cam, r = el.canvas.getBoundingClientRect(), per = 2 * c.dist * Math.tan(c.fov * Math.PI / 360) / Math.max(1, r.height), sp = Math.sin(c.pitch * Math.PI / 180);
    var rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw), fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw);
    setCamTarget(d.fx - dx * per * rx + dy * per / sp * fx, d.fz - dx * per * rz + dy * per / sp * fz);
  }

  // ------------------------------------------------------------ 奶蛙自己过日子
  function anchorById(id) { var a = L.anchors || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function pickAnchor() {
    var list = (L.anchors || []).filter(function (a) { return a !== st.anchor && st.last.indexOf(a.id) < 0; }), sum = 0, i;
    if (!list.length) list = L.anchors || [];
    for (i = 0; i < list.length; i++) sum += list[i].w || 1;
    var r = Math.random() * sum;
    for (i = 0; i < list.length; i++) { r -= list[i].w || 1; if (r <= 0) return list[i]; }
    return list[0];
  }
  function walkTo(x, z, fast) {
    var len = routeTo(x, z);
    st.mode = 'walk'; st.fast = !!fast; st.sitTo = 0; st.napTo = 0; st.look = null;
    st.speed = fast ? clamp(len / 1.6, 3.2, 8) : 1.15;          // 演出时一路小跑（最远的也就一秒多），平时慢悠悠地走
    st.clipUntil = 0;
    var rs = fast ? clamp(st.speed / 3.4, 1.1, 1.8) : 0.62;
    if (st.sit > 0.08) { st.base = 'Run'; st.baseSpeed = rs; } else setBase('Run', rs);   // 坐着时先站起来，frog() 里再迈腿
  }
  function goAnchor(a) {
    st.anchor = a; st.perform = null;
    st.last.push(a.id); if (st.last.length > 3) st.last.shift();
    walkTo(a.at[0], a.at[1], false);
  }
  function arrive() {
    st.mode = 'stay'; st.path = []; st.wait = false;
    var pf = st.perform;
    if (pf) {                                          // 演出：转过去，高兴地蹦一下，然后进玩法
      st.perform = null;
      if (pf.face) st.yawTo = Math.atan2(pf.face[0] - st.x, pf.face[1] - st.z);
      setBase('Idle'); play('Happy', { once: true, speed: 1.4 });
      st.until = clock + 1.6; st.micro = clock + 9;
      setTimeout(function () { try { pf.then && pf.then(); } catch (e) {} }, 520);
      return;
    }
    var a = st.anchor; if (!a) { st.until = clock + rand(3, 6); setBase('Idle'); return; }
    st.yawTo = Math.atan2(a.face[0] - st.x, a.face[1] - st.z);
    st.until = clock + rand(a.dur[0], a.dur[1]); st.micro = clock + rand(1.5, 3.5);
    st.seat = a.seat || 0;
    if (a.kind === 'sit' || a.kind === 'eat' || a.kind === 'nap') st.sitTo = 1;
    if (a.kind === 'nap') st.napTo = 1;
    if (a.kind === 'eat') setBase('Eat', 0.8);
    else if (a.kind === 'tend') setBase('Wash', 0.75);
    else if (a.kind === 'nap') setBase('Idle', 0.5);
    else setBase('Idle');
    if (a.kind === 'pets') greetYard();
    if (a.kind === 'play') play('Spin', { once: true, speed: 0.9 });
  }
  // 待着的时候隔几秒做一个小动作
  function micro() {
    var a = st.anchor, k = a ? a.kind : 'watch', r = Math.random();
    st.micro = clock + rand(3, 6.5);
    if (k === 'nap') { st.look = null; return; }
    if (k === 'eat') { if (r < 0.35) { setBase('Idle'); st.micro = clock + 2.2; } else setBase('Eat', 0.8); lookAround(); return; }
    if (k === 'play') { if (r < 0.4) play('Spin', { once: true, speed: 0.9 }); else if (r < 0.7) play('Happy', { once: true }); else lookAround(); return; }
    if (k === 'pets') { var e = nearestPet(); if (e) st.look = [e.x, 0.3, e.z]; if (r < 0.35) play('Laugh', { once: true, speed: 1.1 }); return; }
    if (a && a.look === 'ducks' && life.ducks.length) { var dk = life.ducks[0].m.position; st.look = [dk.x, dk.y, dk.z]; if (r < 0.2) play('Jump', { once: true }); return; }
    if (a && a.look === 'train' && life.train) { if (S.train.visible && life.train.v > 0.5) { st.look = [life.train.x, 0.8, L.rails.z]; if (r < 0.5) play('Happy', { once: true }); } else lookAround(); return; }
    lookAround();
  }
  function lookAround() {
    var r = Math.random();
    if (r < 0.3) st.look = null;                                                          // 看前面
    else if (r < 0.55) st.look = [S.cam.position.x, S.cam.position.y, S.cam.position.z]; // 看看镜头（看玩家）
    else { var a = st.yaw + rand(-1.2, 1.2); st.look = [st.x + Math.sin(a) * 3, rand(0.2, 2.2), st.z + Math.cos(a) * 3]; }
  }
  function nearestPet() { var best = null, bdd = 1e9; yard.ents.forEach(function (e) { var d = Math.hypot(e.x - st.x, e.z - st.z); if (d < bdd) { bdd = d; best = e; } }); return bdd < 4 ? best : null; }
  function frog(dt) {
    if (st.mode === 'walk') {
      if (st.sit > 0.08) { if (!st.clipUntil && S.char.cur !== 'Idle') play('Idle'); return false; }   // 先站起来再走（站起来时不迈腿）
      if (!st.clipUntil && S.char.cur !== st.base) play(st.base, { speed: st.baseSpeed });
      var rz = L.rails && L.rails.z, w0 = st.path[0];
      if (L.rails && w0 && Math.abs(st.z - rz) > 0.9 && Math.abs(st.z - rz) < 1.4 && (w0[1] - rz) * (st.z - rz) < 0 && trainSweeping()) {      // 道口：火车来了先等等
        st.wait = true; st.look = [life.train.x, 0.8, rz]; return false;
      }
      st.wait = false;
      var step = st.speed * dt;
      while (step > 0 && st.path.length) {
        var w = st.path[0], dx = w[0] - st.x, dz = w[1] - st.z, d = Math.hypot(dx, dz);
        if (d <= step) { st.x = w[0]; st.z = w[1]; step -= d; st.path.shift(); }
        else { st.x += dx / d * step; st.z += dz / d * step; st.yawTo = Math.atan2(dx, dz); step = 0; }
      }
      if (!st.path.length) arrive();
      return st.mode === 'walk';
    }
    if (st.perform) return false;
    if (clock > st.micro) micro();
    if (clock > st.until && !st.react) goAnchor(pickAnchor());
    return false;
  }
  // 点奶蛙：它看过来，开心一下（坐着就只是看过来、晃晃脑袋）
  function frogReact() {
    st.look = [S.cam.position.x, S.cam.position.y, S.cam.position.z];
    st.react = clock + 1.6; st.micro = clock + 2.5; st.until = Math.max(st.until, clock + 3);
    if (st.sit < 0.3 && st.mode !== 'walk') play(Math.random() < 0.5 ? 'Happy' : 'Laugh', { once: true, speed: 1.2 });
    heart(st.x, st.y + 1.45, st.z, 0.3);
    try { if (H.vibrate) H.vibrate(8); } catch (x) {}
  }
  function frogAt(cx, cy) {
    var r = el.canvas.getBoundingClientRect(), p = project(st.x, st.y + 0.75, st.z);
    return Math.hypot(r.left + p[0] * r.width - cx, r.top + p[1] * r.height - cy) < 42;
  }

  // ------------------------------------------------------------ 每帧
  var envAt = -1;
  // 调试用：记下骨头一帧里转得太猛的时刻（NaiwaTown.debug.jitter(true) 打开）
  var JIT = { on: false, prev: {}, max: 0, ev: [] };
  function jitter(dt) {
    var b = S.char.bones;
    for (var n in b) {
      var q = b[n].quaternion, p = JIT.prev[n];
      if (!p) { JIT.prev[n] = q.clone(); continue; }
      var a = 2 * Math.acos(Math.min(1, Math.abs(q.x * p.x + q.y * p.y + q.z * p.z + q.w * p.w)));
      if (a > JIT.max) JIT.max = a;
      if (a > 0.3 && JIT.ev.length < 60) JIT.ev.push([n, +a.toFixed(2), +dt.toFixed(3), S.char.cur, st.mode, st.anchor && st.anchor.id, +st.sit.toFixed(2)]);
      p.copy(q);
    }
  }
  function update(dt) {
    clock += dt;
    if (!V) V = new T.Vector3();
    var r = el.canvas.getBoundingClientRect(), asp = r.width / Math.max(1, r.height);
    if (Math.abs(S.cam.aspect - asp) > 1e-3) { S.cam.aspect = asp; S.cam.updateProjectionMatrix(); }
    if (clock - envAt > 0.5) { envAt = clock; env(); }
    var P = S.char, camK = 1;
    if (st.react && clock > st.react) st.react = 0;
    if (intro) {
      intro.t += dt;
      var hs = spot('home'), u = Math.min(1, intro.t / intro.dur), dx0 = hs.door[0], dz0 = hs.door[1];
      st.sit = st.sitTo = 0; st.nap = st.napTo = 0;
      if (intro.kind === 'out') {                    // 从家门里走出来，镜头拉远
        var w = ease(Math.min(1, intro.t / 1.1));
        st.x = dx0 + (hs.stand[0] - dx0) * w; st.z = dz0 + (hs.stand[1] - dz0) * w; st.yaw = st.yawTo = Math.atan2(hs.stand[0] - dx0, hs.stand[1] - dz0);
        setBase(w < 1 ? 'Run' : 'Idle', 0.62);
        camK = ease((intro.t - 0.3) / (intro.dur - 0.3));
      } else {                                       // 走进家门，镜头推近
        // 0.10.170：先在原地转向门口（走最短的那一边，约 0.25 秒），再走进去；以前一开始就把朝向直接设过去，看着是猛地一转
        // 还没完全对着门的话，先原地转过去再走（转得越多停得越久，最多 0.35 秒；已经对着门就直接走）
        if (intro.turnIn == null) { var d0 = Math.atan2(dx0 - hs.stand[0], dz0 - hs.stand[1]) - st.yaw; d0 = Math.atan2(Math.sin(d0), Math.cos(d0)); intro.turnIn = Math.min(0.35, Math.abs(d0) / Math.PI * 0.35); }
        var TURN_IN = intro.turnIn, wu = ease(Math.max(0, intro.t - TURN_IN) / Math.max(0.1, intro.dur - TURN_IN));
        st.x = hs.stand[0] + (dx0 - hs.stand[0]) * wu; st.z = hs.stand[1] + (dz0 - hs.stand[1]) * wu; st.yawTo = Math.atan2(dx0 - hs.stand[0], dz0 - hs.stand[1]);
        setBase('Run', 0.7);
        camK = 1 - ease(u);
      }
      if (u >= 1) { var done = intro.done; intro = null; if (done) done(); }
    } else frog(dt);
    // 一次性的动作做完了，回到平时的动作
    if (st.clipUntil && clock > st.clipUntil) { st.clipUntil = 0; play(st.mode === 'walk' && st.sit > 0.08 ? 'Idle' : st.base, { speed: st.baseSpeed || 1 }); }
    if (st.yawTo != null) {                            // 转身：走最短的那一边
      var diff = st.yawTo - st.yaw; while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
      st.yaw += diff * (1 - Math.exp(-dt * (st.mode === 'walk' || (intro && intro.kind === 'in') ? 10 : 4)));
    }
    // 坐下 / 站起、打盹、转头看东西：都慢慢地过去
    st.sit += clamp(st.sitTo - st.sit, -dt * 2.2, dt * 1.6);
    st.nap += clamp(st.napTo * (st.sit > 0.9 ? 1 : 0) - st.nap, -dt * 2, dt * 0.5);
    var hy = 0, hp = 0;
    if (st.look) {
      var lx = st.look[0] - st.x, lz = st.look[2] - st.z, la = Math.atan2(lx, lz) - st.yaw;
      while (la > Math.PI) la -= TAU; while (la < -Math.PI) la += TAU;
      hy = clamp(la, -0.9, 0.9); hp = clamp(-Math.atan2(st.look[1] - (st.y + 1.2), Math.hypot(lx, lz)) * 0.6, -0.35, 0.35);
    }
    st.hy += (hy - st.hy) * (1 - Math.exp(-dt * 3)); st.hp += (hp - st.hp) * (1 - Math.exp(-dt * 3));
    for (var ri = 0; ri < P.rest.length; ri++) P.rest[ri][0].quaternion.copy(P.rest[ri][1]);
    blendActs(dt);
    P.mixer.update(dt);
    applyPose();
    if (JIT.on) jitter(dt);
    var gy = groundY(st.x, st.z), sh = S.char.hip || 0.62;
    st.y = gy + st.sit * (st.seat - sh * SIT_DROP);      // 坐下：身体放低，屁股落在座位（台阶、长椅、野餐垫）上
    P.root.position.set(st.x, st.y, st.z); P.root.rotation.y = st.yaw;
    S.shadow.position.set(st.x, gy + 0.05, st.z); S.shadow.material.opacity = S.gl2 ? 0.32 : 0.6;
    if (!intro) stepCam(dt); else { cam.fx = cam.tx; cam.fz = cam.tz; }
    placeCam(camK);
    // 0.10.175：穿着典藏衣服时，衣服跟到小院的奶蛙身上（小院夜里满血发光）；没穿时只是把陪伴点光关掉
    if (S.compLight) S.compLight.intensity = 0;
    try { if (window.NaiwaCouture && NaiwaCouture.yardFrame) NaiwaCouture.yardFrame({ dt: dt, T: T, model: P.root, cam: S.cam, night: S.night, ground: gy, light: S.compLight, shadow: S.gl2, reduced: reduced() }); } catch (e) {}
    WD.update(dt, reduced());
    updateLife(dt);
    updateYard(dt);
    updateBuilds(dt);
    // 地点图标：建筑在画面里时才显示，钉在建筑头顶（不缩放、不贴边、不互相推）
    var uiTop = (sheetOpen() || (signsOpen() ? el.signs : !el.card.hidden ? el.card : el.dock)).getBoundingClientRect().top;
    var top = r.top + 104, bot = Math.min(r.top + r.height - 88, uiTop - 14), i;
    for (i = 0; i < L.spots.length; i++) {
      var s = L.spots[i], pin = pins[s.id]; if (!pin) continue;
      var p = project(s.bubble[0], s.bubble[1], s.bubble[2]);
      var px = r.left + p[0] * r.width, py = r.top + p[1] * r.height;
      var mg = pin._on ? 16 : 0;
      var cur = sel === s && !(el.bsheet && !el.bsheet.hidden);   // 建设列表开着时，地点栏只亮“建设”
      var ev = cur ? '' : pinEvent(s.id);                          // 0.10.166：平时不挂图标，只有选中或者真有事时才冒出来
      var on = !intro && (cur || !!ev) && p[2] < 1 && px > r.left + 30 - mg && px < r.right - 30 + mg && py > top - mg && py < bot + mg;
      if (on !== pin._on) { pin._on = on; pin.classList.toggle('show', on); }
      if (on) pin.style.transform = 'translate3d(' + (Math.round(px * 2) / 2) + 'px,' + (Math.round(py * 2) / 2) + 'px,0)';
      if (ev !== pin._ev) { pin._ev = ev; pin.classList.toggle('ev', !!ev); pin.lastChild.textContent = ev || META[s.id].name; }
      if (cur !== pin._cur) { pin._cur = cur; pin.classList.toggle('on', cur); if (dock[s.id]) dock[s.id].classList.toggle('on', cur); if (planks[s.id]) planks[s.id].classList.toggle('on', cur); }
    }
    var onS = signsOpen() || !!(sel && SIGN_IDS.indexOf(sel.id) >= 0 && !(el.bsheet && !el.bsheet.hidden));
    if (dock.sign && onS !== dock.sign._cur) { dock.sign._cur = onS; dock.sign.classList.toggle('on', onS); }
    var anyPlot = false;
    for (i = 0; i < PS.length; i++) {
      var sp = PS[i], chip = bd.chips[sp.id]; if (!chip) continue;
      var q = project(sp.bubble[0], sp.bubble[1], sp.bubble[2]), qx = r.left + q[0] * r.width, qy = r.top + q[1] * r.height, mq = chip._on ? 16 : 0;
      var curp = sel === sp;
      var show = !intro && (curp || !!chip._kind) && q[2] < 1 && qx > r.left + 44 - mq && qx < r.right - 44 + mq && qy > top - 30 - mq && qy < bot + mq;
      if (show !== chip._on) { chip._on = show; chip.classList.toggle('show', show); }
      if (show) chip.style.transform = 'translate3d(' + (Math.round(qx * 2) / 2) + 'px,' + (Math.round(qy * 2) / 2) + 'px,0)';
      if (curp !== chip._cur) { chip._cur = curp; chip.classList.toggle('on', curp); chipFill(sp); }
      if (curp) anyPlot = true;
    }
    if (dock.build) { var onB = anyPlot || !!(el.bsheet && !el.bsheet.hidden); if (onB !== dock.build._cur) { dock.build._cur = onB; dock.build.classList.toggle('on', onB); } }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!active || !S || !S.ready) return;
    var dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
    if (document.hidden) return;
    var se = renderer.shadowMap.enabled, sty = renderer.shadowMap.type;
    try {
      update(dt);
      if (window.NaiwaYardFarm) NaiwaYardFarm.frame(dt, S.night || 0);
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap != null ? T.PCFSoftShadowMap : sty;      // 影子只在画小院时打开
      inner.call(renderer, S.scene, S.cam);
    } catch (e) {       // 小院出了错：整个退回小窝，不把玩家卡在白屏或点不动的状态里
      try { console.warn('[town]', e); } catch (x) {}
      closeNow(); busy = false; loadState = 'failed';
      if (el.fade) el.fade.classList.remove('on');
      try { if (window.NaiwaRoom && NaiwaRoom.exitReset) NaiwaRoom.exitReset(); } catch (x) {}
      toast('小院出了点小问题，先回小窝');
    } finally { renderer.shadowMap.enabled = se; renderer.shadowMap.type = sty; }
  }

  // ------------------------------------------------------------ 界面：顶上的返回和标题、地点图标、底部卡片
  function buildUi() {
    if (el.layer) return;
    var layer = document.createElement('div');
    layer.className = 'town-layer'; layer.hidden = true;
    layer.innerHTML = '<div class="town-hit"></div><div class="town-vig"></div>' +
      '<header class="town-top"><button type="button" class="town-back" aria-label="回小窝">' + svg('<path d="M14.500 6.500 9 12l5.500 5.500"/>') + '</button><b>奶蛙小院</b><span class="town-tip">点设施看看 · 拖动逛逛小院</span></header>' +
      '<div class="town-pins"></div>' +
      '<section class="town-card" hidden><i class="town-card-ic"></i><div class="town-card-tx"><b></b><small></small></div><button type="button" class="town-go town-clay"></button></section>' +
      '<section class="town-sheet" hidden><header><b>宠物小院</b><span class="town-sand"><i></i><b>0</b></span><button type="button" class="town-x" aria-label="关闭">' + svg('<path d="M7 7l10 10M17 7 7 17"/>') + '</button></header>' +
      '<div class="town-houses"></div><button type="button" class="town-panel">打开宠物面板</button></section>' +
      '<section class="town-sheet town-bsheet" hidden><header><button type="button" class="town-bback" aria-label="回到全部建筑" hidden>' + svg('<path d="M14.500 6.500 9 12l5.500 5.500"/>') + '</button><b class="town-btitle">小院建设</b><span class="town-wallet"></span>' +
      '<button type="button" class="town-x" aria-label="关闭">' + svg('<path d="M7 7l10 10M17 7 7 17"/>') + '</button></header><div class="town-bbody"></div></section>' +
      '<div class="town-veil"></div><div class="town-signs" hidden aria-label="庭院指路牌"></div><nav class="town-dock" aria-label="小院地点"></nav>' +
      '<div class="town-needbg" hidden></div><section class="town-sheet town-need" hidden role="dialog" aria-label="材料不够"></section><div class="town-toast" hidden role="status"></div>';
    document.body.appendChild(layer);
    el.layer = layer; el.hit = layer.querySelector('.town-hit'); el.card = layer.querySelector('.town-card'); el.pins = layer.querySelector('.town-pins');
    el.sheet = layer.querySelector('.town-sheet'); el.bsheet = layer.querySelector('.town-bsheet'); el.dock = layer.querySelector('.town-dock'); el.signs = layer.querySelector('.town-signs');
    el.fade = document.createElement('div'); el.fade.className = 'town-fade'; document.body.appendChild(el.fade);
    el.need = layer.querySelector('.town-need'); el.needBg = layer.querySelector('.town-needbg'); el.toast = layer.querySelector('.town-toast');
    el.need.addEventListener('click', needClick); el.needBg.addEventListener('click', closeNeed);
    L.spots.forEach(function (s) {
      var m = META[s.id]; if (!m) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'town-pin'; b.dataset.spot = s.id; b.setAttribute('aria-label', m.name + '：' + m.desc);
      b.innerHTML = '<i>' + sticker(m.icon) + '</i><span>' + m.name + '</span>';
      el.pins.appendChild(b); pins[s.id] = b;
    });
    // 底部小胶囊：家、宠物、建设、指路牌（选中的那个才露出名字）
    DOCK_IDS.forEach(function (id) {
      if (id === 'build' && !((L.plots || []).length && yardApi())) return;
      var m = id === 'build' ? { name: '小院建设', short: '建设', icon: ICON_BUILD } : id === 'sign' ? { name: '庭院指路牌', short: '指路牌', icon: IC.sign } : META[id];
      if (!m) return;
      var d = document.createElement('button');
      d.type = 'button'; d.dataset.spot = id; d.setAttribute('aria-label', id === 'build' || id === 'sign' ? m.name : '去' + m.name);
      d.innerHTML = '<i>' + sticker(m.icon) + '</i><span>' + (m.short || m.name) + '</span>';
      el.dock.appendChild(d); dock[id] = d;
    });
    // 指路牌抽屉：一根木桩上左右交错的箭头木板，每块通向一个玩法地点
    SIGN_IDS.forEach(function (id) {
      var m = META[id], sp = spot(id); if (!m || !sp) return;
      var pl = document.createElement('button');
      pl.type = 'button'; pl.className = 'town-plank'; pl.dataset.spot = id; pl.setAttribute('aria-label', '去' + m.name);
      pl.innerHTML = '<i>' + sticker(m.icon) + '</i><span><b>' + m.name + '</b><small>' + (m.sub || m.short) + '</small></span>';
      el.signs.appendChild(pl); planks[id] = pl;
    });
    el.signs.addEventListener('click', function (e) { var b = e.target.closest('.town-plank'); if (!b || busy) return; closeSigns(); goSpot(b.dataset.spot); });
    (L.plots || []).forEach(function (p) {              // 建筑头顶的小标签（文字在 syncBuilds 里填）
      var c = document.createElement('button');
      c.type = 'button'; c.className = 'town-chip'; c.dataset.spot = 'b:' + p.id; c.innerHTML = '<span></span>';
      el.pins.appendChild(c); bd.chips['b:' + p.id] = c;
    });
    el.pins.addEventListener('click', function (e) { var b = e.target.closest('.town-pin,.town-chip'); if (b && !busy) goSpot(b.dataset.spot); });
    el.dock.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || busy) return;
      var id = b.dataset.spot;
      if (id === 'sign') { if (signsOpen()) closeSigns(); else openSigns(); return; }
      closeSigns();
      if (id === 'build') { if (el.bsheet && !el.bsheet.hidden && bd.open === 'list') closeBuild(true); else openBuild('list'); }
      else goSpot(id);
    });
    el.bsheet.addEventListener('click', function (e) {
      if (busy) return;
      if (e.target.closest('.town-x')) return closeBuild(true);
      if (e.target.closest('.town-bback')) { bd.open = 'list'; renderBuild(); return; }
      if (e.target.closest('.town-slot')) return openSlot();
      var b = e.target.closest('.town-start'); if (b) return b.dataset.need ? needForBuild(b.dataset.id) : startBuild(b.dataset.id);
      b = e.target.closest('.town-play'); if (b) return playBuild(b.dataset.id);
      b = e.target.closest('.town-brow');
      if (b) { bd.open = b.dataset.id; renderBuild(); var sp = spot('b:' + b.dataset.id); if (sp) { sel = sp; focusOn(sp); } }
    });
    layer.querySelector('.town-back').addEventListener('click', function () { leave(); });
    layer.querySelector('.town-go').addEventListener('click', function () { if (el.card.dataset.spot) act(el.card.dataset.spot); });
    el.sheet.addEventListener('click', function (e) {
      if (e.target.closest('.town-x')) return closeYard(true);
      if (e.target.closest('.town-panel')) { var pe = document.getElementById('petsEntry'); if (pe) pe.click(); return; }
      var b = e.target.closest('.town-build'); if (b && !busy) buildHouse(+b.dataset.i);
    });
    // 点地面：离哪个地点近就去哪个地点，否则沿小路走到最近的位置；按住拖动是移镜头
    el.hit.addEventListener('pointerdown', function (e) {
      if (busy || intro || !S || !S.ready || e.isPrimary === false) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, fx: cam.tx, fz: cam.tz };
      try { el.hit.setPointerCapture(e.pointerId); } catch (x) {}
    });
    el.hit.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 9) return;
      drag.moved = true;
      panBy(drag, dx, dy);
    });
    function endDrag(e, tap) {
      if (!drag || e.pointerId !== drag.id) return;
      var was = drag; drag = null;
      try { el.hit.releasePointerCapture(e.pointerId); } catch (x) {}
      if (was.moved) return;
      if (tap) tapGround(e);
    }
    el.hit.addEventListener('pointerup', function (e) { endDrag(e, true); });
    el.hit.addEventListener('pointercancel', function (e) { endDrag(e, false); });
  }
  // 点一下：点到宠物就摸摸它，点到奶蛙它会看过来，点到房子、地点附近就看那里；点空地关掉卡片
  function tapGround(e) {
    if (busy || intro || !S || !S.ready) return;
    var pe = petAt(e.clientX, e.clientY);
    if (pe) { petIt(pe); return; }
    if (frogAt(e.clientX, e.clientY)) { frogReact(); return; }
    if (signsOpen()) { closeSigns(); return; }
    if (sheetOpen()) { closeYard(true); closeBuild(true); return; }
    var g = groundAt(e.clientX, e.clientY, el.canvas.getBoundingClientRect()); if (!g) return;
    if (window.NaiwaYardFarm && NaiwaYardFarm.tap(g[0], g[1])) return;   // 0.10.205 点到菜地
    var best = null, near = 1.8;
    L.spots.forEach(function (s) { var d = Math.min(Math.hypot(s.face[0] - g[0], s.face[1] - g[1]), Math.hypot(s.stand[0] - g[0], s.stand[1] - g[1]), Math.hypot(s.bubble[0] - g[0], s.bubble[2] - g[1])); if (d < near) { near = d; best = s; } });
    PS.forEach(function (s) { var d = Math.hypot(s.plot.at[0] - g[0], s.plot.at[1] - g[1]) - 0.6; if (d < Math.min(near, 1.2)) { near = d; best = s; } });
    if (best) goSpot(best.id); else { hideCard(); sel = null; }
  }
  function fillCard(s) {
    var m = metaOf(s); if (!m) return false;
    el.card.dataset.spot = s.id;
    el.card.querySelector('.town-card-ic').innerHTML = sticker(m.icon);
    el.card.querySelector('b').innerHTML = m.name + (m.tag ? '<em>' + m.tag + '</em>' : '');
    el.card.querySelector('small').textContent = m.desc;
    el.card.querySelector('.town-go').textContent = m.go;
    return true;
  }
  function showCard(s) {
    if (sheetOpen()) return;                               // 小院卡片或建设卡片开着：不再叠一张地点卡片
    if (el.card.dataset.spot === s.id && !el.card.hidden) { if (s.plot) fillCard(s); return; }
    if (!fillCard(s)) return;
    el.card.hidden = false; el.card.classList.remove('in'); void el.card.offsetWidth; el.card.classList.add('in');
    el.layer.classList.add('town-carded');
  }
  function hideCard() { if (el.card) { el.card.hidden = true; el.card.dataset.spot = ''; el.layer.classList.remove('town-carded'); } }
  function signsOpen() { return !!(el.signs && !el.signs.hidden); }
  function openSigns() {
    if (!el.signs) return;
    hideCard(); closeYard(false); closeBuild(false);
    el.signs.hidden = false; el.layer.classList.add('town-signs-on');
    try { if (H.vibrate) H.vibrate(6); } catch (e) {}
  }
  function closeSigns() { if (el.signs) el.signs.hidden = true; if (el.layer) el.layer.classList.remove('town-signs-on'); }
  // 地点上值得冒泡的事：现在只有小火车（快进站、停在站台）。以后公告牌有可领的奖励也可以加在这里
  function pinEvent(id) {
    if (id === 'station') {
      var tn = life && life.train; if (!tn || !S || !S.train || !S.train.visible) return '';
      if (tn.state === 'in' && L.train && tn.x - L.train.stop < 26) return '小火车快进站啦';
      if (tn.state === 'stop') return '小火车在站台';
    }
    return '';
  }

  // ------------------------------------------------------------ 进各个玩法（都是游戏原来的入口）
  function openPlaySheet(selector) {
    // 跑酷、跳一跳、专注的原按钮在玩耍页里：悄悄打开玩耍页（town-launch 时看不见），点一下原按钮
    root.classList.add('town-launch'); bypass = true;
    try { if (H.open) H.open('play'); } catch (e) {}
    var tries = 0;
    (function tryClick() {
      var b = $(selector);
      if (b) { b.click(); setTimeout(function () { bypass = false; root.classList.remove('town-launch'); }, 900); return; }
      if (++tries < 25) return void setTimeout(tryClick, 80);
      var c = $('#sheetBackdrop .close-sheet'); if (c) c.click();
      bypass = false; root.classList.remove('town-launch'); toast('这个玩法现在打不开，等一下再试试');
    })();
  }

  // ------------------------------------------------------------ 进各个玩法：先让奶蛙跑过去“演出”一下，再开游戏原来的入口
  // face：到了以后朝哪儿（不给就用地点自己的朝向点）。0.10.170 回家时朝着家门，不再先背对门蹦一下、再转身进门
  function perform(id, then, face) {
    var s = spot(id); if (!s || !s.stand || intro) { if (then) then(); return; }
    st.anchor = null; st.react = 0;
    if (Math.hypot(st.x - s.stand[0], st.z - s.stand[1]) < 0.3 && st.mode !== 'walk') { st.perform = { then: then, face: face || s.face }; st.sitTo = 0; arrive(); return; }
    walkTo(s.stand[0], s.stand[1], true);
    st.perform = { then: then, face: face || s.face };
    var guard = st.perform;
    setTimeout(function () { if (st.perform === guard) { st.perform = null; st.path = []; st.mode = 'stay'; if (then) then(); } }, 4200);      // 万一被什么挡住了，最多等四秒
  }
  function act(id) {
    if (busy) return;
    if (id === 'home') return leave();
    if (id.indexOf('b:') === 0) {                      // 玩家的建筑：建设卡片马上打开，奶蛙小跑过去（学徒小屋不能升级，过去打个招呼）
      var bs = spot(id); if (!bs) return;
      var b = buildInfo(bs.plot.id);
      if (b && b.fixed) { perform(id, function () { try { bd.mgr.interact(b.id); } catch (e) {} }); return; }
      openBuild(bs.plot.id); perform(id, null); return;
    }
    if (id === 'pets') {                               // 宠物小院卡片马上打开，奶蛙跑过去，宠物们迎上来
      if (petsApi()) { openYard(); perform('pets', greetYard); return; }
      var p = document.getElementById('petsEntry'); if (p) p.click(); return;
    }
    if (id === 'board') { perform('board', null); var j = document.getElementById('journal'); if (j) j.click(); return; }
    busy = true;
    perform(id, function () {
      fade(true).then(function () {
        closeNow();
        if (id === 'cave') { try { window.NaiwaExpedition.open(); } catch (e) { toast('探险现在打不开'); } }
        else if (id === 'station') openPlaySheet('.play-room .mode-entry.runner');
        else if (id === 'pond') openPlaySheet('.play-room [data-action="game-jump"]');
        else if (id === 'bench') openPlaySheet('.play-room [data-action="focus-open"]');
        return wait(260);
      }).then(function () { return fade(false); }).then(function () { busy = false; });
    });
  }
  // 点了某个地点（底部地点栏、头顶图标、地上的建筑）：镜头移过去、出卡片。奶蛙和宠物照常过自己的日子
  function goSpot(id) {
    var s = spot(id); if (!s || !S || !S.ready || intro) return;
    closeBuild(false); closeYard(false);
    closeSigns();
    sel = s; focusOn(s); showCard(s);
  }

  // ------------------------------------------------------------ 出门 / 回家
  function fade(on) { el.fade.classList.toggle('on', on); return wait(on ? 240 : 320); }
  function closeNow() {
    active = false; lastT = 0; intro = null; drag = null;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    root.classList.remove('town-on', 'town-leaving');
    if (el.layer) el.layer.hidden = true;
    if (window.NaiwaYardFarm) NaiwaYardFarm.hide();
    hideCard(); closeYard(false); closeBuild(false); closeSigns(); closeNeed(); sel = null;
    if (el.toast) el.toast.hidden = true;
  }
  function enter() {
    if (OFF || busy || active) return;
    if (!L || !L.nav) { bypass = true; try { H.open('play'); } catch (e) {} setTimeout(function () { bypass = false; }, 600); return; }
    if (!el.layer) buildUi();
    if (!S) build();
    if (loadState === 'failed') { bypass = true; try { H.open('play'); } catch (e) {} setTimeout(function () { bypass = false; }, 600); return; }
    busy = true;
    root.classList.add('town-leaving');
    try { if (H.open) H.open('companion'); } catch (e) {}
    var roomAnim = new Promise(function (res) {
      var R = window.NaiwaRoom;
      if (R && R.exit && R.exit(1.25, res)) return;
      setTimeout(res, 160);
    });
    var t0 = Date.now();
    roomAnim.then(function wait2() {
      if (S && S.ready) return;
      if (loadState === 'failed' || Date.now() - t0 > 9000) throw new Error('town not ready');
      return wait(120).then(wait2);
    }).then(function () { return fade(true); }).then(function () {
      hookRender();
      el.canvas = document.getElementById('scene');
      var hs = spot('home');
      st.x = hs.door[0]; st.z = hs.door[1]; st.y = 0; st.path = []; st.perform = null; st.anchor = anchorById('porch'); st.mode = 'stay';
      st.sit = st.sitTo = 0; st.nap = st.napTo = 0; st.look = null; st.react = 0; st.clipUntil = 0;
      sel = null; setCamTarget(L.cam.home[0], L.cam.home[1]); snapCam();
      intro = { kind: 'out', t: 0, dur: 1.8, done: function () { busy = false; st.until = clock + rand(1.5, 3); st.micro = clock + 1; st.anchor = null; } };
      S.char.cur = ''; play('Run', { speed: 0.62 });
      active = true; lastT = 0; envAt = -1;
      root.classList.remove('town-leaving'); root.classList.add('town-on'); markVisited();
      el.layer.hidden = false;
      if (window.NaiwaYardFarm) setTimeout(function () { NaiwaYardFarm.show(); }, 300);
      if (window.NaiwaRoom && NaiwaRoom.exitReset) NaiwaRoom.exitReset();
      if (!raf) raf = requestAnimationFrame(loop);
      return fade(false);
    }).catch(function (e) {
      try { console.warn('[town] enter', e); } catch (x) {}
      root.classList.remove('town-leaving'); busy = false;
      if (window.NaiwaRoom && NaiwaRoom.exitReset) NaiwaRoom.exitReset();
      el.fade.classList.remove('on'); toast('小院还没准备好，等一下再出门');
    });
  }
  function leave() {
    if (busy || !active) return;
    busy = true; hideCard(); closeYard(false); closeBuild(false); sel = null;
    setCamTarget(L.cam.home[0], L.cam.home[1]);
    perform('home', function () {
      intro = { kind: 'in', t: 0, dur: 1.0, done: function () {
        fade(true).then(function () {
          closeNow();
          var R = window.NaiwaRoom;
          return new Promise(function (res) { if (R && R.arrive && R.arrive(1.0, res)) { fade(false); return; } res(); });
        }).then(function () { return fade(false); }).then(function () { busy = false; });
      } };
    }, spot('home').door);
  }

  // ------------------------------------------------------------ 0.10.168：“玩耍”重新打开玩耍页（新玩家一眼能看到有哪些玩法），
  // 页面最上面一张“出去玩”大海报，点它才出门（play-page.js 调 NaiwaTown.enter）。0.10.161–167 是点“玩耍”直接出门。
  function markVisited() { try { localStorage.setItem('naiwa-town-visited-v1', '1'); } catch (e) {} }

  window.NaiwaTown = {
    version: '1.0.0',
    enter: enter, leave: leave, go: goSpot, act: act, off: function () { return OFF; },
    state: function () {
      return { off: OFF, load: loadState, active: active, busy: busy, sel: sel ? sel.id : '', mode: st.mode, anchor: st.anchor ? st.anchor.id : '', perform: !!st.perform,
        pos: [+st.x.toFixed(2), +st.z.toFixed(2)], yaw: +st.yaw.toFixed(3), sit: +st.sit.toFixed(2), nap: +st.nap.toFixed(2), clip: S && S.char ? S.char.cur : '', intro: intro ? intro.kind : '',
        card: el.card && !el.card.hidden ? el.card.dataset.spot : '', wait: st.wait, cam: [+cam.fx.toFixed(2), +cam.fz.toFixed(2)],
        train: life && life.train ? [life.train.state, +life.train.x.toFixed(1)] : null, low: !!(S && S.low), night: S ? +S.night.toFixed(2) : 0,
        pins: Object.keys(pins).filter(function (k) { return pins[k]._on; }), sheet: !!(el.sheet && !el.sheet.hidden), bsheet: bd.open,
        builds: PS.map(function (sp) { var b = buildInfo(sp.plot.id); return b ? [b.id, b.lv, b.job ? Math.round(b.left / 1000) : 0, +(bd.top[b.id] || 0).toFixed(2)] : null; }),
        world: WD ? WD.counts : null, water: life && life.water ? life.water.length : 0, ducks: life && life.ducks ? life.ducks.length : 0, gate: life && life.gates && life.gates[0] ? +life.gates[0].k.toFixed(2) : null,
        yard: { parts: S ? Object.keys(S.petParts).filter(function (k) { return S.petParts[k].visible; }) : [], pets: yard.ents.map(function (e) { return [e.id, +e.x.toFixed(2), +e.z.toFixed(2), e.mood, !!(e.model && e.model.glb)]; }) } };
    },
    debug: null
  };
  function boot() {
    if (!window.NaiwaHost || OFF) return;
    NaiwaHost.when(function (host) {
      H = host;
      // 进游戏几秒后在后台把小院准备好，点“玩耍”时就不用等
      var tries = 0, iv = setInterval(function () { if (S || loadState === 'failed' || ++tries > 60) { clearInterval(iv); return; } if (tries > 4 && L) { try { build(); } catch (e) { loadState = 'failed'; try { console.warn('[town] build', e); } catch (x) {} } } }, 700);
    });
  }
  boot();
})();
