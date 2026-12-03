# 《三四山河》全阶段开发执行工单（GPT 施工版 · 外部审核交付规范）

> **给执行者（GPT）的工作指令**：
> - 你是本项目的 **专职开发与建模实施工程师**。
> - **只需严格按本工单逐阶段落地代码、3D 资产脚本与单元测试，不要花费篇幅写自我评审、空泛总结或擅自删改需求。**
> - 每完成一个 Phase（建议一次只做 1 个 Phase，避免超长改动失控），请严格按文末「交付交接单」提交修改文件清单与本地测试输出，由 **外部审核官（Antigravity）** 负责自动化测试、真机 Chrome 实测、逐帧截图验收与线上发布审核。

---

## 0. 仓库基线与不可违背的 6 条红线（违反任意一条直接打回）

- **仓库目录**：`/Users/chaoyuzhang/Documents/claude/yunhai-temple-claude`（分支 `claude/work`，基线 commit `65fac1b`）
- **部署形态**：Cloudflare Workers 静态资源 + Durable Objects（`wrangler.jsonc` 入口为 `server/worker.js`），线上地址 `https://sansitemple.com`。

### 红线清单
1. **零前端打包工具 / 零 npm 运行时依赖**：必须保持纯原生 Browser ES Modules + 本地 `three.module.min.js` + `vendor/GLTFLoader.js` + `vendor/meshopt_decoder.module.js` + `vendor/RGBELoader.js`，严禁引入 Webpack/Vite/React/npm 依赖破坏静态直出。
2. **严禁回退以下 5 项已修复线上核心问题**：
   - 角色奔跑时头部俯仰/偏航必须每帧清零并硬限位 `±0.35 rad`（严禁复现走路转头 360°）；
   - NPC 必须保持隐藏钟形硬裙 `figure.skirt`、露出双骨骼 IK 裤腿 `figure:legs` 与开衩衣摆，并采样真实地形高度（严禁复现“马桶步态”）；
   - 三四镇 `town-campus` 严禁落回水面 `WATER_SURFACE_Y = -3.5` 以下，且全境 74+ 座建筑与台地必须保持花岗岩/青石挡墙贴地与 `THREE.DoubleSide` 屋面（严禁穿模/泡水/悬空）；
   - `combat.start({ foeNpc, onDone })` 实时战斗、`KeyF` 实战攻击与 `KeyE` 礼节拆招必须完整可用且不与交互弹窗冲突；
   - 仓库现有 **272+ 项 Node 单元测试（`node --test tests/*.test.mjs`）必须 100% 保持通过**，且每新增一个功能模块必须同步编写 `.test.mjs` 单测。
3. **性能红线**：PC Chrome 实机运行 `≥ 50 FPS`，手机视口 `≥ 45 FPS`，`0` console/page errors，首帧可玩路径下载 `< 8MB`。
4. **隐私与账号硬红线**：
   - 用户照片 3D 换脸必须 **100% 浏览器端侧本地合成，原图永不上传任何服务器**，并提供一键清除缓存按钮；
   - 云端账号 **只允许「游客 3 秒直进 + 纯邮箱验证码（OTP/Magic Link）绑定同步」**，严禁接入手机号短信或微信 OAuth。
5. **剧情一条不能删减**：**5 幕主线 + 4 大副线 + 5 条无红点隐藏线（含压轴「齐天大圣线」）** 必须全部完整实现。
6. **复用既有模块，禁止随意另起重复文件**：优先基于下表已有文件扩展接口。

### 现有代码库关键文件索引（Ground Truth）
| 职责 | 现有文件路径 | 已有关键导出 / 作用 |
| :--- | :--- | :--- |
| 主入口与渲染循环 | `index.html`, `world/entry.css`, `world/title-atmosphere.js`, `world/cinematic-pipeline.js` | 首页、Three.js 场景主循环、角色控制、UI 挂载 |
| 大世界地形与构建 | `world/openworld.js`, `world/openworld-site-repair.js`, `world/openworld-landmarks.js` | `SpatialTerrainIndex`, `repairBuildingSites`, `preloadOpenWorldAsset`, `createOpenWorldBuilder`, `buildSculptedOpenWorldLandmarks` |
| 古建与街区/植被 | `world/openworld-architecture.js` | `buildSweptChineseArchitecture`, `extractForestAnchors`, `buildInstancedForestAndRocks`, `buildSettlementStreetscape` |
| NPC、执法与交通 | `world/openworld-life.js`, `world/openworld-ai.js`, `world/npc-schedule.js`, `world/npc-reactions.js` | `OPENWORLD_RESIDENTS`, `SECT_ENFORCERS`, `buildOpenWorldLife`, `createReputationSystem`, `ROADSIDE_ENCOUNTERS` |
| 战斗与动作反馈 | `world/combat.js`, `world/openworld-vfx.js`, `world/openworld-physics.js`, `world/haptic-feedback.js` | `COMBAT_STANCES`, `createCombatClock`, `createCombatController` |
| 现有任务与叙事 | `world/openworld-quests.js`, `world/river-case.js`, `world/atlas-data.js`, `world/openworld-hud.js` | `SECT_GOVERNANCE`, `OPENWORLD_COMMISSIONS`, `createOpenWorldQuestSystem`, `riverStations`, `createOpenWorldRadar` |
| 声音系统 | `world/soundscape.js`, `world/route-audio.js`, `world/social-audio.js`, `world/qin-audio.js` | `computeSoundscapeMix`, `createWorldSoundscape` |
| 角色骨架与换装 | `characters/full-skeleton.js`, `characters/wardrobe.js`, `characters/visitor-head.js`, `characters/costume.js`, `characters/motion.js` | `createLocomotionMachine`, `garments`, `dressPortrait`, `visitor-male.glb`, `visitor-female.glb` |
| 3D 离线雕刻工具 | `tools/sculpt-nextgen-assets.py`, `tools/bake-visitor-heads.py`, `tools/bake-visitor-tailoring.py` | Python (`numpy`/`scipy`/`trimesh`/`pygltflib`) 批量导出 `models/nextgen/*.glb` |
| 联机与服务端 | `server/worker.js`, `wrangler.jsonc` | Cloudflare Worker + Durable Object `Room` (`/ws`) |

