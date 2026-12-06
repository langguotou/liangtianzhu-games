/* 加载界面：主界面背景 + 进度条。游戏本体通过 window.__naiwaBoot.set(百分比) / done() 汇报进度。 */
(() => {
  'use strict';
  const el = document.getElementById('boot');
  if (!el) return;
  const fill = el.querySelector('.boot-bar i');
  const pct = el.querySelector('.boot-row b');
  const tipEl = el.querySelector('.boot-tip');
  const runner = el.querySelector('.boot-runner');
  const TIPS = [
    '正在进入神界…',
    '左右滑换道 · 上滑跳 · 下滑滚',
    '开宝箱能集齐奶豪碎片',
    '每日签到，第 7 天有大礼',
    '点角色旁的「!」可以升级英雄',
  ];
  let tipIndex = 0;
  const tipTimer = setInterval(() => {
    tipIndex = (tipIndex + 1) % TIPS.length;
    tipEl.textContent = TIPS[tipIndex];
  }, 2600);
  let target = 0, shown = 0, finished = false, last = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // 还没收到进度时也慢慢往前挪一点（最多到 8%），免得像卡住了
    const goal = finished ? 100 : Math.max(target, Math.min(8, shown + dt * 4));
    shown += (goal - shown) * Math.min(1, dt * (finished ? 9 : 5));
    if (goal - shown < 0.2) shown = goal;
    fill.style.width = shown.toFixed(1) + '%';
    // 小奶蛙踩在进度条上，跟着金色进度的最前端往前跑
    if (runner) runner.style.left = Math.max(3, shown).toFixed(1) + '%';
    pct.textContent = Math.floor(shown) + '%';
    if (finished && shown >= 100) {
      clearInterval(tipTimer);
      setTimeout(() => {
        el.classList.add('boot-out');
        setTimeout(() => el.remove(), 500);
      }, 150);
      return;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  window.__naiwaBoot = {
    set(p, tip) {
      target = Math.max(target, Math.min(99, Number(p) || 0));
      if (tip) { tipEl.textContent = tip; }
    },
    done() { finished = true; },
  };
})();
