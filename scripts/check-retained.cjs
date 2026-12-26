// Run from the workspace root. The optional second path selects an archived offline build.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const out=process.env.WEAVEME_REGRESSION==='1'?'.studio3/bench-blender/legacy/':'deliverables/裁片与连接/',old=!!process.argv[2]
const bundle=require('esbuild').buildSync({stdin:{contents:`
export {fresh,object} from './src/modules/garments'
export {packProject,unpackProject} from './src/modules/project-delivery'
export {resizeByCommand} from './src/studio/sizeCommands'
`,resolveDir:process.cwd()},platform:'node',format:'cjs',bundle:true,write:false})
const lib={}
new Function('module','require',bundle.outputFiles[0].text)(lib,require)
const {fresh,object,packProject,unpackProject,resizeByCommand}=lib.exports
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const source=fresh()
 source.template=resizeByCommand(source.template,['袖长缩短8%','袖口宽收窄5%'])
 source.template.panelFabric=[null,{kind:'牛仔斜纹',angle:38,color:'#1e465d',surcharge:30},null]
 source.parts[2].color='#354658'
 source.parts[3].color='#ac3824'
 source.parts[0].seams=[{side:'front',curve:[.61,.53,.68,.56],color:'#6e8981'},{side:'back',curve:[.58,.63,.52,.6],color:'#405a62'}]
 source.parts.push({...object('print','W →','front0',5),rotationDeg:-12})
 fs.writeFileSync(out+'input.weaveme',await packProject(source))
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 try{
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>['file:','data:','blob:'].includes(new URL(r.request().url()).protocol)?r.continue():r.abort())
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
 await p.goto(require('node:url').pathToFileURL(process.argv[2]||'deliverables/WEAVEME-工作室-v5.html').href)
 p.setDefaultTimeout(16000)
 const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
 const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
 const shot=async n=>{await p.waitForTimeout(1150);await p.screenshot({path:out+n+'.png'})}
 const load=async n=>{
  await click('开始创作')
  await p.locator('input[accept=".weaveme"]').setInputFiles(out+n+'.weaveme')
  await p.locator('#design text').filter({hasText:'W →'}).waitFor({state:'attached'})
 }
 await load('input')
 if(!old)await shot('input')
 const paper=p.locator('.paperEdit')
 const edit=async()=>{
  await click('自由剪裁')
  const field=paper.getByLabel('剪裁节点')
  await field.selectOption(String(await field.locator('option').count()-2))
  await paper.getByLabel('纵向位置').press('ArrowLeft')
 }
 await edit()
 await click('关闭　×',p.getByRole('dialog'))
 assert.equal(await rev(),0)
 await edit()
 await click('应用自由剪裁',paper)
 assert.equal(await rev(),1)
 await shot(old?'before':'front')
 const trim=()=>p.locator('#design [stroke="#ac3824"],#design [fill="#ac3824"]').count()
 console.log('trim paths',await trim())
 if(old){
  assert.equal(await trim(),0)
  await click('3D 环视')
  const view=p.locator('.orbit')
  await view.getByRole('button',{name:'保存视图',disabled:false}).waitFor()
  await click('右侧',view)
  await p.waitForTimeout(800)
  await view.locator('canvas').first().screenshot({path:out+'before-side.png'})
  return
 }
 assert(await trim())
 await click('↶ 撤销')
 assert(await trim())
 await click('↷ 重做')
 await click('背面',p.locator('.switch'))
 await shot('back')
 assert(await trim())
 await click('正面',p.locator('.switch'))
 await click('3D 环视')
 const view=p.locator('.orbit')
 await view.getByRole('button',{name:'保存视图',disabled:false}).waitFor()
 for(const side of ['正面','右侧','背面','左侧']){
  await click(side,view)
  await p.waitForTimeout(800)
  const canvas=view.locator('canvas').first()
  await canvas.screenshot({path:out+'orbit-'+side+'.png'})
  if(side.endsWith('侧')){
   const count=await canvas.evaluate(c=>{
    const {data}=c.getContext('2d').getImageData(370,480,60,75)
    let exposed=0
    for(let i=0;i<data.length;i+=4)if(data[i+3]<90||data[i]>data[i+2]+12)exposed++
    return exposed
   })
   console.log(side,'hip ROI missing or stand-coloured pixels',count)
   assert.equal(count,0)
  }
 }
 await click('关闭　×',p.getByRole('dialog'))
 await click('导出')
 const download=p.waitForEvent('download')
 await click('导出工程')
 await (await download).saveAs(out+'top.weaveme')
 const {project}=await unpackProject(fs.readFileSync(out+'top.weaveme'))
 assert.deepEqual(project.parts,source.parts)
 assert(project.template.backPanels)
 assert.equal(project.template.finishes.trim.length,16)
 assert.equal(project.template.backPanels.finishes.trim.length,16)
 await p.addInitScript(()=>{
  const native=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(t,...args){return /webgl/.test(t)?null:native.call(this,t,...args)}
 })
 await p.reload()
 await load('top')
 assert(await trim())
 await click('曲线裁片')
 const dialog=p.getByRole('dialog')
 await dialog.locator('input[type=color]').fill('#923c34')
 const prior=await rev()
 await click('确认分色',dialog)
 assert.equal(await rev(),prior+1)
 await click('↶ 撤销')
 await p.setViewportSize({width:390,height:844})
 await shot('fallback')
 await click('自由剪裁')
 assert(await paper.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
 await shot('mobile')
 await click('背面衣片',paper)
 await paper.getByLabel('领底位置').fill('13.2')
 await click('调整当前领深',paper)
 await click('应用自由剪裁',paper)
 assert(await trim())
 await click('背面',p.locator('.switch'))
 await p.waitForTimeout(650)
 const trimPath=await p.locator('#design [stroke="#ac3824"]').first().getAttribute('d')
 assert(trimPath.includes('79.2'))
 await shot('mobile-back')
 assert.deepEqual(errors,[])
 console.log('Conversion, undo, redo, orbit, archive and fallback passed')
 }catch(e){console.log(errors,(await p.locator('body').innerText()).slice(-350));await p.screenshot({path:'.studio3/retained/error.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
