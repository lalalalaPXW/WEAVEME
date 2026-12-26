const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,180))})
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))})
 const path=require('node:path')
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(!['blob:','data:'].includes(u.protocol)&&u.hostname!=='127.0.0.1')return r.abort()
  return r.continue()
 })
 await p.goto('http://127.0.0.1:7841/')
 p.setDefaultTimeout(25000)
 await p.evaluate(async base=>{
  window.WebSocket=class {constructor(){throw Error('network disabled for test')}}
  const c=document.createElement('canvas');c.width=576;c.height=720
  const im=new Image();im.src='data:image/png;base64,'+base;await im.decode()
  const g=c.getContext('2d')
  setInterval(()=>{g.drawImage(im,-20+0,-20,616,770)},65)
  window.calls=0
  navigator.mediaDevices.getUserMedia=async ()=>{window.calls++;return window.sim=c.captureStream(15)}
 },fs.readFileSync(path.resolve(__dirname,'../public/photos/1.png')).toString('base64'))
 const click=t=>(t==='3D 试穿'?p:p.getByRole('dialog')).getByRole('button',{name:t,exact:true}).first().click()
 await click('3D 试穿');await click('真人试穿 · 开相机')
 await p.getByText(/正在跟随/).waitFor()
 await click('同帧对比')
 const divider=p.getByLabel('试穿对比分界')
 await divider.fill('39')
 await p.waitForTimeout(700)
 assert.ok(await p.locator('.liveTry canvas').first().evaluate(c=>{
  const ctx=c.getContext('2d')
  return ctx.getImageData(Math.round(c.width*.39),1,1,1).data[0]===255
 }))
 for(const width of [390,820,1440]){
  await p.setViewportSize({width,height:width===390?844:940})
  await p.waitForTimeout(420)
  const box=await p.locator('.liveTry').boundingBox()
  assert.ok(box.x>=-1&&box.x+box.width<=width+1,'live bounds '+JSON.stringify(box))
  if(process.env.WEAVEME_PROOF)await p.locator('.liveTry').screenshot({path:path.join(process.env.WEAVEME_PROOF,'live-'+width+'.png')})
 }
 await click('结束对比')
 const sleeve=p.getByLabel('试穿袖长'),cuff=p.getByLabel('试穿袖口')
 await sleeve.fill('137');await cuff.fill('84')
 await p.waitForTimeout(1200)
 await p.getByText(/正在跟随/).waitFor()
 await click('复位衣袖')
 assert.equal(await sleeve.inputValue(),'100')
 assert.equal(await cuff.inputValue(),'100')
 await click('宽松长袖');await click('试穿色 #a83946')
 await p.waitForTimeout(2300)
 await p.getByText(/正在跟随/).waitFor()
 
 await sleeve.fill('110');await cuff.fill('106')
 assert.equal(await sleeve.inputValue(),'110')
 await p.waitForTimeout(820)
 if(process.env.WEAVEME_PROOF)await p.locator('.liveTry').screenshot({path:path.join(process.env.WEAVEME_PROOF,'long-sleeve.png')})
 await click('复位衣袖')
 const button=p.getByRole('button',{name:'补齐原衣边缘'})
 const capture=async name=>{
  if(name==='conform'){
   const frames=await p.locator('.liveTry canvas').first().evaluate(c=>new Promise(resolve=>{
    const counts={}
    const watch=new MutationObserver(()=>{
     const state=c.dataset.conform
     if(state!=='off')counts[state]=(counts[state]||0)+1
    })
    watch.observe(c,{attributes:true,attributeFilter:['data-conform']})
    setTimeout(()=>{watch.disconnect();resolve(counts)},2300)
   }))
   console.log('conform states',frames)
   assert.ok(frames.active>=2)
  }else await p.waitForTimeout(2000)
  await p.getByText(/正在跟随/).waitFor()
  console.log(name,await p.locator('.liveTry').innerText().then(s=>s.slice(0,102)))
  const png=await (await p.waitForFunction(want=>{
   const c=document.querySelector('.liveTry canvas')
   return (!want||c.dataset.conform==='active')&&c.toDataURL().split(',')[1]
  },name==='conform')).jsonValue()
  if(process.env.WEAVEME_PROOF)fs.writeFileSync(path.join(process.env.WEAVEME_PROOF,name+'.png'),Buffer.from(png,'base64'))
 }
 assert.equal(await button.getAttribute('aria-pressed'),'false')
 await p.getByLabel('镜前抠图').selectOption('透明图')
 await p.getByLabel('镜前换款图片').setInputFiles(path.resolve(__dirname,'../deliverables/竞品验证/试穿参考-红色长袖.png'))
 await p.getByRole('button',{name:'试穿商品 1'}).waitFor()
 await p.getByRole('button',{name:'撤回对位'}).waitFor()
 await capture('aligned')
 await button.click()
 await p.getByText(/边缘估补/).first().waitFor()
 await capture('filled')
 await button.click()
 await click('贴合原衣试纹样')
 await p.getByText(/原衣轮廓 · 纹样估计/).first().waitFor()
 await capture('conform')
 await click('贴合原衣试纹样')
 await click('撤回对位')
 await capture('original')
 assert.equal(await button.getAttribute('aria-pressed'),'false')
 await click('关闭相机')
 assert.equal(await p.evaluate(()=>window.sim.getVideoTracks()[0].readyState),'ended')
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

