import {expect,it} from 'vitest'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {draftTemplate,type XY} from '../src/studio/drafting'
import {airActions} from '../src/studio/airActions'
import {cutHem} from '../src/studio/cutHem'
import {fitScreenshot} from '../src/modules/surface'

const ring:XY[]=[[.08,.1],[.92,.1],[.92,.84],[.83,.84],[.83,.34],[.76,.34],[.76,.9],[.24,.9],[.24,.34],[.17,.34],[.17,.84],[.08,.84]]
function photo(outline=ring){
 const p=fresh()
 p.template=draftTemplate(p.template,[outline])
 p.template.photoFit='upper'
 return p
}
it.each(['front','back'])('trims the body of a single photo from %s and preserves both cuffs',side=>{
 const p=photo(),act=airActions(),engine=new DesignEngine(p)
 const events=[.15,.29,.45,.61,.77].map((x,i)=>act([{x,y:.6+x*.1,pinch:1,spread:false,scissors:true,angle:0,gap:1}],i*70,p,side))
 expect(events[1]).toMatchObject({kind:'cut',lo:.24,hi:.76})
 const event=events.at(-1)!
 if(event.kind!=='edit'||!event.final)throw Error('missing cut')
 engine.execute({id:'cut',projectId:p.id,baseRevision:p.revision,operations:event.ops})
 const t=engine.getSnapshot().template
 const edge=t.sections![0]
 expect(edge).toContainEqual([.08,.84]);expect(edge).toContainEqual([.92,.84])
 expect(edge).not.toContainEqual([.24,.9])
 expect(edge.find(([x,y])=>x===.24&&y>.5)?.[1]).toBeCloseTo(side==='front'?.624:.676)
 expect(t.regions[4].outline).toEqual(edge.map(([x,y])=>[1-x,y]))
 engine.undo()
 expect(engine.getSnapshot().template).toEqual(p.template)
})
it('does not stretch the cut top back to the old waist during try-on',()=>{
 const p=photo([[.22,.1],[.78,.1],[.78,.9],[.22,.9]])
 const op=cutHem(p,'front',[.2,.45,.6,.8].map(x=>({x,y:.61})))[0]
 if(op.type!=='template')throw Error()
 const pose=Array.from({length:33},(_,i)=>({x:i%2?.62:.38,y:i<23?.25:.65,visibility:1,z:0}))
 const at=(t:typeof p.template)=>{
  const pt={x:0,y:0,z:0}
  fitScreenshot(pose,900,1000,t)!({x:0,y:0,z:0,u:.5,v:.61,light:1},pt)
  return pt.y
 }
 expect(at(op.template)).toBeCloseTo(at(p.template))
})
it('rejects unsupported panels, incomplete cuts and a lost gesture',()=>{
 const p=photo(),act=airActions()
 const path=[.12,.31,.52].map(x=>({x,y:.66}))
 expect(()=>cutHem(p,'front',path)).toThrow()
 const h={x:.15,y:.66,pinch:1,spread:false,scissors:true,angle:0,gap:.7}
 act([h],1,p,'front')
 expect(act([{...h,x:.25}],420,p,'front')).toMatchObject({kind:'point'})
 p.template.sections!.push(ring)
 expect(()=>cutHem(p,'front',path)).toThrow(/单片/)
})
