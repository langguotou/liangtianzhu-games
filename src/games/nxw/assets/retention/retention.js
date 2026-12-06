/* 奶蛙小窝 0.10.205 · 留存 NaiwaRetention
 *
 * 1. 星纹神秘宠蛋：第一次挑战第一章关底首领以后（不管输赢）掉一枚发光的蛋，摆在小窝地板上（左下）。
 *    北京时间第二天就能敲开（点三下），必得：史诗（星紫）副武器神装，或者一只异色宠物，二选一随机。
 * 2. 巡游小行囊：主页左下一只小帆布包，离上次收下越久越鼓，最多攒 8 小时：饼干、神装胚子（星绿）、宠物零食。满了会冒“满”。
 * 3. 新手七日童话嘉年华：登录第 N 天解锁第 N 页手账，每页两个小目标，做完领礼物（第 2 天史诗副武器、第 3 天限定气泡、
 *    第 5 天十连银星铃券、第 7 天自选传说（香槟金）神装宝箱）。目标进度来自经济系统的 track 事件（探险、跑酷、喂食、洗澡、祈福、公会、小游戏）。
 * 4. 上线回忆问候：奶蛙上线时提起你上次的经历（惜败哪个首领、打赢了、收了什么菜、宠蛋该敲了），一局会话最多一次。
 * 本机存档 localStorage naiwa-retention-v1；发东西都走原来的路（NaiwaHost.grant / NaiwaNestStore.tx / NaiwaExpGear.forge / NaiwaPets），先记“已领”再发，失败撤回标记。
 */
