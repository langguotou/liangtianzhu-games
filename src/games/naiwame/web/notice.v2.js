(function () {
  // 橙色置顶公告条 v2：内容由后台控制（GET /mp/api/notice）。上一次的设置缓存在本机，打开页面先按缓存显示，再取最新的。
  var API = '/mp/api/notice', CK = 'naiwa_notice_cfg', HK = 'naiwa_notice_hide';
  var bar = null, cur = null;
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function hiddenNow(cfg) {
    var h = lsGet(HK);
    if (!h || h.id !== cfg.id) return false;
    if (cfg.hours > 0) return Date.now() - h.t < cfg.hours * 3600000;
    return true; // hours = 0：关了就一直不显示，直到后台改了公告内容
  }
  function build(cfg) {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#ff9a1f;color:#fff;font:700 14px/1.45 system-ui,-apple-system,sans-serif;padding:8px 40px 8px 12px;text-align:center;text-shadow:0 1px 2px rgba(0,0,0,.35);box-shadow:0 3px 8px rgba(0,0,0,.25)';
    var t = document.createElement('span'); t.className = 'nw-notice-text'; d.appendChild(t);
    if (cfg.closable !== false) {
      var x = document.createElement('span');
      x.textContent = '×';
      x.style.cssText = 'position:absolute;right:0;top:0;bottom:0;width:38px;display:flex;align-items:center;justify-content:center;font-size:22px;cursor:pointer';
      x.onclick = function () { lsSet(HK, { id: cur && cur.id, t: Date.now() }); if (bar) { bar.remove(); bar = null; } };
      d.appendChild(x);
    } else { d.style.paddingRight = '12px'; }
    return d;
  }
  function apply(cfg) {
    cur = cfg;
    if (!cfg || !cfg.enabled || !cfg.text || hiddenNow(cfg)) { if (bar) { bar.remove(); bar = null; } return; }
    if (bar && bar.__closable !== (cfg.closable !== false)) { bar.remove(); bar = null; }
    if (!bar) { bar = build(cfg); bar.__closable = cfg.closable !== false; }
    bar.firstChild.textContent = cfg.text;
    if (!bar.parentNode) { if (document.body) document.body.appendChild(bar); else document.addEventListener('DOMContentLoaded', function () { if (bar && !bar.parentNode) document.body.appendChild(bar); }); }
  }
  function fetchCfg() {
    var c = typeof AbortController === 'function' ? new AbortController() : null;
    var tm = setTimeout(function () { try { c && c.abort(); } catch (e) {} }, 4000);
    fetch(API + '?t=' + Date.now(), { cache: 'no-store', signal: c ? c.signal : undefined })
      .then(function (r) { clearTimeout(tm); return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.ok) { lsSet(CK, j); apply(j); } })
      .catch(function () { clearTimeout(tm); });
  }
  apply(lsGet(CK));
  fetchCfg();
  setInterval(fetchCfg, 300000);
})();