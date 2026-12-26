import {it,expect} from 'vitest'
import {cameraFrame} from '../src/studio/wearactFrame'

it('fits the WearAct H/W buckets without distorting or stretching the camera crop',()=>{
 for(const [sw,sh,width,height] of [[576,720,544,736],[1080,1920,480,832],[1920,1080,832,480],[600,600,640,640],[800,600,736,544]]){
  const f=cameraFrame(sw,sh)
  expect([f.width,f.height]).toEqual([width,height])
  expect(f.w/f.h).toBeCloseTo(width/height)
  expect(2*f.x+f.w).toBeCloseTo(sw)
  expect(2*f.y+f.h).toBeCloseTo(sh)
  expect(Math.min(f.x,f.y)).toBeCloseTo(0)
 }
 expect(()=>cameraFrame(0,720)).toThrow()
})
