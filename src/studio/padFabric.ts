import type {Edge} from '../../vendor/bridges/expand'

// Reproduce the mask conventions of ImagePadForOutpaint and
// PadImageForDiffusersOutpaint for Full, single-edge expansion only.
type Margins=Record<Edge,number>
export function padRule(w:number,h:number,edge:Edge,percent:number,margins?:Margins){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<64||h<64||w>1024||h>1024||!(percent>=10&&percent<=50))throw Error('布样尺寸或扩边比例不在支持范围')
 const horizontal=edge==='left'||edge==='right'
 const pad=Math.ceil((horizontal?w:h)*percent/800)*8
 const {left:ox,top:oy,right,bottom}=margins??{left:0,right:0,top:0,bottom:0,[edge]:pad}
 const width=w+ox+right,height=h+oy+bottom
 const mx=Math.max(1,Math.floor(w*.05)),my=Math.max(1,Math.floor(h*.05))
 function core(x:number,y:number){
  const u=x-ox,v=y-oy
  if(u<0||v<0||u>=w||v>=h)return 255
  const d=Math.min(ox?u:w,right?w-u:w,oy?v:h,bottom?h-v:h)
  return d>=12?0:Math.floor(255*((12-d)/12)**2)
 }
 const diffusers=(x:number,y:number)=>x<ox+mx||x>ox+w-mx||y<oy+my||y>oy+h-my?255:0
 return {width,height,ox,oy,pad,core,diffusers}
}
export function paddedCloth(tile:HTMLCanvasElement,edge:Edge,percent:number,flux:Margins){
 const {width:w,height:h}=tile
 const rule=padRule(w,h,edge,percent),extra=padRule(w,h,edge,percent,flux)
 function canvas(fill:string,{width,height,ox,oy}=rule){
  const c=document.createElement('canvas');c.width=width;c.height=height
  const g=c.getContext('2d')!
  g.fillStyle=fill;g.fillRect(0,0,width,height);g.drawImage(tile,ox,oy)
  return c
 }
 const image=canvas('#7f7f7f'),diff=canvas('white'),control=canvas('white')
 const controlCtx=control.getContext('2d')!
 function mask(value:(x:number,y:number)=>number,black=false,{width,height}=rule){
  const c=document.createElement('canvas');c.width=width;c.height=height
  const g=c.getContext('2d')!,buf=g.createImageData(width,height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=(y*width+x)*4,a=value(x,y)
   buf.data[i]=buf.data[i+1]=buf.data[i+2]=a;buf.data[i+3]=255
  }
  g.putImageData(buf,0,0)
  if(black){
   controlCtx.globalCompositeOperation='multiply';controlCtx.filter='invert(1)';controlCtx.drawImage(c,0,0)
  }
  return c
 }
 const masks={'core-mask':mask(rule.core),'diffusers-mask':mask(rule.diffusers,true)}
 return {core:image,diffusers:diff,control,...masks,flux:canvas('#7f7f7f',extra),'flux-mask':mask(extra.core,false,extra)}
}
