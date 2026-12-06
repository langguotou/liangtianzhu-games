/* 奶蛙小窝 · 逗逗陪伴 talk 1.0
 * 让奶蛙像“会说话的宠物”一样好玩：
 *   1) 学说话：打开麦克风后，你说一句，奶蛙用奶声奶气（或怪兽、机器人）学一遍，嘴巴跟着声音动。
 *      声音只在本机内存里处理，不保存、不上传；离开陪伴页、切到后台都会立刻关闭麦克风。
 *   2) 戳一戳：头、肚子、小短腿各有即时反应；连续猛戳会晕乎乎冒星星。
 *   3) 逗一逗：放屁、奶油派（会在脸上留下奶油，要冲洗）、小水枪（按住滋水，顺便冲掉脸上的奶油/泥点）。
 * 只用骨骼与形变（BellyPress/BellyPuff/MouthOpen/眼皮）做叠加动作，不缩放整个身体，也不改原来的动作与结算。
 * 任何异常都只会关掉本模块，不影响游戏。
 */
(function () {
  'use strict';
  if (window.NaiwaTalk) return;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function now() { return performance.now(); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function bump(t, a, b) { return t <= a || t >= b ? 0 : Math.sin(Math.PI * (t - a) / (b - a)); }

  var LINES = {
    dizzy: ['别戳啦～头好晕…', '晕乎乎…眼前都是小星星', '戳得我转圈圈啦～'],
    fall: ['哎哟…被戳倒啦', '扑通——我躺一会儿', '晕倒了…让我缓缓'],
    fart: ['噗…不是我！', '嘿嘿，空气里有草莓味～', '肚子咕噜一下就…噗', '哎呀，好害羞'],
    pie: ['唔！是草莓奶油味的', '眼睛被奶油糊住啦～', '好甜…再来一个？不对！', '啪叽！脸上全是奶油'],
    pieAgain: ['还来？！奶油都要堆成山啦', '我的脸变成蛋糕啦～'],
    squirt: ['好凉快～', '噗噜噜…我投降！', '湿哒哒的，嘿嘿', '水枪大战我输啦～'],
    squirtClean: ['奶油冲掉啦，谢谢你～', '脸干净啦！', '泥点被滋跑啦！'],
    micOn: '我在听哦，说点什么吧～',
    micOff: '下次再陪我说话呀～'
  };
  var VOICES = {
    baby: { name: '奶音', rate: 1.62, shelf: 4, ring: 0 },
    giant: { name: '怪兽', rate: 0.72, shelf: -2, ring: 0 },
    robot: { name: '机器', rate: 1.12, shelf: 2, ring: 58 }
  };
  var PREF_KEY = 'naiwa-talk-v1';
  var pref = { voice: 'baby' };
  try { var savedPref = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); if (savedPref && VOICES[savedPref.voice]) pref.voice = savedPref.voice; } catch (e) {}
  function savePref() { try { localStorage.setItem(PREF_KEY, JSON.stringify(pref)); } catch (e) {} }

  var H = null, broken = false;
  var stage = null, sceneEl = null, fx = null, g2 = null, W = 0, Hh = 0, dpr = 1;
  var tray = null, pill = null, toastEl = null, toastTimer = 0;

  // ------------------------------------------------------------ helpers
  function reduced() { try { return H.reduced() || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function vib(ms) { try { if (H && H.haptics() && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
  var sayAt = 0;
  function say(text, force) {
    var t = now();
    if (!force && t - sayAt < 1800) return;
    sayAt = t;
    try { H.say(text); } catch (e) {}
  }
  function toast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastEl.classList.remove('on'); void toastEl.offsetWidth; toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); setTimeout(function () { toastEl.hidden = true; }, 220); }, 2800);
  }
  function stagePoint(client) { var r = stage.getBoundingClientRect(); return { x: client.x - r.left, y: client.y - r.top }; }
  function targets() {
    try { var c = H.char(); return c && c.petScreenTargets ? c.petScreenTargets() : null; } catch (e) { return null; }
  }

  // ------------------------------------------------------------ audio (synth sfx, shares the game's audio graph)
  var A = {
    noise: null, ctx: null,
    get: function () {
      var a = H && H.audio();
      if (!a) return null;
      if (a.ctx !== this.ctx) { this.ctx = a.ctx; this.noise = null; }
      return a;
    },
    noiseBuf: function (ctx) {
      if (!this.noise) {
        var len = Math.floor(ctx.sampleRate * 1.5), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = b;
      }
      return this.noise;
    },
    tone: function (f, dur, o) {
      var a = this.get(); if (!a) return;
      o = o || {};
      var ctx = a.ctx, t = ctx.currentTime + (o.delay || 0);
      var osc = ctx.createOscillator(); osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      var g = ctx.createGain(), v = o.gain || 0.05;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(a.out);
      osc.start(t); osc.stop(t + dur + 0.03);
    },
    burst: function (dur, freq, o) {
      var a = this.get(); if (!a) return;
      o = o || {};
      var ctx = a.ctx, t = ctx.currentTime + (o.delay || 0);
      var src = ctx.createBufferSource(); src.buffer = this.noiseBuf(ctx);
      var f = ctx.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.value = freq; f.Q.value = o.q || 0.8;
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      var g = ctx.createGain(), v = o.gain || 0.04;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(a.out);
      src.start(t, Math.random() * 0.8); src.stop(t + dur + 0.02);
    },
    // 卡通放屁：低频锯齿 + 抖动的频率 + 一点气声
    fart: function (len) {
      var a = this.get(); if (!a) return;
      var ctx = a.ctx, t = ctx.currentTime, dur = len || rand(0.45, 0.95);
      var osc = ctx.createOscillator(); osc.type = 'sawtooth';
      var base = rand(78, 112);
      osc.frequency.setValueAtTime(base * 1.25, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.7, t + dur);
      var lfo = ctx.createOscillator(); lfo.frequency.setValueAtTime(rand(18, 30), t); lfo.frequency.linearRampToValueAtTime(rand(9, 14), t + dur);
      var lfoG = ctx.createGain(); lfoG.gain.value = base * 0.35;
      lfo.connect(lfoG); lfoG.connect(osc.frequency);
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 3.5;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
      g.gain.setValueAtTime(0.18, t + dur * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(lp); lp.connect(g); g.connect(a.out);
      osc.start(t); lfo.start(t); osc.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
      this.burst(dur * 0.8, 380, { type: 'lowpass', gain: 0.05, q: 1.2 });
    },
    boing: function (k) { var f = 150 + k * 22; this.tone(f, 0.28, { to: f * 2.1, type: 'triangle', gain: 0.07 }); this.tone(f * 2, 0.18, { to: f * 3.2, gain: 0.02, delay: 0.02 }); },
    boop: function () { this.tone(820, 0.1, { to: 1320, gain: 0.05 }); },
    squeak: function () { this.tone(1300, 0.08, { to: 1900, gain: 0.04, type: 'square' }); this.tone(1700, 0.09, { to: 1100, gain: 0.03, type: 'square', delay: 0.08 }); },
    dizzy: function () { for (var i = 0; i < 6; i++) this.tone(1400 - i * 120, 0.12, { to: 1200 - i * 120, gain: 0.03, type: 'triangle', delay: i * 0.08 }); },
    whoosh: function () { this.burst(0.35, 600, { type: 'bandpass', to: 2400, q: 1.4, gain: 0.05 }); },
    splat: function () { this.burst(0.18, 700, { type: 'lowpass', q: 1.1, gain: 0.14 }); this.tone(240, 0.16, { to: 70, gain: 0.08, type: 'triangle' }); this.burst(0.08, 2600, { type: 'highpass', gain: 0.04, delay: 0.02 }); },
    sparkle: function () { [2093, 2637, 3136].forEach(function (f, i) { A.tone(f, 0.16, { gain: 0.02, delay: i * 0.06 }); }); },
    shake: function () { for (var i = 0; i < 6; i++) this.burst(0.05, 720 + i * 50, { type: 'lowpass', gain: 0.05, delay: i * 0.06 }); },
    loops: {},
    setLoop: function (name, gain, freq, type) {
      var a = this.get();
      var L = this.loops[name];
      if (!a) { if (L) this.stopLoop(name); return; }
      if (!L && gain > 0.0005) {
        var src = a.ctx.createBufferSource(); src.buffer = this.noiseBuf(a.ctx); src.loop = true;
        var f = a.ctx.createBiquadFilter(); f.type = type || 'highpass'; f.frequency.value = freq || 2400; f.Q.value = 0.7;
        var g = a.ctx.createGain(); g.gain.value = 0;
        src.connect(f); f.connect(g); g.connect(a.out); src.start();
        L = this.loops[name] = { src: src, f: f, g: g, ctx: a.ctx };
      }
      if (!L) return;
      try { L.g.gain.setTargetAtTime(gain, L.ctx.currentTime, 0.04); if (freq) L.f.frequency.setTargetAtTime(freq, L.ctx.currentTime, 0.05); } catch (e) {}
    },
    stopLoop: function (name) {
      var L = this.loops[name]; if (!L) return;
      try { L.g.gain.setTargetAtTime(0, L.ctx.currentTime, 0.04); L.src.stop(L.ctx.currentTime + 0.3); } catch (e) {}
      delete this.loops[name];
    }
  };

  // ------------------------------------------------------------ rig: additive bones + morphs on top of the game's animation
  var T = null, model = null, camera = null;
  var rig = { ok: false, model: null, bones: {}, morph: [], written: new Map(), wm: null, wp: null, r: null, inv: null, e: null, v: null, v2: null };
  var springs = {
    belly: { x: 0, v: 0, k: 260, c: 9 },
    nod: { x: 0, v: 0, k: 170, c: 10 },
    tilt: { x: 0, v: 0, k: 120, c: 8 },
    turn: { x: 0, v: 0, k: 110, c: 9 },
    hop: { x: 0, v: 0, k: 150, c: 9 },
    chest: { x: 0, v: 0, k: 150, c: 9 }
  };
  function kickSpring(name, v) { var s = springs[name]; if (s) s.v += v; }
  function stepSprings(dt) {
    for (var k in springs) {
      var s = springs[k], a = -s.k * s.x - s.c * s.v;
      s.v += a * dt; s.x += s.v * dt;
      if (Math.abs(s.x) < 1e-4 && Math.abs(s.v) < 1e-3) { s.x = 0; s.v = 0; }
    }
  }
  function findRig(mdl) {
    rig.ok = false; rig.model = mdl; rig.bones = {}; rig.morph = []; rig.written.clear();
    if (!mdl) return;
    ['Head', 'Neck', 'Chest', 'Spine', 'Root', 'UpperArm_L', 'UpperArm_R'].forEach(function (n) {
      var b = mdl.getObjectByName(n); if (b && b.isBone) rig.bones[n] = b;
    });
    rig.lids = []; rig.creases = [];
    mdl.traverse(function (o) {
      if (!o.isMesh || !o.morphTargetDictionary || !o.morphTargetInfluences) return;
      var d = o.morphTargetDictionary;
      for (var key in d) rig.morph.push({ mesh: o, key: key, i: d[key] });
      var m = /^(UpperLid|LowerLid|LidCrease)_([LR])/.exec(o.name || '');
      if (!m) return;
      if (m[1] === 'LidCrease') { if (d['Blink_' + m[2]] != null) rig.creases.push({ mesh: o, i: d['Blink_' + m[2]] }); return; }
      var idx = [];
      for (var k = 0; k < LID_KEYS.length; k++) idx.push(d[LID_KEYS[k][1] + '_' + m[2]]);
      rig.lids.push({ mesh: o, idx: idx });
    });
    rig.ok = !!(rig.bones.Head && rig.bones.Root);
  }
  // 眼皮：模型里 Lid12…Lid87、Blink 是一次眨眼的中间帧（同一时刻只用相邻两帧）。
  // 这里把“闭合程度”换算成相邻两帧的平滑混合，并且只在比动画本身更闭时接管，避免眼睛突然一下睁大。
  var LID_KEYS = [[0.125, 'Lid12'], [0.25, 'Lid25'], [0.375, 'Lid37'], [0.5, 'Lid50'], [0.625, 'Lid62'], [0.75, 'Lid75'], [0.875, 'Lid87'], [1, 'Blink']];
  var lidSmooth = 0;
  function writeMorph(mesh, i, v) {
    var id = 'm:' + mesh.uuid + ':' + i, w = rig.written.get(id);
    if (!w) { w = { kind: 'm', obj: mesh, i: i, base: 0, val: 0 }; rig.written.set(id, w); }
    w.base = mesh.morphTargetInfluences[i];
    mesh.morphTargetInfluences[i] = v;
    w.val = v;
  }
  function lidClosureOf(entry) {
    var c = 0, inf = entry.mesh.morphTargetInfluences;
    for (var k = 0; k < LID_KEYS.length; k++) { var i = entry.idx[k]; if (i != null) c += LID_KEYS[k][0] * inf[i]; }
    return clamp(c, 0, 1);
  }
  function applyLids(target, dt) {
    lidSmooth += (target - lidSmooth) * (1 - Math.exp(-dt * 14));
    if (lidSmooth < 0.01) { lidSmooth = target < 0.01 ? 0 : lidSmooth; if (lidSmooth < 0.01) return; }
    var c = clamp(lidSmooth, 0, 1);
    for (var e = 0; e < rig.lids.length; e++) {
      var L = rig.lids[e], cur = lidClosureOf(L);
      if (cur >= c - 0.01) continue;
      var w = new Array(LID_KEYS.length).fill(0);
      if (c <= LID_KEYS[0][0]) w[0] = c / LID_KEYS[0][0];
      else for (var k = 0; k < LID_KEYS.length - 1; k++) {
        var a = LID_KEYS[k][0], b = LID_KEYS[k + 1][0];
        if (c <= b) { w[k] = (b - c) / (b - a); w[k + 1] = 1 - w[k]; break; }
      }
      if (c >= 1) w[LID_KEYS.length - 1] = 1;
      for (var j = 0; j < LID_KEYS.length; j++) if (L.idx[j] != null) writeMorph(L.mesh, L.idx[j], w[j]);
    }
    for (var q = 0; q < rig.creases.length; q++) {
      var C = rig.creases[q], v = C.mesh.morphTargetInfluences[C.i];
      if (v < c) writeMorph(C.mesh, C.i, c);
    }
  }
  function restoreWritten() {
    // 只有当游戏这一帧没有改写时，才还原为上一帧的原值；否则以游戏的新值为基础
    rig.written.forEach(function (w, key) {
      if (w.kind === 'q') { if (w.obj.quaternion.equals(w.val)) w.obj.quaternion.copy(w.base); }
      else if (w.kind === 'p') { if (w.obj.position.equals(w.val)) w.obj.position.copy(w.base); }
      else if (w.obj.morphTargetInfluences[w.i] === w.val) w.obj.morphTargetInfluences[w.i] = w.base;
    });
  }
  function recordQ(bone) {
    var key = 'q:' + bone.uuid, w = rig.written.get(key);
    if (!w) { w = { kind: 'q', obj: bone, base: new T.Quaternion(), val: new T.Quaternion() }; rig.written.set(key, w); }
    w.base.copy(bone.quaternion);
    return w;
  }
  function rotModel(bone, pitch, yaw, roll) {
    if (!bone || !bone.parent || (Math.abs(pitch) + Math.abs(yaw) + Math.abs(roll) < 1e-5)) return;
    var w = recordQ(bone);
    rig.model.getWorldQuaternion(rig.wm);
    bone.parent.getWorldQuaternion(rig.wp);
    rig.e.set(pitch, yaw, roll, 'YXZ');
    rig.r.setFromEuler(rig.e);
    // world = wm * r * wm⁻¹，局部增量 = wp⁻¹ * world * wp
    rig.inv.copy(rig.wm).invert();
    rig.r.premultiply(rig.wm).multiply(rig.inv);
    rig.inv.copy(rig.wp).invert();
    rig.r.premultiply(rig.inv).multiply(rig.wp);
    bone.quaternion.premultiply(rig.r);
    w.val.copy(bone.quaternion);
  }
  function liftModel(bone, up) {
    if (!bone || !bone.parent || Math.abs(up) < 1e-5) return;
    var key = 'p:' + bone.uuid, w = rig.written.get(key);
    if (!w) { w = { kind: 'p', obj: bone, base: new T.Vector3(), val: new T.Vector3() }; rig.written.set(key, w); }
    w.base.copy(bone.position);
    bone.getWorldPosition(rig.v);
    rig.model.getWorldQuaternion(rig.wm);
    rig.v2.set(0, up, 0).applyQuaternion(rig.wm);
    rig.v.add(rig.v2);
    bone.parent.worldToLocal(rig.v);
    bone.position.copy(rig.v);
    w.val.copy(bone.position);
  }
  // ------------------------------------------------------------ 摔倒：侧翻躺平，不加别的动作，躺一会儿再起来
  var FALL = { state: 'none', t: 0, side: 1 };
  var PIVOT_Y = 2.36, LIE_DROP = 1.22, LIE_SECONDS = 3.2;
  function fallOk() {
    if (!H || H.currentTab() !== 'companion') return false;
    var m = H.mode(); if (m && m !== 'habit') return false;
    var sb = document.getElementById('sheetBackdrop'), mini = document.getElementById('mini');
    return !(sb && !sb.hidden) && !(mini && !mini.hidden);
  }
  function startFall() {
    if (FALL.state !== 'none') return;
    FALL.state = 'falling'; FALL.t = 0; FALL.side = Math.random() < 0.5 ? -1 : 1;
    effects.length = 0; pokes.length = 0; dizzyTaps = 0;
    for (var k in springs) { springs[k].x = 0; springs[k].v = 0; }
    try { var bar = document.getElementById('actionBar'); if (bar && !bar.hidden) document.getElementById('cancelAction').click(); } catch (e) {}
    A.whoosh();
  }
  function fallFrame(dt) {
    if (FALL.state === 'none') return 0;
    if (!fallOk()) { FALL.state = 'none'; return 0; }
    FALL.t += dt;
    var full = FALL.side * Math.PI / 2 * 0.93;
    if (FALL.state === 'falling') {
      var u = Math.min(1, FALL.t / 0.34);
      if (u >= 1) {
        FALL.state = 'down'; FALL.t = 0;
        A.burst(0.16, 260, { type: 'lowpass', q: 1.2, gain: 0.16 }); A.tone(120, 0.18, { to: 60, gain: 0.08, type: 'triangle' });
        vib(60);
        setTimeout(function () { say(pick(LINES.fall), true); }, 120);
      }
      return full * u * u;
    }
    if (FALL.state === 'down') {
      if (FALL.t > LIE_SECONDS) { FALL.state = 'rising'; FALL.t = 0; }
      return full;
    }
    var r = Math.min(1, FALL.t / 0.55);
    if (r >= 1) { FALL.state = 'none'; return 0; }
    return full * (1 - ease(r));
  }
  function poseRoot(bone, angle, hop) {
    if (!bone || !bone.parent) return;
    if (!rig.m1) { rig.m1 = new T.Matrix4(); rig.m2 = new T.Matrix4(); rig.m3 = new T.Matrix4(); rig.sc = new T.Vector3(); }
    var wq = recordQ(bone), key = 'p:' + bone.uuid, wp = rig.written.get(key);
    if (!wp) { wp = { kind: 'p', obj: bone, base: new T.Vector3(), val: new T.Vector3() }; rig.written.set(key, wp); }
    wp.base.copy(bone.position);
    bone.updateWorldMatrix(true, false);
    var u = ease(Math.abs(angle) / (Math.PI / 2 * 0.93));
    // 模型空间：绕身体中心转 angle，再整体落到地上（侧面贴地）
    rig.m1.makeTranslation(0, -PIVOT_Y, 0);
    rig.m2.makeRotationZ(angle).multiply(rig.m1);
    rig.m1.makeTranslation(0, PIVOT_Y + hop - LIE_DROP * u, 0).multiply(rig.m2);
    rig.m2.copy(rig.model.matrixWorld).invert();
    rig.m3.copy(rig.model.matrixWorld).multiply(rig.m1).multiply(rig.m2).multiply(bone.matrixWorld);
    rig.m2.copy(bone.parent.matrixWorld).invert().multiply(rig.m3);
    rig.m2.decompose(bone.position, bone.quaternion, rig.sc);
    wq.val.copy(bone.quaternion); wp.val.copy(bone.position);
  }
  function setMorph(key, value, mode) {
    if (!(value > 0.0005) && mode !== 'set') return;
    for (var i = 0; i < rig.morph.length; i++) {
      var m = rig.morph[i];
      if (m.key !== key) continue;
      var arr = m.mesh.morphTargetInfluences, id = 'm:' + m.mesh.uuid + ':' + m.i, w = rig.written.get(id);
      if (!w) { w = { kind: 'm', obj: m.mesh, i: m.i, base: 0, val: 0 }; rig.written.set(id, w); }
      w.base = arr[m.i];
      arr[m.i] = mode === 'add' ? clamp(w.base + value, 0, 1) : Math.max(w.base, clamp(value, 0, 1));
      w.val = arr[m.i];
    }
  }

  // channel values computed per frame
  var ch = {};
  function resetChannels() { ch.mouth = 0; ch.press = 0; ch.puff = 0; ch.blink = 0; ch.squint = 0; ch.pitch = 0; ch.yaw = 0; ch.roll = 0; ch.chest = 0; ch.hop = 0; ch.bodyYaw = 0; ch.bodyLean = 0; }

  // ------------------------------------------------------------ timeline effects
  var effects = [];   // {kind, t, dur, ...}
  function addEffect(e) { e.t = 0; effects.push(e); return e; }
  function hasEffect(kind) { for (var i = 0; i < effects.length; i++) if (effects[i].kind === kind) return effects[i]; return null; }

  function stepEffects(dt) {
    var red = reduced() ? 0.45 : 1;
    for (var i = effects.length - 1; i >= 0; i--) {
      var e = effects[i];
      e.t += dt;
      var u = e.t / e.dur;
      if (e.kind === 'dizzy') {
        var fade = 1 - ease((e.t - (e.dur - 0.5)) / 0.5);
        ch.roll += Math.sin(e.t * 5.2) * 0.13 * fade * red;
        ch.pitch += Math.cos(e.t * 5.2) * 0.06 * fade * red;
        ch.squint = Math.max(ch.squint, 0.55 * fade);
      } else if (e.kind === 'fart') {
        // 先转过身、撅屁股 → 噗 → 回头看你 → 转回来
        var turn = e.side * (reduced() ? 0.6 : 0.95);
        var k = ease(e.t / 0.32) * (1 - ease((e.t - 1.35) / 0.45));
        ch.bodyYaw += turn * k;
        ch.bodyLean += 0.13 * k * (1 - 0.5 * bump(e.t, 0.42, 0.7));
        ch.yaw += -turn * 0.55 * ease((e.t - 0.55) / 0.3) * k;
        ch.puff = Math.max(ch.puff, 0.9 * ease((e.t - 0.1) / 0.25) * (1 - ease((e.t - 0.46) / 0.25)));
        ch.squint = Math.max(ch.squint, 0.65 * bump(e.t, 0.15, 1.1));
        ch.hop += -0.05 * bump(e.t, 0.3, 0.6) * red;
        ch.mouth = Math.max(ch.mouth, 0.25 * bump(e.t, 0.95, 1.5));
        if (!e.fired && e.t > 0.42) {
          e.fired = true;
          A.fart(e.len);
          kickSpring('hop', 2.4 * red);
          vib(30);
          fartPuffs(e);
        }
        if (!e.spoke && e.t > 1.05) { e.spoke = true; say(pick(LINES.fart), true); }
      } else if (e.kind === 'pieHit') {
        ch.blink = Math.max(ch.blink, e.t < 1.3 ? 1 : 1 - ease((e.t - 1.3) / 0.3));
        ch.mouth = Math.max(ch.mouth, 0.35 * bump(e.t, 0, 0.5) + 0.5 * bump(e.t, 1.5, 1.75) + 0.5 * bump(e.t, 1.85, 2.1));
        ch.pitch += -0.22 * bump(e.t, 0, 0.6) * red;
        if (!e.spoke && e.t > 1.1) { e.spoke = true; say(e.again ? pick(LINES.pieAgain) : pick(LINES.pie), true); }
      } else if (e.kind === 'shakeOff') {
        ch.yaw += Math.sin(e.t * 26) * 0.2 * (1 - u) * red;
        ch.squint = Math.max(ch.squint, 0.5 * (1 - u));
      } else if (e.kind === 'boop') {
        ch.squint = Math.max(ch.squint, 0.7 * bump(e.t, 0, e.dur));
      } else if (e.kind === 'giggle') {
        ch.squint = Math.max(ch.squint, 0.6 * bump(e.t, 0, e.dur));
        ch.mouth = Math.max(ch.mouth, 0.3 * Math.abs(Math.sin(e.t * 18)) * bump(e.t, 0, e.dur));
      }
      if (e.t >= e.dur) effects.splice(i, 1);
    }
  }

  // ------------------------------------------------------------ 0.10.160 灵动：眼神、期待、吃东西
  // 用户说“跟汤姆猫还差一点，缺少灵动”。这类养宠游戏的角色显得活，主要靠三件事：它在看你（视线跟着手指和东西走）、
  // 它有期待（东西靠近就提前有反应）、动作有头有尾（咬、嚼、咽、回味，而不是东西碰到嘴就消失）。这里都叠加在游戏原动画上面：
  //   · 视线：头跟着手指、拖着的食物转；没事的时候隔一会儿东张西望、歪一下头；
  //   · 期待：食物拖近嘴边，嘴提前张开，越近张得越大；
  //   · 吃：嘴边换成新的食物图标，三口吃完（图标上真的留下咬痕、掉碎屑），每口一合嘴一点头，然后闭嘴嚼、咽一下、眯眼回味。
  var SRC_TALK = (document.currentScript && document.currentScript.src) || '';
  // 0.10.161：头不再“唰”地甩过去。视线是一根临界阻尼弹簧（从静止慢慢起步、快到位时慢慢收住），每一眼的快慢 om 不一样：
  //   慢（约 2.6，一秒半才望到位）、平常（约 5）、快（约 10，被什么吸引了）；看完回正用 back，一般比去的时候慢。
  var gaze = { x: 0, y: 0, until: 0, sy: 1, sd: 1, su: 1, yaw: 0, pitch: 0, vyaw: 0, vpitch: 0, om: 6, back: 4, rk: 0, rkWant: 0, blink: 9, pan: null, glanceAt: 0, tiltAt: 0 };
  var eat = { food: null, k: 0, t: 0, bites: 0, sprite: null, canvas: null, tex: null, img: {}, swallowed: false, happy: false, group: null };
  var FOODS160 = ['strawberry', 'apple', 'banana', 'pear', 'berries', 'milk', 'toast', 'rice', 'cookie', 'pudding', 'donut', 'watermelon'];
  var BITE_AT = [0.32, 0.78, 1.18];
  // amp：[左右, 往下, 往上] 的幅度倍数；不给就是 1（原来的幅度）
  function lookAt(x, y, ms, om, back, amp) {
    gaze.x = x; gaze.y = y; gaze.until = now() + (ms || 1200); gaze.om = om || 6; gaze.back = back || 4;
    gaze.sy = amp ? amp[0] : 1; gaze.sd = amp ? amp[1] : 1; gaze.su = amp ? amp[2] : 1;
  }
  // 0.10.170 用户：点屏幕时头看过去的角度要小，“微微有个角度”；点下面时不要一下低头低很多
  var TAP_AMP = [0.45, 0.3, 0.45];
  // 没事的时候看一眼：不只左右，也往上（窗外、天花板）、往下（脚边、肚子）、斜着看，偶尔慢慢从一边扫到另一边
  function idleGlance(tNow, head, kind, speed) {
    var sp = speed === 'slow' ? 0 : speed === 'mid' ? 0.6 : speed === 'fast' ? 0.95 : Math.random(), om, hold;
    if (sp < 0.45) { om = rand(2.2, 3.2); hold = rand(1900, 3000); }            // 慢悠悠望过去
    else if (sp < 0.82) { om = rand(4.2, 6); hold = rand(1200, 2000); }         // 平常
    else { om = rand(9, 12); hold = rand(700, 1150); gaze.blink = 0; }          // 被什么吸引，快快看一眼，顺带眨一下眼
    var side = Math.random() < 0.5 ? -1 : 1, r = Math.random(), dx, dy;
    if (!kind) kind = r < 0.3 ? 'side' : r < 0.5 ? 'up' : r < 0.66 ? 'down' : r < 0.84 ? 'diag' : 'pan';
    gaze.pan = null;
    if (kind === 'side') { dx = side * rand(90, 200); dy = rand(-30, 50); }
    else if (kind === 'up') { dx = rand(-60, 60); dy = -rand(140, 240); }
    else if (kind === 'down') { dx = rand(-50, 50); dy = rand(160, 260); }
    else if (kind === 'diag') { dx = side * rand(80, 170); dy = (Math.random() < 0.6 ? -1 : 1) * rand(100, 190); }
    else {
      om = rand(2, 2.8); hold = rand(1600, 2200);
      dx = side * rand(120, 200); dy = rand(-70, 30);
      gaze.pan = { at: tNow + hold * 0.85, x: head.x - dx * rand(0.7, 1), y: head.y + rand(-90, 40), ms: rand(1800, 2600), om: rand(1.8, 2.6) };
    }
    lookAt(head.x + dx, head.y + dy, hold, om, om > 8 ? rand(4, 6) : rand(2.6, 4.2));
    gaze.rkWant = rand(-0.22, 0.22);        // 每一眼带一点点不同的歪头
    return hold + (gaze.pan ? gaze.pan.ms : 0);
  }
  // 喂的到底是哪一种：游戏只知道四个营养类别（草莓、牛奶…），玩家点的具体食物（苹果、饼干、自己拍的照片）由 care122.js 记在 window.__naiwaFed 里
  function fedArt(base) {
    var f = window.__naiwaFed;
    if (f && f.base === base && Date.now() - f.at < 6000) return f.image ? 'photo:' + f.image : f.art;
    return base;
  }
  function foodImage(id) {
    var photo = id.indexOf('photo:') === 0;
    if (!photo && FOODS160.indexOf(id) < 0) return null;
    var im = eat.img[id];
    if (!im) {
      im = eat.img[id] = new Image();
      if (photo) im.src = id.slice(6);
      else { try { im.src = new URL('../care/food/' + id + '.webp', SRC_TALK || location.href).href; } catch (e) { im.src = './assets/care/food/' + id + '.webp'; } }
    }
    return im;
  }
  // 把食物画到小画布上，再按已经咬了几口挖掉几个圆（咬痕）
  function paintFood(id, bites) {
    var im = foodImage(id); if (!im || !im.complete || !im.naturalWidth) return false;
    var c = eat.canvas, g = c.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, 128, 128);
    if (id.indexOf('photo:') === 0) {      // 自制食谱的照片：裁成圆的，加一圈白边
      g.save(); g.beginPath(); g.arc(64, 64, 58, 0, TAU); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(64, 64, 52, 0, TAU); g.clip();
      var sz = Math.min(im.naturalWidth, im.naturalHeight);
      g.drawImage(im, (im.naturalWidth - sz) / 2, (im.naturalHeight - sz) / 2, sz, sz, 12, 12, 104, 104); g.restore();
    } else g.drawImage(im, 0, 0, 128, 128);
    g.globalCompositeOperation = 'destination-out';
    var cuts = [[[104, 30, 26], [84, 16, 20], [116, 54, 20]], [[22, 36, 28], [44, 16, 22], [10, 62, 22], [64, 8, 18]], [[64, 64, 90]]];
    for (var b = 0; b < bites && b < cuts.length; b++) for (var i = 0; i < cuts[b].length; i++) { g.beginPath(); g.arc(cuts[b][i][0], cuts[b][i][1], cuts[b][i][2], 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    eat.tex.needsUpdate = true;
    return true;
  }
  function crumbs(n) {
    var tg = targets(); if (!tg || !tg.mouth || !stage) return;
    ensureFx();
    var p = stagePoint(tg.mouth);
    for (var i = 0; i < n; i++) addPart({ type: 'blob', x: p.x + rand(-10, 10), y: p.y + rand(-4, 6), vx: rand(-70, 70), vy: rand(-120, -20), g: 520, r: rand(1.8, 3.4), color: pick(['#f4d9a0', '#ffe9c2', '#e8b877']), life: 0, max: rand(0.45, 0.8), spin: rand(-6, 6), delay: 0 });
    kickFx();
  }
  function endEat() {
    if (eat.sprite) eat.sprite.visible = false;
    eat.food = null; eat.base = null; eat.k = 0; eat.t = 0; eat.bites = 0; eat.swallowed = false; eat.happy = false;
  }
  // 游戏每帧调用 char.feed(食物, 进度 0–1)；这里接手“嘴边的食物”，接不了（没有新图标）就交还给游戏原来的做法
  function feedFrame(food, k) {
    if (!food) { endEat(); return true; }
    if (!T || !rig.model) return false;
    var art = eat.base === food && eat.food ? eat.food : fedArt(food);     // 一次喂食从头到尾用同一个图，不中途换
    if (!foodImage(art)) return false;
    if (!eat.sprite) {
      eat.canvas = document.createElement('canvas'); eat.canvas.width = eat.canvas.height = 128;
      eat.tex = new T.CanvasTexture(eat.canvas); eat.tex.colorSpace = T.SRGBColorSpace;
      eat.sprite = new T.Sprite(new T.SpriteMaterial({ map: eat.tex, transparent: true, depthWrite: false, depthTest: false, fog: false }));   // 不做深度测试：食物一直画在脸前面，不会陷进嘴里看不见
      eat.sprite.renderOrder = 6; eat.sprite.visible = false;
    }
    if (eat.food !== art) { endEat(); eat.food = art; eat.base = food; }
    eat.k = k; eat.t = k * 2.5;
    return true;
  }
  function hookFeed() {
    var c = null; try { c = H && H.char(); } catch (e) {}
    if (!c || c.__nw160 || typeof c.feed !== 'function') return;
    c.__nw160 = true;
    var orig = c.feed;
    c.feed = function (food, k) {
      var mine = false;
      try { mine = feedFrame(food, k); } catch (e) { mine = false; }
      if (mine) { if (food) orig.call(c, null, 0); else orig.call(c, null, 0); return; }
      return orig.apply(c, arguments);
    };
  }
  function eatRig(dt, sc) {
    if (!eat.food) return;
    var t = eat.t, red = reduced() ? 0.5 : 1, sp = eat.sprite;
    if (sp.parent !== sc) sc.add(sp);
    // 该咬第几口了
    var due = 0; for (var i = 0; i < BITE_AT.length; i++) if (t >= BITE_AT[i]) due = i + 1;
    if (due !== eat.bites || !sp.visible) {
      var first = !sp.visible;
      if (paintFood(eat.food, due)) {
        sp.visible = due < BITE_AT.length;
        if (!first && due > eat.bites) { crumbs(7); kickSpring('nod', 1.5 * red); vib(12); try { A.burst(0.07, 900 + due * 120, { type: 'bandpass', q: 1.2, gain: 0.06 }); } catch (e) {} }
        eat.bites = due;
      }
    }
    // 食物停在嘴前面：刚出现时弹一下，每咬一口往嘴里送一点
    // 0.10.161：不再“先小后大”——飞过来的图标在落点已经是这个大小（见 foodSpot），这里直接接上，不做弹出放大
    var m = rig.model.position;
    var s = FOOD_SIZE * (1 - 0.1 * eat.bites);
    sp.scale.set(s, s, 1);
    sp.position.set(m.x + 0.2 - 0.05 * eat.bites, 3.82 - 0.02 * eat.bites + 0.04 * Math.sin(t * 9), m.z + 1.3);
    // 嘴：每口之前张大，咬的一瞬间合上；吃完以后闭着嘴嚼
    var open = 0;
    for (var b = 0; b < BITE_AT.length; b++) {
      var d = BITE_AT[b] - t;
      if (d > 0 && d < 0.3) open = Math.max(open, 0.95 * ease(1 - d / 0.3));
      else if (d <= 0 && d > -0.07) open = Math.max(open, 0.95 * (1 + d / 0.07));
    }
    var last = BITE_AT[BITE_AT.length - 1];
    if (t < 0.12) open = Math.max(open, 0.8 * ease(t / 0.12));
    var chewing = t > BITE_AT[0] + 0.07 && t < 1.95;
    if (chewing) {
      var amp = t < last ? 0.3 : 0.2 * (1 - 0.5 * ease((t - last) / 0.7));
      open = Math.max(open, 0.06 + amp * Math.abs(Math.sin(t * 13.5)));
      ch.roll += Math.sin(t * 6.75) * 0.035 * red;
      ch.pitch += Math.sin(t * 13.5) * 0.02 * red;
      ch.squint = Math.max(ch.squint, 0.3);
    }
    ch.mouth = Math.max(ch.mouth, open);
    ch.pitch += -0.07 * bump(t, 0, 0.3) * red;
    // 咽一下：头往下一点再抬起来，眨一下眼
    if (t > 1.95) {
      ch.pitch += 0.13 * bump(t, 1.95, 2.25) * red;
      ch.blink = Math.max(ch.blink, bump(t, 1.98, 2.2));
      if (!eat.swallowed) { eat.swallowed = true; kickSpring('chest', 0.5 * red); try { A.tone(190, 0.12, { to: 120, gain: 0.05, type: 'sine' }); } catch (e) {} }
    }
    // 回味：眯眼、嘴角张开一点、小小跳一下，冒两颗爱心
    if (t > 2.2) {
      ch.squint = Math.max(ch.squint, 0.75 * ease((t - 2.2) / 0.15));
      ch.mouth = Math.max(ch.mouth, 0.22 * ease((t - 2.2) / 0.15));
      if (!eat.happy) {
        eat.happy = true; kickSpring('hop', 1.8 * red); kickSpring('tilt', 0.5 * red);
        var hp = headPoint();
        if (hp) { ensureFx(); for (var h2 = 0; h2 < 3; h2++) addPart({ type: 'heart', x: hp.x + rand(-34, 34), y: hp.y + rand(-10, 10), vx: rand(-12, 12), vy: rand(-58, -36), r: rand(7, 10), color: '#ff8fa8', life: 0, max: rand(0.9, 1.3), delay: h2 * 0.1, fadeIn: 0.12 }); kickFx(); }
      }
    }
  }
  // 视线：算出头该往哪边转
  function gazeRig(dt) {
    var tNow = now(), tg = targets(), red = reduced() ? 0.5 : 1;
    var wantYaw = 0, wantPitch = 0, w = 0, mouthOpen = 0;
    var dragging = document.body.classList.contains('food-dragging122');
    var obj = dragging ? document.querySelector('.food-ghost122') : document.querySelector('.k-flyer');
    if (obj && !(obj.hidden)) {
      var r = obj.getBoundingClientRect();
      if (r.width) { lookAt(r.left + r.width / 2, r.top + r.height / 2, 260, 9, 4); gaze.pan = null; w = 1; }
      // 期待：食物离嘴越近，嘴张得越大
      if (tg && tg.mouth && stage) {
        var sh = stage.getBoundingClientRect().height || 600;
        var d = Math.hypot(r.left + r.width / 2 - tg.mouth.x, r.top + r.height / 2 - tg.mouth.y) / sh;
        mouthOpen = 0.12 + 0.78 * ease(1 - d / 0.42);
      }
    }
    // 慢慢扫视的第二段：从一边接着望到另一边
    if (gaze.pan && tNow >= gaze.pan.at) { var pn = gaze.pan; gaze.pan = null; lookAt(pn.x, pn.y, pn.ms, pn.om, rand(2.6, 3.6)); }
    if (tNow < gaze.until && tg && tg.head && stage) {
      var sr = stage.getBoundingClientRect();
      wantYaw = clamp((gaze.x - tg.head.x) / (sr.width || 360) * 1.5, -0.5, 0.5) * gaze.sy;
      wantPitch = clamp((gaze.y - tg.head.y) / (sr.height || 700) * 1.15, -0.3, 0.36);
      wantPitch *= wantPitch > 0 ? gaze.sd : gaze.su;
      w = Math.max(w, 0.85);
    } else if (!eat.food && FALL.state === 'none' && !effects.length) {
      // 没事的时候：隔几秒看一眼别处（见 idleGlance），偶尔歪一下头
      if (!gaze.glanceAt) gaze.glanceAt = tNow + rand(2500, 5000);
      if (tNow > gaze.glanceAt && tg && tg.head) gaze.glanceAt = tNow + idleGlance(tNow, tg.head) + rand(1800, 5200);
      if (!gaze.tiltAt) gaze.tiltAt = tNow + rand(6000, 11000);
      if (tNow > gaze.tiltAt) { gaze.tiltAt = tNow + rand(7000, 14000); kickSpring('tilt', (Math.random() < 0.5 ? -1 : 1) * 0.55 * red); }
    }
    if (!w) gaze.rkWant = 0;
    // 临界阻尼弹簧：加速度 = om²·(目标 − 现在) − 2·om·速度。起步和收尾都是缓的，不会突然甩过去
    var om = w ? gaze.om : gaze.back, ty = wantYaw * w, tp = wantPitch * w;
    gaze.vyaw += (om * om * (ty - gaze.yaw) - 2 * om * gaze.vyaw) * dt; gaze.yaw += gaze.vyaw * dt;
    gaze.vpitch += (om * om * (tp - gaze.pitch) - 2 * om * gaze.vpitch) * dt; gaze.pitch += gaze.vpitch * dt;
    gaze.rk += (gaze.rkWant - gaze.rk) * (1 - Math.exp(-dt * 3));
    gaze.blink += dt;
    if (gaze.blink < 0.2) ch.blink = Math.max(ch.blink, bump(gaze.blink, 0, 0.2));
    ch.yaw += gaze.yaw * GAZE_SIGN * red;
    ch.pitch += gaze.pitch * red;
    ch.roll += gaze.yaw * gaze.rk * red;
    ch.bodyYaw += gaze.yaw * GAZE_SIGN * 0.18 * red;
    if (mouthOpen > 0 && !eat.food) { ch.mouth = Math.max(ch.mouth, mouthOpen); ch.pitch += -0.05 * mouthOpen * red; }
  }
  var FOOD_SIZE = 1.5;
  // 食物在嘴前面的位置换算成屏幕坐标和像素大小：care122.js 让飞过来的图标正好落在这里、落成这么大
  function foodSpot() {
    if (!T || !rig.model || !camera || !sceneEl) return null;
    var m = rig.model.position, r = sceneEl.getBoundingClientRect();
    var a = rig.v.set(m.x + 0.2, 3.82, m.z + 1.3).project(camera), ax = a.x, ay = a.y;
    if (a.z > 1 || a.z < -1) return null;
    var b = rig.v2.set(m.x + 0.2 + FOOD_SIZE, 3.82, m.z + 1.3).project(camera);
    return { x: r.left + (ax * 0.5 + 0.5) * r.width, y: r.top + (-ay * 0.5 + 0.5) * r.height, size: Math.abs(b.x - ax) * 0.5 * r.width };
  }
  var GAZE_SIGN = 1;      // 头的左右转向和屏幕方向的对应（实测后定）
  // 手指点屏幕（0.10.163 用户要求）：不是每次都看过来——次次都跟着手指，像被牵着走。
  //   · 点小窝里的空白处：四成多的机会看一眼；点在它头附近更容易看；刚看过一次，接下来两秒不太会再跟；
  //   · 点按钮、面板、底栏这些界面：基本不看（只有很小的机会瞄一眼）；
  //   · 一开始没看、但手指在小窝里拖了一会儿：可能被吸引过来，之后就一直跟着这一下拖动。
  // 拖着食物喂它不走这里（gazeRig 里盯着食物看），那个每次都看。
  var follow = { on: false, at: 0, last: 0, rolled: 0, taps: 0, looks: 0 };
  function onScene(e) { return !!(e.target && e.target.id === 'scene'); }
  function tapChance(e) {
    if (!onScene(e)) return 0.03;
    var p = 0.42, tg = null; try { tg = targets(); } catch (x) {}
    if (tg && tg.head && Math.hypot(e.clientX - tg.head.x, e.clientY - tg.head.y) < 150) p = 0.62;
    if (now() - follow.last < 1800) p *= 0.55;
    return p;
  }
  document.addEventListener('pointerdown', function (e) {
    if (e.isPrimary === false) return;
    follow.at = now(); follow.rolled = 0; follow.taps++;
    follow.on = Math.random() < tapChance(e);
    if (follow.on) { follow.last = now(); follow.looks++; gaze.pan = null; lookAt(e.clientX, e.clientY, 1600, Math.random() < 0.3 ? rand(3.2, 4.4) : rand(5, 8), rand(2.8, 4.2), TAP_AMP); }
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', function (e) {
    if (e.isPrimary === false || !(e.buttons || e.pointerType === 'touch')) return;
    if (!follow.on) {
      if (!onScene(e) || follow.rolled >= 3 || now() - follow.at < 450 + follow.rolled * 900) return;
      follow.rolled++;
      if (Math.random() >= 0.4) return;
      follow.on = true; follow.last = now(); follow.looks++;
    }
    gaze.pan = null; lookAt(e.clientX, e.clientY, 900, Math.max(gaze.om, 7), 3.4, TAP_AMP);
  }, { capture: true, passive: true });

  // ------------------------------------------------------------ frame (called right before the game renders)
  var lastRigFrame = 0;
  function rigFrame(dt, sc, cam, mdl, THREE) {
    if (broken) return;
    if (!T && THREE) {
      T = THREE;
      rig.wm = new T.Quaternion(); rig.wp = new T.Quaternion(); rig.r = new T.Quaternion(); rig.inv = new T.Quaternion();
      rig.e = new T.Euler(); rig.v = new T.Vector3(); rig.v2 = new T.Vector3();
    }
    if (!T || !mdl) return;
    camera = cam;
    if (mdl !== rig.model) findRig(mdl);
    if (!rig.ok) return;
    dt = Math.min(1 / 30, dt || 0.016);
    lastRigFrame = now();
    restoreWritten();
    resetChannels();
    stepSprings(dt);
    stepEffects(dt);
    stepPuffs(dt);
    voiceRig(dt);
    bathRig(dt);
    squirtRig(dt);
    try { hookFeed(); gazeRig(dt); eatRig(dt, sc); } catch (e) { endEat(); }      // 0.10.160 眼神、期待、吃东西
    if (FALL.state !== 'none') { resetChannels(); for (var sk in springs) { springs[sk].x = 0; springs[sk].v = 0; } }

    var red = reduced() ? 0.5 : 1;
    // 戳肚子：正值压下去、回弹时鼓出来
    var b = springs.belly.x;
    ch.press += Math.max(0, b);
    ch.puff = Math.max(ch.puff, Math.max(0, -b) * 0.8);
    ch.pitch += springs.nod.x * red;
    ch.roll += springs.tilt.x * red;
    ch.yaw += springs.turn.x * red;
    ch.chest += springs.chest.x * red;
    ch.hop += springs.hop.x * 0.12 * red;

    var B = rig.bones;
    // 放屁：整个身体转过去、屁股往后撅（绕脚底的 Root 转），头回过来看你
    if (ch.bodyYaw || ch.bodyLean) rotModel(B.Root, ch.bodyLean, ch.bodyYaw, 0);
    if (ch.chest) rotModel(B.Chest || B.Spine, ch.chest * 0.5, 0, 0);
    rotModel(B.Head, ch.pitch, ch.yaw, ch.roll);
    var fallAngle = fallFrame(dt);
    if (fallAngle) poseRoot(B.Root, fallAngle, ch.hop);
    else liftModel(B.Root, ch.hop);
    setMorph('BellyPress', clamp(ch.press, 0, 1), 'max');
    setMorph('BellyPuff', clamp(ch.puff, 0, 1), 'max');
    setMorph('MouthOpen', clamp(ch.mouth, 0, 1), 'max');
    applyLids(Math.max(ch.blink, ch.squint * 0.78), dt);
    rig.model.updateMatrixWorld(true);
    if (needsFx()) kickFx();
  }

  // ------------------------------------------------------------ 2D overlay effects
  var parts = [];       // generic particles
  var pie = null;       // flying pie
  var fxRaf = 0, fxLast = 0;
  function ensureFx() {
    if (fx) return true;
    stage = document.getElementById('stage'); sceneEl = document.getElementById('scene');
    if (!stage || !sceneEl) return false;
    fx = document.createElement('canvas'); fx.id = 'talkFx'; fx.setAttribute('aria-hidden', 'true');
    stage.insertBefore(fx, sceneEl.nextSibling);
    g2 = fx.getContext('2d');
    var ro = window.ResizeObserver ? new ResizeObserver(resizeFx) : null;
    if (ro) ro.observe(stage); else addEventListener('resize', resizeFx);
    resizeFx();
    return true;
  }
  function resizeFx() {
    if (!fx) return;
    var r = stage.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; Hh = r.height;
    fx.width = Math.max(1, Math.round(W * dpr)); fx.height = Math.max(1, Math.round(Hh * dpr));
  }
  function needsFx() { return parts.length || pie || squirt.on || squirt.drops.length || (voice.state === 'recording') || hasEffect('dizzy'); }
  function kickFx() { if (fxRaf || !fx) return; fxLast = now(); fxRaf = requestAnimationFrame(fxLoop); }
  function fxLoop() {
    fxRaf = 0;
    if (broken) return;
    try {
      var t = now(), dt = Math.min(0.05, (t - fxLast) / 1000); fxLast = t;
      stepFx(dt, t / 1000);
      drawFx(t / 1000);
    } catch (e) { fail(e); return; }
    if (needsFx()) fxRaf = requestAnimationFrame(fxLoop);
    else if (g2) g2.clearRect(0, 0, fx.width, fx.height);
  }
  function addPart(p) { if (parts.length < 260) parts.push(p); }
  function stepFx(dt, t) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.life += dt;
      p.vy += (p.g || 0) * dt;
      if (p.drag) { var k = Math.exp(-dt * p.drag); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.grow) p.r += p.grow * dt;
      if (p.spin) p.rot = (p.rot || 0) + p.spin * dt;
      if (p.life >= p.max) parts.splice(i, 1);
    }
    if (pie) stepPie(dt);
    stepSquirtFx(dt);
  }
  function drawFx(t) {
    var c = g2;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, Hh);
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.delay > 0) continue;
      var u = p.life / p.max, a = p.fadeIn ? Math.min(1, p.life / p.fadeIn) : 1;
      a *= 1 - Math.pow(u, p.fadePow || 2);
      c.save();
      c.globalAlpha = clamp(a * (p.alpha || 1), 0, 1);
      if (p.type === 'cloud') {
        var gr = c.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.1, p.x, p.y, p.r);
        gr.addColorStop(0, 'rgba(250,255,225,0.95)'); gr.addColorStop(0.6, p.color); gr.addColorStop(1, 'rgba(190,214,150,0)');
        c.fillStyle = gr; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
      } else if (p.type === 'blob') {
        c.translate(p.x, p.y); c.rotate(p.rot || 0);
        c.fillStyle = p.color; c.beginPath(); c.ellipse(0, 0, p.r * 1.2, p.r * 0.85, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.ellipse(-p.r * 0.35, -p.r * 0.3, p.r * 0.35, p.r * 0.22, 0, 0, TAU); c.fill();
      } else if (p.type === 'drop') {
        var sp = Math.hypot(p.vx, p.vy) || 1, len = clamp(sp * 0.012, 1, 2.6);
        c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx));
        c.fillStyle = 'rgba(170,224,246,0.95)'; c.beginPath(); c.ellipse(0, 0, p.r * len, p.r, 0, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.arc(p.r * 0.3, -p.r * 0.3, p.r * 0.35, 0, TAU); c.fill();
      } else if (p.type === 'star') {
        drawStar(c, p.x, p.y, p.r * Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.1)), (p.rot || 0) + u, p.color || 'rgba(255,236,150,0.98)');
      } else if (p.type === 'heart') {
        drawHeart(c, p.x, p.y, p.r, p.color || '#f29b93');
      } else if (p.type === 'ring') {
        c.strokeStyle = p.color || 'rgba(255,255,255,0.9)'; c.lineWidth = 2.4 * (1 - u) + 0.5;
        c.beginPath(); c.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - u, 3)), 0, TAU); c.stroke();
      } else if (p.type === 'text') {
        var s = u < 0.16 ? 0.6 + 0.4 * (u / 0.16) * 1.15 : 1;
        c.translate(p.x, p.y - u * 22); c.scale(s, s);
        c.font = '800 ' + (p.size || 22) + 'px "PingFang SC","Microsoft YaHei",system-ui,sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 6;
        c.strokeStyle = 'rgba(255,255,255,0.95)'; c.strokeText(p.text, 0, 0);
        c.fillStyle = p.color || '#e48b5a'; c.fillText(p.text, 0, 0);
      }
      c.restore();
    }
    var dz = hasEffect('dizzy');
    if (dz) drawDizzy(c, dz, t);
    if (voice.state === 'recording') drawListening(c, t);
    if (pie) drawPie(c);
    drawSquirt(c, t);
  }
  function drawStar(c, x, y, s, rot, color) {
    if (s <= 0.3) return;
    c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = color; c.beginPath();
    for (var i = 0; i < 10; i++) { var rr = i % 2 ? s * 0.45 : s, a = i * Math.PI / 5 - Math.PI / 2; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    c.closePath(); c.fill(); c.restore();
  }
  function drawHeart(c, x, y, s, color) {
    c.save(); c.translate(x, y); c.scale(s / 10, s / 10); c.fillStyle = color; c.beginPath();
    c.moveTo(0, 4); c.bezierCurveTo(-10, -3, -6, -11, 0, -6); c.bezierCurveTo(6, -11, 10, -3, 0, 4); c.fill(); c.restore();
  }
  function headPoint() { var tg = targets(); if (!tg || !tg.head) return null; return stagePoint(tg.head); }
  function drawDizzy(c, e, t) {
    var hp = headPoint(); if (!hp) return;
    var fade = 1 - ease((e.t - (e.dur - 0.45)) / 0.45), n = 5;
    for (var i = 0; i < n; i++) {
      var a = t * 4.2 + i * TAU / n, x = hp.x + Math.cos(a) * 46, y = hp.y - 42 + Math.sin(a) * 12;
      c.save(); c.globalAlpha = fade * (Math.sin(a) > 0 ? 1 : 0.55);
      drawStar(c, x, y, 7 + (Math.sin(a) > 0 ? 2 : 0), a, i % 2 ? '#ffd76a' : '#fff0a8');
      c.restore();
    }
  }
  function drawListening(c, t) {
    var hp = headPoint(); if (!hp) return;
    var lv = clamp(voice.level * 6, 0, 1);
    c.save();
    c.lineCap = 'round';
    for (var i = 0; i < 3; i++) {
      var r = 16 + i * 9 + lv * 6, a = 0.25 + 0.6 * lv * (1 - i * 0.25);
      c.strokeStyle = 'rgba(112,160,132,' + a.toFixed(3) + ')'; c.lineWidth = 2.4;
      c.beginPath(); c.arc(hp.x + 58, hp.y - 8, r, -0.7, 0.7); c.stroke();
      c.beginPath(); c.arc(hp.x - 58, hp.y - 8, r, Math.PI - 0.7, Math.PI + 0.7); c.stroke();
    }
    c.restore();
  }

  // ------------------------------------------------------------ pokes
  var pokes = [], dizzyUntil = 0;
  function regionAt(cx, cy) {
    try {
      var c = H.char(), d = c && c.hitDetails ? c.hitDetails(cx, cy) : null;
      if (!d || !d.point) return null;
      var y = d.point.y - (rig.model ? rig.model.position.y : 0);
      return y > 3.55 ? 'head' : y > 2.65 ? 'chest' : y > 1.55 ? 'belly' : 'legs';
    } catch (e) { return null; }
  }
  function onScenePointer(e) {
    if (broken || !rig.ok || !H || !e.isPrimary || (e.button != null && e.button !== 0)) return;
    if (!pokeAllowed()) return;
    var region = regionAt(e.clientX, e.clientY);
    if (!region) return;
    ensureFx();
    var p = stagePoint({ x: e.clientX, y: e.clientY }), t = now(), red = reduced() ? 0.5 : 1;
    pokes = pokes.filter(function (x) { return t - x < 1600; }); pokes.push(t);
    var combo = pokes.length;
    if (region === 'head') {
      kickSpring('nod', 2.2 * red); kickSpring('tilt', rand(-1.4, 1.4) * red);
      addEffect({ kind: 'boop', dur: 0.45 });
      A.boop();
      addPart({ type: 'heart', x: p.x + rand(-8, 8), y: p.y - 10, vx: rand(-20, 20), vy: -70, life: 0, max: 0.9, r: rand(9, 13), drag: 1.5 });
    } else if (region === 'belly' || region === 'chest') {
      kickSpring('belly', (region === 'belly' ? 9 : 6) * red);
      kickSpring('chest', -2.2 * red);
      A.boing(Math.min(combo, 8));
      addPart({ type: 'ring', x: p.x, y: p.y, life: 0, max: 0.3, r0: 6, r1: 28, color: 'rgba(255,255,255,0.9)', vx: 0, vy: 0 });
      if (combo >= 3) addPart({ type: 'star', x: p.x + rand(-20, 20), y: p.y - 14, vx: rand(-60, 60), vy: rand(-140, -70), g: 260, life: 0, max: 0.7, r: rand(5, 8), rot: rand(0, 6) });
    } else {
      kickSpring('hop', 2.2 * red); kickSpring('tilt', rand(-0.8, 0.8) * red);
      addEffect({ kind: 'giggle', dur: 0.6 });
      A.squeak();
    }
    vib(10);
    if (hasEffect('dizzy')) {
      // 已经晕了还在戳：再戳 5 下就摔倒
      if (++dizzyTaps >= 5) { startFall(); kickFx(); return; }
    } else if (combo >= 6 && t > dizzyUntil) {
      dizzyUntil = t + 4200;
      pokes.length = 0; dizzyTaps = 0;
      addEffect({ kind: 'dizzy', dur: 3.2 });
      A.dizzy();
      vib(40);
      say(pick(LINES.dizzy), true);
    }
    kickFx();
  }
  var dizzyTaps = 0;
  function pokeAllowed() {
    if (H.currentTab() !== 'companion') return false;
    var m = H.mode();
    if (m && m !== 'habit') return false;
    var sb = document.getElementById('sheetBackdrop'), mini = document.getElementById('mini');
    if ((sb && !sb.hidden) || (mini && !mini.hidden)) return false;
    return true;
  }

  // ------------------------------------------------------------ gags: fart / pie / squirt
  var gagAt = 0;
  function gagReady(ms) { var t = now(); if (t - gagAt < (ms || 700)) return false; gagAt = t; return true; }

  function doFart() {
    if (!gagReady(1400)) return;
    ensureFx();
    addEffect({ kind: 'fart', dur: 2.0, len: rand(0.45, 1.0), side: Math.random() < 0.5 ? -1 : 1 });
    kickFx();
  }

  // 屁是 3D 的小绿云：从屁股（身体后下方）喷出来，往后、往外飘。身体会挡住它，所以看起来确实是从后面出来的。
  var BUTT = [0, 1.45, -0.85];   // 模型空间：身体后下方（肚子最鼓处的背面再往下一点）
  var puffs = { group: null, list: [], tex: null, v: null };
  function puffTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), gr = g.createRadialGradient(52, 50, 6, 64, 64, 56);
    gr.addColorStop(0, '#f6fbd8'); gr.addColorStop(0.55, '#d6e9a2'); gr.addColorStop(1, '#bcd88a');
    g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 54, 0, TAU); g.fill();
    g.lineWidth = 6; g.strokeStyle = 'rgba(110,138,70,0.9)'; g.stroke();
    g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.beginPath(); g.arc(64, 64, 36, 3.6, 4.4); g.stroke();
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function buttWorld(out) {
    // 模型空间的屁股位置，跟着身体转向/前倾一起转，再换到世界坐标
    rig.e.set(ch.bodyLean, ch.bodyYaw, 0, 'YXZ');
    out.set(BUTT[0], BUTT[1], BUTT[2]).applyEuler(rig.e);
    return rig.model.localToWorld(out);
  }
  function fartPuffs(e) {
    if (!T || !rig.model || !rig.model.parent) return;
    var sc = rig.model.parent;
    while (sc.parent) sc = sc.parent;
    if (!puffs.group) {
      puffs.group = new T.Group(); puffs.group.name = 'Naiwa fart puffs';
      puffs.tex = puffTexture(); puffs.v = new T.Vector3();
      for (var i = 0; i < 14; i++) {
        var s = new T.Sprite(new T.SpriteMaterial({ map: puffs.tex, transparent: true, depthWrite: false, opacity: 0 }));
        s.visible = false; puffs.group.add(s);
        puffs.list.push({ s: s, on: false });
      }
    }
    if (puffs.group.parent !== sc) sc.add(puffs.group);
    var n = reduced() ? 6 : 12, q = rig.model.getWorldQuaternion(new T.Quaternion());
    for (var j = 0; j < n && j < puffs.list.length; j++) {
      var p = puffs.list[j];
      // 模型空间方向：向后为主，左右散开，稍微往上
      var back = rand(0.9, 1.7), sideV = rand(-0.9, 0.9), up = rand(0.15, 0.7);
      var dir = new T.Vector3(sideV, up, -back).applyEuler(new T.Euler(0, ch.bodyYaw || e.side * 0.95, 0, 'YXZ')).applyQuaternion(q);
      p.on = true; p.delay = j * 0.03; p.age = 0; p.max = rand(1.1, 1.7);
      p.vel = dir; p.r0 = rand(0.28, 0.42); p.r1 = rand(0.95, 1.45);
      p.pos = buttWorld(new T.Vector3()).add(new T.Vector3(rand(-0.1, 0.1), rand(-0.08, 0.08), 0));
      p.s.position.copy(p.pos); p.s.scale.setScalar(0.01); p.s.visible = false;
    }
    puffs.group.visible = true;
    // 屏幕上的“噗～”和小闪光贴在屁股那一侧
    try {
      var bp = buttWorld(new T.Vector3()).project(camera), rc = sceneEl.getBoundingClientRect();
      var pt = stagePoint({ x: rc.left + (bp.x + 1) / 2 * rc.width, y: rc.top + (1 - bp.y) / 2 * rc.height });
      var dx = e.side > 0 ? -1 : 1;
      addPart({ type: 'text', text: pick(['噗～', '噗噜噜', '噗！']), x: pt.x + dx * 64, y: pt.y - 8, vx: dx * 18, vy: -14, life: 0, max: 1.3, size: 22, color: '#7f9a4e' });
      for (var s2 = 0; s2 < 4; s2++) addPart({ type: 'star', x: pt.x + dx * rand(30, 70), y: pt.y + rand(-30, 10), vx: dx * rand(20, 60), vy: rand(-80, -30), life: 0, max: 0.8, r: rand(4, 7), delay: 0.15 + s2 * 0.08, color: 'rgba(255,250,200,0.95)' });
    } catch (x) {}
    kickFx();
  }
  function stepPuffs(dt) {
    if (!puffs.group || !puffs.group.visible) return;
    var any = false;
    for (var i = 0; i < puffs.list.length; i++) {
      var p = puffs.list[i];
      if (!p.on) continue;
      any = true;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      var u = p.age / p.max;
      if (u >= 1) { p.on = false; p.s.visible = false; continue; }
      var drag = Math.exp(-dt * 1.6);
      p.vel.multiplyScalar(drag); p.vel.y += 0.25 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.s.position.copy(p.pos);
      p.s.scale.setScalar(p.r0 + (p.r1 - p.r0) * ease(Math.min(1, u * 1.6)));
      p.s.material.opacity = Math.min(1, p.age / 0.08) * (1 - Math.pow(u, 1.8)) * 0.95;
      p.s.visible = true;
    }
    if (!any) puffs.group.visible = false;
  }

  function doPie() {
    if (pie || !gagReady(900)) return;
    var tg = targets(); if (!tg || !tg.mouth || !ensureFx()) return;
    var m = stagePoint(tg.mouth), hd = tg.head ? stagePoint(tg.head) : m;
    var target = { x: m.x * 0.6 + hd.x * 0.4, y: m.y * 0.55 + hd.y * 0.45 - 6 };
    pie = { t: 0, dur: 0.46, x0: W + 30, y0: Hh - 40, x1: target.x, y1: target.y, x: W + 30, y: Hh - 40, rot: 0, hit: false };
    A.whoosh();
    kickFx();
  }
  function stepPie(dt) {
    pie.t += dt;
    var u = clamp(pie.t / pie.dur, 0, 1);
    pie.x = pie.x0 + (pie.x1 - pie.x0) * u;
    pie.y = pie.y0 + (pie.y1 - pie.y0) * u - Math.sin(Math.PI * u) * 120;
    pie.rot = -u * 3.4;
    if (u >= 1 && !pie.hit) {
      pie.hit = true;
      var again = window.NaiwaBath && NaiwaBath.dirt && NaiwaBath.dirt.count('cream') > 0;
      A.splat(); vib(45);
      kickSpring('nod', -3.2 * (reduced() ? 0.5 : 1)); kickSpring('tilt', rand(-1.5, 1.5));
      addEffect({ kind: 'pieHit', dur: 2.3, again: again });
      try { if (window.NaiwaBath && NaiwaBath.dirt) NaiwaBath.dirt.add('cream', 'face', 3); } catch (e) {}
      for (var i = 0; i < (reduced() ? 8 : 18); i++) {
        var a = rand(0, TAU), sp = rand(120, 360);
        addPart({ type: 'blob', x: pie.x1, y: pie.y1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 900, drag: 0.6, life: 0, max: rand(0.5, 0.9), r: rand(3, 8), rot: rand(0, 6), spin: rand(-6, 6), color: pick(['#fffaf0', '#fff1dc', '#ffe5ee']) });
      }
      addPart({ type: 'ring', x: pie.x1, y: pie.y1, life: 0, max: 0.35, r0: 10, r1: 70, color: 'rgba(255,246,228,0.95)', vx: 0, vy: 0 });
      addPart({ type: 'text', text: '啪叽！', x: pie.x1 + 54, y: pie.y1 - 30, vx: 0, vy: 0, life: 0, max: 1.1, size: 24, color: '#e07a86' });
      if (!reduced() && stage) { stage.classList.remove('talk-shake'); void stage.offsetWidth; stage.classList.add('talk-shake'); }
      pie.fall = 0;
    }
    if (pie.hit) {
      pie.fall += dt;
      if (pie.fall > 0.45) pie = null;
    }
  }
  function drawPie(c) {
    var a = pie.hit ? 1 - pie.fall / 0.45 : 1;
    c.save(); c.globalAlpha = clamp(a, 0, 1);
    c.translate(pie.x, pie.y + (pie.hit ? pie.fall * 80 : 0)); c.rotate(pie.rot);
    var s = pie.hit ? 1.1 : 0.85 + 0.25 * (pie.t / pie.dur);
    c.scale(s, s);
    c.fillStyle = '#d9a46a'; c.beginPath(); c.ellipse(0, 6, 30, 11, 0, 0, TAU); c.fill();
    c.fillStyle = '#c88b52'; c.beginPath(); c.ellipse(0, 8, 30, 8, 0, 0, Math.PI); c.fill();
    c.fillStyle = '#fffaf0'; c.beginPath();
    c.moveTo(-28, 4); c.bezierCurveTo(-26, -16, -8, -20, 0, -16); c.bezierCurveTo(10, -22, 28, -14, 28, 4); c.closePath(); c.fill();
    c.fillStyle = '#ffe9ef'; c.beginPath(); c.ellipse(-8, -6, 9, 5, 0, 0, TAU); c.fill();
    c.fillStyle = '#e0505f'; c.beginPath(); c.arc(4, -20, 6, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.arc(2, -22, 2, 0, TAU); c.fill();
    c.restore();
  }

  // squirt (hold)
  var squirt = { on: false, t: 0, drops: [], acc: 0, src: null, tgt: null, cleaned: 0, started: 0, pointer: null };
  function squirtStart(e) {
    if (squirt.on || !ensureFx()) return;
    var tg = targets(); if (!tg || !tg.mouth) return;
    squirt.on = true; squirt.t = 0; squirt.cleaned = 0; squirt.started = now();
    squirt.pointer = e && e.pointerId;
    A.tone(260, 0.08, { to: 420, gain: 0.05, type: 'triangle' });
    vib(12);
    kickFx();
  }
  function squirtStop() {
    if (!squirt.on) return;
    squirt.on = false;
    A.stopLoop('squirt');
    var held = (now() - squirt.started) / 1000;
    if (held > 0.45) {
      addEffect({ kind: 'shakeOff', dur: 0.9 });
      A.shake();
      setTimeout(function () { say(squirt.cleaned ? pick(LINES.squirtClean) : pick(LINES.squirt), true); }, 380);
    }
  }
  function stepSquirtFx(dt) {
    var tg = squirt.on ? targets() : null;
    if (squirt.on && tg && tg.mouth) {
      squirt.t += dt;
      if (squirt.t > 4) { squirtStop(); }
      var m = stagePoint(tg.mouth), hd = tg.head ? stagePoint(tg.head) : m;
      // 水柱在脸上左右扫：自然地覆盖整张脸
      var wob = reduced() ? 6 : 18;
      squirt.tgt = { x: m.x * 0.7 + hd.x * 0.3 + Math.sin(squirt.t * 4.2) * wob * 1.6, y: m.y * 0.8 + hd.y * 0.2 + Math.cos(squirt.t * 6.3) * wob * 1.3 };
      squirt.src = { x: W - 18, y: Hh - 26 };
      squirt.acc += dt * (reduced() ? 50 : 140);
      while (squirt.acc >= 1) {
        squirt.acc -= 1;
        squirt.drops.push({ u: 0, sp: rand(2.6, 3.3), off: rand(-4, 4), r: rand(2.2, 3.6) });
      }
      A.setLoop('squirt', 0.07, 2600 + Math.sin(squirt.t * 20) * 400, 'highpass');
      if (Math.random() < dt * 6) A.burst(0.06, rand(500, 900), { type: 'bandpass', q: 2, gain: 0.05 });
      // 冲洗脸上的奶油/泥点 + 让奶蛙湿亮
      try {
        if (window.NaiwaBath && NaiwaBath.dirt) {
          var sr = stage.getBoundingClientRect();
          var res = NaiwaBath.dirt.washScreen(squirt.tgt.x + sr.left, squirt.tgt.y + sr.top, dt * 1.6, 'squirt');
          if (res && res.removed) squirt.cleaned += res.removed;
          NaiwaBath.dirt.splash(1.6);
        }
      } catch (e) {}
      if (Math.random() < dt * 10) vib(10);
      // 打到脸上的水花
      for (var k = 0; k < 2; k++) {
        var a = rand(-Math.PI, 0), sp2 = rand(90, 260);
        addPart({ type: 'drop', x: squirt.tgt.x + rand(-6, 6), y: squirt.tgt.y + rand(-4, 4), vx: Math.cos(a) * sp2, vy: Math.sin(a) * sp2, g: 900, life: 0, max: rand(0.25, 0.45), r: rand(1.4, 2.6) });
      }
    }
    for (var i = squirt.drops.length - 1; i >= 0; i--) {
      var d = squirt.drops[i];
      d.u += dt * d.sp;
      if (d.u >= 1 || !squirt.src) squirt.drops.splice(i, 1);
    }
  }
  function squirtRig(dt) {
    if (!squirt.on) return;
    var red = reduced() ? 0.4 : 1;
    ch.blink = Math.max(ch.blink, 0.85);
    ch.yaw += Math.sin(squirt.t * 11) * 0.12 * red;
    ch.pitch += -0.08 * red;
    ch.mouth = Math.max(ch.mouth, 0.15 + 0.2 * Math.abs(Math.sin(squirt.t * 13)));
  }
  function drawSquirt(c) {
    if (!squirt.src || !squirt.tgt || (!squirt.drops.length && !squirt.on)) return;
    var s = squirt.src, e = squirt.tgt, cx = (s.x + e.x) / 2 + 20, cy = Math.min(s.y, e.y) - 70;
    c.save();
    if (squirt.on) {
      c.strokeStyle = 'rgba(205,238,252,0.55)'; c.lineWidth = 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(s.x, s.y); c.quadraticCurveTo(cx, cy, e.x, e.y); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(s.x, s.y); c.quadraticCurveTo(cx, cy, e.x, e.y); c.stroke();
    }
    for (var i = 0; i < squirt.drops.length; i++) {
      var d = squirt.drops[i], u = d.u, w = 1 - u;
      var x = w * w * s.x + 2 * w * u * cx + u * u * e.x + d.off, y = w * w * s.y + 2 * w * u * cy + u * u * e.y + d.off * 0.5;
      c.fillStyle = 'rgba(170,224,246,0.95)'; c.beginPath(); c.arc(x, y, d.r, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(x - d.r * 0.3, y - d.r * 0.3, d.r * 0.35, 0, TAU); c.fill();
    }
    // 右下角的小水枪
    if (squirt.on) {
      c.translate(s.x + 6, s.y + 8); c.rotate(-0.7);
      c.fillStyle = '#7cc6e6'; roundRect(c, -12, -8, 30, 16, 7); c.fill();
      c.fillStyle = '#f3c75a'; roundRect(c, 8, -5, 14, 10, 4); c.fill();
      c.fillStyle = '#ee8a3a'; c.beginPath(); c.arc(-14, 0, 4, 0, TAU); c.fill();
    }
    c.restore();
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

  // bath: 洗澡时被水打到脸会眯眼、甩头
  function bathRig(dt) {
    var s = null;
    try { s = window.NaiwaBath && NaiwaBath.sprayState ? NaiwaBath.sprayState() : null; } catch (e) {}
    if (!s || !s.on || !s.onBody) { bathRig.t = 0; return; }
    bathRig.t = (bathRig.t || 0) + dt;
    var face = s.region === 0 || s.region === 1, gun = s.kind === 'gun', red = reduced() ? 0.4 : 1;
    if (face) {
      ch.blink = Math.max(ch.blink, gun ? 0.9 : 0.6);
      ch.yaw += Math.sin(bathRig.t * (gun ? 14 : 6)) * (gun ? 0.1 : 0.05) * red;
      ch.mouth = Math.max(ch.mouth, gun ? 0.2 + 0.15 * Math.abs(Math.sin(bathRig.t * 15)) : 0.1);
    } else {
      ch.squint = Math.max(ch.squint, gun ? 0.5 : 0.3);
      if (gun) ch.press = Math.max(ch.press, 0.12 + 0.06 * Math.sin(bathRig.t * 30));
    }
  }

  // ------------------------------------------------------------ voice mimic (学说话)
  var voice = { state: 'off', stream: null, src: null, proc: null, sink: null, hp: null, ctx: null, nf: 0.008, above: 0, quiet: 0, chunks: [], pre: [], len: 0, level: 0, playing: null, env: null, envStep: 512, playStart: 0, rate: 1, cooldown: 0, starting: false };
  function micSupported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && (window.isSecureContext !== false); }
  async function micStart() {
    if (voice.state !== 'off' || voice.starting) return;
    if (!micSupported()) { toast(window.isSecureContext === false ? '需要在 https 或本机地址下才能用麦克风' : '当前环境不支持麦克风'); return; }
    if (H && !H.soundOn()) { toast('声音关着呢，先在设置里打开声音吧'); return; }
    var raw = H && H.rawAudio();
    try { if (raw && raw.context && raw.context.state !== 'running') await raw.context.resume(); } catch (e) {}
    var a = H && H.audio();
    if (!a) { toast('声音还没准备好，点一下奶蛙再试试'); return; }
    voice.starting = true;
    setMicUi('starting');
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (!voice.starting) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      voice.stream = stream; voice.ctx = a.ctx;
      voice.src = a.ctx.createMediaStreamSource(stream);
      voice.hp = a.ctx.createBiquadFilter(); voice.hp.type = 'highpass'; voice.hp.frequency.value = 90;
      voice.proc = a.ctx.createScriptProcessor(2048, 1, 1);
      voice.sink = a.ctx.createGain(); voice.sink.gain.value = 0;
      voice.src.connect(voice.hp); voice.hp.connect(voice.proc); voice.proc.connect(voice.sink); voice.sink.connect(a.ctx.destination);
      voice.proc.onaudioprocess = onMic;
      voice.state = 'listening'; voice.chunks = []; voice.pre = []; voice.len = 0; voice.above = 0; voice.quiet = 0; voice.nf = 0.008;
      voice.starting = false;
      setMicUi('listening');
      say(LINES.micOn, true);
      addEffect({ kind: 'giggle', dur: 0.4 });
    } catch (err) {
      voice.starting = false;
      micStop(true);
      var name = err && err.name;
      toast(name === 'NotAllowedError' || name === 'SecurityError' ? '需要麦克风权限才能学你说话（声音只在本机处理，不会上传）'
        : name === 'NotFoundError' || name === 'OverconstrainedError' ? '没有找到麦克风' : '麦克风暂时打不开，稍后再试');
    }
  }
  function micStop(silent) {
    voice.starting = false;
    var was = voice.state !== 'off';
    try { if (voice.proc) { voice.proc.onaudioprocess = null; voice.proc.disconnect(); } } catch (e) {}
    try { if (voice.src) voice.src.disconnect(); if (voice.hp) voice.hp.disconnect(); if (voice.sink) voice.sink.disconnect(); } catch (e) {}
    try { if (voice.stream) voice.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { if (voice.playing) voice.playing.stop(); } catch (e) {}
    voice.stream = voice.src = voice.proc = voice.sink = voice.hp = voice.playing = null;
    voice.state = 'off'; voice.chunks = []; voice.pre = []; voice.env = null; voice.level = 0;
    setMicUi('off');
    if (was && !silent) say(LINES.micOff);
  }
  function onMic(ev) {
    if (voice.state === 'off') return;
    var input = ev.inputBuffer.getChannelData(0), n = input.length, sum = 0;
    for (var i = 0; i < n; i++) sum += input[i] * input[i];
    var rms = Math.sqrt(sum / n), blockSec = n / ev.inputBuffer.sampleRate;
    voice.level = voice.level * 0.6 + rms * 0.4;
    if (voice.state === 'playing') return;
    if (voice.cooldown > 0) { voice.cooldown -= blockSec; return; }
    var on = Math.max(0.018, voice.nf * 3.2), off = Math.max(0.011, voice.nf * 2);
    if (voice.state === 'listening') {
      voice.pre.push(new Float32Array(input));
      if (voice.pre.length > 6) voice.pre.shift();
      if (rms > on) voice.above++; else { voice.above = 0; voice.nf = voice.nf * 0.96 + Math.min(rms, 0.05) * 0.04; }
      if (voice.above >= 2) {
        voice.state = 'recording';
        voice.chunks = voice.pre.slice(); voice.pre = [];
        voice.len = voice.chunks.length * n; voice.quiet = 0; voice.voiced = 2 * blockSec;
        setMicUi('recording');
        kickFx();
      }
    } else if (voice.state === 'recording') {
      voice.chunks.push(new Float32Array(input)); voice.len += n;
      if (rms < off) voice.quiet += blockSec; else { voice.quiet = 0; voice.voiced += blockSec; }
      var total = voice.len / ev.inputBuffer.sampleRate;
      if (voice.quiet > 0.7 || total > 7) {
        var chunks = voice.chunks, rate = ev.inputBuffer.sampleRate, voiced = voice.voiced;
        voice.chunks = []; voice.len = 0;
        if (voiced >= 0.3) playBack(chunks, rate);
        else { voice.state = 'listening'; setMicUi('listening'); }
      }
    }
  }
  function playBack(chunks, rate) {
    var a = H && H.audio();
    if (!a) { voice.state = 'listening'; setMicUi('listening'); return; }
    var n = 0, i; for (i = 0; i < chunks.length; i++) n += chunks[i].length;
    // 去掉结尾大部分静音，留 0.12 秒
    var trim = Math.max(0, Math.floor((voice.quiet - 0.12) * rate));
    n = Math.max(1, n - trim);
    var buf = a.ctx.createBuffer(1, n, rate), d = buf.getChannelData(0), o = 0;
    for (i = 0; i < chunks.length && o < n; i++) { var c = chunks[i], m = Math.min(c.length, n - o); d.set(c.subarray(0, m), o); o += m; }
    var peak = 0; for (i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i]));
    var gain = peak > 0.001 ? Math.min(4, 0.8 / peak) : 1, fade = Math.min(n >> 1, Math.floor(rate * 0.015));
    for (i = 0; i < n; i++) { var f = i < fade ? i / fade : i > n - fade ? (n - i) / fade : 1; d[i] *= gain * f; }
    var step = voice.envStep, env = new Float32Array(Math.ceil(n / step)), emax = 0;
    for (i = 0; i < env.length; i++) { var s2 = 0, e2 = Math.min(n, (i + 1) * step); for (var j = i * step; j < e2; j++) s2 += d[j] * d[j]; env[i] = Math.sqrt(s2 / Math.max(1, e2 - i * step)); emax = Math.max(emax, env[i]); }
    if (emax > 0) for (i = 0; i < env.length; i++) env[i] /= emax;
    var V = VOICES[pref.voice] || VOICES.baby, ctx = a.ctx;
    var src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = V.rate;
    var shelf = ctx.createBiquadFilter(); shelf.type = V.shelf >= 0 ? 'highshelf' : 'lowshelf'; shelf.frequency.value = V.shelf >= 0 ? 2200 : 260; shelf.gain.value = Math.abs(V.shelf) * (V.shelf >= 0 ? 1 : 1.5);
    var out = ctx.createGain(); out.gain.value = 1.05;
    var head = src, ringOsc = null;
    if (V.ring) {
      var ring = ctx.createGain(); ring.gain.value = 0;
      ringOsc = ctx.createOscillator(); ringOsc.type = 'square'; ringOsc.frequency.value = V.ring;
      var depth = ctx.createGain(); depth.gain.value = 0.9; ringOsc.connect(depth); depth.connect(ring.gain);
      var dry = ctx.createGain(); dry.gain.value = 0.35;
      src.connect(ring); src.connect(dry); ring.connect(shelf); dry.connect(shelf);
      ringOsc.start();
    } else src.connect(shelf);
    shelf.connect(out); out.connect(a.out);
    voice.state = 'playing'; voice.env = env; voice.rate = V.rate; voice.envRate = rate; voice.playStart = ctx.currentTime; voice.playing = src;
    setMicUi('playing');
    src.onended = function () {
      try { if (ringOsc) ringOsc.stop(); } catch (e) {}
      if (voice.playing !== src) return;
      voice.playing = null; voice.env = null;
      if (voice.state === 'playing') { voice.state = voice.stream ? 'listening' : 'off'; voice.cooldown = 0.35; voice.pre = []; setMicUi(voice.state); }
    };
    try { src.start(); } catch (e) { voice.state = 'listening'; setMicUi('listening'); }
    if (Math.random() < 0.3) addEffect({ kind: 'giggle', dur: 0.3 });
    kickFx();
  }
  function voiceRig(dt) {
    var red = reduced() ? 0.4 : 1, t = now() / 1000;
    if (voice.state === 'playing' && voice.env && voice.ctx) {
      var el = (voice.ctx.currentTime - voice.playStart) * voice.rate * voice.envRate / voice.envStep;
      var k = Math.floor(el), fr = el - k, e0 = voice.env[k] || 0, e1 = voice.env[k + 1] || 0, v = e0 + (e1 - e0) * fr;
      voice.mouth = (voice.mouth || 0) + (clamp(Math.pow(v, 0.7) * 1.05, 0, 0.95) - (voice.mouth || 0)) * (1 - Math.exp(-dt * 30));
      ch.mouth = Math.max(ch.mouth, voice.mouth);
      ch.pitch += (voice.mouth - 0.3) * 0.08 * red;
      ch.roll += Math.sin(t * 3.1) * 0.05 * red;
      ch.press = Math.max(ch.press, voice.mouth * 0.15);
    } else {
      voice.mouth = (voice.mouth || 0) * Math.exp(-dt * 14);
      ch.mouth = Math.max(ch.mouth, voice.mouth);
    }
    if (voice.state === 'recording') {
      // 认真听：歪头、身子微微前倾、眼睛睁大
      ch.roll += 0.2 * red; ch.chest += 0.1 * red;
      ch.pitch += 0.05 * Math.sin(t * 2) * red;
    } else if (voice.state === 'listening') {
      ch.roll += Math.sin(t * 0.9) * 0.06 * red;
    }
  }

  // ------------------------------------------------------------ UI
  var ICONS = {
    mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/></svg>',
    fart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 15.5a3 3 0 1 1 1.2-5.75A4 4 0 0 1 16 9a3.25 3.25 0 1 1 .5 6.5Z"/><path d="M4 19h3M9.5 19h1.5M14 19h4"/></svg>',
    pie: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 14.5h17l-1.8 4a1.5 1.5 0 0 1-1.4.9H6.7a1.5 1.5 0 0 1-1.4-.9Z"/><path d="M4.5 14.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6"/><circle cx="12" cy="6" r="1.8"/><path d="M8 11.5c1 .7 2 .7 3 0M13 11.5c1 .7 2 .7 3 0"/></svg>',
    squirt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h11a2 2 0 0 1 2 2v1H4z"/><path d="M8 12l-1.5 6.5h3.5L11 12M17 10.5h3"/><path d="M21 7.5c.7.8.7 1.7 0 2.5M21 12c.7.8.7 1.7 0 2.5"/></svg>'
  };
  function buildUi() {
    stage = document.getElementById('stage'); sceneEl = document.getElementById('scene');
    if (!stage || !sceneEl) return false;
    tray = document.createElement('div');
    tray.className = 'talk-tray'; tray.hidden = true;
    tray.setAttribute('role', 'toolbar'); tray.setAttribute('aria-label', '逗一逗奶蛙');
    tray.innerHTML = [
      ['mic', '学说话', '打开麦克风，奶蛙学你说话'],
      ['fart', '放个屁', '让奶蛙放个屁'],
      ['pie', '奶油派', '扔一个奶油派'],
      ['squirt', '小水枪', '按住用小水枪滋奶蛙']
    ].map(function (b) { return '<button type="button" class="talk-btn" data-talk="' + b[0] + '" aria-label="' + b[2] + '"' + (b[0] === 'mic' ? ' aria-pressed="false"' : '') + '>' + ICONS[b[0]] + '<span>' + b[1] + '</span>' + (b[0] === 'mic' ? '<i class="talk-level"></i>' : '') + '</button>'; }).join('');
    stage.appendChild(tray);
    pill = document.createElement('div');
    pill.className = 'talk-pill'; pill.hidden = true; pill.setAttribute('role', 'status');
    pill.innerHTML = '<span class="talk-pill-dot"></span><b class="talk-pill-text">我在听…</b><span class="talk-voices" role="radiogroup" aria-label="奶蛙的声音">' +
      Object.keys(VOICES).map(function (k) { return '<button type="button" role="radio" data-voice="' + k + '" aria-checked="' + (pref.voice === k) + '">' + VOICES[k].name + '</button>'; }).join('') +
      '</span><button type="button" class="talk-pill-close" aria-label="关闭麦克风"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button>';
    stage.appendChild(pill);
    toastEl = document.createElement('div');
    toastEl.className = 'talk-toast'; toastEl.hidden = true; toastEl.setAttribute('role', 'status');
    (document.getElementById('app') || document.body).appendChild(toastEl);

    var stopper = function (ev) { ev.stopPropagation(); };
    [tray, pill].forEach(function (el) { ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (type) { el.addEventListener(type, stopper, { passive: true }); }); });
    tray.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-talk]'); if (!b) return;
      var k = b.dataset.talk;
      try { if (window.NaiwaShop && NaiwaShop.note) NaiwaShop.note('talk'); } catch (e) {}
      if (k === 'mic') { if (voice.state === 'off') micStart(); else micStop(); }
      else if (k === 'fart') doFart();
      else if (k === 'pie') doPie();
    });
    var sq = tray.querySelector('[data-talk="squirt"]');
    sq.addEventListener('pointerdown', function (ev) { ev.preventDefault(); try { sq.setPointerCapture(ev.pointerId); } catch (e) {} sq.classList.add('on'); squirtStart(ev); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) { sq.addEventListener(type, function () { sq.classList.remove('on'); squirtStop(); }); });
    sq.addEventListener('keydown', function (ev) { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) { ev.preventDefault(); sq.classList.add('on'); squirtStart(); } });
    sq.addEventListener('keyup', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') { sq.classList.remove('on'); squirtStop(); } });
    sq.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    pill.addEventListener('click', function (ev) {
      var v = ev.target.closest('[data-voice]');
      if (v) {
        pref.voice = v.dataset.voice; savePref();
        pill.querySelectorAll('[data-voice]').forEach(function (n) { n.setAttribute('aria-checked', String(n.dataset.voice === pref.voice)); });
        A.tone(pref.voice === 'giant' ? 220 : pref.voice === 'robot' ? 520 : 880, 0.12, { to: pref.voice === 'giant' ? 160 : 1100, gain: 0.04, type: pref.voice === 'robot' ? 'square' : 'sine' });
        return;
      }
      if (ev.target.closest('.talk-pill-close')) micStop();
    });
    sceneEl.addEventListener('pointerdown', function (e) { try { onScenePointer(e); } catch (err) { fail(err); } }, { passive: true });
    // 躺倒时不接受任何点按（原版的摸头/大笑也先不触发），保持“就那样躺着”
    stage.addEventListener('pointerdown', function (e) { if (FALL.state !== 'none' && e.target === sceneEl) e.stopPropagation(); }, true);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { micStop(true); squirtStop(); } });
    window.addEventListener('pagehide', function () { micStop(true); });
    setInterval(syncUi, 300);
    return true;
  }
  var micUi = 'off';
  function setMicUi(state) {
    micUi = state;
    if (!tray) return;
    var b = tray.querySelector('[data-talk="mic"]');
    b.classList.toggle('on', state !== 'off');
    b.setAttribute('aria-pressed', String(state !== 'off'));
    pill.hidden = state === 'off';
    pill.dataset.state = state;
    var text = pill.querySelector('.talk-pill-text');
    text.textContent = state === 'starting' ? '正在打开麦克风…' : state === 'recording' ? '奶蛙在认真听…' : state === 'playing' ? '奶蛙学给你听～' : '说点什么，我学给你听';
    var idle = document.getElementById('idleHint');
    if (idle) idle.classList.toggle('talk-hide', state !== 'off');
  }
  function trayAllowed() {
    if (!H || !H.ready || broken) return false;
    if (H.currentTab() !== 'companion') return false;
    var m = H.mode();
    if (m && m !== 'habit') return false;
    var mini = document.getElementById('mini'), loader = document.getElementById('loader');
    if ((mini && !mini.hidden) || (loader && !loader.hidden && loader.style.display !== 'none')) return false;
    if (!window.__NAIWA_READY__) return false;
    return true;
  }
  function syncUi() {
    if (!tray) return;
    var ok = trayAllowed();
    if (tray.hidden === ok) tray.hidden = !ok;
    if (!ok && voice.state !== 'off') micStop(true);
    if (!ok && squirt.on) squirtStop();
    var lvl = tray.querySelector('.talk-level');
    if (lvl) lvl.style.transform = 'scale(' + (1 + clamp(voice.level * 18, 0, 0.8)).toFixed(3) + ')';
    // 渲染循环停了（比如跑酷全屏）就别留着麦克风
    if (voice.state !== 'off' && now() - lastRigFrame > 2500) micStop(true);
  }

  function fail(e) {
    broken = true;
    try { console.warn('[talk] disabled:', e); } catch (x) {}
    try { micStop(true); } catch (x) {}
    try { A.stopLoop('squirt'); } catch (x) {}
    try { if (tray) tray.hidden = true; if (pill) pill.hidden = true; } catch (x) {}
    try { if (g2) g2.clearRect(0, 0, fx.width, fx.height); } catch (x) {}
    try { if (rig.written) restoreWritten(); } catch (x) {}
    try { if (puffs.group) puffs.group.visible = false; } catch (x) {}
  }

  // ------------------------------------------------------------ install
  function hookFrame() {
    var NB = window.NaiwaBath;
    if (!NB || NB.__talkHooked) return !!(NB && NB.__talkHooked);
    var orig = NB.frame;
    NB.frame = function (dt, sc, cam, mdl, THREE) {
      orig.apply(this, arguments);
      try { rigFrame(dt, sc, cam, mdl, THREE); } catch (e) { fail(e); }
    };
    NB.__talkHooked = true;
    return true;
  }
  function boot() {
    if (!window.NaiwaHost) return;
    hookFrame();
    window.NaiwaHost.when(function (host) {
      H = host;
      hookFrame();
      if (!buildUi()) return;
      host.on('tab', function () { syncUi(); });
    });
  }
  window.NaiwaTalk = {
    version: '1.4.0',
    // 0.10.160：让奶蛙看向屏幕上的一个点（clientX, clientY），持续 ms 毫秒；eating() 调试用
    // 0.10.161：om 是这一眼的快慢（2 很慢 … 12 很快）；glance(kind, speed) 马上来一次空闲张望，kind = side/up/down/diag/pan，speed = slow/mid/fast
    lookAt: function (x, y, ms, om) { gaze.pan = null; lookAt(x, y, ms, om); },
    glance: function (kind, speed) { var tg = targets(); if (!tg || !tg.head) return 0; var ms = idleGlance(now(), tg.head, kind, speed); gaze.glanceAt = now() + ms + 2500; return Math.round(ms); },
    foodSpot: function () { try { return foodSpot(); } catch (e) { return null; } },
    // 0.10.163：点按次数和其中看过来的次数（调试用，看概率对不对）；reset 清零
    followStats: function (reset) { var r = { taps: follow.taps, looks: follow.looks, on: follow.on }; if (reset) { follow.taps = follow.looks = 0; follow.last = 0; } return r; },
    eating: function () { return { food: eat.food, t: +eat.t.toFixed(2), bites: eat.bites, sprite: !!(eat.sprite && eat.sprite.visible), gaze: [+gaze.yaw.toFixed(2), +gaze.pitch.toFixed(2)] }; },
    fart: function () { doFart(); },
    pie: function () { doPie(); },
    // 0.10.183：在屏幕点 (x, y) 戳一下奶蛙（拜访好友小窝时由接触层转过来，不经过游戏原来的点击）；没戳到奶蛙返回 false
    poke: function (x, y) {
      try {
        if (broken || !rig.ok || !H || !pokeAllowed() || !regionAt(x, y)) return false;
        onScenePointer({ isPrimary: true, button: 0, clientX: x, clientY: y });
        return true;
      } catch (e) { return false; }
    },
    squirt: function (on) { if (on) squirtStart(); else squirtStop(); },
    mic: function (on) { if (on) micStart(); else micStop(); },
    // 调试：不用真麦克风，直接用一段合成声音测试“学说话”的变声和口型
    testVoice: function (seconds) {
      var a = H && H.audio(); if (!a) return false;
      var rate = a.ctx.sampleRate, n = Math.floor(rate * (seconds || 1.2)), buf = new Float32Array(n);
      for (var i = 0; i < n; i++) { var t = i / rate, sy = Math.abs(Math.sin(t * 7)); buf[i] = 0.4 * sy * (Math.sin(TAU * 210 * t) + 0.5 * Math.sin(TAU * 420 * t) + 0.25 * Math.sin(TAU * 630 * t)); }
      voice.ctx = a.ctx; voice.quiet = 0;
      playBack([buf], rate);
      return true;
    },
    fall: function () { startFall(); },
    state: function () { return { broken: broken, rig: rig.ok, voice: voice.state, effects: effects.map(function (e) { return e.kind; }), tray: tray && !tray.hidden, squirt: squirt.on, fall: FALL.state, lid: +lidSmooth.toFixed(2) }; }
  };
  boot();
})();
