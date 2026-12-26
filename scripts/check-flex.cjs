const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {unzipSync,strFromU8}=require('fflate')
const dir='deliverables/随边改款/'
;(async()=>{
 fs.mkdirSync(dir,{recursive:true})
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1480,height:960}})
 p.setDefaultTimeout(65000)
 const issues=[],calls=[],responses=[]
 p.on('pageerror',e=>issues.push(e.message))
 p.on('response',r=>{if(r.url()==='http://127.0.0.1:7834/advice'&&r.request().method()==='POST')responses.push(r.status())})
 const click=(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
 const revision=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
 const shot=async name=>{await p.waitForTimeout(450);await p.screenshot({path:dir+name+'.png'})}
 const download=async(name,button)=>{
  const wait=p.waitForEvent('download')
  await click(button);await (await wait).saveAs(dir+name)
 }
 const save=async name=>{
  await click('导出')
  await download(name+'.weaveme','导出工程')
  const zip=unzipSync(fs.readFileSync(dir+name+'.weaveme'))
  return JSON.parse(strFromU8(zip['project.json']))
 }
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('no camera')}})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(['file:','blob:','data:'].includes(u.protocol))return r.continue()
  if(u.origin==='http://127.0.0.1:7834'&&u.pathname==='/advice'){
   if(r.request().method()==='POST')calls.push(r.request().postDataJSON().tool)
   return r.continue()
  }
  issues.push(u.origin+u.pathname);return r.abort()
 })
 const start=async()=>{await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:85000});await click('开始创作')}
 try{
  if(!process.env.SKIP_COMPOSE){
   await start()
   await p.getByTitle('小梭 · 打开设计智能体').first().click()
   const input='设计一件墨绿不对称粗花呢裹身长大衣，象牙白大绒领，收腰，袖口和左侧下摆垂下金色长卷穗；沿正面第3层从第2点到第4点加5片象牙白花瓣叠片，垂长12%，错落40%；把正面第3层向右平移2%，下移1%，再配一对银色水滴环双链耳坠，右侧加逐节摆动垂链，节间弯角16度，无流苏'
   await p.getByLabel('对话与指令').fill(input)
   await click('发送')
   const proof=p.locator('.proofDetails')
   await proof.waitFor({timeout:335000})
   console.log('Model calls',calls,responses)
   assert.deepEqual(calls,['rails','garment']);assert.deepEqual(responses,[200,200])
   const report=await proof.innerText()
   console.log(report.slice(0,530))
   assert.match(report,/逐节摆动/);assert.match(report,/随动饰片 5 片/)
   await shot('整套起稿')
   const next=async text=>{await p.getByLabel('追加设计指令').fill(text);await click('追加预览')}
   await next('路径2逐节摆动22度')
   await p.getByText(/跨接|下级/).first().waitFor()
   await next('路径8节间弯角20度，路径8摆动上限35度')
   await proof.getByText(/已启用末端垂链/).first().waitFor()
   assert.equal(await revision(),0);await click('确认提交');assert.equal(await revision(),1)
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   const data=await save('逐节垂链')
   assert.equal(data.drapes.length,19)
   assert.equal(data.drapes.filter(l=>l.follow).length,5)
   const rows=data.parts.at(-1).rails
   assert.equal(rows.length,8)
   assert.equal(rows[7].swingLimit,35);assert.equal(rows[7].bendLimit,20)
   console.log('One confirmation for 19 layers, 5 followers, 8 rails, 35 and 20 degrees')
  }
  await start()
  await p.locator('input[accept=".weaveme"]').setInputFiles(dir+'逐节垂链.weaveme')
  await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
  await p.getByRole('button',{name:/首饰$/}).first().click()
  await p.getByRole('button',{name:/编辑自由结构/}).first().click()
  const rail=p.locator('dialog.railBench')
  await rail.locator('.railList button').nth(7).click()
  assert(await rail.getByLabel('逐节摆动',{exact:true}).isChecked())
  await click('预演摆动',rail)
  const board=rail.locator('.proofSurface canvas').first()
  await p.waitForFunction(()=>Number(document.querySelector('.railBench .proofSurface canvas')?.dataset.flex)===10)
  const a=await board.screenshot()
  await shot('垂链预演')
  const c=await board.screenshot()
  assert(!a.equals(c))
  await click('停止摆动并复位',rail)
  await rail.getByLabel('链节宽长比').fill('0.8')
  await rail.getByLabel('链线粗细').fill('6')
  const repair=rail.getByRole('button',{name:'收细至无干涉'})
  await repair.waitFor({timeout:9000})
  await shot('线材干涉')
  await repair.click()
  await repair.waitFor({state:'detached'})
  const r=Number(await rail.getByLabel('链线粗细').inputValue())
  assert(r<6&&r>=.4)
  console.log('10 moving links, initial interference detected, gauge reduced from 6 to',r)
  await shot('收细线材')
  await click('应用自由结构',rail)
  await click('↶ 撤销');await click('↷ 重做')
  const fixed=await save('垂链调线')
  assert.equal(fixed.parts.at(-1).rails[7].radius,r)
  assert(fixed.parts.at(-1).rails[7].radius<6)
  assert.equal(fixed.parts.at(-1).rails[7].bendLimit,20)
  assert.deepEqual(issues,[])
  console.log('Reload, swing, repair, undo, redo, export passed')
 }catch(e){console.error(issues,(await p.locator('body').innerText()).slice(-620));await p.screenshot({path:'.studio3/agent-fit/flex-fail.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
