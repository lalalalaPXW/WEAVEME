// A single exposure cannot recover the underlying fabric. Replace the
// sampled low-chroma ground with a neutral veil, preserving coloured yarns.
export type Ground=[number,number,number]
export function sheerPixels(src:Uint8ClampedArray,swatches:Ground[],tolerance:number,opacity:number,threads:Ground[]=[],veil:Ground=[229,228,222]){
 const out=src.slice()
 // Estimate thread coverage in mixed border pixels using paired samples.
 // Discard near-identical colours. The data cannot separate those reliably.
 const pairs=swatches.flatMap(bg=>threads.map(fg=>{
  const x=fg[0]-bg[0],y=fg[1]-bg[1],z=fg[2]-bg[2]
  return {bg,fg,x,y,z,d:x*x+y*y+z*z}
 }).filter(p=>p.d>=24**2))
 const ramp=(x:number)=>Math.min(1,Math.max(0,x))
 for(let i=0;i<src.length;i+=4){
  if(!src[i+3])continue
  const r=src[i],g=src[i+1],b=src[i+2],light=(r+2*g+b)/4
  let match=0
  for(const [u,v,w] of swatches){
   const delta=light-(u+2*v+w)/4
   const d=(r-u-delta)**2+(g-v-delta)**2+(b-w-delta)**2+.12*delta*delta
   match=Math.max(match,ramp(2-Math.sqrt(d)/tolerance))
  }
  if(!swatches.length){
   const chroma=Math.max(r,g,b)-Math.min(r,g,b)
   match=ramp((2.18*tolerance-chroma)/(.60*tolerance))*ramp((light-50)/52)*ramp((r-g+22)/22)
   // Preserve the pink petals that have a green-channel dip even at low saturation.
   match*=1-ramp((Math.min(r,b)-g-6)/10)
  }
  let coverage=0,thread:Ground|undefined,best=Math.min(27,tolerance*.7)**2
  for(const pair of pairs){
   const {bg,x,y,z,d}=pair
   const u=r-bg[0],v=g-bg[1],w=b-bg[2]
   const t=ramp((x*u+y*v+z*w)/d)
   const error=(u-t*x)**2+(v-t*y)**2+(w-t*z)**2
   if(error<best){best=error;coverage=t;thread=pair.fg}
  }
  if(thread){
   const alpha=coverage+(1-coverage)*opacity
   for(let c=0;c<3;c++)out[i+c]=alpha?(thread[c]*coverage+veil[c]*(1-coverage)*opacity)/alpha:0
   out[i+3]=src[i+3]*alpha
   continue
  }
  for(const fg of threads){
   const d=Math.hypot(fg[0]-r,fg[1]-g,fg[2]-b)
   match*=ramp((d-5)/15)
  }
  const k=match*match*(3-2*match)
  for(let c=0;c<3;c++)out[i+c]=src[i+c]*(1-k)+veil[c]*k
  out[i+3]=src[i+3]*(1-k*(1-opacity))
 }
 return out
}
