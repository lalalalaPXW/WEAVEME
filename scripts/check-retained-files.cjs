// Read data through the application schema. Only project data is consumed.
const {buildSync}=require('esbuild'),fs=require('node:fs'),assert=require('node:assert/strict')
const bundle=buildSync({entryPoints:['src/modules/project-delivery/index.ts'],bundle:true,write:false,platform:'node',format:'cjs'})
const mod={}
new Function('module','require',bundle.outputFiles[0].text)(mod,require)
const {packProject,unpackProject}=mod.exports
;(async()=>{
 const path=require('node:path')
 let count=0
 const base=process.argv[2]||process.cwd()
 for(const folderName of ['deliverables','src/studio/samples']){
  const root=path.join(base,folderName)
  const entries=fs.readdirSync(root,{recursive:true,withFileTypes:true})
  for(const entry of entries.filter(f=>f.isFile()&&f.name.endsWith('.weaveme'))){
   const filename=entry.name,dir=entry.parentPath+path.sep,folder=path.basename(entry.parentPath)
   const {project,files}=await unpackProject(fs.readFileSync(dir+filename))
   const reopened=await unpackProject(await packProject(project,files))
   assert.deepEqual(reopened.project,project)
   for(const [id,bytes] of Object.entries(files))assert.deepEqual(reopened.files[id],bytes)
   if(folder==='深度复用'&&['网格回传.weaveme','衣片定帧.weaveme'].includes(filename)){
    const buf=Buffer.from(reopened.files[project.model.assetId])
    assert.equal(buf.toString('ascii',0,4),'glTF')
    assert.equal(buf.readUInt32LE(8),buf.length)
    const gltf=JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)))
    const prim=gltf.meshes[0].primitives[0],pos=gltf.accessors[prim.attributes.POSITION]
    const sequence=filename.startsWith('衣片')
    assert.equal(gltf.accessors[prim.indices].count,(sequence?2830:3072)*3)
    assert.equal(pos.count,sequence?1540:1649)
    if(sequence)assert([...pos.min,...pos.max].every(v=>Math.abs(v)<=1.0001))
    else{
     assert.equal(gltf.accessors[prim.attributes.TEXCOORD_0].count,pos.count)
     assert.equal(gltf.images.length,1)
     assert.equal(typeof gltf.images[0].bufferView,'number')
     assert(!gltf.images[0].uri)
    }
   }
   count++
   console.log(filename,project.parts.length,'parts',project.drapes?.length??0,'overlays',project.assets.length,'assets')
  }
 }
 console.log('read, repacked and compared',count,'projects')
 if(count<307)throw new Error('missing archive fixtures')
})().catch(e=>{console.error(e);process.exitCode=1})
