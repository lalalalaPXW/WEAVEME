const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {unzipSync,strFromU8}=require('fflate')
const out='deliverables/立体联动/'
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await b.newPage({viewport:{width:1520,height:990}})
 const issues=[]
 p.on('pageerror',e=>issues.push(e.message))
 p.setDefaultTimeout(45000)
 await p.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(['file:','blob:','data:'].includes(url.protocol))return r.continue()
  issues.push(url.origin+url.pathname);return r.abort()
 })
 const click=(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
 const shot=async name=>{await p.waitForTimeout(950);await p.screenshot({path:out+name+'.png'})}
 const rev=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
 const load=async()=>{
  await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href)
  await click('开始创作')
  await p.locator('input[accept=".weaveme"]').setInputFiles(out+'浮光套装.weaveme')
  await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
  await p.getByRole('button',{name:/版型$/}).first().click()
  return rev()
 }
 const save=async(name,total)=>{
  await click('↶ 撤销');await click('↷ 重做');await click('导出')
  const event=p.waitForEvent('download')
  await click('导出工程')
  await (await event).saveAs(out+name+'.weaveme')
  const saved=JSON.parse(strFromU8(unzipSync(fs.readFileSync(out+name+'.weaveme'))['project.json']))
  assert.equal(saved.drapes.length,total)
  assert.equal(saved.parts.at(-1).rails[7].swingLimit,42)
  console.log(name,saved.drapes.length,'layers and',saved.parts.at(-1).rails.length,'paths')
  return saved
 }
 try{
  if(!process.env.SKIP_MANUAL){
   const before=await load()
   await click('立体叠搭')
   const editor=p.locator('.drapeEditor')
   const select=editor.getByLabel('当前叠搭层')
   const layer=await select.locator('option').filter({hasText:/^3 · 叠片/}).first().getAttribute('value')
   await select.selectOption(layer)
   await click('沿选中边加饰',editor)
   await editor.getByLabel('当前节点').selectOption({index:1})
   await editor.getByLabel('连续边数').fill('2')
   await editor.locator('.petalTools summary').click()
   await click('尖羽',editor)
   await editor.getByLabel('片数',{exact:true}).fill('5')
   await editor.getByLabel('垂长',{exact:true}).fill('12')
   await editor.getByLabel('长短错落',{exact:true}).fill('40')
   await shot('手动选边')
   await click('添加 5 片尖羽',editor)
   await editor.getByText(/19 \/ 20 层/).first().waitFor()
   assert.equal(await rev(),before)
   await click('隐藏节点',editor);await shot('尖羽预览')
   await click('应用到作品',editor)
   assert.equal(await rev(),before+1)
   await save('尖羽长衣',19)
  }
  const start=await load()
  await p.getByTitle('小梭 · 打开设计智能体').first().click()
  await p.getByLabel('对话与指令').fill('沿正面第3层从第2点到第4点加5片象牙白花瓣叠片，垂长12%，错落40%')
  await click('发送')
  const proof=p.locator('.proofDetails')
  await proof.getByText(/5 片独立花瓣/).first().waitFor()
  await shot('小梭花瓣')
  await p.getByLabel('追加设计指令').fill('沿正面第3层从第2点到第4点加3片尖羽叠片')
  await click('追加预览')
  await p.getByText(/还能加 1 层/).first().waitFor()
  await p.getByLabel('追加设计指令').fill('')
  assert.equal(await rev(),start)
  await click('确认提交')
  assert.equal(await rev(),start+1)
  if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
  const result=await save('花瓣长衣',19)
  assert(result.drapes.slice(-5).every(t=>t.color==='#efe5d0'&&t.kind==='叠片'))
  assert.deepEqual(issues,[])
 }catch(e){console.log(issues,(await p.locator('body').innerText()).slice(-470));await p.screenshot({path:'.studio3/fit25/petals-fail.png'});throw e}
 finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
