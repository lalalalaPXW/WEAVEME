import {build} from 'esbuild'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const dir='.studio3/gc-check/'
await build({stdin:{contents:`
 export * from './src/modules/garments'
 export * from './src/modules/design-engine'
 export * from './src/modules/project-delivery'
 export * from './src/modules/surface/drape'
 export * from './src/studio/patternExchange'
`,resolveDir:process.cwd()},bundle:true,packages:'external',platform:'node',format:'esm',outfile:dir+'test.mjs'})
const {fresh,DesignEngine,packProject,unpackProject,importPattern,panelNet}=await import(pathToFileURL(dir+'test.mjs'))
const library=JSON.parse(readFileSync('vendor/garmentcode/samples.json','utf8'))
let errors=0
const samples=readdirSync(dir).filter(n=>n.endsWith('.json'))
if(samples.length!==47)throw Error('Expected 47 generated inputs')
for(const name of samples){
 const raw=JSON.parse(readFileSync(dir+name,'utf8'))
 try{
  const {deepStrictEqual}=await import('node:assert/strict')
  deepStrictEqual(library[name.slice(0,-5)],raw)
  const template=importPattern(raw),p={...fresh(),name:'GarmentCode · '+name.slice(0,-5)},engine=new DesignEngine(p)
  const cmd={id:'gc',baseRevision:0,projectId:p.id,operations:[{type:'template',template}]}
  engine.preview(cmd);engine.execute(cmd,0)
  const data=await packProject(engine.getSnapshot())
  const {project}=await unpackProject(data)
  const mesh=panelNet(project.template)
  if(!mesh.tri.length||!mesh.seams.length||project.template.sections.length!==Object.keys(raw.pattern.panels).length)throw Error('structure')
  writeFileSync(dir+name.slice(0,-5)+'.weaveme',data)
  console.log('pass',name,template.sections.length,template.stitches.length)
 }catch(e){console.log('FAIL',name,e.message);errors++}
}
process.exitCode=errors?1:0
