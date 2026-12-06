/* 奶蛙小窝 · 奶蛙探险（林间肉鸽）NaiwaExpedition 1.1（0.10.182 第一阶段，0.10.184 第二阶段：章节路线、奇遇、营火、热度契约、卡牌稀有度）
 *
 * 整个模块重写（旧寻宝 0.10.145–0.10.147 的代码放在 src/expedition/legacy/，不加载）。
 *   exp.config.js   数值
 *   exp-profile.js  存档（naiwa-expedition-v1 里的 rogue 字段）、战力、公会名片、奖励入账
 *   exp-luck.js     幸运发条 / 徽章架规则
 *   exp-world.js    林间舞台、怪物、Boss、交互物、武器造型
 *   exp-fx.js       特效对象池
 *   exp-battle.js   一局的规则（0.10.184 起分成路线上的一关一关）
 *   exp-map.js      章节路线、奇遇、热度契约（0.10.184）
 *   exp.js（这里）  出发准备页、局内界面、输入、星运结算动画、升级卡、宠物飞扑、结算、渲染循环、入口
 *
 * 真身上阵：奶蛙是小窝那只的复制体（共用网格贴图，骨骼另建）；衣橱装扮、森灵服跟着复制；
 *   星月礼装不复制，每帧调 NaiwaCouture.yardFrame 把整套搬到复制体身上（披风、裙摆、弯月灯照常按跑动摆动），退出后自动回到小窝。
 * 画面：借用游戏的渲染器；进入后游戏自己的画面调用被跳过，只画这里的场景，退出后一切还原。
 */
