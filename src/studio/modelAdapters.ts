import {strToU8} from 'fflate'
import program from '../../vendor/bridges/local_models.py?raw'
import license from '../../deliverables/Trellis-LICENSE.txt?raw'
export function modelAdapters(cloth:boolean){
 const choices=cloth?'matfuse / fabric-texture / fabric-print':'ootd / fitdit / idm-vton / magic / kolors / instantmesh / trellis / trellis2'
 const text=[
  '批量准备全部适用输入可在解压目录执行 python local_models.py all --prepare。查看 prepared-all/manifest.json 核对逐项结果。仅本机处理，未执行推理，不会覆盖已有结果。缺少依赖时跳过对应项。',
  '运行 python local_models.py all --doctor 查看当前 Python 缺少的依赖与需要另行核实的权重、设备和服务。此检查不会启动模型。',
  '已有本机结果时执行 python local_models.py all --collect 一次整理到 reviewed，清单中会列出不合格的输入。已有同名目录时停止。此操作不联网，不调用模型。',
  ...(cloth?['把与 prepared/flux.png 等大的扩边结果存为 result-flux/result.png。整理时按原遮罩恢复受保护的布样。']: [
   '把 FitDiT、IDM-VTON、OOTDiffusion 的原构图结果分别放在 result-fitdit、result-idm-vton、result-ootd 目录中，文件名用 result.png。也可使用对应补边输入产生的 768 × 1024 结果。整理后选择原构图，一次选中多张导回试穿对比。',
   'Kolors 灵感图放在 result-kolors/result.png。TRELLIS.2 放在 result-trellis2/object.glb。只整理内嵌资源的 GLB 文件，检查基本封装，不检查网格质量。灵感图和模型文件请分别使用相应的图片和模型入口。'
  ]),
  '可选本地适配脚本 · '+choices,
  '只在你已安装并信任的上游项目环境内使用。选项对应不同项目，依赖和权重不共用。未附权重。独立脚本与工作室内置的推理入口各自运行。',
  '解压后，在上游仓库目录运行 python 路径/local_models.py '+(cloth?'matfuse':'ootd')+' 检查参数。默认不会执行推理。',
  '确认硬件、许可证和依赖后添加 --run 运行。除 ootd、idm-vton、kolors 与 instantmesh 外还需 --weights 指向本地权重目录或文件。',
  'OOTDiffusion 在 run 目录运行。其他工具如要求导入包，请在对应环境安装。上游程序可能联网下载缺失组件，使用前核对配置。',
  ...(!cloth?[
   '只准备输入可在解压目录中运行 python local_models.py fitdit --prepare。可改为 ootd、idm-vton、kolors、magic、trellis2，需 Pillow，magic 与 trellis2 另需 numpy，边缘图另需 numpy 与 OpenCV。不加载模型，不联网。每次创建独立的 prepared-模型名 目录，不覆盖已有结果。',
   'magic 输出 384×512 服装与 NCHW 浮点数组。trellis2 取透明底裁图的前景居中，黑底预乘，不进行自动抠图。',
   'OOTDiffusion 使用补边后的输入，输出照片会按原取景恢复到 result-ootd/result.png。保留 images_output 原结果，已有同名文件时停止。',
   'FitDiT 在项目根目录使用 fitdit 模式，读取自定义遮罩，直接调用生成器，不启动分享服务。',
   'IDM-VTON 仅上衣。先自行启动可信本机 gradio_demo/app.py，安装匹配的 gradio_client，确认服务端口后用 idm-vton --idm-local-port 端口号 --prompt "服装英文描述" --run。仅向本机此端口提交人物、遮罩和衣服。请妥善清理其缓存及 result-idm-vton 临时照片。',
   'magic 在 MagicClothing 根目录用服装引导生成，kolors 在 Kolors 根目录用 Canny 边缘和 --prompt 改款。这两项仅取 cloth.png，属于灵感图生成，不能当作保留本人的试穿。'
  ]:['在解压目录中运行 python local_models.py fabric-texture --prepare 或将模式换为 fabric-print，使用 Pillow 生成 256×256 输入布块。仅本地预处理。']),
  '试穿模型需要人物照片，物体重建仅取 cutout.png，布样模型仅取 reference.png。不同模型的输入不能混用。'
 ]
 return {'local_models.py':strToU8(program),'Trellis-LICENSE.txt':strToU8(license),'模型选项.txt':strToU8(text.join('\n'))}
}
