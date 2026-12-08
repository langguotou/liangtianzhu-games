/*!
 * ltz-sdk.js — 梁天注游戏库 · 第三方开源游戏接入层
 *
 * 提供：账号复用（站点 token / 游客）、成绩上报、排名提示、手机虚拟方向键。
 * 依赖：无。所有游戏从同一域加载，可直接复用站点登录态。
 */
(function (global) {
  'use strict';

  var API = '/api';
  var cache = {};

  /* ---------- 本地存储 ---------- */
  function get(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function set(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
  }

  /* ---------- 身份 ---------- */
  function token() {
    return get('token') || get('guestToken') || '';
  }

  function ensureToken() {
    var t = token();
    if (t) return Promise.resolve(t);
    if (cache.tokenPending) return cache.tokenPending;

    cache.tokenPending = fetch(API + '/auth/guest', { method: 'POST' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.token) { set('guestToken', j.token); return j.token; }
        return '';
      })
      .catch(function () { return ''; })
      .then(function (t2) { cache.tokenPending = null; return t2; });

    return cache.tokenPending;
  }

  /* ---------- 提示条 ---------- */
  var toastBox = null;
  var toastTimer = null;

  function ensureToastBox() {
    if (toastBox && toastBox.isConnected) return toastBox;
    toastBox = document.createElement('div');
    toastBox.id = 'ltz-toast';
    toastBox.setAttribute('role', 'status');
    toastBox.setAttribute('aria-live', 'polite');
    var s = toastBox.style;
    s.position = 'fixed';
    s.left = '50%';
    s.bottom = 'calc(18px + env(safe-area-inset-bottom))';
    s.transform = 'translate(-50%, 12px)';
    s.maxWidth = '82vw';
    s.padding = '9px 16px';
    s.borderRadius = '999px';
    s.background = 'rgba(12,16,22,.86)';
    s.color = '#fff';
    s.font = '600 13px/1.35 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
    s.textAlign = 'center';
    s.boxShadow = '0 10px 28px rgba(0,0,0,.36)';
    s.border = '1px solid rgba(255,255,255,.16)';
    s.backdropFilter = 'blur(8px)';
    s.webkitBackdropFilter = 'blur(8px)';
    s.zIndex = '2147483000';
    s.opacity = '0';
    s.transition = 'opacity .22s ease, transform .22s ease';
    s.pointerEvents = 'none';
    s.whiteSpace = 'nowrap';
    s.overflow = 'hidden';
    s.textOverflow = 'ellipsis';
    document.body.appendChild(toastBox);
    return toastBox;
  }

  function toast(msg, ms) {
    if (!msg) return;
    var box = ensureToastBox();
    box.textContent = msg;
    box.style.opacity = '1';
    box.style.transform = 'translate(-50%, 0)';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.style.opacity = '0';
      box.style.transform = 'translate(-50%, 12px)';
    }, ms || 2400);
  }

  /* ---------- 成绩 ---------- */
  function rank(key) {
    var t = token();
    if (!t) return Promise.resolve(0);
    return fetch(API + '/scores/rank/' + encodeURIComponent(key), {
      headers: { Authorization: 'Bearer ' + t }
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.rank ? j.rank : 0; })
      .catch(function () { return 0; });
  }

  function submit(key, score, opts) {
    opts = opts || {};
    score = Math.max(0, Math.round(Number(score) || 0));
    if (!key || !score) return Promise.resolve(false);

    // 同一页面会话内只提交更高的成绩，避免刷库
    var mark = 'best:' + key;
    if (cache[mark] && score <= cache[mark]) return Promise.resolve(false);
    cache[mark] = score;

    var unit = opts.unit || '分';

    return ensureToken().then(function (t) {
      if (!t) { toast('成绩没存上：登录状态丢了'); return false; }

      return fetch(API + '/scores', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + t
        },
        body: JSON.stringify({
          gameKey: key,
          score: score,
          level: opts.level || 1,
          durationMs: Math.max(0, Math.round(opts.durationMs || 0)),
          metadata: opts.metadata || {}
        })
      })
        .then(function (r) {
          return r.json().then(function (j) { return { ok: r.ok, body: j }; });
        })
        .then(function (x) {
          if (!x.ok) {
            toast((x.body && x.body.error) || '成绩没存上');
            return false;
          }
          toast('已存入账号：' + score + ' ' + unit);
          rank(key).then(function (n) {
            if (n) toast('已存入账号：' + score + ' ' + unit + ' · 第 ' + n + ' 名', 3200);
          });
          return true;
        })
        .catch(function () {
          toast('网络异常，成绩没存上');
          return false;
        });
    });
  }

  /* ---------- 手机虚拟键 ---------- */
  function fireKey(code, target) {
    var host = target === 'document' ? document : window;
    ['keydown', 'keyup'].forEach(function (type) {
      var e = document.createEvent('Event');
      e.initEvent(type, true, true);
      try {
        Object.defineProperty(e, 'keyCode', { get: function () { return code; } });
        Object.defineProperty(e, 'which', { get: function () { return code; } });
      } catch (err) {}
      host.dispatchEvent(e);
    });
  }

  var PAD = {
    up: 38, down: 40, left: 37, right: 39, ok: 32
  };

  function pad(opts) {
    opts = opts || {};
    var coarse = false;
    try { coarse = matchMedia('(pointer:coarse)').matches; } catch (e) {}
    if (!opts.force && !coarse) return null;

    var target = opts.target || 'window';
    var keys = opts.keys || PAD;
    var extra = opts.extra || [];

    var root = document.createElement('div');
    root.id = 'ltz-pad';
    var st = root.style;
    st.position = 'fixed';
    st.left = '0';
    st.right = '0';
    st.bottom = 'calc(10px + env(safe-area-inset-bottom))';
    st.zIndex = '2147482000';
    st.display = 'flex';
    st.alignItems = 'flex-end';
    st.justifyContent = 'space-between';
    st.padding = '0 14px';
    st.pointerEvents = 'none';
    st.userSelect = 'none';

    function mkButton(label, code, size) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-label', opts.labels ? opts.labels[label] || label : label);
      var s = b.style;
      s.all = 'unset';
      s.boxSizing = 'border-box';
      s.display = 'flex';
      s.alignItems = 'center';
      s.justifyContent = 'center';
      s.width = s.height = (size || 44) + 'px';
      s.borderRadius = '14px';
      s.background = 'rgba(255,255,255,.14)';
      s.border = '1px solid rgba(255,255,255,.2)';
      s.color = '#fff';
      s.font = '600 18px/1 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif';
      s.backdropFilter = 'blur(6px)';
      s.webkitBackdropFilter = 'blur(6px)';
      s.pointerEvents = 'auto';
      s.touchAction = 'none';
      s.transition = 'transform .08s ease, background .12s ease';

      function press(e) {
        if (e && e.cancelable) e.preventDefault();
        s.background = 'rgba(255,255,255,.36)';
        s.transform = 'scale(.92)';
        fireKey(code, target);
      }
      function release() {
        s.background = 'rgba(255,255,255,.14)';
        s.transform = 'scale(1)';
      }
      b.addEventListener('touchstart', press, { passive: false });
      b.addEventListener('touchend', release);
      b.addEventListener('touchcancel', release);
      b.addEventListener('mousedown', press);
      b.addEventListener('mouseup', release);
      b.addEventListener('mouseleave', release);
      return b;
    }

    if (opts.dirs !== false) {
      var dpad = document.createElement('div');
      dpad.style.display = 'grid';
      dpad.style.gridTemplateColumns = 'repeat(3, 46px)';
      dpad.style.gridTemplateRows = 'repeat(2, 46px)';
      dpad.style.gap = '6px';
      dpad.style.pointerEvents = 'none';

      var slots = [
        ['', 1, 1], ['↑', 2, 1], ['', 3, 1],
        ['←', 1, 2], ['↓', 2, 2], ['→', 3, 2]
      ];
      slots.forEach(function (slot) {
        var cell = document.createElement('div');
        cell.style.gridColumn = slot[1];
        cell.style.gridRow = slot[2];
        if (slot[0]) {
          var map = { '↑': keys.up, '↓': keys.down, '←': keys.left, '→': keys.right };
          cell.appendChild(mkButton(slot[0], map[slot[0]], 46));
        }
        dpad.appendChild(cell);
      });
      root.appendChild(dpad);
    } else {
      root.appendChild(document.createElement('div'));
    }

    var right = document.createElement('div');
    right.style.display = 'flex';
    right.style.gap = '10px';
    right.style.alignItems = 'flex-end';
    right.style.pointerEvents = 'none';
    extra.forEach(function (it) {
      right.appendChild(mkButton(it.label, it.code, it.size || 56));
    });
    if (extra.length) root.appendChild(right);
    else root.appendChild(document.createElement('div'));

    document.body.appendChild(root);
    return root;
  }

  /* ---------- 独立打开时的返回入口 ---------- */
  function home() {
    var standalone = false;
    try { standalone = window.top === window.self; } catch (e) { standalone = false; }
    if (!standalone) return;

    var a = document.createElement('a');
    a.href = '/';
    a.textContent = '← 游戏库';
    a.setAttribute('aria-label', '返回游戏库');
    var s = a.style;
    s.position = 'fixed';
    s.left = '10px';
    s.top = 'calc(10px + env(safe-area-inset-top))';
    s.zIndex = '2147482500';
    s.padding = '7px 13px';
    s.borderRadius = '999px';
    s.background = 'rgba(12,16,22,.68)';
    s.color = '#fff';
    s.font = '600 12px/1 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif';
    s.textDecoration = 'none';
    s.border = '1px solid rgba(255,255,255,.18)';
    s.backdropFilter = 'blur(8px)';
    s.webkitBackdropFilter = 'blur(8px)';
    document.body.appendChild(a);
  }

  global.LTZ = {
    token: token,
    ensureToken: ensureToken,
    submit: submit,
    rank: rank,
    toast: toast,
    pad: pad,
    home: home,
    fireKey: fireKey
  };
})(window);
