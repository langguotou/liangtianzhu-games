/* 奶蛙小窝 0.10.202 · NaiwaEmoteText：把奶蛋表情插进话里
 *
 * 写法和大家熟悉的聊天软件一样：话里写 [开心]，气泡里就是一个小奶蛋表情。
 *   奶黄奶蛋：[微笑] [眯眼笑] [开心] [吐舌头] [馋了] [发呆] [委屈] [眨眼] [困了]（也认 [奶黄开心] 这种写法）
 *   青柠奶蛋：[青柠微笑] [青柠开心] …
 * 一句话里只有一个表情、没有别的字 → 当成“大表情”（发送时客户端转成 {emote:id, text:''}，旧版本也能看到）。
 * 字数：每个表情算 1 个字；一句最多 LIMITS.emoteMax 个表情（后台也要按这个规则判断）。
 * 不认识的 [xxx] 就是普通文字，原样显示。这个文件只做文字处理，不碰存档。
 */
(function () {
  'use strict';
  if (window.NaiwaEmoteText) return;
  var CFG = window.NaiwaSocialConfig;
  if (!CFG) return;
  var BY_TOKEN = {}, TOKEN_OF = {}, LIST = [];
  CFG.emotes.forEach(function (e) {
    var main = e.col === 'yellow' ? '[' + e.name + ']' : '[' + e.colName + e.name + ']';
    BY_TOKEN[main] = e.id; TOKEN_OF[e.id] = main;
    BY_TOKEN['[' + e.colName + e.name + ']'] = e.id;      // [奶黄开心] 也认
    LIST.push({ id: e.id, token: main, name: e.colName + e.name });
  });
  var RE = /\[[^\[\]\s]{1,6}\]/g;
  var MAX = (CFG.limits && CFG.limits.emoteMax) || 6;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // 把一句话切成 [{t:'文字'} | {e:id, k:'[开心]'}]
  function parts(text) {
    var s = String(text || ''), out = [], last = 0, m;
    RE.lastIndex = 0;
    while ((m = RE.exec(s))) {
      var id = BY_TOKEN[m[0]]; if (!id) continue;
      if (m.index > last) out.push({ t: s.slice(last, m.index) });
      out.push({ e: id, k: m[0] });
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push({ t: s.slice(last) });
    return out;
  }
  function count(text) { return parts(text).reduce(function (n, p) { return n + (p.e ? 1 : Array.from(p.t).length); }, 0); }
  function emotes(text) { return parts(text).filter(function (p) { return p.e; }).length; }
  // 只有一个表情（前后空白不算）→ 返回它的 id
  function lone(text) {
    var p = parts(String(text || '').trim());
    return p.length === 1 && p[0].e ? p[0].e : '';
  }
  // 转成 HTML：文字转义，表情换成小图。url(id) 由调用方给（名片模块的 emoteUrl）
  function html(text, url, cls) {
    url = url || (window.NaiwaSocialCard && NaiwaSocialCard.emoteUrl);
    return parts(text).map(function (p) {
      if (!p.e) return esc(p.t);
      return '<img class="' + (cls || 'ex-i') + '" alt="' + esc(p.k) + '" title="' + esc(p.k) + '" src="' + (url ? url(p.e) : '') + '" draggable="false">';
    }).join('');
  }
  // 预览用的纯文字（消息列表、引用）：表情还是 [开心]
  function plain(text) { return String(text || ''); }
  // 输入框退格：光标前面正好是一个表情 → 返回要删掉的长度
  function backLen(before) {
    var m = /\[[^\[\]\s]{1,6}\]$/.exec(before || '');
    return m && BY_TOKEN[m[0]] ? m[0].length : 0;
  }
  window.NaiwaEmoteText = {
    version: '0.1.0', max: MAX, list: LIST,
    token: function (id) { return TOKEN_OF[id] || ''; },
    idOf: function (tok) { return BY_TOKEN[tok] || ''; },
    parts: parts, count: count, emotes: emotes, lone: lone, html: html, plain: plain, backLen: backLen, esc: esc
  };
})();
