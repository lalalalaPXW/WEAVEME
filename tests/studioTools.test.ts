import {expect,it,vi} from 'vitest'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {buildGarment,planGarment} from '../src/studio/garmentAgent'
import {toolOps,toolContext,jewelRequest,requestTool} from '../src/studio/studioTools'
import {couturePlan,type Batch} from '../src/contracts'
import {packet,type SceneSettings} from '../src/studio/sceneSnapshot'

const design={kind:'戒指',metal:'#c4ae7a',gem:'#116348',cut:'水滴',weight:'纤细'}
const edit={metal:design.metal,gem:'#192273',cut:'菱形'}
const create={name:'design_jewel',arguments:design}
const batch=(projectId:string,operations:Batch['operations']):Batch=>({id:uid(),projectId,operations,baseRevision:0})
it('can reopen the exact manual generation parameters without changing old projects',async()=>{
 const p=fresh(),e=new DesignEngine(p)
 expect((await unpackProject(await packProject(p))).project.template.couture).toBeUndefined()
 const plan=planGarment('一件偏右绒领长大衣，腰间流苏')
 const after=e.preview(batch(p.id,buildGarment(p,plan)))
 expect((await unpackProject(await packProject(after))).project.template.couture).toEqual(plan)
 for(const v of [{seed:65536},{drop:-1},{slope:.16},{sites:['腰','腰']},{code:'extra'}])expect(couturePlan.safeParse({...plan,...v}).success).toBe(false)
})
it('isolates the journal for a multi-round jewel, including undo, stale preview and redo',()=>{
 const p=fresh(),e=new DesignEngine(p)
 const first=toolOps(p,'design_jewel','','',create)
 const draft=e.preview(batch(p.id,first.ops))
 const id=first.target
 expect(toolContext(draft,'edit_jewel',id)).toEqual({metal:design.metal,gem:design.gem,cut:'水滴'})
 const next=toolOps(draft,'edit_jewel',id,'',{name:'edit_jewel',arguments:edit})
 const all=batch(p.id,[...first.ops,...next.ops])
 const output=e.preview(all)
 expect(output.parts.at(-1)).toMatchObject({visible:false,id,label:'戒指',jewel:{accent:edit.gem,shape:edit.cut},band:{diameter:17},ringSet:{pairs:4}})
 expect(e.getSnapshot()).toEqual(p)
 e.execute(all)
 expect(e.getSnapshot().revision).toBe(1)
 expect(()=>e.execute({...all,id:uid()})).toThrow()
 e.undo();expect(e.getSnapshot().parts).toEqual(p.parts)
 e.redo();expect(e.getSnapshot().parts).toEqual(output.parts)
 draft.parts.at(-1)!.locked=true
 expect(()=>toolContext(draft,'edit_jewel',id)).toThrow()
})
it('respects explicit stone and retained metal colors when Qwen misses them',()=>{
 const p=fresh(),e=new DesignEngine(p)
 const first=toolOps(p,'design_jewel','','水滴形的翡翠绿主石',create)
 const draft=e.preview(batch(p.id,first.ops))
 expect(draft.parts.at(-1)!.jewel?.accent).toBe('#078360')
 const next=toolOps(draft,'edit_jewel',first.target,'保留金属颜色，改成深蓝色菱形宝石',{name:'edit_jewel',arguments:{...edit,metal:'#CCCCCC',gem:'#078360'}})
 expect(e.preview(batch(p.id,[...first.ops,...next.ops])).parts.at(-1)).toMatchObject({color:design.metal,jewel:{accent:'#162d6b',shape:'菱形'}})
})
it('supports all six jewel types and avoids hijacking questions',()=>{
 const p=fresh(),e=new DesignEngine(p)
 for(const kind of ['戒指','吊坠','胸针','项链','耳钉','耳坠']){
  expect(jewelRequest('设计一个'+kind)).toBe(true)
  expect(jewelRequest('怎么设计'+kind+'？')).toBe(false)
  const r=toolOps(p,'design_jewel','','',{...create,arguments:{...design,kind}})
  expect(e.preview(batch(p.id,r.ops)).parts.at(-1)?.label).toBe(kind)
 }
})
it('rejects calls outside the selected scope, forged fields and bad model ids',async()=>{
 const p=fresh()
 for(const item of [{...create,name:'execute'},[create],{...create,arguments:{...design,path:'x'}},{...create,arguments:{...design,gem:'green'}}]){
  expect(()=>toolOps(p,'design_jewel','','',item)).toThrow()
 }
 expect(()=>toolOps(p,'style_layer','zone0','',create)).toThrow()
 const fetch=vi.spyOn(globalThis,'fetch')
 try{
  for(const id of ['https://example.org','model:cloud','../model',''])await expect(requestTool('ollama',id,'design_jewel',null,'x',new AbortController().signal)).rejects.toThrow()
  expect(fetch).not.toHaveBeenCalled()
 }finally{fetch.mockRestore()}
})
it('only changes the selected drape and preserves paths, order and saved couture parameters',()=>{
 const p=fresh(),e=new DesignEngine(p),plan=planGarment('长衣袖口流苏')
 const start=e.preview(batch(p.id,buildGarment(p,plan)))
 const drapes=start.drapes!,row=drapes.find(d=>d.kind==='流苏')!
 const values={color:'#FFAADD',accent:row.accent,density:'加密',size:'加长'}
 const r=toolOps(start,'style_layer',row.id,'',{name:'style_layer',arguments:values})
 const b={...batch(p.id,r.ops),baseRevision:start.revision}
 const after=new DesignEngine(start).preview(b)
 expect(after.template).toEqual(start.template)
 expect(after.drapes).toEqual(drapes.map(d=>d===row?{...row,density:94,size:row.size*1.25,color:values.color}:d))
 row.visible=false
 expect(()=>toolContext(start,'style_layer',row.id)).toThrow()
})
it('uses the same garment schema with user instruction priority',()=>{
 const p=fresh(),plan=planGarment('长衣')
 const args={shape:plan.shape,fabric:plan.fabric,trim:plan.trim,lapel:plan.lapel,direction:plan.direction,volume:plan.volume,length:plan.length,base:plan.base,lining:plan.lining,accent:plan.accent}
 const r=toolOps(p,'build_garment','','改成无领酒红色披风',{name:'build_garment',arguments:args})
 expect(r.plan).toMatchObject({lapel:'净边',shape:'披风',base:'#721e37'})
 expect(new DesignEngine(p).preview(batch(p.id,r.ops)).template.couture).toEqual(r.plan)
})
it('encodes a bounded local snapshot without filenames or auxiliary project data',async()=>{
 const opts:SceneSettings={size:600,light:'pearl',kind:'jewel',angle:42,bevel:true,thickness:false,transparent:false,exposure:-.5}
 const raw=new Uint8Array([1,2,3,4])
 const data=await packet(raw.buffer,opts).arrayBuffer()
 const n=new DataView(data).getUint32(0,true)
 expect(JSON.parse(new TextDecoder().decode(data.slice(4,4+n)))).toEqual(opts)
 expect(new Uint8Array(data,4+n)).toEqual(raw)
})
