# 城境 · CITYGEN

输入一个种子，从河岸一路飞到市中心。城市几何、灯光与交通都在浏览器内生成。需要现代浏览器和 WebGL 2。

![滨江新城的傍晚](media/01-river.jpg)

## 立即游玩

打开就能飞，不用下载：**https://quill7777777.github.io/citygen/**

换个种子就是一座新城，分享链接里带着种子，别人打开是同一座。想离线玩再下载 ZIP 解压开 `index.html`（浏览器拦本地文件时，在解压目录跑 `python3 -m http.server 4173 --bind 127.0.0.1`，再访问 <http://127.0.0.1:4173/>）。发布包已内置 Three.js，无须联网下载脚本。网页没有账户、分析脚本、外部字体或后端 API。分享链接会公开种子内容，种子请用非敏感文字。

- 在左上输入种子并按回车，或点骰子换种子。预设会载入固定种子与整套参数，种子画廊是一键打开的精选种子。密度表示地块上的建造概率。规模以单边网格数表示。河宽降到 0 可关闭河流。限高控制楼体，屋顶设备、天线和地基另算。
- 环绕视角下，拖动旋转、滚轮缩放、右键拖动平移。触屏用单指转向、双指缩放平移。点罗盘朝北，点取景框复位。
- 飞行视角下，拖动转向，WASD 移动，Q 下降、E 上升，Shift 加速。手机使用方向键和右侧加减按钮。巡游中拖动可接管视角。
- 底栏滑动时间，点云雾图标切换浓雾，点云雨图标切换雨效（链接带 `rain=1` 可分享雨天）。相机按钮保存无界面的 PNG。手机默认收起编辑面板，点左上角的面板图标展开。
- 在 HTTPS 网站点击分享复制完整链接。若剪贴板不可用，弹窗中可手动复制。在本地文件模式下弹窗只显示查询串，粘到已部署的网址后即可。网址包含预设、种子、七项滑杆和浓雾开关。相机位置与行车进度不随链接保存。

[演示 GIF](media/demo.gif) · [山城](media/02-mountains.jpg) · [平原网格](media/03-grid.jpg) · [老城肌理](media/04-old.jpg) · [夜间滨江](media/05-night.jpg) · [移动布局](media/06-mobile.jpg) · [验收和性能报告](REPORT.md)

## 种子画廊

不想随机就从这六座开始，点开就是同一座城，链接可以直接转给别人：

| 名字 | 种子 | 打开 |
| --- | --- | --- |
| 夜航滨江 | `MIST-0707` | [21:30 · 浓雾](https://quill7777777.github.io/citygen/?p=0&seed=MIST-0707&time=21.5&fog=1) |
| 日出山城 | `DAWN-0512` | [06:30](https://quill7777777.github.io/citygen/?p=1&seed=DAWN-0512&time=6.5) |
| 霓虹网格 | `NEON-2087` | [22:00](https://quill7777777.github.io/citygen/?p=2&seed=NEON-2087&time=22) |
| 砖巷黄昏 | `LANE-1908` | [17:48](https://quill7777777.github.io/citygen/?p=3&seed=LANE-1908&time=17.8) |
| 江风新城 | `BREEZE-2026` | [10:00](https://quill7777777.github.io/citygen/?p=0&seed=BREEZE-2026&time=10) |
| 云上老城 | `CLOUD-1314` | [07:12 · 浓雾](https://quill7777777.github.io/citygen/?p=3&seed=CLOUD-1314&time=7.2&fog=1) |

页面左上「种子画廊」里也能一键打开。刷到好看的种子，点分享把链接发出来就行。

## What's new

- 2026-12-26：雨效上线，底栏一键开关，下雨时天色压灰、雨丝带深度遮挡，链接带 `rain=1` 分享同一场雨。

- 2026-12-19：种子画廊上线，六颗精选种子一键直达（面板 + 上表），当前种子会高亮。

## 部署

将解压目录作为静态站点根目录，保留相对路径。运行文件为 `index.html`、`city.js`、`style.css`、`mark.svg` 和 `scenes/`。请保留 `vendor/` 下的许可。截图、文档、源码和测试不参与页面加载。

- GitHub Pages 可把上述内容放到发布分支根目录，在仓库的 Pages 设置选择该分支与根目录。项目子路径可用。
- Cloudflare Pages 可直接上传静态目录。用仓库集成时选择无框架，跳过构建，输出目录设为包含 index.html 的目录。包内已提供构建结果。

## 源码与复测

`node tests/check.js` 只用 Node 内置模块，直接检查四个预设。浏览器帧率复测需要本地静态服务和 Playwright，详见 [REPORT.md](REPORT.md)。

若修改 JS 源码，执行 `npm install` 和 `npm run build` 重建 `city.js`。Three.js 0.170.0 使用 MIT 许可，构建工具为 esbuild 0.28.2。图标来自 Lucide Static 1.94.0，内联于 icons.js，版权声明见 vendor。预设缩略图由程序自身渲染。

| 文件 | 内容 |
| --- | --- |
| city-core.js | 字符串散列、种子 PRNG、二维梯度 Perlin、河谷、图、街区和地块。无 DOM 或 Three.js 依赖 |
| world.js | 道路、桥、绿地、地基、楼体与设备的网格和实例批次 |
| shaders.js | 太阳、天空、雾、阴影、窗格与水面反射着色 |
| renderer.js | 摄像机、反射与阴影通道、颜色和深度复用、图上车流 |
| software.js | 软件 WebGL 环境下的运动降档与遮挡计算 |
| app.js | 交互、地址栏状态、触摸、截图与统计 |
