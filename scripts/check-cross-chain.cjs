const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {unzipSync,strFromU8}=require('fflate')
const dir='deliverables/动态防穿/'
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
   const input='设计一件墨绿不对称粗花呢裹身长大衣，象牙白大绒领，收腰，袖口和左侧下摆垂下金色长卷穗；沿正面第3层从第2点到第4点加5片象牙白花瓣叠片，垂长12%，错落40%；把正面第3层向右平移2%，下移1%，再配一对银色水滴环双链耳坠，右侧加两条逐节摆动垂链，节间弯角16度，无流苏'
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
   await next('路径9挂接29%')
   await proof.getByText(/跨链干涉/).first().waitFor({timeout:12000})
   await shot('预览冲突')
   await next('路径9错开挂点，路径8节间弯角20度，路径8摆动上限35度')
   await proof.getByText(/跨链干涉/).first().waitFor({state:'detached',timeout:12000})
   await proof.getByText(/已启用末端垂链/).first().waitFor()
   assert.equal(await revision(),0);await click('确认提交');assert.equal(await revision(),1)
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   const data=await save('同桥双坠')
   assert.equal(data.drapes.length,19)
   assert.equal(data.drapes.filter(l=>l.follow).length,5)
   const rows=data.parts.at(-1).rails
   assert.equal(rows.length,9)
   assert.equal(rows[8].parent,6);assert.equal(rows[7].parent,6)
   assert.notEqual(rows[7].at,rows[8].at)
   console.log('Agent moved second pendant to',rows[8].at)
   assert.equal(rows[7].swingLimit,35);assert.equal(rows[7].bendLimit,20)
   console.log('One confirmation for 19 layers, 5 followers, 9 rails, 35 and 20 degrees')
  }
  await start()
  await p.locator('input[accept=".weaveme"]').setInputFiles(dir+'同桥双坠.weaveme')
  await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
  await p.getByRole('button',{name:/首饰$/}).first().click()
  await p.getByRole('button',{name:/编辑自由结构/}).first().click()
  const rail=p.locator('dialog.railBench')
  await rail.locator('.railList button').nth(7).click()
  assert(await rail.getByLabel('逐节摆动',{exact:true}).isChecked())
  await click('预演摆动',rail)
  const board=rail.locator('.proofSurface canvas').first()
  await p.waitForFunction(()=>Number(document.querySelector('.railBench .proofSurface canvas')?.dataset.flex)===20)
  const a=await board.screenshot()
  await shot('垂链预演')
  const c=await board.screenshot()
  assert(!a.equals(c))
  await click('停止摆动并复位',rail)
  await rail.locator('.railList button').nth(8).click()
  const slider=rail.getByLabel('挂接位置',{exact:true})
  const before=await slider.inputValue()
  await slider.fill('29')
  const repair=rail.getByRole('button',{name:'错开冲突挂点',exact:true})
  await repair.waitFor({timeout:8000})
  await shot('同点干涉')
  await repair.click()
  await repair.waitFor({state:'detached'})
  assert.equal(await slider.inputValue(),before)
  await click('撤回一步',rail);await repair.waitFor()
  await click('恢复一步',rail);await repair.waitFor({state:'detached'})
  await click('复制垂链并错开挂点',rail)
  assert.equal(await rail.locator('.railList button').count(),10)
  const third=await slider.inputValue()
  assert.notEqual(third,before)
  await shot('三坠错位')
  await click('应用自由结构',rail)
  await click('↶ 撤销');await click('↷ 重做')
  const saved=await save(process.env.SKIP_COMPOSE?'../../.studio3/agent-fit/recheck-28':'同桥三坠')
  const chains=saved.parts.at(-1).rails
  if(process.env.SKIP_COMPOSE){
   const reference=unzipSync(fs.readFileSync(dir+'同桥三坠.weaveme'))
   assert.deepEqual(chains,JSON.parse(strFromU8(reference['project.json'])).parts.at(-1).rails)
  }
  assert.equal(chains.length,10)
  assert.equal(chains[9].at,Number(third)/100)
  assert.equal(new Set(chains.slice(7).map(r=>r.at)).size,3)
  console.log('20 moving links, repair and duplicate offsets',before,third,'both levels of undo + redo verified')
  assert.deepEqual(issues,[])
 }catch(e){console.error(issues,(await p.locator('body').innerText()).slice(-620));await p.screenshot({path:'.studio3/agent-fit/cross-fail.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
