import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {unpackProject} from '../src/modules/project-delivery'
import {garmentMesh} from '../src/modules/surface'
import {projection,neutral,garmentRegion} from '../src/studio/motionFit'
import {buildGarment,planGarment} from '../src/studio/garmentAgent'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
const joints=Array.from({length:33},(_,i)=>({x:i%2?.62:.38,y:i<13?.22:i<15?.39:i<25?.55:i<27?.73:.94,z:0,visibility:1}))
function inspect(t,pose=joints,tune=neutral){
 const fit=projection(pose,1000,1000,t,tune)
 const at=(x,y,z=0)=>{
  const out={x:0,y:0,z:0}
  fit({x:x-.5,y:y-.5,z,u:x,v:y,light:1},out)
  return out
 }
 const {points,faces}=garmentMesh({template:t,drapes:[{}]})
 const projected=points.map(v=>at(v.x+.5,v.v,v.z))
 const lengths=faces.flatMap(([i,j,k])=>[[i,j],[j,k],[k,i]].map(([a,b])=>{
  const p=projected[a],q=projected[b]
  return Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z)
 })).sort((a,b)=>a-b)
 return {at,peak:lengths.at(-1),q99:lengths[Math.floor(lengths.length*.99)]}
}
const raised=joints.map((p,i)=>i===13?{...p,x:.79,y:.19}:i===15?{...p,x:.91,y:.08}:p)
it('recognises the old hand-edited long coat without a couture tag, keeps cuffs at wrists and skirt independent',async()=>{
 const {project}=await unpackProject(readFileSync('deliverables/动态细节/围合长衣.weaveme'))
 const t=project.template,rest=inspect(t),up=inspect(t,raised)
 const cuff=f=>f.at(.811,.527)
 console.log('Old coat hem',rest.at(.56,.94),'cuff',cuff(rest),'lift',cuff(up),'max edges',rest.peak,up.peak,'p99',rest.q99,up.q99)
 expect(garmentRegion({type:'design',project})).toBe('overall')
 expect(rest.at(.56,.94).y).toBeCloseTo(940)
 expect(cuff(rest).y).toBeGreaterThan(505)
 expect(cuff(up).x).toBeGreaterThan(870)
 expect(cuff(up).y).toBeLessThan(125)
 expect(up.at(.685,.909)).toEqual(rest.at(.685,.909))
 expect(up.at(.18,.524)).toEqual(rest.at(.18,.524))
 expect(up.peak).toBeLessThan(89)
 expect(up.q99).toBeLessThan(40)
 expect(inspect(t,raised,{...neutral,x:10}).at(.811,.527).x-cuff(up).x).toBeCloseTo(24)
})
it.each(['短外套','中长裹身大衣','长衣'])('respects mirrored %s landmarks and does not collapse if wrists leave the frame',desc=>{
 const p=fresh(),plan=planGarment('做一件偏右'+desc+'，收腰')
 const t=new DesignEngine(p).preview({id:crypto.randomUUID(),projectId:p.id,baseRevision:p.revision,operations:buildGarment(p,plan)}).template
 const {at,peak}=inspect(t,raised.map((j,i)=>i===15?{...j,visibility:.03}:j))
 const hem=at(.44,t.sections[0][15][1]).y
 console.log(desc,hem,peak)
 expect(hem).toBeCloseTo(desc==='短外套'?583.6:desc==='长衣'?940:745)
 expect(Number.isFinite(peak)).toBe(true)
 expect(peak).toBeLessThan(95)
})