(function () {
  'use strict';
  if (window.NaiwaRetention) return;
  var KEY = 'naiwa-retention-v1', HOUR = 3600e3;
  var BAG = { hours: 8, cookiesPerHour: 60, gearEvery: 3, snackEvery: 3, minMin: 30 };
  // 0.10.206 特权卡加成：只加小行囊的最长攒的时间和饼干倍率（装备胚子、零食只跟时间走，不乘倍率）
  var BAG_CARD = { bag: { hours: 12, mult: 1.2, card: '月光旅人卡' }, bagplus: { hours: 16, mult: 1.3, card: '星河领主卡' } };
  function bagCfg() {
    var E = window.NaiwaEconomy, k = E && E.perk ? (E.perk('bagplus') ? 'bagplus' : E.perk('bag') ? 'bag' : '') : '';
    var c = k ? BAG_CARD[k] : null;
    return { hours: c ? c.hours : BAG.hours, mult: c ? c.mult : 1, card: c ? c.card : '' };
  }
  var DAYS = [
    { goals: [['expRun', 1, '去探险 1 局'], ['feed', 1, '喂奶蛙吃 1 次东西']], gift: [['cookies', 300], ['silver', 2], ['g:box0', 1]], name: '欢迎礼包', show: '饼干 300 · 银星铃券 ×2 · 装备宝箱' },
    { goals: [['runner', 2, '跑酷 2 局'], ['expWin', 1, '探险胜利 1 次']], gift: [['forge', 'weapon', 2]], name: '史诗副武器', show: '星紫品质副武器神装（带 1 条机制）' },
    { goals: [['bath', 1, '给奶蛙洗 1 次澡'], ['wish', 1, '祈福 1 次']], gift: [['item', 'b:nest-ribbon']], name: '限定气泡「嘉年华彩带」', show: '只在嘉年华送的对话气泡' },
    { goals: [['expRun', 2, '探险 2 局'], ['guild', 1, '公会出力 1 次']], gift: [['snack', 'gummy', 3], ['cookies', 500]], name: '宠物零食包', show: '草莓软糖 ×3 · 饼干 500' },
    { goals: [['expWin', 2, '探险胜利 2 次'], ['mini', 2, '玩 2 局小游戏']], gift: [['silver', 10]], name: '十连银星铃', show: '银星铃券 ×10（森灵池十连）' },
    { goals: [['feed', 2, '喂奶蛙 2 次'], ['bath', 1, '洗 1 次澡']], gift: [['g:box2', 1], ['g:tri', 1]], name: '神装宝箱', show: '精良装备宝箱 · 三合一神装宝箱' },
    { goals: [['expWin', 3, '探险胜利 3 次']], gift: [['g:pick3', 1], ['silver', 3]], name: '自选传说神装', show: '自选传说（香槟金）神装宝箱 · 银星铃券 ×3' }
  ];
  function H() { return window.NaiwaHost; }
  function day() { var h = H(); return h && h.day ? h.day() : new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t) { var h = H(); if (h && h.toast) h.toast(t); }
  function nextDayMs() { var t = Date.now() + 8 * 3600e3; return Math.ceil(t / 864e5) * 864e5 - 8 * 3600e3; }

  // ---------------------------------------------------------------- 存档
  var st = null;
  function blank() { return { v: 1, days: [], egg: { state: 'none', at: 0, ready: '', taps: 0, got: null }, bag: { t: Date.now() }, car: { start: '', prog: {}, claimed: {} }, mem: [], greet: 0, keys: [], mailClaimed: {} }; }
  function load() {
    if (st) return st;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
    if (!st || st.v !== 1) st = blank();
    var b = blank(); for (var k in b) if (st[k] == null) st[k] = b[k];
    if (!st.mailClaimed || typeof st.mailClaimed !== 'object') st.mailClaimed = {};
    if (!Array.isArray(st.days)) st.days = [];
    var d = day(); if (st.days.indexOf(d) < 0) { st.days.push(d); st.days = st.days.slice(-30); }
    if (!st.car.start) st.car.start = d;
    save(); return st;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch (e) { return false; } }

  // ---------------------------------------------------------------- 发东西（嘉年华 / 小行囊 / 邮箱均豁免双倍与限流）
  function exemptGrant(cookies, stars) {
    var h = H(); if (!h || !h.grant) return { cookies: 0, stars: 0 };
    return window.NaiwaSand && NaiwaSand.exempt
      ? NaiwaSand.exempt(function () { return h.grant(cookies, stars); })
      : h.grant(cookies, stars);
  }
  function grant(list, key) {
    var out = [], h = H(), S = window.NaiwaNestStore, E = window.NaiwaEconomy;
    var nest = [], ok = true;
    list.forEach(function (g) {
      var id = g[0];
      if (id === 'cookies') { if (h && h.grant) { exemptGrant(g[1], 0); out.push('饼干 +' + g[1]); } }
      else if (id === 'silver' || /^g:/.test(id) || id === 'item') nest.push(g);
      else if (id === 'snack') { if (window.NaiwaPets && NaiwaPets.creditItem) { var r = NaiwaPets.creditItem('snack', g[1], g[2], 'ret:' + key); if (r && r.ok) out.push('宠物零食 ×' + g[2]); } }
      else if (id === 'forge') {
        var PF = window.NaiwaExpProfile, FG = window.NaiwaExpGear && NaiwaExpGear.forge;
        if (PF && FG) { var rec = PF.load(), it = FG.add(rec, FG.make(g[1], g[2])); if (PF.save(rec)) out.push(FG.cfg.tiers[it.tier].name + '「' + FG.name(it) + '」（在探险的铁匠铺）'); else ok = false; }
      }
    });
    if (nest.length && S) {
      var r2 = S.tx(function (ns) {
        ns.wish = ns.wish || {}; var e = E ? E.ensure(ns) : null;
        nest.forEach(function (g) {
          if (g[0] === 'silver') ns.wish.tickets = (ns.wish.tickets | 0) + g[1];
          else if (g[0] === 'item') S.grant(g[1]);
          else if (e) { e.inv = e.inv || {}; e.inv[g[0]] = (e.inv[g[0]] | 0) + g[1]; }
        });
        return { ok: true };
      });
      if (!r2 || r2.ok === false) ok = false;
      else nest.forEach(function (g) { out.push(g[0] === 'silver' ? '银星铃券 ×' + g[1] : g[0] === 'item' ? '限定气泡' : (E && E.info ? (E.info(g[0]) || {}).name || '宝箱' : '宝箱') + ' ×' + g[1]); });
    }
    if (h && h.commit) h.commit();
    return { ok: ok, out: out };
  }

  // ---------------------------------------------------------------- 0.10.208 小窝邮箱（作者通知 & 补偿奖励）
  var MAIL_LABELS = {
    cookies: '饼干', sand: '星砂', dia: '虹彩星钻', silver: '银星铃券', gold: '金星铃券',
    blank: '星辰神铸胚', crown: '星冕碎晶', shards: '星辉碎晶', fubag: '星光旅团福袋',
    'g:box0': '青芽神装宝箱', 'g:box1': '晴空神装宝箱', 'g:box2': '星紫神装宝箱', 'g:box3': '香槟金神装宝箱',
    'g:tri': '三合一神装宝箱', 'g:pick3': '自选香槟金神装',
    'p:biscuit': '奶香小饼', 'p:gummy': '草莓软糖', 'p:lolly': '彩虹棒棒糖'
  };
  var mailState = { loaded: false, loading: false, err: '', unreadCount: 0, claimableCount: 0, mails: [], lastAt: 0, openId: '' };
  var mailBusy = false;

  function mailRewardName(id) {
    if (MAIL_LABELS[id]) return MAIL_LABELS[id];
    var E = window.NaiwaEconomy;
    var inf = E && E.info ? E.info(id) : null;
    return (inf && inf.name) || id;
  }
  function mailRewardIcon(id) {
    var E = window.NaiwaEconomy;
    if (E && E.ico) {
      if (['cookies', 'sand', 'dia', 'silver', 'gold', 'blank', 'crown', 'shards', 'fubag'].indexOf(id) >= 0) return E.ico(id, 22);
      if (id.indexOf('p:') === 0) return E.ico('snack', 22);
    }
    if (E && E.art && id.indexOf('g:') === 0) {
      var a = E.art(id, 26);
      if (a) return a;
    }
    return '<span class="rt-mic-fb">🎁</span>';
  }
  function fmtDateShort(ts) {
    if (!ts) return '';
    var d = new Date(ts + 8 * 3600000);
    return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日 ' + String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
  }
  function getCloudToken() {
    var cl = window.NaiwaAliyunCloud;
    if (!cl) return Promise.resolve('');
    var tok = '';
    try { tok = typeof cl.token === 'function' ? cl.token() : ''; } catch (e) {}
    if (tok) return Promise.resolve(tok);
    if (typeof cl.ensureAuth === 'function') {
      return Promise.resolve(cl.ensureAuth()).then(function () {
        try { return typeof cl.token === 'function' ? (cl.token() || '') : ''; } catch (e) { return ''; }
      }, function () { return ''; });
    }
    return Promise.resolve('');
  }
  function mailRequest(path, payload) {
    return getCloudToken().then(function (tok) {
      if (!tok) return { ok: false, error: '云端账号暂未连接，请稍后重试' };
      var fn = window.NaiwaSand && NaiwaSand.opsRequest;
      if (!fn) return { ok: false, error: '网络组件未就绪' };
      return fn(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify(payload || {})
      }).then(function (res) {
        if (res && res.data) return res.data;
        return { ok: false, error: '网络繁忙，请稍后再试' };
      }, function () {
        return { ok: false, error: '连接邮箱失败，请检查网络后重试' };
      });
    });
  }
  function grantMailRewards(rewards, mailId) {
    var s = load();
    if (mailId && s.mailClaimed[mailId]) return [];
    var out = [], h = H(), d = h && h.data ? h.data() : null, E = window.NaiwaEconomy, S = window.NaiwaNestStore;
    var ecoItems = [], nestItems = [], snacks = [];
    (rewards || []).forEach(function (row) {
      var id = row && row[0], n = Math.floor(Number(row && row[1]) || 0);
      if (!id || n <= 0) return;
      if (id === 'cookies') {
        var g1 = exemptGrant(n, 0);
        if (d && g1 && g1.cookies < n) d.cookies = (d.cookies | 0) + (n - g1.cookies);
        out.push('饼干 ×' + n);
      } else if (id === 'sand') {
        var g2 = exemptGrant(0, n);
        if (d && g2 && g2.stars < n) d.starSand = (d.starSand | 0) + (n - g2.stars);
        out.push('星砂 ×' + n);
      } else if (id === 'silver' || id === 'shards') {
        nestItems.push([id, n]);
      } else if (id.indexOf('p:') === 0) {
        snacks.push([id.slice(2), n, id]);
      } else if (['dia', 'gold', 'crown', 'blank', 'fubag'].indexOf(id) >= 0 || id.indexOf('g:') === 0) {
        ecoItems.push([id, n]);
      }
    });
    if (nestItems.length && S) {
      S.tx(function (ns) {
        ns.wish = ns.wish || {};
        nestItems.forEach(function (it) {
          if (it[0] === 'silver') ns.wish.tickets = (ns.wish.tickets | 0) + it[1];
          else if (it[0] === 'shards') ns.wish.shards = (ns.wish.shards | 0) + it[1];
        });
        return { ok: true };
      });
      nestItems.forEach(function (it) { out.push(mailRewardName(it[0]) + ' ×' + it[1]); });
    }
    if (ecoItems.length && E && E.tx) {
      E.tx(function (e) {
        ecoItems.forEach(function (it) {
          var id = it[0], n = it[1];
          if (id.indexOf('g:') === 0) { e.inv = e.inv || {}; e.inv[id] = (e.inv[id] | 0) + n; }
          else { e[id] = (e[id] | 0) + n; }
        });
        return { ok: true };
      });
      ecoItems.forEach(function (it) { out.push(mailRewardName(it[0]) + ' ×' + it[1]); });
    }
    snacks.forEach(function (sn) {
      var credited = false;
      if (window.NaiwaPets && NaiwaPets.creditItem) {
        var r = NaiwaPets.creditItem('snack', sn[0], sn[1], 'mail:' + (mailId || Date.now()));
        if (r && r.ok) credited = true;
      }
      if (!credited && E && E.tx) {
        E.tx(function (e) {
          e.owed = Array.isArray(e.owed) ? e.owed : [];
          e.owed.push({ k: 'snack', id: sn[0], n: sn[1], key: 'mail:' + (mailId || Date.now()) + ':' + sn[0] });
          return { ok: true };
        });
      }
      out.push(mailRewardName(sn[2]) + ' ×' + sn[1]);
    });
    if (mailId) { s.mailClaimed[mailId] = Date.now(); save(); }
    if (h && h.commit) h.commit();
    try {
      if (window.NaiwaAliyunCloud) {
        if (typeof NaiwaAliyunCloud.scheduleSync === 'function') NaiwaAliyunCloud.scheduleSync('mail-claim');
      }
    } catch (e) {}
    return out;
  }
  function recomputeMailCounts() {
    var u = 0, c = 0;
    (mailState.mails || []).forEach(function (m) {
      if (m.unread) u++;
      if (m.canClaim) c++;
    });
    mailState.unreadCount = u;
    mailState.claimableCount = c;
  }
  function syncMail(force) {
    var now = Date.now();
    if (mailState.loading) return Promise.resolve(mailState);
    if (!force && mailState.loaded && now - mailState.lastAt < 25000) return Promise.resolve(mailState);
    mailState.loading = true;
    mailState.err = '';
    return mailRequest('/api/v3/ops/mail/list', {}).then(function (data) {
      mailState.loading = false;
      mailState.lastAt = Date.now();
      if (data && data.ok) {
        mailState.loaded = true;
        mailState.mails = Array.isArray(data.mails) ? data.mails : [];
        mailState.unreadCount = Number(data.unreadCount) || 0;
        mailState.claimableCount = Number(data.claimableCount) || 0;
      } else {
        mailState.err = (data && data.error) || '暂时无法拉取邮箱';
      }
      paint();
      rerenderOpenSheet();
      return mailState;
    });
  }
  function markMailRead(m) {
    if (!m || !m.unread) return;
    m.unread = false;
    m.readAt = Date.now();
    recomputeMailCounts();
    paint();
    mailRequest('/api/v3/ops/mail/read', { mailId: m.mailId });
  }
  function claimOneMail(mailId) {
    if (mailBusy) return;
    mailBusy = true;
    mailRequest('/api/v3/ops/mail/claim', { mailId: mailId }).then(function (data) {
      mailBusy = false;
      if (!data || !data.ok) {
        toast((data && data.error) || '领取失败，请稍后重试');
        return;
      }
      var m = null;
      for (var i = 0; i < mailState.mails.length; i++) if (mailState.mails[i].mailId === mailId) { m = mailState.mails[i]; break; }
      if (m) { m.claimedAt = data.claimedAt || Date.now(); m.readAt = m.readAt || m.claimedAt; m.canClaim = false; m.unread = false; }
      recomputeMailCounts();
      if (data.alreadyClaimed) {
        toast('这封邮件的奖励已经领过啦');
      } else {
        var got = grantMailRewards(data.rewards || [], mailId);
        try { if (window.NaiwaSfx) NaiwaSfx.play('jackpot'); } catch (e) {}
        toast(got.length ? ('已领取：' + got.join('，')) : '已领取奖励');
      }
      paint();
      if (el && !el.modal.hidden && el.sheet.classList.contains('mail-detail')) openMailDetail(mailId);
      else rerenderOpenSheet();
    });
  }
  function claimAllMails() {
    if (mailBusy) return;
    mailBusy = true;
    mailRequest('/api/v3/ops/mail/claim-all', {}).then(function (data) {
      mailBusy = false;
      if (!data || !data.ok) {
        toast((data && data.error) || '一键领取失败，请稍后重试');
        return;
      }
      var claimed = Array.isArray(data.mails) ? data.mails : [];
      if (!claimed.length) {
        toast('当前没有可领取的邮件奖励');
        syncMail(true);
        return;
      }
      var gotSummary = [];
      claimed.forEach(function (cm) {
        var got = grantMailRewards(cm.rewards || [], cm.mailId);
        for (var i = 0; i < got.length; i++) gotSummary.push(got[i]);
        for (var j = 0; j < mailState.mails.length; j++) {
          if (mailState.mails[j].mailId === cm.mailId) {
            mailState.mails[j].claimedAt = cm.claimedAt || Date.now();
            mailState.mails[j].readAt = mailState.mails[j].readAt || mailState.mails[j].claimedAt;
            mailState.mails[j].canClaim = false;
            mailState.mails[j].unread = false;
          }
        }
      });
      recomputeMailCounts();
      try { if (window.NaiwaSfx) NaiwaSfx.play('jackpot'); } catch (e) {}
      toast('一键领取 ' + claimed.length + ' 封：' + (gotSummary.slice(0, 4).join('，') + (gotSummary.length > 4 ? ' 等' : '')));
      paint();
      openMail();
    });
  }
  function rerenderOpenSheet() {
    if (!el || el.modal.hidden) return;
    if (el.sheet.classList.contains('welfare')) openWelfare();
    else if (el.sheet.classList.contains('mail')) openMail();
  }

  // ---------------------------------------------------------------- 回忆
  function note(kind, data) {
    var s = load(); s.mem.unshift({ k: kind, t: Date.now(), d: data || {} }); s.mem = s.mem.slice(0, 8); save();
  }
  function onExp(o) {
    if (!o || o.special || o.tour) return;
    note('exp', o);
    var s = load();
    if (o.chIndex === 0 && o.reachedBoss && s.egg.state === 'none' && !o.tower) {
      s.egg = { state: 'wait', at: Date.now(), ready: new Date(nextDayMs() + 8 * 3600e3).toISOString().slice(0, 10), taps: 0, got: null };
      save(); eggPending = true;
    }
  }
  var eggPending = false;
  function greetLine() {
    var s = load(), E = s.egg;
    if (E.state === 'wait' && day() >= E.ready) return '我们的星纹宠蛋在动诶……快来左下角敲敲看！';
    var m = s.mem.filter(function (x) { return Date.now() - x.t < 3 * 864e5 && Date.now() - x.t > 5 * 60e3; })[0];
    if (m && m.k === 'exp' && m.d.bossName) {
      if (m.d.won) return '上次我们把' + m.d.bossName + '打成了一地糖果！今天也一起去探险吗？';
      if (m.d.bossHp > 0 && m.d.bossHp <= 35) return '上次差一点就打赢' + m.d.bossName + '了，它只剩 ' + m.d.bossHp + '% 的血！今天再去试试？';
      if (m.d.reachedBoss) return '上次的' + m.d.bossName + '好凶……我们去铁匠铺把装备合一合，再去报仇！';
    }
    if (m && m.k === 'farm') return '上次收的' + m.d.crop + '好甜呀～ 小院的菜地也要记得去看看哦。';
    if (m && m.k === 'egg') return '从星纹宠蛋里出来的' + m.d.name + '，好像很喜欢这里～';
    var cd = carToday(); if (cd && cd.ready) return '嘉年华第 ' + cd.n + ' 天的礼物准备好啦，在右边的「福利」里～';
    return '';
  }

  // ---------------------------------------------------------------- 七日嘉年华
  function carDayN() { return Math.min(7, load().days.length); }
  function carOn() { var s = load(); var all = DAYS.every(function (d, i) { return s.car.claimed[i + 1]; }); return !all && s.days.length <= 21; }
  function goalN(n, gi) { return (load().car.prog[n] || {})[gi] | 0; }
  function dayState(n) {
    var s = load(), D = DAYS[n - 1];
    if (n > carDayN()) return { n: n, lock: true };
    var done = D.goals.every(function (g, gi) { return goalN(n, gi) >= g[1]; });
    return { n: n, lock: false, done: done, claimed: !!s.car.claimed[n], ready: done && !s.car.claimed[n] };
  }
  function carToday() { for (var n = 1; n <= carDayN(); n++) { var x = dayState(n); if (x.ready) return x; } return null; }
  function track(ev, n, key) {
    var s = load();
    if (key) { if (s.keys.indexOf(key) >= 0) return; s.keys.push(key); s.keys = s.keys.slice(-200); }
    for (var d = 1; d <= carDayN(); d++) {
      if (s.car.claimed[d]) continue;
      DAYS[d - 1].goals.forEach(function (g, gi) { if (g[0] === ev) { var p = s.car.prog[d] || (s.car.prog[d] = {}); p[gi] = Math.min(g[1], (p[gi] | 0) + (n || 1)); } });
    }
    save(); paint();
  }
  function claimDay(n) {
    var s = load(), x = dayState(n); if (!x.ready) return;
    s.car.claimed[n] = 1; save();
    var r = grant(DAYS[n - 1].gift, 'car' + n);
    if (!r.ok) { delete s.car.claimed[n]; save(); toast('礼物没发成功，稍后再试'); return; }
    note('car', { n: n });
    toast('嘉年华第 ' + n + ' 天：' + r.out.join('，'));
    renderCar(); paint();
  }

  // ---------------------------------------------------------------- 巡游小行囊
  function bagInfo() {
    var s = load(), c = bagCfg(), ms = Math.min(c.hours * HOUR, Date.now() - (s.bag.t || Date.now())), h = ms / HOUR;
    return { ms: ms, hours: c.hours, mult: c.mult, card: c.card, frac: ms / (c.hours * HOUR), full: ms >= c.hours * HOUR, ready: ms >= BAG.minMin * 60e3,
      cookies: Math.floor(h * BAG.cookiesPerHour * c.mult), gear: Math.floor(h / BAG.gearEvery), snack: Math.floor(h / BAG.snackEvery) };
  }
  function bagCollect() {
    var s = load(), b = bagInfo();
    if (!b.ready) { toast('小行囊还瘪瘪的，过一会儿再来'); return; }
    var key = 'bag' + s.bag.t; s.bag.t = Date.now(); save();
    var list = [['cookies', b.cookies]]; if (b.snack) list.push(['snack', 'biscuit', b.snack]);
    var r = grant(list, key), extra = [];
    if (b.gear) { var PF = window.NaiwaExpProfile, FG = window.NaiwaExpGear && NaiwaExpGear.forge; if (PF && FG) { var rec = PF.load(); for (var i = 0; i < b.gear; i++) FG.add(rec, FG.make(null, 0)); if (PF.save(rec)) extra.push('神装胚子 ×' + b.gear); } }
    toast('小行囊：' + r.out.concat(extra).join('，'));
    closeSheet(); paint();
  }

  // ---------------------------------------------------------------- 星纹宠蛋
  function eggTap() {
    var s = load(), E = s.egg;
    if (E.state !== 'wait') return;
    if (day() < E.ready) { var left = nextDayMs() - Date.now(); toast('星纹宠蛋还在长大，北京时间明天就能敲开（还有 ' + Math.floor(left / HOUR) + ' 小时 ' + Math.ceil(left % HOUR / 60e3) + ' 分）'); wobble(); return; }
    E.taps++; save(); wobble(true);
    if (E.taps < 3) { try { if (window.NaiwaSfx) NaiwaSfx.play('tick'); } catch (e) {} return; }
    // 敲开：一半史诗副武器，一半异色宠物
    var got = null;
    if (Math.random() < 0.5 && window.NaiwaExpGear && window.NaiwaExpProfile) {
      var FG = NaiwaExpGear.forge, PF = NaiwaExpProfile, rec = PF.load(), it = FG.add(rec, FG.make('weapon', 2));
      if (PF.save(rec)) got = { kind: 'gear', name: FG.cfg.tiers[it.tier].name + '「' + FG.name(it) + '」', tip: '史诗品质的副武器神装，已经放进探险的铁匠铺' };
    }
    if (!got && window.NaiwaPets) {
      var sp = (NaiwaPets.species() || []).filter(function (q) { return q.id !== 'egg'; }), q = sp[(Math.random() * sp.length) | 0];
      var cols = ((NaiwaPets.config.colors || {}).shiny || []), c = cols[(Math.random() * cols.length) | 0];
      if (q) { var r = NaiwaPets.creditPet(q.id, c ? c.id : 'base', 'egg:' + E.at); if (r && r.ok) got = { kind: 'pet', name: (c ? c.name + ' · ' : '') + q.name, tip: '异色宠物，已经住进你的小窝（宠物面板里看看）' }; }
    }
    if (!got) { E.taps = 2; save(); toast('蛋壳有点硬，再敲一下试试'); return; }
    E.state = 'done'; E.got = got; save();
    note('egg', { name: got.name });
    reveal(got); paint();
  }

  // ---------------------------------------------------------------- 界面
  var el = null;
  var EGG_SVG = '<svg viewBox="0 0 80 96" aria-hidden="true"><defs><radialGradient id="rtEg" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fffdf3"/><stop offset=".65" stop-color="#f3e6ff"/><stop offset="1" stop-color="#d9c8f2"/></radialGradient></defs>' +
    '<path d="M40 6C22 6 8 38 8 58c0 18 14 32 32 32s32-14 32-32C72 38 58 6 40 6z" fill="url(#rtEg)" stroke="#5a4636" stroke-width="3"/>' +
    '<g fill="#f2c450" stroke="#5a4636" stroke-width="1.4" stroke-linejoin="round"><path d="M28 40l2.5 5 5.5.8-4 3.9 1 5.4-5-2.6-5 2.6 1-5.4-4-3.9 5.5-.8z"/><path d="M52 58l1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z"/><path d="M45 26l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z"/></g>' +
    '<path class="rt-crack" d="M24 50l8 6 6-6 7 7 7-5 6 6" fill="none" stroke="#5a4636" stroke-width="2.4" stroke-linejoin="round"/></svg>';
  var BAG_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 18c0-6 4-10 10-10s10 4 10 10" fill="none" stroke="#5a4636" stroke-width="3" stroke-linecap="round"/><path class="rt-bagbody" d="M12 22h40l4 30c0 4-3 6-7 6H15c-4 0-7-2-7-6z" fill="#f3e3c6" stroke="#5a4636" stroke-width="3" stroke-linejoin="round"/><path d="M12 30h40" stroke="#c9a27a" stroke-width="2.4"/><circle cx="32" cy="38" r="5" fill="#f2c450" stroke="#5a4636" stroke-width="2"/></svg>';
  function ensureUi() {
    if (el && el.egg.isConnected) return el;
    var root = document.createElement('div'); root.className = 'rt-layer';
    root.innerHTML = '<button type="button" class="rt-egg" hidden aria-label="星纹神秘宠蛋">' + EGG_SVG + '<small></small></button>' +
      '<button type="button" class="rt-bag" hidden aria-label="巡游小行囊">' + BAG_SVG + '<em hidden>满</em></button>' +
      '<div class="rt-modal" hidden><div class="rt-bg"></div><section class="rt-sheet" role="dialog"></section></div>';
    document.body.appendChild(root);
    el = { root: root, egg: root.querySelector('.rt-egg'), bag: root.querySelector('.rt-bag'), modal: root.querySelector('.rt-modal'), sheet: root.querySelector('.rt-sheet') };
    el.egg.addEventListener('click', function (e) { e.stopPropagation(); eggTap(); });
    el.bag.addEventListener('click', function (e) { e.stopPropagation(); openBag(); });
    root.querySelector('.rt-bg').addEventListener('click', closeSheet);
    el.sheet.addEventListener('click', function (e) {
      var b = e.target.closest('[data-rt]'); if (!b) return;
      var k = b.dataset.rt;
      if (k === 'close') closeSheet();
      else if (k === 'bag') bagCollect();
      else if (k === 'welfare') openWelfare();
      else if (k === 'car') openCar();
      else if (k === 'openbag') openBag();
      else if (k === 'mail') { openMail(); syncMail(true); }
      else if (k === 'mail-refresh') { syncMail(true); }
      else if (k === 'mail-claim-all') { claimAllMails(); }
      else if (k.indexOf('mail-open:') === 0) { openMailDetail(k.slice(10)); }
      else if (k.indexOf('mail-claim:') === 0) { claimOneMail(k.slice(11)); }
      else if (k === 'cards') { closeSheet(); if (window.NaiwaShop) NaiwaShop.open('cards'); }
      else if (k.indexOf('day:') === 0) claimDay(+k.slice(4));
    });
    ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { root.addEventListener(t, function (e) { if (e.target.closest('button,.rt-sheet')) e.stopPropagation(); }, { passive: true }); });
    return el;
  }
  function onHome() {
    var h = H(); if (!h || !h.data || !h.data()) return false;
    if (h.currentTab && h.currentTab() !== 'companion') return false;
    var w = document.getElementById('sandWallet'); if (!w || !w.offsetParent) return false;
    var dE = document.documentElement;
    if (dE.classList.contains('xp-on') || dE.classList.contains('wd-on') || document.querySelector('.town-layer:not([hidden]), #nwBoot:not([hidden])')) return false;
    var stg = document.getElementById('stage'); if (stg && stg.classList.contains('bp-bath')) return false;
    return true;
  }
  function paint() {
    if (!el) return;
    var on = onHome(), s = load();
    el.root.classList.toggle('on', on);
    // 蛋
    var E = s.egg; el.egg.hidden = !(on && E.state === 'wait');
    if (!el.egg.hidden) {
      var ready = day() >= E.ready; el.egg.classList.toggle('ready', ready); el.egg.dataset.taps = E.taps;
      var sm = el.egg.querySelector('small');
      if (ready) sm.textContent = E.taps ? '再敲 ' + (3 - E.taps) + ' 下！' : '敲开它！';
      else { var left = nextDayMs() - Date.now(); sm.textContent = '明天敲开 · ' + Math.floor(left / HOUR) + ':' + String(Math.floor(left % HOUR / 60e3)).padStart(2, '0'); }
    }
    // 行囊：攒够能收的时候才露出来（不到半小时、刚收完都不显示）
    var b = bagInfo(); el.bag.hidden = !(on && b.ready);
    el.bag.style.setProperty('--fill', (0.82 + b.frac * 0.3).toFixed(3));
    el.bag.classList.toggle('full', b.full); el.bag.querySelector('em').hidden = !b.full;
    welfareEntry();
  }
  // ---------------------------------------------------------------- 0.10.206 福利：右侧胶囊里的入口，里面是小窝邮箱、七日嘉年华、巡游小行囊、星纹宠蛋
  var GIFT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M3 7.5h18v3H3zM12 7.5V20M12 7.5C10 4 6.5 4.5 7.2 6.6 7.7 8 12 7.5 12 7.5zM12 7.5c2-3.5 5.5-3 4.8-.9C16.3 8 12 7.5 12 7.5z"/></svg>';
  function welfareDot() {
    var b = bagInfo(), E = load().egg;
    return mailState.unreadCount > 0 || mailState.claimableCount > 0 || !!carToday() || b.full || (E.state === 'wait' && day() >= E.ready);
  }
  function welfareEntry() {
    var side = document.querySelector('#stage .side-tools'); if (!side) return;
    var w = side.querySelector('.nw-welfare-entry');
    if (!w) {
      w = document.createElement('button'); w.type = 'button'; w.className = 'round-tool nw-welfare-entry'; w.setAttribute('aria-label', '福利：小窝邮箱、七日嘉年华、巡游小行囊、星纹宠蛋');
      w.innerHTML = GIFT_SVG + '<span>福利</span><i hidden></i>';
      w.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openWelfare(); syncMail(false); });
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { w.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
      side.insertBefore(w, side.firstChild);
    }
    w.querySelector('i').hidden = !welfareDot();
  }
  function boostBannerHtml() {
    if (!window.NaiwaSand || !NaiwaSand.boosts) return '';
    var st2 = NaiwaSand.boosts();
    if (!st2 || !st2.any) return '';
    var fmt = NaiwaSand.fmtLeft || function () { return '进行中'; };
    var tags = [];
    if (st2.sand && st2.sand.active) tags.push('✨ 星砂 ×' + st2.sand.mult + '（' + fmt(st2.sand.remainingMs) + '）');
    if (st2.cookies && st2.cookies.active) tags.push('🍪 饼干 ×' + st2.cookies.mult + '（' + fmt(st2.cookies.remainingMs) + '）');
    return '<div class="rt-boost-bar"><b>⚡ 全服福利生效中</b><small>' + esc(tags.join(' · ')) + '</small></div>';
  }
  function openWelfare() {
    var s = load(), b = bagInfo(), E = s.egg, rows = boostBannerHtml();
    var mHot = mailState.claimableCount > 0 || mailState.unreadCount > 0;
    var mSub = mailState.claimableCount > 0
      ? ('有 ' + mailState.claimableCount + ' 封邮件含可领奖励' + (mailState.unreadCount > mailState.claimableCount ? '，共 ' + mailState.unreadCount + ' 封未读' : ''))
      : mailState.unreadCount > 0
        ? ('有 ' + mailState.unreadCount + ' 封未读作者通知')
        : mailState.loaded
          ? (mailState.mails.length ? ('共 ' + mailState.mails.length + ' 封来信 · 通知与补偿礼物都在这里') : '作者公告、维护补偿与活动礼物都会寄到这里')
          : '查看作者通知与补偿礼物';
    rows += '<div class="rt-wrow mail' + (mHot ? ' hot' : '') + '"><div class="rt-wm"><b>小窝邮箱' + (mHot ? '<em class="rt-pill">' + (mailState.claimableCount || mailState.unreadCount) + '</em>' : '') + '</b><small>' + esc(mSub) + '</small></div>' +
      '<button type="button" class="rt-btn' + (mHot ? ' pri' : '') + '" data-rt="mail">' + (mHot ? '去查收' : '打开') + '</button></div>';
    if (carOn()) {
      var cd = carToday();
      rows += '<div class="rt-wrow car' + (cd ? ' hot' : '') + '"><div class="rt-wm"><b>新手七日嘉年华</b><small>第 ' + carDayN() + ' / 7 天 · 每天两个小目标，第 7 天送自选传说神装' + (cd ? ' · 有礼物可以领' : '') + '</small></div>' +
        '<button type="button" class="rt-btn' + (cd ? ' pri' : '') + '" data-rt="car">' + (cd ? '去领礼物' : '看看') + '</button></div>';
    }
    var mins = Math.floor(b.ms / 60e3);
    rows += '<div class="rt-wrow' + (b.ready ? ' hot' : '') + '"><div class="rt-wm"><b>巡游小行囊</b><small>' +
      (b.ready ? '攒了 ' + (mins >= 60 ? Math.floor(mins / 60) + ' 小时 ' + mins % 60 + ' 分' : mins + ' 分钟') + '：饼干 ' + b.cookies + (b.gear ? ' · 神装胚子 ' + b.gear : '') + (b.snack ? ' · 宠物零食 ' + b.snack : '') : '离线也会慢慢攒，满半小时就能收') +
      '<br>最多攒 ' + b.hours + ' 小时' + (b.card ? '（' + esc(b.card) + '加成：饼干 ×' + b.mult + '）' : window.__NAIWA_WEB_EDITION__ ? '' : '；特权卡可以攒得更久') + '</small></div>' +
      (b.ready ? '<button type="button" class="rt-btn pri" data-rt="openbag">去收</button>' : window.__NAIWA_WEB_EDITION__ ? '<button type="button" class="rt-btn" disabled>积攒中</button>' : '<button type="button" class="rt-btn" data-rt="cards">特权卡</button>') + '</div>';
    var et = E.state === 'none' ? '第一次打到第 1 章的首领布丁国王（输赢都算）就会得到一枚，只有一次。'
      : E.state === 'wait' ? (day() >= E.ready ? '可以敲开啦！就在小窝左下角，点 3 下。' : '北京时间明天就能敲开，摆在小窝左下角。')
      : '已经敲开：' + esc((E.got || {}).name || '');
    rows += '<div class="rt-wrow egg"><div class="rt-wm"><b>星纹宠蛋</b><small>' + et + '<br>敲开随机得一件史诗副武器神装或一只异色宠物。</small></div></div>';
    openSheet('<header><b>福利</b><button type="button" class="rt-x" data-rt="close" aria-label="关闭">×</button></header><div class="rt-wlist">' + rows + '</div>', 'welfare');
  }
  function openMail() {
    var mails = mailState.mails || [];
    var topAct = mailState.claimableCount > 0
      ? '<button type="button" class="rt-btn pri rt-mail-all" data-rt="mail-claim-all">一键领取全部奖励（' + mailState.claimableCount + ' 封）</button>'
      : '';
    var listHtml = '';
    if (mailState.loading && !mailState.loaded) {
      listHtml = '<div class="rt-mempty">正在打开小窝邮箱…</div>';
    } else if (mailState.err && !mails.length) {
      listHtml = '<div class="rt-mempty"><p>' + esc(mailState.err) + '</p><button type="button" class="rt-btn" data-rt="mail-refresh">重新加载</button></div>';
    } else if (!mails.length) {
      listHtml = '<div class="rt-mempty"><p>邮箱里干干净净，暂时还没有新来信～</p><button type="button" class="rt-btn" data-rt="mail-refresh">刷新一下</button></div>';
    } else {
      listHtml = '<div class="rt-mlist">' + mails.map(function (m) {
        var tag = m.canClaim ? '<em class="rt-mtag gift">可领奖</em>'
          : m.unread ? '<em class="rt-mtag new">未读</em>'
          : m.claimedAt ? '<em class="rt-mtag done">已领</em>'
          : '<em class="rt-mtag read">已读</em>';
        var prev = String(m.body || '').replace(/\s+/g, ' ').slice(0, 42);
        var rews = (m.rewards && m.rewards.length)
          ? '<div class="rt-mrews">' + m.rewards.slice(0, 4).map(function (r) {
              return '<span>' + mailRewardIcon(r[0]) + '<b>' + esc(mailRewardName(r[0])) + ' ×' + r[1] + '</b></span>';
            }).join('') + (m.rewards.length > 4 ? '<span>+' + (m.rewards.length - 4) + ' 项</span>' : '') + '</div>'
          : '';
        return '<button type="button" class="rt-mcard' + (m.canClaim || m.unread ? ' hot' : '') + (m.claimedAt ? ' got' : '') + '" data-rt="mail-open:' + esc(m.mailId) + '">' +
          '<div class="rt-mhead"><b>' + (m.unread || m.canClaim ? '<i class="rt-mdot"></i>' : '') + esc(m.title) + '</b>' + tag + '</div>' +
          '<p class="rt-mprev">' + esc(prev) + (String(m.body || '').length > 42 ? '…' : '') + '</p>' +
          rews +
          '<div class="rt-mfoot"><span>' + esc(m.sender || '奶蛙小窝作者') + '</span><span>' + esc(fmtDateShort(m.createdAt)) + '</span></div>' +
        '</button>';
      }).join('') + '</div>';
    }
    openSheet(
      '<header><button type="button" class="rt-x rt-back" data-rt="welfare" aria-label="返回福利">‹</button><b>小窝邮箱</b>' +
        '<div class="rt-hacts"><button type="button" class="rt-x rt-ref" data-rt="mail-refresh" aria-label="刷新邮箱">↻</button><button type="button" class="rt-x" data-rt="close" aria-label="关闭">×</button></div></header>' +
      topAct + listHtml,
      'mail'
    );
  }
  function openMailDetail(mailId) {
    var m = null;
    for (var i = 0; i < mailState.mails.length; i++) if (mailState.mails[i].mailId === mailId) { m = mailState.mails[i]; break; }
    if (!m) { openMail(); return; }
    mailState.openId = mailId;
    markMailRead(m);
    var bodyHtml = esc(m.body || '').replace(/\n/g, '<br>');
    var expTxt = m.expiresAt ? ('领取截止：' + fmtDateShort(m.expiresAt)) : '长期有效';
    var rewBox = '';
    if (m.rewards && m.rewards.length) {
      rewBox = '<div class="rt-md-rews"><div class="rt-md-rlbl">附件礼物</div><div class="rt-md-rgrid">' +
        m.rewards.map(function (r) {
          return '<div class="rt-md-ritem">' + mailRewardIcon(r[0]) + '<div><b>' + esc(mailRewardName(r[0])) + '</b><small>×' + r[1] + '</small></div></div>';
        }).join('') + '</div></div>';
    }
    var footBtn = m.canClaim
      ? '<button type="button" class="rt-btn pri" data-rt="mail-claim:' + esc(m.mailId) + '">领取奖励</button>'
      : m.claimedAt
        ? '<button type="button" class="rt-btn" disabled>已领取奖励（' + esc(fmtDateShort(m.claimedAt)) + '）</button>'
        : '<button type="button" class="rt-btn pri" data-rt="mail">我知道啦</button>';
    openSheet(
      '<header><button type="button" class="rt-x rt-back" data-rt="mail" aria-label="返回邮箱">‹</button><b>邮件详情</b><button type="button" class="rt-x" data-rt="close" aria-label="关闭">×</button></header>' +
      '<div class="rt-md-head"><h3>' + esc(m.title) + '</h3><small>' + esc(m.sender || '奶蛙小窝作者') + ' · ' + esc(fmtDateShort(m.createdAt)) + ' · ' + esc(expTxt) + '</small></div>' +
      '<div class="rt-md-body">' + bodyHtml + '</div>' +
      rewBox + footBtn,
      'mail-detail'
    );
  }
  function openSheet(html, cls) { ensureUi(); el.sheet.className = 'rt-sheet ' + (cls || ''); el.sheet.innerHTML = html; el.modal.hidden = false; }
  function closeSheet() { if (el) el.modal.hidden = true; }
  function openBag() {
    var b = bagInfo(), mins = Math.floor(b.ms / 60e3);
    openSheet('<header><b>巡游小行囊</b><button type="button" class="rt-x" data-rt="close" aria-label="关闭">×</button></header>' +
      '<p class="rt-lead">奶蛙不在线的时候，小星灵背着它四处巡游。离上次收下 ' + (mins >= 60 ? Math.floor(mins / 60) + ' 小时 ' + mins % 60 + ' 分' : mins + ' 分钟') + (b.full ? '，已经装满（最多 ' + b.hours + ' 小时）' : '，最多攒 ' + b.hours + ' 小时') + (b.card ? '（' + esc(b.card) + '：饼干 ×' + b.mult + '）' : '') + '。</p>' +
      '<i class="rt-fill"><u style="width:' + Math.round(b.frac * 100) + '%"></u></i>' +
      '<ul class="rt-items"><li><b>饼干</b><em>' + b.cookies + '</em></li><li><b>神装胚子</b><em>' + b.gear + '</em></li><li><b>宠物零食</b><em>' + b.snack + '</em></li></ul>' +
      '<button type="button" class="rt-btn pri" data-rt="bag"' + (b.ready ? '' : ' disabled') + '>收下</button>', 'bag');
  }
  function renderCar() {
    if (!el || el.modal.hidden || !el.sheet.classList.contains('car')) return;
    openCar();
  }
  function openCar() {
    var s = load(), today = carDayN();
    var cards = DAYS.map(function (D, i) {
      var n = i + 1, x = dayState(n);
      var goals = D.goals.map(function (g, gi) { var v = x.lock ? 0 : goalN(n, gi); return '<li class="' + (v >= g[1] ? 'ok' : '') + '"><span>' + esc(g[2]) + '</span><em>' + v + ' / ' + g[1] + '</em></li>'; }).join('');
      return '<div class="rt-day' + (x.lock ? ' lock' : '') + (x.claimed ? ' got' : '') + (n === 7 ? ' big' : '') + '"><div class="rt-dh"><b>第 ' + n + ' 天</b>' + (x.claimed ? '<i class="rt-stamp">已领</i>' : '') + '</div>' +
        '<p class="rt-gift"><b>' + esc(D.name) + '</b><small>' + esc(D.show) + '</small></p>' +
        (x.lock ? '<p class="rt-lockt">登录第 ' + n + ' 天解锁</p>' : '<ul class="rt-goals">' + goals + '</ul>' + (x.claimed ? '' : '<button type="button" class="rt-btn' + (x.ready ? ' pri' : '') + '" data-rt="day:' + n + '"' + (x.ready ? '' : ' disabled') + '>' + (x.ready ? '领取礼物' : '做完小目标就能领') + '</button>')) + '</div>';
    }).join('');
    openSheet('<header><button type="button" class="rt-x rt-back" data-rt="welfare" aria-label="返回福利">‹</button><b>新手七日童话嘉年华</b><button type="button" class="rt-x" data-rt="close" aria-label="关闭">×</button></header>' +
      '<p class="rt-lead">登录第几天就翻开第几页手账，每页两个小目标。今天是第 ' + today + ' 天。</p><div class="rt-days">' + cards + '</div>', 'car');
  }
  function reveal(got) {
    openSheet('<div class="rt-reveal"><div class="rt-burst"></div><b>' + (got.kind === 'pet' ? '孵出了异色宠物！' : '敲出了史诗神装！') + '</b><p class="rt-got">' + esc(got.name) + '</p><small>' + esc(got.tip) + '</small>' +
      '<button type="button" class="rt-btn pri" data-rt="close">好耶</button></div>', 'reveal');
    try { if (window.NaiwaSfx) NaiwaSfx.play('jackpot'); } catch (e) {}
  }
  function wobble(hard) { el.egg.classList.remove('wob', 'hit'); void el.egg.offsetWidth; el.egg.classList.add(hard ? 'hit' : 'wob'); }

  // ---------------------------------------------------------------- 启动
  var greeted = false, readyAt = 0;
  function tick() {
    ensureUi(); paint();
    if (!greeted && onHome() && !document.querySelector('.ns-card:not([hidden])')) {
      if (!readyAt) readyAt = Date.now();
      else if (Date.now() - readyAt > 2500) {
        greeted = true; var s = load();
        if (Date.now() - (s.greet || 0) > 20 * 60e3) { var line = greetLine(); if (line) { s.greet = Date.now(); save(); var h = H(); if (h && h.say) h.say(line); } }
      }
    } else if (!onHome()) readyAt = 0;
  }
  function boot() {
    if (!window.NaiwaHost || !NaiwaHost.when) { setTimeout(boot, 400); return; }
    NaiwaHost.when(function () {
      load(); ensureUi(); setInterval(tick, 1000); tick();
      var E = window.NaiwaEconomy; if (E && E.on) E.on(function (why, d) { if (why === 'track' && d) track(d.ev, d.n, d.key); });
      setTimeout(function () { syncMail(false); }, 1800);
      setInterval(function () { if (!document.hidden) syncMail(false); }, 90000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) syncMail(false); });
      window.addEventListener('naiwa:boosts', function () { rerenderOpenSheet(); });
    });
  }

  window.NaiwaRetention = {
    version: '0.3.0', key: KEY, days: DAYS, bagCard: BAG_CARD,
    note: note, onExp: onExp, track: track,
    open: { bag: openBag, carnival: openCar, welfare: openWelfare, mail: function () { openMail(); syncMail(true); } },
    syncMail: syncMail,
    mailState: function () { return { loaded: mailState.loaded, unreadCount: mailState.unreadCount, claimableCount: mailState.claimableCount, count: mailState.mails.length }; },
    state: function () { var s = load(); return { days: s.days.length, egg: s.egg, bag: bagInfo(), car: DAYS.map(function (d, i) { return dayState(i + 1); }), mail: { unread: mailState.unreadCount, claimable: mailState.claimableCount, total: mailState.mails.length }, greet: greetLine() }; },
    debug: null
  };
  boot();
})();
