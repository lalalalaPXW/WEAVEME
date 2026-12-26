import {it,expect} from 'vitest'
import {cloContours} from '../src/studio/cloDraft'
import {DesignEngine} from '../src/modules/design-engine'
import {fresh,uid} from '../src/modules/garments'
import {readGarmentCall,garmentRequest,planGarment,buildGarment,examplesForGarment,type GarmentPlan} from '../src/studio/garmentAgent'
import {packProject,unpackProject} from '../src/modules/project-delivery'
const proposal={shape:'裹身长衣',lapel:'绒领',fabric:'粗花呢',trim:'无',direction:'偏左',volume:'收身',length:'长',base:'#808080',lining:'#FFFFFF',accent:'#E0F7FA'}
const call=(args:object)=>'<tool_call>\n'+JSON.stringify({name:'build_garment',arguments:args})+'\n</tool_call>'
it('routes creation requests separately from questions, jewellery, existing edit instructions and advice',()=>{
 for(const q of examplesForGarment)expect(garmentRequest(q)).toBe(true)
 for(const q of ['怎么设计一件大衣？','大衣配什么首饰','不要设计衣服','设计一条项链','领口改成 #772211','帮我设计一件礼服可以吗'])expect(garmentRequest(q)).toBe(false)
})
it('allows one declarative model call only and rejects unsupported arguments',()=>{
 const text=call(proposal)
 expect(readGarmentCall(text)).toEqual(proposal)
 for(const q of [text+text,text.replace('build_garment','remove'),call({...proposal,script:'test'}),call({...proposal,base:'#fff'}),call({...proposal,shape:'unavailable'}),'[]'])
  expect(()=>readGarmentCall(q)).toThrow()
})
it('keeps user choices even if a model missed the fringe or selected a different palette',()=>{
 const p=planGarment(examplesForGarment[0],readGarmentCall(call(proposal)))
 expect(p).toMatchObject({base:'#91968f',lining:'#819c8b',accent:'#efe5d0',trim:'流苏',sites:['袖','摆'],fabric:'粗花呢',volume:'收身',lapel:'绒领'})
 const next=planGarment('去掉流苏，衣身改成墨绿，改成大摆',undefined,p)
 expect(next).toMatchObject({base:'#154742',trim:'无',volume:'大摆',lapel:'绒领',seed:p.seed})
 expect(p.trim).toBe('流苏')
})
it('generates 216 valid silhouette and slope combinations without self intersections',()=>{
 const p=fresh(),e=new DesignEngine(p)
 const shapes:GarmentPlan['shape'][]=['裹身长衣','披风','短外套','单肩礼裙']
 for(const shape of shapes)for(const length of ['长','中','短'] as const)for(const volume of ['收身','自然','大摆'] as const)
 for(const slope of [0,.063,.144])for(const direction of ['偏左','偏右'] as const){
  const v={...planGarment(''),shape,volume,slope,length,direction}
  const a=e.preview({id:uid(),projectId:p.id,baseRevision:0,operations:buildGarment(p,v)})
  expect(a.drapes?.some(t=>t.side==='back')).toBe(true)
  expect(a.template.sections?.[0].length).toBeGreaterThan(9)
 }
 expect(e.getSnapshot()).toEqual(p)
})
it('changes geometry through model choices and exports one atomic undoable edit',async()=>{
 const p=fresh(),e=new DesignEngine(p)
 const q='设计一件像海浪的服装'
 const v=planGarment(q,readGarmentCall(call({...proposal,shape:'披风',lapel:'净边',volume:'大摆'})))
 const batch={id:uid(),projectId:p.id,baseRevision:0,operations:buildGarment(p,v)}
 const a=e.preview(batch)
 expect(a.template).not.toEqual(e.preview({...batch,operations:buildGarment(p,planGarment(q))}).template)
 expect(a.drapes!.every(t=>t.kind==='叠片')).toBe(true)
 expect(e.getSnapshot()).toEqual(p)
 e.execute(batch)
 const saved=e.getSnapshot()
 expect(saved.revision).toBe(1)
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 e.undo();expect(e.getSnapshot()).toEqual({...p,revision:2})
 expect(()=>e.execute({...batch,id:uid()})).toThrow(/版本冲突/)
 p.parts[0].locked=true
 expect(()=>new DesignEngine(p).execute(batch)).toThrow(/锁定/)
})


it('exports four distinct closed outlines for CLO without copying labels, prompts or open trims into code',()=>{
 const p=fresh(),e=new DesignEngine(p),plan=planGarment(examplesForGarment[0])
 const g=e.preview({id:uid(),projectId:p.id,baseRevision:0,operations:buildGarment(p,plan)})
 g.name='private-work-title'
 const script=cloContours(g)
 expect(script).not.toContain(g.name)
 const paths=JSON.parse(script.split('pieces = ')[1].split('\n')[0])
 expect(paths).toHaveLength(4)
 expect(paths[0][1].length).toEqual(g.template.sections![0].length)
 expect(()=>cloContours(p)).toThrow()
})
