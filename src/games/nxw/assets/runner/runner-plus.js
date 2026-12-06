/* 奶蛙小窝 · 跑酷道具与宠物助跑 NaiwaRunnerPlus 1.4（0.10.141 起；0.10.142 加了奶鱼、奶瓶、奶茶、奶屎的助跑本事；runnerwip 加了跑酷小玩法）
 *
 * 0.10.162（用户反馈）：
 *   - 第 6 种道具从“奶油喷射背包”改成“屁屁火箭”：背包贴图会穿进身体，去掉了；奶蛙前倾、屁股朝后上，身后一路喷屁云飞起来，
 *     飞得比车顶高（FLY_H），起飞一大团、快结束时噗噗断续、落地一圈灰。时长、吸饼干、保护时间都和原来一样。
 *     飞行时下面的障碍不再被“撞掉”（FLY_CLEAN：以前飞过去也算撞上，障碍会消失并响一声）；落地那一下的保护和原来一样。
 *   - 变大奶蛙撞到障碍：障碍被撞飞（smash）。用的是障碍自己的模型，不新建几何体和材质；星星、屁云都从开跑时建好的池子里取。
 *     能站上去的车厢 / 坡道被撞飞后沉到地下（y = SUNK），不再留下看不见的车顶。
 *   - 开跑过渡页（startCover）：点“出发跑酷”先盖一层白色小页（奶蛋在铺轨道），后面建场景、换画风、编译着色器，画过几帧再揭开。
 *     0.10.105 的入口误触保护照旧（把原来那一下点击的位置原样转交），揭开后自己再保护 650 毫秒。
 *
 * runnerwip 跑酷小玩法（都在原来的点心快线里，玩法规则和碰撞大小不改）：
 *   - 路段事件：第一次约 30～42 秒，之后每 40～60 秒一次，不连着重复：
 *       饼干雨（前面三条道上落一片饼干，避开障碍）、顺风（6 秒内快一点、饼干自己飞来，这段时间撞上东西不会摔）、
 *       彩虹桥（一条空道上出现斜坡 + 两节彩虹桥面，桥上一路饼干；侧面擦到也不会摔）。
 *   - 偷饼干的小鸟：第一只约 16～26 秒，之后每 28～44 秒一只，飞到你这条道上冲过来：
 *       碰到就叼走本局 5 块饼干；跳起来撞它（或开着护罩/冲刺/变大/背包/顺风）反而 +8 块；换道或滑铲能躲开。小鸟不是障碍，不会让奶蛙摔倒。
 *   - 每日挑战：北京时间每天一个“一局”目标（选图页可以看进度），正常跑完一局结算时达成才发一次奖励：40 饼干 + 3 星砂。
 *   - 地图专属障碍：小栏杆 / 横杆 / 箱子按所在地图换外观（小镇：路障、限高杆、邮筒；码头：救生圈、渔网、木箱；森林：树桩、树枝、大蘑菇），碰撞大小不变。
 *   - 连续换景：每跑 800～1200 米换下一张地图（小镇 → 码头 → 森林 → …）。新地图先在远处出现（地上有欢迎拱门），
 *     路段和两边的房子按所在位置挑地图，天空在穿过拱门前后慢慢过渡（runner-skin.js），不会在奶蛙身边突然换景。
 *     运行包新加 3 处（build.cjs patchRunner 11、12）：开跑时三张地图的路段都建好；两边的房子按位置问 mapAt()。
 *   - 天色（runner-skin.js）：跑得越久，早上 → 傍晚 → 夜里 → 清晨循环，夜里有星星和萤火虫。
 *
 * 0.10.141 起：
 *
 * 跑酷本身（点心快线）不变。运行包里只改了几处（build.cjs 的 patchRunner，每处都核对出现次数）：
 *   - 跑酷引擎建好后调用 NaiwaRunnerPlus.attach(引擎)，这里包一层 update / onEvent / restart；
 *   - 道具 5 种 → 7 种（5 变大奶蛙、6 屁屁火箭——0.10.162 以前叫奶油喷射背包），时长乘以 scale()（道具升级、奶豆）；
 *   - 道具每 16 秒一个、按权重随机；道具盒、路上物件建好时交给 pickup() / item()；
 *   - 顶栏金币只写数字、连击小于 2 时不显示（样式在 runner-plus.css）。
 * 0.10.141 按用户反馈：
 *   - 夸奖字恢复原来画在地平线上的样式（用户更喜欢）；道具、宠物的提示也走同一套（发一条 success 事件）。
 *   - 弹簧奶糖鞋：前面空着的那条道上出现一段“奶油蛋糕长廊”（可以站在顶上跑，上面一排饼干），只有超级跳够得着。
 *   - 选图页只加两个按钮（带宠物 / 道具升级），点开是简单的小面板。
 *   - 结算页：再来一局 → 看广告饼干翻倍（原来顶上的弹窗挪到这里）→ 返回小窝；心愿缩成一行。
 * 本机记录 naiwa-runner-plus-v1：道具等级、带哪只宠物、今天的挑战（daily）。升级花饼干、挑战奖励都走游戏原存档。
 */
