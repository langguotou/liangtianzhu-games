/* 奶蛙小窝 0.10.186 · 公会篝火营地 NaiwaGuild
 *
 *   三页：营地（共享大锅 → 今日探险加成）、对决（0.10.197 起替换星屿战和首领页：每周和一个对手公会比打魔龙的总伤害）、商店（荣誉）。
 *   3D 营地在 guild-camp.js；要塞和首领直接进探险的战斗（NaiwaExpedition.special），打完回营地。
 *
 * 存档：本人的东西都在 naiwa-social-v1 的 gx（荣誉、每日次数、每周限购、收据、营地王冠），用 NaiwaSocialStore.tx 和原存档一起成功或一起退回；
 *   星砂直接进原存档，流星券进小窝存档 wish.tickets，宠物零食走 NaiwaPets.creditItem（同一个交易号只到账一次），神装宝箱进 naiwa-expedition-v1 的 forge。
 *   “世界”数据（共用血量、伤害榜、大锅、对手积分）在 guild-net.js 的模拟后台。
 * 探险读 NaiwaGuild.expBuffs() → {crit, drop, star, drum}（当天大锅饭 + 战鼓；0.10.197 起没有扫荡，战鼓只剩旧存档当天的）。
 */
(function () {
  'use strict';
  if (window.NaiwaGuild) return;
  var G = window.NAIWA_GUILD_CONFIG, N = window.NaiwaGuildNet;
  if (!G || !N) return;
  var EC = window.NAIWA_EXP_CONFIG || {};
  var U = { open: false, busy: false, tab: 'camp', layer: null, g: null, members: [], view: null, sel: null, camp3d: false, fight: false };
  function Store() { return window.NaiwaSocialStore; }
  function H() { return window.NaiwaHost; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(n) { n = Math.round(n || 0); return n >= 10000 ? (n / 10000).toFixed(n >= 1e6 ? 0 : 1) + '万' : String(n); }
  function $(s, r) { return (r || document).querySelector(s); }
  function toast(t) {
    if (!U.layer) { try { H() && H().toast ? H().toast(t) : null; } catch (e) {} return; }
    var el = $('.gd-toast', U.layer); el.textContent = t; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in');
    clearTimeout(U.tt); U.tt = setTimeout(function () { el.classList.remove('in'); }, 2200);
  }

  // ---------------------------------------------------------------- 本人记录（gx）：换日 / 换周自动清零
  function norm(s) {
    var x = s.gx; if (!x || typeof x !== 'object' || Array.isArray(x)) x = s.gx = {};
    var day = N.day(), wk = N.week();
    x.honor = Math.max(0, x.honor | 0);
    if (x.day !== day || !x.d || typeof x.d !== 'object') { x.day = day; x.d = { feeds: 0, sweeps: 0, forts: 0, boss: 0, drum: 0, buff: '', won: {} }; }
    if (x.week !== wk || !x.w || typeof x.w !== 'object') { x.week = wk; x.w = {}; }
    if (!x.own || typeof x.own !== 'object') x.own = {};
    if (!x.rc || typeof x.rc !== 'object') x.rc = {};
    if (!Array.isArray(x.rco)) x.rco = [];
    x.mvp = x.mvp | 0; x.total = x.total | 0;
    return x;
  }
  function gx() { var S = Store(); return S ? norm(S.load()) : null; }
  function receipt(x, id) { if (x.rc[id]) return false; x.rc[id] = 1; x.rco.push(id); while (x.rco.length > 240) delete x.rc[x.rco.shift()]; return true; }
  // 发奖：o = {rc, honor, sand, owned:[ids], set(x)}；同一张收据只发一次
  function gain(o) {
    var S = Store(); if (!S) return { ok: false, why: 'nostore' };
    return S.tx(function (s, d, nst) {
      var x = norm(s);
      if (o.rc && !receipt(x, o.rc)) return { ok: false, why: 'dup' };
      if (o.honor) { x.honor += o.honor | 0; x.total += o.honor | 0; }
      if (o.sand) d.starSand = (d.starSand | 0) + (window.NaiwaSand ? NaiwaSand.gate(d, o.sand | 0, 'guild') : (o.sand | 0));   // 0.10.203
      (o.owned || []).forEach(function (id) { if (!s.owned[id]) { s.owned[id] = 1; s.seen[id] = false; } });
      if (o.set) o.set(x, s, d, nst);
      return { ok: true };
    });
  }

  // ---------------------------------------------------------------- 给探险用：今天的大锅饭加成 + 战鼓
  function expBuffs() {
    var x = gx(); if (!x) return {};
    var out = { crit: 0, drop: 0, star: 0, drum: x.d.drum | 0 };
    var b = (G.pot.buffs || []).filter(function (q) { return q.id === x.d.buff; })[0];
    if (b) out[b.id] = b.v;
    return out;
  }
  // 要塞今日加成（同一天大家一样）
  function fortMods(fid) {
    var R = G.war.rotate, d = N.day(), w = R.weapons[N.hash(d + fid + 'w') % R.weapons.length], sc = R.schools[N.hash(d + fid + 's') % R.schools.length];
    return { weapon: { id: w[0], mul: w[1] }, school: { id: sc[0], mul: sc[1] } };
  }
  function weaponName(id) { var w = (EC.weapons || []).filter(function (q) { return q.id === id; })[0]; return w ? w.name : id; }
  function schoolName(id) { var s = (EC.schools || {})[id]; return s ? s.name : id; }

  // ---------------------------------------------------------------- 打开 / 关闭
  function adapter() { return window.NaiwaSocial && NaiwaSocial.adapter; }
  function syncViewMeta(v) {
    if (!v) return;
    if (v.limits && Store()) {
      Store().tx(function (s) {
        var x = norm(s);
        if (v.limits.feeds > x.d.feeds) x.d.feeds = v.limits.feeds;
        if (v.limits.sweeps > x.d.sweeps) x.d.sweeps = v.limits.sweeps;
        if (v.limits.forts > x.d.forts) x.d.forts = v.limits.forts;
        if (v.limits.hits > x.d.boss) x.d.boss = v.limits.hits;
        return { ok: true };
      });
    }
    if (v.boss && v.boss.pendingMvp && U.g && typeof N.claimMvp === 'function') {
      N.claimMvp(U.g.id).then(function (cm) {
        if (!cm || !cm.ok || !cm.granted) return;
        var B = G.boss;
        var r = gain({
          rc: 'mvp:' + U.g.id + ':' + cm.season,
          honor: B.mvpHonor,
          owned: ['title:mvpcrown'],
          set: function (x, s, d, nst) { x.mvp++; if (nst && window.NaiwaEconomy) NaiwaEconomy.ensure(nst).blank += 1; }
        });
        if (r && r.ok) {
          toast('魔龙第 ' + cm.season + ' 只伤害第一 MVP！荣誉 +' + B.mvpHonor + (window.NaiwaEconomy ? '，星辰神铸胚 ×1' : ''));
          render();
        }
      });
    }
  }
  function open(tab) {
    if (U.open || U.busy) { if (U.open && tab) showTab(tab); return; }
    var A = adapter();
    if (!A || !Store()) { try { H().toast('公会还没准备好，稍后再试'); } catch (e) {} return; }
    if (window.NaiwaExpedition && NaiwaExpedition.isOpen && NaiwaExpedition.isOpen()) return;
    U.busy = true;
    A.guild.mine().then(function (r) {
      if (!r || !r.guild) {
        U.busy = false;
        try { H().toast('先加入一个公会，才能去篝火营地哦'); } catch (e) {}
        if (window.NaiwaSocial) NaiwaSocial.open('guild');
        return null;
      }
      U.g = r.guild; U.role = r.me && r.me.role;
      return A.guild.members(r.guild.id).then(function (m) {
        U.members = (m && m.members) || [];
        return N.view(U.g.id, U.members);
      }).then(function (v) { U.view = v; U.busy = false; syncViewMeta(v); show(tab || 'camp'); });
    }).catch(function (e) { console.warn('[guild]', e); U.busy = false; try { H().toast('营地暂时进不去，稍后再试'); } catch (e2) {} });
  }
  function refresh() {
    if (!U.g) return Promise.resolve();
    return N.view(U.g.id, U.members).then(function (v) { U.view = v; syncViewMeta(v); if (window.NaiwaGuildCamp) NaiwaGuildCamp.setPot(v.pot.pts / v.pot.need); render(); });
  }
  function campMembers() {
    var list = U.members.slice().sort(function (a, b) { return (b.me - a.me) || (b.online - a.online) || ((b.power | 0) - (a.power | 0)); });
    var s = Store().load();
    return list.slice(0, G.campSeats || 6).map(function (m) { return { uid: m.uid, name: m.me ? s.name : m.name, me: !!m.me, bubble: m.me ? s.bubble : m.bubble, look: m.look || {} }; });
  }
  function build() {
    var L = document.createElement('div'); L.className = 'gd-layer';
    L.innerHTML = '<div class="gd-camp"></div><div class="gd-fallback"></div>' +
      '<div class="gd-top"><button type="button" class="gd-back" data-gd="close" aria-label="回小窝">‹</button>' +
        '<div class="gd-title"><b></b><small></small></div><div class="gd-honor"><i></i><b>0</b><small>荣誉</small></div></div>' +
      '<div class="gd-chips"></div>' +
      '<div class="gd-sheet"></div>' +
      '<nav class="gd-tabs">' + [['camp', '营地'], ['duel', '对决'], ['shop', '商店']].map(function (t) { return '<button type="button" data-gd="tab:' + t[0] + '"><i class="gd-ti-' + t[0] + '"></i><b>' + t[1] + '</b></button>'; }).join('') + '</nav>' +
      '<div class="gd-toast" role="status"></div>';
    document.body.appendChild(L);
    L.addEventListener('click', onClick);
    U.layer = L;
  }
  function show(tab) {
    if (!U.layer) build();
    U.open = true; U.layer.hidden = false;
    document.documentElement.classList.add('gd-on');
    try { if (window.NaiwaSocial && NaiwaSocial.isOpen()) NaiwaSocial.close(); } catch (e) {}
    var x = gx();
    U.camp3d = !!(window.NaiwaGuildCamp && NaiwaGuildCamp.open({ host: $('.gd-camp', U.layer), members: campMembers(), guild: U.g ? { id: U.g.id, name: U.g.name, badge: U.g.badge, level: U.g.level } : null, hat: !!x.own['hat-crown'], pot: U.view.pot.pts / U.view.pot.need, onHot: function (k) { showTab(k === 'pot' ? 'camp' : 'duel'); if (k !== 'pot') scrollReport(); } }));
    U.layer.classList.toggle('flat', !U.camp3d);
    showTab(tab);
    try { if (window.NaiwaMonetize && NaiwaMonetize.campNews) NaiwaMonetize.campNews(); } catch (e) {}
  }
  function close() {
    if (!U.open) return;
    U.open = false;
    if (window.NaiwaGuildCamp) NaiwaGuildCamp.close();
    U.camp3d = false;
    if (U.layer) U.layer.hidden = true;
    document.documentElement.classList.remove('gd-on');
  }
  function scrollReport() { setTimeout(function () { var el = U.layer && $('.gd-report-h', U.layer); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60); }
  // 0.10.197 旧页名 war（星屿）/ boss（首领）都打开对决页
  function showTab(t) { U.tab = t === 'war' || t === 'boss' ? 'duel' : t; U.sel = null; render(); }

  // ---------------------------------------------------------------- 画界面
  function render() {
    if (!U.layer || !U.open) return;
    var x = gx(), v = U.view, L = U.layer;
    $('.gd-title b', L).textContent = U.g.name;
    $('.gd-title small', L).textContent = 'Lv.' + U.g.level + ' · ' + U.g.count + ' 人 · 篝火营地';
    $('.gd-honor b', L).textContent = x.honor;
    L.querySelectorAll('.gd-tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-gd') === 'tab:' + U.tab); });
    var bf = (G.pot.buffs || []).filter(function (q) { return q.id === x.d.buff; })[0];
    $('.gd-chips', L).innerHTML = (bf ? '<span class="gd-chip buff"><i class="gd-bi-' + bf.icon + '"></i>' + esc(bf.name) + '</span>' : '') +
      (x.d.drum ? '<span class="gd-chip drum"><i></i>战鼓 ×' + x.d.drum + ' · 伤害 +' + x.d.drum * 4 + '%</span>' : '');
    var sh = $('.gd-sheet', L);
    if (sh.getAttribute('data-tab') !== U.tab) { sh.setAttribute('data-tab', U.tab); sh.scrollTop = 0; }
    sh.className = 'gd-sheet t-' + U.tab;
    sh.innerHTML = U.tab === 'camp' ? campHtml(x, v) : U.tab === 'duel' ? duelHtml(x, v) : shopHtml(x);
  }
  function bar(p, cls) { return '<div class="gd-bar ' + (cls || '') + '"><em style="width:' + Math.max(0, Math.min(100, p * 100)).toFixed(1) + '%"></em></div>'; }

  // 营地：大锅
  function campHtml(x, v) {
    var P = G.pot, full = v.pot.pts >= P.need, left = P.feedsPerDay - x.d.feeds;
    var fb = window.NaiwaEconomy ? NaiwaEconomy.wallet().fubag : 0;
    var h = (fb ? '<button type="button" class="gd-fubag" data-gd="fubag">' + NaiwaEconomy.ico('fubag', 40) + '<span><b>派发星光旅团福袋</b><small>手上 ' + fb + ' 个 · 撒给营地里的会友，大家一起沾沾欧气</small></span></button>' : '') +
      '<div class="gd-h"><b>共享大锅</b><small>会友一起往锅里放点心，满一锅开饭，选一个今天探险用的加成</small></div>' +
      '<div class="gd-pot"><div class="gd-potart' + (full ? ' full' : '') + '"><i></i></div><div class="gd-potinfo"><b>' + Math.min(v.pot.pts, P.need) + ' / ' + P.need + ' 香气</b>' + bar(v.pot.pts / P.need, 'pot') +
      '<small>' + (full ? '开饭啦！' : '还差 ' + (P.need - v.pot.pts) + '，') + '我今天还能放 ' + Math.max(0, left) + ' 次（每次荣誉 +' + P.honorPerFeed + '）</small></div></div>';
    if (full) {
      h += '<div class="gd-h small"><b>' + (x.d.buff ? '今天的加成' : '开饭了，选一个今日探险加成') + '</b><small>北京时间换日清零</small></div><div class="gd-buffs">' + P.buffs.map(function (b) {
        var on = x.d.buff === b.id;
        return '<button type="button" class="gd-buff' + (on ? ' on' : '') + '" ' + (x.d.buff ? 'disabled' : 'data-gd="buff:' + b.id + '"') + '><i class="gd-bi-' + b.icon + '"></i><b>' + esc(b.name) + '</b><small>' + esc(b.tip) + '</small>' + (on ? '<em>已选</em>' : '') + '</button>';
      }).join('') + '</div>';
    }
    h += '<div class="gd-foods">' + P.foods.map(function (f) {
      var cost = f.cost.farm ? '小院南瓜 ' + (window.NaiwaYardFarm ? NaiwaYardFarm.count(f.cost.farm) : 0) + ' 个' : f.cost.sand ? f.cost.sand + ' 星砂' : f.cost.cookies + ' 饼干';
      return '<button type="button" class="gd-food" data-gd="feed:' + f.id + '"' + (left <= 0 ? ' disabled' : '') + '><img src="' + f.img + '" alt=""><b>' + esc(f.name) + '</b><small>+' + f.pts + ' 香气</small><em>' + cost + '</em></button>';
    }).join('') + '</div>';
    var by = Object.keys(v.pot.by || {}).map(function (u) { var m = U.members.filter(function (q) { return q.uid === u; })[0]; return { n: m ? (m.me ? '我' : m.name) : '会友', v: v.pot.by[u] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);
    if (by.length) h += '<p class="gd-note">今天放得最多：' + by.map(function (q) { return esc(q.n) + ' ' + q.v; }).join(' · ') + '</p>';
    return h;
  }

  // ---------------------------------------------------------------- 0.10.197 公会对决（替换星屿战）
  // 每周一和一个对手公会配对，只比一件事：这周两边打魔龙的总伤害。出战 = 打公会首领（90 秒爆发窗口），一刀同时算进魔龙血条和对决。
  function triesMax() { var E = window.NaiwaEconomy, extra = E && E.perk && E.perk('sweep') ? (G.duel.perkExtra || 0) : 0; return G.boss.triesPerDay + extra; }
  function triesLeft(x) { return triesMax() - x.d.boss; }
  function untilText(t) {
    var left = Math.max(0, t - Date.now()), dd = Math.floor(left / 864e5), hh = Math.floor(left % 864e5 / 3600e3), mm = Math.floor(left % 3600e3 / 60e3);
    return dd ? dd + ' 天 ' + hh + ' 小时' : hh + ' 小时 ' + mm + ' 分';
  }
  function myWeek(du) { var m = du.ours.filter(function (q) { return q.me; })[0]; return m ? m.dmg : 0; }
  var RES_TXT = { win: '赢了', draw: '打平', lose: '惜败' };
  // 公会徽章：自己用公会的徽章表情，对手按 id 固定挑一个（social.config 的徽章表）；没有图就写公会名第一个字
  function crest(badge, name) {
    var url = ''; try { url = badge && window.NaiwaSocialCard ? NaiwaSocialCard.emoteUrl(badge) : ''; } catch (e) {}
    return '<i class="gd-crest">' + (url ? '<img src="' + esc(url) + '" alt="">' : '<s>' + esc(String(name || '奶').slice(0, 1)) + '</s>') + '</i>';
  }
  function foeBadge(id) { var L = ((window.NaiwaSocialConfig || {}).guild || {}).badges || []; return L.length ? L[N.hash('crest' + id) % L.length] : ''; }
  function duelHtml(x, v) {
    var C = G.duel, du = v.duel, b = v.boss, D = (EC.boss || {}).dragon || {}, gid = U.g.id;
    var us = du.us, them = du.them, tot = us + them, p = tot > 0 ? us / tot : 0.5, lead = us - them, left = triesLeft(x);
    var h = legacyHtml(x, v);
    // 上周结果（自己出过战才有奖励，只领一次）
    var L = du.last;
    if (L && L.mine > 0 && !x.rc['duel:' + gid + ':' + L.week]) {
      var q = C.result[L.result] || C.result.lose;
      h += '<div class="gd-duel-claim r-' + L.result + '"><div><b>上周对决' + RES_TXT[L.result] + '！</b><small>我们 ' + num(L.us) + ' : ' + num(L.them) + ' ' + esc(L.foeName) + ' · 你出力 ' + num(L.mine) + '</small></div>' +
        '<button type="button" class="gd-btn hot" data-gd="duelclaim">领 ' + q.honor + ' 荣誉 + ' + q.sand + ' 星砂</button></div>';
    }
    // VS 头：两个公会、总伤害、拉锯条
    h += '<div class="gd-vs" style="--fc:' + esc(du.foe.color) + '">' +
      '<div class="gd-vs-side me">' + crest(U.g.badge, U.g.name) + '<b>' + esc(U.g.name) + '</b><em>' + num(us) + '</em></div>' +
      '<div class="gd-vs-mid"><span>VS</span><small>还剩 ' + untilText(du.endsAt) + '</small></div>' +
      '<div class="gd-vs-side foe">' + crest(foeBadge(du.foe.id), du.foe.name) + '<b>' + esc(du.foe.name) + '</b><em>' + num(them) + '</em></div></div>';
    h += '<div class="gd-tug" style="--fc:' + esc(du.foe.color) + '"><em style="width:' + (p * 100).toFixed(1) + '%"></em><i style="left:' + (p * 100).toFixed(1) + '%"></i></div>';
    var need = lead < 0 ? Math.max(1, Math.ceil(-lead / Math.max(1, du.avg))) : 0;
    h += '<p class="gd-lead' + (lead > 0 ? ' up' : lead < 0 ? ' down' : '') + '">' + (tot === 0 ? '这周还没人出手，先打一刀抢个开门红' :
      lead > 0 ? '我们领先 <b>' + num(lead) + '</b> 伤害，守住到周一！' : lead < 0 ? '落后 <b>' + num(-lead) + '</b> 伤害，大约再打 ' + need + ' 刀就能反超' : '两边打平了！') + '</p>';
    // 出战
    h += '<div class="gd-duel-go"><div class="gd-bossart"><i></i></div><div class="gd-bossinfo"><b>' + esc(D.name || '巨型发条甜点魔龙') + '<span>第 ' + b.season + ' 只</span></b>' +
      bar(b.hp / b.max, 'hp') + '<small>' + (D.timed || 90) + ' 秒爆发窗口，打出的伤害全部算进对决</small></div></div>';
    h += '<button type="button" class="gd-btn hot wide gd-go" data-gd="boss"' + (left <= 0 ? ' disabled' : '') + '>' + (left > 0 ? '出战！今天还剩 ' + left + ' / ' + triesMax() + ' 次' : '今天的出战次数用完啦，明天再来') + '</button>';
    h += '<p class="gd-note">规则就一条：这周两个公会打魔龙的<b>总伤害</b>，北京时间周一 0 点谁高谁赢（相差不到 1% 算平手）。每次出战都有荣誉，打坏部位掉星砂。</p>';
    // 个人宝箱
    var mw = myWeek(du), top = C.milestones[C.milestones.length - 1].dmg;
    h += '<div class="gd-h small"><b>我的本周宝箱</b><small>这周我已经打了 ' + num(mw) + ' 伤害</small></div><div class="gd-miles">' + bar(mw / top, 'mile') + '<div>' + C.milestones.map(function (m, i) {
      var got = !!x.rc['dms:' + gid + ':' + du.week + ':' + i], ok = mw >= m.dmg;
      return '<button type="button" class="gd-mile' + (got ? ' got' : ok ? ' ready' : '') + '" data-gd="dmile:' + i + '"' + (got || !ok ? ' disabled' : '') + '><i></i><b>' + num(m.dmg) + '</b><small>' + (got ? '已领' : m.honor + ' 荣誉' + (m.sand ? ' + ' + m.sand + ' 星砂' : '')) + '</small></button>';
    }).join('') + '</div></div>';
    // 周结算奖励
    var R = C.result;
    h += '<div class="gd-h small"><b>周一结算</b><small>本周出过战的人都能领（在这一页领）</small></div><div class="gd-srw three">' +
      [['win', '赢'], ['draw', '平'], ['lose', '输']].map(function (k) { return '<span class="r-' + k[0] + '"><i>' + k[1] + '</i><b>' + R[k[0]].honor + ' 荣誉</b><small>' + R[k[0]].sand + ' 星砂</small></span>'; }).join('') + '</div>';
    // 双方出力榜
    function rows(list, side) {
      var t = (list[0] || {}).dmg || 1;
      return list.slice(0, 5).map(function (r, i) {
        return '<div class="gd-row' + (r.me ? ' me' : '') + (r.ace ? ' ace' : '') + '"><span class="rk r' + i + '">' + (i + 1) + '</span><b>' + esc(r.me ? '我' : r.name) + '</b><small>' + num(r.dmg) + '</small><div class="gd-bar ' + side + '"><em style="width:' + (r.dmg / t * 100).toFixed(1) + '%"></em></div></div>';
      }).join('') || '<p class="gd-note">还没人出手</p>';
    }
    h += '<div class="gd-h small"><b>双方出力榜</b></div><div class="gd-two"><div><h4>' + esc(U.g.name) + '</h4>' + rows(du.ours, 'us') + '</div><div style="--fc:' + esc(du.foe.color) + '"><h4>' + esc(du.foe.name) + '</h4>' + rows(du.theirs, 'them') + '</div></div>';
    // 战报
    var lg = du.log.slice(0, 10).map(function (e) {
      return '<li class="' + (e.side === 'us' ? 'us' : 'them') + (e.me ? ' me' : '') + '"><span><em>' + esc(e.side === 'us' ? (e.me ? '我' : e.name) : e.name) + '</em>' + (e.side === 'us' ? '' : '（' + esc(du.foe.name) + '）') + ' 打出 <b>' + num(e.dmg) + '</b></span><small>' + ago(e.at) + '</small></li>';
    }).join('');
    h += '<div class="gd-h small gd-report-h"><b>对决战报</b><small>两边会友出手都会记在这里</small></div>' + (lg ? '<ul class="gd-report duel">' + lg + '</ul>' : '<p class="gd-note">还很安静，去打第一刀吧</p>');
    // 魔龙规则和今日榜（收起来，不抢对决的位置）
    var B = G.boss, bd = b.board.slice(0, 8);
    h += '<details class="gd-more"><summary>魔龙规则 · 今日伤害榜</summary><p class="gd-note">黄光时弹刀让魔龙大失衡，按奶宠合击处决；打坏部位 +' + B.partStar + ' 星砂、+' + B.partHonor + ' 荣誉；每 ' + num(B.honorPer) + ' 伤害 1 荣誉（一次最多 ' + B.honorCap + '）；补最后一刀 +' + B.killHonor + '，魔龙倒下时今天伤害第一的会友拿 MVP（+' + B.mvpHonor + ' 荣誉）。魔龙全公会共用一条血，已打倒 ' + b.kills + ' 次。</p>' +
      '<div class="gd-board">' + bd.map(function (r, i) { var t = bd[0].dmg || 1; return '<div class="gd-row' + (r.me ? ' me' : '') + '"><span class="rk r' + i + '">' + (i + 1) + '</span><b>' + esc(r.me ? '我' : r.name) + '</b><div class="gd-bar"><em style="width:' + (r.dmg / t * 100).toFixed(1) + '%"></em></div><small>' + num(r.dmg) + '</small></div>'; }).join('') + '</div></details>';
    return h;
  }
  function ago(at) { var s = Math.max(0, (Date.now() - at) / 1000); return s < 90 ? '刚刚' : s < 3600 ? Math.round(s / 60) + ' 分钟前' : s < 86400 ? Math.round(s / 3600) + ' 小时前' : Math.round(s / 86400) + ' 天前'; }
  // 旧星屿战：开始对决前那一季的名次奖励还没领，就在对决页顶上补一张卡（收据和 0.10.195 一样 season:公会:周）
  function legacyHtml(x, v) {
    var L = v.war && v.war.last; if (!L || !v.duel || !(L.week < v.duel.since)) return '';
    var lm = L.scores.filter(function (s) { return s.id === 'me'; })[0]; if (!lm || !(lm.v > 0)) return '';
    var q = (G.war.seasonRewards || []).filter(function (r) { return r.rank === L.rank; })[0];
    if (!q || x.rc['season:' + U.g.id + ':' + L.week]) return '';
    return '<div class="gd-duel-claim r-win"><div><b>星屿战最后一季 · 第 ' + L.rank + ' 名</b><small>星屿战已经换成公会对决，上一季的名次奖励照发</small></div><button type="button" class="gd-btn hot" data-gd="season">领 ' + q.honor + ' 荣誉 + ' + q.sand + ' 星砂</button></div>';
  }
  function claimSeason() {
    var v = U.view, L = v && v.war && v.war.last; if (!L) return;
    var lm = L.scores.filter(function (s) { return s.id === 'me'; })[0]; if (!lm || !(lm.v > 0)) return;
    var q = (G.war.seasonRewards || []).filter(function (r) { return r.rank === L.rank; })[0]; if (!q) return;
    var r = gain({ rc: 'season:' + U.g.id + ':' + L.week, honor: q.honor, sand: q.sand });
    if (r.ok) { celebrate('星屿战第 ' + L.rank + ' 名：荣誉 +' + q.honor + '，星砂 +' + q.sand, 'big'); passXp('gseason:' + U.g.id + ':' + L.week); } else toast(why(r));
    render();
  }
  function claimDuel() {
    var L = U.view && U.view.duel.last; if (!L || !(L.mine > 0)) return;
    var q = G.duel.result[L.result] || G.duel.result.lose;
    var r = gain({ rc: 'duel:' + U.g.id + ':' + L.week, honor: q.honor, sand: q.sand });
    if (r.ok) { celebrate('上周对决' + RES_TXT[L.result] + '：荣誉 +' + q.honor + '，星砂 +' + q.sand, L.result === 'lose' ? 'mid' : 'big'); passXp('gduel:' + U.g.id + ':' + L.week); } else toast(why(r));
    render();
  }
  function claimMile(i) {
    var du = U.view && U.view.duel, m = G.duel.milestones[i | 0]; if (!du || !m || myWeek(du) < m.dmg) return;
    var r = gain({ rc: 'dms:' + U.g.id + ':' + du.week + ':' + (i | 0), honor: m.honor, sand: m.sand || 0 });
    if (r.ok) celebrate('宝箱打开！荣誉 +' + m.honor + (m.sand ? '，星砂 +' + m.sand : ''), i >= 2 ? 'big' : 'mid'); else toast(why(r));
    render();
  }
  // 领奖的“爽感”：彩纸 + 开箱音（声音跟着游戏的声音开关）
  function celebrate(t, size) {
    toast(t); confetti(size === 'big' ? 56 : 30);
    try { if (window.NaiwaSfx) NaiwaSfx.play(size === 'big' ? 'jackpot' : 'chest'); } catch (e) {}
  }

  // 商店
  function shopHtml(x) {
    var S = Store();
    return '<div class="gd-h"><b>荣誉商店</b><small>荣誉只在公会里赚：放点心、公会对决出战、对决周结算。限购每周一（北京时间）刷新</small></div><div class="gd-shop">' + G.shop.map(function (it) {
      var have = it.once && (it.kind === 'social' ? S.owned(it.id) : !!x.own[it.id]);
      var bought = x.w[it.id] | 0, lim = it.week ? '本周 ' + bought + ' / ' + it.week : it.once ? '限一次' : '';
      var dis = have || (it.week && bought >= it.week) || x.honor < it.cost;
      return '<div class="gd-item k-' + it.kind + '"><i class="gd-ii-' + it.id.replace(/[^a-z0-9-]/g, '-') + '"></i><div><b>' + esc(it.name) + '</b><small>' + esc(it.desc) + '</small><em>' + lim + '</em></div>' +
        '<button type="button" class="gd-btn" data-gd="buy:' + it.id + '"' + (dis ? ' disabled' : '') + '>' + (have ? '已拥有' : '<i class="gd-hon"></i>' + it.cost) + '</button></div>';
    }).join('') + '</div>';
  }

  // ---------------------------------------------------------------- 操作
  function onClick(e) {
    var b = e.target.closest('[data-gd]'); if (!b || b.disabled) return;
    var a = b.getAttribute('data-gd'), i = a.indexOf(':'), k = i < 0 ? a : a.slice(0, i), id = i < 0 ? '' : a.slice(i + 1);
    if (k === 'close') close();
    else if (k === 'tab') showTab(id);
    else if (k === 'feed') feed(id);
    else if (k === 'buff') pickBuff(id);
    else if (k === 'season') claimSeason();
    else if (k === 'duelclaim') claimDuel();
    else if (k === 'dmile') claimMile(+id);
    else if (k === 'fubag') fubag();
    else if (k === 'boss') fight('guildBoss');
    else if (k === 'buy') buy(id);
  }
  function why(r) { return r && r.why === 'poor' ? '不够哦' : r && r.why === 'busy' ? '现在正忙，等一下再来' : r && r.why === 'dup' ? '已经领过了' : '没成功，稍后再试'; }
  function feed(fid) {
    if (U.actBusy) return;
    var f = G.pot.foods.filter(function (q) { return q.id === fid; })[0]; if (!f) return;
    var S = Store(), pts = f.pts, x0 = gx();
    if (x0.d.feeds >= G.pot.feedsPerDay) { toast('今天已经放满啦'); return; }
    if (f.cost.farm) { if (!(window.NaiwaYardFarm && NaiwaYardFarm.count(f.cost.farm) > 0)) { toast('小院菜园里还没有收获的南瓜，去小院种一些吧'); return; } }
    else if (!S.afford(f.cost)) { toast((f.cost.sand ? '星砂' : '饼干') + '不够哦'); return; }
    U.actBusy = true;
    N.feed(U.g.id, S.load().uid, pts).then(function (res) {
      U.actBusy = false;
      if (!res || !res.ok) {
        toast(res && res.error === 'limit' ? '今天已经放满啦' : '网络异常，本次未扣费');
        return refresh();
      }
      var r = S.tx(function (s, d, nst) {
        var x = norm(s);
        if (f.cost.farm) { if (!(window.NaiwaYardFarm && NaiwaYardFarm.take(f.cost.farm, 1))) return { ok: false, why: 'poor' }; }
        else if (!S.deduct(f.cost, d, nst)) return { ok: false, why: 'poor' };
        x.d.feeds = Math.max(x.d.feeds + 1, (res.used | 0)); x.honor += G.pot.honorPerFeed; x.total += G.pot.honorPerFeed;
        return { ok: true };
      });
      if (!r.ok) { toast(why(r)); return refresh(); }
      toast(f.name + '下锅！香气 +' + pts + '，荣誉 +' + G.pot.honorPerFeed);
      if (window.NaiwaGuildCamp) { NaiwaGuildCamp.say('me', '放了' + f.name + '～'); NaiwaGuildCamp.cheer(); }
      return refresh();
    }, function () { U.actBusy = false; toast('网络异常，本次未扣费'); });
  }
  function pickBuff(bid) {
    if (U.view.pot.pts < G.pot.need) return;
    var r = Store().tx(function (s) { var x = norm(s); if (x.d.buff) return { ok: false, why: 'dup' }; x.d.buff = bid; return { ok: true }; });
    if (!r.ok) { toast(why(r)); return; }
    var b = G.pot.buffs.filter(function (q) { return q.id === bid; })[0];
    toast('今天探险：' + b.tip.replace('今天探险，', ''));
    render();
  }
  // ---------------------------------------------------------------- 0.10.187 经济：通行证经验、福袋（0.10.197 星耀卡的“一键扫荡”换成对决每天多出战 1 次）
  function passXp(key) { try { if (window.NaiwaEconomy) NaiwaEconomy.addXp('guild', key); } catch (e) {} }
  var FUBAG_LINE = '感谢大王赐福！沾沾欧气✨';
  function fubag() {
    var E = window.NaiwaEconomy; if (!E) return;
    var r = E.useFubag(); if (!r.ok) { toast('没有福袋啦：特权卡、通行证、礼盒里都会送'); return; }
    var n = Math.max(1, (U.members || []).filter(function (m) { return !m.me; }).length);
    // 福袋给自己荣誉（每位会友 +2，模拟后台里会友拿到的是点心），本地收据防重复
    var rc = 'fubag:' + Date.now().toString(36);
    gain({ rc: rc, honor: n * 2 });
    passXp(rc);
    if (window.NaiwaGuildCamp && NaiwaGuildCamp.party) NaiwaGuildCamp.party(FUBAG_LINE);
    confetti();
    toast('福袋撒出去啦！' + n + ' 位会友沾到欧气，荣誉 +' + n * 2);
    render();
  }
  function confetti(n) {
    if (!U.layer || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var box = document.createElement('div'); box.className = 'gd-confetti'; var h = '';
    for (var i = 0; i < (n || 36); i++) h += '<i style="--x:' + (Math.random() * 100).toFixed(1) + '%;--d:' + (Math.random() * 0.8).toFixed(2) + 's;--r:' + Math.round(Math.random() * 720 - 360) + 'deg;--c:' + ['#ffd76a', '#ff9ab5', '#9fe3ff', '#fff3c4', '#c9a8ff'][i % 5] + '"></i>';
    box.innerHTML = h; U.layer.appendChild(box); setTimeout(function () { box.remove(); }, 3200);
  }
  // 进场：魔龙（0.10.197 起就是对决的出战；要塞分支留着，界面不再调用）。扣次数在开打时；奶蛙累倒、中途退出也算一次
  function fight(kind, fid) {
    if (!window.NaiwaExpedition || !NaiwaExpedition.special) { toast('战斗模块没准备好'); return; }
    var W = G.war, B = G.boss, D = (EC.boss || {}).dragon || {}, me = Store().load().uid, gid = U.g.id;
    var r = Store().tx(function (s) {
      var x = norm(s);
      if (kind === 'fortress') { if (x.d.forts >= W.fortTriesPerDay) return { ok: false, why: 'limit' }; x.d.forts++; }
      else { if (x.d.boss >= triesMax()) return { ok: false, why: 'limit' }; x.d.boss++; }
      return { ok: true };
    });
    if (!r.ok) { toast(r.why === 'limit' ? '今天的次数用完啦' : why(r)); return; }
    var f = kind === 'fortress' ? W.fortresses.filter(function (q) { return q.id === fid; })[0] : null;
    var opts = kind === 'fortress'
      ? { kind: 'fortress', name: f.name, dur: W.fortDur, eliteN: W.fortElites, mods: fortMods(fid), drum: gx().d.drum }
      : { kind: 'guildBoss', boss: 'dragon', name: D.name, hp: U.view.boss.hp, max: U.view.boss.max, drum: gx().d.drum };
    opts.onPart = function (pid) { var p = (D.parts || []).filter(function (q) { return q.id === pid; })[0]; return p ? p.name : ''; };
    opts.onDone = function (res) { return kind === 'fortress' ? fortDone(res, fid, gid) : bossDone(res, gid, me); };
    opts.onExit = function () { U.fight = false; show(U.tab); refresh(); };
    // 先把营地收起来（只留一个渲染循环），再进场
    U.fight = true;
    if (window.NaiwaGuildCamp) NaiwaGuildCamp.close();
    U.layer.hidden = true; document.documentElement.classList.remove('gd-on'); U.open = false;
    if (!NaiwaExpedition.special(opts)) {
      // 没开成：退回次数
      Store().tx(function (s) { var x = norm(s); if (kind === 'fortress') x.d.forts = Math.max(0, x.d.forts - 1); else x.d.boss = Math.max(0, x.d.boss - 1); return { ok: true }; });
      U.fight = false; show(U.tab); toast('现在进不去，稍后再试');
    }
  }
  function fortDone(res, fid, gid) {
    var W = G.war, won = !!res.won, hon = won ? W.fortHonor.win : W.fortHonor.lose;
    var r = gain({ rc: 'fort:' + res.runId, honor: hon, set: function (x) { if (won) x.d.won[fid] = 1; } });
    if (r.ok) passXp('gfort:' + res.runId);
    N.fort(gid, fid, won);
    return { html: '<div class="gd-res">' + (r.ok ? '<span><b>+' + hon + '</b><small>荣誉</small></span>' + (won ? '<span><b>+' + W.fortScore.win + '</b><small>公会积分</small></span>' : '') : '<p>' + esc(why(r)) + '</p>') + '</div>' +
      (won ? '<p class="xp-note gold">要塞插上了我们的旗子！</p>' : '<p class="xp-note">守卫好硬……明天的加成可能更适合你的武器</p>') };
  }
  function bossDone(res, gid, me) {
    var B = G.boss, dmg = Math.max(0, res.dmg | 0), parts = res.parts || [];
    var hon = Math.min(B.honorCap, Math.floor(dmg / B.honorPer)) + parts.length * B.partHonor, sand = parts.length * B.partStar;
    var r = gain({ rc: 'boss:' + res.runId, honor: hon, sand: sand });
    if (r.ok) passXp('gboss:' + res.runId);
    var box = '<div class="gd-res">' + (r.ok ? '<span><b>+' + hon + '</b><small>荣誉</small></span>' + (sand ? '<span><b>+' + sand + '</b><small>星砂（部位）</small></span>' : '') : '<p>' + esc(why(r)) + '</p>') + '</div><div class="gd-after" data-run="' + esc(res.runId) + '"></div>';
    // 把伤害交给服务端：同步计入本周公会对决，并由服务端统一判定击杀与当只最高伤害 MVP
    var extraTry = !!(window.NaiwaEconomy && NaiwaEconomy.perk && NaiwaEconomy.perk('sweep'));
    N.hit(gid, me, dmg, extraTry).then(function (h) {
      if (!h || !h.ok) return;
      var el0 = document.querySelector('.gd-after[data-run="' + res.runId + '"]');
      if (el0 && h.duel) el0.innerHTML = duelAfter(h.duel, dmg);
      try { if (window.NaiwaSfx && h.duel && h.duel.before.us < h.duel.before.them && h.duel.us >= h.duel.them) NaiwaSfx.play('jackpot'); } catch (e) {}
      if (!h.killed) return;
      var lines = [], extra = { rc: 'kill:' + gid + ':' + h.season, honor: 0 };
      if (h.killReward !== false) {
        extra.honor += B.killHonor;
        lines.push('补上最后一刀！荣誉 +' + B.killHonor);
      } else {
        lines.push('魔龙倒下啦！（今日击杀奖励已领过）');
      }
      if (h.isMvp && h.mvpReward !== false) {
        extra.honor += B.mvpHonor; extra.owned = ['title:mvpcrown'];
        // 0.10.187：MVP 另送 1 个星辰神铸胚（和荣誉同一张收据，只到账一次）
        extra.set = function (x, s, d, nst) { x.mvp++; if (nst && window.NaiwaEconomy) NaiwaEconomy.ensure(nst).blank += 1; };
        lines.push('本只魔龙伤害第一，MVP！荣誉再 +' + B.mvpHonor + '，头衔「魔龙王冠」' + (window.NaiwaEconomy ? '，星辰神铸胚 ×1' : ''));
      }
      var r2 = (extra.honor > 0 || extra.set) ? gain(extra) : { ok: true };
      var el = document.querySelector('.gd-after[data-run="' + res.runId + '"]');
      if (el && r2.ok) el.insertAdjacentHTML('beforeend', lines.map(function (t) { return '<p class="xp-note gold">' + esc(t) + '</p>'; }).join(''));
    });
    return { html: box };
  }
  // 0.10.197 结算页里的对决小卡：这一刀之后两边比分、有没有反超、个人宝箱到没到
  function duelAfter(d, dmg) {
    var us = d.us, them = d.them, p = us + them > 0 ? us / (us + them) : 0.5, lead = us - them, flip = d.before.us < d.before.them && us >= them;
    var foe = U.view && U.view.duel ? U.view.duel.foe : { name: '对手公会', color: '#c9c0b4' };
    var h = '<div class="gd-duel-after' + (flip ? ' flip' : '') + '" style="--fc:' + esc(foe.color) + '"><b>' + (flip ? '这一刀让我们反超啦！' : lead > 0 ? '公会对决领先 ' + num(lead) : lead < 0 ? '公会对决还落后 ' + num(-lead) : '公会对决打平') + '</b>' +
      '<div class="gd-tug sm"><em style="width:' + (p * 100).toFixed(1) + '%"></em><i style="left:' + (p * 100).toFixed(1) + '%"></i></div><small><span>我们 ' + num(us) + '</span><span>' + esc(foe.name) + ' ' + num(them) + '</span></small></div>';
    var prev = d.mine - dmg;
    (G.duel.milestones || []).forEach(function (m) { if (prev < m.dmg && d.mine >= m.dmg) h += '<p class="xp-note gold">本周宝箱「' + num(m.dmg) + '」可以领了，回营地对决页打开！</p>'; });
    return h;
  }

  // 荣誉商店
  function buy(sid) {
    var it = G.shop.filter(function (q) { return q.id === sid; })[0]; if (!it) return;
    var S = Store(), x0 = gx();
    if (x0.honor < it.cost) { toast('荣誉不够哦'); return; }
    if (it.week && (x0.w[it.id] | 0) >= it.week) { toast('这周买满啦'); return; }
    var key = 'gx:' + it.id + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    // 先在各自的存档里发货（宠物零食 / 神装），再在社交事务里扣荣誉；扣失败就撤回发货
    var undo = null, made = null;
    if (it.kind === 'pet') {
      var P = window.NaiwaPets; if (!P || !P.creditItem) { toast('宠物模块没准备好'); return; }
      var cr = P.creditItem(it.item[0], it.item[1], it.item[2], key);
      if (!cr || !cr.ok) { toast('没成功，稍后再试'); return; }
      undo = function () { P.uncreditItem(it.item[0], it.item[1], key); };
    } else if (it.kind === 'forge') {
      var PF = window.NaiwaExpProfile, FG = window.NaiwaExpGear && NaiwaExpGear.forge;
      if (!PF || !FG) { toast('探险模块没准备好'); return; }
      var rec = PF.load(), q = Math.random(), tier = q < 0.02 ? 4 : q < 0.18 ? 3 : Math.max(2, it.tierMin | 0);
      made = FG.add(rec, FG.make(null, Math.min(FG.MAXT, tier)));
      if (!PF.save(rec)) { toast('没成功，稍后再试'); return; }
      undo = function () { var r2 = PF.load(), f = FG.ensure(r2); delete f.items[made.id]; FG.ensure(r2); PF.save(r2); };
    }
    var r = S.tx(function (s, d, nst) {
      var x = norm(s);
      if (x.honor < it.cost) return { ok: false, why: 'poor' };
      if (it.week && (x.w[it.id] | 0) >= it.week) return { ok: false, why: 'limit' };
      if (it.once && (it.kind === 'social' ? s.owned[it.id] : x.own[it.id])) return { ok: false, why: 'dup' };
      x.honor -= it.cost;
      if (it.week) x.w[it.id] = (x.w[it.id] | 0) + 1;
      if (it.kind === 'social') { s.owned[it.id] = 1; s.seen[it.id] = false; }
      else if (it.kind === 'camp') x.own[it.id] = 1;
      else if (it.kind === 'sand') d.starSand = (d.starSand | 0) + it.n;
      else if (it.kind === 'ticket') { if (!nst || !nst.wish) return { ok: false, why: 'nonest' }; nst.wish.tickets = (nst.wish.tickets | 0) + it.n; }
      return { ok: true };
    });
    if (!r.ok) { if (undo) undo(); toast(r.why === 'poor' ? '荣誉不够哦' : r.why === 'limit' ? '这周买满啦' : why(r)); return; }
    var FGn = made && window.NaiwaExpGear ? NaiwaExpGear.forge.name(made) : '';
    toast(it.kind === 'forge' ? '开出了「' + FGn + '」！在铁匠铺里看看' : it.kind === 'camp' ? '戴上发条小王冠啦（营地里可见）' : '兑换成功：' + it.name);
    if (it.kind === 'camp' && window.NaiwaGuildCamp && NaiwaGuildCamp.isOpen()) { NaiwaGuildCamp.close(); show(U.tab); return; }
    render();
  }

  // ---------------------------------------------------------------- 入口：任何带 data-gx 的按钮（社交面板公会页里的「篝火营地」）
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-gx]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    open(b.getAttribute('data-gx') === 'camp' ? 'camp' : b.getAttribute('data-gx'));
  }, true);
  document.addEventListener('visibilitychange', function () { if (U.open && !document.hidden) refresh(); });

  window.NaiwaGuild = {
    version: '0.2.0', open: open, close: close, expBuffs: expBuffs, fortMods: fortMods,
    isOpen: function () { return U.open; },
    debug: null
  };
})();
