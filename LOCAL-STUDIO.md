# 织我 · 本机服务版

请将 WEAVEME-Full.zip 完整解压到可写文件夹。需要 Node.js 24 与 Python 3.12，工作室已编译好，无需运行 npm。

Windows 双击 Start-WEAVEME.cmd。macOS 或 Linux 在解压目录执行 `python3 reconstruction/launch.py`。启动器会打开 http://127.0.0.1:7835/ ，同时在本机 7834 端口启动 Python 服务。保留终端窗口，按 Ctrl+C 结束本次启动的服务。

从网页版迁移时，请先导出 .weaveme 工程，在本机工作室的「我的作品」中导入。此包附有两份衣饰套装样例。浏览器存档按地址隔离，工作区数据默认写入 .workspace-data，请备份后再换目录或更新版本。

同步空间、本地工程与浏览器设计工具可以直接使用。需要 Blender 渲染、Qwen3、AI 试穿等扩展功能时，请按 DEVELOPMENT.md 准备对应运行环境、依赖和获得使用权限的模型。包内包含服务代码与接口，没有附带模型权重或账号。仅启动本机服务不会自动安装模型。

[查看完整源码与开发说明](https://github.com/lalalalaPXW/WEAVEME)
