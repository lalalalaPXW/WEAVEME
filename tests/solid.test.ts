import {interlock,chainPath} from '../src/studio/ChainFit'
import {expect,it} from 'vitest'
import * as T from 'three'
import {draftTemplate,joinEdges,moveJoint,curveEdge,type XY} from '../src/studio/drafting'
import {checkGLB,deform} from '../src/studio/Solid'
import {fresh} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import type {Batch} from '../src/contracts'

it('rejects invalid GLB headers and non-embedded buffers',()=>{
 expect(()=>checkGLB(new Uint8Array(32))).toThrow(/GLB/)
 const json=new TextEncoder().encode(JSON.stringify({meshes:[{}],buffers:[{uri:'file.bin'}]}))
 const bytes=new Uint8Array(20+json.length)
 bytes.set(json,20)
 const v=new DataView(bytes.buffer)
 ;[0x46546c67,2,bytes.length,json.length,0x4e4f534a].forEach((n,i)=>v.setUint32(i*4,n,true))
 expect(()=>checkGLB(bytes)).toThrow(/内嵌/)
})
it('limits pulls to the hit surface and restores the mesh after preview',()=>{
 const g=new T.Group(),m=new T.Mesh(new T.BoxGeometry(1,1,1,6,6,6))
 g.add(m)
 const preview=deform(g,[])
 const a=m.geometry.attributes.position,raw=a.array.slice()
 preview.draw({center:[0,0,.5],delta:[.1,0,0],radius:.25})
 expect(a.array).not.toEqual(raw)
 for(let i=0;i<a.count;i++)if(a.getZ(i)<0)expect(a.getX(i)).toBe(raw[i*3])
 preview.draw()
 expect(a.array).toEqual(raw)
})
it('aligns facing edges and rejects self-intersections',()=>{
 const rings:XY[][]=[[[.2,.2],[.5,.2],[.5,.5],[.2,.5]],[[.6,.2],[.8,.2],[.8,.5],[.6,.5]]]
 const next=joinEdges(rings,[0,1],[1,3])
 expect(next[1][0]).toEqual(next[0][1])
 expect(next[1][3]).toEqual(next[0][2])
 expect(draftTemplate(fresh().template,next).sections).toHaveLength(2)
 expect(()=>draftTemplate(fresh().template,[[[0,0],[1,1],[0,1],[1,0]]])).toThrow()
})
it('previews imported solids, protects locked models and undoes replacement',()=>{
 const p=fresh(),e=new DesignEngine(p)
 const command=(operations:Batch['operations']):Batch=>({id:'solid'+e.getSnapshot().revision,baseRevision:e.getSnapshot().revision,projectId:p.id,operations})
 const model={assetId:'mesh',locked:false}
 const b=command([{type:'model',model,asset:{id:'mesh',source:'model.glb',sha256:'a'.repeat(64),usage:'personal'}}])
 expect(e.preview(b).model).toEqual(model)
 expect(e.getSnapshot().model).toBeUndefined()
 e.execute(b,0)
 e.execute(command([{type:'model',model:{...model,locked:true}}]))
 expect(()=>e.preview(command([{type:'model',model:null}]))).toThrow(/锁定/)
 e.undo()
 e.execute(command([{type:'model',model:null}]))
 expect(e.getSnapshot().assets).toHaveLength(0)
 e.undo()
 expect(e.getSnapshot().model).toEqual(model)
})

it('folds one side about a world-space crease without moving the stationary side',()=>{
 const root=new T.Group(),plane=new T.Mesh(new T.PlaneGeometry(1,1,8,8))
 root.add(plane)
 const {draw}=deform(root,[])
 draw({center:[0,0,0],delta:[1,0,0],radius:.1,fold:{normal:[0,0,1],angle:90}})
 const pos=plane.geometry.attributes.position
 expect(pos.getZ(0)).toBeCloseTo(.5)
 expect(pos.getY(0)).toBeCloseTo(0)
 expect(pos.getY(pos.count-1)).toBeCloseTo(-.5)
 expect(pos.getZ(pos.count-1)).toBeCloseTo(0)
})

it('links seam endpoints, rejects torn bindings and samples a quadratic edge',()=>{
 const r:XY[][]=[[[.2,.2],[.5,.2],[.5,.5],[.2,.5]],[[.5,.2],[.8,.2],[.8,.5],[.5,.5]]]
 const p=fresh()
 p.template=draftTemplate(p.template,r)
 p.template.bindings=[[[0,1],[1,3]]]
 moveJoint(r,p.template.bindings,[1,0],[.52,.21])
 expect(r[0][1]).toEqual([.52,.21])
 expect(()=>new DesignEngine(p)).not.toThrow()
 r[0][1][0]=.4
 expect(()=>new DesignEngine(p)).toThrow()
 const curved=curveEdge(r,[1,0],[.65,.1])
 expect(curved[1]).toHaveLength(11)
 expect(curved[1][4][1]).toBeLessThan(.2)
})

it('fits an oval path and alternates the planes of independent links',()=>{
 const pixels=new Uint8ClampedArray(128*128*4)
 for(let i=0;i<128*128;i++){
  if(Math.abs(Math.hypot((i%128-64)/46,(Math.floor(i/128)-64)/33)-1)<.1)pixels[i*4+3]=255
 }
 const path=chainPath(pixels,128),chain=interlock(path,24,'#cab887')
 expect(chain.children).toHaveLength(24)
 const normal=(i:number)=>new T.Vector3(0,0,1).applyQuaternion(chain.children[i].quaternion)
 expect(Math.abs(normal(0).dot(normal(1)))).toBeLessThan(.15)
 expect(()=>interlock(path,25,'#cab887')).toThrow()
 expect(()=>chainPath(pixels.fill(255),128)).toThrow()
})
