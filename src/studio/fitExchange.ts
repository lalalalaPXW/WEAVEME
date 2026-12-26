import {strToU8,zipSync} from 'fflate'
import {modelAdapters} from './modelAdapters'
import {download,decode} from './media'
import {surface,readImage,type Person,type Product,type Kind} from './TryImage'
import {fitFrame,fitCanvas,maskCanvas} from './fitFrame'
import {protect} from './TryDiffusion'

export function ootd(kind:Kind){
 return ['run_ootd.py','--model_path','person.png','--cloth_path','cloth.png','--model_type','dc','--category',
  kind==='upper'?'0':kind==='lower'?'1':'2','--scale','2.0','--sample','1']
}
const png=(c:HTMLCanvasElement)=>new Promise<Uint8Array>((resolve,reject)=>c.toBlob(b=>b?b.arrayBuffer().then(v=>resolve(new Uint8Array(v)),reject):reject(Error('PNG 编码失败'))))
export async function fitPack(person:Person,product:Product,mask:HTMLCanvasElement,kind:Kind,signal:AbortSignal){
 const {image}=product,cloth=surface(image.width,image.height)
 cloth.fillStyle='white';cloth.fillRect(0,0,image.width,image.height);cloth.drawImage(image,0,0)
 const [p,g,m,alpha]=await Promise.all([person.photo,cloth.canvas,mask,image].map(png))
 const args=ootd(kind)
 const {width,height}=person.photo,rect=fitFrame(width,height)
 const [aligned,alignedCloth,layer,binary]=await Promise.all([fitCanvas(person.photo),fitCanvas(cloth.canvas),maskCanvas(mask,false),maskCanvas(mask,true)].map(png))
 const files={...modelAdapters(false),'category.json':strToU8(JSON.stringify({kind})),'person.png':p,'cloth.png':g,'mask.png':m,'cutout.png':alpha,
  'prepared/person.png':aligned,'prepared/cloth.png':alignedCloth,'prepared/fitdit-alpha.png':layer,'prepared/idm-binary.png':binary,
  'prepared/frame.json':strToU8(JSON.stringify({width,height,rect})),
  'ootd-args.json':strToU8(JSON.stringify(args)),
  '使用说明.txt':strToU8([
   '含人物照片，请妥善保管。白色遮罩是待换装区。回传图请保留人物原比例和构图。',
   '建议通过 local_models.py 执行或仅做 --prepare 输入检查，详见模型选项。以导出时的原始遮罩为准。',
   '在已安装的 OOTDiffusion/run 中放入 person.png 和 cloth.png，运行 python '+args.join(' ')+'。它会重新推算遮罩。',
   'prepared 内为 768 × 1024 等比补边的照片、衣物、FitDiT 透明度图层与 IDM 二值遮罩。用该组图生成后，导回时选择补边构图。IDM 仅适用于上衣。浏览器与 Python 的缩放滤镜可能不同。',
   'IDM-VTON 的本机 Gradio 或 FitDiT 也可分别选择 person.png 和 cloth.png。遮罩为参考，未生成 DensePose。请核对对应权重与非商用限制。',
   'MagicClothing 的 cloth_path 可选 cloth.png，用于按衣物条件生成新图，不保证保留人物。',
   '如需独立物体重建，在配置好 InstantMesh 的目录中只放 cutout.png，运行 python run.py configs/instant-mesh-large.yaml cutout.png --no_rembg --export_texmap。单图背面仍为推测。',
   '本包不包含模型，不会自动运行推理。'
  ].join('\n'))}
 if(!signal.aborted)download(new Blob([new Uint8Array(zipSync(files,{level:0}))],{type:'application/zip'}),'试穿本地交换-含人物照片.zip')
}
export async function maskedReturn(file:File,person:Person,mask:HTMLCanvasElement,layout:'original'|'pad'|'stretch'='original'){
 const image=await readImage(file),{width:w,height:h}=person.photo
 if(layout!=='original'&&(image.width!==768||image.height!==1024))throw Error('补边或拉伸模式须导回 768 × 1024 原始输出')
 if(layout==='original'&&Math.abs(image.width*h/(image.height*w)-1)>.015)throw Error('回传图比例不符，请使用同一张照片的原构图')
 const area=surface(w,h),overlay=surface(w,h),out=surface(w,h)
 area.drawImage(mask,0,0)
 protect(area,person,true)
 const pixels=area.getImageData(0,0,w,h)
 for(let i=0;i<pixels.data.length;i+=4)pixels.data[i+3]=pixels.data[i]
 area.putImageData(pixels,0,0)
 if(layout==='pad'){
  const {x,y,width,height}=fitFrame(w,h)
  overlay.drawImage(image,x,y,width,height,0,0,w,h)
 }else overlay.drawImage(image,0,0,w,h)
 overlay.globalCompositeOperation='destination-in'
 overlay.drawImage(area.canvas,0,0)
 out.drawImage(person.photo,0,0);out.drawImage(overlay.canvas,0,0)
 const result=await decode(out.canvas.toDataURL())
 result.dataset.origin='import'
 return result
}
