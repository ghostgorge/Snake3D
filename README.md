# 立方之蛇 · Cube Serpent

蛇在立方体的六个表面上爬行的 3D 贪吃蛇。吃满一个面的果实就点亮它，六面全亮就通过这一层。攒够三格能量可以“穿心”，从立方体正对面钻出来，落地的震波还能震碎两格内的甲虫和毒菇。

## 直接玩

- **Windows**：双击 `CubeSerpent.exe`，不用安装，也不用联网。运行 `build_exe.bat` 可以自己打包一份，生成在 `release/`。（`Snake3D` 发布包里的同名文件是旧版。）
- **其他系统**：用浏览器打开 [`dist/index.html`](dist/index.html)。

exe 使用系统自带的 WebView2（Windows 11 和更新过的 Windows 10 都有）。没有的话会自动改用默认浏览器打开。窗口黑屏时，可以在命令行运行 `CubeSerpent.exe --browser` 强制用浏览器玩。存档在 `%LOCALAPPDATA%\CubeSerpent3`。

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 转向 | 方向键 / WASD | 滑动，手指不用抬起 |
| 穿心 | 空格 | 轻点 |
| 暂停 | P / Esc | 右上角按钮 |
| 重开 / 静音 | R / M | 暂停菜单 |
| 全屏 | F11 | 设置里切换 |

## 十二层世界

每一层只教一个新机关，第十二层之后进入轮回，随机叠加两种。

| 层 | 世界 | 新机关 |
| --- | --- | --- |
| 1 | 晨园 | 吃满果实，点亮六面 |
| 2 | 石阵 | 石头挡路 |
| 3 | 霜湖 | 冰面上转不了弯 |
| 4 | 虫谷 | 占一格的甲虫四处巡逻。围死它，或穿心震碎它 |
| 5 | 雷雨 | 天色时亮时暗。红圈预警后落雷，劈中身体会断尾 |
| 6 | 熔炉 | 地砖发亮后喷岩浆 |
| 7 | 菇林 | 毒菇让身体暴长，还会蔓延 |
| 8 | 机关城 | 传送带强制转向 |
| 9 | 灯市 | 影蛇抢果实 |
| 10 | 潮汐 | 涨潮淹没下半边，水里要憋气 |
| 11 | 虚空 | 身后的地砖会塌 |
| 12 | 魔方 | 整层转动 90°，用身体压住就转不了 |

道具：生命（最多三条）、无敌、蜕尾、幽身、时缓、磁石、双倍。开局带一条备用命，每日挑战和禅模式没有。

## 开发

需要 Node 20 以上；打包 exe 还需要 Go 1.26 以上。

```bash
npm install
npm run dev       # 本地预览 http://localhost:5173
npm run build     # 打包成单个文件 dist/index.html（加 `-- --unlock` 另出一份全部解锁的审阅版）
npm run exe       # 打包成 release/CubeSerpent.exe，任何系统都能编译
npm test          # 规则与拓扑的单元测试
npm run balance   # 让机器人试玩，统计各层通关率、失误率和死因（可加参数：局数 水平 层数）
npm run e2e       # 真实键盘和触屏测试，需要另装 Playwright 和 Chromium
```

Windows 上也可以直接双击 `build_exe.bat`。

| 文件 | 内容 |
| --- | --- |
| `src/topo.js` | 立方体表面的拓扑：相邻格、跨棱边、穿心 |
| `src/worlds.js` | 十二个世界的参数、配色和道具，**调难度改这里** |
| `src/sim.js` | 全部规则，不依赖画面，只产出事件 |
| `src/stage.js` `snake3d.js` `art.js` | 镜头、方块、蛇、特效和皮肤 |
| `src/audio.js` | 实时合成的音乐和音效 |
| `src/ui.js` `share.js` `style.css` | 界面、结算和分享 |
| `src/main.js` | 流程、输入、存档 |
| `desktop/` | Windows 外壳、图标和版本信息 |

标题字体是子集。界面上用到新的标题字时，重新运行 `tools-subset.sh`。版本号改 `package.json` 一处即可。

## 旧版

Python 版（v2，在立方体内部飞行）保留在 [`Snake3D` 标签](https://github.com/ghostgorge/Snake3D/tree/Snake3D)和对应的发布包里。

## 第三方

Three.js（MIT）、Wails（MIT）、ZCOOL QingKe HuangYou 和 Rubik 字体（SIL OFL 1.1，许可证见 `assets/`）。
