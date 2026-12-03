# 《三四山河》Windows 生产主机 · Wave 1 四并发子 Agent 编排工单（`Build 3D Game Rooms` + `imagegen` · Function Gate）

> **生产环境**：Windows 11 (`i7-12700K / 32GB DDR5 / RTX 4060 8GB`)，项目根目录 `D:\Projects\SansiShanhe\`，Blender 4.5 LTS（推荐开启 **Cycles OptiX → RTX 4060**），目标正式运行引擎 **Unreal Engine 5（经 Unreal MCP 导入关卡）**，同时支持用根目录 `room-viewer.html` 或 `sites` 网页即时预览。

---

## 一、多并发隔离与安全红线（所有子 Agent 必须严格遵守）

1. **目录硬隔离（0 文件冲突）**：每个子 Agent 必须使用 `build-3d-game-rooms` 技能自带的 `scripts/create_room.py` 初始化并**仅写入自己的专属目录**（`rooms/<room_id>/`），严禁写入其他子 Agent 目录，严禁修改仓库既有 `world/`、`index.html`、`server/`。
2. **Blocking Function Gate（审批前 0 付费！）**：
   - 本轮 **只做到 Function Gate 结束并停下等待人工审批**；
   - **严禁提交任何付费 Meshy API 调用**，严禁在聊天、提示词或项目文件里读取/打印 `MESHY_API_KEY`。
3. **道具来源双轨兼容**：在 `props.json` 中为每件关键道具设计干净的孤立单件参考图提示词，并调用官方 **`imagegen`** 技能生成**纯白底、无裁剪、无杂物、无文字、清晰正面轮廓的孤立物体参考图**（审批后既可走 **Meshy 5 Image-to-3D**，也可交给 **WorkBuddy 混元生 3D** 导出 2K PBR `.glb` 节省积分！）。
4. **必须跑通确定性校验**：每个子 Agent 完成 Function Gate 后必须运行技能自带的 `scripts/validate_room.py` 对各自房间目录校验（0 error，不能拿 warning 替代必填项），并产出黑白工程平面图、门窗开口表与黑白开口蒙版接触表（`trace_opening_mask.py` + `compose_opening_contact_sheet.py`）。
5. **后续硬件限流提醒**：本轮 Function Gate + `imagegen` 4 并发无压力；后续获批进入 Form Gate 执行 Blender Cycles OptiX 渲染时，8GB 显存建议限制同时运行的 Blender 进程 **≤ 2**。

---

## 二、4 个并发子 Agent 分工明细

### 子 Agent 1：`rooms/fenzhou-tavern`
- **Family 适配器**：`references/families/social-hub.md`
- **主题**：三四镇永驻核心 **「汾州小馆」一楼大堂**（占地约 `14m × 10m`，净高 `4.2m`，`sponsorLocked: true`，严禁出现股票代码）
- **视觉参考**：
  - `docs/art-refs/fenzhou-tavern/01_ref_exterior.jpg`
  - `docs/art-refs/fenzhou-tavern/02_ref_interior.jpg`
  - `tex/sansi-town-arrival.webp`
- **核心需求**：正面 `≥ 3.0m` 宽真实敞开大门洞 + 两侧透暮色冷光的红木格栅窗（Boolean 开口）、左侧 L 形老木柜台 + 3 层红布封口山西汾酒/竹叶青陶坛酒架、右后方通向二层回廊的雕花木楼梯、中央 3 组八仙桌椅与青瓷酒具、顶部露梁与暖光宫灯。

### 子 Agent 2：`rooms/sansi-teahouse`
- **Family 适配器**：`references/families/social-hub.md`
- **主题**：三四镇临水 **「茶馆」**（`town:tea` 可热换品牌标准旗舰样板房，占地约 `12m × 9m`，净高 `3.8m`，出厂默认纯净零广告原名「茶馆」）
- **核心需求**：临水大格栅观景窗与 `≥ 2.6m` 敞开大门（Boolean 开口）、茶炉茶柜、独立可替换书法门匾与室内挂画槽位（支撑未来零重启热换品牌）、4 组临水茶席与说书小台。

### 子 Agent 3：`rooms/shaolin-great-hall`
- **Family 适配器**：`references/families/gameplay-room.md`
- **主题**：嵩山少林 **「大雄宝殿」**（主线第二幕试炼与门派首座战大厅，占地约 `20m × 15m`，净高 `7.5m`）
- **核心需求**：严格声明左右轴对称、正面 `≥ 3.6m` 巍峨山门真实 Boolean 开口、北端主尊鎏金佛坛与青铜大钟/香炉、两侧开敞立柱列、**大殿中央保留 `≥ 8m × 8m` 无遮挡 3A 动作试炼战斗区**。

### 子 Agent 4：`rooms/water-curtain-cave`
- **Family 适配器**：`references/families/gameplay-room.md`
- **主题**：雾桥悬瀑 **「水帘秘洞」**（齐天大圣隐藏线压轴 BOSS 战石窟殿，跨度约 `22m × 22m`，穹顶高 `10m`）
- **核心需求**：南侧 `≥ 4.0m` 宽水帘瀑布入口真实开口、穹顶天然天光裂缝开口（体积光束）、北侧青石高台供插立「如意金箍棒」残影、中央 `≥ 12m` 直径宽敞环形 BOSS 战圈（供「齐天残魂」二阶段雷霆与分身突袭无阻挡闪避）。

---

## 三、总协调者汇总交付（等待人工审批放行）

4 个子 Agent 全部跑完 Function Gate 后，由总协调者统一汇总：
1. 4 间房的 `validate_room.py` 校验结果表 + 工程平面图 / 开口表 / 开口蒙版接触图 / `imagegen` 孤立道具图路径；
2. **跨 4 间房去重合并后的共享道具池清单**（如宫灯、八仙桌、长凳、柱础、青瓷碗碟、香炉等共用，减少一半 3D 生成成本）+ 标注哪些走 **WorkBuddy（混元生 3D）**、哪些走 **Meshy 5** 及预估积分上限；
3. 停在 **Function Gate Approval** 等待人工确认后，再启动 Asset Gate 与 Form Gate。