(function () {
  'use strict';
  if (window.NaiwaRunnerPlus) return;
  var SRC = (document.currentScript && document.currentScript.src) || '';
  var KEY = 'naiwa-runner-plus-v1';
  var NAMES = ['饼干磁铁', '泡泡护罩', '放屁冲刺', '金色饼干雨', '弹簧奶糖鞋', '变大奶蛙', '屁屁火箭'];
  var TIPS = ['自动吸附近的饼干', '挡下一次碰撞', '加速冲刺，撞开一切', '饼干都变成双倍', '跳得超高，前面有蛋糕长廊', '变大，把障碍撞飞', '放个大屁飞上天，自动吸饼干'];
  var SHORT = ['吸饼干！', '护罩！', '冲呀！', '双倍！', '超级跳！', '变大！', '起飞！'];   // 夸奖字的大标题要短，全名写在下面一行
  var BASE = [8, 10, 4, 8, 6, 5, 7];
  var WEIGHT = [1.2, 1, 1, 1, 1, 0.8, 0.8];
  var COST = [80, 160, 260, 400, 600];
  var ROOF = 3.65, DECK = 24;   // 和运行包里的车顶高度、车厢长度一致
  // ---- 0.10.162：屁屁火箭、变大撞飞（都只是画面；时长、保护时间等玩法数值没动）
  var FLY_H = 4.6;               // 飞多高（车顶 3.65；身体前倾后最低处在车顶上面）
  var FLY_PITCH = 0.95;          // 飞的时候身体前倾多少（弧度）
  var FLY_CAM = 0.42;            // 镜头跟着抬高的比例
  var FLY_CLEAN = true;          // 飞的时候不碰下面的障碍（false = 和以前一样，飞过去也算撞上）
  var BUTT = [0, 1.45, -0.85];   // 模型空间里屁股的位置（和 talk.js 放屁用的是同一个点）
  var SUNK = -80;                // 被撞飞的车厢、柱子沉到地下的高度（不再画，也不再当车顶）
  var FLING_MAX = 6;             // 同时在飞的障碍最多几个
  var LONG = { train: 1, rooftrain: 1, oncoming: 1, ramp: 1 };   // 长的大件：侧翻着飞；其余小件：翻着跟头飞
  var PET = {
    dog: { name: '奶狗', ability: '隔一会儿帮你叼饼干' },
    cat: { name: '奶猫', ability: '障碍快到时喵一声提醒' },
    chick: { name: '奶鸡', ability: '开局送一个泡泡护罩' },
    mouse: { name: '奶鼠', ability: '隔一会儿叼来一个道具' },
    egg: { name: '奶蛋', ability: '摔倒时护住奶蛙一次' },
    fish: { name: '奶鱼', ability: '跳起来时吐出一串饼干' },
    bottle: { name: '奶瓶', ability: '隔一会儿喂口奶，奶蛙变大' },
    tea: { name: '奶茶', ability: '开局提神，先冲刺几秒' },
    poop: { name: '奶屎', ability: '隔一会儿把前面的小障碍熏跑' }
  };
  // ---- runnerwip 小玩法的数值（都在这里改）
  var LANE = 3.1;                                    // 和运行包里的道宽一致
  // 0.10.208 跑酷大升级：6 张地图。后 3 张（糖果乐园 / 焦糖沙丘 / 奶昔雪原）借用前 3 张的路段和两边房子的骨架（BASE），
  //   颜色、远景、天空、飘落物、路边摆设、障碍外观、地形机关都是自己的。换景顺序让相邻两张的骨架不同，第二张一定是新地图。
  var MAPS = ['town', 'desert', 'forest', 'candy', 'harbor', 'snow'];
  var BASES = ['town', 'harbor', 'forest'];          // 运行包真正建路段的三张
  var BASE = { candy: 'town', desert: 'harbor', snow: 'forest' };
  var MAP_NAME = { town: '点心小镇', harbor: '海风码头', forest: '萤光森林', candy: '糖果乐园', desert: '焦糖沙丘', snow: '奶昔雪原' };
  var LEG = [700, 1000];                             // 每张地图跑多远换下一张（米；0.10.208 从 800～1200 缩短，新地图早点出现）
  var EV_FIRST = [30, 42], EV_GAP = [40, 60];        // 路段事件：第一次、之后间隔（秒，按开跑时间）
  var BIRD_FIRST = [16, 26], BIRD_GAP = [28, 44];    // 小鸟
  var BIRD_STEAL = 5, BIRD_BONUS = 8;                // 被偷几块 / 撞飞得几块
  var DAILY_REWARD = { cookies: 40, stars: 3 };      // 每日挑战奖励（每天一次）
  var DAILY = [
    { id: 'coins', n: 150, unit: '块', text: '一局收集 150 块饼干' },
    { id: 'dist', n: 1500, unit: '米', text: '一局跑 1500 米' },
    { id: 'props', n: 3, unit: '次', text: '一局用 3 次道具' },
    { id: 'bird', n: 2, unit: '只', text: '一局撞飞 2 只小鸟' },
    { id: 'combo', n: 12, unit: '次', text: '一局连续闪避 12 次' }
  ];
  var H = null, inst = null, A = null, T = null, emitRaw = null;

  function url(rel) { try { return new URL(rel, SRC || new URL('assets/runner/runner-plus.js', location.href).href).href; } catch (e) { return './assets/runner/' + rel; } }
  function icon(i) { return url('props/prop-' + i + '.webp'); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (o && o.v === 1) {
        o.lv = (o.lv || []).slice(0, 7); while (o.lv.length < 7) o.lv.push(0); o.lv = o.lv.map(function (x) { x = Math.floor(+x || 0); return x < 0 ? 0 : x > 5 ? 5 : x; }); o.pet = typeof o.pet === 'string' ? o.pet : '';
        // runnerwip：今天的挑战（坏数据就当没有，不影响其他字段）
        var dl = o.daily;
        o.daily = dl && typeof dl.day === 'string' && typeof dl.goal === 'string' ? { day: dl.day, goal: dl.goal, best: Math.max(0, Math.floor(+dl.best || 0)), claimed: dl.claimed === true } : null;
        return o;
      }
    } catch (e) {}
    return { v: 1, lv: [0, 0, 0, 0, 0, 0, 0], pet: '', daily: null };
  }
  var rec = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(rec)); return true; } catch (e) { return false; } }
  function petId() { var P = window.NaiwaPets; if (!rec.pet || !P) return ''; return P.state().pets[rec.pet] ? rec.pet : ''; }
  function petLevel() { var P = window.NaiwaPets, id = petId(); return id ? P.level(P.state().pets[id].exp) : 0; }
  function rr(a) { return a[0] + Math.random() * (a[1] - a[0]); }
  function sm(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  function reduced() { try { return !!(H && H.reduced()); } catch (e) { return false; } }

  // ======================================================================== 连续换景：这一局每段路是哪张地图
  // 运行包在 b1（换地图）时调用 route()；开跑（runStart）时排好“跑到多少米换哪张”，之后按需往后延长。
  // routeHooked：运行包带了 patchRunner 11、12（会调用 route()）。没带时不换景（sched 一直是 null），当前地图从看得见的路段认出来。
  var routeNow = 'town', sched = null, routeHooked = false, seenFor = -1;
  function route(id) { routeHooked = true; routeNow = id || 'town'; sched = null; V.routes = null; }
  function seeRoute(scene) {
    if (routeHooked || !scene || !run || seenFor === run.seq) return;
    for (var i = 0; i < scene.children.length; i++) {
      var c = scene.children[i], m = /^route-(\w+)-/.exec(c.name || '');
      if (m && c.visible) { routeNow = m[1]; seenFor = run.seq; run.mapNow = routeNow; return; }
    }
  }
  function baseOf(m) { return BASE[m] || m; }
  function mapsFor(cur) { cur = baseOf(cur); var l = BASES.filter(function (m) { return m !== cur; }); l.unshift(cur); return l; }
  function nextMap(m) { var i = MAPS.indexOf(m); return MAPS[(i + 1) % MAPS.length]; }
  function grow(to) {
    var s = sched;
    while (s.bounds.length < 64 && (!s.bounds.length || s.bounds[s.bounds.length - 1] <= to)) {
      var last = s.bounds.length ? s.bounds[s.bounds.length - 1] : 0;
      s.bounds.push(Math.round((last + rr(LEG)) / 24) * 24);   // 对齐 24 米一段的路面，换图正好在路段接缝上
      s.maps.push(nextMap(s.maps[s.maps.length - 1]));
    }
  }
  // themeAt：这里是哪张地图（6 张之一）；mapAt：运行包用的路段骨架（3 张之一）
  function mapAt(z) { return baseOf(themeAt(z)); }
  function themeAt(z) {
    if (!sched) return routeNow;
    if (!(z > 0)) return sched.maps[0];
    grow(z);
    for (var i = 0; i < sched.bounds.length; i++) if (z < sched.bounds[i]) return sched.maps[i];
    return sched.maps[sched.bounds.length];
  }
  // 给 runner-skin：玩家所在处的地图；在换图点前 150 米到后 50 米之间给出两张图和过渡比例 k
  function sceneInfo() {
    if (!inst) return null;
    var d = inst.distance || 0, r = { d: d, t: inst.time || 0, speed: inst.speed || 0, paused: !!(inst.paused || inst.dead), from: themeAt(d), to: '', k: 0 };
    r.to = r.from;
    if (sched) {
      grow(d + 200);
      for (var i = 0; i < sched.bounds.length; i++) {
        var b = sched.bounds[i];
        if (d < b - 150) break;
        if (d <= b + 50) { r.from = sched.maps[i]; r.to = sched.maps[i + 1]; r.k = sm((d - (b - 150)) / 200); break; }
      }
    }
    return r;
  }
  // 测试用：下一次换图挪到前面 m 米（已经铺好的房子不会跟着变，只用来看效果）
  function mapIn(m) {
    if (!sched || !inst) return null;
    var d = inst.distance || 0, b = sched.bounds, i = 0;
    while (i < b.length && b[i] <= d) i++;
    b.length = i; sched.maps.length = i + 1;
    b.push(Math.round((d + Math.max(24, m)) / 24) * 24); sched.maps.push(nextMap(sched.maps[i]));
    return { at: b[i], map: sched.maps[i + 1] };
  }
  // 路段的位置和运行包的 yT() 一样：11 段、每段 24 米循环
  function segZ(n, e) { var i = n * 24 - 24, s = Math.max(0, Math.floor((e - i - 48) / 264) + 1); return i + s * 264 - e; }

  // ======================================================================== 每日挑战
  function dayNow() { try { return H ? H.day() : new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); } catch (e) { return ''; } }
  function dayGoal(day) { var h = 7; for (var i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) >>> 0; return DAILY[h % DAILY.length]; }
  function today() {
    var day = dayNow(), dl = rec.daily;
    if (!dl || dl.day !== day) { dl = rec.daily = { day: day, goal: dayGoal(day).id, best: 0, claimed: false }; save(); }
    var def = DAILY.filter(function (g) { return g.id === dl.goal; })[0];
    if (!def) { def = dayGoal(day); dl.goal = def.id; save(); }
    return { dl: dl, def: def };
  }
  function liveValue(id) {
    if (!inst || !run) return 0;
    return id === 'coins' ? inst.coins | 0 : id === 'dist' ? Math.floor(inst.distance || 0) : id === 'props' ? run.props : id === 'bird' ? run.birdHits : id === 'combo' ? inst.maxCombo | 0 : 0;
  }
  var lastDaily = null;
  // 只在运行包正常结算一局（NaiwaHost 'complete'，kind=runner）后判定；中途回小窝不结算，也不发挑战奖励
  function onComplete(ev) {
    if (!ev || ev.kind !== 'runner' || !run || run.settled) return;
    run.settled = true;
    var p = ev.payload || {}, t = today(), dl = t.dl, def = t.def;
    var v = def.id === 'coins' ? Math.floor(+p.coins || 0) : def.id === 'dist' ? Math.floor(+p.distance || 0) : def.id === 'combo' ? Math.floor(+p.combo || 0) : liveValue(def.id);
    var res = { seq: run.seq, def: def, value: v, done: v >= def.n, paid: false, before: dl.claimed };
    if (v > dl.best) dl.best = v;
    if (res.done && !dl.claimed) {
      dl.claimed = true;
      var d = H && H.data(), got = null;
      if (d && save()) {
        got = H.grant(DAILY_REWARD.cookies, DAILY_REWARD.stars);
        if (H.commit()) { res.paid = true; res.got = got; try { H.vibrate(20); } catch (x) {} sound('daily'); }
        else { d.cookies -= got.cookies; d.starSand -= got.stars; H.commit(); dl.claimed = false; }
      } else dl.claimed = false;
    }
    save();
    lastDaily = res;
  }

  // ======================================================================== 不是夸奖的提示（小鸟来了 / 饼干被偷）：样子仿照游戏的夸奖字，但不带“漂亮的操作”和奖励音
  var sayEl = null, sayTimer = 0;
  function say(title, detail, tone) {
    var ui = document.querySelector('.runner-ui'); if (!ui) return;
    if (!sayEl || sayEl.parentNode !== ui) { sayEl = document.createElement('div'); sayEl.setAttribute('role', 'status'); sayEl.setAttribute('aria-live', 'polite'); ui.appendChild(sayEl); }
    sayEl.innerHTML = '<b>' + esc(title) + '</b>' + (detail ? '<small>' + esc(detail) + '</small>' : '');
    sayEl.className = 'rp-say rp-say-' + (tone || 'warn');
    void sayEl.offsetWidth;
    sayEl.classList.add('on');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(function () { if (sayEl) sayEl.classList.remove('on'); }, 1700);
  }

  // ======================================================================== 提示：走游戏原来的夸奖字（画在地平线上）
  var seq = 0;
  function announce(title, detail, tier) {
    if (!emitRaw || !inst) return;
    try { emitRaw('success', { id: 'naiwa:' + (++seq), tier: tier || 'nice', title: title, detail: detail || '', score: 0, combo: inst.combo || 0 }); } catch (e) {}
  }

  // ======================================================================== 引擎
  var run = null, runSeq = 0, bridgeSeq = 0;
  function runStart() {
    if (run && run.ter) run.ter.forEach(terDrop);   // 0.10.208 上一局的地形机关模型
    var id = petId(), lv = petLevel();
    run = { pet: id, lv: lv, revives: id === 'egg' ? (lv >= 5 ? 2 : 1) : 0, nextDog: 6, nextMouse: 12, warnAt: -9, skyAt: -99,
      nextBottle: 15, nextPoop: 10, fishAt: -99, teaPending: id === 'tea', teaDash: false,
      // runnerwip
      seq: ++runSeq, lastT: 0, level: 0, ev: null, evLast: '', evNext: rr(EV_FIRST), rain: [],
      bird: null, birdNext: rr(BIRD_FIRST), birdTold: false, props: 0, birdHits: 0, birdSteals: 0, stolen: 0,
      dailyTold: false, settled: false, mapNow: routeNow, dailyAt: 0 };
    sched = routeHooked ? { maps: [routeNow], bounds: [] } : null;
    V.routes = null;
    if (id === 'chick' && inst && inst.effects) {
      try { inst.effects.applyModifier({ target: 'shieldCharges', operation: 'add', value: lv >= 3 ? 2 : 1, sourceItemId: 'naiwa-pet-chick' }); } catch (e) {}
    }
    if (RV.on) rvClose();   // 0.10.208
    V.cleanup = true;
    V.lift = 0; V.flyOn = false; V.landing = false; V.squash = 0; V.shake = 0; V.hit = null; V.blast = 0;   // 0.10.162：新一局从地上开始
  }
  var OBST = { fence: 1, bar: 1, crate: 1, train: 1, moving: 1, pillar: 1, oncoming: 1, rooftrain: 1, ramp: 1 };
  function beforeUpdate() {
    if (RV.on && inst) { inst.paused = true; return; }
    if (!run || !inst || inst.dead || inst.paused) return;
    if (window.NaiwaSand) NaiwaSand.ping();   // 0.10.203 正在跑酷：算活跃时间
    try { terTick(); } catch (x) { try { console.warn('[runner-plus] terrain', x); } catch (y) {} }   // 0.10.208 地形机关
    var p = inst.powers || [];
    if (p[5] > 0 || p[6] > 0) { inst.protectedGrace = Math.max(inst.protectedGrace || 0, 0.4); run.tail = 1; }
    else if (run.tail) { inst.grace = Math.max(inst.grace || 0, 1.0); inst.protectedGrace = Math.max(inst.protectedGrace || 0, 1.0); run.tail = 0; }
    if (!(p[5] > 0)) run.smashTold = false;      // 每次变大，第一下撞飞报一次
    var t = inst.time || 0, lv = run.lv;
    if (run.pet === 'dog' && t >= run.nextDog) { p[0] = Math.max(p[0], 3); run.nextDog = t + Math.max(8, 14 - lv); announce('奶狗叼饼干', '帮你吸 3 秒饼干'); petHop(); }
    if (run.pet === 'mouse' && t >= run.nextMouse) { var k = pick(); inst.addPower(k); run.nextMouse = t + Math.max(14, 24 - lv * 2); petHop(); }
    if (run.pet === 'cat' && t - run.warnAt > 2.2) {
      var lane = inst.targetLane, items = inst.items || [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i]; if (!OBST[it.kind] || it.used || it.naiwaWarned || it.naiwaSky || it.lane !== lane) continue;
        var rel = it.z - (inst.distance || 0);
        if (rel > 9 && rel < 14) { it.naiwaWarned = true; run.warnAt = t; sound('meow'); announce('喵！小心', '前面有障碍'); petHop(); break; }
      }
    }
    // 奶茶：开跑后马上冲刺（用原来的冲刺，冒的是奶茶色的泡泡）
    if (run.pet === 'tea' && run.teaPending && t > 0.4) {
      var dash = 3 + lv * 0.3;
      run.teaPending = false; run.teaDash = true;
      p[2] = Math.max(p[2], dash);
      announce('奶茶提神！', '先冲刺 ' + secs(dash) + ' 秒'); sound('slurp'); petHop();
    }
    if (run.teaDash && !(p[2] > 0)) run.teaDash = false;
    // 奶瓶：隔一会儿喂口奶，奶蛙变大（和“变大奶蛙”道具一样，撞开障碍不受伤）
    if (run.pet === 'bottle' && t >= run.nextBottle) {
      var big = 3 + lv * 0.25;
      p[5] = Math.max(p[5], big);
      run.nextBottle = t + Math.max(16, 26 - lv * 2);
      announce('喝口奶！', '奶蛙变大 ' + secs(big) + ' 秒'); sound('gulp'); petHop();
    }
    // 奶屎：隔一会儿把前面同一条道上的小障碍（栅栏、横杆、箱子）熏跑；前面没有就过一秒再看
    if (run.pet === 'poop' && t >= run.nextPoop) run.nextPoop = t + (stink() ? Math.max(10, 18 - lv * 1.2) : 1);
    // runnerwip 小玩法（按跑酷引擎自己的时间走，暂停时不动）
    var dt = Math.max(0, Math.min(0.25, t - run.lastT));
    run.lastT = t;
    if (!inst.airborne) run.level = inst.y || 0;
    evTick(t, dt);
    rainTick(t);
    birdTick(t, dt);
    mapTick();
    dailyTick(t);
  }

  // ======================================================================== 路段事件：饼干雨 / 顺风 / 彩虹桥
  function evTick(t, dt) {
    var e = run.ev;
    if (e) {
      if (e.kind === 'wind') wind(e, t);
      if (t >= e.until) {
        if (e.kind === 'wind') inst.protectedGrace = Math.max(inst.protectedGrace || 0, 1.0);   // 风停后再护 1 秒，和道具结束一样
        run.ev = null;
      }
      return;
    }
    if (t >= run.evNext) startEvent(t);
  }
  function startEvent(t, only) {
    if (!inst || inst.dead || !run) return false;
    if (run.ev && run.ev.kind === 'wind') inst.protectedGrace = Math.max(inst.protectedGrace || 0, 1.0);
    var kinds = only ? [only] : ['rain', 'wind', 'bridge'].filter(function (k) { return k !== run.evLast; }).sort(function () { return Math.random() - 0.5; });
    for (var i = 0; i < kinds.length; i++) {
      var k = kinds[i], ok = k === 'rain' ? startRain(t) : k === 'wind' ? startWind(t) : k === 'bridge' ? startBridge(t) : false;
      if (ok) { run.evLast = k; run.evNext = t + rr(EV_GAP); return true; }
    }
    run.evNext = t + 3;     // 这会儿路上太挤，3 秒后再试
    return false;
  }
  // 这条道 z 处放饼干安全吗：返回饼干所在的地面高度（0 地上 / ROOF 车顶），不安全返回 null
  function coinLevel(L, z, d) {
    var items = inst.items, roof = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.used || it.lane !== L) continue;
      var dz = Math.abs(it.z - z);
      if (it.kind === 'coin' || it.kind === 'power') { if (dz < 2.2) return null; continue; }
      if (SMALL[it.kind]) { if (dz < 4.5) return null; continue; }
      if (it.kind === 'oncoming' || it.velocity) { if (it.z > d - 10) return null; continue; }   // 会动的车（迎面车等）：这条道整段不放
      if (it.kind === 'train' || it.kind === 'rooftrain') {
        var half = it.kind === 'train' ? 4.4 : DECK / 2;
        if (dz < half - 1.5) roof = true; else if (dz < half + 2.5) return null;    // 车顶上放，车头车尾附近不放
        continue;
      }
      var h2 = it.kind === 'ramp' ? DECK / 2 : it.kind === 'pillar' ? 1.15 : 4.4;
      if (dz < h2 + 3) return null;
    }
    return roof ? ROOF : 0;
  }
  // 0.10.169 饼干雨：真的从天上一块块掉下来，落在路上弹一下、扬一点灰，然后留在路上等奶蛙来捡。
  // 还没轮到它掉的饼干藏在很高的地方（看不见）；掉的时机错开在 2.8 秒里，所以整段路上一直有饼干在往下落。
  // 规则：掉落中的饼干吃不到（运行包按高度判定）；保证每块饼干在离奶蛙 12 米以外就落地，来得及换道去捡。
  var RAIN_HIDE = 200;
  function startRain(t) {
    var d = inst.distance || 0, sp = Math.max(20, inst.speed || 20), z0 = d + 24, z1 = z0 + Math.min(150, sp * 3.6), n = 0, R = Math.random;
    for (var z = z0; z < z1 && n < 48; z += 4.5) {
      for (var L = -1; L <= 1; L++) {
        var lv = coinLevel(L, z, d);
        if (lv == null) continue;
        var r = { y: lv + 1.1, h: 6.5 + R() * 3.5, at: -1, wait: t + R() * 2.8, dur: 0.7 + R() * 0.25, spin: (R() < 0.5 ? -1 : 1) * (6 + R() * 6) };
        var it = inst.spawn('coin', L, z, lv + 1.1 + RAIN_HIDE, { naiwaRain: r });
        run.rain.push(it); n++;
      }
    }
    if (n < 4) { run.rain.forEach(function (it) { it.used = true; }); run.rain = []; return false; }
    run.ev = { kind: 'rain', t0: t, until: t + 4 };
    announce('饼干雨！', '天上掉饼干啦，快去捡', 'perfect');
    sound('rain');
    return true;
  }
  function rainTick(t) {
    var d = inst.distance || 0, sp = Math.max(15, inst.speed || 20), list = run.rain, calm = reduced();
    for (var i = list.length - 1; i >= 0; i--) {
      var it = list[i], r = it.naiwaRain;
      if (!r || it.used || it.kind !== 'coin' || it.fly > 0) {
        if (r && !it.used && it.kind === 'coin') it.y = r.y;      // 被磁铁吸走、或者别的原因中途退出：先放回路面高度
        if (r) it.naiwaRain = undefined; list.splice(i, 1); continue;
      }
      var ahead = it.z - d;
      if (r.at < 0) {
        // 轮到它了（而且在看得见的范围里），或者再不掉就来不及落地了：开始掉
        if ((t >= r.wait && ahead < 80) || ahead < 12 + sp * (r.dur + 0.35)) { r.at = t; it.y = r.y + r.h; }
        else { it.y = r.y + RAIN_HIDE; continue; }
      }
      var k = (t - r.at) / r.dur, m = it.naiwaMeshId === it.id ? it.naiwaMesh : null;
      if (k < 1) {
        it.y = r.y + r.h * (1 - k * k);                           // 越掉越快
        if (m && !calm) m.rotation.z = r.spin * (t - r.at);        // 一边掉一边翻滚
        continue;
      }
      if (!r.landed) { r.landed = true; rainLand(it, m, ahead, calm); }
      var b = (k - 1) * r.dur / 0.3;                               // 落地后弹一下（0.3 秒）
      if (b < 1 && !calm) { it.y = r.y + 0.5 * Math.sin(Math.PI * b) * (1 - b * 0.4); continue; }
      it.y = r.y; if (m) m.rotation.z = 0;
      it.naiwaRain = undefined; list.splice(i, 1);
    }
  }
  // 落地：脚边扬两小团灰（离得太远看不清就省掉）
  function rainLand(it, m, ahead, calm) {
    if (calm || !m || !m.parent || !V.group || !T || ahead > 60) return;
    var w = m.getWorldPosition(V.tmpRain || (V.tmpRain = new T.Vector3())); V.group.worldToLocal(w);
    var R = Math.random;
    for (var q = 0; q < 2; q++) poolSpawn('dust', w.x + (q ? 0.35 : -0.35), w.y - 0.7, w.z, { vx: (q ? 1 : -1) * (1.2 + R()), vy: 0.6 + R() * 0.6, vz: 0, life: 0.38, s0: 0.35, s1: 0.9, op: 0.75 });
  }
  function startWind(t) {
    run.ev = { kind: 'wind', t0: t, until: t + 6 };
    announce('顺风！', '跑得更快，饼干自己飞过来', 'perfect');
    sound('whoosh');
    return true;
  }
  function wind(e, t) {
    var k = Math.min(1, (t - e.t0) / 0.6) * Math.min(1, Math.max(0, (e.until - t) / 0.8));
    inst.dashMultiplier = Math.max(inst.dashMultiplier || 1, 1 + 0.18 * k);   // 引擎每步会往 1 回落，这里每帧托住，实际约快 17%
    inst.protectedGrace = Math.max(inst.protectedGrace || 0, 0.3);           // 顺风时撞上东西不会摔（和冲刺一样撞开）
    magnet(26);
  }
  // 范围更大的吸饼干：前方 26 米、三条道都吸（用运行包自己的“飞向奶蛙”，同时最多 14 块在飞）
  function magnet(range) {
    var items = inst.items, d = inst.distance || 0, n = 0, i;
    for (i = 0; i < items.length; i++) if (items[i].kind === 'coin' && items[i].fly > 0) n++;
    for (i = 0; i < items.length && n < 14; i++) {
      var it = items[i];
      if (it.kind !== 'coin' || it.used || it.fly > 0 || it.naiwaRain) continue;
      var rel = it.z - d;
      if (rel < -1 || rel > range || Math.abs((inst.y || 0) + 1.2 - it.y) > 9) continue;
      it.fly = 1e-3; it.flyStartX = it.lane * LANE; it.flyStartY = it.y; it.flyStartZ = rel; n++;
    }
  }
  // 彩虹桥：在一条前后都空着的道上放“斜坡 + 两节桥面”（运行包自己的坡道和车厢顶，能直接跑上去），桥上一路饼干
  function startBridge(t) {
    var d = inst.distance || 0, sp = Math.max(20, inst.speed || 20), items = inst.items;
    var decks = 2, len = DECK * (decks + 1), exit = sp * 1.2, z0 = 0;
    var lanes = [inst.targetLane, 0, -1, 1].filter(function (x, i, a) { return a.indexOf(x) === i; });
    // 从这条道 z0 起：坡道 + 桥面 + 落地后 1.2 秒都没有车厢 / 坡道 / 柱子；会动的车按它到时候开到哪算
    var free = function (L, s) {
      var end = s + len + exit, T = (end - d) / sp;
      return !items.some(function (it) {
        if (it.lane !== L || it.used || !(SOLID[it.kind] || it.kind === 'oncoming')) return false;
        var half = it.kind === 'rooftrain' || it.kind === 'ramp' ? DECK / 2 : it.kind === 'train' ? 4.4 : it.kind === 'oncoming' ? 7.2 : it.kind === 'pillar' ? 1.15 : 1.5;
        var z1 = it.z, z2 = it.z + (it.velocity || 0) * T;
        return Math.max(z1, z2) + half > s - 10 && Math.min(z1, z2) - half < end + 20;
      });
    };
    // 先找奶蛙这条道（直着跑就能上桥），再找别的道；起点从前面 55 米往后找到 170 米（路上车多时也能找到空档）
    var lane = null;
    for (var i = 0; i < lanes.length && lane === null; i++) {
      for (var s = d + Math.max(55, sp * 2); s <= d + 170 && lane === null; s += 6) if (free(lanes[i], s)) { lane = lanes[i]; z0 = s; }
    }
    if (lane === null) return false;
    // 这条道上桥下、桥后落地处的小障碍清掉；桥下地上的饼干收走（不算吃到）
    items.forEach(function (it) {
      if (it.lane !== lane || it.used) return;
      if (SMALL[it.kind] && it.z > z0 - 8 && it.z < z0 + len + exit) it.used = true;
      else if (it.kind === 'coin' && !(it.fly > 0) && it.y < ROOF && it.z > z0 - 2 && it.z < z0 + len + 2) it.used = true;
    });
    var tid = 'naiwa-bridge:' + (++bridgeSeq), tag = { surfaceGroup: tid, trainId: tid, naiwaRainbow: 1 };
    inst.spawn('ramp', lane, z0 + DECK / 2, 0, Object.assign({}, tag));
    for (var k = 0; k < decks; k++) inst.spawn('rooftrain', lane, z0 + DECK * 1.5 + k * DECK, 0, Object.assign({}, tag));
    for (var z = z0 + 5; z < z0 + DECK - 1; z += 4) inst.spawn('coin', lane, z, ROOF * (z - z0) / DECK + 1.1, {});
    for (var z2 = z0 + DECK + 2; z2 < z0 + len - 1; z2 += 3) inst.spawn('coin', lane, z2, ROOF + 1.1, {});
    run.ev = { kind: 'bridge', t0: t, until: t + (z0 + len - d) / sp + 0.5, lane: lane };
    announce('彩虹桥！', '跑上斜坡，桥上都是饼干', 'perfect');
    sound('rainbow');
    return true;
  }

  // ======================================================================== 偷饼干的小鸟（不是障碍物，不进运行包的碰撞，不会让奶蛙摔倒）
  function protectedNow() {
    var p = inst.powers || [];
    return p[1] > 0 || p[2] > 0 || p[5] > 0 || p[6] > 0 || !!(run.ev && run.ev.kind === 'wind');
  }
  function spawnBird(t) {
    if (!inst || inst.dead || !run) return false;
    var lane = inst.targetLane, side = Math.random() < 0.5 ? -1 : 1;
    run.bird = { phase: 'in', age: 0, lane: lane, lx: lane * LANE, x: lane * LANE + side * 9, y: run.level + 9, rel: 46, level: run.level, side: side, spin: 0 };
    sound('chirp');
    if (!run.birdTold) { run.birdTold = true; say('小鸟来偷饼干！', '跳起来撞它，或者换道躲开', 'warn'); }
    return true;
  }
  function birdTick(t, dt) {
    var b = run.bird;
    if (!b) {
      if (t >= run.birdNext && !(run.ev && run.ev.kind === 'bridge')) { if (!spawnBird(t)) run.birdNext = t + 2; }
      return;
    }
    b.age += dt;
    b.level += (run.level - b.level) * Math.min(1, dt * 4);
    if (b.phase === 'in') {                         // 从侧上方俯冲进这条道，先停在前面 40 米左右（跟着奶蛙一起走）
      var k = sm(b.age / 0.8);
      b.rel = 46 - 6 * k; b.x = b.lx + b.side * 9 * (1 - k); b.y = b.level + 9 - 6 * k;
      if (b.age >= 0.8) { b.phase = 'dive'; b.age = 0; }
    } else if (b.phase === 'dive') {               // 朝奶蛙冲过来（相对速度 17 米/秒，约 2.3 秒到跟前），高度降到胸口
      var before = b.rel;
      b.rel -= dt * 17;
      b.x = b.lx;
      b.y = b.level + 1.8 + (V.lift || 0) + Math.max(0, b.rel - 4) * 0.035;
      if (before > 0.9 && b.rel <= 0.9) birdMeet(b);
    } else {                                       // 叼走 / 撞飞 / 扑空之后飞走
      if (b.phase === 'steal') { b.rel += dt * 20; b.y += dt * 4.5; }
      else if (b.phase === 'bonk') { b.rel += dt * 14; b.y += dt * 7 - b.age * dt * 6; b.spin += dt * 14; }
      else { b.rel -= dt * 8; b.y += dt * 7; b.x += b.side * dt * 7; }     // 扑空：往上、往旁边飞走（不从镜头前穿过）
      if (b.age > 1.4 || b.rel < -6) { run.bird = null; run.birdNext = t + rr(BIRD_GAP); }
    }
  }
  function birdMeet(b) {
    var near = Math.abs((inst.x || 0) - b.lx) < 1.35;
    b.age = 0;
    if (!near) { b.phase = 'miss'; return; }
    var jumped = inst.airborne && (inst.y || 0) - run.level > 0.3;
    if (protectedNow() || jumped) {
      b.phase = 'bonk';
      inst.coins = (inst.coins | 0) + BIRD_BONUS; inst.score = (inst.score || 0) + BIRD_BONUS * 5;
      run.birdHits++;
      announce('撞飞小鸟！', '饼干 +' + BIRD_BONUS, 'perfect');
      sound('bonk'); try { H.vibrate(15); } catch (x) {}
      V.bonk = 1;
      return;
    }
    if (inst.slide > 0) { b.phase = 'miss'; say('躲过去啦！', '小鸟从头上飞过去了', 'ok'); return; }
    var k = Math.min(BIRD_STEAL, inst.coins | 0);
    inst.coins = (inst.coins | 0) - k;
    run.stolen += k; run.birdSteals++;
    b.phase = 'steal'; b.carry = k > 0;
    say(k ? '饼干被偷了！' : '小鸟扑空啦', k ? '叼走 ' + k + ' 块 · 跳起来能撞飞它' : '你还没有饼干，它飞走了', 'bad');
    sound('steal'); try { H.vibrate(25); } catch (x) {}
  }

  // ======================================================================== 换景提示、每日挑战提示
  function mapTick() {
    var m = themeAt(inst.distance || 0);
    if (m === run.mapNow) return;
    run.mapNow = m;
    // 地名牌：和夸奖字同一种描边字，但放在夸奖字下面一点（跑得顺时夸奖字一个接一个，放进同一个队列会被挤掉）
    say(MAP_NAME[m] || '新风景', '换风景啦，继续跑', 'place');
    sound('chime');
  }
  function dailyTick(t) {
    if (run.dailyTold || t < run.dailyAt) return;
    run.dailyAt = t + 0.5;
    var td = today();
    if (td.dl.claimed) { run.dailyTold = true; return; }
    if (liveValue(td.def.id) >= td.def.n) { run.dailyTold = true; announce('今日挑战达成！', '跑完这一局结算时领奖励', 'perfect'); }
  }
  function secs(x) { return (Math.round(x * 10) / 10).toString(); }
  function stink() {
    var d = inst.distance || 0, lane = inst.targetLane, items = inst.items || [], best = null;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!SMALL[it.kind] || it.used || it.naiwaSky || it.lane !== lane) continue;
      var rel = it.z - d;
      if (rel > 12 && rel < 55 && (!best || it.z < best.z)) best = it;
    }
    if (!best) return false;
    best.used = true;            // 运行包里小障碍“用过”就不再碰撞，也不再画
    var m = best.naiwaMeshId === best.id ? best.naiwaMesh : null;
    if (m && T) {
      var w = m.getWorldPosition(new T.Vector3()), back = -Math.max(6, inst.speed || 20);
      for (var k = 0; k < 7; k++) puff('puff', w, 1.3 + Math.random() * 0.7, { x: (Math.random() - 0.5) * 2.2, y: 0.6 + Math.random() * 1.4, z: (Math.random() - 0.5) * 1.5, vy: 0.8 + Math.random(), vx: (Math.random() - 0.5) * 2, vz: back, grow: 1.2, life: 0.9, opacity: 0.85 });
    }
    announce('熏跑啦！', '奶屎把前面的障碍熏走了'); sound('fart'); petHop();
    return true;
  }
  // 奶鱼：跳起来时，沿着这一跳的弧线吐出一串饼干（冷却 5～9 秒，亲密度越高越快）
  function fishCoins() {
    var t = inst.time || 0;
    if (t - run.fishAt < Math.max(5, 9 - run.lv * 0.7)) return;
    run.fishAt = t;
    var d = inst.distance || 0, lane = inst.targetLane, sp = Math.max(8, inst.speed || 20);
    var dur = inst.jumpDuration || 0.78, hgt = inst.jumpHeight || 2.7, y0 = inst.y || 0;
    for (var k = 1; k <= 6; k++) {
      var f = k / 7;
      inst.spawn('coin', lane, d + sp * dur * f + 0.3, y0 + 1.2 + 4 * hgt * f * (1 - f), { naiwaFish: true });
    }
    if (!run.fishTold) { run.fishTold = true; announce('鱼跃饼干！', '奶鱼吐出一串饼干'); }
    sound('blub'); petHop();
  }
  // 弹簧奶糖鞋：在前面一条空着的道上放一段蛋糕长廊（用运行包自己的车厢顶，可以站上去跑），上面一排饼干
  // 选一条这段路上没有车（火车、迎面车、移动障碍、柱子、坡道）的道；那条道上的小障碍（栅栏、横杆、箱子）清掉，再放两节蛋糕
  var SOLID = { train: 1, rooftrain: 1, oncoming: 1, moving: 1, pillar: 1, ramp: 1 };
  var SMALL = { fence: 1, bar: 1, crate: 1 };
  function skyRoad() {
    if (!inst || inst.dead || !run || inst.time - run.skyAt < 4) return false;
    var d = inst.distance || 0, z0 = d + 46, items = inst.items || [];
    var lanes = [inst.targetLane, 0, -1, 1].filter(function (x, i, a) { return a.indexOf(x) === i; });
    var free = function (L, len) {
      return !items.some(function (it) {
        if (it.lane !== L || it.used || !SOLID[it.kind]) return false;
        if (it.kind === 'oncoming') return it.z > d && it.z < z0 + len + 260;      // 迎面车会开过来
        var half = it.kind === 'rooftrain' || it.kind === 'ramp' ? DECK / 2 : it.kind === 'train' ? 4.4 : 1.5;
        return it.z + half > z0 - 10 && it.z - half < z0 + len + 10;
      });
    };
    // 超级跳在空中要飞约 40 米，所以长廊尽量长（4 节 ≈ 96 米），实在没地方再缩短
    var lane = null, decks = 0;
    for (var n = 4; n >= 2 && lane === null; n--) for (var i = 0; i < lanes.length && lane === null; i++) if (free(lanes[i], n * DECK)) { lane = lanes[i]; decks = n; }
    if (lane === null) return false;
    var len = decks * DECK;
    items.forEach(function (it) { if (it.lane === lane && !it.used && SMALL[it.kind] && it.z > z0 - 10 && it.z < z0 + len + 10) it.used = true; });
    for (var k = 0; k < decks; k++) inst.spawn('rooftrain', lane, z0 + DECK / 2 + k * DECK, 0, { naiwaSky: true });
    // 跳到最高处附近有一小串高饼干，落在蛋糕上以后一路都是饼干
    for (var h = 0; h < 4; h++) inst.spawn('coin', lane, z0 + 4 + h * 4, ROOF + 2.9 - Math.abs(h - 1.5) * 0.4, { naiwaSky: true });
    for (var z = z0 + 26; z < z0 + len - 1; z += 3) inst.spawn('coin', lane, z, ROOF + 1.1, { naiwaSky: true });
    run.skyAt = inst.time; run.skyLane = lane; run.skyZ = z0; run.skyLen = len;
    return true;
  }
  function onEvent(type, payload) {
    if (type === 'dead' && run && run.revives > 0 && inst) {
      run.revives--;
      inst.dead = false; inst.protectedGrace = 2.4; inst.grace = 2.4; inst.impactSlow = 0;
      sound('revive'); petHop();
      setTimeout(function () { announce('奶蛋护住了！', run && run.revives ? '还能再护一次' : '继续跑', 'perfect'); }, 0);
      return true;
    }
    if (type === 'dead' && run && inst && reviveOffer()) return true;   // 0.10.208 复活卡
    if (type === 'power') {
      var i = +payload;
      if (run) run.props++;          // 每日挑战“用几次道具”（捡到、奶鼠叼来都算）
      if (i === 2) { sound('fart'); if (run) run.teaDash = false; }
      var sky = i === 4 && skyRoad();
      setTimeout(function () { announce(SHORT[i], NAMES[i] + ' · ' + (sky ? '跳上前面的蛋糕长廊' : TIPS[i]), 'perfect'); }, 0);
    } else if (type === 'jump' && inst) {
      if (inst.powers && inst.powers[4] > 0) { V.boing = 1; sound('boing'); }
      if (run && run.pet === 'fish') fishCoins();
    }
    return false;
  }
  // ======================================================================== 0.10.208 失败后复活：看广告 / 星钻
  // 运行包每帧看 引擎.dead 决定结算，所以撞上那一刻把 dead 改回 false、paused 设为 true，画面停住弹卡片：
  //   复活 → 解除暂停、3 秒保护、清掉身边的障碍；不用了 / 倒计时到 → dead = true，运行包下一帧照原来的流程结算。
  // 每局最多复活 RV_MAX 次（奶蛋宠物的“护住”另算，先用奶蛋）；广告每天 RV_ADS 次（本机 naiwa-runner-revive-v1）；
  // 星钻第 1 次 10、第 2 次 20，只扣小窝存档里的星钻（naiwa-nest-v1 eco.dia），不碰原存档。
  var RV_KEY = 'naiwa-runner-revive-v1', RV_MAX = 2, RV_ADS = 3, RV_DIA = [10, 20], RV_SEC = 9;
  var RV = { on: false, el: null, t: 0, iv: 0, busy: false, seq: 0 };
  function rvDay() {
    var E = window.NaiwaEconomy; if (E && E.day) { try { return E.day(); } catch (e) {} }
    return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  }
  function rvStore() {
    var o = null; try { o = JSON.parse(localStorage.getItem(RV_KEY) || 'null'); } catch (e) {}
    return o && o.day === rvDay() ? o : { day: rvDay(), ads: 0 };
  }
  function rvAdsLeft() {
    var S = window.NaiwaShop; if (!S || !S.ad || !(S.canAd && S.canAd())) return 0;
    return Math.max(0, RV_ADS - (rvStore().ads | 0));
  }
  function rvUseAd() { var o = rvStore(); o.ads = (o.ads | 0) + 1; try { localStorage.setItem(RV_KEY, JSON.stringify(o)); } catch (e) {} }
  function rvDia() { var E = window.NaiwaEconomy; try { return E ? E.wallet().dia | 0 : 0; } catch (e) { return 0; } }
  function rvPrice() { return RV_DIA[Math.min(RV_DIA.length - 1, run ? run.rv | 0 : 0)]; }
  function rvIco(k, n) { var E = window.NaiwaEconomy; try { return E && E.ico ? E.ico(k, n) : ''; } catch (e) { return ''; } }
  function reviveOffer() {
    if (RV.on) { inst.dead = false; inst.paused = true; return true; }
    if ((run.rv | 0) >= RV_MAX || !document.body.classList.contains('runner-mode')) return false;
    var E = window.NaiwaEconomy;
    if (!(E && E.patch) && !rvAdsLeft()) return false;
    inst.dead = false; inst.paused = true;
    RV.on = true; RV.t = RV_SEC; RV.busy = false; RV.seq++;
    try { H.vibrate(40); } catch (x) {}
    setTimeout(rvShow, 0);
    return true;
  }
  function rvShow() {
    if (!RV.on) return;
    var el = RV.el;
    if (!el || !el.isConnected) {
      el = RV.el = document.createElement('div');
      el.className = 'rp-rv'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '要复活吗');
      document.body.appendChild(el);
      el.addEventListener('click', function (e) { var b = e.target.closest('[data-rv]'); if (b && !b.disabled) rvAnswer(b.dataset.rv); });
      ['pointerdown', 'touchstart'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    }
    var ads = rvAdsLeft(), webAd = !!window.__NAIWA_WEB_EDITION__ && !ads, price = rvPrice(), dia = rvDia(), left = RV_MAX - (run.rv | 0), m = Math.round(inst.distance || 0);
    el.innerHTML = '<section class="rp-rv-card">' +
      '<div class="rp-rv-ring"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" class="bg"/><circle cx="32" cy="32" r="28" class="fg"/></svg><b>' + Math.ceil(RV.t) + '</b></div>' +
      '<h3>差一点就躲开了！</h3>' +
      '<p>已经跑了 <b>' + m + '</b> 米 · 这一局还能复活 ' + left + ' 次</p>' +
      '<p class="rp-rv-tip" hidden></p>' +
      (ads ? '<button type="button" class="rp-rv-ad" data-rv="ad"><span class="rp-rv-play" aria-hidden="true"></span>看广告复活<small>今天还剩 ' + ads + ' 次</small></button>' : webAd ? '<button type="button" class="rp-rv-ad" data-rv="ad-web"><span class="rp-rv-play" aria-hidden="true"></span>看广告免费复活<small>233乐园开放 · 每天3次</small></button>' : '') +
      '<button type="button" class="rp-rv-dia" data-rv="dia">' + rvIco('dia', 20) + '<span>' + price + ' 星钻复活</span><small>现有 ' + dia + '</small></button>' +
      '<button type="button" class="rp-rv-no" data-rv="no">不用了，去结算</button>' +
      '<small class="rp-rv-foot">复活后 3 秒无敌，身边的障碍会清开</small></section>';
    el.hidden = false;
    requestAnimationFrame(function () { if (RV.el) RV.el.classList.add('on'); });
    rvRing();
    clearInterval(RV.iv);
    var last = Date.now();
    RV.iv = setInterval(function () {
      var now = Date.now(), dt = Math.min(0.5, (now - last) / 1000); last = now;
      if (!RV.on) { clearInterval(RV.iv); return; }
      // 离开跑酷（返回小窝等）就收起，不再结算
      if (!document.body.classList.contains('runner-mode')) { rvClose(); return; }
      var mz = document.querySelector('.mz-layer .mz-modal');      // 星钻不够的购买窗或 233 引导窗开着时，倒计时停住
      var p233 = window.NaiwaWebPromo && window.NaiwaWebPromo.isOpen && window.NaiwaWebPromo.isOpen();
      if (RV.busy || mz || p233 || document.hidden) return;
      RV.t -= dt; rvRing();
      if (RV.t <= 0) rvAnswer('no');
    }, 100);
  }
  function rvRing() {
    var el = RV.el; if (!el) return;
    var fg = el.querySelector('.fg'), b = el.querySelector('.rp-rv-ring b'), k = Math.max(0, RV.t / RV_SEC);
    if (fg) fg.style.strokeDashoffset = String(176 * (1 - k));
    if (b) b.textContent = String(Math.max(0, Math.ceil(RV.t)));
  }
  function rvTip(t) { var p = RV.el && RV.el.querySelector('.rp-rv-tip'); if (p) { p.textContent = t; p.hidden = !t; } }
  function rvClose() {
    RV.on = false; RV.busy = false; clearInterval(RV.iv);
    var el = RV.el; if (!el) return;
    el.classList.remove('on');
    setTimeout(function () { if (!RV.on && el) { el.hidden = true; el.innerHTML = ''; } }, 220);
  }
  function rvAnswer(k) {
    if (!RV.on || RV.busy) return;
    if (k === 'no') {
      rvClose();
      if (inst) { inst.paused = false; inst.dead = true; }      // 运行包下一帧看到 dead，照原样结算
      return;
    }
    if (k === 'ad-web') {
      if (window.NaiwaWebPromo && typeof window.NaiwaWebPromo.open === 'function') {
        RV.busy = true;
        window.NaiwaWebPromo.open('runner_revive', {
          onClose: function () {
            if (RV.on) {
              RV.busy = false;
              RV.t = Math.max(RV.t, 4);
            }
          }
        });
      } else {
        rvTip('看广告复活在 233 乐园开放，网页版可用星钻复活');
      }
      return;
    }
    if (k === 'ad') {
      var S = window.NaiwaShop, seq = RV.seq; if (!S || !S.ad) return;
      RV.busy = true; rvTip('广告加载中…'); if (RV.el) RV.el.classList.add('rv-ad');   // 广告浮层在复活卡下面，播放时先藏起复活卡
      Promise.resolve(S.ad('runrevive')).then(function (r) {
        if (!RV.on || seq !== RV.seq) return;
        RV.busy = false; if (RV.el) RV.el.classList.remove('rv-ad');
        if (r && r.ok) { rvUseAd(); rvDo('ad'); }
        else { rvTip(r && r.reason === 'none' ? '广告暂时没准备好，可以用星钻复活' : '看完整段广告才能复活'); RV.t = Math.max(RV.t, 4); }
      }, function () { RV.busy = false; if (RV.el) RV.el.classList.remove('rv-ad'); rvTip('广告暂时没准备好'); });
      return;
    }
    if (k === 'dia') {
      var E = window.NaiwaEconomy, price = rvPrice(), have = rvDia();
      if (!E || !E.patch) return;
      if (have < price) {
        if (window.NaiwaMonetize && NaiwaMonetize.needDia) NaiwaMonetize.needDia({ short: price - have, why: '复活要 ' + price + ' 星钻', note: '买好后再点一次“星钻复活”' });
        else rvTip('星钻不够（还差 ' + (price - have) + '）');
        return;
      }
      var paid = false, saved = false;
      try { saved = E.patch(function (e) { if ((e.dia | 0) >= price) { e.dia -= price; paid = true; } }); } catch (x) {}
      if (paid && saved === false) { try { E.patch(function (e) { e.dia += price; }); } catch (x) {} paid = false; }
      if (!paid) { rvTip('保存没成功，星钻没有扣，再试一次'); return; }
      try { E.emit('change', { spend: 'runrevive' }); } catch (x) {}
      rvDo('dia');
    }
  }
  function rvDo(how) {
    rvClose();
    if (!inst || !run) return;
    run.rv = (run.rv | 0) + 1;
    // 身边的障碍清开：小件直接不画，车厢、柱子沉到地下（和变大撞飞一样的做法）
    var d = inst.distance || 0, items = inst.items || [];
    for (var i = 0; i < items.length; i++) {
      var it = items[i]; if (!OBST[it.kind] || it.used || it.naiwaSky) continue;
      var half = LONG[it.kind] ? DECK / 2 : 1.5;
      if (it.z + half > d - 6 && it.z - half < d + 34) { it.used = true; if (!SMALL[it.kind]) it.y = SUNK; }
    }
    inst.dead = false; inst.paused = false;
    inst.protectedGrace = Math.max(inst.protectedGrace || 0, 3); inst.grace = Math.max(inst.grace || 0, 3); inst.impactSlow = 0;
    sound('revive'); petHop();
    setTimeout(function () { announce('复活啦！', '3 秒无敌，继续冲', 'perfect'); }, 0);
  }

  // ======================================================================== 0.10.208 新地图的地形机关
  //   糖果乐园 · 果冻弹跳垫：踩上去自动超级跳，空中一串饼干
  //   奶昔雪原 · 冰面滑道：滑进去就是一段冲刺（运行包原来的冲刺道具，撞不到东西），滑道上一路饼干
  //   焦糖沙丘 · 流沙坑：在地上踩进去会被拖慢一下（跳过去就没事），上面一排饼干奖励跳过去的人
  // 都在一条空着的道上（这段没有列车、柱子、坡道；小障碍清掉），离奶蛙 70 米左右出现；每张图约 160～260 米一个。
  var TER = { candy: 'jelly', snow: 'ice', desert: 'sand' }, TER_LEN = { jelly: 2.4, ice: 34, sand: 12 }, TER_GAP = [160, 260];
  var TER_TIP = { jelly: ['果冻弹跳！', '踩上去弹得好高'], ice: ['冰面滑行！', '一路冲过去，撞不到东西'], sand: ['小心流沙！', '跳过去就不会陷进去'] };
  function terFree(L, z0, len) {
    return !(inst.items || []).some(function (it) {
      if (it.lane !== L || it.used || !SOLID[it.kind]) return false;
      if (it.kind === 'oncoming') return it.z > (inst.distance || 0) && it.z < z0 + len + 260;
      var half = it.kind === 'rooftrain' || it.kind === 'ramp' ? DECK / 2 : it.kind === 'train' ? 4.4 : 1.5;
      return it.z + half > z0 - 12 && it.z - half < z0 + len + 12;
    });
  }
  function spawnTer(kind) {
    if (!inst || !run || inst.dead || !TER_LEN[kind]) return false;
    var d = inst.distance || 0, len = TER_LEN[kind], z0 = d + 70 + Math.random() * 20, lane = null;
    var lanes = [-1, 0, 1].sort(function () { return Math.random() - 0.5; });
    for (var i = 0; i < lanes.length && lane === null; i++) if (terFree(lanes[i], z0, len)) lane = lanes[i];
    if (lane === null) return false;
    (inst.items || []).forEach(function (it) { if (it.lane === lane && !it.used && SMALL[it.kind] && it.z > z0 - 12 && it.z < z0 + len + (kind === 'jelly' ? 46 : 12)) it.used = true; });
    if (kind === 'jelly') for (var f = 0; f <= 9; f++) { var q = f / 9; inst.spawn('coin', lane, z0 + 5 + q * 34, 1.2 + 4.4 * Math.sin(Math.PI * q), {}); }
    else if (kind === 'ice') for (var z = z0 + 3; z < z0 + len - 1; z += 3) inst.spawn('coin', lane, z, 1.1, {});
    else for (var s2 = 0; s2 < 4; s2++) inst.spawn('coin', lane, z0 + 1.5 + s2 * 3, 2.6, {});
    run.ter = run.ter || [];
    run.ter.push({ kind: kind, lane: lane, z: z0, len: len, done: false, told: false, mesh: null, t: 0 });
    return true;
  }
  function terTick() {
    var d = inst.distance || 0, th = themeAt(d + 80), kind = TER[th];
    run.ter = run.ter || [];
    if (kind && TER[themeAt(d)] === kind && !(run.terAt > d)) { if (!spawnTer(kind)) run.terAt = d + 30; else run.terAt = d + rr(TER_GAP); }
    var x = inst.x || 0, low = !inst.jumping && (inst.y || 0) < 0.45;
    for (var i = run.ter.length - 1; i >= 0; i--) {
      var f = run.ter[i];
      if (d > f.z + f.len + 30) { terDrop(f); run.ter.splice(i, 1); continue; }
      var on = d >= f.z - 0.6 && d <= f.z + f.len && Math.abs(x - f.lane * LANE) < 1.3;
      if (!on) continue;
      var p = inst.powers || [];
      if (f.kind === 'jelly' && !f.done && low) {
        f.done = true; f.t = 0.0001;
        p[4] = Math.max(p[4] || 0, 0.45);
        try { inst.input('jump'); } catch (e) {}
        V.boing = 1; sound('boing');
      } else if (f.kind === 'ice' && !f.done) {
        f.done = true; p[2] = Math.max(p[2] || 0, 1.8); sound('chime');
      } else if (f.kind === 'sand' && low) {
        inst.impactSlow = Math.max(inst.impactSlow || 0, 0.24);
        if (!f.done) { f.done = true; sound('blub'); try { H.vibrate(14); } catch (e) {} }
      } else continue;
      if (!run.terTold) run.terTold = {};
      if (!run.terTold[f.kind]) { run.terTold[f.kind] = true; var tt = TER_TIP[f.kind]; setTimeout(function () { announce(tt[0], tt[1], 'perfect'); }, 0); }
    }
  }
  function terMesh(f) {
    var k = new Kit(), L = f.len;
    if (f.kind === 'jelly') {
      k.cyl(1.15, 1.25, 0.18, '#c2508a', 0, 0.09, 0, 0, 0, 0, 22);
      k.ball(1.02, '#ff8fc7', 0, 0.2, 0, 1, 0.42, 1, 20);
      k.ball(0.32, '#ffd0e8', -0.35, 0.52, -0.3, 1, 0.5, 1, 10);
      [-0.5, 0, 0.5].forEach(function (x) { k.cone(0.16, 0.28, '#fff6ea', x, 0.68, 0.2, -0.5, 0, 0); });
    } else if (f.kind === 'ice') {
      k.box(2.7, 0.05, L, '#bfe6ff', 0, 0.03, L / 2);
      for (var z = 1.5; z < L; z += 4) { k.box(0.12, 0.06, 1.8, '#ffffff', -0.6, 0.04, z, 0, 0.3, 0); k.box(0.1, 0.06, 1.1, '#ffffff', 0.55, 0.04, z + 2, 0, -0.4, 0); }
      [-1, 1].forEach(function (s) { k.box(0.12, 0.16, L, '#ffffff', s * 1.38, 0.08, L / 2); });
      k.box(2.7, 0.2, 0.3, '#ffffff', 0, 0.1, 0.15);
    } else {
      k.add(new T.CylinderGeometry(1.3, 1.35, 0.05, 24), '#d9a560', [0, 0.025, L / 2], null, [1, 1, L / 2.6]);
      for (var r = 0; r < 3; r++) k.add(new T.TorusGeometry(0.95 - r * 0.3, 0.06, 6, 24), '#b57b3e', [0, 0.06, L / 2], [Math.PI / 2, 0, 0], [1, L / 2.6, 1]);
      [-1, 1].forEach(function (s) { for (var b = 0; b < 3; b++) k.ball(0.35, '#e8c48a', s * 1.35, 0.06, L * (0.2 + b * 0.3), 1.2, 0.35, 1.4, 10); });
    }
    var m = new T.Mesh(k.build(), skinMat()); m.name = 'naiwa-ter-' + f.kind; m.receiveShadow = true; m.userData.naiwa = true;
    return m;
  }
  function terDrop(f) { if (f.mesh) { if (f.mesh.parent) f.mesh.parent.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh = null; } }
  function terFrame(dt) {
    if (!run || !run.ter || !inst || !V.group) return;
    var d = inst.distance || 0;
    run.ter.forEach(function (f) {
      if (!f.mesh) { if (!T && !assets()) return; f.mesh = terMesh(f); V.group.add(f.mesh); } else if (f.mesh.parent !== V.group) V.group.add(f.mesh);
      var rel = f.z - d;
      f.mesh.visible = rel < 200 && rel > -f.len - 25;
      f.mesh.position.set(f.lane * LANE, 0, f.kind === 'jelly' ? rel + f.len / 2 : rel);
      if (f.kind === 'jelly') {
        if (f.t > 0) f.t += dt;
        var sq = f.t > 0 && f.t < 0.5 ? Math.sin(f.t / 0.5 * Math.PI) : 0, wob = reduced() ? 0 : Math.sin(performance.now() / 260) * 0.04;
        f.mesh.scale.set(1 + sq * 0.25 + wob, 1 - sq * 0.55 - wob, 1 + sq * 0.25 + wob);
      }
    });
  }

  function pick() {
    var sum = 0, i; for (i = 0; i < WEIGHT.length; i++) sum += WEIGHT[i];
    var r = Math.random() * sum;
    for (i = 0; i < WEIGHT.length; i++) { r -= WEIGHT[i]; if (r < 0) break; }
    i = Math.min(WEIGHT.length - 1, i);
    if (i === V.lastPick) i = (i + 1 + Math.floor(Math.random() * 6)) % 7;
    V.lastPick = i;
    return i;
  }
  function scale(i) {
    return 1 + 0.1 * (rec.lv[i] || 0);   // 0.10.143 奶豆删掉后，宠物不再加道具时长
  }
  function attach(e) {
    inst = e;
    var oe = e.onEvent;
    emitRaw = function (type, payload) { return oe.call(e, type, payload); };
    e.onEvent = function (type, payload) { var swallow = false; try { swallow = onEvent(type, payload); } catch (x) {} if (!swallow) return oe.apply(this, arguments); };
    var ou = e.update;
    e.update = function () { try { beforeUpdate(); } catch (x) {} return ou.apply(this, arguments); };
    var or = e.restart;
    e.restart = function () { var r = or.apply(this, arguments); try { runStart(); } catch (x) {} return r; };
    // runnerwip：运行包回收路上物件时只覆盖自己的字段，我们挂的标记（蛋糕长廊、饼干雨、彩虹桥…）会留在回收的物件上，
    // 以前偶尔会让普通车厢也变成蛋糕。这里每次新放物件时把没传进来的标记清掉。
    var os = e.spawn;
    e.spawn = function (kind, lane, z, y, extra) {
      var a = os.apply(this, arguments);
      if (a) for (var i = 0; i < MINE.length; i++) if (a[MINE[i]] !== undefined && !(extra && MINE[i] in extra)) a[MINE[i]] = undefined;
      return a;
    };
    // 彩虹桥：侧面擦到只是穿过去，不摔倒、不减速太多
    var oc = e.collide;
    e.collide = function (o) {
      if (o && o.naiwaRainbow) { this.impactSlow = Math.max(this.impactSlow || 0, 0.12); return; }
      // 0.10.162 屁屁火箭：人在天上，下面的障碍不算撞上（运行包进来前已经把它标成 used，这里改回去，障碍留在原地）
      if (FLY_CLEAN && o && this.powers && this.powers[6] > 0 && !this.dead) { o.used = false; return; }
      var big = !!(o && this.powers && this.powers[5] > 0 && !this.dead);
      var r = oc.apply(this, arguments);
      // 0.10.162 变大奶蛙：没摔倒的话，把这个障碍撞飞
      if (big && !this.dead) { try { smash(o, this); } catch (x) { try { console.warn('[runner-plus] smash', x); } catch (y) {} } }
      return r;
    };
    runStart();
    hookRender();
  }
  var MINE = ['naiwaSky', 'naiwaFish', 'naiwaWarned', 'naiwaMesh', 'naiwaMeshId', 'naiwaRain', 'naiwaRainbow'];

  // ======================================================================== 0.10.162 变大奶蛙：把撞到的障碍撞飞
  // 运行包在碰到的那一刻已经把障碍标成 used（不再碰撞；栅栏、横杆、箱子也不再画）。这里只管画面：让障碍自己的模型翻着飞出去。
  // 撞的那一帧不新建任何东西：飞行记录固定 FLING_MAX 个，星星从开跑时建好的池子里取；模型被回收再用时在 item() 里复位。
  var FL = [];
  (function () { for (var i = 0; i < FLING_MAX; i++) FL.push({ on: false, mesh: null, t: 0, dur: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0 }); })();
  function flingEnd(f, keep) {
    var m = f.mesh;
    if (m) {
      m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.userData.nwFling = null;
      if (!keep) m.visible = false;      // 还挂在原来那个障碍上的话，运行包下一帧会自己决定画不画（大件已经沉到地下）
    }
    f.on = false; f.mesh = null;
  }
  function smash(o, eng) {
    if (!o || !OBST[o.kind]) return;
    var mesh = o.naiwaMeshId === o.id ? o.naiwaMesh : null;
    if (!mesh || !mesh.parent) return;
    if (mesh.userData.nwFling) flingEnd(mesh.userData.nwFling, true);
    var f = null, old = null, i;
    for (i = 0; i < FL.length; i++) { if (!FL[i].on) { f = FL[i]; break; } if (!old || FL[i].t > old.t) old = FL[i]; }
    if (!f) { flingEnd(old); f = old; }
    var px = eng.x || 0, mx = mesh.position.x, lane = o.lane | 0;
    // 往哪边飞：两边的道往外，中间的道往奶蛙偏的另一边
    var dir = lane < 0 ? -1 : lane > 0 ? 1 : px > mx + 0.15 ? -1 : px < mx - 0.15 ? 1 : Math.random() < 0.5 ? -1 : 1;
    var R = Math.random, calm = reduced() ? 0.35 : 1;
    f.on = true; f.mesh = mesh; f.t = 0;
    f.x = mx; f.y = Math.max(0, mesh.position.y); f.z = mesh.position.z;
    if (LONG[o.kind]) {
      // 车厢：近的一头被掀起来、甩向外侧，整节侧翻着飞走
      f.dur = 0.95; f.vx = dir * (8 + R() * 3); f.vy = 12 + R() * 3; f.vz = 16 + R() * 6;
      f.rx = (0.3 + R() * 0.2) * calm; f.ry = -dir * (0.8 + R() * 0.4) * calm; f.rz = -dir * (4 + R() * 1.6) * calm;
    } else {
      f.dur = 0.66; f.vx = dir * (4.5 + R() * 4.5); f.vy = 11 + R() * 4; f.vz = 12 + R() * 7;
      f.rx = -(6 + R() * 4) * calm; f.ry = dir * (1 + R() * 2) * calm; f.rz = -dir * (4 + R() * 4) * calm;
    }
    mesh.userData.nwFling = f;
    // 火车、车厢、坡道、柱子不属于“撞了就不画”的那类：沉到地下（运行包每帧按 y 摆位置），也就不会再当成能站的车顶
    if (!SMALL[o.kind]) o.y = SUNK;
    V.hit = { x: (px + mx) / 2, y: (eng.y || 0) + 1.7, big: !!LONG[o.kind], dir: dir };
    sound('smash'); try { H.vibrate(LONG[o.kind] ? 28 : 18); } catch (x) {}
    if (run) {
      run.smashed = (run.smashed | 0) + 1;
      if (!run.smashTold) { run.smashTold = true; setTimeout(function () { announce('撞飞！', '大奶蛙把挡路的撞飞了', 'perfect'); }, 0); }
    }
    // 运行包这时会写“护罩吸收了撞击”，换成撞飞的说法
    try { var n = runnerEl && runnerEl.querySelector('.runner-notice'); if (n) n.textContent = LONG[o.kind] ? '车厢被撞飞啦！' : '撞飞啦！'; } catch (x) {}
  }
  function flingFrame(dt) {
    for (var i = 0; i < FL.length; i++) {
      var f = FL[i]; if (!f.on) continue;
      var m = f.mesh;
      if (!m || !m.parent || V.cleanup) { flingEnd(f); continue; }
      if (!inst.paused) f.t += dt;
      var t = f.t, k = t / f.dur;
      if (k >= 1) { poolSpawn('star', m.position.x, m.position.y + 1, m.position.z, { life: 0.34, s0: 2.6, s1: 0.2, spin: 5 }); flingEnd(f); continue; }
      m.visible = true;
      m.position.set(f.x + f.vx * t, Math.max(-0.5, f.y + f.vy * t - 12 * t * t), f.z + f.vz * t);
      m.rotation.set(f.rx * t, f.ry * t, f.rz * t);
      // 刚撞上鼓一下，快飞没时缩小
      var s = k > 0.7 ? 1 - sm((k - 0.7) / 0.3) * 0.8 : 1 + Math.sin(Math.min(1, t / 0.14) * Math.PI) * 0.07;
      m.scale.set(s, s, s);
    }
  }

  // ======================================================================== 画面
  var V = { pickups: [], fx: [], tex: {}, group: null, scene: null, lastPick: -1, t: 0, lift: 0, size: 1, boing: 0, cakes: [] };
  function tex(name) {
    if (V.tex[name]) return V.tex[name];
    var t;
    if (name === 'glow' || name === 'puff' || name === 'teapuff') {
      var c = document.createElement('canvas'); c.width = c.height = 64; var g = c.getContext('2d');
      var gr = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      var col = { puff: ['rgba(200,236,140,0.95)', 'rgba(186,226,120,0.75)', 0.7], teapuff: ['rgba(236,206,164,0.95)', 'rgba(214,170,120,0.75)', 0.7], glow: ['rgba(255,255,255,1)', 'rgba(255,240,190,0.6)', 0.4] }[name];
      gr.addColorStop(0, col[0]); gr.addColorStop(col[2], col[1]); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      t = new T.CanvasTexture(c);
    } else if (name === 'alert') {
      // 小鸟头上的“！”
      var c2 = document.createElement('canvas'); c2.width = c2.height = 64; var g2 = c2.getContext('2d');
      g2.fillStyle = '#ffd23f'; g2.strokeStyle = '#3d2b1f'; g2.lineWidth = 5; g2.beginPath(); g2.arc(32, 32, 26, 0, Math.PI * 2); g2.fill(); g2.stroke();
      g2.fillStyle = '#3d2b1f'; g2.font = '900 40px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('!', 32, 34);
      t = new T.CanvasTexture(c2);
    } else if (name.indexOf('hand:') === 0) t = new T.TextureLoader().load(url('../ui/hand/' + name.slice(5) + '.webp'));
    else t = new T.TextureLoader().load(url('props/' + name + '.webp'));
    t.colorSpace = T.SRGBColorSpace;
    return (V.tex[name] = t);
  }
  function sprite(name, size, opts) {
    opts = opts || {};
    var m = new T.SpriteMaterial({ map: tex(name), transparent: true, depthWrite: false, blending: opts.add ? T.AdditiveBlending : T.NormalBlending, opacity: opts.opacity == null ? 1 : opts.opacity });
    var s = new T.Sprite(m); s.scale.set(size, size, 1); s.userData.naiwa = true;
    return s;
  }
  function assets() {
    try { A = H && H.char() && H.char().runnerAssets(); } catch (e) { A = null; }
    if (A && A.THREE) T = A.THREE;
    return A;
  }
  // 运行包造道具盒时调用：挂上道具徽章，原来的几何体在画之前藏起来
  function pickup(group, i) {
    if (!T && !assets()) return false;
    var halo = sprite('glow', 2.1, { add: true, opacity: 0.6 }); halo.position.y = 0.05;
    var badge = sprite('prop-' + i, 1.45);
    group.add(halo); group.add(badge);
    group.userData.naiwaProp = i;
    V.pickups.push(group);
    if (V.pickups.length > 40) V.pickups.shift();
    return true;
  }
  // 运行包给路上物件分配模型时调用（模型会回收再用）：蛋糕长廊的车厢换成奶油蛋糕；小障碍记下模型，奶屎熏跑时在那里冒烟
  // runnerwip：小障碍按所在地图换外观、彩虹桥的坡道和桥面换成彩虹（原来的网格换成不画的材质，挂上新造型；碰撞不变）
  function item(mesh, it) {
    if (!it || !mesh) return;
    // 0.10.162：这个模型上次是被撞飞的（还在飞，或者刚飞完）→ 先把转动、缩放复位再给新的障碍用
    if (mesh.userData.nwFling) flingEnd(mesh.userData.nwFling, true);
    if (OBST[it.kind] || it.kind === 'coin') { it.naiwaMesh = mesh; it.naiwaMeshId = it.id; }     // 障碍和饼干都记下模型（以前只记小障碍，给奶屎用；现在撞飞、飞行时吸饼干也要）
    if (!routeHooked) seeRoute(topOf(mesh));     // 运行包没带换景改动时，先认出这局的地图
    var look = '';
    if (it.naiwaSky && it.kind === 'rooftrain') look = 'cake';
    else if (it.naiwaRainbow && (it.kind === 'ramp' || it.kind === 'rooftrain')) look = 'rainbow';
    else if (SMALL[it.kind]) look = themeAt(it.z);
    try { skin(mesh, it.kind, look === 'cake' ? '' : look); } catch (e) { try { console.warn('[runner-plus] skin', e); } catch (x) {} }
    if (look !== 'cake') { if (mesh.userData.naiwaCake) uncake(mesh); return; }
    cake(mesh);
  }
  function cake(mesh) {
    if (mesh.userData.naiwaCake) return;
    if (!T && !assets()) return;
    mesh.userData.naiwaCake = true;
    var g = new T.Group(); g.userData.naiwa = true; g.name = 'naiwa-cake';
    var w = 2.5, h = ROOF, len = DECK - 0.15;
    var layer = function (y0, y1, color) { var m = new T.Mesh(new T.BoxGeometry(w, y1 - y0, len), new T.MeshStandardMaterial({ color: color, roughness: 0.9 })); m.position.y = (y0 + y1) / 2; g.add(m); };
    layer(0, 1.1, '#f6c98e'); layer(1.1, 1.35, '#ff8fb1'); layer(1.35, 2.5, '#ffd9a0'); layer(2.5, 2.75, '#ff8fb1'); layer(2.75, h - 0.18, '#f6c98e');
    var top = new T.Mesh(new T.BoxGeometry(w + 0.2, 0.36, len + 0.1), new T.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.8 })); top.position.y = h - 0.05; g.add(top);
    for (var z = -len / 2 + 1.5; z < len / 2; z += 3) {
      var drip = new T.Mesh(new T.SphereGeometry(0.22, 8, 6), top.material); drip.position.set((z * 7 % 2 > 1 ? 1 : -1) * (w / 2 + 0.05), h - 0.35, z); drip.scale.y = 1.6; g.add(drip);
    }
    for (var c = -len / 2 + 3; c < len / 2; c += 6) { var cherry = new T.Mesh(new T.SphereGeometry(0.22, 10, 8), new T.MeshStandardMaterial({ color: '#ff4f6d', roughness: 0.5 })); cherry.position.set(0.85, h + 0.25, c); g.add(cherry); }
    mesh.add(g);
    V.cakes.push(mesh);
    if (V.cakes.length > 12) uncake(V.cakes[0]);
  }
  // 回收的车厢模型再给普通车厢用时，拿掉蛋糕、恢复原来零件的显示
  function uncake(mesh) {
    mesh.userData.naiwaCake = false;
    var g = mesh.getObjectByName('naiwa-cake');
    if (g) { mesh.remove(g); g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    mesh.children.forEach(function (c) { if (c.userData.naiwaVis != null) { c.visible = c.userData.naiwaVis; delete c.userData.naiwaVis; } });
    var i = V.cakes.indexOf(mesh); if (i >= 0) V.cakes.splice(i, 1);
  }

  // ---------------------------------------------------------------- 换外观：原网格换成“不画”的材质（物件本身仍可见，子物体照画），挂上新造型
  // 新造型用标准材质 + 顶点色，runner-skin 会像其他玩法物件一样换成卡通着色并加描边。
  var HIDE = null, SKIN_MAT = null, GEO = {};
  function skinMat() { return SKIN_MAT || (SKIN_MAT = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 })); }
  function outlines(mesh, on) { for (var i = 0; i < mesh.children.length; i++) if (mesh.children[i].name === 'naiwa-outline') mesh.children[i].visible = on; }
  function skin(mesh, kind, look) {
    var u = mesh.userData;
    if ((u.nwLook || '') === look) return;
    if (!T && !assets()) return;
    if (u.nwSkin) u.nwSkin.visible = false;
    var geo = look ? skinGeo(kind, look) : null;
    if (!geo) {
      if (u.nwMat) { mesh.material = u.nwMat; u.nwMat = null; }
      outlines(mesh, true);
      u.nwLook = ''; u.nwSkin = null;
      return;
    }
    var all = u.nwSkins || (u.nwSkins = {}), child = all[look];
    if (!child) { child = new T.Mesh(geo, skinMat()); child.name = 'naiwa-skin'; child.castShadow = true; child.receiveShadow = true; child.userData.naiwa = true; mesh.add(child); all[look] = child; }
    child.visible = true;
    if (!u.nwMat) u.nwMat = mesh.material;
    mesh.material = HIDE || (HIDE = new T.MeshBasicMaterial({ visible: false }));
    outlines(mesh, false);
    u.nwLook = look; u.nwSkin = child;
  }
  function skinGeo(kind, look) {
    var key = kind + ':' + look;
    if (key in GEO) return GEO[key];
    var b = SKINS[key], g = null;
    if (b) { try { var k = new Kit(); b(k); g = k.build(); } catch (e) { g = null; try { console.warn('[runner-plus] skin', key, e); } catch (x) {} } }
    return (GEO[key] = g);
  }
  // 小积木：把方块、圆柱、球、圆环拼成一个网格（一次绘制），颜色写在顶点上
  function Kit() { this.pos = []; this.nor = []; this.col = []; }
  Kit.prototype.add = function (geo, color, p, r, s) {
    var m = new T.Matrix4().compose(new T.Vector3(p[0], p[1], p[2]), new T.Quaternion().setFromEuler(new T.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0)), new T.Vector3(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1));
    var g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m);
    var a = g.attributes.position, n = g.attributes.normal, c = new T.Color(color);
    for (var i = 0; i < a.count; i++) { this.pos.push(a.getX(i), a.getY(i), a.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); this.col.push(c.r, c.g, c.b); }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  };
  Kit.prototype.box = function (w, h, d, c, x, y, z, rx, ry, rz) { return this.add(new T.BoxGeometry(w, h, d), c, [x, y, z], [rx || 0, ry || 0, rz || 0]); };
  Kit.prototype.cyl = function (rt, rb, h, c, x, y, z, rx, ry, rz, seg) { return this.add(new T.CylinderGeometry(rt, rb, h, seg || 14), c, [x, y, z], [rx || 0, ry || 0, rz || 0]); };
  Kit.prototype.ball = function (r, c, x, y, z, sx, sy, sz, seg) { return this.add(new T.SphereGeometry(r, seg || 12, seg ? Math.max(5, Math.round(seg * 0.7)) : 8), c, [x, y, z], null, [sx || 1, sy || 1, sz || 1]); };
  Kit.prototype.torus = function (R, r, c, x, y, z, rx, ry, rz, arc) { arc = arc || Math.PI * 2; return this.add(new T.TorusGeometry(R, r, 8, Math.max(3, Math.round(20 * arc / (Math.PI * 2))), arc), c, [x, y, z], [rx || 0, ry || 0, rz || 0]); };
  Kit.prototype.cone = function (r, h, c, x, y, z, rx, ry, rz) { return this.add(new T.ConeGeometry(r, h, 12), c, [x, y, z], [rx || 0, ry || 0, rz || 0]); };
  Kit.prototype.poly = function (pts, color, out) {   // 三角形或四边形；out 是朝外的方向，用来定正反面
    var v = pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); });
    var n = new T.Vector3().subVectors(v[1], v[0]).cross(new T.Vector3().subVectors(v[2], v[0])).normalize();
    if (out && n.dot(new T.Vector3(out[0], out[1], out[2])) < 0) { v.reverse(); n.negate(); }
    var tri = v.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3], c = new T.Color(color), self = this;
    tri.forEach(function (i) { self.pos.push(v[i].x, v[i].y, v[i].z); self.nor.push(n.x, n.y, n.z); self.col.push(c.r, c.g, c.b); });
    return this;
  };
  Kit.prototype.build = function () {
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  };
  // 造型都放在原来的碰撞盒里：小栏杆 宽 2.25 高 1.15（跳过）；横杆 宽 2.3、1.3～3.3 米挡着（滑过，下沿要看得出来）；箱子 宽 2.15 高 2.6 深 2（换道）
  var RED = '#ef5a4a', CREAM = '#fff6ea', WOOD = '#b98a5a', WOOD_D = '#8a5f3c', ROPE = '#ecd6a8', LEAF = '#6fbf73', LEAF_D = '#4f9e62';
  function stripes(k, n, w, h, d, y, z, a, b) { for (var i = 0; i < n; i++) k.box(w / n, h, d, i % 2 ? b : a, -w / 2 + w / n * (i + 0.5), y, z); }
  function chevron(k, y, z) { k.box(0.56, 0.15, 0.05, '#2f5b4e', -0.19, y, z, 0, 0, -0.62); k.box(0.56, 0.15, 0.05, '#2f5b4e', 0.19, y, z, 0, 0, 0.62); }
  function ring(k, R, r, x, y, z) { for (var i = 0; i < 8; i++) k.torus(R, r, i % 2 ? CREAM : RED, x, y, z, 0, 0, i * Math.PI / 4, Math.PI / 4); }
  function crateBox(k, w, h, d, x, y, z, c, e) {
    k.box(w, h, d, c, x, y + h / 2, z);
    [-1, 1].forEach(function (s) {
      var f = z + s * (d / 2 + 0.02);
      k.box(w + 0.04, 0.14, 0.06, e, x, y + 0.07, f); k.box(w + 0.04, 0.14, 0.06, e, x, y + h - 0.07, f);
      k.box(0.14, h, 0.06, e, x - w / 2 + 0.07, y + h / 2, f); k.box(0.14, h, 0.06, e, x + w / 2 - 0.07, y + h / 2, f);
      k.box(0.12, Math.hypot(w, h) - 0.35, 0.05, e, x, y + h / 2, f + s * 0.01, 0, 0, Math.atan2(h, w) * (s > 0 ? 1 : -1));
    });
  }
  function onCap(k, x, z, R, H, y0, r, c) { var q = 1 - (x * x + z * z) / (R * R); if (q > 0.02) k.ball(r, c, x, y0 + H * Math.sqrt(q), z, 1, 0.55, 1, 8); }
  var RAINBOW = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'];
  var SKINS = {
    // 小镇：红白路障 / 限高杆 / 绿色邮筒
    'fence:town': function (k) {
      [-0.98, 0.98].forEach(function (x) {
        k.box(0.13, 1.0, 0.12, '#3f4a52', x, 0.5, -0.17, 0.3, 0, 0); k.box(0.13, 1.0, 0.12, '#3f4a52', x, 0.5, 0.17, -0.3, 0, 0);
        k.ball(0.12, '#ffcf3f', x, 1.04, 0);
      });
      stripes(k, 6, 2.2, 0.36, 0.1, 0.78, 0, RED, CREAM);
      stripes(k, 6, 2.2, 0.18, 0.1, 0.38, 0, CREAM, RED);
    },
    'bar:town': function (k) {
      [-1.08, 1.08].forEach(function (x) {
        for (var i = 0; i < 6; i++) k.cyl(0.11, 0.11, 0.55, i % 2 ? CREAM : RED, x, 0.275 + i * 0.55, 0);
        k.ball(0.15, '#ffcf3f', x, 3.36, 0);
      });
      stripes(k, 7, 2.1, 0.34, 0.24, 1.5, 0, RED, CREAM);
      k.box(1.95, 1.18, 0.12, '#ffe9a8', 0, 2.42, 0.02);
      k.box(2.06, 0.1, 0.16, '#c98b2a', 0, 3.04, 0.02); k.box(2.06, 0.1, 0.16, '#c98b2a', 0, 1.8, 0.02);
      chevron(k, 2.62, -0.07); chevron(k, 2.2, -0.07);
    },
    'crate:town': function (k) {
      k.cyl(0.9, 0.96, 0.26, '#3b5a44', 0, 0.13, 0, 0, 0, 0, 18);
      k.cyl(0.82, 0.84, 1.78, '#3fa05f', 0, 1.15, 0, 0, 0, 0, 18);
      k.cyl(0.85, 0.85, 0.16, '#ffd24a', 0, 1.52, 0, 0, 0, 0, 18);
      k.ball(0.82, '#3fa05f', 0, 2.03, 0, 1, 0.55, 1, 18);
      k.box(0.86, 0.13, 0.12, '#22332a', 0, 1.84, -0.79);
      k.box(0.6, 0.42, 0.06, CREAM, 0, 1.08, -0.83);
      k.box(0.6, 0.06, 0.04, RED, 0, 1.08, -0.865, 0, 0, 0.5); k.box(0.6, 0.06, 0.04, RED, 0, 1.08, -0.865, 0, 0, -0.5);
      k.ball(0.13, '#ffd24a', 0, 2.5, 0);
    },
    // 码头：救生圈栏杆 / 挂渔网的木梁 / 一摞木箱
    'fence:harbor': function (k) {
      [-1.02, 1.02].forEach(function (x) { k.cyl(0.1, 0.12, 1.02, '#9a6b45', x, 0.51, 0); k.ball(0.13, '#f3e3c1', x, 1.04, 0); });
      k.box(2.1, 0.14, 0.16, WOOD, 0, 0.92, 0.06);
      ring(k, 0.4, 0.13, -0.52, 0.55, -0.1); ring(k, 0.4, 0.13, 0.52, 0.55, -0.1);
    },
    'bar:harbor': function (k) {
      [-1.1, 1.1].forEach(function (x) { k.cyl(0.13, 0.16, 3.36, '#9a6b45', x, 1.68, 0); });
      k.box(2.5, 0.26, 0.28, WOOD, 0, 3.2, 0);
      for (var x = -0.9; x <= 0.91; x += 0.3) k.box(0.05, 1.7, 0.05, ROPE, x, 2.25, -0.05);
      for (var y = 1.48; y <= 3.05; y += 0.31) k.box(2.0, 0.05, 0.05, ROPE, 0, y, -0.05);
      for (var f = 0; f < 4; f++) k.ball(0.14, f % 2 ? '#ff9f43' : CREAM, -0.75 + f * 0.5, 1.45, -0.08);
      ring(k, 0.42, 0.12, 0, 2.35, -0.14);
    },
    'crate:harbor': function (k) {
      crateBox(k, 2.0, 1.45, 1.85, 0, 0, 0, '#c8915a', '#8a5a32');
      crateBox(k, 1.3, 1.02, 1.28, -0.25, 1.45, 0.1, '#ddb070', '#94633a');
      k.torus(0.3, 0.08, ROPE, 0.58, 1.52, 0.35, Math.PI / 2); k.torus(0.18, 0.08, ROPE, 0.58, 1.6, 0.35, Math.PI / 2);
    },
    // 森林：一排树桩 / 横着的大树枝和叶子 / 红色大蘑菇
    'fence:forest': function (k) {
      [[-0.74, 0.9, 0.38], [0, 1.06, 0.42], [0.74, 0.8, 0.37]].forEach(function (s) {
        k.cyl(s[2] * 0.9, s[2], s[1], WOOD_D, s[0], s[1] / 2, 0);
        k.cyl(s[2] * 0.82, s[2] * 0.82, 0.05, '#e8c995', s[0], s[1] + 0.005, 0);
        k.cyl(s[2] * 0.4, s[2] * 0.4, 0.06, '#c9a26e', s[0], s[1] + 0.01, 0);
      });
      k.ball(0.26, LEAF, -0.36, 0.12, -0.32, 1, 0.6, 1); k.ball(0.22, LEAF_D, 0.42, 0.1, -0.34, 1, 0.6, 1);
      k.cyl(0.04, 0.05, 0.2, CREAM, 0.38, 0.2, -0.4); k.ball(0.12, '#ff7b6b', 0.38, 0.32, -0.4, 1, 0.6, 1);
    },
    'bar:forest': function (k) {
      [-1.1, 1.1].forEach(function (x) { k.cyl(0.19, 0.26, 3.36, '#7d5636', x, 1.68, 0); });
      k.cyl(0.25, 0.25, 2.5, WOOD_D, 0, 1.6, 0, 0, 0, Math.PI / 2);
      for (var i = 0; i < 6; i++) k.ball(0.5, i % 2 ? LEAF_D : LEAF, -0.95 + i * 0.38, 2.2 + (i % 3) * 0.2, 0, 1, 0.82, 0.8);
      for (var j = 0; j < 4; j++) k.ball(0.44, j % 2 ? LEAF : '#8fd18a', -0.6 + j * 0.4, 2.85, 0.05, 1, 0.75, 0.8);
      [[-0.55, 2.0], [0.2, 2.6], [0.75, 2.15], [-0.15, 2.95]].forEach(function (f) { k.ball(0.1, '#ffb3c7', f[0], f[1], -0.42); });
    },
    'crate:forest': function (k) {
      k.cyl(0.5, 0.62, 1.5, '#f6ead0', 0, 0.75, 0, 0, 0, 0, 16);
      k.cyl(0.98, 0.98, 0.08, '#f1dcbc', 0, 1.62, 0, 0, 0, 0, 20);
      k.ball(1.06, '#e2574c', 0, 1.66, 0, 1, 0.64, 1, 20);
      [[0.45, -0.5], [-0.5, -0.45], [0, 0.02], [0.66, 0.3], [-0.62, 0.36], [0.12, 0.62], [0.05, -0.8]].forEach(function (s) { onCap(k, s[0], s[1], 1.06, 0.68, 1.66, 0.17, CREAM); });
      k.ball(0.3, LEAF, -0.55, 0.1, -0.45, 1, 0.5, 1); k.ball(0.25, LEAF_D, 0.6, 0.08, -0.4, 1, 0.5, 1);
    },
    // 0.10.208 糖果乐园：软糖一排 + 拐杖糖桩 / 拐杖糖拱门挂棒棒糖 / 礼物盒一摞
    'fence:candy': function (k) {
      [-1.02, 1.02].forEach(function (x) { for (var i = 0; i < 4; i++) k.cyl(0.11, 0.11, 0.26, i % 2 ? CREAM : '#ff5d8f', x, 0.13 + i * 0.26, 0); k.torus(0.18, 0.11, i % 2 ? CREAM : '#ff5d8f', x - 0.18, 1.06, 0, 0, 0, 0, Math.PI); });
      ['#ff7aa8', '#8fe3cf', '#ffd166', '#c9a7ff', '#7cc6f0'].forEach(function (c, i) { k.ball(0.27, c, -0.72 + i * 0.36, 0.3, 0, 1, 1.05, 1, 12); k.ball(0.07, '#ffffff', -0.78 + i * 0.36, 0.45, -0.22, 1, 1, 1, 6); });
      k.box(2.0, 0.12, 0.2, '#fff6ea', 0, 0.82, 0.02); [-0.6, 0, 0.6].forEach(function (x, i) { k.ball(0.17, ['#ff5d8f', '#ffd166', '#8fe3cf'][i], x, 0.98, 0, 1, 1, 1, 10); });
    },
    'bar:candy': function (k) {
      [-1.1, 1.1].forEach(function (x) { for (var i = 0; i < 7; i++) k.cyl(0.14, 0.14, 0.48, i % 2 ? CREAM : '#ff5d8f', x, 0.24 + i * 0.48, 0); });
      for (var j = 0; j < 9; j++) k.box(0.25, 0.32, 0.3, j % 2 ? CREAM : '#ff5d8f', -1.0 + j * 0.25, 3.12, 0);
      k.cyl(0.04, 0.04, 0.8, CREAM, 0, 2.5, -0.05); k.cyl(0.62, 0.62, 0.14, '#ffd166', 0, 1.86, -0.05, Math.PI / 2, 0, 0, 22);
      for (var r = 0; r < 3; r++) k.torus(0.48 - r * 0.15, 0.045, r % 2 ? '#ff5d8f' : '#8fe3cf', 0, 1.86, -0.13, 0, 0, r, Math.PI * 1.6);
      [-0.62, 0.62].forEach(function (x) { k.ball(0.16, '#c9a7ff', x, 2.75, -0.05); });
    },
    'crate:candy': function (k) {
      var gift = function (w, h, d, y, c, rb) { k.box(w, h, d, c, 0, y + h / 2, 0); k.box(0.22, h + 0.02, d + 0.02, rb, 0, y + h / 2, 0); k.box(w + 0.02, h + 0.02, 0.22, rb, 0, y + h / 2, 0); };
      gift(2.05, 1.4, 1.9, 0, '#ff8fc7', '#fff6ea'); gift(1.45, 1.0, 1.35, 1.4, '#8fe3cf', '#ff5d8f');
      k.torus(0.28, 0.09, '#ff5d8f', -0.24, 2.6, 0, 0, 0, 0.5); k.torus(0.28, 0.09, '#ff5d8f', 0.24, 2.6, 0, 0, 0, -0.5); k.ball(0.13, '#ff5d8f', 0, 2.52, 0);
      [[-0.62, 0.55], [0.6, 0.95], [-0.2, 1.15]].forEach(function (p) { k.ball(0.1, '#ffd166', p[0], p[1], -0.96, 1, 1, 0.5, 8); });
    },
    // 0.10.208 焦糖沙丘：一排圆仙人掌 / 木头路牌挂小灯 / 一摞陶罐
    'fence:desert': function (k) {
      [[-0.72, 0.95], [0, 1.1], [0.72, 0.9]].forEach(function (p, i) {
        k.ball(0.38, i === 1 ? '#5fae6a' : '#6dbb72', p[0], p[1] * 0.5, 0, 1, p[1] * 1.25, 1, 14);
        for (var r = 0; r < 4; r++) k.box(0.03, p[1] * 0.85, 0.03, '#3f8a4f', p[0] + Math.cos(r * 1.57) * 0.37, p[1] * 0.5, Math.sin(r * 1.57) * 0.37);
        k.ball(0.11, i === 1 ? '#ff6f91' : '#ffd166', p[0], p[1] + 0.02, 0, 1, 0.7, 1, 8);
      });
      k.box(2.2, 0.16, 1.0, '#e8c48a', 0, 0.04, 0);
    },
    'bar:desert': function (k) {
      [-1.1, 1.1].forEach(function (x) { k.cyl(0.14, 0.17, 3.36, '#9a6b45', x, 1.68, 0); k.cone(0.2, 0.3, '#e8674a', x, 3.5, 0); });
      k.box(2.5, 0.22, 0.24, WOOD_D, 0, 3.18, 0);
      k.box(2.0, 0.92, 0.12, '#f3c27a', 0, 2.42, -0.02); k.box(2.1, 0.08, 0.14, '#b97a3a', 0, 2.9, -0.02); k.box(2.1, 0.08, 0.14, '#b97a3a', 0, 1.94, -0.02);
      for (var i = 0; i < 3; i++) { k.ball(0.18, '#ffffff', -0.6 + i * 0.6, 2.42, -0.1, 1, 1, 0.5, 8); k.ball(0.08, '#e8674a', -0.6 + i * 0.6, 2.42, -0.18, 1, 1, 0.5, 6); }
      [-0.8, -0.27, 0.27, 0.8].forEach(function (x, i) { k.cyl(0.015, 0.015, 0.36, '#3d2b1f', x, 1.72, 0); k.ball(0.14, i % 2 ? '#ffd166' : '#ff9f43', x, 1.48, 0, 1, 1.2, 1, 8); });
    },
    'crate:desert': function (k) {
      k.cyl(0.78, 0.6, 1.25, '#d27a45', -0.3, 0.62, 0.1, 0, 0, 0, 16); k.cyl(0.42, 0.78, 0.25, '#d27a45', -0.3, 1.37, 0.1, 0, 0, 0, 16); k.torus(0.36, 0.08, '#b0582c', -0.3, 1.5, 0.1, Math.PI / 2);
      k.box(1.5, 0.14, 0.04, '#fff1d6', -0.3, 0.7, -0.68);
      k.cyl(0.55, 0.45, 0.95, '#e6a25c', 0.5, 0.48, -0.2, 0, 0, 0, 14); k.cyl(0.3, 0.55, 0.2, '#e6a25c', 0.5, 1.05, -0.2, 0, 0, 0, 14);
      k.cyl(0.62, 0.48, 1.0, '#c9693c', 0.05, 2.0, 0.05, 0, 0, 0, 16); k.cyl(0.36, 0.62, 0.2, '#c9693c', 0.05, 2.6, 0.05, 0, 0, 0, 16); k.torus(0.3, 0.07, '#9e4f2a', 0.05, 2.7, 0.05, Math.PI / 2);
      k.box(1.2, 0.12, 0.04, '#7fd1c2', 0.05, 2.05, -0.58);
    },
    // 0.10.208 奶昔雪原：雪堆一排 / 冰梁挂冰锥 / 雪人
    'fence:snow': function (k) {
      [[-0.75, 0.62], [0, 0.78], [0.75, 0.58]].forEach(function (p) { k.ball(0.55, '#ffffff', p[0], p[1] * 0.55, 0, 1, p[1] * 1.45, 0.9, 14); });
      k.box(2.2, 0.3, 0.9, '#f4fbff', 0, 0.15, 0);
      [[-0.3, 0.95], [0.42, 0.9]].forEach(function (p) { k.ball(0.17, '#ffffff', p[0], p[1], -0.12); });
      k.cyl(0.03, 0.03, 0.5, '#7d5636', 0.95, 0.8, 0, 0, 0, -0.4); k.cyl(0.02, 0.02, 0.22, '#7d5636', 1.02, 0.98, 0, 0, 0, 0.6);
      [-0.55, 0.15, 0.7].forEach(function (x, i) { k.ball(0.06, ['#ff6f91', '#7cc6f0', '#ffd166'][i], x, 0.18, -0.46, 1, 1, 1, 6); });
    },
    'bar:snow': function (k) {
      [-1.1, 1.1].forEach(function (x) { k.cyl(0.17, 0.2, 3.36, '#8a6a52', x, 1.68, 0); k.ball(0.32, '#ffffff', x, 3.42, 0, 1, 0.6, 1); });
      k.box(2.6, 0.42, 0.42, '#bfe6ff', 0, 3.1, 0); k.box(2.7, 0.18, 0.5, '#ffffff', 0, 3.38, 0);
      for (var i = 0; i < 9; i++) { var x = -1.0 + i * 0.25, h = 0.55 + (i * 37 % 5) * 0.14; k.cone(0.08 + (i % 2) * 0.03, h, i % 3 ? '#d9f1ff' : '#a9dcfb', x, 2.89 - h / 2, 0, Math.PI, 0, 0); }
      for (var j = 0; j < 6; j++) k.ball(0.07, '#ffffff', -0.9 + j * 0.36, 1.58 + (j % 2) * 0.12, -0.12);
      k.box(2.0, 0.05, 0.05, '#7cc6f0', 0, 1.5, -0.1);
    },
    'crate:snow': function (k) {
      k.ball(0.95, '#ffffff', 0, 0.85, 0, 1, 0.92, 1, 18); k.ball(0.66, '#ffffff', 0, 2.0, 0, 1, 1, 1, 16);
      k.cyl(0.62, 0.62, 0.16, '#e65a5a', 0, 1.6, 0, 0, 0, 0, 18); k.box(0.22, 0.6, 0.12, '#e65a5a', 0.38, 1.3, -0.55, -0.2, 0, 0.1);
      k.cyl(0.46, 0.5, 0.1, '#3a3f52', 0, 2.58, 0, 0, 0, 0, 16); k.cyl(0.32, 0.34, 0.42, '#3a3f52', 0, 2.82, 0, 0, 0, 0, 16);
      [-0.22, 0.22].forEach(function (x) { k.ball(0.075, '#1b1b22', x, 2.12, -0.6); });
      k.cone(0.09, 0.5, '#ff9f43', 0, 1.98, -0.8, -Math.PI / 2, 0, 0);
      [1.02, 0.78, 0.52].forEach(function (y) { k.ball(0.07, '#1b1b22', 0, y, -0.9); });
      [-1, 1].forEach(function (s) { k.cyl(0.035, 0.035, 0.9, '#7d5636', s * 0.85, 1.85, 0, 0, 0, s * 0.9); });
    },
    // 彩虹桥：坡道（24 米、升到 3.65 米）和桥面（24 米一节），顶上六色彩虹，两边白云
    'ramp:rainbow': function (k) {
      var w = 2.6, L = DECK / 2, n = RAINBOW.length, sw = w / n, ang = Math.atan2(ROOF, DECK);
      for (var i = 0; i < n; i++) { var x0 = -w / 2 + i * sw, x1 = x0 + sw; k.poly([[x0, 0.03, -L], [x1, 0.03, -L], [x1, ROOF + 0.03, L], [x0, ROOF + 0.03, L]], RAINBOW[i], [0, 1, 0]); }
      k.poly([[-w / 2, 0, -L], [-w / 2, ROOF, L], [-w / 2, 0, L]], '#fff4e2', [-1, 0, 0]);
      k.poly([[w / 2, 0, -L], [w / 2, ROOF, L], [w / 2, 0, L]], '#fff4e2', [1, 0, 0]);
      k.poly([[-w / 2, 0, L], [w / 2, 0, L], [w / 2, ROOF, L], [-w / 2, ROOF, L]], '#fff4e2', [0, 0, 1]);
      [-1, 1].forEach(function (s) { k.box(0.16, 0.16, Math.hypot(DECK, ROOF), '#ffffff', s * (w / 2 - 0.02), ROOF / 2 + 0.1, 0, -ang, 0, 0); });
      for (var z = -L + 6; z < L; z += 4.5) { var hh = ROOF * (z + L) / DECK; [-1, 1].forEach(function (s) { k.ball(0.55, '#ffffff', s * (w / 2 + 0.02), Math.min(hh * 0.5, 0.55), z, 1, 0.8, 1.2, 10); }); }
    },
    'rooftrain:rainbow': function (k) {
      var w = 2.6, L = DECK / 2, n = RAINBOW.length, sw = w / n;
      k.box(w, ROOF - 0.05, DECK - 0.1, '#fff4e2', 0, (ROOF - 0.05) / 2, 0);
      for (var i = 0; i < n; i++) k.box(sw, 0.08, DECK - 0.1, RAINBOW[i], -w / 2 + sw * (i + 0.5), ROOF - 0.02, 0);
      [-1, 1].forEach(function (s) {
        k.box(0.16, 0.16, DECK - 0.1, '#ffffff', s * (w / 2 - 0.02), ROOF + 0.06, 0);
        k.box(0.04, 0.32, DECK - 0.4, '#ffd6e7', s * (w / 2 + 0.01), 2.4, 0);
        for (var z = -L + 2; z < L; z += 4) k.ball(0.7, '#ffffff', s * (w / 2 + 0.04), 0.45, z, 1, 0.8, 1.25, 10);
      });
    }
  };
  var hooked = false;
  function hookRender() {
    if (hooked || !assets() || !A.renderer) return;
    hooked = true;
    var r = A.renderer, orig = r.render;
    r.render = function (scene, camera) {
      var live = false;
      try {
        // 0.10.142 修：只在跑酷界面打开时画（以前跑完回到小窝，助跑宠物还会跟在奶蛙旁边）
        if (inst && A.model && topOf(A.model) === scene && runnerOn()) { live = true; frame(scene, camera); }
        else if (V.group && V.group.parent === scene) V.group.visible = false;
      } catch (e) { try { console.warn('[runner-plus]', e); } catch (x) {} }
      var out = orig.apply(this, arguments);
      if (live && cover.on) gpuSync();        // 0.10.162：过渡页盖着时，每帧等显卡真画完（见 gpuSync）
      return out;
    };
  }
  var runnerEl = null;
  function runnerOn() {
    if (!runnerEl || !runnerEl.isConnected) runnerEl = document.querySelector('.runner-ui');
    return !!(runnerEl && !runnerEl.hidden);
  }
  function topOf(o) { while (o && o.parent) o = o.parent; return o; }
  // 0.10.177：把这一帧的运动状态交给典藏礼装（astral.js）。都是世界单位：前进速度、横向速度（换道时 x 的变化）、竖直速度；
  //   屁屁火箭飞着时算离地，竖直速度取抬升高度的变化。礼装只用这几个数驱动几根弹簧，衣服变形全在显卡里做。
  function coutureFrame(dt, camera) {
    var NC = window.NaiwaCouture;
    if (!NC || !NC.runnerFrame || !A.model) return;
    var x = inst.x || 0, lift = V.lift || 0;
    var lv = V.cxAt != null && dt > 0 ? (x - V.cxAt) / dt : 0, fv = V.cLift != null && dt > 0 ? (lift - V.cLift) / dt : 0;
    V.cxAt = x; V.cLift = lift;
    var flying = lift > 0.3, air = !!inst.airborne || flying;
    NC.runnerFrame({
      dt: dt, T: T, model: A.model, cam: camera, reduced: reduced(),
      motion: {
        isRunning: !inst.dead && !inst.paused && (inst.speed || 0) > 0.5,
        forwardSpeed: inst.dead || inst.paused ? 0 : inst.speed || 0,
        lateralVelocity: Math.abs(lv) > 80 ? 0 : lv,
        verticalVelocity: inst.airborne ? inst.verticalSpeed || 0 : flying ? fv : 0,
        isGrounded: !air
      }
    });
  }
  function frame(scene, camera) {
    var now = performance.now() / 1000, dt = Math.min(0.05, now - (V.last || now)); V.last = now; V.t += dt;
    if (V.scene !== scene || !V.group || V.group.parent !== scene) { V.scene = scene; V.group = new T.Group(); V.group.name = 'naiwa-runner-plus'; scene.add(V.group); V.pet = null; V.petId = ''; V.shield = null; }
    V.group.visible = true;
    V.frames = (V.frames | 0) + 1;
    poolReady();
    var p = inst.powers || [], body = A.model.parent;
    for (var i = V.pickups.length - 1; i >= 0; i--) {
      var g = V.pickups[i];
      if (!g.parent && V.t > 2) { V.pickups.splice(i, 1); continue; }
      g.children.forEach(function (c) { if (!c.userData.naiwa) c.visible = false; });
    }
    // 蛋糕长廊：藏起原来的车厢零件，只留蛋糕
    for (var ci = 0; ci < V.cakes.length; ci++) V.cakes[ci].children.forEach(function (c) { if (!c.userData.naiwa) { if (c.userData.naiwaVis == null) c.userData.naiwaVis = c.visible; c.visible = false; } });
    if (!V.shield) scene.traverse(function (o) { if (!V.shield && o.isMesh && o.geometry && o.geometry.parameters && Math.abs((o.geometry.parameters.radius || 0) - 1.7) < 1e-3 && o.material && o.material.transparent) V.shield = o; });
    if (V.shield && !V.shield.userData.naiwa) {
      V.shield.userData.naiwa = true;
      V.shield.material.color.set('#fff0f6'); V.shield.material.opacity = 0.14;
      var rim = sprite('glow', 3.6, { add: true, opacity: 0.3 }); rim.name = 'naiwa-bubble'; V.shield.add(rim);
    }
    if (V.shield) { var rim2 = V.shield.getObjectByName('naiwa-bubble'); if (rim2) rim2.material.opacity = p[1] > 0 ? 0.22 + 0.1 * Math.sin(V.t * 6) : 0.12; }
    if (body) {
      V.size += ((p[5] > 0 ? 1.35 : 1) - V.size) * Math.min(1, dt * 6);
      if (Math.abs(V.size - 1) > 0.01 && Math.abs(body.scale.x - 1) < 1e-6) body.scale.multiplyScalar(V.size);
    }
    flyFrame(dt, body, camera, p);       // 0.10.162 屁屁火箭（原来这里是抬高 3.4 米 + 一张背包贴图）
    coutureFrame(dt, camera);            // 0.10.177 典藏礼装跟着跑跳（斗篷扬起、换道甩摆、落地回弹、星尘脚印）
    var bp = body ? body.getWorldPosition(V.tmp || (V.tmp = new T.Vector3())) : null;
    if (V.hit) { if (bp) hitFx(V.hit, bp); V.hit = null; }
    flingFrame(dt);
    poolFrame(dt);
    if (bp) {
      V.emit = (V.emit || 0) + dt;
      if (V.emit > 0.05) {
        V.emit = 0;
        if (p[2] > 0) puff(run && run.teaDash ? 'teapuff' : 'puff', bp, 0.55 + Math.random() * 0.3, { x: (Math.random() - 0.5) * 0.5, y: 0.7 + Math.random() * 0.4, z: -0.5, vz: -3.5, vy: 1.2, vx: (Math.random() - 0.5) * 1.5, grow: 1.1, life: 0.38, opacity: 0.85 });
        if (p[3] > 0 && Math.random() < 0.7) puff('prop-3', bp, 0.45, { x: (Math.random() - 0.5) * 6, y: 6 + Math.random() * 2, z: 6 + Math.random() * 10, vy: -7, vz: -10, life: 1.1 });
        if (p[0] > 0 && Math.random() < 0.4) puff('glow', bp, 0.5, { x: Math.cos(V.t * 7) * 1.3, y: 1.3 + Math.sin(V.t * 5) * 0.3, z: Math.sin(V.t * 7) * 1.3, life: 0.4, add: true });
      }
      if (V.boing) { V.boing = 0; for (var b = 0; b < 6; b++) puff('glow', bp, 0.6, { x: Math.cos(b) * 0.8, y: 0.1, z: Math.sin(b) * 0.8, vy: 2.5, vx: Math.cos(b) * 2, life: 0.5, add: true }); }
    }
    for (var f = V.fx.length - 1; f >= 0; f--) {
      var e = V.fx[f]; e.age += dt;
      var k = e.age / e.life;
      if (k >= 1 || V.cleanup) { V.group.remove(e.s); e.s.material.dispose(); V.fx.splice(f, 1); continue; }
      e.s.position.x += e.vx * dt; e.s.position.y += e.vy * dt; e.s.position.z += e.vz * dt;
      var sc = e.size * (1 + (e.grow || 0) * k); e.s.scale.set(sc, sc, 1);
      e.s.material.opacity = (e.opacity == null ? 1 : e.opacity) * (1 - k * k);
    }
    V.cleanup = false;
    petFrame(bp, dt);
    // runnerwip
    if (!routeHooked) seeRoute(scene);
    routesFrame(scene);
    gateFrame();
    terFrame(dt);
    birdFrame(dt, bp);
    windFrame(dt);
  }

  // ---------------------------------------------------------------- 连续换景：每段路显示它所在位置的地图（运行包已把三张图的路段都建好）
  function routesFrame(scene) {
    if (!sched) return;
    var list = V.routes;
    if (!list || V.routesScene !== scene || V.routesN !== scene.children.length) {
      list = V.routes = []; V.routesScene = scene; V.routesN = scene.children.length;
      for (var i = 0; i < scene.children.length; i++) { var c = scene.children[i], m = /^route-(\w+)-(\d+)$/.exec(c.name || ''); if (m) list.push({ g: c, map: m[1], n: +m[2] }); }
    }
    var d = inst.distance || 0;
    for (var j = 0; j < list.length; j++) {
      var r = list[j], z = segZ(r.n, d), on = mapAt(d + z + 12) === r.map;
      if (r.g.visible !== on) r.g.visible = on;
      if (on) r.g.position.z = z;
    }
  }
  // 换图处的欢迎拱门（拱顶约 11 米高，在列车、镜头和彩旗上面；脚在路外两侧）。放在换图点前 6 米，避开每段路起点挂的彩旗/灯笼
  var GATE = { town: ['#ffb35c', '#fff3d6', '#c2742c'], harbor: ['#4fa3e3', '#ffffff', '#2f6f9f'], forest: ['#6fbf73', '#ffe08a', '#3f7f4f'],
    candy: ['#ff8fc7', '#fff0f7', '#c2508a'], desert: ['#f0a24e', '#fff1d6', '#a8622a'], snow: ['#7cc6f0', '#ffffff', '#3f7fae'] };
  function gateMesh(map) {
    V.gates = V.gates || {};
    var g = V.gates[map];
    if (g && g.parent === V.group) return g;
    var col = GATE[map] || GATE.town, R = 10.6, k = new Kit();
    for (var i = 0; i < 12; i++) k.torus(R, 0.42, i % 2 ? col[1] : col[0], 0, 0, 0, 0, 0, i * Math.PI / 12, Math.PI / 12);
    [-R, R].forEach(function (x) { k.cyl(0.75, 0.9, 0.5, col[2], x, 0.25, 0); });
    if (map === 'forest') for (var f = 1; f < 12; f += 2) { var a = f * Math.PI / 12; k.ball(0.35, '#ffb3c7', Math.cos(a) * R, Math.sin(a) * R, -0.3, 1, 1, 1, 8); }
    if (map === 'harbor') for (var h = 1; h < 12; h += 3) { var b = h * Math.PI / 12; k.ball(0.32, '#ff9f43', Math.cos(b) * R, Math.sin(b) * R - 0.45, -0.2, 1, 1, 1, 8); }
    if (map === 'candy') for (var cd = 1; cd < 12; cd += 2) { var ca = cd * Math.PI / 12; k.ball(0.36, ['#ffd166', '#8fe3cf', '#c9a7ff'][cd % 3], Math.cos(ca) * R, Math.sin(ca) * R - 0.5, -0.3, 1, 1, 1, 8); k.cyl(0.05, 0.05, 0.5, '#fff6ea', Math.cos(ca) * R, Math.sin(ca) * R - 0.95, -0.3); }
    if (map === 'snow') for (var sn = 0; sn < 12; sn++) { var sa = (sn + 0.5) * Math.PI / 12; k.ball(0.48, '#ffffff', Math.cos(sa) * R, Math.sin(sa) * R + 0.32, 0, 1, 0.55, 1.1, 8); if (sn % 3 === 1) k.cone(0.14, 0.9, '#bfe6ff', Math.cos(sa) * R, Math.sin(sa) * R - 0.75, -0.2, Math.PI, 0, 0); }
    if (map === 'desert') for (var ds = 1; ds < 12; ds += 2) { var da = ds * Math.PI / 12; k.ball(0.3, ds % 4 === 1 ? '#e8674a' : '#ffd27a', Math.cos(da) * R, Math.sin(da) * R - 0.45, -0.3, 1, 1.3, 1, 8); }
    if (map === 'town') for (var t = 1; t < 12; t += 2) { var c = t * Math.PI / 12; k.ball(0.28, ['#ff8ca0', '#8fd88c', '#78c4f0'][t % 3], Math.cos(c) * R, Math.sin(c) * R - 0.5, -0.3, 1, 1, 1, 8); }
    // 招牌立在拱顶上（两根小柱子），比彩旗高
    k.cyl(0.12, 0.12, 1.2, col[2], -2.4, R + 0.8, 0); k.cyl(0.12, 0.12, 1.2, col[2], 2.4, R + 0.8, 0);
    g = new T.Group(); g.name = 'naiwa-gate-' + map;
    var arch = new T.Mesh(k.build(), skinMat()); arch.castShadow = false; g.add(arch);
    var sign = new T.Mesh(new T.PlaneGeometry(8.4, 2.1), new T.MeshBasicMaterial({ map: signTex(map, col), transparent: true, depthWrite: false, side: T.DoubleSide, fog: true }));
    sign.position.set(0, R + 2.4, -0.3); sign.rotation.y = Math.PI;
    g.add(sign);
    V.group.add(g); V.gates[map] = g;
    return g;
  }
  function signTex(map, col) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 128;    // 2 的幂，WebGL1 不用缩放
    var x = c.getContext('2d'), r = 38;
    x.fillStyle = col[1]; x.strokeStyle = '#3d2b1f'; x.lineWidth = 10;
    x.beginPath(); x.moveTo(r + 6, 6); x.arcTo(506, 6, 506, 122, r); x.arcTo(506, 122, 6, 122, r); x.arcTo(6, 122, 6, 6, r); x.arcTo(6, 6, 506, 6, r); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = col[0]; [64, 448].forEach(function (cx) { x.beginPath(); x.arc(cx, 64, 17, 0, Math.PI * 2); x.fill(); });
    x.fillStyle = '#3d2b1f'; x.font = '900 62px "PingFang SC","Microsoft YaHei",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(MAP_NAME[map] || '', 256, 68);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function gateFrame() {
    var d = inst.distance || 0, z = null, want = '';
    if (sched) {
      grow(d + 330);
      for (var i = 0; i < sched.bounds.length; i++) { var dz = sched.bounds[i] - d; if (dz > -30 && dz < 330) { z = dz; want = sched.maps[i + 1]; break; } if (dz >= 330) break; }
    }
    if (V.gates) for (var m in V.gates) if (V.gates[m].parent === V.group) V.gates[m].visible = false;
    if (!want) return;
    var g = gateMesh(want); g.visible = true; g.position.set(0, 0, z - 6);
  }

  // ---------------------------------------------------------------- 小鸟（画面）：圆滚滚的小偷鸟，戴黑眼罩，朝奶蛙飞
  function birdModel() {
    var root = new T.Group(); root.name = 'naiwa-bird';
    var k = new Kit();
    k.ball(0.55, '#4b5fa8', 0, 0, 0, 1, 0.92, 1.1, 14);
    k.ball(0.42, '#fff3dc', 0, -0.14, -0.3, 1, 0.85, 0.7, 12);
    k.box(0.92, 0.2, 0.34, '#26262f', 0, 0.18, -0.36);
    [-0.2, 0.2].forEach(function (x) { k.ball(0.11, '#ffffff', x, 0.2, -0.53, 1, 1, 1, 8); k.ball(0.055, '#1b1b22', x, 0.2, -0.63, 1, 1, 1, 6); });
    k.cone(0.13, 0.34, '#ffb13b', 0, 0.0, -0.7, -Math.PI / 2, 0, 0);
    k.box(0.36, 0.08, 0.42, '#3a4a86', 0, 0.12, 0.62, -0.45, 0, 0);
    k.ball(0.14, '#4b5fa8', 0, 0.55, -0.05, 1, 1.3, 1, 8);
    [-0.18, 0.18].forEach(function (x) { k.cyl(0.035, 0.035, 0.22, '#ffb13b', x, -0.55, 0.05); });
    var body = new T.Mesh(k.build(), skinMat()); root.add(body);
    var wk = new Kit();
    wk.ball(0.42, '#5f74c4', 0.42, 0, 0.05, 1.2, 0.18, 0.62, 12);
    wk.ball(0.2, '#3a4a86', 0.86, 0, 0.12, 1, 0.18, 0.6, 8);
    var wgeo = wk.build(), wings = [];
    [-1, 1].forEach(function (s) {
      var piv = new T.Group(); piv.position.set(s * 0.38, 0.12, 0);
      var w = new T.Mesh(wgeo, skinMat());
      if (s < 0) w.rotation.y = Math.PI;           // 左翅膀：转半圈（不用负缩放，免得正反面反过来）
      piv.add(w); root.add(piv); wings.push(piv);
    });
    var shadow = new T.Mesh(new T.CircleGeometry(0.75, 20), new T.MeshBasicMaterial({ color: '#2a2a2a', transparent: true, opacity: 0.22, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    var carry = sprite('hand:i-cookie', 0.7); carry.position.set(0, -0.35, -0.75); carry.visible = false; root.add(carry);
    var alert = sprite('alert', 0.9); alert.position.set(0, 1.25, 0); alert.visible = false; root.add(alert);
    root.scale.setScalar(1.15);
    return { root: root, wings: wings, shadow: shadow, carry: carry, alert: alert };
  }
  function birdFrame(dt, bp) {
    var b = run && run.bird;
    if (!V.bird || V.bird.root.parent !== V.group) { if (!b) return; V.bird = birdModel(); V.group.add(V.bird.root); V.group.add(V.bird.shadow); }
    var M = V.bird;
    M.root.visible = M.shadow.visible = !!b;
    if (V.bonk && bp) {
      V.bonk = 0;
      for (var s = 0; s < 8; s++) puff(s % 2 ? 'hand:i-cookie' : 'hand:i-star', bp, 0.55, { x: Math.cos(s * 0.8) * 0.6, y: 2.2, z: 1.2, vx: Math.cos(s * 0.8) * 3, vy: 3 + Math.sin(s) * 1.5, vz: 2, life: 0.7 });
    }
    if (!b) return;
    var calm = reduced(), flap = calm ? Math.sin(V.t * 7) * 0.35 : Math.sin(V.t * 19) * 0.75;
    M.wings[0].rotation.z = -flap; M.wings[1].rotation.z = flap;
    var bob = calm ? 0 : Math.sin(V.t * 6) * 0.12;
    M.root.position.set(b.x, b.y + bob, b.rel);
    M.root.rotation.set(0, b.phase === 'steal' ? Math.PI : 0, b.phase === 'bonk' ? b.spin : (b.phase === 'in' ? -b.side * 0.5 * (1 - Math.min(1, b.age / 0.8)) : 0));
    M.carry.visible = b.phase === 'steal' && !!b.carry;
    M.alert.visible = b.phase === 'in' || (b.phase === 'dive' && b.rel > 12);
    M.shadow.position.set(b.x, b.level + 0.04, b.rel);
    var hgt = Math.max(0, b.y - b.level);
    M.shadow.scale.setScalar(Math.max(0.4, 1 - hgt * 0.06));
    M.shadow.material.opacity = 0.22 * Math.max(0.2, 1 - hgt * 0.08);
  }

  // ---------------------------------------------------------------- 顺风：身边几道白色风线（减少动态时不画）
  function windFrame(dt) {
    var on = !!(run && run.ev && run.ev.kind === 'wind' && !inst.paused) && !reduced();
    if (!V.winds) {
      if (!on) return;
      V.winds = [];
      var geo = new T.BoxGeometry(0.13, 0.13, 5.2), mat = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, fog: false });
      for (var i = 0; i < 8; i++) { var m = new T.Mesh(geo, mat); m.visible = false; V.group.add(m); V.winds.push({ m: m, z: 0 }); }
      V.windMat = mat;
    }
    var sp = Math.max(20, inst.speed || 20) * 1.6;
    V.winds.forEach(function (w, i) {
      if (w.m.parent !== V.group) V.group.add(w.m);
      if (!on) { w.m.visible = false; w.z = 0; return; }
      if (!w.m.visible || w.z < -8) { w.m.visible = true; w.z = 12 + Math.random() * 36; w.x = (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 4.5); w.y = 0.8 + Math.random() * 6; }
      w.z -= sp * dt;
      w.m.position.set(w.x + (inst.x || 0) * 0.5, w.y + (inst.y || 0), w.z);
    });
  }
  // ---------------------------------------------------------------- 0.10.162 小精灵池：屁云、灰、星星
  // 开跑时一次建好（过渡页后面），用的时候只改位置、大小和透明度：撞飞、起飞那一帧不新建材质和贴图。
  var POOL = { group: null, list: [], warm: 0, warmers: null };
  function fxTex(name) {
    if (V.tex[name]) return V.tex[name];
    var c = document.createElement('canvas'); c.width = c.height = 128; var g = c.getContext('2d');
    if (name === 'fx-star') {
      g.translate(64, 64); g.beginPath();
      for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 25 : 55; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = '#9a6a22'; g.stroke(); g.fillStyle = '#ffd84a'; g.fill();
      g.beginPath(); g.arc(-7, -9, 9, 0, 7); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
    } else {
      // 圆滚滚的一团：屁云是浅绿带深绿边（和小窝里放屁的云一个样子），灰是奶白带浅棕边
      var fart = name === 'fx-cloud', gr = g.createRadialGradient(52, 50, 6, 64, 64, 56);
      gr.addColorStop(0, fart ? '#fcffe9' : '#ffffff'); gr.addColorStop(0.55, fart ? '#e6f4bd' : '#f6ecd9'); gr.addColorStop(1, fart ? '#cfe6a0' : '#e6d6ba');
      g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fill();
      g.lineWidth = 5; g.strokeStyle = fart ? 'rgba(126,158,84,0.9)' : 'rgba(150,124,92,0.7)'; g.stroke();
      g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(64, 64, 36, 3.6, 4.4); g.stroke();
    }
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    return (V.tex[name] = t);
  }
  function poolReady() {
    var i;
    if (!POOL.list.length) {
      [['cloud', 28], ['dust', 10], ['star', 16]].forEach(function (d) {
        for (var n = 0; n < d[1]; n++) {
          var s = new T.Sprite(new T.SpriteMaterial({ map: fxTex('fx-' + d[0]), transparent: true, depthWrite: false, opacity: 0 }));
          s.visible = false; s.userData.naiwa = true;
          POOL.list.push({ s: s, kind: d[0], on: false, age: 0, life: 1, vx: 0, vy: 0, vz: 0, g: 0, s0: 1, s1: 1, op: 1, spin: 0 });
        }
      });
    }
    if (POOL.group !== V.group) {
      POOL.group = V.group;
      for (i = 0; i < POOL.list.length; i++) V.group.add(POOL.list[i].s);
      // 预热：头几帧把每种贴图各画一下（放在前面的路上，小到看不见），着色器和贴图先准备好，路上第一次出现道具、屁云时不会顿
      POOL.warm = 4; POOL.warmers = [];
      ['fx-cloud', 'fx-dust', 'fx-star', 'glow', 'puff', 'teapuff', 'prop-0', 'prop-1', 'prop-2', 'prop-3', 'prop-4', 'prop-5', 'prop-6'].forEach(function (n, k) {
        var w = new T.Sprite(new T.SpriteMaterial({ map: n.indexOf('fx-') === 0 ? fxTex(n) : tex(n), transparent: true, depthWrite: false, opacity: 0.02, blending: n === 'glow' ? T.AdditiveBlending : T.NormalBlending }));
        w.scale.set(0.02, 0.02, 1); w.position.set((k - 6) * 0.05, 2.5, 9); w.userData.naiwa = true;
        V.group.add(w); POOL.warmers.push(w);
      });
    }
    if (POOL.warmers && --POOL.warm < 0) {
      for (i = 0; i < POOL.warmers.length; i++) { V.group.remove(POOL.warmers[i]); POOL.warmers[i].material.dispose(); }
      POOL.warmers = null;
    }
  }
  function poolSpawn(kind, x, y, z, o) {
    var e = null, old = null;
    for (var i = 0; i < POOL.list.length; i++) {
      var q = POOL.list[i]; if (q.kind !== kind) continue;
      if (!q.on) { e = q; break; }
      if (!old || q.age / q.life > old.age / old.life) old = q;
    }
    e = e || old; if (!e) return;
    e.on = true; e.age = 0; e.life = o.life || 0.5; e.vx = o.vx || 0; e.vy = o.vy || 0; e.vz = o.vz || 0; e.g = o.g || 0;
    e.s0 = o.s0 == null ? 1 : o.s0; e.s1 = o.s1 == null ? e.s0 : o.s1; e.op = o.op == null ? 1 : o.op; e.spin = o.spin || 0;
    e.s.position.set(x, y, z); e.s.scale.set(e.s0, e.s0, 1); e.s.material.opacity = e.op; e.s.material.rotation = o.rot || 0; e.s.visible = true;
  }
  function poolFrame(dt) {
    var live = !inst.paused;
    for (var i = 0; i < POOL.list.length; i++) {
      var e = POOL.list[i]; if (!e.on) continue;
      if (V.cleanup) { e.on = false; e.s.visible = false; continue; }
      if (!live) continue;
      e.age += dt;
      var k = e.age / e.life;
      if (k >= 1) { e.on = false; e.s.visible = false; continue; }
      e.vy -= e.g * dt;
      e.s.position.x += e.vx * dt; e.s.position.y += e.vy * dt; e.s.position.z += e.vz * dt;
      var sc = e.s0 + (e.s1 - e.s0) * (1 - (1 - k) * (1 - k));      // 先快后慢地变大（或变小）
      e.s.scale.set(sc, sc, 1);
      e.s.material.opacity = e.op * (k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
      if (e.spin) e.s.material.rotation += e.spin * dt;
    }
  }
  // 撞飞那一下：撞击点炸一圈星星、几团灰，镜头抖一下（减少动态时少放、不抖）
  function hitFx(h, bp) {
    var R = Math.random, calm = reduced(), n = calm ? 4 : h.big ? 11 : 7, z = bp.z + 1.4, i;
    for (i = 0; i < n; i++) {
      var a = Math.PI * (0.08 + 0.84 * (i + R() * 0.7) / n), sp = 6 + R() * 6;
      poolSpawn('star', h.x + (R() - 0.5) * 0.8, h.y + R() * 0.8, z, { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.9 + 2, vz: 2 + R() * 5, g: 17, life: 0.5 + R() * 0.2, s0: h.big ? 1.15 : 0.9, s1: 0.35, spin: (R() - 0.5) * 14, rot: R() * 6 });
    }
    for (i = 0; i < (h.big ? 4 : 2); i++) poolSpawn('dust', h.x + (R() - 0.5) * 1.8, h.y - 0.5 + R() * 0.9, z + 0.3, { vx: (R() - 0.5) * 5, vy: 1 + R() * 2.5, vz: 3 + R() * 3, life: 0.4, s0: 0.7, s1: 1.7, op: 0.85 });
    V.shake = calm ? 0 : h.big ? 1 : 0.6;
  }

  // ---------------------------------------------------------------- 0.10.162 屁屁火箭：身体前倾、屁股朝后上，一路屁云顶着飞
  // 运行包每帧先把身体和镜头摆回原位，所以这里每帧在它后面叠加；V.pose / V.camY 防止同一帧画两次时叠两遍。
  function flyFrame(dt, body, camera, p) {
    var R = Math.random, calm = reduced(), live = !inst.paused && !inst.dead, on = p[6] > 0 && !inst.dead;
    var sput = on && p[6] < 1.4;                       // 快没屁了：一顿一顿，提醒要落地
    if (on && !V.flyOn) { V.flyOn = true; V.toot = 0.4; V.blast = 1; V.landing = false; }
    else if (!on && V.flyOn) { V.flyOn = false; V.landing = V.lift > 0.8 && !inst.dead; }
    if (live || !on) V.lift += ((on ? FLY_H : 0) - V.lift) * Math.min(1, dt * (on ? 4.4 : 3.8));
    if (inst.dead || (!on && V.lift < 0.03)) V.lift = 0;
    if (V.squash > 0) V.squash = Math.max(0, V.squash - dt / 0.26);
    if (V.shake > 0) V.shake = Math.max(0, V.shake - dt / 0.28);
    if (body) {
      var k = sm(Math.min(1, V.lift / FLY_H)), sq = V.squash > 0 ? Math.sin((1 - V.squash) * Math.PI) : 0;
      var ps = V.pose, fresh = !(ps && ps[0] === body.rotation.x && ps[1] === body.position.y && ps[2] === body.position.z);
      if (fresh && (k > 0.003 || sq > 0)) {
        var pitch = FLY_PITCH * k * (1 + (sput && !calm ? Math.sin(V.t * 24) * 0.07 : 0));
        var bob = calm ? 0 : (Math.sin(V.t * 5) * 0.13 + (sput ? Math.sin(V.t * 29) * 0.06 : 0)) * k;
        var mid = 1.3;                                  // 绕身体中间前倾（绕脚底的话整个身体会甩到前面去）
        body.rotation.x += pitch;
        if (k > 0.003) { body.position.y = (inst.y || 0) + V.lift + bob + (1 - Math.cos(pitch)) * mid; body.position.z -= Math.sin(pitch) * mid; }
        if (sq > 0) body.scale.y *= 1 - 0.2 * sq;
        body.updateMatrixWorld(true);
        V.pose = [body.rotation.x, body.position.y, body.position.z];
        if (V.shield && V.shield.parent && V.lift > 0.01) V.shield.position.y = (inst.y || 0) + 1.4 + V.lift;
        // 被吸过来的饼干：运行包让它飞向地面上的位置，这里让它飞到天上的奶蛙身上
        if (V.lift > 0.05) for (var ci = 0, items = inst.items || []; ci < items.length; ci++) {
          var it = items[ci];
          if (it.kind === 'coin' && it.fly > 0 && !it.used && it.naiwaMeshId === it.id && it.naiwaMesh && it.naiwaMesh.visible) it.naiwaMesh.position.y += V.lift * Math.min(1, it.fly / 0.25);
        }
      }
      if (on && live) {
        if (V.blast) {                                  // 起飞：脚下炸开一大团
          V.blast = 0;
          var fx = body.position.x, fy = (inst.y || 0) + 0.35, nb = calm ? 5 : 10;
          for (var b = 0; b < nb; b++) {
            var a = b / nb * Math.PI * 2;
            poolSpawn('cloud', fx + Math.cos(a) * 0.5, fy + R() * 0.5, Math.sin(a) * 0.5 - 0.3, { vx: Math.cos(a) * 3.4, vy: 0.6 + R() * 1.6, vz: Math.sin(a) * 3.4 + 1, life: 0.55 + R() * 0.2, s0: 0.6, s1: 1.5 + R() * 0.5, op: 1 });
          }
          sound('blast'); try { H.vibrate(22); } catch (x) {}
        }
        V.emitFly = (V.emitFly || 0) - dt;
        if (V.emitFly <= 0) {
          V.emitFly = (sput ? 0.06 : 0.042) * (calm ? 2.4 : 1);
          if (!sput || Math.sin(V.t * 12) > -0.2) {
            var w = A.model.localToWorld((V.tmp2 || (V.tmp2 = new T.Vector3())).set(BUTT[0], BUTT[1], BUTT[2]));
            poolSpawn('cloud', w.x + (R() - 0.5) * 0.3, w.y + (R() - 0.5) * 0.2, w.z - 0.1, { vx: (R() - 0.5) * 1.6, vy: -(4.6 + R() * 2.2), vz: -(0.8 + R() * 1.6), life: 0.4 + R() * 0.16, s0: 0.4, s1: 0.95 + R() * 0.4, op: 1 });
          }
        }
        V.toot = (V.toot || 0) - dt;
        if (V.toot <= 0) { V.toot = sput ? 0.2 : 0.42 + R() * 0.3; sound(sput ? 'sput' : 'toot'); }
      }
      if (V.landing && V.lift < 0.45) {                 // 落地：压扁一下、脚边一圈灰
        V.landing = false; V.squash = 1;
        var lx = body.position.x, ly = (inst.y || 0) + 0.25, nd = calm ? 4 : 8;
        for (var d = 0; d < nd; d++) {
          var a2 = d / nd * Math.PI * 2;
          poolSpawn('dust', lx + Math.cos(a2) * 0.4, ly, Math.sin(a2) * 0.4, { vx: Math.cos(a2) * 3.6, vy: 0.5 + R() * 0.8, vz: Math.sin(a2) * 3.6 - 3, life: 0.45, s0: 0.5, s1: 1.7, op: 0.9 });
        }
        sound('thud'); try { H.vibrate(14); } catch (x) {}
      }
    }
    if (camera && (V.lift > 0.01 || V.shake > 0) && V.camY !== camera.position.y) {
      camera.position.y += V.lift * FLY_CAM;
      if (V.shake > 0) { camera.position.x += Math.sin(V.t * 71) * 0.1 * V.shake; camera.position.y += Math.sin(V.t * 93) * 0.08 * V.shake; }
      V.camY = camera.position.y;
    }
  }
  function puff(name, at, size, o) {
    if (V.fx.length > 70) return;
    var s = sprite(name, size, { add: o.add, opacity: o.opacity });
    s.position.set(at.x + (o.x || 0), at.y + (o.y || 0), at.z + (o.z || 0));
    V.group.add(s);
    V.fx.push({ s: s, age: 0, life: o.life || 0.5, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, size: size, grow: o.grow || 0, opacity: o.opacity });
  }
  function petFrame(bp, dt) {
    var id = run && run.pet;
    // 正式模型还没加载完时先用的是手绘占位；加载好了就换成正式模型（0.10.143：以前整局都是占位）
    if (V.pet && !V.pet.glb && id && window.NaiwaPetModels && NaiwaPetModels.hasGlb(id)) V.petId = '';
    if (V.petId !== id) {
      if (V.pet) { V.group.remove(V.pet.root); if (window.NaiwaPetModels) NaiwaPetModels.dispose(V.pet.root); }
      V.pet = null; V.petId = id;
      if (id && window.NaiwaPets && NaiwaPets.petModel) {
        var st = NaiwaPets.state().pets[id];
        V.pet = NaiwaPets.petModel(id, { color: st && st.skin, form: st && st.form });
        if (V.pet) { V.pet.root.scale.setScalar(1.05); V.group.add(V.pet.root); }
      }
    }
    if (!V.pet || !bp) return;
    var side = bp.x > 1 ? -1 : 1;
    V.petX = V.petX == null ? bp.x + side * 1.7 : V.petX + ((bp.x + side * 1.7) - V.petX) * Math.min(1, dt * 5);
    V.hop = Math.max(0, (V.hop || 0) - dt * 3);
    var hop = Math.abs(Math.sin(V.t * 11)) * 0.18 + Math.sin(Math.min(1, V.hop) * Math.PI) * 1.2;
    V.pet.root.position.set(V.petX, hop, bp.z + 0.4);
    V.pet.pivot.rotation.z = Math.sin(V.t * 11) * 0.08;
  }
  function petHop() { V.hop = 1; }

  // ======================================================================== 声音（跟着游戏的音量和静音）
  function sound(kind) {
    var a = H && H.audio(); if (!a) return;
    try {
      var ctx = a.ctx, t0 = ctx.currentTime;
      var tone = function (f0, f1, dur, type, gain, delay) {
        var o = ctx.createOscillator(), g = ctx.createGain(), s = t0 + (delay || 0);
        o.type = type || 'sine'; o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + dur);
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain || 0.06, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + dur);
        o.connect(g); g.connect(a.out); o.start(s); o.stop(s + dur + 0.03);
      };
      if (kind === 'fart') { tone(120, 70, 0.35, 'sawtooth', 0.05); tone(95, 60, 0.3, 'square', 0.03, 0.12); }
      else if (kind === 'boing') tone(220, 880, 0.18, 'triangle', 0.05);
      else if (kind === 'meow') { tone(780, 1100, 0.12, 'triangle', 0.05); tone(1100, 620, 0.3, 'triangle', 0.05, 0.1); }
      else if (kind === 'revive') [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f, 0.2, 'triangle', 0.05, i * 0.08); });
      else if (kind === 'blub') { tone(300, 900, 0.08, 'sine', 0.06); tone(420, 1200, 0.08, 'sine', 0.05, 0.11); }
      else if (kind === 'slurp') { tone(500, 1500, 0.22, 'triangle', 0.035); tone(1500, 700, 0.12, 'triangle', 0.03, 0.2); }
      else if (kind === 'gulp') { tone(420, 200, 0.12, 'sine', 0.06); tone(400, 190, 0.12, 'sine', 0.05, 0.16); }
      // runnerwip
      else if (kind === 'chirp') { tone(2200, 3200, 0.06, 'sine', 0.04); tone(2600, 3600, 0.06, 'sine', 0.035, 0.09); tone(2400, 3400, 0.07, 'sine', 0.03, 0.2); }
      else if (kind === 'bonk') { tone(180, 90, 0.12, 'square', 0.04); [784, 988, 1319].forEach(function (f, i) { tone(f, f, 0.12, 'triangle', 0.045, 0.06 + i * 0.07); }); }
      else if (kind === 'steal') { tone(1800, 900, 0.14, 'sine', 0.045); tone(1500, 700, 0.18, 'sine', 0.04, 0.13); }
      else if (kind === 'whoosh') { tone(260, 900, 0.35, 'sawtooth', 0.02); tone(520, 1400, 0.3, 'triangle', 0.025, 0.05); }
      else if (kind === 'rain') [1047, 1319, 1568, 1319, 1760].forEach(function (f, i) { tone(f, f * 1.02, 0.09, 'triangle', 0.035, i * 0.06); });
      else if (kind === 'rainbow') [523, 659, 784, 988, 1175, 1568].forEach(function (f, i) { tone(f, f, 0.14, 'triangle', 0.04, i * 0.06); });
      else if (kind === 'chime') { tone(880, 880, 0.3, 'sine', 0.045); tone(1320, 1320, 0.35, 'sine', 0.035, 0.12); }
      else if (kind === 'daily') [659, 784, 1047, 1319].forEach(function (f, i) { tone(f, f, 0.18, 'triangle', 0.05, i * 0.09); });
      // 0.10.162：屁屁火箭（起飞一个长屁、飞着隔一会儿噗一下、快没了连着两小声、落地咚一下），撞飞（闷响 + 咻地飞走）
      else if (kind === 'blast') { tone(150, 55, 0.5, 'sawtooth', 0.06); tone(110, 50, 0.45, 'square', 0.035, 0.05); tone(300, 900, 0.3, 'sine', 0.02, 0.1); }
      else if (kind === 'toot') tone(105 + Math.random() * 40, 70, 0.1, 'sawtooth', 0.028);
      else if (kind === 'sput') { tone(120, 80, 0.06, 'square', 0.025); tone(100, 70, 0.06, 'square', 0.02, 0.09); }
      else if (kind === 'thud') { tone(170, 50, 0.16, 'sine', 0.08); tone(90, 45, 0.2, 'triangle', 0.04, 0.02); }
      else if (kind === 'smash') { tone(160, 42, 0.2, 'sine', 0.09); tone(95, 40, 0.24, 'triangle', 0.05, 0.01); tone(520, 1500, 0.32, 'sine', 0.02, 0.06); }
    } catch (e) {}
  }

  // ======================================================================== 跑酷界面：结算页
  function runnerUi() {
    var ui = document.querySelector('.runner-ui');
    if (!ui) return;
    // 结算页
    var modal = ui.querySelector('.runner-modal');
    if (modal && !modal.dataset.rpWatch) {
      modal.dataset.rpWatch = '1';
      new MutationObserver(function () { decorateModal(modal); }).observe(modal, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    }
  }
  function decorateModal(modal) {
    var sec = modal.querySelector(':scope > section');
    if (!sec || modal.hidden) return;
    var result = !!sec.querySelector('.run-result-score');
    sec.classList.toggle('rp-result', result);
    if (!result) return;
    var home = sec.querySelector('.run-home');
    if (home && home.textContent !== '返回小窝') home.textContent = '返回小窝';
    try { dailyRow(sec); } catch (e) {}
    var S = window.NaiwaShop, o = S && S.inlineOffer && S.inlineOffer();
    var row = sec.querySelector('.rp-double');
    if (!o) { if (row) row.remove(); return; }
    if (!row) {
      row = document.createElement('button'); row.type = 'button'; row.className = 'rp-double';
      row.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        if (row.disabled) return;
        row.disabled = true;
        Promise.resolve(S.takeOffer()).then(function (r) { row.disabled = false; decorateModal(modal); if (r && r.ok) { row.classList.add('done'); } });
      });
      var primary = sec.querySelector('.run-primary');
      sec.insertBefore(row, primary ? primary.nextSibling : null);
    }
    var webAd = !!window.__NAIWA_WEB_EDITION__ && !o.noAds;
    var html = o.done ? '<i class="rp-ad"></i><span><b>已翻倍</b><small>饼干 +' + o.amount + ' 到账啦</small></span>' :
      '<i class="rp-ad"></i><span><b>' + (o.noAds ? '免广告卡 · 直接翻倍' : webAd ? '看广告翻倍（233乐园开放）' : '看广告，饼干翻倍') + '</b><small>' + (webAd ? '在 233 乐园搜索「233奶蛙小窝」' : ('本局饼干再得 +' + o.amount)) + '</small></span><em>' + (o.busy ? '稍候' : o.noAds ? '领取' : webAd ? '去 233' : '翻倍') + '</em>';
    if (row.dataset.html !== html) { row.innerHTML = html; row.dataset.html = html; }
    row.classList.toggle('done', !!o.done);
    row.disabled = !!(o.busy || o.done);
  }

  // 结算页：今日挑战一行（这一局结算后的进度 / 刚领到的奖励）
  function dailyRow(sec) {
    var res = lastDaily && run && lastDaily.seq === run.seq ? lastDaily : null, td = today(), def = td.def, html;
    if (res && res.paid) html = '<i class="rp-day-ico"></i><span><b>今日挑战完成！</b><small>' + def.text + '</small></span><em>+' + res.got.cookies + ' 饼干' + (res.got.stars ? ' · +' + res.got.stars + ' 星砂' : '') + '</em>';
    else if (td.dl.claimed) html = '<i class="rp-day-ico"></i><span><b>今日挑战已完成</b><small>明天还有新挑战</small></span>';
    else html = '<i class="rp-day-ico"></i><span><b>今日挑战</b><small>' + def.text + '</small></span><em>' + Math.min(res ? res.value : 0, def.n) + '/' + def.n + '</em>';
    var row = sec.querySelector('.rp-dayrow');
    if (!row) {
      row = document.createElement('div'); row.className = 'rp-dayrow';
      var after = sec.querySelector('.run-result-rewards');           // 在“本局到账”下面（它在 .runner-panel-body 里）
      if (after && after.parentNode) after.parentNode.insertBefore(row, after.nextSibling); else sec.appendChild(row);
    }
    if (row.dataset.html !== html) { row.innerHTML = html; row.dataset.html = html; }
    row.classList.toggle('done', !!(res && res.paid) || td.dl.claimed);
  }

  // ======================================================================== 选图页：今日挑战 + 两个按钮，点开是小面板
  function prep() {
    var start = document.querySelector('#sheetBackdrop [data-action="run-start"]');
    if (start) prewarm();
    if (!start || !window.NaiwaPets) return;
    // 原来写着“一局一张地图，途中不切换”，现在跑远了会换景
    var hs = document.querySelector('#sheetBackdrop .map-heading small');
    if (hs && hs.textContent === '一局一张地图，途中不切换') hs.textContent = '从这张图出发，跑远了会换风景';
    var box = start.parentNode.querySelector('.rp-prep');
    if (!box) { box = document.createElement('div'); box.className = 'rp-prep'; start.parentNode.insertBefore(box, start); box.addEventListener('click', onPrep); }
    var P = window.NaiwaPets, id = petId(), st = P.state();
    var td = today(), def = td.def, best = Math.min(td.dl.best, def.n);
    var html = '<div class="rp-day' + (td.dl.claimed ? ' done' : '') + '"><i class="rp-day-ico"></i><span class="rp-day-txt"><b>今日挑战</b><small>' + def.text + '</small></span>' +
      (td.dl.claimed ? '<em class="rp-day-ok">已完成</em>' :
        '<span class="rp-day-right"><span class="rp-day-bar"><i style="width:' + Math.round(best / def.n * 100) + '%"></i></span><small>最好 ' + best + '/' + def.n + ' · 奖励 ' + DAILY_REWARD.cookies + ' 饼干 + ' + DAILY_REWARD.stars + ' 星砂</small></span>') + '</div>' +
      '<button type="button" class="rp-chip" data-rp="pets">' +
      (id ? '<img src="' + P.face(id, st.pets[id].skin, 128) + '" alt="">' : '<i class="rp-paw"></i>') +
      '<span><b>' + (id ? PET[id].name + '助跑' : '带宠物助跑') + '</b><small>' + (id ? PET[id].ability : '选一只跟着跑') + '</small></span></button>' +
      '<button type="button" class="rp-chip" data-rp="props"><i class="rp-stack"><img src="' + icon(2) + '" alt=""><img src="' + icon(6) + '" alt=""></i><span><b>道具升级</b><small>' + levelText() + '</small></span></button>';
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }
  function levelText() { var n = rec.lv.reduce(function (a, b) { return a + b; }, 0); return n ? '已升 ' + n + ' 级，时长更长' : '让道具持续更久'; }
  function onPrep(e) {
    var b = e.target.closest('[data-rp]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    panel(b.dataset.rp);
  }
  var pane = null;
  function panel(kind) {
    if (!pane) {
      pane = document.createElement('div'); pane.className = 'rp-pane';
      pane.innerHTML = '<div class="rp-sheet" role="dialog" aria-modal="true"><h3></h3><button type="button" class="rp-x" aria-label="关闭"></button><div class="rp-body"></div></div>';
      document.body.appendChild(pane);
      ['pointerdown', 'pointerup', 'touchstart', 'touchend'].forEach(function (t) { pane.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
      pane.addEventListener('click', function (e) {
        e.stopPropagation();
        if (e.target === pane || e.target.closest('.rp-x')) { pane.hidden = true; prep(); return; }
        var b = e.target.closest('[data-pick]');
        if (b) { rec.pet = b.dataset.pick; save(); pane.hidden = true; prep(); return; }
        var u = e.target.closest('[data-up]');
        if (u && !u.disabled) upgrade(+u.dataset.up);
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pane && !pane.hidden) { e.stopImmediatePropagation(); pane.hidden = true; prep(); } }, true);
    }
    pane.dataset.kind = kind;
    pane.hidden = false;
    renderPane();
  }
  function renderPane() {
    var P = window.NaiwaPets, kind = pane.dataset.kind, html = '';
    pane.querySelector('h3').textContent = kind === 'pets' ? '带谁一起跑？' : '道具升级';
    if (kind === 'pets') {
      var st = P.state(), id = petId();
      var owned = P.species().filter(function (s) { return st.pets[s.id]; });
      html = '<div class="rp-grid">';
      html += '<button type="button" class="rp-card' + (id ? '' : ' on') + '" data-pick=""><i class="rp-none">✕</i><b>不带</b><small>自己跑</small></button>';
      owned.forEach(function (s) {
        var p = st.pets[s.id];
        html += '<button type="button" class="rp-card' + (id === s.id ? ' on' : '') + '" data-pick="' + s.id + '"><img src="' + P.face(s.id, p.skin, 128) + '" alt=""><b>' + esc(s.name) + '<em>' + P.level(p.exp) + '级</em></b><small>' + PET[s.id].ability + '</small></button>';
      });
      html += '</div>' + (owned.length ? '' : '<p class="rp-tip">还没有宠物，去小窝右边的“宠物”扭蛋吧</p>');
    } else {
      var d = H && H.data();
      html = '<p class="rp-tip">每升一级，道具时长 +10%（现有饼干 ' + (d ? d.cookies : 0) + '）</p><div class="rp-list">';
      NAMES.forEach(function (n, i) {
        var lv = rec.lv[i], cost = COST[lv], secs = (BASE[i] * (1 + 0.1 * lv)).toFixed(1).replace(/\.0$/, '');
        html += '<div class="rp-row"><img src="' + icon(i) + '" alt=""><div><b>' + n + '</b><span class="rp-bar"><i style="width:' + lv * 20 + '%"></i></span><small>' + secs + ' 秒 · ' + lv + '/5 级</small></div>' +
          '<button type="button" data-up="' + i + '"' + (lv >= 5 || !d || d.cookies < cost ? ' disabled' : '') + '>' + (lv >= 5 ? '满级' : '<span class="rp-ck"></span>' + cost) + '</button></div>';
      });
      html += '</div>';
    }
    pane.querySelector('.rp-body').innerHTML = html;
  }
  function upgrade(i) {
    var lv = rec.lv[i], cost = COST[lv], d = H && H.data();
    if (lv >= 5 || !d) return;
    if (!(d.cookies >= cost)) { try { H.toast('饼干不够，升级要 ' + cost + ' 饼干'); } catch (x) {} return; }
    var before = d.cookies;
    d.cookies -= cost; rec.lv[i]++;
    if (!save() || !H.commit()) { d.cookies = before; rec.lv[i]--; save(); H.commit(); try { H.toast('没有升级成功，饼干没有扣'); } catch (x) {} renderPane(); return; }
    try { H.vibrate(15); } catch (x) {}
    renderPane();
    var row = pane.querySelectorAll('.rp-row')[i]; if (row) { row.classList.remove('up'); void row.offsetWidth; row.classList.add('up'); }
  }

  // ======================================================================== 0.10.162 开跑过渡页
  // 第一次点“出发跑酷”时运行包才建跑酷场景（三张地图的路段、两边的房子），接着 runner-skin 换卡通画风、加描边、编译着色器，
  // 以前这几下都卡在“点下去之后、画面换过去之前”。现在先盖一层小页（只用 transform / opacity 动画，主线程忙也照样动），
  // 等跑酷场景按新画风画过几帧再揭开。最短显示 cover.min，最长 9 秒；运行包没让进（还在忙别的）就立刻收起。
  // 0.10.105 的入口误触保护：把这一下点击的位置和 detail 原样转交给运行包（它据此记 entryTap105）；
  // 过渡页盖着的时候点不到下面，揭开后这里再保护 650 毫秒（同一位置 56 像素内的“返回小窝”不生效）。
  var cover = { el: null, on: false, pass: false, t0: 0, min: 0, f0: 0, s0: 0, opened: 0, guard: null, timer: 0, last: null, gpu: 0, px: null };
  function coverEl() {
    if (cover.el) return cover.el;
    var el = document.createElement('div'); el.className = 'rp-load'; el.hidden = true;
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="rp-load-box"><div class="rp-load-stage"><i class="rp-load-shadow"></i><div class="rp-load-egg"><img src="' + url('../pets/img/pet-egg.webp') + '" alt="" draggable="false"></div><div class="rp-load-rail"><i></i></div></div>' +
      '<b>点心快线</b><small>奶蛋正在铺轨道<span class="rp-load-dots"><i></i><i></i><i></i></span></small></div>';
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }, { passive: true }); });
    document.body.appendChild(el);
    return (cover.el = el);
  }
  function coverShow() {
    var el = coverEl(), calm = reduced();
    try { calm = calm || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    cover.on = true; cover.t0 = performance.now(); cover.gpu = 0;
    cover.min = document.querySelector('.runner-ui') ? 340 : 620;       // 第一次要建场景；之后只是换个场，短一点
    el.classList.toggle('calm', !!calm);
    el.classList.add('snap'); el.hidden = false; void el.offsetWidth; el.classList.add('on'); void el.offsetWidth; el.classList.remove('snap');   // 立刻盖上，揭开时才淡出
  }
  function coverHide(fast) {
    if (!cover.on) return;
    cover.on = false; clearTimeout(cover.timer);
    var el = cover.el;
    if (cover.guard) cover.guard.at = Date.now();
    cover.last = { ms: Math.round(performance.now() - cover.t0), frames: (V.frames | 0) - cover.f0, gpu: Math.round(cover.gpu), fast: !!fast };
    el.classList.remove('on');
    if (fast) { el.hidden = true; return; }
    setTimeout(function () { if (!cover.on) el.hidden = true; }, 260);
  }
  function coverWait() {
    if (!cover.on) return;
    var now = performance.now(), age = now - cover.t0, st = null;
    try { st = window.NaiwaRunnerSkin && NaiwaRunnerSkin.state ? NaiwaRunnerSkin.state() : null; } catch (e) { st = null; }
    var drawn = (V.frames | 0) - cover.f0, plain = !st || st.broken || st.failed, since = now - cover.opened;
    var ready = drawn >= 4 && (plain || (st.ready && st.frames - cover.s0 >= 3));
    if (!ready && !plain && !st.ready && since > 2500) ready = drawn >= 4;                   // 画风贴图迟迟不来：不等了
    if (!ready && (!hooked || (drawn === 0 && since > 3000))) ready = since > 300;           // 数不到帧（没接上画面）：不能一直盖着

    var gone = !document.body.classList.contains('runner-mode');
    if (gone || age > 9000 || (ready && age >= cover.min)) { coverHide(gone); return; }
    cover.timer = setTimeout(coverWait, 50);
  }
  // 等显卡把已经发出去的活干完：读一个像素（WebGL1 / WebGL2 都行），页面会停到显卡跟上为止。只在过渡页盖着的时候、每画完一帧跑酷场景后用。
  // 为什么要等：头几帧的指令很快就发完了，着色器编译、贴图上传却在显卡那边排队——量到过“揭开以后才停住两三秒”。
  // 每帧都等一下，指令就不会越积越多；揭开时显卡已经跟上了。
  function gpuSync() {
    try {
      var gl = A && A.renderer && A.renderer.getContext ? A.renderer.getContext() : null;
      if (!gl) return;
      var t = performance.now();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, cover.px || (cover.px = new Uint8Array(4)));
      cover.gpu += performance.now() - t;
    } catch (e) {}
  }
  function onStartClick(e) {
    if (cover.pass) return;
    var btn = e.target && e.target.closest ? e.target.closest('[data-action="run-start"]') : null;
    if (!btn) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (cover.on) return;
    var info = { x: e.clientX || 0, y: e.clientY || 0, detail: e.detail | 0 }, went = false;
    coverShow();
    var go = function () {
      if (went) return; went = true;
      var b = btn.isConnected ? btn : document.querySelector('#sheetBackdrop [data-action="run-start"]');
      if (!b) { coverHide(true); return; }
      cover.guard = null;
      cover.pass = true;
      try { b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: info.detail, clientX: info.x, clientY: info.y })); }
      catch (x) { try { console.warn('[runner-plus] start', x); } catch (y) {} }
      finally { cover.pass = false; }
      if (!document.body.classList.contains('runner-mode')) { coverHide(true); return; }
      if (info.detail > 0) cover.guard = { x: info.x, y: info.y, at: 0 };
      cover.opened = performance.now(); cover.f0 = V.frames | 0;
      try { var st = window.NaiwaRunnerSkin && NaiwaRunnerSkin.state(); cover.s0 = st ? st.frames : 0; } catch (x) { cover.s0 = 0; }
      coverWait();
    };
    // 先让过渡页画出来（两帧），再把这一下点击交给运行包；页面不在前台时 rAF 不来，用定时器兜底
    requestAnimationFrame(function () { requestAnimationFrame(go); });
    setTimeout(go, 200);
  }
  function onHomeGuard(e) {
    var g = cover.guard;
    if (!g || !g.at) return;
    if (Date.now() - g.at > 650) { cover.guard = null; return; }
    if (e.detail > 0 && e.target && e.target.closest && e.target.closest('.runner-modal .run-home') && Math.hypot(e.clientX - g.x, e.clientY - g.y) <= 56) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  // 选图页一出来就把过渡页（和里面的奶蛋图）、跑酷画风的贴图、道具图标先备好，点“出发跑酷”时不用现等
  var prewarmed = false;
  function prewarm() {
    if (prewarmed) return; prewarmed = true;
    try { coverEl(); } catch (e) {}
    try { if (window.NaiwaRunnerSkin && NaiwaRunnerSkin.preload) NaiwaRunnerSkin.preload(); } catch (e) {}
    try { if (T || assets()) for (var i = 0; i < 7; i++) tex('prop-' + i); } catch (e) {}
  }

  function boot() {
    if (!window.NaiwaHost) return;
    window.NaiwaHost.when(function (host) {
      H = host;
      window.addEventListener('click', onStartClick, true);
      window.addEventListener('click', onHomeGuard, true);
      var sb = document.getElementById('sheetBackdrop');
      if (sb) new MutationObserver(function () { try { prep(); } catch (e) {} }).observe(sb, { childList: true, subtree: true });
      // 跑酷界面是第一次开跑时才建的
      var app = document.getElementById('app');
      if (app) new MutationObserver(function () { try { runnerUi(); } catch (e) {} }).observe(app, { childList: true });
      runnerUi();
      if (inst) hookRender();
      if (window.NaiwaShop && NaiwaShop.onOfferChange) NaiwaShop.onOfferChange(function () { var m = document.querySelector('.runner-ui .runner-modal'); if (m) decorateModal(m); });
      // 每日挑战：游戏正常结算一局后判定（中途回小窝不结算）
      host.on('complete', function (ev) { try { onComplete(ev); } catch (e) { try { console.warn('[runner-plus] daily', e); } catch (x) {} } });
    });
  }
  window.NaiwaRunnerPlus = {
    version: '1.4.0', names: NAMES,
    attach: function (e) { try { attach(e); } catch (x) { try { console.warn('[runner-plus] attach', x); } catch (y) {} } },
    scale: function (i) { try { return scale(i); } catch (e) { return 1; } },
    pick: function (index) { try { return pick(); } catch (e) { return index % 5; } },
    gap: function () { return 16; },
    pickup: function (g, i) { try { return pickup(g, i); } catch (e) { return false; } },
    item: function (m, it) { try { item(m, it); } catch (e) {} },
    // runnerwip 连续换景（运行包 patchRunner 11、12 调用；出错时退回只用当前地图）
    route: function (id) { try { route(id); } catch (e) {} },
    maps: function (cur) { try { return mapsFor(cur); } catch (e) { return [cur]; } },
    mapAt: function (z) { try { return mapAt(z); } catch (e) { return routeNow; } },
    themeAt: function (z) { try { return themeAt(z); } catch (e) { return routeNow; } },   // 0.10.208：6 张地图之一（runner-skin 按它给每段路挂摆设）
    scene: function () { try { return sceneInfo(); } catch (e) { return null; } },
    debug: {
      daily: function () { var t = today(); return { day: t.dl.day, goal: t.dl.goal, text: t.def.text, n: t.def.n, best: t.dl.best, claimed: t.dl.claimed, last: lastDaily }; }
    }
  };
  boot();
})();
