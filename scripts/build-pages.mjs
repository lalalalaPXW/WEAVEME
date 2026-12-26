// Retain the palette entry and its shared runtime assets, then publish the studio at /.
import './build-demo.mjs'
import {build} from 'vite'
import {copyFile,mkdir,readFile,rename} from 'node:fs/promises'
await rename('docs/index.html','docs/play.html')
await mkdir('docs/photos',{recursive:true})
// Match the original application gallery. Only package the built-in assets.
for(let i=0;i<8;i++)await copyFile('public/photos/'+i+'.png','docs/photos/'+i+'.png')
for(const key of ['pet','life0','life1','life2','fix0','fix1','fix2','wear'])await copyFile('public/photos/'+key+'.png','docs/photos/'+key+'.png')
await copyFile('deliverables/雾织套装/雾织披肩.png','docs/photos/shawl.png')
const study={src:'./photos/shawl.png',plan:JSON.parse(await readFile('deliverables/雾织套装/立裁参数.json','utf8'))}
const boot='<script>if(/^#play\\/(tee|dress|ring)\\/[0-9a-f]{6}-[0-9a-f]{6}-[0-9a-f]{6}$/i.test(location.hash))location.replace("./play.html"+location.hash);window.weaveStudy='+JSON.stringify(study).replaceAll('<','\\u003c')+'</script>'
const loading='<div id="studioBoot" role="status" style="min-height:100svh;display:grid;place-content:center;text-align:center;gap:18px;font:16px system-ui,sans-serif;color:#244338;background:#f6f4ed"><strong style="font:32px Georgia,serif;letter-spacing:.12em">WEAVEME</strong><span>正在载入织我设计工作室…</span><progress aria-label="工作室载入中" style="justify-self:center;accent-color:#244338"></progress><noscript>请启用 JavaScript 后重新打开。</noscript></div>'
await build({
 mode:'production',base:'./',publicDir:false,
 define:{'import.meta.env.VITE_STATIC':'true'},
 build:{outDir:'docs',emptyOutDir:false,rollupOptions:{output:{manualChunks(id){
  if(id.endsWith('/vendor/jewelry.json'))return 'jewelry'
  if(id.includes('/node_modules/three/'))return 'three'
 }}}},
 plugins:[{name:'studio-pages',enforce:'pre',
  transform(code,id){
   if(/\/src\/studio\/(Examples|LookWall)\.tsx$/.test(id.replaceAll('\\','/')))
    return code.replaceAll('?url&inline','?url')
  },
  transformIndexHtml(html){
   return html.replace('<head>','<head><link rel="preload" as="image" href="./photos/pet.png">').replace('</head>',()=>boot+'</head>').replace('<div id="root"></div>','<div id="root">'+loading+'</div>')
  }
 }]
})
await import('./check-pages.mjs')
