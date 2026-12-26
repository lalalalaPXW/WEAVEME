import {expect,it} from 'vitest'
import {imhexPattern,inspectGarment} from '../src/studio/glbLayout'
import {neutral,projection} from '../src/studio/motionFit'
import {pattern} from '../src/modules/garments'

function glb(changes:Record<string,unknown>={}){
 const data={
  asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],
  buffers:[{byteLength:42}],bufferViews:[{buffer:0,byteLength:36},{buffer:0,byteLength:6,byteOffset:36}],
  accessors:[{count:3,componentType:5126,type:'VEC3',bufferView:0},{count:3,componentType:5123,type:'SCALAR',bufferView:1}],
  meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],...changes
 }
 const raw=JSON.stringify(data)
 const json=new TextEncoder().encode(raw.padEnd(Math.ceil(raw.length/4)*4))
 const packet=new Uint8Array(json.length+72),v=new DataView(packet.buffer)
 const n=json.length
 ;[0x46546c67,2,packet.length,n,0x4e4f534a].forEach((x,i)=>v.setUint32(4*i,x,true))
 packet.set(json,20);v.setUint32(n+20,44,true);v.setUint32(n+24,0x004e4942,true)
 packet.set([0,0,1,0,2,0],n+64)
 return packet
}
it('reads the bundled ImHex definitions and reports relative ranges on a subarray',()=>{
 expect(imhexPattern).toContain('gltf_chunk_type_t')
 const bytes=glb(),padded=new Uint8Array(bytes.length+3)
 padded.set(bytes,3)
 const data=inspectGarment(padded.subarray(3))
 expect(data).toMatchObject({vertices:3,triangles:1,parts:1,images:0,binaryBytes:44})
 expect(data.ranges[0]).toMatchObject({begin:bytes.length-44,stride:12,extent:36})
})
it('rejects external URIs and unsupported animated scenes before loading',()=>{
 expect(()=>inspectGarment(glb({images:[{uri:'never-fetch.png'}]}))).toThrow(/外部/)
 expect(()=>inspectGarment(glb({animations:[{}]}))).toThrow(/静态/)
 expect(()=>inspectGarment(glb({nodes:[{mesh:0,children:[0]}]}))).toThrow()
})
it('rejects oversized strides, broken triangles and wrong container lengths',()=>{
 expect(()=>inspectGarment(glb({bufferViews:[{buffer:0,byteLength:36,byteStride:40}]}))).toThrow()
 const bytes=glb()
 bytes[bytes.length-4]=3
 expect(()=>inspectGarment(bytes)).toThrow(/顶点/)
 expect(()=>inspectGarment(glb().slice(0,-1))).toThrow()
})
const joints=Array.from({length:33},(_,i)=>({x:i%2?.62:.38,y:i<13?.22:i<15?.39:i<25?.55:i<27?.73:.94,z:0,visibility:1}))
const shoulder={x:0,y:0,z:.04,u:.5,v:.15,light:1}
it('adjusts a single fitted layer using shoulder width and preserves the other projection',()=>{
 const t={...pattern(0),photoFit:'overall' as const,sections:[[[0,0],[1,0],[1,1],[0,1]] as [number,number][]]}
 const a=projection(joints,1000,1000,t,neutral)!,b=projection(joints,1000,1000,t,{...neutral,x:20,y:-10})!
 const one={x:0,y:0,z:0},two={...one}
 b(shoulder,two);a(shoulder,one)
 expect(two.x-one.x).toBeCloseTo(48);expect(two.y-one.y).toBeCloseTo(-24)
 expect(two.z).toEqual(one.z)
})
it('fits each new pose and hides the overlay when shoulders leave the image',()=>{
 const t=pattern(0)
 const a=projection(joints,800,960,t,neutral)!,b=projection(joints.map(p=>({...p,x:p.x+.1})),800,960,t,neutral)!
 const one={x:0,y:0,z:0},two={...one}
 a(shoulder,one);b(shoulder,two)
 expect(two.x-one.x).toBeCloseTo(80)
 expect(projection([],800,960,t,neutral)).toBeUndefined()
 expect(projection(joints.map(p=>({...p,visibility:0})),800,960,t,neutral)).toBeUndefined()
})
it('maps a long single-panel couture outline down to ankle height',()=>{
 const t=pattern(0)
 t.traced=true;t.sections=[[[0,0],[1,0],[1,1],[0,1]]]
 t.couture={shape:'裹身长衣',lapel:'净边',fabric:'羊毛呢',trim:'流苏',direction:'偏左',volume:'自然',length:'长',base:'#ffffff',lining:'#ffffff',accent:'#ffffff',seed:1,sash:false,drop:.07,slope:.04,sites:['摆']}
 const fit=projection(joints,1000,1000,t,neutral)!
 const point={x:0,y:0,z:0}
 fit({...shoulder,v:1},point)
 expect(point.y).toBeCloseTo(940)
})
