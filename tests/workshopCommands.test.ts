import {it,expect} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {metalChanges,panelChanges,workshopCommands} from '../src/studio/workshopCommands'

it('previews a swatch and chain edit in one operation and restores both',()=>{
 const p=fresh(),item=object('brooch','项链','front0',8)
 p.parts.push(item)
 const engine=new DesignEngine(p)
 const ops=workshopCommands('第2片换成缎面 经向45° #526780，@项链 链节改成46节，挂坠移到55%，链型改为双环',p,item.id)
 const b={projectId:p.id,id:uid(),baseRevision:p.revision,operations:ops}
 const result=engine.preview(b)
 expect(panelChanges(p,result)[0]).toContain('经向 45°')
 expect(metalChanges(item,result.parts.at(-1)!)).toHaveLength(3)
 expect(engine.getSnapshot().template.panelFabric).toBeUndefined()
 engine.execute(b,p.revision)
 expect(engine.getSnapshot().parts.at(-1)!.chain?.count).toBe(46)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)!.chain).toBeUndefined()
 expect(engine.getSnapshot().template.panelFabric).toBeUndefined()
 expect(()=>workshopCommands('链节改成35节',p,item.id)).toThrow('偶数')
 expect(()=>workshopCommands('第8片改成羊毛呢',p,item.id)).toThrow('找不到')
})
it('preserves local coatings on a photo base change',()=>{
 const p=fresh(),item=object('brooch','手链','front0',8)
 item.photo=true
 item.photoFinish={base:'原照',marks:[{material:'银片',radius:.05,points:[[.5,.5]]}]}
 p.parts.push(item)
 const ops=workshopCommands('整件底材换成拉丝金',p,item.id)
 expect(ops[0]).toMatchObject({type:'edit',patch:{photoFinish:{base:'拉丝金',marks:item.photoFinish.marks}}})
 expect(()=>workshopCommands('链节改成28节',p,item.id)).toThrow('可编辑链节')
})
