// Edge, real offline workspace, no user files, no camera or external network.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const out='deliverables/动态细节/'
const path=require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href
const model=process.env.WEAVEME_QWEN==='1'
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
  if(!process.env.SKIP_MANUAL){
   await read('一句成衣/fog')
   const start=await rev()
   await click('立体叠搭')
   const list=editor.getByLabel('当前叠搭层')
   await list.selectOption({index:10})
   assert.match(await list.locator('option:checked').innerText(),/^2 · 叠片/)
   await click('沿选中边加饰',editor)
   await editor.getByLabel('当前节点').selectOption({index:2})
   await editor.getByLabel('连续边数').fill('2')
   await shot('沿边')
   await click('沿边加褶带',editor)
   await editor.getByLabel('带宽',{exact:true}).fill('4.5')
   await click('应用到作品')
   assert.equal(await rev(),start+1)
   const old=await save('沿边折褶')
   assert.equal(old.drapes.length,15)
   assert.equal(old.drapes[14].kind,'褶带')
   assert.deepEqual(old.drapes[14].nodes[0],old.drapes[2].nodes[2])
   assert.deepEqual(old.drapes[14].nodes.at(-1),old.drapes[2].nodes[4])
   await read('动态细节/沿边折褶')
   const before=await rev()
   await agent();await send('把袖口流苏改成香槟金卷穗，加长 25%')
   await proof.getByText(/本机局部改稿.*2 层/).waitFor()
   await append('密度改成 48，方向改为 15 度')
   await proof.getByText(/密度 48/).first().waitFor()
   await shot('局部改稿')
   await append('沿正面第 1 层从第 5 点到第 7 点加象牙白绒边')
   await proof.getByText(/新增绒边/).waitFor()
   await commit(before)
   const next=await save('金穗长衣')
   assert.equal(next.drapes.length,16)
   for(let i=0;i<15;i++){
    const l=old.drapes[i]
    assert.deepEqual(next.drapes[i],[11,12].includes(i)?{...l,size:l.size*1.25,color:'#d8bb84',fringeStyle:'卷穗',density:48,angle:15}:l)
   }
   assert.equal(requests,0)
   console.log('Old handwork kept. Three local rounds, one revision. 15 to 16 layers.')
  }
  if(model){
   await p.goto(path);await p.reload();await click('开始创作')
   const start=await rev()
   await agent()
   await send('设计一件酒红色不对称裹身长大衣，粗花呢，象牙白大绒领，腰间斜向收褶，袖口垂下金色绞穗')
   await proof.getByText(/Qwen3/).waitFor({timeout:175000})
   console.log(await proof.innerText())
   await append('把左袖口流苏换成冰蓝，长度增加 30%')
   await proof.getByText(/本机局部改稿.*1 层/).waitFor()
   await shot('模型追改')
   await commit(start)
   const result=await save('冰蓝单袖')
   const tassels=result.drapes.filter(l=>l.kind==='流苏')
   assert.equal(tassels.length,2)
   assert.equal(tassels[0].color,'#a5c6d6')
   assert(tassels.every(l=>l.fringeStyle==='绞穗'))
   assert.equal(tassels[1].color,'#d2a76a')
   assert.equal(tassels[0].size,tassels[1].size*1.3)
   assert.equal(requests,1)
   console.log('Qwen3 draft, targeted left sleeve, one local request.')
  }
  assert.deepEqual(issues,[])
 }catch(e){
  await p.screenshot({path:'.studio3/agent-fit/edgeError.png'})
  console.error((await p.locator('body').innerText()).slice(-420))
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
