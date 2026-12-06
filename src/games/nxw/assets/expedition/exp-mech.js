/* 奶蛙探险 · 机制词条与羁绊 NaiwaExpMech 0.1（0.10.186）
 *
 * 把“会改变玩法”的效果挂到战斗钩子上（exp-battle.js 的 ctx.hooks）：
 *   神装机制词条（exp-gear.js forge.sum().mechs）：弹刀流星、回响重击、暴击连锁、星屑磁场、萌宠狂热、糖果炸弹、奶油反击、星影闪、
 *     对子变三连、暴击绽放、发条超频（开局祝福在 exp.js 出发时处理）；
 *   助战羁绊（两只助战宠物的流派）：元素状态、幸运倍率、护盾反击；两只同流派 = 共鸣 ×1.6；
 *   公会加成：战鼓增伤、今日要塞的武器 / 流派加成、大锅饭的暴击加成。
 * 伤害都带 src（gear / bond），结算页按来源画伤害构成。
 */
(function () {
  'use strict';
  if (window.NaiwaExpMech) return;
  var TAU = Math.PI * 2;

  // o = { mechs:{id:k}, bonds:{elem:n, luck:n, shield:n, elemKind}, buffs:{drum, weapon:{id,mul}, school:{id,mul}, crit}, weaponId, ui, sfx }
  function install(HK, B, o) {
    var F = B.F, st = B.st, p = B.p, M = o.mechs || {}, BD = o.bonds || {}, BF = o.buffs || {}, ui = o.ui || {}, sfx = o.sfx || function () {};
    var res = function (n) { return n >= 2 ? 1.6 : n >= 1 ? 1 : 0; };
    var elemK = res(BD.elem || 0), luckK = res(BD.luck || 0), shieldK = res(BD.shield || 0);
    var S = { shield: 0, shieldT: 4, echoT: 0, chainT: 0, bloomT: 0, clockT: 0, clockOn: false, spd0: st.spd, bombs: 0 };
    var burns = [], BURN_COLS = [0xffa94d, 0xff7a3d];
    function addBurn(e, tickDmg) {
      for (var i = 0; i < burns.length; i++) {
        var b = burns[i];
        if (b.e === e) { b.dmg = Math.max(b.dmg, tickDmg); b.left = 3; return; }
      }
      if (burns.length < 64) burns.push({ e: e, dmg: tickDmg, left: 3, next: 0.5 });
    }
    if (luckK) B.gaugeMul *= 1 + 0.2 * luckK;
    if (BF.crit) st.crit = Math.min(0.85, st.crit + BF.crit);
    var drum = 1 + (BF.drum || 0) * 0.04;
    function A(n) { return n * st.atk; }

    HK.dmgMul = function (e, d) {
      var m = drum, s = d.src || (d.elem === 'gold' ? 'luck' : d.elem) || (d.charge ? 'charge' : 'weapon');
      if (BF.weapon && BF.weapon.id === o.weaponId && (s === 'weapon' || s === 'charge')) m *= BF.weapon.mul;
      if (BF.school && d.elem === BF.school.id) m *= BF.school.mul;
      if (s === 'pet' && M.fever) m *= 1 + 0.3 * M.fever;
      return m;
    };
    HK.onHit = function (e, v, d, crit) {
      if (d.mech) return;                              // 机制自己打出的伤害不再连锁
      if (M.echo && d.charge && B.real - S.echoT > 0.25) {
        S.echoT = B.real;
        var ex = e.x, ez = e.z, k = M.echo;
        B.later.push({ at: B.t + 0.35, fn: function () {
          F.ring(ex, ez, 2.4, 0xffe7b8, 0.35, 0.7);
          B.each(ex, ez, 2.2, function (x) { B.damage(x, v * 0.6 * k, { src: 'gear', crit: false, mech: true }); });
        } });
      }
      if (crit && M.chain && B.real - S.chainT > 0.12) {
        S.chainT = B.real;
        var hit = [e], cur = e;
        for (var j = 0; j < 2; j++) {
          var n = B.nearest(cur.x, cur.z, 5, hit); if (!n) break;
          hit.push(n);
          F.burst((cur.x + n.x) / 2, 1, (cur.z + n.z) / 2, { n: 6, colors: [0xfff27a, 0xffffff], shape: 'spark', speed: 3, up: 1, size: 0.4, life: 0.3 });
          B.damage(n, v * 0.45 * M.chain, { src: 'gear', crit: false, mech: true, elem: 'spark' });
          cur = n;
        }
      }
      if (crit && M.bloom && B.real - S.bloomT > 0.15) {
        S.bloomT = B.real;
        F.burst(e.x, 0.9, e.z, { n: 10, colors: [0xffb3cf, 0xffffff, 0xffd76a], shape: 'heart', speed: 4, up: 2, size: 0.4, life: 0.5 });
        B.each(e.x, e.z, 1.8, function (x) { if (x !== e) B.damage(x, v * 0.3 * M.bloom, { src: 'gear', crit: false, mech: true, noNum: true }); });
      }
      // 元素羁绊：冰霜（减速）/ 焦糖（灼烧三跳）
      if (elemK && !d.bond && Math.random() < 0.18 * elemK) {
        if (BD.elemKind === 'frost') { e.slow = Math.max(e.slow || 0, 0.35); e.slowT = Math.max(e.slowT || 0, 1.6); F.burst(e.x, 1, e.z, { n: 5, color: 0x9fe3ff, shape: 'spark', speed: 2, up: 1, size: 0.4, life: 0.4 }); }
        else {
          addBurn(e, Math.max(2, v * 0.14 * elemK));
        }
      }
    };
    HK.onHurt = function (amt, sx, sz) {
      if (S.shield > 0) {   // 护盾羁绊：挡下这一下并反击
        S.shield = 0; S.shieldT = 12;
        F.ring(p.x, p.z, 3.2, 0x9fe3ff, 0.45, 0.9); F.burst(p.x, 1.2, p.z, { n: 16, colors: [0x9fe3ff, 0xffffff], shape: 'spark', speed: 6, up: 2, size: 0.5, life: 0.5 });
        B.each(p.x, p.z, 3.2, function (x, dd) { dd = dd || 1; B.damage(x, A(60) * shieldK, { src: 'bond', crit: false, mech: true, knock: 7, dir: [(x.x - p.x) / dd, (x.z - p.z) / dd] }); });
        if (ui.num) ui.num(p.x, 2.6, p.z, '护盾反击！', 'big'); sfx('parry');
        return 0;
      }
      if (M.thorns) {
        F.ring(p.x, p.z, 2.8, 0xfff1d6, 0.4, 0.8);
        B.each(p.x, p.z, 2.8, function (x, dd) { dd = dd || 1; B.damage(x, A(45) * M.thorns, { src: 'gear', crit: false, mech: true, knock: 6, dir: [(x.x - p.x) / dd, (x.z - p.z) / dd] }); });
      }
      return amt;
    };
    HK.onDodge = function (x, z) {
      if (!M.candyBomb || S.bombs > 3) return;
      S.bombs++;
      F.burst(x, 0.4, z, { n: 6, colors: [0xff9fbf, 0xffd76a], shape: 'candy', speed: 1, up: 1.5, size: 0.5, life: 0.6 });
      F.ring(x, z, 2.6, 0xff9fbf, 0.7, 0.35);
      B.later.push({ at: B.t + 0.7, fn: function () {
        S.bombs--;
        F.ring(x, z, 2.8, 0xffd76a, 0.4, 0.9); F.burst(x, 0.6, z, { n: 18, colors: [0xff9fbf, 0xffd76a, 0x9fe3ff, 0xffffff], shapes: ['candy', 'star'], speed: 7, up: 5, size: 0.5, life: 0.7 });
        B.each(x, z, 2.6, function (e, dd) { dd = dd || 1; B.damage(e, A(55) * M.candyBomb, { src: 'gear', crit: false, mech: true, knock: 5, dir: [(e.x - x) / dd, (e.z - z) / dd] }); });
        B.shake = Math.max(B.shake, 0.25); sfx('boom');
      } });
    };
    HK.onPerfect = function (kind) {
      if (kind === 'dodge' && M.phase) { B.nextCrit = true; if (ui.num) ui.num(p.x, 2.8, p.z, '下一击必暴', 'gold'); }
      if (kind === 'parry' && M.meteor) {
        var t = B.cluster(p.x, p.z, 10) || B.nearest(p.x, p.z, 10); if (!t) return;
        var tx = t.x, tz = t.z, k = M.meteor;
        F.ring(tx, tz, 3.2, 0xffd76a, 0.45, 0.5);
        F.burst(tx, 9, tz, { n: 12, colors: [0xffd76a, 0xffffff], shape: 'star', speed: 1, up: -14, grav: 0, size: 0.8, life: 0.45 });
        B.later.push({ at: B.t + 0.45, fn: function () {
          F.ring(tx, tz, 3.6, 0xffffff, 0.5, 0.9); F.burst(tx, 0.8, tz, { n: 30, colors: [0xffd76a, 0xfff2a8, 0xffffff, 0xc3a6ff], shapes: ['star', 'spark'], speed: 10, up: 7, size: 0.6, life: 0.9 });
          B.each(tx, tz, 3.2, function (e) { B.damage(e, A(160) * k, { src: 'gear', crit: false, mech: true, stag: 2 }); });
          B.shake = Math.max(B.shake, 0.5); sfx('boom');
          if (ui.num) ui.num(tx, 3, tz, '弹刀流星！', 'big');
        } });
      }
    };
    HK.onBurst = function () {
      if (!M.overclock) return;
      if (!S.clockOn) { S.clockOn = true; S.spd0 = st.spd; st.spd = S.spd0 * (1 + 0.4 * M.overclock); }
      S.clockT = 4;
      if (ui.num) ui.num(p.x, 2.8, p.z, '发条超频！', 'gold');
    };
    var api = {
      update: function (dt) {
        if (S.clockOn) { S.clockT -= dt; if (S.clockT <= 0) { S.clockOn = false; st.spd = S.spd0; } }
        if (shieldK && S.shield <= 0) { S.shieldT -= dt; if (S.shieldT <= 0) { S.shield = 1; F.ring(p.x, p.z, 1.6, 0x9fe3ff, 0.6, 0.6); if (ui.num) ui.num(p.x, 2.6, p.z, '护盾', 'frost'); } }
        for (var i = burns.length - 1; i >= 0; i--) {
          var b = burns[i];
          if (!b.e || b.e.dead || b.left <= 0) { var last = burns.length - 1; if (i !== last) burns[i] = burns[last]; burns.pop(); continue; }
          b.next -= dt;
          if (b.next <= 0) {
            b.next += 0.5; b.left--;
            B.damage(b.e, b.dmg, { src: 'bond', crit: false, bond: true, mech: true, elem: 'burn' });
            F.burst(b.e.x, 1, b.e.z, { n: 3, colors: BURN_COLS, shape: 'dot', speed: 1, up: 2, size: 0.4, life: 0.4 });
            if (b.left <= 0) { var last2 = burns.length - 1; if (i !== last2) burns[i] = burns[last2]; burns.pop(); }
          }
        }
      },
      spinOpts: function () { return { pairTriple: !!M.pairTriple, luckAdd: luckK ? 0.06 * luckK : 0 }; },
      state: function () { return { mechs: M, bonds: BD, shield: S.shield, clock: S.clockOn, drum: BF.drum || 0 }; }
    };
    return api;
  }

  // 两只助战宠物 → 羁绊统计
  function bondsOf(assist, cfg) {
    var out = { elem: 0, luck: 0, shield: 0, elemKind: 'frost', list: [] };
    var B = (cfg && cfg.bonds) || {};
    (assist || []).forEach(function (a) {
      var id = a && (a.id || a);
      Object.keys(B).forEach(function (k) { if (B[k].species.indexOf(id) >= 0) { out[k]++; out.list.push(k); if (k === 'elem') out.elemKind = id === 'tea' || id === 'poop' ? 'burn' : 'frost'; } });
    });
    return out;
  }

  window.NaiwaExpMech = { version: '0.1.0', install: install, bondsOf: bondsOf, TAU: TAU };
})();
