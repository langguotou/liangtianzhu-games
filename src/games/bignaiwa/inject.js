/* 合成大奶娃：游玩时长 + 最高分上报 */
(function () {
  'use strict';
  if (window.__LTZ_DNW__) return;
  window.__LTZ_DNW__ = true;
  var GAME = 'bignaiwa';
  var activeMs = 0, last = Date.now(), sent = false;

  function tick() { var n = Date.now(); if (!document.hidden) activeMs += n - last; last = n; }
  setInterval(tick, 1000);

  function token() {
    try { return localStorage.getItem('token') || localStorage.getItem('guestToken') || ''; } catch (e) { return ''; }
  }
  function post(score, ms, meta) {
    var t = token();
    if (!t) return;
    var used = false;
    try { used = !!(window.__LTZ_CHEAT_USED || sessionStorage.getItem('ltz.cheat.used')); } catch (e) {}
    try {
      fetch('/api/scores', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify({ gameKey: GAME, score: Math.max(0, Math.round(score)), level: 1, durationMs: Math.max(0, Math.round(ms)), metadata: Object.assign({ cheatUsed: used }, meta || {}) })
      });
    } catch (e) {}
  }
  function flush(min) {
    tick();
    if (activeMs < (min || 10000)) return;
    var ms = Math.round(activeMs);
    activeMs = 0;
    post(0, ms, { session: true });
  }
  setInterval(function () { flush(120000); }, 15000);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(10000); else last = Date.now(); });
  window.addEventListener('pagehide', function () { flush(10000); });
  window.__LTZ_DNW_FLUSH__ = function () { flush(10000); };

  // 结算：state.over 时上报当局分数
  setInterval(function () {
    var d = window.__DNW__;
    if (!d || !d.state) return;
    var st = d.state;
    if (st.over && !sent && st.score > 0) {
      sent = true;
      tick();
      var ms = Math.round(activeMs);
      activeMs = 0;
      post(st.score, ms, { best: st.best, over: true });
    }
    if (!st.over && st.score === 0) sent = false;
  }, 800);
})();
