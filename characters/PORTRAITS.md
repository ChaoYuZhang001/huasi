# 游客角色模型

行旅设置中的八张缩图分别取自八个可选人物的游戏模型。自己和同行玩家共用同一套人物资源。每个 GLB 包含头颈、眼球、睫毛和头发。眉毛与面部一起烘焙，眨眼同时驱动眼睑和睫毛。女游客的马尾有独立轮廓，会随步伐轻摆，发根保持固定。

## 素材

头颈基体、青年男女形变、表情与眼球来自 [MakeHuman 模型库](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data)。肤色底图、棕色眼图及 eyelashes01 睫毛使用其系统素材。[CC0 素材清单](https://github.com/makehumancommunity/makehuman-static-website/blob/master/content/Assets/AssetPacks/makehuman_system_assets.md) · [使用的素材版本](https://github.com/dmaugis/makehuman-py3-assets/tree/2f4033a364a7e97479e17ed630ccb999395730c6/base)

人物外观依据项目提供的 1536 × 1024 像素双人六格参考图。近景提供肤色、眉眼、唇形、发际和前额发纹。行走侧影用于约束鼻尖、下颌和发量。头发遮住的区域和背部发流由建模补足。上衣正面、口袋、盘扣、袖片和下装布纹取自同一张参考图。背部衣片使用参考图中的布料重建。女装的包带绕过右肩，接到左胯的皮包。包盖和搭扣取自行走侧影，手指遮住的一小段包面用相邻皮纹补齐。

## 重新烘焙

使用安装了 NumPy、SciPy、Pillow 和 OpenCV 的 Python。准备以下本地输入。

- 将基体保存为 `base.obj`。将 `asian-{male,female}-young.target` 和 `young_lightskinned_{male,female}_diffuse3.png` 分别命名为 `male.target`、`female.target` 和 `male.png`、`female.png`。
- 眼球使用 `hi-eyes.obj`、`hi-eyes.mhclo` 和 `eyes.png`。睫毛的 OBJ、mhclo 和 PNG 使用 `eyelashes01` 前缀。眼睑和嘴角表情 target 保留原名。
- `tools/visitor-controls.npz` 保存每人的 478 组对应点。`neutral` 是中性头模表面以米计的三维坐标，`ref` 和 `side` 的前两列分别是近景和走路侧影在原图中的像素坐标。更换选角图时，需重新标定这些点和发型轮廓。

```sh
python tools/bake-visitor-heads.py SOURCE_DIR CASTING_SHEET.png
python tools/bake-visitor-tailoring.py CASTING_SHEET.png
```

## 常驻人物与行旅造型

城镇使用同一套骨骼驱动交领、短褂、下裳和裤腿。云生的拼田僧衣、行杖，沈姨的围裙、肩巾，阿简的书帽、书册，以及杜艄公的斗笠、短披风都附在对应的人物上。近景使用带眨眼的面部模型。发髻、簪和胡须有独立轮廓；剃度、束发和灰发底图来自项目已有的头部模型，按头模表面位置着色。

衣领的叠穿、正面留白和道具轮廓参考胡金铨《侠女》修复剧照与 TVB 1983 年《射鵰英雄傳之鐵血丹心》的角色造型。人物转面检查参考暴雪的多角度角色资料和 Riot 的剪影、比例要求。项目模型保留《三四》自己的服装和角色设定。[《侠女》修复资料](https://cdn-media.festival-cannes.com/film_film/0002/14/ea99bc956fc5521f248ab17885f0e4bf9ec473e8.pdf) · [TVB 剧集资料](https://tvbanywherena.com/series/1601-Legend-of-the-Condor-Heroes-1) · [Blizzard 角色资料](https://news.blizzard.com/en-gb/article/19881985/introducing-cosplay-reference-kits) · [Riot 角色美术课程](https://www.riotgames.com/en/artedu/character-art)

在项目根目录运行 `python tools/bake-resident-scalps.py` 可用现有两份游客 GLB 重建常驻人物发型底图。脚本依赖 NumPy 和 Pillow。
