import {expect,it} from 'vitest'
import {alignUpper} from '../src/studio/alignUpper'
import {closeFit,defaultPlacement} from '../src/studio/fingerFit'
import {foregroundHands} from '../src/studio/handOcclusion'

const setup=()=>{
 const pose=Array.from({length:33},()=>({x:.5,y:.45,z:0,visibility:1}))
 pose[11].x=.7;pose[12].x=.3;pose[23].visibility=0
 const width=200,height=200,labels=new Uint8Array(width*height)
 const alpha=new Uint8ClampedArray(labels.length*4)
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const k=j*width+i
  if(i>=45&&i<155&&j>=76)labels[k]=4
  if(i>=88&&i<112&&j<76)labels[k]=3
  if(i>=63&&i<153&&j>=86)alpha[k*4+3]=255
 }
 return {mask:{width,height,labels},alpha,pose}
}
const initial={x:0,y:0,ease:100}
it('finds a bounded shoulder-relative offset and width without modifying the source',()=>{
 const {mask,alpha,pose}=setup(),original=alpha.slice()
 const result=alignUpper(mask,alpha,pose,initial)!
 expect(result.x).toBeLessThan(-.05)
 expect(result.x).toBeGreaterThan(-.18)
 expect(result.y).toBeLessThan(-.08)
 expect(result.y).toBeGreaterThan(-.2)
 expect(result.ease).toBeGreaterThanOrEqual(118)
 expect(result.ease).toBeLessThanOrEqual(128)
 expect(alpha.every((x,i)=>x===original[i])).toBe(true)
 expect(initial).toEqual({x:0,y:0,ease:100})
})
it('leaves a well-aligned overlay alone and ignores a small stray region',()=>{
 const {mask,alpha,pose}=setup()
 for(let i=0;i<mask.labels.length;i++)alpha[4*i+3]=mask.labels[i]===4?255:0
 mask.labels[18000]=4
 expect(alignUpper(mask,alpha,pose,initial)).toBe(initial)
})
it('declines missing, back-facing, oblique or low confidence shoulders and weak masks',()=>{
 const {mask,alpha,pose}=setup()
 expect(alignUpper(mask,alpha,[],initial)).toBeUndefined()
 expect(alignUpper(mask,alpha,pose.map(j=>({...j,x:1-j.x})),initial)).toBeUndefined()
 pose[11].z=1
 expect(alignUpper(mask,alpha,pose,initial)).toBeUndefined()
 pose[11].z=0;pose[11].visibility=.4
 expect(alignUpper(mask,alpha,pose,initial)).toBeUndefined()
 pose[11].visibility=1
 expect(alignUpper(mask,new Uint8ClampedArray(alpha.length),pose,initial)).toBeUndefined()
 mask.labels.fill(0)
 expect(alignUpper(mask,alpha,pose,initial)).toBeUndefined()
})
it('keeps alignment inside the same limits as the manual controls',()=>{
 const {mask,alpha,pose}=setup()
 const next=alignUpper(mask,alpha,pose,{x:-.33,y:-.34,ease:135})!
 expect(next.x).toBeGreaterThanOrEqual(-.35)
 expect(next.y).toBeGreaterThanOrEqual(-.35)
 expect(next.ease).toBeLessThanOrEqual(140)
})
it('places an isolated ring with one hand and no body landmarks on all five digits',()=>{
 const hand=Array.from({length:21},()=>({x:.5,y:.8,z:0}))
 for(const root of [2,5,9,13,17]){
  hand[root]={x:root===2?.22:.34+(root-5)*.026,y:.5,z:0}
  hand[root+1]={x:hand[root].x+(root===2?-.12:0),y:root===2?.48:.35,z:0}
 }
 for(let digit=0;digit<5;digit++){
  const view=closeFit([hand],600,600,{...defaultPlacement,digit})!
  expect(view.fit.center.x).toBeGreaterThan(0)
  expect(view.fit.radius).toBeGreaterThan(5)
  expect(view.fit.normal.z).toBeCloseTo(1)
 }
 expect(closeFit([],600,600)).toBeUndefined()
 expect(closeFit([hand,hand],600,600)).toBeUndefined()
 expect(closeFit([hand.slice(0,18)],600,600)).toBeUndefined()
 hand[6].z=.4
 expect(closeFit([hand],600,600)).toBeUndefined()
})
it('restores only matched hands in front and skips ambiguous or duplicate wrists',()=>{
 const {pose}=setup()
 pose[15]={x:.6,y:.6,z:-.15,visibility:.9}
 pose[16]={x:.3,y:.6,z:-.2,visibility:.85}
 const hand=Array.from({length:21},()=>({...pose[15]}))
 hand[5].x=.55;hand[17].x=.65
 const detect=()=>foregroundHands(pose,[hand,hand],640,720)
 expect(detect()).toHaveLength(1)
 pose[15].z=.05;expect(detect()).toHaveLength(0)
 pose[15].z=-.2;pose[16].x=.61;expect(detect()).toHaveLength(0)
 pose[16].x=.3;pose[15].visibility=.12;expect(detect()).toHaveLength(0)
 pose[15].visibility=.99;pose[15].y=.2;expect(detect()).toHaveLength(0)
})
