/* 奶蛙小窝 · 手绘游戏界面 ui-theme 2.0（0.10.133）
 * 只负责“长相”：给货币加“＋”入口、把状态值喂给圆形仪表、给弹出页打标记换丝带颜色、小游戏全屏时收起 HUD。
 * 不改任何游戏规则；按钮仍然是原来的 data-action / id，点击仍由游戏自己处理。
 */
(function () {
  'use strict';
  if (window.NaiwaTheme) return;

  function walletPlus() {
    if (window.__NAIWA_WEB_EDITION__) return;
    ['wallet', 'sandWallet'].forEach(function (id) {
      var w = document.getElementById(id);
      if (!w || w.querySelector('.k-plus')) return;
      var i = document.createElement('i'); i.className = 'k-plus'; i.setAttribute('aria-hidden', 'true'); i.textContent = '+';
      w.appendChild(i);
    });
  }
  // 点货币上的“＋”打开小铺（小铺不可用时保持原来的点击行为）
  document.addEventListener('click', function (e) {
    var plus = e.target && e.target.closest && e.target.closest('.k-plus');
    if (!plus || !window.NaiwaShop || NaiwaShop.provider() === 'none') return;
    e.preventDefault(); e.stopPropagation();
    NaiwaShop.open();
  }, true);

  // 圆形仪表：读游戏写进去的数字
  function gauges() {
    [['care-feed', 'foodValue'], ['care-bath', 'cleanValue'], ['care-comfort', 'moodValue']].forEach(function (p) {
      var pill = document.querySelector('.status-pill[data-action="' + p[0] + '"]'), v = document.getElementById(p[1]);
      if (!pill || !v) return;
      var n = Math.max(0, Math.min(100, parseInt(v.textContent, 10) || 0));
      pill.style.setProperty('--p', n + '%');
      pill.classList.toggle('k-low', n < 30);
    });
  }
  function tagSheets() {
    var sb = document.getElementById('sheetBackdrop'), sheet = sb && sb.querySelector('.sheet');
    if (!sb) return;
    var content = document.getElementById('sheetContent');
    var kind = !sheet || sb.hidden ? '' : content && content.querySelector('.play-room') ? 'play' : content && content.querySelector('.game-settings') ? 'settings' : sheet.classList.contains('studio-panel') ? 'studio' : '';
    ['play', 'settings', 'studio'].forEach(function (k) { sb.classList.toggle('k-' + k + '-open', k === kind); });
  }
  function miniMode() {
    var mini = document.getElementById('mini');
    document.documentElement.classList.toggle('k-mini', !!(mini && !mini.hidden));
  }
  // 0.10.137：洗澡时打标记；矮屏（高 ≤ 720）把说话气泡挪到左边，不挡奶蛙的头（bath-plus 量 HUD 时会跳过它）
  function bathMode() {
    var stage = document.getElementById('stage'), on = !!(stage && stage.classList.contains('bp-bath'));
    var root = document.documentElement;
    root.classList.toggle('k-bath', on);
    root.classList.toggle('k-bath-side', on && window.innerHeight <= 720);
  }
  // 0.10.137：“坐一会/躺一会/跳支舞”按钮由游戏每帧按家具位置摆放；摆好后如果压到左右两列图标，就挪到两列中间的空地
  // 0.10.138：游戏每帧都会重写 left/top，所以这里不再改 left/top（会被盖掉），而是按游戏给的位置算出偏移，用 transform 挪开
  var dodgeOff = '', dodgeEl = null;
  function dodgeBubble() {
    try {
      var b = document.querySelector('.furniture-bubble'), stage = document.getElementById('stage');
      var off = '';
      if (b && !b.hidden && stage) {
        var sr = stage.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight, M = 14;
        var x0 = parseFloat(b.style.left), y0 = parseFloat(b.style.top);
        if (!isFinite(x0) || !isFinite(y0)) { var br = b.getBoundingClientRect(); x0 = br.left - sr.left; y0 = br.top - sr.top; }
        var x = x0, y = y0;
        ['.side-tools', '.talk-tray'].forEach(function (q) {
          var el = document.querySelector(q);
          if (!el || el.hidden || !el.offsetParent) return;
          var c = el.getBoundingClientRect();
          if (!c.width) return;
          var cl = c.left - sr.left - M, cr = c.right - sr.left + M, ct = c.top - sr.top - M, cb = c.bottom - sr.top + M;
          if (x + w <= cl || x >= cr || y + h <= ct || y >= cb) return;
          // 压到了：往下、往上、往旁边（远离这一列）三种挪法里，选挪得最少、又不出画面的
          var right = c.left > sr.left + sr.width / 2;
          var opts = [
            { dx: 0, dy: cb - y },
            { dx: 0, dy: ct - (y + h) },
            { dx: right ? cl - (x + w) : cr - x, dy: 0 }
          ].filter(function (o) {
            var nx = x + o.dx, ny = y + o.dy;
            return nx >= 6 && nx + w <= sr.width - 6 && ny >= 56 && ny + h <= sr.height - 8;
          }).sort(function (a, b2) { return Math.abs(a.dx) + Math.abs(a.dy) - Math.abs(b2.dx) - Math.abs(b2.dy); });
          if (opts.length) { x += opts[0].dx; y += opts[0].dy; }
        });
        if (x !== x0 || y !== y0) off = 'translate(' + Math.round(x - x0) + 'px,' + Math.round(y - y0) + 'px)';
      }
      if (b && (off !== dodgeOff || b !== dodgeEl)) { b.style.transform = off; dodgeOff = off; dodgeEl = b; }
    } catch (e) {}
    requestAnimationFrame(dodgeBubble);
  }
  // 0.10.143：弹窗统一用蜡笔画风（skin.css）。网址加 ?skin=off 只在这一次打开时关掉画风（调试用，不记住）
  function skinStyle() {
    try { if (/[?&]skin=off\b/.test(location.search)) return ''; } catch (e) {}
    // 0.10.158：默认换成干净画风（clean）；?skin=crayon 看回蜡笔
    try { if (/[?&]skin=crayon\b/.test(location.search)) return 'crayon'; } catch (e) {}
    return 'clean';
  }
  var queued = false;
  function sync() {
    if (queued) return; queued = true;
    requestAnimationFrame(function () { queued = false; try { walletPlus(); gauges(); tagSheets(); miniMode(); bathMode(); } catch (e) {} });
  }
  function boot() {
    var sk = skinStyle();
    document.documentElement.classList.add('k-theme');
    if (sk) document.documentElement.classList.add('k-skin', 'k-skin-' + sk);
    try { localStorage.removeItem('naiwa-skin'); localStorage.removeItem('naiwa-pop-style'); } catch (e) {}   // 样稿阶段留下的选择，已经用不到
    sync();
    var watch = function (el, opts) { if (el) new MutationObserver(sync).observe(el, opts); };
    watch(document.getElementById('sheetBackdrop'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    watch(document.querySelector('.care-status'), { childList: true, subtree: true, characterData: true });
    watch(document.getElementById('mini'), { attributes: true, attributeFilter: ['hidden'] });
    ['wallet', 'sandWallet'].forEach(function (id) { watch(document.getElementById(id), { childList: true }); });
    watch(document.getElementById('stage'), { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', sync);
    setInterval(sync, 1500);
    requestAnimationFrame(dodgeBubble);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.NaiwaTheme = { version: '2.4.0', skin: function () { return skinStyle(); }, sync: sync };
})();
