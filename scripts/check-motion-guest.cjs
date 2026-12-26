// Serve the built guest assets from disk, intercepting all traffic inside Edge.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
;(async()=>{
 const root=path.resolve('dist-demo')
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const p=await b.newPage({viewport:{width:390,height:850}})
  const requests=[],errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,140))})
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('摄像头已禁用')}})
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(['data:','blob:'].includes(u.protocol))return r.continue()
   const file=path.resolve(root,u.pathname==='/'?'index.html':'.'+u.pathname)
   if(u.origin!=='http://127.0.0.1'||r.request().method()!=='GET'||!file.startsWith(root+path.sep)||!fs.existsSync(file)){
    requests.push(u.pathname);return r.abort()
   }
   return r.fulfill({path:file})
  })
  await p.goto('http://127.0.0.1/')
  await p.getByRole('button',{name:'小梭 AI',exact:true}).first().waitFor()
  await p.getByRole('button',{name:'动态试衣',exact:true}).first().click()
  const room=p.locator('.motionRoom')
  assert.equal(await room.getByText('试用样片').count(),0)
  await room.getByLabel('人物照片或视频').setInputFiles('public/photos/wear.png')
  await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit==='A 3D')
  assert.equal(await room.getByText('定格精修',{exact:true}).count(),0)
  assert(await room.getByLabel('融合衣缘').isChecked())
  await room.getByText('双款对比',{exact:true}).click()
  await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit==='A 3D / B 3D')
  await p.screenshot({path:'deliverables/动态试衣/guest.png'})
  assert(await room.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1))
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[])
  console.log('Guest mobile entry, uploads kept in the browser, pair, offline assets OK')
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,800));process.exitCode=1})
