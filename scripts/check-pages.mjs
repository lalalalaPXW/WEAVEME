// A static release must expose the studio at the project URL, including on a subpath.
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
const local=process.argv.includes('--local')
const out=local?'dist':'docs'
const read=name=>readFileSync(resolve(out,name),'utf8')
const html=read('index.html')
assert.ok(html.includes('<title>WEAVEME · 设计工作室</title>'),'The project root must open the design studio')
assert.ok(!html.includes('class="demoBoot"'))
assert.ok(html.includes('weaveStudy')&&html.includes('play.html'))
for(const page of ['index.html','play.html']){
 const refs=[...read(page).matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1]).filter(v=>!v.startsWith('data:'))
 assert.ok(refs.some(v=>v.endsWith('.js')))
 for(const v of refs)assert.ok(v.startsWith('./')&&existsSync(resolve(out,v)),page+' '+v)
}
for(const file of ['studio.hdr','assets/collection.json','notices/GarmentCode-LICENSE.txt','.nojekyll','pose','depth','photos/pet.png','photos/shawl.png',...Array.from({length:8},(_,i)=>'photos/'+i+'.png')])
 assert.ok(existsSync(resolve(out,file)),file)
assert.ok(read('play.html').includes('class="demoBoot"'))
console.log('Studio entry, guest compatibility, gallery, study and browser assets verified')

for(const id of ['pet','wear','life0','life1','life2','fix0','fix1','fix2',0,1,2,3,4,5,6,7])assert.deepEqual(readFileSync(out+'/photos/'+id+'.png'),readFileSync('public/photos/'+id+'.png'))
const entry=read(html.match(/src="\.\/(assets\/index-[\w-]+\.js)"/)[1])
const studio=entry.match(/["'](?:\.\/|assets\/)(main-[\w-]+\.js)["']/)
assert.ok(studio,'editor should load independently of the home')
assert.ok(entry.length<500000&&!html.includes('modulepreload'),'keep the home independent of heavy assets')
const app=entry+read('assets/'+studio[1])
assert.ok(!app.includes('DASHSCOPE_API_KEY')&&!app.includes('dashscope.aliyuncs.com'),'provider credentials and URL belong to the server')
assert.ok(html.includes('window.weaveCover="data:image/webp;base64,'))
for(const id of ['pet','life0','life1','life2','fix0','fix1','fix2',0,1,2,3,4,5,6,7]){
 const bytes=readFileSync(out+'/previews/'+id+'.webp')
 assert.equal(bytes.toString('ascii',8,12),'WEBP')
 assert.ok(bytes.length<500000,'preview too large: '+id)
}
for(const label of ['小梭的动作','整套样片试穿','下载 Blender 场景 GLB','手动立裁',local?'模型操作':'设计工具','灵感选集'])
 assert.ok(app.includes(label),'Missing '+label)
assert.equal(app.includes('推理来源'),local,'model controls must match the selected runtime')
assert.equal(app.includes('http://127.0.0.1:7834/'),local,'only the local studio may call the local service')
if(local)for(const label of ['渲染当前作品','本机生成','浏览器规则','http://127.0.0.1:7834/'])assert.ok(app.includes(label),'Missing '+label)
console.log('Original companion and full studio verified')
