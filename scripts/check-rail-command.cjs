const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {unzipSync,strFromU8}=require('fflate')
const dir='.studio3/agent-fit/'
;(async()=>{
 fs.mkdirSync(dir,{recursive:true})
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1480,height:960}})
 p.setDefaultTimeout(65000)
 const local=process.argv.includes('--local')
 const issues=[]
 let localAdvice=0
 p.on('pageerror',e=>issues.push(e.message))
 const click=(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
 const revision=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
 const download=async(name,button)=>{
  const wait=p.waitForEvent('download')
  await click(button);await (await wait).saveAs(dir+name)
 }
 const save=async name=>{
  await click('导出')
  await download(name+'.weaveme','导出工程')
  const zip=unzipSync(fs.readFileSync(dir+name+'.weaveme'))
  return JSON.parse(strFromU8(zip['project.json']))
 }
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('no camera')}})
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(['file:','blob:','data:'].includes(u.protocol))return r.continue()
  if(u.origin==='http://127.0.0.1:7834'&&u.pathname==='/advice'){
   if(r.request().method()==='POST')localAdvice++
   return local?r.continue():r.abort()
  }
  issues.push(u.origin+u.pathname);return r.abort()
 })
 const start=async()=>{await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href,{timeout:85000});await click('开始创作')}
 try{
  await start()
  await p.locator('input[accept=".weaveme"]').setInputFiles('deliverables/动态防穿/同桥三坠.weaveme')
  await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})

  const initial=await revision()
  await p.getByTitle('小梭 · 打开设计智能体').first().click()
  const ask=async q=>{
   await p.getByLabel('对话与指令').fill(q)
   await click('发送')
   await p.locator('.proofDetails').waitFor({timeout:local?180000:45000})
   assert.equal(await revision(),initial)
   return p.locator('.proofDetails').innerText()
  }
  const cancel=async()=>{
   await click('取消',p.locator('.proof'))
   await p.locator('.proofDetails').waitFor({state:'hidden'})
   assert.equal(await revision(),initial)
  }
  const everyday=await ask('帮我把右侧的三个吊坠均匀排开。')
  await cancel()
  const numbered=await ask('路径8同桥均排18%至82%')
  assert.equal(numbered,everyday)
  assert.equal(localAdvice,0)
  await cancel()
  const draft=await ask('设计一对银色水滴环双链耳坠，右侧加三条逐节摆动垂链，节间弯角16度，无流苏')
  assert(draft.includes(local?'本机 Qwen3':'浏览器路径规则'),draft)
  console.log('Draft',draft.slice(-370))
  assert(draft.includes('10 条可编辑路径')&&draft.includes('18%、50%、82%'),draft)
  await p.getByLabel('追加设计指令').fill('把三个吊坠从20%到80%均匀排开')
  await p.getByLabel('追加设计指令').press('Enter')
  await p.locator('.proofDetails').filter({hasText:'第 2 轮'}).waitFor({timeout:12000})
  const adjusted=await p.locator('.proofDetails').innerText()
  assert(adjusted.includes('20%')&&adjusted.includes('80%'),adjusted)
  await cancel()
  if(local)assert.equal(localAdvice,1)
  console.log('One-sentence draft and adjustment passed, original revision preserved')
  await p.getByLabel('对话与指令').fill('把右边三个吊坠均匀排开，范围从18%到82%')
  await click('发送')
  const proof=p.locator('.proofDetails')
  await proof.waitFor({timeout:45000})
  const report=await proof.innerText()
  console.log('Proof',report.slice(-340))
  assert.equal(report,numbered)
  assert(report.includes('18%')&&report.includes('82%'))
  assert.equal(await revision(),initial)
  await click('确认提交');assert.equal(await revision(),initial+1)
  if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
  await click('↶ 撤销');await click('↷ 重做')
  const result=await save('agent-space')
  const sample=JSON.parse(strFromU8(unzipSync(fs.readFileSync('deliverables/织纹实测/等距三坠.weaveme'))['project.json']))
  assert.deepEqual(result.parts.at(-1).rails,sample.parts.at(-1).rails)
  if(local)assert.equal(localAdvice,1)
  assert.deepEqual(issues,[])
  console.log('command equals manual output')
 }catch(e){console.error(issues,(await p.locator('body').innerText()).slice(-490));await p.screenshot({path:'.studio3/agent-fit/spacing-fail.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
