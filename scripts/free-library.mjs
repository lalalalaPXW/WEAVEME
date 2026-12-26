// Rebuild reference projects through the same engine and archive path as the application.
import {draft,catalog} from '../src/studio/sewingEngine.ts'
import {writeFileSync,mkdirSync} from 'node:fs'
import {designs} from '@freesewing/collection'
import {build} from 'esbuild'
import {pathToFileURL} from 'node:url'

const out='.studio3/FreeSewing'
mkdirSync(out,{recursive:true})
const runtime='.studio3/sewing-runtime.mjs'
await build({stdin:{contents:`
 export * from './src/modules/garments'
 export * from './src/modules/design-engine'
 export * from './src/modules/project-delivery'
 export * from './src/modules/surface/drape'
 export * from './src/studio/sewingAssembly'
`,resolveDir:process.cwd()},bundle:true,packages:'external',platform:'node',format:'esm',outfile:runtime})
const {fresh,DesignEngine,packProject,unpackProject,pairedDesigns,sewingAssembly,transferable,panelNet}=await import(pathToFileURL(runtime))
const {designs:items}=catalog()
const rows=['款式,原名,基准,原版版面数,已导入独立裁片数,未转入的原版版面,另附主体配缝工程,设计,制版代码,版本']
let total=0
for(const id of Object.keys(items)){
 const recipe={design:id,base:'A34',measurements:{},options:{}}
 const {svg,pieces}=draft(recipe)
 const info=designs[id].designConfig.data
 const ids=transferable(id,pieces)
 if(!ids.length)throw Error(id+' has no importable pieces')
 const auto=pairedDesigns.includes(id)
 for(const paired of auto?[false,true]:[false]){
  const template=sewingAssembly(id,paired?pieces:ids.map(i=>pieces[i]),paired)
  template.assembly.recipe=recipe
  const base={...fresh(),name:'FreeSewing · '+id+(paired?' · 主体缝合':' · 独立裁片')}
  const engine=new DesignEngine(base)
  const cmd={id:'draft',baseRevision:0,projectId:base.id,operations:[{type:'template',template}]}
  engine.preview(cmd)
  engine.execute(cmd,0)
  const bytes=await packProject(engine.getSnapshot())
  const {project}=await unpackProject(bytes)
  if(project.template.sections.length!==template.sections.length||!panelNet(project.template).tri.length)throw Error(id)
  writeFileSync(out+'/'+id+(paired?'-主体缝合':'')+'.weaveme',bytes)
  total++
 }
 writeFileSync(out+'/'+id+'.svg',svg)
 const omitted=pieces.filter((v,i)=>!ids.includes(i)).map(p=>p.name).join(' / ')
 rows.push([id,info.name,'A34',pieces.length,ids.length,omitted,auto?'是':'否',info.design,info.code,info.version].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(','))
}
writeFileSync(out+'/款式索引.csv','\uFEFF'+rows.join('\r\n'))
console.log('Native SVG files:',rows.length-1,'Verified projects:',total)
