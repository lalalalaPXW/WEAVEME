import {workspace} from './workspace.mjs'
import {mkdirSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'
const folder=resolve(process.env.WEAVEME_DATA||'.workspace-data')
const port=Number(process.env.PORT||7835)
const origin=process.env.WEAVEME_ORIGIN||'http://127.0.0.1:'+port
if(!existsSync('dist/index.html'))throw Error('请先运行 npm run build')
mkdirSync(folder,{recursive:true,mode:0o700})
const server=workspace({file:resolve(folder,'works.sqlite'),origin,invite:process.env.WEAVEME_INVITE})
server.listen(port,'127.0.0.1',()=>console.log('WEAVEME · '+origin+'  /  Ctrl+C to stop'))
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>server.close())
