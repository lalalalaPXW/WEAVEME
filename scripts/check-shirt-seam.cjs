const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
const b=await chromium.launch({channel:'msedge',args:['--enable-unsafe-swiftshader']})
try{
const p=await b.newPage({viewport:{width:1440,height:900}})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message); console.log(e.message.slice(0,120))})
await p.route('**/*',r=>['file:','data:','blob:'].includes(new URL(r.request().url()).protocol)?r.continue():r.abort())
await p.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw Error('disabled')}})
await p.goto(require('node:url').pathToFileURL('../deliverables/WEAVEME-工作室-v5.html').href)
p.setDefaultTimeout(12000)
const click=(name,where=p)=>where.getByRole('button',{name,exact:true}).first().click()
await click('开始创作')
await click('3D 环视')
const view=p.locator('.orbit'),canvas=view.locator('canvas').first()
await view.getByRole('button',{name:'保存视图',disabled:false}).waitFor()
const shot=async n=>{
 await p.waitForTimeout(530)
 const url=await canvas.evaluate(c=>c.toDataURL())
 fs.writeFileSync((process.argv[2]||'sewn')+'-'+n+'.png',Buffer.from(url.split(',')[1],'base64'))
}
await shot('angle')
for(const side of ['右侧','左侧','正面','背面']){
 await click(side,view)
 await shot(side)
 if(side.endsWith('侧')){
 const holes=await canvas.evaluate(c=>{
 const img=c.getContext('2d').getImageData(0,0,800,800).data
 let n=0
 for(let y=370;y<555;y++)for(let x=371;x<=429;x++)if(img[(y*800+x)*4+3]===0||img[(y*800+x)*4]<120)n++
 return n})
 console.log(side,'dark or missing pixels below cuff',holes)
 if(process.argv[2]!=='old')assert.equal(holes,0)
 }
}
assert.deepEqual(errors,[])
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
