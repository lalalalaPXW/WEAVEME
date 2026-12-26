// Headless smoke test for the self-contained file. Local test drawings only.
const {chromium}=require('playwright')
const {unzipSync,strFromU8}=require('fflate')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict'),fs=require('node:fs')
const out='.studio3/agent-fit/split-pin/'
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1440,height:940},serviceWorkers:'block'})
 const errors=[]
 try{
  p.setDefaultTimeout(16000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>['blob:','data:','file:'].includes(new URL(r.request().url()).protocol)?r.continue():r.abort())
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
  const start=async()=>{
   await p.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href)
   await click('开始创作')
  }
  const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
  const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
  const save=async(name,base)=>{
   assert.equal(await rev(),base+1)
   await click('↶ 撤销');await click('↷ 重做')
   await click('导出')
   const download=p.waitForEvent('download')
   await click('导出工程')
   const file=out+name+'.weaveme'
   await (await download).saveAs(file)
   const files=unzipSync(fs.readFileSync(file))
   return {project:JSON.parse(strFromU8(files['project.json'])),template:JSON.parse(strFromU8(files['templates/template.json']))}
  }
  await start()
  const paper=p.locator('.paperEdit'),base=await rev()
  await click('自由剪裁')
  await paper.getByLabel('剪裁节点').selectOption('9')
  await click('分片',paper)
  await paper.locator('circle[data-node="22"]').click()
  assert.equal(await paper.locator('polygon[data-panel]').count(),4)
  await paper.getByLabel('领底位置').fill('22.7')
  await click('调整当前领深',paper)
  await paper.getByText(/后领底 11.5%/).waitFor()
  await p.screenshot({path:out+'collar.png'})
  await click('应用自由剪裁',paper)
  const {template:t}=await save('split',base)
  for(const [side,depth] of [[t,.227],[t.backPanels,.115]]){
   assert.equal(side.sections.length,4)
   assert.equal(side.finishes.trim.length,16)
   assert.equal(new Set(side.finishes.trim.map(e=>e[0])).size,2)
   assert.equal(side.sections.flat().filter(([x,y])=>x===.5&&Math.abs(y-depth)<1e-7).length,2)
  }
  console.log('Two joined panels per neckline, 16 edges each, front 22.7%, back 11.5%, undo and redo OK')
  await start()
  const modal=p.locator('.radialBench'),gem=name=>click(name,modal)
  await p.getByRole('button',{name:/首饰$/}).first().click()
  const initial=await rev()
  await click('＋ 自由结构')
  await gem('＋ 素环');await gem('＋ 垂链')
  const rods=()=>modal.locator('svg [data-join]').evaluateAll(els=>els.map(e=>e.getAttribute('d').match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(Number)))
  const prior=await rods()
  assert.equal(prior.length,2)
  await gem('倒转起点')
  await modal.getByText('当前挂在终点').waitFor()
  const after=await rods()
  assert.equal(after.length,prior.length)
  prior.flat().forEach((v,i)=>assert(Math.abs(v-after.flat()[i])<.001))
  await gem('换端挂接')
  await modal.getByText('当前挂在起点').waitFor()
  await gem('撤回一步')
  await modal.getByText('当前挂在终点').waitFor()
  await modal.locator('canvas[data-ready="1"]').first().waitFor({timeout:30000})
  await p.screenshot({path:out+'end.png'})
  await gem('应用自由结构')
  const {project}=await save('pin',initial)
  assert.equal(project.parts.at(-1).rails[1].pinEnd,true)
  await p.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(t,...args){return /webgl/.test(t)?null:original.call(this,t,...args)}
  })
  await start()
  await p.locator('input[accept=".weaveme"]').setInputFiles(out+'pin.weaveme')
  await click('编辑自由结构 · 2 条')
  await modal.locator('.railList button').nth(1).click()
  await modal.getByText('当前挂在终点').waitFor()
  assert.equal((await rods()).length,2)
  for(const width of [390,320]){
   await p.setViewportSize({width,height:844})
   assert(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
  }
  console.log('Mirrored connectors, 3D preview, swap and undo, exported pin, 2D reload, 390/320 px OK')
  assert.deepEqual(errors,[])
 }catch(e){
  console.log(errors,(await p.locator('body').innerText()).slice(-420))
  await p.screenshot({path:out+'failure.png'})
  throw e
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
