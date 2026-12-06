/* 奶蛙小窝 0.10.205 · 探险战术层 NaiwaExpTactics
 *
 * 在 exp-battle.js 的 create() 最后创建（和地形机关 exp-terrain 一样拿到战斗内部函数），战斗里有几处固定的钩子调它：
 *   spawned(e) 新怪出生 · dmgIn(e, v, o) 奶蛙打怪的伤害修正（返回 0 = 打不动）· hit(e, v, o) 打中之后（元素连锁）
 *   killed(e) · enemyAI(e, dt) 接管特殊怪的行动（返回 true 就不走原来的追咬）· enemyPost(e, dt) 移动之后（击飞保龄球、场地规则）
 *   playerPost(dt) 奶蛙移动之后（场地规则）· hurtIn(v) 奶蛙受伤修正 · ball(b) 星弹（屏风挡住、星门分裂）
 *   bossStart(b) · bossTick(b, dt)（返回 true = 首领这帧被接管）· atkEnd(a) 只亮光不伤人的预警到点 · parry(kind, a)
 *   cards(opts) / takeSuper() 超武卡 · stage(S) / clear(S) · update(edt, dt) · sync() · dispose()
 *
 * 内容（数值都在 exp.config.js 的 tactics 段）：
 *   1. 五类战术怪（不加新模型，给原来四种怪挂“特性”，头顶有小标记）：
 *      曲奇盾卫（正面挡 90%，蓄力 / 绕背破）、蜜糖巫师（躲在后排，连线的怪打不动）、棱镜水母（定时开 2 秒反伤泡泡，弹刀戳破）、
 *      爆爆松果（倒下后红圈爆炸，也会炸到别的怪 → 连锁殉爆）、回血小菇（首领战：连线给首领回血，首领减伤）；第五章还有“重甲”（要引到温泉眼烫软）。
 *   2. 首领：半血时锁血蓄力全屏震波 + 升起 3 根石柱；打碎全部石柱或在最后黄光时弹刀就打断（首领摔倒），否则硬吃一记重击。
 *      第一章首领开场带 2 只回血小菇：小菇在时首领只吃 30% 伤害并慢慢回血（先切后排）。
 *   3. 元素连锁：冰冻 + 蓄力重击 / 雷 = 碎冰爆射（周围冻上）；灼烧 + 风（花瓣）= 暖焰龙卷；星云标记 + 闪电 = 星网过载（真伤）；被击飞的怪撞到别的怪 = 保龄球。
 *   4. 超武：等级 ≥ 8 且改造过武器后出现「超武」卡；之后每 9 秒自动放一次（双刃次元斩 / 重锤破土石柱 / 法杖星云黑洞 + 流星雨），放之前 0.45 秒聚光微暗。
 *   5. 套装（铁匠铺神装 2 / 4 件）、洗练新词条（破盾增伤、首领克星）、推荐战力压制都在这里生效。
 *   6. 场地规则（六章）在 exp-arena.js，这里转发。
 */
