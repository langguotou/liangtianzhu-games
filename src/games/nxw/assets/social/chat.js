/* 奶蛙小窝 0.10.202 · NaiwaChat：统一的「聊天」页（0.10.201 世界频道整页 world.js 的升级版）
 *
 * 一个页面三种聊天，顶上三个大按钮，每个都写着“谁能看到”：
 *   世界 —— 所有奶蛙主人都能看到（下面再分 综合 / 公会招募 / 晒一晒 / 新手问答）
 *   公会 —— 只有同一个公会的会友能看到（没公会时告诉你怎么加入）
 *   私聊 —— 只有你和这位好友能看到（先是好友列表，点进去单独聊）
 * 三种聊天的消息长得一样：时间分段、连续的话合在一起、点消息回复、点头像看名片。
 * 表情可以插进话里：点笑脸 → 点一个表情 → 输入框里出现 [开心]，发出去就是一个小奶蛋；只发一个表情就是大表情（emote-text.js）。
 *
 * 入口：主页右侧胶囊「聊天」（好友下面，红点 = 私聊 + 公会未读）；好友面板的「聊天」页签、好友名片的「聊天」、公会页的「聊天」都打开这里。
 * 联机只走 NaiwaSocial.adapter：world.history / world.send / world.report、chat.threads / chat.history / chat.send / chat.read、friends.list、guild.mine / guild.get / guild.join。
 * 本机只记显示用的小事：localStorage naiwa-world-v1（沿用 0.10.201 的键，多了 sec：上次在哪种聊天）。
 * 样式在 chat.css（类名沿用 0.10.201 的 wd- 前缀）。
 */
