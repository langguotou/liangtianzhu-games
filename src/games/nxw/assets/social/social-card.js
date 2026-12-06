/* 奶蛙小窝 0.10.183 · NaiwaSocialCard：名片（社交名片 + 探险战力名片）
 *
 * 两种名片：
 *   1. 社交名片 naiwa-social-card v1（编码 NWS1.<base64url JSON>）：昵称、ID、头像表情、签名、名片皮肤、头衔、气泡、公会、战力。
 *   2. 探险战力名片 naiwa-guild-card v1（编码 NWC1.…）：和 0.10.182「奶蛙探险」NaiwaExpedition.card() / NaiwaExpProfile 完全同一格式。
 *      有 NaiwaExpProfile（合进 0.10.182 以后）就直接用它的 card / validate；
 *      本版基于 0.10.181（旧寻宝），没有它时按 0.10.182 的同一公式从旧寻宝的属性现算（fallbackExp），字段一样。
 * 读别人的名片一律走 validate 白名单（不认识的字段丢掉、数字夹在范围里、字符串截断），显示时再转义。
 *
 * 小窝快照 snapshot()：给好友来拜访时看的（外观、软装、在小窝的宠物、战力名片），只读，不含任何存档数值。
 */
(function () {
  'use strict';
  if (window.NaiwaSocialCard) return;
  var CFG = window.NaiwaSocialConfig;
  var H = function () { return window.NaiwaHost; };
  var BASE = (function () { try { return (document.currentScript && document.currentScript.src || '').replace(/[^\/]*(\?.*)?$/, ''); } catch (e) { return ''; } })() || 'assets/social/';
  var IMGV = 'afabdefcbedd';

  function str(s, max) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, '').slice(0, max || 32); }
  function clamp(v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function b64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }

  function emoteUrl(id) {
    var e = find(CFG.emotes, id) || CFG.emotes[0];
    return BASE + e.file + (IMGV.indexOf('__') === 0 ? '' : '?v=' + IMGV);
  }

  // ---------------------------------------------------------------- 探险战力名片（和 0.10.182 同一格式）
  var EXP_KEY = 'naiwa-expedition-v1';
  function readExpRec() { try { var r = JSON.parse(localStorage.getItem(EXP_KEY) || 'null'); return r && typeof r === 'object' ? r : {}; } catch (e) { return {}; } }
  function power(st, extra) {           // 0.10.182 exp-profile.js power() 原公式
    extra = extra || {};
    var p = 100 * st.atk * (1 + st.crit) * st.spd + st.hp * 1.6 + st.armor * 400 + (st.speed - 5) * 40 + (st.pickup - 2) * 20;
    p += (extra.petLevel || 0) * 18 + (extra.resonance || 0) * 30;
    return Math.max(1, Math.round(p));
  }
  function resonance() {                // 0.10.182 同款（小窝共鸣，只做展示）
    var n = 0;
    try { var cs = window.NaiwaCouture && NaiwaCouture.state && NaiwaCouture.state(); if (cs && cs.want) n += 3; } catch (e) {}
    try { var d = H() && H().data(); if (d) n += Math.min(3, ((d.outfitOwned || []).length + (d.cosmeticOwned || []).length) / 6 | 0); } catch (e) {}
    return Math.min(8, n);
  }
  function petTeam() {
    var s = null; try { s = window.NaiwaPets && NaiwaPets.state(); } catch (e) {}
    if (!s || !s.pets) return { main: null, assist: [] };
    var own = Object.keys(s.pets), pick = (s.home || []).filter(function (id) { return s.pets[id]; })[0] || own.filter(function (id) { return id !== 'egg'; })[0] || own[0];
    if (!pick) return { main: null, assist: [] };
    var p = s.pets[pick], lv = 0; try { lv = NaiwaPets.level(p.exp | 0) | 0; } catch (e) {}
    return { main: { id: pick, skin: str(p.skin || 'base', 16), level: lv }, assist: [] };
  }
  function myLook() {
    var L = { couture: null, variant: '', outfit: '', hat: '', trail: '', bubble: '' };
    try {
      var N = window.NaiwaNest, st = N && N.state ? N.state() : null, nl = (st && st.real) || (N && N.look && N.look());
      if (nl) { L.outfit = str(nl.outfit || ''); L.hat = str(nl.hat || ''); L.trail = str(nl.trail || ''); L.bubble = str(nl.bubble || '', 24); if (nl.couture) { L.couture = str(nl.couture); L.variant = str(nl.chroma || '', 12); } }
    } catch (e) {}
    return L;
  }
  function fallbackExp() {
    var X = window.NaiwaExpedition, C = window.NAIWA_EXP_CONFIG || {}, st0 = null;
    try { st0 = X && X.debug && X.debug.stats ? X.debug.stats() : null; } catch (e) {}
    var rec = readExpRec(), tm = petTeam();
    var st = st0 ? {
      atk: st0.weapon && st0.weapon.dmg ? st0.dmg / st0.weapon.dmg : 1,
      spd: st0.weapon && st0.every ? st0.weapon.every / st0.every : 1,
      hp: st0.hp | 0, speed: st0.speed || 5.2, crit: st0.crit || 0.05, armor: Math.min(0.6, st0.armor || 0),
      pickup: 2.3 * (1 + (st0.search || 0))
    } : { atk: 1, spd: 1, hp: 100, speed: 5.2, crit: 0.05, armor: 0, pickup: 2.3 };
    var gear = [];
    try {
      var G = window.NaiwaExpGear && NaiwaExpGear.ensure ? NaiwaExpGear.ensure(rec) : null, eqs = ((C.gear || {}).equip || []);
      if (G) eqs.forEach(function (e) { var it = G.eq[e[0]] && G.items[G.eq[e[0]]]; if (it) gear.push({ slot: e[0], name: str(it.name, 16), rar: it.rar | 0, lv: it.lv | 0, aff: (it.aff || []).map(function (a) { return { k: str(a.k, 8), v: a.v | 0 }; }) }); });
    } catch (e) {}
    return {
      schema: 'naiwa-guild-card', v: 1, at: Date.now(),
      look: myLook(),
      build: {
        weapon: { id: st0 && st0.weapon ? st0.weapon.id : '', level: st0 ? st0.lv | 0 : 0, overload: st0 ? st0.ov | 0 : 0 },
        legacy: st0 && st0.gear ? { core: st0.gear.core | 0, boots: st0.gear.boots | 0, charm: st0.gear.charm | 0 } : { core: 0, boots: 0, charm: 0 },
        gear: gear,
        stats: { hp: st.hp, atk: +st.atk.toFixed(3), crit: +st.crit.toFixed(3), armor: +st.armor.toFixed(3), speed: +st.speed.toFixed(2) }
      },
      pets: tm,
      power: power(st, { petLevel: tm.main ? tm.main.level : 0, resonance: resonance() }),
      record: { wins: rec.extracts | 0, runs: rec.runs | 0, bestTime: 0, bestPower: rec.best | 0, bossKills: 0 }
    };
  }
  function expCard() {
    try {
      if (window.NaiwaExpedition && typeof NaiwaExpedition.card === 'function') { var c = NaiwaExpedition.card(); var v = validateExp(c); if (v) return v; }
    } catch (e) {}
    try { return validateExp(fallbackExp()); } catch (e) { return null; }
  }
  // 白名单（和 0.10.182 NaiwaExpProfile.validate 同一规则；有它就直接用它）
  function validateExp(c) {
    if (window.NaiwaExpProfile && NaiwaExpProfile.validate) return NaiwaExpProfile.validate(c);
    if (!c || typeof c !== 'object' || c.schema !== 'naiwa-guild-card' || c.v !== 1) return null;
    var L = c.look || {}, B = c.build || {}, W = B.weapon || {}, S = B.stats || {}, P = c.pets || {}, R = c.record || {};
    var weaponIds = ((window.NAIWA_EXP_CONFIG || {}).weapons || [{ id: 'staff' }, { id: 'hammer' }, { id: 'blades' }]).map(function (w) { return w.id; });
    var pet = function (p) { return p && typeof p === 'object' && /^[a-z]{2,12}$/.test(p.id || '') ? { id: p.id, skin: str(p.skin || 'base', 16), level: clamp(p.level | 0, 0, 99) } : null; };
    return {
      schema: 'naiwa-guild-card', v: 1, at: clamp(c.at, 0, 4102444800000),
      look: { couture: L.couture === 'astral' || L.couture === 'keeper' ? L.couture : null, variant: str(L.variant, 12), outfit: str(L.outfit, 32), hat: str(L.hat, 32), trail: str(L.trail, 32), bubble: str(L.bubble, 24) },
      build: {
        weapon: { id: weaponIds.indexOf(W.id) >= 0 ? W.id : '', level: clamp(W.level | 0, 0, 99), overload: clamp(W.overload | 0, 0, 99) },
        legacy: { core: clamp((B.legacy || {}).core | 0, 0, 99), boots: clamp((B.legacy || {}).boots | 0, 0, 99), charm: clamp((B.legacy || {}).charm | 0, 0, 99) },
        gear: (Array.isArray(B.gear) ? B.gear : []).slice(0, 5).map(function (g) {
          return { slot: str(g && g.slot, 10), name: str(g && g.name, 16), rar: clamp(g && g.rar | 0, 0, 3), lv: clamp(g && g.lv | 0, 0, 5),
            aff: (Array.isArray(g && g.aff) ? g.aff : []).slice(0, 4).map(function (a) { return { k: str(a && a.k, 8), v: clamp(a && a.v | 0, -999, 999) }; }) };
        }),
        stats: { hp: clamp(S.hp, 1, 99999), atk: clamp(S.atk, 0, 999), crit: clamp(S.crit, 0, 1), armor: clamp(S.armor, 0, 1), speed: clamp(S.speed, 0, 99) }
      },
      pets: { main: pet(P.main), assist: (Array.isArray(P.assist) ? P.assist : []).slice(0, 2).map(pet).filter(Boolean) },
      power: Math.floor(clamp(c.power, 0, 9999999)),
      record: { wins: clamp(R.wins | 0, 0, 1e7), runs: clamp(R.runs | 0, 0, 1e7), bestTime: clamp(R.bestTime, 0, 36000), bestPower: clamp(R.bestPower | 0, 0, 1e9), bossKills: clamp(R.bossKills | 0, 0, 1e7) }
    };
  }
  function encodeExp(c) { var v = validateExp(c); return v ? 'NWC1.' + b64(JSON.stringify(v)) : ''; }
  function decodeExp(t) { try { if (!/^NWC1\./.test(t)) return null; return validateExp(JSON.parse(unb64(String(t).slice(5)))); } catch (e) { return null; } }

  // ---------------------------------------------------------------- 社交名片
  function idOk(ns, id) { var S = window.NaiwaSocialStore; return S ? !!S.info(ns + ':' + id) : true; }
  function mine(extra) {
    var S = window.NaiwaSocialStore, s = S.load(), ex = expCard();
    extra = extra || {};
    return validate({
      schema: 'naiwa-social-card', v: 1, at: Date.now(), uid: s.uid, name: s.name, sign: s.sign, avatar: s.avatar, card: s.card, title: s.title, bubble: s.bubble,
      guild: extra.guild || null, friends: extra.friends | 0, power: ex ? ex.power : 0, exp: ex
    });
  }
  function validate(c) {
    if (!c || typeof c !== 'object' || c.schema !== 'naiwa-social-card' || c.v !== 1) return null;
    var L = CFG.limits;
    return {
      schema: 'naiwa-social-card', v: 1, at: clamp(c.at, 0, 4102444800000),
      uid: /^\d{6}$/.test(c.uid || '') ? c.uid : '',
      name: Array.from(str(c.name, 40)).slice(0, L.nameLen[1]).join('') || '奶蛙主人',
      sign: Array.from(str(c.sign, 80)).slice(0, L.signLen).join(''),
      avatar: find(CFG.emotes, c.avatar) ? c.avatar : CFG.emotes[0].id,
      card: idOk('card', c.card) ? str(c.card, 16) : 'cream',
      title: idOk('title', c.title) ? str(c.title, 16) : 'newbie',
      bubble: idOk('bubble', c.bubble) ? str(c.bubble, 24) : 'social-cream',
      guild: c.guild && typeof c.guild === 'object' ? { id: str(c.guild.id, 24), name: str(c.guild.name, 16) } : null,
      friends: clamp(c.friends | 0, 0, 9999),
      power: Math.floor(clamp(c.power, 0, 9999999)),
      exp: c.exp ? validateExp(c.exp) : null
    };
  }
  function encode(c) { var v = validate(c); return v ? 'NWS1.' + b64(JSON.stringify(v)) : ''; }
  function decode(t) { try { if (!/^NWS1\./.test(t)) return null; return validate(JSON.parse(unb64(String(t).slice(5)))); } catch (e) { return null; } }

  // ---------------------------------------------------------------- 小窝快照（好友来拜访时看到的）
  function snapshot() {
    var look = myLook(), decor = {}, pets = [];
    try { var NS = window.NaiwaNestStore; var dc = NS && NS.load().decor; if (dc) ['curtain', 'rug', 'bunting', 'lamp', 'pouf'].forEach(function (k) { if (dc[k]) decor[k] = str(dc[k], 32); }); } catch (e) {}
    try {
      var ps = window.NaiwaPets && NaiwaPets.state();
      if (ps) (ps.home || []).slice(0, 2).forEach(function (id) { var p = ps.pets[id]; if (p) pets.push({ id: id, skin: str(p.skin || 'base', 16), level: NaiwaPets.level(p.exp | 0) | 0 }); });
    } catch (e) {}
    var ex = expCard();
    return { look: { outfit: look.outfit, hat: look.hat, trail: look.trail, couture: look.couture, chroma: look.variant, bubble: look.bubble }, decor: decor, pets: pets, card: ex, power: ex ? ex.power : 0 };
  }

  // ---------------------------------------------------------------- 画名片（HTML 字符串；样式在 social.css 的 .sc-card / [data-card-skin]）
  function titleOf(id) { var t = find(CFG.titles, id); return t || CFG.titles[0]; }
  function petName(id) { try { var s = NaiwaPets.species(id); return s ? s.name : id; } catch (e) { return id; } }
  function render(p, opt) {
    opt = opt || {};
    var t = titleOf(p.title), skin = find(CFG.cards, p.card) ? p.card : 'cream';
    var lv = p.level ? '<span class="sc-bond">' + esc(p.level.name) + '</span>' : '';
    var rows = [];
    rows.push('<span><i>探险战力</i><b>' + (p.power | 0) + '</b></span>');
    rows.push('<span><i>公会</i><b>' + (p.guild ? esc(p.guild.name) : '暂无') + '</b></span>');
    if (opt.pets != null) rows.push('<span><i>宠物</i><b>' + (opt.pets | 0) + '</b></span>');
    else if (p.friends != null && opt.friends) rows.push('<span><i>好友</i><b>' + (p.friends | 0) + '</b></span>');
    return '<div class="sc-card' + (opt.small ? ' sc-small' : '') + '" data-card-skin="' + skin + '">' +
      '<i class="sc-deco" aria-hidden="true"></i>' +
      '<div class="sc-top"><img class="sc-ava" alt="" src="' + emoteUrl(p.avatar) + '">' +
      '<div class="sc-id"><b class="sc-name">' + esc(p.name) + '</b>' +
      '<span class="sc-title r-' + t.rarity + '">' + esc(t.name) + '</span>' + lv +
      '<small>ID ' + esc(p.uid) + (p.online != null ? (p.online ? ' · <em class="on">在线</em>' : ' · 离线') : '') + '</small></div></div>' +
      (p.sign ? '<p class="sc-sign">' + esc(p.sign) + '</p>' : '<p class="sc-sign sc-empty">这个人很懒，什么都没写～</p>') +
      '<div class="sc-stats">' + rows.join('') + '</div></div>';
  }
  function renderExp(c) {
    if (!c) return '';
    var W = c.build.weapon, S = c.build.stats, wn = { staff: '星糖杖', hammer: '饼干锤', blades: '薄荷双刃' }[W.id] || '未出发';
    try { var ws = (window.NAIWA_EXP_CONFIG || {}).weapons || []; var w = find(ws, W.id); if (w) wn = w.name; } catch (e) {}
    var pet = c.pets.main ? petName(c.pets.main.id) + ' Lv.' + c.pets.main.level : '没带';
    return '<div class="sc-exp"><div class="sc-exp-h"><b>探险战力名片</b><span>' + (c.power | 0) + '</span></div>' +
      '<div class="sc-exp-g">' +
      '<span><i>武器</i><b>' + esc(wn) + (W.id ? ' +' + W.level : '') + '</b></span>' +
      '<span><i>生命</i><b>' + Math.round(S.hp) + '</b></span>' +
      '<span><i>攻击</i><b>×' + S.atk.toFixed(2) + '</b></span>' +
      '<span><i>暴击</i><b>' + Math.round(S.crit * 100) + '%</b></span>' +
      '<span><i>出战宠物</i><b>' + esc(pet) + '</b></span>' +
      '<span><i>撤离 / 出发</i><b>' + c.record.wins + ' / ' + c.record.runs + '</b></span>' +
      '</div></div>';
  }

  window.NaiwaSocialCard = {
    version: '0.1.0', base: BASE, emoteUrl: emoteUrl, esc: esc,
    exp: expCard, validateExp: validateExp, encodeExp: encodeExp, decodeExp: decodeExp, power: power, fallbackExp: fallbackExp,
    mine: mine, validate: validate, encode: encode, decode: decode, snapshot: snapshot, render: render, renderExp: renderExp, titleOf: titleOf, petName: petName
  };
})();