(function () {
  'use strict';
  if (window.NaiwaExpTactics) return;
  var TAU = Math.PI * 2;
  function rr(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var ICONS = {
    guard: function (g) { g.fillStyle = '#f2c98a'; g.beginPath(); g.moveTo(32, 8); g.lineTo(54, 16); g.quadraticCurveTo(54, 44, 32, 58); g.quadraticCurveTo(10, 44, 10, 16); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(32, 18); g.lineTo(32, 48); g.moveTo(20, 30); g.lineTo(44, 30); g.stroke(); },
    witch: function (g) { g.fillStyle = '#f6d77a'; g.beginPath(); g.moveTo(32, 6); g.lineTo(46, 40); g.lineTo(18, 40); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.ellipse(32, 44, 22, 7, 0, 0, TAU); g.fill(); g.stroke(); },
    prism: function (g) { g.fillStyle = 'rgba(200,220,255,0.9)'; g.beginPath(); g.arc(32, 32, 22, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(24, 24, 6, 0, TAU); g.fill(); },
    pine: function (g) { g.fillStyle = '#e69a72'; g.beginPath(); g.arc(30, 36, 18, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.moveTo(40, 22); g.quadraticCurveTo(48, 10, 56, 12); g.stroke(); g.fillStyle = '#ffd35a'; g.beginPath(); g.arc(56, 12, 5, 0, TAU); g.fill(); },
    healer: function (g) { g.fillStyle = '#a6d99a'; g.beginPath(); g.arc(32, 32, 22, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillRect(28, 18, 8, 28); g.fillRect(18, 28, 28, 8); },
    greedy: function (g) { g.fillStyle = '#fff1d6'; g.beginPath(); g.moveTo(12, 44); g.lineTo(52, 44); g.lineTo(32, 14); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#f3a7b5'; g.beginPath(); g.arc(32, 20, 6, 0, TAU); g.fill(); g.stroke(); },
    armored: function (g) { g.fillStyle = '#b9a089'; g.beginPath(); g.moveTo(14, 18); g.lineTo(50, 18); g.lineTo(46, 46); g.lineTo(32, 56); g.lineTo(18, 46); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(22, 30); g.lineTo(42, 30); g.moveTo(24, 40); g.lineTo(40, 40); g.stroke(); }
  };
  var TIPS = {
    guard: ['曲奇盾卫', '正面挡住 90% 伤害：绕到背后打，或者蓄力重击破盾'],
    witch: ['蜜糖巫师', '躲在后排给别的怪连上蜜线，连着线的怪打不动：先去打巫师'],
    prism: ['棱镜水母', '泡泡亮起时打它会被反伤：先停手，或者弹刀戳破泡泡'],
    pine: ['爆爆松果', '倒下后会炸开一个红圈，离远一点；也能把它当炸弹炸别的怪'],
    healer: ['回血小菇', '连着线给首领回血，首领只吃三成伤害：先切掉后排的小菇'],
    armored: ['重甲', '硬壳挡掉八成伤害：把它引到冒热气的温泉眼上烫软再打'],
    greedy: ['贪吃怪', '它们只想偷吃野餐篮：守在桥口拦住']
  };

  function create(I) {
    var B = I.B, p = I.p, C = I.C, T = I.T, F = I.F, W = I.W, ctx = I.ctx, AR = I.AR, st = I.st, ui = I.ui, sfx = I.sfx;
    var X = C.tactics || {}, CH = (ctx.chapter && ctx.chapter.id) || 'cream', DF = ctx.diff || { id: 'normal', trait: 0 };
    var SUP = ctx.supp || { out: 1, inn: 1 };
    var SETS = (st.forge && st.forge.sets) || {};
    var scene = ctx.scene, root = new T.Group(); root.name = 'exp-tactics'; scene.add(root);
    var seen = {}, msgAt = {};
    function c2(v) { return Math.round(v * 100) / 100; }
    function say(k, x, z, txt, kind, gap) { if ((msgAt[k] || -9) > B.t - (gap || 1.2)) return; msgAt[k] = B.t; ui.num(x, 2.6, z, txt, kind || 'big'); }
    function mat(color, o) { var m = W && W.toon ? W.toon(Object.assign({ color: color }, o || {})) : new T.MeshLambertMaterial(Object.assign({ color: color }, o || {})); return m; }
    function setN(id) { return SETS[id] | 0; }

    function setRange(attr, count) {
      if (attr.clearUpdateRanges) { attr.clearUpdateRanges(); if (count > 0) attr.addUpdateRange(0, count); }
      else if (attr.updateRange) { attr.updateRange.offset = 0; attr.updateRange.count = count > 0 ? count : 0; }
      attr.needsUpdate = true;
    }

    // ------------------------------------------------------------ 头顶小标记（7 图标合 1 张 512x64 图集 + 1 个 InstancedMesh 公告牌）
    var ICON_ORDER = ['guard', 'witch', 'prism', 'pine', 'healer', 'greedy', 'armored'];
    var ICON_IDX = { guard: 0, witch: 1, prism: 2, pine: 3, healer: 4, greedy: 5, armored: 6 };
    var MAX_BADGES = 40, MAX_LINKS = 16, MAX_BUBBLES = 12, MAX_SHIELDS = 20, MAX_PILLARS = 36;
    var atlasCv = document.createElement('canvas'); atlasCv.width = 512; atlasCv.height = 64;
    var atlasG = atlasCv.getContext('2d');
    for (var ii = 0; ii < ICON_ORDER.length; ii++) {
      atlasG.save();
      atlasG.translate(ii * 64, 0);
      atlasG.lineWidth = 4; atlasG.strokeStyle = '#5a4636'; atlasG.lineJoin = 'round'; atlasG.lineCap = 'round';
      atlasG.fillStyle = 'rgba(255,250,240,0.92)'; atlasG.beginPath(); atlasG.arc(32, 32, 30, 0, TAU); atlasG.fill();
      (ICONS[ICON_ORDER[ii]] || ICONS.guard)(atlasG);
      atlasG.restore();
    }
    var atlasTex = new T.CanvasTexture(atlasCv);
    atlasTex.generateMipmaps = false; atlasTex.minFilter = T.LinearFilter; atlasTex.magFilter = T.LinearFilter;
    atlasTex.wrapS = atlasTex.wrapT = T.ClampToEdgeWrapping;
    var badgeGeo = new T.PlaneGeometry(0.62, 0.62);
    var badgeTiles = new Float32Array(MAX_BADGES);
    var badgeTileAttr = new T.InstancedBufferAttribute(badgeTiles, 1);
    badgeTileAttr.setUsage(T.DynamicDrawUsage);
    badgeGeo.setAttribute('aTile', badgeTileAttr);
    var badgeMat = new T.ShaderMaterial({
      uniforms: { uMap: { value: atlasTex } },
      vertexShader: [
        'attribute float aTile;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec4 wp = vec4(0.0, 0.0, 0.0, 1.0);',
        '  #ifdef USE_INSTANCING',
        '    wp = instanceMatrix * wp;',
        '  #endif',
        '  vec4 mv = modelViewMatrix * wp;',
        '  mv.xy += position.xy;',
        '  gl_Position = projectionMatrix * mv;',
        '  vUv = vec2((uv.x + aTile) * 0.125, uv.y);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D uMap;',
        'varying vec2 vUv;',
        'void main() {',
        '  vec4 c = texture2D(uMap, vUv);',
        '  if (c.a < 0.02) discard;',
        '  gl_FragColor = c;',
        '}'
      ].join('\n'),
      transparent: true, depthTest: false, depthWrite: false
    });
    var badgeIM = new T.InstancedMesh(badgeGeo, badgeMat, MAX_BADGES);
    badgeIM.count = 0; badgeIM.renderOrder = 9; badgeIM.frustumCulled = false;
    badgeIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    (function initId(im, n) {
      var a = im.instanceMatrix.array;
      for (var k = 0; k < n; k++) { var o = k * 16; a[o] = 1; a[o + 5] = 1; a[o + 10] = 1; a[o + 15] = 1; }
    })(badgeIM, MAX_BADGES);
    root.add(badgeIM);

    // 连线（细圆柱，1 个 InstancedMesh + instanceColor）
    var LG = new T.CylinderGeometry(0.06, 0.06, 1, 6, 1, true); LG.translate(0, 0.5, 0); LG.rotateX(Math.PI / 2);
    var linkMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
    var linkIM = new T.InstancedMesh(LG, linkMat, MAX_LINKS);
    linkIM.count = 0; linkIM.renderOrder = 8; linkIM.frustumCulled = false;
    linkIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    var _dum = new T.Object3D(), _col = new T.Color(0xffffff);
    linkIM.setColorAt(0, _col);
    if (linkIM.instanceColor) linkIM.instanceColor.setUsage(T.DynamicDrawUsage);
    root.add(linkIM);
    function putLink(idx, colorHex, ax, ay, az, bx, by, bz) {
      var dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
      _dum.position.set(ax, ay, az); _dum.scale.set(1, 1, len); _dum.lookAt(bx, by, bz); _dum.updateMatrix();
      linkIM.setMatrixAt(idx, _dum.matrix);
      _col.setHex(colorHex); linkIM.setColorAt(idx, _col);
    }

    // 泡泡 / 盾牌 / 石柱（各 1 个 InstancedMesh，零材质泄漏）
    var BG = new T.SphereGeometry(1, 18, 12);
    var bubbleMat = new T.MeshBasicMaterial({ color: 0xcfe3ff, transparent: true, opacity: 0.32, depthWrite: false });
    var bubbleIM = new T.InstancedMesh(BG, bubbleMat, MAX_BUBBLES);
    bubbleIM.count = 0; bubbleIM.renderOrder = 7; bubbleIM.frustumCulled = false;
    bubbleIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(bubbleIM);

    var SG = new T.CircleGeometry(0.62, 18);
    var shieldMat = mat(0xf2c98a, { side: T.DoubleSide });
    var shieldIM = new T.InstancedMesh(SG, shieldMat, MAX_SHIELDS);
    shieldIM.count = 0; shieldIM.frustumCulled = false;
    shieldIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(shieldIM);

    var pillarGeo = new T.CylinderGeometry(0.55, 0.98, 2.9, 7, 4); pillarGeo.translate(0, 1.45, 0);
    (function (pa) {
      for (var pi = 0; pi < pa.count; pi++) {
        var px = pa.getX(pi), py = pa.getY(pi), pz = pa.getZ(pi), h = Math.sin(pi * 12.9898) * 43758.5453, jit = 1 + (h - Math.floor(h) - 0.5) * 0.34;
        if (py > 2.8) { px *= 0.35; pz *= 0.35; py += (px > 0 ? 0.35 : 0); }
        pa.setXYZ(pi, px * jit, py, pz * jit);
      }
    })(pillarGeo.attributes.position);
    pillarGeo = pillarGeo.toNonIndexed(); pillarGeo.computeVertexNormals();
    var pillarMat = new T.MeshLambertMaterial({ color: 0xd9c3a0, emissive: 0x6e5a44, emissiveIntensity: 0.12, flatShading: true });
    var pillarIM = new T.InstancedMesh(pillarGeo, pillarMat, MAX_PILLARS);
    pillarIM.count = 0; pillarIM.castShadow = false; pillarIM.frustumCulled = false;
    pillarIM.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(pillarIM);

    var prevSi = 0, prevLi = 0, prevBi = 0, prevHi = 0, prevPi = 0;

    // ------------------------------------------------------------ 1. 战术怪
    var KINDS = { guard: ['gummy', 'acorn'], witch: ['ghost'], prism: ['ghost', 'shroom'], pine: ['gummy', 'acorn'] };
    function traitChance() {
      var S = B.stage, t = S ? S.tier | 0 : 0;
      return (X.base || 0.05) + (X.perTier || 0.035) * t + (DF.trait || 0);
    }
    function pickTrait(e) {
      var ks = Object.keys(KINDS).filter(function (k) { return KINDS[k].indexOf(e.kind) >= 0; });
      return ks.length ? ks[(Math.random() * ks.length) | 0] : '';
    }
    function give(e, k) {
      e.tx = k;
      if (k === 'witch') { e.hp = e.max = Math.round(e.max * 0.75); }
      if (k === 'prism') { e.prT = rr(1, 4); e.prOn = 0; }
      if (k === 'armored') { e.hp = e.max = Math.round(e.max * 1.2); }
      if (k === 'healer') { e.hp = e.max = Math.round(e.max * 1.4); e.dmg *= 0.5; }
      if (!seen[k] && TIPS[k]) { seen[k] = 1; B.later.push({ at: B.t + 0.6, fn: function () { ui.banner(TIPS[k][0], TIPS[k][1]); } }); }
    }
    function spawned(e) {
      if (e.boss || e.tx || e.kind === 'pillar') return;
      if (B.special) return;
      if (CH === 'ember' && (e.kind === 'acorn' || e.elite) && Math.random() < (e.elite ? 0.6 : 0.3)) { give(e, 'armored'); return; }
      var c = e.elite ? (X.elite || 0.55) + (DF.trait || 0) : traitChance();
      if (Math.random() < c) { var k = pickTrait(e); if (k) give(e, k); }
    }
    // 回血小菇：首领战专用，出生在首领身后
    function spawnHealer(b) {
      var a = Math.atan2(b.x - p.x, b.z - p.z) + rr(-0.9, 0.9), d = rr(3.2, 4.8);
      var x = clamp(b.x + Math.sin(a) * d, -AR + 2, AR - 2), z = clamp(b.z + Math.cos(a) * d, -AR + 2, AR - 2);
      var e = I.spawn('shroom', x, z, false); give(e, 'healer'); e.healTo = b; e.hp = e.max = Math.round(Math.max(e.max, b.max * (X.healerHp || 0.045))); return e;
    }
    function countHealers(b) {
      var n = 0, list = B.enemies;
      for (var i = 0; i < list.length; i++) { var e = list[i]; if (e.tx === 'healer' && !e.dead && e.healTo === b) n++; }
      return n;
    }

    function enemyAI(e, dt) {
      if (ARENA && ARENA.enemyAI(e, dt)) return true;
      if (!e.tx) return false;
      var dx = p.x - e.x, dz = p.z - e.z, d = Math.sqrt(dx * dx + dz * dz) || 1, sp = e.K.speed * (B.heat.speed || 1) * (1 - (e.slow || 0));
      if (e.tx === 'pillar') { e.x = e.ax; e.z = e.az; e.kx = e.kz = 0; return true; }
      if (e.tx === 'witch' || e.tx === 'healer') {
        // 躲在后排：离奶蛙太近就退，太远就稍微靠近；回血小菇贴着首领后面
        var keep = e.tx === 'witch' ? 7.5 : 0;
        if (e.tx === 'healer' && e.healTo && !e.healTo.dead) {
          var hb = e.healTo, bx = hb.x - p.x, bz = hb.z - p.z, bd = Math.sqrt(bx * bx + bz * bz) || 1;
          var tx = hb.x + bx / bd * 3.4 + Math.sin(e.seed + B.t * 0.6) * 1.4, tz = hb.z + bz / bd * 3.4 + Math.cos(e.seed + B.t * 0.6) * 1.4;
          var ox = tx - e.x, oz = tz - e.z, od = Math.sqrt(ox * ox + oz * oz);
          if (od > 0.3) { e.x += ox / od * Math.min(od, sp * 1.2 * dt); e.z += oz / od * Math.min(od, sp * 1.2 * dt); }
        } else if (d < keep - 0.5) { e.x -= dx / d * sp * dt; e.z -= dz / d * sp * dt; }
        else if (d > keep + 2.5) { e.x += dx / d * sp * 0.6 * dt; e.z += dz / d * sp * 0.6 * dt; }
        e.face = Math.atan2(dx, dz);
        return true;
      }
      return false;
    }
    // 巫师给谁连线
    function witchLinks() {
      var list = B.enemies, n = list.length;
      for (var i = 0; i < n; i++) list[i].linkedBy = null;
      for (var wi = 0; wi < n; wi++) {
        var w = list[wi];
        if (w.tx !== 'witch' || w.dead || w.st === 'spawn') continue;
        var best = null, bd = 81;
        for (var j = 0; j < n; j++) {
          var e = list[j]; if (e === w || e.dead || e.tx === 'witch' || e.linkedBy) continue;
          var ex = e.x - w.x, ez = e.z - w.z, score = ex * ex + ez * ez - (e.elite ? 40 : 0);
          if (score < bd) { bd = score; best = e; }
        }
        w.linkTo = best; if (best) best.linkedBy = w;
      }
    }

    // ------------------------------------------------------------ 伤害修正
    function front(e, o) {
      if (!o.dir) return false;
      var fa = Math.cos(e.face), fs = Math.sin(e.face), dot = -(o.dir[0] * fs + o.dir[1] * fa);
      return dot > 0.35;
    }
    function dmgIn(e, v, o) {
      v *= SUP.out;
      if (e.boss && thrill() && e.hp < e.max * ((X.thrill || {}).bossLow || 0.2)) v *= (X.thrill || {}).bossTake || 1.25;
      if (st.bossDmg && e.boss) v *= 1 + st.bossDmg;
      if (setN('hunter') >= 4 && (e.boss || e.elite)) v *= 1.2;
      var hard = e.tx === 'guard' || e.tx === 'armored' || e.tx === 'prism' || e.shield || e.armor;
      if (hard && (st.shieldDmg || setN('hunter') >= 2)) v *= 1 + (st.shieldDmg || 0) + (setN('hunter') >= 2 ? 0.25 : 0);
      if (CH === 'coral' && o.elem === 'spark' && ARENA && ARENA.wet && ARENA.wet(e)) v *= 1.5;   // 涨潮：泡在水里的怪导电
      if (e.boss && e.tx && e.tx.storm) { say('lock', e.x, e.z, '蓄力中，先打石柱！', 'block', 1.6); return 0; }
      if (o.true) return v;
      if (e.boss) {
        var b = e;
        var hs = countHealers(b);
        if (hs) { say('heal', b.x, b.z, '小菇在给它回血', 'block', 2.2); v *= 0.3; }
        return v;
      }
      if (e.linkedBy && !e.linkedBy.dead) { say('w' + e.uid, e.x, e.z, '蜜线保护', 'block', 1.4); return 0; }
      if (e.tx === 'guard' && !e.gBroke) {
        if (o.charge) { e.gBroke = true; F.shardBurst(e.x, 0.8, e.z, 12, 0xf2c98a, 4); say('gb' + e.uid, e.x, e.z, '破盾！'); return v; }
        if (!o.back && front(e, o)) { say('g' + e.uid, e.x, e.z, '挡', 'block', 0.6); return v * 0.1; }
      }
      if (e.tx === 'prism' && e.prOn > 0) {
        if (!o.react && B.t > (e.prCd || 0) && p.inv <= 0) { e.prCd = B.t + 0.8; I.hurt(Math.min(p.max * 0.05, v * 0.25) + 1, e.x, e.z); B.lastSrc = { src: 'prism' }; say('pr' + e.uid, e.x, e.z, '反伤！', 'hurt', 0.8); }
        return 0;
      }
      if (e.tx === 'armored' && !(e.softT > 0)) { say('ar' + e.uid, e.x, e.z, '硬壳', 'block', 0.9); return v * 0.2; }
      return v;
    }
    function hurtIn(v) {
      v *= SUP.inn;
      if (thrill()) {
        var TH = X.thrill || {};
        if (p.hp < p.max * (TH.lowHp || 0.35)) v *= TH.take || 0.8;
        if (B.lastSrc && B.lastSrc.tx === 'storm') v = Math.min(v, Math.max(1, p.hp - p.max * (TH.stormFloor || 0.12)));
      }
      if (setN('warm') >= 4 && B.t < (B.warmT || 0)) v *= 0.75;
      if (setN('warm') >= 4) B.warmT = B.t + 3;
      return v;
    }

    // ------------------------------------------------------------ 3. 元素连锁（0.10.208 双层螺旋暖焰龙卷，池化复用）
    var tors = [], torGeo = null, torPool = [], reactCd = {};
    var TOR_VS = 'uniform float uTime; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; float y=uv.y; p.x+=sin(y*5.0+uTime*6.0)*0.16*y; p.z+=cos(y*4.0+uTime*5.0)*0.12*y; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }';
    var TOR_FS = 'uniform float uTime; uniform float uA; uniform float uDir; uniform vec3 uC1; uniform vec3 uC2; varying vec2 vUv;' +
      'void main(){ float a=vUv.x*6.2832; float y=vUv.y; float s=sin(a*3.0+y*10.0*uDir-uTime*15.0*uDir)*0.5+0.5; float s2=sin(a*7.0-y*6.0+uTime*10.0)*0.5+0.5;' +
      ' float str=smoothstep(0.3,0.92,s)*0.85+s2*0.22; vec3 c=mix(uC1,uC2,y); c=mix(c,vec3(1.0,0.97,0.9),smoothstep(0.8,1.0,s)*0.55);' +
      ' float fade=smoothstep(0.0,0.14,y)*(1.0-smoothstep(0.78,1.0,y)); gl_FragColor=vec4(c, uA*str*fade*0.82); }';
    function makeTorMat(c1, c2, dir) {
      return new T.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uDir: { value: dir }, uC1: { value: new T.Color(c1) }, uC2: { value: new T.Color(c2) } }, vertexShader: TOR_VS, fragmentShader: TOR_FS, transparent: true, depthWrite: false, side: T.DoubleSide });
    }
    function torMeshFor(slot) {
      if (!torGeo) {
        torGeo = new T.CylinderGeometry(1.15, 0.2, 3.2, 28, 10, true); torGeo.translate(0, 1.6, 0);
      }
      var g = torPool[slot];
      if (!g) {
        g = new T.Group();
        var outer = new T.Mesh(torGeo, makeTorMat(0xf2a072, 0xfff0d8, 1)), inner = new T.Mesh(torGeo, makeTorMat(0xe98a6a, 0xffd98a, -1));
        inner.scale.set(0.66, 0.92, 0.66); outer.renderOrder = 7; inner.renderOrder = 6;
        g.add(outer); g.add(inner); g.visible = false; root.add(g); torPool[slot] = g;
      }
      return g;
    }
    function cd(k, s) { if ((reactCd[k] || -9) > B.t) return false; reactCd[k] = B.t + s; return true; }
    function hit(e, v, o) {
      if (o.react || e.dead && !e.boss) { /* 倒下的也可以触发碎冰 */ }
      if (o.react) return;
      if (o.elem === 'burn') e.burnT = 3;
      if (o.elem === 'spark' && (B.skills.spark | 0) >= 3) e.burnT = Math.max(e.burnT || 0, 2);
      // 冰封 + 重击 / 雷 → 碎冰爆射
      if (!e.boss && (e.frozen > 0 || e.chill >= 2) && (o.charge || o.elem === 'spark' || o.src === 'super') && cd('ice' + e.uid, 1)) {
        e.frozen = 0;
        I.each(e.x, e.z, 3.2, function (f) { if (f === e) return; var fx0 = f.x - e.x, fz0 = f.z - e.z, d = Math.sqrt(fx0 * fx0 + fz0 * fz0) || 1; I.damage(f, 22 * st.atk, { elem: 'frost', react: true, crit: false, knock: 6, dir: [fx0 / d, fz0 / d], src: 'react' }); if (!f.boss && !f.dead) { I.chill(f, 1); if (!(f.frozen > 0)) { f.frozen = 1.6; f.st = 'chase'; if (f.atk) I.dropAtk(f.atk); } } });
        F.shardBurst(e.x, 0.8, e.z, 18, 0xcff3ff, 6); F.ring(e.x, e.z, 3.2, 0xcff3ff, 0.4);
        say('r-ice', e.x, e.z, '碎冰爆射！'); B.gauge = Math.min(100, B.gauge + 4); sfx('ice');
      }
      // 灼烧 + 风（花瓣、风刃）→ 暖焰龙卷
      if ((e.burnT > 0) && (o.elem === 'petal' || o.elem === 'wind') && tors.length < 3 && cd('tor', 1.4)) {
        tors.push({ x: e.x, z: e.z, t: 0, life: 4.5, tick: 0, ry: 0 });
        say('r-tor', e.x, e.z, '暖焰龙卷！'); B.gauge = Math.min(100, B.gauge + 4); sfx('wind');
      }
      // 星云标记 + 闪电 → 星网过载（真伤）
      if (o.elem === 'spark' && e.nebT > 0 && cd('web', 1.5)) {
        var list = [], es = B.enemies;
        for (var wi = 0; wi < es.length && list.length < 8; wi++) {
          var f0 = es[wi]; if (f0.dead || !(f0.nebT > 0)) continue;
          var dx0 = f0.x - e.x, dz0 = f0.z - e.z;
          if (dx0 * dx0 + dz0 * dz0 < 100) list.push(f0);
        }
        if (B.boss && !B.boss.dead && B.boss.nebT > 0) list.push(B.boss);
        var prev = e;
        for (var lj = 0; lj < list.length; lj++) { var f1 = list[lj]; F.bolt([[prev.x, 1.2, prev.z], [f1.x, 1.2, f1.z]], 0xd9c8ff, 0.12, 0.3, 0.3); prev = f1; I.damage(f1, 26 * st.atk, { elem: 'nebula', react: true, true: true, crit: false, src: 'react' }); }
        say('r-web', e.x, e.z, '星网过载！'); B.gauge = Math.min(100, B.gauge + 5); sfx('zap');
      }
    }
    function updateTors(dt) {
      for (var i = tors.length - 1; i >= 0; i--) {
        var t = tors[i]; t.t += dt; t.tick -= dt;
        var tg = I.nearest(t.x, t.z, 9);
        if (tg) { var dx = tg.x - t.x, dz = tg.z - t.z, d = Math.sqrt(dx * dx + dz * dz) || 1; t.x += dx / d * 3.6 * dt; t.z += dz / d * 3.6 * dt; }
        if (t.tick <= 0) { t.tick = 0.28; I.each(t.x, t.z, 1.9, function (f) { I.damage(f, 9 * st.atk, { elem: 'burn', react: true, crit: false, src: 'react' }); f.burnT = 3; }); }
        if (Math.random() < 0.8) F.burst(t.x + rr(-0.5, 0.5), rr(0.3, 2.4), t.z + rr(-0.5, 0.5), { n: 1, colors: [0xffb36b, 0xffd98a, 0xfff2d0], shape: 'dot', speed: 1.5, up: 2, grav: -1, size: 0.5, life: 0.5 });
        if (Math.random() < 0.5) { var oa = rr(0, TAU), orr = rr(0.4, 1.1); F.burst(t.x + Math.sin(oa) * orr, rr(0.4, 2.8), t.z + Math.cos(oa) * orr, { n: 1, colors: [0xe8c9a0, 0xf6b26b], shapes: ['leaf', 'petal'], dir: [Math.cos(oa), -Math.sin(oa)], speed: 4, up: 1.5, grav: -0.5, size: 0.32, life: 0.5, spin: 14 }); }
        t.ry += dt * 9;
        if (t.t >= t.life) tors.splice(i, 1);
      }
      for (var ti = 0; ti < tors.length; ti++) {
        var tr = tors[ti], g = torMeshFor(ti);
        var k = Math.min(1, tr.t * 3) * Math.min(1, (tr.life - tr.t) * 2);
        g.visible = true; g.position.set(tr.x, 0, tr.z); g.scale.set(k, k, k);
        for (var ci = 0; ci < g.children.length; ci++) {
          var ch = g.children[ci];
          ch.material.uniforms.uTime.value = B.real; ch.material.uniforms.uA.value = k;
          ch.rotation.y += dt * (ci ? -6 : 9);
        }
      }
      for (var tj = tors.length; tj < torPool.length; tj++) if (torPool[tj]) torPool[tj].visible = false;
    }

    function killed(e) {
      if (e.tx === 'pine') {
        var x = e.x, z = e.z, dmg = e.dmg * 1.8;
        I.windup(null, 'circle', { x: x, z: z, r: 2.6, time: 0.85, dmg: dmg, red: true, src: 'pine' });
        B.later.push({ at: B.t + 0.85, fn: function () {
          F.ring(x, z, 2.8, 0xffa07a, 0.45); F.burst(x, 0.5, z, { n: 22, colors: [0xffa07a, 0xffd98a, 0xffffff], shapes: ['dot', 'spark'], speed: 7, up: 5, size: 0.55, life: 0.6 }); B.shake = Math.max(B.shake, 0.35); sfx('boom');
          I.each(x, z, 2.6, function (f) { if (f.dead) return; var fx0 = f.x - x, fz0 = f.z - z, d = Math.sqrt(fx0 * fx0 + fz0 * fz0) || 1; I.damage(f, 30 * st.atk, { react: true, crit: false, knock: 8, dir: [fx0 / d, fz0 / d], src: 'react' }); });
        } });
      }
      if (setN('warm') >= 2 && p.hp > 0) p.hp = Math.min(p.max, p.hp + Math.max(1, Math.round(p.max * 0.01)));
      if (setN('gale') >= 4) { B.galeN = (B.galeN | 0) + 1; if (B.galeN >= 25) { B.galeN = 0; F.ring(p.x, p.z, 5, 0x9fe3c4, 0.5); I.each(p.x, p.z, 5, function (f) { I.damage(f, 30 * st.atk, { react: true, crit: false, knock: 7, dir: [(f.x - p.x) / 4, (f.z - p.z) / 4], src: 'react' }); }); sfx('wind'); } }
    }

    // 击飞保龄球；场地规则
    function enemyPost(e, dt) {
      if (e.softT > 0) e.softT -= dt;
      if (e.burnT > 0) { e.burnT -= dt; if (Math.random() < 0.15) F.burst(e.x, 1, e.z, { n: 1, color: 0xffb36b, shape: 'dot', speed: 1, up: 2, grav: -1, size: 0.35, life: 0.4 }); }
      if (e.txLift > 0) { e.txLift -= dt * 2.6; e.lift = Math.max(0, e.txLift); }
      var sp2 = e.kx * e.kx + e.kz * e.kz;
      if (sp2 > 64 && !e.boss) {
        var sp = Math.sqrt(sp2), es = B.enemies;
        for (var i = 0; i < es.length; i++) {
          var f = es[i]; if (f === e || f.dead || (f.bowlCd || 0) > B.t) continue;
          var dx = f.x - e.x, dz = f.z - e.z, rr0 = e.r + f.r + 0.2;
          if (dx * dx + dz * dz > rr0 * rr0) continue;
          var d = Math.sqrt(dx * dx + dz * dz) || 1;
          f.bowlCd = B.t + 0.5;
          I.damage(f, 6 * st.atk + sp * 0.8, { react: true, crit: false, knock: sp * 0.6, dir: [dx / d, dz / d], src: 'react' });
          say('bowl', f.x, f.z, '保龄球！', 'big', 2.5);
        }
      }
      if (ARENA) ARENA.enemyPost(e, dt);
    }

    // ------------------------------------------------------------ 2. 首领：回血小菇 + 半血蓄力
    function bossStart(b) {
      b.tx = { heal: CH === 'cream' && !b.guild && !b.timed, h0: false, hT: 0, storm: null, stormDone: b.guild || b.timed ? true : false };
      if (thrill()) B.clutchMax = (X.thrill || {}).saves || 3;
    }
    // 0.10.207 第 1 章还没通关的首领战（不含公会、塔）
    function thrill() { var b = B.boss; return CH === 'cream' && !!B.firstClear && !B.special && !DF.tower && DF.id !== 'tower' && !!b && !b.guild && !b.timed; }
    // ---- 掩体：首领蓄力时在奶蛙身边升起一块石头；石头背对首领的那一片是安全区（池化复用）
    var CV = X.cover || {}, cover = null, coverPool = null;
    function ensureCoverPool() {
      if (coverPool) return coverPool;
      var sg = new T.DodecahedronGeometry(1, 0); sg.scale(1, 0.85, 1);
      var sm = mat(0x9c8a74);
      var stone = new T.Mesh(sg, sm); stone.visible = false; root.add(stone);
      var zPos = new Float32Array(18);
      var zAttr = new T.BufferAttribute(zPos, 3); zAttr.setUsage(T.DynamicDrawUsage);
      var zg = new T.BufferGeometry(); zg.setAttribute('position', zAttr);
      var zm = new T.MeshBasicMaterial({ color: 0xfff3cf, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      var zone = new T.Mesh(zg, zm); zone.renderOrder = 30; zone.frustumCulled = false; zone.visible = false; root.add(zone);
      coverPool = { stone: stone, sg: sg, sm: sm, zone: zone, zg: zg, zPos: zPos, zAttr: zAttr, zm: zm };
      return coverPool;
    }
    function makeCover(b) {
      var dx = p.x - b.x, dz = p.z - b.z, d = Math.sqrt(dx * dx + dz * dz); if (d < 0.6) { dx = 0; dz = 1; d = 1; }   // 贴着首领时往镜头这一侧升起
      var ux = dx / d, uz = dz / d;
      var near = CH === 'cream', lat = rr.apply(null, near ? (CV.nearLat || [1.4, 2.2]) : (CV.farLat || [3.2, 4.6])) * (Math.random() < 0.5 ? -1 : 1);
      var dist = clamp(d - (near ? 1.8 : 1.2), (b.r || 1.5) + 2.2, 9);
      var cx = b.x + ux * dist - uz * lat, cz = b.z + uz * dist + ux * lat;
      var cr = Math.sqrt(cx * cx + cz * cz), lim = AR - 3.5; if (cr > lim) { cx *= lim / cr; cz *= lim / cr; }
      var vx = cx - b.x, vz = cz - b.z, vl = Math.sqrt(vx * vx + vz * vz) || 1; ux = vx / vl; uz = vz / vl;
      var c = { x: cx, z: cz, r: CV.r || 1.25, ux: ux, uz: uz, len: near ? (CV.len || 5.5) : DF.id === 'nightmare' ? (CV.lenNightmare || 3.6) : (CV.lenLater || 4.6), t: 0 };
      var cp = ensureCoverPool();
      cp.stone.scale.setScalar(c.r); cp.stone.position.set(cx, -2, cz); cp.stone.rotation.y = Math.random() * 3; cp.stone.visible = true;
      var a0 = c.r * 0.35, a1 = c.r + c.len, w0 = c.r * 0.9 + a0 * 0.15, w1 = c.r * 0.9 + a1 * 0.15, nx = -uz, nz = ux;
      var p0x = cx + ux * a0 - nx * w0, p0z = cz + uz * a0 - nz * w0;
      var p1x = cx + ux * a0 + nx * w0, p1z = cz + uz * a0 + nz * w0;
      var p2x = cx + ux * a1 + nx * w1, p2z = cz + uz * a1 + nz * w1;
      var p3x = cx + ux * a1 - nx * w1, p3z = cz + uz * a1 - nz * w1;
      var zp = cp.zPos;
      zp[0] = p0x; zp[1] = 0.08; zp[2] = p0z; zp[3] = p1x; zp[4] = 0.08; zp[5] = p1z; zp[6] = p2x; zp[7] = 0.08; zp[8] = p2z;
      zp[9] = p0x; zp[10] = 0.08; zp[11] = p0z; zp[12] = p2x; zp[13] = 0.08; zp[14] = p2z; zp[15] = p3x; zp[16] = 0.08; zp[17] = p3z;
      cp.zAttr.needsUpdate = true;
      cp.zm.opacity = 0; cp.zone.visible = true;
      c.m = cp.stone; c.zm = cp.zm; c.zone = cp.zone;
      return c;
    }
    function inShade(x, z) {
      var c = cover; if (!c) return false;
      var qx = x - c.x, qz = z - c.z, al = qx * c.ux + qz * c.uz, pe = Math.abs(-qx * c.uz + qz * c.ux);
      return al > c.r * 0.35 && al < c.r + c.len && pe < c.r * 0.9 + al * 0.15;
    }
    function dropCover() {
      if (!cover) return;
      if (coverPool) { coverPool.stone.visible = false; coverPool.zone.visible = false; }
      cover = null;
    }
    function coverTick(dt) {
      var c = cover; if (!c) return;
      c.t += dt; c.m.position.y = Math.min(c.r * 0.55, -2 + c.t * 9);
      c.zm.opacity = Math.min(0.92, c.t * 2) * (0.8 + 0.2 * Math.sin(B.real * 6));
      // 奶蛙不穿过石头
      var dx = p.x - c.x, dz = p.z - c.z, d = Math.sqrt(dx * dx + dz * dz), mr = c.r + 0.45;
      if (d < mr && d > 1e-4) { p.x = c.x + dx / d * mr; p.z = c.z + dz / d * mr; }
      if (!inShade(p.x, p.z)) say('cover', p.x, p.z, '躲到石头后面！', 'big', 2.2);
    }
    function startStorm(b) {
      var S = b.tx;
      B.atks.slice().forEach(function (a) { if (a.src === 'boss') I.dropAtk(a); });
      b.roll = null; b.jumping = 0;
      var pills = [];
      for (var i = 0; i < 3; i++) {
        var a = i * TAU / 3 + rr(-0.3, 0.3), x = clamp(b.x + Math.sin(a) * 5.5, -AR + 2.5, AR - 2.5), z = clamp(b.z + Math.cos(a) * 5.5, -AR + 2.5, AR - 2.5);
        var e = I.spawn('pillar', x, z, false); e.tx = 'pillar'; e.ax = x; e.az = z; e.hp = e.max = Math.round(Math.max(60, b.max * (X.pillarHp || 0.032)));
        e.st = 'chase'; e.pil = { x: x, y: -2.6, z: z, burst: false }; pills.push(e);
      }
      dropCover(); cover = makeCover(b);
      var prep = I.windup(null, 'circle', { x: b.x, z: b.z, r: AR + 4, time: CH === 'cream' ? (CV.prepCh1 || 3.4) : (X.stormPrep || 2.8), dmg: 0, red: true, src: 'storm' }); prep.noHit = true; prep.tx = 'stormPrep'; prep.safe = inShade;
      S.storm = { t: 0, pills: pills, prep: prep, hit: null };
      ui.banner('首领在蓄力全屏震波！', '躲到石头后面的亮区；也可以打碎 3 根石柱，或者黄光时弹刀'); sfx('boss');
      if (ui.storm) ui.storm(true);
    }
    function endStorm(b, how) {
      var S = b.tx, sm = S.storm; if (!sm) return;
      if (sm.prep) I.dropAtk(sm.prep); if (sm.hit) I.dropAtk(sm.hit);
      dropCover();
      for (var i = 0; i < sm.pills.length; i++) { var ep = sm.pills[i]; ep.dead = true; ep.deadT = 9; ep.pil = null; }
      B.enemies = B.enemies.filter(function (e) { return sm.pills.indexOf(e) < 0; });
      S.storm = null; S.stormDone = true;
      if (ui.storm) ui.storm(false);
      if (how === 'hide') {
        b.broken = CV.hideBreak || 3.5; b.stag = 0; B.shake = 0.6; F.ring(b.x, b.z, 7, 0xfff3cf, 0.6);
        ui.banner('躲过去了！', (b.BC.name.split(' · ')[0]) + '累得喘气，快输出'); sfx('break');
      }
      if (how === 'broken' || how === 'parry') {
        b.broken = 5; b.stag = 0; B.stop = 0.18; B.shake = 0.7; F.ring(b.x, b.z, 7, 0xffe08a, 0.6);
        ui.banner(how === 'parry' ? '打断了！' : '石柱全碎！', (b.BC.name.split(' · ')[0]) + '摔倒了，快输出'); sfx('break');
        if (ui.comboReady) ui.comboReady(b); else if (ui.petStrike) ui.petStrike(b);
      }
    }
    function bossTick(b, dt) {
      var S = b.tx; if (!S || b.dead) return false;
      if (b.st === 'enter') return false;
      // 第一章：开场两只回血小菇；全死了以后 20 秒再叫一次（半血蓄力之前）
      if (S.heal) {
        if (!S.h0) { S.h0 = true; spawnHealer(b); spawnHealer(b); }
        var hs = countHealers(b);
        if (hs) { b.hp = Math.min(b.max, b.hp + b.max * (X.healPer || 0.005) * hs * dt); }
        else { S.hT += dt; if (S.hT > 20 && !S.stormDone && b.hp / b.max > 0.55) { S.hT = 0; spawnHealer(b); spawnHealer(b); ui.num(b.x, 4.6, b.z, '小菇，来帮忙！', 'block'); } }
      }
      if (!S.storm && !S.stormDone && b.hp / b.max <= (X.stormAt || 0.5)) startStorm(b);
      if (S.storm) {
        var sm = S.storm; sm.t += dt;
        var allDead = true;
        for (var pi = 0; pi < sm.pills.length; pi++) {
          var pe = sm.pills[pi];
          if (pe.pil) {
            pe.pil.y = Math.min(0, -2.6 + sm.t * 6);
            if (pe.dead && !pe.pil.burst) { pe.pil.burst = true; F.shardBurst(pe.x, 1.2, pe.z, 16, 0xd8c7a8, 5); }
          }
          if (!pe.dead) allDead = false;
        }
        if (allDead) { endStorm(b, 'broken'); return false; }
        b.sq = 0.12 * Math.sin(sm.t * 20); b.face += dt * 2;
        if (Math.random() < 0.5) F.burst(b.x + rr(-1, 1), rr(1, 3.5), b.z + rr(-1, 1), { n: 1, colors: [0xff9a8a, 0xffd98a], shape: 'spark', speed: 2, up: 3, grav: -1, size: 0.5, life: 0.5 });
        if (sm.hit && B.atks.indexOf(sm.hit) < 0) { endStorm(b, sm.hit.dodged ? 'hide' : 'done'); return false; }
        if (!sm.hit && (!sm.prep || B.atks.indexOf(sm.prep) < 0)) { endStorm(b, 'done'); return false; }
        return true;
      }
      return false;
    }
    // 只亮光不伤人的预警到点（蓄力 → 最后的黄光窗口）
    function atkEnd(a) {
      if (a.tx !== 'stormPrep' || !B.boss || !B.boss.tx || !B.boss.tx.storm) return;
      var b = B.boss, sm = b.tx.storm;
      var dmg = p.max * (X.stormDmg || 0.92) / Math.max(0.3, 1 - (st.armor || 0));
      var h = I.windup(null, 'circle', { x: b.x, z: b.z, r: AR + 4, time: X.stormWindow || 0.7, dmg: dmg, red: false, src: 'boss' });
      h.boss = b; h.tx = 'storm'; h.safe = inShade; sm.hit = h; sm.prep = null;
      ui.num(p.x, 3, p.z, '黄光！点攻击弹刀', 'big');
    }
    function parry(kind, a) {
      if (kind !== 'parry' || !a) return;
      if (a.tx === 'storm' && B.boss && B.boss.tx && B.boss.tx.storm) { endStorm(B.boss, 'parry'); return; }
      var e = a.e; if (e && e.tx === 'prism' && e.prOn > 0) { e.prOn = 0; e.prT = 6; F.shardBurst(e.x, 1, e.z, 12, 0xcfe3ff, 5); say('pp' + e.uid, e.x, e.z, '戳破泡泡！'); }
    }

    // ------------------------------------------------------------ 4. 超武
    var WID = (ctx.weapon && ctx.weapon.id) || 'staff';
    var SUPER = { blades: { name: '次元斩 · 薄荷双刃', tip: '每 9 秒：画面一暗，金色丝线划过身边所有点心怪，随后整片碎裂' },
      hammer: { name: '破土石柱 · 饼干重锤', tip: '每 9 秒：三圈石柱从地里顶出来，把怪抛上天' },
      staff: { name: '星云黑洞 · 星糖法杖', tip: '每 9 秒：在怪最多的地方开一个星云黑洞吸住它们，再落一场流星雨' } };
    function cards(opts) {
      if (B.superW || B.special) return;
      if (B.level >= (X.superLv || 8) && Object.keys(B.mods).length >= 1) opts.push({ kind: 'super', id: 'super', w: 40, tier: 4, sup: SUPER[WID] || SUPER.staff });
    }
    function takeSuper() { B.superW = true; B.superT = 2; ui.banner('超武觉醒！', (SUPER[WID] || SUPER.staff).name); sfx('awaken'); }
    var fx = [];   // 超武的临时效果（石柱走 pillarIM，黑洞走 F.vortex 对象池）
    function castSuper() {
      var tg = I.cluster(p.x, p.z, 11) || I.nearest(p.x, p.z, 11); if (!tg) { B.superT = 1; return; }
      if (ui.spot) ui.spot(0.45);
      B.stop = Math.max(B.stop, 0.08); B.zoom = 1;
      var cx = tg.x, cz = tg.z;
      B.later.push({ at: B.t + 0.45, fn: function () {
        if (WID === 'blades') {
          var list = [], es = B.enemies;
          for (var bi = 0; bi < es.length && list.length < 14; bi++) {
            var e0 = es[bi]; if (e0.dead) continue;
            var dx0 = e0.x - p.x, dz0 = e0.z - p.z;
            if (dx0 * dx0 + dz0 * dz0 < 121) list.push(e0);
          }
          if (B.boss && !B.boss.dead) { var bdx = B.boss.x - p.x, bdz = B.boss.z - p.z; if (bdx * bdx + bdz * bdz < 169) list.push(B.boss); }
          for (var li = 0; li < list.length; li++) { var e1 = list[li], a = rr(0, TAU), L = 3.2; F.bolt([[e1.x - Math.sin(a) * L, 1.1, e1.z - Math.cos(a) * L], [e1.x + Math.sin(a) * L, 1.1, e1.z + Math.cos(a) * L]], 0xffe08a, 0.1, 0.55, 0.05); }
          sfx('slash');
          B.later.push({ at: B.t + 0.35, fn: function () { for (var lj = 0; lj < list.length; lj++) { var e2 = list[lj]; if (e2.dead) continue; F.shardBurst(e2.x, 1, e2.z, 8, 0xffe08a, 5); I.damage(e2, (e2.boss ? 140 : 55) * st.atk, { crit: true, src: 'super', elem: 'gold' }); } B.shake = 0.6; sfx('boom'); } });
        } else if (WID === 'hammer') {
          [2.4, 4.4, 6.4].forEach(function (R, k) {
            B.later.push({ at: B.t + k * 0.16, fn: function () {
              F.ring(p.x, p.z, R, 0xe8d6b8, 0.45);
              var n = Math.round(R * 2.2);
              for (var j = 0; j < n; j++) {
                var a = j * TAU / n + k, x = p.x + Math.sin(a) * R, z = p.z + Math.cos(a) * R;
                fx.push({ x: x, y: -2, z: z, ry: a * 3, sx: 0.5, sy: 0.8, sz: 0.5, t: 0, life: 0.9, kind: 'pillar' });
                if (j % 2 === 0) { F.burst(x, 0.3, z, { n: 4, colors: [0xe8d6b8, 0xcdb594], shape: 'dot', speed: 3, up: 4, size: 0.6, life: 0.6 }); F.shardBurst(x, 0.4, z, 3, 0xd9c3a0, 3); }
              }
              I.each(p.x, p.z, R + 0.8, function (e) { var ex = e.x - p.x, ez = e.z - p.z, d = Math.sqrt(ex * ex + ez * ez); if (d < R - 1.4) return; I.damage(e, (e.boss ? 90 : 45) * st.atk, { charge: true, src: 'super', knock: 9, dir: [ex / (d || 1), ez / (d || 1)] }); if (!e.boss) e.txLift = 2.2; });
              B.shake = 0.5; sfx('slam');
            } });
          });
        } else {
          var vx = F.vortex ? F.vortex(cx, cz, 3.4, { h: 1.6, core: 1.1 }) : null;   // 0.10.208 新黑洞
          F.ring(cx, cz, 5.5, 0xd9c8ff, 0.5); F.ring(cx, cz, 3.6, 0xfff3e2, 0.4);
          fx.push({ vx: vx, t: 0, life: 2.2, kind: 'hole', x: cx, z: cz, tick: 0 });
          sfx('magic');
        }
      } });
      B.superT = X.superCd || 9;
    }
    function updateFx(dt) {
      for (var i = fx.length - 1; i >= 0; i--) {
        var f = fx[i]; f.t += dt;
        if (f.kind === 'pillar') { var k = f.t / f.life; f.y = k < 0.3 ? -2 + k / 0.3 * 2 : k > 0.75 ? -(k - 0.75) / 0.25 * 2 : 0; }
        if (f.kind === 'hole') {
          var s = Math.min(1, f.t * 2.4) * (f.t > f.life ? Math.max(0, 1 - (f.t - f.life) / 0.2) : 1);
          if (f.vx) F.vortexSet(f.vx, { k: f.t > f.life ? s * 0.6 : s * (1 + Math.sin(B.real * 7) * 0.03) });
          var es = B.enemies;
          for (var ei = 0; ei < es.length; ei++) {
            var e = es[ei]; if (e.dead) continue;
            var dx = f.x - e.x, dz = f.z - e.z, d2 = dx * dx + dz * dz;
            if (d2 < 49 && d2 > 0.16) { var d = Math.sqrt(d2); e.x += dx / d * 6 * dt; e.z += dz / d * 6 * dt; }
          }
          f.tick -= dt; if (f.tick <= 0) { f.tick = 0.3; I.each(f.x, f.z, 2.2, function (e) { I.damage(e, 8 * st.atk, { elem: 'nebula', crit: false, src: 'super' }); e.nebT = Math.max(e.nebT || 0, 3); }); }
          if (f.t >= f.life && !f.rain) {
            f.rain = true; if (F.vortexBoom) F.vortexBoom(f.x, f.z, 3.4); B.shake = 0.7; B.stop = Math.max(B.stop, 0.08);
            for (var q = 0; q < 7; q++) (function (q) { B.later.push({ at: B.t + q * 0.09, fn: function () { var x = f.x + rr(-3, 3), z = f.z + rr(-3, 3); F.bolt([[x + 3, 9, z - 2], [x, 0.4, z]], 0xffe08a, 0.26, 0.32, 0.05); F.bolt([[x + 3.1, 9, z - 2.05], [x, 0.4, z]], 0xfff3e2, 0.09, 0.22, 0.02); F.ring(x, z, 2, 0xffe08a, 0.35); F.burst(x, 0.5, z, { n: 9, colors: [0xffe08a, 0xfff3e2, 0xd9c8ff], shapes: ['star', 'spark'], speed: 6, up: 4, size: 0.45, life: 0.55 }); I.each(x, z, 2, function (e) { I.damage(e, (e.boss ? 70 : 40) * st.atk, { src: 'super', elem: 'gold' }); }); B.shake = 0.35; sfx('boom'); } }); })(q);
          }
        }
        if (f.t >= f.life + (f.kind === 'hole' ? 0.2 : 0)) {
          if (f.vx) F.vortexFree(f.vx);
          fx.splice(i, 1);
        }
      }
    }

    // ------------------------------------------------------------ 场地规则（exp-arena.js）
    var ARENA = window.NaiwaExpArena ? window.NaiwaExpArena.create(I, { root: root, mat: mat, say: say }) : null;

    // ------------------------------------------------------------ 每帧
    var linkT = 0;
    function update(edt, dt) {
      linkT -= edt; if (linkT <= 0) { linkT = 0.5; witchLinks(); }
      var es = B.enemies;
      for (var i = 0; i < es.length; i++) {
        var e = es[i];
        if (e.tx === 'prism' && !e.dead) { e.prT -= edt; if (e.prOn > 0) { e.prOn -= edt; if (e.prOn <= 0) e.prT = X.prismEvery || 6.5; } else if (e.prT <= 0) { e.prOn = X.prismOn || 2.2; F.ring(e.x, e.z, 1.6, 0xcfe3ff, 0.3); } }
      }
      updateTors(edt); updateFx(dt); coverTick(edt);
      if (B.superW) { B.superT -= dt; if (B.superT <= 0 && B.stage && !B.stage.done) castSuper(); }
      if (ARENA) ARENA.update(edt, dt);
    }
    function sync() {
      var si = 0, li = 0, bi = 0, hi = 0, pi = 0;
      var ba = badgeIM.instanceMatrix.array, bua = bubbleIM.instanceMatrix.array, sha = shieldIM.instanceMatrix.array, pa = pillarIM.instanceMatrix.array;
      var es = B.enemies, real = B.real, bWave = Math.sin(real * 10) * 0.05;
      for (var i = 0; i < es.length; i++) {
        var e = es[i]; if (e.dead || !e.tx || e.tx === 'pillar') continue;
        var head = (e.r * 2.4 + 0.9) * (e.sc || 1) + (e.lift || 0);
        if (si < MAX_BADGES) {
          var bo = si * 16;
          ba[bo + 12] = e.x; ba[bo + 13] = head + 0.4 + Math.sin(real * 3 + e.seed) * 0.06; ba[bo + 14] = e.z;
          badgeTiles[si] = ICON_IDX[e.tx] || 0;
          si++;
        }
        if (e.tx === 'witch' && e.linkTo && !e.linkTo.dead && li < MAX_LINKS) putLink(li++, 0xf2c450, e.x, 1.3, e.z, e.linkTo.x, 1.0, e.linkTo.z);
        if (e.tx === 'healer' && e.healTo && !e.healTo.dead && li < MAX_LINKS) putLink(li++, 0x9cd49a, e.x, 1.0, e.z, e.healTo.x, 2.2, e.healTo.z);
        if (e.tx === 'prism' && e.prOn > 0 && bi < MAX_BUBBLES) {
          var bs = e.r * 2 + 0.6 + bWave, buo = bi * 16;
          bua[buo] = bs; bua[buo + 1] = 0; bua[buo + 2] = 0; bua[buo + 3] = 0;
          bua[buo + 4] = 0; bua[buo + 5] = bs; bua[buo + 6] = 0; bua[buo + 7] = 0;
          bua[buo + 8] = 0; bua[buo + 9] = 0; bua[buo + 10] = bs; bua[buo + 11] = 0;
          bua[buo + 12] = e.x; bua[buo + 13] = 0.9 + (e.lift || 0); bua[buo + 14] = e.z; bua[buo + 15] = 1;
          bi++;
        }
        if (e.tx === 'guard' && !e.gBroke && hi < MAX_SHIELDS) {
          var cf = Math.cos(e.face), sf = Math.sin(e.face), sho = hi * 16;
          sha[sho] = cf; sha[sho + 1] = 0; sha[sho + 2] = -sf; sha[sho + 3] = 0;
          sha[sho + 4] = 0; sha[sho + 5] = 1; sha[sho + 6] = 0; sha[sho + 7] = 0;
          sha[sho + 8] = sf; sha[sho + 9] = 0; sha[sho + 10] = cf; sha[sho + 11] = 0;
          sha[sho + 12] = e.x + sf * (e.r + 0.15); sha[sho + 13] = 0.75; sha[sho + 14] = e.z + cf * (e.r + 0.15); sha[sho + 15] = 1;
          hi++;
        }
      }
      // 石柱合批（首领蓄力石柱 + 重锤超武石柱）
      var sm = B.boss && B.boss.tx && B.boss.tx.storm;
      if (sm && sm.pills) {
        for (var k = 0; k < sm.pills.length && pi < MAX_PILLARS; k++) {
          var pe = sm.pills[k]; if (pe.dead || !pe.pil) continue;
          var po = pi * 16;
          pa[po] = 1; pa[po + 1] = 0; pa[po + 2] = 0; pa[po + 3] = 0;
          pa[po + 4] = 0; pa[po + 5] = 1; pa[po + 6] = 0; pa[po + 7] = 0;
          pa[po + 8] = 0; pa[po + 9] = 0; pa[po + 10] = 1; pa[po + 11] = 0;
          pa[po + 12] = pe.pil.x; pa[po + 13] = pe.pil.y; pa[po + 14] = pe.pil.z; pa[po + 15] = 1;
          pi++;
        }
      }
      for (var fi = 0; fi < fx.length && pi < MAX_PILLARS; fi++) {
        var pf = fx[fi]; if (pf.kind !== 'pillar') continue;
        var po2 = pi * 16, cp = pf.ry ? Math.cos(pf.ry) : 1, sp2 = pf.ry ? Math.sin(pf.ry) : 0;
        pa[po2] = cp * pf.sx; pa[po2 + 1] = 0; pa[po2 + 2] = -sp2 * pf.sx; pa[po2 + 3] = 0;
        pa[po2 + 4] = 0; pa[po2 + 5] = pf.sy; pa[po2 + 6] = 0; pa[po2 + 7] = 0;
        pa[po2 + 8] = sp2 * pf.sz; pa[po2 + 9] = 0; pa[po2 + 10] = cp * pf.sz; pa[po2 + 11] = 0;
        pa[po2 + 12] = pf.x; pa[po2 + 13] = pf.y; pa[po2 + 14] = pf.z; pa[po2 + 15] = 1;
        pi++;
      }
      badgeIM.count = si;
      if (si > 0 || prevSi > 0) { setRange(badgeIM.instanceMatrix, si * 16); setRange(badgeTileAttr, si); prevSi = si; }
      linkIM.count = li;
      if (li > 0 || prevLi > 0) { setRange(linkIM.instanceMatrix, li * 16); if (linkIM.instanceColor) setRange(linkIM.instanceColor, li * 3); prevLi = li; }
      bubbleIM.count = bi;
      if (bi > 0 || prevBi > 0) { setRange(bubbleIM.instanceMatrix, bi * 16); prevBi = bi; }
      shieldIM.count = hi;
      if (hi > 0 || prevHi > 0) { setRange(shieldIM.instanceMatrix, hi * 16); prevHi = hi; }
      pillarIM.count = pi;
      if (pi > 0 || prevPi > 0) { setRange(pillarIM.instanceMatrix, pi * 16); prevPi = pi; }
      if (ARENA) ARENA.sync();
    }
    function stage(S) {
      tors.length = 0; for (var i = 0; i < torPool.length; i++) if (torPool[i]) torPool[i].visible = false;
      for (var fi2 = 0; fi2 < fx.length; fi2++) if (fx[fi2].vx) F.vortexFree(fx[fi2].vx);
      fx.length = 0;
      if (ARENA) ARENA.stage(S);
    }
    function clear(S) { if (B.boss && B.boss.tx && B.boss.tx.storm) endStorm(B.boss, 'done'); dropCover(); if (ARENA) ARENA.clear(S); }
    function dispose() {
      for (var fi3 = 0; fi3 < fx.length; fi3++) if (fx[fi3].vx) F.vortexFree(fx[fi3].vx);
      if (ARENA) ARENA.dispose();
      scene.remove(root);
      try { if (badgeIM.dispose) badgeIM.dispose(); } catch (e) {}
      try { if (linkIM.dispose) linkIM.dispose(); } catch (e) {}
      try { if (bubbleIM.dispose) bubbleIM.dispose(); } catch (e) {}
      try { if (shieldIM.dispose) shieldIM.dispose(); } catch (e) {}
      try { if (pillarIM.dispose) pillarIM.dispose(); } catch (e) {}
      badgeGeo.dispose(); badgeMat.dispose(); atlasTex.dispose();
      LG.dispose(); linkMat.dispose();
      BG.dispose(); bubbleMat.dispose();
      SG.dispose(); shieldMat.dispose();
      pillarGeo.dispose(); pillarMat.dispose();
      if (torGeo) torGeo.dispose();
      for (var ti2 = 0; ti2 < torPool.length; ti2++) {
        var tg = torPool[ti2];
        if (tg && tg.children) tg.children.forEach(function (c) { if (c.material) c.material.dispose(); });
      }
      torPool.length = 0;
      if (coverPool) { coverPool.sg.dispose(); coverPool.sm.dispose(); coverPool.zg.dispose(); coverPool.zm.dispose(); coverPool = null; }
    }

    return {
      spawned: spawned, dmgIn: dmgIn, hurtIn: hurtIn, hit: hit, killed: killed, enemyAI: enemyAI, enemyPost: enemyPost,
      playerPost: function (dt) { if (ARENA) ARENA.playerPost(dt); },
      ball: function (b) { return ARENA ? ARENA.ball(b) : false; },
      mvMul: function () { return (ARENA ? ARENA.mvMul() : 1) * (setN('gale') >= 2 ? 1.1 : 1); },
      bossStart: bossStart, bossTick: bossTick, atkEnd: atkEnd, parry: parry,
      safeSpot: function () { var c = cover; if (!c || !B.boss || !B.boss.tx || !B.boss.tx.storm) return null; var al = c.r + Math.min(2, c.len * 0.4); return { x: c.x + c.ux * al, z: c.z + c.uz * al }; },
      cover: function () { return cover ? { x: c2(cover.x), z: c2(cover.z), shade: inShade(p.x, p.z) } : null; }, thrill: thrill,
      cards: cards, takeSuper: takeSuper, superInfo: function () { return SUPER[WID] || SUPER.staff; },
      stage: stage, clear: clear, update: update, sync: sync, dispose: dispose,
      arena: ARENA, sets: SETS, heal: countHealers,
      debug: null
    };
  }

  window.NaiwaExpTactics = { version: '0.1.0', create: create, tips: TIPS };
})();
