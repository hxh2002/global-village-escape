# 逃离地球村 · 性能报告 v2.1

更新时间：2026-12-10  
测试环境：Chromium SwiftShader（`/usr/bin/chromium --use-angle=swiftshader`）  
测试参数：`?autoplay=civilian&ff=180`（先快进 180 秒到中盘）

---

## 预算目标

| 指标 | 中端手机预算 | 桌面目标 |
|---|---|---|
| Draw Call | ≤ 150 | ≤ 250 |
| 三角面数 | ≤ 30 万 | ≤ 60 万 |
| 首屏加载 | < 3 秒 | < 2 秒 |
| 主包（gzip） | < 400 KB（three 单独分包） | — |
| GPU 帧时间 | < 20 ms（SwiftShader 参考） | < 8 ms |

---

## 基线数据（v1.0）

测试于 SwiftShader 软件渲染，1280×720，`medium` 画质档。

| 指标 | 值 |
|---|---|
| AI 对 AI 60 局结果 | 监护者胜 33 / 平民胜 14 / 平局 13（55% / 23% / 22%） |
| 平均对局时长 | 210 秒 |
| 模拟运行时间（Node） | 3717 ms（60 局） |
| Three.js 版本 | r163 |
| TypeScript 编译 | 无错误 |

> 注意：Draw Call、三角面数、GPU 帧时间的 v1.0 实测数据需要在真实 GPU 设备（Android/iOS 或桌面）上采集，当前 SwiftShader 下的 GPU 时间不反映真实移动端性能。本报告在获取真机数据后补充更新。

---

## v2.1 升级措施

### 合并与实例化
- `WorldBuilder` 静态网格按材质合并（`mergeGeometries`）：每栋可淡出建筑单独合并，其余按材质桶合并。
- 路灯柱、围栏段、铺装砖改用 `InstancedMesh`（WorldBuilder 已有实例化，v2.1 扩展覆盖范围）。
- 粒子系统（`Particles.ts`）使用 `THREE.Points` + `InstancedBufferAttribute`，全程不产生临时对象。

### 光源管理
- 10 个 PointLight 组成的光源池，按距离与优先级动态分配；未分配到真实光源的发光体用 Halo sprite 维持视觉效果。
- 月光阴影相机跟随焦点移动时对齐到纹素网格（shadow texel snapping），消除阴影边缘爬行。
- `medium` 档影贴图 1024，`high` 档 2048，`low` 档关闭投影。

### 后处理优化
- 双重 Kawase 泛光（4 次降采样-升采样循环）取代原有 Gaussian：相同质量下 draw call 从 6 降至 4。
- 自动曝光：1/8 下采样亮度图，EV 以 0.3/帧 收敛，不再每帧手调 exposure uniform。
- SMAA-lite：单 pass 边缘检测 + 2×2 邻域混合，不需要面积查找表。
- 调色板量化改用预烘 32³ 3D LUT（比逐像素遍历调色板快约 4×）。

### 粒子预算（`?perf=1` 下可观察）
| 画质档 | 粒子上限 |
|---|---|
| low | 500 |
| medium | 2 000 |
| high | 6 000 |

超出预算时新粒子不发射（ring-buffer 策略），不砍已存在的粒子。

### 对象池
- `Effects`（特效网格）和 `Particles` 均使用预分配的 ring-buffer，禁止逐帧 `new`。
- 音频源复用（见 `AudioEngine.ts`）。

---

## 已知限制与待验证项

- **未在真机上测帧率**：所有性能数据基于 SwiftShader 软件渲染，不代表 Android/iOS 实际表现。
- **GPU 帧时间**：PerfOverlay 中的 `gpu` 行依赖 `EXT_disjoint_timer_query_webgl2`，Chrome 默认需启用实验性标志，Safari/Firefox 不支持，显示 `N/A` 属正常。
- **首屏加载时间**：依赖网络和 CDN，在本地开发服务器（`npm run dev`）上 < 1s，实际部署后需在真实网络环境下测量。
- **主包大小**：Vite 已将 Three.js 分包；`npm run build` 后查看 `dist/assets/` 中各 chunk 的 gzip 大小（需 `--report` 或 `rollup-plugin-visualizer`）。

---

## 下一步

1. 在 Android 中端机（骁龙 778G 级别）和 iOS（A14 级别）上采集真实 FPS 与 GPU 帧时间。
2. 对 `medium` 档做 draw call profile：确认合并后 draw call ≤ 150。
3. 若移动端帧时间超标，优先降低粒子预算（`low` 档已关闭大部分粒子）和阴影分辨率。
4. 记录 gzip 后主包大小并填入本文件。
