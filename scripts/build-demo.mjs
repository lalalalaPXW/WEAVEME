import {build} from 'vite'
import {cp,mkdir,readdir,copyFile,readFile,writeFile} from 'node:fs/promises'

const server=process.argv.includes('--server')
const out=server?'dist-demo':process.argv.includes('--local')?'dist':'docs'
const deps=new URL('../node_modules/',import.meta.url)
const modules=await import('node:fs').then(({existsSync})=>existsSync(deps)?'node_modules':'../../node_modules')
const {ring3,...extra}=JSON.parse(await readFile('vendor/jewelry.json','utf8'))
await build({mode:'demo',define:{'import.meta.env.VITE_STATIC':JSON.stringify(!server)},base:'./',publicDir:false,build:{outDir:out},
 plugins:[{name:'weaveme-guest-entry',enforce:'pre',
 load(id){
  if(id.replaceAll('\\','/').endsWith('/vendor/jewelry.json'))return JSON.stringify({ring3})
 },
 transformIndexHtml:{order:'pre',handler(html){
  return html.replace('/src/main.tsx','/src/demo.tsx')
   .replace('<title>WEAVEME · 设计工作室</title>','<title>WEAVEME · 织我 ｜在线试色与设计</title><meta name="description" content="定制一件衣服或戒指。转动三维模型，用小梭起稿、搭配三色，一键分享。免登录。">')
   .replace('<div id="root"></div>','<div id="root"><div class="demoBoot" style="padding:15vh 8vw;font:18px system-ui;color:#214e41"><b>𝕎　WEAVEME　织我</b><p>正在打开三维设计台…</p><noscript>请启用 JavaScript 以开始设计。</noscript></div></div>')
 }} }]})
await writeFile(out+'/assets/collection.json',JSON.stringify(extra))
for(const name of ['pose','depth','studio.hdr'])await cp('public/'+name,out+'/'+name,{recursive:true})
await mkdir(out+'/notices',{recursive:true})
await copyFile(modules+'/@decartai/sdk/LICENSE',out+'/notices/DecartSDK-LICENSE.txt')
await copyFile(modules+'/livekit-client/LICENSE',out+'/notices/LiveKit-LICENSE.txt')
for(const dir of ['vendor','deliverables','src/studio/samples']){
 for(const file of await readdir(dir))if(/(?:LICENSE|ThirdPartyNotices)\.txt$/.test(file))
  await copyFile(dir+'/'+file,out+'/notices/'+file)
}
await copyFile('vendor/webarkit/OneEuroFilter.ts',out+'/notices/OneEuroFilter.ts.txt')
for(const source of ['vendor/bridges/hand.ts','vendor/bridges/portrait.ts','vendor/bridges/blender.py','src/modules/surface/constraints.ts','vendor/bridges/ears.ts','vendor/bridges/expand.ts','vendor/jewelcraft/lib/gemlib.py','scripts/jewelcraft-gems.py','src/studio/gemLibrary.ts','src/studio/gemReport.ts','src/studio/GemLibraryPicker.tsx','src/studio/gemRow.ts','src/studio/RowBench.tsx','src/studio/rowCommands.ts','src/studio/GemOptics.ts','src/studio/goldsmith.ts','vendor/jewelcraft/jewelry.ts','vendor/fashioncraft/apparelDxf.ts','vendor/qwen/hybrid.ts','vendor/exo/industrialGradeRules.js','src/studio/StoneMap.tsx','vendor/lilivy/ring.ts','src/contracts/ringSeats.ts','src/contracts/wireSection.ts','src/studio/WireSection.tsx','src/studio/ProfileTool.tsx','src/studio/jewelInspection.ts','src/studio/railSweep.ts','src/studio/loft.ts','src/studio/railEdit.ts','src/studio/rails.ts','src/studio/RailBench.tsx','src/studio/contour.ts','src/studio/ContourBench.tsx','src/studio/shapeCommands.ts','src/studio/RingBand.tsx','src/studio/RingDesigner.tsx','src/studio/MaterialFactory.ts']){
 await copyFile(source,out+'/notices/'+source.split('/').pop()+'.txt')
}
await writeFile(out+'/.nojekyll','')
console.log('WEAVEME ready in '+out)