---

## Phase 1：真实地质名山、创意无缝拼接带、电影级 3 秒秒开首屏与 CI 质量门禁

### T1.1 真实中国六大名山地质地貌 + 三四镇青石高驳岸重塑
- **涉及文件**：`world/openworld.js`, `world/openworld-landmarks.js`, `world/openworld-site-repair.js`, `tools/sculpt-nextgen-assets.py`
- **实施要求**：
  1. 在 `world/openworld.js` 地形材质着色器中实现基于区域坐标 + 海拔 + 坡度的 **6 类真实地质岩性分带着色**：
     - 嵩山 (`temple`)：灰褐竖向层理石英岩绝壁 + 山麓缓坡盆谷；
     - 武当 (`wudang`)：深青灰变质岩七十二峰朝顶峰丛 + 云海深谷；
     - 华山 (`huashan`)：浅灰白垂直节理花岗岩千仞断崖；
     - 峨眉 (`emei`)：深玄青柱状玄武岩东侧垂直舍身崖 + 西侧缓坡茶林；
     - 昆仑 (`kunlun`)：黑曜冻岩 + 蓝白冰川刃脊 + 高位背风 U 型雪盆；
     - 崆峒 (`kongtong`)：紫红层状丹霞砂岩赤壁 + 岩龛洞窟；
     - 三四镇 (`town`)：高于水面 `≥ 1.2m` 的人工青石驳岸防洪高台与水埠石阶。
  2. 强化 `world/openworld-site-repair.js`：自动巡检全境 74+ 座建筑四角高程与坡度，对高差 `> 0.35m` 区域自动补建深入岩床的青石须弥座挡墙、碎石护坡与连接主路的石阶。

### T1.2 首批 2 条「创意无缝拼接奇观带」落地（$C^1$ 高度与道路连续）
- **涉及文件**：新增 `world/seam-biomes.js`，并在 `world/openworld.js` / `world/openworld-landmarks.js` 挂载
- **实施要求**：
  1. **拼接带 1（三四镇 ↔ 嵩山少林）：「雾桥悬瀑 · 摩崖长廊」**——建设横跨溪谷的双层石拱渡槽、百米绝壁动态飞瀑粒子与水流网格、盘山茶马石阶，并在东崖预留**「千佛密窟」入口**、在主瀑布正后方预留可穿入的**「水帘秘洞」石窟结构**（供 Phase 4 齐天大圣线使用）。
  2. **拼接带 2（华山 ↔ 昆仑）：「赤壁冰门 · 铁索云廊峡」**——丹霞红岩渐变为玄黑雪崖，架设横贯云海裂谷的巨型铁索浮桥、风蚀天然石拱与悬崖残碑观景台。
  3. 确保接缝两侧地形高度与道路平滑过渡，严禁垂直断层裂缝。

### T1.3 GTA 式零黑屏电影级首屏 + 分块流式加载与三档画质自适应
- **涉及文件**：`index.html`, `world/entry.css`, `world/title-atmosphere.js`, 新增 `world/quality-profile.js`
- **实施要求**：
  1. 彻底移除割裂的双入口按钮，改为 **唯一「入世」主按钮**（保留右上角轻量「画质 / 换装捏脸 / 账号」图标入口）。
  2. 打开页面首帧即运行 **实时 3D 电影长镜头轨**（云海俯冲武当金顶 → 掠过雾桥悬瀑 → 俯瞰灯火三四镇河街 → 拉近主角背影）；点击「入世」后 **无黑屏、摄像机在 `1.2s` 内平滑插值推入第三人称追尾视角直接操控**。
  3. 在 `world/quality-profile.js` 实现 **低 / 中 / 高三档自适应画质**（自动识别移动端/低端 GPU 动态调节 DPR、阴影贴图分辨率、植被视距），并按距离异步分块流式加载非首屏远景资产，确保首屏可玩 `< 3s`。

### T1.4 自动化 CI 质量门禁 + 远端热配置灰度开关
- **涉及文件**：新增 `data/remote-config.json`, `world/remote-config.js`, `tests/world-site-audit.test.mjs`, `tests/quality-profile.test.mjs`
- **实施要求**：
  1. `data/remote-config.json` + `world/remote-config.js` 提供统一的远端特性灰度开关与回滚兜底（控制品牌冠名开关、节日开关、BOSS 数值倍率等）。
  2. `tests/world-site-audit.test.mjs` 自动静态校验：三四镇地坪高程 `> WATER_SURFACE_Y + 1.2`、所有带屋顶大殿具备挡墙底座与非退化包围盒、骨骼 300 帧奔跑俯仰角严格在 `[-0.35, 0.35]`。

