/* 奶蛙小窝 · NaiwaHost 1.0
 * 游戏运行包与可读扩展模块之间唯一的桥。运行包启动时调用 NaiwaHost.install({...})，
 * 这里只转发游戏自己的存档、HUD、提示、角色和结算函数，不复制任何经济规则。
 *
 * 事件：
 *   'ready'     安装完成
 *   'complete'  一局/一次照料结算完成 {kind, payload, result, won, defeated}
 *   'tab'       底部标签切换 {tab}
 *   'adventureStart' 冒险（点心守护）开局，{rules} 是这一局的规则引擎（0.10.143 给宠物同行用）
 */
(function () {
  'use strict';
  if (window.NaiwaHost) return;
  var host = null, waiters = [], listeners = {}, saveTimer = 0;

  function on(type, fn) { (listeners[type] = listeners[type] || []).push(fn); return function () { off(type, fn); }; }
  function off(type, fn) { var l = listeners[type]; if (l) { var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } }
  function emit(type, detail) {
    var list = (listeners[type] || []).slice();
    for (var i = 0; i < list.length; i++) {
      try { list[i](detail); } catch (e) { try { console.warn('[naiwa-host] ' + type, e); } catch (x) {} }
    }
  }
  function safe(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }

  // Apple WebKit（iOS / iPadOS Safari、主屏幕 PWA、WKWebView、macOS Safari）兼容：
  // Three.js r169 的 GLTFLoader 默认走 ImageBitmapLoader（createImageBitmap + premultiplyAlpha:'none' +
  // colorSpaceConversion:'none'），在 iPadOS/iOS WebKit 的 WebGL2 texSubImage2D(SRGB8_ALPHA8) 路径及并发解码下
  // 会被静默上传成全黑（#000000），导致暖阳小窝和宠物 GLB 贴图全部变黑。
  // 这里通过 GLTFLoader.register 插件在 beforeRoot 阶段把 parser.textureLoader 替换为限并发的
  // Image → 临时 Canvas(willReadFrequently) → ImageData（纯 CPU RGBA 像素）加载器，并立刻归零释放 Canvas：
  // 1) 彻底绕开 ImageBitmap 与 ANGLE/Metal IOSurface GPU-to-GPU blit bug；
  // 2) 在 GLTFParser revokeObjectURL 前已把像素固化到 Uint8ClampedArray，不会因延迟光栅化丢图；
  // 3) 0 字节常驻 2D Canvas 池，不会触发 iPadOS 2D Canvas 内存回收或隐藏网格贴图被清空；
  // 4) decode/load 均带超时兜底，后台切出也不会死锁队列；非 Apple WebKit 浏览器零开销。
  var safeTexStats = { active: false, count: 0, errors: 0 };
  var safeTexQueue = [];
  var safeTexActive = 0;
  var SAFE_TEX_MAX = 2;

  function isAppleWebKit() {
    try {
      if (window.__NAIWA_FORCE_SAFE_GLTF_TEX__) return true;
      var ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
      var plat = (typeof navigator !== 'undefined' && navigator.platform) || '';
      var tp = (typeof navigator !== 'undefined' && navigator.maxTouchPoints) || 0;
      if (/iPad|iPhone|iPod/i.test(ua)) return true;
      if ((/Macintosh/i.test(ua) || plat === 'MacIntel') && tp > 1) return true;
      if (/AppleWebKit/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua)) return true;
    } catch (e) {}
    return false;
  }

  function pumpSafeTex() {
    while (safeTexActive < SAFE_TEX_MAX && safeTexQueue.length) {
      var job = safeTexQueue.shift();
      safeTexActive++;
      runSafeTexJob(job);
    }
  }

  function runSafeTexJob(job) {
    var done = false;
    var loadTimer = 0;
    var decodeTimer = 0;
    var img = new Image();
    function clearTimers() {
      if (loadTimer) { clearTimeout(loadTimer); loadTimer = 0; }
      if (decodeTimer) { clearTimeout(decodeTimer); decodeTimer = 0; }
    }
    function finish(ok, arg) {
      if (done) return;
      done = true;
      clearTimers();
      img.onload = img.onerror = null;
      safeTexActive = Math.max(0, safeTexActive - 1);
      if (ok) {
        safeTexStats.count++;
        try { if (job.onLoad) job.onLoad(arg); } catch (e) {}
      } else {
        safeTexStats.errors++;
        try { if (job.onError) job.onError(arg); } catch (e) {}
        try { if (job.manager && job.manager.itemError) job.manager.itemError(job.url); } catch (e) {}
      }
      try { if (job.manager && job.manager.itemEnd) job.manager.itemEnd(job.url); } catch (e) {}
      pumpSafeTex();
    }
    if (!/^(?:data:|blob:)/i.test(job.url) && job.crossOrigin) {
      img.crossOrigin = job.crossOrigin;
    }
    loadTimer = setTimeout(function () {
      finish(false, new Error('gltf image timeout: ' + job.url));
    }, 20000);
    function rasterize() {
      if (done) return;
      if (decodeTimer) { clearTimeout(decodeTimer); decodeTimer = 0; }
      var w = img.naturalWidth || img.width || 0;
      var h = img.naturalHeight || img.height || 0;
      if (!(w > 0 && h > 0)) {
        finish(false, new Error('empty gltf image: ' + job.url));
        return;
      }
      try {
        var cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        var ctx = null;
        try { ctx = cv.getContext('2d', { willReadFrequently: true }); } catch (e) {}
        if (!ctx) ctx = cv.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          try {
            var pixels = ctx.getImageData(0, 0, w, h);
            cv.width = 0;
            cv.height = 0;
            finish(true, pixels);
            return;
          } catch (e2) {
            finish(true, cv);
            return;
          }
        }
      } catch (e) {}
      finish(true, img);
    }
    img.onload = function () {
      if (done) return;
      if (typeof img.decode === 'function') {
        try {
          decodeTimer = setTimeout(rasterize, 1500);
          img.decode().then(rasterize, rasterize);
          return;
        } catch (e) {}
      }
      rasterize();
    };
    img.onerror = function (err) {
      finish(false, err || new Error('gltf image load error'));
    };
    img.src = job.url;
  }

  function makeSafeTextureLoader(orig, manager) {
    var loader = {
      isImageBitmapLoader: true,
      manager: manager || (orig && orig.manager) || null,
      crossOrigin: (orig && orig.crossOrigin) || 'anonymous',
      requestHeader: (orig && orig.requestHeader) || {},
      path: (orig && orig.path) || '',
      setCrossOrigin: function (v) { loader.crossOrigin = v; return loader; },
      setRequestHeader: function (v) { loader.requestHeader = v; return loader; },
      setPath: function (v) { loader.path = v; return loader; },
      setOptions: function () { return loader; },
      load: function (url, onLoad, onProgress, onError) {
        var resolved = url || '';
        if (loader.path && !/^(?:blob:|data:|https?:|\/\/)/i.test(resolved)) {
          resolved = loader.path + resolved;
        }
        if (loader.manager && loader.manager.resolveURL) {
          resolved = loader.manager.resolveURL(resolved);
        }
        try { if (loader.manager && loader.manager.itemStart) loader.manager.itemStart(resolved); } catch (e) {}
        safeTexQueue.push({
          url: resolved,
          crossOrigin: loader.crossOrigin,
          manager: loader.manager,
          onLoad: onLoad,
          onError: onError
        });
        pumpSafeTex();
      }
    };
    return loader;
  }

  function patchGltfLoader(loader) {
    if (!loader || typeof loader.register !== 'function' || loader.__nwSafeTexPatched || !isAppleWebKit()) return loader;
    loader.__nwSafeTexPatched = true;
    safeTexStats.active = true;
    loader.register(function (parser) {
      return {
        name: 'NAIWA_WEBKIT_SAFE_TEXTURE',
        beforeRoot: function () {
          if (parser && parser.textureLoader) {
            parser.textureLoader = makeSafeTextureLoader(parser.textureLoader, parser.options && parser.options.manager);
          }
          return null;
        }
      };
    });
    return loader;
  }

  function wrapResults(state) {
    var complete = state.complete, adventure = state.completeAdventure, begin = state.beginAdventure;
    // 0.10.143：冒险开始时把规则引擎交给扩展模块（宠物同行）；运行包是通过 state.beginAdventure(...) 调用的，所以包在实例上就能接到
    if (typeof begin === 'function') {
      state.beginAdventure = function () {
        var r = begin.apply(this, arguments);
        if (r && r.rules) emit('adventureStart', { rules: r.rules, token: r.token });
        return r;
      };
    }
    if (typeof complete === 'function') {
      state.complete = function (id, payload) {
        var kind = this.session && this.session.kind;
        var result = complete.apply(this, arguments);
        if (result) emit('complete', { kind: kind || result.kind, id: id, payload: payload || {}, result: result, won: null, defeated: false });
        return result;
      };
    }
    if (typeof adventure === 'function') {
      state.completeAdventure = function (id, rules) {
        var result = adventure.apply(this, arguments);
        if (result) {
          var won = !!(rules && rules.won);
          emit('complete', { kind: 'adventure', id: id, payload: rules || {}, result: result, won: won, defeated: !won && !(rules && rules.retreated) });
        }
        return result;
      };
    }
  }

  var H = {
    version: '1.0.0',
    get ready() { return !!host; },
    when: function (fn) { if (host) { try { fn(H); } catch (e) { console.warn('[naiwa-host]', e); } } else waiters.push(fn); },
    on: on, off: off, emit: emit,
    install: function (options) {
      if (host || !options || !options.state) return;
      host = options;
      wrapResults(host.state);
      document.addEventListener('click', function (e) {
        var b = e.target && e.target.closest && e.target.closest('.bottom-nav [data-tab]');
        if (b) setTimeout(function () { emit('tab', { tab: b.dataset.tab }); }, 0);
      }, true);
      var list = waiters.splice(0);
      for (var i = 0; i < list.length; i++) { try { list[i](H); } catch (e) { console.warn('[naiwa-host]', e); } }
      emit('ready', H);
    },
    data: function () { return host ? host.state.data : null; },
    session: function () { return host ? host.state.session : null; },
    mode: function () { return host ? safe(host.mode, '') || '' : ''; },
    idle: function () { return host ? !!safe(host.idle, false) : false; },
    char: function () { return host ? safe(host.char, null) : null; },
    audio: function () {
      var a = host ? safe(host.audio, null) : null;
      return a && a.enabled && !a.paused && a.context && a.context.state === 'running' ? { ctx: a.context, out: a.master, raw: a } : null;
    },
    rawAudio: function () { return host ? safe(host.audio, null) : null; },
    soundOn: function () { var d = H.data(); return !!(d && d.sound !== false); },
    haptics: function () { var d = H.data(); return !!(d && d.haptics !== false); },
    reduced: function () { return host ? !!safe(host.reduced, false) : false; },
    // 游戏运行包自带的 GLB 加载器（0.10.138 起接出来，给以后用户提供的宠物模型用）；拿不到时返回 null
    gltf: function () { return host && host.gltf ? patchGltfLoader(safe(host.gltf, null)) : null; },
    // 旧小院的“建设”（0.10.163 接出来给小镇用）：{defs, make(group), start(data,id), slot(data), tick(data), cost(data,id,level), left(data,id), time(id,level)}，都是运行包自己的函数
    yard: function () { return host && host.yard ? host.yard : null; },
    // 0.10.180 小窝：游戏自己的状态对象（buyFurniture / placeFurniture / equipOutfit / buy / equip 等方法都在上面）和衣橱目录函数
    state: function () { return host ? host.state : null; },
    wardrobe: function () { return host && host.wardrobe ? host.wardrobe : null; },
    quality: function () { var d = H.data(); return (d && d.quality) || 'high'; },
    toast: function (t) { if (host) safe(function () { host.toast(t); }); },
    say: function (t) { if (host) safe(function () { host.say(t); }); },
    act: function (kind, anim, duration, text) { if (host) safe(function () { host.act(kind, anim, duration, text); }); },
    open: function (tab) { if (host && host.open && host.open[tab]) safe(host.open[tab]); },
    currentTab: function () { var b = document.querySelector('.bottom-nav [data-tab].selected'); return b ? b.dataset.tab : ''; },
    // 经济：走游戏自己的钱包上限函数；调用方负责随后 commit()
    grant: function (cookies, stars) {
      var d = H.data(); if (!d) return { cookies: 0, stars: 0 };
      return host.grant(d, Math.max(0, Math.floor(cookies || 0)), Math.max(0, Math.floor(stars || 0)));
    },
    // 状态值降低（带下限），返回实际降低量
    drain: function (stat, amount, floor) {
      var d = H.data(); if (!d || !(amount > 0)) return 0;
      return host.drain(d, stat, amount, new Date(), floor || 0);
    },
    raise: function (stat, amount) {
      var d = H.data(); if (!d || !(amount > 0)) return 0;
      return host.raise(d, stat, amount, new Date());
    },
    commit: function () {
      if (!host) return false;
      clearTimeout(saveTimer);
      var ok = !!safe(host.save, false);
      safe(host.hud);
      return ok;
    },
    commitSoon: function () { clearTimeout(saveTimer); saveTimer = setTimeout(H.commit, 30); },
    vibrate: function (ms) { try { if (H.haptics() && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} },
    // 北京时间（UTC+8）日期，与游戏原日结算一致
    day: function (t) { return new Date((t || Date.now()) + 8 * 3600000).toISOString().slice(0, 10); }
  };
  window.__NAIWA_GLTF_SAFE_TEX__ = safeTexStats;
  window.NaiwaHost = H;
})();
