// Dedicated, single-thread WASM context. Only the composited foreground is passed in.
self.onmessage=async({data:{files,offline,input,n}})=>{
 try{
  if(!offline)importScripts(files['ort.wasm.min.js'])
  const decode=name=>{
   const raw=atob(files[name]),bytes=new Uint8Array(raw.length)
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
   return bytes
  }
  ort.env.wasm.numThreads=1
  if(offline){
   const wasm=URL.createObjectURL(new Blob([decode('ort-wasm-simd-threaded.wasm')],{type:'application/wasm'}))
   ort.env.wasm.wasmPaths={wasm,mjs:URL.createObjectURL(new Blob([decode('ort-wasm-simd-threaded.mjs')],{type:'text/javascript'}))}
  }else ort.env.wasm.wasmPaths={mjs:files['ort-wasm-simd-threaded.mjs'],wasm:files['ort-wasm-simd-threaded.wasm']}
  const bytes=offline?decode("depth.onnx"):new Uint8Array(await (await fetch(files['depth.onnx'])).arrayBuffer())
  const session=await ort.InferenceSession.create(bytes,{executionProviders:['wasm']})
  const result=await session.run({[session.inputNames[0]]:new ort.Tensor('float32',input,[1,3,n,n])})
  const tensor=result[session.outputNames[0]]
  self.postMessage({depth:tensor.data,width:tensor.dims.at(-1)})
 }catch(e){self.postMessage({error:String(e.stack||e)})}
}
