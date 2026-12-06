/* 奶蛙小窝 0.10.197 · 探险 / 公会的声音 NaiwaSfx
 *
 * 用户反馈：新探险的配音“太难听”、奖励感不足。原来是单个方波 / 锯齿波“哔”一声，加上包里的几段录音（perfect / amazing / nice…）。
 * 这里全部换成柔和的合成音：
 *   - 铃音（正弦 + 两个泛音，快衰减）、拨弦（三角波过低通）、气声（白噪声过带通，挥砍 / 冲刺）、闷鼓（正弦往下滑，撞击）；
 *   - 都在 C 大调五声音阶上，连续捡经验 / 连续打倒会一级一级往上走（越捡越爽）；
 *   - 总线：轻压缩 + 一点点回声（只给铃音和和弦），不刺耳、不糊。
 * 录音一段都不再播放（voice('nice') 之类改成对应的小旋律），原文件留在包里没删。
 * 声音跟着游戏自己的声音开关：NaiwaHost.audio() 关着时返回 null，这里什么都不做。
 *
 * 接口：NaiwaSfx.play(kind, x)、NaiwaSfx.tone(freq, dur, type, vol, slide, delay)（旧 tone 的柔和版）、NaiwaSfx.kinds()
 *
 * 0.10.204（用户：武器特效声音再大一点、音乐更激情、爽感多一点）：
 *   - 武器 / 打击类声音单独走一路 hot 总线（约 1.9 倍），并且每一下叠一层低频“咚”的冲击，打在怪身上更有分量；
 *   - NaiwaSfx.music('run' | 'boss' | 'off')：现做的战斗音乐（140 拍，底鼓 + 反拍镲 + 跳动贝斯 + 五声琶音，首领战加军鼓、琶音加密、升一个调）；
 *     music.danger(0~1) 残血时加心跳；跟着游戏的声音开关，关着就不响；
 *   - 新声音：heart（心跳）、clutch（险中脱身的一口气）。
 */
