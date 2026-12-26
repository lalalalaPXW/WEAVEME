// Retain the palette entry and its shared runtime assets, then publish the studio at /.
import './build-demo.mjs'
import {build} from 'vite'
import sharp from 'sharp'
import {copyFile,mkdir,readFile,rename} from 'node:fs/promises'
const local=process.argv.includes('--local')
const out=local?'dist':'docs'
await rename(out+'/index.html',out+'/play.html')
await mkdir(out+'/photos',{recursive:true})
// Match the original application gallery. Only package the built-in assets.
for(let i=0;i<8;i++)await copyFile('public/photos/'+i+'.png',out+'/photos/'+i+'.png')
for(const key of ['pet','life0','life1','life2','fix0','fix1','fix2','wear'])await copyFile('public/photos/'+key+'.png',out+'/photos/'+key+'.png')
await copyFile('deliverables/雾织套装/雾织披肩.png',out+'/photos/shawl.png')
const study={src:'./photos/shawl.png',plan:JSON.parse(await readFile('deliverables/雾织套装/立裁参数.json','utf8'))}
// Keep the original PNGs for editing and export. Only the landing page uses WebP.
await mkdir(out+'/previews',{recursive:true})
for(const id of [0,1,2,3,4,5,6,7,'pet','life0','life1','life2','fix0','fix1','fix2']){
 const image=sharp('public/photos/'+id+'.png')
 const book=String(id).startsWith('life')
 if(id!=='pet')image.resize({width:book?1264:typeof id==='number'?1024:368,withoutEnlargement:true})
 await image.webp({quality:book?77:id==='pet'?93:86}).toFile(out+'/previews/'+id+'.webp')
}
const cover=await sharp('public/photos/0.png').resize({width:360}).webp({quality:78}).toBuffer()
const shuttle=await sharp('public/photos/pet.png').resize({width:192}).webp({quality:88}).toBuffer()
const boot='<script>window.weaveShuttle="data:image/webp;base64,'+shuttle.toString('base64')+'";window.weaveCover="data:image/webp;base64,'+cover.toString('base64')+'";if(/^#play\\/(tee|dress|ring)\\/[0-9a-f]{6}-[0-9a-f]{6}-[0-9a-f]{6}$/i.test(location.hash))location.replace("./play.html"+location.hash);window.weaveStudy='+JSON.stringify(study).replaceAll('<','\\u003c')+'</script>'
const loading='<div id="studioBoot" role="status" style="min-height:100svh;display:grid;place-content:center;text-align:center;gap:18px;font:16px system-ui,sans-serif;color:#244338;background:#f6f4ed"><strong style="font:32px Georgia,serif;letter-spacing:.12em">WEAVEME</strong><span>正在载入织我设计工作室…</span><progress aria-label="工作室载入中" style="justify-self:center;accent-color:#244338"></progress><noscript>请启用 JavaScript 后重新打开。</noscript></div>'
await build({
 mode:local?'studio':'production',base:'./',publicDir:false,
 define:{'import.meta.env.VITE_STATIC':JSON.stringify(!local)},
 build:{outDir:out,emptyOutDir:false,rollupOptions:{output:{manualChunks(id){
  if(id.endsWith('/vendor/jewelry.json'))return 'jewelry'
  if(id.includes('/node_modules/three/'))return 'three'
 }}}},
 plugins:[{name:'studio-pages',enforce:'pre',
  transform(code,id){
   if(/\/src\/studio\/(Examples|LookWall)\.tsx$/.test(id.replaceAll('\\','/')))
    return code.replaceAll('?url&inline','?url')
  },
  transformIndexHtml:{order:'pre',handler(html){
   return html.replace('/src/main.tsx','/src/pages.tsx')
  }}
 },{name:'studio-preload',
  transformIndexHtml(html){
   return html.replace('<head>','<head><link rel="preload" as="image" fetchpriority="high" href="./previews/0.webp"><link rel="preload" as="image" href="./previews/pet.webp">').replace('</head>',()=>boot+'</head>').replace('<div id="root"></div>','<div id="root">'+loading+'</div>')
  }
 }]
})
await import('./check-pages.mjs')
