import {it,expect} from 'vitest'
import {BoxGeometry,Group,Mesh} from 'three'
import {projectQuestion} from '../src/studio/projectQuestions'
import {fresh,object} from '../src/modules/garments'
import {newRail,type Rail} from '../src/studio/rails'
import {assemblyStl,inspectAssembly} from '../src/studio/AssemblyStl'
import {inspectMeshes,inspectionNotes} from '../src/studio/jewelInspection'

it('measures both walls in exported millimetres without counting the end caps or changing the STL',()=>{
 const r:Rail={...newRail('开口弧'),nodes:[[-30,0,0],[30,0,0]],radius:5,
  section:{outer:[[-1,-1],[1,-1],[1,1],[-1,1]],hole:[[-.6,-.6],[.6,-.6],[.6,.6],[-.6,.6]]}}
 const a={...object('brooch','手链','front0',5),rails:[r]}
 const before=assemblyStl(a,60)
 const result=inspectAssembly(a,60)
 expect(result.size).toEqual(before.size)
 expect(result.walls[0].mm).toBeCloseTo(2,4)
 expect(result.self).toEqual([])
 expect(inspectAssembly(a,30).walls[0].mm).toBeCloseTo(1,4)
 expect(inspectionNotes(result,2.1).join('')).toContain('低于自定值')
 expect(inspectionNotes(result,1).join('')).not.toContain('低于自定值')
 expect(assemblyStl(a,60).stl.buffer).toEqual(before.stl.buffer)
 expect(()=>inspectAssembly(a)).toThrow(/总宽/)
 const p=fresh();p.parts.push(a)
 const first=projectQuestion(p,a.id,'这个壁厚多少',[])
 expect(first).toContain('请明确整件总宽')
 expect(projectQuestion(p,a.id,'那总宽 6 cm 呢',[first])).toContain('2.000 mm')
 expect(projectQuestion(p,a.id,'那总宽 6 cm 呢',[])).toBe('')
 expect(projectQuestion(p,a.id,'总宽 60 和 30 的壁厚',[])).toContain('请明确整件总宽')
 expect(projectQuestion(p,a.id,'总宽 60 mm 和总宽 30 mm 的壁厚',[])).toContain('每次指定一个')
})

it('checks contacts in world space and skips separated objects sharing a geometry',()=>{
 const group=new Group(),g=new BoxGeometry(2,2,2),a=new Mesh(g),b=new Mesh(g),c=new Mesh(g)
 b.position.x=1.9;c.position.y=2.01
 group.add(a,b,c)
 const result=inspectMeshes(group)
 expect(result.contacts).toHaveLength(1)
 expect(result.checks).toBe(3)
 expect(result.walls).toHaveLength(0)
 b.position.x=2.1
 expect(inspectMeshes(group).contacts).toHaveLength(0)
})

it('detects a path crossing itself apart from the normal shared section joins',()=>{
 const r:Rail={...newRail('开口弧'),nodes:[[-30,-30,0],[30,30,0],[30,-30,0],[-30,30,0]],
  section:{outer:[[-1,-1],[1,-1],[1,1],[-1,1]],hole:[]}}
 const a={...object('brooch','手链','front0',5),rails:[r]}
 expect(inspectAssembly(a,60).self).toHaveLength(1)
})
