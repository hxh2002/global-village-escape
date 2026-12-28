# 像素夜班车引擎

这是一套面向斜俯视像素游戏的 TypeScript 引擎。对外入口为 `src/engine/index.ts`。它提供可旋转的体素投影、地图材质分区、逐像素遮挡、角色骨骼、程序音效和固定步长时钟。运行时只依赖 Canvas 2D 与可选的 Web Audio。独立示例《潮汐观测台》只导入这个入口。

## 先运行一个空白项目

在仓库根目录运行 `npm run build:engine`。直接打开 `output/engine/engine-lab.html`，拖动视角并切换海面、木栈道和石板。打开声音时留意接触声的起音和尾声。切换灯色后，灯窗、航标和海面碎光应一起改变。暂停后仍可转镜。

在原游戏仓库中，构建完成后运行 `python tools/engine-kit.py`（Python 3.9+），将源码、类型声明、预编译模块、测试、许可证及示例打入 `output/night-engine-kit.zip`。独立包解压后可直接打开示例。开发时先运行 `npm install`，再用 `npm test`、`npm run build`。

- 源码接入可复制整个 `src/engine/` 目录，使用项目已有的 TypeScript 构建器。可从 `tools/engine-lab.ts` 开始，把自己的关卡留在引擎目录以外。
- 模块接入可复制 `output/engine/index.js`、同级声明文件及声明子目录。通过 ESM 导入 `index.js`。这是供构建器或支持模块的网页使用的入口。小工具交付沿用现有 IIFE 经典脚本构建。
- 在本项目中执行 `npm run build:lighting` 后打开 `output/preview/night-light.html`，试听转运总站的六条路线与东塔夜市的两条路线。执行 `npm run build:voxels` 可检查角色动作与建筑切片。

## 模块归属

| 工作 | 引擎入口 | 游戏适配 |
| --- | --- | --- |
| 体素建模、模型缓存、骨骼、局部切片 | `src/engine/model` | `src/arcade/models` 提供姿态修正、六位角色、六台监护者、车站、道具与铁路障碍 |
| 镜头、投影、颜色、照明、遮挡 | `src/engine/render` | `src/arcade/render` 组合场景、天气、迷雾、首页和追击绘制 |
| 合成、声部、环境底声、反射、静音 | `src/engine/audio` | `src/arcade/audio` 将玩法事件映射为音色和位置 |
| 地图和射线 | `world.ts`、`spatial.ts` | `src/arcade/surface.ts` 管材质，`src/world` 管关卡几何，`src/core/VisibilityGrid.ts` 传入视线规则 |
| 模拟和帧调度 | `runtime.ts`、`random.ts` | `src/arcade/main.ts` 管前后台、页面和输入，`station.ts` 管对局，`game.ts` 管追击 |
| 平台与内容 | 留在项目侧 | `host.ts` 管存档和宿主，`interface.ts` 管菜单，`tools/*-bake.ts` 读取原始资产 |

通用代码只能引用 `src/engine` 内部文件。引擎不导入角色名、关卡配置、剧情、平台 SDK、Three.js、React 或游戏素材。地图与物件的名称由游戏声明。引擎导入时不创建画布、不注册监听、不启动音频。剧情版继续使用原渲染器，与即玩版共享空间判定。

## 第一帧

下例使用一个 640 × 400 的画布，逻辑尺寸为 320 × 200。投影、深度、灯光和表面裁切都使用同一个视角实例。

```ts
import {Stack, Projection, Stage, axesFor, project, detail} from './src/engine'

const c = document.querySelector('canvas')!.getContext('2d')!
c.canvas.width = 320 * detail
c.canvas.height = 200 * detail
c.setTransform(detail, 0, 0, detail, 0, 0)
c.imageSmoothingEnabled = false

const view = new Projection()
const stage = new Stage(view)
const box = new Stack().box(-4, 0, -4, 8, 10, 8, 0x496b89).finish()
function draw(angle: number) {
  view.orient(angle)
  const card = project(box, axesFor(view, .2))
  card.finish = 'metal'
  c.fillStyle = '#10192f'
  c.fillRect(0, 0, 320, 200)
  c.save()
  c.translate(160, 110)
  stage.begin(c, 160, 110)
  stage.put(card, ...view.point(0, 0), view.depth(0, 0))
  stage.illuminate(...view.point(0, 0, 3), view.depth(0, 0, 3), 70, 0xff9834, 'lamp')
  stage.flush(c)
  stage.drawFigures(c)
  c.restore()
}
draw(.35)
```

