import {ImageSegmenter} from '../../vendor/pose/vision_bundle.mjs'

import type {MatteSetup as Init} from './matte'
type Frame={bitmap:ImageBitmap,time:number}
let segmenter:ImageSegmenter|undefined
const post=(message:unknown,transfer:Transferable[]=[])=>self.postMessage(message,{transfer})

self.onmessage=async({data}:MessageEvent<Init|Frame>)=>{
 try{
  if('wasm' in data){
   // file: pages and their workers can have different opaque origins.
   // Give the worker its own URLs, released on termination.
   const wasm=data.offline?{
    wasmLoaderPath:URL.createObjectURL(data.offline.loader),
    wasmBinaryPath:URL.createObjectURL(data.offline.binary)
   }:data.wasm
   segmenter=await ImageSegmenter.createFromOptions(wasm,{
    baseOptions:{modelAssetBuffer:data.modelAssetBuffer},runningMode:'VIDEO',
    outputCategoryMask:true,outputConfidenceMasks:false
   })
   post({ready:true})
  }else{
   const result=segmenter!.segmentForVideo(data.bitmap,data.time)
   try{
    const mask=result.categoryMask
    if(!mask)throw Error('empty segmentation')
    const labels=mask.getAsUint8Array().slice()
    post({labels,width:mask.width,height:mask.height},[labels.buffer])
   }finally{result.close()}
  }
 }catch(error){post({error:String(error)})}
 finally{if('bitmap' in data)data.bitmap.close()}
}