(function () {
  'use strict';
  if (window.NaiwaExpedition) return;
  var C = window.NAIWA_EXP_CONFIG || {};
  var PF = window.NaiwaExpProfile, LK = window.NaiwaExpLuck, MP = window.NaiwaExpMap;
  var H = null, A = null, T = null, renderer = null, innerRender = null, hooked = false;
  var on = false, mode = '', raf = 0, lastT = 0;      // mode: 'prep' | 'map' | 'run' | 'clear'（刚清场）| 'event' | 'camp' | 'treasure' | 'result'
  var S = null;        // 场景 { scene, cam, W, F, P }
  var B = null;        // 这一局（NaiwaExpBattle）
  var LS = null;       // 幸运发条状态
  var UI = {};
  var RUN = null;      // { id, wi, pet, outfit, startedAt, paid }
  var SQ = null, MECH = null;   // 0.10.186 萌宠小队（exp-squad.js）、机制词条与羁绊（exp-mech.js）
  var FG = window.NaiwaExpGear && NaiwaExpGear.forge;
  var input = { x: 0, z: 0, keys: {}, stick: null };
  var fps = { n: 0, t: 0, v: 0, frames: [], worst: 0 };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function assets() { try { A = H && H.char() && H.char().runnerAssets(); } catch (e) { A = null; } if (A && A.THREE) T = A.THREE; return A; }
  function reduced() { try { return !!(H && H.reduced()); } catch (e) { return false; } }
  function lowEnd() {
    try {
      var q = H && H.quality ? H.quality() : '';
      return !!window.__NAIWA_WEBGL1__ || q === 'battery' || q === 'low' || (navigator.deviceMemory && navigator.deviceMemory <= 4) || /webgl1/i.test(document.documentElement.dataset.gl || '');
    } catch (e) { return false; }
  }

  // ------------------------------------------------------------ 穿着
  function outfit() {
    var o = { couture: null, variant: '', name: '日常装扮' };
    try { var cs = window.NaiwaCouture && NaiwaCouture.state(); if (cs && cs.want) { o.couture = cs.want; o.variant = cs.variant || 'prince'; } } catch (e) {}
    if (o.couture === 'astral') o.name = '星月礼装 · ' + ({ prince: '星穹', opera: '歌剧红', opal: '欧泊' }[o.variant] || '星穹');
    else if (o.couture === 'keeper') o.name = '森灵巡林客';
    return o;
  }

  // ------------------------------------------------------------ 复制奶蛙（真身上阵）
  function cloneCharacter() {
    if (window.NaiwaExpClone) return NaiwaExpClone.make(T, A);   // 0.10.186 共用的复制工具（好友幻影、公会营地也用它）
    var src = A.model, clone = src.clone(true), map = new Map();
    (function walk(a, b) { map.set(a, b); for (var i = 0; i < a.children.length && i < b.children.length; i++) walk(a.children[i], b.children[i]); })(src, clone);
    var inv = new Map(); map.forEach(function (b, a) { inv.set(b, a); });
    clone.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      var s = inv.get(node); if (!s || !s.skeleton) return;
      node.bind(new T.Skeleton(s.skeleton.bones.map(function (b) { return map.get(b) || b; }), s.skeleton.boneInverses.map(function (m) { return m.clone(); })), s.bindMatrix.clone());
    });
    // 星月礼装由 yardFrame 整套搬过来，这里不复制；藏着的典藏 / 森灵服、小窝的脚下光、地毯一类也不要
    var drop = [];
    clone.traverse(function (o) { if (o !== clone && (/footlight/i.test(o.name || '') || /^naiwa/.test(o.name || '') || /^nw-char-ink/.test(o.name || '') || /^Astral/.test(o.name || '') || (/^Keeper/.test(o.name || '') && !o.visible))) drop.push(o); });
    drop.forEach(function (o) { if (o.parent) o.parent.remove(o); });
    clone.position.set(0, 0, 0); clone.rotation.set(0, 0, 0); clone.scale.copy(src.scale);
    clone.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(clone), h = Math.max(0.1, box.max.y - box.min.y);
    var k = 2.5 / h; clone.scale.multiplyScalar(k);
    var pivot = new T.Group(), roller = new T.Group();
    roller.position.y = 1.15; clone.position.y = -1.15 - box.min.y * k;
    pivot.add(roller); roller.add(clone);
    var mixer = new T.AnimationMixer(clone), acts = {};
    ['Idle', 'Run', 'Happy', 'Jump', 'Spin', 'Laugh'].forEach(function (n) { var a = A.actions && A.actions[n]; if (a) acts[n] = mixer.clipAction(a.getClip()); });
    var bones = {}, rest = {};
    clone.traverse(function (o) { if (o.isBone && /^(UpperArm_[LR]|Forearm_[LR]|Hand_[LR]|Spine|Head)$/.test(o.name)) { bones[o.name] = o; rest[o.name] = o.quaternion.clone(); } });
    return { pivot: pivot, roller: roller, root: clone, mixer: mixer, acts: acts, cur: '', bones: bones, rest: rest, h: 2.5 };
  }
  function playAnim(P, name, fade) {
    if (P.cur === name || !P.acts[name]) return;
    var next = P.acts[name], prev = P.acts[P.cur];
    next.reset(); next.enabled = true; next.setEffectiveWeight(1); next.play();
    if (prev) prev.crossFadeTo(next, fade || 0.15, false);
    P.cur = name;
  }
  function disposeWeapons(P) {
    if (!P) return;
    if (!P.weapons) { P.weapons = []; return; }
    for (var i = 0; i < P.weapons.length; i++) {
      var w = P.weapons[i];
      if (w.parent) w.parent.remove(w);
      w.traverse(function (o) {
        if (o.userData && o.userData.ownGeo && o.geometry) o.geometry.dispose();
        if (o.userData && o.userData.ownTex && o.userData.ownTex.dispose) o.userData.ownTex.dispose();
        if (o.userData && o.userData.ownMat && o.material && o.material.dispose) o.material.dispose();
      });
    }
    P.weapons = [];
  }
  function attachWeapon(P, id) {
    if (!P) return;
    disposeWeapons(P);
    var hands = id === 'blades' ? ['Hand_R', 'Hand_L'] : ['Hand_R'];
    var ws = new T.Vector3();
    for (var hi = 0; hi < hands.length; hi++) {
      var hn = hands[hi], bone = P.bones[hn]; if (!bone) continue;
      var holder = new T.Group();
      var w = (S && S.W && S.W.weaponModel) ? S.W.weaponModel(id) : (window.NaiwaExpWorld && NaiwaExpWorld.weaponModel ? NaiwaExpWorld.weaponModel(T, id) : null);
      if (!w) continue;
      holder.add(w); bone.add(holder);
      P.root.updateMatrixWorld(true);
      bone.getWorldScale(ws);
      holder.scale.setScalar(1 / Math.max(1e-4, ws.x) * (id === 'hammer' ? 0.85 : id === 'staff' ? 0.72 : 0.8));
      holder.rotation.set(Math.PI * 0.5, 0, hn === 'Hand_L' ? 0.3 : -0.3);
      holder.position.set(0, 0, 0);
      P.weapons.push(holder);
    }
    // 0.10.187 第三阶「圣洁欧泊白金」专属武器外观：右手多一轮巨型鎏金弯月（只是外观，数值不变）
    var E = window.NaiwaEconomy, boneR = P.bones.Hand_R;
    if (E && E.tier(3) && E.state().set.moonSkin !== false && boneR && P.weapons[0]) {
      var sh = new T.Shape();
      sh.absarc(0, 0, 1, Math.PI * 0.18, Math.PI * 1.82, false);
      sh.absarc(0.42, 0, 0.78, Math.PI * 1.7, Math.PI * 0.3, true);
      var geo = new T.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 28 });
      geo.center();
      var mat = new T.MeshStandardMaterial({ color: 0xffd979, metalness: 0.85, roughness: 0.22, emissive: 0x8a5a10, emissiveIntensity: 0.55 });
      var moon = new T.Mesh(geo, mat); moon.name = 'nw-gilded-moon';
      moon.userData.ownGeo = true; moon.userData.ownMat = true;
      moon.position.set(0, 0.2, 1.15); moon.rotation.set(0, Math.PI / 2, -0.4); moon.scale.setScalar(0.62);
      P.weapons[0].add(moon);
    }
  }

  // ------------------------------------------------------------ 场景
  function buildPrepScene() {
    var cam = new T.PerspectiveCamera(40, 1, 0.5, 140);
    var P = cloneCharacter();
    S = { scene: null, cam: cam, W: null, F: null, P: P, ch: null, low: lowEnd(), camT: new T.Vector3(), shake: 0, fov: 40, aspect: 1 };
    resize();
  }
  function buildScene(ch) {
    var scene = new T.Scene(), low = lowEnd();
    var W = NaiwaExpWorld.build(T, scene, ch, { low: low });
    var F = NaiwaExpFx.create(T, scene, { low: low });
    if (A.scene && A.scene.environment) scene.environment = A.scene.environment;
    var cam = new T.PerspectiveCamera(40, 1, 0.5, 140); F.cam = cam;   // 0.10.208 黑洞视界球朝镜头
    var P = cloneCharacter(); scene.add(P.pivot);
    S = { scene: scene, cam: cam, W: W, F: F, P: P, ch: ch, low: low, camT: new T.Vector3(), shake: 0, fov: 40, aspect: 1 };
    resize();
    // 预编译战场着色器，避免开局首击 / 首放技能时卡顿
    try { if (renderer && renderer.compile) renderer.compile(scene, cam); } catch (e) {}
  }
  // 0.10.190 出发页小舞台：不画林间关卡，换成和小窝同一种温柔配色（鼠尾草绿墙、奶油护墙板、暖木地板、奶油地毯）
  function srgb(tex) { if (T.SRGBColorSpace && 'colorSpace' in tex) tex.colorSpace = T.SRGBColorSpace; else if (T.sRGBEncoding) tex.encoding = T.sRGBEncoding; return tex; }
  function stageBackdrop(aspect) {
    var W = 512, Hh = Math.round(clamp(W / Math.max(0.3, aspect), 400, 1400)), cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
    var g = cv.getContext('2d'), seam = Hh * 0.47, wain = Hh * 0.385;
    var gr = g.createLinearGradient(0, 0, 0, seam); gr.addColorStop(0, '#d9e1cc'); gr.addColorStop(1, '#e6e5d1'); g.fillStyle = gr; g.fillRect(0, 0, W, seam);
    // 墙纸：很淡的小菱格
    g.fillStyle = 'rgba(110,130,100,.075)';
    for (var y = 18; y < wain - 6; y += 34) for (var x = (y / 34 % 2 ? 17 : 0); x < W + 10; x += 34) { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 4, y); g.lineTo(x, y + 4); g.lineTo(x - 4, y); g.fill(); }
    // 奶蛙身后一团暖光
    var lg = g.createRadialGradient(W * 0.5, Hh * 0.3, 0, W * 0.5, Hh * 0.3, W * 0.62); lg.addColorStop(0, 'rgba(255,247,226,.85)'); lg.addColorStop(1, 'rgba(255,247,226,0)'); g.fillStyle = lg; g.fillRect(0, 0, W, seam);
    // 护墙板
    g.fillStyle = '#ece3cd'; g.fillRect(0, wain, W, seam - wain);
    g.fillStyle = '#d8c6a4'; g.fillRect(0, wain - 3, W, 4); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, wain + 1, W, 2);
    g.strokeStyle = 'rgba(160,130,90,.22)'; g.lineWidth = 2;
    for (var px = 22; px < W; px += 76) { g.strokeRect(px, wain + 10, 58, seam - wain - 20); }
    g.fillStyle = '#c4a57c'; g.fillRect(0, seam - 6, W, 7);
    // 暖木地板：越近越宽的木条
    var fg = g.createLinearGradient(0, seam, 0, Hh); fg.addColorStop(0, '#d3b189'); fg.addColorStop(1, '#c39a6e'); g.fillStyle = fg; g.fillRect(0, seam, W, Hh - seam);
    var rows = [], yy = seam, step = 9; while (yy < Hh) { rows.push(yy); yy += step; step *= 1.32; }
    g.strokeStyle = 'rgba(110,72,38,.18)'; g.lineWidth = 2;
    rows.forEach(function (ry, i) { g.beginPath(); g.moveTo(0, ry); g.lineTo(W, ry); g.stroke(); var nx = ((i * 97) % 140) + 30; for (; nx < W; nx += 190) { g.beginPath(); g.moveTo(nx, ry); g.lineTo(nx, rows[i + 1] || Hh); g.stroke(); } });
    // 顶上一串小三角旗（低饱和）
    var fy = Hh * 0.105, cols = ['#e6c9a0', '#cbd8bd', '#e8c4bf', '#d9d0e6'];
    g.strokeStyle = 'rgba(120,90,60,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-10, fy); g.quadraticCurveTo(W / 2, fy + 26, W + 10, fy); g.stroke();
    for (var fi = 0; fi < 11; fi++) { var t = (fi + 0.5) / 11, fx = -10 + (W + 20) * t, fyy = fy + 52 * t * (1 - t); g.fillStyle = cols[fi % 4]; g.beginPath(); g.moveTo(fx - 13, fyy); g.lineTo(fx + 13, fyy); g.lineTo(fx, fyy + 24); g.closePath(); g.fill(); }
    // 四角稍微压暗
    var vg = g.createRadialGradient(W / 2, Hh * 0.42, W * 0.35, W / 2, Hh * 0.42, Math.max(W, Hh) * 0.78); vg.addColorStop(0, 'rgba(80,60,40,0)'); vg.addColorStop(1, 'rgba(80,60,40,.16)'); g.fillStyle = vg; g.fillRect(0, 0, W, Hh);
    var tex = srgb(new T.CanvasTexture(cv));
    tex.generateMipmaps = false; tex.minFilter = T.LinearFilter; tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
    tex.needsUpdate = true; return tex;
  }
  function stageRug() {
    var cv = document.createElement('canvas'); cv.width = cv.height = 256; var g = cv.getContext('2d'), c = 128;
    var sh = g.createRadialGradient(c, c, 0, c, c, 128); sh.addColorStop(0, 'rgba(95,65,35,.34)'); sh.addColorStop(0.32, 'rgba(95,65,35,.16)'); sh.addColorStop(0.55, 'rgba(95,65,35,0)');
    g.fillStyle = '#e6d5b2'; g.beginPath(); g.arc(c, c, 120, 0, 7); g.fill();
    g.fillStyle = '#d9c196'; g.beginPath(); g.arc(c, c, 98, 0, 7); g.fill();
    g.fillStyle = '#e8d9b9'; g.beginPath(); g.arc(c, c, 84, 0, 7); g.fill();
    g.setLineDash([9, 7]); g.strokeStyle = 'rgba(150,112,70,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, 110, 0, 7); g.stroke(); g.beginPath(); g.arc(c, c, 91, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = sh; g.beginPath(); g.arc(c, c, 128, 0, 7); g.fill();
    var tex = srgb(new T.CanvasTexture(cv)); tex.needsUpdate = true; return tex;
  }
  function buildStage() {
    var sc = new T.Scene(), aspect = S.aspect || 0.46;
    if (A.scene && A.scene.environment) sc.environment = A.scene.environment;
    sc.add(new T.HemisphereLight(0xfff6ea, 0xd6c4a6, 1.7));
    var sun = new T.DirectionalLight(0xfff0dc, 2.2); sun.position.set(-3.5, 6, 9); sc.add(sun);
    var bg = stageBackdrop(aspect); sc.background = bg;
    var rug = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({ map: stageRug(), transparent: true, depthWrite: false, fog: false }));
    rug.rotation.x = -Math.PI / 2; rug.scale.set(1.6, 1.6, 1); rug.position.y = 0.012; rug.renderOrder = -1; sc.add(rug);
    return { scene: sc, bg: bg, rug: rug, aspect: aspect };
  }
  function disposeStage() {
    if (!S || !S.stage) return;
    var st = S.stage; S.stage = null;
    if (S.P && S.scene && S.P.pivot.parent === st.scene) S.scene.add(S.P.pivot);
    else if (S.P && S.P.pivot.parent === st.scene) st.scene.remove(S.P.pivot);
    try { st.bg.dispose(); st.rug.geometry.dispose(); st.rug.material.map.dispose(); st.rug.material.dispose(); } catch (e) {}
  }
  function disposeScene() {
    if (!S) return;
    disposeStage();
    if (SQ) { try { SQ.dispose(); } catch (e) {} SQ = null; }
    MECH = null;
    try { if (B) B.dispose(); } catch (e) {}
    try { if (S.F) S.F.dispose(); } catch (e) {}
    try { if (S.W) S.W.dispose(); } catch (e) {}
    try { disposeWeapons(S.P); } catch (e) {}
    try { if (window.NaiwaExpClone && NaiwaExpClone.dispose) NaiwaExpClone.dispose(S.P); else if (S.P && S.P.mixer) S.P.mixer.stopAllAction(); } catch (e) {}
    if (S.pet && S.pet.g && S.pet.g.parent) S.pet.g.parent.remove(S.pet.g);
    // 0.10.199：整个场景清空（只拆开引用，不整体 dispose：奶蛙复制体和小窝共用几何体），旧章节的树、地面不会留到下一局
    try { if (S.scene) { S.scene.clear(); S.scene.background = null; S.scene.fog = null; S.scene.environment = null; } } catch (e) {}
    S = null; B = null;
  }
  function resize() {
    if (!S || !renderer) return;
    var c = renderer.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight, a = w / Math.max(1, h);
    S.vw = w; S.vh = h; S.rect = c.getBoundingClientRect();
    S.aspect = a; S.cam.aspect = a;
    S.dist = clamp(10.5 / (2 * Math.tan(20 * Math.PI / 180) * a), 17, 34);   // 竖屏看得见约 10.5 格宽
    S.offset = null;
    S.cam.updateProjectionMatrix();
    if (S.stage && Math.abs(S.stage.aspect - a) > 0.05) { try { S.stage.bg.dispose(); } catch (e) {} S.stage.bg = stageBackdrop(a); S.stage.scene.background = S.stage.bg; S.stage.aspect = a; }
    if (S.F) S.F.setScale(h, S.cam.fov);
    if (S.W && S.W.setScale) S.W.setScale(h, S.cam.fov);
    staticKey = '';
  }
  function placeCamera(dt, tx, tz, prep, far) {
    var cam = S.cam, k = 1 - Math.exp(-dt * (prep ? 3 : 6));
    S.camT.x += (tx - S.camT.x) * k; S.camT.z += (tz - S.camT.z) * k;
    // 出发页（小舞台）：平视正面；地图 / 奇遇 / 营火仍是原来的近景（画面上挪 6%）
    var stage = prep && !far && mode === 'prep', off = !prep ? null : stage ? PREP_CAM.off : 0.06;
    if (S.offset !== off) {
      S.offset = off;
      if (off != null) { var c = renderer.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; cam.setViewOffset(w, h, 0, h * off, w, h); }
      else cam.clearViewOffset();
    }
    if (stage) { cam.position.set(0, PREP_CAM.y + Math.sin(PREP_CAM.pitch) * PREP_CAM.d, Math.cos(PREP_CAM.pitch) * PREP_CAM.d); cam.lookAt(0, PREP_CAM.y, 0); return; }
    var pitch = prep ? (far ? 0.42 : PREP_CAM.pitch) : 0.84, d = prep ? (far ? 12.5 : PREP_CAM.d) : S.dist * (1 - (B ? B.zoom * 0.18 : 0));
    var sx = 0, sz = 0;
    if (B && B.shake > 0 && !reduced()) { var s = B.shake * B.shake * 0.9; sx = (Math.random() - 0.5) * s; sz = (Math.random() - 0.5) * s; B.shake = Math.max(0, B.shake - dt * 2.4); }
    if (B && B.zoom > 0) B.zoom = Math.max(0, B.zoom - dt * 2.2);
    var lookZ = prep ? 0 : -1.2;
    cam.position.set(S.camT.x + sx, (prep ? 2.4 : 0) + Math.sin(pitch) * d, S.camT.z + lookZ + Math.cos(pitch) * d + sz);
    cam.lookAt(S.camT.x + sx * 0.5, prep ? PREP_CAM.y : 0, S.camT.z + lookZ);
  }

  // ------------------------------------------------------------ 奶蛙画面（位置、翻滚、动作、挥武器、典藏）
  var tmpQ = null, tmpE = null;
  // 0.10.190 出发页镜头：和小窝衣帽间一样平视、正对奶蛙（off = 画面往上挪的比例，下半屏留给面板）
  var PREP_CAM = { d: 9.2, pitch: 0.06, y: 1.25, off: 0.16, yaw: 0.1 };
  // 0.10.210 出发页的奶蛙：点一下有反应，连着点换花样（开心 → 大笑 → 跳 → 转圈）；按住左右拖能转过来看装备，松手慢慢转回正面
  var PX = { act: '', t: 0, yaw: 0, vel: 0, drag: null, rel: 9, taps: 0, last: 0, used: false, turned: false, line: '' };
  var PX_ACT = { tap: ['Happy', 1.6, 'nice'], laugh: ['Laugh', 1.8, 'combo'], jump: ['Jump', 1.15, 'leap'], spin: ['Spin', 1.3, 'spin'] };
  var PX_LINES = {
    tap: ['嘿嘿，准备好啦！', '这次要把{boss}打回去～', '带上{weapon}，出发！', '口袋里装满饼干了', '{pet}也想一起去！', '戳我干嘛，嘿嘿'],
    laugh: ['哈哈哈，别挠啦！', '咯咯咯——好痒！'],
    jump: ['冲呀！', '我跳得高吧？'],
    spin: ['转、转晕啦……', '星星在转圈圈～'],
    turn: ['看看我的新装备～', '背后也很帅的！']
  };
  function prepTick(dt) {
    if (PX.t > 0) PX.t -= dt;
    if (PX.drag) return;
    if (Math.abs(PX.vel) > 0.02) { PX.yaw += PX.vel * dt; PX.vel *= Math.exp(-dt * 3.5); } else PX.vel = 0;
    PX.rel += dt;
    if (PX.rel > 1.6 && Math.abs(PX.vel) < 0.3 && PX.yaw) {
      PX.yaw = Math.atan2(Math.sin(PX.yaw), Math.cos(PX.yaw));
      PX.yaw *= Math.exp(-dt * 2.4); if (Math.abs(PX.yaw) < 0.002) PX.yaw = 0;
    }
  }
  function pxLine(k) {
    var L = PX_LINES[k] || PX_LINES.tap, rec = PF.load(), wi = PF.weaponIndex(rec), team = PF.team(rec);
    var pet = team.main && window.NaiwaPets && NaiwaPets.species ? (NaiwaPets.species(team.main.id) || {}).name : '';
    var pool = L.filter(function (t) { return (pet || t.indexOf('{pet}') < 0) && t !== PX.line; });
    var t = pool[Math.floor(Math.random() * pool.length)] || L[0];
    PX.line = t;
    return t.replace('{boss}', MP.bossShort(curCh())).replace('{weapon}', (C.weapons[wi] || {}).name || '武器').replace('{pet}', pet || '');
  }
  function prepSay(t) {
    if (!UI.say) { UI.say = document.createElement('div'); UI.say.className = 'xr-say'; UI.say.setAttribute('role', 'status'); UI.root.appendChild(UI.say); }
    var z = UI.prep.querySelector('.xr-poke'), r = z ? z.getBoundingClientRect() : null;
    UI.say.textContent = t;
    UI.say.style.left = (r ? r.left + r.width / 2 : innerWidth / 2).toFixed(0) + 'px';
    UI.say.style.top = (r ? r.top + 54 : 120).toFixed(0) + 'px';
    UI.say.classList.remove('on'); void UI.say.offsetWidth; UI.say.classList.add('on');
    clearTimeout(UI.sayT); UI.sayT = setTimeout(function () { if (UI.say) UI.say.classList.remove('on'); }, 2300);
  }
  function prepBurst(x, y, k) {
    if (reduced() || x == null) return;
    for (var i = 0, n = k === 'spin' ? 6 : 4; i < n; i++) {
      var h = document.createElement('i');
      h.className = 'xr-burst' + (k === 'spin' || k === 'jump' ? ' star' : '');
      h.style.left = x + 'px'; h.style.top = y + 'px';
      h.style.setProperty('--dx', ((Math.random() - 0.5) * 96).toFixed(0) + 'px');
      h.style.setProperty('--dy', (-46 - Math.random() * 54).toFixed(0) + 'px');
      h.style.animationDelay = (i * 45) + 'ms';
      UI.root.appendChild(h);
      setTimeout(function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); }.bind(null, h), 1200);
    }
  }
  function prepPoke(x, y) {
    if (mode !== 'prep') return;
    var now = performance.now();
    PX.taps = now - PX.last < 1400 ? PX.taps + 1 : 1; PX.last = now;
    var k = PX.taps >= 4 ? 'spin' : PX.taps === 3 ? 'jump' : PX.taps === 2 ? 'laugh' : 'tap', A2 = PX_ACT[k].slice();
    if (k === 'spin') PX.taps = 0;
    if (S && S.P && !S.P.acts[A2[0]]) A2[0] = 'Happy';
    PX.act = A2[0]; PX.t = A2[1];
    if (S && S.P && S.P.cur === PX.act && S.P.acts[PX.act]) S.P.acts[PX.act].reset().play();
    sfx(A2[2]); prepSay(pxLine(k)); prepBurst(x, y, k);
    if (!PX.used) { PX.used = true; var tip = UI.prep.querySelector('.xr-poke-tip'); if (tip) tip.classList.add('gone'); }
  }
  function prepPokeInit() {
    if (UI.pokeInit) return; UI.pokeInit = true;
    var el = UI.prep;
    el.addEventListener('pointerdown', function (e) {
      var z = e.target.closest && e.target.closest('.xr-poke'); if (!z || mode !== 'prep') return;
      PX.drag = { id: e.pointerId, x: e.clientX, x0: e.clientX, t: performance.now(), moved: 0, yaw0: PX.yaw };
      PX.vel = 0;
      try { z.setPointerCapture(e.pointerId); } catch (x) {}
    });
    el.addEventListener('pointermove', function (e) {
      var d = PX.drag; if (!d || e.pointerId !== d.id) return;
      var dx = e.clientX - d.x; d.x = e.clientX; d.moved = Math.max(d.moved, Math.abs(e.clientX - d.x0));
      if (d.moved > 8) {
        var now = performance.now(), dy = dx * 0.013;
        PX.yaw += dy; PX.vel = dy / Math.max(0.008, (now - d.t) / 1000); d.t = now;
        if (!PX.used) { PX.used = true; var tip = UI.prep.querySelector('.xr-poke-tip'); if (tip) tip.classList.add('gone'); }
      }
    });
    function up(e) {
      var d = PX.drag; if (!d || e.pointerId !== d.id) return;
      PX.drag = null; PX.rel = 0; PX.noClick = performance.now();
      if (d.moved <= 8) { PX.vel = 0; prepPoke(e.clientX, e.clientY); return; }
      if (performance.now() - d.t > 120) PX.vel = 0;
      PX.vel = clamp(PX.vel, -9, 9);
      if (Math.abs(PX.yaw - d.yaw0) > 0.9 && !PX.turned) { PX.turned = true; prepSay(pxLine('turn')); }
    }
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', function (e) { if (PX.drag && e.pointerId === PX.drag.id) { PX.drag = null; PX.rel = 0; } });
    el.addEventListener('click', function (e) { var z = e.target.closest && e.target.closest('.xr-poke'); if (z && e.detail === 0) prepPoke(); });
  }
  function animatePlayer(dt) {
    var P = S.P, p = B ? B.p : { x: 0, z: 0, fx: 0, fz: 1, vx: 0, vz: 0, y: 0, swing: 0, dodgeT: 0, air: 0 };
    if (!tmpQ) { tmpQ = new T.Quaternion(); tmpE = new T.Euler(); }
    P.pivot.position.set(p.x, p.y || 0, p.z);
    var yaw = Math.atan2(p.fx, p.fz);
    P.pivot.rotation.y += ((yaw - P.pivot.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 18);
    var C2 = C.player;
    P.roller.rotation.x = p.dodgeT > 0 ? (1 - p.dodgeT / C2.dodgeTime) * Math.PI * 2 : p.air > 0 && p.airKind === 'bounce' ? (1 - p.air / p.airMax) * Math.PI * 2 : 0;
    var speed = Math.hypot(p.vx, p.vz);
    var name = !B ? 'Idle' : B.over && B.won ? 'Happy' : p.air > 0 ? 'Jump' : p.spinT > 0 ? 'Spin' : speed > 0.7 || p.dodgeT > 0 || p.dash ? 'Run' : 'Idle';
    if (mode === 'prep' && S.stage) { prepTick(dt); name = PX.t > 0 ? PX.act : 'Idle'; }
    playAnim(P, name);
    if (P.acts.Run) P.acts.Run.timeScale = clamp(speed / 4.5, 0.8, 1.6);
    for (var n in P.rest) P.bones[n].quaternion.copy(P.rest[n]);
    P.mixer.update(dt);
    // 挥武器：手臂叠一个摆动（不缩放身体）
    var sw = p.swing || 0;
    if (sw > 0 && B) {
      var w = B && RUN ? C.weapons[RUN.wi].id : 'staff', amt = Math.sin(sw * Math.PI);
      var side = p.swingSide || 1;
      var ar = P.bones.UpperArm_R, al = P.bones.UpperArm_L;
      if (ar && (w !== 'blades' || side > 0)) { tmpE.set(-amt * (w === 'hammer' ? 1.9 : 1.3), 0, -amt * 0.5); ar.quaternion.multiply(tmpQ.setFromEuler(tmpE)); }
      if (al && w === 'blades' && side < 0) { tmpE.set(-amt * 1.3, 0, amt * 0.5); al.quaternion.multiply(tmpQ.setFromEuler(tmpE)); }
    }
    if (B && p.hold && P.bones.UpperArm_R) { tmpE.set(0.6, 0, -0.4); P.bones.UpperArm_R.quaternion.multiply(tmpQ.setFromEuler(tmpE)); }
    // 受伤闪一下（隐藏一帧帧），倒下趴着
    P.root.visible = !(B && p.hurtT > 0 && Math.floor(p.hurtT * 20) % 2 === 0);
    if (B && B.over && !B.won) { P.roller.rotation.x = -1.3; P.roller.position.y = 0.5; } else P.roller.position.y = 1.15;
    // 星月礼装：搬到复制体身上并驱动（夜色给一点点，弯月灯微亮）
    try { if (window.NaiwaCouture && NaiwaCouture.yardFrame) NaiwaCouture.yardFrame({ dt: dt, T: T, model: P.root, cam: S.cam, night: 0.22, ground: p.y || 0, light: null, shadow: false, reduced: reduced() }); } catch (e) {}
  }

  // ------------------------------------------------------------ 渲染钩子与循环
  var staticKey = '', staticFrames = 0;
  function hookRender() {
    if (hooked || !assets() || !A.renderer) return;
    hooked = true; renderer = A.renderer; innerRender = renderer.render;
    renderer.render = function (scene, camera) {
      var curSc = S ? (mode === 'prep' && S.stage ? S.stage.scene : S.scene) : null;
      if (on && S && scene !== curSc && renderer.getRenderTarget() === null) return;
      return innerRender.apply(this, arguments);
    };
    // 探险打开期间暂停隐藏小窝 3D 场景与 NaiwaBath.frame 链（退出后立即恢复）
    try {
      var chObj = H && H.char && H.char();
      if (chObj && typeof chObj.tick === 'function' && !chObj.__expTickHooked) {
        var origTick = chObj.tick;
        chObj.tick = function () { if (on) return; return origTick.apply(this, arguments); };
        chObj.__expTickHooked = true;
      }
    } catch (e) {}
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    var dtReal = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
    if (!on || !S) return;
    fps.n++; fps.t += dtReal;
    if (fps.t >= 0.5) { fps.v = Math.round(fps.n / fps.t); fps.n = 0; fps.t = 0; }
    var stg = mode === 'prep' && S.stage ? S.stage : null;
    var targetSc = stg ? stg.scene : S.scene;
    if (!targetSc) return;
    if (S.P && S.P.pivot.parent !== targetSc) targetSc.add(S.P.pivot);
    try { frame(dtReal); } catch (e) { console.warn('[expedition]', e); }
    if (document.hidden) return;
    var frozen3d = mode === 'run' && B && (UI.paused || UI.cardsOpen) && !B.over;
    if (frozen3d) {
      var skey = mode + ':' + (UI.paused ? 1 : 0) + ':' + (UI.cardsOpen ? 1 : 0) + ':' + (S.vw || 0) + 'x' + (S.vh || 0);
      if (skey !== staticKey) { staticKey = skey; staticFrames = 0; }
      if (staticFrames >= 2) return;
      staticFrames++;
    } else { staticKey = ''; staticFrames = 0; }
    if (stg && S.P) { S.P.pivot.position.set(0, 0, 0); S.P.pivot.rotation.y = PREP_CAM.yaw + PX.yaw; }
    try { innerRender.call(renderer, targetSc, S.cam); } catch (e) { console.warn('[expedition] render', e); }
  }
  // 0.10.204 残血紧张感 + 战斗音乐：血量低于 30% 屏幕四周亮红边、心跳（越少越快）；战斗中放激昂的循环音乐，首领关换更紧的版本
  var TEN = { mus: 'off', lv: -1, dangerStr: '' };
  function tension(hidden) {
    var on = mode === 'run' && B && !B.over && !hidden;
    var want = on && !UI.paused ? (B.stage && B.stage.type === 'boss' ? 'boss' : 'run') : 'off';
    var X = SFX();
    if (X && X.music && want !== TEN.mus) { TEN.mus = want; try { X.music(want); } catch (e) {} }
    var r = on && B.p && B.p.max ? B.p.hp / B.p.max : 1, d = r < 0.3 && B.p.hp > 0 ? Math.min(1, (0.3 - r) / 0.25) : 0;
    if (X && X.music && X.music.danger) X.music.danger(UI.paused ? 0 : d);
    var lv = d <= 0 ? 0 : d < 0.5 ? 1 : 2;
    if (lv !== TEN.lv && UI.root) { TEN.lv = lv; UI.root.classList.toggle('xp-low', lv >= 1); UI.root.classList.toggle('xp-crit', lv >= 2); }
    if (lv) {
      var ds = d.toFixed(2);
      if (ds !== TEN.dangerStr) { TEN.dangerStr = ds; (UI.danger || UI.root).style.setProperty('--xp-danger', ds); }
    } else if (TEN.dangerStr) { TEN.dangerStr = ''; }
  }
  function frame(dt) {
    var hidden = document.hidden;
    if (mode === 'run' && B && !UI.paused && !UI.cardsOpen && !hidden) {
      if (input.kDirty && UI.knob) { input.kDirty = false; UI.knob.style.transform = 'translate3d(' + input.kx.toFixed(1) + 'px,' + input.ky.toFixed(1) + 'px,0)'; }
      readKeys();
      if (window.NaiwaSand) NaiwaSand.ping();   // 0.10.203 正在探险战斗：算活跃时间
      // 0.10.187 星耀卡 2 倍速：同一帧多跑一步（不是放大 dt，碰撞照常算）
      for (var sk = speedK(), si = 0; si < sk && mode === 'run' && !B.over && !UI.paused && !UI.cardsOpen; si++) {
        B.update(dt, { x: input.x, z: input.z });
        if (MECH) MECH.update(dt);
      }
      if (mode === 'run' && !B.over) {
        if (B.pendingLv > 0 && !UI.cardsOpen) openCards();
        while (B.spinQueue > 0 && !UI.spinning) { B.spinQueue--; startSpin(false); }
        while (B.goldenQueue > 0 && !UI.spinning) { B.goldenQueue--; startSpin(true); }
        // 营火 / 许愿镜许的黄金摇奖：等这一关开场演出（首领落地、横幅）过去再摇
        if (RUN && RUN.goldenAt && B.stage && B.stage.t > (B.stage.type === 'boss' ? 4.2 : 2)) { B.goldenQueue += RUN.goldenAt; RUN.goldenAt = 0; }
      }
    }
    tension(hidden);
    trialTick(dt);
    var gdt = B && (UI.paused || UI.cardsOpen) ? 0 : dt;
    if (S.F) S.F.update(gdt);
    if (S.W && S.W.tick && !(mode === 'prep' && S.stage)) S.W.tick(gdt, 0, S.camT.x, S.camT.z);   // 0.10.193 天气、浪、星环
    if (B) B.sync(gdt);
    animatePlayer(B && (UI.paused || UI.cardsOpen) ? 0 : dt);
    updatePet(gdt);
    if (SQ && B) { try { SQ.update(B.stop > 0 ? 0 : gdt, mode === 'run' && !B.over); } catch (e) { console.warn('[expedition] squad', e); } }
    if (UI.ally && RUN) { var showAlly = mode === 'run' && !RUN.phantomUsed && RUN.allies.length > 0 && !B.over; if (UI.ally.hidden === showAlly) UI.ally.hidden = !showAlly; if (!showAlly && !UI.allies.hidden) UI.allies.hidden = true; }
    updateCamp(dt);
    if (mode === 'prep') placeCamera(dt, 0, 0, true);
    else if (B && mode !== 'run' && mode !== 'clear' && mode !== 'result') placeCamera(dt, B.p.x, B.p.z, true, mode !== 'map');   // 地图 / 奇遇 / 营火：近景看奶蛙（奇遇、营火退远一点，看得见篝火和宝箱）
    else if (B) placeCamera(dt, B.p.x, B.p.z, false);
    if (B && mode === 'run') hud();
    if (B) worldUi(mode === 'run' ? gdt : dt);   // 清场后伤害数字照常飘完，不会停在地图 / 营火画面上
  }

  // ------------------------------------------------------------ 声音：合成音 + 包里的语音（跟着游戏的声音开关）
  // 0.10.197 用户说配音太难听：录音一段都不再播放，voice('nice') 等改成 NaiwaSfx 的小旋律；sfx / tone 也换成柔和的分层合成音（exp-audio.js）
  var VOICE = {}, voiceLoading = false;
  function SFX() { return window.NaiwaSfx || null; }
  function audio() { try { return H && H.audio(); } catch (e) { return null; } }
  function loadVoices() {
    if (SFX()) return;
    var au = audio(); if (!au || voiceLoading) return; voiceLoading = true;
    ['perfect', 'amazing', 'nice', 'combo', 'upgrade', 'record', 'achievement'].forEach(function (n) {
      fetch('voice/' + n + '.wav').then(function (r) { return r.arrayBuffer(); }).then(function (b) { return au.ctx.decodeAudioData(b); }).then(function (buf) { VOICE[n] = buf; }).catch(function () {});
    });
  }
  function voice(n, vol) {
    if (SFX()) { SFX().play(n); return; }
    var au = audio(); if (!au || !VOICE[n]) return;
    try { var s = au.ctx.createBufferSource(), g = au.ctx.createGain(); s.buffer = VOICE[n]; g.gain.value = vol || 0.8; s.connect(g); g.connect(au.out); s.start(); } catch (e) {}
  }
  function tone(freq, dur, type, vol, slide, delay) {
    if (SFX()) { SFX().tone(freq, dur, type, vol, slide, delay); return; }
    var au = audio(); if (!au) return;
    try {
      var ctx = au.ctx, t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.04);
      o.connect(g); g.connect(au.out); o.start(t); o.stop(t + dur + 0.06);
    } catch (e) {}
  }
  var lastSfx = {};
  function sfx(kind, x) {
    var now = performance.now(); if (lastSfx[kind] && now - lastSfx[kind] < 45) return; lastSfx[kind] = now;
    if (SFX() && SFX().play(kind, x)) { if (kind === 'parry' || kind === 'boom') try { H.vibrate(kind === 'boom' ? 30 : 18); } catch (e) {} return; }
    var P = {
      shot: [880, 0.06, 'triangle', 0.04, 1320], slam: [170, 0.16, 'sine', 0.12, 80], slash: [760, 0.06, 'triangle', 0.035, 420], spin: [500, 0.2, 'triangle', 0.05, 900],
      pop: [520 + (x || 0) * 300, 0.08, 'square', 0.025, 980], hurt: [240, 0.16, 'sawtooth', 0.05, 130], gem: [1180, 0.04, 'sine', 0.025, 1560], heal: [523, 0.18, 'sine', 0.06, 1046],
      dash: [300, 0.1, 'sine', 0.05, 900], parry: [1320, 0.22, 'triangle', 0.1, 2640], witch: [660, 0.5, 'sine', 0.07, 330], boom: [110, 0.32, 'sine', 0.16, 45],
      leap: [260, 0.2, 'sine', 0.05, 520], flash: [900, 0.12, 'sawtooth', 0.035, 1800], magic: [700, 0.3, 'sine', 0.04, 1400], swish: [640, 0.12, 'triangle', 0.03, 300],
      ice: [1500, 0.14, 'triangle', 0.04, 2400], zap: [1200, 0.08, 'square', 0.025, 600], wind: [400, 0.25, 'sine', 0.03, 700], boing: [220, 0.22, 'sine', 0.08, 660],
      fuse: [900, 0.3, 'square', 0.02, 1400], splat: [300, 0.15, 'sine', 0.06, 120], charged: [880, 0.1, 'triangle', 0.05, 1760], boss: [196, 0.6, 'sawtooth', 0.05, 98],
      break: [330, 0.4, 'square', 0.06, 110], awaken: [523, 0.6, 'triangle', 0.08, 2093], win: [523, 0.5, 'triangle', 0.08, 1568]
    }[kind];
    if (P) tone(P[0], P[1], P[2], P[3], P[4]);
    if (kind === 'awaken' || kind === 'win') { tone(659, 0.3, 'triangle', 0.06, 0, 0.12); tone(784, 0.4, 'triangle', 0.06, 0, 0.24); }
    if (kind === 'parry' || kind === 'boom') try { H.vibrate(kind === 'boom' ? 30 : 18); } catch (e) {}
  }

  // ------------------------------------------------------------ 界面骨架
  function ensureLayer() {
    if (UI.root) return;
    var root = UI.root = el('div', 'xp-layer'); root.hidden = true;
    root.innerHTML =
      '<div class="xp-vig"></div><div class="xp-witch"></div><div class="xp-hurt"></div><div class="xp-danger" aria-hidden="true"></div>' +
      '<div class="xp-nums"></div>' +
      // 局内顶栏
      '<div class="xp-hud">' +
        '<div class="xp-top">' +
          '<div class="xp-hpcard"><i class="xp-heart"></i><div class="xp-hpbar"><em></em></div><b class="xp-hpnum"></b></div>' +
          '<div class="xp-wave"><b class="xp-wavename"></b><small class="xp-time"></small></div>' +
          '<div class="xp-env" hidden><i></i><span><b></b><small></small></span></div>' +
          '<div class="xp-topbtns"><button type="button" class="xp-auto" data-xp="auto"><i></i><b>巡游</b></button><button type="button" class="xp-pause" data-xp="pause" aria-label="暂停"><i></i></button></div>' +
        '</div>' +
        '<div class="xp-lvrow"><b class="xp-lv">Lv 1</b><div class="xp-xpbar"><em></em></div></div>' +
        '<div class="xp-boss" hidden><b class="xp-bossname"></b><div class="xp-bosshp"><em></em><i></i></div><div class="xp-stag"><em></em><small>失衡</small></div><div class="xp-phase"></div></div>' +
        // 星运槽 + 徽章架
        '<div class="xp-luck">' +
          '<button type="button" class="xp-dial" data-xp="dial" aria-label="星运槽"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" class="bg"/><circle cx="32" cy="32" r="27" class="fg"/></svg><i class="xp-gear"></i><b class="xp-dialn">0</b></button>' +
          '<div class="xp-rack"></div>' +
          '<div class="xp-pending" hidden></div>' +
        '</div>' +
        '<div class="xp-tip" hidden></div>' +
      '</div>' +
      '<div class="xp-reels" hidden></div>' +
      '<div class="xp-banner" hidden></div>' +
      '<div class="xp-perfect" hidden></div>' +
      '<div class="xp-toast" hidden></div>' +
      // 操作
      '<div class="xp-stick" hidden><i></i></div>' +
      '<div class="xp-ctl">' +
        '<button type="button" class="xp-dodge" data-xp="dodge" aria-label="闪避"><b>闪避</b><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/></svg></button>' +
        '<button type="button" class="xp-atk" data-xp="atk" aria-label="攻击（长按蓄力）"><img alt=""><b>攻击</b><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/></svg></button>' +
      '</div>' +
      // 0.10.186 连携处决、好友助战、幻影气泡、本局掉落的神装
      '<button type="button" class="xp-combo" data-xp="combo" hidden><span class="xp-combo-face"></span><b>连携处决</b></button>' +
      '<button type="button" class="xp-ally" data-xp="ally" hidden><i></i><b>好友助战</b></button>' +
      '<div class="xp-allies" hidden></div>' +
      '<div class="xp-phb" hidden><b></b><span></span></div>' +
      '<div class="xp-loot" hidden></div>' +
      '<div class="xp-keys" hidden>WASD / 方向键 移动 · J 或 鼠标左键 攻击（长按蓄力）· K / 空格 / 右键 闪避 · Q 巡游 · Esc 暂停</div>' +
      // 弹层
      '<div class="xp-prep" hidden></div>' +
      '<div class="xp-map" hidden></div>' +
      '<div class="xp-modal" hidden></div>';
    document.body.appendChild(root);
    ['vig', 'witch', 'hurt', 'danger', 'nums', 'hud', 'reels', 'banner', 'perfect', 'toast', 'stick', 'ctl', 'keys', 'prep', 'map', 'modal', 'rack', 'pending', 'tip', 'boss', 'dial', 'luck', 'combo', 'ally', 'allies', 'phb', 'loot', 'env'].forEach(function (k) { UI[k] = root.querySelector('.xp-' + k); });
    UI.hpbar = root.querySelector('.xp-hpbar em'); UI.hpnum = root.querySelector('.xp-hpnum'); UI.wavename = root.querySelector('.xp-wavename'); UI.time = root.querySelector('.xp-time');
    UI.lv = root.querySelector('.xp-lv'); UI.xpbar = root.querySelector('.xp-xpbar em'); UI.auto = root.querySelector('.xp-auto');
    UI.bossname = root.querySelector('.xp-bossname'); UI.bosshp = root.querySelector('.xp-bosshp em'); UI.bosshp2 = root.querySelector('.xp-bosshp i'); UI.stag = root.querySelector('.xp-stag em'); UI.phase = root.querySelector('.xp-phase');
    UI.dialFg = root.querySelector('.xp-dial .fg'); UI.dialN = root.querySelector('.xp-dialn'); UI.atk = root.querySelector('.xp-atk'); UI.dodge = root.querySelector('.xp-dodge');
    UI.atkRing = UI.atk.querySelector('circle'); UI.dodgeRing = UI.dodge.querySelector('circle'); UI.knob = UI.stick.querySelector('i');
    UI.envB = UI.env.querySelector('b'); UI.envSmall = UI.env.querySelector('small');
    UI.comboFace = UI.combo.querySelector('.xp-combo-face'); UI.phbB = UI.phb.querySelector('b'); UI.phbSpan = UI.phb.querySelector('span');
    bindInput(root);
    window.addEventListener('resize', function () { resize(); });
  }
  function retrig(node, a, b) {
    if (!node) return;
    if (node.classList.contains(a)) { node.classList.remove(a); node.classList.add(b); }
    else { node.classList.remove(b); node.classList.add(a); }
  }

  // ------------------------------------------------------------ 输入：摇杆（左半屏任意位置）、攻击（点按 / 长按蓄力）、闪避、键鼠
  function bindInput(root) {
    root.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('[data-xp]');
      if (b) { onButton(b.getAttribute('data-xp'), b, e); return; }
      if (mode !== 'run' || UI.paused || UI.cardsOpen || e.target.closest('.xp-prep,.xp-modal,.xp-hud button,.xp-rack,.xp-pending')) return;
      if (e.pointerType === 'mouse') {          // 鼠标：左键攻击 / 右键闪避
        if (e.button === 2) { doDodge(); e.preventDefault(); return; }
        if (e.button === 0) { aimAtMouse(e); atkDown(); UI.mouseAtk = true; return; }
        return;
      }
      if (e.clientX < ((S && S.vw) || innerWidth) * 0.55 && input.stick == null) {
        input.stick = e.pointerId; input.ox = e.clientX; input.oy = e.clientY; input.kx = 0; input.ky = 0; input.kDirty = false;
        UI.stick.hidden = false; UI.stick.style.left = e.clientX + 'px'; UI.stick.style.top = e.clientY + 'px'; UI.knob.style.transform = '';
        try { root.setPointerCapture(e.pointerId); } catch (x) {}
      }
    });
    root.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse' && mode === 'run') { UI.mouseXY = [e.clientX, e.clientY]; if (UI.mouseAtk) aimAtMouse(e); }
      if (e.pointerId !== input.stick) return;
      var dx = e.clientX - input.ox, dy = e.clientY - input.oy, d2 = dx * dx + dy * dy, R = 52;
      if (d2 > R * R) { var d = Math.sqrt(d2); dx *= R / d; dy *= R / d; }
      input.kx = dx; input.ky = dy; input.kDirty = true;
      input.sx = dx / R; input.sz = dy / R;
    });
    function up(e) {
      if (e.pointerId === input.stick) { input.stick = null; input.sx = input.sz = 0; input.kDirty = false; UI.stick.hidden = true; }
      if (e.pointerId === UI.atkPid) { UI.atkPid = null; atkUp(); }
      if (e.pointerType === 'mouse' && UI.mouseAtk && e.button === 0) { UI.mouseAtk = false; atkUp(); }
    }
    root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    root.addEventListener('contextmenu', function (e) { if (mode === 'run') e.preventDefault(); });
    root.addEventListener('click', function (e) { var b = e.target.closest('[data-xc]'); if (b) onClick(b.getAttribute('data-xc'), b); });
    window.addEventListener('keydown', function (e) {
      if (!on) return;
      var k = e.key.toLowerCase(); input.keys[k] = true;
      if (mode !== 'run') {
        if (UI.cardsOpen && /^[123]$/.test(k)) { pickCard(+k - 1); return; }
        if (mode === 'event' && /^[1-4]$/.test(k)) { var ob = UI.modal.querySelector('[data-xc="ev:' + (+k - 1) + '"]'); if (ob && !ob.disabled) eventChoose(+k - 1); return; }
        if (k === 'escape' && mode === 'prep') exit();
        return;
      }
      if (k === 'escape') { togglePause(); e.preventDefault(); }
      if (UI.cardsOpen && /^[123]$/.test(k)) { pickCard(+k - 1); return; }
      if (UI.paused || UI.cardsOpen) return;
      if ((k === 'j' || k === 'enter') && !e.repeat) atkDown();
      if ((k === 'k' || k === ' ' || k === 'shift' || k === 'l') && !e.repeat) { doDodge(); e.preventDefault(); }
      if (k === 'q' && !e.repeat) toggleAuto();
      if (/^arrow/.test(k) || k === ' ') e.preventDefault();
    });
    window.addEventListener('keyup', function (e) { var k = e.key.toLowerCase(); input.keys[k] = false; if ((k === 'j' || k === 'enter') && on && mode === 'run') atkUp(); });
  }
  function readKeys() {
    var K = input.keys, x = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0), z = (K.s || K.arrowdown ? 1 : 0) - (K.w || K.arrowup ? 1 : 0);
    if (x || z) { var l = Math.hypot(x, z); input.x = x / l; input.z = z / l; if (UI.keys && !UI.keysSeen) { UI.keysSeen = true; UI.keys.hidden = false; setTimeout(function () { UI.keys.hidden = true; }, 6000); } }
    else { input.x = input.sx || 0; input.z = input.sz || 0; }
  }
  var aimV = null;
  function aimAtMouse(e) {
    if (!B || !S) return;
    var r = S.rect || renderer.domElement.getBoundingClientRect();
    if (!aimV) aimV = new T.Vector3();
    aimV.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(S.cam);
    var dir = aimV.sub(S.cam.position).normalize(), t = -S.cam.position.y / dir.y;
    var gx = S.cam.position.x + dir.x * t, gz = S.cam.position.z + dir.z * t, dx = gx - B.p.x, dz = gz - B.p.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
    B.p.aimX = dx / d; B.p.aimZ = dz / d; B.p.aimT = B.real;
  }
  function atkDown() { if (!B || B.over) return; B.p.hold = true; B.p.holdT = 0; B.p.charged = false; }
  function atkUp() {
    if (!B || !B.p.hold) return;
    var p = B.p; p.hold = false;
    if (p.charged) B.attackCharge(); else B.attackTap(true);
    p.holdT = 0; p.charged = false;
  }
  function doDodge() { if (!B || B.over) return; var dx = input.x || input.sx || 0, dz = input.z || input.sz || 0; B.dodge(dx, dz, true); }
  function toggleAuto() {
    if (!B) return; B.auto = !B.auto; UI.auto.classList.toggle('off', !B.auto);
    var rec = PF.load(); PF.rogue(rec).auto = B.auto; PF.save(rec);
    B.autoMove = autoMoveOn();
    toast(!B.auto ? '手动模式：自己走、自己按攻击' : B.autoMove ? '自动巡游：奶蛙自己走位、自己打；随时推摇杆接管' : (window.__NAIWA_WEB_EDITION__ ? '自动巡游：自动瞄准开打，你推摇杆走位' : '自动巡游：自动瞄准开打，你推摇杆走位（月卡可解锁自动走位）'));
  }
  function onButton(k, b, e) {
    if (k === 'atk') { if (mode === 'run') { UI.atkPid = e.pointerId; try { UI.root.setPointerCapture(e.pointerId); } catch (x) {} atkDown(); } e.preventDefault(); return; }
    if (k === 'dodge') { doDodge(); e.preventDefault(); return; }
    if (k === 'auto') { toggleAuto(); return; }
    if (k === 'pause') { togglePause(); return; }
    if (k === 'dial') { toast('星运槽：打怪、弹刀、闪避都会攒，满了自动摇一次发条'); return; }
    if (k === 'combo') { if (SQ && mode === 'run') SQ.execute(); e.preventDefault(); return; }
    if (k === 'ally') { if (mode === 'run') allyList(UI.allies.hidden); return; }
    if (k.indexOf('ph:') === 0) { summonAlly(+k.slice(3)); return; }
  }

  // ------------------------------------------------------------ 0.10.186 萌宠小队 · 好友幻影 · 神装掉落
  function comboUi(show, o) {
    if (!UI.combo) return;
    if (show) {
      var id = RUN && RUN.pet, face = '';
      if (id) face = petFace(id);
      (UI.comboFace || UI.combo.querySelector('.xp-combo-face')).innerHTML = face ? '<img src="' + esc(face) + '" alt="">' : '<i></i>';
      UI.combo.hidden = false; retrig(UI.combo, 'in', 'in2');
    } else { UI.combo.hidden = true; UI.combo.classList.remove('in', 'in2'); }
  }
  // 连携处决的奖励：星砂、奶糖（每局有上限，结算时一起入账）
  function squadReward(kind, x, z) {
    var CB = (C.squad || {}).combo || {}, st = (CB.star || {})[kind] || 0, cd = (CB.candy || {})[kind] || 0;
    st = Math.max(0, Math.min(st, (CB.starCap || 30) - RUN.petStar)); cd = Math.max(0, Math.min(cd, (CB.candyCap || 10) - RUN.candy));
    RUN.petStar += st; RUN.star += st; RUN.candy += cd;
    if (st) num(x, 3.2, z, '星砂 +' + st, 'gold');
    if (cd) num(x + 0.6, 2.6, z, '奶糖 +' + cd, 'big');
    if (!st && !cd) num(x, 3, z, '处决！', 'big');
    lootUi();
  }
  function lootUi() {
    if (!UI.loot || !RUN) return;
    var n = RUN.loot.length, best = -1; RUN.loot.forEach(function (it) { best = Math.max(best, it.tier); });
    var bits = [];
    if (n) bits.push('<span class="g t' + best + '">' + (window.NaiwaExpForge ? NaiwaExpForge.icon(RUN.loot[RUN.loot.length - 1].slot, best, 22) : '') + '神装 ×' + n + '</span>');
    if (RUN.candy) bits.push('<span class="c">奶糖 ×' + RUN.candy + '</span>');
    UI.loot.innerHTML = bits.join(''); UI.loot.hidden = !bits.length;
  }
  // 掉神装：精英 / 首领 / 宝箱 / 奇遇。局里只记下来，结算时（入账成功）才放进铁匠铺
  function dropGear(src, x, z, tierMin, forced) {
    if (!FG || !RUN || RUN.special) return null;
    var it = forced || FG.roll(src, Math.random, (RUN.heat ? 1 + RUN.heat * 0.02 : 1) * (1 + ((RUN.guildBuff || {}).drop || 0)) * (RUN.bounty ? 2 : 1));
    if (!it) return null;
    if (tierMin && it.tier < tierMin) it = FG.make(it.slot, tierMin);
    // 0.10.205 困难 / 噩梦 / 无限塔：掉落最低品质更高，可能带套装
    var DD = diffOf(RUN.diff);
    if (!forced && DD.minTier && it.tier < DD.minTier) it = FG.make(it.slot, Math.min(FG.MAXT, DD.minTier));
    if (!forced && DD.setDrop && Math.random() < DD.setDrop) { var sk = Object.keys(C.sets || {}); if (sk.length) it.set = sk[(Math.random() * sk.length) | 0]; }
    RUN.loot.push(it);
    var T2 = FG.cfg.tiers[it.tier], col = parseInt(T2.color.slice(1), 16);
    if (S && x != null) {
      S.F.ring(x, z, 1.6 + it.tier * 0.4, col, 0.6, 0.7);
      S.F.burst(x, 1.4, z, { n: 14 + it.tier * 8, colors: [col, parseInt(T2.glow.slice(1), 16), 0xffffff], shapes: ['star', 'spark'], speed: 4 + it.tier, up: 6, size: 0.5, life: 1 });
      num(x, 3.4, z, T2.name + ' · ' + FG.name(it), it.tier >= 2 ? 'gold' : 'big');
    }
    toast('掉落神装：' + T2.name + '「' + FG.name(it) + '」' + (it.mechs.length ? '，带机制「' + it.mechs.map(function (m) { return FG.cfg.mechs[m].name; }).join('、') + '」' : ''));
    sfx(it.tier >= 2 ? 'awaken' : 'gem');
    lootUi();
    return it;
  }
  // 好友 / 会友：出发时从社交接口取一次（没有就用不到这个按钮）
  function loadAllies() {
    var A2 = window.NaiwaSocial && NaiwaSocial.adapter; if (!A2 || !RUN) return;
    var id = RUN.id, seen = {}, out = [];
    function add(list) { (list || []).forEach(function (b) { if (!b || b.me || seen[b.uid]) return; seen[b.uid] = 1; out.push({ uid: b.uid, name: b.name, bubble: b.bubble || '', power: b.power | 0, look: b.look || {}, guild: !!b.role, online: !!b.online }); }); }
    Promise.all([A2.friends.list().catch(function () { return null; }), A2.guild.members().catch(function () { return null; })]).then(function (rs) {
      if (!RUN || RUN.id !== id) return;
      add(rs[0] && rs[0].friends); add(rs[1] && rs[1].members);
      out.sort(function (a, b) { return (b.online - a.online) || b.power - a.power; });
      RUN.allies = out.slice(0, 4);
    }).catch(function () {});
  }
  function allyList(show) {
    if (!UI.allies) return;
    if (!show || !RUN || !RUN.allies.length) { UI.allies.hidden = true; return; }
    UI.allies.innerHTML = '<small>选一位好友，召唤 TA 的幻影陪你打 ' + ((C.squad || {}).phantom || {}).dur + ' 秒（每局一次）</small>' + RUN.allies.map(function (f, i) {
      var tag = f.look.couture === 'astral' ? '星月礼装' : f.look.couture === 'keeper' ? '森灵巡林客' : (f.guild ? '会友' : '好友');
      return '<button type="button" data-xp="ph:' + i + '" style="--ac:#' + (NaiwaExpSquad.AURA[f.look.couture === 'astral' ? (f.look.variant || 'prince') : f.look.couture || 'none'] || 0xffd76a).toString(16).padStart(6, '0') + '"><b>' + esc(f.name) + '</b><small>' + tag + ' · 战力 ' + f.power + '</small></button>';
    }).join('');
    UI.allies.hidden = false;
  }
  function summonAlly(i) {
    UI.allies.hidden = true;
    if (!SQ || !RUN || RUN.phantomUsed || mode !== 'run') return;
    var f = RUN.allies[i]; if (!f) return;
    if (SQ.phantom(f)) { RUN.phantomUsed = true; UI.ally.hidden = true; }
  }
  var phbV = null;
  function phantomBubble(show, o) {
    var e = UI.phb; if (!e) return;
    if (show === false) { e.hidden = true; return; }
    if (show === 'move') {
      if (e.hidden || !S) return;
      if (!phbV) phbV = new T.Vector3();
      phbV.set(o.x, o.y, o.z).project(S.cam);
      var vw = S.vw || innerWidth, vh = S.vh || innerHeight;
      e.style.transform = 'translate3d(' + ((phbV.x + 1) * 0.5 * vw).toFixed(0) + 'px,' + ((1 - phbV.y) * 0.5 * vh).toFixed(0) + 'px,0) translate(-50%,-100%)';
      return;
    }
    (UI.phbB || e.querySelector('b')).textContent = o.name; (UI.phbSpan || e.querySelector('span')).textContent = o.text;
    if (o.skin) e.setAttribute('data-bubble-skin', o.skin); else e.removeAttribute('data-bubble-skin');
    e.hidden = false; retrig(e, 'in', 'in2');
    clearTimeout(e._t); e._t = setTimeout(function () { e.hidden = true; }, 3200);
  }

  // ------------------------------------------------------------ 局内界面（全量脏检查 + scaleX 零布局重排）
  var lastHud = {};
  function hud() {
    var p = B.p;
    var hp = Math.ceil(p.hp);
    if (lastHud.hp !== hp || lastHud.max !== p.max) {
      lastHud.hp = hp; lastHud.max = p.max;
      var hpR = clamp(p.hp / Math.max(1, p.max), 0, 1);
      UI.hpbar.style.transform = 'scaleX(' + hpR.toFixed(4) + ')';
      UI.hpnum.textContent = hp + '/' + p.max;
      var isLow = hpR < 0.3;
      if (lastHud.low !== isLow) { lastHud.low = isLow; UI.hud.classList.toggle('low', isLow); }
    }
    // 0.10.184：显示这一关还剩多久；到时间了还有精英就提示“打倒精英”
    var St = B.stage, tm;
    if (!St || St.type === 'boss') tm = St ? '首领战' : fmt(B.t);
    else if (St.t >= St.dur) tm = St.type === 'elite' ? '打倒精英！' : '清场中';
    else tm = '还剩 ' + fmt(St.dur - St.t);
    if (lastHud.tm !== tm) { lastHud.tm = tm; UI.time.textContent = tm; }
    if (lastHud.lv !== B.level) { lastHud.lv = B.level; UI.lv.textContent = 'Lv ' + B.level; }
    var xpR = +(clamp(B.xp / Math.max(1, B.need), 0, 1)).toFixed(3);
    if (lastHud.xp !== xpR) { lastHud.xp = xpR; UI.xpbar.style.transform = 'scaleX(' + xpR + ')'; }
    var g = Math.round(B.gauge);
    if (lastHud.g !== g) { lastHud.g = g; UI.dialFg.style.strokeDashoffset = (169.6 * (1 - g / 100)).toFixed(1); UI.dialN.textContent = g; var gf = g > 85; if (lastHud.gf !== gf) { lastHud.gf = gf; UI.dial.classList.toggle('full', gf); } }
    var wiOn = B.witch > 0;
    if (lastHud.wi !== wiOn) { lastHud.wi = wiOn; UI.root.classList.toggle('witch', wiOn); }
    // 攻击键蓄力圈、闪避冷却圈（脏检查，静止时 0 DOM 写入）
    var ch = p.hold ? clamp(p.holdT / (RUN.weapon || C.weapons[RUN.wi]).charge.time, 0, 1) : 0;
    var atkOff = (289 * (1 - ch)).toFixed(1), chgOn = !!p.charged;
    if (lastHud.atkOff !== atkOff) { lastHud.atkOff = atkOff; UI.atkRing.style.strokeDashoffset = atkOff; }
    if (lastHud.chg !== chgOn) { lastHud.chg = chgOn; UI.atk.classList.toggle('charged', chgOn); }
    var dc = clamp(p.dodgeCd / Math.max(0.01, B.statsDodge), 0, 1);
    var ddgOff = (289 * dc).toFixed(1), ddgCd = dc > 0;
    if (lastHud.ddgOff !== ddgOff) { lastHud.ddgOff = ddgOff; UI.dodgeRing.style.strokeDashoffset = ddgOff; }
    if (lastHud.ddgCd !== ddgCd) { lastHud.ddgCd = ddgCd; UI.dodge.classList.toggle('cd', ddgCd); }
    lastHud.am = (lastHud.am | 0) + 1; if (lastHud.am % 90 === 1) B.autoMove = autoMoveOn();   // 中途开卡也能马上用上（隔一会查一次，不每帧读存档）
    var aMask = (B.auto ? 1 : 0) | (B.auto && B.manualT > 0 && B.autoMove ? 2 : 0) | (B.auto && !B.autoMove ? 4 : 0);
    if (lastHud.aMask !== aMask) {
      lastHud.aMask = aMask;
      UI.auto.classList.toggle('off', !(aMask & 1));
      UI.auto.classList.toggle('manual', !!(aMask & 2));
      UI.auto.classList.toggle('aim', !!(aMask & 4));
    }
    if (B.boss) {
      if (B.boss.dead) { if (!UI.boss.hidden) { UI.boss.hidden = true; UI.hud.classList.remove('has-boss'); } }
      else bossUi(B.boss, false);
    }
    // 0.10.200 环境小胶囊：平时显示本章减益，捡到道具后显示增益和剩余秒数
    var ev = B.env ? B.env.chip() : null, ek = ev ? ev.cls + ev.name + ev.sec : '';
    if (lastHud.env !== ek) {
      lastHud.env = ek; UI.env.hidden = !ev;
      if (ev) { UI.env.className = 'xp-env ' + ev.cls; (UI.envB || UI.env.querySelector('b')).textContent = ev.name + (ev.sec ? ' ' + ev.sec + 's' : ''); (UI.envSmall || UI.env.querySelector('small')).textContent = ev.tip; }
    }
  }
  // 伤害数字（DOM 池）
  var NUMS = [], numI = 0, tv = null;
  function num(x, y, z, text, cls) {
    if (!UI.nums) return;
    if (!NUMS.length) for (var i = 0; i < 40; i++) { var s = el('span'); s.hidden = true; UI.nums.appendChild(s); NUMS.push({ el: s, t: 0, life: 0, op: '' }); }
    var n = NUMS[numI++ % NUMS.length];
    n.x = x + (Math.random() - 0.5) * 0.4; n.y = y; n.z = z; n.t = 0; n.life = cls === 'gold' || cls === 'big' ? 1.0 : 0.7; n.op = '';
    n.el.className = 'xp-num ' + (cls || ''); n.el.textContent = text; n.el.style.opacity = '1'; n.el.hidden = false;
  }
  function worldUi(dt) {
    if (!tv) tv = new T.Vector3();
    var w = (S && S.vw) || innerWidth, h = (S && S.vh) || innerHeight;
    for (var i = 0; i < NUMS.length; i++) {
      var n = NUMS[i]; if (n.el.hidden) continue;
      n.t += dt || 0.016; if (n.t > n.life) { n.el.hidden = true; continue; }
      tv.set(n.x, n.y + n.t * 1.4, n.z).project(S.cam);
      var k = n.t / n.life, sc = k < 0.15 ? 0.6 + k / 0.15 * 0.7 : 1.3 - Math.min(0.3, (k - 0.15) * 1.2);
      n.el.style.transform = 'translate3d(' + ((tv.x + 1) * 0.5 * w).toFixed(1) + 'px,' + ((1 - tv.y) * 0.5 * h).toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + sc.toFixed(2) + ')';
      var op = k > 0.7 ? ((1 - k) / 0.3).toFixed(2) : '1';
      if (n.op !== op) { n.op = op; n.el.style.opacity = op; }
    }
  }
  var toastT = 0;
  function toast(t) { if (!UI.toast) return; UI.toast.textContent = t; UI.toast.hidden = false; retrig(UI.toast, 'in', 'in2'); clearTimeout(toastT); toastT = setTimeout(function () { UI.toast.hidden = true; }, 2600); }
  var bannerT = 0;
  function banner(title, sub) {
    UI.banner.innerHTML = '<b>' + esc(title) + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '');
    UI.banner.hidden = false; retrig(UI.banner, 'in', 'in2');
    clearTimeout(bannerT); bannerT = setTimeout(function () { UI.banner.hidden = true; }, 2200);
  }
  var perfT = 0;
  function perfect(text) {
    UI.perfect.textContent = text; UI.perfect.hidden = false; retrig(UI.perfect, 'in', 'in2');
    clearTimeout(perfT); perfT = setTimeout(function () { UI.perfect.hidden = true; }, 1300);
  }
  function hurtFx() { retrig(UI.hurt, 'in', 'in2'); try { H.vibrate(25); } catch (e) {} }
  function bossUi(b, first) {
    if (!b) { UI.boss.hidden = true; UI.hud.classList.remove('has-boss'); return; }
    if (first) {
      UI.boss.hidden = false; UI.hud.classList.add('has-boss');
      UI.bossname.textContent = b.BC.name;
      UI.phase.innerHTML = b.BC.phaseNames.map(function (n, i) { return '<i data-i="' + i + '" title="' + esc(n) + '"></i>'; }).join('');
      lastHud.bHp = ''; lastHud.bSt = ''; lastHud.bBrk = null; lastHud.bArm = null; lastHud.bPh = -1;
    }
    var hpR = clamp(b.hp / Math.max(1, b.max), 0, 1).toFixed(3);
    if (lastHud.bHp !== hpR) {
      lastHud.bHp = hpR;
      var sx = 'scaleX(' + hpR + ')';
      UI.bosshp.style.transform = sx; UI.bosshp2.style.transform = sx;
    }
    var stR = (b.broken > 0 ? 1 : clamp(b.stag / Math.max(1, b.stagMax), 0, 1)).toFixed(3);
    if (lastHud.bSt !== stR) { lastHud.bSt = stR; UI.stag.style.transform = 'scaleX(' + stR + ')'; }
    var brk = b.broken > 0, arm = !!b.armor;
    if (lastHud.bBrk !== brk) { lastHud.bBrk = brk; UI.boss.classList.toggle('broken', brk); }
    if (lastHud.bArm !== arm) { lastHud.bArm = arm; UI.boss.classList.toggle('armor', arm); }
    if (lastHud.bPh !== b.phase) {
      lastHud.bPh = b.phase;
      var pi = UI.phase.children; for (var i = 0; i < pi.length; i++) pi[i].classList.toggle('on', i <= b.phase);
    }
    if (b.dead) { UI.boss.hidden = true; UI.hud.classList.remove('has-boss'); }
  }
  function waveUi(wv) { UI.wavename.textContent = wv.name; if (B && B.stage && B.stage.type === 'boss') return; banner(wv.name.split(' · ')[0], wv.name.split(' · ')[1] || ''); }

  // ------------------------------------------------------------ 徽章架（点一个看说明，再点另一个交换位置；待放的徽章点架子上的位置替换）
  function rackUi() {
    if (!UI.rack || !LS) return;
    var html = '';
    for (var i = 0; i < LK.RACK; i++) {
      var b = LS.rack[i];
      html += '<button type="button" class="xp-badge' + (b ? '' : ' empty') + (UI.sel === i ? ' sel' : '') + '" data-xc="slot:' + i + '" data-i="' + i + '">' +
        (b ? LK.badgeSvg(b.id) + (b.stack ? '<em>' + b.stack + '</em>' : '') : '<i></i>') + '</button>';
    }
    UI.rack.innerHTML = html;
    if (LS.pending) { UI.pending.hidden = false; UI.pending.innerHTML = '<button type="button" class="xp-badge new" data-xc="pending">' + LK.badgeSvg(LS.pending.id) + '</button><small>新徽章：点架子上的位置换上，或点它丢掉</small>'; }
    else UI.pending.hidden = true;
  }
  function badgeTip(id, extra) {
    var D = LK.BADGES[id]; if (!D) return;
    UI.tip.innerHTML = '<b>' + esc(D.name) + '</b><small>' + esc(D.tip) + '</small>' + (extra ? '<em>' + esc(extra) + '</em>' : '');
    UI.tip.hidden = false; clearTimeout(UI.tipT); UI.tipT = setTimeout(function () { UI.tip.hidden = true; }, 3200);
  }
  function slotClick(i) {
    if (LS.pending) { var old = LK.placePending(LS, i); UI.sel = null; rackUi(); badgeTip(LS.rack[i].id, old ? '换下了 ' + LK.BADGES[old.id].name : '放好了'); sfx('gem'); return; }
    if (UI.sel == null) { if (LS.rack[i]) { UI.sel = i; badgeTip(LS.rack[i].id, '再点另一个位置可以交换顺序'); } rackUi(); return; }
    if (UI.sel === i) { UI.sel = null; rackUi(); return; }
    LK.swap(LS, UI.sel, i); UI.sel = null; rackUi(); sfx('slash');
  }
  function gainBadge(id, x, z) {
    var slot = LK.addBadge(LS, id);
    var D = LK.BADGES[id];
    toast('获得徽章「' + D.name + '」' + (slot < 0 ? '：架子满了，点一个位置替换' : ''));
    if (S && x != null) S.F.burst(x, 1.2, z, { n: 14, colors: [0xffd76a, 0xffffff], shape: 'star', speed: 4, up: 5, size: 0.5 });
    var rec = PF.load(); PF.rogue(rec).seen.badges[id] = 1; PF.save(rec);
    rackUi(); sfx('awaken');
  }

  // ------------------------------------------------------------ 幸运发条：摇奖 → 徽章依次跳动 → 威力 × 倍率滚雪球 → 星运爆发（不暂停战斗）
  function symImg(sym) {
    var s = LK.SYMBOLS[sym]; if (!s) return '';
    if (s.img === 'moon') return LK.moonSvg;
    return '<img src="./' + s.img + '" alt="">';
  }
  function startSpin(golden) {
    if (!B || !LS || B.over) return;
    UI.spinning = true;
    var enemies = 0; B.enemies.forEach(function (e) { if (!e.dead && Math.hypot(e.x - B.p.x, e.z - B.p.z) < 11) enemies++; });
    var res = LK.spin(LS, Object.assign({ golden: golden, enemies: enemies, astral: B.astral }, MECH ? MECH.spinOpts() : {}));
    rackUi();
    var box = UI.reels;
    box.className = 'xp-reels' + (golden ? ' gold' : '');
    box.innerHTML = '<div class="xp-reelrow">' + [0, 1, 2].map(function (i) { return '<div class="xp-reel" data-i="' + i + '"><div class="xp-strip">' + Object.keys(LS.pool).concat(Object.keys(LS.pool)).map(symImg).join('') + '</div></div>'; }).join('') + '</div>' +
      '<div class="xp-calc"><span class="xp-base">0</span><i>×</i><span class="xp-mult">1</span><b class="xp-pow"></b></div>' + (golden ? '<div class="xp-goldtag">黄金摇奖</div>' : '');
    box.hidden = false; box.classList.remove('out'); retrig(box, 'in', 'in2');
    var baseEl = box.querySelector('.xp-base'), multEl = box.querySelector('.xp-mult'), powEl = box.querySelector('.xp-pow');
    var t = 0, step = 0, semis = 0, steps = res.steps.slice();
    function at(ms, fn) { setTimeout(function () { if (!B || !on) return; try { fn(); } catch (e) {} }, ms); }
    tone(330, 0.5, 'square', 0.02, 660);
    // 转轮依次停下
    res.reels.forEach(function (r, i) {
      at(280 + i * 200, function () {
        var reel = box.querySelector('.xp-reel[data-i="' + i + '"]');
        if (reel) { reel.innerHTML = '<div class="xp-sym' + (r.gold ? ' gold' : '') + '">' + symImg(r.sym) + '</div>'; reel.classList.add('stop'); }
        tone(523 * Math.pow(2, i * 4 / 12), 0.08, 'triangle', 0.05);
      });
    });
    t = 280 + 3 * 200;
    var gap = 170;
    steps.forEach(function (s) {
      if (s.t === 'reel') { at(t - 450 + s.i * 200, function () { baseEl.textContent = s.base; multEl.textContent = s.mult.toFixed(1).replace(/\.0$/, ''); }); return; }
      var myT = t; t += gap; gap = Math.max(70, gap * 0.9);
      at(myT, function () {
        semis++;
        tone(523 * Math.pow(2, semis / 12), 0.09, 'triangle', 0.05 + Math.min(0.04, semis * 0.004));
        baseEl.textContent = Math.round(s.base); multEl.textContent = (Math.round(s.mult * 10) / 10).toString();
        if (s.t === 'badge' || s.t === 'devour') {
          var slot = UI.rack.querySelector('[data-i="' + s.i + '"]');
          if (slot) { retrig(slot, 'jump', 'jump2'); floatTag(slot, s); }
          if (s.t === 'devour') { var eaten = UI.rack.querySelector('[data-i="' + s.j + '"]'); if (eaten) eaten.classList.add('eaten'); }
        }
        if (s.op === 'base' || s.t === 'reel') retrig(baseEl, 'bump', 'bump2'); else retrig(multEl, 'bump', 'bump2');
        if (s.t === 'combo') { box.classList.add(s.kind); }
      });
    });
    at(t + 120, function () {
      powEl.textContent = '= ' + res.power; powEl.classList.add('in');
      tone(523 * Math.pow(2, (semis + 4) / 12), 0.35, 'triangle', 0.09); tone(523 * Math.pow(2, (semis + 7) / 12), 0.4, 'triangle', 0.07, 0, 0.06);
      if (res.power >= 600 || golden) voice(res.power >= 1500 ? 'amazing' : 'combo', 0.7);
      B.luckBurst(res.power, golden);
    });
    at(t + 1200, function () { box.classList.remove('in', 'in2'); box.classList.add('out'); rackUi(); });
    at(t + 1500, function () { box.hidden = true; UI.spinning = false; });
  }
  function floatTag(slot, s) {
    var tag = el('i', 'xp-tag ' + (s.op === 'base' ? 'b' : 'm'));
    tag.textContent = s.t === 'devour' ? '吃掉 ' + s.name : s.op === 'base' ? '+' + Math.round(s.v) : s.op === 'madd' ? '+' + (Math.round(s.v * 10) / 10) + ' 倍' : s.op === 'mmul' ? '×' + (Math.round(s.v * 100) / 100) : s.op === 'retrig' ? '再来一次！' : '';
    if (s.note) tag.textContent += ' ' + s.note;
    slot.appendChild(tag); setTimeout(function () { if (tag.parentNode) tag.parentNode.removeChild(tag); }, 900);
  }
  function burstFx(x, z, r, golden) {
    var F = S.F;
    F.ring(x, z, r, golden ? 0xffd76a : 0xfff2a8, 0.6, 0.5); F.ring(x, z, r * 0.6, 0xffffff, 0.45, 0.6);
    F.burst(x, 1.2, z, { n: golden ? 50 : 30, colors: [0xffd76a, 0xff9fbf, 0x9fe3ff, 0xffffff], shapes: ['star', 'candy', 'spark'], speed: 12, up: 5, size: 0.6, life: 0.9 });
    if (B && B.astral) F.burst(x, 2.5, z, { n: 20, colors: [B.VAR[0], B.VAR[1], 0xffffff], shape: 'star', speed: 6, up: 6, size: 0.5, life: 1.1 });
    retrig(UI.vig, 'gold', 'gold2');
  }

  // ------------------------------------------------------------ 升级卡（三选一，选卡时战斗停住）
  var SCHOOL_ICON = {
    crescent: '<path d="M40 12a22 22 0 1 0 12 36a17 17 0 1 1-12-36z" fill="#ffd76a" stroke="#b9861d" stroke-width="2.5"/>',
    frost: '<g stroke="#5ab0de" stroke-width="4" stroke-linecap="round"><path d="M32 10v44M13 21l38 22M13 43l38-22"/></g><circle cx="32" cy="32" r="6" fill="#dff6ff" stroke="#5ab0de" stroke-width="2"/>',
    spark: '<path d="M36 8L16 36h14l-4 20 22-30H34z" fill="#fff27a" stroke="#c9a31d" stroke-width="2.5" stroke-linejoin="round"/>',
    nebula: '<circle cx="32" cy="32" r="20" fill="#c3a6ff"/><path d="M32 32m-14 0a14 6 30 1 0 28 0a14 6 30 1 0-28 0" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="32" cy="32" r="5" fill="#4b2a7a"/>',
    petal: '<g fill="#ffb3cf" stroke="#d6709a" stroke-width="2"><ellipse cx="32" cy="18" rx="7" ry="11"/><ellipse cx="46" cy="32" rx="11" ry="7"/><ellipse cx="32" cy="46" rx="7" ry="11"/><ellipse cx="18" cy="32" rx="11" ry="7"/></g><circle cx="32" cy="32" r="5" fill="#ffe07a"/>'
  };
  var KIND_ICON = {
    relic: '<path d="M32 8l8 16 18 2-13 12 4 18-17-9-17 9 4-18L6 26l18-2z" fill="#ffe39a" stroke="#c99a2a" stroke-width="2.5" stroke-linejoin="round"/>',
    mod: '<circle cx="32" cy="32" r="18" fill="#ffd9a8" stroke="#b9773f" stroke-width="3"/><path d="M32 18v28M18 32h28" stroke="#b9773f" stroke-width="4" stroke-linecap="round"/>',
    badge: '<circle cx="32" cy="30" r="16" fill="#ffd76a" stroke="#c99a2a" stroke-width="3"/><path d="M22 44l-4 14 14-6 14 6-4-14" fill="#ff9fbf" stroke="#d6709a" stroke-width="2"/>',
    simplify: '<rect x="12" y="16" width="40" height="32" rx="8" fill="#e8f3ff" stroke="#6aa8d8" stroke-width="3"/><path d="M22 32h20" stroke="#d6709a" stroke-width="5" stroke-linecap="round"/>',
    heal: '<path d="M32 52C8 36 14 14 32 24c18-10 24 12 0 28z" fill="#ff8fb6" stroke="#d6709a" stroke-width="2.5"/>'
  };
  // 0.10.184 卡牌稀有度：0 普通（白）1 稀有（蓝）2 史诗（紫 · 扫光）3 传说（金框 · 闪星 · 呼吸光）4 觉醒（彩虹镭射 · 星爆）
  var TIER_NAME = ['普通', '稀有', '史诗', '传说', '觉醒！'];
  function cardHtml(o, i) {
    var tier = o.tier | 0;
    var S2 = C.schools, title = '', sub = '', body = '', color = '#ffe39a', icon = KIND_ICON[o.kind] || '', tag = '', top = '';
    if (o.kind === 'school') {
      var sc = S2[o.id]; title = sc.name; color = sc.color; icon = SCHOOL_ICON[o.id];
      if (o.id === 'petal' && B.keeper) title = '森灵叶刃';
      if (B.astral && (o.id === 'crescent' || o.id === 'nebula')) tag = '<i class="xp-astral">星月彩蛋</i>';
      sub = o.bless ? '祝福 · 直升 Lv ' + o.lv : o.lv === 1 ? '新流派' : 'Lv ' + (o.lv - 1) + ' → ' + o.lv;
      body = sc.lv[o.lv - 1] + (o.lv === 5 ? '。再拿到「' + C.relics[sc.relic].name + '」就能觉醒：' + sc.super : '');
    } else if (o.kind === 'relic') {
      var R = C.relics[o.id], sc2 = S2[o.school]; title = R.name; color = sc2.color; sub = '信物';
      body = B.skills[o.school] >= 5 ? '马上觉醒「' + sc2.super + '」：' + sc2.awake : '「' + sc2.name + '」升满 5 级时自动觉醒「' + sc2.super + '」';
    } else if (o.kind === 'mod') { title = o.mod.name; sub = C.weapons[RUN.wi].name + ' 改造'; body = o.mod.tip; color = C.weapons[RUN.wi].hue; }
    else if (o.kind === 'super') { var SPn = String(o.sup.name).split(' · '); title = '超武 · ' + SPn[0]; sub = SPn[1] || '超武'; body = o.sup.tip; color = '#ffd76a'; }
    else if (o.kind === 'badge') {
      var BD = LK.BADGES[o.badge];
      if (BD) { title = BD.name; sub = '徽章'; body = BD.tip; color = BD.tint || color; top = LK.badgeSvg(o.badge); }
      else { title = '随机徽章'; sub = '徽章架'; body = '马上拿到一枚徽章，放进徽章架参加星运结算'; }
    }
    else if (o.kind === 'simplify') { title = '精简发条'; sub = '幸运发条'; body = '去掉转轮里最便宜的一种符号，更容易出对子和三连'; }
    else { title = '野餐点心'; sub = '回血'; body = '马上回复 35% 生命'; }
    // 0.10.186 羁绊 / 觉醒提示：手里已经有另一半时，卡面直接写出来
    var syn = '', hot = false;
    if (o.kind === 'school') {
      var rl = C.relics[S2[o.id].relic];
      if (B.relics[S2[o.id].relic]) { hot = o.lv >= 5; syn = hot ? '已持有「' + rl.name + '」，再选此卡即可觉醒超武！' : '已持有「' + rl.name + '」，练到 5 级就觉醒'; }
      else if (o.lv >= 5) syn = '满级后拿到「' + rl.name + '」即可觉醒';
      if (o.bless) { syn = '开局祝福：直接升到 ' + o.lv + ' 级'; hot = true; }
    } else if (o.kind === 'relic') {
      var lvH = B.skills[o.school] | 0;
      if (lvH >= 5) { hot = true; syn = '已持有「' + S2[o.school].name + '」Lv5，再选此卡即可觉醒超武！'; }
      else if (lvH) syn = '已持有「' + S2[o.school].name + '」Lv' + lvH + '，满 5 级即觉醒';
    }
    if (syn) tag += '<i class="xp-syn' + (hot ? ' hot' : '') + '">' + esc(syn) + '</i>';
    var pips = o.kind === 'school' ? '<div class="xp-pips">' + [1, 2, 3, 4, 5].map(function (k) { return '<i class="' + (k < o.lv ? 'on' : k === o.lv ? 'new' : '') + '"></i>'; }).join('') + '</div>' : '';
    var fx = tier >= 2 ? '<i class="xp-foil"></i>' : '';
    if (tier >= 3) fx += '<i class="xp-spk s1"></i><i class="xp-spk s2"></i><i class="xp-spk s3"></i><i class="xp-spk s4"></i>';
    if (tier >= 4) fx += '<i class="xp-burst"></i>';
    return '<button type="button" class="xp-card k-' + o.kind + ' t' + tier + '" data-xc="card:' + i + '" style="--c:' + color + ';--i:' + i + '">' + fx +
      '<em class="xp-tier">' + TIER_NAME[tier] + '</em>' +
      '<span class="xp-cardtop">' + (top || '<svg viewBox="0 0 64 64">' + icon + '</svg>') + '</span>' + tag +
      '<small>' + esc(sub) + '</small><b>' + esc(title) + '</b>' + pips + '<p>' + esc(body) + '</p><kbd>' + (i + 1) + '</kbd></button>';
  }
  // opt：extra（不是升级给的，不扣待升级数）、rare（只出稀有以上）、train（营火修炼：只出已学流派）、title / sub、after（选完回调）
  function openCards(opt) {
    if (!B) return;
    opt = opt || {};
    if (UI.cardsOpen) {
      if (opt.after) {
        var prevAfter = UI.cardAfter, nextAfter = opt.after;
        UI.cardAfter = function () { if (prevAfter) prevAfter(); nextAfter(); };
      }
      return;
    }
    if (!opt.extra) B.pendingLv = Math.max(0, B.pendingLv - 1);
    var opts;
    if (opt.train) {
      opts = Object.keys(B.skills).filter(function (k) { return B.skills[k] < 5; }).map(function (k) { var o = { kind: 'school', id: k, lv: B.skills[k] + 1 }; o.tier = B.tierOf(o); return o; });
      if (!opts.length) opts = B.cardOptions({ rare: true });
    } else if (opt.force) opts = opt.force.map(function (o) { o = Object.assign({}, o); if (o.tier == null) o.tier = B.tierOf(o); return o; });   // 只给检查用
    else opts = B.cardOptions({ rare: !!opt.rare });
    if (!opts || !opts.length) {
      if (opt.after) setTimeout(function () { if (on && B) opt.after(); }, 0);
      return;
    }
    // 徽章卡：先定好是哪一枚，卡面直接写名字和效果，稀有度跟着徽章走
    opts.forEach(function (o) { if (o.kind === 'badge') { if (!o.badge) o.badge = LK.roll(LS, Math.random, { astral: B.astral }); o.tier = [1, 2, 3][(LK.BADGES[o.badge] || {}).tier | 0]; } });
    UI.cardOpts = opts; UI.cardsOpen = true; UI.cardAfter = opt.after || null;
    UI.cardTrain = !!opt.train || !!opt.force; UI.cardOptMeta = { rare: opt.rare, title: opt.title, sub: opt.sub };
    B.p.hold = false;
    var best = 0; opts.forEach(function (o) { best = Math.max(best, o.tier | 0); });
    UI.modal.className = 'xp-modal cards best' + best; UI.modal.hidden = false;
    var head = opt.title ? '<b>' + esc(opt.title) + '</b><small>' + esc(opt.sub || '选一张') + '</small>' : '<b>升级啦！Lv ' + B.level + '</b><small>选一张，样子会马上变</small>';
    UI.modal.innerHTML = '<div class="xp-cardhead">' + head + '</div><div class="xp-cards">' + opts.map(cardHtml).join('') + '</div>' + refreshLine();
    // 声音跟着最好的那张走：传说 / 觉醒多一串上行琶音
    if (SFX()) SFX().play('levelup', best);
    else {
      voice(best >= 3 ? 'amazing' : 'upgrade', 0.5); tone(784, 0.15, 'triangle', 0.06); tone(1046, 0.2, 'triangle', 0.06, 0, 0.1);
      if (best >= 2) tone(1318, 0.25, 'triangle', 0.05, 0, 0.22);
      if (best >= 3) { tone(1568, 0.3, 'sine', 0.06, 0, 0.36); tone(2093, 0.45, 'sine', 0.05, 0, 0.5); }
      if (best >= 4) sfx('awaken');
    }
    if (UI.autoPick) setTimeout(function () { pickCard(Math.floor(Math.random() * UI.cardOpts.length)); }, 400);   // 只给检查用（debug.autoPick）
    else if (autoPickOn() && !opt.train) {   // 星耀卡自动选卡：挑稀有度最高的那张，停 0.9 秒让人看得见
      var bi = 0; opts.forEach(function (o, i) { if ((o.tier | 0) > (opts[bi].tier | 0)) bi = i; });
      var mine = opts;
      setTimeout(function () { if (UI.cardsOpen && UI.cardOpts === mine) pickCard(bi); }, 900);
    }
  }
  function pickCard(i) {
    if (!UI.cardsOpen || !UI.cardOpts || !UI.cardOpts[i]) return;
    var o = UI.cardOpts[i], after = UI.cardAfter;
    UI.cardsOpen = false; UI.cardAfter = null; UI.modal.hidden = true; UI.modal.innerHTML = '';
    var aw = B.takeCard(o);
    if (SFX()) SFX().play('card', o.tier | 0);   // 0.10.197 选卡的“叮”，稀有度越高越亮
    if (o.bless) for (var bi = (B.skills[o.id] | 0); bi < o.lv; bi++) aw = B.takeCard({ kind: 'school', id: o.id }) || aw;   // 开局祝福：一次升到位
    if (o.kind === 'badge') gainBadge(o.badge || LK.roll(LS, Math.random, { astral: B.astral }));
    if (after) setTimeout(function () { if (on && B) after(); }, 60);
    if (o.kind === 'simplify') { var gone = LK.simplify(LS); toast(gone ? '转轮去掉了「' + LK.SYMBOLS[gone].name + '」' : '符号已经够精简了'); }
    if (o.kind === 'school') { var rec = PF.load(); PF.rogue(rec).seen.schools[o.id] = 1; PF.save(rec); }
    if (aw) { banner('超武觉醒！', C.schools[aw].super + ' · ' + C.schools[aw].awake); voice('amazing', 0.8); var rec2 = PF.load(); PF.rogue(rec2).seen.awaken[aw] = 1; PF.save(rec2); }
    lastT = 0;
  }

  // ------------------------------------------------------------ 宠物飞扑（打崩 Boss 失衡条）
  function petStrike(b) {
    var id = RUN.pet, name = '小星灵', g = null;
    try { if (id && window.NaiwaPets) { var pm = NaiwaPets.petModel(id); g = pm && (pm.isObject3D ? pm : pm.root) || null; name = (NaiwaPets.species(id) || {}).name || name; } } catch (e) { g = null; }
    if (!g) {   // 没有宠物：一颗会飞的星星
      var sh = new T.Shape(); for (var i = 0; i < 10; i++) { var r = i % 2 ? 0.45 : 1, a = i / 10 * Math.PI * 2 + Math.PI / 2; if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      g = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 }), new T.MeshToonMaterial({ color: 0xffd24a, emissive: 0x6a4a00 }));
      g.userData.own = true;
    }
    var holder = new T.Group(); holder.add(g); S.scene.add(holder);
    g.updateMatrixWorld(true);
    var box = new T.Box3().setFromObject(g), h = Math.max(0.2, box.max.y - box.min.y); holder.scale.setScalar(2.2 / h);
    S.pet = { g: holder, t: 0, x0: B.p.x - 6, z0: B.p.z + 4, x1: b.x, z1: b.z, hit: false, own: g.userData.own ? g : null };
    banner(name + ' · 飞扑连携！', bossName(b) + '失衡了，趁现在猛攻');
    voice('nice', 0.8);
  }
  function updatePet(dt) {
    var P = S && S.pet; if (!P || !dt) return;
    P.t += dt;
    var k = Math.min(1, P.t / 0.75);
    if (!P.hit) {
      P.g.position.set(P.x0 + (P.x1 - P.x0) * k, Math.sin(k * Math.PI) * 7 + (1 - k) * 2, P.z0 + (P.z1 - P.z0) * k);
      P.g.rotation.set(-k * Math.PI * 2, Math.atan2(P.x1 - P.x0, P.z1 - P.z0), 0);
      S.F.burst(P.g.position.x, P.g.position.y, P.g.position.z, { n: 2, colors: [0xffd76a, 0xffffff], shape: 'star', speed: 0.5, up: 0, grav: 0, size: 0.5, life: 0.4 });
      if (k >= 1) { P.hit = true; P.t = 0; if (B) B.petHit(P.x1, P.z1); }
    } else {
      var k2 = Math.min(1, P.t / 0.9);
      P.g.position.set(P.x1 + k2 * 3, Math.sin(k2 * Math.PI) * 3 + 0.5 * (1 - k2), P.z1 + k2 * 2);
      P.g.rotation.set(0, P.g.rotation.y + dt * 8, 0);
      if (k2 >= 1) { S.scene.remove(P.g); if (P.own) { P.own.geometry.dispose(); P.own.material.dispose(); } S.pet = null; }
    }
  }

  // ------------------------------------------------------------ 暂停
  function togglePause(force) {
    if (mode !== 'run' || !B || B.over || UI.cardsOpen) return;
    UI.paused = force != null ? force : !UI.paused;
    if (!UI.paused) { UI.modal.hidden = true; lastT = 0; return; }
    var sk = Object.keys(B.skills).map(function (k) { return '<i style="--c:' + C.schools[k].color + '">' + esc(C.schools[k].name) + ' Lv' + B.skills[k] + (B.awake[k] ? ' · 觉醒' : '') + '</i>'; }).join('') || '<i>还没有流派</i>';
    UI.modal.className = 'xp-modal pause'; UI.modal.hidden = false;
    // 0.10.186 觉醒图鉴：每个流派离超武还差什么
    var codex = Object.keys(C.schools).map(function (k) {
      var sc = C.schools[k], lv = B.skills[k] | 0, rl = !!B.relics[sc.relic], aw = !!B.awake[k];
      var need = aw ? '已觉醒' : lv >= 5 && !rl ? '差信物「' + C.relics[sc.relic].name + '」' : rl && lv < 5 ? '差 ' + (5 - lv) + ' 级' : lv ? '差 ' + (5 - lv) + ' 级 + 信物' : '还没学';
      return '<div class="xp-cx' + (aw ? ' aw' : lv || rl ? ' on' : '') + '" style="--c:' + sc.color + '"><b>' + esc(sc.name) + '</b><span class="xp-cxbar"><em style="width:' + (aw ? 100 : (Math.min(5, lv) / 5 * 80 + (rl ? 20 : 0))) + '%"></em></span><small>' + esc(sc.super) + ' · ' + esc(need) + '</small></div>';
    }).join('');
    var ms = MECH ? MECH.state() : { mechs: {}, bonds: {} }, FC = FG ? FG.cfg : { mechs: {} };
    var mechList = Object.keys(ms.mechs || {}).filter(function (m) { return FC.mechs[m]; }).map(function (m) { return '<i class="gold" title="' + esc(FC.mechs[m].tip) + '">✦ ' + esc(FC.mechs[m].name) + '</i>'; }).join('');
    var BDN = (C.squad || {}).bonds || {}, bondList = ((ms.bonds || {}).list || []).map(function (k) { return '<i class="warm">' + esc(BDN[k].name) + '</i>'; }).join('');
    UI.modal.innerHTML = '<div class="xp-sheet"><b class="xp-h">休息一下</b>' +
      '<div class="xp-chips">' + sk + '</div>' +
      '<div class="xp-ptitle">觉醒图鉴</div><div class="xp-codex">' + codex + '</div>' +
      (mechList || bondList ? '<div class="xp-ptitle">神装机制 · 助战羁绊</div><div class="xp-chips">' + mechList + bondList + '</div>' : '') +
      '<p class="xp-note">已打倒 ' + B.kills + ' 只 · ' + fmt(B.t) + ' · 星运最高 ' + B.maxPower + '</p>' +
      '<div class="xp-row"><button type="button" class="xp-btn ghost" data-xc="quit">先回去（带走 ' + Math.round(C.reward.keepOnLose * 100) + '% 收获）</button><button type="button" class="xp-btn" data-xc="resume">继续探险</button></div></div>';
  }

  // ------------------------------------------------------------ 0.10.187 经济：首领战复活、刷新升级卡、特权卡（2 倍速 / 自动选卡）
  var ECO = function () { return window.NaiwaEconomy || null; };
  // 0.10.205 复活三选一：免费（看广告，每天 1 次）/ 60 星砂 / ¥6 奇迹复活包（满血 + 全屏震波破盾 + 100 星砂）。任何一次首领战倒下都一样给，不看血量和掉落。
  var REV_KEY = 'naiwa-revive-v1';
  function freeReviveLeft() { try { var o = JSON.parse(localStorage.getItem(REV_KEY) || '{}'); return o.day === (H && H.day ? H.day() : '') ? 0 : 1; } catch (e) { return 1; } }
  function useFreeRevive() { try { localStorage.setItem(REV_KEY, JSON.stringify({ day: H && H.day ? H.day() : '' })); } catch (e) {} }
  function reviveUi(cb) {
    var E = ECO();
    if (!E || !RUN || RUN.special || !B) { cb(false); return; }
    var cost = E.cfg.exp.revive.sand, plan = E.sandPlan(cost);
    UI.paused = true; UI.reviveCb = cb;
    UI.modal.className = 'xp-modal pause revive'; UI.modal.hidden = false;
    var webMode = !!window.__NAIWA_WEB_EDITION__;
    var SHp = window.NaiwaShop, free = !webMode && freeReviveLeft() && SHp && SHp.canAd && SHp.canAd(), pk = E.product('naiwa.revive6'), iap = !webMode && SHp && SHp.info && (SHp.info() || {}).iap;
    var btn = plan.ok && !plan.dia ? '<button type="button" class="xp-btn" data-xc="revive">' + E.ico('sand', 18) + ' ' + cost + ' 星砂复活</button>'
      : plan.ok ? '<button type="button" class="xp-btn" data-xc="revivedia">' + E.ico('sand', 18) + ' 星砂 + ' + E.ico('dia', 18) + plan.dia + ' 星钻复活</button>'
      : webMode ? '<button type="button" class="xp-btn" disabled>' + E.ico('sand', 18) + ' 星砂不足</button>'
      : '<button type="button" class="xp-btn" data-xc="revivedia">' + E.ico('dia', 18) + ' 补星钻复活</button>';
    UI.modal.innerHTML = '<div class="xp-sheet"><b class="xp-h">' + esc(bossName()) + '把奶蛙打倒了！</b>' +
      '<p class="xp-note">用 ' + cost + ' 星砂原地复活（回复 60% 生命、无敌 2.5 秒），这一局只能用一次。' + (plan.ok ? '' : webMode ? ('<br>星砂还差 ' + plan.short + '。') : '<br>星砂不够：还差 ' + plan.short + '，可用虹彩星钻按 1:' + E.cfg.diaPerSand + ' 补上。') + '</p>' +
      '<div class="xp-row"><button type="button" class="xp-btn ghost" data-xc="nrevive">不用了，去结算</button>' + btn + '</div>' +
      ((free || (pk && iap)) ? '<div class="xp-row xp-rev2">' + (free ? '<button type="button" class="xp-btn ghost" data-xc="revivead">免费复活（看一段广告，今天还剩 1 次）</button>' : '') +
        (pk && iap ? '<button type="button" class="xp-btn gold" data-xc="revivepay">' + esc(pk.price) + ' 奇迹复活包<small>满血 + 全屏震波破盾 + 100 星砂</small></button>' : '') + '</div>' : '') + '</div>';
    sfx('hurt');
  }
  function reviveAnswer(k) {
    var cb = UI.reviveCb; if (!cb) return;
    var E = ECO();
    var done = function (ok) { UI.reviveCb = null; UI.paused = false; UI.modal.hidden = true; UI.modal.innerHTML = ''; lastT = 0; cb(ok); };
    if (k === 'nrevive') { done(false); return; }
    if (k === 'revivead') { var SHa = window.NaiwaShop; if (!SHa || !SHa.ad) return; SHa.ad('revive').then(function (r) { if (r && r.ok) { useFreeRevive(); sfx('awaken'); done(true); } else toast('看完整段广告才能复活'); }); return; }
    if (k === 'revivepay') { var SHb = window.NaiwaShop; if (!SHb || !SHb.buy) return; SHb.buy('naiwa.revive6').then(function (r) { if (r && r.ok) { B.reviveBoom = true; sfx('awaken'); voice('amazing', 0.8); done(true); } }); return; }
    var r = E.spendSand(E.cfg.exp.revive.sand, 'revive', k === 'revivedia');
    if (r.ok) { sfx('awaken'); voice('amazing', 0.7); done(true); return; }
    if (r.why === 'needDia' && r.plan && !window.__NAIWA_WEB_EDITION__) {
      var confirmBtn = UI.modal.querySelector('[data-xc="revive"]');
      if (confirmBtn) {
        confirmBtn.setAttribute('data-xc', 'revivedia');
        confirmBtn.innerHTML = '确认用 ' + E.ico('dia', 16) + r.plan.dia + ' 星钻补齐并复活';
      }
      toast('星砂不足，再点一次确认花费 ' + r.plan.dia + ' 虹彩星钻补齐复活');
      return;
    }
    if (!window.__NAIWA_WEB_EDITION__ && window.NaiwaMonetize) NaiwaMonetize.needDia({ short: Math.max(1, (r.plan ? r.plan.dia : 0) - E.wallet().dia), why: '复活要 ' + E.cfg.exp.revive.sand + ' 星砂', note: '买好后再点一次复活' });
    else toast('星砂不够');
  }
  // 升级卡刷新：特权卡每局免费 3 次，之后每次 30 星砂（不够不自动用星钻，避免误点）
  function refreshLine() {
    var E = ECO(); if (!E || !RUN || RUN.special || !UI.cardsOpen || UI.cardTrain) return '';
    var free = E.perk('refresh') ? Math.max(0, E.cfg.exp.cardFree - (RUN.freeRefresh | 0)) : 0;
    return '<div class="xp-reroll"><button type="button" class="xp-btn ghost" data-xc="reroll">换一批' + (free ? '（免费 ' + free + ' 次）' : ' · ' + E.ico('sand', 16) + E.cfg.exp.refresh.sand) + '</button></div>';
  }
  function rerollCards() {
    var E = ECO(); if (!E || !UI.cardsOpen || !B) return;
    var free = E.perk('refresh') && (RUN.freeRefresh | 0) < E.cfg.exp.cardFree;
    if (free) RUN.freeRefresh = (RUN.freeRefresh | 0) + 1;
    else { var r = E.spendSand(E.cfg.exp.refresh.sand, 'refresh', false); if (!r.ok) { toast('星砂不够：换一批要 ' + E.cfg.exp.refresh.sand); return; } }
    var o = UI.cardOptMeta || {};
    UI.cardsOpen = false; UI.modal.hidden = true;
    openCards(Object.assign({}, o, { extra: true, after: UI.cardAfter }));
    sfx('swish');
  }
  function speedK() { var E = ECO(); if (mode === 'run' && RUN && RUN.trial && !RUN.trial.done) return 2; return E && mode === 'run' && RUN && !RUN.special && E.perk('speed') && E.pref('speed2') ? 2 : 1; }
  // 0.10.198 自动走位是月卡特权（月光旅人卡、星河领主卡都有）；没有经济系统的版本照旧自己走
  function autoMoveOn() { var E = ECO(); if (!E || !E.perk) return true; try { return !!E.perk('automove'); } catch (e) { return false; } }
  function autoPickOn() { var E = ECO(); return !!(E && RUN && !RUN.special && E.perk('autopick') && E.pref('autopick')); }

  // ------------------------------------------------------------ 结算（只入账一次）
  function finishUi(won) {
    if (!RUN || RUN.done) return;
    RUN.done = true;
    setTimeout(function () { if (on && mode !== 'result' && mode !== 'prep') showResult(won); }, won ? 600 : 1300);
  }
  function showResult(won) {
    if (RUN && RUN.special) { specialResult(won); return; }
    mode = 'result'; UI.paused = false;
    UI.map.hidden = true; removeCamp(); UI.cardsOpen = false; UI.cardAfter = null;
    UI.root.className = 'xp-layer result';
    var R2 = C.reward, keep = won ? 1 : R2.keepOnLose;
    // 0.10.184：热度加成（每热度 +5%，只在胜利时乘）；奇遇里捡的星砂输了也带回；第一次以某个热度通关额外送星砂
    var hb = won ? MP.heatBonus(RUN.heatSel) : 1;
    var rec0 = PF.load(), r0 = PF.rogue(rec0), ms = won && RUN.heat ? MP.milestone(RUN.heat, r0.heat.claimed) : { star: 0, got: [] };
    var gStar = 1 + ((RUN.guildBuff || {}).star || 0);   // 0.10.186 公会大锅饭「星砂」加成：只乘基础星砂
    var cm = ((RUN.ch && RUN.ch.reward) || 1) * (RUN.tower ? 1 + RUN.tower.floor * 0.12 : (diffOf(RUN.diff).reward || 1));   // 0.10.193 后面的章节奖励更多；0.10.205 难度 / 无限塔层数
    cm = Math.round(cm * 100) / 100;
    // 0.10.203 星砂节奏：开局不到 30 秒就倒下 / 退出不给星砂；热度首通的星砂改成银星铃券 + 装备宝箱（入账后发，见下）
    var shortRun = (B.t || 0) < 30, tixStar = window.NaiwaSand ? ms.star : 0;
    var gain = { cookies: Math.round(Math.min(R2.cookieCap, B.bank.cookies * keep + (won ? R2.cookieWin : 0)) * hb * cm), starSand: shortRun ? 0 : Math.round((won ? R2.starWin : R2.starLose) * hb * gStar * cm) + RUN.star + (ms.star - tixStar), crystals: won ? Math.round(R2.crystalWin * cm) : 0 };
    RUN.shortRun = shortRun;
    // 0.10.205 输了也按走过的站数带回 65% 的材料
    var mats = ['cream_cotton', 'caramel_button', 'mint_fiber'];
    var n = won ? R2.matWin[0] + Math.floor(Math.random() * (R2.matWin[1] - R2.matWin[0] + 1)) : Math.round((R2.matWin[0] + R2.matWin[1]) / 2 * Math.min(1, RUN.nodes / 6) * R2.keepOnLose);
    for (var i = 0; i < n; i++) { var m = mats[i % 3]; gain[m] = (gain[m] || 0) + 1; }
    gain.mastery = { w: RUN.wi, n: RUN.nodes };   // 0.10.192 熟练：走过几站加几
    var rec = PF.load(), r = PF.rogue(rec);
    // 0.10.186 本局掉的神装：跟奖励同一次保存（入账失败就一件都不放进去；同一局不会放两次）
    var lootNote = '';
    if (FG && RUN.loot.length && r.lastPaid !== RUN.id) {
      RUN.loot.forEach(function (it) { FG.add(rec, it); });
      var cap = FG.cfg.stashMax || 60;
      if (FG.count(rec) > cap) {
        var E0 = ECO(), gate = (E0 && E0.cfg && E0.cfg.forge && E0.cfg.forge.gateFrom != null) ? E0.cfg.forge.gateFrom : 2;
        var mergedAuto = 0;
        FG.smartPlan(rec, gate).forEach(function (pl) {
          if (E0 && E0.forgePay) {
            var fp = E0.forgePay([pl.tier]);
            if (!fp || !fp.ok) return;
          }
          FG.merge(rec, pl.ids);
          mergedAuto++;
        });
        var fo = FG.ensure(rec), eqd = {}; FG.SLOTS.forEach(function (s) { if (fo.eq[s]) eqd[fo.eq[s]] = 1; });
        var spare = Object.keys(fo.items).filter(function (k) { return !eqd[k]; }).sort(function (a, b) { return fo.items[a].tier - fo.items[b].tier || fo.items[a].at - fo.items[b].at; }), gone = 0;
        while (FG.count(rec) > cap && spare.length) { delete fo.items[spare.shift()]; gone++; }
        lootNote = '铁匠铺放满了：' + (mergedAuto ? '先自动合成了 ' + mergedAuto + ' 次基础装备' : '基础装备暂未自动合成') + (gone ? '，还多出 ' + gone + ' 件最低品质的旧装备没地方放' : '');
      }
    }
    var got = PF.payout(RUN.id, gain, rec);
    // 0.10.187 赛季通行证经验（同一局用 key 去重）
    var hasProgress = !!(won || RUN.nodes >= 1 || B.kills >= 3 || (B.t || 0) >= 25);
    if (got && !got.dup && hasProgress && ECO()) { try { ECO().addXp('expRun', 'exp:' + RUN.id); if (won) ECO().addXp('expWin', 'expw:' + RUN.id); } catch (e) {} }
    if (got && !got.dup && RUN.candy > 0 && window.NaiwaPets && NaiwaPets.creditCandy) { try { var cr = NaiwaPets.creditCandy(RUN.candy, 'exp:' + RUN.id); if (!cr || !cr.ok) RUN.candyFail = true; } catch (e) { RUN.candyFail = true; } }
    rec = PF.load(); r = PF.rogue(rec);
    r.nodes += RUN.nodes; r.events += RUN.seenEv.length;
    if (won && got && !got.dup) { if (RUN.heat > r.heat.best) { r.heat.best = RUN.heat; RUN.newHeat = true; } ms.got.forEach(function (v) { if (r.heat.claimed.indexOf(v) < 0) r.heat.claimed.push(v); }); }
    RUN.ms = got && !got.dup ? ms : { star: 0, got: [] };
    var firstCh = won && got && !got.dup && RUN.ch && !RUN.tower && r.ch.open.indexOf(RUN.ch.id) >= 0 && !((r.ch.clear || {})[RUN.ch.id] > 0);
    if (won && got && !got.dup && RUN.ch && !RUN.tower && r.ch.open.indexOf(RUN.ch.id) >= 0) { RUN.unlocked = MP.clearChapter(r, RUN.ch.id); if (RUN.unlocked) { r.ch.sel = RUN.unlocked; UI.devCh = ''; } }
    // 0.10.203 券砂分离：章节首通、热度首通发银星铃券 + 装备宝箱（去重键跟着局号 / 章节）
    RUN.tix = 0;
    if (got && !got.dup && window.NaiwaSand) {
      if (tixStar > 0) { NaiwaSand.ticket(tixStar, 'heat:' + RUN.id, 'g:box1'); RUN.tix += NaiwaSand.ticketsFor(tixStar); }
      if (firstCh) { NaiwaSand.ticket(24, 'ch:' + RUN.ch.id, 'g:box1'); RUN.tix += NaiwaSand.ticketsFor(24); }
    }
    // 0.10.205 困难 / 噩梦通关：记次数（解锁下一档）；第一次通关发银星铃券 + 更好的装备宝箱
    var dId = RUN.diff || 'normal';
    if (won && got && !got.dup && RUN.ch && !RUN.tower && (dId === 'hard' || dId === 'nightmare')) {
      var dc = r.ch.dclear[RUN.ch.id] || (r.ch.dclear[RUN.ch.id] = {}), firstD = !(dc[dId] > 0);
      dc[dId] = (dc[dId] | 0) + 1;
      if (firstD) { RUN.dFirst = dId; if (window.NaiwaSand) { var ds = dId === 'hard' ? 36 : 60; NaiwaSand.ticket(ds, 'chd:' + RUN.ch.id + ':' + dId, 'g:box2'); RUN.tix = (RUN.tix | 0) + NaiwaSand.ticketsFor(ds); } }
    }
    // 0.10.205 星渊无限塔：最高层 + 每 5 层第一次到达的里程碑（银星铃券 + 装备宝箱）
    if (RUN.tower && got && !got.dup) {
      var reach = won ? RUN.tower.floor : Math.max(0, RUN.tower.floor - 1), TM = (C.tower || {}).milestone || 5;
      if (reach > r.tower.best) { r.tower.best = reach; RUN.newFloor = true; }
      for (var mf = TM; mf <= reach; mf += TM) if (r.tower.claimed.indexOf(mf) < 0) { r.tower.claimed.push(mf); if (window.NaiwaSand) { NaiwaSand.ticket(12 * ((C.tower || {}).tickets || 2), 'tower:' + mf, 'g:box1'); RUN.tix = (RUN.tix | 0) + NaiwaSand.ticketsFor(12 * ((C.tower || {}).tickets || 2)); } }
    }
    r.runs++; if (won) { r.wins++; r.bossKills++; if (!r.bestTime || B.t < r.bestTime) { r.bestTime = Math.round(B.t); RUN.newTime = true; } } else r.deaths++;
    if (B.maxPower > r.bestPower) { r.bestPower = B.maxPower; RUN.newPower = true; }
    r.bestKills = Math.max(r.bestKills, B.kills); r.totalKills += B.kills;
    PF.save(rec);
    // 0.10.205 留存：第一次挑战第一章首领掉星纹宠蛋；奶蛙下次上线会提起这一局
    try { if (window.NaiwaRetention) NaiwaRetention.onExp({ won: won, ch: RUN.ch && RUN.ch.id, chIndex: RUN.ch ? MP.chapterIndex(RUN.ch.id) : -1, reachedBoss: !!(B.boss || B.bossDown || (B.stage && B.stage.type === 'boss')), bossName: bossName(), bossHp: B.boss && !B.boss.dead ? Math.round(B.boss.hp / B.boss.max * 100) : 0, tower: !!RUN.tower }); } catch (e) {}
    if ((RUN.newPower || RUN.newTime) && !SFX()) voice('record', 0.7);
    var G = got && !got.dup ? got : null;
    var mn = (C.gear || {}).matNames || {};
    var rows = !G ? '<p class="xp-note warn">保存没成功，这次的收获没有入账（原存档没有变化）</p>' :
      '<div class="xp-gains">' +
        '<span><img src="./assets/care/food/cookie.webp" alt=""><b>+' + G.cookies + '</b><small>饼干</small></span>' +
        '<span><img src="./star-sand.svg" alt=""><b>+' + G.starSand + '</b><small>星砂</small></span>' +
        (G.crystals ? '<span><i class="xp-crys"></i><b>+' + G.crystals + '</b><small>糖晶</small></span>' : '') +
        ['cream_cotton', 'caramel_button', 'mint_fiber'].filter(function (k) { return G[k]; }).map(function (k) { return '<span><i class="xp-mat ' + k + '"></i><b>+' + G[k] + '</b><small>' + esc(mn[k] || k) + '</small></span>'; }).join('') +
      '</div>';
    // 0.10.186 神装、奶糖、伤害构成
    if (G) {
      var lootHtml = RUN.loot.map(function (it) { var T2 = FG.cfg.tiers[it.tier]; return '<span class="xp-lootc t' + it.tier + '" style="--tc:' + T2.color + ';--tg:' + T2.glow + '">' + NaiwaExpForge.icon(it.slot, it.tier, 34) + '<b>' + esc(FG.name(it)) + '</b><small>' + esc(T2.name) + (it.mechs.length ? ' · ' + it.mechs.length + ' 条机制' : '') + '</small></span>'; }).join('');
      if (lootHtml) rows += '<div class="xp-ptitle">带回的神装 <small>已放进铁匠铺</small></div><div class="xp-loots">' + lootHtml + '</div>';
      if (RUN.candy) rows += '<p class="xp-note gold">' + (RUN.candyFail ? '奶糖 ' + RUN.candy + ' 个没存上（其他收获已入账）' : '连携处决：奶糖 +' + RUN.candy + '（宠物扭蛋用）') + '</p>';
      if (lootNote) rows += '<p class="xp-note">' + esc(lootNote) + '</p>';
    }
    rows += dpsBars();
    var aw = Object.keys(B.awake).map(function (k) { return C.schools[k].super; });
    UI.modal.className = 'xp-modal result ' + (won ? 'win' : 'lose'); UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xp-sheet">' +
      '<div class="xp-ribbon">' + (won ? '探险成功！' : '奶蛙累倒啦') + '</div>' +
      '<p class="xp-note">' + (RUN.tower ? (won ? '从星渊第 ' + RUN.tower.floor + ' 层带着收获撤离。' : '在星渊第 ' + RUN.tower.floor + ' 层倒下，带回了 ' + Math.round(R2.keepOnLose * 100) + '% 的收获。') : won ? esc(MP.bossShort(RUN.ch)) + '被打成了一地糖果。' : '带回了 ' + Math.round(R2.keepOnLose * 100) + '% 的收获和材料，下次一定！') + '</p>' +
      (!won ? diagnose() : '') +
      (!won && trialLeft() && (B.boss || (B.stage && B.stage.type === 'boss')) && !RUN.tower ? '<button type="button" class="xp-btn gold xp-trial-go" data-xc="trial">星神降临 · 60 秒满配再战一次<small>每天 1 次免费：欧泊礼装 + 超武 + 2 倍速</small></button>' : '') +
      (RUN.diff && RUN.diff !== 'normal' && !RUN.tower ? '<p class="xp-note">难度「' + esc(diffOf(RUN.diff).name) + '」' + (RUN.dFirst ? '第一次通关！银星铃券和装备宝箱已发' : '') + '</p>' : '') +
      '<div class="xp-stats">' +
        '<span><b>' + fmt(B.t) + '</b><small>用时' + (RUN.newTime ? ' · 新纪录' : '') + '</small></span>' +
        '<span><b>' + B.kills + '</b><small>打倒</small></span>' +
        '<span><b>Lv ' + B.level + '</b><small>等级</small></span>' +
        '<span><b>' + B.maxPower + '</b><small>最高星运' + (RUN.newPower ? ' · 新纪录' : '') + '</small></span>' +
        '<span><b>' + B.parries + ' / ' + B.dodges + '</b><small>弹刀 / 极限闪避</small></span>' +
        (RUN.tower ? '<span><b>' + RUN.tower.floor + (RUN.newFloor ? ' · 新纪录' : '') + '</b><small>星渊塔层数</small></span>' : '<span><b>' + RUN.nodes + ' / ' + (RUN.map ? RUN.map.rows.length : RUN.nodes) + '</b><small>走过的站</small></span>') +
        (RUN.heat ? '<span class="heat"><b>' + RUN.heat + (won ? ' · ×' + MP.heatBonus(RUN.heatSel).toFixed(2) : '') + '</b><small>热度' + (RUN.newHeat ? ' · 新纪录' : '') + '</small></span>' : '') +
      '</div>' +
      (cm > 1 ? '<p class="xp-note">' + esc(RUN.ch.short) + '的奖励 ×' + cm + '</p>' : '') +
      (RUN.unlocked ? '<p class="xp-note gold">解锁了第 ' + (MP.chapterIndex(RUN.unlocked) + 1) + ' 章「' + esc(MP.chapter(RUN.unlocked).name) + '」！下一局默认去那里，出发页随时能换回来</p>' : '') +
      (RUN.ms && RUN.ms.star ? '<p class="xp-note gold">第一次以热度 ' + RUN.ms.got.join(' / ') + ' 通关：' + (window.NaiwaSand ? '奖励换成银星铃券和装备宝箱' : '额外星砂 +' + RUN.ms.star) + '</p>' : '') +
      (RUN.tix ? '<p class="xp-note gold">首通奖励：银星铃券 ×' + RUN.tix + ' + 装备宝箱（在祈福 / 背包里）</p>' : '') +
      (RUN.shortRun ? '<p class="xp-note">开局不到 30 秒就结束了，这次不给星砂</p>' : '') +
      (won && !RUN.heat && heatUnlocked(r) && r.wins === 1 ? '<p class="xp-note gold">解锁了「热度契约」：出发页可以给自己加难度，换更多奖励</p>' : '') +
      (aw.length ? '<p class="xp-note gold">觉醒：' + esc(aw.join('、')) + '</p>' : '') +
      rows +
      '<div class="xp-row"><button type="button" class="xp-btn ghost" data-xc="home">回小窝</button><button type="button" class="xp-btn" data-xc="again">再来一局</button></div></div>';
    if (won) S.F.burst(B.p.x, 2, B.p.z, { n: 40, colors: [0xffd76a, 0xff9fbf, 0x9fe3ff, 0xffffff], shapes: ['star', 'heart'], speed: 6, up: 8, size: 0.6, life: 1.4 });
    rewardShow(UI.modal, won, RUN.loot.reduce(function (m, it) { return Math.max(m, it.tier | 0); }, -1), RUN.newPower || RUN.newTime);
  }
  // 0.10.197 奖励感：结算页的奖励一块块弹出、数字从 0 滚到最终值，每块一声“叮”（五声音阶一级级往上），失败只放一段轻轻的下行
  function rewardShow(root, won, lootTier, record) {
    if (!root) return;
    var red = false; try { red = H.reduced() || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    var chips = Array.prototype.slice.call(root.querySelectorAll('.xp-gains>span, .gd-res>span, .xp-loots>.xp-lootc'));
    root.classList.add('xp-reveal');
    if (!won && SFX()) SFX().play('lose');
    var t0 = won ? 380 : 260, rollers = [];
    chips.forEach(function (c, i) {
      var d = t0 + i * 170;
      c.classList.add('xp-pop'); c.style.setProperty('--d', (red ? 0 : d) + 'ms');
      var b = c.querySelector('b'), m = b && /^([+]?)(\d+)(.*)$/.exec(b.textContent.replace(/,/g, ''));
      if (m && !red && +m[2] > 0) {
        var end = +m[2], pre = m[1], post = m[3]; b.textContent = pre + '0' + post;
        rollers.push({ b: b, end: end, pre: pre, post: post, start: d, last: -1, done: false });
      }
      setTimeout(function () { if (SFX() && root.isConnected) SFX().play('coin', i); }, red ? 0 : d + 60);
    });
    if (rollers.length) {
      var rStart = performance.now();
      (function rollAll(now) {
        if (!root.isConnected) return;
        var elap = now - rStart, alive = false;
        for (var ri = 0; ri < rollers.length; ri++) {
          var r = rollers[ri]; if (r.done) continue;
          if (elap < r.start) { alive = true; continue; }
          var k = Math.min(1, (elap - r.start) / 520), v = Math.round(r.end * (1 - Math.pow(1 - k, 3)));
          r.b.textContent = r.pre + v + r.post;
          var tk = Math.floor(k * 6); if (tk !== r.last && k < 1) { r.last = tk; if (SFX()) SFX().play('tick'); }
          if (k >= 1) r.done = true; else alive = true;
        }
        if (alive) requestAnimationFrame(rollAll);
      })(rStart);
    }
    var tEnd = t0 + chips.length * 170 + 420;
    setTimeout(function () {
      if (!root.isConnected || !SFX()) return;
      if (lootTier >= 3) SFX().play('jackpot'); else if (record) SFX().play('record'); else if (won && chips.length) SFX().play('chest');
    }, red ? 200 : tEnd);
  }

  // ------------------------------------------------------------ 0.10.186 公会战：直接开一关（公会首领 / 星屿要塞），结果交给公会（奖励由公会按收据发）
  // opts = { kind:'guildBoss'|'fortress', boss:'dragon', name, hp, max, dur, eliteN, mods:{weapon:{id,mul}, school:{id,mul}}, drum, onPart(id), onDone(result), onExit() }
  function special(opts) {
    if (!opts || on && mode !== 'prep') return false;
    if (!on) { showPrep(); if (!on) return false; }
    UI.special = opts;
    startRun();
    return !!(RUN && RUN.special);
  }
  function startSpecial(SP) {
    var RS = (C.route || {}).stage || {};
    var cfg = SP.kind === 'guildBoss'
      ? { type: 'boss', boss: SP.boss || 'dragon', guild: true, hp: SP.hp, max: SP.max, name: SP.name || '公会首领', tier: 4, wave: C.waves[(RS.boss || {}).wave || 0] }
      : { type: 'elite', name: SP.name || '星屿要塞', tier: 3, dur: SP.dur || 45, eliteN: SP.eliteN || 3, wave: C.waves[Math.min(2, C.waves.length - 1)] };
    RUN.firstFight = false;
    startStage(null, cfg);
    banner(cfg.name, SP.kind === 'guildBoss' ? '公会对决 · ' + ((C.boss[cfg.boss] || {}).timed || 90) + ' 秒爆发窗口，伤害全部算进对决' : '45 秒内打倒要塞守卫');
  }
  function specialResult(won) {
    mode = 'result'; UI.paused = false;
    var SP = RUN.special, b = B.boss;
    var res = { kind: SP.kind, won: !!won, timeUp: !!B.timeUp, dmg: b ? Math.max(0, Math.round((SP.hp || b.max) - Math.max(0, b.hp))) : 0, killed: !!(b && b.dead),
      parts: b && b.brk ? b.brk.filter(function (q) { return q.done; }).map(function (q) { return q.id; }) : [], t: Math.round(B.t), parries: B.parries, dmgBy: JSON.parse(JSON.stringify(B.dmgBy || {})), runId: RUN.id };
    var out = null; try { out = SP.onDone ? SP.onDone(res) : null; } catch (e) { console.warn('[expedition] special', e); }
    UI.root.className = 'xp-layer result';
    UI.modal.className = 'xp-modal result ' + (won ? 'win' : 'lose'); UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xp-sheet">' +
      '<div class="xp-ribbon">' + esc(SP.kind === 'guildBoss' ? (res.killed ? '魔龙倒下啦！' : won ? '出战结束' : '奶蛙累倒啦') : (won ? '要塞拿下！' : '没打下来')) + '</div>' +
      '<div class="xp-stats">' + (SP.kind === 'guildBoss' ? '<span><b>' + res.dmg.toLocaleString() + '</b><small>本次伤害</small></span><span><b>' + res.parts.length + '</b><small>打坏部位</small></span>' : '') +
        '<span><b>' + fmt(B.t) + '</b><small>用时</small></span><span><b>' + B.parries + '</b><small>弹刀</small></span></div>' +
      (out && out.html ? out.html : '') + dpsBars() +
      '<div class="xp-row"><button type="button" class="xp-btn" data-xc="spback">' + (SP.kind === 'guildBoss' ? '回公会对决' : '回公会营地') + '</button></div></div>';
    if (won) S.F.burst(B.p.x, 2, B.p.z, { n: 40, colors: [0xffd76a, 0xff9fbf, 0x9fe3ff, 0xffffff], shapes: ['star', 'heart'], speed: 6, up: 8, size: 0.6, life: 1.4 });
    rewardShow(UI.modal, true, -1, false);
  }

  // 伤害构成：按来源合并（武器、各流派、宠物、好友幻影、神装机制、羁绊、星运爆发），最多 7 条
  function dpsBars() {
    var by = (B && B.dmgBy) || {}, g = {}, total = 0;
    var NAME = { weapon: ['武器', '#d9b48a'], charge: ['武器', '#d9b48a'], pet: ['宠物', '#e7b3c0'], phantom: ['好友幻影', '#a9bcd8'], gear: ['神装机制', '#e2cc8e'], bond: ['羁绊', '#a9cfc6'], luck: ['星运爆发', '#ecd59a'], terrain: ['地形机关', '#b9c6a6'], env: ['场景道具', '#d8c3a5'] };
    Object.keys(by).forEach(function (k) {
      var v = by[k]; if (!(v > 0)) return; total += v;
      var nm = NAME[k] || (C.schools[k] ? [C.schools[k].name, C.schools[k].color] : null) || (k === 'burn' ? ['羁绊', '#7fd0c4'] : ['其他', '#c9c0b4']);
      if (!g[nm[0]]) g[nm[0]] = { n: nm[0], c: nm[1], v: 0 };
      g[nm[0]].v += v;
    });
    var list = Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 7);
    if (!list.length || !total) return '';
    var top = list[0].v;
    return '<div class="xp-ptitle">伤害构成</div><div class="xp-dps">' + list.map(function (x, i) {
      var pct = x.v / total * 100;
      return '<div class="xp-dpsrow" style="--c:' + x.c + ';--i:' + i + '"><b>' + esc(x.n) + '</b><span><em style="width:' + (x.v / top * 100).toFixed(1) + '%"></em></span><small>' + (pct >= 10 ? Math.round(pct) : pct.toFixed(1)) + '%</small></div>';
    }).join('') + '</div>';
  }

  // ------------------------------------------------------------ 出发准备页
  function petList() { return PF.ownedPets().filter(function (id) { try { return !!NaiwaPets.species(id); } catch (e) { return false; } }); }
  function petFace(id) {
    try { var f = NaiwaPets.face(id, null, 96); if (typeof f === 'string') return f; } catch (e) {}
    try { return NaiwaPets.img('pet-' + id + '.webp'); } catch (e) { return ''; }
  }
  // 0.10.189 出发准备页改成 RPG 角色页：奶蛙全身站在中间，左右两列装备格，下面是萌宠小队和出发；
  //   武器、宠物、热度、记录点开是底部小抽屉（UI.prepSheet），里面复用原来的面板和点击逻辑。
  var GEAR_ICO = {
    wpn: '<path d="M5 19 15 9"/><path d="M14 4l6 6-3 1-4-4z"/><path d="M4 20l2-1-1-1z"/>',
    forge: '<path d="M4 10h13l3-3H8z"/><path d="M8 10v3a4 4 0 0 0 4 4h0a4 4 0 0 0 4-4v-3"/><path d="M9 21h6M12 17v4"/>',
    heat: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1.5 1 2.5 2 3 4 .5-2 0-4 0-7z"/>',
    rec: '<path d="M6 4h12v16l-6-3-6 3z"/><path d="M9 9h6M9 12h4"/>'
  };
  function svgIco(k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + GEAR_ICO[k] + '</svg>'; }
  // 0.10.191 彩色小图（热度 / 铁匠铺 / 记录），和装备格同一套画法；没有铁匠铺模块时退回线条小图
  function artIco(k, s) { return window.NaiwaExpForge && NaiwaExpForge.art ? NaiwaExpForge.art(k, s) : svgIco(k); }
  function gearSlot(rec, s) {
    if (!FG || !window.NaiwaExpForge) return '';
    var f = FG.ensure(rec), T2 = FG.cfg.tiers, it = f.eq[s] && f.items[f.eq[s]], nm = (FG.cfg.slots[s] || {}).name || s;
    return '<button type="button" class="xr-slot gear' + (it ? ' t' + it.tier : ' empty') + '" data-xc="forge"' + (it ? ' style="--tc:' + T2[it.tier].color + ';--tg:' + T2[it.tier].glow + '"' : '') + ' aria-label="' + esc(nm) + (it ? '：' + esc(FG.name(it)) : '：空，去铁匠铺') + '">' +
      '<span class="xr-ic">' + NaiwaExpForge.icon(s, it ? it.tier : 0, 40, !it) + (it ? '' : '<i class="xr-add">+</i>') + '</span><small>' + esc(nm) + '</small>' + (it && it.lv ? '<em>+' + it.lv + '</em>' : '') + '</button>';
  }
  // 0.10.191 主武器格：就是原来的三把武器（星糖法杖 / 饼干重锤 / 薄荷双刃），点开换武器、升级、突破
  function mainSlot(wi) {
    var w = C.weapons[wi], a = arms(wi), ready = armsReady(wi);
    return '<button type="button" class="xr-slot main' + (UI.wfx && UI.wfx.i === wi && Date.now() - UI.wfx.t < 1500 ? ' fx-' + UI.wfx.kind : '') + '" data-xc="psheet:weapon" style="--c:' + w.hue + '" aria-label="主武器：' + esc(w.name) + '，Lv ' + a.lv + (a.star ? '，' + a.star + ' 星' : '') + '，点开换武器或升级">' +
      '<span class="xr-ic"><img src="./' + w.art + '" alt=""></span><small>' + esc(w.name) + '</small>' +
      '<em class="lv">Lv ' + a.lv + (a.star ? '<u>★' + a.star + '</u>' : '') + '</em><i class="xr-swap" aria-hidden="true"></i>' + (ready ? '<b class="xr-rd"></b>' : '') + '</button>';
  }
  // 0.10.192 新武器养成：Lv 1~60 + 突破 ★0~5（规则、价钱在 exp-arms.js / exp.config.js arms.grow）。
  //   原冒险的锻造 / 过载（原存档 weaponLevels / overloadLevels）只在第一次转换时读一次，换成新等级后不再调原函数。
  //   花的钱仍是原存档的饼干 / 星砂 / 糖晶 / 材料：先快照，保存失败整笔退回。
  var AR = window.NaiwaExpArms || null;
  var GR = (AR && AR.grow) || { max: 60, caps: [20, 28, 36, 44, 52, 60], materials: [] };
  function haveOf(d, k) { return k === 'crystals' ? ((d.arsenal || {}).crystals | 0) : k === 'cookies' || k === 'starSand' ? (d[k] | 0) : ((d.materials || {})[k] | 0); }
  var RES_NAME = { cookies: '饼干', starSand: '星砂', crystals: '糖晶', cream_cotton: '奶油棉', caramel_button: '焦糖纽扣', mint_fiber: '薄荷纤维' };
  function arms(i) {
    var d = (H && H.data()) || {}, rec = PF.load(), m = AR ? AR.ensure(rec).w[i] : { lv: 1, star: 0 };
    var p = AR ? AR.plan(rec, i) : { kind: 'max' }, cap = AR ? AR.capOf(m.star) : GR.max;
    var miss = p.cost ? AR.missing(d, p.cost) : [];
    var bonus = AR ? AR.lvBonus(m.lv) : 0, next = p.kind === 'lv' ? AR.lvBonus(m.lv + 1) : 0;
    return { i: i, lv: m.lv, star: m.star, ov: m.star, cap: cap, max: GR.max, smax: GR.caps.length - 1, plan: p, miss: miss, can: !!(AR && d.arsenal), d: d, rec: rec, bonus: bonus, next: next };
  }
  function armsReady(i) { var a = arms(i); return a.can && a.plan.kind !== 'max' && !a.miss.length; }
  function costRow(cost, d) {
    return Object.keys(cost).map(function (k) {
      var h = haveOf(d, k), ok = h >= cost[k];
      return '<span class="xw-c' + (ok ? '' : ' miss') + '"><i class="xw-ri ' + k + '"></i><u>' + esc(RES_NAME[k] || k) + '</u><b>' + fmtN(h) + '</b>/' + fmtN(cost[k]) + '</span>';
    }).join('');
  }
  function fmtN(n) { n = n | 0; return n >= 10000 ? (Math.floor(n / 100) / 100) + '万' : String(n); }
  function pctTxt(v) { return Math.round(v * 100) + '%'; }
  function lvBar(a) { var lo = a.star ? GR.caps[a.star - 1] : 0, pct = Math.max(4, Math.min(100, (a.lv - lo) / Math.max(1, a.cap - lo) * 100)); return '<span class="xw-bar"><i style="width:' + pct.toFixed(1) + '%"></i></span>'; }
  function stars(a) { var s = ''; for (var k = 0; k < a.smax; k++) s += '<i' + (k < a.star ? ' class="on"' : '') + '></i>'; return '<span class="xw-stars">' + s + '</span>'; }
  function snapArs(d) { return JSON.stringify({ a: d.arsenal, m: d.materials || {}, c: d.cookies, s: d.starSand }); }
  function undoArs(d, snap) { var o = JSON.parse(snap); d.arsenal = o.a; d.materials = o.m; d.cookies = o.c; d.starSand = o.s; }
  // 0.10.204 突破差一点：缺的部分可以用星砂补（每样最多补一半，偏贵；星砂不够时可以用星钻补星砂，要再点一次确认）
  function fillBox(wi, a, cost, d) {
    var fp = AR && AR.fillPlan ? AR.fillPlan(d, cost) : { ok: false, blocked: a.miss };
    if (!fp.ok) return '<button type="button" class="xw-btn over" aria-disabled="true">突破 ★' + (a.star + 1) + '<small>还差' + a.miss.map(function (k) { return RES_NAME[k] || k; }).join('、') + '，再去探险攒一攒</small></button>' +
      (fp.blocked && fp.blocked.length ? '<p class="xw-fill-note">差得有点多：每样最多能用星砂补一半</p>' : '');
    var E = window.NaiwaEconomy, plan = E && E.sandPlan ? E.sandPlan(fp.sand) : { ok: (d.starSand | 0) >= fp.sand, dia: 0 };
    var what = Object.keys(fp.parts).map(function (k) { return (RES_NAME[k] || k) + ' ' + fmtN(fp.parts[k]); }).join('、');
    var armed = UI.fillArm && UI.fillArm.wi === wi && Date.now() - UI.fillArm.t < 6000;
    var webM = !!window.__NAIWA_WEB_EDITION__;
    var label = !plan.ok ? (webM ? '星砂不够' : '星砂和星钻都不够') : plan.dia ? (armed ? '确认：用 ' + plan.dia + ' 星钻' + (plan.sand ? ' + ' + plan.sand + ' 星砂' : '') + ' 补齐' : '用 ' + fp.sand + ' 星砂补齐（星砂不够，差的用星钻）') : '用 ' + fp.sand + ' 星砂补齐并突破';
    return '<div class="xw-fill"><p>还差 <b>' + esc(what) + '</b></p>' +
      '<button type="button" class="xw-btn over fill" data-xc="wfill:' + wi + '"' + (plan.ok ? '' : ' aria-disabled="true"') + '>' + esc(label) + '<small>突破 ★' + (a.star + 1) + ' · 必定成功</small></button>' +
      '<p class="xw-fill-note">1 星砂 = 2 糖晶 / 1 份材料 / 25 饼干，每样最多补一半</p></div>';
  }
  function doFill(wi) {
    var d = H && H.data(), rec = PF.load(), E = window.NaiwaEconomy;
    if (!AR || !d || !d.arsenal || !AR.fillPlan) return;
    var p = AR.plan(rec, wi); if (p.kind !== 'star') return;
    var fp = AR.fillPlan(d, p.cost); if (!fp.ok) { toast('差得有点多，先去探险攒一攒'); return; }
    var plan = E && E.sandPlan ? E.sandPlan(fp.sand) : { ok: (d.starSand | 0) >= fp.sand, sand: fp.sand, dia: 0 };
    if (!plan.ok) { toast('星砂和星钻都不够'); return; }
    if (plan.dia && !(UI.fillArm && UI.fillArm.wi === wi && Date.now() - UI.fillArm.t < 6000)) { UI.fillArm = { wi: wi, t: Date.now() }; renderPrep(); return; }
    UI.fillArm = null;
    var paid;
    if (E && E.spendSand) { paid = E.spendSand(fp.sand, 'forge-fill', true); if (!paid.ok) { toast('没扣成功，什么都没变'); return; } }
    else { d.starSand = (d.starSand | 0) - fp.sand; paid = { ok: true, plan: { sand: fp.sand, dia: 0 } }; }
    var snap = snapArs(d);
    AR.addParts(d, fp.parts);
    if (!doUp(wi, 1, true)) {      // 没突破成功：补来的东西撤回、星砂 / 星钻退回
      undoArs(d, snap); try { H.commit(); } catch (e) {}
      if (E && E.refundSand) E.refundSand(paid.plan); else d.starSand = (d.starSand | 0) + fp.sand;
      toast('没突破成功，星砂已经退回');
    }
  }
  // 升级 / 连升 / 突破：times = 最多连续几次（只升等级，到上限就停；突破永远一次一次点）
  function doUp(i, times, quiet) {
    var d = H && H.data(), rec = PF.load();
    if (!AR || !d || !d.arsenal) { toast('锻造台还没准备好'); return; }
    var p = AR.plan(rec, i);
    if (p.kind === 'max') { toast('已经满级满星啦'); return; }
    var miss = AR.missing(d, p.cost);
    if (miss.length) { if (!quiet) toast('还差' + miss.map(function (k) { return RES_NAME[k] || k; }).join('、') + '：探险和小院都能攒'); return false; }
    var snap = snapArs(d), recSnap = JSON.stringify(rec.arms), n = 0, last = null;
    times = p.kind === 'star' ? 1 : Math.max(1, times | 0);
    while (n < times) {
      var q = AR.plan(rec, i);
      if (q.kind !== p.kind || AR.missing(d, q.cost).length) break;
      last = AR.upgrade(rec, i, d); if (!last.ok) break; n++;
    }
    if (!n) { if (!quiet) toast('这次升不了'); return false; }
    AR.sync(rec);
    if (H.commit() === false || !PF.save(rec)) {
      undoArs(d, snap); try { H.commit(); } catch (e) {}
      var r2 = PF.load(); r2.arms = JSON.parse(recSnap); PF.save(r2);
      toast('存档没写进去，已退回'); renderPrep(); return quiet ? false : undefined;
    }
    var w = C.weapons[i];
    if (p.kind === 'star') {
      UI.wfx = { i: i, kind: 'over', t: Date.now() }; sfx('awaken');
      toast(w.name + ' 突破到 ★' + last.star + '「' + last.name + '」，等级上限 ' + AR.capOf(last.star));
    } else {
      UI.wfx = { i: i, kind: 'forge', t: Date.now() }; sfx('fuse'); setTimeout(function () { sfx('gem'); }, 120);
      toast(w.name + (n > 1 ? ' 连升 ' + n + ' 级，' : ' ') + '到 Lv ' + last.lv + (last.lv >= AR.capOf(last.star) && last.lv < GR.max ? '，可以突破啦' : ''));
    }
    renderPrep();
    return true;
  }
  // 连升最多能升几级（钱够、没到上限）
  function upReach(i, limit) {
    var a = arms(i); if (!AR || a.plan.kind !== 'lv') return 0;
    var d = JSON.parse(JSON.stringify({ arsenal: { crystals: haveOf(a.d, 'crystals') }, cookies: haveOf(a.d, 'cookies') })), lv = a.lv, n = 0;
    while (n < limit && lv < a.cap) { var c = AR.lvCost(lv); if (d.arsenal.crystals < c.crystals || d.cookies < c.cookies) break; d.arsenal.crystals -= c.crystals; d.cookies -= c.cookies; lv++; n++; }
    return n;
  }
  function armsSync() {
    if (!AR || !H || !H.data) return;
    var d = H.data(); if (!d || !d.arsenal) return;
    var rec = PF.load(), mg = AR.migrate(rec, d, FG), add = AR.sync(rec);
    if (mg || add) PF.save(rec);
  }
  function statsRes(wi, rec) { var st = PF.stats(wi, rec), res = PF.resonance(); return Object.assign({}, st, { atk: st.atk * (1 + res / 100) }); }
  function fxOf(wi, kind) { return UI.wfx && UI.wfx.i === wi && UI.wfx.kind === kind && Date.now() - UI.wfx.t < 1500 ? ' fx-' + kind : ''; }
  function affRow(a, k, o) {
    if (!a) return '<div class="xw-aff empty"><i class="xw-q">未开</i><span>' + esc(AR.unlockText(k)) + '</span></div>';
    var q = AR.cfg.quality[a.q] || AR.cfg.quality[0];
    return '<div class="xw-aff q' + a.q + (o.locked ? ' lk' : '') + '" style="--qc:' + q.color + '"><i class="xw-q">' + esc(q.name) + '</i><span>' + esc(AR.text(a)) + '</span>' +
      (o.lock ? '<button type="button" class="xw-lock' + (o.locked ? ' on' : '') + '" data-xc="wlock:' + o.i + ':' + k + '" aria-pressed="' + !!o.locked + '" aria-label="' + (o.locked ? '解锁' : '锁定') + '：' + esc(AR.text(a)) + '"></button>' : '') + '</div>';
  }
  function affPanel(wi, rec, d) {
    var m = AR.ensure(rec), w = m.w[wi], n = AR.slotsOf(rec, wi), c = AR.cost(rec, wi), k;
    var h = '<div class="xw-affs' + fxOf(wi, 'roll') + '"><div class="xw-ovh"><b>词条 ' + n + '<small>/4</small></b><span class="xw-tk"><i class="xw-tki"></i>洗练券 ×' + m.tickets + '</span></div>';
    if (w.pend) {
      var col = function (arr) { var s = ''; for (var j = 0; j < n; j++) s += affRow(arr[j], j, { lock: false, locked: w.lk[j] }); return s; };
      h += '<p class="xw-next">洗练结果出来了：两组选一组留下（锁住的那条不变）</p>' +
        '<div class="xw-cmp"><div><u>原来的</u>' + col(w.a) + '</div><div class="new"><u>新的</u>' + col(w.pend.a) + '</div></div>' +
        '<div class="xw-two"><button type="button" class="xw-btn ghost" data-xc="wkeep:' + wi + ':0">保留原来的</button><button type="button" class="xw-btn" data-xc="wkeep:' + wi + ':1">保留新的</button></div>';
      return h + '</div>';
    }
    for (k = 0; k < 4; k++) h += affRow(k < n ? w.a[k] : null, k, { lock: k < n && n > 1, locked: w.lk[k], i: wi });
    if (!n) return h + '<p class="xw-hint">升到 Lv ' + AR.cfg.unlock[0] + ' 开第一条词条，之后每条都可以洗练。</p></div>';
    var pay = c.free ? '今天第一次免费' : c.ticket ? '用 1 张洗练券（还有 ' + c.tickets + ' 张）' : '';
    var short = !pay && (haveOf(d, 'crystals') < c.crystals || haveOf(d, 'cookies') < c.cookies);
    h += (pay ? '' : '<div class="xw-cost">' + costRow({ crystals: c.crystals, cookies: c.cookies }, d) + '</div>') +
      '<button type="button" class="xw-btn roll" data-xc="wroll:' + wi + '"' + (short ? ' aria-disabled="true"' : '') + '>洗练词条<small>' + (pay || (c.locks ? '锁了 ' + c.locks + ' 条，价钱 ×' + (1 + AR.cfg.reroll.lockMul * c.locks) : '没锁的词条全部重掷')) + '</small></button>' +
      '<p class="xw-hint">点右边的小锁可以锁住喜欢的词条。星级越高，越容易洗出稀有和传说。</p>';
    return h + '</div>';
  }
  function formPanel(wi, rec) {
    var F = (AR.cfg.forms || [])[wi] || [], cur = AR.ensure(rec).w[wi].f, open = AR.formOpen(rec, wi);
    if (!F.length) return '';
    return '<div class="xw-forms"><div class="xw-ovh"><b>形态</b>' + (open ? '<span class="xw-tk">随时可换</span>' : '<span class="xw-tk">Lv ' + (AR.cfg.formAt || 6) + ' 解锁</span>') + '</div><div class="xw-fg">' + F.map(function (f, k) {
      var on = open && k === cur;
      return '<button type="button" class="xw-form' + (on ? ' on' : '') + '" data-xc="wform:' + wi + ':' + k + '" aria-pressed="' + on + '"' + (open ? '' : ' aria-disabled="true"') + '><b>' + esc(f.name) + (on ? '<em>使用中</em>' : '') + '</b><small>' + esc(f.tip) + '</small></button>';
    }).join('') + '</div></div>';
  }
  function upHint(a) {
    var to = a.lv + 1, u = AR.cfg.unlock || [], t = [];
    if (u.indexOf(to) >= 0) t.push('开第 ' + (u.indexOf(to) + 1) + ' 条词条');
    if (to === (AR.cfg.formAt || 6)) t.push('开形态');
    if (to === a.cap && a.lv < GR.max) t.push('到上限可突破');
    return t.join(' · ');
  }
  function weaponSheet(wi) {
    var a = arms(wi), w = C.weapons[wi], fx = UI.wfx && UI.wfx.i === wi && Date.now() - UI.wfx.t < 1500 ? ' fx-' + UI.wfx.kind : '';
    var rec = a.rec, d = a.d, st = statsRes(wi, rec), N = AR ? AR.numbers(wi, st, rec) : null, ms = AR ? AR.masteryOf(rec, wi) : null;
    var h = '<p class="xw-pick">点一把换上出战 · 每把的等级、星级、词条各自保留</p><div class="xp-weapons xw-tabs">' + C.weapons.map(function (x, i) {
      var b = arms(i);
      return '<button type="button" class="xp-wpn' + (i === wi ? ' on' : '') + '" data-xc="wpn:' + i + '" style="--c:' + x.hue + '"><img src="./' + x.art + '" alt=""><b>' + esc(x.name) + '</b><small>Lv ' + b.lv + (b.star ? ' · ★' + b.star : '') + '</small>' + (i === wi ? '<em>出战</em>' : '') + (armsReady(i) ? '<i class="xw-dot"></i>' : '') + '</button>';
    }).join('') + '</div>';
    h += '<div class="xw-card' + fx + '" style="--c:' + w.hue + '">' +
      '<div class="xw-top"><span class="xw-art"><img src="./' + w.art + '" alt=""></span><div><b>' + esc(w.name) + '</b><small>' + esc(w.tip) + '</small></div></div>';
    if (N) {
      var nx = a.next ? Math.round(N.atk * (1 + a.next) / (1 + a.bonus)) : 0;
      h += '<div class="xw-nums"><span class="big"><u>攻击力</u><b>' + N.atk + '</b>' + (nx && nx !== N.atk ? '<i>→ ' + nx + '</i>' : '') + '</span><span><u>点按</u><b>' + N.tap + '</b></span><span><u>长按</u><b>' + N.hold + '</b></span><span><u>攻速</u><b>' + N.aps.toFixed(1) + '<small>/秒</small></b></span></div>' +
        '<div class="xw-sub"><span>暴击 ' + Math.round(N.crit * 100) + '%</span><span>暴伤 ×' + N.cdmg.toFixed(2) + '</span>' + (ms ? '<span>熟练 +' + Math.round(ms.bonus * 100) + '%<small>' + (ms.next ? ' · 用它再打 ' + ms.next + ' 间 +1%' : ' · 满了') + '</small></span>' : '') + '</div>';
    }
    h += '<div class="xw-lv"><div><b>Lv ' + a.lv + '<small>/' + a.cap + '</small></b>' + stars(a) + '</div><span class="xw-dmg">等级攻击 <b>+' + pctTxt(a.bonus) + '</b>' + (a.next ? '<i>→ +' + pctTxt(a.next) + '</i>' : '') + '</span></div>' + lvBar(a);
    var p = a.plan;
    if (!a.can) h += '<p class="xp-note">锻造台还没准备好（登录同步中时请先回小窝）</p>';
    else if (p.kind === 'lv') {
      var reach = upReach(wi, 10);
      h += '<div class="xw-cost">' + costRow(p.cost, d) + '</div>' +
        '<div class="xw-two"><button type="button" class="xw-btn" data-xc="wup:' + wi + ':1"' + (a.miss.length ? ' aria-disabled="true"' : '') + '>升 1 级<small>' + (upHint(a) || '攻击 +' + pctTxt(a.next - a.bonus)) + '</small></button>' +
        '<button type="button" class="xw-btn ghost" data-xc="wup:' + wi + ':10"' + (reach < 2 ? ' aria-disabled="true"' : '') + '>连升 ' + Math.max(1, reach) + ' 级<small>钱够就一直升，到 Lv ' + Math.min(a.cap, a.lv + Math.max(1, reach)) + '</small></button></div>';
    }
    h += '</div>';
    if (AR) h += formPanel(wi, rec) + affPanel(wi, rec, d);
    var T = AR && (AR.cfg.traits || [])[wi], tr = AR && AR.traitOf(rec, wi), bc = (GR.breakCost || [])[a.star];
    h += '<div class="xw-ov' + (p.kind === 'star' ? fxOf(wi, 'over') : ' dim') + '"><div class="xw-ovh"><b>突破 ★' + a.star + '<small>/' + a.smax + '</small></b>' + stars(a) + (a.star ? '<em>' + esc(GR.breakCost[a.star - 1].name) + '</em>' : '') + '</div>';
    if (T) h += '<p class="xw-trait' + (tr ? ' on' : '') + '"><b>突破特性 · ' + esc(T.name) + '</b>' + esc(tr ? tr.tip : '★1 解锁：' + T.tip(1)) + '</p>';
    if (p.kind === 'star' && a.can) {
      h += '<p class="xw-next">突破到 ★' + (a.star + 1) + '「' + esc(bc.name) + '」 · <b>必定成功</b> · 等级上限 ' + a.cap + ' → ' + AR.capOf(a.star + 1) + (a.star === 0 ? ' · 开第 4 条词条' : '') + (T ? ' · ' + esc(T.name) + (a.star ? '变强' : '生效') : '') + '</p>' +
        '<div class="xw-cost">' + costRow(p.cost, d) + '</div>' +
        (a.miss.length ? fillBox(wi, a, p.cost, d) :
        '<button type="button" class="xw-btn over" data-xc="wup:' + wi + ':1">突破 ★' + (a.star + 1) + '<small>' + esc(bc.name) + '</small></button>');
    } else if (p.kind === 'max') h += '<p class="xw-next">已经 Lv ' + GR.max + ' ★' + a.smax + '，满级满星啦</p>';
    else h += '<p class="xw-hint">升到 Lv ' + a.cap + ' 就能突破 ★' + (a.star + 1) + (bc ? '「' + esc(bc.name) + '」' : '') + '，必定成功，等级上限 +8。</p>';
    return h + '</div>';
  }
  function migPanel(rec) {
    var mg = AR.ensure(rec).mig || {}, Q = (FG && FG.cfg.tiers) || [], NM = (AR.cfg.migrate || {}).names || {};
    var h = '<p class="xm-lead">原来「点心守护」里练的武器，按下面的对照换成了新的武器等级。攻击力不变，原来的存档没有任何改动。</p>' +
      '<div class="xm-rule"><span><u>旧锻造 Lv</u><b>× 2</b></span><i>+</i><span><u>旧过载每级</u><b>+8 级</b></span><i>=</i><span class="to"><u>新等级</u><b>Lv 1~60</b></span><span><u>旧过载</u><b>= 突破 ★</b></span></div><div class="xm-list">';
    (mg.weapons || []).forEach(function (x, i) {
      var w = C.weapons[i], L = x.oldLv != null ? x.oldLv : x.lv, O = x.oldOv != null ? x.oldOv : x.ov | 0;
      h += '<div class="xm-w" style="--c:' + w.hue + '"><img src="./' + w.art + '" alt=""><div><b>' + esc(w.name) + '</b>' +
        '<span class="xm-cv"><s>' + (L ? '锻造 Lv ' + L + (O ? ' · 过载 ' + O : '') : '没锻造过') + '</s><i></i><em>Lv ' + x.lv + (x.star ? ' ★' + x.star : '') + '</em></span><small>' +
        [x.atk ? '攻击力 ' + x.atk : '', x.aff ? '送 ' + x.aff + ' 条词条' : '', x.form ? '形态「' + esc(x.form) + '」' : '', x.trait ? '突破特性「' + esc(x.trait) + '」' : '', x.rooms ? '熟练 ' + x.rooms + ' 间 → 攻击 +' + Math.round(x.mastery * 100) + '%' : ''].filter(Boolean).join(' · ') + '</small></div></div>';
    });
    h += '</div>';
    if ((mg.gear || []).length) {
      h += '<div class="xp-ptitle">旧饰品 → 铁匠铺神装</div><div class="xm-gear">' + mg.gear.map(function (g) {
        var T = Q[g.tier] || {};
        return '<span style="--tc:' + (T.color || '#ccc') + '">' + (window.NaiwaExpForge ? NaiwaExpForge.icon(g.slot, g.tier, 30) : '') + '<b>' + esc(NM[g.from] || g.from) + ' Lv ' + g.lv + '</b><i>→ ' + esc(g.name) + '</i></span>';
      }).join('') + '</div>';
    }
    if (mg.tickets) h += '<p class="xm-tk"><i class="xw-tki"></i>回归礼：洗练券 ×' + mg.tickets + '</p>';
    return h + '<button type="button" class="xw-btn" data-xc="migok">知道啦</button>';
  }
  function doReroll(i) {
    if (!AR) return;
    var d = H && H.data(), rec = PF.load();
    if (!d || !d.arsenal) { toast('洗练台还没准备好'); return; }
    var c = AR.cost(rec, i);
    if (!c.free && !c.ticket && (haveOf(d, 'crystals') < c.crystals || haveOf(d, 'cookies') < c.cookies)) { toast('糖晶或饼干不够：探险和小院都能攒'); return; }
    var snap = snapArs(d), r = AR.reroll(rec, i, Math.random, d);
    if (!r.ok) { toast(r.why === 'all' ? '至少留一条不锁才能洗练' : r.why === 'pending' ? '先选一下上次的洗练结果' : '现在洗不了'); renderPrep(); return; }
    if (r.pay === 'res' && H.commit() === false) { undoArs(d, snap); toast('存档没写进去，已退回'); return; }
    if (!PF.save(rec)) { if (r.pay === 'res') { undoArs(d, snap); try { H.commit(); } catch (e) {} } toast('存档没写进去，已退回'); return; }
    UI.wfx = { i: i, kind: 'roll', t: Date.now() }; sfx('gem');
    renderPrep();
  }
  function doKeep(i, keepNew) {
    var rec = PF.load(); if (!AR || !AR.settle(rec, i, keepNew)) { renderPrep(); return; }
    if (!PF.save(rec)) { toast('存档没写进去'); return; }
    sfx(keepNew ? 'fuse' : 'pop'); toast(keepNew ? '换上了新词条' : '留下了原来的词条');
    renderPrep();
  }
  function doLock(i, k) {
    var rec = PF.load(), r = AR && AR.toggleLock(rec, i, k);
    if (!r || !r.ok) { toast(r && r.why === 'all' ? '至少留一条不锁' : '这条现在锁不了'); return; }
    PF.save(rec); sfx('pop'); renderPrep();
  }
  function doForm(i, f) {
    var rec = PF.load();
    if (!AR) return;
    if (!AR.formOpen(rec, i)) { toast('升到 Lv ' + (AR.cfg.formAt || 6) + ' 才能选形态'); return; }
    AR.setForm(rec, i, f);
    if (!PF.save(rec)) { toast('存档没写进去'); renderPrep(); return; }
    sfx('swish'); toast('换成「' + ((AR.cfg.forms[i] || [])[f] || {}).name + '」形态');
    renderPrep();
  }
  function migSeen() { var rec = PF.load(); if (AR) { AR.ensure(rec).migSeen = true; PF.save(rec); } UI.prepSheet = ''; renderPrep(); }
  function renderPrep() {
    armsSync();
    var rec = PF.load(), r = PF.rogue(rec), wi = PF.weaponIndex(rec), st = PF.stats(wi, rec), team = PF.team(rec), res = PF.resonance(), of = outfit(), card = PF.card(rec);
    var d = (H && H.data()) || {}, lvs = (d.arsenal || {}).weaponLevels || [];
    var pets = petList(), main = team.main ? team.main.id : '', as = team.assist.map(function (a) { return a.id; });
    UI.prepSel = { wi: wi, pet: main };
    if (AR && !UI.prepSheet) { var am0 = AR.ensure(rec); if (am0.mig && am0.mig.old && !am0.migSeen) UI.prepSheet = 'mig'; }
    var ch = curCh(r), w = C.weapons[wi], sheet = UI.prepSheet || '', chi = MP.chapterIndex(ch.id);
    var keepScroll = (UI.prep.querySelector('.xr-sheet-body') || {}).scrollTop || 0;
    var canMerge = FG ? FG.groups(rec).length : 0, slots = FG ? FG.SLOTS : [];
    var petBtn = function (id, role, key, i) {
      var sp = id && NaiwaPets.species(id);
      return '<button type="button" class="xr-pet ' + role + (id ? ' full' : '') + '" data-xc="' + key + '" aria-label="' + (role === 'main' ? '主战宠物' : '助战 ' + (i + 1)) + '">' +
        (id ? '<img src="' + esc(petFace(id)) + '" alt="">' : role === 'main' ? '<i class="xq-star"></i>' : '<i class="xr-plus">+</i>') +
        '<small>' + (id ? esc((sp || {}).name || id) : role === 'main' ? '小星灵' : '助战 ' + (i + 1)) + '</small>' + (role === 'main' ? '<em>主战</em>' : '') + '</button>';
    };
    var A0 = arms(wi), wfx = UI.wfx && UI.wfx.i === wi && Date.now() - UI.wfx.t < 1500 ? ' fx-' + UI.wfx.kind : '';
    var heatTxt = heatUnlocked(r) ? '热度 ' + MP.heatSum(MP.cleanSel(r.heat.sel)) : '热度';
    // 0.10.208 出发页整理：属性 / 资源 / 记录收进点“战力”弹出的小卡；有底部弹层时不显示
    if (sheet) UI.prepStats = false;
    var stOpen = !!UI.prepStats;
    UI.prep.innerHTML =
      '<header class="xp-ptop"><button type="button" class="xp-back" data-xc="exit" aria-label="回小窝"></button><div><b>奶蛙探险</b><small>' + esc(ch.name) + ' · ' + esc(ch.sub) + '</small></div>' +
        (FG ? '<button type="button" class="xr-smith" data-xc="forge" aria-label="童话铁匠铺">' + artIco('forge', 26) + '<small>铁匠铺</small>' + (canMerge ? '<em>' + canMerge + '</em>' : '') + '</button>' : '') +
        '<button type="button" class="xp-power" data-xc="pstats" aria-expanded="' + !!stOpen + '" aria-label="战力 ' + card.power + '，点开看属性"><small>战力</small><b>' + card.power + '</b></button></header>' +
      (stOpen ? '<div class="xr-pop"><button type="button" class="xr-pop-scrim" data-xc="pstats" aria-label="收起属性"></button><section class="xr-pop-card" aria-label="属性">' +
        '<b class="xr-pop-t">奶蛙现在的属性</b>' +
        '<div class="xr-stats"><i><u>生命</u>' + st.hp + '</i><i><u>攻击力</u>' + Math.round(100 * st.atk * (1 + res / 100)) + '</i><i><u>暴击</u>' + Math.round(st.crit * 100) + '%</i><i><u>减伤</u>' + Math.round(st.armor * 100) + '%</i><i><u>移速</u>' + st.speed.toFixed(1) + '</i>' + (res ? '<i class="res"><u>小窝共鸣</u>+' + res + '%</i>' : '') + '</div>' +
        '<div class="xr-top"><span><i class="xw-ri crystals"></i>糖晶 <b>' + fmtN(haveOf(A0.d, 'crystals')) + '</b></span><span><i class="xw-ri cookies"></i>饼干 <b>' + fmtN(haveOf(A0.d, 'cookies')) + '</b></span><span>胜利 <b>' + (r.wins | 0) + '</b></span></div>' +
        '<button type="button" class="xr-pop-rec" data-xc="psheet:rec">' + artIco('rec', 20) + '探险记录</button></section></div>' : '') +
      '<section class="xr-hero">' +
        '<div class="xr-col left">' +
          mainSlot(wi) + gearSlot(rec, slots[0]) + gearSlot(rec, slots[1]) +
        '</div>' +
        '<div class="xr-col right">' +
          gearSlot(rec, slots[2]) + gearSlot(rec, slots[3]) +
          '<button type="button" class="xr-slot heat" data-xc="psheet:heat" aria-label="热度契约"><span class="xr-ic">' + artIco('heat', 40) + '</span><small>' + heatTxt + '</small></button>' +
        '</div>' +
        '<button type="button" class="xr-poke" aria-label="戳一戳奶蛙（左右拖可以转过来看）">' + (PX.used ? '' : '<small class="xr-poke-tip">戳戳奶蛙 · 左右拖着转</small>') + '</button>' +
        '<div class="xr-name"><b>' + esc(of.name) + '</b>' + (of.couture === 'astral' ? '<i class="xp-astral">星月彩蛋：月牙与星云染上礼装配色</i>' : of.couture === 'keeper' ? '<i class="xp-astral keeper">森灵彩蛋：花瓣风刃变成叶刃</i>' : '') + '</div>' +
      '</section>' +
      '<section class="xr-foot"><i class="xr-grab" aria-hidden="true"></i>' +
        '<div class="xr-chrow"><button type="button" class="xr-chap" data-xc="psheet:world" data-b="' + ch.biome + '" aria-label="当前章节：' + esc(ch.name) + '，点开世界地图换章节">' +
          '<svg class="xr-chth" viewBox="-40 -40 80 80" aria-hidden="true"><clipPath id="xrchc"><circle r="38"/></clipPath><g clip-path="url(#xrchc)">' + (MP.THUMB[ch.biome] || '') + '</g><circle r="38" class="rim"/></svg>' +
          '<span><b>第 ' + (chi + 1) + ' 章 · ' + esc(ch.short) + '</b><small>' + esc(ch.tag || ch.sub) + '</small></span><i class="xr-chgo">世界地图</i></button></div>' +
        diffRow(r, ch, card.power) +
        (trialLeft() && (curDiff(r, ch).id === 'hard' || curDiff(r, ch).id === 'nightmare') ? '<button type="button" class="xr-trial" data-xc="trial">星神降临 · 免费试用 60 秒满配（今天 1 次）</button>' : '') +
        '<div class="xr-squad"><span class="xr-lbl">小队</span>' + petBtn(main, 'main', 'psheet:pet') + petBtn(as[0], 'as', 'psheet:pet:0', 0) + petBtn(as[1], 'as', 'psheet:pet:1', 1) + '</div>' +
        '<div class="xr-bar">' +
          '<button type="button" class="xp-btn go xr-go" data-xc="start">开始探险</button>' +
          '<button type="button" class="xr-mini xr-auto' + (r.auto ? ' on' : '') + '" data-xc="pauto" aria-pressed="' + !!r.auto + '"><i></i><small>自动巡游</small>' + (autoMoveOn() ? '' : (window.__NAIWA_WEB_EDITION__ ? '<em class="xr-aim">自动瞄准</em>' : '<em class="xr-aim">走位 · 月卡</em>')) + '</button>' +
        '</div>' +
      '</section>' +
      (sheet ? prepSheet(sheet, rec, r, wi, lvs, pets, team, main) : '');
    var sb = UI.prep.querySelector('.xr-sheet-body'); if (sb) sb.scrollTop = keepScroll;
  }
  function armsLine(wi, rec, A0) {
    if (!AR) return '伤害 +' + pctTxt(A0.bonus);
    var N = AR.numbers(wi, statsRes(wi, rec), rec), n = AR.slotsOf(rec, wi), tr = AR.traitOf(rec, wi), pend = AR.ensure(rec).w[wi].pend;
    return '攻击力 ' + N.atk + ' · 词条 ' + n + '/4' + (pend ? ' · 洗练待选' : A0.plan.kind === 'star' ? ' · 可以突破' : tr ? ' · ' + tr.name : '');
  }
  function prepSheet(kind, rec, r, wi, lvs, pets, team, main) {
    var title = '', body = '';
    if (kind === 'mig' && AR) {
      title = '旧冒险存档已带过来'; body = migPanel(rec);
    } else if (kind === 'weapon') {
      title = '武器 · 升级、突破、词条';
      body = weaponSheet(wi);
    } else if (kind === 'pet') {
      title = '萌宠小队'; body = squadPanel(pets, team, main);
    } else if (kind === 'world') {
      title = '世界地图'; body = worldPanel(r);
    } else if (kind === 'heat') {
      title = '热度契约'; UI.heatOpen = true; body = heatPanel(r);
    } else {
      title = '探险记录';
      body = '<div class="xp-chips rec"><i>胜利 ' + r.wins + ' 次</i>' + (r.bestTime ? '<i>最快 ' + fmt(r.bestTime) + '</i>' : '') + (r.bestPower ? '<i>最高星运 ' + r.bestPower + '</i>' : '') + '<i>累计打倒 ' + r.totalKills + '</i></div>';
    }
    return '<div class="xr-sheet" data-k="' + kind + '"><button type="button" class="xr-scrim" data-xc="psheetclose" aria-label="关闭"></button>' +
      '<section class="xr-sheet-card"><header><b>' + title + '</b><button type="button" class="xr-x" data-xc="psheetclose" aria-label="关闭">×</button></header><div class="xr-sheet-body">' + body + '</div></section></div>';
  }  // 0.10.186 萌宠小队：1 主战（真身跟随、助攻、连携处决）+ 2 助战（羁绊）
  function squadPanel(pets, team, main) {
    var as = team.assist.map(function (a) { return a.id; }), sel = UI.assistSlot;
    var bonds = window.NaiwaExpMech ? NaiwaExpMech.bondsOf(as, C.squad) : { list: [] }, BD = (C.squad || {}).bonds || {};
    var cnt = {}; bonds.list.forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; });
    var mainName = main ? ((NaiwaPets.species(main) || {}).name || main) : '小星灵';
    var html = '<div class="xp-ptitle">萌宠小队 <small>' + (sel != null ? '点一只宠物放进助战位 ' + (sel + 1) : '主战真身跟着你打，失衡时点按钮连携处决') + '</small></div>' +
      '<div class="xq-slots">' +
        '<div class="xq-main">' + (main ? '<img src="' + esc(petFace(main)) + '" alt="">' : '<i class="xq-star"></i>') + '<b>' + esc(mainName) + '</b><small>主战' + (team.main ? ' · Lv ' + team.main.level : '') + '</small></div>' +
        [0, 1].map(function (i) {
          var id = as[i], sp = id && NaiwaPets.species(id);
          var bk = id ? Object.keys(BD).filter(function (k) { return BD[k].species.indexOf(id) >= 0; })[0] : '';
          return '<button type="button" class="xq-as' + (sel === i ? ' pick' : '') + (id ? ' full' : '') + '" data-xc="aslot:' + i + '">' + (id ? '<img src="' + esc(petFace(id)) + '" alt=""><b>' + esc((sp || {}).name || id) + '</b><small>' + esc(bk ? BD[bk].name : '') + '</small><em aria-label="移出">×</em>' : '<i>+</i><small>助战 ' + (i + 1) + '</small>') + '</button>';
        }).join('') +
      '</div>';
    if (pets.length) html += '<div class="xp-pets">' + pets.map(function (id) {
      var sp = NaiwaPets.species(id) || {}, role = id === main ? '主战' : as.indexOf(id) >= 0 ? '助战' : '';
      return '<button type="button" class="xp-pet' + (id === main ? ' on' : as.indexOf(id) >= 0 ? ' as' : '') + '" data-xc="pet:' + id + '"><img src="' + esc(petFace(id)) + '" alt=""><small>' + esc(sp.name || id) + '</small>' + (role ? '<em>' + role + '</em>' : '') + '</button>';
    }).join('') + '</div>';
    else html += '<p class="xp-note">还没有宠物：会有一颗“小星灵”跟着你。去扭蛋机找伙伴吧</p>';
    var bl = Object.keys(cnt).map(function (k) { return '<i class="warm" title="' + esc(BD[k].tip) + '">' + esc(BD[k].name) + (cnt[k] >= 2 ? ' · 共鸣 ×1.6' : '') + '</i>'; }).join('');
    html += '<div class="xp-chips bonds">' + (bl || '<i>助战羁绊：猫鱼茶屎 = 元素，鼠瓶蛋 = 幸运，狗鸡 = 护盾；两只同系 = 共鸣</i>') + '</div>';
    return html;
  }
  // 0.10.193 世界地图（手账小路 + 六章风景小图）
  function worldPanel(r) {
    var cur = curCh(r), pick = chOf(UI.wpick || cur.id), st = { sel: cur.id, open: r.ch.open, clear: r.ch.clear };
    var done = C.chapters.filter(function (c) { return r.ch.clear[c.id] > 0; }).length;
    return '<div class="xwm-world">' +
      '<p class="xwm-wtip">通关一章解锁下一章，已解锁的章节随时换着打。已通关 ' + done + ' / ' + C.chapters.length + '</p>' +
      '<div class="xwm-board">' + MP.worldSvg(st, { pick: pick.id, cur: cur.id }) + '</div>' +
      chInfo(pick, r) + '</div>';
  }
  function envChip(ch) {   // 0.10.200 世界地图章节卡：本章环境减益和两种场景道具
    var E = (C.env || {})[ch.id]; if (!E) return '';
    return '<i class="env">环境 · ' + esc(E.name) + '（' + esc(E.tip) + '）</i><i class="envp">道具 · ' + esc(E.pick.name) + '、' + esc(E.hit.name) + '</i>';
  }
  function chInfo(ch, r) {
    var idx = MP.chapterIndex(ch.id), open = chOpen(r, ch.id), cur = curCh(r).id === ch.id, BC = C.boss[ch.boss] || {}, cl = r.ch.clear[ch.id] | 0, prev = C.chapters[idx - 1];
    var mobs = ch.mobs ? Object.keys(ch.mobs).map(function (k) { return ch.mobs[k]; }).join('、') : '';
    return '<div class="xwm-chinfo" data-b="' + ch.biome + '"><div class="xwm-chh"><b>第 ' + (idx + 1) + ' 章 · ' + esc(ch.name) + '</b><small>' + esc(ch.sub) + '</small></div>' +
      '<div class="xwm-chips"><i class="boss">首领 · ' + esc(BC.name || '') + '</i><i class="mech">' + esc(ch.tag || '') + '</i>' + envChip(ch) + (mobs ? '<i>' + esc(mobs) + '</i>' : '') +
        '<i>怪物强度 ×' + ch.hard + '</i><i>奖励 ×' + ch.reward + '</i>' + (cl ? '<i class="ok">通关 ' + cl + ' 次</i>' : '') + '</div>' +
      (open ? (cur ? '<button type="button" class="xp-btn ghost" data-xc="psheetclose">就是这一章</button>' : '<button type="button" class="xp-btn go" data-xc="chgo:' + ch.id + '">下一局去这里</button>')
        : '<p class="xwm-locked">通关第 ' + idx + ' 章「' + esc(prev ? prev.short : '') + '」后解锁</p>') + '</div>';
  }
  function chSelect(id) {
    var rec = PF.load(), r = PF.rogue(rec), ch = chOf(id);
    if (r.ch.open.indexOf(id) >= 0) { r.ch.sel = id; PF.save(rec); }
    else { toast('先通关上一章才能去这里'); return; }
    UI.prepSheet = ''; UI.wpick = ''; renderPrep(); sfx('gem'); toast('下一局去「' + ch.name + '」');
  }
  // 神装：四个部位 + 进铁匠铺
  function forgePanel(rec) {
    if (!FG || !window.NaiwaExpForge) return '';
    var f = FG.ensure(rec), T2 = FG.cfg.tiers, sum = FG.sum(rec), canMerge = FG.groups(rec).length;
    return '<div class="xp-ptitle">神装 <small>精英、首领、宝箱、奇遇会掉；三件合一升品</small></div>' +
      '<button type="button" class="xq-forge" data-xc="forge">' + FG.SLOTS.map(function (s) {
        var it = f.eq[s] && f.items[f.eq[s]];
        return '<span class="xq-fs' + (it ? ' t' + it.tier : '') + '"' + (it ? ' style="--tc:' + T2[it.tier].color + ';--tg:' + T2[it.tier].glow + '"' : '') + '>' + (it ? NaiwaExpForge.icon(s, it.tier, 34) : '<i></i>') + '</span>';
      }).join('') + '<span class="xq-fgo"><b>童话铁匠铺</b><small>' + (Object.keys(sum.mechs).length ? Object.keys(sum.mechs).length + ' 条机制生效' : FG.count(rec) + ' 件') + (canMerge ? ' · 可合成 ' + canMerge + ' 组' : '') + '</small></span>' + (canMerge ? '<em class="xq-dot"></em>' : '') + '</button>';
  }
  var forgeView = null;
  function openForge() {
    if (!window.NaiwaExpForge) return;
    UI.modal.className = 'xp-modal forge'; UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xp-sheet xf-sheet"><button type="button" class="xf-close" data-xc="forgeclose" aria-label="关闭">×</button><div class="xf-host"></div></div>';
    forgeView = NaiwaExpForge.open(UI.modal.querySelector('.xf-host'), { load: PF.load, save: PF.save, sfx: sfx, toast: toast });
    sfx('gem');
  }
  function closeForge() { if (forgeView) forgeView.close(); forgeView = null; UI.modal.hidden = true; UI.modal.innerHTML = ''; if (mode === 'prep') renderPrep(); }
  // 热度契约：首次通关后解锁。收起时只显示一行“热度 N · 奖励 ×”，点开逐条加减
  function heatPanel(r) {
    if (!heatUnlocked(r)) return '<div class="xh-lock"><i></i><span>第一次打倒章节首领，解锁「热度契约」：给自己加难度，换更多奖励</span></div>';
    var sel = MP.cleanSel(r.heat.sel), sum = MP.heatSum(sel), bonus = MP.heatBonus(sel);
    var next = null; C.heat.milestones.forEach(function (m) { if (!next && r.heat.claimed.indexOf(m[0]) < 0) next = m; });
    var head = '<button type="button" class="xh-head' + (UI.heatOpen ? ' open' : '') + '" data-xc="heat"><i class="xh-flame"></i><b>热度 ' + sum + '</b><small>奖励 ×' + bonus.toFixed(2) + (r.heat.best ? ' · 最高 ' + r.heat.best : '') + (next ? ' · 热度 ' + next[0] + ' 首通送 ' + next[1] + ' 星砂' : '') + '</small><em></em></button>';
    if (!UI.heatOpen) return '<div class="xh">' + head + '</div>';
    return '<div class="xh open">' + head + '<div class="xh-list">' + C.heat.contracts.map(function (c) {
      var n = sel[c.id] | 0;
      return '<div class="xh-row' + (n ? ' on' : '') + '"><div><b>' + esc(c.name) + (c.max > 1 ? ' <i>' + n + '/' + c.max + '</i>' : '') + '</b><small>' + esc(c.tip) + (c.max > 1 ? '（每档）' : '') + '</small></div>' +
        '<span class="xh-heat">+' + c.heat + '</span>' +
        '<button type="button" class="xh-btn" data-xc="heat-:' + c.id + '"' + (n ? '' : ' disabled') + ' aria-label="减少">−</button>' +
        '<button type="button" class="xh-btn" data-xc="heat+:' + c.id + '"' + (n < c.max ? '' : ' disabled') + ' aria-label="增加">＋</button></div>';
    }).join('') + '</div></div>';
  }
  function heatChange(id, d) {
    var rec = PF.load(), r = PF.rogue(rec), c = MP.contract(id); if (!c) return;
    var n = Math.max(0, Math.min(c.max, (r.heat.sel[id] | 0) + d));
    if (n) r.heat.sel[id] = n; else delete r.heat.sel[id];
    PF.save(rec); sfx(d > 0 ? 'fuse' : 'swish'); renderPrep();
  }
  function showPrep() {
    if (!H) return;
    hookRender();
    if (!assets() || !A.model || !renderer) { try { H.toast('奶蛙还没准备好，等一下再来'); } catch (e) {} return; }
    ensureLayer();
    try { if (!S) buildPrepScene(); } catch (e) { console.warn('[expedition] build', e); disposeScene(); try { H.toast('探险地图没建好，换一次试试'); } catch (x) {} return; }
    try { if (!S.stage) S.stage = buildStage(); } catch (e) { console.warn('[expedition] stage', e); S.stage = null; }
    on = true; mode = 'prep';
    PX.t = 0; PX.yaw = 0; PX.vel = 0; PX.drag = null; PX.taps = 0; PX.turned = false;
    prepPokeInit();
    document.documentElement.classList.add('xp-on');
    UI.root.hidden = false; UI.root.className = 'xp-layer prep';
    UI.prep.hidden = false; UI.modal.hidden = true;
    renderPrep();
    if (S.P) { S.P.pivot.position.set(0, 0, 0); S.P.pivot.rotation.set(0, 0.25, 0); }
    attachWeapon(S.P, C.weapons[UI.prepSel.wi].id);
    S.camT.set(0, 0, 0);
    loadVoices();
    lastT = 0; if (!raf) raf = requestAnimationFrame(loop);
  }
  // ================================================================ 0.10.205 难度 / 推荐战力 / 星渊无限塔 / 战败复盘
  var DIFFS = C.diffs || [{ id: 'normal', name: '普通', hp: 1, dmg: 1, reward: 1, rec: 1 }];
  function diffOf(id) { for (var i = 0; i < DIFFS.length; i++) if (DIFFS[i].id === id) return DIFFS[i]; return DIFFS[0]; }
  function diffOpen(r, ch, d) {
    if (d.id === 'normal') return true;
    if (d.id === 'hard') return (r.ch.clear[ch.id] | 0) > 0;
    if (d.id === 'nightmare') return ((r.ch.dclear[ch.id] || {}).hard | 0) > 0;
    if (d.id === 'tower') return (r.ch.clear[(C.tower || {}).unlock || 'frost'] | 0) > 0;
    return false;
  }
  function diffLock(d) { return d.id === 'hard' ? '先通关本章普通' : d.id === 'nightmare' ? '先通关本章困难' : d.id === 'tower' ? '先通关第三章' : ''; }
  function curDiff(r, ch) { var d = diffOf(r.ch.diff); return diffOpen(r, ch, d) ? d : DIFFS[0]; }
  function recPower(ch, d, floor) {
    var R0 = C.chRec || [700], i = MP.chapterIndex(ch.id);
    if (d.id === 'tower') return Math.round(R0[0] * Math.pow(1 + ((C.tower || {}).grow || 0.16) * 0.8, Math.max(0, (floor || 1) - 1)));
    return Math.round((R0[i] || R0[R0.length - 1]) * (d.rec || 1));
  }
  // 战力低于推荐：伤害打折、受伤加重（最多 −30% / +30%）
  function suppOf(power, rec) { if (!rec || power >= rec) return { out: 1, inn: 1 }; var k = Math.sqrt(Math.max(0.05, power / rec)); return { out: Math.max(0.7, k), inn: Math.min(1.3, 1 / k) }; }
  function diffMods(M, d) {
    if (!d || d.id === 'normal' || d.id === 'tower') { if (d && d.id === 'tower') { M.elite += d.elite || 0; } return M; }
    M.hp = +(M.hp * d.hp).toFixed(4); M.bossHp = +(M.bossHp * d.hp).toFixed(4); M.dmg = +(M.dmg * d.dmg).toFixed(4);
    M.elite += d.elite || 0; M.eliteN += d.eliteN || 0;
    return M;
  }
  var DSHORT = { normal: '普通', hard: '困难', nightmare: '噩梦', tower: '无限塔' };
  function diffRow(r, ch, power) {
    var cur = curDiff(r, ch), rec = recPower(ch, cur, 1), sp = suppOf(power, rec);
    return '<div class="xr-diff" role="radiogroup" aria-label="难度">' + DIFFS.map(function (d) {
        var open = diffOpen(r, ch, d), on = d.id === cur.id;
        return '<button type="button" role="radio" aria-checked="' + on + '" class="xr-dchip d-' + d.id + (on ? ' on' : '') + (open ? '' : ' lock') + '" data-xc="diff:' + d.id + '">' +
          '<b>' + esc(DSHORT[d.id] || d.name) + '</b><small>' + (open ? (d.id === 'tower' ? '最高 ' + (r.tower.best | 0) + ' 层' : d.reward > 1 ? '收获 ×' + d.reward : '标准') : diffLock(d)) + '</small></button>';
      }).join('') + '</div>' +
      '<p class="xr-rec' + (sp.out < 1 ? ' low' : '') + '"><span class="xr-dinfo">' + esc(cur.name) + (cur.id === 'tower' ? ' · 最高 ' + (r.tower.best | 0) + ' 层' : cur.reward > 1 ? ' · 收获 ×' + cur.reward : '') + ' · </span>推荐战力 <b>' + rec + '</b> · 你的 <b>' + power + '</b>' +
        (sp.out < 1 ? ' · 战力不足：伤害 −' + Math.round((1 - sp.out) * 100) + '%、受伤 +' + Math.round((sp.inn - 1) * 100) + '%' : ' · 稳稳的') + '</p>';
  }
  // 星渊无限塔：一层一层往下打，每 5 层一只首领；每层之间可以带着收获撤离
  function towerNext() {
    var T0 = C.tower || {}, f = ++RUN.tower.floor, boss = f % (T0.bossEvery || 5) === 0, g = T0.grow || 0.16;
    if (!RUN.tower.base) RUN.tower.base = { hp: B.heat.hp, dmg: B.heat.dmg, bossHp: B.heat.bossHp };
    B.heat.hp = +(RUN.tower.base.hp * Math.pow(1 + g, f - 1)).toFixed(3);
    B.heat.dmg = +(RUN.tower.base.dmg * Math.pow(1 + g * 0.5, f - 1)).toFixed(3);
    B.heat.bossHp = +(RUN.tower.base.bossHp * Math.pow(1 + g, f - 1)).toFixed(3);
    var chB = C.chapters[(Math.floor(f / (T0.bossEvery || 5)) - 1 + C.chapters.length) % C.chapters.length];
    var wv = C.waves[Math.min(C.waves.length - 1, Math.floor((f - 1) / 2) % C.waves.length)], name = '星渊 · 第 ' + f + ' 层', tier = Math.min(5, (f / 2) | 0);
    RUN.nodes = f;
    startStage(null, boss ? { type: 'boss', tier: tier, name: name + ' · 首领', boss: chB.boss, wave: wv } : { type: 'battle', tier: tier, name: name, dur: T0.dur || 38, wave: Object.assign({}, wv, { name: name }) });
  }
  function towerCard() {
    mode = 'map'; UI.cardsOpen = false; UI.cardAfter = null; var f = RUN.tower.floor, T0 = C.tower || {};
    B.p.hp = Math.min(B.p.max, B.p.hp + B.p.max * 0.15);
    UI.modal.className = 'xp-modal tower'; UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xp-sheet"><div class="xp-ribbon">第 ' + f + ' 层通过！</div>' +
      '<p class="xp-note">下一层的怪更结实、收获也更多；每 ' + (T0.bossEvery || 5) + ' 层守着一只首领。回了 15% 生命，随时可以带着收获撤离。</p>' +
      '<div class="xp-stats"><span><b>' + f + '</b><small>当前层数</small></span><span><b>' + Math.ceil(B.p.hp) + '/' + B.p.max + '</b><small>生命</small></span><span><b>' + Math.floor(B.bank.cookies) + '</b><small>攒下的饼干</small></span><span><b>' + recPower(RUN.ch, diffOf('tower'), f + 1) + '</b><small>下一层推荐战力</small></span></div>' +
      '<div class="xp-row"><button type="button" class="xp-btn ghost" data-xc="towerout">带着收获撤离</button><button type="button" class="xp-btn" data-xc="towernext">下一层</button></div></div>';
  }
  // 战败复盘手账：死因、建议、离三合一最近的一组、去已通关章节悬赏刷装
  function diagnose() {
    var L = B.lastSrc || {}, rec = PF.load(), r = PF.rogue(rec), bn = bossName(), cause = '', tip = '';
    var MV = { slam: '跳砸', sweep: '横扫', roll: '翻滚冲撞', rain: '糖果雨' };
    if (L.tx === 'storm') { cause = bn + '的全屏震波'; tip = '它半血时会锁血蓄力：打碎 3 根石柱，或者最后黄光亮起时点攻击弹刀，就能打断。'; }
    else if (L.src === 'boss') { cause = bn + '的' + (MV[L.move] || '攻击'); tip = '红圈出现就闪避；黄光时点攻击可以弹刀，还会削它的失衡。'; }
    else if (L.src === 'pine' || L.tx === 'pine') { cause = '爆爆松果倒下后的爆炸'; tip = '打倒头顶有松果标记的怪以后，离红圈远一点。'; }
    else if (L.src === 'prism') { cause = '棱镜水母的反伤泡泡'; tip = '泡泡亮起时先停手，或者弹刀戳破它。'; }
    else if (L.src === 'spore') { cause = '远处蘑菇的孢子'; tip = '红圈落点会跟着你，走动起来就不容易被砸中。'; }
    else if (L.src === 'storm') { cause = '沙暴'; tip = '沙暴来时躲到砂岩柱背后浅色的那一侧，或者站进绿洲圈。'; }
    else if (L.src === 'sea' || L.src === 'void') { cause = L.src === 'sea' ? '滑进冰海' : '掉下云海'; tip = '边缘很危险：贴着中间打，用弹跳云垫换岛。'; }
    else if (L.src === 'vent') { cause = '温泉眼喷发'; tip = '冒白汽时离开温泉眼，把重甲怪引上去。'; }
    else { cause = '被点心怪围住了'; tip = '多用闪避拉开距离；自动巡游时也可以推摇杆接管走位。'; }
    if (B.tx && B.boss && !B.boss.dead && B.tx.heal(B.boss)) tip = '回血小菇还活着时首领只吃三成伤害：先切掉连着绿线的小菇。';
    var pw = PF.power(PF.stats(RUN.wi, rec), { rec: rec }), recP = recPower(RUN.ch, diffOf(RUN.diff), RUN.tower ? RUN.tower.floor : 1);
    var near = null;
    if (FG) {
      var f = FG.ensure(rec), cnt = {};
      Object.keys(f.items).forEach(function (id) { var it = f.items[id]; if (it.tier >= FG.MAXT) return; var k = it.slot + ':' + it.tier; cnt[k] = (cnt[k] || 0) + 1; });
      Object.keys(cnt).forEach(function (k) { if (!near || cnt[k] > near.n) near = { k: k, n: cnt[k] }; });
    }
    var bounty = null; C.chapters.forEach(function (c) { if ((r.ch.clear[c.id] | 0) > 0) bounty = c; });
    var bossHp = B.boss && !B.boss.dead ? Math.round(B.boss.hp / B.boss.max * 100) : 0;
    var h = '<div class="xp-diag"><b class="xp-diag-t">战败复盘</b>' +
      '<p><u>倒下的原因</u>' + esc(cause) + (bossHp ? '（首领还剩 ' + bossHp + '%）' : '') + '</p>' +
      '<p><u>下次可以</u>' + esc(tip) + '</p>' +
      (pw < recP ? '<p class="low"><u>战力</u>' + pw + ' / 推荐 ' + recP + '：先去铁匠铺把神装合一合，或者升一升武器</p>' : '') +
      (near ? '<p><u>铁匠铺</u>「' + esc(FG.cfg.slots[near.k.split(':')[0]].name) + ' · ' + esc(FG.cfg.tiers[+near.k.split(':')[1]].name) + '」有 ' + near.n + ' 件' + (near.n >= 3 ? '，现在就能三合一！' : '，再来 ' + (3 - near.n % 3) + ' 件就能三合一') + '</p>' : '') +
      '<div class="xp-row">' + (FG ? '<button type="button" class="xp-btn ghost" data-xc="forge">去铁匠铺合成</button>' : '') +
      (bounty ? '<button type="button" class="xp-btn" data-xc="bounty:' + bounty.id + '">去「' + esc(bounty.short) + '」悬赏刷装</button>' : '') + '</div></div>';
    return h;
  }
  // 0.10.205 星神降临：60 秒穿上星月礼装 · 欧泊、攻击 ×2.5、马上有超武、2 倍速；结束恢复原样，再说明哪些能长期拥有。每天 1 次。
  var TRIAL_KEY = 'naiwa-trial-v1';
  function trialLeft() { try { var o = JSON.parse(localStorage.getItem(TRIAL_KEY) || '{}'); return o.day === (H && H.day ? H.day() : '') ? 0 : 1; } catch (e) { return 1; } }
  function trialStart() {
    if (!trialLeft()) { toast('今天的星神降临已经用过啦，明天再来'); return; }
    try { localStorage.setItem(TRIAL_KEY, JSON.stringify({ day: H && H.day ? H.day() : '' })); } catch (e) {}
    var CS = window.NaiwaCouture, cs = CS && CS.state ? CS.state() : null;
    UI.trialPrev = cs ? { want: cs.want || null, variant: cs.variant || '' } : null;
    if (CS && CS.wear) { try { CS.wear('astral', 'opal'); } catch (e) {} }
    UI.trial = true;
    if (mode === 'result' || RUN) { UI.modal.hidden = true; mode = 'prep'; removeCamp(); disposeScene(); RUN = null; LS = null; }
    startRun();
  }
  function trialTick(dt) {
    var tr = RUN && RUN.trial; if (!tr || tr.done || mode !== 'run' || UI.paused || UI.cardsOpen || !B) return;
    tr.t -= dt;
    if (!UI.trialChip) { UI.trialChip = document.createElement('div'); UI.trialChip.className = 'xp-trial'; UI.root.appendChild(UI.trialChip); }
    if (UI.trialChip.hidden) UI.trialChip.hidden = false;
    var sec = Math.max(0, Math.ceil(tr.t));
    if (tr.lastSec !== sec) { tr.lastSec = sec; UI.trialChip.textContent = '星神降临 · ' + sec + ' 秒'; }
    if (tr.t <= 0) trialEnd();
  }
  function trialEnd() {
    var tr = RUN && RUN.trial; if (!tr || tr.done) return;
    tr.done = true;
    if (B) { B.st.atk = tr.atk0; if (tr.giveSuper) B.superW = false; }
    if (UI.trialChip) UI.trialChip.hidden = true;
    var CS = window.NaiwaCouture, pv = UI.trialPrev; UI.trialPrev = null;
    if (CS && CS.wear) { try { if (pv && pv.want) CS.wear(pv.want, pv.variant); else CS.wear(null); } catch (e) {} }
    var webM = !!window.__NAIWA_WEB_EDITION__;
    var E = ECO(), ice = E && E.product('naiwa.ice6'), moon = E && E.product('naiwa.card.moon'), iap = !webM && window.NaiwaShop && NaiwaShop.info && (NaiwaShop.info() || {}).iap;
    UI.paused = true;
    UI.modal.className = 'xp-modal pause trial'; UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xp-sheet"><b class="xp-h">星神降临结束啦</b>' +
      '<p class="xp-note">刚才的 60 秒：星月礼装 · 欧泊、攻击 ×2.5、超武、2 倍速。现在已经恢复原样。</p>' +
      (webM
        ? '<ul class="xp-trial-list"><li><b>更强的装备</b><small>铁匠铺三合一、武器突破都能慢慢变强</small></li><li><b>更多特权与典藏</b><small>在 233 乐园搜索「233奶蛙小窝」开放</small></li></ul>'
        : '<ul class="xp-trial-list"><li><b>2 倍速 · 自动走位</b><small>月光旅人卡（' + (moon ? esc(moon.price) : '') + ' / 30 天）长期拥有</small></li>' +
          '<li><b>更强的装备</b><small>' + (ice && !E.ownedOnce('naiwa.ice6') ? '破冰首充礼（' + esc(ice.price) + '）送 SR 套装和金星铃券；' : '') + '铁匠铺三合一、武器突破都能慢慢变强</small></li>' +
          '<li><b>星月礼装</b><small>至臻池（概率公示在祈福页）</small></li></ul>' +
          '<div class="xp-row">' + (iap && ice && !E.ownedOnce('naiwa.ice6') ? '<button type="button" class="xp-btn gold" data-xc="trialbuy:naiwa.ice6">' + esc(ice.price) + ' 首充礼</button>' : '') +
            (iap && moon ? '<button type="button" class="xp-btn gold" data-xc="trialbuy:naiwa.card.moon">' + esc(moon.price) + ' 月卡</button>' : '') + '</div>') +
      '<div class="xp-row"><button type="button" class="xp-btn" data-xc="trialgo">继续探险</button></div></div>';
  }
  function trialApply() {
    if (!RUN || !UI.trial) return; UI.trial = false;
    RUN.trial = { t: 60, atk0: B.st.atk, giveSuper: !B.superW, done: false };
    B.st.atk = B.st.atk * 2.5;
    if (B.tx && !B.superW) B.tx.takeSuper();
    banner('星神降临！', '60 秒满配试用：欧泊礼装 · 超武 · 2 倍速');
  }
  function startRun() {
    var rec = PF.load(), r = PF.rogue(rec);
    r.weapon = UI.prepSel.wi; r.pet = UI.prepSel.pet || ''; PF.save(rec);
    // 0.10.193 这一局去哪一章：公会战按北京日期轮换六章、平时是出发页选的章节
    var SP0 = UI.special || null;
    var ch = SP0 ? guildCh() : curCh(r);
    // 每局重新搭舞台（干净的对象池）
    disposeScene();
    try { buildScene(ch); } catch (e) { console.warn('[expedition] build', e); toast('探险地图没建好，换一次试试'); return; }
    var wi = UI.prepSel.wi, st = PF.stats(wi, rec), res = PF.resonance(), of = outfit();
    st.atk *= 1 + res / 100;
    var WPN = AR ? AR.weapon(wi, st, rec) : C.weapons[wi];   // 0.10.192 形态、突破特性、长按词条
    var team = PF.team(rec);
    var heatSel = heatUnlocked(r) ? MP.cleanSel(r.heat.sel) : {};
    var SP = UI.special || null; UI.special = null;
    var DF = SP ? DIFFS[0] : curDiff(r, ch), pw0 = PF.power(st, { rec: rec, petLevel: team.main ? team.main.level : 0 });
    var SUPP = SP ? { out: 1, inn: 1 } : suppOf(pw0, recPower(ch, DF, 1));
    var BOUNTY = !!UI.bounty && !SP; UI.bounty = false;
    RUN = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), wi: wi, pet: team.main ? team.main.id : '', outfit: of, done: false,
      ch: ch,
      map: SP ? null : MP.generate(Math.random), heatSel: SP ? {} : heatSel, heat: SP ? 0 : MP.heatSum(heatSel), nodes: 0, star: 0, golden: 0, ev: {}, seenEv: [], firstFight: true,
      loot: [], candy: 0, petStar: 0, allies: [], phantomUsed: false, special: SP, blessed: false,
      diff: DF.id, tower: DF.id === 'tower' ? { floor: 0 } : null, bounty: BOUNTY, supp: SUPP };
    if (RUN.tower) { RUN.map = null; RUN.heatSel = {}; RUN.heat = 0; }
    RUN.weapon = WPN;
    LS = LK.newState();
    if (of.couture === 'astral') LK.addBadge(LS, 'astral_crest');
    LK.addBadge(LS, 'cookie_pin');
    var hooks = {};
    B = NaiwaExpBattle.create({
      T: T, scene: S.scene, W: S.W, F: S.F, C: C, st: st, weapon: WPN, chapter: ch, outfit: of, noEnv: !!SP, petLevel: team.main ? team.main.level : 0,
      heat: SP ? MP.heatMods({}) : diffMods(MP.chapterMods(MP.heatMods(RUN.heatSel), ch), DF), hooks: hooks, diff: DF, supp: SUPP,
      sfx: sfx, ui: { num: num, hurt: hurtFx, perfect: perfect, voice: voice, banner: banner, boss: bossUi, wave: waveUi, burstFx: burstFx, finish: finishUi, petStrike: petStrike,
        stageClear: stageClear, revive: reviveUi,
        spot: function (d) { UI.root.classList.add('xp-spot'); clearTimeout(UI.spotT); UI.spotT = setTimeout(function () { UI.root.classList.remove('xp-spot'); }, (d || 0.45) * 1000 + 250); },
        storm: function (on2) { UI.root.classList.toggle('xp-bossstorm', !!on2); },
        weather: function (k) { UI.root.dataset.weather = k || ''; },
        clutch: function () { try { H.vibrate([30, 40, 60]); } catch (e) {} sfx('clutch'); retrig(UI.root, 'xp-clutch', 'xp-clutch2'); },
        comboReady: function (e) { if (SQ) SQ.comboReady(e); },
        eliteDown: function (e) { dropGear('elite', e.x, e.z); },
        bossDown: function (b) { dropGear('boss', b.x, b.z); },
        partBreak: function (b, q) { if (RUN && RUN.special && RUN.special.onPart) { try { RUN.special.onPart(q.id); } catch (e) {} } },
        badgeDrop: function (x, z, boss) { gainBadge(LK.roll(LS, Math.random, { boss: boss, astral: of.couture === 'astral' }), x, z); } }
    });
    B.auto = r.auto; B.autoMove = autoMoveOn(); B.statsDodge = st.dodgeCd;
    // 0.10.204 这一章还没通关：每一关都算关键战斗（悄悄的丝血保护）
    try { var rr0 = PF.rogue(PF.load()); B.firstClear = !SP && !!(ch && !((rr0.ch && rr0.ch.clear || {})[ch.id] > 0)); } catch (e) { B.firstClear = false; }
    // 0.10.186 神装机制 + 助战羁绊 + 公会加成（大锅饭、战鼓、要塞轮换）
    var gb = {}; try { if (window.NaiwaGuild && NaiwaGuild.expBuffs) gb = NaiwaGuild.expBuffs() || {}; } catch (e) { gb = {}; }
    var buffs = { crit: gb.crit || 0, drum: (SP && SP.drum) || gb.drum || 0, weapon: SP && SP.mods && SP.mods.weapon, school: SP && SP.mods && SP.mods.school };
    RUN.guildBuff = gb;
    MECH = window.NaiwaExpMech ? NaiwaExpMech.install(hooks, B, { mechs: (st.forge && st.forge.mechs) || {}, bonds: NaiwaExpMech.bondsOf(team.assist, C.squad), buffs: buffs, weaponId: C.weapons[wi].id, ui: { num: num }, sfx: sfx }) : null;
    SQ = window.NaiwaExpSquad ? NaiwaExpSquad.create({ T: T, scene: S.scene, F: S.F, B: B, st: st, team: team, cfg: C.squad, sfx: sfx, voice: voice, reduced: reduced(),
      ui: { banner: banner, num: num, comboUi: comboUi, reward: squadReward, bubble: phantomBubble },
      makeClone: function () { return NaiwaExpClone.make(T, A, { keepOutfit: false }); } }) : null;
    comboUi(false); UI.ally.hidden = true; UI.allies.hidden = true; UI.phb.hidden = true; lootUi();
    loadAllies();
    attachWeapon(S.P, C.weapons[wi].id);
    UI.paused = false; UI.cardsOpen = false; UI.spinning = false; UI.sel = null; lastHud = {};
    UI.prep.hidden = true; UI.modal.hidden = true; UI.boss.hidden = true; UI.reels.hidden = true;
    if (UI.hud) UI.hud.classList.remove('has-boss');
    var img = UI.atk.querySelector('img'); img.src = './' + C.weapons[wi].art;
    UI.atk.querySelector('b').textContent = C.weapons[wi].name.slice(-2);
    rackUi();
    if (RUN.tower) B.noBossEnd = true;
    trialApply();
    if (SP) startSpecial(SP); else if (RUN.tower) towerNext(); else showMap();
    if (BOUNTY) setTimeout(function () { banner('悬赏刷装', '这一局神装掉落 ×2'); }, 600);
    if (SUPP.out < 1) setTimeout(function () { toast('战力低于推荐：伤害 −' + Math.round((1 - SUPP.out) * 100) + '%，受伤 +' + Math.round((SUPP.inn - 1) * 100) + '%'); }, 1400);
    lastT = 0;
  }

  // ------------------------------------------------------------ 0.10.184 章节路线：地图 → 节点（战斗 / 精英 / 奇遇 / 宝箱 / 营火 / Boss）→ 地图 …
  var RT = C.route || {};
  function heatUnlocked(r) { return (r.wins | 0) > 0; }
  function chOf(id) { return MP.chapter(id); }
  function chOpen(r, id) { return r.ch.open.indexOf(id) >= 0; }
  function curCh(r) { r = r || PF.rogue(PF.load()); return chOf(r.ch.sel); }
  function guildCh() { var d = Math.floor((Date.now() + 8 * 3600e3) / 864e5); return C.chapters[d % C.chapters.length]; }
  function bossName(b) { b = b || (B && B.boss); return b && b.BC && b.BC.name ? String(b.BC.name).split(' · ')[0] : MP.bossShort(RUN && RUN.ch); }
  function standStill() { var p = B.p; p.x = 0; p.z = 2; p.vx = p.vz = 0; p.fx = 0; p.fz = 1; p.hold = false; p.dash = null; p.air = 0; p.y = 0; p.swing = 0; }
  function showMap(sel) {
    if (!B || !RUN) return;
    mode = 'map'; UI.paused = false; UI.cardsOpen = false; UI.cardAfter = null;
    UI.root.className = 'xp-layer map';
    UI.modal.hidden = true; UI.boss.hidden = true; UI.reels.hidden = true;
    if (UI.hud) UI.hud.classList.remove('has-boss');
    standStill();
    var M = RUN.map, can = MP.reachable(M);
    if (sel == null || can.indexOf(sel) < 0) sel = can.length === 1 ? can[0] : null;
    UI.mapSel = sel;
    var n = sel ? MP.node(M, sel) : null, K = n ? RT.kinds[n.kind] : null;
    var row = M.cur ? MP.node(M, M.cur).row + 1 : 0;
    var hp = Math.ceil(B.p.hp);
    UI.map.hidden = false;
    UI.map.innerHTML =
      '<div class="xm-head"><div class="xm-title"><b>' + esc(RUN.ch.name) + '</b><small>第 ' + Math.min(row + 1, M.rows.length) + ' / ' + M.rows.length + ' 站' + (RUN.heat ? ' · 热度 ' + RUN.heat : '') + '</small></div>' +
        '<div class="xm-stats"><span class="hp"><i></i>' + hp + '/' + B.p.max + '</span><span class="ck"><img src="./assets/care/food/cookie.webp" alt="">' + Math.floor(B.bank.cookies) + '</span><span class="lv">Lv ' + B.level + '</span></div></div>' +
      '<div class="xm-board">' + MP.svg(M, { w: 340, h: 430 }) + '</div>' +
      '<div class="xm-info">' + (n ? '<div class="xm-pick" style="--k:' + K.color + '"><svg viewBox="-16 -16 32 32">' + MP.ICON[n.kind] + '</svg><div><b>' + esc(K.name) + '</b><small>' + esc(K.tip) + '</small></div></div>' +
          '<button type="button" class="xp-btn go" data-xc="go:' + n.id + '">走这条路</button>'
        : '<p class="xm-hint">点一个亮着的小圆点，选择下一站</p>') + '</div>' +
      '<div class="xm-foot"><button type="button" class="xm-quit" data-xc="mapquit">先回去（带走 ' + Math.round(C.reward.keepOnLose * 100) + '%）</button></div>';
  }
  function mapPick(id) {
    var can = MP.reachable(RUN.map);
    if (can.indexOf(id) < 0) { toast('这条路现在走不到，先走亮着的那几站'); return; }
    sfx('gem'); showMap(id);
  }
  function enterNode(id) {
    var n = MP.go(RUN.map, id); if (!n) return;
    RUN.nodes++;
    UI.map.hidden = true;
    if (n.kind === 'battle' || n.kind === 'elite' || n.kind === 'boss') startStage(n);
    else if (n.kind === 'event') showEvent(n);
    else if (n.kind === 'treasure') showTreasure(n);
    else if (n.kind === 'camp') showCamp(n);
  }
  function startStage(n, over) {
    var cfg = over || MP.stageCfg(n, RUN.ch);
    B.beginStage(cfg);
    if (RUN.golden) { RUN.goldenAt = (RUN.goldenAt || 0) + RUN.golden; RUN.golden = 0; }
    S.camT.set(B.p.x, 0, B.p.z);
    mode = 'run'; UI.paused = false; UI.cardsOpen = false; UI.cardAfter = null; lastHud = {};
    UI.root.className = 'xp-layer run'; UI.map.hidden = true; UI.modal.hidden = true;
    rackUi();
    if (RUN.firstFight) {
      RUN.firstFight = false;
      if (!('ontouchstart' in window) && !UI.keysSeen) { UI.keys.hidden = false; setTimeout(function () { UI.keys.hidden = true; }, 7000); UI.keysSeen = true; }
      toast(!B.auto ? '黄光时点攻击 = 完美弹刀，红光时点闪避 = 魔女时间'
        : B.autoMove ? '自动巡游开着：奶蛙会自己走、自己打；推摇杆随时接管，黄光点攻击弹刀，红光点闪避'
        : (window.__NAIWA_WEB_EDITION__ ? '自动巡游开着：奶蛙自己瞄准开打，你推摇杆走位，黄光点攻击弹刀，红光点闪避' : '自动巡游开着：奶蛙自己瞄准开打，你推摇杆走位；开月光旅人卡后它会自己走位'));
      // 0.10.186 神装「开局祝福」：开场先挑一个流派直接升到 3 级（欧泊 4 级）
      var bk = MECH && MECH.state().mechs.blessing;
      if (bk && !RUN.blessed && !RUN.special) {
        RUN.blessed = true;
        setTimeout(function () {
          if (!on || !B || mode !== 'run' || UI.cardsOpen) return;
          var ks = Object.keys(C.schools).filter(function (k) { return !B.skills[k]; }).sort(function () { return Math.random() - 0.5; }).slice(0, 3);
          openCards({ extra: true, title: '开局祝福', sub: '神装的祝福：挑一个流派直接升到 ' + (bk >= 2 ? 4 : 3) + ' 级', force: ks.map(function (k) { return { kind: 'school', id: k, lv: bk >= 2 ? 4 : 3, bless: true, tier: 3 }; }) });
        }, 1500);
      }
    }
    lastT = 0;
  }
  // 战斗规则清场后调用：停一下 → 升级卡 → 精英奖励 → 回地图
  function stageClear(St) {
    if (!B || B.over) return;
    if (RUN && RUN.special) { banner('要塞拿下！', '星屿上插上了我们的旗子'); B.finish(true); return; }
    mode = 'clear';
    B.p.hold = false; B.p.vx = B.p.vz = 0;
    var runId = RUN ? RUN.id : '', seq = RUN ? (RUN.stageSeq = (RUN.stageSeq | 0) + 1) : 0;
    banner(St.type === 'elite' ? '精英巢清空！' : '清场啦！', '剩下的点心怪变成了糖星');
    try { var Ep = ECO(); if (Ep && Ep.piggyAdd && !RUN.special) { var ga = Ep.piggyAdd(Ep.cfg.piggy.perStage, 'st:' + RUN.id + ':' + B.stages); if (ga && !window.__NAIWA_WEB_EDITION__) num(B.p.x, 3.4, B.p.z, '存钱罐 +' + ga + ' 星钻', 'gold'); } } catch (e) {}
    voice('nice', 0.6);
    setTimeout(function () {
      if (!on || !B || B.over || !RUN || RUN.id !== runId || RUN.stageSeq !== seq || mode !== 'clear') return;
      try { afterStage(St); } catch (e) {
        console.warn('[expedition] afterStage', e);
        try { if (RUN && RUN.tower) towerCard(); else showMap(); } catch (e2) {}
      }
    }, 1200);
  }
  function chain(list, done) {
    var i = 0;
    (function nx() { if (!on || !B || B.over) return; if (i >= list.length) { done(); return; } list[i++](nx); })();
  }
  function levelCards(next) { if (B.pendingLv > 0) openCards({ after: function () { levelCards(next); } }); else next(); }
  function afterStage(St) {
    if (!on || !B || B.over) return;
    var steps = [levelCards];
    if (St.type === 'elite') steps.push(function (next) {
      var ER = RT.eliteReward || {};
      B.bank.cookies += ER.cookies || 0;
      if (Math.random() < (ER.badge || 0)) gainBadge(LK.roll(LS, Math.random, { astral: B.astral }));
      openCards({ extra: true, rare: true, title: '精英的宝物', sub: '稀有以上，三选一', after: next });
    });
    // 0.10.205 第一章还没通关：前三次清场各送一件神装胚子（星绿 / 雾蓝）
    try {
      if (RUN.ch && RUN.ch.id === C.chapters[0].id && B.firstClear && FG && (RUN.gift | 0) < 3 && St.type !== 'boss') { RUN.gift = (RUN.gift | 0) + 1; dropGear('gift', B.p.x + 1, B.p.z - 1, 0, FG.make(null, RUN.gift === 3 ? 1 : 0)); }
    } catch (e) { console.warn('[expedition] gift', e); }
    chain(steps, function () { if (RUN && RUN.tower) towerCard(); else showMap(); });
  }

  // 奇遇
  function evApi() {
    return {
      rng: Math.random, state: RUN.ev, sfx: sfx,
      cookies: function () { return Math.floor(B.bank.cookies); },
      addCookies: function (v) { B.bank.cookies = Math.max(0, B.bank.cookies + v); },
      addStar: function (v) { RUN.star += v; },
      hp: function () { return B.p.hp; }, max: function () { return B.p.max; },
      heal: function (v) { B.p.hp = Math.min(B.p.max, B.p.hp + Math.round(v)); sfx('heal'); S.F.burst(B.p.x, 1.2, B.p.z, { n: 8, color: 0xff8fb6, shape: 'heart', speed: 1.5, up: 3, grav: -1, size: 0.45 }); },
      hurt: function (v) { B.p.hp = Math.max(1, B.p.hp - Math.round(v)); hurtFx(); },
      gauge: function (v) { B.gauge = Math.min(100, B.gauge + v); },
      golden: function (n) { RUN.golden += n; },
      badge: function () { gainBadge(LK.roll(LS, Math.random, { astral: B.astral })); },
      simplify: function () { var g = LK.simplify(LS); return g ? LK.SYMBOLS[g].name : ''; },
      hasBadge: function () { return LS.rack.some(Boolean); },
      dupBadge: function () { var list = LS.rack.filter(Boolean), b = list[Math.floor(Math.random() * list.length)]; gainBadge(b.id); return LK.BADGES[b.id].name; },
      trainable: function () { return Object.keys(B.skills).some(function (k) { return B.skills[k] < 5; }); },
      train: function () {
        var ks = Object.keys(B.skills).filter(function (k) { return B.skills[k] < 5; }), k = ks[Math.floor(Math.random() * ks.length)];
        var aw = B.takeCard({ kind: 'school', id: k, lv: B.skills[k] + 1 });
        if (aw) banner('超武觉醒！', C.schools[aw].super);
        return C.schools[k].name + ' Lv' + B.skills[k];
      },
      cards: function (opt) { RUN.queue = opt; },
      // 0.10.186：奇遇掉神装（tierMin 保底品质）；伤害 / 暴击类的临时祝福；对子变三连（发条老虎机）
      loot: function (tierMin) {
        var it = dropGear('event', B.p.x, B.p.z, tierMin);
        return it ? FG.cfg.tiers[it.tier].name + '「' + FG.name(it) + '」' : '';
      },
      atkUp: function (k) { B.st.atk *= 1 + k; },
      critUp: function (k) { B.st.crit = Math.min(0.85, B.st.crit + k); },
      maxUp: function (v) { B.p.max += v; B.p.hp += v; },
      spin: function (golden) { if (golden) RUN.golden += 1; else B.spinQueue += 1; }
    };
  }
  var EV_ART = {
    mushroom: '<ellipse cx="40" cy="58" rx="16" ry="14" fill="#fff6e8" stroke="#7a4a2a" stroke-width="3"/><path d="M12 44c0-22 56-22 56 0z" fill="#ff7a6b" stroke="#7a4a2a" stroke-width="3"/><circle cx="28" cy="34" r="4" fill="#fff"/><circle cx="48" cy="30" r="5" fill="#fff"/><rect x="26" y="8" width="28" height="12" rx="3" fill="#4b3a5a"/><rect x="20" y="18" width="40" height="5" rx="2" fill="#4b3a5a"/><circle cx="34" cy="58" r="2" fill="#3a2a1a"/><circle cx="46" cy="58" r="2" fill="#3a2a1a"/>',
    pet: '<ellipse cx="40" cy="52" rx="22" ry="18" fill="#fff1c9" stroke="#8a5a2a" stroke-width="3"/><path d="M22 38l-4-16 14 10M58 38l4-16-14 10" fill="#fff1c9" stroke="#8a5a2a" stroke-width="3" stroke-linejoin="round"/><circle cx="32" cy="50" r="3" fill="#3a2a1a"/><circle cx="48" cy="50" r="3" fill="#3a2a1a"/><path d="M37 58q3 3 6 0" stroke="#3a2a1a" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M30 66l2 4M50 66l-2 4" stroke="#9fd8ff" stroke-width="3" stroke-linecap="round"/>',
    spring: '<ellipse cx="40" cy="56" rx="30" ry="12" fill="#bfeaff" stroke="#4b8fb8" stroke-width="3"/><ellipse cx="40" cy="54" rx="18" ry="5" fill="#fff" opacity=".7"/><path d="M28 30l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" fill="#ffd76a" stroke="#c99a2a" stroke-width="2" stroke-linejoin="round"/><circle cx="54" cy="26" r="3" fill="#ffd76a"/><circle cx="60" cy="38" r="2" fill="#fff27a"/>',
    stall: '<rect x="14" y="36" width="52" height="28" rx="4" fill="#ffe7b8" stroke="#8a5530" stroke-width="3"/><path d="M10 36l6-16h48l6 16z" fill="#ff9fbf" stroke="#8a5530" stroke-width="3" stroke-linejoin="round"/><path d="M22 20l-2 16M34 20v16M46 20v16M58 20l2 16" stroke="#fff" stroke-width="4"/><circle cx="28" cy="50" r="6" fill="#9fe3ff"/><circle cx="42" cy="50" r="6" fill="#ffd76a"/><circle cx="56" cy="50" r="6" fill="#c3a6ff"/>',
    dummy: '<rect x="36" y="24" width="8" height="46" rx="2" fill="#c98a52" stroke="#7a4a2a" stroke-width="3"/><ellipse cx="40" cy="22" rx="14" ry="14" fill="#e8b27a" stroke="#7a4a2a" stroke-width="3"/><path d="M20 40h40" stroke="#7a4a2a" stroke-width="6" stroke-linecap="round"/><path d="M34 18l4 4M46 18l-4 4" stroke="#7a4a2a" stroke-width="2.5" stroke-linecap="round"/><path d="M34 28q6-4 12 0" stroke="#7a4a2a" stroke-width="2.5" fill="none"/>',
    cauldron: '<circle cx="30" cy="14" r="5" fill="#c3a6ff" stroke="#6a4a9a" stroke-width="2"/><circle cx="44" cy="8" r="4" fill="#e6d8ff" stroke="#6a4a9a" stroke-width="2"/><circle cx="50" cy="18" r="3" fill="#c3a6ff"/><path d="M12 32h56c0 22-10 34-28 34S12 54 12 32z" fill="#4b3a5a" stroke="#2a1f33" stroke-width="3"/><ellipse cx="40" cy="32" rx="28" ry="7" fill="#9b6bff" stroke="#2a1f33" stroke-width="3"/><ellipse cx="34" cy="31" rx="6" ry="2" fill="#e6d8ff"/><path d="M20 66l-4 8M60 66l4 8" stroke="#2a1f33" stroke-width="4" stroke-linecap="round"/><path d="M22 74q18-8 36 0" stroke="#ff9a3d" stroke-width="4" fill="none" stroke-linecap="round"/>',
    slots: '<rect x="14" y="16" width="44" height="52" rx="8" fill="#f3c45a" stroke="#8a5530" stroke-width="3"/><rect x="20" y="26" width="32" height="18" rx="3" fill="#fff6e0" stroke="#8a5530" stroke-width="2.5"/><path d="M30 26v18M42 26v18" stroke="#8a5530" stroke-width="2"/><path d="M25 35l1.5 3 3 .3-2.3 2 .7 3-2.9-1.6-2.9 1.6.7-3-2.3-2 3-.3z" fill="#ffb3cf"/><circle cx="36" cy="35" r="3.5" fill="#9fe3ff"/><circle cx="47" cy="35" r="3.5" fill="#9fe3ff"/><rect x="24" y="52" width="24" height="6" rx="3" fill="#8a5530"/><path d="M58 26h6v18" stroke="#8a5530" stroke-width="3" fill="none"/><circle cx="64" cy="22" r="5" fill="#ff7a6b" stroke="#8a5530" stroke-width="2.5"/>',
    barter: '<ellipse cx="38" cy="54" rx="24" ry="14" fill="#8fc47a" stroke="#4a6a3a" stroke-width="3"/><path d="M22 50q16-14 32 0" stroke="#4a6a3a" stroke-width="2.5" fill="none"/><circle cx="64" cy="50" r="7" fill="#b6d99a" stroke="#4a6a3a" stroke-width="3"/><circle cx="66" cy="48" r="1.6" fill="#2a3a1a"/><path d="M26 66l-2 6M50 66l2 6" stroke="#4a6a3a" stroke-width="4" stroke-linecap="round"/><path d="M20 22h32l4 24H16z" fill="#e8b27a" stroke="#7a4a2a" stroke-width="3" stroke-linejoin="round"/><path d="M30 22c0-8 12-8 12 0" stroke="#7a4a2a" stroke-width="3" fill="none"/><path d="M36 30l2 4 4 .5-3 2.8.8 4.2-3.8-2-3.8 2 .8-4.2-3-2.8 4-.5z" fill="#ffd76a"/>',
    mirror: '<path d="M40 6v8" stroke="#8a5530" stroke-width="3"/><ellipse cx="40" cy="42" rx="22" ry="27" fill="#f3d48a" stroke="#8a5530" stroke-width="3"/><ellipse cx="40" cy="42" rx="16" ry="21" fill="#dff3ff"/><path d="M30 30l8-6M28 40l14-10" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
  };
  function showEvent(n) {
    var id = MP.pickEvent(Math.random, RUN.seenEv); RUN.seenEv.push(id);
    RUN.evId = id; mode = 'event'; UI.cardsOpen = false; UI.cardAfter = null;
    UI.root.className = 'xp-layer scene';
    renderEvent(null);
    sfx('magic');
  }
  function renderEvent(result) {
    var D = MP.EVENTS[RUN.evId], api = evApi(), opts = D.options(api);
    UI.evOpts = opts;
    var done = result != null && !D.shop;
    UI.modal.className = 'xp-modal event'; UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xp-sheet xe-sheet">' +
      '<div class="xe-art"><svg viewBox="0 0 80 80">' + (EV_ART[D.art] || '') + '</svg></div>' +
      '<div class="xp-ribbon small">' + esc(D.title) + '</div>' +
      '<p class="xe-text">' + esc(D.text) + '</p>' +
      (result ? '<p class="xe-result">' + esc(result) + '</p>' : '') +
      (done ? '<div class="xp-row"><button type="button" class="xp-btn go" data-xc="evdone">继续赶路</button></div>' :
        '<div class="xe-opts">' + opts.map(function (o, i) {
          var why = o.can ? o.can(api) : '';
          return '<button type="button" class="xe-opt"' + (why ? ' disabled' : '') + ' data-xc="ev:' + i + '"><b>' + esc(o.label) + '</b><small>' + esc(why || o.sub || '') + '</small></button>';
        }).join('') + '</div>') +
      '<div class="xe-bar"><span class="hp"><i></i>' + Math.ceil(B.p.hp) + '/' + B.p.max + '</span><span class="ck"><img src="./assets/care/food/cookie.webp" alt="">' + Math.floor(B.bank.cookies) + '</span>' + (RUN.star ? '<span class="st"><img src="./star-sand.svg" alt="">+' + RUN.star + '</span>' : '') + '</div>' +
      '</div>';
  }
  function eventChoose(i) {
    var o = UI.evOpts && UI.evOpts[i]; if (!o) return;
    var api = evApi(); if (o.can && o.can(api)) return;
    var msg = o.run(api) || '';
    var D = MP.EVENTS[RUN.evId];
    if (D.shop && o.keep) { renderEvent(msg); if (RUN.queue) eventDone(true); return; }
    renderEvent(msg);
    if (D.shop) eventDone();
  }
  function eventDone(stay) {
    var q = RUN.queue; RUN.queue = null;
    var back = stay ? function () { renderEvent('还想买点别的吗？'); } : function () { showMap(); };
    if (q) { UI.modal.hidden = true; openCards({ extra: true, rare: q.rare, title: q.title, sub: '稀有以上，三选一', after: back }); }
    else back();
  }

  // 宝箱
  function showTreasure(n) {
    mode = 'treasure'; UI.cardsOpen = false; UI.cardAfter = null; UI.chestOpen = false;
    UI.root.className = 'xp-layer scene';
    UI.modal.className = 'xp-modal treasure'; UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xt-box"><button type="button" class="xt-chest" data-xc="chest" aria-label="打开宝箱"><svg viewBox="0 0 120 100"><g class="xt-lid"><path d="M14 46c0-30 92-30 92 0z" fill="#ffd76a" stroke="#8a5530" stroke-width="4"/><path d="M14 46h92" stroke="#8a5530" stroke-width="4"/><path d="M56 20h8v26h-8z" fill="#e8a75c" stroke="#8a5530" stroke-width="3"/></g>' +
      '<rect x="14" y="46" width="92" height="44" rx="8" fill="#e8a75c" stroke="#8a5530" stroke-width="4"/><path d="M14 60h92" stroke="#8a5530" stroke-width="3"/><rect x="52" y="50" width="16" height="18" rx="4" fill="#fff6c8" stroke="#8a5530" stroke-width="3"/></svg><i class="xt-glow"></i></button>' +
      '<b class="xt-say">点一下，打开宝箱</b></div>';
    sfx('gem');
  }
  function openChest() {
    if (mode !== 'treasure' || UI.chestOpen) return;
    UI.chestOpen = true;
    var runId = RUN ? RUN.id : '';
    var TC = (RT.treasure || {}).cookies || [18, 30], ck = TC[0] + Math.floor(Math.random() * (TC[1] - TC[0] + 1));
    B.bank.cookies += ck;
    UI.modal.querySelector('.xt-box').classList.add('open');
    var lg = dropGear('chest', B.p.x, B.p.z + 1);
    UI.modal.querySelector('.xt-say').textContent = '饼干 +' + ck + (lg ? '，一件「' + FG.name(lg) + '」' : '') + '，还有一叠闪亮的卡！';
    S.F.burst(B.p.x, 1.4, B.p.z + 1, { n: 30, colors: [0xffd76a, 0xffffff, 0xff9fbf], shapes: ['star', 'candy'], speed: 6, up: 7, size: 0.5, life: 1 });
    if (SFX()) SFX().play(lg && lg.tier >= 3 ? 'jackpot' : 'chest'); else { sfx('win'); voice('nice', 0.6); }
    setTimeout(function () {
      UI.chestOpen = false;
      if (!on || !B || !RUN || RUN.id !== runId || mode !== 'treasure') return;
      UI.modal.hidden = true;
      openCards({ extra: true, rare: true, title: '宝箱里的卡', sub: '稀有以上，三选一', after: function () { showMap(); } });
    }, 1100);
  }

  // 营火：三选一（回血 / 修炼 / 许愿），旁边点起一堆 3D 篝火（用暖光精灵 + 地面光晕替代动态 PointLight，避免全场景着色器重编译）
  var camp = null;
  function buildCamp() {
    if (camp || !S || !S.scene) return;
    var g = new T.Group(), logM = new T.MeshToonMaterial({ color: 0x9a6236 }), stoneM = new T.MeshToonMaterial({ color: 0xd9d2c4 });
    for (var i = 0; i < 3; i++) { var lg = new T.Mesh(new T.CylinderGeometry(0.13, 0.15, 1.3, 8), logM); lg.rotation.z = Math.PI / 2; lg.rotation.y = i * Math.PI / 3; lg.position.y = 0.14; g.add(lg); }
    for (i = 0; i < 8; i++) { var st = new T.Mesh(new T.DodecahedronGeometry(0.16, 0), stoneM); var a = i / 8 * Math.PI * 2; st.position.set(Math.cos(a) * 0.78, 0.08, Math.sin(a) * 0.78); g.add(st); }
    var fl = new T.Mesh(new T.ConeGeometry(0.36, 1.05, 10, 1, true), new T.MeshBasicMaterial({ color: 0xffa83d, transparent: true, opacity: 0.92, depthWrite: false })); fl.position.y = 0.72; g.add(fl);
    var core = new T.Mesh(new T.ConeGeometry(0.2, 0.6, 8, 1, true), new T.MeshBasicMaterial({ color: 0xfff2a8, transparent: true, opacity: 0.95, depthWrite: false })); core.position.y = 0.52; g.add(core);
    var cv = document.createElement('canvas'); cv.width = cv.height = 128;
    var cg = cv.getContext('2d'), gr = cg.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,212,130,0.75)'); gr.addColorStop(0.45, 'rgba(255,168,84,0.35)'); gr.addColorStop(1, 'rgba(255,168,84,0)');
    cg.fillStyle = gr; cg.fillRect(0, 0, 128, 128);
    var gTex = new T.CanvasTexture(cv);
    var haloMat = new T.SpriteMaterial({ map: gTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    var halo = new T.Sprite(haloMat); halo.position.y = 0.95; halo.scale.set(2.8, 2.8, 1); g.add(halo);
    var gndMat = new T.MeshBasicMaterial({ map: gTex, transparent: true, opacity: 0.7, depthWrite: false, blending: T.AdditiveBlending });
    var gnd = new T.Mesh(new T.CircleGeometry(2.6, 24), gndMat); gnd.rotation.x = -Math.PI / 2; gnd.position.y = 0.025; gnd.renderOrder = 2; g.add(gnd);
    g.position.set(-2.1, 0, 1.6);
    S.scene.add(g);
    camp = { g: g, fl: fl, core: core, halo: halo, gndMat: gndMat, gTex: gTex, t: 0, mats: [logM, stoneM, fl.material, core.material, haloMat, gndMat] };
  }
  function removeCamp() {
    if (!camp) return;
    if (camp.g.parent) camp.g.parent.remove(camp.g);
    camp.g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    camp.mats.forEach(function (m) { m.dispose(); });
    if (camp.gTex) camp.gTex.dispose();
    camp = null;
  }
  function updateCamp(dt) {
    if (!camp || !S) return;
    camp.t += dt;
    var f = 1 + Math.sin(camp.t * 13) * 0.07 + Math.sin(camp.t * 7.3) * 0.05;
    camp.fl.scale.set(f, 1 + Math.sin(camp.t * 9) * 0.12, f); camp.core.scale.set(1, f, 1);
    var glow = 2.6 + Math.sin(camp.t * 11) * 0.25;
    camp.halo.scale.set(glow, glow, 1);
    camp.gndMat.opacity = 0.65 + Math.sin(camp.t * 11) * 0.1;
    if (Math.random() < 0.25 && S.F) S.F.burst(camp.g.position.x, 1.1, camp.g.position.z, { n: 1, colors: [0xffd06a, 0xff9a3d], shape: 'dot', speed: 0.4, up: 2.2, grav: -0.6, size: 0.35, life: 0.9 });
  }
  function showCamp(n) {
    mode = 'camp'; UI.cardsOpen = false; UI.cardAfter = null;
    UI.root.className = 'xp-layer scene';
    buildCamp();
    B.p.fx = -0.6; B.p.fz = 0.8;
    var CP = RT.camp || {}, heal = Math.round(B.p.max * (CP.heal || 0.4) * (B.heat.noRegen ? 0.5 : 1));
    var canTrain = Object.keys(B.skills).some(function (k) { return B.skills[k] < 5; });
    UI.modal.className = 'xp-modal camp'; UI.modal.hidden = false;
    UI.modal.innerHTML = '<div class="xp-sheet xc-sheet"><div class="xp-ribbon small">营火</div><p class="xe-text">噼啪噼啪，坐下歇一歇。前面就是' + esc(MP.bossShort(RUN.ch)) + '的地盘了，只能做一件事：</p>' +
      '<div class="xe-opts">' +
        '<button type="button" class="xe-opt" data-xc="camp:heal"><b>烤棉花糖</b><small>回复 ' + heal + ' 生命（现在 ' + Math.ceil(B.p.hp) + '/' + B.p.max + '）</small></button>' +
        '<button type="button" class="xe-opt"' + (canTrain ? '' : ' disabled') + ' data-xc="camp:train"><b>对着火光修炼</b><small>' + (canTrain ? '选一个学过的流派 +1 级' : '没有能再练的流派') + '</small></button>' +
        '<button type="button" class="xe-opt" data-xc="camp:wish"><b>对着星星许愿</b><small>首领战开场连摇 ' + (CP.wish || 2) + ' 次黄金发条</small></button>' +
      '</div></div>';
    sfx('fuse');
  }
  function campChoose(k) {
    var CP = RT.camp || {}, runId = RUN ? RUN.id : '';
    UI.modal.hidden = true;
    var back = function () { if (!on || !B || !RUN || RUN.id !== runId || mode !== 'camp-busy') return; removeCamp(); showMap(); };
    if (k === 'heal') { evApi().heal(B.p.max * (CP.heal || 0.4) * (B.heat.noRegen ? 0.5 : 1)); toast('暖乎乎的，生命回来了'); setTimeout(back, 900); }
    else if (k === 'train') openCards({ extra: true, train: true, title: '对着火光修炼', sub: '选一个流派 +1 级', after: back });
    else { RUN.golden += CP.wish || 2; toast('流星划过：首领战开场会连摇 ' + (CP.wish || 2) + ' 次黄金发条'); S.F.burst(B.p.x, 4, B.p.z, { n: 20, colors: [0xffd76a, 0xffffff], shape: 'star', speed: 3, up: 2, size: 0.5, life: 1.2 }); sfx('awaken'); setTimeout(back, 1000); }
  }
  function onClick(k, b) {
    var p = k.split(':');
    if (p[0] === 'slot') { if (LS && mode === 'run') slotClick(+p[1]); return; }
    if (p[0] === 'pending') { if (LS) { var d = LK.dropPending(LS); rackUi(); if (d) toast('丢掉了「' + LK.BADGES[d.id].name + '」'); } return; }
    if (p[0] === 'card') { pickCard(+p[1]); return; }
    if (p[0] === 'wup') { doUp(+p[1], +p[2] || 1); return; }
    if (p[0] === 'wfill') { doFill(+p[1]); return; }
    if (p[0] === 'wroll') { doReroll(+p[1]); return; }
    if (p[0] === 'wkeep') { doKeep(+p[1], p[2] === '1'); return; }
    if (p[0] === 'wlock') { doLock(+p[1], +p[2]); return; }
    if (p[0] === 'wform') { doForm(+p[1], +p[2]); return; }
    if (k === 'migok') { migSeen(); return; }
    if (p[0] === 'wpn') { var rec = PF.load(), was = PF.weaponIndex(rec); PF.rogue(rec).weapon = +p[1]; PF.save(rec); if (was !== +p[1]) UI.wswap = { i: +p[1], t: Date.now() }; renderPrep(); attachWeapon(S.P, C.weapons[+p[1]].id); sfx('slash'); if (was !== +p[1]) toast('换上了' + C.weapons[+p[1]].name); return; }
    if (p[0] === 'pet') {
      var rec2 = PF.load(), r2 = PF.rogue(rec2), tm2 = PF.team(rec2), as2 = tm2.assist.map(function (a) { return a.id; });
      if (UI.assistSlot != null) {          // 放进助战位（和主战重复、或已在另一个助战位就挪过来）
        if (tm2.main && tm2.main.id === p[1]) { toast('它已经是主战啦，换一只'); return; }
        as2 = as2.filter(function (x) { return x !== p[1]; }); as2[UI.assistSlot] = p[1];
        r2.assist = as2.filter(Boolean); UI.assistSlot = null;
      } else { r2.pet = p[1]; r2.assist = as2.filter(function (x) { return x !== p[1]; }); }
      PF.save(rec2); renderPrep(); sfx('gem'); return;
    }
    if (p[0] === 'aslot') {
      var rec4 = PF.load(), r4 = PF.rogue(rec4), as4 = PF.team(rec4).assist.map(function (a) { return a.id; }), i4 = +p[1];
      if (as4[i4]) { as4.splice(i4, 1); r4.assist = as4; PF.save(rec4); UI.assistSlot = null; sfx('swish'); }
      else UI.assistSlot = UI.assistSlot === i4 ? null : Math.min(i4, as4.length);
      renderPrep(); return;
    }
    if (p[0] === 'wpick') { UI.wpick = p[1]; renderPrep(); sfx('gem'); return; }
    if (p[0] === 'chgo') { chSelect(p[1]); return; }
    if (p[0] === 'psheet') { if (p[1] === 'world') UI.wpick = curCh().id; UI.prepSheet = p[1]; UI.assistSlot = p[1] === 'pet' && p[2] != null ? +p[2] : null; if (p[1] === 'pet' && p[2] != null) { var tmA = PF.team(PF.load()).assist; UI.assistSlot = tmA[+p[2]] ? +p[2] : Math.min(+p[2], tmA.length); } renderPrep(); sfx('swish'); return; }
    if (k === 'psheetclose') { if (UI.prepSheet === 'mig') { migSeen(); return; } UI.prepSheet = ''; UI.assistSlot = null; renderPrep(); return; }
    if (k === 'forge') { if (mode === 'result') { UI.modal.hidden = true; UI.goForge = true; k = 'again'; } else { openForge(); return; } }
    if (p[0] === 'diff') { var rD = PF.load(), rgD = PF.rogue(rD), dd = diffOf(p[1]); if (!diffOpen(rgD, curCh(rgD), dd)) { toast(diffLock(dd)); return; } rgD.ch.diff = dd.id; PF.save(rD); sfx('gem'); renderPrep(); return; }
    if (k === 'trial') { trialStart(); return; }
    if (k === 'trialgo') { UI.paused = false; UI.modal.hidden = true; lastT = 0; return; }
    if (p[0] === 'trialbuy') { if (window.NaiwaShop) NaiwaShop.buy(p[1]).then(function (rb) { if (rb && rb.ok) toast('买好啦：' + ((ECO() && ECO().product(p[1])) || {}).title); }); return; }
    if (k === 'towernext') { if (RUN && RUN.tower && B && !B.over) { UI.modal.hidden = true; towerNext(); } return; }
    if (k === 'towerout') { if (RUN && RUN.tower && B && !B.over) { UI.modal.hidden = true; B.finish(true); } return; }
    if (p[0] === 'bounty') { var rB = PF.load(), rgB = PF.rogue(rB); if (rgB.ch.open.indexOf(p[1]) >= 0) { rgB.ch.sel = p[1]; rgB.ch.diff = 'normal'; PF.save(rB); } UI.bounty = true; UI.modal.hidden = true; mode = 'prep'; removeCamp(); disposeScene(); RUN = null; LS = null; showPrep(); return; }
    if (k === 'forgeclose') { closeForge(); return; }
    if (k === 'pstats') { UI.prepStats = !UI.prepStats; renderPrep(); return; }
    if (k === 'pauto') { var rec3 = PF.load(), r3 = PF.rogue(rec3); r3.auto = !r3.auto; PF.save(rec3); renderPrep(); return; }
    if (k === 'start') { startRun(); return; }
    if (k === 'heat') { UI.heatOpen = !UI.heatOpen; renderPrep(); return; }
    if (p[0] === 'heat+' || p[0] === 'heat-') { heatChange(p[1], p[0] === 'heat+' ? 1 : -1); return; }
    if (p[0] === 'node') { if (mode === 'map') mapPick(p.slice(1).join(':')); return; }
    if (p[0] === 'go') { if (mode === 'map') enterNode(p.slice(1).join(':')); return; }
    if (k === 'mapquit') { if (mode === 'map' && B && !B.over) { UI.map.hidden = true; B.finish(false); } return; }
    if (p[0] === 'ev') { if (mode === 'event') eventChoose(+p[1]); return; }
    if (k === 'evdone') { if (mode === 'event') eventDone(); return; }
    if (k === 'chest') { openChest(); return; }
    if (p[0] === 'camp') { if (mode === 'camp') { mode = 'camp-busy'; campChoose(p[1]); } return; }
    if (k === 'exit' || k === 'home') { exit(); return; }
    if (k === 'spback') { var sp = RUN && RUN.special; exit(); if (sp && sp.onExit) { try { sp.onExit(); } catch (e) {} } return; }
    if (k === 'resume') { togglePause(false); return; }
    if (k === 'revive' || k === 'revivedia' || k === 'nrevive' || k === 'revivead' || k === 'revivepay') { reviveAnswer(k); return; }
    if (k === 'reroll') { rerollCards(false); return; }
    if (k === 'quit') { UI.paused = false; UI.modal.hidden = true; if (B) B.finish(false); return; }
    if (k === 'again') { var goForge = UI.goForge; UI.goForge = false; mode = 'prep'; removeCamp(); disposeScene(); RUN = null; LS = null; showPrep(); if (goForge) openForge(); return; }
  }
  function exit() {
    removeCamp();
    if (SQ) { try { SQ.dispose(); } catch (e) {} SQ = null; }
    MECH = null; UI.special = null; UI.assistSlot = null;
    if (forgeView) { forgeView.close(); forgeView = null; }
    if (UI.combo) { UI.combo.hidden = true; UI.ally.hidden = true; UI.allies.hidden = true; UI.phb.hidden = true; UI.loot.hidden = true; }
    try { if (window.NaiwaExpClone) NaiwaExpClone.disposeTints(); } catch (e) {}
    if (UI.map) UI.map.hidden = true;
    disposeScene();
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    TEN.mus = 'off'; TEN.lv = -1; TEN.dangerStr = '';
    try { if (SFX() && SFX().music) SFX().music('off'); } catch (e) {}
    on = false; mode = ''; RUN = null; LS = null; UI.paused = false; UI.cardsOpen = false; UI.cardAfter = null; UI.chestOpen = false; staticKey = ''; staticFrames = 0;
    if (UI.hud) UI.hud.classList.remove('has-boss');
    if (UI.root) { UI.root.hidden = true; UI.modal.hidden = true; UI.prep.hidden = true; UI.root.classList.remove('xp-low', 'xp-crit', 'xp-clutch', 'xp-clutch2', 'xp-spot', 'xp-bossstorm', 'witch'); }
    document.documentElement.classList.remove('xp-on');
    input.stick = null; input.keys = {};
  }

  // ------------------------------------------------------------ 入口：玩耍页海报、小院山洞、原“冒险”按钮都打开这里
  function decoratePlay() {
    var adv = document.querySelector('.mode-entry.adventure');
    if (!adv) return;
    if (adv.style.getPropertyValue('display') !== 'none') adv.style.setProperty('display', 'none', 'important');
    if (adv.parentNode.querySelector('.mode-entry.expedition')) return;
    var card = el('button', 'mode-entry owned-mode expedition');
    card.type = 'button'; card.setAttribute('data-exp-entry', '1');
    card.innerHTML = '<img class="mode-art" src="' + (adv.querySelector('.mode-art') || {}).src + '" alt=""><span class="mode-kind">林间肉鸽</span><div><b>奶蛙探险</b><small>打怪升级 · 元素流派 · 幸运发条</small><span class="mode-start">去探险 <i aria-hidden="true">➜</i></span></div>';
    adv.parentNode.insertBefore(card, adv);
  }
  function boot() {
    if (!window.NaiwaHost) return;
    NaiwaHost.when(function (host) {
      H = host;
      var sb = document.getElementById('sheetBackdrop');
      if (sb) new MutationObserver(function () { try { decoratePlay(); } catch (e) {} }).observe(sb, { childList: true, subtree: true });
      document.addEventListener('click', function (e) {
        var t = e.target; if (!t || !t.closest) return;
        var card = t.closest('[data-exp-entry]'), hub = t.closest('[data-action="hub-open-pve"]'), gate = t.closest('[data-action="hub-enter"]');
        if (gate && !/冒险|守护/.test(gate.textContent || '')) gate = null;
        if (card || hub || gate) { e.preventDefault(); e.stopPropagation(); showPrep(); }
      }, true);
    });
  }

  window.NaiwaExpedition = {
    version: '1.4.0',   // 0.10.207：战术怪、六章场地、四档难度与无限塔、首领掩体与战败复盘
    arms: function (i) { var a = arms(i == null ? PF.weaponIndex(PF.load()) : i); delete a.d; delete a.rec; return a; }, up: function (i, n) { doUp(i, n || 1); },
    open: function () { showPrep(); }, prepCam: function (o) { if (o) { for (var k in o) PREP_CAM[k] = o[k]; if (S) S.offset = null; } return PREP_CAM; },
    close: function () { exit(); },
    isOpen: function () { return on; },
    // 公会接口（第二步用）：外观快照 + 构筑 + 宠物编队 + 战力
    card: function () { return PF.card(); },
    // 0.10.186：公会战直接开一关；铁匠铺
    special: special,
    forge: function () { if (!on) showPrep(); if (on) openForge(); },
    debug: null
  };
  boot();
})();
