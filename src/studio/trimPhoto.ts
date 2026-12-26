import type {Batch,Project} from '../contracts'
import {uid} from '../modules/garments'
import {decode} from './media'

// A geometric cut alone would reappear on reopening the photo editor.
// Bake the current single-piece finish into an editable, trimmed PNG on
// each face, keeping the original photo and its declared usage as sources.
export async function trimPhoto(p:Project,urls:Record<string,string>,batch:Batch){
 const shape=batch.operations.find(op=>op.type==='template')?.template
 const ring=shape?.sections?.[0],textile=p.textile
 if(!ring||!textile||!shape.photoFit||shape.sections?.length!==1)throw Error('请先迁移单片照片上装')
 const files:Record<string,Uint8Array>={},assets:Project['assets']=[],sources:Project['assets']=[]
 const contour=ring
 async function clip(id:string,back:boolean){
  const current=p.assets.find(a=>a.id===id)
  if(!current||!urls[id]||current.photoLayers?.length!==1)throw Error('仅支持单片图样，分片款请在照片编辑器内剪开')
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=960
  const ctx=canvas.getContext('2d')!
  ctx.beginPath()
  for(const [x,y] of contour)ctx.lineTo((back?1-x:x)*960,y*960)
  ctx.closePath();ctx.clip()
  ctx.drawImage(await decode(urls[id]),0,0,960,960)
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve))
  if(!blob)throw Error('裁片图像生成失败')
  const buffer=await blob.arrayBuffer()
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('')
  const image=uid(),surface=uid(),bytes=new Uint8Array(buffer)
  const source=back?'背面裁短.png':'正面裁短.png'
  const meta={source,sha256,usage:current.usage,parent:current.parent}
  files[image]=files[surface]=bytes
  sources.push({...meta,id:image})
  assets.push({...meta,id:surface,photoLayers:[{image,x:0,y:0,w:1,h:1,name:current.photoLayers[0].name}]})
  return surface
 }
 const assetId=await clip(textile.assetId,false)
 const rearId=textile.rearId?await clip(textile.rearId,true):undefined
 const cmd:Batch={...batch,operations:[...batch.operations,{type:'photoSources',assets:sources},{type:'textile',assets,textile:{...textile,assetId,rearId}}]}
 return {cmd,files}
}