### Phase 1 外部审核验收红线（由 Antigravity 审查）
- `node --test tests/*.test.mjs` 100% 通过且新增单测覆盖 T1.1~T1.4；
- 首页为单一「入世」电影级实时 3D 运镜，点击无黑屏平滑进入操控；
- Chrome 实机截图检查：6 大名山岩性辨识清晰、2 条创意拼接带无裂缝、三四镇 0 泡水、全境建筑 0 浮空/0 穿模、`≥ 50 FPS`、`0` 页面报错。

---

## Phase 2：《黑神话》级古建做旧 + Tripo3D 混合资产管线 + 三四镇「广告换命」与看板 + 3D 声景 + 野生生态微破坏

### T2.0 Tripo3D 混合资产自动清洗入库与运行时零破坏热替换管线
- **涉及文件**：新增 `tools/ingest-tripo-glb.py`, `data/tripo-manifest.json`, `world/tripo-assets.js`, `tests/tripo-assets.test.mjs`；接入 `world/openworld-landmarks.js`, `world/openworld-architecture.js`, `world/combat.js`
- **实施要求**：
  1. **入库清洗工具 (`tools/ingest-tripo-glb.py`)**：
     - 扫描原始目录 `models/tripo-raw/<id>.glb`，按 `data/tripo-manifest.json` 预算规格自动执行：① 脚底/底座归一化到 `y = 0`、水平居中 `(x=0, z=0)`、正面朝 `+Z`；② 缩放至清单声明的真实米制高度；③ 校验并减面至预算上限（道具 `≤ 4k`、雕像/灵宠 `≤ 8k`、BOSS/大孤件 `≤ 15k`）；④ 贴图限制 `512/1024px` 并导出压缩版至 `models/tripo/<id>.glb`（单文件预算 `≤ 650 KB`，兼容 `vendor/meshopt_decoder.module.js`），同时写回校验摘要。
  2. **运行时零破坏热替换加载器 (`world/tripo-assets.js`)**：
     - 读取 `data/tripo-manifest.json`（含首批 20 件资产槽位：神兵、佛像古钟、写实石狮、盘龙华表、水帘石猿古碑、五踩斗拱、檐角吻兽、画舫、茶肆器皿、小石猴/白狐/熊猫/梅花鹿、凤翅紫金冠/锁子黄金甲挂件与「齐天残魂」BOSS）；
     - 凡 `models/tripo/<id>.glb` 已存在则由距离流式调度器异步加载并无缝替换对应程序化占位模型；尚未放入 Tripo 资产的槽位 100% 静默回退至现有程序化 `.glb`，绝不报错或留空洞。
  3. **红绿灯约束**：严禁把大世界地形、可进室内大殿主墙体或需照片换脸的主角素体交给 Tripo 裸替换；仅替换道具/神兵/雕像/古建雕花挂件/灵宠/固定 BOSS 与主角可拆卸冠甲挂件。

### T2.1 《营造法式》高精古建组件 + 4 层岁月做旧 Master Shader + 旗舰室内开放
- **涉及文件**：`tools/sculpt-nextgen-assets.py`, `models/nextgen/*.glb`, `world/openworld.js`, `world/openworld-architecture.js`
- **实施要求**：
  1. 扩充 `tools/sculpt-nextgen-assets.py`，新增并导出高精模块化 `.glb` 占位基线（支持被 T2.0 Tripo3D 雕件无缝热替换）：五踩斗拱组 (`dougong-bracket.glb`)、棂花隔扇门窗 (`lattice-door.glb`)、汉白玉石雕栏板 (`stone-balustrade.glb`)、古刹佛像/青铜大钟 (`temple-bell-altar.glb`)，应用平滑法线与高对比 PBR 材质。
  2. 升级 `world/openworld.js` 古建 Master Shader，基于世界高度与法线注入 **4 层做旧效果**：① 墙根 `0~1.1m` 返潮暗沉与青苔混合；② 檐下 `1.5m` 环境遮蔽压暗（Eaves AO）；③ 朱漆柱墙垂直雨痕与轻微露木剥落；④ 铜瓦/青铜器边缘铜绿氧化。
  3. 开放首批 **3 座旗舰建筑无缝步入室内**（少林大雄宝殿、武当紫金城金殿、三四镇中心旗舰茶楼/客栈），内含真实门洞碰撞通行、室内暖光体积光束（Volumetric Window Shafts）与陈设（主墙柱保持精确模数几何防穿模，雕花/佛像/香炉接入 `world/tripo-assets.js` 槽位）。

