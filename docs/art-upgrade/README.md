# 夜班车 · 雨中的站钟

从十字街看地上的双翼和刻度，到站房抬头看钟阁。两处用同一组氧化铜、搪瓷和黄铜。主街沿路缘铺细嵌条，在十字路口断开，通往站房的碎石路改用短条。它们固定在地面，不随任务或角色移动。当前目标仍看罗盘。

## 同机位对照

Chrome、SwiftShader、WebGL2，1280 × 720。取自测试场景，隐藏 HUD 和其他单位，事件由脚本触发。左右沿用同一组坐标和时间步。随机种子固定，但新增网格和动作会改变随机数消耗，雨花、纸片和人物姿势不保证逐个对应。人物表使用独立布光。

| 位置 | 83dda04 | 本次工作树 |
|---|---|---|
| 十字街 | ![旧街](before-fx-track.png) | ![站钟地饰与排水沟](after-fx-track.png) |
| 站房电报机 | ![原站房](before-fx-station.png) | ![钟阁与退隐门廊](after-fx-station.png) |
| 角色与动作 | ![原人物](before-characters.png) | ![围巾、帽与肩甲](after-characters.png) |
| 装卸巷 | [旧仓](before-fx-fan.png) | [瓦棱和巷雾](after-fx-fan.png) |
| 站台回执 | [原回执](before-fx-paper.png) | [初发](after-fx-paper.png) · [再过 0.48 秒](after-fx-paper-late.png) |
| 东镇公路 | [原闸门](before-fx-gate.png) | [分次放电](after-fx-gate.png) |
| 校长点名 | [旧剪影](before-fx-scan.png) | [新剪影](after-fx-scan.png) |
| 暂停并平移 3 米 | [旧街](before-fx-shift.png) | [新街](after-fx-shift.png) |

[低画质街口](after-fx-track-low.png)保留地标、基础雨丝和近似反光。它在测试序列末尾重新进场，时间与首张不同。

## 实现和出处

七个仓库均在工作树外浅克隆，按下表版本查看源文件和根许可证。游戏继续使用已有的 Three.js r163、React 和 Vite，无新增运行时依赖或外部素材。

