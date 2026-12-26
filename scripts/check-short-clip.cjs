const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const base=process.env.WEAVEME_REGRESSION==='1'?'.studio3/agent-fit/clip-regression/':'deliverables/短片回看/'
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
   await click('动态试衣');await click('试用样片')
   const canvas=p.locator('.motionFrame canvas')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit)
   const fit=await canvas.getAttribute('data-fit')
   assert(fit.includes(mobile?'2D':'3D'))
   const room=p.locator('.motionRoom')
   await room.getByLabel('同款耳坠').selectOption({index:1})
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas').dataset.ears==='2')
   const src='data:image/png;base64,'+fs.readFileSync('public/photos/wear.png').toString('base64')
   const record=async (count)=>{
   await p.evaluate(async ({src,count})=>{
    const c=document.createElement('canvas');c.width=384;c.height=480
    const g=c.getContext('2d'),im=new Image();im.src=src;await im.decode()
    const stream=c.captureStream(15),rec=new MediaRecorder(stream,{mimeType:'video/webm'})
    const data=[],stopped=new Promise(resolve=>rec.onstop=resolve)
    rec.ondataavailable=e=>data.push(e.data);rec.start()
    for(let i=0;i<count;i++){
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
   },{src,count})
   }
   const n=mobile?24:12
   await record(mobile?58:40)
   await room.getByLabel('短片采样帧数').selectOption(String(n))
   await click(mobile?'从片头收集':'收集 '+n+' 帧后暂停')
   await p.waitForFunction(n=>document.querySelector('.motionFrame canvas')?.dataset.clip===String(n),n,{timeout:26000})
   await room.getByRole('button',{name:'继续播放'}).waitFor({timeout:3000})
   console.log(id,'collected',n)
   await p.screenshot({path:base+id+'采样.png'})
   await click('修正视频遮挡')
   await room.locator('.clipStrip button').last().waitFor({timeout:6000})
   assert.equal(await room.locator('.clipStrip button').count(),n)
   await click('试穿',room)
   await grab(id+'试穿.zip','导出试穿帧')
   const {unzipSync}=require('fflate')
   const files=unzipSync(fs.readFileSync(base+id+'试穿.zip'))
   const times=Object.keys(files).map(k=>Number(k.match(/-(\d+)ms.png$/)[1]))
   assert.equal(times.length,n)
   if(mobile)assert(times[0]<200,'sampling from start missed the first frame')
   assert(times.every((t,i)=>!i||t>times[i-1]))
   assert.equal(new Set(Object.values(files).map(v=>Buffer.from(v).toString('base64'))).size,n)
   console.log(id,'different PNG frames and times',times)
   await grab(id+'试穿.webm','导出无声 WebM')
   const data=fs.readFileSync(base+id+'试穿.webm')
   assert(data.length>8000)
   const result=await p.evaluate(async raw=>{
    const v=document.createElement('video')
    v.src='data:video/webm;base64,'+raw
    await new Promise((resolve,reject)=>{v.onloadeddata=resolve;v.onerror=reject})
    return [v.videoWidth,v.videoHeight,v.mozHasAudio??false]
   },data.toString('base64'))
   assert.deepEqual(result.slice(0,2),[384,480])
   console.log('WebM decoded',result.slice(0,2))
   await p.screenshot({path:base+id+'回看.png'})
   await click('返回试衣')
   await click('停止收集并清空')
   await record(9)
   await click('收集 '+n+' 帧后暂停')
   await click('从头重采')
   await room.getByText(/片段结束/).first().waitFor({timeout:16000})
   const partial=Number(await canvas.getAttribute('data-clip'))
   assert(partial>=2&&partial<n)
   console.log(id,'partial',partial)
   await p.screenshot({path:base+id+'短片.png'})
   await click('从头重采')
   await room.getByText(/片段结束/).first().waitFor({timeout:16000})
   assert(Number(await canvas.getAttribute('data-clip'))>=2)
   await click('清空画面')
   assert.equal(await canvas.getAttribute('data-clip'),null)
   console.log('Partial clip retained, restarted and cleared')
  }catch(e){
   console.log('Frames',await p.evaluate(()=>window.proof?.slice(-24)))
   console.error((await p.locator('body').innerText()).slice(-580))
   await p.screenshot({path:'.studio3/agent-fit/29-failure.png'});throw e
  }finally{await p.close()}
 }
 assert.deepEqual(issues,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