### T2.2 三四镇安居乐业商街、必设「汾州小馆」+ 零重启广告换命引擎与 ROI 看板
- **涉及文件**：新增 `data/sponsors.json`, `world/brand-sponsors.js`, `world/sponsor-analytics.js`；修改 `world/openworld-architecture.js`, `world/openworld-life.js`, `world/openworld-hud.js`
- **实施要求**：
  1. **必设永驻特色名店「汾州小馆」(`town:fenzhou`，严禁被广告覆盖！)**：
     - 设于三四镇核心临水街区，设独立木雕门匾与烟火灶台陈设（明厨厨师 NPC 做面艺动作），标志位 `sponsorLocked: true`，严禁展示股票代码；
     - 掌柜交互菜单与图鉴必须完整包含 **12 味地道汾州商品**（含产地/非遗简介与对应 Buff）：
       - **镇店四宝**：**汾州小米**（回血饱食/赠礼）、**山西汾酒**（壮胆增重击伤害）、**竹叶青**（傅山十二味草本典故，回气+轻功续航）、**冀村长山药**（暖身抗寒，昆仑减寒伤）；
       - **地标干粮**：**汾州核桃**（提升弹反专注）、**汾阳石头饼**（随身远行回血干粮）、**核桃烙饼**（赶路回体提速）；
       - **堂食硬菜**：**汾州八大碗 · 炉煿肉**（全属性大增益，支持联机同桌请客摆席）、**汾阳过油肉**（连招攻击 +15%）；
       - **市井小吃**：**荞面碗托**（亲民回神）、**抿尖 / 刀拨面**（回满饱食体力）、**泡泡油糕**（喂随行灵宠大幅涨亲密度）。
  2. **12 大可租招商商铺槽位默认“纯粹零广告原名”**（`data/sponsors.json` 出厂默认全部为空/未启用，绝不预塞任何第三方广告名）：
     - S 级核心旺铺：`town:tea` = **茶馆**、`town:coffee` = **咖啡店**、`town:inn` = **旅店**、`town:bank` = **钱庄**（存四方钱/私宅地契，绝无借贷诱导）；
     - A 级颜值战备铺：`town:cloth` = **衣服店**（连高定换装/江湖码）、`town:makeup` = **胭脂店**（连照片 3D 换脸/美颜/摄影棚）、`town:jewel` = **银楼**（发簪玉佩配饰）、`town:medicine` = **药铺**（回血丹药，绝无医疗夸大承诺）；
     - 出行文创与档期位：`town:escort` = **驿站**（车马画舫/送镖）、`town:food` = **食肆**（干粮零食/夜市）、`town:book` = **书店**（典籍字画）、`town:festival` = **戏台/河灯渡口**（节庆大促总冠名）。
  3. **零重启实时热更新广告 (`world/brand-sponsors.js`)**：
     - 保持古建飞檐青瓦外壳零违和；支持运行中通过定时静默轮询（如 60s `ETag`/`If-None-Match` 或远端事件推送）检测广告配置 `revision` 变化，**无需重启客户端、无需刷新页面**即通过离屏 Canvas 动态重绘对应槽位的书法匾额与风摆招幌贴图、平滑替换掌柜台词/菜单/增益 Buff 与小地图标注（自动释放旧纹理防泄漏）；广告清空后 1 秒自动恢复纯净原名（`town:fenzhou` 拒绝覆盖）。
  4. `world/sponsor-analytics.js` 记录脱敏商业指标（槽位视野有效曝光秒数、进店交互次数、菜单/福利券点击次数、带品牌匾额拍照分享次数），提供内存汇总与报表导出接口。
  5. **三四镇安居乐业社区人情地标 + 环镇游船 + 建言箱**：落地中心老戏台与告示悬赏栏（展示每日江湖动态/海捕文书/周榜喜报）、许愿古银杏（可挂红绸）、蒙学书院日间读书声与老幼街坊闲聊、定时环镇观景乌篷船，以及轻量「江湖建言箱」反馈入口（自动附带玩家坐标与版本信息）。

### T2.3 空间 3D 声景与自适应动态民乐配乐引擎
- **涉及文件**：升级 `world/soundscape.js`，接入 `index.html`, `world/combat.js`, `world/openworld-life.js`
- **实施要求**：
  1. 保留现有 `computeSoundscapeMix` 与 `createWorldSoundscape` 向后兼容，新增基于 WebAudio `PannerNode` 的 **3D 空间声源调度**：三四镇茶馆说书/市井人声、少林古钟禅诵、华山山顶狂风、水帘悬瀑轰鸣随距离与朝向动态衰减。
  2. 新增 **4 态自适应合成配乐层**（纯 WebAudio 程序化民乐音色 + 可选音频流扩展）：漫步探索（古琴/洞箫）→ 实战切磋（战鼓/琵琶）→ 门派高星通缉（急弦鸣锣）→ 齐天大圣二阶段 BOSS（高燃唢呐 + 雷霆战鼓）。
  3. 按脚下材质（青石板/雪地/浅水/木栈道/草地）切换脚步音效；精准弹反触发清脆金属长鸣与低频冲击音。

### T2.4 东方野生生态、随行灵宠与物理微破坏交互
- **涉及文件**：新增 `world/wildlife-pets.js`，接入 `world/openworld.js`, `world/combat.js`, `world/openworld-vfx.js`
- **实施要求**：
  1. 在各区域生成 Instanced/轻骨骼野生生态：东海孤岛海鸥与灵猴、嵩山松林梅花鹿、峨眉竹林熊猫/白猿、昆仑雪谷白雕/雪狼、三四镇运河锦鲤。
  2. 实现 **4 种可结缘收服的随行灵宠**（小石猴、雪山白狐、猎鹰、中华田园犬）：可切换出战/收起，跟随主角奔跑，靠近隐藏秘窟/古碑时低鸣+光环提示，战斗时协助牵制。
  3. 实装环境物理微破坏与互动：三四镇与山寨放置可劈碎的酒坛、木箱、竹丛（挥剑/劈棍触发碎裂粒子、掉落铜钱/触发目击判定）；雪地与浅水留短暂脚印/水波涟漪；重击震落附近树木落叶/雪花粒子。

### Phase 2 外部审核验收红线（由 Antigravity 审查）
- 单测新增 `tests/tripo-assets.test.mjs`, `tests/brand-sponsors.test.mjs`, `tests/sponsor-analytics.test.mjs`, `tests/wildlife-pets.test.mjs` 且全套单测 100% PASS；
- `tools/ingest-tripo-glb.py` 实测能正确清洗归一化任意放入 `models/tripo-raw/` 的 `.glb`，且缺失槽位 100% 静默回退占位模型零报错；
- 实测修改 `data/sponsors.json` 可 1 秒热换三四镇茶铺/咖啡馆/客栈匾额、幌子、掌柜台词与 Buff，且古建风格零违和；
- 3 座旗舰室内可无穿模走进走出；古建 4 层做旧质感明显提升；Draw Calls `< 140`，`≥ 50 FPS`。