(function () {
  'use strict';
  if (window.NaiwaChat) return;
  var CFG = window.NaiwaSocialConfig, Card = window.NaiwaSocialCard, Net = window.NaiwaSocialNet, ET = window.NaiwaEmoteText;
  if (!CFG || !Card || !Net || !ET) return;
  var WC = CFG.world || {}, CC = CFG.chat || {}, LIM = CFG.limits || {};
  var CHS = (WC.channels && WC.channels.length) ? WC.channels : [{ id: 'all', name: '综合', icon: 'chat', hint: '和大家打个招呼…', pin: '', quick: [] }];
  var KEY = 'naiwa-world-v1';
  var esc = Card.esc;
  function A() { return window.NaiwaSocial && NaiwaSocial.adapter; }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function toast(t) { var h = window.NaiwaHost; if (h && h.toast) h.toast(t); }
  function errText(r) { return (r && r.message) || Net.text((r && r.error) || 'server'); }
  function img(id, cls) { return '<img class="' + (cls || '') + '" alt="" src="' + Card.emoteUrl(id) + '" draggable="false">'; }
  function rich(t) { return ET.html(t, Card.emoteUrl, 'ex-i'); }
  function chOf(id) { for (var i = 0; i < CHS.length; i++) if (CHS[i].id === id) return CHS[i]; return CHS[0]; }

  var ICON = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    help: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.6" r="1.1" fill="currentColor"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="currentColor" opacity=".16"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 12h16M12 4c2.4 2.3 3.6 5 3.6 8s-1.2 5.7-3.6 8c-2.4-2.3-3.6-5-3.6-8S9.6 6.3 12 4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    guild: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h11l-2.4 4 2.4 4h-11z" fill="currentColor" opacity=".2"/><path d="M6.5 20.5v-16M6.5 4.5h11l-2.4 4 2.4 4h-11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    dm: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" fill="currentColor" opacity=".16"/><path d="M4.5 6.5h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m4 7.5 8 5.6 8-5.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    smile: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9.3" cy="10.2" r="1.1" fill="currentColor"/><circle cx="14.7" cy="10.2" r="1.1" fill="currentColor"/><path d="M8.8 14c1.8 2 4.6 2 6.4 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    kbd: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="6.5" width="17" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7 10h1M10 10h1M13 10h1M16 10h1M7.5 14h9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12 19 5l-4 14-3.2-5.6z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="m11.8 13.4 3.4-3.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    del: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h10.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5.5-6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m11.5 9.5 5 5M16.5 9.5l-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 10 12 15.5 17.5 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    reply: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7 5 12l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 12H14a5 5 0 0 1 5 5v1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    card: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="11" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5.8 16c.7-1.5 1.8-2.2 3.2-2.2s2.5.7 3.2 2.2M14 10h4M14 13h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    flagr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20V4.5M6 5h10.5l-2 3.5 2 3.5H6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>',
    house: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 11.5 12 5l7.5 6.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 10v9h11v-9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M10.5 19v-4.5h3V19" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 19 17h-7l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="8.5" cy="11.8" r="1" fill="currentColor"/><circle cx="12" cy="11.8" r="1" fill="currentColor"/><circle cx="15.5" cy="11.8" r="1" fill="currentColor"/></svg>',
    ch: {
      chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 19 17h-7l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5z" fill="currentColor" opacity=".18"/><path d="M5 6.5h14a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 19 17h-7l-4 3v-3H5a1.5 1.5 0 0 1-1.5-1.5V8A1.5 1.5 0 0 1 5 6.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="8.5" cy="11.8" r="1" fill="currentColor"/><circle cx="12" cy="11.8" r="1" fill="currentColor"/><circle cx="15.5" cy="11.8" r="1" fill="currentColor"/></svg>',
      flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h11l-2.4 4 2.4 4h-11z" fill="currentColor" opacity=".2"/><path d="M6.5 20.5v-16M6.5 4.5h11l-2.4 4 2.4 4h-11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>',
      star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4 2.3 4.9 5.3.6-4 3.6 1.1 5.2L12 15.6l-4.7 2.7 1.1-5.2-4-3.6 5.3-.6z" fill="currentColor" opacity=".2"/><path d="m12 4 2.3 4.9 5.3.6-4 3.6 1.1 5.2L12 15.6l-4.7 2.7 1.1-5.2-4-3.6 5.3-.6z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
      leaf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 4.8-13 14-13.5C18.6 14.7 13.6 19 5 19z" fill="currentColor" opacity=".2"/><path d="M5 19c0-8 4.8-13 14-13.5C18.6 14.7 13.6 19 5 19zM5 19c3-4 6-6.5 9.5-8.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>'
    }
  };
  var SECS = [
    { id: 'world', name: '世界', who: '所有人可见', icon: ICON.globe },
    { id: 'guild', name: '公会', who: '只有会友可见', icon: ICON.guild },
    { id: 'dm', name: '私聊', who: '只有你俩可见', icon: ICON.dm }
  ];

  // ---------------------------------------------------------------- 本机小记录（显示用）
  function loadLocal() {
    var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!o || typeof o !== 'object') o = {};
    if (!o.seen || typeof o.seen !== 'object') o.seen = {};
    if (!o.pin || typeof o.pin !== 'object') o.pin = {};
    if (typeof o.ch !== 'string') o.ch = 'all';
    if (o.sec !== 'guild' && o.sec !== 'dm') o.sec = 'world';
    o.v = 1; return o;
  }
  var LS = loadLocal();
  function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(LS)); } catch (e) {} }

  // ---------------------------------------------------------------- 状态
  var V = { open: false, root: null, sec: LS.sec, ch: chOf(LS.ch).id, peer: '', guild: null, guildAt: 0, friends: null, friendsAt: 0,
    msgs: {}, users: {}, me: '', ids: [], left: null, online: 0, latest: {}, unread: { guild: 0, dm: 0 },
    loading: false, req: 0, at: 0, reply: null, emote: false, firstPaint: true, unseenNew: 0, cool: 0, sending: false, caret: null };
  function tid() { return V.sec === 'guild' ? (V.guild ? 'g:' + V.guild.id : '') : V.sec === 'dm' && V.peer ? 'dm:' + V.peer : ''; }
  function writing() { return V.sec === 'world' || (V.sec === 'guild' && V.guild) || (V.sec === 'dm' && V.peer); }
  function peerName() { var f = V.friends && V.friends[V.peer]; return f ? (f.remark || f.name) : (V.users[V.peer] ? V.users[V.peer].name : '好友'); }
  function maxLen() { return V.sec === 'world' ? (WC.msgLen || 60) : (LIM.msgLen || 120); }

  // 北京时间
  function bj(t) { return new Date(t + 8 * 3600000); }
  function dayKey(t) { return bj(t).toISOString().slice(0, 10); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(t) { var d = bj(t); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
  function dayLabel(t) {
    var k = dayKey(t), today = dayKey(Date.now()), y = dayKey(Date.now() - 86400000);
    if (k === today) return '今天'; if (k === y) return '昨天';
    var d = bj(t); return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日';
  }
  function shortTime(t) { return dayKey(t) === dayKey(Date.now()) ? hm(t) : dayLabel(t); }

  // ---------------------------------------------------------------- 外壳
  function build() {
    var R = document.createElement('div');
    R.className = 'wd-layer'; R.hidden = true;
    R.innerHTML =
      '<section class="wd-page" role="dialog" aria-modal="true" aria-label="聊天">' +
        '<header class="wd-head">' +
          '<button type="button" class="wd-ic" data-w="close" aria-label="返回小窝">' + ICON.back + '</button>' +
          '<div class="wd-title"><b>聊天</b><small class="wd-stat"></small></div>' +
          '<span class="wd-mode"></span>' +
          '<button type="button" class="wd-ic" data-w="help" aria-label="三种聊天有什么不同">' + ICON.help + '</button>' +
        '</header>' +
        '<nav class="wd-secs" role="tablist" aria-label="聊天种类">' + SECS.map(function (s) {
          return '<button type="button" role="tab" class="wd-sec" data-w="sec" data-id="' + s.id + '"><i>' + s.icon + '</i><span><b>' + s.name + '</b><small>' + s.who + '</small></span><em class="wd-badge" hidden></em></button>';
        }).join('') + '</nav>' +
        '<div class="wd-bar"></div>' +
        '<div class="wd-main">' +
          '<div class="wd-list" aria-live="polite"></div>' +
          '<button type="button" class="wd-new" data-w="tobottom" hidden>' + ICON.down + '<span></span></button>' +
        '</div>' +
        '<footer class="wd-foot">' +
          '<div class="wd-quick" aria-label="快捷短句"></div>' +
          '<div class="wd-replying" hidden><i>' + ICON.reply + '</i><p></p><button type="button" class="wd-ic wd-ic-s" data-w="unreply" aria-label="不回复了">' + ICON.close + '</button></div>' +
          '<div class="wd-preview" hidden><small>发出去是这样：</small><p></p></div>' +
          '<div class="wd-emotes" hidden>' +
            '<div class="wd-ehead"><p>点一下就<b>插进话里</b>；只发一个表情，就是<b>大表情</b></p><button type="button" class="wd-ic wd-ic-s" data-w="ebs" aria-label="删掉一个">' + ICON.del + '</button></div>' +
            '<div class="wd-egrid">' + ET.list.map(function (e) { return '<button type="button" data-w="emote" data-id="' + e.id + '" aria-label="插入表情：' + esc(e.name) + '">' + img(e.id, 'wd-ep') + '<small>' + esc(e.token.slice(1, -1)) + '</small></button>'; }).join('') + '</div>' +
          '</div>' +
          '<div class="wd-compose">' +
            '<button type="button" class="wd-ic wd-emo" data-w="emotes" aria-label="表情" aria-expanded="false">' + ICON.smile + '</button>' +
            '<label class="wd-field"><i class="wd-fic" aria-hidden="true"></i><input type="text" class="wd-text" enterkeyhint="send" aria-label="要发的话"><small class="wd-count" hidden></small></label>' +
            '<button type="button" class="wd-send" data-w="send" aria-label="发送" disabled>' + ICON.send + '<i class="wd-cool" aria-hidden="true"></i></button>' +
          '</div>' +
          '<p class="wd-left"></p>' +
        '</footer>' +
      '</section>' +
      '<div class="wd-pop" hidden></div>';
    R.addEventListener('click', onClick);
    var inp = $('.wd-text', R);
    inp.addEventListener('input', fieldState);
    ['keyup', 'click', 'select', 'blur'].forEach(function (t) { inp.addEventListener(t, function () { V.caret = [inp.selectionStart, inp.selectionEnd]; }); });
    inp.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); send(); return; }
      if (ev.key === 'Backspace' && !ev.isComposing && inp.selectionStart === inp.selectionEnd) {
        var n = ET.backLen(inp.value.slice(0, inp.selectionStart));
        if (n) { ev.preventDefault(); cut(n); }
      }
    });
    inp.addEventListener('focus', function () { if (V.emote) toggleEmotes(false); });
    R.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      ev.preventDefault();
      if (!$('.wd-pop', R).hidden) return closePop();
      if (V.emote) return toggleEmotes(false);
      if (V.reply) return setReply(null);
      if (V.sec === 'dm' && V.peer) return showSec('dm', '');
      backOut();
    });
    $('.wd-list', R).addEventListener('scroll', function () { if (nearBottom()) { V.unseenNew = 0; newPill(); } }, { passive: true });
    document.body.appendChild(R);
    V.root = R;
    return R;
  }

  // open()：上次的那种聊天；open('world', 频道) / open('guild') / open('dm') 好友列表 / open('dm', uid) 和 TA 私聊
  function open(sec, arg) {
    var a = A();
    if (!a && window.NaiwaAliyunCloud && typeof window.NaiwaAliyunCloud.ensureSocial === 'function') {
      window.NaiwaAliyunCloud.ensureSocial();
      a = A();
    }
    if (!a) { toast('聊天还没连上，稍后再试'); return false; }
    V.fromSocial = !!(window.NaiwaSocial && NaiwaSocial.isOpen && NaiwaSocial.isOpen());
    if (V.fromSocial) NaiwaSocial.close();
    if (!V.root) build();
    V.open = true; V.root.hidden = false;
    document.documentElement.classList.add('wd-on');
    $('.wd-mode', V.root).textContent = a.mode === 'mock' ? '本机模拟' : '';
    sec = sec === 'guild' || sec === 'dm' || sec === 'world' ? sec : V.sec;
    if (sec === 'world' && arg) V.ch = chOf(arg).id;
    showSec(sec, sec === 'dm' ? (arg || '') : undefined, true);
    refreshUnread();
    setTimeout(function () { var b = $('.wd-sec.on', V.root); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }, 40);
    return true;
  }
  // 0.10.207 右上角 × 一层一层退：私聊对话先回好友列表；从社交面板进来的，关掉后回到社交面板
  function backOut() {
    if (!V.root || !V.open) return;
    if (!$('.wd-pop', V.root).hidden) { closePop(); return; }
    if (V.sec === 'dm' && V.peer) { showSec('dm', ''); return; }
    var back = V.fromSocial; close();
    if (back && window.NaiwaSocial && NaiwaSocial.open) NaiwaSocial.open('friends');
  }
  function close() {
    if (!V.root || !V.open) return;
    markSeen();
    V.open = false; V.root.hidden = true; V.reply = null; closePop();
    toggleEmotes(false);
    document.documentElement.classList.remove('wd-on');
    if (window.NaiwaSocial && NaiwaSocial.poll) NaiwaSocial.poll();
  }

  function showSec(sec, arg, force) {
    if (V.open && V.sec === 'world') markSeen();
    var same = sec === V.sec && (sec !== 'dm' || arg === undefined || arg === V.peer);
    if (same && !force) return;
    V.sec = sec; LS.sec = sec; saveLocal();
    if (sec === 'dm' && arg !== undefined) V.peer = arg || '';
    V.reply = null; V.ids = []; V.firstPaint = true; V.unseenNew = 0; V.loading = false; V.req++;
    V.root.dataset.tone = sec === 'world' ? V.ch : sec;
    V.root.dataset.sec = sec;
    $$('.wd-sec', V.root).forEach(function (b) { var on = b.dataset.id === sec; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    $('.wd-list', V.root).innerHTML = '<p class="wd-hold">稍等一下…</p>';
    setReply(null); toggleEmotes(false); newPill();
    renderBar(); composer();
    load(false);
  }
  function showCh(id) {
    if (id === V.ch && V.sec === 'world') return;
    markSeen();
    V.ch = id; LS.ch = id; saveLocal();
    showSec('world', undefined, true);
  }

  // ---------------------------------------------------------------- 第二行：世界的小频道 / 公会条 / 私聊对象
  function renderBar() {
    var bar = $('.wd-bar', V.root), h = '';
    if (V.sec === 'world') {
      var c = chOf(V.ch);
      h = '<nav class="wd-chs" role="tablist" aria-label="世界里的小频道">' + CHS.map(function (x) {
          return '<button type="button" role="tab" class="wd-ch' + (x.id === V.ch ? ' on' : '') + '" data-w="ch" data-id="' + x.id + '" data-tone="' + x.id + '" aria-selected="' + (x.id === V.ch) + '">' +
            '<i>' + (ICON.ch[x.icon] || ICON.ch.chat) + '</i><span>' + esc(x.name) + '</span><b class="wd-dot" hidden></b></button>';
        }).join('') + '</nav>' +
        (c.pin && !LS.pin[c.id] ? '<div class="wd-pin"><i aria-hidden="true">' + (ICON.ch[c.icon] || ICON.ch.chat) + '</i><p>' + esc(c.pin) + '</p><button type="button" class="wd-pin-x" data-w="pinx" aria-label="收起这条说明">' + ICON.close + '</button></div>' : '');
    } else if (V.sec === 'guild' && V.guild) {
      var g = V.guild;
      h = '<div class="wd-strip">' + img(g.badge, 'wd-strip-a') + '<div><b>' + esc(g.name) + ' <em class="wd-lv">Lv.' + g.level + '</em></b><small>' + g.count + ' 位会友 · 只有会友能看到这里的话</small></div>' +
        '<button type="button" class="wd-chip" data-w="g-home">公会主页</button></div>';
    } else if (V.sec === 'dm' && V.peer) {
      var f = (V.friends && V.friends[V.peer]) || V.users[V.peer] || {};
      h = '<div class="wd-strip">' +
        '<button type="button" class="wd-ic wd-ic-s" data-w="dmlist" aria-label="回到私聊列表">' + ICON.back + '</button>' +
        '<button type="button" class="wd-strip-who" data-w="user" data-id="' + esc(V.peer) + '">' + (f.avatar ? img(f.avatar, 'wd-strip-a') : '') +
          '<div><b>' + esc(peerName()) + '</b><small>' + (f.online ? '<i class="wd-ol-s"></i>在线 · ' : '') + '只有你们两个能看到</small></div></button>' +
        '<button type="button" class="wd-chip" data-w="visit" data-id="' + esc(V.peer) + '">' + ICON.house + '去 TA 小窝</button></div>';
    }
    bar.innerHTML = h;
    bar.hidden = !h;
    dots(); stat();
  }
  function composer() {
    var foot = $('.wd-foot', V.root), on = writing();
    foot.hidden = !on;
    if (!on) return;
    var inp = $('.wd-text', V.root), q = [];
    if (V.sec === 'world') { var c = chOf(V.ch); inp.placeholder = c.hint || '说给所有人听…'; q = c.quick || []; }
    else if (V.sec === 'guild') { inp.placeholder = '说给会友听…'; q = CC.guildQuick || []; }
    else { inp.placeholder = '悄悄跟 ' + peerName() + ' 说…'; q = CC.dmQuick || []; }
    inp.maxLength = maxLen() * 6;
    $('.wd-fic', V.root).innerHTML = V.sec === 'world' ? ICON.globe : V.sec === 'guild' ? ICON.guild : ICON.lock;
    $('.wd-quick', V.root).innerHTML = q.map(function (x, i) { return '<button type="button" data-w="quick" data-i="' + i + '">' + rich(x) + '</button>'; }).join('');
    $('.wd-quick', V.root).scrollLeft = 0;
    V.quick = q;
    stat(); fieldState();
  }

  // ---------------------------------------------------------------- 读
  function nearBottom() { var L = V.root && $('.wd-list', V.root); return !L || L.scrollHeight - L.scrollTop - L.clientHeight < 90; }
  function guildInfo(force) {
    var a = A();
    if (!force && V.guildAt && Date.now() - V.guildAt < 15000) return Promise.resolve(V.guild);
    return a.guild.mine().then(function (r) { V.guildAt = Date.now(); V.guild = r && r.ok && r.guild ? r.guild : null; return V.guild; });
  }
  function friendsInfo(force) {
    var a = A();
    if (!force && V.friendsAt && Date.now() - V.friendsAt < 8000) return Promise.resolve(V.friends);
    return a.friends.list().then(function (r) {
      V.friendsAt = Date.now(); V.friends = {};
      ((r && r.ok && r.friends) || []).forEach(function (f) { V.friends[f.uid] = f; });
      return V.friends;
    });
  }
  function load(soft) {
    var a = A(); if (!a || !V.open || V.loading) return;
    var sec = V.sec, req = ++V.req;
    V.loading = true; V.at = Date.now();
    function done() { if (req === V.req) V.loading = false; }
    function live() { return req === V.req && V.open && V.sec === sec; }
    if (sec === 'world') {
      var ch = V.ch;
      a.world.history({ ch: ch }).then(function (r) {
        if (!live()) return; done();
        if (!r || !r.ok) { if (!soft) hold(errText(r)); return; }
        V.latest = r.latest || {}; if (typeof r.left === 'number') V.left = r.left; V.online = r.online || 0;
        show(r, soft); markSeen(); dots(); stat();
      }, done);
    } else if (sec === 'guild') {
      guildInfo(!soft).then(function (g) {
        if (!live()) return;
        if (!g) { done(); if (!soft || !$('[data-w="g-find"]', V.root)) { renderBar(); composer(); guildEmpty(); } return; }
        if (!soft) { renderBar(); composer(); }
        return a.chat.history('g:' + g.id).then(function (r) {
          if (!live()) return; done();
          if (!r || !r.ok) { if (!soft) hold(errText(r)); return; }
          show(r, soft); read('g:' + g.id);
        });
      }).catch(done);
    } else if (!V.peer) {
      Promise.all([a.chat.threads(), friendsInfo(!soft)]).then(function (rs) {
        if (!live()) return; done();
        dmList(rs[0], soft);
      }, done);
    } else {
      var uid = V.peer;
      friendsInfo(false).then(function () {
        if (!live()) return;
        if (!soft) { renderBar(); composer(); }
        return a.chat.history('dm:' + uid).then(function (r) {
          if (!live() || V.peer !== uid) return; done();
          if (!r || !r.ok) { if (!soft) hold(errText(r)); return; }
          show(r, soft); read('dm:' + uid);
        });
      }).catch(done);
    }
  }
  function hold(t) { $('.wd-list', V.root).innerHTML = '<p class="wd-hold">' + esc(t) + '</p>'; }
  function read(t) {
    var a = A(); if (!a) return;
    a.chat.read(t).then(function () { refreshUnread(); if (window.NaiwaSocial && NaiwaSocial.poll) NaiwaSocial.poll(); });
  }
  function refreshUnread() {
    var a = A(); if (!a || !V.open) return;
    a.chat.threads().then(function (r) {
      if (!r || !r.ok) return;
      var u = { guild: 0, dm: 0 };
      r.threads.forEach(function (t) { if (t.id === tid()) return; u[t.kind === 'guild' ? 'guild' : 'dm'] += t.unread | 0; });
      V.unread = u; badges();
    });
  }
  function badges() {
    if (!V.root) return;
    ['guild', 'dm'].forEach(function (k) {
      var b = $('.wd-sec[data-id="' + k + '"] .wd-badge', V.root); if (!b) return;
      var n = V.unread[k] | 0; b.hidden = !n; b.textContent = n > 99 ? '99+' : n;
    });
  }
  function show(r, soft) {
    var L = $('.wd-list', V.root);
    V.me = r.me; V.users = r.users || {};
    var near = nearBottom(), before = V.ids.slice();
    paint(r.messages || []);
    if (V.firstPaint || !soft || near) { L.scrollTop = L.scrollHeight; V.firstPaint = false; V.unseenNew = 0; }
    else V.unseenNew += V.ids.filter(function (id) { return before.indexOf(id) < 0 && V.msgs[id] && V.msgs[id].from !== V.me; }).length;
    newPill();
  }
  function stat() {
    var s = $('.wd-stat', V.root);
    if (s) s.innerHTML = V.sec === 'world' ? '<i class="wd-live" aria-hidden="true"></i>' + (V.online ? '约 ' + V.online + ' 位奶蛙主人在线' : '世界频道') :
      V.sec === 'guild' ? (V.guild ? '公会「' + esc(V.guild.name) + '」' : '公会聊天') : V.peer ? '和 ' + esc(peerName()) + ' 私聊' : '好友私聊';
    var l = $('.wd-left', V.root); if (!l) return;
    var t = '', low = false;
    if (V.sec === 'world') { t = '所有奶蛙主人都能看到' + (V.left == null ? '' : V.left > 0 ? ' · 今天还能说 ' + V.left + ' 句' : ' · 今天说得够多啦，明天再来'); low = V.left != null && V.left <= 5; }
    else if (V.sec === 'guild' && V.guild) { var gc = (CFG.guild && CFG.guild.chatContrib) || {}; t = '只有「' + V.guild.name + '」的会友能看到' + (gc.perDay ? ' · 每天前 ' + gc.perDay + ' 句加公会贡献' : ''); }
    else if (V.sec === 'dm' && V.peer) t = '只有你和 ' + peerName() + ' 能看到 · 常聊天会加亲密度';
    l.innerHTML = (V.sec === 'world' ? ICON.globe : V.sec === 'guild' ? ICON.guild : ICON.lock) + '<span>' + esc(t) + '</span>';
    l.classList.toggle('low', low);
  }
  function markSeen() {
    if (V.sec !== 'world') return;
    var t = V.latest[V.ch] || 0;
    if (t && (LS.seen[V.ch] || 0) < t) { LS.seen[V.ch] = t; saveLocal(); }
  }
  function dots() {
    if (!V.root) return;
    CHS.forEach(function (c) {
      var d = $('.wd-ch[data-id="' + c.id + '"] .wd-dot', V.root); if (!d) return;
      d.hidden = c.id === V.ch || !(V.latest[c.id] > (LS.seen[c.id] || 0));
    });
  }
  function newPill() {
    var b = V.root && $('.wd-new', V.root); if (!b) return;
    b.hidden = !V.unseenNew;
    $('span', b).textContent = V.unseenNew + ' 条新消息';
  }

  // ---------------------------------------------------------------- 画消息（三种聊天共用）
  function bodyOf(m, mine) {
    var big = !m.reply && (m.emote && !m.text ? m.emote : (!m.emote ? ET.lone(m.text) : ''));
    if (big) return { big: big };
    var quote = m.reply ? '<span class="wd-q"><b>' + esc(m.reply.from === V.me ? '我' : m.reply.name) + '</b>' + rich(m.reply.text) + '</span>' : '';
    return { html: quote + (m.emote ? img(m.emote, 'wd-em') : '') + (m.text ? '<span class="wd-t">' + rich(m.text) + '</span>' : '') };
  }
  function paint(list) {
    var me = V.me, h = '', prev = null, lastT = 0, sec = V.sec;
    V.msgs = {}; V.ids = [];
    if (!list.length) {
      var e = sec === 'world' ? ['这里还静悄悄的', chOf(V.ch).name + '频道还没有人说话，来当第一个吧～'] :
        sec === 'guild' ? ['会友们还没说话', '打个招呼吧，每天前几句还加公会贡献～'] : ['还没聊过天', '打个招呼吧～点笑脸可以把表情插进话里'];
      h = '<div class="wd-empty">' + img('egg-yellow-happy', 'wd-empty-i') + '<b>' + e[0] + '</b><p>' + e[1] + '</p></div>';
    }
    list.forEach(function (m) {
      var u = V.users[m.from] || { name: '奶蛙主人', avatar: CFG.emotes[0].id };
      V.msgs[m.id] = { id: m.id, from: m.from, name: u.name, text: m.text, emote: m.emote };
      V.ids.push(m.id);
      var mine = m.from === me;
      var sep = !lastT || m.at - lastT > 10 * 60000 || dayKey(m.at) !== dayKey(lastT);
      if (sep) h += '<p class="wd-time"><span>' + dayLabel(m.at) + ' ' + hm(m.at) + '</span></p>';
      var cont = !sep && prev && prev.from === m.from && m.at - prev.at < 3 * 60000;
      lastT = m.at; prev = m;
      var toMe = !mine && m.reply && m.reply.from === me;
      var b = bodyOf(m, mine);
      var tag = sec === 'world' && u.guild ? '<button type="button" class="wd-gtag" data-w="guild" data-id="' + esc(u.guild.id) + '" aria-label="看看公会 ' + esc(u.guild.name) + '">' + esc(u.guild.name) + '</button>' : '';
      var title = u.title && Card.titleOf ? Card.titleOf(u.title) : null;
      var tchip = title && title.rarity && title.rarity !== 'R' ? '<em class="wd-title-chip r-' + title.rarity + '">' + esc(title.name) + '</em>' : '';
      var showWho = !cont && !(sec === 'dm' && !mine);      // 私聊里对方是谁很清楚，不重复写名字
      h += '<div class="wd-m' + (mine ? ' me' : '') + (cont ? ' cont' : '') + (toMe ? ' tome' : '') + (sec === 'dm' && !mine && !cont ? ' dm' : '') + '" data-mid="' + esc(m.id) + '">' +
        (mine ? '' : cont ? '<span class="wd-ava-gap"></span>' : '<button type="button" class="wd-ava" data-w="user" data-id="' + esc(m.from) + '" aria-label="看看 ' + esc(u.name) + '">' + img(u.avatar, '') + (u.online ? '<i class="wd-ol"></i>' : '') + '</button>') +
        '<div class="wd-c">' +
          (showWho ? '<div class="wd-who">' + (mine ? '<time>' + hm(m.at) + '</time><b>我</b>' : '<b>' + esc(u.name) + '</b>' + tchip + tag + '<time>' + hm(m.at) + '</time>') + '</div>' : '') +
          (toMe ? '<small class="wd-tome">回复了你</small>' : '') +
          (b.big ? '<button type="button" class="wd-e" data-w="msg" data-id="' + esc(m.id) + '" aria-label="' + esc(u.name) + ' 的表情">' + img(b.big, 'wd-em-big') + '</button>'
                 : '<button type="button" class="wd-b" data-w="msg" data-id="' + esc(m.id) + '" data-bubble-skin="' + esc(m.bubble || 'social-cream') + '">' + b.html + '</button>') +
        '</div></div>';
    });
    $('.wd-list', V.root).innerHTML = h;
  }
  // 私聊列表：聊过的在上（最后一句、时间、未读），没聊过的好友在下（打个招呼）
  function dmList(r, soft) {
    var L = $('.wd-list', V.root), top = L.scrollTop;
    var threads = (r && r.ok ? r.threads : []).filter(function (t) { return t.kind === 'dm'; });
    var had = {}, h = '';
    var fr = V.friends || {};
    if (!Object.keys(fr).length && !threads.length) {
      L.innerHTML = '<div class="wd-empty">' + img('egg-green-smile', 'wd-empty-i') + '<b>还没有好友</b><p>私聊只能和好友聊。先去加几个好友吧——在世界频道点别人的头像也能加。</p>' +
        '<button type="button" class="wd-btn pri wd-mid" data-w="friends">去加好友</button></div>';
      return;
    }
    h += '<p class="wd-cap">' + ICON.lock + '私聊只有你和好友两个人能看到</p>';
    threads.forEach(function (t) {
      var p = t.peer || {}, uid = p.uid; if (!uid) return; had[uid] = 1;
      var f = fr[uid] || p, last = t.last;
      var pre = last ? (last.from !== uid ? '我：' : '') + (last.text ? rich(last.text) : last.emote ? img(last.emote, 'ex-i') : '') : '';
      h += '<button type="button" class="wd-row' + (t.unread ? ' new' : '') + '" data-w="dm" data-id="' + esc(uid) + '">' +
        '<span class="wd-row-a">' + img(f.avatar || p.avatar, '') + (f.online ? '<i class="wd-ol"></i>' : '') + '</span>' +
        '<span class="wd-row-m"><b>' + esc(f.remark || f.name || p.name) + '</b><small>' + pre + '</small></span>' +
        '<span class="wd-row-r">' + (last ? '<time>' + shortTime(last.at) + '</time>' : '') + (t.unread ? '<em>' + (t.unread > 99 ? '99+' : t.unread) + '</em>' : '') + '</span></button>';
    });
    var rest = Object.keys(fr).filter(function (k) { return !had[k]; }).map(function (k) { return fr[k]; });
    if (rest.length) {
      h += '<p class="wd-cap">还没聊过的好友</p>';
      rest.forEach(function (f) {
        h += '<button type="button" class="wd-row quiet" data-w="dm" data-id="' + esc(f.uid) + '">' +
          '<span class="wd-row-a">' + img(f.avatar, '') + (f.online ? '<i class="wd-ol"></i>' : '') + '</span>' +
          '<span class="wd-row-m"><b>' + esc(f.remark || f.name) + '</b><small>' + esc(f.sign || (f.online ? '在线' : '')) + '</small></span>' +
          '<span class="wd-row-r"><span class="wd-hi">打个招呼</span></span></button>';
      });
    }
    h += '<div class="wd-more"><p>想和更多人私聊？在世界频道点别人的头像就能加好友。</p><button type="button" class="wd-chip" data-w="friends">去加好友</button></div>';
    L.innerHTML = h;
    if (soft) L.scrollTop = top;
  }
  function guildEmpty() {
    $('.wd-list', V.root).innerHTML = '<div class="wd-empty">' + img('egg-yellow-joy', 'wd-empty-i') + '<b>还没有加入公会</b>' +
      '<p>加入公会以后，这里就是只有会友能看到的聊天室。每天签到有奖励，还能一起打魔龙。<br>在世界频道「公会招募」里也能找到正在招人的公会。</p>' +
      '<div class="wd-two"><button type="button" class="wd-btn" data-w="recruit">看看谁在招人</button><button type="button" class="wd-btn pri" data-w="g-find">去找公会</button></div></div>';
  }

  // ---------------------------------------------------------------- 写
  function fieldState() {
    if (!V.root) return;
    var inp = $('.wd-text', V.root), v = inp.value, n = ET.count(v), max = maxLen(), en = ET.emotes(v);
    var c = $('.wd-count', V.root);
    c.hidden = n < max - 15 && en <= ET.max; c.textContent = en > ET.max ? '表情 ' + en + ' / ' + ET.max : n + ' / ' + max;
    c.classList.toggle('over', n > max || en > ET.max);
    $('.wd-send', V.root).disabled = !v.trim() || n > max || en > ET.max || V.sending;
    // 话里有表情时，在上面给个“发出去是这样”的小预览
    var pv = $('.wd-preview', V.root), lone = ET.lone(v);
    keepBottom(function () {
      pv.hidden = !en;
      if (en) $('p', pv).innerHTML = lone ? img(lone, 'wd-pv-big') + '<small>只有一个表情，会发成大表情</small>' : rich(v);
    });
  }
  function cut(n) {
    var inp = $('.wd-text', V.root), p = inp.selectionStart != null && document.activeElement === inp ? inp.selectionStart : (V.caret ? V.caret[0] : inp.value.length);
    var v = inp.value, k = ET.backLen(v.slice(0, p)) || n || 1;
    if (p <= 0) return;
    inp.value = v.slice(0, p - k) + v.slice(p);
    V.caret = [p - k, p - k];
    try { inp.setSelectionRange(p - k, p - k); } catch (e) {}
    fieldState();
  }
  function insertEmote(id) {
    var inp = $('.wd-text', V.root), tok = ET.token(id); if (!tok) return;
    var v = inp.value;
    if (ET.emotes(v) >= ET.max) { toast('一句话最多插 ' + ET.max + ' 个表情'); return; }
    var c = V.caret && V.caret[0] <= v.length ? V.caret : [v.length, v.length];
    inp.value = v.slice(0, c[0]) + tok + v.slice(c[1]);
    var at = c[0] + tok.length; V.caret = [at, at];
    try { inp.setSelectionRange(at, at); } catch (e) {}
    fieldState();
  }
  function send() {
    var a = A(); if (!a || !V.open || V.sending || !writing()) return;
    var inp = $('.wd-text', V.root), text = inp.value;
    if (!text.trim()) return;
    if (ET.count(text) > maxLen()) { toast(Net.text('long')); return; }
    if (ET.emotes(text) > ET.max) { toast(Net.text('emotes')); return; }
    if (V.sec === 'world' && Date.now() < V.cool) { toast('说得太快啦，歇 ' + Math.ceil((V.cool - Date.now()) / 1000) + ' 秒再说'); return; }
    var lone = ET.lone(text);
    if (!lone) {
      if (!window.NaiwaTextGuard || typeof window.NaiwaTextGuard.validate !== 'function') {
        if (!window.__NAIWA_WEB_EDITION__) { toast('内容安全组件加载失败，请稍后重试'); return; }
      } else {
        var tg = window.NaiwaTextGuard.validate(text, 'chat', true);
        if (!tg || !tg.ok) { toast((tg && tg.message) || '内容包含不适宜词汇，请修改后重试'); return; }
      }
    }
    var body = lone ? { text: '', emote: lone } : { text: text, emote: '' };     // 只有一个表情：发成大表情（旧版本也看得到）
    if (V.reply) body.reply = V.reply.id;
    var sec = V.sec, t = tid(), p;
    if (sec === 'world') { body.ch = V.ch; p = a.world.send(body); }
    else p = a.chat.send(t, body);
    V.sending = true; fieldState();
    p.then(function (r) {
      V.sending = false;
      if (!V.open) return;
      if (!r || !r.ok) { fieldState(); toast(errText(r)); return; }
      inp.value = ''; V.caret = null;
      if (typeof r.left === 'number') V.left = r.left;
      if (r.contrib) toast('公会贡献 +' + r.contrib);
      else if (r.pts && sec === 'dm') toast('和 ' + peerName() + ' 的亲密度 +' + r.pts);
      setReply(null); toggleEmotes(false);
      if (sec === 'world') { V.cool = Date.now() + (WC.gapMs || 6000); coolAnim(); }
      fieldState(); stat();
      if (V.sec === sec && tid() === t) load(false);
    }, function () { V.sending = false; fieldState(); toast(Net.text('net')); });
  }
  function coolAnim() {
    var b = $('.wd-send', V.root), ms = Math.max(0, V.cool - Date.now());
    b.style.setProperty('--wd-cool', ms + 'ms');
    b.classList.remove('cooling'); void b.offsetWidth; b.classList.add('cooling');
    clearTimeout(V.coolT); V.coolT = setTimeout(function () { b.classList.remove('cooling'); }, ms);
  }
  function keepBottom(fn) {
    var near = nearBottom(); fn();
    if (near && V.root) { var L = $('.wd-list', V.root); L.scrollTop = L.scrollHeight; }
  }
  function setReply(m) {
    V.reply = m || null;
    var bar = V.root && $('.wd-replying', V.root); if (!bar) return;
    keepBottom(function () { bar.hidden = !m; });
    if (m) {
      $('p', bar).innerHTML = '回复 <b>' + esc(m.from === V.me ? '我自己' : m.name) + '</b>：' + (m.text ? rich(m.text) : m.emote ? img(m.emote, 'ex-i') : '');
      var inp = $('.wd-text', V.root); try { inp.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  function toggleEmotes(on) {
    V.emote = on == null ? !V.emote : !!on;
    if (!V.root) return;
    keepBottom(function () { $('.wd-emotes', V.root).hidden = !V.emote; });
    var b = $('.wd-emo', V.root); b.classList.toggle('on', V.emote); b.setAttribute('aria-expanded', V.emote);
    b.innerHTML = V.emote ? ICON.kbd : ICON.smile;
    b.setAttribute('aria-label', V.emote ? '收起表情' : '表情');
  }

  // ---------------------------------------------------------------- 小弹窗
  function pop(html, cls) {
    var p = $('.wd-pop', V.root);
    p.className = 'wd-pop' + (cls ? ' ' + cls : '');
    p.innerHTML = '<div class="wd-sheet" role="dialog" aria-modal="true">' + html + '</div>';
    p.hidden = false;
    setTimeout(function () { var b = $('.wd-sheet button', p); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }, 30);
    return p;
  }
  function closePop() { var p = V.root && $('.wd-pop', V.root); if (p) { p.hidden = true; p.innerHTML = ''; } }
  function msgMenu(mid) {
    var m = V.msgs[mid]; if (!m) return;
    var mine = m.from === V.me;
    var acts = '<button type="button" data-w="m-reply" data-id="' + esc(mid) + '">' + ICON.reply + '<span>回复</span></button>';
    if (!mine) acts += '<button type="button" data-w="user" data-id="' + esc(m.from) + '">' + ICON.card + '<span>看看 TA</span></button>';
    if (!mine && V.sec === 'world') acts += '<button type="button" class="bad" data-w="m-report" data-id="' + esc(mid) + '">' + ICON.flagr + '<span>举报</span></button>';
    pop('<div class="wd-peek"><p><b>' + esc(mine ? '我' : m.name) + '</b>' + (m.emote ? img(m.emote, 'ex-i') : '') + rich(m.text || '') + '</p></div>' +
      '<div class="wd-acts">' + acts + '</div><button type="button" class="wd-cancel" data-w="popx">取消</button>', 'menu');
  }
  function userCard(uid) {
    var u = V.users[uid] || (V.friends && V.friends[uid]); if (!u) return;
    var t = u.title && Card.titleOf ? Card.titleOf(u.title) : null;
    var mine = uid === V.me, isFriend = !!(V.friends && V.friends[uid]);
    pop('<div class="wd-ucard">' + img(u.avatar, 'wd-ucard-a') +
        '<div><b>' + esc(u.remark || u.name) + '</b>' + (t ? '<em class="wd-title-chip r-' + t.rarity + '">' + esc(t.name) + '</em>' : '') +
        '<small>' + (u.online ? '<i class="wd-ol-s"></i>在线' : '刚刚来过') + (u.power ? ' · 探险战力 ' + u.power : '') + '</small>' +
        (u.guild ? '<small>公会：' + esc(u.guild.name) + '</small>' : '') +
        (u.sign ? '<p>' + esc(u.sign) + '</p>' : '') + '</div></div>' +
      (mine ? '' : '<div class="wd-two"><button type="button" class="wd-btn" data-w="u-card" data-id="' + esc(uid) + '">看完整名片</button>' +
        (isFriend ? (V.sec === 'dm' && V.peer === uid ? '<button type="button" class="wd-btn pri" data-w="visit" data-id="' + esc(uid) + '">去 TA 小窝</button>' : '<button type="button" class="wd-btn pri" data-w="dm" data-id="' + esc(uid) + '">私聊</button>')
                  : '<button type="button" class="wd-btn pri" data-w="u-add" data-id="' + esc(uid) + '">加好友</button>') + '</div>') +
      (mine || isFriend ? '' : '<p class="wd-fine">加了好友才能私聊。不想看到 TA？在完整名片里可以拉黑。</p>') +
      '<button type="button" class="wd-cancel" data-w="popx">关闭</button>', 'card');
  }
  function guildCard(gid) {
    var a = A(); if (!a) return;
    pop('<p class="wd-hold">稍等一下…</p>', 'card');
    a.guild.get(gid).then(function (r) {
      if (!V.open || $('.wd-pop', V.root).hidden) return;
      if (!r || !r.ok) { pop('<p class="wd-hold">' + esc(errText(r)) + '</p><button type="button" class="wd-cancel" data-w="popx">关闭</button>', 'card'); return; }
      var g = r.guild, full = g.count >= g.cap;
      guildInfo(true).then(function (mine) {
        var own = mine && mine.id === g.id;
        var btn = own ? '<button type="button" class="wd-btn pri" data-w="sec" data-id="guild">这是我的公会，去公会聊天</button>' :
          mine ? '<p class="wd-fine">你已经在公会「' + esc(mine.name) + '」里啦，要先退出才能换。</p>' :
          g.applied ? '<p class="wd-fine">已经申请过了，等会长审批吧。</p>' :
          full ? '<p class="wd-fine">这个公会满员了。</p>' :
          '<button type="button" class="wd-btn pri" data-w="g-join" data-id="' + esc(g.id) + '">' + (g.joinMode === 'open' ? '加入公会' : '申请加入') + '</button>';
        pop('<div class="wd-gcard">' + img(g.badge, 'wd-ucard-a') + '<div><b>' + esc(g.name) + ' <em class="wd-lv">Lv.' + g.level + '</em></b>' +
            '<small>' + g.count + ' / ' + g.cap + ' 人 · ' + (g.joinMode === 'open' ? '直接加入' : '需要审批') + (g.leader ? ' · 会长 ' + esc(g.leader.name) : '') + '</small>' +
            '<p>' + esc(g.notice || '') + '</p></div></div>' + btn +
          '<button type="button" class="wd-cancel" data-w="popx">关闭</button>', 'card');
      });
    });
  }
  function help() {
    var cap = WC.perDay || 60, gap = Math.round((WC.gapMs || 6000) / 1000), gc = (CFG.guild && CFG.guild.chatContrib) || {};
    pop('<h3>三种聊天，有什么不同？</h3><ul class="wd-rules">' +
        '<li data-k="world"><i>' + ICON.globe + '</i><p><b>世界 · 所有人可见</b>所有奶蛙主人都能看到。分综合、公会招募、晒一晒、新手问答四个小频道。每句隔 ' + gap + ' 秒，一天一共 ' + cap + ' 句。</p></li>' +
        '<li data-k="guild"><i>' + ICON.guild + '</i><p><b>公会 · 只有会友可见</b>同一个公会的会友才能看到。' + (gc.perDay ? '每天前 ' + gc.perDay + ' 句给公会加贡献。' : '') + '</p></li>' +
        '<li data-k="dm"><i>' + ICON.dm + '</i><p><b>私聊 · 只有你俩可见</b>只有你和这位好友能看到。要先加好友；常聊天会加亲密度。</p></li>' +
        '<li data-k="emote"><i>' + img('egg-yellow-happy', '') + '</i><p><b>表情插进话里</b>点输入框左边的笑脸，点一个表情，它就插进话里（输入框里显示成 [开心]，发出去是小奶蛋）。只发一个表情，就是大表情。一句最多 ' + ET.max + ' 个。</p></li>' +
        '<li data-k="safe"><i>' + ICON.lock + '</i><p><b>保护自己</b>不发链接、号码和联系方式。世界频道里不舒服的话点一下就能举报；点头像看完整名片可以拉黑。</p></li>' +
      '</ul><button type="button" class="wd-btn pri wd-wide" data-w="popx">知道啦</button>', 'card');
  }
  function confirm(text, ok, fn) {
    pop('<p class="wd-ask">' + esc(text) + '</p><div class="wd-two"><button type="button" class="wd-btn" data-w="popx">再想想</button><button type="button" class="wd-btn bad" data-w="ok">' + esc(ok) + '</button></div>', 'card');
    V.okFn = fn;
  }

  // ---------------------------------------------------------------- 点击
  function onClick(ev) {
    var p = $('.wd-pop', V.root);
    if (ev.target === p) { closePop(); return; }
    var t = ev.target.closest('[data-w]'); if (!t || !V.root.contains(t)) return;
    var w = t.dataset.w, id = t.dataset.id, a = A();
    switch (w) {
      case 'close': backOut(); break;
      case 'help': help(); break;
      case 'sec': closePop(); showSec(id, id === 'dm' ? '' : undefined); break;
      case 'ch': showCh(id); break;
      case 'pinx': LS.pin[V.ch] = 1; saveLocal(); var pn = $('.wd-pin', V.root); if (pn) pn.remove(); break;
      case 'tobottom': var L = $('.wd-list', V.root); L.scrollTo({ top: L.scrollHeight, behavior: 'smooth' }); V.unseenNew = 0; newPill(); break;
      case 'quick':
        var q = (V.quick || [])[+t.dataset.i]; if (!q) break;
        var inp = $('.wd-text', V.root); inp.value = q; V.caret = [q.length, q.length]; fieldState();
        try { inp.focus({ preventScroll: true }); inp.setSelectionRange(q.length, q.length); } catch (e) {}
        break;
      case 'emotes': toggleEmotes(); if (!V.emote) { try { $('.wd-text', V.root).focus({ preventScroll: true }); } catch (e) {} } break;
      case 'emote': insertEmote(id); break;
      case 'ebs': cut(0); break;
      case 'send': send(); break;
      case 'unreply': setReply(null); break;
      case 'msg': msgMenu(id); break;
      case 'user': closePop(); userCard(id); break;
      case 'guild': guildCard(id); break;
      case 'popx': closePop(); break;
      case 'ok': var fn = V.okFn; V.okFn = null; closePop(); if (fn) fn(); break;
      case 'm-reply': closePop(); setReply(V.msgs[id]); break;
      case 'm-report':
        var m = V.msgs[id]; if (!m || !a) break;
        confirm('举报 ' + m.name + ' 的这条消息？「' + (m.text || '表情') + '」', '举报', function () {
          a.world.report(id, 'chat').then(function (r) { toast(r && r.ok ? '收到，谢谢你帮忙守护世界频道' : errText(r)); });
        });
        break;
      case 'dm': closePop(); showSec('dm', id); break;
      case 'dmlist': showSec('dm', ''); break;
      case 'visit': closePop(); close(); if (window.NaiwaSocial && NaiwaSocial.visit) NaiwaSocial.visit(id); break;
      case 'friends': close(); if (window.NaiwaSocial) NaiwaSocial.open('friends'); break;
      case 'recruit': V.ch = 'guild'; LS.ch = 'guild'; saveLocal(); showSec('world', undefined, true); break;
      case 'u-add':
        if (!a) break; t.disabled = true;
        a.friends.request(id, '').then(function (r) {
          if (!r || !r.ok) { t.disabled = false; toast(errText(r)); return; }
          toast(r.accepted != null ? '你们已经是好友啦' : '好友申请已发出');
          t.textContent = r.accepted != null ? '已是好友' : '等对方回应';
          V.friendsAt = 0;
        });
        break;
      case 'u-card': closePop(); if (window.NaiwaSocial && NaiwaSocial.user) NaiwaSocial.user(id); break;
      case 'g-home': case 'g-find': closePop(); close(); if (window.NaiwaSocial) NaiwaSocial.open('guild'); break;
      case 'g-join':
        if (!a) break; t.disabled = true;
        a.guild.join(id).then(function (r) {
          if (!r || !r.ok) { t.disabled = false; toast(errText(r)); return; }
          toast(r.joined ? '加入公会啦！去「公会」里打个招呼吧' : '申请已发出，等会长审批');
          V.guildAt = 0; closePop();
        });
        break;
    }
  }

  setInterval(function () {
    if (!V.open || document.hidden) return;
    var a = A();
    if (a && a.pump) try { a.pump(); } catch (e) {}
    if (Date.now() - V.at >= (WC.pollMs || 4000)) { load(true); refreshUnread(); }
    if (V.cool && Date.now() >= V.cool && V.root) { V.cool = 0; fieldState(); }
  }, 1000);

  // ---------------------------------------------------------------- 主页入口（右侧胶囊，好友下面；红点 = 私聊 + 公会未读）
  // 0.10.206：主页不再单独放“聊天”，并进“社交”（社交面板的“聊天”页签打开这里），红点也算进社交
  var SEPARATE_ENTRY = false;
  function ensureEntry() {
    var side = document.querySelector('#stage .side-tools'); if (!side) return;
    var b = side.querySelector('.nw-chat-entry');
    if (!SEPARATE_ENTRY) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('button');
      b.type = 'button'; b.className = 'round-tool nw-chat-entry'; b.setAttribute('aria-label', '聊天：世界、公会、私聊');
      b.innerHTML = ICON.chat + '<span>聊天</span><b class="nw-chat-dot" hidden></b>';
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(); });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { b.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
      var soc = side.querySelector('.nw-social-entry');
      side.insertBefore(b, soc ? soc.nextSibling : null);
    }
    var n = window.NaiwaSocial && NaiwaSocial.badges ? (NaiwaSocial.badges().unread | 0) : 0;
    var d = b.querySelector('.nw-chat-dot'); d.hidden = !n; d.textContent = n > 99 ? '99+' : n;
  }
  function boot() {
    if (!window.NaiwaHost || !NaiwaHost.when) { setTimeout(boot, 300); return; }
    NaiwaHost.when(function () { setInterval(ensureEntry, 800); ensureEntry(); });
  }

  window.NaiwaChat = {
    version: '0.1.0',
    open: open, close: close, back: function () { backOut(); },
    isOpen: function () { return V.open; },
    dm: function (uid) { return open('dm', uid); },
    thread: function (t) { t = String(t || ''); return t.indexOf('dm:') === 0 ? open('dm', t.slice(3)) : t.indexOf('g:') === 0 ? open('guild') : open('world'); },
    debug: null
  };
  // 0.10.201 的名字留着：NaiwaWorld.open(频道) 打开世界
  window.NaiwaWorld = { version: '0.2.0', open: function (ch) { return open('world', ch); }, close: close, isOpen: function () { return V.open && V.sec === 'world'; }, debug: window.NaiwaChat.debug };
  boot();
})();
