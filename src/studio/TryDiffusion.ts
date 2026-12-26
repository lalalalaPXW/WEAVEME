import {workstation} from '../guest'
import {guest,inference} from '../guest'
import {surface,type Person,type Product,type Kind} from './TryImage'
import {decode,dataURL} from './media'

// The client selects the editable area. Keep the face, hair and visible hands
// outside both the diffusion mask and the final blending margin.
export function tryMask(person:Person,layer:HTMLCanvasElement,kind:Kind,style:FitStyle){
 const {photo,landmarks:j}=person,w=photo.width,h=photo.height
 const sy=(j[11].y+j[12].y)*h/2,span=Math.abs(j[11].x-j[12].x)*w
 const hy=Math.min(j[23].visibility,j[24].visibility)<.32?sy+1.45*span:(j[23].y+j[24].y)*h/2
 const fitted=kind==='upper'&&style!=='detail'&&person.body
 const y=kind==='lower'?hy-span*.2:sy-span*(fitted?.46:.38)
 const bottom=kind==='upper'?hy+span*.15:h
 const cloth=surface(w,h)
 cloth.save();cloth.beginPath();cloth.rect(0,y,w,bottom-y);cloth.clip()
 cloth.drawImage(person.clothes,0,0);cloth.restore()
 cloth.drawImage(layer,0,0)
 // Avoid widening both shoulders or painting over gaps between arms and waist.
 if(fitted){
  cloth.globalCompositeOperation='destination-in'
  cloth.drawImage(fitted,0,0)
  cloth.globalCompositeOperation='source-over'
 }
 const area=surface(w,h)
 area.fillStyle='#000';area.fillRect(0,0,w,h)
 const a=cloth.getImageData(0,0,w,h)
 for(let i=0;i<a.data.length;i+=4)a.data[i]=a.data[i+1]=a.data[i+2]=255
 cloth.putImageData(a,0,0)
 area.filter='blur('+Math.max(2,span*(fitted?.035:.048))+'px)';area.drawImage(cloth.canvas,0,0)
 area.filter='none'
 const bin=area.getImageData(0,0,w,h)
 for(let i=0;i<bin.data.length;i+=4)bin.data[i]=bin.data[i+1]=bin.data[i+2]=bin.data[i]>32?255:0
 // Keep only mask islands touching the projected garment; do not inpaint
 // bystanders or detached clothing-like patches in the background.
 const alpha=layer.getContext('2d')!.getImageData(0,0,w,h).data
 const queue=new Int32Array(w*h),visited=new Uint8Array(w*h)
 let head=0,end=0
 const add=(i:number)=>{
  if(visited[i]||!bin.data[i*4])return
  visited[i]=1;queue[end++]=i
 }
 for(let i=0;i<w*h;i++)if(alpha[4*i+3]>128)add(i)
 while(head<end){
  const i=queue[head++]
  if(i%w)add(i-1)
  if(i%w!==w-1)add(i+1)
  if(i>=w)add(i-w)
  if(i+w<visited.length)add(i+w)
 }
 for(let i=0;i<visited.length;i++)if(!visited[i])bin.data[4*i]=bin.data[4*i+1]=bin.data[4*i+2]=0
 area.putImageData(bin,0,0)
 protect(area,person,!!fitted)
 return area.canvas
}
export function protect(ctx:CanvasRenderingContext2D,person:Person,fitted:boolean){
 const {photo:{width:w,height:h},landmarks:j}=person
 const sy=(j[11].y+j[12].y)*h/2,span=Math.abs(j[11].x-j[12].x)*w
 ctx.fillStyle='#000'
 ctx.fillRect(0,0,w,Math.max(0,sy-(fitted?.46:.38)*span))
 ctx.drawImage(person.mask,0,0)
}
// Trim isolated segmentation pixels before fitting the single-person pose chart.
export function poseBounds(rgba:Uint8ClampedArray,w:number,h:number){
 const xs=new Uint32Array(w),ys=new Uint32Array(h)
 let count=0
 for(let i=0;i<w*h;i++)if(rgba[4*i+3]>127){xs[i%w]++;ys[Math.floor(i/w)]++;count++}
 function extent(axis:Uint32Array){
  let a=0,b=axis.length,left=Math.floor(count*.002),right=left
  while(a<b&&axis[a]<=left)left-=axis[a++]
  while(b>a&&axis[b-1]<=right)right-=axis[--b]
  const margin=Math.ceil((b-a)*.022)
  return [Math.max(0,a-margin),Math.min(axis.length,b+margin)]
 }
 const [x,r]=extent(xs),[y,b]=extent(ys)
 if(count<625||Math.min(r-x,b-y)<=24)throw Error('无法定位人体，请选用单人正面照。')
 return [x,y,r,b]
}
function personBox(person:Person){
 if(!person.body||!person.segmented)throw Error('未能分离人物与服装，请换一张照片或选择保留款式。')
 const {width:w,height:h}=person.photo,ctx=surface(w,h)
 ctx.drawImage(person.body,0,0);ctx.drawImage(person.mask,0,0)
 return poseBounds(ctx.getImageData(0,0,w,h).data,w,h)
}
export type FitStyle='detail'|'natural'|'ootd'|'magic'|'idm'
export const fitLabels={detail:'保留款式',natural:'自然重绘',ootd:'衣物参考',magic:'局部重绘',idm:'姿态贴合'}
export const fitModels={detail:'CatVTON',natural:'CatVTON',ootd:'OOTDiffusion',magic:'MagicClothing',idm:'IDM-VTON'}
export function fitStyles(kind:Kind,visitor=guest):FitStyle[]{
 return kind==='upper'&&!visitor?['detail','natural','ootd','magic','idm']:['detail','natural']
}
export function fitRequest(kind:Kind,style:FitStyle,person:string,cloth:string,mask:string,aligned?:string,base?:string,bodyBox?:number[]){
 if(!fitStyles(kind).includes(style))throw Error('该模式仅支持本机上装试穿。')
 if(base&&style!=='magic')throw Error('仅局部重绘支持沿用试穿结果。')
 const images={user_consent_upload:true,person,cloth,mask}
 if(style==='ootd'||style==='magic'||style==='idm'){ 
  if(!aligned)throw Error('请先检查上装投影。')
  if(style==='idm'&&(!bodyBox||bodyBox.length!==4||!bodyBox.every(n=>Number.isInteger(n)&&n>=0&&n<=1600)
      ||Math.min(bodyBox[2]-bodyBox[0],bodyBox[3]-bodyBox[1])<=24))throw Error('无法定位人体。')
  return {path:style,body:JSON.stringify({...images,aligned,base,bodyBox:style==='idm'?bodyBox:undefined})}
 }
 return {path:'try-on' as const,body:JSON.stringify({...images,style,aligned:style==='detail'?aligned:undefined})}
}
export async function diffuse(person:Person,item:Pick<Product,'thumb'>,layer:HTMLCanvasElement,kind:Kind,style:FitStyle,signal:AbortSignal,custom?:HTMLCanvasElement,base?:string){
 const mask=custom??tryMask(person,layer,kind,style)
 const {body,path}=fitRequest(kind,style,person.url,item.thumb,mask.toDataURL(),style==='natural'?undefined:layer.toDataURL(),base,style==='idm'?personBox(person):undefined)
 const init:RequestInit={method:'POST',redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','X-Weaveme-Local':path},signal,body}
 const response=path==='try-on'?await inference('try-on',init):await workstation(path,init)
 if(path!=='try-on'&&response.status===503)throw Error('尚未安装本机 '+fitModels[style]+' 上装模型。可切换到自然重绘或保留款式。')
 if(!response.ok)throw Error(({409:'本机正在生成，请稍后再试。',503:'缺少本机试穿模型或运行环境。',504:'推理超时，已释放任务。',422:'本机推理失败，请检查显存及启动窗口。'} as Record<number,string>)[response.status]??'本机服务未支持试穿，请重新运行启动脚本。')
 const bytes=new Uint8Array(await response.arrayBuffer())
 const result=await decode(dataURL(bytes))
 if(result.width!==person.photo.width||result.height!==person.photo.height)throw Error('返回的照片尺寸不符')
 return result
}
