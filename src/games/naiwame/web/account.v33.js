/* v33（2026-11-27 用户：「用户点击注册按钮切换弹窗的时候就要弹出这个」）：手机浏览器也弹推荐页（mpqr v33），文字改成「长按保存图片，微信扫一扫→相册」或「微信搜索」；注册表单里那行小字去掉。ph 多一种 mobile。
   v32（2026-11-27 用户：「网页注册前先弹出微信小程序让用户优先微信小游戏注册」）：
     点「注册」先弹「推荐用微信小游戏玩」+ 小程序码，下面「继续网页注册」才进原来的注册表单（这一页只拦一次）。
     电脑和微信里打开都弹；手机浏览器扫不了自己屏幕上的码，不弹，只在注册表单里多一行小字提示。
     弹出 / 继续网页注册 各发一条 clienterr {m:'mpqr', f:'show'|'web', ph:'pc'|'wx'}，看日志统计。
   账号：注册 / 登录 / 全服排行榜。游戏本体通过 window.__naiwaAccount 调用；弹窗沿用联机弹窗的 mp-* 样式。
   v14：服务器 v121 的 dailyRank（今日榜第几名，0 = 没上榜）存到 user.rank，首页显示；登录时每 60 秒刷新一次；wsToken() 给联机带上账号令牌（对手看到排名）。
   v15：在线心跳（服务器 v122 统计在线人数）：页面在前台时每 60 秒 POST online {pid, st}；pid 是本机随机编号，st = run（局内）/ home（首页、商店等）/ mp（联机对局中）。
   v16：个人主页（服务器 v123）：点首页头像（已登录）打开自己的主页，排行榜点名字 / 对战台点对手打开别人的主页（openProfile(name)）。
        头像（自己的可以点了上传：裁成正方形 256×256 JPEG）、名字、今日排名、全服最高、注册时间、累计数据、展示英雄（自己的可以换，只能选已拥有的）、最近 50 局。
        user.avatar / user.hero 来自服务器；avatarUrl() 给游戏首页画头像。
        v16b（上线前改）：界面按游戏卡通风格重做——天空草坡横幅（展示英雄站台子上 + 头像名字）、彩色统计格带图标、战绩全部/单人/联机筛选和胜负色条、选英雄显示全部（没有的置灰）。
        v16c（上线前改）：参照用户给的参考图改成竖版——顶部 主页 / 战绩 / 英雄 三个页签；主页 = 英雄舞台（梦幻天空 + 发光圆台 + 换英雄按钮）+ 金框头像身份卡（红色排名绸带）+ 四枚勋章 + 六格数据 + 我的英雄 + 最近 3 局；深蓝面板 + 金色点缀。
        v16e/f（上线版）：改回游戏自己的美术——商店神殿背景当舞台、桂冠徽章、金币图标，顶栏 / 页签 / 卡片沿用奶神榜样式。
   v17：排行榜每行改成 左边头像 → 名字（下面是距离）→ 右边排名（前三奖牌），整行点击看主页；头像来自服务器 logic v125 的 avatar 字段，没有就用默认头像。
   v30（2026-11-16 用户：「在名字旁边放一个笔的icon点击可以编辑名字，然后改密码放在退出登录旁边」）：主页身份卡名字右边一支笔 = 改名字；「改密码」放到底部「退出登录」左边；分享那一排只剩「分享我的主页」。
   v29（2026-11-16 用户：「主页增加可以自己修改账号名称和密码的功能，账号一个月一次，密码不限制」）：自己的主页「分享我的主页」旁边加「改名字」「改密码」。
        改名 POST rename {newName}（服务器 30 天一次），成功后存好进度、换会话里的名字、重新载入；改密码 POST chpass {oldPassword, newPassword}。抖音账号不显示这两个按钮。
   v28：提示文字改成「每日榜奖金暂时停止发放」。
   v27：每日榜和往期领奖记录页加提示「每日榜领奖暂时停止」（.rk-stop）。
   v26：每日榜加回「往期领奖记录 ›」按钮，打开奖励发放公布页（标题改成「往期领奖记录」）；其它领奖信息仍然隐藏。
   v25：隐藏领奖信息——不弹昨日第一名领奖弹窗；每日榜去掉奖金框、Q群、前三名奖金标签和底部领奖提示。
   v24：奶神榜第三个页签「好友榜」——我和好友按最高路程排（数据来自 GET friends 的 best / bestAt，logic v189 起有）。
   v18：奖励发放公布页（服务器 logic v126 的 GET rewards）：每日榜奖励框里的"奖励发放公布 ›"打开，按日期列管理员发的文字和支付截图，点截图全屏看。
   v22（基于线上 v20；v21 是没发布过的另一版，不用）：用户 2026-10-17「添加一个举报按钮在主页可以自定义举报内容和选项名字违规和开挂，并且把主页搞单独页可以分享主页也可以添加好友」
     - 别人的主页身份卡下面一排按钮：加好友（按关系显示 加好友 / 已申请 / 同意申请 / 发消息）、举报、分享；自己的主页只有「分享我的主页」。
     - 举报：选 名字违规 / 开挂 / 其他（可多选）+ 自己写说明（最多 200 字），POST report（服务器 logic v169）。
     - 分享：主页有独立链接 https://naiwa.me/?u=名字 ——打开网站就直接进这个人的主页（返回就是游戏首页）；能用系统分享就用，否则复制链接，复制不了就弹框让玩家自己长按复制。
     - openProfile(name, { top, onChat })：从好友界面打开时 top=true，主页盖在好友界面上面（关掉回到好友列表）；「发消息」调 onChat。
     - 关系 rel 来自 logic v169 的 profile 接口；旧服务器没有 rel 时按「加好友」显示，服务器会自己回已经是好友 / 已申请。 */
