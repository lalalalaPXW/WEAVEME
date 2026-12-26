import type {Project} from '../contracts'
export function resizePattern(source:Project['template'],width:number,hem:number,length:number){
 const t=structuredClone(source)
 t.referenceMm=null
 const lower=['cut8','cut9'].includes(t.id)
 for(const r of t.regions){
  if(!r.id.endsWith('0'))continue
  const q=r.outline
  if(!lower&&q.length===24){
   const y0=q[6][1],y1=q.at(-2)![1],center=(y0+y1)/2
   const scale=Math.min(1,...q.slice(6,-1).map(([,y])=>y===center?1:y<center?(length-.421)/(center-y):(.995-length)/(y-center)))
   for(let i=6;i<=22;i++)q[i]=[.5+hem*(.5-(i-6)/16),length+(q[i][1]-center)*scale]
   q[5][0]=.5+width/2;q.at(-1)![0]=.5-width/2
   continue
  }
  const middle=lower?.32:.39
  for(const v of q){
   if(v[1]<middle-.001)continue
   const bottom=v[1]>.42
   if(bottom)v[1]=length
   if(Math.abs(v[0]-.5)>.1)v[0]=.5+Math.sign(v[0]-.5)*(bottom?hem:width)/2
  }
 }
 // Keep the two sleeve roots on the edited armholes in the flat pattern too.
 if(!lower&&t.id!=='cut2')for(const side of ['front','back']){
  const panels=t.regions.filter(a=>a.side===side)
  if(panels[1]?.outline.length===5&&panels[2]?.outline.length===5){
   panels[1].outline[4]=[...panels[0].outline.at(-1)!]
   panels[2].outline[4]=[...panels[0].outline[5]]
  }
 }
 return t
}
