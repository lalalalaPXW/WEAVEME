const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {unzipSync,strFromU8}=require('fflate')
const dir='deliverables/织纹实测/'
;(async()=>{
 fs.mkdirSync(dir,{recursive:true})
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1480,height:960}})
 p.setDefaultTimeout(65000)
 const issues=[]
 p.on('pageerror',e=>issues.push(e.message))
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
  issues.push(u.origin+u.pathname);return r.abort()
 })
 const start=async()=>{await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:85000});await click('开始创作')}
 try{
  await start()
  await p.locator('input[accept=".weaveme"]').setInputFiles('deliverables/动态防穿/同桥三坠.weaveme')
  await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
  await p.getByRole('button',{name:/首饰$/}).first().click()
  await p.getByRole('button',{name:/编辑自由结构/}).first().click()
  const rail=p.locator('dialog.railBench')
  await rail.locator('.railList button').nth(7).click()

  const before=await revision()
  const at=rail.getByLabel('挂接位置',{exact:true})
  const prior=await at.inputValue()
  await rail.getByText('同桥均排 · 3 条垂链',{exact:true}).click()
  await rail.getByLabel('均排起点').fill('50')
  await rail.getByLabel('均排终点').fill('51')
  await click('均匀排列垂链',rail)
  await rail.getByText(/仍有干涉/).first().waitFor({timeout:6000})
  assert.equal(await at.inputValue(),prior)
  await rail.getByLabel('均排起点').fill('18')
  await rail.getByLabel('均排终点').fill('82')
  await click('均匀排列垂链',rail)
  assert.equal(await at.inputValue(),'18')
  await click('撤回一步',rail)
  assert.equal(await at.inputValue(),prior)
  await click('恢复一步',rail)
  assert.equal(await at.inputValue(),'18')
  await click('预演摆动',rail)
  await p.waitForFunction(()=>Number(document.querySelector('.railBench .proofSurface canvas')?.dataset.flex)===30)
  await shot('均排预演')
  await click('停止摆动并复位',rail)
  await click('应用自由结构',rail)
  assert.equal(await revision(),before+1)
  await click('↶ 撤销');await click('↷ 重做')
  const saved=await save('等距三坠')
  const rows=saved.parts.at(-1).rails
  assert.equal(rows.length,10)
  const original=JSON.parse(strFromU8(unzipSync(fs.readFileSync('deliverables/动态防穿/同桥三坠.weaveme'))['project.json']))
  assert.deepEqual(rows.slice(7).map(r=>r.at).sort(),[.18,.5,.82])
  assert.deepEqual(saved.drapes,original.drapes)
  assert.deepEqual(rows.map(({at,...row})=>row),original.parts.at(-1).rails.map(({at,...row})=>row))
  console.log('30 links, invalid interval rejected, 18-50-82, rail and M05 undo/redo passed')
  assert.deepEqual(issues,[])
 }catch(e){console.error(issues,(await p.locator('body').innerText()).slice(-490));await p.screenshot({path:'.studio3/agent-fit/spacing-fail.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
