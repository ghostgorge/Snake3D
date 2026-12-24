# 立方之蛇 · Cube Serpent

蛇在立方体的六个表面上爬行的 3D 贪吃蛇。吃满一个面的果实就点亮它，六面全亮就通过这一层。攒够三格能量可以“穿心”，从立方体正对面钻出来。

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

## 开发

需要 Node 20 以上；打包 exe 还需要 Go 1.26 以上。

```bash
npm install
npm run dev       # 本地预览 http://localhost:5173
npm run build     # 打包成单个文件 dist/index.html
npm run exe       # 打包成 release/CubeSerpent.exe，任何系统都能编译
npm test          # 规则与拓扑的单元测试
npm run balance   # 让机器人试玩，统计各层通关率和时长
npm run e2e       # 真实键盘和触屏测试，需要另装 Playwright 和 Chromium
```

Windows 上也可以直接双击 `build_exe.bat`。

| 文件 | 内容 |
| --- | --- |
| `src/topo.js` | 立方体表面的拓扑：相邻格、跨棱边、穿心 |
| `src/worlds.js` | 六个世界的参数、配色和符文，**调难度改这里** |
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
