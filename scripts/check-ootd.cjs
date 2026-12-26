// Built-in clothed fixture only. With no flags, simulate both engines in memory.
// --model enables the local OOTD route. --compare also runs local CatVTON.
// --baseline runs CatVTON only. No live camera, remote services or user assets.
const {chromium}=require('playwright')
const assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const hd=process.argv.includes('--model'),cat=process.argv.includes('--compare')||process.argv.includes('--baseline')
const retouch=process.argv.includes('--retouch'),magic=process.argv.includes('--magic')
const sketch=process.argv.includes('--sketch')
const idm=process.argv.includes('--idm'),kolors=process.argv.includes('--kolors'),xl=process.argv.includes('--xl')||idm||kolors
const refine=hd&&magic
const out='.studio3/agent-fit/oot-check/'+(retouch?'corrected/':'')
fs.mkdirSync(out,{recursive:true})
const png=url=>Buffer.from(url.split(',')[1],'base64')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1496,height:944},serviceWorkers:'block'})
 p.setDefaultTimeout(50000)
 let payload,errors=[],calls=[],statuses=[]
 const fit=p.locator('.photoTry'),button=name=>fit.getByRole('button',{name,exact:true}).first()
 const click=name=>button(name).click()
 const consent=fit.locator('.fitConsent input')
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=()=>{throw Error('No camera')}})
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.request().method()==='POST')statuses.push(r.status())})
 await p.route('**/*',r=>{
  const req=r.request(),u=new URL(req.url())
  if(['blob:','data:','file:'].includes(u.protocol))return r.continue()
  if(u.origin!=='http://127.0.0.1:7834'||!['/ootd','/try-on','/magic','/idm','/kolors'].includes(u.pathname)){
   errors.push(u.origin+u.pathname);return r.abort()
  }
  const live=u.pathname==='/kolors'?kolors:u.pathname==='/idm'?idm:u.pathname==='/magic'?magic:u.pathname==='/ootd'?hd:cat
  if(req.method()==='POST'){
   calls.push(u.pathname)
   payload=req.postDataJSON()
   if(!live)return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'null'},contentType:'image/png',body:png(payload.person??payload.cloth)})
  }
  if(!live)return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'null','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, X-Weaveme-Local'}})
  return r.continue()
 })
 async function redesign(){
  const section=fit.locator('.garmentRedraw'),preview=fit.getByAltText('改款预览')
  const original=await fit.getByAltText('提取的衣物').getAttribute('src')
  await section.locator('summary').click()
  const permission=section.getByLabel('仅允许本机处理原款抠图与选项')
  await permission.check()
  await section.getByLabel('一句话改款').fill('不要错落流苏')
  assert(await button('生成改款').isDisabled())
  await click('从描述填写选项')
  assert.equal(await section.getByLabel('装饰').inputValue(),'素面')
  await section.getByLabel('一句话改款').fill(process.argv.includes('--tweed')?'雾灰色粗花呢配错落流苏':'墨绿丝绒配金线刺绣')
  await click('从描述填写选项')
  if(sketch)await section.getByLabel('长衣类型').selectOption('coat')
  assert.equal(await section.getByLabel('主色').inputValue(),process.argv.includes('--tweed')?'雾灰':'墨绿')
  assert(await button('生成改款').isDisabled())
  if(!kolors){
   const before=calls.length
   await click('即时试色与织纹')
   await preview.waitFor()
   const initial=await preview.getAttribute('src')
   assert.notEqual(initial,original)
   fs.writeFileSync(out+'fabric-original.png',png(original))
   fs.writeFileSync(out+'fabric-preview.png',png(initial))
   await click('手绘拼色')
   const dialog=p.getByRole('dialog',{name:'手绘拼色'})
   const press=name=>dialog.getByRole('button',{name,exact:true}).click()
   const draw=dialog.getByLabel('拼色画布')
   await draw.waitFor()
   await press('斜向拼接')
   const split=await draw.evaluate(c=>c.toDataURL())
   assert.notEqual(split,initial)
   const box=await draw.boundingBox()
   await p.mouse.click(box.x+box.width*.56,box.y+box.height*.64)
   assert.notEqual(await draw.evaluate(c=>c.toDataURL()),split)
   await press('撤销一笔')
   assert.equal(await draw.evaluate(c=>c.toDataURL()),split)
   await press('另存为拼色款')
   await button('款 2').waitFor()
   assert.equal(calls.length,before)
   assert(await preview.getAttribute('src')===split,'Mismatch after saving a painted variant')
   assert.equal(await fit.getByAltText('提取的衣物').getAttribute('src'),original)
   const wait=p.waitForEvent('download')
   await click('下载改款 PNG')
   await (await wait).saveAs(out+'fabric-mix.png')
   // Preview, transfer and downloaded file share a single encoded image.
   const downloaded='data:image/png;base64,'+fs.readFileSync(out+'fabric-mix.png').toString('base64')
   assert(downloaded===split,'PNG must retain original encoded bytes')
   assert(await preview.evaluate(async (el,src)=>{
    const image=new Image();image.src=src
    await Promise.all([el.decode(),image.decode()])
    const canvas=document.createElement('canvas');canvas.width=canvas.height=960
    const g=canvas.getContext('2d',{willReadFrequently:true})
    function read(im){g.clearRect(0,0,960,960);g.drawImage(im,0,0);return g.getImageData(0,0,960,960).data}
    const a=read(el),b=read(image)
    return a.every((v,i)=>v===b[i])
   },downloaded),'Mixed PNG and preview must have identical RGBA pixels')
   console.log('Local weave, diagonal blend, brush undo, variants and download without inference passed')
  }
  const allow=section.getByRole('checkbox')
  await allow.check()
  await section.getByLabel('变化').selectOption('64')
  assert(!await allow.isChecked())
  await section.getByLabel('变化').selectOption('80')
  await allow.check()
  const start=Date.now()
  await click('生成改款')
  await section.getByText(/已生成预览|失败|未连接|未安装|超时|有误|已保留原款/).first().waitFor({timeout:765000})
  assert.equal(await preview.count(),1,await section.innerText())
  assert.match(await section.innerText(),/已生成预览/)
  assert.equal(calls.at(-1),'/kolors')
  assert.equal(statuses.at(-1),200)
  assert.deepEqual(Object.keys(payload).sort(),['cloth','color','kind','material','seed','strength','trim','user_consent_upload'])
  assert.equal(payload.cloth,original)
  assert(!await allow.isChecked())
  const stats=await preview.evaluate(async(el,src)=>{
   const c=document.createElement('canvas')
   c.width=c.height=960
   const g=c.getContext('2d',{willReadFrequently:true})
   async function read(img){
    await img.decode()
    if(img.naturalWidth!==960||img.naturalHeight!==960)throw Error('size')
    g.clearRect(0,0,960,960);g.drawImage(img,0,0)
    return g.getImageData(0,0,960,960).data
   }
   const initial=new Image();initial.src=src
   const a=await read(initial),b=await read(el)
   let alpha=0,inside=0,area=0
   for(let i=0;i<a.length;i+=4){
    if(a[i+3]!==b[i+3])alpha++
    if(a[i+3]>128){
     area++
     if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>24)inside++
    }
   }
   return {area,alpha,inside}
  },original)
  assert.equal(stats.alpha,0)
  const record={...stats,seconds:(Date.now()-start)/1000}
  console.log('Kolors',kolors?'CUDA':'UI',record)
  const variant=await preview.getAttribute('src')
  if(kolors){
   assert(stats.inside>stats.area*.25)
   const file=sketch?'coat':process.argv.includes('--tweed')?'tweed':'kolors'
   const wait=p.waitForEvent('download')
   await click('下载改款 PNG')
   await (await wait).saveAs(out+file+'.png')
   assert.deepEqual(fs.readFileSync(out+file+'.png'),png(variant))
   fs.writeFileSync(out+file+'.json',JSON.stringify(record))
   fs.writeFileSync(out+file+'-cloth.png',png(payload.cloth))
  }
  if(sketch){
   assert.equal(payload.kind,'coat')
   await click('采用改款')
   assert.equal(await fit.getByAltText('提取的衣物').getAttribute('src'),variant)
   return
  }
  await consent.check()
  await click('采用改款')
  assert(!await consent.isChecked())
  assert.equal(await fit.getByAltText('提取的衣物').getAttribute('src'),variant)
  await click('恢复原款')
  assert.equal(await fit.getByAltText('提取的衣物').getAttribute('src'),original)
  if(idm&&kolors)await click('采用改款')
  await fit.locator('.fitCompare button:enabled').filter({hasText:'衣物环视'}).first().waitFor()
  for(const width of [390,320]){
   await p.setViewportSize({width,height:870})
   await click('选图')
   assert(await fit.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  await p.setViewportSize({width:1496,height:944})
  await section.locator('summary').click()
 }
 async function generate(name,endpoint,real){
  await click(name)
  assert(!await consent.isChecked())
  assert(await button('生成试穿照').isDisabled())
  if(refine&&endpoint==='/magic'){
   await consent.check()
   await fit.getByLabel('沿用衣物参考').check()
   assert(!await consent.isChecked())
  }
  const n=calls.length
  await consent.check()
  const start=Date.now()
  await click('生成试穿照')
  await fit.getByAltText('AI 生成效果').or(fit.getByRole('status').filter({hasText:/失败|模型|超时|服务|生成，请/})).first().waitFor({timeout:765000})
  const img=fit.getByAltText('AI 生成效果')
  assert.equal(await img.count(),1,await fit.getByRole('status').innerText())
  assert.equal(calls.length,n+1)
  assert.equal(calls[n],endpoint)
  assert.equal(statuses.at(-1),200)
  if(refine&&endpoint==='/magic')assert.deepEqual(png(payload.base),fs.readFileSync(out+'ootd.png'))
  else if(endpoint==='/idm'){
   assert.deepEqual(Object.keys(payload).sort(),['aligned','bodyBox','cloth','mask','person','user_consent_upload'])
   assert.equal(payload.bodyBox.length,4)
   console.log('Pose',payload.bodyBox)
  }
  else if(endpoint!=='/try-on')assert.deepEqual(Object.keys(payload).sort(),['aligned','cloth','mask','person','user_consent_upload'])
  const stats=await img.evaluate(async(el,request)=>{
   await el.decode()
   const c=document.createElement('canvas')
   c.width=el.naturalWidth;c.height=el.naturalHeight
   const g=c.getContext('2d',{willReadFrequently:true})
   function read(image){
    if(c.width!==image.naturalWidth||c.height!==image.naturalHeight)throw Error('dimension mismatch')
    g.clearRect(0,0,c.width,c.height);g.drawImage(image,0,0)
    return g.getImageData(0,0,c.width,c.height).data
   }
   const result=read(el)
   const [person,mask]=await Promise.all([request.person,request.mask].map(async src=>{
    const image=new Image();image.src=src;await image.decode();return read(image)
   }))
   let area=0,outside=0,inside=0
   for(let i=0;i<person.length;i+=4){
    const diff=Math.abs(person[i]-result[i])+Math.abs(person[i+1]-result[i+1])+Math.abs(person[i+2]-result[i+2])
    if(mask[i]){area++;if(diff>24)inside++}
    else if(diff)outside++
   }
   return {width:c.width,height:c.height,area,outside,inside}
  },payload)
  assert(stats.area>0)
  assert.equal(stats.outside,0)
  const record={...stats,seconds:(Date.now()-start)/1000}
  console.log(name,real?'CUDA':'UI',record)
  if(real){
   assert(stats.inside>stats.area*.05)
   const id=endpoint==='/idm'&&kolors?'restyled-idm':endpoint==='/try-on'?'cat':refine&&endpoint==='/magic'?'refine':endpoint.slice(1)
   for(const key of ['person','cloth','mask'])fs.writeFileSync(out+id+'-'+key+'.png',png(payload[key]))
   const dl=p.waitForEvent('download')
   await click('下载试穿 PNG')
   const file=await dl
   assert(file.suggestedFilename().includes(name))
   await file.saveAs(out+id+'.png')
   assert.deepEqual(fs.readFileSync(out+id+'.png'),png(await img.getAttribute('src')))
   fs.writeFileSync(out+id+'.json',JSON.stringify(record))
  }
 }
 try{
  await p.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:85000})
  await p.getByRole('button',{name:'开始创作',exact:true}).first().click()
  if(process.argv.includes('--frozen')){
   await p.getByRole('button',{name:'动态试衣',exact:true}).first().click()
   const room=p.locator('.motionRoom')
   const press=name=>room.getByRole('button',{name,exact:true}).first().click()
   await press('试用样片')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit==='A 3D')
   await press('定格精修')
   await room.getByText('本机精修',{exact:true}).waitFor()
   assert.equal(calls.length,0)
   if(refine){
    await press('衣物参考')
    await press('在本机生成')
    await room.locator('canvas[data-result=ready]').waitFor({timeout:765000})
   }
   await press(xl?'姿态贴合':magic?'局部重绘':'衣物参考')
   if(refine)await room.getByLabel('沿用衣物参考').check()
   await press('在本机生成')
   await p.waitForFunction(()=>document.querySelector('[data-result=ready],.freezeBox [role=alert]'),null,{timeout:765000})
   const canvas=room.locator('canvas[data-result=ready]')
   assert.equal(await canvas.count(),1,await room.locator('.freezeBox').innerText())
   const saved=png(await canvas.evaluate(c=>c.toDataURL()))
   if(hd||magic||idm){
    const keyName=idm?'idm-frozen':refine?'refine-frozen':magic?'magic-frozen':'frozen'
    if(refine)assert(payload.base.startsWith('data:image/png;base64,'))
    fs.writeFileSync(out+keyName+'.png',saved)
    for(const key of ['person','cloth','mask'])fs.writeFileSync(out+keyName+'-'+key+'.png',png(payload[key]))
    const wait=p.waitForEvent('download')
    await press('保存精修图')
    await (await wait).saveAs(out+keyName+'-downloaded.png')
    assert.deepEqual(saved,fs.readFileSync(out+keyName+'-downloaded.png'))
   }
   await press('前后对照')
   await room.getByLabel('对照内容').selectOption('photo')
   await press('回到试衣')
   assert.deepEqual(errors,[])
   assert.deepEqual(calls,refine?['/ootd','/magic']:[xl?'/idm':magic?'/magic':'/ootd'])
   console.log('Frozen upper, original comparison and exit',statuses)
   return
  }
  await p.getByRole('button',{name:'截图试穿',exact:true}).first().click()
  if(sketch){
   await click('手绘衣物 · 斜襟长衣')
   const dialog=p.getByRole('dialog',{name:'手绘衣物'})
   const press=name=>dialog.getByRole('button',{name,exact:true}).click()
   const canvas=dialog.getByLabel('手绘衣物画布')
   await canvas.waitFor()
   const before=await canvas.evaluate(c=>c.toDataURL())
   await p.setViewportSize({width:320,height:844})
   assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'narrow sketch')
   await press('空白起稿')
   await press('用作试穿原款')
   await dialog.getByRole('alert').waitFor()
   assert.equal(await fit.getByAltText('提取的衣物').count(),0)
   await press('撤销一笔')
   assert(before===await canvas.evaluate(c=>c.toDataURL()))
   await press('裁去')
   await canvas.scrollIntoViewIfNeeded()
   const b=await canvas.boundingBox()
   await p.mouse.click(b.x+b.width*.33,b.y+b.height*.18)
   assert(before!==await canvas.evaluate(c=>c.toDataURL()))
   await press('撤销一笔')
   await press('画拼缝')
   await dialog.getByLabel('手绘笔宽').fill('0.5')
   await p.mouse.move(b.x+.59*b.width,b.y+.42*b.height)
   await p.mouse.down()
   await p.mouse.move(b.x+.65*b.width,b.y+.54*b.height,{steps:10})
   await p.mouse.up()
   assert(before!==await canvas.evaluate(c=>c.toDataURL()))
   await p.setViewportSize({width:1496,height:944})
   await press('用作试穿原款')
   await fit.getByAltText('提取的衣物').waitFor({timeout:80000})
   assert.equal(calls.length,0)
   if(kolors)await redesign()
   const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
   const n=await rev()
   await click('仅将衣物送入设计台')
   await fit.waitFor({state:'hidden',timeout:12000})
   assert.equal(await rev(),n+1)
   const pressMain=name=>p.getByRole('button',{name,exact:true}).first().click()
   await pressMain('导出')
   const wait=p.waitForEvent('download')
   await pressMain('导出工程')
   await (await wait).saveAs(out+(kolors?'coat':'sketch')+'.weaveme')
   const {unzipSync,strFromU8}=require('fflate')
   const files=unzipSync(fs.readFileSync(out+(kolors?'coat':'sketch')+'.weaveme'))
   const project=JSON.parse(strFromU8(files['project.json']))
   const template=JSON.parse(strFromU8(files['templates/template.json']))
   assert.equal(template.photoFit,'overall')
   assert(template.sections[0].length>25)
   assert(project.textile.assetId&&project.textile.rearId)
   assert(project.assets.length>=3)
   console.log('Single revision, project export, front/back texture, vertices',template.sections[0].length)
   assert.deepEqual(calls,kolors?['/kolors']:[])
   assert.deepEqual(errors,[])
   console.log('Blank rejection, brush, opening, seams and undo passed')
   return
  }
  await fit.getByLabel('商品截图').setInputFiles('deliverables/竞品验证/试穿参考-红色长袖.png')
  await fit.getByAltText('提取的衣物').waitFor({timeout:90000})
  await fit.getByLabel('真人照片').setInputFiles('public/photos/1.png')
  await fit.getByText(/三维投影|软件投影/).first().waitFor()
  assert.equal(calls.length,0)
  await click('衣物参考')
  await consent.check()
  await click('下装')
  assert.equal(await button('衣物参考').count(),0)
  assert.equal(await button('局部重绘').count(),0)
  assert.equal(await button('姿态贴合').count(),0)
  assert(!await consent.isChecked())
  await click('上装')
  await fit.getByText(/三维投影|软件投影/).first().waitFor()
  assert.equal(calls.length,0)
  if(xl&&(!idm||kolors)){
   await redesign()
   if(kolors&&!idm){
    assert.deepEqual(errors,[]);assert.deepEqual(calls,['/kolors'])
    return
   }
  }
  if(retouch){
   await click('衣物参考')
   await click('修正试穿遮罩')
   await click('点选补涂')
   const mask=fit.getByLabel('试穿遮罩')
   await mask.scrollIntoViewIfNeeded()
   const box=await mask.boundingBox()
   const red=()=>mask.evaluate(c=>c.getContext('2d').getImageData(Math.round(c.width*.9),Math.round(c.height*.45),1,1).data[0])
   const before=await red()
   await p.mouse.click(box.x+.9*box.width,box.y+.45*box.height)
   assert(await red()>before+50)
   await mask.screenshot({path:out+'retouch.png'})
   await click('应用遮罩')
   assert.equal(calls.length,kolors?1:0)
  }
  if(xl){
   await generate('姿态贴合','/idm',idm)
   await generate('自然重绘','/try-on',false)
   await fit.getByLabel('试穿对照版本').selectOption('idm')
   await fit.getByAltText('对照版本').waitFor()
   assert.deepEqual(calls,[...idm&&!kolors?[]:['/kolors'],'/idm','/try-on'])
   assert.deepEqual(errors,[])
   console.log('Pose, garment-only redesign and comparison checked')
   return
  }
  if(!refine)await generate('局部重绘','/magic',magic)
  await generate('衣物参考','/ootd',hd)
  if(refine)await generate('局部重绘','/magic',true)
  await generate('自然重绘','/try-on',cat)
  await fit.getByLabel('试穿对照版本').selectOption('magic')
  await fit.getByAltText('对照版本').waitFor()
  await fit.getByLabel('试穿对照版本').selectOption('ootd')
  await fit.getByAltText('对照版本').waitFor()
  assert.equal(await fit.getByLabel('原图对比').inputValue(),'50')
  if(hd&&cat)await fit.locator('.fitFrame').screenshot({path:out+'compare.png'})
  await fit.getByLabel('试穿对照版本').selectOption('')
  await fit.getByAltText('原始照片').waitFor()
  if(!hd&&!cat&&!magic&&!retouch){
   await click('点选原衣残留')
   assert.equal(await button('点选补涂').getAttribute('aria-pressed'),'true')
   await click('取消')
   assert.equal(await fit.getByAltText('AI 生成效果').count(),1)
   await click('点选原衣残留')
   const rect=await fit.getByLabel('试穿遮罩').boundingBox()
   await p.mouse.click(rect.x+rect.width*.9,rect.y+rect.height*.45)
   await click('应用遮罩')
   assert.equal(await fit.getByAltText('AI 生成效果').count(),0)
   assert(!await consent.isChecked())
   await generate('衣物参考','/ootd',false)
   await fit.getByLabel('试穿对照版本').selectOption('before')
   await fit.getByAltText('对照版本').waitFor()
   console.log('Original mask comparison, cancel and consent reset passed')
  }
  for(const width of [390,320]){
   await p.setViewportSize({width,height:844})
   await click('生成与导出')
   assert(await fit.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  }
  await click('调整')
  await click('恢复自动对齐')
  assert.equal(await fit.getByAltText('AI 生成效果').count(),0)
  assert.equal(await fit.getByLabel('试穿对照版本').count(),0)
  assert.deepEqual(errors,[])
  assert.deepEqual(calls,refine?['/ootd','/magic','/try-on']:!hd&&!cat&&!magic&&!retouch?['/magic','/ootd','/try-on','/ootd']:['/magic','/ootd','/try-on'])
  console.log('Upper only, consent, three results, comparison, reset and narrow screens passed')
 }catch(e){
  console.error(errors,statuses,(await p.locator('body').innerText()).slice(-590))
  await p.screenshot({path:out+'issue.png'})
  throw e
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
