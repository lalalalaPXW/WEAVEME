// Local browser regression. Start the guest build on 7841 first.
// Requires Playwright and Edge. The test never starts a camera or GPU job.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const origin=process.argv[2]||'http://127.0.0.1:7841'
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/)
async function check(){
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'})
  let jobs=0
  await page.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.pathname==='/ai/try-on'){jobs++;return route.abort()}
   if(url.protocol==='data:'||url.protocol==='blob:'||url.origin===origin)return route.continue()
   return route.abort()
  })
  await page.goto(origin)
  const fit=page.locator('.photoTry')
  const click=name=>fit.getByRole('button',{name,exact:true}).click()
  await page.getByRole('button',{name:'带入设计工作台　↗',exact:true}).first().click()
  await page.getByRole('button',{name:'截图试穿',exact:true}).first().click()
  await fit.getByLabel('商品截图').setInputFiles(path.resolve(__dirname,'../deliverables/竞品验证/试穿参考-红色长袖.png'))
  assert.equal(await fit.locator('.garmentRedraw').count(),0)
  assert.equal(await fit.getByRole('button',{name:/衣物参考|局部重绘|姿态贴合/}).count(),0)
  await fit.getByAltText('提取的衣物').waitFor({timeout:60000})
  await fit.getByLabel('真人照片').setInputFiles(path.resolve(__dirname,'../public/photos/1.png'))
  await fit.getByText(/三维投影|软件投影/).waitFor()
  // Pose recognition already finished. Only disable WebGL for new renderers.
  await page.evaluate(()=>{
   const original=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(type,...options){
    return type==='webgl2'?null:original.call(this,type,...options)
   }
  })
  for(const kind of ['连衣裙','上装']){
   await click(kind)
   await fit.getByText(/软件投影/).waitFor({timeout:10000})
  }
  const [dl]=await Promise.all([page.waitForEvent('download'),click('下载试穿 PNG')])
  assert.ok(dl.suggestedFilename().includes('投影'))
  assert.equal(await dl.failure(),null)
  await fit.locator('summary').filter({hasText:'本地交换'}).click()
  const [bundle]=await Promise.all([page.waitForEvent('download'),click('下载含人物照片的试穿包')])
  assert.equal(await bundle.failure(),null)
  await bundle.saveAs('fusion-fit-fixture.zip')
  const prepared=require('fflate').unzipSync(require('node:fs').readFileSync('fusion-fit-fixture.zip'))
  for(const mode of ['pad','stretch']){
   await fit.getByLabel('回传构图').selectOption(mode)
   await fit.getByLabel('回传试穿照').setInputFiles({name:'prepared.png',mimeType:'image/png',buffer:Buffer.from(prepared['prepared/person.png'])})
   await fit.getByAltText('回传图局部合成').waitFor()
   await fit.getByText(/外部回传 · 遮罩合成/).waitFor()
  }
  const returns=['FitDiT','IDM-VTON','OOTDiffusion','第四张'].map(name=>({name:name+'-result.png',mimeType:'image/png',buffer:Buffer.from(prepared['prepared/person.png'])}))
  await fit.getByLabel('回传构图').selectOption('pad')
  await fit.getByLabel('回传试穿照').setInputFiles(returns)
  await fit.getByLabel('显示试穿版本').locator('option').filter({hasText:/第四张/}).waitFor({state:'attached'})
  assert.equal(await fit.getByLabel('试穿对照版本').inputValue(),'file-1')
  assert.equal(await fit.getByLabel('原图对比').inputValue(),'50')
  await fit.getByLabel('显示试穿版本').selectOption('3')
  await fit.getByLabel('试穿对照版本').selectOption('file-0')
  await fit.getByLabel('回传试穿照').setInputFiles([returns[0],{...returns[1],buffer:Buffer.from(prepared['person.png'])}])
  await fit.getByRole('status').filter({hasText:'768'}).waitFor()
  assert.equal(await fit.getByLabel('显示试穿版本').inputValue(),'3')
  assert.equal(await fit.getByLabel('试穿对照版本').inputValue(),'file-0')
  await fit.getByLabel('回传构图').selectOption('original')
  await fit.getByText('短袖双面标注 · Cloth2Tex').click()
  for(let side=0;side<2;side++){
   if(side)await fit.getByRole('button',{name:/背面 0\/12/}).click()
   const sample=await page.evaluate(()=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    canvas.width=canvas.height=512
    ctx.fillStyle='#1d6357';ctx.fillRect(128,104,256,300);ctx.fillRect(48,110,416,110)
    return canvas.toDataURL().split(',')[1]
   })
   await fit.getByLabel('短袖平铺图').setInputFiles({name:'shirt.png',mimeType:'image/png',buffer:Buffer.from(sample,'base64')})
   const svg=fit.getByLabel('标注衣物')
   await svg.waitFor()
   const rect=await svg.boundingBox()
   for(let j=0;j<13-side;j++){
    await svg.click({position:{x:rect.width*(.1+.18*(j%5)),y:rect.height*(.2+.25*Math.floor(j/5))}})
   }
  }
  const [marks]=await Promise.all([page.waitForEvent('download'),click('导出双面标注')])
  await marks.saveAs('fusion-landmarks.zip')
  await fit.getByText('短袖双面标注 · Cloth2Tex').click()
  await fit.getByLabel('回传试穿照').setInputFiles(path.resolve(__dirname,'../public/photos/1.png'))
  await fit.getByAltText('回传图局部合成').waitFor()
  await fit.getByText(/外部回传 · 遮罩合成/).waitFor()
  await fit.locator('summary').filter({hasText:'本地交换'}).click()
  const consent=fit.locator('.fitConsent input')
  if(await consent.count()){
   await consent.check()
   await click('保留款式')
   assert.equal(await consent.isChecked(),false)
   await fit.getByRole('button',{name:/^自然重绘/}).click()
  }
  for(const width of [320,390,768]){
   await page.setViewportSize({width,height:844})
   for(const tab of ['选图','调整',await consent.count()?'生成与导出':'导出']){
    await click(tab)
    assert.ok(await fit.evaluate(el=>el.scrollWidth<=el.clientWidth+1),tab+' at '+width)
   }
  }
  if(await consent.count()){
   await fit.getByAltText('回传图局部合成').waitFor()
   await click('点选原衣残留')
   assert.equal(await fit.getByRole('button',{name:'点选补涂',exact:true}).getAttribute('aria-pressed'),'true')
   const mask=fit.getByLabel('试穿遮罩')
   const sample=()=>mask.evaluate(c=>c.getContext('2d').getImageData(Math.round(c.width*.9),Math.round(c.height*.45),1,1).data[0])
   await mask.scrollIntoViewIfNeeded()
   const box=await mask.boundingBox(),before=await sample()
   await page.mouse.click(box.x+.9*box.width,box.y+.45*box.height)
   assert.ok(await sample()>before+50)
   await click('撤销上一步')
   assert.equal(await sample(),before)
   await click('取消')
  }
  assert.equal(jobs,0)
  console.log('Photo try-on OK. Software projection, PNG download, narrow screens and no generation requests.')
 }finally{await browser.close()}
}
check().catch(error=>{console.error(error);process.exitCode=1})
