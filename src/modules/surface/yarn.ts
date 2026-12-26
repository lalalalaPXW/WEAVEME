const tiles=new Map<string,Uint8ClampedArray>()
export function yarnField(fabric:string){
 const cached=tiles.get(fabric)
 if(cached)return cached
 const data=new Uint8ClampedArray(192*192*4)
 let seed=341
 const noise=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296-.5
 const yarn=Array.from({length:192},noise)
 for(let y=0;y<192;y++)for(let x=0;x<192;x++){
  const i=4*(y*192+x),warp=Math.sin(x*Math.PI/2),weft=Math.sin(y*Math.PI/2)
  let v=warp*10+weft*7+noise()*29
  if(fabric==='缎面')v=.3*v+4*Math.sin(Math.PI*(x+y)/2)
  if(fabric==='绗缝尼龙')v=.22*v+warp*weft*3
  if(fabric==='牛仔斜纹')v=warp*weft*8+27*Math.sin((x+2*y)*Math.PI/4)+noise()*26
  if(fabric==='羊毛呢')v=noise()*69+14*Math.sin((x+y)*Math.PI/6)
  if(fabric==='亚麻混纺')v=warp*16+weft*14+(yarn[x]+yarn[y])*43+noise()*36
  if(fabric==='运动网眼')v+=(Math.hypot((x+(y%16<8?4:0))%8-4,y%8-4)<2?-62:8)
  if(fabric==='棉涤混纺')v=v*.55+Math.sin((x+y)*Math.PI/3)*9
  if(fabric==='粗花呢'){
   const tuft=yarn[(Math.floor(x/3)+17*Math.floor(y/5))%192]
   v=noise()*88+tuft*112+(warp+weft)*15+11*Math.sin(x+y*.75)
  }
  data[i]=data[i+1]=data[i+2]=v>0?255:0
  data[i+3]=Math.abs(v)
 }
 tiles.set(fabric,data)
 return data
}