---

## Phase 3：九头身极帅/绝美重建模 + 纯端侧照片 3D 换脸 + 9:16 摄影棚/江湖码 + 多兵器高燃战斗

### T3.1 精确 1:9 九头身男女高颜值角色重建模与自由定制衣橱（标准可控拓扑 + Tripo 装备挂件槽）
- **涉及文件**：`tools/bake-visitor-heads.py`, `tools/bake-visitor-tailoring.py`, `characters/wardrobe.js`, `characters/visitor-head.js`, `characters/full-skeleton.js`, 新增 `characters/hero-customizer.js`
- **实施要求**：
  1. 重建精确 **1:9 黄金九头身** 男女主角规范可控拓扑素体与标准人脸 UV/眨眼头模（严禁拿 Tripo 裸出不可换脸的整体主角；兼容现有骨骼动画驱动与 300 帧防鬼畜限位）：
     - **男主角（「够帅」）**：总高 `1.86m`、头长 `20.5cm`（1:9），宽肩窄腰（肩宽 ≈ 2.4× 头宽）、腿长占比 56%、立体折面下颌线、剑眉星目、双层高光眼球与细腻柔光肤质；
     - **女主角（「够美」）**：总高 `1.74m`、头长 `19.2cm`（1:9），修长天鹅颈、削肩细腰、腿长占比 57%、精致鹅蛋/瓜子脸骨相、丹凤/桃花眼与立体睫毛片。
  2. 内置外观定制器（首页选角台 & 三四镇客栈换装镜均可随时打开，支持 360° 拖拽预览）：
     - **性别切换**：男 / 女；
     - **8 款风动发丝发型**（男 4：高束玉冠马尾、龙须半披长发、玄门玉簪道髻、利落新中式短碎；女 4：飞仙双环步摇髻、飒爽高马尾女侠、青丝发带垂腰、新中式侧编发）；
     - **10 套高定古风/新中式服饰**（男 5：玄黑鎏金飞鱼服、白衣剑客袍、武当青云道袍、西域玄甲劲装、民国新中式长衫；女 5：月白绯红广袖仙裙、织金马面裙侠女装、青瓷水墨齐胸襦裙、昆仑白狐裘雪袍、雅致新中式改良旗袍）；
     - **终极隐藏神装与骨骼挂件槽位**（齐天大圣线解锁）：**「凤翅紫金冠 · 锁子黄金甲」**（男女专属飒爽/霸气变体，头部与肩胸挂点自动挂载 `world/tripo-assets.js` 的 `phoenix-golden-crown` / `golden-chainmail-pauldron`，且 100% 保留换脸贴图与眨眼！）。

### T3.2 纯浏览器端侧「上传照片一键 3D 换脸」引擎
- **涉及文件**：新增 `characters/photo-face.js`，接入 `characters/hero-customizer.js` 与 `characters/visitor-head.js`
- **实施要求**：
  1. **严格隐私红线**：仅通过浏览器本地 `FileReader` + 离屏 `Canvas` 处理用户上传照片，**绝不发起任何包含人脸图片的网络请求**；UI 明确提示隐私保护并提供 **「一键销毁本地人脸缓存」** 按钮。
  2. **高质量融合管线（杜绝贴方片违和感）**：
     - 自动肤色/眼口区域定位 + 提供直观的 **5 点可视化拖拽微调（左眼、右眼、鼻尖、左嘴角、右嘴角）**；
     - 按标准头模 UV 进行三角片仿射变形（眼眶精准对眼洞、嘴唇对唇缝），完整保留 3D 眨眼、开口说话与实时侧光照立体感；
     - 自动去硬阴影 + 边缘羽毛渐变融合 + **提取面颊健康肤色自动同步颈部、耳廓与双手材质颜色**（杜绝“脸白脖子黑”）；
     - 提供 4 个实时滑块：**国风柔肤美颜 / 暖冷色温 / 轮廓明暗 / 妆容红润度**。

### T3.3 侠客大片摄影棚（9:16 竖屏一键出片）+ 8 位「江湖码」穿搭分享
- **涉及文件**：新增 `world/photo-studio.js`, `world/jianghu-code.js`
- **实施要求**：
  1. 任意时刻按 `P` 或点击摄影按钮进入 **侠客摄影棚**：瞬间冻结世界时间（连同挥棍火花、水帘飞瀑、筋斗云特效），支持自由轨道机位、焦距/景深虚化调节、6 款国风滤镜（黑金神话/水墨青绿/盛唐暖金/雪夜寒霜等）、动作摆拍与 **16:9 横屏 / 9:16 竖屏高清 PNG 一键导出**（可选叠加古风印章水印与三四镇品牌打卡彩蛋角标）。
  2. `world/jianghu-code.js` 将玩家的性别、发型、服饰、配色、兵器外观（及 Phase 4 私宅布景）无损编码为 **8~12 位短分享码（江湖码）**，支持一键复制与粘贴 1 秒套用（不包含隐私人脸照片数据）。

