import {mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {gateway} from './ai-gateway.mjs'

const dir=resolve(process.env.WEAVEME_AI_DATA||'.workspace-data/ai')
mkdirSync(dir,{recursive:true,mode:0o700})
const server=gateway({env:process.env,filename:resolve(dir,'usage.sqlite')})
server.listen(7836,'127.0.0.1',()=>console.log('WEAVEME · http://127.0.0.1:7836/ai/assistant/status'))
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>server.close())
