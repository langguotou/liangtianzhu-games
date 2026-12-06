/* 奶蛙小窝 · 网页版防丢档云存档 + 旧版 v2 自动无损桥接 + 233 跨端登录 + 联机桥（纯 ES2018 语法）
 *
 * 五重防丢档保障：
 * 1. 保留浏览器原有全部 localStorage 键，绝不清空、不改名、不静默覆盖非空本地存档；
 * 2. 自动检测旧网页版 naiwa-cloud-session-v1（含停服维护页自动创建的云账号），调用 /api/v3/cloud/bridge-v2 无感升级为 v3 跨端账号；
 * 3. 若本机与云端同时存在不同非空存档，弹出「存档冲突双选弹窗」由玩家亲自选择，写入前强制留存 naiwa-local-safety-backup-v1 并单次刷新避免 stale 卡死；
 * 4. 在「设置」提供：登录/切换云账号（兼容旧网页 v2 账号与 233 v3 账号）、手动同步、云端拉取、JSON 备份导出/导入（兼容维护页旧备份格式）；
 * 5. 自动绑定好友与公会联机适配器（NaiwaSocialNet.http），并兼容直连阿里云与同源 Pages 网关兜底。
 */
(function () {
  'use strict';
  if (window.NaiwaAliyunCloud) return;

  var DIRECT_API_BASE = (typeof window.__NAIWA_API_BASE__ === 'string' && window.__NAIWA_API_BASE__)
    ? window.__NAIWA_API_BASE__.replace(/\/+$/, '')
    : 'https://forge-api.naiwakebiao.cn/naiwa-xiaowo';
  var GAME_VERSION = '0.10.211-web';

  var SESSION_KEY = 'naiwa-aliyun-v3-session';
  var SYNCED_KEY = 'naiwa-aliyun-synced-v3';
  var DEVICE_KEY = 'naiwa-aliyun-device-v3';
  var SAFETY_BACKUP_KEY = 'naiwa-local-safety-backup-v1';
  var LEGACY_V2_SESSION_KEY = 'naiwa-cloud-session-v1';
  var MAINT_RECEIPT_KEY = 'naiwa-maintenance-cloud-v1';
  var RESTORE_FLAG = 'naiwa-web-v3-restored-once';
  var CONFLICT_FLAG = 'naiwa-web-v3-conflict-reloaded';

  var SAVE_KEYS = [
    'nailong-mobile-v2',
    'nailong-home-v1',
    'naiwa-pets-v1',
    'naiwa-shop-v1',
    'naiwa-expedition-v1',
    'naiwa-nest-v1',
    'naiwa-social-v1',
    'naiwa-room-theme-v2',
    'naiwa-mud-v1',
    'naiwa-custom-food-v1',
    'naiwa-runner-plus-v1',
    'naiwa-talk-v1',
    'naiwa-town-visited-v1',
    'naiwa-boot-run-best-v1',
    'naiwa-couture-try-v1',
    'naiwa-window-view',
    'naiwa-treehole-wait-best-v1',
    'naiwa-progress-backup-v1',
    'naiwa-memory-photos-v1',
    'naiwa-star-river-result-v1',
    'naiwa-sand-v1',
    'naiwa-retention-v1',
    'naiwa-farm-v1',
    'naiwa-revive-v1',
    'naiwa-runner-revive-v1',
    'naiwa-trial-v1'
  ];

  var DETECT_KEYS = [
    'nailong-mobile-v2',
    'nailong-home-v1',
    'naiwa-pets-v1',
    'naiwa-shop-v1',
    'naiwa-expedition-v1',
    'naiwa-nest-v1',
    'naiwa-custom-food-v1'
  ];

  function safeGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function safeSet(k, v) {
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }
  function safeRemove(k) {
    try { localStorage.removeItem(k); } catch (e) {}
  }
  function readJson(k) {
    var raw = safeGet(k);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    if (window.NaiwaHost && window.NaiwaHost.toast) {
      try { window.NaiwaHost.toast(msg); } catch (e) {}
    }
  }

  function isValidMainSaveObj(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
    if (m.version !== 2) return false;
    var nums = ['cookies', 'affection', 'food', 'clean', 'mood'];
    for (var i = 0; i < nums.length; i++) {
      var v = m[nums[i]];
      if (typeof v !== 'number' || !isFinite(v) || v < 0) return false;
    }
    if (!m.stats || typeof m.stats !== 'object' || Array.isArray(m.stats)) return false;
    if (!m.equipped || typeof m.equipped !== 'object' || Array.isArray(m.equipped)) return false;
    if (!m.daily || typeof m.daily !== 'object' || Array.isArray(m.daily)) return false;
    if (!Array.isArray(m.owned) || !Array.isArray(m.claimedAchievements)) return false;
    return true;
  }

  function hasMeaningfulMainSave(raw) {
    try {
      var m = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!m || typeof m !== 'object') return false;
      // 注意：新档初始自带 cookies=40、starSand=0、affection=0；有游玩痕迹即视为有意义存档
      if ((Number(m.affection) || 0) > 0) return true;
      if ((Number(m.starSand) || 0) > 0) return true;
      if ((Number(m.cookies) || 0) > 40) return true;
      if (Array.isArray(m.outfitOwned) && m.outfitOwned.length > 0) return true;
      if (Array.isArray(m.cosmeticOwned) && m.cosmeticOwned.length > 0) return true;
      if (Array.isArray(m.owned) && m.owned.length > 0) return true;
      if (Array.isArray(m.claimedAchievements) && m.claimedAchievements.length > 0) return true;
      if (m.stats && (Number(m.stats.totalGames) || 0) > 0) return true;
      if (m.stats && (Number(m.stats.feeds) || 0) > 0) return true;
      return false;
    } catch (e) {
      return false;
    }
  }

  function hasMeaningfulLocalSave() {
    for (var i = 0; i < DETECT_KEYS.length; i++) {
      var k = DETECT_KEYS[i];
      var v = safeGet(k);
      if (!v || v.length <= 2) continue;
      if (k === 'nailong-mobile-v2') {
        if (hasMeaningfulMainSave(v)) return true;
        continue;
      }
      if (k === 'naiwa-nest-v1') {
        try {
          var nst = JSON.parse(v);
          if (nst && nst.owned && Object.keys(nst.owned).length > 0) return true;
          if (nst && nst.wish && ((nst.wish.total || 0) > 0 || (nst.wish.tickets || 0) > 0 || (nst.wish.shards || 0) > 0)) return true;
          if (nst && nst.eco && ((nst.eco.dia || 0) > 0 || (nst.eco.gold || 0) > 0 || (nst.eco.crown || 0) > 0)) return true;
        } catch (e) {}
        continue;
      }
      if (k === 'naiwa-pets-v1') {
        try {
          var pt = JSON.parse(v);
          if (pt && ((Array.isArray(pt.owned) && pt.owned.length > 0) || (pt.pets && Object.keys(pt.pets).length > 0) || (pt.candy || 0) > 0)) return true;
        } catch (e) {}
        continue;
      }
      return true;
    }
    return false;
  }

  // 启动瞬间先拍下本地是否已有老玩家进度（在游戏创建默认空档之前）
  var HAD_LOCAL_ON_BOOT = hasMeaningfulLocalSave();

  var session = readJson(SESSION_KEY) || null;
  if (session && (session.password || session.recoveryCode)) {
    delete session.password;
    delete session.recoveryCode;
    safeSet(SESSION_KEY, JSON.stringify(session));
  }
  var maintReceipt = readJson(MAINT_RECEIPT_KEY) || null;
  var tempSecrets = {
    password: (maintReceipt && maintReceipt.password) ? String(maintReceipt.password) : '',
    recoveryCode: (maintReceipt && maintReceipt.recoveryCode) ? String(maintReceipt.recoveryCode) : ''
  };
  var legacyPendingUsername = '';
  var activeApiBase = DIRECT_API_BASE;
  var authPromise = null;
  var syncing = false;
  var lastUploadedHash = '';
  var syncTimer = 0;
  var socialWired = false;
  var lastStatusText = '';
  var conflictOpen = false;

  function hasSyncedReceipt() {
    var rec = readJson(SYNCED_KEY);
    return !!(rec && rec.syncedAt && rec.account_id);
  }

  function getDeviceId() {
    var id = safeGet(DEVICE_KEY);
    if (id && /^[A-Za-z0-9_-]{8,80}$/.test(id)) return id;
    var rnd = '';
    try {
      var arr = new Uint8Array(12);
      crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) rnd += ('0' + arr[i].toString(16)).slice(-2);
    } catch (e) {
      rnd = Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
    }
    id = 'dweb_' + rnd.slice(0, 28);
    safeSet(DEVICE_KEY, id);
    return id;
  }

  function collectLocalKeys() {
    var out = {};
    for (var i = 0; i < SAVE_KEYS.length; i++) {
      var k = SAVE_KEYS[i];
      var v = safeGet(k);
      if (v !== null && v !== '') out[k] = v;
    }
    return out;
  }

  function summarizeKeysObj(keys) {
    var res = { keyCount: 0, cookies: 0, starSand: 0, affection: 0, pets: 0 };
    if (!keys || typeof keys !== 'object') return res;
    res.keyCount = Object.keys(keys).length;
    try {
      if (keys['nailong-mobile-v2']) {
        var m = typeof keys['nailong-mobile-v2'] === 'string' ? JSON.parse(keys['nailong-mobile-v2']) : keys['nailong-mobile-v2'];
        res.cookies = Math.max(0, Math.floor(Number(m.cookies) || 0));
        res.starSand = Math.max(0, Math.floor(Number(m.starSand) || 0));
        res.affection = Math.max(0, Math.floor(Number(m.affection) || 0));
      }
    } catch (e) {}
    try {
      if (keys['naiwa-pets-v1']) {
        var p = typeof keys['naiwa-pets-v1'] === 'string' ? JSON.parse(keys['naiwa-pets-v1']) : keys['naiwa-pets-v1'];
        if (Array.isArray(p.owned)) res.pets = p.owned.length;
        else if (p.pets && typeof p.pets === 'object') res.pets = Object.keys(p.pets).length;
      }
    } catch (e) {}
    return res;
  }

  function isSameMainProgress(localKeys, cloudKeys) {
    try {
      var lm = localKeys['nailong-mobile-v2'];
      var cm = cloudKeys['nailong-mobile-v2'];
      if (!lm || !cm) return false;
      if (lm === cm) return true;
      var a = JSON.parse(lm), b = JSON.parse(cm);
      return Number(a.cookies || 0) === Number(b.cookies || 0) &&
        Number(a.starSand || 0) === Number(b.starSand || 0) &&
        Number(a.affection || 0) === Number(b.affection || 0) &&
        (Array.isArray(a.outfitOwned) ? a.outfitOwned.length : 0) === (Array.isArray(b.outfitOwned) ? b.outfitOwned.length : 0) &&
        (Array.isArray(a.owned) ? a.owned.length : 0) === (Array.isArray(b.owned) ? b.owned.length : 0);
    } catch (e) {
      return false;
    }
  }

  function quickHash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + ':' + str.length;
  }

  function canUseSameOriginFallback() {
    try {
      return location.protocol === 'https:' && /naiwaxiaowu\.pages\.dev$/i.test(location.hostname);
    } catch (e) {
      return false;
    }
  }

  function fetchJson(url, body, bearerToken) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : 0;
    var headers = { 'Content-Type': 'application/json' };
    if (bearerToken) headers.Authorization = 'Bearer ' + bearerToken;
    return fetch(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(body || {}),
      signal: ctl ? ctl.signal : undefined,
      credentials: 'omit'
    }).then(function (r) {
      clearTimeout(timer);
      return r.json().catch(function () { return { ok: false, error: '服务器返回异常，请稍后重试' }; });
    }, function (err) {
      clearTimeout(timer);
      return Promise.reject(err);
    });
  }

  function apiPost(path, body, bearerToken) {
    return fetchJson(activeApiBase + path, body, bearerToken).catch(function () {
      if (activeApiBase !== '' && canUseSameOriginFallback()) {
        return fetchJson(path, body, bearerToken).then(function (j) {
          activeApiBase = '';
          return j;
        }, function () {
          return { ok: false, error: '网络连接失败，请检查网络后重试' };
        });
      }
      return { ok: false, error: '网络连接失败，请检查网络后重试' };
    });
  }

  function saveSession(next) {
    var prev = session || {};
    if (next.password) tempSecrets.password = next.password;
    if (next.recoveryCode) tempSecrets.recoveryCode = next.recoveryCode;
    session = {
      account_id: next.account_id || prev.account_id || '',
      social_uid: next.social_uid || prev.social_uid || '',
      username: next.username || prev.username || '',
      token: next.token || prev.token || '',
      revision: next.revision != null ? next.revision : (prev.revision || 0),
      savedAt: next.savedAt != null ? next.savedAt : (prev.savedAt || 0),
      bridgedFromV2: next.bridgedFromV2 != null ? !!next.bridgedFromV2 : !!prev.bridgedFromV2
    };
    safeSet(SESSION_KEY, JSON.stringify(session));
    if (session.social_uid && window.NaiwaSocialStore && typeof window.NaiwaSocialStore.setServerUid === 'function') {
      try { window.NaiwaSocialStore.setServerUid(session.social_uid); } catch (e) {}
    }
    renderSettingsCard(true);
    return session;
  }

  function markSynced(rev, checksum) {
    safeSet(SYNCED_KEY, JSON.stringify({
      syncedAt: Date.now(),
      account_id: session ? session.account_id : '',
      revision: rev || 0,
      checksum: checksum || ''
    }));
  }

  function writeSafetyBackup(reason) {
    try {
      var cur = collectLocalKeys();
      if (Object.keys(cur).length > 0) {
        safeSet(SAFETY_BACKUP_KEY, JSON.stringify({
          version: 1,
          backedUpAt: Date.now(),
          reason: reason || 'cloud-restore',
          keys: cur
        }));
      }
    } catch (e) {}
  }

  function applyCloudKeysAndReload(keysObj, rev, checksum, guardFlag, reason) {
    if (!keysObj || typeof keysObj !== 'object') return false;
    // 写入前校验核心存档，防止脏数据破坏运行包
    if (keysObj['nailong-mobile-v2']) {
      try {
        var parsedMain = JSON.parse(keysObj['nailong-mobile-v2']);
        if (!isValidMainSaveObj(parsedMain)) return false;
      } catch (e) {
        return false;
      }
    }
    writeSafetyBackup(reason || 'cloud-restore');
    // 若即将覆盖主档，清掉旧自动备份键防止运行包 gS 产生 epoch 冲突
    if (keysObj['nailong-mobile-v2']) {
      safeRemove('naiwa-progress-backup-v1');
      safeRemove('naiwa-import-pending-v1');
    }
    var restoredCount = 0;
    var ks = Object.keys(keysObj);
    for (var i = 0; i < ks.length; i++) {
      var k = ks[i];
      if (SAVE_KEYS.indexOf(k) >= 0 && k !== 'naiwa-progress-backup-v1' && typeof keysObj[k] === 'string') {
        safeSet(k, keysObj[k]);
        restoredCount++;
      }
    }
    if (session && session.social_uid && window.NaiwaSocialStore && window.NaiwaSocialStore.setServerUid) {
      try { window.NaiwaSocialStore.setServerUid(session.social_uid); } catch (e) {}
    }
    saveSession({ revision: rev || 1, savedAt: Date.now() });
    markSynced(rev || 1, checksum || '');
    if (restoredCount > 0) {
      var already = false;
      try { already = !!(guardFlag && sessionStorage.getItem(guardFlag) === '1'); } catch (e) {}
      if (!already) {
        try { if (guardFlag) sessionStorage.setItem(guardFlag, '1'); } catch (e) {}
        location.reload();
        return true;
      }
    }
    return restoredCount > 0;
  }

  function downloadLocalBackupJson() {
    try {
      var keys = collectLocalKeys();
      var mainObj = null;
      if (keys['nailong-mobile-v2']) {
        try { mainObj = JSON.parse(keys['nailong-mobile-v2']); } catch (e) {}
      }
      var payload = {
        app: 'naiwa-home-v3',
        format: 2,
        gameVersion: GAME_VERSION,
        exportedAt: new Date().toISOString(),
        username: (session && session.username) || '',
        progress: mainObj,
        keys: keys
      };
      var text = JSON.stringify(payload, null, 2);
      var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '奶蛙小窝-存档备份-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
      toast('存档备份文件已下载');
      return true;
    } catch (e) {
      toast('导出失败，请重试');
      return false;
    }
  }

  function importBackupJsonText(text) {
    try {
      var obj = JSON.parse(String(text || ''));
      if (!obj || typeof obj !== 'object') return { ok: false, error: '文件格式无效' };
      var keysToApply = {};
      // 兼容新版 v3 多键备份
      if (obj.keys && typeof obj.keys === 'object' && !Array.isArray(obj.keys)) {
        var ks = Object.keys(obj.keys);
        for (var i = 0; i < ks.length; i++) {
          var k = ks[i];
          if (SAVE_KEYS.indexOf(k) >= 0 && typeof obj.keys[k] === 'string') {
            keysToApply[k] = obj.keys[k];
          }
        }
      }
      // 兼容停服维护页 / 旧版导出的 { app: 'naiwa-home', progress: {...}, photos: {...} }
      if (!keysToApply['nailong-mobile-v2']) {
        var prog = (obj.progress && typeof obj.progress === 'object') ? obj.progress : (obj.version === 2 ? obj : null);
        if (prog && isValidMainSaveObj(prog)) {
          keysToApply['nailong-mobile-v2'] = JSON.stringify(prog);
        }
        if (obj.photos && typeof obj.photos === 'object' && !Array.isArray(obj.photos) && Object.keys(obj.photos).length > 0) {
          keysToApply['naiwa-memory-photos-v1'] = JSON.stringify(obj.photos);
        }
      }
      if (!keysToApply['nailong-mobile-v2']) {
        return { ok: false, error: '未在文件中找到有效的奶蛙小窝主存档' };
      }
      var parsedMain = JSON.parse(keysToApply['nailong-mobile-v2']);
      if (!isValidMainSaveObj(parsedMain)) {
        return { ok: false, error: '存档文件字段不完整，已中止导入以保护当前进度' };
      }
      var ok = applyCloudKeysAndReload(keysToApply, (session && session.revision) || 0, '', '', 'json-import');
      return ok ? { ok: true } : { ok: false, error: '写入本地存储失败' };
    } catch (e) {
      return { ok: false, error: '无法解析 JSON 存档文件' };
    }
  }

  // ================================================================ 样式注入
  function injectStyles() {
    if (document.getElementById('nwWebCloudCss')) return;
    var st = document.createElement('style');
    st.id = 'nwWebCloudCss';
    st.textContent =
      '.nw-wc-mask{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9990;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(32,44,34,.72);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;color:#394939}' +
      '.nw-wc-card{width:100%;max-width:410px;max-height:92vh;overflow-y:auto;border-radius:24px;background:#fbf9f0;border:2px solid #dfd7bc;box-shadow:0 22px 58px rgba(24,36,24,.36);padding:22px 20px 18px;text-align:center}' +
      '.nw-wc-badge{display:inline-block;padding:4px 12px;border-radius:999px;background:#eaf2df;color:#48693e;font-size:11.5px;font-weight:800;margin-bottom:8px}' +
      '.nw-wc-card h3{margin:0 0 8px;font-size:19px;font-weight:900;color:#2e3f2d}' +
      '.nw-wc-desc{margin:0 0 14px;font-size:12.5px;line-height:1.65;color:#5e6c58;text-align:left}' +
      '.nw-wc-compare{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 14px;text-align:left}' +
      '.nw-wc-col{padding:11px;border-radius:15px;background:#ffffff;border:1.5px solid #e3ddc6;font-size:12px;line-height:1.65;color:#4e5d49}' +
      '.nw-wc-col.cloud{background:#f2f8ef;border-color:#bdd5b4}' +
      '.nw-wc-col b{display:block;font-size:12.5px;color:#2f422d;margin-bottom:4px}' +
      '.nw-wc-field{display:block;text-align:left;margin-bottom:10px}' +
      '.nw-wc-field span{display:block;font-size:12px;font-weight:700;color:#52614d;margin-bottom:4px}' +
      '.nw-wc-field input{width:100%;min-height:42px;padding:8px 12px;border-radius:12px;border:1.5px solid #d6cfb5;background:#ffffff;font:inherit;font-size:14px;color:#2e3d2d;box-sizing:border-box}' +
      '.nw-wc-err{margin:0 0 10px;padding:9px 11px;border-radius:11px;background:#fdecea;color:#a83226;font-size:12px;text-align:left}' +
      '.nw-wc-btn{display:block;width:100%;min-height:46px;border:0;border-radius:14px;background:linear-gradient(180deg,#7ca066,#5e834b);color:#fffdf5;font-size:14.5px;font-weight:800;cursor:pointer;margin-top:8px}' +
      '.nw-wc-btn.sec{background:#efeadd;color:#4b5b44}' +
      '.nw-wc-btn.ghost{background:transparent;border:1.5px dashed #cfc7ac;color:#5e6c58;min-height:40px;font-size:12.5px}' +
      '.nw-wc-btn:disabled{opacity:.6;cursor:default}' +
      '.nw-set-cloud{margin:14px 0 12px;padding:14px;border-radius:16px;background:#f5f2e4;border:1px solid #e3dec9;text-align:left}' +
      '.nw-set-cloud-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}' +
      '.nw-set-cloud-h b{font-size:14px;color:#394a36}' +
      '.nw-set-cloud-h span{font-size:11px;padding:2px 8px;border-radius:999px;background:#e4eed9;color:#4b6a3f;font-weight:700}' +
      '.nw-set-cloud-h span.warn{background:#fff0d4;color:#8e5b16}' +
      '.nw-set-cloud-kv{font-size:12px;line-height:1.8;color:#5c6a56;margin:0 0 10px}' +
      '.nw-set-cloud-kv code{background:#ebe6d3;padding:1px 6px;border-radius:6px;font-family:ui-monospace,Consolas,monospace;color:#31422e;-webkit-user-select:text;user-select:text}' +
      '.nw-set-cloud-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}' +
      '.nw-set-cloud-acts button{min-height:38px;padding:6px 8px;border-radius:11px;border:0;font-size:12px;font-weight:700;cursor:pointer}' +
      '.nw-set-cloud-acts .p{background:#739061;color:#fffdf4}' +
      '.nw-set-cloud-acts .g{background:#e9e6d6;color:#51604a}' +
      '.nw-set-promo{margin:10px 0 12px;padding:13px 14px;border-radius:16px;background:linear-gradient(135deg,#fff8e3,#eef5e4);border:1.5px solid #dfd3aa;display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left}' +
      '.nw-set-promo b{display:block;font-size:13px;color:#3b4e36;margin-bottom:2px}' +
      '.nw-set-promo small{display:block;font-size:11px;line-height:1.45;color:#687761}' +
      '.nw-set-promo button{flex:none;min-height:36px;padding:6px 12px;border-radius:999px;border:0;background:#5e854c;color:#fffdf4;font-size:12px;font-weight:800;cursor:pointer}';
    document.head.appendChild(st);
  }

  // ================================================================ 存档冲突双选弹窗（绝不盲覆盖）
  function showConflictModal(cloudData, sourceLabel) {
    if (conflictOpen) return;
    conflictOpen = true;
    injectStyles();
    var localKeys = collectLocalKeys();
    var lSum = summarizeKeysObj(localKeys);
    var cSum = summarizeKeysObj(cloudData.keys || {});

    var mask = document.createElement('div');
    mask.className = 'nw-wc-mask';
    mask.setAttribute('role', 'alertdialog');
    mask.setAttribute('aria-modal', 'true');
    mask.innerHTML =
      '<section class="nw-wc-card">' +
        '<span class="nw-wc-badge">存档安全保护</span>' +
        '<h3>发现本机与云端两份不同存档</h3>' +
        '<p class="nw-wc-desc">为保证你的进度绝对不丢失，请先核对下方两份存档，并选择要保留哪一份（切换前系统会自动留底）：</p>' +
        '<div class="nw-wc-compare">' +
          '<div class="nw-wc-col">' +
            '<b>本机当前存档</b>' +
            '饼干：' + lSum.cookies + '<br>' +
            '星砂：' + lSum.starSand + '<br>' +
            '亲密度：' + lSum.affection + '<br>' +
            '宠物：' + lSum.pets + ' 只' +
          '</div>' +
          '<div class="nw-wc-col cloud">' +
            '<b>云端存档' + (cloudData.revision ? ' (v' + cloudData.revision + ')' : '') + '</b>' +
            '饼干：' + cSum.cookies + '<br>' +
            '星砂：' + cSum.starSand + '<br>' +
            '亲密度：' + cSum.affection + '<br>' +
            '宠物：' + cSum.pets + ' 只' +
          '</div>' +
        '</div>' +
        '<p class="nw-wc-err" id="nwWcConfErr" hidden></p>' +
        '<button type="button" class="nw-wc-btn" id="nwWcUseCloud">使用云端存档（自动留底后刷新加载）</button>' +
        '<button type="button" class="nw-wc-btn sec" id="nwWcKeepLocal">保留本机存档并同步到云端</button>' +
        '<button type="button" class="nw-wc-btn ghost" id="nwWcDlLocal">先下载本机存档文件留底 (.json)</button>' +
      '</section>';

    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click'].forEach(function (evName) {
      mask.addEventListener(evName, function (e) { e.stopPropagation(); }, false);
    });
    document.body.appendChild(mask);

    var useCloudBtn = mask.querySelector('#nwWcUseCloud');
    var keepLocalBtn = mask.querySelector('#nwWcKeepLocal');
    var dlBtn = mask.querySelector('#nwWcDlLocal');
    var errEl = mask.querySelector('#nwWcConfErr');

    dlBtn.onclick = function () { downloadLocalBackupJson(); };
    useCloudBtn.onclick = function () {
      useCloudBtn.disabled = true;
      keepLocalBtn.disabled = true;
      conflictOpen = false;
      var applied = applyCloudKeysAndReload(cloudData.keys, cloudData.revision || 1, cloudData.checksum || '', '', sourceLabel || 'conflict-cloud');
      if (!applied) {
        errEl.textContent = '云端存档应用未完成，已保留本机存档。';
        errEl.hidden = false;
        useCloudBtn.disabled = false;
        keepLocalBtn.disabled = false;
      }
    };
    keepLocalBtn.onclick = function () {
      keepLocalBtn.disabled = true;
      useCloudBtn.disabled = true;
      keepLocalBtn.textContent = '正在上传本机存档…';
      errEl.hidden = true;
      uploadNow(true).then(function (r) {
        if (r && r.ok) {
          conflictOpen = false;
          mask.remove();
          toast('已保留本机存档并同步到云端！');
        } else {
          errEl.textContent = (r && r.error) || '上传失败，请检查网络后重试';
          errEl.hidden = false;
          keepLocalBtn.disabled = false;
          useCloudBtn.disabled = false;
          keepLocalBtn.textContent = '保留本机存档并同步到云端';
        }
      });
    };
  }

  // ================================================================ 统一云账号登录弹窗（兼容旧网页 v2 与 233 v3）
  function openLoginModal(prefillUser) {
    injectStyles();
    var oldMask = document.getElementById('nwWebLoginModal');
    if (oldMask) oldMask.remove();

    var mask = document.createElement('div');
    mask.id = 'nwWebLoginModal';
    mask.className = 'nw-wc-mask';
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.innerHTML =
      '<section class="nw-wc-card">' +
        '<span class="nw-wc-badge">云端存档 · 跨端互通</span>' +
        '<h3>登录已有云账号</h3>' +
        '<p class="nw-wc-desc">支持<strong>旧版网页云账号</strong>（含停服维护页自动创建的账号）与 <strong>233 乐园跨端账号</strong>（<code>nw_</code> 开头）。登录前不会清除你的本机进度。</p>' +
        '<label class="nw-wc-field"><span>云端账号</span><input type="text" id="nwLgUser" autocomplete="username" placeholder="请输入账号名" value="' + esc(prefillUser || legacyPendingUsername || '') + '"></label>' +
        '<label class="nw-wc-field"><span>密码</span><input type="password" id="nwLgPass" autocomplete="current-password" placeholder="请输入密码"></label>' +
        '<p class="nw-wc-err" id="nwLgErr" hidden></p>' +
        '<button type="button" class="nw-wc-btn" id="nwLgSubmit">登录并检查云存档</button>' +
        '<button type="button" class="nw-wc-btn sec" id="nwLgCancel">取消</button>' +
      '</section>';

    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (evName) {
      mask.addEventListener(evName, function (e) { e.stopPropagation(); }, { passive: true });
    });
    mask.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === mask || (e.target.closest && e.target.closest('#nwLgCancel'))) mask.remove();
    });
    document.body.appendChild(mask);

    var uIn = mask.querySelector('#nwLgUser');
    var pIn = mask.querySelector('#nwLgPass');
    var errEl = mask.querySelector('#nwLgErr');
    var subBtn = mask.querySelector('#nwLgSubmit');

    subBtn.onclick = function () {
      var u = String(uIn.value || '').trim();
      var p = String(pIn.value || '');
      if (!u || !p) {
        errEl.textContent = '请填写云端账号和密码';
        errEl.hidden = false;
        return;
      }
      subBtn.disabled = true;
      subBtn.textContent = '正在验证账号…';
      errEl.hidden = true;

      apiPost('/api/v3/cloud/login', { username: u, password: p, clientPlatform: 'web', deviceId: getDeviceId() }).then(function (r) {
        if (!r || !r.ok || !r.token) {
          errEl.textContent = (r && r.error) || '账号或密码不正确';
          errEl.hidden = false;
          subBtn.disabled = false;
          subBtn.textContent = '登录并检查云存档';
          return;
        }
        legacyPendingUsername = '';
        tempSecrets.password = '';
        tempSecrets.recoveryCode = '';
        saveSession({
          account_id: r.account_id,
          social_uid: r.social_uid,
          username: r.username,
          token: r.token,
          revision: r.revision || 0,
          savedAt: r.savedAt || 0,
          bridgedFromV2: !!r.bridgedFromV2
        });
        socialWired = false;
        ensureSocial();
        mask.remove();
        reconcileAfterAuth({ ok: true, hasSave: !!r.hasSave, raw: r }, 'manual-login');
      });
    };
  }

  // ================================================================ 认证与旧版 v2 自动桥接
  function ensureAuth() {
    if (session && session.token && session.account_id && session.social_uid) {
      return Promise.resolve({ ok: true, session: session, hasSave: !!(session.revision > 0) });
    }
    if (authPromise) return authPromise;

    var legacyV2 = readJson(LEGACY_V2_SESSION_KEY);
    var v2Token = (legacyV2 && typeof legacyV2.token === 'string' && /^v2\./.test(legacyV2.token)) ? legacyV2.token : '';

    var chain;
    if (v2Token) {
      // 优先使用旧网页版 v2 会话无感桥接至 v3，原账号、原密码、原云档无缝继承！
      chain = apiPost('/api/v3/cloud/bridge-v2', { v2Token: v2Token }).then(function (br) {
        if (br && br.ok && br.token) {
          return br;
        }
        // 若停服维护页留存了自动创建的账密，自动完成一次登录桥接
        if (maintReceipt && maintReceipt.username && maintReceipt.password) {
          return apiPost('/api/v3/cloud/login', {
            username: maintReceipt.username,
            password: maintReceipt.password
          });
        }
        if (br && (br.code === 'V2_TOKEN_EXPIRED' || br.code === 'ACCOUNT_RESTRICTED')) {
          legacyPendingUsername = (legacyV2 && legacyV2.username) ? String(legacyV2.username) : '';
          lastStatusText = br.code === 'ACCOUNT_RESTRICTED' ? br.error : '旧云账号会话已过期，请在设置中重新登录（本机进度完好）';
          renderSettingsCard(true);
          return { ok: false, legacyNeedsLogin: true, error: br.error };
        }
        return br;
      });
    } else if (maintReceipt && maintReceipt.username && maintReceipt.password) {
      chain = apiPost('/api/v3/cloud/login', {
        username: maintReceipt.username,
        password: maintReceipt.password
      });
    } else {
      chain = apiPost('/api/v3/cloud/auth-233', {
        platform: 'web',
        platformUid: '',
        deviceId: getDeviceId()
      });
    }

    authPromise = chain.then(function (r) {
      authPromise = null;
      if (!r || !r.ok || !r.token) {
        return { ok: false, legacyNeedsLogin: !!(r && r.legacyNeedsLogin), error: (r && r.error) || '云端连接失败' };
      }
      saveSession({
        account_id: r.account_id,
        social_uid: r.social_uid,
        username: r.username,
        password: r.password || '',
        recoveryCode: r.recoveryCode || '',
        token: r.token,
        revision: r.revision || 0,
        savedAt: r.savedAt || 0,
        bridgedFromV2: !!r.bridgedFromV2
      });
      return { ok: true, session: session, created: !!r.created, hasSave: !!r.hasSave, bridgedFromV2: !!r.bridgedFromV2, raw: r };
    }, function () {
      authPromise = null;
      return { ok: false, error: '网络连接失败，请稍后重试' };
    });

    return authPromise;
  }

  function reconcileAfterAuth(auth, mode) {
    if (!auth || !auth.ok || !session || !session.token) return;
    ensureSocial();

    var localNowHasMeaningful = HAD_LOCAL_ON_BOOT || hasMeaningfulLocalSave();

    if (auth.hasSave) {
      // 如果只是同一个已经同步过的账号常规启动，先直接跳过重载，交给后台正常增量同步（带 expectedRevision 冲突检查）
      if (mode === 'boot' && hasSyncedReceipt()) {
        var rec = readJson(SYNCED_KEY);
        if (rec && rec.account_id === session.account_id) {
          scheduleSync(6000);
          return;
        }
      }
      apiPost('/api/v3/cloud/load', {}, session.token).then(function (ld) {
        if (!ld || !ld.ok || !ld.hasSave || !ld.keys) return;
        var localKeys = collectLocalKeys();
        if (!localNowHasMeaningful) {
          applyCloudKeysAndReload(ld.keys, ld.revision || 1, ld.checksum || '', mode === 'manual-login' ? '' : RESTORE_FLAG, mode);
          return;
        }
        if (isSameMainProgress(localKeys, ld.keys)) {
          // 本机主档与云端一致：补齐本机缺少的新键（如旧档刚升级），不破坏现有进度，并同步新版多键
          saveSession({ revision: ld.revision || 1, savedAt: ld.savedAt || Date.now() });
          markSynced(ld.revision || 1, ld.checksum || '');
          lastStatusText = '已同步（第 ' + (ld.revision || 1) + ' 版）';
          renderSettingsCard(true);
          scheduleSync(4000);
          return;
        }
        // 本机与云端都有不同非空进度 → 必须由玩家双选，绝对不能盲覆盖！
        showConflictModal(ld, mode);
      });
      return;
    }

    // 云端还没有存档：如果本机有真实进度，立即安全备份上云；如果本机还是全新空白档，等玩家开始玩再定时同步
    if (localNowHasMeaningful) {
      uploadNow(true).then(function (up) {
        if (up && up.ok && mode === 'manual-login') {
          toast('登录成功，已将本机进度备份到云端！');
        }
      });
    } else {
      markSynced(session.revision || 0, '');
      if (mode === 'manual-login') toast('已登录云账号：' + session.username);
      scheduleSync(8000);
    }
  }

  function uploadNow(force) {
    if (syncing) return Promise.resolve({ ok: false, busy: true, error: '正在同步中…' });
    syncing = true;
    return ensureAuth().then(function (auth) {
      if (!auth || !auth.ok) {
        syncing = false;
        return { ok: false, error: (auth && auth.error) || '云端连接失败' };
      }
      if (session.social_uid && window.NaiwaSocialStore && window.NaiwaSocialStore.setServerUid) {
        try { window.NaiwaSocialStore.setServerUid(session.social_uid); } catch (e) {}
      }
      var keys = collectLocalKeys();
      var keyNames = Object.keys(keys);
      if (!keyNames.length) {
        syncing = false;
        return { ok: false, error: '没有检测到可上传的本地存档' };
      }
      // 空白档防误覆盖保护：如果本机无有效进度且云端已有存档，禁止强制覆盖
      if (force && !hasMeaningfulLocalSave() && (session.revision || 0) > 0) {
        syncing = false;
        return { ok: false, error: '当前本机为初始空档，已阻止覆盖云端已有进度' };
      }
      var h = quickHash(JSON.stringify(keys));
      if (!force && h === lastUploadedHash) {
        syncing = false;
        return { ok: true, unchanged: true, session: session, keyCount: keyNames.length };
      }
      var payload = {
        gameVersion: GAME_VERSION,
        clientPlatform: 'web',
        deviceId: getDeviceId(),
        keys: keys
      };
      if (force) {
        payload.forceOverwrite = true;
      } else if (session && typeof session.revision === 'number') {
        payload.expectedRevision = session.revision;
      }
      return apiPost('/api/v3/cloud/upload', payload, session.token).then(function (r) {
        if (r && r.code === 'UNAUTHORIZED') {
          session.token = '';
          safeSet(SESSION_KEY, JSON.stringify(session));
          syncing = false;
          return { ok: false, error: '云端登录已过期，请在设置中重新登录' };
        }
        if (r && r.code === 'CONFLICT' && r.keys) {
          syncing = false;
          lastStatusText = '云端有更新版本，请确认存档';
          renderSettingsCard(true);
          if (!hasMeaningfulLocalSave()) {
            applyCloudKeysAndReload(r.keys, r.revision, r.checksum, CONFLICT_FLAG, 'conflict-auto');
          } else {
            showConflictModal(r, 'upload-conflict');
          }
          return { ok: false, conflict: true, revision: r.revision };
        }
        syncing = false;
        if (!r || !r.ok) {
          return { ok: false, error: (r && r.error) || '存档上传失败，请稍后重试' };
        }
        lastUploadedHash = h;
        saveSession({ revision: r.revision, savedAt: r.savedAt });
        markSynced(r.revision, r.checksum);
        lastStatusText = '已同步（第 ' + r.revision + ' 版）';
        renderSettingsCard(true);
        return { ok: true, result: r, session: session, keyCount: r.keyCount || keyNames.length };
      });
    }, function () {
      syncing = false;
      return { ok: false, error: '网络连接失败，请稍后重试' };
    });
  }

  function ensureSocial() {
    if (!session || !session.token) return false;
    if (!window.NaiwaSocial || !window.NaiwaSocialNet || typeof window.NaiwaSocialNet.http !== 'function') return false;
    if (session.social_uid && window.NaiwaSocialStore && window.NaiwaSocialStore.setServerUid) {
      try { window.NaiwaSocialStore.setServerUid(session.social_uid); } catch (e) {}
    }
    if (socialWired && window.NaiwaSocial.adapter && window.NaiwaSocial.adapter.mode === 'http') return true;
    var adapter = window.NaiwaSocialNet.http({
      base: activeApiBase,
      token: function () { return session ? session.token : ''; }
    });
    window.NaiwaSocial.useAdapter(adapter);
    socialWired = true;
    return true;
  }

  function scheduleSync(delayMs) {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(function () {
      syncTimer = 0;
      if (!conflictOpen && session && session.token) uploadNow(false);
    }, delayMs || 8000);
  }

  function copyAccountText(sess, onDone) {
    var pwd = tempSecrets.password || '';
    var rec = tempSecrets.recoveryCode || '';
    var lines = [
      '【奶蛙小窝 · 云端存档账号】',
      '6 位好友 ID：' + (sess.social_uid || '-'),
      '云端账号：' + (sess.username || '-')
    ];
    if (pwd) lines.push('密码：' + pwd);
    if (rec) lines.push('恢复码：' + rec);
    lines.push('（可用于网页版与 233 乐园跨端登录同步存档）');
    var text = lines.join('\n');
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', 'readonly');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand && document.execCommand('copy');
        document.body.removeChild(ta);
        if (onDone) onDone(!!ok);
      } catch (e) {
        if (onDone) onDone(false);
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () { if (onDone) onDone(true); }, fallback);
    } else {
      fallback();
    }
  }

  // ================================================================ 设置页云存档工具箱 + 233 入口
  function fmtTime(ts) {
    if (!ts) return '尚未同步';
    var d = new Date(ts + 8 * 3600000);
    return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日 ' +
      ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2);
  }

  function renderSettingsCard(force) {
    var mount = document.getElementById('nwAliyunSettingsMount');
    if (!mount) return;
    injectStyles();
    var s = session || {};
    var connected = !!(s.token && s.account_id);
    var statusLabel = connected ? '云端已连接' : (legacyPendingUsername ? '旧账号待登录' : '连接中…');
    var sig = [statusLabel, s.social_uid || '', s.username || '', s.savedAt || 0, lastStatusText || '', tempSecrets.password ? '1' : '0'].join('|');
    if (!force && mount.dataset.nwCloudSig === sig) return;
    mount.dataset.nwCloudSig = sig;

    mount.innerHTML =
      '<div class="nw-set-cloud">' +
        '<div class="nw-set-cloud-h"><b>云端存档与跨端账号（网页版）</b><span class="' + (connected ? '' : 'warn') + '">' + esc(statusLabel) + '</span></div>' +
        '<div class="nw-set-cloud-kv">' +
          '6 位好友 ID：<code>' + esc(s.social_uid || '未登录') + '</code><br>' +
          '云端账号：<code>' + esc(s.username || legacyPendingUsername || '获取中') + '</code>' +
          (tempSecrets.password ? '<br>密码：<code>' + esc(tempSecrets.password) + '</code>' : '') +
          (tempSecrets.recoveryCode ? '<br>恢复码：<code>' + esc(tempSecrets.recoveryCode) + '</code>' : '') +
          '<br>同步状态：' + esc(lastStatusText || fmtTime(s.savedAt)) +
        '</div>' +
        '<div class="nw-set-cloud-acts">' +
          '<button type="button" class="p" id="nwSetSyncBtn">立即同步云存档</button>' +
          '<button type="button" class="g" id="nwSetLoginBtn">登录 / 切换账号</button>' +
          '<button type="button" class="g" id="nwSetPullBtn"' + (connected ? '' : ' disabled') + '>从云端拉取</button>' +
          '<button type="button" class="g" id="nwSetCopyBtn"' + (connected ? '' : ' disabled') + '>复制账号信息</button>' +
          '<button type="button" class="g" id="nwSetExportBtn">导出备份 (.json)</button>' +
          '<button type="button" class="g" id="nwSetImportBtn">导入备份 (.json)</button>' +
        '</div>' +
        '<input type="file" id="nwSetImportFile" accept=".json,application/json" hidden>' +
      '</div>' +
      '<div class="nw-set-promo">' +
        '<div><b>233 乐园完整版 · 存档互通</b><small>看广告福利、星月典藏奖池与创建公会均在 233 乐园开放，搜索「233奶蛙小窝」</small></div>' +
        '<button type="button" id="nwSet233Btn">前往 233</button>' +
      '</div>';

    var syncBtn = mount.querySelector('#nwSetSyncBtn');
    var loginBtn = mount.querySelector('#nwSetLoginBtn');
    var pullBtn = mount.querySelector('#nwSetPullBtn');
    var copyBtn = mount.querySelector('#nwSetCopyBtn');
    var expBtn = mount.querySelector('#nwSetExportBtn');
    var impBtn = mount.querySelector('#nwSetImportBtn');
    var impFile = mount.querySelector('#nwSetImportFile');
    var p233Btn = mount.querySelector('#nwSet233Btn');

    if (syncBtn) {
      syncBtn.onclick = function () {
        if (!connected && legacyPendingUsername) { openLoginModal(legacyPendingUsername); return; }
        syncBtn.disabled = true;
        syncBtn.textContent = '同步中…';
        uploadNow(false).then(function (r) {
          syncBtn.disabled = false;
          syncBtn.textContent = (r && r.ok) ? '已同步 ✓' : '立即同步云存档';
          if (r && r.ok) toast('云存档同步成功！');
          else if (r && !r.conflict) toast((r && r.error) || '同步未完成');
          setTimeout(function () { if (syncBtn.isConnected) syncBtn.textContent = '立即同步云存档'; }, 2000);
        });
      };
    }
    if (loginBtn) {
      loginBtn.onclick = function () { openLoginModal(legacyPendingUsername || ''); };
    }
    if (pullBtn) {
      pullBtn.onclick = function () {
        if (!session || !session.token) return;
        pullBtn.disabled = true;
        pullBtn.textContent = '读取中…';
        apiPost('/api/v3/cloud/load', {}, session.token).then(function (ld) {
          pullBtn.disabled = false;
          pullBtn.textContent = '从云端拉取';
          if (!ld || !ld.ok) { toast((ld && ld.error) || '读取云存档失败'); return; }
          if (!ld.hasSave || !ld.keys) { toast('当前云端还没有存档'); return; }
          showConflictModal(ld, 'manual-pull');
        });
      };
    }
    if (copyBtn) {
      copyBtn.onclick = function () {
        copyAccountText(s, function (ok) { toast(ok ? '云端账号信息已复制' : '请长按上方文字复制'); });
      };
    }
    if (expBtn) {
      expBtn.onclick = function () { downloadLocalBackupJson(); };
    }
    if (impBtn && impFile) {
      impBtn.onclick = function () { impFile.value = ''; impFile.click(); };
      impFile.onchange = function () {
        var f = impFile.files && impFile.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          var res = importBackupJsonText(String(reader.result || ''));
          if (!res.ok) toast(res.error || '导入失败');
        };
        reader.onerror = function () { toast('读取文件失败'); };
        reader.readAsText(f, 'utf-8');
      };
    }
    if (p233Btn) {
      p233Btn.onclick = function () {
        if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open('general', { trackScene: 'settings' });
      };
    }
  }

  function watchSettingsSheet() {
    var sheet = document.getElementById('sheetContent');
    if (!sheet) return;
    var mo = new MutationObserver(function () {
      var mount = document.getElementById('nwAliyunSettingsMount');
      if (mount && !mount.dataset.nwCloudSig) renderSettingsCard(false);
    });
    mo.observe(sheet, { childList: true });
    if (document.getElementById('nwAliyunSettingsMount')) renderSettingsCard(false);
  }

  function boot() {
    // 定时静默增量同步（无变化不发请求；有冲突弹双选不盲覆盖）
    setInterval(function () {
      if (document.hidden || conflictOpen || !session || !session.token) return;
      uploadNow(false);
    }, 60000);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && !conflictOpen && session && session.token) {
        uploadNow(false);
      }
    });

    var waitHost = setInterval(function () {
      if (window.NaiwaHost && typeof window.NaiwaHost.when === 'function') {
        clearInterval(waitHost);
        window.NaiwaHost.when(function () {
          watchSettingsSheet();
          if (session && session.token) ensureSocial();
        });
      }
    }, 200);

    ensureAuth().then(function (auth) {
      if (auth && auth.ok) {
        reconcileAfterAuth(auth, 'boot');
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  window.NaiwaAliyunCloud = {
    version: '1.2.0-web',
    apiBase: function () { return activeApiBase; },
    token: function () { return session ? session.token : ''; },
    session: function () { return session ? Object.assign({}, session) : null; },
    ensureAuth: ensureAuth,
    uploadNow: uploadNow,
    scheduleSync: scheduleSync,
    ensureSocial: ensureSocial,
    openLogin: openLoginModal,
    exportBackup: downloadLocalBackupJson,
    importBackupText: importBackupJsonText,
    renderSettingsCard: renderSettingsCard
  };
})();
