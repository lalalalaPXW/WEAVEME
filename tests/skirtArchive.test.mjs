import {it,expect} from 'vitest'
import {uid} from '../src/modules/garments'
import {DesignEngine} from '../src/modules/design-engine'
import {editSkirt,initialSkirt,skirtLayout,skirtProfile} from '../src/studio/skirtEdit'
import {packProject,unpackProject} from '../src/modules/project-delivery'
import {panelNet} from '../src/modules/surface'
import {readFileSync} from 'node:fs'

it('preserves original waist and side stitches across an asymmetric redraw, reopen and second edit',async()=>{
 const {project,files}=await unpackProject(readFileSync('deliverables/深度复用/一句纸样.weaveme'))
 const t=project.template,initial=structuredClone(t),layout=skirtLayout(t)
 expect(layout.start).toBe(2)
 const design=initialSkirt(layout)
 design.left=.36;design.right=.57
 design.front=skirtProfile(layout.front,'双尖摆')
 design.front[3]=.681
 const next=editSkirt(t,design)
 expect(t).toEqual(initial)
 expect(next.panelFabric).toEqual(t.panelFabric)
 expect(next.sections.slice(0,2)).toEqual(t.sections.slice(0,2))
 expect(next.assembly).toEqual(t.assembly)
 expect(next.stitches).toHaveLength(t.stitches.length)
 expect(next.sections.slice(2).map(r=>r.length)).toEqual([31,15])
 expect(next.stitches.flat()).toContainEqual([3,14])
 expect(next.stitches.flat()).toContainEqual([2,29])
 const mesh=panelNet(next)
 const waist=mesh.seams.filter(([a,b])=>Math.abs(mesh.owners[a]-mesh.owners[b])===2)
 expect(waist.length).toBeGreaterThan(2)
 expect(waist.every(([a,b])=>mesh.placed[a].distanceTo(mesh.placed[b])<1e-6)).toBe(true)
 const engine=new DesignEngine(project)
 engine.execute({id:uid(),projectId:project.id,baseRevision:project.revision,operations:[{type:'template',template:next}]})
 const after=engine.getSnapshot()
 expect(after.revision).toBe(project.revision+1)
 const {project:reopened}=await unpackProject(await packProject(after,files))
 const again=skirtLayout(reopened.template)
 expect(again.front.left).toBeCloseTo(.36)
 expect(again.back.right).toBeCloseTo(.57)
 expect(again.front.knots).toEqual(design.front)
 expect(again.back.knots).toEqual(design.back)
 const restored=editSkirt(reopened.template,{...initialSkirt(again),left:0,right:0})
 expect(restored.sections[3]).toEqual(t.sections[3])
 expect(restored.stitches.flat()).toContainEqual([3,12])
 expect(skirtLayout(restored).front.knots).toEqual(design.front)
})
