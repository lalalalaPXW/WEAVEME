import {inverse,type Pull} from './reshape'

export function remapDepth(data:number[]|undefined,pull:Pull){
 return data?.map((_,i)=>{
  const [x,y]=inverse((i%64+.5)/64,(Math.floor(i/64)+.5)/64,[pull])
  return data[Math.min(63,Math.max(0,Math.floor(y*64)))*64+Math.min(63,Math.max(0,Math.floor(x*64)))]
 })
}
export async function estimateDepth(image:HTMLCanvasElement,signal:AbortSignal){
 const n=266,c=document.createElement('canvas')
 c.width=c.height=n
 const ctx=c.getContext('2d')!
 ctx.drawImage(image,0,0,n,n)
 const rgba=ctx.getImageData(0,0,n,n).data
 const input=new Float32Array(n*n*3)
 for(let k=0;k<3;k++)for(let i=0;i<n*n;i++){
  const a=rgba[i*4+3]/255
  input[k*n*n+i]=(a*rgba[i*4+k]/255+(1-a)*.52-[.485,.456,.406][k])/[.229,.224,.225][k]
 }
 const embedded=(window as Window & {depthAssets?:Record<string,string>}).depthAssets
 const local=embedded?URL.createObjectURL(new Blob([atob(embedded['ort.wasm.min.js']),'\n',atob(embedded['infer.js'])],{type:'text/javascript'})):undefined
 const paths=embedded??Object.fromEntries(['infer.js','ort.wasm.min.js','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','depth.onnx'].map(f=>[f,new URL('depth/'+f,location.href).href]))
 let worker:Worker|undefined,timer=0
 try{
  const {depth,width}=await new Promise<{depth:Float32Array,width:number}>((resolve,reject)=>{
   const w=worker=new Worker(local??paths['infer.js'])
   signal.onabort=()=>reject(Error('cancelled'))
   timer=window.setTimeout(()=>reject(Error('depth timeout')),20000)
   w.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data)
   w.onerror=e=>reject(Error(e.message))
   w.postMessage({input,n,offline:!!local,files:paths},[input.buffer])
  })
  if(!width||depth.length!==width*width)throw Error('invalid depth')
  const values:number[]=[]
  for(let i=0;i<depth.length;i++){
   const x=i%width,y=Math.floor(i/width)
   if(rgba[4*(Math.floor(x*n/width)+Math.floor(y*n/width)*n)+3]>160)values.push(depth[i])
  }
  values.sort((a,b)=>a-b)
  const lo=values[Math.floor(values.length*.03)],hi=values[Math.floor(values.length*.97)]
  if(!(hi>lo))throw Error('flat depth')
  return Array.from({length:4096},(_,i)=>{
   let sum=0,count=0
   const x=Math.floor((i%64+.5)*width/64),y=Math.floor((Math.floor(i/64)+.5)*width/64)
   for(let a=Math.max(0,y-3);a<=Math.min(width-1,y+3);a++)for(let b=Math.max(0,x-3);b<=Math.min(width-1,x+3);b++){
    sum+=depth[a*width+b];count++
   }
   return Math.round(255*Math.max(0,Math.min(1,(sum/count-lo)/(hi-lo))))
  })
 }finally{
  signal.onabort=null;clearTimeout(timer);worker?.terminate()
  if(local)URL.revokeObjectURL(local)
 }
}
