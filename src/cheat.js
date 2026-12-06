/* 通用作弊 / 调试面板：只有站主能开（要后台密码），地址带 ?cheat=1 才出现 */
(function () {
  'use strict';
  if (window.__LTZ_CHEAT_LOADED__) return;
  window.__LTZ_CHEAT_LOADED__ = true;

  var path = location.pathname;
  var params = new URLSearchParams(location.search);
  var SHOW_KEY = 'ltz.cheat.show';
  var TOK_KEY = 'ltz.cheat.token';

  if (params.get('cheat') === '1') {
    try { localStorage.setItem(SHOW_KEY, '1'); } catch (e) {}
  }
  var enabled = false;
  try { enabled = localStorage.getItem(SHOW_KEY) === '1'; } catch (e) {}
  if (!enabled) return;

  function $(id) { return document.getElementById(id); }
  function token() { try { return sessionStorage.getItem(TOK_KEY) || ''; } catch (e) { return ''; } }

  /* ---------------- 样式 ---------------- */
  var css = document.createElement('style');
  css.textContent = [
    '#ltz-cheat-fab{position:fixed;left:10px;bottom:10px;z-index:99998;width:38px;height:38px;border-radius:50%;',
    'display:flex;align-items:center;justify-content:center;font-size:18px;cursor:pointer;',
    'background:rgba(12,20,34,.72);border:1px solid rgba(255,255,255,.22);color:#fff;opacity:.45;',
    '-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);}',
    '#ltz-cheat-fab:active{opacity:1;transform:scale(.94);}',
    '#ltz-cheat{position:fixed;inset:0;z-index:99999;display:none;align-items:center;justify-content:center;',
    'background:rgba(4,8,16,.86);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);',
    'font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;}',
    '#ltz-cheat.on{display:flex;}',
    '#ltz-cheat .box{width:min(400px,92vw);max-height:84vh;overflow:auto;background:linear-gradient(180deg,#141d33,#0a1020);',
    'border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:18px;color:#e8f0ff;box-shadow:0 24px 60px rgba(0,0,0,.6);}',
    '#ltz-cheat h3{margin:0 0 4px;font-size:17px;letter-spacing:.1em;color:#ffd84a;}',
    '#ltz-cheat .who{font-size:11px;color:#7f93b8;margin-bottom:12px;}',
    '#ltz-cheat .item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;',
    'border-top:1px solid rgba(255,255,255,.08);font-size:13px;}',
    '#ltz-cheat .item small{display:block;font-size:10px;color:#7f93b8;margin-top:3px;font-weight:400;}',
    '#ltz-cheat .sw{flex:0 0 auto;width:46px;height:26px;border-radius:999px;background:rgba(255,255,255,.16);position:relative;cursor:pointer;}',
    '#ltz-cheat .sw::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:.16s;}',
    '#ltz-cheat .sw.on{background:#2fbf71;}',
    '#ltz-cheat .sw.on::after{left:23px;}',
    '#ltz-cheat .mini{flex:0 0 auto;padding:7px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);',
    'background:rgba(30,42,68,.9);color:#dbe6fb;font-size:12px;font-weight:700;cursor:pointer;}',
    '#ltz-cheat .mini:active{transform:translateY(1px);}',
    '#ltz-cheat .row{display:flex;gap:8px;margin-top:6px;}',
    '#ltz-cheat input{width:100%;margin:10px 0 0;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.18);',
    'background:rgba(8,12,22,.8);color:#fff;font-size:14px;outline:none;}',
    '#ltz-cheat .ok{width:100%;margin-top:10px;padding:12px;border-radius:12px;border:2px solid #2b1d08;cursor:pointer;',
    'font-weight:900;font-size:14px;color:#40280a;background:linear-gradient(180deg,#ffe98a,#ffd84a 55%,#ffbf1f);}',
    '#ltz-cheat .close{width:100%;margin-top:12px;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.16);',
    'background:rgba(30,42,68,.9);color:#dbe6fb;font-weight:700;font-size:13px;cursor:pointer;}',
    '#ltz-cheat .msg{font-size:11px;color:#ff9c8a;margin-top:8px;min-height:14px;}'
  ].join('');
  document.head.appendChild(css);

  var fab = document.createElement('div');
  fab.id = 'ltz-cheat-fab';
  fab.textContent = '🛠';
  fab.title = '作弊面板（站主）';

  var layer = document.createElement('div');
  layer.id = 'ltz-cheat';
  layer.innerHTML = '<div class="box"><h3>作弊面板</h3><div class="who" id="ltz-cheat-who"></div>' +
    '<div id="ltz-cheat-body"></div><button class="close" id="ltz-cheat-close">收起</button></div>';
  document.addEventListener('DOMContentLoaded', function () {
    document.body.appendChild(fab);
    document.body.appendChild(layer);
    bind();
  });
  if (document.readyState !== 'loading') {
    document.body.appendChild(fab);
    document.body.appendChild(layer);
    bind();
  }

  /* ---------------- 各类适配器 ---------------- */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var GAMES = [
    {
      test: function (p) { return p.indexOf('/fight/') >= 0; },
      title: '奶娃格斗',
      desc: '直接改战斗数值，对面打不动你',
      items: function () {
        var ok = !!window.__NAIWA__;
        return [
          {
            label: '无敌', desc: '自己不掉血',
            get: function () { return !!(window.__NAIWA_CHEAT && __NAIWA_CHEAT.invincible); },
            set: function (v) { window.__NAIWA_CHEAT = window.__NAIWA_CHEAT || {}; __NAIWA_CHEAT.invincible = v; }
          },
          {
            label: '奶力常满', desc: '必杀随便放',
            get: function () { return !!(window.__NAIWA_CHEAT && __NAIWA_CHEAT.meterFull); },
            set: function (v) { window.__NAIWA_CHEAT = window.__NAIWA_CHEAT || {}; __NAIWA_CHEAT.meterFull = v; }
          },
          {
            label: '一击必杀', desc: '碰一下对面就 KO',
            get: function () { return !!(window.__NAIWA_CHEAT && __NAIWA_CHEAT.oneHit); },
            set: function (v) { window.__NAIWA_CHEAT = window.__NAIWA_CHEAT || {}; __NAIWA_CHEAT.oneHit = v; }
          },
          {
            label: '对手变傻', desc: '把电脑 AI 关掉',
            get: function () { return window.__NAIWA__ && !__NAIWA__.F2.isCPU; },
            set: function (v) { if (window.__NAIWA__) __NAIWA__.F2.isCPU = !v; }
          }
        ];
      }
    },
    {
      test: function (p) { return p.indexOf('/games/white/') >= 0; },
      title: '别踩白块',
      desc: '时间不减、分数随便加',
      items: function () {
        var t = null;
        return [
          {
            label: '时间不减', desc: '倒计时永远停在 20 秒',
            get: function () { return !!window.__LTZ_FREE_TIME; },
            set: function (v) {
              window.__LTZ_FREE_TIME = v;
              if (t) { clearInterval(t); t = null; }
              if (v) {
                t = setInterval(function () {
                  try { if (typeof _gameTimeNum !== 'undefined' && !_gameOver) _gameTimeNum = 20; } catch (e) {}
                }, 200);
              }
            }
          },
          {
            label: '不会输', desc: '踩到白块也不会结束',
            get: function () { return !!window.__LTZ_NO_FAIL; },
            set: function (v) {
              if (!window.__LTZ_ORIG_GAMEOVER) window.__LTZ_ORIG_GAMEOVER = window.gameOver;
              window.__LTZ_NO_FAIL = v;
              window.gameOver = v ? function () {} : (window.__LTZ_ORIG_GAMEOVER || function () {});
            }
          },
          {
            label: '加分 +10', desc: '点一下加 10 分',
            act: function () {
              try { _gameScore = (_gameScore || 0) + 10; } catch (e) {}
              try { document.getElementById('GameTimeLayer') && 0; } catch (e) {}
              return '分数 +10';
            }
          },
          {
            label: '直接过关', desc: '立刻按当前分数结算并上传',
            act: function () {
              try { if (typeof showGameScoreLayer === 'function') showGameScoreLayer(); } catch (e) {}
              return '已结算';
            }
          }
        ];
      }
    },
    {
      test: function (p) { return p.indexOf('/farm/') >= 0; },
      title: '奶蛙农场',
      desc: '改的是云端存档，改完自动刷新页面',
      items: function () {
        function msg(t) {
          var el = document.getElementById('ltz-cheat-msg2');
          if (el) el.textContent = t;
        }
        function userToken() { try { return localStorage.getItem('token') || localStorage.getItem('guestToken') || ''; } catch (e) { return ''; } }
        function uidFromToken(t) {
          try {
            var body = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
            var json = decodeURIComponent(escape(atob(body)));
            return JSON.parse(json).id;
          } catch (e) { return null; }
        }
        function patch(mutate, label) {
          return function () {
            var ut = userToken();
            var adm = sessionStorage.getItem('ltz.cheat.token') || '';
            var uid = uidFromToken(ut);
            if (!ut || !uid) return '先回首页登录再来改';
            msg('处理中…');
            var pending = null;
            function done() {
              msg(label + ' 已写入云端，1.5 秒后刷新');
              setTimeout(function () { location.reload(); }, 1500);
            }
            fetch('/api/farm/save', { headers: { Authorization: 'Bearer ' + ut } })
              .then(function (r) { return r.json(); })
              .then(function (j) {
                var o = {};
                try { o = JSON.parse((j && j.data) || '{}'); } catch (e) { o = {}; }
                mutate(o);
                pending = o;
                return fetch('/api/admin/farm/' + uid, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adm },
                  body: JSON.stringify({ coins: o.coins, gems: o.gems, xp: o.xp, lvl: o.lvl })
                }).then(function (r) { return r.json().then(function (x) { return { ok: r.ok, j: x }; }); });
              })
              .then(function (x) {
                if (x.ok) { done(); return; }
                // 还没有云端存档时，直接建一份
                if (x.j && x.j.error && x.j.error.indexOf('存档') >= 0) {
                  return fetch('/api/farm/save', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + ut },
                    body: JSON.stringify({ data: JSON.stringify(pending), rev: 0 })
                  }).then(function (r) { return r.json(); }).then(function (r2) {
                    if (r2 && r2.ok) done(); else msg((r2 && r2.error) || '改动失败');
                  });
                }
                msg((x.j && x.j.error) || '改动失败');
              })
              .catch(function () { msg('网络异常，没改成'); });
            return '处理中…';
          };
        }
        return [
          { label: '金币 ×10', desc: '云端存档里的金币翻十倍', act: patch(function (o) { o.coins = Math.max(1000, Math.round((o.coins || 0) * 10)); }, '金币') },
          { label: '钻石 +5000', desc: '加一笔钻石', act: patch(function (o) { o.gems = Math.round(o.gems || 0) + 5000; }, '钻石') },
          { label: '经验 +5000', desc: '加一笔经验', act: patch(function (o) { o.xp = Math.round(o.xp || 0) + 5000; }, '经验') },
          { label: '全部拉满', desc: '金币 999 万 / 钻石 99 万 / 99 级', act: patch(function (o) { o.coins = 9999999; o.gems = 999999; o.xp = 999999; o.lvl = 99; }, '数值') }
        ];
      }
    }
  ];

  /* ---------------- 面板渲染 ---------------- */
  var current = null;

  function findGame() {
    for (var i = 0; i < GAMES.length; i++) if (GAMES[i].test(path)) return GAMES[i];
    return null;
  }

  function bind() {
    fab.onclick = function () { open(); };
    $('ltz-cheat-close').onclick = function () { layer.classList.remove('on'); };
    layer.addEventListener('click', function (e) { if (e.target === layer) layer.classList.remove('on'); });
  }

  function open() {
    current = findGame();
    layer.classList.add('on');
    if (!token()) { renderLogin(); return; }
    renderPanel();
  }

  function renderLogin() {
    layer.querySelector('.box').innerHTML =
      '<h3>作弊面板</h3><div class="who">要用后台密码解锁，只有你自己能开</div>' +
      '<input id="ltz-cheat-pwd" type="password" placeholder="后台密码" autocomplete="current-password">' +
      '<div class="msg" id="ltz-cheat-msg"></div>' +
      '<button class="ok" id="ltz-cheat-login">解 锁</button>' +
      '<button class="close" id="ltz-cheat-cancel">取消</button>';
    $('ltz-cheat-cancel').onclick = function () { layer.classList.remove('on'); };
    var pwd = $('ltz-cheat-pwd');
    pwd.focus();
    function go() {
      var v = pwd.value.trim();
      if (!v) return;
      $('ltz-cheat-msg').textContent = '验证中…';
      fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: v })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok || !x.j.token) { $('ltz-cheat-msg').textContent = (x.j && x.j.error) || '密码不对'; return; }
          try { sessionStorage.setItem(TOK_KEY, x.j.token); } catch (e) {}
          renderPanel();
        })
        .catch(function () { $('ltz-cheat-msg').textContent = '网络异常'; });
    }
    $('ltz-cheat-login').onclick = go;
    pwd.onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }

  function renderPanel() {
    var box = layer.querySelector('.box');
    if (!current) {
      box.innerHTML = '<h3>作弊面板</h3><div class="who">这个页面没有可用的作弊项</div>' +
        '<button class="close" id="ltz-cheat-close2">收起</button>';
      $('ltz-cheat-close2').onclick = function () { layer.classList.remove('on'); };
      return;
    }
    var items = current.items();
    var html = '<h3>作弊面板 · ' + current.title + '</h3><div class="who">' + current.desc + '</div>';
    items.forEach(function (it, i) {
      html += '<div class="item"><div>' + it.label + '<small>' + (it.desc || '') + '</small></div>';
      if (it.act) html += '<button class="mini" data-act="' + i + '">执行</button>';
      else html += '<div class="sw' + (it.get ? (it.get() ? ' on' : '') : '') + '" data-sw="' + i + '"></div>';
      html += '</div>';
    });
    html += '<div class="msg" id="ltz-cheat-msg2"></div><button class="close" id="ltz-cheat-close3">收起</button>';
    box.innerHTML = html;

    $('ltz-cheat-close3').onclick = function () { layer.classList.remove('on'); };

    Array.prototype.forEach.call(box.querySelectorAll('[data-sw]'), function (el) {
      el.onclick = function () {
        var it = items[+el.getAttribute('data-sw')];
        var on = !el.classList.contains('on');
        el.classList.toggle('on', on);
        if (it.set) it.set(on);
      };
    });
    Array.prototype.forEach.call(box.querySelectorAll('[data-act]'), function (el) {
      el.onclick = function () {
        var it = items[+el.getAttribute('data-act')];
        markUsed();
        var r = it.act ? it.act() : '';
        $('ltz-cheat-msg2').textContent = r || '已执行';
      };
    });
  }

  window.__LTZ_CHEAT__ = { open: open, markUsed: markUsed };
})();
