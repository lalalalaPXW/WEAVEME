// Preserve the original public landing page. The full editor loads on demand
// through its existing Workbench and outfit buttons.
import './build-demo.mjs'
import {copyFile,mkdir} from 'node:fs/promises'
await mkdir('docs/photos',{recursive:true})
for(let i=0;i<8;i++)await copyFile('public/photos/'+i+'.png','docs/photos/'+i+'.png')
await copyFile('deliverables/雾织套装/雾织披肩.png','docs/photos/shawl.png')
await import('./check-pages.mjs')
