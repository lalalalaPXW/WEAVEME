import {it,expect} from 'vitest'
import {liveEdges,shoulderMask} from '../src/studio/liveEdges'
import {registerMask} from '../src/studio/matte'

function raster(w=100,h=100){
 return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)} as ImageData
}
const pose=Array.from({length:25},(_,i)=>({x:i%2?.75:.25,y:i>=23?.9:.3,visibility:1,z:0}))

it('fills connected cloth only and leaves the neck, hem, gaps, source and skin alone',()=>{
 const src=raster(),out=raster()
 const labels=new Uint8Array(10000).fill(4)
 for(let y=22;y<83;y++)for(let x=25;x<76;x++){
  if(y<38&&x>=45&&x<55)continue
  src.data.set([169,35,28,255],4*(100*y+x))
 }
 labels[4024]=2
 for(let y=0;y<100;y++)labels[100*y+78]=0
 const fill=liveEdges(),mask={width:100,height:100,labels}
 expect(fill(mask,src,pose,out)).toBeGreaterThan(25)
 expect([...out.data.slice(4*4023,4*4024)]).toEqual([169,35,28,255])
 for(const k of [4024,4078,4079,8350,3050,4050])expect(out.data[k*4+3]).toBe(0)
 expect(src.data[4023*4+3]).toBe(0)
 expect(fill(mask,src,pose.map(j=>({...j,x:1-j.x})),out)).toBe(0)
 expect(out.data.some(Boolean)).toBe(false)
})
it('trims only background with a confirmed shoulder underneath',()=>{
 const labels=new Uint8Array(10000),out=raster()
 labels.fill(4,2400)
 labels[2040]=1
 labels[2452]=0;labels[2552]=0;labels[2652]=2
 shoulderMask({width:100,height:100,labels},pose,out)
 expect(out.data[1958*4+3]).toBe(255)
 for(const i of [1940,1910,1952,2461])expect(out.data[i*4+3]).toBe(0)
})

it('reprojects the previous clothing mask through shoulder roll and slight approach',()=>{
 const labels=new Uint8Array(10000)
 labels[3050]=1;labels[3075]=4;labels[5025]=4
 const next=pose.map(p=>({...p,x:.5+(p.x-.5)*1.04-(p.y-.3)*.16,y:.3+(p.x-.5)*.16+(p.y-.3)*1.04}))
 const frame={width:100,height:100,time:100,labels,pose}
 const result=registerMask(frame,next,280)!
 expect(result.labels[3050]).toBe(1)
 expect(result.labels[3476]).toBe(4)
 expect(result.labels[3075]).toBe(0)
 expect(result.labels[4721]).toBe(4)
 expect(labels[3075]).toBe(4)
 expect(registerMask(frame,pose.map(p=>({...p,y:p.y+(p.x-.5)*.75})),300)).toBeUndefined()
})

it('continues a full-length garment over connected trouser edges without covering the floor or a hand',()=>{
 const src=raster(),out=raster(),labels=new Uint8Array(10000)
 const joints=Array.from({length:33},(_,i)=>({x:i%2?.65:.35,y:i<23?.19:i<27?.49:.94,visibility:1,z:0}))
 for(let y=16;y<98;y++)for(let x=30;x<=70;x++){
  labels[y*100+x]=4
  if(y<86&&x>=36&&x<=64)src.data.set([119,28,49,255],4*(100*y+x))
 }
 labels[7035]=2
 const fill=liveEdges(),mask={width:100,height:100,labels}
 fill(mask,src,joints,out,'overall')
 expect(out.data[7234*4+3]).toBeGreaterThan(215)
 for(const k of [7035,9650,7225,7250,8534])expect(out.data[k*4+3]).toBe(0)
 fill(mask,src,joints,out,'upper')
 expect(out.data[7234*4+3]).toBe(0)
 fill(mask,src,joints,out,'lower')
 expect(out.data[2634*4+3]).toBe(0)
})