## 三条管线的共同约定

### 坐标与材质

1. 世界坐标用米。X 向东，Z 向南，Y 向上。角度用弧度，模拟时间用秒，浏览器帧时间戳传毫秒。地面纹理每米 16 个纹素，高度每米 12 个逻辑像素。相机偏移使用整数逻辑像素，半像素滚动放在外层画布。
2. `Projection.point` 返回投影点，`depth` 返回同一位置的深度，越大越近。`unproject` 按可见深度还原表面。屏幕纵坐标等于地面投影减抬升量，深度等于地面投影加抬升量。转镜时移动方向、声像和笔触一起使用当前投影。
3. `SurfaceMap.paint` 按从底到顶的顺序覆盖矩形。相交区域后画者优先。`at` 负责点查询，`regions` 给出按材质拆开的互不重叠矩形。材质值可为 `null`，表示禁止承接此类效果。地图重建后重新取得矩形列表。
4. 车站保留两套查询。`materialAt` 描述脚下实际材料，`exposedAt` 排除顶棚、障碍、室内与非平面楼梯。脚步声、植被、地面反射、雨滴、落脚和树影共用这两套判定。切掉屋顶的显示点不会改变天气和声音的遮挡。
5. 整片特效进入 `save → view.plane → clipReceiver → 绘制 → restore`。半径传入能包住全部笔触的米数，包括移动幅度。未通过裁切也要恢复画布。车站的河面在场景体素合成前按岸沿裁切。对高度为 `Y` 的点，保留其世界坐标 `X、Z`，将高度改为 `2 * waterLevel - Y` 后重新投影。镜像体素覆盖的区间为 `[-y-1, -y]`。在水下单独比较深度，最后叠加局部水纹。

### 关卡布局与通行检查

- 两种渲染器通过 `src/world/MapData.ts` 取得建筑、道路、车厢、闸口与围栏。交互点是门内的开关，`gateFrame` 确定门柱所在的边界，`GATE_HALF` 同时约束两侧围栏的端点。`NORTH_FENCE` 确定北侧通行边界，铁路与地图底图可延伸至边界外。
- `src/world/Ground.ts` 在布置装饰前排除建筑、道路、门廊、轨道、室内、台阶、出生点和交互位置。树、石子和灌木依次避让。放置和回收石子都用 `openGrass` 检查实际草地。
- 修改布局后先运行 `npm run bake:mini`，再运行 `npm run test:mini`。`tools/layout-test.ts` 检查障碍与道路是否重叠、烘焙模型是否覆盖碰撞中心、围栏端点是否接到门柱、物体是否留出间距。最后沿每条寻路折线调用角色碰撞函数，覆盖拐角和狭窄通道。

### 地图二与建筑组

- `src/world/Districts.ts` 定义阵营出生点、交互点、出口和附加障碍。场景实例用 `GameLogic.inDistrict` 同步执行模拟、引导、声音与绘制。底层 `withinLayout` 按障碍数组缓存行走与视线网格，用 `finally` 恢复上一层场景。不要跨异步回调持有临时布局。
- `src/arcade/models/market.ts` 按柱网跨度生成带瓦垄、翼角、斗拱、格扇和灯笼的楼阁。建筑基座沿碰撞边界，屋檐向外伸出。灯串的发光点取自悬索模型。首页与对局共享东塔模型，首页视角由 `render/marketSkyline.ts` 投影。
- `src/arcade/render/market.ts` 为楼层和收窄的檐口分段计算遮挡，同一栋建筑共用网点淡出。夜市保持原有地下室和双向楼梯通行。按场景缓存地表、受光区域及灯罩下的照明贴图。新增摆摊点时，先检查 `tools/layout-test.ts` 的道路、物件、通行断言，再看 `night-light.html#market` 的实景。

