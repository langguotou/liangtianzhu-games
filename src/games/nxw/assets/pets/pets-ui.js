/* 奶蛙小窝 · 宠物页 NaiwaPetsUI 1.1（0.10.138 起；0.10.143 加了颜色背包和图鉴）
 * 右侧“宠物”按钮打开：宠物（背包）/ 图鉴 / 扭蛋 / 商店 / 物品 五页，外加扭蛋开蛋动画、概率与规则、最近记录。
 *   宠物：拥有的每个品种一张卡，卡下面一排是它收集到的颜色，点一下就换上（小窝里马上变）。
 *   图鉴：9 个品种 × 20 种颜色（原色 1、异色 12、炫彩 6、彩虹 1）。没遇到的颜色显示成那种颜色的剪影。
 * 只负责界面；规则、存档和 3D 都在 pets.js（NaiwaPets），颜色公式在 pets-colors.js（NaiwaPetColors）。
 */
(function () {
  'use strict';
  if (window.NaiwaPetsUI) return;
  var P = null, H = null, NC = window.NaiwaPetColors, ui = {}, tab = 'pets', view = '', focusId = '', picking = '', busy = false;
  var dexSp = '', dexColor = '', hatchAsk = false;
  var HOUR = 3600000;
  var COOKIE = '<svg class="pt-cookie" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#e7b46c" stroke="#3d2b1f" stroke-width="1.6"/><circle cx="9" cy="9.5" r="1.3" fill="#7a4e2c"/><circle cx="14.5" cy="8.5" r="1.1" fill="#7a4e2c"/><circle cx="15" cy="14" r="1.4" fill="#7a4e2c"/><circle cx="9.5" cy="15" r="1" fill="#7a4e2c"/></svg>';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function candy(cls) { return '<img class="' + (cls || 'pt-candy') + '" src="' + P.img('candy.webp') + '" alt="" aria-hidden="true">'; }
  function dur(ms) {
    if (ms <= 0) return '0 分';
    var h = Math.floor(ms / HOUR), m = Math.ceil((ms % HOUR) / 60000);
    if (m === 60) { h++; m = 0; }
    return h ? h + ' 小时' + (m ? ' ' + m + ' 分' : '') : m + ' 分';
  }
  function pct(p) { var v = p * 100; return (v >= 1 ? v.toFixed(1).replace(/\.0$/, '') : v.toFixed(2).replace(/0$/, '')) + '%'; }
  function portrait(id) { return P.img('pet-' + id + '.webp'); }
  function itemImg(kind, id) { return P.img((kind === 'snack' ? 'snack-' : kind === 'toy' ? 'toy-' : 'food-') + id + '.webp'); }
  function tierOf(c) { return NC ? NC.tier(c) : 'base'; }
  function cname(c) { return NC ? NC.name(c) : '原色'; }
  // 带颜色特效的头像：.pv 外壳按档位加 CSS 动画（炫彩轻轻变色 + 闪光，彩虹整圈流动 + 全息高光）；--m 是剪影遮罩
  function pv(id, color, size, cls) {
    var t = tierOf(color);
    return '<span class="pv t-' + t + (cls ? ' ' + cls : '') + '" style="--m:url(' + portrait(id) + ')"><img src="' + P.face(id, color, size) + '" data-fsp="' + id + '" data-fc="' + (color || '') + '" data-fs="' + size + '" alt=""></span>';
  }
  // 还没遇到的颜色：那种颜色的剪影
  function sil(id, color, cls) {
    return '<span class="pt-sil t-' + tierOf(color) + (cls ? ' ' + cls : '') + '" style="--m:url(' + portrait(id) + ');--sw:' + (NC ? NC.swatch(color) : '#f5cf4a') + '"></span>';
  }
  function tierTag(color) {
    var t = tierOf(color);
    if (t === 'base') return '';
    return '<em class="pt-tag ct t-' + t + '" style="--sw:' + NC.swatch(color) + '">' + esc(t === 'rainbow' ? '彩虹' : cname(color)) + '</em>';
  }
  // 颜色按档位从高到低、同档按配置顺序排
  function sortColors(list) {
    var order = NC ? NC.ids() : ['base'];
    return list.slice().sort(function (a, b) { return (NC.rank(b) - NC.rank(a)) || (order.indexOf(a) - order.indexOf(b)); });
  }
  // 头像换好色后，把界面上还在用原图的那几张换掉（开蛋动画进行中时 render 不会重画）
  function refreshFaces(root) {
    if (!root) return;
    root.querySelectorAll('img[data-fsp]').forEach(function (im) {
      var u = P.face(im.dataset.fsp, im.dataset.fc || undefined, +im.dataset.fs || 128);
      if (im.getAttribute('src') !== u) im.setAttribute('src', u);
    });
  }

  // ------------------------------------------------------------ 声音（共用游戏的声音通道，静音时不响）
  function tone(f0, f1, dur2, type, gain, delay) {
    var a = H && H.audio(); if (!a) return;
    try {
      var ctx = a.ctx, s = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + dur2);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain || 0.05, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + dur2);
      o.connect(g); g.connect(a.out); o.start(s); o.stop(s + dur2 + 0.02);
    } catch (e) {}
  }
  var SFX = {
    crank: function () { for (var i = 0; i < 8; i++) tone(420 + (i % 2) * 90, 380, 0.05, 'square', 0.025, i * 0.12); },
    drop: function (i) { tone(700 - i * 20, 300, 0.12, 'sine', 0.05, 0); },
    pop: function () { tone(500, 1200, 0.08, 'triangle', 0.06); tone(900, 1500, 0.1, 'sine', 0.04, 0.05); },
    rare: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, f * 1.01, 0.3, 'triangle', 0.05, i * 0.09); }); },
    shiny: function () { [1319, 1568, 2093, 2637, 3136].forEach(function (f, i) { tone(f, f * 1.02, 0.25, 'sine', 0.035, i * 0.06); }); },
    prism: function () { [1047, 1319, 1568, 2093, 2637, 3136, 2637, 3136].forEach(function (f, i) { tone(f, f * 1.03, 0.28, 'sine', 0.035, i * 0.065); }); },
    rainbow: function () {
      [523, 659, 784, 1047, 1319, 1568, 2093].forEach(function (f, i) { tone(f, f * 1.01, 0.32, 'triangle', 0.045, i * 0.07); });
      [2093, 2637, 3136, 4186, 3136, 4186].forEach(function (f, i) { tone(f, f * 1.03, 0.3, 'sine', 0.03, 0.55 + i * 0.07); });
    },
    ok: function () { tone(660, 990, 0.12, 'triangle', 0.05); },
    no: function () { tone(300, 220, 0.16, 'square', 0.03); }
  };

  // ------------------------------------------------------------ 搭界面
  function build() {
    var side = document.querySelector('.side-tools');
    if (!side) return false;
    var entry = document.createElement('button');
    entry.type = 'button'; entry.id = 'petsEntry'; entry.className = 'round-tool pets-entry';
    entry.setAttribute('aria-label', '打开宠物小屋');
    // 0.10.149：主页按钮回到细线图标（和心愿、小铺、更多同一套）
    entry.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15.6" rx="4.7" ry="3.9"/><circle cx="5.9" cy="10.2" r="1.9"/><circle cx="9.5" cy="6.3" r="1.9"/><circle cx="14.5" cy="6.3" r="1.9"/><circle cx="18.1" cy="10.2" r="1.9"/></svg><span>宠物</span><i class="pets-dot" hidden></i>';
    side.insertBefore(entry, side.firstChild);
    entry.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(); });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { entry.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });

    var layer = document.createElement('div');
    layer.className = 'pets-layer';
    layer.innerHTML =
      '<div class="pt-back" hidden><section class="pt-sheet" role="dialog" aria-modal="true" aria-labelledby="ptTitle">' +
      '<header class="pt-head"><h2 class="pt-ribbon" id="ptTitle">宠物小屋</h2><button type="button" class="pt-x" aria-label="关闭宠物小屋"></button></header>' +
      '<div class="pt-wallet"><span class="pt-w">' + '<img class="pt-candy" alt="" aria-hidden="true"><b data-w="candy">0</b><button type="button" class="pt-plus' + (window.__NAIWA_WEB_EDITION__ ? ' web-233-get' : '') + '" data-act="candyshop" aria-label="' + (window.__NAIWA_WEB_EDITION__ ? '233获取奶糖' : '买奶糖') + '">' + (window.__NAIWA_WEB_EDITION__ ? '233获取' : '+') + '</button></span>' +
      '<span class="pt-w">' + COOKIE + '<b data-w="cookies">0</b></span></div>' +
      '<nav class="pt-tabs" role="tablist">' + [['pets', '宠物'], ['dex', '图鉴'], ['gacha', '扭蛋'], ['shop', '商店'], ['bag', '物品']].map(function (t) { return '<button type="button" role="tab" data-tab="' + t[0] + '">' + t[1] + '<i hidden></i></button>'; }).join('') + '</nav>' +
      '<div class="pt-body"></div></section></div>' +
      '<div class="pt-reveal" hidden role="dialog" aria-modal="true" aria-label="开扭蛋"><div class="pt-rstage"><div class="pt-rmachine"><img class="pt-rbody" alt=""><img class="pt-rcrank" alt=""></div><div class="pt-tray"></div><p class="pt-rhint"></p></div>' +
      '<div class="pt-rbtns"><button type="button" class="pt-pb" data-act="openall">全部打开</button><button type="button" class="pt-pb green" data-act="done" disabled>收下</button></div></div>' +
      '<div class="pt-arrange" hidden role="region" aria-label="摆放位置"><b>摆放位置</b><small>按住宠物或它的食盆拖到喜欢的地方，松手就记住</small><div class="pt-acts"><button type="button" class="pt-mini" data-act="arrangereset">恢复默认</button><button type="button" class="pt-mini green" data-act="arrangedone">完成</button></div></div>' +
      '<div class="pt-toast" hidden role="status"></div>';
    document.body.appendChild(layer);
    layer.querySelector('.pt-wallet .pt-candy').src = P.img('candy.webp');
    layer.querySelector('.pt-rbody').src = P.img('gacha-machine.webp');
    layer.querySelector('.pt-rcrank').src = P.img('gacha-crank.webp');
    ui = { entry: entry, dot: entry.querySelector('.pets-dot'), layer: layer, back: layer.querySelector('.pt-back'), body: layer.querySelector('.pt-body'), tabs: layer.querySelector('.pt-tabs'), reveal: layer.querySelector('.pt-reveal'), tray: layer.querySelector('.pt-tray'), toast: layer.querySelector('.pt-toast'), arrange: layer.querySelector('.pt-arrange') };
    layer.addEventListener('click', onClick);
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { layer.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!ui.reveal.hidden) { e.preventDefault(); e.stopImmediatePropagation(); finishReveal(); return; }
      if (!ui.back.hidden) { e.preventDefault(); e.stopImmediatePropagation(); if (view) { view = ''; render(); } else close(); }
    }, true);
    P.on(function () { if (!ui.back.hidden && !busy) render(); syncDot(); if (!ui.reveal.hidden) refreshFaces(ui.tray); ui.arrange.hidden = !P.arranging(); });
    setInterval(function () { syncDot(); if (!ui.back.hidden && !busy && (tab === 'pets' || tab === 'bag')) render(); }, 15000);
    syncDot();
    return true;
  }
  function syncDot() {
    if (!ui.entry) return;
    var a = P.alerts();
    // 新颜色的小红点只在“图鉴”页签上提醒，不让右侧入口一直亮着
    ui.dot.hidden = !a.some(function (x) { return x.indexOf('fresh:') !== 0; });
    if (ui.tabs) {
      var mark = { pets: a.some(function (x) { return x.indexOf('hungry:') === 0; }), dex: a.some(function (x) { return x.indexOf('fresh:') === 0; }), gacha: a.indexOf('newbie') >= 0 || a.indexOf('daily') >= 0, shop: false, bag: a.indexOf('hatched') >= 0 };
      ui.tabs.querySelectorAll('[data-tab]').forEach(function (b) { b.querySelector('i').hidden = !mark[b.dataset.tab]; b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'); b.classList.toggle('on', b.dataset.tab === tab); });
    }
  }
  function open(which, id) {
    if (!ui.back) return;
    var st = P.state();
    tab = which || (st.newbie ? 'gacha' : tab || 'pets');
    focusId = id || ''; view = ''; picking = ''; hatchAsk = false;
    ui.back.hidden = false;
    render();
    // 一次性提示（旧存档迁移）：奶豆换成奶蛋、奶鸡下的蛋换成奶蛋
    var n = P.takeNotice && P.takeNotice();
    if (n) {
      var say = n.split('|').map(function (x) {
        if (x === 'bean') return '奶豆下架啦，换成了一个奶蛋';
        if (x.indexOf('eggs:') === 0) return '奶鸡不再下蛋，之前的 ' + x.slice(5) + ' 个蛋都变成了奶蛋';
        return '';
      }).filter(Boolean);
      if (say.length) toast(say.join('；'));
    }
    var x = ui.back.querySelector('.pt-x'); if (x) x.focus({ preventScroll: true });
    if (focusId) setTimeout(function () { var c = ui.body.querySelector('[data-card="' + focusId + '"]'); if (c) c.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
  }
  function close() { ui.back.hidden = true; view = ''; picking = ''; hatchAsk = false; ui.entry && ui.entry.focus({ preventScroll: true }); }
  var toastT = 0;
  function toast(text) {
    ui.toast.textContent = text; ui.toast.hidden = false;
    ui.toast.classList.remove('on'); void ui.toast.offsetWidth; ui.toast.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { ui.toast.classList.remove('on'); setTimeout(function () { ui.toast.hidden = true; }, 200); }, 2400);
  }
  function wallet() {
    var d = H && H.data();
    ui.back.querySelector('[data-w="candy"]').textContent = P.candy();
    ui.back.querySelector('[data-w="cookies"]').textContent = d ? d.cookies : '-';
  }

  // ------------------------------------------------------------ 各页
  function render() {
    if (!ui.body || ui.back.hidden) return;
    wallet(); syncDot();
    var html = '';
    if (view === 'odds') html = viewOdds();
    else if (view === 'log') html = viewLog();
    else if (tab === 'pets') html = viewPets();
    else if (tab === 'dex') html = viewDex();
    else if (tab === 'gacha') html = viewGacha();
    else if (tab === 'shop') html = viewShop();
    else html = viewBag();
    // 内容没变就不重画：按钮不会在手指按下和松开之间被换掉
    if (html === lastHtml && ui.body.firstChild) return;
    lastHtml = html;
    var y = ui.body.scrollTop;
    ui.body.innerHTML = html;
    ui.body.scrollTop = y;
    // 颜色栏可以左右滑：让现在穿着的那个颜色露出来
    ui.body.querySelectorAll('.pt-ccs').forEach(function (row) {
      var on = row.querySelector('.pt-cc.on');
      if (on && on.offsetLeft + on.offsetWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - 6;
    });
  }
  var lastHtml = '';
  function hearts(level, max) {
    var s = '';
    for (var i = 0; i < max; i++) s += '<i class="' + (i < level ? 'on' : '') + '"></i>';
    return '<span class="pt-hearts" aria-label="亲密度 ' + level + ' 级">' + s + '</span>';
  }
  // “奶鼠、奶鱼怕奶猫，不能和奶猫放在一起。”——按配置里的 avoid 生成，加了新品种不用改这里
  function avoidTip() {
    var by = {};
    P.species().forEach(function (sp) { (sp.avoid || []).forEach(function (o) { (by[o] = by[o] || []).push(sp.name); }); });
    return Object.keys(by).map(function (o) { var n = P.species(o) ? P.species(o).name : o; return by[o].join('、') + '怕' + n + '，不能和' + n + '放在一起。'; }).join('');
  }
  // 宠物（背包）：只列已经拥有的品种；每张卡下面是它收集到的颜色，点一下换上
  function viewPets() {
    var st = P.state(), max = P.config.maxHome || 2, per = NC ? NC.ids().length : 1;
    var owned = P.species().filter(function (sp) { return st.pets[sp.id]; });
    if (!owned.length) return '<p class="pt-tip">还没有宠物。去“扭蛋”抽一只吧，新手可以免费十连一次！</p><div class="pt-gbtns"><button type="button" class="pt-pb green" data-act="gotab" data-v="gacha">去扭蛋</button></div>';
    var html = '<p class="pt-tip">主界面最多放 ' + max + ' 只（现在 ' + st.home.length + ' 只）。' + avoidTip() + '点下面的颜色可以给它换上；点小窝里的食盆也能来这里喂饭。放在小窝的宠物会跟奶蛙去冒险帮忙，其他宠物住在小院的宠物屋。</p>' +
      '<div class="pt-arrbtn"><button type="button" class="pt-mini yellow" data-act="arrange">摆放位置</button><small>自己拖宠物和食盆的位置</small></div><div class="pt-grid">';
    owned.forEach(function (sp) {
      var p = st.pets[sp.id];
      var home = st.home.indexOf(sp.id) >= 0, left = P.bowlLeft(sp.id), food = P.food(sp.food), np = P.noPicky(sp.id);
      var stock = 0;
      if (np) Object.keys(st.items.food).forEach(function (k) { stock += st.items.food[k] || 0; }); else stock = st.items.food[sp.food] || 0;
      var lv = P.level(p.exp), status;
      var eats = P.eats(sp.id), E = P.config.egg || {};
      var yardIn = P.yardState ? P.yardState().residents.housed.some(function (r) { return r.id === sp.id; }) : false;
      var away = yardIn ? '在小院宠物屋玩' : '在宠物小屋排队（小院住满了，可以去小院扩建）';
      if (!eats) status = home ? '在小窝陪着奶蛙' : away;
      else if (!home) status = away;
      else if (left > 0) status = '食盆还能吃 ' + dur(left);
      else status = '<span class="pt-warn">饿了，倒一盆' + esc(np ? '宠物粮' : food.name) + '吧</span>';
      if (np && eats) status += '<br><span class="pt-np">不挑食 · 什么宠物粮都吃</span>';
      if (!eats) status += '<br><span class="pt-np">不用喂饭 · 可以孵化</span>';
      var sk = P.config.adventure && P.config.adventure.skills && P.config.adventure.skills[sp.id];
      if (sk) status += '<span class="pt-skill" title="' + esc(sk.desc) + '">冒险：' + esc(sk.name) + (home ? '（会同行）' : '') + '</span>';
      var t = tierOf(p.skin);
      html += '<div class="pt-card' + (sp.rare ? ' rare' : '') + (home ? ' home' : '') + ' t-' + t + (focusId === sp.id ? ' focus' : '') + '" data-card="' + sp.id + '">' +
        '<div class="pt-portrait">' + pv(sp.id, p.skin, 192) + '</div>' +
        '<b>' + esc(sp.name) + (sp.rare ? '<em class="pt-tag">稀有</em>' : '') + tierTag(p.skin) + '</b>' +
        hearts(lv, P.maxLevel()) + '<small class="pt-status">' + status + '</small>' +
        '<div class="pt-acts">' +
        '<button type="button" class="pt-mini' + (home ? '' : ' green') + '" data-act="home" data-id="' + sp.id + '">' + (home ? '收回' : '放到小窝') + '</button>' +
        (eats ? '<button type="button" class="pt-mini yellow" data-act="feed" data-id="' + sp.id + '">喂饭<span class="pt-n">' + stock + '</span></button>'
          : '<button type="button" class="pt-mini orange" data-act="hatchask"' + (st.eggs.length >= (E.maxIncubating || 3) ? ' disabled' : '') + '>孵化</button>') +
        '<button type="button" class="pt-mini pink" data-act="snackpick" data-id="' + sp.id + '">零食</button></div>';
      // 颜色背包（奶蛋每种颜色有几个蛋，标在右下角）
      var stock = p.stock || null;
      html += '<div class="pt-colors"><small>' + (stock ? '奶蛋 ' + P.eggCount() + ' 个 · ' : '') + '颜色 ' + p.colors.length + '/' + per + '</small><div class="pt-ccs">' +
        sortColors(p.colors).map(function (c) {
          return '<button type="button" class="pt-cc t-' + tierOf(c) + (c === p.skin ? ' on' : '') + (p.fresh.indexOf(c) >= 0 ? ' fresh' : '') + '" data-act="skin" data-id="' + sp.id + '" data-v="' + c + '" aria-label="换成' + esc(cname(c)) + (stock ? '，有 ' + stock[c] + ' 个' : '') + '" aria-pressed="' + (c === p.skin) + '">' + pv(sp.id, c, 96) + (stock && stock[c] > 1 ? '<i class="pt-cn">' + stock[c] + '</i>' : '') + '</button>';
        }).join('') +
        '<button type="button" class="pt-cc more" data-act="godex" data-id="' + sp.id + '" aria-label="在图鉴里看' + esc(sp.name) + '的全部颜色">图鉴</button></div></div>';
      if (sp.id === 'egg') html += eggBox(st, p);
      if (picking === sp.id) {
        var snacks = P.config.snacks.filter(function (s) { return st.items.snack[s.id] > 0; });
        html += '<div class="pt-pick">' + (snacks.length ? snacks.map(function (s) { return '<button type="button" data-act="snack" data-id="' + sp.id + '" data-v="' + s.id + '"><img src="' + itemImg('snack', s.id) + '" alt=""><span>' + esc(s.name) + ' ×' + st.items.snack[s.id] + '</span></button>'; }).join('') : '<small>还没有零食，扭蛋能开到哦</small>') + '</div>';
      }
      html += '</div>';
    });
    html += '</div>';
    var missing = P.species().length - owned.length;
    if (missing > 0) html += '<p class="pt-tip pt-center">还有 ' + missing + ' 种宠物没遇到 · <button type="button" class="pt-inline" data-act="gotab" data-v="dex">去图鉴看看</button></p>';
    return html;
  }

  // 奶蛋卡片上的孵化：拿“现在选中的那种颜色”的蛋去孵；先问一句再孵
  function eggBox(st, p) {
    var E = P.config.egg || {}, c = p.skin, t = tierOf(c), max = E.maxIncubating || 3, full = st.eggs.length >= max;
    var cn = t === 'base' ? '原色' : cname(c);
    var what = t === 'rainbow' ? '一定孵出彩虹宠物' : t === 'prism' ? '孵出' + cn + '炫彩宠物，' + pct(E.prismToRainbow || 0) + ' 的机会是彩虹' : t === 'shiny' ? '孵出' + cn + '的宠物' : '孵出原色宠物';
    if (hatchAsk && !full) {
      return '<div class="pt-hatchask t-' + t + '"><small>拿一个' + esc(cn) + '奶蛋去孵？会孵出一只随机的别的宠物（不会是奶蛋），' + esc(what) + '。要 ' + (E.hatchHours || 12) + ' 小时。</small>' +
        '<div class="pt-acts"><button type="button" class="pt-mini orange" data-act="hatchgo" data-v="' + c + '">孵化</button><button type="button" class="pt-mini" data-act="hatchno">再想想</button></div></div>';
    }
    // 孵化按钮在上面一排（原来“喂饭”的位置），这里只写一句说明：孵的是现在选中的那种颜色
    return '<div class="pt-hatch"><small>' + (full ? '孵蛋窝满了（最多 ' + max + ' 个），等孵出来再放' : '点“孵化”会孵一个' + esc(cn) + '奶蛋（点下面的颜色换一种）；也可以一直留着当宠物') + '</small></div>';
  }
  // 图鉴：上面选品种，下面是这个品种的 20 种颜色；点一格在上方大图预览
  var TIER_INFO = [['base', '原色', '奶蛙黄，最常见'], ['shiny', '异色', '12 种颜色随机'], ['prism', '炫彩', '两色渐变，会慢慢流动'], ['rainbow', '彩虹', '五彩流光，扭蛋或孵彩虹奶蛋']];
  function howToGet(spId, color) {
    var cfg = P.config, C = cfg.colors || {}, t = tierOf(color), E = cfg.egg || {};
    var hatchable = spId !== 'egg' && (E.hatch || []).some(function (h) { return h.id === spId; });
    var g = C.gacha || {};
    var gp = t === 'shiny' ? g.shiny / (NC.ids('shiny').length || 1) : t === 'prism' ? g.prism / (NC.ids('prism').length || 1) : t === 'rainbow' ? g.rainbow : 0;
    var s = t === 'base' ? '扭蛋抽到' : '扭蛋抽到这只宠物时 ' + pct(gp) + ' 是这个颜色';
    if (!hatchable) return s;
    if (t === 'base') return s + '；原色奶蛋也能孵出';
    if (t === 'rainbow') return s + '；炫彩奶蛋孵化有 ' + pct(E.prismToRainbow || 0) + ' 是彩虹，彩虹奶蛋一定孵出彩虹';
    return s + '；同色的' + (t === 'shiny' ? '异色' : '炫彩') + '奶蛋也能孵出';
  }
  function viewDex() {
    var st = P.state(), d = P.dex(), list = P.species();
    if (!dexSp || !P.species(dexSp)) { var first = list.filter(function (s) { return st.pets[s.id]; })[0] || list[0]; dexSp = first.id; dexColor = ''; }
    // have：收集过的颜色（孵掉的奶蛋也算）；wear：现在背包里有、能换上的颜色
    var sp = P.species(dexSp), p = st.pets[dexSp], have = P.dexOf(dexSp), wear = p ? p.colors : [];
    if (!dexColor) dexColor = p ? p.skin : have[0] || 'base';
    var html = '<div class="pt-dexhead"><b>图鉴 ' + d.got + ' / ' + d.total + '</b><span class="pt-bar"><i style="width:' + Math.round(d.got / d.total * 100) + '%"></i></span>' +
      '<small>原色 ' + d.tiers.base + ' · 异色 ' + d.tiers.shiny + ' · 炫彩 ' + d.tiers.prism + ' · 彩虹 ' + d.tiers.rainbow + '</small></div>';
    // 品种条
    html += '<div class="pt-dexsp" role="tablist">' + list.map(function (s) {
      var q = st.pets[s.id], fresh = q && q.fresh.length, seen = P.dexOf(s.id);
      return '<button type="button" role="tab" aria-selected="' + (s.id === dexSp) + '" class="' + (s.id === dexSp ? 'on' : '') + (seen.length ? '' : ' locked') + '" data-act="dexsp" data-id="' + s.id + '">' +
        (q ? pv(s.id, q.skin, 96) : seen.length ? pv(s.id, seen[0], 96) : sil(s.id, 'base', 'dark')) + '<small>' + esc(s.name) + ' ' + (d.species[s.id] || 0) + '/' + d.per + '</small>' + (fresh ? '<i class="pt-dot"></i>' : '') + '</button>';
    }).join('') + '</div>';
    // 大图预览
    var got = have.indexOf(dexColor) >= 0, t = tierOf(dexColor);
    html += '<div class="pt-dexview t-' + t + '"><div class="pt-portrait big">' + (got ? pv(dexSp, dexColor, 192) : sil(dexSp, dexColor)) + '</div><div class="pt-dexinfo">' +
      '<b>' + esc(sp.name) + (sp.rare ? '<em class="pt-tag">稀有</em>' : '') + '</b>' +
      '<span class="pt-dexcolor">' + (t === 'base' ? '<em class="pt-tag ct t-base">原色</em>' : tierTag(dexColor)) + '<small>' + ({ base: '最常见', shiny: '异色', prism: '炫彩 · 会流动', rainbow: '最高级 · 扭蛋或孵彩虹奶蛋' })[t] + '</small></span>' +
      '<small class="pt-how">' + (got ? '已收集。' : '还没遇到。') + esc(howToGet(dexSp, dexColor)) + '</small>';
    if (wear.indexOf(dexColor) >= 0) html += p.skin === dexColor ? '<button type="button" class="pt-mini" disabled>正在穿</button>' : '<button type="button" class="pt-mini green" data-act="skin" data-id="' + dexSp + '" data-v="' + dexColor + '">换上这个颜色</button>';
    html += '</div></div>';
    // 四档颜色格子
    TIER_INFO.forEach(function (ti) {
      var ids = NC.ids(ti[0]); if (!ids.length) return;
      var n = ids.filter(function (c) { return have.indexOf(c) >= 0; }).length;
      html += '<h3 class="pt-h">' + ti[1] + ' <small>' + n + '/' + ids.length + ' · ' + ti[2] + '</small></h3><div class="pt-dexgrid">' + ids.map(function (c) {
        var g2 = have.indexOf(c) >= 0, fresh = p && p.fresh.indexOf(c) >= 0;
        return '<button type="button" class="pt-dc t-' + ti[0] + (g2 ? ' got' : '') + (c === dexColor ? ' on' : '') + (fresh ? ' fresh' : '') + '" data-act="dexpick" data-v="' + c + '" aria-label="' + esc(sp.name + ' ' + cname(c) + (g2 ? '，已收集' : '，未收集')) + '">' +
          (g2 ? pv(dexSp, c, 96) : sil(dexSp, c)) + '<small>' + esc(cname(c)) + '</small></button>';
      }).join('') + '</div>';
    });
    return html;
  }
  function viewGacha() {
    var st = P.state(), G = P.config.gacha, g = st.gacha, left = (G.dailyCap || 100) - g.today;
    var html = '<div class="pt-machine"><img class="pt-mbody" src="' + P.img('gacha-machine.webp') + '" alt="扭蛋机"><img class="pt-mcrank" src="' + P.img('gacha-crank.webp') + '" alt=""></div>' +
      '<p class="pt-pity">最多 <b>' + Math.max(1, (G.pityPet || 10) - g.sincePet) + '</b> 抽出宠物 · 最多 <b>' + Math.max(1, (G.pityRare || 60) - g.sinceRare) + '</b> 抽出稀有</p>' +
      '<p class="pt-today">今天还能开 ' + Math.max(0, left) + ' 个（每天上限 ' + (G.dailyCap || 100) + ' 个）</p><div class="pt-gbtns">';
    if (st.newbie) html += '<button type="button" class="pt-pb green big" data-act="pull" data-n="10" data-free="1"' + (left < 10 ? ' disabled' : '') + '>新手十连 · 免费<small>必出一只宠物</small></button>';
    html += '<button type="button" class="pt-pb" data-act="pull" data-n="1"' + (left < 1 ? ' disabled' : '') + '>单抽 ' + candy() + G.single + '</button>' +
      '<button type="button" class="pt-pb orange" data-act="pull" data-n="10"' + (left < 10 ? ' disabled' : '') + '>十连 ' + candy() + G.ten + '</button></div>';
    var cfg = P.config;
    if (cfg.dailyCandy > 0) {
      var got = st.dailyDay === P.today();
      html += '<div class="pt-daily">' + candy() + '<span>每日奶糖 +' + cfg.dailyCandy + '</span><button type="button" class="pt-mini' + (got ? '' : ' green') + '" data-act="daily"' + (got ? ' disabled' : '') + '>' + (got ? '今天领过了' : '领取') + '</button></div>';
    }
    // 彩虹碎片：亲密度满的宠物再抽到时给碎片，攒够换彩虹奶蛋
    var SH = cfg.shards || {}, shn = P.shards(), cost = SH.eggCost || 300;
    html += '<div class="pt-shard"><img class="pt-ico" src="' + P.img('shard.webp') + '" alt=""><div class="pt-copy"><b>' + esc(SH.name || '彩虹碎片') + ' ' + shn + ' / ' + cost + '</b><span class="pt-bar"><i style="width:' + Math.min(100, Math.round(shn / cost * 100)) + '%"></i></span><small>宠物亲密度满了再抽到，会变成碎片</small></div>' +
      '<button type="button" class="pt-mini' + (shn >= cost ? ' orange' : '') + '" data-act="shardx"' + (shn >= cost ? '' : ' disabled') + '>换彩虹奶蛋</button></div>';
    html += '<div class="pt-links"><button type="button" data-act="odds">概率与规则</button><button type="button" data-act="log">最近记录</button><button type="button" data-act="candyshop">' + (window.__NAIWA_WEB_EDITION__ ? '233获取奶糖' : '买奶糖') + '</button></div>';
    return html;
  }
  function viewShop() {
    var st = P.state(), d = H && H.data();
    var html = '<p class="pt-tip">一份倒满一盆，吃 ' + (P.config.bowlHours || 6) + ' 小时。只能买已经拥有的宠物吃的食物。</p><div class="pt-list">';
    P.config.foods.forEach(function (f) {
      var sp = P.species(f.species), own = !!st.pets[f.species], n = st.items.food[f.id] || 0;
      // 不再出售的（温温奶）：手里有才列出来，只显示数量
      if (f.sell === false) { if (n > 0) html += '<div class="pt-row"><img class="pt-ico" src="' + itemImg('food', f.id) + '" alt=""><div class="pt-copy"><b>' + esc(f.name) + '</b><small>不再出售 · 现有 ' + n + ' 份，不挑食的宠物可以吃</small></div></div>'; return; }
      html += '<div class="pt-row' + (own ? '' : ' locked') + '"><img class="pt-ico" src="' + itemImg('food', f.id) + '" alt=""><div class="pt-copy"><b>' + esc(f.name) + '</b><small>' + esc(sp.name) + '吃的 · 现有 ' + n + ' 份</small></div>';
      if (own) html += '<button type="button" class="pt-mini yellow" data-act="buy" data-id="' + f.id + '" data-n="1"' + (d && d.cookies >= f.cookies ? '' : ' disabled') + '>' + COOKIE + f.cookies + '</button><button type="button" class="pt-mini" data-act="buy" data-id="' + f.id + '" data-n="5"' + (d && d.cookies >= f.cookies * 5 ? '' : ' disabled') + '>×5 ' + COOKIE + f.cookies * 5 + '</button>';
      else html += '<small class="pt-lock">先有' + esc(sp.name) + '才能买</small>';
      html += '</div>';
    });
    return html + '</div><p class="pt-tip" style="margin-top:8px">饼干可以在“玩耍”里玩小游戏赚到。</p>';
  }
  function viewBag() {
    var st = P.state(), E = P.config.egg || {}, t = P.now();
    // 孵蛋窝：从宠物页的奶蛋卡片上点“孵化”放进来
    var html = '<h3 class="pt-h">孵蛋窝 <small>' + st.eggs.length + '/' + (E.maxIncubating || 3) + '</small></h3>';
    if (!st.eggs.length) html += '<p class="pt-tip">' + (st.pets.egg ? '在“宠物”页的奶蛋卡片上点“孵化”，就能把奶蛋放进来孵。' : '有了奶蛋以后，可以在“宠物”页把它放进来孵。') + '孵出一只随机的别的宠物，颜色跟着蛋走；彩虹奶蛋一定孵出彩虹宠物。</p>';
    else {
      html += '<div class="pt-list">';
      st.eggs.forEach(function (e) {
        var tt = tierOf(e.eggColor), name = (tt === 'base' ? '原色' : cname(e.eggColor)) + '奶蛋';
        var row = '<div class="pt-row"><span class="pt-ico pt-eggico">' + pv('egg', e.eggColor, 96) + '</span>';
        if (e.hatchAt > t) row += '<div class="pt-copy"><b>' + esc(name) + ' · 孵化中</b><small>还要 ' + dur(e.hatchAt - t) + '</small></div>';
        else row += '<div class="pt-copy"><b>' + esc(name) + ' · 孵出来啦！</b><small>看看是谁</small></div><button type="button" class="pt-mini green" data-act="claim" data-id="' + e.id + '">看看</button>';
        html += row + '</div>';
      });
      html += '</div>';
    }
    html += '<h3 class="pt-h">玩具 <small>点一下摆到小窝，宠物会去玩</small></h3><div class="pt-chips">';
    var toys = P.config.toys.filter(function (x) { return st.items.toy[x.id] > 0; });
    html += toys.length ? toys.map(function (x) { return '<button type="button" class="pt-chip' + (st.toyOut === x.id ? ' on' : '') + '" data-act="toy" data-id="' + x.id + '"><img src="' + itemImg('toy', x.id) + '" alt=""><span>' + esc(x.name) + (st.items.toy[x.id] > 1 ? ' ×' + st.items.toy[x.id] : '') + '</span></button>'; }).join('') : '<small class="pt-empty">还没有玩具，扭蛋能开到</small>';
    html += '</div><h3 class="pt-h">零食 <small>在宠物页点“零食”喂</small></h3><div class="pt-chips">';
    var snacks = P.config.snacks.filter(function (x) { return st.items.snack[x.id] > 0; });
    html += snacks.length ? snacks.map(function (x) { return '<span class="pt-chip"><img src="' + itemImg('snack', x.id) + '" alt=""><span>' + esc(x.name) + ' ×' + st.items.snack[x.id] + '</span></span>'; }).join('') : '<small class="pt-empty">还没有零食</small>';
    html += '</div><h3 class="pt-h">食物</h3><div class="pt-chips">';
    var foods = P.config.foods.filter(function (x) { return st.items.food[x.id] > 0; });
    html += foods.length ? foods.map(function (x) { return '<span class="pt-chip"><img src="' + itemImg('food', x.id) + '" alt=""><span>' + esc(x.name) + ' ×' + st.items.food[x.id] + '</span></span>'; }).join('') : '<small class="pt-empty">去商店买一点吧</small>';
    var SH = P.config.shards || {};
    html += '</div><h3 class="pt-h">' + esc(SH.name || '彩虹碎片') + ' <small>' + (SH.eggCost || 300) + ' 个换一个彩虹奶蛋，在「扭蛋」页换</small></h3><div class="pt-chips"><span class="pt-chip"><img src="' + P.img('shard.webp') + '" alt=""><span>×' + P.shards() + '</span></span>';
    return html + '</div>';
  }
  function viewOdds() {
    var cfg = P.config, G = cfg.gacha, C = cfg.colors || {}, CG = C.gacha || {}, html = '<button type="button" class="pt-backlink" data-act="back">‹ 返回</button><h3 class="pt-h">扭蛋概率（每一抽）</h3><table class="pt-odds"><tbody>';
    var groups = [['pet', '宠物'], ['toy', '宠物玩具'], ['snack', '宠物零食']];
    groups.forEach(function (gp) {
      G.odds.filter(function (e) { return e.kind === gp[0]; }).forEach(function (e) {
        var name = gp[0] === 'pet' ? P.species(e.id).name + (P.species(e.id).rare ? '（稀有）' : '') : gp[0] === 'toy' ? P.toy(e.id).name : P.snack(e.id).name;
        html += '<tr><td>' + gp[1] + '</td><td>' + esc(name) + '</td><td>' + pct(e.p) + '</td></tr>';
      });
    });
    var petSum = 0, rareSum = 0;
    G.odds.forEach(function (e) { if (e.kind === 'pet') { petSum += e.p; if (P.species(e.id).rare) rareSum += e.p; } });
    html += '</tbody></table><ul class="pt-rules">' +
      '<li>每一抽出宠物的基础概率 ' + pct(petSum) + '，其中稀有宠物 ' + pct(rareSum) + '。</li>' +
      '<li>保底：连续 ' + (G.pityPet || 10) + ' 抽里一定出一只宠物；连续 ' + (G.pityRare || 60) + ' 抽里一定出一只稀有宠物。保底计数不会因为换日清零。保底触发时，在宠物（或稀有宠物）里按上表比例抽取。</li>' +
      '<li>抽到宠物时的颜色：异色 ' + pct(CG.shiny || 0) + '（' + NC.ids('shiny').length + ' 种颜色随机一种）、炫彩 ' + pct(CG.prism || 0) + '（' + NC.ids('prism').length + ' 种随机一种）、彩虹 ' + pct(CG.rainbow || 0) + '，其余是原色。保底出的宠物也按这个比例掷颜色。</li>' +
      '<li>单抽 ' + G.single + ' 奶糖，十连 ' + G.ten + ' 奶糖；每天最多开 ' + (G.dailyCap || 100) + ' 个（北京时间换日）。' + (cfg.newbieFreeTen ? '新手可以免费十连一次。' : '') + '</li>' +
      '<li>抽到已经拥有的宠物：亲密度 +' + (cfg.duplicateBond || 5) + '；亲密度满级后换成彩虹碎片（普通宠物 ' + ((cfg.shards || {}).normal || 10) + ' 个、稀有 ' + ((cfg.shards || {}).rare || 25) + ' 个，抽到异色及以上翻倍），' + ((cfg.shards || {}).eggCost || 300) + ' 个碎片换一个彩虹奶蛋（孵出来一定是彩虹宠物）。如果是没收集过的颜色，还会收进背包和图鉴（比现在穿的颜色更高级就自动换上）。同一品种的不同颜色共用亲密度。</li>' +
      (C.noPicky ? '<li>穿着异色、炫彩、彩虹的宠物不挑食：自己的食物吃完了，会吃“物品”里别的宠物粮。</li>' : '');
    var E = cfg.egg;
    if (E) html += '<li>奶蛋可以留着当宠物，也可以孵化（' + (E.hatchHours || 12) + ' 小时，孵蛋窝最多同时 ' + (E.maxIncubating || 3) + ' 个）。抽到重复的奶蛋会多一个蛋，不加亲密度。</li>' +
      '<li>孵出哪种宠物（不会是奶蛋）：' + E.hatch.map(function (h) { return P.species(h.id).name + ' ' + pct(h.p); }).join('，') + '。</li>' +
      '<li>孵出来的颜色跟着蛋走：原色蛋孵出原色，异色蛋孵出同一种异色，炫彩蛋孵出同一种炫彩（' + pct(E.prismToRainbow || 0) + ' 是彩虹），彩虹蛋一定孵出彩虹。结果在开始孵化时就决定。</li>';
    return html + '<li>奶糖只用于宠物扭蛋。</li></ul>';
  }
  function viewLog() {
    var st = P.state(), html = '<button type="button" class="pt-backlink" data-act="back">‹ 返回</button><h3 class="pt-h">最近 ' + st.gacha.log.length + ' 次扭蛋（共开过 ' + st.gacha.total + ' 个）</h3><ul class="pt-log">';
    st.gacha.log.slice().reverse().forEach(function (r) {
      var t = r.k === 'pet' ? tierOf(r.c) : 'base';
      var name = r.k === 'pet' ? P.species(r.id).name + (t !== 'base' ? '（' + NC.tierName(t) + (t === 'rainbow' ? '' : ' · ' + cname(r.c)) + '）' : '') : r.k === 'toy' ? P.toy(r.id).name : P.snack(r.id).name;
      var d = new Date(r.t);
      html += '<li class="' + (r.k === 'pet' ? 'pet t-' + t : '') + '"><span>' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + (r.f ? ' · 新手' : '') + '</span><b>' + esc(name) + '</b></li>';
    });
    return html + '</ul>';
  }

  // ------------------------------------------------------------ 操作
  function onClick(e) {
    if (e.target === ui.back) { close(); return; }
    if (e.target.closest('.pt-x')) { close(); return; }
    var t = e.target.closest('[data-tab]');
    if (t && ui.tabs.contains(t)) { tab = t.dataset.tab; view = ''; picking = ''; hatchAsk = false; render(); ui.body.scrollTop = 0; return; }
    var a = e.target.closest('[data-act]'); if (!a || a.disabled) return;
    var act = a.dataset.act, id = a.dataset.id, r;
    if (act === 'back') { view = ''; render(); return; }
    if (act === 'arrange') {
      if (!P.state().home.length) { SFX.no(); toast('先放一只宠物到小窝'); return; }
      close(); P.arrange(true); ui.arrange.hidden = false; return;
    }
    if (act === 'arrangedone') { P.arrange(false); ui.arrange.hidden = true; SFX.ok(); toast('位置记好啦'); return; }
    if (act === 'arrangereset') { P.resetPlace(); SFX.ok(); toast('放回默认位置了'); return; }
    if (act === 'gotab') { tab = a.dataset.v; view = ''; picking = ''; render(); ui.body.scrollTop = 0; return; }
    if (act === 'godex') { tab = 'dex'; view = ''; picking = ''; dexSp = id; dexColor = ''; render(); ui.body.scrollTop = 0; return; }
    if (act === 'dexsp') { dexSp = id; dexColor = ''; render(); return; }
    if (act === 'dexpick') {
      dexColor = a.dataset.v;
      P.seeColor(dexSp, dexColor);   // 去掉新颜色的小红点（没有红点时什么也不做）
      render();
      var vw = ui.body.querySelector('.pt-dexview'); if (vw && vw.getBoundingClientRect().top < ui.body.getBoundingClientRect().top) vw.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (act === 'odds' || act === 'log') { view = act; render(); ui.body.scrollTop = 0; return; }
    if (act === 'candyshop') { if (window.__NAIWA_WEB_EDITION__) { if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open('candy'); return; } if (window.NaiwaShop && NaiwaShop.provider() !== 'none') { close(); NaiwaShop.open('candy'); } else toast('小铺暂时没开'); return; }
    if (act === 'pull') { doPull(+a.dataset.n, a.dataset.free === '1'); return; }
    if (act === 'openall') { openAll(); return; }
    if (act === 'done') { finishReveal(); return; }
    if (act === 'cap') { openCap(+a.dataset.i); return; }
    if (act === 'shardx') {
      r = P.exchangeShards();
      if (r.ok) { SFX.rainbow(); toast('换到一个彩虹奶蛋！在「宠物」页的奶蛋卡片上可以孵化，一定孵出彩虹宠物'); }
      else { SFX.no(); toast(r.reason === 'shards' ? '还差 ' + r.need + ' 个碎片' : '没有换成，稍后再试'); }
      render(); return;
    }
    if (act === 'daily') { r = P.claimDaily(); if (r.ok) { SFX.ok(); toast('奶糖 +' + r.amount); } render(); return; }
    if (act === 'home') {
      r = P.toggleHome(id);
      if (!r.ok) { SFX.no(); toast(r.reason === 'max' ? '主界面最多放 ' + (P.config.maxHome || 2) + ' 只，先收回一只吧' : r.reason === 'conflict' && r.pair ? P.species(r.pair[0]).name + '怕' + P.species(r.pair[1]).name + '，不能放在一起' : '没有成功，稍后再试'); }
      else SFX.ok();
      render(); return;
    }
    if (act === 'feed') {
      r = P.fillBowl(id);
      if (r.ok) { SFX.ok(); toast(r.other ? '它不挑食，倒了一盆' + P.food(r.food).name + '，能吃 ' + (P.config.bowlHours || 6) + ' 小时' : '倒满一盆，能吃 ' + (P.config.bowlHours || 6) + ' 小时'); }
      else if (r.reason === 'full') toast('盆里还有 ' + dur(r.left) + '，吃到一半以下再添');
      else if (r.reason === 'nofood') {
        var f = P.food(r.food), b = P.buyFood(r.food, 1);
        if (b.ok) { r = P.fillBowl(id); if (r.ok) { SFX.ok(); toast('买了一份' + f.name + '（' + b.price + ' 饼干）并倒满了'); } }
        else { SFX.no(); toast(b.reason === 'cookies' ? '饼干不够，' + f.name + '要 ' + f.cookies + ' 饼干' : '没有买成，稍后再试'); }
      }
      render(); return;
    }
    if (act === 'snackpick') { picking = picking === id ? '' : id; render(); return; }
    if (act === 'snack') {
      r = P.feedSnack(id, a.dataset.v);
      if (r.ok) { SFX.ok(); toast(r.bond && r.bond.after > r.bond.before ? '亲密度升到 ' + r.bond.after + ' 级啦！' : '吃得好开心'); picking = ''; }
      render(); return;
    }
    if (act === 'skin') {
      r = P.setSkin(id, a.dataset.v);
      if (r.ok) { var tt = tierOf(a.dataset.v); if (tt === 'rainbow') SFX.rainbow(); else if (tt === 'prism') SFX.prism(); else SFX.ok(); toast(P.species(id).name + '换上了' + (tt === 'base' ? '原色' : cname(a.dataset.v)) + (P.state().home.indexOf(id) >= 0 ? '' : '（放到小窝就能看到）')); }
      render(); return;
    }
    if (act === 'hatchask') { hatchAsk = true; render(); return; }
    if (act === 'hatchno') { hatchAsk = false; render(); return; }
    if (act === 'hatchgo') {
      hatchAsk = false;
      r = P.hatchEgg(a.dataset.v);
      if (r.ok) { SFX.ok(); toast('放进孵蛋窝啦，' + (P.config.egg.hatchHours || 12) + ' 小时后到“物品”页看看' + (r.left ? '' : '（奶蛋都孵掉了）')); }
      else { SFX.no(); toast(r.reason === 'full' ? '孵蛋窝满了，等孵出来再放' : '没有成功，稍后再试'); }
      render(); return;
    }
    if (act === 'buy') {
      r = P.buyFood(id, +a.dataset.n);
      if (r.ok) { SFX.ok(); toast('买好啦：' + P.food(id).name + ' ×' + r.qty); } else { SFX.no(); toast(r.reason === 'cookies' ? '饼干不够' : r.reason === 'locked' ? '还没有这只宠物' : '没有买成，稍后再试'); }
      render(); return;
    }
    if (act === 'toy') { var st = P.state(); P.setToy(st.toyOut === id ? '' : id); render(); return; }
    if (act === 'claim') { r = P.claimEgg(id); if (r.ok) { r.result.eggColor = r.eggColor; P.face(r.result.id, r.result.color, 192); showReveal([r.result], true); } render(); return; }
  }

  // ------------------------------------------------------------ 扭蛋动画
  var rv = { results: [], opened: 0 };
  function doPull(n, free) {
    if (busy) return;
    var r = P.pull(n, free);
    if (!r.ok) {
      SFX.no();
      if (r.reason === 'candy') {
        if (window.__NAIWA_WEB_EDITION__) {
          toast('奶糖不够（还差 ' + r.need + ' 个），可在 233 获取');
          if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open('candy');
        } else {
          toast('奶糖不够，还差 ' + r.need + '，可以去小铺买');
        }
      }
      else if (r.reason === 'cap') toast('今天的扭蛋开完啦（每天 ' + (P.config.gacha.dailyCap || 100) + ' 个），明天再来');
      else toast('没有成功，奶糖没有扣');
      return;
    }
    // 先把抽到的宠物头像换好色（开蛋动画要一秒多，打开时一般已经好了）
    r.results.forEach(function (x) { if (x.kind === 'pet') P.face(x.id, x.color, 192); });
    showReveal(r.results, false);
  }
  // 扭蛋壳颜色：彩虹金壳（会流彩光）、炫彩和异色紫壳、稀有金壳、普通粉壳
  function capColor(res) {
    if (res.kind === 'pet') return res.tier === 'rainbow' ? 'gold' : res.tier !== 'base' ? 'purple' : res.rare ? 'gold' : 'pink';
    return res.kind === 'toy' ? 'blue' : res.id === 'lolly' ? 'yellow' : 'mint';
  }
  function showReveal(results, fromEgg) {
    busy = true;
    rv = { results: results, opened: 0, egg: fromEgg };
    var reduced = H && H.reduced();
    ui.reveal.hidden = false;
    ui.reveal.classList.toggle('egg', !!fromEgg);
    ui.reveal.classList.toggle('one', results.length === 1);
    ui.reveal.querySelector('[data-act="done"]').disabled = true;
    ui.reveal.querySelector('[data-act="openall"]').hidden = results.length === 1;
    ui.reveal.querySelector('.pt-rhint').textContent = fromEgg ? '点一下奶蛋，看看是谁' : results.length > 1 ? '点扭蛋一个个打开，或者全部打开' : '点一下扭蛋打开';
    var delay = fromEgg || reduced ? 0.15 : 1.0;
    ui.tray.innerHTML = results.map(function (res, i) {
      var c = fromEgg ? '' : capColor(res);
      return '<button type="button" class="pt-cap' + (fromEgg ? ' egg' : ' c-' + c) + (res.kind === 'pet' && res.tier && res.tier !== 'base' ? ' k-' + res.tier : '') + '" data-act="cap" data-i="' + i + '" style="--d:' + (delay + i * 0.11).toFixed(2) + 's" aria-label="打开第 ' + (i + 1) + ' 个">' +
        '<span class="pt-art">' + (fromEgg ? '<img class="pt-egg" src="' + P.face('egg', res.eggColor || 'base', 192) + '" alt="">' : '<img class="pt-cb" src="' + P.img('cap-bottom.webp') + '" alt=""><img class="pt-ct" src="' + P.img('cap-top-' + c + '.webp') + '" alt="">') + '</span>' +
        '<span class="pt-res"></span></button>';
    }).join('');
    ui.reveal.classList.remove('go'); void ui.reveal.offsetWidth; ui.reveal.classList.add('go');
    if (reduced) ui.reveal.classList.add('still'); else ui.reveal.classList.remove('still');
    if (!fromEgg && !reduced) SFX.crank();
    results.forEach(function (res, i) { setTimeout(function () { if (!ui.reveal.hidden) SFX.drop(i); }, (delay + i * 0.11) * 1000); });
    var first = ui.tray.querySelector('.pt-cap'); if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, (delay + 0.2) * 1000);
  }
  function openCap(i) {
    var el = ui.tray.querySelector('[data-i="' + i + '"]'); if (!el || el.classList.contains('open')) return;
    var res = rv.results[i];
    el.classList.add('open');
    var pet = res.kind === 'pet', t = pet ? res.tier || 'base' : 'base';
    var art = pet ? pv(res.id, res.color, 192) : '<img src="' + itemImg(res.kind, res.id) + '" alt="">';
    var tags = '';
    if (res.isNew) tags += '<em class="new">NEW</em>';
    if (t !== 'base') tags += '<em class="sh t-' + t + '" style="--sw:' + NC.swatch(res.color) + '">' + esc(t === 'rainbow' ? '彩虹' : NC.tierName(t)) + '</em>';
    else if (res.rare) tags += '<em class="rare">稀有</em>';
    var cn = t === 'base' ? '' : t === 'rainbow' ? '彩虹' : cname(res.color);
    var note = res.isNew ? '新伙伴！' + (t !== 'base' && t !== 'rainbow' ? '（' + cn + '）' : '') :
      (res.colorNew ? '新颜色：' + cn + (res.equipped ? '，已换上' : '') + ' · ' : '') +
      (res.eggPlus ? '奶蛋 +1（这种共 ' + res.eggs + ' 个）' : res.shards ? '亲密度满啦 · 彩虹碎片 +' + res.shards : res.bond ? (res.bond.after > res.bond.before ? '亲密度升到 ' + res.bond.after + ' 级' : '亲密度 +' + (P.config.duplicateBond || 5)) : res.convert ? '换成 ' + res.convert.name + ' ×' + res.convert.count : '');
    el.querySelector('.pt-res').innerHTML = art + '<b>' + esc(res.name) + '</b>' + tags + (note ? '<small>' + esc(note) + '</small>' : '');
    el.setAttribute('aria-label', res.name + (t !== 'base' ? '，' + NC.tierName(t) + (t === 'rainbow' ? '' : ' ' + cn) : res.rare ? '，稀有' : '') + (note ? '，' + note : ''));
    el.classList.toggle('pet', pet); el.classList.toggle('rare', !!res.rare); el.classList.toggle('shiny', t !== 'base');
    ['shiny', 'prism', 'rainbow'].forEach(function (k) { el.classList.toggle('t-' + k, t === k); });
    if (t === 'rainbow') SFX.rainbow(); else if (t === 'prism') SFX.prism(); else if (t === 'shiny') SFX.shiny(); else if (res.rare) SFX.rare(); else SFX.pop();
    try { H && H.vibrate(t === 'rainbow' ? [40, 60, 40, 60, 80] : pet ? 30 : 8); } catch (e) {}
    rv.opened++;
    if (rv.opened >= rv.results.length) {
      var done = ui.reveal.querySelector('[data-act="done"]');
      done.disabled = false;
      ui.reveal.querySelector('[data-act="openall"]').hidden = true;
      ui.reveal.querySelector('.pt-rhint').textContent = newPetNote();
      setTimeout(function () { if (!ui.reveal.hidden) done.focus({ preventScroll: true }); }, 300);
    }
  }
  function openAll() {
    var k = 0;
    rv.results.forEach(function (r, i) {
      var el = ui.tray.querySelector('[data-i="' + i + '"]');
      if (el && !el.classList.contains('open')) { setTimeout(function () { openCap(i); }, k * 140); k++; }
    });
  }
  // 新伙伴住哪儿：主界面有空位就自动住进小窝，满了（或奶鼠遇上奶猫）就先在宠物小屋休息
  function newPetNote() {
    var fresh = rv.results.filter(function (r) { return r.kind === 'pet' && r.isNew; });
    if (!fresh.length) return '';
    var home = P.state().home, inRoom = [], resting = [];
    fresh.forEach(function (r) { (home.indexOf(r.id) >= 0 ? inRoom : resting).push(r.name); });
    var bits = [];
    if (inRoom.length) bits.push(inRoom.join('、') + ' 住进小窝啦');
    if (resting.length) bits.push(resting.join('、') + ' 先在宠物小屋休息，可以在“宠物”页放到小窝');
    return bits.join('；');
  }
  function finishReveal() {
    if (rv.opened < rv.results.length) { openAll(); return; }
    ui.reveal.hidden = true; busy = false;
    var note = newPetNote();
    if (note) toast(note);
    render();
  }

  function boot() {
    if (!window.NaiwaHost || !window.NaiwaPets) return;
    P = window.NaiwaPets;
    window.NaiwaHost.when(function (host) { H = host; if (!build()) { var n = 0, iv = setInterval(function () { if (build() || ++n > 40) clearInterval(iv); }, 250); } });
  }
  window.NaiwaPetsUI = { version: '1.1.0', open: function (t, id) { open(t, id); }, close: function () { close(); } };
  boot();
})();
