/* 奶蛙小窝 · 新玩耍页 NaiwaPlayPage 0.1.1（0.10.147；0.10.171 修复从玩耍页点别的页签）
 *
 * 用户要求：玩耍页整页重新设计成手绘风的一整面；去掉底下的大笑、原地跳跳这些；主体就是两张横版海报——奶蛙寻宝、点心快线；要像游戏。
 * 做法：不改游戏的玩耍页数据和按钮，只在它的 .play-room 里插一块新页面（.nw-play），原来的子项全部藏起来；
 *   新页面上的按钮去点原来的按钮（跑酷、出门逛逛、专注、跳一跳），寻宝直接打开 NaiwaExpedition。
 *   页面铺满底部导航以上的整块屏幕（html.nw-play-on 时生效），关掉玩耍页就恢复。
 * 0.10.171：玩耍页铺在底栏上面、底栏还能点。原运行包点“陪伴”只换底栏高亮、不关弹出页（原来弹出页盖住整个屏幕，点不到底栏），
 *   于是点“玩耍”再点“陪伴”时玩耍页还挡在上面。现在从玩耍页点别的页签，先用原来的关闭按钮关掉玩耍页，再交给原来的页签逻辑。
 * 海报上的小字：寻宝显示撤离次数、最好一次的价值和仓库装备数；快线显示今日挑战。
 */
