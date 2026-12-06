/* 奶蛙小窝 0.10.187 · NaiwaWish：流星祈福（双奖池）
 *
 * 两个奖池，同一套仪式：
 *   🌿 森灵奇遇 · 常驻池（银星铃券 / 星砂）：拂晓林间，萤火和落叶；流星薄荷绿 R / 琥珀金 SR。
 *   👑 星月典藏 · 至臻池（金星铃券 / 虹彩星钻）：午夜星穹，金粉和巨大弯月；流星冰蓝 R / 香槟金 SR / 欧泊彩虹 至臻。
 *       一半的 SR 和每一颗至臻水晶会先装成冰蓝或紫罗兰流星，半空顿帧、碎环、变成香槟金彩虹彗星。
 * 祈福台 → 按住星铃往下拉蓄力 → 松手星星射上夜空 → 流星 → 星盘涟漪 → 翻卡；
 * 翻到「至臻星冕水晶」：全屏降临（神光、旋转的星冕水晶、星盘、裂开、白闪）→ 真 3D 奶蛙穿着刚唤醒的那一阶星月礼装登场。
 *
 * 规则全部在 NaiwaEconomy（assets/economy/economy.js），这里只是界面和演出：
 *   结果在松手（或点跳过）那一刻由 E.pull 一次算好、一次发放、一次保存；之后的演出只是展示，关掉、跳过都不会重复发。
 */
