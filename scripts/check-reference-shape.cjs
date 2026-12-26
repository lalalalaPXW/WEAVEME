const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1440,height:900}})
 try{
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message); console.log(e.message.slice(0,160))})
 await p.route('**/*',r=>['file:','data:','blob:'].includes(new URL(r.request().url()).protocol)?r.continue():r.abort())
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
 await p.goto(require('node:url').pathToFileURL('../deliverables/WEAVEME-工作室-v5.html').href)
 p.setDefaultTimeout(25000)
 const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
 const shot=async n=>{await p.waitForTimeout(850);await p.screenshot({path:'fusion-'+n+'.png'})}
 const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
 const save=async n=>{
  await click('导出')
  const ready=p.waitForEvent('download')
  await click('导出工程')
  await (await ready).saveAs('fusion-'+n+'.weaveme')
 }
 await click('开始创作')
 const dialog=p.getByRole('dialog')
 const init=await rev()
 await p.getByTitle('小梭 · 打开设计智能体').click()
 const data=await p.evaluate(()=>{
  const c=document.createElement('canvas'),ctx=c.getContext('2d')
  c.width=420;c.height=520
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
  ctx.fillStyle='#2b6954';ctx.beginPath()
  for(let i=0;i<=180;i++){
   const a=i*Math.PI/90,r=145+37*Math.cos(5*a)
   ctx.lineTo(210+r*Math.sin(a),260-r*Math.cos(a))
  }
  ctx.fill()
  return c.toDataURL().split(',')[1]
 })
 await dialog.locator('.reference input').setInputFiles({name:'flower.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')})
 await dialog.locator('summary').filter({hasText:'用参考图外形起稿'}).click()
 await click('预演独立裁片',dialog)
 await dialog.locator('.proof').getByText(/按外轮廓生成单片/).first().waitFor()
 await shot('shape')
 await click('取消',dialog)
 assert.equal(await rev(),init)
 await dialog.getByLabel('用链节勾边').check()
 await click('预演吊坠',dialog)
 await dialog.locator('.proof').getByText(/新增吊坠/).first().waitFor()
 await shot('chain')
 await dialog.getByLabel('追加设计指令').fill('路径1节数28，路径1节点2权重3')
 await click('追加预览',dialog)
 await dialog.locator('.proof').getByText(/NURBS 权重 3/).first().waitFor()
 await shot('refine')
 assert.equal(await rev(),init)
 await click('确认提交',dialog)
 await click('关闭　×',dialog)
 assert.equal(await rev(),init+1)
 await save('chain')
 await p.getByRole('button',{name:/撤销/}).first().click()
 assert.equal(await rev(),init+2)
 assert.deepEqual(errors,[])
 console.log('Reference traced as garment and editable chain. Candidate cancellation, single commit, project export and undo passed.')
 }catch(e){
 await p.screenshot({path:'fusion-shape-error.png'})
 console.log((await p.locator('body').innerText()).slice(-310))
 throw e
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
