# Wave 1 房间校验适配器

该适配器复用已安装 `build-3d-game-rooms` 的官方 `room_contracts.py`，落实本仓库四间房、20 件独立道具的 WorkBuddy 混元 3D 零积分决策。

## 运行方式

在仓库根目录执行。

```powershell
python -B tools/room-gates/validate_room.py rooms/fenzhou-tavern --gate form
```

`--gate form` 默认启用技术预检。成功时退出码为 0，并包含以下输出。

```text
MODE: machine-preflight
humanFormApproval: pending
PASS: form gate
```

`--preflight` 可显式声明同一模式。适配器从真实 `milestone-reviews.json` 读取审批状态，要求 Form 为 `pending`，且 `approvedBy`、`approvedAt` 为空。其技术通过结果供人类视觉验收使用。Runtime 使用严格审批模式。

```powershell
python -B tools/room-gates/validate_room.py rooms/fenzhou-tavern --gate form --strict
python -B tools/room-gates/validate_room.py rooms/fenzhou-tavern --gate runtime
python -B tools/room-gates/validate_room.py rooms/fenzhou-tavern --gate form --json
```

`--strict` 要求真实 Form review 为 `approved`、`approvedBy` 为 `human-approved`，并填写签批时间。严格模式继续要求官方 `gates.form` 为 `true`。`--preflight --gate runtime` 会返回参数错误。

可用 `--official-scripts PATH` 显式指定官方 scripts 目录。默认路径为当前用户目录下 `build-3d-game-rooms/0.3.3/skills/build-3d-game-rooms/scripts` 的已安装插件缓存路径。输出记录实际官方文件路径和 SHA-256。

## 兼容边界

官方 0.3.3 没有供应商扩展接口。本实现解析官方源码的 AST，完整匹配五条 Meshy 专用配置检查和两条审批检查，每条必须恰好匹配一次。匹配失败会返回校验失败，供维护者复核上游变化。

五条供应商检查由仓库 WorkBuddy 契约承担。

- `provider` 为 `workbuddy-hunyuan3d`，`apiModel` 为 `hunyuan3d`。
- `creditsPerTexturedTask`、`hardCreditCeiling`、`maxChargedAttemptsPerAsset`、`consumedCredits` 均为整数 `0`。
- `meshyCallsAllowed` 与 `assetMergingAllowed` 均为 `false`。
- 每间房 `independentAssetCount` 为 `5`，`totalIndependentAssets` 为 `20`。
- 四间房原有 20 个资产 ID 完整保留，少林香炉与水帘洞火盆各自独立。
- 四间房的 Function 签批及 20 件道具的参考图签批均为 `human-approved`。
- 每条已记录 attempt 必须填写 WorkBuddy provider、独立 taskId 和整数零消耗。结构化记录中出现 Meshy 提交、授权或来源时校验失败。
- 进入 Form 或 Runtime 的目标房间必须具备全部 acceptedMesh。其余房间可等待每日配额。
- 已有 acceptedMesh 必须关联唯一成功 attempt。相对 GLB 路径必须位于所属房间内，真实文件 SHA-256 必须匹配。
- GLB 读取检查覆盖 version 2 容器、长度、JSON chunk、非空 POSITION accessor 及内嵌 BIN chunk。跨资产共用 taskId、已接受文件路径或实际文件 SHA-256 会校验失败。

Form 预检只延后 `Form gate explicit approval` 与 `gates.form must be true` 两项人工批准要求。官方 review evidence、`strangestElement`、全部 20 项 `formChecks`、四张角图、三张顶面图、环境图、房间/平面/开口/实例/参考图及 Runtime 检查继续执行。官方其余诊断文本原样保留，其中部分仍含有 Meshy 字样。

适配器以只读方式运行，受控 AST 只在进程内编译。房间 JSON 和已安装技能文件保持原始内容。

## 证据范围

提交与积分结论覆盖四份清单声明及其已记录 attempts。运行输出的 `wave.meshyEvidenceScope` 明示该范围。

几何、支撑、布尔、比例与相机等结论沿用官方 `final-report.json.formChecks` 及对应证据。主协调流程应在本轮 Blender 构建、官方审计与渲染完成后刷新报告，再运行本适配器。渲染文件的画面质量与 Form 最终签批由人类视觉验收确认。

## 回归与编译检查

```powershell
python -B tools/room-gates/test_validate_room.py
python -m py_compile tools/room-gates/validate_room.py tools/room-gates/upstream_contract.py tools/room-gates/test_validate_room.py
```

测试使用本目录下的临时副本及明确标识的三角形 GLB 测试夹具，覆盖待配额的 15 件资产、真实 pending review、严格审批、零积分类型、Meshy 记录、哈希、GLB、任务/资产合并、路径越界、官方检查保留与上游变更检测。
