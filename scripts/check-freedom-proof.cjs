const {chromium}=require('playwright'),assert=require('node:assert/strict')
const local=file=>require('node:url').pathToFileURL('../deliverables/'+file).href
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 let advice
 await p.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(['file:','data:','blob:'].includes(url.protocol))return r.continue()
  if(url.pathname==='/advice'&&r.request().method()==='POST')advice=r.request().postDataJSON()
  return r.abort()
 })
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
 p.setDefaultTimeout(8500)
 for(const [directory,count] of [['自由剪裁与自绘截面',8],['自由开孔与编织',10],['正背分片与首饰检查',11],['差量缝与三视图塑形',9],['曲线排料与截面放样',8],['分码与曲面密镶',16]]){
 await p.goto(local(directory+'/查看实测.html'))
 const buttons=p.locator('nav button')
 assert.equal(await buttons.count(),count)
 for(const btn of await buttons.all()){
  await btn.click()
  assert(await p.locator('img').evaluate(async e=>{await e.decode();return e.naturalWidth>0}))
  for(const link of await p.locator('article section a,aside .links a').all())assert(require('node:fs').existsSync(require('node:url').fileURLToPath(await link.evaluate(el=>el.href))))
 }
 }
 await p.goto(local('WEAVEME-工作室-v5.html'))
 const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
 await click('开始创作')
 await p.locator('input[accept=".weaveme"]').setInputFiles('free-bangle.weaveme')
 await p.getByRole('button',{name:'编辑自由结构 · 1 条'}).waitFor()
 await p.getByTitle('小梭 · 打开设计智能体').click()
 const dialog=p.getByRole('dialog'),chat=dialog.locator('.chat')
 const ask=async q=>{await dialog.getByLabel('对话与指令').fill(q);await click('发送',dialog)}
 await ask('手镯当前结构是什么')
 await chat.getByText(/扭转 3 圈/).first().waitFor()
 await ask('链节轮廓怎么改')
 await ask('那怎么操作')
 assert.equal(await chat.getByText(/操作手册 . 自由结构 . 链条/).count(),2)
 await dialog.locator('summary').filter({hasText:'本线程偏好'}).click()
 await dialog.getByLabel('本线程偏好').fill('偏爱素金')
 await click('本机生成',dialog)
 await ask('手镯的截面怎么改')
 await chat.getByText(/生成服务暂不可用/).first().waitFor()
 assert(advice.project.includes('偏爱素金')&&advice.reference.includes('截面'))
 assert(!JSON.stringify(advice).includes('data:image'))
 await p.screenshot({path:'free-evidence.png'})
 await click('⚡ 下发指令',dialog)
 await ask('路径1扭转2圈，路径1截面第2点135%')
 await dialog.locator('.proof').getByText(/扭转 2 圈.*135%/).first().waitFor()
 await p.screenshot({path:'free-command.png'})
 await click('确认提交',dialog)
 assert.deepEqual(errors,[])
 console.log('All gallery files, local question, follow-up, blocked-model fallback and agent preview passed.')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