### T3.4 多兵器武学流派、三档难度随时切换与多阶段门派/齐天 BOSS 战
- **涉及文件**：升级 `world/combat.js`, `world/openworld-life.js`, `world/openworld-vfx.js`, `tools/sculpt-nextgen-assets.py`
- **实施要求**：
  1. **6 类可切换兵器模型与独立手感**：长剑（默认，支持热替换 `wudang-twin-jian`）、少林禅杖（`shaolin-zen-staff`）、武当双剑、华山重剑、国风折扇，以及齐天大圣线终极解锁的 **「如意金箍棒」**（`ruyi-jingu-bang`，优先由 `world/tripo-assets.js` 加载 Tripo 精雕模型，带伸缩棍影、劈棍蓄力砸地金红冲击波与立棍扫荡特效）。
  2. **高打击感动作升级**：轻击三连 + 重击破防 + 精准弹反（触发 `65ms` 顿帧 Hitstop、微慢镜震刀、金红火花与镜头微震）+ 瞬步残影闪避。
  3. **三档游玩难度随时切换 + 零挫败重开**：
     - `story`（游山玩水 · 剧情无双：敌伤 ×0.45、弹反窗口 ×1.8）；
     - `standard`（江湖历练 · 标准）；
     - `master`（斗战宗师 · 魂系高难：敌伤 ×1.45、高进攻欲望、通关获金边称号）。
     - 每场首座/BOSS 战前自动激活就近土地庙/山门存档点，战败 2 秒原地满血重开不丢装备。
  4. **6 场独立 BOSS 战状态机**：5 场门派首座多阶段试炼（少林玄澄、武当清微、华山岳青、峨眉静仪、昆仑苍岚）+ 终极双阶段神话 BOSS **「齐天残魂 · 斗战金影」**（支持由 `world/tripo-assets.js` 自动挂载 A-Pose 绑骨的 `boss-great-sage-remnant`；一阶段劈棍立棍红圈震地；二阶段天雷滚滚 + 金色毫毛分身突袭识破终结）。

### Phase 3 外部审核验收红线（由 Antigravity 审查）
- 单测新增 `tests/hero-customizer.test.mjs`, `tests/photo-face.test.mjs`, `tests/jianghu-code.test.mjs`, `tests/combat-difficulty.test.mjs` 且全套 PASS；
- 校验男女素体精确满足 1:9 头身比且 300 帧奔跑/战斗零转头、零穿模；
- 实测端侧照片换脸 `< 3s` 完成、网络请求面板中 `0` 图片上传请求、颈部肤色自动衔接；
- 摄影棚可正常冻结时间并导出 9:16 高清图；6 种兵器与三档难度切换生效；齐天残魂双阶段 BOSS 战完整可通。

---

## Phase 4：全套 14 条剧情线（含齐天大圣线）、门派目击执法、清风引路、宅院资产、纯邮箱云存档与全端触控

### T4.1 完整实装 5 幕主线 + 4 大副线
- **涉及文件**：升级 `world/openworld-quests.js`, `world/openworld-hud.js`, `world/river-case.js`, `world/atlas-data.js`
- **实施要求**：
  1. **5 幕主线《山河会盟 · 断水与假令》全线贯通**：
     - 第一幕：三四镇起波澜（铁虎切磋 → 东官道击退独眼彪搜出假通行木牌 → 获「三四镇安民令」）；
     - 第二幕：嵩山少林验戒律（穿雾桥悬瀑 → 慧觉试炼 → 戒律首座验出西域关陇暗记 → 获「少林客卿牌」）；
     - 第三幕：华山绝壁与崆峒追凶（化解剑阁与平川镖局误会 → 绝壁丹霞击退暗桩 → 获「华山剑帖」）；
     - 第四幕：峨眉云海与武当金顶问印（峨眉查清茶帮断链 → 武当金殿问剑锁定昆仑幕后黑手 → 获「武当青云令」）；
     - 第五幕：昆仑终局与山河公议（渡赤壁铁索云廊决战雪谷幕后首领 → 重燃守雪界碑 → 回三四镇召开公议，实装 **3 大结局抉择**：六派共治新盟 / 开放商道自治 / 玩家出任全境巡察总执事）。
  2. **4 大网状副线全线贯通**：
     - 门派治理与巡查（剿匪、护镖、调停、夜巡，声望阶梯 `路人 → 客卿 → 护法 → 巡山执事`）；
     - 三四镇河案（完整保留 `river-case.js` 三结局归档）+ 冠名商铺跑茶单/古镇打卡/住店换装任务；
     - 20 境山河百工与风物访学（衔接 `atlas-data.js`「一叶到一盏 / 人间烟火 / 山中听音」+ 铸剑/晒盐/造船）；
     - 全境武馆与门派首座切磋挑战副线。

