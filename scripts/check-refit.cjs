// Edge, real offline workspace, no user files, no camera or external network.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const out='deliverables/随动叠搭/'
const path=require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href
const model=false
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:960},hasTouch:true})
 const issues=[]
 let requests=0
 try{
  p.setDefaultTimeout(28000)
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(['blob:','data:','file:'].includes(u.protocol))return r.continue()
   if(model&&u.origin==='http://127.0.0.1:7834'&&u.pathname==='/advice'){
    if(r.request().method()==='POST'){
     const q=r.request().postDataJSON();assert.equal(q.tool,'garment');assert.ok(!q.question.includes('缝合'));requests++
    }
    return r.continue()
   }
   return r.abort()
  })
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
  const click=(name,scope=p)=>scope.getByRole('button',{name,exact:true}).first().click()
  const rev=async()=>Number((await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1])
  const shot=async name=>{await p.waitForTimeout(950);await p.screenshot({path:out+name+'.png'})}

  const save=async name=>{
   await click('导出')
   const dl=p.waitForEvent('download')
   await click('导出工程')
   const file=out+name+'.weaveme'
   await (await dl).saveAs(file)
   return JSON.parse(strFromU8(unzipSync(fs.readFileSync(file))['project.json']))
  }
  const read=async file=>{
   await p.goto(path);await p.reload();await click('开始创作')
   await p.locator('input[accept=".weaveme"]').setInputFiles('deliverables/'+file+'.weaveme')
   await p.locator('#design image[data-drape]').waitFor({state:'attached'})
  }
  const dialog=p.getByRole('dialog'),editor=p.locator('.drapeEditor')
  const agent=()=>p.getByTitle('小梭 · 打开设计智能体').first().click()
  const send=async text=>{await p.getByLabel('对话与指令').fill(text);await click('发送')}
  const append=async text=>{await p.getByLabel('追加设计指令').fill(text);await click('追加预览')}
  const proof=p.locator('.proofDetails')
  const commit=async before=>{
   assert.equal(await rev(),before)
   await click('确认提交')
   if(await dialog.isVisible())await click('关闭　×',dialog)
   assert.equal(await rev(),before+1)
   await click('↶ 撤销');await click('↷ 重做')
  }
  const template=file=>JSON.parse(strFromU8(unzipSync(fs.readFileSync(out+file+'.weaveme'))['templates/template.json']))
  const reload=async file=>read('随动叠搭/'+file)
  const original='双穗围合长衣'
  const before=JSON.parse(strFromU8(unzipSync(fs.readFileSync(out+original+'.weaveme'))['project.json']))
  const cuffs=g=>g.drapes.filter(l=>l.kind==='流苏')
  await reload(original)
  const start=await rev()
  await click('版型');await click('手动立裁')
  const panel=p.locator('.couture')
  assert(await panel.getByLabel('同款保留局部修改和手绘层').isChecked())
  await click('收身',panel)
  await panel.getByLabel('衣身').fill('#722540')
  await panel.getByText(/缝合 16 条边/).waitFor()
  await shot('保留手改')
  assert.equal(await rev(),start)
  await click('应用立裁方案',panel)
  assert.equal(await rev(),start+1)
  const a=await save('酒红收身长衣')
  assert.deepEqual(a.drapes.map(l=>l.id),before.drapes.map(l=>l.id))
  assert.deepEqual(cuffs(a),cuffs(before))
  assert.equal(template('酒红收身长衣').wrapEdges.length,16)
  assert.equal(template('酒红收身长衣').couture.volume,'收身')
  assert.equal(template('酒红收身长衣').couture.base,'#722540')
  await reload('酒红收身长衣')
  const current=await rev()
  await agent();await send('保留原稿细节，改成大摆；拆开左侧缝')
  await proof.getByText(/当前共 14 条缝边/).waitFor()
  await shot('续改旧稿')
  await commit(current)
  const b=await save('酒红开衩长衣')
  assert.equal(template('酒红开衩长衣').wrapEdges.length,14)
  assert.equal(template('酒红开衩长衣').couture.volume,'大摆')
  assert.deepEqual(cuffs(b),cuffs(a))
  assert.deepEqual(b.drapes.map(l=>l.id),before.drapes.map(l=>l.id))
  await reload('酒红开衩长衣')
  const loaded=await rev()
  await p.getByRole('button',{name:/立体$/}).first().click()
  await click('缝合垂坠')
  const orbit=p.locator('.orbit'),canvas=orbit.locator(':scope > canvas')
  await p.getByRole('button',{name:'导出 GLB',disabled:false}).waitFor({timeout:45000})
  await click('正面',orbit)
  await orbit.getByLabel('布面操作').selectOption('抓布')
  await p.waitForTimeout(2500)
  await click('暂停解算')
  const mesh=async tag=>{
   const dl=p.waitForEvent('download')
   await click('导出 GLB')
   const buf=fs.readFileSync(await (await dl).path())
   const len=buf.readUInt32LE(12)
   const doc=JSON.parse(buf.subarray(20,20+len))
   const position=n=>{
    const a=doc.accessors[doc.meshes[n.mesh].primitives[0].attributes.POSITION]
    const view=doc.bufferViews[a.bufferView],i=28+len+(view.byteOffset||0)+(a.byteOffset||0)
    const positions=new Float32Array(buf.buffer,buf.byteOffset+i,a.count*3)
    assert(positions.every(Number.isFinite))
    return positions
   }
   const rows=Object.fromEntries(doc.nodes.filter(n=>n.mesh!==undefined).map(n=>[n.name,position(n)]))
   assert.equal(Object.keys(rows).length,b.drapes.length+1)
   console.log(tag,Object.keys(rows).length)
   return rows
  }
  const beforePull=await mesh('before')
  const rect=await canvas.boundingBox(),x=rect.x+.5*rect.width,y=rect.y+.61*rect.height
  await orbit.getByLabel('风力').fill('1.4')
  await p.mouse.move(x,y);await p.mouse.down()
  await orbit.getByRole('button',{name:'暂停解算'}).waitFor()
  await p.mouse.move(x+.15*rect.width,y-.13*rect.height,{steps:6})
  await p.waitForTimeout(700)
  await p.screenshot({path:out+'抓布.png'})
  await p.mouse.up()
  await click('暂停解算')
  const afterPull=await mesh('after')
  const changes=Object.keys(beforePull).map(name=>{
   const x=beforePull[name],y=afterPull[name]
   assert.equal(x.length,y.length)
   return x.reduce((m,v,i)=>Math.max(m,Math.abs(y[i]-v)),0)
  })
  assert(changes.every(d=>d>.00001))
  console.log('max change',Math.max(...changes),'smallest',Math.min(...changes))
  await click('侧面',orbit);await shot('抓布侧面')
  assert.equal(await rev(),loaded)
  assert.equal(requests,0)
  console.log('Restyle, archive, saved agent refit, grab, 14 moving surfaces and revision passed.')
  assert.deepEqual(issues,[])
 }catch(e){
  await p.screenshot({path:'.studio3/agent-fit/refitError.png'})
  console.error((await p.locator('body').innerText()).slice(-420))
  throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
