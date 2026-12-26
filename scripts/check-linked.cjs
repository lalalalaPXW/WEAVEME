// An empty profile, synthetic pose fixture and no camera. Only file assets
// are allowed unless the optional loopback model test was selected.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {unzipSync,strFromU8}=require('fflate')
const dir='deliverables/立体联动/'
;(async()=>{
 fs.mkdirSync(dir,{recursive:true})
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1480,height:960}})
 p.setDefaultTimeout(42000)
 const issues=[],calls=[]
 p.on('pageerror',e=>issues.push(e.message))
 const click=(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
 const revision=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
 const shot=async name=>{await p.waitForTimeout(360);await p.screenshot({path:dir+name+'.png'})}
 const download=async(name,button)=>{
  const wait=p.waitForEvent('download')
  await click(button);await (await wait).saveAs(dir+name)
 }
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('no camera')}})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(['file:','blob:','data:'].includes(u.protocol))return r.continue()
  if(u.origin==='http://127.0.0.1:7834'&&u.pathname==='/advice'){
   if(r.request().method()==='POST')calls.push(r.request().postDataJSON().tool)
   return process.env.WEAVEME_MODEL_LINK?r.continue():r.abort()
  }
  issues.push(u.origin+u.pathname);return r.abort()
 })
 const start=async()=>{await p.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:85000});await click('开始创作')}
 const load=async()=>{
  await start()
  await p.locator('input[accept=".weaveme"]').setInputFiles(dir+'浮光套装.weaveme')
  await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
  await p.getByRole('button',{name:/版型$/}).first().click()
 }
 try{
  if(!process.env.SKIP_COMPOSE){
   await start()
   await p.getByTitle('小梭 · 打开设计智能体').first().click()
   await p.getByLabel('对话与指令').fill('设计一件墨绿不对称粗花呢裹身长大衣，象牙白大绒领，收腰，袖口和左侧下摆垂下金色长卷穗，再配一对不对称双链耳坠，银色水滴环，三股编织搭桥，右侧珍珠流苏，珍珠垂饰摆动32度')
   await click('发送')
   const proof=p.locator('.proofDetails')
   await proof.waitFor({timeout:320000})
   assert.match(await proof.innerText(),/单支点摆动/)
   if(process.env.WEAVEME_MODEL_LINK)assert.deepEqual(calls,['rails','garment'])
   const next=async text=>{
    await p.getByLabel('追加设计指令').fill(text);await click('追加预览')
   }
   await next('路径2摆动30度')
   await p.getByText(/跨接到外部/).first().waitFor()
   await shot('保护跨接')
   await next('路径8摆动上限38度，路径4连接杆半径0.65')
   await proof.getByText(/1 个活动支点/).first().waitFor()
   await shot('整套复核')
   assert.equal(await revision(),0)
   await click('确认提交')
   assert.equal(await revision(),1)
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   await p.getByRole('button',{name:/首饰$/}).first().click()
   await p.getByRole('button',{name:/编辑自由结构/}).first().click()
   const rail=p.locator('dialog.railBench')
   await rail.locator('.railList button').nth(7).click()
   assert(await rail.getByLabel('单支点摆动').isChecked())
   await click('预演摆动',rail)
   const board=rail.locator('.proofSurface canvas').first()
   await p.waitForFunction(()=>+document.querySelector('.railBench .proofSurface canvas')?.dataset.swing>160,null,{timeout:70000})
   const a=await board.screenshot()
   await p.waitForTimeout(500);await shot('支点预演')
   const c=await board.screenshot()
   assert(!a.equals(c))
   await click('停止摆动并复位',rail)
   await p.waitForFunction(()=>!document.querySelector('.railBench .proofSurface canvas')?.dataset.swing)
   await rail.getByLabel('摆动上限',{exact:true}).fill('42')
   await click('应用自由结构',rail)
   assert.equal(await revision(),2)
   await click('↶ 撤销');await click('↷ 重做')
   await click('导出')
   await download('浮光套装.weaveme','导出工程')
   const zip=unzipSync(fs.readFileSync(dir+'浮光套装.weaveme'))
   const saved=JSON.parse(strFromU8(zip['project.json'])),rows=saved.parts.at(-1).rails
   assert.equal(rows[7].swingLimit,42);assert.equal(rows[3].joinRadius,.65)
   assert.equal(rows[1].swingLimit,undefined);assert.equal(saved.drapes.length,14)
   console.log('single pivot, protected external bridge, undo, redo, save',calls,rows.length)
  }
  for(const flat of [false,true]){
   if(flat){
    await p.setViewportSize({width:390,height:850})
    await p.addInitScript(()=>{
     const get=HTMLCanvasElement.prototype.getContext
     HTMLCanvasElement.prototype.getContext=function(type,...args){return /^webgl/.test(type)?null:get.call(this,type,...args)}
    })
   }
   await load()
   await click('动态试衣');await click('试用样片')
   const room=p.locator('.motionRoom'),canvas=room.locator('.motionFrame canvas')
   await p.waitForFunction(()=>!!document.querySelector('.motionFrame canvas')?.dataset.fit)
   const fit=await canvas.getAttribute('data-fit')
   if(flat)assert(!fit.includes('3D'))
   const prior=await canvas.evaluate(c=>c.toDataURL())
   const choose=room.getByLabel('同款耳坠')
   await choose.selectOption({index:1})
   await p.waitForFunction(()=>+document.querySelector('.motionFrame canvas')?.dataset.ears>0)
   await room.getByLabel('耳坠大小').fill('156')
   await p.waitForTimeout(550)
   const now=await canvas.evaluate(c=>c.toDataURL())
   assert.notEqual(prior===now,true)
   const diff=await canvas.evaluate(async(c,prior)=>{
    const old=new Image();old.src=prior;await old.decode()
    const cv=document.createElement('canvas')
    cv.width=c.width;cv.height=c.height
    const g=cv.getContext('2d');g.drawImage(old,0,0)
    const a=g.getImageData(0,0,c.width,c.height).data,b=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let l=0,r=0
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>6){
     if((i/4)%c.width<c.width*.5)l++;else r++
    }
    return [l,r,c.width,c.height]
   },prior)
   console.log('Fit',fit,await canvas.getAttribute('data-ears'),diff)
   assert(diff[0]>20&&diff[1]>20&&diff[0]+diff[1]<diff[2]*diff[3]*.012)
   await shot(flat?'窄屏试戴':'联动试戴')
   await download(flat?'试戴降级.png':'整套试戴.png','保存画面')
   await choose.selectOption({index:0})
   await p.waitForFunction(()=>!document.querySelector('.motionFrame canvas')?.dataset.ears)
   assert.equal(await canvas.evaluate((c,raw)=>c.toDataURL()===raw,prior),true,'removing earrings must restore the cached frame')
   if(!flat)await download('只穿长衣.png','保存画面')
   if(flat)assert(await room.evaluate(el=>el.scrollWidth<=el.clientWidth+2))
  }
  assert.deepEqual(issues,[])
 }catch(e){console.log(issues,(await p.locator('body').innerText()).slice(-480));await p.screenshot({path:'.studio3/fit25/linked-fail.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
