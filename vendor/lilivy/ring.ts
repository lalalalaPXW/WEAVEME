// SPDX-License-Identifier: GPL-3.0-or-later
// WEAVEME TypeScript port of G-Lore/lilivy-jewelry-studio ring_profile.cpp
// and ring_size.cpp at 8e8a5ffdbc94a172f14bb4a7318d81788fd3e56c.
// Modified for sampled circular arcs and millimetre input. See lilivy-LICENSE.txt.
export const profiles=['half-round','comfort','flat','flat-comfort','knife-edge','court'] as const
export type Band={profile:typeof profiles[number],diameter:number,width:number,thickness:number}
export function sizes(d:number){
 const circumference=d*Math.PI
 if(!(circumference>=36&&circumference<=80))throw Error('戒圈内周长超出支持范围')
 const us=Math.round((d-11.63)/.8128*4)/4
 const jp=Math.round((d-13)*3+1)
 const halves=Math.round(2*(circumference-37.5)/1.25)
 return {circumference,iso:Math.round(circumference),us:us>=0&&us<=16?us:null,jp:jp>=1&&jp<=30?jp:null,
  uk:halves>=0&&halves<52?String.fromCharCode(65+Math.floor(halves/2))+(halves%2?'½':''):null}
}
type Point=[number,number]
export function outline({profile,diameter,width,thickness:t}:Band){
 sizes(diameter)
 if(!profiles.includes(profile)||!(width>=1&&width<=20&&t>=.5&&t<=10&&t<=2*width))throw Error('戒壁厚度不能超过带宽的两倍')
 const h=width/2,r=diameter/2
 const rise=['comfort','flat-comfort','court'].includes(profile)?.25*t:0
 const top=profile==='knife-edge'?t/3:profile==='flat'||profile==='flat-comfort'?t:
  Math.max(t-h,rise+t*(profile==='court'?.125:profile==='comfort'?.25:.2))
 function arc(edge:number,center:number):Point[]{
  const delta=center-edge
  if(Math.abs(delta)<1e-8)return [[r+edge,-h],[r+edge,h]]
  const radius=(h*h+delta*delta)/(2*delta)
  const angle=Math.asin(h/radius)
  return Array.from({length:33},(_,i)=>{
   if(i===0||i===32)return [r+edge,i===0?-h:h]
   const a=(i/16-1)*angle
   return [r+center+radius*(Math.cos(a)-1),radius*Math.sin(a)]
  })
 }
 const outside:Point[][]=profile==='knife-edge'?[[[r+top,-h],[r+t,0]],[[r+t,0],[r+top,h]]]:[arc(top,t)]
 const inner=arc(rise,0).reverse()
 const right:Point[]=[[r+top,h],[r+rise,h]]
 const left:Point[]=[[r+rise,-h],[r+top,-h]]
 return [...outside,right,inner,left]
}
