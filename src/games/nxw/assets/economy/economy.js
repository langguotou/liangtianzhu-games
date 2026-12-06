/* 奶蛙小窝 0.10.187 · NaiwaEconomy：商业化经济的规则核心（没有界面，界面在 monetize.js / wish.js / nest.js / exp-forge.js / guild.js）
 *
 * 存档：本机 naiwa-nest-v1 的 eco 字段（同一个键，v 仍是 1）。原存档 nailong-mobile-v2 只通过原字段改：饼干 cookies（= 暖暖金币）、星砂 starSand、
 *       原衣柜 outfitOwned / cosmeticOwned。银星铃券就是以前的流星券（wish.tickets），星辉碎晶仍是 wish.shards。
 * 写入口：E.tx(fn(eco, nest, data)) → NaiwaNestStore.tx，原存档、小窝存档、经济一起成功或一起退回；奖励按收据 / 交易号只发一次。
 * 宠物零食、神装宝箱打开这些跨存档的东西：先记在 eco（owed / inv），再各自入库，失败下次自动补。
 *
 * eco = { mig, dia, gold, crown, crystal, opera, blank, fubag, inv:{g:*}, owed:[], pool:{forest:{total}, supreme:{total, ms:{}}},
 *         week:{k, gold, shop:{}}, cards:{moon:{until, claimed}, star:{…}}, set:{speed2, autopick}, pass:{s, xp, prem, cf:{}, cp:{}, keys:{}, keyOrder:[], day, mini},
 *         deals:{active:{id, until, ctx}, last:{}}, tx:{}, txOrder:[], first:{}, once:{}, news:[], stats:{rmb, buys} }
 */
