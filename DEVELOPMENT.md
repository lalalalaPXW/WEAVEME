# WEAVEME 开发与运行

如果只想设计，下载 [免安装版](https://github.com/lalalalaPXW/WEAVEME/releases/latest/download/WEAVEME-Portable.zip)，解压后打开 `WEAVEME.html`。下面的命令适用于修改源码、运行测试和配置本地服务。请在含有 `package.json` 的目录中执行。

## 工作室

准备 Node.js 24 和 npm。首次安装使用锁文件。

```sh
npm ci
npm run dev -- --host 127.0.0.1 --open
```

开发模式提供本地编辑与预览。需要本机账号、同步和工程版本时，停止开发服务器，再运行下面的命令。

```sh
npm run build
npm run serve
```

用浏览器打开 http://127.0.0.1:7835/ 。数据目录、容量和反向代理设置见 [工作区说明](server/PREVIEW.md)。不同来源的浏览器存储相互独立。换地址或设备前请先导出 `.weaveme` 工程。

## 构建与发布

| 命令 | 产物和使用方式 |
| --- | --- |
| `npm run offline` | 在 `deliverables/` 生成单文件工作室，可以直接打开 |
| `npm run portable` | 生成 `WEAVEME-Portable.zip` 和校验文件，需 Python 3.11 或更新版本。压缩包附两个可编辑样例 |
| `npm run build:pages` | 更新 `docs/` 下的展示页与工作台。用 `npm run preview` 预览，发布时仅托管该目录，保留 `.nojekyll` |
| `npm run full` | 构建本机服务版 `WEAVEME-Full.zip`，预编译工作室与本机服务的使用方法见 [本机服务说明](LOCAL-STUDIO.md) |
| `npm run build:demo` | 生成 `dist-demo/`，供下方的访客服务使用 |

静态站可在子目录运行。相机预览建议使用 HTTPS 或本机回环地址。使用者选择「仅本机试配」即可在浏览器中按规则搭配。公开静态站不连接推理服务。

## 可选的 Python 服务

建议使用 Python 3.12。基础依赖安装到项目内的独立目录。

```sh
python -m pip install --target reconstruction/lib -r reconstruction/requirements.txt
```

本机工作室配套服务用 `python reconstruction/service.py` 启动，监听 `127.0.0.1:7834`。保持该端口仅限本机访问。运行工作室时另开终端保持此进程运行。模型推理需要各自的运行环境与权重，基础依赖只覆盖通用图像处理。

材质处理与部分测试会调用第二个 Python 环境。在 Windows PowerShell 中可以这样准备。

```powershell
python -m venv reconstruction/fit-env
.\reconstruction\fit-env\Scripts\python.exe -m pip install numpy==2.2.6 pillow==13.0.0 torch
```

Linux 下把解释器路径换为 `reconstruction/fit-env/bin/python`。已有环境可用 `WEAVEME_FIT_PYTHON` 指向解释器的绝对路径。Blender 渲染另需将 `WEAVEME_BPY_PYTHON` 指向可以导入 `bpy` 的 Python 解释器。Qwen3、视频分割、试穿等模块分别依赖对应模型。请按上游要求申请访问并自行配置，仓库不包含服务器模型权重或服务密钥。

如需访客服务，先运行 `npm run build:demo`，再运行 `python reconstruction/demo.py`，访问 http://127.0.0.1:7840/ 。未配置的模型会提示不可用。反向代理对外提供 HTTPS 时，设置 `WEAVEME_DEMO_ORIGIN` 为网站的 HTTPS 来源，含协议和主机名，末尾不带斜杠。服务端凭据保留在进程环境中。

## 回归与验收

- `npm run check` 依次执行静态检查、前端测试、工作区测试和工作室构建。资源有限时可分别运行 `npm run lint`、`npm test -- --maxWorkers=3 --testTimeout=30000`、`npm run test:workspace`、`npm run build`。
- 准备 Python 依赖和材质环境后运行 `npm run test:python`。外部上游对照工程和可选视频模型缺失时，相关用例会跳过。
- 使用 Edge 验证单文件工作室时，先运行 `npm run offline`，再运行 `npm install --no-save --package-lock=false playwright` 和 `node scripts/check-ensemble.cjs`。也可以把解压得到的 `WEAVEME.html` 路径作为最后一个参数传入。
- 静态发布前运行 `npm run build:pages` 和 `node scripts/check-ensemble.cjs --pages`，从工作室首页检查小梭及其动作、衣饰套装、试穿样片、GLB 导出和旧配色链接。
- 核对访客服务包时，在 `npm run build:demo` 后依次执行 `python scripts/package-demo.py` 和 `python scripts/check-demo.py`。检查在临时目录和本机随机端口中进行。
- 发布前分别运行 `npm run full`、`npm run portable` 和 `python scripts/check-release.py`，核对两个下载包的版本、素材、服务代码与校验文件。
- 将本机服务版完整解压并启动，运行 `node scripts/check-ensemble.cjs --full` 核对真实服务下的小梭、服装与首饰联动、试穿、导出和重开。

[返回项目首页](README.md)
