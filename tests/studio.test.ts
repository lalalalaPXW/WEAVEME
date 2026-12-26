import {expect,it} from 'vitest'
import {fresh,pattern,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {type Batch} from '../src/contracts'
import {packProject,unpackProject} from '../src/modules/project-delivery'
function setup(){
 const initial=fresh()
 const engine=new DesignEngine(initial)
 const apply=(...operations:Batch['operations'])=>engine.execute({id:uid(),projectId:initial.id,baseRevision:engine.getSnapshot().revision,operations})
 return {engine,apply,initial}
}
it('keeps template, rear artwork, and binary references consistent through delete, undo and export',async()=>{
 const {engine,apply}=setup()
 const asset={id:uid(),source:'demo',usage:'personal' as const,sha256:'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'}
 const part={...object('print','back','back0',5),assetId:asset.id}
 apply({type:'template',template:pattern(1)},{type:'add',asset,part})
 const saved=engine.getSnapshot()
 apply({type:'remove',target:part.id})
 expect(engine.getSnapshot().assets).toHaveLength(0)
 engine.undo()
 const pack=await packProject(engine.getSnapshot(),{[asset.id]:new Uint8Array()})
 const result=await unpackProject(pack)
 expect(result.project).toEqual({...saved,revision:3})
 engine.undo()
 expect(engine.getSnapshot().template.id).toBe('cut0')
 engine.redo()
 expect(engine.getSnapshot().assets).toEqual([asset])
})
it('rejects linked changes, removal and template swap over a locked part',()=>{
 const {engine,apply}=setup()
 apply({type:'lock',target:'zone2',locked:true})
 const state=engine.getSnapshot()
 expect(()=>apply({type:'edit',target:'zone0',patch:{color:'#ffffff'}},{type:'edit',target:'zone2',patch:{color:'#ffffff'}})).toThrow('锁定')
 expect(()=>apply({type:'template',template:pattern(3)})).toThrow('锁定')
 expect(()=>apply({type:'remove',target:'zone2'})).toThrow('锁定')
 expect(engine.getSnapshot()).toEqual(state)
})
