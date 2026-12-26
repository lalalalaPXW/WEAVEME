import {it,expect} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {plan,lookup,compose} from '../src/studio/assistantRules'
import type {Batch} from '../src/contracts'
const p=fresh(),pin=object('brooch','胸针','front0',4)
p.parts.push(pin)
const edits=(color:string):Batch['operations']=>[{type:'edit',target:pin.id,patch:{color}}]
const batch=(operations:Batch['operations'])=>({id:uid(),baseRevision:p.revision,projectId:p.id,operations})
it('previews and undoes three changes together',()=>{
 const e=new DesignEngine(p),b=batch(plan('改成 #334455，向右移5%，逆时针旋转15度',pin,edits))
 const after=e.preview(b).parts.at(-1)!
 expect(after.color).toBe('#334455')
 expect(after.rotationDeg).toBe(-15)
 expect(after.anchorXY[0]).toBeCloseTo(.695)
 expect(e.getSnapshot()).toEqual(p)
 e.execute(b)
 expect(e.getSnapshot().parts.at(-1)).toEqual(after)
 e.undo()
 expect(e.getSnapshot().parts).toEqual(p.parts)
 expect(e.canUndo).toBe(false)
})
it('rejects ambiguous and partial commands',()=>{
 for(const s of ['改成 #123456，删除','向左移99%','改成 #123456，改成 #654321','向上移动','旋转5度？'])expect(()=>plan(s,pin,edits)).toThrow()
 expect(()=>plan('向右移5%',{...pin,locked:true},edits)).toThrow()
})
it('rejects stale proposals and locked sleeve groups',()=>{
 const e=new DesignEngine(p),b=batch(plan('改成 #334455',p.parts[0],color=>p.parts.slice(0,3).map(t=>({type:'edit',target:t.id,patch:{color}}))))
 e.preview(b)
 e.execute(batch([{type:'lock',target:'zone2',locked:true}]))
 const locked=e.getSnapshot()
 expect(()=>e.execute(b)).toThrow()
 expect(()=>e.preview({...b,baseRevision:locked.revision})).toThrow()
 expect(e.getSnapshot()).toEqual(locked)
})
it('uses only matching local entries',()=>{
 expect(lookup('如何抠图？')[0][0]).toBe('透明印花')
 expect(lookup('明年流行什么')).toEqual([])
})
it('groups explicit operations and rejects conflicting or ambiguous requests',()=>{
 const p=fresh(),leaf=object('print','图案','front0',4),pin=object('brooch','胸针','front0',5)
 p.parts.push(leaf,pin)
 const e=new DesignEngine(p)
 const operations=compose('衣身颜色别动，图案缩小两成，@胸针 移到右胸。',p.parts,'zone0')
 e.execute({id:uid(),projectId:p.id,baseRevision:0,operations},0)
 const result=e.getSnapshot()
 expect(result.parts[4].sizeXY[0]).toBeCloseTo(.256)
 expect(result.parts[5].anchorXY[0]).toBeLessThan(.5)
 expect(result.parts[0]).toEqual(p.parts[0])
 e.undo();expect(e.getSnapshot().parts).toEqual(p.parts)
 expect(()=>compose('图案别动，图案放大10%',p.parts,'zone0')).toThrow()
 expect(()=>compose('胸针移到左胸',[...p.parts,{...pin,id:uid()}],'zone0')).toThrow()
})