(function () {
  'use strict';
  if (window.NaiwaEconomy) return;
  var C = window.NaiwaEconomyConfig, S = window.NaiwaNestStore, NC = window.NaiwaNestConfig;
  if (!C || !S) return;
  var H = function () { return window.NaiwaHost; };
  var listeners = [];
  function emit(why, data) { listeners.slice().forEach(function (fn) { try { fn(why, data); } catch (e) {} }); }
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function int(v) { v = Math.floor(+v || 0); return v > 0 ? v : 0; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function day() { var h = H(); return h && h.day ? h.day() : new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
  function addDays(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  function weekKey(d) { var t = Date.parse((d || day()) + 'T00:00:00Z'), wd = (new Date(t).getUTCDay() + 6) % 7; return new Date(t - wd * 86400000).toISOString().slice(0, 10); }

  // ================================================================ 状态
  function blank() {
    return { mig: 0, dia: 0, gold: 0, crown: 0, crystal: 0, opera: 0, blank: 0, fubag: 0, inv: {}, owed: [],
      pool: { forest: { total: 0 }, supreme: { total: 0, ms: {} } }, week: { k: '', gold: 0, shop: {} },
      cards: { moon: null, star: null }, set: { speed2: true, autopick: true },
      pass: { s: C.pass.season, v: C.pass.v || 1, xp: 0, prem: false, cf: {}, cp: {}, keys: {}, keyOrder: [], day: '', mini: 0, cap: {}, task: null },
      piggy: { dia: 0, broke: 0, keys: [] }, fund: { on: 0, claimed: {} },
      deals: { active: null, last: {} }, tx: {}, txOrder: [], first: {}, once: {}, news: [], stats: { rmb: 0, buys: 0 } };
  }
  function ensure(nst) {
    var b = blank(), e = nst.eco;
    if (!e || typeof e !== 'object' || Array.isArray(e)) e = nst.eco = b;
    for (var k in b) if (e[k] === undefined || e[k] === null && b[k] !== null) e[k] = b[k];
    ['dia', 'gold', 'crown', 'crystal', 'opera', 'blank', 'fubag'].forEach(function (k) { e[k] = int(e[k]); });
    if (!Array.isArray(e.owed)) e.owed = [];
    if (!e.pool.forest) e.pool.forest = { total: 0 };
    if (!e.pool.supreme) e.pool.supreme = { total: 0, ms: {} };
    if (!e.pool.supreme.ms) e.pool.supreme.ms = {};
    if (!Array.isArray(e.txOrder)) e.txOrder = [];
    if (!Array.isArray(e.news)) e.news = [];
    if (!e.pass || e.pass.s !== C.pass.season) e.pass = b.pass;      // 新赛季：经验和领取清零（高级通行证每季单独买）
    ['cf', 'cp', 'keys'].forEach(function (k) { if (!e.pass[k] || typeof e.pass[k] !== 'object') e.pass[k] = {}; });
    if (!Array.isArray(e.pass.keyOrder)) e.pass.keyOrder = [];
    if (!e.piggy || typeof e.piggy !== 'object') e.piggy = b.piggy; if (!Array.isArray(e.piggy.keys)) e.piggy.keys = [];
    if (!e.fund || typeof e.fund !== 'object') e.fund = b.fund; if (!e.fund.claimed || typeof e.fund.claimed !== 'object') e.fund.claimed = {};
    // 0.10.204 通行证拉长（30 级 × 100 → 50 级 × 120）：经验原样保留；以前领过的那段经验对应的新等级记为已领，不重复发
    if ((e.pass.v | 0) < (C.pass.v || 1)) {
      var oldTop = 0; Object.keys(e.pass.cf).concat(Object.keys(e.pass.cp)).forEach(function (k) { oldTop = Math.max(oldTop, int(k)); });
      var paidXp = oldTop * 100, cf2 = {}, cp2 = {};
      for (var lv2 = 1; lv2 * C.pass.xpPer <= paidXp && lv2 <= C.pass.levels; lv2++) { cf2[lv2] = 1; if (e.pass.prem) cp2[lv2] = 1; }
      e.pass.cf = cf2; e.pass.cp = cp2; e.pass.v = C.pass.v; e.pass.migFrom = oldTop;
    }
    if (!e.pass.cap || typeof e.pass.cap !== 'object') e.pass.cap = {};
    // 0.10.188 每日特惠：北京时间换日清零
    if (!e.daily || typeof e.daily !== 'object' || e.daily.day !== day()) e.daily = { day: day(), got: {} };
    if (!e.daily.got || typeof e.daily.got !== 'object') e.daily.got = {};
    var wk = weekKey();
    if (e.week.k !== wk) e.week = { k: wk, gold: 0, shop: {} };
    // 旧档迁移（一次）：旧流星券原样当银星铃券；旧祈福保底进度换成星冕碎晶
    if (!e.mig) {
      var w = nst.wish || {}, pity = int(w.pity);
      e.crown += pity * C.migrate.pityToCrown;
      e.migNote = { pity: pity, crown: pity * C.migrate.pityToCrown, tickets: int(w.tickets), at: Date.now() };
      if (nst.wish) nst.wish.pity = 0;
      e.mig = 1;
    }
    return e;
  }
  function eco() { return ensure(S.load()); }
  function tx(fn) { return S.tx(function (s, d) { return fn(ensure(s), s, d); }); }
  function patch(fn) { return S.patch(function (s) { fn(ensure(s), s); }); }

  function wallet() {
    var e = eco(), w = S.wallet();
    return { cookies: w.cookies, sand: w.sand, dia: e.dia, silver: w.tickets, gold: e.gold, crown: e.crown, crystal: e.crystal, opera: e.opera, blank: e.blank, fubag: e.fubag, shards: w.shards };
  }

  // ================================================================ 物品目录（新物品）
  var SNACK = { biscuit: '奶香小饼', gummy: '草莓软糖', lolly: '彩虹棒棒糖' };
  var BOX = { box0: ['青芽神装宝箱', 'R', 0], box1: ['晴空神装宝箱', 'R', 1], box2: ['星紫神装宝箱', 'SR', 2], box3: ['香槟金神装宝箱', 'SR', 3] };
  function parse(id) { var m = /^p:([a-z]+)\*(\d+)$/.exec(id || ''); return m ? { snack: m[1], n: +m[2] } : null; }
  function info(id) {
    if (!id) return null;
    var p = parse(id);
    if (p) return { id: id, kind: 'snack', name: (SNACK[p.snack] || p.snack) + ' ×' + p.n, rarity: p.snack === 'lolly' ? 'SR' : 'R', tip: '宠物升星零食：喂给任意一只宠物，加亲密度', snack: p.snack, n: p.n };
    if (id === 'x:crystal') return { id: id, kind: 'crystal', name: '至臻星冕水晶', rarity: 'X', tip: '唤醒星月守夜人：第一颗唤醒星穹占星王子，第二颗唤醒圣洁欧泊白金' };
    if (id === 'e:blank') return { id: id, kind: 'blank', name: '星辰神铸胚', rarity: 'SR', tip: '铁匠铺突破材料：星紫 → 香槟金要 1 个，香槟金 → 欧泊要 2 个' };
    if (id === 'e:opera') return { id: id, kind: 'opera', name: '歌剧红·炫彩觉醒石', rarity: 'SR', tip: '唤醒星月守夜人第二阶「歌剧红丝绒国王」（需先有第一阶）' };
    if (id === 'e:stardust') return { id: id, kind: 'stardust', name: '星河步尘', rarity: 'SR', tip: '小窝特效：奶蛙走过的地方留下一串会闪的星尘脚印' };
    if (id === 'g:tri') return { id: id, kind: 'chest', chest: 'tri', name: '三合一神装宝箱', rarity: 'R', tip: '打开得到同一部位的 3 件晴空蓝神装，正好合成一件星紫' };
    if (id === 'g:pick3') return { id: id, kind: 'chest', chest: 'pick3', name: '自选香槟金神装', rarity: 'SR', tip: '打开时自己挑部位，得到一件香槟金神装（带 2 条机制词条）' };
    var bx = /^g:(box\d)$/.exec(id); if (bx && BOX[bx[1]]) return { id: id, kind: 'chest', chest: bx[1], tier: BOX[bx[1]][2], name: BOX[bx[1]][0], rarity: BOX[bx[1]][1], tip: '打开得到一件随机部位的' + ['青芽绿', '晴空蓝', '星紫', '香槟金'][BOX[bx[1]][2]] + '神装' };
    var r = S.info(id);
    return r;
  }
  function rarityOf(id) { var i = info(id); return i ? i.rarity : 'R'; }

  // ================================================================ 图标（SVG，按需拼；不用外部图片，保证 WebGL1 / 离线都能显示）
  var uid = 0;
  function gid(p) { return p + (++uid); }
  function ico(kind, size, extra) {
    var s = size || 22, a = 'class="eco-ic eco-' + kind + (extra ? ' ' + extra : '') + '" width="' + s + '" height="' + s + '" viewBox="0 0 32 32" aria-hidden="true"';
    var g1 = gid('eg'), g2 = gid('eg');
    switch (kind) {
      case 'dia':   // 虹彩星钻：欧泊色多面宝石
        return '<svg ' + a + '><defs><linearGradient id="' + g1 + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff4fb"/><stop offset=".3" stop-color="#ffc6e4"/><stop offset=".55" stop-color="#bfe6ff"/><stop offset=".8" stop-color="#d9c6ff"/><stop offset="1" stop-color="#ffe7a8"/></linearGradient>' +
          '<radialGradient id="' + g2 + '" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
          '<path d="M9 5h14l6 8-13 15L3 13z" fill="url(#' + g1 + ')" stroke="#7b5aa6" stroke-width="1.6" stroke-linejoin="round"/>' +
          '<path d="M3 13h26M9 5l4 8 3 15M23 5l-4 8-3 15M13 13l3-8 3 8" fill="none" stroke="#7b5aa6" stroke-width="1" opacity=".55"/>' +
          '<path d="M9 5h14l6 8-13 15L3 13z" fill="url(#' + g2 + ')"/><path d="M24.5 2.5l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" fill="#fff"/></svg>';
      case 'silver': case 'gold': {   // 星铃券
        var gold = kind === 'gold', c1 = gold ? '#fff3c4' : '#f4f8ff', c2 = gold ? '#f0c25a' : '#b9c8e6', ink = gold ? '#8a5a12' : '#56658c';
        return '<svg ' + a + '><defs><linearGradient id="' + g1 + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs>' +
          '<path d="M3 9h26v4.5a2.6 2.6 0 0 0 0 5.2V23H3v-4.3a2.6 2.6 0 0 0 0-5.2z" fill="url(#' + g1 + ')" stroke="' + ink + '" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<path d="M10.5 10v12" stroke="' + ink + '" stroke-width="1" stroke-dasharray="1.6 1.6" opacity=".6"/>' +
          '<path d="M19 11.2c-2.7 0-3.8 2-3.8 4.6l-1.3 2.4h10.2l-1.3-2.4c0-2.6-1.1-4.6-3.8-4.6z" fill="' + (gold ? '#fff8df' : '#fff') + '" stroke="' + ink + '" stroke-width="1.2" stroke-linejoin="round"/><circle cx="19" cy="19.6" r="1.1" fill="' + ink + '"/>' +
          (gold ? '<path d="M26.6 4.2l.6 1.3 1.3.6-1.3.6-.6 1.3-.6-1.3-1.3-.6 1.3-.6z" fill="#ffd76a"/>' : '') + '</svg>';
      }
      case 'crown':   // 星冕碎晶
        return '<svg ' + a + '><defs><linearGradient id="' + g1 + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d6"/><stop offset=".55" stop-color="#ffd27a"/><stop offset="1" stop-color="#f08fb8"/></linearGradient></defs>' +
          '<path d="M16 3l5 8-5 18-5-18z" fill="url(#' + g1 + ')" stroke="#8a5a2a" stroke-width="1.4" stroke-linejoin="round"/><path d="M11 11h10M16 3v26" stroke="#8a5a2a" stroke-width=".9" opacity=".5"/>' +
          '<path d="M6 14l3-2 1 4zM26 14l-3-2-1 4z" fill="#ffe3a0" stroke="#8a5a2a" stroke-width="1"/><path d="M13 6l3-2.5L19 6" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></svg>';
      case 'crystal':   // 至臻星冕水晶：顶着小星冕的长六棱晶
        return '<svg ' + a + '><defs><linearGradient id="' + g1 + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#ffe6a6"/><stop offset=".65" stop-color="#ffc4e2"/><stop offset="1" stop-color="#b8dcff"/></linearGradient></defs>' +
          '<path d="M16 6l6 6v10l-6 7-6-7V12z" fill="url(#' + g1 + ')" stroke="#7a5420" stroke-width="1.5" stroke-linejoin="round"/><path d="M16 6v23M10 12l6 4 6-4M10 22l6-6 6 6" fill="none" stroke="#7a5420" stroke-width=".9" opacity=".45"/>' +
          '<path d="M11.5 5.5l1.6-3 2.9 2 2.9-2 1.6 3" fill="#ffd76a" stroke="#7a5420" stroke-width="1.1" stroke-linejoin="round"/><path d="M5 9l.6 1.4L7 11l-1.4.6L5 13l-.6-1.4L3 11l1.4-.6zM27 18l.5 1.1 1.1.5-1.1.5-.5 1.1-.5-1.1-1.1-.5 1.1-.5z" fill="#fff6c8"/></svg>';
      case 'opera':
        return '<svg ' + a + '><defs><radialGradient id="' + g1 + '" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#ffd0da"/><stop offset=".45" stop-color="#d23a5c"/><stop offset="1" stop-color="#5e0f24"/></radialGradient></defs>' +
          '<path d="M16 3l11 9-11 17L5 12z" fill="url(#' + g1 + ')" stroke="#e2b765" stroke-width="1.8" stroke-linejoin="round"/><path d="M5 12h22M11 12l5 17 5-17-5-9z" fill="none" stroke="#f4d28c" stroke-width=".9" opacity=".7"/><path d="M10.5 9.5c2-2 4-2.2 6-1" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>';
      case 'blank':   // 星辰神铸胚：发光的锭
        return '<svg ' + a + '><defs><linearGradient id="' + g1 + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c4"/><stop offset=".5" stop-color="#e9b6ff"/><stop offset="1" stop-color="#8a5cd6"/></linearGradient><radialGradient id="' + g2 + '"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".9"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient></defs>' +
          '<circle cx="16" cy="17" r="14" fill="url(#' + g2 + ')"/><path d="M6 21l4-9h12l4 9z" fill="url(#' + g1 + ')" stroke="#4e3478" stroke-width="1.5" stroke-linejoin="round"/><path d="M6 21h20v3H6z" fill="#7d55c4" stroke="#4e3478" stroke-width="1.5"/>' +
          '<path d="M16 13.5l1 2.2 2.3.4-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.4z" fill="#fff8d8"/></svg>';
      case 'fubag':
        return '<svg ' + a + '><defs><linearGradient id="' + g1 + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a8a"/><stop offset="1" stop-color="#d2364a"/></linearGradient></defs>' +
          '<path d="M10 10c-5 4-6 10-4 14 2 3.5 18 3.5 20 0 2-4 1-10-4-14z" fill="url(#' + g1 + ')" stroke="#7a1a24" stroke-width="1.5"/><path d="M10 10l2-5h8l2 5z" fill="#ff9d9d" stroke="#7a1a24" stroke-width="1.5" stroke-linejoin="round"/>' +
          '<path d="M9 10.5h14" stroke="#ffd76a" stroke-width="2.4" stroke-linecap="round"/><circle cx="16" cy="18.5" r="4.2" fill="#ffd76a" stroke="#7a1a24" stroke-width="1.2"/><path d="M16 16.2v4.6M13.8 18.5h4.4" stroke="#7a1a24" stroke-width="1.2"/></svg>';
      case 'sand': return '<img class="eco-ic eco-sand" width="' + s + '" height="' + s + '" src="./star-sand.svg" alt="" aria-hidden="true">';
      case 'cookies': return '<svg ' + a + '><circle cx="16" cy="16" r="12" fill="#e7b46c" stroke="#b98245" stroke-width="1.8"/><circle cx="12" cy="12.5" r="1.7" fill="#7a4e2c"/><circle cx="19.5" cy="11" r="1.4" fill="#7a4e2c"/><circle cx="20" cy="18.6" r="1.8" fill="#7a4e2c"/><circle cx="12.6" cy="20" r="1.3" fill="#7a4e2c"/></svg>';
      case 'shards': return '<svg ' + a + '><path d="M16 3.5l8.5 8.2L16 28.5 7.5 11.7z" fill="#cfe6ff" stroke="#4a6a9a" stroke-width="1.5" stroke-linejoin="round"/><path d="M7.5 11.7h17M16 3.5l-3.4 8.2L16 28.5l3.4-16.8z" fill="none" stroke="#4a6a9a" stroke-width="1"/></svg>';
      case 'stardust': return '<svg ' + a + '><path d="M7 24c3-1 4-4 7-4s4 3 7 2" stroke="#c9b8ff" stroke-width="2" fill="none" stroke-linecap="round" stroke-dasharray="1 3"/>' +
        '<path d="M22 6l1.3 3 3 1.3-3 1.3-1.3 3-1.3-3-3-1.3 3-1.3z" fill="#ffe08a" stroke="#8a6326" stroke-width="1"/><path d="M11 12l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9z" fill="#bfe3ff"/><circle cx="25" cy="21" r="1.4" fill="#ffd1e6"/><circle cx="5" cy="17" r="1" fill="#fff"/></svg>';
      case 'snack': return '<svg ' + a + '><circle cx="16" cy="16" r="11" fill="#ffd6e3" stroke="#b05a76" stroke-width="1.6"/><path d="M16 5v22" stroke="#fff" stroke-width="3" opacity=".7"/><path d="M8 11c4 2 12 2 16 0M8 21c4-2 12-2 16 0" stroke="#ff8fb2" stroke-width="2" fill="none"/></svg>';
      default: return '';
    }
  }
  // 神装宝箱：按品质上色的小宝箱
  var TIER_COL = [['#c9f0b3', '#6fbf5a'], ['#cfe6ff', '#5f9de8'], ['#e6d4ff', '#9b6fe0'], ['#fff0c2', '#e0a93a'], ['#ffe6f3', '#c78bd6']];
  function chestSvg(t, size, tri) {
    var c = TIER_COL[t] || TIER_COL[0], g1 = gid('eg'), s = size || 40;
    var body = '<path d="M6 16h28v15a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="url(#' + g1 + ')" stroke="#5b3f2b" stroke-width="2"/>' +
      '<path d="M6 16c0-6 4-9 14-9s14 3 14 9z" fill="' + c[0] + '" stroke="#5b3f2b" stroke-width="2" stroke-linejoin="round"/><path d="M6 16h28" stroke="#5b3f2b" stroke-width="2"/>' +
      '<rect x="17" y="14" width="6" height="8" rx="1.5" fill="#ffd76a" stroke="#5b3f2b" stroke-width="1.6"/><path d="M11 10c2-1.6 5-2 8-2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/>';
    if (tri) body += '<text x="31" y="12" font-size="9" font-weight="900" fill="#fff" stroke="#5b3f2b" stroke-width="2.4" paint-order="stroke" text-anchor="middle">×3</text>';
    return '<svg class="eco-ic eco-chest t' + t + '" width="' + s + '" height="' + s + '" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="' + g1 + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient></defs>' + body + '</svg>';
  }
  function art(id, size) {
    var i = info(id); if (!i) return '';
    var s = size || 44;
    if (i.kind === 'crystal') return ico('crystal', s);
    if (i.kind === 'blank') return ico('blank', s);
    if (i.kind === 'opera') return ico('opera', s);
    if (i.kind === 'stardust') return ico('stardust', s);
    if (i.kind === 'snack') return ico('snack', s);
    if (i.kind === 'chest') return chestSvg(i.chest === 'tri' ? 1 : i.chest === 'pick3' ? 3 : i.tier, s, i.chest === 'tri');
    return null;    // 交给原来的 itemArt（衣服 / 气泡 / 软装 / 典藏）
  }

  // ================================================================ 星砂（不够时可用星钻按 1:10 补，星砂不能换星钻）
  function sandPlan(n, w) {
    n = int(n); w = w || wallet();
    if (w.sand >= n) return { ok: true, sand: n, dia: 0 };
    var short = n - w.sand, dia = Math.ceil(short / C.diaPerSand);
    if (w.dia >= dia) return { ok: true, sand: Math.max(0, n - dia * C.diaPerSand), dia: dia, short: short };
    return { ok: false, sand: w.sand, dia: dia, short: short };
  }
  // 在事务里扣（plan 由 sandPlan 先算好，再核对一次）
  function takeSand(plan, e, d) {
    if ((d.starSand | 0) < plan.sand || e.dia < plan.dia) return false;
    d.starSand = (d.starSand | 0) - plan.sand; e.dia -= plan.dia;
    return true;
  }

  // ================================================================ 发放（只在事务里调用）
  function grantList(list, e, s, d, key, out) {
    out = out || { items: [], awaken: [] };
    (list || []).forEach(function (row, i) {
      var id = row[0], n = row[1] == null ? 1 : row[1];
      grantOne(id, n, e, s, d, key + ':' + i, out);
    });
    return out;
  }
  function grantOne(id, n, e, s, d, key, out) {
    n = n == null ? 1 : n;
    var h = H();
    if (id === 'silver') { s.wish.tickets = int(s.wish.tickets) + n; }
    else if (id === 'gold') e.gold += n;
    else if (id === 'dia') e.dia += n;
    else if (id === 'crown') e.crown += n;
    else if (id === 'blank' || id === 'e:blank') e.blank += n;
    else if (id === 'opera' || id === 'e:opera') e.opera += n;
    else if (id === 'fubag') e.fubag += n;
    else if (id === 'shards') s.wish.shards = int(s.wish.shards) + n;
    else if (id === 'sand') { var g = window.NaiwaSand ? NaiwaSand.exempt(function () { return h.grant(0, n); }) : h.grant(0, n); if (g && g.stars < n) d.starSand = (d.starSand | 0) + (n - g.stars); }   // 0.10.203 付费 / 特权发的星砂不过节奏管家
    else if (id === 'cookies') { var g2 = window.NaiwaSand ? NaiwaSand.exempt(function () { return h.grant(n, 0); }) : h.grant(n, 0); if (g2 && g2.cookies < n) d.cookies = (d.cookies | 0) + (n - g2.cookies); }
    else if (id === 'x:crystal') { for (var k = 0; k < n; k++) { var aw = applyCrystal(e, s); out.awaken.push(aw); if (aw.tier) news(e, aw); e.fubag++; } }
    else if (/^g:/.test(id)) e.inv[id] = int(e.inv[id]) + n;
    else if (/^p:/.test(id)) { var p = parse(id); if (p) e.owed.push({ k: 'snack', id: p.snack, n: p.n * n, key: key }); }
    else {
      for (var j = 0; j < n; j++) { var r = S.grant(id); out.items.push({ id: id, got: r }); }
      return out;
    }
    out.items.push({ id: id, n: n, got: 'item' });
    return out;
  }
  // 至臻星冕水晶：没有第一阶 → 唤醒星穹；有第一阶没第三阶 → 唤醒欧泊；都有了就收着（以后的新典藏用）
  function applyCrystal(e, s) {
    if (!S.owned('c:astral')) { S.grant('c:astral'); S.grant('b:astral-sapphire'); return { tier: 1, chroma: 'prince', name: C.tiers[0].name }; }
    if (!S.owned('k:opal')) { S.grant('k:opal'); S.grant('b:astral-opal'); return { tier: 3, chroma: 'opal', name: C.tiers[2].name }; }
    e.crystal++;
    return { tier: 0, kept: true };
  }
  function news(e, aw) {
    var nm = (window.NaiwaSocialStore && NaiwaSocialStore.load && NaiwaSocialStore.load().name) || '我';
    e.news.unshift({ t: Date.now(), text: nm + ' 唤醒了星月守夜人 · ' + aw.name + '！', tier: aw.tier });
    e.news.length = Math.min(e.news.length, 10);
  }
  // 歌剧红：第一阶 + 觉醒石
  function awakenOpera() {
    if (S.owned('k:opera')) return { ok: false, why: 'owned' };
    if (!S.owned('c:astral')) return { ok: false, why: 'tier1' };
    var r = tx(function (e) {
      if (e.opera < 1) return { ok: false, why: 'stone' };
      e.opera--; S.grant('k:opera'); S.grant('b:astral-crimson');
      var aw = { tier: 2, chroma: 'opera', name: C.tiers[1].name }; news(e, aw);
      return { ok: true, awaken: aw };
    });
    if (r.ok) { emit('awaken', r.awaken); settle(); }
    return r;
  }
  function tier(n) { return n === 1 ? S.owned('c:astral') : n === 2 ? S.owned('c:astral') && S.owned('k:opera') : n === 3 ? S.owned('c:astral') && S.owned('k:opal') : false; }

  // ================================================================ 奖池（纯函数部分给检查脚本用）
  function pool(id) { return C.pools[id]; }
  function rollTier(P, rng) {
    var x = rng(), acc = 0, order = ['X', 'SSR', 'SR', 'R'];
    for (var i = 0; i < order.length; i++) { var t = order[i]; if (P.rates[t] == null) continue; acc += P.rates[t]; if (x < acc) return t; }
    return 'R';
  }
  function pickW(rows, rng) { var x = rng(), acc = 0; for (var i = 0; i < rows.length; i++) { acc += rows[i][1]; if (x < acc) return rows[i][0]; } return rows[rows.length - 1][0]; }
  function crownDrop(rng) { return pickW(C.pools.supreme.crownDrop, rng); }
  function payInfo(pid, n, w) {
    var P = pool(pid), c = n === 10 ? P.cost.ten : P.cost.single; w = w || wallet();
    if (pid === 'forest') {
      if (n === 10 && P.starterTen && !S.load().wish.starterUsed) return { ok: true, how: 'free', label: '首次十连免费' };
      if (w.silver >= c.silver) return { ok: true, how: 'silver', n: c.silver, label: c.silver + ' 银星铃券' };
      var sp = sandPlan(c.sand, w);
      if (sp.ok) return { ok: true, how: 'sand', sand: sp.sand, dia: sp.dia, label: c.sand + ' 星砂' + (sp.dia ? '（星钻补 ' + sp.dia + '）' : '') };
      return { ok: false, how: '', label: c.silver + ' 银星铃 / ' + c.sand + ' 星砂', need: 'sand' };
    }
    if (w.gold >= c.gold) return { ok: true, how: 'gold', n: c.gold, label: c.gold + ' 金星铃券' };
    if (w.dia >= c.dia) return { ok: true, how: 'dia', dia: c.dia, label: c.dia + ' 星钻' };
    return { ok: false, how: '', label: c.gold + ' 金星铃 / ' + c.dia + ' 星钻', need: 'dia', short: c.dia - w.dia };
  }
  var forced = null;     // 本机调试：下一抽直接出这一档
  // 一次算好、发放、保存；opt.diaOk = 玩家已确认用星钻补星砂
  function pull(pid, n, opt) {
    opt = opt || {};
    if (window.__NAIWA_WEB_EDITION__ && pid === 'supreme') return { ok: false, why: 'web-233-only' };
    if (n !== 1 && n !== 10) return { ok: false, why: 'bad-count' };
    var P = pool(pid); if (!P) return { ok: false, why: 'bad-pool' };
    var how = payInfo(pid, n);
    if (!how.ok) return { ok: false, why: 'money', pay: how };
    if (how.how === 'sand' && how.dia > 0 && !opt.diaOk) return { ok: false, why: 'needDia', pay: how };
    var rng = opt.rng || Math.random;
    var r = tx(function (e, s, d) {
      var c = n === 10 ? P.cost.ten : P.cost.single, w = s.wish;
      if (how.how === 'free') w.starterUsed = true;
      else if (how.how === 'silver') { if (int(w.tickets) < c.silver) return { ok: false, why: 'money' }; w.tickets -= c.silver; }
      else if (how.how === 'sand') { if (!takeSand({ sand: how.sand, dia: how.dia }, e, d)) return { ok: false, why: 'money' }; }
      else if (how.how === 'gold') { if (e.gold < c.gold) return { ok: false, why: 'money' }; e.gold -= c.gold; }
      else if (how.how === 'dia') { if (e.dia < c.dia) return { ok: false, why: 'money' }; e.dia -= c.dia; }
      var gotNow = {}, results = [], out = { items: [], awaken: [] }, crownSum = 0, key = 'pull:' + pid + ':' + Date.now().toString(36);
      for (var i = 0; i < n; i++) {
        var t = forced || rollTier(P, rng); forced = null;
        if (n === 10 && i === n - 1 && P.tenFloor && !results.some(function (x) { return x.rarity !== 'R'; }) && t === 'R') t = 'SR';
        var list = P.items[t] || P.items.R;
        // 0.10.189 SSR（星河三件）优先给还没拥有的；同一次十连里也不重复
        if (t === 'SSR' && P.ssrFresh) { var fresh = list.filter(function (q) { return !gotNow[q] && !S.owned(q); }); if (fresh.length) list = fresh; }
        var id = list[Math.floor(rng() * list.length)]; gotNow[id] = 1;
        var x = { id: id, rarity: t, pool: pid };
        var o2 = { items: [], awaken: [] };
        grantOne(id, 1, e, s, d, key + ':' + i, o2);
        x.got = o2.items.length ? o2.items[0].got : 'item';
        if (o2.awaken.length) { x.awaken = o2.awaken[0]; out.awaken.push(x.awaken); }
        if (x.got === 'dup') {
          if (pid === 'forest') { x.shards = P.shards[t] || 0; w.shards = int(w.shards) + x.shards; }
          else { x.dupCrown = (P.dupCrown || {})[t] || 0; e.crown += x.dupCrown; }
        }
        if (pid === 'supreme') { x.crown = crownDrop(rng); e.crown += x.crown; crownSum += x.crown + (x.dupCrown || 0); }
        results.push(x);
      }
      e.pool[pid].total = int(e.pool[pid].total) + n;
      w.total = int(w.total) + n;
      var tnow = Date.now();
      results.forEach(function (x) { w.history.unshift({ t: tnow, id: x.id, r: x.rarity, g: x.got, s: x.shards || 0, c: (x.crown || 0) + (x.dupCrown || 0), p: pid === 'forest' ? 'f' : 's' }); });
      w.history.length = Math.min(w.history.length, 80);
      w.last = { t: tnow, n: n, pay: how.how, pool: pid };
      return { ok: true, results: results, pay: how.how, crown: crownSum, awaken: out.awaken };
    });
    if (r.ok) { settle(); emit('pull', r); if (r.awaken && r.awaken.some(function (a) { return a.tier; })) emit('awaken', r.awaken.filter(function (a) { return a.tier; })[0]); checkDeals(); }
    return r;
  }
  function milestones() {
    var e = eco(), P = C.pools.supreme, tot = e.pool.supreme.total;
    return P.milestones.map(function (m) { return { at: m.at, name: m.name, items: m.items, crown: m.crown, reached: tot >= m.at, claimed: !!e.pool.supreme.ms[m.at] }; });
  }
  function claimMilestone(at) {
    var m = find(C.pools.supreme.milestones.map(function (q) { q.id = q.at; return q; }), at); if (!m) return { ok: false };
    var r = tx(function (e, s, d) {
      if (e.pool.supreme.total < m.at) return { ok: false, why: 'early' };
      if (e.pool.supreme.ms[m.at]) return { ok: false, why: 'dup' };
      e.pool.supreme.ms[m.at] = Date.now();
      var out = { items: [], awaken: [] };
      m.items.forEach(function (id, i) {
        var o = { items: [], awaken: [] }; grantOne(id, 1, e, s, d, 'ms:' + m.at + ':' + i, o);
        if (o.items[0] && o.items[0].got === 'dup') { e.crown += 30; out.items.push({ id: 'crown', n: 30, got: 'item', from: id }); } else out.items = out.items.concat(o.items);
      });
      e.crown += m.crown; out.items.push({ id: 'crown', n: m.crown, got: 'item' });
      return { ok: true, got: out.items };
    });
    if (r.ok) { settle(); emit('change'); }
    return r;
  }
  // 星冕兑换坊 / 星辉兑换坊
  function crownBuy(id) {
    var it = find(C.crownShop, id); if (!it) return { ok: false };
    if (it.give === 'e:opera' && (S.owned('k:opera') || eco().opera > 0)) return { ok: false, why: 'owned' };
    var r = tx(function (e, s, d) {
      if (it.give === 'e:opera' && (S.owned('k:opera') || e.opera > 0)) return { ok: false, why: 'owned' };
      if (e.crown < it.price) return { ok: false, why: 'poor' };
      if (it.week && int(e.week.shop['c:' + id]) >= it.week) return { ok: false, why: 'limit' };
      e.crown -= it.price; if (it.week) e.week.shop['c:' + id] = int(e.week.shop['c:' + id]) + 1;
      var out = { items: [], awaken: [] }; grantOne(it.give, 1, e, s, d, 'cs:' + id + ':' + Date.now(), out);
      return { ok: true, awaken: out.awaken[0] || null, give: it.give };
    });
    if (r.ok) { settle(); emit('change'); if (r.awaken && r.awaken.tier) emit('awaken', r.awaken); }
    return r;
  }
  function shardBuy(id) {
    var it = find(C.shardShop, id); if (!it) return { ok: false };
    if (/^[obdc]:/.test(id) && S.owned(id)) return { ok: false, why: 'owned' };
    var r = tx(function (e, s, d) {
      if (int(s.wish.shards) < it.price) return { ok: false, why: 'poor' };
      if (it.week && int(e.week.shop['s:' + id]) >= it.week) return { ok: false, why: 'limit' };
      s.wish.shards -= it.price; if (it.week) e.week.shop['s:' + id] = int(e.week.shop['s:' + id]) + 1;
      grantOne(id, 1, e, s, d, 'ss:' + id + ':' + Date.now(), { items: [], awaken: [] });
      return { ok: true };
    });
    if (r.ok) { settle(); emit('change'); }
    return r;
  }
  // 每周 600 星砂换 1 张金星铃券（最多 2 张）
  function weeklyGold(diaOk) {
    var W = C.weekly.goldForSand, e0 = eco();
    if (e0.week.gold >= W.max) return { ok: false, why: 'limit' };
    var plan = sandPlan(W.sand);
    if (!plan.ok) return { ok: false, why: 'poor', plan: plan };
    if (plan.dia && !diaOk) return { ok: false, why: 'needDia', plan: plan };
    var r = tx(function (e, s, d) {
      if (e.week.gold >= W.max) return { ok: false, why: 'limit' };
      if (!takeSand(plan, e, d)) return { ok: false, why: 'poor' };
      e.week.gold++; e.gold++;
      return { ok: true, left: W.max - e.week.gold };
    });
    if (r.ok) emit('change');
    return r;
  }
  // 通用：花星砂（可以星钻补）；label 只用来给界面显示
  function spendSand(n, why, diaOk) {
    var plan = sandPlan(n);
    if (!plan.ok) return { ok: false, why: 'poor', plan: plan };
    if (plan.dia && !diaOk) return { ok: false, why: 'needDia', plan: plan };
    var r = tx(function (e, s, d) { if (!takeSand(plan, e, d)) return { ok: false, why: 'poor' }; return { ok: true, plan: plan }; });
    if (r.ok) emit('change', { spend: why });
    return r;
  }
  function refundSand(plan) {
    return tx(function (e, s, d) { d.starSand = (d.starSand | 0) + plan.sand; e.dia += plan.dia; return { ok: true }; });
  }

  // ================================================================ 宠物零食 / 跨存档补发
  var settling = false;
  function settle() {
    if (settling) return; settling = true;
    try {
      var e = eco(); if (!e.owed.length) return;
      var P = window.NaiwaPets; if (!P || !P.creditItem) return;
      var done = [];
      e.owed.forEach(function (o) { if (o.k === 'snack') { var r = P.creditItem('snack', o.id, o.n, 'eco:' + o.key); if (r && r.ok) done.push(o.key); } });
      if (done.length) patch(function (e2) { e2.owed = e2.owed.filter(function (o) { return done.indexOf(o.key) < 0; }); });
    } finally { settling = false; }
  }

  // ================================================================ 神装宝箱（存在 eco.inv，在铁匠铺打开）
  function chests() { var e = eco(), o = {}; Object.keys(e.inv).forEach(function (k) { if (int(e.inv[k])) o[k] = int(e.inv[k]); }); return o; }
  function openChest(id, slot) {
    var FG = window.NaiwaExpGear && NaiwaExpGear.forge, PF = window.NaiwaExpProfile, i = info(id);
    if (!FG || !PF || !i || i.kind !== 'chest') return { ok: false, why: 'unready' };
    if (int(eco().inv[id]) < 1) return { ok: false, why: 'none' };
    var rec = PF.load(), made = [];
    if (i.chest === 'tri') { var sl = FG.SLOTS[Math.floor(Math.random() * FG.SLOTS.length)]; for (var k = 0; k < 3; k++) made.push(FG.add(rec, FG.make(sl, 1))); }
    else if (i.chest === 'pick3') made.push(FG.add(rec, FG.make(FG.SLOTS.indexOf(slot) >= 0 ? slot : FG.SLOTS[0], 3)));
    else made.push(FG.add(rec, FG.make(null, i.tier)));
    if (!PF.save(rec)) return { ok: false, why: 'save' };
    var r = tx(function (e) { if (int(e.inv[id]) < 1) return { ok: false, why: 'none' }; e.inv[id]--; if (!e.inv[id]) delete e.inv[id]; return { ok: true }; });
    if (!r.ok) {   // 扣宝箱失败：把刚放进去的神装拿出来
      var r2 = PF.load(), f = FG.ensure(r2); made.forEach(function (m) { delete f.items[m.id]; }); FG.ensure(r2); PF.save(r2);
      return r;
    }
    emit('change');
    return { ok: true, items: made };
  }

  // ================================================================ 铁匠铺：基础合成费（暖暖金币）+ 突破（星辰神铸胚）+ 词条重铸（星砂）
  function forgeCost(fromTier) { var F = C.forge; return { cookies: F.fee[fromTier] || 0, blank: F.blank[fromTier] || 0 }; }
  function forgePay(tiers) {
    var need = { cookies: 0, blank: 0 };
    tiers.forEach(function (t) { var c = forgeCost(t); need.cookies += c.cookies; need.blank += c.blank; });
    var r = tx(function (e, s, d) {
      if ((d.cookies | 0) < need.cookies) return { ok: false, why: 'cookies', need: need };
      if (e.blank < need.blank) return { ok: false, why: 'blank', need: need };
      d.cookies -= need.cookies; e.blank -= need.blank;
      return { ok: true, need: need };
    });
    if (!r.ok && r.why === 'blank') checkDeals({ smith: true });
    if (r.ok) emit('change');
    return r;
  }
  function forgeRefund(need) { return tx(function (e, s, d) { d.cookies = (d.cookies | 0) + need.cookies; e.blank += need.blank; return { ok: true }; }); }
  // 身上 / 仓库里有能突破的组、只差神铸胚
  function smithReady(rec) {
    var FG = window.NaiwaExpGear && NaiwaExpGear.forge; if (!FG || !rec) return false;
    var e = eco(), d = H() && H().data(); if (!d) return false;
    return FG.groups(rec).some(function (g) { var c = forgeCost(g.tier); return c.blank > 0 && e.blank < c.blank && (d.cookies | 0) >= c.cookies; });
  }

  // ================================================================ 特权卡
  function cardInfo(k) {
    var e = eco(), c = e.cards[k], p = find(C.products, 'naiwa.card.' + k), today = day();
    var left = c && c.until >= today ? Math.round((Date.parse(c.until) - Date.parse(today)) / 86400000) + 1 : 0;
    return { id: k, product: p, left: left, claimed: !!(c && c.claimed === today), on: left > 0 };
  }
  function perk(name) { return ['moon', 'star'].some(function (k) { var ci = cardInfo(k); return ci.on && ci.product.perks.indexOf(name) >= 0; }); }
  function claimCard(k) {
    var ci = cardInfo(k); if (!ci.on || ci.claimed) return { ok: false };
    var r = tx(function (e, s, d) {
      var c = e.cards[k]; if (!c || c.claimed === day()) return { ok: false, why: 'dup' };
      c.claimed = day();
      grantList([['sand', ci.product.daily.sand], ['silver', ci.product.daily.silver]], e, s, d, 'card:' + k + ':' + day());
      return { ok: true, daily: ci.product.daily };
    });
    if (r.ok) emit('change');
    return r;
  }
  function setPref(k, v) { patch(function (e) { e.set[k] = !!v; }); emit('change'); }
  function pref(k) { return !!eco().set[k]; }

  // ================================================================ 通行证
  function passInfo() {
    var e = eco(), P = C.pass, lv = Math.min(P.levels, Math.floor(e.pass.xp / P.xpPer)), today = day();
    var active = today >= P.start && today <= P.end;
    var claimF = 0, claimP = 0;
    for (var i = 1; i <= lv; i++) { if (!e.pass.cf[i] && P.free[i].length) claimF++; if (e.pass.prem && !e.pass.cp[i] && P.premium[i].length) claimP++; }
    return { season: P.season, name: P.name, lv: lv, xp: e.pass.xp, into: lv >= P.levels ? P.xpPer : e.pass.xp % P.xpPer, per: P.xpPer, max: P.levels, prem: !!e.pass.prem,
      active: active, start: P.start, end: P.end, daysLeft: Math.max(0, Math.round((Date.parse(P.end) - Date.parse(today)) / 86400000) + 1), claimF: claimF, claimP: claimP, cf: e.pass.cf, cp: e.pass.cp };
  }
  // 0.10.204 每日 / 每周任务：进度存在 e.pass.task；完成就加经验（任务经验不受每日上限）
  function taskState(ps) {
    var today = day(), wk = weekKey(today), t = ps.task;
    if (!t || typeof t !== 'object') t = ps.task = { d: '', dp: {}, dd: {}, w: '', wp: {}, wd: {} };
    if (t.d !== today) { t.d = today; t.dp = {}; t.dd = {}; }
    if (t.w !== wk) { t.w = wk; t.wp = {}; t.wd = {}; }
    return t;
  }
  function gainXp(ps, amt) { var P = C.pass, before = Math.floor(ps.xp / P.xpPer); ps.xp = Math.min(P.levels * P.xpPer, ps.xp + amt); return Math.floor(ps.xp / P.xpPer) > before; }
  function bump(ps, ev, n, done) {
    var T = C.pass.tasks || { daily: [], weekly: [] }, t = taskState(ps), extra = 0;
    [['daily', 'dp', 'dd'], ['weekly', 'wp', 'wd']].forEach(function (g) {
      (T[g[0]] || []).forEach(function (q) {
        if (q.ev.indexOf(ev) < 0 || t[g[2]][q.id]) return;
        t[g[1]][q.id] = Math.min(q.need, int(t[g[1]][q.id]) + n);
        if (t[g[1]][q.id] >= q.need) { t[g[2]][q.id] = 1; extra += q.xp; done.push({ id: q.id, name: q.name, xp: q.xp, week: g[0] === 'weekly' }); if (g[0] === 'daily') extra += bump(ps, 'dailyDone', 1, done); }
      });
    });
    if (extra) gainXp(ps, extra);
    return 0;
  }
  // track(事件, 次数, 去重键)：只推任务，不给玩法经验（祈福、喂食、洗澡这类）
  function track(ev, n, key) { return addXp(null, key, ev, n); }
  function addXp(kind, key, ev, n) {
    var P = C.pass, amt = kind ? P.xp[kind] || 0 : 0, today = day();
    ev = ev || kind; n = Math.max(1, int(n) || 1);
    if (ev) emit('track', { ev: ev, n: n, key: key || '' });   // 0.10.205 七日嘉年华等也要知道玩家做了什么（不管赛季开没开）
    if ((!amt && !ev) || today < P.start || today > P.end) return { ok: false };
    var done = [];
    var r = tx(function (e) {
      var ps = e.pass;
      if (key && ps.keys[key]) return { ok: false, why: 'dup' };
      if (ps.day !== today) { ps.day = today; ps.mini = 0; ps.cap = {}; }
      var grp = P.capOf && P.capOf[kind];
      if (amt && grp && P.caps) { var room = Math.max(0, (P.caps[grp] | 0) - int(ps.cap[grp])); amt = Math.min(amt, room); ps.cap[grp] = int(ps.cap[grp]) + amt; }
      var before = Math.floor(ps.xp / P.xpPer);
      if (amt) gainXp(ps, amt);
      if (ev) bump(ps, ev, n, done);
      if (!amt && !done.length && !ev) return { ok: false, why: 'cap' };
      if (key) { ps.keys[key] = 1; ps.keyOrder.push(key); while (ps.keyOrder.length > 300) delete ps.keys[ps.keyOrder.shift()]; }
      return { ok: true, amt: amt, tasks: done, up: Math.floor(ps.xp / P.xpPer) > before, lv: Math.min(P.levels, Math.floor(ps.xp / P.xpPer)) };
    });
    if (r.ok) {
      emit('pass', r);
      if (done.length) { var h = H(); if (h && h.toast) setTimeout(function () { h.toast(done.map(function (q) { return (q.week ? '每周任务' : '每日任务') + '「' + q.name + '」完成，通行证经验 +' + q.xp; }).join('；')); }, 1200); }
    }
    return r;
  }
  function tasksInfo() {
    var e = eco(), T = C.pass.tasks || { daily: [], weekly: [] }, t = e.pass.task || {};
    var today = day(), wk = weekKey(today), dOk = t.d === today, wOk = t.w === wk;
    function rows(list, p, dn, ok) { return (list || []).map(function (q) { return { id: q.id, name: q.name, need: q.need, xp: q.xp, n: ok ? Math.min(q.need, int((t[p] || {})[q.id])) : 0, done: ok && !!(t[dn] || {})[q.id] }; }); }
    var caps = {}, P = C.pass; Object.keys(P.caps || {}).forEach(function (g) { caps[g] = { got: e.pass.day === today ? int((e.pass.cap || {})[g]) : 0, max: P.caps[g] }; });
    return { daily: rows(T.daily, 'dp', 'dd', dOk), weekly: rows(T.weekly, 'wp', 'wd', wOk), caps: caps };
  }
  function claimPass(lv, track) {
    var P = C.pass, list = (track === 'p' ? P.premium : P.free)[lv];
    if (!list || !list.length) return { ok: false };
    var r = tx(function (e, s, d) {
      var ps = e.pass, have = Math.floor(ps.xp / P.xpPer);
      if (lv > have) return { ok: false, why: 'early' };
      if (track === 'p' && !ps.prem) return { ok: false, why: 'prem' };
      var mark = track === 'p' ? ps.cp : ps.cf;
      if (mark[lv]) return { ok: false, why: 'dup' };
      mark[lv] = 1;
      var out = { items: [], awaken: [] };
      list.forEach(function (row, idx) {
        var rid = row[0], rn = row[1] == null ? 1 : row[1];
        if ((rid === 'e:opera' || rid === 'opera') && (S.owned('k:opera') || e.opera > 0)) {
          e.crown += 60 * rn;
          out.items.push({ id: 'crown', n: 60 * rn, got: 'item', from: rid });
          return;
        }
        var o1 = { items: [], awaken: [] };
        grantOne(rid, rn, e, s, d, 'pass:' + P.season + ':' + track + lv + ':' + idx, o1);
        o1.items.forEach(function (it) {
          if (it.got === 'dup') { e.crown += 10; out.items.push({ id: 'crown', n: 10, got: 'item', from: it.id }); }
          else out.items.push(it);
        });
      });
      return { ok: true, got: out.items };
    });
    if (r.ok) { settle(); emit('change'); }
    return r;
  }
  function claimAllPass() {
    var pi = passInfo(), n = 0;
    for (var i = 1; i <= pi.lv; i++) { if (!pi.cf[i] && claimPass(i, 'f').ok) n++; if (pi.prem && !pi.cp[i] && claimPass(i, 'p').ok) n++; }
    return n;
  }

  // ================================================================ 智能限时礼包（真实 2 小时；同一种 7 天内最多出现一次；不弹窗打断，只在角落亮一个小牌子）
  function activeDeal() {
    var e = eco(), a = e.deals.active;
    if (!a || Date.now() > a.until) return null;
    var D = C.deals[a.id]; if (!D) return null;
    var prods = D.products.map(function (id) { return find(C.products, id); }).filter(function (p) { return p && !(e.deals.bought || {})[a.id + ':' + a.at + ':' + p.id]; });
    if (!prods.length) return null;
    return { id: a.id, until: a.until, at: a.at, left: a.until - Date.now(), products: prods, line: D.line.replace('{crown}', e.crown) };
  }
  function checkDeals(ctx) {
    ctx = ctx || {};
    var e = eco(), now = Date.now();
    if (activeDeal()) return null;
    var pick = null;
    function cool(id) { var D = C.deals[id], last = e.deals.last[id] || 0; return now - last > D.coolDays * 86400000; }
    var sp = C.deals.sprint;
    if (e.crown >= sp.crown[0] && e.crown <= sp.crown[1] && e.gold < 10 && e.dia < C.pools.supreme.cost.ten.dia && cool('sprint')) pick = 'sprint';
    else if (ctx.smith && cool('smith')) pick = 'smith';
    if (!pick) return null;
    patch(function (e2) { e2.deals.active = { id: pick, at: now, until: now + C.deals[pick].hours * 3600000 }; e2.deals.last[pick] = now; });
    emit('deal', activeDeal());
    return pick;
  }

  // ================================================================ 内购发货（monetize.js 收到支付成功后调用；同一交易号只发一次）
  function product(id) { return find(C.products, id); }
  function has(id) { return !!product(id); }
  function firstDouble(p) { return p.kind === 'dia' && !eco().first[p.id]; }
  // 先发宠物（跨存档），再在事务里发其余；事务失败撤回宠物
  function deliver(id, txId) {
    var p = product(id); if (!p) return { ok: false, reason: 'unknown' };
    txId = String(txId || ''); if (!txId) return { ok: false, reason: 'no-tx' };
    var e0 = eco();
    if (e0.tx[txId]) return { ok: true, duplicate: true };
    if (p.kind === 'once' && e0.once[p.id]) return { ok: false, reason: 'owned' };
    // 已付款成功的每日特惠跨北京时间 0 点不拒发、存钱罐已扣款不吞单（由 txId 严格防重）
    var Pets = window.NaiwaPets, petTx = null, petGot = null;
    var g = p.gives || {};
    if (g.pet) {
      if (!Pets || !Pets.creditPet) return { ok: false, reason: 'unknown' };    // 不确认交易，下次启动补发
      var pr = Pets.creditPet(g.pet, 'base', 'shop:' + txId);
      if (!pr || !pr.ok) return { ok: false, reason: 'save' };
      petTx = 'shop:' + txId; petGot = pr.pet || null;
    }
    var r = tx(function (e, s, d) {
      if (e.tx[txId]) return { ok: false, why: 'dup' };
      var list = [], note = {};
      if (p.kind === 'dia') { var dbl = !e.first[p.id]; list.push(['dia', p.dia * (dbl ? 2 : 1)]); e.first[p.id] = 1; note.double = dbl; }
      else if (p.kind === 'card') {
        var today = day(), c = e.cards[p.card], base = c && c.until >= today ? addDays(c.until, 1) : today;
        e.cards[p.card] = { until: addDays(base, p.days - 1), claimed: c && c.until >= today ? c.claimed : '' };
        list.push(['dia', p.dia], ['fubag', 1]);
      } else if (p.kind === 'pass') { if (e.pass.prem) return { ok: false, why: 'owned' }; e.pass.prem = true; list.push(['fubag', 1]); }
      else if (p.kind === 'piggy') { var pgAmt = Math.max(C.piggy.cap, int(e.piggy.dia)); list.push(['dia', pgAmt]); note.piggy = pgAmt; e.piggy.dia = 0; e.piggy.broke = int(e.piggy.broke) + 1; }
      else {
        if (p.kind === 'once') e.once[p.id] = Date.now();
        if (p.kind === 'daily') { e.daily.got[p.id] = Date.now(); }
        if (g.suit) { var suit = null; for (var i = 0; i < g.suit.length; i++) if (!S.owned('o:' + g.suit[i])) { suit = g.suit[i]; break; } if (suit) list.push(['o:' + suit, 1]); else list.push(['shards', 90]); note.suit = suit; }
        (g.items || []).forEach(function (it) { if (S.owned(it) && g.ownedFallback) { if (g.ownedFallback.shards) list.push(['shards', g.ownedFallback.shards]); } else list.push([it, 1]); });
        ['gold', 'sand', 'crown', 'blank', 'cookies', 'dia'].forEach(function (k) { if (g[k]) list.push([k, g[k]]); });
        if (p.fund) e.fund.on = Date.now();   // 0.10.205 成长基金
        if (p.id === 'naiwa.keeper68') list.push(['fubag', 1]);
        if (p.kind === 'deal') { e.deals.bought = e.deals.bought || {}; var a = e.deals.active; if (a) e.deals.bought[a.id + ':' + a.at + ':' + p.id] = 1; }
      }
      var out = grantList(list, e, s, d, 'buy:' + txId);
      e.tx[txId] = id; e.txOrder.push(txId); while (e.txOrder.length > 300) delete e.tx[e.txOrder.shift()];
      e.stats.rmb = int(e.stats.rmb) + (p.rmb | 0); e.stats.buys = int(e.stats.buys) + 1;
      return { ok: true, got: out.items, awaken: out.awaken, note: note, list: list };
    });
    if (!r.ok) { if (petTx) Pets.uncreditPet(petTx); return { ok: false, reason: r.why === 'owned' ? 'owned' : 'save' }; }
    if (petGot) r.pet = petGot;
    settle(); emit('buy', { product: p, res: r });
    return { ok: true, got: r.got, list: r.list, note: r.note, pet: r.pet, product: p };
  }
  // 0.10.188 每日特惠：¥6 两张金星铃，买完当天再解锁 ¥12 两张；北京时间零点刷新
  function dailyInfo() {
    var e = eco(), list = C.products.filter(function (p) { return p.kind === 'daily'; });
    var nextMid = Date.parse(day() + 'T00:00:00+08:00') + 86400000;
    return { day: e.daily.day, left: Math.max(0, nextMid - Date.now()), until: nextMid, steps: list.map(function (p) { return { product: p, bought: !!e.daily.got[p.id], locked: !!(p.after && !e.daily.got[p.after]) }; }) };
  }
  function canBuy(id) {
    var p = product(id); if (!p) return { ok: true };
    var e = eco();
    if (p.kind === 'once' && e.once[id] || p.kind === 'pass' && e.pass.prem) return { ok: false, why: 'owned' };
    if (p.kind === 'daily') { if (e.daily.got[id]) return { ok: false, why: 'owned' }; if (p.after && !e.daily.got[p.after]) return { ok: false, why: 'locked' }; }
    if (p.kind === 'pass' && !passInfo().active) return { ok: false, why: 'inactive' };
    if (p.kind === 'piggy' && int(e.piggy.dia) < C.piggy.cap) return { ok: false, why: 'locked' };
    return { ok: true };
  }
  function ownedOnce(id) { var p = product(id); var e = eco(); return !!(p && (p.kind === 'once' && e.once[id] || p.kind === 'pass' && e.pass.prem)); }

  // ================================================================ 0.10.205 星钻存钱罐：玩着玩着往罐子里存（同一个 key 只存一次），攒满才能用 ¥12 敲开
  function piggyAdd(n, key) {
    n = int(n); if (!n) return 0;
    var got = 0;
    patch(function (e) {
      var pg = e.piggy;
      if (key && pg.keys.indexOf(key) >= 0) return;
      if (key) { pg.keys.push(key); pg.keys = pg.keys.slice(-120); }
      var before = int(pg.dia); pg.dia = Math.min(C.piggy.cap, before + n); got = pg.dia - before;
    });
    if (got) emit('piggy', { add: got, dia: eco().piggy.dia });
    return got;
  }
  function piggyInfo() { var e = eco(); return { dia: int(e.piggy.dia), cap: C.piggy.cap, full: int(e.piggy.dia) >= C.piggy.cap, broke: int(e.piggy.broke) }; }
  // 成长基金：买了以后，第 2~6 章普通 / 困难第一次通关各领一次星钻（通关记录在探险存档）
  function fundDone(chId, diff) {
    var PF = window.NaiwaExpProfile; if (!PF) return false;
    var r = PF.rogue(PF.load());
    return diff === 'normal' ? (r.ch.clear[chId] | 0) > 0 : ((r.ch.dclear[chId] || {})[diff] | 0) > 0;
  }
  function fundInfo() {
    var e = eco(), total = 0, got = 0;
    var rows = C.fund.rows.map(function (q) { var k = q[0] + ':' + q[1], c = !!e.fund.claimed[k]; total += q[2]; if (c) got += q[2]; return { key: k, ch: q[0], diff: q[1], dia: q[2], done: fundDone(q[0], q[1]), claimed: c }; });
    return { on: !!e.fund.on, rows: rows, total: total, got: got, ready: rows.filter(function (r) { return e.fund.on && r.done && !r.claimed; }).length };
  }
  function claimFund(key) {
    var row = fundInfo().rows.filter(function (r) { return r.key === key; })[0];
    if (!row) return { ok: false, why: 'bad' };
    var r = tx(function (e, s, d) {
      if (!e.fund.on) return { ok: false, why: 'locked' };
      if (e.fund.claimed[key]) return { ok: false, why: 'dup' };
      if (!row.done) return { ok: false, why: 'early' };
      e.fund.claimed[key] = Date.now(); e.dia += row.dia;
      return { ok: true, dia: row.dia };
    });
    if (r.ok) emit('change');
    return r;
  }

  // ================================================================ 福袋（公会营地派发）
  function useFubag() {
    var r = tx(function (e) { if (e.fubag < 1) return { ok: false, why: 'none' }; e.fubag--; return { ok: true }; });
    if (r.ok) emit('change');
    return r;
  }

  // ================================================================ 怎么获得（小窝试穿右下角的跳转）
  function pctTxt(v) { return +(v * 100).toFixed(2) + '%'; }
  function howToGet(id) {
    var i = info(id); if (!i) return null;
    if (id === 'c:astral') return { text: '星月典藏至臻池：至臻星冕水晶唤醒（单抽 0.3% 直出，或 288 星冕碎晶兑换）', act: 'pool:supreme', label: '去至臻池' };
    if (id === 'k:opera') return S.owned('c:astral') ? { text: '歌剧红·炫彩觉醒石唤醒：星冕兑换坊 128 碎晶，或通行证 50 级高级奖励', act: eco().opera > 0 ? 'opera' : 'crownshop', label: eco().opera > 0 ? '立即唤醒' : '去兑换坊' }
      : { text: '需先唤醒第一阶「星穹占星王子」，再用歌剧红·炫彩觉醒石唤醒', act: 'pool:supreme', label: '去至臻池' };
    if (id === 'k:opal') return { text: S.owned('c:astral') ? '第二颗至臻星冕水晶唤醒（至臻池直出或 288 星冕碎晶兑换）' : '需先唤醒第一阶，再用第二颗至臻星冕水晶唤醒', act: 'pool:supreme', label: '去至臻池' };
    if (id === 'c:keeper' || id === 'b:keeper-forest') return window.__NAIWA_WEB_EDITION__ ? { text: '233 乐园限定活动获取（搜索 233奶蛙小窝）', act: 'shop:naiwa.keeper68', label: '去 233 查看' } : { text: '¥68 森灵巡林限定礼盒', act: 'shop:naiwa.keeper68', label: '去看礼盒' };
    if (/^b:astral-/.test(id)) return { text: '随星月守夜人对应阶位一起唤醒', act: 'pool:supreme', label: '去至臻池' };
    if ((C.pools.supreme.items.SSR || []).indexOf(id) >= 0) return { text: '流星祈福 SSR：星月典藏至臻池 ' + pctTxt(C.pools.supreme.rates.SSR) + '，森灵奇遇常驻池 ' + pctTxt(C.pools.forest.rates.SSR) + '（都优先给还没有的那件）', act: 'pool:supreme', label: '去至臻池' };
    if (C.pools.supreme.items.SR.indexOf(id) >= 0 || id === 'e:stardust') return { text: '星月典藏至臻池 SR（6.5%）' + (id === 'd:astro_curtain' || id === 'd:astro_lamp' ? '，或赛季通行证高级奖励' : ''), act: 'pool:supreme', label: '去至臻池' };
    var inF = ['R', 'SR', 'SSR'].some(function (t) { return C.pools.forest.items[t].indexOf(id) >= 0; });
    var sh = find(C.shardShop, id);
    if (inF) return { text: '森灵奇遇常驻池' + (sh ? ' · 星辉兑换坊 ' + sh.price + ' 碎晶' : ''), act: 'pool:forest', label: '去森灵池' };
    return null;
  }

  // ================================================================ 启动
  function boot() {
    var h = H(); if (!h || !h.when) return;
    h.when(function () {
      patch(function () {});                         // 旧档迁移落盘
      settle();
      addXp('daily', 'daily:' + day());
      // 0.10.204：跑酷 / 洗澡 / 喂食单独记任务；其余小游戏算 mini（经验有每日上限）
      try { h.on('complete', function (ev) {
        if (!ev || !ev.kind || ev.kind === 'furniture') return;   // 坐椅子 / 上床不算
        var k = String(ev.kind), id = 'mini:' + (ev.id || k + ':' + Date.now());
        if (k === 'runner') { addXp('mini', id, 'runner'); var dist = +((ev.payload || {}).distance || (ev.result || {}).distance || 0); if (dist >= 100) piggyAdd(Math.floor(dist / 100) * C.piggy.per100m, 'run:' + id); }
        else if (k === 'bath' || k === 'feed' || k === 'care') track(k === 'care' ? 'feed' : k, 1, id);
        else if (k !== 'adventure') addXp('mini', id, 'mini');
      }); } catch (e) {}
      checkDeals();
      setInterval(function () { if (activeDeal() === null && eco().deals.active) emit('deal', null); }, 30000);
    });
  }

  // 0.10.204 祈福推每周任务（十连算 10 次）
  var pull0 = pull;
  pull = function (pid, n, opt) { var r = pull0(pid, n, opt); if (r && r.ok) { try { track('wish', n | 0 || 1); } catch (e) {} } return r; };
  window.NaiwaEconomy = {
    version: '1.0.0', cfg: C, key: S.key,
    on: function (fn) { listeners.push(fn); return function () { var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; }, emit: emit,
    state: eco, ensure: ensure, tx: tx, patch: patch, wallet: wallet, day: day, weekKey: weekKey,
    info: info, art: art, ico: ico, chestSvg: chestSvg, rarityOf: rarityOf, esc: esc,
    sandPlan: sandPlan, spendSand: spendSand, refundSand: refundSand,
    pool: pool, payInfo: payInfo, pull: pull, rollTier: rollTier, crownDrop: crownDrop, milestones: milestones, claimMilestone: claimMilestone,
    crownBuy: crownBuy, shardBuy: shardBuy, weeklyGold: weeklyGold, awakenOpera: awakenOpera, tier: tier, applyCrystal: applyCrystal,
    chests: chests, openChest: openChest, forgeCost: forgeCost, forgePay: forgePay, forgeRefund: forgeRefund, smithReady: smithReady,
    cardInfo: cardInfo, perk: perk, claimCard: claimCard, pref: pref, setPref: setPref,
    passInfo: passInfo, addXp: addXp, track: track, tasksInfo: tasksInfo,
    piggyAdd: piggyAdd, piggyInfo: piggyInfo, fundInfo: fundInfo, claimFund: claimFund, claimPass: claimPass, claimAllPass: claimAllPass,
    activeDeal: activeDeal, checkDeals: checkDeals, product: product, has: has, firstDouble: firstDouble, deliver: deliver, ownedOnce: ownedOnce, canBuy: canBuy, dailyInfo: dailyInfo,
    useFubag: useFubag, howToGet: howToGet, settle: settle,
    debug: null
  };
  boot();
})();
