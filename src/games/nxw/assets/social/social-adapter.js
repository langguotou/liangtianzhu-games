/* 奶蛙小窝 0.10.193 · NaiwaSocialNet：好友 / 公会的联机接口层
 *
 * 界面（social.js）通过 NaiwaSocial.adapter 调用阿里云正式后台：
 *   NaiwaSocial.useAdapter(NaiwaSocialNet.http({ base: 'https://forge-api.naiwakebiao.cn/naiwa-xiaowo', token: () => 账号令牌 }))
 *
 * HTTP 约定：POST {base}/social/v1/{method}，JSON 体 {args:[...]}，回 JSON {ok, ...}；
 *   头 Authorization: Bearer <token>；超时 8 秒，网络失败回 {ok:false, error:'net'}。
 */
(function () {
  'use strict';
  if (window.NaiwaSocialNet) return;

  // 全部方法（新增方法要同时加到这里、mock、接口说明和后台）
  var METHODS = [
    'hello', 'poll',
    'profile.get', 'profile.update',
    'friends.search', 'friends.recommend', 'friends.list', 'friends.request', 'friends.requests', 'friends.respond', 'friends.cancel',
    'friends.remove', 'friends.remark', 'friends.block', 'friends.unblock', 'friends.blocks',
    'chat.threads', 'chat.history', 'chat.send', 'chat.read',
    'world.history', 'world.send', 'world.report',
    'visit.snapshot', 'visit.act', 'visit.note', 'visit.log',
    'guild.mine', 'guild.search', 'guild.recommend', 'guild.get', 'guild.create', 'guild.join', 'guild.cancelApply', 'guild.leave',
    'guild.members', 'guild.setRole', 'guild.transfer', 'guild.kick', 'guild.applies', 'guild.review', 'guild.notice', 'guild.setJoinMode',
    'guild.signIn', 'guild.events', 'guild.event'
  ];
  // 错误码 → 给玩家看的话（界面统一用 NaiwaSocialNet.text(code)）
  var ERRORS = {
    self: '不能加自己哦', notfound: '没找到', already: '已经是好友啦', pending: '已经申请过了，等对方回应吧', full: '好友已经满了',
    limit: '待回应的申请太多了，先等等吧', blocked: '已经拉黑了对方', notfriend: '你们还不是好友', empty: '先写点什么吧', long: '字数太多啦',
    rate: '说得太快了，歇一下', name: '名字长度不对', taken: '这个名字已经有人用了', inguild: '你已经在公会里了', noguild: '你还没有公会',
    perm: '没有这个权限', cap: '公会人满了', signed: '今天已经签到过了', leader: '会长要先把会长转让给别人才能退出', vicefull: '副会长名额满了',
    done: '已经处理过了', badge: '选一个公会徽章吧', poor: '星砂或饼干不够', emote: '表情不对', bad: '参数不对', hello: '还没连上',
    notImplemented: '这个功能还在做，敬请期待', net: '网络不太好，稍后再试', server: '出了点小问题，再试一次', save: '保存失败了，再试一次',
    nomethod: '还不支持这个操作', busy: '奶蛙正在忙，等它一下',
    unsafe: '世界频道不能发链接、号码或联系方式哦', worldcap: '今天在世界频道说得够多啦，明天再来',
    emotes: '一句话里的表情太多啦，最多 6 个'
  };
  function text(code) { return ERRORS[code] || '出了点小问题（' + code + '）'; }

  // 把 call(method, args) 包成 adapter.friends.list(...) 这种
  function build(mode, call, extra) {
    var a = { mode: mode, call: call, methods: METHODS.slice() };
    METHODS.forEach(function (m) {
      var p = m.split('.'), fn = function () { return call(m, Array.prototype.slice.call(arguments)); };
      if (p.length === 1) a[m] = fn;
      else { a[p[0]] = a[p[0]] || {}; a[p[0]][p[1]] = fn; }
    });
    for (var k in extra) a[k] = extra[k];
    return a;
  }

  function http(opt) {
    opt = opt || {};
    var base = String(opt.base || '').replace(/\/+$/, '');
    var tokenOf = typeof opt.token === 'function' ? opt.token : function () { return opt.token || ''; };
    var timeout = opt.timeout || 8000;
    function call(method, args) {
      if (METHODS.indexOf(method) < 0) return Promise.resolve({ ok: false, error: 'nomethod' });
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, timeout) : 0;
      var headers = { 'Content-Type': 'application/json' }, tk = tokenOf();
      if (tk) headers.Authorization = 'Bearer ' + tk;
      return fetch(base + '/social/v1/' + method, { method: 'POST', headers: headers, body: JSON.stringify({ args: args || [] }), signal: ctl ? ctl.signal : undefined, credentials: opt.credentials || 'omit' })
        .then(function (r) { return r.json().catch(function () { return { ok: false, error: r.ok ? 'server' : 'net' }; }); })
        .then(function (j) { return j && typeof j === 'object' && 'ok' in j ? j : { ok: false, error: 'server' }; })
        .catch(function () { return { ok: false, error: 'net' }; })
        .then(function (j) { clearTimeout(timer); return j; });
    }
    var ws = null, wsFn = null, retry = 0;
    function listen(fn) {
      wsFn = fn;
      if (!opt.ws || typeof WebSocket === 'undefined') return function () {};
      function open() {
        try { ws = new WebSocket(opt.ws + (opt.ws.indexOf('?') < 0 ? '?' : '&') + 't=' + encodeURIComponent(tokenOf() || '')); } catch (e) { return; }
        ws.onmessage = function (ev) { var m = null; try { m = JSON.parse(ev.data); } catch (e) {} if (m && wsFn) wsFn(m); };
        ws.onopen = function () { retry = 0; };
        ws.onclose = function () { ws = null; if (wsFn) setTimeout(open, Math.min(30000, 1000 * Math.pow(2, retry++))); };
      }
      open();
      return function () { wsFn = null; try { ws && ws.close(); } catch (e) {} };
    }
    return build('http', call, { label: '联机', pump: null, pollMs: opt.pollMs || 8000, idleMs: opt.idleMs || 30000, listen: listen });
  }

  window.NaiwaSocialNet = { version: '0.1.0', methods: METHODS, errors: ERRORS, text: text, build: build, http: http };
})();
