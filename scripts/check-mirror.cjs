// Smoke test against the offline app with one fully clothed local sample.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url')
const out='deliverables/试衣精修/'
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const page=await b.newPage({viewport:{width:1440,height:960}})
 const errors=[],requests=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
  if(/^(file:|blob:|data:)/.test(r.request().url()))return r.continue()
  requests.push(new URL(r.request().url()).origin)
  return r.abort()
 })
 await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=()=>{throw Error('No camera')}})
 page.setDefaultTimeout(25000)
 try{
  await page.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:60000})
  const click=name=>page.getByRole('button',{name,exact:true}).first().click()
  await click('开始创作');await click('动态试衣');await click('试用样片')
  await page.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit==='A 3D')
  const room=page.locator('.motionRoom'),screen=room.locator('.motionFrame canvas')
  await room.getByLabel('导入衣服').setInputFiles('deliverables/全局创作/couture.weaveme')
  await room.getByText('couture.weaveme',{exact:true}).waitFor()
  await page.waitForTimeout(500);await click('按原衣对齐');await page.waitForTimeout(350)
  const sample=async(name)=>{
   const r=await screen.evaluate(c=>{
    const ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data
    let sleeves=0,maroon=0
    for(let y=250;y<343;y++)for(const [a,b] of [[232,272],[493,533]])for(let x=a;x<b;x++){
     const k=(y*c.width+x)*4
     if(d[k]<95&&d[k+1]<95&&d[k+2]<95&&Math.max(d[k],d[k+2])-d[k+1]<17)sleeves++
     if(d[k]>d[k+1]+19&&d[k+2]>d[k+1])maroon++
    }
    return {sleeves,maroon,frame:c.dataset.frame,head:ctx.getImageData(0,0,c.width,118).data.reduce((a,b)=>a+b,0),src:c.toDataURL()}
   })
   fs.writeFileSync(out+name+'.png',Buffer.from(r.src.split(',')[1],'base64'))
   delete r.src
   return r
  }
  const edges=room.getByLabel('融合衣缘',{exact:true})
  assert.equal(await edges.count(),1,'no garment edge treatment')
  await edges.uncheck();await page.waitForTimeout(250)
  const before=await sample('edge-off')
  await edges.check();await page.waitForTimeout(250)
  const after=await sample('edge-on')
  console.log('sleeves',before,after)
  assert.equal(before.head,after.head);assert.equal(before.frame,after.frame)
  assert(after.sleeves<before.sleeves*.82&&after.maroon>before.maroon+450)
  await click('双款对比')
  await page.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit==='A 3D / B 3D')
  await room.getByLabel('对比分界').fill('50')
  await page.screenshot({path:out+'studio.png'})
  await click('单款')
  const cycle=room.getByLabel('自动轮换',{exact:true})
  assert.equal(await cycle.count(),1,'no rotation')
  await cycle.check()
  await page.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit==='B 3D',null,{timeout:9500})
  await cycle.uncheck()
  await click('款式 A')
  assert.equal(await screen.getAttribute('data-frame'),before.frame)
  await page.evaluate(async()=>{
   const im=new Image();im.src=window.studioPhoto('wear');await im.decode()
   const c=document.createElement('canvas');c.width=384;c.height=480
   const g=c.getContext('2d')
   window.pump=setInterval(()=>g.drawImage(im,0,0,c.width,c.height),100)
   navigator.mediaDevices.getUserMedia=async()=>window.fake=c.captureStream(10)
  })
  await click('开启镜头')
  await room.getByLabel('举手换款',{exact:true}).check()
  await room.getByText(/左手选 A/).waitFor()
  await room.getByText(/跟随中/).waitFor()
  await page.evaluate(()=>clearInterval(window.pump))
  await page.waitForTimeout(650)
  const last=await screen.getAttribute('data-frame')
  await page.waitForTimeout(1350)
  const later=await screen.getAttribute('data-frame')
  console.log('Repeated tracking jobs while input is idle',Number(later)-Number(last))
  assert.equal(later,last,'reprocessing identical video frames')
  await click('定格')
  assert.equal(await room.getByLabel('举手换款',{exact:true}).count(),0)
  await click('清空画面')
  assert.equal(await page.evaluate(()=>{clearInterval(window.pump);return window.fake.getTracks()[0].readyState}),'ended')
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
  console.log('Edge coverage, fixed frame and local processing OK')
 }catch(e){
  await page.screenshot({path:'.studio3/mirror-check/mirror-error.png'})
  throw e
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,450));process.exitCode=1})
