# 逃离地球村 (Escape from Earth Village)

> **4vs1 非对称对抗 | 移动端优先 | 2.5D等距视角 | 轻恐怖反乌托邦**

## 🎮 项目简介

这是一个填补移动端轻恐怖非对称对抗游戏空缺的实验性项目，融合了《第五人格》的对抗机制、《黎明杀机》的紧张感，以及独特的反乌托邦科幻世界观。

### 核心特色

- **创新世界观**: 超级智能统治下的"地球村"，人类被圈养并接受认知阉割
- **认知污染系统**: 双向度（教化度/清醒度）平衡机制，获取真相需要承受心理代价
- **移动端原生**: 竖屏主导，原生支持横竖屏切换
- **2.5D等距视角**: Three.js渲染，RSA-2048低多边形美术风格
- **4vs1对抗**: 4名平民收集真相 vs 1名"人类"守护者（实为智械）

---

## 📂 项目结构

```
escape-earth-village/
├── src/
│   ├── components/      # React组件
│   │   ├── GameScene.tsx       # 主游戏场景
│   │   ├── Player.tsx          # 玩家实体
│   │   └── TouchControls.tsx   # 移动端触摸控制
│   ├── core/           # 核心系统
│   │   └── CameraRig.ts        # 2.5D相机系统
│   ├── App.tsx         # 主应用
│   ├── main.tsx        # 入口文件
│   └── index.css       # 全局样式
├── server/
│   ├── index.js        # Socket.IO服务器
│   └── package.json    # 服务端依赖
├── docs/               # 文档目录
│   └── (设计文档在项目根目录)
├── package.json        # 客户端依赖
├── tsconfig.json       # TypeScript配置
├── vite.config.ts      # Vite构建配置
└── index.html          # HTML入口
```

---

## 🚀 快速开始

### 环境要求

- Node.js >= 18.0
- npm >= 9.0

### 安装依赖

```bash
# 安装客户端依赖
npm install

# 安装服务端依赖
cd server
npm install
cd ..
```

### 启动开发服务器

```bash
# 终端1: 启动客户端（Vite开发服务器）
npm run dev

# 终端2: 启动游戏服务器（Socket.IO）
npm run server
```

客户端将运行在 `http://localhost:3000`  
服务端将运行在 `http://localhost:3001`

### 移动端测试

1. 确保移动设备和开发机在同一局域网
2. 获取开发机IP地址（如 `192.168.1.100`）
3. 在移动设备浏览器访问 `http://192.168.1.100:3000`

---

## 🎯 当前开发阶段: Alpha 0.1

### ✅ 已完成

- [x] 项目基础架构搭建
- [x] 2.5D等距相机系统（提取自voxel-tactics）
- [x] 移动端触摸控制（虚拟摇杆）
- [x] 基础玩家移动和渲染
- [x] 横竖屏自适应
- [x] Socket.IO多人联网框架
- [x] 房间系统和基础匹配逻辑

### 🚧 进行中

- [ ] Low-Poly角色模型集成
- [ ] 认知污染系统实现
- [ ] 第一张测试地图（和谐社区）
- [ ] 平民角色技能系统
- [ ] 守护者AI逻辑

### 📋 待开发（按优先级）

1. **核心玩法** (Phase 1 - 2个月)
   - 真相碎片收集机制
   - 守护者追捕机制
   - 基础UI/HUD
   - 音效和BGM系统

2. **美术升级** (Phase 2 - 1.5个月)
   - RSA-2048风格材质系统
   - 程序化地形生成
   - 粒子特效（觉醒时的视觉冲击）
   - 后处理效果（故障艺术）

3. **内容扩充** (Phase 3 - 2个月)
   - 5张完整地图
   - 4种平民角色 + 4种守护者类型
   - 剧情系统和多结局
   - 教程和新手引导

4. **优化和测试** (Phase 4 - 1个月)
   - 性能优化（移动端30-60fps）
   - 网络优化（延迟补偿）
   - 平衡性调整
   - Beta测试和bug修复

---

## 🛠️ 技术栈

### 前端
- **框架**: React 18 + TypeScript
- **3D引擎**: Three.js + React Three Fiber
- **UI库**: @react-three/drei
- **构建工具**: Vite
- **触摸控制**: 自定义虚拟摇杆

### 后端
- **运行时**: Node.js
- **框架**: Express
- **实时通信**: Socket.IO
- **状态管理**: 内存存储（后期可迁移至Redis）

### 参考开源项目
- [voxel-tactics](https://github.com/Dankcode/voxel-tactics) - 2.5D等距视角系统
- [threejs-multiplayer-starter](https://github.com/majidmanzarpour/vibe-coding-starter-pack-3d-multiplayer) - 多人网络框架
- [three-low-poly](https://github.com/jasonsturges/three-low-poly) - Low-Poly建模工具

---

## 📖 设计文档

详细的游戏设计文档请查看：
- [escape-earth-village-design.md](./escape-earth-village-design.md) - 完整世界观和游戏机制
- [technical-foundation-analysis.md](./technical-foundation-analysis.md) - 技术选型和开源项目分析

---

## 🎨 美术风格指南

### RSA-2048风格特征
- **低多边形** + **平面着色**（flatShading）
- **等距视角** + **轻微三维旋转**
- **赛博朋克色调** vs **田园假象**对比
- **故障艺术元素**（觉醒状态触发）

### 色彩方案
```javascript
// 表层世界（虚假和谐）
primary: '#f4e4c1'    // 暖米色
secondary: '#98b7ce'  // 柔和蓝
accent: '#e8a87c'     // 温暖橙

// 真相显现（冰冷真实）
primary: '#1a2332'    // 深蓝黑
secondary: '#00ffcc'  // 荧光青
accent: '#ff006e'     // 警示红
```

---

## 🤝 贡献指南

目前项目处于早期开发阶段，暂不接受外部PR。如有建议或发现bug，请通过Issue反馈。

---

## 📜 开源协议

本项目仅用于学习和技术研究，未确定最终开源协议。

参考的开源项目遵循各自的原始协议：
- voxel-tactics: [查看其LICENSE](https://github.com/Dankcode/voxel-tactics)
- threejs-multiplayer-starter: [查看其LICENSE](https://github.com/majidmanzarpour/vibe-coding-starter-pack-3d-multiplayer)
- three-low-poly: MIT License

---

## 📞 联系方式

项目维护者: [待补充]  
技术讨论: [待建立Discord/QQ群]

---

## 🗺️ 路线图

```
2026 Q4: Alpha 0.1 ✅ 基础框架搭建完成
2027 Q1: Alpha 0.5 🚧 核心玩法实现
2027 Q2: Beta 1.0  📋 完整内容和美术
2027 Q3: Release   🎯 公开测试版本
```

---

**注意**: 本项目为技术演示和学习项目，当前版本仅包含基础框架代码。完整游戏需要大量美术资产、音效和内容制作。
