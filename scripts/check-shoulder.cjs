const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const {pathToFileURL}=require('node:url')
const base='deliverables/织纹实测/'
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
  try{
   const id=mobile?'窄屏':'桌面'
   await load(process.env.WEAVEME_FABRIC?base+'织纹叠领.weaveme':'deliverables/动态防穿/同桥三坠.weaveme')
   await click('动态试衣');await click('试用样片')
   const canvas=p.locator('.motionFrame canvas')
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas')?.dataset.fit)
   const fit=await canvas.getAttribute('data-fit')
   assert(fit.includes(mobile?'2D':'3D'))
   const room=p.locator('.motionRoom')
   await room.getByLabel('同款耳坠').selectOption({index:1})
   await p.waitForFunction(()=>document.querySelector('.motionFrame canvas').dataset.ears==='2')
   await room.getByLabel('耳坠大小').fill('175')
   await p.waitForTimeout(700)

   await room.getByLabel('头发遮住耳坠').check()
   await room.getByText('分袖与领肩',{exact:true}).click()
   const save=async name=>grab(id+name+'.png','保存画面')
   await p.waitForTimeout(800)
   const raw=await canvas.evaluate(c=>c.toDataURL())
   await save('原袖')
   const adjust=async(title,value)=>{
    await room.getByLabel(title,{exact:true}).fill(String(value))
    await p.waitForTimeout(560)
   }
   const difference=async()=>canvas.evaluate(async(c,raw)=>{
    const img=new Image();img.src=raw;await img.decode()
    const t=document.createElement('canvas');t.width=c.width;t.height=c.height
    const ctx=t.getContext('2d');ctx.drawImage(img,0,0)
    const a=ctx.getImageData(0,0,c.width,c.height).data,b=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let left=0,right=0,top=0,skirt=0
    for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>24){
     const x=i/4%c.width,y=Math.floor(i/4/c.width)
     if(y>c.height*.6)skirt++
     else if(y<c.height*.27)top++
     else if(x<c.width*.5)left++
     else right++
    }
    return {left,right,top,skirt}
   },raw)
   await adjust('左袖长',76)
   const first=await difference()
   console.log(id,fit,first)
   assert(first.right>800&&first.right>first.left*3)
   await adjust('右袖长',94)
   await adjust('领口抬高',-4)
   await adjust('肩宽',104)
   await adjust('袖口宽',113)
   const second=await difference()
   console.log(id,'adjusted',second)
   assert(second.left>400&&second.top>500&&second.skirt<800)
   await save('分袖')
   await p.screenshot({path:base+id+'调节.png'})
   if(mobile)assert(await room.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
   await click('复位',room)
   await p.waitForTimeout(1000)
   const reset=await difference()
   console.log(id,'reset',reset)
   assert(Object.values(reset).reduce((a,b)=>a+b,0)<350)
  }catch(e){
   await p.screenshot({path:'.studio3/agent-fit/shoulder-error.png'});throw e
  }finally{await p.close()}
 }
 assert.deepEqual(issues,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
