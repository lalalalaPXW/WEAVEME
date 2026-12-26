import {expect,it} from 'vitest'
import {newRail,layout,pattern,braidDefaults,type Rail} from '../src/studio/rails'
import {railSweep,strands} from '../src/studio/railSweep'
import {reverseRail} from '../src/studio/railConnections'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {fresh,object} from '../src/modules/garments'
import {Vector3} from 'three'

const hollow:Rail['section']={outer:[[-1,-1],[1,-.8],[.8,.9],[-1,.4]],hole:[[-.3,-.4],[.2,-.3],[.12,.2],[-.4,.1]]}
function shaped(closed:boolean){
 const a=newRail(closed?'素环':'曲线')
 a.nodes[2][2]+=12
 a.nodes[1][2]-=8
 a.nurbs=a.nodes.map((_,i)=>1+.2*i)
 a.widths=a.nodes.map((_,i)=>i===2?.68:1)
 a.turns=1
 return a
}
function checkSurface(r:Rail){
 const reversed=reverseRail([r],0)[0]
 const [a,b]=[r,reversed].map(s=>railSweep(layout([s])[0]))
 const {steps,size}=a.userData.sweep
 const x=new Vector3(),y=new Vector3()
 let distance=0,error=0
 for(let i=0;i<steps;i++)for(let j=0;j<size;j++){
  const left=i*size+j,right=(r.closed&&!i?0:steps-i)*size+j
  const diff=(key:string)=>x.fromBufferAttribute(a.attributes[key],left).distanceTo(y.fromBufferAttribute(b.attributes[key],right))
  distance=Math.max(distance,diff('position'));error=Math.max(error,diff('normal'))
 }
 a.dispose();b.dispose()
 expect(distance).toBeLessThan(.00002)
 expect(error).toBeLessThan(.001)
}
it.each([true,false])('holds a twisted asymmetric hollow section in place after reversing a spatial path (loop %s)',closed=>{
 checkSurface({...shaped(closed),section:hollow})
})
it.each([true,false])('holds an asymmetric loft and its intermediate rotation after reversal (loop %s)',closed=>{
 const r=shaped(closed)
 r.profile=Array.from({length:16},(_,i)=>.76+i*.03)
 r.endProfile=r.profile.slice().reverse()
 r.loft=[{at:23,turn:69,aspect:.62,gain:1.3,rays:r.profile}]
 checkSurface(r)
})
it('keeps chain link planes and each coloured strand in place',()=>{
 const r=shaped(false);r.braid={...braidDefaults,phase:20,cycles:4}
 const [a,b]=[r,reverseRail([r],0)[0]].map(s=>layout([s])[0])
 const first=strands(a,'#141414'),second=strands(b,'#141414')
 for(const i of [0,1,2])for(const u of [.1,.4,.89]){
  expect(first[i].item.path.getPointAt(u).distanceTo(second[i].item.path.getPointAt(1-u))).toBeLessThan(.0002)
 }
 const x=pattern(a).instances,y=pattern(b).instances.reverse()
 for(const i of [0,1,2])expect(x[i].q.angleTo(y[i].q)).toBeLessThan(.001)
})
it('retains the frame through a save and a second reversal',async()=>{
 const r={...shaped(false),section:hollow}
 const part={...object('brooch','胸针','front0',1),rails:reverseRail([r],0)}
 const p=fresh();p.parts.push(part)
 const restored=(await unpackProject(await packProject(p))).project.parts.at(-1)!.rails!
 expect(restored).toEqual(part.rails)
 expect(reverseRail(restored,0)[0]).toEqual(r)
})


import {cutCorner} from '../src/studio/sectionCorner'
it('constructs tangent arcs, preserves the bore, supports single chamfers, and rejects short edges',()=>{
 const square:Rail['section']={outer:[[-1,-1],[1,-1],[1,1],[-1,1]],hole:hollow.hole}
 const rounded=cutCorner(square,'outer',-1,.2,3)
 expect(rounded.hole).toEqual(square.hole)
 expect(rounded.outer).toHaveLength(16)
 for(const [x,y] of rounded.outer.slice(0,4))expect(Math.hypot(x+.8,y+.8)).toBeCloseTo(.2,8)
 expect(rounded.outer[0][0]).toBeCloseTo(-1)
 expect(rounded.outer[3][1]).toBeCloseTo(-1)
 const cut=cutCorner(rounded,'hole',1,.12,1)
 expect(cut.hole).toHaveLength(5)
 expect(cut.outer).toEqual(rounded.outer)
 expect(square.outer).toHaveLength(4)
 expect(()=>cutCorner(square,'outer',-1,1,3)).toThrow(/太短/)
 expect(()=>cutCorner(rounded,'outer',-1,.08,2)).toThrow(/24/)
 checkSurface({...shaped(false),section:cut})
})
it('keeps a three-point weighted closed path in place',()=>{
 const r=shaped(true)
 r.nodes=r.nodes.slice(0,3);r.nurbs=r.nurbs!.slice(0,3);r.widths=r.widths!.slice(0,3)
 checkSurface({...r,section:hollow})
})
