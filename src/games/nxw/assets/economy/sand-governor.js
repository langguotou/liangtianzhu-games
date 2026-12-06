/* 奶蛙小窝 · NaiwaSand：星砂节奏管家 + GM 可控全服双倍星砂 / 双倍饼干
 *
 * 规则：
 *   1. 默认关闭原每日 10 分钟自动双倍，改为 100% 由 GM 后台控制（/api/v3/ops/boosts），支持独立控制双倍星砂与双倍饼干及时长。
 *   2. 免费星砂从运行包通用发放（NaiwaSand.gate）、跑酷结算及公会收据进入；日常玩法饼干从通用发放与跑酷结算走 NaiwaSand.gateCookies。
 *   3. 邮件补偿、商城礼包、月卡、通行证、七日嘉年华、巡游小行囊、看广告补给均用 exempt(fn) 包裹，既不被限流也不被双倍活动误翻倍。
 *   4. 双倍星砂开启期间自动按倍率放宽星砂上限，确保玩家实打实获得完整双倍，同时保留防刷封顶；关闭后主页小闪电自动隐藏。
 * 本机记录 localStorage naiwa-sand-v1，原存档格式不变。纯 ES2018 语法。
 */
(function () {
  'use strict';
  if (window.NaiwaSand) return;
  var KEY = 'naiwa-sand-v1';
  var DIRECT_API_BASE = 'https://forge-api.naiwakebiao.cn/naiwa-xiaowo';
  var R = {
    idleMs: 12000,          // 最近多久有操作才算活跃
    baseBuf: 6,             // 正常时段基础缓冲额度
    rate: 3.2,              // 正常时段额度：颗 / 活跃分钟
    winSec: 900,            // 滚动窗口（活跃秒）
    winMax: 60,             // 正常时段窗口上限（双倍期间按倍率放宽）
    walletLimit: 999999
  };
  function H() { return window.NaiwaHost; }
  function day() { var h = H(); return h && h.day ? h.day() : new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
  function int(v) { v = Math.floor(Number(v) || 0); return v > 0 ? v : 0; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------------------------------------------------------------- 本机记录
  var st = null;
  function blank() {
    return { v: 1, day: day(), act: 0, base: 0, got: 0, bonus: 0, cookieBonus: 0, pulseGot: 0, win: [], conv: { n: 0, cookies: 0, crystals: 0 }, tix: {}, seen: '' };
  }
  function load() {
    if (st && st.day === day()) return st;
    var o = null;
    if (!st) { try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} }
    else o = st;
    if (!o || typeof o !== 'object' || o.v !== 1) o = blank();
    if (o.day !== day()) { var tix = o.tix && typeof o.tix === 'object' ? o.tix : {}; o = blank(); o.tix = tix; }
    if (!Array.isArray(o.win)) o.win = [];
    if (!o.conv) o.conv = { n: 0, cookies: 0, crystals: 0 };
    if (!o.tix || typeof o.tix !== 'object') o.tix = {};
    if (typeof o.cookieBonus !== 'number') o.cookieBonus = 0;
    st = o; return st;
  }
  var dirty = false;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); dirty = false; } catch (e) {} }

  // ---------------------------------------------------------------- 服务端 LiveOps 双倍福利拉取（Web 同源代理 / 233 直连兼容）
  var clockOffset = 0;
  var remoteBoosts = {
    sand: { kind: 'sand', enabled: false, mult: 1, startsAt: 0, endsAt: 0, title: '全服双倍星砂福利', note: '' },
    cookies: { kind: 'cookies', enabled: false, mult: 1, startsAt: 0, endsAt: 0, title: '全服双倍饼干福利', note: '' }
  };
  var lastBoostFetchAt = 0;
  var boostFetchBusy = false;
  var boostLoaded = false;

  function serverNow() { return Date.now() + clockOffset; }

  function resolveApiBases() {
    var bases = [];
    function pushBase(b) {
      if (typeof b !== 'string') return;
      var clean = b.replace(/\/+$/, '');
      if (bases.indexOf(clean) < 0) bases.push(clean);
    }
    var explicit = (typeof window.__NAIWA_API_BASE__ === 'string' && window.__NAIWA_API_BASE__) ? window.__NAIWA_API_BASE__ : '';
    var cloud = window.NaiwaAliyunCloud;
    var cloudBase = '';
    if (cloud) {
      try { cloudBase = typeof cloud.apiBase === 'function' ? cloud.apiBase() : (typeof cloud.apiBase === 'string' ? cloud.apiBase : ''); } catch (e) {}
    }
    var isLocal = false;
    try { isLocal = /^(127\.0\.0\.1|localhost)$/.test(location.hostname || ''); } catch (e) {}
    if (explicit) pushBase(explicit);
    if (isLocal) {
      pushBase('');
      if (cloudBase) pushBase(cloudBase);
    } else if (window.__NAIWA_WEB_EDITION__) {
      pushBase('');
      if (cloudBase) pushBase(cloudBase);
      pushBase(DIRECT_API_BASE);
    } else {
      if (cloudBase) pushBase(cloudBase);
      pushBase(DIRECT_API_BASE);
    }
    return bases;
  }

  function fetchWithTimeout(url, opts, timeoutMs) {
    if (typeof fetch !== 'function') return Promise.reject(new Error('no fetch'));
    return new Promise(function (resolve, reject) {
      var done = false;
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        if (ctrl) { try { ctrl.abort(); } catch (e) {} }
        reject(new Error('timeout'));
      }, timeoutMs || 6000);
      var reqOpts = Object.assign({}, opts || {});
      if (ctrl) reqOpts.signal = ctrl.signal;
      fetch(url, reqOpts).then(function (res) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(res);
      }, function (err) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function opsRequest(path, opts) {
    var bases = resolveApiBases();
    var idx = 0;
    function next(lastErr) {
      if (idx >= bases.length) return Promise.reject(lastErr || new Error('network'));
      var base = bases[idx++];
      var url = base + path;
      return fetchWithTimeout(url, opts, 6000).then(function (res) {
        return res.json().catch(function () { return null; }).then(function (data) {
          if (res.status === 404 && idx < bases.length) return next(new Error('404'));
          return { status: res.status, ok: res.ok, data: data };
        });
      }, function (err) {
        return next(err);
      });
    }
    return next(null);
  }

  function emitBoostsChange() {
    try {
      if (typeof CustomEvent === 'function') window.dispatchEvent(new CustomEvent('naiwa:boosts', { detail: boostsState() }));
    } catch (e) {}
  }

  function refreshBoosts(force) {
    var now = Date.now();
    if (boostFetchBusy) return Promise.resolve(boostsState());
    if (!force && now - lastBoostFetchAt < 8000) return Promise.resolve(boostsState());
    boostFetchBusy = true;
    lastBoostFetchAt = now;
    return opsRequest('/api/v3/ops/boosts', { method: 'GET', cache: 'no-store' }).then(function (res) {
      boostFetchBusy = false;
      if (res && res.ok && res.data && res.data.ok && res.data.boosts) {
        if (typeof res.data.serverTime === 'number' && isFinite(res.data.serverTime)) {
          clockOffset = res.data.serverTime - Date.now();
        }
        var b = res.data.boosts;
        if (b.sand) remoteBoosts.sand = {
          kind: 'sand', enabled: !!b.sand.enabled, mult: Number(b.sand.configuredMult || b.sand.mult) || 2,
          startsAt: Number(b.sand.startsAt) || 0, endsAt: Number(b.sand.endsAt) || 0,
          title: String(b.sand.title || '全服双倍星砂福利'), note: String(b.sand.note || '')
        };
        if (b.cookies) remoteBoosts.cookies = {
          kind: 'cookies', enabled: !!b.cookies.enabled, mult: Number(b.cookies.configuredMult || b.cookies.mult) || 2,
          startsAt: Number(b.cookies.startsAt) || 0, endsAt: Number(b.cookies.endsAt) || 0,
          title: String(b.cookies.title || '全服双倍饼干福利'), note: String(b.cookies.note || '')
        };
        boostLoaded = true;
        badge();
        emitBoostsChange();
      }
      return boostsState();
    }, function () {
      boostFetchBusy = false;
      return boostsState();
    });
  }

  function activeBoost(kind) {
    var b = remoteBoosts[kind];
    var defTitle = kind === 'sand' ? '全服双倍星砂福利' : '全服双倍饼干福利';
    if (!b || !b.enabled || !(b.mult > 1)) {
      return { kind: kind, active: false, mult: 1, startsAt: 0, endsAt: 0, remainingMs: 0, title: (b && b.title) || defTitle, note: (b && b.note) || '' };
    }
    var now = serverNow();
    if (b.startsAt && now < b.startsAt) {
      return { kind: kind, active: false, mult: 1, startsAt: b.startsAt, endsAt: b.endsAt || 0, remainingMs: 0, title: b.title || defTitle, note: b.note || '' };
    }
    if (b.endsAt && now >= b.endsAt) {
      return { kind: kind, active: false, mult: 1, startsAt: b.startsAt || 0, endsAt: b.endsAt, remainingMs: 0, title: b.title || defTitle, note: b.note || '' };
    }
    return {
      kind: kind,
      active: true,
      mult: b.mult,
      startsAt: b.startsAt || 0,
      endsAt: b.endsAt || 0,
      remainingMs: b.endsAt ? Math.max(0, b.endsAt - now) : 0,
      title: b.title || defTitle,
      note: b.note || ''
    };
  }

  function boostsState() {
    var s = activeBoost('sand'), c = activeBoost('cookies');
    return { sand: s, cookies: c, any: !!(s.active || c.active), loaded: boostLoaded, serverTime: serverNow() };
  }

  function fmtLeft(ms) {
    if (!ms || ms <= 0) return '限时进行中';
    var totalMin = Math.ceil(ms / 60000);
    var d = Math.floor(totalMin / 1440);
    var h = Math.floor((totalMin % 1440) / 60);
    var m = totalMin % 60;
    if (d > 0) return '还剩 ' + d + ' 天 ' + h + ' 小时';
    if (h > 0) return '还剩 ' + h + ' 小时 ' + m + ' 分钟';
    return '还剩 ' + Math.max(1, m) + ' 分钟';
  }

  function fmtMult(m) {
    return m === 2 ? '双倍' : (m + ' 倍');
  }

  // ---------------------------------------------------------------- 活跃计时
  var lastInput = 0, lastPing = 0;
  function poke() { lastInput = Date.now(); }
  ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'].forEach(function (t) {
    window.addEventListener(t, function (ev) { if (t === 'pointermove' && !(ev.buttons || ev.pointerType === 'touch')) return; poke(); }, { capture: true, passive: true });
  });
  function active(now) {
    if (document.hidden) return false;
    return now - lastInput < R.idleMs || now - lastPing < 2500;
  }
  var tickAt = Date.now();
  setInterval(function () {
    var now = Date.now(), dt = Math.min(5, (now - tickAt) / 1000); tickAt = now;
    var s = load();
    if (active(now)) { s.act += dt; dirty = true; }
    if (dirty && Math.floor(s.act) % 5 === 0) save();
    badge();
  }, 1000);
  setInterval(function () { if (!document.hidden) refreshBoosts(false); }, 60000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refreshBoosts(false);
  });
  window.addEventListener('pagehide', function () { if (st) save(); });
  setTimeout(function () { refreshBoosts(true); }, 250);

  // ---------------------------------------------------------------- 额度与翻倍
  function allowance(s) {
    return R.baseBuf + s.act * R.rate / 60;
  }
  function winSum(s) {
    var from = s.act - R.winSec, n = 0;
    s.win = s.win.filter(function (w) { return w[0] >= from; });
    s.win.forEach(function (w) { n += w[1]; });
    return n;
  }
  function room(s, sb) {
    if (sb && sb.active) {
      var boostWinMax = Math.max(R.winMax, Math.round(R.winMax * sb.mult));
      return Math.max(0, boostWinMax - winSum(s));
    }
    var r = Math.floor(allowance(s) - s.got + 1e-6);
    r = Math.min(r, R.winMax - winSum(s));
    return Math.max(0, r);
  }

  var exemptDepth = 0;
  function exempt(fn) { exemptDepth++; try { return fn(); } finally { exemptDepth--; } }

  // gate(原存档, 想发的星砂, 来源) → 实际发的星砂
  function gate(d, stars, src) {
    stars = int(stars);
    if (!stars || exemptDepth > 0) return stars;
    var s = load();
    var sb = activeBoost('sand');
    var want = sb.active ? Math.max(stars + 1, Math.round(stars * sb.mult)) : stars;
    var give = Math.min(want, room(s, sb));
    var over = Math.max(0, stars - give);
    s.got += give; s.base += Math.min(stars, give); s.bonus = (s.bonus | 0) + Math.max(0, give - stars);
    if (sb.active) s.pulseGot += give;
    if (give) s.win.push([s.act, give]);
    if (over) s.conv.n += over;
    else if (sb.active && give > stars) note('福利' + fmtMult(sb.mult) + '：星砂 +' + give);
    last = { at: Date.now(), src: src || '', stars: stars, give: give, over: over, pulse: sb.active, mult: sb.mult };
    save();
    return give;
  }

  // gateCookies(原存档, 想发的饼干, 来源) → 实际发的饼干（仅非 exempt 的日常玩法在 GM 开启双倍饼干时翻倍）
  function gateCookies(d, cookies, src) {
    cookies = int(cookies);
    if (!cookies || exemptDepth > 0) return cookies;
    var cb = activeBoost('cookies');
    if (!cb.active) return cookies;
    var give = Math.max(cookies + 1, Math.round(cookies * cb.mult));
    var s = load();
    s.cookieBonus = (s.cookieBonus | 0) + (give - cookies);
    save();
    if (give > cookies) note('福利' + fmtMult(cb.mult) + '：饼干 +' + give);
    return give;
  }

  var last = null, noteAt = 0, noteText = '';
  function note(t) {
    var now = Date.now();
    if (now - noteAt < 2500 && t === noteText) return;
    noteAt = now; noteText = t;
    setTimeout(function () { var h = H(); if (h && h.toast) h.toast(t); }, 900);
  }

  // ticket(星砂, 去重键) —— 券砂分离：一次性奖励不发星砂，改发银星铃券
  function ticketsFor(stars) { return Math.max(1, Math.ceil(int(stars) / 12)); }
  function ticket(stars, key, extra) {
    var s = load(), n = ticketsFor(stars);
    if (key && s.tix[key]) return 0;
    var E = window.NaiwaEconomy, S = window.NaiwaNestStore;
    if (!S) return int(stars);
    var res = S.tx(function (ns) {
      ns.wish = ns.wish || {};
      ns.wish.tickets = int(ns.wish.tickets) + n;
      if (extra && E) { var e = E.ensure(ns); e.inv = e.inv || {}; e.inv[extra] = int(e.inv[extra]) + 1; }
      return { ok: true };
    });
    if (!res || res.ok === false) return int(stars);
    if (key) { s.tix[key] = 1; save(); }
    note('奖励换成了 ' + n + ' 张银星铃券' + (extra ? ' 和 1 个装备宝箱' : '') + '（森灵池可用）');
    return 0;
  }

  // ---------------------------------------------------------------- 主页：GM 开启双倍时在星砂/饼干钱包旁亮小闪电
  var BOLT = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.4 1.5 3.6 9h3.6L6.4 14.5 12.4 6.8H8.7z" fill="currentColor" stroke="currentColor" stroke-width=".6" stroke-linejoin="round"/></svg>';

  function ensureBolt(walletId, kind, boost) {
    var w = document.getElementById(walletId); if (!w) return;
    var b = w.querySelector('.ns-bolt');
    if (!b) {
      b = document.createElement('i');
      b.className = 'ns-bolt' + (kind === 'cookies' ? ' ns-bolt-ck' : '');
      b.setAttribute('role', 'button');
      b.tabIndex = 0;
      b.innerHTML = BOLT;
      var openIt = function (e) { e.stopPropagation(); e.preventDefault(); card(false, kind); };
      b.addEventListener('click', openIt, true);
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') openIt(e); });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) {
        b.addEventListener(t, function (e) { e.stopPropagation(); }, { capture: true, passive: true });
      });
      w.appendChild(b);
    }
    var on = !!(boost && boost.active);
    b.hidden = !on;
    b.classList.toggle('off', !on);
    b.setAttribute('aria-label', on ? ((boost.title || (kind === 'sand' ? '全服双倍星砂' : '全服双倍饼干')) + '生效中，点开看剩余时间') : '');
  }

  function badge() {
    var sb = activeBoost('sand'), cb = activeBoost('cookies');
    ensureBolt('sandWallet', 'sand', sb);
    ensureBolt('wallet', 'cookies', cb);
    if (C.el && !C.el.hidden) {
      if (!sb.active && !cb.active) hideCard();
      else fill(C.anchorKind);
    }
  }

  // 说明卡
  var C = { el: null, timer: 0, anchorKind: 'sand' };
  function cardEl() {
    if (C.el) return C.el;
    var el = document.createElement('div');
    el.className = 'ns-card'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '全服双倍福利');
    el.addEventListener('click', function (e) { e.stopPropagation(); hideCard(); });
    document.body.appendChild(el);
    document.addEventListener('pointerdown', function (e) {
      if (C.el && !C.el.hidden && !C.el.contains(e.target) && !(e.target.closest && e.target.closest('.ns-bolt'))) hideCard();
    }, true);
    C.el = el; return el;
  }

  function fill(kind) {
    var s = load(), sb = activeBoost('sand'), cb = activeBoost('cookies');
    var k = kind === 'cookies' ? 'cookies' : 'sand';
    var primary = k === 'cookies' ? (cb.active ? cb : sb) : (sb.active ? sb : cb);
    var other = primary.kind === 'sand' ? cb : sb;
    var on = !!(primary && primary.active);
    var html = '';
    if (!on) {
      html = '<i class="ns-card-ic off">' + BOLT + '</i><div class="ns-card-m"><b>当前没有开启全服双倍福利</b><p>福利活动由作者不定时全服开启，留意「福利 → 小窝邮箱」的通知哦。</p></div>';
    } else {
      var kindName = primary.kind === 'sand' ? '星砂' : '饼干';
      var bonusVal = primary.kind === 'sand' ? (s.bonus | 0) : (s.cookieBonus | 0);
      var sub = '探险、跑酷、小游戏、照料与小院菜园产出的' + kindName + '享 ' + fmtMult(primary.mult) + ' 加成。';
      if (other && other.active) {
        var oName = other.kind === 'sand' ? '星砂' : '饼干';
        sub += ' 同时全服' + oName + '也正享 ' + fmtMult(other.mult) + '（' + fmtLeft(other.remainingMs) + '）！';
      }
      html = '<i class="ns-card-ic' + (primary.kind === 'cookies' ? ' ck' : '') + '">' + BOLT + '</i><div class="ns-card-m">' +
        '<b>' + esc(primary.title) + ' · ×' + esc(primary.mult) + '</b>' +
        '<p>' + esc(sub) + '</p>' +
        '<small>' + esc(fmtLeft(primary.remainingMs)) + (bonusVal ? ' · 今天已多得 ' + bonusVal + ' ' + kindName : '') + '</small></div>';
    }
    if (C.el.innerHTML !== html) C.el.innerHTML = html;
  }

  function place(kind) {
    var w = document.getElementById(kind === 'cookies' ? 'wallet' : 'sandWallet') || document.getElementById('sandWallet');
    var el = C.el; if (!w || !el) return;
    var r = w.getBoundingClientRect();
    el.style.top = Math.round(r.bottom + 8) + 'px';
    var cr = el.getBoundingClientRect(), x = r.left + r.width / 2 - cr.left - 7;
    el.style.setProperty('--ns-arrow', Math.round(Math.max(14, Math.min(cr.width - 26, x))) + 'px');
  }

  function card(auto, kind) {
    C.anchorKind = kind === 'cookies' ? 'cookies' : 'sand';
    cardEl(); fill(C.anchorKind);
    C.el.hidden = false; place(C.anchorKind); C.el.classList.toggle('auto', !!auto);
    C.el.classList.remove('bye'); void C.el.offsetWidth; C.el.classList.add('in');
    clearTimeout(C.timer);
    C.timer = setTimeout(hideCard, auto ? 5200 : 8000);
  }
  function hideCard() {
    if (!C.el || C.el.hidden) return;
    clearTimeout(C.timer);
    C.el.classList.add('bye');
    setTimeout(function () { if (C.el.classList.contains('bye')) { C.el.hidden = true; C.el.classList.remove('in', 'bye'); } }, 260);
  }

  function info() {
    var s = load(), sb = activeBoost('sand'), cb = activeBoost('cookies');
    return {
      day: s.day,
      activeSec: Math.floor(s.act),
      pulse: sb.active,
      pulseLeftSec: Math.ceil(sb.remainingMs / 1000),
      sandBoost: sb,
      cookiesBoost: cb,
      got: s.got,
      bonus: s.bonus | 0,
      cookieBonus: s.cookieBonus | 0,
      pulseGot: s.pulseGot,
      room: room(s, sb),
      window: winSum(s),
      converted: s.conv,
      pulseText: sb.active
        ? (sb.title + '（×' + sb.mult + '，' + fmtLeft(sb.remainingMs) + '）')
        : '当前未开启全服双倍星砂福利',
      last: last
    };
  }

  window.NaiwaSand = {
    version: '0.3.0', rules: R, key: KEY,
    gate: gate, gateCookies: gateCookies, exempt: exempt, ticket: ticket, ticketsFor: ticketsFor,
    boosts: boostsState, refreshBoosts: refreshBoosts, opsRequest: opsRequest, fmtLeft: fmtLeft,
    ping: function () { lastPing = Date.now(); },
    info: info,
    card: function (kind) { card(false, kind); }, hideCard: hideCard,
    debug: null
  };
})();
