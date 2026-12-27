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

静态站可在子目录运行。相机预览建议使用 HTTPS 或本机回环地址。使用者选择「仅本机试配」即可在浏览器中按规则搭配。公开静态站默认不连接推理服务。

## 小梭的可选访客接口

网关固定使用北京地域的 `qwen4-max`，不会自动切换模型。仅使用赠送额度时，先在[免费额度页](https://bailian.console.aliyun.com/cn-beijing/costing-balance/free-quota)核对该型号的余量与有效期，开启「用完即停」并等待生效。为织我单独创建 API Key，在自定义权限中仅允许该型号。若无法确认保护已生效，请保持网关关闭。收到百炼的 `AllocationQuota.FreeTierOnly` 后，当前网关进程会停止后续推理请求。恢复前请重新确认额度和保护状态，再重启服务。

本机 Qwen3 与访客服务独立运行。默认构建保留「专业问答」和「设计工具」，不会连接访客的电脑。无需申请密钥即可在源码目录运行 `npm run test:ai`。测试用模拟响应覆盖问答、服装起稿、首饰新建和修改、叠层调整、限额及异常处理。

独立服务使用 Node.js 24 和项目锁定的 Zod。执行 `npm ci` 后运行 `npm run serve:ai`。进程只监听 `127.0.0.1:7836`。未配置时，访问 [服务状态](http://127.0.0.1:7836/ai/assistant/status) 应看到 `{"enabled":false}`。查询状态不会调用模型，也不能证明密钥有效。

| 配置位置 | 变量 | 用途 |
| --- | --- | --- |
| 网页和本机服务版构建 | `VITE_WEAVEME_AI_ORIGIN` | 独立服务的 HTTPS 来源，例如 `https://ai.example.com`。只填协议和主机，可含端口。留空隐藏云端入口 |
| 服务端 | `WEAVEME_SITE_ORIGIN` | 主网站的 HTTPS 来源，例如 `https://studio.example.com`，末尾不带斜杠 |
| 服务端 | `WEAVEME_AI_PAGES_ORIGIN` | 可选。额外允许一个完整的 GitHub Pages 来源，如 `https://owner.github.io`。同一来源下所有项目共用该权限 |
| 服务端 | `WEAVEME_AI_DESKTOP` | 仅设为 `1` 时额外允许 `http://127.0.0.1:7835`。不允许 file 页面和其他本机端口 |
| 服务端 | `DASHSCOPE_API_KEY` | 专用于访客服务的[百炼北京地域密钥](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope/)。只通过服务端密钥管理注入 |
| 服务端 | `WEAVEME_AI_WORKSPACE_ID` | 可选。使用[北京业务空间专属地址](https://help.aliyun.com/zh/model-studio/base-url)时，只填对应域名第一段的业务空间 ID，如 `ws-example123`。留空沿用北京共享地址，格式错误时网关关闭，不会自动切换地址 |
| 服务端 | `WEAVEME_AI_DAILY_LIMIT` | 全站每日最多发往模型的请求次数，按 UTC 计。仅接受 1 至 99999 的整数。缺省或 0 会关闭调用 |
| 服务端 | `WEAVEME_AI_ENABLED` | 仅在密钥、限额、网站来源均已配置且明确设为 `1` 时允许调用。默认关闭 |
| 服务端 | `WEAVEME_AI_DATA` | 持久化用量目录，默认 `.workspace-data/ai`，须放在静态站目录外 |
| 服务端 | `WEAVEME_AI_TRUST_PROXY` | 仅当可信反向代理会覆盖 `X-Real-IP` 时设为 `1`。默认按直连地址限流 |

使用 Node 服务对外提供接口时，配置 HTTPS 反向代理。仅转发 `/ai/assistant/status` 的 GET、`/ai/assistant` 的 POST 和两者的 OPTIONS，保留浏览器的 Origin 头。静态站以指定的接口来源运行 `npm run build:pages` 并发布 `docs/`。任何 `VITE_` 变量都可能出现在网页中，禁止填入密钥。

官方网页和本机服务完整版在构建时分别运行 `npm run build:pages` 和 `npm run full`，两次均指定同一个公开的 `VITE_WEAVEME_AI_ORIGIN`。本机服务版只在启动器默认地址显示该选项。压缩包还提供可独立运行的 `node build-server/start-ai.mjs` 和 Worker 构建产物，启动桌面工作室时不会启动独立网关。

也可以使用独立 Worker。运行 `npm run build:ai`，将 `build-server/ai-worker/index.js` 作为 Worker ES 模块入口，绑定名为 `DB` 的 D1 数据库，首次发布时应用同目录 `drizzle/` 中的 SQL 迁移。请保留后续部署所用的数据库。只在托管平台的密钥设置中配置 API Key，禁止把密钥放入构建环境或网页。

Worker 使用上表中的服务开关、网站来源、密钥、可选业务空间和每日限额。它还要求 `WEAVEME_AI_TOTAL_LIMIT` 为 1 至 99999 的累计请求上限，`WEAVEME_AI_STOP_AT` 为包含时区的截止时间。未配置、过期或数据库不可用时不调用模型。每日和累计次数由所有实例共用。单个实例内限制并发及短时请求频率。收到免费额度用完错误后数据库将记录停用状态，重新部署不会清空该状态。恢复前必须重新核验免费额度及用完即停开关。可在服务端关闭 `WEAVEME_AI_ENABLED` 并重新部署以暂停访客请求。

小梭只在访客打开「云端千问」时查询状态。每次发送都需要勾选同意。问题上限 800 字，修改首饰或叠层时附上选中对象的色号、适用的切形与默认调整选项。不会附带图片、笔记、历史对话或工程文件。网关使用 [千问工具调用](https://help.aliyun.com/zh/model-studio/qwen-function-calling)，只允许本次选择的操作。前端再次校验参数并预览，确认后一次提交。追加预览使用浏览器规则。

模型调用可能计费。单个网关最多同时处理 4 个请求，每个来源地址每分钟最多 6 次。SQLite 只记录每日总次数，发出前计数，失败不自动重试。日限额按同一数据库生效，无法直接限制账单金额。网站来源校验不能代替用户身份验证。公开启用前需另设服务商预算和防滥用措施。关闭开关并重启网关即可停止新调用。

在独立测试目录验证界面时，使用可解析 Playwright 模块且装有 Edge 的环境。将构建变量 `VITE_WEAVEME_AI_ORIGIN` 设为保留的测试来源 `https://ai.weaveme.example`，运行 `npm run build:pages` 和 `node scripts/check-ai-browser.cjs`。浏览器请求由本机测试拦截，模型返回值由测试生成。测试构建仅供本机验证。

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

- `npm run check` 依次执行静态检查、前端测试、工作区测试、访客接口测试和工作室构建。资源有限时可分别运行 `npm run lint`、`npm test -- --maxWorkers=3 --testTimeout=30000`、`npm run test:workspace`、`npm run test:ai`、`npm run build`。
- 准备 Python 依赖和材质环境后运行 `npm run test:python`。外部上游对照工程和可选视频模型缺失时，相关用例会跳过。
- 使用 Edge 验证单文件工作室时，先运行 `npm run offline`，再运行 `npm install --no-save --package-lock=false playwright` 和 `node scripts/check-ensemble.cjs`。也可以把解压得到的 `WEAVEME.html` 路径作为最后一个参数传入。
- 静态发布前运行 `npm run build:pages` 和 `node scripts/check-ensemble.cjs --pages`，从工作室首页检查小梭及其动作、衣饰套装、试穿样片、GLB 导出和旧配色链接。
- 核对访客服务包时，在 `npm run build:demo` 后依次执行 `python scripts/package-demo.py` 和 `python scripts/check-demo.py`。检查在临时目录和本机随机端口中进行。
- 发布前分别运行 `npm run full`、`npm run portable` 和 `python scripts/check-release.py`，核对两个下载包的版本、素材、服务代码与校验文件。
- 将本机服务版完整解压并启动，运行 `node scripts/check-ensemble.cjs --full` 核对真实服务下的小梭、服装与首饰联动、试穿、导出和重开。

[返回项目首页](README.md)
