/* 奶蛙小窝 · 宠物系统配置（0.10.138 起；0.10.142 加了奶鱼、奶瓶、奶茶、奶屎，奶猫、奶鸡换成用户的正式模型）
 * 改概率、价格、保底、食物、时间只需要改这里。页面上的“概率说明”直接读这份配置，保证展示和实际抽取一致。
 *
 * 货币：新加一种付费货币「奶糖」，只用于宠物扭蛋。
 *   - 来源：小铺充值（见 shop.config.js 里 group: 'candy' 的商品）、新手礼、每日小礼；
 *   - 星砂继续只用于建设和星河抽奖，饼干继续是日常货币（宠物食物用饼干买）。
 */
window.NAIWA_PETS_CONFIG = {
  currency: { id: 'candy', name: '奶糖' },

  // 新手礼：第一次打开宠物页送一次免费十连（十连保底必出一只宠物）
  newbieFreeTen: true,
  // 每天第一次打开宠物页送的奶糖（北京时间换日）
  dailyCandy: 5,

  gacha: {
    single: 20,          // 单抽 20 奶糖
    ten: 200,            // 十连 200 奶糖
    dailyCap: 100,       // 每天最多开 100 个扭蛋（含新手免费十连）
    pityPet: 10,         // 连续 10 抽里必出 1 只宠物（第 10 抽保底）
    pityRare: 60,        // 连续 60 抽里必出 1 只稀有宠物（第 60 抽保底）
    // 抽到宠物时它是什么颜色：见下面 colors.gacha（0.10.143 起，原来的 shinyRate 不再使用）
    // 每一抽的基础概率（合计 = 1）。保底触发时，在同一组里按这些比例再抽一次。
    // 0.10.143 删掉奶豆后是 9 种：出宠物的总概率仍是 9%（普通 7.5%、稀有 1.5%），稀有每种从 0.3% 调成 0.375%。
    odds: [
      { kind: 'pet', id: 'cat', p: 0.015 },
      { kind: 'pet', id: 'dog', p: 0.015 },
      { kind: 'pet', id: 'chick', p: 0.015 },
      { kind: 'pet', id: 'fish', p: 0.015 },
      { kind: 'pet', id: 'bottle', p: 0.015 },
      { kind: 'pet', id: 'egg', p: 0.00375 },
      { kind: 'pet', id: 'mouse', p: 0.00375 },
      { kind: 'pet', id: 'tea', p: 0.00375 },
      { kind: 'pet', id: 'poop', p: 0.00375 },
      { kind: 'toy', id: 'yarn', p: 0.06 },
      { kind: 'toy', id: 'ball', p: 0.06 },
      { kind: 'toy', id: 'wand', p: 0.06 },
      { kind: 'toy', id: 'bone', p: 0.06 },
      { kind: 'toy', id: 'cushion', p: 0.06 },
      { kind: 'toy', id: 'pinwheel', p: 0.06 },
      { kind: 'snack', id: 'biscuit', p: 0.30 },
      { kind: 'snack', id: 'gummy', p: 0.20 },
      { kind: 'snack', id: 'lolly', p: 0.05 }
    ]
  },

  // 宠物品种。food 是它吃的食物；avoid 是不能和它一起放的品种（奶鼠、奶鱼怕猫，不能和奶猫放在一起）
  // model：用户的正式模型（不写就用手绘占位）；height 是放进小窝时的高度
  // hue：这只宠物原色（奶蛙黄）的色相，换颜色时按“目标色相 − hue”旋转，所以每个品种换出来的颜色都一样
  // move：在小窝里怎么走 —— 不写是普通走路；float 浮在半空游；waddle 一摇一摆；hop 一蹦一蹦；squish 软软地弹着挪
  // 0.10.143：奶豆按用户要求删掉（旧存档里的奶豆自动换成奶蛋，见 pets.js 的 migrateBean）
  species: [
    { id: 'cat', name: '奶猫', rare: false, food: 'fish', sound: 'mew', model: 'models/pet-cat.glb.bin', height: 0.8, hue: 56, base: { s: 0.58, g: 0.97 }, desc: '胖嘟嘟的奶猫，最爱趴在奶蛙脚边打盹。' },
    { id: 'dog', name: '奶狗', rare: false, food: 'biscuitbone', sound: 'woof', model: 'models/pet-dog.glb.bin', height: 0.85, hue: 47, base: { s: 0.64, g: 1.02 }, desc: '耳朵耷拉的小奶狗，一高兴尾巴就摇不停。' },
    { id: 'chick', name: '奶鸡', rare: false, food: 'grain', sound: 'peep', model: 'models/pet-chick.glb.bin', height: 0.9, hue: 51, base: { s: 0.56, g: 1.01 }, desc: '翘着大尾巴的小奶鸡，最爱啄谷谷米。' },
    { id: 'fish', name: '奶鱼', rare: false, food: 'shrimp', sound: 'blub', move: 'float', model: 'models/pet-fish.glb.bin', height: 0.8, hue: 51, base: { s: 0.6, g: 1.01 }, avoid: ['cat'], desc: '会在空中游来游去的奶鱼。怕猫，不能和奶猫放在一起。' },
    { id: 'bottle', name: '奶瓶', rare: false, food: 'formula', sound: 'coo', move: 'waddle', model: 'models/pet-bottle.glb.bin', height: 0.85, hue: 52, base: { s: 0.56, g: 1.01 }, desc: '圆鼓鼓的奶瓶宝宝，走起路来一摇一摆。' },
    // 奶蛋（0.10.143 用户的正式模型 naidan.glb，本色是浅奶黄，饱和度低，所以换颜色时饱和度多给一些：sat）
    // eats: false —— 奶蛋不用喂饭：没有食盆、不会饿、心情不掉；卡片上“喂饭”换成“孵化”
    { id: 'egg', name: '奶蛋', rare: true, food: 'warmmilk', eats: false, sound: 'boop', model: 'models/pet-egg.glb.bin', height: 0.82, hue: 46, sat: 1.9, desc: '圆滚滚的奶蛋，可以留着当宠物，也可以孵化：孵出一只别的宠物，颜色跟着蛋走。' },
    { id: 'mouse', name: '奶鼠', rare: true, food: 'cheese', sound: 'squeak', model: 'models/pet-mouse.glb.bin', height: 0.82, hue: 53, base: { s: 0.57, g: 1 }, avoid: ['cat'], desc: '大耳朵的小奶鼠，怕猫，不能和奶猫放在一起。' },
    { id: 'tea', name: '奶茶', rare: true, food: 'pearl', sound: 'slurp', move: 'hop', model: 'models/pet-tea.glb.bin', height: 0.85, hue: 51, base: { s: 0.57, g: 1.01 }, desc: '总是笑哈哈的奶茶杯，蹦蹦跳跳，杯里的茶一滴也不洒。' },
    { id: 'poop', name: '奶屎', rare: true, food: 'yam', sound: 'plop', move: 'squish', model: 'models/pet-poop.glb.bin', height: 0.72, hue: 47, base: { s: 0.62, g: 1.03 }, desc: '软软弹弹的一坨，一点也不臭！' }
  ],

  // 0.10.143 宠物颜色：原色 → 异色 → 炫彩 → 彩虹，越往后越少见、特效越明显。每只宠物的每种颜色都单独收进背包和图鉴。
  //   异色：一种纯色（随机 12 选 1），静态，没有特效。
  //   炫彩：两种颜色的渐变，会慢慢流动，身上有柔光描边和一道很淡的闪光（6 选 1）。
  //   彩虹：五彩斑斓的流光，带一点全息镭射感，20 秒无缝循环，身边有彩虹光圈和小星星。只能扭蛋抽到，孵蛋孵不出来。
  // 颜色写法：h 目标色相（度）、s 饱和度倍数、l 往白色提亮、g 整体亮度（1 = 不变）。炫彩写两端 a → b。
  colors: {
    // 0.10.143 原色按奶蛙的颜色来（用户要求）：模型贴图本来是很艳的柠檬黄，原色时把色相转到 naiwaHue、再按品种的 base（s 饱和度、g 亮度）压到奶蛙那种暖黄。
    // 数值由 art/fit_base_tone.py 量奶蛙在游戏里的颜色（约 RGB 238,192,98）后算出；异色 / 炫彩 / 彩虹仍按模型本来的颜色换，不受影响。奶蛋保持自己的颜色。
    naiwaHue: 44,
    // 抽到宠物时：6% 异色、1.5% 炫彩、0.5% 彩虹，其余是原色（宠物保底也按这个比例）
    // 孵奶蛋时颜色跟着蛋走（见下面 egg），不另外掷
    gacha: { shiny: 0.06, prism: 0.015, rainbow: 0.005 },
    // 异色、炫彩、彩虹的宠物不挑食：自己的食物吃完了，食盆会用背包里别的宠物粮
    noPicky: true,
    shiny: [
      { id: 'sakura', name: '樱花粉', h: 340, s: 0.75, l: 0.22 },
      { id: 'peach', name: '蜜桃橘', h: 18, s: 0.95, l: 0.1 },
      { id: 'berry', name: '草莓红', h: 352, s: 1.05, l: 0, g: 0.95 },
      { id: 'matcha', name: '抹茶绿', h: 88, s: 0.65, l: 0.02, g: 0.92 },
      { id: 'mint', name: '薄荷绿', h: 150, s: 0.6, l: 0.25 },
      { id: 'soda', name: '汽水青', h: 180, s: 0.8, l: 0.12 },
      { id: 'seasalt', name: '海盐蓝', h: 205, s: 0.7, l: 0.22 },
      { id: 'blueberry', name: '蓝莓', h: 228, s: 0.8, l: 0.04 },
      { id: 'grape', name: '葡萄紫', h: 272, s: 0.75, l: 0.04 },
      { id: 'taro', name: '香芋紫', h: 285, s: 0.45, l: 0.32 },
      { id: 'cocoa', name: '可可棕', h: 26, s: 0.55, l: 0, g: 0.6 },
      { id: 'vanilla', name: '雪糕白', h: 45, s: 0.14, l: 0.46 }
    ],
    prism: [
      { id: 'dawn', name: '晨曦', a: { h: 340, s: 0.8, l: 0.2 }, b: { h: 40, s: 1.15, l: 0.05 } },
      { id: 'aurora', name: '极光', a: { h: 150, s: 0.75, l: 0.15 }, b: { h: 215, s: 0.8, l: 0.12 } },
      { id: 'starry', name: '星夜', a: { h: 230, s: 0.85, l: 0, g: 0.9 }, b: { h: 290, s: 0.8, l: 0.08 } },
      { id: 'berrymilk', name: '莓莓奶昔', a: { h: 350, s: 0.9, l: 0.15 }, b: { h: 290, s: 0.55, l: 0.3 } },
      { id: 'lime', name: '青柠', a: { h: 75, s: 0.95, l: 0.1 }, b: { h: 145, s: 0.8, l: 0.1 } },
      { id: 'caramel', name: '焦糖奶茶', a: { h: 22, s: 0.7, l: 0, g: 0.62 }, b: { h: 46, s: 0.5, l: 0.36 } }
    ],
    rainbow: { id: 'rainbow', name: '彩虹' },
    // 0.10.142 以前的“异色”（每个品种一种固定颜色）在旧存档里换成最接近的异色
    legacy: { cat: 'grape', dog: 'seasalt', chick: 'berry', fish: 'soda', bottle: 'taro', egg: 'seasalt', mouse: 'sakura', tea: 'mint', poop: 'peach', bean: 'matcha' }
  },

  // 食物：只能买已经拥有的宠物吃的那种。一份 = 倒满一盆，吃 6 小时。
  bowlHours: 6,
  foods: [
    { id: 'fish', name: '小鱼干猫粮', species: 'cat', cookies: 30 },
    { id: 'biscuitbone', name: '骨头饼干', species: 'dog', cookies: 30 },
    { id: 'grain', name: '谷谷米', species: 'chick', cookies: 20 },
    // 温温奶：奶蛋不吃饭以后不再出售（sell: false），手里已有的还能给不挑食的宠物吃
    { id: 'warmmilk', name: '温温奶', species: 'egg', cookies: 45, sell: false },
    { id: 'cheese', name: '奶酪丁', species: 'mouse', cookies: 40 },
    { id: 'shrimp', name: '小虾米', species: 'fish', cookies: 30 },
    { id: 'formula', name: '香香奶粉', species: 'bottle', cookies: 30 },
    { id: 'pearl', name: '黑糖珍珠', species: 'tea', cookies: 45 },
    { id: 'yam', name: '烤地瓜', species: 'poop', cookies: 45 }
  ],

  toys: [
    { id: 'yarn', name: '毛线球' },
    { id: 'ball', name: '彩虹皮球' },
    { id: 'wand', name: '羽毛逗逗棒' },
    { id: 'bone', name: '磨牙骨' },
    { id: 'cushion', name: '软软坐垫' },
    { id: 'pinwheel', name: '小风车' }
  ],
  // 零食：喂给任意一只宠物，加亲密度和心情
  snacks: [
    { id: 'biscuit', name: '奶香小饼', bond: 1, mood: 15 },
    { id: 'gummy', name: '草莓软糖', bond: 2, mood: 25 },
    { id: 'lolly', name: '彩虹棒棒糖', bond: 4, mood: 40 }
  ],

  // 亲密度：重复抽到 +5，零食按上表。达到这些值依次升到 1～5 级（以后带进肉鸽打怪时按等级加伤害）
  bondLevels: [3, 8, 15, 25, 40],
  duplicateBond: 5,
  // 0.10.143（用户要求）：亲密度满级后再抽到同种，换成彩虹碎片（不再给 3 颗草莓软糖）；攒够 eggCost 个碎片换一个彩虹奶蛋（孵出来一定是彩虹宠物）。
  // 普通宠物给 normal 个、稀有给 rare 个；抽到的是异色 / 炫彩 / 彩虹再乘 colorX。奶蛋重复是多一个蛋，不给碎片。没有彩虹保底（用户决定）。
  shards: { name: '彩虹碎片', normal: 10, rare: 25, colorX: 2, eggCost: 300 },

  // 主界面最多放 2 只
  maxHome: 2,

  // 0.10.143 冒险（点心守护）带宠物：放在小窝里的宠物（最多 2 只）会跟奶蛙一起出发，按品种放技能。
  //   every 冷却秒数；dmg 伤害 = 奶蛙当前攻击力 × dmg × (1 + 每级 lvBonus)；range 能打到多远；
  //   shield / heal 护盾、回血的点数（每级 + lvAmount）；radius 范围伤害半径。颜色只改外观，不加数值。
  adventure: {
    lvBonus: 0.12, lvAmount: 2, scale: 1.1,
    skills: {
      cat: { name: '抓挠', desc: '冲过去挠最近的敌人', every: 2.2, dmg: 0.6, range: 8 },
      dog: { name: '护主', desc: '每个房间开始和每 12 秒给奶蛙一层护盾', every: 12, shield: 10 },
      chick: { name: '蛋蛋炸弹', desc: '朝敌人丢一个会炸开的蛋，打一小片', every: 4, dmg: 0.8, range: 7, radius: 1.6 },
      fish: { name: '泡泡枪', desc: '吐泡泡打最近的敌人', every: 2.6, dmg: 0.5, range: 7 },
      bottle: { name: '喂奶', desc: '隔一会儿给奶蛙回一点血（梦魇难度不能回血）', every: 14, heal: 8 },
      mouse: { name: '偷袭', desc: '溜过去咬一口，三成机会暴击', every: 2.5, dmg: 0.45, range: 8, crit: 0.35, critX: 2.5 },
      tea: { name: '奶茶泼洒', desc: '把奶茶泼向奶蛙身边的所有敌人', every: 5, dmg: 0.5, radius: 2.6 },
      poop: { name: '臭臭云', desc: '在敌人脚下放一团臭气，连续伤害', every: 6, dmg: 0.15, range: 7, radius: 1.5, ticks: 6 },
      egg: { name: '蛋壳护盾', desc: '每个房间开始给奶蛙一层厚护盾', every: 0, shield: 15 }
    }
  },
  // 0.10.143 小院宠物屋：没放在小窝里的宠物住在两间小屋旁边（最多同时出来 6 只）。位置选在一进小院就看得见的地方：
  // 小窝门前大路（z≈2.8）下方、长椅（3.8, 7）左边那块空草地；竖屏手机上在画面下方、提示字上面一点。
  //   - 粉色小屋一开始就有；蓝色小屋要用 unlock[1] 星砂解锁。每间可以升到 3 级（upgrade 是升到 2、3 级的星砂），
  //     能住的宠物 = capacity[等级]，升级还会多出篱笆、花圃、灯笼这些装饰。住不下的宠物在“宠物小屋”里休息（看不到）。
  //   - 在小院里点宠物：蹦一下、冒爱心；每只宠物每天第一次被摸亲密度 +petBond。
  yard: { houses: [{ x: -1.5, z: 7.5, color: 0xffb3c1 }, { x: 1.6, z: 7.5, color: 0x9fd8f0 }], maxPets: 8, scale: 0.62,
    unlock: [0, 300], upgrade: [200, 400], capacity: [0, 2, 3, 4], petBond: 1 },

  // 奶蛋孵化（0.10.143 按用户要求重做；奶鸡不再下蛋）
  //   - 奶蛋可以留着当宠物，也可以孵化。抽到重复的奶蛋会多一个蛋（不加亲密度），每种颜色的蛋分开数。
  //   - 孵化：拿出一个蛋放进孵蛋窝，hatchHours 小时后孵出一只随机的“除奶蛋以外”的宠物（结果在开始孵化时就决定）。
  //   - 颜色跟着蛋走：原色蛋 → 原色，异色蛋 → 同一种异色，炫彩蛋 → 同一种炫彩（prismToRainbow 的机会直接孵出彩虹），彩虹蛋 → 一定是彩虹。
  egg: {
    hatchHours: 12,
    maxIncubating: 3,       // 孵蛋窝最多同时孵 3 个
    prismToRainbow: 0.005,  // 炫彩奶蛋孵出彩虹宠物的概率 0.5%
    // 孵出哪种宠物（合计 = 1）：普通 5 种各 15%，稀有 3 种合计 25%
    hatch: [
      { id: 'cat', p: 0.15 },
      { id: 'dog', p: 0.15 },
      { id: 'chick', p: 0.15 },
      { id: 'fish', p: 0.15 },
      { id: 'bottle', p: 0.15 },
      { id: 'mouse', p: 0.0834 },
      { id: 'tea', p: 0.0833 },
      { id: 'poop', p: 0.0833 }
    ]
  }
};
