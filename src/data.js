'use strict';
// data.js — gameplay + encyclopedia data (pure data, no engine code)
const Data = (() => {
  const RARITY = [
    { name: '常见', color: '#9db4c6', mult: 1 }, { name: '稀有', color: '#6cc7a2', mult: 3 },
    { name: '史诗', color: '#a98fdc', mult: 8 }, { name: '传说', color: '#e8b04c', mult: 20 }];
  // zone: depth band in 摸鱼 (0 shallow … 2 deep); depthB: line depth range (m) in 垂钓; len: model length (m) in 摸鱼; w: spawn weight
  const FISH = [
    { id: 'crucian', name: '鲫鱼', sci: 'Carassius auratus', family: '鲤科 · 鲫属', rarity: 0, price: 8, kg: [.1, .8], len: .9, zone: 0, w: 10, depthB: [.3, 2.5],
      habitat: '江湖池塘静水，居水草中下层', diet: '杂食，吃昆虫、浮游生物与藻类',
      habit: '耐低温低氧，冬季仍会摄食', desc: '体侧扁而高，腹银白，无口须' },
    { id: 'tilapia', name: '罗非鱼', sci: 'Oreochromis niloticus', family: '丽鱼科 · 口孵非鲫属', rarity: 0, price: 10, kg: [.3, 2], len: 1.05, zone: 0, w: 8, depthB: [.3, 2],
      habitat: '原产非洲，暖水池塘与水库', diet: '杂食，主食藻类、浮游生物与水草',
      habit: '雌鱼口孵，把卵含在口中保护', desc: '体侧扁，背鳍长，体侧有竖斑' },
    { id: 'bream', name: '团头鲂', sci: 'Megalobrama amblycephala', family: '鲤科 · 鲂属', rarity: 0, price: 12, kg: [.3, 1.5], len: 1.0, zone: 0, w: 8, depthB: [.8, 2.6],
      habitat: '湖泊水库中下层，水草多', diet: '草食，主食水草嫩叶',
      habit: '性情温和喜成群，对低氧敏感', desc: '体高极侧扁，菱形，银灰带青' },
    { id: 'silver', name: '鲢鱼', sci: 'Hypophthalmichthys molitrix', family: '鲤科 · 鲢属', rarity: 0, price: 12, kg: [1, 10], len: 1.35, zone: 0, w: 7, depthB: [.2, 1.2],
      habitat: '湖泊中上层，近水面成群', diet: '滤食浮游植物，如硅藻绿藻',
      habit: '受惊会成群跃出水面一米高', desc: '通体银白，眼位低，腹棱锋利' },
    { id: 'carp', name: '鲤鱼', sci: 'Cyprinus carpio', family: '鲤科 · 鲤属', rarity: 0, price: 18, kg: [1, 12], len: 1.5, zone: 1, w: 9, depthB: [1, 3],
      habitat: '各类淡水底层，喜软泥水草', diet: '杂食，吃螺虾、昆虫与植物种子',
      habit: '用口须探泥觅食，寿命可达数十年', desc: '纺锤形，口边两对须，鳞大金褐' },
    { id: 'grass', name: '草鱼', sci: 'Ctenopharyngodon idella', family: '鲤科 · 草鱼属', rarity: 0, price: 20, kg: [2, 15], len: 1.7, zone: 1, w: 8, depthB: [.8, 2.6],
      habitat: '江湖中下层，喜水草丰盛', diet: '草食，主食水草与芦苇嫩叶',
      habit: '游泳迅速，上岸后挣扎剧烈', desc: '体长圆筒形，青黄带灰，鳞如网格' },
    { id: 'bighead', name: '鳙鱼', sci: 'Hypophthalmichthys nobilis', family: '鲤科 · 鳙属', rarity: 1, price: 45, kg: [2, 20], len: 1.6, zone: 1, w: 5, depthB: [.4, 1.6],
      habitat: '江湖水库中上层，水质肥沃', diet: '滤食浮游动物，兼食浮游植物',
      habit: '头极大，约占体长的三分之一', desc: '头大，体侧有不规则暗黑云斑' },
    { id: 'bass', name: '大口黑鲈', sci: 'Micropterus salmoides', family: '太阳鱼科 · 黑鲈属', rarity: 1, price: 60, kg: [.5, 5], len: 1.2, zone: 1, w: 4, depthB: [.6, 2.4],
      habitat: '湖泊水库，藏水草沉木乱石旁', diet: '肉食，伏击小鱼、虾与蛙',
      habit: '领地意识强，咬钩凶猛会甩钩', desc: '青绿带金属光，体侧一条黑纵带' },
    { id: 'snakehead', name: '乌鳢', sci: 'Channa argus', family: '鳢科 · 鳢属', rarity: 1, price: 70, kg: [1, 6], len: 1.45, zone: 1, w: 4, depthB: [.3, 2],
      habitat: '水草茂密的浅水池塘沼泽', diet: '凶猛肉食，吃鱼虾蛙与昆虫',
      habit: '能离水短时存活，护苗攻击性强', desc: '体细长似蛇头，侧有八字黑斑' },
    { id: 'yellowcat', name: '黄颡鱼', sci: 'Tachysurus fulvidraco', family: '鲿科 · 黄颡鱼属', rarity: 1, price: 55, kg: [.1, .6], len: .8, zone: 1, w: 4, depthB: [1.4, 3],
      habitat: '江河湖泊底层，昼藏石缝泥洞', diet: '杂食偏肉，吃小鱼虾与水生昆虫',
      habit: '硬刺会扎人，被抓时发出嘎嘎声', desc: '黄褐色带黑斑，头大而扁，四对须' },
    { id: 'catfish', name: '鲶鱼', sci: 'Silurus asotus', family: '鲶科 · 鲶属', rarity: 1, price: 80, kg: [1, 8], len: 1.55, zone: 2, w: 4, depthB: [1.8, 3.2],
      habitat: '江湖底层，多泥沙洞穴缓流', diet: '夜行肉食，吃鱼虾蛙与腐肉',
      habit: '夜间活跃，靠口须感知猎物', desc: '无鳞多黏液，头扁口大，须很长' },
    { id: 'loach', name: '泥鳅', sci: 'Misgurnus anguillicaudatus', family: '鳅科 · 泥鳅属', rarity: 0, price: 14, kg: [.02, .1], len: .7, zone: 2, w: 8, depthB: [2.2, 3.3],
      habitat: '稻田池塘软泥底，浅水泥厚', diet: '杂食，吃浮游生物与腐殖质',
      habit: '能用肠道呼吸，闷热时频繁上浮', desc: '细长圆柱形，浑身滑溜，五对须' },
    { id: 'mandarin', name: '鳜鱼', sci: 'Siniperca chuatsi', family: '鮨科 · 鳜属', rarity: 2, price: 160, kg: [.5, 3], len: 1.15, zone: 2, w: 2.5, depthB: [1.2, 3],
      habitat: '清澈江湖，藏石缝水草旁', diet: '只吃活鱼虾，典型伏击肉食',
      habit: '背鳍十二根强棘，对水质要求高', desc: '黄绿色，侧有暗棕斑块，过眼黑带' },
    { id: 'black', name: '青鱼', sci: 'Mylopharyngodon piceus', family: '鲤科 · 青鱼属', rarity: 2, price: 180, kg: [3, 30], len: 1.9, zone: 2, w: 2.5, depthB: [1.8, 3.2],
      habitat: '江湖底层，水质肥的开阔深水', diet: '主食螺蚌蚬，咽喉齿碾碎贝壳',
      habit: '个体可超四十公斤，藏深水难上钩', desc: '近圆筒形，青灰带黑，腹部灰白' },
    { id: 'koi', name: '锦鲤', sci: 'Cyprinus rubrofuscus', family: '鲤科 · 鲤属', rarity: 3, price: 800, kg: [1, 8], len: 1.5, zone: 2, w: 1, depthB: [.6, 2.4],
      habitat: '观赏水池与庭院，喜清水', diet: '杂食，吃藻类、昆虫与饲料',
      habit: '寿命数十年，花纹决定价值与好运', desc: '红白黑斑块像画，花纹独一无二' },
    // ---- river / reservoir / marsh species (垂钓 only: excl = never appears in 摸鱼) ----
    { id: 'mouko', name: '马口鱼', sci: 'Opsariichthys bidens', family: '鲤科 · 马口鱼属', rarity: 0, price: 25, kg: [.02, .15], len: .55, zone: 0, w: 0, excl: 1, depthB: [.3, 1.2],
      habitat: '山涧溪流浅滩，水冷氧足', diet: '肉食，捕水生昆虫与小鱼虾',
      habit: '繁殖期雄鱼现蓝绿婚姻色', desc: '口裂大，体侧蓝绿纵纹，鳍橙红' },
    { id: 'rainbow', name: '虹鳟', sci: 'Oncorhynchus mykiss', family: '鲑科 · 太平洋鲑属', rarity: 1, price: 55, kg: [.5, 5], len: 1.15, zone: 1, w: 0, excl: 1, depthB: [.4, 1.6],
      habitat: '冷水溪流水库，清澈高氧', diet: '肉食，吃水生昆虫与小鱼虾',
      habit: '中钩后连续跃水，冲刺迅猛', desc: '体侧一条粉红纵带，背鳍布黑点' },
    { id: 'lenok', name: '细鳞鲑', sci: 'Brachymystax lenok', family: '鲑科 · 细鳞鲑属', rarity: 2, price: 150, kg: [1, 6], len: 1.25, zone: 2, w: 0, excl: 1, protect: 1, depthB: [.8, 2],
      habitat: '北方冷水河，湍流石砾底', diet: '肉食，主食小鱼与水生昆虫',
      habit: '对水质极敏感，是生态指示鱼', desc: '鳞片细小，银褐色，散不规则黑斑' },
    { id: 'taimen', name: '哲罗鲑', sci: 'Hucho taimen', family: '鲑科 · 哲罗鲑属', rarity: 3, price: 900, kg: [8, 40], len: 2.0, zone: 2, w: 0, excl: 1, protect: 1, depthB: [1, 2.2],
      habitat: '寒冷大河深潭，水冷流急', diet: '顶级掠食，捕鱼、水鸟与兽',
      habit: '深潭伏击，可超五十公斤的濒危鱼', desc: '头扁如鳄，口裂极大，满布X形黑斑' },
    { id: 'culter', name: '翘嘴鲌', sci: 'Culter alburnus', family: '鲤科 · 鲌属', rarity: 1, price: 70, kg: [.5, 4], len: 1.35, zone: 1, w: 0, excl: 1, depthB: [.2, 1.6],
      habitat: '大湖水库开阔中上层', diet: '凶猛肉食，追捕小鱼与虾',
      habit: '嘴上扬善捕水面猎物，路亚热门', desc: '体细长银白，口上翘，下颌突出' },
    { id: 'ganfish', name: '鳡鱼', sci: 'Elopichthys bambusa', family: '鲤科 · 鳡属', rarity: 2, price: 260, kg: [3, 30], len: 1.9, zone: 2, w: 0, excl: 1, depthB: [.4, 2.6],
      habitat: '大江大水库的开阔水面', diet: '凶猛肉食，专追中上层小鱼',
      habit: '凶猛追猎，中钩后力量极大', desc: '鱼雷形，头尖口大，背青灰腹银白' },
    { id: 'eel', name: '黄鳝', sci: 'Monopterus albus', family: '合鳃鱼科 · 黄鳝属', rarity: 1, price: 90, kg: [.1, .8], len: 1.0, zone: 2, w: 0, excl: 1, depthB: [.5, 1.6],
      habitat: '稻田沼泽泥洞，昼伏夜出', diet: '肉食，吃鱼虾、蚯蚓与昆虫',
      habit: '能钻窄洞，幼时雌性长大变雄', desc: '体圆如蛇，无鳞无鳍，黄褐带黑斑' }
  ];
  const byId = {}; FISH.forEach(f => byId[f.id] = f);

  const RODS = [
    { id: 'bamboo', name: '青竹竿', price: 0, power: 1.0, desc: '入门竹竿，收放线速度适中' },
    { id: 'carbon', name: '碳影 Pro', price: 6500, power: 1.25, desc: '碳纤维竿，提竿窗口更宽' },
    { id: 'titan', name: '深海钛合金', price: 25000, power: 1.6, desc: '出钩极快，提竿窗口最宽' }];
  const HOOKS = [
    { id: 'iron', name: '铁钩', price: 0, radius: 1.0, desc: '普通铁钩' },
    { id: 'big', name: '加大钩', price: 3200, radius: 1.3, desc: '判定范围 +30%，更易勾中' },
    { id: 'gold', name: '金钩', price: 12000, radius: 1.6, desc: '判定范围 +60%，几乎不空' }];
  // price is per portion; the shop lets you pick the number of portions
  const BAITS = [
    { id: 'worm', name: '蚯蚓', price: 20, boost: 1.4, desc: '活饵，稀有鱼出现率 ×1.4' },
    { id: 'sweet', name: '香饵', price: 70, boost: 2.0, desc: '窝料，稀有鱼出现率 ×2.0' },
    { id: 'secret', name: '秘制饵', price: 280, boost: 2.2, desc: '独门配方，稀有鱼出现率 ×2.2' }];
  const ITEMS = [
    { id: 'energy', name: '体力饮料', price: 900, desc: '立刻恢复 30 点体力' },
    { id: 'hourglass', name: '沙漏', price: 240, desc: '摸鱼每关时间 +45 秒' },
    { id: 'refill', name: '体力补满', gem: 18, desc: '消耗钻石，体力立刻补满' },
    { id: 'feed', name: '鱼粮', price: 3, desc: '水族箱投喂，按体重每次消耗 1~3 份' }];

  // single-use fishing gear for 浅水垂钓: pick one in the round slot, tap to use (durations in seconds)
  const GEAR = [
    { id: 'sonar', name: '探鱼器', price: 400, dur: 45, desc: '45 秒显示浮漂周围鱼群' },
    { id: 'g_fish', name: '腥香窝料', price: 120, flavor: 0, desc: '约 110 秒窝点，诱鲶、黄颡' },
    { id: 'g_wine', name: '酒香窝料', price: 120, flavor: 1, desc: '约 110 秒窝点，诱鲤、草鱼' },
    { id: 'g_sweet', name: '酸甜窝料', price: 120, flavor: 2, desc: '约 110 秒窝点，诱鲫、鳊' },
    { id: 'baro', name: '气压计', price: 250, dur: 90, desc: '90 秒显示天气与剩余时间' },
    { id: 'glasses', name: '偏光镜', price: 300, dur: 60, desc: '60 秒金环提示提竿时机' },
    { id: 'line', name: '强力线', price: 350, desc: '遛鱼时线强度大增不易断' },
    { id: 'net', name: '抄网', price: 500, desc: '遛鱼时体力要求减半' }];
  // fishing locations: fish = species weights, king = this place's 鱼王, bed = lake-bed depth model (m), hard = difficulty multiplier, flow = current (m/s)
  const SCENES = [
    { id: 'lake', name: '静水湖畔', en: 'QUIET LAKE', stars: 1, lv: '简单', win: 1.2, val: 1, hard: 1, desc: '湖面平静，鱼种多，适合入门', dmin: .3, dmax: 3.3, dk: 1, bed: { base: .9, slope: .115, lo: .8, hi: 3.3 }, flow: [0, 0], shore: 5.4,
      king: { id: 'black', name: '老龙', mul: 2.2 }, fish: { crucian: 10, tilapia: 8, bream: 8, silver: 7, carp: 9, grass: 8, bighead: 5, bass: 4, snakehead: 4, yellowcat: 4, catfish: 4, loach: 8, mandarin: 2.5, black: 2.5, koi: 1 } },
    { id: 'stream', name: '山涧溪流', en: 'MOUNTAIN STREAM', stars: 2, lv: '稍难', win: 1.05, val: 1.15, hard: 1.2, desc: '冷水急溪，鱼警觉，深潭有河神', dmin: .3, dmax: 1.9, dk: .55, bed: { base: .5, slope: .045, lo: .45, hi: 1.7 }, flow: [1.5, 0], shore: 4.4,
      king: { id: 'taimen', name: '河神', mul: 1.5 }, fish: { mouko: 12, rainbow: 7, lenok: 3, loach: 6, yellowcat: 3, mandarin: 1.5, crucian: 3 } },
    { id: 'marsh', name: '芦苇沼泽', en: 'REED MARSH', stars: 3, lv: '困难', win: .92, val: 1.4, hard: 1.25, desc: '芦苇丛生，常年起雾，黑鱼最凶', dmin: .3, dmax: 1.7, dk: .5, bed: { base: .45, slope: .05, lo: .4, hi: 1.5 }, flow: [0, 0], shore: 4.4,
      king: { id: 'snakehead', name: '黑煞', mul: 2.6 }, fish: { snakehead: 6, eel: 6, loach: 8, yellowcat: 5, catfish: 4, crucian: 8, tilapia: 4, mandarin: 1.5, koi: .4 } },
    { id: 'reservoir', name: '深水水库', en: 'DEEP RESERVOIR', stars: 4, lv: '极难', win: .8, val: 1.75, hard: 1.4, desc: '水深浪大，鱼大劲足，盛产水老虎', dmin: .3, dmax: 4, dk: 1.25, bed: { base: 1.7, slope: .16, lo: 1.5, hi: 3.9 }, flow: [0, 0], shore: 3.8,
      king: { id: 'ganfish', name: '水库一霸', mul: 1.4 }, fish: { silver: 9, bighead: 8, grass: 6, black: 3, carp: 6, culter: 6, bass: 4, ganfish: 2, bream: 5 } }];

  // 水族箱：默认 10 条，每次扩容 +5 条，价格随容量递增
  const TANK = { cap0: 10, step: 5, capMax: 30, capCost: cap => Math.round(600 * Math.pow(1.7, Math.max(0, (cap - 10) / 5))) };
  // infinite: 测试开关，true 时购买/修复不扣货币（正式版必须为 false）
  const CFG = {
    voyageEnabled: true,
    energyMax: 100, energyRegenSec: 240, costA: 10, costB: 15, timeA: 180, timeB: 600, penaltyMouse: 5, infinite: false
  };
  return { FISH, byId, RARITY, RODS, HOOKS, BAITS, ITEMS, GEAR, SCENES, TANK, byScene: SCENES.reduce((m, s) => { m[s.id] = s; return m; }, {}), byGear: GEAR.reduce((m, g) => { m[g.id] = g; return m; }, {}), CFG };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Data = Data;
