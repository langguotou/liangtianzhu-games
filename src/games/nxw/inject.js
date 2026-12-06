/* 奶蛙小窝：游玩时长 + 小游戏最高分上报 */
(function () {
  'use strict';
  if (window.__LTZ_NXW__) return;
  window.__LTZ_NXW__ = true;
  var GAME = 'nxw';
  var activeMs = 0, last = Date.now();
  var bests = { 'jump-best': 0, 'naiwa-boot-run-best-v1': 0, 'naiwa-treehole-wait-best-v1': 0 };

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
  window.__LTZ_NXW_FLUSH__ = function () { flush(10000); };

  // 小游戏最高分涨了就上报
  setInterval(function () {
    Object.keys(bests).forEach(function (k) {
      var v = 0;
      try { v = Number(localStorage.getItem(k)) || 0; } catch (e) {}
      if (v > bests[k]) {
        bests[k] = v;
        tick();
        var ms = Math.round(activeMs);
        activeMs = 0;
        post(v, ms, { key: k, best: v });
      }
    });
  }, 3000);
})();
