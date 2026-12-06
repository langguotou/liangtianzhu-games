/* 公告弹窗：管理员在后台（admin.html）写公告，玩家进主界面时弹一次。
   按钮：「关闭」只关这一次；「今日不再显示」当天（北京时间）不再弹，管理员发布新公告后会再弹。 */
(() => {
  'use strict';
  const KEY = 'naiwaann:hide';
  const cstDay = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const readHide = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const writeHide = (id) => { try { localStorage.setItem(KEY, JSON.stringify({ id, day: cstDay() })); } catch {} };
  const el = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };

  let shown = false;
  function show(d) {
    if (shown) return;
    shown = true;
    const mask = el('div', 'position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,40,70,.55);font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;-webkit-tap-highlight-color:transparent');
    const card = el('div', 'width:min(368px,100%);max-height:88vh;display:flex;flex-direction:column;padding:16px 15px 14px;border-radius:26px;background:linear-gradient(#ffffff,#eef5fb);color:#2b3a57;border:4px solid #2b3a57;box-shadow:0 8px 0 #b9c9d8;text-align:center');
    const title = el('h2', 'margin:0 0 8px;font-size:24px;font-weight:900;color:#ffb21f;-webkit-text-stroke:1.5px #2b3a57;paint-order:stroke fill;text-shadow:0 3px 0 #2b3a57;letter-spacing:2px', d.title || '公告');
    const body = el('div', 'flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;text-align:left;font-size:12.5px;line-height:1.48;font-weight:600;word-break:break-word;padding:2px 4px;margin-bottom:10px');
    const textEl = el('div', 'white-space:pre-wrap', d.text);
    body.append(textEl);
    if (d.image) {
      const qrBox = el('div', 'margin:8px auto 2px;padding:8px 8px 6px;border-radius:14px;background:#fff;border:2.5px solid #2b3a57;text-align:center');
      const cap = el('div', 'font-size:13px;font-weight:900;color:#2b3a57;margin-bottom:6px', d.imageCaption || '最新资讯可在抖音获取');
      const img = el('img', 'display:block;width:min(195px,70%);height:auto;margin:0 auto;border-radius:10px;border:2px solid #d5e0ec');
      img.src = d.image;
      img.alt = d.imageCaption || '抖音二维码';
      const tip = el('div', 'margin-top:5px;font-size:11px;color:#5a6b85;font-weight:700', '长按保存图片 · 打开抖音扫一扫');
      qrBox.append(cap, img, tip);
      body.append(qrBox);
    }
    const row = el('div', 'display:flex;gap:10px');
    const btn = (label, primary) => el('button', 'flex:1;padding:11px 6px;border-radius:999px;font-size:16px;font-weight:900;font-family:inherit;cursor:pointer;border:3px solid #2b3a57;box-shadow:0 3px 0 #2b3a57;' + (primary ? 'background:linear-gradient(#ffe46b,#ffae1f);color:#5a2c00' : 'background:#fff;color:#2b3a57'), label);
    const closeBtn = btn('关闭', false);
    const hideBtn = btn('今日不再显示', true);
    row.append(closeBtn, hideBtn);
    card.append(title, body, row);
    mask.append(card);
    document.body.append(mask);

    const opened = performance.now();
    const guard = () => performance.now() - opened < 400;
    const close = () => { window.removeEventListener('keydown', onKey, true); mask.remove(); };
    const onKey = (e) => {
      if (e.code === 'Escape') close();
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    closeBtn.onclick = () => { if (!guard()) close(); };
    hideBtn.onclick = () => { if (guard()) return; writeHide(d.id); close(); };
    mask.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  const inHome = () => {
    if (document.getElementById('boot')) return false;
    const g = window.__naiwaGameApi;
    if (g && typeof g.phase === 'function' && g.phase() !== 'idle') return false;
    for (const sel of ['.mp-modal', '.mp-countdown', '.mp-board']) {
      for (const n of document.querySelectorAll(sel)) { if (!n.hidden) return false; }
    }
    return true;
  };
  function whenHome(fn) {
    let okSince = 0;
    const t = setInterval(() => {
      if (!inHome()) { okSince = 0; return; }
      if (!okSince) { okSince = performance.now(); return; }
      if (performance.now() - okSince < 150) return;
      clearInterval(t);
      fn();
    }, 100);
  }
  fetch('/mp/api/announce?t=' + Date.now(), { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !d.ok || !d.enabled || !d.text) return;
      const h = readHide();
      if (h && h.id === d.id && h.day === cstDay()) return;
      whenHome(() => show(d));
    })
    .catch(() => {});
})();
