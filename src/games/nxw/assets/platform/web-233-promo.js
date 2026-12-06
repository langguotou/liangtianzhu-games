/* 奶蛙小窝 · 网页版 233 乐园引导弹窗（纯 ES2018 语法）
 * 用于网页版看广告、奶糖获取、星月典藏奖池、创建公会等仅在 233 乐园开放的功能引导。
 */
(function () {
  'use strict';
  if (window.NaiwaWebPromo) return;

  var DOWNLOAD_URL = 'https://hello.heitang666.com/vgySOy';
  var SEARCH_KEY = '233奶蛙小窝';

  var SCENES = {
    ad: {
      pill: '233 乐园开放',
      title: '看广告福利在 233 乐园开放',
      sub: '网页版暂不支持看广告领奖励。请在 <strong>233 乐园搜索「233奶蛙小窝」</strong>，即可看广告领饼干、星砂与结算翻倍福利！',
      step2: '在 233 乐园搜索框输入 <span class="nw-p233-kw">233奶蛙小窝</span>',
      step3: '进入 233 版奶蛙小窝，畅享看广告福利与完整玩法',
      cta: '前往下载 233 奶蛙小窝'
    },
    runner_revive: {
      pill: '233 乐园看广告免费复活',
      title: '看广告免费复活在 233 乐园开放',
      sub: '网页版可使用<strong>星钻复活</strong>继续冲刺；前往 <strong>233 乐园搜索「233奶蛙小窝」</strong> 即可每天享 3 次看广告免费复活与完整福利！',
      step2: '在 233 乐园搜索框输入 <span class="nw-p233-kw">233奶蛙小窝</span>',
      step3: '在设置里登录同一个云账号，网页进度无缝同步到 233',
      cta: '前往下载 233 奶蛙小窝'
    },
    candy: {
      pill: '233 乐园获取',
      title: '更多奶糖请在 233 乐园获取',
      sub: '网页版可通过每日领取与探险获取奶糖；如需获取更多奶糖抽宠物扭蛋，请在 <strong>233 乐园搜索「233奶蛙小窝」</strong>体验完整版！',
      step2: '在 233 乐园搜索框输入 <span class="nw-p233-kw">233奶蛙小窝</span>',
      step3: '进入 233 版奶蛙小窝，获取更多奶糖抽取稀有宠物',
      cta: '前往下载 233 奶蛙小窝'
    },
    supreme: {
      pill: '233 平台专属奖池',
      title: '星月典藏至臻奖池 · 233 平台开放',
      sub: '星月典藏至臻奖池仅在 233 平台开放，请直接在 <strong>233 平台搜「233奶蛙小窝」</strong> 体验至臻祈福，唤醒星月守夜人三阶典藏！',
      step2: '在 233 平台搜索框直接搜 <span class="nw-p233-kw">233奶蛙小窝</span>',
      step3: '网页版「森灵奇遇」常驻池仍可随时用星砂抽卡',
      cta: '前往下载 233 奶蛙小窝'
    },
    guild_create: {
      pill: '仅在 233 乐园开放',
      title: '创建公会仅在 233 乐园开放',
      sub: '网页版可以搜索并加入公会、参与签到与营地玩法；<strong>创建新公会仅在 233 乐园开放</strong>，请在 <strong>233 乐园搜索「233奶蛙小窝」</strong>！',
      step2: '在 233 乐园搜索框输入 <span class="nw-p233-kw">233奶蛙小窝</span>',
      step3: '在 233 版建好公会后，与网页版好友跨端同游篝火营地',
      cta: '前往下载 233 奶蛙小窝'
    },
    general: {
      pill: '233 乐园完整版',
      title: '前往 233 乐园体验完整版',
      sub: '看广告福利、星月典藏奖池、创建公会等更多玩法均在 233 乐园开放，请在 <strong>233 乐园搜索「233奶蛙小窝」</strong>！',
      step2: '在 233 乐园搜索框输入 <span class="nw-p233-kw">233奶蛙小窝</span>',
      step3: '登录云存档账号，网页版与 233 进度无缝互通',
      cta: '前往下载 233 奶蛙小窝'
    }
  };
  SCENES.iap = SCENES.general;
  SCENES.guild_rmb = SCENES.guild_create;
  SCENES.dia = SCENES.general;

  var mask = null;
  var card = null;
  var keyBound = false;
  var activeScene = 'general';
  var onCloseCb = null;

  function funnelUrl() {
    try {
      if (typeof window.__NAIWA_API_BASE__ === 'string') {
        var b0 = window.__NAIWA_API_BASE__.replace(/\/+$/, '');
        return (b0 ? b0 : '') + '/api/v3/ops/funnel';
      }
      var host = String(location.hostname || '').toLowerCase();
      if (
        (location.protocol === 'https:' && /naiwaxiaowu\.pages\.dev$/.test(host)) ||
        host === '127.0.0.1' || host === 'localhost'
      ) {
        return '/api/v3/ops/funnel';
      }
      if (window.NaiwaAliyunCloud && typeof window.NaiwaAliyunCloud.apiBase === 'function') {
        var b = window.NaiwaAliyunCloud.apiBase();
        return (b ? String(b).replace(/\/+$/, '') : '') + '/api/v3/ops/funnel';
      }
    } catch (e) {}
    return 'https://forge-api.naiwakebiao.cn/naiwa-xiaowo/api/v3/ops/funnel';
  }

  function reportFunnel(evName, sceneKey) {
    try {
      var devId = '';
      try { devId = localStorage.getItem('naiwa-aliyun-device-v3') || ''; } catch (e) {}
      var tok = '';
      try {
        if (window.NaiwaAliyunCloud && typeof window.NaiwaAliyunCloud.token === 'function') {
          tok = window.NaiwaAliyunCloud.token() || '';
        }
      } catch (e) {}
      var headers = { 'Content-Type': 'application/json' };
      if (tok) headers.Authorization = 'Bearer ' + tok;
      fetch(funnelUrl(), {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ event: evName, scene: sceneKey || activeScene || 'general', deviceId: devId }),
        credentials: 'omit',
        keepalive: true
      }).catch(function () {});
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function copyText(text, btn, idleText) {
    function ok() {
      if (btn) {
        btn.textContent = '已复制 ✓';
        btn.classList.add('ok');
        setTimeout(function () {
          if (btn && btn.isConnected) {
            btn.textContent = idleText;
            btn.classList.remove('ok');
          }
        }, 2000);
      }
      if (window.NaiwaHost && window.NaiwaHost.toast) {
        try { window.NaiwaHost.toast('已复制到剪贴板'); } catch (e) {}
      }
    }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'readonly');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        ok();
      } catch (e) {
        if (window.NaiwaHost && window.NaiwaHost.toast) {
          try { window.NaiwaHost.toast('请长按上方文字手动复制'); } catch (x) {}
        }
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(ok, fallback);
    } else {
      fallback();
    }
  }

  function ensureDom() {
    if (mask && mask.isConnected) return;
    mask = document.createElement('div');
    mask.id = 'nwWeb233Promo';
    mask.className = 'nw-p233-mask';
    mask.hidden = true;
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.setAttribute('aria-labelledby', 'nwP233Title');
    mask.innerHTML = '<section class="nw-p233-card"></section>';
    card = mask.querySelector('.nw-p233-card');
    document.body.appendChild(mask);

    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (evName) {
      mask.addEventListener(evName, function (e) { e.stopPropagation(); }, { passive: true });
    });

    mask.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === mask || (e.target.closest && e.target.closest('.nw-p233-close'))) {
        close();
        return;
      }
      var cta = e.target.closest && e.target.closest('.nw-p233-cta');
      if (cta) {
        reportFunnel('promo_download', activeScene);
        return;
      }
      var btn = e.target.closest && e.target.closest('[data-p233]');
      if (!btn) return;
      var act = btn.getAttribute('data-p233');
      if (act === 'copy-kw') {
        reportFunnel('promo_copy_kw', activeScene);
        copyText(SEARCH_KEY, btn, '复制「233奶蛙小窝」');
      } else if (act === 'copy-url') {
        reportFunnel('promo_copy_url', activeScene);
        copyText(DOWNLOAD_URL, btn, '复制下载链接');
      }
    });

    if (!keyBound) {
      keyBound = true;
      document.addEventListener('keydown', function (e) {
        if (mask && !mask.hidden && (e.key === 'Escape' || e.key === 'Esc')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          close();
        }
      }, true);
    }
  }

  function open(sceneKey, extra) {
    ensureDom();
    var key = SCENES[sceneKey] ? sceneKey : 'general';
    var trackScene = (extra && extra.trackScene) ? String(extra.trackScene) : (sceneKey === 'settings' ? 'settings' : key);
    activeScene = trackScene;
    onCloseCb = (extra && typeof extra.onClose === 'function') ? extra.onClose : null;
    var sc = SCENES[key];
    var itemHint = (extra && extra.title) ? ('<br><span>当前查看：<strong>' + esc(extra.title) + '</strong></span>') : '';
    card.className = 'nw-p233-card scene-' + key;
    card.innerHTML =
      '<button type="button" class="nw-p233-close" aria-label="关闭弹窗">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>' +
      '</button>' +
      '<div class="nw-p233-head">' +
        '<span class="nw-p233-pill"><img src="./icon.svg" alt="">' + esc(sc.pill) + '</span>' +
        '<h3 class="nw-p233-title" id="nwP233Title">' + esc(sc.title) + '</h3>' +
        '<p class="nw-p233-sub">' + sc.sub + itemHint + '</p>' +
      '</div>' +
      '<div class="nw-p233-steps">' +
        '<div class="nw-p233-step"><span class="nw-p233-num">1</span><span>打开或下载「233 乐园」App</span></div>' +
        '<div class="nw-p233-step"><span class="nw-p233-num">2</span><span>' + sc.step2 + '</span></div>' +
        '<div class="nw-p233-step"><span class="nw-p233-num">3</span><span>' + esc(sc.step3) + '</span></div>' +
      '</div>' +
      '<div class="nw-p233-urlbar">' +
        '<span>直达下载</span>' +
        '<code>' + esc(DOWNLOAD_URL) + '</code>' +
      '</div>' +
      '<a class="nw-p233-cta" href="' + DOWNLOAD_URL + '" target="_blank" rel="noopener noreferrer">' + esc(sc.cta) + ' ↗</a>' +
      '<div class="nw-p233-actions">' +
        '<button type="button" class="nw-p233-btn" data-p233="copy-kw">复制「233奶蛙小窝」</button>' +
        '<button type="button" class="nw-p233-btn" data-p233="copy-url">复制下载链接</button>' +
      '</div>' +
      '<p class="nw-p233-foot">✦ 网页版与 233 乐园支持云账号存档互通，在「设置」中保存或登录云账号即可同步进度不丢档。</p>';

    mask.hidden = false;
    mask.classList.remove('on');
    void mask.offsetWidth;
    mask.classList.add('on');
    reportFunnel('promo_open', trackScene);
  }

  function close() {
    if (!mask || mask.hidden) return;
    var cb = onCloseCb;
    onCloseCb = null;
    mask.classList.remove('on');
    setTimeout(function () {
      if (mask && !mask.classList.contains('on')) mask.hidden = true;
      if (cb) { try { cb(); } catch (e) {} }
    }, 210);
  }

  window.NaiwaWebPromo = {
    version: '1.1.0',
    downloadUrl: DOWNLOAD_URL,
    searchKey: SEARCH_KEY,
    open: open,
    close: close,
    reportFunnel: reportFunnel,
    isOpen: function () { return !!(mask && !mask.hidden); }
  };
})();
