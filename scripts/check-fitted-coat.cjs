// Offline. The local fixture simulates both video and getUserMedia. No physical devices.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const out='deliverables/随动叠搭/'
const external=[],errors=[]
const source=process.env.WEAVEME_MOTION_URL||pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:960}})
 p.setDefaultTimeout(32000)
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 const room=p.locator('.motionRoom'),canvas=room.locator('.motionFrame canvas')
 const file=room.getByLabel('导入衣服',{exact:true})
 const fit=async name=>{
  await p.waitForFunction(name=>document.querySelector('.motionFrame canvas')?.dataset.fit===name,name)
  console.log('fit',name,await canvas.getAttribute('data-frame'),await canvas.getAttribute('data-mask'))
 }
 const snap=async name=>{await p.waitForTimeout(300);await p.screenshot({path:out+name+'.png'})}
 const load=async()=>{
  await p.goto(source,{timeout:60000})
  await click('开始创作')
  await click('动态试衣')
  await room.waitFor()
 }
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,180))})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(['file:','data:','blob:'].includes(u.protocol))return r.continue()
  external.push(u.origin);return r.abort()
 })
 await p.addInitScript(()=>{
  window.calls=0
  navigator.mediaDevices.getUserMedia=async opts=>{
   if(opts.audio!==false)throw Error('unexpected audio')
   window.calls++
   return window.sim=window.fixture.captureStream(15)
  }
 })
 try{
  await load()
  const revision=async()=>p.locator('header').first().innerText()
  const before=await revision()
  await click('试用样片')
  await fit('A 3D')
  assert.equal(await canvas.getAttribute('data-mask'),'on')
  const frame=await canvas.getAttribute('data-frame')
  const first=await canvas.evaluate(c=>c.toDataURL())
  await file.setInputFiles('deliverables/动态细节/围合长衣.weaveme')
  await room.getByText('围合长衣.weaveme',{exact:true}).waitFor()
  await p.waitForTimeout(3600)
  await fit('A 3D')
  await canvas.screenshot({path:out+'新版长衣.png'})
  await room.getByLabel('融合衣缘').uncheck()
  await p.waitForTimeout(1200)
  await canvas.screenshot({path:out+'原边长衣.png'})
  assert.equal(await canvas.getAttribute('data-frame'),frame)
  assert.notEqual(first===await canvas.evaluate(c=>c.toDataURL()),true)
  await room.getByLabel('融合衣缘').check()
  await click('款式 B')
  await file.setInputFiles(out+'双穗围合长衣.weaveme')
  await room.getByText('双穗围合长衣.weaveme',{exact:true}).waitFor()
  await fit('B 3D')
  await canvas.screenshot({path:out+'双穗试衣.png'})
  await click('双款对比')
  await fit('A 3D / B 3D')
  await snap('同帧对比')
  assert.equal(await canvas.getAttribute('data-frame'),frame)
  assert.equal(await revision(),before)
  await p.setViewportSize({width:390,height:850})
  await p.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){return /^webgl/.test(type)?null:get.call(this,type,...args)}
  })
  await load()
  await click('试用样片');await fit('A 2D')
  const old=await canvas.evaluate(c=>c.toDataURL())
  await file.setInputFiles(out+'双穗围合长衣.weaveme')
  await room.getByText('双穗围合长衣.weaveme',{exact:true}).waitFor()
  await p.waitForFunction(old=>document.querySelector('.motionFrame canvas').toDataURL()!==old,old)
  await fit('A 2D')
  assert(await room.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await snap('窄屏试衣')
  assert.equal(await p.evaluate(()=>window.calls),0)
  assert.deepEqual(external,[])
  assert.deepEqual(errors,[])
  console.log('Same frame, two coats, no edit, mobile CPU fallback, blocked camera passed.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
