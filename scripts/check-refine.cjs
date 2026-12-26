// Only the bundled, fully clothed test sample. No user files or live camera.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const fs=require('node:fs')
const natural=process.argv.includes('--natural'),pair=process.argv.includes('--pair')
if(pair&&(!process.argv.includes('--deep')||!process.argv.includes('--model')||natural))throw Error('Use --pair --model --deep')
const real=process.argv.includes('--model'),out=natural?'.studio3/mirror-check/natural/':process.argv.includes('--deep')?'deliverables/深度复用/定格/':'deliverables/试衣精修/'
const target='http://127.0.0.1:7834/try-on'
let service
async function start(){
 service=spawn('python',['-X','utf8','reconstruction/service.py'],{windowsHide:true,env:{...process.env,HF_HUB_OFFLINE:'1',TRANSFORMERS_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1'}})
 service.stderr.on('data',s=>console.log(String(s).slice(-220)))
 await new Promise((resolve,reject)=>{
  service.on('error',reject)
  service.on('exit',()=>reject(Error('Local test service unavailable. Use --running only with a trusted studio already running.')))
  service.stdout.on('data',s=>{console.log(String(s).trim());if(String(s).includes('local service ready'))resolve()})
 })
}
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 if(real&&!process.argv.includes('--running'))await start()
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1440,height:960}})
 const errors=[],outside=[]
 let posts=0
 const room=p.locator('.motionRoom'),screen=room.locator('.motionFrame canvas')
 const click=name=>room.getByRole('button',{name,exact:true}).first().click()
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,100))})
 await p.route('**/*',async r=>{
  const req=r.request(),url=req.url()
  if(/^(blob|data|file):/.test(url))return r.continue()
  if(url!==target){outside.push(new URL(url).origin);return r.abort()}
  if(req.method()==='POST')posts++
  if(real)return r.continue()
  return r.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'null'}})
 })
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=()=>{throw Error('No devices')}})
 p.setDefaultTimeout(25000)
 try{
  await p.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:60000})
  await p.getByRole('button',{name:'开始创作',exact:true}).click()
  await p.getByRole('button',{name:'动态试衣',exact:true}).click()
  await click('试用样片')
  await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit==='A 3D')
  await room.getByLabel('导入衣服').setInputFiles('deliverables/全局创作/couture.weaveme')
  await room.getByText('couture.weaveme',{exact:true}).waitFor()
  await p.waitForTimeout(500)
  await click('按原衣对齐');await p.waitForTimeout(400)
  const save=async(c,path)=>fs.writeFileSync(path,Buffer.from((await c.evaluate(el=>el.toDataURL())).split(',')[1],'base64'))
  const before=await screen.evaluate(el=>el.toDataURL())
  await save(screen,real?out+'preview.png':'.studio3/mirror-check/baseline.png')
  assert.equal(posts,0)
  assert.equal(await room.getByRole('button',{name:'定格精修',exact:true}).count(),1,'missing frozen-frame refinement')
  await click('定格精修')
  await room.getByText('本机精修',{exact:true}).waitFor()
  assert.equal(posts,0)
  if(natural){
   await click('自然融合')
   assert.equal(await room.getByRole('button',{name:'自然融合',exact:true}).getAttribute('aria-pressed'),'true')
  }
  const elapsed=Date.now()
  await click('在本机生成')
  await p.waitForFunction(()=>document.querySelector('[data-result="ready"],.freezeBox [role=alert]'),null,{timeout:380000})
  console.log('elapsed ms',Date.now()-elapsed,'local requests',posts)
  const result=room.locator('[data-result="ready"]')
  if(real){
   assert.equal(await result.count(),1,await room.locator('.freezeBox').innerText())
   await save(result,out+'refined.png')
   const verifyTrousers=async canvas=>{
    const baseline='deliverables/深度复用/自然/refined.png'
    const before=fs.existsSync(baseline)?'data:image/png;base64,'+fs.readFileSync(baseline).toString('base64'):null
    const counts=await canvas.evaluate(async (c,before)=>{
     const src=new Image();src.src=window.studioPhoto('wear');await src.decode()
     const raw=document.createElement('canvas');raw.width=c.width;raw.height=c.height
     raw.getContext('2d').drawImage(src,0,0,c.width,c.height)
     const region=t=>t.getContext('2d').getImageData(409,785,25,38).data
     const b=region(raw)
     const diff=a=>{
      let changed=0
      for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>3)changed++
      return changed
     }
     let prior=null
     if(before){
      const saved=new Image();saved.src=before;await saved.decode()
      raw.getContext('2d').drawImage(saved,0,0)
      prior=diff(region(raw))
     }
     return {prior,after:diff(region(c))}
    },before)
    console.log('Outside natural hem',counts,'of 950')
    assert.equal(counts.after,0,'generated haze below the right hem')
   }
   if(natural)await verifyTrousers(result)
   const delta=await result.evaluate(async c=>{
    const g=c.getContext('2d'),r=g.getImageData(0,0,c.width,c.height).data
    const img=new Image();img.src=window.studioPhoto('wear');await img.decode()
    const source=document.createElement('canvas')
    source.width=c.width;source.height=c.height
    const s=source.getContext('2d');s.drawImage(img,0,0,c.width,c.height)
    const raw=s.getImageData(0,0,c.width,c.height).data
    let head=0,changed=0
    for(let i=0;i<r.length;i+=4){
     const e=Math.abs(r[i]-raw[i])+Math.abs(r[i+1]-raw[i+1])+Math.abs(r[i+2]-raw[i+2])
     if(i<r.length*.125&&e>3)head++
     if(e>26)changed++
    }
    // Measure the artificial straight cutoff in this fixed 768 x 960 fixture.
    let seam=0
    for(let y=810;y<885;y++){
     let total=0
     for(let x=270;x<460;x++)for(let z=0;z<3;z++){
      const i=4*(y*c.width+x)+z
      total+=Math.abs(r[i]-r[i+4*c.width])
     }
     seam=Math.max(seam,total/(3*190))
    }
    // Just above the asymmetrical hem the original dark panel must stay
    // opaque, while the trousers 24 pixels below should stay uncovered.
    const hem=r[4*(833*c.width+307)+1]
    const cuff=r[4*(862*c.width+307)+1]
    return {head,changed,seam,hem,cuff}
   })
   console.log('pixel changes',delta)
   assert.equal(delta.head,0);assert(delta.changed>15000);assert(delta.seam<34,'horizontal ankle cutoff')
   // Exact hem coordinates belong only to the locked design. Natural mode redraws it.
   if(!natural)assert(delta.hem<75&&delta.cuff>160,'premature fade over the hem')
   await click('前后对照')
   await room.getByLabel('精修分界').fill('47')
   await p.screenshot({path:out+'refine-room.png'})
   const download=p.waitForEvent('download')
   await click('保存精修图')
   const data=await (await download).path()
   assert(fs.readFileSync(data).equals(fs.readFileSync(out+'refined.png')),'download includes divider or input')
   if(pair){
    const original=await result.evaluate(c=>c.toDataURL())
    await click('自然融合')
    await p.waitForFunction(()=>!document.querySelector('[data-result="ready"]'),null,{timeout:2500})
    assert.equal(await room.getByRole('button',{name:'保存精修图'}).count(),0)
    assert.equal(posts,1)
    const t=Date.now()
    await click('在本机生成')
    await p.waitForFunction(()=>document.querySelector('[data-result="ready"],.freezeBox [role=alert]'),null,{timeout:380000})
    assert.equal(await result.count(),1,await room.locator('.freezeBox').innerText())
    const second=await result.evaluate(c=>c.toDataURL())
    console.log('Natural ms',Date.now()-t,'requests',posts)
    assert.notEqual(second,original)
    await save(result,out+'natural.png')
    await verifyTrousers(result)
    await click('保留设计细节')
    assert.equal(await result.evaluate(c=>c.toDataURL()),original)
    await click('前后对照')
    await room.getByLabel('对照内容').selectOption('natural')
    await room.getByLabel('精修分界').fill('47')
    const left=await room.locator('.freezeStage canvas').nth(1).evaluate(c=>c.getContext('2d').getImageData(325,394,1,1).data.join(','))
    await p.screenshot({path:out+'pair.png'})
    await click('自然融合')
    assert.equal(await result.evaluate(c=>c.toDataURL()),second)
    assert.equal(await result.evaluate(c=>c.getContext('2d').getImageData(325,394,1,1).data.join(',')),left)
    assert.equal(posts,2)
   }
  }else{
   assert.match(await room.locator('.freezeBox [role=alert]').innerText(),/本机/)
  }
  await click('回到试衣')
  assert.equal(await screen.evaluate(el=>el.toDataURL())===before,true)
  assert.equal(posts,pair?2:1)
  assert.deepEqual(outside,[]);assert.deepEqual(errors,[])
  console.log(real?'Local model, full result, comparison, PNG and return passed':'Failure recovery passed')
 }catch(e){
  await p.screenshot({path:'.studio3/mirror-check/problem.png'})
  throw e
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,560));process.exitCode=1}).finally(()=>service?.kill())
