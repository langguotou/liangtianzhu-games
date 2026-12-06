/* 奶蛙小窝 · 冒险带宠物 NaiwaAdvPets 1.0（0.10.143）
 *
 * 冒险（点心守护）开局时，放在小窝里的宠物（最多 2 只）跟奶蛙一起出发，每种宠物一个技能（数值在 pets.config.js 的 adventure）。
 * 不改运行包：
 *   - 规则：NaiwaHost 在 state.beginAdventure 外面包了一层，开局时发 'adventureStart' 把这一局的规则引擎交过来；
 *           这里在引擎的 tick 外面再包一层，原来的一帧算完后让宠物行动。伤害走引擎自己的 damageMinion / damageEnemy
 *           （攻击来源写成 'pet:<品种>'，不会触发奶蛙自己的武器加成），护盾加在 shieldHp 上，回血走 healPlayer（梦魇难度引擎本身不让回血）。
 *   - 画面：包一层 renderer.render，冒险场景（body.adventure-mode，且奶蛙模型在这个场景里）画之前把宠物模型和特效放进去。
 * 伤害 = 奶蛙当前攻击力 × 技能倍率 × (1 + 亲密度等级 × lvBonus)；颜色只改外观，不加数值。
 * 不动局时、房间序号、命中数这些结算要核对的字段。
 */
