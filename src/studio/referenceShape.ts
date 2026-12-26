import {object,pattern} from '../modules/garments'
import type {Project,Batch} from '../contracts'
import {newRail,type Point} from './rails'
import {simplifyStroke} from './railEdit'
import {draftTemplate} from './drafting'
import {isolate,boundary,type XY} from './photoShape'
import {decode} from './media'

export async function shapeSample(src:string){
 const image=await decode(src)
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=320
 const c=canvas.getContext('2d')!,scale=320/Math.max(image.width,image.height)
 const w=image.width*scale,h=image.height*scale
 // Use a square coordinate system without adding synthetic border colours.
 canvas.width=Math.max(1,Math.round(w));canvas.height=Math.max(1,Math.round(h))
 c.drawImage(image,0,0,canvas.width,canvas.height)
 return c.getImageData(0,0,canvas.width,canvas.height)
}
export function silhouette(sample:ImageData,threshold:number):XY[]{
 const {width:w,height:h}=sample
 const path=boundary(isolate(sample,threshold),w,h)
 const x=path.map(a=>a[0]*w),y=path.map(a=>a[1]*h)
 const left=Math.min(...x),top=Math.min(...y)
 const dx=Math.max(...x)-left,dy=Math.max(...y)-top
 if(dx<8||dy<8||dx>=w*.998&&dy>=h*.998)throw Error('请留出背景边缘，换成单件平铺图或透明图')
 const scale=.84/Math.max(dx,dy)
 return path.map((_,i)=>[.5+(x[i]-left-dx/2)*scale,.5+(y[i]-top-dy/2)*scale])
}
export function traceDraft(p:Project,points:XY[],kind:'裁片'|'吊坠'|'耳坠'|'手镯',chain:boolean){
 const ops:Batch['operations']=[]
 if(kind==='裁片'){
  const t=draftTemplate(pattern(0),[points])
  ops.push({type:'template',template:t},{type:'edit',target:'zone0',patch:{seams:[]}},{type:'textile',textile:null,assets:[]})
  return {ops,target:'zone0',changes:['按外轮廓生成单片 · '+points.length+' 点','将替换现有版型、照片面料和裁线。前后同形，未识别内孔、真实缝边和尺寸。']}
 }
 const start=points.reduce((best,q,i)=>q[1]<points[best][1]?i:best,0)
 const line=points.slice(start).concat(points.slice(0,start))
 const nodes=simplifyStroke(line.map(([x,y]):Point=>[(x-.5)*80,(y-.5)*80,0]),32)
 const base=newRail('素环')
 const item=object('brooch',kind,'front0',p.parts.length)
 item.rails=[{...base,nodes,nurbs:nodes.map(()=>1),mode:chain?'链条':'圆线',radius:chain?4:1.5}]
 item.color='#ceb48c'
 ops.push({type:'add',part:item})
 return {ops,target:item.id,changes:['新增'+kind+' · '+(chain?'26 节链':'空心线环')+' · '+nodes.length+' 个控制点','只取外轮廓。金属、截面和厚度为初始设计值，可在首饰工坊回改。']}
}
