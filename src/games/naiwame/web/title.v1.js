/* 带深色描边的标题统一改成签到标题 / 商店角色名的画法（游戏画布里的标题函数）：
   900 粗 sans-serif，先画字号 0.2 倍粗的深棕圆角描边，再填浅黄→橙的竖向渐变。
   作用范围：弹窗大标题 .mp-card h2、公告标题（announce.v3 的内联描边 h2，按"有描边"识别）、奶神榜标题 .rk-title、
   联机倒计时 .mp-countdown、加载画面 .boot-title。签到标题 .ci-title 已经是画布，不处理。
   做法：在元素里放一个画布画字（aria-label 保留原文）；元素文字被别的脚本改掉时自动重画。 */
(() => {
  'use strict';
  // 固定的几类 + 任何带描边的 h2（公告标题用内联样式，颜色会被浏览器改写成 rgb()，所以按"有没有描边"判断）
  const SEL = '.mp-card h2, .rk-title, .mp-countdown, .boot-title';
  const MARK = 'nwTitle';
  const isTarget = (el) => !el.classList.contains('ci-title') && (el.matches(SEL) || el.dataset[MARK] !== undefined || parseFloat(getComputedStyle(el).webkitTextStrokeWidth) > 0);

  function paint(el, text) {
    const cs = getComputedStyle(el);
    let size = parseFloat(cs.fontSize) || 24;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d');
    const fontOf = (sz) => '900 ' + sz + 'px sans-serif';
    // 太宽就缩小字号，免得超出弹窗
    const maxW = Math.max(60, (el.clientWidth || (el.parentElement && el.parentElement.clientWidth) || 9999) - 4);
    ctx.font = fontOf(size);
    let tw = ctx.measureText(text).width;
    if (tw + size * 0.4 > maxW) { size = Math.max(12, size * (maxW - size * 0.4) / tw); ctx.font = fontOf(size); tw = ctx.measureText(text).width; }
    const lw = size * 0.2, w = Math.ceil(tw + lw * 2 + 4), h = Math.ceil(size * 1.3 + lw * 2);
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.style.display = 'inline-block'; cv.style.verticalAlign = 'middle';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = fontOf(size); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(40, 24, 6, 0.85)';
    const x = w / 2, y = h / 2;
    ctx.strokeText(text, x, y);
    const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    g.addColorStop(0, '#fff8d2'); g.addColorStop(0.5, '#ffd45c'); g.addColorStop(1, '#e59a1c');
    ctx.fillStyle = g;
    ctx.fillText(text, x, y);
    el.dataset[MARK] = text;
    el.setAttribute('aria-label', text);
    // 原来的描边、阴影都去掉，只留画布
    el.style.webkitTextStroke = '0'; el.style.textShadow = 'none'; el.style.lineHeight = '0';
    el.replaceChildren(cv);
  }

  function fix(el) {
    const own = el.childNodes.length === 1 && el.firstChild.nodeName === 'CANVAS' && el.dataset[MARK] !== undefined;
    if (own) return;
    const text = (el.textContent || '').trim();
    if (!text) return;
    try { paint(el, text); } catch (e) { console.warn('title paint failed', e); }
  }

  let queued = false;
  function scan() {
    queued = false;
    document.querySelectorAll(SEL + ', h2').forEach((el) => { if (isTarget(el)) fix(el); });
  }
  // setTimeout 而不是 requestAnimationFrame：页面在后台时 rAF 不触发
  const later = () => { if (!queued) { queued = true; setTimeout(scan, 0); } };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true, characterData: true });
  scan();
  // 字体加载完、窗口尺寸变化后重画（字号可能随媒体查询改变）
  window.addEventListener('resize', () => { document.querySelectorAll('[data-nw-title]').forEach((el) => { delete el.dataset[MARK]; const t = el.getAttribute('aria-label'); if (t) { el.textContent = t; } }); later(); });
})();
