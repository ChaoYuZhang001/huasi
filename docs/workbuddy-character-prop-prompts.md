# WorkBuddy（混元生 3D）国风游戏人物 & 英雄道具精准提示词表

> **核心防穿模铁律（凡用于 UE5 / Blender / AccuRIG / Mixamo 绑定动作的角色必须遵守）**：
> 1. **严格对称 A-Pose**：正面朝前、双脚与肩同宽自然站直、双臂向斜下方张开约 40°~45° 离开躯干、五指自然微张；
> 2. **空手无底座**：严禁手里拿武器、严禁穿拖地长斗篷粘死双腿、严禁带底座；武器全部单独生成后挂到引擎右手 Socket；
> 3. **强烈推荐两步法**：先用 `imagegen` 生成纯白底高清全身正面 A-Pose 定妆图 → 再传给 WorkBuddy 走「图生 3D」导出 `.glb`（脸型与服饰还原度远高于直接文生 3D！）。

---

## 一、首批核心角色（均需标准 A-Pose · 导出 `.glb` 后用 Windows 免费 AccuRIG 一键绑骨）

| 角色 | 推荐用途 | WorkBuddy / `imagegen` 精准提示词（中英双语） |
| :--- | :--- | :--- |
| **男主角（玄黑鎏金侠客）** | 初期实机切片主角 | 写实国风3A游戏角色全身建模（黑神话悟空质感），九头身英俊东方青年侠客，高束玉冠马尾，剑眉星目，身穿玄黑鎏金绣纹宋明劲装窄袖侠客袍与皮质护腕束腰长靴，**严格对称标准A-Pose正面站立，双臂斜下45度离开身体，双手空手张开，双脚微开，无披风粘连，无武器，无底座**，纯灰白背景，4K写实PBR材质，适合游戏引擎绑骨。<br>`Photorealistic Chinese wuxia 3A game character, handsome young East Asian swordsman with 1:9 heroic proportions, dark obsidian and antique gold embroidered Ming-Song martial tunic, leather bracers and boots, strict symmetrical A-pose standing straight facing front, arms angled 45 degrees away from torso, empty open hands, no weapon, no cape, no base, clean studio neutral background, 2K PBR game asset ready for rigging` |
| **女主角（织金马面裙女侠）** | 初期实机切片女主 | 写实国风3A游戏角色全身建模，九头身清丽飒爽东方青年女侠，高马尾玉簪，身穿月白立领云肩短衫配暗红织金及踝改良马面裙（裙摆微开便于奔跑）与绣花短靴，**严格对称标准A-Pose正面站立，双臂斜下45度离开躯干，空手张开，无武器，无底座**，纯灰白背景，写实PBR丝绸织金材质。<br>`Photorealistic Chinese wuxia 3A game character, graceful heroic young East Asian female martial artist, high ponytail with jade hairpin, moon-white embroidered collared jacket and crimson-gold Ming Mamian skirt with clean silhouette and dark boots, strict symmetrical A-pose facing front, arms 45 degrees away from body, empty open hands, no weapon, no base, neutral studio background, 2K PBR game character` |
| **终极隐藏 BOSS「齐天残魂」** | 水帘秘洞压轴 BOSS | 黑神话风格写实东方神话战神灵猴武士全身模型，身披战损古金锁子黄金甲与暗铜吞兽护肩、头戴紧箍与双根长凤翎，神情威严沧桑，**严格对称标准A-Pose正面站立，双臂斜下45度离开身体，双手空手，无金箍棒，无破损长披风粘腿，无底座**，写实金属做旧与毛发PBR材质。<br>`Black Myth Wukong inspired mythic Monkey King warrior spirit, weathered antique golden scale chainmail armor and bronze beast-head pauldrons, fierce dignified simian face with golden headband and twin pheasant plumes, strict symmetrical A-pose standing straight facing front, arms 45 degrees away from torso, empty hands, no staff, no base, studio neutral background, 2K realistic PBR game boss asset` |
| **汾州小馆 · 梁掌柜（明厨NPC）** | 三四镇汾州小馆 NPC | 写实明清晋派古镇酒楼中年掌柜全身模型，和蔼精干，头戴软布巾，身穿深青粗布交领长衫系藏蓝围裙与布鞋，**严格对称标准A-Pose正面站立，双臂自然斜下离开身体，空手，无底座**，写实棉麻PBR质感，适合游戏NPC绑骨。<br>`Photorealistic Ming-Qing Shanxi ancient town tavern keeper middle-aged Chinese man, cloth cap, dark indigo linen tunic with apron and cloth shoes, strict symmetrical A-pose facing front, arms angled away from body, empty hands, no base, neutral studio background, 2K PBR game NPC` |

---

## 二、首批高复用国风英雄道具（零绑骨、刚体直用，可平替大半 Meshy 积分）

1. **山西汾酒 / 竹叶青红布封口陶坛 (`breakable-wine-jars`)**：
   - `传统山西杏花村古法陶瓷大酒坛，圆润厚重深褐釉面陶身，坛口严实包扎朱红色粗棉布并缠绕麻绳封口，贴做旧宣纸印章酒标，平底无底座，纯白背景孤立单物体，写实4K PBR陶瓷与布纹材质，游戏道具资产。`
2. **古风雕花宫灯 (`palace-lantern`)**：
   - `明清江南古镇木构雕花六角红绸宫灯，深栗老木透雕灯框、温润暖红真丝灯面、底部配金色丝穗流苏与顶部挂环，竖直居中孤立单物体，纯白背景，写实PBR材质，适合游戏悬挂复用。`
3. **老榆木八仙方桌 (`elm-dining-table`)**：
   - `中国传统明式老榆木雕花八仙方桌，温润深棕包浆木纹，四腿带简洁卷云牙板与横枨，四脚平齐落地，纯白背景孤立单物体，无碗碟杂物，写实PBR木材磨损质感。`
4. **如意金箍棒 (`ruyi-jingu-bang`)**：
   - `黑神话悟空风格写实如意金箍棒，通体乌黑锻铁长棍配两端做旧鎏金盘龙雕花金箍与云纹浮雕，竖直严格居中，纯白背景孤立单物体，写实做旧金属PBR游戏神兵。`
5. **写实镇门石狮 (`imperial-stone-lion`)**：
   - `中国古代寺庙与古镇汉白玉/青石雕刻写实坐姿石狮子，带莲花须弥石底座，肌肉线条威严，石缝带微弱岁月青苔与雨蚀包浆，正面朝前平底落地，纯白背景孤立单物体，写实PBR。`
6. **少林大雄宝殿鎏金古佛像 (`shaolin-buddha-statue`)**：
   - `中国山西宋明古刹遗韵鎏金释迦牟尼坐佛像与雕刻莲花宝座，深漆木胎表面带斑驳古金箔包浆，衣褶流畅庄严，正面严格对称，平底落地，纯白背景孤立单物体，写实PBR。`