### T4.2 完整实装全部 5 条无红点隐藏线（含压轴「齐天大圣线」）+ 《对马岛》式清风隐形引路
- **涉及文件**：新增 `world/hidden-lines.js`, `world/wind-guide.js`，接入 `world/openworld.js`, `world/openworld-life.js`, `world/openworld-vfx.js`
- **实施要求**：
  1. **严守“地图不标红点”原则**，改用 `world/wind-guide.js` 提供 **《对马岛之魂》式清风落叶粒子流 + 灵宠/金蝉光点 + 市井诗偈传闻** 隐形指引。
  2. **5 条隐藏线全部可完整触发、游玩、领奖与持久化**：
     - **隐藏线 1（绿林反派 / 江湖通缉线）**：触犯门规触发 1~5 星通缉，硬抗并击退 3 星戒律首座 → 获「峡口山寨 · 绿林暗市」密信，解锁地下黑市、劫镖高薪与反派称号，同时提供「缴罚或剿匪戴罪立功」洗白机制；
     - **隐藏线 2（创意拼接带 · 东方奇境密窟线）**：探索「雾桥悬瀑」瀑布旁**千佛密窟**、「赤壁铁索云廊」断崖**前代盟主残剑石碑**与「巨藤古榕」云底**失传轻功残卷**；
     - **隐藏线 3（东海孤岛 · 沧浪翁建盟真相线）**：渡海登东南 `islands` 守灯屋，集齐少林塔林、武当绝壁、明教石灯院、盐湾潮礁 4 块无主古碑残文，向沧浪翁揭开初代《山河会盟》秘史，解锁隐藏剑装「沧浪玄衣」、初代盟主佩剑皮肤与金色祥云御风特效；
     - **隐藏线 4（天时限定奇遇线）**：**少林子夜**敲塔林无主古钟触发古僧残影 BOSS 战；**昆仑暴雪夜**偶遇踏雪孤客赠剑意；**三四镇暴雨夜**桥洞下会见神秘信使获密函；
     - **隐藏线 5（压轴 SSR · 「齐天大圣线」）**：
       - Step 1：黄昏/子夜渡东海孤岛守灯崖背面海蚀岩壁，交互石猿古碑得**「仙石残印」**；
       - Step 2（双路二选一破枷）：正道集齐 5 岳无标点古碑残意（少林/武当/华山/峨眉/昆仑），**或** 桀骜破戒正面击退 3 星门派戒律首座觉醒「齐天桀骜意」；
       - Step 3：**雷雨天时**助跑御风跃穿「雾桥悬瀑」主瀑水帘进入**水帘秘洞**；
       - Step 4：拔出青石台定海神铁残影，击败二阶段终极 BOSS **「齐天残魂 · 斗战金影」**；
       - 终极解锁：① 神兵**「如意金箍棒」**；② 御风进化为立体翻涌金色**「筋斗云」**（极速跨海翻山 + 金云拖尾）；③ 九头身终极神装**「凤翅紫金冠 · 锁子黄金甲」**；④ 全境六大门派执法弟子与掌事见主角自动抱拳退避让道、三四镇说书人新增齐天客段子、解锁唯一称号「齐天客 / 斗战传人」。

### T4.3 GTA 6 级目击传信 1~5 星门派执法 + 三环 LOD 十二时辰作息
- **涉及文件**：升级 `world/openworld-ai.js`, `world/openworld-life.js`, `world/npc-schedule.js`
- **实施要求**：
  1. 实装完整执法闭环：违规行为（伤及百姓/砸毁商摊酒坛/劫镖/硬闯禁地）→ 检测 22m 内视野目击者（无目击者则不通缉）→ 目击者惊呼奔向执法弟子或敲街锣（玩家可上前赔礼阻拦）→ 触发 **1~5 星分级稽查**（1 星口头训诫可赔款消案 → 2 星巡查弟子夹击围捕 → 3 星+ 戒律首座亲率精英镇压并张贴海捕文书）。
  2. 实装三环 LOD 调度（内环 `≤ 45m` 全骨骼+雨雪自动打油纸伞躲檐 / 中环 `45~160m` 按十二时辰晨课/开市/施粥/镖车/夜巡降频驱动 / 外环 `> 160m` 纯数据状态零渲染开销）。

### T4.4 纯邮箱云端存档与防作弊 + 三四镇私宅画舫资产 + 手游 3A 触控与手柄
- **涉及文件**：新增 `server/account-api.js`, `world/cloud-save.js`, `world/player-estate.js`, `world/mobile-controls.js`；修改 `server/worker.js`, `wrangler.jsonc`, `index.html`
- **实施要求**：
  1. **纯邮箱云存档（严禁接微信/手机号）**：游客 3 秒直进本地游玩；任意时刻点击「云存档」输入邮箱 → `server/account-api.js` 发送 6 位一次性验证码（OTP）或 Magic Link 验证并签发 HttpOnly Session Token → 玩家进度、神兵、穿搭、私宅与江湖称号同步至 Cloudflare D1/KV，跨设备秒级恢复；关键经济变更、BOSS 首杀与榜单提交由服务端验签防篡改。
  2. **GTA 式个人资产消费 (`world/player-estate.js`) + 三四镇 4 大市井小游戏 (`world/town-minigames.js`)**：
     - 可在三四镇用四方钱购置临水私宅别院/客栈顶层厢房（支持自由摆放兵器架、战利品古碑、字画茶席并导出宅院江湖码）、购置名驹与定制游湖画舫、在黑市竞拍稀有秘籍；
     - 实装 4 个三四镇日常小游戏：**河岸垂钓**（青石埠头钓锦鲤/黄河鲤卖给汾州小馆或加工鱼汤）、**茶馆对弈**（象棋/五子棋人机与双人对局）、**夜市投壶与猜灯谜**、**河畔抚琴合奏**（无缝复用现有 `world/qin.js`）。
  3. **全端操控 (`world/mobile-controls.js`)**：触屏设备自动显示 3A 手游布局（左手动态摇杆 + 右手动作轮盘：轻击/重击/弹反/闪避/御风筋斗云 + 智能锁敌辅助）；原生接入 `Gamepad API` 支持主流蓝牙手柄即插即玩。

### Phase 4 外部审核验收红线（由 Antigravity 审查）
- 单测新增 `tests/hidden-lines.test.mjs`, `tests/witness-law.test.mjs`, `tests/player-estate.test.mjs`, `tests/cloud-save.test.mjs`, `tests/town-minigames.test.mjs` 且全套 PASS；
- 自动化端到端脚本可完整跑通主线 5 幕三结局、4 大副线及 5 条隐藏线（重点实测齐天大圣线双解锁路径 → 水帘秘洞 → 残魂 BOSS → 金箍棒/筋斗云/锁子黄金甲全解锁）；
- 实测邮箱 OTP 绑定与跨会话云存档恢复正常，无任何手机/微信代码残留；
- 手机竖屏/横屏触控视口模拟无遮挡、可完成战斗与飞行且 `≥ 45 FPS`。

