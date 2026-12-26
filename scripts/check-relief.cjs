// An original drawn enamel pendant. No photos, camera, server or model weights.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const out='.studio3/agent-fit/relief/'
fs.mkdirSync(out,{recursive:true})
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:936}})
 const errors=[]
 try{
  p.setDefaultTimeout(30000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{
   if(['file:','blob:','data:'].includes(new URL(r.request().url()).protocol))return r.continue()
   errors.push(r.request().url());return r.abort()
  })
  const click=name=>p.getByRole('button',{name,exact:true}).first().click()
  const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
  const dl=async(name,path)=>{
   const wait=p.waitForEvent('download')
   await click(name)
   await (await wait).saveAs(out+path)
  }
  await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:90000})
  await click('开始创作')
  await p.getByRole('button',{name:/立体$/}).first().click()
  const initial=await rev()
  await p.locator('summary').filter({hasText:'透明图做浮雕'}).click()
  const image=await p.evaluate(()=>{
   const c=document.createElement('canvas')
   c.width=c.height=720
   const g=c.getContext('2d')
   g.translate(360,387)
   const gold=g.createLinearGradient(-38,0,54,0)
   gold.addColorStop(0,'#ad6d22');gold.addColorStop(.4,'#f9e9a2');gold.addColorStop(1,'#bb833c')
   function circle(x,y,r,col,thick){
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.strokeStyle=col;g.lineWidth=thick;g.stroke()
   }
   circle(0,-297,47,gold,22)
   circle(0,0,222,gold,15)
   for(let k=0;k<9;k++){
    g.rotate(Math.PI*2/9)
    const enamel=g.createLinearGradient(-40,-195,39,-195)
    enamel.addColorStop(0,'#084e53');enamel.addColorStop(.48,k%2?'#a5ede5':'#55bbbc');enamel.addColorStop(1,'#0e585b')
    g.beginPath();g.moveTo(0,-63)
    g.bezierCurveTo(-102,-166,-36,-213,0,-280)
    g.bezierCurveTo(35,-213,106,-188,0,-63)
    g.fillStyle=enamel;g.fill();g.lineWidth=15;g.strokeStyle=gold;g.stroke()
    g.beginPath();g.moveTo(0,-79);g.lineTo(0,-211);g.lineWidth=8;g.stroke()
   }
   circle(0,0,67,gold,25)
   return c.toDataURL()
  })
  const sample=Buffer.from(image.split(',')[1],'base64')
  fs.writeFileSync(out+'enamel.png',sample)
  const input=p.getByLabel('浮雕透明图')
  await input.setInputFiles({name:'enamel.png',mimeType:'image/png',buffer:sample})
  const ready=p.locator('canvas[aria-label="浮雕预览"][data-ready="true"]')
  await ready.waitFor()
  await p.getByLabel('浮雕分辨率').selectOption('192')
  await p.getByLabel('浮雕底厚').fill('3')
  await p.getByLabel('浮雕起伏').fill('7')
  await p.getByLabel('浮雕弧度').fill('7')
  await p.getByLabel('浮雕角度').fill('53')
  await ready.waitFor()
  await ready.screenshot({path:out+'turned.png'})
  await p.getByLabel('浮雕角度').fill('0')
  await p.waitForTimeout(300)
  await ready.screenshot({path:out+'front.png'})
  assert(await ready.evaluate(c=>{
   const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
   return data.filter((v,i)=>i%4===3&&v).length>16000&&data[4*(190*c.width+190)+3]===0
  }))
  await dl('下载浮雕 GLB','enamel.glb')
  const bytes=fs.readFileSync(out+'enamel.glb')
  const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)))
  const primitive=gltf.meshes[0].primitives[0]
  assert('COLOR_0' in primitive.attributes)
  assert.equal(gltf.buffers[0].uri,undefined)
  const faces=gltf.accessors[primitive.indices].count/3
  assert(faces>9000)
  assert.equal(await rev(),initial)
  await click('采用浮雕并替换实体')
  await p.getByText('已采用浮雕，可继续拉形。').waitFor()
  assert.equal(await rev(),initial+1)
  await click('锁定实体')
  assert(await p.getByRole('button',{name:'请先解锁实体'}).isDisabled())
  await click('解锁实体')
  await click('导出')
  await dl('导出工程','enamel.weaveme')
  const files=unzipSync(fs.readFileSync(out+'enamel.weaveme'))
  const project=JSON.parse(strFromU8(files['project.json']))
  assert.equal(project.assets.find(a=>a.id===project.model.assetId).source,'轮廓浮雕.glb')
  assert(Object.values(files).some(u=>Buffer.from(u).equals(bytes)))
  assert.deepEqual(errors,[])
  console.log('O-Voxel editable GLB, lock, project, colour, through hole and single commit passed',faces,bytes.length)
 }catch(e){
  console.error(errors,(await p.locator('body').innerText()).slice(-500))
  await p.screenshot({path:out+'issue.png'})
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
