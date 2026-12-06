/* 奶蛙神跑：游玩时长上报（该游戏分数在它自己的账号云里，这里只记时长） */
(function () {
  'use strict';
  if (window.__LTZ_NMW__) return;
  window.__LTZ_NMW__ = true;
  var GAME = 'naiwame';
  var activeMs = 0, last = Date.now();

  function tick() { var n = Date.now(); if (!document.hidden) activeMs += n - last; last = n; }
  setInterval(tick, 1000);

  function token() {
    try { return localStorage.getItem('token') || localStorage.getItem('guestToken') || ''; } catch (e) { return ''; }
  }
  function flush(min) {
    tick();
    if (activeMs < (min || 10000)) return;
    var t = token();
    if (!t) return;
    var ms = Math.round(activeMs);
    activeMs = 0;
    var used = false;
    try { used = !!(window.__LTZ_CHEAT_USED || sessionStorage.getItem('ltz.cheat.used')); } catch (e) {}
    try {
      fetch('/api/scores', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify({ gameKey: GAME, score: 0, level: 1, durationMs: ms, metadata: { session: true, cheatUsed: used } })
      });
    } catch (e) {}
  }
  // 用站点账号自动登录游戏账号（只做一次，避免反复刷新）
  (function autoLogin() {
    try {
      var site = localStorage.getItem('token') || localStorage.getItem('guestToken') || '';
      if (!site) return;
      if (localStorage.getItem('naiwaacct:token')) return;
      if (sessionStorage.getItem('ltz.nw.autologin')) return;
      fetch('/mp/api/me', { headers: { 'X-LTZ-User': site } })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (!d || !d.ok || !d.username) return;
          try {
            localStorage.setItem('naiwaacct:token', site);
            localStorage.setItem('naiwaacct:user', d.username);
            sessionStorage.setItem('ltz.nw.autologin', '1');
          } catch (e) {}
          location.reload();
        })
        .catch(function () {});
    } catch (e) {}
  })();

  setInterval(function () { flush(120000); }, 15000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(10000); else last = Date.now(); });
  window.addEventListener('pagehide', function () { flush(10000); });
  window.__LTZ_NMW_FLUSH__ = function () { flush(10000); };
})();
