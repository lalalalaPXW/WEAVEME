import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {Project} from '../contracts'

export type Stroke=NonNullable<Project['template']['strokes']>[number]
export function checkGLB(bytes:Uint8Array){
 if(bytes.length<24||bytes.length>31*1024**2)throw Error('请选择 31 MiB 内的 GLB')
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.length||v.getUint32(16,true)!==0x4e4f534a)throw Error('需要 GLB 2.0 文件')
 const json=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+v.getUint32(12,true))))
 if(!json.meshes?.length||json.buffers?.length!==1||json.buffers[0].uri!==undefined||json.images?.some((i:{uri?:string})=>i.uri!==undefined))throw Error('请将网格和纹理内嵌为单个 GLB')
 if(json.skins?.length||json.animations?.length||json.meshes.length>256||json.accessors?.some((a:{count:number})=>a.count>4500000))throw Error('请先导出减面后的静态网格')
}
export async function openGLB(bytes:Uint8Array){
 checkGLB(bytes)
 const manager=new T.LoadingManager()
 manager.setURLModifier(s=>{if(!s.startsWith('blob:'))throw Error('禁止加载外部资源');return s})
 const {scene}=await new GLTFLoader(manager).parseAsync(new Uint8Array(bytes).buffer,'')
 if(new T.Box3().setFromObject(scene).isEmpty())throw Error('模型中没有可显示的几何体')
 scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry=o.geometry.clone();if(!o.geometry.attributes.normal){o.geometry.computeVertexNormals();for(const m of [o.material].flat())m.flatShading=false}o.castShadow=o.receiveShadow=true}})
 return scene
}
// Coordinates are relative to the original model span, independent of the camera.
export function deform(group:T.Group,strokes:Stroke[]){
 group.updateMatrixWorld(true)
 const box=new T.Box3().setFromObject(group)
 const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3())
 const span=Math.max(size.x,size.y,size.z)||1
 const nodes:{mesh:T.Mesh,mat:T.Matrix4,inv:T.Matrix4,original:Float32Array,local:Float32Array}[]=[]
 const seen=new Set<T.BufferGeometry>()
 group.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  if(seen.has(o.geometry))o.geometry=o.geometry.clone()
  seen.add(o.geometry)
  const mat=new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z).multiply(o.matrixWorld)
  mat.premultiply(new T.Matrix4().makeScale(1/span,1/span,1/span))
  const pos=o.geometry.getAttribute('position')
  const raw=new Float32Array(pos.count*3),local=new Float32Array(pos.count*3)
  for(let i=0;i<pos.count;i++){
   const v=new T.Vector3().fromBufferAttribute(pos,i)
   v.toArray(local,i*3)
   v.applyMatrix4(mat).toArray(raw,i*3)
  }
  nodes.push({mesh:o,mat,inv:mat.clone().invert(),original:raw,local})
 })
 const point=new T.Vector3()
 function draw(pull?:Stroke){
  const all=pull?[...strokes,pull]:strokes
  const folds=all.map(s=>{
   if(!s.fold)return null
   const axis=new T.Vector3(...s.delta).normalize(),center=new T.Vector3(...s.center)
   const normal=new T.Vector3(...s.fold.normal)
   return {axis,center,across:normal.cross(axis).normalize(),angle:T.MathUtils.degToRad(s.fold.angle)}
  })
  const tmp=new T.Vector3()
  for(const {mesh,original,local,inv} of nodes){
   const geo=mesh.geometry,pos=geo.attributes.position
   for(let i=0;i<pos.count;i++){
    point.fromArray(original,i*3)
    for(let j=0;j<all.length;j++){
     const s=all[j],crease=folds[j]
     if(crease){
      const along=tmp.copy(point).sub(crease.center).dot(crease.across)
      if(along>0){
       const t=Math.min(1,along/(.02+s.radius*.28))
       point.copy(tmp).applyAxisAngle(crease.axis,crease.angle*t*t*(3-2*t)).add(crease.center)
      }
      continue
     }
     const [x,y,z]=s.center
     const k=1-((point.x-x)**2+(point.y-y)**2+(point.z-z)**2)/(s.radius*s.radius)
     if(k<=0)continue
     point.x+=s.delta[0]*k*k;point.y+=s.delta[1]*k*k;point.z+=s.delta[2]*k*k
    }
    if(point.x===original[i*3]&&point.y===original[i*3+1]&&point.z===original[i*3+2])point.fromArray(local,i*3)
    else point.applyMatrix4(inv)
    pos.setXYZ(i,point.x,point.y,point.z)
   }
   pos.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere();geo.computeBoundingBox()
  }
 }
 if(strokes.length)draw()
 return {span,center,draw}
}
