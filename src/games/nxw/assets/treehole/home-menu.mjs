// Move existing buttons, preserving their original IDs, listeners, badges and save logic.
const side = document.querySelector('.side-tools');
const app = document.getElementById('app');
if (side && app) {
  const ids = ['album', 'birthdayEntry', 'starRiverEntry'];
  const original = ids.map(id => document.getElementById(id)).filter(Boolean);
  const button = document.createElement('button');
  button.id = 'homeMore'; button.type = 'button'; button.className = 'round-tool nw-more';
  button.setAttribute('aria-label', '更多小窝内容'); button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', 'homeMorePanel');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="2"/><rect x="14" y="4" width="6" height="6" rx="2"/><rect x="4" y="14" width="6" height="6" rx="2"/><rect x="14" y="14" width="6" height="6" rx="2"/></svg><span>更多</span><i id="homeMoreDot" hidden></i>';
  side.append(button); side.classList.add('nw-side-compact');
  const backdrop = document.createElement('div'); backdrop.className = 'nw-menu-backdrop'; backdrop.hidden = true;
  const panel = document.createElement('section'); panel.id = 'homeMorePanel'; panel.className = 'nw-menu'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '小窝更多内容');
  panel.setAttribute('aria-modal', 'true');
  panel.innerHTML = '<header><div><b>小窝里的小事</b><small>涂鸦、回忆与活动</small></div><button type="button" class="nw-menu-close" aria-label="收起更多内容"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button></header><div class="nw-menu-grid"></div>';
  const grid = panel.querySelector('.nw-menu-grid');
  original.forEach(element => grid.append(element));
  app.append(backdrop, panel);
  let opened = false;
  let animation;
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function place() {
    if (!opened) return;
    const rect = button.getBoundingClientRect();
    const vv = window.visualViewport;
    const width = (vv && vv.width) || innerWidth, height = (vv && vv.height) || innerHeight;
    const size = Math.min(300, width - 32);
    panel.style.width = `${size}px`;
    panel.style.left = `${Math.max(16, Math.min(width - size - 16, rect.right - size))}px`;
    panel.style.top = `${Math.max(16, Math.min(height - panel.offsetHeight - 20, rect.bottom + 10))}px`;
  }
  function close(restore = false) {
    if (!opened) return;
    opened = false; if (animation) animation.cancel(); button.setAttribute('aria-expanded', 'false');
    if (window.__NAIWA_TREEHOLE_HOST__) window.__NAIWA_TREEHOLE_HOST__.close();
    backdrop.hidden = true; panel.inert = true; panel.style.pointerEvents = 'none';
    if (reduce() || !panel.animate) panel.hidden = true;
    else { animation = panel.animate([{opacity: 1, transform: 'none'}, {opacity: 0, transform: 'translateY(-6px) scale(.98)'}], {duration: 140, easing: 'ease-in'}); animation.onfinish = () => { if (!opened) panel.hidden = true; }; }
    if (restore) button.focus({preventScroll: true});
  }
  button.onclick = event => {
    event.preventDefault(); event.stopImmediatePropagation();
    if (opened) { close(true); return; }
    if (!(window.__NAIWA_TREEHOLE_HOST__ && window.__NAIWA_TREEHOLE_HOST__.open())) return;
    opened = true; if (animation) animation.cancel(); panel.hidden = false; panel.inert = false; panel.style.pointerEvents = ''; backdrop.hidden = false;
    button.setAttribute('aria-expanded', 'true'); place();
    if (!reduce() && panel.animate) animation = panel.animate([{opacity: 0, transform: 'translateY(-8px) scale(.97)'}, {opacity: 1, transform: 'none'}], {duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)'});
    panel.querySelector('.nw-menu-close').focus({preventScroll: true});
  };
  backdrop.onclick = event => { event.stopPropagation(); close(true); };
  panel.querySelector('.nw-menu-close').onclick = () => close(true);
  // Capture first, then let each original game button handle this same click once.
  panel.addEventListener('click', event => { if (event.target.closest('.round-tool')) close(false); }, true);
  for (const layer of [panel, backdrop]) for (const type of ['pointerdown', 'pointerup', 'touchstart', 'touchend']) layer.addEventListener(type, event => event.stopPropagation(), {passive: true});
  document.addEventListener('keydown', event => {
    if (!opened) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); close(true); }
    if (event.key === 'Tab') {
      const controls = [...panel.querySelectorAll('button')].filter(n => !n.hidden && n.getClientRects().length);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); if (last) last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); if (first) first.focus(); }
    }
  }, true);
  const dot = document.getElementById('mailDot');
  const badge = document.getElementById('homeMoreDot');
  const sync = () => { badge.hidden = !dot || dot.hidden; if (opened) place(); };
  if (dot) new MutationObserver(sync).observe(dot, {attributes: true, attributeFilter: ['hidden']});
  original.forEach(n => new MutationObserver(sync).observe(n, {attributes: true, attributeFilter: ['hidden']}));
  window.addEventListener('resize', place);
  document.addEventListener('visibilitychange', () => { if (document.hidden) close(false); });
  const thEntry = document.getElementById('treeholeEntry');
  if (thEntry) thEntry.addEventListener('click', () => close(false), true);
  sync();
}
