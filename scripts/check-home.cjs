// Run after build:pages with Playwright and Edge. No external requests or camera.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const base='https://weaveme.invalid/WEAVEME/',dir=path.resolve('docs')
const mime={js:'text/javascript',css:'text/css',webp:'image/webp',png:'image/png',html:'text/html'}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const p=await browser.newPage({viewport:{width:1370,height:802},deviceScaleFactor:1.5,reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(14000)
  const problems=[],requests=[]
  let freeSlide,freeWall,freeEditor
  const slides=new Promise(ok=>freeSlide=ok),wall=new Promise(ok=>freeWall=ok),editor=new Promise(ok=>freeEditor=ok)
  p.on('pageerror',e=>problems.push(e.message))
  await p.route('**/*',async r=>{
   const url=r.request().url()
   if(!url.startsWith(base)||r.request().method()!=='GET'){problems.push(url.slice(0,95));return r.abort()}
   const name=decodeURIComponent(url.slice(base.length))||'index.html'
   const f=path.resolve(dir,name)
   assert(f.startsWith(dir+path.sep))
   requests.push(name)
   if(/\/1\.(webp|png)$/.test(name))await slides
   if(/\/(life|fix)/.test(name))await wall
   if(/\/main-.*js$/.test(name))await editor
   if(/\/2\.webp$/.test(name))return r.abort()
   await r.fulfill({path:f,contentType:mime[name.split('.').pop()]||'application/octet-stream'})
  })
  await p.goto(base,{waitUntil:'commit'})
  await p.locator('.hero .folio.current').waitFor()
  const frame=()=>p.locator('.hero .folio.current').getAttribute('data-frame')
  const check=async()=>{
   const edges=await p.evaluate(()=>['header','.hero section','.orb'].map(s=>{
    const b=document.querySelector(s).getBoundingClientRect()
    return [s,b.left,b.right,innerWidth,b.top,b.bottom,innerHeight]
   }))
   for(const [s,left,right,w,top,bottom,h] of edges)assert(left>=-1&&right<=w+1&&(s!=='.orb'||top>=0&&bottom<=h+1),JSON.stringify(edges))
  }
  assert.equal(await p.locator('.launchLook').evaluate(el=>getComputedStyle(el).borderTopStyle),'solid','first paint must include the original outline')
  assert(await p.evaluate(()=>window.weaveShuttle?.startsWith('data:image/webp;base64,')))
  await p.locator('button.orb img').evaluate(img=>img.decode())
  await check()
  await p.waitForTimeout(5300)
  assert.equal(await frame(),'architecture','keep whole current frame when the next is slow')
  assert.equal(await p.locator('.turn.reverse').count(),0,'leave title visible until photos arrive')
  assert(!requests.some(n=>/\/(pet|0|life\d|fix\d)\.png$/.test(n)),'originals should be fetched only on demand')
  await p.getByLabel('暂停',{exact:true}).click()
  freeSlide()
  freeWall()
  await p.locator('.wall button').first().waitFor()
  assert.equal(await frame(),'architecture','pause cancels a pending switch')
  await p.getByLabel('下一张',{exact:true}).click()
  await p.locator('.current[data-frame=offset]').waitFor()
  await p.getByLabel('下一张',{exact:true}).click()
  await p.locator('.current[data-frame=dissolve]').waitFor()
  assert(requests.includes('photos/2.png'),'invalid preview must fall back to the original')
  for(const [width,height] of [[1101,645],[390,844],[980,740],[1366,768],[1920,920]]){
   await p.setViewportSize({width,height})
   await p.waitForTimeout(240)
   await check()
  }
  await p.getByRole('button',{name:'开始创作',exact:true}).click()
  freeEditor()
  await p.locator('.rail').waitFor()
  assert.equal(await p.locator('.rail button').count(),10)
  assert.deepEqual(problems,[])
  console.log('Slow and failed images, pause, complete cover, title, shuttle, resize and first queued click passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
