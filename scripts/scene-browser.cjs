const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
const {unzipSync,strFromU8}=require('fflate')
module.exports=async (test,out='deliverables/全局创作/')=>{
 fs.mkdirSync(out,{recursive:true});fs.mkdirSync('.studio3/bench-blender',{recursive:true})
 const browser=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage({viewport:{width:1440,height:900}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(['file:','blob:','data:'].includes(u.protocol)||u.origin==='http://127.0.0.1:7834')return r.continue()
  return r.abort()
 })
 await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
 p.setDefaultTimeout(18000)
 const btn=(name,target=p)=>target.getByRole('button',{name,exact:true}).first()
 const click=(name,target)=>btn(name,target).click()
 const rev=async()=>+(await p.locator('header').first().innerText()).match(/修订\s*(\d+)/)[1]
 const load=async file=>{
  await p.reload();await click('开始创作')
  await p.locator('input[accept=".weaveme"]').setInputFiles('deliverables/'+file+'.weaveme')
  await p.waitForTimeout(950)
 }
 const modal=p.locator('.sceneDesk')
 async function download(name,file,where=modal){
  const dl=p.waitForEvent('download')
  await click(name,where)
  await (await dl).saveAs(out+file)
 }
 try{
  await p.goto(require('node:url').pathToFileURL('deliverables/WEAVEME-工作室-v5.html').href)
  await test({p,btn,click,download,rev,load,modal,out,fs,assert,unzipSync,strFromU8,errors})
  assert.deepEqual(errors,[])
 }catch(e){console.error(errors,(await p.locator('body').innerText()).slice(-230));await p.screenshot({path:'.studio3/bench-blender/error.png'});throw e}
 finally{await browser.close()}
}

