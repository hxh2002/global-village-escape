# 《夜班车》人物美术与动作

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

[角色设定原稿](CAST_ART.md)记录了色稿、四张面部贴图和五张全身建模参考图。[固定灯光正面与侧面](atelier/faces.webp)和[动作检视](atelier/bodies.webp)展示了实机网格。

- `src/art/Characters.ts` 持有骨架，区分剧情与切片烘焙。衣装由 `Atelier.ts`、`NightTailor.ts` 负责。裙摆在髋骨坐标系避开后踢的小腿，前襟分别跟随大腿。渲染网格的分段和色彩不会改变碰撞体。
- `CastFace.ts` 从 468 点曲面延展至头颅后部，眼睑跟随关节，视线仅影响眼窝区域。剧情相机、衣装间和实战用同一份面部资源。照明和衣料放在 `CharacterSkin.ts`。皮肤、刻度、金属、玻璃和衣料保持各自的反光强度。
- `src/core/Gait.ts` 计算脚印，`FootPlant.ts` 在实际的世界坐标解算膝关节和踝关节。冲刺、受伤、搬运更改下一次踏步的步幅，已踩实的鞋底不会跟着改。镜头捕捉不到的那一帧仍由模拟发出脚步事件。
- `src/world/Cutaway.ts` 为同一建筑指定同一组剖切状态。阴影、遮雨和通行判定保留实体。摄像机只在遮挡时使用 224 × 224 的局部深度纹理，由 `OccludedOutline.ts` 比较完整遮挡物与当前蒙皮，再由 `PostFX.ts` 描出受挡轮廓。地面相对高度由 `StageFloor.ts` 和碰撞楼层表共同决定。

## 离线重建与检查

日常运行、开发和发布使用仓库中的 `face-cages.json` 与纹理，不需要安装下面的工具。重做网格时，在独立 Python 3.12 环境中安装 mediapipe 0.10.32、numpy、Pillow，把 [Face Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) 与 [canonical_face_model.obj](https://raw.githubusercontent.com/google-ai-edge/mediapipe/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) 保存到项目的 `.sim/`，运行 `python tools/sculpt-faces.py`。数据源和修改说明见[授权清单](../CREDITS.md)。

用 Python Playwright 和 Chromium 运行 `python tools/character-sheet.py after`，可设环境变量 `BUSTS=1` 观看头部，`CHROME` 指定浏览器，`OUT` 指定目录。启动 Vite 后，`python tools/station-view.py http://localhost:5173 .sim/station` 可检查地面、泵房、楼梯、阳台、火车与雨棚。手动核对衣摆时同时检查奔跑、转身、施救和搬运。自动检查使用 `npm test`、`npm run test:mini` 和 `npm run build:mini`。
