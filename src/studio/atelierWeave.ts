// Port of AtelierForAll/Atelier3d public/shaders/render.wgsl (3cd656d), Apache-2.0.
// WEAVEME changes: bake the cloth_fs cell and tangent bump into the texture,
// scale frequency by the active fabric, preserve alpha and pre-existing relief.
import {presetFor} from './atelierFabrics'
// Spread only the RGB of visible fibres under the transparent margin.
// Alpha and the original migration buffer remain untouched.
export function fabricMargin(data:Uint8Array,w:number,h:number){
 const out=data.slice()
 for(let y=0;y<h;y++)for(let x=0,i=y*w*4;x<w;x++,i+=4){
  if(data[i+3])continue
  let j=-1
  if(x&&data[i-1])j=i-4
  else if(x+1<w&&data[i+7])j=i+4
  else if(y&&data[i-4*w+3])j=i-4*w
  else if(y+1<h&&data[i+4*w+3])j=i+4*w
  if(j===-1)continue
  out[i]=data[j];out[i+1]=data[j+1];out[i+2]=data[j+2]
 }
 return out
}
export function atelierWeave(image:ImageData,normal:Uint8Array,id?:string){
 const preset=presetFor(id)
 const {width:w,height:h,data}=image
 if(!preset)return new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
 const out=new Uint8Array(data)
 const density=preset.weaveScale*8
 function axis(size:number){
  const cells=new Float32Array(size),thread=new Float32Array(size)
  for(let i=0;i<size;i++){
   const t=(i+.5)*density/size
   cells[i]=Math.abs(t%1-.5)
   thread[i]=Math.sin(t*5)*.006*127
  }
  return {cells,thread}
 }
 const x=axis(w),y=axis(h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=(j*w+i)*4
  if(!data[k+3])continue
  const t=Math.max(0,Math.min(1,(Math.max(x.cells[i],y.cells[j])-.3)*5))
  const weave=Math.pow(.93+.07*t*t*(3-2*t),1/2.2)
  for(let ch=0;ch<3;ch++)out[k+ch]=Math.round(data[k+ch]*weave)
  normal[k]=Math.min(255,Math.max(0,normal[k]+Math.round(x.thread[i])))
  normal[k+1]=Math.min(255,Math.max(0,normal[k+1]+Math.round(y.thread[j])))
 }
 return out
}
