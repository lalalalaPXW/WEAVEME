import {workstation} from '../guest'
import * as T from 'three'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import {unzipSync,strFromU8} from 'fflate'

export async function snapshotGLB(group:T.Object3D,view?:T.Quaternion){
 const copy=group.clone(true)
 copy.traverse(o=>{
  if(!(o instanceof T.Mesh))return
  const adapt=(m:T.MeshStandardMaterial)=>{
   if(!m.roughnessMap||!(m.roughnessMap instanceof T.DataTexture)||m.metalnessMap||m.metalness!==0)return m
   const c=m.clone()
   c.metalnessMap=c.roughnessMap
   return c
  }
  o.material=Array.isArray(o.material)?o.material.map(adapt):adapt(o.material)
 })
 const root=new T.Group()
 root.add(copy)
 if(view)root.quaternion.copy(view)
 root.updateMatrixWorld(true)
 return await new GLTFExporter().parseAsync(root,{binary:true,maxTextureSize:4096}) as ArrayBuffer
}
export type Lighting='ivory'|'carbon'|'pearl'
export type SceneSettings={kind:'cloth'|'jewel'|'model',light:Lighting,transparent:boolean,size:number,angle:number,exposure:number,bevel:boolean,thickness:boolean,refine?:boolean,surfaceDetail?:number}
type Report={version:string,vertices:number,triangles:number,meshes:number,boundary:number,shared:number,materials:number,packed:number,bevels:number,shells:number,refined?:number,detailed?:number}
export function packet(data:ArrayBuffer,settings:SceneSettings){
 if(data.byteLength>48*1024*1024)throw Error('网格快照超过 48 MiB，请先减少层数或面数。')
 const header=new TextEncoder().encode(JSON.stringify(settings)),len=new ArrayBuffer(4)
 new DataView(len).setUint32(0,header.length,true)
 return new Blob([len,header,data],{type:'application/octet-stream'})
}
export async function renderScene(data:ArrayBuffer,settings:SceneSettings,signal:AbortSignal){
 const body=packet(data,settings)
 const res=await workstation('scene',{method:'POST',credentials:'omit',redirect:'error',
  headers:{'Content-Type':'application/octet-stream','X-Weaveme-Local':'scene'},body,
  signal:AbortSignal.any([signal,AbortSignal.timeout(178000)])})
 if(!res.ok){
  const errors:Record<number,string>={400:'需要内嵌 PNG 贴图的静态三角网格，最多 180 万个三角面。',409:'本机渲染或推理正忙，请稍后重试。',413:'网格过大，请减少面数或贴图。',422:'Blender 未能导入或渲染这个网格。',503:'本机未找到 Blender Python 环境。',504:'本次渲染超时，可尝试较低分辨率。'}
  throw Error(errors[res.status]??'请使用新版织我本机服务。')
 }
 const unpack=unzipSync(new Uint8Array(await res.arrayBuffer()),{filter:entry=>entry.originalSize<=96*1024**2&&['preview.png','studio.blend','geometry.json','result.glb'].includes(entry.name)})
 if(!unpack['preview.png']||!unpack['studio.blend']||!unpack['geometry.json'])throw Error('未取得完整渲染结果。')
 return {baked:unpack['result.glb']?new Blob([new Uint8Array(unpack['result.glb'])],{type:'model/gltf-binary'}):undefined,image:new Blob([new Uint8Array(unpack['preview.png'])],{type:'image/png'}),blend:new Blob([new Uint8Array(unpack['studio.blend'])]),
  report:JSON.parse(strFromU8(unpack['geometry.json'])) as Report}
}
