import {expect,it} from 'vitest'
import {selectPatch} from '../src/studio/maskSelection'

function raster(value:number){
 const width=80,height=60,data=new Uint8ClampedArray(width*height*4).fill(value)
 const at=(x:number,y:number)=>4*(x+y*width)
 return {
  image:{data,width,height} as ImageData,
  get:(x:number,y:number)=>data[at(x,y)],
  set:(x:number,y:number,v:number)=>data.fill(v,at(x,y),at(x,y)+4)
 }
}

it('adds one connected patch and an edge margin without selecting other matching details',()=>{
 const photo=raster(210),mask=raster(0)
 for(let x=2;x<35;x++)photo.set(x,15,x%2?27:36)
 photo.set(2,22,27)
 mask.set(18,15,255)
 expect(selectPatch(photo.image,mask.image,3.9,15.1,15)).toBe(true)
 expect(mask.get(17,15)).toBe(255)
 expect(mask.get(5,14)).toBe(255)
 expect(mask.get(26,15)).toBe(0)
 expect(mask.get(2,22)).toBe(0)
})
it('does not wrap at row ends or change the mask on a background tap',()=>{
 const photo=raster(210),mask=raster(0)
 photo.set(79,5,31);photo.set(0,6,31)
 expect(selectPatch(photo.image,mask.image,79,5,15)).toBe(true)
 expect(mask.get(0,6)).toBe(0)
 const saved=mask.image.data.slice()
 expect(selectPatch(photo.image,mask.image,23,30,10)).toBe(false)
 expect(selectPatch(photo.image,mask.image,80,20,10)).toBe(false)
 expect(selectPatch(photo.image,mask.image,79,5,15)).toBe(false)
 expect(mask.image.data).toEqual(saved)
})