(function () {
  'use strict';
  if (window.NaiwaPlayPage) return;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function art(kind) {
    var img = document.querySelector('.play-room .mode-entry.' + kind + ' .mode-art');
    return img ? img.getAttribute('src') : './assets/ui/mode-' + (kind === 'runner' ? 'runner' : 'adventure') + '-v0121.png';
  }
  function expInfo() {
    try {
      // 0.10.182：奶蛙探险（林间肉鸽）的记录在同一个存档的 rogue 字段
      var r = (JSON.parse(localStorage.getItem('naiwa-expedition-v1') || 'null') || {}).rogue || {};
      return [r.runs ? '胜利 ' + (r.wins | 0) + ' / ' + r.runs + ' 次' : '还没去过', r.bestPower ? '最高星运 ' + r.bestPower : ''].filter(Boolean);
    } catch (e) { return []; }
  }
  function runInfo() {
    try {
      var d = window.NaiwaRunnerPlus && NaiwaRunnerPlus.debug && NaiwaRunnerPlus.debug.daily && NaiwaRunnerPlus.debug.daily();
      if (d && d.text) return [(d.claimed ? '今日挑战已完成' : '今日挑战：' + d.text)];
    } catch (e) {}
    return ['小镇 · 码头 · 森林'];
  }
  // 藏宝图底纹：虚线小路、红色 X、指南针；跑酷底纹：云朵、远山、铁轨
  var MAP_SVG = '<svg class="nw-deco" viewBox="0 0 340 200" preserveAspectRatio="none" aria-hidden="true">' +
    '<path d="M18 170 C 70 120, 110 190, 150 140 S 230 60, 300 70" fill="none" stroke="#c2581c" stroke-width="3" stroke-dasharray="7 8" stroke-linecap="round" opacity=".55"/>' +
    '<path d="M292 58 l16 16 M308 58 l-16 16" stroke="#d94a3a" stroke-width="5" stroke-linecap="round" opacity=".75"/>' +
    '<circle cx="40" cy="40" r="16" fill="none" stroke="#9a6a3a" stroke-width="2.5" opacity=".4"/><path d="M40 20 L44 40 L40 60 L36 40 Z" fill="#9a6a3a" opacity=".35"/>' +
    '<path d="M0 0 H340 V200 H0 Z" fill="none" stroke="#b9773f" stroke-width="2" stroke-dasharray="2 10" opacity=".35"/></svg>';
  var RUN_SVG = '<svg class="nw-deco" viewBox="0 0 340 200" preserveAspectRatio="none" aria-hidden="true">' +
    '<ellipse cx="250" cy="38" rx="34" ry="12" fill="#fff" opacity=".9"/><ellipse cx="275" cy="32" rx="22" ry="12" fill="#fff" opacity=".9"/>' +
    '<ellipse cx="70" cy="30" rx="26" ry="9" fill="#fff" opacity=".8"/>' +
    '<path d="M0 150 Q 60 118 120 140 T 240 132 T 340 138 V200 H0 Z" fill="#9fd98a" opacity=".8"/>' +
    '<path d="M0 178 H340" stroke="#8a5a36" stroke-width="5"/><path d="M0 190 H340" stroke="#8a5a36" stroke-width="5"/>' +
    '<g stroke="#b9773f" stroke-width="6">' + [10, 40, 70, 100, 130, 160, 190, 220, 250, 280, 310].map(function (x) { return '<path d="M' + x + ' 172 V196"/>'; }).join('') + '</g></svg>';

  function townVisited() { try { return localStorage.getItem('naiwa-town-visited-v1') === '1'; } catch (e) { return true; } }
  function build(room) {
    var box = room.querySelector('.nw-play');
    if (!box) { box = document.createElement('div'); box.className = 'nw-play'; room.insertBefore(box, room.firstChild); box.addEventListener('click', onClick); }
    var e = expInfo(), r = runInfo(), fresh = !townVisited();
    var html =
      '<header class="nw-play-head"><button type="button" class="nw-back" data-nw="close" aria-label="返回小窝"></button>' +
        '<div class="nw-title"><b>出发去玩</b><small>今天去哪儿冒险？</small></div></header>' +
      // 0.10.168：最上面一张“出去玩”：带奶蛙推门去小院。小院里有建设、宠物屋、小火车，各个玩法的入口也都在那儿
      '<button type="button" class="nw-outing' + (fresh ? ' fresh' : '') + '" data-nw="outing">' +
        '<span class="nw-outing-pic" aria-hidden="true"></span>' +
        '<span class="nw-outing-tx"><span class="nw-tag green">' + (fresh ? '新来的先逛这里' : '小院') + '</span><b class="nw-name">出去玩</b>' +
        '<small>推门去小院 · 盖房子 · 看宠物</small></span>' +
        '<span class="nw-go green">出门 ▶</span></button>' +
      '<button type="button" class="nw-banner nw-treasure" data-nw="treasure" data-exp-entry="1">' + MAP_SVG +
        '<span class="nw-text"><span class="nw-tag">林间肉鸽</span><b class="nw-name">奶蛙探险</b><small>打怪升级 · 元素流派 · 幸运发条</small>' +
        '<span class="nw-chips">' + e.map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') + '</span><span class="nw-go green">去探险 ▶</span></span>' +
        '<span class="nw-art"><img src="' + esc(art('adventure')) + '" alt=""></span></button>' +
      '<button type="button" class="nw-banner nw-runner" data-nw="runner">' + RUN_SVG +
        '<span class="nw-art"><img src="' + esc(art('runner')) + '" alt=""></span>' +
        '<span class="nw-text"><span class="nw-tag blue">跑酷</span><b class="nw-name">点心快线</b><small>跳上车顶 · 一路向前冲</small>' +
        '<span class="nw-chips">' + r.map(function (t) { return '<i>' + esc(t) + '</i>'; }).join('') + '</span><span class="nw-go orange">出发 ▶</span></span></button>' +
      '<div class="nw-extra"><span class="nw-extra-tx"><b>小玩法</b><small>在小窝里就能玩</small></span>' +
        '<button type="button" class="nw-mini" data-nw="focus" aria-label="奶蛙陪你专注"><img src="./assets/ui/hand/i-timer.webp" alt=""><small>专注</small></button>' +
        '<button type="button" class="nw-mini" data-nw="jump" aria-label="奶蛙跳一跳"><img src="./assets/ui/hand/i-jump.webp" alt=""><small>跳一跳</small></button>' +
      '</div>' +
      (window.__NAIWA_WEB_EDITION__ ? (
        '<section class="nw-web-shops" aria-label="萝卜的奶蛙小店">' +
          '<div class="nw-web-shops-head"><b>萝卜的奶蛙小店</b><small>更多奶蛙网页小游戏</small></div>' +
          '<div class="nw-web-shops-list">' +
            '<a class="nw-shop-link burger" href="https://naiwachanting.pages.dev/" target="_blank" rel="noopener noreferrer">' +
              '<img src="./assets/ui/ext-burger.jpg" alt="奶蛙疯狂汉堡店" loading="lazy">' +
              '<span class="nw-shop-copy">' +
                '<span class="nw-shop-row"><b>奶蛙疯狂汉堡店</b><i class="nw-shop-badge">新作</i></span>' +
                '<small>煎肉、叠堡、招待顾客，和奶蛙一起经营汉堡店。</small>' +
              '</span>' +
              '<em class="nw-shop-go">去开店 ↗</em>' +
            '</a>' +
            '<a class="nw-shop-link teashop" href="https://naiwanaichadian.pages.dev/" target="_blank" rel="noopener noreferrer">' +
              '<img src="./assets/ui/ext-teashop.png" alt="奶蛙奶茶店" loading="lazy">' +
              '<span class="nw-shop-copy">' +
                '<span class="nw-shop-row"><b>奶蛙奶茶店</b><i class="nw-shop-badge tea">小店</i></span>' +
                '<small>倒茶、加奶、放珍珠，熟悉的小店一直在。</small>' +
              '</span>' +
              '<em class="nw-shop-go">去开店 ↗</em>' +
            '</a>' +
          '</div>' +
        '</section>'
      ) : '');
    if (box.dataset.sig !== html) { box.innerHTML = html; box.dataset.sig = html; }
  }
  function clickOriginal(sel) { var b = document.querySelector(sel); if (b) b.click(); }
  function playOpen() { var sb = document.getElementById('sheetBackdrop'); return !!(sb && !sb.hidden && sb.querySelector('.play-room')); }
  // 0.10.171：捕获阶段先于底栏按钮自己的处理。原关闭按钮在玩耍页首页会整个关掉弹出页（不是返回上一层），最多点三次防万一
  function closePlayForTab(ev) {
    var b = ev.target && ev.target.closest && ev.target.closest('.bottom-nav [data-tab]');
    if (!b || b.dataset.tab === 'play' || !playOpen()) return;
    for (var i = 0; i < 3 && playOpen(); i++) clickOriginal('#sheetBackdrop .close-sheet');
    try { sync(); } catch (e) {}
  }
  function onClick(ev) {
    var b = ev.target.closest('[data-nw]'); if (!b) return;
    var k = b.dataset.nw;
    if (k === 'treasure') return;                     // 由 exp.js 捕获 data-exp-entry 打开寻宝
    ev.preventDefault();
    if (k === 'outing') {
      var T = window.NaiwaTown;
      if (T && T.enter && !(T.off && T.off())) { clickOriginal('#sheetBackdrop .close-sheet'); setTimeout(function () { T.enter(); }, 60); }
      else clickOriginal('.play-room .courtyard-entry');
      return;
    }
    if (k === 'runner') clickOriginal('.play-room .mode-entry.runner');
    else if (k === 'yard') clickOriginal('.play-room .courtyard-entry');
    else if (k === 'focus') clickOriginal('.play-room [data-action="focus-open"]');
    else if (k === 'jump') clickOriginal('.play-room [data-action="game-jump"]');
    else if (k === 'close') clickOriginal('#sheetBackdrop .close-sheet');
  }
  function sync() {
    var sb = document.getElementById('sheetBackdrop'), room = sb && !sb.hidden ? sb.querySelector('.play-room') : null;
    document.documentElement.classList.toggle('nw-play-on', !!room);
    if (!room) return;
    var nav = document.querySelector('.bottom-nav');
    // 0.10.149：底栏是悬空的卡片，页面铺到底栏上沿为止（含底栏下面的空隙）
    if (nav) { var nr = nav.getBoundingClientRect(); if (nr.height) document.documentElement.style.setProperty('--nw-nav-h', Math.max(0, Math.round(window.innerHeight - nr.top + 6)) + 'px'); }
    build(room);
  }
  var q = false;
  function boot() {
    var sb = document.getElementById('sheetBackdrop');
    if (!sb) return setTimeout(boot, 300);
    new MutationObserver(function () { if (q) return; q = true; requestAnimationFrame(function () { q = false; try { sync(); } catch (e) {} }); })
      .observe(sb, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    window.addEventListener('resize', function () { try { sync(); } catch (e) {} });
    document.addEventListener('click', closePlayForTab, true);
    sync();
  }
  window.NaiwaPlayPage = { version: '0.1.1', refresh: sync, isOpen: playOpen };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
