/* 2048 → 站点账号：结束时自动上报分数（MIT 原版逻辑不改，仅旁路监听） */
(function () {
  'use strict';
  if (!window.LTZ) return;

  var KEY = 'g2048';
  var runStart = Date.now();
  var lastScore = 0;
  var wasOver = null;      // null 表示还没取到初始状态（刷新时若已结束，不重复上报）
  var submitted = false;

  LTZ.home();

  function tick() {
    var g = window.__ltzGame;
    if (!g) { setTimeout(tick, 400); return; }

    if (g.score < lastScore) {          // 重新开局
      runStart = Date.now();
      submitted = false;
    }
    lastScore = g.score;

    if (wasOver === null) {
      wasOver = !!g.over;
      if (wasOver) submitted = true;    // 恢复的是已结束的存档，不当作新成绩
    } else if (g.over && !wasOver && !submitted && g.score > 0) {
      submitted = true;
      LTZ.submit(KEY, g.score, { durationMs: Date.now() - runStart, metadata: { source: '2048' } });
    } else if (!g.over && wasOver) {
      submitted = false;                // 点了「继续挑战」
    }
    wasOver = !!g.over;

    setTimeout(tick, 500);
  }

  tick();
})();
