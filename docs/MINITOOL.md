# 像素夜班车 · 小红书即玩版

## 本地试玩

装好项目依赖后，用 `npm run build:mini` 生成 `output/minitool/`。直接打开其中的 `index.html` 即可断网试玩，也可以运行 `npm run preview:mini` 以 HTTP 方式预览。整个目录需放在一起。

`npm run dev` 和 `npm run build` 仍对应原来的 3D 剧情版。原版从「开始故事」进入分工，保留第一章、证据册、队友、过场、六种结局和原有存档。两个版本共享站区碰撞、视线、寻路、角色状态、AI、维修协作、校验、拘束与逃生胜负判定。快局传入独立的 `Quick` 参数，无需完成剧情，原版未传入时仍采用原时长和规则。

## 玩法

首页点「开始游戏」直接进入 4V1，自己操控一个角色，其余四人由本机 AI 操控。点「选角色」可以切换出战方，也可以指定对手。

| 模式 | 玩法 | 触屏与键盘 |
| --- | --- | --- |
| 4V1 逃生者 | 100 秒内修好六处电箱中的四处，打开任意一道闸。三人或四人逃出获胜，两人平局。 | 拖动摇杆或 WASD 移动，推到底奔跑。点带路或按 C 自动寻路，点互动或按 E 维修、校验、拉闸、救援、进出柜子。X 天赋，Q 响片，R 求援，V 翻墙。 |
| 1V4 监护者 | 命中两次击倒平民，带到拘束桩。最多一人撤离获胜。 | C 巡逻或追击，E 攻击、带走、拘束或搜柜。Q 点名，R 封锁。 |
| 夜车跑酷 | 自动射击，跳过低空攻击，贴地避开高空攻击。收集车票加快绝技冷却。每程三站，可接着挑战下一程。 | 点屏幕或空格起跳，空中再点连跳。X 放绝技。站间选择强化。 |

两种对抗模式都有六种可选职业或首领。触摸右上角暂停或按 Esc 可查操作。切后台会暂停，回来后主动继续。普通浏览器的最佳分数只留在本次页面中，符合条件的小红书客户端会用独立的 `night.express.best.v1` 键读写个人最佳。与剧情版进度无数据迁移关系。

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

