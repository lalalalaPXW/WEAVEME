// Pass a standalone HTML path, --pages for a mock subpath, --live for public GETs or --full for the local server.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
const {unzipSync,strFromU8}=require('fflate'),{pathToFileURL}=require('node:url')
const pages=process.argv[2]==='--pages'
const live=process.argv[2]==='--live'
const full=process.argv[2]==='--full'
const web=pages||live||full
const base=full?'http://127.0.0.1:7835/':live?'https://lalalalapxw.github.io/WEAVEME/':'https://weaveme.invalid/WEAVEME/'
const path=require('node:path')
const mime={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.wasm':'application/wasm','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'}
const out='.studio3/agent-fit/'+(full?'full':live?'live':pages?'pages':'loom')+'/'
fs.mkdirSync(out,{recursive:true})
const read=name=>{
 const z=unzipSync(fs.readFileSync(out+name+'.weaveme'))
 const project=JSON.parse(strFromU8(z['project.json']))
 assert.deepEqual(project.assets,[])
 return {...project,template:JSON.parse(strFromU8(z['templates/template.json']))}
}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const issues=[]
 try{
 for(const mobile of [false,true]){
  if(process.env.ONLY_FLAT&&!mobile||process.env.ONLY_DESK&&mobile)continue
  const p=await browser.newPage({viewport:{width:mobile?390:1440,height:mobile?844:920},serviceWorkers:'block'})
  p.setDefaultTimeout(live?210000:42000)
  p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url().slice(0,120))})
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(['data:','blob:'].includes(u.protocol)||(!web&&u.protocol==='file:'))return r.continue()
   if(web&&u.href.startsWith(base)&&r.request().method()==='GET'&&!u.pathname.includes('/ai/')){
    if(live||full)return r.continue()
    const file=path.resolve('docs',decodeURIComponent(u.pathname.slice(new URL(base).pathname.length))||'index.html')
    if(file.startsWith(path.resolve('docs')+path.sep)&&fs.existsSync(file))
     return r.fulfill({path:file,contentType:mime[path.extname(file)]||'application/octet-stream'})
   }
   issues.push(u.origin+u.pathname);return r.abort()
  })
  await p.addInitScript(flat=>{
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=async()=>{throw Error('no camera')}
   if(flat){
    const orig=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(k,...args){return /webgl/.test(k)?null:orig.call(this,k,...args)}
   }
  },mobile)
  const tag=mobile?'mobile':'wide'
  const button=(name,node=p)=>node.getByRole('button',{name,exact:true}).first()
  const click=(name,node)=>button(name,node).click()
  const rev=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
  const proof=p.locator('.proofDetails'),dialog=p.getByRole('dialog')
  const shot=async name=>{await p.waitForTimeout(500);await p.screenshot({path:out+tag+'-'+name+'.png'})}
  const save=async name=>{
   await click('导出')
   const dl=p.waitForEvent('download')
   await click('导出工程')
   await (await dl).saveAs(out+name+'.weaveme')
   return read(name)
  }
  try{
   await p.goto(web?base:pathToFileURL(process.argv[2]||'deliverables/WEAVEME-工作室-v5.html').href,{waitUntil:'domcontentloaded'})
   if(web){
    await p.getByText('开始创作',{exact:true}).first().waitFor()
    assert.equal(await p.title(),'WEAVEME · 设计工作室')
   }
   const pet=p.locator('.hero ~ button.orb, button.orb:not(.dockedPet)').first()
   await pet.waitFor()
   const size=await pet.locator('img').evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]})
   assert.ok(size[0]>500&&size[1]>500)
   if(!mobile){
    await pet.dispatchEvent('contextmenu')
    assert.equal(await p.locator('dialog [data-move]').count(),6)
    await p.locator('dialog [data-move="5"]').click()
    await p.waitForFunction(()=>Array.from(document.querySelectorAll('canvas')).some(c=>c.width===2160&&c.style.display==='block'))
    await p.locator('body').dispatchEvent('pointerdown')
   }
   await pet.evaluate(el=>el.click())
   await p.getByLabel('对话与指令').waitFor()
   await p.getByRole('dialog').getByRole('button',{name:/关闭/}).first().click()
   console.log(mobile?'Mobile':'Desktop','original companion',size,'and assistant open OK')
   await shot('home')
   const action=button(/^试做衣饰套装/)
   const box=await action.boundingBox()
   assert.ok(box&&(web?box.height>0:box.height>=40&&box.y+box.height<(mobile?844:920)))
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
   if(mobile){
    for(const width of [320,768,1100,390]){
     await p.setViewportSize({width,height:844})
     await p.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1)
     assert((await action.boundingBox()).height>=40)
    }
    await p.locator('.wall button:not(.out)').first().waitFor()
    await shot('collage')
   }
   await click(/^试做衣饰套装/)
   if(web)await p.waitForURL(base+(full?'agent':'#/agent'))
   await proof.getByText(/双侧披肩/).first().waitFor()
   assert.match(await proof.innerText(),/18 个可编辑层/)
   assert.match(await proof.innerText(),/16 条缝边/)
   assert.match(await proof.innerText(),/9 条路径、10 根连接杆、2 条活动垂链/)
   assert.equal(await rev(),0)
   await shot('coat')
   const art=await p.locator('.agentCanvas').boundingBox()
   assert.ok(art&&art.y+art.height<=(mobile?844:920))
   await click('首稿 Blender 图')
   const study=p.locator('.lookStudy img')
   await study.waitFor()
   assert.deepEqual(await study.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]}),[1000,1250])
   await shot('study')
   await click('返回预演')
   assert.equal(await rev(),0)
   await click('看耳坠')
   await shot('ears')
   await click('看服装')
   await click('整套样片试穿')
   const room=p.locator('.motionRoom')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.ears==='2',null,{timeout:live?260000:90000})
   const result=await room.locator('.motionFrame canvas').evaluate(c=>({...c.dataset}))
   assert(result.fit.includes(mobile?'2D':'3D'))
   assert.equal(result.mask,'on')
   assert.equal(await rev(),0)
   await shot('fit')
   console.log(tag,result.fit,result.ears,'earrings, pre-commit fit')
   await click('返回改稿')
   if(mobile){
    await click('取消',dialog)
    assert.equal(await rev(),0)
    continue
   }
   await click('一起改穗色与连接杆')
   await click('追加预览')
   await proof.getByText(/第 2 轮/).waitFor()
   assert.match(await proof.innerText(),/#721e37/)
   await shot('change')
   await p.getByLabel('追加设计指令').fill('拆开左侧缝；路径99原位倒转')
   await click('追加预览')
   await p.getByText(/套装第 2 步未完成/).first().waitFor()
   assert.match(await proof.innerText(),/第 2 轮/)
   assert.equal(await rev(),0)
   await p.getByLabel('追加设计指令').fill('')
   await click('退回上轮')
   await proof.getByText(/第 1 轮/).waitFor()
   await click('确认提交')
   if(await dialog.isVisible())await click('关闭　×',dialog)
   assert.equal(await rev(),1)
   if(web)assert.equal(await p.locator('.rail button').count(),10)
   await click('↶ 撤销');await click('↷ 重做')
   const sample=await save('ensemble')
   assert.equal(sample.template.wrapEdges.length,16)
   assert.equal(sample.drapes.length,18)
   assert.equal(sample.parts.at(-1).rails[3].joinRadius,.65)
   assert.equal(sample.parts.at(-1).rails.filter(r=>r.bendLimit===16).length,2)
   assert.equal(sample.drapes.filter(l=>l.shawlEdge&&l.fringeStyle==='混纱穗').length,2)
   await p.reload({waitUntil:'domcontentloaded'})
   await click('开始创作')
   await p.locator('.rail').waitFor()
   await p.locator('input[accept=".weaveme"]').setInputFiles(out+'ensemble.weaveme')
   await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
   const before=await rev()
   await p.getByTitle('小梭 · 打开设计智能体').first().click()
   await p.getByLabel('对话与指令').fill('右侧披肩流苏改成酒红色；路径4连接杆半径0.85')
   await click('发送')
   await proof.getByText(/服装和首饰一起改稿/).first().waitFor()
   await click('确认提交')
   if(await dialog.isVisible())await click('关闭　×',dialog)
   assert.equal(await rev(),before+1)
   await click('版型');await click('手动立裁')
   const edit=p.locator('.couture')
   await click('右侧披肩',edit)
   await edit.getByLabel('披肩垂长').fill('215')
   await click('偏右',edit)
   await shot('manual')
   await edit.locator('.coutureStage').screenshot({path:out+'manual.png'})
   await click('应用立裁方案',edit)
   const hand=await save('garnet')
   assert.equal(hand.template.couture.shawlSide,'右')
   assert.equal(hand.template.couture.shawlDrop,.215)
   assert.equal(hand.template.wrapEdges.length,16)
   assert.equal(hand.drapes.length,16)
   const edge=hand.drapes.filter(l=>l.shawlEdge)
   assert.equal(edge.length,1);assert.equal(edge[0].color,'#721e37')
   assert(edge[0].nodes.every(([x])=>x>.5))
   assert.equal(hand.parts.at(-1).rails[3].joinRadius,.85)
   {
    await click('版型')
    await click(pages||live?'导出到 Blender':'Blender 渲染')
    const glb=p.waitForEvent('download')
    await click('下载 Blender 场景 GLB')
    const bytes=fs.readFileSync(await (await glb).path())
    assert.equal(bytes.subarray(0,4).toString(),'glTF')
    assert.equal(bytes.readUInt32LE(8),bytes.length)
    await click('返回设计　×')
    await p.getByTitle('小梭 · 打开设计智能体').first().click()
    await click(pages||live?'设计工具':'模型操作')
    if(!pages&&!live){
     const provider=p.getByLabel('推理来源')
     assert.deepEqual(await provider.locator('option').evaluateAll(list=>list.map(i=>i.value).sort()),['builtin','lmstudio','ollama','rules'])
     await provider.selectOption('rules')
    }
    await p.getByLabel('授权工具').selectOption('design_jewel')
    await p.getByLabel('对话与指令').fill('设计一枚纤细的金色戒指，以水滴形的翡翠绿主石表现雨后的叶子')
    await click('发送')
    await proof.getByText(/新建戒指/).first().waitFor()
    await click('确认提交')
    if(await dialog.isVisible())await click('关闭　×',dialog)
    const jewel=await save('jewel')
    assert(jewel.parts.some(t=>t.label==='戒指'&&t.jewel?.shape==='水滴'&&t.jewel.accent==='#078360'))
    console.log('Verified GLB and model-free jewelry tools.')
   }
   if(web){
    await p.goto(base+'#play/ring/991133-888877-111122')
    if(!p.url().includes('play.html'))await p.reload({waitUntil:'domcontentloaded'})
    await p.locator('.playTabs').waitFor()
    assert.equal(p.url(),base+'play.html#play/ring/991133-888877-111122')
    console.log('Verified old palette links.')
   }
   console.log('Single revision, invalid path rollback, reimport and refit, 16 seams, 9 rails OK')
  }catch(e){
   console.error(issues,(await p.locator('body').innerText()).slice(-490))
   await shot('failure');throw e
  }finally{await p.close()}
 }
 assert.deepEqual(issues,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
