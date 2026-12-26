import {fresh} from '../modules/garments'
import {cutProduct,readImage,surface,type Kind} from './TryImage'
import {fabricCanvas} from './BackFabric'
import type {Outfit} from './CloudMirror'

export type MirrorItem=Outfit&{project:ReturnType<typeof fresh>,images:ImageData[],thumbnail:string}
export async function mirrorItem(file:File,kind:Kind,method:string,signal:AbortSignal):Promise<MirrorItem>{
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('请使用 PNG、JPEG 或 WebP。')
 const source=await readImage(file)
 signal.throwIfAborted()
 const item=await cutProduct(source,method,signal,false)
 signal.throwIfAborted()
 const project=fresh()
 project.parts=[]
 project.template={...project.template,traced:true,sections:[item.points],photoDepth:item.depth,photoFit:kind}
 const back=surface(),thumb=surface(96)
 back.drawImage(fabricCanvas(item.image),0,0)
 thumb.drawImage(item.image,0,0,96,96)
 const image=await new Promise<Blob>((resolve,reject)=>item.image.toBlob(b=>b?resolve(b):reject(Error('无法读取衣物轮廓')),'image/png'))
 const front=item.image.getContext('2d')!.getImageData(0,0,960,960)
 return {image,project,images:[front,back.getImageData(0,0,960,960)],thumbnail:thumb.canvas.toDataURL(),label:({upper:'上装',lower:'下装',overall:'连衣裙'})[kind]}
}
