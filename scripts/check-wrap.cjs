// Edge, real offline workspace, no user files, no camera or external network.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const out='deliverables/动态细节/'
const path=require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href
const model=false
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:960},hasTouch:true})
 const issues=[]
 let requests=0
 try{
  p.setDefaultTimeout(28000)
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(['blob:','data:','file:'].includes(u.protocol))return r.continue()
   if(model&&u.origin==='http://127.0.0.1:7834'&&u.pathname==='/advice'){
    if(r.request().method()==='POST'){
     assert.equal(r.request().postDataJSON().tool,'garment');requests++
    }
    return r.continue()
   }
   return r.abort()
  })
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
  const click=(name,scope=p)=>scope.getByRole('button',{name,exact:true}).first().click()
  const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
  const shot=async name=>{await p.waitForTimeout(950);await p.screenshot({path:out+name+'.png'})}

  const save=async name=>{
   await click('导出')
   const dl=p.waitForEvent('download')
   await click('导出工程')
   const file=out+name+'.weaveme'
   await (await dl).saveAs(file)
   return JSON.parse(strFromU8(unzipSync(fs.readFileSync(file))['project.json']))
  }
  const read=async file=>{
   await p.goto(path);await p.reload();await click('开始创作')
   await p.locator('input[accept=".weaveme"]').setInputFiles('deliverables/'+file+'.weaveme')
   await p.locator('#design image[data-drape]').waitFor({state:'attached'})
  }

  const go=()=>p.getByRole('button',{name:/立体$/}).first().click()
  const name='动态细节/金穗长衣',page=p.locator('.wrapPanel')
  await read(name);const r=await rev()
  await go()
  await page.locator('summary').click()
  await click('选中肩袖和侧缝')
  const check=()=>page.locator('[role=button][aria-pressed="true"]').count()
  assert.equal(await check(),16)
  await page.getByRole('button',{name:'边 5',exact:true}).click()
  assert.equal(await check(),15)
  await click('预览试缝')
  await p.getByText(/缝合前后片 · 15 条边/).waitFor()
  assert.equal(await rev(),r)
  await click('放弃试缝')
  assert.equal(await check(),0)
  await click('选中肩袖和侧缝')
  await click('预览试缝')
  await p.getByText(/缝合前后片 · 16 条边/).waitFor()
  await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
  await p.waitForTimeout(2200);await click('暂停解算')
  await shot('试缝')
  assert.equal(await rev(),r)
  await click('应用这组缝边')
  assert.equal(await rev(),r+1)
  await click('↶ 撤销')
  await click('↷ 重做')
  await save('围合长衣')
  const zip=f=>unzipSync(fs.readFileSync(out+f+'.weaveme'))
  const result=zip('围合长衣')
  const shirt=JSON.parse(strFromU8(result['templates/template.json']))
  assert.equal(shirt.wrapEdges.length,16)
  assert.deepEqual(JSON.parse(strFromU8(result['project.json'])).drapes,JSON.parse(strFromU8(zip('金穗长衣')['project.json'])).drapes)
  await read('动态细节/围合长衣');await go()
  await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
  await p.waitForTimeout(3800);await click('暂停解算')
  for(const face of ['正面','侧面','背面']){
   await click(face,p.locator('.orbit'))
   await p.waitForTimeout(1900);await shot('围合'+face)
  }
  assert.deepEqual(issues,[]);assert.equal(requests,0)
  console.log('15-edge cancel, 16-edge commit, undo/redo, identical layers and three reloaded views passed.')
 }catch(e){
  await p.screenshot({path:'.studio3/agent-fit/wrapError.png'})
  console.error((await p.locator('body').innerText()).slice(-410))
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
