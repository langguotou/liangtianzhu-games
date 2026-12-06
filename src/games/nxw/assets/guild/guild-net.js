/* 奶蛙小窝 0.10.193 · 公会营地联机接口层 NaiwaGuildNet（阿里云正式后台 /guild/v1/*）
 *
 * 接口全部返回 Promise：
 *   view(gid, members) / feed(gid, uid, pts) / hit(gid, uid, dmg) / sweep(gid, id) / fort(gid, id, won) / claimMvp(gid)
 * 以服务端返回的北京时间 day/week/serverTime 校准本地，防改手机时间重置限次。
 */
(function () {
  'use strict';
  if (window.NaiwaGuildNet) return;

  function getBase() {
    try {
      if (window.NaiwaAliyunCloud && typeof window.NaiwaAliyunCloud.apiBase === 'function') {
        return window.NaiwaAliyunCloud.apiBase();
      }
      if (typeof window.__NAIWA_API_BASE__ === 'string') return window.__NAIWA_API_BASE__.replace(/\/+$/, '');
    } catch (e) {}
    return 'https://forge-api.naiwakebiao.cn/naiwa-xiaowo';
  }
  var serverOffset = 0;
  var serverDay = '';
  var serverWeek = 0;

  function syncClock(j) {
    if (!j || typeof j !== 'object') return;
    if (typeof j.serverTime === 'number' && j.serverTime > 1700000000000) {
      serverOffset = j.serverTime - Date.now();
    }
    if (typeof j.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j.day)) serverDay = j.day;
    if (typeof j.week === 'number' && j.week > 0) serverWeek = j.week | 0;
  }

  function bjDay(t) {
    if (!t && serverDay) return serverDay;
    var d = new Date((t || (Date.now() + serverOffset)) + 8 * 3600000);
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }
  function bjWeek(t) {
    if (!t && serverWeek) return serverWeek;
    return Math.floor(((t || (Date.now() + serverOffset)) + 8 * 3600000) / 86400000 + 3) / 7 | 0;
  }
  function hash(s) {
    var h = 2166136261;
    s = String(s);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0);
  }
  function getToken() {
    try {
      return (window.NaiwaAliyunCloud && typeof window.NaiwaAliyunCloud.token === 'function')
        ? (window.NaiwaAliyunCloud.token() || '')
        : '';
    } catch (e) {
      return '';
    }
  }

  function post(method, payload) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : 0;
    var headers = { 'Content-Type': 'application/json' };
    var tk = getToken();
    if (tk) headers.Authorization = 'Bearer ' + tk;
    return fetch(getBase() + '/guild/v1/' + method, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload || {}),
      signal: ctl ? ctl.signal : undefined,
      credentials: 'omit'
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, error: r.ok ? 'server' : 'net' }; });
    }).then(function (j) {
      clearTimeout(timer);
      if (j && typeof j === 'object') syncClock(j);
      return (j && typeof j === 'object' && 'ok' in j) ? j : { ok: false, error: 'server' };
    }, function () {
      clearTimeout(timer);
      return { ok: false, error: 'net' };
    });
  }

  window.NaiwaGuildNet = {
    version: '1.2.0',
    mode: 'http',
    day: bjDay,
    week: bjWeek,
    hash: hash,
    view: function (gid, members) {
      return post('view', { gid: gid, members: members || [] }).then(function (res) {
        if (!res || !res.ok) return Promise.reject(new Error((res && res.error) || 'net'));
        return res;
      });
    },
    feed: function (gid, uid, pts) {
      return post('feed', { gid: gid, uid: uid, pts: pts });
    },
    hit: function (gid, uid, dmg, extraTry) {
      return post('hit', { gid: gid, uid: uid, dmg: dmg, extraTry: !!extraTry });
    },
    sweep: function (gid, id) {
      return post('sweep', { gid: gid, id: id });
    },
    fort: function (gid, id, won) {
      return post('fort', { gid: gid, id: id, won: !!won });
    },
    claimMvp: function (gid) {
      return post('claimMvp', { gid: gid });
    },
    debug: null
  };
})();
