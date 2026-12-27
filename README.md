<div align="center">

# WEAVEME · 织我

**从一句话到一套能继续编辑的衣服与首饰**

[在线使用](https://weaveme-studio.alightmoss65536.chatgpt.site/)　·　[下载本机服务完整版](https://github.com/lalalalaPXW/WEAVEME/releases/latest/download/WEAVEME-Full.zip)　·　[下载免安装版 ZIP](https://github.com/lalalalaPXW/WEAVEME/releases/latest/download/WEAVEME-Portable.zip)　·　[下载完整源码](https://github.com/lalalalaPXW/WEAVEME/archive/refs/heads/main.zip)　·　[全部版本](https://github.com/lalalalaPXW/WEAVEME/releases)

<img src="public/photos/0.png" alt="织我首页造型" width="30%"> <img src="public/photos/pet.png" alt="小梭" width="26%"> <img src="public/photos/2.png" alt="织我轮播造型" width="30%">

首页可直接打开小梭、浏览灵感选集和进入工作台。[试色与配色分享](https://lalalalapxw.github.io/WEAVEME/play.html) 仍可单独使用。

</div>

## 直接使用

| 入口 | 打开方式 |
| --- | --- |
| [网页版](https://weaveme-studio.alightmoss65536.chatgpt.site/) | 直接打开，支持手机与电脑，无需登录。也可打开 [GitHub Pages](https://lalalalapxw.github.io/WEAVEME/) |
| [免安装工作室](https://github.com/lalalalaPXW/WEAVEME/releases/latest/download/WEAVEME-Portable.zip) | 解压 ZIP，双击 **WEAVEME.html**。无需安装 Node.js 或 Python。推荐桌面 Edge 或 Chrome |
| [本机服务完整版](https://github.com/lalalalaPXW/WEAVEME/releases/latest/download/WEAVEME-Full.zip) | Windows 完整解压后双击 **Start-WEAVEME.cmd**，含工作区和 Python 服务。需 Node.js 24 和 Python 3.12。[配置说明](LOCAL-STUDIO.md) |
| [源代码](https://github.com/lalalalaPXW/WEAVEME/archive/refs/heads/main.zip) | 含设计工作室、访客前端、本地同步服务、AI 与 Blender 接口、测试和打包工具。下方有运行步骤 |

**进入工作台**　打开链接后点「开始创作」或「进入工作台」。点线轴形象打开小梭，桌面端右键可以点播六种动作。进入后可使用自由剪裁、手动立裁、首饰工坊、图层、试穿与导出工具。浏览器可生成 Blender 使用的 GLB 文件。Cycles 渲染与本机模型需要本机服务。

**使用云端千问**　打开小梭，点「云端千问」，选择设计问答、服装起稿、新建首饰、修改首饰或调整叠层。输入要求并同意本次发送，生成的设计可先预览再确认。每次只发送输入文字和任务需要的选中参数，不上传照片、存档或笔记。各入口共用服务额度，用完可继续使用浏览器工具。免安装版可通过 WEAVEME-Online.url 打开联网入口。

**第一次试用**　点「试做衣饰套装」，切换「看服装」和「看耳坠」。接着输入下面这句话，点「追加预览」。

> 右侧披肩流苏改成酒红色；路径4连接杆半径0.85

点「确认提交」把衣服和耳坠一起写进工程。可以一次撤销，或进入「版型 → 手动立裁」调整披肩，再去首饰工坊编辑链条。关闭页面前用「导出 → 导出工程」下载可编辑的 `.weaveme` 文件。

[雾织披肩工程](deliverables/雾织套装/雾织披肩.weaveme) · [绛穗右披工程](deliverables/雾织套装/绛穗右披.weaveme) · [免安装版使用说明](QUICKSTART.md)

## 功能

- **服装**　绘制轮廓、拆分裁片、拼装缝合、叠层、混纱穗、披肩、面料和配色。
- **首饰**　绘制路径与截面，调整挂接端、连接杆、活动链节、戒圈和镶石。
- **试穿**　用自己的照片、视频或主动授权的相机预览。设备不支持 WebGL 时可用二维预览。相机建议使用 HTTPS 页面。
- **小梭**　网页与官方本机服务完整版提供「云端千问」，浏览器也可按规则起稿和试配。Qwen3、照片生成与 Blender 渲染需要单独配置本机服务。公开网页使用浏览器计算与存储，账号同步需要本机工作区。
- **工程**　浏览器本地存储、导入导出、撤销重做和可选的本地工作区。模拟结果仅供设计参考，生产前需复核尺寸与工艺。

## 克隆并运行

使用 Node.js 24 和 npm。以下命令打开完整设计工作室。

```sh
git clone https://github.com/lalalalaPXW/WEAVEME.git
cd WEAVEME
npm ci
npm run dev -- --host 127.0.0.1 --open
```

| 用途 | 命令 |
| --- | --- |
| 构建工作室并启动本地同步服务 | `npm run build` 然后 `npm run serve`，打开 http://127.0.0.1:7835/ |
| 构建单文件工作室 | `npm run offline`，产物为 `deliverables/WEAVEME-工作室-v5.html` |
| 生成免安装 ZIP | `npm run portable`，另需 Python 3.11+ |
| 构建网页版工作台 | `npm run build:pages`，只发布 `docs/` 目录。可用 `npm run preview` 检查 |
| 构建带服务接口的访客版 | `npm run build:demo`，产物为 `dist-demo/`，使用 `python reconstruction/demo.py` 启动 |
| 验证前端、工作区和千问服务 | `npm run check` |

自行构建时云端连接默认关闭，开启方法见[小梭的可选访客接口](DEVELOPMENT.md#小梭的可选访客接口)。

[开发与服务说明](DEVELOPMENT.md) · [工作区说明](server/PREVIEW.md) · [源码结构](#源码结构)

## 源码结构

| 目录 | 内容 |
| --- | --- |
| [src](src) | React 工作室、访客入口、设计引擎、数据结构和导入导出 |
| [server](server) | 本机工作区、版本管理、访问控制和 SQLite 存储 |
| [reconstruction](reconstruction) | Python 服务、模型适配、工具调用、图像处理与 Blender 渲染 |
| [tests](tests) 和 [scripts](scripts) | 单元测试、交互回归、构建和打包 |
| [public](public) 和 [vendor](vendor) | 运行资源、浏览器视觉组件、上游适配与模型几何 |
| [docs](docs) | 可直接托管的展示页与工作台 |

## 依赖与使用范围

[第三方软件说明](deliverables/第三方软件说明.txt) · [许可证及署名](docs/notices/) · [首饰模型对应的 OBJ 源文件和转换脚本](deliverables/Jewelry-3D-configurator-source.zip)

各上游组件及模型保留相应许可。个人工程、开发机照片、私有配置、数据库、第三方服务密钥和服务器推理权重不随仓库分发。公开版包含小梭、8 张轮播图、36 张灵感图和一张内置试穿样片。可在试穿时选择自己的素材。
