/* 奶蛙探险 · 萌宠小队与好友幻影 NaiwaExpSquad 0.1（0.10.186）
 *
 *   主战宠物真身：用小窝那只宠物的 3D 模型（NaiwaPets.petModel，GLB 只加载一次、几何体共用），跟在奶蛙身后蹦跳，
 *     冷却好了自己扑向附近的怪（宠物等级 = 小窝亲密度等级，轻度加成）。
 *   连携处决：精英 / 首领被打崩（蓄力重击 / 完美弹刀）后，界面上的宠物按钮亮起；点一下（自动巡游会自己点），
 *     宠物放大飞扑处决，洒出星砂和奶糖（每局有上限，结算时入账一次）。
 *   好友幻影：每局一次，召唤一位好友 / 会友的奶蛙幻影（共用奶蛙网格、按好友的典藏配色染成星光色），
 *     带着 TA 的气泡皮肤说一句登场台词，陪打 20 秒后飞走。
 * 只通过 B（战斗）和 F（特效池）动手；界面通过 ui 回调。
 */
(function () {
  'use strict';
  if (window.NaiwaExpSquad) return;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var AURA = { prince: 0x6f7dff, opera: 0xff6f8e, opal: 0xbfe6ff, keeper: 0x8fd36f, none: 0xffd76a };

  // o = { T, scene, F, B, st, team:{main, assist}, cfg(C.squad), ui:{banner,num,comboUi,reward,bubble}, sfx, voice, reduced, makeClone }
  function create(o) {
    var T = o.T, F = o.F, B = o.B, st = o.st, SQ = o.cfg || {}, ui = o.ui || {}, sfx = o.sfx || function () {};
    var main = o.team && o.team.main, lv = main ? main.level | 0 : 0, mechs = (st.forge && st.forge.mechs) || {};
    var S = { pet: null, x: 0, z: 0, y: 0, vx: 0, vz: 0, face: 0, t: 0, cd: 2, st: 'follow', k: 0, from: null, to: null, target: null, scale: 1, base: 1,
      combo: null, comboAuto: 0, ph: null, name: '小星灵' };

    // ---------------------------------------------------------------- 主战宠物模型
    function build() {
      var g = null, id = main && main.id;
      try { if (id && window.NaiwaPets && NaiwaPets.petModel) { var pm = NaiwaPets.petModel(id, { color: main.skin }); g = pm && (pm.isObject3D ? pm : pm.root) || null; S.name = (NaiwaPets.species(id) || {}).name || S.name; } } catch (e) { g = null; }
      if (!g) {   // 没有宠物：一颗会飞的小星星
        var sh = new T.Shape(); for (var i = 0; i < 10; i++) { var r = i % 2 ? 0.45 : 1, a = i / 10 * Math.PI * 2 + Math.PI / 2; if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
        g = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 2 }), new T.MeshToonMaterial({ color: 0xffd24a, emissive: 0x6a4a00 }));
        g.userData.own = true;
      }
      var holder = new T.Group(); holder.add(g); o.scene.add(holder);
      g.updateMatrixWorld(true);
      var box = new T.Box3().setFromObject(g), h = Math.max(0.2, box.max.y - box.min.y);
      S.base = 1.25 / h; holder.scale.setScalar(S.base);
      S.pet = { g: holder, own: g.userData.own ? g : null };
      S.x = B.p.x - 1.4; S.z = B.p.z + 0.8;
    }
    build();

    // ---------------------------------------------------------------- 每帧
    function assistCd() { var A = SQ.assist || {}; return Math.max(2, (A.cd || 5.5) - (A.cdPerLv || 0.25) * lv) * (mechs.fever ? 1 - 0.35 * Math.min(1, mechs.fever) : 1); }
    function update(dt, fighting) {
      if (!S.pet || !dt) { phantomUpdate(dt || 0); return; }
      S.t += dt;
      var p = B.p, g = S.pet.g;
      if (S.st === 'follow') {
        // 跟在奶蛙身后偏左，弹簧追上
        var fx = p.fx || 0, fz = p.fz || 1, tx = p.x - fz * 1.3 - fx * 1.1, tz = p.z + fx * 1.3 - fz * 1.1;
        var dx = tx - S.x, dz = tz - S.z, d = Math.hypot(dx, dz);
        S.vx += (dx * 18 - S.vx * 6.5) * dt; S.vz += (dz * 18 - S.vz * 6.5) * dt;
        S.x += S.vx * dt; S.z += S.vz * dt;
        var sp = Math.hypot(S.vx, S.vz);
        S.y = sp > 0.6 ? Math.abs(Math.sin(S.t * 11)) * 0.38 : Math.abs(Math.sin(S.t * 3)) * 0.06;
        if (sp > 0.3) S.face = Math.atan2(S.vx, S.vz); else if (d < 0.5) S.face += (Math.atan2(p.x - S.x, p.z - S.z) - S.face) * Math.min(1, dt * 3);
        // 自动助攻
        if (fighting) {
          S.cd -= dt;
          if (S.cd <= 0) {
            var t = B.nearest(S.x, S.z, (SQ.assist || {}).range || 8);
            if (t && !t.dead) { S.st = 'pounce'; S.k = 0; S.from = [S.x, S.z]; S.target = t; S.cd = assistCd(); }
            else S.cd = 0.6;
          }
        }
      } else if (S.st === 'pounce') {
        S.k += dt / 0.42; var t2 = S.target, k = Math.min(1, S.k);
        var ex = t2 ? t2.x : S.from[0], ez = t2 ? t2.z : S.from[1];
        S.x = S.from[0] + (ex - S.from[0]) * k; S.z = S.from[1] + (ez - S.from[1]) * k; S.y = Math.sin(k * Math.PI) * 2.2;
        S.face = Math.atan2(ex - S.from[0], ez - S.from[1]);
        if (S.k >= 1) {
          if (t2 && !t2.dead) {
            var A = SQ.assist || {}, dd = Math.hypot(t2.x - p.x, t2.z - p.z) || 1;
            B.damage(t2, (A.dmg || 42) * st.atk * (1 + (A.dmgPerLv || 0.06) * lv), { src: 'pet', crit: false, knock: 4, dir: [(t2.x - p.x) / dd, (t2.z - p.z) / dd] });
            F.burst(t2.x, 0.8, t2.z, { n: 10, colors: [0xffd76a, 0xff9fbf, 0xffffff], shapes: ['star', 'heart'], speed: 4, up: 4, size: 0.42, life: 0.6 });
            sfx('pop', 0.4);
          }
          S.st = 'follow'; S.vx = S.vz = 0;
        }
      } else if (S.st === 'exec') execUpdate(dt);
      // 连携按钮：首领倒地结束 / 精英窗口过了就熄灭；自动巡游 0.9 秒后自己点
      if (S.combo) {
        var c = S.combo, gone = !c.target || c.target.dead || (c.target.boss ? !(c.target.broken > 0) : B.real > c.until);
        if (gone && S.st !== 'exec') { S.combo = null; if (ui.comboUi) ui.comboUi(false); }
        else if (B.auto && B.manualT <= 0 && S.st !== 'exec') { S.comboAuto += dt; if (S.comboAuto > 0.9) execute(); }
      }
      g.position.set(S.x, S.y, S.z); g.rotation.y = S.face; g.scale.setScalar(S.base * S.scale);
      phantomUpdate(dt);
    }

    // ---------------------------------------------------------------- 连携处决
    function comboReady(target) {
      if (!target || target.dead) return;
      S.combo = { target: target, until: B.real + (target.boss ? 99 : ((SQ.combo || {}).window || {}).elite || 3.2) };
      S.comboAuto = 0;
      if (ui.comboUi) ui.comboUi(true, { name: S.name, boss: !!target.boss });
      if (ui.banner) ui.banner(target.boss ? '失衡！快处决' : '精英失衡！', '点宠物按钮，让' + S.name + '来处决');
      sfx('charged');
    }
    function execute() {
      var c = S.combo; if (!c || S.st === 'exec' || !c.target || c.target.dead) return false;
      S.st = 'exec'; S.k = 0; S.from = [S.x, S.z]; S.target = c.target;
      if (ui.comboUi) ui.comboUi(false, { firing: true });
      if (ui.banner) ui.banner(S.name + ' · 连携处决！', c.target.boss ? '放大、起跳、砸下去！' : '一口气解决这只精英');
      if (o.voice) o.voice('amazing', 0.8);
      sfx('leap');
      return true;
    }
    function execUpdate(dt) {
      S.k += dt;
      var t = S.target, k1 = Math.min(1, S.k / 0.28), k2 = clamp((S.k - 0.28) / 0.62, 0, 1);
      S.scale = 1 + 1.3 * k1;
      var ex = t ? t.x : S.from[0], ez = t ? t.z : S.from[1];
      if (S.k < 0.28) { S.y = k1 * 0.6; S.face += dt * 14; }
      else {
        S.x = S.from[0] + (ex - S.from[0]) * k2; S.z = S.from[1] + (ez - S.from[1]) * k2;
        S.y = Math.sin(k2 * Math.PI) * 7 + (1 - k2) * 0.6; S.face = Math.atan2(ex - S.from[0], ez - S.from[1]);
        if (!o.reduced) F.burst(S.x, S.y + 0.6, S.z, { n: 2, colors: [0xffd76a, 0xffffff], shape: 'star', speed: 0.5, up: 0, grav: 0, size: 0.5, life: 0.4 });
      }
      if (S.k >= 0.9 && !S.hit) {
        S.hit = true;
        var CB = SQ.combo || {}, boss = !!(t && t.boss);
        if (t && !t.dead) {
          if (boss) B.damage(t, (CB.boss || 900) * st.atk * (1 + 0.05 * lv), { src: 'pet', crit: false, stag: 0 });
          else B.damage(t, t.hp + 1, { src: 'pet', crit: false, noNum: false });
        }
        B.each(ex, ez, 4.5, function (e) { if (e !== t && !e.boss) B.damage(e, 80 * st.atk, { src: 'pet', knock: 6, dir: [(e.x - ex) / 3, (e.z - ez) / 3], crit: false }); });
        F.ring(ex, ez, 6, 0xfff2a8, 0.6); F.ring(ex, ez, 3.5, 0xffffff, 0.5, 0.7);
        F.burst(ex, 1.2, ez, { n: 60, colors: [0xffd76a, 0x9fe3ff, 0xff9fbf, 0xffffff], shapes: ['star', 'candy', 'heart'], speed: 11, up: 9, size: 0.6, life: 1.3 });
        B.shake = 0.7; B.stop = 0.16; sfx('boom');
        if (ui.reward) ui.reward(boss ? 'boss' : 'elite', ex, ez);
      }
      if (S.k >= 1.5) { S.st = 'follow'; S.scale = 1; S.hit = false; S.vx = S.vz = 0; S.combo = null; if (ui.comboUi) ui.comboUi(false); }
      else if (S.k >= 0.9) S.scale = 1 + 1.3 * (1 - clamp((S.k - 0.9) / 0.6, 0, 1));
    }

    // ---------------------------------------------------------------- 好友幻影
    function phantom(f) {
      if (S.ph || !o.makeClone) return false;
      var P = null; try { P = o.makeClone(); } catch (e) { P = null; }
      if (!P) return false;
      var look = f.look || {}, key = look.couture === 'keeper' ? 'keeper' : look.couture === 'astral' ? (look.variant || 'prince') : 'none';
      var col = AURA[key] || AURA.none;
      if (window.NaiwaExpClone) NaiwaExpClone.tint(T, P, 'ph-' + key, col, { opacity: 0.86, glow: 0.45, mix: 0.25 });
      o.scene.add(P.pivot);
      var p = B.p;
      S.ph = { P: P, f: f, col: col, x: p.x + 1.8, z: p.z + 1.2, y: 12, t: 0, cd: 0.4, face: 0, swing: 0, dur: (SQ.phantom || {}).dur || 20, leaving: false, ringT: 0 };
      F.ring(S.ph.x, S.ph.z, 3, col, 0.6, 0.6);
      var lines = (SQ.phantom || {}).lines || ['我来帮忙啦！'];
      if (ui.bubble) ui.bubble(true, { name: f.name, skin: f.bubble || '', text: f.line || lines[Math.floor(Math.random() * lines.length)] });
      if (ui.banner) ui.banner(f.name + ' 的幻影来助战！', '一起打 ' + S.ph.dur + ' 秒');
      sfx('awaken');
      return true;
    }
    var tq = null, te = null, bubPos = { x: 0, y: 0, z: 0 }, EXEC_FX_COLS = [0xffd76a, 0xffffff];
    function phantomUpdate(dt) {
      var H = S.ph; if (!H || !dt) return;
      if (!tq) { tq = new T.Quaternion(); te = new T.Euler(); }
      H.t += dt;
      var P = H.P, PH = SQ.phantom || {};
      if (H.y > 0) { H.y = Math.max(0, H.y - dt * 26); if (H.y === 0) { F.ring(H.x, H.z, 3.2, H.col, 0.6, 0.8); F.burst(H.x, 0.5, H.z, { n: 24, colors: [H.col, 0xffffff, 0xffd76a], shape: 'star', speed: 7, up: 4, size: 0.5, life: 0.8 }); B.shake = Math.max(B.shake, 0.3); sfx('boom'); } }
      var moving = false;
      if (!H.leaving && H.y === 0) {
        var t = B.nearest(H.x, H.z, 14);
        if (t) {
          var dx = t.x - H.x, dz = t.z - H.z, d = Math.sqrt(dx * dx + dz * dz) || 1, want = d - (t.boss ? t.r + 1.4 : 1.8);
          if (want > 0.2) { var sp = 5.6 * dt; H.x += dx / d * Math.min(sp, want); H.z += dz / d * Math.min(sp, want); moving = true; }
          H.face = Math.atan2(dx, dz);
          H.cd -= dt;
          if (H.cd <= 0 && want < 1.2) {
            H.cd = PH.every || 0.55; H.swing = 1;
            var pw = 1 + Math.min(1, (H.f.power || 600) / 2000);
            B.each(t.x, t.z, 2.4, function (e) { B.damage(e, (PH.dmg || 26) * st.atk * pw, { src: 'phantom', crit: true, knock: 3, dir: [dx / d, dz / d] }); });
            F.burst(t.x, 1, t.z, { n: 8, colors: [H.col, 0xffffff], shape: 'star', speed: 5, up: 3, size: 0.45, life: 0.45 });
          }
        } else {   // 没有怪：回到奶蛙旁边
          var bx = B.p.x + 1.8 - H.x, bz = B.p.z + 1.2 - H.z, bd2 = bx * bx + bz * bz;
          if (bd2 > 0.36) { var bd = Math.sqrt(bd2); H.x += bx / bd * Math.min(bd, 5 * dt); H.z += bz / bd * Math.min(bd, 5 * dt); moving = true; H.face = Math.atan2(bx, bz); }
        }
        H.ringT -= dt; if (H.ringT <= 0) { H.ringT = 1.1; F.ring(H.x, H.z, 1.2, H.col, 0.35, 0.8); }
        if (H.t > H.dur) { H.leaving = true; H.lt = 0; H.bubUntil = H.t + 3.5; if (ui.bubble) ui.bubble(true, { name: H.f.name, skin: H.f.bubble || '', text: '先走啦，下次见～' }); }
      }
      if (H.leaving) {
        H.lt += dt; H.y = H.lt * H.lt * 6;
        if (H.lt > 1.2) { F.burst(H.x, H.y + 1, H.z, { n: 20, colors: [H.col, 0xffffff], shape: 'star', speed: 4, up: 2, size: 0.5, life: 0.8 }); endPhantom(); return; }
      }
      if (window.NaiwaExpClone) {
        NaiwaExpClone.play(P, H.y > 0 && !H.leaving ? 'Jump' : moving ? 'Run' : 'Idle');
        NaiwaExpClone.pose(P, dt);
      }
      if (H.swing > 0) { H.swing = Math.max(0, H.swing - dt * 4); var ar = P.bones.UpperArm_R; if (ar) { te.set(-Math.sin(H.swing * Math.PI) * 1.4, 0, -0.4); ar.quaternion.multiply(tq.setFromEuler(te)); } }
      P.pivot.position.set(H.x, H.y, H.z); P.pivot.rotation.y = H.face;
      if (ui.bubble && H.t < (H.bubUntil || 3.5)) { bubPos.x = H.x; bubPos.y = H.y + 3.1; bubPos.z = H.z; ui.bubble('move', bubPos); }
    }
    function endPhantom() {
      var H = S.ph; if (!H) return;
      if (window.NaiwaExpClone) { NaiwaExpClone.untint(H.P); NaiwaExpClone.dispose(H.P); }
      S.ph = null; if (ui.bubble) ui.bubble(false);
    }

    function dispose() {
      endPhantom();
      if (S.pet) {
        if (S.pet.g.parent) S.pet.g.parent.remove(S.pet.g);
        if (S.pet.own) { S.pet.own.geometry.dispose(); S.pet.own.material.dispose(); }
        else if (window.NaiwaPetModels && NaiwaPetModels.dispose) { try { S.pet.g.children.forEach(function (c) { if (c.userData && c.userData.geos) NaiwaPetModels.dispose(c); }); } catch (e) {} }
        S.pet = null;
      }
      if (window.NaiwaExpClone) NaiwaExpClone.disposeTints('ph-');
    }
    return {
      update: update, comboReady: comboReady, execute: execute, phantom: phantom, dispose: dispose,
      hasCombo: function () { return !!S.combo; }, phantomOn: function () { return !!S.ph; },
      state: function () { return { st: S.st, x: +S.x.toFixed(2), z: +S.z.toFixed(2), cd: +S.cd.toFixed(2), combo: !!S.combo, phantom: S.ph ? { t: +S.ph.t.toFixed(1), name: S.ph.f.name } : null, name: S.name, lv: lv }; }
    };
  }
  window.NaiwaExpSquad = { version: '0.1.0', create: create, AURA: AURA };
})();
