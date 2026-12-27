import {afterEach,expect,it,vi} from 'vitest'
import {publicOrigin} from '../src/contracts/assistant'

const origin='https://ai.weaveme.example'
const signal=new AbortController().signal
afterEach(()=>{
 vi.unstubAllGlobals()
 vi.unstubAllEnvs()
 vi.doUnmock('../src/guest')
 vi.resetModules()
})

async function load(staticSite:boolean,endpoint?:string){
 vi.doMock('../src/guest',()=>({staticSite}))
 vi.stubEnv('VITE_WEAVEME_AI_ORIGIN',endpoint)
 return import('../src/studio/cloudAssistant')
}

it('rejects endpoints with secrets, local destinations, paths and unencrypted transport',()=>{
 for(const input of ['','http://ai.weaveme.example','http://127.0.0.1:7834','https://localhost',
  'https://ai.localhost','https://192.168.1.2','https://[::1]','https://name:pw@ai.weaveme.example',
  origin+'/path',origin+'?token=x',origin+'#x','*'])expect(publicOrigin(input)).toBeUndefined()
 expect(publicOrigin(origin)).toBe(origin)
})

it.each([[false,origin],[true,undefined],[true,'https://localhost']] as const)('does not contact a gateway when disabled (%s, %s)',async(site,url)=>{
 const fetcher=vi.fn()
 vi.stubGlobal('fetch',fetcher)
 const api=await load(site,url)
 expect(api.cloudEndpoint).toBeUndefined()
 expect(await api.cloudReady(signal)).toBe(false)
 await expect(api.cloudRequest('advice','搭配建议',null,signal)).rejects.toThrow('未开启')
 expect(fetcher).not.toHaveBeenCalled()
})

it.each(['http://127.0.0.1:7835','http://127.0.0.1:7840','null'])('restricts the desktop client to its launcher origin (%s)',async source=>{
 vi.stubEnv('MODE','studio')
 vi.stubGlobal('location',{origin:source})
 const api=await load(false,origin)
 expect(api.cloudEndpoint).toBe(source==='http://127.0.0.1:7835'?origin+'/ai/assistant':undefined)
})

it('posts only the requested fields with no ambient credentials and no retries',async()=>{
 const fetcher=vi.fn()
  .mockResolvedValueOnce(Response.json({enabled:true}))
  .mockResolvedValueOnce(Response.json({text:'试试金色'}))
  .mockResolvedValueOnce(new Response('private error text',{status:429}))
 vi.stubGlobal('fetch',fetcher)
 const api=await load(true,origin)
 expect(fetcher).not.toHaveBeenCalled()
 expect(await api.cloudReady(signal)).toBe(true)
 expect(await api.cloudRequest('advice','配色',null,signal)).toBe('试试金色')
 expect(fetcher.mock.calls[1][0]).toBe(origin+'/ai/assistant')
 const init=fetcher.mock.calls[1][1]
 expect(init).toMatchObject({method:'POST',referrerPolicy:'no-referrer',credentials:'omit',redirect:'error',
  headers:{'X-Weaveme-Consent':'bailian-v1','Content-Type':'application/json'}})
 expect(JSON.parse(init.body)).toEqual({name:'advice',question:'配色',current:null})
 await expect(api.cloudRequest('edit_jewel','改蓝',null,signal)).rejects.toThrow('所选对象')
 await expect(api.cloudRequest('design_jewel','戒指',null,signal)).rejects.toThrow('用量上限')
 expect(fetcher).toHaveBeenCalledTimes(3)
})