1. `tools/rig-bake.ts` 读取 `CharacterRig` 的蒙皮网格，按绑定骨骼将表面变换回局部空间，经三角形与体素盒相交测试，生成 `src/arcade/rigs.json`。五套基础模型合计采样 128,604 个身体和装备三角形。重新缩放四肢与衣物，保留原版关节转轴，采样迈步、奔跑、维修、翻墙、救援、拘束、受伤、爬行、搬运、点名和封锁等动作。衣摆用主骨骼近似多骨骼权重。
2. `src/arcade/joint.ts` 在三维空间逐级组合骨骼姿势，按逆变换从各部件读取体素。`actors.ts` 与 `guardians.ts` 用独立的三维曲面、盒体和连杆塑造头部、配饰与设备。小满和阿炭分别沿用电报员和修表匠的基础骨架，六台监护者共用校长的关节和制服基体。每帧按最低支撑点接地，跳跃和被扛状态再叠加高度。
3. `tools/voxel-bake.ts` 采样原版车站 75 个构件的 38,112 个三角形。得到 66,554 个表面体素，按高度和深度排成 26,557 段同色横条，连同 59 个窗光锚点和 16 盏路灯写入 `src/arcade/atlas.json`。`npm run build:mini` 会刷新角色和车站数据。
4. `stack.ts` 对水平切片的外露面做正交投影和逐像素深度测试。角色缓存 32 个朝向的常用姿势。建筑与门扇、闸门、绿植、人物共用深度缓冲。灯光根据表面朝向、位置和距离衰减，配合发光材质、雨后反射、脚步水花和维修火星。进入室内时剖开屋顶，减少雨点。跑酷将相同的角色模型投到横向轨道上，城市天际线和界面保留像素画。
5. 参考 [ply2d](https://github.com/danielwh2/ply2d) 的水平切片与 [Susuki](https://github.com/Baylel-Games/susuki) 的像素场景光照。小工具使用本地 JavaScript 和 Canvas 2D，直接从项目网格和参数化模型获取三维结构。游戏固定俯角，独立预览支持自由轨道相机。

### 查看与调整

运行 `npm run build:voxels`，使用支持 WebGL 2 的浏览器打开下列独立工具。两者均在 ZIP 外。

- `output/inspect/character-preview.html` 可查看 12 位角色，切换动作、暂停逐帧、显示骨骼与水平剖面，右下角展示相同姿势的游戏投影。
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

- 自动化覆盖六组角色和首领、三站通关、再挑战、失败及 120 局 AI 对抗，随机数种子固定。AI 测试用每秒 30 步，前台游戏每秒 60 步，不能把模拟胜率当作玩家胜率。
- 浏览器验收直接解压同一个 ZIP，核查入口、引用、文件类型、体积和解压完整性。在断网 Chromium 中测试静态首屏、两种阵营、虚拟触控、横竖屏、角色切换、自动带路、维修、天赋、暂停、结算、重开。窗口和存储接口用模拟返回值验证，覆盖版本未知、读取失败和写入成功。
- 发布前仍需用该 ZIP 在创服模拟器、Android 和 iOS 真机验证。记录小红书版本、机型、首次加载、胶囊遮挡、双指并发、切后台 10 秒恢复、重复进退、音效和最佳分数重启留存。当前 CLI 没有上传预检子命令，本地预检不代表平台审核通过。

### 本地记录 · 2026-12-28

交付包 `output/night-express-xhs.zip` 含 5 个根目录文件，压缩后 228,434 字节，解压后 569,957 字节。独立对照页为 `output/stacked/index.html`。对照页、模型预览和测试代码均在 ZIP 外。

- 12 位角色均通过八个方位的投影、体积和接地检查。原始角色网格的头部由专门制作的体素头部替代。动作使用离散帧，快速转身时可看出方向分档。
- 六组角色均通过三站跑酷和无尽模式切换。120 局固定种子 AI 对抗中，逃生者胜 58 局、平局 33 局、监护者胜 29 局，平均约 91.5 秒。断网浏览器两条按钮路线分别验证两人平局和四人撤离。
- Windows 桌面 Chrome 本地文件，390 × 844 视口、设备像素比 1。用种子 93 开局后点击带路，记录 3.2 秒。转动测试在 0.40、1.18 和 1.96 秒时各右转一次。下表按采样顺序列出耗时，单位为毫秒。

| 指标 | 先前固定视角 | 新版直行 | 新版连续转动 |
| --- | ---: | ---: | ---: |
| 首次内容绘制 | 87.5 | 177.9 / 176.0 | 173.8 / 183.3 |
| 开局按钮同步处理 | 201 | 133 / 131 | 133 / 132 |
| 动画回调中位数 | 1.0 | 2.8 / 2.8 | 3.7 / 3.6 |
| 动画回调 P95 | 1.6 | 10.9 / 10.8 | 14.1 / 15.0 |
| 帧间隔 P95 | 16.67 | 16.67 / 16.67 | 16.67 / 16.67 |

首次内容绘制与逐帧开销有所增加。角色换姿势时复用工作体积，只保留表面体素。这个优化前，旋转测试的回调 P95 为 22.6 / 21.8 毫秒。开局创建缓存时，优化后的最长帧间隔仍有 133 毫秒。动画回调耗时不含 GPU 完成绘制的时间。这组桌面小样本不能代表移动设备的持续帧率。

## 本次采用的平台规范

使用 redminitool 0.2.2、minitool-cli 0.0.2、minitool-h5-builder 0.0.2。先运行 `redminitool docs topics --json`，读取 [prod 专题目录](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/topics.json)，修订号为 `3f914fee083e2438595d619a7da43e2804377356fe615013fffc43bd53e09740`。再按下表专题运行 `redminitool docs get … --env prod --json`。表中省略正文修订号的 `static-` 前缀，仅列前八位。

| 专题 | 章节与修订 | 对实现的影响 |
| --- | --- | --- |
| perf.metrics | [性能指标](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-metrics) bcf19ed7 | 分开记录首次内容绘制、开局处理、帧间隔和回调耗时 |
| h5.rewrite、h5.compat、restrictions | [改写](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-rewrite) d136a978、[兼容](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-compatibility) df3b52d4、[禁用能力](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/unavailable-capabilities) 9638da40 | Chrome 61 转译，单入口，指针和触摸回退 |
| resource-rules、perf.startup | [资源](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading) 60fc4f22、[首屏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-startup) 437c698a | HTML 预置目标、加载提示和重试，外置脚本 |
| perf.build、perf.frameworks、h5.zip | [工程](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-build) 15b5f905、[框架](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-frameworks) a6fae714、[ZIP](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip) b3869a4b | IIFE 构建，根目录仅一个 HTML，资源使用相对路径 |
| rendering、fullscreen-note、api.window | [渲染](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-rendering) 8665973e、[全屏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/fullscreen-experience) 75fe79bd、[窗口](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-window-info) 21cefc07 | 9.49 起读取窗口及安全区，有胶囊时避让实际矩形 |
| perf.graphics、perf.budget | [图形](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries) 253fbf07、[游戏](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-games) 72448463、[预算](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/performance-budget) e4f11401 | 缓存像素画、隐藏时停止渲染、同尺寸不重置画布 |
| storage、api.call、api.client-version、api.local-storage | [存储](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-storage) a8c40af3、[调用](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-convention) af715af9、[版本](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-version) 1a12c221、[本地缓存](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage) 2cbc6c80 | 9.46 起读写容器缓存，失败保留本次纪录，不覆盖未知旧数据 |
