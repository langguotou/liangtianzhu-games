/* 奶蛙小窝 · 主页界面 NaiwaHomeHud 0.3（0.10.150）
 *
 * 0.2（0.10.149）回到了最早的白卡片布局。用户看过后又定了几处：
 *   · 0.10.148 左下角的“逗一逗”好：点一下放个屁、奶油派、小水枪像扇子一样弹出来；学说话单独在右下；
 *   · 顶上那行台词改回“上一版那种”：跟着奶蛙头的对白气泡；
 *   · 饱食、清洁、心情用圈圈（顶部纸面里三个圆形仪表），配合现在这套简单的白色界面；
 *   · 货币去掉加号，星砂换蓝色（图片在 hand/i-gem.webp），奶蛙描边去掉（char-ink 不再加载）。
 * 这里负责：顶部纸面垫底并量高度（--nw-head，只算顶栏 + 状态圈）、页签标记（nw-tab-*）、逗一逗玩具盒、台词跟着头。
 * 所有按钮、数据和点击都是游戏原来的。网址加 ?hud=old 关掉这一层。
 */
(function () {
  'use strict';
  if (window.NaiwaHomeHud) return;
  if (/[?&]hud=old\b/.test(location.search)) { window.NaiwaHomeHud = { version: '0.9.0', off: true }; return; }
  var root = document.documentElement, bg = null, lastH = -1, headPx = 130, tick = 0, tab = 'companion';
  var H = null, A = null, T = null, V3 = null, headBone = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function shown(el) {
    if (!el) return false;
    var cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getBoundingClientRect().height > 0;
  }

  // ------------------------------------------------------------ 顶部纸面：垫底 + 量高度
  // 0.10.203 顶上的货币数字变长（9010、1500…再加星钻）时会压到左边的三个状态圈：量一下，一档档收紧（nw-cur-1 ~ 3，样式在 economy.css）
  function fitTop() {
    var root = document.documentElement, care = document.querySelector('.care-status'), tools = document.querySelector('.top-tools');
    if (!care || !tools || !care.offsetParent || !tools.offsetParent) return;
    var first = [].filter.call(tools.children, function (c) { return c.offsetParent; })[0]; if (!first) return;
    function overlap() { return first.getBoundingClientRect().left < care.getBoundingClientRect().right + 6; }
    var lv = 0;
    root.classList.remove('nw-cur-1', 'nw-cur-2', 'nw-cur-3');
    while (overlap() && lv < 3) { lv++; root.classList.add('nw-cur-' + lv); }
  }  function headPaper() {
    var app = $('#app'), st = $('#stage'), cv = $('#scene'); if (!app || !st) return;
    if (!bg || !bg.parentNode) {
      // 垫在舞台里（画布后面），等级卡同在舞台里才能浮在纸面上；舞台铺满全屏，坐标和 #app 一样
      bg = document.createElement('div'); bg.className = 'nw-headbg'; bg.setAttribute('aria-hidden', 'true');
      if (cv && cv.parentNode === st) st.insertBefore(bg, cv.nextSibling); else st.insertBefore(bg, st.firstChild);
    }
    var top = app.getBoundingClientRect().top, bottom = 0;
    // 0.10.160：状态在第一行，好感卡在第二行；洗澡时好感卡是藏起来的，不算它
    var list = st.classList.contains('bp-bath') ? ['.topbar', '.care-status'] : ['.topbar', '.care-status', '.friend-chip'];
    list.forEach(function (q) {
      var el = $(q); if (!shown(el)) return;
      bottom = Math.max(bottom, el.getBoundingClientRect().bottom - top);
    });
    if (!bottom) return;
    var h = Math.round(bottom + 8);
    if (h !== lastH) { lastH = headPx = h; root.style.setProperty('--nw-head', h + 'px'); }
    // 好感卡里的进度条：从“0 / 30 · 0%”这行字里取百分比
    var fv = $('#friendValue'), chip = $('.friend-chip');
    if (fv && chip) {
      var m = /(\d+(?:\.\d+)?)\s*%/.exec(fv.textContent || ''), pc = m ? Math.max(0, Math.min(100, +m[1])) : 0;
      if (chip.__nwPc !== pc) { chip.__nwPc = pc; chip.style.setProperty('--nw-aff', pc + '%'); }
    }
  }

  // ------------------------------------------------------------ 当前页签
  // 0.10.156：底部那句“摸摸头 · 戳戳圆肚子”只在刚回到陪伴页时显示 6 秒，然后淡出（玩过的人不需要一直看到）
  var hintTimer = 0, hintShown = false;
  function showHint() {
    root.classList.add('nw-hint-on');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { root.classList.remove('nw-hint-on'); }, 6000);
  }
  function syncTab() {
    var b = $('.bottom-nav [data-tab].selected'), t = b ? b.dataset.tab : 'companion';
    if (t !== tab) { root.classList.remove('nw-tab-' + tab); tab = t; if (t === 'companion') showHint(); }
    root.classList.add('nw-tab-' + tab);
  }
  // 0.10.158：页签一变就马上同步（原来只靠每 20 帧查一次，手机卡的时候“逗一逗”会在喂食页上多留一会儿）
  var navWatch = null;
  function watchNav() {
    var nav = $('.bottom-nav');
    if (!nav || navWatch || !window.MutationObserver) return;
    navWatch = new MutationObserver(syncTab);
    navWatch.observe(nav, { attributes: true, attributeFilter: ['class'], subtree: true });
    nav.addEventListener('click', function () { setTimeout(syncTab, 0); setTimeout(syncTab, 120); }, true);
  }
  // 刚打开游戏时先有欢迎页，所以第一次的 6 秒从玩家第一次点屏幕（进入小窝）算起
  document.addEventListener('pointerdown', function first() {
    document.removeEventListener('pointerdown', first, true);
    hintShown = true;
    setTimeout(function () { if (tab === 'companion') showHint(); }, 300);
  }, true);

  // ------------------------------------------------------------ 逗一逗（0.10.156）：右下角一个圆钮，点开后学说话、放个屁、奶油派、小水枪从它身上弹出来，排成两行两列。
  // 学说话也收了进来：底部只剩这一个圆钮，左边整个空出来；正在听的时候圆钮外面会有一圈绿色提示，“我在听…”条照常出现。
  function toybox() {
    var tray = $('.talk-tray'); if (!tray) return;
    tray.classList.add('nw-toybox');
    var mic = tray.querySelector('.talk-btn[data-talk="mic"]');
    tray.classList.toggle('nw-mic-on', !!(mic && mic.classList.contains('on')));
    if (tray.querySelector('.nw-toy')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'nw-toy'; b.setAttribute('aria-label', '逗一逗：学说话、放个屁、奶油派、小水枪'); b.setAttribute('aria-expanded', 'false');
    // 0.10.151：不用手绘图，简洁的奶黄圆钮 + 细线笑脸；打开时笑脸转成关闭的叉
    // 0.10.157：做成和别处一样的白色小胶囊——左边一个奶黄圆点里是笑脸（打开时转成叉），右边写“逗一逗”
    // 0.10.160：图标从笑脸换成拨浪鼓（逗小孩的小玩具：圆鼓面、两颗甩起来的小珠子、一根手柄），鼓面是实心奶白，更像一个“东西”
    b.innerHTML = '<i class="nw-toy-ic"><svg class="nw-toy-face" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.2V21"/><path d="M6.3 9.2 3.6 11.4M17.7 9.2l2.7 2.2"/>' +
      '<circle cx="3.3" cy="12.2" r="1.25" fill="currentColor"/><circle cx="20.7" cy="12.2" r="1.25" fill="currentColor"/>' +
      '<circle cx="12" cy="9" r="6" fill="#fffaf0"/><path d="M9.6 9.8c1.3 1.4 3.5 1.4 4.800 0"/><path d="M9.800 7.400h.010M14.200 7.400h.010"/></svg>' +
      '<svg class="nw-toy-x" viewBox="0 0 24 24" aria-hidden="true"><path d="m7.5 7.5 9 9M16.5 7.5l-9 9"/></svg></i><span>逗一逗</span>';
    b.addEventListener('click', function (e) { e.stopPropagation(); setOpen(!tray.classList.contains('nw-open')); });
    tray.appendChild(b);
    tray.addEventListener('click', function (e) {
      var t = e.target.closest('.talk-btn');
      if (t) setTimeout(function () { setOpen(false); }, 260);
    });
    document.addEventListener('pointerdown', function (e) { if (tray.classList.contains('nw-open') && !e.target.closest('.talk-tray')) setOpen(false); }, true);
    function setOpen(on) {
      tray.classList.toggle('nw-open', on);
      root.classList.toggle('nw-toy-open', on);
      b.setAttribute('aria-expanded', String(on));
    }
  }

  // ------------------------------------------------------------ 0.10.158 “更多”有时点不开
  // 原因：游戏只在奶蛙空闲时才允许打开“更多”（它正在做动作、被逗、说话、互动时，点击被直接忽略，也没有提示）。
  // 这里只对“点了更多”这一下放宽：游戏不同意时也让面板打开（不暂停游戏，关闭时游戏那边本来就什么都不用做）；有别的弹出页开着时除外。
  function softMore() {
    var host = window.__NAIWA_TREEHOLE_HOST__;
    if (!host || host.__nwSoft || typeof host.open !== 'function') return;
    host.__nwSoft = true;
    var orig = host.open, want = false;
    host.open = function () {
      // 0.10.159：点“更多”时不再让游戏暂停（暂停和恢复会让画面顿一下），菜单只是盖在上面；别的入口照旧走游戏原来的规矩
      if (want) { var sb = document.getElementById('sheetBackdrop'); return !document.hidden && (!sb || sb.hidden); }
      try { return orig.apply(this, arguments); } catch (e) { return false; }
    };
    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#homeMore')) { want = true; setTimeout(function () { want = false; }, 0); }
    }, true);
  }

  // ------------------------------------------------------------ 0.10.158 底栏五个图标重新画（同一套：橄榄绿圆头描边 + 一块柔和的底色）
  var NAV_ICON = {
    companion: '<path d="M16 26.2C9.2 21.4 5 17.5 5 12.7 5 9.5 7.5 7 10.6 7c2.200 0 4.100 1.200 5.400 3 1.300-1.800 3.200-3 5.400-3C24.500 7 27 9.500 27 12.700c0 4.800-4.200 8.700-11 13.500z" fill="#f7b9ac"/><path d="M9.300 12.400c.1-1.500 1.100-2.500 2.400-2.700" stroke="#fff" stroke-width="1.700"/>',
    feed: '<path d="M8.300 15c.6-3.500 3.700-5.500 7.700-5.500s7.100 2 7.700 5.500" fill="#fff"/><path d="M4.800 15h22.400c0 6.200-4.600 10.600-11.200 10.600S4.800 21.200 4.800 15z" fill="#f8d98a"/><path d="M12.800 3.600c-1 1.300 1 2.200 0 3.600M19.200 3.600c-1 1.300 1 2.200 0 3.600"/>',
    bath: '<circle cx="11" cy="10.800" r="2.700" fill="#fff"/><circle cx="16.800" cy="8.300" r="2" fill="#fff"/><circle cx="21" cy="11.800" r="1.500" fill="#fff"/><path d="M4.500 15.500h23v2.300c0 4.300-3.400 7.700-7.700 7.700h-7.600c-4.300 0-7.700-3.400-7.700-7.700z" fill="#bfe1f3"/><path d="M9.500 25.200 8.300 27.500M22.500 25.200l1.200 2.300"/>',
    play: '<path d="M9.700 10.500h12.600c3.500 0 5.800 2.600 6.300 6.500l.6 4.300c.3 2.300-2.200 3.700-3.900 2.200l-3.100-2.700H9.800l-3.100 2.700c-1.700 1.500-4.200.1-3.900-2.200l.6-4.300c.5-3.900 2.800-6.500 6.300-6.500z" fill="#c9ead9"/><path d="M10.200 14.300v4.200M8.100 16.400h4.200"/><circle cx="20.800" cy="15" r="1.150" fill="#4f6a45" stroke="none"/><circle cx="23.700" cy="17.800" r="1.150" fill="#4f6a45" stroke="none"/>',
    home: '<path d="M7.800 14.200V26h16.400V14.200L16 7z" fill="#fbe7b8"/><path d="M13.400 26v-6.300c0-.7.500-1.200 1.200-1.200h2.800c.7 0 1.200.5 1.200 1.200V26" fill="#f1b48e"/><path d="M4.500 15.200 16 5.300l11.500 9.900" fill="none"/>'
  };
  function navIcons() {
    var nav = $('.bottom-nav'); if (!nav) return;
    Object.keys(NAV_ICON).forEach(function (t) {
      var holder = nav.querySelector('[data-tab="' + t + '"] .nav-icon');
      if (!holder || holder.querySelector('.nw-nav-svg')) return;
      holder.insertAdjacentHTML('beforeend', '<svg class="nw-nav-svg" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="#4f6a45" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + NAV_ICON[t] + '</svg>');
    });
  }

  // ------------------------------------------------------------ 0.10.157 设置：并进右侧那条胶囊的最下面（点它就是点原来顶栏的设置钮）
  function sideSettings() {
    var side = $('.side-tools'), gear = $('#settings');
    if (!side || !gear || side.querySelector('.nw-set')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'round-tool nw-set'; b.setAttribute('aria-label', '设置：画质、声音');
    var icon = gear.querySelector('svg');
    if (icon) b.appendChild(icon.cloneNode(true));
    var s = document.createElement('span'); s.textContent = '设置'; b.appendChild(s);
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); gear.click(); });
    side.appendChild(b);
  }

  // ------------------------------------------------------------ 0.10.152 房间风格：“更多”里加一个入口，选简约 / 绘本
  var THEME_INFO = [
    { id: 'cozy', name: '暖阳小窝', desc: '有阳光和影子的立体小屋，圆润的家具', sw: ['#d3e8da', '#f8f3e9', '#e6bd8a', '#f5c5ad'] },
    { id: 'simple', name: '简约小窝', desc: '奶油墙、木地板、柔和的家具', sw: ['#f1e3cf', '#cddbbd', '#e0c49c', '#f2c7b1'] },
    { id: 'storybook', name: '绘本小窝', desc: '原来的手绘房间，花纹和描边更热闹', sw: ['#fbe6c8', '#f7c9b5', '#c4e6fa', '#93dcc2'] }
  ];
  // 0.10.189 心愿收进“更多”（放第一个，原按钮、监听和小红点都不变）；星河巡礼入口去掉（奖品并进流星祈福的 SSR）
  function moreJournal() {
    var grid = $('#homeMorePanel .nw-menu-grid'), j = document.getElementById('journal');
    var more = document.getElementById('homeMore');
    if (j && more) { var dot = document.getElementById('rewardDot'), on = !!(dot && !dot.hidden); more.classList.toggle('nw-more-dot', on); }
    if (!grid || !j || j.parentNode === grid) return;
    grid.insertBefore(j, grid.firstChild);
    if (!j.dataset.nwMore) {
      j.dataset.nwMore = '1';
      j.addEventListener('click', function () { setTimeout(function () { var c = $('#homeMorePanel .nw-menu-close'), p = document.getElementById('homeMorePanel'); if (c && p && !p.hidden) c.click(); }, 0); });
    }
  }
  // 0.10.201 小铺收进“更多”（排在心愿后面；原按钮、监听、小红点、隐藏状态都不变，右侧胶囊那个位置给了“世界”）
  //   小铺有红点时“更多”也带红点；点小铺先打开小铺，再把“更多”面板收起来
  function moreShop() {
    var grid = $('#homeMorePanel .nw-menu-grid'), b = document.getElementById('shopEntry');
    var more = document.getElementById('homeMore');
    if (b && more) {
      var d = b.querySelector('.shop-dot'), jd = document.getElementById('rewardDot');
      more.classList.toggle('nw-more-dot', !!(d && !d.hidden && !b.hidden) || !!(jd && !jd.hidden));
    }
    if (!grid || !b || b.parentNode === grid) return;
    var j = document.getElementById('journal');
    grid.insertBefore(b, j && j.parentNode === grid ? j.nextSibling : grid.firstChild);
    if (!b.dataset.nwMore) {
      b.dataset.nwMore = '1';
      b.addEventListener('click', function () { setTimeout(function () { var c = $('#homeMorePanel .nw-menu-close'), p = document.getElementById('homeMorePanel'); if (c && p && !p.hidden) c.click(); }, 0); });
    }
  }
  function moreTheme() {
    return;      // 0.10.165：房间只保留暖阳小窝，“房间风格”入口不再加（下面的代码留着，以后要恢复再打开）
    var grid = $('#homeMorePanel .nw-menu-grid');
    if (!grid || grid.querySelector('.nw-theme-btn') || !window.NaiwaRoom || !NaiwaRoom.theme) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'round-tool nw-theme-btn'; b.setAttribute('aria-label', '房间风格：简约或绘本');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v8.5h11V10"/><path d="M10.5 18.5v-4.5h3v4.5"/></svg><span>房间风格</span>';
    b.addEventListener('click', function () { var c = $('#homeMorePanel .nw-menu-close'); if (c) c.click(); setTimeout(openThemes, 80); });
    grid.appendChild(b);
  }
  // ------------------------------------------------------------ 台词：对白气泡跟着奶蛙的头，不压到顶部纸面
  function head() {
    if (!A || !A.model) return null;
    if (!headBone || !headBone.parent) { headBone = null; A.model.traverse(function (o) { if (!headBone && o.isBone && o.name === 'Head') headBone = o; }); }
    return headBone;
  }
  function project(obj, dy) {
    var cam = A && A.camera, cv = $('#scene'); if (!cam || !cv || !obj) return null;
    if (!V3) V3 = new T.Vector3();
    obj.getWorldPosition(V3); V3.y += dy;
    V3.project(cam);
    if (V3.z > 1 || V3.z < -1) return null;
    var r = cv.getBoundingClientRect();
    return [r.left + (V3.x * 0.5 + 0.5) * r.width, r.top + (-V3.y * 0.5 + 0.5) * r.height];
  }
  // 0.10.155：气泡“钉”在一个位置上，不再每一帧跟着头晃。
  // 奶蛙站着呼吸、摇晃时头只动几像素，气泡不动；它真的走开、坐下、躺下（头移动超过 HOLD 像素）或者换了一句话，气泡才挪到新位置再钉住。
  var HOLD = 42, pin = null, pinText = '', pinMode = '', pinModeAt = 0;
  function clearSpeech(sp) { sp.style.removeProperty('top'); sp.style.removeProperty('left'); sp.style.removeProperty('--nw-tail');   /* 0.10.179：清掉陪伴页跟头留下的尾巴位置（洗澡页尾巴回正中） */ sp.style.removeProperty('max-width'); sp.dataset.nwMax = ''; natW = 0; root.classList.remove('nw-speech-follow'); pin = null; pinMode = ''; gearRect = null; }

  // 0.10.176：穿典藏时，帽子、帽尖、弯月灯在屏幕上占的范围。气泡先放到它们上面，放不下就挪到旁边，不再压住帽子。
  //   只在气泡要重新定位时量一次（蒙皮网格算包围盒要逐顶点算骨骼），不是每帧都量。
  var gearRect = null, GB = null, GC = null;
  function measureGear() {
    var NC = window.NaiwaCouture, list = NC && NC.headgear ? NC.headgear() : [];
    var cam = A && A.camera, cv = $('#scene');
    if (!list.length || !cam || !cv || !T) return null;
    if (!GB) { GB = new T.Box3(); GC = new T.Vector3(); }
    var cr = cv.getBoundingClientRect(), r = null;
    function addBox(b, mw) {
      for (var i = 0; i < 8; i++) {
        GC.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
        if (mw) GC.applyMatrix4(mw);
        GC.project(cam);
        if (GC.z > 1 || GC.z < -1) continue;
        var x = cr.left + (GC.x * 0.5 + 0.5) * cr.width, y = cr.top + (-GC.y * 0.5 + 0.5) * cr.height;
        if (!r) r = { l: x, r: x, t: y, b: y };
        else { r.l = Math.min(r.l, x); r.r = Math.max(r.r, x); r.t = Math.min(r.t, y); r.b = Math.max(r.b, y); }
      }
    }
    list.forEach(function (o) {
      try {
        if (o.isSkinnedMesh) { o.computeBoundingBox(); if (o.boundingBox) addBox(o.boundingBox, o.matrixWorld); }
        else o.traverse(function (m) {
          if (!m.isMesh || !m.visible || !m.geometry) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          addBox(m.geometry.boundingBox, m.matrixWorld);
        });
      } catch (e) {}
    });
    return r;
  }

  // 0.10.176：台词说完几秒后淡出，不一直挂在那里；换了一句新话再出现。
  //   游戏每说一句（哪怕和上一句一样）都会重写 #speech 的内容，用 MutationObserver 接住，每句重新计时。
  //   只在陪伴页、喂食页淡出；洗澡等页面的台词是操作提示，照旧一直显示。
  var quietTimer = 0, speechObs = null, speechEl = null;
  function quietDelay(sp) { return Math.min(8000, 4000 + (sp.textContent || '').trim().length * 90); }
  // 0.10.177 典藏气泡皮肤（样式在 bubble-skins.css，通用组件）：穿着或试穿星月礼装时，台词气泡按配色换皮肤，
  //   脱下 / 换守夜人就回到默认气泡。皮肤属性只加在 #speech 上，换话时重新播一次 Q 弹出现。
  var SKIN_OF = { prince: 'astral-sapphire', opera: 'astral-crimson', opal: 'astral-opal' };
  function bubblePop(sp) {
    if (!sp || !sp.hasAttribute('data-bubble-skin')) return;
    sp.classList.remove('bs-pop'); void sp.offsetWidth; sp.classList.add('bs-pop');
  }
  function bubbleSkin() {
    var sp = speechEl || $('#speech'); if (!sp) return;
    var s = null; try { s = window.NaiwaCouture && NaiwaCouture.state ? NaiwaCouture.state() : null; } catch (e) {}
    var want = s && s.want === 'astral' ? SKIN_OF[s.variant] || '' : '';
    if (window.NaiwaNest && NaiwaNest.bubbleSkin) { try { want = NaiwaNest.bubbleSkin() || ''; } catch (e) {} }   // 0.10.180：小窝里选的对话气泡（默认跟随礼装配色）
    if (want === (sp.getAttribute('data-bubble-skin') || '')) return;
    if (want) { sp.setAttribute('data-bubble-skin', want); bubblePop(sp); }
    else { sp.removeAttribute('data-bubble-skin'); sp.classList.remove('bs-pop'); }
    pin = null; natW = 0;                                   // 边距变了，气泡重新量宽、重新定位
  }
  setInterval(bubbleSkin, 600);                             // 控制台或别处直接换装时也跟上（不依赖帧率）
  function speechSaid() {
    quietWait = false;
    root.classList.remove('nw-speech-quiet');
    clearTimeout(quietTimer);
    if (!speechEl || !(speechEl.textContent || '').trim()) return;
    bubblePop(speechEl);
    quietTimer = setTimeout(function () {
      if (speechBlocked()) { quietWait = true; return; }      // 加载页、欢迎弹窗还盖着：等它们走了再重新计时
      if (tab === 'companion' || tab === 'feed') root.classList.add('nw-speech-quiet');
    }, quietDelay(speechEl));
  }
  var quietWait = false;
  function speechBlocked() {
    var boot = document.getElementById('nwBoot');
    if (boot && boot.isConnected && !boot.classList.contains('is-leaving') && getComputedStyle(boot).display !== 'none') return true;
    var bs = document.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i];
      if ((b.textContent || '').indexOf('开始陪') >= 0 && b.offsetWidth > 0 && b.offsetHeight > 0) return true;
    }
    return false;
  }
  function quietResume() { if (quietWait && !speechBlocked()) { quietWait = false; speechSaid(); } }
  function speechLife() {
    var sp = $('#speech');
    if (!sp || sp === speechEl) return;
    if (speechObs) speechObs.disconnect();
    speechEl = sp;
    speechObs = new MutationObserver(speechSaid);
    speechObs.observe(sp, { childList: true, characterData: true, subtree: true });
    speechSaid();
  }
  var lastQuietTab = '';
  function quietTab() {
    // 换页：离开陪伴 / 喂食页时台词照常显示；回到陪伴 / 喂食页时重新计时，几秒后照样淡出
    if (tab === lastQuietTab) return;
    lastQuietTab = tab;
    if (tab !== 'companion' && tab !== 'feed') { clearTimeout(quietTimer); root.classList.remove('nw-speech-quiet'); }
    else speechSaid();
  }
  function follow() {
    var sp = $('#speech'), app = $('#app'); if (!sp || !app) return;
    var hb = head();
    // 陪伴页和喂食页气泡放在奶蛙头上；洗澡等页面停在上方正中（洗澡取景要量它，不能跟着镜头动）
    var mode = tab === 'companion' ? 'c' : tab === 'feed' ? 'f' : '';
    if (!hb || !mode || root.classList.contains('k-mini')) { clearSpeech(sp); return; }
    var now = project(hb, 0.95); if (!now) { clearSpeech(sp); return; }
    var text = sp.textContent || '';
    if (mode !== pinMode) { pinMode = mode; pinModeAt = performance.now(); pin = null; }
    if (mode === 'f') {
      // 0.10.160 喂食页：原来气泡不跟头，换一句话、换一次宽度就挪一下，看着像在漂。
      // 现在进喂食页后的前 0.6 秒（镜头还在动）跟着定位，之后整段喂食都钉在同一个位置，吃东西时头怎么动、话怎么换都不挪。
      if (!pin || performance.now() - pinModeAt < 600) pin = now;
    } else if (!pin || text !== pinText || Math.abs(now[0] - pin[0]) > HOLD || Math.abs(now[1] - pin[1]) > HOLD) pin = now;
    // 重新钉位置时（或衣服刚穿上 / 脱下）量一次帽子范围
    var gearN = 0; try { gearN = window.NaiwaCouture && NaiwaCouture.headgear ? NaiwaCouture.headgear().length : 0; } catch (e) {}
    if (pin === now || gearN !== gearCount) { gearCount = gearN; gearRect = gearN ? measureGear() : null; }
    pinText = text;
    var p = pin;
    var ar = app.getBoundingClientRect();
    // 判断放哪儿用气泡原本的宽度（换了一句话就去掉收窄量一次），不用收窄后的宽度，免得两种摆法来回跳
    if (text !== natText || !natW) { natText = text; sp.style.removeProperty('max-width'); sp.dataset.nwMax = ''; natW = sp.offsetWidth || 200; }
    var w = natW, h = sp.offsetHeight || 40;
    var minX = 12 + w / 2, maxX = ar.width - 74 - w / 2;         // 右边留给心愿、宠物、小铺、更多
    var topMin = headPx + 8 + h;                                 // 不压到顶部纸面
    var x = Math.max(minX, Math.min(maxX, p[0] - ar.left));
    var y = Math.max(topMin, p[1] - ar.top - 14);
    var tailX = p[0] - ar.left;
    var g = gearRect, narrow = 0;
    if (g) {
      var gl = g.l - ar.left, gr = g.r - ar.left, gt = g.t - ar.top, gb = g.b - ar.top;
      var above = Math.min(p[1] - ar.top - 14, gt - 12);         // 气泡下沿放在帽尖上面
      var roomL = gl - 8 - 12, roomR = (ar.width - 74) - (gr + 8);
      // 等级卡右边那一块（第一行状态圈下面、右侧竖栏左边）：矮屏上帽子顶到等级卡那一行时，气泡收窄换行放在这里
      var cs = $('.care-status'), fc = $('.friend-chip');
      var rowB = cs ? cs.getBoundingClientRect().bottom - ar.top : headPx;
      var chipR = fc && fc.offsetWidth ? fc.getBoundingClientRect().right - ar.left : 12;
      var bandW = (ar.width - 74) - (chipR + 8);
      if (above >= topMin) { y = above; tailX = Math.max(gl + 14, Math.min(gr - 14, p[0] - ar.left)); }
      else if (Math.max(roomL, roomR) >= Math.min(w, 150)) {
        // 上面放不下：挪到帽子旁边空得多的一侧，竖着和帽子上半截齐平，尾巴朝着帽子
        var side = roomR >= w || roomR >= roomL ? 1 : -1;
        narrow = Math.min(w, side > 0 ? roomR : roomL);
        var wn = narrow;
        x = side > 0 ? gr + 8 + wn / 2 : gl - 8 - wn / 2;
        x = Math.max(12 + wn / 2, Math.min(ar.width - 74 - wn / 2, x));
        y = Math.max(topMin, Math.min(gb, gt + (gb - gt) * 0.45 + h));
        tailX = side > 0 ? x - wn / 2 + 18 : x + wn / 2 - 18;
        w = wn;
      } else if (bandW >= 130 && above >= rowB + 8 + h) {
        narrow = Math.min(w, bandW);
        x = chipR + 8 + narrow / 2;
        x = Math.max(x, Math.min(ar.width - 74 - narrow / 2, p[0] - ar.left));
        y = above;
        tailX = Math.max(gl + 14, Math.min(gr - 14, p[0] - ar.left));
        w = narrow;
      } else { y = Math.max(topMin, above); }
    }
    // 收窄时只改最大宽度，文字自动换行；下一帧量到新的高度再对齐
    var mw = narrow ? Math.floor(narrow) + 'px' : '';
    if (sp.dataset.nwMax !== mw) {
      sp.dataset.nwMax = mw;
      if (mw) sp.style.setProperty('max-width', mw, 'important'); else sp.style.removeProperty('max-width');
    }
    root.classList.add('nw-speech-follow');
    sp.style.setProperty('left', x.toFixed(1) + 'px', 'important');
    sp.style.setProperty('top', (y - h).toFixed(1) + 'px', 'important');
    sp.style.setProperty('--nw-tail', Math.max(18, Math.min(w - 18, tailX - (x - w / 2))).toFixed(1) + 'px');
  }
  var gearCount = 0, natText = null, natW = 0;

  // ------------------------------------------------------------ 主循环：版面 1/3 秒一次，台词每帧跟头
  function loop() {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    // 0.10.186：探险、公会营地开着时主页版面看不见，不用每帧跟头、量版面（省主线程）
    if (root.classList.contains('xp-on') || root.classList.contains('gd-on')) return;
    try {
      if ((tick++ % 20) === 0) { fitTop(); headPaper(); syncTab(); watchNav(); toybox(); sideSettings(); moreTheme(); moreJournal(); moreShop(); softMore(); navIcons(); speechLife(); quietTab(); quietResume(); bubbleSkin(); }
      if (!A && H) { try { A = H.char() && H.char().runnerAssets(); if (A) T = A.THREE; } catch (e) {} }
      if (A) follow();
    } catch (e) {}
  }
  window.NaiwaHomeHud = { version: '0.8.0', refresh: function () { lastH = -1; tick = 0; } };
  root.classList.add('nw-clean');
  window.addEventListener('resize', function () { lastH = -1; pin = null; });
  if (window.NaiwaHost) NaiwaHost.when(function (host) { H = host; });
  requestAnimationFrame(loop);
})();
