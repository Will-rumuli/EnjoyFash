'use strict';
// 微信小游戏入口：按网页版 index.html 中 SRC 的顺序加载各源文件。
// 源文件本身是共享作用域的普通脚本，这里通过 require 顺序执行 + GameGlobal 导出保持原有依赖顺序与 API 不变。
require('./lib/weapp-adapter.js');

const THREE = require('./lib/three.min.js');
GameGlobal.THREE = THREE;

require('./src/platform.js');
require('./src/procgen.js');
require('./src/gfx.js');
require('./src/atmo.js');
require('./src/data.js');
require('./src/util.js');
require('./src/trees.js');
require('./src/fish3d.js');
require('./src/env.js');
require('./src/rod.js');
require('./src/items3d.js');
require('./src/ill3d.js');
require('./src/save.js');
require('./src/cloud.js');
require('./src/rank.js');
require('./src/quests.js');
require('./src/audio.js');
require('./src/art.js');
require('./src/ui.js');
require('./src/post.js');
require('./src/scenes.js');
require('./src/lake.js');
require('./src/sea.js');
require('./src/mine.js');
require('./src/fishing.js');
require('./src/tank.js');
require('./src/voyageWorld.js');
require('./src/voyageFlora.js');
require('./src/voyageCoast.js');
require('./src/voyageHarbor.js');
require('./src/voyageActors.js');
require('./src/voyageModels.js');
require('./src/voyageFX.js');
require('./src/voyageScene.js');
require('./src/voyageUI.js');
require('./src/voyage.js');
require('./src/screens.js');
require('./src/tutorial.js');
require('./src/main.js');
