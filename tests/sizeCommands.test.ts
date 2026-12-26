import {it,expect} from 'vitest'
import {fresh,pattern,cuts,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {workshopCommands,panelChanges} from '../src/studio/workshopCommands'
import {sizeExample} from '../src/studio/sizeCommands'

it.each(cuts)('previews and undoes a combined resize and fabric swap for %s',name=>{
 const p=fresh()
 p.template=pattern(cuts.indexOf(name))
 p.template.referenceMm={width:400,height:800,source:'test'}
 const engine=new DesignEngine(p)
 const input=sizeExample(p.template)[0]+'，第1片换成缎面'
 const operations=workshopCommands(input,p,p.parts[0].id)
 expect(operations).toHaveLength(1)
 const b={projectId:p.id,id:uid(),baseRevision:0,operations}
 const after=engine.preview(b)
 expect(panelChanges(p,after)).toHaveLength(4)
 expect(engine.getSnapshot()).toEqual(p)
 const q=p.template.regions[0].outline
 const top=q[2][1]
 for(const region of after.template.regions.filter(r=>r.id.endsWith('0'))){
  expect(region.outline[6][1]).toBeCloseTo(top+.9*(q[6][1]-top))
  expect(region.outline[6][0]-.5).toBeCloseTo(1.08*(q[6][0]-.5))
 }
 engine.execute(b)
 expect(engine.getSnapshot().revision).toBe(1)
 expect(engine.getSnapshot().template.referenceMm).toBeNull()
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
})
it.each(['裤长缩短10%','衣长缩短10厘米','下摆加宽200%','腰宽放宽5%，围宽缩窄3%','腰宽加长2%'])('rejects the full change for %s',bad=>{
 const p=fresh()
 expect(()=>workshopCommands('第1片换成缎面，'+bad,p,p.parts[0].id)).toThrow()
 expect(p.template.panelFabric).toBeUndefined()
})
it('protects photo outlines',()=>{
 const p=fresh()
 p.template.traced=true
 expect(sizeExample(p.template)).toEqual([])
 expect(()=>workshopCommands('衣长缩短10%',p,p.parts[0].id)).toThrow('标准版型')
})
