const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1440,height:900}})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message); console.log(e.message.slice(0,120))})
await p.route('**/*',r=>['file:','data:','blob:'].includes(new URL(r.request().url()).protocol)?r.continue():r.abort())
await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
await p.addInitScript(()=>{
 const native=HTMLCanvasElement.prototype.getContext
 HTMLCanvasElement.prototype.getContext=function(t,...params){return /webgl/.test(t)?null:native.call(this,t,...params)}
})
await p.goto(require('node:url').pathToFileURL('../deliverables/WEAVEME-工作室-v5.html').href)
p.setDefaultTimeout(12000)
const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
await click('开始创作')

await p.locator('input[accept=".weaveme"]').setInputFiles('rails-ear.weaveme')
await click('编辑自由结构 · 3 条')
const modal=p.locator('.railBench')
await modal.getByText(/二维编辑/).waitFor()
assert.equal(await modal.locator('.proofSurface [data-ear]').count(),4)
assert.equal(await modal.locator('.proofSurface [data-ear="-22"] path').count(),11)
await modal.getByRole('button',{name:/2 · 链条/}).click()
assert.equal(await modal.getByLabel('链节数').inputValue(),'9')
await modal.getByLabel('链节数').fill('16')
await click('应用自由结构',modal)
assert.equal(await p.locator('#bench [data-ear="-22"] path').count(),18)
await p.screenshot({path:'rails-fallback.png'})
console.log('project reimport & 2D editing passed')
assert.deepEqual(errors,[])
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