### 平面反射

- 用 `project(stack, {...axesFor(view, pitch, yaw), mirrorY: true}, true)` 投影模型局部底面，再把原点置于镜像高度。横版场景可用 `objectAxes`。原模型只需调用一次 `finish()`，六面邻接信息随外壳保留。投影复用原来的颜色和纹理，反射与正向投影各自缓存图片。
- 水上物体可给 `Stage.put` 最后一个参数传入 `surfaceDepth(u, v)`。输入是扣除相机平移后的像素中心，返回该点最近的地面、墙面或水面深度。此裁剪只作用于当前物体。车站用 `render/water.ts` 的 `bankDepth` 处理船体与岸沿。
- 渲染体素时用 `Picture.faces` 的 32 识别自发光像素。它与建模时邻接掩码中表示下方有体素的 32 属于不同数据。水面先遮挡，再让仍然可见的发光面产生碎光。只对波形做插值，取材质色时保持离散像素。
- 角色用同一动作、朝向和脚部原点，在相反的俯仰角下投影。降采样的奇偶位置也要固定在脚部原点。横版场景分远景、轨道、人物和站台侧壁依次绘制，屏幕震动只作用于最终合成。详见 `src/arcade/render/viaduct.ts` 和 `tools/engine-check.py`。

### 环境动效

- 项目层在 `src/arcade/render/climate.ts` 定义共用的风、夜间色板和雨丝画法。输入是场景时间（秒）。树冠摆幅、雨丝倾斜取瞬时风力 `breeze(t)`，云层和水波位移取它的积分 `drift(t)`。同一时刻重复绘制不推进动画，镜头位移另算。
- 横版的 `NightSky` 缓存天空、月面、云块和远山，按远云、月亮、近云的顺序合成。站台雨丝在人物之前画，水面雨圈在反射完成后画。俯视场景的雨滴绑定地图落点，方向由当前镜头投影，水纹沿地面绘制。落点和云形只在生成时取随机数。
- 车站水面保持接触位置稳定。其余区域按波峰阈值在每条轴上最多偏移一个场景像素。先确定遮挡，再按可见物体调整波峰亮度，避免墙后的物体改变水面。

### 建模

- `Stack.put/box/ball` 使用局部体素坐标，`finish()` 去除内部单元并生成邻接掩码。盒体用最小角与尺寸，球体用中心与半径。关节局部的 `Joint.box` 使用中心与完整尺寸。入库后把几何视作只读，换外形走新的 variant。
- `ModelLibrary` 只缓存有限的种类与变体。相机角度、播放时间和连续旋转留给投影层。体素色为 `0xRRGGBB`，自发光使用 `glow | color`。深度图的像素和轮廓色使用 `tint(r,g,b)` 打包，不能直接写入普通 RGB 数。
- 动作先在关节空间求值，再用 `samplePose` 生成外壳，最后由 `projectPose` 产生带深度的角色图。不同骨架使用独立的缓存命名空间。`asHead()` 绑定头部和附件的共同采样原点。头部每像素四次覆盖采样并选一种实色。默认按最低支撑点接地。角色使用脚部目标时，向 `samplePose` 传入固定的支撑高度 0，让世界坐标中的鞋底决定接地。跳跃高度由表现层另外叠加。
- 脚步在 `core/Gait.ts` 计算。模拟层传入碰撞处理前的起点和处理后的终点。每次换脚只生成一个新落点，步幅变化留到下一次落脚。渲染层通过 `render/footing.ts` 分别把两只脚变换到正视与倒影骨架空间。膝盖和鞋底各自使用关节，鞋底的朝向在支撑期间固定。动作、音效和落地反馈都读取同一个落点，绘制次数不会增加步数。
- `samplePose` 可选每轴 1 或 2 次采样，外壳缓存按密度分开。快局人物本体和近景使用双倍采样，小尺寸倒影使用单倍外壳和独立的反向投影。阴影复用当前轮廓缓冲区。
- 新增车站道具先在 `models/fixtures.ts` 声明名称、体素间距、表面响应与可选发光挂点，再实现几何。用 `mount` 把灯口从格数转换为米。更改骨架或原版建筑后执行 `npm run bake:mini`，检查 `models/rigs.json` 和 `models/atlas.json`。生成文件不作为手工编辑入口。

