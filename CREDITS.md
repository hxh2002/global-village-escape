# 《逃离地球村》制作与授权

## 像素夜班车

`tools/voxel-bake.ts` 从本项目的车站模型提取建筑、雨棚和道具表面的水平切片。`tools/rig-bake.ts` 采样原项目四套平民服装与校长制服、骨架和动作。头部、机械设备、场景交互物件、切片投影与光照由项目代码生成。技术参考为 [ply2d](https://github.com/danielwh2/ply2d) 的切片思路和 [Susuki](https://github.com/Baylel-Games/susuki) 的像素场景渲染方式，未导入外部游戏资源或引擎代码。独立模型预览工具使用 Three.js 与 OrbitControls，构建时复制 [MIT 许可](public/licenses/three.txt)。

小工具中的字标、站台和图标由 `src/arcade/` 的绘制代码生成。界面使用 TakWolf 的 [Fusion Pixel 12px 2026.11.10](https://github.com/TakWolf/fusion-pixel-font/releases/tag/2026.11.10) 简体中文等宽版子集，修改后命名为 Night Express Subset。字体和上游字形的许可全文随 [licenses.json](src/arcade/entry/licenses.json) 分发。小工具包不包含下列剧情版的字体、图像、录音和 3D 依赖。

## 8.0.0　车站群像

使用 [OpenGame GCD](https://opengame.io/gcd) 的六份本地 GLB 做人体比例研究，目录编号为 621、745、916、1127、2090、1206。[Blender 测量工具](tools/atelier/armature-fit.py)提取肩宽相对身高的比例，汇总前五人双手的掌部截面和指节比例。仓库保留量化尺寸，角色网格、服装、贴图、骨架和动作由本项目制作。没有随游戏或仓库分发 GCD 模型、原图或动画。下载和使用原始素材请参阅 [OpenGame 许可](https://github.com/opengamehq/game-character-database/blob/main/LICENSE.md)。

## 5.0.0　南岸

远岸全景由 OpenAI 内置 imagegen 为本项目生成，见[制作记录](docs/SOUTH.md)。[沿河风场](src/south/Wind.ts)改编自 Felix Yang 的 [Vitrine · A Bend in June](https://github.com/felixpy/vitrine/blob/76684e8aec1caa04d4728ceab590a2216abc0f15/src/scenes/three-tableaux/works/a-bend-in-june/wind.ts)，© 2026 Felix Yang，[MIT 许可](public/licenses/vitrine.txt)。树冠、落叶、栈桥、水光和人物交互由本项目实时绘制。落水和拨号使用现有 Web Audio 音效系统合成。

## 4.2.0　实机剪裁

[OpenCV 验收工具](tools/atelier/fit.py)改编了 [dollkit](https://github.com/king78122/dollkit/tree/43263bebbb1e761cf76a42072c9b023ded9eeb26/skills/dollkit/scripts) 的逐行边界测量、掩码叠合和距离变换算法。© 2026 寒冬冰心，[MIT 许可](tools/atelier/dollkit-LICENSE.txt)。实机使用项目自身的 Three.js 骨架。固定区域并排检查参考了 [Unreal Model Pipeline](https://github.com/bordumb/unreal-model-pipeline/blob/df9bf87/docs/diagnostics/shared/compare.md) 的方法，没有引入其源码或人物素材。

## 4.0.0　周一来拿

[题字和竖屏画](docs/ART_400.md)由 OpenAI 内置 imagegen 为本项目生成。图书室、雨棚、列车进站的立体声效果由 OpenAI Sound 生成，使用 [NumPy 与 FFmpeg 做片段剪辑](tools/atelier/cut-room-tone.py)，混音时叠加原有环境声。无新增配乐或语音。首章继续使用本项目原有合成对白。

## 剧情版人物

[角色原画、投影纹理及生成记录](docs/CAST_ART.md)由 OpenAI 内置 imagegen 为本项目生成。使用 MediaPipe Face Landmarker 离线定位绘制的角色五官。游戏无需摄像头、识别服务、模型权重或远程 API。衣装、佩饰、站钟面罩、骨架和动作在项目内绑定。

五个角色的体积研究使用 [TripoSR](https://github.com/VAST-AI-Research/TripoSR) 及其 [ONNX 导出](https://huggingface.co/fernandotonon/QtMeshEditor-triposr-onnx)，使用 [Blender](https://www.blender.org/) 清理初模并测量横截面。发布包使用原创画稿、截面数据与项目内的拓扑和绑定代码。模型权重、Blender 与推理程序均不随游戏分发。

## 随游戏分发的外部材料

| 内容 | 来源与用途 | 许可证 |
|---|---|---|
| `public/assets/hdri/moonless_golf_1k.hdr` | Greg Zaal 的 [Moonless Golf](https://polyhaven.com/a/moonless_golf)。精细画质下用于夜间环境反射，随 2.1.0 源码提供 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `public/assets/fonts/NotoSerifSC-title-subset.woff2` | Google / Adobe 的 [Noto Serif SC](https://fonts.google.com/noto/specimen/Noto+Serif+SC)。沿用标题字子集，正文回退到系统字体 | [SIL OFL 1.1](public/licenses/NotoSerifSC-OFL.txt) |
| `public/assets/fonts/station-brush.woff2` | [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) 用于章节和地名的子集，更名 Station Brush，见[子集脚本](tools/atelier/sign-paint.py) | [SIL OFL 1.1](public/licenses/MaShanZheng-OFL.txt) |
| 人脸网格拓扑 | 由 [Google MediaPipe](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj) 的通用面部拓扑重新拟合四位原创人物，重建深度、UV、边界、头颅和眼睑权重。变更见 [sculpt-faces.py](tools/sculpt-faces.py) 与 [CastFace.ts](src/art/CastFace.ts) | [Apache 2.0](public/licenses/mediapipe.txt) |
| Three.js r163 | [框架及官方附加模块](https://github.com/mrdoob/three.js/tree/r163/examples/jsm)。通过 npm 导入 RGBELoader、BufferGeometryUtils、FullScreenQuad 和 SMAAPass | [MIT](public/licenses/three.txt) |
| SMAA 着色器和查找表 | Jorge Jimenez、Jose I. Echevarria、Belen Masia、Fernando Navarro、Diego Gutierrez 的 [SMAA](https://github.com/iryoku/smaa)，由 Three.js 的 SMAAPass 引入 | [作者许可全文](public/licenses/SMAA.txt) |
| React、React DOM、Scheduler | [React](https://github.com/facebook/react) 的界面与调度库。锁定版本随附的三份许可内容一致 | [MIT](public/licenses/React.txt) |

构建时 Vite 将 `public/licenses/` 原样复制至 `dist/licenses/`。保留这些文本。版本依赖见 `package-lock.json`。角色、骨骼、动作、建筑、道具、表面纹理、断笔纹、颜色查找表、雨与事件特效、站台矢量动画、指针表盘、程序配乐、音效与混响脉冲均在项目内生成。对照图来自本项目运行和测试场景。

## 3.2.0 寻人手记

[刘家合照](src/art/plates/liu-family.webp)由 OpenAI 内置 imagegen 生成，用于第一章过场和人物手记。[生成提示词与用途](docs/v320/README.md)。本版沿用原有对白录音，新增书信、日记和现场记录由玩家阅读。

## 2.9.0 学校值班室

- 第一章对白与档案重新编写。新版对白继续使用 Qwen3-TTS 1.7B CustomVoice 的 MLX BF16 模型本机离线合成，使用预设音色。台词取自镜头脚本，生成参数见 [配音工具](tools/render-qwen.py)。

## 2.8.0 同行者

- 四名平民的[版画肖像](src/art/plates/crew.webp)由 OpenAI 内置 imagegen 生成。行动界面使用[小尺寸图集](src/art/plates/crew-small.webp)，从同一张原画导出。车站徽记、图标、车票和界面排版由项目代码绘制。见[画面、提示词及制作记录](docs/v280/README.md)。
- 2.8.0 首次将对白和旁白换为新版合成语音。使用 [Qwen3-TTS-12Hz-1.7B-CustomVoice](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice) 的 [MLX BF16 版本](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-bf16)，两份模型卡标注 Apache-2.0。制作使用 mlx-audio、MLX、NumPy 和 lameenc，游戏只分发结果 MP3。使用预设音色，未采样真实演员。

## 2.7.0 第三十七页

- 林秋的手臂、手指、服装、药包、车厢和蒸汽由项目程序生成。图书室的[红枫插页](src/art/plates/maple.webp)由 OpenAI 内置 imagegen 生成，压缩后作为书页上的静态印刷图。[完整提示词与画面](docs/v270/README.md#红枫插页)。
- 旧版配音取自项目的[分镜台词](src/cinema/Direction.ts)。离线制作使用 [Kokoro v1.1 中文模型](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)及 [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 的 ONNX 转换版，MP3 由 lameenc 编码。只随包发布渲染好的音频。模型权重、语音库和合成工具无需随游戏安装。配音为合成样音，未经真人演播。

## 2.6.0 实时三维演出

图书室、站台、电报所和清晨的模型、印刷物、笔触与动作均由项目代码生成，未新增外部素材。旧版三张插画保留在菜单、加载和暂停等界面。见[实机画面](docs/v260/README.md)。

## 2.5.1 场景插画

主菜单的雨夜站台、过场的桌面与山谷远景使用内置 imagegen 工具生成，随项目以 WebP 分发。[制作记录与完整提示词](docs/ART_PLATES_251.md) 列出了三张插画的文件与用途。可玩区域的枫树、笔触、角色和灯光使用实时渲染。

## 2.2 的技术取舍

- [Three.js r163 的 SMAAPass](https://github.com/mrdoob/three.js/blob/r163/examples/jsm/postprocessing/SMAAPass.js) 提供边缘检测、权重和邻域混合。直接使用这个模块，保留快速转向和雨丝的瞬时边缘，省去跨帧历史缓冲。
- [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) 适用于几何和材质相同的路灯与枕木。单独编写屋面遮挡分组、材质图集和距离切换，让掀开的屋檐不牵连相邻建筑。
- [WebGLRenderer.compileAsync](https://threejs.org/docs/pages/WebGLRenderer.html) 用于预热场景和角色程序。游戏另外安排首帧之后再请求高档 HDR 环境，避免它和首屏争用编译时间。
- [Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) 和 [OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas) 都可将部分制图工作移出主线程。本项目的颜色与高度来自数值场，选择模块 Worker 直接传递数组，保留同步生成的回退路径。

## 创作参考

《奥日》和《死亡细胞》只提供冷暖空间层次、动作剪影和短促反馈的感受参考。模型、世界、角色与插图均围绕第七示范村原创。没有取用上述作品的素材、关卡或代码。

早期版本记录的参考包括 [Cinderwatch](https://github.com/kevintngo/cinderwatch) 的夜景层次、FrostPunchGames《Rainy Corner》的复古显像、[voxel-tactics](https://github.com/Dankcode/voxel-tactics) 的相机、[pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) 的多级后处理、[Three.js Journey](https://threejs-journey.com/) 的场景组织，以及 Oskar Stålberg《Townscaper》的建筑轮廓变化。项目自行实现相关渲染与场景逻辑，未随包分发这些参考项目的代码和美术。

## 夜班车 · 站钟与雨巷

本次升级使用既有 Three.js r163（MIT）的 AnimationMixer、AnimationAction 和关键帧轨道。建模、步态、粒子与路面装饰均在项目内制作。阅读了 Effekseer、Godot Voxel、Recast Navigation、ozz-animation、three.quarks、three-pathfinding 和 voxel-engine，未分发这些参考项目的源代码、运行库或资产。[阅读版本、许可证、实现取舍及实机对照](docs/art-upgrade/README.md)。

## 3.0.0　分头行动

站区室内、楼梯、衣装、发束、五官及配饰使用项目内的几何生成与骨骼系统。站台递信和书面插页使用既有场景与原创台词。口述对白沿用已有录音，书面插页不播放对白。


## 3.1.0　车站人物与夜间照明

四位平民的头部曲面、发束、眼睛、手和服装，以及「校长」的金属面罩和关节均由项目内的 Three.js 代码生成。衣摆使用多骨骼权重，图书室特写复用角色造型。建筑剖切、灯罩下的光照和雨雾散射在本项目中实现。本次未引入外部人物资产、贴图或新授权依赖。
