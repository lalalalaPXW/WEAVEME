import {expect,it} from 'vitest'
import {fresh,pattern} from '../src/modules/garments'
import {fitPose,garmentMesh,dynamics} from '../src/modules/surface'
import {airView} from '../src/studio/airView'
import {track,type Hand} from '../src/studio/gestures'
import {shirtFrame} from '../src/studio/shirtFrame'

function body(){
 const pose=Array.from({length:33},()=>({x:.5,y:.3,z:0,visibility:1}))
 for(const i of [11,12,13,14,15,16,23,24]){
  pose[i].x=i%2?.65:.35
  pose[i].y=i>=23?.79:i>=15?.75:i>=13?.55:.3
 }
 return pose
}
it.each([0,3])('short sleeve %i stays sewn to the torso at every seam station',n=>{
 const p={...fresh(),template:pattern(n)}
 const {points,faces}=garmentMesh(p,true,false,true)
 const move=dynamics(points,faces)
 const pose=body()
 const seam=points.map((v,i)=>({v,i})).filter(({v})=>v.along===0)
 expect(seam.length).toBe(108)
 const pairs=seam.map(({v,i})=>[i,points.findIndex(t=>!t.arm&&t.tee?.face===v.tee!.face&&t.tee?.lateral===v.arm&&Math.abs(t.tee!.row-v.tee!.row)<1e-6)])
 for(const step of [0,1,2]){
  pose[13].x=.68+.09*step;pose[13].y=.56-.15*step
  pose[23].visibility=step===0?1:.1
  const fit=fitPose(pose,900,690,p.template.id,1+step*.1,.9)!
  const targets=points.map(v=>{const q={x:0,y:0,z:0};fit(v,q);return q})
  move(targets,1000+step*45)
  const gaps=pairs.map(([i,j])=>Math.hypot(targets[i].x-targets[j].x,targets[i].y-targets[j].y,targets[i].z-targets[j].z))
  expect(Math.max(...gaps)).toBeLessThan(.0001)
 }
})
it('widens a cropped pose from continuous clothing and releases stale or reversed corrections',()=>{
 const pose=body(),fit=shirtFrame(),labels=new Uint8Array(200*160)
 for(let y=37;y<140;y++)labels.fill(4,200*y+34,200*y+166)
 const mask={width:200,height:160,labels}
 const adjusted=fit(pose,mask,0,1000,800)
 expect(adjusted[11].x-adjusted[12].x).toBeGreaterThan(.42)
 expect(pose[11].x).toBe(.65)
 expect(adjusted[15]).toBe(pose[15])
 expect(fit(pose,undefined,70,1000,800)[11]).toEqual(adjusted[11])
 const half=fit(pose,{...mask,time:0},650,1000,800)
 expect(half[11].x).toBeCloseTo((pose[11].x+adjusted[11].x)/2)
 expect(fit(pose,undefined,900,1000,800)).toBe(pose)
 pose[11].x=.28
 expect(fit(pose,mask,1000,1000,800)).toBe(pose)
})
const palm=(x:number,y=.4,angle=0):Hand=>({x,y,pinch:.83,spread:true,scissors:false,angle,gap:.3})
it('moves on the second open-palm frame and never locks after a long hold',()=>{
 const view=airView(),edit=track(false)
 view([palm(.3)],10)
 const next=view([palm(.4,.48)],42)
 expect(next.yaw).toBeGreaterThan(.5)
 expect(next.pitch).toBeGreaterThan(.15)
 for(let i=0;i<30;i++){
  expect(view([palm(.4,.48)],65+i*40)).toEqual(next)
  expect(edit(palm(.4),65+i*40,'移动').type).toBe('指向')
 }
 view([],1300)
 expect(view([palm(.86)],1350)).toEqual(next)
})
it('zooms on two hands, ignores one noisy angle and flips once after a sustained turn',()=>{
 const view=airView()
 view([palm(.4),palm(.6)],0)
 expect(view([palm(.7),palm(.3)],40).zoom).toBeCloseTo(2)
 expect(view([palm(.3)],80).yaw).toBe(0)
 const flips=[2.7,0,0,0,0,0,.55,1.2,1.86,2.6,2.6,2.7,2.7,2.7,0].map((a,i)=>view([palm(.3,.4,a)],120+40*i).flip)
 expect(flips.filter(Boolean)).toHaveLength(1)
})

it('ignores a reversed normal during model warmup and abrupt handedness swaps',()=>{
 const view=airView()
 for(const [i,a] of [0,Math.PI,Math.PI,Math.PI,Math.PI,Math.PI,0,0,0,0,0].entries()){
  expect(view([{...palm(.3,.4,a),facing:a?-.6:.6}],1000+i*60).flip).toBe(false)
 }
})