(function () {
  'use strict';
  if (window.NaiwaSfx) return;
  // C 大调五声：C5 D5 E5 G5 A5 C6 D6 E6 G6 A6 C7 D7 E7
  var PENT = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093, 2349.32, 2637.02];
  var BUS = null, NOISE = null, live = 0, lastPlay = {};
  var LOW_CAP = (typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 4) || (typeof window !== 'undefined' && window.__NAIWA_WEBGL1__) ? 16 : 24;
  var THROT = { gem: 35, pop: 40, shot: 45, slash: 55, swish: 60, zap: 55, ice: 45 };
  function au() { try { return window.NaiwaHost && NaiwaHost.audio ? NaiwaHost.audio() : null; } catch (e) { return null; } }
  function bus(a) {
    if (BUS && BUS.ctx === a.ctx && BUS.out === a.out) return BUS;
    var c = a.ctx, b = { ctx: c, out: a.out };
    b.comp = c.createDynamicsCompressor();
    try { b.comp.threshold.value = -16; b.comp.knee.value = 14; b.comp.ratio.value = 3; b.comp.attack.value = 0.004; b.comp.release.value = 0.22; } catch (e) {}
    b.comp.connect(a.out);
    b.dry = c.createGain(); b.dry.gain.value = 1; b.dry.connect(b.comp);
    b.hot = c.createGain(); b.hot.gain.value = 1.9; b.hot.connect(b.comp);         // 0.10.204 武器 / 打击声
    b.mus = c.createGain(); b.mus.gain.value = 0.0001; b.mus.connect(b.comp);     // 0.10.204 战斗音乐（淡入淡出）
    // 共享 BGM 滤波器总线（避免每 16 分音符新建 BiquadFilterNode）
    b.musHp7k = c.createBiquadFilter(); b.musHp7k.type = 'highpass'; b.musHp7k.frequency.value = 7000; b.musHp7k.connect(b.mus);
    b.musBp18 = c.createBiquadFilter(); b.musBp18.type = 'bandpass'; b.musBp18.frequency.value = 1800; b.musBp18.Q.value = 0.6; b.musBp18.connect(b.mus);
    b.musLp900 = c.createBiquadFilter(); b.musLp900.type = 'lowpass'; b.musLp900.frequency.value = 900; b.musLp900.Q.value = 0.5; b.musLp900.connect(b.mus);
    b.musLp2600 = c.createBiquadFilter(); b.musLp2600.type = 'lowpass'; b.musLp2600.frequency.value = 2600; b.musLp2600.Q.value = 0.5; b.musLp2600.connect(b.mus);
    // 铃音泛音波形（gem / pop 单个振荡器即可发三泛音铃声）
    try { b.bellWave = c.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.32, 0, 0.1])); } catch (e) { b.bellWave = null; }
    b.hotBus = { ctx: c, out: a.out, comp: b.comp, dry: b.hot, send: null, hot: b.hot, bellWave: b.bellWave };
    // 回声：0.17 秒、反馈 0.28、过 2.6k 低通（像在木屋里）
    b.send = c.createGain(); b.send.gain.value = 0.24;
    var d = c.createDelay(1); d.delayTime.value = 0.17;
    var fb = c.createGain(); fb.gain.value = 0.28;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    b.send.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(b.comp);
    BUS = b; NOISE = null;
    return b;
  }
  function noiseBuf(c) {
    if (NOISE && NOISE.sampleRate === c.sampleRate) return NOISE;
    var n = Math.floor(c.sampleRate * 1), buf = c.createBuffer(1, n, c.sampleRate), ch = buf.getChannelData(0);
    for (var i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    return (NOISE = buf);
  }
  // 包络：极短起音、指数衰减（不会“哔”地一下切掉）
  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
  }
  function route(b, node, o) { node.connect((o && o.dest) || b.dry); if (o && o.echo && b.send) node.connect(b.send); }
  // 一个振荡器：o = {a 起音, slide 滑到的频率, st 滑音时长, lp 低通, det 失谐(音分), echo, dest 共享输出节点, wave PeriodicWave}
  function osc(b, type, f, t, dur, vol, o) {
    o = o || {};
    var c = b.ctx, s = c.createOscillator(), g = c.createGain(), a = o.a || 0.006, f2 = null;
    if (o.wave && s.setPeriodicWave) s.setPeriodicWave(o.wave);
    else s.type = type;
    s.frequency.setValueAtTime(f, t);
    if (o.slide) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + (o.st || dur));
    if (o.det) s.detune.setValueAtTime(o.det, t);
    env(g, t, a, vol, dur);
    var last = s;
    if (o.lp && !o.dest) { f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.setValueAtTime(o.lp, t); f2.Q.value = 0.5; s.connect(f2); last = f2; }
    last.connect(g); route(b, g, o);
    s.start(t); s.stop(t + a + dur + 0.06);
    live++;
    s.onended = function () {
      live = live > 0 ? live - 1 : 0;
      try { s.disconnect(); if (f2) f2.disconnect(); g.disconnect(); } catch (e) {}
    };
  }
  function bellFast(b, f, t, vol, dur, echo) {
    if (b.bellWave) { osc(b, 'sine', f, t, dur, vol, { a: 0.003, echo: echo, wave: b.bellWave }); return; }
    osc(b, 'sine', f, t, dur, vol, { a: 0.003, echo: echo });
  }
  function bell(b, f, t, vol, dur, echo) {
    osc(b, 'sine', f, t, dur, vol, { a: 0.003, echo: echo });
    osc(b, 'sine', f * 2.005, t, dur * 0.5, vol * 0.32, { a: 0.002, echo: echo });
    osc(b, 'sine', f * 3.99, t, dur * 0.2, vol * 0.1, { a: 0.001 });
  }
  function pluck(b, f, t, vol, dur, o) { o = o || {}; o.a = o.a || 0.005; if (!o.dest) o.lp = o.lp || Math.min(8000, f * 3.2); osc(b, 'triangle', f, t, dur, vol, o); }
  // 白噪声过滤：o = {type, f, f2 扫到, q, dest}
  function puff(b, t, dur, vol, o) {
    o = o || {};
    var c = b.ctx, s = c.createBufferSource(), fl = null, g = c.createGain();
    s.buffer = noiseBuf(c);
    env(g, t, o.a || 0.004, vol, dur);
    if (o.dest) {
      s.connect(g); g.connect(o.dest);
    } else {
      fl = c.createBiquadFilter();
      fl.type = o.type || 'bandpass'; fl.frequency.setValueAtTime(o.f || 1200, t); fl.Q.value = o.q || 0.9;
      if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
      s.connect(fl); fl.connect(g); route(b, g, o);
    }
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.08);
    live++;
    s.onended = function () {
      live = live > 0 ? live - 1 : 0;
      try { s.disconnect(); if (fl) fl.disconnect(); g.disconnect(); } catch (e) {}
    };
  }
  function thump(b, t, f0, f1, dur, vol) { osc(b, 'sine', f0, t, dur, vol, { a: 0.003, slide: f1, st: Math.min(dur, 0.12) }); }
  function chord(b, fs, t, vol, dur, dest) { fs.forEach(function (f, i) { osc(b, 'triangle', f, t, dur, vol, { a: 0.02, lp: 2400, det: (i - 1) * 4, echo: !dest, dest: dest }); }); }
  function arp(b, fs, t, gap, vol, dur, echo) { fs.forEach(function (f, i) { bell(b, f, t + i * gap, vol, dur, echo); }); }
  // 连续阶梯：同一种声音在 win 秒内连着来，就往上走一级（最多 max 级）
  var LAD = {};
  function step(k, win, max) { var n = performance.now(), L = LAD[k] || (LAD[k] = { i: -1, t: 0 }); L.i = n - L.t < win * 1000 ? Math.min(max, L.i + 1) : 0; L.t = n; return L.i; }
  var LOW = { shot: 1, gem: 1, pop: 1, slash: 1, swish: 1, tick: 1, zap: 1, flash: 1, fuse: 1 };
  // 0.10.204 走 hot 总线、并叠一层低频冲击的声音
  var HOT = { shot: [150, 70, 0.07, 0.05], slash: [170, 60, 0.1, 0.08], swish: [150, 60, 0.09, 0.05], spin: [120, 50, 0.16, 0.07], dash: [110, 50, 0.12, 0.05],
    slam: [0], boom: [0], splat: [0], zap: [200, 90, 0.06, 0.04], ice: [240, 110, 0.07, 0.04], magic: [180, 80, 0.12, 0.05], charged: [140, 55, 0.16, 0.08],
    parry: [0], wind: [100, 45, 0.2, 0.05], pop: [260, 120, 0.05, 0.035], hurt: [0] };
  var K = {
    // ---- 战斗里很频繁的：要轻
    shot: function (b, t) { puff(b, t, 0.04, 0.016, { f: 2600, q: 1.4 }); pluck(b, PENT[7 + (Math.random() * 3 | 0)], t, 0.011, 0.05); },
    slash: function (b, t) { puff(b, t, 0.1, 0.045, { f: 2000, f2: 650, q: 0.8 }); },
    swish: function (b, t) { puff(b, t, 0.11, 0.03, { f: 1500, f2: 500, q: 0.8 }); },
    spin: function (b, t) { puff(b, t, 0.22, 0.04, { f: 600, f2: 1800, q: 1 }); },
    dash: function (b, t) { puff(b, t, 0.13, 0.042, { f: 500, f2: 1500, q: 0.9 }); },
    pop: function (b, t, x) {      // 打倒：小气泡“啵”，连续打倒一级级往上
      var i = step('pop', 0.6, 7), f = PENT[2 + i];
      osc(b, 'sine', f * 0.55, t, 0.08, 0.045, { a: 0.003, slide: f * 1.1, st: 0.06 });
      bellFast(b, f * 2, t + 0.015, 0.014, 0.12);
      if ((x || 0) >= 0.5) { thump(b, t, 180, 70, 0.16, 0.07); bell(b, f * 1.5, t + 0.05, 0.03, 0.3, true); }
    },
    gem: function (b, t) { var i = step('gem', 0.4, 10); bellFast(b, PENT[Math.min(12, i + 2)], t, 0.026, 0.16); },
    hurt: function (b, t) { osc(b, 'triangle', 330, t, 0.14, 0.05, { slide: 180, lp: 1100 }); puff(b, t, 0.08, 0.028, { type: 'lowpass', f: 900 }); },
    heal: function (b, t) { osc(b, 'sine', 659.25, t, 0.22, 0.045, { slide: 987.77, st: 0.18 }); bell(b, 1318.51, t + 0.08, 0.02, 0.3, true); bell(b, 1760, t + 0.16, 0.018, 0.3, true); },
    parry: function (b, t) { thump(b, t, 240, 110, 0.12, 0.06); bell(b, 1567.98, t, 0.06, 0.5, true); bell(b, 2349.32, t + 0.03, 0.035, 0.38, true); },
    witch: function (b, t) { osc(b, 'sine', 523.25, t, 0.45, 0.035, { slide: 392, lp: 1400 }); osc(b, 'sine', 530, t, 0.45, 0.025, { slide: 396, lp: 1400 }); },
    boom: function (b, t) { thump(b, t, 130, 38, 0.4, 0.15); puff(b, t, 0.32, 0.06, { type: 'lowpass', f: 320 }); },
    slam: function (b, t) { thump(b, t, 150, 55, 0.2, 0.12); puff(b, t, 0.12, 0.045, { type: 'lowpass', f: 450 }); },
    leap: function (b, t) { osc(b, 'sine', 330, t, 0.18, 0.045, { slide: 660 }); },
    flash: function (b, t) { puff(b, t, 0.06, 0.022, { type: 'highpass', f: 3200 }); bell(b, 1760, t, 0.022, 0.1); },
    magic: function (b, t) { arp(b, [1046.5, 1318.51, 1567.98], t, 0.05, 0.024, 0.22, true); },
    ice: function (b, t) { bell(b, 1975.53, t, 0.024, 0.13); bell(b, 2637.02, t + 0.04, 0.018, 0.12); },
    zap: function (b, t) { pluck(b, 1567.98, t, 0.024, 0.07, { slide: 784 }); puff(b, t, 0.04, 0.014, { type: 'highpass', f: 4000 }); },
    wind: function (b, t) { puff(b, t, 0.36, 0.03, { f: 300, f2: 900, q: 0.7 }); },
    boing: function (b, t) { osc(b, 'sine', 196, t, 0.22, 0.06, { slide: 588, st: 0.12 }); },
    fuse: function (b, t) { puff(b, t, 0.3, 0.018, { type: 'highpass', f: 4200 }); },
    splat: function (b, t) { thump(b, t, 220, 90, 0.12, 0.07); puff(b, t, 0.1, 0.04, { type: 'lowpass', f: 700 }); },
    charged: function (b, t) { bell(b, 1046.5, t, 0.035, 0.14); bell(b, 1567.98, t + 0.06, 0.035, 0.2, true); },
    boss: function (b, t) {       // 首领登场：温暖的“咚——咚”，不是锯齿波
      thump(b, t, 92, 46, 0.5, 0.14); chord(b, [98, 146.83], t, 0.05, 0.6);
      thump(b, t + 0.34, 92, 46, 0.6, 0.12); chord(b, [110, 164.81], t + 0.34, 0.05, 0.8);
    },
    'break': function (b, t) { thump(b, t, 200, 80, 0.18, 0.08); puff(b, t, 0.18, 0.05, { f: 1300, q: 0.8 }); arp(b, [1567.98, 1318.51, 1046.5], t + 0.04, 0.06, 0.035, 0.3, true); },
    awaken: function (b, t) {
      arp(b, [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98], t, 0.06, 0.042, 0.4, true);
      chord(b, [1046.5, 1318.51, 1567.98], t + 0.36, 0.026, 0.9);
      puff(b, t + 0.3, 0.7, 0.012, { type: 'highpass', f: 6000, echo: true });
    },
    win: function (b, t) {        // 胜利小号角：拨弦三连 → 暖和弦 → 闪光
      pluck(b, 523.25, t, 0.05, 0.14); pluck(b, 659.25, t + 0.11, 0.05, 0.14); pluck(b, 783.99, t + 0.22, 0.05, 0.16);
      chord(b, [1046.5, 1318.51, 1567.98], t + 0.36, 0.034, 1);
      arp(b, [2093, 2637.02, 3135.96], t + 0.38, 0.08, 0.02, 0.3, true);
    },
    lose: function (b, t) { pluck(b, 659.25, t, 0.04, 0.2); pluck(b, 587.33, t + 0.16, 0.04, 0.2); pluck(b, 523.25, t + 0.32, 0.04, 0.4); osc(b, 'sine', 261.63, t + 0.32, 0.6, 0.03, { lp: 800 }); },
    // ---- 奖励
    levelup: function (b, t, x) {
      var tier = x | 0, n = 5 + Math.min(3, tier);
      arp(b, PENT.slice(0, n), t, 0.045, 0.036, 0.28, true);
      if (tier >= 2) chord(b, [1046.5, 1318.51, 1567.98], t + n * 0.045, 0.022, 0.7);
      if (tier >= 3) arp(b, [2093, 2637.02, 3135.96, 4186], t + n * 0.045 + 0.1, 0.07, 0.016, 0.3, true);
      if (tier >= 4) K.awaken(b, t + 0.5);
    },
    card: function (b, t, x) {
      var tier = x | 0;
      puff(b, t, 0.12, 0.03, { f: 900, f2: 2400, q: 0.8 });
      bell(b, 783.99, t + 0.03, 0.04, 0.2); bell(b, 1567.98, t + 0.08, 0.035, 0.35, true);
      if (tier >= 2) arp(b, [2093, 2637.02], t + 0.14, 0.06, 0.02, 0.3, true);
      if (tier >= 3) chord(b, [1046.5, 1318.51, 1567.98], t + 0.12, 0.022, 0.6);
    },
    chest: function (b, t) {       // 开箱：木头“咚咚” → 一串闪光往上
      thump(b, t, 190, 120, 0.08, 0.07); puff(b, t, 0.06, 0.03, { type: 'lowpass', f: 900 });
      thump(b, t + 0.12, 210, 130, 0.08, 0.07);
      arp(b, PENT.slice(3, 10), t + 0.26, 0.045, 0.03, 0.3, true);
      bell(b, 2093, t + 0.6, 0.03, 0.7, true);
    },
    coin: function (b, t, x) { var f = PENT[Math.min(12, 3 + (x | 0))]; bell(b, f, t, 0.034, 0.22, true); bell(b, f * 1.5, t + 0.03, 0.014, 0.14); },
    tick: function (b, t) { pluck(b, 2093, t, 0.01, 0.03); },
    jackpot: function (b, t) {
      K.chest(b, t);
      chord(b, [1046.5, 1318.51, 1567.98, 2093], t + 0.62, 0.026, 1.1);
      for (var i = 0; i < 10; i++) bell(b, PENT[6 + (Math.random() * 7 | 0)], t + 0.7 + i * 0.07, 0.016, 0.16, true);
    },
    record: function (b, t) { arp(b, [783.99, 1046.5, 1318.51, 1567.98], t, 0.07, 0.036, 0.3, true); chord(b, [1046.5, 1318.51, 1567.98], t + 0.3, 0.024, 0.8); },
    // ---- 原来的录音：换成小旋律
    nice: function (b, t) { pluck(b, 783.99, t, 0.04, 0.12); pluck(b, 1046.5, t + 0.07, 0.04, 0.16); bell(b, 2093, t + 0.14, 0.018, 0.25, true); },
    amazing: function (b, t) { arp(b, [1046.5, 1318.51, 1567.98, 2093], t, 0.05, 0.034, 0.3, true); chord(b, [1046.5, 1318.51, 1567.98], t + 0.2, 0.022, 0.7); },
    combo: function (b, t) { arp(b, [783.99, 880, 1046.5, 1318.51], t, 0.04, 0.03, 0.18, false); },
    perfect: function (b, t) { bell(b, 1567.98, t, 0.04, 0.4, true); bell(b, 1975.53, t, 0.028, 0.4, true); bell(b, 2349.32, t, 0.022, 0.4, true); },
    upgrade: function (b, t) { K.levelup(b, t, 1); },
    heart: function (b, t, x) { var v = 0.07 + 0.05 * (x || 0); thump(b, t, 70, 45, 0.16, v); thump(b, t + 0.2, 66, 42, 0.2, v * 0.75); },
    clutch: function (b, t) { puff(b, t, 0.45, 0.05, { f: 400, f2: 1800, q: 0.7 }); bell(b, 1567.98, t + 0.12, 0.03, 0.6, true); osc(b, 'sine', 196, t, 0.5, 0.05, { slide: 392, st: 0.4 }); },
    achievement: function (b, t) { K.record(b, t); }
  };
  function play(kind, x, delay) {
    var f = K[kind]; if (!f) return false;
    var a = au(); if (!a) return false;
    if (live > LOW_CAP && LOW[kind]) return false;   // 同时太多声音时，先丢掉最频繁的小声音
    var gap = THROT[kind];
    if (gap && !delay) {
      var now = performance.now();
      if (now - (lastPlay[kind] || 0) < gap) return false;
      lastPlay[kind] = now;
    }
    try {
      var b = bus(a), t = a.ctx.currentTime + 0.005 + (delay || 0), hp = HOT[kind];
      if (hp) { f(b.hotBus, t, x); if (hp.length > 1) thump(b.hotBus, t, hp[0], hp[1], hp[2], hp[3]); }
      else f(b, t, x);
      return true;
    } catch (e) { return false; }
  }
  // 旧 tone(freq, dur, type, vol, slide, delay) 的柔和版：方波 / 锯齿波也换成过低通的三角波，起音 6 毫秒
  function tone(freq, dur, type, vol, slide, delay) {
    var a = au(); if (!a) return;
    try {
      var b = bus(a), t = a.ctx.currentTime + 0.005 + (delay || 0), v = (vol || 0.06) * (type === 'square' || type === 'sawtooth' ? 0.6 : 0.85);
      if (type === 'sine') osc(b, 'sine', freq, t, dur, v, { slide: slide || 0, echo: dur > 0.25 });
      else pluck(b, freq, t, v, dur, { slide: slide || 0, echo: dur > 0.25 });
    } catch (e) {}
  }
  // ------------------------------------------------------------ 0.10.204 战斗音乐（现做，循环；走共享滤波器总线，零每拍 Biquad 分配）
  // 4 小节和弦 Am – F – C – G（激昂一点的小调进行），140 拍、16 分音符步进；首领战升到 Bm 的同样进行、加军鼓、琶音 16 分全开。
  var M = { mode: 'off', step: 0, next: 0, timer: 0, danger: 0, heartAt: 0, vol: 0.55 };
  var PROG = [[220, [440, 523.25, 659.25]], [174.61, [349.23, 440, 523.25]], [261.63, [523.25, 659.25, 783.99]], [196, [392, 493.88, 587.33]]];
  function hat(b, t, v) { puff(b, t, 0.035, v, { dest: b.musHp7k }); }
  function kick(b, t, v) { thump(b, t, 150, 42, 0.18, v); }
  function snare(b, t, v) { puff(b, t, 0.14, v, { dest: b.musBp18 }); osc(b, 'triangle', 220, t, 0.08, v * 0.6, { slide: 160 }); }
  function musBus(a) { var b = bus(a); return { ctx: b.ctx, out: b.out, comp: b.comp, dry: b.mus, send: null, musHp7k: b.musHp7k, musBp18: b.musBp18, musLp900: b.musLp900, musLp2600: b.musLp2600 }; }
  function schedule(aO, horizon) {
    if (typeof document !== 'undefined' && document.hidden) return;
    var a = aO || au();
    if (!a || M.mode === 'off') { return; }
    horizon = horizon || 0.18;
    var b = bus(a), mb = musBus(a), c = a.ctx, boss = M.mode === 'boss', bpm = boss ? 152 : 140, sp = 60 / bpm / 4;
    if (M.next < c.currentTime) M.next = c.currentTime + 0.05;
    while (M.next < c.currentTime + horizon) {
      var t = M.next, i = M.step % 16, bar = Math.floor(M.step / 16) % 4, ch = PROG[bar], k = boss ? 1.1225 : 1;
      if (i % 4 === 0) kick(mb, t, 0.16);
      if (boss && (i === 4 || i === 12)) snare(mb, t, 0.07);
      if (!boss && i === 12) snare(mb, t, 0.05);
      if (i % 4 === 2) hat(mb, t, 0.03); else if (boss && i % 2 === 1) hat(mb, t, 0.014);
      // 跳动贝斯：八分音符，走共享 900Hz 低通总线
      if (i % 2 === 0) osc(mb, 'triangle', ch[0] / 2 * k * (i % 8 === 6 ? 2 : 1), t, sp * 1.6, 0.075, { a: 0.004, dest: mb.musLp900 });
      // 琶音：走共享 2.6kHz 低通总线
      if (boss || i % 2 === 0) { var n = ch[1][(i >> (boss ? 0 : 1)) % 3] * (i >= 8 ? 2 : 1) * k; pluck(mb, n, t, boss ? 0.026 : 0.022, sp * 1.8, { dest: mb.musLp2600 }); }
      // 每小节开头一个长和弦垫底
      if (i === 0) chord(mb, [ch[1][0] * k, ch[1][1] * k, ch[1][2] * k], t, 0.016, sp * 15, mb.musLp2600);
      M.step++; M.next += sp;
    }
    // 残血：心跳（越危险越快、越响），走普通总线
    if (M.danger > 0.01) {
      if (M.heartAt < c.currentTime) M.heartAt = c.currentTime + 0.02;
      while (M.heartAt < c.currentTime + horizon) { K.heart(b, M.heartAt, M.danger); M.heartAt += 1.05 - M.danger * 0.45; }
    }
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { M.next = 0; M.heartAt = 0; } });
  }
  function music(mode) {
    mode = mode === 'boss' || mode === 'run' ? mode : 'off';
    var a = au(), was = M.mode;
    M.mode = mode;
    if (a) {
      var b = bus(a), g = b.mus.gain, t = a.ctx.currentTime;
      try {
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t);
        else { g.cancelScheduledValues(t); g.setValueAtTime(Math.max(0.0001, g.value), t); }
        g.linearRampToValueAtTime(mode === 'off' ? 0.0001 : M.vol, t + (mode === 'off' ? 0.45 : 1.2));
      } catch (e) {}
      if (was === 'off' && mode !== 'off') { M.step = 0; M.next = t + 0.08; }
    }
    if (mode !== 'off' && !M.timer) M.timer = setInterval(schedule, 50);
    if (mode === 'off' && M.timer) { clearInterval(M.timer); M.timer = 0; }
    if (mode === 'off') M.danger = 0;
    return M.mode;
  }
  music.danger = function (v) { M.danger = Math.max(0, Math.min(1, v || 0)); };
  // 离线试听：把 [start, start+sec) 这一段一次排好（a = {ctx: OfflineAudioContext, out}）
  music.preview = function (a, start, sec, mode, danger) {
    var keep = { mode: M.mode, step: M.step, next: M.next, danger: M.danger, heartAt: M.heartAt };
    var b = bus(a); b.mus.gain.setValueAtTime(M.vol, 0);
    M.mode = mode; M.step = 0; M.next = start; M.danger = danger || 0; M.heartAt = start + 0.02;
    // 直接按时间排：用真 ctx 的节点，currentTime 以 start 为准
    var c = a.ctx, mb = musBus(a), boss = mode === 'boss', bpm = boss ? 152 : 140, sp = 60 / bpm / 4, t = start, n = 0;
    while (t < start + sec) {
      var i = n % 16, bar = Math.floor(n / 16) % 4, ch = PROG[bar], k = boss ? 1.1225 : 1;
      if (i % 4 === 0) kick(mb, t, 0.16);
      if (boss && (i === 4 || i === 12)) snare(mb, t, 0.07);
      if (!boss && i === 12) snare(mb, t, 0.05);
      if (i % 4 === 2) hat(mb, t, 0.03); else if (boss && i % 2 === 1) hat(mb, t, 0.014);
      if (i % 2 === 0) osc(mb, 'triangle', ch[0] / 2 * k * (i % 8 === 6 ? 2 : 1), t, sp * 1.6, 0.075, { a: 0.004, dest: mb.musLp900 });
      if (boss || i % 2 === 0) pluck(mb, ch[1][(i >> (boss ? 0 : 1)) % 3] * (i >= 8 ? 2 : 1) * k, t, boss ? 0.026 : 0.022, sp * 1.8, { dest: mb.musLp2600 });
      if (i === 0) chord(mb, [ch[1][0] * k, ch[1][1] * k, ch[1][2] * k], t, 0.016, sp * 15, mb.musLp2600);
      n++; t += sp;
    }
    if (danger) { for (var h = start + 0.3; h < start + sec; h += 1.05 - danger * 0.45) K.heart(b, h, danger); }
    M.mode = keep.mode; M.step = keep.step; M.next = keep.next; M.danger = keep.danger; M.heartAt = keep.heartAt;
    return n;
  };
  music.state = function () { return { mode: M.mode, step: M.step, danger: M.danger }; };
  window.NaiwaSfx = { version: '1.1.0', play: play, tone: tone, music: music, kinds: function () { return Object.keys(K); }, live: function () { return live; }, _reset: function () { live = 0; } };   // _reset 只给离线试听用
})();
