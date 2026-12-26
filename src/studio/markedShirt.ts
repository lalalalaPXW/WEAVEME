import {z} from 'zod'
import {clothCraft} from './clothCraft'
import shirt from '../../vendor/bridges/clothcraft-shirt.json'
import type {XY} from './drafting'
import {decode} from './media'

// HumanAIGC/Cloth2Tex phase 1, template/reference/3_Tshirt/square.
// Both photos are labelled left to right in image space.
export const labels={ln:'左领点',rn:'右领点',mn:'前领中心',lso:'左肩端',lsi:'左腋下',lpo:'左袖口外侧',lpi:'左袖口内侧',rso:'右肩端',rsi:'右腋下',rpo:'右袖口外侧',rpi:'右袖口内侧',lh:'左下摆',rh:'右下摆'}
export type Key=keyof typeof labels
export type Marks=Partial<Record<Key,XY>>
export const keys=(rear:number)=>(Object.keys(labels) as Key[]).filter(k=>!rear||k!=='mn')
const value=z.number().min(0).max(511)
const file=z.object({imageWidth:z.literal(512),imageHeight:z.literal(512),shapes:z.array(z.object({
 label:z.string(),shape_type:z.literal('point'),points:z.tuple([z.tuple([value,value])])
})).max(13)})
export function readMarks(input:unknown,rear:boolean):Marks{
 const parsed=file.safeParse(input),required=keys(+rear)
 if(!parsed.success||parsed.data.shapes.length!==required.length)throw Error('请使用 512 × 512 对应面的完整短袖点位 JSON')
 const out:Marks={}
 for(const k of required){
  const entry=parsed.data.shapes.find(s=>s.label===k)
  if(!entry)throw Error('缺少'+labels[k])
  out[k]=entry.points[0]
 }
 return out
}
export function shirtFromMarks(sides:Marks[]){
 const draft=structuredClone(shirt)
 const transforms=draft.panels.map((panel,i)=>{
  const m=sides[i]
  if(!m||keys(i).some(k=>!m[k]))throw Error('请先完成正背标注')
  const p=m as Record<Key,XY>
  if(p.lso[0]>=p.rso[0]-40||p.ln[0]>=p.rn[0]||p.lsi[0]>=p.rsi[0]||p.lh[0]>=p.rh[0]||
     p.lsi[1]>=p.lh[1]||p.rsi[1]>=p.rh[1]||p.lpo[0]>=p.lsi[0]||p.rpo[0]<=p.rsi[0])
    throw Error((i?'背面':'正面')+'点位错序，请按画面左右核对肩、腋下和下摆')
  const dx=p.rso[0]-p.lso[0],dy=p.rso[1]-p.lso[1]
  const scale=.54/(dx*dx+dy*dy),sign=i?-1:1
  const a=dx*scale*sign,b=-dy*scale,c=dy*scale*sign,d=dx*scale
  const e=.5-sign*.27-a*p.lso[0]-c*p.lso[1],f=.09-b*p.lso[0]-d*p.lso[1]
  const pos=(k:Key):XY=>{const [x,y]=p[k];return [x*a+y*c+e,x*b+y*d+f]}
  const [l,r]=i?[pos('rn'),pos('ln')]:[pos('ln'),pos('rn')]
  const [x,y]=i?[(l[0]+r[0])/2,(l[1]+r[1])/2+.018]:pos('mn')
  if(x<=l[0]||x>=r[0])throw Error('前领中心需位于两侧领点之间')
  const w=Math.min(.016,(r[0]-x)*.45,(x-l[0])*.45)
  const others:Key[]=i?['lso','lpo','lpi','lsi','lh','rh','rsi','rpi','rpo','rso']:['rso','rpo','rpi','rsi','rh','lh','lsi','lpi','lpo','lso']
  panel.polygon.points=[l,[x-w,y],[x+w,y],r,...others.map(pos)]
  return {a,b,c,d,e,f}
 })
 const template=clothCraft(draft)
 template.assembly!.suggestedMm=null
 const maps=transforms.map(({a,b,c,d,e,f},i)=>{
  const {origin:[u,v]}=template.assembly!.frames[i]
  const scale=template.assembly!.frames[i].offset[1]/draft.panels[i].placement.translation[1]
  return {a:a*scale,b:b*scale,c:c*scale,d:d*scale,e:e*scale+u,f:f*scale+v}
 })
 return {template,maps}
}
export async function dressMarks(sides:{url:string,points:Marks}[]){
 const {template,maps}=shirtFromMarks(sides.map(s=>s.points))
 const photos=await Promise.all(sides.map(s=>decode(s.url)))
 const canvas=document.createElement('canvas')
 const n=canvas.width=canvas.height=1536
 const ctx=canvas.getContext('2d')!
 maps.forEach(({a,b,c,d,e,f},i)=>{
  ctx.save()
  ctx.beginPath()
  for(const [x,y] of template.sections![i])ctx.lineTo(x*n,y*n)
  ctx.closePath()
  ctx.clip()
  ctx.setTransform(a*n,b*n,c*n,d*n,e*n,f*n)
  ctx.drawImage(photos[i],0,0,512,512)
  ctx.restore()
 })
 const bytes=await new Promise<Uint8Array>((resolve,reject)=>canvas.toBlob(blob=>blob?blob.arrayBuffer().then(v=>resolve(new Uint8Array(v)),reject):reject(Error('生成双面布样失败'))))
 const source=document.createElement('canvas')
 source.width=1024;source.height=512
 photos.forEach((im,i)=>source.getContext('2d')!.drawImage(im,i*512,0))
 const raw=await new Promise<Blob>((resolve,reject)=>source.toBlob(b=>b?resolve(b):reject(Error('无法保存双面原图'))))
 return {template,bytes,source:new File([raw],'正背平铺图.png',{type:'image/png'})}
}
