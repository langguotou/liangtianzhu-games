/* 奶蛙探险 · 战斗 NaiwaExpBattle 0.2（0.10.182；0.10.193 六章：交互物按章节、地形机关 exp-terrain、冰面滑行 / 低重力 / 浮空）
 * 一局里的全部规则：奶蛙（移动 / 闪避 / 三把武器的点按和长按）、怪潮、关底 Boss 三阶段、失衡与宠物飞扑、
 * 完美弹刀 / 极限闪避（魔女时间）、五个元素流派（每级肉眼可见地改形态）、超武觉醒、场地交互物、糖星经验、星运爆发。
 * 画面只通过 W（exp-world 造型）和 F（exp-fx 特效池）；界面通过 ui 回调（exp.js 实现）。
 */
(function () {
  'use strict';
  if (window.NaiwaExpBattle) return;
  var TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rr(a, b) { return a + Math.random() * (b - a); }
  function ang(x, z) { return Math.atan2(x, z); }
  function pickW(t) { var s = 0, k; for (k in t) s += t[k]; var r = Math.random() * s; for (k in t) { r -= t[k]; if (r <= 0) return k; } return k; }
  function wrapA(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }

  // ctx = { T, scene, W, F, C, st(战斗数值), weapon(配置), P(奶蛙 {pivot, roller, root, mixer, acts, bones}), pet(主战宠物 id), outfit({couture, variant}), ui, sfx, reduced }
  function create(ctx) {
    var T = ctx.T, W = ctx.W, F = ctx.F, C = ctx.C, st = ctx.st, WP = ctx.weapon, ui = ctx.ui, sfx = ctx.sfx || function () {};
    var PC = C.player, AR = PC.arena;
    var astral = ctx.outfit && ctx.outfit.couture === 'astral', keeper = ctx.outfit && ctx.outfit.couture === 'keeper';
    var VAR = { prince: [0x6f7dff, 0xffd96a, 0xb7c4ff], opera: [0xff6f8e, 0xffd27a, 0xffb3c2], opal: [0xbfe6ff, 0xffd9f2, 0xfff3c4] }[(ctx.outfit && ctx.outfit.variant) || 'prince'] || [0x6f7dff, 0xffd96a, 0xb7c4ff];
    var B = {
      t: 0, real: 0, over: false, won: false, ts: 1, stop: 0, witch: 0, wave: -1, spawnT: 0.5, kills: 0, eliteKills: 0, bossDown: false,
      bank: { cookies: 0 }, maxPower: 0, dmgDone: 0, parries: 0, dodges: 0, level: 1, xp: 0, need: C.xp.base + C.xp.step,
      skills: {}, relics: {}, awake: {}, mods: {}, cards: 0, pendingLv: 0,
      enemies: [], boss: null, atks: [], spores: [], balls: [], crs: [], nebs: [], flowers: [], gems: [], hearts: [], props: [], puddles: [], marks: [], chains: [],
      auto: true, manualT: 0, shake: 0, zoom: 0, gauge: 0, spinQueue: 0, goldenQueue: 0, lastHit: -9, combo: 0,
      petT: 0, superT: {}, schoolT: {}, dbl: 0, tutorial: {}, uid: 0
    };
    var p = B.p = { x: 0, z: 2, vx: 0, vz: 0, fx: 0, fz: -1, hp: st.hp, max: st.hp, dodgeT: 0, dodgeCd: 0, dx: 0, dz: 0, inv: 0, hurtT: 0,
      air: 0, airMax: 0, ax0: 0, az0: 0, ax1: 0, az1: 0, airKind: '', atkCd: 0, hold: false, holdT: 0, charged: false, combo: 0, lastDodge: -9,
      swing: 0, swingSide: 1, spinT: 0, dash: null, moveX: 0, moveZ: 0, aimX: 0, aimZ: 0, aimT: -9, regen: 0 };
    var ENEMY = C.enemies;
    // 0.10.186 钩子：神装机制、宠物羁绊、好友幻影都挂在这里（exp-mech.js / exp-squad.js 实现），没有就什么都不做
    var HK = ctx.hooks || {};
    B.dmgBy = {}; B.gaugeMul = st.gauge || 1; B.nextCrit = false;
    // 0.10.184 热度契约：exp-map.js 的 heatMods() 算好传进来（全是倍率 / 开关，默认 = 不加难度）
    var HT = Object.assign({ hp: 1, dmg: 1, spawn: 1, speed: 1, windup: 1, red: 0, elite: 0, eliteN: 0, noRegen: false, cards: 3, bossHp: 1, bossCd: 1 }, ctx.heat || {});
    B.heat = HT; B.stage = null; B.stages = 0;

    // ------------------------------------------------------------ 空间哈希网格（16×16 零分配，加速分离 / 范围 / 子弹命中）
    var GRID_N = 16, GRID_TOT = 256, GRID_OFF = AR + 3, GRID_INV = GRID_N / (AR * 2 + 6), MAX_ER = 2.0;
    var gridHead = new Int16Array(GRID_TOT), gridNext = new Int16Array(256), gridValid = false, gridLen = -1;
    function swapPop(arr, i) { var last = arr.length - 1; if (i !== last) arr[i] = arr[last]; arr.pop(); }
    function cellOf(v) { var c = ((v + GRID_OFF) * GRID_INV) | 0; return c < 0 ? 0 : c >= GRID_N ? GRID_N - 1 : c; }
    function rebuildGrid() {
      var E = B.enemies, n = E.length;
      if (n > gridNext.length) gridNext = new Int16Array(Math.max(n * 2, 256));
      gridHead.fill(-1);
      for (var i = 0; i < n; i++) {
        var e = E[i]; if (e.dead) continue;
        var cell = cellOf(e.z) * GRID_N + cellOf(e.x);
        gridNext[i] = gridHead[cell];
        gridHead[cell] = i;
      }
      gridValid = true; gridLen = n;
    }
    function ensureGrid() { if (!gridValid || gridLen !== B.enemies.length) rebuildGrid(); }

    // ------------------------------------------------------------ 目标与伤害
    function alive() { return B.enemies; }
    function nearest(x, z, maxD, skip) {
      var best = null, bd = maxD * maxD, fb = null, fbd = bd;
      var E = B.enemies;
      if (maxD <= 10 && E.length > 16) {
        ensureGrid();
        var x0 = cellOf(x - maxD), x1 = cellOf(x + maxD), z0 = cellOf(z - maxD), z1 = cellOf(z + maxD);
        for (var gz = z0; gz <= z1; gz++) {
          var row = gz * GRID_N;
          for (var gx = x0; gx <= x1; gx++) {
            for (var idx = gridHead[row + gx]; idx >= 0; idx = gridNext[idx]) {
              var e = E[idx]; if (!e || e.dead || (e.st === 'spawn' && e.t < 0.25)) continue;
              if (skip && skip.indexOf(e) >= 0) continue;
              var dx = e.x - x, dz = e.z - z, d = dx * dx + dz * dz;
              if (e.linkedBy && !e.linkedBy.dead) { if (d < fbd) { fbd = d; fb = e; } continue; }
              if (d < bd) { bd = d; best = e; }
            }
          }
        }
      } else {
        for (var i = 0; i < E.length; i++) {
          var e2 = E[i]; if (e2.dead || (e2.st === 'spawn' && e2.t < 0.25)) continue;
          if (skip && skip.indexOf(e2) >= 0) continue;
          var dx2 = e2.x - x, dz2 = e2.z - z, d2 = dx2 * dx2 + dz2 * dz2;
          if (e2.linkedBy && !e2.linkedBy.dead) { if (d2 < fbd) { fbd = d2; fb = e2; } continue; }
          if (d2 < bd) { bd = d2; best = e2; }
        }
      }
      var b = B.boss;
      if (b && !b.dead && !(b.tx && b.tx.storm) && (!skip || skip.indexOf(b) < 0)) { var db = Math.max(0, Math.sqrt((b.x - x) * (b.x - x) + (b.z - z) * (b.z - z)) - b.r); if (db * db < bd) best = b; }
      return best || fb;
    }
    function each(x, z, r, fn) {
      var E = B.enemies, qr = r + MAX_ER;
      if (qr <= 10 && E.length > 12) {
        ensureGrid();
        var x0 = cellOf(x - qr), x1 = cellOf(x + qr), z0 = cellOf(z - qr), z1 = cellOf(z + qr);
        for (var gz = z0; gz <= z1; gz++) {
          var row = gz * GRID_N;
          for (var gx = x0; gx <= x1; gx++) {
            for (var idx = gridHead[row + gx]; idx >= 0; idx = gridNext[idx]) {
              var e = E[idx]; if (!e || e.dead) continue;
              var dx = e.x - x, dz = e.z - z, rr0 = r + e.r, d2 = dx * dx + dz * dz;
              if (d2 <= rr0 * rr0) fn(e, Math.sqrt(d2));
            }
          }
        }
      } else {
        for (var i = E.length - 1; i >= 0; i--) {
          var e2 = E[i]; if (e2.dead) continue;
          var dx2 = e2.x - x, dz2 = e2.z - z, rr2 = r + e2.r, d22 = dx2 * dx2 + dz2 * dz2;
          if (d22 <= rr2 * rr2) fn(e2, Math.sqrt(d22));
        }
      }
      var b = B.boss;
      if (b && !b.dead) { var bdx = b.x - x, bdz = b.z - z, br = r + b.r, bd2 = bdx * bdx + bdz * bdz; if (bd2 <= br * br) fn(b, Math.sqrt(bd2)); }
    }
    function hitOne(x, z, r, skipE) {
      var E = B.enemies, qr = r + MAX_ER;
      ensureGrid();
      var x0 = cellOf(x - qr), x1 = cellOf(x + qr), z0 = cellOf(z - qr), z1 = cellOf(z + qr);
      for (var gz = z0; gz <= z1; gz++) {
        var row = gz * GRID_N;
        for (var gx = x0; gx <= x1; gx++) {
          for (var idx = gridHead[row + gx]; idx >= 0; idx = gridNext[idx]) {
            var e = E[idx]; if (!e || e.dead || e === skipE) continue;
            var dx = e.x - x, dz = e.z - z, rr0 = r + e.r;
            if (dx * dx + dz * dz <= rr0 * rr0) return e;
          }
        }
      }
      var b = B.boss;
      if (b && !b.dead && b !== skipE) { var bdx = b.x - x, bdz = b.z - z, br = r + b.r; if (bdx * bdx + bdz * bdz <= br * br) return b; }
      return null;
    }
    function cluster(x, z, maxD) {   // 周围怪最多的地方（利用空间网格统计 3 格邻域）
      var E = B.enemies, best = null, bn = 0, md2 = maxD * maxD, step = Math.max(1, (E.length / 10) | 0);
      ensureGrid();
      for (var i = 0; i < E.length; i += step) {
        var e = E[i]; if (e.dead) continue;
        var dx0 = e.x - x, dz0 = e.z - z; if (dx0 * dx0 + dz0 * dz0 > md2) continue;
        var n = 0, x0 = cellOf(e.x - 3), x1 = cellOf(e.x + 3), z0 = cellOf(e.z - 3), z1 = cellOf(e.z + 3);
        for (var gz = z0; gz <= z1; gz++) {
          var row = gz * GRID_N;
          for (var gx = x0; gx <= x1; gx++) {
            for (var idx = gridHead[row + gx]; idx >= 0; idx = gridNext[idx]) {
              var f = E[idx]; if (f && !f.dead && Math.abs(f.x - e.x) < 3 && Math.abs(f.z - e.z) < 3) n++;
            }
          }
        }
        if (n > bn) { bn = n; best = e; }
      }
      if (B.boss && !B.boss.dead) { var bdx = B.boss.x - x, bdz = B.boss.z - z; if (bdx * bdx + bdz * bdz < md2 && bn < 4) best = B.boss; }
      return best;
    }
    // o: { crit 可否暴击, knock 击退, dir [x,z], elem, charge 是否蓄力（破盾、削失衡更多）, stag 失衡倍率, label, back 背刺, noNum }
    function damage(e, amt, o) {
      if (!e || e.dead) return 0;
      o = o || {};
      var crit = o.crit !== false && (B.nextCrit || Math.random() < st.crit + (B.envCrit || 0)), v = amt * (crit ? (st.critDmg || 1.8) : 1);
      if (crit && B.nextCrit) B.nextCrit = false;
      if (HK.dmgMul) v *= HK.dmgMul(e, o);
      if (C.clutch && p.hp > 0 && p.hp <= p.max * C.clutch.rageAt && clutchOn()) v *= 1 + C.clutch.rage;   // 0.10.204 残血时悄悄多一点伤害（背水一战）
      if (B.envDmg && B.envDmg !== 1 && o.src !== 'terrain' && o.src !== 'env') v *= B.envDmg;   // 0.10.200 环境减益 / 增益（场景道具、机关不受影响）
      // 0.10.192 武器词条：对精英首领、流派技能
      if (st.eliteDmg && (e.boss || e.elite)) v *= 1 + st.eliteDmg;
      if (st.schoolDmg && o.elem && o.elem !== 'gold') v *= 1 + st.schoolDmg;
      if (e.boss) {
        if (e.armor && !o.charge) v *= 0.5;
        if (e.broken > 0) v *= 1.6;
      } else if (e.shield && !o.charge && o.dir) {   // 橡果骑士：正面盾牌
        var fa = Math.cos(e.face), fs = Math.sin(e.face), dot = -(o.dir[0] * fs + o.dir[1] * fa);
        if (dot > 0.35) { v *= 1 - ENEMY.acorn.shield; if (!o.noNum) ui.num(e.x, 1.2, e.z, '挡', 'block'); e.flash = 0.5; F.burst(e.x, 0.8, e.z, { n: 4, color: 0xf0c27a, shape: 'spark', speed: 3, size: 0.3 }); return 0; }
      }
      if (o.charge && e.shield) { e.shield = false; F.shardBurst(e.x, 0.6, e.z, 10, 0xf0c27a, 4); ui.num(e.x, 1.6, e.z, '破盾！', 'big'); }
      if (TX) { v = TX.dmgIn(e, v, o); if (!(v > 0)) return 0; }   // 0.10.205 战术怪、首领蓄力、套装、推荐战力压制
      v = Math.max(1, Math.round(v));
      e.hp -= v; B.dmgDone += v; e.flash = 1; e.sqv += e.boss ? 3 : 9;
      // 0.10.186 伤害来源（结算页的伤害构成）：src 优先，其次流派元素、星运（gold）、蓄力、普通武器
      var src = o.src || (o.elem === 'gold' ? 'luck' : o.elem) || (o.charge ? 'charge' : 'weapon');
      B.dmgBy[src] = (B.dmgBy[src] || 0) + v;
      if (o.knock && !e.boss && !e.frozen) { var k = o.knock / (e.elite ? 2 : 1); e.kx += (o.dir ? o.dir[0] : 0) * k; e.kz += (o.dir ? o.dir[1] : 0) * k; }
      if (e.boss) { var sg = v * (o.stag || 1) * (o.charge ? 3 : 1) * (st.stag || 1); if (e.broken <= 0) e.stag = Math.min(e.stagMax, e.stag + sg); if (e.partHit) e.partHit(v, o); }
      // 0.10.186 精英失衡：蓄力重击削得多，打满就倒地、点亮连携处决
      else if (e.elite && !e.dead && !(e.broke > 0)) { e.stag = (e.stag || 0) + v * (o.charge ? 3 : 1) * (o.stag || 1) * (st.stag || 1); if (e.stag >= e.max * ((C.squad || {}).eliteBreak || 0.55)) breakElite(e); }
      if (!o.noNum) ui.num(e.x, (e.boss ? 3.5 : 1.3) + Math.random() * 0.4, e.z, (o.back ? '背刺 ' : '') + v, crit ? 'crit' : o.elem || '');
      B.gauge = Math.min(100, B.gauge + (e.boss ? 0.25 : 0.4) * (o.charge ? 2 : 1) * B.gaugeMul);
      if (HK.onHit) HK.onHit(e, v, o, crit);
      if (TX) TX.hit(e, v, o, crit);   // 0.10.205 元素连锁
      if (e.hp <= 0) kill(e, o);
      return v;
    }
    // 精英倒地（失衡打满或被完美弹刀）：晕 3 秒，界面点亮连携处决
    function breakElite(e) {
      e.broke = 1; e.stag = 0; e.st = 'stun'; e.t = 0; e.stunFor = 3.2; if (e.atk) dropAtk(e.atk);
      F.ring(e.x, e.z, 2.2, 0xffe27a, 0.45); ui.num(e.x, 2.6, e.z, '失衡！', 'big'); sfx('break');
      if (ui.comboReady) ui.comboReady(e);
    }
    function kill(e, o) {
      if (e.dead) return;
      e.dead = true; e.deadT = 0;
      if (e.boss) { bossDie(e); return; }
      if (e.atk) dropAtk(e.atk);
      B.kills++; if (e.elite) B.eliteKills++;
      if (st.heal && p.hp > 0) p.hp = Math.min(p.max, p.hp + st.heal);   // 0.10.192 词条：击倒回血
      B.bank.cookies += C.reward.cookiePerKill * (e.elite ? 4 : 1);
      B.gauge = Math.min(100, B.gauge + (e.elite ? 14 : 3) * B.gaugeMul);
      if (HK.onKill) HK.onKill(e);
      if (TX) TX.killed(e);
      if (e.elite && ui.eliteDown) ui.eliteDown(e);
      var colors = [0xffd76a, 0xff9fbf, 0x9fe3ff, 0xc3a6ff, 0xffffff];
      F.burst(e.x, 0.7, e.z, { n: e.elite ? 22 : 9, colors: colors, shapes: ['star', 'candy', 'heart'], speed: 4.5, up: 5, size: 0.42, life: 0.75 });
      F.burst(e.x, 0.5, e.z, { n: 5, color: 0xffffff, shape: 'dot', speed: 2, up: 1, size: 0.9, grav: 0, life: 0.35 });
      if (e.frozen > 0 && B.skills.frost >= 3) shatter(e);
      var xp = e.elite ? C.elite.xp : (ENEMY[e.kind].xp || 1);
      dropGem(e.x, e.z, xp);
      if (e.elite && Math.random() < C.elite.badge) ui.badgeDrop(e.x, e.z);
      if (Math.random() < 0.012) dropHeart(e.x, e.z);
      sfx('pop', e.elite ? 0.6 : 0);
    }

    // ------------------------------------------------------------ 经验糖星、爱心
    function dropGem(x, z, xp) {
      var n = xp >= 6 ? 3 : 1, per = xp / n;
      for (var i = 0; i < n; i++) B.gems.push({ x: x + rr(-0.4, 0.4), z: z + rr(-0.4, 0.4), y: 0.6, vy: rr(3, 5), xp: per, mag: false, t: 0, big: per >= 2 });
      if (B.gems.length > 380) B.gems.splice(0, B.gems.length - 380).forEach(function (g) { gainXp(g.xp); });
    }
    function dropHeart(x, z) { if (B.hearts.length < 20) B.hearts.push({ x: x, z: z, t: 0, heal: 15 }); }
    function gainXp(v) {
      B.xp += v;
      while (B.xp >= B.need) { B.xp -= B.need; B.level++; B.need = Math.round(C.xp.base + C.xp.step * B.level); B.pendingLv++; }
    }
    function heal(v, x, z, pure) {
      if (!pure && B.envHeal) v *= B.envHeal;   // 0.10.200 温泉章闷热：回血效果打折（温泉蛋等 pure 不打折）
      var h = Math.min(p.max - p.hp, Math.round(v)); if (h <= 0) return;
      p.hp += h; ui.num(x != null ? x : p.x, 2.4, z != null ? z : p.z, '+' + Math.round(h), 'heal');
      F.burst(p.x, 1.2, p.z, { n: 6, color: 0xff8fb6, shape: 'heart', speed: 1.5, up: 3, grav: -1, size: 0.4 });
    }

    // ------------------------------------------------------------ 怪物
    // 0.10.184：路线越往后怪越硬（每站 +22%），同一关里随时间再慢慢变硬；热度再乘
    var hpScale = function () { var S = B.stage; return (S ? 1 + 0.22 * S.tier + S.t / 160 : 1 + B.t / 230) * HT.hp; };
    function spawn(kind, x, z, elite) {
      var K = ENEMY[kind], sc = elite ? C.elite.scale : 1;
      var e = { uid: ++B.uid, kind: kind, K: K, elite: !!elite, x: x, z: z, kx: 0, kz: 0, r: K.r * sc, sc: sc, hp: Math.round(K.hp * hpScale() * (elite ? C.elite.hp : 1)), dmg: K.dmg * (elite ? C.elite.dmg : 1) * HT.dmg,
        st: 'spawn', t: 0, cd: rr(0.6, 1.6), face: ang(p.x - x, p.z - z), slow: 0, chill: 0, frozen: 0, flash: 0, sq: 0, sqv: 0, atk: null, shield: !!K.shield, dead: false, deadT: 0, seed: Math.random() * 10, mark: 0, petalCd: 0, crHit: -1 };
      e.max = e.hp; B.enemies.push(e);
      if (TX) TX.spawned(e);
      F.burst(x, 0.2, z, { n: 6, color: 0xe9f5d0, shape: 'dot', speed: 2, up: 1.5, size: 0.7, grav: 2, life: 0.5 });
      return e;
    }
    function spawnPack(wv) {
      var n = Math.round(rr(wv.pack[0], wv.pack[1] + 0.99)), a = rr(0, TAU), d = rr(8.5, 11.5);
      var cx = clamp(p.x + Math.sin(a) * d, -AR + 1, AR - 1), cz = clamp(p.z + Math.cos(a) * d, -AR + 1, AR - 1);
      if (Math.hypot(cx, cz) > AR - 1) { var k = (AR - 1) / Math.hypot(cx, cz); cx *= k; cz *= k; }
      if (Math.hypot(cx - p.x, cz - p.z) < 6) { cx = -cx * 0.8; cz = -cz * 0.8; }
      var kind = pickW(wv.kinds);
      var ec = (wv.elite || 0) + HT.elite;
      for (var i = 0; i < n && B.enemies.length < wv.max * HT.spawn; i++) spawn(kind, cx + rr(-1.4, 1.4), cz + rr(-1.4, 1.4), ec > 0 && Math.random() < ec);
    }
    function dropAtk(a) { if (!a) return; if (a.tel) F.telFree(a.tel); a.tel = null; var i = B.atks.indexOf(a); if (i >= 0) B.atks.splice(i, 1); if (a.e) a.e.atk = null; }
    // 怪物出手：先亮预警（黄 = 可弹刀，红 = 只能闪避），到点再结算
    function windup(e, kind, o) {
      var a = { e: e, kind: kind, red: !!o.red, x: o.x, z: o.z, r: o.r || 0, len: o.len || 0, w: o.w || 0, ang: o.ang || 0, arc: o.arc || 0.9, t0: B.t, at: B.t + o.time, dmg: o.dmg, src: o.src || 'melee', done: false };
      a.tel = F.tel(kind, a.red, a.x, a.z, { r: a.r, len: a.len, w: a.w, ang: a.ang, arc: a.arc });
      B.atks.push(a); if (e) e.atk = a;
      return a;
    }
    function inAtk(a, x, z, pad) {
      pad = pad || 0;
      var dx = x - a.x, dz = z - a.z;
      if (a.kind === 'circle') return Math.hypot(dx, dz) <= a.r + pad;
      if (a.kind === 'line') { var s = Math.sin(a.ang), c = Math.cos(a.ang), along = dx * s + dz * c, side = dx * c - dz * s; return along >= -pad && along <= a.len + pad && Math.abs(side) <= a.w / 2 + pad; }
      var d = Math.hypot(dx, dz); if (d > a.r + pad) return false; return Math.abs(wrapA(ang(dx, dz) - a.ang)) <= a.arc + 0.15;
    }
    function updateEnemy(e, dt) {
      e.t += dt; e.flash = Math.max(0, e.flash - dt * 6);
      // Q 弹挤压：弹簧
      e.sqv += (-e.sq * 90 - e.sqv * 9) * dt; e.sq += e.sqv * dt;
      if (e.dead) { e.deadT += dt; return; }
      if (e.st === 'spawn') { if (e.t > 0.45) { e.st = 'chase'; e.t = 0; } return; }
      if (e.frozen > 0) { e.frozen -= dt; if (e.frozen <= 0) { F.shardBurst(e.x, 0.6, e.z, 5, 0xcff3ff, 2.5); } e.kx *= 0.8; e.kz *= 0.8; return; }
      if (e.slowT > 0) e.slowT -= dt; else e.slow = 0;
      if (e.mark > 0) { e.mark -= dt; if (e.mark <= 0) { F.bolt([[e.x, 3.5, e.z], [e.x, 0.6, e.z]], 0xfff27a, 0.16, 0.18, 0.4, true); damage(e, 10 * st.atk, { elem: 'spark', crit: false }); } }
      var K = e.K, sp = K.speed * HT.speed * (1 - e.slow) * (B.puddleAt(e.x, e.z) ? 1 - C.props.honey.slow : 1);
      var dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1;
      if (TX && TX.enemyAI(e, dt)) { /* 0.10.205 巫师、回血小菇、石柱、贪吃怪自己走 */ }
      else if (e.st === 'chase') {
        e.cd -= dt;
        var want = K.keep ? (d > K.keep + 0.5 ? 1 : d < K.keep - 1.5 ? -0.6 : 0) : 1;
        if (want) { e.x += dx / d * sp * dt * want; e.z += dz / d * sp * dt * want; }
        e.face += wrapA(ang(dx, dz) - e.face) * Math.min(1, dt * 8);
        if (e.cd <= 0 && d <= K.range + 0.2 && p.air <= 0) {
          e.st = 'windup'; e.t = 0;
          var wt = K.windup * (B.stage && B.stage.tier >= 2 ? 0.92 : 1) * HT.windup;
          if (K.atk === 'bite') windup(e, 'sector', { x: e.x, z: e.z, r: K.range + 0.45 + e.r, ang: ang(dx, dz), arc: 0.75, time: wt, dmg: e.dmg, red: K.tel === 'red' || Math.random() < HT.red });
          else if (K.atk === 'spore') windup(e, 'circle', { x: p.x + p.vx * 0.25, z: p.z + p.vz * 0.25, r: K.aoe, time: wt + 0.35, dmg: e.dmg, red: true, src: 'spore' });
          else if (K.atk === 'charge') windup(e, 'line', { x: e.x, z: e.z, ang: ang(dx, dz), len: K.range + 1, w: 1.4, time: wt, dmg: e.dmg, red: false, src: 'charge' });
          e.sqv -= 4;
        }
      } else if (e.st === 'windup') {
        e.sq = -0.15 - 0.1 * Math.sin(e.t * 30);
        if (!e.atk) { e.st = 'chase'; e.cd = K.cd; }
        else if (e.atk.src === 'spore' && !e.atk.lobbed && e.atk.at - B.t < 0.42) { e.atk.lobbed = true; B.spores.push({ x0: e.x, z0: e.z, x1: e.atk.x, z1: e.atk.z, t: 0, dur: e.atk.at - B.t }); e.sqv += 10; }
      } else if (e.st === 'dash') {
        var a = e.dashA; e.x += Math.sin(a) * 13 * dt; e.z += Math.cos(a) * 13 * dt; e.t += 0;
        if (Math.hypot(p.x - e.x, p.z - e.z) < e.r + PC.radius && p.inv <= 0 && p.air <= 0 && !e.dashHit) { e.dashHit = true; B.lastSrc = { src: 'dash', kind: e.kind, tx: e.tx }; hurt(e.dmg, e.x, e.z); }
        if (e.t > 0.36) { e.st = 'recover'; e.t = 0; }
      } else if (e.st === 'recover') { if (e.t > 0.45) { e.st = 'chase'; e.cd = K.cd * rr(0.8, 1.2); } }
      else if (e.st === 'stun') { e.sq = 0.1 * Math.sin(e.t * 18); if (e.t > e.stunFor) { e.st = 'chase'; e.cd = K.cd; } }
      e.x += e.kx * dt; e.z += e.kz * dt; var kf = Math.exp(-dt * (e.slideT > 0 ? (C.terrain ? C.terrain.ice.slide : 2.2) : 7)); e.kx *= kf; e.kz *= kf; if (e.slideT > 0) e.slideT -= dt;
      var rd = Math.hypot(e.x, e.z); if (rd > AR + 1) { e.x *= (AR + 1) / rd; e.z *= (AR + 1) / rd; }
      if (TX) TX.enemyPost(e, dt);
    }
    function separate() {
      rebuildGrid();
      var E = B.enemies, n = E.length, pAir = p.air <= 0, pr0 = PC.radius * 0.8;
      for (var i = 0; i < n; i++) {
        var a = E[i]; if (a.dead || a.frozen > 0) continue;
        var cx = cellOf(a.x), cz = cellOf(a.z);
        var x0 = cx > 0 ? cx - 1 : 0, x1 = cx < GRID_N - 1 ? cx + 1 : GRID_N - 1;
        var z0 = cz > 0 ? cz - 1 : 0, z1 = cz < GRID_N - 1 ? cz + 1 : GRID_N - 1;
        for (var gz = z0; gz <= z1; gz++) {
          var row = gz * GRID_N;
          for (var gx = x0; gx <= x1; gx++) {
            for (var j = gridHead[row + gx]; j >= 0; j = gridNext[j]) {
              if (j <= i) continue;
              var b = E[j]; if (!b || b.dead) continue;
              var dx = b.x - a.x, dz = b.z - a.z, rs = a.r + b.r;
              if (dx > rs || dx < -rs || dz > rs || dz < -rs) continue;
              var d2 = dx * dx + dz * dz;
              if (d2 >= rs * rs || d2 < 1e-8) continue;
              var d = Math.sqrt(d2), push = (rs - d) * 0.5 / d;
              if (b.frozen > 0) { a.x -= dx * push * 2; a.z -= dz * push * 2; }
              else { a.x -= dx * push; a.z -= dz * push; b.x += dx * push; b.z += dz * push; }
            }
          }
        }
        if (pAir) {
          var pdx = a.x - p.x, pdz = a.z - p.z, prs = a.r + pr0, pd2 = pdx * pdx + pdz * pdz;
          if (pd2 < prs * prs && pd2 > 1e-8) { var pd = Math.sqrt(pd2), k2 = (prs - pd) / pd; a.x += pdx * k2; a.z += pdz * k2; }
        }
      }
      gridValid = false;
    }
    // 预警到点：结算
    function resolveAtks() {
      for (var i = B.atks.length - 1; i >= 0; i--) {
        var a = B.atks[i];
        if (a.e && (a.e.dead || a.e.frozen > 0 || a.e.st === 'stun')) { dropAtk(a); continue; }
        if (a.tel) F.telSet(a.tel, clamp((B.t - a.t0) / (a.at - a.t0), 0, 1));
        if (B.t < a.at) continue;
        if (a.src === 'charge' && a.e) { a.e.st = 'dash'; a.e.t = 0; a.e.dashA = a.ang; a.e.dashHit = false; dropAtk(a); continue; }
        if (a.noHit) { if (TX) TX.atkEnd(a); dropAtk(a); continue; }   // 0.10.205 只亮光不伤人的预警（首领蓄力）
        var hid = a.safe && a.safe(p.x, p.z); if (hid) a.dodged = true;   // 0.10.207 躲在掩体后面：这一下打不到
        if (!hid && inAtk(a, p.x, p.z, PC.radius * 0.5) && p.inv <= 0 && p.air <= 0) { B.lastSrc = { src: a.src, tx: a.tx || (a.e && a.e.tx), kind: a.e && a.e.kind, move: a.bossMove }; hurt(a.dmg, a.x, a.z); }
        if (a.src === 'spore') { F.burst(a.x, 0.3, a.z, { n: 12, colors: [0xff7a6b, 0xffd1c8, 0xffffff], shape: 'dot', speed: 4, up: 2, size: 0.6, life: 0.5 }); F.ring(a.x, a.z, a.r + 0.3, 0xff9a8a, 0.35); }
        if (a.src === 'boss') bossImpact(a);
        if (a.e && !a.e.boss) { a.e.st = 'recover'; a.e.t = 0; a.e.sqv += 12; }
        dropAtk(a);
      }
    }

    // ------------------------------------------------------------ 奶蛙受伤 / 弹刀 / 闪避
    function hurt(amt, sx, sz) {
      if (p.inv > 0 || p.hurtT > 0 || B.over) return;
      if (HK.onHurt) { amt = HK.onHurt(amt, sx, sz); if (!(amt > 0)) { p.hurtT = PC.hurtGrace * 0.6; return; } }
      var v = Math.round(amt * (1 - st.armor));
      if (TX) v = Math.max(1, Math.round(TX.hurtIn(v)));   // 0.10.205 推荐战力压制、暖阳守护套装
      // 0.10.204 关键战斗里悄悄护一下：残血时受伤打 7 折；会被一下打倒时，每关最多 2 次留 1 血并给一小段无敌（不提示）
      var CL = C.clutch, saved = false;
      if (CL && clutchOn()) {
        if (p.hp <= p.max * CL.low) v = Math.max(1, Math.round(v * CL.take));
        if (p.hp - v <= 0 && p.hp > 1 && (B.clutch | 0) < (B.clutchMax || CL.saves)) { B.clutch = (B.clutch | 0) + 1; v = p.hp - 1; saved = true; }
      }
      p.hp -= v; p.hurtT = PC.hurtGrace; B.shake = Math.max(B.shake, 0.35); B.combo = 0;
      if (saved) { p.inv = Math.max(p.inv, CL.inv); B.stop = Math.max(B.stop, 0.1); B.zoom = 1; if (ui.clutch) ui.clutch(); }
      var dx = p.x - sx, dz = p.z - sz, d = Math.hypot(dx, dz) || 1; p.vx += dx / d * 6; p.vz += dz / d * 6;
      ui.num(p.x, 2.6, p.z, '-' + v, 'hurt'); ui.hurt(); sfx('hurt');
      if (p.hp <= 0) {
        p.hp = 0;
        // 0.10.187：首领战倒下可以复活一次（外壳问玩家、扣星砂）；不要就照常结算
        if (ui.revive && !B.revived && B.stage && B.stage.type === 'boss' && !B.special) {
          B.revived = true;
          ui.revive(function (ok) {
            if (B.over) return;
            if (!ok) { finish(false); return; }
            p.hp = Math.round(p.max * 0.6); p.inv = 2.5; p.hurtT = 0;
            B.atks.slice().forEach(dropAtk);
            F.ring(p.x, p.z, 5, 0xffe39a, 0.6); F.burst(p.x, 1, p.z, { n: 30, colors: [0xffe39a, 0xffffff, 0x9fe3ff], shape: 'star', speed: 6, up: 4, size: 0.7, life: 0.8 });
            ui.banner(B.reviveBoom ? '奇迹复活！' : '星砂复苏！', B.reviveBoom ? '全屏震波，盾牌都碎了' : '奶蛙重新站起来了');
            // 0.10.205 奇迹复活包：满血 + 全屏震波破盾
            if (B.reviveBoom) {
              B.reviveBoom = false; p.hp = p.max; B.shake = 0.9; B.stop = 0.2;
              F.ring(p.x, p.z, 14, 0xfff2a8, 0.8); F.ring(p.x, p.z, 9, 0xffffff, 0.6);
              each(p.x, p.z, 16, function (e) { e.shield = false; e.gBroke = true; e.prOn = 0; if (e.boss) { e.armor = false; e.stag = Math.min(e.stagMax, e.stag + e.stagMax * 0.5); } damage(e, (e.boss ? 120 : 60) * st.atk, { crit: false, charge: true, src: 'revive', knock: 8, dir: [(e.x - p.x) / 8, (e.z - p.z) / 8] }); });
              sfx('boom');
            }
          });
          return;
        }
        finish(false);
      }
    }
    // 关键战斗：首领关、精英关，或者这一章还没通关（B.firstClear 由外壳设置）；公会特别战不算
    function clutchOn() { return !B.special && ((B.stage && (B.stage.type === 'boss' || B.stage.type === 'elite')) || !!B.firstClear); }
    function perfect(kind, a) {
      // kind = 'parry' | 'dodge'
      B.stop = 0.14; B.zoom = 1; B.shake = Math.max(B.shake, 0.25);
      B.goldenQueue++;
      if (kind === 'parry') {
        B.parries++;
        if (TX) TX.parry(kind, a);   // 0.10.205 打断首领蓄力、戳破棱镜泡泡
        var e = a.e || a.boss;
        F.ring(p.x, p.z, 2.6, 0xfff2a8, 0.35, 0.9); F.burst((p.x + a.x) / 2, 1.2, (p.z + a.z) / 2, { n: 18, colors: [0xffffff, 0xffe27a], shape: 'spark', speed: 7, up: 3, size: 0.5, life: 0.45 });
        if (e && !e.boss) { e.st = 'stun'; e.t = 0; e.stunFor = 1.8; var d = Math.hypot(e.x - p.x, e.z - p.z) || 1; e.kx += (e.x - p.x) / d * 9; e.kz += (e.z - p.z) / d * 9; if (e.shield) e.shield = false; damage(e, 30 * st.atk, { crit: false, dir: [(e.x - p.x) / d, (e.z - p.z) / d] }); }
        if (e && e.boss) { e.stag = Math.min(e.stagMax, e.stag + e.stagMax * (e.BC.parryStag || 0.22)); e.stunT = 0.9; }
        if (e && e.elite && !e.dead && !(e.broke > 0)) breakElite(e);
        dropAtk(a);
        ui.perfect('完美弹刀！'); sfx('parry');
      } else {
        B.dodges++;
        if (WP.tap && WP.tap.riposte) B.riposte = true;   // 0.10.192 回锋形态
        B.witch = PC.witchTime;
        F.burst(p.x, 1, p.z, { n: 16, colors: [0xd8c4ff, 0xffffff, 0xffd6f0], shape: 'spark', speed: 5, up: 2, size: 0.5, life: 0.6 });
        ui.perfect('极限闪避！魔女时间'); sfx('witch');
      }
      ui.voice('perfect');
      if (HK.onPerfect) HK.onPerfect(kind, a);
    }
    // 玩家主动按键（manual=true 才算弹刀；自动巡游打出的攻击不触发弹刀）
    function tryParry() {
      for (var i = 0; i < B.atks.length; i++) {
        var a = B.atks[i]; if (a.red) continue;
        var left = a.at - B.t; if (left < 0 || left > PC.perfectWindow) continue;
        var ex = a.e ? a.e.x : a.x, ez = a.e ? a.e.z : a.z, reach = (a.e ? a.e.r : 2) + WP.tap.range * (WP.id === 'staff' ? 0.3 : 0.9) + 1.2;
        if (Math.hypot(ex - p.x, ez - p.z) <= reach || inAtk(a, p.x, p.z, 0.6)) { perfect('parry', a); return true; }
      }
      return false;
    }
    function dodge(dirX, dirZ, manual) {
      if (p.dodgeCd > 0 || p.air > 0 || B.over) return false;
      if (B.dodgeHook && B.dodgeHook(dirX, dirZ)) { if (HK.onDodge) HK.onDodge(p.x, p.z); return true; }
      var d = Math.hypot(dirX, dirZ); if (d < 0.1) { dirX = p.fx; dirZ = p.fz; d = 1; }
      p.dx = dirX / d; p.dz = dirZ / d; p.dodgeT = PC.dodgeTime; p.dodgeCd = st.dodgeCd * (B.envDodge || 1); p.inv = Math.max(p.inv, PC.dodgeTime + 0.05); p.lastDodge = B.t;
      p.fx = p.dx; p.fz = p.dz;
      F.burst(p.x, 0.3, p.z, { n: 8, color: 0xffffff, shape: 'dot', speed: 2.5, up: 1, size: 0.8, life: 0.4 });
      sfx('dash');
      if (HK.onDodge) HK.onDodge(p.x, p.z);
      if (manual) {
        for (var i = 0; i < B.atks.length; i++) {
          var a = B.atks[i], left = a.at - B.t;
          if (left >= -0.03 && left <= PC.perfectWindow + 0.06 && inAtk(a, p.x, p.z, PC.radius)) { perfect('dodge', a); break; }
        }
      }
      return true;
    }

    // ------------------------------------------------------------ 武器
    function aimDir() {
      if (B.real - p.aimT < 1.2 && (p.aimX || p.aimZ)) return [p.aimX, p.aimZ];
      var t = nearest(p.x, p.z, 11);
      if (t) { var dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; }
      return [p.fx, p.fz];
    }
    function slashFx(dirA, r, arcK, color, wide) {
      var m = F.crescent(color, 0xffffff), u = m.userData;
      u.kind = 'slash'; u.life = 0.16; u.t = 0;
      m.position.set(p.x, 1.0, p.z); m.rotation.set(0, dirA + Math.PI, 0); m.scale.set(r * (wide || 1), 1, r);
      B.crs.push({ m: m, slash: true, life: 0.18, max: 0.18 });
    }
    function swingArc(r, arc, dmg, o) {
      var dir = aimDir(), a0 = ang(dir[0], dir[1]), hit = 0;
      p.fx = dir[0]; p.fz = dir[1];
      each(p.x, p.z, r, function (e, d) {
        var da = Math.abs(wrapA(ang(e.x - p.x, e.z - p.z) - a0)); if (d > e.r + 0.6 && da > arc / 2) return;
        var dd = d || 1; damage(e, dmg, Object.assign({ dir: [(e.x - p.x) / dd, (e.z - p.z) / dd] }, o)); hit++;
      });
      return { a: a0, hit: hit };
    }
    function attackTap(manual) {
      if (p.dash || p.air > 0) return false;
      if (manual && tryParry()) { p.atkCd = 0.18; return true; }   // 弹刀不受普通攻击冷却限制（自动巡游一直在打也能弹）
      if (p.atkCd > 0) return false;
      var w = WP.tap, mods = B.mods;
      if (WP.id === 'staff') {
        var dir = aimDir(); p.fx = dir[0]; p.fz = dir[1];
        // 0.10.192 形态（贯星穿透 / 繁星两侧小星弹）和过载特性「星纹贯穿」（每第 4 发强化）
        p.shots = (p.shots | 0) + 1;
        var tr4 = WP.trait && WP.trait.id === 'star4' && p.shots % 4 === 0;
        shoot(p.x + dir[0] * 0.6, p.z + dir[1] * 0.6, dir, w.dmg * st.atk * (tr4 ? 1 + WP.trait.k : 1), 'tap', { pierce: (w.pierce || 0) + (tr4 ? 1 : 0), size: tr4 ? 1.45 : 0, color: tr4 ? 0xffe27a : 0 });
        if (w.volley) { var a0v = ang(dir[0], dir[1]); [-0.32, 0.32].forEach(function (da) { shoot(p.x + dir[0] * 0.6, p.z + dir[1] * 0.6, [Math.sin(a0v + da), Math.cos(a0v + da)], w.dmg * st.atk * w.volley, 'side', { size: 0.6, life: 0.55 }); }); }
        p.atkCd = w.every / st.spd; p.swing = 1; sfx('shot');
      } else if (WP.id === 'hammer') {
        var r = w.range * (mods.wide ? 1.35 : 1), res = swingArc(r, w.arc, w.dmg * st.atk, { knock: w.knock });
        slashFx(res.a, r, 1, 0xffc48a, 1.1);
        F.ring(p.x + Math.sin(res.a) * 1.4, p.z + Math.cos(res.a) * 1.4, 1.8, 0xffe0b0, 0.3);
        F.burst(p.x + Math.sin(res.a) * 1.6, 0.3, p.z + Math.cos(res.a) * 1.6, { n: 8, colors: [0xe8a75c, 0xffe7b8], shape: 'candy', speed: 3, up: 3, size: 0.35 });
        if (mods.quake) { F.ring(p.x, p.z, 4, 0xffd9a0, 0.4); each(p.x, p.z, 4, function (e) { damage(e, w.dmg * 0.4 * st.atk, { crit: false, noNum: false }); }); }
        if (res.hit) B.shake = Math.max(B.shake, 0.12), B.stop = Math.max(B.stop, 0.035);
        p.atkCd = w.every / st.spd; p.swing = 1; sfx('slam');
      } else {
        p.combo = (p.combo + 1) % 3;
        var back = B.t - p.lastDodge < 0.45, r2 = w.range * (mods.reach ? 1.3 : 1);
        if (mods.combo3 && p.combo === 0) {
          each(p.x, p.z, r2 + 0.4, function (e, d) { var dd = d || 1; damage(e, w.dmg * 1.6 * st.atk, { dir: [(e.x - p.x) / dd, (e.z - p.z) / dd], knock: 2 }); });
          for (var q = 0; q < 3; q++) slashFx(q * TAU / 3, r2 + 0.4, 1, 0x9ff0d6);
          p.spinT = 0.3; sfx('spin');
        } else {
          var rip = w.riposte && B.riposte ? w.riposte : 1; B.riposte = false;   // 0.10.192 回锋：极限闪避后下一刀
          var rs = swingArc(r2, w.arc, w.dmg * st.atk * (back ? w.backstab : 1) * rip, { back: back });
          if (rip > 1 && rs.hit) ui.num(p.x, 2.4, p.z, '回锋！', 'big');
          slashFx(rs.a + (p.combo % 2 ? 0.3 : -0.3), r2, 1, 0x7fe0c4);
          if (rs.hit) B.stop = Math.max(B.stop, 0.02);
          sfx('slash');
        }
        // 0.10.192 过载特性「薄荷追风」：每第 3 刀追加一道穿透风刃
        if (WP.trait && WP.trait.id === 'wind3' && p.combo === 2) { var dw = aimDir(); shoot(p.x + dw[0] * 0.5, p.z + dw[1] * 0.5, dw, w.dmg * st.atk * WP.trait.k, 'wind', { speed: 18, life: 0.5, color: 0xbff5e4, size: 1.15, pierce: 2 }); }
        p.atkCd = w.every / st.spd; p.swing = 1; p.swingSide = -p.swingSide;
      }
      return true;
    }
    function attackCharge() {
      var c = WP.charge, mods = B.mods;
      if (WP.id === 'staff') {
        var tg = cluster(p.x, p.z, 10), dir = aimDir();
        var cx = tg ? tg.x : p.x + dir[0] * 5, cz = tg ? tg.z : p.z + dir[1] * 5;
        var r = c.r * (mods.bigcircle ? 1.4 : 1);
        var m = F.nebula([0x9fd8ff, 0xffd76a, 0xffb3e6]); m.position.set(cx, 0.06, cz); m.scale.set(r, 1, r);
        B.nebs.push({ m: m, x: cx, z: cz, r: r, life: c.pull, max: c.pull, dps: 0, pull: 9, end: c.dmg * st.atk, kind: 'circle', isCharge: true });
        F.ring(cx, cz, r, 0xbfe6ff, 0.5); sfx('magic');
      } else if (WP.id === 'hammer') {
        var tg2 = cluster(p.x, p.z, c.leap + 2) || nearest(p.x, p.z, c.leap + 2), d2 = aimDir();
        var tx = tg2 ? tg2.x : p.x + d2[0] * c.leap, tz = tg2 ? tg2.z : p.z + d2[1] * c.leap;
        var dd = Math.hypot(tx - p.x, tz - p.z); if (dd > c.leap) { tx = p.x + (tx - p.x) / dd * c.leap; tz = p.z + (tz - p.z) / dd * c.leap; }
        jump(tx, tz, 0.5, 'slam'); sfx('leap');
      } else {
        var d3 = aimDir(); p.dash = { x0: p.x, z0: p.z, dx: d3[0], dz: d3[1], t: 0, dur: 0.18, len: c.dash, hit: [] }; p.inv = Math.max(p.inv, 0.3);
        p.fx = d3[0]; p.fz = d3[1]; sfx('flash');
      }
      p.atkCd = 0.25; p.swing = 1;
    }
    function jump(tx, tz, dur, kind) {
      tx = clamp(tx, -AR, AR); tz = clamp(tz, -AR, AR);
      p.air = p.airMax = dur; p.ax0 = p.x; p.az0 = p.z; p.ax1 = tx; p.az1 = tz; p.airKind = kind; p.inv = Math.max(p.inv, dur + 0.1);
      var dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d > 0.2) { p.fx = dx / d; p.fz = dz / d; }
    }
    function land() {
      var c = WP.charge;
      if (p.airKind === 'slam') {
        var r = c.r;
        each(p.x, p.z, r, function (e, d) { var dd = d || 1; damage(e, c.dmg * st.atk, { charge: true, knock: 6, dir: [(e.x - p.x) / dd, (e.z - p.z) / dd] }); });
        F.ring(p.x, p.z, r + 0.5, 0xffd9a0, 0.5); F.ring(p.x, p.z, r * 0.6, 0xffffff, 0.3);
        F.burst(p.x, 0.3, p.z, { n: 22, colors: [0xe8a75c, 0xffe7b8, 0x6e4426], shapes: ['candy', 'dot'], speed: 7, up: 6, size: 0.45 });
        B.shake = 0.5; B.stop = 0.07; sfx('boom');
        if (B.mods.double) B.later.push({ at: B.t + 0.35, fn: function () { each(p.x, p.z, 2.6, function (e, d) { var dd = d || 1; damage(e, c.dmg * 0.6 * st.atk, { charge: true, knock: 4, dir: [(e.x - p.x) / dd, (e.z - p.z) / dd] }); }); F.ring(p.x, p.z, 3, 0xffd9a0, 0.4); B.shake = 0.3; sfx('slam'); } });
        // 0.10.192 过载特性「连续落锤」：落地后再补一锤余震
        if (WP.trait && WP.trait.id === 'aftershock') { var tk = WP.trait.k; B.later.push({ at: B.t + 0.42, fn: function () { each(p.x, p.z, 2.9, function (e, d) { var dd = d || 1; damage(e, c.dmg * tk * st.atk, { charge: true, knock: 3, dir: [(e.x - p.x) / dd, (e.z - p.z) / dd] }); }); F.ring(p.x, p.z, 3.2, 0xffe0b0, 0.4); B.shake = Math.max(B.shake, 0.25); sfx('slam'); } }); }
      } else if (p.airKind === 'bounce') {
        var M = C.props.mushroom;
        each(p.x, p.z, M.r, function (e, d) { var dd = d || 1; damage(e, M.dmg * st.atk, { knock: 5, dir: [(e.x - p.x) / dd, (e.z - p.z) / dd] }); });
        F.ring(p.x, p.z, M.r + 0.3, 0xffb3cf, 0.4); F.burst(p.x, 0.3, p.z, { n: 12, colors: [0xff86b0, 0xffffff], shape: 'dot', speed: 4, up: 3, size: 0.5 });
        B.shake = 0.25; sfx('boing');
      }
      if (TR && TR.land) TR.land(p.airKind);
      p.airKind = '';
    }
    // 星弹（法杖 / 冰晶共用一个球池）
    function shoot(x, z, dir, dmg, kind, o) {
      if (B.balls.length > 80) return;
      o = o || {};
      B.balls.push({ x: x, z: z, y: 1.1, vx: dir[0] * (o.speed || WP.tap.speed || 16), vz: dir[1] * (o.speed || WP.tap.speed || 16), dmg: dmg, kind: kind, life: o.life || 0.75, split: kind === 'tap', bounce: kind === 'tap' && B.mods.bounce ? 1 : 0, color: o.color || (kind === 'frost' ? 0x9fe3ff : 0xfff2a8), size: o.size || (kind === 'tap' ? 1 : 0.7), hit: null, pierce: o.pierce || 0 });
    }
    function updateBalls(dt) {
      for (var i = B.balls.length - 1; i >= 0; i--) {
        var b = B.balls[i]; b.life -= dt; b.x += b.vx * dt; b.z += b.vz * dt;
        if (TX && TX.ball(b)) { swapPop(B.balls, i); continue; }   // 0.10.205 屏风挡住 / 星门分裂
        if (Math.random() < 0.85) F.burst(b.x, b.y, b.z, { n: 1, colors: [b.color, 0xfff3e2], shape: b.kind === 'frost' ? 'snow' : Math.random() < 0.5 ? 'star' : 'spark', speed: 0.3, up: 0, grav: 0, size: 0.38 * b.size, life: 0.34 });
        var hitE = hitOne(b.x, b.z, 0.35 * b.size, b.hit);
        if (hitE) {
          var sp = Math.sqrt(b.vx * b.vx + b.vz * b.vz) || 1, dir = [b.vx / sp, b.vz / sp];
          damage(hitE, b.dmg, { dir: dir, elem: b.kind === 'frost' ? 'frost' : '', knock: 1 });
          if (b.kind === 'frost') chill(hitE, 1);
          F.burst(b.x, b.y, b.z, { n: 5, color: b.color, shape: 'spark', speed: 3, up: 1, size: 0.4, life: 0.3 });
          if (b.split) {
            var n = B.mods.prism3 ? 3 : WP.tap.split, a0 = ang(dir[0], dir[1]);
            for (var s = 0; s < n; s++) { var a = a0 + (s - (n - 1) / 2) * 0.5; B.balls.push({ x: b.x, z: b.z, y: 1.1, vx: Math.sin(a) * 14, vz: Math.cos(a) * 14, dmg: b.dmg * 0.5, kind: 'prism', life: 0.35, split: false, bounce: 0, color: [0xffb3cf, 0x9fe3ff, 0xfff27a][s % 3], size: 0.6, hit: hitE }); }
          }
          if (b.pierce > 0) { b.pierce--; b.hit = hitE; b.split = false; continue; }   // 0.10.192 穿透
          if (b.bounce > 0) { var nx = nearest(b.x, b.z, 5, [hitE]); if (nx) { var dx = nx.x - b.x, dz = nx.z - b.z, dd = Math.sqrt(dx * dx + dz * dz) || 1; b.vx = dx / dd * 15; b.vz = dz / dd * 15; b.bounce--; b.hit = hitE; b.split = false; b.life = 0.5; continue; } }
          swapPop(B.balls, i); continue;
        }
        if (b.life <= 0) swapPop(B.balls, i);
      }
    }

    // ------------------------------------------------------------ 五个流派
    function lv(s) { return B.skills[s] | 0; }
    function cr(color, core) { return F.crescent(color, core); }
    var CRC = astral ? VAR[1] : 0xffd76a;
    function fireCrescent(a, big) {
      var L = lv('crescent'), sz = big ? 4.2 : L >= 2 ? 2.5 : 1.8, m = cr(big && astral ? VAR[0] : CRC, astral ? 0xffffff : 0xfff6d6);
      m.position.set(p.x, 0.9, p.z); m.rotation.set(0, a + Math.PI, 0); m.scale.set(sz, 1, sz * 0.7);
      B.crs.push({ m: m, x: p.x, z: p.z, a: a, sp: big ? 9 : 12, life: big ? 1.6 : 0.85, max: big ? 1.6 : 0.85, size: sz, dmg: (big ? 46 : 22) * st.atk, back: L >= 4 && !big, ret: false, hits: {}, spin: big ? 2.2 : 0, big: big, id: Math.random() });
    }
    function updateCrescents(dt) {
      for (var i = B.crs.length - 1; i >= 0; i--) {
        var c = B.crs[i]; c.life -= dt;
        if (c.slash) { c.m.material.uniforms.uA.value = Math.max(0, c.life / c.max); if (c.life <= 0) { F.crescentFree(c.m); B.crs.splice(i, 1); } continue; }
        if (c.spin) c.a += c.spin * dt;
        var sp = c.sp * (c.ret ? -1.3 : 1);
        c.x += Math.sin(c.a) * sp * dt; c.z += Math.cos(c.a) * sp * dt;
        if (c.ret) { var dx = p.x - c.x, dz = p.z - c.z; c.a = ang(-dx, -dz); }
        c.m.position.set(c.x, 0.9, c.z); c.m.rotation.y = c.a + Math.PI;
        c.m.material.uniforms.uA.value = Math.min(1, c.life / c.max * 3);
        if (astral && Math.random() < 0.6) F.burst(c.x, 1, c.z, { n: 1, colors: [VAR[1], 0xffffff], shape: 'star', speed: 0.4, up: 0.5, grav: 0, size: 0.35, life: 0.45 });
        var key = c.ret ? 'r' : 'g';
        each(c.x, c.z, c.size * 0.75, function (e) { var id = key + (e.boss ? 'boss' : e.uid); if (c.hits[id]) return; c.hits[id] = 1; damage(e, c.dmg, { dir: [Math.sin(c.a), Math.cos(c.a)], knock: 2.5, elem: 'crescent' }); });
        if (c.life <= 0) {
          if (c.back && !c.ret) { c.ret = true; c.life = c.max * 0.9; c.hits = {}; continue; }
          F.crescentFree(c.m); B.crs.splice(i, 1);
        }
      }
    }
    function chill(e, n) {
      if (e.boss || e.dead) { if (e.boss) e.slowT = 0; return; }
      e.slow = Math.max(e.slow, 0.45); e.slowT = 2;
      if (lv('frost') >= 2) { e.chill += n; if (e.chill >= 3 && e.frozen <= 0) { e.frozen = 2.2; e.chill = 0; if (e.atk) dropAtk(e.atk); e.st = 'chase'; F.burst(e.x, 0.8, e.z, { n: 6, color: 0xcff3ff, shape: 'snow', speed: 2, up: 2, size: 0.4 }); } }
    }
    function shatter(e) {
      F.shardBurst(e.x, 0.8, e.z, 14, 0xbfeaff, 6); F.ring(e.x, e.z, 2.4, 0x9fe3ff, 0.3); sfx('ice');
      each(e.x, e.z, 2.2, function (f) { if (f === e) return; damage(f, 18 * st.atk, { elem: 'frost', crit: false }); if (lv('frost') >= 5) chill(f, 2); });
    }
    function iceNova() {
      F.ring(p.x, p.z, 5.8, 0x9fe3ff, 0.5); F.burst(p.x, 0.5, p.z, { n: 20, color: 0xdff6ff, shape: 'snow', speed: 8, up: 1, size: 0.45, grav: 1, life: 0.6 });
      each(p.x, p.z, 5.5, function (e) { damage(e, 20 * st.atk, { elem: 'frost', crit: false }); chill(e, 1); }); sfx('ice');
    }
    function chainSpark(maxN, dmg, from) {
      var src = from || { x: p.x, z: p.z }, first = nearest(src.x, src.z, 8); if (!first) return;
      var pts = [[src.x, 1.1, src.z]], hit = [], cur = first;
      for (var k = 0; k < maxN && cur; k++) {
        hit.push(cur); pts.push([cur.x, cur.boss ? 2 : 0.8, cur.z]);
        damage(cur, dmg, { elem: 'spark' });
        if (lv('spark') >= 4 && !cur.boss) cur.mark = 1.2;
        if (lv('spark') >= 3) { var fork = nearest(cur.x, cur.z, 3.2, hit); if (fork) { F.bolt([[cur.x, 0.8, cur.z], [fork.x, 0.8, fork.z]], 0xfff27a, 0.12, 0.2, 0.35); damage(fork, dmg * 0.6, { elem: 'spark', crit: false }); } }
        cur = nearest(cur.x, cur.z, 4.6, hit);
      }
      F.bolt(pts, 0xfff27a, 0.2, 0.24, 0.5); F.bolt(pts, 0xffffff, 0.07, 0.16, 0.5);
      F.burst(first.x, 1, first.z, { n: 5, color: 0xfff27a, shape: 'spark', speed: 4, up: 2, size: 0.4, life: 0.3 });
      sfx('zap');
    }
    function skyBolt(e, dmg, r) {
      F.bolt([[e.x + rr(-0.4, 0.4), 9, e.z], [e.x, 4.5, e.z + 0.3], [e.x, 0.2, e.z]], 0xfff27a, 0.28, 0.25, 0.7, true);
      F.ring(e.x, e.z, r + 0.4, 0xfff6b0, 0.3);
      each(e.x, e.z, r, function (f) { damage(f, dmg, { elem: 'spark' }); });
    }
    var NEBP = astral ? [VAR[0], VAR[2], 0xffffff] : [0xb48cff, 0x7ad7ff, 0xffb3e6];
    function placeNebula(x, z, r, life, dps, end, orbit) {
      var m = F.nebula(NEBP); m.position.set(x, 0.07, z); m.scale.set(r, 1, r);
      B.nebs.push({ m: m, x: x, z: z, r: r, life: life, max: life, dps: dps, pull: 5 + r, end: end, orbit: orbit || 0, oa: rr(0, TAU) });
    }
    function updateNebulas(dt) {
      for (var i = B.nebs.length - 1; i >= 0; i--) {
        var n = B.nebs[i]; n.life -= dt;
        if (n.orbit) { n.oa += dt * 1.6; n.x = p.x + Math.sin(n.oa) * n.orbit; n.z = p.z + Math.cos(n.oa) * n.orbit; }
        var k = 1 - n.life / n.max, grow = Math.min(1, k * 5) * (n.life < 0.25 ? n.life / 0.25 : 1);
        n.m.position.set(n.x, 0.07, n.z); n.m.scale.set(n.r * grow, 1, n.r * grow); n.m.rotation.y += dt * 2;
        if (n.dark && !n.vx && F.vortex) n.vx = F.vortex(n.x, n.z, n.r * 1.15, { h: 1.3, pal: NEBP });   // 0.10.208 暗星云换成真黑洞
        if (n.vx) F.vortexSet(n.vx, { x: n.x, z: n.z, k: grow, a: Math.min(1, n.life / 0.25) });
        var pr = n.r * (n.dark ? 3.2 : 1.7);
        each(n.x, n.z, pr, function (e, d) {
          if (!e.boss && e.frozen <= 0 && d > 0.3) { var pull = n.pull * dt * (1 - d / (pr + 1)); e.x += (n.x - e.x) / d * pull; e.z += (n.z - e.z) / d * pull; }
          if (n.dps && d < n.r) { e.nebT = (e.nebT || 0) - dt; if (e.nebT <= 0) { e.nebT = 0.35; damage(e, n.dps * 0.35, { elem: 'nebula', crit: false }); } }
        });
        if (Math.random() < 0.7) { var a = rr(0, TAU); F.burst(n.x + Math.sin(a) * n.r, 0.3, n.z + Math.cos(a) * n.r, { n: 1, colors: NEBP, shape: 'star', speed: 0, up: 0.5, grav: 0, size: 0.3, life: 0.5 }); }
        if (n.life <= 0) {
          if (n.end) {
            var er = n.r * (n.dark ? 2.6 : 1.3);
            each(n.x, n.z, er, function (e, d) { var dd = d || 1; damage(e, n.end, { elem: n.isCharge ? '' : 'nebula', src: n.isCharge ? 'charge' : 'nebula', knock: 5, dir: [(e.x - n.x) / dd, (e.z - n.z) / dd], charge: !!(n.dark || n.isCharge) }); });
            F.ring(n.x, n.z, er + 0.5, NEBP[0], 0.5); F.ring(n.x, n.z, er * 0.6, 0xffffff, 0.35);
            F.burst(n.x, 0.6, n.z, { n: n.dark ? 50 : 16, colors: NEBP.concat([0xffffff]), shapes: ['star', 'spark'], speed: n.dark ? 12 : 6, up: 3, size: 0.5, life: 0.8 });
            if (n.dark) { B.shake = 0.6; B.stop = 0.1; sfx('boom'); if (F.vortexBoom) F.vortexBoom(n.x, n.z, er, NEBP); } else sfx('pop', 0.3);
          }
          if (n.vx) F.vortexFree(n.vx); F.nebulaFree(n.m); B.nebs.splice(i, 1);
        }
      }
    }
    // 花瓣：绕身的花瓣、飞出去的风刃、地上的小花、龙卷
    var PETAL_C = keeper ? 0x9fdc7a : 0xffb7d2;
    if (keeper) { F.petalMat.color.setHex(0xa8e07e); F.petalMat.emissive.setHex(0x5ab04a); }
    var petal = { a: 0, out: 0, outT: 4, flowerT: 0, tor: [], rad: 1.9 };
    var awakeKeys = [];
    function petalCount() { var L = lv('petal'); return L >= 5 ? 8 : L >= 2 ? 5 : L ? 3 : 0; }
    function updatePetals(dt) {
      var L = lv('petal');
      petal.a += dt * (L >= 5 ? 4.2 : 3.2);
      if (L >= 3) { petal.outT -= dt; if (petal.outT <= 0) { petal.out = 1.2; petal.outT = 4; sfx('wind'); } }
      if (petal.out > 0) petal.out -= dt;
      var cnt = petalCount(), base = L >= 5 ? 2.2 + Math.sin(B.t * 2.5) * 0.9 : 1.9;
      var outK = petal.out > 0 ? Math.sin((1 - petal.out / 1.2) * Math.PI) : 0, rad = base + outK * 4.5;
      petal.rad = rad;
      for (var i = 0; i < cnt; i++) {
        var a = petal.a + i / cnt * TAU, x = p.x + Math.sin(a) * rad, z = p.z + Math.cos(a) * rad;
        each(x, z, 0.55, function (e) { if (e.petalCd > B.t) return; e.petalCd = B.t + 0.4; damage(e, (L >= 5 ? 16 : 10) * st.atk * (outK > 0.3 ? 1.5 : 1), { elem: 'petal', knock: 1.5, dir: [Math.sin(a), Math.cos(a)], crit: true }); });
      }
      // 地上的小花（踩到回血）
      if (L >= 4) {
        petal.flowerT -= dt;
        if (petal.flowerT <= 0 && p.vx * p.vx + p.vz * p.vz > 1) { petal.flowerT = 1.4; if (B.flowers.length < 8) B.flowers.push({ x: p.x, z: p.z, life: 7 }); }
      }
      for (i = B.flowers.length - 1; i >= 0; i--) {
        var f = B.flowers[i]; f.life -= dt;
        if (f.life <= 0) { B.flowers.splice(i, 1); continue; }
        var fdx = f.x - p.x, fdz = f.z - p.z;
        if (fdx * fdx + fdz * fdz < 0.81 && p.hp < p.max) { heal(4, f.x, f.z); B.flowers.splice(i, 1); }
      }
      // 百花龙卷（修复双重觉醒临时龙卷 t.temp 不消散泄漏）
      for (i = petal.tor.length - 1; i >= 0; i--) {
        var t = petal.tor[i];
        if (t.temp != null) { t.temp -= dt; if (t.temp <= 0) { petal.tor.splice(i, 1); continue; } }
        var tg = nearest(t.x, t.z, 12);
        if (tg) { var dx = tg.x - t.x, dz = tg.z - t.z, dd = Math.sqrt(dx * dx + dz * dz) || 1; t.vx += dx / dd * 14 * dt; t.vz += dz / dd * 14 * dt; }
        var sp2 = t.vx * t.vx + t.vz * t.vz; if (sp2 > 30.25) { var sp = Math.sqrt(sp2); t.vx *= 5.5 / sp; t.vz *= 5.5 / sp; }
        t.x += t.vx * dt; t.z += t.vz * dt; t.a += dt * 7;
        var rdx = t.x - p.x, rdz = t.z - p.z, rd2 = rdx * rdx + rdz * rdz;
        if (rd2 > 81) { var rd = Math.sqrt(rd2); t.vx += -rdx / rd * 8 * dt; t.vz += -rdz / rd * 8 * dt; }
        each(t.x, t.z, 1.8, function (e) { if (e.torCd > B.t) return; e.torCd = B.t + 0.3; damage(e, 14 * st.atk, { elem: 'petal', crit: false, knock: 1, dir: [t.vx / 5, t.vz / 5] }); });
      }
    }

    // 每个流派的节奏
    function updateSchools(dt) {
      var S = B.schoolT;
      function tick(k, every) { S[k] = (S[k] || 0) - dt; if (S[k] <= 0) { S[k] = every; return true; } return false; }
      var L = lv('crescent');
      if (L && !B.awake.crescent && tick('crescent', 1.5)) {
        var d = aimDir(), a = ang(d[0], d[1]);
        fireCrescent(a); if (L >= 3) fireCrescent(a + Math.PI); if (L >= 5) { fireCrescent(a + Math.PI / 2); fireCrescent(a - Math.PI / 2); }
        sfx('swish');
      }
      if (B.awake.crescent && tick('crescentS', 2.8)) { for (var q = 0; q < 8; q++) fireCrescent(q * TAU / 8 + B.t, true); B.shake = Math.max(B.shake, 0.15); sfx('swish'); }
      L = lv('frost');
      if (L && tick('frost', 1.15)) { var t = nearest(p.x, p.z, 9); if (t) { var dx = t.x - p.x, dz = t.z - p.z, dd = Math.hypot(dx, dz) || 1; shoot(p.x, p.z, [dx / dd, dz / dd], 14 * st.atk, 'frost', { speed: 15, life: 0.7, color: 0x9fe3ff, size: 0.8 }); if (L >= 5 || B.awake.frost) shoot(p.x, p.z, [dx / dd * 0.94 + dz / dd * 0.34, dz / dd * 0.94 - dx / dd * 0.34], 12 * st.atk, 'frost', { speed: 15, life: 0.7, color: 0x9fe3ff, size: 0.7 }); } }
      if (L >= 4 && tick('nova', 6)) iceNova();
      if (B.awake.frost && tick('castle', 7)) castle();
      L = lv('spark');
      if (L && tick('spark', 1.3)) chainSpark(L >= 2 ? 5 : 3, 16 * st.atk);
      if (L >= 5 && tick('sky', 2.5)) { var e = B.enemies[(Math.random() * B.enemies.length) | 0]; if (e && Math.hypot(e.x - p.x, e.z - p.z) < 10) skyBolt(e, 26 * st.atk, 1.6); }
      if (B.awake.spark) { cloud.on = true; if (tick('cloud', 0.34)) { var ce = nearest(p.x + rr(-4, 4), p.z + rr(-4, 4), 9); if (ce) { skyBolt(ce, 30 * st.atk, 1.8); if (Math.random() < 0.5) chainSpark(2, 14 * st.atk, ce); } } }
      L = lv('nebula');
      if (L && !B.awake.nebula && tick('nebula', 5)) {
        var n = L >= 4 ? 2 : 1;
        for (var k = 0; k < n; k++) {
          if (L >= 5) placeNebula(p.x, p.z, 2.4, 3.2, 20 * st.atk, L >= 3 ? 34 * st.atk : 0, 3.2 + k * 0.5);
          else { var cl = cluster(p.x, p.z, 9) || nearest(p.x, p.z, 9); var cx = cl ? cl.x + k * 2.5 : p.x + rr(-3, 3), cz = cl ? cl.z : p.z + rr(-3, 3); placeNebula(cx, cz, L >= 2 ? 2.8 : 2, 2.6, 18 * st.atk, L >= 3 ? 34 * st.atk : 0); }
        }
        sfx('magic');
      }
      if (B.awake.nebula && tick('hole', 9)) { var c2 = cluster(p.x, p.z, 10) || { x: p.x + p.fx * 4, z: p.z + p.fz * 4 }; placeNebula(c2.x, c2.z, 4.6, 2.6, 22 * st.atk, 150 * st.atk); B.nebs[B.nebs.length - 1].dark = true; B.nebs[B.nebs.length - 1].pull = 16; sfx('magic'); }
      if (B.awake.petal && !petal.tor.length) for (var j = 0; j < 3; j++) petal.tor.push({ x: p.x + rr(-3, 3), z: p.z + rr(-3, 3), vx: 0, vz: 0, a: j });
      // 双重觉醒：两个超武一起爆发（缓存 awakeKeys，避免每帧 Object.keys）
      if (awakeKeys.length >= 2 && tick('double', 16)) dualAwaken(awakeKeys);
    }
    function castle() {
      var n = 12;
      for (var i = 0; i < n; i++) (function (i) {
        B.later.push({ at: B.t + i * 0.06, fn: function () {
          var a = i * 0.9 + B.t, r = 2 + i * 0.6, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
          B.spikes.push({ x: x, z: z, t: 0, life: 1.3, s: rr(0.8, 1.3), a: rr(0, TAU) });
          each(x, z, 1.6, function (e) { damage(e, 24 * st.atk, { elem: 'frost' }); chill(e, 3); });
          F.burst(x, 0.2, z, { n: 4, color: 0xdff6ff, shape: 'snow', speed: 3, up: 4, size: 0.4 });
        } });
      })(i);
      B.later.push({ at: B.t + 1.6, fn: function () { B.spikes.forEach(function (s) { F.shardBurst(s.x, 1.2, s.z, 6, 0xcff3ff, 5); each(s.x, s.z, 1.8, function (e) { damage(e, 18 * st.atk, { elem: 'frost', crit: false }); }); }); B.spikes.length = 0; B.shake = 0.3; sfx('ice'); } });
      sfx('ice');
    }
    function dualAwaken(aw) {
      ui.banner('双重觉醒', aw.map(function (k) { return C.schools[k].super; }).join(' × '));
      B.stop = 0.12; B.shake = 0.6; B.zoom = 1;
      F.ring(p.x, p.z, 12, 0xffffff, 0.7); F.burst(p.x, 1.5, p.z, { n: 60, colors: [0xffd76a, 0x9fe3ff, 0xfff27a, 0xc3a6ff, 0xffb3cf], shapes: ['star', 'spark', 'heart'], speed: 14, up: 6, size: 0.6, life: 1 });
      aw.forEach(function (k) {
        if (k === 'crescent') for (var q = 0; q < 12; q++) fireCrescent(q * TAU / 12, true);
        if (k === 'frost') castle();
        if (k === 'spark') for (var j = 0; j < 6; j++) { var e = B.enemies[(Math.random() * B.enemies.length) | 0]; if (e) skyBolt(e, 40 * st.atk, 2); }
        if (k === 'nebula') { placeNebula(p.x + p.fx * 3, p.z + p.fz * 3, 5, 2.4, 24 * st.atk, 180 * st.atk); B.nebs[B.nebs.length - 1].dark = true; }
        if (k === 'petal') petal.tor.push({ x: p.x, z: p.z, vx: 0, vz: 0, a: 0, temp: 6 });
      });
      each(p.x, p.z, 12, function (e) { damage(e, 60 * st.atk, { crit: false, elem: 'gold' }); });
      sfx('awaken');
    }
    // 雷云（雷云音乐会）
    var cloud = { on: false, g: null };
    function updateCloud(dt) {
      if (!cloud.on) return;
      if (!cloud.g) {
        var Lc = [], S = W.S;
        [[0, 0, 0, 1.3], [1.1, -0.1, 0.2, 0.95], [-1.1, -0.1, 0.1, 1.0], [0.4, 0.5, -0.3, 0.9], [-0.5, 0.4, 0.4, 0.8]].forEach(function (c, i) { W.part(Lc, S.sphLo, i % 2 ? 0xd9dcf5 : 0xf2f3ff, c[0], c[1], c[2], c[3], c[3] * 0.75, c[3]); });
        cloud.g = new T.Mesh(W.merge(Lc), W.toon({ vertexColors: true, emissive: 0x30306a, emissiveIntensity: 0.25, transparent: true, opacity: 0.72, depthWrite: false }));
        cloud.g.scale.setScalar(0.62); cloud.g.renderOrder = 5;
        ctx.scene.add(cloud.g);
      }
      // 小一点、半透明、飘在奶蛙身后上方，不挡住怪
      cloud.g.position.set(p.x + Math.sin(B.t) * 0.5, 4.6 + Math.sin(B.t * 2) * 0.2, p.z - 2.6);
    }

    // ------------------------------------------------------------ 关底 Boss
    function startBoss() {
      // 0.10.186：关卡可以指定首领（公会首领 dragon）；公会首领的血量 = 公会共用血条（关卡 cfg.hp / cfg.max 传进来），阶段按 90 秒计时切换
      var bid = (B.stage && B.stage.boss) || ctx.chapter.boss, BC = C.boss[bid], g = W.bossModel(bid);
      var bx = clamp(p.x, -8, 8), bz = clamp(p.z - 8, -AR + 3, AR - 3);
      g.position.set(bx, 14, bz); g.scale.setScalar(1.2); ctx.scene.add(g);
      var hp = B.stage && B.stage.hp ? Math.round(B.stage.hp) : Math.round(BC.hp * (1 + 0.1 * st.lvEq) * HT.bossHp);
      var max = B.stage && B.stage.max ? Math.round(B.stage.max) : hp;
      B.boss = { boss: true, id: bid, BC: BC, g: g, parts: g.userData.parts, x: bx, z: bz, r: BC.r, hp: hp, max: max, stag: 0, stagMax: BC.stagger * (1 + 0.05 * st.lvEq), broken: 0, phase: 0, armor: false,
        st: 'enter', t: 0, cd: 2, face: 0, flash: 0, sq: 0, sqv: 0, dead: false, stunT: 0, kx: 0, kz: 0, moves: 0, roll: null, dmg: BC.dmg * HT.dmg, timed: BC.timed || 0, clock: 0, guild: !!(B.stage && B.stage.guild) };
      // 可破坏部位：每一下伤害也削“当前露出来的部位”，打坏掉星砂、加失衡
      if (BC.parts) {
        var b = B.boss; b.brk = BC.parts.map(function (q) { return { id: q.id, name: q.name, hp: q.hp * (1 + 0.1 * st.lvEq), max: q.hp * (1 + 0.1 * st.lvEq), done: false }; });
        b.partHit = function (v) {
          var q = null; for (var i = 0; i < b.brk.length; i++) if (!b.brk[i].done) { q = b.brk[i]; break; }
          if (!q) return; q.hp -= v;
          if (q.hp <= 0) {
            q.done = true; var m = g.userData.parts[q.id];
            if (m) { m.visible = false; F.shardBurst(b.x + (m.position.x || 0), 2.4, b.z, 22, 0xffd76a, 7); }
            F.burst(b.x, 3, b.z, { n: 36, colors: [0x9fe3ff, 0xffd76a, 0xffffff], shapes: ['star', 'spark'], speed: 9, up: 8, size: 0.6, life: 1.2 });
            b.stag = Math.min(b.stagMax, b.stag + b.stagMax * 0.4); B.shake = 0.6; B.stop = 0.12;
            ui.banner('打坏了「' + q.name + '」！', '星砂洒了一地'); sfx('break');
            if (ui.partBreak) ui.partBreak(b, q);
          }
        };
      }
      if (TX) TX.bossStart(B.boss);
      ui.boss(B.boss, true); ui.banner(BC.name, B.boss.guild ? '公会首领 · ' + BC.timed + ' 秒爆发窗口' : '关底 Boss 登场！');
      sfx('boss');
    }
    function bossAtk(kind, o) { var b = B.boss; var a = windup(null, kind, Object.assign({ src: 'boss', dmg: b.dmg }, o)); a.bossMove = o.move; a.boss = b; return a; }
    function bossImpact(a) {
      var b = B.boss; if (!b || b.dead) return;
      if (a.bossMove === 'slam') { b.x = a.x; b.z = a.z; b.y = 0; b.sqv += 18; F.ring(a.x, a.z, a.r + 1, 0xffe08a, 0.5); F.burst(a.x, 0.3, a.z, { n: 20, colors: [0xffe08a, 0xa8582a, 0xffffff], shapes: ['candy', 'dot'], speed: 8, up: 5, size: 0.5 }); B.shake = 0.5; sfx('boom'); }
      if (a.bossMove === 'sweep') { b.sqv += 8; F.burst(b.x + Math.sin(a.ang) * 3, 0.6, b.z + Math.cos(a.ang) * 3, { n: 12, colors: [0xffe08a, 0xffffff], shape: 'spark', speed: 6, up: 2, size: 0.5 }); sfx('slam'); }
      if (a.bossMove === 'roll') { b.roll = { a: a.ang, t: 0, len: a.len }; }
      if (a.bossMove === 'rain') { F.burst(a.x, 0.4, a.z, { n: 10, colors: [0xff9fbf, 0xffd76a, 0x9fe3ff], shapes: ['candy', 'star'], speed: 5, up: 4, size: 0.5 }); F.ring(a.x, a.z, a.r + 0.4, 0xff9fbf, 0.3); }
    }
    function updateBoss(dt, dtReal) {
      var b = B.boss; if (!b) return;
      var g = b.g, P = b.parts;
      b.flash = Math.max(0, b.flash - dt * 5);
      b.sqv += (-b.sq * 60 - b.sqv * 7) * dt; b.sq += b.sqv * dt;
      var fl = b.flash * 0.6;
      if (fl > 0 || b._lastFl > 0) { B.bossFlash(g, fl, b); b._lastFl = fl; }
      if (g.userData.tick) g.userData.tick(B.real, b);   // 0.10.186 魔龙：翅膀扇动、发条钥匙转
      if (b.dead) { b.t += dt; g.scale.setScalar(1.2 * Math.max(0.01, 1 - b.t * 0.6)); g.rotation.y += dt * 6; g.position.y = b.t * 1.5; if (b.t > 1.6) { g.visible = false; } return; }
      b.t += dt;
      if (b.st === 'enter') { g.position.y = Math.max(0, 14 - b.t * 22); if (g.position.y <= 0) { b.st = 'idle'; b.t = 0; b.sqv += 20; B.shake = 0.6; F.ring(b.x, b.z, 5, 0xffe08a, 0.6); sfx('boom'); } }
      else {
        // 阶段
        // 公会首领按爆发窗口的时间切阶段（共用血条很长，不按血量）；时间到就结束这一次挑战
        // 公会首领按真实倒计时切阶段（不受魔女时间减速），时间到结束本轮挑战
        if (b.timed) { b.clock += (dtReal != null ? dtReal : dt); if (b.clock >= b.timed && !B.over) { ui.banner('时间到！', '这一轮爆发结束'); B.timeUp = true; finish(true); return; } }
        var frac = b.timed ? 1 - b.clock / b.timed : b.hp / b.max, ph = frac <= b.BC.phases[2] ? 2 : frac <= b.BC.phases[1] ? 1 : 0;
        if (ph > b.phase) {
          b.phase = ph; ui.banner('第 ' + (ph + 1) + ' 阶段', b.BC.phaseNames[ph]); sfx('boss');
          if (ph === 1) { b.armor = true; P.armor.visible = true; }
          if (ph === 2) { b.armor = false; P.armor.visible = false; F.shardBurst(b.x, 1.5, b.z, 24, 0xc9762e, 7); b.dmg = b.BC.dmg * 1.3 * HT.dmg; }
          b.st = 'idle'; b.cd = 1.2;
        }
        if (TX && TX.bossTick(b, dt)) { /* 0.10.205 回血小菇、半血蓄力：这帧首领被接管 */ }
        else if (b.broken > 0) {
          b.broken -= dt; b.sq = 0.25 + 0.05 * Math.sin(b.t * 10);
          if (b.broken <= 0) { b.stag = 0; ui.boss(b); }
        } else if (b.stunT > 0) { b.stunT -= dt; }
        else if (b.roll) {
          b.roll.t += dt; var rsp = 11;
          b.x += Math.sin(b.roll.a) * rsp * dt; b.z += Math.cos(b.roll.a) * rsp * dt; g.rotation.x = b.roll.t * 8;
          if (Math.hypot(p.x - b.x, p.z - b.z) < b.r + PC.radius && p.inv <= 0 && p.air <= 0) hurt(b.dmg, b.x, b.z);
          if (b.roll.t * rsp > b.roll.len || Math.hypot(b.x, b.z) > AR - 1) { b.roll = null; g.rotation.x = 0; b.sqv += 14; B.shake = 0.3; }
        } else if (b.st === 'idle') {
          var dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
          b.face += wrapA(ang(dx, dz) - b.face) * Math.min(1, dt * 3);
          if (d > 4) { b.x += dx / d * b.BC.speed * dt; b.z += dz / d * b.BC.speed * dt; }
          b.cd -= dt * (b.phase === 2 ? 1.35 : 1) * HT.bossCd;
          if (b.cd <= 0 && !B.atks.some(function (a) { return a.src === 'boss'; })) bossChoose(d, dx, dz);
        }
        // 失衡打满：倒地 + 宠物飞扑
        if (b.broken <= 0 && b.stag >= b.stagMax) {
          b.broken = 5.5; b.roll = null; g.rotation.x = 0; B.atks.slice().forEach(function (a) { if (a.src === 'boss') dropAtk(a); });
          if (b.armor) { b.armor = false; P.armor.visible = false; F.shardBurst(b.x, 1.4, b.z, 20, 0xc9762e, 6); }
          ui.banner('失衡！', b.BC.name.split(' · ')[0] + '摔倒了'); B.stop = 0.15; B.shake = 0.5; B.gauge = Math.min(100, B.gauge + 20);
          sfx('break'); (ui.comboReady || ui.petStrike)(b);
        }
      }
      g.position.x = b.x; g.position.z = b.z; if (b.st !== 'enter') g.position.y = b.y || 0;
      if (!b.roll) g.rotation.y = b.face;
      var sy = 1 - b.sq * 0.18, sx = 1 + b.sq * 0.12;
      g.scale.set(1.2 * sx, 1.2 * sy, 1.2 * sx);
      if (b.phase === 2) { var pk = 0.5 + 0.5 * Math.sin(B.t * 6); P.body.material.emissive.setRGB(0.16 + 0.08 * pk, 0.09 + 0.04 * pk, 0.05); }
    }
    function bossChoose(d, dx, dz) {
      var b = B.boss, ph = b.phase, r = Math.random(), a0 = ang(dx, dz);
      b.moves++;
      if (b.moves % 5 === 0) { // 召唤小怪
        for (var i = 0; i < 4; i++) spawn(i % 2 ? 'gummy' : 'ghost', b.x + rr(-3, 3), b.z + rr(-3, 3));
        b.sqv += 14; b.cd = 2; ui.num(b.x, 4.6, b.z, '出来吧！', 'block'); return;
      }
      if (ph === 2 && r < 0.4) {
        for (var k = 0; k < 6; k++) bossAtk('circle', { x: p.x + rr(-3.5, 3.5), z: p.z + rr(-3.5, 3.5), r: 1.4, time: 0.9 + k * 0.18, red: true, move: 'rain' });
        b.cd = 3.2; return;
      }
      if (ph >= 1 && r < 0.55) { bossAtk('line', { x: b.x, z: b.z, ang: a0, len: 14, w: 2.8, time: 1.0, red: true, move: 'roll' }); b.cd = 3.4; return; }
      if (d < 5.5 && r < 0.8) { bossAtk('sector', { x: b.x, z: b.z, r: 4.6, ang: a0, arc: 1.1, time: 0.95, red: false, move: 'sweep' }); b.cd = 2.2; return; }
      // 跳砸
      var tx = p.x, tz = p.z;
      bossAtk('circle', { x: tx, z: tz, r: 3.2, time: 1.15, red: true, move: 'slam' });
      b.jumpFrom = [b.x, b.z]; b.y = 0; b.jumpTo = [tx, tz]; b.jumpT = 0; b.cd = 2.8;
      B.later.push({ at: B.t + 0.35, fn: function () { if (B.boss && !B.boss.dead && B.boss.broken <= 0) B.boss.jumping = 0.8; } });
    }
    function bossJump(dt) {
      var b = B.boss; if (!b || !b.jumping) return;
      b.jumping -= dt; var k = clamp(1 - b.jumping / 0.8, 0, 1);
      b.x = b.jumpFrom[0] + (b.jumpTo[0] - b.jumpFrom[0]) * k; b.z = b.jumpFrom[1] + (b.jumpTo[1] - b.jumpFrom[1]) * k; b.y = Math.sin(k * Math.PI) * 7;
      if (b.jumping <= 0) { b.jumping = 0; b.y = 0; }
    }
    function bossDie(b) {
      B.bossDown = true; B.atks.slice().forEach(dropAtk);
      ui.banner('胜利！', b.BC.name + ' 变成了一地糖果');
      F.burst(b.x, 2, b.z, { n: 80, colors: [0xffd76a, 0xff9fbf, 0x9fe3ff, 0xc3a6ff, 0xffffff], shapes: ['star', 'candy', 'heart', 'spark'], speed: 12, up: 9, size: 0.7, life: 1.4 });
      F.ring(b.x, b.z, 9, 0xffffff, 0.8); B.stop = 0.25; B.shake = 0.8;
      for (var i = 0; i < 14; i++) dropGem(b.x + rr(-3, 3), b.z + rr(-3, 3), 3);
      ui.badgeDrop(b.x, b.z, true);
      if (ui.bossDown) ui.bossDown(b);
      B.enemies.forEach(function (e) { if (!e.dead) kill(e, {}); });
      sfx('win');
      // 0.10.205 星渊无限塔：首领层打完不结束这一局，清场后接着往下（并释放该层首领模型，防止显存泄漏）
      if (B.noBossEnd) {
        B.later.push({ at: B.t + 2.4, fn: function () {
          ctx.scene.remove(b.g);
          b.g.traverse(function (o) {
            if (o.geometry && W.geos && W.geos.indexOf(o.geometry) < 0) o.geometry.dispose();
            if (o.material && o.material.dispose && W.mats && W.mats.indexOf(o.material) < 0) o.material.dispose();
          });
          B.boss = null; B.bossDown = false; ui.boss(null, false);
          if (B.stage && !B.stage.done) clearStage();
        } });
        return;
      }
      B.later.push({ at: B.t + 2.4, fn: function () { finish(true); } });
    }
    // 宠物飞扑造成的伤害（exp.js 播动画，落地时调用）
    function petHit(x, z) {
      var b = B.boss, dmg = 260 * st.atk * (1 + (ctx.petLevel || 0) * 0.04);
      if (b && !b.dead) damage(b, dmg, { crit: false, label: '宠物连携' });
      each(x, z, 4.5, function (e) { if (!e.boss) damage(e, 80 * st.atk, { knock: 6, dir: [(e.x - x) / 3, (e.z - z) / 3], crit: false }); });
      F.ring(x, z, 6, 0xfff2a8, 0.6); F.burst(x, 1, z, { n: 40, colors: [0xffd76a, 0xff9fbf, 0xffffff], shapes: ['star', 'heart'], speed: 9, up: 7, size: 0.6, life: 1 });
      B.shake = 0.6; B.stop = 0.12; sfx('boom');
    }

    // ------------------------------------------------------------ 交互物
    function placeProps() {
      var PR = C.props;
      function spot(minD) { for (var k = 0; k < 40; k++) { var a = rr(0, TAU), r = rr(3, AR - 2.5), x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.hypot(x - p.x, z - p.z) < minD) continue; if (B.props.some(function (q) { return Math.hypot(q.x - x, q.z - z) < 3.5; })) continue; return [x, z]; } return [rr(-8, 8), rr(-8, 8)]; }
      // 0.10.199：交互物放在固定的整齐位置（左右上方各一个），重生回原位；底下一圈奶白细环
      var SLOTS = [[-5.2, -6], [5.2, -6], [0, -11]];
      function addProp(kind) {
        var s = SLOTS[B.props.length] || spot(4), g = W.PROP[kind](); g.position.set(s[0], 0, s[1]); g.rotation.y = s[0] < 0 ? 0.4 : -0.4; ctx.scene.add(g);
        var r = kind === 'mushroom' ? 1.1 : 0.7;
        if (W.baseRing) { var br = W.baseRing(r * 1.6); g.add(br); }
        B.props.push({ kind: kind, g: g, x: s[0], z: s[1], home: s, st: 'idle', t: 0, sq: 0, sqv: 0, r: r, cd: 0 });
      }
      var CNT = (ctx.chapter && ctx.chapter.props) || { pinecone: PR.pinecone.n, mushroom: PR.mushroom.n, honey: PR.honey.n };
      ['pinecone', 'mushroom', 'honey'].forEach(function (k) { for (var i = 0; i < Math.min(1, CNT[k] | 0); i++) if (B.props.length < 2) addProp(k); });
      B.respawnProp = function (q) { var s = q.home || spot(6); q.x = s[0]; q.z = s[1]; q.g.position.set(q.x, 0, q.z); q.g.visible = true; q.st = 'idle'; q.t = 0; q.sqv = 12; F.burst(q.x, 0.3, q.z, { n: 8, color: 0xffffff, shape: 'spark', speed: 2, up: 2, size: 0.4 }); };
    }
    function propHitCheck() {   // 奶蛙的攻击打到交互物（任何近战 / 子弹靠近都算）
      B.props.forEach(function (q) {
        if (q.st !== 'idle' || q.kind === 'mushroom') return;
        var near = Math.hypot(q.x - p.x, q.z - p.z) < q.r + (WP.id === 'staff' ? 1.2 : WP.tap.range + 0.2) && p.swing > 0.9;
        if (!near) for (var i = 0; i < B.balls.length; i++) if (Math.hypot(B.balls[i].x - q.x, B.balls[i].z - q.z) < q.r + 0.3) { near = true; B.balls.splice(i, 1); break; }
        if (!near) for (i = 0; i < B.crs.length; i++) if (!B.crs[i].slash && Math.hypot(B.crs[i].x - q.x, B.crs[i].z - q.z) < q.r + 1) { near = true; break; }
        if (!near) return;
        if (q.kind === 'pinecone') { q.st = 'fuse'; q.t = 0; sfx('fuse'); }
        else if (q.kind === 'honey') breakHoney(q);
      });
    }
    function struck(x, z, r) {
      if (Math.hypot(x - p.x, z - p.z) < r + (WP.id === 'staff' ? 1.2 : WP.tap.range + 0.2) && p.swing > 0.9) return true;
      for (var i = 0; i < B.balls.length; i++) if (Math.hypot(B.balls[i].x - x, B.balls[i].z - z) < r + 0.3) { B.balls.splice(i, 1); return true; }
      for (i = 0; i < B.crs.length; i++) if (!B.crs[i].slash && Math.hypot(B.crs[i].x - x, B.crs[i].z - z) < r + 1) return true;
      return false;
    }
    function breakHoney(q) {
      var H2 = C.props.honey;
      q.st = 'gone'; q.t = 0; q.g.visible = false;
      F.shardBurst(q.x, 0.8, q.z, 10, 0xffb648, 4); F.burst(q.x, 0.6, q.z, { n: 14, colors: [0xffc23d, 0xffe08a], shape: 'dot', speed: 4, up: 3, size: 0.5 });
      var m = W.PROP.puddle(); m.position.set(q.x, 0.04, q.z); m.scale.setScalar(0.1); ctx.scene.add(m);
      B.puddles.push({ m: m, x: q.x, z: q.z, r: H2.r, life: H2.last, max: H2.last });
      for (var i = 0; i < H2.heal; i++) dropHeart(q.x + rr(-1, 1), q.z + rr(-1, 1));
      sfx('splat');
    }
    B.puddleAt = function (x, z) { for (var i = 0; i < B.puddles.length; i++) { var u = B.puddles[i], dx = u.x - x, dz = u.z - z; if (dx * dx + dz * dz < u.r * u.r) return true; } return false; };
    function updateProps(dt) {
      var PR = C.props;
      B.props.forEach(function (q) {
        q.t += dt; q.sqv += (-q.sq * 70 - q.sqv * 8) * dt; q.sq += q.sqv * dt;
        if (q.st === 'gone') { if (q.t > (q.kind === 'honey' ? PR.honey.respawn : PR.pinecone.respawn)) B.respawnProp(q); return; }
        if (q.kind === 'pinecone' && q.st === 'fuse') {
          W.setFlash(q.g, (Math.sin(q.t * 40) > 0 ? 0.7 : 0.1));
          q.sq = 0.15 * Math.sin(q.t * 30);
          if (q.t >= PR.pinecone.fuse) {
            q.st = 'gone'; q.t = 0; q.g.visible = false; W.setFlash(q.g, 0);
            each(q.x, q.z, PR.pinecone.r, function (e, d) { var dd = d || 1; damage(e, PR.pinecone.dmg * st.atk, { knock: 8, dir: [(e.x - q.x) / dd, (e.z - q.z) / dd], charge: true }); });
            if (Math.hypot(p.x - q.x, p.z - q.z) < PR.pinecone.r * 0.6 && p.inv <= 0) hurt(8, q.x, q.z);
            F.ring(q.x, q.z, PR.pinecone.r + 0.6, 0xffb36b, 0.5); F.ring(q.x, q.z, PR.pinecone.r * 0.5, 0xffffff, 0.3);
            F.burst(q.x, 0.8, q.z, { n: 30, colors: [0xffb36b, 0x8a5530, 0xffe08a, 0xffffff], shapes: ['dot', 'star', 'candy'], speed: 9, up: 6, size: 0.6, life: 0.8 });
            F.shardBurst(q.x, 0.8, q.z, 12, 0x9a6234, 7);
            B.shake = 0.45; B.stop = 0.06; sfx('boom');
          }
        }
        if (q.kind === 'mushroom') {
          q.cd -= dt;
          if (q.cd <= 0 && p.air <= 0 && Math.hypot(p.x - q.x, p.z - q.z) < q.r) {
            var M = PR.mushroom, mx = p.moveX || p.fx, mz = p.moveZ || p.fz, md = Math.hypot(mx, mz) || 1;
            var tg = cluster(p.x, p.z, 8);
            var tx = tg ? tg.x : p.x + mx / md * M.launch, tz = tg ? tg.z : p.z + mz / md * M.launch;
            jump(tx, tz, M.air, 'bounce'); q.sqv -= 16; q.cd = 1.5; sfx('boing');
          }
        }
        var s = 1 + q.sq * 0.3; q.g.scale.set(1 / Math.sqrt(Math.max(0.3, s)), s, 1 / Math.sqrt(Math.max(0.3, s)));
      });
      for (var i = B.puddles.length - 1; i >= 0; i--) {
        var u = B.puddles[i]; u.life -= dt;
        u.m.scale.setScalar(u.r * Math.min(1, (u.max - u.life) * 4) * Math.min(1, u.life));
        if (u.life <= 0) { ctx.scene.remove(u.m); B.puddles.splice(i, 1); }
      }
    }

    // ------------------------------------------------------------ 奶蛙每帧
    function updatePlayer(dt, input) {
      p.atkCd -= dt * (B.envAspd || 1); p.dodgeCd -= dt; p.inv -= dt; p.hurtT -= dt; p.swing = Math.max(0, p.swing - dt * 4); p.spinT -= dt;
      var mx = input.x, mz = input.z, ml = Math.hypot(mx, mz);
      p.moveX = mx; p.moveZ = mz;
      if (p.air > 0) {
        p.air -= dt; var k = clamp(1 - p.air / p.airMax, 0, 1);
        p.x = p.ax0 + (p.ax1 - p.ax0) * k; p.z = p.az0 + (p.az1 - p.az0) * k; p.y = Math.sin(k * Math.PI) * (p.airKind === 'slam' ? 3.2 : p.airKind === 'float' ? 3.9 : p.airKind === 'vent' ? 3.2 : 2.6);
        if (p.air <= 0) { p.y = 0; land(); }
      } else if (p.dash) {
        var D = p.dash; D.t += dt; var f = Math.min(1, D.t / D.dur);
        var nx = D.x0 + D.dx * D.len * f, nz = D.z0 + D.dz * D.len * f;
        F.burst(p.x, 1, p.z, { n: 2, colors: [0x7fe0c4, 0xffffff], shape: 'spark', speed: 0.5, up: 0.3, grav: 0, size: 0.5, life: 0.35 });
        p.x = nx; p.z = nz;
        each(p.x, p.z, 1.3, function (e) { if (D.hit.indexOf(e) >= 0) return; D.hit.push(e); damage(e, WP.charge.dmg * st.atk, { charge: true, dir: [D.dx, D.dz], knock: 2 }); });
        if (f >= 1) {
          var c = WP.charge; slashFx(ang(D.dx, D.dz), c.dash * 0.5, 1, 0x7fe0c4, 0.6); B.shake = 0.25; B.stop = Math.max(B.stop, D.hit.length ? 0.06 : 0);
          if (B.mods.ghost) { var g2 = { x0: D.x0, z0: D.z0, dx: D.dx, dz: D.dz, len: D.len }; B.later.push({ at: B.t + 0.4, fn: function () {
            for (var s = 0; s <= 6; s++) F.burst(g2.x0 + g2.dx * g2.len * s / 6, 1, g2.z0 + g2.dz * g2.len * s / 6, { n: 2, colors: [0x7fe0c4, 0xffffff], shape: 'spark', speed: 2, up: 1, size: 0.5, life: 0.35 });
            B.enemies.concat(B.boss ? [B.boss] : []).forEach(function (e) { if (e.dead) return; var ex = e.x - g2.x0, ez = e.z - g2.z0, al = ex * g2.dx + ez * g2.dz, sd = Math.abs(ex * g2.dz - ez * g2.dx); if (al > -0.5 && al < g2.len + 0.5 && sd < 1.3 + e.r) damage(e, c.dmg * 0.7 * st.atk, { charge: true, crit: false }); });
            sfx('flash');
          } }); }
          p.dash = null;
        }
      } else if (p.dodgeT > 0) {
        p.dodgeT -= dt; var dsp = PC.dodgeDist / PC.dodgeTime;
        p.x += p.dx * dsp * dt; p.z += p.dz * dsp * dt;
        if (Math.random() < 0.6) F.burst(p.x, 0.4, p.z, { n: 1, color: B.witch > 0 ? 0xd8c4ff : 0xffffff, shape: 'dot', speed: 0.3, up: 0.3, grav: 0, size: 0.8, life: 0.3 });
      } else {
        var sp = st.speed * (p.hold ? 0.55 : 1) * (B.puddleAt(p.x, p.z) ? 0.85 : 1) * (B.mvMul || 1) * (B.envMv || 1) * (TX ? TX.mvMul() : 1);
        var tvx = ml > 0.05 ? mx / Math.max(1, ml) * sp : 0, tvz = ml > 0.05 ? mz / Math.max(1, ml) * sp : 0;
        var acc = 1 - Math.exp(-dt * (B.grip || B.txGrip || 14));   // 0.10.205 浮冰岛打滑
        p.vx += (tvx - p.vx) * acc; p.vz += (tvz - p.vz) * acc;
        p.x += p.vx * dt; p.z += p.vz * dt;
        if (ml > 0.1 && p.swing <= 0.3) { p.fx += (mx / ml - p.fx) * Math.min(1, dt * 12); p.fz += (mz / ml - p.fz) * Math.min(1, dt * 12); var fl = Math.hypot(p.fx, p.fz) || 1; p.fx /= fl; p.fz /= fl; }
      }
      var r = Math.hypot(p.x, p.z); if (r > AR) { p.x *= AR / r; p.z *= AR / r; }
      if (TX) TX.playerPost(dt);
      // 蓄力
      if (p.hold) { p.holdT += dt; if (!p.charged && p.holdT >= WP.charge.time) { p.charged = true; F.ring(p.x, p.z, 1.6, 0xffffff, 0.3); sfx('charged'); } }
      if (WP.id === 'staff' && p.hold && Math.random() < 0.5) F.burst(p.x, 1.6, p.z, { n: 1, colors: [0x9fd8ff, 0xffd76a], shape: 'spark', speed: 1.5, up: 0.5, grav: 0, size: 0.35, life: 0.4 });
      // 拾取（平方距离判断 + swapPop 零数组搬移）
      var pr = st.pickup, pr2 = pr * pr, hpR2 = pr * 0.6 * pr * 0.6;
      for (var i = B.gems.length - 1; i >= 0; i--) {
        var g = B.gems[i]; g.t += dt;
        if (g.y > 0.35 || g.vy > 0) { g.vy -= 18 * dt; g.y = Math.max(0.35, g.y + g.vy * dt); }
        var dx = p.x - g.x, dz = p.z - g.z, d2 = dx * dx + dz * dz;
        if (!g.mag && d2 < pr2) g.mag = true;
        if (g.mag) {
          var d = Math.sqrt(d2);
          if (d < 0.6) { gainXp(g.xp); swapPop(B.gems, i); sfx('gem'); continue; }
          var s = Math.min(d, (8 + g.t * 14) * dt); g.x += dx / (d || 1) * s; g.z += dz / (d || 1) * s;
          if (d - s < 0.6) { gainXp(g.xp); swapPop(B.gems, i); sfx('gem'); }
        } else if (d2 < 0.36) { gainXp(g.xp); swapPop(B.gems, i); sfx('gem'); }
      }
      for (i = B.hearts.length - 1; i >= 0; i--) {
        var h = B.hearts[i]; h.t += dt;
        var hdx = p.x - h.x, hdz = p.z - h.z;
        if (hdx * hdx + hdz * hdz < hpR2) { heal(h.heal); swapPop(B.hearts, i); sfx('heal'); }
        else if (h.t > 25) swapPop(B.hearts, i);
      }
    }

    // ------------------------------------------------------------ 波次
    // 0.10.184 第二阶段：一局分成路线上的几关。每关由 exp.js 调 beginStage({type, tier, name, dur, wave, eliteN})：
    //   battle 林间战斗：到时间清场；elite 精英巢：到时间且精英全倒才清场；boss：布丁国王，打倒即胜利。
    //   清场时剩下的怪变成糖星、糖星和爱心全部收下（升级卡在地图前弹出），然后 ui.stageClear(stage)。
    function updateWaves(dt) {
      var S = B.stage; if (!S || S.done) return;
      S.t += dt;
      if (!S.announced) { S.announced = true; ui.wave({ name: S.name }); }
      var wv = S.wave;
      if (S.type === 'boss') { if (!B.boss && S.t > 1.2) startBoss(); }
      else if (S.type === 'elite') { while (S.elites < S.eliteN && S.t >= S.eliteAt[S.elites]) { spawnElite(wv); S.elites++; } }
      var over = S.type !== 'boss' && S.t >= S.dur;
      B.spawnT -= dt;
      if (B.spawnT <= 0 && !B.bossDown && !over) { B.spawnT = wv.every / HT.spawn * rr(0.8, 1.2); spawnPack(wv); }
      if (over && !(S.type === 'elite' && (S.elites < S.eliteN || B.enemies.some(function (e) { return e.elite && !e.dead; })))) clearStage();
    }
    function spawnElite(wv) {
      var kinds = Object.keys(wv.kinds), kind = kinds[(Math.random() * kinds.length) | 0], a = rr(0, TAU);
      var x = clamp(p.x + Math.sin(a) * 8, -AR + 2, AR - 2), z = clamp(p.z + Math.cos(a) * 8, -AR + 2, AR - 2);
      var e = spawn(kind, x, z, true); e.hp = e.max = Math.round(e.hp * 1.6);
      ui.num(x, 2.4, z, '精英来了！', 'big'); F.ring(x, z, 2.4, 0xffd76a, 0.5);
      return e;
    }
    function beginStage(cfg) {
      B.stage = Object.assign({ t: 0, done: false, announced: false, elites: 0, eliteN: 0, eliteAt: [] }, cfg);
      var S = B.stage;
      if (S.type === 'elite') { S.eliteN = (cfg.eliteN || 2) + HT.eliteN; for (var i = 0; i < S.eliteN; i++) S.eliteAt.push(1.5 + i * Math.min(11, S.dur / (S.eliteN + 1))); }
      B.spawnT = 0.8; B.later.length = 0; B.atks.slice().forEach(dropAtk); B.spores.length = 0; B.balls.length = 0; gridValid = false;
      B.over = false; B.witch = 0; B.stop = 0; B.clutch = 0;
      p.x = 0; p.z = 2; p.vx = p.vz = 0; p.y = 0; p.air = 0; p.dash = null; p.hold = false; p.holdT = 0; p.charged = false; p.dodgeT = 0; p.inv = 1.2;
      B.props.forEach(function (q) { B.respawnProp(q); });
      B.puddles.forEach(function (u) { u.life = 0; });
      if (TR) TR.reset();
      if (ENV) ENV.reset();
      if (TX) TX.stage(S);
      return S;
    }
    function clearStage() {
      var S = B.stage; S.done = true; B.stages++;
      B.later.length = 0;
      if (TX) TX.clear(S);
      B.atks.slice().forEach(dropAtk); B.spores.length = 0;
      B.enemies.forEach(function (e) {
        if (e.dead) return;
        F.burst(e.x, 0.7, e.z, { n: 6, colors: [0xffd76a, 0xff9fbf, 0x9fe3ff, 0xffffff], shapes: ['star', 'candy'], speed: 4, up: 4, size: 0.4, life: 0.6 });
        dropGem(e.x, e.z, ENEMY[e.kind].xp || 1);
      });
      B.enemies.length = 0; gridValid = false;
      B.gems.forEach(function (g) { gainXp(g.xp); }); B.gems.length = 0;
      B.hearts.forEach(function (h) { heal(h.heal); }); B.hearts.length = 0;
      B.bank.cookies += S.type === 'elite' ? 14 : 6;
      sfx('win');
      ui.stageClear(S);
    }

    // ------------------------------------------------------------ 自动巡游（休闲）：走 A、躲红圈、捡糖星
    // 0.10.198：全场找怪（不再只看 14 米内）；被围住先往外拉开；血少保持距离、有清泉 / 篝火就过去；没怪时捡糖星、绕场巡逻
    var autoWander = rr(0, TAU), autoCrowdT = 0;
    function autoInput() {
      var x = 0, z = 0, t = nearest(p.x, p.z, AR * 2.4), keep = WP.id === 'staff' ? 5.5 : WP.id === 'hammer' ? 1.8 : 1.5, i;
      var low = p.hp < p.max * 0.4, heal = null;
      if (low && TR && TR.list) TR.list.forEach(function (m) { if ((m.kind === 'oasis' && (m.pool == null || m.pool > 0)) || m.kind === 'brazier') { var dd = Math.hypot(m.x - p.x, m.z - p.z); if (!heal || dd < heal.d) heal = { m: m, d: dd }; } });
      if (low) keep += WP.id === 'staff' ? 1.5 : 2.2;
      // 身边怪太多：先往人少的方向拉开一点，再回头打
      var cx = 0, cz = 0, cn = 0;
      each(p.x, p.z, 3.2, function (e) { cx += e.x; cz += e.z; cn++; });
      autoCrowdT = cn >= (low ? 3 : 5) ? 0.6 : autoCrowdT - 1 / 60;
      if (heal && heal.d > heal.m.rad * 0.6) { x += (heal.m.x - p.x) / heal.d * 1.4; z += (heal.m.z - p.z) / heal.d * 1.4; }
      else if (autoCrowdT > 0 && cn) { var ax = p.x - cx / cn, az = p.z - cz / cn, al = Math.hypot(ax, az) || 1; x += ax / al * 1.2; z += az / al * 1.2; }
      var ew = ENV && !low && !nearest(p.x, p.z, 3.2) ? ENV.want(p.x, p.z) : null;   // 0.10.200 身边没怪时顺路去捡 / 碰场景道具
      if (ew) { var ewd = Math.hypot(ew.x - p.x, ew.z - p.z) || 1; x += (ew.x - p.x) / ewd * 1.3; z += (ew.z - p.z) / ewd * 1.3; }
      else if (t) {
        var dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || 1, want = d - (t.boss ? t.r + keep : keep);
        x += dx / d * clamp(want, -1, 1); z += dz / d * clamp(want, -1, 1);
        if (Math.abs(want) < 1) { x += -dz / d * 0.5; z += dx / d * 0.5; }    // 绕着走，不站桩
      } else {
        var gmin = 99, gx = 0, gz = 0;
        for (i = 0; i < B.gems.length; i++) { var g = B.gems[i], gd = Math.hypot(g.x - p.x, g.z - p.z); if (gd < gmin) { gmin = gd; gx = g.x; gz = g.z; } }
        if (gmin < 99) { x = gx - p.x; z = gz - p.z; }
        else { autoWander += 0.004; var wr = AR * 0.45; x = Math.sin(autoWander) * wr - p.x; z = Math.cos(autoWander) * wr - p.z; var wl = Math.hypot(x, z); if (wl < 1.5) autoWander += 0.6; x *= 0.35; z *= 0.35; }
      }
      // 正在卷人的流沙别往里走
      if (TR && TR.list) TR.list.forEach(function (m) { if (m.kind !== 'quicksand' || m.st === 'idle') return; var ox = p.x - m.x, oz = p.z - m.z, od = Math.hypot(ox, oz) || 1; if (od < m.rad + 1.2) { x += ox / od * 2; z += oz / od * 2; } });
      // 0.10.207 首领全屏震波：直接去石头背后
      var hide = TX && TX.safeSpot ? TX.safeSpot() : null;
      if (hide) { var hx = hide.x - p.x, hz = hide.z - p.z, hl = Math.hypot(hx, hz); x = hl > 0.35 ? hx / hl : 0; z = hl > 0.35 ? hz / hl : 0; }
      // 躲开红色预警和快到点的黄色预警
      for (i = 0; i < B.atks.length; i++) {
        var a = B.atks[i]; if (a.safe || !inAtk(a, p.x, p.z, 0.8)) continue;
        var cx = a.kind === 'line' ? a.x + Math.sin(a.ang) * a.len / 2 : a.x, cz = a.kind === 'line' ? a.z + Math.cos(a.ang) * a.len / 2 : a.z;
        var ox = p.x - cx, oz = p.z - cz, od = Math.hypot(ox, oz) || 1;
        if (a.kind === 'line') { ox = Math.cos(a.ang); oz = -Math.sin(a.ang); if ((p.x - cx) * ox + (p.z - cz) * oz < 0) { ox = -ox; oz = -oz; } od = 1; }
        x += ox / od * 3; z += oz / od * 3;
      }
      var r = Math.hypot(p.x, p.z); if (r > AR - 2) { x -= p.x / r * 2; z -= p.z / r * 2; }
      var l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
      return { x: x, z: z, target: t };
    }
    var autoChargeT = 3;
    function autoAttack(dt, t) {
      if (!t) return;
      var d = Math.hypot(t.x - p.x, t.z - p.z) - (t.boss ? t.r : 0), reach = WP.id === 'staff' ? WP.tap.range : WP.tap.range + 0.6;
      autoChargeT -= dt;
      if (autoChargeT <= 0 && d < reach + 2) {
        var n = 0; each(p.x, p.z, 4, function () { n++; });
        if (n >= 4 || (t.boss && t.broken <= 0)) { autoChargeT = 4.5; attackCharge(); return; }
      }
      if (d < reach) attackTap(false);
    }

    // ------------------------------------------------------------ 主更新（dt 是游戏时间；real 是真实秒）
    B.later = []; B.spikes = [];
    function update(dtReal, input) {
      if (B.over) { B.later.forEach(function () {}); return; }
      B.real += dtReal;
      if (B.stop > 0) { B.stop -= dtReal; return; }
      var dt = dtReal;
      if (B.witch > 0) B.witch -= dtReal;
      var edt = B.witch > 0 ? dt * 0.22 : dt;    // 魔女时间：敌人和预警变慢，奶蛙照常
      B.t += edt;
      // 输入：手动接管（自动巡游关掉，或刚推过摇杆）
      var manualMove = Math.hypot(input.x, input.z) > 0.12;
      if (manualMove) B.manualT = 1.2; else B.manualT -= dtReal;
      var mv = input, ai = null;
      // 0.10.198 自动走位是月卡特权（B.autoMove）；没有时巡游只替玩家瞄准出手，走位靠摇杆
      if (B.auto && B.autoMove !== false && B.manualT <= 0 && !p.hold) { ai = autoInput(); mv = ai; }
      updatePlayer(dt, mv);
      if (B.auto && ai) autoAttack(dt, ai.target);
      else if (B.auto && !p.hold) autoAttack(dt, nearest(p.x, p.z, 11));   // 按住蓄力时不替玩家出手
      updateWaves(edt);
      for (var i = B.enemies.length - 1; i >= 0; i--) { var e = B.enemies[i]; updateEnemy(e, edt); if (e.dead && e.deadT > 0.18) swapPop(B.enemies, i); }
      separate();
      rebuildGrid();
      resolveAtks();
      bossJump(edt); updateBoss(edt, dt);
      updateBalls(dt); updateCrescents(dt); updateNebulas(dt); updatePetals(dt); updateCloud(dt); updateProps(dt);
      if (TR) TR.update(edt);
      if (ENV) ENV.update(edt);
      if (TX) TX.update(edt, dt);
      propHitCheck();
      for (i = B.spores.length - 1; i >= 0; i--) { var s = B.spores[i]; s.t += edt; if (s.t >= s.dur) B.spores.splice(i, 1); }
      for (i = B.spikes.length - 1; i >= 0; i--) { B.spikes[i].t += dt; }
      for (i = B.later.length - 1; i >= 0; i--) { if (B.t >= B.later[i].at) { var L = B.later.splice(i, 1)[0]; try { L.fn(); } catch (x) { console.warn('[exp] later', x); } } }
      updateSchools(dt);
      // 星运槽满了自动摇奖（交给界面播）
      if (B.gauge >= 100) { B.gauge = 0; B.spinQueue++; }
      // 跟着时间缓慢回血一点点（照顾休闲）
      p.regen += dt; if (p.regen > 4 && !HT.noRegen) { p.regen = 0; if (p.hp < p.max && p.hp > 0) p.hp = Math.min(p.max, p.hp + 1); }
    }

    // ------------------------------------------------------------ 星运爆发：exp.js 播完徽章结算后调用
    function luckBurst(power, golden) {
      B.maxPower = Math.max(B.maxPower, power);
      var R = 11, dmg = power * 0.9 * (golden ? 1.2 : 1);
      ui.burstFx(p.x, p.z, R, golden);
      B.bank.cookies += Math.min(30, power / 40);
      // 一圈扩散：离得近的先挨（排进 later）
      var list = B.enemies.filter(function (e) { return !e.dead && Math.hypot(e.x - p.x, e.z - p.z) < R; });
      list.forEach(function (e) {
        var d = Math.hypot(e.x - p.x, e.z - p.z);
        B.later.push({ at: B.t + d * 0.03, fn: function () { if (e.dead) return; e.sqv += 14; damage(e, dmg, { crit: false, elem: 'gold' }); F.burst(e.x, 0.9, e.z, { n: 5, colors: [0xffd76a, 0xff9fbf, 0x9fe3ff, 0xffffff], shapes: ['star', 'candy'], speed: 4, up: 4, size: 0.45 }); } });
      });
      var b = B.boss;
      if (b && !b.dead && Math.hypot(b.x - p.x, b.z - p.z) < R + b.r) { damage(b, power * 0.55, { crit: false, elem: 'gold', stag: 0.6 }); }
      B.stop = Math.max(B.stop, golden ? 0.16 : 0.09); B.shake = Math.max(B.shake, golden ? 0.7 : 0.45);
      if (HK.onBurst) HK.onBurst(power, golden);
    }

    // ------------------------------------------------------------ 升级卡：三选一（都是看得见的变化）
    // 0.10.184：卡牌分稀有度 tier（0 普通 1 稀有 2 史诗 3 传说 4 觉醒），界面按 tier 换样式；opt.rare 只出稀有以上（宝箱 / 精英奖励），opt.n 张数（热度可减为 2）
    function tierOf(o) {
      var S = C.schools;
      if (o.kind === 'school') { if (o.lv >= 5) return B.relics[S[o.id].relic] ? 4 : 3; return o.lv >= 4 ? 2 : o.lv >= 2 ? 1 : 0; }
      if (o.kind === 'relic') return (B.skills[o.school] | 0) >= 5 ? 4 : 3;
      if (o.kind === 'mod') return 2;
      if (o.kind === 'super') return 4;
      if (o.kind === 'simplify') return 1;
      if (o.kind === 'badge') return 1;
      return 0;
    }
    function cardOptions(opt) {
      opt = opt || {};
      var opts = [], S = C.schools, owned = Object.keys(B.skills);
      owned.forEach(function (k) {
        if (B.skills[k] < 5) opts.push({ kind: 'school', id: k, w: 10, lv: B.skills[k] + 1 });
        else if (!B.relics[S[k].relic]) opts.push({ kind: 'relic', id: S[k].relic, school: k, w: 26 });
      });
      owned.forEach(function (k) { if (B.skills[k] >= 3 && B.skills[k] < 5 && !B.relics[S[k].relic]) opts.push({ kind: 'relic', id: S[k].relic, school: k, w: 3 }); });
      if (owned.length < C.maxSchools) Object.keys(S).forEach(function (k) { if (!B.skills[k]) opts.push({ kind: 'school', id: k, w: owned.length < 2 ? 12 : 6, lv: 1 }); });
      (C.mods[WP.id] || []).forEach(function (m) { if (!B.mods[m.id] && Object.keys(B.mods).length < (C.maxMods || 4)) opts.push({ kind: 'mod', id: m.id, w: 4, mod: m }); });
      if (TX) TX.cards(opts);   // 0.10.205 超武
      opts.push({ kind: 'badge', id: 'badge', w: 3 }); opts.push({ kind: 'simplify', id: 'simplify', w: 2 }); opts.push({ kind: 'heal', id: 'heal', w: p.hp < p.max * 0.6 ? 5 : 1 });
      opts.forEach(function (o) { o.tier = tierOf(o); });
      if (opt.rare) { opts = opts.filter(function (o) { return o.kind !== 'heal' && (o.tier >= 1 || o.kind === 'school'); }); opts.forEach(function (o) { if (o.tier >= 2) o.w *= 2; }); }
      var want = opt.n || HT.cards || 3;
      var out = [];
      while (out.length < want && opts.length) {
        var sum = 0; opts.forEach(function (o) { sum += o.w; });
        var r = Math.random() * sum, i;
        for (i = 0; i < opts.length; i++) { r -= opts[i].w; if (r <= 0) break; }
        i = Math.min(i, opts.length - 1);
        var o = opts.splice(i, 1)[0];
        if (o.kind === 'relic') opts = opts.filter(function (x) { return !(x.kind === 'relic' && x.id === o.id); });
        out.push(o);
      }
      return out;
    }
    function takeCard(o) {
      B.cards++;
      if (o.kind === 'school') { B.skills[o.id] = (B.skills[o.id] | 0) + 1; if (B.skills[o.id] === 1) B.schoolT[o.id] = 0.3; }
      else if (o.kind === 'relic') B.relics[o.id] = true;
      else if (o.kind === 'mod') B.mods[o.id] = true;
      else if (o.kind === 'heal') heal(Math.round(p.max * 0.35));
      else if (o.kind === 'super') { if (TX) TX.takeSuper(); }
      // 觉醒检查：满级 + 信物
      var res = null;
      Object.keys(C.schools).forEach(function (k) {
        if (B.skills[k] >= 5 && B.relics[C.schools[k].relic] && !B.awake[k]) { B.awake[k] = true; res = k; }
      });
      if (res) {
        awakeKeys = Object.keys(B.awake);
        B.stop = 0.2; B.zoom = 1; B.shake = 0.5; F.ring(p.x, p.z, 8, 0xffffff, 0.6); F.burst(p.x, 1.5, p.z, { n: 50, colors: [0xffd76a, 0xffffff, C.schools[res].color === '#bcaed1' ? 0xc3a6ff : 0xffb3cf], shapes: ['star', 'spark'], speed: 10, up: 6, size: 0.6, life: 1 }); sfx('awaken');
      }
      return res;
    }

    // ------------------------------------------------------------ 画面同步（每帧画之前：零数组分配 + 脏检查局部上传）
    var KC = {}, PREV_KC = {};
    var GEM_COLS = [0x9fe3ff, 0xffb3cf, 0xc3a6ff];
    var HEAD = W.HEAD || { gummy: 1.12, ghost: 1.38, shroom: 1.18, acorn: 1.42 };
    var prevSpN = 0, prevIceN = 0, prevBn = 0, prevGn = 0, prevHn = 0, prevShN = 0, prevPetN = 0;
    var setRange = F.setRange || function (attr) { attr.needsUpdate = true; };
    function sync(realDt) {
      var K = W.KIND, inst = F.inst, real = B.real, bt = B.t;
      for (var k in K) { KC[k] = 0; }
      var shN = 0, crownN = 0, iceN = 0;
      var es = B.enemies, pul = 0.5 + 0.5 * Math.sin(real * 26);
      for (var i = 0; i < es.length; i++) {
        var e = es[i], kd = K[e.kind]; if (!kd) continue;
        var n = KC[e.kind]++; if (n >= kd.cap) continue;
        var sc = e.sc, y = 0;
        if (e.st === 'spawn') { var t = Math.min(1, e.t / 0.45); sc *= 0.2 + 0.8 * t; y = -0.6 * (1 - t); }
        if (e.dead) sc *= Math.max(0.01, 1 - e.deadT / 0.18);
        if (e.K.float) y += 0.35 + Math.sin(real * 3 + e.seed) * 0.15;
        if (e.lift) y += e.lift;
        var sq = clamp(e.sq, -0.45, 0.45), sx = sc * (1 - sq * 0.35), sy = sc * (1 + sq * 0.5);
        F.put(kd.mesh, n, e.x, y, e.z, e.face, sx, 0, sy, sx);
        kd.flash.array[n] = e.flash > 0 ? Math.min(1, e.flash) * 0.85 : 0;
        // 预警颜色：黄光 / 红光一闪一闪；冻住偏蓝
        var tr = 1, tg = 1, tb = 1;
        if (e.frozen > 0) { tr = 0.72; tg = 0.9; tb = 1.25; }
        else if (e.st === 'windup' && e.atk) { if (e.atk.red) { tr = 1.35; tg = 0.7 + 0.2 * pul; tb = 0.7 + 0.2 * pul; } else { tr = 1.3; tg = 1.18; tb = 0.55 + 0.3 * pul; } }
        else if (e.st === 'stun') { tr = 1.1; tg = 1.1; tb = 1.25; }
        else if (e.slow > 0) { tr = 0.88; tg = 0.97; tb = 1.12; }
        kd.mesh.instanceColor.setXYZ(n, tr, tg, tb);
        if (e.elite && crownN < K.crown.cap) { F.put(K.crown.mesh, crownN, e.x, y + HEAD[e.kind] * sy, e.z, e.face + real, e.sc * 0.9); K.crown.flash.array[crownN] = 0; K.crown.mesh.instanceColor.setXYZ(crownN, 1, 1, 1); crownN++; }
        if (e.frozen > 0 && iceN < 90) { F.put(inst.ice, iceN++, e.x, 0.6 * e.sc, e.z, e.seed, e.r * 1.6, 0, e.r * 1.7, e.r * 1.6); }
        if (shN < 150) F.put(inst.shadows, shN++, e.x, 0.03, e.z, 0, e.r * 1.5);
      }
      for (k in K) {
        var kk = K[k], c = k === 'crown' ? crownN : Math.min(KC[k] || 0, kk.cap), pc = PREV_KC[k] | 0;
        kk.mesh.count = kk.ink.count = c;
        if (c > 0 || pc > 0) {
          if (c > 0) { setRange(kk.mesh.instanceMatrix, c * 16); setRange(kk.flash, c); setRange(kk.mesh.instanceColor, c * 3); }
          PREV_KC[k] = c;
        }
      }
      // 花瓣 / 小花 / 百花龙卷（每渲染帧只写一次，不受 2 倍速重复写入）
      var petN = 0, petL = lv('petal'), cnt = petalCount(), rad = petal.rad;
      for (i = 0; i < cnt && petN < 140; i++) {
        var pa = petal.a + i / cnt * TAU;
        F.put(inst.petals, petN++, p.x + Math.sin(pa) * rad, 1.0 + Math.sin(bt * 6 + i) * 0.15, p.z + Math.cos(pa) * rad, pa + Math.PI / 2, petL >= 5 ? 1.3 : 1, 0.5);
      }
      for (i = 0; i < B.flowers.length && petN <= 135; i++) {
        var flw = B.flowers[i], fs = Math.min(1, (7 - flw.life) * 4) * Math.min(1, flw.life);
        for (var q = 0; q < 5; q++) { var qa = q / 5 * TAU; F.put(inst.petals, petN++, flw.x + Math.sin(qa) * 0.32 * fs, 0.12, flw.z + Math.cos(qa) * 0.32 * fs, qa, 0.7 * fs); }
      }
      for (i = 0; i < petal.tor.length && petN < 140; i++) {
        var tor = petal.tor[i];
        for (var q2 = 0; q2 < 14 && petN < 140; q2++) { var hh = q2 / 14, ra = 0.3 + hh * 1.5, qa2 = tor.a + q2 * 2.4; F.put(inst.petals, petN++, tor.x + Math.sin(qa2) * ra, 0.2 + hh * 3.2, tor.z + Math.cos(qa2) * ra, qa2, 0.9, 0.7); }
      }
      inst.petals.count = petN;
      if (petN > 0 || prevPetN > 0) { if (petN > 0) setRange(inst.petals.instanceMatrix, petN * 16); prevPetN = petN; }
      // 冰柱（加 48 上限防越界）
      var spN = 0;
      for (i = 0; i < B.spikes.length && spN < 48; i++) { var s = B.spikes[i], g2 = Math.min(1, s.t / 0.15); F.put(inst.spikes, spN++, s.x, -0.4 + 0.4 * g2, s.z, s.a, s.s, 0, s.s * g2, s.s); }
      inst.spikes.count = spN;
      if (spN > 0 || prevSpN > 0) { if (spN > 0) setRange(inst.spikes.instanceMatrix, spN * 16); prevSpN = spN; }
      inst.ice.count = iceN;
      if (iceN > 0 || prevIceN > 0) { if (iceN > 0) setRange(inst.ice.instanceMatrix, iceN * 16); prevIceN = iceN; }
      // 星弹 + 孢子
      var bn = 0;
      for (i = 0; i < B.balls.length && bn < 90; i++) { var b = B.balls[i]; F.put(inst.balls, bn, b.x, b.y, b.z, B.t * 7 + i * 1.3, 0.62 * b.size, 0.62); F.tint(inst.balls, bn, b.color); bn++; }
      for (i = 0; i < B.spores.length && bn < 90; i++) { var sp = B.spores[i], kq = sp.t / sp.dur; F.put(inst.balls, bn, sp.x0 + (sp.x1 - sp.x0) * kq, 0.6 + Math.sin(kq * Math.PI) * 3, sp.z0 + (sp.z1 - sp.z0) * kq, 0, 0.75); F.tint(inst.balls, bn, 0xff7a6b); bn++; }
      inst.balls.count = bn;
      if (bn > 0 || prevBn > 0) { if (bn > 0) { setRange(inst.balls.instanceMatrix, bn * 16); setRange(inst.balls.instanceColor, bn * 3); } prevBn = bn; }
      // 糖星
      var gn = 0;
      for (i = 0; i < B.gems.length && gn < 420; i++) { var g = B.gems[i]; F.put(inst.gems, gn, g.x, g.y + Math.sin(real * 4 + i) * 0.08, g.z, real * 2 + i, g.big ? 1.35 : 1); F.tint(inst.gems, gn, g.big ? 0xffc93a : GEM_COLS[i % 3]); gn++; }
      inst.gems.count = gn;
      if (gn > 0 || prevGn > 0) { if (gn > 0) { setRange(inst.gems.instanceMatrix, gn * 16); setRange(inst.gems.instanceColor, gn * 3); } prevGn = gn; }
      var hn = 0;
      for (i = 0; i < B.hearts.length && hn < 24; i++) { var h = B.hearts[i]; F.put(inst.hearts, hn++, h.x, 0.7 + Math.sin(real * 3 + i) * 0.15, h.z, real * 1.5, 0.9); }
      inst.hearts.count = hn;
      if (hn > 0 || prevHn > 0) { if (hn > 0) setRange(inst.hearts.instanceMatrix, hn * 16); prevHn = hn; }
      // 奶蛙、Boss、交互物的影子
      if (shN < 160) F.put(inst.shadows, shN++, p.x, 0.03, p.z, 0, 0.75 * (1 - Math.min(0.5, (p.y || 0) * 0.12)));
      if (B.boss && !B.boss.dead && shN < 160) F.put(inst.shadows, shN++, B.boss.x, 0.03, B.boss.z, 0, B.boss.r * 1.5 * 1.2);
      for (i = 0; i < B.props.length && shN < 160; i++) { var qp = B.props[i]; if (qp.st !== 'gone') F.put(inst.shadows, shN++, qp.x, 0.03, qp.z, 0, qp.r * 1.3); }
      inst.shadows.count = shN;
      if (shN > 0 || prevShN > 0) { if (shN > 0) setRange(inst.shadows.instanceMatrix, shN * 16); prevShN = shN; }
      if (cloud.g) cloud.g.visible = cloud.on;
      if (TX) TX.sync();
    }
    B.bossFlash = function (g, v, b) { (g.userData.flashMats || []).forEach(function (m) { m.emissive.setRGB(v, v, v * 0.9); }); };

    function finish(won) {
      if (B.over) return;
      B.over = true; B.won = won;
      B.atks.slice().forEach(dropAtk);
      ui.finish(won);
    }
    function dispose() {
      B.atks.slice().forEach(dropAtk);
      B.crs.forEach(function (c) { F.crescentFree(c.m); }); B.nebs.forEach(function (n) { F.nebulaFree(n.m); if (n.vx) F.vortexFree(n.vx); });
      B.props.forEach(function (q) { ctx.scene.remove(q.g); q.g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); });
      B.puddles.forEach(function (u) { ctx.scene.remove(u.m); });
      if (B.boss) { ctx.scene.remove(B.boss.g); B.boss.g.traverse(function (o) { if (o.material && o.material.dispose) o.material.dispose(); }); }
      if (cloud.g) { ctx.scene.remove(cloud.g); cloud.g.geometry.dispose(); }
      if (TR) TR.dispose();
      if (ENV) ENV.dispose();
      if (TX) TX.dispose();
    }

    placeProps();
    // 0.10.193 地形机关（每章不同，exp-terrain.js）
    var TR = window.NaiwaExpTerrain ? window.NaiwaExpTerrain.create({ B: B, p: p, C: C, W: W, F: F, ctx: ctx, AR: AR, st: st, damage: damage, hurt: hurt, each: each, jump: jump, heal: heal, dropGem: dropGem, dropHeart: dropHeart, dropAtk: dropAtk, struck: struck, sfx: sfx, ui: ui }) : null;
    B.terrain = TR; B.jump = jump;
    // 0.10.200 场景小道具与环境减益（每章不同，exp-env.js）；公会特别战不加
    var ENV = window.NaiwaExpEnv && !ctx.noEnv ? window.NaiwaExpEnv.create({ B: B, p: p, C: C, W: W, F: F, ctx: ctx, AR: AR, st: st, damage: damage, each: each, jump: jump, heal: heal, dropHeart: dropHeart, dropAtk: dropAtk, struck: struck, cluster: cluster, sfx: sfx, ui: ui }) : null;
    B.env = ENV;
    // 0.10.205 战术层：战术怪、首领机制、元素连锁、超武、套装、六章场地规则（exp-tactics.js / exp-arena.js）
    var TX = window.NaiwaExpTactics ? window.NaiwaExpTactics.create({ B: B, p: p, C: C, T: T, W: W, F: F, ctx: ctx, AR: AR, st: st, ui: ui, sfx: sfx, damage: damage, hurt: hurt, each: each, nearest: nearest,
      heal: heal, chill: chill, spawn: spawn, windup: windup, dropAtk: dropAtk, dropGem: dropGem, dropHeart: dropHeart, jump: jump, cluster: cluster }) : null;
    B.tx = TX;
    B.update = update; B.sync = sync; B.attackTap = attackTap; B.attackCharge = attackCharge; B.dodge = dodge; B.luckBurst = luckBurst;
    B.cardOptions = cardOptions; B.takeCard = takeCard; B.petHit = petHit; B.finish = finish; B.dispose = dispose; B.nearest = nearest;
    B.beginStage = beginStage; B.clearStage = clearStage; B.tierOf = tierOf;
    B.startBoss = startBoss; B.spawn = spawn; B.damage = damage; B.astral = astral; B.keeper = keeper; B.VAR = VAR;
    // 0.10.186：给神装机制 / 萌宠小队 / 好友幻影用
    B.each = each; B.heal = heal; B.cluster = cluster; B.F = F; B.st = st; B.breakElite = breakElite; B.hurt = hurt;
    return B;
  }

  window.NaiwaExpBattle = { version: '0.1.0', create: create };
})();
