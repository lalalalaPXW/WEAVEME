import {it,expect} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {plan} from '../src/studio/assistantRules'
import {estimate} from '../src/studio/Costs'
import {initialViewport,viewport} from '../src/studio/PreviewViewportStore'

it('rejects a rotated seam crossing atomically and checks the caller revision',()=>{
 const p=fresh(),engine=new DesignEngine(p)
 const t=object('print','图案','front0',6)
 t.anchorXY=[.68,.43];t.sizeXY=[.08,.28];t.rotationDeg=90
 const b={projectId:p.id,id:uid(),baseRevision:0,operations:[
  {type:'edit' as const,target:'zone0',patch:{color:'#334455'}},{type:'add' as const,part:t}]}
 expect(()=>engine.preview(b)).toThrow('接缝')
 expect(()=>engine.execute(b,0)).toThrow('接缝')
 expect(()=>engine.execute(b,1)).toThrow('版本')
 expect(engine.getSnapshot()).toEqual(p)
 expect(engine.canUndo).toBe(false)
})
it('maps wearer left to positive X and isolates branch and viewport changes',()=>{
 const p=fresh(),pin=object('brooch','胸针','front0',5)
 pin.anchorXY=[.4,.4];p.parts.push(pin)
 const engine=new DesignEngine(p),fork=engine.fork()
 fork.execute({id:uid(),projectId:p.id,baseRevision:0,operations:plan('移到左胸',pin,()=>[])},0)
 expect(fork.getSnapshot().parts[4].anchorXY[0]).toBeGreaterThan(.5)
 expect(viewport(initialViewport,{clean:true}).clean).toBe(true)
 expect(initialViewport.clean).toBe(false)
 expect(engine.getSnapshot()).toEqual(p)
 expect(engine.canUndo).toBe(false)
})
it('reports missing prices separately from the known subtotal',()=>{
 const p=fresh()
 expect(estimate(p).subtotal).toBeNull()
 p.costs={fabric:'待确认',process:'待确认',count:3,shirt:12.2,printing:0,pin:0,setup:0}
 expect(estimate(p)).toMatchObject({subtotal:36.6,pending:1})
})
