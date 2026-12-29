# 《夜班车》人物美术与动作

## 8.0　车站群像

下图各列依次为剧情原画、7.0 正面、8.0 正面、8.0 斜侧和 8.0 侧面。原画和两版实机共用地面与比例尺。

![五人近照对照](atelier/station/portraits.webp)

[桌面近景](atelier/station/desktop.webp) · [竖屏近景](atelier/station/phone.webp) · [四视图](atelier/station/lineup.webp) · [动作](atelier/station/motion.webp) · [轮廓差异](atelier/station/deviation.webp) · [留出视角](atelier/station/holdout.webp)

### 角色与体量

四位求生者以足底到颅顶为六个头长，算上帽子、发髻和制服的站立高度统一为 2.00 场景单位。校长的高度为 2.44，肩关节间距约 0.605。对局统一乘 1.12，玩家和同伴的差异只体现在脚下标记。遮挡后重新出现时改变像素覆盖率。衣装、过场和局内使用剧情版的脸。7.0 的造型偏好键已停用，原有衣装和章节键继续使用。

| 角色与逐轮报告 | 制作重点 | 肩关节间距 | 正面全身 IoU | 背面全身 IoU |
| --- | --- | ---: | ---: | ---: |
| [林秋](atelier/station/lin/report.json) | 圆眼镜、发髻、三道围巾褶与披肩接缝 | 0.455 | 82.4 → 83.7% | 81.1 → 82.2% |
| [玛拉](atelier/station/mara/report.json) | 铜色卷发、耳机线、帽徽、接听时的肩章 | 0.372 | 82.6 → 83.7% | 81.3 → 83.6% |
| [陈守时](atelier/station/chen/report.json) | 鬓角、放大镜、表链、皮围裙与收袖 | 0.422 | 63.3 → 73.4% | 63.0 → 75.3% |
| [伊莱亚斯](atelier/station/elias/report.json) | 大翻领、领巾、救援动作和握药箱的手 | 0.436 | 61.9 → 76.8% | 63.0 → 79.0% |
| [校长](atelier/station/guard/report.json) | 分钟刻线、螺钉、点名指针和酒红内衬 | 0.605 | 71.6 → 79.2% | 70.9 → 78.7% |

每项由 7.0 与 8.0 分别对照同一张完整剧情设定图得出。正面平均 IoU 从 72.34% 到 79.37%，背面从 71.87% 到 79.77%。重叠区做高斯模糊后逐像素比较 CIELAB 距离，正面平均从 30.78 降到 14.77，背面从 31.71 降到 15.28。与更早的 6.0 对比，玛拉的正背面与林秋的背面轮廓仍有退步。陈守时的手臂张角和伊莱亚斯的药箱在热图上差异较大。卷发、指缝和衣料间隙都会触发小孔警报，需结合动作检查。以上指标只衡量原画对齐和配色。

### 制作和复查

