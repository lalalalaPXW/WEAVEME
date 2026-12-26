import {shades,finishMap,type Coating} from './PhotoFinish'
import * as T from 'three'
import {decode} from './media'
import type {Part} from '../modules/garments'
const cache=new WeakMap<Part,HTMLImageElement>()
export async function loadRelief(parts:Part[],urls:Record<string,string>){
 await Promise.all(parts.map(async p=>{
  if(p.photo&&p.sourceAsset&&!cache.has(p)&&urls[p.sourceAsset]){
   cache.set(p,await decode(urls[p.sourceAsset]))
  }
 }))
}
export function photoJewel(p:Part,material:typeof import('./MaterialFactory').material){
 const source=cache.get(p)
 if(!source)throw Error('未读取首饰照片')
 const n=288,c=document.createElement('canvas')
 c.width=c.height=n
 c.getContext('2d')!.drawImage(source,0,0,n,n)
 const pixels=c.getContext('2d')!.getImageData(0,0,n,n).data
 const points:number[]=[],uv:number[]=[],faces:number[]=[],back:number[]=[],rim:number[]=[]
 const finishes=finishMap(p.photoFinish,n)
 const groups=new Map<Coating,number[]>()
 const verts=new Map<number,number>()
 function inside(x:number,y:number){return x>=0&&y>=0&&x<n&&y<n&&pixels[(y*n+x)*4+3]>96}
 // Chamfer distances approximate the local wire radius, including enclosed holes.
 const distance=new Float32Array(n*n)
 for(let i=0;i<distance.length;i++){
  if(pixels[i*4+3]<97)continue
  const x=i%n
  distance[i]=Math.min(x?distance[i-1]+1:1,i>=n?distance[i-n]+1:1,x&&i>=n?distance[i-n-1]+1.414:9,9)
 }
 for(let i=distance.length-1;i>=0;i--){
  const x=i%n
  distance[i]=Math.min(distance[i],x<n-1?distance[i+1]+1:1,i+n<distance.length?distance[i+n]+1:1,x<n-1&&i+n<distance.length?distance[i+n+1]+1.414:9)
 }
 // Soften the sampled medial ridge before estimating normals. Nearest
 // depth cells produce visible steps when a thin wire reflects a bright HDR.
 const smooth=new Float32Array(n*n),tmp=smooth.slice()
 for(let j=0;j<n;j++)for(let x=0;x<n;x++){
  const i=j*n+x
  tmp[i]=((x?distance[i-1]:0)+2*distance[i]+(x<n-1?distance[i+1]:0))*.25
 }
 for(let i=0;i<smooth.length;i++)smooth[i]=((tmp[i-n]??0)+2*tmp[i]+(tmp[i+n]??0))*.25
 const depth=p.photoDepth
 function height(x:number,y:number){
  if(!depth)return 0
  const u=Math.max(0,Math.min(62.999,x*64/n-.5)),v=Math.max(0,Math.min(62.999,y*64/n-.5))
  const i=Math.floor(v)*64+Math.floor(u),a=u%1,b=v%1
  const d=(1-b)*((1-a)*depth[i]+a*depth[i+1])+b*((1-a)*depth[i+64]+a*depth[i+65])
  return (d/255-.5)*.055
 }
 function vertex(x:number,y:number){
  const id=y*(n+1)+x,existing=verts.get(id)
  if(existing!==undefined)return existing
  const k=points.length/3
  // A short symmetric filter on boundary vertices preserves small holes.
  let weight=0,dx=0,dy=0,dist=0
  for(let j=-1;j<=0;j++)for(let i=-1;i<=0;i++)if(inside(x+i,y+j)){
   dx+=i+.5;dy+=j+.5;weight++
   dist+=smooth[(y+j)*n+x+i]
  }
  const u=(x+dx*.62/weight)/n,v=1-(y+dy*.62/weight)/n
  const t=weight===4?Math.min(1,Math.max(.002,(dist*.25-.55)/9)):0
  const radius=.0008+.016*Math.sqrt(t*(2-t))
  const center=height(x,y)
  points.push(u-.5,v-.5,center+radius,u-.5,v-.5,center-radius)
  uv.push(u,v,u,v);verts.set(id,k);return k
 }
 function wall(a:number,b:number){rim.push(a,b+1,b,a,a+1,b+1)}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  if(!inside(x,y))continue
  const a=vertex(x,y),b=vertex(x,y+1),d=vertex(x+1,y),e=vertex(x+1,y+1)
  const coat=finishes[y*n+x]
  let indices=groups.get(coat)
  if(!indices){indices=[];groups.set(coat,indices)}
  indices.push(a,b,e,a,e,d)
  faces.push(a,b,e,a,e,d);back.push(a+1,e+1,b+1,a+1,d+1,e+1)
  if(!inside(x-1,y))wall(a,b)
  if(!inside(x+1,y))wall(e,d)
  if(!inside(x,y-1))wall(d,a)
  if(!inside(x,y+1))wall(b,e)
 }
 const tex=new T.Texture(source)
 tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
 const group=new T.Group()
 // A neutral detail map retains markings without tinting silver with the
 // original gold hue. Reflections and refraction now follow the new finish.
 const detail=c.getContext('2d')!.getImageData(0,0,n,n)
 for(let k=0;k<detail.data.length;k+=4){
  const d=detail.data
  const l=d[k]*.213+d[k+1]*.715+d[k+2]*.072
  d[k]=d[k+1]=d[k+2]=d[k+3]>96?156+l*.39:228
  d[k+3]=255
 }
 c.getContext('2d')!.putImageData(detail,0,0)
 const gray=new T.CanvasTexture(c)
 // High-pass the photograph, keeping broad lighting out of the relief.
 // Reject transparent neighbours to avoid a halo around open links.
 const micro=new Uint8Array(n*n*4)
 const luminance=(i:number)=>pixels[i*4]*.213+pixels[i*4+1]*.715+pixels[i*4+2]*.072
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=x+y*n
  let sum=0,count=0
  for(const [dx,dy] of [[-2,0],[2,0],[0,-2],[0,2]])if(inside(x+dx,y+dy)){
   sum+=luminance(i+dx+dy*n);count++
  }
  const feature=inside(x,y)&&count?Math.tanh((luminance(i)-sum/count)/42):0
  micro[i*4]=128+feature*110
  micro[i*4+1]=230-48*Math.abs(feature)
  micro[i*4+3]=255
 }
 const patina=new T.DataTexture(micro,n,n)
 patina.flipY=true;patina.generateMipmaps=true;patina.minFilter=T.LinearMipMapLinearFilter
 patina.magFilter=T.LinearFilter;patina.needsUpdate=true
 gray.colorSpace=T.SRGBColorSpace
 const all=new T.BufferGeometry()
 all.setAttribute('position',new T.Float32BufferAttribute(points,3))
 all.setIndex(faces);all.computeVertexNormals()
 function add(indices:number[],mat:T.MeshPhysicalMaterial,front=false){
  const keys=new Map<number,number>(),verts:number[]=[],coords:number[]=[],normal:number[]=[]
  const idx=indices.map(i=>{
   let v=keys.get(i)
   if(v===undefined){
    v=keys.size;keys.set(i,v)
    verts.push(points[3*i],points[3*i+1],points[3*i+2])
    coords.push(uv[2*i],uv[2*i+1])
    if(front)normal.push(all.attributes.normal.getX(i),all.attributes.normal.getY(i),all.attributes.normal.getZ(i))
   }
   return v
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geo.setIndex(idx)
  if(front)geo.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  else geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,mat)
  mesh.userData.deform=true;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh)
 }
 function coated(kind:Coating,original:T.MeshPhysicalMaterial){
  if(kind==='原照')return original
  const m=material(kind,shades[kind],87)
  m.map=gray
  if(kind==='宝石')m.flatShading=false
  return m
 }
 for(const [coat,indices] of groups){
  const mat=coated(coat,new T.MeshPhysicalMaterial({map:tex,roughness:.39,metalness:.12,clearcoat:.2,emissiveMap:tex,emissive:0xffffff,emissiveIntensity:.23}))
  if(coat!=='宝石'&&coat!=='珍珠'&&coat!=='翡翠'){
   mat.bumpMap=patina;mat.bumpScale=.00028;mat.roughnessMap=patina
  }
  add(indices,mat,true)
 }
 const base=p.photoFinish?.base??'原照'
 add(back,coated(base,new T.MeshPhysicalMaterial({color:p.color,metalness:1,roughness:.32,map:tex})))
 add(rim,coated(base,new T.MeshPhysicalMaterial({color:p.color,metalness:1,roughness:.32})))
 all.dispose()
 return group
}
