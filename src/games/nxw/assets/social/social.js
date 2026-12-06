/* 奶蛙小窝 0.10.183 · NaiwaSocial：好友、消息、公会、名片的界面
 *
 * 入口：主页右侧胶囊里的「好友」（在「祈福」下面），红点 = 新好友申请 + 未读消息 + 新来访 + 公会待审批 + 公会今天还没签到。
 * 所有联机数据都走 NaiwaSocial.adapter（现在是本机模拟 NaiwaSocialNet.mock()；正式后台换成 NaiwaSocialNet.http(...)）；
 * 扣费、发奖只走 NaiwaSocialStore（naiwa-social-v1 + 原存档星砂 / 饼干 + naiwa-nest-v1 碎晶，一起成功或一起退回）。
 * 去好友小窝看 social-visit.js；名片 social-card.js。
 */
(function () {
  'use strict';
  if (window.NaiwaSocial) return;
  var CFG = window.NaiwaSocialConfig, Store = window.NaiwaSocialStore, Card = window.NaiwaSocialCard, Net = window.NaiwaSocialNet, Visit = window.NaiwaSocialVisit;
  var H = function () { return window.NaiwaHost; };
  var A = null;
  var U = { open: false, tab: 'friends', view: null, root: null, body: null, cursor: '0', badges: {}, me: null, ready: false, lastPoll: 0, polling: false,
    guild: null, gsub: 'members', friends: null, ctx: {}, snapAt: 0, emoteOpen: false, createDraft: null, notified: {}, cache: {} };
  var esc = Card.esc;
  var LOCAL_ERR = { locked: '还没拥有', owned: '已经有啦', unbuyable: '这个不能直接买', nodata: '还没准备好', busy: '奶蛙正在忙，等它一下', poor: '星砂或饼干不够', save: '保存失败了，再试一次', error: '出了点小问题' };
  function errText(r) { var c = (r && (r.error || r.why)) || 'server'; return LOCAL_ERR[c] || Net.text(c); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function toast(t) { var h = H(); if (h) h.toast(t); }
  function checkText(value, scene, required) {
    if (!window.NaiwaTextGuard || typeof window.NaiwaTextGuard.validate !== 'function') {
      toast('内容安全组件加载失败，请稍后重试');
      return false;
    }
    var r = window.NaiwaTextGuard.validate(value, scene || 'default', required !== false);
    if (!r || !r.ok) {
      toast((r && r.message) || '内容包含不适宜词汇，请修改后重试');
      return false;
    }
    return true;
  }
  function ava(id, cls) { return '<img class="' + (cls || 'sx-ava') + '" alt="" src="' + Card.emoteUrl(id) + '">'; }
  function ago(t) {
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return '刚刚'; if (s < 3600) return Math.floor(s / 60) + ' 分钟前'; if (s < 86400) return Math.floor(s / 3600) + ' 小时前';
    var d = new Date(t + 8 * 3600000); return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日';
  }
  function fmtCost(c) {
    var p = []; c = c || {};
    if (c.sand) p.push(c.sand + ' 星砂'); if (c.cookies) p.push(c.cookies + ' 饼干'); if (c.shards) p.push(c.shards + ' 碎晶');
    return p.join(' + ');
  }
  function titleChip(id) { var t = Card.titleOf(id); return '<span class="sx-title r-' + t.rarity + '">' + esc(t.name) + '</span>'; }
  var ICON = {
    friends: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5c2.6 0 4.2 2.4 4.2 5.4 0 3.2-1.9 5.6-4.2 5.6S4.8 13.1 4.8 9.9C4.8 6.9 6.4 4.5 9 4.5z" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.5 7.2c2.1 0 3.6 2 3.6 4.5 0 2.7-1.6 4.7-3.6 4.7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="7.6" cy="9.3" r=".9" fill="currentColor"/><circle cx="10.6" cy="9.3" r=".9" fill="currentColor"/><path d="M4 20c.6-2.6 2.6-4 5-4s4.4 1.4 5 4M15.4 16.6c2.2.1 3.9 1.3 4.6 3.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m15 15 4.5 4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    smile: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9.3" cy="10.2" r="1.1" fill="currentColor"/><circle cx="14.7" cy="10.2" r="1.1" fill="currentColor"/><path d="M8.8 14c1.8 2 4.6 2 6.4 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12 19 5l-4 14-3.2-5.6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="m11.8 13.4 3.4-3.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'
    , globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 12h16M12 4c2.4 2.3 3.6 5 3.6 8s-1.2 5.7-3.6 8c-2.4-2.3-3.6-5-3.6-8S9.6 6.3 12 4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>'
  };
  // 0.10.202 世界 / 消息合并成「聊天」页签，点了打开统一的聊天页（chat.js：世界 / 公会 / 私聊）；没有 chat.js 时仍用旧的消息页
  var TABS = window.NaiwaChat ? [['friends', '好友'], ['chat', '聊天'], ['guild', '公会'], ['card', '名片']]
    : [['friends', '好友'], ['world', '世界'], ['chat', '消息'], ['guild', '公会'], ['card', '名片']];

  // ================================================================ 适配器、轮询
  function myHello() {
    var s = Store.load(), snap = null;
    try { snap = Card.snapshot(); } catch (e) {}
    return { uid: s.uid, name: s.name, avatar: s.avatar, sign: s.sign, card: s.card, title: s.title, bubble: s.bubble, snapshot: snap };
  }
  function useAdapter(a) {
    if (!a) return false;
    A = a; window.NaiwaSocial.adapter = a; U.cursor = '0'; U.ready = false;
    A.hello(myHello()).then(function (r) { if (r && r.ok) { U.ready = true; U.me = r.me; U.snapAt = Date.now(); poll(); } });
    return true;
  }
  // 名片和小窝快照改了就同步一次（最多一分钟一次，除非 force）
  function pushProfile(force) {
    if (!A || !U.ready) return;
    if (!force && Date.now() - U.snapAt < 60000) return;
    U.snapAt = Date.now();
    var m = myHello(); delete m.uid;
    A.profile.update(m).then(function (r) { if (r && r.ok) U.me = r.me; });
  }
  function poll() {
    if (!A || !U.ready || U.polling) return;
    U.polling = true; U.lastPoll = Date.now();
    try { if (A.pump) A.pump(); } catch (e) {}
    A.poll(U.cursor).then(function (r) {
      U.polling = false;
      if (!r || !r.ok) return;
      U.cursor = r.cursor; U.badges = r.badges || {};
      dot();
      retryReceipts();
      handleEvents(r.events || []);
    }, function () { U.polling = false; });
  }
  setInterval(function () {
    if (!A || !U.ready || document.hidden) return;
    var every = U.open || (Visit && Visit.active()) ? A.pollMs : A.idleMs;
    if (Date.now() - U.lastPoll >= every) poll();
  }, 1000);
  function name(u) { return u ? u.name : '好友'; }
  function handleEvents(evs) {
    if (!evs.length) return;
    var need = {};
    evs.forEach(function (e) {
      need[e.type] = true;
      if (U.notified[e.seq]) return; U.notified[e.seq] = 1;
      var u = e.uid && U.cache['u:' + e.uid];
      if (e.type === 'accepted') toast((u ? u.name : '对方') + ' 通过了你的好友申请');
      else if (e.type === 'visit' && !U.open) toast('有好友来你的小窝串门啦');
      else if (e.type === 'request' && !U.open) toast('收到新的好友申请');
      else if (e.type === 'guild') {
        if (e.what === 'approved') toast('加入公会「' + e.name + '」啦');
        else if (e.what === 'rejected') toast('公会「' + e.name + '」暂时没有通过申请');
        else if (e.what === 'levelup') toast('公会升到 ' + e.level + ' 级！');
        else if (e.what === 'apply' && !U.open) toast('有人申请加入你的公会');
      }
    });
    if (!U.open) return;
    var v = U.view;
    if (v && v.kind === 'chat') { if (need.message) loadChat(true); return; }
    if (v) return;
    if (U.tab === 'friends' && (need.accepted || need.request || need.rejected)) showTab('friends', true);
    else if (U.tab === 'chat' && need.message) showTab('chat', true);
    else if (U.tab === 'guild' && need.guild) showTab('guild', true);
  }

  // ================================================================ 奖励收据（保存失败的先记下，下次轮询再领；同一张只到账一次）
  function claim(rc) {
    if (!rc || !rc.id) return { ok: false };
    if (Store.paid(rc.id)) return { ok: true, dup: true, got: { cookies: 0, stars: 0 } };
    var s = Store.load(); s.credits['rc:' + rc.id] = rc; Store.save();
    var r = Store.pay(rc);
    if (r.ok) { var s2 = Store.load(); delete s2.credits['rc:' + rc.id]; Store.save(); }
    return r;
  }
  function retryReceipts() {
    var s = Store.load();
    Object.keys(s.credits).forEach(function (k) {
      if (k.indexOf('rc:') !== 0) return;
      var rc = s.credits[k];
      if (Store.paid(rc.id)) { delete Store.load().credits[k]; Store.save(); return; }
      var r = Store.pay(rc);
      if (r.ok) { delete Store.load().credits[k]; Store.save(); if (!r.dup) toast((rc.why || '奖励') + '到账啦'); }
    });
  }
  function gotText(g) { var p = []; if (g && g.cookies) p.push('饼干 +' + g.cookies); if (g && g.stars) p.push('星砂 +' + g.stars); return p.join('，'); }

  // ================================================================ 条件解锁（头衔、公会纹章）
  function unlock(part) {
    for (var k in part) U.ctx[k] = Math.max(U.ctx[k] || 0, part[k] | 0);
    try { var ps = window.NaiwaPets && NaiwaPets.state(); if (ps) U.ctx.pets = Object.keys(ps.pets || {}).length; } catch (e) {}
    try { var ex = Card.exp(); if (ex) U.ctx.power = ex.power; } catch (e) {}
    var got = Store.unlock(U.ctx);
    got.forEach(function (id) { var it = Store.info(id); if (it) toast('解锁' + (it.ns === 'title' ? '头衔' : '名片') + '「' + it.name + '」'); });
  }

  // ================================================================ 入口和红点
  function ensureEntry() {
    var side = $('#stage .side-tools'); if (!side) return;
    var b = side.querySelector('.nw-social-entry');
    if (!b) {
      b = el('button', 'round-tool nw-social-entry', ICON.friends + '<span>社交</span><b class="nw-social-dot" hidden></b>');
      b.type = 'button'; b.setAttribute('aria-label', '社交：好友、聊天、公会、名片');
      b.addEventListener('click', function () { open(); });
      var wish = side.querySelector('.nw-wish-entry');
      side.insertBefore(b, wish ? wish.nextSibling : side.firstChild);
    }
    dot();
  }
  function count() {
    var b = U.badges || {};
    return (b.requests | 0) + (b.unread | 0) + (b.visits | 0) + (b.applies | 0) + (b.signable ? 1 : 0) + Store.fresh();
  }
  function dot() {
    var d = $('.nw-social-entry .nw-social-dot'); if (d) d.hidden = !count();
    if (!U.root) return;
    var b = U.badges || {};
    TABS.forEach(function (t) {
      var n = t[0] === 'friends' ? (b.requests | 0) + (b.visits | 0) : t[0] === 'chat' ? b.unread | 0 : t[0] === 'guild' ? (b.applies | 0) + (b.signable ? 1 : 0) : t[0] === 'card' ? Store.fresh() : 0;
      var x = $('.sx-tab[data-tab="' + t[0] + '"] b', U.root); if (x) { x.hidden = !n; x.textContent = n > 99 ? '99+' : n; }
    });
  }

  // ================================================================ 外壳
  function build() {
    var R = el('div', 'sx-layer'); R.hidden = true;
    R.innerHTML =
      '<div class="sx-sheet" role="dialog" aria-modal="true" aria-label="好友与公会">' +
        '<header class="sx-head"><button type="button" class="sx-ic sx-backbtn" data-do="back" aria-label="返回" hidden>' + ICON.back + '</button>' +
        '<h2 class="sx-h">好友</h2><span class="sx-mode" title="现在的好友、公会都是本机模拟的，不联网"></span>' +
        '<button type="button" class="sx-ic" data-do="close" aria-label="关闭">' + ICON.close + '</button></header>' +
        '<nav class="sx-tabs" role="tablist">' + TABS.map(function (t) { return '<button type="button" role="tab" class="sx-tab" data-tab="' + t[0] + '">' + t[1] + '<b hidden></b></button>'; }).join('') + '</nav>' +
        '<div class="sx-body"></div>' +
      '</div>';
    R.addEventListener('click', onClick);
    R.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); if (U.view) back(); else close(); }
      if (ev.key === 'Enter' && ev.target.matches('.sx-input-row input')) { ev.preventDefault(); var b = ev.target.parentNode.querySelector('[data-do]'); if (b) b.click(); }
    });
    R.addEventListener('pointerdown', function (ev) { if (ev.target === R) close(); });
    document.body.appendChild(R);
    U.root = R; U.body = $('.sx-body', R);
    return R;
  }
  function open(tab) {
    if (!A) {
      if (window.NaiwaAliyunCloud && typeof window.NaiwaAliyunCloud.ensureSocial === 'function') {
        window.NaiwaAliyunCloud.ensureSocial();
      }
      if (!A) { toast('正在连接小窝服务器，请稍候再试'); return; }
    }
    if ((tab === 'chat' || tab === 'world') && window.NaiwaChat) { if (Visit && Visit.active()) Visit.exit('social'); NaiwaChat.open(tab === 'world' ? 'world' : 'dm'); return; }
    if (Visit && Visit.active()) Visit.exit('social');
    if (!U.root) build();
    U.open = true; U.root.hidden = false;
    document.documentElement.classList.add('nw-social-on');
    $('.sx-mode', U.root).textContent = '';
    U.view = null;
    showTab(tab || (window.NaiwaChat ? (U.tab && U.tab !== 'chat' && U.tab !== 'world' ? U.tab : 'friends') : U.badges.unread ? 'chat' : U.tab || 'friends'));
    pushProfile(false);
    poll();
    setTimeout(function () { var c = $('.sx-tab.on', U.root); if (c) try { c.focus({ preventScroll: true }); } catch (e) {} }, 30);
  }
  function close() {
    if (!U.root) return;
    U.open = false; U.root.hidden = true; U.view = null; U.emoteOpen = false;
    document.documentElement.classList.remove('nw-social-on');
    Store.seeAll(); dot();
  }
  function setHead(title, canBack) {
    $('.sx-h', U.root).textContent = title;
    $('.sx-backbtn', U.root).hidden = !canBack;
    $('.sx-tabs', U.root).hidden = !!canBack;
    U.root.classList.toggle('sx-sub', !!canBack);
  }
  function showTab(tab, keepScroll) {
    if ((tab === 'world' || tab === 'chat') && window.NaiwaChat && NaiwaChat.open(tab === 'world' ? 'world' : 'dm')) return;
    U.tab = tab; U.view = null; U.emoteOpen = false;
    $$('.sx-tab', U.root).forEach(function (b) { var on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    setHead({ friends: '好友', world: '世界频道', chat: '消息', guild: '公会', card: '我的名片' }[tab], false);
    var top = keepScroll ? U.body.scrollTop : 0;
    if (tab === 'friends') pageFriends(top);
    else if (tab === 'chat') pageThreads(top);
    else if (tab === 'world') pageWorld(top);
    else if (tab === 'guild') pageGuild(top);
    else pageCard(top);
    dot();
  }
  function back() {
    var v = U.view;
    if (v && v.from) {
      var f = v.from; U.view = null;
      if (f.kind === 'user') return openUser(f.uid, f.from);
      if (f.kind === 'reqs') return pageRequests();
      if (f.kind === 'visits') return pageVisits();
      if (f.kind === 'blocks') return pageBlocks();
    }
    showTab(U.tab);
  }
  function loading() { U.body.innerHTML = '<p class="sx-loading">稍等一下…</p>'; }
  function paint(html, top) { U.body.innerHTML = html; U.body.scrollTop = top || 0; }
  function sub(view, title) { U.view = view; setHead(title, true); }

  // ---- 小确认框
  function ask(text, okLabel, fn, danger) {
    var m = el('div', 'sx-ask', '<div class="sx-ask-box" role="alertdialog"><p>' + esc(text) + '</p><div class="sx-ask-row"><button type="button" class="sx-btn" data-a="no">再想想</button><button type="button" class="sx-btn ' + (danger ? 'sx-danger' : 'sx-pri') + '" data-a="ok">' + esc(okLabel) + '</button></div></div>');
    m.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-a]'); if (!b && ev.target !== m) return;
      m.remove(); if (b && b.dataset.a === 'ok') fn();
    });
    U.root.appendChild(m);
    setTimeout(function () { var b = $('[data-a="ok"]', m); if (b) b.focus(); }, 20);
  }
  // ---- 输入框弹窗（备注、公告）
  function prompt(title, value, max, fn, multi) {
    var m = el('div', 'sx-ask', '<div class="sx-ask-box"><p><b>' + esc(title) + '</b></p>' +
      (multi ? '<textarea maxlength="' + max * 2 + '" rows="4"></textarea>' : '<input type="text" maxlength="' + max * 2 + '">') +
      '<small class="sx-count"></small><div class="sx-ask-row"><button type="button" class="sx-btn" data-a="no">取消</button><button type="button" class="sx-btn sx-pri" data-a="ok">好的</button></div></div>');
    var inp = $('input,textarea', m); inp.value = value || '';
    var cnt = $('.sx-count', m), upd = function () { cnt.textContent = Store.len(inp.value) + ' / ' + max; cnt.classList.toggle('over', Store.len(inp.value) > max); };
    inp.addEventListener('input', upd); upd();
    m.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'ok') { if (Store.len(inp.value) > max) return; m.remove(); fn(inp.value); } else m.remove();
    });
    U.root.appendChild(m);
    setTimeout(function () { inp.focus(); }, 20);
  }

  // ================================================================ 好友页
  function userRow(u, right, sub2) {
    U.cache['u:' + u.uid] = u;
    return '<div class="sx-row" data-do="user" data-id="' + esc(u.uid) + '">' + ava(u.avatar) +
      '<div class="sx-main"><b>' + esc(u.remark || u.name) + (u.remark ? '<small> (' + esc(u.name) + ')</small>' : '') + '</b>' +
      '<small>' + (u.online ? '<i class="sx-on"></i>在线' : '<i class="sx-off"></i>离线') + (sub2 ? ' · ' + sub2 : '') + '</small></div>' +
      (right || '') + '</div>';
  }
  function pageFriends(top) {
    loading();
    Promise.all([A.friends.list(), A.friends.requests(), A.friends.recommend()]).then(function (rs) {
      if (U.tab !== 'friends' || U.view) return;
      var fl = rs[0], rq = rs[1], rc = rs[2];
      if (!fl.ok) { paint('<p class="sx-empty">' + esc(errText(fl)) + '</p>'); return; }
      U.friends = fl.friends;
      unlock({ friends: fl.friends.length });
      var b = U.badges || {}, inc = rq.ok ? rq.incoming.length : 0, out = rq.ok ? rq.outgoing.length : 0;
      var h = '<div class="sx-input-row"><input type="search" class="sx-q" placeholder="输入好友 ID 或名字" maxlength="20" aria-label="搜索好友"><button type="button" class="sx-btn sx-pri" data-do="f-search" aria-label="搜索">' + ICON.search + '</button></div>' +
        '<div class="sx-chips">' +
        '<button type="button" class="sx-chip" data-do="f-reqs">好友申请' + (inc ? '<b>' + inc + '</b>' : out ? '<i>' + out + ' 待回应</i>' : '') + '</button>' +
        '<button type="button" class="sx-chip" data-do="f-visits">来访记录' + (b.visits ? '<b>' + b.visits + '</b>' : '') + '</button>' +
        '<button type="button" class="sx-chip" data-do="f-blocks">黑名单</button>' +
        '</div><div class="sx-results"></div>';
      h += '<h3 class="sx-sec">我的好友 <small>' + fl.friends.length + ' / ' + fl.max + '</small></h3>';
      if (!fl.friends.length) h += '<p class="sx-empty">还没有好友。搜一搜 ID，或者从下面推荐里加几个吧～</p>';
      fl.friends.forEach(function (u) {
        var right = '<div class="sx-acts"><button type="button" class="sx-btn sx-mini" data-do="f-chat" data-id="' + u.uid + '">聊天' + (u.unread ? '<b class="sx-num">' + u.unread + '</b>' : '') + '</button>' +
          '<button type="button" class="sx-btn sx-mini sx-pri" data-do="f-visit" data-id="' + u.uid + '">去小窝</button></div>';
        h += userRow(u, right, esc(u.level.name));
      });
      if (rc.ok && rc.users.length) {
        h += '<h3 class="sx-sec">可能认识的奶蛙</h3>';
        rc.users.forEach(function (u) { h += userRow(u, '<button type="button" class="sx-btn sx-mini sx-pri" data-do="f-add" data-id="' + u.uid + '">加好友</button>', esc(Card.titleOf(u.title).name)); });
      }
      paint(h, top);
    });
  }
  function searchFriends() {
    var q = ($('.sx-q', U.body) || {}).value || '', box = $('.sx-results', U.body);
    q = q.trim(); if (!q) { toast('输入好友 ID 或名字'); return; }
    if (!checkText(q, 'default', true)) return;
    box.innerHTML = '<p class="sx-loading">找一找…</p>';
    A.friends.search(q).then(function (r) {
      if (!r.ok) { box.innerHTML = '<p class="sx-empty">' + esc(errText(r)) + '</p>'; return; }
      if (!r.users.length) { box.innerHTML = '<p class="sx-empty">没找到「' + esc(q) + '」。ID 是 6 位数字，在对方的名片上。</p>'; return; }
      box.innerHTML = '<h3 class="sx-sec">搜索结果</h3>' + r.users.map(function (u) {
        var st = u.friend ? '<span class="sx-tag">已是好友</span>' : u.pending === 'out' ? '<span class="sx-tag">等对方回应</span>' : u.blocked ? '<span class="sx-tag">已拉黑</span>' :
          '<button type="button" class="sx-btn sx-mini sx-pri" data-do="f-add" data-id="' + u.uid + '">' + (u.pending === 'in' ? '通过申请' : '加好友') + '</button>';
        return userRow(u, st, 'ID ' + u.uid);
      }).join('');
    });
  }
  function addFriend(uid, btn) {
    if (btn) btn.disabled = true;
    A.friends.request(uid, '').then(function (r) {
      if (!r.ok) { if (btn) btn.disabled = false; toast(errText(r)); return; }
      toast(r.accepted != null ? '你们已经是好友啦' : '好友申请已发出');
      if (btn) btn.outerHTML = '<span class="sx-tag">' + (r.accepted != null ? '已是好友' : '等对方回应') + '</span>';
    });
  }
  function pageRequests() {
    sub({ kind: 'reqs' }, '好友申请'); loading();
    A.friends.requests().then(function (r) {
      if (!U.view || U.view.kind !== 'reqs') return;
      if (!r.ok) return paint('<p class="sx-empty">' + esc(errText(r)) + '</p>');
      var h = '<h3 class="sx-sec">收到的申请</h3>';
      if (!r.incoming.length) h += '<p class="sx-empty">暂时没有新的申请</p>';
      r.incoming.forEach(function (q) {
        h += userRow(q.user, '<div class="sx-acts"><button type="button" class="sx-btn sx-mini" data-do="f-reject" data-id="' + q.id + '">拒绝</button><button type="button" class="sx-btn sx-mini sx-pri" data-do="f-accept" data-id="' + q.id + '">通过</button></div>', (q.note ? '「' + esc(q.note) + '」 · ' : '') + ago(q.at));
      });
      h += '<h3 class="sx-sec">我发出的</h3>';
      if (!r.outgoing.length) h += '<p class="sx-empty">没有在等待回应的申请</p>';
      r.outgoing.forEach(function (q) { h += userRow(q.user, '<button type="button" class="sx-btn sx-mini" data-do="f-cancel" data-id="' + q.id + '">撤回</button>', '等对方回应 · ' + ago(q.at)); });
      paint(h);
    });
  }
  function actsText(a) {
    return Object.keys(a || {}).map(function (k) { return (CFG.visit.acts[k] || k) + (a[k] > 1 ? ' ×' + a[k] : ''); }).join('、');
  }
  function pageVisits() {
    sub({ kind: 'visits' }, '来访记录'); loading();
    A.visit.log().then(function (r) {
      if (!U.view || U.view.kind !== 'visits') return;
      if (!r.ok) return paint('<p class="sx-empty">' + esc(errText(r)) + '</p>');
      unlock({ visitors: r.total });
      U.badges.visits = 0; dot();
      var h = '<p class="sx-tip">好友来你的小窝逗奶蛙、留言都会记在这里。</p>';
      if (!r.visits.length) h += '<p class="sx-empty">还没有客人来过。多加几个好友，互相串门吧！</p>';
      r.visits.forEach(function (v) {
        if (!v.user) return;
        U.cache['u:' + v.user.uid] = v.user;
        h += '<div class="sx-visit' + (v.fresh ? ' fresh' : '') + '">' + ava(v.user.avatar) +
          '<div class="sx-main"><b>' + esc(v.user.name) + '</b><small>' + ago(v.at) + '</small>' +
          '<p>' + esc(actsText(v.acts)) + '</p>' +
          (v.note || v.emote ? '<div class="sx-vnote" data-bubble-skin="' + esc(v.user.bubble || 'social-cream') + '">' + (v.emote ? ava(v.emote, 'sx-emote-s') : '') + esc(v.note || '') + '</div>' : '') +
          '</div><button type="button" class="sx-btn sx-mini sx-pri" data-do="f-visit" data-id="' + v.user.uid + '">回访</button></div>';
      });
      paint(h);
    });
  }
  function pageBlocks() {
    sub({ kind: 'blocks' }, '黑名单'); loading();
    A.friends.blocks().then(function (r) {
      if (!U.view || U.view.kind !== 'blocks') return;
      var h = '<p class="sx-tip">拉黑后对方不能加你、不能给你发消息，也看不到你的小窝。</p>';
      if (!r.ok || !r.users.length) h += '<p class="sx-empty">黑名单是空的</p>';
      else r.users.forEach(function (u) { h += userRow(u, '<button type="button" class="sx-btn sx-mini" data-do="f-unblock" data-id="' + u.uid + '">移出</button>', 'ID ' + u.uid); });
      paint(h);
    });
  }
  // ---- 一个人的名片页
  function openUser(uid, from) {
    sub({ kind: 'user', uid: uid, from: from || null }, '名片'); loading();
    A.profile.get(uid).then(function (r) {
      if (!U.view || U.view.kind !== 'user' || U.view.uid !== uid) return;
      if (!r.ok) return paint('<p class="sx-empty">' + esc(errText(r)) + '</p>');
      var p = r.profile; U.cache['u:' + uid] = p;
      var h = Card.render(p, { pets: p.petCount });
      if (p.card_) h += Card.renderExp(Card.validateExp(p.card_));
      if (p.friend) {
        h += '<div class="sx-bondbar"><span>亲密度 <b>' + esc(p.level.name) + '</b></span><i><em style="width:' + bondPct(p) + '%"></em></i><small>' + p.pts + (p.level.next ? ' / ' + p.level.next : '') + '</small></div>' +
          '<p class="sx-tip">每天聊天、串门、逗它都会加一点亲密度（每天有上限）。成为好友：' + ago(p.since) + '</p>' +
          '<div class="sx-grid2"><button type="button" class="sx-btn sx-pri sx-big" data-do="f-visit" data-id="' + uid + '">去 TA 的小窝</button><button type="button" class="sx-btn sx-big" data-do="f-chat" data-id="' + uid + '">聊天</button></div>' +
          '<div class="sx-grid3"><button type="button" class="sx-btn" data-do="f-remark" data-id="' + uid + '">备注</button><button type="button" class="sx-btn" data-do="f-remove" data-id="' + uid + '">删除好友</button><button type="button" class="sx-btn sx-danger" data-do="f-block" data-id="' + uid + '">拉黑</button></div>';
      } else if (p.blocked) {
        h += '<button type="button" class="sx-btn sx-big" data-do="f-unblock" data-id="' + uid + '">移出黑名单</button>';
      } else if (uid !== Store.load().uid) {
        h += '<div class="sx-grid2"><button type="button" class="sx-btn sx-pri sx-big" data-do="f-add" data-id="' + uid + '">加好友</button><button type="button" class="sx-btn sx-danger sx-big" data-do="f-block" data-id="' + uid + '">拉黑</button></div>';
      }
      paint(h);
    });
  }
  function bondPct(p) { var L = CFG.friendship.levels, a = L[p.level.lv] || 0, b = p.level.next; return b ? Math.round((p.pts - a) / (b - a) * 100) : 100; }

  // ---- 去好友小窝
  function goVisit(uid) {
    if (!H() || H().mode() && H().mode() !== 'habit') { toast('先回到小窝再去串门吧'); return; }
    A.visit.snapshot(uid).then(function (r) {
      if (!r.ok) { toast(errText(r)); return; }
      close();
      var ok = Visit.enter(uid, r.nest, {
        note: openNote,
        onExit: function (why) { if (why === 'home') { open('friends'); } }
      });
      if (!ok) { toast('现在不方便串门，等奶蛙忙完'); open('friends'); }
    });
  }
  // 拜访时的留言（叠在拜访界面上，不打开大面板）
  function openNote(uid, owner) {
    var old = $('.sx-note'); if (old) old.remove();
    var pick = '';
    var m = el('div', 'sx-note', '<div class="sx-note-box" role="dialog" aria-label="给' + esc(owner.name) + '留言"><b>给 ' + esc(owner.name) + ' 留言</b>' +
      '<div class="sx-emotes sx-emotes-s">' + CFG.emotes.map(function (e) { return '<button type="button" data-e="' + e.id + '" aria-label="' + esc(e.colName + e.name) + '">' + ava(e.id, 'sx-emote-p') + '</button>'; }).join('') + '</div>' +
      '<div class="sx-input-row"><input type="text" maxlength="80" placeholder="说点什么（最多 ' + CFG.limits.noteLen + ' 字）"><button type="button" class="sx-btn sx-pri" data-a="send">留言</button></div>' +
      '<button type="button" class="sx-btn sx-wide" data-a="no">算了</button></div>');
    m.addEventListener('click', function (ev) {
      var e = ev.target.closest('[data-e]');
      if (e) { pick = pick === e.dataset.e ? '' : e.dataset.e; $$('[data-e]', m).forEach(function (x) { x.classList.toggle('on', x.dataset.e === pick); }); return; }
      var b = ev.target.closest('[data-a]'); if (!b && ev.target !== m) return;
      if (!b || b.dataset.a === 'no') { m.remove(); return; }
      var t = $('input', m).value;
      if (!checkText(t, 'chat', !pick)) return;
      A.visit.note(uid, t, pick).then(function (r) { if (!r.ok) { toast(errText(r)); return; } m.remove(); toast('留言送到啦'); });
    });
    document.body.appendChild(m);
  }

  // ================================================================ 消息
  function pageThreads(top) {
    loading();
    A.chat.threads().then(function (r) {
      if (U.tab !== 'chat' || U.view) return;
      if (!r.ok) return paint('<p class="sx-empty">' + esc(errText(r)) + '</p>');
      var h = '';
      if (!r.threads.length) h = '<p class="sx-empty">还没有消息。去好友页找个好友聊聊吧～</p>';
      r.threads.forEach(function (t) {
        var p = t.peer || {}, last = t.last, pre = last ? (last.emote && !last.text ? '[表情]' : esc(last.text)) : (t.kind === 'guild' ? '公会频道' : '');
        var pic = t.kind === 'guild' ? ava(p.badge, 'sx-ava sx-gbadge') : ava(p.avatar);
        h += '<div class="sx-row" data-do="t-open" data-id="' + esc(t.id) + '">' + pic +
          '<div class="sx-main"><b>' + esc(t.kind === 'guild' ? p.name + ' · 公会' : p.remark || p.name) + '</b><small class="sx-pre">' + pre + '</small></div>' +
          '<div class="sx-meta">' + (last ? '<small>' + ago(last.at) + '</small>' : '') + (t.unread ? '<b class="sx-num">' + t.unread + '</b>' : '') + '</div></div>';
      });
      paint(h, top);
    });
  }
  function openChat(tid, title, from) {
    if (window.NaiwaChat && NaiwaChat.thread(tid)) return;
    U.view = { kind: 'chat', tid: tid, from: from || null }; U.emoteOpen = false;
    setHead(title || '聊天', true);
    var s = Store.load();
    U.body.innerHTML =
      '<div class="sx-chat"><div class="sx-msgs" aria-live="polite"><p class="sx-loading">稍等一下…</p></div>' +
      '<div class="sx-emotes" hidden>' + CFG.emotes.map(function (e) { return '<button type="button" data-do="c-emote" data-id="' + e.id + '" aria-label="' + esc(e.colName + e.name) + '">' + ava(e.id, 'sx-emote-p') + '</button>'; }).join('') + '</div>' +
      '<div class="sx-compose"><button type="button" class="sx-ic" data-do="c-emotes" aria-label="表情">' + ICON.smile + '</button>' +
      '<input type="text" class="sx-text" maxlength="200" placeholder="说点什么…" aria-label="消息">' +
      '<button type="button" class="sx-btn sx-pri sx-send" data-do="c-send" aria-label="发送">' + ICON.send + '</button></div>' +
      '<small class="sx-mybubble">我的气泡：' + esc((Store.info('bubble:' + s.bubble) || {}).name || '奶油白') + '（在「名片」里换）</small></div>';
    $('.sx-text', U.body).addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); send(); } });
    loadChat(false);
  }
  function loadChat(soft) {
    var v = U.view; if (!v || v.kind !== 'chat') return;
    A.chat.history(v.tid).then(function (r) {
      if (U.view !== v) return;
      var box = $('.sx-msgs', U.body); if (!box) return;
      if (!r.ok) { box.innerHTML = '<p class="sx-empty">' + esc(errText(r)) + '</p>'; return; }
      var near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
      var me = r.me, h = '', lastDay = '';
      if (!r.messages.length) h = '<p class="sx-empty">打个招呼吧～可以发奶蛋表情哦</p>';
      r.messages.forEach(function (m) {
        var u = r.users[m.from] || { name: '奶蛙', avatar: CFG.emotes[0].id }, mine = m.from === me;
        var d = new Date(m.at + 8 * 3600000).toISOString().slice(5, 10).replace('-', '月') + '日';
        if (d !== lastDay) { h += '<p class="sx-day">' + d + '</p>'; lastDay = d; }
        var body = (m.emote ? ava(m.emote, 'sx-emote-m') : '') + (m.text ? '<span>' + esc(m.text) + '</span>' : '');
        var plain = m.emote && !m.text;
        h += '<div class="sx-msg' + (mine ? ' me' : '') + '">' + (mine ? '' : ava(u.avatar, 'sx-ava sx-ava-s')) +
          '<div class="sx-msg-c">' + (mine || v.tid.indexOf('g:') !== 0 ? '' : '<small>' + esc(u.name) + '</small>') +
          (plain ? '<div class="sx-msg-e">' + body + '</div>' : '<div class="sx-msg-b" data-bubble-skin="' + esc(m.bubble || 'social-cream') + '">' + body + '</div>') +
          '</div></div>';
      });
      box.innerHTML = h;
      if (!soft || near) box.scrollTop = box.scrollHeight;
      A.chat.read(v.tid).then(function () { if (U.badges.unread) poll(); });
    });
  }
  function send(emote) {
    var v = U.view; if (!v || v.kind !== 'chat') return;
    var inp = $('.sx-text', U.body), text = emote ? '' : inp.value;
    if (!emote && !text.trim()) return;
    if (!emote && !checkText(text, 'chat', true)) return;
    A.chat.send(v.tid, { text: text, emote: emote || '' }).then(function (r) {
      if (!r.ok) { toast(errText(r)); return; }
      if (!emote) inp.value = '';
      if (r.contrib) toast('公会贡献 +' + r.contrib);
      loadChat(false);
    });
  }
  function chatWith(uid) {
    var u = U.cache['u:' + uid];
    openChat('dm:' + uid, u ? (u.remark || u.name) : '聊天', U.view && U.view.kind === 'user' ? { kind: 'user', uid: uid, from: U.view.from } : null);
  }

  // ================================================================ 0.10.194 世界频道（所有玩家可见：点头像看名片 / 加好友 / 拉黑，点别人的消息可以举报）
  var WCFG = CFG.world || { gapMs: 6000, perDay: 60, msgLen: 60, pollMs: 4000 };
  function pageWorld(top) {
    U.emoteOpen = false;
    paint(
      '<div class="sx-chat sx-world">' +
        '<div class="sx-wbar"><span class="sx-wglobe" aria-hidden="true">' + ICON.globe + '</span><div><b>世界频道</b><small class="sx-wstat">正在连接…</small></div></div>' +
        '<p class="sx-wrule">所有奶蛙主人都能看到，友好聊天～不要发链接、号码和联系方式。点头像看名片、加好友；点别人的消息可以举报。</p>' +
        '<div class="sx-msgs" aria-live="polite"><p class="sx-loading">稍等一下…</p></div>' +
        '<div class="sx-emotes" hidden>' + CFG.emotes.map(function (e) { return '<button type="button" data-do="w-emote" data-id="' + e.id + '" aria-label="' + esc(e.colName + e.name) + '">' + ava(e.id, 'sx-emote-p') + '</button>'; }).join('') + '</div>' +
        '<div class="sx-compose"><button type="button" class="sx-ic" data-do="c-emotes" aria-label="表情">' + ICON.smile + '</button>' +
        '<input type="text" class="sx-text" maxlength="' + WCFG.msgLen * 2 + '" placeholder="和大家打个招呼…" aria-label="世界频道消息">' +
        '<button type="button" class="sx-btn sx-pri sx-send" data-do="w-send" aria-label="发送">' + ICON.send + '</button></div>' +
      '</div>', top);
    $('.sx-text', U.body).addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); worldSend(); } });
    U.worldMsgs = {};
    loadWorld(false);
  }
  function inWorld() { return U.open && U.tab === 'world' && !U.view && $('.sx-world', U.body); }
  function loadWorld(soft) {
    if (!inWorld() || U.wLoading) return;
    U.wLoading = true; U.wAt = Date.now();
    A.world.history().then(function (r) {
      U.wLoading = false;
      if (!inWorld()) return;
      var box = $('.sx-msgs', U.body); if (!box) return;
      if (!r.ok) { box.innerHTML = '<p class="sx-empty">' + esc(errText(r)) + '</p>'; return; }
      var st = $('.sx-wstat', U.body); if (st) st.textContent = '约 ' + r.online + ' 位奶蛙主人在线 · 今天还能说 ' + r.left + ' 句';
      var near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
      var me = r.me, h = '', lastDay = '';
      U.worldMsgs = {};
      if (!r.messages.length) h = '<p class="sx-empty">还没有人说话，来当第一个吧～</p>';
      r.messages.forEach(function (m) {
        var u = r.users[m.from] || { name: '奶蛙主人', avatar: CFG.emotes[0].id }, mine = m.from === me;
        U.worldMsgs[m.id] = { from: m.from, name: u.name, text: m.text };
        var d = new Date(m.at + 8 * 3600000).toISOString().slice(5, 10).replace('-', '月') + '日';
        if (d !== lastDay) { h += '<p class="sx-day">' + d + '</p>'; lastDay = d; }
        var body = (m.emote ? ava(m.emote, 'sx-emote-m') : '') + (m.text ? '<span>' + esc(m.text) + '</span>' : '');
        var plain = m.emote && !m.text;
        var tag = u.guild ? '<em class="sx-wtag">' + esc(u.guild.name) + '</em>' : '';
        h += '<div class="sx-msg' + (mine ? ' me' : '') + '">' +
          (mine ? '' : '<button type="button" class="sx-wava" data-do="user" data-id="' + esc(m.from) + '" aria-label="看 ' + esc(u.name) + ' 的名片">' + ava(u.avatar, 'sx-ava sx-ava-s') + '</button>') +
          '<div class="sx-msg-c">' + (mine ? '' : '<small>' + esc(u.name) + tag + '</small>') +
          (plain ? '<div class="sx-msg-e"' + (mine ? '' : ' data-do="w-report" data-id="' + esc(m.id) + '"') + '>' + body + '</div>'
                 : '<div class="sx-msg-b" data-bubble-skin="' + esc(m.bubble || 'social-cream') + '"' + (mine ? '' : ' data-do="w-report" data-id="' + esc(m.id) + '"') + '>' + body + '</div>') +
          '</div></div>';
      });
      box.innerHTML = h;
      if (!soft || near) box.scrollTop = box.scrollHeight;
    }, function () { U.wLoading = false; });
  }
  function worldSend(emote) {
    if (!inWorld()) return;
    var inp = $('.sx-text', U.body), text = emote ? '' : inp.value;
    if (!emote && !text.trim()) return;
    if (!emote && !checkText(text, 'chat', true)) return;
    var b = $('.sx-send', U.body); if (b) b.disabled = true;
    A.world.send({ text: text, emote: emote || '' }).then(function (r) {
      if (b) b.disabled = false;
      if (!r.ok) { toast(errText(r)); return; }
      if (!emote) inp.value = '';
      U.emoteOpen = false; var pan = $('.sx-emotes', U.body); if (pan) pan.hidden = true;
      loadWorld(false);
    });
  }
  function worldReport(mid) {
    var m = U.worldMsgs && U.worldMsgs[mid]; if (!m) return;
    ask('举报 ' + m.name + ' 的这条消息？\n「' + (m.text || '表情') + '」', '举报', function () {
      A.world.report(mid, 'chat').then(function (r) { toast(r.ok ? '收到，谢谢你帮忙维护世界频道' : errText(r)); });
    }, true);
  }
  setInterval(function () { if (!document.hidden && inWorld() && Date.now() - (U.wAt || 0) >= (WCFG.pollMs || 4000)) loadWorld(true); }, 1000);

  // ================================================================ 公会
  function pageGuild(top) {
    loading();
    A.guild.mine().then(function (r) {
      if (U.tab !== 'guild' || U.view) return;
      if (!r.ok) return paint('<p class="sx-empty">' + esc(errText(r)) + '</p>');
      U.guild = r.guild ? r : null;
      if (!r.guild) return guildLobby(r, top);
      unlock({ contrib: r.me.contrib, guildLevel: r.guild.level });
      guildHome(r, top);
    });
  }
  function guildCard(g, right) {
    return '<div class="sx-gcard">' + ava(g.badge, 'sx-ava sx-gbadge') +
      '<div class="sx-main"><b>' + esc(g.name) + ' <span class="sx-lv">Lv.' + g.level + '</span></b>' +
      '<small>' + g.count + ' / ' + g.cap + ' 人 · ' + (g.joinMode === 'open' ? '直接加入' : '需要审批') + ' · 会长 ' + esc(g.leader ? g.leader.name : '') + '</small>' +
      '<p>' + esc(g.notice) + '</p></div>' + (right || '') + '</div>';
  }
  function guildLobby(r, top) {
    A.guild.recommend().then(function (rc) {
      var cost = CFG.guild.createCost;
      var webMode = !!window.__NAIWA_WEB_EDITION__;
      var costLabel = webMode ? '仅在 233 乐园才能创建' : (Store.hasGuildTicket() ? '已有 ¥' + (cost.rmb || 6) + ' 建会凭证' : (cost.sand + ' 星砂 或 ¥' + (cost.rmb || 6)));
      var h = '<div class="sx-hero"><b>加入一个公会吧</b><p>每天签到领饼干和星砂，和会友聊天、一起把公会升级。公会 3 级全员解锁「公会纹章」名片。</p></div>' +
        '<div class="sx-input-row"><input type="search" class="sx-gq" placeholder="公会名字或 ID" maxlength="16" aria-label="搜索公会"><button type="button" class="sx-btn sx-pri" data-do="g-search" aria-label="搜索">' + ICON.search + '</button></div>' +
        '<div class="sx-gresults"></div><h3 class="sx-sec">推荐公会</h3>';
      (rc.ok ? rc.guilds : []).forEach(function (g) { h += guildCard(g, guildJoinBtn(g)); });
      h += '<button type="button" class="sx-btn sx-big sx-wide" data-do="g-create-open">创建公会 <small>（' + esc(costLabel) + '）</small></button>';
      paint(h, top);
    });
  }
  function guildJoinBtn(g) {
    if (g.applied) return '<button type="button" class="sx-btn sx-mini" data-do="g-cancel" data-id="' + g.id + '">撤回申请</button>';
    if (g.count >= g.cap) return '<span class="sx-tag">满员</span>';
    return '<button type="button" class="sx-btn sx-mini sx-pri" data-do="g-join" data-id="' + g.id + '">' + (g.joinMode === 'open' ? '加入' : '申请') + '</button>';
  }
  function searchGuild() {
    var q = ($('.sx-gq', U.body) || {}).value || '', box = $('.sx-gresults', U.body);
    q = q.trim();
    if (!checkText(q, 'default', false)) return;
    box.innerHTML = '<p class="sx-loading">找一找…</p>';
    A.guild.search(q).then(function (r) {
      if (!r.ok || !r.guilds.length) { box.innerHTML = '<p class="sx-empty">没找到这个公会</p>'; return; }
      box.innerHTML = '<h3 class="sx-sec">搜索结果</h3>' + r.guilds.map(function (g) { return guildCard(g, guildJoinBtn(g)); }).join('');
    });
  }
  function canGuildRmb() {
    var cost = CFG.guild.createCost || {};
    return !!(cost.productId && window.NaiwaShop && window.NaiwaShop.info && window.NaiwaShop.info().iap);
  }
  function openCreate(errMsg) {
    if (window.__NAIWA_WEB_EDITION__) {
      if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open('guild_create');
      return;
    }
    var d = U.createDraft || (U.createDraft = { name: '', badge: CFG.guild.badges[0], joinMode: 'open', notice: '' });
    sub({ kind: 'create' }, '创建公会');
    var w = Store.wallet(), cost = CFG.guild.createCost, enoughSand = Store.afford({ sand: cost.sand });
    var hasTicket = Store.hasGuildTicket(), rmbPrice = cost.rmb || 6, rmbOk = canGuildRmb();
    var errHtml = '<p class="sx-gerr" id="sxGuildCreateErr" role="alert"' + (errMsg ? '' : ' hidden') + '>' + esc(errMsg || '') + '</p>';
    var payHtml = hasTicket
      ? '<p class="sx-tip">你已持有 ¥' + rmbPrice + ' 创建公会凭证（共 ' + Store.guildTicketCount() + ' 张），点击下方直接创建；如果创建失败凭证会自动保留。</p>' + errHtml +
        '<button type="button" class="sx-btn sx-pri sx-big sx-wide" data-do="g-create-rmb">使用已购建会凭证免费创建</button>'
      : '<p class="sx-tip">创建公会需要 <b>' + cost.sand + ' 星砂</b> 或 <b>¥' + rmbPrice + '</b>（你现在有 ' + w.sand + ' 星砂）。如果创建失败，星砂会原样退回，¥' + rmbPrice + ' 凭证会自动保留可免费重试。</p>' + errHtml +
        '<div class="sx-grid2">' +
          '<button type="button" class="sx-btn sx-pri sx-big" data-do="g-create"' + (enoughSand ? '' : ' disabled') + '>' + (enoughSand ? cost.sand + ' 星砂创建' : '星砂不足(' + cost.sand + ')') + '</button>' +
          '<button type="button" class="sx-btn sx-big sx-gold" style="background:#f1c85d;color:#5a3b08;font-weight:700" data-do="g-create-rmb"' + (rmbOk || window.__NAIWA_WEB_EDITION__ ? '' : ' disabled') + '>' + (window.__NAIWA_WEB_EDITION__ ? ('¥' + rmbPrice + ' 创建（233开放）') : ('¥' + rmbPrice + ' 直接创建')) + '</button>' +
        '</div>';
    paint('<label class="sx-field"><span>公会名字（' + CFG.limits.guildName[0] + '–' + CFG.limits.guildName[1] + ' 个字）</span><input type="text" class="sx-gname" maxlength="16" placeholder="请输入 2–8 个字的公会名字" value="' + esc(d.name) + '"></label>' +
      '<div class="sx-field"><span>公会徽章</span><div class="sx-badges">' + CFG.guild.badges.map(function (b) { return '<button type="button" data-do="g-badge" data-id="' + b + '" class="' + (b === d.badge ? 'on' : '') + '" aria-label="徽章">' + ava(b, 'sx-emote-p') + '</button>'; }).join('') + '</div></div>' +
      '<div class="sx-field"><span>加入方式</span><div class="sx-seg">' + Object.keys(CFG.guild.joinModes).map(function (k) { return '<button type="button" data-do="g-mode" data-id="' + k + '" class="' + (k === d.joinMode ? 'on' : '') + '">' + CFG.guild.joinModes[k] + '</button>'; }).join('') + '</div></div>' +
      '<label class="sx-field"><span>公告（可以不写）</span><textarea class="sx-gnotice" rows="3" maxlength="240">' + esc(d.notice) + '</textarea></label>' +
      payHtml);
  }
  function showCreateErr(msg, focusName) {
    var box = $('#sxGuildCreateErr', U.body);
    if (box) { box.textContent = msg; box.hidden = false; }
    toast(msg);
    if (focusName) {
      var inp = $('.sx-gname', U.body);
      if (inp) try { inp.focus(); } catch (e) {}
    }
  }
  function saveDraft() {
    var d = U.createDraft; if (!d) return;
    var n = $('.sx-gname', U.body), t = $('.sx-gnotice', U.body);
    if (n) d.name = n.value; if (t) d.notice = t.value;
  }
  function validateGuildDraft() {
    saveDraft();
    var box = $('#sxGuildCreateErr', U.body);
    if (box) box.hidden = true;
    var d = U.createDraft, nm = Store.clean(d.name, 20), L = CFG.limits.guildName;
    if (Store.len(nm) < L[0] || Store.len(nm) > L[1]) { showCreateErr('请先填写 ' + L[0] + '–' + L[1] + ' 个字的公会名字', true); return null; }
    if (!window.NaiwaTextGuard || typeof window.NaiwaTextGuard.validate !== 'function') { showCreateErr('内容安全组件加载失败，请稍后重试', false); return null; }
    var rName = window.NaiwaTextGuard.validate(nm, 'room', true);
    if (!rName || !rName.ok) { showCreateErr((rName && rName.message) || '公会名字包含不适宜词汇，请换一个', true); return null; }
    var rNotice = window.NaiwaTextGuard.validate(d.notice || '', 'ugc', false);
    if (!rNotice || !rNotice.ok) { showCreateErr((rNotice && rNotice.message) || '公会公告包含不适宜词汇，请修改', false); return null; }
    if (!d.reqId || d.reqName !== nm) { d.reqId = 'gc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8); d.reqName = nm; }
    return { name: nm, badge: d.badge, joinMode: d.joinMode, notice: d.notice, clientReqId: d.reqId };
  }
  function setCreateBusy(busyFlag, rmbLabel) {
    U.createBusy = !!busyFlag;
    $$('[data-do="g-create"],[data-do="g-create-rmb"]', U.body).forEach(function (b) { b.disabled = !!busyFlag; });
    if (rmbLabel) {
      var rb = $('[data-do="g-create-rmb"]', U.body);
      if (rb) rb.textContent = rmbLabel;
    }
  }
  function createGuild() {
    if (window.__NAIWA_WEB_EDITION__) {
      if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open('guild_create');
      return;
    }
    if (U.createBusy) return;
    var payload = validateGuildDraft(); if (!payload) return;
    setCreateBusy(true);
    var c = Store.charge({ sand: CFG.guild.createCost.sand }, 'guild.create');
    if (!c.ok) { U.createBusy = false; var m = errText(c); openCreate(m); toast(m); return; }
    function onNetErr() {
      // 超时或断网时先核对服务端是否已建会，防止“免费建会+退砂”或误退
      A.guild.mine().then(function (mine) {
        U.createBusy = false;
        if (mine && mine.ok && mine.guild) {
          Store.settle(c.token);
          U.createDraft = null;
          toast('公会「' + mine.guild.name + '」已创建成功！');
          if (window.NaiwaAliyunCloud && window.NaiwaAliyunCloud.scheduleSync) window.NaiwaAliyunCloud.scheduleSync();
          showTab('guild');
          return;
        }
        Store.refund(c.token);
        var msg = '网络异常，星砂已退回';
        openCreate(msg); toast(msg);
      }, function () {
        U.createBusy = false;
        Store.refund(c.token);
        var msg = '网络异常，星砂已退回';
        openCreate(msg); toast(msg);
      });
    }
    A.guild.create(payload).then(function (r) {
      if (!r || !r.ok) {
        if (r && (r.error === 'net' || r.error === 'timeout')) { onNetErr(); return; }
        U.createBusy = false;
        var rf = Store.refund(c.token);
        var msg = errText(r) + (rf.ok ? '，星砂已退回' : '');
        openCreate(msg); toast(msg);
        return;
      }
      U.createBusy = false;
      Store.settle(c.token);
      U.createDraft = null;
      toast('公会「' + r.guild.name + '」创建好啦！');
      if (window.NaiwaAliyunCloud && window.NaiwaAliyunCloud.scheduleSync) window.NaiwaAliyunCloud.scheduleSync();
      showTab('guild');
    }, onNetErr);
  }
  function createGuildRmb() {
    if (U.createBusy) return;
    if (window.__NAIWA_WEB_EDITION__) {
      if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open('guild_create');
      return;
    }
    var payload = validateGuildDraft(); if (!payload) return;
    var hasTicketBefore = Store.hasGuildTicket();
    setCreateBusy(true, hasTicketBefore ? '创建公会中…' : '正在拉起支付…');
    var ensureTicket = hasTicketBefore
      ? Promise.resolve({ ok: true })
      : (window.NaiwaShop && window.NaiwaShop.buy
          ? Promise.resolve(window.NaiwaShop.buy(CFG.guild.createCost.productId))
          : Promise.resolve({ ok: false, reason: 'unavailable', message: '小铺未就绪，请稍后再试' }));
    function onRmbNetErr() {
      A.guild.mine().then(function (mine) {
        U.createBusy = false;
        if (mine && mine.ok && mine.guild) {
          Store.consumeGuildTicket();
          U.createDraft = null;
          toast('公会「' + mine.guild.name + '」已创建成功！');
          if (window.NaiwaAliyunCloud && window.NaiwaAliyunCloud.scheduleSync) window.NaiwaAliyunCloud.scheduleSync();
          showTab('guild');
          return;
        }
        var msg3 = '网络异常，¥' + (CFG.guild.createCost.rmb || 6) + ' 建会凭证已保留，稍后可免费重试';
        openCreate(msg3); toast(msg3);
      }, function () {
        U.createBusy = false;
        var msg3 = '网络异常，¥' + (CFG.guild.createCost.rmb || 6) + ' 建会凭证已保留，稍后可免费重试';
        openCreate(msg3); toast(msg3);
      });
    }
    ensureTicket.then(function (payRes) {
      if (!payRes || !payRes.ok || !Store.hasGuildTicket()) {
        U.createBusy = false;
        var reason = payRes && payRes.reason;
        var msg = (payRes && payRes.message) || (reason === 'cancel' ? '已取消支付' : reason === 'env_unsupported' ? '当前环境暂不支持购买，请在 233 乐园 App 内打开' : reason === 'busy' ? '支付正在处理中，请稍候' : '支付未完成，请重试');
        openCreate(msg);
        toast(msg);
        return;
      }
      setCreateBusy(true, '创建公会中…');
      return A.guild.create(payload).then(function (r) {
        if (!r || !r.ok) {
          if (r && (r.error === 'net' || r.error === 'timeout')) { onRmbNetErr(); return; }
          U.createBusy = false;
          var msg2 = errText(r) + '，¥' + (CFG.guild.createCost.rmb || 6) + ' 建会凭证已保留，改名后可免费重试';
          openCreate(msg2);
          toast(msg2);
          return;
        }
        U.createBusy = false;
        Store.consumeGuildTicket();
        U.createDraft = null;
        toast('公会「' + r.guild.name + '」创建好啦！');
        if (window.NaiwaAliyunCloud && window.NaiwaAliyunCloud.scheduleSync) window.NaiwaAliyunCloud.scheduleSync();
        showTab('guild');
      }, onRmbNetErr);
    }, function () {
      U.createBusy = false;
      var msg4 = '支付调用异常，请稍后重试';
      openCreate(msg4);
      toast(msg4);
    });
  }
  function guildHome(r, top) {
    var g = r.guild, me = r.me, role = me.role, staff = role === 'leader' || role === 'vice';
    var pct = g.nextExp ? Math.round((g.exp - (CFG.guild.levels[g.level - 1] || { exp: 0 }).exp) / (g.nextExp - (CFG.guild.levels[g.level - 1] || { exp: 0 }).exp) * 100) : 100;
    var C = CFG.guild.signIn, reward = '饼干 ' + (C.cookies + C.cookiesPerLevel * (g.level - 1)) + ' · 星砂 ' + C.sand + ' · 贡献 ' + C.contrib;
    var h = '<div class="sx-ghead">' + ava(g.badge, 'sx-ava sx-gbadge-l') +
      '<div class="sx-main"><b>' + esc(g.name) + ' <span class="sx-lv">Lv.' + g.level + '</span></b><small>ID ' + esc(g.id) + ' · ' + g.count + ' / ' + g.cap + ' 人 · 我是' + CFG.guild.roles[role] + '</small>' +
      '<div class="sx-exp"><i><em style="width:' + Math.max(0, Math.min(100, pct)) + '%"></em></i><small>' + g.exp + (g.nextExp ? ' / ' + g.nextExp : ' 满级') + '</small></div></div></div>' +
      '<div class="sx-sign"><div><b>每日签到</b><small>' + reward + '</small></div>' +
      (r.signedToday ? '<button type="button" class="sx-btn" disabled>今天签过啦</button>' : '<button type="button" class="sx-btn sx-pri" data-do="g-sign">签到</button>') + '</div>' +
      // 0.10.186 公会篝火营地（guild.js 接管 data-gx 的点击）
      (window.NaiwaGuild ? '<button type="button" class="sx-gcamp" data-gx="camp"><i></i><div><b>篝火营地</b><small>共享大锅 · 公会对决 · 荣誉商店</small></div><em>进营地 ›</em></button>' : '') +
      '<div class="sx-notice"><b>公告</b>' + (staff ? '<button type="button" class="sx-link" data-do="g-notice">编辑</button>' : '') + '<p>' + esc(g.notice || '（还没有公告）') + '</p></div>' +
      '<div class="sx-seg sx-gseg">' + [['members', '成员'], ['chat', '聊天'], ['events', '活动'], ['manage', staff ? '管理' + (r.applies ? '（' + r.applies + '）' : '') : '动态']].map(function (x) {
        return '<button type="button" data-do="g-sub" data-id="' + x[0] + '" class="' + (U.gsub === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="sx-gbody"><p class="sx-loading">稍等一下…</p></div>' +
      '<button type="button" class="sx-btn sx-wide sx-leave" data-do="g-leave">' + (role === 'leader' && g.count <= 1 ? '解散公会' : '退出公会') + '</button>';
    paint(h, top);
    guildSub();
  }
  function guildSub() {
    var box = $('.sx-gbody', U.body), G = U.guild; if (!box || !G) return;
    var s = U.gsub, role = G.me.role, staff = role === 'leader' || role === 'vice';
    if (s === 'chat') { if (window.NaiwaChat) U.gsub = 'members'; openChat('g:' + G.guild.id, G.guild.name + ' · 公会聊天'); return; }
    if (s === 'events') {
      A.guild.events().then(function (r) {
        box.innerHTML = '<p class="sx-tip">公会活动和公会战需要正式后台，接口已经留好，现在先看看～</p>' + (r.ok ? r.events : []).map(function (e) {
          return '<div class="sx-event"><div class="sx-main"><b>' + esc(e.name) + '</b><p>' + esc(e.desc) + '</p></div><button type="button" class="sx-btn sx-mini" data-do="g-event" data-id="' + e.id + '">敬请期待</button></div>';
        }).join('');
      });
      return;
    }
    if (s === 'manage') {
      var h = '';
      if (staff) {
        h += '<h3 class="sx-sec">入会申请</h3><div class="sx-applies"><p class="sx-loading">…</p></div>';
        if (role === 'leader') h += '<div class="sx-field"><span>加入方式</span><div class="sx-seg">' + Object.keys(CFG.guild.joinModes).map(function (k) { return '<button type="button" data-do="g-setmode" data-id="' + k + '" class="' + (k === G.guild.joinMode ? 'on' : '') + '">' + CFG.guild.joinModes[k] + '</button>'; }).join('') + '</div></div>';
      }
      h += '<h3 class="sx-sec">公会动态</h3>' + ((G.log || []).length ? G.log.map(function (l) { return '<p class="sx-log"><small>' + ago(l.at) + '</small> ' + esc(l.text) + '</p>'; }).join('') : '<p class="sx-empty">还没有动态</p>');
      box.innerHTML = h;
      if (staff) A.guild.applies().then(function (r) {
        var ap = $('.sx-applies', box); if (!ap) return;
        ap.innerHTML = r.ok && r.applies.length ? r.applies.map(function (a) {
          return userRow(a.user, '<div class="sx-acts"><button type="button" class="sx-btn sx-mini" data-do="g-review" data-id="' + a.uid + '" data-v="0">拒绝</button><button type="button" class="sx-btn sx-mini sx-pri" data-do="g-review" data-id="' + a.uid + '" data-v="1">通过</button></div>', ago(a.at) + ' 申请');
        }).join('') : '<p class="sx-empty">没有新的申请</p>';
      });
      return;
    }
    A.guild.members().then(function (r) {
      if (!r.ok) { box.innerHTML = '<p class="sx-empty">' + esc(errText(r)) + '</p>'; return; }
      box.innerHTML = '<p class="sx-tip">按本周贡献排序。点成员看名片' + (staff ? '、管理职位' : '') + '。</p>' + r.members.map(function (m, i) {
        U.cache['u:' + m.uid] = m;
        return '<div class="sx-row" data-do="g-member" data-id="' + m.uid + '"><span class="sx-rank">' + (i + 1) + '</span>' + ava(m.avatar) +
          '<div class="sx-main"><b>' + esc(m.name) + (m.me ? '<small>（我）</small>' : '') + '</b><small>' + (m.online ? '<i class="sx-on"></i>' : '<i class="sx-off"></i>') + '本周 ' + m.weekly + ' · 累计 ' + m.contrib + '</small></div>' +
          '<span class="sx-role r-' + m.role + '">' + CFG.guild.roles[m.role] + '</span></div>';
      }).join('');
    });
  }
  function memberMenu(uid) {
    var G = U.guild, m = U.cache['u:' + uid]; if (!G || !m) return;
    if (m.me) { openUser(uid); return; }
    var my = G.me.role, items = [['看名片', 'user']];
    if (!m.friend) items.push(['加好友', 'add']);
    if (my === 'leader') {
      items.push(m.role === 'vice' ? ['取消副会长', 'demote'] : ['设为副会长', 'promote']);
      items.push(['转让会长给 TA', 'transfer']);
    }
    if ((my === 'leader') || (my === 'vice' && m.role === 'member')) items.push(['请出公会', 'kick']);
    var box = el('div', 'sx-ask', '<div class="sx-ask-box"><p><b>' + esc(m.name) + '</b> · ' + CFG.guild.roles[m.role] + '</p><div class="sx-menu">' +
      items.map(function (x) { return '<button type="button" class="sx-btn' + (x[1] === 'kick' ? ' sx-danger' : '') + '" data-m="' + x[1] + '">' + x[0] + '</button>'; }).join('') +
      '<button type="button" class="sx-btn" data-m="no">关闭</button></div></div>');
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-m]'); if (!b && ev.target !== box) return;
      box.remove(); if (!b) return;
      var k = b.dataset.m, done = function (r, msg) { if (!r.ok) toast(errText(r)); else { toast(msg); showTab('guild', true); } };
      if (k === 'user') openUser(uid, null);
      else if (k === 'add') addFriend(uid);
      else if (k === 'promote') A.guild.setRole(uid, 'vice').then(function (r) { done(r, m.name + ' 成为副会长'); });
      else if (k === 'demote') A.guild.setRole(uid, 'member').then(function (r) { done(r, m.name + ' 成为成员'); });
      else if (k === 'transfer') ask('把会长转让给 ' + m.name + '？转让后你会变成副会长（名额满了就是成员）。', '转让', function () { A.guild.transfer(uid).then(function (r) { done(r, '会长已转让给 ' + m.name); }); }, true);
      else if (k === 'kick') ask('把 ' + m.name + ' 请出公会？', '请出', function () { A.guild.kick(uid).then(function (r) { done(r, '已请出 ' + m.name); }); }, true);
    });
    U.root.appendChild(box);
  }
  function signIn(btn) {
    if (btn) btn.disabled = true;
    A.guild.signIn().then(function (r) {
      if (!r.ok) { toast(errText(r)); if (r.error !== 'signed' && btn) btn.disabled = false; return; }
      var p = claim(r.receipt);
      toast(p.ok ? '签到成功：' + (gotText(p.got) || '今天的奖励领过了') + '，贡献 +' + r.contrib : '签到成功！奖励稍后到账（' + errText(p) + '）');
      if (r.levelUp) toast('公会升到 ' + r.levelUp + ' 级！');
      U.badges.signable = false; dot();
      showTab('guild', true);
    });
  }

  // ================================================================ 名片页
  function pageCard(top) {
    var s = Store.load(), mineCard = Card.mine({ guild: U.guild && U.guild.guild ? { id: U.guild.guild.id, name: U.guild.guild.name } : (U.me && U.me.guild) || null, friends: U.friends ? U.friends.length : 0 });
    unlock({});
    var p = { uid: s.uid, name: s.name, sign: s.sign, avatar: s.avatar, card: s.card, title: s.title, bubble: s.bubble, guild: mineCard.guild, power: mineCard.power };
    var w = Store.wallet();
    var h = Card.render(p, { pets: U.ctx.pets | 0 }) +
      '<p class="sx-tip">把 ID <b>' + s.uid + '</b> 告诉朋友，就能互相加好友。</p>' +
      '<div class="sx-wallet"><span>星砂 <b>' + w.sand + '</b></span><span>饼干 <b>' + w.cookies + '</b></span><span>星辉碎晶 <b>' + w.shards + '</b></span></div>' +
      '<label class="sx-field"><span>昵称（' + CFG.limits.nameLen[0] + '–' + CFG.limits.nameLen[1] + ' 个字）</span><input type="text" class="sx-pname" maxlength="20" value="' + esc(s.name) + '"></label>' +
      '<label class="sx-field"><span>签名（最多 ' + CFG.limits.signLen + ' 个字）</span><input type="text" class="sx-psign" maxlength="60" value="' + esc(s.sign) + '"></label>' +
      '<button type="button" class="sx-btn sx-pri sx-wide" data-do="p-save">保存昵称和签名</button>' +
      '<h3 class="sx-sec">头像（奶蛙农场的奶蛋）</h3><div class="sx-emotes sx-emotes-g">' + CFG.emotes.map(function (e) { return '<button type="button" data-do="p-ava" data-id="' + e.id + '" class="' + (e.id === s.avatar ? 'on' : '') + '" aria-label="' + esc(e.colName + e.name) + '">' + ava(e.id, 'sx-emote-p') + '</button>'; }).join('') + '</div>' +
      shelf('card', '名片皮肤', s.card) + shelf('title', '头衔', s.title) + shelf('bubble', '聊天气泡', s.bubble) +
      (window.__NAIWA_WEB_EDITION__ ? '' : '<div class="sx-shopad"><div><b>星光名片礼包</b><small>SSR 星穹鎏金名片 + 星月贵宾头衔 + 鎏金星语气泡</small></div><button type="button" class="sx-btn sx-pri" data-do="p-shop">去小铺</button></div>') +
      '<h3 class="sx-sec">探险战力名片</h3>' + Card.renderExp(mineCard.exp) +
      '<p class="sx-tip">战力只用来展示和以后公会匹配，不影响战斗。</p>' +
      '<h3 class="sx-sec">名片码</h3><p class="sx-tip">复制自己的名片码发给朋友；也可以粘贴别人的名片码看看。</p>' +
      '<div class="sx-grid2"><button type="button" class="sx-btn" data-do="p-copy">复制我的名片码</button><button type="button" class="sx-btn" data-do="p-read">查看名片码</button></div>';
    paint(h, top);
    Store.seeAll(); dot();
  }
  function shelf(ns, label, cur) {
    var list = Store.list(ns);
    return '<h3 class="sx-sec">' + label + '</h3><div class="sx-shelf sx-shelf-' + ns + '">' + list.map(function (it) {
      var own = Store.owned(it.id), on = it.key === cur, how = '';
      if (!own) {
        if (it.price) how = fmtCost(it.price);
        else if (it.src === 'shop') how = window.__NAIWA_WEB_EDITION__ ? '233 乐园获取' : '小铺礼包';
        else if (it.src === 'guild') how = '公会 ' + it.guildLevel + ' 级';
        else if (it.src === 'cond') how = it.desc;
        else if (it.src === 'nest') how = '流星祈福';
        else if (it.src === 'honor') how = '公会荣誉商店';
        else if (it.src === 'mvp') how = '公会首领战 MVP';
      }
      var fresh = Store.load().seen[it.id] === false;
      var face = ns === 'card' ? '<i class="sx-swatch" data-card-skin="' + it.key + '"></i>' : ns === 'bubble' ? '<i class="sx-bsample" data-bubble-skin="' + it.key + '">你好</i>' : '<span class="sx-title r-' + it.rarity + '">' + esc(it.name) + '</span>';
      return '<button type="button" class="sx-item' + (on ? ' on' : '') + (own ? '' : ' locked') + '" data-do="p-item" data-id="' + it.id + '">' + face +
        (ns !== 'title' ? '<b>' + esc(it.name) + '</b>' : '') + '<small class="r-' + it.rarity + '">' + it.rarity + (on ? ' · 使用中' : own ? '' : ' · ' + esc(how)) + '</small>' + (fresh ? '<em class="sx-new">新</em>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function itemTap(id) {
    var it = Store.info(id); if (!it) return;
    if (Store.owned(id)) {
      var f = {}; f[it.ns] = it.key;
      var r = Store.setProfile(f);
      if (!r.ok) { toast(errText(r)); return; }
      toast('换上了「' + it.name + '」');
      pushProfile(true); showTab('card', true);
      return;
    }
    if (it.price) {
      if (!Store.afford(it.price)) { toast('不够哦：要 ' + fmtCost(it.price)); return; }
      ask('用 ' + fmtCost(it.price) + ' 买下「' + it.name + '」？' + (it.desc ? '\n' + it.desc : ''), '买下', function () {
        var r = Store.buy(id);
        if (!r.ok) { toast(errText(r)); return; }
        var f = {}; f[it.ns] = it.key; Store.setProfile(f);
        toast('买到「' + it.name + '」，已经换上啦');
        pushProfile(true); showTab('card', true);
      });
      return;
    }
    if (window.__NAIWA_WEB_EDITION__ && it.src === 'shop') {
      if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open('general');
      else toast('请在 233 乐园搜索「233奶蛙小窝」获取');
      return;
    }
    toast(it.src === 'shop' ? '在小铺「星光名片礼包」里' : it.src === 'guild' ? '所在公会到 ' + it.guildLevel + ' 级就能解锁' : it.src === 'nest' ? '流星祈福 / 星辉兑换坊里能得到' : it.src === 'honor' ? '公会营地的荣誉商店里能换' : it.src === 'mvp' ? '公会首领战拿到当日 MVP 就能得到' : (it.desc || '还没解锁'));
  }
  function copyCode() {
    var code = Card.encode(Card.mine({ guild: U.guild && U.guild.guild ? { id: U.guild.guild.id, name: U.guild.guild.name } : null, friends: U.friends ? U.friends.length : 0 }));
    var done = function () { toast('名片码复制好了'); };
    try { navigator.clipboard.writeText(code).then(done, function () { prompt('名片码（长按复制）', code, 4000, function () {}, true); }); }
    catch (e) { prompt('名片码（长按复制）', code, 4000, function () {}, true); }
  }
  function readCode() {
    prompt('粘贴名片码', '', 4000, function (v) {
      var c = Card.decode(String(v).trim());
      if (!c) { var e = Card.decodeExp(String(v).trim()); if (e) { sub({ kind: 'code' }, '探险战力名片'); paint(Card.renderExp(e)); return; } toast('这不是奶蛙名片码'); return; }
      sub({ kind: 'code' }, '名片');
      paint(Card.render(c, { friends: true }) + Card.renderExp(c.exp) + (c.uid && c.uid !== Store.load().uid ? '<button type="button" class="sx-btn sx-pri sx-big sx-wide" data-do="f-add" data-id="' + c.uid + '">加 TA 为好友</button>' : ''));
    }, true);
  }

  // ================================================================ 点击分发
  function onClick(ev) {
    var t = ev.target.closest('[data-tab],[data-do]'); if (!t || !U.root.contains(t)) return;
    if (t.dataset.tab) { showTab(t.dataset.tab); return; }
    var d = t.dataset.do, id = t.dataset.id;
    if (d !== 'user' && d !== 'g-member' && d !== 't-open') ev.stopPropagation();
    switch (d) {
      case 'close': close(); break;
      case 'back': back(); break;
      case 'user': if (ev.target.closest('button') && ev.target.closest('button') !== t) return; openUser(id, U.view ? { kind: U.view.kind } : null); break;
      case 'f-search': searchFriends(); break;
      case 'f-add': addFriend(id, t); break;
      case 'f-reqs': pageRequests(); break;
      case 'f-visits': pageVisits(); break;
      case 'f-blocks': pageBlocks(); break;
      case 'f-accept': case 'f-reject':
        t.disabled = true;
        A.friends.respond(id, d === 'f-accept').then(function (r) { if (!r.ok) toast(errText(r)); else toast(d === 'f-accept' ? '你们成为好友啦' : '已拒绝'); pageRequests(); poll(); });
        break;
      case 'f-cancel': A.friends.cancel(id).then(function (r) { if (!r.ok) toast(errText(r)); pageRequests(); }); break;
      case 'f-chat': chatWith(id); break;
      case 'f-visit': goVisit(id); break;
      case 'f-remark': (function () { var u = U.cache['u:' + id] || {}; prompt('给 ' + (u.name || '好友') + ' 写个备注', u.remark || '', CFG.limits.remarkLen, function (v) { if (!checkText(v, 'nickname', false)) return; A.friends.remark(id, v).then(function (r) { if (!r.ok) toast(errText(r)); openUser(id); }); }); })(); break;
      case 'f-remove': (function () { var u = U.cache['u:' + id] || {}; ask('删除好友 ' + (u.name || '') + '？聊天记录也会一起删掉。', '删除', function () { A.friends.remove(id).then(function (r) { if (!r.ok) toast(errText(r)); else { toast('已删除'); showTab('friends'); } }); }, true); })(); break;
      case 'f-block': (function () { var u = U.cache['u:' + id] || {}; ask('拉黑 ' + (u.name || '') + '？会同时删除好友，对方不能再加你、给你发消息。', '拉黑', function () { A.friends.block(id).then(function (r) { if (!r.ok) toast(errText(r)); else { toast('已拉黑'); showTab('friends'); } }); }, true); })(); break;
      case 'f-unblock': A.friends.unblock(id).then(function (r) { if (!r.ok) toast(errText(r)); else { toast('已移出黑名单'); if (U.view && U.view.kind === 'blocks') pageBlocks(); else openUser(id); } }); break;
      case 't-open': (function () { var row = t, title = $('.sx-main b', row); openChat(id, title ? title.textContent : '聊天'); })(); break;
      case 'c-emotes': U.emoteOpen = !U.emoteOpen; var pan = $('.sx-emotes', U.body); if (pan) pan.hidden = !U.emoteOpen; break;
      case 'c-emote': send(id); break;
      case 'c-send': send(); break;
      case 'w-send': worldSend(); break;
      case 'w-emote': worldSend(id); break;
      case 'w-report': worldReport(id); break;
      case 'g-search': searchGuild(); break;
      case 'g-join':
        t.disabled = true;
        A.guild.join(id).then(function (r) { if (!r.ok) { toast(errText(r)); t.disabled = false; return; } toast(r.joined ? '加入公会啦！' : '申请已发出，等会长审批'); showTab('guild'); });
        break;
      case 'g-cancel': A.guild.cancelApply(id).then(function (r) { if (!r.ok) toast(errText(r)); showTab('guild'); }); break;
      case 'g-create-open': openCreate(); break;
      case 'g-badge': saveDraft(); U.createDraft.badge = id; openCreate(); break;
      case 'g-mode': saveDraft(); U.createDraft.joinMode = id; openCreate(); break;
      case 'g-create': createGuild(); break;
      case 'g-create-rmb': createGuildRmb(); break;
      case 'g-sign': signIn(t); break;
      case 'g-sub': U.gsub = id; if (id === 'chat') { guildSub(); U.gsub = 'members'; } else { $$('.sx-gseg button', U.body).forEach(function (b) { b.classList.toggle('on', b.dataset.id === id); }); guildSub(); } break;
      case 'g-member': memberMenu(id); break;
      case 'g-review': A.guild.review(id, t.dataset.v === '1').then(function (r) { if (!r.ok) toast(errText(r)); else toast(r.accepted ? '已通过' : '已拒绝'); showTab('guild', true); }); break;
      case 'g-setmode': A.guild.setJoinMode(id).then(function (r) { if (!r.ok) toast(errText(r)); else toast('加入方式改成「' + CFG.guild.joinModes[id] + '」'); showTab('guild', true); }); break;
      case 'g-notice': prompt('公会公告', U.guild ? U.guild.guild.notice : '', CFG.limits.noticeLen, function (v) { if (!checkText(v, 'ugc', false)) return; A.guild.notice(v).then(function (r) { if (!r.ok) toast(errText(r)); else toast('公告已更新'); showTab('guild', true); }); }, true); break;
      case 'g-leave': (function () {
        var G = U.guild, solo = G && G.me.role === 'leader' && G.guild.count <= 1;
        if (G && G.me.role === 'leader' && !solo) { toast(Net.text('leader')); return; }
        ask(solo ? '你是最后一个成员，退出后公会会解散。确定吗？' : '退出公会「' + (G ? G.guild.name : '') + '」？今天签过到的话，换了公会当天也不能再签。', solo ? '解散' : '退出', function () {
          A.guild.leave().then(function (r) { if (!r.ok) toast(errText(r)); else { toast(r.dissolved ? '公会已解散' : '已退出公会'); U.guild = null; showTab('guild'); } });
        }, true);
      })(); break;
      case 'g-event': A.guild.event(id, 'open').then(function (r) { toast(errText(r)); }); break;
      case 'p-save': (function () {
        var nmVal = $('.sx-pname', U.body).value, signVal = $('.sx-psign', U.body).value;
        if (!checkText(nmVal, 'nickname', true)) return;
        if (!checkText(signVal, 'ugc', false)) return;
        var r = Store.setProfile({ name: nmVal, sign: signVal });
        if (!r.ok) { toast(r.why === 'name' ? '昵称要 ' + CFG.limits.nameLen[0] + '–' + CFG.limits.nameLen[1] + ' 个字' : errText(r)); return; }
        toast('保存好啦'); pushProfile(true); showTab('card', true);
      })(); break;
      case 'p-ava': if (Store.setProfile({ avatar: id }).ok) { pushProfile(true); showTab('card', true); } break;
      case 'p-item': itemTap(id); break;
      case 'p-shop':
        if (window.NaiwaShop && NaiwaShop.open) { close(); NaiwaShop.open('social'); }
        else toast('小铺暂时打不开');
        break;
      case 'p-copy': copyCode(); break;
      case 'p-read': readCode(); break;
    }
  }

  // ================================================================ 启动
  function boot() {
    if (!window.NaiwaHost || !Store || !Net) return;
    NaiwaHost.when(function () {
      Store.load(); Store.save();
      if (window.NaiwaAliyunCloud && typeof window.NaiwaAliyunCloud.ensureSocial === 'function') {
        window.NaiwaAliyunCloud.ensureSocial();
      }
      setInterval(ensureEntry, 800);
      ensureEntry();
      Store.on(function () { dot(); });
    });
  }

  window.NaiwaSocial = {
    version: '0.3.0',
    adapter: null,
    useAdapter: useAdapter,
    open: function (tab) { open(tab); }, close: close,
    isOpen: function () { return U.open; },
    badges: function () { return JSON.parse(JSON.stringify(U.badges || {})); },
    visit: function (uid) { goVisit(uid); },
    chat: function (uid) { if (window.NaiwaChat) { NaiwaChat.dm(uid); return; } open('chat'); chatWith(uid); },
    user: function (uid) { open('friends'); openUser(uid, null); },
    poll: poll,
    debug: null
  };
  boot();
})();
