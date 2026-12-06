/* 奶蛙小窝 · 小铺配置（广告位与内购商品）
 * 改价格、改奖励只需要改这里；商品 id 必须和平台后台（233 乐园等）创建的商品 id 一致。
 * 价格文字只做展示，真实扣款金额以平台配置（priceFen，单位分）为准。
 *
 * provider:
 *   'native'  仅使用平台桥 window.NaiwaNative（233 乐园 MetaH5Ad + H5MetaApi）
 *   'none'    关闭小铺
 */
window.NAIWA_SHOP_CONFIG = {
  provider: 'native',
  sandboxHosts: [],
  // 内购总开关
  iap: true,

  ads: {
    // 小铺里“看个小广告”：每天 5 次
    free: { placement: 'free_gift', perDay: 5, cookies: 20, stars: 10 },
    // 小游戏结算后“奖励翻倍”：每天 6 次，单次最多再给 200 饼干
    double: { placement: 'double_reward', perDay: 6, max: 200, minReward: 5, offerSeconds: 25 },
    // 0.10.168 小院建设“只差一点点”：看一段广告把差的补齐并直接开工。每天 3 次；
    // “一点点”的上限：饼干 60、星砂 30、糖晶 3、每种材料 3（超过就只给获取途径和直接购买）
    topup: { placement: 'build_topup', perDay: 3, small: { cookies: 60, starSand: 30, crystals: 3, material: 3 } },
    // 插屏：默认关闭。打开后只在玩完小游戏回到小窝时出现，前 10 分钟不出，两次至少间隔 4 分钟，买过免广告卡不出
    interstitial: { enabled: false, placement: 'interstitial', graceSec: 600, minGapSec: 240 }
  },

  // 0.10.187：retired=不再上架（新手礼、旧月卡、星砂直购换成了虹彩星钻 / 特权卡），平台补发、恢复购买和旧月卡每日领取照常
  // kind: once=限购一次 consumable=可重复 monthly=月卡 entitlement=永久特权
  // candy：奶糖（0.10.138 起，只用于宠物扭蛋，记在宠物存档 naiwa-pets-v1）。
  //   firstDouble：这个商品第一次购买时奶糖翻倍（代替 bonusCandy）；之后每次额外送 bonusCandy。
  products: [
    { id: 'naiwa.starter', retired: true, kind: 'once', group: 'pack', title: '新手见面礼', price: '¥6', priceFen: 600, stars: 300, cookies: 120, candy: 60, badge: '限购一次' },
    { id: 'naiwa.candy.60', kind: 'consumable', group: 'candy', title: '一小把奶糖', price: '¥6', priceFen: 600, candy: 60, bonusCandy: 0, firstDouble: true },
    { id: 'naiwa.candy.300', kind: 'consumable', group: 'candy', title: '一袋奶糖', price: '¥30', priceFen: 3000, candy: 300, bonusCandy: 30, firstDouble: true },
    { id: 'naiwa.candy.680', kind: 'consumable', group: 'candy', title: '一罐奶糖', price: '¥68', priceFen: 6800, candy: 680, bonusCandy: 80, firstDouble: true },
    { id: 'naiwa.candy.1280', kind: 'consumable', group: 'candy', title: '一盒奶糖', price: '¥128', priceFen: 12800, candy: 1280, bonusCandy: 200, firstDouble: true },
    { id: 'naiwa.candy.3280', kind: 'consumable', group: 'candy', title: '一箱奶糖', price: '¥328', priceFen: 32800, candy: 3280, bonusCandy: 600, firstDouble: true },
    { id: 'naiwa.monthly', retired: true, kind: 'monthly', group: 'pack', title: '奶蛙月卡', price: '¥18', priceFen: 1800, stars: 300, dailyStars: 60, dailyCookies: 20, days: 30, badge: '每天都有', note: '立得星砂 300；30 天里每天来领 星砂 60 + 饼干 20' },
    { id: 'naiwa.sand.s', retired: true, kind: 'consumable', group: 'sand', title: '一小袋星砂', price: '¥6', priceFen: 600, stars: 300 },
    { id: 'naiwa.sand.m', retired: true, kind: 'consumable', group: 'sand', title: '一罐星砂', price: '¥30', priceFen: 3000, stars: 1680, bonus: '多送 180' },
    { id: 'naiwa.sand.l', retired: true, kind: 'consumable', group: 'sand', title: '一箱星砂', price: '¥68', priceFen: 6800, stars: 3880, bonus: '多送 480' },
    { id: 'naiwa.cookies.s', kind: 'consumable', group: 'cookie', title: '一罐饼干', price: '¥3', priceFen: 300, cookies: 150 },
    { id: 'naiwa.noads', kind: 'entitlement', group: 'perk', title: '免广告卡', price: '¥18', priceFen: 1800, note: '所有“看广告”的奖励直接领取，也不会再出现插屏' },
    // 0.10.183 好友名片与气泡：social 里是 NaiwaSocialConfig 的物品编号，记在本机 naiwa-social-v1（不进原存档）
    { id: 'naiwa.social.card', kind: 'once', group: 'social', title: '星光名片礼包', price: '¥12', priceFen: 1200, social: ['card:astral', 'title:royal', 'bubble:social-star'], stars: 60, badge: '限购一次', note: 'SSR 星穹鎏金名片 + 星月贵宾头衔 + 鎏金星语聊天气泡，再送 60 星砂' },
    // 创建公会直购凭证（不在小铺货架展示，仅从公会创建页发起购买）
    { id: 'naiwa.guild.create', kind: 'consumable', group: 'guild', hiddenInShop: true, title: '创建公会凭证', price: '¥6', priceFen: 600, guildTicket: true, note: '用于创建属于你的公会' }
  ],

  // 购买须知（显示在小铺底部）
  notice: '虚拟物品购买后即时到账，按平台规则处理退款。未满 18 周岁请在监护人同意后购买。'
};
