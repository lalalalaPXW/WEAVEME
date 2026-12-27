// Run against a static test build pinned to https://ai.weaveme.example.
// Both HTTPS origins are intercepted. No live model or credentials are used.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {once}=require('node:events')
const {resolve,sep}=require('node:path')
const {existsSync}=require('node:fs')
const {gateway}=require('../server/ai-gateway.mjs')
const site='https://studio.weaveme.example'
const api='https://ai.weaveme.example'
const docs=resolve(process.argv[2]||'docs')
const calls=[],errors=[]
let enabled=true
const ring={metal:'#d2a76a',gem:'#078360',kind:'戒指',weight:'纤细',cut:'水滴'}
const cape={shape:'披风',lapel:'翻领',fabric:'粗花呢',trim:'流苏',direction:'偏左',volume:'大摆',length:'长',base:'#445566',lining:'#778899',accent:'#112233'}
const server=gateway({env:{WEAVEME_SITE_ORIGIN:site,WEAVEME_AI_ENABLED:'1',
 WEAVEME_AI_DAILY_LIMIT:'6',DASHSCOPE_API_KEY:'test-only'},filename:':memory:',
 upstream:async(_,init)=>{
  const body=JSON.parse(init.body)
  calls.push(body)
  const name=body.tool_choice?.function.name
  const args=name==='design_jewel'?ring:name==='edit_jewel'?{metal:ring.metal,gem:'#162d6b',cut:'菱形'}
   :name==='style_layer'?{color:'#74162b',accent:'#b89257',size:'加长',density:'加密'}:cape
  const message=name?{tool_calls:[{type:'function',function:{name,arguments:JSON.stringify(args)}}]}:{content:'试试一枚哑光金色胸针。'}
  return Response.json({choices:[{message,finish_reason:name?'tool_calls':'stop'}]})
 }})

async function verify(browser){
 const page=await browser.newPage({viewport:{width:1440,height:940},serviceWorkers:'block'})
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url())
  if(url.origin===site){
   const path=resolve(docs,decodeURIComponent(url.pathname.slice(1))||'index.html')
   if(path.startsWith(docs+sep)&&existsSync(path))return route.fulfill({path})
  }
  if(url.origin===api){
   const headers=request.headers()
   if(headers.authorization||headers.cookie||headers.referer)errors.push('credentials sent')
   if(!enabled&&url.pathname==='/ai/assistant/status')
    return route.fulfill({json:{enabled:false},headers:{'access-control-allow-origin':site}})
   const res=await fetch('http://127.0.0.1:'+server.address().port+url.pathname,{
    method:request.method(),headers,body:request.postDataBuffer()??undefined})
   return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})
  }
  if(['data:','blob:'].includes(url.protocol))return route.continue()
  errors.push(url.origin+url.pathname)
  return route.abort()
 })
 const button=name=>page.getByRole('button',{name,exact:true}).first()
 const click=name=>button(name).click()
 const input=page.getByLabel('对话与指令')
 const consent=page.getByRole('checkbox',{name:/同意本次/})
 const task=page.getByLabel('千问任务')
 const proof=page.locator('.proofDetails')
 const ask=async(name,q)=>{
  await task.selectOption(name)
  await input.fill(q)
  assert.ok(await button('发送').isDisabled())
  await consent.check()
  await input.fill(q+'。')
  assert.equal(await consent.isChecked(),false)
  await consent.check()
  await click('发送')
 }
 await page.goto(site+'/',{waitUntil:'domcontentloaded'})
 await click('开始创作')
 await page.locator('.rail').waitFor()
 const open=()=>page.getByTitle('小梭 · 打开设计智能体').first().click()
 await open()
 await click('云端千问')
 await task.waitFor()
 assert.equal(calls.length,0)
 await ask('advice','墨绿怎样配色')
 await page.locator('.reply').filter({hasText:'云端千问 · 试试一枚哑光金色胸针'}).waitFor()
 assert.ok(!await consent.isChecked())
 await ask('build_garment','设计一件墨绿披风')
 await proof.getByText(/云端千问 · 设计整件衣服/).waitFor()
 const revision=(await proof.locator('small').first().textContent()).match(/工程版本 \d+/)[0]
 await page.locator('.proof').getByRole('button',{name:'取消',exact:true}).click()
 await ask('design_jewel','设计一枚细戒指')
 await proof.getByText(/云端千问 · 新建首饰/).waitFor()
 assert.ok((await proof.textContent()).includes(revision))
 assert.deepEqual(JSON.parse(calls.at(-1).messages[1].content),{question:'设计一枚细戒指。',current:null})
 await click('确认提交')
 if(!await input.isVisible())await open()
 await click('云端千问')
 await ask('edit_jewel','保留金属，把主石改成深蓝色菱形')
 await proof.getByText(/云端千问 · 修改首饰/).waitFor()
 assert.ok((await proof.textContent()).includes('工程版本 '+(Number(revision.split(' ')[1])+1)))
 assert.deepEqual(JSON.parse(calls.at(-1).messages[1].content).current,{metal:ring.metal,gem:ring.gem,cut:ring.cut})
 await page.getByLabel('追加设计指令').fill('把主石改成酒红色水滴')
 await click('追加预览')
 await proof.getByText(/浏览器规则 · 修改首饰/).waitFor()
 assert.equal(calls.length,4)
 await page.locator('.proof').getByRole('button',{name:'取消',exact:true}).click()
 await click('云端千问')
 await ask('build_garment','墨绿色披风，沿肩线加上金色流苏')
 await proof.getByText(/云端千问 · 设计整件衣服/).waitFor()
 await click('确认提交')
 if(!await input.isVisible())await open()
 await click('云端千问')
 await ask('style_layer','流苏改成酒红色，加长加密')
 await proof.getByText(/云端千问 · 修改单层/).waitFor()
 assert.deepEqual(Object.keys(JSON.parse(calls.at(-1).messages[1].content).current).sort(),['accent','color','density','size'])
 await page.locator('.proof').getByRole('button',{name:'取消',exact:true}).click()
 await ask('design_jewel','模拟限额，设计一枚戒指')
 await page.getByText(/已达到用量上限/).waitFor()
 assert.equal(await proof.count(),0)
 assert.equal(await input.inputValue(),'模拟限额，设计一枚戒指。')
 await click('设计工具')
 await click('发送')
 await proof.getByText(/浏览器规则 · 新建首饰/).waitFor()
 await page.locator('.proof').getByRole('button',{name:'取消',exact:true}).click()
 enabled=false
 await click('云端千问')
 await page.getByText(/本站暂未开启千问/).waitFor()
 assert.ok(await button('发送').isDisabled())
 assert.equal(calls.length,6)
 assert.deepEqual(errors,[])
 console.log('Edge passed: single-use consent, advice, garment, cancel, ring, apply, jewel and layer edits, local follow-up, quota fallback, disabled gateway')
}

;(async()=>{
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 try{await verify(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e,errors);process.exitCode=1}).finally(()=>server.close())
