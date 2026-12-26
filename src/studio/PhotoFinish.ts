import type {Part} from '../modules/garments'
import {shifted,type Pull} from './reshape'
import type {XY} from './photoShape'

export type Finish=NonNullable<Part['photoFinish']>
export type Coating=Finish['base']
export const shades={
 '原照':'#ffffff','金属':'#f6c672','宝石':'#4976b6','珍珠':'#fff5eb','珐琅':'#922d4c','银片':'#e2e5ea','翡翠':'#4dac84','拉丝金':'#edc774'
} as const
export function moveFinish(finish:Finish|undefined,pull:Pull):Finish|undefined{
 if(!finish)return
 return {...finish,marks:finish.marks.map(mark=>({...mark,points:mark.points.map(([x,y])=>{
  const [u,v]=shifted(x,y,pull)
  return [Math.min(1,Math.max(0,u)),Math.min(1,Math.max(0,v))] as XY
 })}))}
}

// Paint in the photo's coordinates. Scan only the strip swept by the brush,
// including both end caps. A later '原照' stroke can restore the photograph.
export function finishMap(finish:Finish|undefined,n:number){
 const map=new Array<Coating>(n*n).fill(finish?.base??'原照')
 for(const mark of finish?.marks??[]){
  const r=mark.radius*n
  let [x,y]=mark.points[0].map(t=>t*n)
  for(const [a,b] of mark.points){
   const u=a*n,v=b*n,dx=u-x,dy=v-y
   const length=dx*dx+dy*dy||1
   const start=Math.max(0,Math.floor(Math.min(y,v)-r)),end=Math.min(n-1,Math.floor(Math.max(y,v)+r))
   for(let j=start;j<=end;j++){
    const cy=j+.5-y
    const lo=dy?Math.min(1,Math.max(0,(cy-r)/dy)):0
    const hi=dy?Math.min(1,Math.max(0,(cy+r)/dy)):1
    const l=Math.max(0,Math.floor(x+Math.min(lo*dx,hi*dx)-r)),right=Math.min(n-1,Math.floor(x+Math.max(lo*dx,hi*dx)+r))
    for(let i=l;i<=right;i++){
     const cx=i+.5-x
     const t=Math.min(1,Math.max(0,(cx*dx+cy*dy)/length))
     if((cx-dx*t)**2+(cy-dy*t)**2<=r*r)map[j*n+i]=mark.material
    }
   }
   x=u;y=v
  }
 }
 return map
}
