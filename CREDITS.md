# 第三方资产与参考

本仓库所有 3D 模型、贴图、角色动画与音效均为代码程序生成（`src/art/`、`src/audio/`），无外部模型或音频文件。
以下为随仓库分发的第三方资产，以及仅作技术参考（未复制源码）的开源项目。

## 随仓库分发的资产

| 资产 | 位置 | 作者 / 来源 | 授权 |
|---|---|---|---|
| HDRI「Moonless Golf」1K | `public/assets/hdri/moonless_golf_1k.hdr` | Greg Zaal · [Poly Haven](https://polyhaven.com/a/moonless_golf) | CC0 1.0 |
| Noto Serif SC（标题用字子集，woff2） | `public/assets/fonts/NotoSerifSC-title-subset.woff2` | Google / Adobe · [Google Fonts](https://fonts.google.com/noto/specimen/Noto+Serif+SC) | SIL Open Font License 1.1 |

字体子集只包含游戏标题与按钮用到的汉字；正文使用系统中文字体（PingFang / 微软雅黑 / Noto Sans SC）。

## 运行时依赖

- [three.js](https://github.com/mrdoob/three.js) r163（MIT），含 `RGBELoader`、`BufferGeometryUtils` 两个官方附加模块
- [React](https://github.com/facebook/react) 18（MIT）

## 技术参考（重新实现，未复制源码）

- [Cinderwatch](https://github.com/kevintngo/cinderwatch)（Kevin Ngo，MIT）— 低分辨率渲染 + 有序抖动 + 移轴景深 + 两级泛光 + 胶片颗粒的后处理思路，以及「光作为主角」的夜景布光
- FrostPunchGames《Rainy Corner》— 90 年代预渲染画面 + CRT 显像管质感的方向
- [voxel-tactics](https://github.com/Dankcode/voxel-tactics) — 早期原型的 2.5D 相机参考（当前版本已改为固定倾斜正交相机）

## v2.1 新增技术参考（重新实现，未复制源码）

- [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) v7（MIT）— 双重 Kawase 泛光的降/升采样循环思路；本项目独立实现于 `src/art/PostFX.ts`，不引入该库
- [three.js Journey](https://threejs-journey.com/)（Bruno Simon，MIT 教学资源）— 正交相机下顶点 AO 的接触阴影方法，以及静态网格按「可遮挡/不可遮挡」分组合并的策略
- Townscaper（Oskar Stålberg）— 低多边形建筑靠轮廓变化（阳台进深、雨棚悬挑、排水管竖线）产生辨识度的建模思路；本项目独立实现，无资产复用
