const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
// Keep reruns out of the packaged catalog. Only publish fixtures on an explicit request.
const out=process.env.WEAVEME_REGRESSION==='0'?'deliverables/一句成衣/':'.studio3/bench-blender/generated/'
fs.mkdirSync(out,{recursive:true})
const code=require('esbuild').buildSync({stdin:{contents:"export {unpackProject} from './src/modules/project-delivery'",resolveDir:process.cwd()},platform:'node',format:'cjs',bundle:true,write:false})
const lib={}
new Function('module','require',code.outputFiles[0].text)(lib,require)
const prompt='设计一件雾灰色不对称裹身长大衣，象牙白大绒领，腰间斜向收褶，袖口和左侧裙摆垂下长短错落的鼠尾草绿流苏，像山间的雾。'
const icy='设计一件深蓝色单肩缎面礼裙，右肩像海浪翻开的荷叶边，收腰大摆，长款，不要流苏'
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1440,height:900}})
 const errors=[],plans=[],calls=[]
 const guest=process.argv[2]
 if(guest)assert.match(guest,/^http:\/\/127\.0\.0\.1:\d+$/)
 const local='http://127.0.0.1:7834'
 const btn=(name,where=p)=>where.getByRole('button',{name,exact:true}).first()
 const click=(name,where)=>btn(name,where).click()
 const proof=p.locator('.proofDetails'),art=p.locator('.runwayImage img')
 const shot=async name=>{await p.waitForTimeout(550);await p.screenshot({path:out+name+'.png'})}
 const rev=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
 async function save(name){
  await click('导出')
  const dl=p.waitForEvent('download')
  await click('导出工程')
  await (await dl).saveAs(out+name+'.weaveme')
  return (await lib.exports.unpackProject(fs.readFileSync(out+name+'.weaveme'))).project
 }
 async function submit(q){
  await p.getByTitle('小梭 · 打开设计智能体').first().click()
  await p.getByLabel('对话与指令').fill(q)
  await click('发送')
 }
 try{
  p.on('pageerror',e=>errors.push(e.message))
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
  await p.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url())
   if(['file:','blob:','data:'].includes(u.protocol))return r.continue()
   if(u.origin!==(guest||local)){if(guest&&u.origin===local)errors.push('Guest requested local service');return r.abort()}
   if(req.method()==='POST'){
    const body=req.postDataJSON()
    calls.push(u.pathname)
    if(u.pathname.endsWith('/advice')){
     assert.equal(body.tool,'garment')
     assert.equal(body.history+body.project+body.reference,'')
    }
    if(u.pathname==='/atelier')plans.push(body)
   }
   return r.continue()
  })
  await p.goto(guest||require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href)
  p.setDefaultTimeout(16000)
  if(guest){
   await p.locator('.askPlay').click()
   await p.getByLabel('给小梭的问题').fill(icy)
   await click('一句成衣 · 打开工作台')
  }else{
   await click('开始创作')
   await submit(prompt)
  }
  await p.locator('.loom').waitFor()
  await proof.waitFor({timeout:165000})
  console.log('PREVIEW',await proof.innerText(),calls)
  assert.match(await proof.innerText(),/Qwen3/)
  assert.equal(await rev(),0)
  if(guest){
   assert.deepEqual(calls,['/ai/advice'])
   await shot('guest')
   await click('确认提交')
   assert.equal(await rev(),1)
   await click('关闭　×',p.getByRole('dialog'))
   const dress=await save('ocean')
   assert(!dress.drapes.some(l=>l.kind==='流苏'))
   assert.equal(dress.parts[0].color,'#162d50')
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   await p.getByRole('button',{name:/立体$/}).first().click()
   const shelf=p.locator('.patternMachine')
   await shelf.locator('summary').click()
   assert.equal(await shelf.locator('select option').count(),48)
   await shelf.getByLabel('内置纸样').selectOption('detail5')
   await shelf.getByText(/10 片 · 42 对缝段/).waitFor()
   assert.equal(await rev(),1)
   await click('确认载入纸样',shelf)
   assert.equal(await rev(),2)
   await click('↶ 撤销')
   await submit('用 GarmentCode 做一件酒红色 V 领上衣，左侧无袖，翻领')
   await proof.getByText(/内置纸样/).first().waitFor()
   await p.getByLabel('追加设计指令').fill('改成高领')
   await click('追加预览')
   await proof.getByText(/第 2 轮/).first().waitFor()
   assert.equal(await rev(),3)
   await click('确认提交')
   assert.equal(await rev(),4)
   assert.deepEqual(calls,['/ai/advice'])
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   await submit('设计一件墨绿不对称粗花呢裹身长大衣，象牙白大绒领，收腰，袖口和左侧下摆垂下金色长卷穗，再配一对不对称双链耳坠，银色水滴环，三股编织搭桥，右侧珍珠流苏')
   await proof.getByText(/浏览器路径规则/).first().waitFor()
   await click('看耳坠')
   await p.getByLabel('追加设计指令').fill('路径4连接杆半径0.65')
   await click('追加预览')
   await proof.getByText(/第 2 轮/).first().waitFor()
   assert.equal(await rev(),4)
   await click('确认提交')
   assert.equal(await rev(),5)
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   const look=await save('guest-look')
   assert.equal(look.parts.at(-1).rails[3].joinRadius,.65)
   assert.equal(look.parts[0].color,'#154742')
   assert.deepEqual(calls,['/ai/advice'])
   console.log('Guest: 47 presets, one-sleeve preview, undo, agent lapel to turtleneck, combined look with a rail edit, no extra POST')
   assert.deepEqual(errors,[])
   return
  }
  await art.waitFor({timeout:110000})
  assert.equal(plans[0].base,'#91968f')
  assert.equal(plans[0].trim,'流苏')
  fs.writeFileSync(out+'plan.json',JSON.stringify(plans[0],null,2))
  await shot('agent')
  await p.locator('.cloOut summary').click()
  const clo=p.waitForEvent('download')
  await click('下载 CLO 轮廓脚本')
  await (await clo).saveAs(out+'WEAVEME-CLO.py')
  await p.locator('.cloOut summary').click()
  const blend=p.waitForEvent('download',{timeout:100000})
  await click('下载 Blender 工程')
  await (await blend).saveAs(out+'runway.blend')
  assert(fs.statSync(out+'runway.blend').size>20000)
  await p.getByLabel('追加设计指令').fill('去掉流苏，衣身改成墨绿，改成大摆')
  const done=()=>p.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/atelier'),{timeout:110000})
  const changed=done()
  await click('追加预览')
  assert.equal((await changed).status(),200)
  assert.equal(await p.locator('.runwayProof').count(),1)
  await proof.getByText(/无流苏/).waitFor()
  await art.waitFor({timeout:110000})
  assert.equal(plans[1].base,'#154742')
  assert.equal(plans[1].volume,'大摆')
  await shot('variant')
  const restored=done()
  await click('退回上轮')
  assert.equal((await restored).status(),200)
  assert.equal(await p.locator('.runwayProof').count(),1)
  await proof.getByText(/下摆流苏/).waitFor()
  await art.waitFor({timeout:110000})
  assert.deepEqual(plans[2],plans[0])
  await click('确认提交')
  assert.equal(await rev(),1)
  await click('关闭　×',p.getByRole('dialog'))
  await click('↶ 撤销')
  assert.equal(await p.locator('#design image[data-drape]').count(),0)
  await click('↷ 重做')
  await p.locator('#design image[data-drape]').waitFor({state:'attached'})
  const project=await save('fog')
  assert.equal(project.parts[0].color,'#91968f')
  assert.equal(project.drapes.filter(l=>l.kind==='流苏').length,3)
  console.log('COMMIT',project.revision,project.drapes.length,plans[0])
  await p.addInitScript(()=>{
   const native=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(t,...args){return /webgl/.test(t)?null:native.call(this,t,...args)}
  })
  await p.reload();await click('开始创作')
  await p.locator('input[accept=".weaveme"]').setInputFiles(out+'fog.weaveme')
  await p.locator('#design image[data-drape]').waitFor({state:'attached'})
  await click('立体叠搭')
  await shot('editable')
  await click('关闭　×',p.getByRole('dialog'))
  const before=await rev()
  await p.route(local+'/**',r=>r.abort())
  await submit('设计一件短款酒红色羊毛披风，斜摆不要流苏')
  await proof.getByText(/离线规则/).waitFor()
  await click('取消',p.locator('.proof'))
  assert.equal(await rev(),before)
  assert.deepEqual(errors,[])
  console.log('Undo, redo, saved project, fallback and cancellation verified.')
 }catch(e){
  console.log('UI failure',errors,(await p.locator('body').innerText()).slice(-380))
  await p.screenshot({path:'.studio3/agent-fit/'+(guest?'guest-error':'error')+'.png'})
  throw e
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

