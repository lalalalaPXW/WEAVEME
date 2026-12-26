import pattern from '../../vendor/imhex/gltf.hexpat?raw'

// The bundled text is the single upstream pattern, not an interpreter. Read
// its published tags and component table only. Never evaluate file content.
export const imhexPattern=pattern
function enumValue(name:string){
 const value=pattern.match(new RegExp('^\\s*'+name+'\\s*=\\s*(\\d+)','m'))?.[1]
 if(!value)throw Error('未找到 glTF 类型定义')
 return Number(value)
}
const jsonTag=enumValue('JSON'),binTag=enumValue('BIN')
const bytes=new Map([['BYTE',1],['UNSIGNED_BYTE',1],['SHORT',2],['UNSIGNED_SHORT',2],['UNSIGNED_INT',4],['FLOAT',4]].map(([k,n])=>[enumValue(String(k)),Number(n)]))
const components=new Map([['SCALAR',1],['VEC2',2],['VEC3',3],['VEC4',4]])
function requireFit(ok:unknown,msg='GLB 区块或网格范围有误'):asserts ok{if(!ok)throw Error(msg)}
const index=(v:number,n:number)=>Number.isInteger(v)&&v>=0&&v<n
type Layout={
 asset:{version:string},buffers:{byteLength:number}[],images?:{bufferView:number,mimeType:string}[],
 bufferViews:{buffer:number,byteLength:number,byteOffset?:number,byteStride?:number}[],
 accessors:{type:string,componentType:number,bufferView:number,byteOffset?:number,count:number,sparse?:unknown}[],
 meshes:{primitives:{mode?:number,attributes:Record<string,number>,indices?:number,targets?:unknown,extensions?:unknown}[]}[],
 scenes:{nodes:number[]}[],nodes:{mesh?:number,children?:number[]}[],materials?:unknown[],skins?:unknown[],animations?:unknown[],cameras?:unknown[]
}
export function inspectGarment(data:Uint8Array){
 requireFit(data.byteLength>=32&&data.byteLength<=31*1024*1024,'服装模型需为 31 MiB 以内的 GLB')
 const reader=new DataView(data.buffer,data.byteOffset,data.byteLength)
 const read=(at:number)=>reader.getUint32(at,true)
 requireFit(read(0)===0x46546c67&&read(4)===2&&read(8)===data.byteLength,'需要 GLB 2.0 文件')
 const n=read(12),bin=28+n
 requireFit(read(16)===jsonTag&&n%4===0&&n<=4*1024*1024&&bin<data.length)
 const size=read(bin-8)
 requireFit(read(bin-4)===binTag&&size%4===0&&size+bin===data.length)
 const json=new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(20,20+n))
 const d:Layout=JSON.parse(json,(key,value)=>{
  requireFit(key!=='uri','只支持内嵌纹理和网格，不能引用外部文件')
  return value
 })
 requireFit(d.asset?.version==='2.0'&&d.buffers?.length===1&&index(size-d.buffers[0].byteLength,4))
 requireFit(d.scenes?.length===1&&d.nodes?.length<=1024&&d.meshes?.length<=256&&!d.cameras?.length&&!d.animations?.length&&!d.skins?.length,
   '请单独导出一件静态服装，不含骨骼、相机或动画')
 const views=d.bufferViews
 requireFit(Array.isArray(views)&&Array.isArray(d.accessors))
 for(const v of views){
  const offset=v.byteOffset??0
  requireFit(v.buffer===0&&index(offset,size)&&index(v.byteLength-1,size-offset))
 }
 const ranges=d.accessors.map(a=>{
  requireFit(!a.sparse&&index(a.bufferView,views.length)&&index(a.count-1,1200000))
  const v=views[a.bufferView],component=bytes.get(a.componentType),dimension=components.get(a.type)
  requireFit(component&&dimension)
  const width=component*dimension,stride=v.byteStride??width,offset=a.byteOffset??0
  const begin=bin+(v.byteOffset??0)+offset,extent=(a.count-1)*stride+width
  requireFit(index(offset,v.byteLength)&&index(stride,253)&&stride>=width&&stride%component===0&&offset+extent<=v.byteLength)
  return {begin,extent,stride,count:a.count,component:a.componentType,type:a.type}
 })
 let pixels=0
 for(const im of d.images??[]){
  requireFit(index(im.bufferView,views.length)&&im.mimeType==='image/png','试衣模型暂需内嵌 PNG 贴图')
  const v=views[im.bufferView],at=bin+(v.byteOffset??0)
  requireFit(v.byteLength>=24&&reader.getUint32(at)===0x89504e47&&reader.getUint32(at+4)===0x0d0a1a0a&&reader.getUint32(at+12)===0x49484452)
  const w=reader.getUint32(at+16),h=reader.getUint32(at+20)
  pixels+=w*h
  requireFit(index(w-1,4096)&&index(h-1,4096)&&pixels<=24e6,'试衣贴图过大，请先缩小贴图')
 }
 let triangles=0,vertices=0,parts=0
 const seen=new Set<number>()
 function visit(i:number,depth:number){
  requireFit(depth<48&&index(i,d.nodes.length)&&!seen.has(i))
  seen.add(i)
  const node=d.nodes[i]
  for(const child of node.children??[])visit(child,depth+1)
  if(node.mesh===undefined)return
  requireFit(index(node.mesh,d.meshes.length))
  for(const p of d.meshes[node.mesh].primitives){
   requireFit((p.mode??4)===4&&!p.targets&&!p.extensions,'请导出未压缩的静态三角网格')
   const a=d.accessors[p.attributes.POSITION]
   requireFit(a?.type==='VEC3'&&a.componentType===5126&&Object.values(p.attributes).every(j=>d.accessors[j]?.count===a.count))
   let count=a.count
   if(p.indices!==undefined){
    const idx=ranges[p.indices]
    requireFit(idx?.type==='SCALAR'&&[5121,5123,5125].includes(idx.component))
    count=idx.count
   }
   triangles+=count/3;vertices+=a.count;parts++
   requireFit(count%3===0&&parts<=256&&triangles<=400000&&vertices<=300000,'试衣上限为 30 万顶点、40 万三角面和 256 个部件')
   if(p.indices!==undefined){
    const ix=ranges[p.indices]
    for(let j=0,at=ix.begin;j<ix.count;j++,at+=ix.stride){
     const k=ix.component===5125?read(at):ix.component===5123?reader.getUint16(at,true):reader.getUint8(at)
     requireFit(k<a.count,'GLB 三角面引用的顶点不存在')
    }
   }
  }
 }
 for(const root of d.scenes[0].nodes)visit(root,0)
 requireFit(seen.size===d.nodes.length&&triangles>0,'请导出单独的可见衣物网格')
 return {jsonBytes:n,binaryStart:bin,binaryBytes:size,vertices,triangles,parts,images:d.images?.length??0,materials:d.materials?.length??0,ranges}
}