(function () {
  'use strict';
  if (window.NaiwaAdvPets) return;
  var ALL = window.NAIWA_PETS_CONFIG || {};
  var CFG = ALL.adventure || {}, SK = CFG.skills || {};
  var H = null, A = null, T = null, rules = null, crew = [];
  var V = { group: null, scene: null, last: 0, fx: [], shots: [], tex: {}, shield: null };

  function P() { return window.NaiwaPets; }
  function rnd() { return Math.random(); }
  function lvOf(id) { var p = P() && P().state().pets[id]; return p ? P().level(p.exp) : 0; }
  function skinOf(id) { var p = P() && P().state().pets[id]; return p ? p.skin : 'base'; }
  // 同行的宠物：冒险营地里选的（最多 2 只）；没选过就是小窝里的
  function team() {
    if (!P()) return [];
    return (P().advTeam ? P().advTeam() : P().state().home).filter(function (id) { return SK[id]; }).slice(0, 2);
  }

  // ------------------------------------------------------------ 规则
  function start(r) {
    rules = r;
    crew = team().map(function (id, i) {
      var s = SK[id];
      return { id: id, s: s, lv: lvOf(id), skin: skinOf(id), cd: (s.every || 0) * (0.35 + 0.3 * i), x: r.playerX + (i ? 0.9 : -0.9), z: r.playerZ + 0.8,
        room: -1, hop: 0, dash: null, yaw: 0, model: null, clouds: [] };
    });
    if (!r.__naiwaPets) {
      r.__naiwaPets = true;
      var tick = r.tick;
      r.tick = function (e) {
        var out = tick.apply(this, arguments);
        try { if (rules === this) step(Math.min(0.25, Math.max(0, +e || 0))); } catch (x) { try { console.warn('[adv-pets]', x); } catch (y) {} }
        return out;
      };
    }
    V.dirty = true;
    chip();
  }
  function stop() { rules = null; crew = []; V.dirty = true; chip(); }
  function canAct() { return rules && !rules.done && !rules.paused && !rules.intermission && !(rules.combatLocked && rules.combatLocked()); }
  function power() { return Math.max(1, +rules.attackPower || 12); }
  function scaled(c, k) { return power() * k * (1 + (CFG.lvBonus || 0.12) * c.lv); }
  function amount(c, base) { return base + (CFG.lvAmount || 2) * c.lv; }
  function targets() {
    var out = [];
    (rules.minions || []).forEach(function (m) { if (m && m.hp > 0 && m.state !== 'spawn') out.push({ m: m, x: m.x, z: m.z }); });
    if (rules.bossActive && !rules.nightmareShield && (rules.enemyY || 0) < 1.15 && rules.enemyHp > 0) out.push({ boss: true, x: rules.enemyX, z: rules.enemyZ });
    return out;
  }
  function dist(t, x, z) { var dx = t.x - x, dz = t.z - z; return Math.sqrt(dx * dx + dz * dz); }
  function nearest(x, z, range) {
    var best = null, bd = range || 99;
    targets().forEach(function (t) { var d = dist(t, x, z); if (d <= bd) { bd = d; best = t; } });
    return best;
  }
  function hit(t, amt, c) {
    amt = Math.max(1, Math.round(amt));
    c.hits = (c.hits || 0) + 1; c.dealt = (c.dealt || 0) + amt;
    if (t.boss) { if (rules.damageEnemy) rules.damageEnemy(amt, 'skill', 'pet:' + c.id, 'skill', { buildEffect: true }); }
    else if (t.m.hp > 0 && rules.damageMinion) rules.damageMinion(t.m, amt, 'skill', 'pet:' + c.id, { buildEffect: true, origin: { x: c.x, z: c.z } });
  }
  function area(x, z, radius, amt, c) {
    var any = false;
    targets().forEach(function (t) { if (dist(t, x, z) <= radius) { hit(t, amt, c); any = true; } });
    return any;
  }
  function addShield(c) {
    var n = amount(c, c.s.shield), cap = n * 2;
    var before = rules.shieldHp || 0;
    rules.shieldHp = Math.min(Math.max(before, cap), before + n);
    return rules.shieldHp > before;
  }
  function step(dt) {
    if (!rules || !crew.length || !(dt > 0)) return;
    crew.forEach(function (c, i) {
      // 跟在奶蛙两侧稍后的位置；放技能时冲过去再回来
      var fx = rules.playerX + (i ? 0.9 : -0.9), fz = rules.playerZ + 0.75;
      if (c.dash) {
        c.dash.t += dt;
        var back = c.dash.t > 0.32, tx = back ? fx : c.dash.x, tz = back ? fz : c.dash.z;
        c.x += (tx - c.x) * Math.min(1, dt * 14); c.z += (tz - c.z) * Math.min(1, dt * 14);
        if (c.dash.t > 0.7) c.dash = null;
      } else { c.x += (fx - c.x) * Math.min(1, dt * 4); c.z += (fz - c.z) * Math.min(1, dt * 4); }
      c.hop = Math.max(0, c.hop - dt * 2.6);
      // 新房间：开护盾的宠物补上护盾（引擎换房间时会重置护盾）
      if (rules.roomIndex !== c.room) { c.room = rules.roomIndex; if (c.s.shield) { addShield(c); c.hop = 1; burst(fx, fz, c.id); } }
      // 臭臭云持续伤害
      for (var k = c.clouds.length - 1; k >= 0; k--) {
        var cl = c.clouds[k]; cl.tick -= dt;
        if (cl.tick <= 0) { cl.tick = 0.5; cl.left--; if (canAct()) area(cl.x, cl.z, c.s.radius || 1.5, scaled(c, c.s.dmg), c); }
        if (cl.left <= 0) c.clouds.splice(k, 1);
      }
      if (!canAct() || !(c.s.every > 0)) return;
      c.cd -= dt;
      if (c.cd > 0) return;
      c.cd = act(c) ? c.s.every : 0.4;     // 没有目标就过一小会儿再看
    });
  }
  function act(c) {
    var s = c.s, id = c.id, t;
    if (s.shield) { var ok = addShield(c); if (ok) { c.hop = 1; burst(c.x, c.z, id); pulse(c); c.shields = (c.shields || 0) + 1; } return true; }
    if (s.heal) {
      if (!(rules.hp < rules.maxHp) || !rules.healPlayer) return false;
      var n = rules.healPlayer(amount(c, s.heal));
      if (n) { c.hop = 1; burst(rules.playerX, rules.playerZ, id); hearts(); pulse(c); }
      return true;
    }
    if (id === 'tea') {
      if (!area(rules.playerX, rules.playerZ, s.radius || 2.5, scaled(c, s.dmg), c)) return false;
      c.hop = 1; ring(rules.playerX, rules.playerZ, s.radius || 2.5); pulse(c); return true;
    }
    t = nearest(c.x, c.z, s.range || 5);
    if (!t) return false;
    shoot(c, t, id);
    if (id === 'chick') area(t.x, t.z, s.radius || 1.5, scaled(c, s.dmg), c);
    else if (id === 'poop') c.clouds.push({ x: t.x, z: t.z, left: s.ticks || 6, tick: 0 });
    else {
      var a = scaled(c, s.dmg);
      if (s.crit && rnd() < s.crit) a *= s.critX || 2;
      hit(t, a, c);
    }
    if (id === 'cat' || id === 'mouse') c.dash = { x: t.x, z: t.z, t: 0 };
    c.hop = 1; c.yaw = Math.atan2(t.x - c.x, t.z - c.z);
    if (id === 'poop') cloud(t.x, t.z, (s.ticks || 6) * 0.5, s.radius || 1.5);
    else if ((id === 'cat' || id === 'mouse') && T && V.group) { var cs = sprite(fxTex('claw'), 0.9); cs.position.set(t.x, 0.6, t.z); V.fx.push({ s: cs, life: 0, max: 0.45, size: 0.9 }); }
    pulse(c);
    return true;
  }

  // ------------------------------------------------------------ 画面
  var COLOR = { cat: '#ffd36e', dog: '#86d6ff', chick: '#fff2b0', fish: '#8fe0ff', bottle: '#ffffff', mouse: '#ff9ac6', tea: '#c98a55', poop: '#a8b85a', egg: '#fff0a8' };
  function burstTex(color) {
    if (V.tex[color]) return V.tex[color];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, color); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath();
    for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2, r = i % 2 ? 13 : 30; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
    g.closePath(); g.fill();
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return (V.tex[color] = t);
  }
  function burst(x, z, id, radius) {
    if (!T || !V.group) return;
    var s = new T.Sprite(new T.SpriteMaterial({ map: burstTex(COLOR[id] || '#ffffff'), transparent: true, depthWrite: false }));
    var size = radius ? radius * 1.6 : 0.9;
    s.position.set(x, 0.6, z); s.scale.set(size * 0.4, size * 0.4, 1); s.renderOrder = 5;
    V.group.add(s);
    V.fx.push({ s: s, life: 0, max: radius ? 0.6 : 0.4, size: size });
  }
  // ---- 技能特效的小贴图（画在 canvas 上，按种类缓存）
  function fxTex(kind) {
    if (V.tex['fx-' + kind]) return V.tex['fx-' + kind];
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d'); g.lineJoin = 'round'; g.lineCap = 'round';
    if (kind === 'bubble') { g.fillStyle = 'rgba(150,220,255,.75)'; g.strokeStyle = '#3c7ea8'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 22, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(24, 23, 6, 0, 7); g.fill(); }
    else if (kind === 'egg') { g.fillStyle = '#fff6dc'; g.strokeStyle = '#4a3324'; g.lineWidth = 4; g.beginPath(); g.ellipse(32, 34, 17, 23, 0, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#ffd36e'; g.beginPath(); g.arc(26, 28, 4, 0, 7); g.fill(); }
    else if (kind === 'claw') { g.strokeStyle = '#ffffff'; g.lineWidth = 7; for (var k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(16 + k * 12, 10); g.quadraticCurveTo(34 + k * 12, 32, 22 + k * 12, 56); g.stroke(); } g.strokeStyle = '#ff7f9f'; g.lineWidth = 3; for (var m = -1; m <= 1; m++) { g.beginPath(); g.moveTo(16 + m * 12, 10); g.quadraticCurveTo(34 + m * 12, 32, 22 + m * 12, 56); g.stroke(); } }
    else if (kind === 'cloud') { g.fillStyle = 'rgba(150,170,80,.55)'; [[22, 36, 15], [38, 30, 17], [44, 42, 13], [28, 46, 12]].forEach(function (b) { g.beginPath(); g.arc(b[0], b[1], b[2], 0, 7); g.fill(); }); }
    else if (kind === 'ring') { g.strokeStyle = 'rgba(201,138,85,.9)'; g.lineWidth = 7; g.beginPath(); g.arc(32, 32, 25, 0, 7); g.stroke(); g.fillStyle = 'rgba(122,82,54,.8)'; for (var q = 0; q < 8; q++) { var a = q / 8 * 6.283; g.beginPath(); g.arc(32 + Math.cos(a) * 25, 32 + Math.sin(a) * 25, 4, 0, 7); g.fill(); } }
    else if (kind === 'heart') { g.translate(32, 34); g.scale(2.3, 2.3); g.beginPath(); g.moveTo(0, 8); g.bezierCurveTo(-14, -2, -8, -14, 0, -6); g.bezierCurveTo(8, -14, 14, -2, 0, 8); g.fillStyle = '#ff7a9c'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#3d2b1f'; g.stroke(); }
    else if (kind === 'shield') { var gr = g.createRadialGradient(32, 32, 14, 32, 32, 31); gr.addColorStop(0, 'rgba(160,225,255,0)'); gr.addColorStop(0.75, 'rgba(160,225,255,.35)'); gr.addColorStop(0.95, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return (V.tex['fx-' + kind] = t);
  }
  function sprite(tex, size) {
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(size, size, 1); s.renderOrder = 5; V.group.add(s); return s;
  }
  // 飞出去的：奶鱼的泡泡直线飞，奶鸡的蛋抛物线
  function shoot(c, t, id) {
    if (!T || !V.group || (id !== 'fish' && id !== 'chick')) return;
    var s = sprite(fxTex(id === 'fish' ? 'bubble' : 'egg'), id === 'fish' ? 0.55 : 0.5);
    V.shots.push({ s: s, x0: c.x, z0: c.z, x1: t.x, z1: t.z, t: 0, dur: id === 'fish' ? 0.28 : 0.42, arc: id === 'chick' ? 1.6 : 0, end: id === 'chick' ? 'boom' : '' });
  }
  function ring(x, z, r) { if (!T || !V.group) return; var s = sprite(fxTex('ring'), 0.5); s.position.set(x, 0.3, z); V.fx.push({ s: s, life: 0, max: 0.5, size: r * 2 }); }
  function cloud(x, z, life, r) { if (!T || !V.group) return; var s = sprite(fxTex('cloud'), r * 1.6); s.position.set(x, 0.45, z); V.fx.push({ s: s, life: 0, max: life, size: r * 1.6, hold: true }); }
  function hearts() { if (!T || !V.group) return; for (var k = 0; k < 3; k++) { var s = sprite(fxTex('heart'), 0.42); s.position.set(rules.playerX + (k - 1) * 0.4, 1.2, rules.playerZ); V.fx.push({ s: s, life: -k * 0.12, max: 1, size: 0.42, rise: true }); } }
  function topOf(o) { while (o && o.parent) o = o.parent; return o; }
  function assets() {
    try { A = H && H.char() && H.char().runnerAssets(); } catch (e) { A = null; }
    if (A && A.THREE) T = A.THREE;
    return A;
  }
  var hooked = false;
  function hookRender() {
    if (hooked || !assets() || !A.renderer) return;
    hooked = true;
    var r = A.renderer, orig = r.render;
    r.render = function (scene, camera) {
      try {
        if (rules && A.model && document.body.classList.contains('adventure-mode') && topOf(A.model) === scene) frame(scene);
        else if (V.group && V.group.parent === scene) V.group.visible = false;
      } catch (e) { try { console.warn('[adv-pets]', e); } catch (x) {} }
      return orig.apply(this, arguments);
    };
  }
  function frame(scene) {
    var now = performance.now() / 1000, dt = Math.min(0.05, now - (V.last || now)); V.last = now;
    // 暂停、选卡、结算这些面板盖住战场时，左上角的同行宠物小条也藏起来（不然压在面板上）
    if (chipEl) { var pn = document.querySelector('.adventure-ui .duel-panel'); chipEl.style.visibility = pn && !pn.hidden ? 'hidden' : ''; }
    if (V.scene !== scene || !V.group || V.group.parent !== scene) {
      V.scene = scene; V.group = new T.Group(); V.group.name = 'naiwa-adv-pets'; scene.add(V.group); V.dirty = true;
    }
    V.group.visible = true;
    if (V.dirty) {
      // 换了一局 / 换了宠物：重新放模型（正式模型还没加载好时先拿到占位，加载好再换）
      V.group.children.slice().forEach(function (o) { V.group.remove(o); });
      V.fx = []; V.shots = []; V.shield = null;
      crew.forEach(function (c) { c.model = null; });
      V.dirty = false;
    }
    var red = H && H.reduced();
    crew.forEach(function (c) {
      if (!c.model || (!c.model.glb && window.NaiwaPetModels && NaiwaPetModels.hasGlb(c.id))) {
        if (c.model) V.group.remove(c.model.root);
        c.model = P() && P().petModel(c.id, { color: c.skin });
        if (!c.model) return;
        c.model.root.scale.setScalar(CFG.scale || 0.56);
        V.group.add(c.model.root);
      }
      var moving = c.dash || Math.abs(c.x - (rules.playerX + 0)) > 0.2;
      var bob = red ? 0 : Math.abs(Math.sin(now * 10)) * (moving ? 0.08 : 0.02);
      c.model.root.position.set(c.x, 0, c.z);
      c.model.pivot.position.y = bob + Math.sin(Math.min(1, c.hop) * Math.PI) * 0.6;
      // 平时朝镜头稍微侧一点，冲出去时朝着目标
      var want = c.dash ? Math.atan2(c.dash.x - c.x, c.dash.z - c.z) : 0.3;
      c.yaw += (want - c.yaw) * Math.min(1, dt * 8);
      c.model.root.rotation.y = c.yaw;
    });
    // 飞行中的泡泡 / 蛋；蛋落地炸一下
    for (var j = V.shots.length - 1; j >= 0; j--) {
      var sh = V.shots[j]; sh.t += dt; var u = Math.min(1, sh.t / sh.dur);
      sh.s.position.set(sh.x0 + (sh.x1 - sh.x0) * u, 0.55 + sh.arc * 4 * u * (1 - u), sh.z0 + (sh.z1 - sh.z0) * u);
      if (u >= 1) { V.group.remove(sh.s); sh.s.material.dispose(); V.shots.splice(j, 1); if (sh.end === 'boom') burst(sh.x1, sh.z1, 'chick', 1.6); }
    }
    // 奶蛙有护盾时套一个透明泡泡
    var shp = rules && rules.shieldHp > 0;
    if (shp && !V.shield) V.shield = sprite(fxTex('shield'), 2.1);
    if (V.shield) { V.shield.visible = !!shp; if (shp) { V.shield.position.set(rules.playerX, 0.75, rules.playerZ); V.shield.material.opacity = 0.75 + Math.sin(now * 4) * 0.15; } }
    for (var i = V.fx.length - 1; i >= 0; i--) {
      var f = V.fx[i]; f.life += dt;
      if (f.life < 0) { f.s.visible = false; continue; }
      f.s.visible = true;
      var k = f.life / f.max;
      if (f.rise) f.s.position.y += dt * 1.1;
      f.s.scale.setScalar(f.hold ? f.size * (0.85 + Math.sin(f.life * 6) * 0.06) : f.size * (0.4 + 0.8 * k)); f.s.scale.z = 1;
      f.s.material.opacity = f.hold ? Math.max(0, Math.min(1, (1 - k) * 3)) : Math.max(0, 1 - k);
      if (k >= 1) { V.group.remove(f.s); f.s.material.dispose(); V.fx.splice(i, 1); }
    }
  }

  // ------------------------------------------------------------ 左上角的同行宠物小牌子
  var chipEl = null;
  function chip() {
    if (!chipEl) {
      chipEl = document.createElement('div');
      chipEl.className = 'adv-pets';
      chipEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(chipEl);
    }
    if (!crew.length || !P()) { chipEl.innerHTML = ''; chipEl.hidden = true; return; }
    chipEl.hidden = false;
    chipEl.innerHTML = crew.map(function (c) {
      var sp = P().species(c.id);
      return '<span class="adv-pet" data-id="' + c.id + '"><img src="' + P().face(c.id, c.skin, 96) + '" alt=""><span><b>' + sp.name + ' · ' + c.s.name + '</b><small>' + c.lv + ' 级</small></span></span>';
    }).join('');
  }
  function pulse(c) {
    if (!chipEl) return;
    var el = chipEl.querySelector('[data-id="' + c.id + '"]'); if (!el) return;
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  }

  // ------------------------------------------------------------ 冒险营地里的「带宠物同行」：武器下面一排，点选最多 2 只
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lobby() {
    var lob = document.querySelector('#sheetContent .pve-lobby'); if (!lob || !P()) return;
    var w = lob.querySelector('.lobby-weapons'); if (!w) return;
    var box = lob.querySelector('.lobby-pets');
    if (!box) {
      box = document.createElement('div'); box.className = 'lobby-pets';
      w.insertAdjacentElement('afterend', box);
      box.addEventListener('click', pick);
    }
    var st = P().state(), sel = team(), owned = P().species().filter(function (s) { return st.pets[s.id] && SK[s.id]; });
    var html = '<div class="lp-head"><b>带宠物同行</b><small>点选最多 2 只 · 伤害随亲密度成长</small></div>';
    html += owned.length ? '<div class="lp-list">' + owned.map(function (s) {
      var i = sel.indexOf(s.id), p = st.pets[s.id];
      return '<button type="button" class="lp-pet' + (i >= 0 ? ' on' : '') + '" data-advpet="' + s.id + '" aria-pressed="' + (i >= 0) + '"><img src="' + P().face(s.id, p.skin, 96) + '" alt=""><span><b>' + esc(s.name) + '</b><small>' + esc(SK[s.id].name) + ' · ' + P().level(p.exp) + ' 级</small></span>' + (i >= 0 ? '<i>' + (i + 1) + '</i>' : '') + '</button>';
    }).join('') + '</div>' : '<small class="lp-empty">还没有宠物，去「宠物」扭蛋抽一只吧</small>';
    if (box.innerHTML !== html) box.innerHTML = html;
  }
  function pick(ev) {
    var b = ev.target.closest('[data-advpet]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    var id = b.dataset.advpet, sel = team().slice(), i = sel.indexOf(id);
    if (i >= 0) sel.splice(i, 1);
    else { if (sel.length >= 2) sel.shift(); sel.push(id); }
    P().setAdvTeam(sel);
    lobby();
  }
  var lobbyQ = false;
  function watchLobby() {
    var sc = document.getElementById('sheetContent'); if (!sc) return false;
    new MutationObserver(function () {
      if (lobbyQ) return; lobbyQ = true;
      requestAnimationFrame(function () { lobbyQ = false; try { lobby(); } catch (e) {} });
    }).observe(sc, { childList: true, subtree: true });
    return true;
  }

  window.NaiwaAdvPets = {
    version: '1.0.0',
    // 测试用：看看现在同行的宠物和冷却
    debug: function () { return { active: !!rules, crew: crew.map(function (c) { return { id: c.id, lv: c.lv, hits: c.hits || 0, dealt: c.dealt || 0, shields: c.shields || 0, cd: +c.cd.toFixed(2), x: +c.x.toFixed(2), z: +c.z.toFixed(2), glb: !!(c.model && c.model.glb) }; }), shield: rules ? rules.shieldHp : 0 }; },
    skills: function () { return SK; }
  };
  function boot() {
    if (!window.NaiwaHost) return;
    NaiwaHost.when(function (host) {
      H = host;
      host.on('adventureStart', function (d) { if (d && d.rules) start(d.rules); });
      host.on('complete', function (d) { if (d && d.kind === 'adventure') stop(); });
      var tries = 0, iv = setInterval(function () { hookRender(); if (hooked || ++tries > 60) clearInterval(iv); }, 500);
      var lt = 0, li = setInterval(function () { if (watchLobby() || ++lt > 60) clearInterval(li); }, 500);
    });
  }
  boot();
})();
