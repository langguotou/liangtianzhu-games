/* 奶蛙探险 · 存档、战力和公会名片 NaiwaExpProfile 0.1（0.10.182）
 *
 * 1) 存档：沿用「naiwa-expedition-v1」（v 仍是 1，旧版本读得懂）。旧寻宝的字段（runs / extracts / best / gear …）一个不动，
 *    新探险的记录放在 rec.rogue 里；0.10.146 起的装备 rec.gear 原样保留、照常加成。
 * 2) 奖励入账 payout(runId, gain)：饼干 / 星砂走 NaiwaHost.grant，糖晶 / 三种材料直接加，最后 commit；任何一步失败整笔退回。
 *    同一个 runId 只入账一次（结算页重复点、页面恢复都不会重复发）。
 * 3) 公会名片 card()：「角色外观快照 + 武器装备构筑 + 宠物编队 + 综合战力」一个干净的 JSON；
 *    validate(card) 只认白名单字段、数值夹在合理范围（给以后从服务器拿回来的别人的名片用）；encode / decode 转成一行文本。
 *    名片只是展示和匹配用的快照，不能用来改本机存档。
 */
(function () {
  'use strict';
  if (window.NaiwaExpProfile) return;
  var KEY = 'naiwa-expedition-v1';
  var C = window.NAIWA_EXP_CONFIG || {};
  function H() { return window.NaiwaHost || null; }
  function clamp(v, a, b) { v = +v; if (!isFinite(v)) v = a; return v < a ? a : v > b ? b : v; }
  function str(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').slice(0, n || 40); }

  // ------------------------------------------------------------ 存档
  function blank() { return { v: 1, runs: 0, extracts: 0, deaths: 0, best: 0, map: 'garden', weapon: -1 }; }
  function rogue(rec) {
    var r = rec.rogue;
    if (!r || typeof r !== 'object') r = rec.rogue = {};
    r.v = 1;
    ['runs', 'wins', 'deaths', 'bestPower', 'bestKills', 'totalKills', 'bossKills'].forEach(function (k) { r[k] = Math.max(0, r[k] | 0); });
    if (!(r.bestTime > 0)) r.bestTime = 0;
    if (!(r.weapon >= 0 && r.weapon <= 2)) r.weapon = -1;
    if (typeof r.auto !== 'boolean') r.auto = true;
    if (typeof r.pet !== 'string') r.pet = '';
    if (!Array.isArray(r.assist)) r.assist = [];   // 0.10.186 两只助战
    r.assist = r.assist.filter(function (x) { return typeof x === 'string'; }).slice(0, 2);
    if (typeof r.phantomDay !== 'string') r.phantomDay = '';
    if (!r.seen || typeof r.seen !== 'object') r.seen = {};
    ['schools', 'awaken', 'badges'].forEach(function (k) { if (!r.seen[k] || typeof r.seen[k] !== 'object') r.seen[k] = {}; });
    if (typeof r.lastPaid !== 'string') r.lastPaid = '';
    // 0.10.184 热度契约：sel 当前选的契约档位，best 通关过的最高热度，claimed 已领过星砂的热度档
    if (!r.heat || typeof r.heat !== 'object') r.heat = {};
    var hs = r.heat;
    if (!hs.sel || typeof hs.sel !== 'object' || Array.isArray(hs.sel)) hs.sel = {};
    var HC = ((C.heat || {}).contracts) || [];
    Object.keys(hs.sel).forEach(function (id) {
      var c = null; for (var i = 0; i < HC.length; i++) if (HC[i].id === id) c = HC[i];
      var n = Math.floor(+hs.sel[id] || 0);
      if (!c || n <= 0) delete hs.sel[id]; else hs.sel[id] = Math.min(c.max, n);
    });
    hs.best = Math.max(0, hs.best | 0);
    if (!Array.isArray(hs.claimed)) hs.claimed = [];
    hs.claimed = hs.claimed.filter(function (v) { return typeof v === 'number' && v > 0; });
    ['nodes', 'events'].forEach(function (k) { r[k] = Math.max(0, r[k] | 0); });
    // 0.10.193 六章生态地图：sel 当前选的章节，open 已解锁，clear 每章通关次数。旧存档赢过布丁国王 = 第一章已通关，第二章自动解锁
    var CHS = (C.chapters || []).map(function (c) { return c.id; });
    if (!r.ch || typeof r.ch !== 'object' || Array.isArray(r.ch)) r.ch = {};
    var ch = r.ch;
    if (!ch.clear || typeof ch.clear !== 'object' || Array.isArray(ch.clear)) ch.clear = {};
    Object.keys(ch.clear).forEach(function (id) { if (CHS.indexOf(id) < 0) delete ch.clear[id]; else ch.clear[id] = Math.max(0, ch.clear[id] | 0); });
    if (CHS.length && r.wins > 0 && !(ch.clear[CHS[0]] > 0)) ch.clear[CHS[0]] = r.wins;
    if (!Array.isArray(ch.open)) ch.open = [];
    ch.open = ch.open.filter(function (id, i, a) { return CHS.indexOf(id) >= 0 && a.indexOf(id) === i; });
    if (CHS.length && ch.open.indexOf(CHS[0]) < 0) ch.open.unshift(CHS[0]);
    CHS.forEach(function (id, i) { if (ch.clear[id] > 0 && CHS[i + 1] && ch.open.indexOf(CHS[i + 1]) < 0) ch.open.push(CHS[i + 1]); });
    if (typeof ch.sel !== 'string' || ch.open.indexOf(ch.sel) < 0) ch.sel = CHS[0] || '';
    // 0.10.205 难度：diff 当前选的难度；dclear 每章各难度的通关次数（普通仍记在 clear）；tower 星渊无限塔最高层和已领的里程碑
    var DIDS = (C.diffs || []).map(function (d) { return d.id; });
    if (typeof ch.diff !== 'string' || DIDS.indexOf(ch.diff) < 0) ch.diff = 'normal';
    if (!ch.dclear || typeof ch.dclear !== 'object' || Array.isArray(ch.dclear)) ch.dclear = {};
    Object.keys(ch.dclear).forEach(function (id) { var o = ch.dclear[id]; if (CHS.indexOf(id) < 0 || !o || typeof o !== 'object') { delete ch.dclear[id]; return; } Object.keys(o).forEach(function (k) { if (DIDS.indexOf(k) < 0) delete o[k]; else o[k] = Math.max(0, o[k] | 0); }); });
    if (!r.tower || typeof r.tower !== 'object' || Array.isArray(r.tower)) r.tower = {};
    r.tower.best = Math.max(0, r.tower.best | 0);
    if (!Array.isArray(r.tower.claimed)) r.tower.claimed = [];
    r.tower.claimed = r.tower.claimed.filter(function (v) { return typeof v === 'number' && v > 0; });
    return r;
  }
  function load() {
    var rec = null;
    try { rec = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { rec = null; }
    if (!rec || typeof rec !== 'object' || rec.v !== 1) rec = blank();
    if (window.NaiwaExpGear) try { NaiwaExpGear.ensure(rec); } catch (e) {}
    rogue(rec);
    return rec;
  }
  function save(rec) { try { localStorage.setItem(KEY, JSON.stringify(rec)); return true; } catch (e) { return false; } }

  // ------------------------------------------------------------ 战斗数值：原武器等级 + 原冒险饰品等级 + 寻宝装备
  function weaponIndex(rec) {
    var r = rogue(rec || load()), d = (H() && H().data()) || {};
    return r.weapon >= 0 ? r.weapon : clamp(d.adventureWeapon | 0, 0, 2);
  }
  function stats(wi, rec) {
    rec = rec || load();
    var d = (H() && H().data()) || {}, ars = d.arsenal || {}, gl = ars.gearLevels || {}, eq = ars.equipped || {};
    if (wi == null || wi < 0) wi = weaponIndex(rec);
    var w = (C.weapons || [])[wi] || {}, lv = (ars.weaponLevels || [])[wi] | 0, ov = (ars.overloadLevels || [])[wi] | 0;
    var core = gl[eq.core || 'cream_core'] | 0, boots = gl[eq.boots || 'mint_boots'] | 0, charm = gl[eq.charm || 'mint_charm'] | 0;
    var gs = window.NaiwaExpGear ? NaiwaExpGear.sum(rec) : { atk: 0, spd: 0, hp: 0, move: 0, crit: 0, armor: 0, search: 0, dash: 0 };
    var P = C.player || {}, LG = C.legacyGear || { core: { hp: 0.1 }, boots: { speed: 0.04 }, charm: { crit: 0.04 } };
    // 0.10.186 神装（铁匠铺）：和旧寻宝装备叠加；机制词条在 fs.mechs，战斗里由 exp-mech.js 生效
    var FG = window.NaiwaExpGear && NaiwaExpGear.forge, fs = FG ? FG.sum(rec) : { atk: 0, crit: 0, gauge: 0, hp: 0, armor: 0, dash: 0, mechs: {} };
    var mg = fs.mechs.magnet ? 0.3 * fs.mechs.magnet : 0;
    // 0.10.192 武器养成（exp-arms.js）：锻造 + 新过载表 + 熟练、词条；旧饰品转成神装以后不再算隐藏加成
    //   0.2 起是新探险自己的等级 Lv 1~60 / 突破 ★（rec.arms）；lvEq 是换回旧锻造等级的等价值（首领血量用）
    var AR = window.NaiwaExpArms, am = AR ? AR.mods(rec, wi) : null, af = (am && am.aff) || {};
    if (AR && AR.legacyOff(rec)) { core = 0; boots = 0; charm = 0; }
    if (am) { lv = am.lv; ov = am.star; }
    return {
      wi: wi, weapon: w, lv: lv, ov: ov, lvEq: am ? am.lvEq : lv,
      atk: (am ? am.atkMult : 1 + (C.weaponLevelBonus || 0.15) * lv + (C.overloadBonus || 0.05) * ov) * (1 + gs.atk / 100) * (1 + fs.atk / 100) * (1 + (af.atk || 0) / 100),
      spd: (1 + gs.spd / 100) * (1 + (af.spd || 0) / 100),
      hp: Math.round((P.hp || 120) * (1 + LG.core.hp * core)) + (gs.hp | 0) + Math.round(fs.hp),
      speed: (P.speed || 5.6) * (1 + LG.boots.speed * boots) * (1 + gs.move / 100) * (1 + (af.move || 0) / 100),
      crit: Math.min(0.75, 0.05 + LG.charm.crit * charm + gs.crit / 100 + fs.crit / 100 + (af.crit || 0) / 100),
      armor: Math.min(0.6, (gs.armor + fs.armor) / 100),
      pickup: (P.pickup || 2.3) * (1 + gs.search / 100) * (1 + mg) * (1 + (af.pickup || 0) / 100),
      critDmg: 1.8 + (af.cdmg || 0) / 100, eliteDmg: (af.elite || 0) / 100, shieldDmg: (af.shield || 0) / 100, bossDmg: (af.boss || 0) / 100, schoolDmg: (af.school || 0) / 100, stag: 1 + (af.stag || 0) / 100, heal: af.heal || 0, arms: am,
      dodgeCd: (P.dodgeCd || 0.9) * (1 - Math.min(50, gs.dash + fs.dash + (fs.mechs.phase ? 20 : 0)) / 100),
      gauge: 1 + fs.gauge / 100 + (fs.mechs.magnet ? 0.25 * fs.mechs.magnet : 0),
      gear: { core: core, boots: boots, charm: charm }, gs: gs, forge: fs
    };
  }
  // 综合战力（只用于展示和以后公会匹配；不影响战斗）
  function power(st, extra) {
    extra = extra || {};
    var p = 100 * st.atk * (1 + st.crit) * st.spd + st.hp * 1.6 + st.armor * 400 + (st.speed - 5) * 40 + (st.pickup - 2) * 20;
    p += (extra.petLevel || 0) * 18 + (extra.resonance || 0) * 30 + (extra.assist || 0) * 12;
    try { if (window.NaiwaExpGear && NaiwaExpGear.forge) p += NaiwaExpGear.forge.power(extra.rec || load()); } catch (e) {}
    return Math.max(1, Math.round(p));
  }

  // ------------------------------------------------------------ 外观快照（穿着的典藏 / 衣橱 / 气泡）
  function look() {
    var L = { couture: null, variant: '', outfit: '', hat: '', trail: '', bubble: '' };
    try {
      var nl = window.NaiwaNest && NaiwaNest.look && NaiwaNest.look();
      if (nl) { L.outfit = str(nl.outfit || ''); L.hat = str(nl.hat || ''); L.trail = str(nl.trail || ''); L.bubble = str(nl.bubble || ''); if (nl.couture) { L.couture = str(nl.couture); L.variant = str(nl.chroma || ''); } }
    } catch (e) {}
    try {
      var cs = window.NaiwaCouture && NaiwaCouture.state && NaiwaCouture.state();
      if (cs && cs.want) { L.couture = str(cs.want); if (cs.want === 'astral') L.variant = str(cs.variant || L.variant || 'prince'); }
    } catch (e) {}
    try {
      var d = H() && H().data();
      if (d && !L.outfit) { var eq = d.equipped || {}, ce = d.cosmeticEquipped || {}; L.outfit = str(eq.outfit || ''); L.hat = str(ce.hat || eq.hat || ''); }
    } catch (e) {}
    return L;
  }
  // 小窝共鸣（温和加成，第一阶段只做展示和很小的数值：每 1 点最多 +1% 攻击，封顶 +8%）
  function resonance() {
    var n = 0;
    try { var cs = window.NaiwaCouture && NaiwaCouture.state && NaiwaCouture.state(); if (cs && cs.want) n += 3; } catch (e) {}
    try { var d = H() && H().data(); if (d) n += Math.min(3, ((d.outfitOwned || []).length + (d.cosmeticOwned || []).length) / 6 | 0); } catch (e) {}
    try { var ns = window.NaiwaNestStore || null; if (ns && ns.cozy) n += Math.min(2, ns.cozy() / 50 | 0); } catch (e) {}
    return Math.min(8, n);
  }

  // ------------------------------------------------------------ 宠物编队（第一阶段：1 主战；assist 留给第三阶段的 2 助战）
  function ownedPets() {
    try { var s = window.NaiwaPets && NaiwaPets.state(); return s && s.pets ? Object.keys(s.pets) : []; } catch (e) { return []; }
  }
  function team(rec) {
    var r = rogue(rec || load()), own = ownedPets(), main = r.pet && own.indexOf(r.pet) >= 0 ? r.pet : (own.filter(function (id) { return id !== 'egg'; })[0] || own[0] || '');
    var info = function (id) {
      if (!id) return null;
      var p = null; try { p = NaiwaPets.state().pets[id]; } catch (e) {}
      var lv = 0; try { lv = NaiwaPets.level((p && p.exp) || 0) | 0; } catch (e) {}
      return { id: id, skin: str(p && p.skin || 'base', 16), level: lv };
    };
    // 0.10.186：2 只助战（rogue.assist，最多 2 只，不能和主战重复、必须仍然拥有）
    var as = (Array.isArray(r.assist) ? r.assist : []).filter(function (id, i, a) { return typeof id === 'string' && id !== main && own.indexOf(id) >= 0 && a.indexOf(id) === i; }).slice(0, 2);
    return { main: info(main), assist: as.map(info) };
  }

  // ------------------------------------------------------------ 公会名片
  function card(rec) {
    rec = rec || load();
    var wi = weaponIndex(rec), st = stats(wi, rec), r = rogue(rec), tm = team(rec), res = resonance();
    var G = window.NaiwaExpGear ? NaiwaExpGear.ensure(rec) : { eq: {}, items: {} };
    var gear = ((C.gear || {}).equip || []).map(function (e) {
      var it = G.eq[e[0]] && G.items[G.eq[e[0]]]; if (!it) return null;
      return { slot: e[0], name: str(it.name, 16), rar: it.rar | 0, lv: it.lv | 0, aff: (it.aff || []).map(function (a) { return { k: str(a.k, 8), v: a.v | 0 }; }) };
    }).filter(Boolean);
    // 0.10.186 神装也写进名片（部位 weapon / bell / clasp / ring，rar = 品质 0~4，aff 是机制词条）
    var FG = window.NaiwaExpGear && NaiwaExpGear.forge;
    if (FG) { var fo = FG.ensure(rec); FG.SLOTS.forEach(function (s) { var it = fo.eq[s] && fo.items[fo.eq[s]]; if (it) gear.push({ slot: s, name: str(FG.name(it), 16), rar: it.tier, lv: 0, aff: it.mechs.map(function (m) { return { k: str(m, 10), v: 1 }; }) }); }); }
    return {
      schema: 'naiwa-guild-card', v: 1, at: Date.now(),
      look: look(),
      build: {
        weapon: { id: (st.weapon && st.weapon.id) || '', level: st.lv, overload: st.ov },
        legacy: st.gear, gear: gear,
        stats: { hp: st.hp, atk: +st.atk.toFixed(3), crit: +st.crit.toFixed(3), armor: +st.armor.toFixed(3), speed: +st.speed.toFixed(2) }
      },
      pets: tm,
      power: power(st, { petLevel: tm.main ? tm.main.level : 0, resonance: res, assist: tm.assist.length, rec: rec }),
      record: { wins: r.wins, runs: r.runs, bestTime: r.bestTime, bestPower: r.bestPower, bossKills: r.bossKills }
    };
  }
  // 只认白名单字段（用来读别人的名片）；不合格返回 null
  function validate(c) {
    if (!c || typeof c !== 'object' || c.schema !== 'naiwa-guild-card' || c.v !== 1) return null;
    var L = c.look || {}, B = c.build || {}, W = B.weapon || {}, S = B.stats || {}, P = c.pets || {}, R = c.record || {};
    var weaponIds = (C.weapons || []).map(function (w) { return w.id; });
    var pet = function (p) { return p && typeof p === 'object' && /^[a-z]{2,12}$/.test(p.id || '') ? { id: p.id, skin: str(p.skin || 'base', 16), level: clamp(p.level | 0, 0, 99) } : null; };
    return {
      schema: 'naiwa-guild-card', v: 1, at: clamp(c.at, 0, 4102444800000),
      look: { couture: L.couture === 'astral' || L.couture === 'keeper' ? L.couture : null, variant: str(L.variant, 12), outfit: str(L.outfit, 32), hat: str(L.hat, 32), trail: str(L.trail, 32), bubble: str(L.bubble, 24) },
      build: {
        weapon: { id: weaponIds.indexOf(W.id) >= 0 ? W.id : '', level: clamp(W.level | 0, 0, 99), overload: clamp(W.overload | 0, 0, 99) },
        legacy: { core: clamp((B.legacy || {}).core | 0, 0, 99), boots: clamp((B.legacy || {}).boots | 0, 0, 99), charm: clamp((B.legacy || {}).charm | 0, 0, 99) },
        gear: (Array.isArray(B.gear) ? B.gear : []).slice(0, 9).map(function (g) {
          return { slot: str(g && g.slot, 10), name: str(g && g.name, 16), rar: clamp(g && g.rar | 0, 0, 4), lv: clamp(g && g.lv | 0, 0, 5),
            aff: (Array.isArray(g && g.aff) ? g.aff : []).slice(0, 4).map(function (a) { return { k: str(a && a.k, 10), v: clamp(a && a.v | 0, -999, 999) }; }) };
        }),
        stats: { hp: clamp(S.hp, 1, 99999), atk: clamp(S.atk, 0, 999), crit: clamp(S.crit, 0, 1), armor: clamp(S.armor, 0, 1), speed: clamp(S.speed, 0, 99) }
      },
      pets: { main: pet(P.main), assist: (Array.isArray(P.assist) ? P.assist : []).slice(0, 2).map(pet).filter(Boolean) },
      power: Math.floor(clamp(c.power, 0, 9999999)),
      record: { wins: clamp(R.wins | 0, 0, 1e7), runs: clamp(R.runs | 0, 0, 1e7), bestTime: clamp(R.bestTime, 0, 36000), bestPower: clamp(R.bestPower | 0, 0, 1e9), bossKills: clamp(R.bossKills | 0, 0, 1e7) }
    };
  }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
  function encode(c) { var v = validate(c); return v ? 'NWC1.' + b64(JSON.stringify(v)) : ''; }
  function decode(text) { try { if (!/^NWC1\./.test(text)) return null; return validate(JSON.parse(unb64(text.slice(5)))); } catch (e) { return null; } }

  // ------------------------------------------------------------ 奖励入账（只此一处）
  // gain = { cookies, starSand, crystals, cream_cotton, caramel_button, mint_fiber }；返回实际到账（grant 可能有每日上限）或 null
  function payout(runId, gain, rec) {
    var h = H(), d = h && h.data();
    rec = rec || load(); var r = rogue(rec);
    if (!d || !runId) return null;
    if (r.lastPaid === runId) return { dup: true };
    var before = { cookies: d.cookies, starSand: d.starSand, crystals: d.arsenal && d.arsenal.crystals, materials: JSON.stringify(d.materials || {}) };
    try {
      var got = h.grant(Math.max(0, gain.cookies | 0), Math.max(0, gain.starSand | 0)) || {};
      if (gain.crystals && d.arsenal) d.arsenal.crystals = (d.arsenal.crystals | 0) + (gain.crystals | 0);
      d.materials = d.materials || {};
      ['cream_cotton', 'caramel_button', 'mint_fiber'].forEach(function (k) { if (gain[k] > 0) d.materials[k] = (d.materials[k] | 0) + (gain[k] | 0); });
      if (!h.commit()) throw new Error('save failed');
      r.lastPaid = runId;
      // 0.10.192 熟练：用这把武器每走一站 +1（存探险记录 rec.arms，和这一局一起保存）
      if (gain.mastery && window.NaiwaExpArms) NaiwaExpArms.addMastery(rec, gain.mastery.w | 0, gain.mastery.n | 0);
      if (!save(rec)) { /* 本模式记录没写进去不影响已经入账的原存档；下次 runId 不同，不会重复 */ }
      return { cookies: got.cookies | 0, starSand: got.stars | 0, crystals: gain.crystals | 0, cream_cotton: gain.cream_cotton | 0, caramel_button: gain.caramel_button | 0, mint_fiber: gain.mint_fiber | 0 };
    } catch (e) {
      d.cookies = before.cookies; d.starSand = before.starSand;
      if (d.arsenal) d.arsenal.crystals = before.crystals;
      d.materials = JSON.parse(before.materials);
      try { h.commit(); } catch (x) {}
      return null;
    }
  }

  window.NaiwaExpProfile = {
    version: '0.1.0', key: KEY,
    load: load, save: save, rogue: rogue, stats: stats, power: power, weaponIndex: weaponIndex,
    look: look, resonance: resonance, team: team, ownedPets: ownedPets,
    card: card, validate: validate, encode: encode, decode: decode, payout: payout
  };
})();
