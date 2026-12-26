const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const base=process.env.WEAVEME_REGRESSION==='1'?'.studio3/agent-fit/contact-regression/':'deliverables/动态防穿/'
fs.mkdirSync(base,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const issues=[]
 try{
 for(const mobile of [false,true]){
  if(process.env.ONLY_FLAT&&!mobile||process.env.ONLY_DESK&&mobile)continue
  const p=await b.newPage({viewport:{width:mobile?390:1520,height:mobile?850:960}})
  p.on('pageerror',e=>issues.push(e.message))
  p.setDefaultTimeout(85000)
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(['file:','blob:','data:'].includes(u.protocol))return r.continue()
   issues.push(u.origin+u.pathname);return r.abort()
  })
  await p.addInitScript(flat=>{
   navigator.mediaDevices.getUserMedia=async()=>{throw Error('no camera')}
   if(flat){
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){return /^webgl/.test(type)?null:get.call(this,type,...args)}
   }
  },mobile)
  const click=async(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
  const load=async file=>{
   await p.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href);await click('开始创作')
   await p.locator('input[accept=".weaveme"]').setInputFiles(file)
   await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
   await p.getByRole('button',{name:/版型$/}).first().click()
  }
  const grab=async(name,button)=>{
   const wait=p.waitForEvent('download')
   await click(button);await (await wait).saveAs(base+name)
  }
  try{
   const id=mobile?'窄屏':'桌面'
   await load('deliverables/动态防穿/同桥三坠.weaveme')
   if(mobile){
    await p.getByRole('button',{name:/首饰$/}).first().click()
    await p.getByRole('button',{name:/编辑自由结构/}).first().click()
    const rail=p.locator('dialog.railBench')
    const picker=rail.getByLabel('切换路径')
    if(await picker.isVisible())await picker.selectOption('9')
    else await rail.locator('.railList button').nth(9).click({timeout:8000})
    const backing=rail.getByRole('button',{name:'深色底',exact:true})
    assert.equal(await backing.getAttribute('aria-pressed'),'true')
    await backing.click()
    assert.equal(await backing.getAttribute('aria-pressed'),'false')
    await backing.click()
    await click('预演摆动',rail)
    const svg=rail.locator('.proofSurface svg[data-swing]')
    await svg.waitFor({timeout:15000})
    const links=svg.locator('[data-link][transform]')
    assert.equal(await links.count(),30)
    const transform=()=>links.last().getAttribute('transform')
    const prior=await transform()
    await p.waitForTimeout(520)
    assert.notEqual(await transform(),prior)
    await p.screenshot({path:base+'二维摆动.png'})
    await click('放大选段',rail)
    await p.waitForTimeout(500)
    assert((await svg.getAttribute('viewBox')).endsWith('44 44'))
    await p.screenshot({path:base+'链节放大.png'})
    await click('查看整件',rail)
    assert.equal(await svg.getAttribute('viewBox'),'-52 -52 104 104')
    await click('停止摆动并复位',rail)
    await svg.waitFor({state:'detached'})
    assert.equal(await rail.locator('[data-link][transform]').count(),0)
    console.log('SVG animation, 30 links moved and restored')
    if(process.env.ONLY_RAIL)continue
    await load('deliverables/动态防穿/同桥三坠.weaveme')
   }
   await click('动态试衣');await click('试用样片')
   const canvas=p.locator('.motionFrame canvas')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit)
   const fit=await canvas.getAttribute('data-fit')
   assert(fit.includes(mobile?'2D':'3D'))
   const room=p.locator('.motionRoom')
   await room.getByLabel('同款耳坠').selectOption({index:1})
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas').dataset.ears==='2')
   await room.getByLabel('耳坠大小').fill('175')
   await p.waitForTimeout(700)
   const raw=await canvas.evaluate(c=>c.toDataURL())
   const toggle=room.getByLabel('头发遮住耳坠')
   await grab(id+'原位.png','保存画面')
   await toggle.check()
   await p.waitForTimeout(500)
   const diff=await canvas.evaluate(async(c,raw)=>{
    const img=new Image();img.src=raw;await img.decode()
    const t=document.createElement('canvas');t.width=c.width;t.height=c.height
    const ctx=t.getContext('2d');ctx.drawImage(img,0,0)
    const a=ctx.getImageData(0,0,c.width,c.height).data,b=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let count=0,x0=c.width,y0=c.height,x1=0,y1=0
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>6){
     const x=i/4%c.width,y=Math.floor(i/4/c.width)
     count++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
    }
    return {count,x0,y0,x1,y1}
   },raw)
   console.log(id,fit,'hair mask',diff)
   await grab(id+'发丝.png','保存画面')
   assert(diff.count>0&&diff.y1<320)
   await toggle.uncheck()
   await p.waitForFunction(raw=>document.querySelector('.motionFrame canvas').toDataURL()===raw,raw,{timeout:12000})
   if(mobile)assert(await room.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
   await toggle.check()
   const src='data:image/png;base64,'+fs.readFileSync('public/photos/wear.png').toString('base64')
   await p.evaluate(async src=>{
    const c=document.createElement('canvas');c.width=384;c.height=480
    const g=c.getContext('2d'),im=new Image();im.src=src;await im.decode()
    const stream=c.captureStream(15),rec=new MediaRecorder(stream,{mimeType:'video/webm'})
    const data=[],stopped=new Promise(resolve=>rec.onstop=resolve)
    rec.ondataavailable=e=>data.push(e.data);rec.start()
    for(let i=0;i<210;i++){
     g.save();g.translate(192+14*Math.sin(i*.125),240);g.rotate(.045*Math.sin(i*.18));g.drawImage(im,-220,-275,440,550);g.restore()
     await new Promise(r=>setTimeout(r,68))
    }
    rec.stop();await stopped;stream.getTracks().forEach(t=>t.stop())
    const input=document.querySelector('[aria-label="人物照片或视频"]')
    window.proof=[]
    const target=document.querySelector('.motionFrame canvas')
    new MutationObserver(()=>{
     if(target.dataset.fit)window.proof.push([target.dataset.frame,target.dataset.ears,target.dataset.mask])
    }).observe(target,{attributes:true,attributeFilter:['data-frame']})
    const transfer=new DataTransfer();transfer.items.add(new File(data,'movement.webm',{type:'video/webm'}))
    input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}))
   },src)
   await click('收集 12 帧后暂停')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.clip==='12',null,{timeout:52000})
   const frames=await p.evaluate(()=>window.proof)
   console.log(id,'file',frames.length,'fitted, two ears + mask',frames.filter(t=>t[1]==='2'&&t[2]==='on').length)
   assert(frames.filter(t=>t[1]==='2'&&t[2]==='on').length>=10)
   await grab(id+'跟随.png','保存画面')
   await p.screenshot({path:base+id+'定格.png'})
   const t=room.getByLabel('视频时间')
   if(await t.count()){
    const prior=await canvas.getAttribute('data-frame')
    await t.fill('0.1')
    await p.waitForFunction(frame=>{
     const c=document.querySelector('.motionFrame canvas')
     return c.dataset.frame!==frame&&c.dataset.ears==='2'
    },prior,{timeout:15000})
    console.log('Seek restored both ears')
   }
  }catch(e){
   console.log('Frames',await p.evaluate(()=>window.proof?.slice(-24)))
   console.error((await p.locator('body').innerText()).slice(-580))
   await p.screenshot({path:'.studio3/agent-fit/28-failure.png'});throw e
  }finally{await p.close()}
 }
 assert.deepEqual(issues,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
