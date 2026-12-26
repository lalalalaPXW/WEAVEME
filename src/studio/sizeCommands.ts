import type {Project} from '../contracts'
import {resizePattern} from './patternSize'

type Template=Project['template']
export const sizeWords=/袖长|袖口宽|衣长|裙长|裤长|下摆|腰宽|腰部宽度|围宽/
function measurements(t:Template){
 const q=t.regions[0]?.outline
 if(t.traced||t.sections||t.assembly||!/^cut(?:[0-9]|1[01])$/.test(t.id)||!q||![9,12,24].includes(q.length))return
 const top=Math.min(...q.slice(0,5).map(v=>v[1]))
 const bottom=q.length===24?(q[6][1]+q.at(-2)![1])/2:q[6][1]
 return {top,length:bottom-top,hem:2*q[6][0]-1,width:2*q[5][0]-1}
}
function sleeve(t:Template){
 const q=t.regions[1]?.outline
 if(!q||q.length!==5||['cut2','cut8','cut9'].includes(t.id))return
 return {sleeve:Math.hypot(q[2][0]+q[3][0]-q[0][0]-q[4][0],q[2][1]+q[3][1]-q[0][1]-q[4][1])/2,
  cuff:Math.hypot(q[3][0]-q[2][0],q[3][1]-q[2][1])}
}
function lengthName(t:Template){
 return t.id==='cut8'?'裤长':['cut6','cut9'].includes(t.id)?'裙长':'衣长'
}
export function sizeExample(t:Template){
 const m=measurements(t)
 if(!m)return []
 const length=m.top+m.length*.9>=.48?'缩短':'加长'
 return [lengthName(t)+length+'10%，下摆'+(m.hem*1.08<=.96?'放宽':'收窄')+'8%',...(sleeve(t)?['袖长缩短10%，袖口宽收窄8%']:[])]
}
export function sizeChanges(a:Template,b:Template){
 const prev=measurements(a),next=measurements(b)
 if(!prev||!next||a.id!==b.id)return []
 const changes:string[]=[]
 for(const key of ['length','width','hem'] as const){
  const label={length:lengthName(a),width:'腰宽',hem:'下摆总宽'}[key]
  const ratio=100*(next[key]/prev[key]-1)
  if(Math.abs(ratio)>.0001)changes.push(label+' '+(ratio>0?'+':'')+Number(ratio.toFixed(2))+'%（相对当前版型）')
 }
 const l=sleeve(a),r=sleeve(b)
 if(l&&r)for(const key of ['sleeve','cuff'] as const){
  const delta=(r[key]/l[key]-1)*100
  if(Math.abs(delta)>.001)changes.push((key==='sleeve'?'袖长':'袖口宽')+' '+(delta>0?'+':'')+Number(delta.toFixed(2))+'%（相对当前版型）')
 }
 if(a.referenceMm&&!b.referenceMm)changes.push('原尺寸基准将清空，需重新标定')
 return changes
}
export function resizeByCommand(t:Template,clauses:string[]){
 const m=measurements(t)
 if(!m)throw Error('仅支持标准版型。照片和自绘裁片请在画布上调整。')
 const seen=new Set<string>()
 const arm={sleeve:1,cuff:1}
 for(const s of clauses){
  const match=s.match(/^(?:请|帮我)?(?:把|将)?(袖长|袖口宽|衣长|裙长|裤长|下摆(?:总宽|宽度)?|腰宽|腰部宽度|围宽)\s*(缩短|加长|延长|放宽|加宽|收窄|缩窄)\s*(\d{1,3}(?:\.\d{1,2})?)\s*[%％]$/)
  if(!match)throw Error('请按相对比例调整，例如「'+sizeExample(t)[0]+'」。')
  const [,name,verb,amount]=match
  if(name==='袖长'||name==='袖口宽'){
   const k=name==='袖长'?'sleeve':'cuff'
   if(!sleeve(t)||seen.has(k)||!+amount||+amount>40||(k==='sleeve')!==/缩短|加长|延长/.test(verb))
    throw Error('请选择有袖的标准款，每个部位调整一次，幅度不超过 40%。')
   seen.add(k);arm[k]=1+(/缩短|收窄|缩窄/.test(verb)?-1:1)*Number(amount)/100
   continue
  }
  const key=name.endsWith('长')?'length':name.startsWith('下摆')?'hem':'width'
  if(key==='length'&&name!==lengthName(t))throw Error('当前版型请调整'+lengthName(t)+'。')
  if((key==='length')!==/缩短|加长|延长/.test(verb)||!+amount||seen.has(key))throw Error('请为每个部位指定一次有效的长度或宽度调整。')
  seen.add(key)
  m[key]*=1+(/缩短|收窄|缩窄/.test(verb)?-1:1)*Number(amount)/100
 }
 const y=m.top+m.length
 if(m.width<.32||m.width>.74||m.hem<.3||m.hem>.96||y<.48||y>.98)throw Error('调整超出版型范围，请减小幅度。下摆位置须在画布的 48% 至 98% 之间，腰宽 32% 至 74%，下摆总宽 30% 至 96%。')
 const next=resizePattern(t,m.width,m.hem,y)
 if(arm.sleeve!==1||arm.cuff!==1||seen.has('width'))for(const r of next.regions){
  if(!/[12]$/.test(r.id))continue
  // Native front and rear sleeve outlines can alias before the first save.
  const q=r.outline=r.outline.map(([x,y]):[number,number]=>[x,y])
  const source=t.regions.find(s=>s.id===r.id)!.outline
  // Preserve sleeve length across later waist edits. When the cuff is
  // already against the canvas edge, rotate the sleeve around its root.
  const axes=[0,1].map(i=>{
   const root=(q[0][i]+q[4][i])/2,center=(q[2][i]+q[3][i])/2
   const origin=(source[0][i]+source[4][i])/2
   return {root,center,offset:(center-origin)*arm.sleeve}
  })
  if(seen.has('width')){
   const [x,y]=axes,half=Math.abs(q[2][0]-q[3][0])*arm.cuff/2
   const dx=Math.max(.002+half,Math.min(.998-half,x.root+x.offset))-x.root
   const square=x.offset*x.offset+y.offset*y.offset-dx*dx
   if(square<=0)throw Error('调整后袖口超出画布，请减小幅度。')
   x.offset=dx;y.offset=Math.sqrt(square)
  }
  for(const [i,{root,center,offset}] of axes.entries()){
   for(const edge of [2,3]){
    const v=root+offset+(q[edge][i]-center)*arm.cuff
    if(v<.001999||v>.998001)throw Error('袖口超出画布，请缩小调整幅度。')
    q[edge][i]=v
   }
  }
  if(q[2][1]<=q[1][1]+.01||q[3][1]<=q[4][1]-.05)throw Error('袖口过近或发生翻折，请减小调整幅度。')
 }
 return next
}