### 程序树木

`growTree(recipe, seed)` 返回一棵完整的三维体素树。每层依次指定分枝高度、展开距离、叶团半径、叶团竖向半径和枝数，长度单位均为体素。按高度从低到高排列，收顶层可以把展开距离设为零。树皮按背光、受光和纹理排列，树冠用五档离散色。用 `droop` 设定垂枝长度，或用 `whorls` 收紧轮生枝的高度差。

```ts
import {growTree, seedAt, type TreeRecipe} from './src/engine'

const bank: TreeRecipe = {
  trunk: 3, droop: 11,
  bark: [0x362943, 0x87564b, 0x472944],
  leaves: [0x113545, 0x17605e, 0x328878, 0x5eada0, 0xa7d6a6],
  tiers: [[16, 6, 4, 3, 8], [20, 4, 5, 3, 5], [23, 0, 4, 3, 1]],
}
const willow = growTree(bank, seedAt(-9.4, 28.96, 71309))
```

- 用种植位置和地图盐值生成种子，坐标量化到厘米。移动树木时如需保持原样，保存出生种子。种子控制树干倾角、分枝方位、树冠局部宽窄、高光和枝条长度。镜头与时间不参与几何采样。
- 原项目在 `src/arcade/models/trees.ts` 配置五种树，`render/grove.ts` 负责种植和显示。远林使用简化的云杉。缓存最多 160 棵，每棵只保存当前角度的投影。风作用在投影的上部，根部固定。按真实树冠的顶面投射斑驳树影，裁切到露天地面。当前景枝叶遮挡角色时，用网点显示整株并保留人物轮廓。
- 修改配方后运行 `npm run build:lighting`，打开 `output/preview/tree-preview.html`。先对比同一行的树冠轮廓，再转一圈回到起点，最后换一批种子看差异。测试会检查全图种子、几何重复以及树高和宽度范围。

### 岸边模型与材质

- `src/arcade/models/shore.ts` 用 `siteVariant(x,z,kind)` 为灌木、芦苇、小船和木栈桥生成固定种子。灌木在三种色系中调整枝团与开花位置。小船使用泊位种子，改变船体截面、船舱、桅杆、旗帜和货物，同时固定两处灯座。移动和转镜只更新投影，水面使用同一份几何。
- `src/world/Ground.ts` 定义轨道与工坊区域。布点和投掷结束时都通过 `openGrass` 检查可达性和草地边界。新增地表时同步维护排除范围，运行 `npm run test:mini` 与渲染器的露天地表逐点核对。

### 渲染

- 每帧依次处理地面与水岸、承接面特效、建筑和道具、光照与光柱、迷雾、角色深度合成、提示。向 `Stage` 提交光源和角色后执行一次 `flush`，取得场景深度给迷雾，最后调用 `drawFigures`。地下室通过 `ground` 写入真实地表深度。
- `project` 接受所需裁切区，输出会带防止边缘漏像素的余量。按相机、对象朝向、缩放和姿态缓存投影。重用模型不代表跨角度复用图片。贴图采用最近邻采样，亮度取离散档位，不做全屏渐变。
- `Picture.finish` 可选 `matte`、`metal`、`timber`、`foliage`。金属强调迎光面的窄高光，木材压暗镜面反射，叶片保留柔和的漫反射。发光像素不再叠加普通照明。光源颜色用 RGB。
- `illuminate` 支持天空、局部和向下的灯光。灯光可传入世界空间受光判定 `(x,z,height) => boolean`。先筛朝向、距离和灯罩，再对通过的像素查遮挡。`shaft` 和 `glint` 在几何提交完毕后检查完整前景深度。
- 每座建筑有一个遮挡组。网点深度决定人物真实可见像素，完整深度只提亮被挡住的轮廓段。标高门限为两倍投影升高量。整张顶棚传 `-Infinity`，普通道具默认 `Infinity`。局部切面和迷雾均不能改变 AI 的目标可见性。

