import {expect,it} from 'vitest'
import {fresh,object,uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {mountHeaders,mountRows} from '../src/studio/jewelOrder'
import {createRow,rowPatch,rowLayout,resizeRow,clearance,fitRow,paths} from '../src/studio/gemRow'
import {assemblyStl} from '../src/studio/AssemblyStl'
import {stoneCenter} from '../src/studio/goldsmith'
import {assemble} from '../src/studio/MaterialFactory'
import {metalChanges,workshopCommands} from '../src/studio/workshopCommands'

const jewel=()=>object('brooch','自制首饰','front0',10)
it.each(Object.entries(paths))('uses equal arc steps and keeps the rail editable for %s',(_,curve)=>{
 const a=jewel(),d={...createRow(a),curve}
 d.stones[2]={...d.stones[2],mount:{...d.stones[2].mount!,cut:'水滴',spin:-141}}
 const out=rowPatch(a,d)
 expect(out.error).toBe('')
 const points=out.stones.map(stoneCenter)
 expect(points[0][0]).toBeCloseTo(curve[0][0])
 expect(points.at(-1)![1]).toBeCloseTo(curve[3][1])
 const loaded={...a,...out.patch},row=loaded.gemRows[0]
 const revised=rowPatch(loaded,createRow(loaded,undefined,row),row)
 expect(revised.stones.map(b=>b.mount.spin)).toEqual(out.stones.map(b=>b.mount.spin))
 expect(revised.patch.pieces.map(b=>b.id)).toEqual(out.patch.pieces.map(b=>b.id))
 expect(revised.patch.pieces.length).toBe(8)
 expect(revised.stones[2].mount.cut).toBe('水滴')
 const bigger=rowPatch(loaded,resizeRow(createRow(loaded,undefined,row),11),row)
 expect(bigger.stones[2].id).toBe(row.members[2])
 expect(bigger.stones[2].mount.cut).toBe('水滴')
 expect(bigger.patch.pieces).toHaveLength(12)
})
it('allocates the same clearance to mixed diameters along a straight line',()=>{
 const a=jewel(),d={...createRow(a),curve:paths.直线,bySize:true}
 const {stones,patch}=rowPatch(a,d)
 const gaps=stones.slice(1).map((b,i)=>clearance([stones[i],b]).min)
 expect(Math.max(...gaps)-Math.min(...gaps)).toBeLessThan(.02)
 const again=createRow({...a,...patch},undefined,patch.gemRows[0])
 expect(again.bySize).toBe(true)
 expect(rowLayout(again).stones.map(stoneCenter)).toEqual(stones.map(stoneCenter))
 const crowded=resizeRow(d,15)
 expect(clearance(rowLayout(fitRow(crowded)).stones).min).toBeGreaterThan(.32)
})
it('checks nonadjacent stones, only shrinks when needed and rejects collapsed geometry',()=>{
 const d=createRow(jewel())
 d.stones=d.stones.map(b=>({...b,depth:9}))
 expect(clearance(rowLayout(d).stones).min).toBeLessThan(0)
 const fit=fitRow(d)
 expect(clearance(rowLayout(fit).stones).min).toBeGreaterThan(.34)
 const points=rowLayout(fit).stones
 expect(clearance([...points,points[0]]).min).toBeLessThan(0)
 expect(fitRow(fit).stones.map(b=>b.depth)).toEqual(fit.stones.map(b=>b.depth))
 expect(()=>rowLayout({...d,curve:Array(4).fill([2,0])})).toThrow()
 expect(()=>resizeRow(d,25)).toThrow()
 expect(rowPatch(jewel(),{...d,curve:[[-50,0],[-25,0],[25,0],[50,0]]}).error).toMatch(/白板/)
})
it('keeps the entire row on one plane, exports a mesh and references seats in the delivery sheet',()=>{
 const a=jewel()
 const {patch}=rowPatch(a,createRow(a))
 const part={...a,...patch},group=assemble(part)
 const z=patch.gemRows[0].members.map(id=>group.getObjectByName(id)!.position.z)
 expect(new Set(z).size).toBe(1)
 const rows=mountRows([part])
 expect(rows).toHaveLength(7)
 expect(rows[2]).toHaveLength(mountHeaders.length)
 expect(rows[2].slice(-3)).toEqual(['1','3','1'])
 const stl=assemblyStl(part,42)
 expect(stl.size[0]).toBeCloseTo(42)
 expect(stl.meshes).toBeGreaterThan(40)
 expect(stl.stl.byteLength).toBe(84+stl.triangles*50)
})
it('creates and modifies a row by guest commands, validates linkage, reloads and undoes atomically',async()=>{
 const a=jewel(),p=fresh()
 p.parts.push(a)
 const engine=new DesignEngine(p)
 const operations=workshopCommands('沿波浪排9颗蓝宝石搭配白钻，第1排改成11颗，第1排第5颗换成红宝石',p,a.id)
 expect(operations).toHaveLength(1)
 const b={id:uid(),projectId:p.id,baseRevision:p.revision,operations}
 const next=engine.preview(b),item=next.parts.at(-1)!
 expect(metalChanges(a,item)[0]).toContain('11 颗')
 expect(item.pieces![5].color).toBe('#bc153b')
 expect(item.pieces![2].color).toBe('#daefff')
 expect(engine.getSnapshot().revision).toBe(0)
 engine.execute(b)
 const saved=engine.getSnapshot()
 expect((await unpackProject(await packProject(saved))).project).toEqual(saved)
 const row=item.gemRows![0]
 expect(()=>engine.execute({id:uid(),projectId:p.id,baseRevision:1,operations:[{type:'edit',target:a.id,patch:{gemRows:[row,row]}}]})).toThrow()
 expect(engine.getSnapshot().revision).toBe(1)
 engine.undo()
 expect(engine.getSnapshot().parts.at(-1)?.gemRows).toBeUndefined()
})
it('rejects unsupported instructions without changing the original',()=>{
 const p=fresh(),a=jewel()
 p.parts.push(a)
 for(const text of ['沿波浪排0颗白钻','沿弧线排7颗蓝宝石，第1排第9颗换成祖母绿','沿直线排9颗未知','第1排改成5颗']){
  expect(()=>workshopCommands(text,p,a.id)).toThrow()
 }
 expect(a.pieces).toBeUndefined()
})
