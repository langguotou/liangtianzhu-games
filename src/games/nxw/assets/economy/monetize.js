/* 奶蛙小窝 0.10.207 · NaiwaMonetize：商业化界面（开箱、小铺货架、特权卡、存钱罐、成长基金、通行证、限时礼包、跑马灯、星河步尘）
 *
 * 规则都在 NaiwaEconomy；支付只走 NaiwaShop（平台桥 window.NaiwaNative → 233 平台支付）。
 * 支付成功 → NaiwaShop.deliver → NaiwaEconomy.deliver（同一交易号只发一次）→ 这里放开箱演出。
 * 不做假倒计时、不做假广播：限时礼包是真实 2 小时，跑马灯只播本机真的发生的事。
 */
(function () {
  'use strict';
  if (window.NaiwaMonetize) return;
  var E = window.NaiwaEconomy, S = window.NaiwaNestStore;
  if (!E || !S) return;
  var C = E.cfg;
  var H = function () { return window.NaiwaHost; };
  var SH = function () { return window.NaiwaShop; };
  var DEV = false;
  var esc = E.esc, ico = E.ico;
  var html = document.documentElement;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function toast(t) { var h = H(); if (h && h.toast) h.toast(t); }
  function reduced() { var h = H(); return !!(h && h.reduced && h.reduced()) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function provider() { var s = SH(); return s && s.provider ? s.provider() : 'none'; }
  function isWeb() { return !!window.__NAIWA_WEB_EDITION__; }
  function openWebPromo(scene, extra) { if (window.NaiwaWebPromo && window.NaiwaWebPromo.open) window.NaiwaWebPromo.open(scene || 'iap', extra); }
  function canBuy() { var s = SH(); if (!s) return false; var i = s.info(); return !!(i && i.iap); }
  function chime(list, vol) {
    try {
      var a = H() && H().audio && H().audio(); if (!a) return;
      list.forEach(function (f, i) { var o = a.ctx.createOscillator(), g = a.ctx.createGain(), t = a.ctx.currentTime + i * 0.08; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g); g.connect(a.out); o.start(t); o.stop(t + 0.55); });
    } catch (e) {}
  }
  function fmtLeft(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000); return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); }

  // ================================================================ 层
  var LY = null;
  function layer() {
    if (LY && LY.isConnected) return LY;
    LY = document.createElement('div'); LY.className = 'mz-layer';
    document.body.appendChild(LY);
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { LY.addEventListener(t, function (e) { if (e.target !== LY) e.stopPropagation(); }, { passive: true }); });
    return LY;
  }
  function modal(cls, inner, label) {
    var el = document.createElement('div');
    el.className = 'mz-modal ' + (cls || '');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); if (label) el.setAttribute('aria-label', label);
    el.innerHTML = inner;
    layer().appendChild(el);
    requestAnimationFrame(function () { el.classList.add('on'); });
    return el;
  }
  function shut(el, then) { if (!el || el.dataset.closing) return; el.dataset.closing = '1'; el.classList.remove('on'); el.classList.add('off'); setTimeout(function () { el.remove(); if (then) then(); }, reduced() ? 10 : 260); }
  var X_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';

  // ================================================================ 物品展示（开箱、海报、通行证共用）
  function itemView(id, n, size) {
    size = size || 56;
    var CUR = C.currency[id], art = '', name = '';
    if (CUR || id === 'cookies' || id === 'sand') { art = ico(id === 'e:blank' ? 'blank' : id, size); name = (CUR ? CUR.name : id === 'cookies' ? '暖暖金币' : '星砂'); }
    else if (id === 'pet') { art = '<img alt="" src="' + (window.NaiwaPets ? NaiwaPets.img('pet-' + n + '.webp') : '') + '">'; name = petName(n); n = 1; }
    else {
      var i = E.info(id); name = i ? i.name : id;
      art = E.art(id, size) || '';
      if (!art && i) {
        if (i.kind === 'decor' && window.NaiwaNestDecor) art = '<img alt="" src="' + NaiwaNestDecor.thumb(i.key) + '">';
        else if (i.kind === 'bubble') art = '<span class="mz-bub" data-bubble-skin="' + i.key + '">嗨～<i></i></span>';
        else if (i.kind === 'couture') art = '<span class="mz-cout">' + (window.NaiwaNest && NaiwaNest.coutureArt ? NaiwaNest.coutureArt(i.key) : '') + '</span>';
        else if (i.kind === 'stone') art = '<span class="mz-gem"></span>';
        else art = '<img alt="" src="./assets/wardrobe/gallery/' + i.key + '-front.webp">';
      }
    }
    var r = (E.info(id) || {}).rarity || (id === 'dia' || id === 'gold' ? 'SR' : 'R');
    return { art: art, name: name, n: n, r: r };
  }
  function petName(id) { try { var P = window.NaiwaPetsConfig || (window.NaiwaPets && NaiwaPets.config); var sp = P && (P.species || P.pets); if (Array.isArray(sp)) for (var i = 0; i < sp.length; i++) if (sp[i].id === id) return sp[i].name; } catch (e) {} return id === 'tea' ? '奶茶' : id; }
  function chipsOf(list) { return list.map(function (row) { var v = itemView(row[0], row[1], 34); return '<span class="mz-chip mz-r-' + v.r + '"><i>' + v.art + '</i>' + esc(v.name) + (v.n > 1 ? ' ×' + v.n : '') + '</span>'; }).join(''); }

  // ================================================================ 确认框 / 星钻不够
  function confirm(o, cb) {
    var el = modal('mz-confirm', '<section class="mz-card"><b class="mz-title">' + esc(o.title || '确认一下') + '</b><p>' + esc(o.text || '') + '</p>' +
      '<div class="mz-row"><button type="button" class="mz-btn ghost" data-k="no">' + esc(o.cancel || '取消') + '</button><button type="button" class="mz-btn gold" data-k="yes">' + esc(o.ok || '好的') + '</button></div></section>', o.title);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b && e.target !== el) return;
      var yes = b && b.dataset.k === 'yes';
      shut(el, function () { cb && cb(yes); });
    });
    $('[data-k="yes"]', el).focus();
  }
  function diaProducts() { return C.products.filter(function (p) { return p.kind === 'dia'; }); }
  function needDia(o) {
    o = o || {};
    if (isWeb()) { openWebPromo('general'); return; }
    var short = Math.max(0, o.short | 0), w = E.wallet();
    var list = diaProducts(), fit = list.filter(function (p) { return p.dia * (E.firstDouble(p) ? 2 : 1) >= short; }).slice(0, 3);
    if (!fit.length) fit = list.slice(-3);
    if (!canBuy()) { toast((o.why ? o.why + '：' : '') + '虹彩星钻不够（还差 ' + short + '）'); return; }
    var el = modal('mz-need', '<section class="mz-card"><button type="button" class="mz-x" aria-label="关闭">' + X_SVG + '</button>' +
      '<div class="mz-need-gem">' + ico('dia', 64) + '</div><b class="mz-title">虹彩星钻不够啦</b>' +
      '<p>' + esc(o.why || '') + (short ? ' 还差 <b>' + short + '</b> 星钻' : '') + '（现有 ' + w.dia + '）</p>' + (o.note ? '<small class="mz-note">' + esc(o.note) + '</small>' : '') +
      '<div class="mz-need-list">' + fit.map(function (p) { var dbl = E.firstDouble(p); return '<button type="button" class="mz-dia-tile" data-buy="' + p.id + '">' + (dbl ? '<em>首充双倍</em>' : '') + diaArt(p) + '<b>' + ico('dia', 16) + (p.dia * (dbl ? 2 : 1)) + '</b><span>' + esc(p.price) + '</span></button>'; }).join('') + '</div>' +
      '<button type="button" class="mz-btn ghost wide" data-shop="dia">去小铺看全部</button></section>', '星钻不够');
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('.mz-x')) { shut(el); return; }
      var b = e.target.closest('[data-buy]'); if (b) { shut(el); purchase(b.dataset.buy); return; }
      if (e.target.closest('[data-shop]')) { shut(el); openShop('dia'); }
    });
  }

  // ================================================================ 预览清单
  function previewList(p) {
    var g = p.gives || {}, l = [];
    if (p.kind === 'dia') l.push(['dia', p.dia * (E.firstDouble(p) ? 2 : 1)]);
    else if (p.kind === 'card') { l.push(['dia', p.dia], ['fubag', 1]); }
    else if (p.kind === 'pass') { l.push(['gold', 15], ['e:opera', 1], ['g:pick3', 1], ['fubag', 1]); }
    else {
      if (g.suit) l.push(['o:' + g.suit[0], 1]);
      if (g.pet) l.push(['pet', g.pet]);
      (g.items || []).forEach(function (id) { l.push([id, 1]); });
      ['gold', 'sand', 'crown', 'blank', 'cookies'].forEach(function (k) { if (g[k]) l.push([k, g[k]]); });
      if (p.id === 'naiwa.keeper68') l.push(['fubag', 1]);
    }
    return l;
  }

  // ================================================================ 购买 → 开箱
  var buying = false;
  function purchase(id) {
    if (isWeb()) {
      openWebPromo(id === 'naiwa.guild.create' ? 'guild_create' : 'general');
      return Promise.resolve({ ok: false, reason: 'web_233_only' });
    }
    var s = SH();
    if (!s || !canBuy()) { toast('当前版本没有开放购买'); return Promise.resolve({ ok: false }); }
    if (buying) return Promise.resolve({ ok: false });
    if (E.has(id) && E.canBuy) { var cb = E.canBuy(id); if (!cb.ok) { toast(cb.why === 'locked' ? '先买第 1 档，才能解锁这一档哦' : E.product(id).kind === 'daily' ? '今天买过啦，明天 0 点再来' : '已经拥有啦'); return Promise.resolve({ ok: false, reason: cb.why }); } }
    else if (E.has(id) && E.ownedOnce(id)) { toast('已经拥有啦'); return Promise.resolve({ ok: false, reason: 'owned' }); }
    buying = true;
    return Promise.resolve(s.buy(id)).then(function (r) {
      buying = false;
      if (r && r.ok && E.has(id)) unbox(r);
      refreshAll();
      return r;
    }, function () { buying = false; return { ok: false }; });
  }
  var BOXCOL = { dia: ['#fff4fb', '#d9c6ff', '#7b5aa6'], once: ['#ffe3ec', '#ff9fb8', '#8a2a48'], keeper: ['#e9ffe0', '#7fcf96', '#245a45'], card: ['#eef4ff', '#9fb8ff', '#2e3a9e'], pass: ['#fff8dc', '#f0c25a', '#7a5420'], deal: ['#fff1d6', '#ffb86a', '#8a4a12'] };
  function giftSvg(kind) {
    var c = BOXCOL[kind] || BOXCOL.pass;
    return '<svg class="mz-gift" viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="mzgB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset="1" stop-color="' + c[1] + '"/></linearGradient></defs>' +
      '<g class="mz-gift-body"><rect x="18" y="52" width="84" height="58" rx="8" fill="url(#mzgB)" stroke="' + c[2] + '" stroke-width="4"/><rect x="52" y="52" width="16" height="58" fill="#ffd76a" stroke="' + c[2] + '" stroke-width="3"/>' +
      '<path d="M28 62h8M28 74h5" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/></g>' +
      '<g class="mz-gift-lid"><rect x="12" y="36" width="96" height="20" rx="6" fill="' + c[0] + '" stroke="' + c[2] + '" stroke-width="4"/><rect x="52" y="36" width="16" height="20" fill="#ffd76a" stroke="' + c[2] + '" stroke-width="3"/>' +
      '<path d="M60 36c-14-18-34-12-26-2 4 4 16 3 26 2zm0 0c14-18 34-12 26-2-4 4-16 3-26 2z" fill="#ffd76a" stroke="' + c[2] + '" stroke-width="3.5" stroke-linejoin="round"/></g></svg>';
  }
  function unbox(res) {
    var p = res.product || {}, kind = p.kind === 'once' ? (p.id === 'naiwa.keeper68' ? 'keeper' : 'once') : p.kind;
    var list = (res.list || []).slice();
    if (res.pet) list.unshift(['pet', (res.pet && res.pet.species) || (p.gives && p.gives.pet) || 'tea']);
    else if (p.gives && p.gives.pet) list.unshift(['pet', p.gives.pet]);
    var head = p.kind === 'dia' && res.note && res.note.double ? '首充双倍到账' : p.kind === 'card' ? '特权已生效 · 30 天' : p.kind === 'pass' ? '高级通行证已解锁' : '礼盒到手';
    var el = modal('mz-unbox k-' + kind, '<div class="mz-rays"></div><div class="mz-ub-stage">' + giftSvg(kind) + '</div>' +
      '<div class="mz-ub-title"><em>' + esc(head) + '</em><b>' + esc(p.title || '') + '</b></div>' +
      '<div class="mz-ub-items">' + list.map(function (row, i) { var v = itemView(row[0], row[1], 60); return '<div class="mz-ub-item mz-r-' + v.r + '" style="--i:' + i + '"><span>' + v.art + '</span><b>' + esc(v.name) + '</b>' + (v.n > 1 ? '<em>×' + v.n + '</em>' : '') + '</div>'; }).join('') + '</div>' +
      (p.kind === 'card' ? '<p class="mz-ub-note">每天来小铺领：' + esc(p.note.split('；')[1] || '') + '</p>' : '') +
      (list.some(function (r) { return r[0] === 'fubag'; }) ? '<p class="mz-ub-note">' + ico('fubag', 18) + ' 星光旅团福袋：去公会篝火营地派给会友</p>' : '') +
      '<button type="button" class="mz-btn gold mz-ub-ok">收下</button>', '开箱');
    chime([523, 659, 784], 0.05);
    setTimeout(function () { el.classList.add('open'); chime([784, 988, 1175, 1568], 0.07); }, reduced() ? 50 : 1150);
    el.addEventListener('click', function (e) {
      if (!el.classList.contains('open')) { el.classList.add('open'); return; }
      if (e.target.closest('.mz-ub-ok') || e.target === el) shut(el);
    });
    var aw = (res.got || []).length && E.state().news[0];
    if (aw && Date.now() - aw.t < 5000) marquee(aw.text, aw.tier);
  }

  // ================================================================ 小铺货架（插进 NaiwaShop 的列表）
  function diaArt(p) {
    var idx = diaProducts().indexOf(p), n = Math.min(6, idx + 1), s = '';
    for (var i = 0; i < n; i++) s += '<i style="--k:' + i + '">' + ico('dia', 26) + '</i>';
    return '<span class="mz-dia-art n' + n + '">' + s + '</span>';
  }
  function posterMini(id) {
    var p = E.product(id);
    if (!p) return giftSvg('pass');
    if (p.kind === 'dia') return diaArt(p);
    if (p.id === 'naiwa.ice6') return '<span class="mz-pm ice"><img alt="" src="./assets/wardrobe/gallery/midnight_maid-front.webp"><img alt="" class="pet" src="' + (window.NaiwaPets ? NaiwaPets.img('pet-tea.webp') : '') + '"></span>';
    if (p.id === 'naiwa.keeper68') return '<span class="mz-pm keeper">' + (window.NaiwaNest && NaiwaNest.coutureArt ? NaiwaNest.coutureArt('keeper') : '') + '</span>';
    if (p.kind === 'card') return cardArt(p.card);
    if (p.kind === 'pass') return '<span class="mz-pm pass">' + ico('gold', 40) + '</span>';
    return giftSvg('deal');
  }
  function cardArt(k) {
    return k === 'moon' ? '<svg class="mz-card-art moon" viewBox="0 0 80 52" aria-hidden="true"><rect x="2" y="2" width="76" height="48" rx="8" fill="#2e3a9e" stroke="#cfe1ff" stroke-width="2.5"/><path d="M34 12a14 14 0 1 0 12 22 11 11 0 1 1-12-22z" fill="#f4f8ff"/><circle cx="58" cy="16" r="1.6" fill="#fff"/><circle cx="64" cy="30" r="1.2" fill="#fff"/><path d="M8 42h22" stroke="#cfe1ff" stroke-width="2" stroke-linecap="round"/></svg>'
      : '<svg class="mz-card-art star" viewBox="0 0 80 52" aria-hidden="true"><defs><linearGradient id="mzcs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#e0a93a"/></linearGradient></defs><rect x="2" y="2" width="76" height="48" rx="8" fill="url(#mzcs)" stroke="#7a5420" stroke-width="2.5"/><path d="M40 9l4.6 9.6 10.4 1.4-7.6 7.2 1.9 10.4L40 32.5l-9.3 5.1 1.9-10.4-7.6-7.2 10.4-1.4z" fill="#fff8df" stroke="#7a5420" stroke-width="2" stroke-linejoin="round"/><path d="M8 42h22" stroke="#7a5420" stroke-width="2" stroke-linecap="round" opacity=".6"/></svg>';
  }
  // 0.10.188 每日特惠：两档阶梯，¥6 买完当天解锁 ¥12
  function dailyHtml() {
    var di = E.dailyInfo && E.dailyInfo(); if (!di || !di.steps.length) return '';
    var h = '<section class="mz-daily"><header><span class="mz-daily-sun" aria-hidden="true">' + ico('gold', 30) + '</span><div><b>每日特惠</b><small>每天北京时间 0 点刷新 · 还剩 <em data-left="' + di.until + '">' + fmtLeft(di.left) + '</em></small></div></header><div class="mz-daily-steps">';
    di.steps.forEach(function (st, i) {
      var p = st.product, n = (p.gives && p.gives.gold) || 0, cls = st.bought ? ' bought' : st.locked ? ' locked' : ' open';
      if (i) h += '<i class="mz-daily-arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5l8 7-8 7"/></svg></i>';
      h += '<article class="mz-daily-step s' + (i + 1) + cls + '"><em class="mz-daily-no">第 ' + (i + 1) + ' 档</em>' +
        '<span class="mz-daily-art" aria-hidden="true"><i>' + ico('gold', 46) + '</i><i>' + ico('gold', 46) + '</i></span>' +
        '<b>金星铃券 ×' + n + '</b><small>至臻池祈福 ' + n + ' 次</small>' +
        '<button type="button" class="shop-btn' + (st.bought || st.locked ? '' : ' buy') + '" data-mz="buy" data-id="' + p.id + '"' + ((st.bought || st.locked) && !isWeb() ? ' disabled' : '') + '>' +
          (st.bought ? '今日已购' : isWeb() ? '233乐园开放' : st.locked ? '买完上一档解锁' : esc(p.price)) + '</button>' +
        (st.bought ? '<span class="mz-daily-stamp" aria-hidden="true">已购</span>' : '') +
        (st.locked ? '<span class="mz-daily-lock" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg></span>' : '') +
        '</article>';
    });
    return h + '</div></section>';
  }
  // 小铺分页（shop.js 画页签，这里给每一页的内容）：featured 精选 / dia 星钻 / vip 特权
  // ================================================================ 0.10.205 星钻存钱罐（奶蛙形玻璃罐，星钻越存越满）、探险章节成长基金
  function jarSvg(frac) {
    var h = Math.round(64 * Math.max(0.04, Math.min(1, frac)));
    return '<svg class="mz-jar" viewBox="0 0 96 104" aria-hidden="true"><defs><clipPath id="mzJar"><path d="M48 10C30 10 16 34 16 58c0 22 14 38 32 38s32-16 32-38C80 34 66 10 48 10z"/></clipPath></defs>' +
      '<path d="M48 10C30 10 16 34 16 58c0 22 14 38 32 38s32-16 32-38C80 34 66 10 48 10z" fill="#eef6fb" opacity=".9"/>' +
      '<g clip-path="url(#mzJar)"><rect x="10" y="' + (96 - h) + '" width="76" height="' + h + '" fill="#d9c8f2"/>' +
      '<g fill="#b9a3e3" stroke="#fff" stroke-width="1.2"><path d="M30 ' + (98 - h * 0.4) + 'l6-6 6 6-6 6z"/><path d="M54 ' + (96 - h * 0.7) + 'l5-5 5 5-5 5z"/><path d="M44 ' + (100 - h * 0.2) + 'l4-4 4 4-4 4z"/></g></g>' +
      '<ellipse cx="48" cy="72" rx="16" ry="13" fill="#fff6dc" opacity=".55"/>' +
      '<circle cx="24" cy="44" r="6" fill="#fff" stroke="#5a4636" stroke-width="2.4"/><circle cx="24" cy="44" r="2.6" fill="#7fbf6a"/><circle cx="72" cy="44" r="6" fill="#fff" stroke="#5a4636" stroke-width="2.4"/><circle cx="72" cy="44" r="2.6" fill="#7fbf6a"/>' +
      '<path d="M48 10C30 10 16 34 16 58c0 22 14 38 32 38s32-16 32-38C80 34 66 10 48 10z" fill="none" stroke="#5a4636" stroke-width="3"/>' +
      '<rect x="38" y="5" width="20" height="7" rx="3" fill="#f2c450" stroke="#5a4636" stroke-width="2.4"/><path d="M30 26c4-6 9-9 14-10" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/></svg>';
  }
  function piggyHtml() {
    if (!E.piggyInfo || !E.product('naiwa.piggy')) return '';
    var pi = E.piggyInfo(), p = E.product('naiwa.piggy');
    return '<h3 class="shop-h">星钻存钱罐</h3><article class="mz-piggy' + (pi.full ? ' full' : '') + '">' + jarSvg(pi.dia / pi.cap) +
      '<div class="mz-piggy-m"><b>罐子里有 ' + pi.dia + ' / ' + pi.cap + ' 星钻</b><small>' + esc(p.note) + '</small>' +
      '<i class="mz-piggy-bar"><u style="width:' + Math.round(pi.dia / pi.cap * 100) + '%"></u></i>' +
      '<button type="button" class="shop-btn' + (pi.full ? ' buy' : '') + '" data-mz="buy" data-id="naiwa.piggy"' + (pi.full ? '' : ' disabled') + '>' + (pi.full ? esc(p.price) + ' 敲开罐子，全部拿走' : '攒满 ' + pi.cap + ' 才能敲开') + '</button></div></article>';
  }
  function fundHtml() {
    if (!E.fundInfo || !E.product('naiwa.fund68')) return '';
    var fi = E.fundInfo(), p = E.product('naiwa.fund68'), CH = (window.NAIWA_EXP_CONFIG || {}).chapters || [];
    var nm = function (id) { for (var i = 0; i < CH.length; i++) if (CH[i].id === id) return '第 ' + (i + 1) + ' 章 · ' + CH[i].short; return id; };
    var rows = fi.rows.map(function (r) {
      var st2 = r.claimed ? '<em class="ok">已领</em>' : fi.on && r.done ? '<button type="button" class="shop-btn primary" data-mz="fund" data-id="' + r.key + '">领 ' + r.dia + '</button>' : '<em>' + (r.done ? '买了就能领' : '还没通关') + '</em>';
      return '<li><span>' + esc(nm(r.ch)) + ' · ' + (r.diff === 'hard' ? '困难' : '普通') + '通关</span><b>' + E.ico('dia', 14) + r.dia + '</b>' + st2 + '</li>';
    }).join('');
    return '<h3 class="shop-h">探险章节成长基金</h3><article class="mz-fund"><div class="mz-fund-h"><b>' + esc(p.title) + '</b><small>' + esc(p.note) + '（一共 ' + (680 + fi.total) + ' 星钻；按常规价约 ' + Math.round((680 + fi.total) / 10 / p.rmb * 10) / 10 + ' 倍）</small>' +
      (fi.on ? '<em class="mz-fund-on">已购买 · 已领 ' + fi.got + ' / ' + fi.total + '</em>' : '<button type="button" class="shop-btn buy" data-mz="buy" data-id="naiwa.fund68">' + esc(p.price) + ' · 限购一次</button>') + '</div><ul class="mz-fund-rows">' + rows + '</ul></article>';
  }
  function shopHtml(tab) {
    if (!canBuy()) return '';
    if (tab === 'dia') return diaHtml() + piggyHtml();
    if (tab === 'vip') return cardsHtml() + fundHtml() + passHtml();
    if (tab === 'featured') return dailyHtml() + piggyHtml() + dealHtml() + postersHtml();
    return dailyHtml() + piggyHtml() + dealHtml() + diaHtml() + postersHtml() + cardsHtml() + fundHtml() + passHtml();
  }
  // 页签上的小红点：精选（每日特惠第一档还没买）、特权（今天的卡没领 / 通行证有奖励可领）
  function shopDots() {
    var o = { featured: false, vip: false };
    try {
      var di = E.dailyInfo(); o.featured = !isWeb() && !!(di.steps[0] && !di.steps[0].bought);
      ['moon', 'star'].forEach(function (k) { var ci = E.cardInfo(k); if (ci.on && !ci.claimed) o.vip = true; });
      var pi = E.passInfo(); if (pi.claimF + pi.claimP) o.vip = true;
    } catch (e) {}
    return o;
  }
  function dealHtml() {
    var h = '', d = E.activeDeal();
    // 限时礼包
    if (d) h += '<div class="mz-shop-deal" data-mz="deal"><span>' + giftSvg('deal') + '</span><div><b>限时 · ' + esc(d.products[0].title) + '</b><small>' + esc(d.line) + '</small></div><em data-left="' + d.until + '">' + fmtLeft(d.left) + '</em></div>';
    return h;
  }
  function diaHtml() {
    var h = '';
    // 星钻
    h += '<h3 class="shop-h" data-group="dia">' + ico('dia', 20) + ' 虹彩星钻<small>每档第一次双倍</small></h3><div class="shop-grid mz-dia-grid">' + diaProducts().map(function (p) {
      var dbl = E.firstDouble(p);
      return '<button type="button" class="shop-tile mz-dia-tile' + (dbl ? ' first' : '') + '" data-mz="buy" data-id="' + p.id + '">' + (dbl ? '<span class="shop-badge">首充双倍</span>' : '') + diaArt(p) + '<b>' + esc(p.title) + '</b><small>' + ico('dia', 14) + (dbl ? '<s>' + p.dia + '</s> ' + p.dia * 2 : p.dia) + '</small><span class="shop-price">' + esc(isWeb() ? ('233开放 · ' + p.price) : p.price) + '</span></button>';
    }).join('') + '</div>';
    return h;
  }
  function postersHtml() {
    var h = '';
    // 礼包海报
    var ice = E.product('naiwa.ice6'), kp = E.product('naiwa.keeper68');
    h += '<h3 class="shop-h" data-group="packs">珍藏礼盒</h3><div class="mz-posters">';
    [ice, kp].forEach(function (p) {
      var own = E.ownedOnce(p.id), ice6 = p.id === 'naiwa.ice6';
      h += '<article class="mz-poster ' + (ice6 ? 'ice' : 'keeper') + (own ? ' own' : '') + '">' +
        (p.badge ? '<span class="mz-ribbon">' + esc(p.badge) + '</span>' : '') +
        '<div class="mz-poster-art">' + (ice6 ? '<img class="suit" alt="" src="./assets/wardrobe/gallery/midnight_maid-front.webp"><img class="suit b" alt="" src="./assets/wardrobe/gallery/rose_garden-front.webp"><img class="pet" alt="" src="' + (window.NaiwaPets ? NaiwaPets.img('pet-tea.webp') : '') + '">'
          : '<span class="cout">' + (window.NaiwaNest && NaiwaNest.coutureArt ? NaiwaNest.coutureArt('keeper') : '') + '</span><i class="ff f1"></i><i class="ff f2"></i><i class="ff f3"></i>') + '</div>' +
        '<div class="mz-poster-copy"><b>' + esc(p.title) + '</b><div class="mz-chips">' + chipsOf(previewList(p)) + '</div>' + (p.value ? '<small>' + esc(p.value) + '</small>' : '') + '</div>' +
        '<button type="button" class="shop-btn buy" data-mz="buy" data-id="' + p.id + '"' + (own ? ' disabled' : '') + '>' + (own ? '已拥有' : isWeb() ? ('233乐园开放 · ' + esc(p.price)) : (esc(p.price) + (ice6 ? '' : ' · 限购一次'))) + '</button></article>';
    });
    h += '</div>';
    return h;
  }
  function cardsHtml() {
    var h = '';
    // 特权卡
    h += '<h3 class="shop-h" data-group="cards">特权卡<small>30 天 · 可叠加续期</small></h3><div class="mz-cards">';
    ['moon', 'star'].forEach(function (k) {
      var ci = E.cardInfo(k), p = ci.product;
      h += '<article class="mz-pcard ' + k + (ci.on ? ' on' : '') + '">' + cardArt(k) + '<div class="mz-pcard-copy"><b>' + esc(p.title) + '<span>' + esc(p.price) + '</span></b>' +
        '<small>立得 ' + ico('dia', 13) + p.dia + ' · 每天 ' + ico('sand', 13) + p.daily.sand + ' + ' + ico('silver', 13) + p.daily.silver + '</small>' +
        '<ul>' + p.perks.map(function (x) { return '<li>' + esc(C.cardPerks[x]) + '</li>'; }).join('') + '</ul>' +
        (ci.on ? '<div class="mz-pcard-on"><em>还剩 ' + ci.left + ' 天</em>' +
          (p.perks.indexOf('speed') >= 0 ? '<label><input type="checkbox" data-mz="pref" data-id="speed2"' + (E.pref('speed2') ? ' checked' : '') + '>2 倍速</label>' : '') +
          (p.perks.indexOf('autopick') >= 0 ? '<label><input type="checkbox" data-mz="pref" data-id="autopick"' + (E.pref('autopick') ? ' checked' : '') + '>自动选卡</label>' : '') + '</div>' : '') +
        '</div><div class="mz-pcard-btns">' + (ci.on ? '<button type="button" class="shop-btn' + (ci.claimed ? '' : ' primary') + '" data-mz="claim" data-id="' + k + '"' + (ci.claimed ? ' disabled' : '') + '>' + (ci.claimed ? '今日已领' : '领今日') + '</button>' : '') +
        '<button type="button" class="shop-btn buy" data-mz="buy" data-id="' + p.id + '">' + (isWeb() ? '233开放' : ((ci.on ? '续 ' : '') + esc(p.price))) + '</button></div></article>';
    });
    h += '</div>';
    return h;
  }
  function passHtml() {
    var h = '';
    // 通行证
    var pi = E.passInfo();
    h += '<h3 class="shop-h" data-group="pass">星河赛季通行证</h3><button type="button" class="mz-pass-banner' + (pi.prem ? ' prem' : '') + '" data-mz="pass"><span class="lv"><small>Lv</small><b>' + pi.lv + '</b></span><span class="copy"><b>' + esc(pi.season + ' · ' + pi.name) + '</b><small>' + (pi.active ? '还剩 ' + pi.daysLeft + ' 天' : '赛季未开放') + ' · ' + (pi.prem ? '高级已解锁' : isWeb() ? '赛季免费奖励可领' : '高级 ¥68') + '</small><i><u style="width:' + (pi.into / pi.per * 100).toFixed(0) + '%"></u></i></span>' + (pi.claimF + pi.claimP ? '<em>' + (pi.claimF + pi.claimP) + '</em>' : '') + '<span class="go">›</span></button>';
    return h;
  }
  function webShopHtml() {
    var h = '';
    var activeCards = ['moon', 'star'].map(function (k) { return { k: k, ci: E.cardInfo(k) }; }).filter(function (x) { return x.ci && x.ci.on; });
    if (activeCards.length) {
      h += '<h3 class="shop-h" data-group="cards">跨端特权 · 每日领取</h3><div class="mz-cards">';
      activeCards.forEach(function (x) {
        var k = x.k, ci = x.ci, p = ci.product;
        h += '<article class="mz-pcard ' + k + ' on">' + cardArt(k) + '<div class="mz-pcard-copy"><b>' + esc(p.title) + '</b>' +
          '<small>每天 ' + ico('sand', 13) + p.daily.sand + ' + ' + ico('silver', 13) + p.daily.silver + '</small>' +
          '<div class="mz-pcard-on"><em>还剩 ' + ci.left + ' 天</em>' +
            (p.perks.indexOf('speed') >= 0 ? '<label><input type="checkbox" data-mz="pref" data-id="speed2"' + (E.pref('speed2') ? ' checked' : '') + '>2 倍速</label>' : '') +
            (p.perks.indexOf('autopick') >= 0 ? '<label><input type="checkbox" data-mz="pref" data-id="autopick"' + (E.pref('autopick') ? ' checked' : '') + '>自动选卡</label>' : '') + '</div>' +
          '</div><div class="mz-pcard-btns"><button type="button" class="shop-btn' + (ci.claimed ? '' : ' primary') + '" data-mz="claim" data-id="' + k + '"' + (ci.claimed ? ' disabled' : '') + '>' + (ci.claimed ? '今日已领' : '领今日') + '</button></div></article>';
      });
      h += '</div>';
    }
    return h + passHtml();
  }
  function act(kind, id, el) {
    if (kind === 'buy') { purchase(id); return; }
    if (kind === 'claim') { var r = E.claimCard(id); if (r.ok) { chime([784, 988], 0.06); toast('今日特权：星砂 +' + r.daily.sand + '、银星铃券 +' + r.daily.silver); } else toast('今天领过啦'); refreshAll(); return; }
    if (kind === 'pref') { E.setPref(id, el.checked); return; }
    if (kind === 'pass') { openPass(); return; }
    if (kind === 'fund') { var rf = E.claimFund(id); if (rf.ok) { chime([784, 988, 1175], 0.06); toast('成长基金：虹彩星钻 +' + rf.dia); } else toast(rf.why === 'dup' ? '已经领过啦' : '还不能领'); refreshAll(); return; }
    if (kind === 'deal') { openDeal(); return; }
  }
  function openShop(section) { var s = SH(); if (s && s.open) s.open(section); }
  function refreshAll() { var s = SH(); if (s && s.refresh) s.refresh(); renderChip(); renderDealChip(); if (PASS && PASS.isConnected) renderPass(); }

  // ================================================================ 通行证
  var PASS = null;
  function openPass() {
    if (PASS && PASS.isConnected) return;
    PASS = modal('mz-pass-l', '<section class="mz-sheet mz-pass"><button type="button" class="mz-x" aria-label="关闭">' + X_SVG + '</button><div class="mz-pass-in"></div></section>', '星河赛季通行证');
    PASS.addEventListener('click', function (e) {
      if (e.target === PASS || e.target.closest('.mz-x')) { shut(PASS); return; }
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.lv) { var r = E.claimPass(+b.dataset.lv, b.dataset.t); if (r.ok) { chime([784, 988], 0.05); toast('领取：' + r.got.map(function (g) { var v = itemView(g.id, g.n); return v.name + (g.n > 1 ? ' ×' + g.n : ''); }).join('、')); } else toast(r.why === 'prem' ? '解锁高级通行证后可领' : r.why === 'early' ? '等级还没到' : '领过啦'); renderPass(); return; }
      if (b.dataset.all) { var n = E.claimAllPass(); toast(n ? '一键领取了 ' + n + ' 份奖励' : '没有可以领的'); chime([784, 988, 1175], 0.05); renderPass(); return; }
      if (b.dataset.buy) { purchase(b.dataset.buy); return; }
    });
    renderPass();
  }
  // 0.10.204 每日 / 每周任务
  function taskHtml(P) {
    if (!E.tasksInfo) return '';
    var ti = E.tasksInfo();
    function list(rows) {
      return rows.map(function (q) {
        return '<li class="' + (q.done ? 'done' : '') + '"><span><b>' + esc(q.name) + '</b><i class="mz-tbar"><u style="width:' + Math.round(q.n / q.need * 100) + '%"></u></i></span>' +
          '<em>' + (q.done ? '已完成' : q.n + ' / ' + q.need) + '<small>+' + q.xp + '</small></em></li>';
      }).join('');
    }
    return '<div class="mz-tasks"><h4>每日任务<small>北京时间每天 0 点刷新</small></h4><ul>' + list(ti.daily) + '</ul>' +
      '<h4>每周任务<small>每周一刷新</small></h4><ul>' + list(ti.weekly) + '</ul></div>';
  }
  function renderPass() {
    if (!PASS) return;
    var pi = E.passInfo(), P = C.pass, box = $('.mz-pass-in', PASS);
    var cols = '';
    for (var lv = 1; lv <= P.levels; lv++) {
      var got = lv <= pi.lv, f = P.free[lv], p = P.premium[lv];
      var cell = function (list, t, claimed, locked) {
        if (!list.length) return '<div class="mz-pc empty"></div>';
        var v = itemView(list[0][0], list[0][1], 36);
        var st = claimed ? 'done' : got && !locked ? 'ready' : '';
        return '<button type="button" class="mz-pc ' + t + ' ' + st + (locked ? ' lock' : '') + ' mz-r-' + v.r + '" data-lv="' + lv + '" data-t="' + t + '"' + (claimed || !got || locked ? ' disabled' : '') + ' aria-label="' + lv + ' 级' + (t === 'p' ? '高级' : '免费') + '奖励 ' + esc(v.name) + '">' +
          '<span>' + v.art + '</span><small>' + esc(v.name) + (list[0][1] > 1 ? ' ×' + list[0][1] : '') + (list.length > 1 ? ' 等' : '') + '</small>' + (claimed ? '<i class="ok">✓</i>' : '') + (locked ? '<i class="lk"></i>' : '') + '</button>';
      };
      cols += '<div class="mz-pcol' + (got ? ' got' : '') + (lv === pi.lv ? ' cur' : '') + (lv % 10 === 0 ? ' big' : '') + '"><em>' + lv + '</em>' + cell(f, 'f', !!pi.cf[lv], false) + cell(p, 'p', !!pi.cp[lv], !pi.prem) + '</div>';
    }
    box.innerHTML = '<header class="mz-pass-head"><div class="mz-pass-badge"><small>Lv</small><b>' + pi.lv + '</b></div><div><small>' + esc(pi.season) + ' 赛季 · ' + (pi.active ? '还剩 ' + pi.daysLeft + ' 天' : '未开放') + '</small><b>' + esc(pi.name) + '</b>' +
      '<i class="mz-xp"><u style="width:' + (pi.into / pi.per * 100).toFixed(0) + '%"></u><span>' + (pi.lv >= pi.max ? '满级' : pi.into + ' / ' + pi.per) + '</span></i></div></header>' +
      '<div class="mz-pass-tracks"><div class="mz-pass-labels"><span>免费</span><span class="p">高级</span></div><div class="mz-pass-scroll">' + cols + '</div></div>' +
      '<div class="mz-row"><button type="button" class="mz-btn ghost" data-all="1"' + (pi.claimF + pi.claimP ? '' : ' disabled') + '>一键领取' + (pi.claimF + pi.claimP ? ' (' + (pi.claimF + pi.claimP) + ')' : '') + '</button>' +
      (pi.prem ? '<span class="mz-prem-on">' + ico('gold', 18) + ' 高级通行证已解锁</span>' : pi.active ? '<button type="button" class="mz-btn gold" data-buy="naiwa.pass.s1">' + (isWeb() ? '更多奖励 · 233乐园开放' : '解锁高级 ¥68') + '</button>' : '<button type="button" class="mz-btn gold" disabled>赛季未开放</button>') + '</div>' +
      (pi.prem ? '' : '<p class="mz-pass-sell">高级奖励：' + ico('gold', 15) + ' 金星铃券 ×15 · 占星阁限定软装 2 件 · 星辰神铸胚 ×2 · 自选香槟金神装 · ' + P.levels + ' 级 ' + ico('opera', 15) + ' 歌剧红·炫彩觉醒石<br><small>觉醒石需先解锁星穹占星王子主套方可唤醒</small></p>') +
      taskHtml(P) +
      '<p class="mz-pass-how">赛季经验：每天登录 +' + P.xp.daily + ' · 探险一局 +' + P.xp.expRun + '（胜利再 +' + P.xp.expWin + '）· 公会活动 +' + P.xp.guild + ' · 小游戏每局 +' + P.xp.mini +
      (P.caps ? '<br><small>每天最多：探险 ' + P.caps.exp + ' · 公会 ' + P.caps.guild + ' · 小游戏 ' + P.caps.mini + '（任务经验不算在内）</small>' : '') + '</p>';
    var sc = $('.mz-pass-scroll', box), curEl = $('.mz-pcol.cur', box);
    if (sc && curEl) sc.scrollLeft = Math.max(0, curEl.offsetLeft - 60);
  }

  // ================================================================ 限时礼包（角落小牌子 + 海报）
  var DCHIP = null;
  function renderDealChip() {
    if (isWeb()) { if (DCHIP) DCHIP.hidden = true; return; }
    var d = E.activeDeal(), h = H();
    if (!DCHIP) {
      DCHIP = document.createElement('button'); DCHIP.type = 'button'; DCHIP.className = 'mz-deal-chip'; DCHIP.hidden = true;
      DCHIP.innerHTML = '<span>' + giftSvg('deal') + '</span><b>限时礼包</b><em></em>';
      DCHIP.addEventListener('click', function (e) { e.stopPropagation(); openDeal(); });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { DCHIP.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
      (document.getElementById('app') || document.body).appendChild(DCHIP);
    }
    var show = !!d && canBuy() && h && h.currentTab && h.currentTab() === 'companion' && !(h.mode && h.mode()) && !html.classList.contains('nw-wish-on');
    DCHIP.hidden = !show;
    if (show) $('em', DCHIP).textContent = fmtLeft(d.left);
  }
  function openDeal() {
    var d = E.activeDeal(); if (!d) { toast('限时礼包已经结束啦'); renderDealChip(); return; }
    var el = modal('mz-deal', '<section class="mz-card mz-deal-card"><button type="button" class="mz-x" aria-label="关闭">' + X_SVG + '</button>' +
      '<div class="mz-deal-head">' + giftSvg('deal') + '<div><em>限时 2 小时 · 只为你出现</em><b>' + esc(d.id === 'smith' ? '神匠突破礼盒' : '星冕冲刺助力包') + '</b><small>' + esc(d.line) + '</small></div></div>' +
      '<p class="mz-deal-left">剩余 <b data-left="' + d.until + '">' + fmtLeft(d.left) + '</b></p>' +
      '<div class="mz-deal-list">' + d.products.map(function (p) { return '<article><b>' + esc(p.title) + '</b><div class="mz-chips">' + chipsOf(previewList(p)) + '</div><button type="button" class="mz-btn gold" data-buy="' + p.id + '">' + esc(p.price) + '</button></article>'; }).join('') + '</div>' +
      '<small class="mz-note">同一种礼包 7 天内最多出现一次，倒计时是真实时间。</small></section>', '限时礼包');
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('.mz-x')) { shut(el); return; }
      var b = e.target.closest('[data-buy]'); if (b) { shut(el); purchase(b.dataset.buy); }
    });
  }
  setInterval(function () {
    $$('[data-left]').forEach(function (n) { n.textContent = fmtLeft(+n.dataset.left - Date.now()); });
    if (DCHIP) renderDealChip();
  }, 1000);

  // ================================================================ 顶栏星钻
  var CHIP = null;
  function renderChip() {
    var tools = document.querySelector('.top-tools');
    if (!tools) return;
    var diaVal = E.wallet().dia;
    if (isWeb() && diaVal <= 0) {
      if (CHIP) CHIP.hidden = true;
      return;
    }
    if (!CHIP || !CHIP.isConnected) {
      CHIP = document.createElement('button'); CHIP.type = 'button'; CHIP.className = 'currency mz-dia-chip';
      CHIP.setAttribute('aria-label', isWeb() ? '虹彩星钻' : '虹彩星钻，点一下去充值');
      CHIP.innerHTML = '<span>' + ico('dia', 26) + '</span><span><small>星钻</small><b>0</b></span>';
      CHIP.addEventListener('click', function (e) { e.stopPropagation(); if (isWeb()) openWebPromo('general'); else if (canBuy()) openShop('dia'); else toast('虹彩星钻可通过活动与礼遇获得'); });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { CHIP.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
      var cur = tools.querySelectorAll('.currency'), last = cur[cur.length - 1];
      if (last && last.nextSibling) tools.insertBefore(CHIP, last.nextSibling); else tools.appendChild(CHIP);
    }
    CHIP.hidden = false;
    $('b', CHIP).textContent = diaVal;
  }

  // ================================================================ 鎏金跑马灯（只播本机真实发生的事）
  var MQ = null, mqT = 0;
  function marquee(text, tier) {
    if (!MQ) { MQ = document.createElement('div'); MQ.className = 'mz-marquee'; MQ.setAttribute('role', 'status'); MQ.innerHTML = '<i class="l"></i><div><span></span></div><i class="r"></i>'; document.body.appendChild(MQ); }
    MQ.dataset.tier = tier || 1;
    $('span', MQ).textContent = '✦ ' + text + ' ✦';
    MQ.classList.remove('on'); void MQ.offsetWidth; MQ.classList.add('on');
    clearTimeout(mqT); mqT = setTimeout(function () { MQ.classList.remove('on'); }, 11000);
  }
  function campNews() {
    var n = E.state().news[0];
    if (n && Date.now() - n.t < 3 * 86400000) setTimeout(function () { marquee(n.text, n.tier); }, 900);
  }

  // ================================================================ 星河步尘（小窝里奶蛙走过留下会闪的星尘脚印）
  var SD = { cv: null, g: null, last: null, prints: [], side: 1, raf: 0 };
  function stardustOn() { return S.owned('e:stardust') && E.state().set.stardust !== false; }    // 默认开着，set.stardust=false 才关
  function stardustTick() {
    SD.raf = requestAnimationFrame(stardustTick);
    var h = H(), NN = window.NaiwaNest, cv = SD.cv;
    var show = stardustOn() && h && h.currentTab && h.currentTab() === 'companion' && !(h.mode && h.mode()) && !html.classList.contains('nw-wish-on') && !(NN && NN.isOpen && NN.isOpen());
    if (!cv) return;
    var W = cv.clientWidth, Hh = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); }
    var g = SD.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
    if (!show) { SD.last = null; SD.prints.length = 0; return; }
    var p = NN && NN.head ? NN.head(0.06) : null;
    if (p) {
      var r = cv.getBoundingClientRect(), x = p.x - r.left, y = p.y - r.top;
      if (!SD.last) SD.last = { x: x, y: y };
      var dx = x - SD.last.x, dy = y - SD.last.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 16) {
        var nx = -dy / d, ny = dx / d; SD.side = -SD.side;
        SD.prints.push({ x: x + nx * 7 * SD.side, y: y + ny * 4 * SD.side, t: 0, a: Math.atan2(dy, dx), hue: SD.prints.length % 4 });
        if (SD.prints.length > 40) SD.prints.shift();
        SD.last = { x: x, y: y };
      }
    }
    var now = performance.now(), dt = SD.lt ? Math.min(0.05, (now - SD.lt) / 1000) : 0; SD.lt = now;
    var COL = ['#ffe39a', '#ffd1e6', '#cfe6ff', '#e6d6ff'];
    g.globalCompositeOperation = 'lighter';
    for (var i = SD.prints.length - 1; i >= 0; i--) {
      var q = SD.prints[i]; q.t += dt;
      if (q.t > 2.6) { SD.prints.splice(i, 1); continue; }
      var a = Math.max(0, 1 - q.t / 2.6), tw = 0.6 + 0.4 * Math.sin(now / 120 + i);
      g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.globalAlpha = a * 0.75;
      var gr = g.createRadialGradient(0, 0, 0, 0, 0, 9); gr.addColorStop(0, COL[q.hue]); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 8, 5, 0, 0, 6.283); g.fill();
      g.globalAlpha = a * tw; g.fillStyle = '#fff';
      var s = 3.2 * tw; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.3, -s * 0.3); g.lineTo(s, 0); g.lineTo(s * 0.3, s * 0.3); g.lineTo(0, s); g.lineTo(-s * 0.3, s * 0.3); g.lineTo(-s, 0); g.lineTo(-s * 0.3, -s * 0.3); g.closePath(); g.fill();
      g.restore();
      if (Math.random() < 0.05 * a) { g.globalAlpha = a; g.fillStyle = COL[(q.hue + 1) % 4]; g.beginPath(); g.arc(q.x + (Math.random() - 0.5) * 14, q.y - q.t * 10, 1.2, 0, 6.283); g.fill(); }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  function setupStardust() {
    var stage = document.getElementById('stage'); if (!stage || SD.cv) return;
    SD.cv = document.createElement('canvas'); SD.cv.className = 'mz-stardust'; SD.cv.setAttribute('aria-hidden', 'true');
    var scene = document.getElementById('scene');
    if (scene && scene.nextSibling) stage.insertBefore(SD.cv, scene.nextSibling); else stage.appendChild(SD.cv);
    SD.g = SD.cv.getContext('2d');
    stardustTick();
  }

  // ================================================================ 启动
  var MQWAIT = null;
  function flushMarquee() { var n = MQWAIT; MQWAIT = null; if (n) setTimeout(function () { marquee(n.text, n.tier); }, 500); }
  function boot() {
    var h = H(); if (!h || !h.when) return;
    h.when(function () {
      renderChip(); renderDealChip(); setupStardust();
      setInterval(renderChip, 1500);
      E.on(function (why, data) {
        if (why === 'change' || why === 'buy' || why === 'pull' || why === 'pass') renderChip();
        if (why === 'deal') { renderDealChip(); var s = SH(); if (s && s.refresh) s.refresh(); }
        // 祈福台开着时先不剧透：等翻开、降临、切入演完（wish.js 调 flushMarquee）
        if (why === 'awaken' && data && data.tier) { var n = E.state().news[0]; if (n) { if (window.NaiwaWish && NaiwaWish.isOpen && NaiwaWish.isOpen()) MQWAIT = n; else setTimeout(function () { marquee(n.text, n.tier); }, 1200); } }
      });
      try { h.on('tab', function () { renderDealChip(); }); } catch (e) {}
    });
  }

  window.NaiwaMonetize = {
    version: '1.0.0',
    confirm: confirm, needDia: needDia, cashier: null, purchase: purchase, unbox: unbox,
    shopHtml: shopHtml, webShopHtml: webShopHtml, shopDots: shopDots, act: act, open: openShop, openPass: openPass, openDeal: openDeal, marquee: marquee, flushMarquee: flushMarquee, campNews: campNews,
    itemView: itemView, refresh: refreshAll,
    stardust: function (on) { if (on !== undefined) E.setPref('stardust', !!on); return stardustOn(); },
    dev: false
  };
  boot();
})();
