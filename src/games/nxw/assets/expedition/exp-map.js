/* 奶蛙小窝 · 奶蛙探险 0.10.184 第二阶段：章节路线、奇遇、热度契约（NaiwaExpMap）
 * 只管规则和地图的样子（SVG 字符串），不碰 3D 和存档。exp.js 调用，test-exp.cjs 直接在 vm 里测。
 *   generate(rng)           → 一章路线 { rows: [[node]], cur, done }
 *   reachable(map)          → 现在可以走的节点 id
 *   go(map, id)             → 走到这个节点（不可达返回 false）
 *   stageCfg(node)          → 交给 NaiwaExpBattle.beginStage 的一关
 *   heatSum / heatMods / heatBonus / milestone → 热度契约
 *   EVENTS / pickEvent      → 奇遇：每个选项 run(api) 返回一句结果，api 由 exp.js 提供
 *   svg(map)                → 地图（干净的贴纸风：实线小路、节点贴纸、奶蛙所在处）
 * 0.10.193 六章：stageCfg(node, chapter) 用本章的波次名和首领；chapter(id)、chapterMods 本章难度并进热度倍率；
 *   clearChapter(rogue, id) 记通关并解锁下一章；worldSvg(state, opt) 手绘绘本手账风世界地图（六个章节节点 + 风景小图）
 */
