# 首批 20 件「一眼封神」Tripo3D 资产生成清单与出图规范

> [!IMPORTANT]
> **使用方法**：
> 1. 强烈推荐走 **「高质量正交概念图 → Tripo3D Image-to-3D（开 PBR + 四边面重拓扑）→ 导出 `.glb`」**，成品质感远高于直接文生 3D。
> 2. 导出后的原始文件直接按本表 **文件 ID** 放入仓库目录：`models/tripo-raw/<id>.glb`。
> 3. Phase 2 的 `tools/ingest-tripo-glb.py` 会一键完成 **底座归零 (`y=0`) + 正面 `+Z` 校正 + 真实米制缩放 + 减面压缩至 `150~600 KB`** 并写入 `models/tripo/<id>.glb`，游戏内自动热替换占位模型！

---

## 一、神兵与主角高定挂件组（5 件｜直接挂到九头身主角骨骼，不破坏照片换脸）

| # | 文件 ID (`models/tripo-raw/<id>.glb`) | 中文名与挂载槽位 | 姿态 / 绑骨 | 真实尺寸 / 面数 / 贴图 | 推荐 Tripo3D / 概念图提示词（复制即用） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `ruyi-jingu-bang` | **如意金箍棒**（齐天大圣神兵，右手握持槽） | 竖直居中 / 刚体无骨 | 高 `2.15m` · `≤ 3,500 tris` · `1024px` | `Ruyi Jingu Bang legendary Chinese iron staff, Black Myth Wukong aesthetic, dark forged meteoric iron shaft with glowing weathered gold dragon-engraved rings at both ends, carved cloud reliefs, subtle patina, vertical upright centered, isolated on plain studio background, PBR game asset` |
| 2 | `phoenix-golden-crown` | **凤翅紫金冠**（齐天大圣神装头冠，头部挂件槽） | 正面 `+Z` / 刚体无骨 | 宽 `0.26m` · `≤ 3,500 tris` · `1024px` | `Ancient Chinese Phoenix-Feather Purple-Gold Crown (Fengchi Zijin Guan), ornate gilded bronze filigree crown with two long graceful swept red-gold pheasant tail feathers curving back, worn antique gold metal with crimson accents, clean hollow inner rim to fit head, studio render, PBR game prop` |
| 3 | `golden-chainmail-pauldron` | **锁子黄金甲 · 吞兽护肩与胸甲**（主角上身神装挂件） | 正面对称 / 刚体挂件 | 宽 `0.54m` · `≤ 5,000 tris` · `1024px` | `Chinese Tang-Song dynasty golden scale armor chestplate and ferocious bronze beast-head shoulder pauldrons, weathered antique gilded chainmail and crimson silk trim, Black Myth Wukong craftsmanship, symmetrical front view, hollow interior, PBR realistic metal` |
| 4 | `wudang-twin-jian` | **武当青云古剑**（主角佩剑与兵器库） | 竖直剑尖朝上 / 刚体 | 长 `1.12m` · `≤ 2,800 tris` · `1024px` | `Traditional Chinese Daoist straight sword (Jian), folded Damascus steel blade with engraved Big Dipper stars, aged jade and antique bronze lotus crossguard, wrapped indigo cord hilt, upright vertical centered, studio lighting, PBR game weapon` |
| 5 | `shaolin-zen-staff` | **少林降魔铜禅杖**（多兵器流派） | 竖直居中 / 刚体 | 高 `2.05m` · `≤ 3,200 tris` · `512px` | `Chinese Shaolin monk bronze Buddhist khakkhara staff, weathered dark wood pole topped with ornate tarnished bronze finial ring with six jingling loops, subtle verdigris patina, vertical centered, realistic PBR game weapon` |

---

## 二、《黑神话》级古建微雕与神圣地标组（6 件｜装配到规整大殿骨架与奇观拼接带）

