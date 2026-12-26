const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const {fileURLToPath}=require('node:url')
const fs=require('node:fs')
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
  const p=await b.newPage()
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort())
  async function check(){
   for(const href of await p.locator('a').evaluateAll(links=>links.map(a=>a.href).filter(h=>h.startsWith('file:'))))assert(fs.existsSync(fileURLToPath(href)),href)
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  }
  for(const width of [390,1440]){
   await p.setViewportSize({width,height:850})
   await p.goto(pathToFileURL('../deliverables/样例目录.html').href)
   const cards=p.locator('a.card[download]'),search=p.getByLabel('搜索工程')
   assert.equal(await cards.count(),317)
   assert.equal(new Set(await cards.evaluateAll(nodes=>nodes.map(n=>n.href))).size,317)
   await p.locator('main img').evaluateAll(imgs=>Promise.all(imgs.map(img=>{img.loading='eager';return img.decode()})))
   await check()
   await p.screenshot({path:'../.studio3/fit25/samples-'+width+'.png'})
   for(const tab of await p.locator('nav button').all()){
    await tab.click()
    assert(await p.locator('a.card:visible').count()>0)
    assert.equal(await tab.getAttribute('aria-pressed'),'true')
   }
   await p.getByRole('button',{name:'衣饰套装'}).click()
   await search.fill('花瓣 摆动')
   assert.equal(await p.locator('a.card:visible').count(),2)
   await search.fill('立体联动 花瓣 摆动')
   const card=p.locator('a.card:visible')
   assert.equal(await card.count(),1)
   assert.equal(await card.getAttribute('download'),'花瓣长衣.weaveme')
   const [file]=await Promise.all([p.waitForEvent('download'),card.click()])
   assert(fs.readFileSync(await file.path()).equals(fs.readFileSync('../deliverables/立体联动/花瓣长衣.weaveme')))
   await search.fill('no-such-archive')
   await p.getByRole('button',{name:'清除筛选'}).click()
   assert.equal(await card.count(),317)
   await search.fill('FreeSewing')
   assert(await card.count()>=90)
   await check()
   await search.fill('自绘 跟随')
   assert.equal(await card.count(),1)
   await search.fill('同桥 垂链')
   assert.equal(await card.count(),2)
   await search.fill('雾织套装')
   assert.equal(await card.count(),2)
   await search.fill('混纱穗 双侧披肩 垂链')
   assert.equal(await card.getAttribute('download'),'雾织披肩.weaveme')
   await search.fill('混纱穗 右侧披肩')
   assert.equal(await card.getAttribute('download'),'绛穗右披.weaveme')
   await search.fill('保留改稿')
   assert.equal(await card.count(),2)
   await search.fill('分侧流苏')
   assert.equal(await card.count(),3)
   await search.fill('右肩 左袖口')
   assert.equal(await card.getAttribute('download'),'卷穗长衣.weaveme')
   await search.fill('终点挂接')
   assert.equal(await card.getAttribute('download'),'原位耳坠.weaveme')
   await search.fill('改款与浮雕')
   assert.equal(await card.count(),3)
   await search.fill('织纹实测')
   assert.equal(await card.count(),3)
   await p.goto(pathToFileURL('../打开织我.html').href)
   await check()
   await p.locator('#display').evaluate(im=>im.decode())
   await p.screenshot({path:'../.studio3/agent-fit/loom/launch-'+width+'.png'})
   const tabs=p.locator('nav button')
   assert.equal(await tabs.count(),10)
   for(const tab of await tabs.all()){
    await tab.click()
    assert.equal(await tab.getAttribute('aria-pressed'),'true')
    const src=await tab.getAttribute('data-src')
    assert.equal(await p.locator('#display').getAttribute('src'),src)
    await p.locator('#display').evaluate(im=>im.decode())
    await check()
   }
   await p.goto(pathToFileURL('../deliverables/保留改稿/查看对比.html').href)
   for(const w of (width===390?[320,390]:[768,900,1024,1280,1920,1440])){
    await p.setViewportSize({width:w,height:850})
    const lines=await p.locator('h1').evaluate(e=>Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight)))
    assert.equal(lines,1)
    await check()
   }
   for(const name of ['花领斜摆','冰蓝双袖']){
    await p.getByRole('button',{name,exact:true}).click()
    await p.locator('img').evaluateAll(list=>Promise.all(list.map(im=>im.decode())))
    const sizes=await p.locator('img').evaluateAll(ims=>ims.map(im=>[im.naturalWidth,im.naturalHeight]))
    assert.deepEqual(sizes[0],sizes[1])
    assert.equal(await p.locator('#download').getAttribute('href'),name+'.weaveme')
    assert.equal(await p.locator('#right').getAttribute('src'),name+'.png')
    await p.getByLabel('左右对照分界').fill('51')
    assert.equal(await p.locator('#photo').evaluate(el=>el.style.getPropertyValue('--edge')),'51%')
    await check()
   }
   await p.screenshot({path:'../.studio3/agent-fit/revise/gallery-'+width+'.png',fullPage:true})
   await p.goto(pathToFileURL('../deliverables/分侧流苏/查看实测.html').href)
   await p.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())))
   assert.equal(await p.locator('a[href$=".weaveme"]').count(),3)
   assert.equal(await p.locator('img').count(),5)
   await check()
   await p.screenshot({path:'../.studio3/agent-fit/split-pin/gallery-'+width+'.png'})
   for(const [directory,expected] of [['上装试穿',4],['试穿对照',8],['改款与浮雕',9]]){
   await p.goto(pathToFileURL('../deliverables/'+directory+'/查看实测.html').href)
   const scenes=p.locator('nav button')
   assert.equal(await scenes.count(),expected)
   const shotsHD=new Set()
   for(const scene of await scenes.all()){
    await scene.click()
    await p.locator('img').evaluateAll(list=>Promise.all(list.map(im=>im.decode())))
    const pair=await p.evaluate(()=>{
     const a=document.querySelector('#left'),b=document.querySelector('#right')
     return [a.src,b.src,a.naturalWidth,a.naturalHeight,b.naturalWidth,b.naturalHeight,document.querySelector('#before').href,document.querySelector('#after').href]
    })
    assert.notEqual(pair[0],pair[1])
    assert.deepEqual(pair.slice(2,4),pair.slice(4,6))
    assert.deepEqual(pair.slice(0,2),pair.slice(-2))
    shotsHD.add(pair[0]+'|'+pair[1])
    await p.getByLabel('左右对照分界').fill('67')
    assert.equal(await p.locator('#photo').evaluate(el=>el.style.getPropertyValue('--edge')),'67%')
    await check()
   }
   assert.equal(shotsHD.size,expected)
   await scenes.first().click()
   await p.screenshot({path:'../.studio3/agent-fit/oot-check/compare-'+directory+width+'.png',fullPage:true})
   }
   await p.goto(pathToFileURL('../deliverables/织纹实测/查看实测.html').href)
   await p.locator('img').evaluateAll(images=>Promise.all(images.map(im=>im.decode())))
   await check()
   for(const label of ['原袖','分袖']){
    await p.getByRole('button',{name:label,exact:true}).click()
    assert((await p.locator('#look').getAttribute('src')).includes(label))
   }
   assert.equal(await p.locator('a[href$=".weaveme"]').count(),3)
   await p.goto(pathToFileURL('../deliverables/短片回看/查看实测.html').href)
   for(const [i,clip] of ['桌面','窄屏'].entries()){
    await p.locator('.tabs button').nth(i).click()
    await p.waitForFunction(()=>document.querySelector('video').readyState>=2)
    const size=await p.locator('video').evaluate(v=>[v.videoWidth,v.videoHeight])
    assert.deepEqual(size,[384,480])
    for(const [id,ext] of [['clip','webm'],['frames','zip']]){
     const link=await p.locator('#'+id).evaluate(a=>a.href)
     assert.equal(fileURLToPath(link),require('node:path').resolve('../deliverables/短片回看/'+clip+'试穿.'+ext))
    }
    await check()
   }
   await p.locator('summary').click()
   await check()
   await p.screenshot({path:'../.studio3/agent-fit/clip-'+width+'.png',fullPage:true})
   await p.goto(pathToFileURL('../deliverables/动态防穿/查看实测.html').href)
   const contactImages=new Set()
   for(const tab of await p.locator('button[data-file]').all()){
    await tab.click()
    await p.locator('#shot').evaluate(img=>img.decode())
    contactImages.add(await p.locator('#shot').getAttribute('src'))
    await check()
   }
   assert(contactImages.size>=10)
   await p.locator('button[data-file]').first().click()
   await p.locator('#shot').evaluate(img=>img.decode())
   await p.evaluate(()=>scrollTo(0,0))
   await p.screenshot({path:'../.studio3/agent-fit/cross-'+width+'.png',fullPage:true})
   await p.goto(pathToFileURL('../deliverables/随边改款/查看实测.html').href)
   assert.equal(await p.locator('nav button').count(),4)
   const followShots=new Set()
   for(const page of await p.locator('nav button').all()){
    await page.click()
    for(const tab of await p.locator('.switch button').all()){
     await tab.click()
     await p.locator('#shot').evaluate(img=>img.decode())
     followShots.add(await p.locator('#shot').getAttribute('src'))
     assert.equal(await p.locator('#full').getAttribute('href'),await p.locator('#shot').evaluate(img=>img.src))
     if(await p.locator('#compare').isVisible()){
      await p.locator('#before').evaluate(img=>img.decode())
      for(const stop of [0,52,100])await p.getByLabel('左侧原衣占比').fill(String(stop))
     }
     await check()
    }
   }
   assert.equal(followShots.size,18)
   await p.locator('nav button').first().click()
   await p.locator('#shot').evaluate(img=>img.decode())
   await p.evaluate(()=>scrollTo(0,0))
   await p.screenshot({path:'../.studio3/agent-fit/follow-'+width+'.png',fullPage:true})
   await p.goto(pathToFileURL('../deliverables/立体联动/查看实测.html').href)
   assert.equal(await p.locator('nav button').count(),5)
   const linked=new Set()
   for(const page of await p.locator('nav button').all()){
    await page.click()
    for(const tab of await p.locator('.buttons button').all()){
     await tab.click()
     const slider=p.locator('#slider input')
     if(await slider.isVisible()){
      await p.locator('#base').evaluate(img=>img.decode())
      for(const n of [0,48,100])await slider.fill(String(n))
     }
     await p.locator('#shot').evaluate(img=>img.decode())
     const url=await p.locator('#shot').getAttribute('src')
     assert.equal(url,await p.locator('#full').getAttribute('href'))
     linked.add(url)
     await check()
    }
   }
   assert.equal(linked.size,16)
   await p.locator('nav button').first().click()
   await p.locator('#shot').evaluate(img=>img.decode())
   await p.evaluate(()=>scrollTo(0,0))
   await p.screenshot({path:'../.studio3/fit25/linked-'+width+'.png',fullPage:true})
   await p.goto(pathToFileURL('../deliverables/联合创作/查看实测.html').href)
   assert.equal(await p.locator('nav button').count(),5)
   await p.locator('#shot').evaluate(img=>img.decode())
   await p.screenshot({path:'../.studio3/fit25/gallery'+width+'.png',fullPage:true})
   for(const page of await p.locator('nav button').all()){
    await page.click()
    for(const tab of await p.locator('.steps button').all()){
     await tab.click()
     const slider=p.locator('#slider input')
     if(await p.locator('#clip').isVisible()){
      const size=await p.locator('#clip').evaluate(async v=>{
       await v.play()
       await new Promise(resolve=>v.requestVideoFrameCallback(resolve))
       v.pause()
       return [v.videoWidth,v.videoHeight]
      })
      assert.deepEqual(size,[384,480])
     }else{
      if(await slider.isVisible()){
       const values=await slider.getAttribute('max')==='100'?[0,44,100]:Array.from({length:24},(_,i)=>i+1)
       for(const n of values){
        await slider.fill(String(n))
        await p.locator('#shot').evaluate(img=>img.decode())
       }
      }
      await p.locator('#shot').evaluate(img=>img.decode())
      assert.equal(await p.locator('#shot').getAttribute('src'),await p.locator('#original').getAttribute('href'))
     }
     await check()
    }
   }
   const styles=await p.locator('#catalog').evaluate(select=>Array.from(select.options,option=>{
    select.value=option.value;select.dispatchEvent(new Event('change'))
    return [document.querySelector('#project').href,document.querySelector('#paper').href]
   }))
   assert.equal(new Set(styles.map(row=>row[0])).size,73)
   for(const file of styles.flat())assert(fs.existsSync(fileURLToPath(file)),file)
   await p.locator('#catalog').selectOption('penelope')
   await p.locator('#rack summary').click()
   await check()
   await p.goto(pathToFileURL('../deliverables/多项迁移/查看实测.html').href)
   assert.equal(await p.locator('nav button').count(),6)
   const recent=new Set()
   for(const item of await p.locator('nav button').all()){
    await item.click()
    for(const tab of await p.locator('#steps button').all()){
     await tab.click()
     const slider=p.locator('#frames input')
     for(let i=1,n=await slider.isVisible()?12:1;i<=n;i++){
      if(n>1)await slider.fill(String(i))
      await p.locator('#shot').evaluate(img=>img.decode())
      const file=await p.locator('#image').getAttribute('href')
      assert.equal(file,await p.locator('#shot').getAttribute('src'))
      recent.add(file)
     }
     await check()
    }
   }
   assert.equal(recent.size,44)
   const catalogue=await p.evaluate(()=>{
    const select=document.querySelector('#catalog')
    return Array.from(select.options,(item,i)=>{
     select.selectedIndex=i;select.dispatchEvent(new Event('change'))
     return [item.value,document.querySelector('#project').getAttribute('href'),document.querySelector('#paper').getAttribute('href')]
    })
   })
   assert.equal(new Set(catalogue.map(x=>x[1])).size,137)
   for(const [value,filename,source] of catalogue){
    assert.equal(filename,value+'.weaveme')
    for(const f of [source,filename])assert(fs.existsSync('../deliverables/多项迁移/'+f),f)
   }
   await p.locator('#catalog').selectOption('GarmentCode/detail5')
   await p.locator('nav button').first().click()
   await p.locator('#shot').evaluate(img=>img.decode())
   await p.evaluate(()=>scrollTo(0,0))
   await p.screenshot({path:'../.studio3/agent-fit/multiple-'+width+'.png',fullPage:true})
   await p.goto(pathToFileURL('../deliverables/随动叠搭/查看实测.html').href)
   assert.equal(await p.locator('nav button').count(),7)
   const saved=new Set()
   for(const button of await p.locator('nav button').all()){
    await button.click()
    for(const file of await p.locator('#downloads a').all())saved.add(await file.getAttribute('href'))
    if(await button.innerText()==='同帧试衣'){
     await p.getByLabel('试穿前后分界').fill('43')
     assert.equal(await p.locator('#stage').evaluate(el=>el.style.getPropertyValue('--split')),'43%')
     await p.locator('#before').evaluate(img=>img.decode())
    }
    for(const view of await p.locator('#tabs button').all()){
     await view.click()
     await p.locator('#after').evaluate(img=>img.decode())
     assert.equal(await p.locator('#raw').getAttribute('href'),await p.locator('#after').getAttribute('src'))
     await check()
    }
   }
   assert.equal(saved.size,16)
   await p.locator('nav button').first().click()
   await p.locator('#after').evaluate(img=>img.decode())
   await p.screenshot({path:'../.studio3/agent-fit/fit-page'+width+'.png'})
   await p.goto(pathToFileURL('../deliverables/试衣精修/查看实测.html').href)
   for(const [name,initial,final] of [['整体效果','edge-off','refined'],['实时衣缘','edge-off','edge-on'],['定格精修','preview','refined'],['衣摆修正','first-pass','refined']]){
    await p.getByRole('button',{name,exact:true}).click()
    await p.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())))
    assert.equal(await p.locator('#before').getAttribute('src'),initial+'.png')
    assert.equal(await p.locator('#after').getAttribute('src'),final+'.png')
    await p.getByLabel('图片分界').fill('62')
    assert.equal(await p.locator('#frame').evaluate(el=>el.style.getPropertyValue('--s')),'62%')
    await check()
   }
   await p.getByRole('button',{name:'整体效果'}).click()
   await p.screenshot({path:'../.studio3/mirror-check/gallery'+width+'.png'})
   await p.goto(pathToFileURL('../deliverables/动态试衣/查看实测.html').href)
   for(const [name,img] of [['两款叠穿','layered'],['手动立裁','couture'],['Blender 网格','blender'],['双款对照','compare'],['商品图','product'],['视频定格','video'],['访客入口','guest'],['二维回退','mobile']]){
    await p.getByRole('button',{name,exact:true}).click()
    await p.locator('#proof').evaluate(img=>img.decode())
    assert.equal(await p.locator('#proof').getAttribute('src'),img+'.png')
    assert.equal(await p.locator('#full').getAttribute('href'),img+'.png')
    await check()
   }
   await p.goto(pathToFileURL('../deliverables/全局创作/查看实测.html').href)
   for(const [name,img] of [['手动立裁','couture-hd'],['手改流苏','blue'],['花瓣礼裙','view'],['戒指回传','ring'],['模型起稿','model'],['追加改石','model-next']]){
    await p.getByRole('button',{name,exact:true}).click()
    await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())))
    assert.equal(await p.locator('#art').getAttribute('src'),img+'.png')
    await check()
   }
   await p.getByRole('button',{name:'手动立裁'}).click()
   await p.screenshot({path:'../.studio3/bench-blender/gallery'+width+'.png'})
   await p.goto(pathToFileURL('../deliverables/一句成衣/查看实测.html').href)
   for(const [name,selector,path] of [['潮汐礼裙','#hero','ocean.png'],['雾灰长衣','#hero','plan.png'],['去流苏、改墨绿、加大摆','#evidence','variant.png'],['重开后改层','#evidence','editable.png'],['访客稿','#evidence','guest.png']]){
    await p.getByRole('button',{name,exact:true}).click()
    await p.locator(selector).evaluate(t=>t.decode())
    assert.equal(await p.locator(selector).getAttribute('src'),path)
    await check()
   }
   await p.goto(pathToFileURL('../deliverables/立体叠搭/查看实测.html').href)
   await check()
   for(const [name,target] of [['借入长衣的绒边','reuse.png'],['手绘原稿','blank.png']]){
    await p.getByRole('button',{name,exact:true}).click()
    assert.equal(await p.locator('#swap').getAttribute('src'),target)
    await p.locator('#swap').evaluate(i=>i.decode())
    assert(await p.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth>0)))
   }
   await p.goto(pathToFileURL('../deliverables/裁片与连接/查看实测.html').href)
   await check()
   assert(await p.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth>0)))
   assert.equal(await p.locator('a[download]').count(),5)
   await p.getByRole('button',{name:'修复前'}).click()
   assert.equal(await p.locator('#compare').getAttribute('src'),'before.png')
   await p.getByRole('button',{name:'修复后',exact:true}).click()
   assert.equal(await p.locator('#compare').getAttribute('src'),'front.png')
   await p.goto(pathToFileURL('../deliverables/开放互通/查看实测.html').href)
   assert.equal(await p.locator('img').count(),13)
   assert(await p.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth>0)))
   await check()
   await p.getByRole('button',{name:'小梭'}).click()
   assert.equal(await p.locator('article:visible').count(),3)
   await p.goto(pathToFileURL('../deliverables/动态细节/查看实测.html').href)
   const examples=new Set(),proofs=new Set(),models=new Set()
   for(const item of await p.locator('#topics button').all()){
    await item.click()
    examples.add(await p.locator('#save').getAttribute('href'))
    for(const link of await p.locator('#extras a').all()){
     const href=await link.getAttribute('href')
     if(href.endsWith('.blend'))models.add(href)
    }
    for(const button of await p.locator('#steps button').all()){
     await button.click()
     await p.locator('#shot').evaluate(img=>img.decode())
     const src=await p.locator('#shot').getAttribute('src')
     assert.equal(await p.locator('#full').getAttribute('href'),src)
     assert.equal(await p.locator('#raw').getAttribute('href'),src)
     proofs.add(src)
     await check()
    }
   }
   assert.equal(examples.size,5)
   assert.equal(proofs.size,24)
   assert.equal(models.size,4)
   await p.locator('#topics button').first().click()
   await p.locator('#shot').evaluate(img=>img.decode())
   await p.evaluate(()=>scrollTo(0,0))
   await p.screenshot({path:'../.studio3/deep/trimmed-'+width+'.png',fullPage:true})
   await p.goto(pathToFileURL('../deliverables/自由裙摆/查看实测.html').href)
   const archive=new Set(),evidence=new Set()
   for(const tab of await p.locator('#topics button').all()){
    await tab.click()
    for(const item of await p.locator('#steps button').all()){
     await item.click()
     await p.locator('#shot').evaluate(img=>img.decode())
     const file=await p.locator('#shot').getAttribute('src')
     assert.equal(await p.locator('#full').getAttribute('href'),file)
     evidence.add(file)
     archive.add(await p.locator('#save').getAttribute('href'))
     await check()
    }
   }
   assert.equal(archive.size,4)
   assert.equal(evidence.size,10)
   await p.locator('#topics button').first().click()
   await p.locator('#shot').evaluate(img=>img.decode())
   await p.screenshot({path:'../.studio3/deep/skirt-gallery'+width+'.png'})
   await p.goto(pathToFileURL('../deliverables/深度复用/查看实测.html').href)
   const names=new Set(),shots=new Set()
   assert.equal(await p.locator('nav button').count(),8)
   for(const tab of await p.locator('nav button').all()){
    await tab.click()
    const file=await p.locator('#project').getAttribute('href')
    assert(file.endsWith('.weaveme'))
    names.add(file)
    for(const step of await p.locator('.tabs button').all()){
     await step.click()
     const src=await p.locator('#preview').getAttribute('src')
     await p.locator('#preview').evaluate(img=>img.decode())
     assert.equal(await p.locator('#full').getAttribute('href'),src)
     assert.equal(await p.locator('#raw').getAttribute('href'),src)
     shots.add(src)
     await check()
    }
   }
   assert.equal(shots.size,19)
   assert.equal(names.size,8)
   await p.locator('nav button').first().click()
   await p.locator('#preview').evaluate(img=>img.decode())
   await p.screenshot({path:'../.studio3/deep/gallery'+width+'.png'})
   await p.locator('summary').click()
   assert.equal(await p.locator('#samples a[download]').count(),8)
   await check()
   await p.goto(pathToFileURL('../deliverables/功能缺口与开源复用审计.html').href)
   for(const [i,count] of [17,17,50,2].entries()){
    await p.locator('nav button').nth(i).click()
    assert.equal(await p.locator('article').count(),count)
    await check()
   }
   await p.locator('input').fill('FitDiT')
   assert.equal(await p.locator('article').count(),1)
  }
  assert.deepEqual(errors,[])
  console.log('Audit, filters, links and gallery passed, desktop and narrow.')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
