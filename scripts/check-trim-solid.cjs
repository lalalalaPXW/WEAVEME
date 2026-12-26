// Geometric edge incidence of the exported GLB, without welding the user's mesh.
// An explicit example width is only for the distance check. It is not a size spec.
const fs=require('node:fs'),assert=require('node:assert/strict')
const out='deliverables/动态细节/'
const source="export {unpackProject} from './src/modules/project-delivery'; export {inspectAssembly} from './src/studio/AssemblyStl'"
const bundle=require('esbuild').buildSync({stdin:{contents:source,resolveDir:process.cwd(),loader:'ts'},bundle:true,platform:'node',format:'cjs',write:false})
const lib={}
new Function('module','require',bundle.outputFiles[0].text)(lib,require)
;(async()=>{
 const {project}=await lib.exports.unpackProject(fs.readFileSync(out+'圆角空心镯.weaveme'))
 const a=project.parts.find(p=>p.rails)
 const width=60
 const inspection=lib.exports.inspectAssembly(a,width)
 const buf=fs.readFileSync(out+'手镯.glb')
 const jsonSize=buf.readUInt32LE(12)
 const doc=JSON.parse(buf.subarray(20,20+jsonSize))
 const read=(id,i,j,components=1)=>{
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView]
  const bytes={5123:2,5125:4,5126:4}[a.componentType]
  assert(bytes&&v.buffer===0)
  const k=jsonSize+28+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||components*bytes)+j*bytes
  return a.componentType===5126?buf.readFloatLE(k):buf.readUIntLE(k,bytes)
 }
 assert.equal(doc.meshes.length,1)
 const [primitive]=doc.meshes[0].primitives
 const pos=primitive.attributes.POSITION,ix=primitive.indices
 const keys=new Map(),edges=new Map()
 const ids=Array.from({length:doc.accessors[pos].count},(_,i)=>{
  const key=[0,1,2].map(j=>read(pos,i,j,3)).join(',')
  if(!keys.has(key))keys.set(key,keys.size)
  return keys.get(key)
 })
 let collapsed=0
 const triangles=doc.accessors[ix].count/3
 for(let i=0;i<triangles;i++){
  const abc=[0,1,2].map(j=>ids[read(ix,3*i+j,0)])
  if(new Set(abc).size!==3)collapsed++
  for(let j=0;j<3;j++){
   const x=abc[j],y=abc[(j+1)%3],key=Math.min(x,y)*ids.length+Math.max(x,y)
   const edge=edges.get(key)||{hits:0,sign:0}
   edge.hits++;edge.sign+=x<y?1:-1;edges.set(key,edge)
  }
 }
 const values=[...edges.values()]
 const geometry={triangles,points:keys.size,edges:edges.size,collapsed,
  boundary:values.filter(e=>e.hits===1).length,overlap:values.filter(e=>e.hits>2).length,
  orientation:values.filter(e=>e.hits===2&&e.sign!==0).length}
 console.log(geometry,inspection)
 assert.equal(geometry.boundary+geometry.overlap+geometry.orientation+geometry.collapsed,0)
 assert.equal(inspection.walls.length,1)
 assert(inspection.walls[0].mm>0)
 assert.equal(inspection.self.length,0)
 fs.writeFileSync(out+'手镯几何核对.json',JSON.stringify({illustrativeWidthMm:width,geometry,inspection},null,2))
})().catch(e=>{console.error(e);process.exitCode=1})