| # | 文件 ID (`models/tripo-raw/<id>.glb`) | 中文名与挂载槽位 | 姿态 / 绑骨 | 真实尺寸 / 面数 / 贴图 | 推荐 Tripo3D / 概念图提示词（复制即用） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 6 | `stone-monkey-monolith` | **东海补天遗石 · 石猿古碑**（齐天大圣线起点） | 竖直落地 / 刚体 | 高 `4.8m` · `≤ 7,500 tris` · `1024px` | `Weathered ancient Chinese seaside monolith stone carved vaguely like a defiant monkey silhouette emerging from cracked sea-eroded cliff rock, covered in barnacles, moss and faded mystic runes, Black Myth Wukong atmosphere, flat bottom base, PBR 3D asset` |
| 7 | `shaolin-buddha-statue` | **少林大雄宝殿 · 鎏金古佛像**（开放室内主尊） | 莲台正坐 / 刚体 | 高 `5.6m` · `≤ 9,000 tris` · `1024px` | `Ancient Ming-Song dynasty seated Shakyamuni Buddha statue on carved lotus pedestal, aged peeling gold leaf over dark lacquered wood, serene expression, intricate flowing robe folds, Shanxi temple cultural relic style, front symmetrical, PBR 3D asset` |
| 8 | `imperial-stone-lion` | **写实汉白玉镇门石狮**（少林/武当/三四镇牌坊两侧） | 正面坐姿 / 刚体 | 高 `2.4m` · `≤ 6,000 tris` · `1024px` | `Realistic ancient Chinese carved granite guardian lion statue sitting on ornate carved Sumeru plinth, fierce muscular curls, weathered moss in crevices, rain-stained stone patina, flat rectangular bottom, PBR 3D game asset` |
| 9 | `ancient-bronze-bell` | **嵩山子夜无主古钟**（隐藏线 4 交互点 + 少林钟楼） | 竖直落地 / 刚体 | 高 `2.6m` · `≤ 5,000 tris` · `1024px` | `Monumental Chinese temple cast-bronze bell with dragon-shaped hanging loop (pulao), raised cloud bands and ancient calligraphy relief, deep dark bronze with authentic green verdigris patina, studio neutral lighting, PBR 3D prop` |
| 10 | `dougong-eave-bracket` | **宋式五踩斗拱雕件**（旗舰大殿屋檐批量实例化） | 正面朝 `+Z` / 刚体 | 宽 `1.4m` · `≤ 3,000 tris` · `512px` | `Authentic Song dynasty Chinese timber Dougong five-tier interlocking roof bracket set (Yingzao Fashi style), faded cinnabar lacquer and muted mineral blue-green painted patterns, aged wood grain, clean modular architectural kit piece, PBR` |
| 11 | `roof-chiwen-finial` | **琉璃龙首吻兽（鸱吻）**（大殿正脊两端实例化） | 侧面标准 / 刚体 | 高 `1.3m` · `≤ 2,800 tris` · `512px` | `Traditional Chinese glazed ceramic dragon roof ridge ornament (Chiwen), coiled mythic sea-dragon biting roof beam, weathered amber-gold and celadon glazed clay with chipped glaze and moss specks, modular architectural piece, PBR` |

---

## 三、三四镇爆款商街与河网烟火道具组（4 件｜直接拉满“广告换命”与古镇沉浸）

| # | 文件 ID (`models/tripo-raw/<id>.glb`) | 中文名与挂载槽位 | 姿态 / 绑骨 | 真实尺寸 / 面数 / 贴图 | 推荐 Tripo3D / 概念图提示词（复制即用） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 12 | `painted-canal-boat` | **三四镇雕花乌篷画舫**（三四镇运河游船 + 玩家可购资产） | 船头朝 `+Z` / 刚体 | 长 `9.5m` · `≤ 8,000 tris` · `1024px` | `Traditional Jiangnan Chinese wooden pleasure barge (Huafang) with curved dark-tile canopy roof, carved wooden lattice windows, two warm paper lanterns at bow, weathered dark cedar hull, flat waterline underside, realistic PBR 3D vehicle` |
| 13 | `tea-house-counter-set` | **古镇茶馆柜台与茶炉组**（`town:tea` 纯净茶馆与未来热更通用底座） | 正面朝 `+Z` / 刚体 | 宽 `3.2m` · `≤ 4,500 tris` · `1024px` | `Traditional Chinese antique wooden tea shop counter with brass boiling kettle, stacked ceramic tea jars, bamboo tea whisk tray and carved front apron, warm dark walnut timber with worn edges, game-ready modular interior prop, PBR` |
| 14 | `breakable-wine-jars` | **汾州小馆 · 山西汾酒/竹叶青陶坛堆**（汾州小馆招牌陈设 + 可劈碎微破坏） | 落地组合 / 刚体 | 高 `1.1m` · `≤ 2,200 tris` · `512px` | `Cluster of three traditional Shanxi Chinese ceramic liquor jars (Fenjiu & Zhuyeqing style) sealed with red cloth and hemp rope, aged earthenware glaze, low-poly realistic game prop, flat base, PBR` |
| 15 | `cliff-sword-tablet` | **赤壁残剑古碑**（拼接带 2 隐藏线 2 核心奇观） | 竖直落地 / 刚体 | 高 `3.8m` · `≤ 5,500 tris` · `1024px` | `Ancient cracked Chinese weathered stone stele tilted slightly on rocky base with a rusty broken broadsword deeply embedded beside it, wind-eroded inscriptions and moss patches, Black Myth style landmark, PBR 3D asset` |