| 阅读位置 | 借鉴与取舍 |
|---|---|
| [Effekseer · InstanceGroup](https://github.com/effekseer/Effekseer/blob/b570008/Dev/Cpp/Effekseer/Effekseer/Effekseer.InstanceGroup.cpp) · MIT | 参考触发、生成间隔和数量上限。`src/art/Particles.ts` 和 `src/core/GameView.ts` 将设施完成和闸门开启拆成延时发射。沿用 GPU 时钟和已有槽位，清场同时取消未出生的事件。 |
| [three.quarks · ParticleSystem](https://github.com/Alchemist0823/three.quarks/blob/9d0445c/packages/three.quarks/src/ParticleSystem.ts) · MIT | 参考按时间分批的 burst。纸片四批，每批三张，间隔 78 毫秒。闸门三次电弧逐渐缩短，火星长轴跟随投影速度。低档减为两批纸和一次电弧，关闭闪烁会抑制火星和电弧。 |
| [Godot Voxel · 固定层级地形](https://github.com/Zylann/godot_voxel/blob/5c13111/terrain/fixed_lod/voxel_terrain.cpp) · MIT | 借鉴观察范围与数据分离。新增 `src/world/StationCraft.ts`，从道路边界每 12 米分段烘焙。小地图数据常驻，按观察范围切换可见性，无磁盘流送或体素编辑。 |
| [voxel-engine · chunkDistance](https://github.com/max-mapper/voxel-engine/blob/8ee64cd/index.js) · BSD 三条款 | 借鉴进入、退出距离分开。街段复用 `WorldBatch.ts` 的 15/17 米迟滞，远处省略篦子横档，保留主嵌条。 |
| [Recast / DetourCrowd](https://github.com/recastnavigation/recastnavigation/blob/9f4ce64/DetourCrowd/Source/DetourCrowd.cpp) · zlib | 参考路径走廊与局部朝向分离。`src/core/GameLogic.ts` 把下一段转角送给角色头肩，保留 A*、移动速度、朝向判定和目标。没有接入 WASM 或群体避障。 |
| [three-pathfinding · Pathfinding](https://github.com/donmccurdy/three-pathfinding/blob/b55cd7e/src/Pathfinding.js) · MIT | 参考收紧路径、限制局部步进的思路。`src/world/MapData.ts` 在距拐点 1.2 米内最多前看 28 厘米，线段碰到按单位半径加 4 厘米膨胀的障碍就放弃。最初直接改移动方向使章节撤离回归失败，最终只提前转头、转肩。碰撞体、出生点、任务坐标均未变。 |
| [ozz-animation · BlendingJob](https://github.com/guillaumeblanc/ozz-animation/blob/744eb9d/src/animation/runtime/blending_job.cc) · MIT | 借鉴局部关节混合与权重归一。用 [Three.js r163 AnimationAction](https://github.com/mrdoob/three.js/blob/r163/src/animation/AnimationAction.js) 和 AnimationMixer 实现。只采样左右大腿和膝盖四条通道，步行与奔跑同相、权重互补，受伤、持纸和手势另行叠加。 |

- `src/art/Characters.ts` 使用现有硬蒙皮和骨骼转轴。林秋的围巾加斜结和卷边，玛拉加帽冠和耳罩，陈守时在围裙上挂短链怀表，伊莱亚斯加宽肩领和药箱搭扣。校长帽顶加高、肩甲分层。所有人物保留各自的手持物。
- `src/world/WorldBuilder.ts`、`WorldDetail.ts` 和 `StationCraft.ts` 加入屋脊压条、檐托、站房采光窗、双翼钟阁、门廊铜边和斜撑。原来挡住人物的横沟由可退隐的雨棚边替代。
- `src/art/PostFX.ts` 加入暗部冷色断笔、灯下横向刮痕和贴地雾带，局部降低主角周围的强度。低档跳过新增雾场采样。`src/art/Weather.ts` 按风和雨滴重量改变倾角及长度，保留落点。`Particles.ts` 补充水冠、纸片印纹和电弧外晕。

## 复核

已有 node_modules。执行 npm run typecheck、npm test、npm run build 均通过。`tools/timing-test.ts` 引入 `tools/art-upgrade-test.ts`，检查五个出生点到八个目标的路径终点、空地和货箱处的前瞻、低档发射及五套骨架的有限矩阵。章节两次输入回放分别撤出 3 人和 4 人。

在工作树根目录运行以下命令。需要 Python Playwright、Chrome 或 Chromium，另需项目 npm 依赖。基线只解出源码到临时目录。人物脚本沿用 after 模式加载完整的 2.8 模块，SHEET_LABEL 指定画面右上角的版本字样。

```bash
out="$PWD/docs/art-upgrade"
base=$(mktemp -d)
git archive 83dda04 src | tar -x -C "$base"
ln -s "$PWD/node_modules" "$base/node_modules"
OUT="$out" BEFORE_DIR="$base" ART_DETAIL=1 python3 tools/scene-check.py before after
sheet="$PWD/tools/character-sheet.py"
(cd "$base" && OUT="$base" SHEET_LABEL=83dda04 python3 "$sheet" after)
cp "$base/after-characters.png" "$out/before-characters.png"
OUT="$out" SHEET_LABEL=UPGRADE python3 "$sheet" after
```

场景测试检查相机平移、遮雨、闪烁和震动关闭、三档切换与动态分辨率。SwiftShader 只用来检查画面和逻辑，尚未测量移动设备帧率、功耗或峰值显存。地面金属与雾为风格化近似，屋顶细节不单独参与雨滴碰撞。