(function () {
  'use strict';
  var C = window.NAIWA_EXP_CONFIG;
  var RT = C.route;

  function shuffle(a, rng) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ------------------------------------------------------------ 生成路线
  function generate(rng) {
    rng = rng || Math.random;
    var rows = RT.rows.map(function (kinds, r) {
      var n = kinds.length === 1 ? 1 : RT.width;
      var pick = n === 1 ? kinds.slice() : shuffle(kinds.slice(), rng).slice(0, n);
      // 中间三排不让同一排两个奇遇 / 两个宝箱（上面 shuffle 已经不重复）；单节点放在中间那列
      return pick.map(function (k, i) { var col = n === 1 ? 1 : i; return { id: r + '-' + col, row: r, col: col, kind: k, next: [], prev: [] }; });
    });
    for (var r = 0; r < rows.length - 1; r++) {
      var A = rows[r], Bn = rows[r + 1];
      if (A.length === 1 || Bn.length === 1) { A.forEach(function (a) { Bn.forEach(function (b) { link(a, b); }); }); continue; }
      // 3 → 3：先直连保证每个节点都有出路和来路，再随机加斜线（不交叉）
      A.forEach(function (a, i) { link(a, Bn[i]); });
      var used = {};
      for (var i = 0; i < 2; i++) {
        var dir = rng() < 0.5 ? 1 : -1;
        if (rng() < 0.55) {
          var a1 = i + (dir < 0 ? 1 : 0), b1 = a1 + dir;   // i→i+1 或 i+1→i
          if (b1 < 0 || b1 > 2) continue;
          var key = Math.min(a1, b1);
          if (used[key]) continue;   // 同一格缝里只走一条斜线，避免 X 形交叉
          used[key] = 1; link(A[a1], Bn[b1]);
        }
      }
    }
    return { v: 1, rows: rows, cur: null, done: [] };
  }
  function link(a, b) { if (a.next.indexOf(b.id) < 0) a.next.push(b.id); if (b.prev.indexOf(a.id) < 0) b.prev.push(a.id); }
  function node(map, id) { var r = +String(id).split('-')[0]; var row = map.rows[r] || []; for (var i = 0; i < row.length; i++) if (row[i].id === id) return row[i]; return null; }
  function reachable(map) {
    if (!map.cur) return map.rows[0].map(function (n) { return n.id; });
    var c = node(map, map.cur); return c ? c.next.slice() : [];
  }
  function go(map, id) {
    if (reachable(map).indexOf(id) < 0) return false;
    if (map.cur) map.done.push(map.cur);
    map.cur = id; return node(map, id);
  }
  // 一关的设定（给 battle.beginStage）
  function stageCfg(n, ch) {
    ch = ch || C.chapters[0];
    var ST = RT.stage;
    // 波次的刷怪规则不变，只换成本章的名字
    function wv(i) { var w = C.waves[i]; if (!w || !ch.waves || !ch.waves[i]) return w; return Object.assign({}, w, { name: ch.waves[i] }); }
    if (n.kind === 'boss') return { type: 'boss', tier: n.row, name: '关底 · ' + bossShort(ch), boss: ch.boss, wave: wv(ST.boss.wave) };
    if (n.kind === 'elite') return { type: 'elite', tier: n.row, name: '精英巢穴 · ' + (ch.short || '王冠点心'), dur: ST.elite.dur, eliteN: ST.elite.eliteN, wave: wv(Math.min(2, n.row - 1)) };
    var wi = ST.battle.waves[Math.min(ST.battle.waves.length - 1, n.row)];
    return { type: 'battle', tier: n.row, name: wv(wi).name, dur: ST.battle.dur, wave: wv(wi) };
  }

  // ------------------------------------------------------------ 0.10.193 六章
  function chapter(id) { var L = C.chapters; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return L[0]; }
  function chapterIndex(id) { var L = C.chapters; for (var i = 0; i < L.length; i++) if (L[i].id === id) return i; return 0; }
  function bossShort(ch) { var BC = C.boss[(ch || C.chapters[0]).boss] || {}; return String(BC.name || '关底首领').split(' · ')[0]; }
  // 本章的难度并进热度倍率（怪物生命 ×hard、伤害 ×(1 + 0.6×(hard-1))、首领生命 ×hard）
  function chapterMods(M, ch) {
    if (!ch || !(ch.hard > 1)) return M;
    var h = ch.hard;
    M.hp = +(M.hp * h).toFixed(4); M.dmg = +(M.dmg * (1 + (h - 1) * 0.6)).toFixed(4); M.bossHp = +(M.bossHp * h).toFixed(4);
    return M;
  }
  // 打倒本章首领：记一次通关；下一章第一次解锁时返回它的 id
  function clearChapter(r, id) {
    var s = r.ch || (r.ch = { sel: C.chapters[0].id, open: [C.chapters[0].id], clear: {} });
    s.clear[id] = (s.clear[id] | 0) + 1;
    var nx = C.chapters[chapterIndex(id) + 1];
    if (nx && s.open.indexOf(nx.id) < 0) { s.open.push(nx.id); return nx.id; }
    return '';
  }

  // ------------------------------------------------------------ 热度契约
  function contract(id) { var L = C.heat.contracts; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
  function cleanSel(sel) {
    var out = {};
    Object.keys(sel || {}).forEach(function (id) { var c = contract(id); var n = Math.floor(+sel[id] || 0); if (c && n > 0) out[id] = Math.min(c.max, n); });
    return out;
  }
  function heatSum(sel) { sel = cleanSel(sel); var s = 0; Object.keys(sel).forEach(function (id) { s += contract(id).heat * sel[id]; }); return s; }
  // 转成战斗用的倍率（和 exp-battle.js 的 HT 默认值同名）
  function heatMods(sel) {
    sel = cleanSel(sel);
    var M = { hp: 1, dmg: 1, spawn: 1, speed: 1, windup: 1, red: 0, elite: 0, eliteN: 0, noRegen: false, cards: 3, bossHp: 1, bossCd: 1 };
    Object.keys(sel).forEach(function (id) {
      var c = contract(id), n = sel[id], m = c.mod;
      Object.keys(m).forEach(function (k) {
        if (k === 'noRegen') M.noRegen = true;
        else if (k === 'cards') M.cards = Math.max(2, M.cards + m[k] * n);
        else if (k === 'red' || k === 'elite' || k === 'eliteN') M[k] += m[k] * n;
        else M[k] = +(M[k] * (1 + m[k] * n)).toFixed(4);
      });
    });
    return M;
  }
  function heatBonus(sel) { return 1 + C.heat.rewardPer * heatSum(sel); }
  // 第一次以 >= 这个热度通关：返回这次新拿到的星砂和要记下的档位
  function milestone(heat, claimed) {
    claimed = claimed || [];
    var star = 0, got = [];
    C.heat.milestones.forEach(function (m) { if (heat >= m[0] && claimed.indexOf(m[0]) < 0) { star += m[1]; got.push(m[0]); } });
    return { star: star, got: got };
  }

  // ------------------------------------------------------------ 奇遇
  // 每个选项：label、sub（代价 / 收获一句话）、can(api) 不能选时返回原因、run(api) 返回结果文字
  var E = C.events;
  function pct(v) { return Math.round(v * 100) + '%'; }
  var EVENTS = {
    mushroom: {
      title: E.mushroom.name, art: 'mushroom',
      text: '一只戴礼帽的蘑菇拦住小路：“我们来猜硬币！猜对了，你的饼干翻倍。”',
      options: function (api) {
        var bet = Math.max(5, Math.round(api.cookies() * E.mushroom.bet));
        return [
          { label: '押上 ' + bet + ' 块饼干', sub: pct(E.mushroom.win) + ' 翻倍，猜错就没了', can: function () { return api.cookies() >= 5 ? '' : '口袋里饼干太少了'; },
            run: function () { if (api.rng() < E.mushroom.win) { api.addCookies(bet); api.sfx('win'); return '猜对啦！蘑菇气呼呼地付了 ' + bet + ' 块饼干。'; } api.addCookies(-bet); api.sfx('splat'); return '蘑菇笑嘻嘻地收走了 ' + bet + ' 块饼干……'; } },
          { label: '不赌了', sub: '摸摸蘑菇的帽子走开', run: function () { return '蘑菇有点失望，送你一句“下次再来”。'; } }
        ];
      }
    },
    lostpet: {
      title: E.lostpet.name, art: 'pet',
      text: '草丛里有只小家伙在发抖，看样子是走丢了。',
      options: function (api) {
        return [
          { label: '送它回家', sub: '回复 ' + pct(E.lostpet.heal) + ' 生命', run: function () { api.heal(api.max() * E.lostpet.heal); return '它的家人送了一篮野莓，奶蛙吃得饱饱的。'; } },
          { label: '陪它玩一会', sub: '星运槽 +' + E.lostpet.gauge, run: function () { api.gauge(E.lostpet.gauge); return '玩得好开心，幸运发条转得咔咔响。'; } }
        ];
      }
    },
    spring: {
      title: E.spring.name, art: 'spring',
      text: '树根下冒出一汪亮晶晶的泉水，水底铺满星砂。',
      options: function (api) {
        return [
          { label: '掬一捧星砂', sub: '星砂 +' + E.spring.star + '（输了也能带回）', run: function () { api.addStar(E.spring.star); return '口袋里沙沙响，多了 ' + E.spring.star + ' 颗星砂。'; } },
          { label: '喝一口泉水', sub: '回复 ' + pct(E.spring.heal) + ' 生命，并精简发条', run: function () { api.heal(api.max() * E.spring.heal); var g = api.simplify(); return g ? '清清甜甜，转轮去掉了「' + g + '」。' : '清清甜甜，精神好多了。'; } }
        ];
      }
    },
    stall: {
      title: E.stall.name, art: 'stall', shop: true,
      text: '一辆糖果小车停在路边，摊主是只打瞌睡的刺猬。用这局打到的饼干买东西。',
      options: function (api) {
        var P = E.stall.price, used = api.state.stall || (api.state.stall = {});
        function buy(i, label, sub, fn) {
          return { label: label + ' · ' + P[i] + ' 饼干', sub: sub, keep: true,
            can: function () { return used[i] ? '买过了' : api.cookies() >= P[i] ? '' : '饼干不够'; },
            run: function () { used[i] = 1; api.addCookies(-P[i]); api.sfx('gem'); return fn(); } };
        }
        return [
          buy(0, '草莓软糖', '回复 30% 生命', function () { api.heal(api.max() * 0.3); return '软糖弹弹的，伤口不疼了。'; }),
          buy(1, '神秘徽章', '随机一枚徽章', function () { api.badge(); return '摊主从口袋里摸出一枚徽章。'; }),
          buy(2, '闪亮卡包', '稀有以上的卡三选一', function () { api.cards({ rare: true, title: '闪亮卡包' }); return '卡包里闪着光……'; }),
          { label: '离开小摊', sub: '刺猬继续打瞌睡', run: function () { return '奶蛙轻手轻脚地走开了。'; } }
        ];
      }
    },
    dummy: {
      title: E.dummy.name, art: 'dummy',
      text: '空地上立着一根训练木桩，上面写着“打我试试”。',
      options: function (api) {
        var cost = Math.round(api.max() * E.dummy.hpCost);
        return [
          { label: '认真练一练', sub: '失去 ' + cost + ' 生命，一个已学流派 +1 级', can: function () { return api.hp() > cost + 1 ? (api.trainable() ? '' : '没有能再练的流派') : '生命不够'; },
            run: function () { api.hurt(cost); var nm = api.train(); return '木桩被打得转圈圈，「' + nm + '」更熟练了。'; } },
          { label: '只看看', sub: '什么也不做', run: function () { return '木桩好像松了一口气。'; } }
        ];
      }
    },
    mirror: {
      title: E.mirror.name, art: 'mirror',
      text: '一面挂在树枝上的小镜子，镜子里的奶蛙眨了眨眼。',
      options: function (api) {
        var cost = Math.round(api.max() * E.mirror.hpCost);
        return [
          { label: '复制一枚徽章', sub: '失去 ' + cost + ' 生命，随机复制架上一枚', can: function () { return !api.hasBadge() ? '徽章架是空的' : api.hp() > cost + 1 ? '' : '生命不够'; },
            run: function () { api.hurt(cost); var nm = api.dupBadge(); return '镜子里走出来一枚「' + nm + '」。'; } },
          { label: '许个愿', sub: '下一关开场送一次黄金摇奖', run: function () { api.golden(1); return '镜子亮了一下，好像答应了。'; } }
        ];
      }
    },
    // ---------------------------------------------------------------- 0.10.186 高风险奇遇
    cauldron: {
      title: '魔法烹饪锅', art: 'cauldron',
      text: '林子里咕嘟咕嘟冒着紫泡泡，一口比奶蛙还大的锅，锅边贴着纸条：“好料进锅，好运出锅。”',
      options: function (api) {
        var K = E.cauldron, cost = Math.round(api.max() * K.hpCost), ck = K.cream;
        return [
          { label: '跳进锅里泡一泡', sub: '失去 ' + cost + ' 生命；' + pct(K.win) + ' 熬成大补汤（攻击 +20%、生命上限 +25），否则只是一锅泡泡', can: function () { return api.hp() > cost + 1 ? '' : '生命不够'; },
            run: function () { api.hurt(cost); if (api.rng() < K.win) { api.atkUp(0.2); api.maxUp(25); api.sfx('awaken'); return '锅里升起金色的蒸汽，奶蛙浑身是劲！'; } api.sfx('splat'); return '锅里只冒出一串泡泡，咕嘟……'; } },
          { label: '熬一锅奶油浓汤 · ' + ck + ' 饼干', sub: '回复 ' + pct(K.creamHeal) + ' 生命，生命上限 +' + K.creamMax, can: function () { return api.cookies() >= ck ? '' : '饼干不够'; },
            run: function () { api.addCookies(-ck); api.maxUp(K.creamMax); api.heal(api.max() * K.creamHeal); return '奶油浓汤香喷喷，喝完肚子圆滚滚。'; } },
          { label: '闻一闻就走', sub: '什么也不做', run: function () { return '好香……但还是赶路要紧。'; } }
        ];
      }
    },
    slots: {
      title: '发条老虎机', art: 'slots', shop: true,
      text: '一台锈迹斑斑的发条老虎机，投币口写着“' + E.slots.price + ' 饼干一次，最多 ' + E.slots.pulls + ' 次”。',
      options: function (api) {
        var K = E.slots, used = api.state.slots || (api.state.slots = { n: 0 });
        var odds = '大奖 ' + pct(K.jackpot) + ' · 对子 ' + pct(K.pair) + ' · 爆炸 ' + pct(K.boom) + ' · 落空 ' + pct(1 - K.jackpot - K.pair - K.boom);
        return [
          { label: '拉一下拉杆 · ' + K.price + ' 饼干（第 ' + (used.n + 1) + '/' + K.pulls + ' 次）', sub: odds, keep: true,
            can: function () { return used.n >= K.pulls ? '拉杆卡住了' : api.cookies() >= K.price ? '' : '饼干不够'; },
            run: function () {
              used.n++; api.addCookies(-K.price);
              var r = api.rng();
              if (r < K.jackpot) { var g = api.loot(2); api.sfx('win'); return '叮叮叮！三个星星！' + (g ? '掉出一件' + g + '！' : '吐出一大把饼干！'); }
              if (r < K.jackpot + K.pair) { api.golden(1); api.addCookies(Math.round(K.price * 1.5)); api.sfx('gem'); return '两个一样的！退回 ' + Math.round(K.price * 1.5) + ' 饼干，下一关开场送黄金摇奖。'; }
              if (r < K.jackpot + K.pair + K.boom) { api.hurt(api.max() * K.boomHp); api.sfx('boom'); return '砰！老虎机冒烟了，奶蛙被熏得灰头土脸。'; }
              api.sfx('splat'); return '咔哒……什么都没有。';
            } },
          { label: '离开', sub: '口袋里的饼干省下了', run: function () { return '老虎机在身后叮咚叮咚地唱着歌。'; } }
        ];
      }
    },
    barter: {
      title: '以物换物商人', art: 'barter',
      text: '一只背着大包袱的乌龟商人慢吞吞地说：“不收饼干……我只换东西。”',
      options: function (api) {
        var K = E.barter, cost = Math.round(api.max() * K.hpCost), half = Math.floor(api.cookies() / 2);
        return [
          { label: '用 ' + cost + ' 生命换一件神装', sub: '保证晴空品质以上', can: function () { return api.hp() > cost + 1 ? '' : '生命不够'; },
            run: function () { api.hurt(cost); var g = api.loot(1); return g ? '乌龟从包袱底下摸出一件' + g + '。' : '乌龟翻了半天，只翻出一句“下次一定”。'; } },
          { label: '用一半饼干（' + half + '）换一叠卡', sub: '稀有以上三选一', can: function () { return api.cookies() >= K.cookieMin ? '' : '至少要 ' + K.cookieMin + ' 块饼干'; },
            run: function () { api.addCookies(-half); api.cards({ rare: true, title: '乌龟的卡包' }); return '乌龟慢慢数完饼干，递来一叠卡。'; } },
          { label: '什么都不换', sub: '跟乌龟道个别', run: function () { return '乌龟慢吞吞地挥了挥手。'; } }
        ];
      }
    }
  };
  function pickEvent(rng, seen) {
    var ids = Object.keys(EVENTS).filter(function (id) { return (seen || []).indexOf(id) < 0; });
    if (!ids.length) ids = Object.keys(EVENTS);
    return ids[Math.floor(rng() * ids.length)];
  }

  // ------------------------------------------------------------ 地图 SVG：竖着从下往上走，奶蛙在当前节点
  var ICON = {
    battle: '<path d="M-7 7L6-6M-2-8l10 10M-8 3l5 5" stroke="#8a5a5f" stroke-width="2.6" stroke-linecap="round" fill="none"/><circle cx="6" cy="-6" r="2.2" fill="#fff"/>',
    elite: '<path d="M-9 5l2-11 5 6 2-8 2 8 5-6 2 11z" fill="#ecd08e" stroke="#8a6646" stroke-width="2" stroke-linejoin="round"/><circle cx="0" cy="-1" r="1.8" fill="#e3a090"/>',
    event: '<path d="M-4-5a5 5 0 1 1 6 5c-2 1-2 2-2 4" stroke="#6f8fa6" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="0" cy="8" r="2" fill="#6f8fa6"/>',
    treasure: '<rect x="-9" y="-3" width="18" height="11" rx="2.5" fill="#ddb07a" stroke="#7d5a40" stroke-width="2"/><path d="M-9-3c0-6 18-6 18 0z" fill="#ecd08e" stroke="#7d5a40" stroke-width="2"/><rect x="-2" y="-1" width="4" height="5" rx="1" fill="#fff6c8"/>',
    camp: '<path d="M-8 7l16-4M-8 3l16 4" stroke="#7d5a40" stroke-width="3" stroke-linecap="round"/><path d="M0-9c5 5 5 10 0 12-5-2-5-7 0-12z" fill="#eab47c" stroke="#c78a5c" stroke-width="1.6"/><path d="M0-3c2 2 2 4 0 5-2-1-2-3 0-5z" fill="#fbeac0"/>',
    boss: '<path d="M-10 6c0-10 20-10 20 0z" fill="#efd9a0" stroke="#9a6a4a" stroke-width="2"/><path d="M-10 6h20v3h-20z" fill="#c79a6e"/><path d="M-6-4l2-6 4 4 4-4 2 6" fill="#e9cd85" stroke="#9a6a4a" stroke-width="1.6" stroke-linejoin="round"/>'
  };
  // 奶蛙：圆顶梨形黄身体、奶油色肚皮、两侧绿圈黑瞳小眼、细线嘴（不是青蛙）
  var NAIWA = '<g class="xm-bob"><ellipse cx="0" cy="13" rx="11" ry="2.6" fill="rgba(91,63,43,.18)"/>' +
    '<path d="M0-14C9-14 13-5 13 3 13 10 8 13 0 13-8 13-13 10-13 3-13-5-9-14 0-14z" fill="#f2ca5c" stroke="#5b3f2b" stroke-width="2.2"/>' +
    '<ellipse cx="0" cy="5" rx="7" ry="6" fill="#fff1c9"/>' +
    '<circle cx="-7.5" cy="-4" r="2.6" fill="#fff" stroke="#6cc07a" stroke-width="1.4"/><circle cx="-7.5" cy="-4" r="1.2" fill="#222"/>' +
    '<circle cx="7.5" cy="-4" r="2.6" fill="#fff" stroke="#6cc07a" stroke-width="1.4"/><circle cx="7.5" cy="-4" r="1.2" fill="#222"/>' +
    '<path d="M-2.5-1h5" stroke="#5b3f2b" stroke-width="1.4" stroke-linecap="round"/></g>';
  function layout(map, w, h) {
    var R = map.rows.length, pad = 34, out = {};
    map.rows.forEach(function (row) { row.forEach(function (n) {
      var x = w / 2 + (n.col - 1) * Math.min(108, w * 0.3);
      var y = h - pad - n.row * (h - pad * 2) / (R - 1);
      // 轻微错落，看起来像手摆的
      var j = ((n.row * 7 + n.col * 13) % 5 - 2) * 3;
      out[n.id] = [x + j, y + ((n.col * 5 + n.row * 3) % 3 - 1) * 4];
    }); });
    return out;
  }
  function svg(map, opt) {
    opt = opt || {};
    var w = opt.w || 340, h = opt.h || 460, P = layout(map, w, h), can = reachable(map), s = '';
    var done = map.done.concat(map.cur ? [map.cur] : []);
    // 小路：实线，走过的路加深
    map.rows.forEach(function (row) { row.forEach(function (n) { n.next.forEach(function (id) {
      var a = P[n.id], b = P[id], walked = done.indexOf(n.id) >= 0 && (done.indexOf(id) >= 0);
      var open = n.id === map.cur && can.indexOf(id) >= 0;
      var my = (a[1] + b[1]) / 2;
      s += '<path class="xm-road' + (walked ? ' walked' : open ? ' open' : '') + '" d="M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'C' + a[0].toFixed(1) + ' ' + my.toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + my.toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1) + '"/>';
    }); }); });
    map.rows.forEach(function (row) { row.forEach(function (n) {
      var p = P[n.id], K = RT.kinds[n.kind], big = n.kind === 'boss' || n.kind === 'camp';
      var st = n.id === map.cur ? ' cur' : can.indexOf(n.id) >= 0 ? ' can' : done.indexOf(n.id) >= 0 ? ' done' : ' far';
      var r = big ? 24 : 19;
      s += '<g class="xm-node k-' + n.kind + st + '" style="--k:' + K.color + '" data-xc="node:' + n.id + '" transform="translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')">' +
        '<circle class="xm-halo" r="' + (r + 7) + '"/>' +
        '<circle class="xm-disc" r="' + r + '"/>' +
        '<g transform="scale(' + (big ? 1.35 : 1.1) + ')">' + ICON[n.kind] + '</g>' +
        (st === ' done' ? '<path class="xm-tick" d="M' + (r - 9) + ' ' + (-r + 2) + 'l4 4 8-9" />' : '') +
        '</g>';
    }); });
    // 奶蛙小贴纸：在当前这一站上方；还没出发时在起点下面
    var me = map.cur ? P[map.cur] : [P[map.rows[0][0].id][0], P[map.rows[0][0].id][1] + 40];
    s += '<g class="xm-me" transform="translate(' + me[0].toFixed(1) + ' ' + (me[1] - (map.cur ? 34 : 0)).toFixed(1) + ')">' + NAIWA + '</g>';
    return '<svg class="xm-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="xMidYMid meet">' + s + '</svg>';
  }

  // ------------------------------------------------------------ 0.10.193 世界地图：燕麦纸上的手账小路，六章从下往上蜿蜒，每章一张小风景
  var THUMB = {
    forest: '<rect x="-40" y="-40" width="80" height="80" fill="#e6eadb"/><ellipse cx="0" cy="30" rx="48" ry="22" fill="#c6ceb2"/><path d="M-40 8q20-10 40-2t40-4v40h-80z" fill="#d0d7bf"/>' +
      '<rect x="-21" y="2" width="5" height="14" fill="#a88a6c"/><circle cx="-18" cy="-4" r="12" fill="#9eae8a"/><circle cx="-10" cy="-1" r="8" fill="#b0bc9a"/>' +
      '<rect x="15" y="-2" width="4" height="12" fill="#a88a6c"/><circle cx="17" cy="-8" r="10" fill="#92a280"/><circle cx="24" cy="-4" r="6" fill="#e3cfcd"/>' +
      '<rect x="-3" y="18" width="5" height="7" rx="2" fill="#f6eee0"/><path d="M-8 19q5-10 13 0z" fill="#e4a9b8"/><circle cx="-2" cy="15" r="1.4" fill="#fff"/><circle cx="2" cy="16.5" r="1.1" fill="#fff"/>' +
      '<circle cx="-30" cy="-22" r="2" fill="#fff" opacity=".8"/><circle cx="28" cy="-26" r="1.6" fill="#fff" opacity=".8"/>',
    desert: '<rect x="-40" y="-40" width="80" height="80" fill="#f3e9d6"/><circle cx="22" cy="-20" r="9" fill="#f7e2b8"/><path d="M-40 6q22-16 44-4t36-6v44h-80z" fill="#e6d3ac"/><path d="M-40 18q30-10 80 2v20h-80z" fill="#e1cfaa"/>' +
      '<rect x="-26" y="-8" width="6" height="22" fill="#cf9d82"/><rect x="-6" y="-2" width="6" height="16" fill="#cf9d82"/><path d="M-26-8q10-12 20 6" stroke="#d8ad94" stroke-width="6" fill="none"/>' +
      '<ellipse cx="18" cy="14" rx="6" ry="8" fill="#a8b99a"/><ellipse cx="25" cy="10" rx="3" ry="4" fill="#9fb294"/><circle cx="18" cy="6" r="2.2" fill="#eab9c2"/>' +
      '<ellipse cx="-14" cy="28" rx="10" ry="3" fill="#bfd8cc"/>',
    glacier: '<rect x="-40" y="-40" width="80" height="80" fill="#e8eef1"/><path d="M-40-18q20-8 40-2t40-6" stroke="#cfe6dc" stroke-width="6" fill="none" opacity=".9"/><path d="M-40-10q24-6 44 0t36-4" stroke="#ddd6ea" stroke-width="4" fill="none" opacity=".9"/>' +
      '<path d="M-40 14l18-24 14 16 12-22 20 30 16-10v36h-80z" fill="#f4f6f6"/><path d="M-22-10l6 10-6 4zM4-16l8 12-8 6z" fill="#c9d7dc"/>' +
      '<path d="M-24 26l6-14 6 14z" fill="#b4c7c0"/><path d="M-21 16l3-8 3 8z" fill="#f6f7f5"/><path d="M14 28l7-16 7 16z" fill="#a7bcb5"/>' +
      '<circle cx="0" cy="24" r="3" fill="#f4cf96"/><circle cx="-30" cy="-30" r="1.3" fill="#fff"/><circle cx="20" cy="-30" r="1.3" fill="#fff"/>',
    coral: '<rect x="-40" y="-40" width="80" height="80" fill="#dcebe6"/><path d="M-40-6q20 6 40 0t40 0v46h-80z" fill="#c9ddd6"/><path d="M-40 12q20-8 40 0t40-2v30h-80z" fill="#e9dfd2"/>' +
      '<path d="M-20 22v-14M-20 12l-6-8M-20 14l6-10" stroke="#d9b0aa" stroke-width="3.5" stroke-linecap="round" fill="none"/><circle cx="-26" cy="4" r="2.4" fill="#e5c2bc"/><circle cx="-14" cy="4" r="2.4" fill="#e5c2bc"/>' +
      '<ellipse cx="14" cy="22" rx="9" ry="6" fill="#bccdc3"/><path d="M8 22q6-6 12 0" stroke="#aabfb4" stroke-width="1.6" fill="none"/>' +
      '<path d="M2 30q4-8 8 0z" fill="#efdcd8"/><circle cx="6" cy="27" r="1.8" fill="#faf3ef"/><path d="M-36-10q10-6 20 0M4-14q10-6 20 0" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/><circle cx="26" cy="-24" r="3" fill="none" stroke="#fff" stroke-width="1.4"/>',
    lava: '<rect x="-40" y="-40" width="80" height="80" fill="#ebe2da"/><path d="M-40 0l14-14 10 6 16-22 18 18 22-8v60h-80z" fill="#b1a69c"/><path d="M-40 14l26-10 22 8 32-8v36h-80z" fill="#c0b5aa"/>' +
      '<path d="M-36 26q14-10 30-2t40-6" stroke="#e7a67e" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-36 26q14-10 30-2t40-6" stroke="#f2c8a6" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      '<path d="M0-30l5 8h-10z" fill="#9d9289"/><circle cx="-2" cy="-36" r="5" fill="#fdf8f2" opacity=".85"/><circle cx="5" cy="-38" r="4" fill="#fdf8f2" opacity=".7"/>' +
      '<ellipse cx="22" cy="8" rx="7" ry="3" fill="#cfe0da"/><circle cx="20" cy="2" r="3" fill="#fff" opacity=".6"/><circle cx="25" cy="-1" r="2.4" fill="#fff" opacity=".5"/>',
    sky: '<rect x="-40" y="-40" width="80" height="80" fill="#e4dfea"/><circle cx="-24" cy="-26" r="1.4" fill="#f2dfb0"/><circle cx="26" cy="-18" r="1.2" fill="#f2dfb0"/><circle cx="8" cy="-32" r="1" fill="#fff"/>' +
      '<ellipse cx="-20" cy="24" rx="20" ry="7" fill="#f6f2f4"/><ellipse cx="18" cy="28" rx="22" ry="7" fill="#faf7f7"/>' +
      '<path d="M-14 6h28l-4 6h-20z" fill="#e2d8c8"/><path d="M-10 12h20l-10 10z" fill="#cfc4b3"/><rect x="-4" y="-8" width="5" height="14" fill="#ece4d6"/>' +
      '<ellipse cx="18" cy="-8" rx="11" ry="4" fill="none" stroke="#e2cd98" stroke-width="2"/><ellipse cx="18" cy="-8" rx="5" ry="10" fill="none" stroke="#e2cd98" stroke-width="1.6"/><path d="M18-12l1.4 3 3.2.4-2.4 2.1.7 3.2-2.9-1.6-2.9 1.6.7-3.2-2.4-2.1 3.2-.4z" fill="#edd9a6"/>'
  };
  var LOCK = '<g class="xwm-lock"><rect x="-9" y="-4" width="18" height="14" rx="3" fill="#fbf6ee" stroke="#5a4636" stroke-width="2.2"/><path d="M-5-4v-4a5 5 0 0 1 10 0v4" stroke="#5a4636" stroke-width="2.2" fill="none"/><circle cx="0" cy="3" r="2" fill="#5a4636"/></g>';
  var WPOS = [[92, 500], [246, 420], [96, 336], [244, 252], [98, 168], [240, 84]];
  // state = { sel, open[], clear{} }；opt = { pick 选中的, cur 当前出征章节 }
  function worldSvg(state, opt) {
    opt = opt || {}; state = state || { open: [C.chapters[0].id], clear: {} };
    var L = C.chapters, s = '', w = 340, h = 572;
    // 手账小路：虚线 + 小脚印
    var d = 'M' + WPOS[0][0] + ' ' + (WPOS[0][1] + 56);
    for (var i = 0; i < L.length; i++) { var a = WPOS[i], b = WPOS[i + 1]; d += (i ? '' : ' L' + a[0] + ' ' + a[1]); if (b) { var my = (a[1] + b[1]) / 2; d += ' C' + a[0] + ' ' + my + ' ' + b[0] + ' ' + my + ' ' + b[0] + ' ' + b[1]; } }
    s += '<path class="xwm-trail" d="' + d + '"/>';
    // 纸上的小装饰：远山、星星、小草
    s += '<path class="xwm-doodle" d="M14 552q18-14 36 0M290 548q14-10 28 0M18 120q10-12 22 0M300 300q10-8 20 0"/>';
    s += '<g class="xwm-stars"><path d="M310 40l2 5 5 .6-3.8 3.4 1 5-4.2-2.4-4.2 2.4 1-5-3.8-3.4 5-.6z"/><path d="M36 250l1.5 3.4 3.6.4-2.7 2.4.8 3.6-3.2-1.8-3.2 1.8.8-3.6-2.7-2.4 3.6-.4z"/></g>';
    L.forEach(function (ch, i) {
      var p = WPOS[i], open = (state.open || []).indexOf(ch.id) >= 0, cl = (state.clear || {})[ch.id] | 0;
      var cls = 'xwm-node' + (open ? ' open' : ' locked') + (opt.pick === ch.id ? ' pick' : '') + (opt.cur === ch.id ? ' cur' : '') + (cl ? ' clear' : '');
      var right = p[0] < w / 2, lx = right ? 50 : -50, anchor = right ? 'start' : 'end';
      s += '<g class="' + cls + '" data-xc="wpick:' + ch.id + '" transform="translate(' + p[0] + ' ' + p[1] + ')">' +
        '<circle class="xwm-halo" r="49"/>' +
        '<clipPath id="xwc' + i + '"><circle r="38"/></clipPath>' +
        '<g class="xwm-thumb" clip-path="url(#xwc' + i + ')">' + (THUMB[ch.biome] || THUMB.forest) + '</g>' +
        '<circle class="xwm-rim" r="38"/>' +
        (open ? '' : '<circle class="xwm-veil" r="38"/>' + LOCK) +
        '<g class="xwm-no" transform="translate(' + (right ? -30 : 30) + ' -30)"><circle r="11"/><text y="4.5" text-anchor="middle">' + (i + 1) + '</text></g>' +
        (cl ? '<g class="xwm-stamp" transform="translate(' + (right ? 30 : -30) + ' 30) rotate(-12)"><circle r="13"/><text y="-1" text-anchor="middle">通关</text><text y="9" text-anchor="middle" class="n">×' + cl + '</text></g>' : '') +
        '<text class="xwm-name" x="' + lx + '" y="-4" text-anchor="' + anchor + '">' + ch.short + '</text>' +
        '<text class="xwm-sub" x="' + lx + '" y="14" text-anchor="' + anchor + '">' + (open ? (opt.cur === ch.id ? '当前章节' : '可以出发') : '通关上一章解锁') + '</text>' +
        '</g>';
    });
    // 奶蛙小贴纸站在当前章节旁边
    var ci = chapterIndex(opt.cur || state.sel || L[0].id), cp = WPOS[ci];
    s += '<g class="xwm-me" transform="translate(' + (cp[0] + (cp[0] < w / 2 ? 34 : -34)) + ' ' + (cp[1] - 44) + ') scale(.9)">' + NAIWA + '</g>';
    return '<svg class="xwm-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="xMidYMid meet">' + s + '</svg>';
  }

  window.NaiwaExpMap = {
    version: '0.2.0',
    generate: generate, node: node, reachable: reachable, go: go, stageCfg: stageCfg,
    heatSum: heatSum, heatMods: heatMods, heatBonus: heatBonus, milestone: milestone, cleanSel: cleanSel, contract: contract,
    EVENTS: EVENTS, pickEvent: pickEvent, svg: svg, layout: layout, ICON: ICON,
    chapter: chapter, chapterIndex: chapterIndex, bossShort: bossShort, chapterMods: chapterMods, clearChapter: clearChapter, worldSvg: worldSvg, THUMB: THUMB
  };
})();
