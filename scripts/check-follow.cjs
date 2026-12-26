const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url'),{unzipSync,strFromU8}=require('fflate')
const base='deliverables/随边改款/'
fs.mkdirSync(base,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const issues=[]
 try{
 for(const mobile of [false,true]){
  if(process.env.ONLY_FLAT&&!mobile||process.env.ONLY_DESK&&mobile)continue
  const p=await b.newPage({viewport:{width:mobile?390:1520,height:mobile?850:960}})
  p.on('pageerror',e=>issues.push(e.message))
  p.setDefaultTimeout(85000)
  await p.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(['file:','blob:','data:'].includes(u.protocol))return r.continue()
   issues.push(u.origin+u.pathname);return r.abort()
  })
  await p.addInitScript(flat=>{
   navigator.mediaDevices.getUserMedia=async()=>{throw Error('no camera')}
   if(flat){
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){return /^webgl/.test(type)?null:get.call(this,type,...args)}
   }
  },mobile)
  const click=async(name,root=p)=>root.getByRole('button',{name,exact:true}).first().click()
  const load=async file=>{
   await p.goto(pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href);await click('开始创作')
   await p.locator('input[accept=".weaveme"]').setInputFiles(file)
   await p.getByText('已导入独立副本',{exact:true}).first().waitFor({state:'attached'})
   await p.getByRole('button',{name:/版型$/}).first().click()
  }
  const grab=async(name,button)=>{
   const wait=p.waitForEvent('download')
   await click(button);await (await wait).saveAs(base+name)
  }
  const read=path=>JSON.parse(strFromU8(unzipSync(fs.readFileSync(path))['project.json']))
  const orig='deliverables/立体联动/浮光套装.weaveme'
  try{
  if(!mobile&&!process.env.SKIP_MOVE){
   await load(orig)
   const rev=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
   const r=await rev()
   await p.getByTitle('小梭 · 打开设计智能体').first().click()
   await p.getByLabel('对话与指令').fill('沿正面第3层从第2点到第4点加5片象牙白花瓣叠片，垂长12%，错落40%')
   await click('发送')
   const proof=p.locator('.proofDetails')
   await proof.getByText(/5 片独立花瓣/).first().waitFor()
   await p.getByLabel('追加设计指令').fill('把正面第3层向右平移2%，下移1%')
   await click('追加预览')
   await proof.getByText(/随动饰片 5 片/).first().waitFor({timeout:12000})
   assert.equal(await rev(),r)
   await p.screenshot({path:base+'小梭改襟.png'})
   await click('确认提交')
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   assert.equal(await rev(),r+1)
   await click('↶ 撤销');await click('↷ 重做');await click('导出')
   await grab('随襟花瓣.weaveme','导出工程')
   const old=read('deliverables/立体联动/花瓣长衣.weaveme'),moved=read(base+'随襟花瓣.weaveme')
   assert.equal(moved.drapes.filter(l=>l.follow).length,5)
   assert.deepEqual(old.parts.at(-1).rails,moved.parts.at(-1).rails)
   let total=0
   for(let i=14;i<19;i++)for(const [k,[x,y]] of moved.drapes[i].nodes.entries()){
    const [a,b]=old.drapes[i].nodes[k]
    assert(Math.abs(x-a-.02)<1e-6&&Math.abs(y-b-.01)<1e-6)
    total++
   }
   console.log('Attached points translated together',total,'one transaction')
   await load(base+'随襟花瓣.weaveme')
   await click('立体叠搭')
   const editor=p.locator('.drapeEditor')
   await editor.getByText(/跟随原叠片/).first().waitFor()
   await p.screenshot({path:base+'跟随节点.png'})
   await click('解除跟随',editor)
   await click('应用到作品',editor)
   await click('导出')
   await grab('独立末片.weaveme','导出工程')
   const other=read(base+'独立末片.weaveme')
   assert.equal(other.drapes.filter(l=>l.follow).length,4)
   assert.deepEqual(other.drapes.map(l=>l.nodes),moved.drapes.map(l=>l.nodes))
   console.log('Detached only the fifth petal, all contours preserved')
  }
  if(!mobile&&!process.env.SKIP_LEGACY){
   const source='deliverables/立体联动/尖羽长衣.weaveme'
   await load(source)
   const prev=read(source)
   await click('立体叠搭')
   const editor=p.locator('.drapeEditor')
   const select=editor.getByLabel('当前叠搭层')
   const id=await select.locator('option').filter({hasText:/^3 · 叠片/}).first().getAttribute('value')
   await select.selectOption(id)
   await click('沿选中边加饰',editor)
   await editor.getByLabel('当前节点').selectOption({index:1})
   await editor.getByLabel('连续边数').fill('2')
   await editor.locator('.petalTools summary').click()
   await click('接回已有 4 片',editor)
   await editor.getByText(/找不到唯一匹配/).first().waitFor()
   await editor.getByLabel('片数',{exact:true}).fill('5')
   await click('接回已有 5 片',editor)
   await editor.getByText(/跟随原叠片/).first().waitFor()
   await select.selectOption(id)
   await click('整组右移 1%',editor)
   await p.screenshot({path:base+'旧稿重接.png'})
   await click('应用到作品',editor)
   await click('导出')
   await grab('重接尖羽.weaveme','导出工程')
   const saved=read(base+'重接尖羽.weaveme')
   assert.equal(saved.drapes.filter(l=>l.follow).length,5)
   for(let i=14;i<19;i++)for(const [j,[x,y]] of saved.drapes[i].nodes.entries()){
    const [a,b]=prev.drapes[i].nodes[j]
    assert(Math.abs(x-a-.01)<1e-8&&Math.abs(y-b)<1e-8)
   }
   assert.equal(read(source).drapes.some(l=>l.follow),false)
   console.log('Legacy feather rebind rejected 4, accepted 5, moved 1%, original file unchanged')
  }
  if(!mobile&&!process.env.SKIP_MOTIF){
   await load(orig)
   await click('立体叠搭')
   const editor=p.locator('.drapeEditor')
   const select=editor.getByLabel('当前叠搭层')
   const id=await select.locator('option').filter({hasText:/^3 · 叠片/}).first().getAttribute('value')
   await select.selectOption(id)
   await click('沿选中边加饰',editor)
   await editor.getByLabel('当前节点').selectOption({index:1})
   await editor.getByLabel('连续边数').fill('2')
   await editor.locator('.petalTools summary').click()
   await click('自绘',editor)
   await click('清空轮廓',editor)
   const pad=editor.locator('.motifPad svg')
   await pad.scrollIntoViewIfNeeded()
   for(const [x,y] of [[97,30],[88,94],[63,66],[49,42],[27,100],[5,50]]){
    const xy=await pad.evaluate((el,[x,y])=>{
     const p=new DOMPoint(x*1.6,y).matrixTransform(el.getScreenCTM())
     return [p.x,p.y]
    },[x,y])
    await p.mouse.click(...xy)
   }
   assert.equal(await pad.locator('circle').count(),6)
   await editor.locator('.motifPad summary').click()
   const q=await editor.getByLabel('同款小梭指令').inputValue()
   await p.screenshot({path:base+'手画轮廓.png'})
   await click('添加 4 片自绘',editor)
   await editor.getByText(/18 \/ 20 层/).first().waitFor({timeout:8500})
   await click('隐藏节点',editor)
   await p.screenshot({path:base+'自绘预演.png'})
   await click('应用到作品',editor)
   await click('导出')
   await grab('自绘双尖.weaveme','导出工程')
   const manual=read(base+'自绘双尖.weaveme')
   assert.equal(manual.drapes.filter(l=>l.follow).length,4)
   await load(orig)
   await p.getByTitle('小梭 · 打开设计智能体').first().click()
   await p.getByLabel('对话与指令').fill(q)
   await click('发送')
   await p.locator('.proofDetails').getByText(/4 片独立自绘/).first().waitFor({timeout:15000})
   await click('确认提交')
   if(await p.getByRole('dialog').isVisible())await click('关闭　×',p.getByRole('dialog'))
   await click('导出')
   await grab('../../.studio3/agent-fit/repeat27.weaveme','导出工程')
   const other=read('.studio3/agent-fit/repeat27.weaveme')
   assert.deepEqual(other.drapes.map(l=>l.nodes),manual.drapes.map(l=>l.nodes))
   console.log('Drawn and replayed',q,'all 18 contours identical')
  }
  if(!process.env.SKIP_FIT){
   await load(orig)
   await click('动态试衣');await click('试用样片')
   const canvas=p.locator('.motionFrame canvas')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit)
   const id=mobile?'窄屏':'桌面',fit=await canvas.getAttribute('data-fit')
   console.log(id,fit,'mask',await canvas.getAttribute('data-mask'),'insert',await canvas.getAttribute('data-insert'))
   assert(fit.includes(mobile?'2D':'3D'))
   const capture=()=>canvas.evaluate(c=>c.toDataURL())
   const auto=await capture()
   const choice=p.getByLabel('领口内搭')
   await choice.selectOption('off')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas').dataset.insert==='0')
   const off=await capture()
   await grab(id+'原衣.png','保存画面')
   for(const [mode,title] of [['ivory','象牙白'],['auto','同色']]){
    await choice.selectOption(mode)
    await p.waitForFunction(([prior])=>Number(document.querySelector('.motionFrame canvas').dataset.insert)>0&&document.querySelector('.motionFrame canvas').toDataURL()!==prior,[off],{timeout:10000})
    if(mode==='auto')await p.waitForFunction(raw=>document.querySelector('.motionFrame canvas').toDataURL()===raw,auto,{timeout:12000})
    const pixels=await canvas.evaluate(async(c,raw)=>{
     const image=new Image();image.src=raw;await image.decode()
     const g=document.createElement('canvas');g.width=c.width;g.height=c.height
     const ctx=g.getContext('2d');ctx.drawImage(image,0,0)
     const a=ctx.getImageData(0,0,c.width,c.height).data,b=c.getContext('2d').getImageData(0,0,c.width,c.height).data
     let count=0,x0=c.width,y0=c.height,x1=0,y1=0
     for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>6){
      const x=i/4%c.width,y=Math.floor(i/4/c.width)
      count++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
     }
     return {count,x0,y0,x1,y1}
    },off)
    console.log(id,title,pixels)
    assert(pixels.count>400&&pixels.y0>150&&pixels.y1<330&&pixels.x0>290&&pixels.x1<478)
    await grab(id+title+'.png','保存画面')
   }
   await choice.selectOption('off')
   await p.waitForFunction(raw=>document.querySelector('.motionFrame canvas').toDataURL()===raw,off)
   if(mobile)assert(await p.locator('.motionRoom').evaluate(r=>r.scrollWidth<=r.clientWidth+1))
   console.log(id,'reversible, same frame')
   await choice.selectOption('ivory')
   await p.locator('.motionRoom').getByLabel('同款耳坠').selectOption({index:1})
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas').dataset.ears==='2')
   await p.locator('.motionRoom').getByLabel('耳坠大小').fill('156')
   await p.waitForTimeout(600)
   await grab(id+'衣饰.png','保存画面')
   assert(Number(await canvas.getAttribute('data-insert'))>0)
   console.log(id,'inset + 2 earrings')
  }
  }catch(e){
   console.error((await p.locator('body').innerText()).slice(-580))
   await p.screenshot({path:'.studio3/agent-fit/27-failure.png'});throw e
  }finally{await p.close()}
 }
 assert.deepEqual(issues,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
