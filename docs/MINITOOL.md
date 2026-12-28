# 像素夜班车 · 小红书即玩版

## 本地试玩

装好项目依赖后，用 `npm run build:mini` 生成 `output/minitool/`。直接打开其中的 `index.html` 即可断网试玩，也可以运行 `npm run preview:mini` 以 HTTP 方式预览。整个目录需放在一起。

`npm run dev` 和 `npm run build` 同时提供[剧情版](https://hxh2002.github.io/global-village-escape/)和[网页即玩版](https://hxh2002.github.io/global-village-escape/arcade/)。在主菜单选择「像素夜班车」即可进入，点击右上角「剧情版」返回。推送到 `main` 时，GitHub Pages 工作流发布整个 `dist/`，两个入口分别位于 `index.html` 和 `arcade/index.html`。直接打开即玩版只需要 Canvas 2D。

原版从「开始故事」进入分工，保留第一章、证据册、队友、过场、六种结局和原有存档。两个版本共享站区碰撞、视线、寻路、角色状态、AI、维修协作、校验、拘束与逃生胜负判定。快局传入独立的 `Quick` 参数，无需完成剧情，原版未传入时仍采用原时长和规则。

## 玩法

首页点「作为逃生者」直接开局，其他四个角色由本机 AI 操控。新存档可操控林秋。点另一个阵营切换前景机位，再点已选阵营开始。监护者可以预览，须打完二周目才可操作。点背景中的角色或角色名打开图鉴，横滑背景或按左右方向键换人。角色图鉴也可以指定对手。只有「追击模式」一个闯关入口，按钮标明下一份奖励。

点地图名打开两张地图的俯视图，点两侧箭头或按 Shift 加左右方向键切换。默认地图一是转运总站。地图二「东塔夜市」从东塔脚下出发，沿灯市主街绕行茶楼、戏楼、藏书楼与河埠，在北街坊门和东市坊门中选择出口。两张地图共用道路骨架和楼层通路，夜市另有 11 处摊铺、独立的任务分布和出生点。单人基础维修时间为 21 秒，开闸为 9 秒。协作、校验和天赋会影响实际耗时。

| 模式 | 玩法 | 触屏与键盘 |
| --- | --- | --- |
| 4V1 逃生者 | 100 秒内修好六处电箱中的四处，打开任意一道闸。三人或四人逃出获胜，两人平局。 | 拖动摇杆或 WASD 移动，按住疾跑键或 Shift 加速，松开恢复步行。点带路或按 C 自动寻路，点情境键或按 E 维修、校验、拉闸、救援、进出柜子。X 天赋，Q 捡石或投石，R 求援，V 翻墙。 |
| 1V4 监护者 | 命中两次击倒平民，带到拘束桩。最多一人撤离获胜。 | C 巡逻或追击，E 攻击、带走、拘束或搜柜。Q 点名，R 封锁。 |
| 追击模式 | 自动射击，连续击退两位首领过关。车票可加快绝技冷却。 | 点屏幕或空格起跳，空中再点连跳。贴地避开高空攻击。X 放绝技，G 用道具。 |
| 无尽模式 | 两周目通关后，在追击模式内进入。带入累计能力，随机排列六位首领，轮换出场，直至生命耗尽。 | 同追击模式。每击退一位首领可选一次补给。 |

### 追击进度

在追击模式内点「换角色」选择出战者，独立于首页的对抗阵容。可携带闪光弹、绷带或怀表。每场首领战开始时道具充满，使用后收集 12 张车票可再次使用，备用电池将充能需求降至 6 张。下落时踩中小怪会弹起，得到 150 分并对首领造成 8 点伤害。用清场能力击退小怪可得 100 分。能力池共 13 项，包含返程票、过载线圈、夜行披风和备用电池。

| 关卡 | 依次出场 | 一周目首通 | 二周目首通 |
| --- | --- | --- | --- |
| 01 | 校长、巡夜人 | 玛拉 | 小满 |
| 02 | 测量员、播音员 | 陈守时 | 阿炭 |
| 03 | 园丁、转运员 | 伊莱亚斯 | 1V4 监护者，并开放无尽模式 |

每关击退第一位首领后选一项能力，进入第二战时回复一颗心。首次击退第二位首领后，能力随通关进度保存，后续关卡、更换逃生者和二周目均可继承。失败不扣除已获得的能力，重玩已通关关卡不会重复领取。二周目首领生命约为一周目的 1.65 倍，提前出招，使用新的混合招式和更短的攻击间隔。

右上角或 Esc 可暂停查看操作和已累计的能力，切后台会暂停。最佳分数保留在 `night.express.best.v1`，用 `night.express.chase.v1` 保存按首次通关顺序获得的能力编号，由长度派生解锁数。网页使用当前站点的浏览器本地存储。小红书包只使用容器存储，在普通浏览器直接打开该包时进度仅本次有效。两个环境与剧情版的存档相互独立。读取失败不会覆盖旧存档。

## 角色与三维场景

在角色图鉴中左右拖动模型。进入 4V1 后点击右上角左右箭头或按 `[`、`]`，每次绕场景转 45 度。移动和雷达跟随屏幕方向。切换视角不改变寻路、墙体、机关或攻击范围。点名先预警 1.25 秒，可停步、藏入柜中或离开提示范围。

### 第七示范村的监护者

依据[世界观设定集](逃离地球村_游戏世界观与叙事设定集_V1.0.md)第 3.3、4.2、4.3 节。校长、巡夜人、测量员、播音员、园丁采用原文的工作职责。转运员为即玩版从转运职能延伸出的机型。新增外观、地点组合和下表数值均为即玩版的设计。剧情版仍由校长负责巡查。

| 监护者 | 设备与部署 | 4V1 特性 |
| --- | --- | --- |
| 校长 | 学校礼堂 · 制服帽、面罩、点名册和活动护盖 | 点名范围 17 米 |
| 巡夜人 | 换班街口 · 拾音器、额灯和手提探照灯 | 追踪 16 米内的跑步声，灯光在墙前停止 |
| 测量员 | 维修车间 · 经纬仪、卷尺与标杆 | 封锁 20 秒，电箱周围 6 米内禁止翻墙 |
| 播音员 | 广播塔 · 双喇叭、线圈和手持话筒 | 点名冷却 12 秒，命中后标记 8 秒 |
| 园丁 | 东区粮仓 · 遮阳帽、储水罐与护栏桩 | 封锁电箱 3.2 米内设置可见护栏，平民减速 35% |
| 转运员 | 转运站入口 · 封签箱、尾灯和机械夹 | 搬运时移速加成 25%，可封锁 30 米内的设施 |

### 切片生成与显示

公共接口、目录边界、坐标及验收规则见[引擎手册](ENGINE.md)。游戏的建模、渲染和声音分别从 `src/arcade/models`、`src/arcade/render` 和 `src/arcade/audio` 接入。

1. `tools/rig-bake.ts` 读取 `CharacterRig` 的蒙皮网格，按绑定骨骼将表面变换回局部空间，经三角形与体素盒相交测试，生成 `src/arcade/models/rigs.json`。五套基础模型合计采样 128,604 个身体和装备三角形。重新缩放四肢与衣物，保留原版关节转轴，采样迈步、奔跑、维修、翻墙、救援、拘束、受伤、爬行、搬运、点名和封锁等动作。衣摆用主骨骼近似多骨骼权重。
2. `src/engine/model/joint.ts` 在三维空间逐级组合骨骼姿势，按逆变换从各部件读取体素。`actors.ts` 与 `guardians.ts` 用独立的三维曲面、盒体和连杆塑造头部、配饰与设备。小满和阿炭分别沿用电报员和修表匠的基础骨架，六台监护者共用校长的关节和制服基体。每帧按最低支撑点接地，跳跃和被扛状态再叠加高度。
3. `tools/voxel-bake.ts` 采样原版车站 75 个构件的 38,112 个三角形。得到 66,554 个表面体素，按高度和深度排成 26,557 段同色横条，连同 59 个窗光锚点和 16 盏路灯写入 `src/arcade/models/atlas.json`。`npm run build:mini` 会刷新角色和车站数据。
4. `src/engine/model/slices.ts` 在关节局部坐标内按每轴两倍采样密度生成部件外壳，按材质和法线分组。人物输出使用双倍画布分辨率，按实际朝向连续投影。头部中心、五官、头发和头戴设备共用投影偏移，每像素取四个深度样本，按覆盖数量选一种材质。票数相同按固定采样顺序取色，保留四档明暗与冷色轮廓光。人物缩放采用最近邻采样。身体保持原来的接地基准。步行和奔跑用三次插值把每周期 8 个关键姿势扩展成 24 个相位，待机每周期 32 个相位。翻越、拦截和呼吸使用附加骨骼动作，围巾和头发独立摆动。
5. `cutaway.ts` 将同一座建筑的顶棚、墙面和附属结构编为一组。触发遮挡后，整组共用 4 × 4 网点，稳定时保留四分之一的像素。离开后保持 0.18 秒再恢复。`src/engine/render/stage.ts` 用保留点的深度裁掉被挡住的人物像素，用完整建筑深度判断需要提亮的轮廓段。遮挡采样点达到 8 个时启用描边，降到 1 个及以下时关闭。角色间仍按双倍分辨率比较深度。
6. 参考 [ply2d](https://github.com/danielwh2/ply2d) 的水平切片与 [Susuki](https://github.com/Baylel-Games/susuki) 的像素场景光照。小工具使用本地 JavaScript 和 Canvas 2D，直接从项目网格和参数化模型获取三维结构。游戏固定俯角，独立预览支持自由轨道相机。

### 视野、地井与场景反馈

- 车站对抗与剧情版共用 `core/VisibilityGrid.ts` 的 720 条射线和 `MapData` 的遮挡网格。平民视距 24，监护者视距 20。射线照亮第一道障碍，在背面停止。迷雾以当前观察者为中心，每秒最多更新 30 次，使用当前可见、曾探索和未知三档明暗。`fog.ts` 按表面深度还原墙体和屋顶在地图上的位置，另为楼层和台阶修正高度。每局清空探索记忆，转镜保留记忆。敌人可见性仍由对局逻辑判断。
- 西泵房南、北井口各有两道 0.5 米厚的挡墙，与现有碰撞带对齐。`stairwell.ts` 将地下 3 米的地板和两段楼梯投影到同一张深度图。街面遮住井口外的埋地部分，只有观察者下楼后才用网点显示近侧剖面。窗光借用剧情版 `world/WindowLight.ts` 的投影长度判断，在楼梯和不同标高的房间前收住。
- `surface.ts` 定义七类地表的笔触、反光和脚步。整块雨水与倒影按露天材质边界裁切。河面使用稀疏的细波，石路使用碎反光，碎石巷和草地分别使用砂砾与短叶，泵房使用格栅和金属接缝。角色倒影保持竖直，打断倒影的波纹随地面转动。
- 路灯从玻璃下缘朝下照射。`src/engine/render/stage.ts` 从投影坐标与深度还原灯到受光面的高度差，剔除锥外和灯罩上方的受光点。建筑顶面与雨棚屏蔽近处灯光。移除了悬空的蓝色月光带，夜间冷光由体素棱边和河面碎光表现。路灯光柱对整块遮挡物逐像素检查深度。路灯照明检查墙体、顶棚和标高，地面缓存暖色与通电后的青色两组光斑。
- `models/trees.ts` 定义香樟、红枫、白桦、垂柳、云杉的形态与色板，`render/grove.ts` 用坐标固定每棵树的种子。街区和堤岸有 71 棵近景树，外围有 458 棵简化云杉。树影依据真实体素投到露天地面。用头、躯干和脚附近的投影与枝叶深度比较，只有遮挡时才将近树网点化。
- 雨点以地图落点为锚，雨棚下停用脚步水花和地面倒影。维修、命中和开闸用局部火星、照明或电弧反馈。追击和无尽模式加入车厢蒸汽、落地反馈和命中火星。光效均使用像素色块。
- 声音由 `src/arcade/audio` 中的 32 种配方组成。车站的雨、河岸、轨道与泵房使用独立底声，危险值驱动心跳，冲击事件短暂压低环境声。脚步随可见性、材质和相机方向改变，墙后声音降低增益并削弱高频。仓库和泵房有不同强度的早期反射。追击模式按障碍种类播放预警。静音、暂停和切到后台会停止播放。无音频能力时可静音游玩。

### 南岸和站台的水面

在《王国：两位君主》实机中，近岸树冠和人物的轮廓很稳定，局部波纹和亮点才随时间变化。早期《王国》的[公开水面实现](https://github.com/noio/kingdom/blob/master/Water.as)也把反射、波动和灯光分开处理。夜班车保留自己的体素、角色、色板和相机，按两种视角分别绘制。

- 车站对抗使用 `render/water.ts` 的 `Canal`。水面低于路面 1.4 米。船、浮标、木栈桥、芦苇、近岸树和护栏等在水面下投影镜像体素，按独立深度图决定前后。人物沿用当前动作和朝向，以相反的俯仰角从下方重新绘制。堤岸沿用原来的砖缝和排水口，按水面反射光线与墙体的交点遮挡人物和树木。操作提示、任务图标和不可见的敌人不会被提交给水面。转镜时按两道岸沿裁剪，陆地上的视野记忆和对局判定保持原样。
- 河面使用单一深蓝底色和少量沿地图运动的短波，近岸、船身接触处的水线保持稳定。通过深度测试的灯光才会产生局部碎光。内陆画面跳过河面绘制，等尺寸画面复用缓冲区。
- 湿路由 `render/reflections.ts` 管理。路灯、物件和人物各自提交倒影，路上无人也能看到灯影。反光以落到的地表为准，允许物件或人物位于路边草坪。石板、金属和混凝土各自决定强度，遮挡和有顶区域截断反光。
- 追击使用 `render/viaduct.ts` 的 `ViaductWater`。远景使用独立画布，列车、车票和障碍物使用体素底面。站台前壁最后覆盖脚下，震屏不会把游戏画面或边缘残帧带入倒影。人物从下方投影，按站位到边缘的距离修正反射位置，跳起时倒影随之下移。前沿挡住脚部，地砖顶面和脚下的阴影不进入反射。水面保留画布原分辨率。标题、选择箭头和跳跃提示在反射完成后绘制。首页由 `render/chaseShot.ts` 完成双机位追逐，天空和夜市场景先在独立画布上合成，再用于透视砖路与两侧的积水。小工具包继续使用离线 Canvas 2D，没有增加外部素材或运行时依赖。
- 对抗场景的 `render/skyMirror.ts` 用同一帧天空绘制河面和湿砖，砖缝按铺装坐标留空，河面已有的前景倒影优先。
- 首页和追击共用 `render/sky.ts` 的四层移动云、月面和星光。两种视角的雨丝、落水环和树冠用同一套阵风节奏和夜景色板，受光的雨丝按灯色提亮。车站的水波沿地图移动，沿用追击模式清晰的倒影和大块留白。缩减动态效果时停用雨丝和水花。

### 查看与调整

运行 `npm run build:lighting`，打开 `output/preview/night-light.html`。默认沿「临水」路线贴近栏杆行走。切到「南岸」可观察人物离岸后，岸墙如何逐渐挡住倒影。也可切换十字街、库房、西泵房、货场、东塔夜市和夜市河埠。在预览地址后加 `#market` 可直接打开东塔夜市，暂停、拖动位置或旋转镜头。预览调用游戏渲染器，角色按固定路线行走。点击「开启声音」试听同一条路线上的脚步与环境变化。这里不运行对局 AI 或写入存档。同一次构建生成 `output/preview/tree-preview.html`，可旋转对比树种、替换整批种子。预览文件不进入小工具 ZIP。

运行 `npm run build:voxels`，使用支持 WebGL 2 的浏览器打开下列独立工具。两者均在 ZIP 外。

- `output/inspect/character-preview.html` 可查看 12 位角色，切换动作、暂停逐帧、显示骨骼与水平剖面。工坊读取游戏的关节切片，方块中心和朝向跟随关节。右下角显示同一姿势在固定俯角下的游戏投影。
- `output/inspect/voxel-preview.html` 可在九种场景模型的网格与表面体素间切换，调节边长和保留高度。修改游戏分辨率时调整 `tools/voxel-surface.ts` 中的 `pitchFor` 后重新构建。

## 打包与验收

沿用 Vite 的 `minitool` 模式，入口和静态资源位于 `src/arcade/entry/`，逻辑入口为 `src/arcade/main.ts`。小工具只加载一个经典脚本，Canvas 2D 绘制，Web Audio 在用户手势后播放短音效。没有外链、下载、在线请求或 WebGL 依赖。字体子集来源见 [授权说明](../CREDITS.md)。

本次使用 Node 24.22.3。在 Windows PowerShell 中可以用以下命令生成新包。验收脚本使用 Python Playwright 与 Chromium，本机已有 Chrome 时可把 `CHROME` 环境变量指向该程序。

```powershell
npm.cmd run build:mini
npm.cmd run test:mini
$package = "output/night-express-$(Get-Date -Format yyyyMMdd-HHmmss).zip"
Compress-Archive -Path output/minitool/* -DestinationPath $package
python tools/arcade-check.py $package output/preview
```

- 自动化覆盖六组角色和首领、两周目十二战、累计能力、重复通关、无尽模式、失败及两张地图各 120 局 AI 对抗，随机数种子固定。AI 测试用每秒 30 步，前台游戏每秒 60 步，不能把模拟胜率当作玩家胜率。
- 浏览器验收直接解压同一个 ZIP，核查入口、引用、文件类型、体积和解压完整性。在断网 Chromium 中测试静态首屏、两种阵营、虚拟触控、横竖屏、角色切换、自动带路、维修、天赋、暂停、结算、重开。窗口和存储接口用模拟返回值验证，覆盖版本未知、读取失败、损坏的进度、首关奖励写入、恢复五项能力并通关、无尽模式解锁。
- 发布前仍需用该 ZIP 在创服模拟器、Android 和 iOS 真机验证。记录小红书版本、机型、首次加载、胶囊遮挡、双指并发、切后台 10 秒恢复、重复进退、音效和最佳分数重启留存。当前 CLI 没有上传预检子命令，本地预检不代表平台审核通过。

### 东塔夜市与双机位首页 · 2026-12-29

- 地图一和地图二各检查 5 个出生点到 36 个目标，合计 360 条路线。每段折线按最多 4 厘米的间隔检查碰撞。另检查市集摊铺与道路、存量建筑、装饰物和交互点的间距。
- 固定种子模拟中，转运总站的逃生者胜、平局、监护者胜分别为 47、35、38 局，平均 96.06 秒。东塔夜市分别为 43、25、52 局，平均 95.35 秒。
- 测试包为 `output/night-express-market-20261229.zip`，共 5 个文件，压缩后 282,369 字节，解压后 699,695 字节。打开 `output/preview/east-tower.html` 可离线漫游主街与河埠，`output/preview/night-market.html` 提供手机截图。两个预览文件独立于游戏包。
- 从最终 ZIP 断网启动，验证切图、锁定阵营预览、八向转镜、独立追击阵容、存档异常与结算。东塔夜市固定种子 1 的按钮路线完成维修、校订、校验、拉闸和离场，四人全部逃出。测试环境为 Windows 上的 Chromium。小红书胶囊与存储均使用模拟接口，尚未在实际客户端中测试。

### 站区、操作和夜景回归 · 2026-12-29

- 东西主街贯通，货运巷绕开西侧民居。货运便门和东镇闸口分别与北、东围栏对齐。拉闸装置在门内，货车、塔基和箱堆的模型覆盖对应碰撞区。5 个出生点到 36 处目标共 180 条路线均按最长 4 厘米一步检查，沿途无碰撞修正。
- 首页与追击共用宽 174 至 279 个逻辑像素的云块。减少细长碎片，近云经过月面时以 18% 不透明度合成。剧情版云影采用约 30 米的主噪声尺度，月光最多减弱 4.5%，间接光最多减弱 0.9%。
- 逃生者的疾跑键在右下角，按住移动时加速，松开恢复步行。摇杆推满不会自动疾跑。带路键在竖屏时位于雷达下方，矮屏时移到摇杆附近。分别测试键盘、双指触控和 TouchEvent 回退，并检查 10 种屏幕尺寸的按键间距。
- 操作区按位置固定，隐藏不可用操作。青色路标负责带路或巡逻，金色大键按情境变成维修、校验、翻墙等动作。石子键只在可捡或持有且能操作时出现。出现倒地或拘束才显示救援。林秋维修时可以校订，伊莱亚斯受伤或倒地时可以急救。监护者用红色剑形图标攻击，封锁键根据距离和通电状态显示。
- 靠近草地上的石子到 2 米内可捡起，沿面朝方向扔出，最远 9 米。撞墙和触地会反弹并发出声响，最终停在草地时可再捡。测试覆盖 63 处初始落点、每处周边 49 个材质采样、四个出生点和全图四分之一米间隔的有效草地。每类灌木、芦苇、栈桥和船均测试 16 个不同位置的变体。
- 监护者优先追查最近看到的危险目标，失去视野后调查声音或巡查设施。队友根据看到和听到的危险选择掩体、救人或撤离。追击首领在教学关后会结合上一轮的跳跃次数调整下一次攻击，已预警的招式保持不变。
- 固定种子 1 至 120 的百秒对抗结果为逃生方胜 61 局、平局 42 局、监护者胜 17 局，平均 90.4 秒。对照页 `output/preview/shore-review.html` 可拖动比较 `729fd80` 与新版的夜空、临水、栈桥和湿路场景。
- 本地离线包 `output/night-express-station-20261229.zip` 共 270,104 字节。路线和操作预览位于 `output/preview/station-layout.html`、`output/preview/controls.html`。预览文件独立于游戏包，离线检查使用 Chromium 和模拟宿主。
- 本次复查 `minitool-cli` 和 `minitool-h5-builder` 0.0.2 与下方 prod 专题目录。按[兼容规范](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-compatibility)（`static-df3b52d4`）保留触摸回退，按[资源规范](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading)（`static-60fc4f22`）将按钮图形随包提供，按[游戏性能规范](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-games)（`static-72448463`）复用按钮和画布，位置变化时才重算抛物线。

### 水面与天气回归 · 2026-12-28

- `npm run test:engine` 在 32 个方向验证双色模型的上表面与底面。`npm run test:mini` 增加 3 个接近平行岸线的角度，在 35 个方向逐像素检查上下岸沿、水下剔除和镜像投影。标记体素中心的横、纵最大偏差为 0.80 和 0.85 个场景像素。还有遮灯前后提交顺序、整体平移、人物边框变化、暂停与清除残影测试。
- `python tools/engine-check.py` 检查横版跳跃、震屏、站台侧壁、残帧、云雨动画和同一时刻的逐像素一致性。运行渲染检查需要 Playwright 和 Chromium。
- 本轮使用 `minitool-cli` 与 `minitool-h5-builder` 0.0.2，沿用离线 Canvas 2D。对照[图形计算边界](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries)（修订 `static-253fbf07`）复用画布，对照[游戏与 WebGL](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-games)（修订 `static-72448463`）避免帧循环读回像素。波场、灯光和反射只使用包内数据。
- 本机验收的 `output/night-express-water-weather.zip` 共 5 个根目录文件，压缩后 258,496 字节，解压后 642,142 字节。与 `output/minitool` 逐个比对一致，断网 Chromium 解压验收通过。未在小红书真机容器中测试。
- 在本机无头 Chrome 上用 390 × 844 视口、640 × 914 画布播放「临水」。每轮预热 780 毫秒，采样 3.2 秒。与 `8eac844` 对照，直行动画回调耗时中位数由 8.4 降至 8.0 毫秒，帧间隔 P95 均为 16.7 毫秒。连续四次右转时回调耗时 P95 由 29.0 降至 27.3 毫秒，帧间隔 P95 均为 50 毫秒，转动中仍有掉帧。回调耗时不包含 GPU 完成绘制的时间。
- 本地对照页 `output/preview/reflection-review.html` 内嵌原版和新版渲染器，可在临水、栈桥、湿路、首页、追击和夜空六个场景同步播放。页面独立于游戏包，双份渲染仅用于目测。

### 上一版水面验收 · 8eac844

- `npm run test:mini` 用 32 个相机角度逐像素核对岸沿。在距水面 0.45 米和 1.85 米处放置测试体素，镜像中心相对理论位置的横、纵最大偏差分别为 0.94 和 0.90 个场景像素。完全沉入水中的测试体素未产生倒影。另测船身倒影、暂停重复绘制、时间推进、清除残影和缓冲区复用。两周目、无尽模式、120 局 AI 对抗及独立引擎测试通过。
- `output/night-express-water-20261228-231253.zip` 含 5 个根目录文件，压缩后 258,729 字节，解压后 637,412 字节。解压该包运行 `tools/arcade-check.py` 的断网 Chromium 验收通过。未在小红书真机容器中测试。
- 本机无头 Chromium 以 390 × 844 视口播放「临水」，画布 640 × 914。使用同一条预览路线，按旧、新、新、旧的顺序各跑一轮，每轮跳过前 41 个时间样本，保留 180 个。与 `bcda309` 对比，动画回调中位数由 2.1 增至 3.5 毫秒，P95 由 3.0 增至 4.8 毫秒，帧间隔 P95 均为 16.7 毫秒。样本只覆盖直行，回调计时不含 GPU 完成绘制的时间。
- `output/preview/water-comparison.mp4` 为仓库原版与修正版按同一时间步长生成的画布对照，展示临水转镜、十字街、首页和追击。视频未包含 HTML 按钮层，不用于估算真实帧率。
- `output/preview/water-projection.png` 使用相同的相机位置、动作相位和画布分辨率，展示开发中逐列翻转方案与最终投影的差别。上排看船舱与岸墙，下排看站台与人物。

### 改版前的本地记录 · 2026-12-28

交付包 `output/night-express-xhs.zip` 含 5 个根目录文件，压缩后 251,661 字节，解压后 626,120 字节。独立对照页为 `output/stacked/index.html`。头部对照页 `output/stacked/head-stability.html` 并排显示混色版与实色版，支持逐帧对照、切换朝向和观察全身。对照页、模型预览和测试代码均在 ZIP 外。

- 529 棵树的位置种子和体素坐标指纹均无重复。图鉴首批 25 棵旋转到 240° 后返回原位，画面逐棵复原，换种后逐棵改变。
- 12 位角色均通过八个方位的投影、体积和接地检查。原始角色网格的头部由专门制作的体素头部替代。另验证每个角色的 24 个跑步相位，以及关节插值后的动作投影。
- 头部投影测试用林秋在 −45° 至 45° 之间每隔 15° 取样。各版本均使用待机 16 相位、行走与奔跑各 24 相位。取以头部中心为圆心、半径为 14 像素的 613 个采样点，计算相邻相位中任一 RGB 通道相差至少 50 的平均像素数。按原始投影、头部对齐并混色、头部对齐并选实色的顺序，待机为 56.70 / 41.57 / 39.29，步行为 45.02 / 15.66 / 16.21，奔跑为 44.37 / 14.78 / 15.95。指标包含动作与光照变化，仅用于检查投影稳定性。
- 使用林秋模拟通过两周目六关，另验证六位角色的无尽模式。120 局固定种子 AI 对抗中，逃生者胜 58 局、平局 33 局、监护者胜 29 局，平均约 91.5 秒。断网浏览器两条按钮路线分别验证两人平局和四人撤离。
- Windows 桌面 Chrome 本地文件，390 × 844 视口，设备像素比 1。打开页面 1.1 秒后以种子 93 开局并点击带路，采样 3.2 秒。转镜测试在 0.40、1.18 和 1.96 秒各向右转动一次。下表为两轮样本，单位为毫秒。

| 指标 | 直行 | 连续转动 |
| --- | ---: | ---: |
| 首次内容绘制 | 268.7 / 258.2 | 263.6 / 253.6 |
| 开局按钮同步处理 | 240.1 / 152.2 | 150.3 / 152.4 |
| 动画回调中位数 | 9.0 / 8.8 | 12.9 / 12.8 |
| 动画回调 P95 | 15.2 / 14.6 | 31.1 / 30.9 |
| 帧间隔 P95 | 33.33 / 33.33 | 50.00 / 50.00 |

首页按帧预热部分场景，首次开局仍可能停顿，连续转动镜头仍有掉帧。动画回调耗时不含 GPU 完成绘制的时间。以上桌面小样本不能代表移动设备的持续帧率。

## 本次采用的平台规范

使用 redminitool 0.2.2、minitool-cli 0.0.2、minitool-h5-builder 0.0.2。先运行 `redminitool docs topics --env prod --json`，读取 [prod 专题目录](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/topics.json)，本轮修订号为 `55deb4f749f2dcc1a1054d79bdad6f1612c1852c73e00a76f1298a52676c2e57`。再按下表专题运行 `redminitool docs get … --env prod --json`。表中省略正文修订号的 `static-` 前缀，仅列前八位。

| 专题 | 章节与修订 | 对实现的影响 |
| --- | --- | --- |
| perf.metrics | [性能指标](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-metrics) bcf19ed7 | 分开记录首次内容绘制、开局处理、帧间隔和回调耗时 |
| media | [音视频](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-media) 4d573253 | 用户手势后检测 Web Audio 能力，缺少立体声节点时使用单声道 |
| h5.rewrite、h5.compat、restrictions | [改写](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-rewrite) d136a978、[兼容](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-compatibility) df3b52d4、[禁用能力](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/unavailable-capabilities) 9638da40 | Chrome 61 转译，单入口，指针和触摸回退 |
| resource-rules、perf.startup | [资源](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading) 60fc4f22、[首屏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-startup) 437c698a | HTML 预置目标、加载提示和重试，外置脚本 |
| perf.build、perf.frameworks、h5.zip | [工程](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-build) 15b5f905、[框架](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-frameworks) a6fae714、[ZIP](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip) b3869a4b | IIFE 构建，根目录仅一个 HTML，资源使用相对路径 |
| rendering、fullscreen-note、api.window | [渲染](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-rendering) 8665973e、[全屏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/fullscreen-experience) 75fe79bd、[窗口](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-window-info) 21cefc07 | 9.49 起读取窗口及安全区，有胶囊时避让实际矩形 |
| perf.graphics、perf.budget | [图形](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries) 253fbf07、[游戏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-games) 72448463、[预算](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-budget) e4f11401 | 缓存像素画、隐藏时停止渲染、同尺寸不重置画布 |
| storage、api.call、api.client-version、api.local-storage | [存储](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-storage) a8c40af3、[调用](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention) af715af9、[版本](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version) 1a12c221、[本地缓存](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage) 2cbc6c80 | 9.46 起读写容器缓存，失败保留本次纪录，不覆盖未知旧数据 |