从 [OpenGame](https://opengame.io/gcd) 预览中筛选六个绑骨样本，逐一在 Blender 中检查。沿用自己的网格和动作，借用样本的肩宽、掌部和指节比例。第一批五人提供手部尺寸中位数，最后一人只参与校长肩宽测量。[测量工具](../tools/atelier/armature-fit.py)接受依次编号为 621、745、916、1127、2090、1206 的本地 GLB。仓库已包含测量结果，运行游戏无需下载样本。[近景面部](../tools/atelier/portraits.py)从本项目脸部控制网格细分，每人 2731 个顶点和 5388 个三角面，保留原画 UV。远景切回低模。双手各增加腕、拇指与四根双节手指，握力随步态、文件和药箱变化。披肩随肩骨抬起，衣摆沿用 7.0 的固定腰线和腿部碰撞约束。未求解布料自碰撞和全部道具碰撞。

使用装有 bpy 的 Python 重建面部。验收用 OpenCV、NumPy、Playwright 和 Chrome。以下命令以新目录对比存档中的经典造型和当前版本，常规方向为正面、45°、侧面和背面。所有方向共用 768 × 1024 正交构图和每单位 320 像素的标尺。终验另外打开低机位、斜后方和俯视三组灯光。留出视图按旧、新成对排列。

```sh
python tools/atelier/portraits.py
python tools/atelier/fit.py lin .sim/recheck-lin-classic --classic --note "6.0"
python tools/atelier/fit.py lin .sim/recheck-lin-current --baseline .sim/recheck-lin-classic --final --note "current"
python tools/atelier/small-mask.py .sim/recheck-lin-classic .sim/recheck-lin-current
python tools/atelier/ensemble.py output/ensemble.mp4
```

最后一条命令需要 FFmpeg，使用游戏中的五套骨架直接渲染 192 帧无声动作演示。可用 `--ffmpeg` 指定程序路径，使用 `--software` 切换到软件渲染。为免覆盖已有录像，请指定新的输出文件名。

本轮记录包括 7.0 基线、6.0 对照、五轮试装及终验。逐轮报告含改动说明和疑似空隙像素数。每人目录保留四视图、热图、局部放大和留出视角。[林秋第三轮](atelier/station/lin/3-review.webp)可与[终验](atelier/station/lin/final-review.webp)对照。原始渲染和掩码在制作机的 `.sim/v8-角色-轮次`。在保留全部原始目录的机器上运行 `python tools/atelier/station-archive.py` 复核并生成图表。AMAX 与本机对 84、132、188 像素高度的 30 组剪影复算一致。

## 7.0　六头身造型（历史版）

本节记录提交 `67ea238` 的造型、界面和脚本。下列 7.0 命令需在该提交下运行，其头像参照与 8.0 不同。

[桌面近景](atelier/six/close.webp) · [竖屏试穿](atelier/six/wardrobe.webp) · [跑步和互动动作](atelier/six/motion.webp)

![五人正面、斜侧、侧面与背面实渲](atelier/six/lineup.webp)

剧情版与像素版共用 [五官、发型、头饰和校长面罩的三维绘制代码](../src/engine/model/heads.ts)。像素版仍填充格点，剧情版把球体、方块和连杆直接合并到蒙皮网格。以站立地面到颅顶为六个下颌至颅顶的高度，帽檐、耳机和发束另计。衣装、过场和对局共用造型选择，关闭「六头身」可还原 6.0 的头部和服装渲染。设置保存在 `eev.six.v1`，换装和章节存档沿用原键。

### 试穿记录

| 角色 | 重点 | 正面头部 IoU | 正面全身 IoU | 背面全身 IoU |
| --- | --- | ---: | ---: | ---: |
| [林秋](atelier/six/lin/report.json) | 细镜框、抬肩、长衣摆 | 68.8 → 94.0% | 82.6 → 85.2% | 81.7 → 84.0% |
| [玛拉](atelier/six/mara/report.json) | 耳麦、接听、短外套腰带 | 61.5 → 96.6% | 81.0 → 86.1% | 79.7 → 84.7% |
| [陈守时](atelier/six/chen/report.json) | 表链、围裙、弯腰 | 81.9 → 96.1% | 65.9 → 66.9% | 65.5 → 66.4% |
| [伊莱亚斯](atelier/six/elias/report.json) | 医药箱与救援姿势 | 80.2 → 95.2% | 63.5 → 64.6% | 64.5 → 65.6% |
| [校长](atelier/six/guard/report.json) | 警戒面罩、肩盖、长制服 | 59.9 → 94.4% | 68.7 → 72.0% | 67.4 → 70.6% |

数值由旧版和新版分别与同一张目标图比较。目标的下颌以上来自像素引擎按六头身投影的格点，下方沿用原正背设定图。头部数据反映两个渲染器对同一套设计的还原程度。陈守时和伊莱亚斯的肩宽、站姿与旧设定仍有差距。轮廓分数无法判断表情或布料内部穿插。

[动作对照](atelier/six/motion.webp) 每行依次展示奔跑、翻越、救援、工作。玛拉最后一张为接听，校长中间两张为挥击与拾取。[披肩与布料](../src/art/Drape.ts) 在脚部 IK 后更新。肩盖跟随抬臂，肘膝补间骨分担折角。两片 7 × 4 控制网格以 60 Hz 求解，固定腰线，每步四轮长度约束与同侧腿部胶囊碰撞。里衬、外层、滚边共享控制点。围巾和挎包仍用受限弹簧，未做全身自碰撞。极端姿势下，布片之间及其与道具之间仍可能局部重叠。

### 复核

在仓库根目录运行 `npm test` 检查绑定比例、四权重归一、固定腰线、停步回落、16 套衣装和校长制服。使用 Python、OpenCV、NumPy、Playwright 和 Chromium 复查下列画面。旧版和候选版共用同一正交相机、320 像素每世界单位、768 × 1024 画布和固定灯位。四个常规方向外另留低机位、斜后方、俯视三组角度和光照，只在终验时查看。

```sh
python tools/atelier/fit.py lin .sim/six-lin-base --six --note "classic"
python tools/atelier/fit.py lin .sim/six-lin-final --six --baseline .sim/six-lin-base --final --note "six"
```

输出目录必须尚未创建。替换角色名即可复测其他人。开发迭代时在基线和终验间另存 `1` 和 `2` 两轮，用 `--previous` 指向上一轮。每人目录下保留各轮四视图、差异热图、局部放大、动作和终验图。原始图、掩码和逐行宽度在本机 `.sim/six-*`。备齐各轮后运行 `python tools/atelier/six-archive.py` 复查指标并导出压缩图与衣装头像。AMAX 与本机对 84、132、188 像素高的 30 组正背剪影复算一致。

[林秋抬手](atelier/six/lin/2-motion.webp) · [玛拉腰带](atelier/six/mara/final-motion.webp) · [陈守时细节](atelier/six/chen/final-details.webp) · [伊莱亚斯四视图](atelier/six/elias/final-review.webp) · [校长留出视角](atelier/six/guard/reserve.webp)

## 小尺寸复查

用 [small-mask.py](../tools/atelier/small-mask.py)读取固定相机导出的二值掩码。以基线人物高 84、132、188 像素等比缩小整幅画面，各版本共享采样网格。OpenCV 区域重采样后按覆盖一半判定。AMAX 工作站只在内存中读取掩码，CPU 计算的十二组结果和本地完全一致。这里测的是小尺寸下的外形保留，五官、材质和动作仍需看实机。

| 人物 | 高度 | 正面 IoU 改前 → 改后 | 背面 IoU 改前 → 改后 |
| --- | ---: | --- | --- |
| [林秋](atelier/lin/small.json) | 132 px | 74.06% → 83.47% | 70.90% → 82.73% |
| [玛拉](atelier/mara/small.json) | 132 px | 68.86% → 86.61% | 67.99% → 85.36% |

```sh
python tools/atelier/small-mask.py .sim/mara-fit-base .sim/mara-fit-final
```

## 5.1　玛拉的报务制服

原有截面来自项目的 TripoSR 和 Blender 管线。开始前按整套 3–4 人日评估，实际在这套截面上做两轮修改。5.0 的基线、每轮剪裁与留出验收都采用下文同一套固定机位和 OpenCV 脚本。只改默认剧情制服，保留换装与像素烘焙分支。

| 版本 | 正面 IoU | 背面 IoU | 正面和背面平均边界误差，像素 | 重点 |
| --- | ---: | ---: | --- | --- |
| [5.0 基线](atelier/mara/base-review.webp) | 68.73% | 68.24% | 10.23 / 10.66 | [肩章偏低，靴筒太短，裤腿粘连](atelier/mara/base-details.webp) |
| [第一轮](atelier/mara/1-review.webp) | 77.07% | 78.08% | 5.61 / 5.54 | [提高腰线和报务包，拆分马裤，收袖口](atelier/mara/1-details.webp) |
| [第二轮](atelier/mara/2-review.webp) | 86.02% | 85.05% | 3.18 / 3.63 | [调整领口、袖肩和裤腰，卷发边缘增量](atelier/mara/2-details.webp) |

[固定四视角](atelier/mara/final-review.webp)　·　[留出视角](atelier/mara/final-reserve.webp)　·　[最终指标](atelier/mara/final.json)

正背原稿互相镜像后的重合度是 88.68%。侧面、斜面与三张留出图用于排查帽檐、耳机、衣摆、袖肩和马裤的视角退化。细碎发卷、耳机导线和指尖仍有轮廓误差。正面原稿里的邮包位置比模型偏低，包带和裤面仍有部分原画的阴影。动态表演另用游戏镜头检查了[看底联](south/slip.webp)和[听电话](south/call.webp)，不计入轮廓分数。

## 4.2　林秋试装

在已有骨架上安排两轮裁剪，最多三轮。先调整大衣、披肩、发髻和肩腕，第二轮检查转身会露出的接缝。保留随身物和动作关节。原稿中没有书袋和手里的书，正背两张原画镜像重合度也只有 90.57%，不以满分为目标。

| 版本 | 正面 IoU | 背面 IoU | 正面和背面平均边界误差，像素 | 说明 |
| --- | ---: | ---: | --- | --- |
| [4.1 基线](atelier/lin/base-review.webp) | 74.24% | 70.91% | 8.59 / 9.98 | [手腕和下摆](atelier/lin/base-details.webp)偏低 |
| [第一轮](atelier/lin/1-review.webp) | 82.11% | 80.40% | 5.40 / 5.98 | [卷袖和高髻](atelier/lin/1-details.webp)，侧面袖山穿出披肩 |
| [第二轮](atelier/lin/2-review.webp) | 83.60% | 82.68% | 5.05 / 5.40 | [压低袖山，调整领褶](atelier/lin/2-details.webp)，收窄靴筒 |

正交视图 576 × 864，每米 320 像素。原稿在首次测量时等比缩放至基线高度，固定鞋底、中心轴和光源，后续轮次不再配准。使用透明度提取轮廓，包含内部空隙，统计双向距离。蓝色标出缺少的部分，红色标出多出的部分，黄色是小空隙候选。细发和指缝也会触发，无法用二维掩码证明模型内部没有穿插。正背面用原画，其他视图只比较实机版本之间的差异。

完成剪裁后才查看[仰视冷光、后侧逆光与高位顶光](atelier/lin/final-reserve.webp)。与[基线](atelier/lin/final-review.webp)对照，发簪、书袋、靴底和前后片都在。左手夹着书，和原画摊开的手仍有差别。[最终数据](atelier/lin/final.json)中 vs_previous 表示基线与成品，vs_art 表示成品与原稿。

从项目根目录运行，开发环境需要 Node、已安装的 npm 依赖、Python 3.10+、numpy、opencv-python-headless、playwright 与 Chromium。可用 CHROME 指定本机浏览器。每轮用新目录，保留 PNG、黑白掩码、差异图、宽度表和修改记录。日常只看 review.png 和 details.png。最后一轮用 reserve.png 替换局部图。可选 lin、mara、chen、elias、guard。

```sh
python tools/atelier/fit.py lin .sim/fit/base --note "before tailoring"
# 调整模型后运行
python tools/atelier/fit.py lin .sim/fit/first --baseline .sim/fit/base --note "first cut"
python tools/atelier/fit.py lin .sim/fit/second --baseline .sim/fit/base --previous .sim/fit/first --note "shoulder seam"
python tools/atelier/fit.py lin .sim/fit/final --baseline .sim/fit/base --final --note "holdout review"
```

## 动手前的评估

以一个人完成一套角色的原画整理、几何、绑定、动作修正和多机位复核为单位。这里是估算的人日，用来安排先后次序。共用的着色和动画系统只计一次。

| 人物 | 工作量估计 | 远处首先要读出的特征 | 近景重点 | 高风险动作 |
| --- | --- | --- | --- | --- |
| 林秋 | 4–6 人日 | 红色长围巾、蓬松发髻、偏肩书袋、靛青斗篷的三角形 | 近视镜片、散发、书页和领口的红枫 | 抱书、蹲读、奔跑时丝巾与包的避让 |
| 校长 | 4–6 人日 | 瘦高剪影、像站钟的面罩、开合的背甲和漆黑长衣 | 瓷面、铜件、指针、号灯 | 头部先转、点名展开、携人过门、扑空后收势 |
| 玛拉 | 3–4 人日 | 斜戴报务帽、赤褐卷发、松绿色短外套、铜线 | 耳机与耳边的卷发、纸带和肩章 | 发报手势、递交纸带、越障 |
| 陈守时 | 3–4 人日 | 低重心、白发、短工装和皮围裙 | 眉弓皱纹、银须、放大镜、发条工具 | 弯腰搭线、爬楼时围裙下缘与膝盖 |
| 伊莱亚斯 | 3–4 人日 | 高肩、深发、米白分叉大衣、青绿医箱 | 下颌胡茬、医护标记和领巾 | 单膝救助时手臂、药箱与衣摆的空间 |
| 共用管线 | 5–8 人日 | 从四个方向验证轮廓 | 纹理与几何分离、面部拓扑、近远景切换 | 触地、转身、楼梯、翻越、受伤、被扛和交接 |

## 制作边界

- 原始角色、故事和材质均属于这个项目。保留林秋四人及校长的职业与行动动机。所有调查员都是成年人。动作和外观可以不同，交互半径与碰撞公平性不随衣装变化。
- 角色轮廓首先在实机俯视机位核对。衣装、故事特写、固定布光的模型检视都使用游戏骨架。面部纹理贴在有眼窝、鼻梁、颧骨和下颌的曲面上，头发、配饰、衣摆和随身物各自作三维遮挡。
- 像素版需要从指定的原始绑定姿态烘焙。剧情版可以采用独立造型和附加关节，避免烘焙时把镜片、围巾或足部的改动混入像素版。

## 3.4 的运行路径

[角色设定原稿](CAST_ART.md)记录了色稿、四张面部贴图和五组正背面全身建模参考图。[固定灯光正面与侧面](atelier/faces.webp)和[动作检视](atelier/bodies.webp)展示了实机网格。

- `src/art/Characters.ts` 持有骨架，区分剧情与切片烘焙。衣装由 `Atelier.ts`、`NightTailor.ts` 负责。裙摆在髋骨坐标系避开后踢的小腿，前襟分别跟随大腿。渲染网格的分段和色彩不会改变碰撞体。
- `CastFace.ts` 从 468 点曲面延展至头颅后部，眼睑跟随关节，视线仅影响眼窝区域。剧情相机、衣装间和实战用同一份面部资源。照明和衣料放在 `CharacterSkin.ts`。皮肤、刻度、金属、玻璃和衣料保持各自的反光强度。
- `src/core/Gait.ts` 计算脚印，`FootPlant.ts` 在实际的世界坐标解算膝关节和踝关节。冲刺、受伤、搬运更改下一次踏步的步幅，已踩实的鞋底不会跟着改。镜头捕捉不到的那一帧仍由模拟发出脚步事件。
- `src/world/Cutaway.ts` 为同一建筑指定同一组剖切状态。阴影、遮雨和通行判定保留实体。摄像机只在遮挡时使用 224 × 224 的局部深度纹理，由 `OccludedOutline.ts` 比较完整遮挡物与当前蒙皮，再由 `PostFX.ts` 描出受挡轮廓。地面相对高度由 `StageFloor.ts` 和碰撞楼层表共同决定。

## 离线重建与检查

日常运行、开发和发布使用仓库中的 `face-cages.json` 与纹理，不需要安装下面的工具。重做网格时，在独立 Python 3.12 环境中安装 mediapipe 0.10.32、numpy、Pillow，把 [Face Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) 与 [canonical_face_model.obj](https://raw.githubusercontent.com/google-ai-edge/mediapipe/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) 保存到项目的 `.sim/`，运行 `python tools/sculpt-faces.py`。数据源和修改说明见[授权清单](../CREDITS.md)。

用 Python Playwright 和 Chromium 运行 `python tools/character-sheet.py after`，可设环境变量 `BUSTS=1` 观看头部，`CHROME` 指定浏览器，`OUT` 指定目录。启动 Vite 后，`python tools/station-view.py http://localhost:5173 .sim/station` 可检查地面、泵房、楼梯、阳台、火车与雨棚。手动核对衣摆时同时检查奔跑、转身、施救和搬运。自动检查使用 `npm test`、`npm run test:mini` 和 `npm run build:mini`。

## 3.5 的剪裁与投影

重做角色时先在[正背两面原稿](CAST_ART.md)里确定眼睛、肩峰、腰线、袖肘、裤脚的位置。正面图提供生成模型的轮廓，背面图给出背带、帽后纹理和衣褶的方向。衣料只在绑定姿态投影一次，镜头走到侧后方也不会改用另一张脸。

| 文件 | 负责的工作 | 可以调整的量 |
| --- | --- | --- |
| [quick-sculpt.py](../tools/atelier/quick-sculpt.py) | 由正面透明稿通过 TripoSR 提取三维表面与颜色 | 初始分辨率、等值面和缓存 |
| [section-scan.py](../tools/atelier/section-scan.py) | Blender 中焊接、去除碎片、重算法线、平滑、减面，沿身高方向取 63 个截面 | 截面间距、射线密度、减面目标 |
| [fittings.py](../tools/atelier/fittings.py) | 从截面中分开躯干、裤腿与外侧袖子，提取与身高相关的尺度 | 剖面平滑和局部取样 |
| [DressForms.ts](../src/art/DressForms.ts) | 把截面和原画标定点转为可弯曲的环线和衣片，设置开衩与前后两套 UV | 领口、宽松量、侧缝、衣摆、鞋面 |
| [Salon.ts](../src/art/Salon.ts) | 头骨上的绘制区域、独立发束、发髻、报务帽和耳机线 | 轮廓、卷曲、发际线、牵引 |
| [HandProps.ts](../src/art/HandProps.ts) | 包、工具、药箱和背部灯罩 | 挂点和活动范围 |
| [CharacterSkin.ts](../src/art/CharacterSkin.ts) | 三维绑定、材质、侧缝混合、远景降面 | 粗糙度、光照、远近索引 |

初模中的手掌、两脚之间、围巾下方会有粘连。只从 Blender 取体积和曲率参考，服装沿各自骨骼重建拓扑，披肩、下摆、内衬和中间的护襟各有一片网格。四人的日常制服和校长使用新裁片，三种节日服装保持单独的版型和染色。像素烘焙仍调用原来的模型。任何一张布料纹理加载失败，都保留该片的底色。

`sections.json` 的每行依次保存中部半厚、轮廓半宽、脊线偏移、袖子半厚、最小横坐标、最大半厚、边缘半厚。横坐标以身高的 1/96 为单位，深度和偏移以身高的 1/10000 为单位。第 1 行在头顶向下 1/64 身高处。绑定点由 `Characters.ts` 制定。不会把衣摆的宽度写入角色碰撞半径。

### 重做初模

需要两个独立的 Python 环境。下列步骤已在 Windows 上使用 Python 3.12、ONNX Runtime 1.22.1、NumPy 2.2.6、SciPy 1.14.1、PyMCubes、Pillow，以及 Python 3.13 下的 bpy 5.2.6 运行。将 [TripoSR 的 ONNX 导出](https://huggingface.co/fernandotonon/QtMeshEditor-triposr-onnx/tree/01b2f1add36601f964a89fd8a3159919ced4aa40) 保存在 `.sim/tripo/`。下表列出 SHA-256 校验值。

| 文件 | 摘要 |
| --- | --- |
| triposr_encoder_int8.onnx | `0439dd35121fde195e73f93b0d81113be67ef9c1caa1db6498ae6c16e12fe089` |
| triposr_decoder.onnx | `68ab06fb5ed4646c6dc15293ec83de62ba11d50294030795e860bea96cd81706` |

下面用 `python` 表示 ONNX 环境，`python-bpy` 表示装有 bpy 的解释器。运行命令时可以直接使用两个解释器的路径。

```powershell
New-Item -ItemType Directory -Force .sim/repro
foreach ($actor in 'lin','guard','mara','chen','elias') {
  python tools/atelier/quick-sculpt.py "public/assets/people/$actor-front.webp" --out ".sim/repro/$actor.npz" --resolution 256
}
python-bpy tools/atelier/section-scan.py .sim/repro/lin.npz .sim/repro/guard.npz .sim/repro/mara.npz .sim/repro/chen.npz .sim/repro/elias.npz --out .sim/repro/scan.json --blend .sim/repro/figures.blend
python tools/atelier/fittings.py .sim/repro/scan.json .sim/repro/sections.json
```

复核五个初模的肩线和背部后再替换 `src/art/sections.json`。不同计算后端的浮点舍入可能改变少量剖面采样。权重和中间文件不随网页发布。
