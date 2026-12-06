/* 奶蛙小窝 · 解压洗澡 bath-plus 1.5.0
 * 镜头推近的 3D 浴室：3D 刷子/海绵刷出泡泡 → 泡泡粘在身上 → 3D 花洒冲掉泡泡 → 甩水收尾。
 * 1.4：新增“高压水枪”（细而有力的水柱，几下就能把泥点和泡泡滋掉），
 *      以及泥点系统：小游戏失败、奶油派会在奶蛙身上留下泥点/奶油，跟着骨骼一起动，存在本机（naiwa-mud-v1）。
 * 1.5（0.10.142，用户要求）：冲掉身上的脏东西就攒清洁度，不用先把泡泡刷满，随时“洗好啦”结束（退出也照算）；
 *      开始洗澡时按清洁度补齐泥点（越脏越多）；泡泡刷满走原来的完整结算，再额外 +3 心情。见下面 wash / washBegin。
 * 完整结算（清洁 100、心情 +5、每日洗澡任务）仍走原来的 begin/complete 流程（regions:8 不变）；
 * 提前结束时清洁度通过 NaiwaHost.raise('clean') 加进游戏原存档。
 * 任何异常都会让本模块退回原版洗澡逻辑，不影响游戏。
 */
(function () {
  'use strict';
  if (window.NaiwaBath) return;

  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function easeOutBack(t) { var c = 1.9; t = clamp(t, 0, 1) - 1; return 1 + (c + 1) * t * t * t + c * t * t; }

  var ROW_NAMES = ['头顶', '胸口', '肚肚', '小短腿'];
  var CHIME = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
  var LINES = {
    start: ['点一下选工具，或者直接拖过来刷～', '花洒随时可以用，刷刷冲冲都舒服！'],
    first: ['嘿嘿，痒痒的！', '刷刷刷～好舒服'],
    row: ['头顶也要香香的～', '胸口暖暖的…', '肚肚好舒服，再刷刷！', '小脚丫怕痒啦！'],
    half: ['泡泡越来越多啦！', '我变成一朵泡泡云了'],
    full: ['全身都是泡泡！拿花洒冲一冲吧', '泡泡满满～该冲水啦'],
    shower: ['哗啦啦～水温刚刚好', '冲冲冲，泡泡往下滑啦'],
    showerHalf: ['泡泡快冲完啦！', '咕噜咕噜，好舒服～'],
    gun: ['哇！好有劲的水柱～', '滋滋滋～泥巴飞走啦', '高压水枪，冲鸭！'],
    gunFace: ['噗噜噜…脸要被滋歪啦', '眼睛睁不开啦～'],
    mudStart: ['身上脏脏的…冲掉就干净啦！', '脏脏的，快拿右边的水枪冲冲我！'],
    mudClear: ['脏脏全冲掉啦，干干净净！', '干净啦！泡泡刷满再冲，会更开心哦～']
  };
  function isWater(kind) { return kind === 'shower' || kind === 'gun'; }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  // ------------------------------------------------------------ state
  var broken = false;
  var api = null;            // 游戏提供的接口（每次开始洗澡时传入）
  var T = null;              // THREE 命名空间
  var scene = null, camera = null, model = null, body = null;
  var foamMesh = null, foamGeo = null, foamMat = null;
  var tv = null;             // temp vectors
  var active = false;        // 本模块正在接管洗澡
  // The home button can be tapped before the character's first rendered frame.
  var waitingForModel = null;
  var phase = 'idle';        // idle | scrub | shower | rinsing | done
  var puffs = [];
  var maxPuffs = 300;
  var work = [0, 0, 0, 0, 0, 0, 0, 0];
  var regionDone = [false, false, false, false, false, false, false, false];
  var regionCenter = [];     // world positions (THREE.Vector3)
  var foamTotal0 = 0, rinseProgress = 0, lastProgressAt = 0;
  var water = { on: false, hit: null, onBody: false, x: 0, y: 0, dir: null, region: -1 };
  var wet = 0, wetMats = new Map();
  var timers = { bubble: 0, tub: 0, blip: 0, react: 0, say: 0, ui: 0, plop: 0, vib: 0, pop: 0 };
  // 0.10.142 清洁度（用户要求）：冲掉身上的脏东西（泥点 / 奶油）就攒清洁度，全部冲掉正好加满；不用先把泡泡刷满，
  // 随时可以点“洗好啦”结束，按攒到的清洁度加（退出、取消也照样加上）。泡泡进度条刷满再“一键冲干净”时，
  // 走原来的完整结算（清洁 100、心情 +5、算今天的洗澡），另外再多给一点心情（FULL_BONUS_MOOD）。
  // 开始洗澡时身上的脏东西按当前清洁度补齐：越脏，泥点越多（每差约 CLEAN_PER_SPOT 点清洁度一块）。
  var wash = { clean0: 100, deficit: 0, earned: 0, applied: true, quiet: false };
  var FULL_BONUS_MOOD = 3, CLEAN_PER_SPOT = 14, MAX_BATH_SPOTS = 7;
  var stats = { picks: 0, pickMs: 0, cloudMs: 0, spawned: 0 };

  // ------------------------------------------------------------ sample cloud (skinned body vertices)
  var cloud = { idx: null, pos: null, nrm: null, n: 0, stamp: -1 };

  function buildCloud() {
    var g = body.geometry, P = g.attributes.position, count = P.count;
    var target = 2600, stride = Math.max(1, Math.floor(count / target));
    var list = [];
    for (var i = 0; i < count; i += stride) list.push(i);
    cloud.idx = Int32Array.from(list);
    cloud.n = list.length;
    cloud.pos = new Float32Array(cloud.n * 3);
    cloud.nrm = new Float32Array(cloud.n * 3);
    cloud.stamp = -1;
  }

  function refreshCloud(force) {
    var t = now();
    if (!force && t - cloud.stamp < 90) return;
    cloud.stamp = t;
    var m = body.matrixWorld, N = body.geometry.attributes.normal, v = tv.a, n = tv.b;
    for (var k = 0; k < cloud.n; k++) {
      var i = cloud.idx[k];
      body.getVertexPosition(i, v).applyMatrix4(m);
      cloud.pos[k * 3] = v.x; cloud.pos[k * 3 + 1] = v.y; cloud.pos[k * 3 + 2] = v.z;
      if (N) { n.fromBufferAttribute(N, i).transformDirection(m); } else { n.set(0, 0, 1); }
      cloud.nrm[k * 3] = n.x; cloud.nrm[k * 3 + 1] = n.y; cloud.nrm[k * 3 + 2] = n.z;
    }
    stats.cloudMs = now() - t;
  }

  var ray = null, ndc = null;
  // 屏幕点 → 奶蛙身体表面（最靠近镜头的采样点）
  function pickBody(cx, cy) {
    if (!body || !camera) return null;
    var t0 = now();
    refreshCloud(false);
    var rect = sceneEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.set((cx - rect.left) / rect.width * 2 - 1, -(cy - rect.top) / rect.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    var o = ray.ray.origin, d = ray.ray.direction;
    var perPx = 2 * Math.tan(camera.fov * Math.PI / 360) / rect.height;
    var best = -1, bestT = Infinity, pos = cloud.pos, nrm = cloud.nrm;
    for (var k = 0, j = 0; k < cloud.n; k++, j += 3) {
      var wx = pos[j] - o.x, wy = pos[j + 1] - o.y, wz = pos[j + 2] - o.z;
      var tt = wx * d.x + wy * d.y + wz * d.z;
      if (tt <= 0 || tt >= bestT) continue;
      var d2 = wx * wx + wy * wy + wz * wz - tt * tt, tol = tt * perPx * 18;
      if (d2 > tol * tol) continue;
      if (nrm[j] * d.x + nrm[j + 1] * d.y + nrm[j + 2] * d.z > 0.2) continue;
      best = k; bestT = tt;
    }
    stats.picks++; stats.pickMs = now() - t0;
    if (best < 0) return null;
    var j3 = best * 3;
    return {
      k: best,
      p: new T.Vector3(pos[j3], pos[j3 + 1], pos[j3 + 2]),
      n: new T.Vector3(nrm[j3], nrm[j3 + 1], nrm[j3 + 2])
    };
  }

  function regionOf(p) {
    var bx = model ? model.position.x : 0, by = model ? model.position.y : 0;
    var y = p.y - by;
    var row = y > 3.55 ? 0 : y > 2.65 ? 1 : y > 1.55 ? 2 : 3;
    return row * 2 + (p.x - bx > 0 ? 1 : 0);
  }

  function computeRegionCenters() {
    refreshCloud(true);
    var sums = [], camPos = camera.position;
    for (var r = 0; r < 8; r++) sums.push([0, 0, 0, 0]);
    var p = tv.c;
    for (var k = 0, j = 0; k < cloud.n; k++, j += 3) {
      p.set(cloud.pos[j], cloud.pos[j + 1], cloud.pos[j + 2]);
      var tx = camPos.x - p.x, ty = camPos.y - p.y, tz = camPos.z - p.z, tl = Math.hypot(tx, ty, tz) || 1;
      if ((cloud.nrm[j] * tx + cloud.nrm[j + 1] * ty + cloud.nrm[j + 2] * tz) / tl < 0.55) continue;
      var reg = regionOf(p), s = sums[reg];
      s[0] += p.x; s[1] += p.y; s[2] += p.z; s[3]++;
    }
    regionCenter = sums.map(function (s) { return s[3] ? new T.Vector3(s[0] / s[3], s[1] / s[3], s[2] / s[3]) : null; });
  }

  // ------------------------------------------------------------ 3D foam
  var TINTS = ['#ffffff', '#ffffff', '#f2fbff', '#fff6fb', '#f4fff8', '#fffdf2'];
  var tintColors = null;

  function initThree(THREE) {
    T = THREE;
    tv = { a: new T.Vector3(), b: new T.Vector3(), c: new T.Vector3(), d: new T.Vector3(), q: new T.Quaternion(), s: new T.Vector3(), m: new T.Matrix4(), up: new T.Vector3(0, 1, 0) };
    ray = new T.Raycaster(); ndc = new T.Vector2();
    foamGeo = new T.SphereGeometry(1, 12, 9);
    foamMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.36, metalness: 0, emissive: '#ffffff', emissiveIntensity: 0.5 });
    foamMesh = new T.InstancedMesh(foamGeo, foamMat, 340);
    foamMesh.name = 'Bath body foam';
    foamMesh.count = 0;
    foamMesh.frustumCulled = false;
    foamMesh.renderOrder = 2;
    foamMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    tintColors = TINTS.map(function (c) { return new T.Color(c); });
    for (var i = 0; i < 340; i++) foamMesh.setColorAt(i, tintColors[0]);
  }

  function findBody() {
    body = model.getObjectByName('Nailong_Body');
    if (!body || !body.isSkinnedMesh) {
      body = null;
      var biggest = 0;
      model.traverse(function (o) {
        if (o.isSkinnedMesh && o.geometry && o.geometry.attributes.position.count > biggest) { biggest = o.geometry.attributes.position.count; body = o; }
      });
    }
    if (body) buildCloud();
  }

  function puffWorld(p, out) {
    body.getVertexPosition(p.vi, out).applyMatrix4(body.matrixWorld);
    var N = body.geometry.attributes.normal;
    if (N) tv.d.fromBufferAttribute(N, p.vi).transformDirection(body.matrixWorld); else tv.d.set(0, 0, 1);
    out.addScaledVector(tv.d, p.r * p.lift).add(p.jit);
    out.y -= p.slide;
    return out;
  }

  function nearbyCount(p, radius, list) {
    var c = 0, r2 = radius * radius;
    for (var i = 0; i < puffs.length; i++) {
      var q = puffs[i];
      if (q.mode !== 0) continue;
      var dx = q.wx - p.x, dy = q.wy - p.y, dz = q.wz - p.z;
      if (dx * dx + dy * dy + dz * dz < r2) { c++; if (list) list.push(q); }
    }
    return c;
  }

  function spawnFoam(hit, reg) {
    // 在落点附近随机挑一个身体采样点
    var cand = [], pos = cloud.pos, R2 = 0.12 * 0.12;
    for (var k = 0, j = 0; k < cloud.n; k++, j += 3) {
      var dx = pos[j] - hit.p.x, dy = pos[j + 1] - hit.p.y, dz = pos[j + 2] - hit.p.z;
      if (dx * dx + dy * dy + dz * dz < R2 && cloud.nrm[j] * hit.n.x + cloud.nrm[j + 1] * hit.n.y + cloud.nrm[j + 2] * hit.n.z > 0.3) cand.push(k);
    }
    if (!cand.length) cand.push(hit.k);
    var k2 = cand[Math.floor(Math.random() * cand.length)], j2 = k2 * 3;
    var at = tv.c.set(pos[j2], pos[j2 + 1], pos[j2 + 2]);
    var near = [];
    var crowd = nearbyCount(at, 0.17, near);
    if (crowd >= 5 || puffs.length >= maxPuffs) {
      // 泡泡已经很密：把附近的泡泡揉大，形成一坨坨奶油泡
      var pool = near.length ? near : puffs.filter(function (q) { return q.mode === 0; });
      if (!pool.length) return;
      var q = pool[Math.floor(Math.random() * pool.length)];
      q.rt = Math.min(0.24, q.rt + rand(0.015, 0.035));
      q.pulse = 1;
      return;
    }
    var big = tool.kind === 'sponge' ? 1.4 : 1;
    addPuff(cloud.idx[k2], reg, rand(0.075, 0.13) * big, at, 0.03 * big);
    // 旁边带一两颗小泡，让泡沫有颗粒感
    if (Math.random() < 0.55 && puffs.length < maxPuffs) addPuff(cloud.idx[k2], reg, rand(0.03, 0.055), at, 0.075);
  }

  function addPuff(vi, reg, rt, at, spread) {
    puffs.push({
      vi: vi, reg: reg,
      rt: rt, r: 0, age: 0, pulse: 0,
      life: 1, mode: 0, slide: 0, lift: rand(0.2, 0.5),
      jit: new T.Vector3(rand(-spread, spread), rand(-spread, spread) * 0.8, rand(-0.01, spread)),
      tint: Math.floor(Math.random() * TINTS.length), ph: rand(0, TAU),
      wx: at.x, wy: at.y, wz: at.z, vx: 0, vy: 0, vz: 0, delay: 0
    });
    stats.spawned++;
  }

  function foamVolume() {
    var v = 0;
    for (var i = 0; i < puffs.length; i++) { var p = puffs[i]; if (p.mode < 2) v += p.rt * p.rt * p.rt * p.life; }
    return v;
  }

  function update3D(dt) {
    if (!foamMesh) return;
    if (scene && foamMesh.parent !== scene) scene.add(foamMesh);
    updateWet(dt);
    mudFrame(dt);
    if (!puffs.length) { if (foamMesh.count) { foamMesh.count = 0; } return; }
    if (!body) { puffs.length = 0; foamMesh.count = 0; return; }
    var t = now() / 1000, out = tv.a, q = tv.q, s = tv.s, m = tv.m;
    var gun = tool.kind === 'gun';
    var R = gun ? 0.34 : 0.5, washing = phase === 'shower' && water.on && water.onBody && water.hit;
    var tubY = (model ? model.position.y : 0) + 0.3;
    var n = 0;
    for (var i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i];
      p.age += dt;
      p.r += (p.rt - p.r) * (1 - Math.exp(-dt * 14));
      if (p.pulse > 0) p.pulse = Math.max(0, p.pulse - dt * 3.5);
      if (p.mode === 0 || p.mode === 1) {
        puffWorld(p, out);
        p.wx = out.x; p.wy = out.y; p.wz = out.z;
        if (washing) {
          var dx = out.x - water.hit.x, dy = out.y - water.hit.y, dz = out.z - water.hit.z;
          var dd = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dd < R) {
            p.mode = 1;
            if (gun) { p.life -= dt * (7.5 * (1 - dd / R) + 1.6); p.slide += dt * 0.2; }
            else { p.life -= dt * (2.4 * (1 - dd / R) + 0.7); p.slide += dt * 0.5; }
          }
        }
        if (phase === 'shower' && rinseProgress > 0.88 && p.mode !== 2) { p.mode = 1; p.life -= dt * 0.55; p.slide += dt * 0.25; }
        if (p.mode === 1 && p.life <= 0) {
          p.mode = 2;
          if (gun && water.dir && washing) {
            // 高压水柱把泡泡直接“轰”开：顺着水流方向飞出去，再往下掉
            var k = rand(1.6, 3.2), side = rand(-1.2, 1.2);
            p.vx = water.dir.x * k + side * 0.6; p.vy = water.dir.y * k + rand(0.4, 1.6); p.vz = water.dir.z * k + rand(0.1, 0.7);
            popSound();
          } else {
            p.vx = rand(-0.25, 0.25); p.vy = rand(-0.6, -0.1); p.vz = rand(0.15, 0.5);
            plopSound();
          }
        }
      } else if (p.mode === 2) {
        if (p.delay > 0) { p.delay -= dt; }
        else {
          p.vy -= dt * 7.5;
          p.wx += p.vx * dt; p.wy += p.vy * dt; p.wz += p.vz * dt;
          p.life -= dt * 0.9;
          if (p.wy < tubY || p.life < -0.8) { puffs.splice(i, 1); continue; }
        }
      } else if (p.mode === 3) {
        p.life -= dt * 4;
        if (p.life <= 0) { puffs.splice(i, 1); continue; }
      }
      var grow = easeOutBack(p.age / 0.32);
      var sc = p.r * grow * (1 + 0.18 * p.pulse) * (1 + 0.035 * Math.sin(t * 3.1 + p.ph));
      if (p.mode === 1) sc *= 0.45 + 0.55 * clamp(p.life, 0, 1);
      if (p.mode === 2) sc *= clamp(0.55 + 0.45 * (p.life + 0.8) / 1.8, 0.2, 1);
      if (p.mode === 3) sc *= clamp(p.life, 0, 1);
      if (sc <= 0.001) continue;
      out.set(p.wx, p.wy, p.wz);
      s.set(sc, sc * 0.86, sc);
      if (body && p.mode !== 2) {
        var N = body.geometry.attributes.normal;
        if (N) { tv.d.fromBufferAttribute(N, p.vi).transformDirection(body.matrixWorld); q.setFromUnitVectors(tv.up, tv.d); } else q.identity();
      } else q.identity();
      m.compose(out, q, s);
      if (n < 340) { foamMesh.setMatrixAt(n, m); foamMesh.setColorAt(n, tintColors[p.tint]); n++; }
    }
    foamMesh.count = n;
    foamMesh.instanceMatrix.needsUpdate = true;
    if (foamMesh.instanceColor) foamMesh.instanceColor.needsUpdate = true;

    if (phase === 'shower') {
      var v = foamVolume(), before = rinseProgress;
      rinseProgress = foamTotal0 > 1e-6 ? clamp(1 - v / foamTotal0, 0, 1) : rinseProgress;
      if (Math.abs(rinseProgress - before) > 1e-4) uiDirty = true;
      var left = 0;
      for (var k = 0; k < puffs.length; k++) if (puffs[k].mode < 2) left++;
      if (api && api.regions() >= 8 && (left === 0 || rinseProgress >= 0.985)) finishShower();
    }
  }

  // 冲澡时身体变得湿亮，之后慢慢变干
  var wetBoost = 0;   // 小窝里的小水枪也能把奶蛙滋得湿亮
  function updateWet(dt) {
    if (wetBoost > 0) wetBoost = Math.max(0, wetBoost - dt);
    var target = (phase === 'shower' && water.on && water.onBody) || wetBoost > 0 ? 1 : -1;
    if (target > 0) wet = Math.min(1, wet + dt * 1.6);
    else if (wet > 0) wet = Math.max(0, wet - dt * (phase === 'shower' || phase === 'rinsing' ? 0.04 : 0.2));
    if (!body) return;
    if (wet <= 0 && !wetMats.size) return;
    var mats = Array.isArray(body.material) ? body.material : [body.material];
    for (var i = 0; i < mats.length; i++) {
      var mt = mats[i];
      if (!mt || typeof mt.roughness !== 'number') continue;
      if (!wetMats.has(mt)) wetMats.set(mt, mt.roughness);
    }
    wetMats.forEach(function (orig, mt) { mt.roughness = wet > 0 ? orig * (1 - 0.5 * wet) : orig; });
    if (wet <= 0) wetMats.clear();
  }

  // ------------------------------------------------------------ audio
  var A = {
    ctx: null, out: null, noise: null, loops: {},
    get: function () {
      var a = null;
      try { a = api && api.audio ? api.audio() : (window.NaiwaHost && window.NaiwaHost.ready ? window.NaiwaHost.audio() : null); } catch (e) { a = null; }
      if (!a || !a.ctx || !a.out) { this.silence(); return null; }
      if (a.ctx !== this.ctx) { this.ctx = a.ctx; this.out = a.out; this.noise = null; this.loops = {}; }
      return a.ctx;
    },
    noiseBuf: function (ctx) {
      if (!this.noise) {
        var len = Math.floor(ctx.sampleRate * 1.3), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noise = b;
      }
      return this.noise;
    },
    loop: function (name, type, freq, q) {
      var L = this.loops[name];
      if (L) return L;
      var ctx = this.get();
      if (!ctx) return null;
      var src = ctx.createBufferSource(); src.buffer = this.noiseBuf(ctx); src.loop = true;
      var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      var g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.out);
      try { src.start(); } catch (e) {}
      L = this.loops[name] = { src: src, f: f, g: g };
      return L;
    },
    set: function (name, gain, freq, type, q) {
      var L = gain > 0.0005 ? this.loop(name, type || 'bandpass', freq || 1000, q || 0.9) : this.loops[name];
      if (!L || !this.ctx) return;
      var t = this.ctx.currentTime;
      try {
        L.g.gain.setTargetAtTime(gain, t, 0.045);
        if (freq) L.f.frequency.setTargetAtTime(freq, t, 0.05);
      } catch (e) {}
    },
    silence: function () {
      for (var k in this.loops) {
        var L = this.loops[k];
        try { L.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); L.src.stop(this.ctx.currentTime + 0.25); } catch (e) {}
      }
      this.loops = {};
    },
    tone: function (f, dur, o) {
      var ctx = this.get(); if (!ctx) return;
      o = o || {};
      var t = ctx.currentTime + (o.delay || 0);
      var osc = ctx.createOscillator(); osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      var g = ctx.createGain(), v = o.gain || 0.05;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(this.out);
      osc.start(t); osc.stop(t + dur + 0.03);
    },
    burst: function (dur, freq, o) {
      var ctx = this.get(); if (!ctx) return;
      o = o || {};
      var t = ctx.currentTime + (o.delay || 0);
      var src = ctx.createBufferSource(); src.buffer = this.noiseBuf(ctx);
      var f = ctx.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.value = freq; f.Q.value = o.q || 0.8;
      var g = ctx.createGain(), v = o.gain || 0.04;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.out);
      src.start(t, Math.random() * 0.8); src.stop(t + dur + 0.02);
    }
  };
  function blipSound() { var t = now(); if (t - timers.blip < 60) return; timers.blip = t; var f = rand(880, 1500); A.tone(f, 0.07, { to: f * 1.4, gain: 0.03 }); }
  function popSound() { var t = now(); if (t - timers.pop < 35) return; timers.pop = t; var f = rand(1300, 2100); A.tone(f, 0.06, { to: 320, gain: 0.05 }); A.burst(0.025, 3200, { type: 'highpass', gain: 0.025 }); }
  function plopSound() { var t = now(); if (t - timers.plop < 85) return; timers.plop = t; var f = rand(330, 540); A.tone(f, 0.1, { to: f * 0.5, gain: 0.03 }); }
  function chimeSound(i) { var f = CHIME[clamp(i, 0, 7)]; A.tone(f, 0.55, { type: 'triangle', gain: 0.075 }); A.tone(f * 2, 0.4, { gain: 0.02, delay: 0.025 }); }
  function fanfare() { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { A.tone(f, 0.42, { type: 'triangle', gain: 0.06, delay: i * 0.075 }); }); }
  function sparkleSound() { [2093, 1568, 2637, 3136, 2349].forEach(function (f, i) { A.tone(f, 0.18, { gain: 0.022, delay: 0.05 + i * 0.07 + Math.random() * 0.03 }); }); }
  function shakeSound() { for (var i = 0; i < 8; i++) A.burst(0.05, 700 + i * 40, { type: 'lowpass', gain: 0.06, delay: i * 0.055 }); }
  // 高压水枪：扣扳机的“咔哒+噗”、松手时的泄压嘶声
  function gunPumpSound() { A.burst(0.04, 2400, { type: 'bandpass', q: 2, gain: 0.05 }); A.tone(190, 0.12, { to: 85, gain: 0.07, type: 'triangle', delay: 0.02 }); A.burst(0.16, 3600, { type: 'highpass', gain: 0.05, delay: 0.03 }); }
  function gunReleaseSound() { A.burst(0.22, 4200, { type: 'highpass', gain: 0.035 }); }
  function splatSound(cream) {
    var t = now(); if (t - (timers.splat || 0) < 70) return; timers.splat = t;
    if (cream) { A.burst(0.07, 900, { type: 'lowpass', gain: 0.05 }); A.tone(rand(520, 700), 0.08, { to: 260, gain: 0.03 }); }
    else { A.burst(0.09, 480, { type: 'lowpass', q: 1.4, gain: 0.08 }); A.tone(rand(170, 240), 0.1, { to: 80, gain: 0.05 }); }
  }

  function vib(ms) {
    try {
      var t = now();
      if (t - timers.vib < 90) return;
      timers.vib = t;
      if (api && api.haptics && api.haptics() && navigator.vibrate) navigator.vibrate(ms);
    } catch (e) {}
  }
  function say(text) {
    var t = now();
    if (t - timers.say < 2600) return;
    timers.say = t;
    try { api && api.say && api.say(text); } catch (e) {}
  }
  function react(kind) {
    var t = now();
    if (t - timers.react < 3200) return;
    timers.react = t;
    try { api && api.react && api.react(kind); } catch (e) {}
  }

  // ------------------------------------------------------------ 2D overlay (brush, shower, bubbles, splashes)
  var stage = null, sceneEl = null, fx = null, g2 = null, dpr = 1, W = 0, H = 0;
  var rafId = 0, lastFrame = 0;
  var bubbles = [], drops = [], rings = [], sparks = [], texts = [], chips = [];
  var tool = { kind: 'brush', x: 0, y: 0, rx: 0, ry: 0, held: false, vis: 0, ang: 0, vx: 0, pressedAt: 0, foamy: 0, gone: false };
  var press = null, hover = false, lastSample = null, lastHintAt = 0;
  var imgs = {};

  function ensureOverlay() {
    if (fx) return true;
    stage = document.getElementById('stage');
    sceneEl = document.getElementById('scene');
    if (!stage || !sceneEl) return false;
    fx = document.createElement('canvas');
    fx.id = 'bathFx';
    fx.setAttribute('aria-hidden', 'true');
    stage.insertBefore(fx, sceneEl.nextSibling);
    room.veil = document.createElement('div');
    room.veil.id = 'bathVeil';
    room.veil.setAttribute('aria-hidden', 'true');
    stage.insertBefore(room.veil, fx.nextSibling);
    g2 = fx.getContext('2d');
    var ro = window.ResizeObserver ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(stage); else window.addEventListener('resize', resize);
    resize();
    var opt = { passive: true };
    sceneEl.addEventListener('pointerdown', guard(onDown), opt);
    sceneEl.addEventListener('pointermove', guard(onMove), opt);
    sceneEl.addEventListener('pointerup', guard(onUp), opt);
    sceneEl.addEventListener('pointercancel', guard(onUp), opt);
    sceneEl.addEventListener('lostpointercapture', guard(onUp), opt);
    window.addEventListener('blur', guard(function () { onUp(); }), opt);
    document.addEventListener('visibilitychange', guard(function () { if (document.hidden) onUp(); }), opt);
    sceneEl.addEventListener('pointerleave', guard(function (e) { if (e.pointerType === 'mouse' && !press) hover = false; }), opt);
    return true;
  }

  function resize() {
    if (!fx) return;
    var r = stage.getBoundingClientRect();
    var q = api && api.quality ? api.quality() : 'high';
    dpr = Math.min(window.devicePixelRatio || 1, q === 'battery' ? 1 : 2);
    W = r.width; H = r.height;
    fx.width = Math.max(1, Math.round(W * dpr));
    fx.height = Math.max(1, Math.round(H * dpr));
  }

  function local(e) {
    var r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, cx: e.clientX, cy: e.clientY };
  }
  function project(v) {
    var p = tv.b.copy(v).project(camera);
    var r = sceneEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    return { x: (p.x + 1) / 2 * r.width + (r.left - sr.left), y: (1 - p.y) / 2 * r.height + (r.top - sr.top), z: p.z };
  }

  // 手指与“接触点”的偏移：手指挡住的地方看不见，所以刷子/水落点略高于手指
  function contactOffset(e) { return e.pointerType === 'mouse' ? 0 : 34; }

  function inputAllowed() {
    if (!active || broken || !api) return false;
    try { if (api.paused && api.paused()) return false; if (api.state && api.state() !== 'bath') return false; } catch (e) { return false; }
    return phase === 'scrub' || phase === 'shower';
  }

  function onDown(e) {
    if (!inputAllowed()) return;
    if (press || (e.button != null && e.button !== 0)) return;
    var L = local(e), off = contactOffset(e);
    if (tapDuck(L)) return;
    var picked = dockTap(L);
    press = { id: e.pointerId, type: e.pointerType, off: off, dock: picked, sx: L.x, sy: L.y };
    try { sceneEl.setPointerCapture(e.pointerId); } catch (ignore) {}
    tool.held = true; tool.pressedAt = now();
    tool.x = L.x; tool.y = L.y - off;
    lastSample = { x: L.x, y: L.y - off, t: now() };
    if (picked) { tool.hit = null; kick(); return; }
    popBubblesNear(L.x, L.y - off, 26);
    if (phase === 'scrub') scrubSample(L, off);
    else { if (tool.kind === 'gun') { gunPumpSound(); vib(14); } showerSample(L, off, true); }
    kick();
  }

  function onMove(e) {
    if (!active) return;
    var L = local(e);
    if (!press) {
      if (e.pointerType === 'mouse' && inputAllowed()) { hover = true; tool.x = L.x; tool.y = L.y; kick(); }
      return;
    }
    if (e.pointerId !== press.id || !inputAllowed()) return;
    var off = press.off;
    if (press.dock) {
      if (Math.hypot(L.x - press.sx, L.y - press.sy) < 8) return;
      press.dock = false;
      lastSample = { x: L.x, y: L.y - off, t: now() };
    }
    var t = now(), dtm = Math.max(1, t - lastSample.t);
    var vx = (L.x - lastSample.x) / dtm * 1000;
    tool.vx += (vx - tool.vx) * 0.35;
    tool.x = L.x; tool.y = L.y - off;
    popBubblesNear(tool.x, tool.y, 22);
    if (phase === 'scrub') scrubSample(L, off);
    else showerSample(L, off, false);
  }

  function onUp(e) {
    if (!press || (e && e.pointerId !== press.id)) return;
    var pointerId = press.id; press = null;
    try { if (sceneEl.hasPointerCapture(pointerId)) sceneEl.releasePointerCapture(pointerId); } catch (ignore) {}
    if (water.on && tool.kind === 'gun') gunReleaseSound();
    tool.held = false; tool.hit = null;
    water.on = false; water.onBody = false; water.region = -1;
    A.set('scrub', 0); A.set('shower', 0); A.set('showerHit', 0); A.set('gun', 0); A.set('gunLow', 0);
    kick();
  }

  function scrubSample(L, off) {
    var t = now();
    var x = L.x, y = L.y - off;
    var d = Math.min(70, Math.hypot(x - lastSample.x, y - lastSample.y));
    var dtm = Math.max(1, t - lastSample.t);
    lastSample = { x: x, y: y, t: t };
    var hit = pickBody(L.cx, L.cy - off);
    tool.onBody = !!hit; tool.hit = hit;
    var speed = d / dtm * 1000;
    A.set('scrub', hit ? clamp(speed / 1500, 0, 1) * 0.2 : 0, (1400 + clamp(speed, 0, 2400) * 1.1) * (tool.kind === 'sponge' ? 0.42 : 1), 'bandpass', 1.1);
    if (!hit) return;
    var reg = regionOf(hit.p);
    var workPx = Math.max(200, H * 0.36);
    if (d > 0.4) {
      work[reg] += d / workPx;
      lastProgressAt = t;
      if (mud.spots.length) mudWash(hit.p, 0.2, d / 900, 'brush', x, y);
      tool.foamy = Math.min(1, tool.foamy + d / 400);
      tool.acc = (tool.acc || 0) + d;
      var step = puffs.length < 40 ? 8 : 12;
      var spawned = 0;
      while (tool.acc >= step && spawned < 5) { tool.acc -= step; spawnFoam(hit, reg); spawned++; }
      if (spawned) blipSound();
      if (t - timers.bubble > 170 && bubbles.length < bubbleCap()) { timers.bubble = t; spawnBubble(x + rand(-14, 14), y - rand(4, 18)); }
      if (t - timers.tub > 170) {
        timers.tub = t;
        try { api.setBath({ active: true, progress: api.regions(), point: hit.p.clone() }); } catch (e) {}
      }
      if (speed > 260) react(['pat', 'comfort', 'belly', 'scratch'][reg >> 1]);
      if (!timers.firstLine) { timers.firstLine = 1; setTimeout(function () { if (phase === 'scrub') say(pick(LINES.first)); }, 400); }
    }
    if (work[reg] >= 1 && !regionDone[reg]) completeRegion(reg, x, y);
    uiSoon();
  }

  function completeRegion(reg, x, y) {
    regionDone[reg] = true;
    var count = 0;
    try { count = api.addRegion(reg); } catch (e) { count = regionDone.filter(Boolean).length; }
    chimeSound(count - 1);
    vib(12);
    rings.push({ x: x, y: y, r0: 8, r1: 54, life: 0, max: 0.5, color: '255,255,255' });
    for (var i = 0; i < 7; i++) sparks.push({ x: x + rand(-40, 40), y: y + rand(-40, 30), s: rand(5, 10), life: 0, max: rand(0.5, 0.8), delay: i * 0.03, rot: rand(0, 1) });
    // 让这一片的泡泡鼓一下
    for (var k = 0; k < puffs.length; k++) if (puffs[k].reg === reg) puffs[k].pulse = 1;
    if (count >= 8) {
      allFoamed();
    } else if (count === 4) {
      say(pick(LINES.half));
    } else if (count > 1) {
      say(LINES.row[reg >> 1]);
    }
    uiSoon(true);
  }

  function allFoamed() {
    fanfare();
    vib(28);
    say(pick(LINES.full));
    for (var i = 0; i < 10; i++) {
      var c = regionCenter[i % 8];
      if (!c) continue;
      var s = project(c);
      sparks.push({ x: s.x + rand(-30, 30), y: s.y + rand(-30, 30), s: rand(6, 11), life: 0, max: rand(0.6, 1), delay: i * 0.05, rot: rand(0, 1) });
    }
  }

  function startShower(kind) {
    kind = kind === 'gun' ? 'gun' : 'shower';
    if (phase === 'shower') {           // 花洒 ↔ 高压水枪 直接切换，冲洗进度保留
      if (tool.kind === kind) return;
      tool.kind = kind; tool.held = false;
      setBar(kind === 'gun' ? 'gun' : 'shower');
      say(pick(kind === 'gun' ? LINES.gun : LINES.shower));
      vib(10); uiSoon(true); kick();
      return;
    }
    if (phase !== 'scrub') return;
    phase = 'shower';
    tool.kind = kind;
    tool.held = false;
    A.set('scrub', 0);
    foamTotal0 = foamVolume();
    rinseProgress = 0;
    timers.showerHalf = 0;
    setBar(kind === 'gun' ? 'gun' : 'shower');
    say(pick(kind === 'gun' ? LINES.gun : LINES.shower));
    vib(10);
    uiSoon(true);
    kick();
  }

  function showerSample(L, off, first) {
    var x = L.x, y = L.y - off, gun = tool.kind === 'gun', t = now();
    lastSample = { x: x, y: y, t: t };
    water.on = true; water.x = x; water.y = y;
    var hit = pickBody(L.cx, L.cy - off);
    water.onBody = !!hit; tool.hit = hit;
    if (hit) { water.hit = hit.p; water.region = regionOf(hit.p); } else water.region = -1;
    if (gun) {
      A.set('gun', 0.12, 3600 + Math.sin(t / 37) * 300, 'highpass', 0.6);
      A.set('gunLow', 0.055, 640 + Math.sin(t / 53) * 60, 'bandpass', 1.6);
      A.set('showerHit', hit ? 0.12 : 0.015, hit ? rand(300, 420) : 900, 'bandpass', 1.1);
      if (hit && water.region >= 0 && water.region < 2 && t - (timers.gunFace || 0) > 5200) { timers.gunFace = t; timers.say = 0; say(pick(LINES.gunFace)); }
    } else {
      A.set('shower', 0.11, 2600, 'highpass', 0.5);
      A.set('showerHit', hit ? 0.09 : 0.02, hit ? rand(480, 620) : 900, 'bandpass', 0.9);
    }
    if (hit && t - timers.tub > 210) {
      timers.tub = t;
      // 高压水枪不在落点冒原版泡泡团（那是花洒的表现）
      try { api.setBath(gun ? { active: true, progress: api.regions() } : { active: true, progress: api.regions(), point: hit.p.clone() }); } catch (e) {}
    }
    if (first && hit) react('favorite');
  }

  function finishShower() {
    if (phase !== 'shower' || !api || api.regions() < 8) return;
    var t = now();
    if (t - (timers.rinseTry || 0) < 1500) return;
    timers.rinseTry = t;
    phase = 'rinsing';
    try { api.rinse(); } catch (e) {}
    // api.rinse() 会触发 setBath({rinse:true}) → beginRinse()；若原逻辑拒绝，则回到冲澡阶段
    setTimeout(function () {
      try { if (phase === 'rinsing' && api && api.state && api.state() === 'bath') { phase = 'shower'; } } catch (e) {}
    }, 120);
  }

  function beginRinse() {
    phase = 'rinsing';
    press = null; tool.held = false;
    water.on = false;
    A.set('scrub', 0); A.set('showerHit', 0);
    A.set('shower', 0.15, 2200, 'highpass', 0.5);
    tool.kind = 'shower';
    tool.pour = 0;
    // 剩下的泡泡全部哗啦一下滑进盆里
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i];
      if (p.mode < 2) { p.mode = 2; p.delay = rand(0, 0.55); p.vx = rand(-0.3, 0.3); p.vy = rand(-0.4, 0); p.vz = rand(0.15, 0.45); }
    }
    mudRinseAll();
    setBar('done');
    kick();
  }

  function finale(ok) {
    phase = 'done';
    timers.done = now();
    if (ok) mudClear();
    // 庆祝一会儿后自动回到小窝
    setTimeout(function () { try { if (active && phase === 'done') endSession(); } catch (e) { fail(e); } }, ok ? 3600 : 600);
    A.set('shower', 0); A.set('showerHit', 0);
    tool.gone = true;
    if (!camera) return;
    var chest = project(tv.c.set(model ? model.position.x : 0, (model ? model.position.y : 0) + 2.7, 0.6));
    var head = project(tv.c.set(model ? model.position.x : 0, (model ? model.position.y : 0) + 4.6, 0.3));
    var feet = project(tv.c.set(model ? model.position.x : 0, (model ? model.position.y : 0) + 0.6, 0.6));
    var reduced = isReduced();
    if (ok) {
      shakeSound();
      setTimeout(sparkleSound, 260);
      vib(30);
      shake3D();
      var top = head.y, bot = feet.y;
      for (var j = 0; j < (reduced ? 8 : 16); j++) {
        sparks.push({ x: chest.x + rand(-110, 110), y: rand(top, bot), s: rand(6, 13), life: 0, max: rand(0.7, 1.2), delay: 0.15 + j * 0.06, rot: rand(0, 1) });
      }
      texts.push({ x: head.x, y: head.y - 26, text: '香喷喷！', life: 0, max: 1.8 });
      if (wash.bonus) texts.push({ x: head.x, y: head.y + 14, text: '泡泡满满 · 心情 +' + wash.bonus, life: 0, max: 2.2 });
    }
    for (var b = 0; b < bubbles.length; b++) bubbles[b].life = Math.max(bubbles[b].life, bubbles[b].max - rand(0.05, 0.6));
    kick();
  }

  // ------------------------------------------------------------ 清洁度（0.10.142）
  function hostData() { try { return window.NaiwaHost && window.NaiwaHost.data ? window.NaiwaHost.data() : null; } catch (e) { return null; } }
  function washBegin() {
    var d = hostData(), c = d && Number.isFinite(d.clean) ? d.clean : 100;
    wash = { clean0: c, deficit: Math.max(0, 100 - c), earned: 0, applied: false, quiet: false, bonus: 0 };
    mudLoad();
    // 身上的脏东西和清洁度对上：越脏泥点越多（已经有的泥点、奶油也算在里面）
    var want = wash.deficit >= 4 ? clamp(Math.round(wash.deficit / CLEAN_PER_SPOT), 1, MAX_BATH_SPOTS) : 0;
    var have = mudCount() + mud.pending.length;
    if (want > have) mudAdd('mud', 'any', want - have);
  }
  function cleanNow() { return Math.round(Math.min(100, wash.clean0 + wash.earned)); }
  // 把攒到的清洁度加进存档（只加一次）；返回实际加了多少
  function washApply() {
    if (wash.applied) return 0;
    wash.applied = true;
    var g = Math.round(wash.earned);
    if (g <= 0 || !window.NaiwaHost) return 0;
    var got = 0;
    try { got = window.NaiwaHost.raise('clean', g) || 0; window.NaiwaHost.commit(); } catch (e) {}
    return got;
  }
  // “洗好啦”：泡泡没刷满也能结束，按冲掉的脏东西加清洁度
  function finishEarly() {
    if (!active || phase === 'done' || phase === 'rinsing') return;
    var all = mudCount() === 0 && wash.deficit > 0 && wash.earned >= wash.deficit - 0.5;
    var got = washApply();
    phase = 'done'; timers.done = now();
    press = null; tool.held = false; tool.gone = true; water.on = false; water.onBody = false;
    A.set('scrub', 0); A.set('shower', 0); A.set('showerHit', 0); A.set('gun', 0); A.set('gunLow', 0);
    var line = all ? '脏脏都冲掉啦，干干净净！' : got > 0 ? '冲掉了一些脏脏，清洁度 +' + got + '！' : '已经挺干净的啦～';
    if (camera) {
      var head = project(tv.c.set(model ? model.position.x : 0, (model ? model.position.y : 0) + 4.6, 0.3));
      var chest = project(tv.c.set(model ? model.position.x : 0, (model ? model.position.y : 0) + 2.7, 0.6));
      for (var j = 0; j < (isReduced() ? 6 : 12); j++) sparks.push({ x: chest.x + rand(-100, 100), y: rand(head.y, chest.y + 80), s: rand(6, 12), life: 0, max: rand(0.7, 1.1), delay: 0.1 + j * 0.05, rot: rand(0, 1) });
      texts.push({ x: head.x, y: head.y - 26, text: all ? '干干净净！' : got > 0 ? '清洁 +' + got : '洗好啦', life: 0, max: 1.6 });
    }
    if (got > 0 || all) { sparkleSound(); vib(20); }
    timers.say = 0; say(line);
    kick();
    // 交给游戏原来的“先不洗”收尾（不扣东西），再把台词换回这里的
    setTimeout(function () {
      try {
        if (!active || phase !== 'done') return;
        wash.quiet = true;
        var c = document.getElementById('cancelBath');
        if (c) c.click(); else endSession();
        setTimeout(function () { timers.say = 0; try { window.NaiwaHost && window.NaiwaHost.say(line); } catch (e) {} }, 30);
      } catch (e) { fail(e); }
    }, 1500);
  }

  // --------------- 2D particles
  function isReduced() { try { return !!(api && api.reduced && api.reduced()); } catch (e) { return false; } }
  function bubbleCap() { var q = api && api.quality ? api.quality() : 'high'; return isReduced() ? 5 : q === 'battery' ? 8 : 16; }
  function spawnBubble(x, y) {
    bubbles.push({ x: x, y: y, r: rand(7, 19), vx: rand(-16, 16), vy: rand(-60, -28), life: 0, max: rand(2.4, 4.4), ph: rand(0, TAU), hue: rand(0, 360) });
  }
  function popBubble(b) {
    rings.push({ x: b.x, y: b.y, r0: b.r * 0.8, r1: b.r * 1.7, life: 0, max: 0.22, color: '255,255,255' });
    for (var i = 0; i < 5; i++) {
      var a = rand(0, TAU), sp = rand(60, 150);
      drops.push({ x: b.x + Math.cos(a) * b.r, y: b.y + Math.sin(a) * b.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: rand(0.25, 0.4), size: rand(1.4, 2.6) });
    }
    popSound();
    vib(6);
  }
  function popBubblesNear(x, y, rad) {
    for (var i = bubbles.length - 1; i >= 0; i--) {
      var b = bubbles[i];
      if (Math.hypot(b.x - x, b.y - y) < b.r + rad) { popBubble(b); bubbles.splice(i, 1); }
    }
  }

  // --------------- loop
  function needsLoop() {
    return active || room.steam.length || bubbles.length || drops.length || rings.length || sparks.length || texts.length || chips.length;
  }
  function kick() {
    if (rafId || !fx) return;
    lastFrame = now();
    rafId = requestAnimationFrame(loop);
  }
  function loop() {
    rafId = 0;
    if (broken) return;
    try {
      var t = now(), dt = Math.min(0.05, (t - lastFrame) / 1000);
      lastFrame = t;
      step(dt, t / 1000);
      draw(t / 1000);
    } catch (e) { fail(e); return; }
    if (needsLoop()) rafId = requestAnimationFrame(loop);
    else if (g2) g2.clearRect(0, 0, fx.width, fx.height);
  }

  function step(dt, t) {
    if (active && phase === 'done' && api && api.state && now() - (timers.done || 0) > 500) {
      var gs = api.state();
      if (gs !== 'bath' && gs !== 'bathHappy') { endSession(); return; }
    }
    stepSteam(dt, t);
    if (!tool.held) tool.vx *= Math.exp(-dt * 6);
    var targetAng = clamp(tool.vx * 0.00035, -0.42, 0.42);
    if (isReduced()) targetAng *= 0.3;
    tool.ang += (targetAng - tool.ang) * (1 - Math.exp(-dt * 12));
    if (!tool.held) tool.foamy = Math.max(0, tool.foamy - dt * 0.05);
    if (water.on && phase === 'shower') popBubblesNear(water.x, water.y, tool.kind === 'gun' ? 42 : 30);
    if (water.on && phase === 'shower' && tool.kind === 'gun' && water.onBody) {
      // 水柱打在身上：持续的细碎水雾 + 一圈圈小水花 + 轻震动
      timers.mist = (timers.mist || 0) + dt;
      var mistStep = isReduced() ? 0.08 : 0.022;
      while (timers.mist > mistStep) {
        timers.mist -= mistStep;
        if (drops.length > 400) continue;
        var ma = rand(-Math.PI * 1.05, 0.05), msp = rand(140, 360);
        drops.push({ x: water.x + rand(-7, 7), y: water.y + rand(-7, 7), vx: Math.cos(ma) * msp, vy: Math.sin(ma) * msp, life: 0, max: rand(0.16, 0.32), size: rand(1.1, 2.3) });
      }
      if (Math.random() < dt * 7) rings.push({ x: water.x, y: water.y, r0: 4, r1: rand(18, 32), life: 0, max: 0.24, color: '220,245,255' });
      vib(16);
    }

    for (var b = bubbles.length - 1; b >= 0; b--) {
      var bb = bubbles[b];
      bb.life += dt;
      bb.x += (bb.vx + Math.sin(t * 2.2 + bb.ph) * 18) * dt;
      bb.y += bb.vy * dt;
      if (bb.life >= bb.max || bb.y < -30) { if (bb.y > 0) popBubble(bb); bubbles.splice(b, 1); }
    }
    for (var d = drops.length - 1; d >= 0; d--) {
      var dp = drops[d];
      dp.life += dt;
      if (dp.stream) {
        dp.vy += 600 * dt;
        dp.x += dp.vx * dt; dp.y += dp.vy * dt;
        if (dp.life >= dp.max) { drops.splice(d, 1); continue; }
      } else {
        dp.vy += 1500 * dt;
        dp.x += dp.vx * dt; dp.y += dp.vy * dt;
        if (dp.life >= dp.max) { drops.splice(d, 1); continue; }
      }
    }
    for (var cp = chips.length - 1; cp >= 0; cp--) {
      var ch = chips[cp];
      if (ch.delay > 0) { ch.delay -= dt; continue; }
      ch.life += dt;
      ch.vy += ch.g * dt; ch.vx *= Math.exp(-dt * 1.2);
      ch.x += ch.vx * dt; ch.y += ch.vy * dt; ch.rot += ch.spin * dt;
      if (ch.life >= ch.max || ch.y > H + 30) chips.splice(cp, 1);
    }
    if (chips.length > 160) chips.splice(0, chips.length - 160);
    for (var r = rings.length - 1; r >= 0; r--) { rings[r].life += dt; if (rings[r].life >= rings[r].max) rings.splice(r, 1); }
    for (var s = sparks.length - 1; s >= 0; s--) { var sp2 = sparks[s]; if (sp2.delay > 0) { sp2.delay -= dt; continue; } sp2.life += dt; if (sp2.life >= sp2.max) sparks.splice(s, 1); }
    for (var x = texts.length - 1; x >= 0; x--) { texts[x].life += dt; if (texts[x].life >= texts[x].max) texts.splice(x, 1); }
    if (drops.length > 420) drops.splice(0, drops.length - 420);

    // hint: 好久没刷到新地方时，提示还没刷的位置
    if (phase === 'scrub' && api && camera) {
      var since = now() - lastProgressAt;
      var doneCount = regionDone.filter(Boolean).length;
      hintReg = -1;
      if (doneCount >= 1 && doneCount < 8 && since > 3200) {
        for (var h = 0; h < 8; h++) if (!regionDone[h] && regionCenter[h]) { hintReg = h; break; }
      }
      if (hintReg !== lastHintReg) { lastHintReg = hintReg; uiSoon(true); }
    } else hintReg = -1;

    if (active && now() - timers.ui > 120 && uiDirty) { uiDirty = false; timers.ui = now(); renderUI(); }
  }
  var hintReg = -1, lastHintReg = -1, uiDirty = false;

  function draw(t) {
    var c = g2;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (room.steam.length) drawSteam(c);

    // droplets
    for (var d = 0; d < drops.length; d++) {
      var dp = drops[d], a = 1 - dp.life / dp.max;
      if (dp.stream) a = 0.85;
      var sp = Math.hypot(dp.vx, dp.vy) || 1, len = clamp(sp * 0.01, 1, 2.4);
      c.save();
      c.translate(dp.x, dp.y);
      c.rotate(Math.atan2(dp.vy, dp.vx));
      c.globalAlpha = clamp(a, 0, 1);
      c.fillStyle = 'rgba(178,228,248,0.95)';
      c.beginPath();
      c.ellipse(0, 0, dp.size * len, dp.size, 0, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.beginPath();
      c.arc(dp.size * 0.3, -dp.size * 0.3, dp.size * 0.35, 0, TAU);
      c.fill();
      c.restore();
    }

    // 被冲掉的泥块 / 奶油块
    for (var cq = 0; cq < chips.length; cq++) {
      var cc = chips[cq];
      if (cc.delay > 0) continue;
      var ca = 1 - Math.pow(cc.life / cc.max, 3);
      c.save();
      c.globalAlpha = clamp(ca, 0, 1);
      c.translate(cc.x, cc.y);
      c.rotate(cc.rot);
      c.fillStyle = cc.color;
      c.beginPath();
      c.ellipse(0, 0, cc.size * 1.25, cc.size * 0.85, 0, 0, TAU);
      c.fill();
      c.fillStyle = cc.cream ? 'rgba(255,255,255,0.75)' : 'rgba(255,236,200,0.28)';
      c.beginPath();
      c.ellipse(-cc.size * 0.35, -cc.size * 0.3, cc.size * 0.42, cc.size * 0.26, 0, 0, TAU);
      c.fill();
      c.restore();
    }

    // soap bubbles
    for (var b = 0; b < bubbles.length; b++) drawBubble(c, bubbles[b], t);

    // rings
    for (var r = 0; r < rings.length; r++) {
      var rg = rings[r], u = rg.life / rg.max;
      c.strokeStyle = 'rgba(' + rg.color + ',' + (0.85 * (1 - u)).toFixed(3) + ')';
      c.lineWidth = 2.4 * (1 - u) + 0.6;
      c.beginPath();
      c.arc(rg.x, rg.y, rg.r0 + (rg.r1 - rg.r0) * (1 - Math.pow(1 - u, 3)), 0, TAU);
      c.stroke();
    }

    // hint ring
    if (hintReg >= 0 && regionCenter[hintReg] && camera) {
      var hp = project(regionCenter[hintReg]);
      var pulse = 0.5 + 0.5 * Math.sin(t * 5);
      c.save();
      c.strokeStyle = 'rgba(255,255,255,' + (0.55 + 0.4 * pulse).toFixed(3) + ')';
      c.lineWidth = 3;
      c.setLineDash([6, 7]);
      c.lineDashOffset = -t * 30;
      c.beginPath();
      c.arc(hp.x, hp.y, 24 + 5 * pulse, 0, TAU);
      c.stroke();
      c.restore();
      c.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * pulse).toFixed(3) + ')';
      c.beginPath(); c.arc(hp.x, hp.y, 4, 0, TAU); c.fill();
    }

    // sparkles
    for (var s = 0; s < sparks.length; s++) {
      var sk = sparks[s];
      if (sk.delay > 0) continue;
      var v = sk.life / sk.max, sz = sk.s * Math.sin(Math.PI * v);
      drawStar(c, sk.x, sk.y, sz, sk.rot + v * 0.6, 'rgba(255,245,200,0.95)');
    }

    // texts
    for (var x = 0; x < texts.length; x++) {
      var tx = texts[x], w = tx.life / tx.max;
      var scl = w < 0.18 ? easeOutBack(w / 0.18) : 1;
      c.save();
      c.globalAlpha = w > 0.75 ? (1 - w) / 0.25 : 1;
      c.translate(tx.x, tx.y - w * 26);
      c.scale(scl, scl);
      c.font = '800 24px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 6;
      c.strokeStyle = 'rgba(255,255,255,0.95)';
      c.strokeText(tx.text, 0, 0);
      c.fillStyle = '#e48b5a';
      c.fillText(tx.text, 0, 0);
      c.restore();
    }
  }

  function drawBubble(c, b, t) {
    var a = b.life < 0.2 ? b.life / 0.2 : 1;
    var r = b.r * (1 + 0.04 * Math.sin(t * 6 + b.ph));
    c.save();
    c.globalAlpha = a;
    var g = c.createRadialGradient(b.x - r * 0.3, b.y - r * 0.35, r * 0.1, b.x, b.y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.75, 'rgba(225,245,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0.55)');
    c.fillStyle = g;
    c.beginPath(); c.arc(b.x, b.y, r, 0, TAU); c.fill();
    var hue = (b.hue + t * 40) % 360;
    c.lineWidth = 1.6;
    c.strokeStyle = 'hsla(' + hue.toFixed(0) + ',85%,78%,0.75)';
    c.beginPath(); c.arc(b.x, b.y, r - 0.8, -0.2, Math.PI * 0.8); c.stroke();
    c.strokeStyle = 'hsla(' + ((hue + 140) % 360).toFixed(0) + ',85%,80%,0.7)';
    c.beginPath(); c.arc(b.x, b.y, r - 0.8, Math.PI * 0.8, Math.PI * 1.8); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineWidth = Math.max(1.4, r * 0.16);
    c.lineCap = 'round';
    c.beginPath(); c.arc(b.x, b.y, r * 0.62, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
    c.restore();
  }

  function drawStar(c, x, y, s, rot, color) {
    if (s <= 0.2) return;
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.fillStyle = color;
    c.beginPath();
    for (var i = 0; i < 8; i++) {
      var rr = i % 2 ? s * 0.28 : s;
      var a = i * Math.PI / 4;
      c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
    c.restore();
  }

  // ------------------------------------------------------------ bath bar UI
  var bar = null;
  function setBar(mode) {
    bar = bar || document.getElementById('bathBar');
    if (stage) stage.classList.toggle('bp-bath', mode !== 'off');
    if (!bar) return;
    bar.classList.toggle('bp-on', mode !== 'off');
    bar.classList.toggle('bp-shower', mode === 'shower' || mode === 'gun');
    bar.classList.toggle('bp-gun', mode === 'gun');
  }
  function uiSoon(now_) { uiDirty = true; if (now_) timers.ui = 0; }

  function scrubProgress() {
    var s = 0;
    for (var i = 0; i < 8; i++) s += Math.min(1, work[i]);
    return s / 8;
  }

  function renderUI() {
    if (!active || !api) return;
    var text = document.getElementById('bathText'), prog = document.getElementById('bathProgress');
    var fill = document.getElementById('washFill'), btn = document.getElementById('rinse');
    if (!text || !prog || !fill || !btn) return;
    var count = 0;
    try { count = api.regions(); } catch (e) {}
    var muddy = mudCount() + mud.pending.length;
    // 进度条仍是“泡泡”（刷满再冲有额外心情）；清洁度单独写在后面，冲掉脏东西就往上涨
    var cleanNote = ' · 清洁 ' + cleanNow();
    if (phase === 'scrub') {
      var p = count >= 8 ? 1 : Math.min(0.99, scrubProgress());
      fill.style.width = (p * 100).toFixed(1) + '%';
      prog.textContent = '泡泡 ' + Math.round(p * 100) + '%' + cleanNote;
      if (count >= 8) {
        text.textContent = muddy ? '泡泡满满！还有 ' + muddy + ' 块脏脏，用水枪滋掉' : '泡泡满满！拿花洒冲一冲，会更开心';
        btn.disabled = false;
        btn.textContent = '拿起花洒冲澡';
        btn.classList.add('bp-ready');
      } else {
        var left = [];
        for (var r = 0; r < 8; r++) if (!regionDone[r]) left.push(r);
        var doneEarly = !muddy && wash.earned > 0;
        if (muddy) text.textContent = '冲掉 ' + muddy + ' 块脏脏，清洁度就会涨';
        else if (doneEarly) text.textContent = '身上干净啦！可以“洗好啦”，泡泡刷满会更开心';
        else if (hintReg >= 0) text.textContent = '还没刷到：' + (hintReg % 2 ? '右边' : '左边') + '的' + ROW_NAMES[hintReg >> 1];
        else if (count === 0) text.textContent = '点选或拖动右侧工具，花洒随时可用';
        else text.textContent = '再刷刷～还差 ' + left.length + ' 处，刷满会更开心';
        btn.disabled = false;
        btn.textContent = doneEarly ? '洗好啦' : '拿起花洒';
        btn.classList.toggle('bp-ready', doneEarly);
      }
    } else if (phase === 'shower') {
      var gunOn = tool.kind === 'gun';
      fill.style.width = (rinseProgress * 100).toFixed(1) + '%';
      prog.textContent = '冲掉 ' + Math.round(rinseProgress * 100) + '%' + cleanNote;
      text.textContent = gunOn
        ? (muddy ? '按住瞄准脏脏，滋滋滋～' : '高压水柱，几下就冲掉泡泡')
        : (muddy ? '冲掉 ' + muddy + ' 块脏脏，清洁度就会涨' : rinseProgress > 0.02 ? '继续冲～泡泡在往下滑' : '按住拖动花洒，把泡泡冲掉');
      btn.disabled = false;
      btn.textContent = count >= 8 ? '一键冲干净' : '洗好啦';
      if (count < 8) {
        prog.textContent = '泡泡 ' + count + ' / 8 处' + cleanNote;
        if (!muddy) text.textContent = '身上干净啦！点“洗好啦”结束，泡泡刷满再冲会更开心';
      }
      btn.classList.toggle('bp-ready', count < 8 && !muddy);
      if (rinseProgress > 0.5 && !timers.showerHalf) { timers.showerHalf = 1; say(pick(LINES.showerHalf)); }
    }
  }

  // ------------------------------------------------------------ session
  function resetSession() {
    for (var i = 0; i < 8; i++) { work[i] = 0; regionDone[i] = false; }
    for (var k = 0; k < puffs.length; k++) { puffs[k].mode = 3; puffs[k].life = Math.min(1, Math.max(0.2, puffs[k].life)); }
    press = null; hover = false;
    water.on = false; water.onBody = false; water.hit = null; water.region = -1;
    tool.kind = tl.pref; tool.hit = null; tool.held = false; tool.gone = false; tool.foamy = 0; tool.acc = 0; tool.vx = 0; tool.ang = 0; tool.pour = 0;
    rinseProgress = 0; foamTotal0 = 0; lastProgressAt = now();
    hintReg = lastHintReg = -1;
    timers.firstLine = 0; timers.showerHalf = 0;
  }

  function endSession() {
    var was = active;
    // 中途退出、取消、切到别的页面：已经冲掉的脏东西照样算清洁度
    var got = was ? washApply() : 0;
    if (got > 0 && !wash.quiet) setTimeout(function () { try { window.NaiwaHost && window.NaiwaHost.say('洗了一会儿，清洁度 +' + got + '～'); } catch (e) {} }, 30);
    onUp();
    active = false;
    phase = 'idle';
    room.want = false;
    try { roomSync(); } catch (e) {}
    press = null; hover = false; water.on = false; water.onBody = false;
    A.silence();
    for (var k = 0; k < puffs.length; k++) if (puffs[k].mode !== 2) { puffs[k].mode = 3; puffs[k].life = Math.min(1, Math.max(0.25, puffs[k].life)); }
    setBar('off');
    var btn = document.getElementById('rinse');
    if (btn && was) { btn.textContent = '冲干净'; btn.classList.remove('bp-ready'); }
    kick();
  }

  function fail(e) {
    broken = true;
    active = false;
    room.want = false; room.on = false; room.steam.length = 0;
    try { if (tl.root) tl.root.visible = false; if (tl.water) tl.water.count = 0; tl.drops.length = 0; if (tl.beam) tl.beam.visible = false; } catch (x) {}
    try { if (room.veil) room.veil.classList.remove('on'); } catch (x) {}
    try { console.warn('[bath-plus] disabled:', e); } catch (x) {}
    try { A.silence(); } catch (x) {}
    try { if (foamMesh) { foamMesh.count = 0; } puffs.length = 0; } catch (x) {}
    try { if (g2) g2.clearRect(0, 0, fx.width, fx.height); } catch (x) {}
    try { setBar('off'); } catch (x) {}
    try {
      var btn = document.getElementById('rinse');
      if (btn) { btn.textContent = '冲干净'; btn.classList.remove('bp-ready'); }
      var n = api && api.regions ? api.regions() : 0;
      if (btn) btn.disabled = n < 8;
      var text = document.getElementById('bathText');
      if (text) text.textContent = n >= 8 ? '泡泡搓好啦，冲一冲就完成' : '在奶蛙身上来回搓泡泡';
      var prog = document.getElementById('bathProgress');
      if (prog) prog.textContent = n + ' / 8';
    } catch (x) {}
  }
  function guard(fn) { return function (e) { if (broken) return; try { fn(e); } catch (err) { fail(err); } }; }

  // ------------------------------------------------------------ 3D 浴室场景 + 3D 洗浴工具（1.2）
  // 配色跟小窝一个调子（米白、鼠尾草绿、原木）。以后做“浴室主题皮肤”只需要换这一组颜色。
  var ROOM = {
    bg: '#efe9da', paint: '#f2ecdf', tile: '#e2e9dd', grout: '#f8f5ec', band: '#9db8a0',
    wood: '#c9a77c', woodDark: '#a98862', floor: '#dccaa9', tub: '#f7f4ec', rim: '#9db8a0', water: '#bfe0df',
    cream: '#f4eede', sage: '#a9c2ab', clay: '#d7a688', amber: '#c58f55', leaf: '#7da37f', leaf2: '#93b48f', pot: '#d6b597',
    duck: '#f6c945', beak: '#ee8a3a', chrome: '#eef2f0', rug: '#d3dfca', rug2: '#e2ead9'
  };
  var room = { group: null, on: false, want: false, busy: false, ducks: [], hooked: null, saved: [], t: 0, veil: null, bgColor: null, bgSaved: null, fogSaved: null, steam: [], steamAt: 0 };
  var cam = { mix: 0, barF: 0.2, applied: false, gp: null, gq: null, zp: null, zq: null, last: null, tgt: null };
  var tl = { root: null, items: {}, order: ['brush', 'sponge', 'shower', 'gun'], water: null, drops: [], acc: 0, show: 0, pref: 'brush', beam: null, dockK: 1, gap: 84 };
  var tm = null, G3 = null, MATS = {}, HOSE_N = 26, WATER_MAX = 460;
  // 刷子在工具架上的姿势：[右, 上, 朝镜头, 手柄倾斜, 上移, 右移, 大小] —— 刷毛朝外、手柄斜向右上
  var BRUSH_RACK = [0.45, -0.35, -0.7, 0.6, -0.01, -0.03, 42];

  function M(color, rough, metal) {
    var k = color + '|' + (rough == null ? '' : rough) + '|' + (metal || '');
    return MATS[k] || (MATS[k] = new T.MeshStandardMaterial({ color: color, roughness: rough == null ? 0.8 : rough, metalness: metal || 0 }));
  }
  function geos() { return G3 || (G3 = { sphere: new T.SphereGeometry(1, 20, 14), box: new T.BoxGeometry(1, 1, 1), cyl: new T.CylinderGeometry(1, 1, 1, 36), disc: new T.CircleGeometry(1, 32), plane: new T.PlaneGeometry(1, 1) }); }
  function put(parent, geo, m, p, s, r) {
    var o = new T.Mesh(geo, typeof m === 'string' ? M(m) : m);
    o.position.set(p[0], p[1], p[2]); if (s) o.scale.set(s[0], s[1], s[2]); if (r) o.rotation.set(r[0], r[1], r[2]);
    parent.add(o); return o;
  }
  function canvasTex(w, h, draw, repeat) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var tex = new T.CanvasTexture(c);
    if (repeat) { tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  function seeded(seed) { var s = seed; return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

  function wallTexture() {   // 16 x 8 世界单位，64px / 单位：上半刷漆、下半小方砖
    return canvasTex(1024, 512, function (g, w, h) {
      var rnd = seeded(7), tileTop = h - 186, i, j;
      g.fillStyle = ROOM.paint; g.fillRect(0, 0, w, h);
      var lg = g.createLinearGradient(0, 0, 0, tileTop); lg.addColorStop(0, 'rgba(120,100,70,.08)'); lg.addColorStop(1, 'rgba(120,100,70,0)');
      g.fillStyle = lg; g.fillRect(0, 0, w, tileTop);
      var rg = g.createRadialGradient(650, 170, 20, 650, 170, 400); rg.addColorStop(0, 'rgba(255,251,238,.7)'); rg.addColorStop(1, 'rgba(255,251,238,0)');
      g.fillStyle = rg; g.fillRect(0, 0, w, tileTop);
      g.fillStyle = ROOM.grout; g.fillRect(0, tileTop, w, h - tileTop);
      for (j = 0; j < 6; j++) for (i = 0; i < 32; i++) {
        var x = i * 32, y = tileTop + 6 + j * 30;
        g.fillStyle = ROOM.tile; g.fillRect(x + 1, y + 1, 30, 28);
        var v = rnd();
        g.fillStyle = v > 0.5 ? 'rgba(255,255,255,' + ((v - 0.5) * 0.22).toFixed(3) + ')' : 'rgba(96,120,100,' + ((0.5 - v) * 0.16).toFixed(3) + ')';
        g.fillRect(x + 1, y + 1, 30, 28);
        g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 2, y + 2, 28, 2);
      }
      g.fillStyle = ROOM.band; g.fillRect(0, tileTop - 4, w, 10);
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, tileTop - 4, w, 2);
      var fg = g.createLinearGradient(0, h - 60, 0, h); fg.addColorStop(0, 'rgba(70,60,45,0)'); fg.addColorStop(1, 'rgba(70,60,45,.2)');
      g.fillStyle = fg; g.fillRect(0, h - 60, w, 60);
      var sg = g.createLinearGradient(0, 0, w, 0); sg.addColorStop(0, 'rgba(90,80,60,.14)'); sg.addColorStop(0.25, 'rgba(90,80,60,0)'); sg.addColorStop(0.8, 'rgba(90,80,60,0)'); sg.addColorStop(1, 'rgba(90,80,60,.1)');
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
    });
  }
  function floorTexture() {  // 浅色木地板，4 条板 / 贴图
    return canvasTex(512, 512, function (g, w, h) {
      var rnd = seeded(21), i, k;
      for (i = 0; i < 4; i++) {
        g.fillStyle = ROOM.floor; g.fillRect(i * 128, 0, 128, h);
        var v = rnd();
        g.fillStyle = v > 0.5 ? 'rgba(255,255,255,' + ((v - 0.5) * 0.2).toFixed(3) + ')' : 'rgba(110,80,50,' + ((0.5 - v) * 0.16).toFixed(3) + ')';
        g.fillRect(i * 128, 0, 128, h);
        g.strokeStyle = 'rgba(120,90,60,.10)'; g.lineWidth = 1;
        for (k = 0; k < 5; k++) { var gx = i * 128 + 12 + rnd() * 104; g.beginPath(); g.moveTo(gx, 0); g.bezierCurveTo(gx + 6, h * 0.3, gx - 6, h * 0.7, gx, h); g.stroke(); }
        g.fillStyle = 'rgba(105,78,52,.34)'; g.fillRect(i * 128, 0, 2, h);
        g.fillRect(i * 128, Math.floor(rnd() * h), 128, 2);
      }
    }, [6, 6]);
  }
  function glassTexture() {  // 磨砂玻璃：窗外的树影糊成一片
    return canvasTex(256, 256, function (g, w, h) {
      var rnd = seeded(5), lg = g.createLinearGradient(0, 0, 0, h);
      lg.addColorStop(0, '#e6f0ee'); lg.addColorStop(1, '#e9f0df'); g.fillStyle = lg; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 16; i++) {
        var x = rnd() * w, y = 70 + rnd() * 190, r = 36 + rnd() * 60, green = i % 4 !== 0;
        var rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, green ? 'rgba(142,180,134,.5)' : 'rgba(255,253,240,.8)'); rg.addColorStop(1, green ? 'rgba(142,180,134,0)' : 'rgba(255,253,240,0)');
        g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
  }
  function shadowTexture() {
    return canvasTex(128, 128, function (g) {
      var rg = g.createRadialGradient(64, 64, 4, 64, 64, 64); rg.addColorStop(0, 'rgba(60,48,34,.36)'); rg.addColorStop(0.6, 'rgba(60,48,34,.16)'); rg.addColorStop(1, 'rgba(60,48,34,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    });
  }

  function buildRoom() {
    // 0.10.136：优先用手绘浴室（assets/room/bathroom.js）；它不可用时才搭下面这间原来的浴室
    var hand = null;
    try { hand = window.NaiwaBathroom && window.NaiwaBathroom.build ? window.NaiwaBathroom.build(T) : null; } catch (e) { hand = null; try { console.warn('[bath-plus] hand-drawn bathroom failed:', e); } catch (x) {} }
    if (hand && hand.group) {
      hand.group.name = 'Bath room'; hand.group.visible = false;
      for (var hd = 0; hd < hand.ducks.length; hd++) room.ducks.push(hand.ducks[hd]);
      room.bgColor = new T.Color(hand.bg || ROOM.bg);
      room.group = hand.group;
      room.hand = true;
      return;
    }
    var G = new T.Group(), q = geos(); G.name = 'Bath room'; G.visible = false;
    var sm = new T.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
    function shadow(x, z, rx, rz, y) { var o = put(G, q.plane, sm, [x, y || 0.03, z], [rx * 2, rz * 2, 1], [-Math.PI / 2, 0, 0]); o.renderOrder = 1; return o; }
    // 墙 + 地
    put(G, q.plane, M(ROOM.paint, 0.95), [0, 8, -3.24], [44, 22, 1]);
    put(G, q.plane, new T.MeshStandardMaterial({ map: wallTexture(), roughness: 0.7 }), [0, 4, -3.2], [16, 8, 1]);
    put(G, q.plane, new T.MeshStandardMaterial({ map: floorTexture(), roughness: 0.62 }), [0, 0, 4], [24, 24, 1], [-Math.PI / 2, 0, 0]);
    put(G, q.box, ROOM.wood, [0, 0.1, -3.15], [16, 0.2, 0.08]);
    // 木框磨砂窗
    var win = new T.Group(); win.position.set(2.4, 4.85, -3.16); G.add(win);
    put(win, q.plane, new T.MeshBasicMaterial({ map: glassTexture() }), [0, 0, 0], [1.7, 2.1, 1]);
    put(win, q.box, ROOM.wood, [0, 1.1, 0.04], [1.94, 0.13, 0.12]); put(win, q.box, ROOM.wood, [0, -1.1, 0.04], [1.94, 0.13, 0.12]);
    put(win, q.box, ROOM.wood, [-0.91, 0, 0.04], [0.13, 2.3, 0.12]); put(win, q.box, ROOM.wood, [0.91, 0, 0.04], [0.13, 2.3, 0.12]);
    put(win, q.box, ROOM.wood, [0, 0, 0.03], [0.06, 2.1, 0.07]); put(win, q.box, ROOM.wood, [0, 0.25, 0.03], [1.7, 0.06, 0.07]);
    put(win, q.box, ROOM.woodDark, [0, -1.21, 0.14], [2.14, 0.09, 0.34]);
    // 置物架：琥珀瓶、按压瓶、小罐、卷毛巾
    put(G, q.box, ROOM.wood, [-2.4, 4.55, -2.97], [1.7, 0.08, 0.42]);
    put(G, q.box, ROOM.woodDark, [-3.05, 4.42, -3.05], [0.07, 0.22, 0.26]); put(G, q.box, ROOM.woodDark, [-1.75, 4.42, -3.05], [0.07, 0.22, 0.26]);
    put(G, q.cyl, M(ROOM.amber, 0.3), [-3.0, 4.83, -2.97], [0.12, 0.48, 0.12]); put(G, q.cyl, M('#3d3a36', 0.5), [-3.0, 5.11, -2.97], [0.06, 0.09, 0.06]);
    put(G, q.cyl, M(ROOM.cream, 0.35), [-2.62, 4.79, -2.97], [0.13, 0.4, 0.13]); put(G, q.cyl, M('#3d3a36', 0.5), [-2.62, 5.05, -2.97], [0.022, 0.14, 0.022]); put(G, q.box, M('#3d3a36', 0.5), [-2.57, 5.12, -2.97], [0.14, 0.03, 0.04]);
    put(G, q.cyl, M(ROOM.sage, 0.45), [-2.22, 4.72, -2.97], [0.16, 0.26, 0.16]); put(G, q.cyl, ROOM.wood, [-2.22, 4.87, -2.97], [0.17, 0.04, 0.17]);
    put(G, q.cyl, ROOM.cream, [-1.83, 4.72, -2.95], [0.13, 0.36, 0.13], [Math.PI / 2, 0, 0]);
    // 挂毛巾
    put(G, q.cyl, ROOM.woodDark, [-2.4, 3.78, -3.02], [0.03, 1.5, 0.03], [0, 0, Math.PI / 2]);
    put(G, q.box, ROOM.sage, [-2.55, 3.22, -3.0], [0.78, 1.1, 0.06]); put(G, q.box, ROOM.cream, [-2.55, 2.86, -2.995], [0.78, 0.07, 0.065]); put(G, q.box, ROOM.cream, [-2.55, 2.98, -2.995], [0.78, 0.03, 0.065]);
    // 小木凳 + 叠毛巾
    var stool = new T.Group(); stool.position.set(-2.55, 0, -0.9); G.add(stool);
    put(stool, q.cyl, ROOM.wood, [0, 0.7, 0], [0.52, 0.09, 0.52]);
    for (var s = 0; s < 3; s++) put(stool, q.cyl, ROOM.woodDark, [Math.cos(s * 2.1 + 0.5) * 0.34, 0.33, Math.sin(s * 2.1 + 0.5) * 0.34], [0.045, 0.66, 0.045], [Math.sin(s * 2.1 + 0.5) * 0.12, 0, -Math.cos(s * 2.1 + 0.5) * 0.12]);
    [ROOM.cream, ROOM.sage, ROOM.clay].forEach(function (c, i) { put(stool, q.box, c, [0, 0.82 + i * 0.14, 0], [0.72 - i * 0.05, 0.13, 0.52 - i * 0.04], [0, 0.1 - i * 0.09, 0]); });
    shadow(-2.55, -0.9, 0.75, 0.6);
    // 盆栽
    var plant = new T.Group(); plant.position.set(2.8, 0, -1.6); G.add(plant);
    put(plant, new T.CylinderGeometry(0.4, 0.3, 0.62, 28), M(ROOM.pot, 0.7), [0, 0.31, 0]);
    put(plant, q.cyl, M('#5d4a3a', 0.9), [0, 0.6, 0], [0.36, 0.04, 0.36]);
    for (var p = 0; p < 9; p++) { var a = p * 2.4, hgt = 0.95 + (p % 4) * 0.28; put(plant, q.sphere, p % 2 ? ROOM.leaf : ROOM.leaf2, [Math.cos(a) * 0.3, hgt, Math.sin(a) * 0.24], [0.26, 0.42, 0.06], [Math.sin(a) * 0.4, -a, Math.cos(a) * -0.7]); }
    shadow(2.8, -1.6, 0.7, 0.55);
    // 圆地毯 + 浴盆（盆的尺寸与原来一致，盆里的泡泡照常落进来）
    put(G, q.cyl, M(ROOM.rug, 0.95), [0, 0.012, 0.1], [2.25, 0.02, 2.0]); put(G, q.cyl, M(ROOM.rug2, 0.95), [0, 0.018, 0.1], [2.05, 0.02, 1.8]);
    shadow(0, 0.1, 2.0, 1.75, 0.034);
    put(G, q.cyl, M(ROOM.tub, 0.32), [0, 0.19, 0], [1.5, 0.3, 1.5]);
    put(G, new T.TorusGeometry(1.48, 0.1, 12, 64), M(ROOM.rim, 0.4), [0, 0.35, 0], null, [Math.PI / 2, 0, 0]);
    put(G, q.cyl, M(ROOM.water, 0.1), [0, 0.25, 0], [1.39, 0.026, 1.39]);
    for (var b = 0; b < 7; b++) { var ba = Math.PI * (1.02 + b * 0.16), br = 0.08 + (b % 3) * 0.045; put(G, q.sphere, M('#ffffff', 0.45), [Math.cos(ba) * 1.22, 0.3, Math.sin(ba) * 1.22], [br, br * 0.8, br]); }
    // 小黄鸭（可以戳）
    [[0.82, 1], [-0.98, 0.78]].forEach(function (d, i) {
      var duck = new T.Group(), k = d[1], dm = M(ROOM.duck, 0.38);
      put(duck, q.sphere, dm, [0, 0, 0], [0.2 * k, 0.16 * k, 0.25 * k]);
      put(duck, q.sphere, dm, [0, 0.2 * k, 0.12 * k], [0.13 * k, 0.13 * k, 0.13 * k]);
      put(duck, q.sphere, M(ROOM.beak, 0.5), [0, 0.18 * k, 0.25 * k], [0.06 * k, 0.03 * k, 0.07 * k]);
      put(duck, q.sphere, dm, [0, 0.08 * k, -0.22 * k], [0.07 * k, 0.07 * k, 0.09 * k]);
      put(duck, q.sphere, '#33302c', [0.06 * k, 0.25 * k, 0.21 * k], [0.02 * k, 0.02 * k, 0.02 * k]);
      put(duck, q.sphere, '#33302c', [-0.06 * k, 0.25 * k, 0.21 * k], [0.02 * k, 0.02 * k, 0.02 * k]);
      G.add(duck);
      room.ducks.push({ g: duck, a: d[0], hop: 0, ph: i * 2.1, k: k });
    });
    room.bgColor = new T.Color(ROOM.bg);
    room.group = G;
  }

  // ---------------- 3D 工具：刷子 / 海绵 / 花洒。局部坐标：原点=接触面中心，+Z=离开身体，+Y=手柄方向
  function buildTools() {
    var R = new T.Group(), q = geos(), i; R.name = 'Bath tools'; R.visible = false;
    tm = { right: new T.Vector3(), up: new T.Vector3(), back: new T.Vector3(), dock: new T.Vector3(), P: new T.Vector3(), Z: new T.Vector3(), toCam: new T.Vector3(), e: new T.Vector3(), f: new T.Vector3(), dir: new T.Vector3(), tx: new T.Vector3(), ty: new T.Vector3(), head: new T.Vector3(), q: new T.Quaternion(), q2: new T.Quaternion(), m: new T.Matrix4(), s: new T.Vector3(), v: new T.Vector3(), h0: new T.Vector3(), h1: new T.Vector3(), h2: new T.Vector3(), h3: new T.Vector3(), ha: new T.Vector3(), hb: new T.Vector3(), hd: new T.Vector3() };
    var wood = M('#c79a6b', 0.55), cream = M('#f7efdc', 0.9), white = M(ROOM.chrome, 0.22, 0.15), sage = M(ROOM.band, 0.5);
    // 刷子
    var brush = new T.Group();
    put(brush, q.cyl, cream, [0, 0, 0.1], [0.33, 0.2, 0.21], [Math.PI / 2, 0, 0]);
    for (i = 0; i < 15; i++) put(brush, q.sphere, M('#eadcbd', 0.95), [-0.24 + (i % 5) * 0.12, -0.12 + Math.floor(i / 5) * 0.12, 0.012], [0.05, 0.05, 0.035]);
    put(brush, q.sphere, wood, [0, 0, 0.23], [0.39, 0.26, 0.095]);
    put(brush, q.cyl, wood, [0, 0.62, 0.27], [0.06, 0.8, 0.06], [0.06, 0, 0]);
    put(brush, q.sphere, wood, [0, 1.03, 0.295], [0.085, 0.085, 0.085]);
    put(brush, new T.TorusGeometry(0.075, 0.016, 8, 20), M('#efe4cb', 0.9), [0, 1.16, 0.295]);
    var bf = new T.Group(); brush.add(bf);
    [[-0.3, 0.1, 0.1, 0.1], [0.28, -0.12, 0.12, 0.085], [0.05, 0.2, 0.1, 0.075], [-0.12, -0.2, 0.09, 0.09], [0.32, 0.12, 0.08, 0.07]].forEach(function (v) { put(bf, q.sphere, M('#ffffff', 0.4), [v[0], v[1], v[2]], [v[3], v[3] * 0.85, v[3]]); });
    // 海绵
    var sponge = new T.Group();
    put(sponge, q.sphere, M('#f7f1e3', 0.95), [0, 0, 0.075], [0.36, 0.27, 0.09]);
    put(sponge, q.sphere, M('#f3c75a', 0.9), [0, 0, 0.2], [0.37, 0.28, 0.15]);
    [[-0.18, 0.1], [0.02, 0.15], [0.2, 0.06], [-0.1, -0.06], [0.1, -0.1], [-0.24, -0.08], [0.24, -0.1], [0, 0.02]].forEach(function (v) { put(sponge, q.sphere, M('#dba93a', 0.95), [v[0], v[1], 0.34 - (v[0] * v[0] + v[1] * v[1]) * 0.55], [0.032, 0.032, 0.014]); });
    var sf = new T.Group(); sponge.add(sf);
    [[-0.3, 0.12, 0.1, 0.1], [0.3, -0.1, 0.1, 0.09], [0.02, -0.24, 0.1, 0.08]].forEach(function (v) { put(sf, q.sphere, M('#ffffff', 0.4), [v[0], v[1], v[2]], [v[3], v[3] * 0.85, v[3]]); });
    // 花洒：出水面朝 -Z
    var shower = new T.Group();
    put(shower, q.cyl, white, [0, 0, 0.09], [0.3, 0.15, 0.3], [Math.PI / 2, 0, 0]);
    put(shower, q.cyl, sage, [0, 0, 0.012], [0.315, 0.035, 0.315], [Math.PI / 2, 0, 0]);
    put(shower, q.cyl, M('#dfe7e4', 0.3), [0, 0, -0.008], [0.25, 0.02, 0.25], [Math.PI / 2, 0, 0]);
    for (i = 0; i < 19; i++) { var rr = i === 0 ? 0 : i < 7 ? 0.1 : 0.19, an = i < 7 ? i * Math.PI / 3 : i * Math.PI / 6; put(shower, q.sphere, M('#8fa49e', 0.5), [Math.cos(an) * rr, Math.sin(an) * rr, -0.02], [0.018, 0.018, 0.012]); }
    put(shower, q.sphere, white, [0, -0.1, 0.2], [0.15, 0.17, 0.15]);
    put(shower, q.cyl, white, [0, -0.52, 0.36], [0.07, 0.8, 0.07], [-0.39, 0, 0]);
    put(shower, q.cyl, sage, [0, -0.64, 0.41], [0.08, 0.34, 0.08], [-0.39, 0, 0]);
    tl.hose = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 8), M('#d8e1dd', 0.4, 0.1), HOSE_N);
    tl.hose.count = 0; tl.hose.frustumCulled = false;
    tl.hose.instanceMatrix.setUsage(T.DynamicDrawUsage);
    R.add(tl.hose);
    // 高压水枪：玩具感的黄色枪身 + 透明水箱 + 长喷管。原点=喷嘴，水柱朝 -Z，+Y 向上
    var gun = new T.Group(), sunny = M('#f3c75a', 0.42), chrome = M('#e7eeec', 0.22, 0.35);
    put(gun, new T.TorusGeometry(0.052, 0.022, 10, 24), M('#ee8a3a', 0.45), [0, 0, 0.02]);
    put(gun, q.cyl, chrome, [0, 0, 0.4], [0.042, 0.74, 0.042], [Math.PI / 2, 0, 0]);
    put(gun, q.cyl, sage, [0, 0, 0.18], [0.058, 0.07, 0.058], [Math.PI / 2, 0, 0]);
    put(gun, q.cyl, sage, [0, 0, 0.62], [0.058, 0.07, 0.058], [Math.PI / 2, 0, 0]);
    put(gun, q.sphere, sunny, [0, 0.02, 0.98], [0.17, 0.19, 0.33]);
    put(gun, q.sphere, M('#fff3cf', 0.6), [0, -0.05, 0.98], [0.172, 0.12, 0.3]);
    put(gun, q.sphere, new T.MeshStandardMaterial({ color: '#9fd7ef', roughness: 0.12, metalness: 0, transparent: true, opacity: 0.78 }), [0, 0.25, 1.02], [0.15, 0.13, 0.19]);
    put(gun, q.sphere, M('#ffffff', 0.3), [0.05, 0.31, 0.96], [0.04, 0.025, 0.05]);
    put(gun, q.cyl, sage, [0, 0.38, 1.02], [0.05, 0.05, 0.05]);
    put(gun, q.cyl, M(ROOM.band, 0.55), [0, -0.31, 1.13], [0.072, 0.44, 0.08], [0.32, 0, 0]);
    put(gun, q.box, M('#ee8a3a', 0.5), [0, -0.17, 0.9], [0.05, 0.13, 0.05], [0.25, 0, 0]);
    put(gun, q.cyl, M('#ffffff', 0.4), [0.172, 0.05, 0.92], [0.06, 0.012, 0.06], [0, 0, Math.PI / 2]);
    put(gun, q.box, M('#e06a4f', 0.5), [0.181, 0.07, 0.92], [0.004, 0.05, 0.008], [0.6, 0, 0]);
    // 水柱的“芯”：一根闪动的半透明细柱，让高压感更明显
    tl.beam = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 10, 1, true), new T.MeshBasicMaterial({ color: '#eaf8ff', transparent: true, opacity: 0.5, depthWrite: false }));
    tl.beam.visible = false; tl.beam.frustumCulled = false; tl.beam.renderOrder = 3; tl.beam.name = 'Bath gun jet';
    R.add(tl.beam);
    [['brush', brush, bf], ['sponge', sponge, sf], ['shower', shower, null], ['gun', gun, null]].forEach(function (d, n) {
      var plate = new T.Mesh(q.disc, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }));
      R.add(plate); R.add(d[1]);
      tl.items[d[0]] = { kind: d[0], g: d[1], foam: d[2], plate: plate, slot: n, s: 0.001, pk: 0, wig: 0, sx: 0, sy: 0, inited: false };
    });
    // 水滴
    tl.water = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), new T.MeshBasicMaterial({ color: '#dff3fb', transparent: true, opacity: 0.82, depthWrite: false }), WATER_MAX);
    tl.water.count = 0; tl.water.frustumCulled = false; tl.water.renderOrder = 3; tl.water.name = 'Bath water';
    tl.water.instanceMatrix.setUsage(T.DynamicDrawUsage);
    tl.root = R;
    if (room.hand) outlineTools();
  }
  // 手绘浴室里给四件工具加上同款深棕描边（反面外扩的墨线，跟着工具一起动）
  function outlineTools() {
    var ink = new T.MeshBasicMaterial({ color: 0x3d2b1f, side: T.BackSide }), t = 0.022;
    Object.keys(tl.items).forEach(function (k) {
      var list = [];
      tl.items[k].g.traverse(function (o) { if (o.isMesh && !o.isInstancedMesh && !(o.material && o.material.transparent)) list.push(o); });
      list.forEach(function (o) {
        var ty = o.geometry.type, s = o.scale, h = new T.Mesh(o.geometry, ink);
        var tt = Math.min(t, 0.3 * Math.min(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)));   // 小零件（刷毛、喷孔）描边细一点
        if (ty === 'SphereGeometry') h.scale.set(s.x + tt, s.y + tt, s.z + tt);
        else if (ty === 'CylinderGeometry') h.scale.set(s.x + tt, s.y + 2 * tt, s.z + tt);
        else if (ty === 'BoxGeometry') h.scale.set(s.x + 2 * tt, s.y + 2 * tt, s.z + 2 * tt);
        else return;
        h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.name = 'Bath tool outline';
        o.parent.add(h);
      });
    });
  }

  // 新版界面里 HUD 浮在 3D 画面上方：量出它占了画面顶部多少，镜头和工具架都让开
  function measureTop() {
    try {
      if (!document.documentElement.classList.contains('k-theme')) return 0;
      var sr = stage.getBoundingClientRect(), bottom = sr.top;
      // 矮屏时说话气泡挪到了左边（k-bath-side），不再占奶蛙头顶的空间，就不算它
      var sels = ['.topbar', '.care-status', '#speech'];   // 0.10.149：台词一直在顶部纸面里，洗澡取景都算上它
      sels.forEach(function (sel) {
        var el = document.querySelector(sel);
        if (!el) return;
        var r = el.getBoundingClientRect(), cs = getComputedStyle(el);
        if (r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none') bottom = Math.max(bottom, r.bottom);
      });
      return clamp((bottom - sr.top + 10) / sr.height, 0, 0.32);
    } catch (e) { return 0; }
  }
  function measureBar() {
    try {
      var b = document.getElementById('bathBar'), sr = stage.getBoundingClientRect(), br = b.getBoundingClientRect();
      if (!br.height || !sr.height) return 0.2;
      return clamp((sr.bottom - br.top) / sr.height, 0, 0.42);
    } catch (e) { return 0.2; }
  }
  // 洗澡时把镜头推近：奶蛙占满画面，脚下的盆刚好露在操作栏上方
  function camFrame(dt) {
    if (!camera) return;
    if (!cam.gp) { cam.gp = new T.Vector3(); cam.gq = new T.Quaternion(); cam.zp = new T.Vector3(); cam.zq = new T.Quaternion(); cam.last = new T.Vector3(1e9, 0, 0); cam.tgt = new T.Vector3(); }
    if (camera.position.distanceToSquared(cam.last) > 1e-9) { cam.gp.copy(camera.position); cam.gq.copy(camera.quaternion); }
    var goal = room.on ? 1 : 0;
    cam.mix += (goal - cam.mix) * (1 - Math.exp(-dt * 7));
    if (Math.abs(goal - cam.mix) < 0.002) cam.mix = goal;
    if (cam.mix <= 0) {
      if (cam.applied) { camera.position.copy(cam.gp); camera.quaternion.copy(cam.gq); camera.updateMatrixWorld(); cam.applied = false; cam.last.set(1e9, 0, 0); }
      return;
    }
    var tanH = Math.tan(camera.fov * Math.PI / 360), free = Math.max(0.35, 1 - cam.barF - (cam.topF || 0));
    var d = Math.max(7.5, 3.7 / (2 * tanH * camera.aspect), 5.0 / (2 * tanH * free));
    d = Math.min(d, cam.gp.length());
    var half = tanH * d, ty = 0.22 + half * (1 - 2 * cam.barF);
    var bx = model ? model.position.x : 0, bz = model ? model.position.z : 0;
    cam.tgt.set(bx, ty, bz);
    cam.zp.set(bx + Math.sin(0.1) * d, ty + d * 0.1, bz + Math.cos(0.1) * d);
    tv.m.lookAt(cam.zp, cam.tgt, tv.up);
    cam.zq.setFromRotationMatrix(tv.m);
    var e = cam.mix * cam.mix * (3 - 2 * cam.mix);
    camera.position.lerpVectors(cam.gp, cam.zp, e);
    camera.quaternion.copy(cam.gq).slerp(cam.zq, e);
    camera.updateMatrixWorld();
    cam.last.copy(camera.position);
    cam.applied = true;
  }

  function s2w(sx, sy, dist, rc, sr, out) {
    ndc.set((sx + sr.left - rc.left) / rc.width * 2 - 1, -((sy + sr.top - rc.top) / rc.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return out.copy(ray.ray.origin).addScaledVector(ray.ray.direction, dist);
  }
  function basisQuat(z, tilt, out) {
    var y = tm.e.copy(tm.up).multiplyScalar(Math.cos(tilt)).addScaledVector(tm.right, Math.sin(tilt));
    y.addScaledVector(z, -y.dot(z)).normalize();
    tm.f.crossVectors(y, z).normalize();
    tm.m.makeBasis(tm.f, y, z);
    return out.setFromRotationMatrix(tm.m);
  }
  function toolLocked(kind) {
    return phase !== 'scrub' && phase !== 'shower';
  }
  function toolFrame(dt) {
    if (!tl.root || !camera || !sceneEl) return;
    var goal = active && room.on && !tool.gone && (phase === 'scrub' || phase === 'shower' || phase === 'rinsing') ? 1 : 0;
    tl.show += (goal - tl.show) * (1 - Math.exp(-dt * 9));
    if (tl.show < 0.01) { tl.root.visible = false; if (tl.hose) tl.hose.count = 0; return; }
    tl.root.visible = true;
    var rc = sceneEl.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    if (!rc.width || !rc.height) return;
    var tanH = Math.tan(camera.fov * Math.PI / 360), t = now() / 1000;
    camera.matrixWorld.extractBasis(tm.right, tm.up, tm.back);
    var dockDist = 4.2, dockPx = 2 * tanH * dockDist / rc.height;
    var bx = model ? model.position.x : 0, by = model ? model.position.y : 0, bz = model ? model.position.z : 0;
    tm.head.set(bx, by + 4.5, bz + 0.25);
    var speedK = clamp(Math.abs(tool.vx) / 500, 0, 1);
    // 四件工具竖排在右侧；矮屏自动收紧间距并缩小托盘
    var topPx = (cam.topF || 0) * H;
    var freeH = H * (1 - cam.barF) - topPx - 66 - 46;
    tl.gap = clamp(freeH / (tl.order.length - 1), 52, 84);
    tl.dockK = clamp(tl.gap / 84, 0.68, 1);
    var muddy = mudCount() > 0;
    for (var i = 0; i < tl.order.length; i++) {
      var it = tl.items[tl.order[i]], sel = it.kind === tool.kind, locked = toolLocked(it.kind);
      var held = sel && tool.held && !locked, pour = it.kind === 'shower' && phase === 'rinsing';
      it.sx = W - 46 * (0.4 + 0.6 * tl.dockK); it.sy = topPx + 66 * (0.5 + 0.5 * tl.dockK) + i * tl.gap;
      s2w(it.sx, it.sy, dockDist, rc, sr, tm.dock);
      var plateGoal = phase === 'rinsing' ? 0 : 1;
      it.pk += (plateGoal - it.pk) * (1 - Math.exp(-dt * 10));
      if (it.wig > 0) it.wig = Math.max(0, it.wig - dt * 3);
      var ready = !locked && !sel && ((it.kind === 'shower' && phase === 'scrub' && !muddy) || (it.kind === 'gun' && muddy));
      it.plate.position.copy(tm.dock).addScaledVector(tm.back, -0.14);
      it.plate.quaternion.copy(camera.quaternion);
      it.plate.scale.setScalar(Math.max(0.0001, 36 * tl.dockK * dockPx * tl.show * it.pk * (ready ? 1 + 0.07 * Math.sin(t * 6) : 1)));
      it.plate.material.opacity = sel && !locked ? 0.92 : locked ? 0.3 : 0.62;
      it.plate.material.color.set(sel && !locked ? (it.kind === 'gun' ? '#d8eef6' : '#dcebd9') : ready ? '#fff3cf' : '#ffffff');
      var P = tm.P, Z = tm.Z, tilt = 0, S = 1;
      if (pour) {
        // 收尾淋头：花洒停在头顶右上方、画面之内，喷头对准头顶，手柄斜向右下
        var hp = project(tm.head);
        s2w(clamp(hp.x + 86, 70, W - 64), clamp(hp.y - 50, 66, H * 0.45), Math.max(3, camera.position.distanceTo(tm.head) - 1.05), rc, sr, P);
        Z.copy(P).sub(tm.head).normalize();
        tilt = -0.55;
      } else if (held && tool.hit) {
        var h = tool.hit;
        tm.toCam.copy(camera.position).sub(h.p).normalize();
        if (it.kind === 'shower') {
          P.copy(h.p).addScaledVector(tm.toCam, 1.2).addScaledVector(tm.up, 0.8);
          Z.copy(P).sub(h.p).normalize(); tilt = tool.ang * 0.5;
        } else if (it.kind === 'gun') {
          // 水枪离得更远、偏右下：水柱斜着打上去，不挡住正在冲的地方；带一点后坐抖动
          P.copy(h.p).addScaledVector(tm.toCam, 2.1).addScaledVector(tm.right, 0.55).addScaledVector(tm.up, -0.38);
          if (!isReduced()) P.addScaledVector(tm.right, Math.sin(t * 61) * 0.01).addScaledVector(tm.up, Math.sin(t * 47) * 0.01);
          Z.copy(P).sub(h.p).normalize(); tilt = tool.ang * 0.4;
          S = 1.05;
        } else {
          P.copy(h.p).addScaledVector(h.n, 0.03);
          Z.copy(h.n).multiplyScalar(0.5).addScaledVector(tm.toCam, 0.5).normalize();
          S = 1.1;
          tilt = (it.kind === 'brush' ? 0.5 : 0.2) + tool.ang + Math.sin(t * 34) * 0.07 * speedK;
        }
      } else if (held) {
        var fd = Math.max(3, camera.position.distanceTo(tm.head) - 1.3);
        s2w(tool.x, tool.y, fd, rc, sr, P);
        if (it.kind === 'shower') { P.addScaledVector(tm.up, 0.7); Z.copy(tm.back).multiplyScalar(0.8).addScaledVector(tm.up, 0.6).normalize(); }
        else if (it.kind === 'gun') { P.addScaledVector(tm.up, -0.25).addScaledVector(tm.right, 0.3); Z.copy(tm.back).multiplyScalar(0.85).addScaledVector(tm.up, -0.3).normalize(); }
        else { Z.copy(tm.back); tilt = (it.kind === 'brush' ? 0.5 : 0.2) + tool.ang; }
      } else {
        P.copy(tm.dock).addScaledVector(tm.up, sel && !locked ? Math.sin(t * 2.2) * 0.012 : 0);
        if (it.kind === 'shower') { Z.copy(tm.right).multiplyScalar(0.35).addScaledVector(tm.up, 0.5).addScaledVector(tm.back, -0.62).normalize(); P.addScaledVector(tm.up, 0.05); }
        else if (it.kind === 'gun') {
          // 原点在喷嘴：把枪身中心挪回托盘中央
          Z.copy(tm.right).multiplyScalar(0.62).addScaledVector(tm.up, -0.5).addScaledVector(tm.back, 0.35).normalize();
          P.addScaledVector(Z, -0.62 * dockPx * tl.dockK * 46).addScaledVector(tm.up, 0.08 * dockPx * tl.dockK * 46);
        }
        else if (it.kind === 'brush') {
          var bz = BRUSH_RACK;
          Z.set(0, 0, 0).addScaledVector(tm.right, bz[0]).addScaledVector(tm.up, bz[1]).addScaledVector(tm.back, bz[2]).normalize();
          tilt = bz[3]; P.addScaledVector(tm.up, bz[4]).addScaledVector(tm.right, bz[5]);
        }
        else { Z.copy(tm.back).multiplyScalar(0.92).addScaledVector(tm.up, -0.3).addScaledVector(tm.right, -0.2).normalize(); tilt = 0.2; }
        S = dockPx * tl.dockK * (it.kind === 'brush' ? BRUSH_RACK[6] : it.kind === 'sponge' ? 64 : it.kind === 'gun' ? 46 : 62) * (locked ? 0.82 : sel ? 1.08 : 1) * it.pk * (1 + 0.28 * Math.sin(Math.PI * it.wig));
      }
      basisQuat(Z, tilt, tm.q);
      var k = !it.inited ? 1 : held || pour ? 1 - Math.exp(-dt * 26) : 1 - Math.exp(-dt * 11);
      it.inited = true;
      it.g.position.lerp(P, k);
      it.g.quaternion.slerp(tm.q, k);
      it.s += (S - it.s) * k;
      it.g.scale.setScalar(Math.max(0.0001, it.s * tl.show));
      if (it.foam) it.foam.scale.setScalar(Math.max(0.0001, sel ? tool.foamy : 0));
    }
    hoseFrame(rc, sr);
  }

  // 软管：从花洒手柄垂下来，平滑地连到画面下方（拿起、放回、收尾淋头都跟着走）
  function hoseFrame(rc, sr) {
    var sh = tl.items.shower, hm = tl.hose;
    if (!hm || !sh) return;
    var sc = sh.s * tl.show;
    if (sc < 0.02) { hm.count = 0; return; }
    sh.g.updateMatrix();
    var p0 = tm.h0.set(0, -0.9, 0.52).applyMatrix4(sh.g.matrix);
    var hd = tm.hd.set(0, -0.925, 0.38).applyQuaternion(sh.g.quaternion).normalize();
    var sp = project(p0);
    var p3 = s2w(clamp(sp.x * 1.6 - W * 0.3, -40, W + 40), H + 50, camera.position.distanceTo(p0), rc, sr, tm.h3);
    var L = p0.distanceTo(p3);
    var p1 = tm.h1.copy(p0).addScaledVector(hd, L * 0.32);
    var p2 = tm.h2.copy(p3).addScaledVector(tv.up, L * 0.3);
    var r = 0.042 * sc, n = 0, prev = tm.ha.copy(p0);
    for (var i = 1; i <= HOSE_N; i++) {
      var u = i / HOSE_N, w = 1 - u;
      var b = tm.hb.set(0, 0, 0).addScaledVector(p0, w * w * w).addScaledVector(p1, 3 * w * w * u).addScaledVector(p2, 3 * w * u * u).addScaledVector(p3, u * u * u);
      var seg = tm.v.copy(b).sub(prev), len = seg.length();
      if (len > 1e-5) {
        seg.divideScalar(len);
        tm.q2.setFromUnitVectors(tv.up, seg);
        tm.e.copy(prev).add(b).multiplyScalar(0.5);
        tm.s.set(r, len * 1.08, r);
        tm.m.compose(tm.e, tm.q2, tm.s);
        hm.setMatrixAt(n++, tm.m);
      }
      prev.copy(b);
    }
    hm.count = n;
    hm.instanceMatrix.needsUpdate = true;
  }

  // 洗完甩水：从身体表面甩出一圈 3D 水珠
  function shake3D() {
    if (!body || !cloud.n || !tl.water) return;
    refreshCloud(true);
    var n = isReduced() ? 24 : 96, bx = model ? model.position.x : 0, bz = model ? model.position.z : 0;
    for (var i = 0; i < n && tl.drops.length < WATER_MAX - 4; i++) {
      var k = Math.floor(Math.random() * cloud.n), j = k * 3;
      var px = cloud.pos[j], py = cloud.pos[j + 1], pz = cloud.pos[j + 2];
      var nx = cloud.nrm[j], ny = cloud.nrm[j + 1], nz = cloud.nrm[j + 2];
      var rx = px - bx, rz = pz - bz, rl = Math.hypot(rx, rz) || 1;
      var spin = rand(1.2, 2.8), out = rand(1.6, 3.2), upv = rand(0.9, 2.6);
      tl.drops.push({
        x: px + nx * 0.05, y: py + ny * 0.05, z: pz + nz * 0.05,
        vx: nx * out - rz / rl * spin, vy: ny * out * 0.5 + upv, vz: nz * out + rx / rl * spin,
        life: 0, ttl: rand(0.45, 0.85), hit: false, r: rand(0.03, 0.055), nx: 0, ny: 1, nz: 0, delay: rand(0, 0.3)
      });
    }
  }

  function waterFrame(dt, sh) {
    if (!tl.water || !sh) return;
    var gunMode = phase === 'shower' && tool.kind === 'gun';
    if (gunMode && tl.items.gun) sh = tl.items.gun;
    var drops = tl.drops, g = sh.g, i;
    var emitting = tl.show > 0.5 && ((phase === 'shower' && tool.held && isWater(tool.kind)) || phase === 'rinsing');
    var beamOn = false;
    if (emitting) {
      var tgt = phase === 'rinsing' ? tm.head : tool.hit ? tool.hit.p : null;
      tm.dir.set(0, 0, -1).applyQuaternion(g.quaternion);
      var dist = tgt ? g.position.distanceTo(tgt) : 0;
      if (tgt) tm.dir.copy(tgt).sub(g.position).normalize();
      water.dir = water.dir || new T.Vector3();
      water.dir.copy(tm.dir);
      tm.tx.set(1, 0, 0).applyQuaternion(g.quaternion); tm.ty.set(0, 1, 0).applyQuaternion(g.quaternion);
      var n = phase === 'rinsing' || !tool.hit ? tv.up : tool.hit.n;
      var rate = gunMode ? (isReduced() ? 150 : 560) : (isReduced() ? 90 : 250);
      tl.acc = Math.min(gunMode ? 24 : 12, tl.acc + dt * rate);
      while (tl.acc >= 1 && drops.length < WATER_MAX - 70) {
        tl.acc -= 1;
        var a = rand(0, TAU), rr = Math.sqrt(Math.random()) * (gunMode ? 0.03 : 0.21), sp = gunMode ? rand(21, 26) : rand(7.5, 9.5), ox = Math.cos(a) * rr, oy = Math.sin(a) * rr;
        var jit = gunMode ? 0.12 : 0.3;
        drops.push({
          x: g.position.x + tm.tx.x * ox + tm.ty.x * oy, y: g.position.y + tm.tx.y * ox + tm.ty.y * oy, z: g.position.z + tm.tx.z * ox + tm.ty.z * oy,
          vx: tm.dir.x * sp + rand(-jit, jit), vy: tm.dir.y * sp + rand(-jit, jit), vz: tm.dir.z * sp + rand(-jit, jit),
          life: 0, ttl: tgt ? dist / sp * rand(0.92, 1.03) : rand(0.35, 0.55) * (gunMode ? 0.6 : 1.6), hit: !!tgt, r: gunMode ? rand(0.015, 0.026) : rand(0.02, 0.034), nx: n.x, ny: n.y, nz: n.z, gun: gunMode
        });
      }
      if (gunMode && tl.beam) {
        // 水柱芯：喷嘴 → 落点
        var len = tgt ? dist : 3.2;
        tm.e.copy(g.position).addScaledVector(tm.dir, len * 0.5);
        tl.beam.position.copy(tm.e);
        tl.beam.quaternion.setFromUnitVectors(tv.up, tm.dir);
        var wob = isReduced() ? 1 : 0.85 + 0.3 * Math.random();
        tl.beam.scale.set(0.024 * wob, len, 0.024 * wob);
        tl.beam.material.opacity = 0.42 + 0.18 * Math.random();
        beamOn = true;
      }
    }
    if (tl.beam) tl.beam.visible = beamOn;
    var c = 0, m = tm.m, v = tm.v;
    for (i = drops.length - 1; i >= 0; i--) {
      var d = drops[i];
      if (d.delay > 0) { d.delay -= dt; continue; }
      d.life += dt;
      if (d.life >= d.ttl) {
        if (d.hit && Math.random() < (d.gun ? 0.62 : 0.5)) {
          d.hit = false; d.life = 0; d.ttl = rand(0.2, 0.4); d.r *= 0.8;
          var k = d.gun ? rand(1.8, 4.2) : rand(0.8, 2.3), sc = d.gun ? 2.6 : 1.5;
          d.vx = d.nx * k + rand(-sc, sc); d.vy = d.ny * k + rand(-0.4, sc + 0.1); d.vz = d.nz * k + rand(-sc, sc);
        } else { drops.splice(i, 1); continue; }
      }
      d.vy -= (d.hit ? 2 : 9) * dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    }
    for (i = 0; i < drops.length && c < WATER_MAX; i++) {
      if (drops[i].delay > 0) continue;
      var p = drops[i], sp2 = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz) || 1;
      v.set(p.vx / sp2, p.vy / sp2, p.vz / sp2);
      tm.q2.setFromUnitVectors(tv.up, v);
      tm.s.set(p.r, p.r * clamp(sp2 * 0.42, 1, 3.6), p.r);
      tm.e.set(p.x, p.y, p.z);
      m.compose(tm.e, tm.q2, tm.s);
      tl.water.setMatrixAt(c++, m);
    }
    if (c || tl.water.count) tl.water.instanceMatrix.needsUpdate = true;
    tl.water.count = c;
  }

  function chooseTool(kind) {
    if (!inputAllowed() || !tl.items[kind]) return;
    onUp();
    if (isWater(kind)) {
      startShower(kind);
      if (kind === 'gun') A.tone(330, 0.08, { to: 520, gain: 0.04, type: 'triangle' });
    } else {
      phase = 'scrub'; tool.kind = kind; tl.pref = kind;
      setBar('scrub'); uiSoon(true);
      A.tone(kind === 'sponge' ? 520 : 660, 0.09, { to: 880, gain: 0.04 });
      vib(8);
    }
    kick();
  }
  function dockTap(L) {
    if (!tl.root || tl.show < 0.5 || phase === 'rinsing') return false;
    for (var i = 0; i < tl.order.length; i++) {
      var it = tl.items[tl.order[i]];
      if (it.pk < 0.5) continue;
      if (Math.hypot(L.x - it.sx, L.y - it.sy) < 40 * Math.max(0.8, tl.dockK)) { it.wig = 1; chooseTool(it.kind); kick(); return true; }
    }
    return false;
  }

  function roomKeep(o) {
    return o === room.group || o === tl.root || o === tl.water || o === model || o === foamMesh || o.isLight || o.name === 'Bath foam' || o.name === 'Home care clean glints';
  }
  function hookScene(sc) {
    if (room.hooked === sc) return;
    room.hooked = sc;
    var before = sc.onBeforeRender, after = sc.onAfterRender;
    // 只在渲染的一瞬间把小窝家具藏起来，渲染完立刻还原：游戏自己的显示状态完全不受影响
    sc.onBeforeRender = function () {
      try {
        if (room.on && room.group && !broken) {
          var ch = sc.children;
          for (var i = 0; i < ch.length; i++) { var o = ch[i]; if (!roomKeep(o) && o.visible) { o.visible = false; room.saved.push(o); } }
          room.group.visible = true;
          if (sc.background && sc.background.isColor) { room.bgSaved = sc.background; sc.background = room.bgColor; }
          if (sc.fog && sc.fog.color) { room.fogSaved = sc.fog.color; sc.fog.color = room.bgColor; }
        }
      } catch (e) {}
      return before.apply(this, arguments);
    };
    sc.onAfterRender = function () {
      try {
        for (var i = 0; i < room.saved.length; i++) room.saved[i].visible = true;
        room.saved.length = 0;
        if (room.group) room.group.visible = false;
        if (room.bgSaved) { sc.background = room.bgSaved; room.bgSaved = null; }
        if (room.fogSaved) { sc.fog.color = room.fogSaved; room.fogSaved = null; }
      } catch (e) {}
      return after.apply(this, arguments);
    };
  }
  function roomSync() {
    if (room.busy || room.on === room.want) return;
    if (!room.group) return;
    room.busy = true;
    var v = room.veil;
    if (v) v.classList.add('on');
    setTimeout(function () {
      room.on = room.want && !broken;
      if (!room.on) room.steam.length = 0;
      if (v) v.classList.remove('on');
      setTimeout(function () { room.busy = false; roomSync(); }, 240);
    }, 230);
  }
  function roomFrame(dt) {
    if (!scene || !T) return;
    if (room.want && !room.group) {
      // 手绘浴室的贴图和小窝一起加载；刚打开游戏就进浴室时最多等 3 秒，再不行就用原来的浴室
      var NBR = window.NaiwaBathroom;
      if (NBR && NBR.ready && !NBR.ready() && (room.waitT = (room.waitT || 0) + dt) < 3) return;
      buildRoom(); buildTools();
    }
    if (!room.group) return;
    hookScene(scene);
    if (room.group.parent !== scene) scene.add(room.group);
    if (tl.root && tl.root.parent !== scene) scene.add(tl.root);
    if (tl.water && tl.water.parent !== scene) scene.add(tl.water);
    roomSync();
    camFrame(dt);
    toolFrame(dt);
    waterFrame(dt, tl.items.shower);
    if (!room.on) return;
    room.t += dt;
    var bx = model ? model.position.x : 0, bz = model ? model.position.z : 0;
    room.group.position.set(bx, 0, bz);
    for (var i = 0; i < room.ducks.length; i++) {
      var d = room.ducks[i], a = d.a + Math.sin(room.t * 0.35 + d.ph) * 0.16, y = 0.31 + Math.sin(room.t * 2.1 + d.ph) * 0.02;
      if (d.hop > 0) { d.hop = Math.max(0, d.hop - dt * 2.2); y += Math.sin(Math.PI * (1 - d.hop)) * 0.42; }
      d.g.position.set(Math.sin(a) * 1.08, y, Math.cos(a) * 1.08);
      d.g.rotation.set(Math.sin(room.t * 1.7 + d.ph) * 0.06, a + 0.5 + Math.sin(room.t * 0.6 + d.ph) * 0.5 + (d.hop > 0 ? (1 - d.hop) * TAU : 0), Math.sin(room.t * 2.3 + d.ph) * 0.08);
    }
  }
  function tapDuck(L) {
    if (!room.on || !camera) return false;
    for (var i = 0; i < room.ducks.length; i++) {
      var d = room.ducks[i];
      d.g.getWorldPosition(tv.c);
      var s = project(tv.c);
      if (Math.hypot(s.x - L.x, s.y - 6 - L.y) < 30) {
        d.hop = 1;
        A.tone(1250, 0.09, { to: 1750, gain: 0.07 }); A.tone(1550, 0.13, { to: 950, gain: 0.06, delay: 0.09 });
        vib(10);
        for (var b = 0; b < 3; b++) spawnBubble(s.x + rand(-16, 16), s.y - rand(8, 24));
        rings.push({ x: s.x, y: s.y - 6, r0: 6, r1: 30, life: 0, max: 0.3, color: '255,255,255' });
        kick();
        return true;
      }
    }
    return false;
  }
  function stepSteam(dt, t) {
    var cap = !room.on || !active ? 0 : isReduced() ? 2 : 5;
    if (room.steam.length < cap && t - room.steamAt > 0.8) {
      room.steamAt = t;
      room.steam.push({ x: rand(0.05, 0.95) * W, y: rand(0.55, 0.9) * H, r: rand(50, 95), vx: rand(-6, 6), life: 0, max: rand(5, 8) });
    }
    for (var i = room.steam.length - 1; i >= 0; i--) {
      var s = room.steam[i];
      s.life += dt; s.y -= 16 * dt; s.x += s.vx * dt;
      if (s.life >= s.max) room.steam.splice(i, 1);
    }
  }
  function drawSteam(c) {
    for (var i = 0; i < room.steam.length; i++) {
      var s = room.steam[i], a = Math.sin(Math.PI * s.life / s.max) * 0.12;
      var g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
      g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
  }

  // ------------------------------------------------------------ 泥点系统（1.4）
  // 小游戏失败 / 奶油派 → 身上出现几团泥点或奶油。泥点是绑在奶蛙骨架上的 SkinnedMesh，
  // 所以跑酷、换装预览、洗澡时都会跟着身体一起动。高压水枪最快冲掉，花洒慢一些，刷子海绵也能一点点刷掉。
  // 洗澡完成（原结算成功）后全部清空。只存本机：naiwa-mud-v1。
  var MUD_KEY = 'naiwa-mud-v1', MUD_MAX_SPOTS = 18;
  var MUD_PAL = {
    mud: ['#7a573a', '#866243', '#6a4c33', '#93704b', '#5d432d', '#7f6142'],
    cream: ['#fffaf0', '#fff3dc', '#ffeef3', '#fffdf7', '#fde9c9']
  };
  var MUD_ZONES = {
    fall: [['legs', 0.36], ['belly', 0.34], ['chest', 0.16], ['cheek', 0.14]],
    face: [['face', 1]],
    head: [['face', 0.6], ['cheek', 0.4]],
    any: [['legs', 0.25], ['belly', 0.3], ['chest', 0.25], ['cheek', 0.2]]
  };
  var mud = { spots: [], loaded: false, mesh: null, mat: null, sphere: null, owner: null, checked: null, geo: null, dirty: false, rebuildAt: 0, saveTimer: 0, pending: [], announce: null, tmp: null };

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function mudCount(kind) { var c = 0; for (var i = 0; i < mud.spots.length; i++) if (!kind || mud.spots[i].k === kind) c++; return c; }

  function mudLoad() {
    if (mud.loaded) return;
    mud.loaded = true;
    try {
      var raw = localStorage.getItem(MUD_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || o.v !== 1 || !Array.isArray(o.spots)) return;
      mud.spots = o.spots.slice(0, MUD_MAX_SPOTS).map(function (s) {
        if (!s || (s.k !== 'mud' && s.k !== 'cream') || !Array.isArray(s.b)) return null;
        var b = s.b.slice(0, 14).filter(function (x) { return Array.isArray(x) && x.length === 3 && Number.isInteger(x[0]) && x[0] >= 0 && x[1] > 0 && x[1] < 0.4 && Number.isInteger(x[2]); });
        return b.length ? { k: s.k, b: b, life: clamp(+s.life || 1, 0.05, 1), n0: clamp(s.n0 | 0, b.length, 14) } : null;
      }).filter(Boolean);
      var pend = clamp(o.pending | 0, 0, 8);
      for (var i = 0; i < pend; i++) mud.pending.push({ k: 'mud', zone: 'fall' });
      if (typeof o.announce === 'string' && o.announce.length < 60) mud.announce = { text: o.announce, at: 0 };
    } catch (e) { mud.spots = []; }
  }
  function mudSave() {
    clearTimeout(mud.saveTimer);
    mud.saveTimer = setTimeout(function () {
      try {
        if (!mud.spots.length && !mud.pending.length && !mud.announce) { localStorage.removeItem(MUD_KEY); return; }
        localStorage.setItem(MUD_KEY, JSON.stringify({
          v: 1, at: Date.now(),
          spots: mud.spots.map(function (s) { return { k: s.k, life: +s.life.toFixed(3), n0: s.n0, b: s.b }; }),
          pending: mud.pending.filter(function (p) { return p.k === 'mud'; }).length,
          announce: mud.announce ? mud.announce.text : undefined
        }));
      } catch (e) {}
    }, 250);
  }

  function mudGeom() {
    if (!body) return null;
    if (mud.geo && mud.geo.body === body) return mud.geo;
    var P = body.geometry.attributes.position, N = body.geometry.attributes.normal, minY = Infinity, maxY = -Infinity, maxX = 0;
    for (var i = 0; i < P.count; i += 7) { var y = P.getY(i); if (y < minY) minY = y; if (y > maxY) maxY = y; maxX = Math.max(maxX, Math.abs(P.getX(i))); }
    mud.geo = { body: body, P: P, N: N, minY: minY, h: Math.max(0.5, maxY - minY), w: Math.max(0.3, maxX) };
    return mud.geo;
  }
  function zoneOk(z, x, y, nz, G) {
    var f = (y - G.minY) / G.h, ax = Math.abs(x) / G.w;
    if (nz < 0.32) return false;
    if (z === 'legs') return f < 0.3;
    if (z === 'belly') return f >= 0.3 && f < 0.55;
    if (z === 'chest') return f >= 0.55 && f < 0.72;
    if (z === 'cheek') return f >= 0.7 && f < 0.86 && ax > 0.22 && nz > 0.42;
    if (z === 'face') return f >= 0.77 && f < 0.92 && nz > 0.55 && ax < 0.55;
    return true;
  }
  // 只把泥点放在正面看得见、水枪打得到的地方（排除两腿之间、手臂后面这类凹进去的位置）
  function frontVisible(vi, G) {
    var P = G.P, x = P.getX(vi), y = P.getY(vi), z = P.getZ(vi), front = -Infinity, list = cloud.idx;
    for (var k = 0; k < list.length; k++) {
      var v = list[k], dy = P.getY(v) - y, dx = P.getX(v) - x;
      if (dy > -0.14 && dy < 0.14 && dx > -0.16 && dx < 0.16) { var zz = P.getZ(v); if (zz > front) front = zz; }
    }
    return z >= front - 0.12 * (G.h / 5);
  }
  function mudMakeSpot(kind, zone) {
    var G = mudGeom();
    if (!G || !cloud.n) return null;
    var P = G.P, N = G.N, list = cloud.idx, a = -1, z = 'belly';
    var zw = MUD_ZONES[zone] || MUD_ZONES.any, zr = Math.random(), acc = 0;
    for (var i = 0; i < zw.length; i++) { acc += zw[i][1]; if (zr < acc) { z = zw[i][0]; break; } }
    for (var tries = 0; tries < 500 && a < 0; tries++) {
      var vi = list[Math.floor(Math.random() * list.length)];
      if (zoneOk(z, P.getX(vi), P.getY(vi), N ? N.getZ(vi) : 1, G) && frontVisible(vi, G)) a = vi;
    }
    if (a < 0) return null;
    var ax = P.getX(a), ay = P.getY(a), az = P.getZ(a), scale = G.h / 5;
    var R = (kind === 'cream' ? rand(0.2, 0.28) : rand(0.15, 0.24)) * scale, near = [];
    for (var k = 0; k < list.length; k++) {
      var v = list[k]; if (v === a) continue;
      var dx = P.getX(v) - ax, dy = P.getY(v) - ay, dz = P.getZ(v) - az, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R * R * 2.4) continue;
      if (N && N.getX(v) * N.getX(a) + N.getY(v) * N.getY(a) + N.getZ(v) * N.getZ(a) < 0.55) continue;
      near.push([v, Math.sqrt(d2)]);
    }
    shuffle(near);
    var pal = MUD_PAL[kind], base = Math.floor(Math.random() * pal.length), r4 = function (x) { return Math.round(x * 10000) / 10000; };
    var blobs = [[a, r4(R * 0.62), base]], inner = 0, outer = 0;
    for (var j = 0; j < near.length && blobs.length < (kind === 'cream' ? 10 : 9); j++) {
      var d = near[j][1], ci = (base + 1 + Math.floor(Math.random() * 2)) % pal.length;
      if (d < R * 0.8 && inner < 4) { inner++; blobs.push([near[j][0], r4(R * rand(0.32, 0.5)), ci]); }
      else if (d >= R * 0.95 && outer < 4) { outer++; blobs.push([near[j][0], r4(R * rand(0.11, 0.2)), ci]); }
    }
    return { k: kind, b: blobs, life: 1, n0: blobs.length };
  }

  function mudSync() {
    // 泥点跟着身体的呼吸/戳肚子形变一起动
    var m = mud.mesh;
    if (!m || !body || !body.morphTargetInfluences || !m.morphTargetInfluences) return;
    var src = body.morphTargetInfluences, dst = m.morphTargetInfluences;
    for (var i = 0; i < dst.length && i < src.length; i++) dst[i] = src[i];
  }
  function mudRebuild() {
    mud.dirty = false;
    if (!body || !T || !T.SkinnedMesh) return;
    var geoB = body.geometry, P = geoB.attributes.position, N = geoB.attributes.normal, SI = geoB.attributes.skinIndex, SW = geoB.attributes.skinWeight;
    if (!SI || !SW || !body.skeleton) return;
    var blobs = [];
    for (var s = 0; s < mud.spots.length; s++) for (var b = 0; b < mud.spots[s].b.length; b++) if (mud.spots[s].b[b][0] < P.count) blobs.push([mud.spots[s].b[b], mud.spots[s].k]);
    var nb = blobs.length;
    if (!nb) { if (mud.mesh) mud.mesh.visible = false; return; }
    if (!mud.sphere) mud.sphere = new T.SphereGeometry(1, 10, 7);
    var sP = mud.sphere.attributes.position, sN = mud.sphere.attributes.normal, sI = mud.sphere.index, vc = sP.count, ic = sI.count;
    var total = nb * vc;
    var pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), col = new Float32Array(total * 3);
    var si = new SI.array.constructor(total * 4), sw = new Float32Array(total * 4);
    var idx = total > 65000 ? new Uint32Array(nb * ic) : new Uint16Array(nb * ic);
    var mA = (geoB.morphAttributes && geoB.morphAttributes.position) || [], morphs = mA.map(function () { return new Float32Array(total * 3); });
    var n = new T.Vector3(), tg = new T.Vector3(), bt = new T.Vector3(), c = new T.Color(), w = new T.Vector3();
    for (var i = 0; i < nb; i++) {
      var blob = blobs[i][0], kind = blobs[i][1], a = blob[0], sz = blob[1], cream = kind === 'cream';
      var px = P.getX(a), py = P.getY(a), pz = P.getZ(a);
      if (N) n.set(N.getX(a), N.getY(a), N.getZ(a)).normalize(); else n.set(0, 0, 1);
      tg.set(0, 1, 0); if (Math.abs(n.y) > 0.9) tg.set(1, 0, 0);
      // 右手系 (tg, n, bt)：保证三角形朝外，否则只能看到泥点的边缘
      tg.crossVectors(tg, n).normalize(); bt.crossVectors(tg, n);
      var thick = cream ? 0.5 : 0.3, lift = sz * (cream ? 0.22 : 0.1);
      c.set(MUD_PAL[kind][blob[2] % MUD_PAL[kind].length]);
      var o = i * vc;
      for (var v = 0; v < vc; v++) {
        var lx = sP.getX(v) * sz, ly = sP.getY(v) * sz * thick + lift, lz = sP.getZ(v) * sz, j3 = (o + v) * 3, j4 = (o + v) * 4;
        pos[j3] = px + tg.x * lx + n.x * ly + bt.x * lz;
        pos[j3 + 1] = py + tg.y * lx + n.y * ly + bt.y * lz;
        pos[j3 + 2] = pz + tg.z * lx + n.z * ly + bt.z * lz;
        var nx = sN.getX(v) / sz, ny = sN.getY(v) / (sz * thick), nz = sN.getZ(v) / sz;
        w.set(tg.x * nx + n.x * ny + bt.x * nz, tg.y * nx + n.y * ny + bt.y * nz, tg.z * nx + n.z * ny + bt.z * nz).normalize();
        nrm[j3] = w.x; nrm[j3 + 1] = w.y; nrm[j3 + 2] = w.z;
        var shade = 0.92 + 0.08 * sP.getY(v);
        col[j3] = c.r * shade; col[j3 + 1] = c.g * shade; col[j3 + 2] = c.b * shade;
        for (var q = 0; q < 4; q++) { si[j4 + q] = SI.getComponent(a, q); sw[j4 + q] = SW.getComponent(a, q); }
        for (var m = 0; m < mA.length; m++) { morphs[m][j3] = mA[m].getX(a); morphs[m][j3 + 1] = mA[m].getY(a); morphs[m][j3 + 2] = mA[m].getZ(a); }
      }
      for (var e = 0; e < ic; e++) idx[i * ic + e] = sI.getX(e) + o;
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nrm, 3));
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new T.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
    if (morphs.length) {
      g.morphAttributes.position = morphs.map(function (arr) { return new T.BufferAttribute(arr, 3); });
      g.morphTargetsRelative = !!geoB.morphTargetsRelative;
    }
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    if (!mud.mat) { mud.mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }); glOneSkin(mud.mat, body.skeleton); }
    if (!mud.mesh || mud.owner !== body) {
      if (mud.mesh && mud.mesh.parent) mud.mesh.parent.remove(mud.mesh);
      var mesh = new T.SkinnedMesh(g, mud.mat);
      mesh.name = 'Naiwa mud spots';
      mesh.bindMode = body.bindMode;
      mesh.bind(body.skeleton, body.bindMatrix);
      mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale);
      mesh.frustumCulled = false; mesh.renderOrder = 1;
      mesh.onBeforeRender = mudSync;
      body.parent.add(mesh);
      mud.mesh = mesh; mud.owner = body;
    } else {
      var old = mud.mesh.geometry;
      mud.mesh.geometry = g;
      if (old) old.dispose();
    }
    mud.mesh.updateMorphTargets();
    mud.mesh.visible = true;
  }

  // WebGL1 兼容画质：和原运行包一样，把骨骼贴图读取改成 texture2D 版本（原版着色器用了 WebGL2 才有的 texelFetch）
  function glOneSkin(mat, skeleton) {
    var size = Math.max(4, Math.ceil(Math.sqrt(skeleton.bones.length * 4) / 4) * 4);
    mat.onBeforeCompile = function (shader, renderer) {
      if (renderer && renderer.capabilities && renderer.capabilities.isWebGL2) return;
      shader.vertexShader = shader.vertexShader.replace('#include <skinning_pars_vertex>', [
        '#ifdef USE_SKINNING',
        'uniform mat4 bindMatrix;',
        'uniform mat4 bindMatrixInverse;',
        'uniform highp sampler2D boneTexture;',
        'mat4 getBoneMatrix(const in float i){',
        '  float size=' + size.toFixed(1) + ';',
        '  float j=i*4.0;',
        '  float x=mod(j,size);',
        '  float y=floor(j/size);',
        '  vec4 a=texture2D(boneTexture,(vec2(x+0.5,y+0.5))/size);',
        '  vec4 b=texture2D(boneTexture,(vec2(x+1.5,y+0.5))/size);',
        '  vec4 c=texture2D(boneTexture,(vec2(x+2.5,y+0.5))/size);',
        '  vec4 d=texture2D(boneTexture,(vec2(x+3.5,y+0.5))/size);',
        '  return mat4(a,b,c,d);',
        '}',
        '#endif'
      ].join('\n'));
    };
    mat.customProgramCacheKey = function () { return 'naiwa-mud-skin-' + size; };
    mat.needsUpdate = true;
  }
  function mudWorld(vi, out) { return body.getVertexPosition(vi, out).applyMatrix4(body.matrixWorld); }
  function mudChip(blob, kind, how, sx, sy) {
    if (!camera || !fx) return;
    var p = project(mudWorld(blob[0], mud.tmp));
    var rc = sceneEl.getBoundingClientRect();
    var perPx = rc.height / (2 * Math.tan(camera.fov * Math.PI / 360) * Math.max(0.5, camera.position.distanceTo(mud.tmp)));
    var size = clamp(blob[1] * perPx, 2, 26), pal = MUD_PAL[kind], n = size > 12 ? 5 : size > 6 ? 3 : 2;
    if (isReduced()) n = Math.min(n, 2);
    for (var i = 0; i < n; i++) {
      var vx, vy, g;
      if (how === 'gun' || how === 'squirt') {
        var ox = p.x - (sx == null ? p.x : sx), oy = p.y - (sy == null ? p.y : sy);
        vx = rand(-1, 1) * (how === 'gun' ? 280 : 160) + ox * 5; vy = rand(-420, -140) + oy * 3; g = 1150;
      } else if (how === 'brush' || how === 'sponge') { vx = rand(-90, 90); vy = rand(-90, 10); g = 900; }
      else { vx = rand(-30, 30); vy = rand(10, 70); g = 620; }
      chips.push({ x: p.x + rand(-size, size) * 0.5, y: p.y + rand(-size, size) * 0.5, vx: vx, vy: vy, g: g, life: 0, max: rand(0.55, 0.95), size: clamp(size * rand(0.25, 0.5), 1.6, 8), rot: rand(0, TAU), spin: rand(-8, 8), color: pal[(blob[2] + i) % pal.length], cream: kind === 'cream', delay: how === 'rinse' ? rand(0, 0.5) : 0 });
    }
    kick();
  }
  function mudSpotGone(spot, how) {
    if (!camera || !fx) return;
    var p = project(mud.tmp);
    if (spot.g >= 0.5 && how !== 'rinse') {
      // 几块挨着一起冲掉时，飘字依次往上错开；不要落到底栏后面
      var tn = now();
      mud.txtN = tn - (mud.txtAt || 0) < 450 ? (mud.txtN || 0) + 1 : 0; mud.txtAt = tn;
      var ty = p.y - 12 - mud.txtN * 28, bb = document.getElementById('bathBar');
      if (bb && !bb.hidden && stage) ty = Math.min(ty, bb.getBoundingClientRect().top - stage.getBoundingClientRect().top - 24 - mud.txtN * 28);
      texts.push({ x: p.x, y: ty, text: '清洁 +' + Math.max(1, Math.round(spot.g)), life: 0, max: 1.3 });
    }
    for (var i = 0; i < 4; i++) sparks.push({ x: p.x + rand(-22, 22), y: p.y + rand(-22, 16), s: rand(4, 8), life: 0, max: rand(0.4, 0.7), delay: i * 0.04, rot: rand(0, 1) });
    rings.push({ x: p.x, y: p.y, r0: 6, r1: 34, life: 0, max: 0.35, color: spot.k === 'cream' ? '255,248,232' : '214,240,250' });
    A.tone(rand(1180, 1500), 0.14, { type: 'triangle', gain: 0.045 });
    if (active && !mud.spots.length && how !== 'rinse') { timers.say = 0; say(pick(LINES.mudClear)); fanfare(); vib(24); }
    kick();
  }
  function mudWash(p, radius, power, how, sx, sy) {
    if (!body || !mud.spots.length || !(power > 0)) return 0;
    if (!mud.tmp) mud.tmp = new T.Vector3();
    var removed = 0, cleared = 0, left = 0;
    // 洗澡时每冲掉一小团，按“还差的清洁度 ÷ 身上还剩的小团数”攒清洁度：最后一团冲掉时正好补满
    if (active && !wash.applied && wash.deficit > wash.earned) for (var q = 0; q < mud.spots.length; q++) left += mud.spots[q].b.length;
    for (var i = mud.spots.length - 1; i >= 0; i--) {
      var s = mud.spots[i];
      mudWorld(s.b[0][0], mud.tmp);
      var reach = radius + s.b[0][1] * 1.6, d = mud.tmp.distanceTo(p);
      if (d > reach) continue;
      s.life -= power * (1 - 0.6 * d / reach) * (s.k === 'cream' ? 1.4 : 1);
      var keep = s.life <= 0 ? 0 : Math.ceil(s.life * s.n0);
      var hitAny = false;
      while (s.b.length > keep) {
        var blob = s.b.pop(); mudChip(blob, s.k, how, sx, sy); removed++; hitAny = true;
        if (left > 0) { var gain = (wash.deficit - wash.earned) / left; wash.earned += gain; s.g = (s.g || 0) + gain; left--; }
      }
      if (hitAny) splatSound(s.k === 'cream');
      if (!s.b.length) { mud.spots.splice(i, 1); cleared++; mudSpotGone(s, how); }
      else if (!hitAny) mudWorld(s.b[0][0], mud.tmp);
    }
    if (removed) { mud.dirty = true; mudSave(); uiSoon(true); }
    return removed + cleared;
  }
  function mudRinseAll() {
    if (!mud.spots.length || !body) return;
    if (!mud.tmp) mud.tmp = new T.Vector3();
    for (var i = 0; i < mud.spots.length; i++) for (var j = 0; j < mud.spots[i].b.length; j++) mudChip(mud.spots[i].b[j], mud.spots[i].k, 'rinse');
    mud.spots.length = 0; mud.dirty = true; mudSave();
  }
  function mudClear() {
    mud.pending.length = 0;
    if (!mud.spots.length && !mud.announce) return;
    mud.spots.length = 0; mud.announce = null; mud.dirty = true; mudSave();
    if (!body && mud.mesh) mud.mesh.visible = false;
  }
  function mudAdd(kind, zone, n) {
    mudLoad();
    for (var i = 0; i < (n || 1); i++) mud.pending.push({ k: kind === 'cream' ? 'cream' : 'mud', zone: zone || 'any' });
    mudSave();
  }
  function mudFrame(dt) {
    if (!body || !T) return;
    if (!mud.loaded) { mudLoad(); mud.dirty = true; }
    if (mud.checked !== body) {
      var cnt = body.geometry.attributes.position.count;
      mud.spots = mud.spots.filter(function (s) { s.b = s.b.filter(function (b) { return b[0] < cnt; }); return s.b.length; });
      mud.checked = body; mud.dirty = true;
    }
    if (mud.pending.length && cloud.n) {
      var made = 0;
      while (mud.pending.length) {
        var req = mud.pending.shift();
        if (mud.spots.length >= MUD_MAX_SPOTS) {
          // 已经很脏了：把最早的一团替换成新的，避免无限叠加
          mud.spots.shift();
        }
        var spot = mudMakeSpot(req.k, req.zone);
        if (spot) { mud.spots.push(spot); made++; }
      }
      if (made) { mud.dirty = true; mudSave(); }
    }
    if (mud.dirty && now() - mud.rebuildAt > 45) { mud.rebuildAt = now(); mudRebuild(); }
    if (active && phase === 'shower' && water.on && water.onBody && water.hit && mud.spots.length) {
      var gun = tool.kind === 'gun';
      mudWash(water.hit, gun ? 0.38 : 0.45, (gun ? 5.2 : 0.55) * dt, tool.kind, water.x, water.y);
    }
    if (mud.announce && !active) {
      var H0 = window.NaiwaHost;
      if (!mud.announce.at) mud.announce.at = now();
      if (H0 && H0.ready && H0.mode() === '' && H0.idle() && now() - mud.announce.at > 700) {
        var text = mud.announce.text;
        mud.announce = null; mudSave();
        try { H0.say(text); } catch (e) {}
        splatSound(false);
      }
    }
  }
  function mudOnResult(e) {
    try {
      if (!e) return;
      var kind = e.kind, n = 0, pen = 0, text = '';
      if (kind === 'bath') { mudClear(); return; }
      if (kind === 'runner') {
        var sec = +(e.payload && e.payload.seconds) || 0;
        n = (sec < 20 ? 4 : 3) + (Math.random() < 0.4 ? 1 : 0); pen = 3;
        text = pick(['哎呀，摔进泥坑了…身上脏脏的', '跑太快摔了一跤，全身都是泥点！', '呜…泥巴溅了一身，帮我洗洗嘛']);
      } else if (kind === 'adventure') {
        if (!e.defeated) return;
        n = 5; pen = 6;
        text = pick(['打输了，还滚了一身泥…', '呜呜，被打得灰头土脸的，想洗澡']);
      } else if (kind === 'jump') {
        if (e.payload && e.payload.reason === 'complete') return;
        n = 2; pen = 2;
        text = pick(['扑通！溅了一身泥点', '跳歪了…脚上都是泥']);
      } else return;
      mudLoad();
      for (var i = 0; i < n; i++) mud.pending.push({ k: 'mud', zone: 'fall' });
      mud.announce = { text: text, at: 0 };
      mudSave();
      if (pen && window.NaiwaHost) { window.NaiwaHost.drain('clean', pen, 5); window.NaiwaHost.commitSoon(); }
    } catch (x) { try { console.warn('[bath-plus] mud', x); } catch (y) {} }
  }
  if (window.NaiwaHost) window.NaiwaHost.when(function (H0) { H0.on('complete', mudOnResult); });

  // ------------------------------------------------------------ public hooks (called from the game bundle)
  var NB = {
    version: '1.5.0',
    // 泥点 / 奶油：给逗逗模块（奶油派、小水枪）和小游戏结算使用
    dirt: {
      add: function (kind, zone, n) { try { mudAdd(kind, zone, n); } catch (e) {} },
      count: function (kind) { mudLoad(); return mudCount(kind) + mud.pending.filter(function (p) { return !kind || p.k === kind; }).length; },
      clear: function () { try { mudClear(); } catch (e) {} },
      // 屏幕坐标（clientX/Y）处冲洗；返回 {hit, region, removed}
      washScreen: function (cx, cy, power, how) {
        if (broken || !body || !camera || !T) return { hit: false, region: -1, removed: 0 };
        try {
          if (!fx && !ensureOverlay()) return { hit: false, region: -1, removed: 0 };
          var h = pickBody(cx, cy);
          if (!h) return { hit: false, region: -1, removed: 0 };
          var sr = stage.getBoundingClientRect();
          var removed = mudWash(h.p, how === 'squirt' ? 0.5 : 0.34, power || 0.05, how || 'squirt', cx - sr.left, cy - sr.top);
          return { hit: true, region: regionOf(h.p), removed: removed };
        } catch (e) { return { hit: false, region: -1, removed: 0 }; }
      },
      splash: function (sec) { wetBoost = Math.max(wetBoost, sec || 1.2); },
      debug: function () {
        var scr = null;
        try { if (body && camera && sceneEl && T) { if (!mud.tmp) mud.tmp = new T.Vector3(); var rc = sceneEl.getBoundingClientRect(); scr = mud.spots.map(function (s) { var p = mudWorld(s.b[0][0], mud.tmp).project(camera); return [Math.round((p.x + 1) / 2 * rc.width + rc.left), Math.round((1 - p.y) / 2 * rc.height + rc.top)]; }); } } catch (e) {}
        return { spots: mud.spots.map(function (s) { return [s.k, s.b.length, +s.life.toFixed(2)]; }), screen: scr, pending: mud.pending.length, mesh: !!(mud.mesh && mud.mesh.visible), announce: mud.announce && mud.announce.text };
      }
    },
    // 洗澡时水打在哪里（逗逗模块用来让奶蛙眯眼、甩头）
    sprayState: function () { return { on: !!(active && water.on), onBody: !!(active && water.onBody), kind: tool.kind, region: water.region, phase: phase }; },
    // 每帧（渲染前）由 3D 场景调用
    frame: function (dt, sc, cam, mdl, THREE) {
      if (broken) return;
      try {
        if (!T && THREE) initThree(THREE);
        if (!T) return;
        scene = sc; camera = cam;
        if (mdl !== model) { model = mdl; body = null; }
        if (!body && model) { findBody(); mud.dirty = true; }
        if (waitingForModel && body && cloud.n && camera) {
          var request = waitingForModel;
          waitingForModel = null;
          if (request.state() === 'bath' && !request.regions()) NB.start(request);
        }
        roomFrame(dt);
        update3D(dt);
      } catch (e) { fail(e); }
    },
    // 洗澡开始（原 Um()）
    start: function (a) {
      if (broken) return;
      try {
        api = a;
        waitingForModel = null;
        if (!(T && body && cloud.n && camera)) { waitingForModel = a; active = false; return; }
        if (!ensureOverlay()) { active = false; return; }
        var q = api.quality ? api.quality() : 'high';
        maxPuffs = q === 'battery' ? 150 : q === 'balanced' ? 230 : 300;
        resize();
        cam.barF = measureBar();
        cam.topF = measureTop();
        resetSession();
        computeRegionCenters();
        washBegin();
        active = true;
        phase = 'scrub';
        room.want = true;
        setBar('scrub');
        uiSoon(true);
        setTimeout(function () { if (active && phase === 'scrub') { timers.say = 0; say(pick(mudCount() ? LINES.mudStart : LINES.start)); } }, 0);
        kick();
      } catch (e) { fail(e); }
    },
    // 原逻辑的搓澡判定是否交给本模块
    owns: function () { return !broken && active && (phase === 'scrub' || phase === 'shower' || phase === 'rinsing'); },
    // OT() 之后刷新底栏
    ui: function () { if (broken || !active) return; try { uiDirty = true; timers.ui = 0; renderUI(); } catch (e) { fail(e); } },
    // 底栏主按钮：刷泡泡时切换为花洒（身上已经干净、泡泡没刷满时是“洗好啦”）；
    // 冲澡时泡泡没刷满 →“洗好啦”按冲掉的脏东西加清洁度结束；刷满了 → 交给原逻辑一键冲干净（完整结算）
    rinseButton: function () {
      if (broken || !active) return false;
      try {
        if (phase === 'scrub') {
          if (api.regions() < 8 && !mudCount() && !mud.pending.length && wash.earned > 0) { finishEarly(); return true; }
          chooseTool('shower'); return true;
        }
        if (phase === 'shower' && api.regions() < 8) { finishEarly(); return true; }
        if (phase === 'done') return true;
      } catch (e) { fail(e); }
      return false;
    },
    // 3D setBath 的旁路通知
    setBath: function (U) {
      if (broken) return;
      try {
        if (!U || U.active === false) { waitingForModel = null; if (active) endSession(); return; }
        if (U.rinse && active && phase !== 'done') beginRinse();
      } catch (e) { fail(e); }
    },
    // 冲洗计时结束（成功 ok=true）
    finish: function (ok) {
      if (broken || !active) return;
      try {
        // 完整结算成功：原逻辑已经把清洁度加满、心情 +5；泡泡进度条刷满了，再多给一点心情
        if (ok) {
          wash.applied = true;
          try { wash.bonus = window.NaiwaHost.raise('mood', FULL_BONUS_MOOD) || 0; window.NaiwaHost.commit(); } catch (e) { wash.bonus = 0; }
        }
        finale(!!ok);
      } catch (e) { fail(e); }
    },
    debug: function () {
      return {
        broken: broken, active: active, phase: phase, room: { on: room.on, want: room.want, built: !!room.group, meshes: room.group ? room.group.children.length : 0 }, tool: tool.kind, zoom: +cam.mix.toFixed(2), water3d: tl.drops.length, dock: tl.order.map(function (k) { var it = tl.items[k]; return it ? [it.sx, it.sy] : null; }), puffs: puffs.length, foam: foamMesh ? foamMesh.count : 0,
        work: work.map(function (w) { return +w.toFixed(2); }), regions: api && api.regions ? api.regions() : null,
        wash: { clean0: wash.clean0, deficit: wash.deficit, earned: +wash.earned.toFixed(2), applied: wash.applied, bonus: wash.bonus || 0, spots: mudCount(), pending: mud.pending.length },
        rinse: +rinseProgress.toFixed(3), wet: +wet.toFixed(2), cloud: cloud.n, body: body ? body.name : null,
        verts: body ? body.geometry.attributes.position.count : 0, stats: stats, bubbles: bubbles.length, drops: drops.length
      };
    }
  };
  window.NaiwaBath = NB;
})();
