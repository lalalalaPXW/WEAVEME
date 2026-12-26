import type {Project} from '../contracts'
import {presetFor} from './atelierFabrics'

// PhotoStudio commits one section per layer in back-to-front order. A recut
// may change that correspondence. Do not guess a material in that case.
export function photoPieces(p:Project){
 const rings=p.template.sections
 if(!p.template.photoFit||!rings||!p.textile)return
 const layers=p.assets.find(a=>a.id===p.textile!.assetId)?.photoLayers
 if(layers?.length===rings.length)return layers
}

// G remains the glTF roughness channel. In the workbench R is sheen, B is
// yarn frequency and A selects plain/twill. Reuse the same texture and mips.
export function photoWeave(p:Project,rear:boolean,w:number,h:number,data:Uint8Array,
 global:{roughness:number,sheen:number,weave:number,twill:boolean}){
 const layers=photoPieces(p)
 if(!layers?.some(l=>l.weave))return false
 const rings=p.template.sections!
 const owners=new Uint8Array(w*h)
 for(let i=0;i<rings.length;i++){
  const polygon=rings[i]
  const rows=polygon.map(q=>q[1]*h)
  const end=Math.min(h,Math.ceil(Math.max(...rows)))
  for(let y=Math.max(0,Math.floor(Math.min(...rows)));y<end;y++){
   const edges:number[]=[],v=(y+.5)/h
   for(let j=0;j<polygon.length;j++){
    const [x0,y0]=polygon[j],[x1,y1]=polygon[(j+1)%polygon.length]
    if((y0>v)!==(y1>v))edges.push(Math.max(0,Math.min(w,Math.ceil((x0+(x1-x0)*(v-y0)/(y1-y0))*w-.5))))
   }
   edges.sort((a,b)=>a-b)
   for(let j=1;j<edges.length;j+=2){
    const a=edges[j-1],b=edges[j]
    owners.fill(i+1,y*w+(rear?w-b:a),y*w+(rear?w-a:b))
   }
  }
 }
 const entries=layers.map(l=>presetFor(l.weave))
 for(let k=0;k<owners.length;k++){
  const slot=k*4,f=entries[owners[k]-1]
  data[slot]=Math.round(255*(f?.sheen??global.sheen))
  data[slot+1]=f?Math.max(15,Math.min(255,Math.round(f.roughness*255+(data[slot+1]-209)*.25))):Math.round(data[slot+1]*global.roughness)
  data[slot+2]=Math.round((f?f.weaveScale*9:global.weave)*255/288)
  data[slot+3]=(f?f.id==='raw-indigo-denim':global.twill)?0:255
 }
 return true
}