---

## Phase 5：同屏联机社交擂台、门派周榜、传统节日运营、文旅 UGC 接入与 WebGPU 跃迁

### T5.1 同屏社交广场、华山 1v1 实时 PvP 擂台与全服门派势力周榜
- **涉及文件**：扩展 `server/worker.js`, `world/presence.js`, 新增 `world/pvp-arena.js`, `world/sect-leaderboard.js`
- **实施要求**：
  1. 扩展 Durable Object `Room`：支持三四镇公共广场同屏显示玩家九头身定制外观与神装（不传输隐私人脸原图，仅同步合法外观参数/称号）、双人共乘画舫、最多 4 人组队挑战「齐天残魂」副本。
  2. 华山绝壁开放 1v1 实时 PvP 切磋擂台与段位榜；按周汇总全服玩家各派巡山/剿匪贡献，榜首门派自动切换下周三四镇全城锦旗与庆典灯会。

### T5.2 中国传统节日热开关 + 真实文旅/商户 UGC 标准地块接入
- **涉及文件**：新增 `world/festival-ops.js`, `data/ugc-parcels.json`, `world/ugc-loader.js`
- **实施要求**：
  1. `world/festival-ops.js` 响应 `data/remote-config.json` 节日开关，无缝切换 **端午三四镇龙舟竞渡 / 中秋满河荷花灯 / 春节全城红灯笼烟花大典 + 品牌节日限定快闪**。
  2. `world/ugc-loader.js` 定义标准化拼接带地块 JSON Schema，支持现实景区古镇、民宿、非遗手艺人或玩家自建比武擂台零代码配置入驻，自带碰撞安全与面数预算校验。

### T5.3 WebGPU 渐进增强渲染路径 + 门派长老结构化世界记忆对话
- **涉及文件**：新增 `world/webgpu-adapter.js`, `world/sect-memory.js`
- **实施要求**：
  1. 浏览器支持 WebGPU 时可选开启增强渲染通道（更高密度风吹草海与增强光照），不支持时 100% 无缝回退 WebGL2 基线。
  2. `world/sect-memory.js` 持久化记录玩家与六大门派/三四镇的关键因果事件，门派执事长老与说书人对话自动引用玩家真实历史事迹。

### T5.4 网页免费体验边界 + ¥188.88 桌面完整版封装 + 服务端防破解/防转售授权系统
- **涉及文件**：新增 `server/license-api.js`, `world/entitlement.js`, `tests/license-entitlement.test.mjs`；扩展 `server/worker.js`
- **实施要求**：
  1. **双端内容边界控制 (`world/entitlement.js`)**：
     - 网页免费体验版（`edition: 'web-trial'`，V1.0 引流里程碑）完整开放三四小镇安居乐业日常（含汾州小馆 12 味 / 12 槽纯净商街 / 垂钓与抚琴）、九头身换脸与 9:16 摄影棚、主线第一幕、三四镇河案与少林山门试炼；抵达完整版边界时展示优雅的 **「三四小镇故事序章完结 · 完整典藏版（¥188.88）Steam/官网 R2 下载与云存档继承」** 引导页。
     - 桌面完整安装包（`edition: 'desktop-full'`，V2.0 正式买断里程碑，兼容 Steamworks 与 Cloudflare R2 零出口流量分发、Tauri/Electron 本地加载 4K 高清资源包）解锁全境 20 门派完整 14 条剧情与齐天大圣线。
  2. **服务端在线授权与防二次转售 (`server/license-api.js`)**：
     - 基于纯邮箱账号体系绑定正版激活码，单账号限绑 `2` 台脱敏硬件指纹（HWID）设备，换机需邮箱 OTP 验证；
     - 服务端签发 `15` 分钟短寿命刷新令牌，并强制 **单在线会话互斥顶号**（检测到同账号多端并发登录立即踢旧会话），配合异常高频异地登录风控冻结，封杀闲鱼共享租号；
     - 完整版中后段剧情配置与高精加密资产解密密钥由授权验证通过后动态下发，绝不明文硬编码于本地安装包；全量字体与 Tripo 资产须通过商用版权检查清单。

### Phase 5 外部审核验收红线（由 Antigravity 审查）
- 联机多开两个浏览器标签页可在三四镇互相看见九头身外观并完成华山 1v1 切磋；
- 切换节日热配置可 1 秒呈现端午龙舟/中秋河灯/春节烟花且帧率 `≥ 50 FPS`；
- 实测 `server/license-api.js` 激活码单次核销、单在线会话互斥顶号、HWID 上限与网页体验版/完整版权益拦截单测 100% PASS；
- 全量单元测试 + 全境 E2E 巡检 100% PASS，审核通过后由 Antigravity 统一推送 `origin/main` 线上验证。

---

## GPT 每阶段交付交接单模板（禁止废话，只填下面 4 项）

```markdown
### Phase X 交付交接单
1. **已完成任务编号**：T?.1, T?.2, ...
2. **新增 / 修改文件清单**：
   - `path/to/file1.js`（一句话说明改动）
   - ...
3. **本地单元测试命令与结果**：
   - 命令：`node --test tests/*.test.mjs`
   - 结果：`X / X passed`
4. **已知限制 / 需审核官重点检查项**：
   - （如有则列出，无则写“无”）
```
