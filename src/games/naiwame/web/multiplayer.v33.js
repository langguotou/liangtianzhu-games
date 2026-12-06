/* 联机对战（v31 对手位空着时显示「+」，点它邀请好友；__naiwaMPUI.join(房间号)；v30 对比条位置按游戏 HUD 算，手机上放到左上角距离 / 金币下面；v29 比赛时顶部正中加蓝红对比条 + 轮换道具提示；v26 倒数留在对战台、没人时按钮叫"开始匹配"；v25 对手身影显示对方道具；v24 对战台加回自定义距离；v22 对战台：全屏背景、按钮在角色台下面、好友在时房主选距离）+ 同图竞速。游戏本体通过 window.__naiwaMP 暴露接口。 */
(() => {
  'use strict';
  const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#cc5de8', '#ffa94d', '#22b8cf'];
  const SEND_MS = 50; // 每秒 20 次
  const $ = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
  const store = {
    get(k, d) { try { return localStorage.getItem('naiwamp:' + k) || d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('naiwamp:' + k, v); } catch {} },
  };

  let ws = null, you = null, room = null, connecting = null;
  // 时钟对齐：serverNow() ≈ 服务器的 Date.now()；位置包带这个时间，接收方就知道包是多久以前发的
  let clockOffset = 0, clockSynced = false, clockTimer = 0;
  const clockSamples = [];
  function serverNow() { return performance.now() + clockOffset; }
  function syncClock(times) {
    for (let i = 0; i < times; i += 1) setTimeout(() => send({ t: 'ping', at: performance.now() }), i * 150);
  }
  function onPong(m) {
    const now = performance.now();
    const rtt = now - Number(m.at);
    if (!Number.isFinite(rtt) || rtt < 0 || !Number.isFinite(Number(m.st))) return;
    clockSamples.push({ rtt, offset: Number(m.st) + rtt / 2 - now });
    if (clockSamples.length > 8) clockSamples.shift();
    // 取往返最快的那次：它的单程延迟估得最准
    const best = clockSamples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
    clockOffset = best.offset;
    clockSynced = true;
  }
  let inMatch = false, resultShowing = false, reportedDead = false, sendTimer = 0, countdownTimer = 0;
  let searching = false, searchTimer = 0;
  const players = new Map();

  // ---------- DOM ----------
  const root = $('div', 'mp-root');
  const entry = $('button', 'mp-entry', '双人对战');
  const board = $('div', 'mp-board');
  const labels = $('div', 'mp-labels');
  const modal = $('div', 'mp-modal');
  const card = $('div', 'mp-card');
  const countdown = $('div', 'mp-countdown');
  modal.append(card);
  root.append(entry, board, labels, modal, countdown);
  document.body.append(root);
  modal.hidden = true; countdown.hidden = true; board.hidden = true; entry.hidden = true;

  function game() { return window.__naiwaMP; }
  // 游戏本体是否真的可以开跑：联机接口在、而且跑道等资源都加载完了（旧版游戏没有这个标记，当作已就绪）
  function gameReady() { return !!game() && window.__naiwaGameReady !== false; }
  // 每 2 秒向服务器报一次：页面在不在前台、游戏加载完没有。服务器据此决定能不能开局，也让对手看到你的状态
  function sendPresence() { if (ws && ws.readyState === 1) send({ t: 'presence', vis: !document.hidden, ready: gameReady() }); }
  setInterval(sendPresence, 2000);
  document.addEventListener('visibilitychange', sendPresence);
  function statusTag(p) {
    if (p.ready !== false) return $('em', 'mp-ok', '已就绪');
    return $('em', 'mp-wait', p.vis === false ? '在后台' : '加载中…');
  }
  function toast(msg) { if (window.wx && wx.showToast) wx.showToast({ title: msg }); }
  function myCharacter() { const g = game(); return g && g.character ? g.character() : 'classic'; }
  function nick() {
    const acct = window.__naiwaAccount && window.__naiwaAccount.user && window.__naiwaAccount.user();
    if (acct && acct.username) return acct.username;   // v32：登录了就用账号名（以前本机存的旧名字 / 随机名字不再盖过它）
    return store.get('name', '奶蛙' + Math.floor(100 + Math.random() * 900));
  }

  // ---------- 网络 ----------
  // v33：naiwa.me 上先走上海中转（国内线路稳、断得少），不通再直连；记住上次连通的那个
  const WS_SAME = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/mp/ws';
  const WS_URLS = /^(www\.)?naiwa\.me$/.test(location.hostname) ? ['wss://mox3.gyping.com/mp/ws', WS_SAME] : [WS_SAME];
  let wsPick = 0;
  function connect() {
    if (ws && ws.readyState === 1) return Promise.resolve();
    if (connecting) return connecting;
    const first = wsPick;
    // 中转先试 5 秒（海外访问上海可能很慢，不让他们干等 8 秒），直连还是 8 秒
    connecting = connectOnce(WS_URLS[first], WS_URLS.length > 1 && first === 0 ? 5000 : 8000).catch(() => {
      if (WS_URLS.length < 2) throw new Error('error');
      wsPick = (first + 1) % WS_URLS.length;
      return connectOnce(WS_URLS[wsPick]);
    }).finally(() => { connecting = null; });
    return connecting;
  }
  function connectOnce(url, ms) {
    return new Promise((resolve, reject) => {
      let sock;
      try { sock = new WebSocket(url); } catch (e) { reject(e); return; }
      const fail = setTimeout(() => { try { sock.close(); } catch (e) {} reject(new Error('timeout')); }, ms || 8000);
      sock.onopen = () => { clearTimeout(fail); ws = sock; resolve(); syncClock(5); sendPresence(); };
      sock.onerror = () => { clearTimeout(fail); reject(new Error('error')); };
      sock.onclose = () => {
        clearTimeout(fail);
        if (ws === sock) {
          ws = null;
          if (searching) { stopSearch(); toast('联机连接已断开'); showLobby('联机连接已断开，请重试'); }
          else if (room) { toast('联机连接已断开'); resetRoom(); }
        }
      };
      sock.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onMessage(m); };
    });
  }

  function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }

  function onMessage(m) {
    const g = game();
    switch (m.t) {
      case 'joined': you = m.you; sendPresence(); break;
      case 'notice': toast(m.msg); break;
      case 'cancel':
        clearTimeout(startTimer); clearInterval(countdownTimer);
        countdown.hidden = true; inMatch = false;
        if (vsCountdown) { vsCountdown = false; renderVs(); }
        toast(m.msg);
        break;
      case 'room': {
        room = m;
        players.clear();
        m.players.forEach((p) => players.set(p.id, p));
        if (m.status === 'lobby' && !inMatch && !resultShowing) showRoom();
        renderBoard();
        break;
      }
      case 'error': stopSearch(); if (!room) wantRoom = false; toast(m.msg); showLobbyError(m.msg); break;
      case 'idle': if (room || inMatch) resetRoom(searching); break;
      case 'queued': searching = true; showSearching(); break;
      case 'matched': stopSearch(); break;
      case 'nomatch': stopSearch(); showNoMatch(); break;
      case 'start': beginCountdown(m.seed, m.delay, m.goal, m.at); break;
      case 'pong': onPong(m); break;
      case 'item': if (g && inMatch && g.receiveItem) { g.receiveItem(m); flushItemOutbox(); } break;
      case 'fx': if (g && inMatch && g.ghostFx) g.ghostFx(m.id, m.kind); break;
      case 'state': {
        const p = players.get(m.id);
        if (p) { p.d = m.d; p.c = m.c; p.alive = true; }
        // 发送方带了服务器时间：换算成本机时间交给游戏，按真实经过的时间推算位置（旧版客户端没有这个字段就不传）
        if (clockSynced && Number.isFinite(m.ts)) m.lt = m.ts - clockOffset;
        if (g && inMatch && p) g.setGhost(m.id, p.color, m, p.ch);
        if (g && inMatch && p && g.ghostItems) g.ghostItems(m.id, m.it || 0);
        break;
      }
      case 'dead': {
        const p = players.get(m.id);
        if (p) { p.alive = false; p.d = m.d; }
        if (g && inMatch && p) g.setGhost(m.id, p.color, { d: m.d, ph: 'dead', alive: false }, p.ch);
        renderBoard();
        break;
      }
      case 'left': if (g) g.removeGhost(m.id); players.delete(m.id); renderBoard(); break;
      case 'result': showResult(m.ranking, m); break;
    }
  }

  // ---------- 界面 ----------
  // 手机上游戏是在手指抬起（touchend）时弹出这个窗口的，浏览器随后补发的那次 click 会落在刚弹出的窗口上，
  // 正好压在「关闭 / 离开」之类的按钮上就把窗口关掉了。刚弹出的 500ms 内忽略点击（账号弹窗同样做了这个保护）。
  // 只在窗口从隐藏变为显示时计时，窗口内容刷新（有人就绪、有人加入）不会误挡正常点击。
  let modalOpenedAt = 0;
  function openModal() { if (modal.hidden) modalOpenedAt = performance.now(); modal.hidden = false; vsSync(); }
  modal.addEventListener('click', (e) => {
    if (performance.now() - modalOpenedAt < 500) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  function closeModal() { modal.hidden = true; vsSync(); }

  // ---------- 对战台（v20）：一个画面 + 一个按钮 ----------
  // 打开双人对战就自动建一个私人房间（右上角显示房间号，点它可复制邀请链接 / 输入好友房间号）。
  // 底部只有一个按钮：房间里有对手 → 房主"开始游戏"开跑；只有自己 → "开始游戏"去随机匹配（服务器会先把我们移出原房间）。
  // 左上角返回 = 离开房间 / 取消匹配并关闭。画面（背景、标题、角色、房间号、返回按钮）由游戏 v170 的 __nwVsSet 画在画布上，
  // 这里只放透明点击区和底部按钮。
  let vsInfo = null;      // 返回 {title, sub, room, me, opp, oppHint} 的函数；null = 普通弹窗（结算页）
  let vsOpen = false;     // 玩家打开着对战台（返回 / 离开后为 false）
  let vsMsg = '';         // 状态提示（出错、没匹配到等）
  let vsView = 'main';    // 'main' | 'room'（房间号菜单）
  let wantRoom = false;   // 已请求建房，等服务器回 room
  let searchT0 = 0;
  let goalDraft = null, goalFocus = false;
  let vsCountdown = false; // v26：在对战台上倒数（不回首页），开跑那一刻才关 // v24 自定义距离输入框的草稿
  const vsCss = document.createElement('style');
  vsCss.textContent = `
    .mp-modal.mp-vs{background:transparent}
    .mp-modal.mp-vs .mp-card{position:fixed;left:50%;transform:translateX(-50%);margin:0;width:min(360px,calc(100vw - 32px));max-height:none;overflow:visible;padding:0;background:transparent!important;border:0;box-shadow:none}
    .mp-vs-goal{display:flex;gap:6px;justify-content:center;margin:0 0 8px}
    .mp-vs-goal .mp-goal-btn{flex:1;margin:0}
    .mp-vs-goal .mp-goal-input{flex:3;min-width:0;margin:0}
    .mp-modal.mp-vs .mp-card .mp-btn,.mp-modal.mp-vs .mp-card .mp-row{margin-top:8px;margin-bottom:0}
    .mp-vs-status{margin:2px 0 0;font-size:14px;font-weight:800;color:#2b3a57;line-height:1.45}
    .mp-vs-go{font-size:20px!important;padding:12px 0!important}
    .mp-vs-hit{position:fixed;background:transparent;border:0;padding:0;margin:0;pointer-events:auto;cursor:pointer;z-index:2;-webkit-tap-highlight-color:transparent}
    .mp-vs-hit[hidden]{display:none}
    .mp-vs-code{font-size:40px;font-weight:900;letter-spacing:6px;color:#2b3a57;margin:2px 0}
    .mp-vs-btns{display:flex;gap:8px;align-items:stretch}
    .mp-vs-btns .mp-vs-go{flex:2;margin:0!important}
    .mp-vs-btns .mp-vs-join{flex:1;margin:0!important;font-size:16px!important;white-space:nowrap}
  `;
  document.head.append(vsCss);
  const backHit = $('button', 'mp-vs-hit'); backHit.setAttribute('aria-label', '返回');
  const roomHit = $('button', 'mp-vs-hit'); roomHit.setAttribute('aria-label', '房间号');
  // v28：对战台点自己 / 对手的角色台打开个人主页（对方登录了才有账号名 an）
  const meHit = $('button', 'mp-vs-hit'); meHit.setAttribute('aria-label', '我的主页');
  const oppHit = $('button', 'mp-vs-hit'); oppHit.setAttribute('aria-label', '对手主页');
  backHit.hidden = roomHit.hidden = meHit.hidden = oppHit.hidden = true;
  modal.append(backHit, roomHit, meHit, oppHit);
  let vsMeAn = '', vsOppAn = '';
  const openPf = (n) => { try { if (n && window.__naiwaAccount && window.__naiwaAccount.openProfile) window.__naiwaAccount.openProfile(n); } catch {} };
  meHit.onclick = (e) => { e.preventDefault(); openPf(vsMeAn); };
  oppHit.onclick = (e) => { e.preventDefault(); if (vsOppAn) openPf(vsOppAn); else if (canInvite()) { try { window.__naiwaFriends.pickInvite(room.code); } catch {} } };
  backHit.onclick = (e) => { e.preventDefault(); vsBack(); };
  roomHit.onclick = (e) => { e.preventDefault(); if (room && !room.quick) { vsView = vsView === 'room' ? 'main' : 'room'; renderVs(); } };

  function canInvite() { return !!(room && !room.quick && !searching && !vsCountdown && players.size < 2 && window.__naiwaFriends && window.__naiwaFriends.pickInvite); }
  function setVs(fn) { vsInfo = fn; modal.classList.toggle('mp-vs', !!fn); }
  // 顶部公告条盖住的高度（屏幕比例），游戏把页头往下挪
  function topInset() {
    const prev = modal.style.pointerEvents;
    modal.style.pointerEvents = 'none';
    let el = null;
    try { el = document.elementFromPoint(window.innerWidth / 2, 4); } catch {}
    modal.style.pointerEvents = prev;
    if (!el || el === document.body || el === document.documentElement || el.tagName === 'CANVAS' || el.closest('.mp-root')) return 0;
    const b = el.getBoundingClientRect().bottom;
    return b > 0 && b < window.innerHeight * 0.3 ? b / window.innerHeight : 0;
  }
  function placeHit(btn, r) {
    if (!r) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.style.left = r.x + 'px'; btn.style.top = r.y + 'px'; btn.style.width = r.w + 'px'; btn.style.height = r.h + 'px';
  }
  function vsSync() {
    const set = window.__nwVsSet;
    const on = !modal.hidden && !!vsInfo;
    if (set) {
      if (!on) set({ on: false });
      else {
        set(Object.assign({ on: true, topInset: topInset() }, vsInfo()));
      }
    }
    const hits = on && window.__nwVsHits ? window.__nwVsHits() : null;
    // v22：按钮放在角色台和名字下面（游戏给出位置），面板没有背景；退出对战台时还原
    // v23：按钮再往下挪一些（屏幕高度的 6%）
    card.style.top = hits && hits.below ? Math.round(Math.min(hits.below + window.innerHeight * 0.06, window.innerHeight - card.offsetHeight - 12)) + 'px' : '';
    // 对战台上倒数时数字放在角色台下面（原来在屏幕 40% 处会压住 VS）
    countdown.style.top = vsCountdown && hits && hits.below ? Math.round(hits.below + window.innerHeight * 0.1) + 'px' : '';
    placeHit(backHit, hits && !vsCountdown ? hits.back : null);
    placeHit(roomHit, hits && !vsCountdown && room && !room.quick ? hits.room : null);
    const vi = on ? vsInfo() : null;
    vsMeAn = (vi && vi.me && vi.me.an) || ''; vsOppAn = (vi && vi.opp && vi.opp.an) || '';
    placeHit(meHit, hits && !vsCountdown && vsMeAn ? hits.me : null);
    placeHit(oppHit, hits && !vsCountdown && (vsOppAn || canInvite()) ? hits.opp : null);
  }
  window.addEventListener('resize', () => { if (!modal.hidden) vsSync(); });
  // 每秒刷新一次：匹配秒数、公告条关掉后页头上移
  setInterval(() => { if (!modal.hidden && vsInfo) { if (searching) renderVs(); else vsSync(); } }, 1000);
  // v27：联机消息带上账号令牌，服务器据此给房间里的玩家标今日排名（没登录不带）
  function acctTk() { try { const a = window.__naiwaAccount; return (a && a.wsToken && a.wsToken()) || undefined; } catch { return undefined; } }
  function myRank() { try { const a = window.__naiwaAccount; return a && a.rank ? a.rank() : null; } catch { return null; } }
  function vsTag(p) {
    if (p.ready !== false) return { tag: '已就绪', tagColor: '#8ce99a' };
    return { tag: p.vis === false ? '在后台' : '加载中…', tagColor: '#ffd45c' };
  }
  function packPlayer(p, isRoom) {
    if (!p) return null;
    const t = vsTag(p);
    if (isRoom && room && p.id === room.host) t.tag = '房主 · ' + t.tag;
    // v27：服务器给的今日排名 rk（登录玩家才有；0 = 今日没上榜），对战台名字下面显示
    return Object.assign({ name: p.name, ch: p.ch || 'classic', rank: typeof p.rk === 'number' ? p.rk : null, an: p.an || '' }, t);
  }

  function ensureRoom() {
    if (room || searching || wantRoom || !vsOpen) return;
    wantRoom = true;
    connect().then(() => send({ t: 'create', name: nick(), ch: myCharacter(), tk: acctTk() }))
      .catch(() => { wantRoom = false; vsMsg = '连接联机服务器失败，请稍后再试'; renderVs(); });
  }
  function openVs(msg) { vsOpen = true; if (msg) vsMsg = msg; vsView = 'main'; ensureRoom(); renderVs(); }
  function showLobby(errorText) { openVs(errorText); }
  function showLobbyError(msg) { vsMsg = msg; if (vsOpen) { ensureRoom(); renderVs(); } }
  function showSearching() { renderVs(); }
  function showNoMatch() { vsMsg = '暂时没有对手，可以再试一次，或把右上角房间号发给好友'; ensureRoom(); renderVs(); }
  function showQuickRoom() { renderVs(); }
  function showRoom() {
    if (!room) return;
    if (!room.quick) wantRoom = false;
    if (players.size >= 2) vsView = 'main'; // 好友加入了：从邀请菜单回到主画面，露出开始按钮
    // 已经点了返回，服务器才把房间建好：直接离开
    if (!vsOpen) { if (!room.quick && players.size < 2) { send({ t: 'leave' }); resetRoom(true); } return; }
    renderVs();
  }
  function vsBack() {
    vsOpen = false; vsView = 'main'; vsMsg = ''; wantRoom = false;
    if (searching) { stopSearch(); send({ t: 'unmatch' }); }
    if (room) { send({ t: 'leave' }); resetRoom(true); }
    closeModal();
  }

  function inviteLink() { return location.origin + location.pathname + '?room=' + room.code; }

  // ---------- 快速匹配 ----------
  function startQuick(name) {
    vsMsg = '';
    send({ t: 'match', name: name || nick(), ch: myCharacter(), tk: acctTk() });
    // 服务器收到 match 会先把我们移出原来的房间
    room = null; players.clear(); wantRoom = false;
    searching = true; searchT0 = Date.now(); vsOpen = true;
    renderVs();
  }
  function stopSearch() { searching = false; clearInterval(searchTimer); }

  // 当前状态 → 画面文字 + 按钮
  function vsState() {
    const goal = (room && room.goal) || 1000;
    const meP = players.get(you);
    const other = [...players.values()].find((p) => p.id !== you) || null;
    const meInfo = { name: nick(), ch: myCharacter(), rank: myRank(), an: (() => { try { const u = window.__naiwaAccount && window.__naiwaAccount.user(); return u ? u.username : ''; } catch { return ''; } })() };
    const st = { title: '双人对战', sub: '', room: '', me: meInfo, opp: null, oppHint: '等待对手…', status: '', btn: '开始游戏', disabled: false, go: null };
    if (searching) {
      const sec = Math.floor((Date.now() - (searchT0 || Date.now())) / 1000);
      Object.assign(st, { title: '正在匹配对手…', sub: '已等待 ' + sec + ' 秒 · ' + goal + ' 米', room: '匹配中', oppHint: '匹配中…', status: '匹配成功后自动开跑，先跑到 ' + goal + ' 米的人获胜', btn: '取消匹配',
        go: () => { stopSearch(); send({ t: 'unmatch' }); ensureRoom(); renderVs(); } });
      return st;
    }
    if (room && room.quick) {
      const both = players.size >= 2;
      const allReady = [...players.values()].every((p) => p.ready !== false);
      Object.assign(st, { title: both ? '匹配成功！' : '对手已离开', room: '快速匹配', sub: both ? (allReady ? '即将开始 · ' + goal + ' 米' : '等待双方加载完成…') : '', me: meP ? packPlayer(meP, false) : meInfo, opp: packPlayer(other, false), oppHint: '对手已离开',
        status: !both ? '可以重新匹配一个对手' : allReady ? '比赛即将开始…先跑到 ' + goal + ' 米的人获胜' : '正在等双方的游戏加载完成，请保持在游戏画面…',
        btn: both ? '离开' : '重新匹配',
        go: both ? () => { send({ t: 'leave' }); resetRoom(true); openVs(); } : () => { send({ t: 'leave' }); resetRoom(true); startQuick(); } });
      return st;
    }
    if (room) {
      const isHost = room.host === you;
      const both = players.size >= 2;
      Object.assign(st, { room: '房间 ' + room.code, me: meP ? packPlayer(meP, true) : meInfo, opp: packPlayer(other, true), oppHint: !both && canInvite() ? '点 + 邀请好友' : '等待好友加入…', oppMark: !both && canInvite() ? '+' : '' });
      if (!both) {
        Object.assign(st, { sub: vsMsg, btn: '开始匹配', status: vsMsg || '点右上角房间号邀请好友；没人加入就点开始匹配，随机匹配对手', go: () => startQuick() });
      } else if (isHost) {
        const allReady = [...players.values()].every((p) => p.ready !== false);
        const waitP = [...players.values()].find((p) => p.ready === false);
        Object.assign(st, { sub: '选择比赛距离', goalPick: true, status: '好友已加入，先跑到 ' + goal + ' 米的人获胜', btn: allReady ? '开始游戏' : '等待 ' + (waitP ? waitP.name : '对手') + ' 就绪…', disabled: !allReady,
          go: () => send({ t: 'start' }) });
      } else {
        Object.assign(st, { sub: '比赛距离 ' + goal + ' 米', status: '先跑到 ' + goal + ' 米的人获胜', btn: '等待房主开始游戏…', disabled: true });
      }
      return st;
    }
    // 还没连上 / 房间还没建好：也可以直接去匹配
    Object.assign(st, { sub: vsMsg, btn: '开始匹配', status: vsMsg || '正在创建房间…', go: () => { connect().then(() => startQuick()).catch(() => showLobbyError('连接联机服务器失败，请稍后再试')); } });
    return st;
  }

  function renderVs() {
    if (!vsOpen) return;
    card.replaceChildren();
    if (vsView === 'room' && room && !room.quick) {
      card.append($('div', 'mp-vs-code', room.code));
      const copy = $('button', 'mp-btn mp-primary', '复制邀请链接');
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(inviteLink()); toast('邀请链接已复制'); }
        catch { prompt('复制这个链接发给好友', inviteLink()); }
      };
      const codeRow = $('div', 'mp-row');
      const codeInput = $('input', 'mp-code-input'); codeInput.placeholder = '输入好友的 4 位房间号'; codeInput.inputMode = 'numeric'; codeInput.maxLength = 4;
      const join = $('button', 'mp-btn', '加入');
      const doJoin = async () => {
        const code = codeInput.value.trim();
        if (!/^\d{4}$/.test(code)) { toast('请输入 4 位数字房间号'); return; }
        if (code === room.code) { vsView = 'main'; renderVs(); return; }
        try { await connect(); vsView = 'main'; send({ t: 'join', code, name: nick(), ch: myCharacter(), tk: acctTk() }); }
        catch { toast('连接联机服务器失败，请稍后再试'); }
      };
      join.onclick = doJoin;
      codeInput.onkeydown = (e) => { if (e.key === 'Enter') doJoin(); };
      codeRow.append(codeInput, join);
      const back = $('button', 'mp-btn mp-ghost', '返回');
      back.onclick = () => { vsView = 'main'; renderVs(); };
      card.append(copy, codeRow, back);
      setVs(() => { const st = vsState(); return { title: st.title, sub: '邀请好友', room: st.room, me: st.me, opp: st.opp, oppHint: st.oppHint, oppMark: st.oppMark }; });
      openModal();
      return;
    }
    // 加入房间（v21）：输入好友的 4 位房间号
    if (vsView === 'join' && !searching && !(room && room.quick)) {
      const codeRow = $('div', 'mp-row');
      const codeInput = $('input', 'mp-code-input'); codeInput.placeholder = '4 位房间号'; codeInput.inputMode = 'numeric'; codeInput.maxLength = 4;
      const join = $('button', 'mp-btn mp-primary', '加入');
      const doJoin = async () => {
        const code = codeInput.value.trim();
        if (!/^\d{4}$/.test(code)) { toast('请输入 4 位数字房间号'); return; }
        if (room && code === room.code) { vsView = 'main'; renderVs(); return; }
        join.disabled = true;
        try { await connect(); vsView = 'main'; send({ t: 'join', code, name: nick(), ch: myCharacter(), tk: acctTk() }); }
        catch { join.disabled = false; toast('连接联机服务器失败，请稍后再试'); }
      };
      join.onclick = doJoin;
      codeInput.onkeydown = (e) => { if (e.key === 'Enter') doJoin(); };
      codeRow.append(codeInput, join);
      const back = $('button', 'mp-btn mp-ghost', '返回');
      back.onclick = () => { vsView = 'main'; renderVs(); };
      card.append(codeRow, back);
      setVs(() => { const st = vsState(); return { title: st.title, sub: '加入房间', room: st.room, me: st.me, opp: st.opp, oppHint: st.oppHint, oppMark: st.oppMark }; });
      openModal();
      setTimeout(() => { try { codeInput.focus(); } catch {} }, 600);
      return;
    }
    vsView = 'main';
    const st = vsState();
    if (vsCountdown) {
      setVs(() => { const s2 = vsState(); return { title: '准备开跑', sub: '先跑到 ' + ((room && room.goal) || 1000) + ' 米获胜', room: s2.room, me: s2.me, opp: s2.opp, oppHint: s2.oppHint, oppMark: s2.oppMark }; });
      openModal();
      return;
    }
    const go = $('button', 'mp-btn mp-primary mp-vs-go', st.btn);
    go.disabled = st.disabled || !st.go;
    go.onclick = () => { if (st.go) { go.disabled = true; st.go(); } };
    // v22：主画面不显示说明文字；好友在房间里时房主可以选比赛距离
    if (st.goalPick) {
      const goalNow = (room && room.goal) || 1000;
      const goalRow = $('div', 'mp-vs-goal');
      [1000, 2000, 3000, 5000].forEach((m) => {
        const b = $('button', 'mp-goal-btn' + (m === goalNow ? ' mp-goal-on' : ''), m + 'm');
        b.onclick = () => { goalDraft = null; goalFocus = false; if (m !== goalNow) send({ t: 'goal', m }); };
        goalRow.append(b);
      });
      card.append(goalRow);
      // v24：自定义距离（米，最少 1000，最多 100000），和原来房间页一样
      const custom = $('div', 'mp-vs-goal');
      const input = $('input', 'mp-goal-input'); input.type = 'number'; input.min = '1000'; input.max = '100000'; input.step = '100'; input.placeholder = '自定义（≥1000 米）';
      // 房间信息刷新会重画面板：保留正在输入的内容和焦点
      if (goalDraft !== null) input.value = goalDraft; else if (![1000, 2000, 3000, 5000].includes(goalNow)) input.value = String(goalNow);
      input.oninput = () => { goalDraft = input.value; };
      input.onfocus = () => { goalFocus = true; };
      input.onblur = () => { goalFocus = false; };
      if (goalFocus) setTimeout(() => { try { input.focus(); } catch {} }, 0);
      const setBtn = $('button', 'mp-goal-btn', '设置');
      const apply = () => {
        const m = Math.round(Number(input.value));
        if (!Number.isFinite(m) || m < 1000) { toast('比赛距离最少 1000 米'); return; }
        goalDraft = null; goalFocus = false;
        send({ t: 'goal', m: Math.min(100000, m) });
      };
      setBtn.onclick = apply;
      input.onkeydown = (e) => { if (e.key === 'Enter') apply(); };
      custom.append(input, setBtn);
      card.append(custom);
    }
    // 开始游戏旁边放"加入房间"（匹配中 / 快速匹配房里不显示）
    if (!searching && !(room && room.quick)) {
      const row = $('div', 'mp-row mp-vs-btns');
      const joinBtn = $('button', 'mp-btn mp-vs-join', '加入房间');
      joinBtn.onclick = () => { vsView = 'join'; renderVs(); };
      row.append(go, joinBtn);
      card.append(row);
    } else {
      card.append(go);
    }
    setVs(() => { const s2 = vsState(); return { title: s2.title, sub: s2.sub, room: s2.room, me: s2.me, opp: s2.opp, oppHint: s2.oppHint, oppMark: s2.oppMark }; });
    openModal();
  }

  // 开跑：服务器给的是统一开跑时刻（服务器时钟），换算成本机时间后精确定时，双方同一时刻开跑。
  // 旧服务器没有 at，或者时钟还没对齐：退回"收到消息后倒数 delay"
  let startTimer = 0;
  function beginCountdown(seed, delay, goal, at) {
    stopSearch();
    if (vsOpen && !modal.hidden && vsInfo) { vsCountdown = true; renderVs(); } else closeModal();
    clearInterval(countdownTimer);
    clearTimeout(startTimer);
    const now = performance.now();
    let end = now + (delay || 3000);
    if (clockSynced && Number.isFinite(at)) end = Math.max(now, Math.min(now + 8000, at - clockOffset));
    countdown.hidden = false;
    const showLeft = () => {
      const left = Math.ceil((end - performance.now()) / 1000);
      if (left > 0) countdown.textContent = left;
    };
    showLeft();
    countdownTimer = setInterval(showLeft, 100);
    const goalM = goal || (room && room.goal) || 1000;
    let waited = 0;
    const startNow = () => {
      clearInterval(countdownTimer);
      const g = game();
      // 游戏资源还没加载完：等一等再加入（最多 15 秒），而不是直接判出局
      if (!g || !gameReady() || !g.start(seed, goalM)) {
        waited += 200;
        countdown.textContent = '加载中…';
        if (waited >= 15000) { countdown.hidden = true; vsCountdown = false; closeModal(); toast('游戏还没加载完成'); send({ t: 'dead', d: 0 }); return; }
        startTimer = setTimeout(startNow, 200);
        return;
      }
      vsCountdown = false; closeModal();
      countdown.textContent = '开跑！';
      setTimeout(() => { countdown.hidden = true; }, 700);
      inMatch = true;
      reportedDead = false;
      board.hidden = true; // v29：右上角名单去掉，看顶部对比条
    };
    startTimer = setTimeout(startNow, Math.max(0, end - performance.now()));
  }

  function renderBoard() {
    if (!room || board.hidden) return;
    const list = [...players.values()].sort((a, b) => b.d - a.d);
    board.replaceChildren($('div', 'mp-board-title', (room.quick ? '快速匹配' : '房间 ' + room.code) + ' · 目标 ' + ((room && room.goal) || 1000) + 'm'));
    list.forEach((p, i) => {
      const row = $('div', 'mp-board-row' + (p.alive ? '' : ' mp-out'));
      const dot = $('i', 'mp-dot'); dot.style.background = COLORS[p.color % COLORS.length];
      const note = p.stale ? ' · 无响应' : (!p.alive && p.d < 1 ? ' · 未进入' : '');
      row.append($('b', null, String(i + 1)), dot, $('span', null, p.name + (p.id === you ? '（你）' : '')), $('em', null, Math.floor(p.d) + 'm' + note));
      board.append(row);
    });
  }

  function showResult(ranking, info) {
    inMatch = false;
    resultShowing = true;
    const g = game();
    // 对手先冲线：自己这一局也结束（结算金币、不播摔倒）
    if (g && g.endMatchRun) g.endMatchRun();
    if (g) g.stop();
    labels.replaceChildren();
    board.hidden = true;
    card.replaceChildren();
    const champ = info && info.winner ? ranking.find((p) => p.id === info.winner) : null;
    card.append($('h2', null, champ ? (champ.id === you ? '🏆 你是冠军！' : '🏆 ' + champ.name + ' 夺冠') : '比赛结束'));
    if (champ && info.goal) card.append($('p', 'mp-sub', '率先跑完 ' + info.goal + ' 米，冲过冠军跨线带'));
    const list = $('ol', 'mp-result');
    const medals = ['🥇', '🥈', '🥉'];
    ranking.forEach((p, i) => {
      const li = $('li');
      const dot = $('i', 'mp-dot'); dot.style.background = COLORS[p.color % COLORS.length];
      li.append($('b', null, medals[i] || String(i + 1)), dot, $('span', null, p.name + (p.id === you ? '（你）' : '') + (p.champion ? ' 👑' : '')), $('em', null, p.d + ' m · ' + p.c + ' 金币'));
      list.append(li);
    });
    if (room && room.quick) {
      const again = $('button', 'mp-btn mp-primary', '再匹配一局');
      const leave = $('button', 'mp-btn mp-ghost', '离开');
      again.onclick = async () => {
        resultShowing = false;
        send({ t: 'leave' }); resetRoom(true);
        try { await connect(); startQuick(); } catch { showLobby('连接联机服务器失败，请稍后再试'); }
      };
      leave.onclick = () => { resultShowing = false; send({ t: 'leave' }); resetRoom(); };
      card.append(list, again, leave);
    } else {
      const back = $('button', 'mp-btn mp-primary', '返回房间');
      back.onclick = () => { resultShowing = false; vsOpen = true; showRoom(); };
      card.append(list, back);
    }
    setVs(null);
    openModal();
  }

  function resetRoom(keepModal) {
    room = null; inMatch = false; resultShowing = false; vsCountdown = false;
    players.clear();
    const g = game(); if (g) g.stop();
    board.hidden = true; countdown.hidden = true;
    labels.replaceChildren();
    clearInterval(countdownTimer);
    clearTimeout(startTimer);
    if (!keepModal) { vsOpen = false; closeModal(); }
  }

  // ---------- 对战道具栏（右侧）：香蕉皮 / 狗奶 / 夹子 / 奥利给，用本局金币买，点一下立即生效 ----------
  // 价格以游戏里的 itemPrices() 为准（v151 起：香蕉皮 30、狗奶 20、夹子 50、奥利给 30）
  const ITEM_DEFS = [
    { kind: 'banana', name: '香蕉皮', icon: 'web/icons/banana.svg?v=1', key: 'R' },
    { kind: 'milk', name: '狗奶', icon: 'subpackages/game-assets/ui-assets/dog-milk-energy.png', key: '' },
    { kind: 'clamp', name: '夹子', icon: 'web/icons/clamp.svg?v=1', key: 'L' },
    { kind: 'paint', name: '奥利给', icon: 'web/icons/aoligei.svg?v=1', key: 'P' },
  ];
  const itemBar = $('div', 'mp-items');
  const itemBtns = new Map();
  ITEM_DEFS.forEach((def) => {
    const btn = $('button', 'mp-item');
    const img = $('img'); img.src = def.icon; img.alt = '';
    const price = $('span', 'mp-item-price', '');
    btn.append(img, $('b', null, def.name + (def.key ? '·' + def.key : '')), price);
    btn.onclick = (e) => { e.preventDefault(); useItem(def.kind); };
    itemBar.append(btn);
    itemBtns.set(def.kind, { btn, price });
  });
  itemBar.hidden = true;
  root.append(itemBar);

  // ---------- v29：顶部正中的对比条：我（蓝）和对手（红）按距离分长短，中间斜切；条下面轮流显示道具提示 ----------
  const vsBarCss = document.createElement('style');
  vsBarCss.textContent = [
    '.mp-vsbar{position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:30;width:min(48vw,260px);pointer-events:none}',
    '.mp-vsbar[hidden]{display:none}',
    '.mp-vsbar-bar{position:relative;height:22px;border:3px solid #2b3a57;border-radius:999px;overflow:hidden;background:#e8453c;box-shadow:0 3px 0 rgba(43,58,87,.35)}',
    '.mp-vsbar-gap,.mp-vsbar-me{position:absolute;left:0;top:0;bottom:0;clip-path:polygon(0 0,100% 0,calc(100% - 12px) 100%,0 100%);transition:width .3s linear}',
    '.mp-vsbar-gap{background:#fff}',
    '.mp-vsbar-me{background:#2f86e0}',
    '.mp-vsbar-t{position:absolute;top:0;bottom:0;display:flex;align-items:center;font-size:12px;font-weight:900;color:#fff;-webkit-text-stroke:3px #2b3a57;paint-order:stroke fill;white-space:nowrap}',
    '.mp-vsbar-tip{margin:5px -12px 0;text-align:center;font-size:11px;font-weight:900;line-height:1.35;color:#fff;-webkit-text-stroke:3px #2b3a57;paint-order:stroke fill;transition:opacity .3s}',
  ].join('');
  document.head.append(vsBarCss);
  const vsBar = $('div', 'mp-vsbar'), vsBarBox = $('div', 'mp-vsbar-bar'), vsBarGap = $('div', 'mp-vsbar-gap'), vsBarMe = $('div', 'mp-vsbar-me');
  const vsBarMeT = $('div', 'mp-vsbar-t'), vsBarOpT = $('div', 'mp-vsbar-t'), vsBarTip = $('div', 'mp-vsbar-tip');
  vsBarMeT.style.left = '8px'; vsBarOpT.style.right = '8px';
  vsBarBox.append(vsBarGap, vsBarMe, vsBarMeT, vsBarOpT);
  vsBar.append(vsBarBox, vsBarTip);
  vsBar.hidden = true;
  root.append(vsBar);
  let vsBarKey = '', vsBarTop = -1, vsTipAt = 0, vsTipI = -1, vsBarMoved = false;
  function vsBarTips() {
    const g = game(), p = (g && g.itemPrices) ? g.itemPrices() : {};
    const kb = !!(window.matchMedia && matchMedia('(pointer: fine)').matches), key = (c) => (kb ? '（键盘 ' + c + '）' : '');
    const goal = (room && room.goal) || 1000;
    return [
      '点右边道具栏买道具（用本局金币）',
      '香蕉皮 ' + p.banana + ' 金币：让对手滑倒' + key('R'),
      '夹子 ' + p.clamp + ' 金币：夹住对手 2 秒' + key('L'),
      '奥利给 ' + p.paint + ' 金币：糊住对手视野' + key('P'),
      '狗奶 ' + p.milk + ' 金币：自己马上加速',
      '先跑到 ' + goal + ' 米获胜',
    ];
  }
  function updateVsBar(now) {
    const show = !!(inMatch && room);
    vsBar.hidden = !show;
    if (!show) { if (window.__nwVsBarBottom) window.__nwVsBarBottom = 0; vsBarKey = ''; vsTipI = -1; return; }
    // 放在公告条下面
    const nb = document.querySelector('div[style*="99999"]');
    const r = nb && nb.getBoundingClientRect();
    // v30：按游戏 HUD 的位置放（HUD 逻辑画布宽 750、高 max(900, 750×高/宽) 铺满屏幕）
    const W = innerWidth, H = innerHeight, kx = W / 750, ky = H / Math.max(900, 750 * H / W);
    const barLeft = (W - Math.min(W * 0.48, 260)) / 2, hudRight = 262 * kx + 6;
    const hudTop = barLeft > hudRight ? 24 * ky : 152 * ky + 6;
    const top = Math.round(Math.max(hudTop, (r && r.height ? r.bottom : 0) + 8));
    if (top !== vsBarTop) { vsBarTop = top; vsBar.style.top = 'calc(' + top + 'px + env(safe-area-inset-top))'; vsBarMoved = true; }
    const me = players.get(you), opp = [...players.values()].find((p) => p.id !== you);
    const a = Math.max(0, Math.floor(me ? me.d : 0)), b = Math.max(0, Math.floor(opp ? opp.d : 0)), key = a + ',' + b;
    if (key !== vsBarKey) {
      vsBarKey = key;
      const w = Math.max(8, Math.min(92, a + b > 0 ? 100 * a / (a + b) : 50));
      vsBarMe.style.width = 'calc(' + w.toFixed(1) + '% + 6px)';
      vsBarGap.style.width = 'calc(' + w.toFixed(1) + '% + 9px)';
      vsBarMeT.textContent = '我 ' + a;
      vsBarOpT.textContent = b + ' 对手';
    }
    if (vsTipI < 0 || now - vsTipAt > 3500) {
      vsTipAt = now;
      const tips = vsBarTips();
      vsTipI = (vsTipI + 1) % tips.length;
      vsBarTip.textContent = tips[vsTipI];
      vsBarMoved = true;
    }
    // 告诉游戏对比条底边在哪，游戏中间的提示文字从它下面开始画（game.v190）
    if (vsBarMoved) { vsBarMoved = false; window.__nwVsBarBottom = Math.round(vsBar.getBoundingClientRect().bottom); }
  }

  function flushItemOutbox() {
    const g = game();
    if (!g || !g.drainOutbox) return;
    g.drainOutbox().forEach((m) => send(m));
  }

  function useItem(kind) {
    const g = game();
    if (!g || !inMatch || !g.buyItem) return;
    const r = g.buyItem(kind);
    if (!r.ok) { toast(r.msg); return; }
    flushItemOutbox();
  }

  // 电脑键盘：R 扔香蕉皮，L 放夹子，P 扔奥利给（输入框里打字不触发）
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || e.repeat || !inMatch) return;
    const k = (e.key || '').toLowerCase();
    if (k === 'r') useItem('banana');
    else if (k === 'l') useItem('clamp');
    else if (k === 'p') useItem('paint');
  });

  function updateItemBar() {
    const g = game();
    const show = !!(g && inMatch && g.canUseItems && g.canUseItems());
    itemBar.hidden = !show;
    if (!show) return;
    const prices = g.itemPrices(), coins = g.coins();
    itemBtns.forEach(({ btn, price }, kind) => {
      price.textContent = prices[kind] + ' 金币';
      btn.classList.toggle('mp-item-poor', coins < prices[kind]);
    });
  }

  entry.onclick = () => {
    // 本地还留着旧的房间 / 匹配状态，但连接其实已经断了：先清掉，免得卡在坏状态里（以前要刷新网页才能恢复）
    const connected = !!(ws && ws.readyState === 1);
    if (!connected) {
      if (room || inMatch || resultShowing) resetRoom(true);
      if (searching) stopSearch();
    }
    vsOpen = true;
    if (room) showRoom();
    else if (searching) showSearching();
    else openVs();
  };  // 首页的"双人对战"画在游戏 canvas 上（和开始奔跑拼在一起），点它时走这里
  window.__naiwaMPUI = {
    open: () => entry.onclick(),
    busy: () => !!inMatch || vsCountdown,
    // 好友邀请：按房间号加入（弹窗里点「加入」或聊天里的邀请卡片）
    join: (code) => {
      code = String(code || '');
      if (!/^\d{4}$/.test(code)) return false;
      if (inMatch || vsCountdown) { toast('比赛中，不能加入别的房间'); return false; }
      if (!game() || !gameReady()) { toast('游戏还在加载，稍等一下再点'); return false; }
      if (room && room.code === code) { vsOpen = true; showRoom(); return true; }
      if (resultShowing) resetRoom(true);
      if (searching) { stopSearch(); send({ t: 'unmatch' }); }
      vsOpen = true; vsMsg = ''; vsView = 'main'; if (!room) wantRoom = true;
      renderVs();
      connect().then(() => send({ t: 'join', code, name: nick(), ch: myCharacter(), tk: acctTk() }))
        .catch(() => { wantRoom = false; showLobbyError('连接联机服务器失败，请稍后再试'); });
      return true;
    },
  };

  // ---------- 每帧：同步自己的位置、画名字标签、控制入口按钮 ----------
  const labelEls = new Map();
  function frame(now) {
    const g = game();
    const phase = g ? g.phase() : 'loading';
    // 双人对战入口已改为首页 canvas 上的按钮（__naiwaMPUI.open），这个悬浮按钮不再显示
    entry.hidden = true;
    updateItemBar();
    updateVsBar(now);
    if (g && inMatch) {
      if (!g.inMatch()) {
        // 自己在结算页点了"再来一次"，本机已退出联机局
        if (!reportedDead) { reportedDead = true; send({ t: 'dead', d: players.get(you) ? players.get(you).d : 0 }); }
      } else {
        // 冲线 / 道具消息先发：冲线后本机马上进入结束状态，要让服务器先收到冲线再收到出局
        flushItemOutbox();
        const s = g.snapshot();
        const me = players.get(you);
        if (me) me.d = Math.max(me.d, s.d);
        if (now - sendTimer > SEND_MS && (s.ph !== 'dead' || !reportedDead)) {
          sendTimer = now;
          if (s.ph === 'dead') { reportedDead = true; if (me) me.alive = false; send({ t: 'dead', d: s.d }); }
          // v25：it = 身上的道具位（头盔/拖鞋/小狗），对手的身影照着显示
          else if (!reportedDead) send({ t: 'state', d: s.d, x: s.x, y: s.y, ph: s.ph, c: s.c, v: s.v, ts: Math.round(serverNow()), it: g.itemBits ? g.itemBits() : 0 });
          // 比赛中每 10 秒校准一次时钟
          if (now - clockTimer > 10000) { clockTimer = now; syncClock(2); }
          renderBoard();
        }
      }
      flushItemOutbox();
      const seen = new Set();
      g.ghostLabels().forEach((l) => {
        const p = players.get(l.id);
        if (!p) return;
        seen.add(l.id);
        let el = labelEls.get(l.id);
        if (!el) { el = $('div', 'mp-label'); labelEls.set(l.id, el); }
        if (el.parentNode !== labels) labels.append(el);
        el.textContent = p.name;
        el.style.borderColor = COLORS[p.color % COLORS.length];
        el.hidden = !l.visible;
        if (l.visible) el.style.transform = 'translate(' + (l.x | 0) + 'px,' + (l.y | 0) + 'px) translate(-50%,-100%)';
      });
      labelEls.forEach((el, id) => { if (!seen.has(id)) el.remove(); });
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 邀请链接 ?room=1234：游戏加载完成后自动连上并加入这个房间，打开对战台
  const invited = new URLSearchParams(location.search).get('room');
  if (invited && /^\d{4}$/.test(invited)) {
    const wait = setInterval(() => {
      if (!game() || !gameReady()) return;
      clearInterval(wait);
      vsOpen = true; wantRoom = true;
      renderVs();
      connect().then(() => send({ t: 'join', code: invited, name: nick(), ch: myCharacter(), tk: acctTk() }))
        .catch(() => { wantRoom = false; showLobbyError('连接联机服务器失败，请稍后再试'); });
    }, 300);
  }
})();
