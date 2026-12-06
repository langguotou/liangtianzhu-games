/* 奶蛙小窝 0.10.183 · 好友与公会的配置（只有数据；规则在 social-store.js / social-mock.js，界面在 social.js）
 *
 * 物品编号（拥有记录在本机 naiwa-social-v1，不写进原存档）：
 *   card:<id>    名片皮肤（背景 + 边框）
 *   title:<id>   头衔
 *   bubble:<id>  聊天气泡（social-* 的样式在 social-bubbles.css；小窝里拥有的 nest-* / astral-* 气泡也能直接在聊天里用）
 * 价格：sand = 星砂（原存档 starSand）、cookies = 饼干（原存档 cookies）、shards = 星辉碎晶（流星祈福的碎晶，naiwa-nest-v1）。
 * 来源：shop = 小铺礼包（内购，见 shop.config.js 的 naiwa.social.*）、guild = 公会等级、free = 默认、cond = 达成条件自动解锁。
 */
(function () {
  'use strict';
  if (window.NaiwaSocialConfig) return;

  var LIMITS = {
    friends: 50,            // 好友上限
    outgoing: 20,           // 同时等待对方通过的申请
    msgLen: 120,            // 一条消息最多几个字
    nameLen: [2, 10],       // 昵称
    signLen: 30,            // 个性签名
    remarkLen: 10,          // 好友备注
    noteLen: 40,            // 来访留言
    noticeLen: 120,         // 公会公告
    guildName: [2, 8],      // 公会名
    keepMsgs: 100,          // 每个会话只留最近 100 条
    keepVisits: 50,         // 来访记录只留最近 50 条
    sendGapMs: 800,         // 两条消息至少隔 0.8 秒（防连点刷屏）
    emoteMax: 6             // 0.10.202 一句话里最多插几个小表情（[开心] 这种，每个算 1 个字）
  };

  // 18 个表情：用户「奶蛙农场」里的像素奶蛋（奶黄 / 青柠两色 × 9 种表情），由 art/make_social_emotes.py 按原像素出图
  var EMOTE_KINDS = [
    ['smile', '微笑'], ['joy', '眯眼笑'], ['happy', '开心'], ['tongue', '吐舌头'], ['drool', '馋了'],
    ['flat', '发呆'], ['cry', '委屈'], ['blink', '眨眼'], ['sleep', '困了']
  ];
  var EMOTES = [];
  [['yellow', '奶黄'], ['green', '青柠']].forEach(function (c) {
    EMOTE_KINDS.forEach(function (k) { EMOTES.push({ id: 'egg-' + c[0] + '-' + k[0], col: c[0], colName: c[1], kind: k[0], name: k[1], file: 'emotes/egg-' + c[0] + '-' + k[0] + '.webp' }); });
  });

  var RARITY = { R: { name: 'R', label: '精选' }, SR: { name: 'SR', label: '史诗' }, SSR: { name: 'SSR', label: '典藏' } };

  // 名片皮肤：颜色在 social.css 的 [data-card-skin]
  var CARDS = [
    { id: 'cream', name: '奶油白', rarity: 'R', src: 'free', desc: '干净的奶油底，谁都有。' },
    { id: 'mint', name: '薄荷汽水', rarity: 'R', price: { sand: 120 }, desc: '薄荷色渐变，冒着小气泡。' },
    { id: 'sky', name: '晴空云朵', rarity: 'R', price: { cookies: 800 }, desc: '天蓝底，飘着两朵软云。' },
    { id: 'peach', name: '蜜桃汽泡', rarity: 'R', price: { cookies: 1200 }, desc: '蜜桃粉，圆点花边。' },
    { id: 'berry', name: '草莓果酱', rarity: 'SR', price: { sand: 360 }, desc: '草莓粉底，左上角一颗草莓徽章。' },
    { id: 'nebula', name: '星云絮语', rarity: 'SR', price: { shards: 80 }, desc: '星云紫，细细的星光流过。用流星祈福的星辉碎晶兑换。' },
    { id: 'guild', name: '公会纹章', rarity: 'SR', src: 'guild', guildLevel: 3, desc: '所在公会到 3 级，全体成员解锁。' },
    { id: 'astral', name: '星穹鎏金', rarity: 'SSR', src: 'shop', desc: '午夜蓝丝绒 + 香槟金双边框，四角星芒会闪。小铺「星光名片礼包」。' }
  ];
  // 头衔：cond 是自动解锁条件（social.js 里的 condMet 判断）
  var TITLES = [
    { id: 'newbie', name: '小窝新住户', rarity: 'R', src: 'free' },
    { id: 'pal', name: '好朋友收集家', rarity: 'R', src: 'cond', cond: { friends: 3 }, desc: '有 3 个好友' },
    { id: 'host', name: '人气小窝主', rarity: 'R', src: 'cond', cond: { visitors: 5 }, desc: '小窝被拜访 5 次' },
    { id: 'petpal', name: '宠物好伙伴', rarity: 'R', src: 'cond', cond: { pets: 3 }, desc: '拥有 3 只宠物' },
    { id: 'explorer', name: '林间探险家', rarity: 'SR', src: 'cond', cond: { power: 600 }, desc: '探险战力达到 600' },
    { id: 'guildmate', name: '公会顶梁柱', rarity: 'SR', src: 'cond', cond: { contrib: 100 }, desc: '在公会累计贡献 100' },
    { id: 'stargazer', name: '摘星人', rarity: 'SR', price: { sand: 300 }, desc: '名字旁边一颗小星星。' },
    { id: 'royal', name: '星月贵宾', rarity: 'SSR', src: 'shop', desc: '鎏金头衔。小铺「星光名片礼包」。' },
    // 0.10.186 公会战
    { id: 'dragonslayer', name: '屠龙小勇士', rarity: 'SR', src: 'honor', desc: '公会荣誉商店。' },
    { id: 'mvpcrown', name: '魔龙 MVP', rarity: 'SSR', src: 'mvp', desc: '公会首领战当日伤害第一。' }
  ];
  // 聊天气泡（social-*）。小窝里拥有的气泡（b:nest-mint 等）在 social.js 里一起列出来，直接能用
  var BUBBLES = [
    { id: 'social-cream', name: '奶油白', rarity: 'R', src: 'free' },
    { id: 'social-egg', name: '奶黄奶蛋', rarity: 'R', price: { sand: 150 }, desc: '奶黄底，右下角趴着一只小奶蛋。' },
    { id: 'social-lime', name: '青柠奶蛋', rarity: 'R', price: { cookies: 600 }, desc: '青柠底，右下角趴着一只青柠奶蛋。' },
    { id: 'social-candy', name: '糖果条纹', rarity: 'SR', price: { sand: 300 }, desc: '粉白糖果条纹，会轻轻发光。' },
    { id: 'social-star', name: '鎏金星语', rarity: 'SSR', src: 'shop', desc: '香槟金边，带闪烁的四角星。小铺「星光名片礼包」。' },
    // 0.10.186 公会荣誉商店（样式在 guild.css）
    { id: 'guild-ember', name: '篝火余烬', rarity: 'SR', src: 'honor', desc: '暖橙底，边上飘着火星。公会荣誉商店。' },
    { id: 'guild-crown', name: '魔龙王冠', rarity: 'SSR', src: 'honor', desc: '深莓红丝绒 + 金色发条王冠。公会荣誉商店。' }
  ];
  // 小铺礼包里的东西（shop.config.js 的 social 字段指向这里的 id）
  var PACKS = {
    'naiwa.social.card': ['card:astral', 'title:royal', 'bubble:social-star']
  };

  // 好友亲密度：每天每个好友有上限，防止刷
  var FRIENDSHIP = {
    perDay: { chat: 3, visit: 2, gag: 2 },       // 聊天最多 +3、拜访 +2、逗它最多 +2
    levels: [0, 10, 30, 60, 100, 160],
    names: ['刚认识', '点头之交', '小伙伴', '好朋友', '好闺蜜', '形影不离']
  };
  // 拜访：每天前 3 个不同好友的小窝，第一次逗它各给 10 饼干（发奖收据只认一次）
  var VISIT = {
    acts: { poke: '戳了戳', fart: '对着它放了个屁', pie: '扔了一个奶油派', squirt: '用小水枪滋了一下' },
    rewardFriends: 3, reward: { cookies: 10 }
  };

  var GUILD = {
    createCost: { sand: 1000, rmb: 6, productId: 'naiwa.guild.create' },
    // 等级：累计经验、成员上限、副会长名额
    levels: [
      { lv: 1, exp: 0, cap: 20, vice: 1 },
      { lv: 2, exp: 300, cap: 25, vice: 2 },
      { lv: 3, exp: 900, cap: 30, vice: 2 },
      { lv: 4, exp: 2000, cap: 35, vice: 3 },
      { lv: 5, exp: 4000, cap: 40, vice: 3 }
    ],
    // 每日签到：每人每个北京日只能签一次（换了公会当天也不能再签）
    signIn: { contrib: 10, exp: 10, cookies: 30, sand: 5, cookiesPerLevel: 5 },
    // 公会聊天也算一点贡献（每天最多 5）
    chatContrib: { each: 1, perDay: 5 },
    badges: ['egg-yellow-happy', 'egg-green-happy', 'egg-yellow-joy', 'egg-green-joy', 'egg-yellow-tongue', 'egg-green-smile'],
    joinModes: { open: '直接加入', approve: '需要审批' },
    roles: { leader: '会长', vice: '副会长', member: '成员' },
    // 公会活动 / 公会战：只留接口，现在都是“敬请期待”
    events: [
      { id: 'teaparty', name: '周末公会茶会', desc: '大家一起往公会茶桌上放点心，凑满一桌全员有奖。', status: 'soon' },
      { id: 'contest', name: '公会小窝评比', desc: '公会之间比一比谁家的小窝最温馨。', status: 'soon' },
      { id: 'duel', name: '公会对抗赛', desc: '探险战力组队对抗（需要正式后台）。', status: 'soon' }
    ]
  };

  window.NaiwaSocialConfig = {
    version: 1, limits: LIMITS, emotes: EMOTES, rarity: RARITY, cards: CARDS, titles: TITLES, bubbles: BUBBLES, packs: PACKS,
    friendship: FRIENDSHIP, visit: VISIT, guild: GUILD,
    // 0.10.194 世界频道：所有玩家可见，所以比私聊严格——每条至少隔 6 秒、每天最多 60 条、最多 60 字，不能发链接 / 号码 / 联系方式
    // 0.10.202 聊天页：公会、私聊的快捷短句（世界频道的在 world.channels 里）
    chat: {
      guildQuick: ['签到啦～', '今天一起打魔龙吗？', '谢谢会长！[开心]', '欢迎新朋友！', '大家晚安[困了]'],
      dmQuick: ['在吗？', '来我小窝玩呀[开心]', '谢谢你～', '晚安[困了]', '一起去探险吗？']
    },
    world: { gapMs: 6000, perDay: 60, msgLen: 60, keep: 80, pollMs: 4000, npcEverySec: [20, 50],
      // 0.10.201 分频道（四个频道共用每天 60 条）。id 'all' 就是 0.10.194 的世界频道（同一条记录，旧消息还在）。
      //   slow：模拟玩家冒泡的间隔倍数（只给本机模拟用）；pin：频道顶上的小公告；hint：输入框里的提示；quick：快捷短句
      channels: [
        { id: 'all', name: '综合', icon: 'chat', slow: 1, hint: '和大家打个招呼…',
          pin: '所有奶蛙主人都能看到这里。友好聊天，不发链接、号码和联系方式～',
          quick: ['大家好呀～', '晚上好！', '哈哈哈哈', '有人一起去探险吗？', '晚安啦'] },
        { id: 'guild', name: '公会招募', icon: 'flag', slow: 2.4, hint: '介绍一下你的公会，或者说说想找什么样的…',
          pin: '会长在这里招人，找公会的也在这里说。点名字旁边的公会小签可以直接去看看。',
          quick: ['求一个每天签到的公会！', '公会招人，签到就行～', '新公会，大家一起慢慢升级', '刚打完魔龙，还有空位'] },
        { id: 'show', name: '晒一晒', icon: 'star', slow: 2, hint: '抽到好东西、跑出高分，来晒一晒…',
          pin: '抽到新衣服、彩虹宠物、跑酷高分，都可以来这里晒，大家一起开心。',
          quick: ['刚抽到新衣服！', '我的奶蛙今天超可爱', '跑酷破纪录啦', '恭喜恭喜～', '好羡慕！'] },
        { id: 'help', name: '新手问答', icon: 'leaf', slow: 2.6, hint: '不会玩就问，热心的奶蛙主人会帮你…',
          pin: '刚来的不用怕，什么都可以问；会的人顺手帮一把，谢谢你～',
          quick: ['请问这个怎么玩？', '谢谢！学到了', '我来帮你～', '欢迎新朋友！'] }
      ]
    }
  };
})();
