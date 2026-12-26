// Offline. The local fixture simulates both video and getUserMedia. No physical devices.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const out='deliverables/动态试衣/'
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
  if(['file:','data:','blob:'].includes(u.protocol)||u.hostname==='127.0.0.1')return r.continue()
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
  const still=await canvas.getAttribute('data-frame')
  await click('双款对比');await fit('A 3D / B 3D')
  const image=()=>canvas.evaluate(c=>c.toDataURL('image/png'))
  const first=await image()
  await room.getByLabel('对比分界').fill('40')
  await p.waitForTimeout(250)
  assert.notEqual((await image())===first,true)
  assert.equal(await canvas.getAttribute('data-frame'),still)
  await snap('compare')
  await click('款式 B');await click('单款')
  await room.getByLabel('导入衣物类别').selectOption('overall')
  await file.setInputFiles('deliverables/全局创作/view-baked.glb')
  await fit('B GLB')
  assert.match(await room.locator('summary').innerText(),/73,?456/)
  await room.getByLabel('正面角度').fill('39')
  await p.waitForTimeout(700)
  await click('按原衣对齐')
  await p.waitForTimeout(400)
  const calibrated=await room.getByLabel('衣宽').inputValue()
  console.log('aligned width',calibrated)
  await snap('blender')
  await room.locator('summary').click()
  const download=p.waitForEvent('download');await click('导出结构报告')
  const report=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'))
  assert.equal(report.triangles,73456);assert.equal(report.images,14)
  await file.setInputFiles({name:'bad.glb',mimeType:'model/gltf-binary',buffer:Buffer.alloc(80)})
  await room.getByRole('alert').waitFor()
  await fit('B GLB')
  await room.locator('summary').click()
  await click('款式 A')
  await file.setInputFiles('deliverables/全局创作/couture.weaveme')
  await room.getByText('couture.weaveme',{exact:true}).waitFor()
  await fit('A 3D')
  await click('按原衣对齐');await snap('couture')
  await click('双款对比');await fit('A 3D / B GLB')
  await room.getByLabel('衣宽').fill('115')
  await click('款式 B')
  assert.equal(await room.getByLabel('衣宽').inputValue(),calibrated)
  assert.equal(await room.getByLabel('正面角度').inputValue(),'39')
  await click('款式 A')
  await click('叠穿');await fit('A 3D + B GLB')
  const layered=await image()
  await room.getByLabel('原上衣换色').check()
  await p.waitForTimeout(400)
  assert.notEqual((await image())===layered,true)
  assert.equal(await canvas.getAttribute('data-frame'),still)
  await snap('layered')
  await room.getByLabel('原上衣换色').uncheck()
  await click('原片对比')
  await room.getByLabel('导入衣物类别').selectOption('upper')
  await file.setInputFiles('deliverables/竞品验证/试穿参考-红色长袖.png')
  await room.getByText('试穿参考-红色长袖.png',{exact:true}).waitFor()
  await fit('A 3D')
  await snap('product')
  await click('单款')
  await room.getByRole('button',{name:'短袖',exact:true}).click()
  await room.locator('.motionCards').getByText('短袖',{exact:true}).waitFor()
  assert.equal(await p.evaluate(()=>window.calls),0)
  await p.evaluate(async base=>{
   const c=window.fixture=document.createElement('canvas');c.width=576;c.height=720
   const im=new Image();im.src='data:image/png;base64,'+base;await im.decode()
   const g=c.getContext('2d')
   window.shift=0
   window.paint=()=>{g.fillStyle=window.blank?'#000':'#eee';g.fillRect(0,0,576,720);if(!window.blank)g.drawImage(im,window.shift,0,576,720)}
   window.paint()
   window.timer=setInterval(window.paint,65)
   const stream=c.captureStream(12)
   const rec=new MediaRecorder(stream,{mimeType:'video/webm'})
   const chunks=[]
   rec.ondataavailable=e=>chunks.push(e.data)
   const done=new Promise(ok=>rec.onstop=ok)
   rec.start()
   await new Promise(r=>setTimeout(r,1800))
   rec.stop();await done
   stream.getTracks().forEach(t=>t.stop())
   const f=new File(chunks,'sample.webm',{type:'video/webm'})
   const dt=new DataTransfer();dt.items.add(f)
   const input=document.querySelector('input[aria-label="人物照片或视频"]')
   input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}))
  },fs.readFileSync('public/photos/wear.png').toString('base64'))
  await room.getByRole('button',{name:'定格',exact:true}).waitFor()
  const progressed=async()=>{
   const n=Number(await canvas.getAttribute('data-frame')||0)
   await p.waitForFunction(n=>Number(document.querySelector('.motionFrame canvas').dataset.frame)>n+2,n)
  }
  await progressed();await fit('A 3D')
  await click('定格');await p.waitForTimeout(250)
  const at=await canvas.getAttribute('data-frame')
  await click('双款对比');await fit('A 3D / B GLB')
  await p.waitForTimeout(400)
  assert.equal(await canvas.getAttribute('data-frame'),at)
  await snap('video')
  await click('单款')
  await click('继续播放');await progressed()
  await click('开启镜头');await progressed();await fit('A 3D')
  await click('款式 B');await fit('B GLB')
  await click('款式 A');await fit('A 3D')
  assert.equal(await p.evaluate(()=>window.calls),1)
  // Track the teal shirt in output pixels, independent of the pose data.
  const center=async dx=>{
   await p.evaluate(v=>{window.shift=v;window.paint()},dx)
   await progressed();await progressed();await fit('A 3D')
   return canvas.evaluate(c=>{
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let x=0,n=0
    for(let i=0;i<d.length;i+=4){
     if(d[i+1]>d[i]+18&&d[i+2]>d[i]+12){x+=(i/4)%c.width;n++}
    }
    if(n<1800)throw Error('No tracked teal mesh')
    return x/n
   })
  }
  const left=await center(-45),right=await center(45)
  console.log('Moved 90 px, shirt center delta',right-left)
  assert(Math.abs(right-left-90)<18)
  await p.evaluate(()=>{window.shift=0;window.blank=true;window.paint()})
  await room.getByText(/未找到人物/).waitFor()
  assert.equal(await canvas.getAttribute('data-fit'),null)
  await p.evaluate(()=>{window.blank=false;window.paint()})
  await fit('A 3D')
  await click('录制试衣视频');await progressed()
  const movie=p.waitForEvent('download')
  await click('停止并保存')
  assert(fs.statSync(await (await movie).path()).size>1500)
  await p.getByRole('dialog').getByRole('button',{name:/关闭/}).first().click()
  await room.waitFor({state:'detached'})
  assert.equal(await p.evaluate(()=>{clearInterval(window.timer);return window.sim.getVideoTracks()[0].readyState}),'ended')
  assert.equal(await revision(),before)
  await p.setViewportSize({width:390,height:850})
  await p.addInitScript(()=>{
   const get=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...args){return /^webgl/.test(type)?null:get.call(this,type,...args)}
  })
  await load()
  await room.getByLabel('人物照片或视频').setInputFiles('public/photos/wear.png')
  await fit('A 2D')
  assert(await room.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1))
  await snap('mobile')
  assert.deepEqual(errors,[]);assert.deepEqual(external,[])
  console.log('PASS local, pair, static GLB, imported garment, silent clip, simulated camera, no WebGL, no outbound')
 }catch(e){
  console.log('state:',(await room.innerText({timeout:1500}).catch(()=>'' )).slice(0,540))
  await p.screenshot({path:'.studio3/motion-lab/error.png'})
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,800));process.exitCode=1})
