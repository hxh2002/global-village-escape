# 夜班车 · 雨夜粒子油画

在 Chrome / SwiftShader / WebGL2 中用相同机位、随机种子和时间步重绘。下表为 1280 × 720 高画质，已加载环境反射。近景只在测试时调整相机，游戏视野不变。

| 观察位置 | fb44403 | 本次工作树 |
| --- | --- | --- |
| 站钟、屋瓦和街道两侧的雾 | ![原站房](before-high-station.png) | ![站房](after-high-station.png) |
| 十字街、路灯和湿石 | ![原十字街](before-high-track.png) | ![十字街](after-high-track.png) |
| 电报机与砖墙，2.1 倍 | [修改前](before-high-station-close.png) | [修改后](after-high-station-close.png) |
| 围巾、黄铜刻度与石缝，2.7 倍 | [修改前](before-high-track-close.png) | [修改后](after-high-track-close.png) |

原问题的两张中画质基线已在本地复现，文件与上轮截图逐字节相同。可对照[原站房](../art-upgrade/after-fx-station.png)与[新站房](after-fx-station.png)、[原街口](../art-upgrade/after-fx-track.png)与[新街口](after-fx-track.png)。另有[低画质街口](after-fx-track-low.png)和[关闭场景后处理的角色检视](after-characters.png)。

## 边界定位

- 固定站房帧，分别关掉雨丝、粒子、视野、干刷和雾。跨越屋顶与路面的竖带来自 `PostFX.paint` 的[拉长月光场](before-shaft.png)，两轴采样频率相差约 5.9 倍。把光场换成常量后竖带消失。街道上的平行斜带则随[贴地雾](before-bank.png)消失。现已移除整屏月光乘色和干刷采样，雾改用弯曲、缓变的世界坐标噪声，灯影随积水、遮雨和高度渐隐。
- 单独渲染一滴贴地水滴，旧版把部分顶点甩出画面，亮线包围框达 735 × 402 像素。改按片元高度淡出后为 1 × 7 像素。水花、蒸汽、电弧和排水沟也做了收边。建筑投影、窗棂、角色被遮挡时的斜线提示仍保留。

## 表面和成本

共享一张 512 × 512 可平铺的颜料样本，笔锋和颗粒跨边界堆叠，高度差影响法线，积色影响明度和粗糙度。建筑、路面、道具与衣料在光照前取样，人物用蒙皮前坐标。树叶简化受光，书页文字、纯发光标记和体素蒸汽保留原画法。厚度由材质模拟，不改变轮廓和碰撞。

高档用三向投影加宽笔底色，中档省去底色，低档和动态降档只采一次明度。灯下新增尘光合入原批次，低档省去。两处近景重绘前后分别保持 43、38 次绘制，每帧各增加 528 个三角形。软件渲染结果不能代表手机帧率或功耗。

## 复核

`npm run typecheck`、`npm test`、`npm run build` 均通过。用 Python Playwright 和本机 Chrome 运行下列命令可重绘对照。场景脚本另检查雨滴落点、动态分辨率及侧光。平面测试中相机移动 0.5 米，对齐 32 像素后红通道平均绝对差为 0。左右交换侧光时，厚涂表面相差 26.18 级，关闭厚涂后为 0（满量程 255）。

```bash
base=$(mktemp -d)
git archive fb44403 src | tar -x -C "$base"
OUT="$base/shots" BEFORE_DIR="$base" OIL_DETAIL=1 ART_DETAIL=1 python3 tools/scene-check.py before after
OUT="$base/shots" SHEET_LABEL=OIL python3 tools/character-sheet.py after
```