(() => {
  'use strict';
  const API = '/mp/api/';
  const $ = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
  const store = {
    get(k) { try { return localStorage.getItem('naiwaacct:' + k) || ''; } catch { return ''; } },
    set(k, v) { try { if (v) localStorage.setItem('naiwaacct:' + k, v); else localStorage.removeItem('naiwaacct:' + k); } catch {} },
  };

  let token = store.get('token');
  let user = token && store.get('user') ? { username: store.get('user'), best: 0 } : null;
  let board = null;
  let daily = null;
  let yesterday = null;
  let boardDay = "";
  let boardLoading = false;
  let boardError = '';
  let version = 1;
  const bump = () => { version += 1; };

  function toast(msg) { if (window.wx && wx.showToast) wx.showToast({ title: msg, icon: 'none' }); }

  async function api(route, body) {
    const opt = { method: body ? 'POST' : 'GET', headers: {} };
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    if (token) opt.headers.Authorization = 'Bearer ' + token;
    const res = await fetch(API + route, opt);
    let data = {};
    try { data = await res.json(); } catch {}
    if (res.status === 401 && route !== 'login' && token) {
      setSession(null);
      // 游戏正在用账号存档：登录失效后切回游客进度
      const g = window.__naiwaGameApi;
      if (g && g.accountProfile && g.accountProfile()) reloadWith('登录已过期，已切换为游客进度');
    }
    if (!res.ok || !data.ok) throw new Error(data.msg || '网络错误，请稍后再试');
    return data;
  }

  // 登录 / 退出后重新载入，让游戏换成对应的存档（账号存档和本机游客进度互不继承）
  function reloadWith(msg) {
    try { sessionStorage.setItem('naiwaacct:toast', msg); } catch {}
    setTimeout(() => location.reload(), 60);
  }

  function setSession(data) {
    token = data ? data.token || token : '';
    user = data ? { username: data.username, best: data.best || 0, rank: data.dailyRank, avatar: data.avatar || '', hero: data.hero || '', frame: data.frame || '', mail: data.mail || 0 } : null;
    store.set('token', token);
    store.set('user', user ? user.username : '');
    bump();
  }

  // ---------- 弹窗 ----------
  const root = $('div', 'mp-root');
  const modal = $('div', 'mp-modal');
  const card = $('div', 'mp-card');
  modal.append(card);
  root.append(modal);
  document.body.append(root);
  modal.hidden = true;
  let prizeOpen = false;
  const close = () => {
    modal.hidden = true; root.style.zIndex = '';   // v22：从主页打开登录框时临时调高过
    if (prizeOpen) { prizeOpen = false; api("ackprize", {}).catch(() => {}); }
  };
  // 手机上游戏在 touchend 时打开弹窗，浏览器随后补发的 click 会落在遮罩上：刚打开的 500ms 内不算点遮罩关闭
  let openedAt = 0;
  const show = () => { modal.hidden = false; openedAt = performance.now(); };
  modal.addEventListener('click', (e) => {
    // 同样挡掉落在按钮上的补发 click（比如正好落在"先不登录"上）
    if (performance.now() - openedAt < 500) { e.stopPropagation(); e.preventDefault(); return; }
    if (e.target === modal) close();
  }, true);

  // 输入框前的小图标（web/icons/*.svg）
  const iconLabel = (file, text) => {
    const span = $('span', 'acct-label');
    const img = $('img', 'acct-ico'); img.src = 'web/icons/' + file + '.svg?v=1'; img.alt = '';
    span.append(img, document.createTextNode(text));
    return span;
  };

  // v32：注册前推荐微信小游戏
  const mpUA = navigator.userAgent || '';
  const mpInWx = /MicroMessenger/i.test(mpUA);
  const mpPhone = !mpInWx && (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony/i.test(mpUA) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(mpUA)));
  let mpWebOk = false;
  const mpLog = (f) => {
    try {
      fetch(API + 'clienterr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ m: 'mpqr', f, ph: mpInWx ? 'wx' : mpPhone ? 'mobile' : 'pc' }) }).catch(() => {});
    } catch (e) {}
  };
  function showMpPromo() {
    card.replaceChildren();
    card.append($('h2', null, '推荐用微信小游戏玩'));
    card.append($('p', 'mp-sub', mpInWx ? '长按下面的小程序码，进入「奶蛙神跑」小游戏' : mpPhone ? '长按保存下面的小程序码，打开微信「扫一扫」→ 右下角相册选这张图；或在微信里搜索「奶蛙神跑」' : '打开微信「扫一扫」，扫下面的码进入「奶蛙神跑」小游戏'));
    const img = $('img');
    img.src = window.__nwMpQr || 'web/mpqr.v1.png?v=1';
    img.alt = '奶蛙神跑 小程序码';
    img.style.cssText = 'display:block;width:min(210px,58vw);height:auto;margin:4px auto 10px;border-radius:14px;background:#fff;border:3px solid #2b3a57;box-shadow:0 4px 0 #2b3a57';
    card.append(img);
    card.append($('p', 'mp-sub', '微信一键登录，不用记账号密码。网页注册的账号，在小游戏里也能用账号密码登录。'));
    const web = $('button', 'mp-btn', '继续网页注册');
    const login = $('button', 'mp-btn', '已有账号，去登录');
    const later = $('button', 'mp-btn mp-ghost', '先不登录，直接玩');
    card.append(web, login, later);
    web.onclick = () => { mpWebOk = true; mpLog('web'); showAuth('register'); };
    login.onclick = () => showAuth('login');
    later.onclick = close;
    mpLog('show');
    show();
  }

  function showAuth(mode, errorText) {
    card.replaceChildren();
    const isReg = mode === 'register';
    if (isReg && !mpWebOk && !errorText) { showMpPromo(); return; }
    card.append($('h2', null, isReg ? '创建账号' : '登录'));
    card.append($('p', 'mp-sub', '登录后成绩上全服排行榜，金币、角色、道具都存在账号里（和本机游客进度分开，不会继承）'));
    const nameRow = $('label', 'mp-field');
    const nameInput = $('input'); nameInput.maxLength = 12; nameInput.placeholder = '2-12 位中文/字母/数字'; nameInput.autocomplete = 'username';
    nameRow.append(iconLabel('user', '用户名'), nameInput);
    const pwRow = $('label', 'mp-field');
    const pwInput = $('input'); pwInput.type = 'password'; pwInput.maxLength = 32; pwInput.placeholder = '6-32 位'; pwInput.autocomplete = isReg ? 'new-password' : 'current-password';
    pwRow.append(iconLabel('lock', '密码'), pwInput);
    card.append(nameRow, pwRow);
    let pw2Input = null;
    if (isReg) {
      const pw2Row = $('label', 'mp-field');
      pw2Input = $('input'); pw2Input.type = 'password'; pw2Input.maxLength = 32; pw2Input.placeholder = '再输一次密码'; pw2Input.autocomplete = 'new-password';
      pw2Row.append(iconLabel('lock', '确认'), pw2Input);
      card.append(pw2Row);
    }
    const err = $('p', 'mp-error', errorText || '');
    const submit = $('button', 'mp-btn mp-primary', isReg ? '注册并登录' : '登录');
    const swap = $('button', 'mp-btn', isReg ? '已有账号，去登录' : '没有账号？创建一个');
    const later = $('button', 'mp-btn mp-ghost', '先不登录，直接玩');
    card.append(err, submit, swap, later);
    const go = async () => {
      const username = nameInput.value.trim();
      const password = pwInput.value;
      if (!/^[一-龥A-Za-z0-9_]{2,12}$/.test(username)) { err.textContent = '用户名需 2-12 位中文、字母、数字或下划线'; return; }
      if (password.length < 6 || password.length > 32) { err.textContent = '密码需 6-32 位'; return; }
      if (isReg && pw2Input.value !== password) { err.textContent = '两次输入的密码不一致'; return; }
      submit.disabled = true; err.textContent = '';
      try {
        // 注册时带上本机访客编号和邀请码：服务器据此判断是不是好友用新设备注册（邀请送奶猪侠）
        const data = await api(isReg ? 'register' : 'login', isReg ? { username, password, cid: store.get('cid'), inv: store.get('inv') } : { username, password });
        setSession(data);
        close();
        reloadWith(isReg ? '注册成功，欢迎 ' + data.username + '！这是你的新账号进度' : '欢迎回来 ' + data.username + '，已载入账号进度');
      } catch (e) {
        err.textContent = e.message;
      }
      submit.disabled = false;
    };
    submit.onclick = go;
    [nameInput, pwInput, pw2Input].forEach((el) => { if (el) el.onkeydown = (e) => { if (e.key === 'Enter') go(); }; });
    swap.onclick = () => showAuth(isReg ? 'login' : 'register');
    later.onclick = close;
    show();
    setTimeout(() => nameInput.focus(), 50);
  }

  function showProfile() {
    card.replaceChildren();
    card.append($('h2', null, '我的账号'));
    // 用户头像（和首页右上角同一张图）：圆形 + 深蓝描边；外挂取不到时退回主站同名文件
    const face = $('img', 'acct-face'); face.alt = '';
    face.style.cssText = 'aspect-ratio:1/1;object-fit:cover;border-radius:50%;border:3px solid #2b3a57;background:#fff;box-sizing:border-box';
    face.onerror = () => { face.onerror = null; face.src = 'subpackages/game-assets/ui-assets/user-face.v1.png'; };
    face.src = 'subpackages/game-assets/ui-assets/user-face.v1.png';
    card.append(face);
    card.append($('div', 'mp-room-code acct-name', user.username));
    card.append($('p', 'mp-sub', '全服最高纪录  ' + (user.best || 0) + ' m'));
    const back = $('button', 'mp-btn mp-primary', '继续游戏');
    const logout = $('button', 'mp-btn', '退出登录');
    back.onclick = close;
    logout.onclick = async () => {
      logout.disabled = true;
      // 先把账号进度传上去再退出
      try { const g = window.__naiwaGameApi; if (g && g.flushAccountSave) await g.flushAccountSave(); } catch {}
      try { await api('logout', {}); } catch {}
      setSession(null);
      close();
      reloadWith('已退出登录，切换回本机游客进度');
    };
    card.append(back, logout);
    show();
  }

  function open() {
    if (user) openProfile(user.username); else showAuth('login');
  }

  async function loadBoard() {
    if (boardLoading) return;
    boardLoading = true; boardError = ''; bump(); renderRank();
    try {
      const d = await api('leaderboard');
      board = d.board || []; daily = d.daily || []; yesterday = d.yesterday || null; boardDay = d.day || '';
    } catch (e) { boardError = e.message; }
    boardLoading = false; bump(); renderRank();
  }
  // 游戏进入排行榜页时会调用它：打开 DOM 排行榜弹层（每日榜 / 总榜），并刷新数据
  function refreshBoard() { openRank(); return loadBoard(); }

  // proof：游戏内部生成的加密结算报文 {run, iv, ct, m}（服务器解密后按真实用时和心跳核对，不带的成绩一律不收）
  async function submitScore(distance, coins, proof) {
    if (!user || !proof) return null;
    try {
      const data = await api('score', Object.assign({ distance: Math.floor(distance), coins: Math.floor(coins || 0) }, proof));
      user.best = data.best;
      if (data.dailyRank !== undefined) user.rank = data.dailyRank;
      if (data.record) toast('新纪录 ' + data.best + ' m，已上榜');
      else if (data.dailyRecord) toast('今日新纪录，已上每日榜');
      if (data.record || data.dailyRecord) loadBoard();
      bump();
      return data;
    } catch (e) {
      console.warn('score submit failed', e);
      return null;
    }
  }

  // 上一页留下的提示（登录 / 退出后重新载入）
  try {
    const msg = sessionStorage.getItem('naiwaacct:toast');
    if (msg) { sessionStorage.removeItem('naiwaacct:toast'); setTimeout(() => toast(msg), 800); }
  } catch {}

  // 启动时核对登录状态（令牌过期就当未登录）
  if (token) api('me').then((d) => { user = { username: d.username, best: d.best, rank: d.dailyRank, avatar: d.avatar || '', hero: d.hero || '', frame: d.frame || '', mail: d.mail || 0 }; store.set('user', d.username); bump(); /* v25：不弹领奖弹窗 */ }).catch(() => {});
  // 今日排名会因为别人上榜而变：登录状态下页面在前台时每 60 秒刷新一次
  setInterval(() => {
    if (!token || !user || document.visibilityState !== 'visible') return;
    api('me').then((d) => { if (user && d.username === user.username) { user.best = d.best; user.rank = d.dailyRank; user.frame = d.frame || ''; user.mail = d.mail || 0; bump(); } }).catch(() => {});
  }, 60000);

  // 在线心跳：页面在前台才报，切到后台 / 锁屏就不报，150 秒后服务器自然算离线
  (() => {
    let pid = store.get('pid');
    if (!/^[a-z0-9]{12,32}$/.test(pid)) {
      try { pid = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join(''); }
      catch { pid = (Date.now().toString(36) + Math.random().toString(36).slice(2)).slice(0, 16); }
      store.set('pid', pid);
    }
    const RUN = ['running', 'jumping', 'sliding', 'falling', 'paused', 'reviving', 'dead'];
    const state = () => {
      try {
        const mp = window.__naiwaMP;
        if (mp && typeof mp.inMatch === 'function' && mp.inMatch()) return 'mp';
        const g = window.__naiwaGameApi, p = g && g.phase ? g.phase() : 'idle';
        return RUN.includes(p) ? 'run' : 'home';
      } catch { return 'home'; }
    };
    const ping = () => {
      if (document.visibilityState !== 'visible') return;
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      fetch(API + 'online', { method: 'POST', headers, body: JSON.stringify({ pid, st: state() }), keepalive: true }).catch(() => {});
    };
    setTimeout(ping, 3000);
    setInterval(ping, 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping(); });
  })();

  // ---------- 排行榜弹层：每日榜 / 总榜 ----------
  const css = document.createElement('style');
  css.textContent = [
    '.rk-root{position:fixed;inset:0;z-index:50;display:none;background:linear-gradient(180deg,#bfe3ff 0%,#e9f6ff 55%,#fff6dc 100%);font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#2b3a57;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}',
    '.rk-root.on{display:flex;flex-direction:column}',
    '.rk-head{display:flex;align-items:center;padding:calc(12px + env(safe-area-inset-top)) 14px 6px;gap:10px}',
    '.rk-back{width:44px;height:44px;border-radius:50%;border:3px solid #2b3a57;background:#fff;font-size:28px;font-weight:900;line-height:1;color:#2b3a57;box-shadow:0 3px 0 #2b3a57;padding:0}',
    '.rk-title{flex:1;text-align:center;font-size:27px;font-weight:900;color:#ffe46b;-webkit-text-stroke:3px #2b3a57;paint-order:stroke fill;text-shadow:0 3px 0 #2b3a57;letter-spacing:2px}',
    '.rk-spacer{width:44px}',
    '.rk-tabs{display:flex;margin:6px 16px;background:#fff;border:3px solid #2b3a57;border-radius:999px;overflow:hidden;box-shadow:0 3px 0 #2b3a57}',
    '.rk-tab{flex:1;padding:9px 0;text-align:center;font-weight:900;font-size:17px;border:0;background:transparent;color:#6b86a3;font-family:inherit}',
    '.rk-tab.on{background:linear-gradient(180deg,#ffe46b,#ffae1f);color:#5a2c00}',
    '.rk-prize{margin:8px 16px 2px;padding:8px 12px;background:#fff3cc;border:3px solid #e3a21a;border-radius:16px;font-size:14px;font-weight:800;color:#a85d00;text-align:center;line-height:1.5}',
    '.rk-prize b{color:#c26a00}',
    '.rk-note{margin:2px 0 8px;padding:10px 12px;text-align:center;background:#fff3cc;border:3px solid #e3a21a;border-radius:16px;font-size:14px;font-weight:800;color:#a85d00;line-height:1.5}',
    '.rk-note b{color:#c26a00;font-size:18px;letter-spacing:1px;white-space:nowrap}',
    '.rk-sub{margin:8px 16px 2px;text-align:center;font-size:14px;font-weight:800;color:#4b6a8a}',
    '.rk-list{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;margin:8px 16px 0;padding-bottom:6px}',
    '.rk-row{display:flex;align-items:center;gap:10px;padding:8px 12px;margin-bottom:8px;background:#f2f7fc;border:3px solid #c3d3e2;border-radius:18px}',
    '.rk-row.top{background:#fff3cc;border-color:#e3a21a}',
    '.rk-row.me{background:#dff3ff;border-color:#2f86e0}',
    '.rk-rank{width:38px;text-align:center;font-weight:900;font-size:20px;flex:none}',
    '.rk-medal{width:36px;height:40px;flex:none}',
    '.rk-info{flex:1;min-width:0}',
    '.rk-name{font-weight:800;font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.rk-meta{font-size:12px;color:#6b86a3;font-weight:600}',
    '.rk-dist{font-weight:900;font-size:21px;color:#c26a00;flex:none}',
    '.rk-av{width:46px;height:46px;flex:none;border-radius:50%;object-fit:cover;background:#dff3ff;border:3px solid #fff;box-shadow:0 0 0 2px #2b3a57;box-sizing:border-box}',
    '.rk-row.top .rk-av{border-color:#ffc83a}',
    '.rk-row.me .rk-av{border-color:#2f86e0}',
    '.rk-sub2{display:flex;align-items:center;gap:6px;margin-top:1px;white-space:nowrap;overflow:hidden}',
    '.rk-sub2 b{font-weight:900;font-size:16px;color:#c26a00}',
    '.rk-tag{padding:0 7px;border-radius:999px;background:#e3a21a;color:#fff;font-size:11px;font-weight:900;line-height:18px}',
    '.rk-tag.me{background:#2f86e0}',
    '.rk-when{font-size:12px;font-weight:700;color:#6b86a3}',
    '.rk-addf{display:block;margin:6px auto 0;padding:7px 18px;border:3px solid #2b3a57;border-radius:999px;background:linear-gradient(180deg,#ffe46b,#ffae1f);color:#5a2c00;font-weight:900;font-size:15px;box-shadow:0 3px 0 #2b3a57;font-family:inherit}',
    '.rk-row .rk-medal,.rk-row .rk-rank{margin-left:auto}',
    '.rk-empty{text-align:center;padding:44px 0;font-weight:800;color:#4b6a8a}',
    '.rk-foot{margin:6px 16px calc(14px + env(safe-area-inset-bottom));padding:10px;text-align:center;border:3px solid #c3d3e2;border-radius:999px;background:rgba(255,255,255,.88);font-weight:800;font-size:14px;color:#4b6a8a}',
    '.rk-foot.warn{background:#fff3cc;border-color:#e3a21a;color:#c26a00}',
  ].join('');
  document.head.append(css);

  // 带子元素的创建函数（上面的 $ 只能放文字）
  const mk = (tag, cls, ...kids) => {
    const e = $(tag, cls);
    kids.forEach((k) => e.append(k instanceof Node ? k : document.createTextNode(String(k))));
    return e;
  };
  const rk = $('div', 'rk-root');
  const rkBack = $('button', 'rk-back', '‹');
  const rkTitle = $('div', 'rk-title', '奶神榜');
  const rkHead = mk('div', 'rk-head', rkBack, rkTitle, $('div', 'rk-spacer'));
  rk.append(rkHead);
  const tabDaily = $('button', 'rk-tab on', '每日榜');
  const tabTotal = $('button', 'rk-tab', '总榜');
  const tabFriends = $('button', 'rk-tab', '好友榜');
  rk.append(mk('div', 'rk-tabs', tabDaily, tabTotal, tabFriends));
  const rkBanner = $('div');
  const rkList = $('div', 'rk-list');
  const rkFoot = $('div', 'rk-foot');
  rk.append(rkBanner, rkList, rkFoot);
  document.body.append(rk);

  let tab = 'daily';
  // v24：好友榜（我 + 好友，按最高路程）
  let fbRows = null, fbLoading = false, fbError = '', fbCount = 0;
  async function loadFriendsBoard() {
    if (!user) { fbRows = null; renderRank(); return; }
    if (fbLoading) return;
    fbLoading = true; fbError = ''; renderRank();
    try {
      const d = await api('friends');
      const fr = (d.friends || []).map((f) => ({ name: f.name, distance: Math.floor(Number(f.best) || 0), at: Number(f.bestAt) || 0, avatar: f.avatar || '', frame: f.frame || '' }));
      fbCount = fr.length;
      fr.push({ name: user.username, distance: Math.floor(Number(user.best) || 0), at: 0, avatar: user.avatar || '', frame: user.frame || '' });
      fr.sort((a, b) => b.distance - a.distance || (a.at || 9e15) - (b.at || 9e15));
      fbRows = fr;
    } catch (e) { fbError = e.message; }
    fbLoading = false; renderRank();
  }
  const fmtAt = (t) => { if (!t) return ''; const d = new Date(t + 8 * 3600000); return (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日'; };
  let openedRk = 0;
  let tick = 0;
  const rkOpen = () => rk.classList.contains('on');
  const guard = () => performance.now() - openedRk < 500;
  const pad2 = (n) => String(n).padStart(2, '0');
  // 距北京时间 0:00（每日榜结算）还有多久
  function countdown() {
    const left = 86400000 - ((Date.now() + 8 * 3600000) % 86400000);
    const s = Math.floor(left / 1000);
    return pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor((s % 3600) / 60)) + ':' + pad2(s % 60);
  }
  const fmtDay = (d) => { const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(d || ''); return m ? Number(m[1]) + '月' + Number(m[2]) + '日' : ''; };

  const PLACES = ['冠军', '亚军', '季军'];
  const PRIZES = [10, 5, 3];

  function renderBanner() {
    rkBanner.replaceChildren();
    if (tab === 'daily') {
      // v25：不显示奖金 / 领奖信息；v26：留一个按钮看往期领奖记录
      rkBanner.append($('div', 'rk-sub', '今日最远路程 · 每天 0:00（北京时间）重置'));
      rkBanner.append($('div', 'rk-stop', '⚠️ 每日榜奖金暂时停止发放'));   // v27
      const rwb = $('button', 'rk-rwbtn', '往期领奖记录 ›');
      rwb.onclick = () => { if (!guard()) openRewards(); };
      rkBanner.append(rwb);
    } else if (tab === 'friends') {
      rkBanner.append($('div', 'rk-sub', user ? '我和好友的最高路程' + (fbRows ? ' · 好友 ' + fbCount + ' 位' : '') : '我和好友的最高路程'));
    } else {
      rkBanner.append($('div', 'rk-sub', '全服最远路程 · 前二十名'));
    }
  }

  function renderRank() {
    if (!rkOpen()) return;
    tabDaily.classList.toggle('on', tab === 'daily');
    tabTotal.classList.toggle('on', tab === 'total');
    tabFriends.classList.toggle('on', tab === 'friends');
    renderBanner();
    const rows = (tab === 'daily' ? daily : tab === 'friends' ? (fbRows || []) : board) || [];
    rkList.replaceChildren();
    if (!rows.length) {
      if (tab === 'friends') rkList.append($('div', 'rk-empty', !user ? '登录后就能看我和好友的最高路程' : fbLoading ? '好友榜加载中…' : fbError ? '好友榜加载失败：' + fbError : '还没有数据'));
      else rkList.append($('div', 'rk-empty', boardLoading ? '奶神榜加载中…' : boardError ? '奶神榜加载失败：' + boardError : tab === 'daily' ? '今天还没有人上榜，快去跑一趟！' : '还没有成绩，去屋顶跑一趟吧'));
    }
    rows.slice(0, tab === 'friends' ? 300 : 20).forEach((r, i) => {
      const mine = !!(user && r.name === user.username);
      const row = $('div', 'rk-row' + (i < 3 ? ' top' : '') + (mine ? ' me' : ''));
      // v17：左边头像 → 名字（下面距离）→ 右边排名
      const av = $('img', 'rk-av'); av.alt = ''; av.loading = 'lazy';
      av.onerror = () => { av.onerror = null; av.src = 'subpackages/game-assets/ui-assets/user-face.v1.png'; };
      av.src = r.avatar || 'subpackages/game-assets/ui-assets/user-face.v1.png';
      // 每日榜前三名标出冠军 / 亚军 / 季军和奖金
      const sub = mk('div', 'rk-sub2', $('b', null, Math.floor(r.distance || 0) + ' m'));
      if (mine) sub.append($('span', 'rk-tag me', '我'));
      if (tab === 'friends' && r.at) sub.append($('span', 'rk-when', fmtAt(r.at)));
      row.append(frameBox(av, r.frame, 46), mk('div', 'rk-info', $('div', 'rk-name', r.name || '神秘奶蛙'), sub));
      if (i < 3) { const img = $('img', 'rk-medal'); img.src = 'web/icons/medal-' + (i + 1) + '.svg?v=2'; img.alt = String(i + 1); row.append(img); }
      else row.append($('div', 'rk-rank', String(i + 1)));
      // v16：点榜单上的名字看这个人的个人主页
      if (r.name) { row.style.cursor = 'pointer'; row.onclick = () => { if (!guard()) openProfile(r.name); }; }
      rkList.append(row);
    });
    if (tab === 'friends' && user && fbRows && !fbCount) {
      const add = $('button', 'rk-addf', '去加好友');
      add.onclick = () => { if (guard()) return; try { if (window.__naiwaFriends && window.__naiwaFriends.open) { closeRank(false); window.__naiwaFriends.open(); } } catch {} };
      rkList.append(mk('div', 'rk-note', '还没有好友，加了好友就能在这里比谁跑得远'), add);
    }
    if (tab === 'daily') {
      // v25：不显示领奖提示
    }
    if (user) {
      const myDaily = (daily || []).find((r) => r.name === user.username);
      rkFoot.className = 'rk-foot';
      rkFoot.textContent = '已登录：' + user.username + '  ·  ' + (tab === 'daily' ? '我的今日最高 ' + (myDaily ? Math.floor(myDaily.distance) : 0) : '我的最高 ' + (user.best || 0)) + ' m' + (tab === 'friends' && fbRows ? '  ·  好友里排第 ' + (fbRows.findIndex((r) => r.name === user.username) + 1) : '');
    } else {
      rkFoot.className = 'rk-foot warn';
      rkFoot.textContent = '未登录：成绩不会记录到奶神榜，点这里登录';
    }
  }

  function openRank() {
    openedRk = performance.now();
    const nb = document.querySelector('div[style*="99999"]');
    rkHead.style.paddingTop = nb ? 'calc(' + (Math.ceil(nb.getBoundingClientRect().height) + 8) + 'px)' : '';
    tab = 'daily';
    rk.classList.add('on');
    renderRank();
    clearInterval(tick);
    tick = setInterval(() => { if (tab === 'daily') renderBanner(); }, 1000);
  }
  // 点返回时顺便给游戏发一个 Esc，让游戏本体退出排行榜页回到首页
  function closeRank(fromKey) {
    if (!rkOpen()) return;
    rk.classList.remove('on');
    clearInterval(tick);
    if (!fromKey) { try { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true })); } catch {} }
  }
  rkBack.onclick = () => { if (!guard()) closeRank(false); };
  tabDaily.onclick = () => { if (guard()) return; tab = 'daily'; renderRank(); };
  tabTotal.onclick = () => { if (guard()) return; tab = 'total'; renderRank(); };
  tabFriends.onclick = () => { if (guard()) return; tab = 'friends'; renderRank(); loadFriendsBoard(); };
  rkFoot.onclick = () => { if (guard()) return; if (!user) open(); };
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && rkOpen()) closeRank(true); }, true);

  // ---------- 昨日冠军领奖弹窗 ----------
  function showPrize(p) {
    card.replaceChildren();
    prizeOpen = true;
    card.append($('h2', null, '恭喜你！'));
    card.append($('p', 'mp-sub', '你是昨日（' + fmtDay(p.day) + '）每日排行第一名，成绩 ' + p.distance + ' m'));
    card.append($('p', 'mp-sub', '奖励：10 元奶蛙资金'));
    card.append($('p', 'mp-sub', '加Q群找群主领取'));
    const num = $('div', 'mp-room-code', '2151040255');
    num.style.cssText = 'font-size:30px;letter-spacing:1px;white-space:nowrap;overflow:visible;text-align:center;width:auto;max-width:100%;padding:6px 0';
    card.append(num);
    const copy = $('button', 'mp-btn', '复制群号');
    const ok = $('button', 'mp-btn mp-primary', '我知道了');
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText('2151040255'); copy.textContent = '已复制'; }
      catch { copy.textContent = '群号：2151040255'; }
    };
    ok.onclick = close;
    card.append(copy, ok);
    show();
  }
  // 等游戏加载界面走完再弹，免得被加载画面盖住
  function schedulePrize(p) {
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (document.getElementById('boot') && tries < 130) return;
      clearInterval(t);
      setTimeout(() => { if (modal.hidden) showPrize(p); }, 800);
    }, 700);
  }
  // ---------- 个人主页（v16e：用户说 v16c "不符合主题、一股 AI 味"——改回游戏自己的美术和界面：
  //   舞台直接用商店的神殿背景图 shop-temple-bg.jpg（英雄站在紫金回纹圆台上），排名用 naiwa-laurel-crest.png 桂冠徽章，金币用 coin-icon.png；
  //   顶栏 / 页签 / 卡片 / 列表行沿用奶神榜（rk-*）的白卡深蓝描边、金色描边标题、橙色数字；按钮用游戏的黄橙渐变。） ----------
  const UI = 'subpackages/game-assets/ui-assets/', UI2 = 'subpackages/game-assets/ui-assets/';   // v20：UI 原来写死 mox2 的域名（国内直连不通，默认头像出不来）
  const pfCss = document.createElement('style');
  pfCss.textContent = [
    '.pf-root{position:fixed;inset:0;z-index:60;display:none;flex-direction:column;background:linear-gradient(180deg,#bfe3ff 0%,#e9f6ff 55%,#fff6dc 100%);font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#2b3a57;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}',
    '.pf-root.on{display:flex}',
    '.pf-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0 14px calc(18px + env(safe-area-inset-bottom))}',
    '.pf-wrap{max-width:520px;margin:0 auto}',
    '.pf-root > .rk-tabs{margin:2px max(14px, calc(50% - 260px)) 10px}',
    // 神殿舞台：商店背景图，英雄站在紫金圆台上
    '.pf-stage{position:relative;aspect-ratio:1/0.82;border:3px solid #2b3a57;border-radius:22px;box-shadow:0 4px 0 #2b3a57;overflow:hidden;background:#d9c9f0}',
    '.pf-stage .bg{position:absolute;left:0;top:-38%;width:100%;height:auto;display:block}',
    '.pf-stage .hero{position:absolute;left:50%;bottom:33%;height:58%;transform:translateX(-50%);object-fit:contain;object-position:bottom;filter:drop-shadow(0 3px 0 rgba(43,58,87,.25))}',
    '.pf-btn{padding:6px 14px;border-radius:999px;border:3px solid #2b3a57;background:linear-gradient(180deg,#ffe46b,#ffae1f);color:#5a2c00;font-weight:900;font-size:14px;box-shadow:0 3px 0 #2b3a57;font-family:inherit}',
    '.pf-stage .pf-btn{position:absolute;right:10px;top:10px}',
    // 身份卡（白卡深蓝描边，压在舞台下边）
    '.pf-id{position:relative;margin:-34px 8px 0;padding:12px;background:#fff;border:3px solid #2b3a57;border-radius:20px;box-shadow:0 4px 0 #2b3a57;display:flex;gap:12px;align-items:center}',
    '.pf-face{position:relative;width:78px;height:78px;flex:none}',
    '.pf-face img{width:78px;height:78px;border-radius:50%;object-fit:cover;border:4px solid #ffc83a;box-shadow:0 0 0 3px #2b3a57;background:#fff;box-sizing:border-box;display:block}',
    '.pf-face .pf-btn{position:absolute;z-index:5;left:50%;bottom:-12px;transform:translateX(-50%);padding:1px 8px;font-size:11px;border-width:2px;box-shadow:0 2px 0 #2b3a57;white-space:nowrap}',
    '.pf-name{font-size:21px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.pf-rank{display:flex;align-items:center;gap:4px;margin-top:4px}',
    '.pf-rank img{width:34px;height:34px;flex:none}',
    '.pf-rank span{padding:2px 10px;border-radius:999px;background:#fff3cc;border:2px solid #e3a21a;color:#a85d00;font-size:13px;font-weight:900;white-space:nowrap}',
    '.pf-rank.off img{filter:grayscale(1);opacity:.5}.pf-rank.off span{background:#f2f7fc;border-color:#c3d3e2;color:#6b86a3}',
    '.pf-sub{margin-top:4px;font-size:13px;font-weight:800;color:#4b6a8a}',
    '.pf-sub b{color:#c26a00}',
    '.pf-msg{margin:8px 4px 0;font-size:13px;font-weight:900;color:#d9534f;text-align:center}',
    // 小节标题（同奶神榜标题的金色描边字，小一号）
    '.pf-sec{display:flex;justify-content:space-between;align-items:flex-end;margin:16px 4px 8px}',
    '.pf-sec h3{margin:0;font-size:20px;font-weight:900;color:#ffe46b;-webkit-text-stroke:3px #2b3a57;paint-order:stroke fill;text-shadow:0 2px 0 #2b3a57;letter-spacing:1px}',
    '.pf-more{border:0;background:transparent;color:#2f86e0;font-size:14px;font-weight:900;font-family:inherit;padding:0}',
    // 数据（白卡 3×2）
    '.pf-card{background:#fff;border:3px solid #2b3a57;border-radius:20px;box-shadow:0 4px 0 #2b3a57}',
    '.pf-nums{display:grid;grid-template-columns:repeat(3,1fr)}',
    '.pf-num{padding:10px 4px;text-align:center;border-right:2px dashed #e1ebf4;border-bottom:2px dashed #e1ebf4}',
    '.pf-num:nth-child(3n){border-right:0}.pf-num:nth-child(n+4){border-bottom:0}',
    '.pf-num b{display:block;font-size:21px;font-weight:900;color:#c26a00}',
    '.pf-num span{font-size:12px;font-weight:800;color:#6b86a3}',
    // 我的英雄
    '.pf-heads{display:flex;gap:8px;align-items:center;padding:10px 12px}',
    '.pf-head{width:48px;height:48px;flex:none;border-radius:50%;object-fit:cover;object-position:top;background:#dff3ff;border:3px solid #2b3a57}',
    '.pf-head.on{border-color:#e3a21a;box-shadow:0 0 0 2px #2b3a57}',
    '.pf-cnt{margin-left:auto;font-size:14px;font-weight:900;color:#4b6a8a;white-space:nowrap}',
    // 战绩行（同奶神榜的行）
    '.pf-row{display:flex;align-items:center;gap:10px;padding:8px 12px;margin-bottom:8px;background:#f2f7fc;border:3px solid #c3d3e2;border-radius:18px}',
    '.pf-row.w{background:#effaf1;border-color:#8ad19a}.pf-row.l{background:#fff3f2;border-color:#f2b6b0}.pf-row.best{background:#fff3cc;border-color:#e3a21a}',
    '.pf-row > img{width:40px;height:40px;flex:none;border-radius:50%;object-fit:cover;object-position:top;background:#dff3ff;border:2px solid #2b3a57}',
    '.pf-mid{flex:1;min-width:0}',
    '.pf-t1{font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.pf-t2{font-size:12px;font-weight:600;color:#6b86a3;white-space:nowrap;display:flex;align-items:center;gap:3px}',
    '.pf-t2 img{width:15px;height:15px;margin-left:6px}',
    '.pf-dist{flex:none;font-size:20px;font-weight:900;color:#c26a00}',
    '.pf-tag{display:inline-block;margin-right:6px;padding:0 8px;border-radius:999px;font-size:12px;font-weight:900;color:#fff;background:#2f86e0;vertical-align:2px}',
    '.pf-tag.w{background:#2e9e5b}.pf-tag.l{background:#d9534f}.pf-tag.best{background:#e3a21a}',
    '.pf-empty{text-align:center;padding:30px 0;font-weight:800;color:#4b6a8a}',
    '.pf-note{margin:2px 0 10px;text-align:center;font-size:13px;font-weight:800;color:#4b6a8a}',
    '.pf-note b{color:#c26a00}',
    // 英雄（同商店卡片：白卡深蓝描边）
    '.pf-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}',
    '.pf-frames{display:flex;gap:4px;align-items:center;padding:6px 10px;flex-wrap:wrap}',
    '.pf-fmini{position:relative;flex:none;width:40px;height:40px;margin:9px 7px}',
    '.pf-fmini img.f{width:40px;height:40px;border-radius:50%;object-fit:cover;display:block}',
    '.pf-fc{position:relative;background:#fff;border:3px solid #2b3a57;border-radius:18px;box-shadow:0 3px 0 #2b3a57;overflow:hidden;text-align:center;padding-top:14px}',
    '.pf-fc .pf-fbox{position:relative;width:60px;height:60px;margin:0 auto 12px}',
    '.pf-fc .pf-fbox img.f{width:60px;height:60px;border-radius:50%;object-fit:cover;display:block}',
    '.pf-fc>div.n{padding:4px 2px 6px;font-size:13px;font-weight:900;border-top:2px solid #e1ebf4}',
    '.pf-fc.on{border-color:#e3a21a;box-shadow:0 0 0 3px #2b3a57,0 4px 0 3px #2b3a57}',
    '.pf-fc .pf-wear{position:absolute;top:4px;left:4px;z-index:5;padding:1px 6px;border-radius:8px;background:#e3a21a;color:#fff;font-size:11px;font-weight:900}',
    '.pf-hc{position:relative;background:#fff;border:3px solid #2b3a57;border-radius:18px;box-shadow:0 3px 0 #2b3a57;overflow:hidden;text-align:center}',
    '.pf-hc img{width:100%;aspect-ratio:1/1.1;object-fit:contain;object-position:bottom;display:block;background:linear-gradient(180deg,#dff3ff,#fff6dc)}',
    '.pf-hc div{padding:4px 2px 6px;font-size:13px;font-weight:900;border-top:2px solid #e1ebf4}',
    '.pf-hc.on{border-color:#e3a21a;box-shadow:0 0 0 3px #2b3a57,0 4px 0 3px #2b3a57}',
    '.pf-hc.on::after{content:"展示中";position:absolute;left:6px;top:6px;padding:1px 8px;border-radius:999px;background:linear-gradient(180deg,#ffe46b,#ffae1f);border:2px solid #2b3a57;color:#5a2c00;font-size:11px;font-weight:900}',
    '.pf-hc.lock img{filter:grayscale(1);opacity:.45}',
    '.pf-hc.lock div{color:#9fb3c8}',
    '.pf-hc.lock::before{content:"未拥有";position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);padding:2px 10px;border-radius:999px;background:#fff;border:2px solid #9fb3c8;color:#6b86a3;font-size:12px;font-weight:900;z-index:1;white-space:nowrap}',
    // v30：名字旁的笔（改名字）、退出登录旁的改密码
    '.pf-nrow{display:flex;align-items:center;gap:6px;min-width:0}',
    '.pf-nrow .pf-name{min-width:0}',
    '.pf-pen{flex:none;width:28px;height:28px;padding:0;border-radius:50%;border:2px solid #2b3a57;background:linear-gradient(180deg,#ffe46b,#ffae1f);box-shadow:0 2px 0 #2b3a57;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}',
    '.pf-pen svg{width:15px;height:15px;display:block}',
    '.pf-pen:active{transform:translateY(2px);box-shadow:none}',
    '.pf-outs{display:flex;justify-content:center;gap:10px;margin:18px auto 4px}',
    '.pf-outs .pf-out{margin:0}',
    '.pf-out{display:block;margin:18px auto 4px;padding:8px 22px;border-radius:999px;border:3px solid #c3d3e2;background:#fff;color:#6b86a3;font-weight:900;font-size:14px;font-family:inherit}',
    // v22：身份卡下面的一排按钮（加好友 / 举报 / 分享）
    '.pf-acts{display:flex;gap:8px;margin:14px 8px 0}',
    '.pf-acts .pf-btn{flex:1;padding:8px 6px;font-size:15px;white-space:nowrap}',
    '.pf-acts .pf-btn.g{background:#fff;color:#4b6a8a}',
    '.pf-acts .pf-btn.r{flex:0 0 auto;padding:8px 14px;background:#fff;color:#d9534f;border-color:#d9534f;box-shadow:0 3px 0 #d9534f}',
    '.pf-acts .pf-btn:disabled{opacity:.6}',
    '.pf-tip{margin:8px 4px 0;font-size:13px;font-weight:900;color:#2e9e5b;text-align:center;min-height:0}',
    '.pf-tip.err{color:#d9534f}',
    // v22：举报 / 分享弹框（盖在主页上）
    '.pf-dlg{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(30,50,90,.55);padding:16px;box-sizing:border-box}',
    '.pf-dlg-c{width:min(380px,100%);max-height:100%;overflow-y:auto;box-sizing:border-box;padding:16px 16px 14px;background:#fff;border:3px solid #2b3a57;border-radius:22px;box-shadow:0 5px 0 #2b3a57;user-select:text;-webkit-user-select:text}',
    '.pf-dlg-c h4{margin:0 0 4px;font-size:20px;font-weight:900;text-align:center}',
    '.pf-dlg-c p{margin:0 0 10px;font-size:13px;font-weight:700;color:#6b86a3;text-align:center}',
    '.pf-opt{display:flex;align-items:center;gap:10px;padding:10px 12px;margin-bottom:8px;border:3px solid #c3d3e2;border-radius:16px;background:#f2f7fc;font-size:16px;font-weight:900;cursor:pointer}',
    '.pf-opt.on{border-color:#d9534f;background:#fff3f2;color:#b8322c}',
    '.pf-opt i{width:20px;height:20px;flex:none;border-radius:6px;border:3px solid #9fb3c8;background:#fff;box-sizing:border-box}',
    '.pf-opt.on i{border-color:#d9534f;background:#d9534f radial-gradient(circle,#fff 30%,transparent 34%)}',
    '.pf-opt small{margin-left:auto;font-size:12px;font-weight:700;color:#9fb3c8}',
    '.pf-ta{display:block;width:100%;box-sizing:border-box;min-height:84px;padding:10px;border:3px solid #c3d3e2;border-radius:14px;font-size:15px;font-weight:600;line-height:1.4;font-family:inherit;color:#2b3a57;resize:vertical}',
    '.pf-ta:focus,.pf-link:focus{outline:none;border-color:#2f86e0}',
    '.pf-cnt2{text-align:right;font-size:12px;font-weight:700;color:#9fb3c8;margin:2px 2px 0}',
    '.pf-link{display:block;width:100%;box-sizing:border-box;padding:10px;border:3px solid #c3d3e2;border-radius:14px;font-size:14px;font-weight:700;font-family:inherit;color:#2b3a57;background:#f2f7fc}',
    '.pf-dlg-b{display:flex;gap:10px;margin-top:12px}',
    '.pf-dlg-b .pf-btn{flex:1;padding:9px 0;font-size:16px}',
    '.pf-dlg-b .pf-btn.g{background:#fff;color:#4b6a8a}',
    '.pf-dlg-b .pf-btn.r{background:linear-gradient(180deg,#ff8a7a,#e0453a);color:#fff}'
  ].join('');
  document.head.append(pfCss);
  const pf = $('div', 'pf-root');
  const pfBack = $('button', 'rk-back', '‹');
  const pfHead = mk('div', 'rk-head', pfBack, $('div', 'rk-title', '个人主页'), $('div', 'rk-spacer'));
  const pfTabs = $('div', 'rk-tabs');
  const pfBody = $('div', 'pf-body');
  pf.append(pfHead, pfTabs, pfBody);
  document.body.append(pf);
  const pfFile = $('input'); pfFile.type = 'file'; pfFile.accept = 'image/*'; pfFile.style.display = 'none'; pf.append(pfFile);
  let pfOpenedAt = 0, pfName = '', pfData = null, pfMsg = '', pfFilter = 'all', pfTab = 'home';
  let pfRel = '', pfOpts = null, pfTip = '', pfTipErr = false, pfBusy = false, pfDlg = null;   // v22
  const pfGuard = () => performance.now() - pfOpenedAt < 450;
  const DEF_FACE = UI + 'user-face.v1.png';
  const heroes = () => { try { return (window.__naiwaHeroes && window.__naiwaHeroes()) || []; } catch { return []; } };
  const heroOf = (id) => heroes().find((h) => h.id === id) || null;
  const heroName = (id) => { const h = heroOf(id); return h ? h.name : (id || '-'); };
  const fmtT = (t) => { const d = new Date(t + 8 * 3600000); return (d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate()) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()); };
  const isSelf = () => !!(user && pfName && user.username.toLowerCase() === pfName.toLowerCase());
  const fmtNum = (n) => n >= 100000 ? (Math.round(n / 1000)) + 'k' : n >= 10000 ? (Math.round(n / 100) / 10) + 'k' : String(n);
  const ownedIds = () => { if (isSelf()) return heroes().filter((h) => h.owned).map((h) => h.id); return (pfData && pfData.owned) || ['classic']; };
  // 美术图：先从外挂取，取不到退回主站
  function art(name, cls) { const im = $('img', cls); im.alt = ''; im.onerror = () => { im.onerror = null; im.src = UI2 + name; }; im.src = UI + name; return im; }
  // v19：有头像框的话，把头像放进一个 d×d 的盒子，框盖在外面（超出盒子的部分用上下外边距让出来）
  function frameBox(avEl, frameId, d) {
    const F = window.__naiwaFrames;
    if (!frameId || !F || !F.has(frameId)) return avEl;
    const box = document.createElement('div');
    box.style.cssText = 'position:relative;flex:none;width:' + d + 'px;height:' + d + 'px;margin:12px 6px 12px 6px';
    box.append(avEl); F.dom(box, frameId, d);
    return box;
  }
  function faceImg(url) { const img = $('img'); img.alt = ''; img.onerror = () => { img.onerror = null; img.src = UI2 + 'user-face.v1.png'; }; img.src = url || DEF_FACE; return img; }
  function heroImg(id, cls) { const im = $('img', cls); im.alt = ''; const h = heroOf(id); if (h && h.img) im.src = h.img; else im.style.visibility = 'hidden'; return im; }
  function setTab(t) { pfTab = t; pfBody.scrollTop = 0; renderProfile(); }
  function renderTabs() {
    pfTabs.replaceChildren();
    [['home', '主页'], ['hist', '战绩'], ['hero', '英雄'], ['frame', '头像框']].forEach(([k, l]) => { const b = $('button', 'rk-tab' + (pfTab === k ? ' on' : ''), l); b.onclick = () => { if (!pfGuard() && pfTab !== k) setTab(k); }; pfTabs.append(b); });
  }
  async function pickHero(id) {
    try { const d = await api('hero', { hero: id }); user.hero = d.hero || id; pfData.hero = user.hero; pfMsg = ''; bump(); }
    catch (e) { pfMsg = e.message; }
    renderProfile();
  }
  function histRow(e, p, ref) {
    const best = !e.mp && ref && !ref.done && p.best > 0 && Math.floor(e.d || 0) === p.best;
    if (best) ref.done = true;
    const row = $('div', 'pf-row' + (e.mp ? (e.win ? ' w' : ' l') : (best ? ' best' : '')));
    const t1 = $('div', 'pf-t1');
    if (e.mp) t1.append($('span', 'pf-tag ' + (e.win ? 'w' : 'l'), e.win ? '胜' : '负'), document.createTextNode('双人对战 · ' + (e.opp || '神秘奶蛙')));
    else { if (best) t1.append($('span', 'pf-tag best', '最佳')); t1.append(document.createTextNode('单人奔跑 · ' + heroName(e.ch))); }
    const t2 = $('div', 'pf-t2', fmtT(e.t) + (e.mp ? ' · ' + heroName(e.ch) : '')); t2.append(art('coin-icon.png'), document.createTextNode(String(e.c || 0)));
    row.append(heroImg(e.ch), mk('div', 'pf-mid', t1, t2), $('div', 'pf-dist', Math.floor(e.d || 0) + ' m'));
    return row;
  }
  function renderHome(wrap, p, self) {
    const t = p.tot || {}, hid = p.hero || 'classic', own = ownedIds();
    // 神殿舞台
    const stage = $('div', 'pf-stage');
    stage.append(art('shop-temple-bg.jpg', 'bg'), heroImg(hid, 'hero'));
    if (self) { const b = $('button', 'pf-btn', '换英雄'); b.onclick = () => { if (!pfGuard()) setTab('hero'); }; stage.append(b); }
    wrap.append(stage);
    // 身份卡
    const face = $('div', 'pf-face'); face.append(faceImg(p.avatar));
    if (p.frame && window.__naiwaFrames && window.__naiwaFrames.has(p.frame)) { face.style.margin = '22px 30px 22px 22px'; window.__naiwaFrames.dom(face, p.frame, 78); }
    if (self) { const b = $('button', 'pf-btn', '换头像'); b.onclick = (e) => { e.stopPropagation(); if (!pfGuard()) pfFile.click(); }; face.append(b);
      face.style.cursor = 'pointer'; face.onclick = () => { if (!pfGuard()) pfFile.click(); }; }   // v31：戴着头像框时按钮被框盖住；点头像本身也能换
    const rank = $('div', 'pf-rank' + (p.dailyRank > 0 ? '' : ' off'));
    rank.append(art('naiwa-laurel-crest.png'), $('span', null, p.dailyRank > 0 ? '奶神榜 今日第 ' + p.dailyRank + ' 名' : '今日还没上奶神榜'));
    const sub = $('div', 'pf-sub'); sub.append(document.createTextNode('全服最高 '), $('b', null, (p.best || 0) + ' m'));
    const info = $('div'); info.style.minWidth = '0';
    const canEdit = self && !/^抖音[0-9a-f]{8}$/.test(p.name);   // v30：抖音账号的名字跟登录绑定，不能改
    if (canEdit) {
      const pen = $('button', 'pf-pen'); pen.type = 'button'; pen.title = '改名字'; pen.setAttribute('aria-label', '改名字');
      pen.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="#5a2c00" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
      pen.onclick = () => { if (!pfGuard()) openRename(p.name); };
      info.append(mk('div', 'pf-nrow', $('div', 'pf-name', p.name), pen), rank, sub);
    } else info.append($('div', 'pf-name', p.name), rank, sub);
    wrap.append(mk('div', 'pf-id', face, info));
    wrap.append(actsBar(p, self));   // v22：加好友 / 分享 / 举报
    if (pfTip) wrap.append($('div', 'pf-tip' + (pfTipErr ? ' err' : ''), pfTip));
    if (self && pfMsg) wrap.append($('div', 'pf-msg', pfMsg));
    // 数据
    const days = p.created ? Math.max(1, Math.ceil((Date.now() - p.created) / 86400000)) : 0;
    const num = (n, l) => mk('div', 'pf-num', $('b', null, String(n)), $('span', null, l));
    wrap.append(mk('div', 'pf-sec', $('h3', null, '神界战绩')));
    wrap.append(mk('div', 'pf-card pf-nums',
      num(t.runs || 0, '单人奔跑'), num(fmtNum(t.dist || 0), '总里程（米）'), num(own.length + '/' + (heroes().length || 15), '拥有英雄'),
      num(t.mp || 0, '双人对战'), num(t.win || 0, '对战胜场'), num(days ? days + ' 天' : '-', '来到神界')));
    // 英雄
    const m1 = $('button', 'pf-more', '全部英雄 ›'); m1.onclick = () => { if (!pfGuard()) setTab('hero'); };
    wrap.append(mk('div', 'pf-sec', $('h3', null, '英雄'), m1));
    const heads = $('div', 'pf-card pf-heads');
    [hid].concat(own.filter((x) => x !== hid)).slice(0, 5).forEach((x, i) => heads.append(heroImg(x, 'pf-head' + (i === 0 ? ' on' : ''))));
    heads.append($('span', 'pf-cnt', '共 ' + own.length + ' 位'));
    wrap.append(heads);
    // v23：头像框
    const fids = frameIds(p);
    const m3 = $('button', 'pf-more', '全部头像框 ›'); m3.onclick = () => { if (!pfGuard()) setTab('frame'); };
    wrap.append(mk('div', 'pf-sec', $('h3', null, '头像框'), m3));
    const fr = $('div', 'pf-card pf-frames');
    if (!fids.length) fr.append($('div', 'pf-empty', '还没有头像框'));
    else { const cur = p.frame || ''; fids.slice().sort((a, b) => (b === cur) - (a === cur)).slice(0, 5).forEach((id) => fr.append(framedFace(p, id, 'pf-fmini', 40))); fr.append($('span', 'pf-cnt', '共 ' + fids.length + ' 个')); }
    wrap.append(fr);
    // 最近战绩
    const m2 = $('button', 'pf-more', '全部战绩 ›'); m2.onclick = () => { if (!pfGuard()) setTab('hist'); };
    wrap.append(mk('div', 'pf-sec', $('h3', null, '最近战绩'), m2));
    const hs = (p.hist || []).slice(0, 3);
    if (!hs.length) wrap.append(mk('div', 'pf-card', $('div', 'pf-empty', self ? '还没有记录，去屋顶跑一趟吧' : '还没有记录')));
    const ref = { done: false }; hs.forEach((e) => wrap.append(histRow(e, p, ref)));
    if (self) {
      const out = $('button', 'pf-out', '退出登录');
      out.onclick = async () => {
        if (pfGuard()) return;
        out.disabled = true;
        try { const g = window.__naiwaGameApi; if (g && g.flushAccountSave) await g.flushAccountSave(); } catch {}
        try { await api('logout', {}); } catch {}
        setSession(null); closeProfile(); reloadWith('已退出登录，切换回本机游客进度');
      };
      // v30：改密码放在退出登录旁边
      if (!/^抖音[0-9a-f]{8}$/.test(p.name)) {
        const cp = $('button', 'pf-out', '改密码'); cp.onclick = () => { if (!pfGuard()) openChpass(); };
        wrap.append(mk('div', 'pf-outs', cp, out));
      } else wrap.append(out);
    }
  }
  // v23：拥有的头像框（只列 frames.v5 认识的）
  const frameIds = (p) => { const F = window.__naiwaFrames; return ((p && p.frames) || []).filter((id) => F && F.has(id)); };
  const frameName = (id) => { const F = window.__naiwaFrames; return (F && F.names && F.names[id]) || id; };
  function framedFace(p, id, cls, d) {
    const box = $('div', cls); const im = faceImg(p.avatar); im.className = 'f'; box.append(im);
    try { window.__naiwaFrames.dom(box, id, d); } catch {}
    box.title = frameName(id); return box;
  }
  function renderFrames(wrap, p, self) {
    const ids = frameIds(p), cur = p.frame || '';
    const note = $('div', 'pf-note'); note.append(document.createTextNode('已拥有 '), $('b', null, ids.length + ' 个'), document.createTextNode(self ? '  ·  在神界商店的「头像框」页佩戴' : ''));
    wrap.append(note);
    if (!ids.length) { wrap.append(mk('div', 'pf-card', $('div', 'pf-empty', self ? '还没有头像框，上每日榜前 20 名就能领' : '还没有头像框'))); return; }
    const grid = $('div', 'pf-grid');
    ids.slice().sort((a, b) => (b === cur) - (a === cur)).forEach((id) => {
      const c = $('div', 'pf-fc' + (id === cur ? ' on' : ''));
      if (id === cur) c.append($('span', 'pf-wear', '佩戴中'));
      c.append(framedFace(p, id, 'pf-fbox', 60), $('div', 'n', frameName(id)));
      grid.append(c);
    });
    wrap.append(grid);
  }
  function renderHist(wrap, p, self) {
    const f = $('div', 'rk-tabs'); f.style.margin = '0 0 10px';
    [['all', '全部'], ['solo', '单人奔跑'], ['mp', '双人对战']].forEach(([k, l]) => { const b = $('button', 'rk-tab' + (pfFilter === k ? ' on' : ''), l); b.onclick = () => { if (pfGuard()) return; pfFilter = k; renderProfile(); }; f.append(b); });
    wrap.append(f);
    const rows = (p.hist || []).filter((e) => pfFilter === 'all' || (pfFilter === 'mp' ? e.mp : !e.mp));
    if (!rows.length) wrap.append(mk('div', 'pf-card', $('div', 'pf-empty', (p.hist && p.hist.length) ? '这一类还没有记录' : (self ? '还没有记录，去屋顶跑一趟吧' : '还没有记录'))));
    const ref = { done: false }; rows.forEach((e) => wrap.append(histRow(e, p, ref)));
    wrap.append($('div', 'pf-note', '保留最近 50 局'));
  }
  function renderHeroes(wrap, p, self) {
    const own = ownedIds(), all = heroes(), hid = p.hero || 'classic';
    const note = $('div', 'pf-note'); note.append(document.createTextNode('已拥有 '), $('b', null, own.length + ' / ' + (all.length || 15)), document.createTextNode(self ? '  ·  点拥有的英雄放到神殿展示' : ''));
    wrap.append(note);
    if (self && pfMsg) wrap.append($('div', 'pf-msg', pfMsg));
    const grid = $('div', 'pf-grid');
    if (!all.length) grid.append($('div', 'pf-empty', '英雄还没加载好，稍后再试'));
    all.slice().sort((a, b) => (own.includes(b.id) - own.includes(a.id))).forEach((x) => {
      const has = own.includes(x.id);
      const c = $('div', 'pf-hc' + (x.id === hid ? ' on' : '') + (has ? '' : ' lock'));
      c.append(heroImg(x.id), $('div', null, x.name));
      if (self && has && x.id !== hid) { c.style.cursor = 'pointer'; c.onclick = () => { if (!pfGuard()) pickHero(x.id); }; }
      grid.append(c);
    });
    wrap.append(grid);
  }
  function renderProfile() {
    renderTabs();
    const wrap = $('div', 'pf-wrap');
    pfBody.replaceChildren(wrap);
    if (!pfData) { wrap.append(mk('div', 'pf-card', $('div', 'pf-empty', pfMsg || '加载中…'))); return; }
    const self = isSelf();
    if (pfTab === 'hist') renderHist(wrap, pfData, self);
    else if (pfTab === 'hero') renderHeroes(wrap, pfData, self);
    else if (pfTab === 'frame') renderFrames(wrap, pfData, self);
    else renderHome(wrap, pfData, self);
  }
  // ---------- v22：加好友 / 举报 / 分享 ----------
  function say(t, err) { pfTip = t || ''; pfTipErr = !!err; renderProfile(); }
  // 登录框（.mp-root，层级 6）默认在主页（60）下面：从主页打开时临时放到最上面；登录成功会重新加载页面，地址里的 ?u= 还在，会再打开这个主页
  function loginFirst(what) { say('登录后才能' + what, true); if (!(pfOpts && pfOpts.top)) { showAuth('login'); root.style.zIndex = '100004'; } }
  function closeDlg() { if (pfDlg) { pfDlg.remove(); pfDlg = null; } }
  function dlg(...kids) {
    closeDlg();
    const d = $('div', 'pf-dlg'), c = mk('div', 'pf-dlg-c', ...kids), at = performance.now();
    d.append(c);
    d.addEventListener('click', (e) => { if (e.target === d && performance.now() - at > 450) closeDlg(); });
    pf.append(d); pfDlg = d;
    return c;
  }
  function actsBar(p, self) {
    const bar = $('div', 'pf-acts');
    const sh = $('button', 'pf-btn' + (self ? '' : ' g'), self ? '分享我的主页' : '分享');
    sh.onclick = () => { if (!pfGuard()) shareProfile(p.name); };
    if (self) { bar.append(sh); return bar; }   // v30：改名字 / 改密码挪到名字旁的笔、退出登录旁边
    let fb;
    if (pfRel === 'friend') { fb = $('button', 'pf-btn', '发消息'); fb.onclick = () => { if (!pfGuard()) chatWith(p.name); }; }
    else if (pfRel === 'sent') { fb = $('button', 'pf-btn g', '已申请好友'); fb.disabled = true; }
    else if (pfRel === 'incoming') { fb = $('button', 'pf-btn', '同意好友申请'); fb.onclick = () => { if (!pfGuard()) friendAct(p.name, true); }; }
    else { fb = $('button', 'pf-btn', '加好友'); fb.onclick = () => { if (!pfGuard()) friendAct(p.name, false); }; }
    if (pfBusy) fb.disabled = true;
    const rp = $('button', 'pf-btn r', '举报'); rp.onclick = () => { if (!pfGuard()) openReport(p.name); };
    bar.append(fb, sh, rp);
    return bar;
  }
  async function friendAct(name, accept) {
    if (!user) { loginFirst('加好友'); return; }
    pfBusy = true; renderProfile();
    try {
      if (accept) { await api('friendans', { from: name, ok: true }); pfRel = 'friend'; pfTip = '你们已经是好友了，可以发消息了'; }
      else { const d = await api('friendreq', { to: name }); pfRel = d.st === 'friend' ? 'friend' : 'sent'; pfTip = pfRel === 'friend' ? '你们已经是好友了，可以发消息了' : '好友申请已发送，等对方同意'; }
      pfTipErr = false;
      try { const F = window.__naiwaFriends; if (F && F.refresh) F.refresh(); } catch {}
    } catch (e) { pfTip = e.message; pfTipErr = true; }
    pfBusy = false; renderProfile();
  }
  function chatWith(name) {
    const o = pfOpts;
    closeProfile();
    if (o && o.onChat) { o.onChat(name); return; }
    const F = window.__naiwaFriends;
    if (F && F.chatWith) F.chatWith(name); else if (F && F.open) F.open();
  }
  function openReport(name) {
    if (!user) { loginFirst('举报'); return; }
    const sel = new Set();
    const ta = $('textarea', 'pf-ta'); ta.maxLength = 200; ta.placeholder = '写一下具体情况（选填，最多 200 字）';
    const cnt = $('div', 'pf-cnt2', '0/200'); ta.oninput = () => { cnt.textContent = ta.value.length + '/200'; };
    const err = $('div', 'pf-tip err');
    const rows = [['name', '名字违规', '不文明 / 冒充 / 广告'], ['cheat', '开挂', '成绩、金币明显不正常'], ['other', '其他', '在下面写清楚']].map(([k, l, d]) => {
      const r = mk('div', 'pf-opt', $('i'), $('span', null, l), $('small', null, d));
      r.onclick = () => { if (sel.has(k)) sel.delete(k); else sel.add(k); r.classList.toggle('on', sel.has(k)); err.textContent = ''; };
      return r;
    });
    const cancel = $('button', 'pf-btn g', '取消'), send = $('button', 'pf-btn r', '提交举报');
    cancel.onclick = closeDlg;
    send.onclick = async () => {
      const text = ta.value.trim();
      if (!sel.size && !text) { err.textContent = '请选一个举报原因，或者写几句说明'; return; }
      send.disabled = true; err.textContent = '';
      try {
        const d = await api('report', { name, kinds: [...sel], text });
        closeDlg(); say(d.merged ? '已更新你对 ' + name + ' 的举报，管理员会尽快处理' : '举报已提交，管理员会尽快处理，谢谢');
      } catch (e) { err.textContent = e.message === 'not found' ? '服务器还没开放举报，请稍后再试' : e.message; send.disabled = false; }
    };
    dlg($('h4', null, '举报 ' + name), $('p', null, '可以多选，也可以只写说明；恶意举报会被忽略'), ...rows, ta, cnt, err, mk('div', 'pf-dlg-b', cancel, send));
  }
  // ---------- v29：改名字 / 改密码（服务器 logic v193 的 rename / chpass） ----------
  function pfInput(type, ph, max, ac) { const i = $('input', 'pf-link'); i.type = type; i.placeholder = ph; i.maxLength = max; i.autocomplete = ac; i.style.marginBottom = '8px'; return i; }
  function openRename(cur) {
    const inp = pfInput('text', '新名字：2-12 位中文/字母/数字/下划线', 12, 'off');
    const err = $('div', 'pf-tip err');
    const cancel = $('button', 'pf-btn g', '取消'), ok = $('button', 'pf-btn', '确认改名');
    cancel.onclick = closeDlg;
    const go = async () => {
      const nn = inp.value.trim();
      if (!/^[一-龥A-Za-z0-9_]{2,12}$/.test(nn)) { err.textContent = '名字需 2-12 位中文、字母、数字或下划线'; return; }
      if (nn === cur) { err.textContent = '新名字和现在的一样'; return; }
      ok.disabled = cancel.disabled = true; err.textContent = '';
      try { const g = window.__naiwaGameApi; if (g && g.flushAccountSave) await g.flushAccountSave(); } catch {}
      try {
        const d = await api('rename', { newName: nn });
        setSession(d);
        // 地址里如果带着旧名字的 ?u=，换掉，重新载入后不去打开旧名字的主页
        try { const q = new URLSearchParams(location.search); if (q.has('u')) { q.delete('u'); const s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } } catch {}
        closeDlg(); closeProfile();
        reloadWith('改名成功，现在叫「' + d.username + '」');
      } catch (e) { err.textContent = e.message === 'not found' ? '服务器还没开放改名，请稍后再试' : e.message; ok.disabled = cancel.disabled = false; }
    };
    ok.onclick = go;
    inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    dlg($('h4', null, '改名字'), $('p', null, '现在叫「' + cur + '」。每 30 天只能改一次；改完用新名字登录，好友、排行榜、战绩都会跟着变'), inp, err, mk('div', 'pf-dlg-b', cancel, ok));
    setTimeout(() => { try { inp.focus(); } catch {} }, 50);
  }
  function openChpass() {
    const o = pfInput('password', '原密码', 32, 'current-password');
    const n1 = pfInput('password', '新密码：6-32 位', 32, 'new-password');
    const n2 = pfInput('password', '再输一次新密码', 32, 'new-password');
    const err = $('div', 'pf-tip err');
    const cancel = $('button', 'pf-btn g', '取消'), ok = $('button', 'pf-btn', '确认修改');
    cancel.onclick = closeDlg;
    const go = async () => {
      if (!o.value) { err.textContent = '请输入原密码'; return; }
      if (n1.value.length < 6 || n1.value.length > 32) { err.textContent = '新密码需 6-32 位'; return; }
      if (n1.value !== n2.value) { err.textContent = '两次输入的新密码不一样'; return; }
      if (n1.value === o.value) { err.textContent = '新密码和原密码一样'; return; }
      ok.disabled = cancel.disabled = true; err.textContent = '';
      try {
        const d = await api('chpass', { oldPassword: o.value, newPassword: n1.value });
        closeDlg();
        say(d.signedOut > 0 ? '密码改好了，其他设备上的登录已退出，要用新密码重新登录' : '密码改好了，下次用新密码登录');
      } catch (e) { err.textContent = e.message === 'not found' ? '服务器还没开放改密码，请稍后再试' : e.message; ok.disabled = cancel.disabled = false; }
    };
    ok.onclick = go;
    [o, n1, n2].forEach((el) => { el.onkeydown = (e) => { if (e.key === 'Enter') go(); }; });
    dlg($('h4', null, '改密码'), $('p', null, '先输原密码再设新密码；改完这台设备保持登录，其他设备要重新登录'), o, n1, n2, err, mk('div', 'pf-dlg-b', cancel, ok));
    setTimeout(() => { try { o.focus(); } catch {} }, 50);
  }
  // 主页链接：当前页面地址 + ?u=名字（主站就是 https://naiwa.me/?u=名字）
  const profileUrl = (name) => location.origin + location.pathname + '?u=' + encodeURIComponent(name);
  function shareProfile(name) {
    const url = profileUrl(name), title = name + ' 的奶蛙神跑主页';
    const link = $('input', 'pf-link'); link.readOnly = true; link.value = url;
    link.onclick = () => { try { link.select(); } catch {} };
    const note = $('div', 'pf-tip');
    const copy = $('button', 'pf-btn', '复制链接');
    copy.onclick = async () => {
      let ok = false;
      try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(url); ok = true; } } catch {}
      if (!ok) { try { link.focus(); link.select(); link.setSelectionRange(0, url.length); ok = document.execCommand('copy'); } catch {} }
      note.className = 'pf-tip' + (ok ? '' : ' err');
      note.textContent = ok ? '已复制，发给好友，对方打开就能看到这个主页' : '复制不了，请长按上面的链接手动复制';
    };
    const btns = mk('div', 'pf-dlg-b', copy);
    if (navigator.share) {
      const sys = $('button', 'pf-btn g', '更多分享');
      sys.onclick = async () => { try { await navigator.share({ title, text: title, url }); closeDlg(); } catch (e) { if (!(e && e.name === 'AbortError')) { note.className = 'pf-tip err'; note.textContent = '这个浏览器分享不了，请复制链接'; } } };
      btns.append(sys);
    }
    const x = $('button', 'pf-btn g', '关闭'); x.onclick = closeDlg; btns.append(x);
    dlg($('h4', null, '分享主页'), $('p', null, '复制链接发给好友，打开就是 ' + name + ' 的主页，也能直接加好友'), link, note, btns);
  }
  async function loadProfile(name) {
    pfData = null; pfMsg = ''; pfRel = ''; renderProfile();
    try {
      const d = await api('profile?name=' + encodeURIComponent(name));
      if (name === pfName) { pfData = d.profile; pfRel = d.rel || (user ? 'none' : ''); if (d.profile && d.profile.name) pfName = d.profile.name; }
    }
    catch (e) { if (name === pfName) pfMsg = '打开失败：' + e.message; }
    if (name === pfName || (pfData && pfData.name === pfName)) renderProfile();
  }
  // opts（v22）：top = 从好友界面打开，盖在好友界面上面；onChat(name) = 「发消息」；link = 从分享链接打开（关掉时把 ?u= 从地址栏去掉）
  function openProfile(name, opts) {
    if (!name) return;
    closeDlg();
    pfName = String(name); pfFilter = 'all'; pfTab = 'home'; pfOpenedAt = performance.now();
    pfOpts = opts || null; pfTip = ''; pfTipErr = false; pfBusy = false;
    pf.style.zIndex = pfOpts && pfOpts.top ? '100003' : '';
    const nb = document.querySelector('div[style*="99999"]');
    pfHead.style.paddingTop = nb ? 'calc(' + (Math.ceil(nb.getBoundingClientRect().height) + 8) + 'px)' : '';
    pf.classList.add('on'); pfBody.scrollTop = 0;
    loadProfile(pfName);
  }
  function closeProfile() {
    closeDlg();
    pf.classList.remove('on'); pfName = ''; pf.style.zIndex = '';
    const o = pfOpts; pfOpts = null;
    if (o && o.link) { try { const q = new URLSearchParams(location.search); if (q.has('u')) { q.delete('u'); const s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); } } catch {} }
    if (o && o.onClose) { try { o.onClose(); } catch {} }
  }
  pfBack.onclick = () => { if (!pfGuard()) closeProfile(); };
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && pf.classList.contains('on')) { e.stopPropagation(); if (pfDlg) closeDlg(); else closeProfile(); } }, true);
  // v22：分享链接 ?u=名字：等加载界面（#boot）没了再打开这个人的主页（同首页领奖弹窗的等法）
  (() => {
    let n = '';
    try { n = (new URLSearchParams(location.search).get('u') || '').trim().slice(0, 32); } catch {}
    if (!n) return;
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (document.getElementById('boot') && tries < 150) return;
      clearInterval(t);
      setTimeout(() => openProfile(n, { link: true }), 300);
    }, 300);
  })();
  // 上传头像：居中裁成正方形，缩到 256×256，JPEG；太大就降质量
  pfFile.onchange = async () => {
    const f = pfFile.files && pfFile.files[0]; pfFile.value = '';
    if (!f || !user) return;
    pfMsg = '处理中…'; renderProfile();
    try {
      const url = URL.createObjectURL(f);
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('图片读不出来')); im.src = url; });
      const side = Math.min(img.naturalWidth, img.naturalHeight); if (!side) throw new Error('图片读不出来');
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
      const g = cv.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
      g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      let q = 0.86, data = cv.toDataURL('image/jpeg', q);
      while (data.length > 150 * 1024 && q > 0.45) { q -= 0.12; data = cv.toDataURL('image/jpeg', q); }
      pfMsg = '上传中…'; renderProfile();
      const d = await api('avatar', { img: data });
      user.avatar = d.avatar || ''; if (pfData) pfData.avatar = user.avatar; pfMsg = ''; bump();
    } catch (e) { pfMsg = e.message || '上传失败'; }
    renderProfile();
  };

  // ---------- 奖励发放公布（v18，服务器 logic v126）：按日期列文字 + 支付截图 ----------
  const rwCss = document.createElement('style');
  rwCss.textContent = [
    '.rw-root{position:fixed;inset:0;z-index:60;display:none;flex-direction:column;background:linear-gradient(180deg,#bfe3ff 0%,#e9f6ff 55%,#fff6dc 100%);font-family:system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#2b3a57;-webkit-tap-highlight-color:transparent}',
    '.rw-root.on{display:flex}',
    '.rw-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:6px 14px calc(18px + env(safe-area-inset-bottom))}',
    '.rw-wrap{max-width:560px;margin:0 auto}',
    '.rw-day{background:#fff;border:3px solid #2b3a57;border-radius:20px;box-shadow:0 4px 0 #2b3a57;padding:12px 12px 14px;margin-bottom:16px}',
    '.rw-day h3{margin:0 0 8px;font-size:20px;font-weight:900;color:#ffe46b;-webkit-text-stroke:3px #2b3a57;paint-order:stroke fill;text-shadow:0 2px 0 #2b3a57;letter-spacing:1px}',
    '.rw-text{white-space:pre-wrap;word-break:break-word;margin:0 0 10px;padding:8px 10px;background:#fff3cc;border:2px solid #e3a21a;border-radius:14px;font-size:14px;font-weight:800;line-height:1.6;color:#a85d00}',
    '.rw-imgs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}',
    '.rw-imgs img{width:100%;aspect-ratio:3/4;object-fit:cover;object-position:top;border-radius:12px;border:2px solid #c3d3e2;background:#f2f7fc;display:block;cursor:zoom-in}',
    '.rw-empty{text-align:center;padding:44px 0;font-weight:800;color:#4b6a8a}',
    '.rw-view{position:fixed;inset:0;z-index:100001;background:rgba(10,18,30,.92);display:none;align-items:center;justify-content:center}',
    '.rw-view.on{display:flex}',
    '.rw-view img{max-width:100%;max-height:100%;object-fit:contain}',
    '.rw-n{position:absolute;left:0;right:0;bottom:calc(16px + env(safe-area-inset-bottom));text-align:center;color:#fff;font-weight:800;font-size:14px;text-shadow:0 1px 2px #000}',
    '.rw-arr{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;border-radius:50%;border:3px solid #2b3a57;background:#fff;color:#2b3a57;font-size:26px;font-weight:900;line-height:1;padding:0}',
    '.rk-stop{margin:8px auto 0;max-width:340px;padding:6px 14px;border-radius:12px;border:2px solid #d9480f;background:#fff4e6;color:#c2410c;text-align:center;font-size:14px;font-weight:900;line-height:1.4}.rk-rwbtn{display:block;margin:8px auto 0;padding:5px 16px;border-radius:999px;border:3px solid #2b3a57;background:linear-gradient(180deg,#ffe46b,#ffae1f);color:#5a2c00;font-weight:900;font-size:14px;box-shadow:0 3px 0 #2b3a57;font-family:inherit;cursor:pointer}',
  ].join('');
  document.head.append(rwCss);
  const rw = $('div', 'rw-root'), rwBack = $('button', 'rk-back', '‹');
  const rwHead = mk('div', 'rk-head', rwBack, $('div', 'rk-title', '往期领奖记录'), $('div', 'rk-spacer'));
  const rwBody = $('div', 'rw-body');
  rw.append(rwHead, rwBody);
  document.body.append(rw);
  const rwView = $('div', 'rw-view'), rwImg = $('img'), rwN = $('div', 'rw-n'), rwPrev = $('button', 'rw-arr', '‹'), rwNext = $('button', 'rw-arr', '›');
  rwImg.alt = ''; rwPrev.style.left = '10px'; rwNext.style.right = '10px';
  rwView.append(rwImg, rwPrev, rwNext, rwN);
  document.body.append(rwView);
  let rwOpenedAt = 0, rwList = [], rwIdx = 0;
  const rwGuard = () => performance.now() - rwOpenedAt < 450;
  function rwShow(list, i) {
    rwList = list; rwIdx = i; rwImg.src = list[i];
    rwN.textContent = (i + 1) + ' / ' + list.length + '  ·  点空白处关闭';
    rwPrev.style.display = rwNext.style.display = list.length > 1 ? '' : 'none';
    rwView.classList.add('on');
  }
  rwPrev.onclick = (e) => { e.stopPropagation(); rwShow(rwList, (rwIdx - 1 + rwList.length) % rwList.length); };
  rwNext.onclick = (e) => { e.stopPropagation(); rwShow(rwList, (rwIdx + 1) % rwList.length); };
  rwView.onclick = () => rwView.classList.remove('on');
  function rwRender(days, err) {
    const wrap = $('div', 'rw-wrap');
    rwBody.replaceChildren(wrap);
    wrap.append($('div', 'rk-stop', '⚠️ 每日榜奖金暂时停止发放，以下是以前的发放记录'));   // v27
    if (err) { wrap.append($('div', 'rw-empty', err)); return; }
    if (!days) { wrap.append($('div', 'rw-empty', '加载中…')); return; }
    if (!days.length) { wrap.append($('div', 'rw-empty', '还没有公布记录')); return; }
    days.forEach((d) => {
      const box = $('div', 'rw-day');
      box.append($('h3', null, (fmtDay(d.day) || d.day) + ' 奖励发放'));
      if (d.text) box.append($('p', 'rw-text', d.text));
      if (d.imgs && d.imgs.length) {
        const g = $('div', 'rw-imgs');
        d.imgs.forEach((u, i) => { const im = $('img'); im.alt = ''; im.loading = 'lazy'; im.src = u; im.onclick = () => { if (!rwGuard()) rwShow(d.imgs, i); }; g.append(im); });
        box.append(g);
      }
      wrap.append(box);
    });
  }
  async function openRewards() {
    rwOpenedAt = performance.now();
    const nb = document.querySelector('div[style*="99999"]');
    rwHead.style.paddingTop = nb ? 'calc(' + (Math.ceil(nb.getBoundingClientRect().height) + 8) + 'px)' : '';
    rw.classList.add('on'); rwBody.scrollTop = 0; rwRender(null);
    try { const d = await api('rewards'); if (rw.classList.contains('on')) rwRender(d.days || []); }
    catch (e) { if (rw.classList.contains('on')) rwRender(null, /not found/.test(e.message) ? '奖励公布暂未开放' : '加载失败：' + e.message); }
  }
  function closeRewards() { rw.classList.remove('on'); rwView.classList.remove('on'); }
  rwBack.onclick = () => { if (!rwGuard()) closeRewards(); };
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || !rw.classList.contains('on')) return;
    e.stopPropagation();
    if (rwView.classList.contains('on')) rwView.classList.remove('on'); else closeRewards();
  }, true);

  window.__naiwaAccount = {
    openRewards,
    user: () => user,
    avatarUrl: () => (user && user.avatar) || '',
    frame: () => (user && user.frame) || '',
    mail: () => (user && user.mail) || 0,
    setFrame: (f) => { if (user && (user.frame || '') !== (f || '')) { user.frame = f || ''; bump(); } },
    setMail: (n) => { if (user && (user.mail || 0) !== n) { user.mail = n; bump(); } },
    openProfile,
    // 今日排名：登录且服务器给了才是数字（0 = 今日没上榜），否则 null
    rank: () => (user && typeof user.rank === 'number' ? user.rank : null),
    wsToken: () => token || '',
    open,
    openRegister: () => showAuth('register'),
    api,
    submitScore,
    refreshBoard,
    board: () => board,
    dailyBoard: () => daily,
    boardLoading: () => boardLoading,
    boardError: () => boardError,
    version: () => version,
  };
})();
