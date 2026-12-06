/* 加载界面：在进度条下面提示“正在下载什么”。只在加载界面（#boot）还在的时候工作，加载完就什么都不做。
   做法：记下每个开始的下载（<script>、fetch、XHR、图片、音频），用 PerformanceObserver 知道哪些已经下完，剩下的就是正在下的。 */
(() => {
  'use strict';
  const boot = document.getElementById('boot');
  const panel = boot && boot.querySelector('.boot-panel');
  if (!boot || !panel) return;
  const line = document.createElement('div');
  line.className = 'boot-dl';
  line.style.cssText = 'margin-top:8px;min-height:18px;color:#fff;font-weight:700;font-size:13px;line-height:1.4;text-shadow:0 2px 3px rgba(0,0,0,.5);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.95';
  line.textContent = '正在下载：游戏主程序';
  panel.appendChild(line);

  let active = true;
  const pending = new Map();   // 绝对地址 -> { label, t }
  let done = 0;
  const HERO = { classic: '经典奶蛙', buddha: '奶佛', wine: '酒神奶蛙', naihao: '奶豪', naiking: '奶king', tulang: '兔奶朗', naiyi: '奶医', naimao: '奶猫', yenai: '耶奶', naizhuxia: '奶猪侠', naichu: '奶畜', wanai: '蛙奶', heinaiba: '黑奶巴', naiba: '奶八', yuwa: '雨蛙', jsxn: '精神小奶', naichao: '奶焯', naiwen: '奶问', tenaipu: '特奶普' };
  const MODEL = [[/env_road/, '跑道'], [/env_truck/, '货车'], [/env_/, '场景'], [/tripo_convert|shop_classic|main_home/, '经典奶蛙模型'], [/play_jbi/, '金币'], [/play_jump/, '跳跃障碍'], [/play_slide/, '下滑障碍'],
    [/play_milk/, '狗奶'], [/play_sausage/, '春秋肠'], [/jelly-slipper/, '水晶拖鞋'], [/pet-/, '小狗伙伴'], [/crown-helmet/, '皇冠头盔'], [/shop_wine/, '酒神奶蛙模型']];
  const IMAGE = [[/naiwa-home/, '首页背景'], [/boot-runner/, '加载动画'], [/train-side/, '火车贴图'], [/clouds/, '云层'], [/shop-.*-bg|temple-bg|items-bg/, '商店背景'], [/^shop-/, '商店立绘'], [/^item-/, '道具图标'],
    [/^frame-/, '头像框'], [/spiral|splat/, '特效贴图'], [/coin|laurel|crest|medal|trophy/, '界面图标'], [/user-face|avatar/, '头像']];
  function heroName(file) { const id = file.replace(/\.(v\d+)?\.?(glb|png|jpg|webp)$/i, '').replace(/\.v\d+$/, ''); return HERO[id] || ''; }
  function label(u) {
    let p; try { p = new URL(u, location.href).pathname; } catch (e) { return ''; }
    if (/\/mp\/|weights\.json|mon[-\w]*\.json|\/health$/.test(p)) return '';          // 接口和监测不显示
    const file = p.split('/').pop() || '';
    if (/\.js$/i.test(file)) return /^game\./.test(file) ? '游戏主程序' : '界面脚本';
    if (/\.glb$/i.test(file)) { for (const [re, n] of MODEL) if (re.test(file)) return '模型 · ' + n; const h = heroName(file); return '模型 · ' + (h || '角色'); }
    if (/\.(png|jpe?g|webp|svg)$/i.test(file)) { for (const [re, n] of IMAGE) if (re.test(file)) return '图片 · ' + n; const h = heroName(file); return '图片 · ' + (h ? h + '立绘' : '界面'); }
    if (/\.(mp3|wav|ogg)$/i.test(file)) return /\/bgm\//.test(p) ? '背景音乐' : '音效';
    if (/\.css$/i.test(file)) return '样式';
    return '';
  }
  function abs(u) { try { return new URL(String(u), location.href).href; } catch (e) { return ''; } }
  function start(u) {
    if (!active || !u) return;
    const a = abs(u); if (!a || /^(data|blob):/.test(a) || pending.has(a) || fin.has(a)) return;
    const l = label(a); if (!l) return;
    pending.set(a, { label: l, t: performance.now() });
  }
  // 浏览器会提前下载后面的 <script>，“下完”的通知可能比“开始”先到，所以下完的地址单独记一份，避免之后又被当成正在下载
  const fin = new Set();
  function finish(a) { if (!a) return; pending.delete(a); if (!fin.has(a)) { fin.add(a); if (label(a)) done += 1; } }

  // 已经在页面里的 <script>（后面的还没解析到，定时再扫）
  function scanScripts() { document.querySelectorAll('script[src]').forEach((s) => { if (!s.__nwTip) { s.__nwTip = 1; start(s.src); s.addEventListener('load', () => finish(abs(s.src))); s.addEventListener('error', () => finish(abs(s.src))); } }); }
  // fetch / XHR
  try {
    const of = window.fetch;
    if (typeof of === 'function') window.fetch = function (input, init) { try { start(typeof input === 'string' ? input : (input && input.url)); } catch (e) {} return of.apply(this, arguments); };
    const oo = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (m, u) { try { start(u); const a = abs(u); this.addEventListener('loadend', () => finish(a)); } catch (e) {} return oo.apply(this, arguments); };
  } catch (e) {}
  // 图片 / 音频：包一层 src（platform.v2.js 之后还会再包一层，最终地址会走到这里）
  function wrapSrc(proto) {
    try {
      const d = Object.getOwnPropertyDescriptor(proto, 'src');
      if (!d || !d.set) return;
      Object.defineProperty(proto, 'src', { configurable: true, enumerable: d.enumerable, get() { return d.get.call(this); },
        set(v) { try { if (active) { start(v); const a = abs(v), el = this, off = () => finish(a); el.addEventListener('load', off, { once: true }); el.addEventListener('error', off, { once: true }); el.addEventListener('canplaythrough', off, { once: true }); } } catch (e) {} d.set.call(this, v); } });
    } catch (e) {}
  }
  wrapSrc(HTMLImageElement.prototype);
  if (window.HTMLMediaElement) wrapSrc(HTMLMediaElement.prototype);
  // 下完的：资源计时条目出现就算完成
  try { new PerformanceObserver((list) => { list.getEntries().forEach((e) => finish(e.name)); }).observe({ type: 'resource', buffered: true }); } catch (e) {}

  let lastText = '';
  const timer = setInterval(() => {
    if (!document.body.contains(boot) || boot.classList.contains('boot-out')) { active = false; clearInterval(timer); pending.clear(); return; }
    scanScripts();
    const now = performance.now();
    for (const [a, v] of pending) if (now - v.t > 90000) pending.delete(a);   // 90 秒还没结果的不再显示（多半是换线路重试了）
    let text;
    if (!pending.size) text = done ? '资源下载完成，正在准备画面…（已完成 ' + done + ' 个）' : '正在准备…';
    else {
      // 显示等得最久的那个；同名的合并
      let first = null; for (const v of pending.values()) if (!first || v.t < first.t) first = v;
      const secs = Math.floor((now - first.t) / 1000);
      text = '正在下载：' + first.label + (secs >= 3 ? '（' + secs + ' 秒）' : '') + (pending.size > 1 ? ' 等 ' + pending.size + ' 个' : '') + ' · 已完成 ' + done + ' 个';
    }
    if (text !== lastText) { lastText = text; line.textContent = text; }
  }, 250);
  window.__naiwaLoadTip = { pending: () => [...pending.values()].map((v) => v.label), done: () => done };
})();
