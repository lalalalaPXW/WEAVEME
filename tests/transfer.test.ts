import {shifted,inverse,stroke} from '../src/studio/reshape'
import {remapDepth} from '../src/studio/Depth'
import {expect,it} from 'vitest'
import {boundary,isolate,splitMask} from '../src/studio/photoShape'
import {DesignEngine} from '../src/modules/design-engine'
import {fresh,object} from '../src/modules/garments'
import {garmentMesh} from '../src/modules/surface'
import type {Batch} from '../src/contracts'

it('removes a white background inside a ring and preserves the metal',()=>{
 const data=new Uint8ClampedArray(100).fill(255)
 for(const i of [6,7,8,11,13,16,17,18])data[i*4+2]=50
 const a=isolate({data,width:5,height:5} as ImageData,40,[0,0])
 expect(a[12]).toBe(0)
 expect(a[7]).toBe(255)
 expect(a[1]).toBe(0)
})
it('partitions every alpha value exactly once along a drawn polyline',()=>{
 const a=new Uint8ClampedArray(4096).fill(223)
 const [b,c]=splitMask(a,64,[[60,30],[25,10],[2,33]])
 expect(a.every((v,i)=>b[i]+c[i]===v&&!(b[i]&&c[i]))).toBe(true)
 expect(boundary(c,64,64).length).toBeLessThanOrEqual(96)
 expect(()=>boundary(new Uint8ClampedArray(64),8,8)).toThrow()
})
it('meshes cut panels, checks seam crossings and restores both panels on redo',()=>{
 const p=fresh(),e=new DesignEngine(p)
 const sections=splitMask(new Uint8ClampedArray(4096).fill(255),64,[[32,0],[32,63]]).map(a=>boundary(a,64,64))
 const b:Batch={id:'photo',projectId:p.id,baseRevision:0,operations:[{type:'template',template:{...p.template,traced:true,sections}}]}
 e.preview(b)
 expect(e.getSnapshot().template.sections).toBeUndefined()
 e.execute(b,0)
 expect(garmentMesh(e.getSnapshot()).faces.length).toBeGreaterThan(100)
 const part=object('brooch','test','front0',6)
 part.anchorXY=[.5,.5]
 expect(()=>e.preview({...b,id:'pin',baseRevision:1,operations:[{type:'add',part}]})).toThrow(/裁线/)
 e.undo()
 expect(e.getSnapshot().template.sections).toBeUndefined()
 e.redo()
 expect(e.getSnapshot().template.sections).toHaveLength(2)
})

it('inverts overlapping mouse strokes without moving distant points',()=>{
 const pulls=[stroke(.6,.6,.1,.03,.24),stroke(.65,.57,-.25,-.035,.27)]
 for(let y=0;y<25;y++)for(let x=0;x<25;x++){
  const start:[number,number]=[x/25,y/25]
  const [u,v]=pulls.reduce((p,s)=>shifted(...p,s),start)
  const [a,b]=inverse(u,v,pulls)
  expect(Math.hypot(a-start[0],b-start[1])).toBeLessThan(.0002)
 }
 expect(shifted(.01,.01,pulls[0])).toEqual([.01,.01])
})
it('keeps estimated depth with the dragged fabric and only changes volume',()=>{
 const p=fresh()
 const ring=boundary(new Uint8ClampedArray(4096).fill(255),64,64)
 p.template={...p.template,traced:true,sections:[ring]}
 const field=Array.from({length:4096},(_,i)=>i%64*4)
 const moved=remapDepth(field,stroke(.5,.5,.09,0,.24))!
 expect(moved[32*64+37]).toBeLessThan(field[32*64+37])
 const flat=garmentMesh(p)
 p.template.photoDepth=moved
 const model=garmentMesh(p)
 expect(model.faces.length).toEqual(flat.faces.length)
 expect(model.points.some((v,i)=>Math.abs(v.z-flat.points[i].z)>.012)).toBe(true)
 expect(model.points.every((v,i)=>v.u===flat.points[i].u&&v.v===flat.points[i].v)).toBe(true)
})
