import {expect,it} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {newRail,layout,type Point,type Rail} from '../src/studio/rails'
import {workshopCommands,metalChanges} from '../src/studio/workshopCommands'
import {projectPoint,planes,unproject,sculptNodes,simplifyStroke,reflectRail} from '../src/studio/railEdit'
import {assemblyStl} from '../src/studio/AssemblyStl'

it('round trips all three local view planes and never changes the hidden component',()=>{
 const p:Point=[-13,44,12.5]
 for(const v of planes)expect(unproject(...projectPoint(p,v),v,p)).toEqual(p)
 expect(unproject(48,1,'侧视',p)).toEqual([-13,1,25])
 expect(unproject(2,-44,'俯视',p)).toEqual([2,44,-25])
})
it('closes a half with no double endpoints and carries over width and corner controls',()=>{
 const r:Rail={...newRail('曲线'),nodes:[[0,-30,0],[25,0,3],[0,32,0]],widths:[1,2,1],smoothness:[0,.4,1]}
 const full=reflectRail(r,'正视',true)
 expect(full.nodes).toEqual([...r.nodes,[-25,0,3]])
 expect(full.widths).toEqual([1,2,1,2])
 expect(full.smoothness).toEqual([0,.4,1,.4])
 const raised=sculptNodes(full,0,[0,-30,20],1)
 expect(raised.map(p=>p[2])).toEqual([20,13,0,13])
 expect(full.nodes[0][2]).toBe(0)
 expect(()=>reflectRail(full,'正视',true)).toThrow()
 expect(()=>reflectRail({...r,nodes:[[0,-10,0],[-2,1,3],[4,2,3]]},'正视',true)).toThrow()
})
it('preserves sharp corners in a long stroke and exports straight and rounded paths differently',()=>{
 const pts=Array.from({length:80},(_,i):Point=>[i-40,i===11?10:0,0])
 const short=simplifyStroke(pts)
 expect(short.length).toBeLessThanOrEqual(32)
 expect(short).toContainEqual(pts[11])
 const sharp:Rail={...newRail('曲线'),nodes:[[-20,0,0],[0,20,0],[20,0,0]],smoothness:[0,0,0]}
 const soft={...sharp,smoothness:undefined}
 expect(layout([sharp])[0].curve.getPoint(.25).y).toBeCloseTo(-10)
 expect(layout([soft])[0].curve.getPoint(.25).y).toBeLessThan(-10)
 const a=object('brooch','手镯','front0',5)
 const stl=(r:Rail)=>assemblyStl({...a,rails:[r]},40).stl.buffer
 const a1=new Uint8Array(stl(sharp)),b1=new Uint8Array(stl(soft))
 expect(a1.some((value,i)=>value!==b1[i])).toBe(true)
})
it('previews agent edits to two node properties in one transaction and rejects an out of range depth',()=>{
 const p=fresh(),a={...object('brooch','耳坠','front0',5),rails:[newRail('素环')]}
 p.parts.push(a)
 const engine=new DesignEngine(p)
 const operations=workshopCommands('路径1节点2Z设为8，路径1节点2圆滑度30%',p,a.id)
 const batch={projectId:p.id,id:uid(),baseRevision:0,operations}
 const b=engine.preview(batch).parts.at(-1)!
 expect(b.rails![0].nodes[1][2]).toBe(8)
 expect(b.rails![0].smoothness![1]).toBe(.3)
 expect(metalChanges(a,b).join(' ')).toContain('圆滑度 30%')
 expect(()=>workshopCommands('路径1节点2Z设为27',p,a.id)).toThrow()
 engine.execute(batch)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)!.rails).toEqual(a.rails)
})
