// Local offline regression, from the project root. Uses only drawings made here.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {unzipSync,strFromU8}=require('fflate')
const out=process.env.WEAVEME_REGRESSION==='1'?'.studio3/bench-blender/legacy/':'deliverables/裁片与连接/'
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 try{
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>['file:','data:','blob:'].includes(new URL(r.request().url()).protocol)?r.continue():r.abort())
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
 await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href)
 p.setDefaultTimeout(18000)
 const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
 const modal=p.locator('.radialBench'),gem=name=>click(name,modal)
 const label=name=>modal.getByLabel(name,{exact:true})
 const section=name=>modal.locator('summary').filter({hasText:name}).first().click()
 const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
 const shot=async n=>{await p.waitForTimeout(720);await p.screenshot({path:out+n+'.png'})}
 const ready=()=>modal.locator('canvas[data-ready="1"]').first().waitFor({timeout:30000})
 const start=async kind=>{
  await p.reload()
  await click('开始创作')
  await p.getByRole('button',{name:/首饰$/}).first().click()
  await click(kind)
 }
 const save=async(n,apply)=>{
  await ready()
  await shot(n)
  const before=await rev()
  await gem(apply)
  assert.equal(await rev(),before+1)
  await click('↶ 撤销');await click('↷ 重做')
  await click('导出')
  const download=p.waitForEvent('download')
  await click('导出工程')
  const path=out+n+'.weaveme'
  await (await download).saveAs(path)
  const data=JSON.parse(strFromU8(unzipSync(fs.readFileSync(path))['project.json']))
  console.log(n,'reopened export',data.revision)
  return data.parts.at(-1)
 }
 await start('＋ 自由结构')
 await gem('＋ 素环')
 await gem('＋ 垂链')
 await label('挂接位置').fill('39')
 await label('显示侧').selectOption('左侧')
 await label('链节数').fill('7')
 await label('连接杆半径').fill('0.6')
 await gem('＋ 开口弧')
 await label('部件比例').fill('25')
 await modal.locator('.railList button').nth(1).click()
 await gem('镜像复制分支')
 await label('链节数').fill('5')
 await label('旋转角度').fill('-18')
 await gem('移除路径')
 assert(await modal.getByRole('button',{name:'应用自由结构'}).isDisabled())
 await gem('取消移除')
 await gem('移除路径')
 await gem('转挂到路径 1 并移除')
 assert.equal(await label('切换路径').locator('option').count(),4)
 await gem('撤回一步')
 assert.equal(await label('切换路径').locator('option').count(),5)
 await modal.locator('.railList button').first().click()
 await gem('倒转起点')
 assert.equal(await modal.locator('svg [data-join]').count(),4)
 const earring=await save('branches','应用自由结构')
 assert.equal(earring.rails[3].count,5)
 assert.equal(earring.rails[1].count,7)
 assert(!earring.ringSet)
 await start('＋ 自由结构')
 await label('首饰类别').selectOption('手镯')
 await gem('＋ 素环')
 await label('环口角度').fill('46')
 await label('线半径').fill('4')
 await label('节点 1 宽度').fill('158')
 await section('自由多边形与内孔')
 const draw=async(name,points)=>{
  await gem('画'+name)
  const board=label('自由截面画板')
  await board.evaluate(el=>el.scrollIntoView({block:'center'}))
  for(const pt of points){
   const xy=await board.evaluate((el,[x,y])=>{const q=new DOMPoint(x,y).matrixTransform(el.getScreenCTM());return [q.x,q.y]},pt)
   await p.mouse.click(...xy)
  }
  await gem('闭合'+name+' · '+points.length)
 }
 await draw('外轮廓',[[-28,-18],[18,-26],[32,4],[12,26],[-28,20]])
 await draw('内孔',[[-14,-9],[10,-11],[15,6],[-11,10]])
 await section('自绘截面与扭转')
 await gem('＋ 放样截面')
 await label('截面位置').fill('38')
 await label('截面大小').fill('148')
 await label('截面转角').fill('54')
 const hollow=await save('hollow','应用自由结构')
 assert.equal(hollow.rails[0].section.hole.length,4)
 await start('＋ 可编辑戒圈')
 await click('戒圈联动镶嵌')
 await section('戒头与戒底渐变')
 await label('戒头宽度').fill('165')
 await label('戒底宽度').fill('60')
 await section('戒臂开孔')
 await modal.getByLabel('按镶位开通孔').check()
 await label('镶位编号').selectOption('1R2')
 await gem('留空此位')
 await label('戒头宽度').fill('158')
 const ring=await save('taper','应用联动镶嵌')
 assert.equal(ring.band.contour[0].breadth,158)
 assert(ring.ringSet.stoneEdits['1R2'].omit)
 await p.addInitScript(()=>{
  const native=HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext=function(t,...args){return /webgl/.test(t)?null:native.call(this,t,...args)}
 })
 for(const [n,count] of [['taper',0],['hollow',1],['branches',5]]){
  await p.reload()
  await click('开始创作')
  await p.locator('input[accept=".weaveme"]').setInputFiles(out+n+'.weaveme')
  await click(count?'编辑自由结构 · '+count+' 条':'戒圈联动镶嵌')
  if(n==='branches')assert.equal(await modal.locator('svg [data-join]').count(),4)
  if(n==='hollow'){
   assert.equal(await label('环口角度').inputValue(),'46')
   await label('环口角度').fill('68')
   await gem('撤回一步')
   assert.equal(await label('环口角度').inputValue(),'46')
  }
  if(n==='taper'){
   await section('戒头与戒底渐变')
   assert.equal(await label('戒头宽度').inputValue(),'158')
  }
  await shot(n+'-flat')
  for(const width of [320,390,768]){
   await p.setViewportSize({width,height:844})
   assert(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
   if(width===390&&n==='branches')await shot('chain-mobile')
  }
  await p.setViewportSize({width:1440,height:900})
 }
 assert.deepEqual(errors,[])
 console.log('Chain, hollow hoop and tapered ring UI paths passed')
 }catch(e){console.log(errors,(await p.locator('body').innerText()).slice(-420));await p.screenshot({path:'.studio3/retained/rail-error.png'});throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
