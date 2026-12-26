import {it,expect} from 'vitest'
import {fresh,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {makePaper,planPaper,paperExample} from '../src/studio/paperAgent'
import {planGarment} from '../src/studio/garmentAgent'

function draft(text:string){
 const p=fresh(),e=new DesignEngine(p),plan=planPaper(text,planGarment(text))
 const {ops,changes}=makePaper(p,plan)
 const preview=e.preview({id:uid(),projectId:p.id,baseRevision:0,operations:ops})
 expect(e.getSnapshot().revision).toBe(0)
 return {t:preview.template,changes}
}

it('combines a high-low hem with a real unstitched left slit while keeping the waist seams',()=>{
 const {t,changes}=draft(paperExample+'，左侧开衩')
 expect(t.sections![2]).toHaveLength(14)
 expect(t.sections![3]).toHaveLength(14)
 expect(t.stitches).toHaveLength(10)
 expect(changes.join('')).toContain('左侧开衩')
 expect(t.stitches!.flat()).not.toContainEqual([2,11])
 expect(t.stitches!.flat()).toContainEqual([2,12])
 expect(t.stitches!.flat()).toContainEqual([3,1])
 expect(t.stitches!.flat()).not.toContainEqual([3,2])
})
it('lets both side slits coexist with the flared panels',()=>{
 const {t}=draft('设计纸样，长款圆摆半裙，双侧开衩')
 expect(t.sections!.map(s=>s.length)).toEqual([15,15])
 expect(t.stitches).toHaveLength(4)
})


import {editSkirt,initialSkirt,skirtLayout,skirtProfile,smoothHem} from '../src/studio/skirtEdit'
import {panelNet} from '../src/modules/surface'
it('keeps all sampled points between their two handles without spline overshoot',()=>{
 const y=[.8,.93,.91,.75,.72,.72,.85,.63,.99],points=smoothHem(y)
 expect(points.length).toBe(25)
 for(let i=0;i<24;i++){
  const k=Math.floor(i/3)
  expect(points[i]).toBeGreaterThanOrEqual(Math.min(y[k],y[k+1]))
  expect(points[i]).toBeLessThanOrEqual(Math.max(y[k],y[k+1]))
 }
})
it('handles asymmetric, circular and pencil skirts, and protects incompatible edits',()=>{
 for(const q of ['长款半裙，斜摆，右侧开衩','短款连衣裙，双侧开衩','圆摆连衣裙，左侧开衩','直筒裙，双尖摆','半裙，前短后长，波浪下摆']){
  const {t}=draft('给我设计纸样，'+q)
  const a=skirtLayout(t)!
  expect(a).toBeTruthy()
  const change=initialSkirt(a)
  change.back=skirtProfile(a.back,'偏锋摆')
  const next=editSkirt(t,change)
  expect(skirtLayout(next)!.front.knots).toEqual(change.front)
  expect(panelNet(next).seams.length).toBeGreaterThan(4)
  expect(()=>editSkirt(t,{...change,left:NaN})).toThrow()
  expect(()=>editSkirt(t,{...change,right:1})).toThrow()
  change.back[0]+=.01
  expect(()=>editSkirt(t,change)).toThrow()
 }
 const {t}=draft(paperExample)
 t.sections![2][7][0]+=.01
 expect(skirtLayout(t)).toBeUndefined()
 expect(skirtLayout(draft('帮我设计纸样，连体裤').t)).toBeUndefined()
})
it('combines AI styling with a follow-up slit correction without changing the first preview',()=>{
 const text='设计纸样，酒红色方领无袖连衣裙，前短后长，波浪裙摆，左侧开衩'
 const first=planPaper(text,planGarment(text))
 const changed=planPaper('换成右侧开衩，去掉波浪摆',first.style,first)
 expect(first.cut).toMatchObject({profile:'波浪摆',slit:'左',hem:'前短后长'})
 expect(changed.cut.slit).toBe('右')
 expect(changed.cut.profile).toBeUndefined()
 expect(planPaper('取消开衩',first.style,changed).cut.slit).toBe('无')
})

it('uses garment color before neckline descriptions and leaves separate trim colors alone',()=>{
 expect(planGarment('酒红色方领无袖连衣裙').base).toBe('#721e37')
 expect(planGarment('深蓝 V 领短袖上衣').base).toBe('#162d50')
 const coat=planGarment('雾灰色裹身长衣，象牙白大绒领，鼠尾草绿流苏')
 expect([coat.base,coat.accent,coat.lining]).toEqual(['#91968f','#efe5d0','#819c8b'])
 expect(planGarment('领口改成酒红色',undefined,coat).accent).toBe('#721e37')
})
