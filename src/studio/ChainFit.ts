import * as T from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {decode} from './media'

// Fit a closed path to a top-down, isolated bracelet silhouette. Ignore tiny outliers.
export function chainPath(data:Uint8ClampedArray,n:number,preserveOffset=false){
 const px:number[]=[],py:number[]=[]
 for(let i=0;i<n*n;i++)if(data[i*4+3]>150){px.push(i%n);py.push(Math.floor(i/n))}
 if(px.length<.004*n*n)throw Error('链条太细，请使用完整近照')
 const mid=(v:number[])=>{
  v.sort((a,b)=>a-b)
  return (v[Math.floor(.02*v.length)]+v[Math.floor(.98*v.length)])*.5
 }
 const x=mid(px),y=mid(py)
 const bins=128,radii:number[]=[]
 for(let k=0;k<bins;k++){
  const angle=k*Math.PI*2/bins
  const values:number[]=[]
  for(let r=1;r<n;r++){
   const u=Math.round(x+r*Math.cos(angle)),v=Math.round(y-r*Math.sin(angle))
   if(u<0||v<0||u>=n||v>=n)break
   if(data[(v*n+u)*4+3]>140)values.push(r)
  }
  radii.push(values.length?values[Math.floor(values.length/2)]:0)
 }
 if(radii.filter(v=>v>0).length<bins*.72||data[(Math.round(y)*n+Math.round(x))*4+3]>120)throw Error('需要平铺成环、中央留空的链条照片')
 const path=radii.map((_,k)=>{
  let sum=0,w=0
  for(let j=-10;j<=10;j++){
   const r=radii[(k+j+bins)%bins]
   if(r){sum+=(11-Math.abs(j))*r;w+=11-Math.abs(j)}
  }
  if(!w)throw Error('链条缺口过大，请补全轮廓')
  const angle=k*Math.PI*2/bins
  return new T.Vector3(Math.cos(angle)*sum/(n*w),Math.sin(angle)*sum/(n*w),0)
 })
 if(preserveOffset)for(const v of path){v.x+=(x+.5)/n-.5;v.y+=.5-(y+.5)/n}
 return new T.CatmullRomCurve3(path,true)
}
export function interlock(path:T.CatmullRomCurve3,count:number,color:string){
 if(count<12||count>72||count%2!==0)throw Error('请选择 12 到 72 的偶数节数')
 const group=new T.Group()
 const pitch=path.getLength()/count
 const metal=new T.MeshPhysicalMaterial({color,metalness:1,roughness:.21,anisotropy:.27})
 const points=Array.from({length:40},(_,i)=>{
  const a=2*i*Math.PI/40
  return new T.Vector3(.68*pitch*Math.cos(a),.37*pitch*Math.sin(a),0)
 })
 const ring=new T.TubeGeometry(new T.CatmullRomCurve3(points,true),64,.104*pitch,12,true)
 for(let i=0;i<count;i++){
  const t=i/count,dir=path.getTangentAt(t)
  const link=new T.Mesh(ring,metal)
  link.name='Link_'+(i+1)
  link.position.copy(path.getPointAt(t))
  link.rotation.z=Math.atan2(dir.y,dir.x)
  link.rotateX(i%2?Math.PI/4:-Math.PI/4)
  group.add(link)
 }
 return group
}
export async function fitChain(url:string,count:number,color:string){
 const image=await decode(url),c=document.createElement('canvas')
 const n=480
 c.width=c.height=n
 const ctx=c.getContext('2d')!
 ctx.drawImage(image,0,0,n,n)
 const group=interlock(chainPath(ctx.getImageData(0,0,n,n).data,n),count,color)
 try{
  const buffer=await new GLTFExporter().parseAsync(group,{binary:true}) as ArrayBuffer
  return new File([buffer],'独立链节 · '+count+'节.glb',{type:'model/gltf-binary'})
 }finally{
  const ring=group.children[0] as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>
  ring.geometry.dispose();ring.material.dispose()
 }
}

// Recover only the measured silhouette. The joints and wire profile remain
// explicit user choices, since specular highlights do not determine link count.
export function traceLoop(data:Uint8ClampedArray,n:number){
 const path=chainPath(data,n,true)
 path.arcLengthDivisions=512
 const samples=path.getSpacedPoints(16).slice(0,-1)
 const points=samples.map(({x,y}):[number,number]=>[x*100,-y*100])
 if(points.some(([x,y],i)=>Math.max(Math.abs(x),Math.abs(y))>49||Math.hypot(x-points[(i+1)%16][0],y-points[(i+1)%16][1])<1))throw Error('请让整条链居中入镜并在四周留白。')
 const hist=Array.from({length:3},()=>new Uint32Array(256))
 let count=0
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<220)continue
  for(let k=0;k<3;k++)hist[k][data[i+k]]++
  count++
 }
 if(!count)throw Error('请提高照片对比度并检查去底阈值。')
 const color='#'+hist.map(row=>{
  let k=0,seen=0
  while(k<255&&(seen+=row[k])<count*.62)k++
  return k.toString(16).padStart(2,'0')
 }).join('')
 return {points,color}
}
export async function tracePhoto(url:string){
 const im=await decode(url)
 const c=document.createElement('canvas'),n=480
 c.width=c.height=n
 const g=c.getContext('2d')!
 g.drawImage(im,0,0,n,n)
 return traceLoop(g.getImageData(0,0,n,n).data,n)
}
