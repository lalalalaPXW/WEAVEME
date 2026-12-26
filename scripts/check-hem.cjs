// Paint a trace through the same editor used for camera scissors.
// Deny camera access so this also exercises the pointer-only path.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const origin='http://127.0.0.1:7841'
async function check(){
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 try{
 const mobile=process.argv.includes('--touch')
 const page=await b.newPage({hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1440,height:900},serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin===origin||['data:','blob:'].includes(url.protocol))return r.continue()
  return r.abort()
 })
 await page.addInitScript(()=>{window.cameraCalls=0;navigator.mediaDevices.getUserMedia=async()=>{window.cameraCalls++;throw new DOMException('test','NotAllowedError')}})
 page.setDefaultTimeout(18000)
 await page.goto(origin)
 const click=(name,where=page)=>where.getByRole('button',{name,exact:true}).first().click()
 const dialog=page.getByRole('dialog')
 const stage=page.getByLabel('沿下摆横划裁短')
 const rev=async()=>Number((await page.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
 const capture=async name=>{if(process.env.WEAVEME_PROOF)await dialog.screenshot({path:path.join(process.env.WEAVEME_PROOF,(mobile?'mobile-':'')+name+'.png')})}
 await click('带入设计工作台　↗')
 await click('截图试穿')
 await dialog.getByLabel('商品截图').setInputFiles(path.resolve(__dirname,'../deliverables/竞品验证/试穿参考-红色长袖.png'))
 await dialog.getByAltText('提取的衣物').waitFor({timeout:60000})
 await click('仅将衣物送入设计台',dialog)
 await dialog.waitFor({state:'hidden'})
 const initial=await rev()
 await click(mobile?'划线裁短':'隔空设计 · 开相机')
 await stage.waitFor()
 await page.waitForTimeout(900)
 await stage.scrollIntoViewIfNeeded()
 const box=await stage.boundingBox()
 assert.ok(Math.abs(box.height-box.width)<1&&(!mobile||box.width<=390))
 const cdp=await page.context().newCDPSession(page)
 const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:box.x+box.width*x,y:box.y+box.height*(.64+.045*x)}]:[]})
 const move=(x,steps)=>page.mouse.move(box.x+box.width*x,box.y+box.height*(.64+.045*x),{steps})
 if(mobile){await touch('touchStart',.12);await touch('touchMove',.43)}
 else{await move(.12,1);await page.mouse.down();await move(.43,11)}
 await capture('hem-path')
 if(mobile)await touch('touchEnd');else await page.mouse.up()
 assert.equal(await rev(),initial)
 if(mobile){await touch('touchStart',.12);await touch('touchMove',.92);await touch('touchEnd')}
 else{await move(.12,1);await page.mouse.down();await move(.92,32);await page.mouse.up()}
 await dialog.getByText('已裁短 · 可撤销',{exact:true}).waitFor()
 await page.waitForTimeout(700)
 console.log('cut',await dialog.locator('.airGuide [role=status]').allTextContents())
 await capture('hem-done')
 assert.equal(await rev(),initial+1)
 await click('撤销',dialog)
 assert.equal(await rev(),initial+2)
 await click('关闭　×',dialog)
 await click('↷ 重做')
 await click('照片迁移衣服')
 await click('继续编辑当前图样',dialog)
 await page.waitForTimeout(850)
 await capture('hem-reopen')
 const pixels=await dialog.locator('canvas[width="960"]:visible').first().evaluate(c=>[.5,.8].map(y=>c.getContext('2d').getImageData(480,y*960,1,1).data[3]))
 assert.ok(pixels[0]>150)
 assert.equal(pixels[1],0)
 assert.equal(await page.evaluate(()=>window.cameraCalls),mobile?0:1)
 assert.deepEqual(errors,[])
 console.log('Partial stroke unchanged, cut and undo one revision each, reopened photo')
 }finally{await b.close()}
}
check().catch(e=>{console.error(e);process.exitCode=1})
