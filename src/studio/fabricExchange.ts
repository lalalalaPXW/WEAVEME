import {strToU8,zipSync} from 'fflate'
import {expandFrame,type Edge} from '../../vendor/bridges/expand'
import {modelAdapters} from './modelAdapters'
import {padRule,paddedCloth} from './padFabric'
import {download} from './media'

export function graphs(edge:Edge,percent:number,w:number,h:number){
 const image=['1',0],load={class_type:'LoadImage',inputs:{image:'reference.png'}}
 const {pad}=padRule(w,h,edge,percent)
 const output=(from:number,name:string)=>({class_type:'SaveImage',inputs:{images:[String(from),0],filename_prefix:'WEAVEME/'+name}})
 const save={3:output(2,'cloth'),4:{class_type:'MaskToImage',inputs:{mask:['2',1]}},5:output(4,'mask')}
 const inputs={image,left:0,right:0,top:0,bottom:0,feathering:12,[edge]:pad}
 const core={1:load,2:{class_type:'ImagePadForOutpaint',inputs},...save}
 const expand={1:load,2:{class_type:'ImageExpandNoiser',inputs:{image,expand_options:['6',0],percentage:percent/100}},
  ...save,6:{class_type:'ImageExpandOption',inputs:{mode:'outside',direction:edge}}}
 const horizontal=['left','right'].includes(edge)
 const diffusers={1:load,2:{class_type:'PadImageForDiffusersOutpaint',inputs:{
  image,width:w+(horizontal?pad:0),height:h+(horizontal?0:pad),
  alignment:({left:'Right',right:'Left',top:'Bottom',bottom:'Top'})[edge],resize_image:'Full',
  custom_resize_image_percentage:100,mask_overlap_percentage:5,overlap_left:true,overlap_right:true,overlap_top:true,overlap_bottom:true
 }},...save}
 // The Flux node floors both dimensions to multiples of 16. Pad outside
 // the source before inference so that no original pixels are cropped.
 const fluxInputs={...inputs,[edge]:pad+(16-((horizontal?w:h)+pad)%16)%16}
 if(horizontal)fluxInputs.bottom=(16-h%16)%16
 else fluxInputs.right=(16-w%16)%16
 const flux={1:load,2:{...core[2],inputs:fluxInputs},3:{class_type:'FluxInpainting',inputs:{
   prompt:'Continue the weave and print seamlessly. Flat textile swatch, even illumination.',
   image:['2',0],mask:['2',1],num_inference_steps:30,cached:false,guidance_scale:20
 }},4:output(3,'filled')}
 return {core,expand,diffusers,flux}
}
function png(canvas:HTMLCanvasElement){
 return new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(b=>b?b.arrayBuffer().then(v=>resolve(new Uint8Array(v)),reject):reject(Error('无法读取布样'))))
}
export async function fabricPack(canvas:HTMLCanvasElement,edge:Edge,percent:number){
 const {width:w,height:h}=canvas,{dx,dy,startX,startY,w:sw,h:sh}=expandFrame(w,h,edge,percent)
 const create=()=>{
  const obj=document.createElement('canvas');obj.width=w;obj.height=h
  return obj.getContext('2d')!
 }
 const mask=create(),shift=create()
 mask.fillStyle='white';mask.fillRect(0,0,w,h)
 mask.fillStyle='black';mask.fillRect(startX,startY,sw,sh)
 shift.fillStyle='#808080';shift.fillRect(0,0,w,h)
 shift.drawImage(canvas,dx,dy)
 const [a,b,c]=await Promise.all([png(canvas),png(mask.canvas),png(shift.canvas)])
 const files:Record<string,Uint8Array>={...modelAdapters(true),'reference.png':a,'mask.png':b,'shift.png':c}
 const plans=graphs(edge,percent,w,h)
 for(const [name,frame] of Object.entries(paddedCloth(canvas,edge,percent,plans.flux[2].inputs)))files['prepared/'+name+'.png']=await png(frame)
 for(const [key,graph] of Object.entries(plans))files[key+'.api.json']=strToU8(JSON.stringify(graph,null,2))
 files['使用说明.txt']=strToU8([
 'prepared 目录内已在本机完成 Core 与 Diffusers 扩边、对应遮罩、control 条件图以及宽高补齐至 16 倍数的 Flux 输入和遮罩。白色为待修补，未执行生成。',
 '仅导出选区平铺图。shift 与 mask 等宽，白色为待补区域，保留区向反方向平移，边界会裁去。',
 'ComfyUI 本机 API 图。将 reference.png 放入 input 文件夹，按需选择单个 JSON 作为 prompt 对象。',
 'core 扩大画布并保存遮罩。expand 需 comfyui-image-expand-nodes，同尺寸平移补噪。diffusers 需 ComfyUI-DiffusersImageOutpaint，仅做预处理。',
 'flux 需 ComfyUI-Flux-Inpainting、对应模型及显存，执行可能另行下载权重，使用前核对许可。织我不启动推理。',
 '可选 MatFuse，在已配置的仓库下用 reference.png 运行 python src/scripts/run_diffusers_inference.py --model_path ckpt_pruned --image reference.png --output_dir results',
 'fabric-diffusion 可把 reference.png 放入 samples，运行 python inference_texture.py --texture_checkpoint Yuanhao-Harry-Wang/fabric-diffusion-texture --src_dir samples --save_dir outputs/texture --n_samples 1。图案归一化则运行 python inference_print.py --print_checkpoint Yuanhao-Harry-Wang/fabric-diffusion-print --src_dir samples --save_dir outputs/print --n_samples 1。需另备模型与推理设备。',
 'MatFuse 同编号贴图或 fabric-diffusion 单张 *_gen_0.png 可从照片转面料的导回贴图直接应用。'
 ].join('\n'))
 download(new Blob([new Uint8Array(zipSync(files))],{type:'application/zip'}),'布样与遮罩-ComfyUI.zip')
}
