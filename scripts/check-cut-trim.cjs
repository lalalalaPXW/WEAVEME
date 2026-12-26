// Edge, real offline workspace, no user files, no camera or external network.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const out='deliverables/随动叠搭/'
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
     const q=r.request().postDataJSON();assert.equal(q.tool,'garment');assert.ok(!q.question.includes('缝合'));requests++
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
  const dialog=p.getByRole('dialog'),editor=p.locator('.drapeEditor')
  const agent=()=>p.getByTitle('小梭 · 打开设计智能体').first().click()
  const send=async text=>{await p.getByLabel('对话与指令').fill(text);await click('发送')}
  const append=async text=>{await p.getByLabel('追加设计指令').fill(text);await click('追加预览')}
  const proof=p.locator('.proofDetails')
  const commit=async before=>{
   assert.equal(await rev(),before)
   await click('确认提交')
   if(await dialog.isVisible())await click('关闭　×',dialog)
   assert.equal(await rev(),before+1)
   await click('↶ 撤销');await click('↷ 重做')
  }
  const template=file=>JSON.parse(strFromU8(unzipSync(fs.readFileSync(out+file+'.weaveme'))['templates/template.json']))
  const reload=async file=>read('随动叠搭/'+file)
  const original='单侧开衩'
  const before=JSON.parse(strFromU8(unzipSync(fs.readFileSync(out+original+'.weaveme'))['project.json']))
  await reload(original)
  const start=await rev()
  await click('版型');await click('立体叠搭')
  await click('沿原裁片加饰',editor)
  await editor.locator('line[data-edge="13"]').click()
  assert.equal(await editor.getByLabel('当前节点').inputValue(),'13')
  await editor.getByLabel('连续边数').fill('5')
  await shot('裁片选边')
  await click('沿边加流苏',editor)
  await click('卷穗',editor)
  await editor.getByLabel('穗长',{exact:true}).fill('8')
  await editor.getByLabel('密度',{exact:true}).fill('36')
  await editor.getByLabel('主色',{exact:true}).fill('#d2a76a')
  await shot('下摆卷穗')
  assert.equal(await rev(),start)
  await click('应用到作品')
  assert.equal(await rev(),start+1)
  await click('↶ 撤销');await click('↷ 重做')
  const at=await rev()
  await agent();await send('沿背面第 1 片从第 14 点到第 19 点加金色褶带')
  await proof.getByText(/原裁片和缝边保持不变/).waitFor()
  await shot('反面沿边')
  await commit(at)
  const name='沿摆卷穗长衣'
  const design=await save(name)
  const t=template(original)
  assert.deepEqual(template(name),t)
  assert.deepEqual(design.drapes.slice(0,-2),before.drapes)
  const [front,rear]=design.drapes.slice(-2)
  assert.equal(front.fringeStyle,'卷穗')
  assert.equal(front.density,36)
  assert.equal(front.size,.08)
  assert.equal(rear.kind,'褶带')
  assert.equal(rear.color,'#d2a76a')
  assert.equal(rear.side,'back')
  assert.equal(front.nodes.length,rear.nodes.length)
  for(const [i,[x,y]] of front.nodes.entries()){
   assert(Math.abs(1-x-rear.nodes[i][0])<1e-6)
   assert.equal(y,rear.nodes[i][1])
  }
  assert.deepEqual(front.nodes[0].slice(0,2),t.sections[0][13])
  assert.deepEqual(front.nodes.at(-1).slice(0,2),t.sections[0][18])
  await reload(name)
  await p.getByRole('button',{name:/立体$/}).first().click()
  await click('缝合垂坠')
  await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
  await p.getByText(/15 层立体叠搭/).waitFor()
  await p.waitForTimeout(1800)
  await click('暂停解算')
  await shot('沿摆试缝')
  assert.equal(requests,0)
  console.log('Front cuff-like hem on paper, reflected rear trim via agent, all prior layers and 14 seams intact.')
  assert.deepEqual(issues,[])
 }catch(e){
  await p.screenshot({path:'.studio3/agent-fit/borderError.png'})
  console.error((await p.locator('body').innerText()).slice(-420))
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
