/* 奶蛙探险 · 童话铁匠铺 NaiwaExpForge 0.1（0.10.186）
 *
 * 规则全在 exp-gear.js 的 NaiwaExpGear.forge；这里只画界面和动画：
 *   - 四个部位（主武器 / 星铃护符 / 披风徽扣 / 发条戒指），点一件看详情、穿上；
 *   - 三合一：选同部位同品质三件，丢进铁砧，锤三下，星光爆开，翻出新的一件（紫及以上带机制词条）；
 *   - 一键智能合成：按 smartPlan 从低到高连着合，最后一次性展示所有新件；
 *   - 每次合成都先在存档副本上算，save 成功才算数（失败整笔不动）。
 * open(host, { load(), save(rec) → bool, onChange(rec), sfx(name) })
 */
(function () {
  'use strict';
  if (window.NaiwaExpForge) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  // 0.10.191 部位小图重画：圆润贴纸风（渐变填色 + 深棕描边 + 白色高光 + 小闪光），颜色比品质色柔一点；
  //   ghost=true 是空格子的浅色剪影；欧泊虹彩用三色渐变。art(kind) 是热度 / 铁匠铺 / 记录同风格的小图。
  function mixHex(a, b, t) {
    var p = function (h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
    var x = p(a), y = p(b), o = '#';
    for (var i = 0; i < 3; i++) { var v = Math.round(x[i] + (y[i] - x[i]) * t); o += (v < 16 ? '0' : '') + v.toString(16); }
    return o;
  }
  function gearPath(cx, cy, r0, r1, n) {
    var d = '', k;
    for (k = 0; k < n * 2; k++) {
      var a0 = (k / (n * 2)) * Math.PI * 2 - Math.PI / 2, a1 = ((k + 1) / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? r0 : r1;
      d += (k ? 'L' : 'M') + (cx + Math.cos(a0) * r).toFixed(1) + ' ' + (cy + Math.sin(a0) * r).toFixed(1) + 'L' + (cx + Math.cos(a1) * r).toFixed(1) + ' ' + (cy + Math.sin(a1) * r).toFixed(1);
    }
    return d + 'Z';
  }
  var GOLD = ['#fff6cf', '#f1cd78', '#c9923e'];
  function icon(slot, tier, size, ghost) {
    var FG = NaiwaExpGear.forge, T = FG.cfg.tiers[tier] || FG.cfg.tiers[0], s = size || 56;
    var ink = ghost ? 'rgba(91,63,43,.34)' : '#5b3f2b', sw = ghost ? 2 : 2.6;
    var c = ghost ? '#e8dcc8' : mixHex(T.color, '#f3e6cf', 0.22), hi = ghost ? '#f7f1e6' : mixHex(T.glow, '#ffffff', 0.5), lo = ghost ? '#ddd0bb' : mixHex(T.color, '#5b3f2b', 0.16);
    var gd = ghost ? ['#f6f0e4', '#e6dac6', '#d8cab3'] : GOLD;
    var id = 'xfg-' + slot + '-' + tier + (ghost ? 'g' : '');
    var rainbow = !ghost && tier === 4;
    var defs = '<defs><linearGradient id="' + id + 'a" x1="0" y1="0" x2="0.35" y2="1">' +
      (rainbow ? '<stop offset="0" stop-color="#fff4fb"/><stop offset=".38" stop-color="#ffd3ee"/><stop offset=".7" stop-color="#cfe4ff"/><stop offset="1" stop-color="#ffe7a8"/>'
        : '<stop offset="0" stop-color="' + hi + '"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="' + lo + '"/>') +
      '</linearGradient><linearGradient id="' + id + 'm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + gd[0] + '"/><stop offset=".5" stop-color="' + gd[1] + '"/><stop offset="1" stop-color="' + gd[2] + '"/></linearGradient></defs>';
    var F = 'url(#' + id + 'a)', M = 'url(#' + id + 'm)', st = ' stroke="' + ink + '" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round"';
    var shine = ghost ? '' : ' stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".85"';
    var spark = function (x, y, r) { return ghost ? '' : '<path d="M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z" fill="#fff" stroke="' + ink + '" stroke-width="1.2"/>'; };
    var shadow = '<ellipse cx="32" cy="59.5" rx="15" ry="2.6" fill="#5b3f2b" opacity="' + (ghost ? '.06' : '.14') + '"/>';
    var body = {
      // 副武器（神装剑）：斜挎的宝石短剑
      weapon: '<g transform="rotate(-38 32 33)">' +
        '<path d="M32 3.5 L38.5 11 L37.2 36 L26.8 36 L25.5 11 Z" fill="' + F + '"' + st + '/>' +
        '<path d="M32 8 L32 33"' + (ghost ? ' stroke="none"' : ' stroke="' + lo + '" stroke-width="1.8" opacity=".55"') + '/>' +
        '<path d="M28.6 12 L28 30"' + shine + '/>' +
        '<path d="M16.5 36.5 Q13 36.5 13.4 40 Q14 42.6 17 42.6 L47 42.6 Q50 42.6 50.6 40 Q51 36.5 47.5 36.5 Z" fill="' + M + '"' + st + '/>' +
        '<rect x="28.6" y="42.6" width="6.8" height="11" rx="2.4" fill="' + (ghost ? '#e2d5c0' : '#b98353') + '"' + st + '/>' +
        (ghost ? '' : '<path d="M28.8 46.2 L35.2 44.6 M28.8 50 L35.2 48.4" stroke="#7d5232" stroke-width="1.5" stroke-linecap="round"/>') +
        '<circle cx="32" cy="57.4" r="4.2" fill="' + F + '"' + st + '/>' +
        '<circle cx="32" cy="39.6" r="3.4" fill="' + F + '" stroke="' + ink + '" stroke-width="1.8"/>' +
        '</g>' + spark(51, 13, 4.2) + spark(12, 46, 2.8),
      // 星铃护符：蝴蝶结挂绳 + 圆铃 + 星星铃舌
      bell: '<path d="M32 13 C24 6 18 8 20 13 C21.5 16.5 27 15.5 32 13 C37 15.5 42.5 16.5 44 13 C46 8 40 6 32 13 Z" fill="' + (ghost ? '#efe6d6' : '#f6b9c6') + '"' + st + '/>' +
        '<path d="M32 13.5 C21 14.5 18.5 26 18.5 35 L15.5 43.5 Q15 46 18 46 L46 46 Q49 46 48.5 43.5 L45.5 35 C45.5 26 43 14.5 32 13.5 Z" fill="' + F + '"' + st + '/>' +
        '<path d="M17.4 41.5 L46.6 41.5" stroke="' + ink + '" stroke-width="' + (sw - 0.6) + '" fill="none"/>' +
        '<path d="M24 22.5 C25.5 19 28.5 17.6 31 17.4"' + shine + '/><path d="M22.6 28 L22.3 31"' + shine + '/>' +
        '<path d="M32 46.5 l2.3 4.3 4.7.6-3.4 3.2.9 4.6L32 57l-4.5 2.2.9-4.6-3.4-3.2 4.7-.6z" fill="' + M + '" stroke="' + ink + '" stroke-width="1.8" stroke-linejoin="round"/>' +
        (ghost ? '' : '<circle cx="32" cy="13" r="2.6" fill="#fff" stroke="' + ink + '" stroke-width="1.6"/>') + spark(51, 24, 3.6) + spark(13, 26, 2.6),
      // 披风徽扣：月桂叶托着的心形宝石扣 + 两条小飘带
      clasp: '<path d="M24 46 L18.5 58 L23.5 56 L26 60.5 L30 48 Z" fill="' + (ghost ? '#e6dac6' : '#e98f8f') + '"' + st + '/>' +
        '<path d="M40 46 L45.5 58 L40.5 56 L38 60.5 L34 48 Z" fill="' + (ghost ? '#e6dac6' : '#e98f8f') + '"' + st + '/>' +
        '<path d="M32 7 C40 7 52 12 51 25 C50 38 40 46 32 51 C24 46 14 38 13 25 C12 12 24 7 32 7 Z" fill="' + M + '"' + st + '/>' +
        '<path d="M32 14.5 C38 14.5 45 18 44.4 26.5 C43.8 34.5 37.5 40 32 43.5 C26.5 40 20.2 34.5 19.6 26.5 C19 18 26 14.5 32 14.5 Z" fill="' + F + '" stroke="' + ink + '" stroke-width="2"/>' +
        '<path d="M32 22.5 C34.4 19.6 39 20.6 38.6 24.6 C38.2 28.2 34.4 30.8 32 33 C29.6 30.8 25.8 28.2 25.4 24.6 C25 20.6 29.6 19.6 32 22.5 Z" fill="' + (ghost ? '#f6f0e4' : '#fff') + '" stroke="' + ink + '" stroke-width="1.8" opacity="' + (ghost ? 1 : .92) + '"/>' +
        '<path d="M23 19.5 C24.5 17.6 26.5 16.8 28.5 16.6"' + shine + '/>' + spark(52, 41, 3.4) + spark(10.5, 14, 2.6),
      // 发条戒指：金色指环 + 发条齿轮宝石 + 小钥匙
      ring: '<ellipse cx="32" cy="43" rx="17" ry="13.5" fill="none" stroke="' + ink + '" stroke-width="' + (ghost ? 9 : 10.4) + '"/>' +
        '<ellipse cx="32" cy="43" rx="17" ry="13.5" fill="none" stroke="' + M + '" stroke-width="' + (ghost ? 5.4 : 5.6) + '"/>' +
        (ghost ? '' : '<path d="M17.6 38 C19.5 33.5 23 31.2 26 30.4" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".9"/>') +
        '<path d="' + gearPath(32, 21, 11.2, 14.2, 8) + '" fill="' + F + '"' + st + '/>' +
        '<circle cx="32" cy="21" r="6.4" fill="' + (ghost ? '#f6f0e4' : '#fffaf0') + '" stroke="' + ink + '" stroke-width="1.8"/>' +
        '<path d="M32 17.2 L32 21 L35 22.8" stroke="' + ink + '" stroke-width="1.9" fill="none" stroke-linecap="round"/>' +
        '<path d="M45.5 9.5 L49.5 5.5 M47.5 7.5 L50 10 M45.5 9.5 L43 12" stroke="' + ink + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<circle cx="51.2" cy="4.8" r="2.6" fill="' + M + '" stroke="' + ink + '" stroke-width="1.6"/>' + spark(12, 14, 3.4)
    }[slot] || '';
    return '<svg class="xf-ic t' + tier + (ghost ? ' ghost' : '') + '" viewBox="0 0 64 64" width="' + s + '" height="' + s + '" aria-hidden="true">' + defs + shadow + body + '</svg>';
  }
  // 热度 / 铁匠铺 / 记录 / 主武器空位，同一套画法
  function art(kind, size) {
    var s = size || 40, ink = '#5b3f2b', st = ' stroke="' + ink + '" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"', id = 'xfa-' + kind;
    var body = {
      heat: '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd38a"/><stop offset=".6" stop-color="#f29a63"/><stop offset="1" stop-color="#d9745a"/></linearGradient></defs>' +
        '<ellipse cx="32" cy="59.5" rx="14" ry="2.6" fill="#5b3f2b" opacity=".14"/>' +
        '<path d="M32 5 C35 15 47 20 47 36 C47 48 40 56 32 56 C24 56 17 48 17 37 C17 28 22 24 24 16 C27 20 28 24 28.5 28 C31 22 31.5 13 32 5 Z" fill="url(#' + id + ')"' + st + '/>' +
        '<path d="M32 30 C34 36 40 38 40 45 C40 50 36.5 53 32 53 C27.5 53 24 50 24 45.5 C24 41 27 39.5 28 35 C30 37 30.5 39 31 41 C32 37.5 32 34 32 30 Z" fill="#ffe9a8" stroke="' + ink + '" stroke-width="1.8" stroke-linejoin="round"/>' +
        '<path d="M22 33 C22.5 30.5 23.5 28.8 24.8 27.6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".8"/>',
      forge: '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe3ea"/><stop offset=".6" stop-color="#aab3c2"/><stop offset="1" stop-color="#8790a2"/></linearGradient></defs>' +
        '<ellipse cx="32" cy="59.5" rx="17" ry="2.6" fill="#5b3f2b" opacity=".14"/>' +
        '<path d="M8 30 L46 30 Q55 30 57 24 L57 33 Q55 38 47 38 L44 38 Q40 40 40 45 L40 49 L45 49 Q48 49 48 52 L48 56 L16 56 L16 52 Q16 49 19 49 L24 49 L24 45 Q24 40 19 38 L14 38 Q8 37 8 30 Z" fill="url(#' + id + ')"' + st + '/>' +
        '<path d="M12 33.5 L44 33.5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".75"/>' +
        '<g transform="rotate(-32 40 14)"><rect x="34" y="5" width="16" height="10" rx="3" fill="#f1cd78"' + st + '/><rect x="40" y="15" width="4.4" height="14" rx="2" fill="#b98353"' + st + '/></g>' +
        '<path d="M20 20 l1.6 3.4 3.4 1.6-3.4 1.6L20 30l-1.6-3.4-3.4-1.6 3.4-1.6z" fill="#fff6c8" stroke="' + ink + '" stroke-width="1.4"/>',
      rec: '<ellipse cx="32" cy="59.5" rx="15" ry="2.6" fill="#5b3f2b" opacity=".14"/>' +
        '<path d="M14 10 Q14 7 17 7 L45 7 Q50 7 50 12 L50 54 Q50 57 47 57 L17 57 Q14 57 14 54 Z" fill="#f3d9a6"' + st + '/>' +
        '<path d="M20 7 L20 57" stroke="' + ink + '" stroke-width="2"/>' +
        '<path d="M27 19 L43 19 M27 27 L40 27 M27 35 L42 35" stroke="#a7784e" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M36 44 L36 62 L40.5 58.5 L45 62 L45 44 Z" fill="#e98f8f"' + st + '/>',
      wpn: '<path d="M44 8 L56 8 L56 20 L28 48 L22 48 L16 42 L16 36 Z" fill="#efe6d6" stroke="rgba(91,63,43,.34)" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M14 40 L24 50 M10 54 L18 46" stroke="rgba(91,63,43,.34)" stroke-width="3" stroke-linecap="round"/>'
    }[kind] || '';
    return '<svg class="xf-art" viewBox="0 0 64 64" width="' + s + '" height="' + s + '" aria-hidden="true">' + body + '</svg>';
  }
  function mechChip(m) { var M = NaiwaExpGear.forge.cfg.mechs[m] || {}; return '<span class="xf-mech" title="' + esc(M.tip || '') + '">✦ ' + esc(M.name || m) + '</span>'; }
  function itemCard(it, opt) {
    var FG = NaiwaExpGear.forge, T = FG.cfg.tiers[it.tier];
    opt = opt || {};
    return '<button type="button" class="xf-item t' + it.tier + (opt.sel ? ' sel' : '') + (opt.eq ? ' eq' : '') + '" data-xf="pick" data-id="' + esc(it.id) + '" style="--tc:' + T.color + ';--tg:' + T.glow + '">' +
      icon(it.slot, it.tier, 44) + (opt.eq ? '<i class="xf-eqtag">穿着</i>' : '') + (it.mechs.length ? '<i class="xf-mn">' + it.mechs.length + '</i>' : '') + '</button>';
  }

  function open(host, o) {
    var FG = window.NaiwaExpGear && NaiwaExpGear.forge; if (!FG || !host) return null;
    o = o || {};
    var sfx = o.sfx || function () {};
    var V = { slot: 'weapon', sel: [], focus: null, busy: false };
    var root = document.createElement('div');
    root.className = 'xf-root';
    host.appendChild(root);

    function rec() { return o.load(); }
    function foc0(f) { return V.focus && f.items[V.focus]; }
    // 0.10.187 经济：合成手续费（暖暖金币）+ 突破要星辰神铸胚；没有 NaiwaEconomy 时保持原来免费
    var E = window.NaiwaEconomy, EF = E && E.cfg.forge, GATE = EF ? EF.gateFrom : null;
    var toast = o.toast || function () {};
    function costHtml(c) { if (!E || (!c.cookies && !c.blank)) return ''; return '<small class="xf-cost">' + (c.cookies ? E.ico('cookies', 14) + c.cookies : '') + (c.blank ? ' ' + E.ico('blank', 14) + '×' + c.blank : '') + '</small>'; }
    function planCost(plan) { var c = { cookies: 0, blank: 0 }; if (E) plan.forEach(function (p) { var k = E.forgeCost(p.tier); c.cookies += k.cookies; c.blank += k.blank; }); return c; }
    function payFail(p) {
      if (p.why === 'cookies') { toast('暖暖金币不够：要 ' + p.need.cookies); return; }
      if (p.why === 'blank') {
        sfx('tick');
        var d = E.activeDeal && E.activeDeal();
        if (d && d.id === 'smith' && window.NaiwaMonetize) { NaiwaMonetize.openDeal(); return; }
        toast('突破要星辰神铸胚 ×' + p.need.blank + '：赛季通行证、公会魔龙 MVP、神匠礼盒可得');
        return;
      }
      toast('没扣成，稍后再试');
    }
    function render() {
      var r = rec(), f = FG.ensure(r), SL = FG.cfg.slots, T = FG.cfg.tiers;
      var items = Object.keys(f.items).map(function (k) { return f.items[k]; }).filter(function (x) { return x.slot === V.slot; })
        .sort(function (a, b) { return b.tier - a.tier || b.mechs.length - a.mechs.length || (a.id < b.id ? -1 : 1); });
      V.sel = V.sel.filter(function (id) { return f.items[id] && f.items[id].slot === V.slot; });
      var plan = FG.smartPlan(r, GATE), sum = FG.sum(r);
      var w = E ? E.wallet() : null, ch = E ? E.chests() : {};
      var selTier = V.sel.length ? (f.items[V.sel[0]] || {}).tier : -1;
      var chestHtml = E ? Object.keys(ch).map(function (id) { var i = E.info(id); return '<button type="button" class="xf-chest" data-xf="chest" data-id="' + esc(id) + '" title="' + esc(i ? i.tip : '') + '">' + E.art(id, 34) + '<b>' + esc(i ? i.name : id) + '</b>' + (ch[id] > 1 ? '<i>×' + ch[id] + '</i>' : '') + '</button>'; }).join('') : '';
      var focItem = foc0(f);
      var canReroll = E && EF.reroll && focItem && focItem.tier >= EF.reroll.minTier && focItem.mechs.length && focItem.mechs.length < ((SL[focItem.slot] && SL[focItem.slot].mechs) || []).length;
      var eqHtml = FG.SLOTS.map(function (s) {
        var it = f.eq[s] && f.items[f.eq[s]];
        return '<button type="button" class="xf-eqslot' + (s === V.slot ? ' on' : '') + '" data-xf="slot" data-slot="' + s + '"' + (it ? ' style="--tc:' + T[it.tier].color + ';--tg:' + T[it.tier].glow + '"' : '') + '>' +
          (it ? icon(s, it.tier, 40) : icon(s, 0, 40, true)) + '<b>' + esc(SL[s].name) + '</b></button>';
      }).join('');
      var foc = V.focus && f.items[V.focus];
      var detail = foc ? (
        '<div class="xf-detail t' + foc.tier + '" style="--tc:' + T[foc.tier].color + ';--tg:' + T[foc.tier].glow + '">' +
          '<div class="xf-dh">' + icon(foc.slot, foc.tier, 52) + '<div><b>' + esc(FG.name(foc)) + '</b><small>' + esc(T[foc.tier].name) + ' · ' + esc(SL[foc.slot].name) + '</small></div></div>' +
          '<div class="xf-stats">' + FG.statText(foc).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>' +
          (foc.mechs.length ? '<div class="xf-mechs">' + foc.mechs.map(function (m) { var M = FG.cfg.mechs[m] || {}; return '<div class="xf-mrow"><b>✦ ' + esc(M.name) + '</b><span>' + esc(M.tip) + '</span></div>'; }).join('') + '</div>'
            : '<div class="xf-hint">' + (foc.tier < 2 ? '合到星紫会解锁第一条机制词条' : '') + '</div>') +
          (f.eq[foc.slot] === foc.id ? '<div class="xf-on">已经穿在身上</div>' : '<button type="button" class="xf-btn" data-xf="equip" data-id="' + esc(foc.id) + '">穿上</button>') +
          (canReroll ? '<button type="button" class="xf-btn ghost" data-xf="reroll" data-id="' + esc(foc.id) + '">重铸机制词条 ' + E.ico('sand', 14) + EF.reroll.sand + '</button>' : '') +
        '</div>') : '<div class="xf-detail none">点一件看看。三件同部位、同品质的放进铁砧，就能锤成更高一品。</div>';
      var canMerge = V.sel.length === 3;
      root.innerHTML =
        '<div class="xf-head"><b>童话铁匠铺</b><span>共 ' + FG.count(r) + ' 件 · 已锤 ' + f.merges + ' 次</span>' +
          (w ? '<span class="xf-wal">' + E.ico('cookies', 16) + w.cookies + ' ' + E.ico('blank', 16) + w.blank + ' ' + E.ico('sand', 16) + w.sand + '</span>' : '') + '</div>' +
        (chestHtml ? '<div class="xf-chests">' + chestHtml + '</div>' : '') +
        '<div class="xf-sum">' + [['atk', '攻击 +', '%'], ['crit', '暴击 +', '%'], ['gauge', '星运 +', '%'], ['hp', '生命 +', ''], ['armor', '减伤 +', '%'], ['dash', '闪避冷却 -', '%']]
          .filter(function (x) { return sum[x[0]] > 0; }).map(function (x) { return '<span>' + x[1] + sum[x[0]] + x[2] + '</span>'; }).join('') +
          Object.keys(sum.mechs).map(mechChip).join('') + (FG.count(r) ? '' : '<span>还没有神装：探险里打精英、首领、开宝箱都会掉</span>') + '</div>' +
        '<div class="xf-eq">' + eqHtml + '</div>' +
        '<div class="xf-stage">' +
          '<div class="xf-anvil" aria-hidden="true">' +
            '<div class="xf-slots3">' + [0, 1, 2].map(function (i) { var it = V.sel[i] && f.items[V.sel[i]]; return '<span class="xf-s3' + (it ? ' full' : '') + '">' + (it ? icon(it.slot, it.tier, 34) : '') + '</span>'; }).join('') + '</div>' +
            '<svg class="xf-anv" viewBox="0 0 160 90"><ellipse cx="80" cy="84" rx="58" ry="6" fill="#000" opacity=".12"/><path d="M18 22 L132 22 C140 22 146 28 150 34 L118 38 L112 52 L48 52 L42 38 L18 34 Z" fill="#8c7e86" stroke="#4a3b37" stroke-width="3.2" stroke-linejoin="round"/>' +
              '<path d="M24 26 L128 26" stroke="#c8bec3" stroke-width="3" stroke-linecap="round"/><path d="M56 52 L52 78 L108 78 L104 52 Z" fill="#6e6168" stroke="#4a3b37" stroke-width="3.2" stroke-linejoin="round"/><path d="M40 78 L120 78 L116 86 L44 86 Z" fill="#5d5158" stroke="#4a3b37" stroke-width="3"/></svg>' +
            '<svg class="xf-ham" viewBox="0 0 80 80"><rect x="36" y="26" width="8" height="48" rx="4" fill="#b98a5e" stroke="#4a3b37" stroke-width="3"/><rect x="14" y="10" width="52" height="22" rx="7" fill="#f3c45a" stroke="#4a3b37" stroke-width="3"/><path d="M20 16 L60 16" stroke="#fff3c4" stroke-width="3" stroke-linecap="round"/></svg>' +
            '<div class="xf-burst"></div>' +
          '</div>' +
          '<div class="xf-acts">' +
            '<button type="button" class="xf-btn big' + (canMerge ? '' : ' off') + '" data-xf="merge"' + (canMerge ? '' : ' disabled') + '>' + (canMerge ? '锤成 ' + esc(T[Math.min(FG.MAXT, selTier + 1)].name) + (E ? costHtml(E.forgeCost(selTier)) : '') : '选三件同品质（' + V.sel.length + '/3）') + '</button>' +
            '<button type="button" class="xf-btn gold' + (plan.length ? '' : ' off') + '" data-xf="smart"' + (plan.length ? '' : ' disabled') + '>一键智能合成' + (plan.length ? '（' + plan.length + ' 次）' + costHtml(planCost(plan)) : '') + '</button>' +
            (E && GATE != null ? '<small class="xf-gate">一键只合到' + esc(T[GATE].name) + '；' + esc(T[GATE].name) + '→' + esc(T[GATE + 1].name) + '、' + esc(T[GATE + 1].name) + '→' + esc(T[Math.min(FG.MAXT, GATE + 2)].name) + ' 突破要星辰神铸胚，请手动放进铁砧</small>' : '') +
          '</div>' +
        '</div>' +
        '<div class="xf-tabs">' + FG.SLOTS.map(function (s) { var n = Object.keys(f.items).filter(function (k) { return f.items[k].slot === s; }).length; return '<button type="button" class="' + (s === V.slot ? 'on' : '') + '" data-xf="slot" data-slot="' + s + '">' + esc(SL[s].name) + ' <i>' + n + '</i></button>'; }).join('') + '</div>' +
        '<div class="xf-grid">' + (items.length ? items.map(function (it) { return itemCard(it, { sel: V.sel.indexOf(it.id) >= 0, eq: f.eq[it.slot] === it.id }); }).join('') : '<div class="xf-none">这个部位还没有神装</div>') + '</div>' +
        detail;
    }
    function pick(id) {
      var r = rec(), f = FG.ensure(r), it = f.items[id]; if (!it) return;
      V.focus = id;
      var i = V.sel.indexOf(id);
      if (i >= 0) V.sel.splice(i, 1);
      else if (it.tier < FG.MAXT) {
        var first = V.sel[0] && f.items[V.sel[0]];
        if (first && first.tier !== it.tier) V.sel = [];
        if (V.sel.length < 3) V.sel.push(id);
      }
      sfx('tick'); render();
    }
    function burst(tier, big) {
      var b = root.querySelector('.xf-burst'); if (!b) return;
      var T = FG.cfg.tiers[tier], n = big ? 26 : 16, h = '';
      for (var i = 0; i < n; i++) {
        var a = i / n * Math.PI * 2 + Math.random() * 0.3, d = (big ? 90 : 60) + Math.random() * 50;
        h += '<i style="--dx:' + (Math.cos(a) * d).toFixed(0) + 'px;--dy:' + (Math.sin(a) * d * 0.8 - 20).toFixed(0) + 'px;--c:' + (i % 3 ? T.color : T.glow) + ';--d:' + (Math.random() * 0.12).toFixed(2) + 's"></i>';
      }
      b.innerHTML = h; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
    }
    // 锤三下 → 星光 → 翻牌；results = [{item, added}]
    function hammer(results, done) {
      V.busy = true;
      var st = root.querySelector('.xf-stage'); st.classList.add('work');
      var reduced = document.documentElement.classList.contains('xp-reduced') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
      var hits = reduced ? 1 : 3, k = 0;
      (function hit() {
        st.classList.remove('hit'); void st.offsetWidth; st.classList.add('hit');
        sfx(k === hits - 1 ? 'boom' : 'parry');
        k++;
        if (k < hits) setTimeout(hit, 380);
        else setTimeout(function () {
          var top = results.reduce(function (m, x) { return Math.max(m, x.item.tier); }, 0);
          burst(top, top >= 3); sfx('awaken');
          setTimeout(function () { st.classList.remove('work', 'hit'); V.busy = false; reveal(results); if (done) done(); }, reduced ? 120 : 520);
        }, 360);
      })();
    }
    function reveal(results) {
      var T = FG.cfg.tiers, SL = FG.cfg.slots;
      var show = results.slice().sort(function (a, b) { return b.item.tier - a.item.tier; }).slice(0, 6);
      var ov = document.createElement('div');
      ov.className = 'xf-reveal';
      ov.innerHTML = '<div class="xf-rv-in">' +
        '<b class="xf-rv-t">' + (results.length > 1 ? '锤好了 ' + results.length + ' 次！' : '新神装出炉！') + '</b>' +
        '<div class="xf-rv-cards">' + show.map(function (x, i) {
          var it = x.item;
          return '<div class="xf-rv-card t' + it.tier + '" style="--tc:' + T[it.tier].color + ';--tg:' + T[it.tier].glow + ';--i:' + i + '"><div class="xf-rv-face">' +
            icon(it.slot, it.tier, 58) + '<b>' + esc(FG.name(it)) + '</b><small>' + esc(T[it.tier].name) + ' · ' + esc(SL[it.slot].name) + '</small>' +
            (x.added && x.added.length ? '<div class="xf-rv-new">' + x.added.map(function (m) { return '<span>新机制 ✦ ' + esc((FG.cfg.mechs[m] || {}).name || m) + '</span>'; }).join('') + '</div>' : '') +
          '</div></div>';
        }).join('') + '</div>' +
        (results.length > show.length ? '<small class="xf-rv-more">另外还有 ' + (results.length - show.length) + ' 件，都放进了铁匠铺</small>' : '') +
        '<button type="button" class="xf-btn big" data-xf="rvok">好耶</button></div>';
      root.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target.closest('[data-xf="rvok"]')) { ov.remove(); render(); } });
    }
    function doMerge() {
      if (V.busy || V.sel.length !== 3) return;
      var r = rec(), fromTier = (FG.ensure(r).items[V.sel[0]] || {}).tier, res = FG.merge(r, V.sel.slice());
      if (!res.ok) { V.sel = []; render(); return; }
      var pay = E ? E.forgePay([fromTier]) : null;
      if (pay && !pay.ok) { payFail(pay); return; }
      if (!o.save(r)) { if (pay) E.forgeRefund(pay.need); toast('没存上，先别急，稍后再试'); return; }
      V.sel = []; V.focus = res.item.id;
      if (o.onChange) o.onChange(r);
      hammer([res]);
    }
    function doSmart() {
      if (V.busy) return;
      var r = rec(), plan = FG.smartPlan(r, GATE), out = [], tiers = [];
      if (!plan.length) return;
      for (var i = 0; i < plan.length; i++) {
        var res = FG.merge(r, plan[i].ids);
        if (!res.ok) break;
        out.push(res); tiers.push(plan[i].tier);
      }
      // 中间合出来、又被后面合掉的不展示
      var f = FG.ensure(r);
      out = out.filter(function (x) { return !!f.items[x.item.id]; });
      if (!out.length) return;
      var pay = E ? E.forgePay(tiers) : null;
      if (pay && !pay.ok) { payFail(pay); return; }
      if (!o.save(r)) { if (pay) E.forgeRefund(pay.need); toast('没存上，先别急，稍后再试'); return; }
      V.sel = []; V.focus = out[out.length - 1].item.id;
      if (o.onChange) o.onChange(r);
      hammer(out);
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-xf]'); if (!b || V.busy) return;
      var a = b.getAttribute('data-xf');
      if (a === 'slot') { V.slot = b.getAttribute('data-slot'); V.sel = []; V.focus = null; sfx('tick'); render(); }
      else if (a === 'pick') pick(b.getAttribute('data-id'));
      else if (a === 'equip') { var r = rec(); if (FG.equip(r, b.getAttribute('data-id')) && o.save(r)) { if (o.onChange) o.onChange(r); sfx('equip'); render(); } }
      else if (a === 'merge') doMerge();
      else if (a === 'smart') doSmart();
      else if (a === 'reroll') doReroll(b.getAttribute('data-id'), false);
      else if (a === 'chest') doChest(b.getAttribute('data-id'));
    });
    // 重铸：先扣星砂（不够可用星钻按 1:10 补，要确认），存档失败退回
    function doReroll(id, diaOk) {
      var sp = E.spendSand(EF.reroll.sand, 'reroll', diaOk);
      if (!sp.ok) {
        if (sp.why === 'needDia') {
          var ask = { title: '星砂不够', text: '还差 ' + sp.plan.short + ' 星砂，用 ' + sp.plan.dia + ' 虹彩星钻补上（1 星钻 = ' + E.cfg.diaPerSand + ' 星砂）？', ok: '用星钻补' };
          if (window.NaiwaMonetize) NaiwaMonetize.confirm(ask, function (y) { if (y) doReroll(id, true); });
          else if (window.confirm(ask.text)) doReroll(id, true);
        } else if (!window.__NAIWA_WEB_EDITION__ && window.NaiwaMonetize) NaiwaMonetize.needDia({ short: sp.plan ? sp.plan.dia - E.wallet().dia : 0, why: '重铸词条要 ' + EF.reroll.sand + ' 星砂' });
        else toast('星砂不够');
        return;
      }
      var r = rec(), res = FG.reroll(r, id);
      if (!res.ok || !o.save(r)) { E.refundSand(sp.plan); toast('没重铸成，星砂已退回'); return; }
      if (o.onChange) o.onChange(r);
      sfx('awaken'); burst(res.item.tier, false);
      var M = FG.cfg.mechs;
      toast('新词条：' + res.item.mechs.map(function (m) { return (M[m] || {}).name || m; }).join('、'));
      setTimeout(render, 380);
    }
    // 神装宝箱（通行证、礼盒里的）：自选香槟金先挑部位
    function doChest(id) {
      var i = E.info(id); if (!i) return;
      if (i.chest === 'pick3') {
        var ov = document.createElement('div'); ov.className = 'xf-reveal';
        ov.innerHTML = '<div class="xf-rv-in"><b class="xf-rv-t">挑一个部位</b><small class="xf-rv-more">得到一件香槟金神装（带 2 条机制词条）</small><div class="xf-pick">' +
          FG.SLOTS.map(function (s) { return '<button type="button" class="xf-eqslot" data-slot="' + s + '">' + icon(s, 3, 40) + '<b>' + esc(FG.cfg.slots[s].name) + '</b></button>'; }).join('') +
          '</div><button type="button" class="xf-btn" data-k="no">先不开</button></div>';
        root.appendChild(ov);
        ov.addEventListener('click', function (e) {
          var b = e.target.closest('[data-slot],[data-k]'); if (!b) return;
          ov.remove();
          if (b.dataset.slot) openIt(id, b.dataset.slot);
        });
        return;
      }
      openIt(id, null);
    }
    function openIt(id, slot) {
      var r = E.openChest(id, slot);
      if (!r.ok) { toast(r.why === 'none' ? '宝箱已经开完了' : '没打开，稍后再试'); render(); return; }
      if (o.onChange) o.onChange(rec());
      V.slot = r.items[0].slot; V.focus = r.items[r.items.length - 1].id; V.sel = [];
      render();
      hammer(r.items.map(function (it) { return { item: it, added: [] }; }));
    }
    render();
    return { el: root, render: render, close: function () { root.remove(); }, state: function () { return { slot: V.slot, sel: V.sel.slice(), busy: V.busy }; } };
  }

  window.NaiwaExpForge = { version: '0.1.1', open: open, icon: icon, art: art };
})();
