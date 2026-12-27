import {build} from 'esbuild'
import {mkdir,copyFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const out='build-server/ai-worker'
const license=await readFile('node_modules/zod/LICENSE','utf8')
await mkdir(out+'/drizzle',{recursive:true})
await build({entryPoints:['server/start-ai.mjs'],bundle:true,platform:'node',format:'esm',
 target:'node24',outfile:'build-server/start-ai.mjs',banner:{js:'/*! Zod\n'+license+'\n*/'}})
await build({entryPoints:['server/ai-worker.mjs'],bundle:true,platform:'browser',format:'esm',
 target:'es2022',minify:true,outfile:out+'/index.js',banner:{js:'/*! Zod\n'+license+'\n*/'}})
await copyFile('server/migrations/0000_assistant_usage.sql',out+'/drizzle/0000_assistant_usage.sql')
const worker=(await import(pathToFileURL(resolve(out,'index.js')))).default
const response=await worker.fetch(new Request('https://service.example/ai/assistant/status'),{})
assert.deepEqual(await response.json(),{enabled:false})
console.log('Standalone AI Worker built, disabled without server configuration.')
