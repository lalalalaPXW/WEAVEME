import type {Rail} from './rails'

export type Station=NonNullable<Rail['loft']>[number]
export function profiles(r:Rail){
 const start:Station={at:0,gain:1,turn:0,aspect:1,rays:r.profile??Array<number>(16).fill(1)}
 const end={...start,at:r.closed?50:100,rays:r.endProfile??start.rays}
 const result=[start,...r.loft??[],end]
 if(r.closed)result.push({...start,at:100})
 return result.sort((a,b)=>a.at-b.at)
}
export function interpolate(stops:Station[],at:number):Station{
 const n=stops.findIndex(s=>s.at>=at)
 if(n<0)return stops[stops.length-1]
 if(!n||stops[n].at===at)return stops[n]
 const a=stops[n-1],b=stops[n]
 const u=(at-a.at)/(b.at-a.at)
 const mix=(x:number,y:number)=>x+(y-x)*u*u*(3-2*u)
 return {at,gain:mix(a.gain,b.gain),aspect:mix(a.aspect,b.aspect),turn:mix(a.turn,b.turn),rays:a.rays.map((x,i)=>mix(x,b.rays[i]))}
}
export function addStation(r:Rail){
 const stops=profiles(r)
 let i=1
 for(let k=2;k<stops.length;k++)if(stops[k].at-stops[k-1].at>stops[i].at-stops[i-1].at)i=k
 const at=Math.round((stops[i-1].at+stops[i].at)/2)
 return [...r.loft??[],{...interpolate(stops,at)}]
}
