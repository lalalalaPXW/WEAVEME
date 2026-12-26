// Browser workflow against local upstream fixtures. No network or camera access.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const dir='.studio3/deep/',out='deliverables/深度复用/'
const json=path=>JSON.parse(fs.readFileSync(path,'utf8'))
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:960}})
 const errors=[],local=process.env.WEAVEME_QWEN==='1'
 try{
 p.setDefaultTimeout(14000)
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,160))})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(['file:','blob:','data:'].includes(u.protocol))return r.continue()
  if(local&&u.origin==='http://127.0.0.1:7834'&&u.pathname==='/advice'){
   if(r.request().method()==='POST')assert.equal(r.request().postDataJSON().tool,'paper')
   return r.continue()
  }
  return r.abort()
 })
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
 if(local)p.on('response',async r=>{if(r.url().endsWith('/advice')&&r.request().method()==='POST')console.log('local tool',await r.text())})
 await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href)
 const click=(name,scope=p)=>scope.getByRole('button',{name,exact:true}).first().click()
 const start=async tab=>{
  await p.reload();await click('开始创作')
  await p.getByRole('button',{name:new RegExp(tab+'$')}).first().click()
 }
 const section=(name,scope=p)=>scope.locator('summary').filter({hasText:name}).first().click()
 const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
 const shot=async name=>{await p.waitForTimeout(900);await p.screenshot({path:out+name+'.png'})}
 const fetch=async(name,path,scope)=>{
  const dl=p.waitForEvent('download')
  await click(name,scope);await (await dl).saveAs(path)
 }
 const save=async(name)=>{
  await click('导出');const path=out+name+'.weaveme'
  await fetch('导出工程',path)
  const archive=unzipSync(fs.readFileSync(path))
  const data=JSON.parse(strFromU8(archive['project.json']))
  data.template=JSON.parse(strFromU8(archive['templates/template.json']))
  console.log(name,'revision',data.revision,'assets',data.assets.length,'seams',data.template.stitches?.length)
  return data
 }
 const input=(label,files,scope=p)=>scope.getByLabel(label,{exact:true}).setInputFiles(files)
 if(process.env.MEASURE_TEST){
  await start('立体');await section('量体制版');await section('量体交换')
  await p.getByLabel(/选文件时计算四则公式/).check()
  const text='<vit><unit>cm</unit><body-measurements><m name="bust_circ" value="(@half + 1) * 2"/><m name="@half" value="50"/><m type="separator" name="bust_circ"/><m name="waist_circ" specialUnits="true" value="40"/></body-measurements></vit>'
  await input('导入量体表',{name:'example.vit',mimeType:'application/xml',buffer:Buffer.from(text)})
  await p.getByText(/公式.*1020 mm/).waitFor()
  await click('填入量体草稿')
  await fetch('导出 VIT 0.6.2',dir+'size6.vit');await fetch('导出 VIT',dir+'size3.vit')
  await input('导入量体表',dir+'size6.vit')
  await p.getByText(/→ 1020 mm/).first().waitFor()
  await shot('量体回读')
  if(process.env.ONLY_MEASURE)return
 }
 if(!process.env.SKIP_PROMPT){
 await start('版型')
 const first=await rev()
 await p.getByTitle('小梭 · 打开设计智能体').first().click()
 await p.getByLabel('对话与指令').fill('给我设计纸样，深蓝缎面无袖 V 领连衣裙，前短后长，收腰大摆')
 await click('发送')
 await p.getByText(/纸样预演/).first().waitFor({timeout:local?165000:14000})
 if(local)assert.match(await p.locator('.proofDetails').innerText(),/Qwen3/)
 console.log(await p.locator('.proofDetails').innerText())
 await p.getByLabel('追加设计指令').fill('改方领，短袖')
 await click('追加预览')
 await p.locator('.proofDetails').getByText(/短袖.*方领/).waitFor()
 assert.equal(await rev(),first)
 await shot('纸样预演')
 await click('确认提交')
 if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
 assert.equal(await rev(),first+1)
 await p.getByRole('button',{name:/立体$/}).first().click()
 await shot('一句纸样')
 const paper=await save('一句纸样')
 assert.equal(paper.template.stitches.length,14)
 assert.equal(paper.template.panelFabric[0].kind,'缎面')
 if(process.env.ONLY_PROMPT){assert.deepEqual(errors,[]);return}
 }
 if(!process.env.SKIP_MARKS){
 await start('版型')
 await click('双面照片制版')
 const panel=p.locator('.clothPoints')
 const before=await rev()
 for(let i=0;i<2;i++){
  if(i)await click('背面 0/12',panel)
  const data=await p.evaluate(rear=>{
   const c=document.createElement('canvas'),g=c.getContext('2d')
   c.width=c.height=512
   g.fillStyle=rear?'#bb5534':'#12635a';g.fillRect(0,0,512,512)
   g.strokeStyle='#f8d8a4';g.lineWidth=4
   for(let i=0;i<16;i++){
    g.beginPath();g.moveTo(0,i*36);g.lineTo(512,i*36+36);g.stroke()
   }
   g.fillStyle='#f8d8a4';g.beginPath();g.arc(256,240,58,0,Math.PI*2);g.fill()
   g.fillStyle=rear?'#bb5534':'#12635a';g.textAlign='center';g.font='bold 76px serif';g.fillText(rear?'B':'A',256,266)
   return c.toDataURL().split(',')[1]
  },!!i)
  await input('短袖平铺图',{name:'test.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')},panel)
  await input('本面点位',dir+'ct'+(i+1)+'.json',panel)
  await panel.getByText('本面已标完，可选位置重标').waitFor()
 }
 await click('预览双面裁片',panel)
 await panel.getByLabel('双面排片图').waitFor()
 await panel.getByLabel('双面素材授权').selectOption('personal')
 await panel.getByLabel('双面排片图').screenshot({path:out+'排片.png'})
 await click('缝合并应用双面图案',panel)
 await panel.waitFor({state:'hidden'})
 assert.equal(await rev(),before+1)
 await click('↶ 撤销');await click('↷ 重做')
 await shot('双面制版')
 await click('背面');await shot('背面')
 await click('正面')
 const marks=await save('双面制版')
 assert.equal(marks.template.stitches.length,8)
 assert.equal(marks.textile.repeat,1)
 assert.equal(marks.assets.length,2)
 }
 if(!process.env.SKIP_PAPER){
 await start('立体')
 await section('纸样交换')
 await input('导入纸样 JSON',dir+'native0.json')
 await click('应用并模拟缝合')
 await click('确认毫米基准')
 await fetch('导出纸样 JSON',dir+'browser-costumy.json')
 assert.equal(json(dir+'browser-costumy.json').pattern.stitches.length,31)
 await section('ChatGarment 款式交换')
 const yaml=fs.readFileSync(dir+'cg0.yaml','utf8').replace(/(    bottom:\r?\n[^]*?      v: )null/,'$1AsymmSkirtCircle').replace(/(^    sleeveless:\r?\n[^]*?^      v: )false/m,'$1true')
 await input('读回上衣参数',{name:'outfit.yaml',mimeType:'text/yaml',buffer:Buffer.from(yaml)})
 await click('应用并模拟缝合')
 await shot('前短后长')
 const outfit=await save('前短后长')
 assert.equal(outfit.template.sections.length,4)
 assert.equal(outfit.template.stitches.length,10)
 }
 if(!process.env.SKIP_FABRIC){
 await start('素材');await click('照片转面料');await section('导回贴图')
 const files=['diffuse','normal','roughness','specular'].map(k=>dir+k+'_0.png')
 await input('成组导回贴图',files.slice(0,2))
 await p.getByText(/请只选一组/).waitFor()
 await input('成组导回贴图',dir+'reference_gen_0.png')
 await p.getByLabel('贴图使用范围').waitFor()
 await input('成组导回贴图',files)
 await p.getByAltText('高光',{exact:true}).waitFor()
 await p.getByLabel('贴图使用范围').selectOption('personal')
 await shot('成组贴图')
 await click('应用回传面料')
 await p.getByLabel('贴图使用范围').waitFor({state:'hidden'})
 await shot('织物回传')
 const cloth=await save('织物回传')
 assert.equal(cloth.textile.maps.lighting,'external');assert(cloth.textile.maps.specular)
 assert.equal(cloth.assets.length,6)
 await start('素材');await click('照片转面料')
 await input('面料照片',dir+'reference.png')
 await p.getByLabel('素材授权',{exact:true}).selectOption('personal')
 await section('补纹与扩边')
 await fetch('导出布样与遮罩',dir+'browser-mask.zip')
 }
 if(!process.env.SKIP_MESH){
 await start('立体')
 await section('导回 OBJ')
 await input('导入 OBJ 与色图',[dir+'instant.obj',dir+'instant.png',dir+'instant.mtl'])
 await p.getByText('已导入 3072 个三角面 · 含色图').waitFor()
 await shot('网格回传')
 const mesh=await save('网格回传')
 assert(mesh.model.assetId&&mesh.assets.find(a=>a.id===mesh.model.assetId).source==='instant-OBJ.glb')
 await start('立体');await section('导回 OBJ')
 await input('导入 OBJ 与色图',dir+'mesh.obj')
 await p.getByText('已导入 3072 个三角面 · 无贴图').waitFor()
 }
 if(!process.env.SKIP_MOTION){
 await start('立体');await section('动态衣片')
 const initial=await rev()
 await input('选择衣片序列',Array.from({length:8},(_,i)=>dir+'000'+(7-i)+'_garment.obj'))
 const commit=p.getByRole('button',{name:'导入这帧'})
 await p.getByText('0000_garment.obj · 1 / 8').waitFor()
 await click('循环慢放')
 await p.getByText('0001_garment.obj · 2 / 8').waitFor()
 await click('暂停衣片')
 await click('前短后长',p.locator('details').filter({hasText:'动态衣片'}).last())
 await p.getByLabel('左侧裁短').fill('12')
 await p.getByLabel('按原模型居中').check()
 await p.getByLabel('衣片转角').fill('32')
 await p.getByLabel('衣片帧').fill('5')
 await p.getByText('0005_garment.obj · 6 / 8').waitFor()
 await p.waitForFunction(()=>document.querySelector('canvas[aria-label="衣片逐帧预览"]').style.opacity==='1')
 assert(await p.getByLabel('衣片逐帧预览').evaluate(c=>c.getContext('2d').getImageData(0,0,320,320).data.filter((v,i)=>i%4===3&&v).length>10000))
 assert.equal(await rev(),initial)
 await p.getByLabel('衣片逐帧预览').scrollIntoViewIfNeeded()
 await shot('衣片定帧')
 await commit.click()
 const trimmed=p.getByText(/已导入 [0-9]+ 个三角面 · 无贴图/)
 await trimmed.waitFor()
 const triangles=Number((await trimmed.innerText()).match(/已导入 (\d+) 个三角面/)[1])
 assert(triangles>0&&triangles<3072)
 console.log('Cut faces',triangles)
 await p.getByLabel('衣片逐帧预览').scrollIntoViewIfNeeded()
 assert.equal(await rev(),initial+1)
 await shot('衣片回传')
 const selected=await save('衣片定帧')
 assert.equal(selected.assets.find(a=>a.id===selected.model.assetId).source,'0005_garment-OBJ.glb')
 }
 if(!process.env.SKIP_GS){
 await start('首饰');await click('＋ 自由结构')
 const bench=p.locator('.railBench')
 await section('三维取景',bench)
 await input('高斯点云',dir+'loop.ply',bench)
 await bench.getByLabel('俯仰',{exact:true}).fill('35')
 await fetch('保存透明视图',out+'高斯取景.png',bench)
 await click('铺到正视画板描线',bench)
 await bench.locator('svg[aria-label="路径画板"] image').waitFor()
 await click('＋ 素环',bench)
 await shot('描线参照')
 await start('素材');await section('三维取景')
 await input('高斯点云',dir+'loop.ply')
 await click('做成印花')
 await p.locator('button').filter({hasText:'高斯视图'}).first().waitFor()
 assert((await save('高斯印花')).assets.some(a=>a.source==='高斯视图.png'))
 }
 assert.deepEqual(errors,[])
 console.log('Pass')
 }catch(e){
 await p.screenshot({path:dir+'error.png'}).catch(()=>{})
 console.log((await p.locator('body').innerText()).slice(-520))
 throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
