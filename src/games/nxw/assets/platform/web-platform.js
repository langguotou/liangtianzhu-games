/* 奶蛙小窝 · 网页版平台适配层（纯 ES2018 语法）
 * 取代 233 平台桥 bridge-233.js：
 * 1. 声明 window.__NAIWA_WEB_EDITION__ = true；
 * 2. 提供 window.NaiwaNative 拦截看广告与内购支付 → 弹出 233 乐园引导弹窗（不发放未支付商品/广告奖励）；
 * 3. 提供自包含 window.NaiwaTextGuard（网页版不依赖 233 外部 CDN，确保改名、公会、聊天气泡、自定义食物正常可用）。
 */
(function () {
  'use strict';
  window.__NAIWA_WEB_EDITION__ = true;
  if (window.NaiwaWebPlatform) return;

  function replyShop(requestId, payload) {
    try {
      if (window.NaiwaShop && typeof window.NaiwaShop.onNative === 'function') {
        window.NaiwaShop.onNative(requestId, JSON.stringify(payload));
      }
    } catch (e) {}
  }

  function lookupTitle(productId) {
    try {
      if (window.NaiwaEconomy && typeof window.NaiwaEconomy.product === 'function') {
        var ep = window.NaiwaEconomy.product(productId);
        if (ep && ep.title) return ep.title;
      }
      var cfg = window.NAIWA_SHOP_CONFIG;
      if (cfg && Array.isArray(cfg.products)) {
        for (var i = 0; i < cfg.products.length; i++) {
          if (cfg.products[i].id === productId) return cfg.products[i].title || '';
        }
      }
    } catch (e) {}
    return '';
  }

  function openPromo(scene, extra) {
    try {
      if (window.NaiwaWebPromo && typeof window.NaiwaWebPromo.open === 'function') {
        window.NaiwaWebPromo.open(scene, extra);
      }
    } catch (e) {}
  }

  // 供 shop.js / monetize.js / town.js / social.js 调用的网页版虚拟桥
  window.NaiwaNative = {
    showRewardedAd: function (placement, requestId) {
      openPromo('ad');
      replyShop(requestId, { ok: false, reason: 'web_233_only' });
    },
    purchase: function (productId, requestId) {
      var scene = productId === 'naiwa.guild.create' ? 'guild_create' : 'general';
      openPromo(scene);
      replyShop(requestId, { ok: false, reason: 'web_233_only', message: '' });
    },
    finishPurchase: function () {},
    restorePurchases: function (requestId) {
      openPromo('general');
      replyShop(requestId, { ok: false, reason: 'web_233_only' });
    },
    getProducts: function (csvIds, requestId) {
      replyShop(requestId, { ok: true, products: [] });
    }
  };

  // 兼容引用 Naiwa233Bridge 的模块：网页版广告展示入口仍可见，但真实播放会触发 233 引导弹窗
  window.Naiwa233Bridge = {
    version: 'web-1.0.0',
    isWebEdition: function () { return true; },
    isAdSupported: function () { return true; },
    isIapReady: function () { return false; },
    getUid: function () { return ''; },
    waitForUid: function () { return Promise.resolve(''); },
    getStatus: function () { return { adSupported: false, adChecked: true, iapReady: false, webEdition: true }; },
    onChange: function () { return function () {}; },
    showRewardedAd: function () {
      openPromo('ad');
      return Promise.resolve({ ok: false, reason: 'web_233_only' });
    },
    purchase: function (productId) {
      var id = typeof productId === 'string' ? productId : (productId && productId.id) || '';
      openPromo(id === 'naiwa.guild.create' ? 'guild_create' : 'general');
      return Promise.resolve({ ok: false, reason: 'web_233_only', message: '' });
    },
    ensureIapReady: function () { return Promise.resolve({ ok: false, reason: 'web_233_only' }); }
  };

  // 网页版自包含输入校验（不依赖 233 外部 CDN）
  var BAD_RE = /(<script|javascript:|onerror\s*=|onload\s*=|操你妈|草泥马|傻逼|弱智|狗娘养|去死吧|法轮功|毒品交易|色情网站|赌博平台)/i;
  function validatePlayerText(value, scene, required) {
    var s = String(value == null ? '' : value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (!s) {
      if (required === false) return { ok: true, message: '', reason: null };
      return { ok: false, message: '请输入内容后再提交', reason: 'empty' };
    }
    if (BAD_RE.test(s)) {
      return { ok: false, message: '内容包含不适宜词汇，请修改后重试', reason: 'sensitive' };
    }
    return { ok: true, message: '', reason: null };
  }

  window.NaiwaTextGuard = {
    validate: validatePlayerText,
    isReady: function () { return true; }
  };

  window.NaiwaWebPlatform = {
    version: '1.0.0',
    isWeb: true
  };
})();
