const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const {unzipSync,strFromU8}=require('fflate')
const synthetic=process.env.WEAVEME_MOCK_FABRIC==='1'
const out=synthetic?'.studio3/agent-fit/ui-fabric/':'deliverables/织纹实测/'
fs.mkdirSync(out,{recursive:true})
const file='deliverables/动态防穿/同桥三坠.weaveme'
function inspect(path){
 const pack=unzipSync(fs.readFileSync(path))
 return JSON.parse(strFromU8(pack['project.json']))
}
function pattern(task){
 const c=document.createElement('canvas'),g=c.getContext('2d')
 c.width=c.height=512
 if(task==='texture'){
  g.fillStyle='#365657';g.fillRect(0,0,512,512)
  for(let j=0;j<512;j+=2){
   for(let i=0;i<512;i+=2){
    const x=i+Math.sin(j*.018)*5,y=j+Math.sin(i*.011)*8
    const band=v=>v%128<15?'#aeb9a3':v%128<24?'#ddbe84':v%128<46?'#203f37':v%128<65?'#456c64':v%128<69?'#f4e5c9':'#6b8379'
    g.fillStyle=band((1024+((i+j)%8<4?x:y))%512)
    g.globalAlpha=.75+.24*Math.cos(i*j+17*i+j*379)
    g.fillRect(i,j,2,2)
   }
  }
  const shadow=g.createLinearGradient(0,0,512,64)
  shadow.addColorStop(0,'#10102022');shadow.addColorStop(.45,'#ddd0be44');shadow.addColorStop(.76,'#00141455');shadow.addColorStop(1,'#45425311')
  g.globalAlpha=1;g.fillStyle=shadow;g.fillRect(0,0,512,512)
 }else{
  g.fillStyle='#081415';g.fillRect(0,0,512,512)
  g.translate(256,256)
  for(let i=0;i<10;i++){
   g.rotate(Math.PI/5)
   g.beginPath();g.moveTo(0,14);g.bezierCurveTo(-25,52,-74,139,0,194);g.bezierCurveTo(57,113,24,61,0,14)
   g.fillStyle=i%2?'#f4c883':'#e18665';g.fill()
   g.fillStyle='#472638';g.beginPath();g.ellipse(0,107,8,46,0,0,Math.PI*2);g.fill()
   g.fillStyle='#eaebe0';g.beginPath();g.arc(0,209,7,0,Math.PI*2);g.fill()
  }
  g.fillStyle='#f8ebcf';g.beginPath();g.arc(0,0,33,0,Math.PI*2);g.fill()
 }
 return c.toDataURL().split(',')[1]
}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1470,height:1024}})
 const issues=[],requests=[]
 p.on('pageerror',e=>issues.push(e.message))
 await p.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url())
  if(['file:','data:','blob:'].includes(u.protocol))return r.continue()
  if(u.href==='http://127.0.0.1:7834/fabric'&&req.method()==='POST'){
   const data=req.postDataJSON()
   assert.deepEqual(Object.keys(data).sort(),['seed','task','tile','user_consent_upload'])
   assert.equal(data.user_consent_upload,true)
   const tile=Buffer.from(data.tile.split(',')[1],'base64')
   assert.equal(tile.readUInt32BE(16),256)
   requests.push(data.task)
   fs.writeFileSync(out+data.task+'-input.png',tile)
   if(synthetic)return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},contentType:'image/png',body:tile})
   return r.continue()
  }
  issues.push(u.origin+u.pathname)
  return r.abort()
 })
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
 p.setDefaultTimeout(110000)
 const click=(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
 const rev=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
 const save=async(name,target)=>{
  const event=p.waitForEvent('download')
  await click(name);await (await event).saveAs(out+target)
 }
 try{
  const original=inspect(file)
  for(const task of ['texture','print']){
   if(process.env.WEAVEME_FABRIC_TASK&&task!==process.env.WEAVEME_FABRIC_TASK)continue
   const motif=task==='print',name=motif?'花章叠领':'织纹叠领'
   await p.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href)
   await p.reload();await click('开始创作')
   await p.locator('input[accept=".weaveme"]').setInputFiles(motif?out+'织纹叠领.weaveme':file)
   await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
   await p.getByRole('button',{name:/素材$/}).first().click()
   const before=await rev()
   await click('照片转面料')
   const dlg=p.getByRole('dialog')
   const buffer=Buffer.from(await p.evaluate(pattern,task),'base64')
   await dlg.getByLabel('面料照片').setInputFiles({name:task+'.png',mimeType:'image/png',buffer})
   await click('取整张布样',dlg)
   await dlg.getByLabel('去阴影',{exact:false}).first().fill('0')
   await dlg.getByLabel('素材授权').selectOption('personal')
   await dlg.locator('summary').filter({hasText:'本机 AI · 织纹与透明印花'}).click()
   const run=dlg.getByRole('button',{name:'在本机处理布样'})
   await dlg.getByLabel('布样模型').selectOption(task)
   await dlg.getByLabel('布样种子').fill('-2')
   assert(await run.isDisabled())
   await dlg.getByLabel('布样种子').fill('42')
   const start=Date.now()
   if(!synthetic){
    const response=p.waitForResponse(r=>r.url().endsWith('/fabric')&&r.request().method()==='POST',{timeout:250000})
    await run.click()
    const res=await response
    console.log(task,res.status(),(Date.now()-start)/1000,'seconds')
    assert.equal(res.status(),200)
   }else await run.click()
   const result=dlg.getByAltText('模型布样')
   await result.waitFor()
   const stats=await result.evaluate(im=>{
    const c=document.createElement('canvas');c.width=c.height=256
    const g=c.getContext('2d');g.drawImage(im,0,0)
    const data=g.getImageData(0,0,256,256).data
    let clear=0,opaque=0
    const colors=new Set()
    for(let i=0;i<data.length;i+=4){
     if(data[i+3]<25)clear++
     if(data[i+3]>200)opaque++
     colors.add(data[i]*65536+data[i+1]*256+data[i+2])
    }
    return {clear,opaque,colors:colors.size}
   })
   console.log(task,stats)
   assert(stats.colors>64&&stats.opaque>500)
   if(!synthetic&&motif)assert(stats.clear>100)
   await save(motif?'保存透明印花':'保存循环织纹',task+'.png')
   if(!synthetic)assert(!fs.readFileSync(out+task+'.png').equals(fs.readFileSync(out+task+'-input.png')))
   if(motif)await dlg.getByLabel('印花底色').fill('#185b52')
   await result.scrollIntoViewIfNeeded()
   await p.screenshot({path:out+task+'-screen.png'})
   await click(motif?'作为独立印花添加':'将模型布样应用到衣服',dlg)
   await dlg.waitFor({state:'hidden',timeout:15000})
   assert.equal(await rev(),before+1)
   const changed=motif?'#design image[href^="data:image/png"]':'#design pattern image'
   const count=()=>p.locator(changed).count()
   const after=await count()
   assert(after>0)
   await click('↶ 撤销');assert((await count())<after)
   await click('↷ 重做');assert.equal(await count(),after)
   if(motif){
    const print=p.locator('#design g[clip-path] g').filter({has:p.locator('image')}).last()
    const coverage=async()=>print.evaluate(async node=>{
     const overlay=document.querySelector('#design image[data-drape]')
     const img=new Image();img.src=overlay.getAttribute('href');await img.decode()
     const c=document.createElement('canvas');c.width=c.height=600
     const g=c.getContext('2d');g.drawImage(img,0,0,600,600)
     const rect=node.getBBox(),matrix=node.ownerSVGElement.getScreenCTM().inverse().multiply(node.getScreenCTM())
     const data=g.getImageData(matrix.e+rect.x,matrix.f+rect.y,rect.width,rect.height).data
     let hidden=0
     for(let i=3;i<data.length;i+=4)if(data[i]>100)hidden++
     return hidden*4/data.length
    })
    const initial=await coverage()
    console.log('Motif hidden fraction',initial)
    assert(initial<.015)
    const loc=await print.getAttribute('transform')
    const box=await print.boundingBox()
    assert(box?.width>10)
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await p.mouse.down();await p.mouse.move(box.x+box.width/2+2,box.y+box.height/2+3,{steps:6});await p.mouse.up()
    const moved=await print.getAttribute('transform')
    assert.notEqual(moved,loc)
    assert(await coverage()<.04)
    await click('↶ 撤销');assert.equal(await print.getAttribute('transform'),loc)
    await click('↷ 重做');assert.equal(await print.getAttribute('transform'),moved)
   }
   await p.waitForTimeout(800)
   await p.screenshot({path:out+name+'-画板.png'})
   await click('导出');await save('导出工程',name+'.weaveme')
   const next=inspect(out+name+'.weaveme')
   assert.deepEqual(next.drapes,original.drapes)
   const rails=p=>p.parts.filter(x=>x.rails).map(x=>x.rails)
   assert.deepEqual(rails(next),rails(original))
   assert.equal(next.assets.length,motif?3:2)
   assert(next.textile&&next.assets.every(x=>x.usage==='personal'))
   if(motif)assert(next.parts.some(x=>x.kind==='print'&&x.assetId===next.assets.at(-1).id))
   console.log(name,after,next.drapes.length,'layers',rails(next).flat().length,'paths')
  }
  assert.deepEqual(issues,[])
  assert.deepEqual(requests,process.env.WEAVEME_FABRIC_TASK?[process.env.WEAVEME_FABRIC_TASK]:['texture','print'])
 }catch(e){
  console.error(issues,(await p.locator('body').innerText()).slice(-340))
  await p.screenshot({path:'.studio3/agent-fit/fabric-error.png'});throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
