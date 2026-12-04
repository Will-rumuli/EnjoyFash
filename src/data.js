'use strict';
// data.js — gameplay + encyclopedia data (pure data, no engine code)
const Data = (() => {
  const RARITY = [
    { name: '常见', color: '#9db4c6', mult: 1 }, { name: '稀有', color: '#6cc7a2', mult: 3 },
    { name: '史诗', color: '#a98fdc', mult: 8 }, { name: '传说', color: '#e8b04c', mult: 20 }];
  // zone: depth band in 摸鱼 (0 shallow … 2 deep); depthB: line depth range (m) in 垂钓; len: model length (m) in 摸鱼; w: spawn weight
  const FISH = [
    { id: 'crucian', name: '鲫鱼', sci: 'Carassius auratus', family: '鲤科 · 鲫属', rarity: 0, price: 8, kg: [.1, .8], len: .9, zone: 0, w: 10, depthB: [.3, 2.5],
      habitat: '江河、湖泊、池塘的静水或缓流水域，多栖息于水草丰茂的中下层。', diet: '杂食，喜食水生昆虫、浮游生物、藻类和有机碎屑。',
      habit: '适应力极强，耐低温、耐低氧，冬季仍会摄食；常成小群活动，是最普遍的淡水鱼之一。', desc: '体侧扁而高，背部灰黑带金属光泽，腹部银白，没有口须是与鲤鱼最明显的区别。' },
    { id: 'tilapia', name: '罗非鱼', sci: 'Oreochromis niloticus', family: '丽鱼科 · 口孵非鲫属', rarity: 0, price: 10, kg: [.3, 2], len: 1.05, zone: 0, w: 8, depthB: [.3, 2],
      habitat: '原产非洲，现广泛养殖于温暖的淡水池塘、水库，喜欢水温 25~32℃。', diet: '杂食，以藻类、浮游生物和水草为主。',
      habit: '雌鱼有口孵习性，会把受精卵和幼鱼含在口中保护；低于 12℃易冻伤。', desc: '体侧扁，体侧有数条不明显的竖斑，背鳍很长，前半部有硬棘。' },
    { id: 'bream', name: '团头鲂', sci: 'Megalobrama amblycephala', family: '鲤科 · 鲂属', rarity: 0, price: 12, kg: [.3, 1.5], len: 1.0, zone: 0, w: 8, depthB: [.8, 2.6],
      habitat: '湖泊、水库的中下层，喜欢有水草的宽阔水域，又称“武昌鱼”。', diet: '草食性，吃水草、嫩叶，也吃少量底栖动物。',
      habit: '性情温和、喜成群，对低氧较敏感；肉质细嫩，是知名的淡水经济鱼类。', desc: '体高而极侧扁，呈菱形，通体银灰色带青，头小口小。' },
    { id: 'silver', name: '鲢鱼', sci: 'Hypophthalmichthys molitrix', family: '鲤科 · 鲢属', rarity: 0, price: 12, kg: [1, 10], len: 1.35, zone: 0, w: 7, depthB: [.2, 1.2],
      habitat: '江河湖泊的中上层水域，常在水面附近成群游动。', diet: '滤食性，鳃耙细密，主要滤食浮游植物（硅藻、绿藻）。',
      habit: '性情活泼，受惊后会成群跃出水面，高度可达 1 米以上。', desc: '体侧扁，通体银白，眼位偏低，腹部有锋利的腹棱。' },
    { id: 'carp', name: '鲤鱼', sci: 'Cyprinus carpio', family: '鲤科 · 鲤属', rarity: 0, price: 18, kg: [1, 12], len: 1.5, zone: 1, w: 9, depthB: [1, 3],
      habitat: '几乎所有淡水水域都能生存，偏爱底质松软、水草多的缓流或静水底层。', diet: '杂食，吃螺、虾、水生昆虫、植物种子和底泥中的有机物。',
      habit: '会用口须探测并拱泥觅食；适应力强，寿命可达数十年，是传统的吉祥鱼。', desc: '体呈纺锤形，口边有 2 对须，背鳍和臀鳍有一根带锯齿的硬刺，鳞大而金褐。' },
    { id: 'grass', name: '草鱼', sci: 'Ctenopharyngodon idella', family: '鲤科 · 草鱼属', rarity: 0, price: 20, kg: [2, 15], len: 1.7, zone: 1, w: 8, depthB: [.8, 2.6],
      habitat: '江河湖泊的中下层，喜欢水草丰盛的开阔水域。', diet: '典型的草食鱼，吃水草、旱草、芦苇嫩叶，食量很大，一天可吃相当于体重 40% 的草。',
      habit: '生长极快，游泳迅速有力；被钓上岸后挣扎剧烈，是四大家鱼之一。', desc: '体长而圆筒形，青黄带灰，鳞片边缘有深色轮廓，像织成的网格。' },
    { id: 'bighead', name: '鳙鱼', sci: 'Hypophthalmichthys nobilis', family: '鲤科 · 鳙属', rarity: 1, price: 45, kg: [2, 20], len: 1.6, zone: 1, w: 5, depthB: [.4, 1.6],
      habitat: '江河、湖泊、水库的中上层，常活动于水质肥沃的开阔水面。', diet: '滤食性，主要滤食浮游动物（轮虫、枝角类），兼食浮游植物。',
      habit: '性情温顺迟缓，不爱跳跃；头部极大，约占体长的三分之一，俗称“胖头鱼”“花鲢”。', desc: '头大，体侧有不规则的暗黑色云斑，腹部灰白。' },
    { id: 'bass', name: '大口黑鲈', sci: 'Micropterus salmoides', family: '太阳鱼科 · 黑鲈属', rarity: 1, price: 60, kg: [.5, 5], len: 1.2, zone: 1, w: 4, depthB: [.6, 2.4],
      habitat: '原产北美，现广泛分布于湖泊、水库，喜欢水草、沉木、乱石等隐蔽物附近。', diet: '凶猛的肉食鱼，捕食小鱼、虾和蛙类，常伏击猎物。',
      habit: '领地意识强，咬钩凶猛并会跃出水面甩钩，是路亚钓鱼最受欢迎的对象。', desc: '体呈纺锤形，青绿带金属光泽，体侧有一条黑色纵带，口裂大，上颌延伸过眼后缘。' },
    { id: 'snakehead', name: '乌鳢', sci: 'Channa argus', family: '鳢科 · 鳢属', rarity: 1, price: 70, kg: [1, 6], len: 1.45, zone: 1, w: 4, depthB: [.3, 2],
      habitat: '水草茂密的池塘、沼泽、湖泊浅水区，俗称“黑鱼”。', diet: '凶猛肉食，吃鱼、虾、蛙、水生昆虫，甚至小水鸟。',
      habit: '有辅助呼吸器官，可短时间离水生存；亲鱼会护卫鱼苗，攻击性极强。', desc: '体细长，近圆筒形，头似蛇头，体侧有“8”字形黑斑，背鳍和臀鳍极长。' },
    { id: 'yellowcat', name: '黄颡鱼', sci: 'Tachysurus fulvidraco', family: '鲿科 · 黄颡鱼属', rarity: 1, price: 55, kg: [.1, .6], len: .8, zone: 1, w: 4, depthB: [1.4, 3],
      habitat: '江河、湖泊底层，白天藏在石缝或泥洞，夜间觅食，俗称“黄辣丁”。', diet: '杂食，偏肉食，吃小鱼、虾、螺和水生昆虫。',
      habit: '背鳍和胸鳍各有一根硬刺，被抓时会发出“嘎嘎”声并张刺，要小心。', desc: '体黄褐，有不规则的黑褐色斑块，头大而扁，口边有 4 对须。' },
    { id: 'catfish', name: '鲶鱼', sci: 'Silurus asotus', family: '鲶科 · 鲶属', rarity: 1, price: 80, kg: [1, 8], len: 1.55, zone: 2, w: 4, depthB: [1.8, 3.2],
      habitat: '江河、湖泊的底层，喜欢有泥沙、洞穴和水草的缓流区。', diet: '夜行性肉食，吃小鱼、虾、蛙，也吃腐肉。',
      habit: '白天隐匿，夜间活跃，靠须感知猎物；传说它对地震有预感。', desc: '体表无鳞，光滑多黏液，头扁口大，有 2 对口须，上颌须很长，臀鳍很长。' },
    { id: 'loach', name: '泥鳅', sci: 'Misgurnus anguillicaudatus', family: '鳅科 · 泥鳅属', rarity: 0, price: 14, kg: [.02, .1], len: .7, zone: 2, w: 8, depthB: [2.2, 3.3],
      habitat: '稻田、池塘、沟渠的软泥底层，喜欢浅而泥厚的静水。', diet: '杂食，吃浮游生物、水生昆虫、藻类和腐殖质。',
      habit: '能用肠道辅助呼吸，水中缺氧时会窜到水面吞气；天气闷热、气压低时会频繁上浮。', desc: '体细长呈圆柱形，浑身滑溜，口边有 5 对须，体表有细小的黑点。' },
    { id: 'mandarin', name: '鳜鱼', sci: 'Siniperca chuatsi', family: '鮨科 · 鳜属', rarity: 2, price: 160, kg: [.5, 3], len: 1.15, zone: 2, w: 2.5, depthB: [1.2, 3],
      habitat: '水质清澈、水草和石块多的江河湖泊，喜欢藏在水底的障碍物旁，又名“桂花鱼”。', diet: '只吃活的小鱼虾，是典型的伏击型肉食鱼。',
      habit: '白天隐蔽，早晚觅食；背鳍有 12 根强棘，被刺伤很疼；对水质要求很高。', desc: '体高侧扁，口大，下颌突出，黄绿色，体侧有不规则的暗棕色斑块和一条穿过眼的黑带。' },
    { id: 'black', name: '青鱼', sci: 'Mylopharyngodon piceus', family: '鲤科 · 青鱼属', rarity: 2, price: 180, kg: [3, 30], len: 1.9, zone: 2, w: 2.5, depthB: [1.8, 3.2],
      habitat: '江河湖泊的底层，喜欢水质较肥的开阔水域，是“四大家鱼”之首。', diet: '主要吃螺蛳、蚌、蚬等软体动物，靠发达的咽喉齿碾碎贝壳。',
      habit: '生长迅速，个体可达 40 公斤以上；喜欢栖息深水，不易上钩。', desc: '体长近圆筒形，青灰略带黑色，背部更深，腹部灰白，鳍灰黑。' },
    { id: 'koi', name: '锦鲤', sci: 'Cyprinus rubrofuscus', family: '鲤科 · 鲤属', rarity: 3, price: 800, kg: [1, 8], len: 1.5, zone: 2, w: 1, depthB: [.6, 2.4],
      habitat: '观赏水池、庭院，也有逃逸野化个体；偏爱清澈水质。', diet: '杂食，吃藻类、昆虫、小虾和人工饲料。',
      habit: '寿命可达数十年，最长记录超过 200 岁（有争议）；颜色花纹决定品种和价值，被视为好运的象征。', desc: '体色鲜艳，红、白、黑相间的斑块像一幅画，每条花纹都独一无二。' },
    // ---- river / reservoir / marsh species (垂钓 only: excl = never appears in 摸鱼) ----
    { id: 'mouko', name: '马口鱼', sci: 'Opsariichthys bidens', family: '鲤科 · 马口鱼属', rarity: 0, price: 25, kg: [.02, .15], len: .55, zone: 0, w: 0, excl: 1, depthB: [.3, 1.2],
      habitat: '山涧溪流和清澈河流的浅滩，喜欢水温较低、含氧量高的流水。', diet: '肉食性，捕食水生昆虫、落水的陆生昆虫和小鱼虾，常在水面追逐。',
      habit: '繁殖期雄鱼体侧出现鲜艳的蓝绿色婚姻色与“珠星”；反应灵敏，成群在激流边觅食，是溪流钓的常客。', desc: '体侧扁而长，口大，口裂可达眼前缘，体侧有 10 余条蓝绿色的垂直条纹，臀鳍和胸鳍橙红。' },
    { id: 'rainbow', name: '虹鳟', sci: 'Oncorhynchus mykiss', family: '鲑科 · 太平洋鲑属', rarity: 1, price: 55, kg: [.5, 5], len: 1.15, zone: 1, w: 0, excl: 1, depthB: [.4, 1.6],
      habitat: '原产北美西部，现广泛养殖于水温低于 20℃ 的冷水溪流和水库，要求水质清澈、溶氧高。', diet: '肉食性，吃水生昆虫、小鱼、虾，也吃落入水中的昆虫。',
      habit: '咬钩后常会连续跃出水面，冲刺迅猛，是冷水路亚与飞蝇钓的名鱼；水温高于 24℃ 便难以生存。', desc: '体呈纺锤形，体侧有一条宽阔的粉红色纵带，背部与鳍上布满黑色小斑点，故名“虹”鳟。' },
    { id: 'lenok', name: '细鳞鲑', sci: 'Brachymystax lenok', family: '鲑科 · 细鳞鲑属', rarity: 2, price: 150, kg: [1, 6], len: 1.25, zone: 2, w: 0, excl: 1, depthB: [.8, 2],
      habitat: '我国东北和西北寒冷山区的冷水河流，喜欢水流湍急、石砾底质的河段。', diet: '肉食，主食小型鱼类、水生昆虫和蛙类，夏季也吃落入水中的陆生昆虫。',
      habit: '对水质和水温极敏感，是冷水河流生态健康的“指示鱼”；国家二级保护动物，只可拍照放生。', desc: '体长而侧扁，鳞片细小，体色银褐，背部与体侧散布不规则的黑斑，腹鳍橙红。' },
    { id: 'taimen', name: '哲罗鲑', sci: 'Hucho taimen', family: '鲑科 · 哲罗鲑属', rarity: 3, price: 900, kg: [8, 40], len: 2.0, zone: 2, w: 0, excl: 1, depthB: [1, 2.2],
      habitat: '黑龙江、额尔齐斯河等寒冷大河的深潭，是我国淡水冷水鱼中体型最大的肉食鱼，被称为“水怪”。', diet: '凶猛的顶级掠食者，捕食鱼类，也会袭击水鸟和小型哺乳动物。',
      habit: '性情孤僻，多占据深潭伏击；成年个体可超过 50 公斤，对水质和栖息地要求极苛刻，被列为濒危物种。', desc: '体长近圆筒形，头部扁平如鳄，口裂极大，体色青灰带紫，满布 X 形小黑斑，尾鳍红褐。' },
    { id: 'culter', name: '翘嘴鲌', sci: 'Culter alburnus', family: '鲤科 · 鲌属', rarity: 1, price: 70, kg: [.5, 4], len: 1.35, zone: 1, w: 0, excl: 1, depthB: [.2, 1.6],
      habitat: '大型湖泊、水库和江河的开阔中上层水域，喜欢在水面追逐小鱼。', diet: '凶猛肉食，主要吃小型鱼类和虾，常成群驱赶鱼群捕食。',
      habit: '行动迅速，上扬的嘴适合摄食水面的猎物；是淡水路亚的热门对象，俗称“白鱼”。', desc: '体细长侧扁，银白发亮，口上翘近乎垂直，下颌突出，臀鳍长，尾鳍深叉。' },
    { id: 'ganfish', name: '鳡鱼', sci: 'Elopichthys bambusa', family: '鲤科 · 鳡属', rarity: 2, price: 260, kg: [3, 30], len: 1.9, zone: 2, w: 0, excl: 1, depthB: [.4, 2.6],
      habitat: '大江大河和大型水库的开阔水域，是我国淡水中游泳速度最快的鱼类之一。', diet: '凶猛的肉食鱼，专门追捕鲢、鳙、鲫等中上层小鱼，被称为“水中猎豹”。',
      habit: '喜欢在开阔水面追逐猎物，攻击时可形成明显的水花；性极凶猛，上钩后力量极大，俗称“水老虎”。', desc: '体呈长鱼雷形，头尖长，口裂大而平直，体背青灰，腹部银白，尾鳍深叉。' },
    { id: 'eel', name: '黄鳝', sci: 'Monopterus albus', family: '合鳃鱼科 · 黄鳝属', rarity: 1, price: 90, kg: [.1, .8], len: 1.0, zone: 2, w: 0, excl: 1, depthB: [.5, 1.6],
      habitat: '稻田、沼泽、池塘的泥洞，白天躲在洞中，夜晚出洞觅食。', diet: '肉食性，吃小鱼、虾、蚯蚓和水生昆虫。',
      habit: '身体柔软能钻入窄洞，用口腔和咽部的黏膜辅助呼吸；有性逆转习性，幼时为雌性，长大后变为雄性。', desc: '体圆如蛇，无鳞无胸腹鳍，体表光滑黏滑，黄褐色并带黑褐色斑点。' }
  ];
  const byId = {}; FISH.forEach(f => byId[f.id] = f);

  const RODS = [
    { id: 'bamboo', name: '青竹竿', price: 0, power: 1.0, desc: '朴素耐用的入门竹竿，收放线速度适中。' },
    { id: 'carbon', name: '碳影 Pro', price: 6500, power: 1.25, desc: '碳纤维竿身，出钩收钩更快，咬钩提竿窗口更宽。' },
    { id: 'titan', name: '深海钛合金', price: 25000, power: 1.6, desc: '顶级钛合金竿，出钩收钩极快，提竿窗口最宽。' }];
  const HOOKS = [
    { id: 'iron', name: '铁钩', price: 0, radius: 1.0, desc: '普通铁钩。' },
    { id: 'big', name: '加大钩', price: 3200, radius: 1.3, desc: '钩子判定范围 +30%，更容易勾到鱼。' },
    { id: 'gold', name: '金钩', price: 12000, radius: 1.6, desc: '钩子判定范围 +60%，几乎不会勾空。' }];
  // price is per portion; the shop lets you pick the number of portions
  const BAITS = [
    { id: 'worm', name: '蚯蚓', price: 60, boost: 1.4, desc: '最常用的活饵。稀有鱼出现率 ×1.4。' },
    { id: 'sweet', name: '香饵', price: 150, boost: 2.0, desc: '酒香与蜜糖调配的窝料。稀有鱼出现率 ×2.0。' },
    { id: 'secret', name: '秘制饵', price: 300, boost: 3.0, desc: '老渔夫的独门配方。稀有鱼出现率 ×3.0。' }];
  const ITEMS = [
    { id: 'energy', name: '体力饮料', price: 600, desc: '使用后立刻恢复 30 点体力。' },
    { id: 'hourglass', name: '沙漏', price: 1200, desc: '开始摸鱼时自动使用，本局时间 +20 秒。' },
    { id: 'refill', name: '体力补满', gem: 10, desc: '消耗钻石，体力立刻补满。' }];

  // single-use fishing gear for 浅水垂钓: pick one in the round slot, tap to use (durations in seconds)
  const GEAR = [
    { id: 'sonar', name: '探鱼器', price: 400, dur: 45, desc: '45 秒内在左上角显示浮漂周围的鱼群：位置与水层一目了然。' },
    { id: 'g_fish', name: '腥香窝料', price: 120, flavor: 0, desc: '在浮漂处打下窝点，约 110 秒。腥香口味吸引鲶、黄颡、乌鳢等。' },
    { id: 'g_wine', name: '酒香窝料', price: 120, flavor: 1, desc: '在浮漂处打下窝点，约 110 秒。酒香口味吸引鲤、草、青鱼等。' },
    { id: 'g_sweet', name: '酸甜窝料', price: 120, flavor: 2, desc: '在浮漂处打下窝点，约 110 秒。酸甜口味吸引鲫、鳊、罗非等。' },
    { id: 'baro', name: '气压计', price: 250, dur: 90, desc: '90 秒内显示接下来的天气与剩余时间，雨前鱼口好，可提前布置。' },
    { id: 'glasses', name: '偏光镜', price: 300, dur: 60, desc: '60 秒内咬钩的黄金窗口会亮起金环，更容易抓准提竿时机。' },
    { id: 'line', name: '强力线', price: 350, desc: '用于下一次遛鱼：线的承受力大幅提高，不易断线。' },
    { id: 'net', name: '抄网', price: 500, desc: '用于下一次遛鱼：鱼的体力要求降低一半，更快抄入网中。' }];
  // fishing locations: fish = species weights, king = this place's 鱼王, bed = lake-bed depth model (m), hard = difficulty multiplier, flow = current (m/s)
  const SCENES = [
    { id: 'lake', name: '静水湖畔', en: 'QUIET LAKE', stars: 1, lv: '简单', win: 1.2, val: 1, hard: 1, desc: '开阔平静的湖面，木栈桥伸入水中。鱼种丰富，适合入门。', dmin: .3, dmax: 3.3, dk: 1, bed: { base: .9, slope: .115, lo: .8, hi: 3.3 }, flow: [0, 0], shore: 5.4,
      king: { id: 'black', name: '老龙', mul: 2.2 }, fish: { crucian: 10, tilapia: 8, bream: 8, silver: 7, carp: 9, grass: 8, bighead: 5, bass: 4, snakehead: 4, yellowcat: 4, catfish: 4, loach: 8, mandarin: 2.5, black: 2.5, koi: 1 } },
    { id: 'stream', name: '山涧溪流', en: 'MOUNTAIN STREAM', stars: 2, lv: '稍难', win: 1.05, val: 1.15, hard: 1.2, desc: '清澈湍急的冷水溪，水浅流快，鱼灵敏又警觉。有冷水名鱼虹鳟，深潭里传说有“河神”。', dmin: .3, dmax: 1.9, dk: .55, bed: { base: .5, slope: .045, lo: .45, hi: 1.7 }, flow: [1.5, 0], shore: 4.4,
      king: { id: 'taimen', name: '河神', mul: 1.5 }, fish: { mouko: 12, rainbow: 7, lenok: 3, loach: 6, yellowcat: 3, mandarin: 1.5, crucian: 3 } },
    { id: 'marsh', name: '芦苇沼泽', en: 'REED MARSH', stars: 3, lv: '困难', win: .92, val: 1.4, hard: 1.25, desc: '水浅泥厚，芦苇与睡莲丛生，常年起雾。鱼躲在草缝里，咬口刁钻，黑鱼最凶。', dmin: .3, dmax: 1.7, dk: .5, bed: { base: .45, slope: .05, lo: .4, hi: 1.5 }, flow: [0, 0], shore: 4.4,
      king: { id: 'snakehead', name: '黑煞', mul: 2.6 }, fish: { snakehead: 6, eel: 6, loach: 8, yellowcat: 5, catfish: 4, crucian: 8, tilapia: 4, mandarin: 1.5, koi: .4 } },
    { id: 'reservoir', name: '深水水库', en: 'DEEP RESERVOIR', stars: 4, lv: '极难', win: .8, val: 1.75, hard: 1.4, desc: '群山环抱的大水库，水深浪大，鱼个头大、力量足。水面追逐的鳡鱼是传说中的“水老虎”。', dmin: .3, dmax: 4, dk: 1.25, bed: { base: 1.7, slope: .16, lo: 1.5, hi: 3.9 }, flow: [0, 0], shore: 3.8,
      king: { id: 'ganfish', name: '水库一霸', mul: 1.4 }, fish: { silver: 9, bighead: 8, grass: 6, black: 3, carp: 6, culter: 6, bass: 4, ganfish: 2, bream: 5 } }];

  // infinite: 测试开关，true 时购买/修复不扣货币（正式版必须为 false）
  const CFG = { energyMax: 100, energyRegenSec: 360, costA: 10, costB: 15, timeA: 180, timeB: 600, penaltyMouse: 5, infinite: false };  return { FISH, byId, RARITY, RODS, HOOKS, BAITS, ITEMS, GEAR, SCENES, byScene: SCENES.reduce((m, s) => { m[s.id] = s; return m; }, {}), byGear: GEAR.reduce((m, g) => { m[g.id] = g; return m; }, {}), CFG };
})();

// 微信小游戏：模块作用域内声明不会自动全局，这里显式挂到 GameGlobal 供其他源文件按原有顺序访问
GameGlobal.Data = Data;
