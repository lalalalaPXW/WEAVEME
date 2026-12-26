import {trimHem,type HemCut} from './meshHem'
import {meshGeometry} from './meshReturn'

export function garmentFrames<T extends {name:string,size:number}>(files:T[]){
 const byFrame=new Map<number,T>()
 for(const f of files){
  if(/^\d+_body\.obj$/i.test(f.name))continue
  const match=/^(\d{1,9})_garment\.obj$/i.exec(f.name)
  if(!match)throw Error('请选择编号衣片，例如 0000_garment.obj')
  if(f.size>8*1024**2)throw Error('请将每帧减至 8 MiB 内')
  const frame=Number(match[1])
  if(byFrame.has(frame))throw Error('同一帧出现多次，请检查序列')
  byFrame.set(frame,f)
 }
 if(!byFrame.size||byFrame.size>900)throw Error('每次选择 1 至 900 帧衣片')
 return [...byFrame].sort(([a],[b])=>a-b).map(([,f])=>f)
}

// A depth buffer keeps the far side of the cloth hidden even without WebGL.
// A shared scale makes it possible to compare the changing hem across frames.
export function garmentPreview(source:string,angle:number,size:number,scale?:number,cut?:HemCut){
 const geo=meshGeometry(source)
 try{
  geo.computeBoundingSphere()
  const {center,radius}=geo.boundingSphere!.clone()
  if(cut)trimHem(geo,{...cut,normalize:false})
  const idx=geo.index!.array,points=geo.attributes.position.array
  if(idx.length>300000)throw Error('序列预览每帧最多 10 万个三角面')
  if(!radius)throw Error('空网格')
  const zoom=scale??.44*size/radius
  const sin=Math.sin(angle),cos=Math.cos(angle)
  for(let j=0;j<points.length;j+=3){
   const x=points[j]-center.x,z=points[j+2]-center.z
   points[j]=size/2+zoom*(cos*x+sin*z)
   points[j+1]=size/2-zoom*(points[j+1]-center.y)
   points[j+2]=zoom*(cos*z-sin*x)
  }
  const pixels=new Uint8ClampedArray(size*size*4)
  const depth=new Float32Array(size*size).fill(-Infinity)
  let budget=size*size*80
  for(let n=0;n<idx.length;n+=3){
   const a=3*idx[n],b=3*idx[n+1],c=3*idx[n+2]
   const x=points[a],y=points[a+1],z=points[a+2]
   const ux=points[b]-x,uy=points[b+1]-y,uz=points[b+2]-z
   const vx=points[c]-x,vy=points[c+1]-y,vz=points[c+2]-z
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
   if(Math.abs(nz)<1e-6)continue
   const left=Math.max(0,Math.ceil(Math.min(x,x+ux,x+vx))),top=Math.max(0,Math.ceil(Math.min(y,y+uy,y+vy)))
   const right=Math.min(size-1,Math.floor(Math.max(x,x+ux,x+vx))),bottom=Math.min(size-1,Math.floor(Math.max(y,y+uy,y+vy)))
   if(left>right||top>bottom)continue
   budget-=(right-left+1)*(bottom-top+1)
   if(budget<0)throw Error('重叠面过多，请先简化网格')
   const light=.54+.46*Math.max(0,(-.38*nx-.57*ny+.72*nz)*Math.sign(nz)/Math.hypot(nx,ny,nz))
   for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
    const u=((i-x)*vy-(j-y)*vx)/nz,v=((j-y)*ux-(i-x)*uy)/nz
    if(u<0||v<0||u+v>1)continue
    const k=j*size+i,d=z+u*uz+v*vz
    if(d<=depth[k])continue
    depth[k]=d
    pixels[4*k]=197*light;pixels[4*k+1]=219*light;pixels[4*k+2]=243*light;pixels[4*k+3]=255
   }
  }
  return {pixels,zoom}
 }finally{geo.dispose()}
}
