// Edge, real offline workspace, no user files, no camera or external network.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const out='deliverables/随动叠搭/'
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
  const command='设计一件雾灰色粗花呢不对称裹身长大衣，象牙白绒领，袖口垂下鼠尾草绿绞穗；缝合肩袖和侧缝；把左袖口流苏改成香槟金卷穗，加长 25%'
  await p.goto(path);await p.reload();await click('开始创作')
  const start=await rev()
  await agent();await send(command)
  await proof.getByText(/当前共 16 条缝边/).waitFor({timeout:175000})
  if(model)assert.match(await proof.innerText(),/Qwen3/)
  console.log(await proof.innerText())
  await shot('一句预演')
  await append('拆开左侧缝；第 91 层改成冰蓝')
  await p.getByText(/第 2 步未完成/).first().waitFor()
  assert.match(await proof.innerText(),/当前共 16 条缝边/)
  assert.equal(await rev(),start)
  await append('拆开左侧缝；右袖口流苏换成冰蓝，加长 30%')
  await proof.getByText(/当前共 14 条缝边/).waitFor()
  await click('退回上轮')
  await proof.getByText(/当前共 16 条缝边/).waitFor()
  await append('改为大摆，衣身改成墨绿')
  await proof.getByText(/当前共 16 条缝边/).waitFor()
  assert.match(await proof.innerText(),/大摆/)
  await append('右袖口流苏换成冰蓝，加长 30%')
  await proof.getByText(/#a5c6d6/).first().waitFor()
  await shot('分袖改稿')
  await commit(start)
  const name=model?'双穗围合长衣':'离线双穗'
  const garment=await save(name)
  assert.equal(template(name).wrapEdges.length,16)
  assert.equal(template(name).couture.base,'#154742')
  assert.equal(template(name).couture.volume,'大摆')
  const cuffs=garment.drapes.filter(l=>l.kind==='流苏'&&Math.abs(l.nodes[1][0]-.5)>.22).sort((a,b)=>a.nodes[1][0]-b.nodes[1][0])
  assert.equal(cuffs.length,2)
  assert.equal(cuffs[0].fringeStyle,'卷穗')
  assert.equal(cuffs[0].color,'#d8bb84')
  assert.equal(cuffs[1].color,'#a5c6d6')
  assert.equal(cuffs[1].fringeStyle,'绞穗')
  assert.equal(requests,model?1:0)
  await read('随动叠搭/'+name)
  const again=await rev()
  await agent();await send('拆开左侧缝；把右袖口流苏改成酒红色')
  await proof.getByText(/当前共 14 条缝边/).waitFor()
  await commit(again)
  const changed=await save('单侧开衩')
  assert.equal(template('单侧开衩').wrapEdges.length,14)
  assert.deepEqual(template('单侧开衩').sections,template(name).sections)
  assert.deepEqual(changed.drapes,garment.drapes.map(l=>l.id===cuffs[1].id?{...l,color:'#721e37'}:l))
  assert.equal(requests,model?1:0)
  console.log('Confirmed, undo/redo, import, 16 to 14 edges with handwork intact. Model requests:',requests)
  assert.deepEqual(issues,[])
 }catch(e){
  await p.screenshot({path:'.studio3/agent-fit/workError.png'})
  console.error((await p.locator('body').innerText()).slice(-420))
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
