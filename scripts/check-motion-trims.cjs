const {chromium}=require('playwright')
const assert=require('node:assert/strict'),fs=require('node:fs')
const {strFromU8,unzipSync}=require('fflate')
const path=require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href
const out='deliverables/动态细节/'
const before=!!process.env.WEAVEME_BEFORE
const source='deliverables/一句成衣/fog.weaveme'
const layers=JSON.parse(strFromU8(unzipSync(fs.readFileSync(source))['project.json'])).drapes.filter(l=>l.visible)
;(async()=>{
 fs.mkdirSync(out,{recursive:true})
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:960},hasTouch:true})
 const issues=[]
 try{
  p.setDefaultTimeout(35000)
  p.on('pageerror',e=>issues.push(e.message))
  await p.route('**/*',r=>['blob:','data:','file:'].includes(new URL(r.request().url()).protocol)?r.continue():r.abort())
  await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
  const click=name=>p.getByRole('button',{name,exact:true}).first().click()
  await p.goto(path);await click('开始创作')
  await p.locator('input[accept=".weaveme"]').setInputFiles(source)
  await p.locator('#design image[data-drape]').waitFor({state:'attached'})
  await p.getByRole('button',{name:/立体$/}).first().click()
  await click('缝合垂坠')
  const save=async name=>{
   const event=p.waitForEvent('download')
   await click('导出 GLB')
   const file='.studio3/agent-fit/'+name+'.glb'
   await (await event).saveAs(file)
   const buf=fs.readFileSync(file)
   const g=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)).toString())
   const layers3d=g.nodes.filter(v=>/^(叠片|流苏|绒边|褶带)-/.test(v.name))
   console.log(name,buf.length,g.meshes.length,'meshes',layers3d.length,'of',layers.length,'layers')
   assert.deepEqual(layers3d.map(v=>v.name).sort(),layers.map(l=>l.kind+'-'+l.id).sort())
   return Object.fromEntries(layers3d.map(v=>{
    const prim=g.meshes[v.mesh].primitives[0]
    const pos=g.accessors[prim.attributes.POSITION],view=g.bufferViews[pos.bufferView]
    assert(pos.count>30&&prim.attributes.COLOR_0!==undefined&&Number.isFinite(pos.max[2]))
    const offset=28+buf.readUInt32LE(12)+(view.byteOffset||0)+(pos.byteOffset||0)
    const b=buf.subarray(offset,offset+pos.count*12)
    assert.equal(b.length,pos.count*12)
    return [v.name,b]
   }))
  }
  await p.getByRole('button',{name:'导出 GLB',exact:true}).first().waitFor()
  await click('暂停解算')
  await click('恢复初态')
  const snap=async name=>{await p.waitForTimeout(1200);await p.screenshot({path:out+name+'.png'})}
  await snap(before?'旧版':'立体层')
  const initial=await save(before?'before':'after')
  await p.getByLabel('风力',{exact:true}).fill('1.8')
  await click('继续解算')
  await p.waitForTimeout(3100);await click('暂停解算')
  await snap('起风')
  const next=await save('wind')
  for(const key of Object.keys(initial))assert(!initial[key].equals(next[key]),key+' did not move')
  await click('恢复初态')
  const reset=await save('reset')
  for(const key of Object.keys(initial))assert(initial[key].equals(reset[key]),key+' did not reset')
  assert.deepEqual(issues,[])
  console.log('Layer geometry moved and reset exactly')
 }catch(e){console.log((await p.locator('body').innerText()).slice(-310),issues);throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
