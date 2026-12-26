import * as T from 'three'
import {modelProjection} from './modelProjection'
import {brilliant} from './Facets'
import {catalogPlanes,gemOptics} from './GemOptics'
import {unzlibSync} from 'fflate'
import models from '../../vendor/jewelry.json'
import type {Part} from '../modules/garments'

type Setting=NonNullable<Part['catalogModel']>
export const designs={ring1:'花簇戒指',ring2:'交叠戒指',ring3:'圆石戒指',ring4:'错位戒指',earing:'耳坠正侧面',pendalt:'镶石吊坠'}
export const catalogKeys=Object.keys(designs) as Setting['key'][]
export const catalogImage=(k:Setting['key'])=>models[k].preview
export const catalogLayers=(k:Setting['key'])=>models[k].layers
export function layerColor(a:Pick<Part,'catalogModel'|'color'>,i:number){
 const setting=a.catalogModel!
 return setting.colors?.[i]??(models[setting.key].layers[i].accent?'#a5d8ec':a.color)
}
export function layerFinish(a:Pick<Part,'catalogModel'>,i:number){
 const setting=a.catalogModel!
 return setting.finishes?.[i]??(models[setting.key].layers[i].accent?'宝石':'抛光金属')
}
// The original OBJ has no UVs. Form a brush direction from the model axis,
// attenuating the grain as its spacing becomes smaller than a screen pixel.
function brushed(mat:T.MeshPhysicalMaterial){
 mat.customProgramCacheKey=()=>'catalog-brush-1'
 mat.onBeforeCompile=shader=>{
  const varying='varying float brushLine; varying vec3 brushAxis;\n'
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   brushLine = position.y * 310.0 + 0.08 * sin(position.x * 34.0);
   brushAxis = normalMatrix * vec3(0.0,1.0,0.0);
  `)
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   float grainAtten=1.0-smoothstep(0.22,0.65,fwidth(brushLine));
   vec3 axis=normalize(brushAxis);
   vec3 across=axis-normal*dot(normal,axis);
   float brushWave=sin(6.283185*brushLine)+0.6*sin(3.43*brushLine);
   normal=normalize(normal+across*(0.075*brushWave*grainAtten));
  `)
 }
}
const shadeCache=new Map<string,Uint8Array>()
const renders=new Map<string,string>()
type CatalogPart=Pick<Part,'catalogModel'|'color'>
const geometryId=(s:Setting)=>s.key+JSON.stringify([s.forms,s.recut])
export function shadePixels(a:CatalogPart){
 const key=a.catalogModel!.key,{size,shade,layers}=models[key]
 const contrasts=layers.map((_,i)=>{
  const finish=layerFinish(a,i)
  return finish==='磨砂金属'?.50:finish==='拉丝金属'?.75:finish==='珍珠'?.61:1
 })
 const colors=layers.map((_,i)=>{
  const color=layerColor(a,i)
  return [1,3,5].map(k=>parseInt(color.slice(k,k+2),16))
 })
 const setting=a.catalogModel!,id=geometryId(setting)
 if(!shadeCache.has(id)){
  if(shadeCache.size>=12)shadeCache.delete(shadeCache.keys().next().value!)
  const map=setting.recut||setting.forms?.some(Boolean)?
   modelProjection(libraryJewel(a,()=>new T.MeshPhysicalMaterial()),size,key.startsWith('ring')?.52:0):
   unzlibSync(Uint8Array.from(atob(shade),c=>c.charCodeAt(0)))
  shadeCache.set(id,map)
 }
 const data=shadeCache.get(id)!,pixels=new Uint8ClampedArray(size*size*4)
 for(let k=0;k<size*size;k++){
  const id=data[k*2]
  if(!id)continue
  const light=.85+(data[k*2+1]/160-.85)*contrasts[id-1]
  for(let j=0;j<3;j++)pixels[k*4+j]=colors[id-1][j]*light+Math.max(0,light-.85)*135
  pixels[k*4+3]=255
 }
 return pixels
}
export function catalogProof(a:CatalogPart){
 const key=a.catalogModel!.key,{size,layers,preview}=models[key]
 const id=geometryId(a.catalogModel!)+layers.map((_,i)=>layerColor(a,i)+layerFinish(a,i)).join()
 if(!renders.has(id)){
  if(typeof document==='undefined')return preview
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  if(!ctx)return preview
  const frame=ctx.createImageData(size,size)
  frame.data.set(shadePixels(a));ctx.putImageData(frame,0,0)
  if(renders.size>=24)renders.delete(renders.keys().next().value!)
  renders.set(id,canvas.toDataURL())
 }
 return renders.get(id)!
}
const optics=new Map<string,T.Vector4[]>()
const cache=new Map<string,Uint8Array>()
export function libraryJewel(a:CatalogPart,material:typeof import('./MaterialFactory').material){
 const {key}=a.catalogModel!,model=models[key]
 if(!cache.has(key))cache.set(key,unzlibSync(Uint8Array.from(atob(model.data),c=>c.charCodeAt(0))))
 const buffer=cache.get(key)!.buffer,group=new T.Group()
 let cursor=0
 for(const [i,layer] of model.layers.entries()){
  const {n,m,name}=layer,f=a.catalogModel?.forms?.[i]
  if(f?.hidden){cursor+=12*n+2*m;continue}
  const geometry=new T.BufferGeometry()
  for(const attr of ['position','normal']){
   const data=new Int16Array(buffer,cursor,n*3)
   geometry.setAttribute(attr,new T.BufferAttribute(Float32Array.from(data,x=>x/32767),3))
   cursor+=n*6
  }
  geometry.setIndex(new T.BufferAttribute(new Uint16Array(buffer,cursor,m).slice(),1))
  cursor+=m*2
  const color=layerColor(a,i),finish=layerFinish(a,i)
  const kind=finish==='磨砂金属'||finish==='抛光金属'||finish==='拉丝金属'?'金属':finish
  const mat=material(kind,color,92)
  mat.anisotropy=0
  if(finish==='磨砂金属')mat.roughness=.49
  if(finish==='拉丝金属'){mat.roughness=.29;brushed(mat)}
  if(finish==='宝石'){mat.transmission=.38;mat.thickness=.042;mat.roughness=.095}
  mat.name=name+' · '+finish
  // Only these two OBJ groups contain one centered crown. Leave the
  // side stones, shoulders and prongs exactly as authored in the library.
  const recut=a.catalogModel?.recut
  const originalStone=(key==='ring3'&&name==='Gem_03')||(key==='ring4'&&name==='Gem_02')
  const crown=recut&&originalStone
  if(originalStone&&!recut&&finish==='宝石'){
   if(!optics.has(key))optics.set(key,catalogPlanes(geometry))
   gemOptics(mat,geometry,optics.get(key)!)
  }
  const shape=crown?brilliant(.126*recut.size/100,recut.cut,recut.custom):geometry
  const mesh=new T.Mesh(shape,mat)
  if(crown){
   geometry.dispose()
   if(finish==='宝石')gemOptics(mat,shape)
   mesh.rotation.x=-Math.PI/2;mesh.rotateZ(recut.spin*Math.PI/180)
   mesh.position.set(0,.386,key==='ring4'?-.0345:0)
  }
  mesh.userData.catalogIndex=i
  if(f){
   // Keep the group's pivot fixed, including when the stone was recut.
   mesh.updateMatrix()
   shape.computeBoundingBox()
   const local=shape.boundingBox!.getCenter(new T.Vector3())
   const anchor=local.clone().applyMatrix4(mesh.matrix)
   mesh.scale.set(f.width/100,f.height/100,f.depth/100)
   mesh.rotateOnWorldAxis(new T.Vector3(0,0,1),f.spin*Math.PI/180)
   mesh.position.copy(anchor).sub(local.multiply(mesh.scale).applyQuaternion(mesh.quaternion))
    .add(new T.Vector3(f.x/100,f.y/100,f.z/100))
  }
  mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true
  group.add(mesh)
 }
 return group
}

// This OBJ contains two views of one earring. Its front specimen lies
// entirely left of the gap at normalized x = -0.1.
export function frontEarring(group:T.Object3D){
 group.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  const g=o.geometry as T.BufferGeometry,pos=g.attributes.position
  const keep:number[]=[],idx=g.index!
  for(let j=0;j<idx.count;j+=3){
   const a=idx.getX(j),b=idx.getX(j+1),c=idx.getX(j+2)
   if(Math.max(pos.getX(a),pos.getX(b),pos.getX(c))<-.1)keep.push(a,b,c)
  }
  g.setIndex(keep);g.translate(.295,0,0)
 })
}
