/* 天注荣耀：悬浮球作弊 + 战绩上报（挂到 __moba 引擎上） */
(function () {
  'use strict';
  if (window.__LTZ_XY_LOADED__) return;
  window.__LTZ_XY_LOADED__ = true;

  var GAME_KEY = 'xingyun';
  var CFG_KEY = 'ltz.xingyun.cheat';
  var TOK_KEY = 'ltz.cheat.token';
  var cfg = { god: false, weaken: false, auto: false };
  try {
    var o = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    ['god', 'weaken', 'auto'].forEach(function (k) { if (o[k]) cfg[k] = true; });
  } catch (e) {}

  function save() { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} }
  function markUsed() {
    try { sessionStorage.setItem('ltz.cheat.used', '1'); } catch (e) {}
    window.__LTZ_CHEAT_USED = true;
  }
  function $(id) { return document.getElementById(id); }
  function msg(t) { var el = $('ltz-xy-msg'); if (el) el.textContent = t || ''; }
  function toast(t) {
    var el = $('ltz-xy-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ltz-xy-toast';
      el.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:9999;' +
        'padding:9px 16px;border-radius:999px;background:rgba(8,14,24,.9);border:1px solid rgba(255,255,255,.18);' +
        'color:#e8f0ff;font:600 12px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;opacity:0;transition:opacity .25s;pointer-events:none;';
      document.body.appendChild(el);
    }
    el.textContent = t;
    el.style.opacity = '1';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.opacity = '0'; }, 2400);
  }

  /* ---------------- 作弊核心 ---------------- */
  function getState() {
    return (window.__moba && window.__moba.state) || null;
  }
  function getWorld() {
    return (window.__moba && window.__moba.world) || null;
  }
  function me() {
    var st = getState();
    if (!st || !st.heroes) return null;
    for (var i = 0; i < st.heroes.length; i++) if (st.heroes[i].isPlayer) return st.heroes[i];
    return null;
  }

  function applyCheats() {
    var st = getState();
    if (!st || !st.heroes) return;
    var m = me();
    if (!m) return;
    if (cfg.god) {
      if (m.stats) { m.hp = m.stats.maxHp; if (m.stats.maxMana) m.mana = m.stats.maxMana; }
      m.alive = true;
      m.invulnerable = true;
      m.shield = 9999;
    }
    if (cfg.weaken) {
      for (var i = 0; i < st.heroes.length; i++) {
        var h = st.heroes[i];
        if (h.team !== m.team && h.alive && h.hp > 1) h.hp = 1;
      }
    }
  }

  function patchStep() {
    var w = getWorld();
    if (!w || typeof w.step !== 'function') return false;
    if (w.__ltzPatched) return true;
    w.__ltzPatched = true;
    var orig = w.step;
    w.step = function () {
      var r = orig.apply(this, arguments);
      w.__ltzCalls = (w.__ltzCalls || 0) + 1;
      try { applyCheats(); } catch (e) { w.__ltzErr = String(e && e.message); }
      return r;
    };
    return true;
  }

  function applyAuto() {
    var w = getWorld(), m = me();
    if (!w || !m || typeof w.setBotControl !== 'function') return false;
    w.setBotControl(m.id, !!cfg.auto);
    return true;
  }

  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    if (patchStep() || tries > 400) clearInterval(timer);
  }, 200);

  /* ---------------- 战绩上报 ---------------- */
  var reported = false;
  var lastMatchKey = '';

  function getToken() {
    try { return localStorage.getItem('token') || localStorage.getItem('guestToken') || ''; } catch (e) { return ''; }
  }
  function ensureToken() {
    var t = getToken();
    if (t) return Promise.resolve(t);
    return fetch('/api/auth/guest', { method: 'POST' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.token) { try { localStorage.setItem('guestToken', j.token); } catch (e) {} return j.token; }
        return '';
      })
      .catch(function () { return ''; });
  }

  function submit(score, seconds, meta) {
    ensureToken().then(function (t) {
      if (!t) return;
      return fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify({
          gameKey: GAME_KEY,
          score: Math.max(0, Math.round(score)),
          level: 1,
          durationMs: Math.max(0, Math.round((seconds || 0) * 1000)),
          metadata: Object.assign({ cheatUsed: !!(window.__LTZ_CHEAT_USED || sessionStorage.getItem('ltz.cheat.used')) }, meta || {})
        })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok) { toast((x.j && x.j.error) || '战绩没存上'); return; }
          toast('战绩已存进账号：' + Math.round(score) + ' 分');
          return fetch('/api/scores/rank/' + GAME_KEY, { headers: { Authorization: 'Bearer ' + t } })
            .then(function (r) { return r.json(); })
            .then(function (j) { if (j && j.rank) toast('已存进账号：' + Math.round(score) + ' 分 · 第 ' + j.rank + ' 名'); })
            .catch(function () {});
        })
        .catch(function () { toast('网络异常，战绩没存上'); });
    });
  }

  setInterval(function () {
    var st = getState();
    if (!st || !st.heroes) return;
    var m = me();
    if (!m) return;
    // 新的一局
    if (!st.over && st.time < 3 && reported) { reported = false; lastMatchKey = ''; }
    if (!st.over || reported) return;
    var team = st.teams && st.teams[m.team] ? st.teams[m.team] : { kills: 0, towersDestroyed: 0 };
    var win = st.winner === m.team;
    var score = team.kills * 100 + team.towersDestroyed * 200 + (win ? 500 : 0);
    lastMatchKey = 'm' + Date.now();
    reported = true;
    submit(score, st.time, {
      win: win,
      kills: team.kills,
      towers: team.towersDestroyed,
      hero: m.name,
      auto: !!cfg.auto,
      cheat: cfg.god || cfg.weaken
    });
  }, 1200);

  /* ---------------- 界面 ---------------- */
  var css = document.createElement('style');
  css.textContent = [
    '#ltz-xy-ball{position:fixed;right:14px;top:42%;z-index:9998;width:46px;height:46px;border-radius:50%;',
    'display:flex;align-items:center;justify-content:center;font-size:20px;cursor:pointer;',
    'background:radial-gradient(circle at 35% 30%,#ffe98a,#ffb020 60%,#c98d12);',
    'border:2px solid rgba(60,36,0,.55);box-shadow:0 6px 18px rgba(0,0,0,.45),inset 0 -3px 0 rgba(120,70,0,.35);',
    'color:#3a2400;opacity:.92;touch-action:none;}',
    '#ltz-xy-box{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:9999;width:min(330px,90vw);',
    'max-height:82vh;overflow:auto;display:none;background:linear-gradient(180deg,#1a2740,#0b1220);',
    'border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:15px;color:#e8f0ff;',
    'box-shadow:0 18px 40px rgba(0,0,0,.6);font:600 13px/1.4 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;}',
    '#ltz-xy-box.on{display:block;}',
    '#ltz-xy-box .hd{font-size:15px;font-weight:900;letter-spacing:.08em;color:#ffd84a;}',
    '#ltz-xy-box .sub{font-size:10px;color:#7f93b8;margin:4px 0 4px;}',
    '#ltz-xy-box .stat{font-size:11px;color:#9fb2d5;margin:6px 0 8px;line-height:1.6;}',
    '#ltz-xy-box .item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;',
    'border-top:1px solid rgba(255,255,255,.08);}',
    '#ltz-xy-box .item small{display:block;font-size:10px;color:#7f93b8;font-weight:400;margin-top:2px;}',
    '#ltz-xy-box .sw{flex:0 0 auto;width:44px;height:25px;border-radius:999px;background:rgba(255,255,255,.16);position:relative;cursor:pointer;}',
    '#ltz-xy-box .sw::after{content:"";position:absolute;top:3px;left:3px;width:19px;height:19px;border-radius:50%;background:#fff;transition:.16s;}',
    '#ltz-xy-box .sw.on{background:#2fbf71;}',
    '#ltz-xy-box .sw.on::after{left:22px;}',
    '#ltz-xy-box .mini{flex:0 0 auto;padding:6px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.18);',
    'background:rgba(30,42,68,.95);color:#dbe6fb;font-size:11px;font-weight:700;cursor:pointer;}',
    '#ltz-xy-box .msg{font-size:10px;color:#8fd9a0;min-height:14px;margin-top:8px;}',
    '#ltz-xy-box .close{width:100%;margin-top:8px;padding:9px;border-radius:10px;border:1px solid rgba(255,255,255,.16);',
    'background:rgba(30,42,68,.9);color:#dbe6fb;font-weight:700;font-size:12px;cursor:pointer;}',
    '#ltz-xy-lock{position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;',
    'background:rgba(4,8,16,.86);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);',
    'font:600 13px/1.4 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;}',
    '#ltz-xy-lock.on{display:flex;}',
    '#ltz-xy-lock .box{width:min(320px,90vw);background:linear-gradient(180deg,#141d33,#0a1020);border:1px solid rgba(255,255,255,.14);',
    'border-radius:16px;padding:18px;color:#e8f0ff;text-align:center;}',
    '#ltz-xy-lock .t{font-weight:900;font-size:16px;color:#ffd84a;letter-spacing:.1em;}',
    '#ltz-xy-lock .s{font-size:11px;color:#7f93b8;margin:6px 0 10px;}',
    '#ltz-xy-lock input{width:100%;padding:11px;border-radius:10px;border:1px solid rgba(255,255,255,.18);',
    'background:rgba(8,12,22,.8);color:#fff;font-size:13px;outline:none;}',
    '#ltz-xy-lock .err{font-size:11px;color:#ff9c8a;min-height:16px;margin:6px 0;}',
    '#ltz-xy-lock button{width:100%;margin-top:8px;padding:11px;border-radius:11px;font-weight:800;font-size:13px;cursor:pointer;border:none;}',
    '#ltz-xy-ok{background:linear-gradient(180deg,#ffe98a,#ffd84a 55%,#ffbf1f);color:#40280a;}',
    '#ltz-xy-cancel{background:rgba(30,42,68,.9);color:#dbe6fb;border:1px solid rgba(255,255,255,.16)!important;}'
  ].join('');
  document.head.appendChild(css);

  var html = '' +
    '<div id="ltz-xy-ball" title="作弊菜单">🛠</div>' +
    '<div id="ltz-xy-box">' +
      '<div class="hd">天注荣耀 · 作弊</div>' +
      '<div class="sub">选项即时生效，设置会记住</div>' +
      '<div class="stat" id="ltz-xy-stat">等待进入对局…</div>' +
      '<div id="ltz-xy-list"></div>' +
      '<div class="msg" id="ltz-xy-msg"></div>' +
      '<button class="close" id="ltz-xy-close">收起</button>' +
    '</div>' +
    '<div id="ltz-xy-lock"><div class="box">' +
      '<div class="t">作弊菜单</div>' +
      '<div class="s">输入后台密码解锁（一次会话内有效）</div>' +
      '<input id="ltz-xy-pwd" type="password" placeholder="后台密码">' +
      '<div class="err" id="ltz-xy-err"></div>' +
      '<button id="ltz-xy-ok">解锁</button>' +
      '<button id="ltz-xy-cancel">取消</button>' +
    '</div></div>';

  var ITEMS = [
    { key: 'auto', label: '自动战斗（挂机）', desc: '交给 AI 帮你打，人不用动' },
    { key: 'god', label: '无敌', desc: '自己血量锁满、免伤、不会死' },
    { key: 'weaken', label: '敌方全部残血', desc: '对面英雄血量被压到 1' },
    { act: 'gold', label: '金币 +10000', desc: '直接加一笔，商店装备随便买' }
  ];

  function render() {
    var list = $('ltz-xy-list');
    if (!list) return;
    list.innerHTML = ITEMS.map(function (it) {
      if (it.act) return '<div class="item"><div>' + it.label + '<small>' + it.desc + '</small></div>' +
        '<button class="mini" data-act="' + it.act + '">执行</button></div>';
      return '<div class="item"><div>' + it.label + '<small>' + it.desc + '</small></div>' +
        '<div class="sw' + (cfg[it.key] ? ' on' : '') + '" data-sw="' + it.key + '"></div></div>';
    }).join('');
    Array.prototype.forEach.call(list.querySelectorAll('[data-sw]'), function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-sw');
        cfg[k] = !cfg[k];
        el.classList.toggle('on', cfg[k]);
        if (cfg[k]) markUsed();
        save();
        if (k === 'auto') applyAuto();
        msg(cfg[k] ? '已开启' : '已关闭');
      };
    });
    Array.prototype.forEach.call(list.querySelectorAll('[data-act]'), function (el) {
      el.onclick = function () {
        var m = me(), st = getState();
        if (!m) { msg('先进对局再用'); return; }
        m.gold = (m.gold || 0) + 10000;
        if (st.teams && st.teams[m.team]) st.teams[m.team].gold = (st.teams[m.team].gold || 0) + 10000;
        msg('金币 +10000，当前 ' + Math.round(m.gold));
      };
    });
  }

  function statLine() {
    var st = getState(), m = me();
    var el = $('ltz-xy-stat');
    if (!el) return;
    if (!st || !m) { el.textContent = '等待进入对局…'; return; }
    var t = (st.teams && st.teams[m.team]) || {};
    el.textContent = m.name + ' · 金币 ' + Math.round(m.gold) + ' · 击杀 ' + (t.kills || 0) +
      ' · 推塔 ' + (t.towersDestroyed || 0) + ' · ' + Math.floor(st.time) + ' 秒' +
      (st.over ? (st.winner === m.team ? ' · 胜利' : ' · 失败') : '');
  }
  setInterval(statLine, 700);

  function unlocked() { try { return !!sessionStorage.getItem(TOK_KEY); } catch (e) { return false; } }

  function openBox() {
    if (!unlocked()) {
      $('ltz-xy-lock').classList.add('on');
      $('ltz-xy-pwd').value = '';
      $('ltz-xy-err').textContent = '';
      $('ltz-xy-pwd').focus();
      return;
    }
    render();
    statLine();
    $('ltz-xy-box').classList.add('on');
  }

  function mount() {
    var wrap = document.createElement('div');
    wrap.innerHTML = html;
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);

    $('ltz-xy-ball').onclick = function () {
      if ($('ltz-xy-box').classList.contains('on')) { $('ltz-xy-box').classList.remove('on'); return; }
      openBox();
    };
    $('ltz-xy-close').onclick = function () { $('ltz-xy-box').classList.remove('on'); };
    $('ltz-xy-cancel').onclick = function () { $('ltz-xy-lock').classList.remove('on'); };
    $('ltz-xy-pwd').onkeydown = function (e) { if (e.key === 'Enter') $('ltz-xy-ok').click(); };
    $('ltz-xy-ok').onclick = function () {
      var v = $('ltz-xy-pwd').value.trim();
      if (!v) return;
      $('ltz-xy-err').textContent = '验证中…';
      fetch('/api/admin/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: v })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          if (!x.ok || !x.j.token) { $('ltz-xy-err').textContent = (x.j && x.j.error) || '密码不对'; return; }
          try { sessionStorage.setItem(TOK_KEY, x.j.token); } catch (e) {}
          $('ltz-xy-lock').classList.remove('on');
          render();
          $('ltz-xy-box').classList.add('on');
        })
        .catch(function () { $('ltz-xy-err').textContent = '网络异常'; });
    };
  }

  window.__LTZ_XY = { cfg: cfg, apply: applyCheats, state: getState, world: getWorld, me: me };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
