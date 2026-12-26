import {it,expect} from 'vitest'
import {collarBox,collarInsert} from '../src/studio/collarInsert'
const pose=Array.from({length:25},(_,i)=>({x:i===11?.75:.25,y:.5,z:0,visibility:1}))
it('requires visible forward shoulders and a stable neckline',()=>{
 expect(collarBox(160,200,[])).toBeUndefined()
 expect(collarBox(160,200,pose.map(p=>({...p,visibility:.4})))).toBeUndefined()
 expect(collarBox(160,200,pose.map(p=>({...p,x:1-p.x})))).toBeUndefined()
})
it('insets only on exposed clothing between solid panels, protecting hair, skin, hands and the fitted artwork',()=>{
 const box=collarBox(160,200,pose)!,n=box.width*box.height*4
 const mask={width:160,height:200,labels:new Uint8Array(32000).fill(4)}
 const cover=new Uint8ClampedArray(n),rgba=new Uint8ClampedArray(n)
 const k=(x:number,y:number)=>((y-box.y0)*box.width+x-box.x0)*4
 for(let y=95;y<122;y++)for(const x of [54,55,105,106,89])cover[k(x,y)+3]=255
 for(const id of [0,1,2,3,5])mask.labels[160*100+75+id]=id
 expect(collarInsert(box,mask,cover,rgba,'#f1e5d0')).toBeGreaterThan(400)
 expect(rgba[k(81,100)+3]).toBe(255)
 for(const x of [75,76,77,78,80,89,54,106])expect(rgba[k(x,100)+3]).toBe(0)
 const copy=rgba.slice()
 collarInsert(box,mask,cover,rgba,'#f1e5d0')
 expect(rgba).toEqual(copy)
 cover.fill(0)
 expect(collarInsert(box,mask,cover,rgba,'#f1e5d0')).toBe(0)
 expect(rgba.some(v=>v)).toBe(false)
})