(function () {
  'use strict';
  if (window.NaiwaWish) return;
  var CFG = window.NaiwaNestConfig, S = window.NaiwaNestStore, E = window.NaiwaEconomy;
  if (!CFG || !S || !E) return;
  var C = E.cfg, POOLS = C.pools;
  var H = function () { return window.NaiwaHost; };
  var MZ = function () { return window.NaiwaMonetize; };
  var html = document.documentElement;
  var TEST = false;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var esc = E.esc;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function reduced() { var h = H(); return !!(h && h.reduced && h.reduced()) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function toast(t) { var h = H(); if (h) h.toast(t); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function pct(v) { var s = (v * 100).toFixed(v * 100 < 1 ? 3 : 2).replace(/\.?0+$/, ''); return s + '%'; }
  var ORDER = { R: 1, SR: 2, SSR: 3, X: 4 };
  function isWeb() { return !!window.__NAIWA_WEB_EDITION__; }
  function openWebPromo(scene) { if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open(scene || 'supreme'); }
  var PID = isWeb() ? 'forest' : 'supreme';        // 当前奖池

  // ================================================================ 声音（WebAudio 合成，跟随游戏声音开关）
  var AU = { hum: null };
  function ac() {
    var h = H(); if (!h) return null;
    var a = h.audio && h.audio();
    if (!a && h.soundOn && h.soundOn()) { try { var raw = h.rawAudio(); if (raw && raw.context && raw.context.state === 'suspended') raw.context.resume(); } catch (e) {} }
    return a;
  }
  function tone(f, dur, type, vol, when, f2) {
    var a = ac(); if (!a) return;
    try {
      var c = a.ctx, t = c.currentTime + (when || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.out); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) {}
  }
  function bell(f, vol, when) { tone(f, 1.1, 'sine', vol || 0.08, when); tone(f * 2.76, 0.6, 'sine', (vol || 0.08) * 0.35, when); tone(f * 5.4, 0.3, 'sine', (vol || 0.08) * 0.15, when); }
  function noise(dur, f0, f1, vol, when, type) {
    var a = ac(); if (!a) return;
    try {
      var c = a.ctx, t = c.currentTime + (when || 0), len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      var s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
      s.buffer = buf; fl.type = type || 'bandpass'; fl.Q.value = 1.2; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + dur * 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl); fl.connect(g); g.connect(a.out); s.start(t); s.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function humStart() {
    var a = ac(); if (!a || AU.hum) return;
    try {
      var c = a.ctx, g = c.createGain(), o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator();
      o1.type = 'sine'; o2.type = 'triangle'; o3.type = 'sine';
      o1.frequency.value = 220; o2.frequency.value = 221.5; o3.frequency.value = 660;
      var g3 = c.createGain(); g3.gain.value = 0.25;
      g.gain.value = 0.0001;
      o1.connect(g); o2.connect(g); o3.connect(g3); g3.connect(g); g.connect(a.out);
      o1.start(); o2.start(); o3.start();
      AU.hum = { c: c, g: g, o: [o1, o2, o3] };
    } catch (e) { AU.hum = null; }
  }
  function humSet(k) {
    var h = AU.hum; if (!h) return;
    var t = h.c.currentTime, f = (PID === 'supreme' ? 196 : 247) * Math.pow(2, k * 2.2);
    h.o[0].frequency.setTargetAtTime(f, t, 0.05); h.o[1].frequency.setTargetAtTime(f * 1.006, t, 0.05); h.o[2].frequency.setTargetAtTime(f * 3, t, 0.05);
    h.g.gain.setTargetAtTime(0.015 + 0.06 * k, t, 0.06);
  }
  function humStop() {
    var h = AU.hum; if (!h) return; AU.hum = null;
    try { var t = h.c.currentTime; h.g.gain.setTargetAtTime(0.0001, t, 0.05); h.o.forEach(function (o) { o.stop(t + 0.3); }); } catch (e) {}
  }
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function flipSound(k, rar) {
    var f = 523.25 * Math.pow(2, PENTA[Math.min(k, PENTA.length - 1)] / 12);
    tone(f * 0.5, 0.12, 'triangle', 0.08, 0, f);
    bell(f, rar === 'R' ? 0.06 : 0.09, 0.02);
    if (rar === 'SR' || rar === 'SSR') bell(f * 1.5, 0.06, 0.08);
    if (rar === 'SSR') [0, 7, 12].forEach(function (s, i) { bell(659.25 * Math.pow(2, s / 12), 0.07, 0.12 + i * 0.08); });
    if (rar === 'X') [0, 4, 7, 12, 16].forEach(function (s, i) { bell(523.25 * Math.pow(2, s / 12), 0.08, 0.06 + i * 0.07); });
  }

  // ================================================================ 画布：两片天空
  var L = null, sky = null, fx = null, sg = null, fg = null, dpr = 1, VW = 0, VH = 0, raf = 0, lastT = 0, clock = 0;
  var stars = [], glints = [], parts = [], caches = {}, mix = 1;      // mix：0 = 森灵林间，1 = 至臻星穹
  var phase = 'off';           // altar / ritual / launch / meteor / ripple / cards / descent / cutin
  var M = null, rings = [];
  var rope = { y0: 0, pull: 0, charge: 0, down: false, py: 0, spring: 0, sv: 0, drop: 0 };
  var shake = 0, freeze = 0;

  function resize() {
    if (!L) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); VW = innerWidth; VH = innerHeight;
    [sky, fx].forEach(function (c) { c.width = Math.round(VW * dpr); c.height = Math.round(VH * dpr); c.style.width = VW + 'px'; c.style.height = VH + 'px'; });
    caches = {};
    stars = []; glints = [];
    for (var i = 0; i < 150; i++) stars.push({ x: Math.random(), y: Math.pow(Math.random(), 1.3) * 0.8, r: 0.5 + Math.random() * 1.3, p: Math.random() * 6.3, s: 0.6 + Math.random() * 2 });
    for (var j = 0; j < 16; j++) glints.push({ x: Math.random(), y: Math.random() * 0.62, r: 4 + Math.random() * 7, p: Math.random() * 6.3, s: 0.5 + Math.random() });
  }
  function ridge(g, w, h, base, amp, f1, f2, ph, col) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
    for (var x = 0; x <= w; x += w / 48) g.lineTo(x, h * base - Math.sin(x / w * f1 + ph) * h * amp - Math.sin(x / w * f2 + ph * 2) * h * amp * 0.35);
    g.lineTo(w, h); g.closePath(); g.fill();
  }
  function pine(g, x, y, s, col) {
    g.fillStyle = col; g.beginPath();
    for (var i = 0; i < 4; i++) { var yy = y - i * s * 0.62, ww = s * (0.95 - i * 0.2); g.moveTo(x - ww, yy); g.lineTo(x, yy - s * 0.95); g.lineTo(x + ww, yy); }
    g.fill(); g.fillRect(x - s * 0.09, y - s * 0.05, s * 0.18, s * 0.45);
  }
  function bake(pid) {
    var c = document.createElement('canvas'); c.width = sky.width; c.height = sky.height;
    var g = c.getContext('2d'), w = c.width, h = c.height, gr = g.createLinearGradient(0, 0, 0, h), hz;
    if (pid === 'forest') {
      // 拂晓前的林间：深青天顶 → 苔绿 → 地平线一抹奶油色晨光
      gr.addColorStop(0, '#3e5459'); gr.addColorStop(0.4, '#557069'); gr.addColorStop(0.72, '#7a9684'); gr.addColorStop(0.92, '#a6bd9c'); gr.addColorStop(1, '#cfdcb8');   // 0.10.193 暮色水彩（原来是深墨绿）
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      hz = g.createRadialGradient(w * 0.62, h * 0.96, 0, w * 0.62, h * 0.96, h * 0.5);
      hz.addColorStop(0, 'rgba(255,238,190,.55)'); hz.addColorStop(1, 'rgba(255,238,190,0)'); g.fillStyle = hz; g.fillRect(0, 0, w, h);
      ridge(g, w, h, 0.84, 0.03, 4.4, 11, 0.4, '#1e5a52');
      for (var i = 0; i < 16; i++) pine(g, w * (i / 15) + (i % 2 ? w * 0.02 : -w * 0.015), h * (0.9 + (i % 3) * 0.012), h * (0.05 + (i * 37 % 7) * 0.006), '#174943');
      ridge(g, w, h, 0.93, 0.018, 3.2, 9, 2.1, '#10352f');
      for (var j = 0; j < 9; j++) pine(g, w * (j / 8) + w * 0.03, h * 1.0, h * (0.08 + (j * 53 % 5) * 0.012), '#0b2924');
    } else {
      // 午夜星穹：深群青 → 皇家紫，远处的天文台穹顶，一轮巨大的香槟金弯月
      gr.addColorStop(0, '#454d70'); gr.addColorStop(0.42, '#5f6389'); gr.addColorStop(0.78, '#7f7a9f'); gr.addColorStop(1, '#a397b4');   // 0.10.193 暮色水彩（原来是深紫黑）
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      hz = g.createRadialGradient(w * 0.5, h * 1.04, 0, w * 0.5, h * 1.04, h * 0.6);
      hz.addColorStop(0, 'rgba(255,206,150,.42)'); hz.addColorStop(1, 'rgba(255,206,150,0)'); g.fillStyle = hz; g.fillRect(0, 0, w, h);
      // 弯月（右上），带柔光
      var mx = w * 0.8, my = h * 0.13, mr = Math.min(w, h) * 0.11;
      var mg = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 3);
      mg.addColorStop(0, 'rgba(255,232,170,.35)'); mg.addColorStop(1, 'rgba(255,232,170,0)'); g.fillStyle = mg; g.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
      g.save(); g.beginPath(); g.arc(mx, my, mr, 0, 6.283); g.arc(mx + mr * 0.42, my - mr * 0.22, mr * 0.88, 0, 6.283, true); g.closePath();
      var mf = g.createLinearGradient(mx - mr, my - mr, mx + mr, my + mr); mf.addColorStop(0, '#fff8de'); mf.addColorStop(0.6, '#f6d48a'); mf.addColorStop(1, '#d9a64e');
      g.fillStyle = mf; g.fill(); g.restore();
      // 星座连线
      g.strokeStyle = 'rgba(255,230,170,.22)'; g.lineWidth = Math.max(1, dpr * 0.8);
      var cons = [[0.12, 0.12], [0.2, 0.08], [0.27, 0.15], [0.35, 0.11], [0.31, 0.22]];
      g.beginPath(); cons.forEach(function (p, i) { if (i) g.lineTo(p[0] * w, p[1] * h); else g.moveTo(p[0] * w, p[1] * h); }); g.stroke();
      g.fillStyle = 'rgba(255,240,200,.75)'; cons.forEach(function (p) { g.beginPath(); g.arc(p[0] * w, p[1] * h, 1.8 * dpr, 0, 6.283); g.fill(); });
      ridge(g, w, h, 0.9, 0.022, 5.2, 13, 0.6, '#1b1a62');
      // 天文台穹顶
      var ox = w * 0.24, oy = h * 0.885, orr = Math.min(w, h) * 0.06;
      g.fillStyle = '#16154f'; g.fillRect(ox - orr * 0.9, oy - orr * 0.2, orr * 1.8, orr * 1.4);
      g.beginPath(); g.arc(ox, oy - orr * 0.2, orr * 0.9, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgba(255,214,140,.55)'; g.lineWidth = 1.4 * dpr; g.beginPath(); g.moveTo(ox - orr * 0.1, oy - orr * 1.1); g.lineTo(ox + orr * 0.5, oy - orr * 1.75); g.stroke();
      g.fillStyle = 'rgba(255,214,140,.8)'; g.fillRect(ox - orr * 0.18, oy + orr * 0.25, orr * 0.36, orr * 0.4);
      ridge(g, w, h, 0.955, 0.016, 4, 10, 2.2, '#100f40');
    }
    caches[pid] = c;
  }
  function crossStar(g, x, y, r, a) {
    g.globalAlpha = a;
    g.beginPath();
    g.moveTo(x, y - r); g.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y); g.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
    g.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y); g.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
    g.fill();
    g.globalAlpha = 1;
  }
  var BANDS = {
    forest: [['150,240,196', 0.14, 0.24, 0.6], ['255,236,170', 0.1, 0.32, 1.7], ['170,220,255', 0.08, 0.28, 3.1]],
    supreme: [['255,212,140', 0.15, 0.24, 0.6], ['255,168,210', 0.1, 0.32, 1.7], ['196,170,255', 0.12, 0.28, 3.1]]
  };
  function drawSky(dt) {
    var g = sg, w = sky.width, h = sky.height, k = dpr, target = PID === 'supreme' ? 1 : 0;
    mix += (target - mix) * (1 - Math.exp(-dt * 4));
    if (Math.abs(mix - target) < 0.002) mix = target;
    if (!caches.forest) bake('forest');
    if (!caches.supreme) bake('supreme');
    g.setTransform(1, 0, 0, 1, 0, 0);
    var sx = shake ? (Math.random() - 0.5) * shake * k : 0, sy = shake ? (Math.random() - 0.5) * shake * k : 0;
    g.globalAlpha = 1; g.drawImage(caches.forest, sx, sy);
    if (mix > 0.001) { g.globalAlpha = mix; g.drawImage(caches.supreme, sx, sy); g.globalAlpha = 1; }
    // 极光：两套颜色按 mix 叠
    g.globalCompositeOperation = 'lighter';
    [['forest', 1 - mix], ['supreme', mix]].forEach(function (set) {
      if (set[1] < 0.02) return;
      BANDS[set[0]].forEach(function (b, i) {
        var y0 = h * b[2], amp = h * 0.05;
        var gr = g.createLinearGradient(0, y0 - h * 0.12, 0, y0 + h * 0.1);
        gr.addColorStop(0, 'rgba(' + b[0] + ',0)'); gr.addColorStop(0.55, 'rgba(' + b[0] + ',' + (b[1] * set[1]).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + b[0] + ',0)');
        g.fillStyle = gr;
        g.beginPath(); g.moveTo(0, y0 + h * 0.12);
        for (var x = 0; x <= w; x += w / 24) g.lineTo(x, y0 + Math.sin(x / w * 4 + clock * 0.25 + b[3]) * amp + Math.sin(x / w * 9 - clock * 0.4 + i) * amp * 0.3);
        for (var x2 = w; x2 >= 0; x2 -= w / 24) g.lineTo(x2, y0 - h * 0.1 + Math.sin(x2 / w * 4 + clock * 0.25 + b[3]) * amp);
        g.closePath(); g.fill();
      });
    });
    g.globalCompositeOperation = 'source-over';
    // 星星（林间的少一些、淡一些）
    var sa = 0.55 + 0.45 * mix;
    g.fillStyle = '#ffffff';
    for (var i2 = 0; i2 < stars.length; i2++) {
      if (mix < 0.5 && i2 % 2) continue;
      var s = stars[i2], a = (0.45 + 0.55 * Math.abs(Math.sin(clock * s.s + s.p))) * sa;
      g.globalAlpha = a; g.beginPath(); g.arc(s.x * w + sx, s.y * h + sy, s.r * k, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = mix > 0.5 ? '#fff1c8' : '#f2fff0';
    for (var j = 0; j < glints.length; j++) {
      var q = glints[j], a2 = Math.pow(Math.max(0, Math.sin(clock * q.s + q.p)), 3);
      if (a2 > 0.02) crossStar(g, q.x * w + sx, q.y * h + sy, q.r * k * (0.6 + a2 * 0.6), a2);
    }
  }

  // ---------------------------------------------------------------- 粒子
  function spawn(x, y, vx, vy, life, size, color, kind, extra) {
    var p = { x: x, y: y, vx: vx, vy: vy, life: 0, max: life, size: size, color: color, kind: kind || 'dot' };
    if (extra) for (var k in extra) p[k] = extra[k];
    parts.push(p); if (parts.length > 800) parts.shift();
    return p;
  }
  function drawParts(dt) {
    var g = fg, k = dpr;
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      if (p.kind === 'gather') {
        var dx = p.tx - p.x, dy = p.ty - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        p.vx += dx / d * 900 * dt; p.vy += dy / d * 900 * dt; p.vx *= 0.92; p.vy *= 0.92;
        if (d < 14) { p.life = p.max; continue; }
      } else if (p.kind === 'shard') { p.vy += 380 * dt; p.rot += p.vr * dt; }
      else if (p.kind === 'fly') { p.vx += Math.sin(clock * 2 + p.ph) * 30 * dt; p.vy += Math.cos(clock * 1.6 + p.ph) * 24 * dt; p.vx *= 0.98; p.vy *= 0.98; }
      else if (p.kind === 'leaf') { p.vx = Math.sin(clock * 1.4 + p.ph) * 26; p.rot += p.vr * dt; }
      else { p.vy += (p.g || 0) * dt; p.vx *= 0.985; p.vy *= 0.985; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      var a = 1 - p.life / p.max;
      if (p.kind === 'leaf') {
        g.globalCompositeOperation = 'source-over';
        g.save(); g.translate(p.x * k, p.y * k); g.rotate(p.rot); g.scale(1, Math.abs(Math.cos(p.rot * 1.3)) * 0.8 + 0.2);
        g.globalAlpha = Math.min(1, a * 2) * 0.85; g.fillStyle = p.color;
        g.beginPath(); g.ellipse(0, 0, p.size * k, p.size * 0.45 * k, 0, 0, 6.283); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = k * 0.7; g.beginPath(); g.moveTo(-p.size * k, 0); g.lineTo(p.size * k, 0); g.stroke();
        g.restore(); continue;
      }
      g.globalCompositeOperation = 'lighter';
      if (p.kind === 'shard') {
        g.save(); g.translate(p.x * k, p.y * k); g.rotate(p.rot); g.globalAlpha = a; g.fillStyle = p.color;
        g.beginPath(); g.moveTo(0, -p.size * k); g.lineTo(p.size * 0.6 * k, p.size * 0.5 * k); g.lineTo(-p.size * 0.5 * k, p.size * 0.4 * k); g.closePath(); g.fill(); g.restore();
      } else if (p.kind === 'star') {
        g.fillStyle = p.color; crossStar(g, p.x * k, p.y * k, p.size * k * (0.5 + a * 0.5), a);
      } else if (p.kind === 'fly') {      // 萤火：一明一暗
        var b = 0.35 + 0.65 * Math.pow(Math.abs(Math.sin(clock * 2.4 + p.ph)), 2), fa = Math.min(1, p.life * 2, (p.max - p.life) * 1.5) * b;
        var rg = g.createRadialGradient(p.x * k, p.y * k, 0, p.x * k, p.y * k, p.size * 4 * k);
        rg.addColorStop(0, 'rgba(240,255,170,' + fa + ')'); rg.addColorStop(1, 'rgba(200,255,140,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(p.x * k, p.y * k, p.size * 4 * k, 0, 6.283); g.fill();
      } else {
        g.globalAlpha = a; g.fillStyle = p.color; g.beginPath(); g.arc(p.x * k, p.y * k, p.size * k, 0, 6.283); g.fill();
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  function ambient() {
    if (phase !== 'altar' && phase !== 'ritual') return;
    if (PID === 'forest') {
      if (Math.random() < 0.06) spawn(VW * Math.random(), VH * (0.45 + Math.random() * 0.4), 0, 0, 4 + Math.random() * 3, 1.6 + Math.random(), '#f0ffb0', 'fly', { ph: Math.random() * 6.3 });
      if (Math.random() < 0.025) spawn(VW * Math.random(), -10, 0, 28 + Math.random() * 22, 9, 4 + Math.random() * 3, pick(['#8fd8a0', '#c4e88a', '#f0d27a', '#7cc7a0']), 'leaf', { ph: Math.random() * 6.3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 2 });
    } else {
      if (Math.random() < 0.12) spawn(VW * (0.1 + Math.random() * 0.8), -6, (Math.random() - 0.5) * 10, 16 + Math.random() * 22, 6, 0.9 + Math.random() * 1.1, pick(['#ffe39a', '#fff6dc', '#ffd1e6']), Math.random() < 0.25 ? 'star' : 'dot', { size: 2.5 });
      if (Math.random() < 0.004 && !reduced()) {     // 偶尔一颗小流星划过顶上
        var y = VH * (0.05 + Math.random() * 0.15);
        for (var i = 0; i < 14; i++) spawn(VW * 0.9 - i * 9, y + i * 3, -260, 80, 0.5 + i * 0.02, 1.4 - i * 0.06, '#fff3c8', 'dot');
      }
    }
  }

  // ---------------------------------------------------------------- 星铃（风铃拉绳）
  function chimePos() {
    var rest = VH * 0.3, d = rope.drop, e = d >= 1 ? 1 : 1 + 2.4 * Math.pow(d - 1, 3) + 1.4 * Math.pow(d - 1, 2);
    return { x: VW / 2, y: (rest + rope.pull * VH * 0.26 + rope.spring) * e };
  }
  function drawRope() {
    var g = fg, k = dpr, p = chimePos(), t = clock, sup = PID === 'supreme';
    var sway = Math.sin(t * 1.6) * 6 * (1 - rope.charge);
    g.strokeStyle = sup ? 'rgba(255,236,190,.9)' : 'rgba(214,255,226,.85)'; g.lineWidth = 2 * k; g.lineCap = 'round';
    g.beginPath(); g.moveTo(p.x * k, 0); g.quadraticCurveTo((p.x + sway) * k, p.y * 0.5 * k, (p.x + sway * 0.3) * k, (p.y - 34) * k); g.stroke();
    if (!sup) {     // 森灵：绳上缠两片小叶
      [0.45, 0.7].forEach(function (f, i) { var yy = p.y * f, xx = p.x + sway * (1 - f) * 0.6; g.fillStyle = '#8fd8a0'; g.beginPath(); g.ellipse((xx + (i ? 6 : -6)) * k, yy * k, 7 * k, 3 * k, i ? 0.6 : -0.6, 0, 6.283); g.fill(); });
    }
    var glow = 26 + rope.charge * 60 + Math.sin(t * 3) * 3;
    var gr = g.createRadialGradient(p.x * k, p.y * k, 0, p.x * k, p.y * k, glow * k);
    gr.addColorStop(0, sup ? 'rgba(255,240,200,' + (0.5 + rope.charge * 0.4) + ')' : 'rgba(220,255,210,' + (0.45 + rope.charge * 0.4) + ')'); gr.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(p.x * k, p.y * k, glow * k, 0, 6.283); g.fill();
    g.fillStyle = sup ? '#f1cf83' : '#dfe8f4'; g.strokeStyle = sup ? '#8a6326' : '#56658c'; g.lineWidth = 1.5 * k;
    g.beginPath(); g.moveTo((p.x - 9) * k, (p.y - 20) * k); g.quadraticCurveTo(p.x * k, (p.y - 40) * k, (p.x + 9) * k, (p.y - 20) * k); g.lineTo((p.x + 11) * k, (p.y - 16) * k); g.lineTo((p.x - 11) * k, (p.y - 16) * k); g.closePath(); g.fill(); g.stroke();
    g.save(); g.translate(p.x * k, (p.y + 4) * k); g.rotate(Math.sin(t * 2.2) * 0.12 * (1 - rope.charge) + (rope.charge > 0.6 ? (Math.random() - 0.5) * 0.1 : 0));
    var R = 22 + rope.charge * 6;
    var sgr = g.createLinearGradient(-R * k, -R * k, R * k, R * k);
    if (sup) { sgr.addColorStop(0, '#fff6d8'); sgr.addColorStop(0.5, '#efcd7e'); sgr.addColorStop(1, '#c39443'); }
    else { sgr.addColorStop(0, '#ffffff'); sgr.addColorStop(0.5, '#dfe8f4'); sgr.addColorStop(1, '#9fb2d4'); }
    g.fillStyle = sgr; g.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = (i % 2 ? R * 0.48 : R) * k; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill(); g.strokeStyle = sup ? '#8a6326' : '#56658c'; g.lineWidth = 2 * k; g.lineJoin = 'round'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-R * 0.25 * k, -R * 0.3 * k, R * 0.18 * k, R * 0.09 * k, -0.6, 0, 6.283); g.fill();
    g.restore();
    [-1, 1].forEach(function (s) {
      var x = p.x + s * 30, y = p.y - 10;
      g.strokeStyle = 'rgba(255,236,190,.7)'; g.lineWidth = 1 * k; g.beginPath(); g.moveTo((p.x + s * 8) * k, (p.y - 18) * k); g.lineTo(x * k, (y + 18) * k); g.stroke();
      g.fillStyle = sup ? (s < 0 ? '#cfe1ff' : '#ffd6ea') : (s < 0 ? '#c8f5d8' : '#fff0b8'); g.beginPath(); g.moveTo(x * k, (y + 14) * k); g.lineTo((x + 5) * k, (y + 22) * k); g.lineTo(x * k, (y + 32) * k); g.lineTo((x - 5) * k, (y + 22) * k); g.closePath(); g.fill();
    });
  }
  function ritualTick(dt) {
    rope.drop = Math.min(1, rope.drop + dt * (reduced() ? 10 : 1.8));
    if (rope.down) {
      rope.charge = Math.max(rope.charge, rope.pull);
      rope.charge = Math.min(1, rope.charge + dt * 0.08 * (rope.pull > 0.15 ? 1 : 0));
      humSet(rope.charge);
      var p = chimePos(), n = Math.round(2 + rope.charge * 6);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.283, d = Math.max(VW, VH) * (0.45 + Math.random() * 0.3);
        spawn(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d * 0.7, 0, 0, 2.2, 1.2 + Math.random() * 1.8, PID === 'supreme' ? pick(['#fff3c8', '#ffe39a', '#ffd6ea', '#ffffff']) : pick(['#e9ffd8', '#c8f5d8', '#fff0b8', '#ffffff']), 'gather', { tx: p.x, ty: p.y });
      }
      shake = reduced() ? 0 : Math.pow(rope.charge, 2) * 6;
      L.style.setProperty('--wish-charge', rope.charge.toFixed(3));
    } else {
      rope.sv += (-rope.spring) * 140 * dt; rope.sv *= Math.exp(-dt * 6); rope.spring += rope.sv * dt;
      rope.pull += (0 - rope.pull) * (1 - Math.exp(-dt * 10));
      shake = 0;
    }
  }

  // ---------------------------------------------------------------- 流星
  var COLS = {
    forest: { R: { head: '#f3fff8', a: '#a9f0cc', b: '#3fbf86' }, SR: { head: '#fff9e8', a: '#ffd98a', b: '#f0a640' }, SSR: { head: '#fffaf0', a: '#c9b8ff', b: '#6a7dff' } },
    supreme: { R: { head: '#f0faff', a: '#a8dcff', b: '#4a86ff' }, P: { head: '#f8efff', a: '#d6b6ff', b: '#7d55ff' },
      SR: { head: '#fffbe8', a: '#ffe39a', b: '#f0b85a' }, SSR: { head: '#fffaf0', a: '#c9b8ff', b: '#6a7dff' }, X: { head: '#ffffff', a: '#ffe7f4', b: '#c9a4ff' } }
  };
  var OPAL = ['#bfe3ff', '#ffd1e6', '#d9c8ff', '#ffe7a8', '#ffffff'];
  function col(t, pid) { var c = COLS[pid || PID]; return c[t] || c.R; }
  function big(t, pid) { return t === 'X' || t === 'SSR' || (pid === 'supreme' && t === 'SR'); }
  function startMeteor(top) {
    var fake = null, P = POOLS[PID];
    if (!reduced() && top !== 'R') {
      if (PID === 'forest') { if (Math.random() < P.fakeOut) fake = top === 'SSR' ? pick(['R', 'SR']) : 'R'; }
      else if (top === 'X') fake = Math.random() < 0.5 ? pick(['R', 'P']) : 'SR';     // 至臻水晶：一定先装成别的颜色
      else if (Math.random() < P.fakeOut) fake = top === 'SSR' ? pick(['P', 'SR']) : pick(['R', 'P']);
    }
    M = { pid: PID, tier: fake || top, final: top, fake: fake, t: 0, dur: reduced() ? 0.6 : (top === 'X' ? 2.3 : 1.9), x0: VW * 1.08, y0: VH * 0.08, x1: VW * 0.5, y1: VH * 0.52, trail: [], burst: false, done: false };
    phase = 'meteor';
    noise(1.4, 3000, 600, 0.06, 0, 'bandpass');
    tone(880, 1.4, 'sine', 0.03, 0, 440);
  }
  function meteorTick(dt) {
    if (!M) return;
    if (freeze > 0) { freeze -= dt; shake = reduced() ? 0 : 10; return; }
    shake *= Math.exp(-dt * 8); if (shake < 0.3) shake = 0;
    M.t += dt / M.dur * (M.burst ? 1.25 : 1);
    var t = Math.min(1, M.t), e = 1 - Math.pow(1 - t, 2.2);
    var x = M.x0 + (M.x1 - M.x0) * e, y = M.y0 + (M.y1 - M.y0) * e - Math.sin(e * Math.PI) * VH * 0.06;
    M.trail.push({ x: x, y: y }); if (M.trail.length > (M.tier === 'X' ? 46 : 34)) M.trail.shift();
    var c = col(M.tier, M.pid), bg = big(M.tier, M.pid);
    for (var i = 0; i < (M.tier === 'X' ? 6 : bg ? 4 : 2); i++) spawn(x, y, (Math.random() - 0.5) * 60 + 40, (Math.random() - 0.5) * 60 - 20, 0.6 + Math.random() * 0.5, 1 + Math.random() * 2, M.tier === 'X' ? pick(OPAL.concat(['#ffe39a'])) : c.a, Math.random() < 0.3 ? 'star' : 'dot', { size: 3 + Math.random() * 4 });
    if (M.fake && !M.burst && t > 0.55) {
      // 顿帧 + 震屏 + 碎环，炸开升阶（至臻池：蓝 / 紫 → 香槟金彩虹彗星）
      M.burst = true; freeze = M.final === 'X' ? 0.3 : 0.18; shake = 10; M.tier = M.final;
      ringBurst(x, y, col(M.final, M.pid));
      if (M.final === 'X') { rings.push({ x: x, y: y, t: 0, max: 0.9, r0: 10, r1: 260, col: '#ffe39a', w: 4, ticks: 48 }); }
      noise(0.5, 6000, 1200, 0.12, 0.18, 'highpass');
      tone(90, 0.35, 'sine', 0.2, 0, 40);
      [0, 3, 7, 12].forEach(function (s, i) { bell(784 * Math.pow(2, s / 12), 0.07, 0.2 + i * 0.05); });
      L.classList.remove('flash'); void L.offsetWidth; L.classList.add('flash');
    }
    if (t >= 1 && !M.done) { M.done = true; land(x, y); }
  }
  function ringBurst(x, y, c) {
    rings.push({ x: x, y: y, t: 0, max: 0.6, r0: 8, r1: 170, col: '#ffffff', w: 6 });
    for (var i = 0; i < 22; i++) { var a = Math.random() * 6.283, s = 180 + Math.random() * 260; spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.9, 6 + Math.random() * 7, pick([c.a, c.head, '#ffffff']), 'shard', { rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12 }); }
  }
  function drawMeteor() {
    if (!M || M.done) return;
    var g = fg, k = dpr, tr = M.trail, c = col(M.tier, M.pid), bg = big(M.tier, M.pid);
    if (tr.length < 2) return;
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (var i = 1; i < tr.length; i++) {
      var a = i / tr.length;
      g.strokeStyle = M.tier === 'X' ? OPAL[(i + Math.floor(clock * 12)) % OPAL.length] : c.a;
      g.globalAlpha = a * 0.75; g.lineWidth = (2 + a * (M.tier === 'X' ? 22 : bg ? 16 : 10)) * k;
      g.beginPath(); g.moveTo(tr[i - 1].x * k, tr[i - 1].y * k); g.lineTo(tr[i].x * k, tr[i].y * k); g.stroke();
    }
    if (M.tier === 'X' || bg) {       // 香槟金的外缘再描一道细金线
      g.globalAlpha = 0.5; g.strokeStyle = '#ffe39a'; g.lineWidth = 1.5 * k; g.beginPath();
      for (var j = 0; j < tr.length; j++) { var q = tr[j]; if (j) g.lineTo(q.x * k, (q.y - 6) * k); else g.moveTo(q.x * k, (q.y - 6) * k); }
      g.stroke();
    }
    g.globalAlpha = 1;
    var h = tr[tr.length - 1], R = (M.tier === 'X' ? 44 : bg ? 34 : M.tier === 'SR' || M.tier === 'P' ? 26 : 20) * k;
    var gr = g.createRadialGradient(h.x * k, h.y * k, 0, h.x * k, h.y * k, R);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, c.head); gr.addColorStop(0.6, M.tier === 'X' ? OPAL[Math.floor(clock * 6) % 4] : c.a); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(h.x * k, h.y * k, R, 0, 6.283); g.fill();
    g.fillStyle = '#ffffff'; crossStar(g, h.x * k, h.y * k, R * 1.3, 0.8);
    g.globalCompositeOperation = 'source-over';
  }
  function drawRings(dt) {
    var g = fg, k = dpr;
    for (var i = rings.length - 1; i >= 0; i--) {
      var r = rings[i]; r.t += dt;
      if (r.t >= r.max) { rings.splice(i, 1); continue; }
      var e = r.t / r.max, rad = (r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - e, 3))) * k;
      g.globalAlpha = 1 - e; g.strokeStyle = r.col; g.lineWidth = Math.max(0.5, r.w * (1 - e)) * k;
      g.beginPath(); g.arc(r.x * k, r.y * k, rad, 0, 6.283); g.stroke();
      if (r.ticks) {
        for (var j = 0; j < r.ticks; j++) {
          var a = j / r.ticks * 6.283 + clock * 0.6 * (i % 2 ? -1 : 1), l = (j % 3 ? 6 : 12) * k;
          g.beginPath(); g.moveTo(r.x * k + Math.cos(a) * rad, r.y * k + Math.sin(a) * rad); g.lineTo(r.x * k + Math.cos(a) * (rad - l), r.y * k + Math.sin(a) * (rad - l)); g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
  }
  function land(x, y) {
    var c = col(M.final, M.pid), X = M.final === 'X';
    phase = 'ripple';
    (X ? [0, 0.1, 0.2, 0.3, 0.42] : [0, 0.12, 0.24]).forEach(function (d, i) { setTimeout(function () { rings.push({ x: x, y: y, t: 0, max: X ? 1.4 : 1.1, r0: 20, r1: 140 + i * 70, col: i === 1 ? c.a : (M && M.pid === 'forest' ? '#d8f5c0' : '#f6dc9c'), w: 3, ticks: 36 }); }, d * 1000); });
    for (var i = 0; i < (X ? 60 : 36); i++) { var a = Math.random() * 6.283, s = 60 + Math.random() * 220; spawn(x, y, Math.cos(a) * s, Math.sin(a) * s, 1 + Math.random() * 0.6, 3 + Math.random() * 4, pick(X ? OPAL : [c.a, c.head]), 'star', { g: 40 }); }
    L.classList.remove('flash'); void L.offsetWidth; L.classList.add('flash');
    bell(523.25, 0.1); bell(784, 0.07, 0.08);
    setTimeout(function () { showCards(x, y); }, reduced() ? 50 : 520);
  }

  // ================================================================ 至臻水晶降临（全屏：神光、旋转的星冕水晶、星盘、裂开、白闪）
  var DS = null;
  function descent(r, back) {
    var aw = r.awaken || {};
    DS = { t: 0, r: r, back: back, crackAt: reduced() ? 0.5 : 2.7, flashAt: reduced() ? 0.6 : 3.05, end: reduced() ? 1.1 : 3.8, cracks: null, flashed: false };
    phase = 'descent'; L.dataset.phase = 'descent';
    L.classList.add('descent');
    var box = $('.wish-descent', L);
    $('em', box).textContent = '至臻 · ' + pct(POOLS.supreme.rates.X);
    $('b', box).textContent = '至臻星冕水晶';
    $('small', box).textContent = aw.tier ? '星月守夜人 · ' + aw.name + ' 苏醒了' : '三阶都已唤醒 · 水晶收进宝库，留给以后的新典藏';
    box.hidden = false; box.classList.remove('in');
    // 声音：低沉的上行和声 + 远处的钟
    tone(55, 3.2, 'sine', 0.14, 0, 110); tone(82.4, 3.2, 'triangle', 0.05, 0.2, 165);
    noise(2.6, 200, 3200, 0.05, 0.1, 'bandpass');
    [0, 7, 12].forEach(function (s, i) { bell(261.6 * Math.pow(2, s / 12), 0.06, 0.4 + i * 0.5); });
    // 裂纹提前算好
    var cr = [];
    for (var i = 0; i < 7; i++) {
      var a = -Math.PI / 2 + (i - 3) * 0.42 + (Math.random() - 0.5) * 0.2, pts = [[0, 0]], x = 0, y = 0;
      for (var j = 0; j < 5; j++) { x += Math.cos(a + (Math.random() - 0.5) * 0.9) * 9; y += Math.sin(a + (Math.random() - 0.5) * 0.9) * 14 * (i % 2 ? 1 : -1); pts.push([x, y]); }
      cr.push(pts);
    }
    DS.cracks = cr;
  }
  function descentTick(dt) {
    if (!DS) return;
    DS.t += dt;
    var t = DS.t, g = fg, k = dpr, w = fx.width, h = fx.height, cx = VW / 2, cy = VH * 0.42;
    var inA = Math.min(1, t / 0.5), outA = t > DS.end - 0.4 ? Math.max(0, (DS.end - t) / 0.4) : 1;
    // 1 压暗
    g.fillStyle = 'rgba(5,6,24,' + (0.8 * inA * (DS.flashed ? outA : 1)).toFixed(3) + ')'; g.fillRect(0, 0, w, h);
    // 2 神光：从天顶斜斜打下的 12 道光柱，慢慢转
    g.globalCompositeOperation = 'lighter';
    var ox = cx * k, oy = -VH * 0.15 * k, rays = 12, spin = t * 0.12;
    for (var i = 0; i < rays; i++) {
      var a = Math.PI / 2 + (i / rays - 0.5) * 1.3 + Math.sin(spin + i) * 0.05, len = VH * 1.25 * k, wd = (0.025 + (i % 3) * 0.012);
      var ra = (0.08 + 0.06 * Math.sin(t * 1.3 + i * 1.7)) * inA * outA;
      var gr = g.createLinearGradient(ox, oy, ox + Math.cos(a) * len, oy + Math.sin(a) * len);
      gr.addColorStop(0, 'rgba(255,236,190,' + ra.toFixed(3) + ')'); gr.addColorStop(0.7, 'rgba(255,210,235,' + (ra * 0.5).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,210,235,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(ox, oy);
      g.lineTo(ox + Math.cos(a - wd) * len, oy + Math.sin(a - wd) * len); g.lineTo(ox + Math.cos(a + wd) * len, oy + Math.sin(a + wd) * len); g.closePath(); g.fill();
    }
    // 3 水晶位置：从天顶缓缓落下，到位后轻轻浮动
    var fall = clamp((t - 0.25) / 1.6, 0, 1), fe = 1 - Math.pow(1 - fall, 3);
    var y = -VH * 0.2 + (cy + VH * 0.2) * fe + (fall >= 1 ? Math.sin(t * 2.2) * 5 : 0);
    // 4 星盘：三圈带刻度的金环，越转越快，水晶到位时张开
    var open = clamp((t - 1.2) / 0.9, 0, 1), oe = 1 - Math.pow(1 - open, 3), base = Math.min(VW, VH);
    if (open > 0) {
      [0.34, 0.25, 0.17].forEach(function (rr, ri) {
        var R = base * rr * (0.6 + 0.4 * oe) * k, rot = (ri % 2 ? -1 : 1) * (t * (0.4 + ri * 0.25) + Math.pow(Math.max(0, t - 2), 2) * 0.8);
        g.globalAlpha = oe * outA * (0.7 - ri * 0.12);
        g.strokeStyle = ri === 1 ? '#ffd1e6' : '#ffe39a'; g.lineWidth = (ri === 0 ? 2 : 1.4) * k;
        g.beginPath(); g.arc(cx * k, y * k, R, 0, 6.283); g.stroke();
        var n = ri === 0 ? 72 : ri === 1 ? 12 : 24;
        for (var j = 0; j < n; j++) {
          var aa = rot + j / n * 6.283, l = (ri === 1 ? 14 : j % 6 ? 5 : 11) * k;
          g.beginPath(); g.moveTo(cx * k + Math.cos(aa) * R, y * k + Math.sin(aa) * R); g.lineTo(cx * k + Math.cos(aa) * (R - l), y * k + Math.sin(aa) * (R - l)); g.stroke();
          if (ri === 1) { g.fillStyle = '#fff6dc'; crossStar(g, cx * k + Math.cos(aa) * (R + 10 * k), y * k + Math.sin(aa) * (R + 10 * k), 5 * k, oe * outA); g.globalAlpha = oe * outA * 0.58; }
        }
      });
      g.globalAlpha = 1;
    }
    // 5 水晶本体（双尖六棱柱，按角度算每个面朝向，背面先画、半透明）
    if (!DS.flashed) drawCrystal(g, cx * k, y * k, base * 0.13 * k, t * 1.4 + Math.pow(Math.max(0, t - 1.8), 2) * 1.5, inA);
    // 6 裂纹
    if (t > DS.crackAt && !DS.flashed) {
      var ck = clamp((t - DS.crackAt) / (DS.flashAt - DS.crackAt), 0, 1), S0 = base * 0.13 * k / 22;
      g.strokeStyle = '#ffffff'; g.lineWidth = 2 * k; g.globalAlpha = 0.95; g.lineJoin = 'round';
      DS.cracks.forEach(function (pts) {
        var m = Math.max(1, Math.round(pts.length * ck));
        g.beginPath(); for (var q = 0; q < m; q++) { var px = cx * k + pts[q][0] * S0, py = y * k + pts[q][1] * S0; if (q) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke();
      });
      g.globalAlpha = 1;
      if (!DS.crackSnd) { DS.crackSnd = 1; noise(0.3, 7000, 2000, 0.1, 0, 'highpass'); tone(1760, 0.2, 'triangle', 0.05); }
      shake = reduced() ? 0 : 4 * ck;
    }
    g.globalCompositeOperation = 'source-over';
    // 7 白闪 + 碎裂
    if (t > DS.flashAt && !DS.flashed) {
      DS.flashed = true; shake = 0;
      L.classList.remove('flash'); void L.offsetWidth; L.classList.add('flash', 'flash-big');
      setTimeout(function () { L.classList.remove('flash-big'); }, 900);
      for (var s = 0; s < 70; s++) { var a2 = Math.random() * 6.283, sp = 160 + Math.random() * 420; spawn(cx, y, Math.cos(a2) * sp, Math.sin(a2) * sp, 1 + Math.random() * 0.6, 5 + Math.random() * 9, pick(OPAL.concat(['#ffe39a', '#ffd27a'])), Math.random() < 0.6 ? 'shard' : 'star', { rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, g: 60 }); }
      rings.push({ x: cx, y: y, t: 0, max: 1.2, r0: 20, r1: base * 0.7, col: '#ffffff', w: 8 });
      tone(65, 0.8, 'sine', 0.25, 0, 32); noise(0.9, 5000, 300, 0.16, 0, 'lowpass');
      [0, 4, 7, 11, 14, 19].forEach(function (s2, i) { bell(392 * Math.pow(2, s2 / 12), 0.08, 0.15 + i * 0.08); });
      $('.wish-descent', L).classList.add('in');
    }
    if (DS.flashed) {     // 水晶碎开后，金粉向下飘
      if (Math.random() < 0.7) spawn(VW * (0.2 + Math.random() * 0.6), VH * 0.2 * Math.random(), (Math.random() - 0.5) * 20, 30 + Math.random() * 50, 2.4, 1.2 + Math.random() * 2, pick(['#ffe39a', '#fff6dc', '#ffd1e6', '#bfe3ff']), 'star', { size: 3 });
    }
    if (t >= DS.end + (DS.r.awaken && DS.r.awaken.tier ? 0.6 : 1.6)) finishDescent();
  }
  function drawCrystal(g, x, y, R, ang, a) {
    var HT = R * 1.75, ringT = -R * 0.55, ringB = R * 0.5, faces = [];
    function v(i, yy) { var th = ang + i * Math.PI / 3; return { x: x + Math.cos(th) * R * 0.78, y: y + yy + Math.sin(th) * R * 0.18, z: Math.sin(th) }; }
    for (var i = 0; i < 6; i++) {
      var a0 = v(i, ringT), a1 = v(i + 1, ringT), b0 = v(i, ringB), b1 = v(i + 1, ringB), mid = ang + (i + 0.5) * Math.PI / 3, z = Math.sin(mid), lit = 0.5 + 0.5 * Math.cos(mid + 0.8);
      faces.push({ z: z, lit: lit, hue: i, pts: [[x, y - HT], [a0.x, a0.y], [a1.x, a1.y]] });
      faces.push({ z: z, lit: lit * 0.9, hue: i + 2, pts: [[a0.x, a0.y], [a1.x, a1.y], [b1.x, b1.y], [b0.x, b0.y]] });
      faces.push({ z: z, lit: lit * 0.75, hue: i + 4, pts: [[b0.x, b0.y], [b1.x, b1.y], [x, y + HT * 0.85]] });
    }
    faces.sort(function (p, q) { return p.z - q.z; });
    // 内光
    var gl = g.createRadialGradient(x, y, 0, x, y, R * 2.6);
    gl.addColorStop(0, 'rgba(255,246,214,' + (0.55 * a) + ')'); gl.addColorStop(0.5, 'rgba(255,200,235,' + (0.18 * a) + ')'); gl.addColorStop(1, 'rgba(200,210,255,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(x, y, R * 2.6, 0, 6.283); g.fill();
    g.globalCompositeOperation = 'source-over';
    var PAL = ['#fff4fb', '#ffd6ea', '#cfe8ff', '#e2d4ff', '#fff0c4', '#ffe0f0'];
    faces.forEach(function (f) {
      var front = f.z > 0;
      g.globalAlpha = (front ? 0.9 : 0.35) * a;
      var c0 = PAL[(f.hue + Math.floor(ang * 0.5)) % PAL.length];
      var gr = g.createLinearGradient(f.pts[0][0], f.pts[0][1], f.pts[f.pts.length - 1][0], f.pts[f.pts.length - 1][1]);
      gr.addColorStop(0, c0); gr.addColorStop(1, PAL[(f.hue + 3) % PAL.length]);
      g.fillStyle = gr; g.beginPath(); f.pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill();
      if (front) { g.fillStyle = 'rgba(255,255,255,' + (f.lit * 0.45).toFixed(3) + ')'; g.fill(); }
      g.strokeStyle = front ? 'rgba(255,255,255,.9)' : 'rgba(255,240,210,.35)'; g.lineWidth = (front ? 1.6 : 1) * dpr; g.stroke();
    });
    g.globalAlpha = a;
    // 顶上的小星冕
    g.fillStyle = '#ffd76a'; g.strokeStyle = '#7a5420'; g.lineWidth = 1.4 * dpr;
    var cy0 = y - HT - R * 0.12;
    g.beginPath(); g.moveTo(x - R * 0.34, cy0); g.lineTo(x - R * 0.26, cy0 - R * 0.3); g.lineTo(x - R * 0.1, cy0 - R * 0.12); g.lineTo(x, cy0 - R * 0.4); g.lineTo(x + R * 0.1, cy0 - R * 0.12); g.lineTo(x + R * 0.26, cy0 - R * 0.3); g.lineTo(x + R * 0.34, cy0); g.closePath(); g.fill(); g.stroke();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = '#ffffff'; crossStar(g, x - R * 0.25, y - R * 0.6, R * 0.32 * (0.6 + 0.4 * Math.abs(Math.sin(clock * 3))), a);
    crossStar(g, x, cy0 - R * 0.55, R * 0.42, a * (0.5 + 0.5 * Math.abs(Math.sin(clock * 2))));
    g.globalAlpha = 1;
  }
  function finishDescent() {
    if (!DS) return;
    var r = DS.r, back = DS.back;
    DS = null;
    L.classList.remove('descent');
    $('.wish-descent', L).hidden = true;
    if (r.awaken && r.awaken.tier) { cutin(r, back); return; }
    toast('至臻星冕水晶收进宝库啦');
    returnTo(back);
  }
  function skipDescent() {
    if (!DS) return;
    if (DS.t < 0.8) return;
    if (!DS.flashed) { DS.t = Math.max(DS.t, DS.flashAt - 0.05); return; }
    finishDescent();
  }
  function returnTo(back) {
    if (back === 'cards') {
      phase = 'cards'; L.dataset.phase = 'cards';
      if (cur && cur.flipped >= cur.results.length) setTimeout(done, 300);
      else if (autoFlip) setTimeout(stepFlip, 260);
    } else { setPhase('altar'); renderAltar(); }
  }

  // ================================================================ 界面
  var ui = null, cur = null;
  var ICO = {
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z" class="f"/><path d="M5 19 14 10"/></svg>',
    crown: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17 3 7l5 4 4-6 4 6 5-4-1 10z" class="f"/><path d="M4 20h16"/></svg>'
  };
  function itemArt(info, size) {
    if (!info) return '';
    var a = E.art(info.id, size || 64); if (a) return a;
    if (info.kind === 'decor' && window.NaiwaNestDecor) return '<img alt="" src="' + NaiwaNestDecor.thumb(info.key) + '">';
    if (info.kind === 'bubble') return '<span class="wc-bub" data-bubble-skin="' + info.key + '">嗨～<i></i></span>';
    if (info.kind === 'stone') { var ch = find(CFG.chroma, info.chroma); return '<span class="wc-gem" style="--c:' + (ch ? ch.color : '#fff') + ';--r:' + (ch ? ch.ring : '#e8c77a') + '"></span>'; }
    if (info.kind === 'couture') return '<span class="wc-cout">' + (window.NaiwaNest && NaiwaNest.coutureArt ? NaiwaNest.coutureArt(info.key) : '') + '</span>';
    return '<img alt="" src="./assets/wardrobe/gallery/' + info.key + '-front.webp">';
  }
  function rlabel(t) { return t === 'X' ? '至臻' : t; }
  function build() {
    if (L) return;
    L = document.createElement('div');
    L.className = 'wish-layer'; L.hidden = true;
    L.innerHTML =
      '<canvas class="wish-sky"></canvas>' +
      '<div class="wish-cutin" aria-hidden="true"><i class="wish-spot"></i><i class="wish-vig"></i></div>' +
      '<div class="wish-ui">' +
        '<header class="wish-top"><button type="button" class="wish-x" aria-label="关闭流星祈福">' + ICO.x + '</button><b>流星祈福</b>' +
          '<div class="wish-wallet"></div></header>' +
        '<nav class="wish-pools" role="tablist" aria-label="奖池">' +
          '<button type="button" role="tab" data-pool="forest"><i>' + ICO.leaf + '</i><span><b>森灵奇遇</b><small>常驻 · 银星铃</small></span></button>' +
          '<button type="button" role="tab" data-pool="supreme"><i>' + ICO.crown + '</i><span><b>星月典藏' + (isWeb() ? '<em class="nw-wish-pool-tag">233专属</em>' : '') + '</b><small>' + (isWeb() ? '233 平台开放' : '至臻 · 金星铃') + '</small></span></button>' +
        '</nav>' +
        '<section class="wish-altar">' +
          '<div class="wish-moon"><svg viewBox="0 0 220 220" aria-hidden="true"><defs><linearGradient id="wMoonG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6d8"/><stop offset=".55" stop-color="#efcd7e"/><stop offset="1" stop-color="#c39443"/></linearGradient>' +
            '<linearGradient id="wLeafG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9ffd8"/><stop offset=".6" stop-color="#8fd8a0"/><stop offset="1" stop-color="#3fa27a"/></linearGradient></defs>' +
            '<circle class="wm-track" cx="110" cy="110" r="96"/><circle class="wm-fill" cx="110" cy="110" r="96"/><g class="wm-dots"></g></svg>' +
            '<div class="wish-feature"><span class="wf-art"></span><em></em><b></b></div>' +
            '<div class="wish-carousel" hidden></div></div>' +
          '<p class="wish-pity"></p>' +
          '<div class="wish-ms" hidden></div>' +
          '<div class="wish-tiers" hidden></div>' +
          '<div class="wish-rates-line"></div>' +
        '</section>' +
        '<div class="wish-ritual-tip" hidden><b>按住星铃，往下拉</b><small>星光蓄满后松手</small></div>' +
        '<button type="button" class="wish-skip" hidden>跳过 »</button>' +
        '<section class="wish-cards" hidden><div class="wish-deck"></div></section>' +
        '<footer class="wish-foot">' +
          '<div class="wish-btns"><button type="button" class="wish-go" data-n="1"><b>祈福一次</b><small></small></button><button type="button" class="wish-go wish-go10" data-n="10"><b>祈福十次</b><small></small><i class="wish-free" hidden>首次免费</i></button></div>' +
          '<div class="nw-wish-web-lock" hidden><div><b>星月典藏至臻奖池仅在 233 平台开放</b><small>请直接在 233 平台搜「233奶蛙小窝」体验星月典藏至臻奖池</small></div><button type="button" data-act="web-233-supreme">在 233 平台搜「233奶蛙小窝」 · 下载入口 ↗</button></div>' +
          '<nav class="wish-links"></nav>' +
        '</footer>' +
        '<footer class="wish-result" hidden><p></p><div><button type="button" class="wish-again" data-n="1">再祈福一次</button><button type="button" class="wish-again wish-again10" data-n="10">再祈福十次</button></div><div><button type="button" class="wish-go-nest">去衣帽间看看</button><button type="button" class="wish-done">完成</button></div></footer>' +
        '<button type="button" class="wish-flipall" hidden>全部翻开</button>' +
        '<div class="wish-ssr" hidden><div class="ws-title"><em></em><b></b><small></small></div><div class="ws-say"><span></span><i></i></div><p class="ws-tap">点一下继续</p></div>' +
        '<div class="wish-panel" hidden><section role="dialog" aria-modal="true"><header><b></b><button type="button" class="wish-px" aria-label="关闭">' + ICO.x + '</button></header><div class="wp-body"></div></section></div>' +
      '</div>' +
      '<canvas class="wish-fx"></canvas>' +
      // 降临标题要压在特效画布（压暗、神光）上面，所以放在 .wish-ui 外面
      '<div class="wish-descent" hidden><em></em><b></b><small></small><p class="ws-tap">点一下继续</p></div>';
    document.body.appendChild(L);
    sky = $('.wish-sky', L); fx = $('.wish-fx', L); sg = sky.getContext('2d'); fg = fx.getContext('2d');
    ui = $('.wish-ui', L);
    L.addEventListener('click', onClick);
    L.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('resize', function () { if (!L.hidden) resize(); });
    document.addEventListener('keydown', function (e) {
      if (L.hidden) return;
      if (e.key === 'Escape') { var p = $('.wish-panel', L); if (!p.hidden) p.hidden = true; else if (phase === 'altar') close(); }
      if ((e.key === ' ' || e.key === 'Enter') && phase === 'ritual') { e.preventDefault(); rope.charge = 1; rope.pull = 1; release(); }
    });
    E.on(function (why) { if (L && !L.hidden && phase === 'altar' && (why === 'change' || why === 'buy')) renderAltar(); });
  }
  // 森灵池祈福台中间轮播的 SR 外观
  var SHOW = ['o:forest_ranger', 'o:midnight_maid', 'o:rose_garden', 'o:star_dress', 'o:snow_velvet', 'o:porcelain_tea', 'o:steam_detective'], showI = 0, showT = 0;
  // 0.10.188 至臻池中间：星月守夜人三阶立绘轮播（游戏里原角色 + 原礼装渲染出来的透明底图，assets/wish/couture/*.webp）
  var CAR = [{ c: 'prince', n: 1, aura: '108, 128, 255' }, { c: 'opera', n: 2, aura: '255, 96, 120' }, { c: 'opal', n: 3, aura: '214, 236, 255' }], carI = 0, carT = 0;
  function renderCarousel() {
    var box = $('.wish-carousel', L); if (!box) return;
    box.hidden = PID !== 'supreme'; if (box.hidden) return;
    if (!box.dataset.built) {
      box.dataset.built = '1';
      box.innerHTML = '<i class="wc-aura"></i>' + CAR.map(function (k, i) { return '<button type="button" class="wc-fig wc-' + k.c + '" data-car="' + i + '"><img alt="" draggable="false" src="./assets/wish/couture/' + k.c + '.webp"></button>'; }).join('') +
        '<div class="wc-label"><em></em><b></b><span class="wc-dots">' + CAR.map(function () { return '<i></i>'; }).join('') + '</span></div>';
    }
    var t = C.tiers[carI], on = E.tier(t.n);
    box.style.setProperty('--aura', CAR[carI].aura);
    $$('.wc-fig', box).forEach(function (f, i) {
      var d = (i - carI + 3) % 3, pos = d === 0 ? 'c' : d === 1 ? 'r' : 'l';
      f.dataset.pos = pos; f.classList.toggle('own', E.tier(i + 1));
      f.setAttribute('aria-label', (pos === 'c' ? '查看三阶说明：' : '看看') + C.tiers[i].name);
    });
    $$('.wc-dots i', box).forEach(function (d, i) { d.classList.toggle('on', i === carI); });
    $('.wc-label em', box).textContent = ['一', '二', '三'][t.n - 1] + '阶 · ' + (on ? '已唤醒' : t.n === 1 ? '至臻水晶唤醒' : t.n === 2 ? '觉醒石唤醒' : '第二颗水晶唤醒');
    $('.wc-label b', box).textContent = t.name;
    $('.wc-label', box).classList.toggle('own', on);
  }
  function carGo(i) { carI = (i + 3) % 3; carT = 0; renderCarousel(); }
  function renderFeature() {
    var art = $('.wf-art', L), em = $('.wish-feature em', L), b = $('.wish-feature b', L);
    renderCarousel();
    if (PID === 'supreme') {
      art.innerHTML = window.NaiwaNest && NaiwaNest.coutureArt ? NaiwaNest.coutureArt('astral') : E.ico('crystal', 120);
      em.textContent = '至臻典藏'; b.textContent = '星月守夜人';
    } else {
      var id = SHOW[showI % SHOW.length], i = S.info(id);
      art.innerHTML = i ? '<img alt="" src="./assets/wardrobe/gallery/' + i.key + '-front.webp">' : '';
      em.textContent = '常驻 SR'; b.textContent = i ? i.name : '森灵奇遇';
    }
  }
  function renderAltar() {
    if (!L) return;
    var w = E.wallet(), e = E.state(), sup = PID === 'supreme', P = POOLS[PID];
    L.dataset.pool = PID;
    $$('.wish-pools button', L).forEach(function (b) { var on = b.dataset.pool === PID; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    var rows = sup ? [['gold', w.gold, '金星铃券'], ['dia', w.dia, '虹彩星钻', 1], ['crown', w.crown, '星冕碎晶']] : [['silver', w.silver, '银星铃券'], ['sand', w.sand, '星砂'], ['shards', w.shards, '星辉碎晶']];
    $('.wish-wallet', L).innerHTML = rows.map(function (r) {
      return '<span title="' + r[2] + '">' + E.ico(r[0], 18) + '<b>' + r[1] + '</b>' + (r[3] && !isWeb() ? '<button type="button" class="wish-plus" data-act="topup" aria-label="充值虹彩星钻">+</button>' : '') + '</span>';
    }).join('');
    renderFeature();
    // 圈：至臻池 = 星冕碎晶进度；森灵池 = 装饰叶环
    var fill = $('.wm-fill', L), CC = 2 * Math.PI * 96, price = POOLS.supreme.crystalPrice;
    fill.style.strokeDasharray = CC.toFixed(1);
    fill.style.strokeDashoffset = sup ? (CC * (1 - Math.min(1, e.crown / price))).toFixed(1) : '0';
    $('.wish-moon', L).classList.toggle('ready', sup && e.crown >= price);
    var dots = $('.wm-dots', L), sv = '', n = sup ? 12 : 18;
    for (var i = 0; i < n; i++) { var a = -Math.PI / 2 + i / n * Math.PI * 2; sv += sup ? '<circle cx="' + (110 + Math.cos(a) * 106).toFixed(1) + '" cy="' + (110 + Math.sin(a) * 106).toFixed(1) + '" r="2.4"' + (i / n < e.crown / price ? ' class="on"' : '') + '/>' : '<ellipse cx="' + (110 + Math.cos(a) * 106).toFixed(1) + '" cy="' + (110 + Math.sin(a) * 106).toFixed(1) + '" rx="5" ry="2.2" transform="rotate(' + (a * 180 / Math.PI + 90).toFixed(0) + ' ' + (110 + Math.cos(a) * 106).toFixed(1) + ' ' + (110 + Math.sin(a) * 106).toFixed(1) + ')"/>'; }
    dots.innerHTML = sv;
    if (sup) {
      if (isWeb()) {
        $('.wish-pity', L).innerHTML = '星月典藏奖池暂不可抽 · 请在 <b>233 平台</b>搜「<b>233奶蛙小窝</b>」' + (e.crown >= price ? ' · <button type="button" class="wish-inline" data-panel="crownshop">已有碎晶可兑换</button>' : '');
      } else {
        $('.wish-pity', L).innerHTML = '星冕碎晶 <b>' + e.crown + '</b>/' + price + (e.crown >= price ? ' · <button type="button" class="wish-inline" data-panel="crownshop">可以换至臻水晶啦</button>' : ' · 每抽必得 1~5 个');
      }
    } else {
      $('.wish-pity', L).innerHTML = '十连必出 <b>SR</b> · 重复转星辉碎晶';
    }
    // 累计礼盒
    var msEl = $('.wish-ms', L); msEl.hidden = !sup;
    if (sup) {
      var ms = E.milestones(), tot = e.pool.supreme.total, prev = 0, fillP = 0;
      ms.forEach(function (m, i) { var seg = 100 / ms.length, lo = i * seg; if (tot >= m.at) fillP = lo + seg; else if (tot > prev) fillP = Math.max(fillP, lo + seg * (tot - prev) / (m.at - prev)); prev = m.at; });
      msEl.innerHTML = '<small>累计 <b>' + tot + '</b> 抽</small><div class="wms-track"><i style="width:' + fillP.toFixed(1) + '%"></i>' + ms.map(function (m, i) {
        var st = m.claimed ? 'done' : m.reached ? 'ready' : '';
        return '<button type="button" class="wms-node ' + st + '" style="left:' + ((i + 1) * 100 / ms.length - 100 / ms.length / 2).toFixed(1) + '%" data-ms="' + m.at + '" aria-label="' + m.at + ' 抽 ' + esc(m.name) + (m.claimed ? '（已领）' : m.reached ? '（可领取）' : '') + '">' + E.chestSvg(Math.min(3, i), 28) + '<em>' + m.at + '</em></button>';
      }).join('') + '</div>';
    }
    // 三阶
    var tEl = $('.wish-tiers', L); tEl.hidden = !sup;
    if (sup) tEl.innerHTML = C.tiers.map(function (t) { var on = E.tier(t.n); return '<button type="button" class="wt-' + t.chroma + (on ? ' on' : '') + '" data-panel="tiers"><i></i><b>' + ['一', '二', '三'][t.n - 1] + '阶</b><small>' + esc(t.name) + '</small></button>'; }).join('');
    // 概率一行
    $('.wish-rates-line', L).innerHTML = sup ? '<span>至臻水晶 ' + pct(P.rates.X) + '</span><span>SSR ' + pct(P.rates.SSR) + '</span><span>SR ' + pct(P.rates.SR) + '</span><span>十连必出 SR+</span>'
      : '<span>SSR ' + pct(P.rates.SSR) + '</span><span>SR ' + pct(P.rates.SR) + '</span><span>R ' + pct(P.rates.R) + '</span><span>十连必出 SR+</span>';
    // 按钮
    var webSupLocked = isWeb() && sup;
    var btnsBox = $('.wish-btns', L), lockBox = $('.nw-wish-web-lock', L);
    if (btnsBox) btnsBox.hidden = webSupLocked;
    if (lockBox) lockBox.hidden = !webSupLocked;
    var p1 = E.payInfo(PID, 1), p10 = E.payInfo(PID, 10);
    $('.wish-go[data-n="1"] small', L).textContent = p1.ok ? p1.label : (sup ? '1 金星铃 / 100 星钻' : '1 银星铃 / 100 星砂');
    $('.wish-go[data-n="10"] small', L).textContent = p10.how === 'free' ? '首次免费 · 必出 SR' : (p10.ok ? p10.label : (sup ? '10 金星铃 / 900 星钻' : '10 银星铃 / 900 星砂')) + ' · 必出 SR+';
    $('.wish-free', L).hidden = p10.how !== 'free';
    $('.wish-go[data-n="1"]', L).classList.toggle('poor', !p1.ok);
    $('.wish-go[data-n="10"]', L).classList.toggle('poor', !p10.ok);
    $('.wish-links', L).innerHTML = '<button type="button" data-panel="rates">概率公示</button>' +
      (sup ? '<button type="button" data-panel="crownshop">星冕兑换坊</button>' : '<button type="button" data-panel="shardshop">星辉兑换坊</button>') +
      '<button type="button" data-panel="log">祈福记录</button>';
  }
  function setPhase(p) {
    phase = p;
    L.dataset.phase = p;
    $('.wish-altar', L).hidden = !(p === 'altar' || p === 'ritual');
    $('.wish-pools', L).hidden = !(p === 'altar');
    $('.wish-foot', L).hidden = p !== 'altar';
    $('.wish-ritual-tip', L).hidden = p !== 'ritual';
    $('.wish-skip', L).hidden = !(p === 'ritual' || p === 'launch' || p === 'meteor' || p === 'ripple');
    $('.wish-cards', L).hidden = p !== 'cards' && p !== 'cutin' && p !== 'descent';
    if (p !== 'cards') { $('.wish-flipall', L).hidden = true; $('.wish-result', L).hidden = true; }
  }
  function switchPool(pid) {
    if (!POOLS[pid] || pid === PID || phase !== 'altar') return;
    PID = pid; showI = 0;
    renderAltar();
    var a = $('.wish-altar', L); a.classList.remove('swap'); void a.offsetWidth; a.classList.add('swap');
    if (pid === 'supreme') { bell(392, 0.05); bell(587, 0.05, 0.08); bell(784, 0.04, 0.16); try { var NC = window.NaiwaCouture; if (NC && NC.prewarm) NC.prewarm('astral', 1); } catch (e) {} }
    else { tone(660, 0.3, 'triangle', 0.04); tone(880, 0.3, 'triangle', 0.03, 0.09); }
  }

  // ---------------------------------------------------------------- 打开 / 关闭
  var opts = {};
  function open(o) {
    build();
    opts = o || {};
    var pid = opts.pool;
    if (!pid && opts.wish) { var hw = E.howToGet(opts.wish); if (hw && /^pool:/.test(hw.act)) pid = hw.act.slice(5); }
    if (!pid) {
      if (isWeb()) pid = 'forest';
      else { var last = S.load().wish.last; pid = last && last.pool && POOLS[last.pool] ? last.pool : 'supreme'; }
    }
    PID = POOLS[pid] ? pid : (isWeb() ? 'forest' : 'supreme');
    mix = PID === 'supreme' ? 1 : 0;
    L.hidden = false;
    html.classList.add('nw-wish-on');
    resize();
    rope.pull = 0; rope.charge = 0; rope.spring = 0; parts.length = 0; rings.length = 0; M = null; DS = null;
    $('.wish-altar', L).classList.remove('away');
    setPhase('altar');
    renderAltar();
    requestAnimationFrame(function () { L.classList.add('show'); });
    lastT = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
    bell(659, 0.05); bell(988, 0.04, 0.1);
    if (opts.panel) panel(opts.panel);
    // 打开祈福台就把典藏礼装的后台准备提到前面，唤醒时特写直接亮相
    try { var NC = window.NaiwaCouture; if (NC && NC.prewarm && PID === 'supreme') NC.prewarm('astral', 1); } catch (e) {}
  }
  function close() {
    if (!L || L.hidden) return;
    if (phase === 'cutin') endCutin(true);
    if (DS) { DS = null; L.classList.remove('descent'); $('.wish-descent', L).hidden = true; }
    humStop();
    L.classList.remove('show');
    html.classList.remove('nw-wish-on');
    if (window.NaiwaMonetize && NaiwaMonetize.flushMarquee) NaiwaMonetize.flushMarquee();
    setTimeout(function () { if (!L.classList.contains('show')) { L.hidden = true; cancelAnimationFrame(raf); raf = 0; phase = 'off'; } }, 320);
    if (window.NaiwaNest) NaiwaNest.refresh();
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000)); lastT = now;
    if (freeze <= 0) clock += dt;
    if (phase !== 'cutin') drawSky(dt);
    if ((phase === 'ritual' || phase === 'launch' || phase === 'meteor' || phase === 'ripple' || phase === 'descent') && window.NaiwaWarm && NaiwaWarm.hold) NaiwaWarm.hold(200);
    fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, fx.width, fx.height);
    if (phase === 'ritual') ritualTick(dt);
    if (phase === 'ritual') drawRope();
    if (phase === 'launch') launchTick(dt);
    if (phase === 'meteor') meteorTick(dt);
    if (phase === 'descent') descentTick(dt);
    if (freeze <= 0) drawParts(dt); else drawParts(0);
    drawMeteor();
    drawRings(freeze > 0 ? 0 : dt);
    if (phase === 'cutin') cutinTick(dt);
    ambient();
    if (phase === 'altar' && PID === 'supreme') { carT += dt; if (carT > 3.4) carGo(carI + 1); }
    if (phase === 'altar' && PID === 'forest') { showT += dt; if (showT > 2.6) { showT = 0; showI++; var f = $('.wish-feature', L); renderFeature(); f.classList.remove('turn'); void f.offsetWidth; f.classList.add('turn'); } }
  }

  // ---------------------------------------------------------------- 祈福流程
  var pending = 0, pendingDia = false, result = null;
  function lackMoney(n, how) {
    if (isWeb()) {
      if (PID === 'supreme') openWebPromo('supreme');
      else toast('银星铃券和星砂都不够啦，玩玩小游戏就能攒星砂～');
      return;
    }
    var w = E.wallet(), P = POOLS[PID], c = n === 10 ? P.cost.ten : P.cost.single, short;
    if (PID === 'supreme') short = Math.max(0, c.dia - w.dia);
    else short = Math.max(0, Math.ceil((c.sand - w.sand) / C.diaPerSand) - w.dia);
    var mz = MZ();
    if (mz && mz.needDia) mz.needDia({ short: short, why: PID === 'supreme' ? '至臻池祈福' : '森灵池祈福', note: PID === 'supreme' ? '金星铃券用完了，也可以用星钻直接祈福（100 星钻一次）' : '银星铃券和星砂都不够，星钻可以按 1:10 补星砂' });
    else toast(PID === 'supreme' ? '金星铃券和星钻都不够啦' : '银星铃券和星砂都不够啦');
  }
  function askDia(plan, yes, why) {
    var text = '星砂差一点，这次用 ' + plan.dia + ' 虹彩星钻补上 ' + (plan.dia * C.diaPerSand) + ' 星砂？（星砂不能换回星钻）';
    var mz = MZ();
    if (mz && mz.confirm) mz.confirm({ title: why || '用星钻补星砂', text: text, ok: '用星钻补', cancel: '先不了' }, function (ok) { if (ok) yes(); });
    else if (window.confirm(text)) yes();
  }
  function begin(n) {
    if (isWeb() && PID === 'supreme') { openWebPromo('supreme'); return; }
    var how = E.payInfo(PID, n);
    if (!how.ok) { lackMoney(n, how); shakeBtn(n); return; }
    if (how.how === 'sand' && how.dia > 0) { askDia(how, function () { startRitual(n, true); }, PID === 'forest' ? '森灵池祈福' : ''); return; }
    startRitual(n, false);
  }
  function startRitual(n, diaOk) {
    pending = n; pendingDia = !!diaOk; result = null;
    $('.wish-altar', L).classList.remove('away');
    setPhase('ritual');
    rope.pull = 0; rope.charge = 0; rope.drop = 0; rope.spring = 0; rope.sv = 0;
    tone(660, 0.5, 'sine', 0.04, 0, 990);
    L.style.setProperty('--wish-charge', '0');
    $('.wish-ritual-tip b', L).textContent = (PID === 'supreme' ? '按住金星铃，往下拉' : '按住银星铃，往下拉') + (n === 10 ? ' · 十连' : '');
  }
  function shakeBtn(n) { var b = $('.wish-go[data-n="' + n + '"]', L); if (b) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); } }
  function commit() {
    if (result) return true;
    var r = E.pull(PID, pending, { diaOk: pendingDia });
    if (!r.ok) {
      toast(r.why === 'money' ? '券和星钻都不够啦' : r.why === 'busy' ? '先结束现在的小游戏再来' : '星星没接住，再试一次（这次没有扣）');
      setPhase('altar'); renderAltar(); return false;
    }
    result = r;
    return true;
  }
  function release() {
    humStop();
    if (rope.charge < 0.3) { rope.down = false; rope.sv = -260; $('.wish-ritual-tip b', L).textContent = '再往下拉一点点～'; tone(330, 0.2, 'triangle', 0.06); return; }
    rope.down = false;
    if (!commit()) return;
    var p = chimePos();
    phase = 'launch'; L.dataset.phase = 'launch';
    $('.wish-ritual-tip', L).hidden = true;
    launch = { x: p.x, y: p.y, t: 0 };
    noise(0.7, 400, 5000, 0.12, 0, 'bandpass');
    bell(1046, 0.08, 0.05);
    $('.wish-altar', L).classList.add('away');
  }
  var launch = null;
  function launchTick(dt) {
    launch.t += dt;
    var e = Math.min(1, launch.t / 0.5), y = launch.y - (launch.y + 40) * e * e;
    for (var i = 0; i < 5; i++) spawn(launch.x + (Math.random() - 0.5) * 8, y, (Math.random() - 0.5) * 30, 80 + Math.random() * 80, 0.7, 1.5 + Math.random() * 2, pick(['#fff3c8', '#ffffff', '#ffd6ea']), 'dot');
    fg.fillStyle = '#ffffff'; crossStar(fg, launch.x * dpr, y * dpr, 18 * dpr, 1);
    if (launch.t > 0.5 + (reduced() ? 0 : 0.35)) startMeteor(best(result.results));
  }
  function best(rs) { var b = 'R'; rs.forEach(function (r) { if (ORDER[r.rarity] > ORDER[b]) b = r.rarity; }); return b; }
  function skip() {
    humStop(); rope.down = false;
    if (!commit()) return;
    M = null; parts.length = 0; rings.length = 0;
    $('.wish-altar', L).classList.add('away');
    showCards(VW / 2, VH * 0.5, true);
  }

  // ---------------------------------------------------------------- 翻卡
  var flipK = 0;
  function badge(r) {
    var s = '';
    if (r.got === 'new') s += '<i class="wc-newb">NEW</i>';
    else if (r.got === 'dup' && r.shards) s += '<i class="wc-dup">+' + r.shards + ' ' + E.ico('shards', 11) + '</i>';
    else if (r.got === 'dup' && r.dupCrown) s += '<i class="wc-dup">+' + r.dupCrown + ' ' + E.ico('crown', 11) + '</i>';
    if (r.crown) s += '<i class="wc-crown">+' + r.crown + ' ' + E.ico('crown', 12) + '</i>';
    return s;
  }
  function showCards(x, y, instant) {
    setPhase('cards');
    renderAltar();
    var rs = result.results, deck = $('.wish-deck', L);
    cur = { results: rs, flipped: 0, pid: PID };
    flipK = 0;
    deck.className = 'wish-deck ' + (rs.length === 1 ? 'one' : 'ten') + ' pool-' + PID;
    deck.innerHTML = rs.map(function (r, i) {
      var info = E.info(r.id) || { id: r.id, name: r.id, rarity: r.rarity };
      return '<button type="button" class="wcard wc-' + r.rarity + '" data-i="' + i + '" aria-label="翻开第 ' + (i + 1) + ' 张">' +
        '<span class="wc-in"><span class="wc-back"><i class="wc-sig"></i></span>' +
        '<span class="wc-face"><span class="wc-foil"></span><em class="wc-r">' + rlabel(r.rarity) + '</em><span class="wc-art">' + itemArt(info, rs.length === 1 ? 120 : 56) + badge(r) + '</span><b>' + esc(info.name) + '</b></span></span></button>';
    }).join('');
    $$('.wcard', deck).forEach(function (c, i) {
      var cr = c.getBoundingClientRect(), dx = x - (cr.left + cr.width / 2), dy = y - (cr.top + cr.height / 2);
      if (!instant && !reduced()) {
        c.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.2) rotate(' + ((Math.random() - 0.5) * 40) + 'deg)', opacity: 0 }, { transform: 'none', opacity: 1 }],
          { duration: 520, delay: i * 55, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' });
      }
    });
    $('.wish-flipall', L).hidden = false;
  }
  function flip(c) {
    if (!c || c.classList.contains('open') || phase !== 'cards') return;
    var i = +c.dataset.i, r = cur.results[i];
    c.classList.add('open');
    cur.flipped++;
    flipSound(flipK++, r.rarity);
    var b = c.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, cc = col(r.rarity, cur.pid);
    for (var k = 0; k < (r.rarity === 'X' ? 46 : r.rarity === 'SSR' ? 36 : r.rarity === 'SR' ? 26 : 14); k++) {
      var a = Math.random() * 6.283, s = 80 + Math.random() * (r.rarity === 'X' ? 320 : 180);
      spawn(cx, cy, Math.cos(a) * s, Math.sin(a) * s, 0.7 + Math.random() * 0.5, 3 + Math.random() * 4, r.rarity === 'X' ? pick(OPAL.concat(['#ffe39a'])) : pick([cc.a, cc.head, '#ffffff']), Math.random() < 0.5 ? 'star' : 'dot', { g: 120 });
    }
    if (r.rarity === 'X') setTimeout(function () { descent(r, 'cards'); }, reduced() ? 150 : 520);
    else if (cur.flipped >= cur.results.length) setTimeout(done, 450);
  }
  var autoFlip = false;
  function flipAll() { autoFlip = true; stepFlip(); }
  function stepFlip() {
    if (!autoFlip || phase !== 'cards') return;
    var c = $('.wcard:not(.open)', L);
    if (!c) { autoFlip = false; return; }
    flip(c);
    if (cur.results[+c.dataset.i].rarity === 'X') return;
    setTimeout(stepFlip, reduced() ? 40 : 110);
  }
  function done() {
    if (!cur || cur.flipped < cur.results.length || phase !== 'cards') return;
    $('.wish-flipall', L).hidden = true;
    var rs = cur.results, nNew = rs.filter(function (r) { return r.got === 'new'; }).length, sh = rs.reduce(function (s, r) { return s + (r.shards || 0); }, 0),
      cr = rs.reduce(function (s, r) { return s + (r.crown || 0) + (r.dupCrown || 0); }, 0), top = best(rs);
    var parts2 = [];
    if (nNew) parts2.push('收获 <b>' + nNew + '</b> 件新宝贝');
    if (cur.pid === 'supreme') parts2.push('星冕碎晶 <b>+' + cr + '</b>');
    else if (sh) parts2.push('重复转成 <b>+' + sh + '</b> 星辉碎晶');
    if (!parts2.length) parts2.push('宝箱和零食都收好啦');
    if (top === 'X') parts2.push('<em>至臻水晶到手！</em>');
    else if (top === 'SSR') parts2.push('<em>星河典藏到手！</em>');
    var hasChest = rs.some(function (r) { return /^g:/.test(r.id); });
    $('.wish-result p', L).innerHTML = parts2.join(' · ') + (hasChest ? '<br><small>神装宝箱在探险营地的铁匠铺打开</small>' : '');
    $('.wish-result', L).hidden = false;
    var p1 = E.payInfo(PID, 1), p10 = E.payInfo(PID, 10);
    $('.wish-again[data-n="1"]', L).classList.toggle('poor', !p1.ok);
    $('.wish-again[data-n="10"]', L).classList.toggle('poor', !p10.ok);
    if (window.NaiwaNest) NaiwaNest.refresh();
  }

  // ---------------------------------------------------------------- 星月守夜人唤醒（真 3D 奶蛙）
  var CI = null;
  var CUT_LINES = { prince: '今夜的星轨，为你点亮。', opera: '帷幕拉开，主角登场！', opal: '月光落在贝母上，好温柔。' };
  var PERK_LINE = {
    1: '整套星月礼装和星穹典藏气泡收进衣帽间啦',
    2: '歌剧红配色 · 红丝绒鎏金气泡 · 公会聊天高亮徽章',
    3: '欧泊白金 · 全息气泡 · 鎏金弯月超武 · 公会营地王座'
  };
  function cutin(r, back) {
    var aw = r.awaken || { tier: 1, chroma: 'prince', name: C.tiers[0].name };
    var NN = window.NaiwaNest, NC = window.NaiwaCouture, chroma = aw.chroma || 'prince', chInfo = find(CFG.chroma, chroma);
    phase = 'cutin'; L.dataset.phase = 'cutin';
    CI = { t: 0, r: r, ready: false, minT: reduced() ? 0.4 : 1.4, back: back || 'cards' };
    L.classList.add('cutin');
    if (NN) {
      var look = Object.assign({}, NN.look()); look.couture = 'astral'; look.chroma = chroma;
      NN.preview(look); NN.cutin(true);
    }
    var box = $('.wish-ssr', L);
    box.dataset.tier = aw.tier;
    $('.ws-title em', box).textContent = '至臻典藏 · 第 ' + ['一', '二', '三'][aw.tier - 1] + ' 阶唤醒';
    $('.ws-title b', box).textContent = aw.name;
    $('.ws-title small', box).textContent = PERK_LINE[aw.tier] || '';
    var sayEl = $('.ws-say', box);
    sayEl.setAttribute('data-bubble-skin', chInfo ? chInfo.bubble : 'astral-sapphire');
    $('span', sayEl).textContent = CUT_LINES[chroma] || '星月为我加冕啦！';
    box.hidden = false; box.classList.remove('in');
    var t0 = performance.now(), lit = false;
    function light() {
      if (lit || !CI || CI.r !== r) return;
      lit = true; CI.ready = true; box.classList.add('in');
      [0, 4, 7, 11, 14].forEach(function (k, i) { bell(392 * Math.pow(2, k / 12), 0.07, i * 0.09); });
    }
    if (!NN || !NC || !NC.ready || NC.ready('astral')) light();
    else {
      if (NC.prewarm) NC.prewarm('astral', 2);
      if (NC.onReady) NC.onReady('astral', light);
      (function wait() { if (lit) return; if (performance.now() - t0 > 4000) { light(); return; } setTimeout(wait, 120); })();
    }
  }
  function cutinTick(dt) {
    if (!CI) return;
    CI.t += dt;
    if (CI.ready && Math.random() < 0.6) spawn(VW * (0.3 + Math.random() * 0.4), -10, (Math.random() - 0.5) * 20, 40 + Math.random() * 60, 3, 1.2 + Math.random() * 2, pick(['#ffe39a', '#fff6dc', '#ffd1e6', '#bfe3ff']), Math.random() < 0.3 ? 'star' : 'dot', { size: 3 });
    var say = $('.wish-ssr .ws-say', L), NN = window.NaiwaNest;
    if (say && NN && NN.head) {
      var p = NN.head(6.1);
      if (p) {
        var x = clamp(p.x - say.offsetWidth / 2, 14, VW - say.offsetWidth - 14);
        var tb = $('.ws-title', L).getBoundingClientRect().bottom;
        say.style.left = x + 'px'; say.style.top = Math.max(tb + 10, p.y - say.offsetHeight - 10) + 'px';
        say.style.setProperty('--nw-tail', clamp(p.x - x, 22, say.offsetWidth - 22) + 'px');
      }
    }
  }
  function endCutin(force) {
    if (!CI) return;
    if (!force && (CI.t < CI.minT || !CI.ready)) return;
    var back = CI.back;
    CI = null;
    L.classList.remove('cutin');
    $('.wish-ssr', L).hidden = true;
    var NN = window.NaiwaNest; if (NN) { NN.cutin(false); NN.preview(null); }
    if (window.NaiwaMonetize && NaiwaMonetize.flushMarquee) NaiwaMonetize.flushMarquee();   // 演完再放全服跑马灯
    if (force) return;
    returnTo(back);
  }

  // ---------------------------------------------------------------- 面板：概率、兑换坊、记录、三阶
  function rateBlock(pid) {
    var P = POOLS[pid], order = pid === 'supreme' ? ['X', 'SSR', 'SR', 'R'] : ['SSR', 'SR', 'R'];
    return order.map(function (t) {
      var list = P.items[t], each = P.rates[t] / list.length;
      return '<h4><i class="wr-' + t + '">' + rlabel(t) + '</i> 总概率 ' + pct(P.rates[t]) + ' · ' + list.length + ' 种' + (t === 'SSR' && P.ssrFresh ? '，优先给还没拥有的' : '，每种 ' + pct(each)) + '</h4><ul>' +
        list.map(function (id) { var i = E.info(id); return '<li>' + esc(i ? i.name : id) + (/^[obdc]:|^e:stardust/.test(id) && S.owned(id) ? '<em>已拥有</em>' : '') + '</li>'; }).join('') + '</ul>';
    }).join('');
  }
  function panel(kind) {
    var p = $('.wish-panel', L), body = $('.wp-body', p), title = $('header b', p), w = S.load().wish, e = E.state(), wal = E.wallet();
    p.hidden = false; p.dataset.kind = kind;
    if (kind === 'rates') {
      title.textContent = '概率公示';
      var F = POOLS.forest, X = POOLS.supreme, cd = X.crownDrop, mean = cd.reduce(function (s, r) { return s + r[0] * r[1]; }, 0);
      var msCrown = X.milestones.reduce(function (s, m) { return s + m.crown; }, 0), worst = 0;
      for (var nn = 1; nn < 1000; nn++) { var got = nn + X.milestones.filter(function (m) { return m.at <= nn; }).reduce(function (s, m) { return s + m.crown; }, 0); if (got >= X.crystalPrice) { worst = nn; break; } }
      var sup = '<section class="wp-pool wp-supreme"><h3>' + E.ico('gold', 20) + ' 星月典藏 · 至臻池</h3><ul class="wp-rules">' +
        '<li>单抽 1 金星铃券或 ' + X.cost.single.dia + ' 虹彩星钻；十连 10 券或 ' + X.cost.ten.dia + ' 星钻（九折）。十连至少一件 SR 或以上。</li>' +
        '<li>每一抽都额外得到 1~5 个星冕碎晶：' + cd.map(function (r) { return r[0] + ' 个 ' + pct(r[1]); }).join('、') + '（平均 ' + mean.toFixed(2) + ' 个）。</li>' +
        '<li>' + X.crystalPrice + ' 个星冕碎晶可在星冕兑换坊换一颗至臻星冕水晶。没有低抽数保底；每抽至少 1 个碎晶，加上累计礼盒的 ' + msCrown + ' 个，最迟第 <b>' + worst + '</b> 抽一定攒够一颗。</li>' +
        '<li>累计礼盒：' + X.milestones.map(function (m) { return m.at + ' 抽「' + m.name + '」'; }).join('、') + '（永久累计，不清零）。</li>' +
        '<li>至臻星冕水晶：第一颗唤醒星穹占星王子；有第一阶后再得一颗唤醒圣洁欧泊白金；三阶都有了水晶保留。歌剧红只能用歌剧红·炫彩觉醒石唤醒（不在奖池里）。</li>' +
        '<li>SSR 是原星河巡礼的三件（' + X.items.SSR.map(function (id) { var i = E.info(id); return esc(i ? i.name : id); }).join('、') + '），抽到 SSR 时优先给还没拥有的那件；三件都有了，重复的换成 ' + X.dupCrown.SSR + ' 个星冕碎晶。</li>' +
        '<li>重复的 SR 软装 / 星河步尘换成 ' + X.dupCrown.SR + ' 个星冕碎晶。</li></ul>' + rateBlock('supreme') + '</section>';
      var fo = '<section class="wp-pool wp-forest"><h3>' + E.ico('silver', 20) + ' 森灵奇遇 · 常驻池</h3><ul class="wp-rules">' +
        '<li>单抽 1 银星铃券或 ' + F.cost.single.sand + ' 星砂；十连 10 券或 ' + F.cost.ten.sand + ' 星砂（九折），十连至少一件 SR。有券先用券；星砂不够时可以确认后用星钻按 1:' + C.diaPerSand + ' 补。</li>' +
        '<li>每个存档第一次十连免费。森灵池不出星月守夜人和森灵巡林客。</li>' +
        '<li>SSR 星河巡礼三件和至臻池同一批（至臻池概率更高），抽到时优先给还没拥有的那件。</li>' +
        '<li>已经拥有的外观再抽到，换成星辉碎晶：R ' + F.shards.R + '、SR ' + F.shards.SR + '、SSR ' + F.shards.SSR + '。</li></ul>' + rateBlock('forest') + '</section>';
      body.innerHTML = '<p class="wp-note">本地单机奖池，结果在你的设备上随机，所有概率按下表原样执行。</p>' + (PID === 'supreme' ? sup + fo : fo + sup);
    } else if (kind === 'crownshop') {
      title.textContent = '星冕兑换坊';
      var Wk = C.weekly.goldForSand, wLeft = Wk.max - e.week.gold;
      var opera = e.opera > 0 && !S.owned('k:opera') ? '<div class="wp-awaken">' + E.ico('opera', 40) + '<span><b>歌剧红·炫彩觉醒石 ×' + e.opera + '</b><small>' + (S.owned('c:astral') ? '可以唤醒第二阶「歌剧红丝绒国王」' : '需先解锁星穹占星王子主套方可唤醒') + '</small></span><button type="button" data-act="opera"' + (S.owned('c:astral') ? '' : ' disabled') + '>立即唤醒</button></div>' : '';
      body.innerHTML = '<p class="wp-note">你有 ' + E.ico('crown', 16) + ' <b>' + e.crown + '</b> 星冕碎晶。至臻池每抽都会掉。</p>' + opera +
        '<div class="wp-shop">' + C.crownShop.map(function (it) {
          var i = E.info(it.give), used = it.week ? (e.week.shop['c:' + it.id] | 0) : 0, lim = it.week && used >= it.week;
          var opOwn = it.give === 'e:opera' && S.owned('k:opera');
          var opHave = it.give === 'e:opera' && !opOwn && e.opera > 0;
          var dis = e.crown < it.price || lim || opOwn || opHave;
          return '<article class="wp-item wc-' + (it.id === 'crystal' ? 'X' : 'SR') + '"><span class="wp-art">' + itemArt(i, 64) + '</span><b>' + esc(it.name) + '</b>' +
            (it.note ? '<small>' + esc(it.note) + '</small>' : '') + (it.week ? '<small>本周还能换 ' + (it.week - used) + ' 次</small>' : '') +
            '<button type="button" data-cb="' + it.id + '"' + (dis ? ' disabled' : '') + '>' + (opOwn ? '已唤醒' : opHave ? '已持有' : E.ico('crown', 15) + ' ' + it.price) + '</button></article>';
        }).join('') + '</div>' +
        '<div class="wp-weekly">' + E.ico('sand', 26) + '<span><b>星砂换金星铃券</b><small>每周 ' + Wk.sand + ' 星砂换 1 张，本周还能换 ' + wLeft + ' 张（星砂 ' + wal.sand + '）</small></span><button type="button" data-act="wgold"' + (wLeft <= 0 ? ' disabled' : '') + '>换 1 张</button></div>';
    } else if (kind === 'shardshop') {
      title.textContent = '星辉兑换坊';
      body.innerHTML = '<p class="wp-note">森灵池重复的外观会变成星辉碎晶。你有 ' + E.ico('shards', 16) + ' <b>' + w.shards + '</b> 碎晶。</p><div class="wp-shop">' + C.shardShop.map(function (it) {
        var i = E.info(it.id), own = /^[obdc]:/.test(it.id) && S.owned(it.id), used = it.week ? (e.week.shop['s:' + it.id] | 0) : 0, lim = it.week && used >= it.week;
        return '<article class="wp-item wc-' + (i ? i.rarity : 'R') + (own ? ' own' : '') + '"><span class="wp-art">' + itemArt(i, 64) + '</span><em class="wc-r">' + (i ? i.rarity : '') + '</em><b>' + esc(i ? i.name : it.id) + '</b>' +
          (it.week ? '<small>本周还能换 ' + (it.week - used) + ' 次</small>' : '') +
          '<button type="button" data-sb="' + it.id + '"' + (own || lim || w.shards < it.price ? ' disabled' : '') + '>' + (own ? '已拥有' : it.price + ' 碎晶') + '</button></article>';
      }).join('') + '</div>';
    } else if (kind === 'log') {
      title.textContent = '祈福记录';
      body.innerHTML = w.history.length ? '<ul class="wp-log">' + w.history.map(function (h) {
        var i = E.info(h.id), d = new Date(h.t), tag = h.p === 's' ? '至臻' : h.p === 'f' ? '森灵' : '旧';
        var note = h.g === 'ex' ? '兑换 ' + h.s + ' 碎晶' : h.g === 'new' ? '新到手' : h.g === 'dup' ? '重复' + (h.s ? ' +' + h.s + ' 星辉' : '') : '收下';
        if (h.c) note += ' · 星冕 +' + h.c;
        var hr = h.r === 'SSR' && !/^o:star_river/.test(h.id) ? 'X' : h.r;   // 0.10.180 旧记录的 SSR 是守夜人典藏
        return '<li><i class="wr-' + hr + '">' + rlabel(hr) + '</i><b>' + esc(i ? i.name : h.id) + '</b><small>' + tag + ' · ' + note + ' · ' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + '</small></li>';
      }).join('') + '</ul>' : '<p class="wp-note">还没有祈福过。拉一拉星铃试试吧！</p>';
    } else if (kind === 'tiers') {
      title.textContent = '星月守夜人 · 三阶';
      body.innerHTML = '<p class="wp-note">同一套 3D 礼装，三种配色一阶一阶唤醒。唤醒后在小窝衣帽间随时换色。</p>' + C.tiers.map(function (t) {
        var on = E.tier(t.n), act = '';
        if (!on && t.n === 2 && S.owned('c:astral') && e.opera > 0) act = '<button type="button" data-act="opera">立即唤醒</button>';
        else if (!on && t.n === 2) act = '<button type="button" data-panel="crownshop">去星冕兑换坊</button>';
        return '<article class="wp-tier wt-' + t.chroma + (on ? ' on' : '') + '"><i></i><div><b>第' + ['一', '二', '三'][t.n - 1] + '阶 · ' + esc(t.name) + (on ? '<em>已唤醒</em>' : '') + '</b><small>' + esc(t.need) + '</small><ul>' +
          t.perks.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>' + act + '</div></article>';
      }).join('') + '<button type="button" class="wp-try" data-act="try">去衣帽间试穿三种配色</button>';
    }
  }
  function afterAwaken(aw) {
    $('.wish-panel', L).hidden = true;
    if (phase !== 'altar') return;
    descent({ id: 'x:crystal', rarity: 'X', awaken: aw }, 'altar');
  }

  // ---------------------------------------------------------------- 输入
  var swipe = { on: false, id: -1 };
  function onClick(e) {
    var t = e.target.closest('button');
    if (phase === 'cutin') { endCutin(false); return; }
    if (phase === 'descent') { skipDescent(); return; }
    if (!t || t.disabled) return;
    if (t.classList.contains('wish-x')) { close(); return; }
    if (t.classList.contains('wish-px')) { $('.wish-panel', L).hidden = true; return; }
    if (t.dataset.pool) { switchPool(t.dataset.pool); return; }
    if (t.dataset.car !== undefined) { var ci = +t.dataset.car; if (ci === carI && t.classList.contains('wc-fig')) panel('tiers'); else { carGo(ci); bell(587 + ci * 98, 0.04); } return; }
    if (t.classList.contains('wish-go')) { begin(+t.dataset.n); return; }
    if (t.classList.contains('wish-again')) { setPhase('altar'); renderAltar(); begin(+t.dataset.n); return; }
    if (t.classList.contains('wish-skip')) { skip(); return; }
    if (t.classList.contains('wish-flipall')) { flipAll(); return; }
    if (t.classList.contains('wish-done')) { $('.wish-altar', L).classList.remove('away'); setPhase('altar'); renderAltar(); return; }
    if (t.classList.contains('wish-go-nest')) { close(); if (window.NaiwaNest && !NaiwaNest.isOpen()) NaiwaNest.open('ward'); return; }
    if (t.classList.contains('wcard')) { flip(t); return; }
    if (t.dataset.panel) { panel(t.dataset.panel); return; }
    if (t.dataset.ms) {
      var rm = E.claimMilestone(+t.dataset.ms);
      if (rm.ok) { bell(784, 0.08); bell(1175, 0.06, 0.08); toast('累计礼盒到手：' + rm.got.map(function (g) { var i = E.info(g.id); return (g.id === 'crown' ? '星冕碎晶' : i ? i.name : g.id) + (g.n > 1 ? ' ×' + g.n : ''); }).join('、')); renderAltar(); }
      else { var m = find(E.milestones().map(function (q) { q.id = q.at; return q; }), +t.dataset.ms); toast(m ? (m.claimed ? '已经领过啦' : '至臻池累计 ' + m.at + ' 抽可以领「' + m.name + '」') : '还不能领'); }
      return;
    }
    if (t.dataset.cb) {
      var rc = E.crownBuy(t.dataset.cb);
      if (!rc.ok) { toast(rc.why === 'poor' ? '星冕碎晶还不够' : rc.why === 'limit' ? '本周已经换完啦' : '没换成，再试一次'); return; }
      bell(784, 0.08); bell(1175, 0.06, 0.08);
      if (rc.awaken && rc.awaken.tier) { afterAwaken(rc.awaken); return; }
      toast(rc.give === 'x:crystal' ? '至臻星冕水晶收进宝库啦' : '兑换成功！'); panel('crownshop'); renderAltar(); return;
    }
    if (t.dataset.sb) {
      var rs = E.shardBuy(t.dataset.sb);
      if (!rs.ok) { toast(rs.why === 'poor' ? '星辉碎晶还不够' : rs.why === 'owned' ? '已经有啦' : rs.why === 'limit' ? '本周已经换完啦' : '没换成，再试一次'); return; }
      bell(784, 0.08); bell(1175, 0.06, 0.08); toast('兑换成功！'); panel('shardshop'); renderAltar(); if (window.NaiwaNest) NaiwaNest.refresh(); return;
    }
    var act = t.dataset.act;
    if (act === 'opera') {
      var ro = E.awakenOpera();
      if (!ro.ok) { toast(ro.why === 'tier1' ? '需先解锁星穹占星王子主套方可唤醒' : ro.why === 'owned' ? '已经唤醒啦' : '没唤醒成，再试一次'); return; }
      $('.wish-panel', L).hidden = true;
      if (phase === 'altar') cutin({ id: 'k:opera', rarity: 'X', awaken: ro.awaken }, 'altar');
      return;
    }
    if (act === 'wgold') {
      var go = function (diaOk) {
        var rw = E.weeklyGold(diaOk);
        if (rw.ok) { bell(784, 0.08); toast('换到 1 张金星铃券（本周还能换 ' + rw.left + ' 张）'); panel('crownshop'); renderAltar(); }
        else if (rw.why === 'needDia') askDia(rw.plan, function () { go(true); }, '星砂换金星铃券');
        else if (rw.why === 'poor') toast('星砂不够 ' + C.weekly.goldForSand.sand + ' 个');
        else if (rw.why === 'limit') toast('本周已经换完啦');
        else toast('没换成，再试一次');
      };
      go(false); return;
    }
    if (act === 'web-233-supreme') { openWebPromo('supreme'); return; }
    if (act === 'topup') { if (isWeb()) { openWebPromo(PID === 'supreme' ? 'supreme' : 'general'); return; } var mz = MZ(); if (mz && mz.open) mz.open('dia'); else if (window.NaiwaShop) NaiwaShop.open(); return; }
    if (act === 'try') { close(); if (window.NaiwaNest && !NaiwaNest.isOpen()) NaiwaNest.open('ward'); return; }
  }
  function onDown(e) {
    if (phase === 'ritual' && !e.target.closest('button')) {
      rope.down = true; rope.y0 = e.clientY; rope.pull = 0; rope.id = e.pointerId;
      humStart(); humSet(0);
      $('.wish-ritual-tip b', L).textContent = '再往下拉……';
      try { L.setPointerCapture(e.pointerId); } catch (x) {}
      return;
    }
    if (phase === 'cards') { swipe.on = true; swipe.id = e.pointerId; var c = e.target.closest('.wcard'); if (c && e.pointerType !== 'mouse') flip(c); }
  }
  function onMove(e) {
    if (rope.down && e.pointerId === rope.id) {
      rope.pull = clamp((e.clientY - rope.y0) / (VH * 0.26), 0, 1);
      if (rope.pull > 0.85) $('.wish-ritual-tip b', L).textContent = '松手！';
      return;
    }
    if (swipe.on && e.pointerId === swipe.id && phase === 'cards') {
      var el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest && el.closest('.wcard');
      if (c) flip(c);
    }
  }
  function onUp(e) {
    if (rope.down && e.pointerId === rope.id) { release(); return; }
    swipe.on = false;
  }

  window.NaiwaWish = {
    version: '1.0.0',
    open: open, close: close,
    free: function () { return E.payInfo('forest', 10).how === 'free'; },
    // 旧接口（小窝里的星辉兑换按钮）：转给新兑换坊
    exchange: function (id) { var r = E.shardBuy(id); if (!r.ok) toast(r.why === 'poor' ? '星辉碎晶还不够' : r.why === 'owned' ? '已经有啦' : '没兑换成'); return r; },
    pull: function (n, pid) { return E.pull(pid || PID, n, { diaOk: false }); },
    payInfo: function (n, pid) { return E.payInfo(pid || PID, n); },
    isOpen: function () { return !!(L && !L.hidden); },
    pool: function () { return PID; },
    state: function () { var w = S.load().wish, e = E.state(); return { phase: phase, pool: PID, mix: +mix.toFixed(2), total: w.total, silver: w.tickets, gold: e.gold, dia: e.dia, crown: e.crown, shards: w.shards, starterUsed: w.starterUsed, last: w.last, cards: cur ? cur.results.map(function (r) { return r.id + ':' + r.rarity + ':' + r.got; }) : null, flipped: cur ? cur.flipped : 0, descent: DS ? +DS.t.toFixed(2) : null }; },
    debug: null
  };
})();
