const {chromium}=require('playwright'),assert=require('node:assert/strict')
const sample=process.argv.includes('--sample'),facets=process.argv.includes('--facets')
const output=facets?'iris':'radial'
const origin='http://127.0.0.1:7841',mobile=process.argv.includes('--mobile')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:[mobile?'--disable-webgl':'--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},serviceWorkers:'block'})
 const errors=[]
 const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
 const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
 const shot=async n=>{if(process.env.WEAVEME_PROOF)await p.screenshot({path:require('node:path').join(process.env.WEAVEME_PROOF,(facets?'iris-':'ring-')+(sample?'sample-':mobile?'mobile-':'')+n+'.png')})}
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,130))})
 try{
 const localFile=require('node:url').pathToFileURL(require('node:path').resolve(__dirname,'../deliverables/WEAVEME-工作室-v5.html')).href
 await p.route('**/*',r=>{const u=new URL(r.request().url());return (sample?u.href===localFile:u.origin===origin)||['data:','blob:'].includes(u.protocol)?r.continue():r.abort()})
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('disabled','NotAllowedError')}})
 p.setDefaultTimeout(10000)
 if(sample){
  await p.goto(localFile,{timeout:60000})
  await click('开始创作')
  await p.getByLabel('工程名称').fill(facets?'星棱 · 自定主石':'青岚 · 联动戒圈')
  await p.getByLabel('工程名称').blur()
 }else{
  await p.goto(origin)
  await click('带入设计工作台　↗')
 }
 await p.getByRole('button',{name:/首饰$/}).first().click()
 await p.getByText('首饰工坊',{exact:true}).waitFor()
 if(process.argv.includes('--ears')){
  await click('耳坠 ＋')
  await click('3D 试戴 · 单件')
  await p.getByLabel('试戴照片').setInputFiles(require('node:path').resolve(__dirname,'../public/photos/1.png'))
  await p.getByText(/耳侧照片定位/).waitFor({timeout:18000})
  const board=p.locator('.wearOnly canvas').first()
  await board.scrollIntoViewIfNeeded()
  await p.getByLabel('试戴大小').fill('1.4')
  await p.waitForTimeout(350)
  await shot('ears')
  const saved=p.waitForEvent('download')
  await click('保存试戴图')
  const out=await saved
  assert.equal(out.suggestedFilename(),'首饰试戴.png')
  const bytes=require('node:fs').readFileSync(await out.path())
  assert.equal(bytes.readUInt32BE(16),960)
  assert.equal(bytes.readUInt32BE(20),720)
  const changed=await board.evaluate(async (c,b64)=>{
   const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode()
   const tmp=document.createElement('canvas');tmp.width=c.width;tmp.height=c.height
   const g=tmp.getContext('2d');g.drawImage(img,0,0)
   const a=g.getImageData(0,0,c.width,c.height).data,b=c.getContext('2d').getImageData(0,0,c.width,c.height).data
   let diff=0
   for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])>12)diff++
   return diff
  },bytes.toString('base64'))
  assert.ok(mobile?changed>30:changed===0,'PNG overlay difference '+changed)
  await click('复位大小和角度')
  assert.equal(await p.getByLabel('试戴大小').inputValue(),'1')
  assert.deepEqual(errors,[])
  console.log('ear placement passed')
  return
 }
 await click('＋ 可编辑戒圈')
 const start=await rev()
 const dialog=p.locator('dialog.radialBench')
 await click('戒圈联动镶嵌')
 const fill=(label,x)=>dialog.getByLabel(label,{exact:true}).fill(String(x))
 await fill('联动内径',17.6)
 await fill('主石基准宽',5.4)
 await fill('每侧配石',5)
 await dialog.getByLabel('联动主石切型').selectOption('水滴')
 await dialog.getByLabel('联动主石爪数').selectOption('6')
 await dialog.getByLabel('主石色样').selectOption('EMERALD')
 await fill('联动带宽',1.2)
 assert.ok(await dialog.getByText('应用联动镶嵌').isDisabled())
 await fill('联动带宽',3.4)
 await dialog.evaluate(d=>d.scrollTop=0)
 if(mobile)await dialog.getByText(/二维编辑/).waitFor()
 else await dialog.locator('canvas[data-ready="1"]').waitFor()
 await p.waitForTimeout(700)
 if(facets){
  await click('自定主石切面',dialog)
  await click('公主方',dialog)
  await fill('节点半径',107)
  await fill('冠部高度',38)
  await fill('亭部深度',104)
  await dialog.evaluate(d=>d.scrollTop=0)
  await p.waitForTimeout(600)
  await shot('custom')
  await click('返回镶嵌',dialog)
  await p.waitForTimeout(500)
 }
 await shot('design')
 assert.equal(await rev(),start)
 await click('应用联动镶嵌',dialog)
 await dialog.waitFor({state:'hidden'})
 assert.equal(await rev(),start+1)
 await p.waitForTimeout(800)
 await shot('done')
 await click('3D 试戴 · 单件')
 await p.getByRole('dialog').getByText('3D 试戴',{exact:true}).waitFor()
 await p.waitForTimeout(950);await shot('wear')
 if(process.argv.includes('--hand')){
  await p.getByLabel('试戴照片').setInputFiles(require('node:path').resolve(__dirname,'../.studio3/ref-hand.jpg'))
  await click('框选局部重试')
  const crop=p.getByLabel('框选照片局部')
  await crop.scrollIntoViewIfNeeded()
  const box=await crop.boundingBox()
  const pt=(x,y)=>p.mouse.move(box.x+box.width*(80+x*720/864)/960,box.y+box.height*y/864,{steps:6})
  await pt(152,498);await p.mouse.down();await pt(292,638);await p.mouse.up()
  await p.getByText(/三维 · 手指照片定位/).waitFor({timeout:18000})
  await shot('photo')
  const pixels=()=>p.locator('.wearOnly canvas').first().evaluate(c=>c.toDataURL())
  const before=await pixels()
  await p.getByLabel('戒指沿手指位置').fill('0.78')
  await p.waitForTimeout(500)
  assert.notEqual(await pixels()===before,true,'sliding the ring must move the rendered pixels')
  await p.getByText(/三维 · 手指照片定位/).waitFor()
  console.log('reference hand: detected')
 }
 await click('关闭　×',p.getByRole('dialog'))
 if(sample){
  const write=async(name,file)=>{
   const d=p.waitForEvent('download');await click(name)
   await (await d).saveAs(require('node:path').join(process.env.WEAVEME_PROOF||'.',file))
  }
  await p.getByText('整件首饰 · STL',{exact:true}).click()
  await write('导出整件 STL 沟通稿',output+'.stl')
  await click('导出');await write('导出工程',output+'.weaveme')
  await p.locator('header').first().getByText(/已保存/).waitFor()
  await p.locator('input[accept=".weaveme"]').first().setInputFiles(output+'.weaveme')
  await click('戒圈联动镶嵌')
  assert.equal(await dialog.getByLabel('主石基准宽').inputValue(),'5.4')
  assert.equal(await dialog.getByLabel('每侧配石').inputValue(),'5')
  if(facets){
   await click('编辑主石切面',dialog)
   assert.equal(await dialog.getByLabel('节点半径').inputValue(),'107')
   assert.equal(await dialog.getByLabel('亭部深度').inputValue(),'104')
  }
 }else{
  await click('↶ 撤销')
  await click('↷ 重做')
  if(process.argv.includes('--agent')){
   await p.getByTitle('小梭 · 打开设计智能体').click()
   const agent=p.getByRole('dialog')
   if(process.argv.includes('--book')){
    await agent.locator('.styleBook summary').click()
    await agent.getByLabel('配色名称').fill('山茶')
    await click('收藏当前配色',agent)
    const saved=await rev()
    await agent.getByLabel('山茶 从第2色预览').click()
    await agent.locator('.proof').waitFor()
    assert.equal(await rev(),saved)
    await shot('book')
    await click('取消',agent.locator('.proof'))
    await agent.getByLabel('移除配色 山茶').click()
    assert.equal(await p.evaluate(()=>localStorage.getItem('weaveme:palette-book:1')),null)
   }
   await click('⚡ 下发指令',agent)
   await agent.getByLabel('对话与指令').fill('戒圈内径18毫米，主石直径6毫米，每侧配石3颗，主石换成红宝石，主石菱形，八爪，配石蓝宝石，配石渐小25%')
   await click('发送',agent)
   await agent.locator('.proof').waitFor()
   assert.match(await agent.locator('.proof').innerText(),/每侧 3 颗/)
   for(const phrase of ['红宝石','蓝宝石','25%','8 爪','菱形'])assert.ok((await agent.locator('.proof').innerText()).includes(phrase),phrase)
   await shot('agent');await click('确认提交',agent)
   const applied=await rev()
   await click('复用并修改指令',agent)
   assert.match(await agent.getByLabel('对话与指令').inputValue(),/主石换成红宝石/)
   assert.equal(await rev(),applied)
   assert.equal(await agent.locator('.proof').count(),0)
  }
 }
 assert.deepEqual(errors,[])
 console.log('ring ok',mobile,sample)
 }catch(e){await shot('error');console.log((await p.locator('body').innerText()).slice(0,260));throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
