import {expect,it} from 'vitest'
import {drapeSolver,panelNet} from '../src/modules/surface'
import {fresh,pattern,cuts} from '../src/modules/garments'
import {draftTemplate} from '../src/studio/drafting'
import {DesignEngine} from '../src/modules/design-engine'
import type {Batch} from '../src/contracts'

function project(){
 const p=fresh()
 p.template=draftTemplate(p.template,[[[.16,.1],[.44,.1],[.44,.79],[.12,.79]],[[.54,.11],[.88,.11],[.86,.85],[.54,.85]]])
 p.template.stitches=[[[0,1],[1,3]]]
 return p
}
it('triangulates all garments with matching sleeve samples',()=>{
 for(let i=0;i<cuts.length;i++){
  const net=panelNet(pattern(i))
  expect(net.tri.length).toBeGreaterThan(60)
  expect(net.pins.size).toBe(2)
  expect(net.seams.length>0).toBe(![2,8,9].includes(i))
 }
})
it('closes mismatched seams without resizing the paper pattern',()=>{
 const p=project(),before=structuredClone(p)
 const {net,position:x,advance,reset,hold,release}=drapeSolver(p.template)
 const orig=x.slice()
 function gap(){return net.seams.reduce((sum,[i,j])=>sum+Math.hypot(x[i*3]-x[j*3],x[i*3+1]-x[j*3+1],x[i*3+2]-x[j*3+2]),0)/net.seams.length}
 expect(gap()).toBeGreaterThan(.09)
 expect(net.edges[0][1]).toHaveLength(net.edges[1][3].length)
 for(let i=0;i<30;i++)advance(1/60,'中厚',.2,true)
 expect(gap()).toBeLessThan(.002)
 expect(x.every(Number.isFinite)).toBe(true)
 const k=net.edges[0][2][2]
 hold(k,.07,.01,.22);advance(1/30,'中厚',1,false)
 expect(x[3*k+2]).toBeCloseTo(.22)
 release();advance(1/30,'中厚',0,false)
 expect(x[3*k+2]).not.toBeCloseTo(.22)
 for(const i of net.pins)expect(x.slice(3*i,3*i+3)).toEqual(orig.slice(3*i,3*i+3))
 reset()
 expect(x).toEqual(orig)
 expect(p).toEqual(before)
})
it('rejects duplicate stitching, nonexistent edges and topology changes under locks',()=>{
 const p=project(),e=new DesignEngine(p)
 const b:Batch={id:'sew',baseRevision:p.revision,projectId:p.id,operations:[{type:'template',template:{...p.template,stitches:[[[0,1],[1,3]],[[0,1],[1,1]]]}}]}
 expect(()=>e.preview(b)).toThrow(/缝边/)
 expect(()=>e.preview({...b,operations:[{type:'template',template:{...p.template,stitches:[[[0,1],[1,8]]]}}]})).toThrow()
 expect(()=>e.preview({...b,operations:[{type:'template',template:{...p.template,stitches:[[[0,0],[1,3]]]}}]})).toThrow(/长度差/)
 expect(()=>e.preview({...b,operations:[{type:'lock',target:'zone0',locked:true},{type:'template',template:{...p.template,stitches:[]}}]})).toThrow(/锁定/)
})
