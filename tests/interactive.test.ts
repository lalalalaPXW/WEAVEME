import {it,expect} from 'vitest'
import {track,orbitGesture,type Hand} from '../src/studio/gestures'
import {splitPanels} from '../src/studio/Tailor'
import {variants} from '../src/studio/outfits'
import {DesignEngine} from '../src/modules/design-engine'
import {fresh,uid} from '../src/modules/garments'
import {euro} from '../src/modules/surface'
const h:Hand={x:.3,y:.4,pinch:.12,scissors:false,gap:.5,angle:0,spread:false}
it('holds hysteresis, releases once and cancels lost hands',()=>{
 const t=track()
 t(h,1000,'移动')
 for(const time of [1030,1060,1090])expect(t(h,time,'移动').type).toBe('预演')
 expect(t({...h,pinch:.39},1120,'移动').type).toBe('预演')
 expect(t({...h,pinch:.6},1150,'移动').type).toBe('提交')
 expect(t({...h,pinch:.6},1180,'移动').type).toBe('指向')
 t(h,1200,'移动')
 expect(t(undefined,1260,'移动').type).toBe('取消')
 expect(t({...h,pinch:.7},1290,'移动').type).toBe('指向')
})
it('cuts only on closing two fingers, locks after 500ms and flips on rotation',()=>{
 const t=track()
 const scissors={...h,scissors:true}
 for(const time of [1000,1100,1200,1300])t(scissors,time,'剪裁')
 expect(t({...scissors,gap:.15},1400,'剪裁').type).toBe('提交')
 for(const time of [1500,1750])t({...h,spread:true},time,'观察')
 expect(t({...h,spread:true},2010,'观察').type).toBe('锁定')
 t(h,2100,'观察')
 expect(t({...h,angle:2.4},2200,'观察').type).toBe('翻面')
 expect(t(h,2300,'观察').type).toBe('指向')
})
it('low passes jitter, rotates and zooms',()=>{
 const f=euro()
 f(0,.5,0);expect(f(0,.51,15)).toBeLessThan(.51)
 const c={yaw:0,pitch:0,zoom:1},orbit=orbitGesture()
 orbit([h],c,1);orbit([{...h,x:.4}],c,20)
 expect(c.yaw).toBeGreaterThan(0)
 orbit([h,{...h,x:.5}],c,50);orbit([h,{...h,x:.7}],c,80)
 expect(c.zoom).toBeCloseTo(2)
})
it('builds matching paired panel edges, stores both sides and undoes',()=>{
 const p=fresh(),e=new DesignEngine(p)
 const curve:[number,number,number,number]=[.25,.54,.42,.5]
 const {first,second,pairs}=splitPanels(p.template.regions[0].outline,curve)
 expect(first.triangles.length).toBeGreaterThan(40)
 for(const [i,j] of pairs)expect(first.points[i]).toEqual(second.points[j])
 e.execute({id:uid(),baseRevision:0,projectId:p.id,operations:[{type:'edit',target:'zone0',patch:{seams:[{side:'front',curve,color:'#445566'}]}}]})
 e.undo();expect(e.getSnapshot().parts).toEqual(p.parts)
})
it('generates different atomic previews while respecting locks',()=>{
 const p=fresh();p.parts[2].locked=true
 const e=new DesignEngine(p)
 const [a,b]=variants(p).map(operations=>e.fork().preview({id:uid(),baseRevision:0,projectId:p.id,operations}))
 expect(a.parts[0].color).not.toBe(b.parts[0].color)
 expect(a.parts[2]).toEqual(p.parts[2]);expect(e.canUndo).toBe(false)
})

it('snaps to the adjacent preset once per open-hand swipe and ignores tracking gaps',()=>{
 const c={yaw:.1,pitch:.5,zoom:1},orbit=orbitGesture()
 const swipe=(x:number,t:number)=>orbit([{...h,x,spread:true,pinch:.9}],c,t)
 swipe(.15,100);swipe(.5,250)
 expect(c.yaw).toBeCloseTo(Math.PI/2);expect(c.pitch).toBe(0)
 swipe(.1,400);swipe(.55,530)
 swipe(.2,1500);swipe(.6,2100)
 expect(c.yaw).toBeCloseTo(Math.PI/2)
 swipe(.22,2250);expect(c.yaw).toBeCloseTo(0)
})