- 湿路反光先按投影可及的区域筛选，随后在接收面裁切。物件底座可以位于路边草坪。分别检查灯光与反射路径上的遮挡，不能把屋顶切面当成湿地。河道的深度、灯影和波纹各自计算，空水域保留干净的底色。

### 交互与感知

- `src/core/Stones.ts` 的 `Stones` 管理地面、手中和空中的石子。投掷前用世界坐标计算接触点并缓存，预览、飞行和撞击事件使用同一条轨迹。按 1/96 秒采样，累计水平路程上限 9 米，最多两次墙面反弹、一次地面弹跳。受阻且无法投掷时保留手中的石子。长帧逐一派发跨过的接触事件，重新绘制不会再次发声。
- `src/core/Awareness.ts` 为每个 AI 分配独立随机序列。视野按距离、朝向、楼层和遮挡判定，目击记录保存当时的位置和时间。听觉按距离和遮挡衰减，定位误差随距离增大。调查、巡逻和逃生决策使用这些记录与公共目标。改行为后同时检查固定种子可复现、隔墙失去跟踪、声音过期、多人救援和出口选择。
- `src/arcade/actions.ts` 从同一帧快照计算按钮的图标、可见性和冷却。`interface.ts` 保留按钮节点，`entry/game.css` 按功能给每个键固定位置。新增技能时同步检查 `quickTalent`、图标和触发条件，隐藏的键须禁用。键盘和触屏走同一套模拟输入。

### 音效

- 在用户手势内调用 `AudioDevice.unlock()`，从 `output` 获取可用的 `Mixer`。没有音频能力时照常推进模拟。每个宿主复用一个设备。暂停或切后台调用 `stop()`，销毁宿主调用 `dispose()`。
- `tone` 和 `noise` 返回单层配方，参数使用 Hz、秒和线性幅值。多个层组成一个 `Patch`，一次 `play` 共享声像、增益、速率、低通和优先级。默认最多 32 个瞬态声源，按整组让位给高优先级提示。固定环境底声由 `bed` 单独管理，每个键对应一条循环。背景音键不能使用时间或无限增长的实例 ID。
- 车站从 `audio/space.ts` 读取对局事件。看不到的对手不产生可定位的脚步，危险提示用居中的心跳。墙后声源降低音量和高频，室内与泵房加强短反射，重击压低底声。新增配方写入 `audio/patches.ts`，再把事件接到 `stationEvent` 或 `runEvent`。音效不能反向驱动命中和冷却。
- 游戏事件只在模拟步消费一次。重复绘制、窗口缩放或截图不会重放声音。`FrameLoop` 每个实例最多排队一个回调。`FixedStep` 默认每秒 60 步，每帧最多接收 90 毫秒。时间戳舍入产生的不足 0.25 毫秒的差值由下一帧抵消，恢复前重置时钟。暂停、切场景和音频停止各有明确的宿主调用点。

## 验证与适用范围

| 命令 | 检查内容 |
| --- | --- |
| `npm run test:engine` | 独立依赖、坐标往返、材质分区、体素、程序树种子、头部、32 个角度裁切、视线与时钟 |
| `python tools/engine-check.py` | Chromium 像素读回、光罩遮挡、网点、地表边界、离线音效峰值、混音优先级和静音。需要 Python Playwright 和 Chromium，可通过 CHROME 指定浏览器 |
| `npm run test:mini` | 游戏材质、模型注册、脚步与视线、角色姿势、两周目和 4v1 对局 |
| `npm test`、`npm run build`、`npm run build:mini` | 剧情版、网页双入口和小工具构建 |

目前适合固定倾角、可旋转的俯视场景和横版像素画。地表分区基于轴对齐矩形，阶梯与地下层需要专门的深度图。遮挡使用几何、射线和深度测试，音频使用短反射近似空间。没有通用三维物理、透视自由镜头或可视化关卡编辑器。三维原作的资源烘焙工具、关卡和小工具 SDK 仍属于项目侧。