---

## 四、终极 BOSS 与东方野生灵宠组（5 件｜A-Pose / 中性姿态，开启 Tripo Auto-Rig）

| # | 文件 ID (`models/tripo-raw/<id>.glb`) | 中文名与用途 | 姿态 / 绑骨 | 真实尺寸 / 面数 / 贴图 | 推荐 Tripo3D / 概念图提示词（复制即用） |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 16 | `boss-great-sage-remnant` | **终极隐藏 BOSS「齐天残魂 · 斗战金影」**（水帘秘洞双阶段压轴） | **严格对称 A-Pose / 开 Auto-Rig** | 高 `2.15m` · `≤ 14,000 tris` · `1024px` | `Mythic Monkey King warrior spirit in strict symmetrical A-pose, Black Myth Wukong inspired, weathered shattered golden scale armor, tattered crimson battle cape, fierce dignified simian face with golden headband and long pheasant plumes, dark bronze and antique gold PBR, full body standing neutral A-pose, no weapon in hands, game character` |
| 17 | `pet-stone-monkey` | **随行灵宠 · 小石猴**（东海孤岛野生 + 可收服灵宠） | 四足或微蹲中性态 / Auto-Rig | 高 `0.68m` · `≤ 5,500 tris` · `512px` | `Cute spirited young golden-brown Chinese mountain monkey wearing a tiny red cloth collar, expressive bright amber eyes, detailed stylized-realistic fur texture, neutral standing pose, no base, PBR game companion` |
| 18 | `pet-snow-fox` | **随行灵宠 · 昆仑雪山白狐**（昆仑野生 + 可收服灵宠） | 四足直立对称 / Auto-Rig | 高 `0.58m` · `≤ 5,500 tris` · `512px` | `Graceful Chinese mythic white snow fox with fluffy silver-tipped tail and subtle amber eyes, neutral four-legged standing pose facing forward, realistic soft fur PBR texture, game animal asset` |
| 19 | `wildlife-sika-deer` | **嵩山松林梅花鹿**（少林/武当野生生态群） | 四足直立对称 / Auto-Rig | 高 `1.35m` · `≤ 5,000 tris` · `512px` | `Graceful Asian Sika deer stag with branched antlers and warm russet spotted coat, standing neutral four-legged pose facing forward, realistic fur PBR, game wildlife asset` |
| 20 | `wildlife-emei-panda` | **峨眉竹林大熊猫**（峨眉专属野生生态打卡点） | 四足微坐或直立 / Auto-Rig | 高 `1.15m` · `≤ 5,500 tris` · `512px` | `Realistic Chinese giant panda in neutral four-legged standing pose facing forward, thick black and cream-white fur texture, gentle dark eyes, no base, PBR game wildlife asset` |

---

### 生成完怎么交给系统？（零门槛 3 步）
1. 在 Tripo3D 里按上表逐件生成（优先做 **#1 如意金箍棒、#2 凤翅紫金冠、#6 东海石猿古碑、#8 石狮、#16 齐天残魂**，这 5 件一入场视觉冲击力最炸！）；
2. 下载 `.glb` 后按表里的 **文件 ID** 放进 `/Users/chaoyuzhang/Documents/claude/yunhai-temple-claude/models/tripo-raw/`；
3. 等 Phase 2 的 `tools/ingest-tripo-glb.py` 就绪后跑一条命令，脚本会自动减面、压缩贴图、归零脚底坐标并热替换进全境 3D 世界，**我来逐件真机截图验收！**
