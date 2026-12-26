import {z} from 'zod'

// Only data the embedded editor understands can be restored from a project.
// Keep the archive bounded even for very dense pins or internal construction lines.
const id=z.string().regex(/^[a-zA-Z0-9_-]{1,96}$/)
const name=z.string().max(128).regex(/^[^<>]*$/).refine(s=>Array.from(s).every(c=>c.charCodeAt(0)>=32))
const scalar=z.number()
const point=z.strictObject({x:scalar,y:scalar})
const edge=z.strictObject({pattern:id,edge:z.int().min(0).max(95)})
const flag=z.boolean()
const native=z.strictObject({
 format:z.literal('selvedge'),version:z.literal(1),name,
 patterns:z.array(z.strictObject({
  id,name:name.max(80),fabric:id,layout:point,
  nodes:z.array(point.extend({c:point.nullish()})).min(3).max(96),
  arrangement:z.strictObject({x:scalar,y:scalar,z:scalar,rotation:scalar,side:z.union([z.literal(1),z.literal(-1)]),wrap:flag}),
  allowance:scalar.min(0).max(10),
  internal:z.array(z.strictObject({id,kind:id,a:point,b:point})).max(512),
  pins:z.array(z.strictObject({uv:point,target:z.tuple([scalar,scalar,scalar]).nullable()})).max(24000)
 })).min(1).max(24),
 seams:z.array(z.strictObject({id,name,a:edge,b:edge,enabled:flag,reverse:flag,compliance:scalar})).max(384),
 fabrics:z.array(z.strictObject({
  id,name,color:z.string().regex(/^#[0-9a-f]{6}$/i),density:scalar,warp:scalar,weft:scalar,bend:scalar,
  damping:scalar,friction:scalar,roughness:scalar,metallic:scalar
 })).min(1).max(64),
 avatar:z.strictObject({type:z.enum(['form','body']),scale:scalar,width:scalar,visible:flag,contact:flag}),
 simulation:z.strictObject({spacing:scalar,substeps:scalar,iterations:scalar,gravity:scalar,wind:scalar,thickness:scalar,
  selfCollision:flag,adaptive:flag,backend:z.enum(['auto','cpu'])}),
 view:z.strictObject({mode:z.int().min(0).max(3),wireframe:flag,seams:flag})
})
export function nativePaper(data:unknown){
 const parsed=native.safeParse(data)
 if(!parsed.success)throw Error('原生稿格式或参数不支持。最多 24 片、每片 96 点，请另存 .selvedge 原件。')
 const doc=parsed.data
 for(const rows of [doc.fabrics,doc.seams,doc.patterns]){
  if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('纸样、面料或缝线编号重复')
 }
 for(const seam of doc.seams)for(const end of [seam.a,seam.b]){
  const piece=doc.patterns.find(p=>p.id===end.pattern)
  if(!piece||end.edge>=piece.nodes.length)throw Error('缝线引用了不存在的边')
 }
 if(JSON.stringify(doc).length>524288)throw Error('纸样过大，请减少固定点或内部线并另存原件')
 return doc
}
export const selvedgeSource=z.string().max(524288).refine(value=>{
 try{nativePaper(JSON.parse(value));return true}catch{return false}
},'原生纸样无效')
