# 逃离地球村 · Escape from the Global Village

移动端优先（竖屏 / 横屏 / 桌面键鼠通用）的 **4v1 非对称轻恐怖** 网页游戏。Three.js + TypeScript + React，零外部模型，全部美术与音效由代码生成。

> 村历87年。第七示范村。今晚，最后一班客车已经离站。新明学会的四名成员仍在车站附近。他们想查一份没有寄到家里的通知。

![主菜单](docs/v2/screenshot-menu.png)

| 监护者视角 | 竖屏 |
|---|---|
| ![](docs/v2/screenshot-custodian.png) | ![](docs/v2/screenshot-portrait.png) |

## 运行

```bash
npm install
npm run dev        # http://localhost:3000 ，手机与电脑同一局域网可直接用 IP 访问
npm run build      # 产物在 dist/，可直接部署到任意静态托管（itch.io / GitHub Pages）
npm run sim        # 60 局 AI 对 AI 无头模拟，输出胜负分布（平衡调参用）
```

需要支持 WebGL2 的浏览器。首次点击/触摸后开启声音（iOS 要求）。

## 玩法（单机：你 + 3 名 AI 队友 vs AI 监护者，或你扮演监护者 vs 4 名 AI 平民）

**平民**：六处设施（电报机、调度台、信号箱……）中完成任意四处，两处出口通电；到闸箱拉闸 12 秒，闸门打开即可撤离。
被击中两次会倒地，队友可以扶起；被带到临时登记桩拘束后，队友可以在倒计时结束前解救。可以躲进储物柜。
操作设施时会出现节奏校验，指针进入黄色区间时按交互键；失误会发出声响。逃出 3–4 人胜，2 人平局。

**人类阵营·监护者「校长」**：巡查设施，追踪并拘束平民。技能「点名」标出附近正在走动的人员；「封锁」暂时关闭附近一处设施。

| | 键鼠 | 触屏 |
|---|---|---|
| 移动 | WASD / 方向键 | 左半屏浮动摇杆 |
| 奔跑 | Shift | 「奔跑」按住 |
| 交互 / 出手 | E / 空格 | 右下大按钮 |
| 点名 / 封锁 | Q / R | 技能按钮 |
| 暂停 | Esc | 右上角 |

静电预警：监护者靠近时，画面边缘与右上角的收音机表盘同时提示；可在设置中关闭闪烁，保留表盘与图标提示。

## 架构

```
src/
  world/MapData.ts      地图唯一数据源：障碍、设施、出口、灯位；碰撞 / 视线 / A* 寻路共用
  world/WorldBuilder.ts 由 MapData 生成全部场景几何，按材质合并以控制 draw call
  core/GameLogic.ts     对局模拟（与渲染完全解耦，可在 Node 中运行）：规则、AI、事件
  core/GameView.ts      渲染层：正交 55° 相机、点光源池、HDRI 反射、遮挡淡出、事件特效
  core/InputState.ts    键盘 / 触屏统一输入
  core/Settings.ts      画质与无障碍设置（localStorage）
  art/Textures.ts       14 种程序贴图（砖、灰泥、木、瓦、铁皮、石板路……）
  art/Characters.ts     带骨骼层级的程序角色 + 程序动画（走/跑/操作/倒地/被扛/拘束）
  art/Mat.ts            材质工厂：平直着色 + 月光轮廓光
  art/PostFX.ts         后处理：HDR → 泛光 → 移轴 → ACES → 分离色调 → Bayer 量化 → CRT
  art/FX.ts             雨丝、涟漪、光晕、光锥、一次性特效
  audio/AudioEngine.ts  Web Audio 程序音效：雨声、脚步、静电、心跳、电报键、闸门
  ui/                   主菜单、HUD、简报、暂停、设置、结算（纯 CSS，无图片）
tools/sim.ts            无头平衡模拟
docs/                   世界观与叙事设定集 V1.0、截图
```

渲染只读取 `MatchState`，因此接入权威服务器（设定集建议 Colyseus）时，只需把 `GameLogic` 移到服务端、把 `getState()` 改为按可见性裁剪后的网络快照。

测试参数：`?autoplay=civilian|custodian` 让 AI 代打本地角色，`&ff=秒数` 快进模拟，用于截图回归。

## 当前范围与已知限制

- 单机离线对局（1 名玩家 + 4 名 AI）；联网对战尚未接入。
- 第一张地图「第七示范村·转运站」；四名平民外观与职业不同，但技能差异尚未实现。
- 平衡：60 局 AI 对 AI 模拟中监护者胜 55%、平民胜 23%、平局 22%，真人操作平民时会更有利；尚未经过真人测试。
- 性能仅在无头软件渲染下验证过功能，尚未在真机上测帧率；低端机可在设置中选「流畅」。
- v2.1 新增功能：双重 Kawase 泛光、自动曝光、GPU 粒子系统（雨溅/火花/扫描波）、?perf=1 性能面板、SMAA-lite（边缘混合，全 3-pass 实现待后续版本）。
- SMAA 完整实现（面积查找表 + 混合权重 pass）尚未完成，当前为边缘混合近似。
- v2.1 截图在 SwiftShader 软件渲染下生成，不代表真实 GPU 视觉效果。
- GPU 粒子 age 推进目前在 CPU 侧完成（逐帧更新 BufferAttribute），完整 GPGPU transform feedback 方案待后续版本。

第三方资产与参考见 [CREDITS.md](CREDITS.md)。
