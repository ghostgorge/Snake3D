# 立方之蛇 · 网页版

蛇在立方体的六个表面上爬行。吃满一个面的果实就点亮它，六面全亮就通过这一层。攒够三格能量可以“穿心”，从立方体正对面钻出来。

**直接玩**：用浏览器打开 `dist/index.html`，不需要安装，也不需要联网。

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 转向 | 方向键 / WASD | 滑动，手指不用抬起 |
| 穿心 | 空格 | 轻点 |
| 暂停 | P / Esc | 右上角按钮 |
| 重开 / 静音 | R / M | 暂停菜单 |

## 开发

```bash
npm install
npm run dev       # 本地预览 http://localhost:5173
npm run build     # 打包成单个文件 dist/index.html
npm test          # 规则与拓扑的单元测试
npm run balance   # 让机器人试玩，统计各层通关率和时长
npm run e2e       # 真实键盘和触屏测试，需要另装 Playwright 和 Chromium
```

| 文件 | 内容 |
| --- | --- |
| `src/topo.js` | 立方体表面的拓扑：相邻格、跨棱边、穿心 |
| `src/worlds.js` | 六个世界的参数、配色和符文，**调难度改这里** |
| `src/sim.js` | 全部规则，不依赖画面，只产出事件 |
| `src/stage.js` `snake3d.js` `art.js` | 镜头、方块、蛇、特效和皮肤 |
| `src/audio.js` | 实时合成的音乐和音效 |
| `src/ui.js` `share.js` `style.css` | 界面、结算和分享 |
| `src/main.js` | 流程、输入、存档 |

标题字体是子集。界面上用到新的标题字时，重新运行 `tools-subset.sh`。

第三方：Three.js（MIT）、ZCOOL QingKe HuangYou 和 Rubik 字体（SIL OFL 1.1，许可证见 `assets/`）。
