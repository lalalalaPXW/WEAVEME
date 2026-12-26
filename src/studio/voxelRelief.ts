import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,DoubleSide,Color} from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {dualGrid} from '../../vendor/bridges/dualGrid'
import {checkGLB} from './Solid'

export type ReliefOptions={thickness:number,height:number,bend:number,invert:boolean,metal:boolean}
export type ReliefPixels={width:number,height:number,data:Uint8ClampedArray}
export const reliefDefaults:ReliefOptions={thickness:4,height:4,bend:0,invert:false,metal:true}

// Form a closed volume from the alpha silhouette. Neither the opposite face
// nor the height map is measured. Positive luminance raises the front.
export function reliefShape({width:n,height,data}:ReliefPixels,opt:ReliefOptions){
 if(n!==height||!Number.isInteger(n)||n<16||n>192||data.length!==n*n*4)throw Error('请使用正方形采样网格。')
 const {thickness,height:lift,bend,invert}=opt
 if(![thickness,lift,bend].every(Number.isFinite)||thickness<1||thickness>15||lift<0||lift>12||Math.abs(bend)>20)throw Error('调整值越界')
 const base=Math.max(1.6,n*thickness*.01),peak=n*lift*.01,curve=n*bend*.01
 const side=n+2,depth=Math.ceil(base+peak+Math.abs(curve))+5
 const field=new Float32Array(side*side*depth).fill(-1)
 let area=0
 const at=(x:number,y:number)=>4*((n-1-y)*n+x)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const j=at(x,y),alpha=(data[j+3]-127.5)/128
  if(alpha<=0)continue
  area++
  const light=(data[j]*.2126+data[j+1]*.7152+data[j+2]*.0722)/255
  const u=(x+.5)/n*2-1
  const back=1.7+Math.max(0,-curve)+curve*(1-u*u)
  const front=back+base+peak*(invert?1-light:light)
  for(let z=Math.floor(back);z<=Math.ceil(front);z++)
   field[z*side*side+(y+1)*side+x+1]=Math.min(alpha,z-back,front-z)
 }
 if(area<16)throw Error('有效区域太小，请放大图案。')
 if(area===n*n)throw Error('图片没有透明背景，请先抠图。')
 const {points,index}=dualGrid(field,side,side,depth)
 const rgb:number[]=[],color=new Color()
 for(let i=0;i<points.length;i+=3){
  const x=points[i]-1,y=points[i+1]-1
  let best=Infinity,p=-1
  for(let v=Math.max(0,Math.floor(y));v<=Math.min(n-1,Math.ceil(y));v++)
   for(let u=Math.max(0,Math.floor(x));u<=Math.min(n-1,Math.ceil(x));u++){
    const j=at(u,v),dist=(u-x)**2+(v-y)**2
    if(data[j+3]>127&&dist<best){p=j;best=dist}
   }
  if(p<0)throw Error('采样失败，请更换轮廓。')
  color.setRGB(data[p]/255,data[p+1]/255,data[p+2]/255).convertSRGBToLinear()
  rgb.push(color.r,color.g,color.b)
  points[i]=(x+.5)/n-.5;points[i+1]=(y+.5)/n-.5;points[i+2]=(points[i+2]-depth/2)/n
 }
 const geo=new BufferGeometry()
 geo.setAttribute('position',new Float32BufferAttribute(points,3))
 geo.setAttribute('color',new Float32BufferAttribute(rgb,3))
 geo.setIndex(index);geo.center();geo.computeVertexNormals()
 return geo
}

export async function reliefFile(geo:BufferGeometry,metal:boolean){
 const mat=new MeshStandardMaterial({side:DoubleSide,vertexColors:true,metalness:metal?.68:0,roughness:metal?.28:.78})
 try{
  const result=await new GLTFExporter().parseAsync(new Mesh(geo,mat),{binary:true})
  if(!(result instanceof ArrayBuffer))throw Error('无法导出实体。')
  checkGLB(new Uint8Array(result))
  return new File([result],'轮廓浮雕.glb',{type:'model/gltf-binary'})
 }finally{mat.dispose()}
}
