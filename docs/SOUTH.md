# 第二章《南岸》

周五的货车在 21:06 签收。六分钟后，本站下令撤单。周日清晨，报务员玛拉带着刘老师交给她的药上了栈桥。交班亭有人见过刘建平。

![绞盘与渡台](south/boat.webp)

## 怎么玩

第一章带回交接单原件或向学校发报，结算页和主菜单就会出现「前往南岸」。两项都做到，七号门和交班亭各给一次短暂的绿灯。拿到其中一份也能走完。读档时，旧证据册若没有玛拉的去向，开场会避开这个细节。

- 按住 A、D 或左右方向键走，快到金边时按空格跳，触屏可同时按住方向和点跳跃。跳跃指令能提前 120 毫秒输入，离开边缘后约 100 毫秒内还能起跳。
- 巡灯扫到时松开方向。红条退下后等光移开再走。被发现或落水，就近回到安全处。
- 到七号门按 E 收底联，沿铜线找绞盘。渡台靠岸时亮绿灯，走上去即可。离岸后护栏挡住误走，靠岸有铃声。
- 核对时间，记住护士的分机，去东边医务室。方向键选项，E 确认。触屏直接点按钮。按 J 查看随身记录，Esc 暂停。第二章没有倒计时。

<img src="south/edge.webp" width="30%" alt="断口起跳">　<img src="south/lamp.webp" width="30%" alt="停步躲灯">　<img src="south/shift.webp" width="30%" alt="交班记录">

## 存档与回归

继续沿用 `eev.nightShift.book.v1`。每办完一处手续保存一次。重玩第一章时保留南岸未完成的行程与证据，重置第二章后则使用最近成功送回的材料。两个回音各有一位记录，收进证据册。按章节顺序结案，重复结案不会解锁无限模式。

`npm test` 覆盖三种材料组合在 30、60、120 Hz 下的完整路线，以及摔落、暴露、接线错误、存档迁移和章节顺序。另用 Playwright 在隔离的 Chromium 配置中装入旧记录，推进浏览器帧时钟，保留实际渲染和界面事件。在 1280 × 720 操作键盘，在 390 × 844 使用指针按住方向并用触控点按其他控件，各走一条结局。该测试不测帧率，也不能替代实体手机。

```sh
npm run build
npm run preview -- --host 127.0.0.1 --port 4253
# 另开终端，可通过 CHROME 指定浏览器路径
python tools/chapter-check.py http://127.0.0.1:4253/ .sim/chapter
python tools/south-check.py http://127.0.0.1:4253/ .sim/south
```

## 绘制

[远岸原画](../src/art/plates/shore.webp)用 OpenAI 内置 imagegen 生成，转为 2061 × 763 的 WebP。水光单独取样两组相交的波列。近景由三维网格构成，树枝、草根各有位置和风压延迟。落地时扰动附近的草。减少动态效果时停用风、落叶漂移与水波，保留需要玩家判断的巡灯、平台和动作。风场的代码和许可见[制作与授权](../CREDITS.md)。

<details><summary>生成远岸时使用的完整提示词</summary>

```text
Use case: stylized-concept. A finished panoramic, very wide 2.7:1 LANDSCAPE background plate for an original hand-painted side-scrolling narrative game. Entire image shows the FAR bank of a wide river before sunrise in the mountains of 1940s southern China. Straight-on elevation looking across the width of river at the opposite shore, horizontal shoreline at 56% from top. No near shore, no foreground objects. Across the skyline: steep, dark indigo layered gorges and ancient river town with hundreds of tiny warm windows, cables spanning above a high narrow iron railway viaduct emerging from a tunnel on the left. A small steam train high up with trailing smoke. A solitary wildly tall old octagonal industrial watchtower on the far shore a little right of center, circular glowing brass clock face. Far to the right, a shipyard with silhouettes of cargo cranes. A pale enormous apricot dawn sun breaking through folds of the turbulent luminous turquoise and violet clouds behind the tower, shafts of light, swallows like ink marks, mist drifting through rooftops. Bottom 44% exclusively uninterrupted open teal river with painterly broken streaks of golden reflections. Sophisticated lyrical atmosphere, thrilling sense of scale. Authentic expressive oil-gouache on board illustration, decisive rich layered dry-brush shapes, impasto, palette knife texture, glowing mist catching peach morning backlight. Strong beautiful silhouettes with warm red accents against petrol blue, emerald and deep blue ink. Wide cinematic view. No text, no UI, no frame, no borders, no characters, no close boats or platforms, no vegetation foreground, no modern buildings.
```

</details>
