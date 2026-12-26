// Reproduce an editable study and the original material instructions for each design.
import {build} from 'esbuild'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {draft,catalog} from '../src/studio/sewingEngine.ts'
import assert from 'node:assert/strict'
const dir='deliverables/联合创作',work='.studio3/fit25'
mkdirSync(work,{recursive:true})
mkdirSync(dir+'/试缝',{recursive:true})
const bundle=work+'/studies.mjs'
await build({stdin:{contents:`
 export * from './src/modules/design-engine'
 export * from './src/modules/garments'
 export * from './src/modules/project-delivery'
 export * from './src/modules/surface/drape'
 export * from './src/studio/sewingAssembly'
 export * from './src/studio/sewingStudies'
`,resolveDir:process.cwd()},outfile:bundle,bundle:true,platform:'node',packages:'external',format:'esm'})
const {fresh,DesignEngine,packProject,unpackProject,panelNet,pairedDesigns,sewingAssembly,studies,assembleStudy,studyScope,cutPlan,unfold}=await import(pathToFileURL(bundle))
const result=[],cutRows=[['款式','原版裁片','材料','份数','方向','对折','轮廓']]
for(const design of Object.keys(catalog().designs)){
 const recipe={design,base:'A34',measurements:{},options:{}}
 const {pieces}=draft(recipe)
 const cuts=cutPlan(pieces)
 for(const row of cuts)cutRows.push([design,...Object.values(row)])
 const plan=studies[design]
 const folds=pieces.flatMap(p=>{try{const expanded=unfold(p);sewingAssembly(design,[expanded],false);return[p.name]}catch{return []}})
 const paired=pairedDesigns.includes(design)
 const record={design,cuts,folds,scope:paired?'主体配缝':plan?studyScope(design):'单片与展开',title:plan?.title??(paired?'已有主体工程':folds.length?'可按折线展开':'原版独立裁片')}
 if(plan||folds.length&&!paired){
  const {template,measurements}=plan?assembleStudy(pieces,plan):{template:sewingAssembly(design,pieces.filter(p=>folds.includes(p.name)).map(unfold),false),measurements:[]}
  template.assembly.recipe=recipe
  if(plan)assert(template.stitches.length)
  const p={...fresh(),name:design+' · '+record.title},engine=new DesignEngine(p)
  const cmd={id:'study',projectId:p.id,baseRevision:p.revision,operations:[{type:'template',template}]}
  engine.preview(cmd);engine.execute(cmd,0)
  const bytes=await packProject(engine.getSnapshot())
  const {project}=await unpackProject(bytes)
  assert.equal(project.revision,1)
  assert(panelNet(project.template).tri.length>0)
  record.segments=template.stitches.length
  record.lengths=measurements.map(({l,r})=>[l,r].map(v=>+v.toFixed(2)))
  record.file='试缝/'+design+'.weaveme'
  writeFileSync(dir+'/'+record.file,bytes)
 }else record.file='../多项迁移/FreeSewing/'+design+(paired?'-主体缝合':'')+'.weaveme'
 assert(readFileSync(dir+'/'+record.file).length>0)
 result.push(record)
}
assert.equal(result.length,73)
const csv=cutRows.map(r=>r.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',')).join('\r\n')
writeFileSync(dir+'/裁剪清单.csv','\uFEFF'+csv)
writeFileSync(dir+'/款式核对.json',JSON.stringify(result,null,2))
console.log(result.length,'designs,',cutRows.length-1,'material entries,',result.reduce((s,r)=>s+r.folds.length,0),'folds,',result.filter(v=>v.file.startsWith('试缝/')).length,'new studies')

