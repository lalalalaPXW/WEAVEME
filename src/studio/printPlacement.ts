import type {Project} from '../contracts'
import type {Part} from '../modules/garments'
import {fitsPanel} from '../modules/design-engine'
import {flatDrapes,usesBodyCloth} from '../modules/surface'
import {decode} from './media'

type Ring=[number,number][]
// An integral image makes it cheap to check each candidate's entire area.
// Keep a margin around the emblem so a small drag stays clear of the trim.
export function printPlacement(part:Part,rings:Ring[],mask:ImageData){
 const n=mask.width,pitch=n+1
 if(n!==mask.height||n<40||!rings.length)return
 const blocked=new Uint32Array(pitch*pitch)
 for(let y=0;y<n;y++){
  let count=0
  for(let x=0;x<n;x++){
   if(mask.data[4*(y*n+x)+3]<232)count++
   blocked[(y+1)*pitch+x+1]=blocked[y*pitch+x+1]+count
  }
 }
 const [cx,cy]=part.anchorXY
 for(let width=Math.min(Math.floor(part.sizeXY[0]*n/2),Math.floor(n/2)-1);width>=Math.ceil(.025*n);width--){
  const size=2*width/n
  let best=Infinity
  let choice:Pick<Part,'anchorXY'|'sizeXY'>|undefined
  const radius=width+Math.ceil(.007*n)
  for(let y=radius;y<=n-radius;y++)for(let x=radius;x<=n-radius;x++){
   const start=(y-radius)*pitch,end=(y+radius)*pitch,a=x-radius,b=x+radius
   if(blocked[end+b]-blocked[end+a]-blocked[start+b]+blocked[start+a])continue
   const score=(x/n-cx)**2+(y/n-cy)**2
   if(score>=best)continue
   const box:Pick<Part,'anchorXY'|'sizeXY'>={anchorXY:[x/n,y/n],sizeXY:[size,size]}
   if(!rings.some(ring=>fitsPanel({...part,...box},ring)))continue
   choice=box;best=score
  }
  if(choice)return choice
 }
}

export async function placeOnCloth(p:Project,part:Part,side:string){
 const layers=p.drapes?.filter(l=>l.visible&&l.side===side&&!usesBodyCloth(p,l))
 if(!p.template.sections||!layers?.length)return
 const src=flatDrapes(layers,side)
 if(!src)return
 const overlay=await decode(src)
 const n=192,c=document.createElement('canvas')
 c.width=c.height=n
 const g=c.getContext('2d')!
 const rings=p.template.sections.map(r=>r.map(([x,y]):[number,number]=>[side==='back'?1-x:x,y]))
 for(const ring of rings){
  g.beginPath()
  for(const [x,y] of ring)g.lineTo(x*n,y*n)
  g.closePath();g.fill()
 }
 g.globalCompositeOperation='destination-out'
 g.drawImage(overlay,0,0,n,n)
 for(const other of p.parts){
  if(!other.visible||other.kind==='fabric'||!other.regionId.startsWith(side))continue
  g.save()
  g.translate(other.anchorXY[0]*n,other.anchorXY[1]*n)
  g.rotate(other.rotationDeg*Math.PI/180)
  const [w,h]=other.sizeXY.map(x=>x*n)
  g.fillRect(-w/2,-h/2,w,h);g.restore()
 }
 return printPlacement(part,rings,g.getImageData(0,0,n,n))
}
