import {afterEach,expect,it,vi} from 'vitest'
import type {ImageSegmenter} from '../vendor/pose/vision_bundle.mjs'
import {matteStream} from '../src/studio/matte'

const worker=vi.hoisted(()=>({
 onmessage:undefined as undefined|((e:{data:unknown})=>void),
 postMessage:vi.fn(),terminate:vi.fn()
}))
vi.mock('../src/studio/matteWorker?worker&inline',()=>({default:class{
 constructor(){return worker}
}}))
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks()})

it('caps the worker queue and changes to same-frame segmentation after four late results',async()=>{
 vi.stubGlobal('OffscreenCanvas',class{})
 const bitmap=vi.fn(async()=>({close:vi.fn()}))
 vi.stubGlobal('createImageBitmap',bitmap)
 const result={categoryMask:{getAsUint8Array:()=>new Uint8Array([4]),width:1,height:1},close:vi.fn()}
 const local={segmentForVideo:vi.fn(()=>result),close:vi.fn()}
 const fallback=vi.fn(async()=>local as unknown as ImageSegmenter)
 const stream=matteStream(async()=>({modelAssetBuffer:new Uint8Array(2),wasm:{wasmLoaderPath:'a',wasmBinaryPath:'b'}}),fallback)
 const pose=Array.from({length:21},(_,i)=>({x:i%2?.7:.3,y:.2,z:0,visibility:1}))
 const input={} as HTMLCanvasElement
 try{
  await Promise.resolve()
  worker.onmessage!({data:{ready:true}})
  expect(stream.mode).toBe('并行')
  for(let i=0;i<4;i++){
   const time=i*630
   expect(stream.read(input,pose,time)).toBeUndefined()
   expect(stream.read(input,pose,time+1)).toBeUndefined()
   await Promise.resolve()
   expect(bitmap).toHaveBeenCalledTimes(i+1)
   expect(worker.postMessage).toHaveBeenCalledTimes(i+2)
   worker.onmessage!({data:{labels:new Uint8Array([4]),width:1,height:1}})
   expect(fallback).not.toHaveBeenCalled()
  }
  expect(stream.read(input,pose,2520)).toBeUndefined()
  await Promise.resolve()
  expect(worker.terminate).toHaveBeenCalledTimes(1)
  expect(fallback).toHaveBeenCalledTimes(1)
  expect(stream.mode).toBe('同步')
  expect(stream.read(input,pose,2600)?.time).toBe(2600)
  expect(result.close).toHaveBeenCalledTimes(1)
 }finally{stream.close()}
 expect(local.close).toHaveBeenCalledTimes(1)
})
