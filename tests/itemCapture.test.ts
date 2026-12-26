import {traceLoop} from '../src/studio/ChainFit'
import {it,expect} from 'vitest'
import {deskMatte} from '../src/studio/deskMatte'
import {finishMap,moveFinish,type Finish} from '../src/studio/PhotoFinish'
import {chainOf} from '../src/studio/LinkPath'

function image(shift=0,object=false){
 const data=new Uint8ClampedArray(32*32*4)
 for(let i=0;i<32*32;i++){
  const x=i%32,y=i>>5,r=Math.hypot(x-16,y-16)
  const v=object&&r<11&&r>=7?14:90+(i%13)*4+shift
  data.set([v,v+6,v+15,255],4*i)
 }
 return {width:32,height:32,data} as ImageData
}
it('keeps a hollow object and compensates a desk exposure step',()=>{
 const frame=image(23,true)
 frame.data[4*100]=0
 const mask=deskMatte(frame,image(),18)
 expect(mask[100]).toBe(0)
 expect(mask[16*32+16]).toBe(0)
 expect(mask[16*32+25]).toBe(255)
 expect(mask[0]).toBe(0)
 expect(()=>deskMatte(frame,{...frame,width:12},20)).toThrow()
})
it('does not replace photographed bracelets with a generated chain',()=>{
 expect(chainOf({label:'手链',photo:true})).toBeUndefined()
})
it('paints and restores a rounded path in normalized surface coordinates',()=>{
 const f:Finish={base:'银片',marks:[{points:[[.1,.9],[.9,.1]],material:'金属',radius:.05},{points:[[.5,.5]],material:'原照',radius:.04}]}
 const map=finishMap(f,100)
 expect(map[10*100+10]).toBe('银片')
 expect(map[20*100+80]).toBe('金属')
 expect(map[91*100+9]).toBe('金属')
 expect(map[50*100+50]).toBe('原照')
 const moved=moveFinish(f,[.5,.5,.1,0,.24])!
 expect(moved.marks[1].points[0]).toEqual([.6,.5])
 expect(f.marks[1].points[0]).toEqual([.5,.5])
 expect(finishMap(moved,100)[50*100+60]).toBe('原照')
})

it('recovers editable off-center loop controls and hue without inventing the link count',()=>{
 const n=192,a=new Uint8ClampedArray(n*n*4)
 for(let i=0;i<n*n;i++)if(Math.abs(Math.hypot((i%n-107)/66,((i/n|0)-79)/52)-1)<.09)a.set([210,163,91,255],i*4)
 const {points,color}=traceLoop(a,n)
 expect(points).toHaveLength(16)
 expect(color).toBe('#d2a35b')
 const xs=points.map(([x])=>x),ys=points.map(([,y])=>y)
 expect((Math.min(...xs)+Math.max(...xs))/2).toBeCloseTo(6,0)
 expect((Math.min(...ys)+Math.max(...ys))/2).toBeCloseTo(-8.6,0)
 expect(()=>traceLoop(a.fill(255),n)).toThrow()
})
